#!/usr/bin/env python3
"""
Gate 2 Publishable Engineering Landmarks for UnifiedContinuum (`certcheckmesh2d`)
Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Generates exact-Q (`unified-mesh-2d.v1`) problem specifications and certificates for four
non-manufactured 2D continuum engineering benchmarks solved numerically with Clarabel,
projected to exact rational arithmetic with ZERO equilibrium/jump/BC/yield/continuity residual,
and verified end-to-end by `.lake/build/bin/certcheckmesh2d --problem <prob> <cert>`:

  1. Re-Entrant L-Bracket Corbel Shelf (Plane-Stress Linear Elasticity, E=1, nu=1/4)
     - Non-rectangular 6-coarse-tri L-bracket with r^{-0.4555} re-entrant corner singularity
     - Two-sided Bochner continuum energy bracket [lo, hi] demonstration (mesh ladder N=2, 4)
  2. Prandtl Strip Footing Indentation Punch (Plane-Strain von Mises, k=1)
     - 4-coarse-tri domain with symmetry roller & NON-MATCHING static radial fan vs
       kinematic criss-cross Cartesian mesh (exact div u = 0 in Q)
     - Two-sided unrestricted-continuum capacity bracket straddling Prandtl's exact
       continuum collapse load 2 + pi = 5.141593 on [0,4]x[0,2]
  3. 45-deg Inclined Frictional Soil Slope (Mohr-Coulomb, phi=30 deg, c*cos(phi)=1)
     - Non-rectangular 2-coarse-tri 45-deg trapezoid with symmetry roller & NON-MATCHING
       static radial fan vs kinematic criss-cross mesh (exact associative dilatancy in Q)
     - Two-sided unrestricted-continuum capacity bracket straddling Sokolovskii's exact
       continuum capacity 2(3*exp((pi/2)*tan(30 deg)) - 1) = 12.859794 on this domain
  4. Trapezoidal Masonry Gravity Dam (Heyman Rigid No-Tension Masonry, S=0, sigma <= 0)
     - Non-rectangular 2-coarse-tri trapezoidal dam under dead self-weight body force +
       affine hydrostatic water pressure p(y) = lam * (2 - y), 71-tri toe-fan mesh
     - Two-sided unrestricted-continuum capacity bracket [4.366, 5.452] (note: naive base
       overturning gives 23/4 = 5.750, while an analytical straight crack from (0, 1/3)
       to the toe (3, 0) gives the tighter hand upper bound 27/5 = 5.400)
"""

from __future__ import annotations

import json
import math
import subprocess
import time
from fractions import Fraction
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import clarabel
import numpy as np
import scipy.linalg as sla
import scipy.sparse as sp
from sympy import Rational
from sympy.polys.domains import QQ
from sympy.polys.matrices import DomainMatrix

LEAN_ROOT = Path(__file__).resolve().parents[3] / "lean"
BENCH_DIR = LEAN_ROOT / "UnifiedContinuum" / "benchmarks"
CERTCHECK_BIN = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckmesh2d"

PtQ = Tuple[Fraction, Fraction]
TriQ = Tuple[PtQ, PtQ, PtQ]


# =============================================================================
# Exact-Q Formatting & Geometry Primitives
# =============================================================================

def q_str(q: Fraction) -> str:
    if q.denominator == 1:
        return str(q.numerator)
    return f"{q.numerator}/{q.denominator}"


def q_pt(p: PtQ) -> List[str]:
    return [q_str(p[0]), q_str(p[1])]


def q_tri(t: TriQ) -> List[List[str]]:
    return [q_pt(t[0]), q_pt(t[1]), q_pt(t[2])]


def q_aff_scalar(c0: Fraction, cx: Fraction, cy: Fraction) -> List[str]:
    return [q_str(c0), q_str(cx), q_str(cy)]


def q_aff_vec(vx: Tuple[Fraction, Fraction, Fraction],
              vy: Tuple[Fraction, Fraction, Fraction]) -> List[List[str]]:
    return [q_aff_scalar(*vx), q_aff_scalar(*vy)]


def q_aff_sym2(sxx: Tuple[Fraction, Fraction, Fraction],
               syy: Tuple[Fraction, Fraction, Fraction],
               sxy: Tuple[Fraction, Fraction, Fraction]) -> List[List[str]]:
    return [q_aff_scalar(*sxx), q_aff_scalar(*syy), q_aff_scalar(*sxy)]


def q_round(val: float, den: int) -> Fraction:
    return Fraction(int(round(val * den)), den)


def tri_det2_q(t: TriQ) -> Fraction:
    (x0, y0), (x1, y1), (x2, y2) = t
    return (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)


def tri_xmin_q(t: TriQ) -> Fraction:
    return min(t[0][0], t[1][0], t[2][0])


def pt_in_tri_q(t: TriQ, p: PtQ) -> bool:
    (x0, y0), (x1, y1), (x2, y2) = t
    px, py = p
    d = tri_det2_q(t)
    assert d > 0
    e0 = (x1 - x0) * (py - y0) - (y1 - y0) * (px - x0)
    e1 = (x2 - x1) * (py - y1) - (y2 - y1) * (px - x1)
    e2 = (x0 - x2) * (py - y2) - (y0 - y2) * (px - x2)
    return e0 >= 0 and e1 >= 0 and e2 >= 0


def tri_subset_q(fine: TriQ, coarse: TriQ) -> bool:
    return all(pt_in_tri_q(coarse, v) for v in fine)


def aff_scalar_from_verts_q(t: TriQ, u0: Fraction, u1: Fraction, u2: Fraction) -> Tuple[Fraction, Fraction, Fraction]:
    (x0, y0), (x1, y1), (x2, y2) = t
    d = tri_det2_q(t)
    assert d > 0
    cx = ((u1 - u0) * (y2 - y0) - (u2 - u0) * (y1 - y0)) / d
    cy = ((x1 - x0) * (u2 - u0) - (x2 - x0) * (u1 - u0)) / d
    c0 = u0 - cx * x0 - cy * y0
    return (c0, cx, cy)


def eval_aff_q(a: Tuple[Fraction, Fraction, Fraction], p: PtQ) -> Fraction:
    return a[0] + a[1] * p[0] + a[2] * p[1]


def seg_param_t_q(A: PtQ, B: PtQ, P: PtQ) -> Optional[Fraction]:
    """If P lies on segment A -> B (t in [0, 1]), return exact rational t."""
    dx = B[0] - A[0]
    dy = B[1] - A[1]
    if dx != 0:
        t = (P[0] - A[0]) / dx
    elif dy != 0:
        t = (P[1] - A[1]) / dy
    else:
        return None
    if t < 0 or t > 1:
        return None
    if A[0] + t * dx == P[0] and A[1] + t * dy == P[1]:
        return t
    return None


def isqrt_ceil_rat(q: Fraction, prec_den: int = 100000) -> Fraction:
    """Return exact rational h >= sqrt(q) (i.e., h >= 0 and h^2 >= q) with denominator prec_den."""
    if q <= 0:
        return Fraction(0)
    # Want (m / D)^2 >= num / den <=> m^2 * den >= num * D^2
    num = q.numerator * prec_den * prec_den
    den = q.denominator
    target = (num + den - 1) // den  # ceil(q * D^2)
    m = math.isqrt(target)
    while m * m * den < num:
        m += 1
    h = Fraction(m, prec_den)
    assert h * h >= q
    return h


# =============================================================================
# Exact Sparse Rational Projection: A_Q x_Q = b_Q with ZERO Residual
# =============================================================================

def _frac_to_qq(f: Fraction):
    return QQ(int(f.numerator), int(f.denominator))


def _qq_to_frac(v) -> Fraction:
    r = Rational(v)
    return Fraction(int(r.p), int(r.q))


def exact_rational_project(
    eq_rows_q: List[Tuple[Dict[int, Fraction], Fraction]],
    n_vars: int,
    x_flt: np.ndarray,
    free_den: int = 10000,
    fixed_vars: Optional[Dict[int, Fraction]] = None,
) -> List[Fraction]:
    """
    Given an exact rational linear system A_Q x = b_Q and a float64 near-solution x_flt,
    find an EXACT rational vector x_Q satisfying A_Q x_Q == b_Q identically:
      1. Identify a linearly independent row set R and well-conditioned pivot columns P via QR.
      2. Round free columns F to exact rationals with denominator `free_den` (respecting `fixed_vars`).
      3. Solve the square sparse nonsingular system A[R, P] x_P = b[R] - A[R, F] x_F in exact QQ
         via SymPy DomainMatrix.lu_solve (fallback: rref).
      4. Verify A_Q x_Q == b_Q on ALL rows (including redundant rows) in exact Python Fraction.
    """
    m_all = len(eq_rows_q)
    fixed_vars = dict(fixed_vars or {})
    if m_all == 0:
        return [fixed_vars[j] if j in fixed_vars else q_round(float(x_flt[j]), free_den) for j in range(n_vars)]

    # First substitute fixed_vars into eq_rows_q so fixed columns are eliminated before QR!
    unfixed_cols = [j for j in range(n_vars) if j not in fixed_vars]
    col_to_sub = {c: idx for idx, c in enumerate(unfixed_cols)}
    red_rows: List[Tuple[Dict[int, Fraction], Fraction]] = []
    for row, bi in eq_rows_q:
        rhs = bi
        new_r: Dict[int, Fraction] = {}
        for j, v in row.items():
            if j in fixed_vars:
                rhs -= v * fixed_vars[j]
            elif v != 0:
                new_r[col_to_sub[j]] = v
        if new_r:
            red_rows.append((new_r, rhs))
        else:
            if rhs != 0:
                raise AssertionError(f"Inconsistent fixed variables: 0 != {rhs}")

    n_sub = len(unfixed_cols)
    m_red = len(red_rows)
    if m_red == 0:
        return [fixed_vars[j] if j in fixed_vars else q_round(float(x_flt[j]), free_den) for j in range(n_vars)]

    A_dense = np.zeros((m_red, n_sub), dtype=np.float64)
    for i, (row, _) in enumerate(red_rows):
        for j, v in row.items():
            A_dense[i, j] = float(v)

    # Select linearly independent rows via pivoted QR on A^T
    _, R_r, piv_r = sla.qr(A_dense.T, mode="economic", pivoting=True)
    diag_r = np.abs(np.diag(R_r))
    tol_r = max(A_dense.shape) * np.finfo(float).eps * (diag_r[0] if len(diag_r) > 0 else 1.0) * 100.0
    rank = int(np.sum(diag_r > tol_r))
    indep_rows = sorted(int(piv_r[k]) for k in range(rank))

    # Select `rank` well-conditioned pivot columns via pivoted QR on A[indep_rows, :]
    A_sub = A_dense[indep_rows, :]
    _, R_c, piv_c = sla.qr(A_sub, mode="economic", pivoting=True)
    diag_c = np.abs(np.diag(R_c))
    eff_rank = int(np.sum(diag_c > tol_r))
    assert eff_rank == rank, f"Column rank {eff_rank} < row rank {rank}!"

    piv_sub_cols = [int(piv_c[k]) for k in range(rank)]
    piv_sub_set = set(piv_sub_cols)
    piv_pos = {c: idx for idx, c in enumerate(piv_sub_cols)}

    # Round free columns
    x_sub_q: List[Optional[Fraction]] = [None] * n_sub
    for j in range(n_sub):
        if j not in piv_sub_set:
            x_sub_q[j] = q_round(float(x_flt[unfixed_cols[j]]), free_den)

    # Assemble square sparse QQ matrix A_P and RHS vector rhs_P = b_R - A_F x_F
    mat_dict: Dict[int, Dict[int, object]] = {}
    rhs_dict: Dict[int, Dict[int, object]] = {}
    for ri, orig_i in enumerate(indep_rows):
        row_q, b_i = red_rows[orig_i]
        rhs_val = b_i
        r_entries: Dict[int, object] = {}
        for j, v in row_q.items():
            if j in piv_pos:
                r_entries[piv_pos[j]] = _frac_to_qq(v)
            else:
                rhs_val -= v * x_sub_q[j]  # type: ignore
        if r_entries:
            mat_dict[ri] = r_entries
        if rhs_val != 0:
            rhs_dict[ri] = {0: _frac_to_qq(rhs_val)}

    dm_A = DomainMatrix(mat_dict, (rank, rank), QQ)
    dm_b = DomainMatrix(rhs_dict, (rank, 1), QQ)
    dm_x = dm_A.lu_solve(dm_b)
    sol_dense = dm_x.to_list_flat()
    for k, sub_col in enumerate(piv_sub_cols):
        x_sub_q[sub_col] = _qq_to_frac(sol_dense[k])

    out: List[Fraction] = [Fraction(0)] * n_vars
    for j, v in fixed_vars.items():
        out[j] = v
    for j, orig_col in enumerate(unfixed_cols):
        assert x_sub_q[j] is not None
        out[orig_col] = x_sub_q[j]  # type: ignore

    # Verify ALL original rows in exact Fraction (including redundant rows!)
    for i, (row_q, b_i) in enumerate(eq_rows_q):
        lhs = sum((v * out[j] for j, v in row_q.items()), Fraction(0))
        if lhs != b_i:
            raise AssertionError(f"Exact rational residual on row {i}: {lhs} != {b_i} (diff={float(lhs - b_i):.3e})")
    return out


