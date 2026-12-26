# Deployment guide

Target: an EU server (Hostinger VPS, Düsseldorf or Paris) running Docker Compose (D7, D32). All personal data stays in the EU: the server, database, object storage, email and error
reporting.

## 1. What runs where

`docker-compose.prod.yml` runs everything except object storage and email on one server.
**`docker-compose.yml` is for local use only**: it has known passwords, demo content and a fake mail
server.

| Service        | What it is                        | Notes                                                                                                   |
| -------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `caddy`        | HTTPS and reverse proxy           | The only service with open ports (80, 443). Gets and renews certificates. Settings: `docker/Caddyfile`. |
| `app`          | `Dockerfile` target `app`         | Next.js standalone server, non-root.                                                                    |
| `worker`       | target `worker`                   | Media pipeline (ffmpeg, sharp), scheduled publishing, retention. One instance is enough.                |
| `migrate`      | target `migrate`                  | Runs on every `up`: migrations and bucket settings. The app only starts if it succeeds.                 |
| `postgres`     | PostgreSQL 17                     | Reachable only from the other containers. Data in the `pgdata` volume.                                  |
| `clamav`       | Virus scanner                     | Scans files up to 600 MB, see §6.                                                                       |
| `seed`         | One-off: first admin, draft pages | `docker compose run --rm seed`, first deployment only.                                                  |
| `backup`       | One-off: dump and restore check   | `docker compose run --rm backup`, from cron (§5).                                                       |
| Object storage | Scaleway Object Storage           | Private and public bucket, plus one for backups.                                                        |
| SMTP           | Hostinger mailbox                 | `post@kjevehelse.no` both sends the site's messages and receives mail.                                  |

Coolify can also run `docker-compose.prod.yml`, but it has its own proxy: leave out `caddy` and make sure
that proxy overwrites `X-Real-IP`, which the app trusts for rate limits.

## 2. Configuration

All settings are in one `.env` file on the server, made from
[`.env.production.example`](../.env.production.example), which describes each value. Compose refuses to
start while a required one is missing, and `src/env.ts` checks the values when the app starts. Keep a copy
in a password manager: it is not in Git or in the backups.

`SITE_HOST`, `S3_PUBLIC_URL`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY` and `NEXT_PUBLIC_PLAUSIBLE_DOMAIN` are
compiled into the pages. After changing one, run `docker compose up -d --build`.

Search engines are only allowed in when `SITE_HOST` is not a staging or test host.

## 3. First deployment

Do this once with `SITE_HOST=staging.kjevehelse.no` and an empty `REDIRECT_HOST`, then again for the real
site. Give staging its own server, buckets and secrets.

1. **Server:** Hostinger VPS KVM 2 or larger (8 GB RAM), plain Ubuntu LTS, Düsseldorf or Paris, with your
   SSH key (Ed25519; hPanel does not accept RSA keys).
   - In hPanel → VPS → Security → Firewall, create a firewall and allow incoming TCP 22, 80, 443 and UDP 443 only. Limit 22 to your own
     address if it is fixed. The firewall drops everything it has no rule for, so add the rule for 22
     before activating it. Do not rely on `ufw` alone: Docker's published ports bypass it.
   - Hostinger backs up the server weekly and keeps two copies. That is an extra to §5, not a
     replacement. Turn on automatic security updates in Ubuntu (`unattended-upgrades`).
   - Install Docker Engine 27 or newer with the Compose plugin, from Docker's own package source.
2. **DNS** (at the registrar):
   - `A` and `AAAA` for the site host → the server. For the real site also `www`. The names must point
     to the server before step 6, or no certificate can be issued. Leave out `AAAA` if the server has no
     IPv6.
   - Email: the SPF, DKIM, DMARC and MX records shown by the email provider. A domain may only have **one**
     SPF record.
3. **Storage** (Scaleway, Paris or Amsterdam):
   - In IAM, create an application for the site with an API key. It needs the permission sets for full
     access to Object Storage **and** to bucket policies, for this Project. Put the application's ID in
     `S3_POLICY_PRINCIPAL` as `application_id:<uuid>`. On Scaleway a bucket policy shuts out everyone it
     does not name, including the site itself.
   - Create the two buckets with visibility "private" (`migrate` also creates them if they are missing).
     `migrate` then sets the public bucket's read policy, and default encryption and upload CORS on the
     private one.
   - By hand: turn on versioning for the private bucket, and add a lifecycle rule that removes incomplete
     multipart uploads after 2 days.
   - Create the backup bucket, preferably in a separate Project with its own key, with versioning on.
   - `S3_PUBLIC_URL` can be the bucket's own address. An address such as `media.kjevehelse.no` needs a
     service with a certificate in front (Scaleway Edge Services); a plain CNAME does not work with HTTPS.
4. **Other accounts:** a Hostinger mailbox for `post@kjevehelse.no` (the address is also the SMTP user)
   and Cloudflare Turnstile (a widget for the site host).
5. **Code and settings:**
   ```bash
   sudo mkdir -p /srv/kjevehelse && sudo chown "$USER" /srv/kjevehelse
   git clone https://github.com/muskha11/kjevehelse.git /srv/kjevehelse
   cd /srv/kjevehelse
   cp -n .env.production.example .env && chmod 600 .env
   nano .env
   docker compose config --quiet      # silent when nothing is missing
   ```
6. **Start:**
   ```bash
   docker compose up -d --build       # the first build takes several minutes
   docker compose run --rm seed       # first admin, categories and draft pages
   docker compose ps                  # migrate has exited, everything else is running
   ```
   Then check `https://<site host>/api/health` and that `docker compose logs worker` says
   `worker started`.
