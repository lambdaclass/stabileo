#!/usr/bin/env python3
"""
Exact-Rational 3D Degree-2 Positivstellensatz Certificate Generator for Paper 1 (certcheck3d).

Generates and independently verifies:
  1. block3d_slide_tilt.json      — 3D frictional sliding/tilting block (nb=1, nj=1, nv=4, nf=4)
  2. block3d_torsion_4pad.json    — 3D torsional eccentric block on 4 corner contacts (nb=1, nj=4, nv=1, nf=4)
  3. pier3d_2block_corner.json    — 3D 2-block corner pier with horizontal + vertical joints (nb=2, nj=3, nv=4, nf=4)
  4. tamper_bound_shift_3d.json   — Negative tamper test: bound inflated by +1/1000
  5. tamper_neg_multc_3d.json     — Negative tamper test: off-diagonal multC negated

Every positive certificate is projected to exact Q (Python fractions.Fraction) with exact
zero ns x nk bilinear residual matrix matching FrictionalDuality/RatCheck3D.lean bit-for-bit.
"""

from __future__ import annotations
from fractions import Fraction
import json
from pathlib import Path
import numpy as np
from scipy import sparse
from scipy.optimize import linprog


def F(x) -> Fraction:
    return Fraction(x) if isinstance(x, Fraction) else Fraction(x)


def rat_json(q: Fraction) -> dict:
    return {"n": str(q.numerator), "d": str(q.denominator)}


def vec3_json(v) -> list:
    return [rat_json(F(c)) for c in v]


def vsub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def vdot(a, b):
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def vcross(a, b):
    return (
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    )


def tang1(n):
    if n[0] == 0 and n[1] == 0:
        return (F(1), F(0), F(0))
    return (-n[1], n[0], F(0))


def tang2(n):
    if n[0] == 0 and n[1] == 0:
        return (F(0), F(1), F(0))
    return vcross(n, (-n[1], n[0], F(0)))


def merge_lin(terms):
    acc = {}
    for idx, c in terms:
        c = F(c)
        if c != 0:
            acc[idx] = acc.get(idx, F(0)) + c
    return [(i, c) for i, c in sorted(acc.items()) if c != 0]


def point_vel_dot_lin(k: int, blk: dict, p, d, sgn: Fraction):
    base = 1 + 6 * k
    m = vcross(vsub(p, blk["c"]), d)
    return merge_lin([
        (base + 0, sgn * d[0]),
        (base + 1, sgn * d[1]),
        (base + 2, sgn * d[2]),
        (base + 3, sgn * m[0]),
        (base + 4, sgn * m[1]),
        (base + 5, sgn * m[2]),
    ])


def rel_vel_dot_lin(G: dict, jt: dict, p, d):
    res = []
    if jt["blockB"] is not None:
        b = jt["blockB"]
        res.extend(point_vel_dot_lin(b, G["blocks"][b], p, d, F(1)))
    if jt["blockA"] is not None:
        a = jt["blockA"]
        res.extend(point_vel_dot_lin(a, G["blocks"][a], p, d, F(-1)))
    return merge_lin(res)


