#!/usr/bin/env bash
# Database backup: custom-format pg_dump (compressed, restorable table by table).
#   DATABASE_URL=postgres://… scripts/backup.sh [output-dir]
# Optional: BACKUP_S3_URI=s3://bucket/prefix uploads the file with the AWS CLI (use an EU bucket,
# with versioning/object lock and a lifecycle rule; see docs/DEPLOYMENT.md). Keeps the last
# BACKUP_KEEP local files (default 14).
set -euo pipefail
umask 077 # dumps contain personal data

: "${DATABASE_URL:?DATABASE_URL must be set}"
out_dir="${1:-./backups}"
keep="${BACKUP_KEEP:-14}"
mkdir -p "$out_dir"
file="$out_dir/kjevehelse-$(date -u +%Y%m%dT%H%M%SZ).dump"

# Prisma-style URLs may carry ?schema=…, which libpq does not understand.
url="${DATABASE_URL%%\?*}"
pg_dump --format=custom --compress=9 --no-owner --no-privileges --file="$file" "$url"
pg_restore --list "$file" > /dev/null # fails if the archive is unreadable
echo "backup written: $file ($(du -h "$file" | cut -f1))"

if [[ -n "${BACKUP_S3_URI:-}" ]]; then
  aws s3 cp "$file" "${BACKUP_S3_URI%/}/$(basename "$file")" --only-show-errors
  echo "uploaded to ${BACKUP_S3_URI%/}/$(basename "$file")"
fi

# Local rotation.
ls -1t "$out_dir"/kjevehelse-*.dump 2>/dev/null | tail -n +"$((keep + 1))" | xargs -r rm --
