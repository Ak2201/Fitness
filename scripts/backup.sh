#!/usr/bin/env bash
# Encrypted backup of your FitPlan database to this Mac (the free Supabase plan has no downloadable backups).
#
#   npm run db:backup            online project (linked); asks for the database password, then a backup passphrase
#   LOCAL=1 npm run db:backup    the local development database
#
# Writes "~/FitPlan Backups/fitplan-<date>.tar.gz.enc" (AES-256, key from your passphrase via PBKDF2).
# Keep the passphrase in your password manager: without it the backup can't be opened.
# Progress photos aren't included; download them from More → Your data → Download photos.
# To open a backup: npm run db:backup:open -- "<file>"
set -euo pipefail

DEST="${BACKUP_DIR:-$HOME/FitPlan Backups}"
STAMP="$(date +%Y-%m-%d-%H%M)"
TARGET=(--remote)
[ "${LOCAL:-}" = "1" ] && TARGET=()

mkdir -p "$DEST"
chmod 700 "$DEST"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
chmod 700 "$TMP"

if [ "${LOCAL:-}" = "1" ]; then WHERE="local"; else WHERE="online"; fi
echo "Dumping schema and data from the $WHERE database…"
supabase db dump ${TARGET[@]+"${TARGET[@]}"} --schema public -f "$TMP/schema.sql"
supabase db dump ${TARGET[@]+"${TARGET[@]}"} --schema public --data-only --use-copy -f "$TMP/data.sql"
date -u +"%Y-%m-%dT%H:%M:%SZ" > "$TMP/created_at.txt"

OUT="$DEST/fitplan-$STAMP.tar.gz.enc"
PASS_ARGS=()
[ -n "${BACKUP_PASSPHRASE:-}" ] && PASS_ARGS=(-pass env:BACKUP_PASSPHRASE)
echo "Encrypting. Choose a backup passphrase (asked twice) and save it in your password manager."
tar -C "$TMP" -czf - schema.sql data.sql created_at.txt |
  openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -salt "${PASS_ARGS[@]+"${PASS_ARGS[@]}"}" -out "$OUT"
chmod 600 "$OUT"
echo "Saved $OUT ($(du -h "$OUT" | cut -f1))"
