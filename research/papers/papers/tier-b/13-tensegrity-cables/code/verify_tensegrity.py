#!/usr/bin/env python3
"""
Paper 13 Computational Verification Suite:
  1. Exact-Q Superstability & Anchored Cable-Net Certificate Generator (8 benchmarks)
     -> Exports tensegrity-cert.v1 JSON certificates verified by compiled Lean 4 `certchecktensegrity`.
  2. Independent RK4 Unilateral Cable Slackening & Snap-Back Shock Verification Suite
     -> Verifies exact L2 Arias instanton barriers, linear taut-cable factor-of-2 unconservatism,
        snap-back re-tensioning impact velocities, and DAF shock spikes across 4 realistic structures.
  3. Writes all verified results to code/verified_results.json.
"""

import json
import math
import subprocess
import time
from fractions import Fraction
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = ROOT / "certificates"
CERT_DIR.mkdir(parents=True, exist_ok=True)
CERTCHECK = LEAN_ROOT / ".lake" / "build" / "bin" / "certchecktensegrity"


# ---------------------------------------------------------------------------
# 1. Exact-Q Linear Algebra Utilities (Zero Floating-Point in Certificates)
# ---------------------------------------------------------------------------

def frac_json(q: Fraction) -> dict:
    q = Fraction(q)
    return {"n": str(q.numerator), "d": str(q.denominator)}


def rat_mat_mul(A, B):
    r, k = len(A), len(A[0])
    c = len(B[0])
    return [[sum(A[i][t] * B[t][j] for t in range(k)) for j in range(c)] for i in range(r)]


def rat_transpose(A):
    return [[A[i][j] for i in range(len(A))] for j in range(len(A[0]))]


def rat_invert(A):
    """Exact Gauss-Jordan inverse over Q for a nonsingular square matrix."""
    n = len(A)
    M = [row[:] + [Fraction(1 if i == j else 0) for j in range(n)] for i, row in enumerate(A)]
    for col in range(n):
        piv = None
        for i in range(col, n):
            if M[i][col] != 0:
                piv = i
                break
        if piv is None:
            raise ValueError(f"Singular rational matrix at column {col}")
        M[col], M[piv] = M[piv], M[col]
        pv = M[col][col]
        M[col] = [x / pv for x in M[col]]
        for i in range(n):
            if i != col and M[i][col] != 0:
                f = M[i][col]
                M[i] = [M[i][j] - f * M[col][j] for j in range(2 * n)]
    return [row[n:] for row in M]


def rat_pivoted_ldlt(M_in):
    """Exact rational pivoted LDL^T decomposition of symmetric PSD matrix M:
    M = sum_{k=0}^{r-1} d_k v_k v_k^T with d_k > 0."""
    n = len(M_in)
    M = [[Fraction(x) for x in row] for row in M_in]
    pivots = []
    factors = []
    while True:
        best_p = None
        best_val = Fraction(0)
        for i in range(n):
            if M[i][i] > best_val:
                best_val = M[i][i]
                best_p = i
        if best_p is None:
            break
        d_k = M[best_p][best_p]
        v_k = [M[best_p][j] / d_k for j in range(n)]
        pivots.append(d_k)
        factors.append(v_k)
        for i in range(n):
            for j in range(n):
                M[i][j] -= d_k * v_k[i] * v_k[j]
    # Verify exact zero remainder
    for i in range(n):
        for j in range(n):
            assert M[i][j] == 0, f"Nonzero LDLT remainder at ({i},{j}): {M[i][j]}"
    return pivots, factors


def build_omega_rat(n, members):
    O = [[Fraction(0) for _ in range(n)] for _ in range(n)]
    for a, b, is_c, w in members:
        w = Fraction(w)
        O[a][a] += w
        O[b][b] += w
        O[a][b] -= w
        O[b][a] -= w
    return O


