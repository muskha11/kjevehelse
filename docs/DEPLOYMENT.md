# Deployment guide

Target: an EU server (Hetzner, Falkenstein or Helsinki) running Docker Compose, either plain or through
Coolify (D7). All personal data stays in the EU: the server, database, object storage, email and error
reporting.

## 1. What runs where

| Service        | Image / target                                                                | Notes                                                                                                                                                      |
| -------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `app`          | `Dockerfile` target `app`                                                     | Next.js standalone server on :3000, non-root. Put it behind TLS.                                                                                           |
| `worker`       | target `worker`                                                               | Jobs: media pipeline (ffmpeg, sharp), scheduled publishing, retention. Exactly one instance is enough; more are safe.                                      |
| `migrate`      | target `migrate`                                                              | One-off: `prisma migrate deploy` and bucket setup. Run before every app release. (The reference `docker-compose.yml` also seeds; drop that in production.) |
| PostgreSQL     | 17 (managed or container)                                                     | Needs the `unaccent`, `pg_trgm` and `citext` extensions (created by the migrations).                                                                       |
| ClamAV         | `clamav/clamav:stable`                                                        | Required in production (`CLAMAV_ENABLED=true` is enforced).                                                                                                |
| Object storage | Scaleway Object Storage (fr-par/nl-ams) or Cloudflare R2 with EU jurisdiction | Two buckets: private and public.                                                                                                                           |
| SMTP           | An EU provider (e.g. Scaleway TEM, Postmark EU, Mailgun EU)                   | Transactional email only.                                                                                                                                  |

`docker-compose.yml` is the reference: copy it and replace MinIO and Mailpit with the real storage and
SMTP services.

## 2. Configuration

Every variable is documented in [`.env.example`](../.env.example) and validated at startup by
`src/env.ts`. A wrong value stops the app with a clear message. For production:

| Variable                                                 | Production value                                                                                          |
| -------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`                                               | `production`                                                                                              |
| `APP_URL`                                                | `https://kjevehelse.no` (no trailing slash). Indexing is only allowed when it is not a staging/test host. |
| `INTERNAL_APP_URL`                                       | `http://app:3000` (how the worker reaches the app)                                                        |
| `BETTER_AUTH_SECRET`, `INTERNAL_API_SECRET`              | `openssl rand -base64 48`, each different, kept in the secret store                                       |
| `DATABASE_URL`                                           | Connection string, preferably with `sslmode=require` for a managed DB                                     |
| `S3_*`                                                   | Credentials scoped to the two buckets; `S3_FORCE_PATH_STYLE=false` for Scaleway/R2                        |
| `S3_PUBLIC_URL`                                          | The CDN URL in front of the public bucket, e.g. `https://media.kjevehelse.no`                             |
| `SMTP_*`, `MAIL_FROM`, `ADMIN_NOTIFY_EMAIL`              | From the email provider                                                                                   |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` | Real keys from Cloudflare Turnstile for the domain                                                        |
| `CLAMAV_ENABLED`, `CLAMAV_HOST`                          | `true`, `clamav`                                                                                          |
| `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `APP_VERSION`        | Optional. Use an EU organisation (`*.de.sentry.io`); `APP_VERSION` = git commit                           |
| `NEXT_PUBLIC_PLAUSIBLE_DOMAIN`                           | Optional. Leave empty to use only the built-in cookieless counters                                        |
| `SEED_ADMIN_EMAIL`, `SEED_ADMIN_PASSWORD`                | For the first seed only; remove afterwards                                                                |

`APP_URL`, `S3_PUBLIC_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` are
also **build arguments**, because the CSP and client code are compiled with them. Rebuild the image
when they change.

## 3. First deployment

1. **DNS** (at the registrar):
   - `A`/`AAAA` for `kjevehelse.no` and `www` → server (redirect `www` to the apex in the proxy).
   - `CNAME media` → the CDN for the public bucket.
   - Email: SPF, DKIM (from the provider) and DMARC (`v=DMARC1; p=quarantine; rua=mailto:…`).