# =============================================================================
# Generic Mesh Problem & Exact-Q Certificate Builder
# =============================================================================

class CoarseRegion:
    def __init__(self, tri: TriQ, mat: dict, body_dead: PtQ, body_live: PtQ):
        assert tri_det2_q(tri) > 0, f"Coarse tri must be CCW: {tri}"
        self.tri = tri
        self.mat = mat
        self.body_dead = body_dead
        self.body_live = body_live

    def to_json(self) -> dict:
        return {
            "tri": q_tri(self.tri),
            "mat": self.mat,
            "body_dead": q_pt(self.body_dead),
            "body_live": q_pt(self.body_live),
        }


class BdrySeg:
    def __init__(self, p: PtQ, q: PtQ, bc_x: dict, bc_y: dict):
        self.p = p
        self.q = q
        self.bc_x = bc_x
        self.bc_y = bc_y

    def to_json(self) -> dict:
        return {
            "p": q_pt(self.p),
            "q": q_pt(self.q),
            "bc_x": self.bc_x,
            "bc_y": self.bc_y,
        }


def bc_dir(c0=Fraction(0), cx=Fraction(0), cy=Fraction(0)) -> dict:
    return {"kind": "dirichlet", "g": q_aff_scalar(c0, cx, cy)}


def bc_neu(
    t0=(Fraction(0), Fraction(0), Fraction(0)),
    t1=(Fraction(0), Fraction(0), Fraction(0)),
) -> dict:
    return {"kind": "neumann", "t0": q_aff_scalar(*t0), "t1": q_aff_scalar(*t1)}


def parse_bc_aff(bc: dict, key: str) -> Tuple[Fraction, Fraction, Fraction]:
    return tuple(Fraction(s) for s in bc[key])  # type: ignore


def build_stress_cert_json(
    regions: List[CoarseRegion],
    bdry_segs: List[BdrySeg],
    nodes_q: List[PtQ],
    tris: List[Tuple[int, int, int]],
    tri_region: List[int],
    sigma_nodal_q: List[Tuple[Tuple[Fraction, Fraction, Fraction],
                              Tuple[Fraction, Fraction, Fraction],
                              Tuple[Fraction, Fraction, Fraction]]],
    lam_q: Fraction,
) -> dict:
    """Assemble exact-Q MeshStressCert2D JSON (region-grouped & xminQ-sorted, mated interior pairs, bdry sub-segs)."""
    n_reg = len(regions)
    # Convert nodal stresses (sxx, syy, sxy at v0, v1, v2) to affine AffSym2Rat per triangle
    tri_aff: List[Tuple[Tuple[Fraction, Fraction, Fraction],
                        Tuple[Fraction, Fraction, Fraction],
                        Tuple[Fraction, Fraction, Fraction]]] = []
    fine_groups: List[List[dict]] = [[] for _ in range(n_reg)]
    edge_map: Dict[Tuple[PtQ, PtQ], Tuple[PtQ, PtQ, tuple]] = {}

    for t_idx, (a, b, c) in enumerate(tris):
        tri_q: TriQ = (nodes_q[a], nodes_q[b], nodes_q[c])
        assert tri_det2_q(tri_q) > 0
        rg = tri_region[t_idx]
        assert tri_subset_q(tri_q, regions[rg].tri), f"Fine tri {t_idx} outside coarse region {rg}!"
        s0, s1, s2 = sigma_nodal_q[t_idx]
        sxx = aff_scalar_from_verts_q(tri_q, s0[0], s1[0], s2[0])
        syy = aff_scalar_from_verts_q(tri_q, s0[1], s1[1], s2[1])
        sxy = aff_scalar_from_verts_q(tri_q, s0[2], s1[2], s2[2])
        sig = (sxx, syy, sxy)
        tri_aff.append(sig)
        bd = regions[rg].body_dead
        bl = regions[rg].body_live
        body = (bd[0] + lam_q * bl[0], bd[1] + lam_q * bl[1])
        # Verify exact equilibrium div sigma + body == 0
        assert sxx[1] + sxy[2] + body[0] == 0, f"Equil X failed on tri {t_idx}"
        assert sxy[1] + syy[2] + body[1] == 0, f"Equil Y failed on tri {t_idx}"
        fine_groups[rg].append((tri_xmin_q(tri_q), {
            "tri": q_tri(tri_q),
            "s": q_aff_sym2(*sig),
            "body": q_pt(body),
        }))
        # Half-edges of T: (v1->v2), (v2->v0), (v0->v1)
        for p, q in [(tri_q[1], tri_q[2]), (tri_q[2], tri_q[0]), (tri_q[0], tri_q[1])]:
            assert (p, q) not in edge_map
            edge_map[(p, q)] = (p, q, sig)

    # Sort each fine group by xminQ
    fine_groups_sorted = [
        [item[1] for item in sorted(grp, key=lambda x: x[0])]
        for grp in fine_groups
    ]

    # Pair interior half-edges and collect boundary half-edges
    interior_pairs = []
    bdry_edges = []
    visited = set()
    for (p, q), (_, _, sig1) in edge_map.items():
        if (p, q) in visited:
            continue
        if (q, p) in edge_map:
            _, _, sig2 = edge_map[(q, p)]
            visited.add((p, q))
            visited.add((q, p))
            interior_pairs.append([
                {"p": q_pt(p), "q": q_pt(q), "s": q_aff_sym2(*sig1)},
                {"p": q_pt(q), "q": q_pt(p), "s": q_aff_sym2(*sig2)},
            ])
        else:
            visited.add((p, q))
            bdry_edges.append((p, q, sig1))

    # Match boundary half-edges onto coarse bdry_segs consecutively [0..1]
    bdry_sub_groups = []
    used_bdry = 0
    for seg in bdry_segs:
        subs = []
        for (p, q, sig) in bdry_edges:
            t0 = seg_param_t_q(seg.p, seg.q, p)
            t1 = seg_param_t_q(seg.p, seg.q, q)
            if t0 is not None and t1 is not None and t0 < t1:
                subs.append((t0, t1, {
                    "t0": q_str(t0),
                    "t1": q_str(t1),
                    "edge": {"p": q_pt(p), "q": q_pt(q), "s": q_aff_sym2(*sig)},
                }))
        subs.sort(key=lambda x: x[0])
        assert len(subs) > 0 and subs[0][0] == 0 and subs[-1][1] == 1, f"Bdry seg {seg.p}->{seg.q} incomplete: {[(a,b) for a,b,_ in subs]}"
        for k in range(len(subs) - 1):
            assert subs[k][1] == subs[k + 1][0], f"Gap in bdry seg {seg.p}->{seg.q}"
        used_bdry += len(subs)
        bdry_sub_groups.append([item[2] for item in subs])
    assert used_bdry == len(bdry_edges), f"Unmatched boundary edges: {used_bdry} != {len(bdry_edges)}"

    return {
        "fine_groups": fine_groups_sorted,
        "interior_pairs": interior_pairs,
        "bdry_sub_groups": bdry_sub_groups,
    }


def build_kin_cert_json(
    regions: List[CoarseRegion],
    bdry_segs: List[BdrySeg],
    nodes_q: List[PtQ],
    tris: List[Tuple[int, int, int]],
    tri_region: List[int],
    u_nodal_q: List[PtQ],
    witness_fn,
) -> dict:
    """
    Assemble exact-Q MeshKinCert2D JSON.
    `witness_fn(region_idx, eps_q) -> (r_q, q_q, h_q)` returns exact rational witness
    (r=(rxx,ryy,rxy), q=(qxx,qyy,qxy), h) for constant triangle strain eps_q=(exx,eyy,exy).
    """
    n_reg = len(regions)
    fine_groups_raw: List[List[Tuple[Fraction, dict]]] = [[] for _ in range(n_reg)]
    all_tv_raw: List[Tuple[Fraction, TriQ, Tuple, dict]] = []

    for t_idx, (a, b, c) in enumerate(tris):
        tri_q: TriQ = (nodes_q[a], nodes_q[b], nodes_q[c])
        assert tri_det2_q(tri_q) > 0
        rg = tri_region[t_idx]
        assert tri_subset_q(tri_q, regions[rg].tri), f"Kin fine tri {t_idx} outside coarse region {rg}!"
        vx = aff_scalar_from_verts_q(tri_q, u_nodal_q[a][0], u_nodal_q[b][0], u_nodal_q[c][0])
        vy = aff_scalar_from_verts_q(tri_q, u_nodal_q[a][1], u_nodal_q[b][1], u_nodal_q[c][1])
        eps_q = (vx[1], vy[2], (vx[2] + vy[1]) / 2)
        r_q, q_q, h_q = witness_fn(rg, eps_q)
        xmin = tri_xmin_q(tri_q)
        fine_groups_raw[rg].append((xmin, {
            "tri": q_tri(tri_q),
            "v": q_aff_vec(vx, vy),
            "r": [q_str(r_q[0]), q_str(r_q[1]), q_str(r_q[2])],
            "q": [q_str(q_q[0]), q_str(q_q[1]), q_str(q_q[2])],
            "h": q_str(h_q),
        }))
        all_tv_raw.append((xmin, tri_q, (vx, vy), {
            "tri": q_tri(tri_q),
            "v": q_aff_vec(vx, vy),
        }))

    fine_groups_sorted = [
        [item[1] for item in sorted(grp, key=lambda x: x[0])]
        for grp in fine_groups_raw
    ]
    all_tv_raw.sort(key=lambda x: x[0])
    sorted_cells = [item[3] for item in all_tv_raw]
    sorted_tris = [item[1] for item in all_tv_raw]

    # Map each boundary half-edge (p -> q) of sorted_cells to its cell_idx
    bdry_cell_edges: List[Tuple[PtQ, PtQ, int]] = []
    seen_e: Dict[Tuple[PtQ, PtQ], int] = {}
    for c_idx, tri_q in enumerate(sorted_tris):
        for p, q in [(tri_q[1], tri_q[2]), (tri_q[2], tri_q[0]), (tri_q[0], tri_q[1])]:
            seen_e[(p, q)] = c_idx
    for (p, q), c_idx in seen_e.items():
        if (q, p) not in seen_e:
            bdry_cell_edges.append((p, q, c_idx))

    bdry_sub_groups = []
    for seg in bdry_segs:
        subs = []
        for (p, q, c_idx) in bdry_cell_edges:
            t0 = seg_param_t_q(seg.p, seg.q, p)
            t1 = seg_param_t_q(seg.p, seg.q, q)
            if t0 is not None and t1 is not None and t0 < t1:
                subs.append((t0, t1, {
                    "t0": q_str(t0),
                    "t1": q_str(t1),
                    "cell_idx": c_idx,
                }))
        subs.sort(key=lambda x: x[0])
        assert len(subs) > 0 and subs[0][0] == 0 and subs[-1][1] == 1
        for k in range(len(subs) - 1):
            assert subs[k][1] == subs[k + 1][0]
        bdry_sub_groups.append([item[2] for item in subs])

    return {
        "fine_groups": fine_groups_sorted,
        "sorted_cells": sorted_cells,
        "bdry_sub_groups": bdry_sub_groups,
    }


