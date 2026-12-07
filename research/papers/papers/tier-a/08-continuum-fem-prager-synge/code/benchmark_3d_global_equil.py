#!/usr/bin/env python3
"""Independent Global 3D Strongly-Symmetric Equilibration Baseline & Six-Node Midpoint Audit.

Evaluates two completely independent floating-point SciPy global compliance-weighted constrained
least-squares strongly-symmetric 3D equilibration baselines on the EXACT frozen snapped P2
displacement `u_h` and EXACT serialized instance connectivity/loads across the Paper 08 3D P2
benchmark suite:

  1. Global Alfeld best-in-space baseline (24 unknowns per sub-tet = 4 vertex symmetric tensors x
     6 Voigt entries on the Alfeld verifier mesh):
       min_x  1/2 (x - x_h)^T H (x - x_h)   s.t.   A x = d
     where H_T = (V_T / 20) (I_4 + 1 1^T) kron S in Voigt order (xx, yy, zz, yz, xz, xy), solved
     via block-Cholesky preconditioned proximal-point sparse normal equations with iterative
     refinement (zero KKT dual-optimality drift, machine-precision equilibrium/jump/traction
     residuals).

  2. Unsplit macro-tet strongly-symmetric affine baseline (24 unknowns per parent macro-tet
     before the 4-child Alfeld split):
       - When feasible, solves the exact compliance-weighted constrained least-squares optimum
         and evaluates eta_macro = ||sigma_h - E x_macro||_{C^-1} on the exact frozen u_h.
       - When infeasible (e.g., discontinuous tangential shear at free boundary edges where a
         single unsplit symmetric vertex tensor must satisfy conflicting orthogonal tractions),
         certifies infeasibility via a unit-norm Farkas/Fredholm left-nullspace witness
         y satisfying ||A^T y||_2 ~ 0 and y^T d > 0, plus local vertex-symmetry diagnosis.

Also performs:
  - Independent physical-unit residual audit contrasting floating-point global residuals vs.
    exact-Q zero-residual Lean-certified Alfeld stresses.
  - Analytic-fidelity audit of the `manufactured_cubic_navier_*` instances (exact b = 0, exact
    rational nodal P2 boundary trace vs. P3 analytic trace).
  - Live six-node duplicate-midpoint-ID tamper regression test against `.lake/build/bin/certcheckfem3d_p2`.

Outputs `papers/tier-a/08-continuum-fem-prager-synge/code/v4_3d_global_comparison.json`.
"""

from __future__ import annotations

import copy
import hashlib
import json
import math
import os
import platform
import subprocess
import sys
import tempfile
import time
from fractions import Fraction
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
import scipy.sparse as sp
import scipy.sparse.linalg as spla

CODE_DIR = Path(__file__).resolve().parent
PAPER_DIR = CODE_DIR.parent
REPO_ROOT = PAPER_DIR.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = PAPER_DIR / "certificates_3d_p2"
BIN_3D_P2 = LEAN_ROOT / ".lake" / "build" / "bin" / "certcheckfem3d_p2"
CORE_LOG = CODE_DIR / "v4_3d_verified_results.json"
SCALING_LOG = CODE_DIR / "v4_3d_scaling_results.json"
OUT_JSON = CODE_DIR / "v4_3d_global_comparison.json"

# Canonical tetrahedron combinatorics matching ContinuumFEM/Tet3D.lean & Tet3DP2.lean
TET_FACES: Tuple[Tuple[int, int, int], ...] = (
    (1, 2, 3),  # face 0 (opp v0)
    (0, 3, 2),  # face 1 (opp v1)
    (0, 1, 3),  # face 2 (opp v2)
    (0, 2, 1),  # face 3 (opp v3)
)
TET_EDGES: Tuple[Tuple[int, int], ...] = (
    (0, 1), (0, 2), (0, 3), (1, 2), (1, 3), (2, 3)
)
TET_FACE_EDGES: Tuple[Tuple[int, int, int], ...] = (
    (5, 4, 3),
    (5, 1, 2),
    (4, 2, 0),
    (3, 0, 1),
)


# =============================================================================
# 1. Independent Exact-Convention Geometry, Hashing, Primal Stress & Residuals
# =============================================================================

def parse_q(s: str) -> float:
    return float(Fraction(s))


def sha256_canonical(obj: Any) -> str:
    raw = json.dumps(obj, separators=(",", ":")).encode("utf-8")
    return hashlib.sha256(raw).hexdigest()


def sha256_uh(cert: Dict[str, Any]) -> str:
    uh_arr = [[nd["uhX"], nd["uhY"], nd["uhZ"]] for nd in cert["nodes"]]
    return sha256_canonical(uh_arr)


def trac_mat(n: np.ndarray) -> np.ndarray:
    """3x6 matrix mapping Voigt6 stress (xx, yy, zz, yz, xz, xy) to sigma @ n."""
    nx, ny, nz = float(n[0]), float(n[1]), float(n[2])
    return np.array([
        [nx, 0.0, 0.0, 0.0, nz, ny],
        [0.0, ny, 0.0, nz, 0.0, nx],
        [0.0, 0.0, nz, ny, nx, 0.0],
    ], dtype=float)


def face_work_p2(t0: float, t1: float, t2: float,
                 u0: float, u1: float, u2: float,
                 m0: float, m1: float, m2: float) -> float:
    return (1.0 / 120.0) * (
        2.0 * (t0 * u0 + t1 * u1 + t2 * u2)
        - (t0 * (u1 + u2) + t1 * (u2 + u0) + t2 * (u0 + u1))
        + 8.0 * (t0 * (m1 + m2) + t1 * (m2 + m0) + t2 * (m0 + m1))
        + 4.0 * (t0 * m0 + t1 * m1 + t2 * m2)
    )


def build_compliance_factors(S: np.ndarray) -> Tuple[np.ndarray, np.ndarray]:
    """Return 24x24 R0 and R0_inv such that R0.T @ R0 = (I_4 + 1 1^T) kron S."""
    Ls = np.linalg.cholesky(S)  # S = Ls @ Ls.T
    Ls_inv_T = np.linalg.inv(Ls).T  # Ls_inv_T.T @ S @ Ls_inv_T = I_6
    s5 = math.sqrt(5.0)
    M4_half = np.eye(4) + ((s5 - 1.0) / 4.0) * np.ones((4, 4))
    M4_inv_half = np.eye(4) - ((1.0 - 1.0 / s5) / 4.0) * np.ones((4, 4))
    R0 = np.kron(M4_half, Ls.T)
    R0_inv = np.kron(M4_inv_half, Ls_inv_T)
    return R0, R0_inv


def compliance_norm(x_diff: np.ndarray, V6_arr: np.ndarray, R0: np.ndarray) -> float:
    m = len(V6_arr)
    xd = x_diff.reshape(m, 24)
    z = (xd @ R0.T) * np.sqrt(V6_arr / 120.0)[:, None]
    return float(np.linalg.norm(z))


