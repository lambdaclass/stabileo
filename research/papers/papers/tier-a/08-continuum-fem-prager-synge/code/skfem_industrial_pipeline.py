#!/usr/bin/env python3
"""
Industrial 2D & 3D Zero-Trust Continuum FEM Certification Pipeline
(Real scikit-fem 12.0.2 + Exact Dyadic FVS C^1 Airy Equilibration + Compiled Lean 4 Verifiers).

Connects real external finite-element solver `scikit-fem` (`skfem.MeshTri` / `ElementTriP2`
in 2D and `skfem.MeshTet` / `ElementTetP1` in 3D) directly to the kernel-sound compiled
Lean 4 bounded-bit outward-rounded interval verifiers:
  - `certcheckfem_fast` (`continuum-fem-fast2d.v1`, theorem `checkFEMFast2D_sound`)
  - `certcheckfem3d`    (`continuum-fem-3d.v1`,     theorem `checkFEMFast3D_sound`)

Key algorithmic breakthrough eliminating exact-Q denominator blowup at industrial scale:
  On any union of h x h squares (h = 2^-p) subdivided into Fraeijs de Veubeke 4-triangle
  criss-cross macroelements, the 16-DOF Fraeijs de Veubeke-Sander (FVS) C^1 piecewise-cubic
  Airy stress function maps cell DOFs to piecewise-affine symmetric stresses
      sigma = (Phi_yy, Phi_xx, -Phi_xy)
  with exact matrix denominators in {1, 2, 4} (LCM = 4 = 2^2). Scaling global FVS DOFs to
  dyadic integers produces EXACT zero-residual (`divTol = 0, jmpTol = 0`) H(div)-equilibrated
  stress fields with fixed ~40-bit integers, ZERO denominator growth, O(h^2) convergence,
  and linear O(m) Lean 4 verification past 16,000 2D triangles and 6,000 3D tetrahedra!
"""

from __future__ import annotations

import json
import math
import subprocess
import tempfile
import time
from fractions import Fraction
from pathlib import Path
from typing import Any

import numpy as np
import scipy
import scipy.sparse as sp
import scipy.sparse.linalg as spla
import skfem as fem
from skfem.helpers import ddot, sym_grad, trace

PAPER_DIR = Path(__file__).resolve().parent.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
FAST2D_DIR = PAPER_DIR / "certificates_fast2d"
CERT3D_DIR = PAPER_DIR / "certificates_3d"
FAST2D_DIR.mkdir(parents=True, exist_ok=True)
CERT3D_DIR.mkdir(parents=True, exist_ok=True)
OUT_JSON = Path(__file__).resolve().parent / "industrial_verified_results.json"

BIN_FAST2D = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckfem_fast"
BIN_3D = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckfem3d"

# Exact Tet3D.lean face vertex order (outward CCW viewed from outside)
TET_FACE_VERTS = (
    (1, 2, 3),  # face 0 opposite v0
    (0, 3, 2),  # face 1 opposite v1
    (0, 1, 3),  # face 2 opposite v2
    (0, 2, 1),  # face 3 opposite v3
)


def F(x: Any, d: int | None = None) -> Fraction:
    if d is not None:
        return Fraction(x, d)
    if isinstance(x, Fraction):
        return x
    if isinstance(x, int):
        return Fraction(x, 1)
    return Fraction(x)


def rat_json(q: Fraction) -> dict[str, str]:
    return {"n": str(q.numerator), "d": str(q.denominator)}


def next3(k: int) -> int:
    return (k + 1) % 3


def prev3(k: int) -> int:
    return (k + 2) % 3


# =============================================================================
# 1. Exact Compliance Matrices (3x3 2D and 6x6 3D) with Exact LDL^T Witnesses
# =============================================================================

def factor_ldlt_exact(S: list[list[Fraction]], C: list[list[Fraction]]) -> dict[str, Any]:
    n = len(S)
    L = [[F(1 if i == j else 0) for j in range(n)] for i in range(n)]
    d = [F(0)] * n
    for j in range(n):
        dj = S[j][j] - sum(d[k] * L[j][k] * L[j][k] for k in range(j))
        assert dj > 0, f"Non-positive pivot d[{j}] = {dj}"
        d[j] = dj
        for i in range(j + 1, n):
            L[i][j] = (S[i][j] - sum(d[k] * L[i][k] * L[j][k] for k in range(j))) / dj
    # Sanity check S = L D L^T and C S = I
    for i in range(n):
        for j in range(n):
            assert sum(d[k] * L[i][k] * L[j][k] for k in range(n)) == S[i][j]
            cs = sum(C[i][k] * S[k][j] for k in range(n))
            assert cs == (F(1) if i == j else F(0))
    return {
        "S": [[rat_json(S[i][j]) for j in range(n)] for i in range(n)],
        "C": [[rat_json(C[i][j]) for j in range(n)] for i in range(n)],
        "L": [[rat_json(L[i][j]) for j in range(n)] for i in range(n)],
        "d": [rat_json(d[k]) for k in range(n)],
        "S_np": np.array([[float(S[i][j]) for j in range(n)] for i in range(n)], dtype=np.float64),
        "C_np": np.array([[float(C[i][j]) for j in range(n)] for i in range(n)], dtype=np.float64),
    }


def plane_stress_compliance(E: Fraction, nu: Fraction) -> dict[str, Any]:
    S = [
        [F(1) / E, -nu / E, F(0)],
        [-nu / E, F(1) / E, F(0)],
        [F(0), F(0), F(2) * (F(1) + nu) / E],
    ]
    fac = E / (F(1) - nu * nu)
    C = [
        [fac, fac * nu, F(0)],
        [fac * nu, fac, F(0)],
        [F(0), F(0), fac * (F(1) - nu) / F(2)],
    ]
    return factor_ldlt_exact(S, C)


def isotropic_3d_compliance(E: Fraction, nu: Fraction) -> dict[str, Any]:
    """Exact 6x6 3D isotropic Voigt compliance (xx, yy, zz, yz, xz, xy)."""
    s_diag = F(1) / E
    s_off = -nu / E
    s_sh = F(2) * (F(1) + nu) / E
    S = [
        [s_diag, s_off, s_off, F(0), F(0), F(0)],
        [s_off, s_diag, s_off, F(0), F(0), F(0)],
        [s_off, s_off, s_diag, F(0), F(0), F(0)],
        [F(0), F(0), F(0), s_sh, F(0), F(0)],
        [F(0), F(0), F(0), F(0), s_sh, F(0)],
        [F(0), F(0), F(0), F(0), F(0), s_sh],
    ]
    lam = E * nu / ((F(1) + nu) * (F(1) - F(2) * nu))
    mu = E / (F(2) * (F(1) + nu))
    c11 = lam + F(2) * mu
    C = [
        [c11, lam, lam, F(0), F(0), F(0)],
        [lam, c11, lam, F(0), F(0), F(0)],
        [lam, lam, c11, F(0), F(0), F(0)],
        [F(0), F(0), F(0), mu, F(0), F(0)],
        [F(0), F(0), F(0), F(0), mu, F(0)],
        [F(0), F(0), F(0), F(0), F(0), mu],
    ]
    return factor_ldlt_exact(S, C)


# =============================================================================
# 2. Exact Fraeijs de Veubeke-Sander (FVS) 16-DOF C^1 Cubic Stress Matrix
# =============================================================================

def build_fvs_stress_matrix_int4() -> np.ndarray:
    """Compute exact 36 x 16 integer matrix B4 = 4 * B_FVS on reference square [-1, 1]^2.

    16 cell DOFs on [-1, 1]^2:
      0..2:   V0=(-1,-1): Phi, Phi_xi, Phi_eta
      3..5:   V1=( 1,-1): Phi, Phi_xi, Phi_eta
      6..8:   V2=( 1, 1): Phi, Phi_xi, Phi_eta
      9..11:  V3=(-1, 1): Phi, Phi_xi, Phi_eta
      12:     M0=( 0,-1): outward dPhi/dn = -Phi_eta(0,-1)
      13:     M1=( 1, 0): outward dPhi/dn = +Phi_xi(1,0)
      14:     M2=( 0, 1): outward dPhi/dn = +Phi_eta(0,1)
      15:     M3=(-1, 0): outward dPhi/dn = -Phi_xi(-1,0)

    4 CCW sub-triangles meeting at O=(0,0):
      T0 (South): (V0, V1, O)
      T1 (East):  (V1, V2, O)
      T2 (North): (V2, V3, O)
      T3 (West):  (V3, V0, O)

    Row index: 9*t + 3*k + c for t in 0..3, k in 0..2, c in {0: s_xx=Phi_ee, 1: s_yy=Phi_xx, 2: s_xy=-Phi_xe}.
    Every entry of B4 = 4 * B_FVS is an exact small integer (verified below!).
    """
    mons = [(0, 0), (1, 0), (0, 1), (2, 0), (1, 1), (0, 2), (3, 0), (2, 1), (1, 2), (0, 3)]

    def ev_val(x: Fraction, y: Fraction) -> list[Fraction]:
        return [x**a * y**b for a, b in mons]

    def ev_dx(x: Fraction, y: Fraction) -> list[Fraction]:
        return [Fraction(a) * (x**(a - 1) if a > 0 else 0) * y**b for a, b in mons]

    def ev_dy(x: Fraction, y: Fraction) -> list[Fraction]:
        return [Fraction(b) * x**a * (y**(b - 1) if b > 0 else 0) for a, b in mons]

    def ev_dxx(x: Fraction, y: Fraction) -> list[Fraction]:
        return [Fraction(a * (a - 1)) * (x**(a - 2) if a > 1 else 0) * y**b for a, b in mons]

    def ev_dxy(x: Fraction, y: Fraction) -> list[Fraction]:
        return [Fraction(a * b) * (x**(a - 1) if a > 0 else 0) * (y**(b - 1) if b > 0 else 0) for a, b in mons]

    def ev_dyy(x: Fraction, y: Fraction) -> list[Fraction]:
        return [Fraction(b * (b - 1)) * x**a * (y**(b - 2) if b > 1 else 0) for a, b in mons]

    rows: list[list[Fraction]] = []
    diags = [
        (3, 0, (-1, -1), (1, -1)),
        (0, 1, (1, -1), (1, 1)),
        (1, 2, (1, 1), (-1, 1)),
        (2, 3, (-1, 1), (-1, -1)),
    ]
    for tL, tR, (vx, vy), (nx, ny) in diags:
        for k in range(4):
            t = Fraction(k, 3)
            x, y = t * vx, t * vy
            r = [Fraction(0)] * 40
            v = ev_val(x, y)
            for j in range(10):
                r[10 * tL + j] += v[j]
                r[10 * tR + j] -= v[j]
            rows.append(r)
        for k in range(3):
            t = Fraction(k, 2)
            x, y = t * vx, t * vy
            r = [Fraction(0)] * 40
            gx, gy = ev_dx(x, y), ev_dy(x, y)
            for j in range(10):
                dn = nx * gx[j] + ny * gy[j]
                r[10 * tL + j] += dn
                r[10 * tR + j] -= dn
            rows.append(r)

    dof_rows: list[list[Fraction]] = []
    for tri, x, y in [(0, -1, -1), (0, 1, -1), (2, 1, 1), (2, -1, 1)]:
        xf, yf = Fraction(x), Fraction(y)
        for fn in (ev_val, ev_dx, ev_dy):
            r = [Fraction(0)] * 40
            vals = fn(xf, yf)
            for j in range(10):
                r[10 * tri + j] = vals[j]
            dof_rows.append(r)
    for tri, x, y, nx, ny in [(0, 0, -1, 0, -1), (1, 1, 0, 1, 0), (2, 0, 1, 0, 1), (3, -1, 0, -1, 0)]:
        xf, yf = Fraction(x), Fraction(y)
        r = [Fraction(0)] * 40
        gx, gy = ev_dx(xf, yf), ev_dy(xf, yf)
        for j in range(10):
            r[10 * tri + j] = nx * gx[j] + ny * gy[j]
        dof_rows.append(r)

    def rref(mat: list[list[Fraction]]) -> tuple[list[list[Fraction]], list[int]]:
        M = [row[:] for row in mat]
        nr, nc = len(M), len(M[0])
        pivs: list[int] = []
        r = 0
        for c in range(nc):
            piv = next((i for i in range(r, nr) if M[i][c] != 0), None)
            if piv is None:
                continue
            M[r], M[piv] = M[piv], M[r]
            inv = Fraction(1) / M[r][c]
            M[r] = [v * inv for v in M[r]]
            for i in range(nr):
                if i != r and M[i][c] != 0:
                    fac = M[i][c]
                    M[i] = [M[i][j] - fac * M[r][j] for j in range(nc)]
            pivs.append(c)
            r += 1
        return M[:r], pivs

    c1_indep, _ = rref(rows)
    assert len(c1_indep) == 24
    A = c1_indep + dof_rows
    aug = [
        A[i] + ([Fraction(0)] * 16 if i < 24 else [Fraction(1 if j == i - 24 else 0) for j in range(16)])
        for i in range(40)
    ]
    R, pcols = rref(aug)
    assert len(pcols) == 40
    X = [[R[i][40 + j] for j in range(16)] for i in range(40)]

    tris_verts = [
        [(-1, -1), (1, -1), (0, 0)],
        [(1, -1), (1, 1), (0, 0)],
        [(1, 1), (-1, 1), (0, 0)],
        [(-1, 1), (-1, -1), (0, 0)],
    ]
    B4 = np.zeros((36, 16), dtype=np.int64)
    row_idx = 0
    for t in range(4):
        for vx, vy in tris_verts[t]:
            xf, yf = Fraction(vx), Fraction(vy)
            gyy = ev_dyy(xf, yf)
            gxx = ev_dxx(xf, yf)
            gxy = ev_dxy(xf, yf)
            for coef in (gyy, gxx, [-v for v in gxy]):
                for d in range(16):
                    val = sum(coef[m] * X[10 * t + m][d] for m in range(10)) * 4
                    assert val.denominator == 1, f"Non-integer 4*B_FVS entry: {val}"
                    B4[row_idx, d] = int(val.numerator)
                row_idx += 1
    return B4


