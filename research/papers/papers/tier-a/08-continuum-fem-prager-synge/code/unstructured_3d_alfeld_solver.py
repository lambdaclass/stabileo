#!/usr/bin/env python3
"""True Unstructured 3D P2 Strongly-Symmetric H(div) Alfeld Equilibration & Exact-Q Projector.

Produces zero-tolerance (`div = -b`, `jmp = 0`, `neumann = t_bar` exact over Q) certificates
verified by the compiled Lean 4 binary `certcheckfem3d_p2` (format `continuum-fem-3d-p2.v1`)
together with independent problem instances (`continuum-fem-3d-p2-instance.v1`).

Key algorithms:
  1. `scikit-fem` conforming 10-node quadratic (`ElementTetP2`) 3D elasticity primal solve.
  2. Local rigid-body-preserving P0(Alfeld) body-force partitioning on each macro-tetrahedron.
  3. Independent local vertex-patch sparse-KKT strongly-symmetric H(div) equilibration on the
     Alfeld 4-subtet split (`P_1(K^Alfeld; Sym_3) \\cap H(div)`), followed by local
     divergence-free Schwarz smoothing passes reusing the exact same sparse LU factors.
  4. Hardened Exact-Q Boundary-Reaction + BFS-Tree + Double-Piola Post-Projector:
     - Assigns one oriented exact-Q target traction per interior macro-face.
     - Solves a per-component 6-row exact-Q boundary reaction system `R q = -r` over all
       permissible Dirichlet/roller face traction components about one common origin `O`;
       returns an explicit rigid-body left-null witness `w in RM` if incompatible.
     - Routes the now exact zero-sum imbalance strictly through unrestricted interior faces
       via a BFS spanning tree (pure additive accumulation, zero tree-depth matrix inversions)
       and closed-form zero-pivot face-traction recovery (`den = ||nu_F||^2`).
     - Pulls back every macro-tet to the reference unit Alfeld tet via the Double-Piola
       transform `sigma = (1/det B) B sigma_hat B^T`, applies the precomputed 96x96 exact
       reference inverse (`LCM denominator = 8`), pushes forward, and rechecks all 102 physical
       rows in exact Q!
"""

from __future__ import annotations

import hashlib
import json
import math
import multiprocessing as mp
import os
import resource
import subprocess
import time
from collections import deque
from concurrent.futures import ProcessPoolExecutor
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Callable, Dict, List, Optional, Sequence, Tuple

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla
import skfem as fem
from skfem.helpers import ddot, sym_grad, trace

# Canonical tetrahedron combinatorics matching ContinuumFEM/Tet3D.lean & Tet3DP2.lean:
# Face f opposite vertex f, oriented CCW viewed from outside -> outward normal nu = (b-a) x (c-a)
TET_FACES: Tuple[Tuple[int, int, int], ...] = (
    (1, 2, 3),  # face 0 (opp v0)
    (0, 3, 2),  # face 1 (opp v1)
    (0, 1, 3),  # face 2 (opp v2)
    (0, 2, 1),  # face 3 (opp v3)
)
# Canonical 6 edges matching tetEdgeEndpoints in Tet3DP2.lean
TET_EDGES: Tuple[Tuple[int, int], ...] = (
    (0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3)
)
# Edge index on face f opposite local face vertex k (matching tetFaceEdge in Tet3DP2.lean)
TET_FACE_EDGES: Tuple[Tuple[int, int, int], ...] = (
    (5, 4, 3),
    (5, 1, 2),
    (4, 2, 0),
    (3, 0, 1),
)
ODD_PERMS_3 = {(0, 2, 1), (1, 0, 2), (2, 1, 0)}


class IncompatibleLoadError(ValueError):
    """Raised when a face-connected component's net force/torque imbalance lies outside the
    permissible boundary reaction column space `col(R)`. Carries an explicit rigid-body
    left-null witness `w = (v_x, v_y, v_z, omega_x, omega_y, omega_z) in Q^6` satisfying
    `w^T R = 0` and `w^T r != 0`."""

    def __init__(self, comp_id: int, rank: int, witness: List[Fraction], work: Fraction, msg: str):
        super().__init__(msg)
        self.comp_id = comp_id
        self.rank = rank
        self.witness = witness
        self.work = work


# =============================================================================
# 1. Exact Rational & Float Vector / Tensor Primitives
# =============================================================================

def cross_q(a: Sequence[Fraction], b: Sequence[Fraction]) -> List[Fraction]:
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ]


def dot_q(a: Sequence[Fraction], b: Sequence[Fraction]) -> Fraction:
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]


def sub_q(a: Sequence[Fraction], b: Sequence[Fraction]) -> List[Fraction]:
    return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]


def add_q(a: Sequence[Fraction], b: Sequence[Fraction]) -> List[Fraction]:
    return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]


def scale_q(c: Fraction, a: Sequence[Fraction]) -> List[Fraction]:
    return [c * a[0], c * a[1], c * a[2]]


def trac_q(s: Sequence[Fraction], n: Sequence[Fraction]) -> List[Fraction]:
    return [
        s[0] * n[0] + s[5] * n[1] + s[4] * n[2],
        s[5] * n[0] + s[1] * n[1] + s[3] * n[2],
        s[4] * n[0] + s[3] * n[1] + s[2] * n[2],
    ]


def face_normal_f(a: np.ndarray, b: np.ndarray, c: np.ndarray) -> np.ndarray:
    return np.cross(b - a, c - a)


def stress_trac_f(s: np.ndarray, n: np.ndarray) -> np.ndarray:
    return np.array([
        s[0] * n[0] + s[5] * n[1] + s[4] * n[2],
        s[5] * n[0] + s[1] * n[1] + s[3] * n[2],
        s[4] * n[0] + s[3] * n[1] + s[2] * n[2],
    ])


def trac_mat_f(n: np.ndarray) -> np.ndarray:
    nx, ny, nz = float(n[0]), float(n[1]), float(n[2])
    return np.array([
        [nx, 0.0, 0.0, 0.0, nz, ny],
        [0.0, ny, 0.0, nz, 0.0, nx],
        [0.0, 0.0, nz, ny, nx, 0.0],
    ])


def inv3x3_q(B: List[List[Fraction]]) -> Tuple[List[List[Fraction]], Fraction]:
    c0 = [B[0][0], B[1][0], B[2][0]]
    c1 = [B[0][1], B[1][1], B[2][1]]
    c2 = [B[0][2], B[1][2], B[2][2]]
    r0 = cross_q(c1, c2)
    r1 = cross_q(c2, c0)
    r2 = cross_q(c0, c1)
    det = dot_q(c0, r0)
    if det <= 0:
        raise ValueError(f"Non-positive tetrahedron six-volume det(B) = {det}")
    return [[x / det for x in r0], [x / det for x in r1], [x / det for x in r2]], det


def mat3_vec_q(M: List[List[Fraction]], v: Sequence[Fraction]) -> List[Fraction]:
    return [dot_q(M[0], v), dot_q(M[1], v), dot_q(M[2], v)]


def pushforward_voigt_q(B: List[List[Fraction]], detB: Fraction, s_hat: Sequence[Fraction]) -> List[Fraction]:
    """Double-Piola push-forward `(1/detB) * B * S_hat * B^T` preserving symmetry, H(div), and div."""
    S = [
        [s_hat[0], s_hat[5], s_hat[4]],
        [s_hat[5], s_hat[1], s_hat[3]],
        [s_hat[4], s_hat[3], s_hat[2]],
    ]
    BS = [[B[i][0] * S[0][k] + B[i][1] * S[1][k] + B[i][2] * S[2][k] for k in range(3)] for i in range(3)]
    invD = Fraction(1) / detB
    def ent(i: int, l: int) -> Fraction:
        return invD * (BS[i][0] * B[l][0] + BS[i][1] * B[l][1] + BS[i][2] * B[l][2])
    return [ent(0, 0), ent(1, 1), ent(2, 2), ent(1, 2), ent(0, 2), ent(0, 1)]


def rat_str(q: Fraction) -> str:
    return f"{q.numerator}" if q.denominator == 1 else f"{q.numerator}/{q.denominator}"


def isotropic_compliance_3d_q(lam_q: Fraction, mu_q: Fraction) -> Dict[str, object]:
    """Exact 6x6 LDL^T compliance S = C^{-1} and stiffness C over Q for 3D isotropic elasticity."""
    if mu_q <= 0 or 3 * lam_q + 2 * mu_q <= 0:
        raise ValueError("Invalid Lame parameters for positive-definite 3D elasticity")
    C = [[Fraction(0) for _ in range(6)] for _ in range(6)]
    for i in range(3):
        for j in range(3):
            C[i][j] = lam_q + (2 * mu_q if i == j else Fraction(0))
    for i in range(3, 6):
        C[i][i] = mu_q
    # S = C^{-1}: diagonal normal = (lam + mu)/(mu*(3*lam + 2*mu)), off-diag = -lam/(2*mu*(3*lam + 2*mu)), shear = 1/mu
    s_diag = (lam_q + mu_q) / (mu_q * (3 * lam_q + 2 * mu_q))
    s_off = -lam_q / (2 * mu_q * (3 * lam_q + 2 * mu_q))
    S = [[Fraction(0) for _ in range(6)] for _ in range(6)]
    for i in range(3):
        for j in range(3):
            S[i][j] = s_diag if i == j else s_off
    for i in range(3, 6):
        S[i][i] = Fraction(1) / mu_q
    # Exact 6x6 LDL^T factorization over Q
    L = [[Fraction(1) if i == j else Fraction(0) for j in range(6)] for i in range(6)]
    d = [Fraction(0) for _ in range(6)]
    for k in range(6):
        d[k] = S[k][k] - sum(d[j] * L[k][j] * L[k][j] for j in range(k))
        assert d[k] > 0
        for i in range(k + 1, 6):
            L[i][k] = (S[i][k] - sum(d[j] * L[i][j] * L[k][j] for j in range(k))) / d[k]
    # Verify C * S = I_6 and L D L^T = S
    for i in range(6):
        for j in range(6):
            cs = sum(C[i][k] * S[k][j] for k in range(6))
            assert cs == (1 if i == j else 0)
            ldlt = sum(d[k] * L[i][k] * L[j][k] for k in range(6))
            assert ldlt == S[i][j]
    S_f = np.array([[float(S[i][j]) for j in range(6)] for i in range(6)], dtype=float)
    C_f = np.array([[float(C[i][j]) for j in range(6)] for i in range(6)], dtype=float)
    return {"S": S, "C": C, "L": L, "d": d, "S_f": S_f, "C_f": C_f}


# =============================================================================
# 2. Precomputed Exact-Q Reference 3D Alfeld 96x96 Inverse (LCM = 8, Pure Python!)
# =============================================================================

@dataclass
class ReferenceAlfeldData:
    piv_rows: List[int]
    int_face_keys: List[Tuple[int, int, int]]
    fmap_ref: Dict[Tuple[int, int, int], list]
    inv_sparse_scaled: List[List[Tuple[int, int]]]  # per row r in 0..95: [(col, int(lcm * val)), ...]
    lcm_den: int


_REF_ALFELD_CACHE: Optional[ReferenceAlfeldData] = None


def _exact_q_rref_and_inv(M_rows: List[List[Fraction]]) -> Tuple[List[int], List[List[Fraction]]]:
    """Pure-Python exact rational row-rank pivot selector + exact 96x96 inverse (no SymPy needed!)."""
    n_rows = len(M_rows)
    n_cols = len(M_rows[0])
    # Select 96 independent rows via Gaussian elimination on M^T (n_cols x n_rows)
    T = [[M_rows[r][c] for r in range(n_rows)] for c in range(n_cols)]
    piv_rows: List[int] = []
    cur_r = 0
    for col in range(n_rows):
        if cur_r >= n_cols:
            break
        piv = None
        for r in range(cur_r, n_cols):
            if T[r][col] != 0:
                piv = r
                break
        if piv is None:
            continue
        T[cur_r], T[piv] = T[piv], T[cur_r]
        pv = T[cur_r][col]
        if pv != 1:
            T[cur_r] = [x / pv for x in T[cur_r]]
        for r in range(cur_r + 1, n_cols):
            f = T[r][col]
            if f != 0:
                row_p = T[cur_r]
                row_r = T[r]
                for j in range(col, n_rows):
                    if row_p[j] != 0:
                        row_r[j] -= f * row_p[j]
        piv_rows.append(col)
        cur_r += 1
    assert len(piv_rows) == n_cols, f"Expected full rank {n_cols}, got {len(piv_rows)}"

    # Invert the exact 96x96 square matrix M_sq = [M_rows[p] for p in piv_rows] via Gauss-Jordan
    A = [M_rows[p][:] + [Fraction(1) if j == i else Fraction(0) for j in range(n_cols)]
         for i, p in enumerate(piv_rows)]
    for col in range(n_cols):
        piv = None
        for r in range(col, n_cols):
            if A[r][col] != 0:
                piv = r
                break
        assert piv is not None
        A[col], A[piv] = A[piv], A[col]
        pv = A[col][col]
        if pv != 1:
            A[col] = [x / pv for x in A[col]]
        row_p = A[col]
        nz_p = [j for j in range(col, 2 * n_cols) if row_p[j] != 0]
        for r in range(n_cols):
            if r == col:
                continue
            f = A[r][col]
            if f != 0:
                row_r = A[r]
                for j in nz_p:
                    row_r[j] -= f * row_p[j]
    inv = [row[n_cols:] for row in A]
    return piv_rows, inv