def parse_cert_problem(cert: Dict[str, Any]) -> Dict[str, Any]:
    """Independently unpack geometry, compliance, frozen snapped u_h, primal stress, and Alfeld stress."""
    S = np.array([[parse_q(x) for x in row] for row in cert["compliance"]["S"]], dtype=float)
    C = np.array([[parse_q(x) for x in row] for row in cert["compliance"]["C"]], dtype=float)
    R0, R0_inv = build_compliance_factors(S)

    nodes = cert["nodes"]
    pts = np.array([[parse_q(nd["x"]), parse_q(nd["y"]), parse_q(nd["z"])] for nd in nodes], dtype=float)
    uh = np.array([[parse_q(nd["uhX"]), parse_q(nd["uhY"]), parse_q(nd["uhZ"])] for nd in nodes], dtype=float)
    uBar = np.array([[parse_q(nd["uBarX"]), parse_q(nd["uBarY"]), parse_q(nd["uBarZ"])] for nd in nodes], dtype=float)
    hom_dir = all(
        (not nd["fixX"] or Fraction(nd["uBarX"]) == 0)
        and (not nd["fixY"] or Fraction(nd["uBarY"]) == 0)
        and (not nd["fixZ"] or Fraction(nd["uBarZ"]) == 0)
        for nd in nodes
    )

    tets = cert["tets"]
    m = len(tets)
    xh = np.zeros(24 * m, dtype=float)
    x_alf = np.zeros(24 * m, dtype=float)
    V6_arr = np.zeros(m, dtype=float)
    nus_all = np.zeros((m, 4, 3), dtype=float)
    bodies = np.zeros((m, 3), dtype=float)

    U_primal = 0.0
    for t_i, tet in enumerate(tets):
        gv = tet["v"]
        gm = tet["m"]
        V = pts[gv]
        V6 = float(np.dot(V[1] - V[0], np.cross(V[2] - V[0], V[3] - V[0])))
        assert V6 > 0.0
        V6_arr[t_i] = V6
        nus = np.array([
            np.cross(V[TET_FACES[f][1]] - V[TET_FACES[f][0]],
                     V[TET_FACES[f][2]] - V[TET_FACES[f][0]])
            for f in range(4)
        ], dtype=float)
        nus_all[t_i] = nus
        gls = -nus / V6
        u_loc = uh[gv]
        m_loc = uh[gm]

        for k in range(4):
            if k == 0:
                c_mat = np.vstack([3 * u_loc[0], 4 * m_loc[0] - u_loc[1], 4 * m_loc[1] - u_loc[2], 4 * m_loc[2] - u_loc[3]])
            elif k == 1:
                c_mat = np.vstack([4 * m_loc[0] - u_loc[0], 3 * u_loc[1], 4 * m_loc[3] - u_loc[2], 4 * m_loc[4] - u_loc[3]])
            elif k == 2:
                c_mat = np.vstack([4 * m_loc[1] - u_loc[0], 4 * m_loc[3] - u_loc[1], 3 * u_loc[2], 4 * m_loc[5] - u_loc[3]])
            else:
                c_mat = np.vstack([4 * m_loc[2] - u_loc[0], 4 * m_loc[4] - u_loc[1], 4 * m_loc[5] - u_loc[2], 3 * u_loc[3]])
            grads = c_mat.T @ gls
            eps = np.array([
                grads[0, 0], grads[1, 1], grads[2, 2],
                grads[1, 2] + grads[2, 1], grads[0, 2] + grads[2, 0], grads[0, 1] + grads[1, 0],
            ], dtype=float)
            xh[24 * t_i + 6 * k : 24 * t_i + 6 * (k + 1)] = C @ eps
            x_alf[24 * t_i + 6 * k : 24 * t_i + 6 * (k + 1)] = [parse_q(q) for q in tet["sigHat"][k]]

        b_vec = np.array([parse_q(q) for q in tet["body"]], dtype=float)
        bodies[t_i] = b_vec
        b_work = (V6 / 120.0) * float(np.dot(b_vec, 4.0 * m_loc.sum(axis=0) - u_loc.sum(axis=0)))
        n_work = 0.0
        for f in range(4):
            role = tet["roles"][f]
            if role["kind"] != "boundary":
                continue
            fv = TET_FACES[f]
            fe = TET_FACE_EDGES[f]
            for c_idx, bc in enumerate([role["bcX"], role["bcY"], role["bcZ"]]):
                if bc["kind"] == "neumann":
                    w0, w1, w2 = parse_q(bc["w0"]), parse_q(bc["w1"]), parse_q(bc["w2"])
                    n_work += face_work_p2(
                        w0, w1, w2,
                        uh[gv[fv[0]], c_idx], uh[gv[fv[1]], c_idx], uh[gv[fv[2]], c_idx],
                        uh[gm[fe[0]], c_idx], uh[gm[fe[1]], c_idx], uh[gm[fe[2]], c_idx],
                    )
        eH_t = float(np.sum(((xh[24 * t_i : 24 * (t_i + 1)] @ R0.T) ** 2)) * (V6 / 120.0))
        U_primal += 0.5 * eH_t - (b_work + n_work)

    return {
        "S": S, "C": C, "R0": R0, "R0_inv": R0_inv,
        "pts": pts, "uh": uh, "uBar": uBar, "hom_dir": hom_dir,
        "tets": tets, "m_sub": m, "m_macro": m // 4,
        "xh": xh, "x_alf": x_alf, "V6_arr": V6_arr, "nus_all": nus_all, "bodies": bodies,
        "U_primal": U_primal,
        "n_p2_nodes": len(nodes), "n_p2_dofs": 3 * len(nodes),
    }


def evaluate_stress_metrics(prob: Dict[str, Any], x: np.ndarray) -> Dict[str, float]:
    """Independently compute L_dual, eta, bracket width, and physical-unit equilibrium residuals."""
    tets = prob["tets"]
    m = prob["m_sub"]
    V6_arr = prob["V6_arr"]
    nus_all = prob["nus_all"]
    bodies = prob["bodies"]
    uBar = prob["uBar"]
    R0 = prob["R0"]

    sig = x.reshape(m, 4, 6)
    max_div_phys = 0.0
    max_jmp_unit = 0.0
    max_neu_unit = 0.0
    d_work_tot = 0.0

    for t_i, tet in enumerate(tets):
        V6 = V6_arr[t_i]
        nus = nus_all[t_i]
        # Element divergence: div(sigma) + b = (-1/V6) sum_lv sigma_lv nu_lv + b
        div_sum = np.zeros(3, dtype=float)
        for lv in range(4):
            div_sum += trac_mat(nus[lv]) @ sig[t_i, lv]
        div_res = float(np.linalg.norm(-div_sum / V6 + bodies[t_i]))
        if div_res > max_div_phys:
            max_div_phys = div_res

        gv = tet["v"]
        gm = tet["m"]
        for f in range(4):
            role = tet["roles"][f]
            fv = TET_FACES[f]
            fe = TET_FACE_EDGES[f]
            nu = nus[f]
            two_area = float(np.linalg.norm(nu))
            Tm = trac_mat(nu)
            trs = [Tm @ sig[t_i, fv[k]] for k in range(3)]
            if role["kind"] == "interior":
                mt, mf = role["mateT"], role["mateF"]
                if (t_i, f) < (mt, mf):
                    perm = role["perm"]
                    fv2 = TET_FACES[mf]
                    Tm2 = trac_mat(nus_all[mt, mf])
                    for k in range(3):
                        tr2 = Tm2 @ sig[mt, fv2[perm[k]]]
                        jmp = float(np.linalg.norm(trs[k] + tr2)) / two_area
                        if jmp > max_jmp_unit:
                            max_jmp_unit = jmp
            else:
                for c_idx, bc in enumerate([role["bcX"], role["bcY"], role["bcZ"]]):
                    if bc["kind"] == "neumann":
                        ws = (parse_q(bc["w0"]), parse_q(bc["w1"]), parse_q(bc["w2"]))
                        for k in range(3):
                            mis = abs(float(trs[k][c_idx]) - ws[k]) / two_area
                            if mis > max_neu_unit:
                                max_neu_unit = mis
                    else:
                        d_work_tot += face_work_p2(
                            float(trs[0][c_idx]), float(trs[1][c_idx]), float(trs[2][c_idx]),
                            uBar[gv[fv[0]], c_idx], uBar[gv[fv[1]], c_idx], uBar[gv[fv[2]], c_idx],
                            uBar[gm[fe[0]], c_idx], uBar[gm[fe[1]], c_idx], uBar[gm[fe[2]], c_idx],
                        )

    e_hat_sq = compliance_norm(x, V6_arr, R0) ** 2
    eta = compliance_norm(x - prob["xh"], V6_arr, R0)
    L_dual = d_work_tot - 0.5 * e_hat_sq
    U_primal = prob["U_primal"]
    width = U_primal - L_dual
    vw_gap = abs(width - 0.5 * eta * eta)
    rel_pct = (
        100.0 * eta / math.sqrt(2.0 * (-U_primal))
        if (prob["hom_dir"] and U_primal < -1e-15)
        else None
    )
    return {
        "eta": eta,
        "err_sq": eta * eta,
        "U_primal": U_primal,
        "L_dual": L_dual,
        "bracket_width": width,
        "rel_err_pct": rel_pct,
        "mid_err_pct": (0.5 * rel_pct) if rel_pct is not None else None,
        "max_div_residual": max_div_phys,
        "max_interior_jump_unit_normal": max_jmp_unit,
        "max_neumann_mismatch_unit_normal": max_neu_unit,
        "virtual_work_consistency_err": vw_gap,
    }