def build_free_certificate(name, label, d, nodes_in, members_in):
    n = len(nodes_in)
    nodes = [[Fraction(x) for x in nd] for nd in nodes_in]
    members = [(int(a), int(b), bool(is_c), Fraction(w)) for a, b, is_c, w in members_in]
    m = len(members)
    O = build_omega_rat(n, members)

    # 1. Verify exact self-stress equilibrium Omega * P = 0
    for i in range(n):
        for c in range(d):
            val = sum(O[i][j] * nodes[j][c] for j in range(n))
            assert val == 0, f"{name}: equilibrium residual at node {i} coord {c}: {val}"

    # 2. Exact rational pivoted LDL^T
    pivots, V = rat_pivoted_ldlt(O)
    r = len(pivots)
    assert r == n - d - 1, f"{name}: expected rank {n - d - 1}, got {r}"
    assert all(p > 0 for p in pivots)

    # 3. Exact affine kernel complement P * C + W * V = I_n
    P = [[nodes[i][c] for c in range(d)] + [Fraction(1)] for i in range(n)]
    Pt = rat_transpose(P)
    PtP = rat_mat_mul(Pt, P)
    C = rat_mat_mul(rat_invert(PtP), Pt)  # (d+1) x n
    PC = rat_mat_mul(P, C)
    E = [[(Fraction(1) if i == j else Fraction(0)) - PC[i][j] for j in range(n)] for i in range(n)]
    Vt = rat_transpose(V)
    VVt = rat_mat_mul(V, Vt)
    W = rat_mat_mul(rat_mat_mul(E, Vt), rat_invert(VVt))  # n x r

    # Verify exact P*C + W*V = I_n
    WV = rat_mat_mul(W, V)
    for i in range(n):
        for j in range(n):
            target = Fraction(1) if i == j else Fraction(0)
            assert PC[i][j] + WV[i][j] == target, f"{name}: PC+WV != I at ({i},{j})"

    # 4. Exact No-Conic-at-Infinity dual reconstruction tensor R[a][b][e]
    pairs = [(a, b) for a in range(d) for b in range(a, d)]
    pair_idx = {p: idx for idx, p in enumerate(pairs)}
    sd = len(pairs)
    Phi = []
    for a_nd, b_nd, _, _ in members:
        dv = [nodes[a_nd][c] - nodes[b_nd][c] for c in range(d)]
        row = [dv[i] * dv[j] * (Fraction(1) if i == j else Fraction(2)) for i, j in pairs]
        Phi.append(row)
    Phit = rat_transpose(Phi)
    Qinv = rat_mat_mul(rat_invert(rat_mat_mul(Phit, Phi)), Phit)  # sd x m
    R = [[[Fraction(0) for _ in range(m)] for _ in range(d)] for _ in range(d)]
    for a in range(d):
        for b in range(d):
            p = (min(a, b), max(a, b))
            idx = pair_idx[p]
            for e in range(m):
                R[a][b][e] = Qinv[idx][e]

    # Verify exact reconstruction identity
    for a in range(d):
        for b in range(d):
            for c in range(d):
                for cp in range(d):
                    lhs = sum(
                        R[a][b][e]
                        * (nodes[members[e][0]][c] - nodes[members[e][1]][c])
                        * (nodes[members[e][0]][cp] - nodes[members[e][1]][cp])
                        for e in range(m)
                    )
                    rhs = (
                        (Fraction(1) if (a == c and b == cp) else Fraction(0))
                        + (Fraction(1) if (a == cp and b == c) else Fraction(0))
                    ) / 2
                    assert lhs == rhs, f"{name}: conic recon mismatch at ({a},{b},{c},{cp})"

    cert_json = {
        "format": "tensegrity-cert.v1",
        "mode": "free",
        "name": name,
        "tensegrity": {
            "dim": d,
            "nodes": [[frac_json(x) for x in nd] for nd in nodes],
            "members": [
                {"nodeA": a, "nodeB": b, "isCable": is_c, "omega": frac_json(w)}
                for a, b, is_c, w in members
            ],
        },
        "cert": {
            "rank": r,
            "pivots": [frac_json(p) for p in pivots],
            "factors": [[frac_json(x) for x in row] for row in V],
            "C": [[frac_json(x) for x in row] for row in C],
            "W": [[frac_json(x) for x in row] for row in W],
            "R": [[[frac_json(x) for x in vec] for vec in mat] for mat in R],
        },
    }

    # Spectral & Maxwell metrics
    O_np = np.array([[float(x) for x in row] for row in O])
    evals = sorted(float(ev) for ev in np.linalg.eigvalsh(O_np))
    nodes_f = np.array([[float(x) for x in nd] for nd in nodes])
    cable_lp = 0.0
    strut_lp = 0.0
    for a, b, is_c, w in members:
        L2 = float(np.sum((nodes_f[a] - nodes_f[b]) ** 2))
        if is_c:
            cable_lp += float(w) * L2
        else:
            strut_lp += (-float(w)) * L2
    assert abs(cable_lp - strut_lp) < 1e-10

    meta = {
        "name": name,
        "label": label,
        "mode": "free",
        "dim": d,
        "n_nodes": n,
        "n_fixed": 0,
        "n_free": n,
        "n_cables": sum(1 for _, _, c, _ in members if c),
        "n_struts": sum(1 for _, _, c, _ in members if not c),
        "rank": r,
        "zero_modes": d + 1,
        "eigenvalues": evals,
        "pivots_float": [float(p) for p in pivots],
        "pivots_exact": [f"{p.numerator}/{p.denominator}" for p in pivots],
        "min_pos_eig": evals[d + 1],
        "max_eig": evals[-1],
        "maxwell_cable_TL": cable_lp,
        "maxwell_strut_CL": strut_lp,
        "maxwell_balance_err": abs(cable_lp - strut_lp),
        "nodes": [[float(x) for x in nd] for nd in nodes],
        "members": [[a, b, is_c, float(w)] for a, b, is_c, w in members],
    }
    return cert_json, meta


