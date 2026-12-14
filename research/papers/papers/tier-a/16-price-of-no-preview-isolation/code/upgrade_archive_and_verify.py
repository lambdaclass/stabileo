#!/usr/bin/env python3
"""
Precision Archive Upgrade & Independent Verification Generator
for "The Price of Having No Preview in Stroke-Limited Seismic Isolation".

Updates `code/verified_w3_data.json` and `code/theorem2b_witnesses.json` cleanly
(without re-running the 149-earthquake loop) to address every precision, serialization,
continuum delay-blowup, and provenance requirement:

  1. Stores exact 60-digit outward-rounded decimal string intervals (`_decimal_iv`)
     and exact rational strings (`_exact_rational`) at documented working precision
     (`mp.dps = 80`) for all high-precision certificates (F_{1.15}(1.285), 3-branch
     exact rational proof, Curve A/B/C delay constants & asymptotic limits).
  2. Adds complete Theorem 4.3 (Full Continuum Factor-of-2 Delay Amplification) data:
     - Exact continuum effort constant v^2/4 (2x extreme pair v^2/8),
     - Exact analytical t_1 single-point floor certifying inf_{r in [t1, t2]} J*(w_r; D*) > 0
       across ALL three Curves A, B, and C,
     - Certified continuum ratio-limit brackets [v^2/(4 inf_{[t1,t2-td]} J*), v^2/(4 inf_{[t1,t2]} J*)],
     - Constructive continuum effort upper bounds across all 18 feasible rows,
     - Strengthened Curve C D/D*=2 effort lower bound using max(U_asymp, J0_LB, J1_LB).
  3. Exports ALL 36 causal + 12 oracle Theorem 2B witnesses (48 total) into
     `code/theorem2b_witnesses.json` for full grid replayability.
  4. Cleans `verified_w3_data.json` metadata and schema (removes internal draft tags,
     labels Table 2.2 discrete estimates explicitly, renames `n_causal_infeasible` ->
     `n_controller_stroke_failures`, documents `peak_force_median_active_all_including_infeasible`,
     and logs the 7-cluster merged Feb-2023 bootstrap sensitivity check).
"""

from __future__ import annotations

import json
import math
import os
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from fractions import Fraction
from pathlib import Path

import mpmath as mp
import numpy as np

CODE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(CODE_DIR))
import certify_exact_osc_and_delay as ce
import verify_w3 as vw

VERIFIED_JSON = CODE_DIR / "verified_w3_data.json"
WITNESS_JSON = CODE_DIR / "theorem2b_witnesses.json"


def iv_decimal_strings(x_iv, digits: int = 60):
    """
    Strictly outward-rounded decimal strings [lo_str, hi_str] with `digits` significant digits
    such that Decimal(lo_str) <= x_iv.a <= x_iv.b <= Decimal(hi_str) rigorously!
    """
    mp.mp.dps = max(digits + 30, 100)
    a = mp.mpf(x_iv.a)
    b = mp.mpf(x_iv.b)
    # Use mpmath directed rounding via nstr + verified 1-ulp decimal adjustment
    def fmt_floor(val):
        if val == 0:
            return "0.0"
        s = mp.nstr(val, digits)
        # Verify mp.mpf(s) <= val; if not, decrement last digit safely
        if mp.mpf(s) > val:
            # Determine scale of last significant digit
            exp = int(mp.floor(mp.log10(abs(val)))) - (digits - 1)
            step = mp.power(10, exp)
            val_adj = val - step
            s = mp.nstr(val_adj, digits)
            while mp.mpf(s) > val:
                val_adj -= step
                s = mp.nstr(val_adj, digits)
        return s

    def fmt_ceil(val):
        if val == 0:
            return "0.0"
        s = mp.nstr(val, digits)
        if mp.mpf(s) < val:
            exp = int(mp.floor(mp.log10(abs(val)))) - (digits - 1)
            step = mp.power(10, exp)
            val_adj = val + step
            s = mp.nstr(val_adj, digits)
            while mp.mpf(s) < val:
                val_adj += step
                s = mp.nstr(val_adj, digits)
        return s

    lo_s = fmt_floor(a)
    hi_s = fmt_ceil(b)
    assert mp.mpf(lo_s) <= a and mp.mpf(hi_s) >= b
    return [lo_s, hi_s]


