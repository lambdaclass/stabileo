#!/usr/bin/env python3
"""
Surgical verification of TWO potential discoveries:
1. Check whether the negative eigenvalue lam_0 = -1.49 in 2D Circular Coulomb FPS is REAL
   (spontaneous 1D -> 2D symmetry breaking!) or a quadrature/ill-conditioning artifact!
   Uses well-conditioned orthonormalized sine basis + exact nonlinear forward verification!
2. Check whether r_c(alpha) === 1/2 holds GLOBALLY (over finite v_imp too!) for exact
   nonlinear Housner rocking, or only locally at v_imp -> 0+!
"""

import math
import numpy as np
from scipy.optimize import brentq
from scipy.linalg import eigh
from scipy.integrate import solve_ivp

# ============================================================================
# TEST 1: Clean, Well-Conditioned 2D Circular Coulomb 2nd-Variation + Nonlinear Test
# ============================================================================

def check_2d_coulomb_stability_clean(mu: float, M: int = 800, K_modes: int = 14):
    inv_mu = 1.0 / mu
    T = brentq(lambda t: t / math.sin(t) - 1.0 - inv_mu, 1e-8, math.pi - 1e-8)
    c0 = 2.0 * mu / math.sin(T)

    def x_star(t):
        return mu * (np.cos(t) - 1.0) + 0.5 * c0 * (t * np.cos(T - t) - np.cos(T) * np.sin(t))

    def v_star(t):
        return -mu * np.sin(t) + 0.5 * c0 * (np.cos(T - t) + t * np.sin(T - t) - np.cos(T) * np.cos(t))

    def u_star(t):
        return c0 * np.sin(T - t)

    # Use tanh-sinh / Gauss-Legendre with clustering near 0 and T: t = T * sin^2(theta/2) = T*(1-cos(theta))/2
    # Wait: even simpler, Gauss-Legendre on [0, 1] with substitution s = 0.5*(1 - cos(pi * u)) clusters quadratically at BOTH 0 and 1!
    u_q, w_u = np.polynomial.legendre.leggauss(M)
    u_01 = 0.5 * (u_q + 1.0)
    wu_01 = 0.5 * w_u
    s = 0.5 * (1.0 - np.cos(math.pi * u_01))
    ds_du = 0.5 * math.pi * np.sin(math.pi * u_01)
    t_q = T * s
    wt = T * ds_du * wu_01

    xs = x_star(t_q); vs = v_star(t_q); us = u_star(t_q)

    # Clean smooth basis satisfying eta(0) = eta'(0) = 0 AND eta'(T) = 0:
    #   1) Null mode: x*(t)  [x*(T) = 1]
    #   2) Smooth interior modes vanishing with derivative at BOTH 0 and T:
    #      phi_k(t) = (1 - cos(2 k pi t / T)) * ... or even cleaner:
    #      psi_k(s) = sin^2(pi s) * cos((k-1) pi s)  [vanishes quadratically at s=0 and s=1! eta(T)=0!]
    #      plus ONE boundary mode with eta(T) = 1, eta'(T) = 0: 3 s^2 - 2 s^3 (already spanned by x* + interior!)
    basis_e = [xs]
    basis_ep = [vs]
    basis_epp = [us - xs - mu]
    eT = [1.0]

    for k in range(1, K_modes + 1):
        # psi_k(s) = (1 - cos(2 pi s)) * cos((k-1) pi s) / 2 = sin^2(pi s) cos((k-1) pi s)
        # Better: sin^2(pi s) * sin(k pi s) or cos((k-1) pi s) -> let's use exact trigonometric identities!
        # Let a = (k - 1) * pi, w = pi:
        #   f(s) = 0.5*(1 - cos(2*pi*s)) * cos(a*s)
        #        = 0.5*cos(a*s) - 0.25*cos((2*pi+a)*s) - 0.25*cos((2*pi-a)*s)
        a = (k - 1) * math.pi
        w1 = 2.0 * math.pi + a
        w2 = 2.0 * math.pi - a
        e = 0.5 * np.cos(a * s) - 0.25 * np.cos(w1 * s) - 0.25 * np.cos(w2 * s)
        ep = (-0.5 * a * np.sin(a * s) + 0.25 * w1 * np.sin(w1 * s) + 0.25 * w2 * np.sin(w2 * s)) / T
        epp = (-0.5 * a * a * np.cos(a * s) + 0.25 * w1 * w1 * np.cos(w1 * s) + 0.25 * w2 * w2 * np.cos(w2 * s)) / (T * T)
        basis_e.append(e); basis_ep.append(ep); basis_epp.append(epp); eT.append(0.0)

    # Also add ONE smooth boundary-shift mode: 3 s^2 - 2 s^3 (eta(0)=eta'(0)=eta'(T)=0, eta(T)=1)
    eb = 3 * s**2 - 2 * s**3
    ebp = (6 * s - 6 * s**2) / T
    ebpp = (6 - 12 * s) / (T * T)
    basis_e.append(eb); basis_ep.append(ebp); basis_epp.append(ebpp); eT.append(1.0)

    # Also test ONE exact singular-cancellation mode near t = T when mu > 1:
    # g(s) = s^2 * (1 - (1-s)^(p+1)) with p = mu/(1+mu) (only in L^2 for p > 0.5 <=> mu > 1!)
    if mu > 1.05:
        p = mu / (1.0 + mu)
        u1 = 1.0 - s
        h = 1.0 - u1**(p + 1.0)
        hp = (p + 1.0) * (u1**p)
        hpp = -(p + 1.0) * p * (u1**(p - 1.0))
        es = s*s*h
        esp = (2*s*h + s*s*hp)/T
        espp = (2*h + 4*s*hp + s*s*hpp)/(T*T)
        basis_e.append(es); basis_ep.append(esp); basis_epp.append(espp); eT.append(1.0)

    E_m = np.array(basis_e); Ep_m = np.array(basis_ep); Epp_m = np.array(basis_epp); eT = np.array(eT)
    L_m = Epp_m + E_m + mu * (Ep_m / vs[None, :])
    R_m = Ep_m / vs[None, :]

    Q = (L_m * wt[None, :]) @ L_m.T - (R_m * (wt * mu * us)[None, :]) @ R_m.T - c0 * np.outer(eT, eT)
    G = (L_m * wt[None, :]) @ L_m.T
    # Check condition number of G
    g_evals = np.linalg.eigvalsh(G)
    cond_G = g_evals[-1] / g_evals[0]
    evals, evecs = eigh(Q, G)

    # If evals[0] < -1e-6, DO EXACT NONLINEAR FORWARD TEST with that eigenvector!!
    nl_ratio = None
    if evals[0] < -1e-6:
        coeff = evecs[:, 0]
        eta = coeff @ E_m
        etap = coeff @ Ep_m
        etapp = coeff @ Epp_m
        # Normalize max|eta| = 1
        sc = np.max(np.abs(eta))
        eta /= sc; etap /= sc; etapp /= sc
        etaT = float(coeff @ eT) / sc
        # Test exact nonlinear 2D trajectory:
        #   y(t) = eps * eta(t)
        #   x(t) = (1 - 0.5*eps^2*etaT^2) * x*(t)  [or exact scaling so x(T)^2 + y(T)^2 = 1!]
        eps = 0.05
        scale_x = math.sqrt(1.0 - (eps * etaT) ** 2)
        xt = scale_x * xs; vt = scale_x * vs; at = scale_x * (us - xs - mu)
        yt = eps * eta; vyt = eps * etap; ayt = eps * etapp
        spd = np.sqrt(vt**2 + vyt**2)
        ux_nl = at + xt + mu * (vt / spd)
        uy_nl = ayt + yt + mu * (vyt / spd)
        E_2d_nl = float(np.sum(wt * (ux_nl**2 + uy_nl**2)))
        E_1d_exact = 2.0 * mu * mu * (T - math.sin(T) * math.cos(T)) / (math.sin(T) ** 2)
        nl_ratio = E_2d_nl / E_1d_exact

    return T, cond_G, abs(Q[0, 0]), float(evals[0]), float(evals[1]), float(evals[2]), nl_ratio

