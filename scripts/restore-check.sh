#!/usr/bin/env bash
# Proves a backup can be restored: loads it into a throwaway database, compares row counts of
# the key tables with the source, then drops the throwaway database.
#   DATABASE_URL=postgres://… scripts/restore-check.sh backups/kjevehelse-….dump
# ADMIN_DATABASE_URL (a role allowed to CREATE/DROP DATABASE) defaults to DATABASE_URL.
# Run it after every change to the backup setup and at least monthly (docs/DEPLOYMENT.md).
set -euo pipefail

dump="${1:?usage: restore-check.sh <file.dump>}"
: "${DATABASE_URL:?DATABASE_URL must be set}"
src="${DATABASE_URL%%\?*}"
admin="${ADMIN_DATABASE_URL:-$src}"
admin="${admin%%\?*}"
scratch="kjevehelse_restore_check_$(date +%s)"
# Same server, scratch database name.
target="${admin%/*}/$scratch"

cleanup() { psql "$admin" -qtAc "DROP DATABASE IF EXISTS \"$scratch\"" > /dev/null; }
trap cleanup EXIT

psql "$admin" -qtAc "CREATE DATABASE \"$scratch\"" > /dev/null
pg_restore --no-owner --no-privileges --exit-on-error --dbname="$target" "$dump"

status=0
printf "%-22s %10s %10s\n" table source restored
for t in "user" professional_profile article article_revision page page_revision media faq_item audit_log redirect site_setting; do
  a=$(psql "$src" -qtAc "SELECT count(*) FROM \"$t\"")
  b=$(psql "$target" -qtAc "SELECT count(*) FROM \"$t\"")
  mark=""
  # The source may have grown since the dump was taken; fewer rows than the source is expected
  # only for that reason, more rows never.
  if (( b > a )); then mark=" ← more than source"; status=1; fi
  if (( b == 0 && a > 0 )); then mark=" ← empty"; status=1; fi
  printf "%-22s %10s %10s%s\n" "$t" "$a" "$b" "$mark"
done
migrations=$(psql "$target" -qtAc "SELECT count(*) FROM _prisma_migrations WHERE finished_at IS NOT NULL")
echo "migrations applied in restore: $migrations"
(( status == 0 )) && echo "restore check passed" || echo "restore check FAILED"
exit $status
