"""
Symbolic and continuous-domain spectral verification driver for:
  "Rare-Gap Buckling in Intermittently Supported Members"

Modules:
  1. Exact SymPy symbolic verification (18 groups of symbolic checks, guarded
     by runtime checks rather than assert statements):
     - Continuous Winkler half-line K_inf, C_inf, C_min = 1/(B*beta) = (4/(B^3*k))^(1/4)
     - Finite Winkler segment [0, a]: K_free, K_clamp = R(alpha)*K_free,
       C_free, C_max(B, k, a), exact identity D_+(alpha) - D_-(alpha) = 2,
       det(M_0) = 4 B^2 beta^4 D_+ D_-, Krylov cyclic derivatives/Wronskians/adjugates,
       and small-alpha (explicit through O(alpha^5)) and large-alpha asymptotics
     - Exact 4x4 symplectic transfer matrix T_gap(g) with Mobius equivalence to Psi_g,
       and symplectic-form conservation for the support propagator T_supp(a)
     - Exact Hermite cubic energy and sum-of-squares identities for the single-cell bound
     - Exact scalar-equation elimination of the asymmetric 2x2 compliance buckling
       determinant, confirming sigma(q) = S - ((r^3+d^3)/3)*q^2 + (E^2/(2*pi))*q^3 + O(q^4)
       and exact coefficients s1 = 0, s2 = -(4*pi^2/3)*(r^3+d^3), s3 = -2*S*s2 + 4*pi^2*E^2
  2. Continuous-domain banded Hermite cubic (C^1) FEM & Riccati studies:
     - Explicit micro-gap coalescence regularization (G_COALESCE = 1e-4) applied
       identically to both the FEM mesh and finite-member Riccati predictor,
       plus an archived sensitivity check across all affected trials
     - Primary soft-pad regime (B=1, k=4, a=0.6, alpha=0.6, lam=0.4):
         * Adversarial Thompson-metric contraction bound check (cutoff d_T > 1e-13)
         * Stationary compliance law (M=200,000) with K=45 vs K=60 CRN sensitivity,
           10-block split-batch SE on plug-in p_misid, and independent N=10,000
           dependent Monte Carlo check (M=5000, depth 25)
         * Single-bay asymmetric O(G^-2) & O(G^-3) root-finding with first-root verification
         * One-realization FEM mesh-refinement check (observed refinement order)
         * Exhaustive two-sided discrete FEM midpoint-cut bracketing with signed margins
           before tolerance and measured banded eigenpair residuals
         * Global FEM Monte Carlo (M=1000 at N=200, 500; M=300 at N=1000) + archived ECDFs
         * Pairwise controlled K_G^{tail} OFF vs. ON ablation on all 109 discordant trials
           (N=200, 500), archiving full-precision load differences and local mode centers/masses
         * Concrete misidentification showcase (N=1000, Trial 253) + archived plotted mode arrays
     - Stronger-support native-K_N regime (B=1, k=4, a=1.5, alpha=1.5, lam=0.5):
         * Exhaustive discrete bracketing at theoretical depth K_N in {6, 7} + M=500 FEM MC
     - Archived 24-point alpha-sweep table of plug-in p_misid and Proposition 1 bounds

Outputs:
  code/verified_rare_gap_data.json
"""

from __future__ import annotations

import json
import math
import platform
import sys
import time
from pathlib import Path

import numpy as np
import scipy
import sympy as sp
from scipy.linalg import cholesky_banded, eigvalsh, solve_banded
from scipy.optimize import brentq
from scipy.sparse.linalg import LinearOperator, eigsh

# Explicit micro-gap coalescence threshold applied identically to BOTH FEM meshes
# and finite-member Riccati predictors so both solve the exact same geometry.
G_COALESCE = 1e-4


def check(cond: bool, msg: str) -> None:
    """Runtime verification guard (cannot be stripped by python -O)."""
    if not cond:
        raise RuntimeError(f"Verification check failed: {msg}")


def regularize_gaps(g_arr: np.ndarray, threshold: float = G_COALESCE) -> np.ndarray:
    """Coalesce vanishingly short micro-gaps (< threshold) to 0.0 identically."""
    return np.where(g_arr < threshold, 0.0, g_arr)


# =============================================================================
# MODULE 1: EXACT SYMPY SYMBOLIC VERIFICATION
# =============================================================================

def run_symbolic_verification() -> dict:
    t0 = time.perf_counter()
    B, k, beta, a, al, g, x, u = sp.symbols("B k beta a al g x u", positive=True)
    w0, th0 = sp.symbols("w0 th0", real=True)

    def exp_zero(expr) -> bool:
        return sp.simplify(sp.together(sp.expand(expr.rewrite(sp.exp)))) == 0

    # --- 1.1 Continuous Winkler half-line [0, infinity) ---
    c1, c2 = sp.symbols("c1 c2")
    v_inf = sp.exp(-beta * x) * (c1 * sp.cos(beta * x) + c2 * sp.sin(beta * x))
    sol_inf = sp.solve(
        [v_inf.subs(x, 0) - w0, sp.diff(v_inf, x).subs(x, 0) - th0],
        [c1, c2],
    )
    v_inf_s = v_inf.subs(sol_inf)
    F0_inf = sp.simplify(B * sp.diff(v_inf_s, x, 3).subs(x, 0))
    M0_inf = sp.simplify(-B * sp.diff(v_inf_s, x, 2).subs(x, 0))
    K_inf = sp.Matrix([
        [sp.diff(F0_inf, w0), sp.diff(F0_inf, th0)],
        [sp.diff(M0_inf, w0), sp.diff(M0_inf, th0)],
    ])
    C_inf = sp.simplify(K_inf.inv())
    energy_inf = sp.integrate(
        B * sp.diff(v_inf_s, x, 2) ** 2 + 4 * B * beta**4 * v_inf_s**2,
        (x, 0, sp.oo),
    )
    check(sp.simplify(energy_inf - (w0 * F0_inf + th0 * M0_inf)) == 0, "energy_inf")
    check(K_inf == sp.Matrix([[4 * B * beta**3, 2 * B * beta**2],
                              [2 * B * beta**2, 2 * B * beta]]), "K_inf")
    check(C_inf == sp.Matrix([[1 / (2 * B * beta**3), -1 / (2 * B * beta**2)],
                              [-1 / (2 * B * beta**2), 1 / (B * beta)]]), "C_inf")
    C_min_expr = sp.simplify(C_inf[1, 1])
    # Exact dimensional identity: 1/(B*beta) = (4/(B^3*k))^(1/4)
    C_min_Bk = sp.simplify(C_min_expr.subs(beta, (k / (4 * B)) ** sp.Rational(1, 4)))
    check(sp.simplify(C_min_Bk - (4 / (B**3 * k)) ** sp.Rational(1, 4)) == 0, "C_min_Bk")

    # --- 1.2 Finite Winkler segment [0, a] ---
    a1, a2, a3, a4 = sp.symbols("a1 a2 a3 a4")
    v_dim = (
        a1 * sp.cosh(u) * sp.cos(u)
        + a2 * sp.cosh(u) * sp.sin(u)
        + a3 * sp.sinh(u) * sp.cos(u)
        + a4 * sp.sinh(u) * sp.sin(u)
    )
    check(sp.simplify(sp.diff(v_dim, u, 4) + 4 * v_dim) == 0, "pad_ode")

    sol_f = sp.solve(
        [
            v_dim.subs(u, 0) - w0,
            sp.diff(v_dim, u).subs(u, 0) - th0,
            sp.diff(v_dim, u, 2).subs(u, al),
            sp.diff(v_dim, u, 3).subs(u, al),
        ],
        [a1, a2, a3, a4],
    )
    vf = v_dim.subs(sol_f)
    Kf_dim = sp.Matrix([
        [sp.diff(sp.diff(vf, u, 3).subs(u, 0), w0), sp.diff(sp.diff(vf, u, 3).subs(u, 0), th0)],
        [sp.diff(-sp.diff(vf, u, 2).subs(u, 0), w0), sp.diff(-sp.diff(vf, u, 2).subs(u, 0), th0)],
    ])

    sol_c = sp.solve(
        [
            v_dim.subs(u, 0) - w0,
            sp.diff(v_dim, u).subs(u, 0) - th0,
            v_dim.subs(u, al),
            sp.diff(v_dim, u).subs(u, al),
        ],
        [a1, a2, a3, a4],
    )
    vc = v_dim.subs(sol_c)
    Kc_dim = sp.Matrix([
        [sp.diff(sp.diff(vc, u, 3).subs(u, 0), w0), sp.diff(sp.diff(vc, u, 3).subs(u, 0), th0)],
        [sp.diff(-sp.diff(vc, u, 2).subs(u, 0), w0), sp.diff(-sp.diff(vc, u, 2).subs(u, 0), th0)],
    ])

    D_plus = sp.cosh(al) ** 2 + sp.cos(al) ** 2
    D_minus = sp.sinh(al) ** 2 - sp.sin(al) ** 2
    check(exp_zero(D_plus - D_minus - 2), "D_plus_minus_D_minus")

    M0_dim = sp.Matrix([
        [2 * (sp.sinh(2 * al) + sp.sin(2 * al)), 2 * (sp.sinh(al) ** 2 + sp.sin(al) ** 2)],
        [2 * (sp.sinh(al) ** 2 + sp.sin(al) ** 2), sp.sinh(2 * al) - sp.sin(2 * al)],
    ])
    for i in range(2):
        for j in range(2):
            check(exp_zero(Kf_dim[i, j] - M0_dim[i, j] / D_plus), f"Kf_{i}{j}")
            check(exp_zero(Kc_dim[i, j] - M0_dim[i, j] / D_minus), f"Kc_{i}{j}")
    check(exp_zero(M0_dim.det() - 4 * D_plus * D_minus), "det_M0")

    Cf_dim = sp.Matrix([
        [sp.sinh(2 * al) - sp.sin(2 * al), -2 * (sp.sinh(al) ** 2 + sp.sin(al) ** 2)],
        [-2 * (sp.sinh(al) ** 2 + sp.sin(al) ** 2), 2 * (sp.sinh(2 * al) + sp.sin(2 * al))],
    ]) / (4 * D_minus)
    prod_fc = (M0_dim / D_plus) * Cf_dim - sp.eye(2)
    for i in range(2):
        for j in range(2):
            check(exp_zero(prod_fc[i, j]), f"Cf_inv_{i}{j}")

    C_max_dim = (sp.sinh(2 * al) + sp.sin(2 * al)) / (2 * D_minus)
    # Explicitly test series through O(al^5) (verifying 0*al^2 + 0*al^3 + 0*al^4!)
    ser_small = sp.series(C_max_dim, al, 0, 5).removeO()
    check(sp.simplify(ser_small - (3 / al**3 + sp.Rational(13, 35) * al)) == 0, "C_max_small_alpha_O5")
    check(sp.limit(C_max_dim, al, sp.oo) == 1, "C_max_large_alpha")

    # Reversed-coordinate Krylov-basis proof of Lemma 2.2 (z = beta*(a - y))
    z_var = sp.Symbol("z_var", real=True)
    phi1 = sp.cosh(z_var) * sp.cos(z_var)
    phi2 = sp.Rational(1, 2) * (sp.cosh(z_var) * sp.sin(z_var) + sp.sinh(z_var) * sp.cos(z_var))
    phi3 = sp.Rational(1, 2) * sp.sinh(z_var) * sp.sin(z_var)
    phi4 = sp.Rational(1, 4) * (sp.cosh(z_var) * sp.sin(z_var) - sp.sinh(z_var) * sp.cos(z_var))
    check(exp_zero(sp.diff(phi4, z_var) - phi3), "krylov_d4")
    check(exp_zero(sp.diff(phi3, z_var) - phi2), "krylov_d3")
    check(exp_zero(sp.diff(phi2, z_var) - phi1), "krylov_d2")
    check(exp_zero(sp.diff(phi1, z_var) + 4 * phi4), "krylov_d1")
    Qf = sp.Matrix([[phi1, phi2], [-sp.diff(phi1, z_var), -sp.diff(phi2, z_var)]]).subs(z_var, al)
    Ff = sp.Matrix([[-sp.diff(phi1, z_var, 3), -sp.diff(phi2, z_var, 3)],
                    [-sp.diff(phi1, z_var, 2), -sp.diff(phi2, z_var, 2)]]).subs(z_var, al)
    Qc = sp.Matrix([[phi3, phi4], [-sp.diff(phi3, z_var), -sp.diff(phi4, z_var)]]).subs(z_var, al)
    Fc = sp.Matrix([[-sp.diff(phi3, z_var, 3), -sp.diff(phi4, z_var, 3)],
                    [-sp.diff(phi3, z_var, 2), -sp.diff(phi4, z_var, 2)]]).subs(z_var, al)
    check(exp_zero(Qf.det() + D_plus / 2), "det_Qf")
    check(exp_zero(Qc.det() + D_minus / 8), "det_Qc")
    Nf = Ff * Qf.adjugate()
    Nc = Fc * Qc.adjugate()
    for i in range(2):
        for j in range(2):
            check(exp_zero(Nf[i, j] + M0_dim[i, j] / 2), f"Nf_{i}{j}")
            check(exp_zero(Nc[i, j] + M0_dim[i, j] / 8), f"Nc_{i}{j}")

    # --- 1.3 Exact 4x4 symplectic transfer matrices ---
    J4 = sp.Matrix([
        [0, 0, 1, 0],
        [0, 0, 0, 1],
        [-1, 0, 0, 0],
        [0, -1, 0, 0],
    ])
    Sg = sp.Matrix([[1, 0], [-g, 1]])
    Dg = sp.Matrix([[g**3 / 3, -g**2 / 2], [-g**2 / 2, g]]) / B
    T_gap_R_to_L = sp.BlockMatrix([
        [Sg.T, Dg * Sg.inv()],
        [sp.zeros(2, 2), Sg.inv()],
    ]).as_explicit()
    check(sp.simplify(T_gap_R_to_L.T * J4 * T_gap_R_to_L - J4) == sp.zeros(4, 4), "T_gap_symplectic")

    r11, r12, r22 = sp.symbols("r11 r12 r22", real=True)
    CR = sp.Matrix([[r11, r12], [r12, r22]])
    q0_mob = (T_gap_R_to_L[:2, :2] * CR + T_gap_R_to_L[:2, 2:]) * (T_gap_R_to_L[2:, 2:]).inv()
    check(sp.simplify(q0_mob - (Sg.T * CR * Sg + Dg)) == sp.zeros(2, 2), "T_gap_mobius")

    basis = [
        sp.cosh(u) * sp.cos(u),
        sp.cosh(u) * sp.sin(u),
        sp.sinh(u) * sp.cos(u),
        sp.sinh(u) * sp.sin(u),
    ]
    Phi_u = sp.Matrix([
        [b for b in basis],
        [sp.diff(b, u) for b in basis],
        [sp.diff(b, u, 3) for b in basis],
        [-sp.diff(b, u, 2) for b in basis],
    ])
    W_0 = sp.simplify(Phi_u.subs(u, 0).T * J4 * Phi_u.subs(u, 0))
    W_al = Phi_u.subs(u, al).T * J4 * Phi_u.subs(u, al)
    for i in range(4):
        for j in range(4):
            check(exp_zero(W_al[i, j] - W_0[i, j]), f"T_supp_symp_{i}{j}")

    # --- 1.4 Exact Hermite cubic energy identities ---
    t, s_avg, thg = sp.symbols("t s_avg thg", real=True)
    wg = w0 + g * s_avg
    h_poly = (
        w0 * (1 - 3 * t**2 + 2 * t**3)
        + wg * (3 * t**2 - 2 * t**3)
        + g * th0 * (t - 2 * t**2 + t**3)
        + g * thg * (-t**2 + t**3)
    )
    hp2 = sp.simplify(sp.integrate(sp.diff(h_poly, t) ** 2, (t, 0, 1)) / g)
    hpp2 = sp.simplify(sp.integrate(sp.diff(h_poly, t, 2) ** 2, (t, 0, 1)) / g**3)
    check(sp.simplify(hpp2 - (3 * (2 * s_avg - th0 - thg) ** 2 + (th0 - thg) ** 2) / g) == 0, "hermite_hpp2")
    sos_gap = sp.simplify(
        g * (sp.Rational(3, 2) * s_avg**2 + sp.Rational(1, 2) * (th0**2 + thg**2))
        - hp2
        - g * (
            3 * (s_avg + th0) ** 2
            + 3 * (s_avg + thg) ** 2
            + 3 * s_avg**2
            + 7 * (th0**2 + thg**2)
            + (th0 + thg) ** 2
        ) / 30
    )
    check(sos_gap == 0, "hermite_sos")

    # --- 1.5 Exact scalar-equation elimination of single-bay buckling determinant ---
    G, q, z, sigma = sp.symbols("G q z sigma", real=True)
    c11m, c12m, c22m = sp.symbols("c11m c12m c22m", real=True)
    c11p, c12p, c22p = sp.symbols("c11p c12p c22p", real=True)
    r_sym, d_sym, u_sym, v_sym = B * c22m, B * c22p, B * c12m, B * c12p
    S_sym = r_sym + d_sym
    E_sym = u_sym - v_sym + (r_sym**2 - d_sym**2) / 2

    # Substitute q*G = 2*pi - z => cos(q*G) = cos(z), sin(q*G) = -sin(z)
    cz, sz = sp.cos(z), sp.sin(z)
    M_char_z = sp.Matrix([
        [1, B * c11m * q**2, 1 - u_sym * q**2, 0],
        [0, u_sym * q**2 - 1, -r_sym * q**2, -q],
        [1, G - B * c11p * q**2, (1 - v_sym * q**2) * cz, -(1 - v_sym * q**2) * sz],
        [0, 1 - v_sym * q**2, q * sz - d_sym * q**2 * cz, q * cz + d_sym * q**2 * sz],
    ])
    detM_z = sp.simplify(M_char_z.det())

    H_expr = 1 - v_sym * q**2 - (1 - u_sym * q**2) * (cz + d_sym * q * sz)
    W_expr = (1 - v_sym * q**2) * (cz + r_sym * q * sz) - (1 - u_sym * q**2)
    D_expr = q * G + (1 - u_sym * q**2) * (1 - v_sym * q**2) * sz - B * (c11m + c11p) * q**3
    check(sp.simplify(detM_z + q * (D_expr * ((1 - r_sym * d_sym * q**2) * sz - S_sym * q * cz) - H_expr * W_expr)) == 0, "detM_elim")

    # Analytic scalar function Phi(sigma, q) with z = q*sigma and q*G = 2*pi - q*sigma
    D_sig = 2 * sp.pi - q * sigma + (1 - u_sym * q**2) * (1 - v_sym * q**2) * sp.sin(q * sigma) - B * (c11m + c11p) * q**3
    Phi_scalar = (
        (1 - r_sym * d_sym * q**2) * sp.sin(q * sigma)
        - S_sym * q * sp.cos(q * sigma)
        - H_expr.subs(z, q * sigma) * W_expr.subs(z, q * sigma) / D_sig
    ) / q
    ser_Phi = sp.series(Phi_scalar, q, 0, 5).removeO()
    check(sp.simplify(sp.expand(ser_Phi).coeff(q, 0) - (sigma - S_sym)) == 0, "Phi_q0")
    check(sp.simplify(sp.diff(sp.expand(ser_Phi).coeff(q, 0), sigma) - 1) == 0, "dPhi_dsigma_q0")

    # Solve Phi(sigma(q), q) = 0 to O(q^4)
    p1, p2, p3 = sp.symbols("p1 p2 p3")
    sig_q = S_sym + p1 * q + p2 * q**2 + p3 * q**3
    ser_root = sp.expand(sp.series(Phi_scalar.subs(sigma, sig_q), q, 0, 4).removeO())
    sol_p = {}
    for ord_q, var in [(1, p1), (2, p2), (3, p3)]:
        eq_q = sp.simplify(ser_root.coeff(q, ord_q).subs(sol_p))
        sol_p[var] = sp.simplify(sp.solve(eq_q, var)[0])

    check(sol_p[p1] == 0, "p1_zero")
    check(sp.simplify(sol_p[p2] + (r_sym**3 + d_sym**3) / 3) == 0, "p2_exact")
    check(sp.simplify(sol_p[p3] - E_sym**2 / (2 * sp.pi)) == 0, "p3_exact")

    # Substitute q = 2*pi / (G + sigma) into sigma(q) -> exact s0, s1, s2, s3!
    s0_sym = S_sym
    s1_sym = sp.Integer(0)
    s2_sym = sp.simplify(4 * sp.pi**2 * sol_p[p2])
    s3_sym = sp.simplify(-2 * S_sym * s2_sym + 8 * sp.pi**3 * sol_p[p3])
    check(sp.simplify(s2_sym + sp.Rational(4, 3) * sp.pi**2 * (r_sym**3 + d_sym**3)) == 0, "s2_exact")
    check(sp.simplify(s3_sym - (-2 * S_sym * s2_sym + 4 * sp.pi**2 * E_sym**2)) == 0, "s3_exact")

    # Cross-check against direct expansion in invG = 1/G through O(G^-3)
    invG = sp.Symbol("invG", positive=True)
    sig_G = s0_sym + s2_sym * invG**2 + s3_sym * invG**3
    q_G_ser = sp.series(2 * sp.pi * invG / (1 + sig_G * invG), invG, 0, 5).removeO()
    Phi_G = sp.series(ser_Phi.subs([(sigma, sig_G), (q, q_G_ser)]), invG, 0, 4).removeO()
    check(sp.simplify(Phi_G) == 0, "Phi_invG_check")

    elapsed = time.perf_counter() - t0
    verified_identities = {
        "winkler_half_line_energy_identity": {
            "passed": True,
            "expression": "E_{[0,inf)}(v_inf) - (w0*F0 + th0*M0) == 0",
        },
        "K_inf_and_C_inf_exact": {
            "passed": True,
            "expression": "K_inf = [[4*B*beta^3, 2*B*beta^2], [2*B*beta^2, 2*B*beta]], C_inf = K_inf^{-1}",
        },
        "C_min_dimensional_identity": {
            "passed": True,
            "expression": "(C_inf)_{22} = 1/(B*beta) = (4/(B^3*k))^(1/4)",
        },
        "pad_ode_basis_check": {
            "passed": True,
            "expression": "d^4/du^4 v_dim + 4*v_dim == 0",
        },
        "D_plus_minus_D_minus_eq_2": {
            "passed": True,
            "expression": "(cosh^2(al)+cos^2(al)) - (sinh^2(al)-sin^2(al)) == 2",
        },
        "K_free_and_K_clamped_exact": {
            "passed": True,
            "expression": "K_free = M_0/D_+, K_clamped = M_0/D_- = R(al)*K_free",
        },
        "det_M0_exact": {
            "passed": True,
            "expression": "det(M_0_dim) == 4*D_+*D_-",
        },
        "C_free_inverse_identity": {
            "passed": True,
            "expression": "(M_0_dim/D_+)*C_free_dim == I_2",
        },
        "C_max_small_and_large_alpha_limits": {
            "passed": True,
            "expression": "B*beta*C_max = 3/al^3 + (13/35)*al + O(al^5) (al->0+), lim_{al->inf} B*beta*C_max == 1",
        },
        "krylov_cyclic_derivatives": {
            "passed": True,
            "expression": "phi4'=phi3, phi3'=phi2, phi2'=phi1, phi1'=-4*phi4",
        },
        "krylov_wronskians_and_adjugates": {
            "passed": True,
            "expression": "det(Qf)=-D_+/2, det(Qc)=-D_-/8, Ff*adj(Qf)=-M0_dim/2, Fc*adj(Qc)=-M0_dim/8",
        },
        "T_gap_symplectic_and_Psi_g_equivalence": {
            "passed": True,
            "expression": "T_gap^T*J_4*T_gap == J_4 and Mobius(T_gap, C_R) == S_g^T*C_R*S_g + D_g",
        },
        "T_supp_symplectic": {
            "passed": True,
            "expression": "Phi(al)^T*J_4*Phi(al) == Phi(0)^T*J_4*Phi(0)",
        },
        "hermite_curvature_and_sos_identities": {
            "passed": True,
            "expression": "||h''||^2 and 3/2*s^2 + 1/2*(th0^2+thg^2) - ||h'||^2/g == SOS/30",
        },
        "single_bay_scalar_det_elimination": {
            "passed": True,
            "expression": "det(M_char(q)) + q*(D*((1-r*d*q^2)*sin(z) - S*q*cos(z)) - H*W) == 0",
        },
        "Phi_analytic_leading_terms": {
            "passed": True,
            "expression": "Phi(sigma, 0) == sigma - S and dPhi/dsigma(sigma, 0) == 1",
        },
        "implicit_series_p1_p2_p3": {
            "passed": True,
            "expression": "p1 == 0, p2 == -(r^3+d^3)/3, p3 == E^2/(2*pi)",
        },
        "single_bay_coefficients_s1_s2_s3_and_invG_check": {
            "passed": True,
            "expression": "s1==0, s2=-4*pi^2*(r^3+d^3)/3, s3=-2*S*s2+4*pi^2*E^2, Phi(sigma(1/G), q(1/G))=O(G^-4)",
        },
    }
    return {
        "all_symbolic_assertions_passed": True,
        "n_verified_identities": len(verified_identities),
        "verified_identities": verified_identities,
        "elapsed_seconds": round(elapsed, 3),
        "C_min_formula": "1/(B*beta) = (4/(B**3*k))**(1/4)",
        "C_max_formula": "(sinh(2*alpha) + sin(2*alpha)) / (2*B*beta*(sinh(alpha)**2 - sin(alpha)**2))",
        "C_max_small_alpha_series": "3/(B*beta*alpha**3) + 13*alpha/(35*B*beta) + O(alpha**5) = 12/(k*a**3) + ...",
        "K_clamp_to_K_free_exact_ratio": "R(alpha) = (cosh(alpha)**2 + cos(alpha)**2) / (sinh(alpha)**2 - sin(alpha)**2) = 1 + 2 / (sinh(alpha)**2 - sin(alpha)**2)",
        "D_plus_minus_D_minus": 2,
        "krylov_basis_lemma_verified": True,
        "symplectic_transfer_verified": True,
        "hermite_sos_verified": True,
        "scalar_equation_elimination_verified": True,
        "single_bay_asymptotics": {
            "sigma_of_q": "S - ((r^3 + d^3)/3)*q^2 + (E^2/(2*pi))*q^3 + O(q^4), E = gamma_m - gamma_p + (r^2 - d^2)/2",
            "s0": "r + d = B*(c22m + c22p)",
            "s1": "0",
            "s2": "-4*pi^2*(r^3 + d^3)/3 = -4*pi^2*B^3*(c22m^3 + c22p^3)/3",
            "s3": "-2*S*s2 + 4*pi^2*E^2 = (8*pi^2/3)*(r+d)*(r^3+d^3) + 4*pi^2*(gamma_m - gamma_p + (r^2 - d^2)/2)^2",
            "dPhi_dsigma_at_q0": "1",
        },
    }