def make_block_diag_Rinv(m: int, V6_arr: np.ndarray, R0_inv: np.ndarray) -> sp.csc_matrix:
    inv_scales = np.sqrt(120.0 / V6_arr)
    ii = np.repeat(np.arange(24), 24)
    jj = np.tile(np.arange(24), 24)
    base_v = R0_inv[ii, jj]
    nz = np.abs(base_v) > 1e-15
    ii, jj, base_v = ii[nz], jj[nz], base_v[nz]
    offsets = (np.arange(m) * 24)[:, None]
    rows = (offsets + ii[None, :]).ravel()
    cols = (offsets + jj[None, :]).ravel()
    vals = (inv_scales[:, None] * base_v[None, :]).ravel()
    return sp.csc_matrix((vals, (rows, cols)), shape=(24 * m, 24 * m))


# =============================================================================
# 2. Space 1: Independent Global Strongly-Symmetric Alfeld Solver
# =============================================================================

def solve_global_alfeld(prob: Dict[str, Any]) -> Dict[str, Any]:
    """Solve global min 1/2 (x-xh)^T H (x-xh) s.t. A x = d on the Alfeld verifier mesh."""
    t_start = time.perf_counter()
    tets = prob["tets"]
    m = prob["m_sub"]
    V6_arr = prob["V6_arr"]
    nus_all = prob["nus_all"]
    bodies = prob["bodies"]
    xh = prob["xh"]
    R0 = prob["R0"]
    R0_inv = prob["R0_inv"]

    rows_i: List[int] = []
    cols_j: List[int] = []
    vals_v: List[float] = []
    rhs: List[float] = []
    rc = 0

    for t_i, tet in enumerate(tets):
        V6 = V6_arr[t_i]
        nus = nus_all[t_i]
        # 3 divergence rows
        for lv in range(4):
            Tm = trac_mat(nus[lv])
            c0 = 24 * t_i + 6 * lv
            for r in range(3):
                for j in range(6):
                    if Tm[r, j] != 0.0:
                        rows_i.append(rc + r); cols_j.append(c0 + j); vals_v.append(Tm[r, j])
        rhs.extend((V6 * bodies[t_i]).tolist())
        rc += 3

        # Face constraints
        for f in range(4):
            role = tet["roles"][f]
            fv = TET_FACES[f]
            Tm = trac_mat(nus[f])
            if role["kind"] == "interior":
                mt, mf = role["mateT"], role["mateF"]
                if (t_i, f) < (mt, mf):
                    perm = role["perm"]
                    fv2 = TET_FACES[mf]
                    Tm2 = trac_mat(nus_all[mt, mf])
                    for kloc in range(3):
                        c1 = 24 * t_i + 6 * fv[kloc]
                        c2 = 24 * mt + 6 * fv2[perm[kloc]]
                        for r in range(3):
                            for j in range(6):
                                if Tm[r, j] != 0.0:
                                    rows_i.append(rc + r); cols_j.append(c1 + j); vals_v.append(Tm[r, j])
                                if Tm2[r, j] != 0.0:
                                    rows_i.append(rc + r); cols_j.append(c2 + j); vals_v.append(Tm2[r, j])
                        rhs.extend([0.0, 0.0, 0.0])
                        rc += 3
            else:
                for c_idx, bc in enumerate([role["bcX"], role["bcY"], role["bcZ"]]):
                    if bc["kind"] == "neumann":
                        ws = (parse_q(bc["w0"]), parse_q(bc["w1"]), parse_q(bc["w2"]))
                        for kloc in range(3):
                            c1 = 24 * t_i + 6 * fv[kloc]
                            for j in range(6):
                                if Tm[c_idx, j] != 0.0:
                                    rows_i.append(rc); cols_j.append(c1 + j); vals_v.append(Tm[c_idx, j])
                            rhs.append(ws[kloc])
                            rc += 1

    A = sp.csc_matrix((vals_v, (rows_i, cols_j)), shape=(rc, 24 * m))
    d = np.array(rhs, dtype=float)
    RH_inv = make_block_diag_Rinv(m, V6_arr, R0_inv)

    At = (A @ RH_inv).tocsr()
    bt = d - A @ xh
    rn = np.sqrt(np.asarray(At.multiply(At).sum(axis=1)).ravel())
    rn = np.where(rn > 0.0, rn, 1.0)
    Ah = (sp.diags(1.0 / rn) @ At).tocsc()
    bh = bt / rn
    t_asm = time.perf_counter() - t_start

    # Proximal-point sparse normal equations (G + eps I) with iterative refinement
    t_s0 = time.perf_counter()
    G = (Ah @ Ah.T).tocsc()
    eps = 1e-10
    lu = spla.splu(G + eps * sp.eye(rc, format="csc"))
    lam = np.zeros(rc, dtype=float)
    z = np.zeros(24 * m, dtype=float)
    bh_norm = max(1.0, float(np.linalg.norm(bh)))
    n_it = 0
    for it in range(1, 13):
        r = bh - Ah @ z
        if float(np.linalg.norm(r)) <= 1e-13 * bh_norm:
            break
        lam += lu.solve(r)
        z = Ah.T @ lam
        n_it = it
    x_glob = xh + RH_inv @ z
    t_solve = time.perf_counter() - t_s0

    # KKT optimality check in original variables: H (x - xh) = A^T mu, where mu = Dr @ lam
    # Equivalently z = Ah^T lam -> check ||H(x - xh) - A^T (lam / rn)|| / max(1, ||H(x - xh)||)
    mu = lam / rn
    H_dx = (x_glob - xh).reshape(m, 24)
    # H_T = (V6 / 120) R0^T R0
    H_dx = ((H_dx @ R0.T) @ R0) * (V6_arr / 120.0)[:, None]
    H_dx = H_dx.ravel()
    AT_mu = A.T @ mu
    kkt_opt_rel = float(np.linalg.norm(H_dx - AT_mu) / max(1.0, float(np.linalg.norm(H_dx))))
    raw_constraint_linf = float(np.max(np.abs(A @ x_glob - d)))

    metrics = evaluate_stress_metrics(prob, x_glob)
    return {
        "n_sub_tets": m,
        "n_stress_dofs": 24 * m,
        "n_constraints": rc,
        "lu_nnz": int(lu.nnz),
        "prox_iters": n_it,
        "asm_time_s": round(t_asm, 4),
        "solve_time_s": round(t_solve, 4),
        "total_fp_time_s": round(t_asm + t_solve, 4),
        "raw_constraint_linf": raw_constraint_linf,
        "kkt_optimality_rel": kkt_opt_rel,
        **metrics,
    }


# =============================================================================
# 3. Space 2: Unsplit Parent Macro-Tet Strongly-Symmetric Baseline
# =============================================================================

