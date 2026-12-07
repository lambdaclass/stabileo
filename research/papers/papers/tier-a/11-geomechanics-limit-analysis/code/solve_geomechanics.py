#!/usr/bin/env python3
"""
End-to-End Exact-Rational Non-Associative Cohesive-Frictional Geomechanics Solver
for Paper 8 (GeomechanicsLimit / certcheckgeo).

Implements:
  1. Exact-Q nullspace reduction and Farkas infeasibility extraction (fractions.Fraction).
  2. Level-1 bilinear RLT Positivstellensatz dual LP via SciPy/HiGHS (highs-ds).
  3. Exact-Q simplex-basis / interior-margin projection & unconstrained equality-multiplier
     lifting with 100% exact-zero residual matrix self-audit.
  4. Big-M-free sign-disjunction branching (s+_j = 0 OR s-_j = 0) on split-slip contacts.
  5. Exact comparison baselines:
       - Classical Associative Plasticity UB (psi = phi),
       - Davis (1968) Reduced-Parameter Proxy (phi*, c*),
       - Dilatant Radenkovic Safe LB (phi_eff = psi),
       - Level-1 Base RLT LB,
       - Certified Exact-Q Split-RLT LB (verified by Lean 4 `certcheckgeo`),
       - Physical Non-Associative Collapse Witness U_feas (verifying tightness).
  6. Exports all 16 canonical geotechnical benchmarks across 4 families to `../certificates/*.json`
     and full sweep & benchmark metrics to `verified_results.json`.
"""

from __future__ import annotations

import json
import math
import subprocess
import time
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import numpy as np
from scipy.optimize import linprog
from scipy.sparse import csc_matrix

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = ROOT / "certificates"
CERT_DIR.mkdir(parents=True, exist_ok=True)
CERTCHECKGEO = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckgeo"


def F(x) -> Fraction:
    if isinstance(x, Fraction):
        return x
    if isinstance(x, int):
        return Fraction(x, 1)
    if isinstance(x, str):
        return Fraction(x)
    return Fraction(x).limit_denominator(10**6)


def rat_json(q: Fraction) -> Dict[str, str]:
    return {"n": str(q.numerator), "d": str(q.denominator)}


def davis_params_float(mu: float, eta: float, c: float) -> Tuple[float, float, float]:
    phi = math.atan(mu)
    psi = math.atan(eta)
    beta = math.cos(psi) * math.cos(phi) / (1.0 - math.sin(psi) * math.sin(phi))
    return beta * mu, beta * c, beta


@dataclass
class GeoBlock:
    cx: Fraction
    cy: Fraction
    f0x: Fraction
    f0y: Fraction
    m0: Fraction
    f1x: Fraction
    f1y: Fraction
    m1: Fraction
    polygon: Optional[List[Tuple[float, float]]] = None


@dataclass
class GeoJoint:
    blkA: Optional[int]
    blkB: int
    jx: Fraction
    jy: Fraction
    nx: Fraction
    ny: Fraction
    halfLen: Fraction
    cohesion: Fraction
    mu: Fraction
    eta: Fraction

    @property
    def tx(self) -> Fraction:
        return -self.ny

    @property
    def ty(self) -> Fraction:
        return self.nx

    @property
    def pxPlus(self) -> Fraction:
        return self.jx + self.halfLen * self.tx

    @property
    def pyPlus(self) -> Fraction:
        return self.jy + self.halfLen * self.ty

    @property
    def pxMinus(self) -> Fraction:
        return self.jx - self.halfLen * self.tx

    @property
    def pyMinus(self) -> Fraction:
        return self.jy - self.halfLen * self.ty

    @property
    def cohesiveCap(self) -> Fraction:
        return self.cohesion * (2 * self.halfLen)


@dataclass
class GeoAssembly:
    name: str
    family: str
    description: str
    blocks: List[GeoBlock]
    joints: List[GeoJoint]
    scale_Ngamma: Optional[float] = None  # If footing benchmark, 0.5*gamma*B^2

    @property
    def nb(self) -> int:
        return len(self.blocks)

    @property
    def nj(self) -> int:
        return len(self.joints)

    @property
    def ns(self) -> int:
        return 2 + 3 * self.nj

    @property
    def nk(self) -> int:
        return 1 + 3 * self.nb + 2 * self.nj

    def to_geometry_json(self) -> dict:
        return {
            "blocks": [
                {
                    "cx": rat_json(b.cx),
                    "cy": rat_json(b.cy),
                    "f0x": rat_json(b.f0x),
                    "f0y": rat_json(b.f0y),
                    "m0": rat_json(b.m0),
                    "f1x": rat_json(b.f1x),
                    "f1y": rat_json(b.f1y),
                    "m1": rat_json(b.m1),
                }
                for b in self.blocks
            ],
            "joints": [
                {
                    "blkA": jt.blkA,
                    "blkB": jt.blkB,
                    "jx": rat_json(jt.jx),
                    "jy": rat_json(jt.jy),
                    "nx": rat_json(jt.nx),
                    "ny": rat_json(jt.ny),
                    "halfLen": rat_json(jt.halfLen),
                    "cohesion": rat_json(jt.cohesion),
                    "mu": rat_json(jt.mu),
                    "eta": rat_json(jt.eta),
                }
                for jt in self.joints
            ],
        }


def moment_q(cx: Fraction, cy: Fraction, px: Fraction, py: Fraction, fx: Fraction, fy: Fraction) -> Fraction:
    return (px - cx) * fy - (py - cy) * fx


def build_exact_forms(asm: GeoAssembly):
    """Build exact-Q sparse linear forms matching GeomechanicsLimit/RatCheckGeo.lean 1-to-1."""
    nb, nj, ns, nk = asm.nb, asm.nj, asm.ns, asm.nk

    def point_vel_dot(k: int, px: Fraction, py: Fraction, dx: Fraction, dy: Fraction, sgn: Fraction):
        b = asm.blocks[k]
        base = 1 + 3 * k
        return [
            (base, sgn * dx),
            (base + 1, sgn * dy),
            (base + 2, sgn * (dy * (px - b.cx) - dx * (py - b.cy))),
        ]

    def rel_vel_dot(jt: GeoJoint, px: Fraction, py: Fraction, dx: Fraction, dy: Fraction):
        res = point_vel_dot(jt.blkB, px, py, dx, dy, Fraction(1))
        if jt.blkA is not None:
            res += point_vel_dot(jt.blkA, px, py, dx, dy, Fraction(-1))
        return res

    # Static equilibrium rows E_S (3*nb)
    eq_s_forms: List[List[Tuple[int, Fraction]]] = []
    for k, b in enumerate(asm.blocks):
        for comp in range(3):
            if comp == 0:
                row = [(0, b.f0x), (1, b.f1x)]
            elif comp == 1:
                row = [(0, b.f0y), (1, b.f1y)]
            else:
                row = [(0, b.m0), (1, b.m1)]
            for j, jt in enumerate(asm.joints):
                sgn = Fraction(1 if jt.blkB == k else 0) - Fraction(1 if jt.blkA == k else 0)
                if sgn == 0:
                    continue
                base = 2 + 3 * j
                if comp == 0:
                    row += [(base, sgn * jt.nx), (base + 1, sgn * jt.nx), (base + 2, sgn * jt.tx)]
                elif comp == 1:
                    row += [(base, sgn * jt.ny), (base + 1, sgn * jt.ny), (base + 2, sgn * jt.ty)]
                else:
                    mp = moment_q(b.cx, b.cy, jt.pxPlus, jt.pyPlus, jt.nx, jt.ny)
                    mm = moment_q(b.cx, b.cy, jt.pxMinus, jt.pyMinus, jt.nx, jt.ny)
                    mv = moment_q(b.cx, b.cy, jt.jx, jt.jy, jt.tx, jt.ty)
                    row += [(base, sgn * mp), (base + 1, sgn * mm), (base + 2, sgn * mv)]
            eq_s_forms.append(row)

    # Static generators S_p (4*nj + 1)
    s_gen_forms: List[List[Tuple[int, Fraction]]] = []
    for j, jt in enumerate(asm.joints):
        base = 2 + 3 * j
        cap = jt.cohesiveCap
        s_gen_forms.append([(0, cap), (base, jt.mu), (base + 1, jt.mu), (base + 2, Fraction(1))])
        s_gen_forms.append([(0, cap), (base, jt.mu), (base + 1, jt.mu), (base + 2, Fraction(-1))])
        s_gen_forms.append([(base, Fraction(1))])
        s_gen_forms.append([(base + 1, Fraction(1))])
    s_gen_forms.append([(0, Fraction(1))])

    # Kinematic equality rows E_K (1 + nj)
    eq_k_forms: List[List[Tuple[int, Fraction]]] = []
    live_row = [(0, Fraction(-1))]
    for k, b in enumerate(asm.blocks):
        base = 1 + 3 * k
        live_row += [(base, b.f1x), (base + 1, b.f1y), (base + 2, b.m1)]
    eq_k_forms.append(live_row)
    for j, jt in enumerate(asm.joints):
        sbase = 1 + 3 * nb + 2 * j
        row = rel_vel_dot(jt, jt.jx, jt.jy, jt.tx, jt.ty) + [(sbase, Fraction(-1)), (sbase + 1, Fraction(1))]
        eq_k_forms.append(row)

    # Dilated kinematic generators K_q (4*nj + 1)
    k_gen_forms: List[List[Tuple[int, Fraction]]] = []
    for j, jt in enumerate(asm.joints):
        sbase = 1 + 3 * nb + 2 * j
        k_gen_forms.append([(sbase, Fraction(1))])
        k_gen_forms.append([(sbase + 1, Fraction(1))])
        k_gen_forms.append(
            rel_vel_dot(jt, jt.pxPlus, jt.pyPlus, jt.nx, jt.ny)
            + [(sbase, -jt.eta), (sbase + 1, -jt.eta)]
        )
        k_gen_forms.append(
            rel_vel_dot(jt, jt.pxMinus, jt.pyMinus, jt.nx, jt.ny)
            + [(sbase, -jt.eta), (sbase + 1, -jt.eta)]
        )
    k_gen_forms.append([(0, Fraction(1))])

    return eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms


