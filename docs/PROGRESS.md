# Progress

## Status by phase

| Phase                | Status                   |
| -------------------- | ------------------------ |
| 0 Plan               | ✅ PLAN.md, DECISIONS.md |
| 1 Foundation         | ✅ done (2026-12-21)     |
| 2 Auth & RBAC        | ✅ done (2026-12-21)     |
| 3 Public site        | ✅ done (2026-12-21)     |
| 4 Editor & media     | ✅ done (2026-12-21)     |
| 5 Moderation & admin | ✅ done (2026-12-21)     |
| 6 Hardening & launch | ✅ done (2026-12-21)     |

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

## Phase 4 – Editor & media (done)

- **Media pipeline** (`worker/`, `src/server/media/`): pg-boss queue in the main database. Every upload is
  verified again by content (magic bytes / WebVTT), size-checked against the admin upload settings,
  scanned with ClamAV (clamd INSTREAM) when enabled, then processed. Images: EXIF rotation, metadata
  stripped, 320–1920 px in AVIF/WebP/JPEG, blur placeholder, 50 MP decompression-bomb limit. Video:
  ffprobe, H.264/AAC MP4 at 720p and 1080p (never upscaled), metadata stripped, faststart, poster frame.
  Captions: full UTF-8 + WebVTT check, then published. Originals stay private; derivatives get
  content-hash names and `immutable` caching. Infected files are deleted, quarantined and audited.
  A sweep every 5 minutes re-queues stuck items and removes uploads abandoned for 24 h.
- **Uploads** (`/api/uploads/presign|parts|complete|abort`, `/api/media`): presigned PUT signed with exact
  size and type, multipart (16 MiB parts, 3 in parallel, per-part retry) above 32 MiB, per-user quota,
  rate limit, origin check, early magic-byte rejection on completion.
- **Reference lookup** (`/api/references/lookup`): DOI → Crossref, PMID → PubMed, only those two hosts,
  identifiers validated and URL-encoded, redirects refused, 8 s timeout, 1 MiB cap, schema-checked.
- **Article editor** (`/dashboard/artikler`, `/dashboard/artikler/[id]`, `…/forhandsvis`): TipTap 3 with
  headings 2–4, marks, links (same URL rules as the stored schema), lists, quotes, callouts, tables,
  images (alt text or "decorative" required), galleries, self-hosted video with captions, click-to-load
  YouTube/Vimeo, citations. Autosave (debounced, one save at a time, optimistic concurrency against a
  second tab), reference manager, live submission checklist, server-rendered preview, submit for review
  (locks the revision, notifies admins, audited). Editing a published article starts a new draft
  revision while the published one stays live.
- **Media library** (`/dashboard/media`): multi-file upload with progress, default alt text, delete
  (refused while a file is used in an article or as a profile photo), quota display, staff "all users" view.
- **Profile editor** (`/dashboard/profil`): open fields go live immediately; credential fields (name,
  profession, HPR, authorisation, title) of approved users wait in `pendingChanges`, shown to the admin
  on the professional's page with approve/reject (D6). Profile photo from the media library.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 64/64 ✅ · `build` ✅ · `test:e2e` 58 passed ✅ (Playwright now
also starts the worker) — including: compose → autosave → reload → preview → submit; presign rejects
SVG, oversize and foreign origins; HTML disguised as JPEG is refused; a presigned URL rejects a different
size; library upload/alt/delete with in-use guard; profile pending changes approved by an admin with 2FA.
Real files through the worker: rotated JPEG, MOV with GPS tag (stripped), VTT, SVG (refused).

## Phase 5 – Moderation & admin (done)

- **Workflow** (`src/lib/workflow.ts`, `src/server/articles/review.ts`, D22): review queue with filters,
  counts, search, bulk unpublish/feature and CSV export (`/admin/artikler`). Review page
  (`/admin/artikler/[id]`) with submission checklist, block-level diff against the live version,
  comment thread shared with the author, decision panel, revision history with restore, and timeline.
  Authors get in-app notifications and emails (changes requested, rejected, published). Scheduled
  publishing runs in the worker every minute (Oslo time in the form, UTC in the database).
- **Inbox** (`/admin/meldinger`): status filters, bulk read/archive/spam/delete, reply by email,
  retention job (D28). **Spam filter** (`/admin/spamfilter`): banned words.
- **Redirects** (`/admin/viderekoblinger`, D23): validated (no loops, chains or reserved paths), applied
  in `proxy.ts`, hit counter; automatic on slug changes of live pages, categories and tags.
- **Pages** (`/admin/sider`, D24): topic and static pages with the shared rich editor, revisions, restore,
  publish/unpublish, delete-if-never-published, reserved slugs, topic icons, medical review stamp.
- **FAQ** (`/admin/faq`), **categories and tags** (`/admin/kategorier`, D25).
- **Homepage CMS** (`/admin/forside`): hero, section order/visibility, texts, featured articles and
  professionals (admin picks first, most active fill the rest).
- **Users** (`/admin/brukere`): filters, search, CSV (audited), role change (not self, never the last
  admin, signs the user out), suspend/reactivate, per-user activity.
- **Settings** (`/admin/innstillinger`): site, contact, links, announcement bar, registration, maintenance
  mode (staff and sign-in pages stay reachable), upload limits.
- **Audit log** (`/admin/logg`): filters (action prefix, actor, target, Oslo date range), pagination,
  CSV export (itself audited). Admin overview shows articles to review and new messages.
