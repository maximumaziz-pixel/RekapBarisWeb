#!/usr/bin/env bash
set -euo pipefail

# Nightly backup of the Rekap Baris PostgreSQL database and user uploads.
# Install it as a cron job on the VPS (see README section 3) and always keep
# a copy outside the VPS: a dump stored on the same disk is not a backup.
#
# Credentials are never stored in this file. Point PGPASSFILE at a ~/.pgpass
# entry (mode 0600) for the pg_dump user, or export PGPASSWORD via cron.
#
#   APP_DIR         application checkout on the VPS
#   BACKUP_DIR      local staging directory for the archives
#   RETENTION_DAYS  how long local archives are kept before deletion
#   REMOTE          optional rclone target for off-site copies, e.g. r2:rekapbaris-backups
#   PGPASSFILE      optional pgpass file so cron can authenticate pg_dump
#   PGHOST/PGPORT/PGUSER  connection settings; host/user must match the pgpass entry

APP_DIR="${APP_DIR:-/var/www/rekapbaris}"
BACKUP_DIR="${BACKUP_DIR:-/var/backups/rekapbaris}"
RETENTION_DAYS="${RETENTION_DAYS:-14}"
DATABASE_NAME="${DATABASE_NAME:-rekapbaris_db}"
REMOTE="${REMOTE:-}"
PGHOST="${PGHOST:-127.0.0.1}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-rekapbaris_user}"

umask 077
mkdir -p "$BACKUP_DIR"

stamp="$(date +%Y%m%d-%H%M%S)"

# Custom-format dump: portable across PostgreSQL versions and readable with
# pg_restore --list, which the verification step below relies on.
db_file="$BACKUP_DIR/db-$stamp.dump"
pg_dump --format=custom --no-owner --no-acl --host="$PGHOST" --port="$PGPORT" --username="$PGUSER" --file="$db_file" "$DATABASE_NAME"
pg_restore --list "$db_file" >/dev/null

# Uploads contain registration proofs and member documents submitted by users.
for dir in uploads private-uploads; do
  if [ -d "$APP_DIR/$dir" ]; then
    tar -czf "$BACKUP_DIR/$dir-$stamp.tar.gz" -C "$APP_DIR" "$dir"
  fi
done

# Drop local archives older than the retention window.
find "$BACKUP_DIR" -type f -mtime +"$RETENTION_DAYS" -delete

# Copy fresh archives to off-site storage when rclone is configured.
if [ -n "$REMOTE" ] && command -v rclone >/dev/null 2>&1; then
  rclone copy "$BACKUP_DIR" "$REMOTE"
fi

echo "Backup complete: $stamp"
