# Progress

## Status by phase

| Phase                | Status                   |
| -------------------- | ------------------------ |
| 0 Plan               | ✅ PLAN.md, DECISIONS.md |
| 1 Foundation         | ✅ done (2026-12-21)     |
| 2 Auth & RBAC        | ⏳ next                  |
| 3 Public site        | ⏳                       |
| 4 Editor & media     | ⏳                       |
| 5 Moderation & admin | ⏳                       |
| 6 Hardening & launch | ⏳                       |

## Phase 1 – Foundation (done)

- Next.js 16.5 (App Router, Turbopack), TypeScript strict (+ `noUncheckedIndexedAccess`), Tailwind 4.
- Tooling: ESLint (flat, no `any`), Prettier (+ Tailwind class sorting), Husky + lint-staged, Vitest,
  Playwright + axe, GitHub Actions CI (format, lint, typecheck, unit, migrate, seed, build, E2E, audit,
  Docker build), Renovate.
- Env validation with Zod (`src/env.ts`), `.env.example` documents every variable.
- Prisma 7 schema for the full domain (users/auth, profiles, articles + revisions + references, media,
  pages, FAQ, settings, audit, redirects, rate limits, stats), initial migration incl. Norwegian
  full-text configuration, trigram index and append-only audit-log trigger.
- Idempotent seed: settings, admin user, categories/tags, 10 Kunnskapssenter drafts + 8 static page
  drafts (Norwegian, placeholders for sources, flagged for review), FAQ drafts. `--demo` publishes them locally.
- Strict editor-document schema + analysis helpers (TOC, citations, plain text) + Markdown-lite importer.
- Design system (tokens, light/dark, type scale) – see DESIGN_SYSTEM.md. Layout: sticky header with
  mega-menu, mobile drawer, theme toggle, skip link, footer, announcement bar. Homepage driven by
  CMS settings. 404/500 pages. Nonce CSP + security headers. `/api/health`.
- Docker: multi-stage Dockerfile (app/worker/migrate), docker-compose with Postgres, MinIO, Mailpit, ClamAV.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 28/28 ✅ · `build` ✅ · `test:e2e` 10/10 ✅ (desktop + mobile, axe clean).

## Local environment notes

- Dev machine has no Docker. Per owner's choice, Postgres 17, MinIO, Mailpit and ffmpeg run as Homebrew
  services. Node 24 LTS is installed keg-only at `/opt/homebrew/opt/node@24` (the global Node 23 is not
  supported by Prisma 7); `.nvmrc` pins 24.
- `docker-compose.yml` is the reference environment for CI/deploy; it has not been run on this machine.

## Known issues / deferred

- `typedRoutes` is temporarily off because navigation links to routes built in phases 2–3. Re-enable at
  the end of phase 3.
- The `worker` service in docker-compose needs `worker/index.ts`, which arrives in phase 4.
- Homepage "featured professionals" section renders nothing until the directory exists (phase 3).
