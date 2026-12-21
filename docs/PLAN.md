# KjeveHelse – Implementation Plan

KjeveHelse is a Norwegian (nb-NO) information platform about TMD (kjeveleddslidelser) and jaw pain.
Patients read anonymously; approved health professionals write articles; an administrator approves
every professional and every article before anything becomes public.

This document is the architectural plan. Day-to-day decisions live in [DECISIONS.md](DECISIONS.md),
status in [PROGRESS.md](PROGRESS.md).

---

## 1. Stack

| Concern        | Choice                                                                                                                                                                         | Why                                                                                                                                                                                                                                                                                            |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Framework      | **Next.js 16 (App Router)**, React 19, TypeScript strict                                                                                                                       | RSC + Server Actions + ISR; one codebase for public site, dashboard and admin.                                                                                                                                                                                                                 |
| Runtime        | Node.js ≥ 22 LTS (dev machine has 23)                                                                                                                                          | Required for `sharp`, `argon2`, pg-boss.                                                                                                                                                                                                                                                       |
| Database       | **PostgreSQL 17**                                                                                                                                                              | Full-text search with the `norwegian` dictionary, `unaccent`, `pg_trgm`; also hosts the job queue and rate limiter, so no Redis is needed.                                                                                                                                                     |
| ORM            | **Prisma 7** (stable 7.x, with `@prisma/adapter-pg`)                                                                                                                           | Mature migrations, typed client, seed scripts. Raw SQL (`$queryRaw`, tagged/parameterised) for FTS.                                                                                                                                                                                            |
| Auth           | **Better Auth**                                                                                                                                                                | Email+password, email verification, password reset, TOTP 2FA plugin, DB sessions with rotation, session listing/revocation, all self-hosted. Password hashing overridden to **Argon2id** (`@node-rs/argon2`). Auth.js v5 discourages DB sessions with credentials, which is our main use case. |
| Authorization  | Own policy layer `src/server/policy.ts` → `can(user, action, resource)`                                                                                                        | Single source of truth, unit-tested.                                                                                                                                                                                                                                                           |
| UI             | Tailwind CSS 4 + shadcn/ui (Radix) + lucide-react + `next/font` (Inter + Source Serif 4 for long-form)                                                                         | Accessible primitives, design tokens as CSS variables.                                                                                                                                                                                                                                         |
| i18n           | **next-intl**, single locale `nb`, no URL prefix, all strings in `messages/nb.json`                                                                                            | Easy to add `nn`/`en` later.                                                                                                                                                                                                                                                                   |
| Editor         | **TipTap 3** with custom nodes (callout, figure, gallery, video, embed, citation)                                                                                              | JSON stored; server renders HTML from validated JSON via allowlist renderer.                                                                                                                                                                                                                   |
| Search         | Postgres FTS (`tsvector`, GIN, `norwegian` + `unaccent`) + `pg_trgm` suggestions, behind `SearchService`                                                                       | No extra service; swappable for Meilisearch.                                                                                                                                                                                                                                                   |
| Storage        | S3-compatible (`@aws-sdk/client-s3`), **MinIO** locally; prod: Scaleway Object Storage (fr-par/nl-ams) or Cloudflare R2 EU jurisdiction                                        | Private bucket for originals/documents, public bucket (behind CDN) for derivatives.                                                                                                                                                                                                            |
| Images         | `sharp` in the worker                                                                                                                                                          | EXIF strip, 320–1920 px AVIF/WebP/JPEG, LQIP blur.                                                                                                                                                                                                                                             |
| Video          | **Self-hosted ffmpeg transcoding** in the worker behind `VideoProvider`                                                                                                        | Keeps data in EU, no per-minute vendor cost, no US processor (Mux/Stream) to put in the DPA. MP4 H.264/AAC 720p + 1080p, poster frame. HLS optional (flag).                                                                                                                                    |
| Jobs           | **pg-boss**                                                                                                                                                                    | Runs on Postgres; retries, scheduling (cron for cleanup, sitemap, scheduled publishing).                                                                                                                                                                                                       |
| Virus scan     | **ClamAV** (`clamd` over TCP, INSTREAM) in Docker                                                                                                                              | Files are quarantined until scanned clean.                                                                                                                                                                                                                                                     |
| Email          | Nodemailer (SMTP) + **React Email** templates (nb); **Mailpit** locally                                                                                                        | Provider-agnostic; any EU SMTP (e.g. Postmark EU, Mailgun EU, Scaleway TEM).                                                                                                                                                                                                                   |
| Validation     | Zod 4 everywhere (env, forms, actions, editor JSON)                                                                                                                            |                                                                                                                                                                                                                                                                                                |
| Rate limiting  | Postgres fixed-window limiter (`RateLimit` table, atomic upsert)                                                                                                               | No Redis; abstracted so Upstash can replace it.                                                                                                                                                                                                                                                |
| Bot protection | Cloudflare **Turnstile** (test keys in dev) + honeypot                                                                                                                         |                                                                                                                                                                                                                                                                                                |
| Analytics      | Own cookieless aggregate counters (daily views per path/article), optional Plausible script                                                                                    | No consent needed, no personal data.                                                                                                                                                                                                                                                           |
| Monitoring     | Sentry (optional via env) with PII scrubbing, pino structured logs, `/api/health`                                                                                              |                                                                                                                                                                                                                                                                                                |
| Tests          | Vitest (+ Testing Library), Playwright + `@axe-core/playwright`                                                                                                                |                                                                                                                                                                                                                                                                                                |
| Tooling        | ESLint (flat), Prettier, Husky + lint-staged, GitHub Actions, Renovate                                                                                                         |                                                                                                                                                                                                                                                                                                |
| Deploy         | Dockerfile (multi-stage, non-root) + `docker-compose.yml` (app, worker, postgres, minio, clamav, mailpit); prod on Hetzner (Falkenstein/Helsinki) via Coolify or plain compose | EU hosting, one bill, full control of ffmpeg/ClamAV worker. Vercel + Neon EU documented as alternative (worker must then run elsewhere).                                                                                                                                                       |