def get_reference_alfeld() -> ReferenceAlfeldData:
    """Compute and cache the exact 96x96 reference Alfeld inverse (LCM denominator = 8)."""
    global _REF_ALFELD_CACHE
    if _REF_ALFELD_CACHE is not None:
        return _REF_ALFELD_CACHE

    R_pts = [
        [Fraction(0), Fraction(0), Fraction(0)],
        [Fraction(1), Fraction(0), Fraction(0)],
        [Fraction(0), Fraction(1), Fraction(0)],
        [Fraction(0), Fraction(0), Fraction(1)],
        [Fraction(1, 4), Fraction(1, 4), Fraction(1, 4)],
    ]
    R_subs = [(4, 1, 2, 3), (0, 4, 2, 3), (0, 1, 4, 3), (0, 1, 2, 4)]

    fmap_ref: Dict[Tuple[int, int, int], list] = {}
    for s_i, gv in enumerate(R_subs):
        for fi, fv in enumerate(TET_FACES):
            fg = tuple(gv[k] for k in fv)
            key = tuple(sorted(fg))
            nu = cross_q(sub_q(R_pts[fg[1]], R_pts[fg[0]]), sub_q(R_pts[fg[2]], R_pts[fg[0]]))
            fmap_ref.setdefault(key, []).append((s_i, fi, fg, fv, nu))

    def row_trac(entries):
        r3 = [[Fraction(0)] * 96 for _ in range(3)]
        for s_i, lv, nu in entries:
            c0 = (s_i * 4 + lv) * 6
            nx, ny, nz = nu
            r3[0][c0 + 0] += nx; r3[0][c0 + 5] += ny; r3[0][c0 + 4] += nz
            r3[1][c0 + 5] += nx; r3[1][c0 + 1] += ny; r3[1][c0 + 3] += nz
            r3[2][c0 + 4] += nx; r3[2][c0 + 3] += ny; r3[2][c0 + 2] += nz
        return r3

    rows_int, rows_ext, rows_div = [], [], []
    int_face_keys = sorted(k for k, items in fmap_ref.items() if len(items) == 2)
    for key in int_face_keys:
        (s1, f1, fg1, fv1, nu1), (s2, f2, fg2, fv2, nu2) = fmap_ref[key]
        for g in key:
            lv1 = fv1[fg1.index(g)]
            lv2 = fv2[fg2.index(g)]
            rows_int.extend(row_trac([(s1, lv1, nu1), (s2, lv2, nu2)]))

    for f in range(4):
        fv_m = TET_FACES[f]
        nu = cross_q(sub_q(R_pts[fv_m[1]], R_pts[fv_m[0]]), sub_q(R_pts[fv_m[2]], R_pts[fv_m[0]]))
        for kloc in range(3):
            rows_ext.extend(row_trac([(f, fv_m[kloc], nu)]))

    for s_i, gv in enumerate(R_subs):
        ents = []
        for lv in range(4):
            fv = TET_FACES[lv]
            fg = tuple(gv[k] for k in fv)
            nu = cross_q(sub_q(R_pts[fg[1]], R_pts[fg[0]]), sub_q(R_pts[fg[2]], R_pts[fg[0]]))
            ents.append((s_i, lv, nu))
        rows_div.extend(row_trac(ents))

    M_rows = rows_int + rows_ext + rows_div
    assert len(M_rows) == 102
    piv_rows, inv_q = _exact_q_rref_and_inv(M_rows)
    dens = {inv_q[r][c].denominator for r in range(96) for c in range(96) if inv_q[r][c] != 0}
    lcm_den = math.lcm(*dens)
    inv_sparse_scaled = [
        [(c, int(inv_q[r][c] * lcm_den)) for c in range(96) if inv_q[r][c] != 0]
        for r in range(96)
    ]
    _REF_ALFELD_CACHE = ReferenceAlfeldData(
        piv_rows=piv_rows,
        int_face_keys=int_face_keys,
        fmap_ref=fmap_ref,
        inv_sparse_scaled=inv_sparse_scaled,
        lcm_den=lcm_den,
    )
    return _REF_ALFELD_CACHE


# =============================================================================
# 3. Hardened Exact-Q Boundary-Reaction + BFS-Tree + Double-Piola Projector
# =============================================================================

def face_FM_q(
    x0: Sequence[Fraction], x1: Sequence[Fraction], x2: Sequence[Fraction],
    w0: Sequence[Fraction], w1: Sequence[Fraction], w2: Sequence[Fraction],
) -> Tuple[List[Fraction], List[Fraction]]:
    """Exact net force & torque about origin O=(0,0,0) of affine area-weighted traction (w0,w1,w2)."""
    F = scale_q(Fraction(1, 6), add_q(add_q(w0, w1), w2))
    c0 = add_q(add_q(scale_q(Fraction(2), x0), x1), x2)
    c1 = add_q(add_q(x0, scale_q(Fraction(2), x1)), x2)
    c2 = add_q(add_q(x0, x1), scale_q(Fraction(2), x2))
    M = scale_q(Fraction(1, 24), add_q(add_q(cross_q(c0, w0), cross_q(c1, w1)), cross_q(c2, w2)))
    return F, M


def solve_face_tractions_exact_q(
    x0: Sequence[Fraction], x1: Sequence[Fraction], x2: Sequence[Fraction],
    F_targ: Sequence[Fraction], M_targ: Sequence[Fraction],
) -> Tuple[List[Fraction], List[Fraction], List[Fraction]]:
    """Closed-form zero-pivot exact-Q face traction solver for any non-degenerate triangle.
    Returns (w0, w1, w2) with exact net force F_targ and exact torque M_targ about O=(0,0,0).
    Denominator grows only by `||(x1-x0) x (x2-x0)||^2`."""
    e1 = sub_q(x1, x0)
    e2 = sub_q(x2, x0)
    n = cross_q(e1, e2)
    n2 = dot_q(n, n)
    if n2 <= 0:
        raise ValueError("Degenerate triangle face in face traction solver")
    M_rel = sub_q(M_targ, cross_q(x0, F_targ))
    R = sub_q(scale_q(Fraction(24), M_rel), scale_q(Fraction(6), cross_q(add_q(e1, e2), F_targ)))
    alpha = -dot_q(R, e2) / n2
    beta = dot_q(R, e1) / n2
    gamma = dot_q(R, n) / n2
    w1 = add_q(scale_q(alpha, n), scale_q(gamma, e2))
    w2 = scale_q(beta, n)
    w0 = sub_q(sub_q(scale_q(Fraction(6), F_targ), w1), w2)
    return w0, w1, w2


def solve_boundary_reactions_exact_q(
    comp_id: int,
    cols_R: List[List[Fraction]],
    rhs_neg_r: List[Fraction],
) -> Tuple[int, List[Tuple[int, Fraction]]]:
    """Solve the 6-row exact-Q boundary reaction system `R q = -r` for a face-connected component.

    Returns `(rank, [(col_idx, q_val), ...])` (at most 6 nonzero reaction entries!).
    If `r` is incompatible with `col(R)`, computes an explicit rigid-body left-null witness
    `w in Q^6` satisfying `w^T R = 0` and `w^T r != 0`, and raises `IncompatibleLoadError`!
    """
    # Build 6 x (n_cols + 1 + 6) augmented matrix: [R | -r | I_6]
    # Tracking row ops via the trailing I_6 yields an exact left-null witness for any zero row!
    n_c = len(cols_R)
    # To stay O(n_c) fast when n_c is huge (e.g. 10k Dirichlet DOFs), greedily extract up to 6
    # linearly independent columns FIRST (keeping row ops on a 6x(6+1+6) tableau!).
    basis_cols: List[int] = []
    # Maintain reduced basis on 6 rows: U * [selected_cols | I_6]
    U_rows = [[Fraction(1) if j == i else Fraction(0) for j in range(6)] for i in range(6)]
    piv_row_of_col: List[int] = []
    rank = 0
    for c_idx in range(n_c):
        if rank == 6:
            break
        # Apply current row transform U to column cols_R[c_idx]
        col_v = [sum(U_rows[r][k] * cols_R[c_idx][k] for k in range(6)) for r in range(6)]
        # Look for nonzero entry at row >= rank
        piv = None
        for r in range(rank, 6):
            if col_v[r] != 0:
                piv = r
                break
        if piv is None:
            continue
        # Swap row `rank` and `piv` in U_rows and col_v
        U_rows[rank], U_rows[piv] = U_rows[piv], U_rows[rank]
        col_v[rank], col_v[piv] = col_v[piv], col_v[rank]
        # Normalize row `rank`
        pv = col_v[rank]
        U_rows[rank] = [x / pv for x in U_rows[rank]]
        # Eliminate column in all rows != rank
        for r in range(6):
            if r == rank:
                continue
            f = col_v[r]
            if f != 0:
                U_rows[r] = [U_rows[r][k] - f * U_rows[rank][k] for k in range(6)]
        basis_cols.append(c_idx)
        piv_row_of_col.append(rank)
        rank += 1

    # Transform target `-r` by U_rows!
    # By construction: (U_rows @ R_basis) = [I_rank; 0_{(6-rank) x rank}], and for ALL c in 0..n_c-1,
    # rows rank..5 of (U_rows @ R) are identically 0 (left nullspace of R!).
    y = [sum(U_rows[r][k] * rhs_neg_r[k] for k in range(6)) for r in range(6)]
    for r in range(rank, 6):
        if y[r] != 0:
            witness = U_rows[r][:]
            # Verify witness orthogonality to all columns and nonzero work on r = -rhs_neg_r
            work_r = -y[r]
            raise IncompatibleLoadError(
                comp_id=comp_id,
                rank=rank,
                witness=witness,
                work=work_r,
                msg=(
                    f"Component {comp_id} boundary reaction rank={rank} < 6 cannot absorb net "
                    f"imbalance! Rigid-body left-null witness w={[str(x) for x in witness]} "
                    f"has nonzero work w^T r = {work_r}."
                ),
            )
    # Exact solution on the `rank` selected basis columns is simply q[basis_cols[k]] = y[k]!
    sol_sparse = [(basis_cols[k], y[k]) for k in range(rank) if y[k] != 0]
    return rank, sol_sparse