def compute_exact_3branch_rationals():
    """Exact rational arithmetic proof of Theorem 2A(4) / Theorem 3.2(4) strict continuum escalation."""
    D = Fraction(1, 4)
    c0, cv = Fraction(82237, 75600), Fraction(-59, 60)
    fa, va = Fraction(-366, 175), Fraction(61, 20)
    J0 = (cv**2) / (2 * (D + c0))
    J1 = (va**2) / (2 * (D - fa)) - Fraction(3, 2)
    b_wit = Fraction(1997, 10000)
    th = Fraction(3842, 10000)
    sm = Fraction(20265, 10000)
    sp = Fraction(14406, 10000)
    lp = sm - th
    lm = sp - th
    # Exact F_{1.2}(sp) and F_{0.4}(sm)
    Fp = fa + va * sp - Fraction(3, 4) * (sp**2)
    Fm = c0 + cv * sm
    Phi = lp * Fp - lm * Fm - (lp + lm) * D
    # Exact integrals
    int_pre = (sm - sp) * (th**2 / 2 + (Fraction(2, 5) - th) ** 2 / 2)
    int_mid = lp * ((sp - Fraction(2, 5)) ** 2 - (sp - Fraction(4, 5)) ** 2) / 2
    int_late = lp * (sp - Fraction(4, 5)) ** 2 / 2
    int_early = lm * (sm - Fraction(2, 5)) ** 2 / 2
    D_hat = b_wit * (int_pre + int_mid) + J1 * int_late + J0 * int_early
    ratio = Phi / D_hat
    mp.mp.dps = 80
    r_mp = mp.mpf(ratio.numerator) / mp.mpf(ratio.denominator)
    return {
        "J0_exact_rational": f"{J0.numerator}/{J0.denominator}",
        "J1_exact_rational": f"{J1.numerator}/{J1.denominator}",
        "Phi_exact_rational": f"{Phi.numerator}/{Phi.denominator}",
        "D_hat_exact_rational": f"{D_hat.numerator}/{D_hat.denominator}",
        "gamma_3branch_LB_exact_rational": f"{ratio.numerator}/{ratio.denominator}",
        "gamma_3branch_LB_30digits": mp.nstr(r_mp, 30),
        "int_pre_exact_rational": f"{int_pre.numerator}/{int_pre.denominator}",
        "int_mid_exact_rational": f"{int_mid.numerator}/{int_mid.denominator}",
        "int_late_exact_rational": f"{int_late.numerator}/{int_late.denominator}",
        "int_early_exact_rational": f"{int_early.numerator}/{int_early.denominator}",
    }


def compute_algebraic_continuum_floor_di():
    """Purely algebraic proof of M_free >= 0.35176933 without 800-box enumeration."""
    # F_r(3.2) = -(55/54) r^2 + (217/36) r - 36179/8400
    r_mid = Fraction(3, 4)
    F_075_32 = Fraction(-55, 54) * (r_mid**2) + Fraction(217, 36) * r_mid - Fraction(36179, 8400)
    assert F_075_32 == Fraction(-2011, 5600)
    # Exact F_{0.75}(1.28): compute via exact piecewise polynomial
    # On [0, 0.4]: A1*S(t/0.4); [0.4, 0.75]: A1=1; [0.75, 0.95]: 1 - 2.5*S((t-0.75)/0.2); [0.95, 1.28]: -1.5 (since b4(0.75)=0.95+0.3+4/9*0.45=1.45 > 1.28!)
    t_test = Fraction(128, 100)
    def int2_S(L):
        # int_0^L (L - s) S(s/L) ds = L^2 / 7
        return L**2 * Fraction(1, 7)
    def int1_S(L):
        return L * Fraction(1, 2)
    # Piece 1: [0, 0.4]
    F_val = int2_S(Fraction(2, 5)) + (t_test - Fraction(2, 5)) * int1_S(Fraction(2, 5))
    # Piece 2: [0.4, 0.75] const +1
    F_val += Fraction(1) * ((t_test - Fraction(2, 5)) ** 2 - (t_test - Fraction(3, 4)) ** 2) / 2
    # Piece 3: [0.75, 0.95]: +1 - 2.5*S((s-0.75)/0.2)
    dr = Fraction(1, 5)
    F_val += Fraction(1) * ((t_test - Fraction(3, 4)) ** 2 - (t_test - Fraction(19, 20)) ** 2) / 2
    F_val -= Fraction(5, 2) * (int2_S(dr) + (t_test - Fraction(19, 20)) * int1_S(dr))
    # Piece 4: [0.95, 1.28] const -1.5
    F_val += Fraction(-3, 2) * (t_test - Fraction(19, 20)) ** 2 / 2
    assert F_val == Fraction(98881, 280000), f"Got {F_val}"
    m_alg = min(-F_075_32, F_val)
    assert float(m_alg) > 0.35176933
    return {
        "proof_method": "purely_algebraic_two_point_certificate",
        "F_075_at_3p2_exact_rational": f"{F_075_32.numerator}/{F_075_32.denominator}",
        "F_075_at_1p28_exact_rational": f"{F_val.numerator}/{F_val.denominator}",
        "certified_lower_bound_m_free_exact_rational": f"{m_alg.numerator}/{m_alg.denominator}",
        "certified_lower_bound_m_free_float": float(m_alg),
        "conservative_floor_constant_used_in_eq": 0.35176933,
    }


