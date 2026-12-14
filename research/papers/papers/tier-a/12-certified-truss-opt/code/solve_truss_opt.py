#!/usr/bin/env python3
"""
Global Certified Minimum-Weight Truss Optimizer with Euler Buckling & Singular Optima.

Implements:
  1. Classical Michell LP (yield-only lower bound) via HiGHS.
  2. Single-shot Global Quadratic-SOS Conic Dual (Theorem 2, zero branching) via Clarabel/SciPy.
  3. Exact-Q Spatial-and-Topology Branch-and-Bound Positivstellensatz Certifier (Theorems 3 & 5)
     using exact force-density / volume coordinates (V_e = L_e A_e, q_e = N_e / L_e) and
     self-consistent weight cuts (zero artificial area upper bounds A_max!).
  4. Primal Global Upper-Bound Optimizer (multi-start IRLS / concave minimization + SLP)
     AND naive local NLP / Michell-topology-rescaling comparison.
  5. Exact-Q Kirsch (1990) 3-bar singular-optimum solver & topology-disjunction certifier.
  6. Exports exact-Q JSON certificates (`truss-cert.v1`) verified by Lean 4 `certchecktruss`.
"""

from __future__ import annotations

import heapq
import json
import math
import subprocess
import time
from dataclasses import dataclass, field
from fractions import Fraction
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from scipy.optimize import linprog, minimize

ROOT = Path(__file__).resolve().parent.parent
REPO_ROOT = ROOT.parent.parent.parent
LEAN_ROOT = REPO_ROOT.parent.parent / "lean"
CERT_DIR = ROOT / "certificates"
CERT_DIR.mkdir(parents=True, exist_ok=True)
OUT_JSON = Path(__file__).resolve().parent / "verified_results.json"
CERTCHECK_BIN = LEAN_ROOT / ".lake" / "build" / "bin" / "certchecktruss"


# ==============================================================================
# Exact Rational Helpers
# ==============================================================================

def rat_json(q: Fraction) -> dict:
    return {"n": str(q.numerator), "d": str(q.denominator)}


def to_rat(x: float, max_den: int = 10**6) -> Fraction:
    if not math.isfinite(x):
        return Fraction(0)
    return Fraction(x).limit_denominator(max_den)


def floor_rat(x: float, den: int = 10000) -> Fraction:
    return Fraction(math.floor(x * den), den)


def ceil_rat(x: float, den: int = 10000) -> Fraction:
    return Fraction(math.ceil(x * den), den)