# =============================================================================
# MODULE 2: EXACT RICCATI & CONTINUOUS-DOMAIN BANDED HERMITE CUBIC FEM SOLVER
# =============================================================================

def winkler_4x4_K(B: float, k: float, a: float) -> np.ndarray:
    """Exact 4x4 stiffness matrix of a Winkler beam segment [0, a], DOFs [w0, th0, wa, tha]."""
    beta = (k / (4.0 * B)) ** 0.25
    al = beta * a

    def eval_basis(u_val: float):
        ch, sh, c, s = np.cosh(u_val), np.sinh(u_val), np.cos(u_val), np.sin(u_val)
        v = np.array([ch * c, ch * s, sh * c, sh * s])
        v1 = np.array([sh * c - ch * s, sh * s + ch * c, ch * c - sh * s, ch * s + sh * c])
        v2 = np.array([-2 * sh * s, 2 * sh * c, -2 * ch * s, 2 * ch * c])
        v3 = np.array([
            -2 * (ch * s + sh * c),
            2 * (ch * c - sh * s),
            -2 * (sh * s + ch * c),
            2 * (sh * c - ch * s),
        ])
        return v, v1, v2, v3

    v0, v10, v20, v30 = eval_basis(0.0)
    va, v1a, v2a, v3a = eval_basis(al)
    Phi = np.vstack([v0, beta * v10, va, beta * v1a])
    Fmat = np.vstack([
        B * beta**3 * v30,
        -B * beta**2 * v20,
        -B * beta**3 * v3a,
        B * beta**2 * v2a,
    ])
    K = Fmat @ np.linalg.inv(Phi)
    return 0.5 * (K + K.T)


def riccati_half_member_C(
    gaps_seq: np.ndarray, A: np.ndarray, B12: np.ndarray,
    D: np.ndarray, B: float, init_K: np.ndarray,
) -> np.ndarray:
    """Compute 2x2 compliance matrix from a finite outward gap sequence [g_1, ..., g_K]."""
    K = init_K.copy()
    for g in gaps_seq[::-1]:
        C = np.linalg.inv(K)
        S = np.array([[1.0, 0.0], [-g, 1.0]])
        Dg = np.array([[g**3 / 3.0, -g**2 / 2.0], [-g**2 / 2.0, g]]) / B
        K_mid = np.linalg.inv(S.T @ C @ S + Dg)
        K = A - B12 @ np.linalg.solve(D + K_mid, B12.T)
    return np.linalg.inv(K)


def compute_all_bay_compliances(
    gaps: np.ndarray, a: float, B: float, k: float,
    bc_outer: str = "clamped",
) -> tuple[np.ndarray, np.ndarray]:
    """Compute left and right outward rotational compliances (C^-, C^+) for every bay i=0..N-1."""
    N = len(gaps)
    K4 = winkler_4x4_K(B, k, a)
    A, B12, D = K4[:2, :2], K4[:2, 2:], K4[2:, 2:]
    beta = (k / (4.0 * B)) ** 0.25
    K_init = A.copy() if bc_outer == "clamped" else np.array(
        [[4 * B * beta**3, 2 * B * beta**2], [2 * B * beta**2, 2 * B * beta]]
    )

    C_minus = np.empty(N)
    K_cur = K_init.copy()
    for i in range(N):
        C_cur = np.linalg.inv(K_cur)
        C_minus[i] = C_cur[1, 1]
        g = gaps[i]
        S = np.array([[1.0, 0.0], [-g, 1.0]])
        Dg = np.array([[g**3 / 3.0, -g**2 / 2.0], [-g**2 / 2.0, g]]) / B
        K_mid = np.linalg.inv(S.T @ C_cur @ S + Dg)
        K_cur = A - B12 @ np.linalg.solve(D + K_mid, B12.T)

    C_plus = np.empty(N)
    K_cur = K_init.copy()
    for i in range(N - 1, -1, -1):
        C_cur = np.linalg.inv(K_cur)
        C_plus[i] = C_cur[1, 1]
        g = gaps[i]
        S = np.array([[1.0, 0.0], [-g, 1.0]])
        Dg = np.array([[g**3 / 3.0, -g**2 / 2.0], [-g**2 / 2.0, g]]) / B
        K_mid = np.linalg.inv(S.T @ C_cur @ S + Dg)
        K_cur = A - B12 @ np.linalg.solve(D + K_mid, B12.T)

    return C_minus, C_plus