def build_forms(G: dict):
    nb = len(G["blocks"])
    nj = len(G["joints"])
    nv = G["nv"]
    nf = G["nf"]
    ns = 2 + (nv + 3) * nj
    nk = 1 + 6 * nb + nf * nj
    ng_left = nj * (nv + nf)
    ng = ng_left + 1

    static_gens = []
    kin_gens = []
    for j, jt in enumerate(G["joints"]):
        s_base = 2 + (nv + 3) * j
        for i in range(nv):
            static_gens.append([(s_base + i, F(1))])
            kin_gens.append(rel_vel_dot_lin(G, jt, jt["verts"][i], jt["n"]))
        for d_idx in range(nf):
            td = jt["tangDirs"][d_idx]
            s_terms = [(s_base + i, jt["mu"]) for i in range(nv)] + [
                (s_base + nv + 0, td[0]),
                (s_base + nv + 1, td[1]),
                (s_base + nv + 2, td[2]),
            ]
            static_gens.append(merge_lin(s_terms))
            kin_gens.append([(1 + 6 * nb + nf * j + d_idx, F(1))])
    static_gens.append([(0, F(1))])
    kin_gens.append([(0, F(1))])

    eq_res = []
    for k, blk in enumerate(G["blocks"]):
        ext_list = [
            [(0, blk["f0"][0]), (1, blk["f1"][0])],
            [(0, blk["f0"][1]), (1, blk["f1"][1])],
            [(0, blk["f0"][2]), (1, blk["f1"][2])],
            [(0, blk["m0"][0]), (1, blk["m1"][0])],
            [(0, blk["m0"][1]), (1, blk["m1"][1])],
            [(0, blk["m0"][2]), (1, blk["m1"][2])],
        ]
        for comp in range(6):
            terms = list(ext_list[comp])
            for j, jt in enumerate(G["joints"]):
                sgn = (F(1) if jt["blockB"] == k else F(0)) - (F(1) if jt["blockA"] == k else F(0))
                if sgn == 0:
                    continue
                s_base = 2 + (nv + 3) * j
                rc = vsub(jt["center"], blk["c"])
                if comp < 3:
                    for i in range(nv):
                        terms.append((s_base + i, sgn * jt["n"][comp]))
                    terms.append((s_base + nv + comp, sgn))
                elif comp == 3:
                    for i in range(nv):
                        terms.append((s_base + i, sgn * vcross(vsub(jt["verts"][i], blk["c"]), jt["n"])[0]))
                    terms.append((s_base + nv + 1, -sgn * rc[2]))
                    terms.append((s_base + nv + 2, sgn * rc[1]))
                elif comp == 4:
                    for i in range(nv):
                        terms.append((s_base + i, sgn * vcross(vsub(jt["verts"][i], blk["c"]), jt["n"])[1]))
                    terms.append((s_base + nv + 0, sgn * rc[2]))
                    terms.append((s_base + nv + 2, -sgn * rc[0]))
                else:
                    for i in range(nv):
                        terms.append((s_base + i, sgn * vcross(vsub(jt["verts"][i], blk["c"]), jt["n"])[2]))
                    terms.append((s_base + nv + 0, -sgn * rc[1]))
                    terms.append((s_base + nv + 1, sgn * rc[0]))
            eq_res.append(merge_lin(terms))

    # Tangent-plane shear orthogonality equations: shear_j · n_j = 0
    for j, jt in enumerate(G["joints"]):
        s_base = 2 + (nv + 3) * j
        eq_res.append(merge_lin([
            (s_base + nv + 0, jt["n"][0]),
            (s_base + nv + 1, jt["n"][1]),
            (s_base + nv + 2, jt["n"][2]),
        ]))

    # Kinematic equalities: t=0 livePower-1, t=1+2j.. tangential slip decompositions
    kin_eq = []
    lp_terms = [(0, F(-1))]
    for k, blk in enumerate(G["blocks"]):
        base = 1 + 6 * k
        lp_terms.extend([
            (base + 0, blk["f1"][0]), (base + 1, blk["f1"][1]), (base + 2, blk["f1"][2]),
            (base + 3, blk["m1"][0]), (base + 4, blk["m1"][1]), (base + 5, blk["m1"][2]),
        ])
    kin_eq.append(merge_lin(lp_terms))

    for j, jt in enumerate(G["joints"]):
        for dvec in (tang1(jt["n"]), tang2(jt["n"])):
            terms = list(rel_vel_dot_lin(G, jt, jt["center"], dvec))
            slip_base = 1 + 6 * nb + nf * j
            for d_idx in range(nf):
                terms.append((slip_base + d_idx, -vdot(dvec, jt["tangDirs"][d_idx])))
            kin_eq.append(merge_lin(terms))

    return ns, nk, ng, ng_left, static_gens, kin_gens, eq_res, kin_eq


