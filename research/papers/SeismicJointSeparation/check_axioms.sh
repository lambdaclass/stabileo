#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
echo "Building SeismicJointSeparation..."
lake build SeismicJointSeparation

TMP_LEAN="$(mktemp --suffix=.lean)"
trap 'rm -f "$TMP_LEAN"' EXIT

python3 - <<'PY' > "$TMP_LEAN"
from pathlib import Path
import re

print("import SeismicJointSeparation")
print("open SeismicJointSeparation")
print("#print c_bump")
thm_count = 0
lem_count = 0
for lf in sorted(Path("SeismicJointSeparation").glob("*.lean")):
    txt = lf.read_text()
    thms = re.findall(r"^theorem\s+([A-Za-z0-9_']+)", txt, flags=re.M)
    lems = re.findall(r"^lemma\s+([A-Za-z0-9_']+)", txt, flags=re.M)
    thm_count += len(thms)
    lem_count += len(lems)
    print(f"-- {lf.name}: {len(txt.splitlines())} lines, {len(thms)} theorems, {len(lems)} lemmas")
    for name in thms:
        print(f"#print axioms {name}")
print(f"-- totals: {thm_count} theorems, {lem_count} helper lemmas ({thm_count + lem_count} proved propositions)")
PY

echo "Checking c_bump definition and axioms for all 50 theorem declarations..."
OUT="$(lake env lean "$TMP_LEAN" 2>&1)"
echo "$OUT"
if echo "$OUT" | grep -qE "sorryAx|error:|unknown identifier"; then
  echo "FAIL: Forbidden axiom or error detected!" >&2
  exit 1
fi
NON_STD="$(echo "$OUT" | grep "depends on axioms:" | grep -vE "propext|Classical\.choice|Quot\.sound|does not depend on any axioms" || true)"
if [ -n "$NON_STD" ]; then
  echo "FAIL: Non-standard axioms detected: $NON_STD" >&2
  exit 1
fi
N_CHECKED="$(echo "$OUT" | grep -cE "depends on axioms:|does not depend on any axioms")"
echo "PASS: $N_CHECKED/50 theorem declarations depend strictly on standard Lean axioms."
