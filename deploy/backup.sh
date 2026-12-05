#!/usr/bin/env sh
# Writes a compressed PostgreSQL dump to deploy/backups/ and keeps the newest 14.
# Run from anywhere: deploy/backup.sh   (schedule it with cron; see deploy/README.md)
set -eu

cd "$(dirname "$0")"
mkdir -p backups
chmod 700 backups
file="backups/sportdesk-$(date -u +%Y%m%dT%H%M%SZ).dump"

docker compose -f compose.yaml --env-file .env exec -T postgres \
  pg_dump --username sportdesk --format custom sportdesk > "$file"
chmod 600 "$file"

ls -1t backups/sportdesk-*.dump | tail -n +15 | xargs -r rm --
echo "Backup written: deploy/$file"