def exact_sparse_rref_solve(rows_dict: list[dict[int, Fraction]], rhs: list[Fraction], ncols: int):
    """Exact rational Gaussian elimination on a sparse linear system A x = b.
    Returns a particular solution vector `x` of length `ncols` (free vars set to 0) if consistent."""
    m = len(rows_dict)
    # Build mutable sparse rows with RHS stored at key -1
    mat = []
    for i in range(m):
        r = {c: v for c, v in rows_dict[i].items() if v != 0}
        if rhs[i] != 0:
            r[-1] = rhs[i]
        if r:
            mat.append(r)

    pivot_cols = []
    pivot_rows = []
    used_rows = set()
    # Column-by-column Markowitz-lite pivot selection (pick sparsest row containing col)
    col_to_rows: dict[int, set[int]] = {}
    for ri, r in enumerate(mat):
        for c in r:
            if c >= 0:
                col_to_rows.setdefault(c, set()).add(ri)

    for col in range(ncols):
        cands = [ri for ri in col_to_rows.get(col, ()) if ri not in used_rows and mat[ri].get(col, 0) != 0]
        if not cands:
            continue
        piv_r = min(cands, key=lambda ri: len(mat[ri]))
        used_rows.add(piv_r)
        piv_val = mat[piv_r][col]
        # Normalize pivot row
        if piv_val != 1:
            inv = F(1) / piv_val
            mat[piv_r] = {k: v * inv for k, v in mat[piv_r].items()}
        # Eliminate col from all other rows containing col
        targets = [ri for ri in list(col_to_rows.get(col, ())) if ri != piv_r and mat[ri].get(col, 0) != 0]
        prow = mat[piv_r]
        for ri in targets:
            row = mat[ri]
            fac = row.pop(col)
            col_to_rows[col].discard(ri)
            for k, pv in prow.items():
                if k == col:
                    continue
                nv = row.get(k, F(0)) - fac * pv
                if nv == 0:
                    if k in row:
                        del row[k]
                    if k >= 0 and k in col_to_rows:
                        col_to_rows[k].discard(ri)
                else:
                    row[k] = nv
                    if k >= 0:
                        col_to_rows.setdefault(k, set()).add(ri)
        pivot_cols.append(col)
        pivot_rows.append(piv_r)

    # Check consistency
    for ri, row in enumerate(mat):
        if ri not in used_rows and row.get(-1, F(0)) != 0:
            return None

    x = [F(0)] * ncols
    for col, ri in zip(pivot_cols, pivot_rows):
        x[col] = mat[ri].get(-1, F(0))
    return x