def assemble_static_eq_rows_q(
    regions: List[CoarseRegion],
    bdry_segs: List[BdrySeg],
    nodes_q: List[PtQ],
    tris: List[Tuple[int, int, int]],
    tri_region: List[int],
    lam_q: Optional[Fraction],
    has_lam_var: bool = False,
) -> Tuple[List[Tuple[Dict[int, Fraction], Fraction]], int]:
    """
    Assemble exact rational equilibrium + interior continuity + Neumann BC linear equations
    for nodal P1 stresses (9 vars per triangle: [sxx0, syy0, sxy0, sxx1, syy1, sxy1, sxx2, syy2, sxy2]).
    If `has_lam_var=True`, variable `9*NT` is `lam` (used for float Clarabel SOCP);
    if `has_lam_var=False`, `lam = lam_q` is fixed (used for exact-Q projection!).
    """
    NT = len(tris)
    lam_col = 9 * NT
    eqs: List[Tuple[Dict[int, Fraction], Fraction]] = []
    edge_map: Dict[Tuple[int, int], Tuple[int, int, int]] = {}

    for t, (a, b, c) in enumerate(tris):
        (x0, y0), (x1, y1), (x2, y2) = nodes_q[a], nodes_q[b], nodes_q[c]
        det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        assert det > 0
        gx = [(y1 - y2) / det, (y2 - y0) / det, (y0 - y1) / det]
        gy = [(x2 - x1) / det, (x0 - x2) / det, (x1 - x0) / det]
        rg = regions[tri_region[t]]
        bdx, bdy = rg.body_dead
        blx, bly = rg.body_live

        # div_x + bdx + lam*blx = 0
        rx: Dict[int, Fraction] = {}
        for k in range(3):
            if gx[k] != 0: rx[9 * t + 3 * k + 0] = gx[k]
            if gy[k] != 0: rx[9 * t + 3 * k + 2] = gy[k]
        if has_lam_var:
            if blx != 0: rx[lam_col] = blx
            eqs.append((rx, -bdx))
        else:
            assert lam_q is not None
            eqs.append((rx, -(bdx + lam_q * blx)))

        # div_y + bdy + lam*bly = 0
        ry: Dict[int, Fraction] = {}
        for k in range(3):
            if gx[k] != 0: ry[9 * t + 3 * k + 2] = gx[k]
            if gy[k] != 0: ry[9 * t + 3 * k + 1] = gy[k]
        if has_lam_var:
            if bly != 0: ry[lam_col] = bly
            eqs.append((ry, -bdy))
        else:
            assert lam_q is not None
            eqs.append((ry, -(bdy + lam_q * bly)))

        for lp, lq, vp, vq in [(1, 2, b, c), (2, 0, c, a), (0, 1, a, b)]:
            edge_map[(vp, vq)] = (t, lp, lq)

    visited = set()
    for (vp, vq), (t1, lp1, lq1) in edge_map.items():
        if (vp, vq) in visited:
            continue
        p, q = nodes_q[vp], nodes_q[vq]
        nx, ny = q[1] - p[1], p[0] - q[0]
        if (vq, vp) in edge_map:
            t2, lp2, lq2 = edge_map[(vq, vp)]
            visited.add((vp, vq))
            visited.add((vq, vp))
            for l1, l2 in [(lp1, lq2), (lq1, lp2)]:
                # (s1 - s2) . n = 0
                rx = {}
                if nx != 0: rx[9 * t1 + 3 * l1 + 0] = nx; rx[9 * t2 + 3 * l2 + 0] = -nx
                if ny != 0: rx[9 * t1 + 3 * l1 + 2] = ny; rx[9 * t2 + 3 * l2 + 2] = -ny
                eqs.append((rx, Fraction(0)))
                ry = {}
                if nx != 0: ry[9 * t1 + 3 * l1 + 2] = nx; ry[9 * t2 + 3 * l2 + 2] = -nx
                if ny != 0: ry[9 * t1 + 3 * l1 + 1] = ny; ry[9 * t2 + 3 * l2 + 1] = -ny
                eqs.append((ry, Fraction(0)))
        else:
            visited.add((vp, vq))
            # Find matching coarse boundary segment
            matched = None
            for seg in bdry_segs:
                t0 = seg_param_t_q(seg.p, seg.q, p)
                t1_ = seg_param_t_q(seg.p, seg.q, q)
                if t0 is not None and t1_ is not None and t0 < t1_:
                    matched = (seg, t1_ - t0)
                    break
            assert matched is not None, f"Boundary edge {p}->{q} not on any coarse bdry_seg!"
            seg, dt = matched
            for l1, pt in [(lp1, p), (lq1, q)]:
                if seg.bc_x["kind"] == "neumann":
                    a0 = parse_bc_aff(seg.bc_x, "t0")
                    a1 = parse_bc_aff(seg.bc_x, "t1")
                    v0 = dt * eval_aff_q(a0, pt)
                    v1 = dt * eval_aff_q(a1, pt)
                    rx = {}
                    if nx != 0: rx[9 * t1 + 3 * l1 + 0] = nx
                    if ny != 0: rx[9 * t1 + 3 * l1 + 2] = ny
                    if has_lam_var:
                        if v1 != 0: rx[lam_col] = -v1
                        eqs.append((rx, v0))
                    else:
                        assert lam_q is not None
                        eqs.append((rx, v0 + lam_q * v1))
                if seg.bc_y["kind"] == "neumann":
                    a0 = parse_bc_aff(seg.bc_y, "t0")
                    a1 = parse_bc_aff(seg.bc_y, "t1")
                    v0 = dt * eval_aff_q(a0, pt)
                    v1 = dt * eval_aff_q(a1, pt)
                    ry = {}
                    if nx != 0: ry[9 * t1 + 3 * l1 + 2] = nx
                    if ny != 0: ry[9 * t1 + 3 * l1 + 1] = ny
                    if has_lam_var:
                        if v1 != 0: ry[lam_col] = -v1
                        eqs.append((ry, v0))
                    else:
                        assert lam_q is not None
                        eqs.append((ry, v0 + lam_q * v1))
    return eqs, (9 * NT + 1 if has_lam_var else 9 * NT)


def eqs_to_sparse_flt(eqs: List[Tuple[Dict[int, Fraction], Fraction]], n_vars: int):
    rows, cols, vals, b = [], [], [], []
    for i, (r, bi) in enumerate(eqs):
        for j, v in r.items():
            rows.append(i); cols.append(j); vals.append(float(v))
        b.append(float(bi))
    return rows, cols, vals, b


def run_certcheck(name: str, prob_path: Path, cert_path: Path) -> dict:
    t0 = time.perf_counter()
    proc = subprocess.run(
        [str(CERTCHECK_BIN), "--problem", str(prob_path), str(cert_path)],
        capture_output=True, text=True, check=False,
    )
    dt = time.perf_counter() - t0
    if proc.returncode != 0:
        print(f"!!! FAILED certcheckmesh2d on {name} (rc={proc.returncode}):")
        print(proc.stdout)
        print(proc.stderr)
        raise RuntimeError(f"certcheckmesh2d rejected {name}")
    out = proc.stdout.strip()
    print(f"  [LEAN VERIFIED in {dt*1000:.1f} ms] {name}:")
    for line in out.splitlines():
        print(f"    {line}")
    parsed = {"name": name, "verify_ms": round(dt * 1000.0, 2), "raw_output": out}
    for line in out.splitlines():
        for tok in line.split():
            if "=" in tok:
                k, v = tok.split("=", 1)
                parsed[k] = v
    return parsed


def save_problem_and_cert(name: str, mode: str, regions: List[CoarseRegion], bdry_segs: List[BdrySeg],
                          stress_json: dict, kin_json: dict, lam_l: Optional[Fraction] = None):
    prob_obj = {
        "regions": [r.to_json() for r in regions],
        "bdry_segs": [s.to_json() for s in bdry_segs],
    }
    cert_obj = {
        "format": "unified-mesh-2d.v1",
        "mode": mode,
        "stress": stress_json,
        "kin": kin_json,
    }
    if mode == "limit":
        assert lam_l is not None
        cert_obj["lam_l"] = q_str(lam_l)
    prob_path = BENCH_DIR / f"{name}_problem.json"
    cert_path = BENCH_DIR / f"{name}_cert.json"
    prob_path.write_text(json.dumps(prob_obj, separators=(",", ":")))
    cert_path.write_text(json.dumps(cert_obj, separators=(",", ":")))
    return prob_path, cert_path


# =============================================================================
# LANDMARK 1: Re-Entrant L-Bracket Corbel Shelf (Plane-Stress Elasticity E=1, nu=1/4)
# =============================================================================