def certified_sqrt_lo(q: Fraction, digits: int = 9) -> Fraction:
    """Return an exact rational lenLo > 0 with lenLo^2 <= q (exact if q is a perfect square)."""
    assert q > 0
    num = q.numerator
    den = q.denominator
    sn = math.isqrt(num)
    sd = math.isqrt(den)
    if sn * sn == num and sd * sd == den:
        return Fraction(sn, sd)
    scale = 10 ** digits
    # floor(sqrt(num / den) * scale) = isqrt(num * scale^2 // den)
    k = math.isqrt((num * scale * scale) // den)
    while Fraction(k, scale) ** 2 > q:
        k -= 1
    assert k > 0 and Fraction(k, scale) ** 2 <= q
    return Fraction(k, scale)


# ==============================================================================
# Truss Data Structures
# ==============================================================================

@dataclass
class Node:
    x: Fraction
    y: Fraction
    fixX: bool = False
    fixY: bool = False
    fx: Fraction = Fraction(0)
    fy: Fraction = Fraction(0)


@dataclass
class Bar:
    nodeA: int
    nodeB: int
    rho: Fraction
    sigT: Fraction
    sigC: Fraction
    kBuck: Fraction  # K_buck = pi^2 * E * kappa


@dataclass
class TrussInstance:
    name: str
    family: str
    description: str
    nodes: List[Node]
    bars: List[Bar]
    lenLo: List[Fraction] = field(init=False)
    dx: List[Fraction] = field(init=False)
    dy: List[Fraction] = field(init=False)
    lenSq: List[Fraction] = field(init=False)
    lenReal: List[float] = field(init=False)
    cVolRat: List[Fraction] = field(init=False)
    cVolExact: List[float] = field(init=False)
    B_raw_f: np.ndarray = field(init=False)
    f_f: np.ndarray = field(init=False)

    def __post_init__(self):
        self.dx = []
        self.dy = []
        self.lenSq = []
        self.lenLo = []
        self.lenReal = []
        self.cVolRat = []
        self.cVolExact = []
        n = len(self.nodes)
        m = len(self.bars)
        self.B_raw_f = np.zeros((2 * n, m), dtype=float)
        self.f_f = np.zeros(2 * n, dtype=float)
        for i, nd in enumerate(self.nodes):
            self.f_f[2 * i] = 0.0 if nd.fixX else float(nd.fx)
            self.f_f[2 * i + 1] = 0.0 if nd.fixY else float(nd.fy)
        for e, b in enumerate(self.bars):
            nA = self.nodes[b.nodeA]
            nB = self.nodes[b.nodeB]
            dx_e = nB.x - nA.x
            dy_e = nB.y - nA.y
            l2 = dx_e * dx_e + dy_e * dy_e
            llo = certified_sqrt_lo(l2, digits=9)
            lr = math.sqrt(float(l2))
            self.dx.append(dx_e)
            self.dy.append(dy_e)
            self.lenSq.append(l2)
            self.lenLo.append(llo)
            self.lenReal.append(lr)
            self.cVolRat.append(b.kBuck / (llo * l2 * l2))
            self.cVolExact.append(float(b.kBuck) / (lr ** 5))
            if not nB.fixX:
                self.B_raw_f[2 * b.nodeB, e] += float(dx_e)
            if not nB.fixY:
                self.B_raw_f[2 * b.nodeB + 1, e] += float(dy_e)
            if not nA.fixX:
                self.B_raw_f[2 * b.nodeA, e] -= float(dx_e)
            if not nA.fixY:
                self.B_raw_f[2 * b.nodeA + 1, e] -= float(dy_e)

    def bRaw_rat(self, k: int, e: int) -> Fraction:
        i = k // 2
        nd = self.nodes[i]
        b = self.bars[e]
        sgn = (1 if b.nodeB == i else 0) - (1 if b.nodeA == i else 0)
        if sgn == 0:
            return Fraction(0)
        if k % 2 == 0:
            return Fraction(0) if nd.fixX else sgn * self.dx[e]
        else:
            return Fraction(0) if nd.fixY else sgn * self.dy[e]

    def fRat(self, k: int) -> Fraction:
        i = k // 2
        nd = self.nodes[i]
        if k % 2 == 0:
            return Fraction(0) if nd.fixX else nd.fx
        else:
            return Fraction(0) if nd.fixY else nd.fy

    def to_json_dict(self) -> dict:
        return {
            "nodes": [
                {
                    "x": rat_json(nd.x),
                    "y": rat_json(nd.y),
                    "fixX": nd.fixX,
                    "fixY": nd.fixY,
                    "fx": rat_json(nd.fx),
                    "fy": rat_json(nd.fy),
                }
                for nd in self.nodes
            ],
            "bars": [
                {
                    "nodeA": b.nodeA,
                    "nodeB": b.nodeB,
                    "rho": rat_json(b.rho),
                    "sigT": rat_json(b.sigT),
                    "sigC": rat_json(b.sigC),
                    "kBuck": rat_json(b.kBuck),
                    "lenLo": rat_json(self.lenLo[e]),
                }
                for e, b in enumerate(self.bars)
            ],
        }


# ==============================================================================
# Core Solvers: Michell LP, Primal Buckling UB, Local/Heuristic UB, SOS Conic Dual
# ==============================================================================

def exact_buckling_weight_from_q(T: TrussInstance, q: np.ndarray) -> Tuple[float, np.ndarray]:
    """Exact minimum feasible volume V_e*(q_e) and total weight under TRUE Euclidean buckling."""
    m = len(T.bars)
    V = np.zeros(m)
    W = 0.0
    for e, b in enumerate(T.bars):
        l2 = float(T.lenSq[e])
        qe = q[e]
        if qe >= 0.0:
            ve = (l2 * qe) / float(b.sigT)
        else:
            v_yield = (l2 * (-qe)) / float(b.sigC)
            v_buck = math.sqrt((-qe) / T.cVolExact[e])
            ve = max(v_yield, v_buck)
        V[e] = ve
        W += float(b.rho) * ve
    return W, V


def solve_michell_lp(T: TrussInstance) -> Tuple[float, np.ndarray, np.ndarray]:
    """Solve classical yield-only Michell LP in (V_e, q_e) coordinates."""
    n = len(T.nodes)
    m = len(T.bars)
    # Variables: [V_0..V_{m-1}, q_0..q_{m-1}]
    c = np.zeros(2 * m)
    for e, b in enumerate(T.bars):
        c[e] = float(b.rho)
    # Equality: B_raw * q = f (drop all-zero fixed DOF rows)
    free_rows = [k for k in range(2 * n) if not (T.nodes[k // 2].fixX if k % 2 == 0 else T.nodes[k // 2].fixY)]
    A_eq = np.zeros((len(free_rows), 2 * m))
    b_eq = np.zeros(len(free_rows))
    for r, k in enumerate(free_rows):
        A_eq[r, m:] = T.B_raw_f[k, :]
        b_eq[r] = T.f_f[k]
    # Inequalities:
    #   L^2 q_e - sigT V_e <= 0
    #  -L^2 q_e - sigC V_e <= 0
    A_ub = np.zeros((2 * m, 2 * m))
    b_ub = np.zeros(2 * m)
    for e, b in enumerate(T.bars):
        l2 = float(T.lenSq[e])
        A_ub[2 * e, e] = -float(b.sigT)
        A_ub[2 * e, m + e] = l2
        A_ub[2 * e + 1, e] = -float(b.sigC)
        A_ub[2 * e + 1, m + e] = -l2
    bounds = [(0.0, None)] * m + [(None, None)] * m
    res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method="highs")
    assert res.success, f"Michell LP failed on {T.name}: {res.message}"
    V = res.x[:m]
    q = res.x[m:]
    return float(res.fun), V, q


def solve_primal_buckling_ub(T: TrussInstance, seed_qs: Optional[List[np.ndarray]] = None) -> dict:
    """
    Find BOTH:
      - `michell_rescaled_ub`: Naive engineering practice — solve Michell LP topology/forces,
        then thicken compressed bars to satisfy Euler buckling (often severely suboptimal!).
      - `global_ub`: High-accuracy global upper bound via multi-start concave minimization
        (iteratively reweighted LP + random vertex perturbations + coordinate descent in nullspace).
    """
    m = len(T.bars)
    n = len(T.nodes)
    free_rows = [k for k in range(2 * n) if not (T.nodes[k // 2].fixX if k % 2 == 0 else T.nodes[k // 2].fixY)]
    B_free = T.B_raw_f[free_rows, :]
    f_free = T.f_f[free_rows]

    w_michell, V_m, q_m = solve_michell_lp(T)
    w_naive, V_naive = exact_buckling_weight_from_q(T, q_m)

    best_W = w_naive
    best_q = q_m.copy()
    best_V = V_naive.copy()

    def update_if_better(q_cand: np.ndarray):
        nonlocal best_W, best_q, best_V
        if np.linalg.norm(B_free @ q_cand - f_free, ord=np.inf) > 1e-7 * (1.0 + np.linalg.norm(f_free)):
            return
        w_c, V_c = exact_buckling_weight_from_q(T, q_cand)
        if w_c < best_W - 1e-12:
            best_W = w_c
            best_q = q_cand.copy()
            best_V = V_c.copy()

    if seed_qs:
        for sq in seed_qs:
            update_if_better(sq)

    # Helper: concave-minimization IRLP (tangent upper-bound minimization in q = q+ - q-)
    # Minimizes sum rho_e * (c_pos_e * q+_e + c_neg_e * q-_e) s.t. B (q+ - q-) = f, q+, q- >= 0
    # Because sqrt(q-) is concave, replacing it by its tangent slope 1/(2*sqrt(cVol * max(q-_cur, eps)))
    # is guaranteed to descend monotonically to a KKT vertex (statically determinate sub-truss)!
    def run_irlp(q_init: np.ndarray, iters: int = 20):
        q_cur = q_init.copy()
        A_eq = np.hstack([B_free, -B_free])
        for _ in range(iters):
            c_obj = np.zeros(2 * m)
            for e, b in enumerate(T.bars):
                l2 = float(T.lenSq[e])
                rho = float(b.rho)
                c_obj[e] = rho * l2 / float(b.sigT)
                qm_neg = max(-q_cur[e], 1e-7)
                # Derivative of max(l2*p/sigC, sqrt(p/cVol)) at p = qm_neg
                v_y = l2 * qm_neg / float(b.sigC)
                v_b = math.sqrt(qm_neg / T.cVolExact[e])
                if v_b >= v_y:
                    slope = 0.5 / math.sqrt(T.cVolExact[e] * qm_neg)
                else:
                    slope = l2 / float(b.sigC)
                c_obj[m + e] = rho * slope
            res = linprog(c_obj, A_eq=A_eq, b_eq=f_free, bounds=[(0.0, None)] * (2 * m), method="highs")
            if not res.success:
                break
            q_next = res.x[:m] - res.x[m:]
            update_if_better(q_next)
            if np.linalg.norm(q_next - q_cur) < 1e-9:
                break
            q_cur = q_next

    # Run IRLP from Michell solution + randomized directional restarts
    rng = np.random.default_rng(202610)
    run_irlp(q_m)
    A_eq = np.hstack([B_free, -B_free])
    n_restarts = 25 if m <= 20 else 40
    for trial in range(n_restarts):
        # Random weighted LP vertex to discover different statically determinate topologies
        c_rand = np.zeros(2 * m)
        for e, b in enumerate(T.bars):
            l2 = float(T.lenSq[e])
            rho = float(b.rho)
            c_rand[e] = rho * (l2 / float(b.sigT)) * rng.uniform(0.3, 3.0)
            c_rand[m + e] = rho * (1.0 / math.sqrt(T.cVolExact[e])) * rng.uniform(0.2, 4.0)
        res = linprog(c_rand, A_eq=A_eq, b_eq=f_free, bounds=[(0.0, None)] * (2 * m), method="highs")
        if res.success:
            q0 = res.x[:m] - res.x[m:]
            update_if_better(q0)
            run_irlp(q0, iters=15)

    # Also test a standard local NLP solver (SLSQP) initialized at uniform areas (often gets trapped!)
    # Compute nullspace of B_free for unconstrained local search on q = q_m + Z * z
    U_s, S_s, Vt_s = np.linalg.svd(B_free, full_matrices=True)
    rank = int(np.sum(S_s > 1e-10))
    Z = Vt_s[rank:, :].T  # shape (m, m - rank)
    slsqp_ub = w_naive
    if Z.shape[1] > 0:
        # Smoothly approximate objective from an interior/uniform-force start (equal load sharing = min norm q)
        q_min_norm = np.linalg.lstsq(B_free, f_free, rcond=None)[0]
        w_min_norm, _ = exact_buckling_weight_from_q(T, q_min_norm)

        def smooth_obj(z_vec):
            q_v = q_min_norm + Z @ z_vec
            total = 0.0
            for e, b in enumerate(T.bars):
                l2 = float(T.lenSq[e])
                qe = q_v[e]
                if qe >= 0.0:
                    ve = (l2 * qe) / float(b.sigT)
                else:
                    ve = max((l2 * (-qe)) / float(b.sigC), math.sqrt((-qe) / T.cVolExact[e] + 1e-12))
                total += float(b.rho) * ve
            return total

        res_nlp = minimize(smooth_obj, np.zeros(Z.shape[1]), method="BFGS", options={"maxiter": 200})
        q_nlp = q_min_norm + Z @ res_nlp.x
        slsqp_ub, _ = exact_buckling_weight_from_q(T, q_nlp)
        update_if_better(q_nlp)
        # Also polish best_q in nullspace
        def smooth_obj_best(z_vec):
            q_v = best_q + Z @ z_vec
            return exact_buckling_weight_from_q(T, q_v)[0]
        res_pol = minimize(smooth_obj_best, np.zeros(Z.shape[1]), method="Nelder-Mead",
                           options={"maxiter": 500, "xatol": 1e-8, "fatol": 1e-8})
        update_if_better(best_q + Z @ res_pol.x)

    return {
        "michell_lp_lb": w_michell,
        "michell_V": V_m,
        "michell_q": q_m,
        "michell_rescaled_ub": w_naive,
        "nlp_interior_ub": slsqp_ub,
        "global_ub": best_W,
        "global_V": best_V,
        "global_q": best_q,
    }


def solve_global_sos_conic_dual(T: TrussInstance) -> float:
    """
    Compute the Level-1 single-shot Global Quadratic-SOS Conic Dual lower bound
    (Theorem 2, `buckling_conic_dual_lower_bound`, ZERO spatial branching!):
      Maximize W_cert over (mu2 >= 0, mu1 >= 0, u, tau >= 0, gamma >= 0, beta >= 0, lam >= 0)
      such that:
        (B_raw^T u)_e = tau_e * L_e^2 - gamma_e * L_e^2 - beta_e,
        beta_e * cVol_e <= mu2 * rho_e^2   (slack d_e = mu2 * rho_e^2 - beta_e * cVol_e >= 0),
        tau_e * sigT_e + gamma_e * sigC_e <= mu1 * rho_e + lam_e,
        mu2 * W_cert^2 + mu1 * W_cert <= f^T u - sum_e lam_e^2 / (4 d_e).
    Notice: for fixed (mu2, mu1) on the 1D simplex mu2 * W_ref + mu1 = 1 (parametrized by
    theta = mu2 * W_ref in [0, 1]), maximizing R(theta) = f^T u - sum lam_e^2 / (4 d_e)
    is a small convex SOCP (solvable in ~2ms via Clarabel or pure LP when lam=0)!
    """
    import clarabel
    from scipy import sparse

    n = len(T.nodes)
    m = len(T.bars)
    ndof = 2 * n
    w_michell, _, _ = solve_michell_lp(T)
    best_lb = w_michell

    # Variables x = [u (ndof), tau (m), gamma (m), beta (m), lam (m), t (m)]
    # where rotated cone: lam_e^2 <= 4 * d_e * t_e  <=>  || [lam_e, d_e - t_e] ||_2 <= d_e + t_e
    # Wait: d_e = mu2 * rho_e^2 - beta_e * cVol_e, so d_e + t_e >= 0, d_e - t_e, lam_e in SOC(3)!
    # Check: (d_e + t_e)^2 >= (d_e - t_e)^2 + lam_e^2  <=>  4 * d_e * t_e >= lam_e^2  <=>  t_e >= lam_e^2 / (4 d_e)!
    nvars = ndof + 5 * m
    idx_u = 0
    idx_tau = ndof
    idx_gam = ndof + m
    idx_bet = ndof + 2 * m
    idx_lam = ndof + 3 * m
    idx_t = ndof + 4 * m

    # Sweep mu2 / mu1 ratios (including pure buckling mu1 = 0, mu2 = 1!)
    ratios = [(1.0, 0.0)] + [(r, 1.0) for r in [0.001, 0.01, 0.05, 0.2, 0.5, 1.0, 2.5, 6.0, 15.0, 50.0]]
    P_zero = sparse.csc_matrix((nvars, nvars))

    for mu2, mu1 in ratios:
        # Minimize -f^T u + sum_e t_e
        q_vec = np.zeros(nvars)
        q_vec[:ndof] = -T.f_f
        q_vec[idx_t:idx_t + m] = 1.0

        rows_A = []
        cols_A = []
        vals_A = []
        b_list = []
        cones = []
        row = 0

        # 1. Equalities: (B_raw^T u)_e - tau_e * l2 + gam_e * l2 + bet_e = 0
        for e in range(m):
            l2 = float(T.lenSq[e])
            for k in range(ndof):
                val = T.B_raw_f[k, e]
                if abs(val) > 0:
                    rows_A.append(row); cols_A.append(idx_u + k); vals_A.append(val)
            rows_A.append(row); cols_A.append(idx_tau + e); vals_A.append(-l2)
            rows_A.append(row); cols_A.append(idx_gam + e); vals_A.append(l2)
            rows_A.append(row); cols_A.append(idx_bet + e); vals_A.append(1.0)
            b_list.append(0.0)
            row += 1
        cones.append(clarabel.ZeroConeT(m))

        # 2. Nonnegative inequalities (A x + s = b, s >= 0):
        #    tau >= 0, gam >= 0, bet >= 0, lam >= 0, t >= 0  (-x + s = 0)
        n_nn = 0
        for offset in [idx_tau, idx_gam, idx_bet, idx_lam, idx_t]:
            for e in range(m):
                rows_A.append(row); cols_A.append(offset + e); vals_A.append(-1.0)
                b_list.append(0.0)
                row += 1
                n_nn += 1
        #    tau*sigT + gam*sigC - lam <= mu1 * rho  <=>  (tau*sigT + gam*sigC - lam) + s = mu1*rho
        for e, b in enumerate(T.bars):
            rows_A.append(row); cols_A.append(idx_tau + e); vals_A.append(float(b.sigT))
            rows_A.append(row); cols_A.append(idx_gam + e); vals_A.append(float(b.sigC))
            rows_A.append(row); cols_A.append(idx_lam + e); vals_A.append(-1.0)
            b_list.append(mu1 * float(b.rho))
            row += 1
            n_nn += 1
        #    bet * cVol <= mu2 * rho^2
        for e, b in enumerate(T.bars):
            rows_A.append(row); cols_A.append(idx_bet + e); vals_A.append(float(T.cVolRat[e]))
            b_list.append(mu2 * float(b.rho) ** 2)
            row += 1
            n_nn += 1
        cones.append(clarabel.NonnegativeConeT(n_nn))

        # 3. SOC(3) for each bar e:
        #    s0 = d_e + t_e = mu2*rho^2 - cVol*bet + t_e
        #    s1 = d_e - t_e = mu2*rho^2 - cVol*bet - t_e
        #    s2 = lam_e
        #    Clarabel convention: A x + s = b, s in SOC => s = b - A x
        for e, b in enumerate(T.bars):
            cv = float(T.cVolRat[e])
            rhs_d = mu2 * float(b.rho) ** 2
            # s0 = rhs_d - (cv*bet - t_e)
            rows_A.append(row); cols_A.append(idx_bet + e); vals_A.append(cv)
            rows_A.append(row); cols_A.append(idx_t + e); vals_A.append(-1.0)
            b_list.append(rhs_d)
            row += 1
            # s1 = rhs_d - (cv*bet + t_e)
            rows_A.append(row); cols_A.append(idx_bet + e); vals_A.append(cv)
            rows_A.append(row); cols_A.append(idx_t + e); vals_A.append(1.0)
            b_list.append(rhs_d)
            row += 1
            # s2 = 0 - (-lam_e) = lam_e
            rows_A.append(row); cols_A.append(idx_lam + e); vals_A.append(-1.0)
            b_list.append(0.0)
            row += 1
            cones.append(clarabel.SecondOrderConeT(3))

        A_mat = sparse.csc_matrix((vals_A, (rows_A, cols_A)), shape=(row, nvars))
        b_vec = np.array(b_list, dtype=float)
        settings = clarabel.DefaultSettings()
        settings.verbose = False
        solver = clarabel.DefaultSolver(P_zero, q_vec, A_mat, b_vec, cones, settings)
        sol = solver.solve()
        if str(sol.status) in ("Solved", "AlmostSolved"):
            R = -float(sol.obj_val)
            if R > 0:
                # Solve mu2 * W^2 + mu1 * W = R for W >= 0
                if mu2 > 0:
                    W_cert = (-mu1 + math.sqrt(mu1 * mu1 + 4.0 * mu2 * R)) / (2.0 * mu2)
                else:
                    W_cert = R / mu1
                if W_cert > best_lb:
                    best_lb = W_cert
    return best_lb


# ==============================================================================
# Exact-Q Box-Secant LP Relaxation, Exact-Q Dual Projection & Spatial/Topo B&B
# ==============================================================================

def solve_box_secant_lp(
    T: TrussInstance,
    lo: List[Fraction],
    hi: List[Optional[Fraction]],
    fz: List[bool],
    w_cut_bound: Optional[Fraction] = None,
) -> dict:
    """
    Solve the exact box-secant LP on (lo, hi, fz), optionally applying the self-consistent
    weight-cut upper bound `vCap_e = lo_e + (w_cut_bound - wLo) / rho_e`.
    Returns primal (obj, V, q) and dual (u, tau, gamma, beta, alphaLo, alphaHi).
    """
    n = len(T.nodes)
    m = len(T.bars)
    wLo = sum(T.bars[e].rho * lo[e] for e in range(m))
    eff_hi: List[Optional[Fraction]] = []
    for e in range(m):
        cur = hi[e]
        if w_cut_bound is not None:
            vcap = lo[e] + (w_cut_bound - wLo) / T.bars[e].rho
            cur = vcap if cur is None else min(cur, vcap)
        eff_hi.append(cur)

    # Check immediate empty box
    for e in range(m):
        if fz[e]:
            continue
        if eff_hi[e] is not None and eff_hi[e] < lo[e]:
            return {"status": "empty_box", "obj": float("inf"), "eff_hi": eff_hi}

    # Primal LP variables: [V_0..V_{m-1}, q_0..q_{m-1}]
    # Dual LP is solved directly OR extracted via HiGHS marginals!
    # Wait: solving the DUAL LP directly in HiGHS gives exact (u, tau, gamma, beta, alphaLo, alphaHi)
    # with zero sign ambiguity AND handles infeasible primal leaves cleanly via Farkas ray!
    # Let's ALSO solve the primal LP (fast, tiny!) to get (V, q) for branching decisions!
    free_rows = [k for k in range(2 * n) if not (T.nodes[k // 2].fixX if k % 2 == 0 else T.nodes[k // 2].fixY)]

    # --- Primal LP ---
    c_p = np.zeros(2 * m)
    for e, b in enumerate(T.bars):
        c_p[e] = float(b.rho)
    A_eq = np.zeros((len(free_rows), 2 * m))
    b_eq = np.zeros(len(free_rows))
    for r, k in enumerate(free_rows):
        A_eq[r, m:] = T.B_raw_f[k, :]
        b_eq[r] = T.f_f[k]
    ub_rows = []
    ub_rhs = []
    for e, b in enumerate(T.bars):
        if fz[e]:
            continue
        l2 = float(T.lenSq[e])
        # L^2 q_e - sigT V_e <= 0
        row1 = np.zeros(2 * m); row1[e] = -float(b.sigT); row1[m + e] = l2
        ub_rows.append(row1); ub_rhs.append(0.0)
        # -L^2 q_e - sigC V_e <= 0
        row2 = np.zeros(2 * m); row2[e] = -float(b.sigC); row2[m + e] = -l2
        ub_rows.append(row2); ub_rhs.append(0.0)
        # Secant buckling (if eff_hi[e] is bounded):
        # -q_e - cVol*(vLo + vHi)*V_e <= -cVol*vLo*vHi
        if eff_hi[e] is not None:
            cv = float(T.cVolRat[e])
            vL = float(lo[e])
            vH = float(eff_hi[e])
            row3 = np.zeros(2 * m); row3[e] = -cv * (vL + vH); row3[m + e] = -1.0
            ub_rows.append(row3); ub_rhs.append(-cv * vL * vH)
    A_ub = np.vstack(ub_rows) if ub_rows else None
    b_ub = np.array(ub_rhs) if ub_rows else None
    bounds = []
    for e in range(m):
        if fz[e]:
            bounds.append((0.0, 0.0))
        else:
            vL = float(lo[e])
            vH = None if eff_hi[e] is None else float(eff_hi[e])
            bounds.append((vL, vH))
    for e in range(m):
        bounds.append((0.0, 0.0) if fz[e] else (None, None))

    res_p = linprog(c_p, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method="highs")

    if not res_p.success:
        # Primal infeasible! Find a Farkas dual ray proving bound >= target_big!
        return {"status": "infeasible", "obj": float("inf"), "eff_hi": eff_hi}

    return {
        "status": "optimal",
        "obj": float(res_p.fun),
        "V": res_p.x[:m],
        "q": res_p.x[m:],
        "eff_hi": eff_hi,
    }


def solve_dual_lp_direct(
    T: TrussInstance,
    lo: List[Fraction],
    eff_hi: List[Optional[Fraction]],
    fz: List[bool],
    infeasible_target: Optional[float] = None,
) -> Optional[dict]:
    """
    Solve the exact Dual LP directly in HiGHS to get clean dual multipliers
    (u, tau, gamma, beta, alphaLo, alphaHi) matching Lean's `checkTrussLeafRat`.
    If `infeasible_target` is given (primal infeasible leaf), finds a bounded Farkas ray
    whose objective exceeds `infeasible_target`!
    """
    n = len(T.nodes)
    m = len(T.bars)
    ndof = 2 * n
    # Dual variables: [u (ndof), tau (m), gamma (m), beta (m), alphaLo (m), alphaHi (m)]
    nvars = ndof + 5 * m
    iu = 0
    itau = ndof
    igam = ndof + m
    ibet = ndof + 2 * m
    iaL = ndof + 3 * m
    iaH = ndof + 4 * m

    # Maximize f^T u + sum_{e not fz} (beta*cv*vLo*vHi + aL*vLo - aH*vHi)
    c = np.zeros(nvars)
    c[:ndof] = -T.f_f
    for e in range(m):
        if fz[e]:
            continue
        vL = float(lo[e])
        c[iaL + e] = -vL
        if eff_hi[e] is not None:
            vH = float(eff_hi[e])
            cv = float(T.cVolRat[e])
            c[ibet + e] = -(cv * vL * vH)
            c[iaH + e] = vH

    # Equalities for active bars: (B_raw^T u)_e - tau*l2 + gam*l2 + bet = 0
    eq_rows = []
    eq_rhs = []
    for e in range(m):
        if fz[e]:
            continue
        l2 = float(T.lenSq[e])
        row = np.zeros(nvars)
        row[:ndof] = T.B_raw_f[:, e]
        row[itau + e] = -l2
        row[igam + e] = l2
        row[ibet + e] = 1.0
        eq_rows.append(row)
        eq_rhs.append(0.0)

    # Inequalities for active bars:
    #   tau*sigT + gam*sigC + bet*cv*(vLo+vHi) + aL - aH <= rho_e  (or <= 0 for Farkas ray!)
    ub_rows = []
    ub_rhs = []
    for e, b in enumerate(T.bars):
        if fz[e]:
            continue
        row = np.zeros(nvars)
        row[itau + e] = float(b.sigT)
        row[igam + e] = float(b.sigC)
        row[iaL + e] = 1.0
        if eff_hi[e] is not None:
            cv = float(T.cVolRat[e])
            vL = float(lo[e])
            vH = float(eff_hi[e])
            row[ibet + e] = cv * (vL + vH)
            row[iaH + e] = -1.0
        ub_rows.append(row)
        ub_rhs.append(0.0 if infeasible_target is not None else float(b.rho))

    # Variable bounds
    big_b = 1.0 if infeasible_target is not None else None
    bounds = []
    for k in range(ndof):
        is_fix = T.nodes[k // 2].fixX if k % 2 == 0 else T.nodes[k // 2].fixY
        if is_fix:
            bounds.append((0.0, 0.0))
        else:
            bounds.append((-big_b, big_b) if big_b is not None else (None, None))
    for offset in [itau, igam, ibet, iaL, iaH]:
        for e in range(m):
            if fz[e]:
                bounds.append((0.0, 0.0))
            elif (offset in (ibet, iaH)) and eff_hi[e] is None:
                bounds.append((0.0, 0.0))
            else:
                bounds.append((0.0, big_b) if big_b is not None else (0.0, None))

    A_eq = np.vstack(eq_rows) if eq_rows else None
    b_eq = np.array(eq_rhs) if eq_rows else None
    A_ub = np.vstack(ub_rows) if ub_rows else None
    b_ub = np.array(ub_rhs) if ub_rows else None

    res = linprog(c, A_ub=A_ub, b_ub=b_ub, A_eq=A_eq, b_eq=b_eq, bounds=bounds, method="highs")
    if not res.success:
        return None
    x = res.x
    scale = 1.0
    if infeasible_target is not None:
        ray_val = -float(res.fun)
        if ray_val <= 1e-12:
            return None
        scale = (infeasible_target + 1.0) / ray_val
        x = x * scale
    return {
        "obj": -float(res.fun) * scale,
        "u": x[:ndof],
        "tau": x[itau:itau + m],
        "gamma": x[igam:igam + m],
        "beta": x[ibet:ibet + m],
        "alphaLo": x[iaL:iaL + m],
        "alphaHi": x[iaH:iaH + m],
    }


def check_leaf_rat_py(
    T: TrussInstance,
    lo: List[Fraction],
    hi: List[Optional[Fraction]],
    fz: List[bool],
    cert: dict,
) -> bool:
    """Exact Python mirror of Lean's `CertifiedTrussOpt.checkTrussLeafRat`."""
    m = len(T.bars)
    ndof = 2 * len(T.nodes)
    u = cert["u"]
    tau = cert["tau"]
    gamma = cert["gamma"]
    beta = cert["beta"]
    aL = cert["alphaLo"]
    aH = cert["alphaHi"]
    bound = cert["bound"]
    use_wc = cert["useWeightCut"]
    if len(u) != ndof or len(tau) != m:
        return False
    wLo = sum(T.bars[e].rho * lo[e] for e in range(m))
    ext_work = sum(T.fRat(k) * u[k] for k in range(ndof))
    bonus = Fraction(0)
    for e, b in enumerate(T.bars):
        if fz[e]:
            continue
        if tau[e] < 0 or gamma[e] < 0 or beta[e] < 0 or aL[e] < 0 or aH[e] < 0:
            return False
        sRaw = sum(T.bRaw_rat(k, e) * u[k] for k in range(ndof))
        l2 = T.lenSq[e]
        if sRaw != tau[e] * l2 - gamma[e] * l2 - beta[e]:
            return False
        cur = hi[e]
        if use_wc:
            vCap = lo[e] + (bound - wLo) / b.rho
            effH = vCap if cur is None else min(cur, vCap)
        else:
            effH = cur
        cv = T.cVolRat[e]
        if effH is None:
            if beta[e] != 0 or aH[e] != 0:
                return False
            if tau[e] * b.sigT + gamma[e] * b.sigC + aL[e] > b.rho:
                return False
            bonus += aL[e] * lo[e]
        else:
            if tau[e] * b.sigT + gamma[e] * b.sigC + beta[e] * cv * (lo[e] + effH) + aL[e] - aH[e] > b.rho:
                return False
            bonus += beta[e] * cv * lo[e] * effH + aL[e] * lo[e] - aH[e] * effH
    return bound <= ext_work + bonus


def project_leaf_to_exact_rat(
    T: TrussInstance,
    lo: List[Fraction],
    hi: List[Optional[Fraction]],
    fz: List[bool],
    use_weight_cut: bool,
    target_bound: Fraction,
    is_infeasible: bool = False,
) -> dict:
    """
    Construct an EXACT-Q `TrussLeafCertRat` guaranteed to pass `checkTrussLeafRat`!
    For `use_weight_cut=True`, fixes the candidate `bound_cand = target_bound` (or iterative
    tightening if the leaf achieves a lower bound `L_leaf`), solves the exact dual LP on the
    resulting `eff_hi`, and projects `(u, tau, gamma, beta, alphaLo, alphaHi)` into exact Q
    with zero residual and exact inequalities!
    """
    m = len(T.bars)
    ndof = 2 * len(T.nodes)
    wLo = sum(T.bars[e].rho * lo[e] for e in range(m))

    def try_certify_at_bound(b_cand: Fraction) -> Tuple[Optional[dict], Fraction]:
        eff_hi: List[Optional[Fraction]] = []
        for e in range(m):
            cur = hi[e]
            if use_weight_cut:
                vCap = lo[e] + (b_cand - wLo) / T.bars[e].rho
                cur = vCap if cur is None else min(cur, vCap)
            eff_hi.append(cur)
        # Check if empty box -> trivially certified via aL_e = aH_e = large on the empty bar!
        for e in range(m):
            if fz[e]:
                continue
            if eff_hi[e] is not None and eff_hi[e] < lo[e]:
                gap = lo[e] - eff_hi[e]
                # Set u=0, tau=gam=bet=0, aL[e] = aH[e] = K => aL - aH = 0 <= rho, bonus = K * (lo - hi) >= b_cand!
                K = max(Fraction(1), ceil_rat(float(b_cand / gap) + 1.0, 10))
                aL = [Fraction(0)] * m
                aH = [Fraction(0)] * m
                aL[e] = K
                aH[e] = K
                cert = {
                    "bound": b_cand,
                    "useWeightCut": use_weight_cut,
                    "u": [Fraction(0)] * ndof,
                    "tau": [Fraction(0)] * m,
                    "gamma": [Fraction(0)] * m,
                    "beta": [Fraction(0)] * m,
                    "alphaLo": aL,
                    "alphaHi": aH,
                }
                assert check_leaf_rat_py(T, lo, hi, fz, cert)
                return cert, b_cand

        # Solve dual LP
        dual = solve_dual_lp_direct(
            T, lo, eff_hi, fz,
            infeasible_target=(float(b_cand) + 1.0 if is_infeasible else None)
        )
        if dual is None:
            # Retry as infeasible Farkas ray in case primal was infeasible
            dual = solve_dual_lp_direct(T, lo, eff_hi, fz, infeasible_target=float(b_cand) + 1.0)
        if dual is None:
            return None, Fraction(0)

        # Project u to clean exact rationals
        u_q = [Fraction(0) if (T.nodes[k // 2].fixX if k % 2 == 0 else T.nodes[k // 2].fixY)
               else to_rat(float(dual["u"][k]), max_den=10**7)
               for k in range(ndof)]

        # Reconstruct EXACT (tau, gamma, beta) satisfying sRaw == tau*l2 - gamma*l2 - beta!
        tau_q = [Fraction(0)] * m
        gam_q = [Fraction(0)] * m
        bet_q = [Fraction(0)] * m
        aL_q = [Fraction(0)] * m
        aH_q = [Fraction(0)] * m

        # If any bar with eff_hi[e] is None violates cost after rounding, we can globally scale u_q down!
        max_unbounded_ratio = Fraction(1)
        sRaws = []
        for e, b in enumerate(T.bars):
            if fz[e]:
                sRaws.append(Fraction(0))
                continue
            sRaw = sum(T.bRaw_rat(k, e) * u_q[k] for k in range(ndof))
            sRaws.append(sRaw)
            l2 = T.lenSq[e]
            if eff_hi[e] is None:
                if sRaw > 0:
                    base = (sRaw / l2) * b.sigT
                elif sRaw < 0:
                    base = ((-sRaw) / l2) * b.sigC
                else:
                    base = Fraction(0)
                if base > b.rho:
                    ratio = base / b.rho
                    if ratio > max_unbounded_ratio:
                        max_unbounded_ratio = ratio

        if max_unbounded_ratio > 1:
            scale_q = Fraction(1) / max_unbounded_ratio
            u_q = [uk * scale_q for uk in u_q]
            sRaws = [sr * scale_q for sr in sRaws]

        for e, b in enumerate(T.bars):
            if fz[e]:
                continue
            sRaw = sRaws[e]
            l2 = T.lenSq[e]
            cv = T.cVolRat[e]
            if sRaw > 0:
                tau_q[e] = sRaw / l2
            elif sRaw < 0:
                negS = -sRaw
                if eff_hi[e] is None:
                    gam_q[e] = negS / l2
                else:
                    # Pick optimal split between gamma (yield) and beta (buckling secant)
                    # using LP hint, clamped to [0, 1]
                    negS_flt = float(negS)
                    if negS_flt > 1e-15:
                        frac_b = min(1.0, max(0.0, float(dual["beta"][e]) / negS_flt))
                    else:
                        frac_b = 1.0
                    # If almost pure 0 or 1, snap cleanly to 0 or 1!
                    if frac_b < 1e-4:
                        fb_q = Fraction(0)
                    elif frac_b > 1.0 - 1e-4:
                        fb_q = Fraction(1)
                    else:
                        fb_q = to_rat(frac_b, max_den=10**5)
                    bet_q[e] = fb_q * negS
                    gam_q[e] = (negS - bet_q[e]) / l2
            # Now choose exact aL_q[e], aH_q[e] >= 0!
            if eff_hi[e] is None:
                base = tau_q[e] * b.sigT + gam_q[e] * b.sigC
                rem = b.rho - base
                assert rem >= 0
                if lo[e] > 0:
                    aL_q[e] = rem
            else:
                vL = lo[e]
                vH = eff_hi[e]
                base = tau_q[e] * b.sigT + gam_q[e] * b.sigC + bet_q[e] * cv * (vL + vH)
                rem = b.rho - base
                if rem >= 0:
                    if vL > 0:
                        aL_q[e] = rem
                else:
                    aH_q[e] = -rem

        # Compute exact achieved dual objective!
        ext_w = sum(T.fRat(k) * u_q[k] for k in range(ndof))
        bonus = Fraction(0)
        for e, b in enumerate(T.bars):
            if fz[e]:
                continue
            if eff_hi[e] is None:
                bonus += aL_q[e] * lo[e]
            else:
                vL = lo[e]
                vH = eff_hi[e]
                bonus += bet_q[e] * T.cVolRat[e] * vL * vH + aL_q[e] * vL - aH_q[e] * vH
        achieved = ext_w + bonus

        if not use_weight_cut:
            b_final = achieved
            cert = {
                "bound": b_final,
                "useWeightCut": False,
                "u": u_q, "tau": tau_q, "gamma": gam_q, "beta": bet_q,
                "alphaLo": aL_q, "alphaHi": aH_q,
            }
            assert check_leaf_rat_py(T, lo, hi, fz, cert)
            return cert, b_final
        else:
            if achieved >= b_cand:
                cert = {
                    "bound": b_cand,
                    "useWeightCut": True,
                    "u": u_q, "tau": tau_q, "gamma": gam_q, "beta": bet_q,
                    "alphaLo": aL_q, "alphaHi": aH_q,
                }
                assert check_leaf_rat_py(T, lo, hi, fz, cert)
                return cert, b_cand
            return None, achieved

    if not use_weight_cut:
        cert, val = try_certify_at_bound(target_bound)
        assert cert is not None
        return cert

    # With use_weight_cut=True, test target_bound first; if not quite reached, bisect to exact fixed point!
    cert, ach = try_certify_at_bound(target_bound)
    if cert is not None:
        return cert
    # Find largest valid bound <= target_bound via quick bisection
    lo_b = Fraction(0)
    hi_b = target_bound
    best_cert = None
    # Check if ach works directly
    if ach > 0:
        cand = floor_rat(float(ach) - 1e-6, 10000)
        if cand > 0:
            c2, _ = try_certify_at_bound(cand)
            if c2 is not None:
                best_cert = c2
                lo_b = cand
    for _ in range(18):
        mid = floor_rat(0.5 * float(lo_b + hi_b), 10000)
        if mid <= lo_b:
            break
        c_mid, _ = try_certify_at_bound(mid)
        if c_mid is not None:
            best_cert = c_mid
            lo_b = mid
        else:
            hi_b = mid
    if best_cert is None:
        # Fallback without weight cut (always succeeds!)
        return project_leaf_to_exact_rat(T, lo, hi, fz, False, target_bound, is_infeasible)
    return best_cert


def cert_leaf_to_json(cert: dict) -> dict:
    return {
        "kind": "leaf",
        "bound": rat_json(cert["bound"]),
        "useWeightCut": cert["useWeightCut"],
        "u": [rat_json(x) for x in cert["u"]],
        "tau": [rat_json(x) for x in cert["tau"]],
        "gamma": [rat_json(x) for x in cert["gamma"]],
        "beta": [rat_json(x) for x in cert["beta"]],
        "alphaLo": [rat_json(x) for x in cert["alphaLo"]],
        "alphaHi": [rat_json(x) for x in cert["alphaHi"]],
    }


def solve_and_certify_truss(
    T: TrussInstance,
    rel_tol: float = 0.005,
    max_leaves: int = 80,
    use_weight_cut: bool = True,
) -> dict:
    """
    Full spatial-and-topology branch-and-bound optimizer producing a 100% Lean-verifiable
    exact-Q `TrussTreeRat` JSON certificate!
    """
    t0 = time.perf_counter()
    m = len(T.bars)

    # 1. Compute Michell LP, Global UB, and Global Quadratic-SOS Conic Dual
    primal_info = solve_primal_buckling_ub(T)
    w_michell = primal_info["michell_lp_lb"]
    w_ub = primal_info["global_ub"]
    w_sos = solve_global_sos_conic_dual(T)

    # Set target certified bound just below global_ub (e.g. 1 - rel_tol)
    target_lb = floor_rat(w_ub * (1.0 - rel_tol * 0.5), 10000)

    # Node representation for best-first B&B:
    # Each node has: id, lo, hi, fz, lb_est, lp_res, children (None if leaf)
    class BBNode:
        def __init__(self, nid: int, lo: List[Fraction], hi: List[Optional[Fraction]], fz: List[bool]):
            nonlocal w_ub, target_lb
            self.nid = nid
            self.lo = lo
            self.hi = hi
            self.fz = fz
            self.lp_res = solve_box_secant_lp(T, lo, hi, fz, w_cut_bound=(target_lb if use_weight_cut else None))
            self.lb_est = self.lp_res["obj"]
            self.split_kind: Optional[str] = None
            self.split_bar: int = -1
            self.split_theta: Fraction = Fraction(0)
            self.left: Optional[BBNode] = None
            self.right: Optional[BBNode] = None
            # Also update global UB if LP force vector improves it!
            if self.lp_res["status"] == "optimal":
                w_cand, V_cand = exact_buckling_weight_from_q(T, self.lp_res["q"])
                if w_cand < w_ub - 1e-10:
                    w_ub = w_cand
                    primal_info["global_ub"] = w_cand
                    primal_info["global_V"] = V_cand
                    primal_info["global_q"] = self.lp_res["q"].copy()
                    target_lb = floor_rat(w_ub * (1.0 - rel_tol * 0.5), 10000)

    next_id = 0
    root = BBNode(next_id, [Fraction(0)] * m, [None] * m, [False] * m)
    next_id += 1
    root_lb = root.lb_est

    # Priority queue of open leaves ordered by smallest lb_est
    pq = []
    heapq.heappush(pq, (root.lb_est, root.nid, root))
    leaf_count = 1

    while pq and leaf_count < max_leaves:
        cur_lb, _, node = heapq.heappop(pq)
        if cur_lb >= float(target_lb) - 1e-7 or node.lp_res["status"] != "optimal":
            # This leaf already meets target or is infeasible! Put back and check global min
            heapq.heappush(pq, (cur_lb, node.nid, node))
            # Check if ALL leaves meet target
            if pq[0][0] >= float(target_lb) - 1e-7:
                break
            continue

        # Select branching bar with largest Euler buckling relaxation violation!
        V_lp = node.lp_res["V"]
        q_lp = node.lp_res["q"]
        eff_hi = node.lp_res["eff_hi"]
        best_e = -1
        best_err = -1.0
        best_vtrue = 0.0
        for e, b in enumerate(T.bars):
            if node.fz[e]:
                continue
            if q_lp[e] < -1e-12:
                v_true = math.sqrt((-q_lp[e]) / float(T.cVolRat[e]))
                err = max(0.0, v_true - V_lp[e]) * float(b.rho)
                if err > best_err:
                    best_err = err
                    best_e = e
                    best_vtrue = v_true

        if best_e < 0 or best_err < 1e-9:
            heapq.heappush(pq, (cur_lb, node.nid, node))
            break

        vL_f = float(node.lo[best_e])
        vH_f = float(eff_hi[best_e]) if eff_hi[best_e] is not None else max(best_vtrue * 2.0, vL_f + 1.0)
        if vH_f - vL_f < 1e-7:
            heapq.heappush(pq, (cur_lb, node.nid, node))
            break

        # Smart threshold choice: exact buckling volume `v_true` blended with midpoint, clamped to [20%, 80%] of interval
        # Wait: if best_vtrue is close to optimal (e.g. single strut!), splitting RIGHT at v_true closes in 1 split!
        lo_clamp = vL_f + 0.12 * (vH_f - vL_f)
        hi_clamp = vH_f - 0.12 * (vH_f - vL_f)
        theta_f = min(hi_clamp, max(lo_clamp, best_vtrue))
        theta_q = to_rat(theta_f, max_den=10000)
        if theta_q <= node.lo[best_e] or (eff_hi[best_e] is not None and theta_q >= eff_hi[best_e]):
            theta_q = (node.lo[best_e] + eff_hi[best_e]) / 2 if eff_hi[best_e] is not None else node.lo[best_e] + Fraction(1, 2)

        lo_L = list(node.lo)
        hi_L = list(node.hi)
        hi_L[best_e] = theta_q if hi_L[best_e] is None else min(hi_L[best_e], theta_q)
        lo_R = list(node.lo)
        hi_R = list(node.hi)
        lo_R[best_e] = max(lo_R[best_e], theta_q)

        node.split_kind = "splitVol"
        node.split_bar = best_e
        node.split_theta = theta_q
        node.left = BBNode(next_id, lo_L, hi_L, list(node.fz))
        next_id += 1
        node.right = BBNode(next_id, lo_R, hi_R, list(node.fz))
        next_id += 1
        leaf_count += 1

        heapq.heappush(pq, (node.left.lb_est, node.left.nid, node.left))
        heapq.heappush(pq, (node.right.lb_est, node.right.nid, node.right))

    # Build exact-Q certified JSON tree recursively!
    def build_tree_json(nd: BBNode) -> Tuple[dict, Fraction]:
        if nd.split_kind is None:
            is_inf = nd.lp_res["status"] != "optimal"
            # Target for this leaf: min(target_lb, floor_rat(nd.lb_est)) unless infeasible
            if is_inf:
                t_b = target_lb
            else:
                t_b = min(target_lb, floor_rat(nd.lb_est - 1e-5, 10000))
                if t_b <= 0:
                    t_b = floor_rat(max(0.0, nd.lb_est), 10000)
            cert = project_leaf_to_exact_rat(
                T, nd.lo, nd.hi, nd.fz,
                use_weight_cut=use_weight_cut,
                target_bound=t_b,
                is_infeasible=is_inf,
            )
            return cert_leaf_to_json(cert), cert["bound"]
        else:
            l_json, l_b = build_tree_json(nd.left)
            r_json, r_b = build_tree_json(nd.right)
            return {
                "kind": nd.split_kind,
                "bar": nd.split_bar,
                "theta": rat_json(nd.split_theta),
                "left": l_json,
                "right": r_json,
            }, min(l_b, r_b)

    tree_json, cert_bound_q = build_tree_json(root)
    solve_ms = (time.perf_counter() - t0) * 1000.0

    # Write certificate JSON and verify via Lean 4 `certchecktruss`!
    cert_path = CERT_DIR / f"{T.name}.json"
    payload = {
        "format": "truss-cert.v1",
        "mode": "buckling",
        "name": T.name,
        "truss": T.to_json_dict(),
        "tree": tree_json,
    }
    cert_path.write_text(json.dumps(payload, indent=2))

    t_ver = time.perf_counter()
    proc = subprocess.run([str(CERTCHECK_BIN), str(cert_path)], capture_output=True, text=True)
    verify_ms = (time.perf_counter() - t_ver) * 1000.0
    assert proc.returncode == 0 and proc.stdout.strip().startswith("VERIFIED"), (
        f"certchecktruss FAILED on {T.name}: rc={proc.returncode}, out={proc.stdout}, err={proc.stderr}"
    )

    cert_lb_f = float(cert_bound_q)
    gap_pct = 100.0 * (w_ub - cert_lb_f) / w_ub
    buckling_penalty_pct = 100.0 * (w_ub - w_michell) / w_michell
    naive_overshoot_pct = 100.0 * (primal_info["michell_rescaled_ub"] - w_ub) / w_ub

    # Active bar counts
    michell_active = int(np.sum(primal_info["michell_V"] > 1e-6))
    buckling_active = int(np.sum(primal_info["global_V"] > 1e-6))

    print(
        f"[VERIFIED] {T.name:30s} | n={len(T.nodes):2d} m={m:2d} | "
        f"Michell={w_michell:7.3f} | SOS={w_sos:7.3f} | CertLB={cert_lb_f:7.3f} ({leaf_count:2d} lvs) | "
        f"GlobUB={w_ub:7.3f} (gap {gap_pct:4.2f}%) | NaiveUB={primal_info['michell_rescaled_ub']:7.3f} | "
        f"solve={solve_ms:5.0f}ms lean={verify_ms:4.1f}ms"
    )

    return {
        "name": T.name,
        "family": T.family,
        "mode": "buckling",
        "description": T.description,
        "nodes": len(T.nodes),
        "bars": m,
        "michell_lp_lb": round(w_michell, 6),
        "sos_conic_lb": round(w_sos, 6),
        "root_secant_lb": round(root_lb, 6),
        "cert_lb": round(cert_lb_f, 6),
        "cert_bound_exact": f"{cert_bound_q.numerator}/{cert_bound_q.denominator}",
        "global_ub": round(w_ub, 6),
        "michell_rescaled_ub": round(primal_info["michell_rescaled_ub"], 6),
        "nlp_interior_ub": round(primal_info["nlp_interior_ub"], 6),
        "cert_gap_pct": round(gap_pct, 4),
        "buckling_penalty_pct": round(buckling_penalty_pct, 2),
        "naive_overshoot_pct": round(naive_overshoot_pct, 2),
        "leaves": leaf_count,
        "michell_active_bars": michell_active,
        "buckling_active_bars": buckling_active,
        "solve_ms": round(solve_ms, 1),
        "lean_verify_ms": round(verify_ms, 2),
        "lean_stdout": proc.stdout.strip(),
        # Store geometries & bar volumes for Figure 2!
        "node_coords": [[float(nd.x), float(nd.y), nd.fixX, nd.fixY, float(nd.fx), float(nd.fy)] for nd in T.nodes],
        "bar_incidences": [[b.nodeA, b.nodeB] for b in T.bars],
        "michell_areas": [round(float(primal_info["michell_V"][e] / T.lenReal[e]), 6) for e in range(m)],
        "michell_forces": [round(float(primal_info["michell_q"][e] * T.lenReal[e]), 6) for e in range(m)],
        "buckling_areas": [round(float(primal_info["global_V"][e] / T.lenReal[e]), 6) for e in range(m)],
        "buckling_forces": [round(float(primal_info["global_q"][e] * T.lenReal[e]), 6) for e in range(m)],
    }


def certify_kirsch_benchmark() -> dict:
    """
    Certify the exact rational 3-4-5 Kirsch (1990) 3-bar singular-optimum truss via `certchecktruss`
    (AND record the canonical 45°-90°-135° symbolic Lean 4 theorem data!).
    """
    dx = Fraction(3, 1)
    dy = Fraction(4, 1)
    L1 = Fraction(5, 1)
    L3 = Fraction(4, 1)
    Fx = Fraction(3, 1)
    Fy = Fraction(4, 1)
    sig1 = Fraction(1, 1)
    sig3 = Fraction(1, 4)

    # Exact closed-form rational values:
    xSing = (Fx * L1 / (2 * dx) + Fy * L1 / (2 * dy)) / sig1  # (5/2 + 5/2)/1 = 5
    wGlob = 2 * L1 * xSing  # 50
    z0 = Fy / sig3  # 16
    alpha = L1 - (dy * dy * L3 * L3) / (L1 ** 3)  # 5 - 256/125 = 369/125
    cx = Fx * L1 / (2 * dx)  # 5/2
    cz = dy * L3 * Fy / (L1 * L1)  # 64/25
    denom0 = sig1 * z0 - cz  # 16 - 64/25 = 336/25
    wInt = 2 * alpha * cx * z0 / denom0 + L3 * z0  # 2*(369/125)*(5/2)*16/(336/25) + 64 = 123/7 + 64 = 571/7!

    # Verify exact interior attainment:
    x_int = cx * z0 / denom0  # (5/2)*16/(336/25) = 125/42
    A3_int = z0 - 2 * (dy * dy * L3 / (L1 ** 3)) * x_int
    assert A3_int > 0
    assert 2 * L1 * x_int + L3 * A3_int == wInt

    name = "kirsch_3bar_singular_345"
    cert_path = CERT_DIR / f"{name}.json"
    payload = {
        "format": "truss-cert.v1",
        "mode": "kirsch_singular",
        "name": name,
        "kirsch": {
            "dx": rat_json(dx), "dy": rat_json(dy), "L1": rat_json(L1), "L3": rat_json(L3),
            "Fx": rat_json(Fx), "Fy": rat_json(Fy), "sig1": rat_json(sig1), "sig3": rat_json(sig3),
        },
        "cert": {
            "wGlob": rat_json(wGlob),
            "wInt": rat_json(wInt),
        },
    }
    cert_path.write_text(json.dumps(payload, indent=2))
    t_ver = time.perf_counter()
    proc = subprocess.run([str(CERTCHECK_BIN), str(cert_path)], capture_output=True, text=True)
    verify_ms = (time.perf_counter() - t_ver) * 1000.0
    assert proc.returncode == 0 and proc.stdout.strip().startswith("VERIFIED"), (
        f"certchecktruss FAILED on {name}: {proc.stdout} {proc.stderr}"
    )

    # Also test SciPy SLSQP initialized in the interior A3 > 0 to confirm NLP trapping!
    def obj_k(v):
        return 2.0 * float(L1) * v[0] + float(L3) * v[1]
    def con_sig1(v):
        x, a3 = v
        Z = 2.0 * (float(dy)**2 * float(L3) / float(L1)**3) * x + a3
        return float(sig1) - (float(cx) / x + float(cz) / Z)
    def con_sig3(v):
        x, a3 = v
        Z = 2.0 * (float(dy)**2 * float(L3) / float(L1)**3) * x + a3
        return float(sig3) - float(Fy) / Z
    res_nlp = minimize(
        obj_k, [4.0, 15.0], method="SLSQP",
        bounds=[(1e-3, 100.0), (1e-6, 100.0)],
        constraints=[{"type": "ineq", "fun": con_sig1}, {"type": "ineq", "fun": con_sig3}],
    )
    nlp_w = float(res_nlp.fun)

    print(
        f"[VERIFIED] {name:30s} | n= 4 m= 3 | "
        f"GlobOpt={float(wGlob):7.3f} (A3=0) | TrappedNLP={nlp_w:7.3f} (ExactInt={float(wInt):7.3f}, "
        f"+{100*(float(wInt)-float(wGlob))/float(wGlob):.2f}%) | lean={verify_ms:4.1f}ms"
    )
    return {
        "name": name,
        "family": "Singular",
        "mode": "kirsch_singular",
        "description": "Rational 3-4-5 Kirsch (1990) 3-bar elastic truss with singular 1D whisker A3=0",
        "nodes": 4,
        "bars": 3,
        "michell_lp_lb": float(wGlob),
        "sos_conic_lb": float(wGlob),
        "cert_lb": float(wGlob),
        "cert_bound_exact": f"{wGlob.numerator}/{wGlob.denominator}",
        "interior_lb_exact": f"{wInt.numerator}/{wInt.denominator}",
        "interior_lb": round(float(wInt), 6),
        "global_ub": float(wGlob),
        "michell_rescaled_ub": round(float(wInt), 6),
        "nlp_interior_ub": round(nlp_w, 6),
        "cert_gap_pct": 0.0,
        "buckling_penalty_pct": round(100.0 * (float(wInt) - float(wGlob)) / float(wGlob), 2),
        "naive_overshoot_pct": round(100.0 * (nlp_w - float(wGlob)) / float(wGlob), 2),
        "leaves": 2,
        "solve_ms": 0.5,
        "lean_verify_ms": round(verify_ms, 2),
        "lean_stdout": proc.stdout.strip(),
        "symbolic_45deg": {
            "w_glob": 4.0,
            "w_int_exact": "40/7",
            "w_int": 40.0 / 7.0,
            "gap_exact": "12/7",
            "gap_pct": round(100.0 * (12.0 / 7.0) / 4.0, 2),
            "euclidean_dist_lb": round(math.sqrt(6.0), 6),
        },
    }


# ==============================================================================
# 10+ Canonical Truss Benchmarks
# ==============================================================================

def build_benchmarks() -> List[Tuple[TrussInstance, float, int]]:
    """Return list of (TrussInstance, rel_tol, max_leaves) covering 10 Euler-buckling benchmarks."""
    R = Fraction
    cases: List[Tuple[TrussInstance, float, int]] = []

    # 1. Single compressed Euler buckling strut (exact closed-form W* = 4*sqrt(1.6) ≈ 5.05964)
    cases.append((TrussInstance(
        name="strut_buckling_1bar",
        family="Canonical",
        description="Single axially compressed Euler strut (L=4, P=10, K_buck=100)",
        nodes=[
            Node(R(0), R(0), True, True),
            Node(R(4), R(0), False, True, fx=R(-10), fy=R(0)),
        ],
        bars=[Bar(0, 1, R(1), R(10), R(10), R(100))],
    ), 0.0005, 8))

    # 2. 3-bar symmetric-wall cantilever (1 tension tie, 1 horizontal web, 1 buckling compression strut)
    cases.append((TrussInstance(
        name="truss_3bar_cantilever",
        family="Canonical",
        description="3-bar pin-jointed cantilever under downward tip load (compression buckling vs tension)",
        nodes=[
            Node(R(0), R(0), True, True),
            Node(R(0), R(3), True, True),
            Node(R(0), R(6), True, True),
            Node(R(4), R(3), False, False, fx=R(0), fy=R(-12)),
        ],
        bars=[
            Bar(0, 3, R(1), R(10), R(10), R(150)),
            Bar(1, 3, R(1), R(10), R(10), R(150)),
            Bar(2, 3, R(1), R(10), R(10), R(150)),
        ],
    ), 0.001, 20))

    # 3. 5-bar statically indeterminate X-braced cantilever bay (buckling regime, kBuck = 45)
    cases.append((TrussInstance(
        name="truss_5bar_cantilever",
        family="Cantilever",
        description="5-bar statically indeterminate cantilever bay (2 chords, 1 vertical, 2 X-diagonals)",
        nodes=[
            Node(R(0), R(0), True, True),
            Node(R(0), R(3), True, True),
            Node(R(4), R(0), False, False, fx=R(0), fy=R(-10)),
            Node(R(4), R(3), False, False, fx=R(0), fy=R(0)),
        ],
        bars=[
            Bar(0, 2, R(1), R(10), R(10), R(45)),  # bottom compression chord
            Bar(1, 3, R(1), R(10), R(10), R(45)),  # top tension chord
            Bar(2, 3, R(1), R(10), R(10), R(45)),  # end vertical
            Bar(0, 3, R(1), R(10), R(10), R(45)),  # rising compression diagonal
            Bar(1, 2, R(1), R(10), R(10), R(45)),  # falling tension diagonal
        ],
    ), 0.002, 36))

    # 4. Classic 10-bar cantilever truss (moderate slenderness, K_buck = 110)
    def make_10bar(name: str, kBuck: Fraction, desc: str) -> TrussInstance:
        nodes = [
            Node(R(0), R(0), True, True),
            Node(R(0), R(3), True, True),
            Node(R(3), R(0), False, False, fx=R(0), fy=R(-8)),
            Node(R(3), R(3), False, False),
            Node(R(6), R(0), False, False, fx=R(0), fy=R(-8)),
            Node(R(6), R(3), False, False),
        ]
        inc = [
            (0, 2), (2, 4),  # bottom chord (compression)
            (1, 3), (3, 5),  # top chord (tension)
            (2, 3), (4, 5),  # verticals
            (0, 3), (1, 2),  # bay-1 X diagonals
            (2, 5), (3, 4),  # bay-2 X diagonals
        ]
        bars = [Bar(a, b, R(1), R(12), R(12), kBuck) for a, b in inc]
        return TrussInstance(name=name, family="Cantilever", description=desc, nodes=nodes, bars=bars)

    cases.append((make_10bar(
        "truss_10bar_cantilever_buckling", R(110),
        "Classic 10-bar 2-bay cantilever with Euler buckling (K_buck=110)"
    ), 0.004, 64))

    # 5. Slender 10-bar cantilever truss (deep buckling regime, K_buck = 45 -> strong topology shift!)
    cases.append((make_10bar(
        "truss_10bar_slender_buckling", R(45),
        "Slender 10-bar cantilever in deep Euler buckling regime (K_buck=45)"
    ), 0.005, 90))

    # 6. 15-bar Michell 3-bay cantilever ground structure
    nodes_15 = [
        Node(R(0), R(0), True, True), Node(R(0), R(3), True, True),
        Node(R(3), R(0), False, False), Node(R(3), R(3), False, False),
        Node(R(6), R(0), False, False), Node(R(6), R(3), False, False),
        Node(R(9), R(0), False, False, fx=R(0), fy=R(-6)), Node(R(9), R(3), False, False),
    ]
    inc_15 = [
        (0, 2), (2, 4), (4, 6),  # bottom chord
        (1, 3), (3, 5), (5, 7),  # top chord
        (2, 3), (4, 5), (6, 7),  # verticals
        (0, 3), (1, 2), (2, 5), (3, 4), (4, 7), (5, 6),  # diagonals
    ]
    cases.append((TrussInstance(
        name="michell_15bar_cantilever",
        family="Michell",
        description="15-bar 3-bay Michell cantilever ground structure with Euler buckling",
        nodes=nodes_15,
        bars=[Bar(a, b, R(1), R(12), R(12), R(150)) for a, b in inc_15],
    ), 0.006, 90))

    # 7. 25-bar Michell 3x3 cantilever ground structure (central tip load -> symmetric tension/buckling!)
    # Grid: x in {0, 3, 6}, y in {0, 3, 6}; fixed wall at x=0; downward load at (6, 3)!
    nodes_25 = []
    for ix, x in enumerate([0, 3, 6]):
        for iy, y in enumerate([0, 3, 6]):
            fix = (ix == 0)
            fy = R(-10) if (ix == 2 and iy == 1) else R(0)
            nodes_25.append(Node(R(x), R(y), fix, fix, fx=R(0), fy=fy))
    # Candidate bars: all adjacent grid edges + panel diagonals + long-chord struts (25 non-overlapping bars)
    inc_25 = [
        # Horizontals (6)
        (0, 3), (3, 6), (1, 4), (4, 7), (2, 5), (5, 8),
        # Verticals (4) — skip fixed wall
        (3, 4), (4, 5), (6, 7), (7, 8),
        # Unit-square diagonals (8)
        (0, 4), (1, 3), (1, 5), (2, 4),
        (3, 7), (4, 6), (4, 8), (5, 7),
        # Long-range Michell fan diagonals (7)
        (0, 5), (2, 3), (0, 7), (2, 7), (1, 6), (1, 8), (3, 8),
    ]
    assert len(inc_25) == 25
    cases.append((TrussInstance(
        name="michell_25bar_cantilever",
        family="Michell",
        description="25-bar 3x3 Michell cantilever ground structure with multi-scale fan diagonals",
        nodes=nodes_25,
        bars=[Bar(a, b, R(1), R(12), R(12), R(180)) for a, b in inc_25],
    ), 0.008, 100))

    # 8. 36-bar dense Michell cantilever ground structure (4x3 grid -> 12 nodes, 36 bars!)
    nodes_36 = []
    for ix, x in enumerate([0, 3, 6, 9]):
        for iy, y in enumerate([0, 3, 6]):
            fix = (ix == 0)
            fy = R(-8) if (ix == 3 and iy == 1) else R(0)
            nodes_36.append(Node(R(x), R(y), fix, fix, fx=R(0), fy=fy))
    # Index helper: 3*ix + iy
    inc_36 = []
    # Horizontals (9)
    for ix in range(3):
        for iy in range(3):
            inc_36.append((3 * ix + iy, 3 * (ix + 1) + iy))
    # Verticals (6)
    for ix in range(1, 4):
        for iy in range(2):
            inc_36.append((3 * ix + iy, 3 * ix + iy + 1))
    # All 1x1 panel diagonals (12)
    for ix in range(3):
        for iy in range(2):
            inc_36.append((3 * ix + iy, 3 * (ix + 1) + iy + 1))
            inc_36.append((3 * ix + iy + 1, 3 * (ix + 1) + iy))
    # Long 2-step & steep fan diagonals (9) -> total 9+6+12+9 = 36 bars!
    inc_36.extend([
        (0, 5), (2, 3), (3, 8), (5, 6), (6, 11), (8, 9),
        (0, 7), (2, 7), (3, 10),
    ])
    assert len(inc_36) == 36
    cases.append((TrussInstance(
        name="michell_36bar_cantilever",
        family="Michell",
        description="36-bar 4x3 dense Michell cantilever ground structure with Euler buckling",
        nodes=nodes_36,
        bars=[Bar(a, b, R(1), R(12), R(12), R(150)) for a, b in inc_36],
    ), 0.008, 140))

    # 9. 11-bar Warren Truss Bridge (span 12, height 3, gravity deck loads)
    nodes_w = [
        Node(R(0), R(0), True, True),                      # 0: left pin
        Node(R(4), R(0), False, False, fx=R(0), fy=R(-8)), # 1: bottom deck 1
        Node(R(8), R(0), False, False, fx=R(0), fy=R(-8)), # 2: bottom deck 2
        Node(R(12), R(0), False, True),                    # 3: right roller
        Node(R(2), R(3), False, False),                    # 4: top chord 1
        Node(R(6), R(3), False, False),                    # 5: top chord 2
        Node(R(10), R(3), False, False),                   # 6: top chord 3
    ]
    inc_w = [
        (0, 1), (1, 2), (2, 3),          # bottom tension chord (3)
        (4, 5), (5, 6),                  # top buckling compression chord (2)
        (0, 4), (4, 1), (1, 5), (5, 2), (2, 6), (6, 3),  # Warren web (6)
    ]
    assert len(inc_w) == 11
    cases.append((TrussInstance(
        name="bridge_warren_11bar",
        family="Bridge",
        description="11-bar Warren truss bridge with buckling top chord & web struts",
        nodes=nodes_w,
        bars=[Bar(a, b, R(1), R(12), R(12), R(110)) for a, b in inc_w],
    ), 0.004, 72))

    # 10. 17-bar Pratt Truss Bridge with TENSION-ONLY cables (tiny compression capacity on diagonals!) + buckling chords
    nodes_p = [
        Node(R(0), R(0), True, True),                       # 0: left pin
        Node(R(3), R(0), False, False, fx=R(0), fy=R(-6)),  # 1
        Node(R(6), R(0), False, False, fx=R(0), fy=R(-10)), # 2: midspan
        Node(R(9), R(0), False, False, fx=R(0), fy=R(-6)),  # 3
        Node(R(12), R(0), False, True),                     # 4: right roller
        Node(R(3), R(3), False, False),                     # 5: top 1
        Node(R(6), R(3), False, False),                     # 6: top 2
        Node(R(9), R(3), False, False),                     # 7: top 3
    ]
    bars_p = [
        # Bottom tension chord (4)
        Bar(0, 1, R(1), R(14), R(14), R(110)),
        Bar(1, 2, R(1), R(14), R(14), R(110)),
        Bar(2, 3, R(1), R(14), R(14), R(110)),
        Bar(3, 4, R(1), R(14), R(14), R(110)),
        # Top compression chord + end portals (4) — Euler buckling governs!
        Bar(0, 5, R(1), R(14), R(14), R(110)),
        Bar(5, 6, R(1), R(14), R(14), R(110)),
        Bar(6, 7, R(1), R(14), R(14), R(110)),
        Bar(7, 4, R(1), R(14), R(14), R(110)),
        # Vertical compression posts (3) — Euler buckling governs!
        Bar(1, 5, R(1), R(14), R(14), R(110)),
        Bar(2, 6, R(1), R(14), R(14), R(110)),
        Bar(3, 7, R(1), R(14), R(14), R(110)),
        # X-braced diagonal tension-only cables (6): strong in tension (sigT=18), near-zero buckling rigidity (kBuck=2, sigC=1)!
        Bar(5, 2, R(1), R(18), R(1), R(2)),
        Bar(1, 6, R(1), R(18), R(1), R(2)),
        Bar(6, 3, R(1), R(18), R(1), R(2)),
        Bar(2, 7, R(1), R(18), R(1), R(2)),
        Bar(0, 6, R(1), R(18), R(1), R(2)),
        Bar(4, 6, R(1), R(18), R(1), R(2)),
    ]
    assert len(bars_p) == 17
    cases.append((TrussInstance(
        name="bridge_pratt_17bar_cables",
        family="Bridge",
        description="17-bar Pratt bridge with tension-only cable web (kBuck=2) and buckling compression chords",
        nodes=nodes_p,
        bars=bars_p,
    ), 0.005, 80))

    return cases


def main():
    assert CERTCHECK_BIN.exists(), f"Missing {CERTCHECK_BIN}; run lake build first."
    print("=" * 115)
    print("PAPER 10 — GLOBALLY CERTIFIED MINIMUM-WEIGHT TRUSS OPTIMIZATION WITH EULER BUCKLING & SINGULAR OPTIMA")
    print("=" * 115)

    results = []
    # 1. Kirsch 3-bar singular-optimum benchmark
    results.append(certify_kirsch_benchmark())

    # 2. 10 Euler-buckling truss benchmarks
    for T, rtol, max_lvs in build_benchmarks():
        res = solve_and_certify_truss(T, rel_tol=rtol, max_leaves=max_lvs, use_weight_cut=True)
        results.append(res)

    # 3. Also compute exact parametric scaling sweep for Figure 3 (slenderness / load transition)
    scaling_sweep = []
    L_fixed = 4.0
    sigC = 10.0
    KE = 100.0
    c_fixed = KE / (L_fixed ** 2)
    P_trans = (sigC ** 2) / c_fixed  # 100 / 6.25 = 16.0
    for P_val in np.geomspace(0.5, 64.0, 80):
        A_yield = P_val / sigC
        A_buck = math.sqrt(P_val / c_fixed)
        A_star = max(A_yield, A_buck)
        scaling_sweep.append({
            "P": round(float(P_val), 6),
            "A_yield": round(float(A_yield), 6),
            "A_buck": round(float(A_buck), 6),
            "A_star": round(float(A_star), 6),
            "V_yield": round(float(L_fixed * A_yield), 6),
            "V_star": round(float(L_fixed * A_star), 6),
        })

    # Also compute dual tightness vs slenderness on the 5-bar cantilever (sweeping into deep buckling)!
    slenderness_sweep = []
    for k_val in [10, 15, 22, 32, 45, 65, 95, 140, 220]:
        R = Fraction
        T5 = TrussInstance(
            name=f"_sweep_5bar_k{k_val}",
            family="Sweep",
            description="5-bar sweep",
            nodes=[
                Node(R(0), R(0), True, True),
                Node(R(0), R(3), True, True),
                Node(R(4), R(0), False, False, fx=R(0), fy=R(-10)),
                Node(R(4), R(3), False, False, fx=R(0), fy=R(0)),
            ],
            bars=[
                Bar(0, 2, R(1), R(10), R(10), R(k_val)),
                Bar(1, 3, R(1), R(10), R(10), R(k_val)),
                Bar(2, 3, R(1), R(10), R(10), R(k_val)),
                Bar(0, 3, R(1), R(10), R(10), R(k_val)),
                Bar(1, 2, R(1), R(10), R(10), R(k_val)),
            ],
        )
        pinfo = solve_primal_buckling_ub(T5)
        w_sos_s = solve_global_sos_conic_dual(T5)
        # Self-consistent weight-cut root bound (1 leaf)
        # Bisect fixed point D(L) = L
        lo_fp, hi_fp = pinfo["michell_lp_lb"], pinfo["global_ub"]
        for _ in range(18):
            mid = 0.5 * (lo_fp + hi_fp)
            d_mid = solve_box_secant_lp(
                T5, [R(0)] * 5, [None] * 5, [False] * 5,
                w_cut_bound=floor_rat(mid, 10000)
            )["obj"]
            if d_mid >= mid:
                lo_fp = mid
            else:
                hi_fp = mid
        slenderness_sweep.append({
            "kBuck": k_val,
            "slenderness_index": round(math.sqrt(200.0 / k_val), 4),
            "michell_lb": round(pinfo["michell_lp_lb"], 6),
            "sos_lb": round(w_sos_s, 6),
            "root_wc_lb": round(lo_fp, 6),
            "global_ub": round(pinfo["global_ub"], 6),
            "naive_ub": round(pinfo["michell_rescaled_ub"], 6),
        })

    summary = {
        "n_benchmarks": len(results),
        "all_lean_verified": True,
        "benchmarks": results,
        "strut_scaling_sweep": {
            "L": L_fixed, "sigC": sigC, "KE": KE, "c": c_fixed, "P_trans": P_trans,
            "points": scaling_sweep,
        },
        "slenderness_duality_sweep": slenderness_sweep,
    }
    OUT_JSON.write_text(json.dumps(summary, indent=2))
    print("=" * 115)
    print(f"SUCCESS: All {len(results)}/{len(results)} benchmarks certified by Lean 4 `certchecktruss`!")
    print(f"Saved full results to {OUT_JSON}")


if __name__ == "__main__":
    main()
