#!/usr/bin/env bash
# Decrypts a FitPlan backup into a new folder next to it: schema.sql and data.sql (plain SQL).
#   npm run db:backup:open -- "~/FitPlan Backups/fitplan-2026-12-02-0930.tar.gz.enc"
set -euo pipefail
IN="${1:?Give the backup file to open}"
OUT="${IN%.tar.gz.enc}"
mkdir -p "$OUT"
chmod 700 "$OUT"
PASS_ARGS=()
[ -n "${BACKUP_PASSPHRASE:-}" ] && PASS_ARGS=(-pass env:BACKUP_PASSPHRASE)
openssl enc -d -aes-256-cbc -pbkdf2 -iter 600000 "${PASS_ARGS[@]+"${PASS_ARGS[@]}"}" -in "$IN" | tar -C "$OUT" -xzf -
echo "Opened into $OUT (contains your health data: delete it when you're done)."
