#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../../../../../../lean" && pwd)"
PAPER_DIR="$(cd "$(dirname "$0")/.." && pwd)"
cd "$PAPER_DIR"

CERTCHECK="$ROOT/.lake/build/bin/certcheckfem"
CERTCHECK_FAST="$ROOT/.lake/build/bin/certcheckfem_fast"
CERTCHECK_3D="$ROOT/.lake/build/bin/certcheckfem3d"
CERTCHECK_3D_P2="$ROOT/.lake/build/bin/certcheckfem3d_p2"
CERTCHECK_LIMIT="$ROOT/.lake/build/bin/certchecklimit"

for bin in "$CERTCHECK" "$CERTCHECK_FAST" "$CERTCHECK_3D" "$CERTCHECK_3D_P2" "$CERTCHECK_LIMIT"; do
  if [[ ! -x "$bin" ]]; then
    echo "ERROR: $bin not found. Run 'lake build ContinuumFEM certcheckfem certcheckfem_fast certcheckfem3d certcheckfem3d_p2 certchecklimit' first."
    exit 1
  fi
done

shopt -s nullglob

echo "=== 1. Exact-Q 2D Continuum FEM Certificates (certcheckfem) ==="
CERTS=(certificates/*.json)
if [[ ${#CERTS[@]} -lt 8 ]]; then
  echo "ERROR: Expected at least 8 certificates in certificates/*.json, found ${#CERTS[@]}"
  exit 1
fi
PASS_Q=0
for f in "${CERTS[@]}"; do
  OUT="$("$CERTCHECK" "$f")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL on $f: $OUT"; exit 1; }
  echo "  $OUT"
  PASS_Q=$((PASS_Q + 1))
done
echo "PASS: Verified $PASS_Q / ${#CERTS[@]} exact-Q 2D FEM certificates."

echo ""
echo "=== 2. Bounded-Bit Interval 2D scikit-fem Certificates (certcheckfem_fast) ==="
CERTS_F2=(certificates_fast2d/*.json)
if [[ ${#CERTS_F2[@]} -lt 2 ]]; then
  echo "ERROR: Expected at least 2 certificates in certificates_fast2d/*.json, found ${#CERTS_F2[@]}"
  exit 1
fi
PASS_F2=0
for f in "${CERTS_F2[@]}"; do
  OUT="$("$CERTCHECK_FAST" "$f")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL on $f: $OUT"; exit 1; }
  echo "  $OUT"
  PASS_F2=$((PASS_F2 + 1))
done
echo "PASS: Verified $PASS_F2 / ${#CERTS_F2[@]} bounded-bit interval 2D FEM certificates."

echo ""
echo "=== 3. 3D Tetrahedral scikit-fem Certificates (certcheckfem3d) ==="
CERTS_3D=(certificates_3d/*.json)
if [[ ${#CERTS_3D[@]} -lt 5 ]]; then
  echo "ERROR: Expected at least 5 certificates in certificates_3d/*.json, found ${#CERTS_3D[@]}"
  exit 1
fi
PASS_3D=0
for f in "${CERTS_3D[@]}"; do
  OUT="$("$CERTCHECK_3D" "$f")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL on $f: $OUT"; exit 1; }
  echo "  $OUT"
  PASS_3D=$((PASS_3D + 1))
done
echo "PASS: Verified $PASS_3D / ${#CERTS_3D[@]} 3D tetrahedral continuum FEM certificates."

echo ""
echo "=== 4. Unstructured 3D P2 Alfeld H(div) Certificates + Independent Instances (certcheckfem3d_p2 --instance) ==="
CERTS_3D_P2=()
for f in certificates_3d_p2/*.json; do
  [[ "$f" == *.instance.json ]] && continue
  CERTS_3D_P2+=("$f")
done
if [[ ${#CERTS_3D_P2[@]} -lt 15 ]]; then
  echo "ERROR: Expected at least 15 certificates in certificates_3d_p2/*.json, found ${#CERTS_3D_P2[@]}"
  exit 1
fi
PASS_3D_P2=0
for f in "${CERTS_3D_P2[@]}"; do
  if [[ "$f" == *_alfeld_3d.json ]]; then
    INST="${f%_alfeld_3d.json}_shared.instance.json"
  elif [[ "$f" == *_extruded_ps.json ]]; then
    INST="${f%_extruded_ps.json}_shared.instance.json"
  else
    INST="${f%.json}.instance.json"
  fi
  if [[ ! -f "$INST" ]]; then
    echo "ERROR: Missing companion instance file $INST for $f"
    exit 1
  fi
  OUT="$("$CERTCHECK_3D_P2" --instance "$INST" "$f")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL on $f: $OUT"; exit 1; }
  echo "  $OUT"
  PASS_3D_P2=$((PASS_3D_P2 + 1))
done
echo "PASS: Verified $PASS_3D_P2 / ${#CERTS_3D_P2[@]} unstructured 3D P2 Alfeld certificates with independent instance binding."

echo ""
echo "=== 5. Exact-Q 2D & 3D Continuum Static Limit Analysis Certificates (certchecklimit --instance) ==="
CERTS_LIMIT=()
for f in certificates_limit/*.json; do
  [[ "$f" == *.instance.json ]] && continue
  CERTS_LIMIT+=("$f")
done
if [[ ${#CERTS_LIMIT[@]} -lt 6 ]]; then
  echo "ERROR: Expected at least 6 certificates in certificates_limit/*.json, found ${#CERTS_LIMIT[@]}"
  exit 1
fi
PASS_LIMIT=0
for f in "${CERTS_LIMIT[@]}"; do
  INST="${f%.json}.instance.json"
  if [[ ! -f "$INST" ]]; then
    echo "ERROR: Missing companion instance file $INST for $f"
    exit 1
  fi
  OUT="$("$CERTCHECK_LIMIT" --instance "$INST" "$f")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL on $f: $OUT"; exit 1; }
  echo "  $OUT"
  PASS_LIMIT=$((PASS_LIMIT + 1))
done
echo "PASS: Verified $PASS_LIMIT / ${#CERTS_LIMIT[@]} exact-Q 2D & 3D continuum static limit certificates with independent instance binding."

python3 - "$CERTCHECK_LIMIT" <<'PY'
import hashlib, json, subprocess, sys
from pathlib import Path

bin_path = sys.argv[1]
expected = {
    "unit_cube_3d_vm_exact",
    "strip_footing_2d_vm_bounded_box",
    "strip_footing_2d_mc_bounded_box",
    "strip_footing_2d_mc_gravity_blend",
    "square_footing_3d_vm_768",
    "square_footing_3d_dp_768",
}
disk_certs = {
    p.stem for p in Path("certificates_limit").glob("*.json")
    if not p.name.endswith(".instance.json")
}
if disk_certs != expected:
    raise SystemExit(f"FAIL: certificates_limit/ set mismatch: disk={sorted(disk_certs)} != expected={sorted(expected)}")

log = json.loads(Path("code/v41_limit_verified_results.json").read_text(encoding="utf-8"))
rows = log.get("benchmarks", [])
seen = set()
for row in rows:
    name = row["name"]
    if name in seen:
        raise SystemExit(f"FAIL: duplicate benchmark row {name!r} in v41_limit_verified_results.json")
    seen.add(name)
    cp = Path(row["cert_file"])
    ip = Path(row["instance_file"])
    expected_cp = Path("certificates_limit") / f"{name}.json"
    expected_ip = Path("certificates_limit") / f"{name}.instance.json"
    if cp != expected_cp or ip != expected_ip:
        raise SystemExit(f"FAIL: unexpected paths for {name}: ({cp}, {ip})")
    got_csha = hashlib.sha256(cp.read_bytes()).hexdigest()
    if got_csha != row["cert_sha256"]:
        raise SystemExit(f"FAIL: cert SHA-256 mismatch on {cp}: {got_csha} != {row['cert_sha256']}")
    got_isha = hashlib.sha256(ip.read_bytes()).hexdigest()
    if got_isha != row["instance_sha256"]:
        raise SystemExit(f"FAIL: instance SHA-256 mismatch on {ip}: {got_isha} != {row['instance_sha256']}")
    proc = subprocess.run([bin_path, "--instance", str(ip), str(cp)], capture_output=True)
    if proc.returncode != 0:
        raise SystemExit(f"FAIL: certchecklimit exited {proc.returncode} on {name}: {proc.stderr!r}")
    expected_stdout = (row["certchecklimit_output"] + "\n").encode("utf-8")
    if proc.stdout != expected_stdout:
        raise SystemExit(f"FAIL: exact stdout byte regression on {name}: {proc.stdout!r} != {expected_stdout!r}")
    if proc.stderr != b"":
        raise SystemExit(f"FAIL: unexpected stderr on {name}: {proc.stderr!r}")

if seen != expected:
    raise SystemExit(f"FAIL: benchmark coverage mismatch: seen={sorted(seen)} != expected={sorted(expected)}")
print(f"PASS: Exact coverage, SHA-256, and byte-for-byte stdout regression matched all {len(seen)}/{len(expected)} logged limit benchmarks.")
PY

echo ""
echo "=== 6. Adversarial Tampering Tests Across All 5 Binaries (36 / 36 MUST BE REJECTED + 2 Opposite-Sheet Positive Controls) ==="
TMPDIR="$(mktemp -d)"
trap 'rm -rf "$TMPDIR"' EXIT

python3 - "$TMPDIR" <<'PY'
import json, sys
from pathlib import Path
from fractions import Fraction

tmp = Path(sys.argv[1])
base_cook = json.loads(Path("certificates/cooks_membrane_coarse.json").read_text())
base_cant = json.loads(Path("certificates/cantilever_end_shear.json").read_text())
base_f2 = json.loads(Path("certificates_fast2d/cantilever_fast2d_256.json").read_text())
base_3d = json.loads(Path("certificates_3d/patch3d_triaxial_exact.json").read_text())

def add_rat(r, delta: Fraction):
    q = Fraction(int(r["n"]), int(r["d"])) + delta
    return {"n": str(q.numerator), "d": str(q.denominator)}

# --- 7 Exact-Q 2D tampers (certcheckfem) ---
t1 = json.loads(json.dumps(base_cook))
t1["tris"][0]["body"][0] = add_rat(t1["tris"][0]["body"][0], Fraction(1, 100))
(tmp / "q_tamper_1_broken_div.json").write_text(json.dumps(t1))

t2 = json.loads(json.dumps(base_cook))
for k in range(3):
    t2["tris"][0]["sigHat"][k][0] = add_rat(t2["tris"][0]["sigHat"][k][0], Fraction(1, 50))
(tmp / "q_tamper_2_edge_traction_jump.json").write_text(json.dumps(t2))

t3 = json.loads(json.dumps(base_cant))
patched = False
for tr in t3["tris"]:
    for role in tr["roles"]:
        if role["kind"] == "boundary" and role["bcY"]["kind"] == "neumann":
            role["bcY"]["wP"] = add_rat(role["bcY"]["wP"], Fraction(1, 20))
            patched = True
            break
    if patched:
        break
assert patched
(tmp / "q_tamper_3_bad_neumann_bc.json").write_text(json.dumps(t3))

t4 = json.loads(json.dumps(base_cook))
d0 = Fraction(int(t4["compliance"]["d"][0]["n"]), int(t4["compliance"]["d"][0]["d"]))
t4["compliance"]["d"][0] = {"n": str(-abs(d0.numerator)), "d": str(d0.denominator)}
(tmp / "q_tamper_4_non_psd_compliance.json").write_text(json.dumps(t4))

t5 = json.loads(json.dumps(base_cook))
t5["bounds"]["L_dual"] = add_rat(t5["bounds"]["L_dual"], Fraction(1, 1000))
(tmp / "q_tamper_5_forged_bound.json").write_text(json.dumps(t5))

t6 = json.loads(json.dumps(base_cook))
mid_idx = t6["tris"][0]["m"][0]
t6["nodes"][mid_idx]["x"] = add_rat(t6["nodes"][mid_idx]["x"], Fraction(1, 10))
(tmp / "q_tamper_6_bad_midpoint_geom.json").write_text(json.dumps(t6))

t7 = json.loads(json.dumps(base_cook))
hidden_patched = False
for ti, tr in enumerate(t7["tris"]):
    for ki, role in enumerate(tr["roles"]):
        if role["kind"] == "interior":
            mt, mk = role["mateT"], role["mateK"]
            dummy_bc = {"kind": "boundary",
                        "bcX": {"kind": "neumann", "wP": {"n": "0", "d": "1"}, "wQ": {"n": "0", "d": "1"}},
                        "bcY": {"kind": "neumann", "wP": {"n": "0", "d": "1"}, "wQ": {"n": "0", "d": "1"}}}
            t7["tris"][ti]["roles"][ki] = dummy_bc
            t7["tris"][mt]["roles"][mk] = dummy_bc
            hidden_patched = True
            break
    if hidden_patched:
        break
assert hidden_patched
(tmp / "q_tamper_7_hidden_interior_edge.json").write_text(json.dumps(t7))

# --- 5 Fast-2D interval tampers (certcheckfem_fast) ---
sc2 = 2 ** base_f2["shift"]
f1 = json.loads(json.dumps(base_f2))
f1["tris"][0]["body"][0] = int(f1["tris"][0]["body"][0]) + sc2
(tmp / "f2_tamper_1_broken_div.json").write_text(json.dumps(f1))

f2 = json.loads(json.dumps(base_f2))
for k in range(3):
    f2["tris"][0]["sigHat"][k][0] = str(int(f2["tris"][0]["sigHat"][k][0]) + sc2)
(tmp / "f2_tamper_2_traction_jump.json").write_text(json.dumps(f2))

f3 = json.loads(json.dumps(base_f2))
f3["bounds"]["L_dual"] = str(int(f3["bounds"]["L_dual"]) + sc2)
(tmp / "f2_tamper_3_forged_bound.json").write_text(json.dumps(f3))

f4 = json.loads(json.dumps(base_f2))
hp2 = False
for ti, tr in enumerate(f4["tris"]):
    for ki, role in enumerate(tr["roles"]):
        if role["kind"] == "interior":
            mt, mk = role["mateT"], role["mateK"]
            dbc = {"kind": "boundary", "bcX": {"kind": "neumann", "wP": 0, "wQ": 0}, "bcY": {"kind": "neumann", "wP": 0, "wQ": 0}}
            f4["tris"][ti]["roles"][ki] = dbc
            f4["tris"][mt]["roles"][mk] = dbc
            hp2 = True
            break
    if hp2:
        break
assert hp2
(tmp / "f2_tamper_4_hidden_interior_edge.json").write_text(json.dumps(f4))

f5 = json.loads(json.dumps(base_f2))
f5["divTol"] = 1
(tmp / "f2_tamper_5_nonzero_tol.json").write_text(json.dumps(f5))

# --- 5 3D Tetrahedral tampers (certcheckfem3d) ---
sc3 = 2 ** base_3d["shift"]
d1 = json.loads(json.dumps(base_3d))
d1["tets"][0]["body"][0] = str(int(d1["tets"][0]["body"][0]) + sc3)
(tmp / "t3_tamper_1_broken_div3d.json").write_text(json.dumps(d1))

d2 = json.loads(json.dumps(base_3d))
for i in range(4):
    d2["tets"][0]["sigHat"][i][0] = str(int(d2["tets"][0]["sigHat"][i][0]) + sc3)
(tmp / "t3_tamper_2_face_traction_jump3d.json").write_text(json.dumps(d2))

d3 = json.loads(json.dumps(base_3d))
d3["bounds"]["L_dual"] = str(int(d3["bounds"]["L_dual"]) + sc3)
(tmp / "t3_tamper_3_forged_bound3d.json").write_text(json.dumps(d3))

d4 = json.loads(json.dumps(base_3d))
hp3 = False
for ti, tet in enumerate(d4["tets"]):
    for fi, role in enumerate(tet["roles"]):
        if role["kind"] == "interior":
            mt, mf = role["mateT"], role["mateF"]
            dbc = {"kind": "boundary",
                   "bcX": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"},
                   "bcY": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"},
                   "bcZ": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"}}
            d4["tets"][ti]["roles"][fi] = dbc
            d4["tets"][mt]["roles"][mf] = dbc
            hp3 = True
            break
    if hp3:
        break
assert hp3
(tmp / "t3_tamper_4_hidden_interior_face3d.json").write_text(json.dumps(d4))

d5 = json.loads(json.dumps(base_3d))
d5["jmpTol"] = 1
(tmp / "t3_tamper_5_nonzero_tol3d.json").write_text(json.dumps(d5))

# --- 10 Unstructured 3D P2 Alfeld tampers (certcheckfem3d_p2) ---
base_p2 = json.loads(Path("certificates_3d_p2/manufactured_quad_analytic_exact.json").read_text())
base_p2_inst = json.loads(Path("certificates_3d_p2/manufactured_quad_analytic_exact.instance.json").read_text())
base_roller = json.loads(Path("certificates_3d_p2/roller_symmetry_rank5_3d_p2.json").read_text())

def add_rat_str(s: str, delta: Fraction) -> str:
    q = Fraction(s) + delta
    return str(q.numerator) if q.denominator == 1 else f"{q.numerator}/{q.denominator}"

# p2_1: 1-unit face-vertex stress perturbation (breaks equilibrium & face jump)
p1 = json.loads(json.dumps(base_p2))
p1["tets"][0]["sigHat"][0][0] = add_rat_str(p1["tets"][0]["sigHat"][0][0], Fraction(1, 1000000))
(tmp / "p2_tamper_1_face_stress_1unit.json").write_text(json.dumps(p1))

# p2_2: broken divergence (tiny body-force perturbation)
p2 = json.loads(json.dumps(base_p2))
p2["tets"][0]["body"][0] = add_rat_str(p2["tets"][0]["body"][0], Fraction(1, 1000))
(tmp / "p2_tamper_2_broken_div.json").write_text(json.dumps(p2))

# p2_3: roller symmetry-plane zero-shear BC violation on roller_symmetry_rank5_3d_p2
p3 = json.loads(json.dumps(base_roller))
patched_r = False
for tet in p3["tets"]:
    for role in tet["roles"]:
        if role["kind"] == "boundary" and role["bcX"]["kind"] == "dirichlet" and role["bcY"]["kind"] == "neumann":
            role["bcY"]["w0"] = add_rat_str(role["bcY"]["w0"], Fraction(1, 1000))
            patched_r = True
            break
    if patched_r:
        break
assert patched_r
(tmp / "p2_tamper_3_roller_shear.json").write_text(json.dumps(p3))

# p2_4: perturbed P2 edge midpoint coordinate
p4 = json.loads(json.dumps(base_p2))
mid_id = p4["tets"][0]["m"][0]
p4["nodes"][mid_id]["x"] = add_rat_str(p4["nodes"][mid_id]["x"], Fraction(1, 1000))
(tmp / "p2_tamper_4_bad_midpoint.json").write_text(json.dumps(p4))

# p2_5: hidden interior face (relabel mated interior face pair as boundary faces)
p5 = json.loads(json.dumps(base_p2))
hp5 = False
for ti, tet in enumerate(p5["tets"]):
    for fi, role in enumerate(tet["roles"]):
        if role["kind"] == "interior":
            mt, mf = role["mateT"], role["mateF"]
            dbc = {"kind": "boundary",
                   "bcX": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"},
                   "bcY": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"},
                   "bcZ": {"kind": "neumann", "w0": "0", "w1": "0", "w2": "0"}}
            p5["tets"][ti]["roles"][fi] = dbc
            p5["tets"][mt]["roles"][mf] = dbc
            hp5 = True
            break
    if hp5:
        break
assert hp5
(tmp / "p2_tamper_5_hidden_interior_face.json").write_text(json.dumps(p5))

# p2_6: non-manifold multiplicity-3 face (append duplicate tet sharing an interior face)
p6 = json.loads(json.dumps(base_p2))
dup_tet = json.loads(json.dumps(p6["tets"][0]))
# Make dup_tet self-contained boundary? Even simpler: keep exact same vertices so 3 half-faces share the triple!
p6["tets"].append(dup_tet)
(tmp / "p2_tamper_6_nonmanifold_3tet_face.json").write_text(json.dumps(p6))

# p2_7: even (orientation-preserving) interior face permutation (violates odd-perm reversal!)
p7 = json.loads(json.dumps(base_p2))
patched_perm = False
for tet in p7["tets"]:
    for role in tet["roles"]:
        if role["kind"] == "interior":
            pr = role["perm"]
            role["perm"] = [pr[1], pr[0], pr[2]]  # swap turns odd perm into even perm!
            patched_perm = True
            break
    if patched_perm:
        break
assert patched_perm
(tmp / "p2_tamper_7_even_face_perm.json").write_text(json.dumps(p7))

# p2_8: forged / tightened energy bound beyond FixIv enclosure
p8 = json.loads(json.dumps(base_p2))
p8["bounds"]["L_dual"] = add_rat_str(p8["bounds"]["L_dual"], Fraction(1, 1000))
(tmp / "p2_tamper_8_tightened_bound.json").write_text(json.dumps(p8))

# p2_9: non-PSD compliance (negative LDL^T pivot)
p9 = json.loads(json.dumps(base_p2))
p9["compliance"]["d"][0] = "-" + p9["compliance"]["d"][0].lstrip("-")
(tmp / "p2_tamper_9_non_psd_compliance.json").write_text(json.dumps(p9))

# p2_10: mismatched --instance file (valid cert checked against altered problem instance!)
inst_tampered = json.loads(json.dumps(base_p2_inst))
inst_tampered["tets"][0]["body"][0] = add_rat_str(inst_tampered["tets"][0]["body"][0], Fraction(1, 100))
(tmp / "p2_tamper_10_mismatched.instance.json").write_text(json.dumps(inst_tampered))
(tmp / "p2_tamper_10_valid_cert.json").write_text(json.dumps(base_p2))

# --- 9 Continuum Static Limit tampers + 2 opposite-sheet positive controls (certchecklimit) ---
base_lim_mc = json.loads(Path("certificates_limit/strip_footing_2d_mc_bounded_box.json").read_text())
base_lim_mc_inst = json.loads(Path("certificates_limit/strip_footing_2d_mc_bounded_box.instance.json").read_text())
base_lim_cube = json.loads(Path("certificates_limit/unit_cube_3d_vm_exact.json").read_text())
base_lim_dp = json.loads(Path("certificates_limit/square_footing_3d_dp_768.json").read_text())

# lim_1: TRUE opposite-sheet 2D Mohr-Coulomb tamper (passes checkYieldModel, nonzero live load, exact equil/jump/BC, AND LHS<=rhs^2, failing ONLY 0 <= rhs!)
# Nonzero w_live=["1","1"] with claimed_lambda="0" passes hasNonzeroLiveLoad2D while keeping exact equilibrium!
def make_mc_sheet_case(name: str, s_val: str):
    return {
        "format": "continuum-limit.v1",
        "name": name,
        "dimension": 2,
        "yield_model": {"kind": "mohr_coulomb_2d", "two_c_cos_phi": "8/5", "sin_phi": "3/5"},
        "nodes": [
            {"x": "0", "y": "0", "fix": [True, True]},
            {"x": "1", "y": "0", "fix": [False, True]},
            {"x": "1", "y": "1", "fix": [False, False]},
            {"x": "0", "y": "1", "fix": [True, False]},
            {"x": "1/2", "y": "0", "fix": [False, True]},
            {"x": "1", "y": "1/2", "fix": [False, False]},
            {"x": "1/2", "y": "1/2", "fix": [False, False]},
            {"x": "1/2", "y": "1", "fix": [False, False]},
            {"x": "0", "y": "1/2", "fix": [True, False]},
        ],
        "tris": [
            {
                "v": [0, 1, 2], "m": [5, 6, 4],
                "body_dead": ["0", "0"], "body_live": ["0", "0"],
                "roles": [
                    {"kind": "boundary",
                     "bcX": {"kind": "neumann", "w_dead": [s_val, s_val], "w_live": ["1", "1"]},
                     "bcY": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]}},
                    {"kind": "interior", "mateT": 1, "mateK": 2},
                    {"kind": "boundary",
                     "bcX": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]},
                     "bcY": {"kind": "dirichlet"}},
                ],
                "sigHat": [[s_val, s_val, "0"], [s_val, s_val, "0"], [s_val, s_val, "0"]],
            },
            {
                "v": [0, 2, 3], "m": [7, 8, 6],
                "body_dead": ["0", "0"], "body_live": ["0", "0"],
                "roles": [
                    {"kind": "boundary",
                     "bcX": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]},
                     "bcY": {"kind": "neumann", "w_dead": [s_val, s_val], "w_live": ["0", "0"]}},
                    {"kind": "boundary",
                     "bcX": {"kind": "dirichlet"},
                     "bcY": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]}},
                    {"kind": "interior", "mateT": 0, "mateK": 1},
                ],
                "sigHat": [[s_val, s_val, "0"], [s_val, s_val, "0"], [s_val, s_val, "0"]],
            },
        ],
        "claimed_lambda": "0",
    }

(tmp / "lim_tamper_1_mc_negative_cone_rhs.json").write_text(json.dumps(make_mc_sheet_case("tamper_mc_opposite_sheet", "10")))
(tmp / "lim_posctrl_1_mc_compression.json").write_text(json.dumps(make_mc_sheet_case("posctrl_mc_compression", "-10")))

# lim_2: TRUE opposite-sheet 3D Drucker-Prager tamper + positive compression control
tet_faces = [(1, 2, 3), (0, 3, 2), (0, 1, 3), (0, 2, 1)]
pts_c = [[Fraction(nd["x"]), Fraction(nd["y"]), Fraction(nd["z"])] for nd in base_lim_cube["nodes"]]

def make_dp_sheet_case(name: str, s_int: int):
    obj = json.loads(json.dumps(base_lim_cube))
    obj["name"] = name
    obj["yield_model"] = {"kind": "drucker_prager_3d", "kappa": "1", "alpha": "1"}
    obj["claimed_lambda"] = "0"
    s_str = str(s_int)
    live_tagged = False
    for tet in obj["tets"]:
        tet["sigHat"] = [[s_str, s_str, s_str, "0", "0", "0"] for _ in range(4)]
        gv = tet["v"]
        for fi, role in enumerate(tet["roles"]):
            if role["kind"] == "boundary":
                fv = tet_faces[fi]
                a, b, c = pts_c[gv[fv[0]]], pts_c[gv[fv[1]]], pts_c[gv[fv[2]]]
                ux, uy, uz = b[0] - a[0], b[1] - a[1], b[2] - a[2]
                vx, vy, vz = c[0] - a[0], c[1] - a[1], c[2] - a[2]
                nu = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
                for comp_name, c_idx in (("bcX", 0), ("bcY", 1), ("bcZ", 2)):
                    if role[comp_name]["kind"] == "neumann":
                        w = str(s_int * nu[c_idx])
                        wl = ["1", "1", "1"] if (not live_tagged and c_idx == 2 and nu[2] > 0) else ["0", "0", "0"]
                        if wl[0] == "1":
                            live_tagged = True
                        role[comp_name] = {"kind": "neumann", "w_dead": [w, w, w], "w_live": wl}
    assert live_tagged
    return obj

(tmp / "lim_tamper_2_dp_negative_cone_rhs.json").write_text(json.dumps(make_dp_sheet_case("tamper_dp_opposite_sheet", 2)))
(tmp / "lim_posctrl_2_dp_compression.json").write_text(json.dumps(make_dp_sheet_case("posctrl_dp_compression", -2)))

# lim_3: Tiny 1/1000000 vertex von Mises yield violation on 3D unit cube (sigma_zz = 1 + 1/1000000, lambda = 1 + 1/1000000 -> equilibrated!)
l3 = json.loads(json.dumps(base_lim_cube))
eps_q = Fraction(1, 1000000)
l3["claimed_lambda"] = add_rat_str(l3["claimed_lambda"], eps_q)
for tet in l3["tets"]:
    for lv in range(4):
        tet["sigHat"][lv][2] = add_rat_str(tet["sigHat"][lv][2], eps_q)
(tmp / "lim_tamper_3_tiny_1e6_yield_violation.json").write_text(json.dumps(l3))

# lim_4: Inflated claimed_lambda breaking Neumann equilibrium on unit cube
l4 = json.loads(json.dumps(base_lim_cube))
l4["claimed_lambda"] = add_rat_str(l4["claimed_lambda"], Fraction(1, 1000))
(tmp / "lim_tamper_4_inflated_lambda_equil.json").write_text(json.dumps(l4))

# lim_5: Hidden interior edge in 2D limit mesh
l5 = json.loads(json.dumps(base_lim_mc))
hp_l5 = False
for ti, tr in enumerate(l5["tris"]):
    for ki, role in enumerate(tr["roles"]):
        if role["kind"] == "interior":
            mt, mk = role["mateT"], role["mateK"]
            dbc = {"kind": "boundary",
                   "bcX": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]},
                   "bcY": {"kind": "neumann", "w_dead": ["0", "0"], "w_live": ["0", "0"]}}
            l5["tris"][ti]["roles"][ki] = dbc
            l5["tris"][mt]["roles"][mk] = dbc
            hp_l5 = True
            break
    if hp_l5:
        break
assert hp_l5
(tmp / "lim_tamper_5_hidden_interior_edge_2d.json").write_text(json.dumps(l5))

# lim_6: Hidden interior face in 3D limit mesh
l6 = json.loads(json.dumps(base_lim_cube))
hp_l6 = False
for ti, tet in enumerate(l6["tets"]):
    for fi, role in enumerate(tet["roles"]):
        if role["kind"] == "interior":
            mt, mf = role["mateT"], role["mateF"]
            dbc = {"kind": "boundary",
                   "bcX": {"kind": "neumann", "w_dead": ["0", "0", "0"], "w_live": ["0", "0", "0"]},
                   "bcY": {"kind": "neumann", "w_dead": ["0", "0", "0"], "w_live": ["0", "0", "0"]},
                   "bcZ": {"kind": "neumann", "w_dead": ["0", "0", "0"], "w_live": ["0", "0", "0"]}}
            l6["tets"][ti]["roles"][fi] = dbc
            l6["tets"][mt]["roles"][mf] = dbc
            hp_l6 = True
            break
    if hp_l6:
        break
assert hp_l6
(tmp / "lim_tamper_6_hidden_interior_face_3d.json").write_text(json.dumps(l6))

# lim_7: Mismatched --instance yield parameter (valid cert checked against stricter cohesion instance!)
l7_inst = json.loads(json.dumps(base_lim_mc_inst))
l7_inst["yield_model"]["two_c_cos_phi"] = "23/13"
(tmp / "lim_tamper_7_mismatched.instance.json").write_text(json.dumps(l7_inst))
(tmp / "lim_tamper_7_valid_cert.json").write_text(json.dumps(base_lim_mc))

# lim_8: Degenerate zero-live-load problem claiming forged lambda = 999999 (MUST reject!)
l8 = make_dp_sheet_case("tamper_zero_live_load", 0)
l8["claimed_lambda"] = "999999"
for tet in l8["tets"]:
    for role in tet["roles"]:
        if role["kind"] == "boundary":
            for cn in ("bcX", "bcY", "bcZ"):
                if role[cn]["kind"] == "neumann":
                    role[cn]["w_live"] = ["0", "0", "0"]
(tmp / "lim_tamper_8_zero_live_load.json").write_text(json.dumps(l8))

# lim_9: Unphysical Mohr-Coulomb sin_phi >= 1 (MUST reject!)
l9 = make_mc_sheet_case("tamper_unphysical_sin_phi", "-10")
l9["yield_model"]["sin_phi"] = "2"
(tmp / "lim_tamper_9_unphysical_sin_phi.json").write_text(json.dumps(l9))
PY

run_reject() {
  local bin="$1"
  local tf="$2"
  shift 2
  set +e
  local OUT
  OUT="$("$bin" "$@" "$tf" 2>&1)"
  local RC=$?
  set -e
  if [[ $RC -ne 1 ]] || [[ "$OUT" != REJECTED* ]]; then
    echo "FAIL: tampered cert $(basename "$tf") was NOT rejected with exit 1 by $(basename "$bin") (rc=$RC, out=$OUT)"
    exit 1
  fi
  echo "  [OK] $(basename "$tf") -> $OUT (exit $RC)"
}

# Verify the 2 opposite-sheet positive controls pass (proving lim_1 & lim_2 fail ONLY on 0 <= rhs!)
for pf in "$TMPDIR"/lim_posctrl_*.json; do
  OUT="$("$CERTCHECK_LIMIT" "$pf")"
  [[ "$OUT" == VERIFIED* ]] || { echo "FAIL: opposite-sheet positive control $(basename "$pf") failed: $OUT"; exit 1; }
  echo "  [POS-CTRL OK] $(basename "$pf") -> $OUT"
done

for tf in "$TMPDIR"/q_tamper_*.json;  do run_reject "$CERTCHECK" "$tf"; done
for tf in "$TMPDIR"/f2_tamper_*.json; do run_reject "$CERTCHECK_FAST" "$tf"; done
for tf in "$TMPDIR"/t3_tamper_*.json; do run_reject "$CERTCHECK_3D" "$tf"; done
for tf in "$TMPDIR"/p2_tamper_[1-9]_*.json; do run_reject "$CERTCHECK_3D_P2" "$tf"; done
run_reject "$CERTCHECK_3D_P2" "$TMPDIR/p2_tamper_10_valid_cert.json" --instance "$TMPDIR/p2_tamper_10_mismatched.instance.json"
for tf in "$TMPDIR"/lim_tamper_[1-689]_*.json; do run_reject "$CERTCHECK_LIMIT" "$tf"; done
run_reject "$CERTCHECK_LIMIT" "$TMPDIR/lim_tamper_7_valid_cert.json" --instance "$TMPDIR/lim_tamper_7_mismatched.instance.json"

echo "PASS: 36/36 adversarial tampers rejected (exit 1), 2/2 opposite-sheet compression positive controls accepted (exit 0) across certcheckfem, certcheckfem_fast, certcheckfem3d, certcheckfem3d_p2, and certchecklimit."