def solve_exact_3d_cert(name: str, G: dict) -> dict:
    ns, nk, ng, ng_left, static_gens, kin_gens, eq_res, kin_eq = build_forms(G)
    m = ns * nk

    # Variable catalog:
    # 0: bound (free, objective = -bound -> maximize bound)
    # multC entries (p, q): free if p == q < ng_left, else >= 0
    # multEq entries (e, kVar): free
    # multKinEq entries (sVar, t): free
    var_meta = [("bound", None)]
    var_bounds = [(None, None)]
    cols_exact: list[list[tuple[int, Fraction]]] = [[(0 * nk + 0, F(1))]]  # +bound at (0,0)

    for p in range(ng):
        sp = static_gens[p]
        for q in range(ng):
            kq = kin_gens[q]
            entries = []
            for a, ca in sp:
                for b, cb in kq:
                    entries.append((a * nk + b, ca * cb))
            if not entries:
                continue
            var_meta.append(("C", (p, q)))
            is_diag = (p == q and p < ng_left)
            var_bounds.append((None, None) if is_diag else (0.0, None))
            cols_exact.append(entries)

    for e, re_form in enumerate(eq_res):
        if not re_form:
            continue
        for kVar in range(nk):
            entries = [(a * nk + kVar, ca) for a, ca in re_form]
            var_meta.append(("Eq", (e, kVar)))
            var_bounds.append((None, None))
            cols_exact.append(entries)

    for sVar in range(ns):
        for t, kt_form in enumerate(kin_eq):
            if not kt_form:
                continue
            entries = [(sVar * nk + b, cb) for b, cb in kt_form]
            var_meta.append(("KinEq", (sVar, t)))
            var_bounds.append((None, None))
            cols_exact.append(entries)

    nvars = len(var_meta)
    rows_i, cols_j, vals = [], [], []
    for j_col, ents in enumerate(cols_exact):
        for r_idx, v in ents:
            rows_i.append(r_idx)
            cols_j.append(j_col)
            vals.append(float(v))

    A_eq = sparse.csc_matrix((vals, (rows_i, cols_j)), shape=(m, nvars))
    b_eq = np.zeros(m)
    b_eq[1 * nk + 0] = 1.0  # lam * 1 at (1, 0)
    c_obj = np.zeros(nvars)
    c_obj[0] = -1.0  # maximize bound

    res = linprog(c_obj, A_eq=A_eq, b_eq=b_eq, bounds=var_bounds, method="highs-ds")
    if not res.success:
        raise RuntimeError(f"HiGHS LP failed on {name}: {res.message}")

    lam_float = res.x[0]
    print(f"[{name}] LP optimal bound = {lam_float:.12f} (ns={ns}, nk={nk}, nvars={nvars})")

    # Extract exact rational solution on the active simplex support!
    # Keep all columns with |x_j| > 1e-10 (plus col 0 = bound).
    active_cols = [0] + [j for j in range(1, nvars) if abs(res.x[j]) > 1e-10]
    # Sort active columns so non-neg C variables with largest values are kept first
    rows_q: list[dict[int, Fraction]] = [{} for _ in range(m)]
    for local_j, orig_j in enumerate(active_cols):
        for r_idx, v in cols_exact[orig_j]:
            rows_q[r_idx][local_j] = rows_q[r_idx].get(local_j, F(0)) + v
    rhs_q = [F(0)] * m
    rhs_q[1 * nk + 0] = F(1)

    x_act = exact_sparse_rref_solve(rows_q, rhs_q, len(active_cols))
    if x_act is None:
        raise RuntimeError(f"[{name}] Active support inconsistent in Q!")

    # Verify nonnegativity of all off-diagonal C variables; if any tiny numerical artifact occurred,
    # iterate by dropping any negative off-diag variable or pulling back bound slightly.
    neg_off = [
        (local_j, active_cols[local_j], x_act[local_j])
        for local_j in range(1, len(active_cols))
        if var_bounds[active_cols[local_j]][0] == 0.0 and x_act[local_j] < 0
    ]
    if neg_off:
        raise RuntimeError(f"[{name}] Negative off-diagonal C entries after exact solve: {neg_off[:5]}")

    bound_q = x_act[0]
    multC, multEq, multKinEq = [], [], []
    for local_j in range(1, len(active_cols)):
        val = x_act[local_j]
        if val == 0:
            continue
        kind, payload = var_meta[active_cols[local_j]]
        if kind == "C":
            p, q = payload
            multC.append([p, q, rat_json(val)])
        elif kind == "Eq":
            e, kVar = payload
            multEq.append([e, kVar, rat_json(val)])
        elif kind == "KinEq":
            sVar, t = payload
            multKinEq.append([sVar, t, rat_json(val)])

    # Independent exact Q residual verification (mirroring RatCheck3D.lean)
    res_mat = [F(0)] * m
    res_mat[1 * nk + 0] += F(1)
    res_mat[0 * nk + 0] -= bound_q
    for local_j in range(1, len(active_cols)):
        val = x_act[local_j]
        if val == 0:
            continue
        for r_idx, coeff in cols_exact[active_cols[local_j]]:
            res_mat[r_idx] -= val * coeff
    assert all(v == 0 for v in res_mat), f"[{name}] NON-ZERO exact Q residual!"
    print(f"  Exact Q bound = {bound_q.numerator}/{bound_q.denominator} ({float(bound_q):.8f}), "
          f"nnz(multC)={len(multC)}, nnz(multEq)={len(multEq)}, nnz(multKinEq)={len(multKinEq)} — EXACT ZERO RESIDUAL!")

    return {
        "format": "frictional-cert-3d.v1",
        "name": name,
        "geometry": {
            "nv": G["nv"],
            "nf": G["nf"],
            "blocks": [
                {
                    "c": vec3_json(b["c"]),
                    "f0": vec3_json(b["f0"]),
                    "m0": vec3_json(b["m0"]),
                    "f1": vec3_json(b["f1"]),
                    "m1": vec3_json(b["m1"]),
                }
                for b in G["blocks"]
            ],
            "joints": [
                {
                    "blockA": jt["blockA"],
                    "blockB": jt["blockB"],
                    "verts": [vec3_json(v) for v in jt["verts"]],
                    "center": vec3_json(jt["center"]),
                    "n": vec3_json(jt["n"]),
                    "tangDirs": [vec3_json(td) for td in jt["tangDirs"]],
                    "mu": rat_json(jt["mu"]),
                }
                for jt in G["joints"]
            ],
        },
        "certificate": {
            "bound": rat_json(bound_q),
            "activeZeros": [],
            "multC": multC,
            "multEq": multEq,
            "multKinEq": multKinEq,
            "multZeroK": [],
        },
    }


