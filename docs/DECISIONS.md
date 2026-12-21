# Decisions log

Format: **ID – decision** · context · consequence. Newest last.

**D1 – Prisma 7 (stable 7.x), not Drizzle.** npm `latest` for Prisma is an 8.0 RC; we pin the latest
stable 7.x. Prisma's migration workflow and typed client fit a team that may hand the project over.
Full-text search uses parameterised raw SQL.

**D2 – Better Auth instead of Auth.js v5.** Auth.js recommends JWT sessions with the credentials
provider and has no built-in verification/reset/TOTP flows. Better Auth ships all of these with DB
sessions. Hashing is overridden to Argon2id via `@node-rs/argon2` (prebuilt binaries, no node-gyp).

**D3 – Postgres does everything stateful.** Queue (pg-boss), rate limiting, analytics counters and search
all run in Postgres. Fewer moving parts for a small site; each is behind an interface.

**D4 – Self-hosted ffmpeg for video.** Keeps media inside the EU and avoids a US sub-processor. Implemented
behind `VideoProvider` so Mux/Cloudflare Stream can be added. Output: MP4 H.264/AAC (720p always,
1080p when source ≥ 1080p) + JPEG/WebP poster. HLS is off by default (`VIDEO_HLS=false`).

**D5 – Single locale without URL prefix.** next-intl "without i18n routing" mode, locale `nb`. Adding
`nn`/`en` later means switching to prefixed routing; strings are already centralised.

**D6 – Profile changes after approval are flagged, not blocked.** Low-risk fields (bio, photo, clinic
address, links, languages) go live immediately but raise an admin notification and audit entry.
Credential fields (name, profession, HPR number, title) are stored in `pendingChanges` and only applied
after admin approval. Rationale: keeps profiles current without letting someone silently change credentials.

**D7 – Hosting target: Hetzner (EU) with Docker Compose / Coolify.** The worker needs ffmpeg and ClamAV,
which serverless hosts cannot run. Vercel + Neon EU + separate worker VM is documented as alternative.

**D8 – Object storage: S3 API, MinIO locally, Scaleway Object Storage (Paris/Amsterdam) or
Cloudflare R2 with EU jurisdiction in production.** Two buckets: `private` (originals, documents,
quarantine) and `public` (derivatives, served through CDN with immutable caching).

**D9 – Cookieless first-party analytics.** Daily aggregate counters per path; no IP or UA stored. Therefore
the cookie banner only needs to inform (essential cookies + consent for YouTube/Vimeo facades). Plausible
can be enabled via env.

**D10 – Next.js middleware file is `src/proxy.ts`** (Next 16 renamed `middleware.ts` → `proxy.ts`).

**D11 – Seed content is draft-only.** Kunnskapssenter pages are seeded with status `NEEDS_REVIEW`, contain
no statistics or citations, and use visible `[KILDE MÅ LEGGES TIL]` placeholders where a reference is
required. Nothing seeded is published except legal/static pages marked "utkast" until reviewed.

**D12 – Nonce CSP over Cache Components / PPR.** Next.js 16.5 enables `cacheComponents` by default, but its
docs state that nonce-based CSP requires dynamic rendering and is incompatible with Partial Prerendering
(static shells cannot carry a per-request nonce). The brief requires a strict nonce CSP, so
`cacheComponents` is **off**; pages render per request and the expensive part – database reads – is cached
with `unstable_cache` + tags (`article:<id>`, `articles`, `pages`, `settings`, …). Publishing calls
`revalidateTag(tag, { expire: 0 })` / `updateTag`, which gives the "on-demand revalidation" behaviour.
Trade-off: HTML is not CDN-cacheable; with cached data a page renders in a few ms, which keeps TTFB/LCP well
inside budget for the expected traffic. Static assets and media are still CDN-cached and immutable.

**D13 – One sitemap, not split.** The plan mentioned split sitemaps. Next's `generateSitemaps` produces
`/sitemap/<id>.xml` files without an index, and the site will stay far below the 50 000-URL limit for
years, so a single `sitemap.xml` (rendered on request, never at build time) is simpler and fully valid.
Revisit if the URL count passes ~40 000.

**D14 – Filtered list views are `noindex`.** `/artikler`, category, tag and directory pages are indexable
in their default state only; any `q`, filter, sort or page parameter adds `noindex, follow`, and `/sok`
is always `noindex`. This avoids thin/duplicate pages while keeping every article reachable via links
and the sitemap.

**D15 – Unstable_cache returns JSON.** Cached query results are serialised, so dates in cached query
types are ISO strings (`publishedAt: string`), never `Date`. Components convert with `new Date()` when
formatting. This is enforced by the types in `src/server/queries/*`.

**D16 – Demo content.** `--demo` creates "Demo Tannlege" / "Demo Fysioterapeut" (no login) and four
demo articles marked as such in the text, with references that are explicit `[PLASSHOLDER]` /
`[KILDE MÅ LEGGES TIL]` entries. No real-looking citations are generated.

**D17 – An article stays live while a new revision is reviewed.** "Public" means a published revision
exists and the article is not archived, whatever the status of the newer draft (SUBMITTED, IN_REVIEW,
CHANGES_REQUESTED…). Unpublishing (phase 5) clears `publishedRevisionId` or archives the article.

**D18 – Profile bio is plain paragraphs.** The bio is stored in the restricted rich-text schema but
edited as plain text (blank line = new paragraph). A second rich editor for a few paragraphs adds weight
and accessibility surface for little gain; links belong in the website/booking fields.

**D19 – Upload quota applies to professionals, not staff.** Staff manage site-wide media (homepage,
pages); the quota (admin setting, default 2 GB) protects storage from individual accounts.

**D20 – Browser uploads go directly to object storage.** Presigned PUTs are signed with exact size and
type; larger files use multipart. The app never buffers uploads, which keeps memory flat for 500 MB
videos. Cost: the private bucket needs CORS (origin, PUT, expose ETag) – part of `storage:setup`.

**D21 – Jobs run on pg-boss in the main Postgres.** No Redis to operate; jobs are transactional with
the data they concern and survive restarts. The app only enqueues; the worker owns schedules and
maintenance. If enqueueing fails the upload stays in SCANNING and the 5-minute sweep picks it up.