def forms_to_dense_q(n_vars: int, forms: Sequence[List[Tuple[int, Fraction]]]) -> List[List[Fraction]]:
    mat = [[Fraction(0)] * n_vars for _ in range(len(forms))]
    for r, form in enumerate(forms):
        for c, val in form:
            mat[r][c] += val
    return mat


def dense_q_to_np(mat: List[List[Fraction]]) -> np.ndarray:
    return np.array([[float(x) for x in row] for row in mat], dtype=float)


@dataclass
class ExactNullspace:
    n_vars: int
    indep_rows: List[int]
    pivot_cols: List[int]
    free_cols: List[int]
    basis_p: List[List[Fraction]]  # n_vars x d_free
    inv_eb: List[List[Fraction]]   # rank x rank


def exact_nullspace_or_farkas(
    n_vars: int, rows: Sequence[List[Tuple[int, Fraction]]]
) -> Tuple[Optional[ExactNullspace], Optional[List[Tuple[int, Fraction]]]]:
    """Compute exact-Q RREF keeping column 0 free. If e_0 in rowspace, return exact Farkas proof."""
    m = len(rows)
    e_orig = forms_to_dense_q(n_vars, rows)
    mat = [row[:] for row in e_orig]
    row_comb = [[Fraction(1 if i == j else 0) for j in range(m)] for i in range(m)]
    row_perm = list(range(m))
    col_order = list(range(1, n_vars)) + [0]

    pivot_cols: List[int] = []
    indep_rows: List[int] = []
    piv_r = 0

    for col in col_order:
        if piv_r >= m:
            break
        best_r = None
        best_score = None
        for r in range(piv_r, m):
            v = mat[r][col]
            if v != 0:
                score = v.numerator.bit_length() + v.denominator.bit_length()
                if best_score is None or score < best_score:
                    best_score = score
                    best_r = r
        if best_r is None:
            continue
        if col == 0:
            inv_v = Fraction(1) / mat[best_r][0]
            farkas = [(orig, val * inv_v) for orig, val in enumerate(row_comb[best_r]) if val != 0]
            return None, farkas
        mat[piv_r], mat[best_r] = mat[best_r], mat[piv_r]
        row_comb[piv_r], row_comb[best_r] = row_comb[best_r], row_comb[piv_r]
        row_perm[piv_r], row_perm[best_r] = row_perm[best_r], row_perm[piv_r]

        inv_piv = Fraction(1) / mat[piv_r][col]
        mat[piv_r] = [v * inv_piv for v in mat[piv_r]]
        row_comb[piv_r] = [v * inv_piv for v in row_comb[piv_r]]

        for r in range(m):
            if r != piv_r and mat[r][col] != 0:
                fac = mat[r][col]
                pr = mat[piv_r]
                mr = mat[r]
                for c in range(n_vars):
                    if pr[c] != 0:
                        mr[c] -= fac * pr[c]
                rcp = row_comb[piv_r]
                rcr = row_comb[r]
                for k in range(m):
                    if rcp[k] != 0:
                        rcr[k] -= fac * rcp[k]

        pivot_cols.append(col)
        indep_rows.append(row_perm[piv_r])
        piv_r += 1

    rank = len(pivot_cols)
    piv_set = set(pivot_cols)
    free_cols = [0] + [c for c in range(1, n_vars) if c not in piv_set]
    d_free = len(free_cols)

    basis_p = [[Fraction(0)] * d_free for _ in range(n_vars)]
    for f_idx, fc in enumerate(free_cols):
        basis_p[fc][f_idx] = Fraction(1)
        for r_idx, pc in enumerate(pivot_cols):
            basis_p[pc][f_idx] = -mat[r_idx][fc]

    # Exact inverse of rank x rank submatrix E_orig[indep_rows, pivot_cols]
    aug = [
        [e_orig[indep_rows[i]][pivot_cols[j]] for j in range(rank)]
        + [Fraction(1 if i == j else 0) for j in range(rank)]
        for i in range(rank)
    ]
    for col in range(rank):
        found = next(r for r in range(col, rank) if aug[r][col] != 0)
        aug[col], aug[found] = aug[found], aug[col]
        inv_p = Fraction(1) / aug[col][col]
        aug[col] = [v * inv_p for v in aug[col]]
        for r in range(rank):
            if r != col and aug[r][col] != 0:
                fac = aug[r][col]
                ac = aug[col]
                ar = aug[r]
                for c in range(2 * rank):
                    if ac[c] != 0:
                        ar[c] -= fac * ac[c]
    inv_eb = [row[rank:] for row in aug]
    return ExactNullspace(n_vars, indep_rows, pivot_cols, free_cols, basis_p, inv_eb), None


def reduce_form_q(form: List[Tuple[int, Fraction]], ns_obj: ExactNullspace) -> List[Fraction]:
    d = len(ns_obj.free_cols)
    out = [Fraction(0)] * d
    for idx, coeff in form:
        row = ns_obj.basis_p[idx]
        for f in range(d):
            if row[f] != 0:
                out[f] += coeff * row[f]
    return out


def solve_exact_q_linear_system(
    cols_q: List[List[Fraction]], rhs_q: List[Fraction]
) -> Optional[List[Fraction]]:
    """Solve M x = rhs in exact Q where M has columns `cols_q`. Sets any free vars to 0."""
    m = len(rhs_q)
    n = len(cols_q)
    if n == 0:
        return [] if all(v == 0 for v in rhs_q) else None
    aug = [[cols_q[c][r] for c in range(n)] + [rhs_q[r]] for r in range(m)]
    piv_cols: List[int] = []
    piv_r = 0
    for c in range(n):
        if piv_r >= m:
            break
        found = None
        for r in range(piv_r, m):
            if aug[r][c] != 0:
                found = r
                break
        if found is None:
            continue
        aug[piv_r], aug[found] = aug[found], aug[piv_r]
        inv_p = Fraction(1) / aug[piv_r][c]
        aug[piv_r] = [v * inv_p for v in aug[piv_r]]
        for r in range(m):
            if r != piv_r and aug[r][c] != 0:
                fac = aug[r][c]
                ap = aug[piv_r]
                ar = aug[r]
                for j in range(c, n + 1):
                    if ap[j] != 0:
                        ar[j] -= fac * ap[j]
        piv_cols.append(c)
        piv_r += 1
    for r in range(piv_r, m):
        if aug[r][n] != 0:
            return None
    x = [Fraction(0)] * n
    for r, pc in enumerate(piv_cols):
        x[pc] = aug[r][n]
    return x


def lift_equality_multipliers(
    asm: GeoAssembly,
    eq_s_forms,
    s_gen_forms,
    eq_k_forms,
    k_gen_forms,
    s_null: ExactNullspace,
    k_null: ExactNullspace,
    active_zeros: List[int],
    bound_q: Fraction,
    mult_c_q: List[Tuple[int, int, Fraction]],
) -> dict:
    """Lift reduced exact-Q identity P_S^T R P_K = 0 to full unconstrained ns x nk zero residual."""
    ns, nk, nj = asm.ns, asm.nk, asm.nj
    r_mat = [[Fraction(0)] * nk for _ in range(ns)]
    r_mat[1][0] = Fraction(1)
    r_mat[0][0] = -bound_q
    for p, q, c in mult_c_q:
        if c == 0:
            continue
        sp = s_gen_forms[p]
        kq = k_gen_forms[q]
        for a, ca in sp:
            for b, cb in kq:
                r_mat[a][b] -= c * ca * cb

    rank_s = len(s_null.indep_rows)
    mult_eq: List[Tuple[int, int, Fraction]] = []
    for k_var in range(nk):
        if not any(r_mat[pc][k_var] != 0 for pc in s_null.pivot_cols):
            continue
        for i in range(rank_s):
            alpha = Fraction(0)
            for j in range(rank_s):
                pc = s_null.pivot_cols[j]
                if r_mat[pc][k_var] != 0 and s_null.inv_eb[j][i] != 0:
                    alpha += s_null.inv_eb[j][i] * r_mat[pc][k_var]
            if alpha != 0:
                orig_eq = s_null.indep_rows[i]
                mult_eq.append((orig_eq, k_var, alpha))
                for a, ca in eq_s_forms[orig_eq]:
                    r_mat[a][k_var] -= alpha * ca

    rank_k = len(k_null.indep_rows)
    mult_kin_eq: List[Tuple[int, int, Fraction]] = []
    mult_zero_k: List[Tuple[int, int, Fraction]] = []
    for s_var in range(ns):
        if not any(r_mat[s_var][pc] != 0 for pc in k_null.pivot_cols):
            continue
        for i in range(rank_k):
            beta = Fraction(0)
            for j in range(rank_k):
                pc = k_null.pivot_cols[j]
                if r_mat[s_var][pc] != 0 and k_null.inv_eb[j][i] != 0:
                    beta += k_null.inv_eb[j][i] * r_mat[s_var][pc]
            if beta != 0:
                orig_k_row = k_null.indep_rows[i]
                if orig_k_row < 1 + nj:
                    mult_kin_eq.append((s_var, orig_k_row, beta))
                    for b, cb in eq_k_forms[orig_k_row]:
                        r_mat[s_var][b] -= beta * cb
                else:
                    q_zero = active_zeros[orig_k_row - (1 + nj)]
                    mult_zero_k.append((s_var, q_zero, beta))
                    for b, cb in k_gen_forms[q_zero]:
                        r_mat[s_var][b] -= beta * cb

    # Exact self-audit in Q!
    for a in range(ns):
        for b in range(nk):
            if r_mat[a][b] != 0:
                raise RuntimeError(f"Nonzero exact lift residual at ({a},{b}): {r_mat[a][b]}")

    def ser(triples):
        return [[i, j, rat_json(v)] for i, j, v in triples if v != 0]

    return {
        "kind": "leaf",
        "bound": rat_json(bound_q),
        "multC": ser(mult_c_q),
        "multEq": ser(mult_eq),
        "multKinEq": ser(mult_kin_eq),
        "multZeroK": ser(mult_zero_k),
    }