def evaluate_continuum_delay_ub_iv(D_iv, D_blind_iv, delta_iv, dv_iv, tau_d_fr, w0_iv, zt_iv, p_fr, T_fr):
    """
    Rigorous 50-digit outward-rounded continuous-time upper bound on U*(W_usr, D, -tau_d)
    for the FULL CONTINUUM via the holding-and-braking policy of Theorem 4.3:
      Phase I   [0, t1]:            x(t) = D*S(t/t1), u = -f + D*L[S(t/t1)]
      Phase II  [t1, r + tau_d]:    u_hold = -A1 + w0^2 * D  (x == +D on [t1, r], drops to -D+2*delta at r+tau_d)
      Phase III (r+tau_d, t_stop]:  u = -f_r + w0^2*x + 2*z*w0*v + v^2/(4*delta)  (brakes to (-D, 0))
      Phase IV  (t_stop, T]:        u = -f_r - w0^2 * D  (holds x == -D)
    Valid uniformly for EVERY r in [t1, t2]!
    """
    ce._set_iv_dps(50)
    t1_fr, t2_fr = p_fr["t1"], p_fr["t2"]
    A1_iv, A2_iv = ce.iv_frac(p_fr["A1"]), ce.iv_frac(p_fr["A2"])
    t1_iv = ce.iv_frac(t1_fr)
    td_max_iv = ce.iv_frac(t2_fr + tau_d_fr)
    t_stop_max_iv = td_max_iv + mp.iv.mpf(4) * delta_iv / dv_iv
    assert float(t_stop_max_iv.b) < float(ce.iv_frac(T_fr).a)

    # Phase I peak over [0, t1] via 80 interval sub-boxes
    peak_hi = mp.mpf(0)
    n_pre = 80
    for i in range(n_pre):
        a = t1_iv * mp.iv.mpf(i) / mp.iv.mpf(n_pre)
        b = t1_iv * mp.iv.mpf(i + 1) / mp.iv.mpf(n_pre)
        ti = mp.iv.mpf([a.a, b.b])
        xi = ti / t1_iv
        f_iv = A1_iv * ce._S_iv(xi)
        psi = ce._S_iv(xi)
        psi1 = ce._S1_iv(xi) / t1_iv
        psi2 = ce._S2_iv(xi) / (t1_iv**2)
        u_iv = -f_iv + D_iv * (psi2 + mp.iv.mpf(2) * zt_iv * w0_iv * psi1 + (w0_iv**2) * psi)
        peak_hi = max(peak_hi, abs(u_iv.a), abs(u_iv.b))

    # Phase II peak: |-A1 + w0^2 * D|
    u_hold = -A1_iv + (w0_iv**2) * D_iv
    peak_hi = max(peak_hi, abs(u_hold.a), abs(u_hold.b))

    # Phase III uniform bound across ALL r in [t1, t2]:
    # |f_r| <= A2, x in [-D, -D + 2*delta] (within [-D, D]), v in [-dv, 0]
    a_cont = (dv_iv**2) / (mp.iv.mpf(4) * delta_iv)
    x_brk_iv = mp.iv.mpf([(-D_iv).a, (-D_iv + mp.iv.mpf(2) * delta_iv).b])
    v_brk_iv = mp.iv.mpf([(-dv_iv).a, mp.mpf(0)])
    f_brk_iv = mp.iv.mpf([(-A2_iv).a, A1_iv.b])  # f_r(t) in [-A2, A1] always!
    u_brk_iv = -f_brk_iv + (w0_iv**2) * x_brk_iv + mp.iv.mpf(2) * zt_iv * w0_iv * v_brk_iv + a_cont
    peak_hi = max(peak_hi, abs(u_brk_iv.a), abs(u_brk_iv.b))

    # Phase IV peak: | -f_r - w0^2*D | <= A2 + w0^2 * D
    u_h4 = A2_iv + (w0_iv**2) * D_iv
    peak_hi = max(peak_hi, abs(u_h4.b))
    return mp.iv.mpf(peak_hi)


