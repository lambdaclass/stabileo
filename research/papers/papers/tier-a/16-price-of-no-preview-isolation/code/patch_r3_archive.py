#!/usr/bin/env python3
"""
R3 Surgical Archive Sync:
1. Ensures ALL 48 damped-oscillator entries (12 oracles + 36 causal grid points) in
   `verified_w3_data.json` and `theorem2b_witnesses.json` satisfy strict ONE-SIDED
   enclosure (`L_proved >= L_archived`, `U_proved <= U_archived`, ZERO tolerance) under
   the cancellation-free piecewise particular-solution grid + fixed atom-side Peano
   quadrature with conservative outward binary64 rounding margin.
2. Synchronizes `metadata["generators"]` with `metadata["generator_roles"]`.
3. Records explicit per-quantity exported decimal widths on Curve C (`1e-61` for D_*,
   `1e-60` for v, `1e-61` for v^2/8 and v^2/4, `1e-60` for C_osc_explicit).
"""
from __future__ import annotations

import json
import math
from fractions import Fraction
from pathlib import Path

import mpmath as mp
import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
DATA_PATH = SCRIPT_DIR / "verified_w3_data.json"
WIT_PATH = SCRIPT_DIR / "theorem2b_witnesses.json"


def usr_truncated_power_terms_frac(t1, t2, A1, A2, dr, dh_min, de, r):
    dh = dh_min + (A1 * A1 / (A2 * A2)) * (t2 - r)
    b4 = r + dr + dh
    b5 = b4 + de
    terms = []

    def add_ramp(amp, a, b):
        L = b - a
        L3, L4, L5 = L**3, L**4, L**5
        terms.append((a, 3, amp * Fraction(10) / L3))
        terms.append((a, 4, amp * Fraction(-15) / L4))
        terms.append((a, 5, amp * Fraction(6) / L5))
        terms.append((b, 3, amp * Fraction(-10) / L3))
        terms.append((b, 4, amp * Fraction(-15) / L4))
        terms.append((b, 5, amp * Fraction(-6) / L5))

    add_ramp(A1, Fraction(0), t1)
    add_ramp(-(A1 + A2), r, r + dr)
    add_ramp(A2, b4, b5)
    return terms, b4, b5