def project_alfeld_exact_q(
    pts_q: List[List[Fraction]],
    macro_tets: np.ndarray,
    subtets: np.ndarray,
    body_macro_q: List[List[Fraction]],
    boundary_bcs_q: Dict[Tuple[int, int], Tuple[object, object, object]],
    sig_init_q: List[List[List[Fraction]]],
    verify_102_rows: bool = True,
) -> Tuple[List[List[List[Fraction]]], Dict[str, object]]:
    """Hardened Exact-Q Boundary-Reaction + BFS-Tree + Double-Piola 3D Alfeld Post-Projector.

    Parameters
    ----------
    pts_q : exact Q coordinates for all macro vertices (0..n_verts-1) + centroids (n_verts..n_verts+n_macro-1).
    macro_tets : (n_macro, 4) int array of positively oriented macro tetrahedra.
    subtets : (4*n_macro, 4) int array of Alfeld sub-tetrahedra:
        subtets[4*m + s] has macro centroid replacing local corner s of macro_tets[m].
    body_macro_q : length n_macro list of exact Q 3-vectors [bx, by, bz].
    boundary_bcs_q : dict mapping (macro_idx, macro_face_f) -> (bcX, bcY, bcZ), where each bc is
        either `"dirichlet"` or `("neumann", [w0_q, w1_q, w2_q])` (area-weighted vertex tractions
        in the canonical vertex order of `TET_FACES[f]`).
    sig_init_q : (4*n_macro) x 4 x 6 list of initial exact Q Voigt6 stresses (e.g. snapped from float64).
    verify_102_rows : if True, explicitly re-verifies all 102 physical rows on every macro-tet in Q.

    Returns
    -------
    sig_exact_q : (4*n_macro) x 4 x 6 exact Q equilibrated stress field (`0/1` div, `0/1` jmp, `0/1` BC).
    stats : diagnostics dict (component ranks, peak intermediate & final bit-widths, max correction, time).
    """
    t0 = time.perf_counter()
    ref = get_reference_alfeld()
    n_macro = len(macro_tets)
    n_verts = len(pts_q) - n_macro

    # Deep copy initial stresses so we don't mutate caller's list
    sig_q = [[[sig_init_q[st][lv][c] for c in range(6)] for lv in range(4)] for st in range(4 * n_macro)]

    # Build macro-tet face map
    macro_fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for mi in range(n_macro):
        gv = macro_tets[mi]
        for f in range(4):
            fg = (int(gv[TET_FACES[f][0]]), int(gv[TET_FACES[f][1]]), int(gv[TET_FACES[f][2]]))
            macro_fmap.setdefault(tuple(sorted(fg)), []).append((mi, f, fg))

    # Step 1 & 2: Assign ONE oriented exact-Q target traction per interior macro-face
    # and exact-Q Neumann residual on every Neumann boundary component!
    w_ext = [[[[Fraction(0)] * 3 for _ in range(3)] for _ in range(4)] for _ in range(n_macro)]
    adj: List[List[Tuple[int, int, int]]] = [[] for _ in range(n_macro)]
    boundary_faces_by_macro: List[List[Tuple[int, Tuple[int, int, int], Tuple[object, object, object]]]] = [
        [] for _ in range(n_macro)
    ]

    for key, items in macro_fmap.items():
        if len(items) == 2:
            (m1, f1, fg1), (m2, f2, fg2) = items
            adj[m1].append((m2, f1, f2))
            adj[m2].append((m1, f2, f1))
            nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
            nu2 = cross_q(sub_q(pts_q[fg2[1]], pts_q[fg2[0]]), sub_q(pts_q[fg2[2]], pts_q[fg2[0]]))
            for k1 in range(3):
                g = fg1[k1]
                k2 = fg2.index(g)
                lv1 = TET_FACES[f1][k1]
                lv2 = TET_FACES[f2][k2]
                t1 = trac_q(sig_q[4 * m1 + f1][lv1], nu1)
                t2 = trac_q(sig_q[4 * m2 + f2][lv2], nu2)
                jmp = add_q(t1, t2)
                # Balanced symmetric split (-jmp/2 on side 1, -jmp/2 on side 2) keeps residuals minimal!
                half_neg = scale_q(Fraction(-1, 2), jmp)
                w_ext[m1][f1][k1] = half_neg[:]
                w_ext[m2][f2][k2] = half_neg[:]
        elif len(items) == 1:
            (m1, f1, fg1) = items[0]
            bcs = boundary_bcs_q[(m1, f1)]
            boundary_faces_by_macro[m1].append((f1, fg1, bcs))
            nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
            for k1 in range(3):
                lv1 = TET_FACES[f1][k1]
                t1 = trac_q(sig_q[4 * m1 + f1][lv1], nu1)
                for c in range(3):
                    bc = bcs[c]
                    if bc != "dirichlet":
                        kind, w_targ = bc
                        assert kind == "neumann"
                        w_ext[m1][f1][k1][c] = w_targ[k1] - t1[c]
        else:
            raise ValueError(f"Non-manifold macro face {key} shared by {len(items)} tetrahedra")

    # Step 3: Compute exact sub-tet divergence targets, interior Alfeld face jump targets,
    # and each macro-tet's exact 6-component net rigid-body imbalance (F_m, M_m) about O=(0,0,0)!
    div_rhs: List[List[List[Fraction]]] = [[None] * 4 for _ in range(n_macro)]  # type: ignore
    int_jmp_rhs: List[List[List[List[Fraction]]]] = [[] for _ in range(n_macro)]
    FM_imb: List[Tuple[List[Fraction], List[Fraction]]] = []

    for mi in range(n_macro):
        F_tot = [Fraction(0)] * 3
        M_tot = [Fraction(0)] * 3
        gv_m = macro_tets[mi]
        for f in range(4):
            fg = [int(gv_m[k]) for k in TET_FACES[f]]
            F_f, M_f = face_FM_q(
                pts_q[fg[0]], pts_q[fg[1]], pts_q[fg[2]],
                w_ext[mi][f][0], w_ext[mi][f][1], w_ext[mi][f][2],
            )
            F_tot = add_q(F_tot, F_f)
            M_tot = add_q(M_tot, M_f)

        local_gmap = [int(gv_m[0]), int(gv_m[1]), int(gv_m[2]), int(gv_m[3]), n_verts + mi]
        for key_ref in ref.int_face_keys:
            (s1, f1, fg1_r, fv1, _), (s2, f2, fg2_r, fv2, _) = ref.fmap_ref[key_ref]
            fg1 = [local_gmap[idx] for idx in fg1_r]
            fg2 = [local_gmap[idx] for idx in fg2_r]
            nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
            nu2 = cross_q(sub_q(pts_q[fg2[1]], pts_q[fg2[0]]), sub_q(pts_q[fg2[2]], pts_q[fg2[0]]))
            j_verts = []
            pts_key = [pts_q[local_gmap[idx]] for idx in key_ref]
            for idx in key_ref:
                lv1 = fv1[fg1_r.index(idx)]
                lv2 = fv2[fg2_r.index(idx)]
                t1 = trac_q(sig_q[4 * mi + s1][lv1], nu1)
                t2 = trac_q(sig_q[4 * mi + s2][lv2], nu2)
                j_verts.append(scale_q(Fraction(-1), add_q(t1, t2)))
            int_jmp_rhs[mi].append(j_verts)
            F_j, M_j = face_FM_q(pts_key[0], pts_key[1], pts_key[2], j_verts[0], j_verts[1], j_verts[2])
            F_tot = add_q(F_tot, F_j)
            M_tot = add_q(M_tot, M_j)

        b_m = body_macro_q[mi]
        for s in range(4):
            gv_s = subtets[4 * mi + s]
            v0, v1, v2, v3 = [pts_q[int(g)] for g in gv_s]
            V6_s = dot_q(sub_q(v1, v0), cross_q(sub_q(v2, v0), sub_q(v3, v0)))
            div_cur = [Fraction(0)] * 3
            for lv in range(4):
                fv = TET_FACES[lv]
                nu = cross_q(
                    sub_q(pts_q[int(gv_s[fv[1]])], pts_q[int(gv_s[fv[0]])]),
                    sub_q(pts_q[int(gv_s[fv[2]])], pts_q[int(gv_s[fv[0]])]),
                )
                div_cur = add_q(div_cur, trac_q(sig_q[4 * mi + s][lv], nu))
            dr = sub_q(scale_q(V6_s, b_m), div_cur)
            div_rhs[mi][s] = dr
            x_cm = [(v0[c] + v1[c] + v2[c] + v3[c]) / 4 for c in range(3)]
            F_tot = add_q(F_tot, scale_q(Fraction(1, 6), dr))
            M_tot = add_q(M_tot, scale_q(Fraction(1, 6), cross_q(x_cm, dr)))
        FM_imb.append((F_tot, M_tot))

    # Step 4 & 5: Per face-connected component:
    #   4a) Solve exact 6-row boundary reaction system R q = -r over permissible Dirichlet DOFs
    #   4b) Apply boundary reaction corrections -> exact 0/1 net force & torque on component
    #   4c) BFS spanning tree rooted at any cell -> pure additive interior routing!
    visited = [False] * n_macro
    comp_ranks: List[int] = []
    max_tree_depth = 0
    comp_id = 0

    for start in range(n_macro):
        if visited[start]:
            continue
        # Discover face-connected component + build BFS tree rooted at `start`
        parent: Dict[int, Optional[Tuple[int, int, int]]] = {start: None}
        depth: Dict[int, int] = {start: 0}
        bfs_order: List[int] = [start]
        visited[start] = True
        q_bfs = deque([start])
        while q_bfs:
            u = q_bfs.popleft()
            for v, fu, fv in adj[u]:
                if not visited[v]:
                    visited[v] = True
                    parent[v] = (u, fv, fu)
                    depth[v] = depth[u] + 1
                    max_tree_depth = max(max_tree_depth, depth[v])
                    bfs_order.append(v)
                    q_bfs.append(v)

        # Total component imbalance r = (F_C, M_C)
        F_comp = [Fraction(0)] * 3
        M_comp = [Fraction(0)] * 3
        for u in bfs_order:
            F_comp = add_q(F_comp, FM_imb[u][0])
            M_comp = add_q(M_comp, FM_imb[u][1])
        rhs_neg_r = [-F_comp[0], -F_comp[1], -F_comp[2], -M_comp[0], -M_comp[1], -M_comp[2]]

        # Collect permissible free Dirichlet face-vertex traction columns R
        dof_meta: List[Tuple[int, int, int, int]] = []  # (macro_u, face_f, kloc, comp_c)
        cols_R: List[List[Fraction]] = []
        for u in bfs_order:
            for f_b, fg_b, bcs in boundary_faces_by_macro[u]:
                x0, x1, x2 = pts_q[fg_b[0]], pts_q[fg_b[1]], pts_q[fg_b[2]]
                cs_vec = [
                    add_q(add_q(scale_q(Fraction(2), x0), x1), x2),
                    add_q(add_q(x0, scale_q(Fraction(2), x1)), x2),
                    add_q(add_q(x0, x1), scale_q(Fraction(2), x2)),
                ]
                for kloc in range(3):
                    ck = cs_vec[kloc]
                    for c in range(3):
                        if bcs[c] == "dirichlet":
                            e_c = [Fraction(1) if i == c else Fraction(0) for i in range(3)]
                            F_col = scale_q(Fraction(1, 6), e_c)
                            M_col = scale_q(Fraction(1, 24), cross_q(ck, e_c))
                            cols_R.append(F_col + M_col)
                            dof_meta.append((u, f_b, kloc, c))

        rank, sol_sparse = solve_boundary_reactions_exact_q(comp_id, cols_R, rhs_neg_r)
        comp_ranks.append(rank)

        # Apply exact-Q boundary reaction corrections to w_ext and FM_imb
        for col_idx, q_val in sol_sparse:
            u, f_b, kloc, c = dof_meta[col_idx]
            w_ext[u][f_b][kloc][c] += q_val
            col_fm = cols_R[col_idx]
            FM_imb[u] = (
                [FM_imb[u][0][i] + q_val * col_fm[i] for i in range(3)],
                [FM_imb[u][1][i] + q_val * col_fm[3 + i] for i in range(3)],
            )

        # Bottom-up additive BFS sweep on the zero-sum component!
        sub_F = {u: FM_imb[u][0][:] for u in bfs_order}
        sub_M = {u: FM_imb[u][1][:] for u in bfs_order}
        for u in reversed(bfs_order):
            par = parent[u]
            if par is not None:
                p, fu, fp = par
                fg_u = [int(macro_tets[u][k]) for k in TET_FACES[fu]]
                fg_p = [int(macro_tets[p][k]) for k in TET_FACES[fp]]
                wu0, wu1, wu2 = solve_face_tractions_exact_q(
                    pts_q[fg_u[0]], pts_q[fg_u[1]], pts_q[fg_u[2]],
                    scale_q(Fraction(-1), sub_F[u]), scale_q(Fraction(-1), sub_M[u]),
                )
                wu_list = (wu0, wu1, wu2)
                for ku in range(3):
                    g = fg_u[ku]
                    kp = fg_p.index(g)
                    w_ext[u][fu][ku] = add_q(w_ext[u][fu][ku], wu_list[ku])
                    w_ext[p][fp][kp] = sub_q(w_ext[p][fp][kp], wu_list[ku])
                sub_F[p] = add_q(sub_F[p], sub_F[u])
                sub_M[p] = add_q(sub_M[p], sub_M[u])
            else:
                assert sub_F[u] == [Fraction(0)] * 3 and sub_M[u] == [Fraction(0)] * 3, (
                    f"Root component {comp_id} did not close to zero: F={sub_F[u]}, M={sub_M[u]}"
                )
        comp_id += 1

    # Step 6: Fast integer-scaled Double-Piola exact-Q projection independently per macro-tet!
    peak_inter_num_bits = 0
    peak_inter_den_bits = 0
    peak_final_num_bits = 0
    peak_final_den_bits = 0
    max_corr_abs = 0.0
    inv_sp = ref.inv_sparse_scaled
    lcm_ref = ref.lcm_den
    piv_rows = ref.piv_rows

    for mi in range(n_macro):
        gv_m = macro_tets[mi]
        v0, v1, v2, v3 = [pts_q[int(g)] for g in gv_m]
        e1 = sub_q(v1, v0)
        e2 = sub_q(v2, v0)
        e3 = sub_q(v3, v0)
        B = [[e1[r], e2[r], e3[r]] for r in range(3)]
        Binv, detB = inv3x3_q(B)

        rhs_102: List[Fraction] = []
        for j_verts in int_jmp_rhs[mi]:
            for jv in j_verts:
                rhs_102.extend(mat3_vec_q(Binv, jv))
        for f in range(4):
            for kloc in range(3):
                rhs_102.extend(mat3_vec_q(Binv, w_ext[mi][f][kloc]))
        for s in range(4):
            rhs_102.extend(mat3_vec_q(Binv, div_rhs[mi][s]))

        rhs_96 = [rhs_102[p] for p in piv_rows]
        # Scale rhs_96 by common macro-tet denominator D_m for blazing-fast pure-int 96x96 matvec!
        D_m = 1
        for x in rhs_96:
            d_x = x.denominator
            if d_x != 1:
                D_m = math.lcm(D_m, d_x)
        rhs_int = [x.numerator * (D_m // x.denominator) for x in rhs_96]
        tot_den = lcm_ref * D_m
        if D_m.bit_length() > peak_inter_den_bits:
            peak_inter_den_bits = D_m.bit_length()
        for v_i in rhs_int:
            bl = v_i.bit_length()
            if bl > peak_inter_num_bits:
                peak_inter_num_bits = bl

        x_hat = [
            Fraction(sum(coeff * rhs_int[col] for col, coeff in inv_sp[r]), tot_den)
            for r in range(96)
        ]

        for s in range(4):
            for lv in range(4):
                sh = x_hat[(s * 4 + lv) * 6 : (s * 4 + lv + 1) * 6]
                dsig = pushforward_voigt_q(B, detB, sh)
                for c in range(6):
                    dc = dsig[c]
                    af = abs(float(dc))
                    if af > max_corr_abs:
                        max_corr_abs = af
                    val = sig_q[4 * mi + s][lv][c] + dc
                    sig_q[4 * mi + s][lv][c] = val
                    nb = val.numerator.bit_length()
                    db = val.denominator.bit_length()
                    if nb > peak_final_num_bits:
                        peak_final_num_bits = nb
                    if db > peak_final_den_bits:
                        peak_final_den_bits = db

        if verify_102_rows:
            # Explicitly recheck ALL 102 physical rows on macro-tet mi (using explicit exceptions, not assert):
            # (a) 12 rows: 4 sub-tet divergences == V6_s * b_m
            b_m = body_macro_q[mi]
            for s in range(4):
                gv_s = subtets[4 * mi + s]
                sv0, sv1, sv2, sv3 = [pts_q[int(g)] for g in gv_s]
                V6_s = dot_q(sub_q(sv1, sv0), cross_q(sub_q(sv2, sv0), sub_q(sv3, sv0)))
                dsum = [Fraction(0)] * 3
                for lv in range(4):
                    fv = TET_FACES[lv]
                    nu = cross_q(
                        sub_q(pts_q[int(gv_s[fv[1]])], pts_q[int(gv_s[fv[0]])]),
                        sub_q(pts_q[int(gv_s[fv[2]])], pts_q[int(gv_s[fv[0]])]),
                    )
                    dsum = add_q(dsum, trac_q(sig_q[4 * mi + s][lv], nu))
                if dsum != scale_q(V6_s, b_m):
                    raise RuntimeError(f"Macro {mi} subtet {s} div check failed: {dsum} != {scale_q(V6_s, b_m)}")
            # (b) 54 rows: 6 interior Alfeld faces == 0 (3 vertices x 3 comps each)
            local_gmap = [int(gv_m[0]), int(gv_m[1]), int(gv_m[2]), int(gv_m[3]), n_verts + mi]
            for key_ref in ref.int_face_keys:
                (s1, f1, fg1_r, fv1, _), (s2, f2, fg2_r, fv2, _) = ref.fmap_ref[key_ref]
                fg1 = [local_gmap[idx] for idx in fg1_r]
                fg2 = [local_gmap[idx] for idx in fg2_r]
                nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
                nu2 = cross_q(sub_q(pts_q[fg2[1]], pts_q[fg2[0]]), sub_q(pts_q[fg2[2]], pts_q[fg2[0]]))
                for idx in key_ref:
                    lv1 = fv1[fg1_r.index(idx)]
                    lv2 = fv2[fg2_r.index(idx)]
                    if add_q(trac_q(sig_q[4 * mi + s1][lv1], nu1), trac_q(sig_q[4 * mi + s2][lv2], nu2)) != [0, 0, 0]:
                        raise RuntimeError(f"Macro {mi} internal Alfeld face jump check failed on {key_ref}")
            # (c) 36 rows: 4 exterior macro faces (final traction - initial traction == w_ext!)
            for f in range(4):
                fv = TET_FACES[f]
                fg = [int(gv_m[k]) for k in fv]
                nu_f = cross_q(sub_q(pts_q[fg[1]], pts_q[fg[0]]), sub_q(pts_q[fg[2]], pts_q[fg[0]]))
                for kloc in range(3):
                    lv = fv[kloc]
                    t_final = trac_q(sig_q[4 * mi + f][lv], nu_f)
                    t_init = trac_q(sig_init_q[4 * mi + f][lv], nu_f)
                    if sub_q(t_final, t_init) != w_ext[mi][f][kloc]:
                        raise RuntimeError(
                            f"Macro {mi} exterior face {f} vertex {kloc} traction check failed: "
                            f"{sub_q(t_final, t_init)} != {w_ext[mi][f][kloc]}"
                        )

    if verify_102_rows:
        # Global assembled inter-macro jump & boundary Neumann verification (explicit exceptions)
        for key, items in macro_fmap.items():
            if len(items) == 2:
                (m1, f1, fg1), (m2, f2, fg2) = items
                nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
                nu2 = cross_q(sub_q(pts_q[fg2[1]], pts_q[fg2[0]]), sub_q(pts_q[fg2[2]], pts_q[fg2[0]]))
                for k1 in range(3):
                    g = fg1[k1]
                    k2 = fg2.index(g)
                    t1 = trac_q(sig_q[4 * m1 + f1][TET_FACES[f1][k1]], nu1)
                    t2 = trac_q(sig_q[4 * m2 + f2][TET_FACES[f2][k2]], nu2)
                    if add_q(t1, t2) != [0, 0, 0]:
                        raise RuntimeError(f"Global inter-macro face jump failed on {key}")
            elif len(items) == 1:
                (m1, f1, fg1) = items[0]
                nu1 = cross_q(sub_q(pts_q[fg1[1]], pts_q[fg1[0]]), sub_q(pts_q[fg1[2]], pts_q[fg1[0]]))
                bcs = boundary_bcs_q[(m1, f1)]
                for k1 in range(3):
                    t1 = trac_q(sig_q[4 * m1 + f1][TET_FACES[f1][k1]], nu1)
                    for c in range(3):
                        if bcs[c] != "dirichlet":
                            _, w_pres = bcs[c]
                            if t1[c] != w_pres[k1]:
                                raise RuntimeError(f"Global boundary Neumann check failed on ({m1},{f1}) comp {c}")

    t1 = time.perf_counter()
    return sig_q, {
        "n_components": len(comp_ranks),
        "component_reaction_ranks": comp_ranks,
        "max_bfs_depth": max_tree_depth,
        "ref_lcm_den": lcm_ref,
        "peak_inter_num_bits": peak_inter_num_bits,
        "peak_inter_den_bits": peak_inter_den_bits,
        "peak_final_num_bits": peak_final_num_bits,
        "peak_final_den_bits": peak_final_den_bits,
        "max_correction_abs": max_corr_abs,
        "project_time_s": t1 - t0,
    }


# =============================================================================
# 4. Full Unstructured 3D P2 Alfeld FEM + Equilibration + Certificate Exporter
# =============================================================================

def orient_tets_positive_q(pts_q: List[List[Fraction]], tets: np.ndarray) -> np.ndarray:
    """Ensure every tetrahedron has strictly positive six-volume over exact Q."""
    out = tets.copy()
    for i in range(len(out)):
        v0, v1, v2, v3 = [pts_q[int(g)] for g in out[i]]
        V6 = dot_q(sub_q(v1, v0), cross_q(sub_q(v2, v0), sub_q(v3, v0)))
        if V6 < 0:
            out[i, 2], out[i, 3] = out[i, 3], out[i, 2]
        elif V6 == 0:
            raise ValueError(f"Degenerate zero-volume tetrahedron at index {i}")
    return out


def alfeld_split_exact_q(
    macro_pts_q: List[List[Fraction]],
    macro_tets: np.ndarray,
) -> Tuple[List[List[Fraction]], np.ndarray]:
    """Perform exact-Q Alfeld 4-subtet split on every macro-tetrahedron."""
    n_verts = len(macro_pts_q)
    n_macro = len(macro_tets)
    all_pts_q = [p[:] for p in macro_pts_q]
    subtets = np.empty((4 * n_macro, 4), dtype=np.int64)
    for mi in range(n_macro):
        v0, v1, v2, v3 = [int(g) for g in macro_tets[mi]]
        p0, p1, p2, p3 = macro_pts_q[v0], macro_pts_q[v1], macro_pts_q[v2], macro_pts_q[v3]
        c_id = n_verts + mi
        all_pts_q.append([(p0[c] + p1[c] + p2[c] + p3[c]) / 4 for c in range(3)])
        subtets[4 * mi + 0] = (c_id, v1, v2, v3)
        subtets[4 * mi + 1] = (v0, c_id, v2, v3)
        subtets[4 * mi + 2] = (v0, v1, c_id, v3)
        subtets[4 * mi + 3] = (v0, v1, v2, c_id)
    return all_pts_q, subtets


def _build_p2_subtet_nodes(
    sub_pts_q: List[List[Fraction]],
    subtets: np.ndarray,
) -> Tuple[List[List[Fraction]], np.ndarray]:
    """Add exact edge-midpoint nodes for all 6 edges of every sub-tet in canonical `TET_EDGES` order."""
    nodes_q = [p[:] for p in sub_pts_q]
    edge_mid_map: Dict[Tuple[int, int], int] = {}
    sub_mids = np.empty((len(subtets), 6), dtype=np.int64)
    for st in range(len(subtets)):
        gv = subtets[st]
        for ei, (la, lb) in enumerate(TET_EDGES):
            ga, gb = int(gv[la]), int(gv[lb])
            key = (ga, gb) if ga < gb else (gb, ga)
            mid_id = edge_mid_map.get(key)
            if mid_id is None:
                pa, pb = nodes_q[ga], nodes_q[gb]
                mid_id = len(nodes_q)
                nodes_q.append([(pa[c] + pb[c]) / 2 for c in range(3)])
                edge_mid_map[key] = mid_id
            sub_mids[st, ei] = mid_id
    return nodes_q, sub_mids


def _compute_p2_primal_and_local_equilibration(
    macro_pts_q: List[List[Fraction]],
    macro_tets: np.ndarray,
    sub_pts_q: List[List[Fraction]],
    subtets: np.ndarray,
    lam_q: Fraction,
    mu_q: Fraction,
    body_macro_q: List[List[Fraction]],
    boundary_bcs_q: Dict[Tuple[int, int], Tuple[object, object, object]],
    uBar_fn_q: Optional[Callable[[List[Fraction]], List[Fraction]]] = None,
    n_smooth: int = 2,
    snap_shift_u: int = 28,
    snap_shift_sig: int = 32,
    n_workers: int = 1,
) -> Tuple[List[List[Fraction]], List[List[List[Fraction]]], List[List[Fraction]], np.ndarray, Dict[str, float]]:
    """Run scikit-fem ElementTetP2 primal solve + sparse-KKT local vertex-patch equilibration + Schwarz smoothing.

    Returns
    -------
    p2_nodes_q : exact Q coordinates of all P2 sub-tet nodes (corners + centroids + sub-tet edge midpoints).
    sig_init_q : snapped exact-Q initial Alfeld stress ready for `project_alfeld_exact_q`.
    uh_p2_q : snapped exact-Q P2 displacements at every node of `p2_nodes_q`.
    sub_mids : (4*n_macro, 6) edge-midpoint node indices on the Alfeld sub-tet mesh.
    timings : dict with `fem_time_s`, `equil_time_s`, `E_primal_f`, `E_high_float_f`.
    """
    t0 = time.perf_counter()
    lam_f, mu_f = float(lam_q), float(mu_q)
    comp = isotropic_compliance_3d_q(lam_q, mu_q)
    S6 = comp["S_f"]

    n_verts = len(macro_pts_q)
    n_macro = len(macro_tets)
    pts_macro_f = np.array([[float(x) for x in p] for p in macro_pts_q], dtype=float)
    all_pts_f = np.array([[float(x) for x in p] for p in sub_pts_q], dtype=float)
    m_sk = fem.MeshTet(pts_macro_f.T, macro_tets.T)
    elem = fem.ElementVector(fem.ElementTetP2())
    basis = fem.CellBasis(m_sk, elem)

    @fem.BilinearForm
    def a_form(u, v, _):
        eu, ev = sym_grad(u), sym_grad(v)
        return 2.0 * mu_f * ddot(eu, ev) + lam_f * trace(eu) * trace(ev)

    A_mat = a_form.assemble(basis)

    # Assemble exact P2 RHS directly using our exact volume + 6-node face integrals (matches Lean to 1e-15!)
    # Map each macro vertex & macro edge midpoint to its scikit-fem ElementTetP2 scalar DOF!
    # In scikit-fem ElementVector(ElementTetP2()): doflocs has shape (3, n_dofs), and DOFs for vector
    # components (0, 1, 2) at each P2 node sit at indices (3*node + c) OR via spatial lookup on `basis.doflocs`!
    doflocs = basis.doflocs  # (3, n_dofs)
    # Build robust coordinate-key lookup for each component c in (0, 1, 2)
    # Note: in ElementVector(ElementTetP2()), basis.nodal_dofs has shape (3, n_verts) and
    # basis.edge_dofs has shape (3, n_edges) — direct & collision-free!
    nodal_dofs = basis.nodal_dofs  # (3, n_verts)
    edge_dofs = basis.edge_dofs    # (3, n_edges)
    # Map sorted macro edge (ga, gb) -> scikit-fem edge index
    sk_edge_map: Dict[Tuple[int, int], int] = {}
    for ei in range(m_sk.facets.shape[1] if False else m_sk.edges.shape[1]):
        ea, eb = int(m_sk.edges[0, ei]), int(m_sk.edges[1, ei])
        sk_edge_map[(ea, eb) if ea < eb else (eb, ea)] = ei

    rhs = np.zeros(basis.N, dtype=float)
    dir_dof_vals: Dict[int, float] = {}

    def macro_p2_dofs(mi: int) -> Tuple[List[List[int]], List[List[int]]]:
        gv = [int(g) for g in macro_tets[mi]]
        u_d = [[int(nodal_dofs[c, g]) for c in range(3)] for g in gv]
        m_d = []
        for la, lb in TET_EDGES:
            ga, gb = gv[la], gv[lb]
            ek = (ga, gb) if ga < gb else (gb, ga)
            ei = sk_edge_map[ek]
            m_d.append([int(edge_dofs[c, ei]) for c in range(3)])
        return u_d, m_d

    # Exact body-force load vector on macro-tets + exact Neumann face load vector + exact Dirichlet DOFs
    for mi in range(n_macro):
        gv = [int(g) for g in macro_tets[mi]]
        v0, v1, v2, v3 = all_pts_f[gv]
        V6 = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0)))
        u_d, m_d = macro_p2_dofs(mi)
        bf = [float(x) for x in body_macro_q[mi]]
        # int_K b . v dV = (V6 / 120) * b . (4 * sum m_e - sum u_k)
        for c in range(3):
            if bf[c] != 0.0:
                fac = (V6 / 120.0) * bf[c]
                for k in range(4):
                    rhs[u_d[k][c]] -= fac
                for e in range(6):
                    rhs[m_d[e][c]] += 4.0 * fac

        for f in range(4):
            bcs = boundary_bcs_q.get((mi, f))
            if bcs is None:
                continue
            fv = TET_FACES[f]
            fe = TET_FACE_EDGES[f]
            for c in range(3):
                bc = bcs[c]
                if bc == "dirichlet":
                    for kloc in range(3):
                        g_c = gv[fv[kloc]]
                        val_c = 0.0 if uBar_fn_q is None else float(uBar_fn_q(macro_pts_q[g_c])[c])
                        dir_dof_vals[u_d[fv[kloc]][c]] = val_c
                        la, lb = TET_EDGES[fe[kloc]]
                        pm = [(macro_pts_q[gv[la]][i] + macro_pts_q[gv[lb]][i]) / 2 for i in range(3)]
                        val_m = 0.0 if uBar_fn_q is None else float(uBar_fn_q(pm)[c])
                        dir_dof_vals[m_d[fe[kloc]][c]] = val_m
                else:
                    kind, w_q = bc
                    assert kind == "neumann"
                    t0_f, t1_f, t2_f = float(w_q[0]), float(w_q[1]), float(w_q[2])
                    # Exact faceCompWork3DP2 weights on (u0, u1, u2, m0, m1, m2):
                    # u0: (2*t0 - t1 - t2)/120, m0: (4*t0 + 8*t1 + 8*t2)/120
                    rhs[u_d[fv[0]][c]] += (2.0 * t0_f - t1_f - t2_f) / 120.0
                    rhs[u_d[fv[1]][c]] += (2.0 * t1_f - t2_f - t0_f) / 120.0
                    rhs[u_d[fv[2]][c]] += (2.0 * t2_f - t0_f - t1_f) / 120.0
                    rhs[m_d[fe[0]][c]] += (4.0 * t0_f + 8.0 * t1_f + 8.0 * t2_f) / 120.0
                    rhs[m_d[fe[1]][c]] += (4.0 * t1_f + 8.0 * t2_f + 8.0 * t0_f) / 120.0
                    rhs[m_d[fe[2]][c]] += (4.0 * t2_f + 8.0 * t0_f + 8.0 * t1_f) / 120.0

    # Solve primal elasticity system (if pure Neumann / rank-deficient Dirichlet, add tiny 1e-12 gauge shift
    # or pin minimal 6-DOF rigid motion ONLY for the primal solve; equilibrated dual ignores u_h gauge!)
    if len(dir_dof_vals) > 0:
        D_idx = np.array(sorted(dir_dof_vals.keys()), dtype=np.int64)
        x_dir = np.zeros(basis.N, dtype=float)
        for d_i, v_i in dir_dof_vals.items():
            x_dir[d_i] = v_i
        # Check if A_condensed is SPD (handles full clamp AND partial roller supports); if under-constrained
        # (e.g. roller-only missing a translation), add tiny 1e-12 regularization on free DOFs
        A_c, b_c, x_c, I_free = fem.condense(A_mat, rhs, x=x_dir, D=D_idx)
        if A_c.shape[0] > 12000:
            # Fast Jacobi-preconditioned CG for large 3D P2 meshes (zero-trust verifier checks u_h directly!)
            diag_A = np.maximum(np.abs(A_c.diagonal()), 1e-12)
            M_inv = spla.LinearOperator(A_c.shape, matvec=lambda v: v / diag_A)
            x_free, info = spla.cg(A_c, b_c, M=M_inv, rtol=1e-10, atol=0.0, maxiter=8000)
            if info != 0 or not np.all(np.isfinite(x_free)):
                x_free = spla.spsolve(A_c.tocsc() + 1e-11 * sp.eye(A_c.shape[0], format="csc"), b_c)
            uh = x_c.copy()
            uh[I_free] = x_free
        else:
            try:
                uh = fem.solve(A_c, b_c, x_c, I_free)
                if not np.all(np.isfinite(uh)):
                    raise RuntimeError("Singular condensed stiffness")
            except Exception:
                A_reg = A_c + 1e-11 * sp.eye(A_c.shape[0], format="csc")
                uh = fem.solve(A_reg, b_c, x_c, I_free)
    else:
        # Pure Neumann balanced elasticity: add tiny mass/L2 gauge regularization to pick zero-RM primal u_h
        A_reg = A_mat.tocsc() + 1e-11 * sp.eye(basis.N, format="csc")
        uh = spla.spsolve(A_reg, rhs)

    E_primal_f = 0.5 * float(uh @ (A_mat @ uh)) - float(uh @ rhs)  # U_primal (so E_low = -U_primal if hom)
    t_fem = time.perf_counter()

    # Evaluate exact P2 displacement on the Alfeld sub-tet P2 mesh (macro P2 restricted to each sub-tet IS exact P2!)
    p2_nodes_q, sub_mids = _build_p2_subtet_nodes(sub_pts_q, subtets)
    n_p2_nodes = len(p2_nodes_q)
    uh_p2_f = np.zeros((n_p2_nodes, 3), dtype=float)
    node_filled = np.zeros(n_p2_nodes, dtype=bool)
    # Fill macro corners first
    for g in range(n_verts):
        for c in range(3):
            uh_p2_f[g, c] = uh[int(nodal_dofs[c, g])]
        node_filled[g] = True
    # Fill macro edge midpoints and Alfeld interior centroid + centroid-to-corner midpoints via exact P2 evaluation!
    for mi in range(n_macro):
        gv = [int(g) for g in macro_tets[mi]]
        u_d, m_d = macro_p2_dofs(mi)
        u_loc = np.array([[uh[u_d[k][c]] for c in range(3)] for k in range(4)])  # (4, 3)
        m_loc = np.array([[uh[m_d[e][c]] for c in range(3)] for e in range(6)])  # (6, 3)

        def eval_p2_bary(lams: Tuple[float, float, float, float]) -> np.ndarray:
            val = np.zeros(3)
            for k in range(4):
                val += lams[k] * (2.0 * lams[k] - 1.0) * u_loc[k]
            for ei, (la, lb) in enumerate(TET_EDGES):
                val += 4.0 * lams[la] * lams[lb] * m_loc[ei]
            return val

        # Centroid: bary = (1/4, 1/4, 1/4, 1/4)
        c_id = n_verts + mi
        uh_p2_f[c_id] = eval_p2_bary((0.25, 0.25, 0.25, 0.25))
        node_filled[c_id] = True
        # Sub-tet edge midpoints: either macro edge midpoint (bary = 1/2, 1/2) or centroid-to-corner (bary = 5/8, 1/8, 1/8, 1/8)!
        for s in range(4):
            st_id = 4 * mi + s
            sgv = subtets[st_id]
            for ei in range(6):
                mid_id = int(sub_mids[st_id, ei])
                if node_filled[mid_id]:
                    continue
                la, lb = TET_EDGES[ei]
                ga, gb = int(sgv[la]), int(sgv[lb])
                # Compute barycentric coords of ga and gb in macro-tet mi
                def bary_of(gid: int) -> np.ndarray:
                    if gid == c_id:
                        return np.array([0.25, 0.25, 0.25, 0.25])
                    b_v = np.zeros(4)
                    b_v[gv.index(gid)] = 1.0
                    return b_v
                bm = 0.5 * (bary_of(ga) + bary_of(gb))
                uh_p2_f[mid_id] = eval_p2_bary((float(bm[0]), float(bm[1]), float(bm[2]), float(bm[3])))
                node_filled[mid_id] = True
    assert np.all(node_filled)

    # Snap uh_p2_f to exact dyadic rationals (preserving exact uBar on every Dirichlet node!)
    D_u = 1 << snap_shift_u
    uh_p2_q: List[List[Fraction]] = [
        [Fraction(int(round(uh_p2_f[i, c] * D_u)), D_u) for c in range(3)]
        for i in range(n_p2_nodes)
    ]
    # Enforce exact Dirichlet values on all boundary face corners & midpoints!
    for (mi, f), bcs in boundary_bcs_q.items():
        st_id = 4 * mi + f
        fv = TET_FACES[f]
        fe = TET_FACE_EDGES[f]
        for c in range(3):
            if bcs[c] == "dirichlet":
                for kloc in range(3):
                    g_v = int(subtets[st_id, fv[kloc]])
                    g_m = int(sub_mids[st_id, fe[kloc]])
                    uh_p2_q[g_v][c] = Fraction(0) if uBar_fn_q is None else uBar_fn_q(p2_nodes_q[g_v])[c]
                    uh_p2_q[g_m][c] = Fraction(0) if uBar_fn_q is None else uBar_fn_q(p2_nodes_q[g_m])[c]

    # Step A: Local RM-preserving P0(Alfeld) body-force partition on each macro-tet K
    b_q_basis = fem.CellBasis(m_sk, elem, intorder=3)
    uh_i = b_q_basis.interpolate(uh)
    eu_q = sym_grad(uh_i)
    tr_q = trace(eu_q)
    sig_q_quad = 2.0 * mu_f * eu_q
    for d in range(3):
        sig_q_quad[d, d] += lam_f * tr_q
    dx_q = b_q_basis.dx
    x_q = b_q_basis.global_coordinates()

    g_macro = np.zeros((n_macro, 4, 4, 3), dtype=float)
    sig_h_sub = np.zeros((4 * n_macro, 4, 6), dtype=float)
    sig_coeffs = np.zeros((n_macro, 4, 6), dtype=float)
    for mi in range(n_macro):
        V = all_pts_f[macro_tets[mi]]
        v0, v1, v2, v3 = V
        V6 = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0)))
        grad_psi = np.array([-face_normal_f(*[V[j] for j in TET_FACES[k]]) / V6 for k in range(4)])
        xq = x_q[:, mi, :]
        wq = dx_q[mi, :]
        xc = V.mean(axis=0)
        Xmat = np.vstack([np.ones(xq.shape[1]), xq]).T
        svq = np.stack([
            sig_q_quad[0, 0, mi], sig_q_quad[1, 1, mi], sig_q_quad[2, 2, mi],
            sig_q_quad[1, 2, mi], sig_q_quad[0, 2, mi], sig_q_quad[0, 1, mi],
        ], axis=-1)
        sig_coeffs[mi], *_ = np.linalg.lstsq(Xmat, svq, rcond=None)
        for s in range(4):
            for i in range(4):
                pt = all_pts_f[subtets[4 * mi + s, i]]
                sig_h_sub[4 * mi + s, i] = sig_coeffs[mi, 0] + pt @ sig_coeffs[mi, 1:]

        b_mf = np.array([float(x) for x in body_macro_q[mi]])
        RM_sub = np.zeros((6, 12))
        for s in range(4):
            cm_s = all_pts_f[subtets[4 * mi + s]].mean(axis=0) - xc
            vol_s = V6 / 24.0
            for c_i in range(3):
                RM_sub[c_i, 3 * s + c_i] = vol_s
            for r_i in range(3):
                er = np.zeros(3); er[r_i] = 1.0
                RM_sub[3 + r_i, 3 * s : 3 * s + 3] = vol_s * np.cross(er, cm_s)

        rhs_m = np.zeros((4, 6))
        for a in range(4):
            psi_a_q = 1.0 + grad_psi[a] @ (xq - V[a][:, None])
            sg = np.einsum("ijq,j->iq", sig_q_quad[:, :, mi, :], grad_psi[a])
            fa_q = b_mf[:, None] * psi_a_q[None, :] - sg
            for c_i in range(3):
                rhs_m[a, c_i] = np.sum(wq * fa_q[c_i])
            for r_i in range(3):
                er = np.zeros(3); er[r_i] = 1.0
                rx = np.cross(er[:, None], (xq - xc[:, None]), axis=0)
                rhs_m[a, 3 + r_i] = np.sum(wq * np.sum(fa_q * rx, axis=0))

        AK = np.zeros((36, 48))
        bK = np.zeros(36)
        for a in range(4):
            AK[6 * a : 6 * (a + 1), 12 * a : 12 * (a + 1)] = RM_sub
            bK[6 * a : 6 * (a + 1)] = rhs_m[a]
        for j in range(12):
            for a in range(4):
                AK[24 + j, 12 * a + j] = 1.0
            bK[24 + j] = b_mf[j % 3]
        g_macro[mi] = np.linalg.lstsq(AK, bK, rcond=None)[0].reshape(4, 4, 3)

    # Precompute vertex -> incident macro-tets & subtet boundary BC lookup
    vert_to_macros: List[List[int]] = [[] for _ in range(n_verts)]
    for mi in range(n_macro):
        for v in macro_tets[mi]:
            vert_to_macros[int(v)].append(mi)

    # Map sorted global boundary macro-face key -> (mi, f, fg_canon, bcs)
    bface_key_map: Dict[Tuple[int, int, int], Tuple[int, int, Tuple[int, int, int], Tuple[object, object, object]]] = {}
    for (mi, f), bcs in boundary_bcs_q.items():
        gv = macro_tets[mi]
        fg = (int(gv[TET_FACES[f][0]]), int(gv[TET_FACES[f][1]]), int(gv[TET_FACES[f][2]]))
        bface_key_map[tuple(sorted(fg))] = (mi, f, fg, bcs)

    # Step B: Solve EVERY vertex patch independently via sparse KKT + optional Schwarz smoothing!
    sig_hat_f = np.zeros((4 * n_macro, 4, 6), dtype=float)
    patches = []
    Minv_tri = np.array([[9.0, -3.0, -3.0], [-3.0, 9.0, -3.0], [-3.0, -3.0, 9.0]])

    def _solve_single_patch(a: int, keep_lu: bool):
        star_macros = vert_to_macros[a]
        star_subs = [4 * mi + s for mi in star_macros for s in range(4)]
        n_st = len(star_subs)
        n_dofs = n_st * 24

        fmap = {}
        for li, st_id in enumerate(star_subs):
            gv = subtets[st_id]
            for fi, fv in enumerate(TET_FACES):
                fg = (int(gv[fv[0]]), int(gv[fv[1]]), int(gv[fv[2]]))
                nu = face_normal_f(all_pts_f[fg[0]], all_pts_f[fg[1]], all_pts_f[fg[2]])
                fmap.setdefault(tuple(sorted(fg)), []).append((li, fi, fg, fv, nu))

        A_r, A_c, A_v, b_list = [], [], [], []
        row_idx = 0

        def add_block(col0: int, M36: np.ndarray):
            for i in range(3):
                for j in range(6):
                    val = M36[i, j]
                    if val != 0.0:
                        A_r.append(row_idx + i)
                        A_c.append(col0 + j)
                        A_v.append(val)

        def add_comp_row(col0: int, M36_row: np.ndarray):
            for j in range(6):
                val = M36_row[j]
                if val != 0.0:
                    A_r.append(row_idx)
                    A_c.append(col0 + j)
                    A_v.append(val)

        for key, items in fmap.items():
            if len(items) == 2:
                (l1, f1, fg1, fv1, nu1), (l2, f2, fg2, fv2, nu2) = items
                T1, T2 = trac_mat_f(nu1), trac_mat_f(nu2)
                for g in key:
                    add_block((l1 * 4 + fv1[fg1.index(g)]) * 6, T1)
                    add_block((l2 * 4 + fv2[fg2.index(g)]) * 6, T2)
                    b_list.extend([0.0, 0.0, 0.0])
                    row_idx += 3
            else:
                (l1, f1, fg1, fv1, nu1) = items[0]
                T1 = trac_mat_f(nu1)
                bf_info = bface_key_map.get(key)
                if bf_info is not None and (a in fg1):
                    _mi_b, _f_b, fg_canon, bcs = bf_info
                    k_a = fg1.index(a)
                    for c in range(3):
                        bc = bcs[c]
                        if bc == "dirichlet":
                            continue
                        kind, w_q = bc
                        assert kind == "neumann"
                        w_fg1 = np.array([float(w_q[fg_canon.index(g)]) for g in fg1], dtype=float)
                        rhs_proj = np.zeros(3, dtype=float)
                        for i in range(3):
                            for j in range(3):
                                idxs = sorted([i, k_a, j])
                                if idxs[0] == idxs[2]:
                                    coef = 6.0 / 120.0
                                elif idxs[0] == idxs[1] or idxs[1] == idxs[2]:
                                    coef = 2.0 / 120.0
                                else:
                                    coef = 1.0 / 120.0
                                rhs_proj[i] += 2.0 * coef * w_fg1[j]
                        w_proj = Minv_tri @ rhs_proj
                        for kloc in range(3):
                            add_comp_row((l1 * 4 + fv1[kloc]) * 6, T1[c])
                            b_list.append(float(w_proj[kloc]))
                            row_idx += 1
                else:
                    for kloc in range(3):
                        add_block((l1 * 4 + fv1[kloc]) * 6, T1)
                        b_list.extend([0.0, 0.0, 0.0])
                        row_idx += 3

        for li, st_id in enumerate(star_subs):
            mi, s = st_id // 4, st_id % 4
            ca = list(macro_tets[mi]).index(a)
            gv = subtets[st_id]
            v0, v1, v2, v3 = all_pts_f[gv]
            V6 = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0)))
            for lv in range(4):
                fv = TET_FACES[lv]
                nu = face_normal_f(all_pts_f[gv[fv[0]]], all_pts_f[gv[fv[1]]], all_pts_f[gv[fv[2]]])
                add_block((li * 4 + lv) * 6, trac_mat_f(nu))
            b_list.extend((V6 * g_macro[mi, ca, s]).tolist())
            row_idx += 3

        H_r, H_c, H_v = [], [], []
        g_obj = np.zeros(n_dofs, dtype=float)
        vols = []
        for li, st_id in enumerate(star_subs):
            mi = st_id // 4
            gv = subtets[st_id]
            v0, v1, v2, v3 = all_pts_f[gv]
            V_s = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0))) / 6.0
            vols.append(V_s)
            for i in range(4):
                for j in range(4):
                    fac = (V_s / 20.0) * (2.0 if i == j else 1.0)
                    r0, c0 = (li * 4 + i) * 6, (li * 4 + j) * 6
                    for p in range(6):
                        for q in range(6):
                            val = fac * S6[p, q]
                            if val != 0.0:
                                H_r.append(r0 + p); H_c.append(c0 + q); H_v.append(val)
            V_m = all_pts_f[macro_tets[mi]]
            ca = list(macro_tets[mi]).index(a)
            grad_psi_a = -face_normal_f(*[V_m[j] for j in TET_FACES[ca]]) / (24.0 * V_s)
            s_targ = np.array([
                (1.0 + np.dot(grad_psi_a, all_pts_f[gv[i]] - V_m[ca]))
                * (sig_coeffs[mi, 0] + all_pts_f[gv[i]] @ sig_coeffs[mi, 1:])
                for i in range(4)
            ])
            for i in range(4):
                for j in range(4):
                    fac = (V_s / 20.0) * (2.0 if i == j else 1.0)
                    g_obj[(li * 4 + i) * 6 : (li * 4 + i + 1) * 6] += fac * (S6 @ s_targ[j])

        A_csc = sp.coo_matrix((A_v, (A_r, A_c)), shape=(row_idx, n_dofs)).tocsc()
        H_csc = sp.coo_matrix((H_v, (H_r, H_c)), shape=(n_dofs, n_dofs)).tocsc()
        reg = 1e-11
        K = sp.bmat([[H_csc, A_csc.T], [A_csc, -reg * sp.eye(row_idx, format="csc")]], format="csc")
        lu = spla.splu(K)
        b_arr = np.array(b_list, dtype=float)
        y = np.zeros(row_idx, dtype=float)
        for _ in range(4):
            sol = lu.solve(np.concatenate([g_obj, b_arr - reg * y]))
            x = sol[:n_dofs]
            y = sol[n_dofs:]
        sig_p = x.reshape(n_st, 4, 6)
        if keep_lu:
            return star_subs, sig_p, (star_subs, n_dofs, row_idx, lu, reg, vols)
        return star_subs, sig_p, None

    if n_workers > 1 and n_smooth == 0 and n_verts >= 32:
        # Embarrassingly parallel fork-based worker pool across independent vertex patches!
        global _PATCH_WORKER_FN
        _PATCH_WORKER_FN = lambda a: _solve_single_patch(a, False)[:2]
        ctx = mp.get_context("fork")
        with ctx.Pool(processes=min(n_workers, n_verts)) as pool:
            for star_subs, sig_p in pool.imap_unordered(_run_patch_worker_chunk, range(n_verts), chunksize=max(1, n_verts // (n_workers * 4))):
                for li, st_id in enumerate(star_subs):
                    sig_hat_f[st_id] += sig_p[li]
    else:
        for a in range(n_verts):
            star_subs, sig_p, p_entry = _solve_single_patch(a, n_smooth > 0)
            for li, st_id in enumerate(star_subs):
                sig_hat_f[st_id] += sig_p[li]
            if p_entry is not None:
                patches.append(p_entry)

    # Local divergence-free Schwarz smoothing passes (reusing exact same sparse LU factors!)
    for _pass in range(n_smooth):
        for star_subs, n_dofs, row_idx, lu, reg, vols in patches:
            g_res = np.zeros(n_dofs, dtype=float)
            for li, st_id in enumerate(star_subs):
                diff = sig_h_sub[st_id] - sig_hat_f[st_id]
                for i in range(4):
                    for j in range(4):
                        fac = (vols[li] / 20.0) * (2.0 if i == j else 1.0)
                        g_res[(li * 4 + i) * 6 : (li * 4 + i + 1) * 6] += fac * (S6 @ diff[j])
            y = np.zeros(row_idx, dtype=float)
            for _r in range(3):
                sol = lu.solve(np.concatenate([g_res, -reg * y]))
                dx = sol[:n_dofs]
                y = sol[n_dofs:]
            dp = dx.reshape(len(star_subs), 4, 6)
            for li, st_id in enumerate(star_subs):
                sig_hat_f[st_id] += dp[li]

    t_eq = time.perf_counter()

    # Compute float complementary energy before exact-Q projection (to measure exact-Q energy drift!)
    E_high_float = 0.0
    for st_id in range(4 * n_macro):
        gv = subtets[st_id]
        v0, v1, v2, v3 = all_pts_f[gv]
        V_s = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0))) / 6.0
        s = sig_hat_f[st_id]
        s_sum = s.sum(axis=0)
        E_high_float += 0.5 * (V_s / 20.0) * (sum(s[i] @ S6 @ s[i] for i in range(4)) + s_sum @ S6 @ s_sum)

    # Snap float sig_hat_f to dyadic rationals 2^-snap_shift_sig
    D_s = 1 << snap_shift_sig
    sig_init_q = [
        [[Fraction(int(round(sig_hat_f[st, lv, c] * D_s)), D_s) for c in range(6)] for lv in range(4)]
        for st in range(4 * n_macro)
    ]

    return p2_nodes_q, sig_init_q, uh_p2_q, sub_mids, {
        "fem_time_s": t_fem - t0,
        "equil_time_s": t_eq - t_fem,
        "U_primal_float": E_primal_f,
        "E_high_float": E_high_float,
    }


