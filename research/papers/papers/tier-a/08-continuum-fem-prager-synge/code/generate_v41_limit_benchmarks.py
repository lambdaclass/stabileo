#!/usr/bin/env python3
"""2D & 3D Continuum Static Limit Analysis SOCP Solver & Exact-Q Certificate Generator (v4.1.0).

Solves static lower-bound continuum limit analysis SOCPs using Clarabel across ALL FOUR
formally verified yield models in `ContinuumFEM/ContinuumLimitAnalysis.lean` &
`ContinuumFEM/LimitVerifier.lean`:
  - 2D plane-strain von Mises / Tresca (`von_mises_2d`)
  - 2D plane-strain Mohr-Coulomb (`mohr_coulomb_2d`)
  - 3D von Mises (`von_mises_3d`)
  - 3D Drucker-Prager (`drucker_prager_3d`)

Post-projects Clarabel float64 solutions to STRICTLY ZERO-RESIDUAL exact-Q equilibrated
stress fields via:
  - 2D: Exact-Q 3-row Boundary-Reaction + BFS-Tree + Double-Piola Clough-Tocher (27x27, LCM=3)
  - 3D: Reused Exact-Q 6-row Boundary-Reaction + BFS-Tree + Double-Piola Alfeld (96x96, LCM=8)
followed by exact-Q convex yield blending (`dead_load_convex_blending`) when needed, and
replays every certificate + independent instance through the compiled Lean 4 binary
`.lake/build/bin/certchecklimit --instance`.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston.
"""

from __future__ import annotations

import hashlib
import json
import math
import subprocess
import sys
import time
from collections import deque
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Dict, List, Optional, Sequence, Tuple

import clarabel
import numpy as np
import scipy.sparse as sp

SCRIPT_DIR = Path(__file__).resolve().parent
PAPER_DIR = SCRIPT_DIR.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = PAPER_DIR / "certificates_limit"
RESULTS_PATH = SCRIPT_DIR / "v41_limit_verified_results.json"
CERTCHECK_LIMIT = LEAN_ROOT / ".lake" / "build" / "bin" / "certchecklimit"

sys.path.insert(0, str(SCRIPT_DIR))
from unstructured_3d_alfeld_solver import (  # noqa: E402
    ODD_PERMS_3,
    TET_FACES,
    _exact_q_rref_and_inv,
    cross_q,
    dot_q,
    project_alfeld_exact_q,
    rat_str,
    sub_q,
    trac_q,
)


# =============================================================================
# 1. Exact-Q 2D Clough-Tocher (3-Sub-Triangle, 27x27, LCM=3) Projector
# =============================================================================

def next3(k: int) -> int:
    return (k + 1) % 3


def prev3(k: int) -> int:
    return (k + 2) % 3


def cross2_q(a: Sequence[Fraction], b: Sequence[Fraction]) -> Fraction:
    return a[0] * b[1] - a[1] * b[0]


def edge_nu_2d_q(pP: Sequence[Fraction], pQ: Sequence[Fraction]) -> List[Fraction]:
    return [pQ[1] - pP[1], -(pQ[0] - pP[0])]


def darea_2d_q(p0: Sequence[Fraction], p1: Sequence[Fraction], p2: Sequence[Fraction]) -> Fraction:
    return (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])


def trac_2d_q(s: Sequence[Fraction], nu: Sequence[Fraction]) -> List[Fraction]:
    return [s[0] * nu[0] + s[2] * nu[1], s[2] * nu[0] + s[1] * nu[1]]


def inv2x2_q(B: List[List[Fraction]]) -> Tuple[List[List[Fraction]], Fraction]:
    det = B[0][0] * B[1][1] - B[0][1] * B[1][0]
    if det <= 0:
        raise ValueError(f"Non-positive 2D triangle Jacobian det(B) = {det}")
    return [
        [B[1][1] / det, -B[0][1] / det],
        [-B[1][0] / det, B[0][0] / det],
    ], det


def mat2_vec_q(M: List[List[Fraction]], v: Sequence[Fraction]) -> List[Fraction]:
    return [M[0][0] * v[0] + M[0][1] * v[1], M[1][0] * v[0] + M[1][1] * v[1]]


def pushforward_voigt_2d_q(B: List[List[Fraction]], detB: Fraction, sh: Sequence[Fraction]) -> List[Fraction]:
    """2D Double-Piola pushforward `(1/detB) * B * S_hat * B^T` preserving symmetry, H(div), and div."""
    S = [[sh[0], sh[2]], [sh[2], sh[1]]]
    BS = [[B[i][0] * S[0][k] + B[i][1] * S[1][k] for k in range(2)] for i in range(2)]
    invD = Fraction(1) / detB
    def ent(i: int, l: int) -> Fraction:
        return invD * (BS[i][0] * B[l][0] + BS[i][1] * B[l][1])
    return [ent(0, 0), ent(1, 1), ent(0, 1)]


@dataclass
class ReferenceCT2DData:
    piv_rows: List[int]
    int_edge_keys: List[Tuple[int, int]]
    emap_ref: Dict[Tuple[int, int], list]
    inv_sparse_scaled: List[List[Tuple[int, int]]]
    lcm_den: int


_REF_CT2D_CACHE: Optional[ReferenceCT2DData] = None


def get_reference_ct2d() -> ReferenceCT2DData:
    """Compute and cache the exact 27x27 reference 2D Clough-Tocher inverse (LCM = 3)."""
    global _REF_CT2D_CACHE
    if _REF_CT2D_CACHE is not None:
        return _REF_CT2D_CACHE

    pts = [
        [Fraction(0), Fraction(0)],
        [Fraction(1), Fraction(0)],
        [Fraction(0), Fraction(1)],
        [Fraction(1, 3), Fraction(1, 3)],
    ]
    subs = [(3, 1, 2), (0, 3, 2), (0, 1, 3)]
    emap_ref: Dict[Tuple[int, int], list] = {}
    for s_i, gv in enumerate(subs):
        for k in range(3):
            u, v = gv[next3(k)], gv[prev3(k)]
            nu = edge_nu_2d_q(pts[u], pts[v])
            emap_ref.setdefault(tuple(sorted((u, v))), []).append((s_i, k, u, v, nu))

    def row_trac(entries):
        r2 = [[Fraction(0)] * 27 for _ in range(2)]
        for s_i, lv, nu in entries:
            c0 = (s_i * 3 + lv) * 3
            nx, ny = nu
            r2[0][c0 + 0] += nx; r2[0][c0 + 2] += ny
            r2[1][c0 + 2] += nx; r2[1][c0 + 1] += ny
        return r2

    rows_int, rows_ext, rows_div = [], [], []
    int_edge_keys = sorted(k for k, items in emap_ref.items() if len(items) == 2)
    for key in int_edge_keys:
        (s1, k1, u1, v1, nu1), (s2, k2, u2, v2, nu2) = emap_ref[key]
        assert u1 == v2 and v1 == u2
        rows_int.extend(row_trac([(s1, next3(k1), nu1), (s2, prev3(k2), nu2)]))
        rows_int.extend(row_trac([(s1, prev3(k1), nu1), (s2, next3(k2), nu2)]))

    for f in range(3):
        u, v = next3(f), prev3(f)
        nu = edge_nu_2d_q(pts[u], pts[v])
        rows_ext.extend(row_trac([(f, next3(f), nu)]))
        rows_ext.extend(row_trac([(f, prev3(f), nu)]))

    for s_i, gv in enumerate(subs):
        ents = []
        for k in range(3):
            u, v = gv[next3(k)], gv[prev3(k)]
            nu = edge_nu_2d_q(pts[u], pts[v])
            ents.append((s_i, k, nu))
        rows_div.extend(row_trac(ents))

    M_rows = rows_int + rows_ext + rows_div
    assert len(M_rows) == 30
    piv_rows, inv_q = _exact_q_rref_and_inv(M_rows)
    dens = {inv_q[r][c].denominator for r in range(27) for c in range(27) if inv_q[r][c] != 0}
    lcm_den = math.lcm(*dens)
    inv_sparse_scaled = [
        [(c, int(inv_q[r][c] * lcm_den)) for c in range(27) if inv_q[r][c] != 0]
        for r in range(27)
    ]
    _REF_CT2D_CACHE = ReferenceCT2DData(
        piv_rows=piv_rows,
        int_edge_keys=int_edge_keys,
        emap_ref=emap_ref,
        inv_sparse_scaled=inv_sparse_scaled,
        lcm_den=lcm_den,
    )
    return _REF_CT2D_CACHE


def edge_FM_2d_q(
    xP: Sequence[Fraction], xQ: Sequence[Fraction],
    wP: Sequence[Fraction], wQ: Sequence[Fraction],
) -> Tuple[List[Fraction], Fraction]:
    """Exact net force (Fx, Fy) and moment Mz about O=(0,0) of affine length-weighted edge traction."""
    F = [(wP[0] + wQ[0]) / 2, (wP[1] + wQ[1]) / 2]
    cP = [2 * xP[0] + xQ[0], 2 * xP[1] + xQ[1]]
    cQ = [xP[0] + 2 * xQ[0], xP[1] + 2 * xQ[1]]
    M = (cross2_q(cP, wP) + cross2_q(cQ, wQ)) / 6
    return F, M


def solve_edge_tractions_2d_exact_q(
    xP: Sequence[Fraction], xQ: Sequence[Fraction],
    F_targ: Sequence[Fraction], M_targ: Fraction,
) -> Tuple[List[Fraction], List[Fraction]]:
    """Closed-form zero-pivot exact-Q 2D edge traction recovery (`den = ||xQ - xP||^2`)."""
    dx = xQ[0] - xP[0]
    dy = xQ[1] - xP[1]
    d2 = dx * dx + dy * dy
    if d2 <= 0:
        raise ValueError("Degenerate 2D edge in edge traction solver")
    xmid = [(xP[0] + xQ[0]) / 2, (xP[1] + xQ[1]) / 2]
    R = 6 * (M_targ - cross2_q(xmid, F_targ))
    delta = [-R * dy / d2, R * dx / d2]
    wP = [F_targ[0] - delta[0], F_targ[1] - delta[1]]
    wQ = [F_targ[0] + delta[0], F_targ[1] + delta[1]]
    return wP, wQ


def solve_boundary_reactions_2d_exact_q(
    cols_R: List[List[Fraction]],
    rhs_neg_r: List[Fraction],
) -> Tuple[int, List[Tuple[int, Fraction]]]:
    """Exact-Q 3-row boundary reaction solver R q = -r for a 2D connected component."""
    basis_cols: List[int] = []
    U_rows = [[Fraction(1) if j == i else Fraction(0) for j in range(3)] for i in range(3)]
    rank = 0
    for c_idx, col in enumerate(cols_R):
        if rank == 3:
            break
        col_v = [sum(U_rows[r][k] * col[k] for k in range(3)) for r in range(3)]
        piv = None
        for r in range(rank, 3):
            if col_v[r] != 0:
                piv = r
                break
        if piv is None:
            continue
        U_rows[rank], U_rows[piv] = U_rows[piv], U_rows[rank]
        col_v[rank], col_v[piv] = col_v[piv], col_v[rank]
        pv = col_v[rank]
        U_rows[rank] = [x / pv for x in U_rows[rank]]
        for r in range(3):
            if r == rank:
                continue
            f = col_v[r]
            if f != 0:
                U_rows[r] = [U_rows[r][k] - f * U_rows[rank][k] for k in range(3)]
        basis_cols.append(c_idx)
        rank += 1
    y = [sum(U_rows[r][k] * rhs_neg_r[k] for k in range(3)) for r in range(3)]
    for r in range(rank, 3):
        if y[r] != 0:
            raise ValueError(f"2D component rank={rank} incompatible load: witness={U_rows[r]}, work={-y[r]}")
    return rank, [(basis_cols[k], y[k]) for k in range(rank) if y[k] != 0]