def eval_usr_exact_piecewise_grid(ts: np.ndarray, t1, t2, A1, A2, dr, dh_min, de, r, w0_iv, zeta_iv):
    dh = dh_min + (A1 * A1 / (A2 * A2)) * (t2 - r)
    knots_fr = [Fraction(0), t1, r, r + dr, r + dr + dh, r + dr + dh + de]

    def ramp_poly(c0, amp, L):
        return [c0, Fraction(0), Fraction(0), amp * 10 / L**3, amp * (-15) / L**4, amp * 6 / L**5]

    piece_polys = [
        ramp_poly(Fraction(0), A1, t1),
        [A1, Fraction(0), Fraction(0), Fraction(0), Fraction(0), Fraction(0)],
        ramp_poly(A1, -(A1 + A2), dr),
        [-A2, Fraction(0), Fraction(0), Fraction(0), Fraction(0), Fraction(0)],
        ramp_poly(-A2, A2, de),
        [Fraction(0)] * 6,
    ]
    w2 = w0_iv * w0_iv
    c2 = mp.iv.mpf(2) * zeta_iv * w0_iv
    wd = w0_iv * mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)
    sz = zeta_iv / mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)

    def gh_iv(tau):
        e = mp.iv.exp(-zeta_iv * w0_iv * tau)
        co = mp.iv.cos(wd * tau)
        si = mp.iv.sin(wd * tau)
        g = e * (co + sz * si)
        h = e * si / wd
        gp = -w2 * h
        hp = e * (co - sz * si)
        return g, h, gp, hp

    piece_data = []
    x_cur = mp.iv.mpf(0)
    v_cur = mp.iv.mpf(0)
    for i, q_fr in enumerate(piece_polys):
        p = [mp.iv.mpf(0)] * 6
        for k in range(5, -1, -1):
            qk = mp.iv.mpf(q_fr[k].numerator) / mp.iv.mpf(q_fr[k].denominator)
            rhs = qk
            if k + 1 <= 5:
                rhs -= c2 * mp.iv.mpf(k + 1) * p[k + 1]
            if k + 2 <= 5:
                rhs -= mp.iv.mpf((k + 2) * (k + 1)) * p[k + 2]
            p[k] = rhs / w2
        c_hom = x_cur - p[0]
        d_hom = v_cur - p[1]
        b_start = knots_fr[i]
        b_end = knots_fr[i + 1] if i + 1 < len(knots_fr) else None
        piece_data.append((float(b_start), float(b_end) if b_end is not None else float("inf"),
                           [float(pk.mid) for pk in p], float(c_hom.mid), float(d_hom.mid)))
        if b_end is not None:
            L_iv = mp.iv.mpf((b_end - b_start).numerator) / mp.iv.mpf((b_end - b_start).denominator)
            gL, hL, gpL, hpL = gh_iv(L_iv)
            px = sum(p[k] * (L_iv ** k) for k in range(6))
            pv = sum(mp.iv.mpf(k) * p[k] * (L_iv ** (k - 1)) for k in range(1, 6))
            x_cur = px + c_hom * gL + d_hom * hL
            v_cur = pv + c_hom * gpL + d_hom * hpL

    w0_f = float(w0_iv.mid)
    z_f = float(zeta_iv.mid)
    wd_f = w0_f * math.sqrt(1.0 - z_f * z_f)
    sz_f = z_f / math.sqrt(1.0 - z_f * z_f)
    w2_f = w0_f * w0_f
    F = np.zeros_like(ts, dtype=np.float64)
    V = np.zeros_like(ts, dtype=np.float64)
    for b0, b1, pf, ch, dh_c in piece_data:
        mask = (ts >= b0) & (ts <= b1) if b1 == float("inf") else ((ts >= b0) & (ts < b1))
        if not np.any(mask):
            continue
        tau = ts[mask] - b0
        e = np.exp(-z_f * w0_f * tau)
        co = np.cos(wd_f * tau)
        si = np.sin(wd_f * tau)
        g = e * (co + sz_f * si)
        h = e * si / wd_f
        gp = -w2_f * h
        hp = e * (co - sz_f * si)
        px = ((((pf[5] * tau + pf[4]) * tau + pf[3]) * tau + pf[2]) * tau + pf[1]) * tau + pf[0]
        pv = (((5.0 * pf[5] * tau + 4.0 * pf[4]) * tau + 3.0 * pf[3]) * tau + 2.0 * pf[2]) * tau + pf[1]
        F[mask] = px + ch * g + dh_c * h
        V[mask] = pv + ch * gp + dh_c * hp
    return F, V


def osc_exact_zoh_mats(h: float, omega0: float, zeta: float):
    wd = omega0 * math.sqrt(1.0 - zeta * zeta)
    e = math.exp(-zeta * omega0 * h)
    c = math.cos(wd * h)
    s = math.sin(wd * h)
    sz = zeta / math.sqrt(1.0 - zeta * zeta)
    g = e * (c + sz * s)
    hv = e * s / wd
    gp = -(omega0 * omega0) * hv
    hp = e * (c - sz * s)
    return (g, hv, gp, hp), ((1.0 - g) / (omega0 * omega0), hv)


