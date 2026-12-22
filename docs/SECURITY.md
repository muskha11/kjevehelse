# Security review

Review of KjeveHelse before launch (2026-12-21). It maps each risk to the control that addresses it
and to how the control was verified. The design is in [`PLAN.md` §5](PLAN.md#5-security-model);
decisions are in [`DECISIONS.md`](DECISIONS.md).

**Scope:** the web app, worker, database, object storage and email. Out of scope: the hosting
platform, DNS, the CDN and the email provider. Those are covered in the launch checklist in
[`DEPLOYMENT.md`](DEPLOYMENT.md).

## What we protect

| Asset                                                 | Why it matters                                                           |
| ----------------------------------------------------- | ------------------------------------------------------------------------ |
| Published health information                          | Patients act on it. Tampering or unreviewed content is the biggest harm. |
| Staff accounts (ADMIN, EDITOR)                        | They can publish, approve professionals and change roles.                |
| Professionals' personal data and credential documents | HPR number, authorisation documents, contact details.                    |
| Contact messages                                      | People may write about their health despite the warning on the form.     |
| Audit log                                             | The record of who approved and published what.                           |

The site does not collect patient health data. There are no patient accounts, and analytics count
page views without cookies or identifiers.

## Threats and controls

| #   | Threat                                           | Control                                                                                                                                                                                                                                          | Verified by                                                                                                                                                |
| --- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| T1  | Account takeover of staff                        | Argon2id passwords (minimum 12 characters). TOTP 2FA required before any admin page or action. Login rate limited per IP and per account. Sessions are database-backed and revocable. Staff sign-ins are audited.                                | E2E: staff without 2FA are sent to enrolment. Unit: policy denies staff without 2FA. Rate limit E2E.                                                       |
| T2  | Privilege escalation                             | A single `can()` policy, checked in every server action and route handler, not just in the proxy. Role changes are admin only, never on your own account and never the last admin, and they sign the user out.                                   | Policy unit tests. E2E: editor gets 403 on user admin. Anonymous curl probes (below).                                                                      |
| T3  | Unreviewed or tampered health content            | Only staff with 2FA can approve and publish. Transitions are guarded with optimistic locking (D22). Each article shows the published revision only. Every decision is audited.                                                                   | Workflow unit tests. E2E for review, schedule and unpublish.                                                                                               |
| T4  | Stored XSS through articles and pages            | The editor's JSON is validated against a strict schema, and our own renderer escapes every text node and attribute. No user HTML is rendered. Links are restricted to http, https and mailto. CSP with a per-request nonce and `strict-dynamic`. | Schema and renderer unit tests. CSP header checked on a production build.                                                                                  |
| T5  | Malicious uploads                                | Presigned uploads are signed with exact size and type. File types are checked again by content (magic bytes). SVG is refused. ClamAV scans before processing. Images are re-encoded, which strips metadata. Originals stay in a private bucket.  | E2E: HTML disguised as JPEG is refused, SVG is refused, a size mismatch is rejected. ClamAV client unit tests.                                             |
| T6  | SSRF                                             | Only DOI and PMID lookups reach outside, to two fixed hosts, with validated identifiers, no redirects, a timeout and a size cap. No user-supplied URL is ever fetched.                                                                           | Unit tests on the lookup.                                                                                                                                  |
| T7  | CSRF                                             | Server actions have Next's built-in origin check. Route handlers compare `Origin` with `APP_URL`. Session cookies are SameSite=Lax.                                                                                                              | Probe: presign without Origin → 403.                                                                                                                       |
| T8  | Brute force, spam and enumeration                | Rate limits on login, registration, reset, resend, 2FA, contact, feedback, search, upload, lookup and account deletion. Turnstile and a honeypot on public forms. Neutral messages on reset and registration.                                    | Rate limit E2E. Contact form E2E.                                                                                                                          |
| T9  | Internal endpoints abused                        | `/api/internal/*` requires a Bearer secret, compared in constant time.                                                                                                                                                                           | Probes: no token → 401, wrong token → 401.                                                                                                                 |
| T10 | Open redirects                                   | Login `?neste=` only accepts same-site paths. Admin redirects only allow site paths or https targets, and refuse loops, chains and reserved paths.                                                                                               | Unit tests (`redirects.test.ts`, auth redirect tests).                                                                                                     |
| T11 | Audit trail erased                               | Database triggers: no UPDATE and no TRUNCATE on `audit_log`, and no DELETE of entries younger than 5 years, whichever role connects. Exports are themselves audited.                                                                             | Triggers listed in `pg_trigger` after migrating. Deleting an account leaves its audit entries in place (GDPR E2E).                                         |
| T12 | Personal data leaking through logs or monitoring | pino redacts emails, names, IPs and tokens. Sentry runs on the server only, with no user, headers, cookies, bodies, query strings or breadcrumbs.                                                                                                | `observability.test.ts`.                                                                                                                                   |
| T13 | Clickjacking and other browser attacks           | `frame-ancestors 'none'` and `X-Frame-Options: DENY`. COOP same-origin, nosniff, strict referrer policy and a restrictive Permissions-Policy. HSTS with preload in production.                                                                   | Headers checked on a production build.                                                                                                                     |
| T14 | Vulnerable dependencies                          | `npm audit --omit=dev --audit-level=high` in CI. Renovate keeps dependencies updated.                                                                                                                                                            | `npm audit --omit=dev`: 0 (2026-12-22). `mysql2` (via Prisma and Better Auth, never loaded with Postgres) is overridden to 3.27.0 for GHSA-f763-mv98-7rv9. |
| T15 | Data loss                                        | Daily `pg_dump` backups. A restore check runs in CI and should run monthly in production. Object storage uses versioning (see DEPLOYMENT).                                                                                                       | `scripts/restore-check.sh`: all key tables restored with matching counts.                                                                                  |

## Probes against a production build (2026-12-21)

| Request (anonymous)                                           | Result                      |
| ------------------------------------------------------------- | --------------------------- |
| `GET /admin`, `/admin/brukere/eksport`, `/admin/logg/eksport` | 307 → `/logg-inn?neste=…`   |
| `GET /dashboard/konto/eksport`, preview of any article        | 307 → `/logg-inn?neste=…`   |
| `POST /api/internal/revalidate` without or with a wrong token | 401                         |
| `POST /api/uploads/presign` without Origin                    | 403                         |
| `POST /api/uploads/presign` with Origin, no session           | 401                         |
| `GET /sok?q=<script>alert(1)</script>`                        | Rendered escaped, no script |

## Accepted risks and follow-ups

- **ClamAV has not run on the development machine.** The client is unit-tested, and the app refuses to
  start in production with scanning off. Verify with the EICAR test file in staging before launch.
- **Contact messages may contain health details.** We cannot prevent people from writing them. The
  form warns against it, the inbox reminds staff, and messages are deleted after 12 months (D28).
- **Audit entries keep the email of a deleted account for up to 5 years.** They form the security
  record (GDPR Art. 17(3)(b) and (e)). This needs to be stated in the privacy notice (D29).
- **No third-party penetration test yet.** It is recommended before or soon after launch.
- **`style-src 'unsafe-inline'`.** It is needed by Next's injected styles. Scripts are nonce-locked,
  so the remaining risk is limited to CSS-based tricks.