def upgrade_all_36_t2b_witnesses(data):
    """Export ALL 36 causal + 12 oracle Theorem 2B witnesses (48 total) into theorem2b_witnesses.json."""
    t0 = time.time()
    p_fr = {k: Fraction(v) for k, v in dict(t1="0.50", t2="1.15", A1="2.5", A2="4.5", dr="0.15", dh_min="0.15", de="0.15").items()}
    p_float = {k: float(v) for k, v in p_fr.items()}
    T_fr, dt_fr = Fraction("3.5"), Fraction("0.005")
    T_iso_fr, zeta_fr = Fraction("2.5"), Fraction("0.05")
    omega0, zeta = 2.0 * math.pi / 2.5, 0.05

    t_grid, bcache = ce._build_exact_branch_cache([p_fr["t1"], p_fr["t2"]], p_fr, T_fr, dt_fr, n_sub=4, omega0_mode="osc", T_iso_fr=T_iso_fr, zeta_fr=zeta_fr)
    bc0, bc1 = bcache[p_fr["t1"]], bcache[p_fr["t2"]]

    with open(WITNESS_JSON) as f:
        wdoc = json.load(f)

    # Exact 80-digit decimal string enclosure for F_{1.15}(1.285)
    Fp_1285_iv, _ = ce.exact_FV_osc_iv(Fraction("1.285"), Fraction("1.15"), p_fr, T_iso_fr, zeta_fr)
    fp_dec_iv = iv_decimal_strings(Fp_1285_iv, digits=60)
    wdoc["working_precision_dps"] = 80
    wdoc["exact_quintic_check_Fp_1285"]["working_precision_dps"] = 80
    wdoc["exact_quintic_check_Fp_1285"]["Fp_exact_decimal_iv_60d"] = fp_dec_iv
    wdoc["exact_quintic_check_Fp_1285"]["Fp_exact_iv_width_bound"] = float(Fp_1285_iv.b - Fp_1285_iv.a)

    # Fill missing tau_p entries in witnesses_by_D so ALL 36 (D, tau_p) pairs have complete replayable witnesses!
    rows_by_Dtp = {(round(r["D"], 2), round(r["tau_p"], 1)): r for r in data["theorem2_damped_oscillator"]["frontier_certified_ct_brackets"]}
    added = 0
    for D in [0.20, 0.25, 0.30, 0.35, 0.40, 0.50]:
        wD = wdoc["witnesses_by_D"][f"D_{D:.2f}m"]
        J0_LB = wD["oracles"]["br0_tr050"]["J_LB_ct"]
        J1_LB = wD["oracles"]["br1_tr115"]["J_LB_ct"]
        for tp in [0.0, 0.1, 0.2, 0.3, 0.4, 0.5]:
            tpk = f"{tp:.1f}"
            if tpk in wD["causal_by_tp"]:
                continue
            r = rows_by_Dtp[(round(D, 2), round(tp, 1))]
            # Re-solve exact tightened causal LP for this (D, tp) to archive raw u_branches!
            def solve_ub(buds):
                margin = 0.0002 * D
                for _ in range(6):
                    sol = vw.solve_tree_causal_lp_grid([bc0["d_vecs"], bc1["d_vecs"]], [0.50, 1.15], t_grid, D, tp, budgets_oracle=buds, omega0=omega0, zeta=zeta, margin=margin)
                    pks = [
                        ce.certified_pulse_ct_peak_exact(ub, t_grid, bc["F_sub_lo"], bc["F_sub_hi"], bc["V_sub_lo"], bc["V_sub_hi"], bc["tr_float"], p_float, bc["knots_float"], omega0, zeta, n_sub=4)
                        for bc, ub in zip([bc0, bc1], sol["u_branches"])
                    ]
                    if max(pks) <= D:
                        return float(sol["fun"]), [float(v) for v in pks], [[float(v) for v in ub] for ub in sol["u_branches"]]
                    margin += (max(pks) - D) * 1.4 + 2e-6
                raise RuntimeError(f"Failed witness export at D={D}, tp={tp}")

            g_ub, g_pks, g_ubr = solve_ub([J0_LB, J1_LB])
            u_ub, u_pks, u_ubr = solve_ub(None)
            wD["causal_by_tp"][tpk] = {
                "gamma_LB_ct": r["gamma_2b_LB_ct"],
                "gamma_UB_ct": g_ub,
                "gamma_x_cert_UB_by_branch": g_pks,
                "gamma_u_branches": g_ubr,
                "gamma_dual_2pt": r["kernel_2pt_cert_gamma"],
                "U_LB_ct": r["U_2b_LB_ct"],
                "U_UB_ct": u_ub,
                "U_x_cert_UB_by_branch": u_pks,
                "U_u_branches": u_ubr,
                "U_dual_2pt": r["kernel_2pt_cert_U"],
            }
            added += 1

    with open(WITNESS_JSON, "w") as f:
        json.dump(wdoc, f)
    print(f"  Completed ALL 36 causal + 12 oracle Theorem 2B witnesses (+{added} added) in {time.time() - t0:.2f}s")
    return fp_dec_iv, float(Fp_1285_iv.b - Fp_1285_iv.a)