## 2. Data model

```mermaid
erDiagram
  User ||--o| ProfessionalProfile : has
  User ||--o{ Session : has
  User ||--o{ Account : "credential"
  User ||--o| TwoFactor : has
  User ||--o{ Article : authors
  User ||--o{ Media : owns
  User ||--o{ Notification : receives
  User ||--o{ AuditLog : "actor"
  ProfessionalProfile ||--o{ ProfessionalDocument : "uploaded"
  ProfessionalDocument }o--|| Media : file
  ProfessionalProfile }o--o| Media : photo
  Article ||--o{ ArticleRevision : versions
  Article }o--|| Category : in
  Article }o--o{ Tag : "ArticleTag"
  Article ||--o{ ArticleEvent : "status history"
  Article ||--o{ ArticleComment : "review comments"
  Article ||--o{ ArticleFeedback : "helpful votes"
  ArticleRevision ||--o{ Reference : cites
  ArticleRevision ||--o{ MediaUsage : uses
  Media ||--o{ MediaUsage : "used by"
  Page ||--o{ PageRevision : versions
  FaqCategory ||--o{ FaqItem : contains
  User {
    string id PK
    string email UK
    bool emailVerified
    string name
    enum role "ADMIN|EDITOR|DENTIST|PENDING_PROFESSIONAL"
    enum status "PENDING|APPROVED|REJECTED|SUSPENDED"
    bool twoFactorEnabled
    datetime deletedAt
  }
  ProfessionalProfile {
    string userId PK
    string slug UK
    enum profession
    string hprNumber
    string title
    json bio
    string[] specialties
    string city
    string county
    bool visible
    enum reviewState "APPROVED|CHANGES_PENDING"
    json pendingChanges
  }
  Article {
    string id PK
    string slug UK
    string authorId FK
    enum status "DRAFT|SUBMITTED|IN_REVIEW|CHANGES_REQUESTED|APPROVED|PUBLISHED|REJECTED|ARCHIVED"
    string draftRevisionId
    string publishedRevisionId
    datetime publishedAt
    datetime scheduledAt
    datetime medicallyReviewedAt
    string reviewedById
    bool featured
    int viewCount
    tsvector searchVector
  }
  ArticleRevision {
    string id PK
    int version
    string title
    string summary
    json content
    string disclosure
    bool rightsConfirmed
    string createdById
  }
  Reference {
    string id PK
    string key
    string authors
    string title
    string journal
    int year
    string doi
    string pmid
  }
  Media {
    string id PK
    string ownerId FK
    enum kind "IMAGE|VIDEO|CAPTION|DOCUMENT"
    enum status "UPLOADING|SCANNING|PROCESSING|READY|QUARANTINED|FAILED"
    string originalKey
    string sha256
    string mime
    int size
    json variants
    string blurDataUrl
  }
  Page {
    string id PK
    string slug UK
    enum kind "TOPIC|STATIC"
    enum status "DRAFT|NEEDS_REVIEW|PUBLISHED"
    string publishedRevisionId
  }
  AuditLog {
    string id PK
    string actorId
    string action
    string targetType
    string targetId
    json before
    json after
    string ip
    datetime createdAt
  }
```