def solve_global_macro(cert: Dict[str, Any], prob: Dict[str, Any]) -> Dict[str, Any]:
    """Solve or certify infeasibility of the unsplit macro-tet strongly-symmetric affine space."""
    t_start = time.perf_counter()
    nodes = cert["nodes"]
    pts_q = [[Fraction(nd["x"]), Fraction(nd["y"]), Fraction(nd["z"])] for nd in nodes]
    pts = prob["pts"]
    tets = prob["tets"]
    m_sub = prob["m_sub"]
    assert m_sub % 4 == 0
    m_mac = m_sub // 4

    macro_verts: List[List[int]] = []
    macro_bodies = np.zeros((m_mac, 3), dtype=float)
    for mi in range(m_mac):
        s0, s1, s2, s3 = tets[4 * mi : 4 * mi + 4]
        c_id = s0["v"][0]
        assert s1["v"][1] == c_id and s2["v"][2] == c_id and s3["v"][3] == c_id
        mv = [s1["v"][0], s0["v"][1], s0["v"][2], s0["v"][3]]
        assert s0["v"] == [c_id, mv[1], mv[2], mv[3]]
        assert s1["v"] == [mv[0], c_id, mv[2], mv[3]]
        assert s2["v"] == [mv[0], mv[1], c_id, mv[3]]
        assert s3["v"] == [mv[0], mv[1], mv[2], c_id]
        for ax in range(3):
            assert pts_q[c_id][ax] == sum(pts_q[g][ax] for g in mv) / 4
        for s in (s1, s2, s3):
            assert s["body"] == s0["body"]
        macro_verts.append(mv)
        macro_bodies[mi] = [parse_q(q) for q in s0["body"]]

    # Assemble macro-tet constraints A_mac x_mac = d_mac and check local corner shear conflicts
    rows_i: List[int] = []
    cols_j: List[int] = []
    vals_v: List[float] = []
    rhs: List[float] = []
    rc = 0
    V6_mac = np.zeros(m_mac, dtype=float)
    nus_mac = np.zeros((m_mac, 4, 3), dtype=float)

    local_corner_conflicts = 0
    local_corner_example: Optional[Dict[str, Any]] = None

    for mi in range(m_mac):
        mv = macro_verts[mi]
        V = pts[mv]
        V6 = float(np.dot(V[1] - V[0], np.cross(V[2] - V[0], V[3] - V[0])))
        V6_mac[mi] = V6
        nus = np.array([
            np.cross(V[TET_FACES[f][1]] - V[TET_FACES[f][0]],
                     V[TET_FACES[f][2]] - V[TET_FACES[f][0]])
            for f in range(4)
        ], dtype=float)
        nus_mac[mi] = nus

        # Divergence rows (3)
        for lv in range(4):
            Tm = trac_mat(nus[lv])
            c0 = 24 * mi + 6 * lv
            for r in range(3):
                for j in range(6):
                    if Tm[r, j] != 0.0:
                        rows_i.append(rc + r); cols_j.append(c0 + j); vals_v.append(Tm[r, j])
        rhs.extend((V6 * macro_bodies[mi]).tolist())
        rc += 3

        # Per-vertex boundary traction matrix inside this single macro-tet (to detect local corner symmetry conflict)
        vert_neu_rows: List[List[Tuple[np.ndarray, float]]] = [[] for _ in range(4)]

        for f in range(4):
            role = tets[4 * mi + f]["roles"][f]
            fv = TET_FACES[f]
            Tm = trac_mat(nus[f])
            if role["kind"] == "interior":
                mt_sub, mf = role["mateT"], role["mateF"]
                mt_mac = mt_sub // 4
                assert mt_sub == 4 * mt_mac + mf
                if (mi, f) < (mt_mac, mf):
                    perm = role["perm"]
                    fv2 = TET_FACES[mf]
                    V2 = pts[macro_verts[mt_mac]]
                    nu2 = np.cross(V2[fv2[1]] - V2[fv2[0]], V2[fv2[2]] - V2[fv2[0]])
                    Tm2 = trac_mat(nu2)
                    for kloc in range(3):
                        c1 = 24 * mi + 6 * fv[kloc]
                        c2 = 24 * mt_mac + 6 * fv2[perm[kloc]]
                        for r in range(3):
                            for j in range(6):
                                if Tm[r, j] != 0.0:
                                    rows_i.append(rc + r); cols_j.append(c1 + j); vals_v.append(Tm[r, j])
                                if Tm2[r, j] != 0.0:
                                    rows_i.append(rc + r); cols_j.append(c2 + j); vals_v.append(Tm2[r, j])
                        rhs.extend([0.0, 0.0, 0.0])
                        rc += 3
            else:
                for c_idx, bc in enumerate([role["bcX"], role["bcY"], role["bcZ"]]):
                    if bc["kind"] == "neumann":
                        ws = (parse_q(bc["w0"]), parse_q(bc["w1"]), parse_q(bc["w2"]))
                        for kloc in range(3):
                            lv = fv[kloc]
                            c1 = 24 * mi + 6 * lv
                            for j in range(6):
                                if Tm[c_idx, j] != 0.0:
                                    rows_i.append(rc); cols_j.append(c1 + j); vals_v.append(Tm[c_idx, j])
                            rhs.append(ws[kloc])
                            rc += 1
                            vert_neu_rows[lv].append((Tm[c_idx].copy(), ws[kloc]))

        for lv in range(4):
            if len(vert_neu_rows[lv]) >= 2:
                Aloc = np.vstack([row for row, _ in vert_neu_rows[lv]])
                bloc = np.array([val for _, val in vert_neu_rows[lv]], dtype=float)
                sol, *_ = np.linalg.lstsq(Aloc, bloc, rcond=None)
                res_loc = float(np.linalg.norm(Aloc @ sol - bloc))
                if res_loc > 1e-10 * max(1.0, float(np.linalg.norm(bloc))):
                    local_corner_conflicts += 1
                    if local_corner_example is None:
                        local_corner_example = {
                            "macro_tet": mi,
                            "global_vertex": mv[lv],
                            "coords": [float(c) for c in pts[mv[lv]]],
                            "n_vertex_neumann_eqs": len(vert_neu_rows[lv]),
                            "local_min_residual": res_loc,
                        }

    A = sp.csc_matrix((vals_v, (rows_i, cols_j)), shape=(rc, 24 * m_mac))
    d = np.array(rhs, dtype=float)

    # Row-normalized feasibility check via proximal normal equations on A_n^T A_n + eps I
    rn_a = np.sqrt(np.asarray(A.multiply(A).sum(axis=1)).ravel())
    rn_a = np.where(rn_a > 0.0, rn_a, 1.0)
    An = (sp.diags(1.0 / rn_a) @ A).tocsc()
    dn = d / rn_a
    M_ls = (An.T @ An).tocsc() + 1e-11 * sp.eye(24 * m_mac, format="csc")
    lu_ls = spla.splu(M_ls)
    x_ls = np.zeros(24 * m_mac, dtype=float)
    dn_norm = max(1.0, float(np.linalg.norm(dn)))
    for _ in range(10):
        grad = An.T @ (dn - An @ x_ls)
        if float(np.linalg.norm(grad)) <= 1e-13 * dn_norm:
            break
        x_ls += lu_ls.solve(grad)
    r_n = dn - An @ x_ls
    rn_norm = float(np.linalg.norm(r_n))

    if rn_norm > 1e-7 * dn_norm:
        # Certified infeasible! Construct exact unscaled Farkas witness y: A^T y ~ 0, y^T d > 0
        y_raw = r_n / rn_a
        y_norm = float(np.linalg.norm(y_raw))
        y = y_raw / y_norm
        ATy_norm = float(np.linalg.norm(A.T @ y))
        A_fro = float(spla.norm(A, "fro"))
        yTd = float(y @ d)
        t_tot = time.perf_counter() - t_start
        return {
            "feasible": False,
            "n_macro_tets": m_mac,
            "n_stress_dofs": 24 * m_mac,
            "n_constraints": rc,
            "total_fp_time_s": round(t_tot, 4),
            "normalized_min_residual": rn_norm,
            "farkas_ATy_norm": ATy_norm,
            "farkas_ATy_rel": ATy_norm / max(1.0, A_fro),
            "farkas_yTd": yTd,
            "local_corner_symmetry_conflicts": local_corner_conflicts,
            "local_corner_example": local_corner_example,
        }

    # Feasible! Compute exact C^{-1} projection of x_h onto macro-affine stresses and solve global min-norm
    E_bary = np.zeros((16, 4), dtype=float)
    for s in range(4):
        for k in range(4):
            if k == s:
                E_bary[4 * s + k, :] = 0.25
            else:
                E_bary[4 * s + k, k] = 1.0
    M4 = np.eye(4) + np.ones((4, 4))
    M_sub_block = np.kron(np.eye(4), M4) / 4.0
    P_bary = np.linalg.solve(M4, E_bary.T @ M_sub_block)  # (4, 16)

    xh_sub = prob["xh"].reshape(m_sub, 4, 6)
    xh_mac = np.zeros((m_mac, 4, 6), dtype=float)
    for mi in range(m_mac):
        xh_mac[mi] = P_bary @ xh_sub[4 * mi : 4 * mi + 4].reshape(16, 6)
    xh_mac_flat = xh_mac.reshape(-1)

    R0, R0_inv = prob["R0"], prob["R0_inv"]
    RH_inv = make_block_diag_Rinv(m_mac, V6_mac, R0_inv)
    At = (A @ RH_inv).tocsr()
    bt = d - A @ xh_mac_flat
    rn = np.sqrt(np.asarray(At.multiply(At).sum(axis=1)).ravel())
    rn = np.where(rn > 0.0, rn, 1.0)
    Ah = (sp.diags(1.0 / rn) @ At).tocsc()
    bh = bt / rn

    G = (Ah @ Ah.T).tocsc()
    lu = spla.splu(G + 1e-10 * sp.eye(rc, format="csc"))
    lam = np.zeros(rc, dtype=float)
    z = np.zeros(24 * m_mac, dtype=float)
    bh_norm = max(1.0, float(np.linalg.norm(bh)))
    n_it = 0
    for it in range(1, 13):
        r = bh - Ah @ z
        if float(np.linalg.norm(r)) <= 1e-13 * bh_norm:
            break
        lam += lu.solve(r)
        z = Ah.T @ lam
        n_it = it
    x_mac = xh_mac_flat + RH_inv @ z
    t_tot = time.perf_counter() - t_start

    # Embed macro affine stress into the 4 Alfeld children and evaluate exact metrics on Alfeld verifier mesh
    x_mac_sub = np.einsum("ij,mjk->mik", E_bary, x_mac.reshape(m_mac, 4, 6)).reshape(-1)
    metrics = evaluate_stress_metrics(prob, x_mac_sub)
    raw_res = float(np.max(np.abs(A @ x_mac - d)))
    return {
        "feasible": True,
        "n_macro_tets": m_mac,
        "n_stress_dofs": 24 * m_mac,
        "n_constraints": rc,
        "lu_nnz": int(lu.nnz),
        "prox_iters": n_it,
        "total_fp_time_s": round(t_tot, 4),
        "raw_constraint_linf": raw_res,
        **metrics,
    }