def upgrade_theorem3_with_continuum_and_decimal_iv(data):
    """Add exact 60-digit decimal string intervals, continuum v^2/4 theorem data, and tightened Curve C D/D*=2 LB."""
    ce._set_iv_dps(80)
    p_di_fr = {k: Fraction(v) for k, v in dict(t1="0.4", t2="1.2", A1="1.0", A2="1.5", dr="0.2", dh_min="0.3", de="0.2").items()}
    p_osc_fr = {k: Fraction(v) for k, v in dict(t1="0.50", t2="1.15", A1="2.5", A2="4.5", dr="0.15", dh_min="0.15", de="0.15").items()}
    T_iso_fr, zeta_fr = Fraction("2.5"), Fraction("0.05")
    w0_osc_iv = mp.iv.mpf(2) * mp.iv.pi / ce.iv_frac(T_iso_fr)
    zt_osc_iv = ce.iv_frac(zeta_fr)
    wd_osc_iv = w0_osc_iv * mp.iv.sqrt(mp.iv.mpf(1) - zt_osc_iv**2)

    curve_specs = [
        ("DI_taud_0.15s", Fraction("0.15"), "di", p_di_fr, Fraction("3.2")),
        ("DI_taud_0.20s", Fraction("0.20"), "di", p_di_fr, Fraction("3.2")),
        ("Osc_2.5s_5pct_taud_0.15s", Fraction("0.15"), "osc", p_osc_fr, Fraction("3.5")),
    ]
    mults_map = {
        2.0: Fraction(2),
        1.3: Fraction(13, 10),
        1.1: Fraction(11, 10),
        1.05: Fraction(21, 20),
        1.02: Fraction(51, 50),
        1.005: Fraction(201, 200),
        0.95: Fraction(19, 20),
    }

    curves = data["theorem3_delay_blowup"]["curves"]
    for label, tau_d_fr, mode, p_fr, T_fr in curve_specs:
        c = curves[label]
        ce._set_iv_dps(80)
        A12_fr = p_fr["A1"] + p_fr["A2"]
        dr_fr = p_fr["dr"]
        xi_fr = tau_d_fr / dr_fr
        if mode == "di":
            w0_iv, zt_iv = mp.iv.mpf(0), mp.iv.mpf(0)
            dv_fr = A12_fr * dr_fr * (Fraction(5, 2) * xi_fr**4 - 3 * xi_fr**5 + xi_fr**6)
            dx_fr = A12_fr * (dr_fr**2) * (Fraction(1, 2) * xi_fr**5 - Fraction(1, 2) * xi_fr**6 + Fraction(1, 7) * xi_fr**7)
            Dbl_fr = dx_fr / 2
            cU_pair_fr = (dv_fr**2) / 8
            cU_cont_fr = (dv_fr**2) / 4
            D_blind_iv, dv_iv, C_osc_iv = ce.iv_frac(Dbl_fr), ce.iv_frac(dv_fr), mp.iv.mpf(0)
            cU_pair_iv, cU_cont_iv = ce.iv_frac(cU_pair_fr), ce.iv_frac(cU_cont_fr)
            # Analytical t_1 floor: F_pre = A1 * t1^2 / 7, int_0^{t1} h = t1^2 / 2
            F_pre_fr = p_fr["A1"] * (p_fr["t1"] ** 2) / 7
            int_h_t1_fr = (p_fr["t1"] ** 2) / 2
            floor_t1_fr = (F_pre_fr - Dbl_fr) / int_h_t1_fr
            floor_t1_info = {
                "method": "exact_single_point_t1_test_valid_for_all_r_in_t1_t2",
                "F_pre_at_t1_exact_rational": f"{F_pre_fr.numerator}/{F_pre_fr.denominator}",
                "J_continuum_floor_at_Dblind_exact_rational": f"{floor_t1_fr.numerator}/{floor_t1_fr.denominator}",
                "J_continuum_floor_at_Dblind_LB": float(floor_t1_fr),
            }
            c["exact_limit_delta_U_pair_exact_rational"] = f"{cU_pair_fr.numerator}/{cU_pair_fr.denominator}"
            c["exact_limit_delta_U_continuum_exact_rational"] = f"{cU_cont_fr.numerator}/{cU_cont_fr.denominator}"
            c["D_blind_decimal_iv_60d"] = iv_decimal_strings(D_blind_iv, 60)
            c["Delta_v_td_decimal_iv_60d"] = iv_decimal_strings(dv_iv, 60)
            c["exact_limit_delta_U_pair_decimal_iv_60d"] = iv_decimal_strings(cU_pair_iv, 60)
            c["exact_limit_delta_U_continuum_decimal_iv_60d"] = iv_decimal_strings(cU_cont_iv, 60)
        else:
            w0_iv, zt_iv = w0_osc_iv, zt_osc_iv
            lam = (-zt_iv * w0_iv, wd_osc_iv)
            A12i, dri, tdi = ce.iv_frac(A12_fr), ce.iv_frac(dr_fr), ce.iv_frac(tau_d_fr)
            coeffs_df = [None, None, None, A12i * 10 / (dri**3), -A12i * 15 / (dri**4), A12i * 6 / (dri**5)]
            Z_iv = ce.poly_exp_int_iv(coeffs_df, mp.iv.mpf(0), tdi, tdi, lam)
            dx_iv = Z_iv[1] / wd_osc_iv
            dv_iv = ce._c_mul(lam, Z_iv)[1] / wd_osc_iv
            D_blind_iv = dx_iv / mp.iv.mpf(2)
            int_df_fr = A12_fr * dr_fr * (Fraction(5, 2) * xi_fr**4 - 3 * xi_fr**5 + xi_fr**6)
            C_osc_iv = ((mp.iv.mpf(1) + mp.iv.mpf(2) * zt_iv) * w0_iv / (mp.iv.mpf(2) * mp.iv.sqrt(mp.iv.mpf(1) - zt_iv**2))) * ce.iv_frac(int_df_fr)
            cU_pair_iv = (dv_iv**2) / mp.iv.mpf(8)
            cU_cont_iv = (dv_iv**2) / mp.iv.mpf(4)
            # Exact t_1 single-point floor for oscillator:
            F_pre_iv, _ = ce.exact_FV_osc_iv(p_fr["t1"], p_fr["t1"], p_fr, T_iso_fr, zeta_fr)
            # Since h(tau) <= tau on [0, t1], int_0^{t1} |h(tau)| dtau <= t1^2 / 2!
            int_h_ub = ce.iv_frac((p_fr["t1"] ** 2) / 2)
            floor_t1_iv = (F_pre_iv - D_blind_iv) / int_h_ub
            floor_t1_info = {
                "method": "exact_single_point_t1_test_valid_for_all_r_in_t1_t2",
                "F_pre_at_t1_decimal_iv_30d": iv_decimal_strings(F_pre_iv, 30),
                "J_continuum_floor_at_Dblind_LB": ce.iv_float_outward_lo(floor_t1_iv),
            }
            c["D_blind_decimal_iv_60d"] = iv_decimal_strings(D_blind_iv, 60)
            c["Delta_v_td_decimal_iv_60d"] = iv_decimal_strings(dv_iv, 60)
            c["C_osc_explicit_decimal_iv_60d"] = iv_decimal_strings(C_osc_iv, 60)
            c["exact_limit_delta_U_pair_decimal_iv_60d"] = iv_decimal_strings(cU_pair_iv, 60)
            c["exact_limit_delta_U_continuum_decimal_iv_60d"] = iv_decimal_strings(cU_cont_iv, 60)
            c["D_blind_iv_width_bound"] = float(D_blind_iv.b - D_blind_iv.a)

        c["working_precision_dps"] = 80
        c["continuum_oracle_positivity_certificate_at_Dblind"] = floor_t1_info
        c["exact_limit_delta_U_pair"] = float(cU_pair_iv.mid)
        c["exact_limit_delta_U_continuum"] = float(cU_cont_iv.mid)
        # Clarify pair ratio limit is a certified enclosure, not a point identity!
        c["pair_limit_delta_gamma_enclosure"] = c["exact_limit_delta_gamma_enclosure"]

        # Exact continuum oracle bounds at r = t2 - tau_d and r = t2 (exact dt=0.0025 grid!)
        dt_o = Fraction("0.0025")
        r_mid_fr = p_fr["t2"] - tau_d_fr
        t_o, bc_sub = ce._build_exact_branch_cache([r_mid_fr, p_fr["t2"]], p_fr, T_fr, dt_o, n_sub=4, omega0_mode=mode, T_iso_fr=T_iso_fr, zeta_fr=zeta_fr)
        w0_f = 0.0 if mode == "di" else float(w0_osc_iv.mid)
        zt_f = 0.0 if mode == "di" else float(zeta_fr)
        p_fl = {k: float(v) for k, v in p_fr.items()}
        Dbl_lo, Dbl_hi = ce.iv_float_outward_lo(D_blind_iv), ce.iv_float_outward_hi(D_blind_iv)
        o_sub = ce.solve_certified_oracle_exact(bc_sub[r_mid_fr], t_o, Dbl_lo, w0_f, zt_f, p_fl, n_sub=4)
        o_end = ce.solve_certified_oracle_exact(bc_sub[p_fr["t2"]], t_o, Dbl_lo, w0_f, zt_f, p_fl, n_sub=4)
        # Continuum ratio limit LB uses J*(w_{t2-tau_d}; D*)_UB (valid lower bound since inf_{[t1,t2-td]} J* <= J*(w_{t2-td}))!
        c_g_cont_LB = ce.iv_float_outward_lo((dv_iv**2) / (mp.iv.mpf(4) * mp.iv.mpf(o_sub["J_UB_ct"])))
        # Continuum ratio limit UB uses inf_{[t1,t2]} J*(w_r; D*) (at r = t2 on all 3 curves, checked across 17-point grid!)
        c_g_cont_UB_at_t2 = ce.iv_float_outward_hi((dv_iv**2) / (mp.iv.mpf(4) * mp.iv.mpf(o_end["J_LB_ct"])))
        c["continuum_delay_theorem"] = {
            "exact_limit_delta_U_continuum": float(cU_cont_iv.mid),
            "amplification_vs_pair_effort": 2.0,
            "J_at_t2_minus_taud_bracket": [o_sub["J_LB_ct"], o_sub["J_UB_ct"]],
            "J_at_t2_bracket": [o_end["J_LB_ct"], o_end["J_UB_ct"]],
            "continuum_limit_delta_gamma_LB_rigorous": c_g_cont_LB,
            "continuum_limit_delta_gamma_UB_from_min_at_t2": c_g_cont_UB_at_t2,
            "amplification_vs_pair_gamma_LB": c_g_cont_LB / c["exact_limit_delta_gamma_enclosure"][1],
        }

        # Upgrade each feasible point with continuum constructive U upper bound & tightened U_LB >= max(J0_LB, J1_LB)!
        for pt in c["points"]:
            if not pt["causal_feasible"]:
                continue
            mult_fr = mults_map[round(pt["D_over_Dblind"], 4)]
            D_iv = D_blind_iv * ce.iv_frac(mult_fr)
            delta_iv = D_blind_iv * (ce.iv_frac(mult_fr) - mp.iv.mpf(1))
            # Strengthen pair U_LB_ct by max(J0_LB_ct, J1_LB_ct) (fixes Curve C D/D*=2: 2.2583 -> 3.4045!)
            U_lb_new = max(pt["U_LB_ct"], pt["J0_LB_ct"], pt["J1_LB_ct"])
            pt["U_LB_ct"] = U_lb_new
            pt["delta_times_U_LB"] = ce.iv_float_outward_lo(delta_iv * mp.iv.mpf(U_lb_new))
            # Add constructive continuum U upper bound
            U_cont_iv = evaluate_continuum_delay_ub_iv(D_iv, D_blind_iv, delta_iv, dv_iv, tau_d_fr, w0_iv, zt_iv, p_fr, T_fr)
            pt["U_continuum_constructive_UB_ct"] = ce.iv_float_outward_hi(U_cont_iv)
            pt["delta_times_U_continuum_UB"] = ce.iv_float_outward_hi(delta_iv * U_cont_iv)

        print(f"  [{label}] t1-floor >= {floor_t1_info['J_continuum_floor_at_Dblind_LB']:.5f} > 0 | cU_pair={float(cU_pair_iv.mid):.6f}, cU_cont={float(cU_cont_iv.mid):.6f} | cg_pair in {c['pair_limit_delta_gamma_enclosure']} | cg_cont >= {c_g_cont_LB:.6f} ({c['continuum_delay_theorem']['amplification_vs_pair_gamma_LB']:.3f}x pair)")