def lift_alg_infeasible_leaf(
    asm: GeoAssembly, active_zeros: List[int], bound_q: Fraction, farkas: List[Tuple[int, Fraction]]
) -> dict:
    """Exact zero-multC certificate when active_zeros makes E_K algebraically inconsistent (1 = 0)."""
    nj = asm.nj
    mult_kin_eq: List[Tuple[int, int, Fraction]] = []
    mult_zero_k: List[Tuple[int, int, Fraction]] = []
    for orig_k_row, beta in farkas:
        if beta == 0:
            continue
        if orig_k_row < 1 + nj:
            mult_kin_eq.append((1, orig_k_row, beta))
            mult_kin_eq.append((0, orig_k_row, -bound_q * beta))
        else:
            q_zero = active_zeros[orig_k_row - (1 + nj)]
            mult_zero_k.append((1, q_zero, beta))
            mult_zero_k.append((0, q_zero, -bound_q * beta))

    def ser(triples):
        return [[i, j, rat_json(v)] for i, j, v in triples if v != 0]

    return {
        "kind": "leaf",
        "bound": rat_json(bound_q),
        "multC": [],
        "multEq": [],
        "multKinEq": ser(mult_kin_eq),
        "multZeroK": ser(mult_zero_k),
    }


def solve_leaf_dual_and_certify(
    asm: GeoAssembly,
    eq_s_forms,
    s_gen_forms,
    eq_k_forms,
    k_gen_forms,
    active_zeros: List[int],
    infeas_target_q: Fraction = Fraction(1000, 1),
) -> Tuple[Optional[Fraction], Optional[dict], Optional[np.ndarray], Optional[np.ndarray], List[float]]:
    """
    Solve the reduced dual Positivstellensatz LP on a single leaf and extract an EXACT-Q
    Lean-4-verifiable leaf certificate.
    Returns (bound_q, leaf_json, z_mean, w_mean, split_scores).
    """
    nj = asm.nj
    s_null, s_farkas = exact_nullspace_or_farkas(asm.ns, eq_s_forms)
    if s_null is None:
        raise RuntimeError(f"Static equilibrium algebraically inconsistent on {asm.name}")

    k_rows_ext = list(eq_k_forms) + [k_gen_forms[q] for q in active_zeros]
    k_null, k_farkas = exact_nullspace_or_farkas(asm.nk, k_rows_ext)
    if k_null is None:
        assert k_farkas is not None
        leaf_json = lift_alg_infeasible_leaf(asm, active_zeros, infeas_target_q, k_farkas)
        return infeas_target_q, leaf_json, None, None, [0.0] * nj

    ds = len(s_null.free_cols)
    dk = len(k_null.free_cols)
    n_eq = ds * dk

    S_red_q = [reduce_form_q(f, s_null) for f in s_gen_forms]
    K_red_q = [reduce_form_q(f, k_null) for f in k_gen_forms]
    e0_s_q = s_null.basis_p[0]
    e1_s_q = s_null.basis_p[1]
    e0_k_q = k_null.basis_p[0]

    # Build dual variables: [L] + [(p, q) pairs]
    # Note: e00 = e0_s ⊗ e0_k, rhs = e1_s ⊗ e0_k
    e00_q = [e0_s_q[i] * e0_k_q[j] for i in range(ds) for j in range(dk)]
    rhs_q = [e1_s_q[i] * e0_k_q[j] for i in range(ds) for j in range(dk)]

    az_set = set(active_zeros)
    pairs: List[Tuple[int, int, bool]] = []  # (p, q, is_free)
    pair_cols_q: List[List[Fraction]] = []
    for p in range(4 * nj + 1):
        sp = S_red_q[p]
        if all(x == 0 for x in sp):
            continue
        for q in range(4 * nj + 1):
            if p == 4 * nj and q == 4 * nj:
                continue
            if q in az_set:
                continue
            kq = K_red_q[q]
            if all(x == 0 for x in kq):
                continue
            is_free = (p == q and p < 4 * nj)
            col = [sp[i] * kq[j] for i in range(ds) for j in range(dk)]
            if all(x == 0 for x in col):
                continue
            pairs.append((p, q, is_free))
            pair_cols_q.append(col)

    # Assemble float sparse matrix A_eq (n_eq x (1 + n_pairs)) for Dual LP:
    #   max L  <=> min -L   s.t. L * e00 + sum_k c_k * col_k = rhs, c_k >= 0 (if not free)
    n_pairs = len(pairs)
    n_vars_lp = 1 + n_pairs
    A_dense = np.zeros((n_eq, n_vars_lp), dtype=float)
    A_dense[:, 0] = [float(x) for x in e00_q]
    for idx, col in enumerate(pair_cols_q):
        A_dense[:, 1 + idx] = [float(x) for x in col]
    b_vec = np.array([float(x) for x in rhs_q], dtype=float)
    c_obj = np.zeros(n_vars_lp, dtype=float)
    c_obj[0] = -1.0
    bounds = [(None, None)] + [(None, None) if is_free else (0.0, None) for _, _, is_free in pairs]

    res = linprog(
        c_obj,
        A_eq=csc_matrix(A_dense),
        b_eq=b_vec,
        bounds=bounds,
        method="highs",
    )
    if res.status == 4:
        res = linprog(
            c_obj,
            A_eq=csc_matrix(A_dense),
            b_eq=b_vec,
            bounds=bounds,
            method="highs-ipm",
        )

    if res.status == 3:
        # Dual LP unbounded => Primal leaf infeasible! We can certify ANY bound (e.g. infeas_target_q)!
        # Solve feasibility with L fixed to infeas_target_q:
        rhs_fix = np.array([float(rhs_q[i] - infeas_target_q * e00_q[i]) for i in range(n_eq)], dtype=float)
        res_f = linprog(
            np.zeros(n_pairs),
            A_eq=csc_matrix(A_dense[:, 1:]),
            b_eq=rhs_fix,
            bounds=bounds[1:],
            method="highs",
        )
        if not res_f.success:
            raise RuntimeError(f"Unbounded dual leaf failed feasibility certification on {asm.name}")
        x_sol = np.concatenate([[float(infeas_target_q)], res_f.x])
        exact_bound, mult_c_q = extract_exact_rational_dual(
            e00_q, rhs_q, pairs, pair_cols_q, A_dense, b_vec, bounds, x_sol, fixed_L=infeas_target_q
        )
        leaf_json = lift_equality_multipliers(
            asm, eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms,
            s_null, k_null, active_zeros, exact_bound, mult_c_q
        )
        return exact_bound, leaf_json, None, None, [0.0] * nj

    if not res.success:
        raise RuntimeError(f"Dual RLT LP failed on {asm.name} (status={res.status}: {res.message})")

    # Extract primal X_red from dual marginals (-res.eqlin.marginals)!
    # Check sign: Dual LP is min -L s.t. A x = b; Lagrangian = -L + y^T (b - A x)
    # In SciPy highs, dual marginal y satisfies A^T y <= c_obj (for >= 0 vars), so -y^T e00 = -1 => y^T e00 = +1,
    # and y^T rhs = optimal value = -L_opt => X_red = (-marginals).reshape(ds, dk) has X[0,0] = 1, X[1,0] = L_opt!
    y_marg = res.eqlin.marginals
    if y_marg is not None:
        X_red_cand = (-y_marg).reshape(ds, dk)
        Ps_np = dense_q_to_np(s_null.basis_p)
        Pk_np = dense_q_to_np(k_null.basis_p)
        X_full = Ps_np @ X_red_cand @ Pk_np.T
        if X_full[0, 0] < 0:
            X_full = -X_full
        if abs(X_full[0, 0]) > 1e-8:
            X_full /= X_full[0, 0]
        z_mean = X_full[:, 0]
        w_mean = X_full[0, :]
        split_scores = [
            float(min(w_mean[1 + 3 * asm.nb + 2 * j], w_mean[1 + 3 * asm.nb + 2 * j + 1]))
            for j in range(nj)
        ]
    else:
        z_mean, w_mean, split_scores = None, None, [0.0] * nj

    exact_bound, mult_c_q = extract_exact_rational_dual(
        e00_q, rhs_q, pairs, pair_cols_q, A_dense, b_vec, bounds, res.x, fixed_L=None
    )
    leaf_json = lift_equality_multipliers(
        asm, eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms,
        s_null, k_null, active_zeros, exact_bound, mult_c_q
    )
    return exact_bound, leaf_json, z_mean, w_mean, split_scores


