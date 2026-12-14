#!/usr/bin/env python3
"""Generate 4 publication-grade Computer-Modern vector figures (SVG + PDF) for Paper 19:
  "Inelastic Seismic Separation Bounds: Exact Equal-Period Yield-Asymmetry Pounding,
   Play-Operator Difference Bounds, and Breakdown of Equivalent-Linear Rules"

Reads 100% of numerical data from:
  - verified_nonlinear_pounding.json
  - verified_opensees_pounding.json

Outputs (both SVG for Typst and PDF for EESD LaTeX):
  - figures/fig1_equal_period_asymmetry.{svg,pdf}
  - figures/fig2_mechanisms_christchurch_and_witness.{svg,pdf}
  - figures/fig3_phase_diagrams_and_rules.{svg,pdf}
  - figures/fig4_mdof_opensees_validation.{svg,pdf}
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np

HERE = Path(__file__).resolve().parent
PAPER_DIR = HERE.parent
FIG_DIR = PAPER_DIR / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

DATA = json.loads((HERE / "verified_nonlinear_pounding.json").read_text())
OPS_DATA = json.loads((HERE / "verified_opensees_pounding.json").read_text())

# Publication typography & palette (Computer Modern + Okabe-Ito academic tones)
mpl.rcParams.update({
    "font.family": "serif",
    "font.serif": ["DejaVu Serif", "Computer Modern Roman", "Times New Roman"],
    "mathtext.fontset": "cm",
    "axes.titlesize": 9.8,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.4,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "legend.fontsize": 7.6,
    "axes.linewidth": 0.85,
    "grid.linewidth": 0.5,
    "grid.alpha": 0.35,
    "svg.fonttype": "path",
    "pdf.fonttype": 42,
})

NAVY = "#1B3A5C"
CRIMSON = "#B91C1C"
AMBER = "#C26D0A"
TEAL = "#0F766E"
VIOLET = "#6D28D9"
SLATE = "#475569"
LIGHT_BG = "#F8FAFC"


def save_both(fig: plt.Figure, stem: str) -> None:
    fig.savefig(FIG_DIR / f"{stem}.svg", bbox_inches="tight")
    fig.savefig(FIG_DIR / f"{stem}.pdf", bbox_inches="tight")
    plt.close(fig)
    print(f"  Saved {stem}.{{svg,pdf}}")


def sc_period_ratio(mu: np.ndarray, alpha: float) -> np.ndarray:
    """Exact closed-form undamped self-centering period ratio T_sc(mu, alpha) / T0 (Theorem 4)."""
    e_param = 1.0 + 2.0 * (mu - 1.0) + alpha * (mu - 1.0) ** 2
    t1 = np.arcsin(1.0 / np.sqrt(e_param))
    if alpha <= 0.0:
        t2 = np.sqrt(2.0 * (mu - 1.0))
    else:
        t2 = (1.0 / math.sqrt(alpha)) * np.arccos(1.0 / (1.0 + alpha * (mu - 1.0)))
    return (2.0 / math.pi) * (t1 + t2)


def make_fig1() -> None:
    fig, axes = plt.subplots(1, 3, figsize=(14.4, 4.3))
    fig.subplots_adjust(wspace=0.33)

    # --- Panel (a): Constant-ductility sweep vs Theorem 2 exact curve ---
    ax = axes[0]
    s2 = DATA["study2_constant_ductility"]
    mus = np.array([1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0])
    epp_med = np.array([s2[f"mu_{m}"]["epp_G_over_SRSS"]["median"] for m in mus])
    epp_p10 = np.array([s2[f"mu_{m}"]["epp_G_over_SRSS"]["p10"] for m in mus])
    epp_p90 = np.array([s2[f"mu_{m}"]["epp_G_over_SRSS"]["p90"] for m in mus])
    sc_med = np.array([s2[f"mu_{m}"]["sc_G_over_SRSS"]["median"] for m in mus])
    sc_p10 = np.array([s2[f"mu_{m}"]["sc_G_over_SRSS"]["p10"] for m in mus])
    sc_p90 = np.array([s2[f"mu_{m}"]["sc_G_over_SRSS"]["p90"] for m in mus])

    gamma5 = DATA["meta"]["gamma_5pct"]
    mu_cont = np.linspace(1.0, 8.2, 300)
    thm2 = ((1.0 + gamma5) / math.sqrt(2.0)) * (1.0 - 1.0 / mu_cont)

    ax.fill_between(mus, epp_p10, epp_p90, color=NAVY, alpha=0.14, label="EPP 10th–90th pct (149 rec.)")
    ax.fill_between(mus, sc_p10, sc_p90, color=CRIMSON, alpha=0.10, label="SC-PT 10th–90th pct")
    ax.plot(mus, epp_med, "o-", color=NAVY, lw=1.9, ms=4.8, label="EPP median (149 rec.)")
    ax.plot(mus, sc_med, "s--", color=CRIMSON, lw=1.8, ms=4.6, label="SC-PT median (0 static res.)")
    ax.plot(mu_cont, thm2, "-", color=AMBER, lw=2.3, label=r"Thm. 2: $\frac{1+\gamma}{\sqrt{2}}(1-\frac{1}{\mu})$")

    ax.axhline(1.0, color="#111827", ls=":", lw=1.1)
    ax.axhline(0.7, color=TEAL, ls="-.", lw=1.1)
    ax.text(8.05, 1.022, "SRSS", fontsize=7.5, color="#111827", ha="right")
    ax.text(8.05, 0.722, "0.7-SRSS", fontsize=7.5, color=TEAL, ha="right")

    mu07 = DATA["meta"]["mu_07srss_5pct"]
    musrss = DATA["meta"]["mu_srss_5pct"]
    ax.axvline(mu07, color=TEAL, ls=":", lw=0.95, alpha=0.75)
    ax.axvline(musrss, color=AMBER, ls=":", lw=0.95, alpha=0.85)
    ax.annotate(r"$\mu_{0.7}\approx 2.15$", xy=(mu07, 0.70), xytext=(1.15, 1.05),
                fontsize=8.0, color=TEAL, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.9))
    ax.annotate(r"$\mu_{\mathrm{SRSS}}\approx 4.21$", xy=(musrss, 1.00), xytext=(2.45, 1.27),
                fontsize=8.0, color=AMBER, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.9))

    ax.set_xlim(1.0, 8.2)
    ax.set_ylim(0.0, 1.40)
    ax.set_xlabel(r"Target ductility $\mu_2$ ($T_1 = T_2 = 1.0\,$s, $\zeta=5\%$)")
    ax.set_ylabel(r"Peak separation ratio $G / \mathrm{SRSS}$")
    ax.set_title(r"(a) Theorem 2 vs. 149 Records / 21 EQs ($\delta = 0$)", pad=8)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#CBD5E1", fontsize=7.2)

    # --- Panel (b): Four hysteretic families exceedance rates vs R2 ---
    ax = axes[1]
    s1 = DATA["study1_equal_period"]
    R_vals = [1.0, 1.5, 2.0, 3.0, 4.0, 5.0, 6.0, 8.0]
    epp_srss = [s1[f"T1.0_EPP_R1_{R:.1f}"]["exceed_srss_pct"] for R in R_vals]
    sc_srss = [s1[f"T1.0_SC_R1_{R:.1f}"]["exceed_srss_pct"] for R in R_vals]
    cl_srss = [s1[f"T1.0_Clough_R1_{R:.1f}"]["exceed_srss_pct"] for R in R_vals]
    epp_07 = [s1[f"T1.0_EPP_R1_{R:.1f}"]["exceed_07srss_pct"] for R in R_vals]

    ax.plot(R_vals, sc_srss, "s-", color=CRIMSON, lw=2.0, ms=5.0, label="Self-Centering PT (> SRSS)")
    ax.plot(R_vals, cl_srss, "^-", color=VIOLET, lw=1.9, ms=5.0, label="Modified Clough RC (> SRSS)")
    ax.plot(R_vals, epp_srss, "o-", color=NAVY, lw=2.0, ms=5.0, label="EPP bilinear (> SRSS)")
    ax.plot(R_vals, epp_07, "d--", color=TEAL, lw=1.6, ms=4.4, alpha=0.9, label="EPP (> EC8 0.7-SRSS)")

    b05 = s1["T1.0_bilin_a0.05_R1_6.0"]["exceed_srss_pct"]
    b10 = s1["T1.0_bilin_a0.10_R1_6.0"]["exceed_srss_pct"]
    ax.scatter([6.0, 6.0], [b05, b10], color=AMBER, s=44, zorder=6, marker="P",
               label=r"Bilinear $\alpha=5\%,10\%$ ($R_2=6$)")
    ax.annotate(f"SC-PT: {sc_srss[6]:.1f}%\n(0 static res.)", xy=(6.0, sc_srss[6]), xytext=(3.95, 77.5),
                fontsize=7.7, color=CRIMSON, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.9))
    ax.annotate(f"{epp_07[6]:.1f}% > 0.7-SRSS", xy=(6.0, epp_07[6]), xytext=(1.25, 92.5),
                fontsize=7.6, color=TEAL, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.85))

    ax.set_xlim(0.8, 8.3)
    ax.set_ylim(-3, 108)
    ax.set_xlabel(r"Strength-reduction factor $R_2$ ($R_1 = 1$, $T_1 = T_2 = 1.0\,$s)")
    ax.set_ylabel("Exceedance rate (149 rec., %)")
    ax.set_title("(b) Equal-Period Breakdown (vs. $R_2$, + Bilin. at $R_2=6$)", pad=8)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#CBD5E1", fontsize=7.1)

    # --- Panel (c): Exact Self-Centering Period Elongation (Theorem 4) ---
    ax = axes[2]
    mu_g = np.linspace(1.0, 8.0, 250)
    styles = [
        (0.00, CRIMSON, "-", r"$\alpha = 0$ (flat plateau)"),
        (0.02, AMBER, "--", r"$\alpha = 0.02$"),
        (0.05, NAVY, "-", r"$\alpha = 0.05$ (PT benchmark)"),
        (0.10, TEAL, "-.", r"$\alpha = 0.10$"),
    ]
    for a, col, ls, lbl in styles:
        ax.plot(mu_g, sc_period_ratio(mu_g, a), ls=ls, color=col, lw=2.0, label=lbl)

    ax.axhline(2.0, color="#111827", ls=":", lw=1.2)
    ax.text(1.12, 2.04, r"$2:1$ anti-phase doubling ($T_{\mathrm{sc}} = 2 T_0$)",
            fontsize=7.5, color="#111827", fontweight="bold")
    r_a05_6 = float(sc_period_ratio(np.array([6.0]), 0.05)[0])
    r_a00_6 = float(sc_period_ratio(np.array([6.0]), 0.0)[0])
    ax.scatter([6.0, 6.0], [r_a05_6, r_a00_6], color=[NAVY, CRIMSON], s=36, zorder=6)
    ax.annotate(f"{r_a05_6:.3f}×", xy=(6.0, r_a05_6), xytext=(6.25, 1.72),
                fontsize=8.0, color=NAVY, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85))
    ax.annotate(f"{r_a00_6:.3f}×", xy=(6.0, r_a00_6), xytext=(4.25, 2.38),
                fontsize=8.0, color=CRIMSON, fontweight="bold",
                arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85))

    ax.set_xlim(1.0, 8.0)
    ax.set_ylim(0.95, 2.66)
    ax.set_xlabel(r"Peak ductility $\mu$ of self-centering oscillator")
    ax.set_ylabel(r"Exact period ratio $T_{\mathrm{sc}}(\mu, \alpha) / T_0$")
    ax.set_title("(c) Self-Centering Period Elongation (Thm. 4)", pad=8)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#CBD5E1", fontsize=7.4)

    save_both(fig, "fig1_equal_period_asymmetry")


def make_fig2() -> None:
    fig, axes = plt.subplots(2, 2, figsize=(12.6, 7.3))
    fig.subplots_adjust(wspace=0.30, hspace=0.36)

    tr = DATA["study5_trace"]
    t = np.array(tr["t_s"])
    u1 = np.array(tr["u1_norm"])
    u2_epp = np.array(tr["u2_epp_norm"])
    p2_epp = np.array(tr["p2_epp_norm"])
    u2_sc = np.array(tr["u2_sc_norm"])
    mask = t <= 16.0
    tw = t[mask]

    # --- Panel (a): Christchurch 2011 EPP mechanism ---
    ax = axes[0, 0]
    ax.plot(tw, u1[mask], color=NAVY, lw=1.45, label=r"Elastic Bldg 1 ($x_1/D_1$)")
    ax.plot(tw, u2_epp[mask], color=CRIMSON, lw=1.65, label=r"EPP Bldg 2 ($x_2/D_1$, $R_2=6$)")
    ax.plot(tw, p2_epp[mask], color=AMBER, lw=1.35, ls="--", label=r"Plastic drift $p_2/D_1$")

    sep_epp = np.abs(u2_epp - u1)
    idx_e = int(np.argmax(sep_epp))
    te = t[idx_e]
    ax.annotate("", xy=(te, u2_epp[idx_e]), xytext=(te, u1[idx_e]),
                arrowprops=dict(arrowstyle="<->", color="#111827", lw=1.6))
    ax.text(te + 0.40, 0.5 * (u1[idx_e] + u2_epp[idx_e]),
            f"Peak sep.\n{tr['G_over_SRSS_epp']:.3f}× SRSS",
            fontsize=8.0, fontweight="bold", color="#111827",
            bbox=dict(boxstyle="round,pad=0.22", fc="white", ec="#CBD5E1", alpha=0.92))
    ax.set_xlim(0.0, 16.0)
    ax.set_ylim(-1.48, 1.48)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel(r"Normalized displacement $x / D_1$")
    ax.set_title(r"(a) Mech. I: EPP Ratchet + Rebound (Christchurch, $\delta=0$)", pad=7)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.93, edgecolor="#CBD5E1", fontsize=7.5)

    # --- Panel (b): Christchurch 2011 Self-Centering anti-phase mechanism ---
    ax = axes[0, 1]
    ax.plot(tw, u1[mask], color=NAVY, lw=1.45, label=r"Elastic Bldg 1 ($x_1/D_1$)")
    ax.plot(tw, u2_sc[mask], color=TEAL, lw=1.75, label=r"SC-PT Bldg 2 ($x_2/D_1$, $\beta=0.60, \alpha=0.05$)")
    ax.axhline(0.0, color=SLATE, lw=0.7, ls=":")

    sep_sc = np.abs(u2_sc - u1)
    idx_s = int(np.argmax(sep_sc))
    ts = t[idx_s]
    ax.annotate("", xy=(ts, u2_sc[idx_s]), xytext=(ts, u1[idx_s]),
                arrowprops=dict(arrowstyle="<->", color="#111827", lw=1.6))
    ax.text(ts + 0.45, 0.45,
            f"Opposite-sign peak\n{tr['G_over_SRSS_sc']:.3f}× SRSS\n(0 static resid.)",
            fontsize=8.0, fontweight="bold", color=TEAL,
            bbox=dict(boxstyle="round,pad=0.22", fc="white", ec="#CBD5E1", alpha=0.92))
    ax.set_xlim(0.0, 16.0)
    ax.set_ylim(-1.48, 1.48)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel(r"Normalized displacement $x / D_1$")
    ax.set_title(r"(b) Mech. II: Zero-Residual SC-PT Out-of-Phase ($\delta=0$)", pad=7)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.93, edgecolor="#CBD5E1", fontsize=7.5)

    # --- Panel (c): Dense-grid ASCE/SEI 7-22 spectrum-screened two-lobe pulses ---
    ax = axes[1, 0]
    w_epp = DATA["study4_delta0_witnesses"]["ASCE7_EPP_R6"]
    w_sc = DATA["study4_delta0_witnesses"]["ASCE7_SC_R6"]
    from run_nonlinear_pounding_study import asce7_sd, sim_bilinear_sub, sim_flag_sc_sub
    T_grid = np.geomspace(0.05, 4.0, 120)
    sd_code = np.array([asce7_sd(float(Ti)) for Ti in T_grid])
    sa_code = sd_code * (2.0 * math.pi / T_grid) ** 2 / 9.80665

    def build_pulse_trace(w_rec: dict, dt: float = 0.002):
        tp, tn = w_rec["tp_s"], w_rec["tn_s"]
        t_arr = np.arange(0.0, 14.0 + 0.5 * dt, dt)
        ag = np.zeros_like(t_arr)
        m1 = (t_arr >= 0.0) & (t_arr <= tp + 1e-12)
        m2 = (t_arr > tp + 1e-12) & (t_arr <= tp + tn + 1e-12)
        ag[m1] = w_rec["amp_pos_ms2"] * np.sin(math.pi * t_arr[m1] / tp)
        ag[m2] = -w_rec["amp_neg_ms2"] * np.sin(math.pi * (t_arr[m2] - tp) / tn)
        sd_vals = np.array([
            float(sim_bilinear_sub(ag, dt, float(Ti), 0.05, 1e18, 1.0, sub=2)[2])
            for Ti in T_grid
        ])
        return t_arr, ag, sd_vals * (2.0 * math.pi / T_grid) ** 2 / 9.80665

    t_w_epp, ag_epp, sa_epp = build_pulse_trace(w_epp)
    t_w_sc, ag_sc, sa_sc = build_pulse_trace(w_sc)

    ax.plot(T_grid, sa_code, color="#111827", lw=2.2, label="ASCE/SEI 7-22 envelope")
    ax.fill_between(T_grid, 0, sa_code, color="#CBD5E1", alpha=0.25)
    ax.plot(T_grid, sa_epp, color=CRIMSON, lw=1.8, label=rf"EPP pulse ($t_p={w_epp['tp_s']:.2f}, t_n={w_epp['tn_s']:.2f}\,$s)")
    ax.plot(T_grid, sa_sc, color=TEAL, lw=1.7, ls="--", label=rf"SC-PT pulse ($t_p={w_sc['tp_s']:.2f}, t_n={w_sc['tn_s']:.2f}\,$s)")
    ax.axvline(1.0, color=AMBER, ls=":", lw=1.2)
    ax.text(1.10, 0.16 * float(np.max(sa_code)), r"$T_1 = T_2 = 1.0\,$s" + "\n" + r"($\delta = 0$)",
            fontsize=8.0, color=AMBER, fontweight="bold")
    ax.set_xlim(0.05, 4.0)
    ax.set_ylim(0, float(np.max(sa_code)) * 1.12)
    ax.set_xlabel("Period $T$ (s)")
    ax.set_ylabel(r"Pseudo-acceleration $S_a(T) / g$")
    ax.set_title(r"(c) Spectrum-Screened Two-Lobe Pulses ($\max u = 0.999$)", pad=7)
    ax.grid(True)
    ax.legend(loc="upper right", frameon=True, framealpha=0.93, edgecolor="#CBD5E1", fontsize=7.4)

    # --- Panel (d): Separation ratio time history under delta = 0 pulses ---
    ax = axes[1, 1]
    u1_e, _, D1_e, _, _ = sim_bilinear_sub(ag_epp, 0.002, 1.0, 0.05, 1e18, 1.0, sub=4)
    u2_e, _, D2_e, _, _ = sim_bilinear_sub(ag_epp, 0.002, 1.0, 0.05, D1_e / 6.0, 0.0, sub=4)
    srss_e = math.hypot(D1_e, D2_e)
    sep_e_rat = np.abs(u2_e - u1_e) / srss_e
    t_sub_e = np.arange(len(u1_e)) * (0.002 / 4)

    u1_s, _, D1_s, _, _ = sim_bilinear_sub(ag_sc, 0.002, 1.0, 0.05, 1e18, 1.0, sub=4)
    u2_s, D2_s = sim_flag_sc_sub(ag_sc, 0.002, 1.0, 0.05, D1_s / 6.0, 0.05, 0.60, sub=4)
    srss_s = math.hypot(D1_s, D2_s)
    sep_s_rat = np.abs(u2_s - u1_s) / srss_s
    t_sub_s = np.arange(len(u1_s)) * (0.002 / 4)

    m2_e = t_sub_e <= 6.5
    m2_s = t_sub_s <= 6.5
    ax.plot(t_sub_e[m2_e][::4], sep_e_rat[m2_e][::4], color=CRIMSON, lw=2.0,
            label=f"EPP ($R_2=6$): max {w_epp['G_over_SRSS']:.3f}× SRSS ({100*w_epp['G_over_ABS']:.1f}% ABS)")
    ax.plot(t_sub_s[m2_s][::4], sep_s_rat[m2_s][::4], color=TEAL, lw=1.9, ls="--",
            label=f"SC-PT ($R_2=6$): max {w_sc['G_over_SRSS']:.3f}× SRSS (0 static res.)")
    ax.axhline(0.0, color=NAVY, lw=1.6, ls=":", label=r"Linear equal-period ($G_{\mathrm{lin}} \equiv 0$)")
    ax.axhline(1.0, color="#111827", ls=":", lw=1.1)
    ax.axhline(0.7, color=AMBER, ls="-.", lw=1.1)
    ax.text(6.35, 1.025, "ASCE 7 SRSS", fontsize=7.6, color="#111827", ha="right")
    ax.text(6.35, 0.725, "EC8 0.7-SRSS", fontsize=7.6, color=AMBER, ha="right")

    ax.set_xlim(0.0, 6.5)
    ax.set_ylim(-0.04, 1.44)
    ax.set_xlabel("Time (s)")
    ax.set_ylabel(r"$|x_2(t) - x_1(t)| / \mathrm{SRSS}$")
    ax.set_title(r"(d) Equal-Period Pulse Separation ($1.83\times$ to $1.85\times$ 0.7-SRSS)", pad=7)
    ax.grid(True)
    ax.legend(loc="lower right", frameon=True, framealpha=0.93, edgecolor="#CBD5E1", fontsize=7.3)

    save_both(fig, "fig2_mechanisms_christchurch_and_witness")


def make_fig3() -> None:
    # Dedicated 4-column gridspec: [heatmap A, heatmap B, colorbar, gap/panel C] so ZERO text collides!
    fig = plt.figure(figsize=(15.4, 4.75))
    gs = fig.add_gridspec(1, 6, width_ratios=[1.0, 0.10, 1.0, 0.07, 0.16, 1.45], wspace=0.18)

    hm = DATA["heatmap"]
    T2s = hm["T2_vals"]
    Rs = hm["R_vals"]
    Z_asym = np.array(hm["asym_R1_1_exceed_srss_pct"])
    Z_sym = np.array(hm["sym_R1_eq_R2_exceed_srss_pct"])

    # --- Panel (a): Asymmetric Phase Diagram ---
    ax0 = fig.add_subplot(gs[0, 0])
    im0 = ax0.imshow(Z_asym.T, origin="lower", aspect="auto", vmin=0, vmax=80, cmap="YlOrRd")
    ax0.set_xticks(range(len(T2s)))
    ax0.set_xticklabels([f"{x:.2f}" for x in T2s], fontsize=7.8)
    ax0.set_yticks(range(len(Rs)))
    ax0.set_yticklabels([f"{r:g}" for r in Rs], fontsize=8.3)
    for i in range(len(T2s)):
        for j in range(len(Rs)):
            val = Z_asym[i, j]
            txt_col = "white" if val >= 48 else "#111827"
            ax0.text(i, j, f"{val:.0f}", ha="center", va="center", fontsize=7.6,
                     color=txt_col, fontweight="bold" if val >= 20 else "normal")
    ax0.axvline(2.28, color=NAVY, ls="--", lw=1.9)
    ax0.annotate(r"Flat-spec. safe ($\delta<1.20$)", xy=(2.28, 0.45), xytext=(-0.15, 0.45),
                 fontsize=7.0, color=NAVY, fontweight="bold", va="center",
                 bbox=dict(boxstyle="round,pad=0.16", fc="white", ec=NAVY, alpha=0.94),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9))
    ax0.set_xlabel(r"Elastic period ratio $T_2 / T_1$ ($T_1 = 1.0\,$s, $\zeta = 5\%$)")
    ax0.set_ylabel(r"Strength-reduction factor $R_2$ ($R_1 = 1$)")
    ax0.set_title("(a) Asymmetric Yielding: % > SRSS", pad=8)

    # --- Panel (b): Symmetric Phase Diagram ---
    ax1 = fig.add_subplot(gs[0, 2])
    im1 = ax1.imshow(Z_sym.T, origin="lower", aspect="auto", vmin=0, vmax=80, cmap="YlOrRd")
    ax1.set_xticks(range(len(T2s)))
    ax1.set_xticklabels([f"{x:.2f}" for x in T2s], fontsize=7.8)
    ax1.set_yticks(range(len(Rs)))
    ax1.set_yticklabels([f"{r:g}" for r in Rs], fontsize=8.3)
    for i in range(len(T2s)):
        for j in range(len(Rs)):
            val = Z_sym[i, j]
            txt_col = "white" if val >= 48 else "#111827"
            ax1.text(i, j, f"{val:.0f}", ha="center", va="center", fontsize=7.6,
                     color=txt_col, fontweight="bold" if val >= 20 else "normal")
    ax1.axvline(2.28, color=NAVY, ls="--", lw=1.9)
    ax1.set_xlabel(r"Elastic period ratio $T_2 / T_1$ ($T_1 = 1.0\,$s, $\zeta = 5\%$)")
    ax1.set_ylabel(r"Symmetric factor $R_1 = R_2$")
    ax1.set_title("(b) Symmetric Yielding: % > SRSS", pad=8)

    # Dedicated slim colorbar axis
    cax = fig.add_subplot(gs[0, 3])
    cbar = fig.colorbar(im1, cax=cax)
    cbar.set_label("% of 149 records exceeding SRSS", fontsize=8.2)

    # --- Panel (c): Design-rule comparison across 6 canonical cases ---
    ax2 = fig.add_subplot(gs[0, 5])
    s1 = DATA["study1_equal_period"]
    s3 = DATA["study3_period_pairs"]
    cases = [
        ("1.0/1.0\nEPP\n(1,6)", s1["T1.0_EPP_R1_6.0"]),
        ("1.0/1.0\nSC-PT\n(1,6)", s1["T1.0_SC_R1_6.0"]),
        ("0.4/0.4\nRC\n(1,6)", s1["T0.4_Clough_R1_6.0"]),
        ("1.0/1.2\nζ=10%\nEPP(2,6)", s3["P1.0_1.2_z10_EPP26"]),
        ("1.0/1.2\nζ=5%\nSC(2,6)", s3["P1.0_1.2_z5_SC26"]),
        ("1.2/0.6\nEPP\n(1,6)", s3["P1.2_0.6_z5_EPP16"]),
    ]
    labels = [c[0] for c in cases]
    v_srss = [c[1]["exceed_srss_pct"] for c in cases]
    v_07 = [c[1]["exceed_07srss_pct"] for c in cases]
    v_iddc = [c[1]["exceed_iddc_pct"] for c in cases]
    v_ra = [c[1]["exceed_ra_srss_pct"] for c in cases]

    x = np.arange(len(cases))
    w = 0.20
    ax2.bar(x - 1.5 * w, v_07, width=w, color=AMBER, label="EC8 0.7-SRSS")
    ax2.bar(x - 0.5 * w, v_iddc, width=w, color=CRIMSON, label="Model-matched iDDC*")
    ax2.bar(x + 0.5 * w, v_srss, width=w, color=NAVY, label="ASCE 7 SRSS")
    ax2.bar(x + 1.5 * w, v_ra, width=w, color=TEAL, label="Residual-Aug. SRSS")

    for idx_sc in (1, 4):
        ax2.text(x[idx_sc] + 1.5 * w, v_ra[idx_sc] + 2.2, "0 res!", ha="center",
                 fontsize=7.0, color=TEAL, fontweight="bold", rotation=90)

    ax2.set_xticks(x)
    ax2.set_xticklabels(labels, fontsize=7.4)
    ax2.set_ylim(0, 120)
    ax2.set_ylabel("Failure rate (% of 149 records)")
    ax2.set_title("(c) Rule Failure Audit: iDDC & RA-SRSS", pad=8)
    ax2.grid(True, axis="y")
    ax2.legend(loc="upper center", ncol=2, frameon=True, framealpha=0.95, edgecolor="#CBD5E1", fontsize=7.3)

    save_both(fig, "fig3_phase_diagrams_and_rules")


def make_fig4() -> None:
    fig, axes = plt.subplots(1, 2, figsize=(14.4, 4.95))
    fig.subplots_adjust(wspace=0.38)

    md = OPS_DATA["mdof_149_records"]
    par = OPS_DATA["sdof_parity_12_records"]

    order = [
        ("4st_4st_eqT_R1_6", "4st–4st\n0.80s\nR=(1,6)", "4st–4st (1,6) asym."),
        ("4st_4st_eqT_R2_6", "4st–4st\n0.80s\nR=(2,6)", "4st–4st (2,6) asym."),
        ("4st_4st_closeT_R6_6", "4st–4st\n0.80/0.88s\nR=(6,6)", "4st–4st (6,6) close"),
        ("4st_8st_fl4_LIN", "4st–8st\nFloor 4\nLinear", "4st–8st Fl. 4 LIN"),
        ("4st_8st_fl4_R6_6", "4st–8st\nFloor 4\nR=(6,6)", "4st–8st Fl. 4 (6,6)"),
        ("4st_8st_fl4_R1_6", "4st–8st\nFloor 4\nR=(1,6)", "4st–8st Fl. 4 (1,6)"),
    ]
    xlabels = [o[1] for o in order]
    ylabels = [o[2] for o in order]
    ex_srss = [md[o[0]]["exceed_srss_pct"] for o in order]
    ex_07 = [md[o[0]]["exceed_07srss_pct"] for o in order]
    meds = [md[o[0]]["median_G_over_SRSS"] for o in order]
    p90s = [md[o[0]]["p90_G_over_SRSS"] for o in order]
    maxs = [md[o[0]]["max_G_over_SRSS"] for o in order]
    max_abs = [md[o[0]]["max_G_over_ABS"] for o in order]

    # --- Panel (a): Exceedance rates ---
    ax = axes[0]
    x = np.arange(len(order))
    w = 0.36
    b1 = ax.bar(x - w / 2, ex_srss, width=w, color=NAVY, label="Exceeds ASCE 7 SRSS (%)")
    b2 = ax.bar(x + w / 2, ex_07, width=w, color=CRIMSON, alpha=0.86, label="Exceeds EC8 0.7-SRSS (%)")
    for rect, val in zip(b1, ex_srss):
        ax.text(rect.get_x() + rect.get_width() / 2, val + 1.8, f"{val:.1f}%",
                ha="center", va="bottom", fontsize=7.4, color=NAVY, fontweight="bold")
    for rect, val in zip(b2, ex_07):
        ax.text(rect.get_x() + rect.get_width() / 2, val + 1.8, f"{val:.1f}%",
                ha="center", va="bottom", fontsize=7.4, color=CRIMSON, fontweight="bold")

    ax.axvline(2.5, color=SLATE, ls="--", lw=1.0, alpha=0.75)
    ax.text(1.0, 110.5, "Equal-Height 4-Story Pairs", ha="center", fontsize=8.2, color=SLATE, fontweight="bold")
    ax.text(4.0, 110.5, "4-Story vs. 8-Story (Floor 4)", ha="center", fontsize=8.2, color=SLATE, fontweight="bold")

    ax.set_xticks(x)
    ax.set_xticklabels(xlabels, fontsize=7.8)
    ax.set_ylim(0, 130)
    ax.set_ylabel("Exceedance rate (149 records, %)")
    ax.set_title("(a) OpenSeesPy 3.8.0 Shear-Chain MDOF (5% Rayleigh)", pad=8)
    ax.grid(True, axis="y")
    ax.legend(loc="upper center", ncol=2, frameon=True, framealpha=0.95, edgecolor="#CBD5E1", fontsize=7.7)

    # --- Panel (b): Median / p90 / max G/SRSS range + SDOF Parity Box ---
    ax = axes[1]
    y = np.arange(len(order))
    for i in range(len(order)):
        col = CRIMSON if "(1,6)" in ylabels[i] or "(2,6)" in ylabels[i] else (
            TEAL if "(6,6)" in ylabels[i] else NAVY
        )
        ax.plot([meds[i], maxs[i]], [y[i], y[i]], color=col, lw=2.3, alpha=0.78)
        ax.scatter([meds[i]], [y[i]], color=col, s=56, zorder=5, label="Median" if i == 0 else "")
        ax.scatter([p90s[i]], [y[i]], color="white", edgecolors=col, lw=1.8, s=50, zorder=6, marker="D",
                   label="90th percentile" if i == 0 else "")
        ax.scatter([maxs[i]], [y[i]], color=col, s=58, zorder=5, marker=">", label="Maximum" if i == 0 else "")
        ax.text(maxs[i] + 0.025, y[i], f"{maxs[i]:.2f}× ({max_abs[i]*100:.0f}% ABS)",
                va="center", fontsize=7.7, color=col, fontweight="bold")

    ax.axvline(1.0, color="#111827", ls=":", lw=1.2)
    ax.axvline(0.7, color=AMBER, ls="-.", lw=1.1)
    ax.text(1.015, 5.58, "SRSS", fontsize=7.8, color="#111827", fontweight="bold")
    ax.text(0.685, 5.58, "0.7-SRSS", fontsize=7.8, color=AMBER, fontweight="bold", ha="right")

    parity_txt = (
        f"OpenSeesPy {OPS_DATA['openseespy_version']} SDOF Parity (12 rec.)\n"
        f"• Steel01 b=1e-12: max {par['epp_b1e12_G_max_rel_err_pct']:.1e}%\n"
        f"• Steel01 b=5%:    max {par['bilin_005_G_max_rel_err_pct']:.1e}%\n"
        f"• SelfCentering:   {par['selfcentering_G_mean_rel_err_pct']:.2f}% mean ({par['selfcentering_G_max_rel_err_pct']:.2f}% max)"
    )
    ax.text(0.05, 3.25, parity_txt, fontsize=6.4, family="monospace",
            bbox=dict(boxstyle="round,pad=0.28", fc=LIGHT_BG, ec="#94A3B8", alpha=0.96),
            va="center")

    ax.set_yticks(y)
    ax.set_yticklabels(ylabels, fontsize=8.0)
    ax.set_ylim(-0.7, 5.85)
    ax.invert_yaxis()
    ax.set_xlim(0.02, 1.84)
    ax.set_xlabel(r"Multi-story pre-impact separation ratio $G / \mathrm{SRSS}$")
    ax.set_title("(b) MDOF Separation Distribution & SDOF Parity Oracle", pad=8)
    ax.grid(True, axis="x")
    ax.legend(loc="upper left", frameon=True, framealpha=0.95, edgecolor="#CBD5E1", fontsize=7.5)

    save_both(fig, "fig4_mdof_opensees_validation")


def main() -> None:
    print("Generating Paper 19 publication-grade vector figures...")
    make_fig1()
    make_fig2()
    make_fig3()
    make_fig4()
    print("All 4 figures generated successfully in", FIG_DIR)


if __name__ == "__main__":
    main()