def generate_lbracket_corbel(N: int) -> dict:
    name = f"lbracket_corbel_N{N}"
    print(f"\n=== Generating Landmark 1: {name} (E=1, nu=1/4, re-entrant L-bracket) ===")
    mat = {"kind": "elastic", "alpha": "5/4", "beta": "-1/4"}
    zero2 = (Fraction(0), Fraction(0))
    # 6 coarse triangles of [0,2]^2 \ (1,2]^2 sorted by xminQ!
    coarse_tris: List[TriQ] = [
        ((Fraction(0), Fraction(0)), (Fraction(1), Fraction(0)), (Fraction(1), Fraction(1))),
        ((Fraction(0), Fraction(0)), (Fraction(1), Fraction(1)), (Fraction(0), Fraction(1))),
        ((Fraction(0), Fraction(1)), (Fraction(1), Fraction(1)), (Fraction(1), Fraction(2))),
        ((Fraction(0), Fraction(1)), (Fraction(1), Fraction(2)), (Fraction(0), Fraction(2))),
        ((Fraction(1), Fraction(0)), (Fraction(2), Fraction(0)), (Fraction(2), Fraction(1))),
        ((Fraction(1), Fraction(0)), (Fraction(2), Fraction(1)), (Fraction(1), Fraction(1))),
    ]
    regions = [CoarseRegion(t, mat, zero2, zero2) for t in coarse_tris]
    bdry_segs = [
        BdrySeg((Fraction(0), Fraction(0)), (Fraction(2), Fraction(0)), bc_neu(), bc_neu()),
        BdrySeg((Fraction(2), Fraction(0)), (Fraction(2), Fraction(1)), bc_neu(), bc_neu()),
        BdrySeg((Fraction(2), Fraction(1)), (Fraction(1), Fraction(1)), bc_neu(),
                bc_neu(t0=(Fraction(-1), Fraction(0), Fraction(0)))),  # downward shelf load
        BdrySeg((Fraction(1), Fraction(1)), (Fraction(1), Fraction(2)), bc_neu(), bc_neu()),
        BdrySeg((Fraction(1), Fraction(2)), (Fraction(0), Fraction(2)), bc_dir(), bc_dir()),  # clamped top
        BdrySeg((Fraction(0), Fraction(2)), (Fraction(0), Fraction(0)), bc_neu(), bc_neu()),
    ]

    # Build N x N regular grid per unit square (each cell inside one of the 6 coarse triangles!)
    nodes_q: List[PtQ] = []
    nid_map: Dict[Tuple[int, int], int] = {}

    def get_n(ix: int, iy: int) -> int:
        if (ix, iy) not in nid_map:
            nid_map[(ix, iy)] = len(nodes_q)
            nodes_q.append((Fraction(ix, N), Fraction(iy, N)))
        return nid_map[(ix, iy)]

    tris: List[Tuple[int, int, int]] = []
    tri_reg: List[int] = []
    block_regs = {(0, 0): (0, 1), (0, 1): (2, 3), (1, 0): (4, 5)}
    for (bx, by), (r_lo, r_hi) in block_regs.items():
        for j in range(N):
            for i in range(N):
                ix, iy = bx * N + i, by * N + j
                n00, n10, n11, n01 = get_n(ix, iy), get_n(ix + 1, iy), get_n(ix + 1, iy + 1), get_n(ix, iy + 1)
                if i > j:
                    tris += [(n00, n10, n11), (n00, n11, n01)]
                    tri_reg += [r_lo, r_lo]
                elif i < j:
                    tris += [(n00, n10, n11), (n00, n11, n01)]
                    tri_reg += [r_hi, r_hi]
                else:
                    tris += [(n00, n10, n11), (n00, n11, n01)]
                    tri_reg += [r_lo, r_hi]

    NN, NT = len(nodes_q), len(tris)
    # --- 1. Primal FEM solve ---
    K = np.zeros((2 * NN, 2 * NN))
    f = np.zeros(2 * NN)
    Dmat = np.array([[16 / 15, 4 / 15, 0], [4 / 15, 16 / 15, 0], [0, 0, 8 / 5]])
    for (a, b, c) in tris:
        ax, ay = float(nodes_q[a][0]), float(nodes_q[a][1])
        bx_, by_ = float(nodes_q[b][0]), float(nodes_q[b][1])
        cx_, cy_ = float(nodes_q[c][0]), float(nodes_q[c][1])
        det = (bx_ - ax) * (cy_ - ay) - (cx_ - ax) * (by_ - ay)
        area = 0.5 * det
        gx = [(by_ - cy_) / det, (cy_ - ay) / det, (ay - by_) / det]
        gy = [(cx_ - bx_) / det, (ax - cx_) / det, (bx_ - ax) / det]
        B = np.zeros((3, 6))
        for k in range(3):
            B[0, 2 * k] = gx[k]; B[1, 2 * k + 1] = gy[k]
            B[2, 2 * k] = 0.5 * gy[k]; B[2, 2 * k + 1] = 0.5 * gx[k]
        Ke = area * (B.T @ Dmat @ B)
        dofs = [2 * a, 2 * a + 1, 2 * b, 2 * b + 1, 2 * c, 2 * c + 1]
        for r_ in range(6):
            for c_ in range(6):
                K[dofs[r_], dofs[c_]] += Ke[r_, c_]
    for i in range(N):
        nA, nB = nid_map[(N + i, N)], nid_map[(N + i + 1, N)]
        f[2 * nA + 1] += -0.5 / N
        f[2 * nB + 1] += -0.5 / N
    fixed = set()
    for i in range(N + 1):
        nid = nid_map[(i, 2 * N)]
        fixed.add(2 * nid); fixed.add(2 * nid + 1)
    free = [d for d in range(2 * NN) if d not in fixed]
    u = np.zeros(2 * NN)
    u[free] = np.linalg.solve(K[np.ix_(free, free)], f[free])

    u_nodal_q: List[PtQ] = []
    for nid in range(NN):
        ux = Fraction(0) if (2 * nid in fixed) else q_round(float(u[2 * nid]), 10000)
        uy = Fraction(0) if (2 * nid + 1 in fixed) else q_round(float(u[2 * nid + 1]), 10000)
        u_nodal_q.append((ux, uy))

    def el_witness(rg: int, eps: Tuple[Fraction, Fraction, Fraction]):
        exx, eyy, exy = eps
        rxx = Fraction(16, 15) * exx + Fraction(4, 15) * eyy
        ryy = Fraction(4, 15) * exx + Fraction(16, 15) * eyy
        rxy = Fraction(4, 5) * exy
        return ((rxx, ryy, rxy), (Fraction(0), Fraction(0), Fraction(0)), Fraction(0))

    kin_json = build_kin_cert_json(regions, bdry_segs, nodes_q, tris, tri_reg, u_nodal_q, el_witness)

    # --- 2. Dual Equilibrated Stress QP + Exact-Q Projection ---
    eqs_q, nv = assemble_static_eq_rows_q(regions, bdry_segs, nodes_q, tris, tri_reg, lam_q=Fraction(0), has_lam_var=False)
    P_rows, P_cols, P_vals = [], [], []
    Smat = np.array([[1.0, -0.25, 0.0], [-0.25, 1.0, 0.0], [0.0, 0.0, 2.5]])
    for t, (a, b, c) in enumerate(tris):
        area = float(tri_det2_q((nodes_q[a], nodes_q[b], nodes_q[c]))) / 2.0
        for k1 in range(3):
            for k2 in range(3):
                m = (area / 12.0) * (2.0 if k1 == k2 else 1.0)
                for c1 in range(3):
                    for c2 in range(3):
                        v = m * Smat[c1, c2]
                        if abs(v) > 0:
                            P_rows.append(9 * t + 3 * k1 + c1)
                            P_cols.append(9 * t + 3 * k2 + c2)
                            P_vals.append(v)
    P = sp.csc_matrix((P_vals, (P_rows, P_cols)), shape=(nv, nv))
    r_a, c_a, v_a, b_a = eqs_to_sparse_flt(eqs_q, nv)
    A = sp.csc_matrix((v_a, (r_a, c_a)), shape=(len(eqs_q), nv))
    st = clarabel.DefaultSettings(); st.verbose = False
    sol = clarabel.DefaultSolver(P, np.zeros(nv), A, np.array(b_a), [clarabel.ZeroConeT(len(eqs_q))], st).solve()
    assert str(sol.status) in ("Solved", "AlmostSolved"), f"Clarabel failed: {sol.status}"

    x_q = exact_rational_project(eqs_q, nv, np.array(sol.x), free_den=10000)
    sigma_nodal_q = [
        ((x_q[9 * t + 0], x_q[9 * t + 1], x_q[9 * t + 2]),
         (x_q[9 * t + 3], x_q[9 * t + 4], x_q[9 * t + 5]),
         (x_q[9 * t + 6], x_q[9 * t + 7], x_q[9 * t + 8]))
        for t in range(NT)
    ]
    stress_json = build_stress_cert_json(regions, bdry_segs, nodes_q, tris, tri_reg, sigma_nodal_q, lam_q=Fraction(0))

    prob_path, cert_path = save_problem_and_cert(name, "energy", regions, bdry_segs, stress_json, kin_json)
    return run_certcheck(name, prob_path, cert_path)


# =============================================================================
# LANDMARK 2: Prandtl Strip Footing Indentation Punch (Plane-Strain von Mises k=1)
# =============================================================================