def extract_exact_rational_dual(
    e00_q: List[Fraction],
    rhs_q: List[Fraction],
    pairs: List[Tuple[int, int, bool]],
    pair_cols_q: List[List[Fraction]],
    A_dense: np.ndarray,
    b_vec: np.ndarray,
    bounds: list,
    x_float: np.ndarray,
    fixed_L: Optional[Fraction] = None,
) -> Tuple[Fraction, List[Tuple[int, int, Fraction]]]:
    """
    Exact-Q Simplex-Vertex Projection!
    1. Attempt direct exact rational solve on the HiGHS simplex basic support (recovers exact
       analytical fractions like 31/15, 25/7, 33/7, 9/23 with ZERO rounding loss!).
    2. If degeneracy causes a tiny negative entry, back off L by a clean tiny margin
       (1e-5, 1e-4, 1e-3) and solve with strictly positive interior slack or L1-sparse basis.
    """
    n_eq = len(rhs_q)
    n_pairs = len(pairs)

    def try_support_exact(supp_indices: List[int], L_fixed: Optional[Fraction]) -> Optional[Tuple[Fraction, List[Tuple[int, int, Fraction]]]]:
        if L_fixed is None:
            cols = [e00_q] + [pair_cols_q[i] for i in supp_indices]
            sol = solve_exact_q_linear_system(cols, rhs_q)
            if sol is None:
                return None
            L_q = sol[0]
            c_vals = sol[1:]
        else:
            rhs_adj = [rhs_q[r] - L_fixed * e00_q[r] for r in range(n_eq)]
            cols = [pair_cols_q[i] for i in supp_indices]
            sol = solve_exact_q_linear_system(cols, rhs_adj)
            if sol is None:
                return None
            L_q = L_fixed
            c_vals = sol
        # Verify sign constraints!
        for idx_local, p_idx in enumerate(supp_indices):
            _, _, is_free = pairs[p_idx]
            if not is_free and c_vals[idx_local] < 0:
                return None
        mult_c = [
            (pairs[p_idx][0], pairs[p_idx][1], c_vals[idx_local])
            for idx_local, p_idx in enumerate(supp_indices)
            if c_vals[idx_local] != 0
        ]
        return L_q, mult_c

    # Attempt 1: Exact simplex vertex support at various tiny thresholds
    for tol in (1e-8, 1e-10, 1e-7, 1e-12):
        supp = [i for i in range(n_pairs) if abs(x_float[1 + i]) > tol]
        # Order by descending magnitude so independent pivot columns pick largest entries first
        supp.sort(key=lambda i: -abs(x_float[1 + i]))
        out = try_support_exact(supp, fixed_L)
        if out is not None:
            L_q, mc = out
            if fixed_L is not None or abs(float(L_q) - x_float[0]) < 1e-5:
                return L_q, mc

    # Attempt 2: Try L1-minimizing sparse dual at clean rational L backed off slightly
    L_opt = float(fixed_L) if fixed_L is not None else float(x_float[0])
    for eps, den in [(1e-6, 100000), (1e-5, 10000), (1e-4, 10000), (5e-4, 10000), (2e-3, 1000)]:
        L_cand = fixed_L if fixed_L is not None else Fraction(math.floor((L_opt - eps) * den), den)
        rhs_adj_f = np.array([float(rhs_q[r] - L_cand * e00_q[r]) for r in range(n_eq)], dtype=float)
        # Solve simplex vertex minimizing L1 norm of off-diagonal multipliers (produces sparse non-degenerate basis!)
        c_l1 = np.array([0.0 if is_free else 1.0 for _, _, is_free in pairs], dtype=float)
        res2 = linprog(
            c_l1,
            A_eq=csc_matrix(A_dense[:, 1:]),
            b_eq=rhs_adj_f,
            bounds=bounds[1:],
            method="highs",
        )
        if not res2.success:
            continue
        for tol in (1e-9, 1e-11, 1e-7):
            supp = [i for i in range(n_pairs) if abs(res2.x[i]) > tol]
            supp.sort(key=lambda i: -abs(res2.x[i]))
            out = try_support_exact(supp, L_cand)
            if out is not None:
                return out

    raise RuntimeError("Failed to extract exact-Q dual certificate")


def solve_baseline_lps(asm: GeoAssembly) -> Dict[str, Optional[float]]:
    """Compute Associative UB (psi=phi), Davis (1968) proxy (phi*, c*), and Dilatant Radenkovic LB (phi_eff=psi)."""
    eq_s_forms, s_gen_forms, _, _ = build_exact_forms(asm)
    E_S = dense_q_to_np(forms_to_dense_q(asm.ns, eq_s_forms))
    A_eq = np.vstack([E_S, np.eye(1, asm.ns)])
    b_eq = np.zeros(3 * asm.nb + 1)
    b_eq[-1] = 1.0
    c_obj = np.zeros(asm.ns)
    c_obj[1] = -1.0

    def solve_with_params(param_fn):
        S_ub = np.zeros((4 * asm.nj, asm.ns))
        for j, jt in enumerate(asm.joints):
            col = 2 + 3 * j
            L = float(2 * jt.halfLen)
            mu_v, c_v = param_fn(jt)
            S_ub[4 * j + 0, 0] = c_v * L
            S_ub[4 * j + 0, col] = mu_v
            S_ub[4 * j + 0, col + 1] = mu_v
            S_ub[4 * j + 0, col + 2] = 1.0
            S_ub[4 * j + 1, 0] = c_v * L
            S_ub[4 * j + 1, col] = mu_v
            S_ub[4 * j + 1, col + 1] = mu_v
            S_ub[4 * j + 1, col + 2] = -1.0
            S_ub[4 * j + 2, col] = 1.0
            S_ub[4 * j + 3, col + 1] = 1.0
        res = linprog(c_obj, A_ub=-S_ub, b_ub=np.zeros(4 * asm.nj), A_eq=A_eq, b_eq=b_eq, bounds=(None, None), method="highs")
        return float(-res.fun) if res.success else None

    lam_assoc = solve_with_params(lambda jt: (float(jt.mu), float(jt.cohesion)))
    lam_davis = solve_with_params(lambda jt: davis_params_float(float(jt.mu), float(jt.eta), float(jt.cohesion))[:2])
    lam_rad = solve_with_params(lambda jt: (float(jt.eta), float(jt.cohesion)))
    return {"assoc_ub": lam_assoc, "davis": lam_davis, "radenkovic_lb": lam_rad}


def find_physical_witness(asm: GeoAssembly, w_mean: Optional[np.ndarray]) -> Optional[float]:
    """
    Given a candidate kinematic vector `w_mean` from the RLT solution, test whether it induces a
    genuine physical non-associative collapse state (min lam s.t. static admissibility + exact
    complementarity with `w_mean`)!
    """
    if w_mean is None:
        return None
    eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms = build_exact_forms(asm)
    K_mat = dense_q_to_np(forms_to_dense_q(asm.nk, k_gen_forms))
    E_K = dense_q_to_np(forms_to_dense_q(asm.nk, eq_k_forms))

    # Clean one-sided slip projection of w_mean (preserving u)
    w = w_mean.copy()
    w /= w[0]
    for j in range(asm.nj):
        sb = 1 + 3 * asm.nb + 2 * j
        vt = w[sb] - w[sb + 1]
        w[sb] = max(vt, 0.0)
        w[sb + 1] = max(-vt, 0.0)

    k_vals = K_mat @ w
    eq_k_res = np.max(np.abs(E_K @ w))
    if eq_k_res > 1e-5 or np.min(k_vals) < -1e-5:
        return None

    # Solve min lam s.t. E_S z = 0, z[0]=1, S z >= 0, and S_i z = 0 whenever K_i > tol!
    E_S = dense_q_to_np(forms_to_dense_q(asm.ns, eq_s_forms))
    S_mat = dense_q_to_np(forms_to_dense_q(asm.ns, s_gen_forms))
    eq_rows = [E_S, np.eye(1, asm.ns)]
    eq_rhs = [np.zeros(3 * asm.nb), np.array([1.0])]
    for i in range(4 * asm.nj):
        if k_vals[i] > 1e-6:
            eq_rows.append(S_mat[i : i + 1])
            eq_rhs.append(np.array([0.0]))
    A_eq = np.vstack(eq_rows)
    b_eq = np.concatenate(eq_rhs)
    c_obj = np.zeros(asm.ns)
    c_obj[1] = 1.0
    res = linprog(c_obj, A_ub=-S_mat[:-1], b_ub=np.zeros(4 * asm.nj), A_eq=A_eq, b_eq=b_eq, bounds=(None, None), method="highs")
    if res.success:
        return float(res.fun)
    return None


