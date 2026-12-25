#!/usr/bin/env bash
# Builds and starts the real production stack (docker-compose.prod.yml) with throwaway secrets and
# checks what unit and browser tests cannot: images, HTTPS, network exposure, virus scanning, backup.
# Runs in CI. It refuses to run next to an existing .env, so it cannot touch a real deployment.
set -euo pipefail
# With pipefail, use `grep > /dev/null` and not `grep -q`: -q closes the pipe while docker writes.
cd "$(dirname "$0")/.."

[[ ! -e .env ]] || { echo "refusing to run: .env exists" >&2; exit 1; }

secret() { openssl rand -hex 32; }
# Start from the template so that a variable missing from it fails here, not on the server.
cp .env.production.example .env
cat >> .env <<EOF
COMPOSE_FILE=docker-compose.prod.yml:docker-compose.smoke.yml
SITE_HOST=localhost
REDIRECT_HOST=www.localhost
ACME_EMAIL=ci@example.com
POSTGRES_PASSWORD=$(secret)
BETTER_AUTH_SECRET=$(secret)
INTERNAL_API_SECRET=$(secret)
S3_ENDPOINT=http://minio:9000
S3_ACCESS_KEY_ID=kjevehelse
S3_SECRET_ACCESS_KEY=kjevehelse-dev-secret
S3_PUBLIC_URL=http://minio:9000/kjevehelse-public
SMTP_HOST=mailpit
SMTP_PORT=1025
SMTP_SECURE=false
NEXT_PUBLIC_TURNSTILE_SITE_KEY=smoke-test
TURNSTILE_SECRET_KEY=smoke-test
BACKUP_S3_URI=s3://kjevehelse-private/smoke-backup
BACKUP_S3_ACCESS_KEY_ID=kjevehelse
BACKUP_S3_SECRET_ACCESS_KEY=kjevehelse-dev-secret
SEED_ADMIN_PASSWORD=$(secret)
EOF

finish() {
  local status=$?
  if ((status != 0)); then
    docker compose ps --all || true
    docker compose logs --tail 60 || true
  fi
  docker compose --profile tools down --volumes --remove-orphans > /dev/null 2>&1 || true
  rm -f .env
  exit "$status"
}
trap finish EXIT

step() { printf '\n== %s\n' "$*"; }
fail() { echo "FAILED: $*" >&2; exit 1; }
web() { curl --silent --show-error --insecure --max-time 20 "$@"; }

step "Only the web server is reachable from outside"
exposed=$(docker compose --profile tools config --format json |
  jq -r '.services | to_entries[] | select((.value.ports // []) | length > 0) | .key')
[[ "$exposed" == "caddy" ]] || fail "services with published ports: $exposed"

step "Build and start"
docker compose --profile tools build
docker compose up --detach
docker compose run --rm seed

step "HTTPS, redirects and headers"
for _ in {1..15}; do
  web --fail https://localhost/api/health > /dev/null 2>&1 && break
  sleep 2
done
web --fail https://localhost/api/health | grep '"status":"ok"' > /dev/null || fail "health"
[[ "$(web -o /dev/null -w '%{http_code}' https://localhost/)" == 200 ]] || fail "homepage"
[[ "$(web -o /dev/null -w '%{redirect_url}' http://localhost/sok)" == "https://localhost/sok" ]] ||
  fail "HTTP is not redirected to HTTPS"
www=$(web -o /dev/null -w '%{redirect_url}' --resolve www.localhost:443:127.0.0.1 https://www.localhost/sok)
[[ "$www" == "https://localhost/sok" ]] || fail "www redirect goes to '$www'"
login=$(web -o /dev/null -w '%{redirect_url}' https://localhost/admin)
[[ "$login" == "https://localhost/logg-inn"* ]] || fail "login redirect goes to '$login'"
web -o /dev/null -D - https://localhost/ | grep -i '^strict-transport-security:' > /dev/null || fail "no HSTS"

step "A visitor cannot fake their address"
# 60 requests a minute are allowed per address. Each request claims a new one, so the limit only
# triggers if Caddy replaces the claim with the real address.
codes=$(for i in {1..65}; do
  web -o /dev/null -w '%{http_code}\n' https://localhost/api/auth/get-session \
    -H "X-Real-IP: 203.0.113.$i" -H "X-Forwarded-For: 203.0.113.$i"
done)
grep -q 429 <<< "$codes" || fail "rate limit avoided with a fake address: $(tr '\n' ' ' <<< "$codes")"

step "Worker and virus scanner"
for _ in {1..30}; do
  docker compose logs worker | grep 'worker started' > /dev/null && break
  sleep 2
done
docker compose logs worker | grep 'worker started' > /dev/null || fail "worker did not start"
docker compose exec -T worker ffmpeg -version > /dev/null || fail "ffmpeg"
docker compose exec -T worker npx tsx - <<'TS' || fail "virus scan"
import { scanStream } from "./src/server/media/clamav";

const target = { host: "clamav", port: 3310 };
// The standard harmless test file, in two parts so that this script is not flagged itself.
const eicar = "X5O!P%@AP[4\\PZX54(P^)7CC)7}$EICAR" + "-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*";

async function* megabytes(count: number) {
  const block = Buffer.alloc(1024 * 1024);
  for (let i = 0; i < count; i++) yield block;
}
async function* once(text: string) {
  yield Buffer.from(text);
}

void (async () => {
  const virus = await scanStream(once(eicar), target);
  const video = await scanStream(megabytes(500), target);
  console.log({ virus, video });
  process.exit(!virus.clean && video.clean ? 0 : 1);
})();
TS

step "Backup, upload and restore"
docker compose run --rm backup | grep 'uploaded to' || fail "backup upload"
dump=$(docker compose run --rm backup -c 'ls -1 /backups/*.dump | tail -1' | tr -d '\r')
docker compose run --rm backup scripts/restore-check.sh "$dump"

step "A second start changes nothing"
docker compose up --detach
web --fail --retry 10 --retry-all-errors https://localhost/api/health > /dev/null || fail "restart"

printf '\nProduction smoke test passed\n'