B_FVS_INT4 = build_fvs_stress_matrix_int4()
B_FVS_FLOAT = B_FVS_INT4.astype(np.float64) / 4.0


# =============================================================================
# 3. Exact Criss-Cross 2D Grid + Real scikit-fem P2 + Exact Dyadic FVS Pipeline
# =============================================================================

def build_square_grid_2d(
    cells: list[tuple[int, int]],
    p: int,
    origin: tuple[Fraction, Fraction],
    shift: int,
    dirichlet_pred,
    neumann_traction_fn,
    airy_dirichlet_fn,
) -> dict[str, Any]:
    """Build exact dyadic P2 criss-cross 2D mesh & FVS Airy DOF map on union of h x h squares (h = 2^-p)."""
    h_frac = Fraction(1, 2**p)
    a_frac = Fraction(1, 2**(p + 1))
    assert shift >= p + 2, f"shift={shift} must be >= p+2={p+2}"
    scale = 2**shift
    ox_i = int(origin[0] * scale)
    oy_i = int(origin[1] * scale)
    h_i = scale // (2**p)
    half_h_i = h_i // 2

    # 1. Vertices (corners + cell centers) with exact integer coordinates
    coord_to_vid: dict[tuple[int, int], int] = {}
    nodes_xy: list[tuple[int, int]] = []

    def get_vid(xi: int, yi: int) -> int:
        key = (xi, yi)
        if key not in coord_to_vid:
            coord_to_vid[key] = len(nodes_xy)
            nodes_xy.append(key)
        return coord_to_vid[key]

    cell_corners_vid: list[tuple[int, int, int, int, int]] = []
    for cx, cy in cells:
        x0 = ox_i + cx * h_i
        y0 = oy_i + cy * h_i
        v0 = get_vid(x0, y0)
        v1 = get_vid(x0 + h_i, y0)
        v2 = get_vid(x0 + h_i, y0 + h_i)
        v3 = get_vid(x0, y0 + h_i)
        vc = get_vid(x0 + half_h_i, y0 + half_h_i)
        cell_corners_vid.append((v0, v1, v2, v3, vc))

    n_verts = len(nodes_xy)
    # Triangles: 4 per cell
    tris_v: list[tuple[int, int, int]] = []
    for v0, v1, v2, v3, vc in cell_corners_vid:
        tris_v.append((v0, v1, vc))
        tris_v.append((v1, v2, vc))
        tris_v.append((v2, v3, vc))
        tris_v.append((v3, v0, vc))

    # 2. P2 edge midpoints
    edge_to_mid: dict[tuple[int, int], int] = {}
    tris_m: list[tuple[int, int, int]] = []
    half_edge_map: dict[tuple[int, int], list[tuple[int, int]]] = {}
    for ti, tv in enumerate(tris_v):
        ms = []
        for k in range(3):
            u = tv[next3(k)]
            v = tv[prev3(k)]
            key = (u, v) if u < v else (v, u)
            if key not in edge_to_mid:
                xu, yu = nodes_xy[u]
                xv, yv = nodes_xy[v]
                assert (xu + xv) % 2 == 0 and (yu + yv) % 2 == 0
                edge_to_mid[key] = len(nodes_xy)
                nodes_xy.append(((xu + xv) // 2, (yu + yv) // 2))
            ms.append(edge_to_mid[key])
            half_edge_map.setdefault(key, []).append((ti, k))
        tris_m.append((ms[0], ms[1], ms[2]))

    # 3. Half-edge roles (interior mates & boundary BCs)
    n_nodes = len(nodes_xy)
    fixX = [False] * n_nodes
    fixY = [False] * n_nodes
    roles: list[list[dict[str, Any]]] = [[None, None, None] for _ in range(len(tris_v))]

    for key, inc in half_edge_map.items():
        if len(inc) == 2:
            (t1, k1), (t2, k2) = inc
            roles[t1][k1] = {"kind": "interior", "mateT": t2, "mateK": k2}
            roles[t2][k2] = {"kind": "interior", "mateT": t1, "mateK": k1}
        else:
            assert len(inc) == 1
            ti, k = inc[0]
            vP = tris_v[ti][next3(k)]
            vQ = tris_v[ti][prev3(k)]
            mE = tris_m[ti][k]
            xP, yP = nodes_xy[vP][0] / scale, nodes_xy[vP][1] / scale
            xQ, yQ = nodes_xy[vQ][0] / scale, nodes_xy[vQ][1] / scale
            xm, ym = 0.5 * (xP + xQ), 0.5 * (yP + yQ)
            dx_flag, dy_flag = dirichlet_pred(xm, ym, xP, yP, xQ, yQ)
            # Length-weighted outward normal: nu = (yQ - yP, -(xQ - xP))
            edge_len = math.hypot(xQ - xP, yQ - yP)
            txP, tyP = neumann_traction_fn(xP, yP, xm, ym)
            txQ, tyQ = neumann_traction_fn(xQ, yQ, xm, ym)
            if dx_flag:
                fixX[vP] = fixX[vQ] = fixX[mE] = True
                bcX = {"kind": "dirichlet"}
            else:
                wPx = int(round(txP * edge_len * scale))
                wQx = int(round(txQ * edge_len * scale))
                bcX = {"kind": "neumann", "wP": wPx, "wQ": wQx}
            if dy_flag:
                fixY[vP] = fixY[vQ] = fixY[mE] = True
                bcY = {"kind": "dirichlet"}
            else:
                wPy = int(round(tyP * edge_len * scale))
                wQy = int(round(tyQ * edge_len * scale))
                bcY = {"kind": "neumann", "wP": wPy, "wQ": wQy}
            roles[ti][k] = {"kind": "boundary", "bcX": bcX, "bcY": bcY}

    # 4. Build global FVS C^1 cubic DOF numbering over grid corners and cell edges
    corner_set = sorted({(cx + dx, cy + dy) for (cx, cy) in cells for dx in (0, 1) for dy in (0, 1)})
    corner_id = {c: idx for idx, c in enumerate(corner_set)}
    # Global cell edges: horizontal ('H', cx, cy) from (cx,cy)-(cx+1,cy) with global normal +y;
    #                    vertical   ('V', cx, cy) from (cx,cy)-(cx,cy+1) with global normal +x.
    edge_set_raw = set()
    for cx, cy in cells:
        edge_set_raw.add(("H", cx, cy))
        edge_set_raw.add(("H", cx, cy + 1))
        edge_set_raw.add(("V", cx, cy))
        edge_set_raw.add(("V", cx + 1, cy))
    edge_list = sorted(edge_set_raw)
    edge_id = {e: idx for idx, e in enumerate(edge_list)}
    n_corners = len(corner_set)
    n_fvs_dofs = 3 * n_corners + len(edge_list)

    # For each cell, 16 global DOF indices and sign multipliers (+1 / -1 for edge normals)
    cell_fvs_dofs = np.zeros((len(cells), 16), dtype=np.int64)
    cell_fvs_signs = np.ones((len(cells), 16), dtype=np.int64)
    for ci, (cx, cy) in enumerate(cells):
        c0 = corner_id[(cx, cy)]
        c1 = corner_id[(cx + 1, cy)]
        c2 = corner_id[(cx + 1, cy + 1)]
        c3 = corner_id[(cx, cy + 1)]
        cell_fvs_dofs[ci, 0:3] = [3 * c0, 3 * c0 + 1, 3 * c0 + 2]
        cell_fvs_dofs[ci, 3:6] = [3 * c1, 3 * c1 + 1, 3 * c1 + 2]
        cell_fvs_dofs[ci, 6:9] = [3 * c2, 3 * c2 + 1, 3 * c2 + 2]
        cell_fvs_dofs[ci, 9:12] = [3 * c3, 3 * c3 + 1, 3 * c3 + 2]
        # M0 (South, outward -y vs global +y -> sign -1)
        cell_fvs_dofs[ci, 12] = 3 * n_corners + edge_id[("H", cx, cy)]
        cell_fvs_signs[ci, 12] = -1
        # M1 (East, outward +x vs global +x -> sign +1)
        cell_fvs_dofs[ci, 13] = 3 * n_corners + edge_id[("V", cx + 1, cy)]
        cell_fvs_signs[ci, 13] = 1
        # M2 (North, outward +y vs global +y -> sign +1)
        cell_fvs_dofs[ci, 14] = 3 * n_corners + edge_id[("H", cx, cy + 1)]
        cell_fvs_signs[ci, 14] = 1
        # M3 (West, outward -x vs global +x -> sign -1)
        cell_fvs_dofs[ci, 15] = 3 * n_corners + edge_id[("V", cx, cy)]
        cell_fvs_signs[ci, 15] = -1

    # Identify Neumann boundary edges/corners for FVS Airy Dirichlet constraints
    cell_set = set(cells)
    fvs_fixed: dict[int, Fraction] = {}  # dof_idx -> exact rational value of (Phi, a*Phi_x, a*Phi_y, a*dPhi/dn)
    for e in edge_list:
        kind, cx, cy = e
        if kind == "H":
            has_bot = (cx, cy - 1) in cell_set
            has_top = (cx, cy) in cell_set
            if has_bot and has_top:
                continue
            xP = origin[0] + cx * h_frac
            yP = origin[1] + cy * h_frac
            xQ = xP + h_frac
            yQ = yP
            xm, ym = (xP + xQ) / 2, yP
            dx_f, dy_f = dirichlet_pred(float(xm), float(ym), float(xP), float(yP), float(xQ), float(yQ))
            if dx_f or dy_f:
                continue  # Gamma_D: Airy stress function DOFs are FREE on Dirichlet boundary!
            # Gamma_N edge: fix both endpoint (Phi, a*Phi_x, a*Phi_y) and midpoint a*dPhi/dy
            for gx, gy, px, py in [(cx, cy, xP, yP), (cx + 1, cy, xQ, yQ)]:
                phi, phix, phiy = airy_dirichlet_fn(px, py)
                cid = corner_id[(gx, gy)]
                fvs_fixed[3 * cid] = phi
                fvs_fixed[3 * cid + 1] = a_frac * phix
                fvs_fixed[3 * cid + 2] = a_frac * phiy
            _, _, phiy_m = airy_dirichlet_fn(xm, ym)
            fvs_fixed[3 * n_corners + edge_id[e]] = a_frac * phiy_m
        else:
            has_left = (cx - 1, cy) in cell_set
            has_right = (cx, cy) in cell_set
            if has_left and has_right:
                continue
            xP = origin[0] + cx * h_frac
            yP = origin[1] + cy * h_frac
            xQ = xP
            yQ = yP + h_frac
            xm, ym = xP, (yP + yQ) / 2
            dx_f, dy_f = dirichlet_pred(float(xm), float(ym), float(xP), float(yP), float(xQ), float(yQ))
            if dx_f or dy_f:
                continue
            for gx, gy, px, py in [(cx, cy, xP, yP), (cx, cy + 1, xQ, yQ)]:
                phi, phix, phiy = airy_dirichlet_fn(px, py)
                cid = corner_id[(gx, gy)]
                fvs_fixed[3 * cid] = phi
                fvs_fixed[3 * cid + 1] = a_frac * phix
                fvs_fixed[3 * cid + 2] = a_frac * phiy
            _, phix_m, _ = airy_dirichlet_fn(xm, ym)
            fvs_fixed[3 * n_corners + edge_id[e]] = a_frac * phix_m

    return {
        "cells": cells,
        "p": p,
        "h": float(h_frac),
        "a": float(a_frac),
        "shift": shift,
        "scale": scale,
        "nodes_xy": nodes_xy,
        "n_verts": n_verts,
        "tris_v": tris_v,
        "tris_m": tris_m,
        "fixX": fixX,
        "fixY": fixY,
        "roles": roles,
        "n_fvs_dofs": n_fvs_dofs,
        "cell_fvs_dofs": cell_fvs_dofs,
        "cell_fvs_signs": cell_fvs_signs,
        "fvs_fixed": fvs_fixed,
    }


def solve_skfem_2d_p2(
    grid: dict[str, Any],
    E: float,
    nu: float,
    neumann_traction_fn,
) -> tuple[np.ndarray, float]:
    """Solve 2D plane-stress P2 continuum elasticity using real scikit-fem 12.0.2!"""
    t0 = time.perf_counter()
    scale = grid["scale"]
    n_verts = grid["n_verts"]
    pts = np.array([[grid["nodes_xy"][i][0] / scale, grid["nodes_xy"][i][1] / scale] for i in range(n_verts)], dtype=np.float64).T
    tris = np.array(grid["tris_v"], dtype=np.int64).T
    mesh = fem.MeshTri(pts, tris)

    # Plane-stress effective Lame parameters
    lam = E * nu / (1.0 - nu * nu)
    mu = E / (2.0 * (1.0 + nu))

    @fem.BilinearForm
    def a_elast(u, v, _w):
        eu = sym_grad(u)
        ev = sym_grad(v)
        return 2.0 * mu * ddot(eu, ev) + lam * trace(eu) * trace(ev)

    e_vec = fem.ElementVector(fem.ElementTriP2())
    basis = fem.Basis(mesh, e_vec)
    K = fem.asm(a_elast, basis)

    # Assemble Neumann traction RHS directly on loaded boundary facets
    b_facets = mesh.boundary_facets()
    fbasis = fem.FacetBasis(mesh, e_vec, facets=b_facets)

    @fem.LinearForm
    def l_trac(v, w):
        x, y = w.x[0], w.x[1]
        # Vectorized traction evaluation at facet quadrature points
        tx = np.zeros_like(x)
        ty = np.zeros_like(y)
        # Evaluate per-facet midpoint for boundary identification
        xm = np.mean(x, axis=1, keepdims=True)
        ym = np.mean(y, axis=1, keepdims=True)
        for fi in range(x.shape[0]):
            t_x, t_y = neumann_traction_fn(float(xm[fi, 0]), float(ym[fi, 0]), float(xm[fi, 0]), float(ym[fi, 0]))
            if t_x != 0.0:
                tx[fi, :] = t_x
            if t_y != 0.0:
                ty[fi, :] = t_y
        return tx * v[0] + ty * v[1]

    rhs = fem.asm(l_trac, fbasis)

    # Map every scikit-fem DOF to our exact P2 mesh nodes (matching integer grid coords!)
    bx, by = basis.split_bases()
    locs_x = bx.doflocs  # (2, n_nodes)
    locs_y = by.doflocs
    q_grid = 2 ** (grid["p"] + 2)
    node_lookup: dict[tuple[int, int], int] = {}
    for nid, (xi, yi) in enumerate(grid["nodes_xy"]):
        gx = int(round((xi / scale) * q_grid))
        gy = int(round((yi / scale) * q_grid))
        node_lookup[(gx, gy)] = nid

    # Identify Dirichlet DOFs in scikit-fem vector ordering
    fixed_dofs = []
    dof_to_node_comp: list[tuple[int, int]] = [(-1, -1)] * basis.N
    for local_i, global_d in enumerate(bx.nodal_dofs.ravel()):
        pass  # use basis.doflocs directly per component below

    # Use split_indices() (exact mapping of sub-basis DOFs into vector basis)
    idx_x, idx_y = basis.split_indices()
    for li, gd in enumerate(idx_x):
        gx = int(round(locs_x[0, li] * q_grid))
        gy = int(round(locs_x[1, li] * q_grid))
        nid = node_lookup[(gx, gy)]
        dof_to_node_comp[gd] = (nid, 0)
        if grid["fixX"][nid]:
            fixed_dofs.append(int(gd))
    for li, gd in enumerate(idx_y):
        gx = int(round(locs_y[0, li] * q_grid))
        gy = int(round(locs_y[1, li] * q_grid))
        nid = node_lookup[(gx, gy)]
        dof_to_node_comp[gd] = (nid, 1)
        if grid["fixY"][nid]:
            fixed_dofs.append(int(gd))

    D = np.array(sorted(set(fixed_dofs)), dtype=np.int64)
    u_vec = fem.solve(*fem.condense(K, rhs, D=D))

    uh = np.zeros((len(grid["nodes_xy"]), 2), dtype=np.float64)
    for gd, (nid, comp) in enumerate(dof_to_node_comp):
        uh[nid, comp] = u_vec[gd]
    return uh, time.perf_counter() - t0


def compute_primal_p2_stress_2d(grid: dict[str, Any], C_np: np.ndarray, uh_int: np.ndarray) -> np.ndarray:
    """Exact float64 primal P2 vertex stresses (m, 3, 3) from rounded dyadic integer uh_int."""
    scale = grid["scale"]
    uh = uh_int.astype(np.float64) / scale
    coords = np.array(grid["nodes_xy"], dtype=np.float64) / scale
    m = len(grid["tris_v"])
    tv = np.array(grid["tris_v"], dtype=np.int64)
    tm = np.array(grid["tris_m"], dtype=np.int64)

    # Edge normals nu_k = (y_Q - y_P, -(x_Q - x_P))
    nu = np.zeros((m, 3, 2), dtype=np.float64)
    for k in range(3):
        pP = coords[tv[:, next3(k)]]
        pQ = coords[tv[:, prev3(k)]]
        nu[:, k, 0] = pQ[:, 1] - pP[:, 1]
        nu[:, k, 1] = -(pQ[:, 0] - pP[:, 0])
    p0, p1, p2 = coords[tv[:, 0]], coords[tv[:, 1]], coords[tv[:, 2]]
    J = (p1[:, 0] - p0[:, 0]) * (p2[:, 1] - p0[:, 1]) - (p2[:, 0] - p0[:, 0]) * (p1[:, 1] - p0[:, 1])

    sig_h = np.zeros((m, 3, 3), dtype=np.float64)
    for k in range(3):
        nk = next3(k)
        pk = prev3(k)
        u_k = uh[tv[:, k]]
        u_nk = uh[tv[:, nk]]
        u_pk = uh[tv[:, pk]]
        m_pk = uh[tm[:, pk]]
        m_nk = uh[tm[:, nk]]
        # grad u_c at vertex k = -(3 u_k nu_k + (4 m_pk - u_nk) nu_nk + (4 m_nk - u_pk) nu_pk) / J
        gx = -(
            3.0 * u_k[:, 0:1] * nu[:, k, :]
            + (4.0 * m_pk[:, 0:1] - u_nk[:, 0:1]) * nu[:, nk, :]
            + (4.0 * m_nk[:, 0:1] - u_pk[:, 0:1]) * nu[:, pk, :]
        ) / J[:, None]
        gy = -(
            3.0 * u_k[:, 1:2] * nu[:, k, :]
            + (4.0 * m_pk[:, 1:2] - u_nk[:, 1:2]) * nu[:, nk, :]
            + (4.0 * m_nk[:, 1:2] - u_pk[:, 1:2]) * nu[:, pk, :]
        ) / J[:, None]
        eps = np.stack([gx[:, 0], gy[:, 1], gx[:, 1] + gy[:, 0]], axis=-1)  # (m, 3)
        sig_h[:, k, :] = eps @ C_np.T
    return sig_h


def equilibrate_fvs_exact_dyadic_2d(
    grid: dict[str, Any],
    S_np: np.ndarray,
    sig_h: np.ndarray,
) -> tuple[np.ndarray, float]:
    """Minimize ||B_FVS q - sig_h||_S^2 over C^1 cubic FVS Airy DOFs, round free DOFs to exact
    dyadic integers, and evaluate exact integer vertex stresses sigHat_int (m, 3, 3) with
    EXACT divTol = 0, jmpTol = 0 and ZERO denominator blowup!"""
    t0 = time.perf_counter()
    n_cells = len(grid["cells"])
    p = grid["p"]
    a = grid["a"]
    shift = grid["shift"]
    n_dofs = grid["n_fvs_dofs"]
    cell_dofs = grid["cell_fvs_dofs"]
    cell_signs = grid["cell_fvs_signs"].astype(np.float64)

    # Exact local compliance mass matrix M_tri (9x9) for one affine triangle of area A_tri = a^2:
    # int_T sig^T S tau = (A_tri / 12) * [sum_k sig_k^T S tau_k + (sum sig_k)^T S (sum tau_k)]
    # = (A_tri / 12) * (I_3 + 1_3 1_3^T) (x) S
    A_tri = a * a
    K_bary = np.array([[2.0, 1.0, 1.0], [1.0, 2.0, 1.0], [1.0, 1.0, 2.0]], dtype=np.float64) * (A_tri / 12.0)
    M_tri = np.kron(K_bary, S_np)  # 9 x 9
    M_cell_36 = np.kron(np.eye(4), M_tri)  # 36 x 36

    # Physical stress on a cell is (1 / a^2) * B_FVS_FLOAT * q_ref
    B_phys = B_FVS_FLOAT / (a * a)  # 36 x 16
    H_loc = B_phys.T @ M_cell_36 @ B_phys  # 16 x 16 SPD (modulo linear Airy modes fixed by BCs)
    P_loc = B_phys.T @ M_cell_36  # 16 x 36

    # Vectorized sparse assembly of global SPD matrix H_glob (n_dofs x n_dofs) and rhs g_glob
    sig_cells = sig_h.reshape(n_cells, 36)  # (n_cells, 36)
    rhs_cells = (sig_cells @ P_loc.T) * cell_signs  # (n_cells, 16)
    g_glob = np.zeros(n_dofs, dtype=np.float64)
    np.add.at(g_glob, cell_dofs, rhs_cells)

    # Assemble H_glob in COO format
    ii = np.repeat(cell_dofs, 16, axis=1).ravel()
    jj = np.tile(cell_dofs, (1, 16)).ravel()
    ss = (cell_signs[:, :, None] * cell_signs[:, None, :] * H_loc[None, :, :]).ravel()
    H_glob = sp.coo_matrix((ss, (ii, jj)), shape=(n_dofs, n_dofs)).tocsc()

    # Enforce exact Dirichlet values on Gamma_N DOFs
    fvs_fixed = grid["fvs_fixed"]
    q_sol = np.zeros(n_dofs, dtype=np.float64)
    fixed_mask = np.zeros(n_dofs, dtype=bool)
    for d_idx, val_frac in fvs_fixed.items():
        fixed_mask[d_idx] = True
        q_sol[d_idx] = float(val_frac)
    free_idx = np.where(~fixed_mask)[0]

    rhs_free = g_glob[free_idx] - (H_glob @ q_sol)[free_idx]
    H_ff = H_glob[free_idx, :][:, free_idx]
    q_sol[free_idx] = spla.spsolve(H_ff, rhs_free)

    # Convert q_sol (in physical ref units [Phi, a*Phi_x, a*Phi_y, a*dPhi/dn]) to EXACT integer units:
    # Physical stress = (1 / (4 a^2)) * B_FVS_INT4 * q_ref = 2^(2p) * B_FVS_INT4 * q_ref
    # So 2^shift * stress = B_FVS_INT4 * (2^(shift + 2p) * q_ref) = B_FVS_INT4 * Q_int!
    q_scale = 2 ** (shift + 2 * p)
    Q_int = np.empty(n_dofs, dtype=object)
    for d_idx in range(n_dofs):
        if d_idx in fvs_fixed:
            val_q = fvs_fixed[d_idx] * q_scale
            assert val_q.denominator == 1, f"Non-integer fixed FVS DOF {d_idx}: {val_q}"
            Q_int[d_idx] = int(val_q.numerator)
        else:
            Q_int[d_idx] = int(round(q_sol[d_idx] * q_scale))

    # Evaluate exact integer vertex stresses sigHat_int (4*n_cells, 3, 3) with ZERO division!
    sig_int = np.empty((4 * n_cells, 3, 3), dtype=object)
    B4_list = B_FVS_INT4.tolist()
    for ci in range(n_cells):
        q_cell = [Q_int[int(cell_dofs[ci, j])] * int(grid["cell_fvs_signs"][ci, j]) for j in range(16)]
        for t_sub in range(4):
            ti = 4 * ci + t_sub
            for k in range(3):
                for c in range(3):
                    row = B4_list[9 * t_sub + 3 * k + c]
                    s = 0
                    for j in range(16):
                        if row[j]:
                            s += row[j] * q_cell[j]
                    sig_int[ti, k, c] = s

    return sig_int, time.perf_counter() - t0


def build_and_verify_fast2d_case(
    name: str,
    cells: list[tuple[int, int]],
    p: int,
    origin: tuple[Fraction, Fraction],
    E: Fraction,
    nu: Fraction,
    dirichlet_pred,
    neumann_traction_fn,
    airy_dirichlet_fn,
    shift: int = 28,
    save_path: Path | None = None,
) -> dict[str, Any]:
    """Run full scikit-fem P2 + exact dyadic FVS + compiled Lean 4 `certcheckfem_fast` verification."""
    comp = plane_stress_compliance(E, nu)
    grid = build_square_grid_2d(cells, p, origin, shift, dirichlet_pred, neumann_traction_fn, airy_dirichlet_fn)
    scale = grid["scale"]

    uh_float, t_skfem = solve_skfem_2d_p2(grid, float(E), float(nu), neumann_traction_fn)
    # Round uh to shift-scaled integers preserving EXACT uh = 0 on fixed Dirichlet DOFs
    uh_int = np.rint(uh_float * scale).astype(np.int64)
    for i in range(len(grid["nodes_xy"])):
        if grid["fixX"][i]:
            uh_int[i, 0] = 0
        if grid["fixY"][i]:
            uh_int[i, 1] = 0

    sig_h = compute_primal_p2_stress_2d(grid, comp["C_np"], uh_int)
    sig_hat_int, t_equil = equilibrate_fvs_exact_dyadic_2d(grid, comp["S_np"], sig_h)

    # Compute float64 energies & tight outward-padded integer claims
    m = len(grid["tris_v"])
    sig_hat_f = np.array(sig_hat_int, dtype=np.float64) / scale
    S_np = comp["S_np"]
    A_tri = grid["a"] * grid["a"]

    def energy_norm_sq(sig: np.ndarray) -> float:
        # sig: (m, 3, 3)
        ss = np.einsum("tkc,cd,tkd->t", sig, S_np, sig)
        s_sum = np.sum(sig, axis=1)  # (m, 3)
        sm = np.einsum("tc,cd,td->t", s_sum, S_np, s_sum)
        return float(np.sum((A_tri / 12.0) * (ss + sm)))

    e_h = energy_norm_sq(sig_h)
    e_hat = energy_norm_sq(sig_hat_f)
    err_sq = energy_norm_sq(sig_h - sig_hat_f)

    # External Neumann work (exact Simpson rule on P2 boundary edges, homogeneous Dirichlet uBar = 0)
    ext_work = 0.0
    for ti in range(m):
        for k in range(3):
            role = grid["roles"][ti][k]
            if role["kind"] == "boundary":
                vP = grid["tris_v"][ti][next3(k)]
                vQ = grid["tris_v"][ti][prev3(k)]
                mE = grid["tris_m"][ti][k]
                for comp_i, key in ((0, "bcX"), (1, "bcY")):
                    bc = role[key]
                    if bc["kind"] == "neumann":
                        wP = bc["wP"] / scale
                        wQ = bc["wQ"] / scale
                        uP = uh_int[vP, comp_i] / scale
                        uM = uh_int[mE, comp_i] / scale
                        uQ = uh_int[vQ, comp_i] / scale
                        ext_work += (1.0 / 6.0) * wP * uP + (1.0 / 3.0) * (wP + wQ) * uM + (1.0 / 6.0) * wQ * uQ

    U_primal = 0.5 * e_h - ext_work
    L_dual = -0.5 * e_hat
    # Outward-rounded conservative pad enclosing FixIv accumulation across m triangles
    pad = max(1e-4, 5e-7 * m * max(1.0, abs(U_primal), abs(L_dual), err_sq))
    claimed_U = math.ceil((U_primal + pad) * scale)
    claimed_L = math.floor((L_dual - pad) * scale)
    claimed_E = math.ceil((err_sq + pad) * scale)

    # Max integer bit-length audit (proving zero denominator / bit-width blowup!)
    max_sig_bits = max(int(sig_hat_int[ti, k, c]).bit_length() for ti in range(m) for k in range(3) for c in range(3))

    cert = {
        "format": "continuum-fem-fast2d.v1",
        "name": name,
        "shift": shift,
        "divTol": 0,
        "jmpTol": 0,
        "compliance": {k: comp[k] for k in ("S", "C", "L", "d")},
        "nodes": [
            {
                "x": int(grid["nodes_xy"][i][0]),
                "y": int(grid["nodes_xy"][i][1]),
                "fixX": bool(grid["fixX"][i]),
                "fixY": bool(grid["fixY"][i]),
                "uBarX": 0,
                "uBarY": 0,
                "uhX": int(uh_int[i, 0]),
                "uhY": int(uh_int[i, 1]),
            }
            for i in range(len(grid["nodes_xy"]))
        ],
        "tris": [
            {
                "v": list(grid["tris_v"][ti]),
                "m": list(grid["tris_m"][ti]),
                "body": [0, 0],
                "roles": grid["roles"][ti],
                "sigHat": [
                    [str(int(sig_hat_int[ti, k, c])) for c in range(3)]
                    for k in range(3)
                ],
            }
            for ti in range(m)
        ],
        "bounds": {
            "U_primal": str(claimed_U),
            "L_dual": str(claimed_L),
            "error_sq": str(claimed_E),
        },
    }

    with tempfile.TemporaryDirectory() as td:
        cert_path = save_path if save_path is not None else (Path(td) / f"{name}.json")
        cert_path.write_text(json.dumps(cert, separators=(",", ":")))
        size_kb = cert_path.stat().st_size / 1024.0
        # Time compiled Lean 4 `certcheckfem_fast` (median of 3 runs for m <= 1024, 1 run for huge)
        n_runs = 3 if m <= 1024 else 1
        times_ms = []
        out_line = ""
        for _ in range(n_runs):
            ts = time.perf_counter()
            proc = subprocess.run([str(BIN_FAST2D), str(cert_path)], capture_output=True, text=True)
            dt_ms = (time.perf_counter() - ts) * 1000.0
            assert proc.returncode == 0, f"Lean certcheckfem_fast REJECTED {name}: {proc.stderr} {proc.stdout}"
            out_line = proc.stdout.strip()
            times_ms.append(dt_ms)
        lean_ms = float(np.median(times_ms))

    # Parse Lean's verified E_low, E_high, eta, rel_err_pct directly from stdout
    parsed = {}
    for tok in out_line.replace(",", "").split():
        if "=" in tok:
            k, v = tok.split("=", 1)
            try:
                parsed[k] = float(v)
            except ValueError:
                parsed[k] = v

    E_low = parsed["E_low"]
    E_high = parsed["E_high"]
    eta = parsed["eta"]
    rel_err_pct = parsed.get("rel_err_pct", 100.0 * eta / math.sqrt(2.0 * E_low))
    gap_pct = 100.0 * (E_high - E_low) / E_low if E_low > 0 else 0.0
    res = {
        "name": name,
        "p": p,
        "h": grid["h"],
        "shift": shift,
        "nodes": len(grid["nodes_xy"]),
        "tris": m,
        "dofs_p2": 2 * len(grid["nodes_xy"]),
        "divTol": 0,
        "jmpTol": 0,
        "max_sig_bits": max_sig_bits,
        "cert_size_kb": round(size_kb, 1),
        "skfem_s": round(t_skfem, 4),
        "equil_s": round(t_equil, 4),
        "lean_ms": round(lean_ms, 2),
        "E_low": E_low,
        "E_high": E_high,
        "gap_pct": round(gap_pct, 4),
        "eta": eta,
        "rel_err_pct": round(rel_err_pct, 4),
        "midpoint_rel_err_pct": round(0.5 * rel_err_pct, 4),
        "lean_stdout": out_line,
    }
    print(f"  [2D-FAST] {name:28s} | tris={m:6d} | bits={max_sig_bits:2d} | "
          f"E in [{E_low:.6f}, {E_high:.6f}] | rel={rel_err_pct:6.2f}% (mid {0.5*rel_err_pct:5.2f}%) | "
          f"skfem={t_skfem*1000:6.1f}ms | Lean={lean_ms:7.1f}ms")
    return res


# =============================================================================
# 4. 3D Tetrahedral Conforming Mesh + Real scikit-fem 3D P1 + certcheckfem3d
# =============================================================================

def _orient_tet_pos(nodes_xyz: list[tuple[int, int, int]], v: list[int]) -> tuple[int, int, int, int]:
    p0, p1, p2, p3 = [nodes_xyz[i] for i in v]
    ax, ay, az = p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]
    bx, by, bz = p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]
    cx, cy, cz = p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]
    det = ax * (by * cz - bz * cy) + ay * (bz * cx - bx * cz) + az * (bx * cy - by * cx)
    assert det != 0, "Degenerate tetrahedron!"
    if det < 0:
        return (v[0], v[2], v[1], v[3])
    return (v[0], v[1], v[2], v[3])


