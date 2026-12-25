# syntax=docker/dockerfile:1.7
# Multi-stage build. Targets: app (Next.js standalone), worker (jobs + ffmpeg), migrate (one-off).
ARG NODE_IMAGE=node:24-alpine

FROM ${NODE_IMAGE} AS base
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app

# --- dependencies -------------------------------------------------------------
FROM base AS deps
RUN apk add --no-cache libc6-compat
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
# Dummy URL: `prisma generate` (postinstall) only needs a syntactically valid value.
RUN --mount=type=cache,target=/root/.npm DATABASE_URL=postgresql://x:x@localhost:5432/x npm ci

# --- build --------------------------------------------------------------------
FROM base AS build
COPY --from=deps /app/node_modules ./node_modules
COPY . .
# Build-time env: only what Next needs to compile; runtime values are injected by the platform.
ARG APP_URL=http://localhost:3000
ARG S3_PUBLIC_URL=http://localhost:9000/kjevehelse-public
ARG NEXT_PUBLIC_TURNSTILE_SITE_KEY=1x00000000000000000000AA
ARG NEXT_PUBLIC_PLAUSIBLE_DOMAIN=
ENV SKIP_ENV_VALIDATION=1 APP_URL=${APP_URL} S3_PUBLIC_URL=${S3_PUBLIC_URL} \
    NEXT_PUBLIC_TURNSTILE_SITE_KEY=${NEXT_PUBLIC_TURNSTILE_SITE_KEY} \
    NEXT_PUBLIC_PLAUSIBLE_DOMAIN=${NEXT_PUBLIC_PLAUSIBLE_DOMAIN}
RUN DATABASE_URL=postgresql://x:x@localhost:5432/x npx prisma generate && npm run build

# --- app ----------------------------------------------------------------------
FROM base AS app
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S app && adduser -S app -G app
COPY --from=build --chown=app:app /app/.next/standalone ./
COPY --from=build --chown=app:app /app/.next/static ./.next/static
USER app
EXPOSE 3000
CMD ["node", "server.js"]

# --- worker -------------------------------------------------------------------
FROM base AS worker
ENV NODE_ENV=production
RUN apk add --no-cache ffmpeg && addgroup -S app && adduser -S app -G app
COPY --from=deps --chown=app:app /app/node_modules ./node_modules
COPY --from=build --chown=app:app /app/src ./src
COPY --chown=app:app worker ./worker
COPY --chown=app:app package.json tsconfig.json ./
COPY --chown=app:app messages ./messages
USER app
CMD ["npx", "tsx", "worker/index.ts"]

# --- migrate (run once per deploy) --------------------------------------------
FROM base AS migrate
ENV NODE_ENV=production
COPY --from=deps /app/node_modules ./node_modules
COPY --from=build /app/src ./src
COPY package.json tsconfig.json prisma.config.ts ./
COPY prisma ./prisma
COPY scripts ./scripts
COPY messages ./messages
# Migrations and bucket setup only. Seeding is a separate, explicit first-deploy step
# (docs/DEPLOYMENT.md §3): re-running it on every release would recreate deleted pages.
CMD ["sh", "-c", "npx prisma migrate deploy && npx tsx scripts/setup-storage.ts"]

# --- backup (run from cron, see docs/DEPLOYMENT.md) ----------------------------
# Same major version as the server: pg_dump refuses to dump a newer one.
FROM postgres:17-alpine AS backup
RUN apk add --no-cache aws-cli bash
WORKDIR /app
COPY scripts/backup.sh scripts/restore-check.sh ./scripts/
ENTRYPOINT ["bash"]
CMD ["scripts/backup.sh", "/backups"]