def generate_prandtl_punch_vm(k_kin: int = 4) -> dict:
    name = f"prandtl_punch_vm_k{k_kin}"
    print(f"\n=== Generating Landmark 2: {name} (Plane-Strain von Mises k=1, exact 2+pi = {2+math.pi:.6f}) ===")
    mat = {"kind": "von_mises_plane_strain", "k": "1"}
    zero2 = (Fraction(0), Fraction(0))
    # 4 coarse triangles of [0, 4] x [0, 2] all meeting at footing edge (1, 2), sorted by xminQ!
    coarse_tris: List[TriQ] = [
        ((Fraction(0), Fraction(0)), (Fraction(1), Fraction(0)), (Fraction(1), Fraction(2))),  # C0 (xmin=0)
        ((Fraction(0), Fraction(0)), (Fraction(1), Fraction(2)), (Fraction(0), Fraction(2))),  # C1 (xmin=0)
        ((Fraction(1), Fraction(0)), (Fraction(4), Fraction(0)), (Fraction(1), Fraction(2))),  # C2 (xmin=1)
        ((Fraction(4), Fraction(0)), (Fraction(4), Fraction(2)), (Fraction(1), Fraction(2))),  # C3 (xmin=1)
    ]
    regions = [CoarseRegion(t, mat, zero2, zero2) for t in coarse_tris]
    bdry_segs = [
        BdrySeg((Fraction(0), Fraction(0)), (Fraction(4), Fraction(0)), bc_dir(), bc_dir()),   # bottom clamped
        BdrySeg((Fraction(4), Fraction(0)), (Fraction(4), Fraction(2)), bc_dir(), bc_dir()),   # right clamped
        BdrySeg((Fraction(4), Fraction(2)), (Fraction(1), Fraction(2)), bc_neu(), bc_neu()),   # top free surface
        BdrySeg((Fraction(1), Fraction(2)), (Fraction(0), Fraction(2)), bc_neu(),
                bc_neu(t1=(Fraction(-1), Fraction(0), Fraction(0)))),                          # punch [0, 1] live -lam
        BdrySeg((Fraction(0), Fraction(2)), (Fraction(0), Fraction(0)), bc_dir(), bc_neu()),   # left symmetry roller!
    ]

    # --- 1. STATIC MESH: 105-tri Radial Prandtl Fan centered at (1, 2) refining C0..C3! ---
    cx, cy = Fraction(1), Fraction(2)
    ring_pts: List[PtQ] = [
        (Fraction(0), Fraction(2)), (Fraction(0), Fraction(3, 2)), (Fraction(0), Fraction(1)),
        (Fraction(0), Fraction(1, 2)), (Fraction(0), Fraction(0)),
        (Fraction(1, 2), Fraction(0)), (Fraction(1), Fraction(0)),
        (Fraction(3, 2), Fraction(0)), (Fraction(2), Fraction(0)), (Fraction(5, 2), Fraction(0)),
        (Fraction(3), Fraction(0)), (Fraction(4), Fraction(0)),
        (Fraction(4), Fraction(1, 2)), (Fraction(4), Fraction(1)), (Fraction(4), Fraction(3, 2)),
        (Fraction(4), Fraction(2)),
    ]
    # Note: indices 0..4 are in C1, 4..6 in C0, 6..11 in C2, 11..15 in C3!
    fracs = [Fraction(1, 4), Fraction(1, 2), Fraction(3, 4), Fraction(1)]
    s_nodes: List[PtQ] = [(cx, cy)]
    ring_ids: List[List[int]] = []
    for f in fracs:
        row = []
        for (px, py) in ring_pts:
            row.append(len(s_nodes))
            s_nodes.append((cx + f * (px - cx), cy + f * (py - cy)))
        ring_ids.append(row)

    def sector_reg(i: int) -> int:
        if i < 4: return 1
        if i < 6: return 0
        if i < 11: return 2
        return 3

    s_tris: List[Tuple[int, int, int]] = []
    s_reg: List[int] = []
    NR = len(ring_pts)
    for i in range(NR - 1):
        s_tris.append((0, ring_ids[0][i], ring_ids[0][i + 1]))
        s_reg.append(sector_reg(i))
    for r in range(len(fracs) - 1):
        for i in range(NR - 1):
            a = ring_ids[r][i]; b = ring_ids[r + 1][i]; c = ring_ids[r + 1][i + 1]; d = ring_ids[r][i + 1]
            s_tris += [(a, b, c), (a, c, d)]
            s_reg += [sector_reg(i), sector_reg(i)]

    NT_s = len(s_tris)
    eqs_s_var, nv_s = assemble_static_eq_rows_q(regions, bdry_segs, s_nodes, s_tris, s_reg, lam_q=None, has_lam_var=True)
    r_a, c_a, v_a, b_a = eqs_to_sparse_flt(eqs_s_var, nv_s)
    r_idx = len(eqs_s_var)
    cones = [clarabel.ZeroConeT(r_idx)]
    # Shrink k slightly (0.998) so exact rationalization stays strictly feasible!
    k_eff = 0.998
    for t in range(NT_s):
        for k in range(3):
            r_a.append(r_idx); c_a.append(0); v_a.append(0.0); b_a.append(2.0 * k_eff); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 0); v_a.append(-1.0)
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 1); v_a.append(1.0); b_a.append(0.0); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 2); v_a.append(-2.0); b_a.append(0.0); r_idx += 1
            cones.append(clarabel.SecondOrderConeT(3))
    q_s = np.zeros(nv_s); q_s[9 * NT_s] = -1.0
    st = clarabel.DefaultSettings(); st.verbose = False
    sol_s = clarabel.DefaultSolver(
        sp.csc_matrix((nv_s, nv_s)), q_s,
        sp.csc_matrix((v_a, (r_a, c_a)), shape=(r_idx, nv_s)),
        np.array(b_a), cones, st,
    ).solve()
    assert str(sol_s.status) in ("Solved", "AlmostSolved"), f"Prandtl static failed: {sol_s.status}"
    lam_flt = float(sol_s.x[9 * NT_s])
    # Fix exact rational lam_L slightly below lam_flt
    lam_l_q = Fraction(int(math.floor(lam_flt * 10000)), 10000)

    # Re-solve static feasibility centered at fixed lam_l_q (minimizing quadratic norm for clean conditioning!)
    eqs_s_fix, nv_sf = assemble_static_eq_rows_q(regions, bdry_segs, s_nodes, s_tris, s_reg, lam_q=lam_l_q, has_lam_var=False)
    x_s_q = exact_rational_project(eqs_s_fix, nv_sf, np.array(sol_s.x[:nv_sf]), free_den=100000)

    # Verify exact VM yield at all 3 vertices of all triangles
    max_vm = Fraction(0)
    sigma_nodal_q = []
    for t in range(NT_s):
        vs = []
        for k in range(3):
            sxx, syy, sxy = x_s_q[9 * t + 3 * k + 0], x_s_q[9 * t + 3 * k + 1], x_s_q[9 * t + 3 * k + 2]
            val = (sxx - syy) * (sxx - syy) / 4 + sxy * sxy
            if val > max_vm: max_vm = val
            assert val <= 1, f"VM yield exceeded on tri {t} v {k}: {float(val):.6f}"
            vs.append((sxx, syy, sxy))
        sigma_nodal_q.append((vs[0], vs[1], vs[2]))
    print(f"  Static Prandtl fan ({NT_s} tris): lam_L = {lam_l_q} ({float(lam_l_q):.6f}), max_vm = {float(max_vm):.6f} <= 1")
    stress_json = build_stress_cert_json(regions, bdry_segs, s_nodes, s_tris, s_reg, sigma_nodal_q, lam_q=lam_l_q)

    # --- 2. KINEMATIC MESH: NON-MATCHING Criss-Cross Cartesian Grid on C0..C3! ---
    # Left [0, 1] x [0, 2] split k_kin x k_kin; Right [1, 4] x [0, 2] split k_kin x k_kin!
    # Main diagonals of each quad align cleanly with (0,0)->(1,2) and (1,2)->(4,0)!
    k_nodes: List[PtQ] = []
    knid: Dict[Tuple[Fraction, Fraction], int] = {}

    def add_kn(p: PtQ) -> int:
        if p not in knid:
            knid[p] = len(k_nodes); k_nodes.append(p)
        return knid[p]

    k_tris: List[Tuple[int, int, int]] = []
    k_reg: List[int] = []
    # Left block [0, 1] x [0, 2]: diag (0,0)->(1,2) has i == j
    for j in range(k_kin):
        for i in range(k_kin):
            x0, x1 = Fraction(i, k_kin), Fraction(i + 1, k_kin)
            y0, y1 = Fraction(2 * j, k_kin), Fraction(2 * (j + 1), k_kin)
            n00, n10, n11, n01 = add_kn((x0, y0)), add_kn((x1, y0)), add_kn((x1, y1)), add_kn((x0, y1))
            nc = add_kn(((x0 + x1) / 2, (y0 + y1) / 2))
            if i > j:
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [0, 0, 0, 0]
            elif i < j:
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [1, 1, 1, 1]
            else:
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [0, 0, 1, 1]
    # Right block [1, 4] x [0, 2]: anti-diag (1,2)->(4,0) has i + j == k_kin - 1
    for j in range(k_kin):
        for i in range(k_kin):
            x0, x1 = 1 + Fraction(3 * i, k_kin), 1 + Fraction(3 * (i + 1), k_kin)
            y0, y1 = Fraction(2 * j, k_kin), Fraction(2 * (j + 1), k_kin)
            n00, n10, n11, n01 = add_kn((x0, y0)), add_kn((x1, y0)), add_kn((x1, y1)), add_kn((x0, y1))
            nc = add_kn(((x0 + x1) / 2, (y0 + y1) / 2))
            if i + j < k_kin - 1:
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [2, 2, 2, 2]
            elif i + j > k_kin - 1:
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [3, 3, 3, 3]
            else:
                # anti-diag runs n01 -> nc -> n10: (n00,n10,nc) & (n01,n00,nc) in C2; (n10,n11,nc) & (n11,n01,nc) in C3!
                k_tris += [(n00, n10, nc), (n10, n11, nc), (n11, n01, nc), (n01, n00, nc)]
                k_reg += [2, 3, 3, 2]

    NN_k, NT_k = len(k_nodes), len(k_tris)
    # Build exact-Q linear constraints on nodal velocities u (2*NN_k vars): Dirichlet BCs + div(u) == 0 on every tri!
    kin_eqs_q: List[Tuple[Dict[int, Fraction], Fraction]] = []
    fixed_u: Dict[int, Fraction] = {}
    for nid, (x, y) in enumerate(k_nodes):
        if y == 0 or x == 4:
            fixed_u[2 * nid] = Fraction(0)
            fixed_u[2 * nid + 1] = Fraction(0)
            kin_eqs_q.append(({2 * nid: Fraction(1)}, Fraction(0)))
            kin_eqs_q.append(({2 * nid + 1: Fraction(1)}, Fraction(0)))
        elif x == 0:
            fixed_u[2 * nid] = Fraction(0)
            kin_eqs_q.append(({2 * nid: Fraction(1)}, Fraction(0)))

    for (a, b, c) in k_tris:
        (x0, y0), (x1, y1), (x2, y2) = k_nodes[a], k_nodes[b], k_nodes[c]
        det = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        gx = [(y1 - y2) / det, (y2 - y0) / det, (y0 - y1) / det]
        gy = [(x2 - x1) / det, (x0 - x2) / det, (x1 - x0) / det]
        row: Dict[int, Fraction] = {}
        for k_, v in enumerate((a, b, c)):
            if gx[k_] != 0: row[2 * v] = gx[k_]
            if gy[k_] != 0: row[2 * v + 1] = gy[k_]
        kin_eqs_q.append((row, Fraction(0)))

    # Live work = 1 on punch [0, 1] at y=2: int (-1)*u_y dx = 1
    live_row_q: Dict[int, Fraction] = {}
    for i in range(k_kin):
        nA = knid[(Fraction(i, k_kin), Fraction(2))]
        nB = knid[(Fraction(i + 1, k_kin), Fraction(2))]
        w = Fraction(-1, 2 * k_kin)
        live_row_q[2 * nA + 1] = live_row_q.get(2 * nA + 1, Fraction(0)) + w
        live_row_q[2 * nB + 1] = live_row_q.get(2 * nB + 1, Fraction(0)) + w
    kin_eqs_q.append((live_row_q, Fraction(1)))

    # Solve kinematic Clarabel SOCP
    nkv = 2 * NN_k + NT_k
    r_k, c_k, v_k, b_k = eqs_to_sparse_flt(kin_eqs_q, nkv)
    r_idx = len(kin_eqs_q)
    cones = [clarabel.ZeroConeT(r_idx)]
    areas = []
    for t, (a, b, c) in enumerate(k_tris):
        (x0, y0), (x1, y1), (x2, y2) = k_nodes[a], k_nodes[b], k_nodes[c]
        det = float((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0))
        areas.append(0.5 * det)
        gx = [float(y1 - y2) / det, float(y2 - y0) / det, float(y0 - y1) / det]
        gy = [float(x2 - x1) / det, float(x0 - x2) / det, float(x1 - x0) / det]
        r_k.append(r_idx); c_k.append(2 * NN_k + t); v_k.append(-1.0); b_k.append(0.0); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            r_k.append(r_idx); c_k.append(2 * v); v_k.append(-gx[k_])
            r_k.append(r_idx); c_k.append(2 * v + 1); v_k.append(gy[k_])
        b_k.append(0.0); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            r_k.append(r_idx); c_k.append(2 * v); v_k.append(-gy[k_])
            r_k.append(r_idx); c_k.append(2 * v + 1); v_k.append(-gx[k_])
        b_k.append(0.0); r_idx += 1
        cones.append(clarabel.SecondOrderConeT(3))
    q_k = np.zeros(nkv)
    for t in range(NT_k): q_k[2 * NN_k + t] = areas[t]
    sol_k = clarabel.DefaultSolver(
        sp.csc_matrix((nkv, nkv)), q_k,
        sp.csc_matrix((v_k, (r_k, c_k)), shape=(r_idx, nkv)),
        np.array(b_k), cones, st,
    ).solve()
    assert str(sol_k.status) in ("Solved", "AlmostSolved"), f"Prandtl kin failed: {sol_k.status}"

    # Exact-Q projection of nodal velocities u onto exact div(u) == 0 + Dirichlet BCs + liveWork == 1!
    u_q_flat = exact_rational_project(kin_eqs_q, 2 * NN_k, np.array(sol_k.x[:2 * NN_k]),
                                      free_den=10000, fixed_vars=fixed_u)
    u_nodal_q = [(u_q_flat[2 * i], u_q_flat[2 * i + 1]) for i in range(NN_k)]

    def vm_witness(rg: int, eps: Tuple[Fraction, Fraction, Fraction]):
        exx, eyy, exy = eps
        assert exx + eyy == 0, f"Incompressibility violated: {exx + eyy}"
        rad2 = (exx - eyy) * (exx - eyy) + 4 * exy * exy
        h = isqrt_ceil_rat(rad2, prec_den=100000)
        return ((Fraction(0), Fraction(0), Fraction(0)), eps, h)

    kin_json = build_kin_cert_json(regions, bdry_segs, k_nodes, k_tris, k_reg, u_nodal_q, vm_witness)
    prob_path, cert_path = save_problem_and_cert(name, "limit", regions, bdry_segs, stress_json, kin_json, lam_l=lam_l_q)
    return run_certcheck(name, prob_path, cert_path)


# =============================================================================
# LANDMARK 3: 45-deg Inclined Frictional Soil Slope (Mohr-Coulomb phi=30 deg)
# =============================================================================