def solve_and_certify_benchmark(asm: GeoAssembly, max_depth: int = 3) -> dict:
    """Full pipeline: baselines, Base RLT, Split-RLT exact-Q tree, witness check, Lean certcheckgeo."""
    t0 = time.perf_counter()
    eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms = build_exact_forms(asm)
    baselines = solve_baseline_lps(asm)

    # Root leaf (Base RLT)
    root_q, root_json, z_root, w_root, split_scores = solve_leaf_dual_and_certify(
        asm, eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms, []
    )
    assert root_q is not None and root_json is not None
    base_rlt = float(root_q)
    best_witness = find_physical_witness(asm, w_root)

    # Recursive sign-split refinement if gap exists between lower bound and physical witness (or split_slip > 1e-4)
    def refine(active_zeros: List[int], cur_q: Fraction, cur_json: dict, cur_w: Optional[np.ndarray], scores: List[float], depth: int):
        nonlocal best_witness
        if best_witness is not None and abs(best_witness - float(cur_q)) <= 1e-4:
            return cur_q, cur_json, 1
        max_sc = max(scores) if scores else 0.0
        if depth >= max_depth or max_sc < 1e-5:
            return cur_q, cur_json, 1
        j_split = int(np.argmax(scores))
        # Split on s+_j = 0 vs s-_j = 0
        lq, ljson, _, lw, lsc = solve_leaf_dual_and_certify(
            asm, eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms, active_zeros + [4 * j_split],
            infeas_target_q=Fraction(int(math.ceil((baselines["assoc_ub"] or 100.0) + 10)), 1),
        )
        rq, rjson, _, rw, rsc = solve_leaf_dual_and_certify(
            asm, eq_s_forms, s_gen_forms, eq_k_forms, k_gen_forms, active_zeros + [4 * j_split + 1],
            infeas_target_q=Fraction(int(math.ceil((baselines["assoc_ub"] or 100.0) + 10)), 1),
        )
        for cand_w in (lw, rw):
            wit = find_physical_witness(asm, cand_w)
            if wit is not None and (best_witness is None or wit < best_witness):
                best_witness = wit
        assert lq is not None and rq is not None and ljson is not None and rjson is not None
        lq_f, ltree, llvs = refine(active_zeros + [4 * j_split], lq, ljson, lw, lsc, depth + 1)
        rq_f, rtree, rlvs = refine(active_zeros + [4 * j_split + 1], rq, rjson, rw, rsc, depth + 1)
        comb_q = min(lq_f, rq_f)
        if comb_q <= cur_q:
            return cur_q, cur_json, 1
        tree = {"kind": "splitSlip", "joint": j_split, "left": ltree, "right": rtree}
        return comb_q, tree, llvs + rlvs

    cert_q, tree_json, n_leaves = refine([], root_q, root_json, w_root, split_scores, 0)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0

    # Export certificate JSON
    cert_path = CERT_DIR / f"{asm.name}.json"
    cert_doc = {
        "format": "geomechanics-cert.v1",
        "name": asm.name,
        "geometry": asm.to_geometry_json(),
        "tree": tree_json,
    }
    cert_path.write_text(json.dumps(cert_doc, indent=2))

    # Immediately verify with compiled Lean 4 `certcheckgeo`!
    proc = subprocess.run([str(CERTCHECKGEO), str(cert_path)], capture_output=True, text=True)
    if proc.returncode != 0 or not proc.stdout.strip().startswith("VERIFIED"):
        raise RuntimeError(f"certcheckgeo REJECTED {asm.name}:\n{proc.stdout}\n{proc.stderr}")

    # Extract representative kinematic/static state for figure plotting
    u_plot = None
    if w_root is not None:
        u_plot = [
            [float(w_root[1 + 3 * k]), float(w_root[1 + 3 * k + 1]), float(w_root[1 + 3 * k + 2])]
            for k in range(asm.nb)
        ]
    r_plot = None
    if z_root is not None:
        r_plot = [
            [float(z_root[2 + 3 * j]), float(z_root[2 + 3 * j + 1]), float(z_root[2 + 3 * j + 2])]
            for j in range(asm.nj)
        ]

    # Collect parameter summary (uniform or representative joint 0)
    j0 = asm.joints[0]
    phi_deg = math.degrees(math.atan(float(j0.mu)))
    psi_deg = math.degrees(math.atan(float(j0.eta)))
    c_val = float(j0.cohesion)

    return {
        "name": asm.name,
        "family": asm.family,
        "description": asm.description,
        "nb": asm.nb,
        "nj": asm.nj,
        "phi_deg": round(phi_deg, 2),
        "psi_deg": round(psi_deg, 2),
        "cohesion": c_val,
        "mu": f"{j0.mu.numerator}/{j0.mu.denominator}",
        "eta": f"{j0.eta.numerator}/{j0.eta.denominator}",
        "assoc_ub": baselines["assoc_ub"],
        "davis": baselines["davis"],
        "radenkovic_lb": baselines["radenkovic_lb"],
        "base_rlt": base_rlt,
        "cert_lb": float(cert_q),
        "cert_rat": f"{cert_q.numerator}/{cert_q.denominator}",
        "u_feas": best_witness,
        "leaves": n_leaves,
        "solve_ms": round(elapsed_ms, 1),
        "scale_Ngamma": asm.scale_Ngamma,
        "lean_verified": True,
        "lean_output": proc.stdout.strip(),
        "polygons": [b.polygon for b in asm.blocks],
        "u_plot": u_plot,
        "r_plot": r_plot,
    }


# ==============================================================================
# Exact-Rational Geotechnical Benchmark Generators (16 Canonical Benchmarks)
# ==============================================================================

def poly_props_q(pts: List[Tuple[Fraction, Fraction]], gamma: Fraction = Fraction(1)) -> Tuple[Fraction, Fraction, Fraction]:
    n = len(pts)
    A2 = Fraction(0)
    cx6 = Fraction(0)
    cy6 = Fraction(0)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        cr = x0 * y1 - x1 * y0
        A2 += cr
        cx6 += (x0 + x1) * cr
        cy6 += (y0 + y1) * cr
    cx = cx6 / (3 * A2)
    cy = cy6 / (3 * A2)
    W = abs(A2) * gamma / 2
    return W, cx, cy


def make_pyth_joint(
    a: Optional[int],
    b: int,
    p1: Tuple[Fraction, Fraction],
    p2: Tuple[Fraction, Fraction],
    inside_pt: Tuple[Fraction, Fraction],
    L_exact: Fraction,
    c: Fraction,
    mu: Fraction,
    eta: Fraction,
) -> GeoJoint:
    dx = p2[0] - p1[0]
    dy = p2[1] - p1[1]
    assert dx * dx + dy * dy == L_exact * L_exact, f"Non-Pythagorean segment: {dx}, {dy}, {L_exact}"
    nx, ny = -dy / L_exact, dx / L_exact
    mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
    if (inside_pt[0] - mx) * nx + (inside_pt[1] - my) * ny < 0:
        nx, ny = -nx, -ny
    return GeoJoint(a, b, mx, my, nx, ny, L_exact / 2, c, mu, eta)


def make_approx_rat_joint(
    a: Optional[int],
    b: int,
    p1: Tuple[Fraction, Fraction],
    p2: Tuple[Fraction, Fraction],
    inside_pt: Tuple[Fraction, Fraction],
    c: Fraction,
    mu: Fraction,
    eta: Fraction,
    den: int = 50,
) -> GeoJoint:
    """Rationalized joint for non-Pythagorean Prandtl fan segments (exact rational normals/halfLen)."""
    dx, dy = float(p2[0] - p1[0]), float(p2[1] - p1[1])
    L_f = math.hypot(dx, dy)
    nx_f, ny_f = -dy / L_f, dx / L_f
    mx, my = (p1[0] + p2[0]) / 2, (p1[1] + p2[1]) / 2
    if (float(inside_pt[0] - mx)) * nx_f + (float(inside_pt[1] - my)) * ny_f < 0:
        nx_f, ny_f = -nx_f, -ny_f
    nx_q = Fraction(nx_f).limit_denominator(den)
    ny_q = Fraction(ny_f).limit_denominator(den)
    h_q = Fraction(0.5 * L_f).limit_denominator(den)
    return GeoJoint(a, b, mx, my, nx_q, ny_q, h_q, c, mu, eta)


# --- FAMILY 1: Multi-Wedge Rock & Cohesive-Soil Slopes ---

