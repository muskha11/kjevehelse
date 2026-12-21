# Progress

## Status by phase

| Phase                | Status                   |
| -------------------- | ------------------------ |
| 0 Plan               | ✅ PLAN.md, DECISIONS.md |
| 1 Foundation         | ✅ done (2026-12-21)     |
| 2 Auth & RBAC        | ✅ done (2026-12-21)     |
| 3 Public site        | ✅ done (2026-12-21)     |
| 4 Editor & media     | ⏳ next                  |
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

## Phase 3 – Public site (done)

- **Rich-text renderer** (`src/components/rich-text`): allowlist renderer for validated editor JSON —
  no raw HTML ever reaches the page; stored documents are re-validated on read. Headings get the same
  anchors as the table of contents; citations link to the reference list and back; tables are
  keyboard-scrollable regions; images use AVIF/WebP/JPEG `<picture>` sources from the media pipeline;
  YouTube/Vimeo embeds are click-to-load (nocookie/dnt) with an optional "remember on this device".
- **Kunnskapssenter** (`/kunnskap`, `/kunnskap/[slug]`), **static CMS pages** (`/[slug]`), **FAQ**
  (native `<details>`, FAQPage JSON-LD), **articles** (`/artikler` with search/category/sort/pagination
  as a plain GET form, `/artikler/[slug]` with byline, review date, TOC, references, disclosure, tags,
  related articles), **category** and **tag** pages, **professional directory** and **profiles**
  (only approved, visible profiles; homepage section now live).
- **Search** (`/sok`, noindex): Postgres FTS with `norwegian_unaccent` across articles, topic/static
  pages and FAQ; highlights use control-character markers (never HTML); typo-tolerant title
  suggestions (`/api/search/suggest`, pg_trgm) in an ARIA combobox; rate limited.
- **Contact form** (honeypot, Turnstile, rate limit, banned-word/link spam check, stored for the admin
  inbox; nothing is emailed to the sender address). **Feedback widget** (anonymous counters, one vote
  per hashed IP per page per day).
- **SEO**: canonical + Open Graph/Twitter metadata, generated OG images (site, articles, topics),
  JSON-LD (WebSite + SearchAction, Organization, MedicalWebPage/Article with author and reviewer,
  BreadcrumbList, FAQPage, Person), `sitemap.xml`, `rss.xml`, `robots.txt` (only the production host
  is indexable; filtered list views are noindex).
- **Analytics**: cookieless daily counters per path (`DailyStat`) and article view counts, written
  after the response; bots and prefetches are skipped.
- Migration `page_search_feedback`: `PageRevision.searchText`, `Page.helpfulYes/No`.
- Seed `--demo` adds two clearly fake professionals and four demo articles whose references are
  explicit placeholders (no invented citations). Fixed `npm run db:seed -- --demo`, which Prisma had
  rejected.
- `typedRoutes` re-enabled; runtime hrefs go through `dynamicRoute()`, literal lists through `route()`.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 46/46 ✅ · `build` ✅ · `test:e2e` ✅ — every public template
axe-clean on desktop and mobile, five key pages also in dark mode, plus interaction tests (citations,
filters, search + suggestions via keyboard, feedback, FAQ, contact form, directory filter, 404s,
RSS/sitemap/robots).

## Local environment notes

- Dev machine has no Docker. Per owner's choice, Postgres 17, MinIO, Mailpit and ffmpeg run as Homebrew
  services. Node 24 LTS is installed keg-only at `/opt/homebrew/opt/node@24` (the global Node 23 is not
  supported by Prisma 7); `.nvmrc` pins 24.
- `docker-compose.yml` is the reference environment for CI/deploy; it has not been run on this machine.

## Known issues / deferred

- The `worker` service in docker-compose needs `worker/index.ts`, which arrives in phase 4.
- Redirects (`Redirect` table) are applied in phase 5 together with their admin screen.
- Media variants (`Media.variants`) are produced by the worker in phase 4; until then images in
  content render only if media rows are READY with variants.