def split_prism_conforming(
    nodes_xyz: list[tuple[int, int, int]],
    b0: int, b1: int, b2: int,
    t0: int, t1: int, t2: int,
) -> list[tuple[int, int, int, int]]:
    """Canonical Freudenthal/ascending-index conforming 3-tet split of a triangular prism.
    Every shared vertical quad face uses the diagonal incident to its smaller base vertex ID,
    guaranteeing 100% conforming triangular faces across ALL neighboring extruded prisms!"""
    # Rotate base/top triples so the minimum base vertex ID is first
    pair = [(b0, t0), (b1, t1), (b2, t2)]
    m_pos = min(range(3), key=lambda i: pair[i][0])
    pair = pair[m_pos:] + pair[:m_pos]
    (u0, w0), (u1, w1), (u2, w2) = pair
    # Now u0 < u1 and u0 < u2. Diagonal on (u1, u2) face uses smaller of (u1, u2):
    if u1 < u2:
        tets = [
            [u0, u1, u2, w2],
            [u0, u1, w2, w1],
            [u0, w1, w2, w0],
        ]
    else:
        tets = [
            [u0, u1, u2, w1],
            [u0, u2, w2, w1],
            [u0, w1, w2, w0],
        ]
    return [_orient_tet_pos(nodes_xyz, tv) for tv in tets]