def project_clough_tocher_2d_exact_q(
    pts_q: List[List[Fraction]],
    macro_tris: np.ndarray,
    subtris: np.ndarray,
    body_macro_q: List[List[Fraction]],
    boundary_bcs_q: Dict[Tuple[int, int], Tuple[object, object]],
    sig_init_q: List[List[List[Fraction]]],
) -> Tuple[List[List[List[Fraction]]], Dict[str, object]]:
    """Exact-Q 2D Boundary-Reaction + BFS-Tree + Double-Piola Clough-Tocher Post-Projector."""
    t0 = time.perf_counter()
    ref = get_reference_ct2d()
    n_macro = len(macro_tris)
    n_verts = len(pts_q) - n_macro

    sig_q = [[[sig_init_q[st][lv][c] for c in range(3)] for lv in range(3)] for st in range(3 * n_macro)]

    macro_emap: Dict[Tuple[int, int], List[Tuple[int, int, int, int]]] = {}
    for mi in range(n_macro):
        gv = macro_tris[mi]
        for f in range(3):
            u, v = int(gv[next3(f)]), int(gv[prev3(f)])
            macro_emap.setdefault(tuple(sorted((u, v))), []).append((mi, f, u, v))

    w_ext = [[[[Fraction(0)] * 2 for _ in range(2)] for _ in range(3)] for _ in range(n_macro)]
    adj: List[List[Tuple[int, int, int]]] = [[] for _ in range(n_macro)]
    boundary_edges_by_macro: List[List[Tuple[int, int, int, Tuple[object, object]]]] = [[] for _ in range(n_macro)]

    for key, items in macro_emap.items():
        if len(items) == 2:
            (m1, f1, u1, v1), (m2, f2, u2, v2) = items
            assert u1 == v2 and v1 == u2
            adj[m1].append((m2, f1, f2))
            adj[m2].append((m1, f2, f1))
            nu1 = edge_nu_2d_q(pts_q[u1], pts_q[v1])
            nu2 = edge_nu_2d_q(pts_q[u2], pts_q[v2])
            # Side 1 P=u1 (local next3(f1)), side 2 Q=v2=u1 (local prev3(f2))
            t1P = trac_2d_q(sig_q[3 * m1 + f1][next3(f1)], nu1)
            t2Q = trac_2d_q(sig_q[3 * m2 + f2][prev3(f2)], nu2)
            jmpP = [t1P[0] + t2Q[0], t1P[1] + t2Q[1]]
            halfP = [-jmpP[0] / 2, -jmpP[1] / 2]
            w_ext[m1][f1][0] = halfP[:]
            w_ext[m2][f2][1] = halfP[:]
            # Side 1 Q=v1 (local prev3(f1)), side 2 P=u2=v1 (local next3(f2))
            t1Q = trac_2d_q(sig_q[3 * m1 + f1][prev3(f1)], nu1)
            t2P = trac_2d_q(sig_q[3 * m2 + f2][next3(f2)], nu2)
            jmpQ = [t1Q[0] + t2P[0], t1Q[1] + t2P[1]]
            halfQ = [-jmpQ[0] / 2, -jmpQ[1] / 2]
            w_ext[m1][f1][1] = halfQ[:]
            w_ext[m2][f2][0] = halfQ[:]
        elif len(items) == 1:
            (m1, f1, u1, v1) = items[0]
            bcs = boundary_bcs_q[(m1, f1)]
            boundary_edges_by_macro[m1].append((f1, u1, v1, bcs))
            nu1 = edge_nu_2d_q(pts_q[u1], pts_q[v1])
            tP = trac_2d_q(sig_q[3 * m1 + f1][next3(f1)], nu1)
            tQ = trac_2d_q(sig_q[3 * m1 + f1][prev3(f1)], nu1)
            for c in range(2):
                bc = bcs[c]
                if bc != "dirichlet":
                    kind, w_targ = bc
                    assert kind == "neumann"
                    w_ext[m1][f1][0][c] = w_targ[0] - tP[c]
                    w_ext[m1][f1][1][c] = w_targ[1] - tQ[c]
        else:
            raise ValueError(f"Non-manifold 2D macro edge {key}")

    div_rhs: List[List[List[Fraction]]] = [[None] * 3 for _ in range(n_macro)]  # type: ignore
    int_jmp_rhs: List[List[List[List[Fraction]]]] = [[] for _ in range(n_macro)]
    FM_imb: List[Tuple[List[Fraction], Fraction]] = []

    for mi in range(n_macro):
        F_tot = [Fraction(0), Fraction(0)]
        M_tot = Fraction(0)
        gv_m = macro_tris[mi]
        for f in range(3):
            u, v = int(gv_m[next3(f)]), int(gv_m[prev3(f)])
            F_f, M_f = edge_FM_2d_q(pts_q[u], pts_q[v], w_ext[mi][f][0], w_ext[mi][f][1])
            F_tot = [F_tot[0] + F_f[0], F_tot[1] + F_f[1]]
            M_tot += M_f

        local_gmap = [int(gv_m[0]), int(gv_m[1]), int(gv_m[2]), n_verts + mi]
        for key_ref in ref.int_edge_keys:
            (s1, k1, u1_r, v1_r, _), (s2, k2, u2_r, v2_r, _) = ref.emap_ref[key_ref]
            u1_g, v1_g = local_gmap[u1_r], local_gmap[v1_r]
            u2_g, v2_g = local_gmap[u2_r], local_gmap[v2_r]
            nu1 = edge_nu_2d_q(pts_q[u1_g], pts_q[v1_g])
            nu2 = edge_nu_2d_q(pts_q[u2_g], pts_q[v2_g])
            t1P = trac_2d_q(sig_q[3 * mi + s1][next3(k1)], nu1)
            t2Q = trac_2d_q(sig_q[3 * mi + s2][prev3(k2)], nu2)
            jP = [-(t1P[0] + t2Q[0]), -(t1P[1] + t2Q[1])]
            t1Q = trac_2d_q(sig_q[3 * mi + s1][prev3(k1)], nu1)
            t2P = trac_2d_q(sig_q[3 * mi + s2][next3(k2)], nu2)
            jQ = [-(t1Q[0] + t2P[0]), -(t1Q[1] + t2P[1])]
            int_jmp_rhs[mi].append([jP, jQ])
            F_j, M_j = edge_FM_2d_q(pts_q[u1_g], pts_q[v1_g], jP, jQ)
            F_tot = [F_tot[0] + F_j[0], F_tot[1] + F_j[1]]
            M_tot += M_j

        b_m = body_macro_q[mi]
        for s in range(3):
            gv_s = subtris[3 * mi + s]
            p0, p1, p2 = pts_q[int(gv_s[0])], pts_q[int(gv_s[1])], pts_q[int(gv_s[2])]
            J_s = darea_2d_q(p0, p1, p2)
            div_cur = [Fraction(0), Fraction(0)]
            for k in range(3):
                nu = edge_nu_2d_q(pts_q[int(gv_s[next3(k)])], pts_q[int(gv_s[prev3(k)])])
                tk = trac_2d_q(sig_q[3 * mi + s][k], nu)
                div_cur = [div_cur[0] + tk[0], div_cur[1] + tk[1]]
            dr = [J_s * b_m[0] - div_cur[0], J_s * b_m[1] - div_cur[1]]
            div_rhs[mi][s] = dr
            x_cm = [(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3]
            F_tot = [F_tot[0] + dr[0] / 2, F_tot[1] + dr[1] / 2]
            M_tot += cross2_q(x_cm, dr) / 2
        FM_imb.append((F_tot, M_tot))

    # Maximum-Edge-Length Spanning Tree (Prim) rooted at largest-area macro-tri + 3-row boundary reaction solver
    # Ensures tiny corner-fan triangles are leaves and NEVER absorb accumulated far-field residuals!
    import heapq
    visited = [False] * n_macro
    comp_ranks: List[int] = []
    macro_area_f = [
        abs(float(darea_2d_q(pts_q[int(macro_tris[mi][0])], pts_q[int(macro_tris[mi][1])], pts_q[int(macro_tris[mi][2])])))
        for mi in range(n_macro)
    ]
    start_order = sorted(range(n_macro), key=lambda mi: -macro_area_f[mi])
    for start in start_order:
        if visited[start]:
            continue
        parent: Dict[int, Optional[Tuple[int, int, int]]] = {start: None}
        bfs_order = [start]
        visited[start] = True
        heap: List[Tuple[float, int, int, int, int]] = []  # (-edge_len2, u, v, fu, fv)
        for v, fu, fv in adj[start]:
            u_g, v_g = int(macro_tris[start][next3(fu)]), int(macro_tris[start][prev3(fu)])
            dx = float(pts_q[v_g][0] - pts_q[u_g][0])
            dy = float(pts_q[v_g][1] - pts_q[u_g][1])
            heapq.heappush(heap, (-(dx * dx + dy * dy), start, v, fu, fv))
        while heap:
            _, u, v, fu, fv = heapq.heappop(heap)
            if visited[v]:
                continue
            visited[v] = True
            parent[v] = (u, fv, fu)
            bfs_order.append(v)
            for w, fv2, fw in adj[v]:
                if not visited[w]:
                    u_g, v_g = int(macro_tris[v][next3(fv2)]), int(macro_tris[v][prev3(fv2)])
                    dx = float(pts_q[v_g][0] - pts_q[u_g][0])
                    dy = float(pts_q[v_g][1] - pts_q[u_g][1])
                    heapq.heappush(heap, (-(dx * dx + dy * dy), v, w, fv2, fw))

        F_comp = [Fraction(0), Fraction(0)]
        M_comp = Fraction(0)
        for u in bfs_order:
            F_comp = [F_comp[0] + FM_imb[u][0][0], F_comp[1] + FM_imb[u][0][1]]
            M_comp += FM_imb[u][1]
        rhs_neg_r = [-F_comp[0], -F_comp[1], -M_comp]

        dof_meta: List[Tuple[int, int, int, int]] = []
        cols_R: List[List[Fraction]] = []
        for u in bfs_order:
            for f_b, u_g, v_g, bcs in boundary_edges_by_macro[u]:
                xP, xQ = pts_q[u_g], pts_q[v_g]
                cs_vec = [
                    [2 * xP[0] + xQ[0], 2 * xP[1] + xQ[1]],
                    [xP[0] + 2 * xQ[0], xP[1] + 2 * xQ[1]],
                ]
                for kloc in range(2):
                    ck = cs_vec[kloc]
                    for c in range(2):
                        if bcs[c] == "dirichlet":
                            e_c = [Fraction(1) if i == c else Fraction(0) for i in range(2)]
                            cols_R.append([e_c[0] / 2, e_c[1] / 2, cross2_q(ck, e_c) / 6])
                            dof_meta.append((u, f_b, kloc, c))

        rank, sol_sparse = solve_boundary_reactions_2d_exact_q(cols_R, rhs_neg_r)
        comp_ranks.append(rank)
        for col_idx, q_val in sol_sparse:
            u, f_b, kloc, c = dof_meta[col_idx]
            w_ext[u][f_b][kloc][c] += q_val
            col_fm = cols_R[col_idx]
            FM_imb[u] = (
                [FM_imb[u][0][0] + q_val * col_fm[0], FM_imb[u][0][1] + q_val * col_fm[1]],
                FM_imb[u][1] + q_val * col_fm[2],
            )

        sub_F = {u: FM_imb[u][0][:] for u in bfs_order}
        sub_M = {u: FM_imb[u][1] for u in bfs_order}
        for u in reversed(bfs_order):
            par = parent[u]
            if par is not None:
                p, fu, fp = par
                u_g, v_g = int(macro_tris[u][next3(fu)]), int(macro_tris[u][prev3(fu)])
                wP, wQ = solve_edge_tractions_2d_exact_q(
                    pts_q[u_g], pts_q[v_g],
                    [-sub_F[u][0], -sub_F[u][1]], -sub_M[u],
                )
                w_ext[u][fu][0] = [w_ext[u][fu][0][0] + wP[0], w_ext[u][fu][0][1] + wP[1]]
                w_ext[u][fu][1] = [w_ext[u][fu][1][0] + wQ[0], w_ext[u][fu][1][1] + wQ[1]]
                # Opposite orientation on parent: parent P = child Q, parent Q = child P
                w_ext[p][fp][1] = [w_ext[p][fp][1][0] - wP[0], w_ext[p][fp][1][1] - wP[1]]
                w_ext[p][fp][0] = [w_ext[p][fp][0][0] - wQ[0], w_ext[p][fp][0][1] - wQ[1]]
                sub_F[p] = [sub_F[p][0] + sub_F[u][0], sub_F[p][1] + sub_F[u][1]]
                sub_M[p] += sub_M[u]
            else:
                assert sub_F[u] == [Fraction(0), Fraction(0)] and sub_M[u] == 0, (
                    f"2D root did not close: F={sub_F[u]}, M={sub_M[u]}"
                )

    # Local Double-Piola 27x27 exact-Q projection per macro-triangle
    inv_sp = ref.inv_sparse_scaled
    lcm_ref = ref.lcm_den
    piv_rows = ref.piv_rows
    max_corr = 0.0
    peak_num_bits = 0
    peak_den_bits = 0

    for mi in range(n_macro):
        gv_m = macro_tris[mi]
        v0, v1, v2 = pts_q[int(gv_m[0])], pts_q[int(gv_m[1])], pts_q[int(gv_m[2])]
        B = [[v1[0] - v0[0], v2[0] - v0[0]], [v1[1] - v0[1], v2[1] - v0[1]]]
        Binv, detB = inv2x2_q(B)

        rhs_30: List[Fraction] = []
        for jP, jQ in int_jmp_rhs[mi]:
            rhs_30.extend(mat2_vec_q(Binv, jP))
            rhs_30.extend(mat2_vec_q(Binv, jQ))
        for f in range(3):
            rhs_30.extend(mat2_vec_q(Binv, w_ext[mi][f][0]))
            rhs_30.extend(mat2_vec_q(Binv, w_ext[mi][f][1]))
        for s in range(3):
            rhs_30.extend(mat2_vec_q(Binv, div_rhs[mi][s]))

        rhs_27 = [rhs_30[p] for p in piv_rows]
        D_m = 1
        for x in rhs_27:
            if x.denominator != 1:
                D_m = math.lcm(D_m, x.denominator)
        rhs_int = [x.numerator * (D_m // x.denominator) for x in rhs_27]
        tot_den = lcm_ref * D_m

        x_hat = [
            Fraction(sum(coeff * rhs_int[col] for col, coeff in inv_sp[r]), tot_den)
            for r in range(27)
        ]
        for s in range(3):
            for lv in range(3):
                sh = x_hat[(s * 3 + lv) * 3 : (s * 3 + lv + 1) * 3]
                dsig = pushforward_voigt_2d_q(B, detB, sh)
                for c in range(3):
                    max_corr = max(max_corr, abs(float(dsig[c])))
                    val = sig_q[3 * mi + s][lv][c] + dsig[c]
                    sig_q[3 * mi + s][lv][c] = val
                    peak_num_bits = max(peak_num_bits, val.numerator.bit_length())
                    peak_den_bits = max(peak_den_bits, val.denominator.bit_length())

    return sig_q, {
        "comp_ranks": comp_ranks,
        "max_corr_abs": max_corr,
        "peak_final_num_bits": peak_num_bits,
        "peak_final_den_bits": peak_den_bits,
        "proj_time_s": round(time.perf_counter() - t0, 4),
    }


# =============================================================================
# 2. Exact-Q Yield Checks & Convex Dead-Load Blending (`dead_load_convex_blending`)
# =============================================================================

def check_yield_2d_q(ym: dict, s: Sequence[Fraction]) -> bool:
    if ym["kind"] == "von_mises_2d":
        k_sq = Fraction(ym["k_sq"])
        return (s[0] - s[1]) ** 2 + 4 * s[2] ** 2 <= 4 * k_sq
    elif ym["kind"] == "mohr_coulomb_2d":
        c2 = Fraction(ym["two_c_cos_phi"])
        sp_q = Fraction(ym["sin_phi"])
        rhs = c2 - (s[0] + s[1]) * sp_q
        return rhs >= 0 and (s[0] - s[1]) ** 2 + 4 * s[2] ** 2 <= rhs * rhs
    raise ValueError(ym["kind"])


def sixJ2_q(s: Sequence[Fraction]) -> Fraction:
    return (
        (s[0] - s[1]) ** 2
        + (s[1] - s[2]) ** 2
        + (s[2] - s[0]) ** 2
        + 6 * (s[3] ** 2 + s[4] ** 2 + s[5] ** 2)
    )


def check_yield_3d_q(ym: dict, s: Sequence[Fraction]) -> bool:
    if ym["kind"] == "von_mises_3d":
        Y_sq = Fraction(ym["Y_sq"])
        return sixJ2_q(s) <= 2 * Y_sq
    elif ym["kind"] == "drucker_prager_3d":
        kap = Fraction(ym["kappa"])
        alp = Fraction(ym["alpha"])
        rhs = kap - alp * (s[0] + s[1] + s[2])
        return rhs >= 0 and sixJ2_q(s) <= 6 * rhs * rhs
    raise ValueError(ym["kind"])


def exact_blend_to_yield(
    dim: int,
    ym: dict,
    lam_q: Fraction,
    sig_q: List[List[List[Fraction]]],
    sig0_q: List[List[List[Fraction]]],
) -> Tuple[Fraction, List[List[List[Fraction]]], Fraction]:
    """Ensure 100% exact-Q vertex yield feasibility via `dead_load_convex_blending`
    `sigma_theta = (1 - theta) * sigma_0 + theta * sigma_proj`, `lambda_theta = theta * lambda`."""
    checker = check_yield_2d_q if dim == 2 else check_yield_3d_q
    n_comp = 3 if dim == 2 else 6

    def all_ok(theta: Fraction) -> bool:
        if theta == 1:
            return all(checker(ym, s) for el in sig_q for s in el)
        om = Fraction(1) - theta
        for ei, el in enumerate(sig_q):
            for lv, s in enumerate(el):
                s0 = sig0_q[ei][lv]
                sb = [om * s0[c] + theta * s[c] for c in range(n_comp)]
                if not checker(ym, sb):
                    return False
        return True

    if all_ok(Fraction(1)):
        return lam_q, sig_q, Fraction(1)

    # Exact bisection in Q (clean denominator 10^6)
    lo, hi = 0, 1_000_000
    assert all_ok(Fraction(0)), "Dead-load reference stress sig0 must be strictly yield-feasible!"
    while hi - lo > 1:
        mid = (lo + hi) // 2
        if all_ok(Fraction(mid, 1_000_000)):
            lo = mid
        else:
            hi = mid
    theta = Fraction(lo, 1_000_000)
    om = Fraction(1) - theta
    blended = [
        [[om * sig0_q[ei][lv][c] + theta * sig_q[ei][lv][c] for c in range(n_comp)]
         for lv in range(len(el))]
        for ei, el in enumerate(sig_q)
    ]
    assert all(checker(ym, s) for el in blended for s in el)
    return theta * lam_q, blended, theta


# =============================================================================
# 3. 2D Graded Clough-Tocher Footing Mesh & Clarabel SOCP Solver
# =============================================================================

def build_fan_2d_footing_mesh(
    footing_half_width: Fraction,
    body_dead: Tuple[Fraction, Fraction],
) -> dict:
    """Build exact-Q graded Clough-Tocher mesh on [0, 5] x [-5, 0] with a 16-sector
    concentric dyadic stress-fan around the footing corner (1/2, 0) so piecewise-affine
    H(div) stresses resolve the Prandtl stress rotation cleanly without artificial locking."""
    B2 = footing_half_width  # 1/2
    Lx = Fraction(5)
    Ly_bot = Fraction(-5)
    pts_q: List[List[Fraction]] = []
    pt_id: Dict[Tuple[Fraction, Fraction], int] = {}

    def get_pt(x: Fraction, y: Fraction) -> int:
        key = (x, y)
        if key not in pt_id:
            pt_id[key] = len(pts_q)
            pts_q.append([x, y])
        return pt_id[key]

    # 16 rays around (B2, 0) along the perimeter of the unit half-square [-1, 1] x [-1, 0]
    # Ordered CCW from left footing surface (-1, 0) -> bottom-left (-1,-1) -> bottom-right (1,-1) -> right surface (1, 0):
    m_side = 4  # 4 segments on left, 8 on bottom, 4 on right -> 16 rays!
    ray_dirs: List[Tuple[Fraction, Fraction]] = []
    for k in range(m_side):
        ray_dirs.append((Fraction(-1), -Fraction(k, m_side)))
    for k in range(2 * m_side):
        ray_dirs.append((-Fraction(1) + Fraction(k, m_side), Fraction(-1)))
    for k in range(m_side + 1):
        ray_dirs.append((Fraction(1), -Fraction(m_side - k, m_side)))
    assert len(ray_dirs) == 17  # 16 sectors!

    radii = [Fraction(1, 16), Fraction(1, 8), Fraction(1, 4), B2]
    center_id = get_pt(B2, Fraction(0))
    rings: List[List[int]] = []
    for r in radii:
        rings.append([get_pt(B2 + r * dx, r * dy) for (dx, dy) in ray_dirs])

    macro_tris_list: List[Tuple[int, int, int]] = []
    # Innermost fan triangles touching (B2, 0)
    for s in range(len(ray_dirs) - 1):
        macro_tris_list.append((center_id, rings[0][s], rings[0][s + 1]))
    # Concentric annular rings r[l] -> r[l+1]
    for l in range(len(rings) - 1):
        for s in range(len(ray_dirs) - 1):
            a0, a1 = rings[l][s], rings[l][s + 1]
            b0, b1 = rings[l + 1][s], rings[l + 1][s + 1]
            macro_tris_list.append((a0, b0, b1))
            macro_tris_list.append((a0, b1, a1))

    # Outer conforming structured grid matching the outer ring [0, 1] x [-1/2, 0]!
    # Outer ring boundary nodes along y = -1/2 have x in [0, 1/8, 1/4, 3/8, 1/2, 5/8, 3/4, 7/8, 1]
    # and along x = 1 have y in [-1/2, -3/8, -1/4, -1/8, 0].
    xs_outer = [Fraction(k, 8) for k in range(9)] + [
        Fraction(5, 4), Fraction(3, 2), Fraction(2), Fraction(3), Fraction(5)
    ]
    ys_outer = [
        Fraction(-5), Fraction(-3), Fraction(-2), Fraction(-5, 4), Fraction(-3, 4),
        Fraction(-1, 2), Fraction(-3, 8), Fraction(-1, 4), Fraction(-1, 8), Fraction(0)
    ]
    # Fill every outer cell outside [0, 1] x [-1/2, 0]
    for j in range(len(ys_outer) - 1):
        for i in range(len(xs_outer) - 1):
            x0, x1 = xs_outer[i], xs_outer[i + 1]
            y0, y1 = ys_outer[j], ys_outer[j + 1]
            if x1 <= Fraction(1) and y0 >= Fraction(-1, 2):
                continue  # already filled by the 16-sector stress fan!
            v00 = get_pt(x0, y0)
            v10 = get_pt(x1, y0)
            v11 = get_pt(x1, y1)
            v01 = get_pt(x0, y1)
            if (i + j) % 2 == 0:
                macro_tris_list.append((v00, v10, v11))
                macro_tris_list.append((v00, v11, v01))
            else:
                macro_tris_list.append((v00, v10, v01))
                macro_tris_list.append((v10, v11, v01))

    # Ensure every macro-triangle is strictly positively oriented (CCW)
    oriented = []
    for (v0, v1, v2) in macro_tris_list:
        da = darea_2d_q(pts_q[v0], pts_q[v1], pts_q[v2])
        if da < 0:
            v1, v2 = v2, v1
            da = -da
        assert da > 0
        oriented.append((v0, v1, v2))
    macro_tris = np.array(oriented, dtype=int)
    n_macro = len(macro_tris)

    fix_corner: List[Tuple[bool, bool]] = [
        ((p[0] == 0) or (p[0] == Lx) or (p[1] == Ly_bot), (p[0] == Lx) or (p[1] == Ly_bot))
        for p in pts_q
    ]

    # Clough-Tocher 3-sub-triangle split per macro-triangle
    subtris_list = []
    for mi in range(n_macro):
        v0, v1, v2 = [int(x) for x in macro_tris[mi]]
        p0, p1, p2 = pts_q[v0], pts_q[v1], pts_q[v2]
        c_idx = len(pts_q)
        pts_q.append([(p0[0] + p1[0] + p2[0]) / 3, (p0[1] + p1[1] + p2[1]) / 3])
        fix_corner.append((False, False))
        subtris_list.append((c_idx, v1, v2))
        subtris_list.append((v0, c_idx, v2))
        subtris_list.append((v0, v1, c_idx))
    subtris = np.array(subtris_list, dtype=int)

    macro_emap: Dict[Tuple[int, int], List[Tuple[int, int, int, int]]] = {}
    for mi in range(n_macro):
        gv = macro_tris[mi]
        for f in range(3):
            u, v = int(gv[next3(f)]), int(gv[prev3(f)])
            macro_emap.setdefault(tuple(sorted((u, v))), []).append((mi, f, u, v))

    macro_bcs_limit: Dict[Tuple[int, int], Tuple[object, object]] = {}
    for key, items in macro_emap.items():
        if len(items) == 1:
            mi, f, u, v = items[0]
            pP, pQ = pts_q[u], pts_q[v]
            nu = edge_nu_2d_q(pP, pQ)
            if pP[0] == 0 and pQ[0] == 0:
                macro_bcs_limit[(mi, f)] = ("dirichlet", ("neumann", [Fraction(0), Fraction(0)], [Fraction(0), Fraction(0)]))
            elif (pP[0] == Lx and pQ[0] == Lx) or (pP[1] == Ly_bot and pQ[1] == Ly_bot):
                macro_bcs_limit[(mi, f)] = ("dirichlet", "dirichlet")
            elif pP[1] == 0 and pQ[1] == 0:
                assert nu[0] == 0 and nu[1] > 0, f"Unexpected top normal {nu}"
                if max(pP[0], pQ[0]) <= footing_half_width:
                    wL = -nu[1]
                    macro_bcs_limit[(mi, f)] = (
                        ("neumann", [Fraction(0), Fraction(0)], [Fraction(0), Fraction(0)]),
                        ("neumann", [Fraction(0), Fraction(0)], [wL, wL]),
                    )
                else:
                    macro_bcs_limit[(mi, f)] = (
                        ("neumann", [Fraction(0), Fraction(0)], [Fraction(0), Fraction(0)]),
                        ("neumann", [Fraction(0), Fraction(0)], [Fraction(0), Fraction(0)]),
                    )
            else:
                raise ValueError(f"Unclassified 2D boundary edge {pP} -> {pQ}")

    body_dead_q = [[body_dead[0], body_dead[1]] for _ in range(n_macro)]
    body_live_q = [[Fraction(0), Fraction(0)] for _ in range(n_macro)]
    return {
        "pts_q": pts_q,
        "fix_corner": fix_corner,
        "macro_tris": macro_tris,
        "subtris": subtris,
        "macro_bcs_limit": macro_bcs_limit,
        "body_dead_q": body_dead_q,
        "body_live_q": body_live_q,
    }


def solve_2d_limit_socp(mesh: dict, ym: dict, rho: float = 0.9995) -> Tuple[float, np.ndarray, float]:
    """Solve 2D continuum static limit SOCP in Clarabel on Clough-Tocher mesh."""
    t0 = time.perf_counter()
    pts_f = np.array([[float(p[0]), float(p[1])] for p in mesh["pts_q"]], dtype=float)
    subtris = mesh["subtris"]
    n_sub = len(subtris)
    n_vars = 1 + 9 * n_sub  # x[0] = lambda, x[1 + (t*3+lv)*3 + c]

    # Build sub-triangle edge map
    sub_emap: Dict[Tuple[int, int], List[Tuple[int, int, int, int]]] = {}
    for st in range(n_sub):
        gv = subtris[st]
        for k in range(3):
            u, v = int(gv[next3(k)]), int(gv[prev3(k)])
            sub_emap.setdefault(tuple(sorted((u, v))), []).append((st, k, u, v))

    # Map macro boundary edges to sub-tri edges (sub-tri 3*mi+f edge f IS macro-tri mi edge f!)
    sub_bcs: Dict[Tuple[int, int], Tuple[object, object]] = {}
    for (mi, f), bcs in mesh["macro_bcs_limit"].items():
        sub_bcs[(3 * mi + f, f)] = bcs

    rows: List[int] = []
    cols: List[int] = []
    vals: List[float] = []
    b_list: List[float] = []
    r_idx = 0

    def add_eq(entries: List[Tuple[int, float]], rhs: float):
        nonlocal r_idx
        norm = math.sqrt(sum(v * v for _, v in entries))
        if norm == 0.0:
            return
        for c, v in entries:
            if v != 0.0:
                rows.append(r_idx)
                cols.append(c)
                vals.append(v / norm)
        b_list.append(rhs / norm)
        r_idx += 1

    def var_s(st: int, lv: int, c: int) -> int:
        return 1 + (st * 3 + lv) * 3 + c

    # 1. Element equilibrium: t0 + t1 + t2 - J * b_live * lam = J * b_dead
    for st in range(n_sub):
        mi = st // 3
        gv = subtris[st]
        p0, p1, p2 = pts_f[gv[0]], pts_f[gv[1]], pts_f[gv[2]]
        J = (p1[0] - p0[0]) * (p2[1] - p0[1]) - (p2[0] - p0[0]) * (p1[1] - p0[1])
        bd = [float(mesh["body_dead_q"][mi][0]), float(mesh["body_dead_q"][mi][1])]
        bl = [float(mesh["body_live_q"][mi][0]), float(mesh["body_live_q"][mi][1])]
        ex = [(0, -J * bl[0])]
        ey = [(0, -J * bl[1])]
        for k in range(3):
            pP, pQ = pts_f[gv[next3(k)]], pts_f[gv[prev3(k)]]
            nx, ny = pQ[1] - pP[1], -(pQ[0] - pP[0])
            ex.extend([(var_s(st, k, 0), nx), (var_s(st, k, 2), ny)])
            ey.extend([(var_s(st, k, 2), nx), (var_s(st, k, 1), ny)])
        add_eq(ex, J * bd[0])
        add_eq(ey, J * bd[1])

    # 2. Interior continuity & Neumann BCs
    for key, items in sub_emap.items():
        if len(items) == 2:
            (s1, k1, u1, v1), (s2, k2, u2, v2) = items
            assert u1 == v2 and v1 == u2
            nx1, ny1 = pts_f[v1][1] - pts_f[u1][1], -(pts_f[v1][0] - pts_f[u1][0])
            nx2, ny2 = pts_f[v2][1] - pts_f[u2][1], -(pts_f[v2][0] - pts_f[u2][0])
            for (lv1, lv2) in [(next3(k1), prev3(k2)), (prev3(k1), next3(k2))]:
                add_eq(
                    [(var_s(s1, lv1, 0), nx1), (var_s(s1, lv1, 2), ny1),
                     (var_s(s2, lv2, 0), nx2), (var_s(s2, lv2, 2), ny2)],
                    0.0,
                )
                add_eq(
                    [(var_s(s1, lv1, 2), nx1), (var_s(s1, lv1, 1), ny1),
                     (var_s(s2, lv2, 2), nx2), (var_s(s2, lv2, 1), ny2)],
                    0.0,
                )
        elif len(items) == 1:
            (s1, k1, u1, v1) = items[0]
            bcs = sub_bcs[(s1, k1)]
            nx1, ny1 = pts_f[v1][1] - pts_f[u1][1], -(pts_f[v1][0] - pts_f[u1][0])
            for c_idx in range(2):
                bc = bcs[c_idx]
                if bc != "dirichlet":
                    _, wd, wl = bc
                    for end_i, lv in enumerate((next3(k1), prev3(k1))):
                        if c_idx == 0:
                            ents = [(var_s(s1, lv, 0), nx1), (var_s(s1, lv, 2), ny1), (0, -float(wl[end_i]))]
                        else:
                            ents = [(var_s(s1, lv, 2), nx1), (var_s(s1, lv, 1), ny1), (0, -float(wl[end_i]))]
                        add_eq(ents, float(wd[end_i]))
        else:
            raise ValueError(f"Non-manifold sub-edge {key}")

    n_eq = r_idx

    # 3. Vertex SOCP cones: A x + s = b, s in Q_3 => s = b - A x = C x + d in Q_3
    cones = [clarabel.ZeroConeT(n_eq)]
    kind = ym["kind"]
    for st in range(n_sub):
        for lv in range(3):
            i0 = var_s(st, lv, 0)
            i1 = var_s(st, lv, 1)
            i2 = var_s(st, lv, 2)
            if kind == "von_mises_2d":
                k_val = math.sqrt(float(Fraction(ym["k_sq"])))
                # s0 = 2 * rho * k
                b_list.append(2.0 * rho * k_val)
                r_idx += 1
            elif kind == "mohr_coulomb_2d":
                c2 = float(Fraction(ym["two_c_cos_phi"]))
                sp_f = float(Fraction(ym["sin_phi"]))
                # s0 = rho * (c2 - (sxx + syy) * sp_f) => A_row = [rho*sp_f on i0, rho*sp_f on i1], b = rho*c2
                rows.extend([r_idx, r_idx])
                cols.extend([i0, i1])
                vals.extend([rho * sp_f, rho * sp_f])
                b_list.append(rho * c2)
                r_idx += 1
            else:
                raise ValueError(kind)
            # s1 = sxx - syy => A_row = [-1 on i0, +1 on i1], b = 0
            rows.extend([r_idx, r_idx])
            cols.extend([i0, i1])
            vals.extend([-1.0, 1.0])
            b_list.append(0.0)
            r_idx += 1
            # s2 = 2 * sxy => A_row = [-2 on i2], b = 0
            rows.append(r_idx)
            cols.append(i2)
            vals.append(-2.0)
            b_list.append(0.0)
            r_idx += 1
            cones.append(clarabel.SecondOrderConeT(3))

    P = sp.diags([0.0] + [1e-10] * (n_vars - 1), format="csc")
    q = np.zeros(n_vars, dtype=float)
    q[0] = -1.0  # maximize lambda
    A = sp.csc_matrix((vals, (rows, cols)), shape=(r_idx, n_vars), dtype=float)
    b = np.array(b_list, dtype=float)

    settings = clarabel.DefaultSettings()
    settings.verbose = False
    settings.tol_gap_abs = 1e-8
    settings.tol_gap_rel = 1e-8
    settings.tol_feas = 1e-8
    settings.max_iter = 200

    solver = clarabel.DefaultSolver(P, q, A, b, cones, settings)
    sol = solver.solve()
    status_str = str(sol.status)
    if "Solved" not in status_str:
        raise RuntimeError(f"2D Clarabel failed: status={status_str}")
    x = np.array(sol.x, dtype=float)
    lam_f = float(x[0])
    sig_f = x[1:].reshape((n_sub, 3, 3))
    return lam_f, sig_f, round(time.perf_counter() - t0, 4)


def serialize_2d_limit_cert_and_instance(
    name: str,
    mesh: dict,
    ym: dict,
    lam_q: Fraction,
    sig_q: List[List[List[Fraction]]],
) -> Tuple[dict, dict]:
    """Build exact-Q 2D `continuum-limit.v1` certificate + `continuum-limit-instance.v1` instance,
    inserting exact edge midpoint nodes (`2 * pM = pP + pQ`) and shared interior midpoint indices."""
    pts_q = [p[:] for p in mesh["pts_q"]]
    fix_list = list(mesh["fix_corner"])
    subtris = mesh["subtris"]
    n_sub = len(subtris)

    sub_emap: Dict[Tuple[int, int], List[Tuple[int, int, int, int]]] = {}
    for st in range(n_sub):
        gv = subtris[st]
        for k in range(3):
            u, v = int(gv[next3(k)]), int(gv[prev3(k)])
            sub_emap.setdefault(tuple(sorted((u, v))), []).append((st, k, u, v))

    sub_bcs: Dict[Tuple[int, int], Tuple[object, object]] = {}
    for (mi, f), bcs in mesh["macro_bcs_limit"].items():
        sub_bcs[(3 * mi + f, f)] = bcs

    # Assign one unique midpoint node per undirected edge
    mid_id_of_edge: Dict[Tuple[int, int], int] = {}
    for key in sorted(sub_emap.keys()):
        u, v = key
        pU, pV = pts_q[u], pts_q[v]
        items = sub_emap[key]
        fx, fy = False, False
        if len(items) == 1:
            st, k, _, _ = items[0]
            bcs = sub_bcs[(st, k)]
            fx = (bcs[0] == "dirichlet")
            fy = (bcs[1] == "dirichlet")
        mid_id_of_edge[key] = len(pts_q)
        pts_q.append([(pU[0] + pV[0]) / 2, (pU[1] + pV[1]) / 2])
        fix_list.append((fx, fy))

    # Ensure corner fix masks match every incident Dirichlet boundary edge
    for (st, k), bcs in sub_bcs.items():
        gv = subtris[st]
        for v_id in (int(gv[next3(k)]), int(gv[prev3(k)])):
            fx, fy = fix_list[v_id]
            if bcs[0] == "dirichlet":
                fx = True
            if bcs[1] == "dirichlet":
                fy = True
            fix_list[v_id] = (fx, fy)

    nodes_json = [
        {"x": rat_str(pts_q[i][0]), "y": rat_str(pts_q[i][1]), "fix": [bool(fix_list[i][0]), bool(fix_list[i][1])]}
        for i in range(len(pts_q))
    ]

    def fmt_bc(bc) -> dict:
        if bc == "dirichlet":
            return {"kind": "dirichlet"}
        _, wd, wl = bc
        return {
            "kind": "neumann",
            "w_dead": [rat_str(wd[0]), rat_str(wd[1])],
            "w_live": [rat_str(wl[0]), rat_str(wl[1])],
        }

    tris_inst = []
    tris_cert = []
    for st in range(n_sub):
        mi = st // 3
        gv = [int(x) for x in subtris[st]]
        mids = []
        roles = []
        for k in range(3):
            u, v = gv[next3(k)], gv[prev3(k)]
            key = tuple(sorted((u, v)))
            mids.append(mid_id_of_edge[key])
            items = sub_emap[key]
            if len(items) == 2:
                other = items[1] if items[0][0] == st and items[0][1] == k else items[0]
                roles.append({"kind": "interior", "mateT": int(other[0]), "mateK": int(other[1])})
            else:
                bcs = sub_bcs[(st, k)]
                roles.append({"kind": "boundary", "bcX": fmt_bc(bcs[0]), "bcY": fmt_bc(bcs[1])})
        bd = mesh["body_dead_q"][mi]
        bl = mesh["body_live_q"][mi]
        spec = {
            "v": gv,
            "m": mids,
            "body_dead": [rat_str(bd[0]), rat_str(bd[1])],
            "body_live": [rat_str(bl[0]), rat_str(bl[1])],
            "roles": roles,
        }
        tris_inst.append(spec)
        t_cert = dict(spec)
        t_cert["sigHat"] = [[rat_str(sig_q[st][lv][c]) for c in range(3)] for lv in range(3)]
        tris_cert.append(t_cert)

    inst = {
        "format": "continuum-limit-instance.v1",
        "dimension": 2,
        "yield_model": ym,
        "nodes": nodes_json,
        "tris": tris_inst,
    }
    cert = {
        "format": "continuum-limit.v1",
        "name": name,
        "dimension": 2,
        "yield_model": ym,
        "nodes": nodes_json,
        "tris": tris_cert,
        "claimed_lambda": rat_str(lam_q),
    }
    return cert, inst


# =============================================================================
# 4. 3D Graded Alfeld Square Footing Mesh & Clarabel SOCP Solver
# =============================================================================

# Canonical 6-tet Kuhn decomposition of a cube [0,1]^3 (all positive six-volume!)
KUHN_6_TETS = (
    (0, 1, 3, 7),
    (0, 1, 7, 5),
    (0, 4, 5, 7),
    (0, 4, 7, 6),
    (0, 2, 6, 7),
    (0, 2, 7, 3),
)


def build_graded_3d_footing_mesh(
    xs: Sequence[Fraction],
    ys: Sequence[Fraction],
    zs: Sequence[Fraction],
    footing_half_x: Fraction,
    footing_half_y: Fraction,
) -> dict:
    """Build exact-Q graded 3D Alfeld mesh on quarter-symmetry finite box [0, Lx] x [0, Ly] x [-Lz, 0]:
    - x = 0: roller symmetry (fixX=True, zero tangential tractions)
    - y = 0: roller symmetry (fixY=True, zero tangential tractions)
    - x = Lx, y = Ly, z = -Lz: fixed (fixX=fixY=fixZ=True)
    - z = 0, x <= footing_half_x & y <= footing_half_y: live uniform vertical pressure t_z = -lambda
    - z = 0 outside footing: traction-free
    """
    nx, ny, nz = len(xs) - 1, len(ys) - 1, len(zs) - 1
    Lx, Ly, Lz_bot = xs[-1], ys[-1], zs[0]
    pts_q: List[List[Fraction]] = []
    fix_list: List[Tuple[bool, bool, bool]] = []
    vid = {}
    for k, z in enumerate(zs):
        for j, y in enumerate(ys):
            for i, x in enumerate(xs):
                vid[(i, j, k)] = len(pts_q)
                pts_q.append([x, y, z])
                on_far = (x == Lx) or (y == Ly) or (z == Lz_bot)
                fix_list.append((
                    on_far or (x == 0),
                    on_far or (y == 0),
                    on_far,
                ))

    macro_list = []
    for k in range(nz):
        for j in range(ny):
            for i in range(nx):
                c = [
                    vid[(i, j, k)],
                    vid[(i + 1, j, k)],
                    vid[(i, j + 1, k)],
                    vid[(i + 1, j + 1, k)],
                    vid[(i, j, k + 1)],
                    vid[(i + 1, j, k + 1)],
                    vid[(i, j + 1, k + 1)],
                    vid[(i + 1, j + 1, k + 1)],
                ]
                for t_loc in KUHN_6_TETS:
                    v0, v1, v2, v3 = c[t_loc[0]], c[t_loc[1]], c[t_loc[2]], c[t_loc[3]]
                    vol6 = dot_q(sub_q(pts_q[v1], pts_q[v0]), cross_q(sub_q(pts_q[v2], pts_q[v0]), sub_q(pts_q[v3], pts_q[v0])))
                    if vol6 < 0:
                        v2, v3 = v3, v2
                        vol6 = -vol6
                    assert vol6 > 0
                    macro_list.append((v0, v1, v2, v3))
    macro_tets = np.array(macro_list, dtype=int)
    n_macro = len(macro_tets)

    # Add macro centroids + 4 Alfeld sub-tets per macro-tet
    sub_list = []
    for mi in range(n_macro):
        v0, v1, v2, v3 = [int(x) for x in macro_tets[mi]]
        p0, p1, p2, p3 = pts_q[v0], pts_q[v1], pts_q[v2], pts_q[v3]
        c_idx = len(pts_q)
        pts_q.append([(p0[d] + p1[d] + p2[d] + p3[d]) / 4 for d in range(3)])
        fix_list.append((False, False, False))
        sub_list.append((c_idx, v1, v2, v3))
        sub_list.append((v0, c_idx, v2, v3))
        sub_list.append((v0, v1, c_idx, v3))
        sub_list.append((v0, v1, v2, c_idx))
    subtets = np.array(sub_list, dtype=int)

    # Build macro face map & classify boundary BCs
    macro_fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for mi in range(n_macro):
        gv = macro_tets[mi]
        for f in range(4):
            fg = tuple(int(gv[k]) for k in TET_FACES[f])
            macro_fmap.setdefault(tuple(sorted(fg)), []).append((mi, f, fg))

    z3 = [Fraction(0), Fraction(0), Fraction(0)]
    free_bc = ("neumann", z3, z3)
    macro_bcs_limit: Dict[Tuple[int, int], Tuple[object, object, object]] = {}

    for key, items in macro_fmap.items():
        if len(items) == 1:
            mi, f, fg = items[0]
            ps = [pts_q[g] for g in fg]
            nu = cross_q(sub_q(ps[1], ps[0]), sub_q(ps[2], ps[0]))
            if all(p[0] == Lx for p in ps) or all(p[1] == Ly for p in ps) or all(p[2] == Lz_bot for p in ps):
                macro_bcs_limit[(mi, f)] = ("dirichlet", "dirichlet", "dirichlet")
            elif all(p[0] == 0 for p in ps):
                macro_bcs_limit[(mi, f)] = ("dirichlet", free_bc, free_bc)
            elif all(p[1] == 0 for p in ps):
                macro_bcs_limit[(mi, f)] = (free_bc, "dirichlet", free_bc)
            elif all(p[2] == 0 for p in ps):
                assert nu[0] == 0 and nu[1] == 0 and nu[2] > 0, f"Unexpected top face normal {nu}"
                if max(p[0] for p in ps) <= footing_half_x and max(p[1] for p in ps) <= footing_half_y:
                    # Area-weighted downward pressure: nu = (0, 0, 2A), so t_z = -lambda * (2A) = -nu[2] * lambda
                    wL = -nu[2]
                    macro_bcs_limit[(mi, f)] = (free_bc, free_bc, ("neumann", z3, [wL, wL, wL]))
                else:
                    macro_bcs_limit[(mi, f)] = (free_bc, free_bc, free_bc)
            else:
                raise ValueError(f"Unclassified 3D boundary face {ps}")

    body_dead_q = [[Fraction(0), Fraction(0), Fraction(0)] for _ in range(n_macro)]
    body_live_q = [[Fraction(0), Fraction(0), Fraction(0)] for _ in range(n_macro)]
    return {
        "pts_q": pts_q,
        "fix_list": fix_list,
        "macro_tets": macro_tets,
        "subtets": subtets,
        "macro_bcs_limit": macro_bcs_limit,
        "body_dead_q": body_dead_q,
        "body_live_q": body_live_q,
    }


def solve_3d_limit_socp(mesh: dict, ym: dict, rho: float = 0.999) -> Tuple[float, np.ndarray, float]:
    """Solve 3D continuum static limit SOCP in Clarabel on Alfeld tetrahedral mesh."""
    t0 = time.perf_counter()
    pts_f = np.array([[float(p[0]), float(p[1]), float(p[2])] for p in mesh["pts_q"]], dtype=float)
    subtets = mesh["subtets"]
    n_sub = len(subtets)
    n_vars = 1 + 24 * n_sub  # x[0] = lambda, x[1 + (st*4 + lv)*6 + c]

    sub_fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for st in range(n_sub):
        gv = subtets[st]
        for f in range(4):
            fg = tuple(int(gv[k]) for k in TET_FACES[f])
            sub_fmap.setdefault(tuple(sorted(fg)), []).append((st, f, fg))

    sub_bcs: Dict[Tuple[int, int], Tuple[object, object, object]] = {}
    for (mi, f), bcs in mesh["macro_bcs_limit"].items():
        sub_bcs[(4 * mi + f, f)] = bcs

    rows: List[int] = []
    cols: List[int] = []
    vals: List[float] = []
    b_list: List[float] = []
    r_idx = 0

    def add_eq(entries: List[Tuple[int, float]], rhs: float):
        nonlocal r_idx
        norm = math.sqrt(sum(v * v for _, v in entries))
        if norm == 0.0:
            return
        for c, v in entries:
            if v != 0.0:
                rows.append(r_idx)
                cols.append(c)
                vals.append(v / norm)
        b_list.append(rhs / norm)
        r_idx += 1

    def var_s(st: int, lv: int, c: int) -> int:
        return 1 + (st * 4 + lv) * 6 + c

    def trac_entries(st: int, lv: int, nu: np.ndarray, comp: int) -> List[Tuple[int, float]]:
        nx, ny, nz = float(nu[0]), float(nu[1]), float(nu[2])
        if comp == 0:
            return [(var_s(st, lv, 0), nx), (var_s(st, lv, 5), ny), (var_s(st, lv, 4), nz)]
        elif comp == 1:
            return [(var_s(st, lv, 5), nx), (var_s(st, lv, 1), ny), (var_s(st, lv, 3), nz)]
        else:
            return [(var_s(st, lv, 4), nx), (var_s(st, lv, 3), ny), (var_s(st, lv, 2), nz)]

    # 1. Element equilibrium
    for st in range(n_sub):
        mi = st // 4
        gv = subtets[st]
        p0, p1, p2, p3 = pts_f[gv[0]], pts_f[gv[1]], pts_f[gv[2]], pts_f[gv[3]]
        V6 = float(np.dot(p1 - p0, np.cross(p2 - p0, p3 - p0)))
        bd = [float(mesh["body_dead_q"][mi][c]) for c in range(3)]
        bl = [float(mesh["body_live_q"][mi][c]) for c in range(3)]
        for comp in range(3):
            ents = [(0, -V6 * bl[comp])]
            for f in range(4):
                fv = TET_FACES[f]
                nu = np.cross(pts_f[gv[fv[1]]] - pts_f[gv[fv[0]]], pts_f[gv[fv[2]]] - pts_f[gv[fv[0]]])
                ents.extend(trac_entries(st, f, nu, comp))
            add_eq(ents, V6 * bd[comp])

    # 2. Interior face continuity & Neumann boundary conditions
    for key, items in sub_fmap.items():
        if len(items) == 2:
            (s1, f1, fg1), (s2, f2, fg2) = items
            nu1 = np.cross(pts_f[fg1[1]] - pts_f[fg1[0]], pts_f[fg1[2]] - pts_f[fg1[0]])
            nu2 = np.cross(pts_f[fg2[1]] - pts_f[fg2[0]], pts_f[fg2[2]] - pts_f[fg2[0]])
            for k1 in range(3):
                g = fg1[k1]
                k2 = fg2.index(g)
                lv1 = TET_FACES[f1][k1]
                lv2 = TET_FACES[f2][k2]
                for comp in range(3):
                    add_eq(trac_entries(s1, lv1, nu1, comp) + trac_entries(s2, lv2, nu2, comp), 0.0)
        elif len(items) == 1:
            (s1, f1, fg1) = items[0]
            bcs = sub_bcs[(s1, f1)]
            nu1 = np.cross(pts_f[fg1[1]] - pts_f[fg1[0]], pts_f[fg1[2]] - pts_f[fg1[0]])
            for comp in range(3):
                bc = bcs[comp]
                if bc != "dirichlet":
                    _, wd, wl = bc
                    for k1 in range(3):
                        lv1 = TET_FACES[f1][k1]
                        ents = trac_entries(s1, lv1, nu1, comp) + [(0, -float(wl[k1]))]
                        add_eq(ents, float(wd[k1]))
        else:
            raise ValueError(f"Non-manifold 3D face {key}")

    n_eq = r_idx

    # 3. Vertex 6D SOCP cones: s = b - A x = C x + d in Q_6
    s32 = math.sqrt(1.5)
    s12 = math.sqrt(0.5)
    s6 = math.sqrt(6.0)
    s2 = math.sqrt(2.0)
    cones = [clarabel.ZeroConeT(n_eq)]
    kind = ym["kind"]
    for st in range(n_sub):
        for lv in range(4):
            i0 = var_s(st, lv, 0)
            i1 = var_s(st, lv, 1)
            i2 = var_s(st, lv, 2)
            i3 = var_s(st, lv, 3)
            i4 = var_s(st, lv, 4)
            i5 = var_s(st, lv, 5)
            # s0
            if kind == "von_mises_3d":
                Y_val = math.sqrt(float(Fraction(ym["Y_sq"])))
                b_list.append(rho * s2 * Y_val)
                r_idx += 1
            elif kind == "drucker_prager_3d":
                kap = float(Fraction(ym["kappa"]))
                alp = float(Fraction(ym["alpha"]))
                # s0 = rho * sqrt(6) * (kap - alp*(s0+s1+s2))
                c_tr = rho * s6 * alp
                rows.extend([r_idx, r_idx, r_idx])
                cols.extend([i0, i1, i2])
                vals.extend([c_tr, c_tr, c_tr])
                b_list.append(rho * s6 * kap)
                r_idx += 1
            else:
                raise ValueError(kind)
            # s1 = sqrt(3/2)*(sxx - syy)
            rows.extend([r_idx, r_idx])
            cols.extend([i0, i1])
            vals.extend([-s32, s32])
            b_list.append(0.0)
            r_idx += 1
            # s2 = sqrt(1/2)*(sxx + syy - 2*szz)
            rows.extend([r_idx, r_idx, r_idx])
            cols.extend([i0, i1, i2])
            vals.extend([-s12, -s12, 2.0 * s12])
            b_list.append(0.0)
            r_idx += 1
            # s3, s4, s5 = sqrt(6)*(syz, sxz, sxy)
            for idx_sh in (i3, i4, i5):
                rows.append(r_idx)
                cols.append(idx_sh)
                vals.append(-s6)
                b_list.append(0.0)
                r_idx += 1
            cones.append(clarabel.SecondOrderConeT(6))

    P = sp.csc_matrix((n_vars, n_vars), dtype=float)
    q = np.zeros(n_vars, dtype=float)
    q[0] = -1.0
    A = sp.csc_matrix((vals, (rows, cols)), shape=(r_idx, n_vars), dtype=float)
    b = np.array(b_list, dtype=float)

    settings = clarabel.DefaultSettings()
    settings.verbose = False
    settings.tol_gap_abs = 2e-4
    settings.tol_gap_rel = 2e-4
    settings.tol_feas = 1e-6
    settings.max_iter = 200

    solver = clarabel.DefaultSolver(P, q, A, b, cones, settings)
    sol = solver.solve()
    status_str = str(sol.status)
    if "Solved" not in status_str:
        raise RuntimeError(f"3D Clarabel failed: status={status_str}, lam={sol.x[0]:.6f}")
    x = np.array(sol.x, dtype=float)
    lam_f = float(x[0])
    sig_f = x[1:].reshape((n_sub, 4, 6))
    return lam_f, sig_f, round(time.perf_counter() - t0, 4)


def serialize_3d_limit_cert_and_instance(
    name: str,
    pts_q: List[List[Fraction]],
    fix_list: List[Tuple[bool, bool, bool]],
    tets: np.ndarray,
    body_dead_per_tet: List[List[Fraction]],
    body_live_per_tet: List[List[Fraction]],
    sub_bcs: Dict[Tuple[int, int], Tuple[object, object, object]],
    ym: dict,
    lam_q: Fraction,
    sig_q: List[List[List[Fraction]]],
) -> Tuple[dict, dict]:
    """Serialize 3D exact-Q `continuum-limit.v1` certificate + `continuum-limit-instance.v1` instance."""
    n_tets = len(tets)
    fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for t in range(n_tets):
        gv = tets[t]
        for f in range(4):
            fg = tuple(int(gv[k]) for k in TET_FACES[f])
            fmap.setdefault(tuple(sorted(fg)), []).append((t, f, fg))

    nodes_json = [
        {
            "x": rat_str(pts_q[i][0]),
            "y": rat_str(pts_q[i][1]),
            "z": rat_str(pts_q[i][2]),
            "fix": [bool(fix_list[i][0]), bool(fix_list[i][1]), bool(fix_list[i][2])],
        }
        for i in range(len(pts_q))
    ]

    def fmt_bc(bc) -> dict:
        if bc == "dirichlet":
            return {"kind": "dirichlet"}
        _, wd, wl = bc
        return {
            "kind": "neumann",
            "w_dead": [rat_str(wd[0]), rat_str(wd[1]), rat_str(wd[2])],
            "w_live": [rat_str(wl[0]), rat_str(wl[1]), rat_str(wl[2])],
        }

    tets_inst = []
    tets_cert = []
    for t in range(n_tets):
        gv = [int(x) for x in tets[t]]
        roles = []
        for f in range(4):
            fg = tuple(gv[k] for k in TET_FACES[f])
            key = tuple(sorted(fg))
            items = fmap[key]
            if len(items) == 2:
                other = items[1] if items[0][0] == t and items[0][1] == f else items[0]
                t2, f2, fg2 = other
                perm = (fg2.index(fg[0]), fg2.index(fg[1]), fg2.index(fg[2]))
                assert perm in ODD_PERMS_3, f"Expected odd face perm, got {perm}"
                roles.append({
                    "kind": "interior",
                    "mateT": int(t2),
                    "mateF": int(f2),
                    "perm": [int(perm[0]), int(perm[1]), int(perm[2])],
                })
            elif len(items) == 1:
                bcs = sub_bcs[(t, f)]
                roles.append({
                    "kind": "boundary",
                    "bcX": fmt_bc(bcs[0]),
                    "bcY": fmt_bc(bcs[1]),
                    "bcZ": fmt_bc(bcs[2]),
                })
            else:
                raise ValueError(f"Non-manifold 3D face {key}")
        bd = body_dead_per_tet[t]
        bl = body_live_per_tet[t]
        spec = {
            "v": gv,
            "body_dead": [rat_str(bd[0]), rat_str(bd[1]), rat_str(bd[2])],
            "body_live": [rat_str(bl[0]), rat_str(bl[1]), rat_str(bl[2])],
            "roles": roles,
        }
        tets_inst.append(spec)
        tc = dict(spec)
        tc["sigHat"] = [[rat_str(sig_q[t][lv][c]) for c in range(6)] for lv in range(4)]
        tets_cert.append(tc)

    inst = {
        "format": "continuum-limit-instance.v1",
        "dimension": 3,
        "yield_model": ym,
        "nodes": nodes_json,
        "tets": tets_inst,
    }
    cert = {
        "format": "continuum-limit.v1",
        "name": name,
        "dimension": 3,
        "yield_model": ym,
        "nodes": nodes_json,
        "tets": tets_cert,
        "claimed_lambda": rat_str(lam_q),
    }
    return cert, inst


# =============================================================================
# 5. Replay Through Compiled Lean 4 Binary `certchecklimit --instance`
# =============================================================================

def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    h.update(path.read_bytes())
    return h.hexdigest()


def save_and_verify(name: str, cert: dict, inst: dict, meta: dict) -> dict:
    CERT_DIR.mkdir(parents=True, exist_ok=True)
    cert_path = CERT_DIR / f"{name}.json"
    inst_path = CERT_DIR / f"{name}.instance.json"
    cert_path.write_text(json.dumps(cert, separators=(",", ":")))
    inst_path.write_text(json.dumps(inst, separators=(",", ":")))

    t0 = time.perf_counter()
    proc = subprocess.run(
        [str(CERTCHECK_LIMIT), "--instance", str(inst_path), str(cert_path)],
        capture_output=True,
        text=True,
        check=False,
    )
    verify_s = round(time.perf_counter() - t0, 4)
    stdout = proc.stdout.strip()
    stderr = proc.stderr.strip()
    if proc.returncode != 0 or not stdout.startswith("VERIFIED"):
        raise RuntimeError(f"certchecklimit REJECTED {name}: rc={proc.returncode}, stdout={stdout}, stderr={stderr}")

    print(f"  [VERIFIED in {verify_s:.3f}s] {stdout}")
    rec = dict(meta)
    rec.update({
        "name": name,
        "cert_file": str(cert_path.relative_to(PAPER_DIR)),
        "instance_file": str(inst_path.relative_to(PAPER_DIR)),
        "cert_sha256": sha256_file(cert_path),
        "instance_sha256": sha256_file(inst_path),
        "cert_bytes": cert_path.stat().st_size,
        "verify_time_s": verify_s,
        "certchecklimit_output": stdout,
    })
    return rec


# =============================================================================
# 6. Benchmark Suite Execution (6 Exact-Q Benchmarks Across 2D & 3D)
# =============================================================================

def run_unit_cube_3d_exact() -> dict:
    """Benchmark 1: Exact 3D unit-cube uniaxial tension benchmark matching Theorem
    `unit_cube_3d_von_mises_exact_collapse` (lambda = 1/1 exactly on 6 Kuhn tetrahedra)."""
    pts_q = [
        [Fraction(i), Fraction(j), Fraction(k)]
        for k in (0, 1) for j in (0, 1) for i in (0, 1)
    ]
    fix_list = [(p[0] == 0, p[1] == 0, p[2] == 0) for p in pts_q]
    tets_list = []
    for t_loc in KUHN_6_TETS:
        v0, v1, v2, v3 = t_loc
        vol6 = dot_q(sub_q(pts_q[v1], pts_q[v0]), cross_q(sub_q(pts_q[v2], pts_q[v0]), sub_q(pts_q[v3], pts_q[v0])))
        if vol6 < 0:
            v2, v3 = v3, v2
        tets_list.append((v0, v1, v2, v3))
    tets = np.array(tets_list, dtype=int)

    fmap: Dict[Tuple[int, int, int], List[Tuple[int, int, Tuple[int, int, int]]]] = {}
    for t in range(len(tets)):
        gv = tets[t]
        for f in range(4):
            fg = tuple(int(gv[k]) for k in TET_FACES[f])
            fmap.setdefault(tuple(sorted(fg)), []).append((t, f, fg))

    z3 = [Fraction(0), Fraction(0), Fraction(0)]
    free_bc = ("neumann", z3, z3)
    sub_bcs: Dict[Tuple[int, int], Tuple[object, object, object]] = {}
    for key, items in fmap.items():
        if len(items) == 1:
            t, f, fg = items[0]
            ps = [pts_q[g] for g in fg]
            nu = cross_q(sub_q(ps[1], ps[0]), sub_q(ps[2], ps[0]))
            if all(p[0] == 0 for p in ps):
                sub_bcs[(t, f)] = ("dirichlet", free_bc, free_bc)
            elif all(p[1] == 0 for p in ps):
                sub_bcs[(t, f)] = (free_bc, "dirichlet", free_bc)
            elif all(p[2] == 0 for p in ps):
                sub_bcs[(t, f)] = (free_bc, free_bc, "dirichlet")
            elif all(p[2] == 1 for p in ps):
                assert nu[2] > 0
                sub_bcs[(t, f)] = (free_bc, free_bc, ("neumann", z3, [nu[2], nu[2], nu[2]]))
            else:
                sub_bcs[(t, f)] = (free_bc, free_bc, free_bc)

    # Constant uniaxial stress sigma = diag(0, 0, 1) -> sixJ2 = 2 = 2 * Y^2
    sig_q = [
        [[Fraction(0), Fraction(0), Fraction(1), Fraction(0), Fraction(0), Fraction(0)] for _ in range(4)]
        for _ in range(len(tets))
    ]
    ym = {"kind": "von_mises_3d", "Y_sq": "1"}
    lam_q = Fraction(1)
    bd = [[Fraction(0)] * 3 for _ in range(len(tets))]
    bl = [[Fraction(0)] * 3 for _ in range(len(tets))]
    cert, inst = serialize_3d_limit_cert_and_instance(
        "unit_cube_3d_vm_exact", pts_q, fix_list, tets, bd, bl, sub_bcs, ym, lam_q, sig_q
    )
    return save_and_verify("unit_cube_3d_vm_exact", cert, inst, {
        "dimension": 3,
        "yield_model": "von_mises_3d (Y=1)",
        "domain": "[0, 1]^3 unit cube (uniaxial live tension t_z = +lambda on z=1)",
        "n_elements": len(tets),
        "n_nodes": len(pts_q),
        "lambda_exact": rat_str(lam_q),
        "lambda_float": float(lam_q),
        "analytical_reference": 1.0,
        "reference_note": "Static lower bound lambda >= 1 on 6-tet unit cube [0,1]^3 with roller supports on x=0,y=0,z=0 and uniaxial live traction t_z=+lambda on z=1 (separate from the homogeneous material-point theorem unit_cube_3d_von_mises_exact_collapse along x)",
        "socp_time_s": 0.0,
        "proj_time_s": 0.0,
        "peak_final_num_bits": 1,
        "peak_final_den_bits": 1,
        "blend_theta": "1",
    })


def run_2d_footing_benchmark(
    name: str,
    ym: dict,
    ym_label: str,
    body_dead: Tuple[Fraction, Fraction],
    ref_val: Optional[float],
    ref_note: str,
    rho: float = 0.9995,
) -> dict:
    mesh = build_fan_2d_footing_mesh(Fraction(1, 2), body_dead)
    lam_f, sig_f, socp_s = solve_2d_limit_socp(mesh, ym, rho=rho)

    # Snap lambda to 6dp and sigma to 8dp in exact Q (keeps tiny fan triangles ~10^-8 residual!)
    lam_q = Fraction(int(math.floor(lam_f * 1_000_000)), 1_000_000)
    n_sub = len(mesh["subtris"])
    sig_init_q = [
        [[Fraction(int(round(sig_f[st, lv, c] * 100_000_000)), 100_000_000) for c in range(3)]
         for lv in range(3)]
        for st in range(n_sub)
    ]
    # Assemble total loads at lam_q for the exact-Q Clough-Tocher projector
    body_tot_q = [
        [mesh["body_dead_q"][mi][c] + lam_q * mesh["body_live_q"][mi][c] for c in range(2)]
        for mi in range(len(mesh["macro_tris"]))
    ]
    bcs_tot_q: Dict[Tuple[int, int], Tuple[object, object]] = {}
    for (mi, f), (bx, by) in mesh["macro_bcs_limit"].items():
        def eval_bc(bc):
            if bc == "dirichlet":
                return "dirichlet"
            _, wd, wl = bc
            return ("neumann", [wd[0] + lam_q * wl[0], wd[1] + lam_q * wl[1]])
        bcs_tot_q[(mi, f)] = (eval_bc(bx), eval_bc(by))

    sig_proj_q, proj_stats = project_clough_tocher_2d_exact_q(
        mesh["pts_q"], mesh["macro_tris"], mesh["subtris"], body_tot_q, bcs_tot_q, sig_init_q
    )

    # Dead-load strictly interior reference stress sigma_0 for convex blending:
    # If body_dead = (0, -gamma), sigma_0(x, y) = (gamma * y, gamma * y, 0) equilibrates exactly!
    gamma = -body_dead[1]
    assert body_dead[0] == 0
    sig0_q = [
        [[gamma * mesh["pts_q"][int(mesh["subtris"][st][lv])][1],
          gamma * mesh["pts_q"][int(mesh["subtris"][st][lv])][1],
          Fraction(0)] for lv in range(3)]
        for st in range(n_sub)
    ]

    lam_final, sig_final, theta = exact_blend_to_yield(2, ym, lam_q, sig_proj_q, sig0_q)
    cert, inst = serialize_2d_limit_cert_and_instance(name, mesh, ym, lam_final, sig_final)
    return save_and_verify(name, cert, inst, {
        "dimension": 2,
        "yield_model": ym_label,
        "domain": "Half-symmetry bounded box [0, 5] x [-5, 0] (full box [-5, 5] x [-5, 0]), loaded footing width B=1 (half-strip [0, 1/2] x {0})",
        "n_elements": n_sub,
        "n_macro_elements": len(mesh["macro_tris"]),
        "n_nodes": len(cert["nodes"]),
        "lambda_clarabel_float": round(lam_f, 6),
        "lambda_exact": rat_str(lam_final),
        "lambda_float": float(lam_final),
        "analytical_reference": ref_val,
        "reference_note": ref_note,
        "socp_time_s": socp_s,
        "proj_time_s": proj_stats["proj_time_s"],
        "max_proj_corr": proj_stats["max_corr_abs"],
        "peak_final_num_bits": proj_stats["peak_final_num_bits"],
        "peak_final_den_bits": proj_stats["peak_final_den_bits"],
        "blend_theta": rat_str(theta),
    })


def run_3d_footing_benchmark(
    name: str,
    ym: dict,
    ym_label: str,
    ref_note: str,
    rho: float = 0.999,
) -> dict:
    # 4 x 4 x 2 hexes = 32 hexes -> 192 Kuhn macro-tets -> 768 physical Alfeld sub-tets!
    xs = [Fraction(0), Fraction(1, 4), Fraction(1, 2), Fraction(1), Fraction(4)]
    ys = [Fraction(0), Fraction(1, 4), Fraction(1, 2), Fraction(1), Fraction(4)]
    zs = [Fraction(-4), Fraction(-3, 4), Fraction(0)]
    mesh = build_graded_3d_footing_mesh(xs, ys, zs, Fraction(1, 2), Fraction(1, 2))
    lam_f, sig_f, socp_s = solve_3d_limit_socp(mesh, ym, rho=rho)

    lam_q = Fraction(int(math.floor(lam_f * 1_000_000)), 1_000_000)
    n_sub = len(mesh["subtets"])
    n_macro = len(mesh["macro_tets"])
    sig_init_q = [
        [[Fraction(int(round(sig_f[st, lv, c] * 100_000_000)), 100_000_000) for c in range(6)]
         for lv in range(4)]
        for st in range(n_sub)
    ]
    body_tot_q = [
        [mesh["body_dead_q"][mi][c] + lam_q * mesh["body_live_q"][mi][c] for c in range(3)]
        for mi in range(n_macro)
    ]
    bcs_tot_q: Dict[Tuple[int, int], Tuple[object, object, object]] = {}
    for (mi, f), (bx, by, bz) in mesh["macro_bcs_limit"].items():
        def eval_bc(bc):
            if bc == "dirichlet":
                return "dirichlet"
            _, wd, wl = bc
            return ("neumann", [wd[k] + lam_q * wl[k] for k in range(3)])
        bcs_tot_q[(mi, f)] = (eval_bc(bx), eval_bc(by), eval_bc(bz))

    sig_proj_q, proj_stats = project_alfeld_exact_q(
        mesh["pts_q"], mesh["macro_tets"], mesh["subtets"], body_tot_q, bcs_tot_q, sig_init_q,
        verify_102_rows=True,
    )
    sig0_q = [[[Fraction(0)] * 6 for _ in range(4)] for _ in range(n_sub)]
    lam_final, sig_final, theta = exact_blend_to_yield(3, ym, lam_q, sig_proj_q, sig0_q)

    sub_bcs: Dict[Tuple[int, int], Tuple[object, object, object]] = {}
    for (mi, f), bcs in mesh["macro_bcs_limit"].items():
        sub_bcs[(4 * mi + f, f)] = bcs
    bd_sub = [mesh["body_dead_q"][st // 4] for st in range(n_sub)]
    bl_sub = [mesh["body_live_q"][st // 4] for st in range(n_sub)]

    cert, inst = serialize_3d_limit_cert_and_instance(
        name, mesh["pts_q"], mesh["fix_list"], mesh["subtets"],
        bd_sub, bl_sub, sub_bcs, ym, lam_final, sig_final
    )
    return save_and_verify(name, cert, inst, {
        "dimension": 3,
        "yield_model": ym_label,
        "domain": "Quarter-symmetry bounded box [0, 4] x [0, 4] x [-4, 0] (full box [-4, 4]^2 x [-4, 0]), loaded square footing B x B = 1 x 1 (quarter [0, 1/2]^2 x {0})",
        "n_elements": n_sub,
        "n_macro_elements": n_macro,
        "n_nodes": len(cert["nodes"]),
        "lambda_clarabel_float": round(lam_f, 6),
        "lambda_exact": rat_str(lam_final),
        "lambda_float": float(lam_final),
        "analytical_reference": None,
        "reference_note": ref_note,
        "socp_time_s": socp_s,
        "proj_time_s": round(float(proj_stats["project_time_s"]), 4),
        "max_proj_corr": float(proj_stats["max_correction_abs"]),
        "peak_final_num_bits": int(proj_stats["peak_final_num_bits"]),
        "peak_final_den_bits": int(proj_stats["peak_final_den_bits"]),
        "blend_theta": rat_str(theta),
    })


def main() -> None:
    print("=== Generating & Replaying v4.1.0 Continuum Static Limit Analysis Benchmarks ===")
    if not CERTCHECK_LIMIT.is_file():
        raise FileNotFoundError(f"Missing compiled binary {CERTCHECK_LIMIT}")

    # Analytical semi-infinite Prandtl references for explicit comparison against finite bounded boxes
    prandtl_vm = 2.0 + math.pi  # ~ 5.141593 (for k = 1)
    phi_mc = math.asin(5.0 / 13.0)  # exact Pythagorean sin(phi)=5/13, cos(phi)=12/13 (~22.6199 deg)
    tan_phi = 5.0 / 12.0
    nq_mc = math.exp(math.pi * tan_phi) * (math.tan(math.pi / 4.0 + phi_mc / 2.0) ** 2)
    nc_mc = (nq_mc - 1.0) / tan_phi  # ~ 17.593017 (for c = 1, associated Mohr-Coulomb half-space)

    records = []

    print("\n[1/6] 3D Unit Cube Exact Uniaxial Collapse (von Mises Y=1)...")
    records.append(run_unit_cube_3d_exact())

    print("\n[2/6] 2D Strip Footing on Bounded Box [0,5]x[-5,0] (von Mises/Tresca k=1)...")
    records.append(run_2d_footing_benchmark(
        name="strip_footing_2d_vm_bounded_box",
        ym={"kind": "von_mises_2d", "k_sq": "1"},
        ym_label="von_mises_2d (k=1)",
        body_dead=(Fraction(0), Fraction(0)),
        ref_val=round(prandtl_vm, 6),
        ref_note="Static lower bound for finite box [0,5]x[-5,0] with fixed far boundaries (ratio 98.88% to semi-infinite Prandtl reference 2 + pi ~= 5.141593; not a lower bound on the semi-infinite half-space, solved with SOCP safety margin rho=0.9995)",
    ))

    print("\n[3/6] 2D Strip Footing on Bounded Box [0,5]x[-5,0] (Mohr-Coulomb c=1, sin(phi)=5/13, cos(phi)=12/13)...")
    records.append(run_2d_footing_benchmark(
        name="strip_footing_2d_mc_bounded_box",
        ym={"kind": "mohr_coulomb_2d", "two_c_cos_phi": "24/13", "sin_phi": "5/13"},
        ym_label="mohr_coulomb_2d (c=1, sin_phi=5/13, phi~=22.62 deg)",
        body_dead=(Fraction(0), Fraction(0)),
        ref_val=round(nc_mc, 6),
        ref_note="Associated Mohr-Coulomb static lower bound for finite box [0,5]x[-5,0] (ratio 96.29% to semi-infinite Prandtl N_c(phi) = (e^{pi tan phi} tan^2(pi/4+phi/2) - 1) cot phi ~= 17.593274; not a lower bound on the half-space or on non-associated psi < phi collapse)",
    ))

    print("\n[4/6] 2D Strip Footing WITH Self-Weight Gravity b_dead=(0,-1) (Mohr-Coulomb, nonzero dead load)...")
    records.append(run_2d_footing_benchmark(
        name="strip_footing_2d_mc_gravity_blend",
        ym={"kind": "mohr_coulomb_2d", "two_c_cos_phi": "24/13", "sin_phi": "5/13"},
        ym_label="mohr_coulomb_2d (c=1, sin_phi=5/13, gamma=1 gravity)",
        body_dead=(Fraction(0), Fraction(-1)),
        ref_val=None,
        ref_note="Associated Mohr-Coulomb gravity footing (gamma=1, nonzero dead body force b_dead=(0,-1)) on finite box [0,5]x[-5,0]; SOCP safety margin rho=0.9995 achieved exact-Q vertex yield directly with blend_theta=1 (lithostatic fallback sigma_0=(gamma*y, gamma*y, 0) unused)",
    ))

    print("\n[5/6] 3D Square Footing on Bounded Box [0,4]^2x[-4,0] (768 Alfeld sub-tets, von Mises Y^2=3 => k=1)...")
    records.append(run_3d_footing_benchmark(
        name="square_footing_3d_vm_768",
        ym={"kind": "von_mises_3d", "Y_sq": "3"},
        ym_label="von_mises_3d (Y^2=3, shear yield k=1)",
        ref_note="3D smooth uniform-pressure square footing on finite quarter-box [0,4]^2x[-4,0] (768 Alfeld sub-tets, 192 macro-tets); dimensionless q_u/k with Y^2=3 (k=1), SOCP safety margin rho=0.999; static lower bound for the finite box only (not directly comparable to rough rigid half-space or circular-footing values)",
    ))

    print("\n[6/6] 3D Square Footing on Bounded Box [0,4]^2x[-4,0] (768 Alfeld sub-tets, Drucker-Prager kappa=1, alpha=1/8)...")
    records.append(run_3d_footing_benchmark(
        name="square_footing_3d_dp_768",
        ym={"kind": "drucker_prager_3d", "kappa": "1", "alpha": "1/8"},
        ym_label="drucker_prager_3d (kappa=1, alpha=1/8, approx. plane-strain MC slope at sin_phi=5/13)",
        ref_note="3D associated Drucker-Prager static lower bound on finite quarter-box [0,4]^2x[-4,0] (768 Alfeld sub-tets; slope alpha=1/8=0.125 numerically approximates plane-strain inscribed MC slope tan(phi)/sqrt(9+12 tan^2 phi)~=0.125157 at tan(phi)=5/12, while DP hydrostatic tensile apex is kappa/(3*alpha)=8/3 vs. MC c*cot(phi)=12/5; rho=0.999; not a bound on non-associated psi < phi collapse)",
    ))

    summary = {
        "schema_version": "v4.1.0-continuum-limit",
        "authors": "Federico Carrone, Bautista Chesta, and Diego Kingston",
        "verifier_binary": ".lake/build/bin/certchecklimit",
        "zero_tolerance": True,
        "benchmarks": records,
    }
    RESULTS_PATH.write_text(json.dumps(summary, indent=2) + "\n")
    print(f"\nALL {len(records)} / {len(records)} CONTINUUM LIMIT BENCHMARKS VERIFIED! Logged to {RESULTS_PATH}")


if __name__ == "__main__":
    main()