def build_anchored_certificate(name, label, d, nodes_in, is_fixed, members_in):
    n = len(nodes_in)
    nodes = [[Fraction(x) for x in nd] for nd in nodes_in]
    members = [(int(a), int(b), bool(is_c), Fraction(w)) for a, b, is_c, w in members_in]
    O = build_omega_rat(n, members)
    free_idx = [i for i in range(n) if not is_fixed[i]]
    nf = len(free_idx)

    # 1. Verify exact equilibrium on all free nodes
    for i in free_idx:
        for c in range(d):
            val = sum(O[i][j] * nodes[j][c] for j in range(n))
            assert val == 0, f"{name}: free node {i} coord {c} eq residual {val}"

    # 2. Extract free block Omega_FF and run exact pivoted LDL^T
    OFF = [[O[i][j] for j in free_idx] for i in free_idx]
    pivots, V_F = rat_pivoted_ldlt(OFF)
    r = len(pivots)
    assert r == nf, f"{name}: expected full free rank {nf}, got {r}"
    assert all(p > 0 for p in pivots)

    # 3. Exact inverse W_F = V_F^{-1}
    W_F = rat_invert(V_F)

    # Embed into full r x n and n x r matrices
    V_full = [[Fraction(0) for _ in range(n)] for _ in range(r)]
    for k in range(r):
        for col_f, orig_j in enumerate(free_idx):
            V_full[k][orig_j] = V_F[k][col_f]
    W_full = [[Fraction(0) for _ in range(r)] for _ in range(n)]
    for row_f, orig_i in enumerate(free_idx):
        for k in range(r):
            W_full[orig_i][k] = W_F[row_f][k]

    # Verify exact free-block LDL^T & inverse
    for i in free_idx:
        for j in free_idx:
            rec = sum(pivots[k] * V_full[k][i] * V_full[k][j] for k in range(r))
            assert rec == O[i][j]
            inv_ij = sum(W_full[i][k] * V_full[k][j] for k in range(r))
            assert inv_ij == (Fraction(1) if i == j else Fraction(0))

    cert_json = {
        "format": "tensegrity-cert.v1",
        "mode": "anchored",
        "name": name,
        "tensegrity": {
            "dim": d,
            "nodes": [[frac_json(x) for x in nd] for nd in nodes],
            "members": [
                {"nodeA": a, "nodeB": b, "isCable": is_c, "omega": frac_json(w)}
                for a, b, is_c, w in members
            ],
        },
        "cert": {
            "isFixed": [bool(b) for b in is_fixed],
            "rank": r,
            "pivots": [frac_json(p) for p in pivots],
            "factors": [[frac_json(x) for x in row] for row in V_full],
            "W": [[frac_json(x) for x in row] for row in W_full],
        },
    }

    OFF_np = np.array([[float(x) for x in row] for row in OFF])
    evals = sorted(float(ev) for ev in np.linalg.eigvalsh(OFF_np))
    O_np = np.array([[float(x) for x in row] for row in O])
    nodes_f = np.array([[float(x) for x in nd] for nd in nodes])
    cable_lp = 0.0
    strut_lp = 0.0
    for a, b, is_c, w in members:
        L2 = float(np.sum((nodes_f[a] - nodes_f[b]) ** 2))
        if is_c:
            cable_lp += float(w) * L2
        else:
            strut_lp += (-float(w)) * L2
    # External anchor reaction virial sum_i <f_i, p_i>
    F_ext = O_np @ nodes_f
    virial = float(np.sum(F_ext * nodes_f))
    assert abs((cable_lp - strut_lp) - virial) < 1e-10

    meta = {
        "name": name,
        "label": label,
        "mode": "anchored",
        "dim": d,
        "n_nodes": n,
        "n_fixed": n - nf,
        "n_free": nf,
        "n_cables": sum(1 for _, _, c, _ in members if c),
        "n_struts": sum(1 for _, _, c, _ in members if not c),
        "rank": r,
        "zero_modes": 0,
        "eigenvalues": evals,
        "pivots_float": [float(p) for p in pivots],
        "pivots_exact": [f"{p.numerator}/{p.denominator}" for p in pivots],
        "min_pos_eig": evals[0],
        "max_eig": evals[-1],
        "maxwell_cable_TL": cable_lp,
        "maxwell_strut_CL": strut_lp,
        "maxwell_anchor_virial": virial,
        "maxwell_balance_err": abs((cable_lp - strut_lp) - virial),
        "nodes": [[float(x) for x in nd] for nd in nodes],
        "is_fixed": [bool(b) for b in is_fixed],
        "members": [[a, b, is_c, float(w)] for a, b, is_c, w in members],
    }
    return cert_json, meta


# ---------------------------------------------------------------------------
# 2. The 8 Canonical 2D & 3D Tensegrity / Cable-Net Benchmarks
# ---------------------------------------------------------------------------