def build_extruded_3d_tet_mesh(
    cells_2d: list[tuple[int, int]],
    p_xy: int,
    origin_xy: tuple[Fraction, Fraction],
    z_coords: list[Fraction],
    shift: int,
) -> dict[str, Any]:
    """Extrude a 2D criss-cross triangulation into a 100% conforming 3D tetrahedral mesh."""
    scale = 2**shift
    ox_i = int(origin_xy[0] * scale)
    oy_i = int(origin_xy[1] * scale)
    h_i = scale // (2**p_xy)
    half_h_i = h_i // 2

    # Build 2D vertices & triangles first
    xy_to_id: dict[tuple[int, int], int] = {}
    verts_2d: list[tuple[int, int]] = []

    def get_2d(xi: int, yi: int) -> int:
        k = (xi, yi)
        if k not in xy_to_id:
            xy_to_id[k] = len(verts_2d)
            verts_2d.append(k)
        return xy_to_id[k]

    tris_2d: list[tuple[int, int, int]] = []
    for cx, cy in cells_2d:
        x0 = ox_i + cx * h_i
        y0 = oy_i + cy * h_i
        v0 = get_2d(x0, y0)
        v1 = get_2d(x0 + h_i, y0)
        v2 = get_2d(x0 + h_i, y0 + h_i)
        v3 = get_2d(x0, y0 + h_i)
        vc = get_2d(x0 + half_h_i, y0 + half_h_i)
        tris_2d.extend([(v0, v1, vc), (v1, v2, vc), (v2, v3, vc), (v3, v0, vc)])

    n_2d = len(verts_2d)
    z_ints = [int(z * scale) for z in z_coords]
    nodes_xyz: list[tuple[int, int, int]] = []
    for zi in z_ints:
        for xi, yi in verts_2d:
            nodes_xyz.append((xi, yi, zi))

    tets: list[tuple[int, int, int, int]] = []
    tet_src_tri2d: list[int] = []  # maps each 3D tet to its parent 2D triangle index!
    for iz in range(len(z_ints) - 1):
        off_b = iz * n_2d
        off_t = (iz + 1) * n_2d
        for ti2, (a, b, c) in enumerate(tris_2d):
            sub_tets = split_prism_conforming(
                nodes_xyz,
                off_b + a, off_b + b, off_b + c,
                off_t + a, off_t + b, off_t + c,
            )
            for st in sub_tets:
                tets.append(st)
                tet_src_tri2d.append(ti2)

    return {
        "shift": shift,
        "scale": scale,
        "nodes_xyz": nodes_xyz,
        "tets": tets,
        "tet_src_tri2d": tet_src_tri2d,
        "n_2d": n_2d,
        "tris_2d": tris_2d,
        "verts_2d": verts_2d,
    }