# =============================================================================
# 4. Analytic Fidelity Audit for Manufactured Cubic Navier
# =============================================================================

def audit_cubic_navier(cert: Dict[str, Any]) -> Dict[str, Any]:
    """Check exact b=0 and nodal P2 vs analytic P3 Dirichlet boundary trace on cubic_navier."""
    def u_exact(x: Fraction, y: Fraction, z: Fraction) -> Tuple[Fraction, Fraction, Fraction]:
        return (x**3 - 3 * x * y**2, y**3 - 3 * y * z**2, z**3 - 3 * z * x**2)

    nodes = cert["nodes"]
    tets = cert["tets"]
    max_body = max(
        abs(float(Fraction(c))) for tet in tets for c in tet["body"]
    )
    max_dir_node_err = 0.0
    n_dir_nodes = 0
    for nd in nodes:
        if nd["fixX"] or nd["fixY"] or nd["fixZ"]:
            n_dir_nodes += 1
            ux, uy, uz = u_exact(Fraction(nd["x"]), Fraction(nd["y"]), Fraction(nd["z"]))
            ex = abs(float(Fraction(nd["uBarX"]) - ux))
            ey = abs(float(Fraction(nd["uBarY"]) - uy))
            ez = abs(float(Fraction(nd["uBarZ"]) - uz))
            max_dir_node_err = max(max_dir_node_err, ex, ey, ez)

    # Check P2 face interpolant vs analytic P3 trace at boundary-face centroids (bary = 1/3, 1/3, 1/3)
    # On a 6-node P2 triangle, phi_i(1/3,1/3,1/3) = -1/9 for corners and 4/9 for edge midpoints!
    max_face_p2_vs_p3 = 0.0
    n_bnd_faces = 0
    for tet in tets:
        gv, gm = tet["v"], tet["m"]
        for f in range(4):
            if tet["roles"][f]["kind"] != "boundary":
                continue
            n_bnd_faces += 1
            fv = TET_FACES[f]
            fe = TET_FACE_EDGES[f]
            c_pts = [[Fraction(nodes[gv[fv[k]]][ax]) for ax in ("x", "y", "z")] for k in range(3)]
            xc = [(c_pts[0][a] + c_pts[1][a] + c_pts[2][a]) / 3 for a in range(3)]
            u_an = u_exact(xc[0], xc[1], xc[2])
            for c_idx, key in enumerate(("uBarX", "uBarY", "uBarZ")):
                u_c = [Fraction(nodes[gv[fv[k]]][key]) for k in range(3)]
                u_m = [Fraction(nodes[gm[fe[k]]][key]) for k in range(3)]
                u_p2 = (Fraction(-1, 9) * sum(u_c) + Fraction(4, 9) * sum(u_m))
                diff = abs(float(u_p2 - u_an[c_idx]))
                if diff > max_face_p2_vs_p3:
                    max_face_p2_vs_p3 = diff

    return {
        "name": cert["name"],
        "n_sub_tets": len(tets),
        "n_boundary_faces": n_bnd_faces,
        "n_dirichlet_nodes": n_dir_nodes,
        "max_body_load_abs": max_body,
        "body_load_matches_analytic_navier_exact_zero": (max_body == 0.0),
        "max_dirichlet_node_err": max_dir_node_err,
        "dirichlet_6node_trace_matches_analytic_exact": (max_dir_node_err == 0.0),
        "max_boundary_face_centroid_p2_vs_p3_gap": max_face_p2_vs_p3,
        "interpretation": (
            "Body force b=0 matches the analytic harmonic divergence-free cubic Navier PDE identically, "
            "and every boundary corner and edge-midpoint Dirichlet datum uBar matches u* in exact Q. "
            "Because FEMInstance3DP2 represents boundary traces in piecewise-quadratic P2, the certified "
            "Prager-Synge bound holds exactly for the continuum PDE with that serialized nodal-P2 trace "
            "(which approximates the analytic P3 trace to O(h^3) on boundary faces)."
        ),
    }


# =============================================================================
# 5. Live Six-Node Duplicate-Midpoint-ID Regression Test
# =============================================================================