def build_all_benchmarks():
    specs = []

    # 1. 2D Snelson X-Module
    specs.append(build_free_certificate(
        "tensegrity_2d_snelson_x",
        "2D Snelson X-Module",
        2,
        [[0, 0], [2, 0], [2, 2], [0, 2]],
        [
            (0, 1, True, 1), (1, 2, True, 1), (2, 3, True, 1), (3, 0, True, 1),
            (0, 2, False, -1), (1, 3, False, -1),
        ],
    ))

    # 2. 2D 6-Node Prestressed Cable-Truss Arch (synthesized from exact rank-3 PSD stress matrix)
    pts2 = [[-3, 0], [0, -1], [3, 0], [2, 2], [0, 3], [-2, 2]]
    u1 = [1, -1, 1, -1, 1, -1]
    u2 = [1, -2, 1, 1, -2, 1]
    u3 = [2, 0, -2, 3, 0, -3]
    O2 = [[8 * u1[i] * u1[j] + 2 * u2[i] * u2[j] + 1 * u3[i] * u3[j] for j in range(6)] for i in range(6)]
    m2 = [(i, j, O2[i][j] < 0, Fraction(-O2[i][j])) for i in range(6) for j in range(i + 1, 6) if O2[i][j] != 0]
    specs.append(build_free_certificate(
        "tensegrity_2d_arch_6node",
        "2D 6-Node Cable-Truss Arch",
        2,
        pts2,
        m2,
    ))

    # 3. 3D Snelson 3-Strut Simplex Prism (exact rational y-scale 7/4 ≈ √3)
    s = Fraction(7, 4)
    specs.append(build_free_certificate(
        "tensegrity_3d_snelson_3prism",
        "3D Snelson 3-Strut Simplex Prism",
        3,
        [
            [2, 0, 0], [-1, s, 0], [-1, -s, 0],
            [3, s, 3], [-3, s, 3], [0, -2 * s, 3],
        ],
        [
            (0, 1, True, 1), (1, 2, True, 1), (2, 0, True, 1),
            (3, 4, True, Fraction(1, 3)), (4, 5, True, Fraction(1, 3)), (5, 3, True, Fraction(1, 3)),
            (0, 3, True, 1), (1, 4, True, 1), (2, 5, True, 1),
            (0, 4, False, -1), (1, 5, False, -1), (2, 3, False, -1),
        ],
    ))

    # 4. 3D 4-Strut Tensegrity Prism (exact 4-fold symmetric integer coordinates!)
    specs.append(build_free_certificate(
        "tensegrity_3d_4prism",
        "3D 4-Strut Tensegrity Prism",
        3,
        [
            [1, 0, 0], [0, 1, 0], [-1, 0, 0], [0, -1, 0],
            [1, 1, 2], [-1, 1, 2], [-1, -1, 2], [1, -1, 2],
        ],
        [
            (0, 1, True, 1), (1, 2, True, 1), (2, 3, True, 1), (3, 0, True, 1),
            (4, 5, True, Fraction(1, 2)), (5, 6, True, Fraction(1, 2)),
            (6, 7, True, Fraction(1, 2)), (7, 4, True, Fraction(1, 2)),
            (0, 4, True, 1), (1, 5, True, 1), (2, 6, True, 1), (3, 7, True, 1),
            (0, 5, False, -1), (1, 6, False, -1), (2, 7, False, -1), (3, 4, False, -1),
        ],
    ))

    # 5. 3D 6-Strut Expanded Octahedron (Jessen/Snelson Icosahedral Tensegrity, exact integers!)
    pts5 = [
        [2, 1, 0], [-2, 1, 0], [2, -1, 0], [-2, -1, 0],
        [0, 2, 1], [0, -2, 1], [0, 2, -1], [0, -2, -1],
        [1, 0, 2], [1, 0, -2], [-1, 0, 2], [-1, 0, -2],
    ]
    struts5 = [(0, 1), (2, 3), (4, 5), (6, 7), (8, 9), (10, 11)]
    cables5 = [
        (i, j)
        for i in range(12)
        for j in range(i + 1, 12)
        if sum((pts5[i][k] - pts5[j][k]) ** 2 for k in range(3)) == 6
    ]
    m5 = [(a, b, True, 1) for a, b in cables5] + [(a, b, False, Fraction(-3, 2)) for a, b in struts5]
    specs.append(build_free_certificate(
        "tensegrity_3d_expanded_octahedron",
        "3D 6-Strut Expanded Octahedron",
        3,
        pts5,
        m5,
    ))

    # 6. 3D 2-Stage Stacked Tensegrity Tower (12 nodes, 6 struts, 33 cables, exact rank 8!)
    pts6 = [
        [2, 0, 0], [-1, s, 0], [-1, -s, 0],
        [3, s, 2], [-3, s, 2], [0, -2 * s, 2],
        [3, s, 4], [-3, s, 4], [0, -2 * s, 4],
        [2, 0, 6], [-1, s, 6], [-1, -s, 6],
    ]
    w_d1, w_d2, w_v, w_s, w_12, w_b, w_m = (
        Fraction(5), Fraction(1), Fraction(3), Fraction(-6), Fraction(12), Fraction(6), Fraction(4, 3)
    )
    m6 = []
    for i in range(3):
        m6.append((i, (i + 1) % 3, True, w_b))
        m6.append((9 + i, 9 + (i + 1) % 3, True, w_b))
        m6.append((3 + i, 3 + (i + 1) % 3, True, w_m))
        m6.append((6 + i, 6 + (i + 1) % 3, True, w_m))
        m6.append((3 + i, 6 + i, True, w_12))
        m6.append((i, 6 + i, True, w_v))
        m6.append((i, 6 + (i + 1) % 3, False, w_s))
        m6.append((3 + i, 9 + i, True, w_v))
        m6.append((3 + i, 9 + (i + 2) % 3, False, w_s))
        m6.append((i, 3 + i, True, w_d1))
        m6.append((i, 3 + (i + 2) % 3, True, w_d2))
        m6.append((6 + i, 9 + i, True, w_d1))
        m6.append((6 + i, 9 + (i + 1) % 3, True, w_d2))
    specs.append(build_free_certificate(
        "tensegrity_3d_2stage_tower",
        "3D 2-Stage Stacked Tensegrity Tower",
        3,
        pts6,
        m6,
    ))

    # 7. 3D Geiger Roof Cable-Dome Ring Module (16 nodes: 8 perimeter ring/column anchors, 8 free, 4 flying struts!)
    pts7 = [
        [4, 0, 3], [0, 4, 3], [-4, 0, 3], [0, -4, 3],
        [4, 0, 0], [0, 4, 0], [-4, 0, 0], [0, -4, 0],
        [2, 0, 4], [0, 2, 4], [-2, 0, 4], [0, -2, 4],
        [2, 0, 1], [0, 2, 1], [-2, 0, 1], [0, -2, 1],
    ]
    is_fix7 = [True] * 8 + [False] * 8
    m7 = []
    for i in range(4):
        m7.append((8 + i, 8 + (i + 1) % 4, True, 3))
        m7.append((12 + i, 12 + (i + 1) % 4, True, 3))
        m7.append((8 + i, 12 + i, False, -2))
        m7.append((i, 8 + i, True, 6))
        m7.append((i, 12 + i, True, 4))
        m7.append((4 + i, 12 + i, True, 2))
    specs.append(build_anchored_certificate(
        "tensegrity_3d_geiger_cable_dome",
        "3D Geiger Cable-Dome Ring Module",
        3,
        pts7,
        is_fix7,
        m7,
    ))

    # 8. 3D Suspension-Bridge Anchored Cable-Net Deck Bay (16 nodes: 8 fixed anchors, 8 free, 2 transverse deck struts!)
    pts8 = [
        [-6, -2, 4], [-6, 2, 4], [6, -2, 4], [6, 2, 4],
        [-6, -2, 0], [-6, 2, 0], [6, -2, 0], [6, 2, 0],
        [-2, -2, 2], [-2, 2, 2], [2, -2, 2], [2, 2, 2],
        [-2, -2, 1], [-2, 2, 1], [2, -2, 1], [2, 2, 1],
    ]
    is_fix8 = [True] * 8 + [False] * 8
    m8 = [
        (0, 8, True, 2), (1, 9, True, 2), (2, 10, True, 2), (3, 11, True, 2),
        (8, 10, True, 2), (9, 11, True, 2),
        (8, 12, True, 4), (9, 13, True, 4), (10, 14, True, 4), (11, 15, True, 4),
        (4, 12, True, 4), (5, 13, True, 4), (6, 14, True, 4), (7, 15, True, 4),
        (12, 14, True, Fraction(7, 2)), (13, 15, True, Fraction(7, 2)),
        (12, 15, True, Fraction(1, 2)), (13, 14, True, Fraction(1, 2)),
        (12, 13, False, Fraction(-1, 2)), (14, 15, False, Fraction(-1, 2)),
    ]
    specs.append(build_anchored_certificate(
        "tensegrity_3d_suspension_deck_bay",
        "3D Suspension-Bridge Cable-Net Bay",
        3,
        pts8,
        is_fix8,
        m8,
    ))

    return specs