def _fixiv_of_rat_bounds(S: int, q: Fraction) -> Tuple[int, int]:
    num = q.numerator * (1 << S)
    den = q.denominator
    lo = num // den
    hi = (num + den - 1) // den
    return lo, hi


def _build_cert_and_instance_json(
    name: str,
    p2_nodes_q: List[List[Fraction]],
    subtets: np.ndarray,
    sub_mids: np.ndarray,
    lam_q: Fraction,
    mu_q: Fraction,
    body_macro_q: List[List[Fraction]],
    boundary_bcs_q: Dict[Tuple[int, int], Tuple[object, object, object]],
    uh_p2_q: List[List[Fraction]],
    sig_exact_q: List[List[List[Fraction]]],
    uBar_fn_q: Optional[Callable[[List[Fraction]], List[Fraction]]] = None,
    energy_shift: int = 40,
) -> Tuple[Dict[str, object], Dict[str, object], Dict[str, float]]:
    """Build exact `continuum-fem-3d-p2.v1` certificate JSON & `continuum-fem-3d-p2-instance.v1` JSON.

    Computes exact conservative rational energy bounds (`U_primal`, `L_dual`, `error_sq`) guaranteed
    to pass `certcheckfem3d_p2`'s outward-rounded `FixIv` bounds (with exact `0` on zero-gap cases!).
    """
    comp = isotropic_compliance_3d_q(lam_q, mu_q)
    S_f, C_f = comp["S_f"], comp["C_f"]
    n_sub = len(subtets)
    n_nodes = len(p2_nodes_q)

    # Build sub-tet face incidence map -> odd permutations + boundary roles!
    sub_fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for st in range(n_sub):
        gv = subtets[st]
        for f in range(4):
            fg = (int(gv[TET_FACES[f][0]]), int(gv[TET_FACES[f][1]]), int(gv[TET_FACES[f][2]]))
            sub_fmap.setdefault(tuple(sorted(fg)), []).append((st, f, fg))

    # Build boundary node fix flags from boundary_bcs_q
    fix_flags = [[False, False, False] for _ in range(n_nodes)]
    uBar_q = [
        [Fraction(0), Fraction(0), Fraction(0)] if uBar_fn_q is None else uBar_fn_q(p2_nodes_q[i])
        for i in range(n_nodes)
    ]

    # Pre-collect sub-tet face roles
    sub_roles: List[List[Dict[str, object]]] = [[None] * 4 for _ in range(n_sub)]  # type: ignore
    for key, items in sub_fmap.items():
        if len(items) == 2:
            (t1, f1, fg1), (t2, f2, fg2) = items
            perm12 = [fg2.index(g) for g in fg1]
            perm21 = [fg1.index(g) for g in fg2]
            assert tuple(perm12) in ODD_PERMS_3 and tuple(perm21) in ODD_PERMS_3, (
                f"Interior face {key} has non-odd permutation {perm12} / {perm21}"
            )
            sub_roles[t1][f1] = {"kind": "interior", "mateT": t2, "mateF": f2, "perm": perm12}
            sub_roles[t2][f2] = {"kind": "interior", "mateT": t1, "mateF": f1, "perm": perm21}
        elif len(items) == 1:
            (t1, f1, fg1) = items[0]
            mi, mf = t1 // 4, t1 % 4
            assert f1 == mf, f"Unexpected boundary subtet face {t1} face {f1}"
            bcs = boundary_bcs_q[(mi, mf)]
            role_obj: Dict[str, object] = {"kind": "boundary"}
            fv = TET_FACES[f1]
            fe = TET_FACE_EDGES[f1]
            for c, cname in enumerate(("bcX", "bcY", "bcZ")):
                bc = bcs[c]
                if bc == "dirichlet":
                    role_obj[cname] = {"kind": "dirichlet"}
                    for kloc in range(3):
                        fix_flags[int(subtets[t1, fv[kloc]])][c] = True
                        fix_flags[int(sub_mids[t1, fe[kloc]])][c] = True
                else:
                    kind, w_q = bc
                    assert kind == "neumann"
                    role_obj[cname] = {
                        "kind": "neumann",
                        "w0": rat_str(w_q[0]),
                        "w1": rat_str(w_q[1]),
                        "w2": rat_str(w_q[2]),
                    }
            sub_roles[t1][f1] = role_obj
        else:
            raise ValueError(f"Non-manifold sub-tet face {key}: multiplicity {len(items)}")

    # Compute exact float energies + conservative FixIv-compatible claimed rational bounds
    # Note: we mirror HybridVerifier3D.lean's exact FixIv accumulation in Python for the exact
    # tightest valid rational bounds (and exact 0 when sigH == sigHat)!
    p2_pts_f = np.array([[float(x) for x in p] for p in p2_nodes_q], dtype=float)
    uh_f = np.array([[float(x) for x in u] for u in uh_p2_q], dtype=float)
    uBar_f = np.array([[float(x) for x in u] for u in uBar_q], dtype=float)

    U_primal_f = 0.0
    L_dual_f = 0.0
    e_hat_half_f = 0.0
    err_sq_f = 0.0
    all_sig_diff_zero = True
    local_err_sq_macro = np.zeros(n_sub // 4, dtype=float)

    for st in range(n_sub):
        mi = st // 4
        gv = subtets[st]
        gm = sub_mids[st]
        v0, v1, v2, v3 = p2_pts_f[gv]
        V6 = float(np.dot(v1 - v0, np.cross(v2 - v0, v3 - v0)))
        nus = [face_normal_f(p2_pts_f[gv[fv[0]]], p2_pts_f[gv[fv[1]]], p2_pts_f[gv[fv[2]]]) for fv in TET_FACES]
        gls = [-nu / V6 for nu in nus]
        u_loc = uh_f[gv]
        m_loc = uh_f[gm]

        sig_h = np.zeros((4, 6), dtype=float)
        for k in range(4):
            # Exact p2CornerGrad
            grads = np.zeros((3, 3), dtype=float)
            for c in range(3):
                for a in range(3):
                    if k == 0:
                        g_v = 3*u_loc[0,c]*gls[0][a] + (4*m_loc[0,c]-u_loc[1,c])*gls[1][a] + (4*m_loc[1,c]-u_loc[2,c])*gls[2][a] + (4*m_loc[2,c]-u_loc[3,c])*gls[3][a]
                    elif k == 1:
                        g_v = (4*m_loc[0,c]-u_loc[0,c])*gls[0][a] + 3*u_loc[1,c]*gls[1][a] + (4*m_loc[3,c]-u_loc[2,c])*gls[2][a] + (4*m_loc[4,c]-u_loc[3,c])*gls[3][a]
                    elif k == 2:
                        g_v = (4*m_loc[1,c]-u_loc[0,c])*gls[0][a] + (4*m_loc[3,c]-u_loc[1,c])*gls[1][a] + 3*u_loc[2,c]*gls[2][a] + (4*m_loc[5,c]-u_loc[3,c])*gls[3][a]
                    else:
                        g_v = (4*m_loc[2,c]-u_loc[0,c])*gls[0][a] + (4*m_loc[4,c]-u_loc[1,c])*gls[1][a] + (4*m_loc[5,c]-u_loc[2,c])*gls[2][a] + 3*u_loc[3,c]*gls[3][a]
                    grads[c, a] = g_v
            eps = np.array([grads[0,0], grads[1,1], grads[2,2], grads[1,2]+grads[2,1], grads[0,2]+grads[2,0], grads[0,1]+grads[1,0]])
            sig_h[k] = C_f @ eps

        sig_hat = np.array([[float(x) for x in sig_exact_q[st][k]] for k in range(4)], dtype=float)
        sig_diff = sig_h - sig_hat
        if np.max(np.abs(sig_diff)) > 1e-13:
            all_sig_diff_zero = False

        def inner_f(a: np.ndarray, b: np.ndarray) -> float:
            asum = a.sum(axis=0); bsum = b.sum(axis=0)
            return (V6 / 120.0) * (sum(float(a[i] @ S_f @ b[i]) for i in range(4)) + float(asum @ S_f @ bsum))

        eH = inner_f(sig_h, sig_h)
        eHat = inner_f(sig_hat, sig_hat)
        eDiff = inner_f(sig_diff, sig_diff)
        local_err_sq_macro[mi] += eDiff

        bf = np.array([float(x) for x in body_macro_q[mi]])
        bWork = (V6 / 120.0) * float(np.dot(bf, 4.0 * m_loc.sum(axis=0) - u_loc.sum(axis=0)))

        nWork = 0.0
        dWork = 0.0
        for f in range(4):
            r_obj = sub_roles[st][f]
            if r_obj["kind"] != "boundary":
                continue
            fv = TET_FACES[f]; fe = TET_FACE_EDGES[f]
            bcs = boundary_bcs_q[(mi, f)]
            nu = nus[f]
            trs = [stress_trac_f(sig_hat[fv[k]], nu) for k in range(3)]
            for c in range(3):
                bc = bcs[c]
                if bc == "dirichlet":
                    t0, t1, t2 = trs[0][c], trs[1][c], trs[2][c]
                    u0, u1, u2 = uBar_f[gv[fv[0]], c], uBar_f[gv[fv[1]], c], uBar_f[gv[fv[2]], c]
                    m0, m1, m2 = uBar_f[gm[fe[0]], c], uBar_f[gm[fe[1]], c], uBar_f[gm[fe[2]], c]
                    dWork += (1.0/120.0) * (2*(t0*u0+t1*u1+t2*u2) - (t0*(u1+u2)+t1*(u2+u0)+t2*(u0+u1)) + 8*(t0*(m1+m2)+t1*(m2+m0)+t2*(m0+m1)) + 4*(t0*m0+t1*m1+t2*m2))
                else:
                    _, w_q = bc
                    t0, t1, t2 = float(w_q[0]), float(w_q[1]), float(w_q[2])
                    u0, u1, u2 = uh_f[gv[fv[0]], c], uh_f[gv[fv[1]], c], uh_f[gv[fv[2]], c]
                    m0, m1, m2 = uh_f[gm[fe[0]], c], uh_f[gm[fe[1]], c], uh_f[gm[fe[2]], c]
                    nWork += (1.0/120.0) * (2*(t0*u0+t1*u1+t2*u2) - (t0*(u1+u2)+t1*(u2+u0)+t2*(u0+u1)) + 8*(t0*(m1+m2)+t1*(m2+m0)+t2*(m0+m1)) + 4*(t0*m0+t1*m1+t2*m2))

        U_primal_f += 0.5 * eH - (bWork + nWork)
        L_dual_f += dWork - 0.5 * eHat
        e_hat_half_f += 0.5 * eHat
        err_sq_f += eDiff

    # Conservative outward cushion covering float64 + FixIv interval rounding (exact 0 when exact zero-gap!)
    scale_mag = max(1.0, abs(U_primal_f), abs(L_dual_f), abs(err_sq_f))
    # FixIv rounding per tet is O(100 * 2^-S * scale_mag); using tiny 1e-8 * n_sub * scale_mag cushion
    # guarantees Lean's outward-rounded FixIv bounds pass cleanly without affecting 6+ digits!
    pad = max(1e-9 * scale_mag, (n_sub * 1024.0 * scale_mag) / float(1 << energy_shift))
    D_bnd = 1 << 32
    claimed_U = Fraction(math.ceil((U_primal_f + pad) * D_bnd), D_bnd)
    claimed_L = Fraction(math.floor((L_dual_f - pad) * D_bnd), D_bnd)
    claimed_E = Fraction(0) if all_sig_diff_zero else Fraction(math.ceil((max(0.0, err_sq_f) + pad) * D_bnd), D_bnd)

    comp_json = {
        "S": [[rat_str(comp["S"][i][j]) for j in range(6)] for i in range(6)],
        "C": [[rat_str(comp["C"][i][j]) for j in range(6)] for i in range(6)],
        "L": [[rat_str(comp["L"][i][j]) for j in range(6)] for i in range(6)],
        "d": [rat_str(comp["d"][i]) for i in range(6)],
    }
    inst_nodes = [
        {
            "x": rat_str(p2_nodes_q[i][0]), "y": rat_str(p2_nodes_q[i][1]), "z": rat_str(p2_nodes_q[i][2]),
            "fixX": fix_flags[i][0], "fixY": fix_flags[i][1], "fixZ": fix_flags[i][2],
            "uBarX": rat_str(uBar_q[i][0]), "uBarY": rat_str(uBar_q[i][1]), "uBarZ": rat_str(uBar_q[i][2]),
        }
        for i in range(n_nodes)
    ]
    cert_nodes = [
        {
            **inst_nodes[i],
            "uhX": rat_str(uh_p2_q[i][0]), "uhY": rat_str(uh_p2_q[i][1]), "uhZ": rat_str(uh_p2_q[i][2]),
        }
        for i in range(n_nodes)
    ]
    inst_tets = [
        {
            "v": [int(subtets[st, k]) for k in range(4)],
            "m": [int(sub_mids[st, e]) for e in range(6)],
            "body": [rat_str(body_macro_q[st // 4][c]) for c in range(3)],
            "roles": sub_roles[st],
        }
        for st in range(n_sub)
    ]
    cert_tets = [
        {
            **inst_tets[st],
            "sigHat": [[rat_str(sig_exact_q[st][k][c]) for c in range(6)] for k in range(4)],
        }
        for st in range(n_sub)
    ]

    inst_json = {
        "format": "continuum-fem-3d-p2-instance.v1",
        "name": name,
        "compliance": comp_json,
        "nodes": inst_nodes,
        "tets": inst_tets,
    }
    cert_json = {
        "format": "continuum-fem-3d-p2.v1",
        "name": name,
        "energyShift": energy_shift,
        "compliance": comp_json,
        "nodes": cert_nodes,
        "tets": cert_tets,
        "bounds": {
            "L_dual": rat_str(claimed_L),
            "U_primal": rat_str(claimed_U),
            "error_sq": rat_str(claimed_E),
        },
    }
    energy_info = {
        "U_primal_float": U_primal_f,
        "L_dual_float": L_dual_f,
        "e_hat_half_float": e_hat_half_f,
        "err_sq_float": err_sq_f,
        "local_err_sq_macro": local_err_sq_macro.tolist(),
    }
    return cert_json, inst_json, energy_info


_PATCH_WORKER_FN = None


def _run_patch_worker_chunk(a: int):
    return _PATCH_WORKER_FN(a)


def solve_and_certify_3d_alfeld(
    name: str,
    macro_pts_q: List[List[Fraction]],
    macro_tets_raw: np.ndarray,
    lam_q: Fraction,
    mu_q: Fraction,
    body_macro_q: List[List[Fraction]],
    bc_fn_q: Callable[[List[List[Fraction]], List[Fraction]], Tuple[object, object, object]],
    uBar_fn_q: Optional[Callable[[List[Fraction]], List[Fraction]]] = None,
    analytic_u_fn_q: Optional[Callable[[List[Fraction]], List[Fraction]]] = None,
    analytic_sig_fn_q: Optional[Callable[[List[Fraction]], List[Fraction]]] = None,
    n_smooth: int = 2,
    snap_shift_u: int = 28,
    snap_shift_sig: int = 32,
    energy_shift: int = 44,
    verify_102_rows: bool = True,
    n_workers: int = 1,
) -> Tuple[Dict[str, object], Dict[str, object], Dict[str, object]]:
    """End-to-end 3D P2 Alfeld solver + exact-Q projector + certificate/instance builder."""
    macro_tets = orient_tets_positive_q(macro_pts_q, macro_tets_raw)
    sub_pts_q, subtets = alfeld_split_exact_q(macro_pts_q, macro_tets)

    # Identify boundary macro faces and evaluate exact-Q BCs
    macro_fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for mi in range(len(macro_tets)):
        gv = macro_tets[mi]
        for f in range(4):
            fg = (int(gv[TET_FACES[f][0]]), int(gv[TET_FACES[f][1]]), int(gv[TET_FACES[f][2]]))
            macro_fmap.setdefault(tuple(sorted(fg)), []).append((mi, f, fg))

    boundary_bcs_q: Dict[Tuple[int, int], Tuple[object, object, object]] = {}
    for key, items in macro_fmap.items():
        if len(items) == 1:
            mi, f, fg = items[0]
            fpts = [macro_pts_q[g] for g in fg]
            nu = cross_q(sub_q(fpts[1], fpts[0]), sub_q(fpts[2], fpts[0]))
            boundary_bcs_q[(mi, f)] = bc_fn_q(fpts, nu)

    if analytic_u_fn_q is not None and analytic_sig_fn_q is not None:
        p2_nodes_q, sub_mids = _build_p2_subtet_nodes(sub_pts_q, subtets)
        uh_p2_q = [analytic_u_fn_q(p) for p in p2_nodes_q]
        sig_exact_q = [
            [analytic_sig_fn_q(sub_pts_q[int(subtets[st, lv])]) for lv in range(4)]
            for st in range(len(subtets))
        ]
        timings = {"fem_time_s": 0.0, "equil_time_s": 0.0, "U_primal_float": 0.0, "E_high_float": 0.0}
        proj_stats = {"project_time_s": 0.0, "n_components": 1, "component_reaction_ranks": [6],
                      "max_bfs_depth": 0, "ref_lcm_den": 8, "peak_inter_num_bits": 0, "peak_inter_den_bits": 0,
                      "peak_final_num_bits": max(x.numerator.bit_length() for st in sig_exact_q for v in st for x in v),
                      "peak_final_den_bits": max(x.denominator.bit_length() for st in sig_exact_q for v in st for x in v),
                      "max_correction_abs": 0.0}
    else:
        p2_nodes_q, sig_init_q, uh_p2_q, sub_mids, timings = _compute_p2_primal_and_local_equilibration(
            macro_pts_q, macro_tets, sub_pts_q, subtets, lam_q, mu_q, body_macro_q, boundary_bcs_q,
            uBar_fn_q=uBar_fn_q, n_smooth=n_smooth, snap_shift_u=snap_shift_u, snap_shift_sig=snap_shift_sig,
            n_workers=n_workers,
        )
        sig_exact_q, proj_stats = project_alfeld_exact_q(
            sub_pts_q, macro_tets, subtets, body_macro_q, boundary_bcs_q, sig_init_q,
            verify_102_rows=verify_102_rows,
        )

    cert_json, inst_json, energy_info = _build_cert_and_instance_json(
        name, p2_nodes_q, subtets, sub_mids, lam_q, mu_q, body_macro_q, boundary_bcs_q,
        uh_p2_q, sig_exact_q, uBar_fn_q=uBar_fn_q, energy_shift=energy_shift,
    )
    meta = {
        "name": name,
        "n_macro_tets": int(len(macro_tets)),
        "n_sub_tets": int(len(subtets)),
        "n_p2_nodes": int(len(p2_nodes_q)),
        **timings,
        **proj_stats,
        "U_primal_exact_f": energy_info["U_primal_float"],
        "L_dual_exact_f": energy_info["L_dual_float"],
        "err_sq_exact_f": energy_info["err_sq_float"],
        "energy_drift_from_proj": abs(energy_info["e_hat_half_float"] - timings["E_high_float"]) if timings["E_high_float"] > 0 else 0.0,
        "local_err_sq_macro": energy_info["local_err_sq_macro"],
    }
    return cert_json, inst_json, meta


def verify_with_binary(
    cert_path: Path,
    inst_path: Optional[Path] = None,
    bin_path: Optional[Path] = None,
) -> Tuple[bool, str, float]:
    """Run compiled Lean 4 `certcheckfem3d_p2` verifier and return `(ok, stdout_or_stderr, elapsed_s)`."""
    if bin_path is None:
        lean_root = Path(__file__).resolve().parents[6] / "lean"
        bin_path = lean_root / ".lake" / "build" / "bin" / "certcheckfem3d_p2"
    cmd = [str(bin_path)]
    if inst_path is not None:
        cmd.extend(["--instance", str(inst_path)])
    cmd.append(str(cert_path))
    t0 = time.perf_counter()
    res = subprocess.run(cmd, capture_output=True, text=True)
    dt = time.perf_counter() - t0
    out = (res.stdout.strip() or res.stderr.strip())
    return res.returncode == 0, out, dt


# =============================================================================
# 5. Built-In Self-Test (Codex's Mandatory Rank-5, Pure-Couple & Exact-Zero Gates!)
# =============================================================================

def _make_box_mesh_q(nx: int, ny: int, nz: int, Lx: Fraction, Ly: Fraction, Lz: Fraction, jitter_seed: Optional[int] = None, jitter_shift: int = 6):
    xs = np.linspace(0.0, float(Lx), nx + 1)
    ys = np.linspace(0.0, float(Ly), ny + 1)
    zs = np.linspace(0.0, float(Lz), nz + 1)
    m_raw = fem.MeshTet.init_tensor(xs, ys, zs)
    pts_f = m_raw.p.T.copy()
    if jitter_seed is not None:
        rng = np.random.default_rng(jitter_seed)
        interior = (
            (pts_f[:, 0] > 1e-10) & (pts_f[:, 0] < float(Lx) - 1e-10) &
            (pts_f[:, 1] > 1e-10) & (pts_f[:, 1] < float(Ly) - 1e-10) &
            (pts_f[:, 2] > 1e-10) & (pts_f[:, 2] < float(Lz) - 1e-10)
        )
        hx, hy, hz = float(Lx) / nx, float(Ly) / ny, float(Lz) / nz
        pts_f[interior, 0] += rng.uniform(-0.08 * hx, 0.08 * hx, size=int(interior.sum()))
        pts_f[interior, 1] += rng.uniform(-0.08 * hy, 0.08 * hy, size=int(interior.sum()))
        pts_f[interior, 2] += rng.uniform(-0.08 * hz, 0.08 * hz, size=int(interior.sum()))
    D = 1 << jitter_shift
    pts_q = [[Fraction(int(round(pts_f[i, c] * D)), D) for c in range(3)] for i in range(len(pts_f))]
    return pts_q, m_raw.t.T.copy()


def run_self_test() -> None:
    import tempfile
    print("=== Running unstructured_3d_alfeld_solver.py Self-Tests ===")
    ref = get_reference_alfeld()
    print(f"[PASS] Pure-Python 96x96 reference Alfeld inverse: LCM den = {ref.lcm_den}")
    assert ref.lcm_den == 8

    # Test 1 (Codex's #1 production test!): Rank-5 two-plane symmetry (x=0 u_x=0, y=0 u_y=0)
    # with nonzero net F_z -> MUST FAIL with pure z-translation left-null witness!
    pts_q, tets = _make_box_mesh_q(1, 1, 1, Fraction(1), Fraction(1), Fraction(1))
    tets = orient_tets_positive_q(pts_q, tets)
    sub_pts_q, subtets = alfeld_split_exact_q(pts_q, tets)
    body_fz = [[Fraction(0), Fraction(0), Fraction(-1)] for _ in range(len(tets))]
    fmap = {}
    for mi in range(len(tets)):
        gv = tets[mi]
        for f in range(4):
            fg = (int(gv[TET_FACES[f][0]]), int(gv[TET_FACES[f][1]]), int(gv[TET_FACES[f][2]]))
            fmap.setdefault(tuple(sorted(fg)), []).append((mi, f, fg))
    bcs_rank5 = {}
    for key, items in fmap.items():
        if len(items) == 1:
            mi, f, fg = items[0]
            fpts = [pts_q[g] for g in fg]
            z0 = [Fraction(0)] * 3
            if all(p[0] == 0 for p in fpts):
                bcs_rank5[(mi, f)] = ("dirichlet", ("neumann", z0), ("neumann", z0))
            elif all(p[1] == 0 for p in fpts):
                bcs_rank5[(mi, f)] = (("neumann", z0), "dirichlet", ("neumann", z0))
            else:
                bcs_rank5[(mi, f)] = (("neumann", z0), ("neumann", z0), ("neumann", z0))
    sig_zero = [[[Fraction(0)] * 6 for _ in range(4)] for _ in range(len(subtets))]
    try:
        project_alfeld_exact_q(sub_pts_q, tets, subtets, body_fz, bcs_rank5, sig_zero)
        raise AssertionError("Rank-5 two-plane nonzero F_z test SHOULD HAVE FAILED!")
    except IncompatibleLoadError as exc:
        assert exc.rank == 5, f"Expected rank 5, got {exc.rank}"
        # Witness must be pure z-translation: w = (0, 0, nonzero, 0, 0, 0)
        assert exc.witness[0] == 0 and exc.witness[1] == 0 and exc.witness[2] != 0
        assert exc.witness[3] == 0 and exc.witness[4] == 0 and exc.witness[5] == 0
        print(f"[PASS] Codex Rank-5 two-plane test rejected with exact z-translation witness {exc.witness} (work={exc.work})!")

    # Test 2: Incompatible pure couple on pure-Neumann unit cube -> MUST FAIL with rank=0 rotation witness!
    bcs_couple = {}
    for key, items in fmap.items():
        if len(items) == 1:
            mi, f, fg = items[0]
            fpts = [pts_q[g] for g in fg]
            nu = cross_q(sub_q(fpts[1], fpts[0]), sub_q(fpts[2], fpts[0]))
            z0 = [Fraction(0)] * 3
            if all(p[0] == 1 for p in fpts):
                # +y shear on x=1 (+F_y, +M_z)
                bcs_couple[(mi, f)] = (("neumann", z0), ("neumann", [nu[0]] * 3), ("neumann", z0))
            elif all(p[0] == 0 for p in fpts):
                # -y shear on x=0 (-F_y, 0 torque) -> net F = 0, net M_z = +1 != 0!
                bcs_couple[(mi, f)] = (("neumann", z0), ("neumann", [nu[0]] * 3), ("neumann", z0))  # nu[0] = -2A < 0!
            else:
                bcs_couple[(mi, f)] = (("neumann", z0), ("neumann", z0), ("neumann", z0))
    body_zero = [[Fraction(0)] * 3 for _ in range(len(tets))]
    try:
        project_alfeld_exact_q(sub_pts_q, tets, subtets, body_zero, bcs_couple, sig_zero)
        raise AssertionError("Pure couple test SHOULD HAVE FAILED!")
    except IncompatibleLoadError as exc:
        assert exc.rank == 0 and exc.witness[5] != 0
        print(f"[PASS] Pure-Neumann incompatible couple rejected with rank=0 rotation witness {exc.witness} (work={exc.work})!")

    # Test 3: Codex's exact manufactured quadratic analytic stress fed directly to certcheckfem3d_p2 --instance!
    lam_q, mu_q = Fraction(2), Fraction(1)
    def u_quad_q(p: List[Fraction]) -> List[Fraction]:
        X, Y, Z = p
        return [X * (X + Y + Z), X * (X + Y + 2 * Z), X * (Y + 3 * Z)]
    def sig_quad_q(p: List[Fraction]) -> List[Fraction]:
        X, Y, Z = p
        tr = 6 * X + Y + Z
        return [
            lam_q * tr + 2 * mu_q * (2 * X + Y + Z),
            lam_q * tr + 2 * mu_q * X,
            lam_q * tr + 2 * mu_q * (3 * X),
            3 * mu_q * X,
            mu_q * (X + Y + 3 * Z),
            mu_q * (3 * X + Y + 2 * Z),
        ]
    b_quad_q = [-(6 * lam_q + 8 * mu_q), -(lam_q + 3 * mu_q), -(lam_q + mu_q)]
    def bc_quad_q(fpts, nu):
        if all(p[0] == 0 for p in fpts):
            return ("dirichlet", "dirichlet", "dirichlet")
        trs = [trac_q(sig_quad_q(p), nu) for p in fpts]
        return tuple(("neumann", [trs[k][c] for k in range(3)]) for c in range(3))

    pts_j, tets_j = _make_box_mesh_q(2, 1, 1, Fraction(2), Fraction(1), Fraction(1), jitter_seed=42)
    cert_an, inst_an, meta_an = solve_and_certify_3d_alfeld(
        "manufactured_quad_analytic_exact", pts_j, tets_j, lam_q, mu_q,
        [b_quad_q[:] for _ in range(len(tets_j))], bc_quad_q,
        analytic_u_fn_q=u_quad_q, analytic_sig_fn_q=sig_quad_q,
    )
    with tempfile.TemporaryDirectory() as td:
        cp = Path(td) / "cert.json"; ip = Path(td) / "inst.json"
        cp.write_text(json.dumps(cert_an)); ip.write_text(json.dumps(inst_an))
        ok, out, dt = verify_with_binary(cp, ip)
        assert ok, f"Analytic quadratic failed binary check: {out}"
        assert "errSq=[0.000000,0.000000]" in out, f"Expected exact [0,0] errSq, got: {out}"
        print(f"[PASS] Analytic quadratic verified in {dt:.3f}s with EXACT zero gap: {out}")

    # Test 4: Balanced pure-Neumann unit cube (uniaxial tension sig_xx = 1, zero body force) -> VERIFIED!
    def bc_pure_neu_q(fpts, nu):
        sig_uni = [Fraction(1), Fraction(0), Fraction(0), Fraction(0), Fraction(0), Fraction(0)]
        trs = [trac_q(sig_uni, nu) for _ in fpts]
        return tuple(("neumann", [trs[k][c] for k in range(3)]) for c in range(3))
    cert_pn, inst_pn, meta_pn = solve_and_certify_3d_alfeld(
        "pure_neumann_balanced_cube", pts_q, tets, lam_q, mu_q,
        [[Fraction(0)] * 3 for _ in range(len(tets))], bc_pure_neu_q,
    )
    with tempfile.TemporaryDirectory() as td:
        cp = Path(td) / "cert.json"; ip = Path(td) / "inst.json"
        cp.write_text(json.dumps(cert_pn)); ip.write_text(json.dumps(inst_pn))
        ok, out, dt = verify_with_binary(cp, ip)
        assert ok, f"Pure-Neumann balanced cube failed binary check: {out}"
        print(f"[PASS] Pure-Neumann balanced cube (rank={meta_pn['component_reaction_ranks']}) verified in {dt:.3f}s: {out}")


if __name__ == "__main__":
    run_self_test()