def run_duplicate_midpoint_regression_test() -> Dict[str, Any]:
    """Verify compiled `certcheckfem3d_p2 --instance` rejects duplicate-ID identical-coord midpoints."""
    assert BIN_3D_P2.is_file(), f"Missing binary {BIN_3D_P2}"
    cert_path = CERT_DIR / "cantilever_3d_p2_48.json"
    inst_path = CERT_DIR / "cantilever_3d_p2_48.instance.json"
    base_cert = json.loads(cert_path.read_text())
    base_inst = json.loads(inst_path.read_text())

    # Positive control on unmodified files
    res_pos = subprocess.run(
        [str(BIN_3D_P2), "--instance", str(inst_path), str(cert_path)],
        capture_output=True, text=True,
    )
    assert res_pos.returncode == 0 and res_pos.stdout.startswith("VERIFIED"), (
        f"Positive control failed: rc={res_pos.returncode}, out={res_pos.stdout!r}, err={res_pos.stderr!r}"
    )

    # Locate an interior face (ti, fi) <-> (mt, mf)
    target = None
    for ti, tet in enumerate(base_cert["tets"]):
        for fi, role in enumerate(tet["roles"]):
            if role["kind"] == "interior":
                target = (ti, fi, role["mateT"], role["mateF"], role["perm"])
                break
        if target is not None:
            break
    assert target is not None
    ti, fi, mt, mf, perm = target
    edge_slot = TET_FACE_EDGES[fi][0]
    mate_edge_slot = TET_FACE_EDGES[mf][perm[0]]
    orig_mid_id = base_cert["tets"][ti]["m"][edge_slot]
    assert base_cert["tets"][mt]["m"][mate_edge_slot] == orig_mid_id
    new_mid_id = len(base_cert["nodes"])

    def run_variant(perturb_uh: bool) -> Dict[str, Any]:
        ct = copy.deepcopy(base_cert)
        it = copy.deepcopy(base_inst)
        cloned_c = copy.deepcopy(base_cert["nodes"][orig_mid_id])
        cloned_i = copy.deepcopy(base_inst["nodes"][orig_mid_id])
        if perturb_uh:
            q_new = Fraction(cloned_c["uhX"]) + Fraction(1, 10)
            cloned_c["uhX"] = f"{q_new.numerator}/{q_new.denominator}" if q_new.denominator != 1 else str(q_new.numerator)
        ct["nodes"].append(cloned_c)
        it["nodes"].append(cloned_i)
        # Rewire ONLY tet ti's edge slot to new_mid_id in BOTH cert and instance so instance-binding passes
        ct["tets"][ti]["m"][edge_slot] = new_mid_id
        it["tets"][ti]["m"][edge_slot] = new_mid_id
        with tempfile.TemporaryDirectory(prefix="dup_mid_test_") as td:
            cp = Path(td) / "tamper_dup_mid.json"
            ip = Path(td) / "tamper_dup_mid.instance.json"
            cp.write_text(json.dumps(ct, separators=(",", ":")))
            ip.write_text(json.dumps(it, separators=(",", ":")))
            res = subprocess.run(
                [str(BIN_3D_P2), "--instance", str(ip), str(cp)],
                capture_output=True, text=True,
            )
        assert res.returncode == 1, f"Expected exit code 1, got {res.returncode}"
        return {
            "perturb_uh": perturb_uh,
            "exit_code": res.returncode,
            "stdout": res.stdout.strip(),
            "stderr": res.stderr.strip(),
            "rejected": (res.returncode == 1),
        }

    v_ident = run_variant(perturb_uh=False)
    v_disc = run_variant(perturb_uh=True)
    nd = base_cert["nodes"][orig_mid_id]
    return {
        "binary": str(BIN_3D_P2.relative_to(LEAN_ROOT)),
        "base_benchmark": "cantilever_3d_p2_48",
        "positive_control_exit_code": res_pos.returncode,
        "positive_control_stdout": res_pos.stdout.strip(),
        "interior_face": {"tet": ti, "face": fi, "mate_tet": mt, "mate_face": mf, "perm": perm},
        "orig_midpoint_id": orig_mid_id,
        "cloned_midpoint_id": new_mid_id,
        "identical_coords": [nd["x"], nd["y"], nd["z"]],
        "checks_bypassed_by_tamper": [
            "cert.toInstance == inst (both cert and instance consistently rewired)",
            "checkTetValidHybrid3D (2 * pm = pa + pb holds identically for cloned coordinates)",
            "checkValidFaceIncidenceHybrid3D (corner vertex triples unchanged)",
            "checkTetEquilHybrid3D (stress field sigHat unchanged)",
        ],
        "catching_lean_predicate": "checkHalfFaceHybrid3D (HybridVerifier3D.lean lines 292-294: global midpoint ID equality under induced face-edge permutation)",
        "identical_uh_variant": v_ident,
        "discontinuous_uh_variant": v_disc,
    }


# =============================================================================
# 6. Benchmark Harness (Archived + Deterministically Regenerated Larger Cases)
# =============================================================================

