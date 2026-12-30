#!/usr/bin/env bash
set -euo pipefail

: "${SQL_DUMP_DB:?SQL_DUMP_DB is not set}"
: "${SQL_DUMP_DESTINATIONS:?SQL_DUMP_DESTINATIONS is not set}"
RETENTION_DAYS="${SQL_DUMP_RETENTION_DAYS:-30}"

case "$RETENTION_DAYS" in
  ''|*[!0-9]*|0*)
    echo "ERROR: SQL_DUMP_RETENTION_DAYS must be a positive whole number, got '${RETENTION_DAYS}'." >&2
    exit 1
    ;;
esac

if [ -z "${SQL_DUMP_PASSWORD:-}" ]; then
  echo "ERROR: SQL_DUMP_PASSWORD is empty; refusing to upload an unencrypted dump." >&2
  exit 1
fi

read -ra DESTINATIONS <<<"$SQL_DUMP_DESTINATIONS"
if [ "${#DESTINATIONS[@]}" -eq 0 ]; then
  echo "ERROR: SQL_DUMP_DESTINATIONS names no destination." >&2
  exit 1
fi

SEVENZ="$(command -v 7zz || command -v 7z)"

# /tmp is a tmpfs on the hosts: a dump written there is held in memory.
WORK="$(mktemp -d /var/tmp/stabileo-sql-dump.XXXXXX)"
trap 'rm -rf "$WORK"' EXIT

NAME="${SQL_DUMP_DB}-$(date -u +%Y%m%dT%H%M%SZ).sql.zip"
OUT="${WORK}/${NAME}"

echo "Dumping ${SQL_DUMP_DB} -> ${NAME} (zip, AES-256)"
pg_dump --dbname="$SQL_DUMP_DB" --no-owner --no-privileges --lock-wait-timeout=60s \
  | "$SEVENZ" a -si"${SQL_DUMP_DB}.sql" -tzip -mem=AES256 -mx=3 -p"$SQL_DUMP_PASSWORD" "$OUT" >/dev/null
echo "Archive size: $(du -h "$OUT" | cut -f1)"

"$SEVENZ" t -p"$SQL_DUMP_PASSWORD" "$OUT" >/dev/null

upload_to() {
  local destination="${1%/}"
  echo "Uploading to ${destination}/${NAME}"
  rclone copyto "$OUT" "${destination}/${NAME}" || return 1
  rclone copyto "$OUT" "${destination}/latest.sql.zip" || return 1
  echo "Pruning archives older than ${RETENTION_DAYS}d in ${destination}"
  rclone delete --min-age "${RETENTION_DAYS}d" --include "${SQL_DUMP_DB}-*.sql.zip" "${destination}/" \
    || echo "WARNING: pruning ${destination} failed."
}

FAILED=()
for destination in "${DESTINATIONS[@]}"; do
  upload_to "$destination" || FAILED+=("$destination")
done

if [ "${#FAILED[@]}" -gt 0 ]; then
  echo "ERROR: the dump did not reach: ${FAILED[*]}" >&2
  exit 1
fi

echo "Done."

if [ -n "${PULSE_URL_SQL_DUMP:-}" ]; then
  curl -fsS --max-time 10 --retry 3 --retry-delay 2 -o /dev/null "$PULSE_URL_SQL_DUMP" \
    && echo "Sent the pulse for the SQL dump." \
    || echo "WARNING: the dump succeeded but the pulse failed to send."
fi