def sample_stationary_C_paired_K(
    B: float, k: float, a: float, lam: float, M_samp: int,
    K_short: int, K_long: int, rng: np.random.Generator,
) -> tuple[np.ndarray, np.ndarray]:
    """Paired common-random-numbers stationary sampling comparing truncation depth K_short vs K_long.
    Draws K_long gaps g_1, ..., g_{K_long} per sample; C_long applies g_{K_long}..g_1 to K_inf,
    while C_short applies g_{K_short}..g_1 (the exact same inner gaps!) to K_inf."""
    K4 = winkler_4x4_K(B, k, a)
    A, B12, D = K4[:2, :2], K4[:2, 2:], K4[2:, 2:]
    beta = (k / (4.0 * B)) ** 0.25
    K_inf = np.array([[4 * B * beta**3, 2 * B * beta**2],
                      [2 * B * beta**2, 2 * B * beta]])
    C_inf = np.linalg.inv(K_inf)
    b00, b01, b10, b11 = B12[0, 0], B12[0, 1], B12[1, 0], B12[1, 1]

    def step_vec(C_arr: np.ndarray, g: np.ndarray) -> np.ndarray:
        c11, c12, c22 = C_arr[:, 0, 0], C_arr[:, 0, 1], C_arr[:, 1, 1]
        m11 = c11 - 2 * g * c12 + g**2 * c22 + g**3 / (3 * B)
        m12 = c12 - g * c22 - g**2 / (2 * B)
        m22 = c22 + g / B
        det_m = m11 * m22 - m12**2
        k11, k12, k22 = m22 / det_m, -m12 / det_m, m11 / det_m
        d11, d12, d22 = D[0, 0] + k11, D[0, 1] + k12, D[1, 1] + k22
        det_d = d11 * d22 - d12**2
        i11, i12, i22 = d22 / det_d, -d12 / det_d, d11 / det_d
        t00 = b00 * i11 + b01 * i12
        t01 = b00 * i12 + b01 * i22
        t10 = b10 * i11 + b11 * i12
        t11 = b10 * i12 + b11 * i22
        kn11 = A[0, 0] - (t00 * b00 + t01 * b01)
        kn12 = A[0, 1] - (t00 * b10 + t01 * b11)
        kn22 = A[1, 1] - (t10 * b10 + t11 * b11)
        det_kn = kn11 * kn22 - kn12**2
        out = np.empty_like(C_arr)
        out[:, 0, 0] = kn22 / det_kn
        out[:, 0, 1] = -kn12 / det_kn
        out[:, 1, 0] = -kn12 / det_kn
        out[:, 1, 1] = kn11 / det_kn
        return out

    C_long = np.broadcast_to(C_inf, (M_samp, 2, 2)).copy()
    # First (K_long - K_short) outer gaps only affect C_long
    for _ in range(K_long - K_short):
        g = rng.exponential(1.0 / lam, size=M_samp)
        C_long = step_vec(C_long, g)
    # Last K_short inner gaps are IDENTICAL for both C_short and C_long!
    C_short = np.broadcast_to(C_inf, (M_samp, 2, 2)).copy()
    for _ in range(K_short):
        g = rng.exponential(1.0 / lam, size=M_samp)
        C_long = step_vec(C_long, g)
        C_short = step_vec(C_short, g)
    return C_short[:, 1, 1], C_long[:, 1, 1]


def plugin_misid_from_C(Cs: np.ndarray, lam: float, B: float) -> tuple[float, float]:
    """Compute plug-in Poisson misidentification estimate from stationary C samples,
    plus split-half (10-fold) standard error."""
    half = len(Cs) // 2
    T_full = lam * B * (Cs[:half] + Cs[half : 2 * half])

    def eval_plugin(T_arr: np.ndarray) -> float:
        Ts = np.sort(T_arr)
        m = len(Ts)
        exp_T = np.exp(Ts)
        suf_exp = np.cumsum(exp_T[::-1])[::-1] - exp_T
        suf_cnt = np.arange(m - 1, -1, -1, dtype=np.float64)
        inner = (np.exp(-Ts) * suf_exp - suf_cnt) / m
        return 1.0 - float(np.mean(1.0 / (1.0 + inner)))

    p_est = eval_plugin(T_full)
    # 10-block split-batch SE
    n_blocks = 10
    bs = len(T_full) // n_blocks
    block_vals = [eval_plugin(T_full[b * bs : (b + 1) * bs]) for b in range(n_blocks)]
    p_se = float(np.std(block_vals, ddof=1) / math.sqrt(n_blocks))
    return p_est, p_se