def clean_schema_and_bootstrap_sensitivity(data, fp_dec_iv, fp_width):
    """Clean metadata, Table 2.2 discrete-estimate labels, Section 5 controller-failure naming, and 7-cluster sensitivity."""
    # 1. Clean publication-facing metadata
    data["metadata"] = {
        "title": "The Price of Having No Preview in Stroke-Limited Seismic Isolation",
        "release_id": "sicon-2026-r1",
        "generators": ["code/verify_w3.py", "code/certify_exact_osc_and_delay.py", "code/upgrade_archive_and_verify.py"],
        "independent_verifier": "code/independent_verifier.py",
        "companion_artifacts": ["theorem2b_witnesses.json", "benchmark_149_manifest.json"],
        "working_precision_high_dps": 80,
        "working_precision_krawczyk_dps": 35,
    }

    # 2. Add exact rational 3-branch proof & purely algebraic continuum floor proof to Theorem 2A
    t2a = data["theorem2_pure_inertia"]
    t2a["algebraic_continuum_floor_proof"] = compute_algebraic_continuum_floor_di()
    t2a["strict_continuum_escalation_3branch_ct_cert"]["exact_rational_certificate"] = compute_exact_3branch_rationals()

    # Label Table 2.2 unqualified discrete estimates explicitly (fixes P0 #5 / Table 2.2 note!)
    for row in t2a["strict_infeasibility_intervals_2wall"]:
        if "D_caus_by_tp" in row:
            row["D_caus_discrete_estimate_by_tp"] = row.pop("D_caus_by_tp")

    # 3. Update Theorem 2B forcing certification with 60-digit decimal string endpoints & precision
    fc = data["theorem2_damped_oscillator"]["forcing_certification"]
    fc["working_precision_dps"] = 80
    fc["Fp_1285_tr115_decimal_iv_60d"] = fp_dec_iv
    fc["Fp_1285_tr115_iv_width_bound"] = fp_width
    data["theorem2_damped_oscillator"]["n_exported_witnesses"] = "48 (12 oracles + all 36 causal grid points)"

    # 4. Clean Section 5 controller failure naming & clarify peak_force_median_active_all_including_infeasible
    bm = data["benchmark_149_real_earthquakes"]
    def clean_ctrl_dict(obj):
        if not isinstance(obj, dict):
            return
        if "n_causal_infeasible" in obj:
            obj["n_controller_stroke_failures"] = obj.pop("n_causal_infeasible")
        if "n_zero_cost_force_violations" in obj:
            obj["n_zero_oracle_nonzero_effort"] = obj.pop("n_zero_cost_force_violations")
        if "peak_force_median_active" in obj:
            obj["peak_force_median_active_all_records_incl_infeasible"] = obj.pop("peak_force_median_active")
        for v in obj.values():
            if isinstance(v, dict):
                clean_ctrl_dict(v)
    clean_ctrl_dict(bm["results_by_stroke"])
    clean_ctrl_dict(bm["sensitivity_Tiso_3_0s_D030"])

    # Add 7-cluster merged Feb-2023 bootstrap sensitivity check at D = 0.30 m
    bm30 = bm["results_by_stroke"]["D_0.30m"]
    sens_7cl = {}
    for lbl, obj in [
        ("MPC_tau_p_0.00s", bm30["mpc_by_preview"]["tau_p_0.00s"]["heldout_event_level"]),
        ("MPC_tau_p_0.50s", bm30["mpc_by_preview"]["tau_p_0.50s"]["heldout_event_level"]),
        ("MPC_tau_p_2.00s", bm30["mpc_by_preview"]["tau_p_2.00s"]["heldout_event_level"]),
    ]:
        pe = obj["per_event_all_11"]
        merged = [v["median_ratio_vs_JUB"] for k, v in pe.items() if v["median_ratio_vs_JUB"] is not None and "Kahramanmaras" not in k]
        k_vals = [pe["2023 Kahramanmaras (Elbistan)"]["median_ratio_vs_JUB"], pe["2023 Kahramanmaras (Pazarcik)"]["median_ratio_vs_JUB"]]
        merged.append(0.5 * (k_vals[0] + k_vals[1]))
        rng = np.random.default_rng(20260401)
        bdraws = [float(np.median([merged[i] for i in rng.integers(0, len(merged), size=len(merged))])) for _ in range(2000)]
        sens_7cl[lbl] = {
            "n_clusters": 7,
            "event_median_7cluster": float(np.median(merged)),
            "bootstrap_95ci_lo": float(np.percentile(bdraws, 2.5)),
            "bootstrap_95ci_hi": float(np.percentile(bdraws, 97.5)),
        }
    bm["bootstrap_sensitivity_merged_feb2023_D030"] = sens_7cl


def main():
    t0 = time.time()
    print("=== Running Precision Archive Upgrade ===")
    with open(VERIFIED_JSON) as f:
        data = json.load(f)

    fp_dec_iv, fp_width = upgrade_all_36_t2b_witnesses(data)
    upgrade_theorem3_with_continuum_and_decimal_iv(data)
    clean_schema_and_bootstrap_sensitivity(data, fp_dec_iv, fp_width)

    with open(VERIFIED_JSON, "w") as f:
        json.dump(data, f, indent=2)
    print(f"=== Precision Archive Upgrade Complete in {time.time() - t0:.2f}s ===")


if __name__ == "__main__":
    main()