def generate_slope45_mc(N_kin: int = 8) -> dict:
    name = f"slope45_mohr_coulomb_N{N_kin}"
    phi = math.asin(0.5)
    q_sokol = (2.0 / math.sqrt(3.0)) * math.sqrt(3.0) * (3.0 * math.exp((math.pi / 2.0) * math.tan(phi)) - 1.0)
    print(f"\n=== Generating Landmark 3: {name} (Mohr-Coulomb phi=30 deg, Sokolovskii exact = {q_sokol:.6f}) ===")
    mat = {"kind": "mohr_coulomb", "c_cos": "1", "sin_phi": "1/2"}
    zero2 = (Fraction(0), Fraction(0))
    # Non-rectangular 45-deg slope trapezoid (0,0)-(4,0)-(2,2)-(0,2), 2 coarse tris meeting at crest corner (2, 2)!
    coarse_tris: List[TriQ] = [
        ((Fraction(0), Fraction(0)), (Fraction(4), Fraction(0)), (Fraction(2), Fraction(2))),  # S0 (xmin=0)
        ((Fraction(0), Fraction(0)), (Fraction(2), Fraction(2)), (Fraction(0), Fraction(2))),  # S1 (xmin=0)
    ]
    regions = [CoarseRegion(t, mat, zero2, zero2) for t in coarse_tris]
    bdry_segs = [
        BdrySeg((Fraction(0), Fraction(0)), (Fraction(4), Fraction(0)), bc_dir(), bc_dir()),   # bottom clamped
        BdrySeg((Fraction(4), Fraction(0)), (Fraction(2), Fraction(2)), bc_neu(), bc_neu()),   # 45-deg inclined free slope!
        BdrySeg((Fraction(2), Fraction(2)), (Fraction(0), Fraction(2)), bc_neu(),
                bc_neu(t1=(Fraction(-2), Fraction(0), Fraction(0)))),                          # crest [0,2]: unit pressure = -2 per dt!
        BdrySeg((Fraction(0), Fraction(2)), (Fraction(0), Fraction(0)), bc_dir(), bc_neu()),   # left symmetry roller!
    ]
    # Note: crest (2,2)->(0,2) has length 2, so uniform downward pressure lam corresponds to parameterized traction t1_y = -2!

    # --- 1. STATIC MESH: 84-tri Radial Sokolovskii Fan centered at crest corner (2, 2) refining S0 & S1! ---
    cx, cy = Fraction(2), Fraction(2)
    ring_pts: List[PtQ] = [
        (Fraction(0), Fraction(2)), (Fraction(0), Fraction(3, 2)), (Fraction(0), Fraction(1)),
        (Fraction(0), Fraction(1, 2)), (Fraction(0), Fraction(0)),
        (Fraction(1, 2), Fraction(0)), (Fraction(1), Fraction(0)), (Fraction(3, 2), Fraction(0)),
        (Fraction(2), Fraction(0)), (Fraction(5, 2), Fraction(0)), (Fraction(3), Fraction(0)),
        (Fraction(7, 2), Fraction(0)), (Fraction(4), Fraction(0)),
    ]
    # Indices 0..4 lie in S1; 4..12 lie in S0!
    fracs = [Fraction(1, 4), Fraction(1, 2), Fraction(3, 4), Fraction(1)]
    s_nodes: List[PtQ] = [(cx, cy)]
    ring_ids: List[List[int]] = []
    for f in fracs:
        row = []
        for (px, py) in ring_pts:
            row.append(len(s_nodes))
            s_nodes.append((cx + f * (px - cx), cy + f * (py - cy)))
        ring_ids.append(row)

    s_tris: List[Tuple[int, int, int]] = []
    s_reg: List[int] = []
    NR = len(ring_pts)
    for i in range(NR - 1):
        rg = 1 if i < 4 else 0
        s_tris.append((0, ring_ids[0][i], ring_ids[0][i + 1]))
        s_reg.append(rg)
    for r in range(len(fracs) - 1):
        for i in range(NR - 1):
            rg = 1 if i < 4 else 0
            a = ring_ids[r][i]; b = ring_ids[r + 1][i]; c = ring_ids[r + 1][i + 1]; d = ring_ids[r][i + 1]
            s_tris += [(a, b, c), (a, c, d)]
            s_reg += [rg, rg]

    NT_s = len(s_tris)
    eqs_s_var, nv_s = assemble_static_eq_rows_q(regions, bdry_segs, s_nodes, s_tris, s_reg, lam_q=None, has_lam_var=True)
    r_a, c_a, v_a, b_a = eqs_to_sparse_flt(eqs_s_var, nv_s)
    r_idx = len(eqs_s_var)
    cones = [clarabel.ZeroConeT(r_idx)]
    # Tighten cohesion slightly (0.998) for strict exact-Q MC feasibility after rationalization!
    c_eff = 0.998
    sin_phi = 0.5
    for t in range(NT_s):
        for k in range(3):
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 0); v_a.append(sin_phi)
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 1); v_a.append(sin_phi)
            b_a.append(2.0 * c_eff); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 0); v_a.append(-1.0)
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 1); v_a.append(1.0); b_a.append(0.0); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 2); v_a.append(-2.0); b_a.append(0.0); r_idx += 1
            cones.append(clarabel.SecondOrderConeT(3))
    q_s = np.zeros(nv_s); q_s[9 * NT_s] = -1.0
    st = clarabel.DefaultSettings(); st.verbose = False
    sol_s = clarabel.DefaultSolver(
        sp.csc_matrix((nv_s, nv_s)), q_s,
        sp.csc_matrix((v_a, (r_a, c_a)), shape=(r_idx, nv_s)),
        np.array(b_a), cones, st,
    ).solve()
    assert str(sol_s.status) in ("Solved", "AlmostSolved"), f"MC slope static failed: {sol_s.status}"
    lam_flt = float(sol_s.x[9 * NT_s])
    lam_l_q = Fraction(int(math.floor(lam_flt * 10000)), 10000)

    eqs_s_fix, nv_sf = assemble_static_eq_rows_q(regions, bdry_segs, s_nodes, s_tris, s_reg, lam_q=lam_l_q, has_lam_var=False)
    x_s_q = exact_rational_project(eqs_s_fix, nv_sf, np.array(sol_s.x[:nv_sf]), free_den=100000)
    sigma_nodal_q = []
    for t in range(NT_s):
        vs = []
        for k in range(3):
            sxx, syy, sxy = x_s_q[9 * t + 3 * k + 0], x_s_q[9 * t + 3 * k + 1], x_s_q[9 * t + 3 * k + 2]
            rhs = 1 - (sxx + syy) * Fraction(1, 4)
            assert rhs >= 0 and (sxx - syy) * (sxx - syy) / 4 + sxy * sxy <= rhs * rhs, f"MC yield failed tri {t} v {k}"
            vs.append((sxx, syy, sxy))
        sigma_nodal_q.append((vs[0], vs[1], vs[2]))
    print(f"  Static MC slope fan ({NT_s} tris): lam_L = {lam_l_q} ({float(lam_l_q):.6f})")
    stress_json = build_stress_cert_json(regions, bdry_segs, s_nodes, s_tris, s_reg, sigma_nodal_q, lam_q=lam_l_q)

    # --- 2. KINEMATIC MESH: NON-MATCHING Horizontal-Strip Criss-Cross inside S0 and S1! ---
    # Horizontal strips y_j = 2*j/N_kin cut cleanly along the exact straight diagonal x = y ((0,0)->(2,2))!
    # Inside S1 (x in [0, y]): M1 sub-quads horizontally; inside S0 (x in [y, 4 - y]): M0 sub-quads horizontally!
    k_nodes: List[PtQ] = []
    knid: Dict[PtQ, int] = {}

    def add_kn(p: PtQ) -> int:
        if p not in knid:
            knid[p] = len(k_nodes); k_nodes.append(p)
        return knid[p]

    k_tris: List[Tuple[int, int, int]] = []
    k_reg: List[int] = []
    M0, M1 = N_kin // 2, N_kin // 2
    for j in range(N_kin):
        y0, y1 = Fraction(2 * j, N_kin), Fraction(2 * (j + 1), N_kin)
        # S1 = ((0,0), (2,2), (0,2)): x in [0, y]
        if j == 0:
            # Bottom triangle ((0,0), (y1, y1), (0, y1)) split into M1 fan wedges from (0, 0)!
            p0 = add_kn((Fraction(0), Fraction(0)))
            for i in range(M1):
                xa = y1 * Fraction(i, M1); xb = y1 * Fraction(i + 1, M1)
                k_tris.append((p0, add_kn((xb, y1)), add_kn((xa, y1))))
                k_reg.append(1)
        else:
            for i in range(M1):
                u0, u1 = Fraction(i, M1), Fraction(i + 1, M1)
                a = add_kn((u0 * y0, y0)); b = add_kn((u1 * y0, y0))
                c = add_kn((u1 * y1, y1)); d = add_kn((u0 * y1, y1))
                nc = add_kn(((k_nodes[a][0] + k_nodes[b][0] + k_nodes[c][0] + k_nodes[d][0]) / 4, (y0 + y1) / 2))
                k_tris += [(a, b, nc), (b, c, nc), (c, d, nc), (d, a, nc)]
                k_reg += [1, 1, 1, 1]
        # S0 = ((0,0), (4,0), (2,2)): x in [y, 4 - y]
        if j == N_kin - 1:
            # Top triangle ((y0, y0), (4 - y0, y0), (2, 2)) split into M0 fan wedges to (2, 2)!
            ptop = add_kn((Fraction(2), Fraction(2)))
            for i in range(M0):
                u0, u1 = Fraction(i, M0), Fraction(i + 1, M0)
                xa = y0 + u0 * (4 - 2 * y0); xb = y0 + u1 * (4 - 2 * y0)
                k_tris.append((add_kn((xa, y0)), add_kn((xb, y0)), ptop))
                k_reg.append(0)
        else:
            for i in range(M0):
                u0, u1 = Fraction(i, M0), Fraction(i + 1, M0)
                x00 = y0 + u0 * (4 - 2 * y0); x10 = y0 + u1 * (4 - 2 * y0)
                x01 = y1 + u0 * (4 - 2 * y1); x11 = y1 + u1 * (4 - 2 * y1)
                a = add_kn((x00, y0)); b = add_kn((x10, y0))
                c = add_kn((x11, y1)); d = add_kn((x01, y1))
                nc = add_kn(((x00 + x10 + x11 + x01) / 4, (y0 + y1) / 2))
                k_tris += [(a, b, nc), (b, c, nc), (c, d, nc), (d, a, nc)]
                k_reg += [0, 0, 0, 0]

    NN_k, NT_k = len(k_nodes), len(k_tris)
    nkv = 2 * NN_k
    rows, cols, vals, b_vec = [], [], [], []
    r_idx = 0
    fixed_u: Dict[int, Fraction] = {}
    for nid, (x, y) in enumerate(k_nodes):
        if y == 0:
            fixed_u[2 * nid] = Fraction(0); fixed_u[2 * nid + 1] = Fraction(0)
            rows.append(r_idx); cols.append(2 * nid); vals.append(1.0); b_vec.append(0.0); r_idx += 1
            rows.append(r_idx); cols.append(2 * nid + 1); vals.append(1.0); b_vec.append(0.0); r_idx += 1
        elif x == 0:
            fixed_u[2 * nid] = Fraction(0)
            rows.append(r_idx); cols.append(2 * nid); vals.append(1.0); b_vec.append(0.0); r_idx += 1
    # Live work on crest y = 2 (x in [0, 2]): int_0^2 (-1)*u_y dx = 1
    crest_nodes = sorted([nid for nid, (x, y) in enumerate(k_nodes) if y == 2], key=lambda nid: k_nodes[nid][0])
    live_w = np.zeros(nkv)
    for i in range(len(crest_nodes) - 1):
        nA, nB = crest_nodes[i], crest_nodes[i + 1]
        seg = float(k_nodes[nB][0] - k_nodes[nA][0])
        live_w[2 * nA + 1] += -0.5 * seg
        live_w[2 * nB + 1] += -0.5 * seg
    for k_ in range(nkv):
        if abs(live_w[k_]) > 0:
            rows.append(r_idx); cols.append(k_); vals.append(live_w[k_])
    b_vec.append(1.0); r_idx += 1
    cones = [clarabel.ZeroConeT(r_idx)]

    # Slightly tighten dilatancy cone (sin_phi_eff = 0.5015 + tiny margin 1e-4) so exact rounding stays strictly dilatant!
    sin_eff = 0.5015
    q_k = np.zeros(nkv)
    for (a, b, c) in k_tris:
        (x0, y0), (x1, y1), (x2, y2) = k_nodes[a], k_nodes[b], k_nodes[c]
        det = float((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0))
        area = 0.5 * det
        gx = [float(y1 - y2) / det, float(y2 - y0) / det, float(y0 - y1) / det]
        gy = [float(x2 - x1) / det, float(x0 - x2) / det, float(x1 - x0) / det]
        for k_, v in enumerate((a, b, c)):
            q_k[2 * v] += area * 2.0 * gx[k_]
            q_k[2 * v + 1] += area * 2.0 * gy[k_]
        # s0 = (eps_xx + eps_yy) - margin, s1 = sin_eff*(eps_xx - eps_yy), s2 = sin_eff*(2*eps_xy)
        # Note: if triangle has an edge on y=0 (2 clamped vertices), eps_xx=0 identically, still eps_yy > 0 is allowed!
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-gx[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(-gy[k_])
        b_vec.append(-1e-4); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-sin_eff * gx[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(sin_eff * gy[k_])
        b_vec.append(0.0); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-sin_eff * gy[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(-sin_eff * gx[k_])
        b_vec.append(0.0); r_idx += 1
        cones.append(clarabel.SecondOrderConeT(3))
    sol_k = clarabel.DefaultSolver(
        sp.csc_matrix((nkv, nkv)), q_k,
        sp.csc_matrix((vals, (rows, cols)), shape=(r_idx, nkv)),
        np.array(b_vec), cones, st,
    ).solve()
    assert str(sol_k.status) in ("Solved", "AlmostSolved"), f"MC slope kin failed: {sol_k.status}"

    u_nodal_q = []
    for nid in range(NN_k):
        ux = fixed_u[2 * nid] if (2 * nid in fixed_u) else q_round(float(sol_k.x[2 * nid]), 1000000)
        uy = fixed_u[2 * nid + 1] if (2 * nid + 1 in fixed_u) else q_round(float(sol_k.x[2 * nid + 1]), 1000000)
        u_nodal_q.append((ux, uy))

    def mc_witness(rg: int, eps: Tuple[Fraction, Fraction, Fraction]):
        exx, eyy, exy = eps
        tr = exx + eyy
        assert tr >= 0, f"MC trace < 0: {float(tr)}"
        assert Fraction(1, 4) * ((exx - eyy) ** 2 + 4 * exy * exy) <= tr * tr, f"MC dilatancy violated!"
        # h = (c_cos / sin_phi) * tr = 2 * tr
        return ((Fraction(0), Fraction(0), Fraction(0)), eps, 2 * tr)

    kin_json = build_kin_cert_json(regions, bdry_segs, k_nodes, k_tris, k_reg, u_nodal_q, mc_witness)
    prob_path, cert_path = save_problem_and_cert(name, "limit", regions, bdry_segs, stress_json, kin_json, lam_l=lam_l_q)
    return run_certcheck(name, prob_path, cert_path)


# =============================================================================
# LANDMARK 4: Trapezoidal Masonry Gravity Dam (Heyman Rigid No-Tension Masonry)
# =============================================================================

def generate_masonry_dam_heyman(n_rays: int = 8, n_rings: int = 4) -> dict:
    name = f"masonry_dam_heyman_r{n_rays}x{n_rings}"
    print(f"\n=== Generating Landmark 4: {name} (Heyman Rigid No-Tension Dam, straight-crack ref = 27/5 = 5.400) ===")
    mat = {"kind": "no_tension_rigid"}
    dead_body = (Fraction(0), Fraction(-1))  # exact self-weight gravity!
    zero2 = (Fraction(0), Fraction(0))
    # Trapezoid (0,0)-(3,0)-(1,2)-(0,2), 2 coarse tris!
    coarse_tris: List[TriQ] = [
        ((Fraction(0), Fraction(0)), (Fraction(3), Fraction(0)), (Fraction(1), Fraction(2))),  # S0
        ((Fraction(0), Fraction(0)), (Fraction(1), Fraction(2)), (Fraction(0), Fraction(2))),  # S1
    ]
    regions = [CoarseRegion(t, mat, dead_body, zero2) for t in coarse_tris]
    # Upstream face (0, 2) -> (0, 0) has length 2, so hydrostatic pressure p(y) = lam*(2 - y)
    # integrates over dt in [0, 1] as parameterized traction t1_x(x, y) = 2 * (2 - y) = 4 - 2*y!
    bdry_segs = [
        BdrySeg((Fraction(0), Fraction(0)), (Fraction(3), Fraction(0)), bc_dir(), bc_dir()),   # clamped rock base
        BdrySeg((Fraction(3), Fraction(0)), (Fraction(1), Fraction(2)), bc_neu(), bc_neu()),   # 45-deg downstream face
        BdrySeg((Fraction(1), Fraction(2)), (Fraction(0), Fraction(2)), bc_neu(), bc_neu()),   # horizontal crest
        BdrySeg((Fraction(0), Fraction(2)), (Fraction(0), Fraction(0)),
                bc_neu(t1=(Fraction(4), Fraction(0), Fraction(-2))), bc_neu()),                # hydrostatic water pressure!
    ]

    # Build exact-Q Toe-Fan Mesh refining S0 and S1!
    nodes_q: List[PtQ] = []
    nid_map: Dict[PtQ, int] = {}

    def add_pt(p: PtQ) -> int:
        if p not in nid_map:
            nid_map[p] = len(nodes_q); nodes_q.append(p)
        return nid_map[p]

    tris: List[Tuple[int, int, int]] = []
    tri_reg: List[int] = []
    ss = [Fraction(k * k, n_rays * n_rays) for k in range(n_rays + 1)]
    # S1 = ((0,0), (1,2), (0,2))
    for k in range(n_rays):
        s0, s1 = ss[k], ss[k + 1]
        p0, p1 = (s0, 2 * s0), (s1, 2 * s1)
        q0, q1 = (Fraction(0), 2 * s0), (Fraction(0), 2 * s1)
        if k == 0:
            tris.append((add_pt((Fraction(0), Fraction(0))), add_pt(p1), add_pt(q1)))
            tri_reg.append(1)
        else:
            tris += [(add_pt(q0), add_pt(p0), add_pt(p1)), (add_pt(q0), add_pt(p1), add_pt(q1))]
            tri_reg += [1, 1]
    # S0 = ((0,0), (3,0), (1,2)): radial fan centered at TOE (3, 0)!
    toe = (Fraction(3), Fraction(0))
    toe_id = add_pt(toe)
    fs = [Fraction(r, n_rings) for r in range(1, n_rings + 1)]
    ring_ids = []
    for f in fs:
        row = []
        for s in ss:
            px, py = s, 2 * s
            row.append(add_pt((toe[0] + f * (px - toe[0]), toe[1] + f * (py - toe[1]))))
        ring_ids.append(row)
    for k in range(n_rays):
        tris.append((toe_id, ring_ids[0][k + 1], ring_ids[0][k]))
        tri_reg.append(0)
    for r in range(n_rings - 1):
        for k in range(n_rays):
            a = ring_ids[r][k]; b = ring_ids[r + 1][k]; c = ring_ids[r + 1][k + 1]; d = ring_ids[r][k + 1]
            tris += [(a, c, b), (a, d, c)]
            tri_reg += [0, 0]

    NN, NT = len(nodes_q), len(tris)
    st = clarabel.DefaultSettings(); st.verbose = False

    # --- 1. STATIC SOCP (NSD sigma <= -eps*I with tiny eps margin for exact-Q rationalization) ---
    eqs_s_var, nv_s = assemble_static_eq_rows_q(regions, bdry_segs, nodes_q, tris, tri_reg, lam_q=None, has_lam_var=True)
    r_a, c_a, v_a, b_a = eqs_to_sparse_flt(eqs_s_var, nv_s)
    r_idx = len(eqs_s_var)
    cones = [clarabel.ZeroConeT(r_idx)]
    # Note: on traction-free boundary edges (slope & crest), sigma has rank <= 1 (det = 0), so
    # we can't add strict isotropic -eps*I on free-boundary vertices! Instead, solve with exact NSD
    # and use a tiny margin ONLY on interior vertices, OR project with high precision + shrink lam slightly!
    # Wait: even better! Since NSD is homogeneous convex and `sigma_dead` (at lam=0) can be interior
    # except on free boundaries where sigma_nn = sigma_nt = 0 (rank-1 purely tangential compression <= 0!),
    # let's check: on any free-boundary vertex, `sigma = -c * t (x) t` ALREADY satisfies `det(sigma) == 0`
    # identically as long as `c >= 0`! Wait: let's tighten ONLY the SOC cone ratio by 0.99999? No, rank-1
    # on a free edge has `(sxx - syy)^2 + 4 sxy^2 == (sxx + syy)^2` IDENTICALLY!
    # So to preserve exact `sigma <= 0` on free-boundary vertices, the exact-Q projection naturally keeps
    # `sigma * n = 0` IDENTICALLY on every free-boundary vertex (from `A_Q x_Q == b_Q`!), which ALREADY
    # forces `det(sigma) == 0` IDENTICALLY!! We ONLY need `tr(sigma) <= 0` (which is strict `< 0` on loaded
    # edges, or `== 0` at the top crest where we can fix `s = 0` on the top tip!).
    # Let's add a small interior NSD margin (1e-4) ONLY on vertices NOT on a traction-free boundary!
    free_pts = set()
    for (p, q) in [(nodes_q[a], nodes_q[b]) for (a, b, c) in tris] + \
                  [(nodes_q[b], nodes_q[c]) for (a, b, c) in tris] + \
                  [(nodes_q[c], nodes_q[a]) for (a, b, c) in tris]:
        pass
    free_node_ids = set()
    for nid, (x, y) in enumerate(nodes_q):
        if y == 2 or (x + y == 3):  # crest or 45-deg downstream face!
            free_node_ids.add(nid)

    for t, (a, b, c) in enumerate(tris):
        for k, vid in enumerate((a, b, c)):
            # Interior vertices: add tiny 2e-4 isotropic compression margin so rounding is strictly NSD!
            margin = 0.0 if vid in free_node_ids else 2e-4
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 0); v_a.append(1.0)
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 1); v_a.append(1.0)
            b_a.append(-2.0 * margin); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 0); v_a.append(-1.0)
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 1); v_a.append(1.0)
            b_a.append(0.0); r_idx += 1
            r_a.append(r_idx); c_a.append(9 * t + 3 * k + 2); v_a.append(-2.0)
            b_a.append(0.0); r_idx += 1
            cones.append(clarabel.SecondOrderConeT(3))
    q_s = np.zeros(nv_s); q_s[9 * NT] = -1.0
    sol_s = clarabel.DefaultSolver(
        sp.csc_matrix((nv_s, nv_s)), q_s,
        sp.csc_matrix((v_a, (r_a, c_a)), shape=(r_idx, nv_s)),
        np.array(b_a), cones, st,
    ).solve()
    assert str(sol_s.status) in ("Solved", "AlmostSolved"), f"Dam static failed: {sol_s.status}"
    lam_flt = float(sol_s.x[9 * NT])
    # Slightly back off lam_L by 0.2% and take convex combination with pure-interior feasible solution if needed
    lam_l_q = Fraction(int(math.floor(lam_flt * 995)), 1000)

    # Re-solve at fixed lam_l_q maximizing minimum interior compression margin (gives rock-solid interior NSD!)
    eqs_s_fix, nv_sf = assemble_static_eq_rows_q(regions, bdry_segs, nodes_q, tris, tri_reg, lam_q=lam_l_q, has_lam_var=False)
    # At the top crest corners (0, 2) and (1, 2), traction-free crest meets upstream (p=0 at y=2) and 45-deg slope,
    # so exact Cauchy stress vanishes at BOTH top corners! Pin them to exact 0 in Clarabel & exact-Q projection!
    top_corners = {nid for nid, (x, y) in enumerate(nodes_q) if y == 2 and (x == 0 or x == 1)}
    fixed_s_vars: Dict[int, Fraction] = {}
    for t, (a, b, c) in enumerate(tris):
        for k, vid in enumerate((a, b, c)):
            if vid in top_corners:
                for comp in range(3):
                    fixed_s_vars[9 * t + 3 * k + comp] = Fraction(0)
                    eqs_s_fix.append(({9 * t + 3 * k + comp: Fraction(1)}, Fraction(0)))

    # Maximize margin `m` (extra var nv_sf) s.t. A x = b, sigma_int <= -m I, sigma_free <= 0, m <= 0.05!
    nv_m = nv_sf + 1
    m_col = nv_sf
    r_m, c_m, v_m, b_m = eqs_to_sparse_flt(eqs_s_fix, nv_m)
    r_idx = len(eqs_s_fix)
    cones_m = [clarabel.ZeroConeT(r_idx)]
    # m <= 0.05  <=>  m + s = 0.05, s >= 0
    r_m.append(r_idx); c_m.append(m_col); v_m.append(1.0); b_m.append(0.05); r_idx += 1
    cones_m.append(clarabel.NonnegativeConeT(1))
    for t, (a, b, c) in enumerate(tris):
        for k, vid in enumerate((a, b, c)):
            if vid in top_corners:
                continue  # already pinned to exact 0!
            # On non-corner free-edge vertices (det == 0 from free BC), also push trace <= -m (strict compression)!
            r_m.append(r_idx); c_m.append(9 * t + 3 * k + 0); v_m.append(1.0)
            r_m.append(r_idx); c_m.append(9 * t + 3 * k + 1); v_m.append(1.0)
            if vid not in free_node_ids:
                r_m.append(r_idx); c_m.append(m_col); v_m.append(2.0)
            b_m.append(0.0); r_idx += 1
            r_m.append(r_idx); c_m.append(9 * t + 3 * k + 0); v_m.append(-1.0)
            r_m.append(r_idx); c_m.append(9 * t + 3 * k + 1); v_m.append(1.0); b_m.append(0.0); r_idx += 1
            r_m.append(r_idx); c_m.append(9 * t + 3 * k + 2); v_m.append(-2.0); b_m.append(0.0); r_idx += 1
            cones_m.append(clarabel.SecondOrderConeT(3))
    q_m = np.zeros(nv_m); q_m[m_col] = -1.0
    sol_m = clarabel.DefaultSolver(
        sp.csc_matrix((nv_m, nv_m)), q_m,
        sp.csc_matrix((v_m, (r_m, c_m)), shape=(r_idx, nv_m)),
        np.array(b_m), cones_m, st,
    ).solve()
    assert str(sol_m.status) in ("Solved", "AlmostSolved"), f"Dam static margin solve failed: {sol_m.status}"
    print(f"  Static dam margin at lam_L={lam_l_q} ({float(lam_l_q):.4f}): m = {sol_m.x[m_col]:.6f}")

    # Exact-Q project (with top corners pinned to exact 0)!
    x_s_q = exact_rational_project(eqs_s_fix, nv_sf, np.array(sol_m.x[:nv_sf]),
                                   free_den=100000, fixed_vars=fixed_s_vars)
    sigma_nodal_q = []
    for t, (a, b, c) in enumerate(tris):
        vs = []
        for k, vid in enumerate((a, b, c)):
            sxx, syy, sxy = x_s_q[9 * t + 3 * k + 0], x_s_q[9 * t + 3 * k + 1], x_s_q[9 * t + 3 * k + 2]
            det_s = sxx * syy - sxy * sxy
            assert sxx <= 0 and syy <= 0 and det_s >= 0, (
                f"NSD failed tri {t} v {k} ({nodes_q[vid]}): s=({float(sxx):.6f},{float(syy):.6f},{float(sxy):.6f}), det={float(det_s):.3e}"
            )
            vs.append((sxx, syy, sxy))
        sigma_nodal_q.append((vs[0], vs[1], vs[2]))
    stress_json = build_stress_cert_json(regions, bdry_segs, nodes_q, tris, tri_reg, sigma_nodal_q, lam_q=lam_l_q)

    # --- 2. KINEMATIC SOCP (Exact PSD eps >= 0 on every triangle!) ---
    # On Ray 0 (y = 0): u = (0, 0).
    # On S0 Ray 1 (`ring_ids[r][1]`): u_x = 0 and u_y = c1 * y so ALL triangles in the bottom strip
    # between Ray 0 and Ray 1 satisfy eps = diag(0, c1) >= 0 IDENTICALLY in exact Q!
    # All other triangles have a strict interior PSD margin 1e-4 so rounding to D=10^6 is strictly PSD!
    base_nodes = {nid for nid, (x, y) in enumerate(nodes_q) if y == 0}
    ray1_nodes = [ring_ids[r][1] for r in range(n_rings)]
    strip0_nodes = base_nodes | set(ray1_nodes)
    ref_node = ray1_nodes[0]

    nkv = 2 * NN
    dead_w = np.zeros(nkv); live_w = np.zeros(nkv)
    for (a, b, c) in tris:
        area = float(tri_det2_q((nodes_q[a], nodes_q[b], nodes_q[c]))) / 2.0
        for v in (a, b, c): dead_w[2 * v + 1] += -area / 3.0
    left_nodes = sorted([nid for nid, (x, y) in enumerate(nodes_q) if x == 0], key=lambda nid: nodes_q[nid][1])
    for i in range(len(left_nodes) - 1):
        nA, nB = left_nodes[i], left_nodes[i + 1]
        yA, yB = float(nodes_q[nA][1]), float(nodes_q[nB][1])
        seg = yB - yA
        pA, pB = (2.0 - yA) * seg, (2.0 - yB) * seg
        live_w[2 * nA] += (2 * pA + pB) / 6.0
        live_w[2 * nB] += (pA + 2 * pB) / 6.0

    rows, cols, vals, b_vec = [], [], [], []
    r_idx = 0
    for nid in sorted(base_nodes):
        rows.append(r_idx); cols.append(2 * nid); vals.append(1.0); b_vec.append(0.0); r_idx += 1
        rows.append(r_idx); cols.append(2 * nid + 1); vals.append(1.0); b_vec.append(0.0); r_idx += 1
    for nid in ray1_nodes:
        rows.append(r_idx); cols.append(2 * nid); vals.append(1.0); b_vec.append(0.0); r_idx += 1
        if nid != ref_node:
            ratio = float(nodes_q[nid][1] / nodes_q[ref_node][1])
            rows.append(r_idx); cols.append(2 * nid + 1); vals.append(1.0)
            rows.append(r_idx); cols.append(2 * ref_node + 1); vals.append(-ratio)
            b_vec.append(0.0); r_idx += 1
    for k_ in range(nkv):
        if abs(live_w[k_]) > 0:
            rows.append(r_idx); cols.append(k_); vals.append(live_w[k_])
    b_vec.append(1.0); r_idx += 1
    cones_k = [clarabel.ZeroConeT(r_idx)]

    for (a, b, c) in tris:
        (x0, y0), (x1, y1), (x2, y2) = nodes_q[a], nodes_q[b], nodes_q[c]
        det = float((x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0))
        gx = [float(y1 - y2) / det, float(y2 - y0) / det, float(y0 - y1) / det]
        gy = [float(x2 - x1) / det, float(x0 - x2) / det, float(x1 - x0) / det]
        in_strip0 = all(v in strip0_nodes for v in (a, b, c))
        margin = 0.0 if in_strip0 else 1e-4
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-gx[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(-gy[k_])
        b_vec.append(-2.0 * margin); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-gx[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(gy[k_])
        b_vec.append(0.0); r_idx += 1
        for k_, v in enumerate((a, b, c)):
            rows.append(r_idx); cols.append(2 * v); vals.append(-gy[k_])
            rows.append(r_idx); cols.append(2 * v + 1); vals.append(-gx[k_])
        b_vec.append(0.0); r_idx += 1
        cones_k.append(clarabel.SecondOrderConeT(3))

    sol_k = clarabel.DefaultSolver(
        sp.csc_matrix((nkv, nkv)), -dead_w,
        sp.csc_matrix((vals, (rows, cols)), shape=(r_idx, nkv)),
        np.array(b_vec), cones_k, st,
    ).solve()
    assert str(sol_k.status) in ("Solved", "AlmostSolved"), f"Dam kin failed: {sol_k.status}"

    D_k = 1000000
    c1_q = Fraction(max(0, int(round(float(sol_k.x[2 * ref_node + 1]) / float(nodes_q[ref_node][1]) * D_k))), D_k)
    u_nodal_q = []
    for nid in range(NN):
        if nid in base_nodes:
            u_nodal_q.append((Fraction(0), Fraction(0)))
        elif nid in ray1_nodes:
            u_nodal_q.append((Fraction(0), c1_q * nodes_q[nid][1]))
        else:
            u_nodal_q.append((q_round(float(sol_k.x[2 * nid]), D_k),
                              q_round(float(sol_k.x[2 * nid + 1]), D_k)))

    def heyman_witness(rg: int, eps: Tuple[Fraction, Fraction, Fraction]):
        exx, eyy, exy = eps
        assert exx >= 0 and eyy >= 0 and exx * eyy - exy * exy >= 0, (
            f"PSD failed: eps=({float(exx):.6e},{float(eyy):.6e},{float(exy):.6e}), det={float(exx*eyy-exy*exy):.3e}"
        )
        return ((Fraction(0), Fraction(0), Fraction(0)), eps, Fraction(0))

    kin_json = build_kin_cert_json(regions, bdry_segs, nodes_q, tris, tri_reg, u_nodal_q, heyman_witness)
    prob_path, cert_path = save_problem_and_cert(name, "limit", regions, bdry_segs, stress_json, kin_json, lam_l=lam_l_q)
    return run_certcheck(name, prob_path, cert_path)


def main():
    import sys
    BENCH_DIR.mkdir(parents=True, exist_ok=True)
    assert CERTCHECK_BIN.exists(), f"Build certcheckmesh2d first: {CERTCHECK_BIN}"
    only = set(sys.argv[1:])
    all_jobs = [
        ("lbracket_corbel_N2", lambda: generate_lbracket_corbel(N=2)),
        ("lbracket_corbel_N4", lambda: generate_lbracket_corbel(N=4)),
        ("prandtl_punch_vm_k4", lambda: generate_prandtl_punch_vm(k_kin=4)),
        ("slope45_mohr_coulomb_N8", lambda: generate_slope45_mc(N_kin=8)),
        ("masonry_dam_heyman_r8x4", lambda: generate_masonry_dam_heyman(n_rays=8, n_rings=4)),
    ]
    results = []
    for key, fn in all_jobs:
        if not only or key in only:
            results.append(fn())
        else:
            prob_path = BENCH_DIR / f"{key}_problem.json"
            cert_path = BENCH_DIR / f"{key}_cert.json"
            if prob_path.exists() and cert_path.exists():
                results.append(run_certcheck(key, prob_path, cert_path))

    summary_path = BENCH_DIR / "verified_results.json"
    summary_path.write_text(json.dumps(results, indent=2))
    print(f"\nALL {len(results)} GATE 2 ENGINEERING LANDMARKS VERIFIED BY certcheckmesh2d!")
    print(f"Summary written to {summary_path}")


if __name__ == "__main__":
    main()
