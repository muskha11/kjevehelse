# KjeveHelse

Norwegian information platform about TMD (kjeveleddsplager) and jaw pain. Patients read anonymously;
approved health professionals write articles; an administrator approves every professional and article.

See [`docs/PLAN.md`](docs/PLAN.md) for architecture, [`docs/DECISIONS.md`](docs/DECISIONS.md) for
decisions and [`docs/PROGRESS.md`](docs/PROGRESS.md) for status.

## Quick start (local, without Docker)

Requirements: Node 24 LTS, PostgreSQL 15+, an S3-compatible store (MinIO), an SMTP catcher (Mailpit).

```bash
cp .env.example .env          # then set BETTER_AUTH_SECRET, INTERNAL_API_SECRET, SEED_ADMIN_PASSWORD
npm ci
npx prisma migrate deploy
npm run storage:setup
npm run db:seed -- --demo     # --demo publishes the draft pages locally
npm run dev                   # http://localhost:3000
```

## Quick start (Docker)

```bash
docker compose up --build     # app :3000 · Mailpit :8025 · MinIO console :9001
```

## Scripts

| Script                                 | Purpose                                                   |
| -------------------------------------- | --------------------------------------------------------- |
| `dev` / `build` / `start`              | Next.js dev server / production build / standalone server |
| `typecheck` · `lint` · `format`        | Static checks                                             |
| `test` · `test:e2e`                    | Vitest unit tests · Playwright E2E + axe                  |
| `db:migrate` · `db:deploy` · `db:seed` | Prisma migrations and seed                                |
| `storage:setup`                        | Create buckets and public-read policy                     |
