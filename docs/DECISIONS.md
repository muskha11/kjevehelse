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
after admin approval, except when an administrator makes the change (D39). Rationale: keeps profiles current without letting someone silently change credentials.

**D7 – Hosting target: Hostinger VPS (EU) with Docker Compose.** The worker needs ffmpeg and ClamAV,
which serverless hosts cannot run. Vercel + Neon EU + separate worker VM is documented as alternative.
The original target was Hetzner; the owner chose Hostinger in December 2026. Hostinger's ordinary web
hosting is not enough, because it runs neither Docker nor permanent worker processes.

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

**D22 – Editorial workflow is an explicit state machine.** `src/lib/workflow.ts` is the single table of
allowed transitions (start review, request changes, approve, publish, schedule, unschedule, reject,
unpublish, republish); the server checks it inside a transaction guarded on the expected status, so two
reviewers cannot act on stale state. Only `ADMIN`/`EDITOR` with 2FA can publish. Rejecting or requesting
changes needs a message, which becomes a comment the author sees. Rejecting a new revision of a live
article keeps the live version (D17). Scheduled publishing runs in the worker every minute; the article
must already be approved.

**D23 – Redirects are applied where a request would otherwise 404.** Both not-found pages, and the
dynamic public pages when their record is missing (`redirectOrNotFound`), look the path up in the
`redirect` table (one indexed query) and answer 308/307 instead of the 404; hits are counted there.
Requests that resolve normally never pay for the lookup, and admin changes apply at once. An earlier
version kept an in-memory map in the proxy, refreshed in the background; it was dropped in Phase 6
because Next.js documents that Proxy must not rely on shared module state, and the refresh proved
unreliable under load (stale for minutes in E2E). The proxy now only forwards `x-pathname` and
`x-search`. Internal targets keep the query string unless they have their own. Moving a published
page, category or tag creates `old → new` automatically, retargets existing redirects instead of
chaining them, and drops a redirect away from the new address.

**D24 – Pages and FAQ are edited directly by staff, with revisions.** Pages (topic and static) have no
review queue: only staff with 2FA can edit them, every save with changed text creates a revision, and
"publish" points the page at a revision. Restoring copies an old revision as a new one. Topic pages get
a "medically reviewed" date and name only when the editor ticks the box on publish. FAQ answers use the
restricted rich-text schema (no headings, tables, media or citations).

**D25 – Categories and tags take effect immediately.** They are site structure, not article text, so
they are not part of article revisions or review. Categories in use cannot be deleted; deleting a tag
removes it from articles.

**D26 – Email templates stay in code.** The plan listed `/admin/e-postmaler`. Editable templates would
add a template language, escaping rules and a preview to the attack surface for text that rarely
changes. Emails are built in `src/server/mail/messages.ts` with all wording in `messages/nb.json`, so
copy changes are a reviewed code change.

**D27 – No impersonation.** `user:impersonate` exists in the policy but no UI uses it. Acting as another
user would let staff see and change data in someone else's name; support is handled from the admin
screens instead. Revisit only with a separate audit trail and the user's consent.

**D28 – Contact messages are deleted after 12 months.** A daily worker job removes older messages and
writes an audit entry with the count. Staff are told in the inbox that messages may contain health
details and should not be copied elsewhere.

**D29 – Account deletion erases, but keeps the audit trail.** Professionals export (JSON) and delete their
own account under Konto og sikkerhet; deletion needs the password and typing «SLETT». It deletes the
profile, credential documents, all of the user's articles (published ones too: they are the author's
work, and public pages already hide articles by deleted authors), unused files, sessions and
notifications, and anonymises the user row (kept so that history stays consistent). Audit entries are
not changed: the log is append-only and kept 5 years as the security record (GDPR Art. 17(3)(b)/(e)).
The privacy notice must say so. Staff cannot delete themselves; another admin demotes them first, so
the site cannot lose its last administrator this way.

**D30 – The audit log is protected in the database, not by role grants.** Triggers refuse UPDATE and
TRUNCATE on `audit_log`, and DELETE of rows younger than 5 years, whichever role connects. Splitting app
and worker into separate roles would not work cleanly because both run pg-boss DDL; the triggers give
the same guarantee with one role and also bind anyone with direct database access.

**D31 – Error reporting is server-only.** Sentry (`@sentry/node`) runs in the app (instrumentation hook)
and the worker (failed jobs). No browser SDK: no third-party script, no CSP exception and no visitor data
in a US-reachable service. Events are scrubbed of user, headers, cookies, bodies, query strings and
breadcrumbs. Use an EU Sentry organisation.

**D32 – Separate production compose file with Caddy.** `docker-compose.prod.yml` is not an overlay on the
local file: overlays merge port lists and default passwords, so a mistake would expose the database. It
has no default secrets, only Caddy publishes ports, and the server's `.env` selects it through
`COMPOSE_FILE`. Caddy overwrites `X-Real-IP`, which rate limiting trusts. CI starts this exact file
(`scripts/smoke-production.sh`).

**D33 – Uploads must work beyond MinIO.** MinIO accepts presigned URLs that hosted providers refuse, so
the S3 client adds no automatic checksums, and encryption of browser uploads comes from the bucket's
default instead of a signed header. `S3_FORCE_PATH_STYLE` stays true in production because the CSP allows
the `S3_ENDPOINT` origin only. On Scaleway, bucket policies deny everyone they do not name, so
`scripts/setup-storage.ts` also names the site's own IAM application (`S3_POLICY_PRINCIPAL`).

**D34 – AI tools may find and quote the content, not train on it.** `robots.txt` declares
`Content-Signal: search=yes, ai-input=yes, ai-train=no`. This is a stated policy, not a technical block;
the owner can change it in `src/app/robots.ts`. `/llms.txt` lists published pages only.

**D35 – Public read-only MCP server.** `/mcp` offers search and page reading, announced by
`/.well-known/mcp/server-card.json`. It has no sign-in, sessions or write access, reuses the public page
queries (so drafts stay private), always returns the medical disclaimer, is rate limited per IP, and
never logs queries because they can reveal health concerns.

**D36 – The Hostinger mailbox sends the email.** `post@kjevehelse.no` has to exist to receive replies, so
its SMTP service also sends the site's few messages instead of a separate transactional provider. The app
only needs SMTP settings, so a dedicated provider can replace it if volume grows.

**D37 – No blanket claim of professional review.** The default texts do not say that all content is written
or reviewed by professionals. Each page and article shows its own review status and reviewer instead.

**D38 – Rejected and unconfirmed registrations are deleted after 6 months.** The daily job erases accounts
that never got past registration: rejected ones 183 days after the rejection, and ones whose email address
was never confirmed 183 days after registering. It uses the same erasure as self-service deletion (D29),
documents included. Confirmed registrations waiting for an administrator, suspended accounts and anyone
who has been approved are not touched. If storage fails, the file's row is kept and the next run retries.

**D39 – Administrators can do everything themselves (owner's decision).** The administrator is
responsible for the site and must be a qualified health professional. So an administrator can publish
any draft at once (`article:publishDirect`), their own included, is then recorded as its professional
reviewer, takes articles out of review to edit them, changes any profile without approval, and deletes
any article or any other account (`user:delete`: own password plus typed confirmation). Editors keep the
separate review and approval steps. The submission checklist still applies to everyone. What stays
blocked protects the site, not the content: changing or deleting one's own account's role (there is
always one administrator left), editing the audit log, skipping two-factor login, and signing in as
someone else (D27). Everything above is written to the audit log, and the person concerned is notified.