2. **TLS** through Coolify/Traefik or Caddy (Let's Encrypt). Once HTTPS works everywhere, submit the
   domain to hstspreload.org (the header already asks for preload).
3. **Storage:**
   - Create both buckets. The private bucket needs default encryption and **versioning**. The public
     bucket only needs public read through the CDN.
   - Run `npm run storage:setup` (or the `migrate` image with that command). It sets the private
     bucket's CORS: the site origin, `PUT`, header `content-type`, and **expose `ETag`**, which video
     multipart uploads need.
   - Add a lifecycle rule that removes incomplete multipart uploads after 2 days.
4. **Database:** `docker compose run --rm migrate`, then seed once **without** `--demo` (demo seeding
   is refused in production):
   ```bash
   docker compose run --rm migrate npx tsx prisma/seed.ts
   ```
   This creates the first admin from `SEED_ADMIN_EMAIL`/`SEED_ADMIN_PASSWORD`, the categories, and
   the topic and static pages as **drafts** awaiting review.
5. **Start** `app` and `worker`, then check `https://kjevehelse.no/api/health` (app and database).
   The worker logs `worker started`; check that line in its logs.
6. **First login:** sign in as the seed admin, set up 2FA (required), change the password, then
   remove `SEED_ADMIN_PASSWORD` from the environment.
7. **ClamAV check:** upload the EICAR test file
   (`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`, saved as `eicar.jpg`) as
   a professional. It must be refused and appear as quarantined in the audit log.
8. **Email check:** register a test professional. The verification email must arrive with a valid
   DKIM signature.

## 4. Releases

```bash
git pull && docker compose build
docker compose run --rm migrate          # migrations are forward-only
docker compose up -d app worker
```

CI (`.github/workflows/ci.yml`) runs `npm audit`, the format check, lint, typecheck, unit tests,
migrations, a backup with restore check, the build and the full Playwright suite. Deploy only green
commits.

## 5. Backups and restore

- **Database:** run `scripts/backup.sh` nightly from the host's cron with an EU, versioned bucket:
  ```cron
  30 2 * * * cd /srv/kjevehelse && DATABASE_URL=… BACKUP_S3_URI=s3://kjevehelse-backups/db scripts/backup.sh /srv/backups >> /var/log/kjevehelse-backup.log 2>&1
  ```
  Keep 30 daily copies and 12 monthly ones (bucket lifecycle rule). A managed database's own
  point-in-time recovery is a welcome extra, but it does not replace these dumps.
- **Restore check:** run it monthly and after any change to the backup setup:
  ```bash
  DATABASE_URL=… ADMIN_DATABASE_URL=…/postgres scripts/restore-check.sh /srv/backups/kjevehelse-<latest>.dump
  ```
  It restores into a throwaway database, compares row counts and drops it again. CI runs the same
  check on every build.
- **Full restore** (disaster): create an empty database, then
  `pg_restore --no-owner --dbname=<new-url> <file.dump>`, point `DATABASE_URL` at it and restart
  `app` and `worker`. Do not run migrations first: the dump already contains them.
- **Files:** the private bucket is versioned. Derivatives in the public bucket can be regenerated
  from the originals, and the media sweep re-queues missing ones.

## 6. Operations

- **Health:** monitor `/api/health` (app and database) from an external uptime service every minute.
  It does not cover the worker. Watch the worker container's restart count, and Sentry for failed
  jobs. Uploads stuck in "processing" or scheduled articles not going live are the visible symptoms.
- **Logs:** pino JSON on stdout (app and worker), with no personal data. Ship them to the platform's
  log store and keep them 30 days.
- **Errors:** Sentry, if `SENTRY_DSN` is set, receives server errors and failed jobs, scrubbed of
  personal data.
- **Retention:** the worker runs daily at 03:15 Oslo time. It removes contact messages after 12
  months, read notifications after 180 days, audit entries after 5 years, and expired sessions,
  verification tokens and rate-limit rows.
- **Load:** `npm run load-test -- https://staging.kjevehelse.no` puts 50 connections on each public
  route and fails on errors or a p99 above 1 s. Local baseline (laptop, production build): 210–360
  req/s per page, p99 ≤ 421 ms, no errors.

## 7. Alternative: Vercel + Neon (EU)

The app runs on Vercel (region `fra1`) with Neon Postgres (Frankfurt). The worker still needs a
container host with ffmpeg and ClamAV, for example a small Hetzner VM running only `worker` and
`clamav`, with `INTERNAL_APP_URL` set to the public URL. Neon's pooled URL works for the app; the
worker should use the direct (unpooled) URL because pg-boss needs session features.