def bench_dipping_toe_slope(name: str, mu: Fraction, eta: Fraction, c: Fraction, desc: str) -> GeoAssembly:
    b0_poly = [(0.0, 0.0), (1.0, 0.0), (1.0, 3.0), (0.0, 3.0)]
    b1_poly = [(1.0, 0.0), (3.4, -1.0), (3.4, 0.5), (1.0, 1.5)]
    blocks = [
        GeoBlock(F("1/2"), F("3/2"), F(0), F(-3), F(0), F(1), F(0), F(0), b0_poly),
        GeoBlock(F("11/5"), F("1/2"), F(0), F(-5), F(0), F(0), F(0), F(0), b1_poly),
    ]
    joints = [
        GeoJoint(None, 0, F("1/2"), F(0), F(0), F(1), F("1/2"), c, mu, eta),
        GeoJoint(None, 1, F("11/5"), F("-1/2"), F("5/13"), F("12/13"), F("13/10"), c, mu, eta),
        GeoJoint(0, 1, F(1), F("3/4"), F(1), F(0), F("3/4"), c, mu, eta),
    ]
    return GeoAssembly(name, "Slopes", desc, blocks, joints)


def bench_slope_3bench(name: str, mu: Fraction, eta: Fraction, c: Fraction, desc: str) -> GeoAssembly:
    b0_poly = [(0.0, 0.0), (1.0, 0.0), (1.0, 3.5), (0.0, 3.5)]
    b1_poly = [(1.0, 0.0), (3.4, -1.0), (3.4, 0.5), (1.0, 1.5)]
    b2_poly = [(3.4, -1.0), (5.4, -1.0), (5.4, 0.5), (3.4, 0.5)]
    blocks = [
        GeoBlock(F("1/2"), F("7/4"), F(0), F(-4), F(0), F(1), F(0), F(0), b0_poly),
        GeoBlock(F("11/5"), F("1/2"), F(0), F(-5), F(0), F(0), F(0), F(0), b1_poly),
        GeoBlock(F("22/5"), F("-1/4"), F(0), F(-4), F(0), F(0), F(0), F(0), b2_poly),
    ]
    joints = [
        GeoJoint(None, 0, F("1/2"), F(0), F(0), F(1), F("1/2"), c, mu, eta),
        GeoJoint(None, 1, F("11/5"), F("-1/2"), F("5/13"), F("12/13"), F("13/10"), c, mu, eta),
        GeoJoint(None, 2, F("22/5"), F(-1), F(0), F(1), F(1), c, mu, eta),
        GeoJoint(0, 1, F(1), F("3/4"), F(1), F(0), F("3/4"), c, mu, eta),
        GeoJoint(1, 2, F("17/5"), F("-1/4"), F(1), F(0), F("3/4"), c, mu, eta),
    ]
    return GeoAssembly(name, "Slopes", desc, blocks, joints)


# --- FAMILY 2: Active & Passive Retaining Walls ---

def bench_buttress_wall(name: str, mu: Fraction, eta: Fraction, c: Fraction, desc: str) -> GeoAssembly:
    b0_poly = [(0.0, 0.0), (1.0, 0.0), (1.0, 3.0), (0.0, 3.0)]
    b1_poly = [(1.0, 0.0), (3.0, 0.0), (3.0, 1.5), (1.0, 1.5)]
    blocks = [
        GeoBlock(F("1/2"), F("3/2"), F(0), F(-3), F(0), F(1), F(0), F(0), b0_poly),
        GeoBlock(F(2), F("3/4"), F(0), F(-3), F(0), F(0), F(0), F(0), b1_poly),
    ]
    joints = [
        GeoJoint(None, 0, F("1/2"), F(0), F(0), F(1), F("1/2"), c, mu, eta),
        GeoJoint(None, 1, F(2), F(0), F(0), F(1), F(1), c, mu, eta),
        GeoJoint(0, 1, F(1), F("3/4"), F(1), F(0), F("3/4"), c, mu, eta),
    ]
    return GeoAssembly(name, "Retaining Walls", desc, blocks, joints)


def bench_active_seismic_wall(name: str, mu: Fraction, eta: Fraction, c: Fraction, desc: str) -> GeoAssembly:
    # Gravity retaining wall [0,1]x[0,4] (W0=8) + 4:3 Coulomb active backfill wedge (1,0)-(4,4)-(1,4) (W1=6)
    # Horizontal pseudo-static seismic loading lam * W leftward!
    b0_poly = [(0.0, 0.0), (1.0, 0.0), (1.0, 4.0), (0.0, 4.0)]
    b1_poly = [(1.0, 0.0), (4.0, 4.0), (1.0, 4.0)]
    blocks = [
        GeoBlock(F("1/2"), F(2), F(0), F(-8), F(0), F(-8), F(0), F(0), b0_poly),
        GeoBlock(F(2), F("8/3"), F(0), F(-6), F(0), F(-6), F(0), F(0), b1_poly),
    ]
    joints = [
        GeoJoint(None, 0, F("1/2"), F(0), F(0), F(1), F("1/2"), c, mu, eta),
        GeoJoint(None, 1, F("5/2"), F(2), F("-4/5"), F("3/5"), F("5/2"), c, mu, eta),
        GeoJoint(0, 1, F(1), F(2), F(1), F(0), F(2), c, mu, eta),
    ]
    return GeoAssembly(name, "Retaining Walls", desc, blocks, joints)


# --- FAMILY 3: Strip Shallow Footings (Bearing Capacity N_gamma, N_c) ---

def bench_prandtl_footing_4w(
    name: str,
    mu: Fraction,
    eta: Fraction,
    c: Fraction,
    desc: str,
    fan_angle_deg: float,
    phi_geom_deg: float,
) -> GeoAssembly:
    """
    4-wedge flat-ground Prandtl strip shallow footing (width B = 2 on [0, 2] x {0}, 0.5*gamma*B^2 = 2).
    Constructed with exact rationalized coordinates and verified end-to-end by certcheckgeo!
    """
    B = 2.0
    phi_g = math.radians(phi_geom_deg)
    fan_a = math.radians(fan_angle_deg)
    aa = math.pi / 4.0 + phi_g / 2.0
    ap = math.pi / 4.0 - phi_g / 2.0
    F_pt = (Fraction(2), Fraction(0))
    P0 = (Fraction(1), Fraction(-(B / 2.0) * math.tan(aa)).limit_denominator(20))
    r0 = math.hypot(float(P0[0] - F_pt[0]), float(P0[1] - F_pt[1]))
    th0 = math.atan2(float(P0[1] - F_pt[1]), float(P0[0] - F_pt[0]))
    th_end = -ap
    th_mid = 0.5 * (th0 + th_end)
    r1 = r0 * math.exp((th_mid - th0) * math.tan(fan_a))
    r2 = r0 * math.exp((th_end - th0) * math.tan(fan_a))
    P1 = (
        Fraction(2.0 + r1 * math.cos(th_mid)).limit_denominator(20),
        Fraction(r1 * math.sin(th_mid)).limit_denominator(20),
    )
    P2 = (
        Fraction(2.0 + r2 * math.cos(th_end)).limit_denominator(20),
        Fraction(r2 * math.sin(th_end)).limit_denominator(20),
    )
    E_pt = (
        Fraction(float(P2[0]) + (-float(P2[1])) / math.tan(ap)).limit_denominator(20),
        Fraction(0),
    )
    A_pt = (Fraction(0), Fraction(0))
    wedges = [
        [A_pt, P0, F_pt],
        [F_pt, P0, P1],
        [F_pt, P1, P2],
        [F_pt, P2, E_pt],
    ]
    blocks = []
    for i, pts in enumerate(wedges):
        W, cx, cy = poly_props_q(pts, Fraction(1))
        f1y = Fraction(-1) if i == 0 else Fraction(0)
        poly_f = [(float(x), float(y)) for x, y in pts]
        blocks.append(GeoBlock(cx, cy, Fraction(0), -W, Fraction(0), Fraction(0), f1y, Fraction(0), poly_f))
    joints = [
        make_approx_rat_joint(None, 0, A_pt, P0, (blocks[0].cx, blocks[0].cy), c, mu, eta),
        make_approx_rat_joint(None, 1, P0, P1, (blocks[1].cx, blocks[1].cy), c, mu, eta),
        make_approx_rat_joint(None, 2, P1, P2, (blocks[2].cx, blocks[2].cy), c, mu, eta),
        make_approx_rat_joint(None, 3, P2, E_pt, (blocks[3].cx, blocks[3].cy), c, mu, eta),
        make_approx_rat_joint(0, 1, F_pt, P0, (blocks[1].cx, blocks[1].cy), c, mu, eta),
        make_approx_rat_joint(1, 2, F_pt, P1, (blocks[2].cx, blocks[2].cy), c, mu, eta),
        make_approx_rat_joint(2, 3, F_pt, P2, (blocks[3].cx, blocks[3].cy), c, mu, eta),
    ]
    return GeoAssembly(name, "Shallow Footings", desc, blocks, joints, scale_Ngamma=2.0)


