#!/usr/bin/env bash
# Nightly backup of the database and uploaded photos. Keeps the last 14 days.
# Add to crontab (crontab -e):   30 2 * * *  /home/deploy/saanjh/deploy/backup.sh >> /home/deploy/backup.log 2>&1
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$HOME/backups}"
STAMP="$(date +%F-%H%M)"
DB_NAME="${DB_NAME:-saanjh}"

mkdir -p "$BACKUP_DIR"
mongodump --db "$DB_NAME" --archive="$BACKUP_DIR/$DB_NAME-$STAMP.archive.gz" --gzip
tar -czf "$BACKUP_DIR/uploads-$STAMP.tar.gz" -C "$APP_DIR/server" uploads

find "$BACKUP_DIR" -name '*.gz' -mtime +14 -delete
echo "$(date) backup ok: $STAMP"

# Restore:  mongorestore --archive=FILE.archive.gz --gzip --drop