# ---------------------------------------------------------------------------
# 3. Independent RK4 Unilateral Cable Slackening & Snap-Back Verification
# ---------------------------------------------------------------------------

def sym_cable_force(x: float, d0: float = 1.0) -> float:
    return 0.5 * max(0.0, x + d0) - 0.5 * max(0.0, d0 - x)


def rk4_relax_instanton(delta: float, d0: float = 1.0, zeta: float = 0.05, dt: float = 0.0025, T: float = 180.0):
    """Verify Lean's exact Arias lower bound 2*zeta*(delta^2 + 2*delta*d0 - d0^2) by:
    (1) Integrating unforced damped relaxation y'' + 2*zeta*y' + F(y) = 0 from (delta, 0);
    (2) Time-reversing to u*(t) = 4*zeta*x'(t) and independently forward-integrating from (0, 0) with RK4!"""
    n_steps = int(round(T / dt))
    y = delta
    v = 0.0
    vs_rev = np.empty(n_steps + 1)
    vs_rev[0] = v
    for k in range(n_steps):
        def f(yy, vv):
            return vv, -2.0 * zeta * vv - sym_cable_force(yy, d0)
        k1y, k1v = f(y, v)
        k2y, k2v = f(y + 0.5 * dt * k1y, v + 0.5 * dt * k1v)
        k3y, k3v = f(y + 0.5 * dt * k2y, v + 0.5 * dt * k2v)
        k4y, k4v = f(y + dt * k3y, v + dt * k3v)
        y += (dt / 6.0) * (k1y + 2 * k2y + 2 * k3y + k4y)
        v += (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
        vs_rev[k + 1] = v

    # Time-reversed optimal forcing u*(t) = 4*zeta*x'(t) = -4*zeta*y'(T - t)
    u_arr = -4.0 * zeta * vs_rev[::-1]
    # Trapezoidal L2 energy integral of u*
    E_rk4 = float(np.trapezoid(u_arr ** 2, dx=dt))

    # Independent forward RK4 integration from rest (0, 0) under u*(t)
    xf, vf = 0.0, 0.0
    max_x = 0.0
    for k in range(n_steps):
        u0 = u_arr[k]
        u1 = u_arr[k + 1]
        um = 0.5 * (u0 + u1)
        def g(xx, vv, uu):
            return vv, uu - 2.0 * zeta * vv - sym_cable_force(xx, d0)
        k1x, k1v = g(xf, vf, u0)
        k2x, k2v = g(xf + 0.5 * dt * k1x, vf + 0.5 * dt * k1v, um)
        k3x, k3v = g(xf + 0.5 * dt * k2x, vf + 0.5 * dt * k2v, um)
        k4x, k4v = g(xf + dt * k3x, vf + dt * k3v, u1)
        xf += (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
        vf += (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
        if xf > max_x:
            max_x = xf

    E_lean = 4.0 * zeta * delta ** 2 if delta <= d0 else 2.0 * zeta * (delta ** 2 + 2.0 * delta * d0 - d0 ** 2)
    E_rup = 4.0 * zeta * delta ** 2 if delta <= d0 else 2.0 * zeta * (delta ** 2 + d0 ** 2)
    E_lin = 4.0 * zeta * delta ** 2
    return {
        "delta_over_d0": delta / d0,
        "E_lean_unilateral": E_lean,
        "E_lean_rupture": E_rup,
        "E_linear_taut": E_lin,
        "E_rk4_instanton": E_rk4,
        "rk4_peak_x": max_x,
        "rel_err_E_pct": 100.0 * abs(E_rk4 - E_lean) / E_lean,
        "rel_err_x_pct": 100.0 * abs(max_x - delta) / delta,
        "ratio_lin_vs_unilateral": E_lin / E_lean,
        "ratio_lin_vs_rupture": E_lin / E_rup,
    }


def rk4_snapback_pair(delta: float, d0: float = 1.0, zeta: float = 0.0, dt: float = 0.001, T: float = 12.0):
    """Integrate unforced snap-back release from x(0) = delta > d0, x'(0) = 0."""
    n_steps = int(round(T / dt))
    ts = np.linspace(0.0, T, n_steps + 1)
    xs = np.empty(n_steps + 1)
    vs = np.empty(n_steps + 1)
    t1s = np.empty(n_steps + 1)
    t2s = np.empty(n_steps + 1)
    x, v = delta, 0.0
    v_imp = None
    t_imp = None
    for k in range(n_steps + 1):
        xs[k] = x
        vs[k] = v
        t1s[k] = 0.5 * max(0.0, x + d0) / (0.5 * d0)
        t2s[k] = 0.5 * max(0.0, d0 - x) / (0.5 * d0)
        if k == n_steps:
            break
        def f(yy, vv):
            return vv, -2.0 * zeta * vv - sym_cable_force(yy, d0)
        k1x, k1v = f(x, v)
        k2x, k2v = f(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v)
        k3x, k3v = f(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v)
        k4x, k4v = f(x + dt * k3x, v + dt * k3v)
        x_next = x + (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
        v_next = v + (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
        if v_imp is None and x >= d0 and x_next < d0:
            # Linear interpolation for exact crossing x = d0
            frac = (x - d0) / (x - x_next)
            v_imp = abs(v + frac * (v_next - v))
            t_imp = ts[k] + frac * dt
        x, v = x_next, v_next

    v_imp_bound = math.sqrt(0.5 * (delta - d0) * (delta + 3.0 * d0))
    t2_peak_rk4 = float(np.max(t2s))
    t2_peak_bound = 1.0 + delta / d0
    # Subsample trajectory for JSON storage (every 10th point -> 1201 points)
    step = max(1, n_steps // 600)
    return {
        "delta": delta,
        "d0": d0,
        "zeta": zeta,
        "t_imp": t_imp,
        "v_imp_rk4": v_imp,
        "v_imp_lean_bound": v_imp_bound,
        "t2_peak_rk4": t2_peak_rk4,
        "t2_peak_lean_bound": t2_peak_bound,
        "t": ts[::step].tolist(),
        "x": xs[::step].tolist(),
        "v": vs[::step].tolist(),
        "T1_over_T0": t1s[::step].tolist(),
        "T2_over_T0": t2s[::step].tolist(),
    }


def rk4_single_cable_snapback(m: float, k: float, dstat: float, g: float, zeta: float = 0.0, dt_frac: float = 0.0005):
    """Integrate single unilateral cable m x'' + c x' + k max(0, x) = k dstat from x(0) = -g, x'(0) = 0."""
    wn = math.sqrt(k / m)
    c = 2.0 * zeta * math.sqrt(k * m)
    dt = dt_frac * (2.0 * math.pi / wn)
    T_sim = 2.5 * (2.0 * math.pi / wn) + math.sqrt(2.0 * max(g, 0.0) / (k * dstat / m) + 1e-12)
    n_steps = int(round(T_sim / dt))
    x, v = -g, 0.0
    max_x = 0.0
    Tstat = k * dstat
    for _ in range(n_steps):
        def f(yy, vv):
            return vv, (Tstat - c * vv - k * max(0.0, yy)) / m
        k1x, k1v = f(x, v)
        k2x, k2v = f(x + 0.5 * dt * k1x, v + 0.5 * dt * k1v)
        k3x, k3v = f(x + 0.5 * dt * k2x, v + 0.5 * dt * k2v)
        k4x, k4v = f(x + dt * k3x, v + dt * k3v)
        x += (dt / 6.0) * (k1x + 2 * k2x + 2 * k3x + k4x)
        v += (dt / 6.0) * (k1v + 2 * k2v + 2 * k3v + k4v)
        if x > max_x:
            max_x = x
    daf_rk4 = (k * max(0.0, max_x)) / Tstat
    daf_bound = 1.0 + math.sqrt(1.0 + 2.0 * g / dstat)
    assert daf_rk4 <= daf_bound + 1e-6, f"DAF exceeded Lean bound: {daf_rk4} > {daf_bound}"
    return daf_rk4, daf_bound


def run_engineering_benchmarks():
    """4 realistic civil/aerospace cable structures verifying slackening Arias barriers & snap-back shocks."""
    structures = [
        {
            "id": "cable_stayed_bridge",
            "name": "Cable-Stayed Bridge Stay",
            "desc": "220 m Sutong-class stay cable",
            "T0_kN": 4200.0,
            "k_taut_kN_m": 42000.0,   # k1 = k2 = 21,000 kN/m -> d0 = 0.20 m
            "d0_m": 0.20,
            "m_ton": 180.0,
            "zeta": 0.015,
            "delta_m": 0.70,          # Δ/δ0 = 3.5
            "gap_m": 0.50,            # g/δ0 = 2.5
        },
        {
            "id": "munich_stadium_net",
            "name": "Stadium Cable-Net Roof",
            "desc": "65 m Munich-style saddle net bay",
            "T0_kN": 1800.0,
            "k_taut_kN_m": 24000.0,   # k1 = k2 = 12,000 kN/m -> d0 = 0.15 m
            "d0_m": 0.15,
            "m_ton": 95.0,
            "zeta": 0.025,
            "delta_m": 0.60,          # Δ/δ0 = 4.0
            "gap_m": 0.45,            # g/δ0 = 3.0
        },
        {
            "id": "guyed_broadcast_mast",
            "name": "Guyed Broadcast Mast",
            "desc": "300 m guyed steel tower level",
            "T0_kN": 650.0,
            "k_taut_kN_m": 5200.0,    # k1 = k2 = 2,600 kN/m -> d0 = 0.25 m
            "d0_m": 0.25,
            "m_ton": 42.0,
            "zeta": 0.020,
            "delta_m": 1.25,          # Δ/δ0 = 5.0
            "gap_m": 1.00,            # g/δ0 = 4.0
        },
        {
            "id": "space_tensegrity_boom",
            "name": "Space Tensegrity Boom",
            "desc": "12 m deployable Snelson boom",
            "T0_kN": 12.0,
            "k_taut_kN_m": 1200.0,    # k1 = k2 = 600 kN/m -> d0 = 0.020 m
            "d0_m": 0.020,
            "m_ton": 0.35,            # 350 kg
            "zeta": 0.005,
            "delta_m": 0.120,         # Δ/δ0 = 6.0
            "gap_m": 0.100,           # g/δ0 = 5.0
        },
    ]
    out = []
    for st in structures:
        d0 = st["d0_m"]
        delta = st["delta_m"]
        ratio_d = delta / d0
        zeta = st["zeta"]
        k_single = 0.5 * st["k_taut_kN_m"]  # kN/m
        m = st["m_ton"]                     # metric tons (= kN s^2 / m)
        wn = math.sqrt(st["k_taut_kN_m"] / m)

        # Dimensionless Arias barriers & ratios
        E_lin_nd = 4.0 * zeta * ratio_d ** 2
        E_slack_nd = 2.0 * zeta * (ratio_d ** 2 + 2.0 * ratio_d - 1.0)
        E_rup_nd = 2.0 * zeta * (ratio_d ** 2 + 1.0)
        uncons_slack = E_lin_nd / E_slack_nd
        uncons_rup = E_lin_nd / E_rup_nd

        # Dimensional Arias barrier (acceleration^2 * s = m^2/s^3): scale by (wn^3 * d0^2)
        scale_arias = (wn ** 3) * (d0 ** 2)
        E_lin_dim = E_lin_nd * scale_arias
        E_slack_dim = E_slack_nd * scale_arias

        # Snap-back impact velocity at re-tensioning x = d0 (undamped bound & damped RK4)
        sb_damped = rk4_snapback_pair(ratio_d, 1.0, zeta=zeta, dt=0.001, T=10.0)
        v_imp_bound_ms = wn * d0 * sb_damped["v_imp_lean_bound"]
        v_imp_rk4_ms = wn * d0 * sb_damped["v_imp_rk4"]

        # Single-cable snap-back DAF for slack gap g (both undamped exact & damped RK4)
        daf_undamped_rk4, daf_bound = rk4_single_cable_snapback(m, k_single, d0, st["gap_m"], zeta=0.0)
        daf_damped_rk4, _ = rk4_single_cable_snapback(m, k_single, d0, st["gap_m"], zeta=zeta)
        T_peak_kN = daf_damped_rk4 * st["T0_kN"]

        out.append({
            **st,
            "wn_rad_s": wn,
            "delta_over_d0": ratio_d,
            "gap_over_d0": st["gap_m"] / d0,
            "E_lin_m2_s3": E_lin_dim,
            "E_slack_m2_s3": E_slack_dim,
            "ratio_lin_vs_unilateral": uncons_slack,
            "ratio_lin_vs_rupture": uncons_rup,
            "v_imp_lean_bound_ms": v_imp_bound_ms,
            "v_imp_rk4_ms": v_imp_rk4_ms,
            "pair_rebound_T2_T0_rk4": sb_damped["t2_peak_rk4"],
            "pair_rebound_T2_T0_bound": sb_damped["t2_peak_lean_bound"],
            "single_cable_daf_bound": daf_bound,
            "single_cable_daf_undamped_rk4": daf_undamped_rk4,
            "single_cable_daf_damped_rk4": daf_damped_rk4,
            "single_cable_T_peak_kN": T_peak_kN,
        })
    return out


def main():
    print("=== 1. Building & Exporting 8 Exact-Q Tensegrity Superstability Certificates ===")
    specs = build_all_benchmarks()
    cert_summaries = []
    for cert_json, meta in specs:
        out_path = CERT_DIR / f"{meta['name']}.json"
        out_path.write_text(json.dumps(cert_json, indent=2))
        t0 = time.perf_counter()
        proc = subprocess.run([str(CERTCHECK), str(out_path)], capture_output=True, text=True, check=True)
        elapsed_ms = 1000.0 * (time.perf_counter() - t0)
        stdout = proc.stdout.strip()
        assert stdout.startswith("VERIFIED "), f"Unexpected output: {stdout}"
        meta["lean_verify_ms"] = round(elapsed_ms, 2)
        meta["lean_output"] = stdout
        cert_summaries.append(meta)
        print(f"  [OK {elapsed_ms:5.1f} ms] {stdout}")

    print("\n=== 2. Independent RK4 Unilateral Cable Slackening Instanton Sweep ===")
    sweep_ratios = [1.0, 1.5, 2.0, 2.5, 3.0, 4.0, 5.0, 6.0]
    instanton_sweep = []
    for r in sweep_ratios:
        res = rk4_relax_instanton(r, d0=1.0, zeta=0.05)
        instanton_sweep.append(res)
        assert res["rel_err_E_pct"] < 0.05, f"Instanton mismatch at r={r}: {res}"
        print(
            f"  Δ/δ0={r:3.1f}: E_lean={res['E_lean_unilateral']:.5f}, E_rk4={res['E_rk4_instanton']:.5f} "
            f"(err={res['rel_err_E_pct']:.4f}%), Lin/Slack={res['ratio_lin_vs_unilateral']:.3f}x, "
            f"Lin/Rup={res['ratio_lin_vs_rupture']:.3f}x"
        )

    print("\n=== 3. Independent RK4 Snap-Back Shock Time Histories ===")
    sb_undamped = rk4_snapback_pair(3.5, 1.0, zeta=0.0, dt=0.001, T=12.0)
    sb_damped02 = rk4_snapback_pair(3.5, 1.0, zeta=0.02, dt=0.001, T=12.0)
    sb_damped05 = rk4_snapback_pair(3.5, 1.0, zeta=0.05, dt=0.001, T=12.0)
    assert abs(sb_undamped["v_imp_rk4"] - sb_undamped["v_imp_lean_bound"]) < 1e-4
    assert sb_damped02["v_imp_rk4"] <= sb_damped02["v_imp_lean_bound"]
    assert sb_damped05["v_imp_rk4"] <= sb_damped05["v_imp_lean_bound"]
    print(
        f"  Pair release Δ/δ0=3.5: v_imp_bound={sb_undamped['v_imp_lean_bound']:.5f}, "
        f"ζ=0 RK4={sb_undamped['v_imp_rk4']:.5f}, ζ=0.02 RK4={sb_damped02['v_imp_rk4']:.5f}, "
        f"ζ=0.05 RK4={sb_damped05['v_imp_rk4']:.5f}"
    )

    daf_curve = []
    for g_ratio in [0.0, 0.5, 1.0, 2.0, 3.0, 4.0, 6.0, 8.0]:
        daf0, bound = rk4_single_cable_snapback(1.0, 1.0, 1.0, g_ratio, zeta=0.0)
        daf2, _ = rk4_single_cable_snapback(1.0, 1.0, 1.0, g_ratio, zeta=0.02)
        daf5, _ = rk4_single_cable_snapback(1.0, 1.0, 1.0, g_ratio, zeta=0.05)
        assert abs(daf0 - bound) < 1e-4
        daf_curve.append({
            "g_over_dstat": g_ratio,
            "daf_lean_bound": bound,
            "daf_rk4_z0": daf0,
            "daf_rk4_z002": daf2,
            "daf_rk4_z005": daf5,
        })
        print(f"  Single cable g/δ_stat={g_ratio:3.1f}: DAF bound={bound:.4f}, RK4(0)={daf0:.4f}, RK4(2%)={daf2:.4f}")

    print("\n=== 4. Four Realistic Engineering Cable-Structure Benchmarks ===")
    eng_benchmarks = run_engineering_benchmarks()
    for b in eng_benchmarks:
        print(
            f"  {b['name']:26s}: Δ/δ0={b['delta_over_d0']:.1f}, Lin/Slack={b['ratio_lin_vs_unilateral']:.2f}x, "
            f"Lin/Rup={b['ratio_lin_vs_rupture']:.2f}x, DAF_bound={b['single_cable_daf_bound']:.2f}x, "
            f"DAF_rk4={b['single_cable_daf_damped_rk4']:.2f}x (T_peak={b['single_cable_T_peak_kN']:.1f} kN)"
        )

    results = {
        "certificates": cert_summaries,
        "instanton_sweep": instanton_sweep,
        "snapback_histories": {
            "zeta_0": sb_undamped,
            "zeta_002": sb_damped02,
            "zeta_005": sb_damped05,
        },
        "single_cable_daf_curve": daf_curve,
        "engineering_benchmarks": eng_benchmarks,
    }
    out_json = Path(__file__).resolve().parent / "verified_results.json"
    out_json.write_text(json.dumps(results, indent=2))
    print(f"\nWrote {out_json}")


if __name__ == "__main__":
    main()
