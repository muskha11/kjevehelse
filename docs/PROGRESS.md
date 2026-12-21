# Progress

## Status by phase

| Phase                | Status                   |
| -------------------- | ------------------------ |
| 0 Plan               | ✅ PLAN.md, DECISIONS.md |
| 1 Foundation         | ✅ done (2026-12-21)     |
| 2 Auth & RBAC        | ✅ done (2026-12-21)     |
| 3 Public site        | ⏳ next                  |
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

## Phase 2 – Auth & RBAC (done)

- Better Auth with Argon2id hashing (OWASP parameters), DB sessions (7 days, rolling), `kh` cookie
  prefix, `__Secure-` cookies on HTTPS. Only the endpoints the app needs are reachable over HTTP
  (verify-email, reset-password callback, get-session, sign-out); everything else goes through Server
  Actions with our own validation, rate limiting and audit.
- Registration for professionals (Turnstile, enumeration-safe: an existing address gets an
  "already registered" email and the same response), optional credential document (magic-byte check,
  private bucket), email verification, admin notification.
- Login with lockout-friendly rate limits (Postgres-backed), TOTP 2FA + backup codes, forgot/reset password
  (revokes sessions), sign-out.
- `/dashboard` (status, notifications) and `/dashboard/konto` (enable/disable 2FA with QR code, backup
  codes, change password, active sessions with revoke).
- Central policy `can(actor, action, resource)` with unit tests. Staff (ADMIN/EDITOR) must have 2FA:
  without it they are sent to 2FA enrolment before any admin page. `forbidden()` → Norwegian 403 page.
- `/admin` overview (pending count, recent audit entries) and `/admin/fagpersoner` list (status filter,
  search, pagination) + detail (profile, HPR lookup link, documents via short-lived signed URLs once
  scanned) with approve / reject (reason) / suspend (reason, kills sessions) / reactivate. Every action
  is audited, emailed and notified; admins cannot act on themselves.
- Public header shows "Min side" when signed in.

Bugs found and fixed while verifying: stale generated Prisma client broke every page in the production
build; the proxy looked for the default cookie name and caused a redirect loop for signed-in users
(regression tests added); password/2FA changes rotate the session, so those actions now redirect instead
of re-rendering with the revoked session.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 42/42 ✅ · `build` ✅ · `test:e2e` 11/11 ✅ (incl. full flow:
register → email verification via Mailpit → pending state + 403 on /admin → admin forced through TOTP
enrolment → approve → approval email + notification; axe clean on every step).

Note: the E2E flow creates `e2e-*@example.test` users and clears rate-limit counters in whatever database
`DATABASE_URL` points at. Run it against a local or CI database only.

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