- Form fields take an `idPrefix`, so several forms with the same field names can share a page.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 83/83 ✅ · `build` ✅ · `test:e2e` 70 passed (16 desktop-only tests skipped on
mobile) ✅ — including:
submit → changes requested → resubmit → approve → publish → visible publicly and in search → unpublish →
404 → republish; scheduled publishing through the worker; static page create → publish → slug change →
automatic redirect served by the proxy → unpublish → 404; FAQ hidden until published; inbox delete; spam
word; manual redirect keeps the query string; announcement bar; role change audited; editors get 403 on
user admin.

## Phase 6 – Hardening & launch (done)

- **GDPR self-service** (`/dashboard/konto`, D29): JSON export of everything stored about the account
  (rate limited, audited); account deletion with password and «SLETT» confirmation, confirmation email,
  `/konto-slettet`.
- **Retention** (`worker/maintenance.ts`): contact messages 12 months, read notifications 180 days, audit
  log 5 years, expired sessions/verifications/rate-limit rows. Database guard on the audit log (D30).
- **Error reporting** (D31): `src/instrumentation.ts` + `src/server/observability.ts`, worker job failures.
- **Backups**: `scripts/backup.sh`, `scripts/restore-check.sh` (also in CI, with the Postgres 17 client).
- **Load test**: `scripts/load-test.mjs` (autocannon, fails on errors or p99 > 1 s).
- **Docs**: [`SECURITY.md`](SECURITY.md) (threats, controls, probes), [`DEPLOYMENT.md`](DEPLOYMENT.md),
  [`ADMINVEILEDNING.md`](ADMINVEILEDNING.md) (nb), README.
- **Fixes**: the compose `migrate` command pointed at files that do not exist; the `migrate` image no
  longer seeds on every release (it would recreate deleted pages). Admin menu says «Aktivitetslogg» like
  the page. Axe checks added for the admin screens. Accessibility failures now name the element.
  Admin tables' scroll area is keyboard-focusable (axe `scrollable-region-focusable` on mobile).
- **Redirects redesigned** (D23): the proxy's in-memory redirect map stayed stale for minutes under
  load (E2E failures), and Next.js says Proxy must not rely on shared module state. Redirects are now
  looked up only where a request would 404 (not-found pages and `redirectOrNotFound` in the dynamic
  public pages), take effect at once and count hits there. `/api/internal/redirects` and the
  `redirects` cache tag are gone. The full E2E run went from 5–10 minutes to under 2.
- **Toast contrast**: Sonner's built-in rich colours were just under WCAG AA. Toasts now use the site's
  colour tokens (and follow the site theme). Found because the axe helper now waits for running
  transitions to finish; before, it caught toasts mid-fade, which hid the failure or faked one. This
  was the "transient contrast hit" noted in phase 5.
- **Dependencies**: `mysql2` overridden to 3.27.0 (high-severity advisory; pulled in by Prisma and
  Better Auth, never loaded with Postgres). The review E2E finds its article by search instead of
  assuming the oldest-first queue fits on one page.

Verified: `typecheck` ✅ · `lint` ✅ · `test` 86/86 ✅ · `build` ✅ · `test:e2e` 71 passed, 17 skipped (desktop-only on mobile) ✅ ·
`npm audit --omit=dev` 0 vulnerabilities · security headers and anonymous probes on a production build (SECURITY.md)
· backup + restore check (all key tables match) · load test: 210–360 req/s per page at 50 connections,
p99 ≤ 421 ms, no errors · retention job run against the local database · audit-log triggers present.
Not verified on this machine: Docker images, the compose stack and ClamAV (no Docker here). CI starts
`docker-compose.prod.yml` for that (`scripts/smoke-production.sh`, D32). Real Scaleway storage, SMTP, DNS
and public certificates can only be verified on staging.

## Local environment notes

- Dev machine has no Docker. Per owner's choice, Postgres 17, MinIO, Mailpit and ffmpeg run as Homebrew
  services. Node 24 LTS is installed keg-only at `/opt/homebrew/opt/node@24` (the global Node 23 is not
  supported by Prisma 7); `.nvmrc` pins 24.
- `docker-compose.yml` is for local use, `docker-compose.prod.yml` for servers. Neither has been run on
  this machine.

## Known issues / deferred

- E2E runs against a reused local database; tests create uniquely named data and do not assume an
  empty database. CI starts from a fresh one.
- `/admin/e-postmaler` is not built: email templates stay in code (D26). No impersonation (D27).
- Media library for staff is `/dashboard/media?visning=alle` (linked from the admin menu) rather than a
  separate `/admin/media`.
- Removed two settings nothing read (cookie notice texts, hero image). Cookie and embed-consent wording
  lives in `messages/nb.json` (D9).
- GDPR export/deletion is self-service for professionals (D29), and administrators can delete other
  accounts (D39); there is no separate `/admin/eksport`.
  Per-list CSV exports exist for articles, users and the audit log.
- HLS video output (optional flag in the plan) is not implemented; MP4 at 720p/1080p is served.
- ClamAV has not run on this machine (not installed via Homebrew); the clamd client is unit-tested, CI
  scans the EICAR file and a 500 MB stream with the real scanner, and
  `CLAMAV_ENABLED=true` is enforced for deployed environments. Verify with the EICAR file in staging.
- Profile bio is edited as plain paragraphs (D18).