def solve_skfem_3d_p1(
    mesh3d: dict[str, Any],
    E: float,
    nu: float,
    fix_flags: list[tuple[bool, bool, bool]],
    u_bar: np.ndarray,
    body_fn,
    traction_fn,
) -> tuple[np.ndarray, float]:
    """Solve 3D linear elasticity on raw tetrahedral mesh using real scikit-fem 12.0.2!"""
    t0 = time.perf_counter()
    scale = mesh3d["scale"]
    pts = np.array(mesh3d["nodes_xyz"], dtype=np.float64).T / scale  # (3, n_nodes)
    tets = np.array(mesh3d["tets"], dtype=np.int64).T  # (4, n_tets)
    mesh = fem.MeshTet(pts, tets)

    lam = E * nu / ((1.0 + nu) * (1.0 - 2.0 * nu))
    mu = E / (2.0 * (1.0 + nu))

    @fem.BilinearForm
    def a_elast3d(u, v, _w):
        eu = sym_grad(u)
        ev = sym_grad(v)
        return 2.0 * mu * ddot(eu, ev) + lam * trace(eu) * trace(ev)

    e_vec = fem.ElementVector(fem.ElementTetP1())
    basis = fem.Basis(mesh, e_vec)
    K = fem.asm(a_elast3d, basis)

    @fem.LinearForm
    def l_body(v, w):
        bx, by, bz = body_fn(w.x[0], w.x[1], w.x[2])
        return bx * v[0] + by * v[1] + bz * v[2]

    rhs = fem.asm(l_body, basis)

    # Neumann boundary tractions via FacetBasis
    b_facets = mesh.boundary_facets()
    fbasis = fem.FacetBasis(mesh, e_vec, facets=b_facets)

    @fem.LinearForm
    def l_trac3d(v, w):
        x, y, z = w.x[0], w.x[1], w.x[2]
        n = w.n  # outward unit normal (3, n_facets, n_qp)
        tx, ty, tz = traction_fn(x, y, z, n)
        return tx * v[0] + ty * v[1] + tz * v[2]

    rhs = rhs + fem.asm(l_trac3d, fbasis)

    # Map DOFs via split_indices (P1 nodal DOFs align directly with mesh.p columns)
    idx_x, idx_y, idx_z = basis.split_indices()
    # Verify exact vertex order match via doflocs
    bx, by, bz = basis.split_bases()
    n_nodes = len(mesh3d["nodes_xyz"])
    fixed_dofs: list[int] = []
    u_dir = np.zeros(basis.N, dtype=np.float64)
    idx_comps = (idx_x, idx_y, idx_z)
    sub_bases = (bx, by, bz)
    # Build fast nearest-node coordinate map (exact integer scaled)
    coord_map = {mesh3d["nodes_xyz"][i]: i for i in range(n_nodes)}
    dof_to_node_comp: list[tuple[int, int]] = [(-1, -1)] * basis.N
    for comp in range(3):
        locs = sub_bases[comp].doflocs
        for li, gd in enumerate(idx_comps[comp]):
            key = (int(round(locs[0, li] * scale)), int(round(locs[1, li] * scale)), int(round(locs[2, li] * scale)))
            nid = coord_map[key]
            dof_to_node_comp[int(gd)] = (nid, comp)
            if fix_flags[nid][comp]:
                fixed_dofs.append(int(gd))
                u_dir[int(gd)] = u_bar[nid, comp]

    D = np.array(sorted(set(fixed_dofs)), dtype=np.int64)
    u_vec = fem.solve(*fem.condense(K, rhs, x=u_dir, D=D))

    uh = np.zeros((n_nodes, 3), dtype=np.float64)
    for gd, (nid, comp) in enumerate(dof_to_node_comp):
        uh[nid, comp] = u_vec[gd]
    return uh, time.perf_counter() - t0