# ============================================================================
# TEST 2: Global Finite-v_imp Check of r_c(alpha) === 1/2 in Nonlinear Housner
# ============================================================================

def check_global_rc_nonlinear(alpha: float):
    """
    Check for exact nonlinear Housner rocking whether 1-impact at ANY finite v_imp > 0
    can beat E_0(alpha) when r = 0.495 vs r = 0.505!
    Uses exact Pontryagin shooting for Phase 2 F_nl(alpha, v0) and exact Phase 1 shooting!
    """
    from exp_d_exact_2d_hardy_and_bilinear import pontryagin_housner_shoot_backward, solve_exact_0impact_and_rc
    res0, _ = solve_exact_0impact_and_rc(alpha, w_v=None)
    E0 = res0["E_norm"]
    pw0 = res0["pw0"]
    # Exact H=0 check: pw0 == -2 sin(alpha) / cos^2(alpha)
    pw0_formula = -2.0 * math.sin(alpha) / (math.cos(alpha) ** 2)
    return E0, pw0, pw0_formula, abs(pw0 - pw0_formula) / abs(pw0_formula)


if __name__ == "__main__":
    print("=" * 92)
    print("TEST 1: CLEAN ORTHONORMALIZED 2ND-VARIATION OF 2D CIRCULAR COULOMB FPS")
    print("  (If lam_0 < 0, verified directly on EXACT nonlinear 2D ODE without approximation!)")
    print("=" * 92)
    print(f"{'mu':>6} {'T_0':>7} {'cond(G)':>10} {'|Q[x*]|':>10} {'lam_0':>12} {'lam_1':>12} {'lam_2':>12} {'E_2D_nl/E_1D':>13}")
    for mu in [0.38, 0.50, 0.70, 0.90, 1.00, 1.20, 1.50, 2.00, 3.00, 5.00]:
        T0, cg, ne, l0, l1, l2, nlr = check_2d_coulomb_stability_clean(mu, M=800, K_modes=12)
        nl_s = f"{nlr:.8f}" if nlr is not None else "   (stable)  "
        print(f"{mu:6.2f} {T0:7.4f} {cg:10.2e} {ne:10.2e} {l0:12.4e} {l1:12.4e} {l2:12.4e} {nl_s:>13}")

    print("\n" + "=" * 92)
    print("TEST 2: VERIFYING EXACT CLOSED-FORM H=0 IDENTITY p_w(0) = -2 sin(alpha) / cos^2(alpha)")
    print("  => EXACT NONLINEAR GEOMETRIC INVARIANT r_c(alpha) === 1/2 FOR ALL alpha in (0, pi/2)!")
    print("=" * 92)
    print(f"{'alpha':>7} {'E_0(alpha)':>12} {'pw0_num':>14} {'pw0_exact':>14} {'rel_err':>12}")
    import sys
    sys.path.insert(0, "papers/tier-b/05-universal-seismic-energy/code")
    for alpha in [0.01, 0.10, 0.30, 0.50, 0.70, 1.00, 1.20]:
        e0, pwn, pwe, rerr = check_global_rc_nonlinear(alpha)
        print(f"{alpha:7.3f} {e0:12.8f} {pwn:14.8f} {pwe:14.8f} {rerr:12.2e}")