Other tables (not drawn): `Verification` (Better Auth tokens), `Category`, `Tag`, `ArticleTag`,
`FaqCategory`, `FaqItem`, `ContactMessage`, `Notification`, `Redirect`, `BannedWord`,
`SiteSetting` (typed JSON singleton rows: `site`, `homepage`, `uploads`, `cookies`),
`RateLimit`, `DailyStat` (path/date/count), `NewsletterSubscriber` (phase 4 extra).

Key rules:

- **Revisions are immutable once submitted.** An article points at `draftRevisionId` (what the author
  edits) and `publishedRevisionId` (what the public sees). Editing a published article creates a new
  draft revision; the published one stays live until the new one is approved.
- `searchVector` is maintained by a Postgres trigger-free approach: recomputed in the publish
  transaction from the published revision (`setweight` A=title, B=summary, C=body text).
- Users are soft-deleted (anonymised) to keep audit integrity; articles are reassigned or archived.

## 3. Route map

Public (SSR/ISR, `lang="nb"`):

| Route                                                                                                                                                                           | Purpose                                                                                                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/`                                                                                                                                                                             | Forside (CMS-driven sections)                                                                                                                                           |
| `/kunnskap` · `/kunnskap/[slug]`                                                                                                                                                | Kunnskapssenter: core topic pages (hva-er-tmd, symptomer, arsaker, diagnose, behandling, egenbehandling, nar-oppsoke-hjelp, barn-og-unge, tanngnissing, stress-og-sovn) |
| `/artikler` · `/artikler/[slug]`                                                                                                                                                | Article list (search, filter, sort, paginate) and article page                                                                                                          |
| `/kategori/[slug]` · `/emne/[slug]`                                                                                                                                             | Category / tag landing pages                                                                                                                                            |
| `/fagpersoner` · `/fagpersoner/[slug]`                                                                                                                                          | Professional directory and profiles                                                                                                                                     |
| `/sporsmal-og-svar`                                                                                                                                                             | FAQ                                                                                                                                                                     |
| `/sok`                                                                                                                                                                          | Global search (noindex)                                                                                                                                                 |
| `/om-oss`, `/kontakt`, `/for-fagpersoner`, `/personvern`, `/informasjonskapsler`, `/tilgjengelighet`, `/ansvarsfraskrivelse`, `/vilkar-for-forfattere`, `/redaksjonell-praksis` | Static pages (CMS)                                                                                                                                                      |
| `/kjenner-du-deg-igjen`                                                                                                                                                         | Phase-4 extra: client-only self-reflection checklist                                                                                                                    |
| `/rss.xml`, `/sitemap.xml` (split), `/robots.txt`, `/opengraph-image` routes                                                                                                    | Discoverability                                                                                                                                                         |

Auth: `/logg-inn`, `/registrer`, `/glemt-passord`, `/tilbakestill-passord`, `/bekreft-epost`, `/to-faktor`.

Professional dashboard (`/dashboard`, role ≥ PENDING_PROFESSIONAL): `/dashboard`, `/dashboard/artikler`,
`/dashboard/artikler/ny`, `/dashboard/artikler/[id]`, `/dashboard/artikler/[id]/historikk`,
`/dashboard/profil`, `/dashboard/media`, `/dashboard/varsler`, `/dashboard/konto` (password, 2FA, sessions, export, delete).

Admin (`/admin`, ADMIN or EDITOR with limited rights): `/admin`, `/admin/fagpersoner[/id]`,
`/admin/artikler[/id]` (review), `/admin/kategorier`, `/admin/emner`, `/admin/media`, `/admin/forside`,
`/admin/sider[/id]`, `/admin/faq`, `/admin/meldinger`, `/admin/brukere`, `/admin/logg`,
`/admin/viderekoblinger`, `/admin/spamfilter`, `/admin/e-postmaler`, `/admin/innstillinger`, `/admin/eksport`.

Route Handlers: `/api/auth/[...all]` (Better Auth), `/api/health`, `/api/uploads/presign`,
`/api/uploads/complete`, `/api/uploads/multipart/*`, `/api/media/[id]/status`, `/api/references/lookup`,
`/api/search/suggest`, `/api/feedback`, `/api/revalidate` (internal, worker → app), `/api/export/me`.

## 4. Folder structure

```
.
├─ docs/                     PLAN, DECISIONS, PROGRESS, SECURITY_REVIEW, PRIVACY, ACCESSIBILITY, DESIGN_SYSTEM, ADMIN_GUIDE (nb)
├─ messages/nb.json          all UI strings
├─ prisma/                   schema.prisma, migrations/, seed.ts, seed-content/ (nb drafts)
├─ docker/                   Dockerfile parts, minio init, postgres init (extensions)
├─ src/
│  ├─ app/
│  │  ├─ (public)/           public site
│  │  ├─ (auth)/             login, register, reset…
│  │  ├─ dashboard/          professional area
│  │  ├─ admin/              admin panel
│  │  └─ api/                route handlers
│  ├─ components/
│  │  ├─ ui/                 shadcn primitives
│  │  ├─ layout/             header, footer, breadcrumbs, skip link
│  │  ├─ content/            article renderer, TOC, references, video facade
│  │  └─ editor/             TipTap editor + extensions (client)
│  ├─ server/                server-only: db, auth, policy, audit, services/*, search/, storage/, mail/, jobs/
│  ├─ lib/                   isomorphic utils, zod schemas, editor schema, slug, format
│  ├─ i18n/                  next-intl request config
│  ├─ env.ts                 Zod-validated env
│  └─ proxy.ts               (Next 16 middleware) auth gate, CSP nonce, redirects
├─ worker/                   pg-boss worker: image, video, scan, email, cleanup, sitemap, scheduled publish
├─ tests/ (unit) · e2e/ (Playwright)
└─ docker-compose.yml, Dockerfile, .env.example
```

## 5. Security model

- **AuthN**: Better Auth, DB sessions (HttpOnly, Secure, SameSite=Lax, `__Secure-` prefix in prod),
  rotation on login/privilege change, 7-day expiry with sliding refresh, "sign out everywhere".
  Argon2id (m=19 MiB, t=2, p=1 – OWASP baseline). Email verification required before login.
  TOTP 2FA mandatory for ADMIN/EDITOR (enforced in `proxy.ts` + `requireUser()`), encouraged for others.
  Re-authentication (fresh session ≤ 10 min, or password prompt) for password/email change, 2FA changes, account deletion, role changes.
- **AuthZ**: `can(user, action, resource)` in `src/server/policy.ts`; every Server Action / Route Handler
  calls `authorize()` which throws `ForbiddenError`. Data-layer queries are scoped (e.g. `where: { authorId: user.id }` for dentists). `proxy.ts` is only a first coarse gate.
- **Audit**: `audit(actor, action, target, before, after, ip)` for every admin/editor mutation, approvals,
  impersonation views, settings changes, logins of privileged users. Table is append-only (app DB role has no UPDATE/DELETE grant on it in prod; documented).
- **Input**: Zod on every boundary; Prisma parameterised queries; raw SQL only via tagged templates.
- **Rich text**: editor JSON validated against a strict Zod schema (allowed node/mark types and attrs);
  HTML is produced by our own renderer (escaping every text node and attribute) – no `dangerouslySetInnerHTML` of user HTML; embeds only from allowlisted providers, rendered as click-to-load facade with `youtube-nocookie.com` / `player.vimeo.com?dnt=1`.
- **Uploads**: presigned PUT with exact content-length & type; server re-reads first bytes to verify magic
  numbers (`file-type`), size limits and per-user quota from settings; SVG rejected; ClamAV scan before
  processing; originals in private bucket; derivatives content-hash named, `Cache-Control: immutable`.
- **SSRF**: DOI/PMID lookup only to fixed hosts (`api.crossref.org`, `eutils.ncbi.nlm.nih.gov`) with
  validated identifiers; no user-supplied URLs are fetched server-side. oEmbed not used (we parse IDs).
- **Headers**: CSP with per-request nonce (`script-src 'nonce-…' 'strict-dynamic'`), `frame-ancestors 'none'`,
  `frame-src` only YouTube-nocookie/Vimeo/Turnstile, HSTS (prod), `X-Content-Type-Options`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive `Permissions-Policy`.
- **CSRF**: Server Actions have origin checks built in; Better Auth checks Origin; our Route Handlers verify `Origin` against `APP_URL`.
- **Rate limits**: login, register, reset, verify-resend, contact, feedback, search-suggest, presign, DOI lookup.
- **Privacy**: no patient data, cookieless analytics, only essential cookies (session, consent choice), data export + deletion for professionals, retention jobs (contact messages 12 months, audit logs 5 years, rate-limit rows hourly).

## 6. Roadmap

| Phase                | Scope                                                                                                                                                                                                                                                       | Exit criteria                                                             |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- |
| 1 Foundation         | Next.js scaffold, tooling (ESLint, Prettier, Husky, Vitest, Playwright), Docker Compose, env validation, Prisma schema + migrations + seed (incl. nb draft topic content), design system + layout (header/footer/skip link/mega-menu/drawer), next-intl, CI | `typecheck`, `lint`, `test`, `build` pass; homepage shell renders from DB |
| 2 Auth & RBAC        | Better Auth (Argon2id, verification, reset, TOTP), registration with professional fields + document upload, policy layer, audit log, approval flow (approve/reject/suspend with emails), rate limiting                                                      | Unit tests for policy; E2E: register → verify → admin approves            |
| 3 Public site        | Homepage sections, Kunnskapssenter, article list/detail, categories/tags, search + suggestions + highlighting, FAQ, static pages, directory + profiles, contact form, SEO (metadata, OG images, JSON-LD, sitemap, RSS, robots), feedback widget, a11y pass  | E2E + axe clean on all public templates                                   |
| 4 Editor & media     | TipTap editor with all extensions, reference manager (Crossref/PubMed), presigned/multipart uploads, worker pipeline (scan → image/video processing), embeds, media library                                                                                 | Upload validation tests; author can compose a full article                |
| 5 Moderation & admin | Workflow state machine, revisions + diff/restore, comments, notifications + emails, full admin panel (tables, bulk, CSV), homepage CMS, pages, FAQ, inbox, redirects, spam filter, settings, scheduling                                                     | E2E: submit → review → publish → visible; unpublish → gone                |
| 6 Hardening          | Security review doc, full E2E + a11y suite, performance/load test (autocannon), backups + tested restore, Sentry, deployment guide, demo content, README, admin guide (nb)                                                                                  | Definition of done met                                                    |