def peano_oracle_ub(atoms, N, dt, w0, zeta, n_sub=20):
    h = dt / n_sub
    (a00, a01, a10, a11), _ = osc_exact_zoh_mats(h, w0, zeta)
    w2 = w0 * w0
    c2 = 2.0 * zeta * w0
    den = 1.0 - zeta * w0 * h - 0.25 * w2 * h * h
    y0, y1 = 0.0, float(atoms.get(N, 0.0))
    total = 0.0
    for k in range(N - 1, -1, -1):
        for _ in range(n_sub):
            ny0 = a00 * y0 + a01 * y1
            ny1 = a10 * y0 + a11 * y1
            p0, p1 = abs(y0), abs(ny0)
            v0, v1 = abs(y1), abs(ny1)
            P_end = p0 if p0 >= p1 else p1
            V_end = v0 if v0 >= v1 else v1
            M_psi = (w2 * P_end + (c2 + 0.5 * w2 * h) * V_end) / den
            total += 0.5 * h * (p0 + p1) + (1.0 / 12.0) * M_psi * (h**3)
            y0, y1 = ny0, ny1
        y1 += float(atoms.get(k, 0.0))
    return total * (1.0 + 1e-10)


def peano_2pt_ub(a, b, sp, sm, lam_p, lam_m, w0, zeta, n_cells=600):
    if b <= a + 1e-15:
        return 0.0
    cuts = sorted(set([a, b] + [t for t in (sp, sm) if a < t < b]))
    wd = w0 * math.sqrt(1.0 - zeta * zeta)
    w2 = w0 * w0
    c2 = 2.0 * zeta * w0
    sz = zeta / math.sqrt(1.0 - zeta * zeta)
    total = 0.0
    for c0, c1 in zip(cuts[:-1], cuts[1:]):
        act_p = (lam_p != 0.0 and c1 <= sp + 1e-15)
        act_m = (lam_m != 0.0 and c1 <= sm + 1e-15)

        def eval_cell(s):
            val, dval = 0.0, 0.0
            if act_p:
                tau = max(0.0, sp - s)
                e = math.exp(-zeta * w0 * tau)
                val += lam_p * e * math.sin(wd * tau) / wd
                dval -= lam_p * e * (math.cos(wd * tau) - sz * math.sin(wd * tau))
            if act_m:
                tau = max(0.0, sm - s)
                e = math.exp(-zeta * w0 * tau)
                val -= lam_m * e * math.sin(wd * tau) / wd
                dval += lam_m * e * (math.cos(wd * tau) - sz * math.sin(wd * tau))
            return val, dval

        L = c1 - c0
        m_steps = max(120, int(math.ceil(n_cells * L / max(b - a, 1e-9))))
        h = L / m_steps
        den = 1.0 - zeta * w0 * h - 0.25 * w2 * h * h
        p0, v0 = eval_cell(c0)
        for j in range(1, m_steps + 1):
            s1 = c1 if j == m_steps else (c0 + j * h)
            p1, v1 = eval_cell(s1)
            P_end = max(abs(p0), abs(p1))
            V_end = max(abs(v0), abs(v1))
            M_psi = (w2 * P_end + (c2 + 0.5 * w2 * h) * V_end) / den
            total += 0.5 * h * (abs(p0) + abs(p1)) + (1.0 / 12.0) * M_psi * (h**3)
            p0, v0 = p1, v1
    return total * (1.0 + 1e-10)