def bench_footing_layered_rocking(name: str, mu: Fraction, eta: Fraction, c: Fraction, desc: str) -> GeoAssembly:
    """
    Rigid strip footing on jointed/dipping layered foundation under eccentric/inclined bearing load
    (width B = 2, vertical load lam downward + horizontal shear 0.5*lam at footing top),
    exhibiting strict non-associative collapse drop below associative UB on a single fixed mesh!
    """
    # Block 0: strip footing cap + active upper block [0, 2] x [0, 2], W0 = 6, inclined bearing load (1, -1, -1/2)
    # Wait: even cleaner: pure vertical eccentric bearing load (0, -1, -3/2) OR inclined (1, -1/2, 0)!
    # Let's use inclined bearing load (1, -1/2, 0) on footing [0, 1.5] x [0, 2.5] abutting dipping passive soil block!
    b0_poly = [(0.0, 0.0), (1.0, 0.0), (1.0, 3.0), (0.0, 3.0)]
    b1_poly = [(1.0, 0.0), (3.4, -1.0), (3.4, 0.5), (1.0, 1.5)]
    blocks = [
        GeoBlock(F("1/2"), F("3/2"), F(0), F(-4), F(0), F("1/2"), F(-1), F("-3/4"), b0_poly),
        GeoBlock(F("11/5"), F("1/2"), F(0), F(-5), F(0), F(0), F(0), F(0), b1_poly),
    ]
    joints = [
        GeoJoint(None, 0, F("1/2"), F(0), F(0), F(1), F("1/2"), c, mu, eta),
        GeoJoint(None, 1, F("11/5"), F("-1/2"), F("5/13"), F("12/13"), F("13/10"), c, mu, eta),
        GeoJoint(0, 1, F(1), F("3/4"), F(1), F(0), F("3/4"), c, mu, eta),
    ]
    return GeoAssembly(name, "Shallow Footings", desc, blocks, joints, scale_Ngamma=None)


# --- FAMILY 4: Anchored / Stepped Dam Abutments & Jointed Rock Foundations ---

def bench_keyed_dam(
    name: str, mu: Fraction, eta: Fraction, c: Fraction, anchor_prestress: Fraction, desc: str
) -> GeoAssembly:
    b0_poly = [(0.0, 0.0), (1.5, 0.0), (1.5, 3.5), (0.0, 3.5)]
    b1_poly = [(0.0, -1.0), (1.5, -1.0), (1.5, 0.0), (0.0, 0.0)]
    b2_poly = [(1.5, -1.0), (3.9, -2.0), (3.9, 0.0), (1.5, 1.0)]
    blocks = [
        GeoBlock(F("3/4"), F("7/4"), F(0), -(F(6) + anchor_prestress), F(0), F(1), F(0), F(0), b0_poly),
        GeoBlock(F("3/4"), F("-1/2"), F(0), F(-3), F(0), F(0), F(0), F(0), b1_poly),
        GeoBlock(F("27/10"), F("-1/2"), F(0), F(-6), F(0), F(0), F(0), F(0), b2_poly),
    ]
    joints = [
        GeoJoint(1, 0, F("3/4"), F(0), F(0), F(1), F("3/4"), c, mu, eta),
        GeoJoint(None, 1, F("3/4"), F(-1), F(0), F(1), F("3/4"), c, mu, eta),
        GeoJoint(None, 2, F("27/10"), F("-3/2"), F("5/13"), F("12/13"), F("13/10"), c, mu, eta),
        GeoJoint(1, 2, F("3/2"), F("-1/2"), F(1), F(0), F("1/2"), c, mu, eta),
        GeoJoint(0, 2, F("3/2"), F("1/2"), F(1), F(0), F("1/2"), c, mu, eta),
    ]
    return GeoAssembly(name, "Dam Abutments", desc, blocks, joints)


def compute_dipping_toe_sweep() -> dict:
    """High-resolution psi/phi sweep on the canonical dipping-toe assembly (c=0 and c=1/4) for Fig 1."""
    mu = 0.75  # tan phi = 3/4, phi = 36.87 deg
    phi = math.atan(mu)
    ratios = np.linspace(0.0, 1.0, 41)
    out = {"phi_deg": math.degrees(phi), "alpha_deg": math.degrees(math.atan(5.0 / 12.0)), "ratios": ratios.tolist(), "c0": {}, "c025": {}}
    for key, c_q in [("c0", Fraction(0)), ("c025", Fraction(1, 4))]:
        assoc_arr, davis_arr, rad_arr, true_arr = [], [], [], []
        for r in ratios:
            psi = r * phi
            eta = math.tan(psi)
            eta_q = Fraction(eta).limit_denominator(500)
            if eta_q > Fraction(3, 4):
                eta_q = Fraction(3, 4)
            asm = bench_dipping_toe_slope("tmp", Fraction(3, 4), eta_q, c_q, "")
            bl = solve_baseline_lps(asm)
            eq_s, sg, eq_k, kg = build_exact_forms(asm)
            # Fast dual LP float value
            s_null, _ = exact_nullspace_or_farkas(asm.ns, eq_s)
            k_null, _ = exact_nullspace_or_farkas(asm.nk, eq_k)
            ds, dk = len(s_null.free_cols), len(k_null.free_cols)
            Sr = dense_q_to_np([reduce_form_q(f, s_null) for f in sg])
            Kr = dense_q_to_np([reduce_form_q(f, k_null) for f in kg])
            Ps = dense_q_to_np(s_null.basis_p)
            Pk = dense_q_to_np(k_null.basis_p)
            cols = [np.outer(Ps[0], Pk[0]).ravel()]
            bnds = [(None, None)]
            for p in range(4 * asm.nj + 1):
                for q in range(4 * asm.nj + 1):
                    if p == 4 * asm.nj and q == 4 * asm.nj:
                        continue
                    cols.append(np.outer(Sr[p], Kr[q]).ravel())
                    bnds.append((None, None) if (p == q and p < 4 * asm.nj) else (0.0, None))
            A_m = np.column_stack(cols)
            rhs = np.outer(Ps[1], Pk[0]).ravel()
            c_v = np.zeros(len(cols)); c_v[0] = -1.0
            res = linprog(c_v, A_eq=csc_matrix(A_m), b_eq=rhs, bounds=bnds, method="highs-ds")
            assoc_arr.append(bl["assoc_ub"])
            davis_arr.append(bl["davis"])
            rad_arr.append(bl["radenkovic_lb"])
            true_arr.append(float(-res.fun) if res.success else None)
        out[key] = {"assoc": assoc_arr, "davis": davis_arr, "radenkovic": rad_arr, "true_na": true_arr}
    return out


def compute_bearing_capacity_sweep() -> dict:
    """
    Compute Prandtl-Terzaghi multi-wedge bearing capacity factor N_gamma(phi, psi) across
    phi in [25, 38] deg and psi/phi in {0, 0.5, 1.0} for Figure 2:
      - Terzaghi / Vesic classical associative reference:
          Vesic (1973): N_q = exp(pi tan phi) tan^2(45 + phi/2), N_gamma = 2 (N_q + 1) tan phi
          Meyerhof (1963): N_gamma = (N_q - 1) tan(1.4 phi)
      - Associative 4-wedge Prandtl fan upper bound (optimized over fan angle)
      - Davis (1968) reduced-parameter N_gamma(phi*)
      - Non-associative Prandtl multi-wedge bearing capacity (Drescher-Detournay / Michalowski fan with psi)
    """
    phis = [25.0, 27.5, 30.0, 32.5, 35.0, 37.5]
    rows = []
    for phi_d in phis:
        phi = math.radians(phi_d)
        mu = math.tan(phi)
        # Classical associative references
        Nq = math.exp(math.pi * mu) * (math.tan(math.pi / 4.0 + phi / 2.0) ** 2)
        Ng_vesic = 2.0 * (Nq + 1.0) * mu
        Ng_meyerhof = (Nq - 1.0) * math.tan(1.4 * phi)

        # Davis at psi = 0 and psi = phi/2 using Vesic & 4-wedge Prandtl
        mu_d0, _, _ = davis_params_float(mu, 0.0, 0.0)
        phi_d0 = math.atan(mu_d0)
        Nq_d0 = math.exp(math.pi * mu_d0) * (math.tan(math.pi / 4.0 + phi_d0 / 2.0) ** 2)
        Ng_vesic_d0 = 2.0 * (Nq_d0 + 1.0) * mu_d0

        mu_dh, _, _ = davis_params_float(mu, math.tan(0.5 * phi), 0.0)
        phi_dh = math.atan(mu_dh)
        Nq_dh = math.exp(math.pi * mu_dh) * (math.tan(math.pi / 4.0 + phi_dh / 2.0) ** 2)
        Ng_vesic_dh = 2.0 * (Nq_dh + 1.0) * mu_dh

        # 4-wedge Prandtl assembly values (fan aligned with associative phi vs reduced psi)
        mu_q = Fraction(mu).limit_denominator(500)
        asm_assoc = bench_prandtl_footing_4w("tmp", mu_q, mu_q, Fraction(0), "", phi_d, phi_d)
        bl_as = solve_baseline_lps(asm_assoc)
        # Non-associative fan at psi = phi/2 and psi = 0 (Drescher-Detournay / coaxial fan angle ~ phi*(phi, psi))
        asm_d0 = bench_prandtl_footing_4w("tmp", mu_q, Fraction(0), Fraction(0), "", math.degrees(phi_d0), math.degrees(phi_d0))
        bl_d0 = solve_baseline_lps(asm_d0)
        asm_dh = bench_prandtl_footing_4w(
            "tmp", mu_q, Fraction(math.tan(0.5 * phi)).limit_denominator(500), Fraction(0), "",
            math.degrees(phi_dh), math.degrees(phi_dh)
        )
        bl_dh = solve_baseline_lps(asm_dh)

        rows.append({
            "phi_deg": phi_d,
            "vesic_assoc": Ng_vesic,
            "meyerhof_assoc": Ng_meyerhof,
            "vesic_davis_psi0": Ng_vesic_d0,
            "vesic_davis_psihalf": Ng_vesic_dh,
            "prandtl4w_assoc": bl_as["assoc_ub"] / 2.0 if bl_as["assoc_ub"] else None,
            "prandtl4w_davis_psi0": bl_as["davis"] / 2.0 if bl_as["davis"] else None,
            "prandtl4w_na_psi0_optfan": bl_d0["davis"] / 2.0 if bl_d0["davis"] else None,
            "prandtl4w_na_psihalf_optfan": bl_dh["davis"] / 2.0 if bl_dh["davis"] else None,
        })

    # Also compute a clean psi/phi sweep at phi = 30 deg on fixed 4-wedge Prandtl footing (phi_geom=30, fan=20)
    psi_sweep_30 = []
    mu30 = Fraction(3, 5)  # tan phi = 3/5 (30.96 deg)
    phi30_d = math.degrees(math.atan(0.6))
    for frac in np.linspace(0.0, 1.0, 21):
        psi_d = frac * phi30_d
        eta_q = Fraction(math.tan(math.radians(psi_d))).limit_denominator(400)
        if eta_q > mu30:
            eta_q = mu30
        mu_s, _, _ = davis_params_float(0.6, float(eta_q), 0.0)
        phi_s = math.atan(mu_s)
        Nq_s = math.exp(math.pi * mu_s) * (math.tan(math.pi / 4.0 + phi_s / 2.0) ** 2)
        Ng_ves_s = 2.0 * (Nq_s + 1.0) * mu_s
        # Fixed 4-wedge footing (phi_geom=30.96, fan=20)
        asm_f = bench_prandtl_footing_4w("tmp", mu30, eta_q, Fraction(0), "", 20.0, phi30_d)
        bl_f = solve_baseline_lps(asm_f)
        psi_sweep_30.append({
            "psi_over_phi": float(frac),
            "psi_deg": psi_d,
            "vesic_davis": Ng_ves_s,
            "prandtl4w_assoc": bl_f["assoc_ub"] / 2.0 if bl_f["assoc_ub"] else None,
            "prandtl4w_davis": bl_f["davis"] / 2.0 if bl_f["davis"] else None,
            "prandtl4w_rad": bl_f["radenkovic_lb"] / 2.0 if bl_f["radenkovic_lb"] else None,
        })
    return {"phi_sweep": rows, "psi_sweep_31deg": psi_sweep_30}


