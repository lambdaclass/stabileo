#!/usr/bin/env bash
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
DUMP="$HERE/stabileo-sql-dump.sh"
SEVENZ="$(command -v 7zz || command -v 7z)"

ROOT="$(mktemp -d /tmp/sqldump.XXXXXX)"
export PGHOST="$ROOT" PGPORT=54329 PGUSER=postgres
cleanup() {
  pg_ctl -D "$ROOT/pg" -m immediate stop >/dev/null 2>&1 || true
  rm -rf "$ROOT"
}
trap cleanup EXIT

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

initdb -D "$ROOT/pg" -U postgres -A trust >/dev/null
pg_ctl -D "$ROOT/pg" -o "-c listen_addresses='' -k $ROOT -p $PGPORT" -l "$ROOT/pg.log" -w start >/dev/null
createdb stabileo_test
psql -q -d stabileo_test -c "CREATE TABLE projects (id int PRIMARY KEY, name text NOT NULL)" \
  -c "INSERT INTO projects VALUES (1, 'portal frame'), (2, 'truss bridge')"

mkdir -p "$ROOT/bin" "$ROOT/a/sql-dumps" "$ROOT/b/sql-dumps"
cat > "$ROOT/bin/curl" <<EOF
#!/usr/bin/env bash
printf '%s\n' "\${@: -1}" >> "$ROOT/calls"
EOF
chmod +x "$ROOT/bin/curl"
export PATH="$ROOT/bin:$PATH"
: > "$ROOT/rclone.conf"
export RCLONE_CONFIG="$ROOT/rclone.conf"

calls() {
  [ -e "$ROOT/calls" ] || return 0
  paste -sd, - < "$ROOT/calls"
  rm "$ROOT/calls"
}

touch -t 202001010000 "$ROOT/a/sql-dumps/stabileo_test-20200101T000000Z.sql.zip" "$ROOT/a/sql-dumps/unrelated.txt"

export SQL_DUMP_DB=stabileo_test SQL_DUMP_PASSWORD='correct horse' PULSE_URL_SQL_DUMP=https://pulse.test/sql-dump
SQL_DUMP_DESTINATIONS="$ROOT/a/sql-dumps $ROOT/b/sql-dumps" bash "$DUMP" >/dev/null

for destination in a b; do
  dir="$ROOT/$destination/sql-dumps"
  dated=("$dir"/stabileo_test-2*T*Z.sql.zip)
  [ "${#dated[@]}" -eq 1 ] || fail "$destination: expected one dated archive, got ${dated[*]}"
  [[ "${dated[0]}" != *20200101T000000Z* ]] || fail "$destination: the expired archive is still there"
  cmp -s "${dated[0]}" "$dir/latest.sql.zip" || fail "$destination: latest.sql.zip is not the new archive"
done
[ -e "$ROOT/a/sql-dumps/unrelated.txt" ] || fail "pruning removed a file that is not a dump"
[ "$(calls)" = "https://pulse.test/sql-dump" ] || fail "a dump that succeeded sends one pulse"

ARCHIVE="$ROOT/b/sql-dumps/latest.sql.zip"
if "$SEVENZ" x -so -p"wrong" "$ARCHIVE" >/dev/null 2>&1; then fail "the archive opens with a wrong password"; fi
if grep -a -q "truss bridge" "$ARCHIVE"; then fail "the archive holds the data in the clear"; fi

psql -q -d postgres -c "CREATE ROLE backend NOLOGIN"
createdb -O backend restored
"$SEVENZ" x -so -p"$SQL_DUMP_PASSWORD" "$ARCHIVE" | PGOPTIONS='-c role=backend' psql -q -v ON_ERROR_STOP=1 -d restored >/dev/null
rows="$(PGOPTIONS='-c role=backend' psql -At -d restored -c "SELECT id || ':' || name FROM projects ORDER BY id" | paste -sd, -)"
[ "$rows" = "1:portal frame,2:truss bridge" ] || fail "restored rows, read as the backend's role: $rows"
foreign="$(psql -At -d restored -c "SELECT count(*) FROM pg_tables WHERE schemaname = 'public' AND tableowner <> 'backend'")"
[ "$foreign" = 0 ] || fail "$foreign restored tables do not belong to the backend's role"

createdb -O backend wrongpw
if "$SEVENZ" x -so -p"wrong" "$ARCHIVE" 2>/dev/null | psql -q -v ON_ERROR_STOP=1 -d wrongpw >/dev/null 2>&1; then
  fail "a restore with a wrong password reported success"
fi

mkdir "$ROOT/c"
if SQL_DUMP_PASSWORD='' SQL_DUMP_DESTINATIONS="$ROOT/c" bash "$DUMP" >/dev/null 2>&1; then
  fail "ran without a password"
fi
[ -z "$(ls -A "$ROOT/c")" ] || fail "uploaded a dump without a password"
[ -z "$(calls)" ] || fail "sent a pulse for a dump it refused to make"

touch "$ROOT/not-a-dir"
if SQL_DUMP_DESTINATIONS="$ROOT/not-a-dir/x $ROOT/c" bash "$DUMP" >/dev/null 2>&1; then
  fail "reported success with a destination that failed"
fi
[ -e "$ROOT/c/latest.sql.zip" ] || fail "a failed destination kept the dump from the next one"
[ -z "$(calls)" ] || fail "sent a pulse for a dump that missed a destination"

if SQL_DUMP_DB=no_such_db SQL_DUMP_DESTINATIONS="$ROOT/b/sql-dumps" bash "$DUMP" >/dev/null 2>&1; then
  fail "reported success when pg_dump failed"
fi
cmp -s "$ARCHIVE" "$ROOT/a/sql-dumps/latest.sql.zip" || fail "a failed pg_dump replaced latest.sql.zip"
[ -z "$(calls)" ] || fail "sent a pulse for a dump that failed"

for days in 0 "" abc 30d; do
  mkdir "$ROOT/r"
  if SQL_DUMP_RETENTION_DAYS="$days" SQL_DUMP_DESTINATIONS="$ROOT/r" bash "$DUMP" >/dev/null 2>&1; then
    [ -z "$days" ] || fail "ran with SQL_DUMP_RETENTION_DAYS='$days'"
  fi
  [ -z "$days" ] || [ -z "$(ls -A "$ROOT/r")" ] || fail "uploaded with SQL_DUMP_RETENTION_DAYS='$days'"
  rm -rf "$ROOT/r"
  calls >/dev/null
done

if SQL_DUMP_DESTINATIONS="   " bash "$DUMP" >/dev/null 2>&1; then
  fail "reported success with no destination to upload to"
fi
[ -z "$(calls)" ] || fail "sent a pulse for a dump that was uploaded nowhere"

mkdir -p "$ROOT/glob/x1"
(cd "$ROOT/glob" && SQL_DUMP_DESTINATIONS="$ROOT/glob/x*" bash "$DUMP" >/dev/null)
[ -z "$(ls -A "$ROOT/glob/x1")" ] || fail "a destination with * was expanded against existing names"
[ -e "$ROOT/glob/x*/latest.sql.zip" ] || fail "a destination with * was not used as written"
calls >/dev/null

echo "ok: SQL dump"