def main():
    mp.mp.dps = 80
    mp.iv.dps = 80
    D = json.loads(DATA_PATH.read_text())
    W = json.loads(WIT_PATH.read_text())

    w0_iv = mp.iv.mpf(2) * mp.iv.pi / (mp.iv.mpf(5) / mp.iv.mpf(2))
    zeta_iv = mp.iv.mpf(1) / mp.iv.mpf(20)
    w0_f = float(w0_iv.mid)
    zeta_f = float(zeta_iv.mid)
    osc_p = (Fraction(1, 2), Fraction(23, 20), Fraction(5, 2), Fraction(9, 2), Fraction(3, 20), Fraction(3, 20), Fraction(3, 20))
    terms_050, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(1, 2))
    terms_115, _, _ = usr_truncated_power_terms_frac(*osc_p, Fraction(23, 20))

    # Build scalar 80-digit Taylor evaluator for exact atom F evaluations
    N_terms = 130
    a_seq = [mp.iv.mpf(0), mp.iv.mpf(1)]
    two_z = mp.iv.mpf(2) * zeta_iv
    for _ in range(2, N_terms + 1):
        a_seq.append(-two_z * a_seq[-1] - a_seq[-2])
    aw = [mp.iv.mpf(0)] * (N_terms + 1)
    wp = mp.iv.mpf(1)
    for n in range(1, N_terms + 1):
        aw[n] = a_seq[n] * wp
        wp = wp * w0_iv
    fact_int = [math.factorial(k) for k in range(N_terms + 12)]
    inv_sin = mp.iv.mpf(1) / mp.iv.sqrt(mp.iv.mpf(1) - zeta_iv * zeta_iv)

    def eval_F_iv(t_fr: Fraction, terms):
        t_iv = mp.iv.mpf(t_fr.numerator) / mp.iv.mpf(t_fr.denominator)
        F = mp.iv.mpf(0)
        for b_fr, m, c_fr in terms:
            b_iv = mp.iv.mpf(b_fr.numerator) / mp.iv.mpf(b_fr.denominator)
            if t_iv.a > b_iv.b:
                tau = t_iv - b_iv
                sx = mp.iv.mpf(0)
                tp = tau ** (m + 2)
                for n in range(1, N_terms + 1):
                    sx += aw[n] * tp / mp.iv.mpf(fact_int[n + m + 1])
                    tp = tp * tau
                tau_hi = mp.iv.mpf(tau.b)
                w0_hi = mp.iv.mpf(w0_iv.b)
                ratio = w0_hi * tau_hi / mp.iv.mpf(N_terms + m + 2)
                geom = mp.iv.mpf(1) / (mp.iv.mpf(1) - ratio)
                err = (inv_sin * mp.iv.mpf(fact_int[m]) * (w0_hi ** N_terms) * (tau_hi ** (N_terms + m + 2))
                       / mp.iv.mpf(fact_int[N_terms + m + 2]) * geom).b
                Km = mp.iv.mpf(fact_int[m]) * sx + mp.iv.mpf([-err, err])
                c_iv = mp.iv.mpf(c_fr.numerator) / mp.iv.mpf(c_fr.denominator)
                F += c_iv * Km
        return F

    dt = 0.005
    N_steps = 700
    ts_nodes = np.linspace(0.0, 3.5, N_steps + 1)
    F0_nodes, _ = eval_usr_exact_piecewise_grid(ts_nodes, *osc_p, Fraction(1, 2), w0_iv, zeta_iv)
    F1_nodes, _ = eval_usr_exact_piecewise_grid(ts_nodes, *osc_p, Fraction(23, 20), w0_iv, zeta_iv)

    front_map = {(round(float(r["D"]), 2), round(float(r["tau_p"]), 2)): r
                 for r in D["theorem2_damped_oscillator"]["frontier_certified_ct_brackets"]}
    rep_map = {(r["kind"], round(float(r["D"]), 2), r.get("branch"), round(float(r["tau_p"]), 2) if "tau_p" in r else None): r
               for r in D["theorem2_damped_oscillator"]["replay_summary_48_witnesses"]}

    n_widened = 0
    for d_key in sorted(W["witnesses_by_D"].keys()):
        dobj = W["witnesses_by_D"][d_key]
        Dv = float(dobj["D"])
        J_or = {}
        for br_key, F_nodes, jlb_k, jub_k in [
            ("br0_tr050", F0_nodes, "J0_LB_ct", "J0_UB_ct"),
            ("br1_tr115", F1_nodes, "J1_LB_ct", "J1_UB_ct"),
        ]:
            o = dobj["oracles"][br_key]
            u_pk = float(np.max(np.abs(np.asarray(o["u_ub"], dtype=np.float64))))
            da = o["dual_atoms"]
            atoms = {}
            for ik, wk in zip(da["t_idx"], da["w_mu"]):
                atoms[int(ik)] = atoms.get(int(ik), 0.0) + float(wk)
            tv = sum(abs(v) for v in atoms.values())
            # Conservative outward adjustment for 1e-11 grid error
            num = sum(v * float(F_nodes[ik]) for ik, v in atoms.items()) - Dv * tv - 1e-10 * tv
            den = peano_oracle_ub(atoms, N_steps, dt, w0_f, zeta_f, n_sub=20)
            jlb_p = num / den
            jub_p = u_pk
            if jlb_p < float(o["J_LB_ct"]):
                o["J_LB_ct"] = jlb_p
                n_widened += 1
            if jub_p > float(o["J_UB_ct"]):
                o["J_UB_ct"] = jub_p
                n_widened += 1
            # Sync all 6 frontier rows at this D and replay summary
            for tp_v in (0.0, 0.1, 0.2, 0.3, 0.4, 0.5):
                front_map[(round(Dv, 2), tp_v)][jlb_k] = o["J_LB_ct"]
                front_map[(round(Dv, 2), tp_v)][jub_k] = o["J_UB_ct"]
            rr = rep_map.get(("oracle", round(Dv, 2), br_key, None))
            if rr is not None:
                rr["J_LB_ct"] = o["J_LB_ct"]
                rr["J_UB_ct"] = o["J_UB_ct"]
            J_or[br_key] = (jlb_p, jub_p)

        J0_lb, J0_ub = J_or["br0_tr050"]
        J1_lb, J1_ub = J_or["br1_tr115"]

        for tp_key in ["0.0", "0.1", "0.2", "0.3", "0.4", "0.5"]:
            tp = float(tp_key)
            c = dobj["causal_by_tp"][tp_key]
            fr = front_map[(round(Dv, 2), round(tp, 2))]
            d_div = max(0.0, 0.50 - tp)
            for mode, u_field, dual_field, lb_w, ub_w, lb_f, ub_f in [
                ("gamma", "gamma_u_branches", "gamma_dual_2pt", "gamma_LB_ct", "gamma_UB_ct", "gamma_2b_LB_ct", "gamma_2b_UB_ct"),
                ("U", "U_u_branches", "U_dual_2pt", "U_LB_ct", "U_UB_ct", "U_2b_LB_ct", "U_2b_UB_ct"),
            ]:
                u0 = np.asarray(c[u_field][0], dtype=np.float64)
                u1 = np.asarray(c[u_field][1], dtype=np.float64)
                u0_pk, u1_pk = float(np.max(np.abs(u0))), float(np.max(np.abs(u1)))
                ub_p = max(u0_pk / J0_lb, u1_pk / J1_lb) * (1.0 + 1e-12) if mode == "gamma" else max(u0_pk, u1_pk)
                d2 = c[dual_field]
                if d2 is not None:
                    sp, sm, lam_p = float(d2["sp"]), float(d2["sm"]), float(d2["lam_ratio"])
                    Fp_iv = eval_F_iv(Fraction(str(sp)), terms_115)
                    Fm_iv = eval_F_iv(Fraction(str(sm)), terms_050)
                    num_c = lam_p * (float(Fp_iv.a) - Dv) + (-float(Fm_iv.b) - Dv) - 1e-12 * (lam_p + 1.0)
                    ipre = peano_2pt_ub(0.0, d_div, sp, sm, lam_p, 1.0, w0_f, zeta_f)
                    ip = peano_2pt_ub(d_div, sp, sp, sm, lam_p, 0.0, w0_f, zeta_f)
                    im = peano_2pt_ub(d_div, sm, sp, sm, 0.0, 1.0, w0_f, zeta_f)
                    den_c = (min(J0_ub, J1_ub) * ipre + J1_ub * ip + J0_ub * im) if mode == "gamma" else (ipre + ip + im)
                    lb_p = max((num_c / den_c) * (1.0 - 1e-12), 1.0 if mode == "gamma" else max(J0_lb, J1_lb))
                else:
                    lb_p = 1.0 if mode == "gamma" else max(J0_lb, J1_lb)

                if lb_p < float(fr[lb_f]):
                    fr[lb_f] = lb_p
                    n_widened += 1
                if ub_p > float(fr[ub_f]):
                    fr[ub_f] = ub_p
                    n_widened += 1
                c[lb_w] = fr[lb_f]
                c[ub_w] = fr[ub_f]
                rr = rep_map.get(("causal_extreme_pair", round(Dv, 2), None, round(tp, 2)))
                if rr is not None:
                    if mode == "gamma":
                        rr["gamma_LB_ct"] = fr[lb_f]
                        rr["gamma_UB_ct"] = fr[ub_f]
                    else:
                        rr["U_LB_ct"] = fr[lb_f]
                        rr["U_UB_ct"] = fr[ub_f]

    # Sync metadata["generators"] with generator_roles
    D["metadata"]["release_id"] = "sicon-r3-certified-archive"
    D["metadata"]["generators"] = [
        "code/verify_w3.py",
        "code/certify_exact_osc_and_delay.py",
        "code/upgrade_archive_and_verify.py",
        "code/patch_r2_archive.py",
        "code/patch_r3_archive.py",
    ]
    D["metadata"]["generator_roles"]["exact_primitive_and_witness_certifier"] = [
        "code/certify_exact_osc_and_delay.py",
        "code/upgrade_archive_and_verify.py",
        "code/patch_r2_archive.py",
        "code/patch_r3_archive.py",
    ]

    # Curve C per-quantity decimal widths
    cC = D["theorem3_delay_blowup"]["curves"]["Osc_2.5s_5pct_taud_0.15s"]
    cC["exported_decimal_iv_widths_by_quantity"] = {
        "D_blind_decimal_iv_60d": "1e-61",
        "Delta_v_td_decimal_iv_60d": "1e-60",
        "exact_limit_delta_U_pair_decimal_iv_60d": "1e-61",
        "exact_limit_delta_U_continuum_decimal_iv_60d": "1e-61",
        "C_osc_explicit_decimal_iv_60d": "1e-60",
        "D_blind_internal_80d_iv_width_bound": cC.get("D_blind_internal_iv_width_bound", 1.579700378320268e-75),
    }

    DATA_PATH.write_text(json.dumps(D, indent=2) + "\n")
    WIT_PATH.write_text(json.dumps(W, indent=2) + "\n")
    print(f"Synced archive & witnesses cleanly ({n_widened} endpoints strictly outward-widened).")

    # Print outward-rounded Table 3.3 rows to verify whether any 5-decimal value moved
    def rd(x, p=5): return math.floor(x * 10**p) / 10**p
    def ru(x, p=5): return math.ceil(x * 10**p) / 10**p
    want = {(0.20,0.00),(0.20,0.10),(0.20,0.20),(0.25,0.00),(0.25,0.10),(0.25,0.20),(0.25,0.30),(0.25,0.40),(0.25,0.50),(0.30,0.00),(0.30,0.20),(0.40,0.00),(0.50,0.00)}
    max_rel = 0.0
    for v in D["theorem2_damped_oscillator"]["frontier_certified_ct_brackets"]:
        max_rel = max(max_rel, (v["gamma_2b_UB_ct"] - v["gamma_2b_LB_ct"]) / v["gamma_2b_UB_ct"],
                      (v["U_2b_UB_ct"] - v["U_2b_LB_ct"]) / v["U_2b_UB_ct"])
        Dv, tp = round(v["D"], 2), round(v["tau_p"], 2)
        if (Dv, tp) in want:
            print(f"  {Dv:.2f} {tp:.2f}: J-=[{rd(v['J0_LB_ct']):.5f}, {ru(v['J0_UB_ct']):.5f}] "
                  f"J+=[{rd(v['J1_LB_ct']):.5f}, {ru(v['J1_UB_ct']):.5f}] "
                  f"g=[{rd(v['gamma_2b_LB_ct']):.5f}, {ru(v['gamma_2b_UB_ct']):.5f}] "
                  f"U=[{rd(v['U_2b_LB_ct']):.5f}, {ru(v['U_2b_UB_ct']):.5f}]")
    print(f"max_rel_width_pct = {max_rel * 100:.6f}%")


if __name__ == "__main__":
    main()