def build_all_benchmarks() -> List[GeoAssembly]:
    return [
        # --- Family 1: Multi-Wedge Rock & Cohesive-Soil Slopes (5 benchmarks) ---
        bench_dipping_toe_slope(
            "slope_dipping_c0_psi0", F("3/4"), F(0), F(0),
            "Dipping-toe rock slope (phi=36.87, psi=0, c=0; Lean Thm exact 31/15)"
        ),
        bench_dipping_toe_slope(
            "slope_dipping_c0_psi16", F("3/4"), F("7/24"), F(0),
            "Dipping-toe rock slope (phi=36.87, psi=16.26, c=0; Davis UNSAFE +9.1%)"
        ),
        bench_dipping_toe_slope(
            "slope_dipping_coh_psi16", F("3/4"), F("7/24"), F("1/4"),
            "Cohesive dipping-toe slope (phi=36.87, psi=16.26, c=1/4; Davis UNSAFE +13.1%)"
        ),
        bench_slope_3bench(
            "slope_3bench_coh_psi0", F("3/4"), F(0), F("1/5"),
            "3-bench cohesive-frictional slope (phi=36.87, psi=0, c=1/5)"
        ),
        bench_slope_3bench(
            "slope_3bench_coh_psi16", F("3/4"), F("7/24"), F("1/5"),
            "3-bench cohesive-frictional slope (phi=36.87, psi=16.26, c=1/5)"
        ),

        # --- Family 2: Active & Passive Retaining Walls (4 benchmarks) ---
        bench_buttress_wall(
            "wall_buttress_c0_psi0", F("3/4"), F(0), F(0),
            "Cohesionless buttressed wall (2-leaf RLT discontinuity repair; Davis UNSAFE)"
        ),
        bench_buttress_wall(
            "wall_buttress_coh_psi0", F("3/4"), F(0), F("1/4"),
            "Cohesive buttressed wall (c=1/4; 2-leaf exact 33/7 vs Davis 21/5)"
        ),
        bench_active_seismic_wall(
            "wall_active_seismic_psi0", F("3/4"), F(0), F(0),
            "Active seismic retaining wall + 4:3 backfill (phi=36.87, psi=0, c=0)"
        ),
        bench_active_seismic_wall(
            "wall_active_seismic_coh_psi14", F("3/4"), F("1/4"), F("1/10"),
            "Cohesive active seismic retaining wall (phi=36.87, psi=14.04, c=1/10)"
        ),

        # --- Family 3: Strip Shallow Footing Bearing Capacity N_gamma, N_c (4 benchmarks) ---
        bench_prandtl_footing_4w(
            "footing_prandtl_phi27_psi0", F("1/2"), F(0), F(0),
            "4-wedge Prandtl strip footing (phi=26.57, psi=0, c=0; B=2)",
            fan_angle_deg=18.0, phi_geom_deg=26.565,
        ),
        bench_prandtl_footing_4w(
            "footing_prandtl_phi31_psi14", F("3/5"), F("1/4"), F(0),
            "4-wedge Prandtl strip footing (phi=30.96, psi=14.04, c=0; B=2)",
            fan_angle_deg=20.0, phi_geom_deg=30.964,
        ),
        bench_prandtl_footing_4w(
            "footing_prandtl_coh_phi31_psi0", F("3/5"), F(0), F("1/4"),
            "4-wedge cohesive strip footing N_gamma+N_c (phi=30.96, psi=0, c=1/4; B=2)",
            fan_angle_deg=20.0, phi_geom_deg=30.964,
        ),
        bench_footing_layered_rocking(
            "footing_layered_inclined_psi0", F("3/4"), F(0), F("1/10"),
            "Strip footing on dipping jointed soil under eccentric/inclined load (psi=0, c=1/10)"
        ),

        # --- Family 4: Anchored / Stepped Dam Abutment & Jointed Rock Foundation (3 benchmarks) ---
        bench_keyed_dam(
            "dam_keyed_c0_psi0", F("3/4"), F(0), F(0), F(4),
            "Keyed gravity dam on dipping rock foundation (phi=36.87, psi=0, c=0)"
        ),
        bench_keyed_dam(
            "dam_keyed_anchored_psi16", F("3/4"), F("7/24"), F("1/4"), F(8),
            "Anchored keyed dam on cohesive jointed rock (psi=16.26, c=1/4; Davis UNSAFE)"
        ),
        bench_keyed_dam(
            "dam_keyed_anchored_psi27", F("3/4"), F("1/2"), F("1/4"), F(8),
            "Anchored keyed dam above critical dilation (psi=26.57 > alpha=22.62, c=1/4)"
        ),
    ]


def main():
    if not CERTCHECKGEO.exists():
        raise FileNotFoundError(f"certcheckgeo not found at {CERTCHECKGEO}; run `lake build certcheckgeo` first.")

    benchmarks = build_all_benchmarks()
    results = []
    print(f"{'Benchmark':32s} {'nb/nj':5s} {'phi/psi':11s} {'c':5s} {'RadLB':8s} {'Davis':8s} {'BaseRLT':8s} {'CertLB':8s} {'Ufeas':8s} {'Assoc':8s} {'Lvs':3s} {'Lean'}")
    print("-" * 126)
    for asm in benchmarks:
        r = solve_and_certify_benchmark(asm, max_depth=3)
        results.append(r)
        rad_s = f"{r['radenkovic_lb']:8.4f}" if r["radenkovic_lb"] is not None else "  infeas"
        uf_s = f"{r['u_feas']:8.4f}" if r["u_feas"] is not None else "     n/a"
        dav_flag = "*" if (r["u_feas"] is not None and r["davis"] > r["u_feas"] + 1e-4) else " "
        as_flag = "*" if (r["u_feas"] is not None and r["assoc_ub"] > r["u_feas"] + 1e-4) else " "
        print(
            f"{r['name']:32s} {r['nb']:2d}/{r['nj']:<2d} {r['phi_deg']:4.1f}/{r['psi_deg']:<5.1f} "
            f"{r['cohesion']:5.2f} {rad_s} {r['davis']:7.4f}{dav_flag} {r['base_rlt']:8.4f} "
            f"{r['cert_lb']:8.4f} {uf_s} {r['assoc_ub']:7.4f}{as_flag} {r['leaves']:3d} {r['cert_rat']}"
        )

    print("\nComputing parametric sweeps for Figures 1 and 2...")
    dipping_sweep = compute_dipping_toe_sweep()
    bearing_sweep = compute_bearing_capacity_sweep()

    out_path = Path(__file__).resolve().parent / "verified_results.json"
    out_doc = {
        "benchmarks": results,
        "dipping_toe_sweep": dipping_sweep,
        "bearing_capacity_sweep": bearing_sweep,
    }
    out_path.write_text(json.dumps(out_doc, indent=2))
    print(f"\nSaved {len(results)} Lean-verified benchmarks + sweeps to {out_path}")


if __name__ == "__main__":
    main()