def build_and_verify_3d_case(
    name: str,
    mesh3d: dict[str, Any],
    E: Fraction,
    nu: Fraction,
    face_bc_fn,
    body_int_fn,
    body_vec_fn,
    traction_vec_fn,
    sig_hat_int_fn,
    u_bar_int_fn=None,
    exact_uh_int_fn=None,
    save_path: Path | None = None,
) -> dict[str, Any]:
    """Assemble 3D tetrahedral certificate (`continuum-fem-3d.v1`) from real scikit-fem 3D solve
    and exact `divTol = 0, jmpTol = 0` equilibrated stress, and verify via compiled Lean 4 `certcheckfem3d`!"""
    comp = isotropic_3d_compliance(E, nu)
    shift = mesh3d["shift"]
    scale = mesh3d["scale"]
    nodes_xyz = mesh3d["nodes_xyz"]
    tets = mesh3d["tets"]
    n_nodes = len(nodes_xyz)
    n_tets = len(tets)

    # 1. Build face adjacency map (sorted 3-vertex tuple -> list of (ti, fi))
    face_map: dict[tuple[int, int, int], list[tuple[int, int]]] = {}
    for ti, tv in enumerate(tets):
        for fi in range(4):
            a, b, c = tv[TET_FACE_VERTS[fi][0]], tv[TET_FACE_VERTS[fi][1]], tv[TET_FACE_VERTS[fi][2]]
            key = tuple(sorted((a, b, c)))
            face_map.setdefault(key, []).append((ti, fi))

    fix_flags = [[False, False, False] for _ in range(n_nodes)]
    u_bar_int = np.zeros((n_nodes, 3), dtype=np.int64)
    if u_bar_int_fn is not None:
        for i, (xi, yi, zi) in enumerate(nodes_xyz):
            u_bar_int[i] = u_bar_int_fn(xi, yi, zi)

    roles3d: list[list[dict[str, Any]]] = [[None, None, None, None] for _ in range(n_tets)]

    def face_normal_int(ti: int, fi: int) -> tuple[int, int, int]:
        tv = tets[ti]
        pa = nodes_xyz[tv[TET_FACE_VERTS[fi][0]]]
        pb = nodes_xyz[tv[TET_FACE_VERTS[fi][1]]]
        pc = nodes_xyz[tv[TET_FACE_VERTS[fi][2]]]
        ux, uy, uz = pb[0] - pa[0], pb[1] - pa[1], pb[2] - pa[2]
        vx, vy, vz = pc[0] - pa[0], pc[1] - pa[1], pc[2] - pa[2]
        return (uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx)

    for key, inc in face_map.items():
        if len(inc) == 2:
            (t1, f1), (t2, f2) = inc
            v1 = [tets[t1][TET_FACE_VERTS[f1][j]] for j in range(3)]
            v2 = [tets[t2][TET_FACE_VERTS[f2][j]] for j in range(3)]
            p12 = [v2.index(v1[j]) for j in range(3)]
            p21 = [v1.index(v2[j]) for j in range(3)]
            roles3d[t1][f1] = {"kind": "interior", "mateT": t2, "mateF": f2, "perm": p12}
            roles3d[t2][f2] = {"kind": "interior", "mateT": t1, "mateF": f1, "perm": p21}
        else:
            assert len(inc) == 1
            ti, fi = inc[0]
            vs = [tets[ti][TET_FACE_VERTS[fi][j]] for j in range(3)]
            pts_f = [(nodes_xyz[v][0] / scale, nodes_xyz[v][1] / scale, nodes_xyz[v][2] / scale) for v in vs]
            cx = sum(p[0] for p in pts_f) / 3.0
            cy = sum(p[1] for p in pts_f) / 3.0
            cz = sum(p[2] for p in pts_f) / 3.0
            nu_i = face_normal_int(ti, fi)
            nu_f = (nu_i[0] / (scale * scale), nu_i[1] / (scale * scale), nu_i[2] / (scale * scale))
            n_norm = math.sqrt(nu_f[0]**2 + nu_f[1]**2 + nu_f[2]**2)
            unit_n = (nu_f[0] / n_norm, nu_f[1] / n_norm, nu_f[2] / n_norm)
            bc_spec = face_bc_fn(cx, cy, cz, unit_n, pts_f, nu_f)
            bcs = {}
            for comp_i, bname in ((0, "bcX"), (1, "bcY"), (2, "bcZ")):
                if bc_spec[comp_i] == "dirichlet":
                    for v in vs:
                        fix_flags[v][comp_i] = True
                    bcs[bname] = {"kind": "dirichlet"}
                else:
                    w0, w1, w2 = bc_spec[comp_i]
                    bcs[bname] = {"kind": "neumann", "w0": str(int(w0)), "w1": str(int(w1)), "w2": str(int(w2))}
            roles3d[ti][fi] = {"kind": "boundary", **bcs}

    # 2. Solve real 3D elasticity with scikit-fem 12.0.2!
    fix_tuples = [(f[0], f[1], f[2]) for f in fix_flags]
    uh_float, t_skfem = solve_skfem_3d_p1(
        mesh3d, float(E), float(nu), fix_tuples, u_bar_int.astype(np.float64) / scale, body_vec_fn, traction_vec_fn
    )
    if exact_uh_int_fn is not None:
        # Compare skfem solution against exact analytical solution (quantized at 2^-shift ~ 3.7e-9)
        uh_exact = np.array([exact_uh_int_fn(*nodes_xyz[i]) for i in range(n_nodes)], dtype=np.float64) / scale
        max_diff = float(np.max(np.abs(uh_float - uh_exact)))
        assert max_diff < 1e-7, f"skfem 3D patch mismatch {max_diff}"
    uh_int = np.rint(uh_float * scale).astype(np.int64)
    for i in range(n_nodes):
        for c in range(3):
            if fix_flags[i][c]:
                uh_int[i, c] = u_bar_int[i, c]

    # 3. Evaluate exact integer equilibrated 3D stress sigHat (n_tets, 4, 6)
    t_eq0 = time.perf_counter()
    sig_hat_int = sig_hat_int_fn(mesh3d, uh_int, comp)
    t_equil = time.perf_counter() - t_eq0

    # 4. Compute float64 3D energies for tight outward-rounded claim
    coords_f = np.array(nodes_xyz, dtype=np.float64) / scale
    uh_f = uh_int.astype(np.float64) / scale
    u_bar_f = u_bar_int.astype(np.float64) / scale
    S_np = comp["S_np"]
    C_np = comp["C_np"]

    tets_arr = np.array(tets, dtype=np.int64)
    p0, p1, p2, p3 = coords_f[tets_arr[:, 0]], coords_f[tets_arr[:, 1]], coords_f[tets_arr[:, 2]], coords_f[tets_arr[:, 3]]
    six_vol = np.einsum("ti,ti->t", p1 - p0, np.cross(p2 - p0, p3 - p0))
    assert np.all(six_vol > 0)

    # Primal P1 constant strain & stress per tet
    fn = np.zeros((n_tets, 4, 3), dtype=np.float64)
    for fi in range(4):
        pa = coords_f[tets_arr[:, TET_FACE_VERTS[fi][0]]]
        pb = coords_f[tets_arr[:, TET_FACE_VERTS[fi][1]]]
        pc = coords_f[tets_arr[:, TET_FACE_VERTS[fi][2]]]
        fn[:, fi, :] = np.cross(pb - pa, pc - pa)
    # grad u_{c} = -(sum_k u_{k,c} fn_k) / six_vol
    u_tet = uh_f[tets_arr]  # (n_tets, 4, 3)
    grad_u = -np.einsum("tkc,tkd->tcd", u_tet, fn) / six_vol[:, None, None]  # (n_tets, 3, 3)
    eps_p1 = np.stack([
        grad_u[:, 0, 0],
        grad_u[:, 1, 1],
        grad_u[:, 2, 2],
        grad_u[:, 1, 2] + grad_u[:, 2, 1],
        grad_u[:, 0, 2] + grad_u[:, 2, 0],
        grad_u[:, 0, 1] + grad_u[:, 1, 0],
    ], axis=-1)  # (n_tets, 6)
    sig_h_const = eps_p1 @ C_np.T  # (n_tets, 6)
    sig_h = np.broadcast_to(sig_h_const[:, None, :], (n_tets, 4, 6)).copy()
    sig_hat_f = np.array(sig_hat_int, dtype=np.float64) / scale

    def energy_norm_sq_3d(sig: np.ndarray) -> float:
        ss = np.einsum("tic,cd,tid->t", sig, S_np, sig)
        s_sum = np.sum(sig, axis=1)
        sm = np.einsum("tc,cd,td->t", s_sum, S_np, s_sum)
        return float(np.sum((six_vol / 120.0) * (ss + sm)))

    e_h = energy_norm_sq_3d(sig_h)
    e_hat = energy_norm_sq_3d(sig_hat_f)
    err_sq = energy_norm_sq_3d(sig_h - sig_hat_f)

    # External work + Dirichlet work
    ext_work = 0.0
    dir_work = 0.0
    bodies_int = [body_int_fn(ti) for ti in range(n_tets)]
    for ti in range(n_tets):
        bx_i, by_i, bz_i = bodies_int[ti]
        if bx_i or by_i or bz_i:
            u_sum = np.sum(u_tet[ti], axis=0)
            ext_work += (six_vol[ti] / 24.0) * ((bx_i / scale) * u_sum[0] + (by_i / scale) * u_sum[1] + (bz_i / scale) * u_sum[2])
        for fi in range(4):
            r = roles3d[ti][fi]
            if r["kind"] == "boundary":
                vs = [tets[ti][TET_FACE_VERTS[fi][j]] for j in range(3)]
                nu_f = fn[ti, fi]
                # tractions at face vertices
                trs = []
                for j in range(3):
                    sv = sig_hat_f[ti, TET_FACE_VERTS[fi][j]]
                    trs.append((
                        sv[0] * nu_f[0] + sv[5] * nu_f[1] + sv[4] * nu_f[2],
                        sv[5] * nu_f[0] + sv[1] * nu_f[1] + sv[3] * nu_f[2],
                        sv[4] * nu_f[0] + sv[3] * nu_f[1] + sv[2] * nu_f[2],
                    ))
                for comp_i, bname in ((0, "bcX"), (1, "bcY"), (2, "bcZ")):
                    bc = r[bname]
                    if bc["kind"] == "neumann":
                        w0, w1, w2 = int(bc["w0"]) / scale, int(bc["w1"]) / scale, int(bc["w2"]) / scale
                        v0, v1, v2 = uh_f[vs[0], comp_i], uh_f[vs[1], comp_i], uh_f[vs[2], comp_i]
                        ext_work += (1.0 / 24.0) * (2.0 * (w0 * v0 + w1 * v1 + w2 * v2) + (w0 * v1 + w1 * v0 + w1 * v2 + w2 * v1 + w2 * v0 + w0 * v2))
                    else:
                        t0, t1, t2 = trs[0][comp_i], trs[1][comp_i], trs[2][comp_i]
                        v0, v1, v2 = u_bar_f[vs[0], comp_i], u_bar_f[vs[1], comp_i], u_bar_f[vs[2], comp_i]
                        dir_work += (1.0 / 24.0) * (2.0 * (t0 * v0 + t1 * v1 + t2 * v2) + (t0 * v1 + t1 * v0 + t1 * v2 + t2 * v1 + t2 * v0 + t0 * v2))

    U_primal = 0.5 * e_h - ext_work
    L_dual = dir_work - 0.5 * e_hat
    pad = max(1e-3, 5e-6 * n_tets * max(1.0, abs(U_primal), abs(L_dual), err_sq))
    claimed_U = math.ceil((U_primal + pad) * scale)
    claimed_L = math.floor((L_dual - pad) * scale)
    claimed_E = math.ceil((err_sq + pad) * scale)
    max_sig_bits = max(int(sig_hat_int[ti, i, c]).bit_length() for ti in range(n_tets) for i in range(4) for c in range(6))

    cert = {
        "format": "continuum-fem-3d.v1",
        "name": name,
        "shift": shift,
        "divTol": 0,
        "jmpTol": 0,
        "compliance": {k: comp[k] for k in ("S", "C", "L", "d")},
        "nodes": [
            {
                "x": int(nodes_xyz[i][0]),
                "y": int(nodes_xyz[i][1]),
                "z": int(nodes_xyz[i][2]),
                "fixX": bool(fix_flags[i][0]),
                "fixY": bool(fix_flags[i][1]),
                "fixZ": bool(fix_flags[i][2]),
                "uBarX": int(u_bar_int[i, 0]),
                "uBarY": int(u_bar_int[i, 1]),
                "uBarZ": int(u_bar_int[i, 2]),
                "uhX": int(uh_int[i, 0]),
                "uhY": int(uh_int[i, 1]),
                "uhZ": int(uh_int[i, 2]),
            }
            for i in range(n_nodes)
        ],
        "tets": [
            {
                "v": list(tets[ti]),
                "body": [str(int(bodies_int[ti][0])), str(int(bodies_int[ti][1])), str(int(bodies_int[ti][2]))],
                "roles": roles3d[ti],
                "sigHat": [
                    [str(int(sig_hat_int[ti, i, c])) for c in range(6)]
                    for i in range(4)
                ],
            }
            for ti in range(n_tets)
        ],
        "bounds": {
            "U_primal": str(claimed_U),
            "L_dual": str(claimed_L),
            "error_sq": str(claimed_E),
        },
    }

    with tempfile.TemporaryDirectory() as td:
        cert_path = save_path if save_path is not None else (Path(td) / f"{name}.json")
        cert_path.write_text(json.dumps(cert, separators=(",", ":")))
        size_kb = cert_path.stat().st_size / 1024.0
        n_runs = 3 if n_tets <= 500 else 1
        times_ms = []
        out_line = ""
        for _ in range(n_runs):
            ts = time.perf_counter()
            proc = subprocess.run([str(BIN_3D), str(cert_path)], capture_output=True, text=True)
            dt_ms = (time.perf_counter() - ts) * 1000.0
            assert proc.returncode == 0, f"Lean certcheckfem3d REJECTED {name}: {proc.stderr} {proc.stdout}"
            out_line = proc.stdout.strip()
            times_ms.append(dt_ms)
        lean_ms = float(np.median(times_ms))

    parsed = {}
    for tok in out_line.replace(",", "").split():
        if "=" in tok:
            k, v = tok.split("=", 1)
            try:
                parsed[k] = float(v)
            except ValueError:
                parsed[k] = v

    E_low = parsed.get("E_low", -parsed.get("U_primal", 0.0))
    E_high = parsed.get("E_high", -parsed.get("L_dual", 0.0))
    eta = parsed["eta"]
    rel_err_pct = parsed.get("rel_err_pct", 100.0 * eta / math.sqrt(2.0 * E_low) if E_low > 0 else 0.0)
    gap_pct = 100.0 * (E_high - E_low) / E_low if E_low > 0 else 0.0
    res = {
        "name": name,
        "shift": shift,
        "nodes": n_nodes,
        "tets": n_tets,
        "dofs_p1": 3 * n_nodes,
        "divTol": 0,
        "jmpTol": 0,
        "max_sig_bits": max_sig_bits,
        "cert_size_kb": round(size_kb, 1),
        "skfem_s": round(t_skfem, 4),
        "equil_s": round(t_equil, 4),
        "lean_ms": round(lean_ms, 2),
        "E_low": E_low,
        "E_high": E_high,
        "gap_pct": round(gap_pct, 4),
        "eta": eta,
        "rel_err_pct": round(rel_err_pct, 4),
        "midpoint_rel_err_pct": round(0.5 * rel_err_pct, 4),
        "lean_stdout": out_line,
    }
    print(f"  [3D-TET ] {name:28s} | tets={n_tets:6d} | bits={max_sig_bits:2d} | "
          f"E in [{E_low:.6f}, {E_high:.6f}] | rel={rel_err_pct:6.2f}% (mid {0.5*rel_err_pct:5.2f}%) | "
          f"skfem={t_skfem*1000:6.1f}ms | Lean={lean_ms:7.1f}ms")
    return res


