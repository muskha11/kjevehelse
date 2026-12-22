# Launch checklist: what a person must do

The code is complete and tested. These steps need accounts, decisions or professional judgement, so
they cannot be done from the repository. The technical steps are explained in
[`DEPLOYMENT.md`](DEPLOYMENT.md).

## Accounts and keys

- [ ] **Domain:** register `kjevehelse.no` (or the chosen name) at a Norwegian registrar (Norid
      accredited).
- [ ] **Server:** a Hetzner Cloud project in Falkenstein or Helsinki (CX32 or larger: ffmpeg and ClamAV
      need about 4 GB RAM), optionally with Coolify.
- [ ] **Database:** decide between a managed EU Postgres 17 and the container with nightly backups.
- [ ] **Object storage:** Scaleway (fr-par/nl-ams) or Cloudflare R2 (EU jurisdiction). Two buckets plus
      one for backups. Turn on versioning for the private and backup buckets.
- [ ] **Email:** an EU transactional provider. Verify the domain and add SPF, DKIM and DMARC.
- [ ] **Cloudflare Turnstile:** a site key and secret for the domain (replace the test keys).
- [ ] **Sentry** (optional): an EU organisation (`de.sentry.io`). Set `SENTRY_DSN`.
- [ ] **Secrets:** generate `BETTER_AUTH_SECRET` and `INTERNAL_API_SECRET` (`openssl rand -base64 48`)
      and store them only in the platform's secret store.
- [ ] **Uptime monitoring** of `/api/health` (e.g. Better Stack or UptimeRobot), plus an alert email.

## Legal and privacy

- [ ] **Data processing agreements** with the host, storage, email provider and (if used) Sentry.
- [ ] **Record of processing activities** (protokoll, GDPR Art. 30): professionals' accounts, contact
      messages, audit log, backups.
- [ ] **Privacy notice** (`/personvern`): describe what is stored and for how long. Contact messages
      are kept 12 months, audit log 5 years (it keeps a deleted account's email, D29), backups 30
      days plus 12 monthly. Analytics are cookieless. Name the processors, explain self-service
      export and deletion, and give a contact address.
- [ ] **Cookie page** (`/informasjonskapsler`): the only cookie is the sign-in session. The theme
      choice and the consent to load YouTube/Vimeo are kept in the browser's localStorage and never
      sent to the server.
- [ ] **Accessibility statement** (`/tilgjengelighet`): required for many Norwegian sites
      (uustatus.no). Base it on the axe-tested WCAG 2.2 AA templates and a manual screen-reader check.
- [ ] **Terms for authors** (`/vilkar-for-forfattere`) and **editorial policy**
      (`/redaksjonell-praksis`): who reviews, how sources are required, how corrections work.

## Content (needs health professionals)

- [ ] **Review every seeded page.** They were imported as `DRAFT`/`NEEDS_REVIEW` and must be read by a
      qualified dentist or physiotherapist before publishing. Tick "faglig gjennomgått" on publish.
- [ ] **Replace every placeholder:** search for `[PLASSHOLDER]` and `[KILDE MÅ LEGGES TIL]`. No figure,
      study or quote may stay without a real, checkable source.
- [ ] **FAQ:** review and publish each answer.
- [ ] **Homepage texts** under Administrasjon → Forside.
- [ ] **Recruit the first professionals** and approve them after an HPR check.
- [ ] Production must **not** use `--demo` (the seed refuses it).

## Before going live

- [ ] Deploy to a staging host (e.g. `staging.kjevehelse.no`; indexing is blocked automatically) and
      walk through register → approve → write → review → publish.
- [ ] Upload the EICAR test file on staging: it must be quarantined.
- [ ] Run `npm run load-test -- https://staging.…` and `scripts/restore-check.sh` on a real backup.
- [ ] Build the Docker images once (`docker compose build`). They have not been built on the
      development machine (no Docker there).
- [ ] Manual check with a screen reader (VoiceOver/NVDA) on the homepage, an article, search and
      the contact form.
- [ ] Consider an external penetration test (see SECURITY.md, accepted risks).
- [ ] Go live: switch DNS, check TLS, submit the sitemap in Google Search Console, then submit the
      domain to hstspreload.org.
