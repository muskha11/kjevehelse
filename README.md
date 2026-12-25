# KjeveHelse

Norwegian information platform about TMD (kjeveleddsplager) and jaw pain. Patients read anonymously;
approved health professionals write articles; an administrator approves every professional and article.

| Document                                             | For                                              |
| ---------------------------------------------------- | ------------------------------------------------ |
| [`docs/PLAN.md`](docs/PLAN.md)                       | Architecture, data model, routes                 |
| [`docs/DECISIONS.md`](docs/DECISIONS.md)             | Decisions and their reasons                      |
| [`docs/PROGRESS.md`](docs/PROGRESS.md)               | Status, verification and known issues            |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md)           | Production setup, releases, backups, operations  |
| [`docs/SECURITY.md`](docs/SECURITY.md)               | Security review: threats, controls, verification |
| [`docs/ADMINVEILEDNING.md`](docs/ADMINVEILEDNING.md) | Guide for editors and administrators (Norwegian) |
| [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md)     | Design tokens and components                     |

## Quick start (local, without Docker)

Requirements: Node 24 LTS, PostgreSQL 15+, an S3-compatible store (MinIO), an SMTP catcher (Mailpit),
and ffmpeg/ffprobe on the PATH for the media worker. ClamAV is optional locally (`CLAMAV_ENABLED=false`)
and required in production.

```bash
# First-time setup only; -n never overwrites an existing .env.
cp -n .env.example .env       # then set BETTER_AUTH_SECRET, INTERNAL_API_SECRET, SEED_ADMIN_PASSWORD
npm ci
npx prisma migrate deploy
npm run storage:setup
npm run db:seed -- --demo     # --demo publishes the draft pages locally
npm run dev                   # http://localhost:3000
npm run worker:dev            # second terminal: media pipeline (uploads stay "processing" without it)
```

**Browser uploads** go straight to the private bucket with presigned URLs, so the bucket must allow
CORS from the site's origin: method `PUT`, header `content-type`, and it must **expose `ETag`** (needed
for multipart video uploads). `npm run storage:setup` sets this where the provider supports bucket CORS;
MinIO configures it server-wide (`MINIO_API_CORS_ALLOW_ORIGIN`, which allows all origins by default).

## Quick start (Docker)

```bash
docker compose up --build     # local only · app :3000 · Mailpit :8025 · MinIO console :9001
```

## Scripts

| Script                                 | Purpose                                                      |
| -------------------------------------- | ------------------------------------------------------------ |
| `dev` / `build` / `start`              | Next.js dev server / production build / standalone server    |
| `typecheck` · `lint` · `format`        | Static checks                                                |
| `test` · `test:e2e`                    | Vitest unit tests · Playwright E2E + axe                     |
| `db:migrate` · `db:deploy` · `db:seed` | Prisma migrations and seed                                   |
| `storage:setup`                        | Create buckets, public-read policy and upload CORS           |
| `worker` · `worker:dev`                | Job worker (media pipeline, scheduled publishing, retention) |
| `db:backup` · `db:restore-check`       | `pg_dump` backup · restore into a scratch DB and compare     |
| `load-test`                            | autocannon against the public pages (`-- <base-url>`)        |

## Tests

`npm test` runs the unit tests. `npm run test:e2e` builds nothing itself: run `npm run build` first.
Playwright then starts the production server on :3100 and a worker, and runs every spec on desktop and
mobile Chrome, with axe checks for WCAG 2.2 AA. The local services (Postgres, MinIO, Mailpit) must be
running and the database seeded with `--demo`.