def main():
    out_dir = Path(__file__).resolve().parent.parent / "certificates_3d"
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Canonical 3D Sliding/Tilting Block: [0,2] x [0,2] x [0,3], centroid (1, 1, 3/2),
    #    W = 6, live Fx = 1 at centroid, mu = 1 -> tilting at lambda* = 4 < sliding (6)!
    g1 = {
        "nv": 4,
        "nf": 4,
        "blocks": [
            {
                "c": (F(1), F(1), F(3) / 2),
                "f0": (F(0), F(0), F(-6)),
                "m0": (F(0), F(0), F(0)),
                "f1": (F(1), F(0), F(0)),
                "m1": (F(0), F(0), F(0)),
            }
        ],
        "joints": [
            {
                "blockA": None,
                "blockB": 0,
                "verts": [
                    (F(0), F(0), F(0)),
                    (F(2), F(0), F(0)),
                    (F(2), F(2), F(0)),
                    (F(0), F(2), F(0)),
                ],
                "center": (F(1), F(1), F(0)),
                "n": (F(0), F(0), F(1)),
                "tangDirs": [
                    (F(1), F(0), F(0)),
                    (F(-1), F(0), F(0)),
                    (F(0), F(1), F(0)),
                    (F(0), F(-1), F(0)),
                ],
                "mu": F(1),
            }
        ],
    }

    # 2. Canonical 3D Torsional Eccentric Block on 4 Corner Contacts:
    #    Rigid 3D slab with centroid (0, 0, 1), weight W = 8, eccentric horizontal live force
    #    Fx = 1 applied along y = +1 edge (so yaw torque Mz = -1!), resting on 4 corner pads
    #    at (±1, ±1, 0) with mu = 1/2 and 4-gon Coulomb friction cones -> coupled 3D sliding-torsion-overturning!
    corners = [(F(1), F(1), F(0)), (F(-1), F(1), F(0)), (F(-1), F(-1), F(0)), (F(1), F(-1), F(0))]
    g2 = {
        "nv": 1,
        "nf": 4,
        "blocks": [
            {
                "c": (F(0), F(0), F(1)),
                "f0": (F(0), F(0), F(-8)),
                "m0": (F(0), F(0), F(0)),
                "f1": (F(1), F(0), F(0)),
                "m1": (F(0), F(0), F(-1)),
            }
        ],
        "joints": [
            {
                "blockA": None,
                "blockB": 0,
                "verts": [pt],
                "center": pt,
                "n": (F(0), F(0), F(1)),
                "tangDirs": [
                    (F(1), F(0), F(0)),
                    (F(-1), F(0), F(0)),
                    (F(0), F(1), F(0)),
                    (F(0), F(-1), F(0)),
                ],
                "mu": F(1) / 2,
            }
            for pt in corners
        ],
    }

    # 3. Canonical 3D 2-Block Corner Pier:
    #    Full 3D extrusion of Paper 1's 2-block masonry pier (mu = 3/5) with biaxial 3D live load
    #    f1 = (1, 1/4, 0) on block 0:
    #    Block 0: [0,1]x[0,2]x[0,3], c = (1/2, 1, 3/2), W = 3
    #    Block 1: [1,3]x[0,2]x[0,3/2], c = (2, 1, 3/4), W = 3
    #    Joint 0: ground -> block 0 (z = 0, n = (0,0,1))
    #    Joint 1: ground -> block 1 (z = 0, n = (0,0,1))
    #    Joint 2: block 0 -> block 1 (x = 1, n = (1,0,0), vertical 3D interface!)
    g3 = {
        "nv": 4,
        "nf": 4,
        "blocks": [
            {
                "c": (F(1) / 2, F(1), F(3) / 2),
                "f0": (F(0), F(0), F(-3)),
                "m0": (F(0), F(0), F(0)),
                "f1": (F(1), F(1) / 4, F(0)),
                "m1": (F(0), F(0), F(0)),
            },
            {
                "c": (F(2), F(1), F(3) / 4),
                "f0": (F(0), F(0), F(-3)),
                "m0": (F(0), F(0), F(0)),
                "f1": (F(0), F(0), F(0)),
                "m1": (F(0), F(0), F(0)),
            },
        ],
        "joints": [
            {
                "blockA": None,
                "blockB": 0,
                "verts": [(F(0), F(0), F(0)), (F(1), F(0), F(0)), (F(1), F(2), F(0)), (F(0), F(2), F(0))],
                "center": (F(1) / 2, F(1), F(0)),
                "n": (F(0), F(0), F(1)),
                "tangDirs": [(F(1), F(0), F(0)), (F(-1), F(0), F(0)), (F(0), F(1), F(0)), (F(0), F(-1), F(0))],
                "mu": F(3) / 5,
            },
            {
                "blockA": None,
                "blockB": 1,
                "verts": [(F(1), F(0), F(0)), (F(3), F(0), F(0)), (F(3), F(2), F(0)), (F(1), F(2), F(0))],
                "center": (F(2), F(1), F(0)),
                "n": (F(0), F(0), F(1)),
                "tangDirs": [(F(1), F(0), F(0)), (F(-1), F(0), F(0)), (F(0), F(1), F(0)), (F(0), F(-1), F(0))],
                "mu": F(3) / 5,
            },
            {
                "blockA": 0,
                "blockB": 1,
                "verts": [
                    (F(1), F(0), F(0)),
                    (F(1), F(2), F(0)),
                    (F(1), F(2), F(3) / 2),
                    (F(1), F(0), F(3) / 2),
                ],
                "center": (F(1), F(1), F(3) / 4),
                "n": (F(1), F(0), F(0)),
                "tangDirs": [(F(0), F(1), F(0)), (F(0), F(-1), F(0)), (F(0), F(0), F(1)), (F(0), F(0), F(-1))],
                "mu": F(3) / 5,
            },
        ],
    }

    certs = {}
    for fname, name, g in [
        ("block3d_slide_tilt.json", "block3d_slide_tilt", g1),
        ("block3d_torsion_4pad.json", "block3d_torsion_4pad", g2),
        ("pier3d_2block_corner.json", "pier3d_2block_corner", g3),
    ]:
        cert = solve_exact_3d_cert(name, g)
        certs[name] = cert
        (out_dir / fname).write_text(json.dumps(cert, indent=2) + "\n")

    # Export 2 negative tampered 3D certificates that certcheck3d MUST reject (exit code 1):
    # Tamper 1: Inflate bound of block3d_slide_tilt by +1/1000
    t1 = json.loads(json.dumps(certs["block3d_slide_tilt"]))
    t1["name"] = "tamper_bound_shift_3d"
    b0 = Fraction(int(t1["certificate"]["bound"]["n"]), int(t1["certificate"]["bound"]["d"])) + Fraction(1, 1000)
    t1["certificate"]["bound"] = rat_json(b0)
    (out_dir / "tamper_bound_shift_3d.json").write_text(json.dumps(t1, indent=2) + "\n")

    # Tamper 2: Negate a positive off-diagonal multiplier in multC of block3d_torsion_4pad
    t2 = json.loads(json.dumps(certs["block3d_torsion_4pad"]))
    t2["name"] = "tamper_neg_multc_3d"
    mutated = False
    for entry in t2["certificate"]["multC"]:
        p, q, r = entry
        if p != q and int(r["n"]) > 0:
            entry[2] = {"n": str(-int(r["n"])), "d": r["d"]}
            mutated = True
            break
    assert mutated, "Could not find positive off-diagonal multC entry to tamper"
    (out_dir / "tamper_neg_multc_3d.json").write_text(json.dumps(t2, indent=2) + "\n")

    print(f"Exported 3 valid + 2 tampered 3D certificates to {out_dir}")


if __name__ == "__main__":
    main()