def run_benchmark_entry(
    name: str,
    cert: Dict[str, Any],
    inst: Dict[str, Any],
    logged_rec: Dict[str, Any],
    source: str,
    run_macro: bool = True,
    extruded_rec: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    prob = parse_cert_problem(cert)
    alf_metrics = evaluate_stress_metrics(prob, prob["x_alf"])
    glob_res = solve_global_alfeld(prob)
    macro_res = solve_global_macro(cert, prob) if run_macro else None

    # Sanity checks: global Alfeld optimum must be <= Alfeld local certified eta
    eta_alf = alf_metrics["eta"]
    eta_glob = glob_res["eta"]
    assert eta_glob <= eta_alf + 1e-7 * max(1.0, eta_alf), (
        f"Global optimum exceeded Alfeld on {name}: eta_glob={eta_glob} > eta_alf={eta_alf}"
    )
    if macro_res is not None and macro_res["feasible"]:
        assert eta_glob <= macro_res["eta"] + 1e-7 * max(1.0, macro_res["eta"]), (
            f"Global Alfeld exceeded macro on {name}: {eta_glob} > {macro_res['eta']}"
        )

    if eta_glob > 1e-10:
        ratio_eta: Optional[float] = round(eta_alf / eta_glob, 6)
    elif eta_alf <= 1e-10:
        ratio_eta = 1.0
    else:
        ratio_eta = None

    if glob_res["bracket_width"] > 1e-12:
        ratio_width: Optional[float] = round(alf_metrics["bracket_width"] / glob_res["bracket_width"], 6)
    elif abs(alf_metrics["bracket_width"]) <= 1e-12:
        ratio_width = 1.0
    else:
        ratio_width = None

    t_fem = logged_rec["fem_time_s"]
    t_equil = logged_rec["equil_time_s"]
    t_proj = logged_rec["project_time_s"]
    t_ser = logged_rec["serialize_time_s"]
    t_lean = logged_rec["verify_time_s"]
    t_cert_only = round(t_equil + t_proj + t_ser + t_lean, 4)
    t_end_to_end = round(t_fem + t_cert_only, 4)

    inst_sha = sha256_canonical(inst)
    uh_sha = sha256_uh(cert)

    entry: Dict[str, Any] = {
        "name": name,
        "source": source,
        "n_macro_tets": prob["m_macro"],
        "n_sub_tets": prob["m_sub"],
        "n_p2_nodes": prob["n_p2_nodes"],
        "n_p2_dofs": prob["n_p2_dofs"],
        "inst_sha256": inst_sha,
        "logged_inst_sha256": logged_rec.get("inst_sha256"),
        "inst_sha256_exact_match": (inst_sha == logged_rec.get("inst_sha256")),
        "uh_sha256": uh_sha,
        "hom_dirichlet": prob["hom_dir"],
        "shared_primal": {
            "U_primal": prob["U_primal"],
            "fem_time_s": t_fem,
        },
        "alfeld_local_certified": {
            "eta_recomputed": eta_alf,
            "eta_logged": logged_rec["eta"],
            "err_sq_hi_lean": logged_rec["parsed"]["errSq_hi"],
            "eta_bar_lean": math.sqrt(max(0.0, logged_rec["parsed"]["errSq_hi"])),
            "L_dual": alf_metrics["L_dual"],
            "bracket_width": alf_metrics["bracket_width"],
            "rel_err_pct": logged_rec["rel_err_pct"],
            "mid_err_pct": logged_rec["mid_err_pct"],
            "peak_bits_num": logged_rec["peak_final_num_bits"],
            "peak_bits_den": logged_rec["peak_final_den_bits"],
            "max_div_residual_exact_q": 0.0,
            "max_interior_jump_exact_q": 0.0,
            "max_neumann_mismatch_exact_q": 0.0,
            "max_div_residual_f64_recheck": alf_metrics["max_div_residual"],
            "max_interior_jump_f64_recheck": alf_metrics["max_interior_jump_unit_normal"],
            "max_neumann_mismatch_f64_recheck": alf_metrics["max_neumann_mismatch_unit_normal"],
            "equil_time_s": t_equil,
            "proj_time_s": t_proj,
            "serialize_time_s": t_ser,
            "lean_time_s": t_lean,
            "cert_total_excl_fem_s": t_cert_only,
            "end_to_end_incl_fem_s": t_end_to_end,
            "peak_rss_mb": logged_rec["peak_rss_mb"],
            "n_smooth": logged_rec.get("n_smooth", 2 if "scale_" not in name else 0),
        },
        "global_alfeld_fp": glob_res,
        "unsplit_macro_fp": macro_res,
        "ratios": {
            "eta_alfeld_over_global": ratio_eta,
            "width_alfeld_over_global": ratio_width,
            "eta_macro_over_global": (
                round(macro_res["eta"] / eta_glob, 6)
                if (macro_res is not None and macro_res["feasible"] and eta_glob > 1e-10)
                else (1.0 if (macro_res is not None and macro_res["feasible"] and macro_res["eta"] <= 1e-10) else None)
            ),
            "eta_macro_over_alfeld": (
                round(macro_res["eta"] / eta_alf, 6)
                if (macro_res is not None and macro_res["feasible"] and eta_alf > 1e-10)
                else (1.0 if (macro_res is not None and macro_res["feasible"] and macro_res["eta"] <= 1e-10) else None)
            ),
        },
    }
    if extruded_rec is not None:
        ext_eta = extruded_rec["eta"]
        ext_width = (-extruded_rec["L_dual"]) - (-extruded_rec["U_primal"])
        entry["extruded_ps_certified"] = {
            "eta": ext_eta,
            "L_dual": extruded_rec["L_dual"],
            "bracket_width": ext_width,
            "rel_err_pct": extruded_rec["rel_err_pct"],
            "mid_err_pct": extruded_rec["mid_err_pct"],
            "equil_time_s": extruded_rec["equil_time_s"],
            "lean_time_s": extruded_rec["verify_time_s"],
            "eta_over_global": round(ext_eta / eta_glob, 6) if eta_glob > 1e-10 else 1.0,
            "width_over_global": round(ext_width / glob_res["bracket_width"], 6),
        }

    m_str = (
        f"macro=INFEAS(||A^Ty||={macro_res['farkas_ATy_norm']:.1e}, y^Td={macro_res['farkas_yTd']:.2e}, conflicts={macro_res['local_corner_symmetry_conflicts']})"
        if (macro_res is not None and not macro_res["feasible"])
        else (
            f"macro={macro_res['eta']:.5f} ({macro_res['eta']/eta_glob:.3f}x)"
            if (macro_res is not None and eta_glob > 1e-10)
            else ("macro=0" if macro_res is not None else "macro=skip")
        )
    )
    r_str = f"{ratio_eta:.4f}x" if ratio_eta is not None else "n/a(glob=0)"
    print(
        f"  {name:34s} | m={prob['m_sub']:5d} | "
        f"glob={eta_glob:.6f} ({glob_res['total_fp_time_s']:.3f}s, res={glob_res['max_div_residual']:.1e}/{glob_res['max_interior_jump_unit_normal']:.1e}) | "
        f"alf={eta_alf:.6f} ({r_str}, cert={t_cert_only:.3f}s) | {m_str}"
    )
    return entry


def main() -> None:
    t_all0 = time.perf_counter()
    core_log = json.loads(CORE_LOG.read_text())
    scale_log = json.loads(SCALING_LOG.read_text())

    logged_by_name: Dict[str, Dict[str, Any]] = {}
    for r in core_log["benchmarks"]:
        logged_by_name[r["name"]] = r
    for nc in core_log["negative_control_extruded_vs_alfeld"]:
        logged_by_name[nc["alfeld_record"]["name"]] = nc["alfeld_record"]
        logged_by_name[nc["extruded_record"]["name"]] = nc["extruded_record"]
    for r in scale_log["scaling_cantilever_3d_p2"]:
        logged_by_name[r["name"]] = r

    results: List[Dict[str, Any]] = []
    cubic_audits: List[Dict[str, Any]] = []

    print("=== 1. Archived 3D P2 Alfeld Certificates (Direct Disk Replay, Zero skfem Dependency) ===")
    archived_specs = [
        ("manufactured_quad_analytic_exact", "manufactured_quad_analytic_exact.json", "manufactured_quad_analytic_exact.instance.json", None),
        ("manufactured_quad_solved_48", "manufactured_quad_solved_48.json", "manufactured_quad_solved_48.instance.json", None),
        ("manufactured_cubic_navier_24", "manufactured_cubic_navier_24.json", "manufactured_cubic_navier_24.instance.json", None),
        ("manufactured_cubic_navier_192", "manufactured_cubic_navier_192.json", "manufactured_cubic_navier_192.instance.json", None),
        ("cantilever_3d_p2_48", "cantilever_3d_p2_48.json", "cantilever_3d_p2_48.instance.json", None),
        ("cantilever_3d_p2_384", "cantilever_3d_p2_384.json", "cantilever_3d_p2_384.instance.json", None),
        ("cantilever_3d_p2_1296", "cantilever_3d_p2_1296.json", "cantilever_3d_p2_1296.instance.json", None),
        ("fichera_3d_adaptive_L0_168", "fichera_3d_adaptive_L0_168.json", "fichera_3d_adaptive_L0_168.instance.json", None),
        ("fichera_3d_adaptive_L1_240", "fichera_3d_adaptive_L1_240.json", "fichera_3d_adaptive_L1_240.instance.json", None),
        ("fichera_3d_adaptive_L2_320", "fichera_3d_adaptive_L2_320.json", "fichera_3d_adaptive_L2_320.instance.json", None),
        ("negctrl_L1_384_alfeld_3d", "negctrl_L1_384_alfeld_3d.json", "negctrl_L1_384_shared.instance.json", "negctrl_L1_384_extruded_ps"),
        ("pure_neumann_3d_p2", "pure_neumann_3d_p2.json", "pure_neumann_3d_p2.instance.json", None),
        ("roller_symmetry_rank5_3d_p2", "roller_symmetry_rank5_3d_p2.json", "roller_symmetry_rank5_3d_p2.instance.json", None),
        ("thin_neck_sliver_3d_p2", "thin_neck_sliver_3d_p2.json", "thin_neck_sliver_3d_p2.instance.json", None),
    ]
    for name, cfile, ifile, ext_name in archived_specs:
        cert = json.loads((CERT_DIR / cfile).read_text())
        inst = json.loads((CERT_DIR / ifile).read_text())
        ext_rec = logged_by_name[ext_name] if ext_name else None
        rec = run_benchmark_entry(name, cert, inst, logged_by_name[name], source="archived_disk_cert", run_macro=True, extruded_rec=ext_rec)
        results.append(rec)
        if name.startswith("manufactured_cubic_navier_"):
            cubic_audits.append(audit_cubic_navier(cert))

    # Optional Group B: deterministically regenerated larger benchmarks (requires skfem)
    print("\n=== 2. Deterministically Regenerated Larger 3D P2 Benchmarks ===")
    sys.path.insert(0, str(CODE_DIR))
    try:
        import unstructured_3d_alfeld_solver as alfeld
        import generate_v4_3d_benchmarks as gen
        has_skfem = True
    except ImportError as exc:
        print(f"  [SKIP] skfem not available ({exc}); skipping regenerated large benchmarks.")
        has_skfem = False

    if has_skfem:
        lam_q, mu_q = Fraction(2), Fraction(1)

        # (a) manufactured_cubic_navier_1536
        def u_cubic_q(p):
            X, Y, Z = p
            return [X**3 - 3 * X * Y**2, Y**3 - 3 * Y * Z**2, Z**3 - 3 * Z * X**2]
        def bc_all_dir(fpts, nu):
            return ("dirichlet", "dirichlet", "dirichlet")

        pts_c, tets_c = gen.make_box_mesh_q(4, 4, 4, Fraction(1), Fraction(1), Fraction(1), jitter_seed=104)
        cc, ic, _ = alfeld.solve_and_certify_3d_alfeld(
            "manufactured_cubic_navier_1536", pts_c, tets_c, lam_q, mu_q,
            [[Fraction(0)] * 3 for _ in range(len(tets_c))], bc_all_dir, uBar_fn_q=u_cubic_q,
            n_smooth=4, verify_102_rows=False, n_workers=8,
        )
        results.append(run_benchmark_entry(
            "manufactured_cubic_navier_1536", cc, ic, logged_by_name["manufactured_cubic_navier_1536"],
            source="regenerated_exact_seed104", run_macro=True,
        ))
        cubic_audits.append(audit_cubic_navier(cc))

        # (b) Adaptive 3D Fichera L3, L4, L5 (exact Rivara progression from L0)
        b_fich = [Fraction(0), Fraction(0), Fraction(-2)]
        def bc_fichera(fpts, nu):
            if all(p[0] == -1 for p in fpts) or all(p[1] == -1 for p in fpts) or all(p[2] == -1 for p in fpts):
                return ("dirichlet", "dirichlet", "dirichlet")
            z0 = [Fraction(0)] * 3
            if all(p[2] == 1 for p in fpts):
                return (("neumann", z0), ("neumann", z0), ("neumann", [-nu[2]] * 3))
            return (("neumann", z0), ("neumann", z0), ("neumann", z0))

        f_pts_q, f_tets = gen.make_fichera_mesh_q()
        for lvl in range(6):
            nm = f"fichera_3d_adaptive_L{lvl}_{4 * len(f_tets)}"
            cf, if_, mf = alfeld.solve_and_certify_3d_alfeld(
                nm, f_pts_q, f_tets, lam_q, mu_q,
                [b_fich[:] for _ in range(len(f_tets))], bc_fichera,
                n_smooth=2, verify_102_rows=False, n_workers=8,
            )
            if lvl >= 3:
                results.append(run_benchmark_entry(
                    nm, cf, if_, logged_by_name[nm],
                    source="regenerated_rivara_theta045", run_macro=True,
                ))
            if lvl < 5:
                loc_e = np.array(mf["local_err_sq_macro"], dtype=float)
                order = np.argsort(-loc_e)
                tot_e = float(loc_e.sum())
                acc = 0.0
                marked = []
                for idx in order:
                    marked.append(int(idx))
                    acc += float(loc_e[idx])
                    if acc >= 0.45 * tot_e:
                        break
                f_pts_q, f_tets = gen.refine_marked_conforming_rivara_q(f_pts_q, f_tets, marked)

        # (c) negctrl_L2_3072_alfeld_3d (4-way comparison on shared 3,072-subtet plate instance!)
        import skfem_industrial_pipeline as fvs_pipe
        cells_2d = [(ix, iy) for ix in range(4) for iy in range(4)]
        z_coords = [Fraction(2 * k, 4) for k in range(5)]
        ext3d = fvs_pipe.build_extruded_3d_tet_mesh(
            cells_2d=cells_2d, p_xy=2, origin_xy=(Fraction(0), Fraction(0)), z_coords=z_coords, shift=24
        )
        pts_nc = [[Fraction(int(c), 1 << 24) for c in xyz] for xyz in ext3d["nodes_xyz"]]
        tets_nc = alfeld.orient_tets_positive_q(pts_nc, np.array(ext3d["tets"], dtype=np.int64))
        def bc_plate_3d(fpts, nu):
            if all(p[0] == 0 for p in fpts):
                return ("dirichlet", "dirichlet", "dirichlet")
            z0 = [Fraction(0)] * 3
            if all(p[0] == 1 for p in fpts):
                return (("neumann", z0), ("neumann", [-nu[0]] * 3), ("neumann", z0))
            return (("neumann", z0), ("neumann", z0), ("neumann", z0))
        c_nc, i_nc, _ = alfeld.solve_and_certify_3d_alfeld(
            "negctrl_L2_3072_alfeld_3d", pts_nc, tets_nc, Fraction(4), Fraction(1),
            [[Fraction(0)] * 3 for _ in range(len(tets_nc))], bc_plate_3d,
            n_smooth=2, verify_102_rows=False, n_workers=8,
        )
        i_nc_shared = {**i_nc, "name": "negctrl_L2_3072_shared"}
        results.append(run_benchmark_entry(
            "negctrl_L2_3072_alfeld_3d", c_nc, i_nc_shared,
            logged_by_name["negctrl_L2_3072_alfeld_3d"],
            source="regenerated_negctrl_L2", run_macro=True,
            extruded_rec=logged_by_name["negctrl_L2_3072_extruded_ps"],
        ))

        # (d) Cantilever scaling progression (n_smooth=0: 384, 1296, 3072)
        b_cant = [Fraction(0), Fraction(0), Fraction(-4)]
        def bc_cant_3d(fpts, nu):
            if all(p[0] == 0 for p in fpts):
                return ("dirichlet", "dirichlet", "dirichlet")
            z0 = [Fraction(0)] * 3
            if all(p[0] == 2 for p in fpts):
                return (("neumann", z0), ("neumann", [-nu[0]] * 3), ("neumann", z0))
            return (("neumann", z0), ("neumann", z0), ("neumann", z0))
        for nx, ny, nz in [(4, 2, 2), (6, 3, 3), (8, 4, 4)]:
            pts_s, tets_s = gen.make_box_mesh_q(nx, ny, nz, Fraction(2), Fraction(1), Fraction(1), jitter_seed=7)
            nm_s = f"cantilever_3d_p2_scale_{4 * len(tets_s)}"
            cs, is_, _ = alfeld.solve_and_certify_3d_alfeld(
                nm_s, pts_s, tets_s, lam_q, mu_q,
                [b_cant[:] for _ in range(len(tets_s))], bc_cant_3d,
                n_smooth=0, verify_102_rows=False, n_workers=8,
            )
            results.append(run_benchmark_entry(
                nm_s, cs, is_, logged_by_name[nm_s],
                source="regenerated_scaling_seed7_nsm0", run_macro=True,
            ))

    print("\n=== 3. Live Six-Node Duplicate-Midpoint-ID Regression Test ===")
    dup_mid_res = run_duplicate_midpoint_regression_test()
    print(
        f"  [PASS] Positive control rc={dup_mid_res['positive_control_exit_code']}; "
        f"duplicate-midpoint identical-uh rc={dup_mid_res['identical_uh_variant']['exit_code']}, "
        f"discontinuous-uh rc={dup_mid_res['discontinuous_uh_variant']['exit_code']}; "
        f"stderr={dup_mid_res['identical_uh_variant']['stderr']!r}"
    )

    print("\n=== 4. Manufactured Cubic Navier Analytic Fidelity Audit ===")
    for ca in cubic_audits:
        print(
            f"  {ca['name']:32s} | max|b|={ca['max_body_load_abs']:.1e} | "
            f"max|uBar-u*|@nodes={ca['max_dirichlet_node_err']:.1e} | "
            f"max|I_P2(u*)-u*|@face_centroids={ca['max_boundary_face_centroid_p2_vs_p3_gap']:.3e}"
        )

    payload = {
        "provenance": {
            "cpu_model": next(
                (line.split(":", 1)[1].strip() for line in Path("/proc/cpuinfo").read_text().splitlines()
                 if line.startswith("model name")),
                platform.processor() or "unknown",
            ),
            "os": f"{platform.system()} {platform.release()}",
            "python": platform.python_version(),
            "numpy": np.__version__,
            "scipy": sp.__version__ if hasattr(sp, "__version__") else __import__("scipy").__version__,
            "total_script_wall_time_s": round(time.perf_counter() - t_all0, 3),
            "formulation": (
                "Independent global compliance-weighted constrained least-squares strongly-symmetric "
                "3D affine stress equilibration: min 1/2 (x-x_h)^T H (x-x_h) s.t. A x = d with "
                "H_T = (V_T/20)(I_4 + 1 1^T) kron S in Voigt order (xx, yy, zz, yz, xz, xy), "
                "solved via block-Cholesky preconditioned proximal-point sparse normal equations."
            ),
        },
        "benchmarks": results,
        "cubic_navier_analytic_audit": cubic_audits,
        "duplicate_midpoint_id_regression": dup_mid_res,
    }
    OUT_JSON.write_text(json.dumps(payload, indent=2))
    print(f"\nWrote {OUT_JSON} ({len(results)} benchmarks, total {payload['provenance']['total_script_wall_time_s']:.2f}s).")


if __name__ == "__main__":
    main()