7. **First login:** sign in as the seed admin, set up 2FA (required) and change the password. Then empty
   `SEED_ADMIN_PASSWORD` in `.env`.
8. **ClamAV check:** upload the EICAR test file
   (`X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*`, saved as `eicar.jpg`) as
   a professional. It must be refused and appear as quarantined in the audit log.
9. **Storage check:** upload an ordinary image and a video. Both must become ready and be visible on a
   page. The automated tests use MinIO, so this is the first real test against Scaleway.
10. **Email check:** register a test professional. The verification email must arrive with a valid
    DKIM signature. Hostinger limits outgoing email from a VPS to 5 a minute and does not say which
    ports that covers, so also send more than five within a minute and check that all of them arrive.
11. **Backup check:** set up §5 and run the backup and the restore check once.
12. **Later:** once HTTPS works on every subdomain, submit the domain to hstspreload.org. The HSTS header
    covers all subdomains, so do not run anything on plain HTTP under `kjevehelse.no`.

## 4. Releases

```bash
cd /srv/kjevehelse
docker compose run --rm backup        # migrations are forward-only
git pull
docker compose up -d --build
docker image prune -f                 # old images fill the disk
```

The site is unavailable for a few seconds while the app container is replaced. Update the ready-made
images (Caddy, PostgreSQL 17, ClamAV) monthly with
`docker compose pull --ignore-buildable && docker compose up -d`.

CI (`.github/workflows/ci.yml`) runs `npm audit`, the format check, lint, typecheck, unit tests,
migrations, a backup with restore check, the build and the full Playwright suite. A second job runs
`scripts/smoke-production.sh`: it starts `docker-compose.prod.yml` with stand-ins for storage and email and
checks HTTPS, redirects, open ports, rate limiting, virus scanning, backup and restore. Deploy only green
commits.

## 5. Backups and restore

- **Database:** a nightly dump, kept on the server (14 newest, in `backups/`) and uploaded to
  `BACKUP_S3_URI`. Add it with `crontab -e`:
  ```cron
  30 2 * * * cd /srv/kjevehelse && docker compose run --rm -T backup >> $HOME/kjevehelse-backup.log 2>&1
  ```
  Without `BACKUP_S3_URI` the only copies are on the server itself, and are lost with it. Keep 30 daily
  copies and 12 monthly ones (bucket lifecycle rule).
- **Restore check:** run it monthly and after any change to the backup setup:
  ```bash
  docker compose run --rm backup scripts/restore-check.sh /backups/kjevehelse-<latest>.dump
  ```
  It restores into a throwaway database, compares row counts and drops it again. CI runs the same
  check on every build.
- **Full restore** (disaster), on a new server with the same `.env` and the dump in `backups/`. Restore
  before the first full start, because the dump already contains the migrations:
  ```bash
  docker compose up -d postgres
  docker compose run --rm backup -c 'pg_restore --no-owner --exit-on-error --dbname="$DATABASE_URL" /backups/<file>.dump'
  docker compose up -d --build
  ```
- **Files:** the private bucket is versioned. Derivatives in the public bucket can be regenerated
  from the originals, and the media sweep re-queues missing ones.

## 6. Operations

- **Health:** monitor `/api/health` (app and database) from an external uptime service every minute.
  It does not cover the worker. Watch the worker container's restart count, and Sentry for failed
  jobs. Uploads stuck in "processing" or scheduled articles not going live are the visible symptoms.
- **Logs:** `docker compose logs -f app worker`. JSON with no personal data. Docker keeps the newest
  100 MB per service.
- **Large videos:** ClamAV scans up to 600 MB, enough for the default 500 MB video limit. Before raising
  that limit in the admin settings, raise the three `CLAMD_CONF_*` values in `docker-compose.prod.yml`
  (2 GB at most). Larger files fail the scan and are never published.
- **Errors:** Sentry, if `SENTRY_DSN` is set, receives server errors and failed jobs, scrubbed of
  personal data.
- **Retention:** the worker runs daily at 03:15 Oslo time. It removes contact messages after 12
  months, rejected and never-confirmed registrations after 6 months (D38), read notifications after 180
  days, audit entries after 5 years, and expired sessions, verification tokens and rate-limit rows.
- **Load:** `npm run load-test -- https://staging.kjevehelse.no` puts 50 connections on each public
  route and fails on errors or a p99 above 1 s. Local baseline (laptop, production build): 210–360
  req/s per page, p99 ≤ 421 ms, no errors.

## 7. Alternative: Vercel + Neon (EU)

The app runs on Vercel (region `fra1`) with Neon Postgres (Frankfurt). The worker still needs a
container host with ffmpeg and ClamAV, for example a small VPS running only `worker` and
`clamav`, with `INTERNAL_APP_URL` set to the public URL. Neon's pooled URL works for the app; the
worker should use the direct (unpooled) URL because pg-boss needs session features.