def solve_fem_banded(
    gaps: np.ndarray, a: float, B: float, k: float,
    n_supp: int = 2, h_gap_max: float = 0.6, bc: str = "clamped",
    left_half: bool = False, right_half: bool = False,
    central_bay_only_load: int | None = None,
    return_residual: bool = False,
    return_mode: bool = False,
    g_coalesce: float = G_COALESCE,
) -> tuple:
    """Solve lowest Euler buckling load P_1 and bay slope-mass fractions using
    exact banded Cholesky shift-invert on C^1 Hermite cubic Euler-Bernoulli FEM.
    Gaps strictly below g_coalesce are coalesced to zero length (merging adjacent pads);
    callers apply the identical threshold via regularize_gaps() to the Riccati predictor.
    Uses a deterministic eigsh starting vector v0 = sin(1..n) for full reproducibility."""
    N = len(gaps)
    hs_list = []
    ks_list = []
    load_mask_list = []
    bay_elem_ranges = []
    elem_idx = 0
    for i in range(N + 1):
        is_half = (i == 0 and left_half) or (i == N and right_half)
        supp_len = 0.5 * a if is_half else a
        ns = max(1, n_supp // 2) if is_half else n_supp
        hs_list.append(np.full(ns, supp_len / ns))
        ks_list.append(np.full(ns, k))
        load_mask_list.append(np.full(ns, 1.0 if central_bay_only_load is None else 0.0))
        elem_idx += ns
        if i < N:
            g = float(gaps[i])
            if g < g_coalesce:
                bay_elem_ranges.append((elem_idx, elem_idx))
            else:
                ng = max(1, int(math.ceil(g / h_gap_max)))
                start_e = elem_idx
                hs_list.append(np.full(ng, g / ng))
                ks_list.append(np.zeros(ng))
                is_loaded_bay = (central_bay_only_load is None) or (i == central_bay_only_load)
                load_mask_list.append(np.full(ng, 1.0 if is_loaded_bay else 0.0))
                elem_idx += ng
                bay_elem_ranges.append((start_e, elem_idx))

    h = np.concatenate(hs_list)
    ks = np.concatenate(ks_list)
    load_mask = np.concatenate(load_mask_list)
    ne = len(h)
    ndof = 2 * (ne + 1)

    h2 = h * h
    h3 = h2 * h
    c_b = B / h3
    c_w = ks * h / 420.0
    c_g_all = 1.0 / (30.0 * h)
    c_g = load_mask * c_g_all

    Kb_ab = np.zeros((4, ndof))
    Gb_ab = np.zeros((4, ndof))

    e0 = 2 * np.arange(ne)
    e1 = e0 + 1
    e2 = e0 + 2
    e3 = e0 + 3

    np.add.at(Kb_ab[0], e0, 12 * c_b + 156 * c_w)
    np.add.at(Kb_ab[0], e1, 4 * h2 * c_b + 4 * h2 * c_w)
    np.add.at(Kb_ab[0], e2, 12 * c_b + 156 * c_w)
    np.add.at(Kb_ab[0], e3, 4 * h2 * c_b + 4 * h2 * c_w)

    np.add.at(Gb_ab[0], e0, 36 * c_g)
    np.add.at(Gb_ab[0], e1, 4 * h2 * c_g)
    np.add.at(Gb_ab[0], e2, 36 * c_g)
    np.add.at(Gb_ab[0], e3, 4 * h2 * c_g)

    np.add.at(Kb_ab[1], e0, 6 * h * c_b + 22 * h * c_w)
    np.add.at(Kb_ab[1], e1, -6 * h * c_b + 13 * h * c_w)
    np.add.at(Kb_ab[1], e2, -6 * h * c_b - 22 * h * c_w)

    np.add.at(Gb_ab[1], e0, 3 * h * c_g)
    np.add.at(Gb_ab[1], e1, -3 * h * c_g)
    np.add.at(Gb_ab[1], e2, -3 * h * c_g)

    np.add.at(Kb_ab[2], e0, -12 * c_b + 54 * c_w)
    np.add.at(Kb_ab[2], e1, 2 * h2 * c_b - 3 * h2 * c_w)

    np.add.at(Gb_ab[2], e0, -36 * c_g)
    np.add.at(Gb_ab[2], e1, -h2 * c_g)

    np.add.at(Kb_ab[3], e0, 6 * h * c_b - 13 * h * c_w)
    np.add.at(Gb_ab[3], e0, 3 * h * c_g)

    if bc == "clamped":
        n = ndof - 4
        K_ab = Kb_ab[:, 2 : ndof - 2].copy()
        G_ab = Gb_ab[:, 2 : ndof - 2].copy()
        K_ab[1, -1:] = 0.0
        K_ab[2, -2:] = 0.0
        K_ab[3, -3:] = 0.0
        G_ab[1, -1:] = 0.0
        G_ab[2, -2:] = 0.0
        G_ab[3, -3:] = 0.0
    elif bc == "free":
        n = ndof
        K_ab = Kb_ab
        G_ab = Gb_ab
    else:
        raise ValueError(f"Unknown bc={bc}")

    L_ab = cholesky_banded(K_ab, lower=True)
    LT_ab = np.zeros_like(L_ab)
    LT_ab[3, :] = L_ab[0, :]
    LT_ab[2, 1:] = L_ab[1, :-1]
    LT_ab[1, 2:] = L_ab[2, :-2]
    LT_ab[0, 3:] = L_ab[3, :-3]

    def sym_banded_matvec(M_ab, v):
        out = M_ab[0] * v
        out[1:] += M_ab[1, :-1] * v[:-1]
        out[:-1] += M_ab[1, :-1] * v[1:]
        out[2:] += M_ab[2, :-2] * v[:-2]
        out[:-2] += M_ab[2, :-2] * v[2:]
        out[3:] += M_ab[3, :-3] * v[:-3]
        out[:-3] += M_ab[3, :-3] * v[3:]
        return out

    def op_matvec(y):
        xv = solve_banded((0, 3), LT_ab, y, check_finite=False)
        gx = sym_banded_matvec(G_ab, xv)
        return solve_banded((3, 0), L_ab, gx, check_finite=False)

    op = LinearOperator((n, n), matvec=op_matvec, dtype=np.float64)
    v0_det = np.sin(np.arange(1, n + 1, dtype=np.float64))
    vals, vecs = eigsh(op, k=1, which="LA", tol=1e-12, v0=v0_det)
    P1 = 1.0 / float(vals[0])
    u_red = solve_banded((0, 3), LT_ab, vecs[:, 0], check_finite=False)

    u_full = np.zeros(ndof)
    if bc == "clamped":
        u_full[2:-2] = u_red
    else:
        u_full[:] = u_red

    u0, u1, u2, u3 = u_full[e0], u_full[e1], u_full[e2], u_full[e3]
    elem_slope_E = c_g_all * (
        36 * (u0 - u2) ** 2
        + 6 * h * (u0 - u2) * (u1 + u3)
        + 4 * h2 * (u1**2 + u3**2)
        - 2 * h2 * u1 * u3
    )
    tot_slope_E = float(np.sum(elem_slope_E))
    bay_fracs = np.array([
        float(np.sum(elem_slope_E[s:e])) / tot_slope_E for s, e in bay_elem_ranges
    ])

    out = [P1, bay_fracs]
    if return_residual:
        ku = sym_banded_matvec(K_ab, u_red)
        gu = sym_banded_matvec(G_ab, u_red)
        rel_res = float(np.linalg.norm(ku - P1 * gu) / max(1e-30, np.linalg.norm(ku)))
        out.append(rel_res)
    if return_mode:
        u_norm = u_full / math.sqrt(tot_slope_E)
        w_nodes = u_norm[0::2]
        if abs(np.min(w_nodes)) > abs(np.max(w_nodes)):
            u_norm = -u_norm
        x_nodes = np.concatenate([[0.0], np.cumsum(h)])
        out.extend([x_nodes, u_norm])
    return tuple(out)


def solve_single_cell_exact_dense(
    g: float, a: float, B: float, k: float, n_supp: int = 2, h_gap_max: float = 0.5,
    g_coalesce: float = G_COALESCE,
) -> float:
    """Solve discrete free-free single-bay cell D_g (outer half-pads of length a/2)
    via dense LAPACK generalized eigenvalue solver eigvalsh (eigenvalue only; no residual)."""
    ns = max(1, n_supp // 2)
    h_list = [np.full(ns, 0.5 * a / ns)]
    k_list = [np.full(ns, k)]
    if g >= g_coalesce:
        ng = max(1, int(math.ceil(g / h_gap_max)))
        h_list.append(np.full(ng, g / ng))
        k_list.append(np.zeros(ng))
    h_list.append(np.full(ns, 0.5 * a / ns))
    k_list.append(np.full(ns, k))
    h = np.concatenate(h_list)
    ks = np.concatenate(k_list)
    ne = len(h)
    ndof = 2 * (ne + 1)
    K = np.zeros((ndof, ndof))
    G = np.zeros((ndof, ndof))
    for e in range(ne):
        he = h[e]
        ke = ks[e]
        i = 2 * e
        cb = B / (he**3)
        cw = ke * he / 420.0
        cg = 1.0 / (30.0 * he)
        h2 = he * he
        Ke = cb * np.array([
            [12.0, 6.0 * he, -12.0, 6.0 * he],
            [6.0 * he, 4.0 * h2, -6.0 * he, 2.0 * h2],
            [-12.0, -6.0 * he, 12.0, -6.0 * he],
            [6.0 * he, 2.0 * h2, -6.0 * he, 4.0 * h2],
        ]) + cw * np.array([
            [156.0, 22.0 * he, 54.0, -13.0 * he],
            [22.0 * he, 4.0 * h2, 13.0 * he, -3.0 * h2],
            [54.0, 13.0 * he, 156.0, -22.0 * he],
            [-13.0 * he, -3.0 * h2, -22.0 * he, 4.0 * h2],
        ])
        Ge = cg * np.array([
            [36.0, 3.0 * he, -36.0, 3.0 * he],
            [3.0 * he, 4.0 * h2, -3.0 * he, -h2],
            [-36.0, -3.0 * he, 36.0, -3.0 * he],
            [3.0 * he, -h2, -3.0 * he, 4.0 * h2],
        ])
        K[i : i + 4, i : i + 4] += Ke
        G[i : i + 4, i : i + 4] += Ge
    mu_max = float(eigvalsh(G, K, subset_by_index=[ndof - 1, ndof - 1])[0])
    return 1.0 / mu_max


def solve_global_free_cut_lower_bound(
    g_arr: np.ndarray, contender_centers: list[int], K_blk: int,
    a: float, B: float, k: float, n_supp: int = 2, h_gap_max: float = 0.5,
    g_coalesce: float = G_COALESCE,
) -> tuple[float, float, float]:
    """Compute an EXHAUSTIVE discrete global free-cut lower bound P_free_glob^h <= P_N^h
    over every piece of the disjoint midpoint-cut partition of the clamped member Omega_N.
    Exhaustive uncovered single-bay cells use eigvalsh (eigenvalue only); banded residuals
    are measured on all selected contender blocks and the minimizing-cell banded cross-check.
    Returns (P_free_glob, P_free_primary_block, max_measured_banded_residual)."""
    N = len(g_arr)
    selected = []
    covered = np.zeros(N, dtype=bool)
    for c in contender_centers:
        if K_blk <= c <= N - 1 - K_blk:
            if not np.any(covered[c - K_blk : c + K_blk + 1]):
                selected.append(c)
                covered[c - K_blk : c + K_blk + 1] = True

    block_Ps = []
    max_res = 0.0
    for c in selected:
        sub_g = g_arr[c - K_blk : c + K_blk + 1]
        P_b, _, res_b = solve_fem_banded(
            sub_g, a, B, k, n_supp=n_supp, h_gap_max=h_gap_max,
            bc="free", left_half=True, right_half=True,
            return_residual=True, g_coalesce=g_coalesce,
        )
        block_Ps.append(P_b)
        max_res = max(max_res, res_b)

    P_primary = block_Ps[0]
    P_min = min(block_Ps)

    # Outer boundary half-supports [0, a/2] (clamped at outer end, free at midpoint cut):
    P_bdry_cf_lb = math.pi**2 * B / (a**2)
    P_min = min(P_min, P_bdry_cf_lb)

    # Exhaustively evaluate EVERY uncovered single-bay cell D_{G_r}
    uncovered_g = g_arr[~covered]
    if len(uncovered_g) > 0:
        min_cell_P = float("inf")
        min_cell_g = None
        for g_val in uncovered_g:
            P_cell = solve_single_cell_exact_dense(
                float(g_val), a, B, k, n_supp=n_supp, h_gap_max=h_gap_max,
                g_coalesce=g_coalesce,
            )
            if P_cell < min_cell_P:
                min_cell_P = P_cell
                min_cell_g = float(g_val)
        P_cell_chk, _, res_c = solve_fem_banded(
            np.array([min_cell_g]), a, B, k, n_supp=n_supp, h_gap_max=h_gap_max,
            bc="free", left_half=True, right_half=True,
            return_residual=True, g_coalesce=g_coalesce,
        )
        check(abs(P_cell_chk - min_cell_P) <= 1e-11 * max(1.0, min_cell_P), "dense_vs_banded_cell")
        P_min = min(P_min, min_cell_P)
        max_res = max(max_res, res_c)

    return P_min, P_primary, max_res


def verify_single_bay_first_root(w: float, G: float, B: float, Cm: np.ndarray, Cp: np.ndarray) -> bool:
    """Numerically identify w as the first positive root (< 2*pi/G) via a float64
    condensed 4x4 boundary-trace quadratic-form inertia check of K_gap(q) + blkdiag(K^-, K^+)
    at w_lo = w*(1 - 1e-5) and w_hi = min(w*(1 + 1e-5), 0.5*(w + 2*pi/G))."""
    if not (0.0 < w < 2.0 * math.pi / G):
        return False
    Km = np.linalg.inv(Cm)
    Kp = np.linalg.inv(Cp)
    K_ext = np.zeros((4, 4))
    K_ext[:2, :2] = Km
    K_ext[2:, 2:] = Kp

    def n_neg(q: float) -> int:
        cq, sq = math.cos(q * G), math.sin(q * G)
        # Traces: [u(0), -u'(0), u(G), u'(G)] for u(x) = b0 + b1*x + b2*cos(qx) + b3*sin(qx)
        Q = np.array([
            [1.0, 0.0, 1.0, 0.0],
            [0.0, -1.0, 0.0, -q],
            [1.0, G, cq, sq],
            [0.0, 1.0, -q * sq, q * cq],
        ])
        # Gap boundary energy variation: [+V, +B*u''(0), -V, +B*u''(G)] with V = B*q^2*b1
        F = np.array([
            [0.0, B * q**2, 0.0, 0.0],
            [0.0, 0.0, -B * q**2, 0.0],
            [0.0, -B * q**2, 0.0, 0.0],
            [0.0, 0.0, -B * q**2 * cq, -B * q**2 * sq],
        ])
        K_gap = F @ np.linalg.inv(Q)
        check(
            float(np.max(np.abs(K_gap - K_gap.T))) <= 1e-10 * max(1.0, float(np.max(np.abs(K_gap)))),
            "condensed_K_gap_symmetry",
        )
        M = 0.5 * (K_gap + K_gap.T) + K_ext
        evs = np.linalg.eigvalsh(M)
        return int(np.sum(evs < 0.0))

    w_lo = w * (1.0 - 1e-5)
    w_hi = min(w * (1.0 + 1e-5), 0.5 * (w + 2.0 * math.pi / G))
    return (n_neg(w_lo) == 0) and (n_neg(w_hi) == 1)


def exact_single_bay_omega(
    G: float, B: float, Cm: np.ndarray, Cp: np.ndarray, verify_first: bool = True,
) -> float:
    """Smallest positive root omega = sqrt(P/B) of det M_char(omega) = 0,
    with optional float64 4x4 condensed-form inertia check for first-root identification."""
    c11m, c12m, c22m = Cm[0, 0], Cm[0, 1], Cm[1, 1]
    c11p, c12p, c22p = Cp[0, 0], Cp[0, 1], Cp[1, 1]

    def det_fn(w: float) -> float:
        cw, sw = math.cos(w * G), math.sin(w * G)
        M = np.array([
            [1.0, B * c11m * w**2, 1.0 - B * c12m * w**2, 0.0],
            [0.0, B * c12m * w**2 - 1.0, -B * c22m * w**2, -w],
            [1.0, G - B * c11p * w**2, (1.0 - B * c12p * w**2) * cw, (1.0 - B * c12p * w**2) * sw],
            [0.0, 1.0 - B * c12p * w**2, -w * sw - B * c22p * w**2 * cw, w * cw - B * c22p * w**2 * sw],
        ])
        return float(np.linalg.det(M))

    s0 = B * (c22m + c22p)
    lo = 2.0 * math.pi / (G + s0 + 5.0)
    hi = min(2.0 * math.pi / G - 1e-12, 2.0 * math.pi / max(0.5 * G, G + s0 - 2.0))
    w_root = float(brentq(det_fn, lo, hi, xtol=1e-14, rtol=1e-14))
    if verify_first:
        check(verify_single_bay_first_root(w_root, G, B, Cm, Cp), f"first_root_cert_G={G}")
    return w_root


def eval_hermite_window(x_nodes: np.ndarray, u_norm: np.ndarray, x_lo: float, x_hi: float):
    """Evaluate C^1 Hermite cubic u(x) and slope density |u'(x)|^2 on [x_lo, x_hi]."""
    xs_out, us_out, up2_out = [], [], []
    ne = len(x_nodes) - 1
    for e in range(ne):
        xa, xb = x_nodes[e], x_nodes[e + 1]
        if xb < x_lo or xa > x_hi:
            continue
        h = xb - xa
        w0, th0 = u_norm[2 * e], u_norm[2 * e + 1]
        w1, th1 = u_norm[2 * e + 2], u_norm[2 * e + 3]
        t = np.linspace(0.0, 1.0, 5)
        x_loc = xa + h * t
        H00 = 1 - 3 * t**2 + 2 * t**3
        H10 = t - 2 * t**2 + t**3
        H01 = 3 * t**2 - 2 * t**3
        H11 = -t**2 + t**3
        dH00 = (-6 * t + 6 * t**2) / h
        dH10 = 1 - 4 * t + 3 * t**2
        dH01 = (6 * t - 6 * t**2) / h
        dH11 = -2 * t + 3 * t**2
        u_loc = H00 * w0 + h * H10 * th0 + H01 * w1 + h * H11 * th1
        up_loc = dH00 * w0 + dH10 * th0 + dH01 * w1 + dH11 * th1
        xs_out.append(x_loc)
        us_out.append(u_loc)
        up2_out.append(up_loc**2)
    return np.concatenate(xs_out), np.concatenate(us_out), np.concatenate(up2_out)


def ks_distance(samples: np.ndarray, cdf_func) -> float:
    xs = np.sort(samples)
    n = len(xs)
    cdf_vals = cdf_func(xs)
    emp_hi = np.arange(1, n + 1) / n
    emp_lo = np.arange(0, n) / n
    return float(max(np.max(np.abs(emp_hi - cdf_vals)), np.max(np.abs(emp_lo - cdf_vals))))


def run_numerical_verification() -> dict:
    # =========================================================================
    # PRIMARY REGIME: B=1, k=4 => beta=1, a=0.6 (alpha=0.6), lam=0.4
    # =========================================================================
    B = 1.0
    k = 4.0
    beta = (k / (4.0 * B)) ** 0.25
    a = 0.6
    alpha = beta * a
    lam = 0.4

    K4 = winkler_4x4_K(B, k, a)
    A, B12, D = K4[:2, :2], K4[:2, 2:], K4[2:, 2:]
    K_free = A - B12 @ np.linalg.solve(D, B12.T)
    C_free = np.linalg.inv(K_free)
    K_inf = np.array([[4 * B * beta**3, 2 * B * beta**2],
                      [2 * B * beta**2, 2 * B * beta]])
    C_min = 1.0 / (B * beta)
    C_max = float(C_free[1, 1])
    R_alpha = float((math.cosh(alpha) ** 2 + math.cos(alpha) ** 2)
                    / (math.sinh(alpha) ** 2 - math.sin(alpha) ** 2))
    theta_alpha = 1.0 - 1.0 / R_alpha
    rho_alpha = math.log(R_alpha - 1.0 + 1.0 / R_alpha) / math.log(R_alpha)
    eta_alpha = -math.log(rho_alpha)

    # --- 2.1 Adversarial Thompson-metric contraction verification ---
    def dT(X: np.ndarray, Y: np.ndarray) -> float:
        evs = eigvalsh(X, Y)
        return float(max(abs(math.log(evs[0])), abs(math.log(evs[-1]))))

    contraction_checks = []
    for g_label, g_seq in [
        ("zero_gaps", np.zeros(12)),
        ("short_gaps_0.5", np.full(12, 0.5)),
        ("mean_gaps_2.5", np.full(12, 2.5)),
        ("large_gaps_10.0", np.full(12, 10.0)),
        ("alternating_0_10", np.array([0.0, 10.0] * 6)),
    ]:
        Kc = A.copy()
        Kf = K_free.copy()
        d_list = [dT(Kc, Kf)]
        c_diff_list = [float(np.linalg.inv(Kf)[1, 1] - np.linalg.inv(Kc)[1, 1])]
        for g_val in g_seq:
            for idx, K_curr in enumerate([Kc, Kf]):
                C_curr = np.linalg.inv(K_curr)
                S_g = np.array([[1.0, 0.0], [-g_val, 1.0]])
                Dg = np.array([[g_val**3 / 3.0, -g_val**2 / 2.0],
                               [-g_val**2 / 2.0, g_val]]) / B
                K_mid = np.linalg.inv(S_g.T @ C_curr @ S_g + Dg)
                K_next = A - B12 @ np.linalg.solve(D + K_mid, B12.T)
                if idx == 0:
                    Kc = K_next
                else:
                    Kf = K_next
            d_list.append(dT(Kc, Kf))
            c_diff_list.append(float(np.linalg.inv(Kf)[1, 1] - np.linalg.inv(Kc)[1, 1]))
        ratios = [d_list[m] / d_list[m - 1] for m in range(1, len(d_list)) if d_list[m - 1] > 1e-13]
        check(max(ratios) <= rho_alpha + 1e-12, f"contraction_ratio_{g_label}")
        contraction_checks.append({
            "regime": g_label,
            "step_ratio_dT_cutoff": 1e-13,
            "dT_K1": d_list[0],
            "dT_K5": d_list[4],
            "dT_K10": d_list[9],
            "C_diff_K10": c_diff_list[9],
            "max_step_ratio": max(ratios),
            "bound_rho": rho_alpha,
            "bound_satisfied": bool(max(ratios) <= rho_alpha + 1e-12),
        })

    # --- 2.2 Stationary compliance law with K=45 vs K=60 paired truncation sensitivity ---
    rng_stat = np.random.default_rng(202601)
    Cs_45, Cs_60 = sample_stationary_C_paired_K(B, k, a, lam, M_samp=200_000, K_short=45, K_long=60, rng=rng_stat)
    Cs = Cs_60
    check(float(np.min(Cs)) >= C_min - 1e-12, "stationary_C_lower_bound")
    check(float(np.max(Cs)) <= C_max + 1e-12, "stationary_C_upper_bound")

    M_C_45 = float(np.mean(np.exp(lam * B * Cs_45)))
    M_C_hat = float(np.mean(np.exp(lam * B * Cs_60)))
    M_C_se = float(np.std(np.exp(lam * B * Cs_60), ddof=1) / math.sqrt(len(Cs_60)))
    shift_hat = 2.0 * math.log(M_C_hat)

    p_misid_45, _ = plugin_misid_from_C(Cs_45, lam, B)
    p_misid_plugin, p_misid_plugin_se = plugin_misid_from_C(Cs_60, lam, B)
    trunc_sens = {
        "K_short": 45,
        "K_long": 60,
        "max_abs_C_diff": float(np.max(np.abs(Cs_60 - Cs_45))),
        "abs_E_C_diff": float(abs(np.mean(Cs_60) - np.mean(Cs_45))),
        "abs_M_C_diff": float(abs(M_C_hat - M_C_45)),
        "abs_p_misid_diff": float(abs(p_misid_plugin - p_misid_45)),
    }

    # Independent finite-N=10000 Monte Carlo verification of p_misid on actual dependent L_i
    def C_2free_vec(g_vec: np.ndarray) -> np.ndarray:
        c11, c12, c22 = C_free[0, 0], C_free[0, 1], C_free[1, 1]
        m11 = c11 - 2 * g_vec * c12 + g_vec**2 * c22 + g_vec**3 / (3 * B)
        m12 = c12 - g_vec * c22 - g_vec**2 / (2 * B)
        m22 = c22 + g_vec / B
        det_m = m11 * m22 - m12**2
        k11, k12, k22 = m22 / det_m, -m12 / det_m, m11 / det_m
        d11, d12, d22 = D[0, 0] + k11, D[0, 1] + k12, D[1, 1] + k22
        det_d = d11 * d22 - d12**2
        i11, i12, i22 = d22 / det_d, -d12 / det_d, d11 / det_d
        b00, b01, b10, b11 = B12[0, 0], B12[0, 1], B12[1, 0], B12[1, 1]
        t00 = b00 * i11 + b01 * i12
        t01 = b00 * i12 + b01 * i22
        t10 = b10 * i11 + b11 * i12
        t11 = b10 * i12 + b11 * i22
        kn11 = A[0, 0] - (t00 * b00 + t01 * b01)
        kn12 = A[0, 1] - (t00 * b10 + t01 * b11)
        kn22 = A[1, 1] - (t10 * b10 + t11 * b11)
        det_kn = kn11 * kn22 - kn12**2
        return kn11 / det_kn

    rng_mc_mis = np.random.default_rng(202602)
    misid_N10000_hits = 0
    M_mis_trials = 5000
    N_large = 10_000
    K_loc = 25
    for _ in range(M_mis_trials):
        g_pad = rng_mc_mis.exponential(1.0 / lam, size=N_large + 2 * K_loc)
        g_trial = g_pad[K_loc : K_loc + N_large]
        g_max = float(np.max(g_trial))
        j_star = int(np.argmax(g_trial))
        L_ub = g_trial + B * (
            C_2free_vec(g_pad[K_loc - 1 : K_loc + N_large - 1])
            + C_2free_vec(g_pad[K_loc + 1 : K_loc + N_large + 1])
        )
        cand_idx = np.where(L_ub >= g_max + 2.0 * B * C_min)[0]
        best_L = -1.0
        i_star = -1
        for idx in cand_idx:
            p_idx = int(idx) + K_loc
            g_l = g_pad[p_idx - K_loc : p_idx][::-1]
            g_r = g_pad[p_idx + 1 : p_idx + 1 + K_loc]
            Cm_i = riccati_half_member_C(g_l, A, B12, D, B, K_inf)[1, 1]
            Cp_i = riccati_half_member_C(g_r, A, B12, D, B, K_inf)[1, 1]
            L_i = float(g_trial[idx]) + B * (Cm_i + Cp_i)
            if L_i > best_L:
                best_L = L_i
                i_star = int(idx)
        if i_star != j_star:
            misid_N10000_hits += 1
    p_misid_N10000 = misid_N10000_hits / M_mis_trials
    p_misid_N10000_se = math.sqrt(p_misid_N10000 * (1.0 - p_misid_N10000) / M_mis_trials)
    print(
        f"  [2.2] Stationary C done: M_C={M_C_hat:.6f}, max|C60-C45|={trunc_sens['max_abs_C_diff']:.2e}, "
        f"p_plugin={p_misid_plugin:.5f}+/-{p_misid_plugin_se:.5f}, p_N10000={p_misid_N10000:.5f}+/-{p_misid_N10000_se:.5f}",
        flush=True,
    )

    # --- 2.3 Single-bay asymmetric O(G^-2) & O(G^-3) verification (export Cm, Cp, s0, s2, s3) ---
    Cm_asym = riccati_half_member_C(np.array([0.4, 1.2, 0.3, 2.0, 0.8]), A, B12, D, B, K_inf)
    Cp_asym = riccati_half_member_C(np.array([4.5, 2.8, 1.5, 0.9, 3.1]), A, B12, D, B, K_inf)
    r_v, d_v = B * float(Cm_asym[1, 1]), B * float(Cp_asym[1, 1])
    u_v, v_v = B * float(Cm_asym[0, 1]), B * float(Cp_asym[0, 1])
    S_v = r_v + d_v
    E_v = u_v - v_v + 0.5 * (r_v**2 - d_v**2)
    s0_val = S_v
    s2_val = -(4.0 * math.pi**2 / 3.0) * (r_v**3 + d_v**3)
    s3_val = -2.0 * S_v * s2_val + 4.0 * math.pi**2 * (E_v**2)

    single_bay_rows = []
    for G_val in [10.0, 20.0, 40.0, 80.0, 160.0, 320.0]:
        w_ex = exact_single_bay_omega(G_val, B, Cm_asym, Cp_asym)
        L_ex = 2.0 * math.pi / w_ex
        err_0 = L_ex - (G_val + s0_val)
        err_2 = L_ex - (G_val + s0_val + s2_val / G_val**2)
        err_3 = L_ex - (G_val + s0_val + s2_val / G_val**2 + s3_val / G_val**3)
        single_bay_rows.append({
            "G": G_val,
            "L_eff_exact": L_ex,
            "err_order0": err_0,
            "G2_times_err0": G_val**2 * err_0,
            "err_after_s2": err_2,
            "G3_times_err_after_s2": G_val**3 * err_2,
            "err_after_s3": err_3,
            "G4_times_err_after_s3": G_val**4 * err_3,
        })
    single_bay_block = {
        "Cm_asym": Cm_asym.tolist(),
        "Cp_asym": Cp_asym.tolist(),
        "s0_theory": s0_val,
        "s1_theory": 0.0,
        "s2_theory": s2_val,
        "s3_theory": s3_val,
        "E_asymmetry_invariant": E_v,
        "all_first_roots_passed_condensed_inertia_check": True,
        "convergence_rows": single_bay_rows,
    }

    # Track every realization across all 5 FEM RNG streams containing a gap < G_COALESCE
    micro_gap_cases: dict[str, list] = {
        "fem_mesh_refinement": [],
        "soft_bracketing": [],
        "soft_mc": [],
        "strong_bracketing": [],
        "strong_mc": [],
    }
    figure3_ecdf_data: dict[str, list[float]] = {}

    # --- 2.4 FEM Mesh-Refinement Convergence Check (N=200) ---
    rng_ref = np.random.default_rng(202603)
    gaps_ref_raw = rng_ref.exponential(1.0 / lam, size=200)
    gaps_ref = regularize_gaps(gaps_ref_raw)
    Cm_ref, Cp_ref = compute_all_bay_compliances(gaps_ref, a, B, k, bc_outer="clamped")
    L_ref = gaps_ref + B * (Cm_ref + Cp_ref)
    i_fin_ref = int(np.argmax(L_ref))
    j_star_ref = int(np.argmax(gaps_ref))
    mesh_refinement = []
    for level, (ns, hg) in enumerate([(1, 1.2), (2, 0.6), (4, 0.3), (8, 0.15)]):
        P_val, fracs_val, rel_res = solve_fem_banded(
            gaps_ref, a, B, k, n_supp=ns, h_gap_max=hg, bc="clamped", return_residual=True
        )
        argmax_bay = int(np.argmax(fracs_val))
        mesh_refinement.append({
            "level": level,
            "n_supp": ns,
            "h_gap_max": hg,
            "P1": P_val,
            "L_eff": 2.0 * math.pi * math.sqrt(B / P_val),
            "argmax_bay_index_0based": argmax_bay,
            "i_fin_star_index_0based": i_fin_ref,
            "argmax_matches_i_fin_star": bool(argmax_bay == i_fin_ref),
            "top_bay_energy_frac": float(np.max(fracs_val)),
            "predicted_bay_energy_frac": float(fracs_val[i_fin_ref]),
            "rel_eigenresidual": rel_res,
        })
    if np.any(gaps_ref_raw < G_COALESCE):
        micro_gap_cases["fem_mesh_refinement"].append({
            "N": 200, "trial": 0, "g_raw": gaps_ref_raw.copy(),
            "P1_reg": mesh_refinement[1]["P1"], "fem_bay_reg": mesh_refinement[1]["argmax_bay_index_0based"],
            "i_star_reg": i_fin_ref, "j_star_reg": j_star_ref, "L_max_reg": float(L_ref[i_fin_ref]),
        })
    P_finest = mesh_refinement[-1]["P1"]
    for row in mesh_refinement[:-1]:
        row["rel_err_vs_finest"] = abs(row["P1"] - P_finest) / P_finest
    mesh_refinement[-1]["rel_err_vs_finest"] = 0.0
    fem_order_01 = math.log2(mesh_refinement[0]["rel_err_vs_finest"] / mesh_refinement[1]["rel_err_vs_finest"])
    fem_order_12 = math.log2(mesh_refinement[1]["rel_err_vs_finest"] / mesh_refinement[2]["rel_err_vs_finest"])

    # --- 2.5 True Two-Sided Global Clamped/Free Midpoint-Cut Bracketing (alpha=0.6) ---
    rng_brk = np.random.default_rng(202604)
    bracketing_scaling = []
    for N_val in [50, 100, 200, 500, 1000]:
        K_blk = 4 if N_val <= 100 else 5
        K_N_asymptotic = int(math.ceil((3.0 / eta_alpha) * math.log(math.log(N_val))))
        n_trials = 50
        local_p_gaps = []
        global_p_gaps = []
        lower_margins = []
        upper_margins = []
        p_pred_errs = []
        leff_errs = []
        mode_fracs = []
        p_pred_errs_elig = []
        mode_fracs_elig = []
        two_sided_global_ok = 0
        strict_zero_tol_ok = 0
        eligible = 0
        max_res_glob = 0.0
        max_res_clamp = 0.0
        max_res_free = 0.0
        for t_idx in range(n_trials):
            g_raw = rng_brk.exponential(1.0 / lam, size=N_val)
            g_arr = regularize_gaps(g_raw)
            C_m, C_p = compute_all_bay_compliances(g_arr, a, B, k, bc_outer="clamped")
            L_arr = g_arr + B * (C_m + C_p)
            order = np.argsort(L_arr)[::-1]
            i_star = int(order[0])
            j_star_brk = int(np.argmax(g_arr))

            P_glob, fracs, res_g = solve_fem_banded(
                g_arr, a, B, k, n_supp=2, h_gap_max=0.5, bc="clamped", return_residual=True
            )
            fem_bay_brk = int(np.argmax(fracs))
            max_res_glob = max(max_res_glob, res_g)
            mode_fracs.append(float(fracs[i_star]))
            L_glob = 2.0 * math.pi * math.sqrt(B / P_glob)
            leff_errs.append(abs(L_glob - float(L_arr[i_star])))
            P_pred = 4.0 * math.pi**2 * B / (float(L_arr[i_star]) ** 2)
            p_pred_errs.append(abs(P_glob - P_pred))

            if K_blk <= i_star <= N_val - 1 - K_blk:
                eligible += 1
                p_pred_errs_elig.append(abs(P_glob - P_pred))
                mode_fracs_elig.append(float(fracs[i_star]))
                sub_gaps = g_arr[i_star - K_blk : i_star + K_blk + 1]
                P_blk_c, _, res_c = solve_fem_banded(
                    sub_gaps, a, B, k, n_supp=2, h_gap_max=0.5,
                    bc="clamped", left_half=True, right_half=True, return_residual=True,
                )
                max_res_clamp = max(max_res_clamp, res_c)
                # Build disjoint contender centers: top bays within 9.0 of L_max^{fin}
                top_centers = [int(idx) for idx in order[:25] if L_arr[idx] >= L_arr[i_star] - 9.0]
                P_free_glob, P_blk_f, res_f = solve_global_free_cut_lower_bound(
                    g_arr, top_centers, K_blk, a, B, k, n_supp=2, h_gap_max=0.5
                )
                max_res_free = max(max_res_free, res_f)
                local_p_gaps.append(P_blk_c - P_blk_f)
                global_p_gaps.append(P_blk_c - P_free_glob)
                lo_m = P_glob - P_free_glob
                up_m = P_blk_c - P_glob
                lower_margins.append(lo_m)
                upper_margins.append(up_m)
                if lo_m >= 0.0 and up_m >= 0.0:
                    strict_zero_tol_ok += 1
                if lo_m >= -1e-11 and up_m >= -1e-11:
                    two_sided_global_ok += 1
                if np.any(g_raw < G_COALESCE):
                    micro_gap_cases["soft_bracketing"].append({
                        "N": N_val, "trial": t_idx, "K_blk": K_blk, "g_raw": g_raw.copy(),
                        "P_glob_reg": P_glob, "fem_bay_reg": fem_bay_brk,
                        "P_blk_c_reg": P_blk_c, "P_free_glob_reg": P_free_glob,
                        "P_blk_f_reg": P_blk_f, "i_star_reg": i_star, "j_star_reg": j_star_brk,
                        "L_max_reg": float(L_arr[i_star]),
                    })
            elif np.any(g_raw < G_COALESCE):
                micro_gap_cases["soft_bracketing"].append({
                    "N": N_val, "trial": t_idx, "K_blk": K_blk, "g_raw": g_raw.copy(),
                    "P_glob_reg": P_glob, "fem_bay_reg": fem_bay_brk,
                    "P_blk_c_reg": None, "P_free_glob_reg": None,
                    "P_blk_f_reg": None, "i_star_reg": i_star, "j_star_reg": j_star_brk,
                    "L_max_reg": float(L_arr[i_star]),
                })

        check(two_sided_global_ok == eligible, f"soft_bracket_tol_1e11_N={N_val}")

        logN = math.log(N_val)
        med_loc = float(np.median(local_p_gaps))
        med_glob = float(np.median(global_p_gaps))
        bracketing_scaling.append({
            "N": N_val,
            "K_block_practical": K_blk,
            "K_N_asymptotic_proof_bound": K_N_asymptotic,
            "n_trials": n_trials,
            "eligible_interior": eligible,
            "strict_zero_tol_hold_count": strict_zero_tol_ok,
            "two_sided_global_bracket_hold_rate": two_sided_global_ok / max(1, eligible),
            "min_signed_lower_margin_Pglob_minus_Pfreeglob": float(np.min(lower_margins)),
            "min_signed_upper_margin_Pclamp_minus_Pglob": float(np.min(upper_margins)),
            "min_signed_local_margin_Pclamp_minus_Pfree": float(np.min(local_p_gaps)),
            "max_eigenresidual_global_solves": max_res_glob,
            "max_eigenresidual_local_clamp_solves": max_res_clamp,
            "max_eigenresidual_free_cut_solves": max_res_free,
            "median_local_P_clamp_minus_P_free": med_loc,
            "median_global_P_clamp_minus_P_free_glob": med_glob,
            "median_local_gap_times_logN4": med_loc * (logN**4),
            "median_global_gap_times_logN4": med_glob * (logN**4),
            "median_abs_Leff_err": float(np.median(leff_errs)),
            "median_abs_P_pred_err": float(np.median(p_pred_errs)),
            "median_abs_P_pred_err_eligible": float(np.median(p_pred_errs_elig)),
            "mean_winning_bay_energy_frac": float(np.mean(mode_fracs)),
            "median_winning_bay_energy_frac": float(np.median(mode_fracs)),
            "median_winning_bay_energy_frac_eligible": float(np.median(mode_fracs_elig)),
        })
    print("  [2.5] Primary two-sided global bracketing done.", flush=True)

    # --- 2.6 Full Global FEM Monte Carlo + Discriminating Paired Mechanism Test ---
    gamma_EM = 0.5772156649015329
    q_levels = [0.10, 0.25, 0.50, 0.75, 0.90, 0.95]

    def gumbel_shifted_cdf(x_arr):
        return np.exp(-np.exp(-x_arr) * (M_C_hat**2))

    def gumbel_naive_cdf(x_arr):
        return np.exp(-np.exp(-x_arr))

    def gumbel_shifted_q(q):
        return -math.log(-math.log(q)) + shift_hat

    def gumbel_naive_q(q):
        return -math.log(-math.log(q))

    def get_2x2_C_for_bay(g_arr: np.ndarray, idx: int) -> tuple[np.ndarray, np.ndarray]:
        g_l = g_arr[:idx][::-1]
        g_r = g_arr[idx + 1 :]
        Cm_m = riccati_half_member_C(g_l[:25], A, B12, D, B, A if len(g_l) <= 25 else K_inf)
        Cp_m = riccati_half_member_C(g_r[:25], A, B12, D, B, A if len(g_r) <= 25 else K_inf)
        return Cm_m, Cp_m

    def get_local_block_P(
        g_arr: np.ndarray, idx: int, K_tail: int = 8,
        load_tails: bool = True, n_supp: int = 4, h_gap_max: float = 0.25,
    ) -> tuple[float, int, float, float, int, int]:
        lo = max(0, idx - K_tail)
        hi = min(len(g_arr), idx + K_tail + 1)
        local_center = idx - lo
        P_loc, fracs_loc = solve_fem_banded(
            g_arr[lo:hi], a, B, k, n_supp=n_supp, h_gap_max=h_gap_max, bc="clamped",
            left_half=(lo > 0), right_half=(hi < len(g_arr)),
            central_bay_only_load=None if load_tails else local_center,
        )
        loc_arg = int(np.argmax(fracs_loc))
        return (
            P_loc,
            lo + loc_arg,
            float(fracs_loc[loc_arg]),
            float(fracs_loc[local_center]),
            lo,
            hi,
        )

    fem_mc_results = {}
    mechanism_audit = {}
    concrete_showcase = None
    figure4a_trial253_mode = None
    rng_mc = np.random.default_rng(202605)

    for N_val, M_runs in [(200, 1000), (500, 1000), (1000, 300)]:
        t_mc = time.perf_counter()
        Z_fem = np.empty(M_runs)
        Z_pred = np.empty(M_runs)
        win_fracs = np.empty(M_runs)
        misid_pred = 0
        misid_fem = 0
        fem_matches_Lstar = 0

        # Controlled same-block ablation & geometry audit on ALL discordant trials (fem_bay != i_star)
        disc_stats = {
            "refined_mesh": {"n_supp": 4, "h_gap_max": 0.25},
            "K_block": 8,
            "K_depth_static_Pbay": 25,
            "static_first_roots_inertia_checked_count": 0,
            "total_discordant_F_ne_L": 0,
            "persists_under_refined_global_FEM": 0,
            "explained_by_static_tail_P_bay": 0,
            "same_block_K8_unloaded_tails_recovers_F": 0,
            "same_block_K8_loaded_tails_recovers_F": 0,
            "same_block_switched_by_tail_loading_only": 0,
            "unexplained_after_loaded_tail_K8": 0,
            "adjacent_bay_pairs_abs_diff_1": 0,
            "overlapping_K8_block_pairs": 0,
            "boundary_touching_K8_pairs": 0,
            "disjoint_interior_K8_pairs": 0,
            "disjoint_interior_unloaded_recovers_F": 0,
            "disjoint_interior_loaded_recovers_F": 0,
            "disjoint_interior_switched_by_tail_loading_only": 0,
            "median_delta_L_eff_on_discordant": [],
            "unresolved_cases": [],
            "paired_records": [],
        }

        for m in range(M_runs):
            g_raw = rng_mc.exponential(1.0 / lam, size=N_val)
            g_arr = regularize_gaps(g_raw)
            C_m, C_p = compute_all_bay_compliances(g_arr, a, B, k, bc_outer="clamped")
            L_arr = g_arr + B * (C_m + C_p)
            i_star = int(np.argmax(L_arr))
            j_star = int(np.argmax(g_arr))

            P1, fracs = solve_fem_banded(g_arr, a, B, k, n_supp=2, h_gap_max=0.6, bc="clamped")
            fem_bay = int(np.argmax(fracs))

            if np.any(g_raw < G_COALESCE):
                micro_gap_cases["soft_mc"].append({
                    "N": N_val, "trial": m, "g_raw": g_raw.copy(),
                    "P1_reg": P1, "fem_bay_reg": fem_bay,
                    "i_star_reg": i_star, "j_star_reg": j_star,
                    "L_max_reg": float(L_arr[i_star]),
                    "is_discordant": bool(fem_bay != i_star),
                })

            Z_fem[m] = 2.0 * math.pi * lam * math.sqrt(B / P1) - math.log(N_val)
            Z_pred[m] = lam * float(L_arr[i_star]) - math.log(N_val)
            win_fracs[m] = float(fracs[i_star])

            if i_star != j_star:
                misid_pred += 1
            if fem_bay != j_star:
                misid_fem += 1
            if fem_bay == i_star:
                fem_matches_Lstar += 1
            elif N_val in (200, 500):
                # Controlled same-block pairwise ablation on EVERY discordant trial
                disc_stats["total_discordant_F_ne_L"] += 1
                disc_stats["median_delta_L_eff_on_discordant"].append(float(L_arr[i_star] - L_arr[fem_bay]))

                # Predictor A: refined global FEM (n_supp=4, h_gap=0.25)
                P_ref, fracs_ref = solve_fem_banded(g_arr, a, B, k, n_supp=4, h_gap_max=0.25, bc="clamped")
                fem_bay_ref = int(np.argmax(fracs_ref))
                ref_same = (fem_bay_ref == fem_bay)
                if ref_same:
                    disc_stats["persists_under_refined_global_FEM"] += 1

                # Predictor B: static-tail single-bay P_bay (depth-25 tails, condensed-inertia first-root check)
                Cm_L, Cp_L = get_2x2_C_for_bay(g_arr, i_star)
                Cm_F, Cp_F = get_2x2_C_for_bay(g_arr, fem_bay)
                w_L = exact_single_bay_omega(float(g_arr[i_star]), B, Cm_L, Cp_L, verify_first=True)
                w_F = exact_single_bay_omega(float(g_arr[fem_bay]), B, Cm_F, Cp_F, verify_first=True)
                disc_stats["static_first_roots_inertia_checked_count"] += 2
                P_stat_L = B * (w_L**2)
                P_stat_F = B * (w_F**2)
                if w_F < w_L:
                    disc_stats["explained_by_static_tail_P_bay"] += 1

                # Controlled same-block pair on EXACT SAME K=8 block, mesh (4, 0.25), and outer BCs:
                # B_unloaded: K_G^{tail} == 0 (axial load on central bay only)
                p_L_un, mode_L_un, mass_L_un, cmass_L_un, lo_L, hi_L = get_local_block_P(
                    g_arr, i_star, K_tail=8, load_tails=False, n_supp=4, h_gap_max=0.25
                )
                p_F_un, mode_F_un, mass_F_un, cmass_F_un, lo_F, hi_F = get_local_block_P(
                    g_arr, fem_bay, K_tail=8, load_tails=False, n_supp=4, h_gap_max=0.25
                )
                unloaded_recovers = (p_F_un < p_L_un)

                # B_loaded: K_G applied to central bay AND tails (reusing exact solver windows)
                p_L_lo, mode_L_lo, mass_L_lo, cmass_L_lo, lo_L2, hi_L2 = get_local_block_P(
                    g_arr, i_star, K_tail=8, load_tails=True, n_supp=4, h_gap_max=0.25
                )
                p_F_lo, mode_F_lo, mass_F_lo, cmass_F_lo, lo_F2, hi_F2 = get_local_block_P(
                    g_arr, fem_bay, K_tail=8, load_tails=True, n_supp=4, h_gap_max=0.25
                )
                check((lo_L, hi_L) == (lo_L2, hi_L2) and (lo_F, hi_F) == (lo_F2, hi_F2), "same_solver_windows")
                loaded_recovers = (p_F_lo < p_L_lo)

                # Derive geometry flags directly from the solver-returned windows [lo, hi)
                is_adj = (abs(fem_bay - i_star) == 1)
                is_overlap = (max(lo_F, lo_L) < min(hi_F, hi_L))
                is_bdry = (lo_F == 0 or hi_F == N_val or lo_L == 0 or hi_L == N_val)
                is_disjoint_int = (not is_overlap) and (not is_bdry)
                if is_adj:
                    disc_stats["adjacent_bay_pairs_abs_diff_1"] += 1
                if is_overlap:
                    disc_stats["overlapping_K8_block_pairs"] += 1
                if is_bdry:
                    disc_stats["boundary_touching_K8_pairs"] += 1
                if is_disjoint_int:
                    disc_stats["disjoint_interior_K8_pairs"] += 1

                if unloaded_recovers:
                    disc_stats["same_block_K8_unloaded_tails_recovers_F"] += 1
                if loaded_recovers:
                    disc_stats["same_block_K8_loaded_tails_recovers_F"] += 1
                    if not unloaded_recovers:
                        disc_stats["same_block_switched_by_tail_loading_only"] += 1
                else:
                    disc_stats["unexplained_after_loaded_tail_K8"] += 1
                    disc_stats["unresolved_cases"].append({
                        "trial_index": m,
                        "N": N_val,
                        "F_coarse": fem_bay,
                        "F_refined": fem_bay_ref,
                        "i_fin_star": i_star,
                        "abs_index_diff": abs(fem_bay - i_star),
                        "window_F": [lo_F, hi_F],
                        "window_L": [lo_L, hi_L],
                        "is_overlapping": is_overlap,
                        "is_boundary_touching": is_bdry,
                        "P_global_ref": P_ref,
                        "P_F_loaded": p_F_lo,
                        "P_L_loaded": p_L_lo,
                        "P_loaded_diff_F_minus_L": float(p_F_lo - p_L_lo),
                        "P_F_unloaded": p_F_un,
                        "P_L_unloaded": p_L_un,
                        "P_unloaded_diff_F_minus_L": float(p_F_un - p_L_un),
                        "loaded_F_mode_bay": mode_F_lo,
                        "loaded_F_mode_mass": mass_F_lo,
                        "loaded_F_center_mass": cmass_F_lo,
                        "loaded_L_mode_bay": mode_L_lo,
                        "loaded_L_mode_mass": mass_L_lo,
                        "loaded_L_center_mass": cmass_L_lo,
                        "unloaded_F_mode_bay": mode_F_un,
                        "unloaded_F_mode_mass": mass_F_un,
                        "unloaded_L_mode_bay": mode_L_un,
                        "unloaded_L_mode_mass": mass_L_un,
                        "frac_F_ref": float(fracs_ref[fem_bay]),
                        "frac_L_ref": float(fracs_ref[i_star]),
                    })

                if is_disjoint_int:
                    geom_tag = "disjoint_interior"
                    if unloaded_recovers:
                        disc_stats["disjoint_interior_unloaded_recovers_F"] += 1
                    if loaded_recovers:
                        disc_stats["disjoint_interior_loaded_recovers_F"] += 1
                        if not unloaded_recovers:
                            disc_stats["disjoint_interior_switched_by_tail_loading_only"] += 1
                elif is_overlap and is_bdry:
                    geom_tag = "overlapping_and_boundary_touching"
                elif is_overlap:
                    geom_tag = "overlapping"
                else:
                    geom_tag = "boundary_touching"

                disc_stats["paired_records"].append({
                    "trial_index": m,
                    "N": N_val,
                    "F_coarse": fem_bay,
                    "F_refined": fem_bay_ref,
                    "refined_index_same": bool(ref_same),
                    "i_fin_star": i_star,
                    "window_F": [lo_F, hi_F],
                    "window_L": [lo_L, hi_L],
                    "geometry": geom_tag,
                    "L_fin_diff": float(L_arr[i_star] - L_arr[fem_bay]),
                    "P_static_diff_F_minus_L": float(P_stat_F - P_stat_L),
                    "P_unloaded_diff_F_minus_L": float(p_F_un - p_L_un),
                    "P_loaded_diff_F_minus_L": float(p_F_lo - p_L_lo),
                    "unloaded_F_mode_bay": mode_F_un,
                    "unloaded_F_mode_mass": mass_F_un,
                    "unloaded_F_center_mass": cmass_F_un,
                    "unloaded_L_mode_bay": mode_L_un,
                    "unloaded_L_mode_mass": mass_L_un,
                    "unloaded_L_center_mass": cmass_L_un,
                    "loaded_F_mode_bay": mode_F_lo,
                    "loaded_F_mode_mass": mass_F_lo,
                    "loaded_F_center_mass": cmass_F_lo,
                    "loaded_L_mode_bay": mode_L_lo,
                    "loaded_L_mode_mass": mass_L_lo,
                    "loaded_L_center_mass": cmass_L_lo,
                    "unloaded_prefers_F": bool(unloaded_recovers),
                    "loaded_prefers_F": bool(loaded_recovers),
                    "switched_by_tail_loading": bool(loaded_recovers and not unloaded_recovers),
                })

            # Capture concrete showcase at N=500 or N=1000
            if (
                N_val in (500, 1000)
                and fem_bay == i_star
                and i_star != j_star
                and (g_arr[j_star] - g_arr[i_star]) > 0.35
                and fracs[i_star] > 0.95
                and fracs[j_star] < 0.01
                and 5 <= i_star <= N_val - 6
                and 5 <= j_star <= N_val - 6
                and (
                    concrete_showcase is None
                    or float(fracs[i_star]) > concrete_showcase["winning_bay_FEM_energy_frac_coarse"]
                )
            ):
                P1_hi, fracs_hi, res_hi, x_nodes_hi, u_norm_hi = solve_fem_banded(
                    g_arr, a, B, k, n_supp=4, h_gap_max=0.25, bc="clamped",
                    return_residual=True, return_mode=True,
                )
                # Build exact pad and bay coordinates and archive evaluated Hermite mode windows
                pad_starts = np.empty(N_val + 1)
                bay_starts = np.empty(N_val)
                bay_ends = np.empty(N_val)
                x_cur = 0.0
                for b_idx in range(N_val):
                    pad_starts[b_idx] = x_cur
                    x_cur += a
                    bay_starts[b_idx] = x_cur
                    x_cur += float(g_arr[b_idx])
                    bay_ends[b_idx] = x_cur
                pad_starts[N_val] = x_cur

                xc_win = 0.5 * (bay_starts[i_star] + bay_ends[i_star])
                xc_lon = 0.5 * (bay_starts[j_star] + bay_ends[j_star])
                xw, uw, up2w = eval_hermite_window(x_nodes_hi, u_norm_hi, xc_win - 16.0, xc_win + 16.0)
                xl, ul, up2l = eval_hermite_window(x_nodes_hi, u_norm_hi, xc_lon - 16.0, xc_lon + 16.0)
                # Compute global peak displacement & global peak slope density over the whole member
                _, u_all_eval, up2_all_eval = eval_hermite_window(
                    x_nodes_hi, u_norm_hi, 0.0, float(x_nodes_hi[-1])
                )
                u_peak_glob = float(np.max(np.abs(u_all_eval)))
                up2_peak_glob = float(np.max(up2_all_eval))

                def pads_in_window(xc: float, half_w: float = 16.0) -> list[list[float]]:
                    out_p = []
                    for ps in pad_starts:
                        pe = ps + a
                        if pe >= xc - half_w and ps <= xc + half_w:
                            out_p.append([round(float(ps - xc), 6), round(float(pe - xc), 6)])
                    return out_p

                figure4a_trial253_mode = {
                    "N": N_val,
                    "trial_index": m,
                    "half_window_length": 16.0,
                    "normalization_u": "globally slope-mass normalized eigenfunction divided by global peak |u_N^h|",
                    "normalization_up2": "globally slope-mass normalized |(u_N^h)'|^2 (integrating to 1 over Omega_N) divided by its global peak",
                    "global_peak_abs_u_under_unit_slope_mass": u_peak_glob,
                    "global_peak_up2_under_unit_slope_mass": up2_peak_glob,
                    "winning_bay_window": {
                        "bay_index_0based": i_star,
                        "bay_1based": i_star + 1,
                        "x_center": float(xc_win),
                        "bay_local_bounds": [round(float(bay_starts[i_star] - xc_win), 6), round(float(bay_ends[i_star] - xc_win), 6)],
                        "pad_local_intervals": pads_in_window(xc_win),
                        "x_local": [round(float(v), 5) for v in (xw - xc_win)],
                        "u_norm_peak": [round(float(v), 6) for v in (uw / u_peak_glob)],
                        "up2_norm_peak": [round(float(v), 6) for v in (up2w / up2_peak_glob)],
                    },
                    "longest_bay_window": {
                        "bay_index_0based": j_star,
                        "bay_1based": j_star + 1,
                        "x_center": float(xc_lon),
                        "bay_local_bounds": [round(float(bay_starts[j_star] - xc_lon), 6), round(float(bay_ends[j_star] - xc_lon), 6)],
                        "pad_local_intervals": pads_in_window(xc_lon),
                        "x_local": [round(float(v), 5) for v in (xl - xc_lon)],
                        "u_norm_peak": [float(f"{v:.4e}") for v in (ul / u_peak_glob)],
                        "up2_norm_peak": [float(f"{v:.4e}") for v in (up2l / up2_peak_glob)],
                    },
                }

                concrete_showcase = {
                    "N": N_val,
                    "rng_seed": 202605,
                    "batch_stream_position": "3rd batch in rng_mc(202605) after N=200 (M=1000) and N=500 (M=1000)",
                    "indexing_convention": "0-based Python indices in JSON (1-based bay indices = index + 1)",
                    "selection_rule": "max coarse winning slope-mass fraction among N in {500,1000} realizations with F == i_fin_star != j_star, G_{j*} - G_{i*} > 0.35, frac(i*) > 0.95, frac(j*) < 0.01, and interior margin >= 5 on both sites",
                    "trial_index": m,
                    "n_coalesced_gaps_in_realization": int(np.sum(g_raw < G_COALESCE)),
                    "longest_bay_index_j_star": j_star,
                    "winning_bay_index_i_star": i_star,
                    "longest_bay_1based": j_star + 1,
                    "winning_bay_1based": i_star + 1,
                    "G_longest": float(g_arr[j_star]),
                    "G_winning": float(g_arr[i_star]),
                    "gap_deficit_G_longest_minus_G_winning": float(g_arr[j_star] - g_arr[i_star]),
                    "C_sum_longest": float(C_m[j_star] + C_p[j_star]),
                    "C_sum_winning": float(C_m[i_star] + C_p[i_star]),
                    "L_eff_pred_longest": float(L_arr[j_star]),
                    "L_eff_pred_winning": float(L_arr[i_star]),
                    "L_eff_advantage_winning_minus_longest": float(L_arr[i_star] - L_arr[j_star]),
                    "neighbors_longest_left2_right2": [
                        float(g_arr[j_star - 2]), float(g_arr[j_star - 1]),
                        float(g_arr[j_star + 1]), float(g_arr[j_star + 2]),
                    ],
                    "neighbors_winning_left2_right2": [
                        float(g_arr[i_star - 2]), float(g_arr[i_star - 1]),
                        float(g_arr[i_star + 1]), float(g_arr[i_star + 2]),
                    ],
                    "P_N_highres": P1_hi,
                    "highres_rel_eigenresidual": res_hi,
                    "L_eff_global_FEM_highres": 2.0 * math.pi * math.sqrt(B / P1_hi),
                    "winning_bay_FEM_energy_frac_coarse": float(fracs[i_star]),
                    "winning_bay_FEM_energy_frac_highres": float(fracs_hi[i_star]),
                    "longest_bay_FEM_energy_frac_highres": float(fracs_hi[j_star]),
                }

        dt_mc = time.perf_counter() - t_mc
        figure3_ecdf_data[f"soft_N={N_val}"] = [round(float(x), 7) for x in np.sort(Z_fem)]
        ks_shifted = ks_distance(Z_fem, gumbel_shifted_cdf)
        ks_naive = ks_distance(Z_fem, gumbel_naive_cdf)
        quantiles_table = [
            {
                "q": q,
                "empirical_FEM": float(np.quantile(Z_fem, q)),
                "shifted_Gumbel_theory": gumbel_shifted_q(q),
                "naive_Gumbel_theory": gumbel_naive_q(q),
            }
            for q in q_levels
        ]

        fem_mc_results[f"N={N_val}"] = {
            "N": N_val,
            "M_realizations": M_runs,
            "elapsed_seconds": round(dt_mc, 2),
            "KS_vs_shifted_Gumbel": ks_shifted,
            "KS_vs_naive_Gumbel": ks_naive,
            "empirical_mean_Z": float(np.mean(Z_fem)),
            "theory_shifted_mean_Z": gamma_EM + shift_hat,
            "theory_naive_mean_Z": gamma_EM,
            "empirical_std_Z": float(np.std(Z_fem, ddof=1)),
            "theory_std_Z": math.pi / math.sqrt(6.0),
            "median_abs_Z_fem_minus_Z_pred": float(np.median(np.abs(Z_fem - Z_pred))),
            "mean_winning_bay_energy_frac": float(np.mean(win_fracs)),
            "median_winning_bay_energy_frac": float(np.median(win_fracs)),
            "frac_realizations_energy_gt_0p90": float(np.mean(win_fracs > 0.90)),
            "fem_mode_matches_L_star_rate": fem_matches_Lstar / M_runs,
            "empirical_misid_rate_pred": misid_pred / M_runs,
            "empirical_misid_rate_true_FEM": misid_fem / M_runs,
            "empirical_misid_se": math.sqrt((misid_fem / M_runs) * (1.0 - misid_fem / M_runs) / M_runs),
            "quantiles": quantiles_table,
        }
        if N_val in (200, 500):
            disc_stats["median_delta_L_eff_on_discordant"] = (
                float(np.median(disc_stats["median_delta_L_eff_on_discordant"]))
                if disc_stats["median_delta_L_eff_on_discordant"] else 0.0
            )
            mechanism_audit[f"N={N_val}"] = disc_stats
            summary_print = {k: v for k, v in disc_stats.items() if k not in ("paired_records", "unresolved_cases")}
            print(f"  [2.6] N={N_val} mechanism audit: {summary_print}", flush=True)

    check(concrete_showcase is not None, "concrete_misidentification_showcase_found")

    # =========================================================================
    # SECONDARY REGIME (STRONGER SUPPORT): B=1, k=4, a=1.5 (alpha=1.5), lam=0.5
    # Exact theoretical K_N = ceil((3/eta)*log(log(N))) = 6..7 fits natively!
    # =========================================================================
    a2 = 1.5
    al2 = beta * a2
    lam2 = 0.5
    R2 = float((math.cosh(al2) ** 2 + math.cos(al2) ** 2)
               / (math.sinh(al2) ** 2 - math.sin(al2) ** 2))
    rho2 = math.log(R2 - 1.0 + 1.0 / R2) / math.log(R2)
    eta2 = -math.log(rho2)
    C_max2 = float((math.sinh(2 * al2) + math.sin(2 * al2))
                   / (2 * B * beta * (math.sinh(al2) ** 2 - math.sin(al2) ** 2)))

    rng_s2 = np.random.default_rng(202606)
    Cs2_35, Cs2_50 = sample_stationary_C_paired_K(B, k, a2, lam2, M_samp=200_000, K_short=35, K_long=50, rng=rng_s2)
    M_C2 = float(np.mean(np.exp(lam2 * B * Cs2_50)))
    M_C2_se = float(np.std(np.exp(lam2 * B * Cs2_50), ddof=1) / math.sqrt(len(Cs2_50)))
    shift2 = 2.0 * math.log(M_C2)
    p_misid2, p_misid2_se = plugin_misid_from_C(Cs2_50, lam2, B)

    # Native theoretical K_N two-sided global bracketing at N in {200, 500, 1000}
    native_bracketing = []
    rng_b2 = np.random.default_rng(202607)
    for N_val in [200, 500, 1000]:
        K_N_exact = int(math.ceil((3.0 / eta2) * math.log(math.log(N_val))))
        n_trials = 40
        loc_gaps, glob_gaps, m_fracs, p_pred_errs2, leff_errs2 = [], [], [], [], []
        lo_m2, up_m2, p_pred_errs2_elig, m_fracs_elig = [], [], [], []
        ok_cnt, strict_ok2, elig = 0, 0, 0
        max_res_g2, max_res_c2, max_res_f2 = 0.0, 0.0, 0.0
        for t_idx in range(n_trials):
            g_raw = rng_b2.exponential(1.0 / lam2, size=N_val)
            g_arr = regularize_gaps(g_raw)
            C_m, C_p = compute_all_bay_compliances(g_arr, a2, B, k, bc_outer="clamped")
            L_arr = g_arr + B * (C_m + C_p)
            order = np.argsort(L_arr)[::-1]
            i_star = int(order[0])
            j_star_brk2 = int(np.argmax(g_arr))
            P_glob, fracs, res_g = solve_fem_banded(
                g_arr, a2, B, k, n_supp=2, h_gap_max=0.5, bc="clamped", return_residual=True
            )
            fem_bay_brk2 = int(np.argmax(fracs))
            max_res_g2 = max(max_res_g2, res_g)
            m_fracs.append(float(fracs[i_star]))
            L_glob = 2.0 * math.pi * math.sqrt(B / P_glob)
            leff_errs2.append(abs(L_glob - float(L_arr[i_star])))
            P_pred2 = 4.0 * math.pi**2 * B / (float(L_arr[i_star]) ** 2)
            p_pred_errs2.append(abs(P_glob - P_pred2))
            if K_N_exact <= i_star <= N_val - 1 - K_N_exact:
                elig += 1
                p_pred_errs2_elig.append(abs(P_glob - P_pred2))
                m_fracs_elig.append(float(fracs[i_star]))
                sub_g = g_arr[i_star - K_N_exact : i_star + K_N_exact + 1]
                P_blk_c, _, res_c = solve_fem_banded(
                    sub_g, a2, B, k, n_supp=2, h_gap_max=0.5, bc="clamped",
                    left_half=True, right_half=True, return_residual=True,
                )
                max_res_c2 = max(max_res_c2, res_c)
                top_c = [int(idx) for idx in order[:20] if L_arr[idx] >= L_arr[i_star] - 6.0]
                P_f_glob, P_blk_f, res_f = solve_global_free_cut_lower_bound(
                    g_arr, top_c, K_N_exact, a2, B, k, n_supp=2, h_gap_max=0.5
                )
                max_res_f2 = max(max_res_f2, res_f)
                loc_gaps.append(P_blk_c - P_blk_f)
                glob_gaps.append(P_blk_c - P_f_glob)
                lm = P_glob - P_f_glob
                um = P_blk_c - P_glob
                lo_m2.append(lm)
                up_m2.append(um)
                if lm >= 0.0 and um >= 0.0:
                    strict_ok2 += 1
                if lm >= -1e-11 and um >= -1e-11:
                    ok_cnt += 1
                if np.any(g_raw < G_COALESCE):
                    micro_gap_cases["strong_bracketing"].append({
                        "N": N_val, "trial": t_idx, "K_blk": K_N_exact, "g_raw": g_raw.copy(),
                        "P_glob_reg": P_glob, "fem_bay_reg": fem_bay_brk2,
                        "P_blk_c_reg": P_blk_c, "P_free_glob_reg": P_f_glob,
                        "P_blk_f_reg": P_blk_f, "i_star_reg": i_star, "j_star_reg": j_star_brk2,
                        "L_max_reg": float(L_arr[i_star]),
                    })
            elif np.any(g_raw < G_COALESCE):
                micro_gap_cases["strong_bracketing"].append({
                    "N": N_val, "trial": t_idx, "K_blk": K_N_exact, "g_raw": g_raw.copy(),
                    "P_glob_reg": P_glob, "fem_bay_reg": fem_bay_brk2,
                    "P_blk_c_reg": None, "P_free_glob_reg": None,
                    "P_blk_f_reg": None, "i_star_reg": i_star, "j_star_reg": j_star_brk2,
                    "L_max_reg": float(L_arr[i_star]),
                })
        check(ok_cnt == elig, f"strong_bracket_tol_1e11_N={N_val}")
        native_bracketing.append({
            "N": N_val,
            "K_N_exact_theorem": K_N_exact,
            "n_trials": n_trials,
            "eligible_interior": elig,
            "strict_zero_tol_hold_count": strict_ok2,
            "two_sided_global_bracket_hold_rate": ok_cnt / max(1, elig),
            "min_signed_lower_margin_Pglob_minus_Pfreeglob": float(np.min(lo_m2)),
            "min_signed_upper_margin_Pclamp_minus_Pglob": float(np.min(up_m2)),
            "min_signed_local_margin_Pclamp_minus_Pfree": float(np.min(loc_gaps)),
            "max_eigenresidual_global_solves": max_res_g2,
            "max_eigenresidual_local_clamp_solves": max_res_c2,
            "max_eigenresidual_free_cut_solves": max_res_f2,
            "median_local_P_clamp_minus_P_free": float(np.median(loc_gaps)),
            "median_global_P_clamp_minus_P_free_glob": float(np.median(glob_gaps)),
            "median_abs_Leff_err": float(np.median(leff_errs2)),
            "median_abs_P_pred_err": float(np.median(p_pred_errs2)),
            "median_abs_P_pred_err_eligible": float(np.median(p_pred_errs2_elig)),
            "median_winning_bay_energy_frac": float(np.median(m_fracs)),
            "median_winning_bay_energy_frac_eligible": float(np.median(m_fracs_elig)),
        })

    # Full FEM MC (M=500, N=500) in the alpha=1.5 regime
    rng_mc2 = np.random.default_rng(202608)
    M2 = 500
    N2 = 500
    Z2_fem = np.empty(M2)
    Z2_pred = np.empty(M2)
    win2_fracs = np.empty(M2)
    match2, mis_pred2, mis_fem2 = 0, 0, 0
    for m in range(M2):
        g_raw = rng_mc2.exponential(1.0 / lam2, size=N2)
        g_arr = regularize_gaps(g_raw)
        C_m, C_p = compute_all_bay_compliances(g_arr, a2, B, k, bc_outer="clamped")
        L_arr = g_arr + B * (C_m + C_p)
        i_star = int(np.argmax(L_arr))
        j_star = int(np.argmax(g_arr))
        P1, fracs = solve_fem_banded(g_arr, a2, B, k, n_supp=2, h_gap_max=0.6, bc="clamped")
        fem_bay = int(np.argmax(fracs))
        if np.any(g_raw < G_COALESCE):
            micro_gap_cases["strong_mc"].append({
                "N": N2, "trial": m, "g_raw": g_raw.copy(),
                "P1_reg": P1, "fem_bay_reg": fem_bay,
                "i_star_reg": i_star, "j_star_reg": j_star,
                "L_max_reg": float(L_arr[i_star]),
            })
        Z2_fem[m] = 2.0 * math.pi * lam2 * math.sqrt(B / P1) - math.log(N2)
        Z2_pred[m] = lam2 * float(L_arr[i_star]) - math.log(N2)
        win2_fracs[m] = float(fracs[i_star])
        if fem_bay == i_star:
            match2 += 1
        if i_star != j_star:
            mis_pred2 += 1
        if fem_bay != j_star:
            mis_fem2 += 1

    figure3_ecdf_data["strong_N=500"] = [round(float(x), 7) for x in np.sort(Z2_fem)]
    ks2_shifted = ks_distance(Z2_fem, lambda x: np.exp(-np.exp(-x) * (M_C2**2)))
    ks2_naive = ks_distance(Z2_fem, lambda x: np.exp(-np.exp(-x)))
    strong_support_regime = {
        "parameters": {
            "B": B, "k": k, "beta": beta, "a": a2, "alpha": al2, "lambda": lam2,
            "C_min": C_min, "C_max": C_max2, "R_alpha": R2, "rho_alpha": rho2, "eta_alpha": eta2,
        },
        "stationary_compliance": {
            "M_samples": 200_000,
            "K_short": 35,
            "K_long": 50,
            "max_abs_C_diff_K35_vs_K50": float(np.max(np.abs(Cs2_50 - Cs2_35))),
            "E_C": float(np.mean(Cs2_50)),
            "Std_C": float(np.std(Cs2_50, ddof=1)),
            "M_C_lambda": M_C2,
            "M_C_lambda_se": M_C2_se,
            "gumbel_shift_2logMC": shift2,
            "p_misid_plugin": p_misid2,
            "p_misid_plugin_se": p_misid2_se,
        },
        "native_K_N_two_sided_bracketing": native_bracketing,
        "fem_monte_carlo_N500_M500": {
            "N": N2,
            "M_realizations": M2,
            "KS_vs_shifted_Gumbel": ks2_shifted,
            "KS_vs_naive_Gumbel": ks2_naive,
            "empirical_mean_Z": float(np.mean(Z2_fem)),
            "theory_shifted_mean_Z": gamma_EM + shift2,
            "theory_naive_mean_Z": gamma_EM,
            "empirical_std_Z": float(np.std(Z2_fem, ddof=1)),
            "theory_std_Z": math.pi / math.sqrt(6.0),
            "median_abs_Z_fem_minus_Z_pred": float(np.median(np.abs(Z2_fem - Z2_pred))),
            "mean_winning_bay_energy_frac": float(np.mean(win2_fracs)),
            "median_winning_bay_energy_frac": float(np.median(win2_fracs)),
            "fem_mode_matches_L_star_rate": match2 / M2,
            "empirical_misid_rate_pred": mis_pred2 / M2,
            "empirical_misid_rate_true_FEM": mis_fem2 / M2,
            "empirical_misid_se": math.sqrt((mis_fem2 / M2) * (1.0 - mis_fem2 / M2) / M2),
        },
    }
    strong_elig_tot = sum(r["eligible_interior"] for r in native_bracketing)
    strong_strict_tot = sum(r["strict_zero_tol_hold_count"] for r in native_bracketing)
    strong_tol_tot = sum(int(round(r["two_sided_global_bracket_hold_rate"] * r["eligible_interior"])) for r in native_bracketing)
    print(
        f"  [2.7] Strong-support alpha=1.5 done: 0-tol={strong_strict_tot}/{strong_elig_tot}, "
        f"tol=1e-11={strong_tol_tot}/{strong_elig_tot}, KS_shifted={ks2_shifted:.4f} vs KS_naive={ks2_naive:.4f}, "
        f"match={match2/M2:.4f}, med_E={np.median(win2_fracs):.5f}",
        flush=True,
    )

    # =========================================================================
    # ARCHIVED ALPHA-SWEEP OF ASYMPTOTIC p_misid (FOR FIG. 4B PROVENANCE)
    # =========================================================================
    alpha_grid = [0.42, 0.48, 0.54, 0.60, 0.70, 0.82, 0.95, 1.10, 1.30, 1.50, 1.75, 2.05]
    alpha_sweep_p_misid = {}
    for lam_sw in [0.4, 0.5]:
        rows_sw = []
        for idx_a, al_v in enumerate(alpha_grid):
            C_max_sw = float((math.sinh(2 * al_v) + math.sin(2 * al_v))
                             / (2 * B * beta * (math.sinh(al_v) ** 2 - math.sin(al_v) ** 2)))
            ub_sw = 1.0 - math.exp(-2.0 * lam_sw * B * (C_max_sw - C_min))
            if abs(al_v - 0.60) < 1e-9 and abs(lam_sw - 0.4) < 1e-9:
                p_v, p_se_v, M_u, K_s, K_l, mdiff = (
                    p_misid_plugin, p_misid_plugin_se, len(Cs), 45, 60, trunc_sens["max_abs_C_diff"]
                )
            elif abs(al_v - 1.50) < 1e-9 and abs(lam_sw - 0.5) < 1e-9:
                p_v, p_se_v, M_u, K_s, K_l, mdiff = (
                    p_misid2, p_misid2_se, len(Cs2_50), 35, 50, float(np.max(np.abs(Cs2_50 - Cs2_35)))
                )
            else:
                K_s, K_l = (50, 70) if al_v < 0.75 else (35, 50)
                M_u = 100_000
                rng_sw = np.random.default_rng(202610 + int(round(lam_sw * 100)) * 100 + idx_a)
                Cs_s, Cs_l = sample_stationary_C_paired_K(B, k, al_v, lam_sw, M_samp=M_u, K_short=K_s, K_long=K_l, rng=rng_sw)
                p_v, p_se_v = plugin_misid_from_C(Cs_l, lam_sw, B)
                mdiff = float(np.max(np.abs(Cs_l - Cs_s)))
            check(p_v <= ub_sw + 1e-12, f"upper_bound_alpha={al_v}_lam={lam_sw}")
            rows_sw.append({
                "alpha": al_v,
                "C_max": C_max_sw,
                "M_samples": M_u,
                "K_short": K_s,
                "K_long": K_l,
                "max_abs_C_trunc_diff": mdiff,
                "p_misid_plugin": p_v,
                "p_misid_se": p_se_v,
                "p_misid_upper_bound": ub_sw,
                "one_minus_upper_bound": math.exp(-2.0 * lam_sw * B * (C_max_sw - C_min)),
            })
        alpha_sweep_p_misid[f"lam={lam_sw:.1f}"] = rows_sw
    print("  [2.8] Archived alpha-sweep p_misid table done.", flush=True)

    # =========================================================================
    # 2.9 MICRO-GAP REGULARIZATION SENSITIVITY AUDIT (ALL 5 FEM RNG STREAMS)
    # =========================================================================
    G_SENS_MIN = 1e-5
    stream_totals = {
        "fem_mesh_refinement": 1,
        "soft_bracketing": 250,
        "soft_mc": 2300,
        "strong_bracketing": 120,
        "strong_mc": 500,
    }
    sens_summary = {
        "g_coalesce_threshold": G_COALESCE,
        "fem_sensitivity_mesh_threshold": G_SENS_MIN,
        "rationale": (
            "All sampled gaps < 1e-4 are coalesced to 0 identically in both the finite-member "
            "Riccati predictor and the Hermite FEM mesh. Extremely small gaps (< 1e-5, down to "
            "2.47e-6 in soft_mc) yield cubic bending stiffness 12B/h^3 ~ 8e17 and trigger "
            "float64 Cholesky breakdown if meshed directly; every affected trial with min_g >= 1e-5 "
            "is re-solved with the micro-gap explicitly meshed as a 1-element Hermite segment."
        ),
        "total_trials_across_5_streams": int(sum(stream_totals.values())),
        "total_affected_trials": 0,
        "total_coalesced_gaps": 0,
        "max_coalesced_gap": 0.0,
        "min_coalesced_gap": float("inf"),
        "n_trials_with_gap_below_1e5": 0,
        "n_trials_fem_retested_with_meshed_microgap": 0,
        "n_predictor_comparisons": 0,
        "n_longest_bay_comparisons": 0,
        "n_fem_winner_comparisons": 0,
        "max_abs_L_max_diff_raw_vs_reg": 0.0,
        "n_predictor_winner_changes_raw_vs_reg": 0,
        "n_longest_bay_changes_raw_vs_reg": 0,
        "max_abs_P_glob_diff_meshed_vs_reg": 0.0,
        "max_abs_bracket_margin_diff_meshed_vs_reg": 0.0,
        "n_fem_winner_changes_meshed_vs_reg": 0,
        "per_stream": {},
        "skipped_below_1e5_trials": [],
        "affected_discordant_trials": [],
    }
    for s_name, cases in micro_gap_cases.items():
        a_use = a2 if s_name.startswith("strong") else a
        hg_use = 0.5 if "bracketing" in s_name else 0.6
        s_max_L_diff = 0.0
        s_max_P_diff = 0.0
        s_retested = 0
        s_below_1e5 = 0
        s_gaps_cnt = 0
        for rec in cases:
            g_raw = rec["g_raw"]
            tiny_vals = g_raw[g_raw < G_COALESCE]
            s_gaps_cnt += int(len(tiny_vals))
            sens_summary["total_coalesced_gaps"] += int(len(tiny_vals))
            sens_summary["max_coalesced_gap"] = max(sens_summary["max_coalesced_gap"], float(np.max(tiny_vals)))
            sens_summary["min_coalesced_gap"] = min(sens_summary["min_coalesced_gap"], float(np.min(tiny_vals)))
            Cm_raw, Cp_raw = compute_all_bay_compliances(g_raw, a_use, B, k, bc_outer="clamped")
            L_raw = g_raw + B * (Cm_raw + Cp_raw)
            i_raw = int(np.argmax(L_raw))
            j_raw = int(np.argmax(g_raw))
            L_diff = abs(float(L_raw[i_raw]) - rec["L_max_reg"])
            s_max_L_diff = max(s_max_L_diff, L_diff)
            sens_summary["max_abs_L_max_diff_raw_vs_reg"] = max(sens_summary["max_abs_L_max_diff_raw_vs_reg"], L_diff)
            sens_summary["n_predictor_comparisons"] += 1
            if i_raw != rec["i_star_reg"]:
                sens_summary["n_predictor_winner_changes_raw_vs_reg"] += 1
            sens_summary["n_longest_bay_comparisons"] += 1
            if j_raw != rec["j_star_reg"]:
                sens_summary["n_longest_bay_changes_raw_vs_reg"] += 1

            retested_flag = False
            P_diff = None
            fem_win_unchanged = None
            if float(np.min(tiny_vals)) < G_SENS_MIN:
                s_below_1e5 += 1
                sens_summary["n_trials_with_gap_below_1e5"] += 1
                sens_summary["skipped_below_1e5_trials"].append({
                    "stream": s_name,
                    "N": rec["N"],
                    "trial": rec["trial"],
                    "min_gap": float(np.min(tiny_vals)),
                    "is_discordant": bool(rec.get("is_discordant", False)),
                })
            else:
                retested_flag = True
                s_retested += 1
                sens_summary["n_trials_fem_retested_with_meshed_microgap"] += 1
                P_raw_mesh, fracs_raw_mesh = solve_fem_banded(
                    g_raw, a_use, B, k, n_supp=2, h_gap_max=hg_use, bc="clamped", g_coalesce=G_SENS_MIN
                )
                P_reg_ref = rec["P_glob_reg"] if "P_glob_reg" in rec else rec["P1_reg"]
                P_diff = abs(P_raw_mesh - P_reg_ref)
                s_max_P_diff = max(s_max_P_diff, P_diff)
                sens_summary["max_abs_P_glob_diff_meshed_vs_reg"] = max(
                    sens_summary["max_abs_P_glob_diff_meshed_vs_reg"], P_diff
                )
                sens_summary["n_fem_winner_comparisons"] += 1
                fem_win_unchanged = bool(int(np.argmax(fracs_raw_mesh)) == rec["fem_bay_reg"])
                if not fem_win_unchanged:
                    sens_summary["n_fem_winner_changes_meshed_vs_reg"] += 1
                if "P_blk_c_reg" in rec and rec["P_blk_c_reg"] is not None:
                    Kb = rec["K_blk"]
                    i_s = rec["i_star_reg"]
                    sub_raw = g_raw[i_s - Kb : i_s + Kb + 1]
                    P_bc_raw, _ = solve_fem_banded(
                        sub_raw, a_use, B, k, n_supp=2, h_gap_max=0.5, bc="clamped",
                        left_half=True, right_half=True, g_coalesce=G_SENS_MIN,
                    )
                    order_raw = np.argsort(L_raw)[::-1]
                    cut_w = 6.0 if s_name.startswith("strong") else 9.0
                    n_top = 20 if s_name.startswith("strong") else 25
                    top_c_raw = [int(idx) for idx in order_raw[:n_top] if L_raw[idx] >= L_raw[i_s] - cut_w]
                    P_fg_raw, P_bf_raw, _ = solve_global_free_cut_lower_bound(
                        g_raw, top_c_raw, Kb, a_use, B, k, n_supp=2, h_gap_max=0.5, g_coalesce=G_SENS_MIN
                    )
                    m_diff = max(
                        abs((P_raw_mesh - P_fg_raw) - (rec["P_glob_reg"] - rec["P_free_glob_reg"])),
                        abs((P_bc_raw - P_raw_mesh) - (rec["P_blk_c_reg"] - rec["P_glob_reg"])),
                        abs((P_bc_raw - P_bf_raw) - (rec["P_blk_c_reg"] - rec["P_blk_f_reg"])),
                    )
                    sens_summary["max_abs_bracket_margin_diff_meshed_vs_reg"] = max(
                        sens_summary["max_abs_bracket_margin_diff_meshed_vs_reg"], m_diff
                    )

            # Record EVERY affected discordant trial regardless of whether min_g >= 1e-5
            if rec.get("is_discordant"):
                sens_summary["affected_discordant_trials"].append({
                    "N": rec["N"],
                    "trial": rec["trial"],
                    "min_gap": float(np.min(tiny_vals)),
                    "retested_with_meshed_microgap": retested_flag,
                    "abs_L_max_diff": L_diff,
                    "abs_P_glob_diff_production_mesh": P_diff,
                    "fem_winner_unchanged": fem_win_unchanged,
                })

        sens_summary["total_affected_trials"] += len(cases)
        sens_summary["per_stream"][s_name] = {
            "total_trials": stream_totals[s_name],
            "affected_trials": len(cases),
            "coalesced_gaps": s_gaps_cnt,
            "below_1e5_trials": s_below_1e5,
            "fem_retested_trials": s_retested,
            "max_abs_L_max_diff": s_max_L_diff,
            "max_abs_P_glob_diff_retested": s_max_P_diff,
        }
    if sens_summary["min_coalesced_gap"] == float("inf"):
        sens_summary["min_coalesced_gap"] = 0.0
    check(sens_summary["n_predictor_comparisons"] == sens_summary["total_affected_trials"], "all_affected_pred_checked")
    check(sens_summary["n_longest_bay_comparisons"] == sens_summary["total_affected_trials"], "all_affected_jstar_checked")
    check(sens_summary["n_fem_winner_comparisons"] == sens_summary["n_trials_fem_retested_with_meshed_microgap"], "all_retested_fem_win_checked")
    check(sens_summary["n_predictor_winner_changes_raw_vs_reg"] == 0, "micro_gap_no_pred_winner_change")
    check(sens_summary["n_longest_bay_changes_raw_vs_reg"] == 0, "micro_gap_no_jstar_change")
    check(sens_summary["n_fem_winner_changes_meshed_vs_reg"] == 0, "micro_gap_no_fem_winner_change")
    print(
        f"  [2.9] Micro-gap audit done: {sens_summary['total_affected_trials']}/{sens_summary['total_trials_across_5_streams']} "
        f"trials affected (pred={sens_summary['n_predictor_comparisons']}, j*={sens_summary['n_longest_bay_comparisons']}, "
        f"fem_retested={sens_summary['n_trials_fem_retested_with_meshed_microgap']}, fem_win={sens_summary['n_fem_winner_comparisons']}), "
        f"max|dL|={sens_summary['max_abs_L_max_diff_raw_vs_reg']:.2e}, "
        f"max|dP|={sens_summary['max_abs_P_glob_diff_meshed_vs_reg']:.2e}",
        flush=True,
    )

    return {
        "provenance": {
            "python_version": sys.version.split()[0],
            "platform": platform.platform(),
            "numpy_version": np.__version__,
            "scipy_version": scipy.__version__,
            "sympy_version": sp.__version__,
            "rng_generator": "numpy.random.default_rng (PCG64)",
            "rng_seeds": {
                "stationary_compliance_soft": 202601,
                "dependent_mc_N10000_soft": 202602,
                "fem_mesh_refinement_N200": 202603,
                "bracketing_scaling_soft": 202604,
                "fem_monte_carlo_soft_and_ablation_and_trial253": 202605,
                "stationary_compliance_strong": 202606,
                "native_KN_bracketing_strong": 202607,
                "fem_monte_carlo_strong": 202608,
                "alpha_sweep_formula": "202610 + 100*int(round(lam*100)) + idx_a (excluding benchmark points)",
            },
        },
        "solver_metadata": {
            "g_coalesce_threshold": G_COALESCE,
            "g_coalesce_policy": "gaps < 1e-4 coalesced to 0 identically for both Hermite FEM meshes and finite-member Riccati predictors",
            "eigsh_tol": 1e-12,
            "eigsh_v0_policy": "deterministic starting vector v0 = sin(1..n)",
            "discrete_bracket_pass_tol": 1e-11,
            "uncovered_cells_evaluation": "exhaustive over every uncovered single-bay cell D_{G_r} via dense generalized eigensolve eigvalsh(G, K) (eigenvalue only), cross-checked against banded eigsh on the minimizing cell within mixed tolerance |P_band - P_dense| <= 1e-11 * max(1, P_dense)",
            "dense_cell_residuals": "not computed (scipy.linalg.eigvalsh returns eigenvalues only; banded residuals are measured on selected contender blocks and the minimizing-cell banded cross-check)",
            "residual_scope": {
                "global": "maximum over all global trials in each batch",
                "local_clamp_and_free": "maximum over eligible interior solves in each batch",
            },
            "all_single_bay_first_roots_passed_condensed_inertia_check": True,
            "production_mc_mesh": {"n_supp": 2, "h_gap_max": 0.6},
            "bracketing_mesh": {"n_supp": 2, "h_gap_max": 0.5},
            "refined_mesh": {"n_supp": 4, "h_gap_max": 0.25},
            "max_mesh_refinement_eigenresidual": float(max(r["rel_eigenresidual"] for r in mesh_refinement)),
        },
        "parameters": {
            "B": B, "k": k, "beta": beta, "a": a, "alpha": alpha, "lambda": lam,
            "C_min": C_min, "C_max": C_max, "R_alpha": R_alpha, "theta_alpha": theta_alpha,
            "rho_alpha": rho_alpha, "eta_alpha": eta_alpha,
        },
        "stationary_compliance": {
            "M_samples": int(len(Cs)),
            "K_steps": 60,
            "plugin_construction": "M_samples=200000 independent half-members paired into 100000 independent two-sided marks T = lam*B*(C^- + C^+); SE computed via 10 disjoint equal-size blocks (10000 marks/block)",
            "truncation_sensitivity_K45_vs_K60": trunc_sens,
            "E_C": float(np.mean(Cs)),
            "Std_C": float(np.std(Cs, ddof=1)),
            "min_C_observed": float(np.min(Cs)),
            "max_C_observed": float(np.max(Cs)),
            "M_C_lambda": M_C_hat,
            "M_C_lambda_se": M_C_se,
            "M_C_lambda_squared": M_C_hat**2,
            "gumbel_shift_2logMC": shift_hat,
            "p_misid_plugin_empirical_mark": p_misid_plugin,
            "p_misid_plugin_se": p_misid_plugin_se,
            "p_misid_N10000_mc": p_misid_N10000,
            "p_misid_N10000_se": p_misid_N10000_se,
            "dependent_mc_N10000": {
                "N": N_large,
                "M_trials": M_mis_trials,
                "K_local_window": K_loc,
                "rng_seed": 202602,
                "independent_of_plugin_sample": True,
                "hits": misid_N10000_hits,
                "p_misid": p_misid_N10000,
                "se_binomial": p_misid_N10000_se,
            },
        },
        "contraction_verification": contraction_checks,
        "single_bay_asymptotic_convergence": single_bay_block,
        "fem_mesh_refinement": {
            "N": 200,
            "n_coalesced_gaps": int(np.sum(gaps_ref_raw < G_COALESCE)),
            "levels": mesh_refinement,
            "observed_order_0_to_1": fem_order_01,
            "observed_order_1_to_2": fem_order_12,
        },
        "bracketing_scaling": bracketing_scaling,
        "fem_monte_carlo": fem_mc_results,
        "discordant_mechanism_audit": mechanism_audit,
        "concrete_misidentification_showcase": concrete_showcase,
        "strong_support_native_KN_regime": strong_support_regime,
        "alpha_sweep_p_misid": alpha_sweep_p_misid,
        "micro_gap_regularization_sensitivity": sens_summary,
        "figure3_ecdf_data": figure3_ecdf_data,
        "figure4a_trial253_mode": figure4a_trial253_mode,
    }


def check_no_nans(obj, path="root"):
    if isinstance(obj, dict):
        for kk, vv in obj.items():
            check_no_nans(vv, f"{path}.{kk}")
    elif isinstance(obj, list):
        for idx, vv in enumerate(obj):
            check_no_nans(vv, f"{path}[{idx}]")
    elif isinstance(obj, float):
        if math.isnan(obj) or math.isinf(obj):
            raise ValueError(f"NaN/Inf detected at {path}: {obj}")


def main():
    t_start = time.perf_counter()
    print("Running Module 1: Exact SymPy Symbolic Verification (v2.0)...", flush=True)
    sym_res = run_symbolic_verification()
    print(f"  Module 1 PASSED in {sym_res['elapsed_seconds']}s.", flush=True)

    print("Running Module 2: Exact Riccati & Continuous-Domain FEM Verification (v2.0)...", flush=True)
    num_res = run_numerical_verification()
    total_dt = time.perf_counter() - t_start
    print(f"  Module 2 PASSED. Total elapsed: {total_dt:.2f}s.", flush=True)

    payload = {
        "version": "2.0",
        "total_elapsed_seconds": round(total_dt, 2),
        "module1_symbolic": sym_res,
        "module2_numerical": num_res,
    }
    check_no_nans(payload)

    out_path = Path(__file__).resolve().parent / "verified_rare_gap_data.json"
    out_path.write_text(json.dumps(payload, indent=2) + "\n", encoding="utf-8")
    print(f"Wrote verified data to {out_path}", flush=True)


if __name__ == "__main__":
    main()