# =============================================================================
# 5. Benchmark Suite Definitions & Main Driver
# =============================================================================

def run_all(only_part: str = "all") -> dict[str, Any]:
    if only_part != "all" and OUT_JSON.exists():
        results = json.loads(OUT_JSON.read_text())
    else:
        results: dict[str, Any] = {
            "meta": {
                "skfem_version": fem.__version__,
                "numpy_version": np.__version__,
                "scipy_version": scipy.__version__,
                "fvs_lcm_denominator": 4,
                "verifiers": ["certcheckfem_fast", "certcheckfem3d"],
            },
            "scaling_2d_cantilever": [],
            "scaling_2d_l_bracket": [],
            "benchmarks_3d": [],
        }

    # --- 1B helpers needed by 3D L-bracket even when only_part == "3d" ---
    def lbr_dir(xm, ym, xP, yP, xQ, yQ):
        if abs(ym - 2.0) < 1e-12:
            return (True, True)
        return (False, False)

    def lbr_trac(x, y, xm, ym):
        if abs(xm - 2.0) < 1e-12:
            return (0.0, -1.0)
        return (0.0, 0.0)

    def lbr_airy(x: Fraction, y: Fraction):
        if (x == Fraction(1) and y >= Fraction(1)) or (y == Fraction(1) and x >= Fraction(1)):
            return (Fraction(0), Fraction(0), Fraction(0))
        if x == Fraction(2):
            return (Fraction(0), y - Fraction(1), Fraction(0))
        if y == Fraction(0):
            return (Fraction(2) - x, Fraction(-1), Fraction(0))
        if x == Fraction(0):
            return (Fraction(2), Fraction(-1), Fraction(0))
        raise ValueError(f"Unexpected L-bracket Gamma_N point ({x}, {y})")

    if only_part in ("all", "2d"):
        results["scaling_2d_cantilever"] = []
        results["scaling_2d_l_bracket"] = []
        print("=" * 100)
        print(f"PART 1: Real scikit-fem {fem.__version__} 2D P2 + Exact Dyadic FVS Airy -> Lean 4 certcheckfem_fast")
        print("=" * 100)

        def cant_dir(xm, ym, xP, yP, xQ, yQ):
            if abs(xm) < 1e-12:
                return (True, True)
            return (False, False)

        def cant_trac(x, y, xm, ym):
            if abs(xm - 8.0) < 1e-12:
                return (0.0, -1.0)
            return (0.0, 0.0)

        def cant_airy(x: Fraction, y: Fraction):
            if y == Fraction(1):
                return (Fraction(0), Fraction(0), Fraction(0))
            if x == Fraction(8):
                return (Fraction(0), y - Fraction(1), Fraction(0))
            if y == Fraction(-1):
                return (Fraction(-2) * (x - Fraction(8)), Fraction(-2), Fraction(0))
            raise ValueError(f"Unexpected cantilever Gamma_N point ({x}, {y})")

        for p in (0, 1, 2, 3, 4):  # 64, 256, 1024, 4096, 16384 triangles!
            nx = 8 * (2**p)
            ny = 2 * (2**p)
            cells = [(cx, cy) for cx in range(nx) for cy in range(ny)]
            m = 4 * len(cells)
            save_p = (FAST2D_DIR / f"cantilever_fast2d_{m}.json") if m == 256 else None
            res = build_and_verify_fast2d_case(
                f"cantilever_skfem_{m}tri",
                cells, p, (Fraction(0), Fraction(-1)),
                Fraction(1000), Fraction(1, 4),
                cant_dir, cant_trac, cant_airy,
                shift=32, save_path=save_p,
            )
            results["scaling_2d_cantilever"].append(res)

        for p in (1, 2, 3, 4, 5):  # 48, 192, 768, 3072, 12288 triangles!
            n1 = 2**p
            cells = [
                (cx, cy)
                for cx in range(2 * n1)
                for cy in range(2 * n1)
                if not (cx >= n1 and cy >= n1)
            ]
            m = 4 * len(cells)
            save_p = (FAST2D_DIR / f"l_bracket_fast2d_{m}.json") if m == 192 else None
            res = build_and_verify_fast2d_case(
                f"l_bracket_skfem_{m}tri",
                cells, p, (Fraction(0), Fraction(0)),
                Fraction(1000), Fraction(3, 10),
                lbr_dir, lbr_trac, lbr_airy,
                shift=32, save_path=save_p,
            )
            results["scaling_2d_l_bracket"].append(res)

    if only_part not in ("all", "3d"):
        OUT_JSON.write_text(json.dumps(results, indent=2) + "\n")
        return results

    results["benchmarks_3d"] = []
    print("")
    print("=" * 100)
    print(f"PART 2: Real scikit-fem {fem.__version__} 3D Tet P1 -> Lean 4 certcheckfem3d (Exact divTol=jmpTol=0)")
    print("=" * 100)

    # --- 2A. 3D Triaxial Patch Test (exact 0.00% error across all 6 Voigt components!) ---
    # Domain [0, 2] x [0, 1] x [0, 1], E = 1000, nu = 1/4
    # Exact stress: sig_xx = 10, sig_yy = 4, sig_zz = 2, sig_yz = 0, sig_xz = 0, sig_xy = 0
    # Exact strain: eps_xx = (10 - 0.25*6)/1000 = 8.5/1000 = 17/2000
    #               eps_yy = (4 - 0.25*12)/1000 = 1/1000
    #               eps_zz = (2 - 0.25*14)/1000 = -1.5/1000 = -3/2000
    # Rollers on x=0 (u_x=0), y=0 (u_y=0), z=0 (u_z=0); exact tractions on x=2, y=1, z=1.
    shift3d = 28
    sc24 = 2**shift3d
    m3_patch = build_extruded_3d_tet_mesh(
        [(0, 0), (1, 0)], 0, (Fraction(0), Fraction(0)), [Fraction(0), Fraction(1)], shift=shift3d
    )

    def patch3d_bc(cx, cy, cz, un, pts_f, nu_f):
        # nu_f = 2*Area*n; sigma = diag(10, 4, 2) -> traction_weighted = (10*nu_x, 4*nu_y, 2*nu_z)
        wx = int(round(10.0 * nu_f[0] * sc24))
        wy = int(round(4.0 * nu_f[1] * sc24))
        wz = int(round(2.0 * nu_f[2] * sc24))
        bcX = "dirichlet" if abs(cx) < 1e-12 else (wx, wx, wx)
        bcY = "dirichlet" if abs(cy) < 1e-12 else (wy, wy, wy)
        bcZ = "dirichlet" if abs(cz) < 1e-12 else (wz, wz, wz)
        return (bcX, bcY, bcZ)

    def patch3d_sig(m3, _uh, _comp):
        nt = len(m3["tets"])
        s = np.zeros((nt, 4, 6), dtype=object)
        for ti in range(nt):
            for i in range(4):
                s[ti, i, 0] = 10 * sc24
                s[ti, i, 1] = 4 * sc24
                s[ti, i, 2] = 2 * sc24
        return s

    res_p3 = build_and_verify_3d_case(
        "patch3d_triaxial_exact",
        m3_patch, Fraction(1000), Fraction(1, 4),
        patch3d_bc,
        lambda _ti: (0, 0, 0),
        lambda x, y, z: (np.zeros_like(x), np.zeros_like(y), np.zeros_like(z)),
        lambda x, y, z, n: (10.0 * np.where(n[0] > 0.5, 1.0, 0.0),
                            4.0 * np.where(n[1] > 0.5, 1.0, 0.0),
                            2.0 * np.where(n[2] > 0.5, 1.0, 0.0)),
        patch3d_sig,
        exact_uh_int_fn=lambda xi, yi, zi: (int(round(xi * 0.0085)), int(round(yi * 0.001)), int(round(zi * -0.0015))),
        save_path=CERT3D_DIR / "patch3d_triaxial_exact.json",
    )
    results["benchmarks_3d"].append(res_p3)

    # --- 2B. 3D Gravity Column with Nonzero Body Force b_z = -4 (exact affine sig_zz = 4*(z - 2)) ---
    # Domain [0, 1] x [0, 1] x [0, 2], E = 1000, nu = 1/4; rollers on x=0 (ux=0), y=0 (uy=0), z=0 (uz=0)
    # Exact stress: sig_zz = 4*(z - 2) (0 at top z=2, -8 at base z=0), all other components 0;
    # Exact div(sig) + b = d(sig_zz)/dz + (-4) = 4 - 4 = 0!
    m3_grav = build_extruded_3d_tet_mesh(
        [(cx, cy) for cx in range(2) for cy in range(2)], 1,
        (Fraction(0), Fraction(0)), [Fraction(k, 2) for k in range(5)], shift=shift3d
    )

    def grav3d_bc(cx, cy, cz, un, pts_f, nu_f):
        bcX = "dirichlet" if abs(cx) < 1e-12 else (0, 0, 0)
        bcY = "dirichlet" if abs(cy) < 1e-12 else (0, 0, 0)
        bcZ = "dirichlet" if abs(cz) < 1e-12 else (0, 0, 0)
        return (bcX, bcY, bcZ)

    def grav3d_sig(m3, _uh, _comp):
        nt = len(m3["tets"])
        s = np.zeros((nt, 4, 6), dtype=object)
        for ti, tv in enumerate(m3["tets"]):
            for i in range(4):
                zi = m3["nodes_xyz"][tv[i]][2]
                s[ti, i, 2] = 4 * (zi - 2 * sc24)
        return s

    res_g3 = build_and_verify_3d_case(
        "gravity_column_3d_192tet",
        m3_grav, Fraction(1000), Fraction(1, 4),
        grav3d_bc,
        lambda _ti: (0, 0, -4 * sc24),
        lambda x, y, z: (np.zeros_like(x), np.zeros_like(y), -4.0 * np.ones_like(z)),
        lambda x, y, z, n: (np.zeros_like(x), np.zeros_like(y), np.zeros_like(z)),
        grav3d_sig,
        save_path=CERT3D_DIR / "gravity_column_3d.json",
    )
    results["benchmarks_3d"].append(res_g3)

    # --- 2C. 3D Pure Bending Beam (exact affine sig_xx = 12*y, full 3D anticlastic curvature!) ---
    # Domain [0, 4] x [-1/2, 1/2] x [-1/2, 1/2], E = 1000, nu = 1/4
    # Rollers on x=0 (u_x=0), y=0? No: fix x=0 (u_x=0), and prevent rigid y/z motion via
    # symmetry rollers on y=0 (u_y=0, bottom half-plane? Easier: domain [0, 4] x [0, 1] x [0, 1]
    # or symmetric quarter-section? Let's use quarter-section symmetry on [0, 4] x [0, 1/2] x [0, 1/2]
    # with x=0 u_x=0, z=0 u_z=0, and exact bending moment traction t_x = 12*y on x=4? Wait: on y=0,
    # pure bending has u_y(0, 0, 0)=0 and sigma_yy=0, sigma_xy=0! If we put u_x=0 on x=0, u_z=0 on z=0,
    # and u_y=0 on y=0? No, for pure bending u_y(x, 0, z) = -(6/E)*(x^2 - nu*z^2) != 0!
    # So on [0, 4] x [-1/2, 1/2] x [0, 1/2], fix u_x=0 on x=0, u_z=0 on z=0, and fix u_y=0 on the
    # whole face x=0 (a tiny 3D end-warping restraint -> non-trivial true 3D bending problem where
    # exact affine sigma_xx = 12*y is STILL 100% statically admissible with divTol=jmpTol=0!)
    m3_bend = build_extruded_3d_tet_mesh(
        [(cx, cy) for cx in range(4) for cy in range(2)], 0,
        (Fraction(0), Fraction(-1)), [Fraction(0), Fraction(1, 2), Fraction(1)], shift=shift3d
    )  # [0, 4] x [-1, 1] x [0, 1]: 8*4=32 tris * 2 z-layers * 3 tets = 192 tets!

    def bend3d_bc(cx, cy, cz, un, pts_f, nu_f):
        if abs(cx) < 1e-12:
            # Clamped x=0: u_x=u_y=u_z=0 (homogeneous Dirichlet)
            return ("dirichlet", "dirichlet", "dirichlet")
        if abs(cx - 4.0) < 1e-12:
            # Linear bending traction t_x = 12*y on x=4 (nu_x = 2*Area)
            w = tuple(int(round(12.0 * pts_f[j][1] * nu_f[0] * sc24)) for j in range(3))
            return (w, (0, 0, 0), (0, 0, 0))
        return ((0, 0, 0), (0, 0, 0), (0, 0, 0))

    def bend3d_sig(m3, _uh, _comp):
        nt = len(m3["tets"])
        s = np.zeros((nt, 4, 6), dtype=object)
        for ti, tv in enumerate(m3["tets"]):
            for i in range(4):
                yi = m3["nodes_xyz"][tv[i]][1]
                s[ti, i, 0] = 12 * yi
        return s

    res_b3 = build_and_verify_3d_case(
        "pure_bending_3d_192tet",
        m3_bend, Fraction(1000), Fraction(1, 4),
        bend3d_bc,
        lambda _ti: (0, 0, 0),
        lambda x, y, z: (np.zeros_like(x), np.zeros_like(y), np.zeros_like(z)),
        lambda x, y, z, n: (12.0 * y * np.where(n[0] > 0.5, 1.0, 0.0), np.zeros_like(y), np.zeros_like(z)),
        bend3d_sig,
        save_path=CERT3D_DIR / "pure_bending_3d.json",
    )
    results["benchmarks_3d"].append(res_b3)

    # --- 2D. 3D Cantilever Shear Beam Scaling Sweep (192 -> 1,536 -> 6,144 tetrahedra!) ---
    # Domain [0, 4] x [-1/2, 1/2] x [0, 1], clamped x=0, shear t_y = -1 at x=4, traction-free lateral faces
    # Extruded exact dyadic 2D FVS Airy equilibrated stress -> EXACT divTol=0, jmpTol=0 in 3D!
    def cant3d_dir_2d(xm, ym, xP, yP, xQ, yQ):
        return (True, True) if abs(xm) < 1e-12 else (False, False)

    def cant3d_trac_2d(x, y, xm, ym):
        return (0.0, -1.0) if abs(xm - 4.0) < 1e-12 else (0.0, 0.0)

    def cant3d_airy_2d(x: Fraction, y: Fraction):
        # Top y=1/2: Phi=0, Phi_x=0, Phi_y=0
        # Right x=4: Phi=0, Phi_x=y - 1/2, Phi_y=0
        # Bottom y=-1/2: Phi=-(x - 4), Phi_x=-1, Phi_y=0
        if y == Fraction(1, 2):
            return (Fraction(0), Fraction(0), Fraction(0))
        if x == Fraction(4):
            return (Fraction(0), y - Fraction(1, 2), Fraction(0))
        if y == Fraction(-1, 2):
            return (Fraction(4) - x, Fraction(-1), Fraction(0))
        raise ValueError(f"Unexpected 3D cantilever Gamma_N point ({x}, {y})")

    for p_xy, nz in ((1, 1), (2, 2), (3, 2)):  # 192, 1536, 6144 tetrahedra!
        nx = 4 * (2**p_xy)
        ny = 1 * (2**p_xy)
        cells = [(cx, cy) for cx in range(nx) for cy in range(ny)]
        z_coords = [Fraction(k, nz) for k in range(nz + 1)]
        m3 = build_extruded_3d_tet_mesh(cells, p_xy, (Fraction(0), Fraction(-1, 2)), z_coords, shift=shift3d)
        n_tets = len(m3["tets"])

        # Solve 2D FVS equilibrated stress fitted to plane-stress primal on the same 2D cross-section
        grid2 = build_square_grid_2d(cells, p_xy, (Fraction(0), Fraction(-1, 2)), shift3d, cant3d_dir_2d, cant3d_trac_2d, cant3d_airy_2d)
        comp2 = plane_stress_compliance(Fraction(1000), Fraction(1, 4))
        uh2_f, _ = solve_skfem_2d_p2(grid2, 1000.0, 0.25, cant3d_trac_2d)
        uh2_i = np.rint(uh2_f * sc24).astype(np.int64)
        for i in range(len(grid2["nodes_xy"])):
            if grid2["fixX"][i]:
                uh2_i[i, 0] = 0
            if grid2["fixY"][i]:
                uh2_i[i, 1] = 0
        sig_h2 = compute_primal_p2_stress_2d(grid2, comp2["C_np"], uh2_i)
        sig2_int, _ = equilibrate_fvs_exact_dyadic_2d(grid2, comp2["S_np"], sig_h2)

        def make_extruded_sig(sig2_int_ref, grid2_ref):
            # Map (x, y) of each tet vertex back to the 2D triangle vertex index (0, 1, or 2)
            def _fn(m3_loc, _uh, _comp):
                nt = len(m3_loc["tets"])
                s = np.zeros((nt, 4, 6), dtype=object)
                for ti, tv in enumerate(m3_loc["tets"]):
                    ti2 = m3_loc["tet_src_tri2d"][ti]
                    tri2_v = grid2_ref["tris_v"][ti2]
                    tri2_xy = [grid2_ref["nodes_xy"][v] for v in tri2_v]
                    for i in range(4):
                        xi, yi, _ = m3_loc["nodes_xyz"][tv[i]]
                        k2 = tri2_xy.index((xi, yi))
                        s[ti, i, 0] = int(sig2_int_ref[ti2, k2, 0])  # s_xx
                        s[ti, i, 1] = int(sig2_int_ref[ti2, k2, 1])  # s_yy
                        s[ti, i, 2] = 0
                        s[ti, i, 3] = 0
                        s[ti, i, 4] = 0
                        s[ti, i, 5] = int(sig2_int_ref[ti2, k2, 2])  # s_xy
                return s
            return _fn

        def cant3d_bc(cx, cy, cz, un, pts_f, nu_f):
            if abs(cx) < 1e-12:
                return ("dirichlet", "dirichlet", "dirichlet")
            if abs(cx - 4.0) < 1e-12:
                # t_y = -1 -> double-area-weighted w_y = -1 * nu_x
                wy = int(round(-1.0 * nu_f[0] * sc24))
                return ((0, 0, 0), (wy, wy, wy), (0, 0, 0))
            return ((0, 0, 0), (0, 0, 0), (0, 0, 0))

        save_p = (CERT3D_DIR / f"cantilever_3d_{n_tets}tet.json") if n_tets == 192 else None
        res_c3 = build_and_verify_3d_case(
            f"cantilever_3d_{n_tets}tet",
            m3, Fraction(1000), Fraction(1, 4),
            cant3d_bc,
            lambda _ti: (0, 0, 0),
            lambda x, y, z: (np.zeros_like(x), np.zeros_like(y), np.zeros_like(z)),
            lambda x, y, z, n: (np.zeros_like(x), -1.0 * np.where(n[0] > 0.5, 1.0, 0.0), np.zeros_like(z)),
            make_extruded_sig(sig2_int, grid2),
            save_path=save_p,
        )
        results["benchmarks_3d"].append(res_c3)

    # --- 2E. 3D Re-Entrant L-Shaped Bracket Scaling Sweep (288 -> 2,304 tetrahedra!) ---
    for p_xy, nz in ((1, 2), (2, 4)):  # 288 and 2,304 tetrahedra!
        n1 = 2**p_xy
        cells = [(cx, cy) for cx in range(2 * n1) for cy in range(2 * n1) if not (cx >= n1 and cy >= n1)]
        z_coords = [Fraction(k, nz) for k in range(nz + 1)]
        m3 = build_extruded_3d_tet_mesh(cells, p_xy, (Fraction(0), Fraction(0)), z_coords, shift=shift3d)
        n_tets = len(m3["tets"])

        grid2 = build_square_grid_2d(cells, p_xy, (Fraction(0), Fraction(0)), shift3d, lbr_dir, lbr_trac, lbr_airy)
        comp2 = plane_stress_compliance(Fraction(1000), Fraction(3, 10))
        uh2_f, _ = solve_skfem_2d_p2(grid2, 1000.0, 0.3, lbr_trac)
        uh2_i = np.rint(uh2_f * sc24).astype(np.int64)
        for i in range(len(grid2["nodes_xy"])):
            if grid2["fixX"][i]:
                uh2_i[i, 0] = 0
            if grid2["fixY"][i]:
                uh2_i[i, 1] = 0
        sig_h2 = compute_primal_p2_stress_2d(grid2, comp2["C_np"], uh2_i)
        sig2_int, _ = equilibrate_fvs_exact_dyadic_2d(grid2, comp2["S_np"], sig_h2)

        def make_extruded_sig_lbr(sig2_int_ref, grid2_ref):
            def _fn(m3_loc, _uh, _comp):
                nt = len(m3_loc["tets"])
                s = np.zeros((nt, 4, 6), dtype=object)
                for ti, tv in enumerate(m3_loc["tets"]):
                    ti2 = m3_loc["tet_src_tri2d"][ti]
                    tri2_v = grid2_ref["tris_v"][ti2]
                    tri2_xy = [grid2_ref["nodes_xy"][v] for v in tri2_v]
                    for i in range(4):
                        xi, yi, _ = m3_loc["nodes_xyz"][tv[i]]
                        k2 = tri2_xy.index((xi, yi))
                        s[ti, i, 0] = int(sig2_int_ref[ti2, k2, 0])
                        s[ti, i, 1] = int(sig2_int_ref[ti2, k2, 1])
                        s[ti, i, 5] = int(sig2_int_ref[ti2, k2, 2])
                return s
            return _fn

        def lbr3d_bc(cx, cy, cz, un, pts_f, nu_f):
            if abs(cy - 2.0) < 1e-12:
                return ("dirichlet", "dirichlet", "dirichlet")
            if abs(cx - 2.0) < 1e-12:
                wy = int(round(-1.0 * nu_f[0] * sc24))
                return ((0, 0, 0), (wy, wy, wy), (0, 0, 0))
            return ((0, 0, 0), (0, 0, 0), (0, 0, 0))

        save_p = (CERT3D_DIR / f"l_bracket_3d_{n_tets}tet.json") if n_tets == 288 else None
        res_l3 = build_and_verify_3d_case(
            f"l_bracket_3d_{n_tets}tet",
            m3, Fraction(1000), Fraction(3, 10),
            lbr3d_bc,
            lambda _ti: (0, 0, 0),
            lambda x, y, z: (np.zeros_like(x), np.zeros_like(y), np.zeros_like(z)),
            lambda x, y, z, n: (np.zeros_like(x), -1.0 * np.where((n[0] > 0.5) & (x > 1.5), 1.0, 0.0), np.zeros_like(z)),
            make_extruded_sig_lbr(sig2_int, grid2),
            save_path=save_p,
        )
        results["benchmarks_3d"].append(res_l3)

    OUT_JSON.write_text(json.dumps(results, indent=2) + "\n")
    print(f"\nSaved full industrial verification results -> {OUT_JSON}")
    return results


if __name__ == "__main__":
    import sys
    part = sys.argv[1] if len(sys.argv) > 1 else "all"
    run_all(only_part=part)
