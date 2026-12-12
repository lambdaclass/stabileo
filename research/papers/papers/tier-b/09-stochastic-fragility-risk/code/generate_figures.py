#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern vector SVG figures for Paper 9:
  Certified Probabilistic Collapse Risk Above B* (Solving Open Problem OP-10):
  Non-Asymptotic Sub-Gaussian Fragility Envelopes, Spectral-Bandwidth Vulnerability,
  and Certified Annual Collapse Rate Bounds.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Outputs (vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_left_truncated_and_chernoff_fragility.svg
  ../figures/fig2_spectral_bandwidth_149_real_records.svg
  ../figures/fig3_aftershock_fragility_explosion.svg
  ../figures/fig4_asce7_annual_risk_and_cures.svg
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.gridspec import GridSpec
import numpy as np
from scipy.stats import norm

mpl.rcParams.update({
    "font.family": "serif",
    "font.serif": ["DejaVu Serif", "Computer Modern Roman"],
    "mathtext.fontset": "cm",
    "svg.fonttype": "path",
    "axes.linewidth": 0.75,
    "axes.edgecolor": "#2c3e50",
    "axes.labelcolor": "#1a252f",
    "xtick.color": "#2c3e50",
    "ytick.color": "#2c3e50",
    "xtick.major.width": 0.65,
    "ytick.major.width": 0.65,
    "xtick.major.size": 3.0,
    "ytick.major.size": 3.0,
    "xtick.labelsize": 7.0,
    "ytick.labelsize": 7.0,
    "axes.labelsize": 7.7,
    "axes.titlesize": 7.4,
    "legend.fontsize": 5.8,
    "grid.color": "#bdc3c7",
    "grid.linewidth": 0.45,
    "grid.linestyle": "--",
    "grid.alpha": 0.55,
})

NAVY = "#1B3A5C"
CRIMSON = "#C0392B"
TEAL = "#117A65"
AMBER = "#D68910"
SLATE = "#5D6D7E"
PURPLE = "#6C3483"

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = Path(__file__).resolve().parent / "verified_results.json"
EQ_DATA_PATH = ROOT.parent.parent.parent / "earthquake-benchmark" / "code" / "verified_earthquake_results.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def rate_fn(r: np.ndarray | float) -> np.ndarray | float:
    return r - 1.0 - np.log(r)


def chernoff_vec(r: np.ndarray, n_eff: float) -> np.ndarray:
    out = np.ones_like(r, dtype=np.float64)
    mask = r > 1.0
    out[mask] = np.exp(-0.5 * n_eff * (r[mask] - 1.0 - np.log(r[mask])))
    return out


# =============================================================================
# FIGURE 1: Left-Truncated & Non-Asymptotic Chernoff Fragility vs. FEMA P695
# =============================================================================

def make_fig1(data: dict, eq_data: dict) -> None:
    fig = plt.figure(figsize=(7.15, 2.88))
    gs = GridSpec(1, 2, figure=fig, width_ratios=[1.02, 1.04],
                  wspace=0.28, left=0.078, right=0.985, top=0.88, bottom=0.17)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[0, 1])

    # Panel (a): Lean 4 Chernoff envelopes vs. 50,000-run Monte Carlo across 4 spectral regimes
    mc = data["spectral_monte_carlo"]["spectra"]
    r_dense = np.linspace(1.001, 4.2, 300)

    specs = [
        ("single_mode_pulse", CRIMSON, "o", r"Single-mode pulse ($N_{\mathrm{eff}}=1.0$)"),
        ("narrowband_basin_kt", AMBER, "s", None),
        ("nearfault_crustal_kt", NAVY, "^", None),
        ("broadband_subduction_kt", TEAL, "D", None),
    ]
    for key, col, mk, custom_lbl in specs:
        sp = mc[key]
        neff = sp["N_eff"]
        if key == "narrowband_basin_kt":
            lbl = rf"Narrowband basin ($N_{{\mathrm{{eff}}}}={neff:.1f}$)"
        elif key == "nearfault_crustal_kt":
            lbl = rf"Crustal record ($N_{{\mathrm{{eff}}}}={neff:.1f}$)"
        elif key == "broadband_subduction_kt":
            lbl = rf"Broadband subd. ($N_{{\mathrm{{eff}}}}={neff:.1f}$)"
        else:
            lbl = custom_lbl

        ax1.semilogy(r_dense, chernoff_vec(r_dense, neff), color=col, lw=1.45, label=lbl)
        pts_r = [p["r"] for p in sp["curve"] if p["p_empirical"] > 0 and p["r"] <= 4.2]
        pts_p = [p["p_empirical"] for p in sp["curve"] if p["p_empirical"] > 0 and p["r"] <= 4.2]
        ax1.semilogy(pts_r, pts_p, ls="none", marker=mk, ms=3.2, mfc="white",
                     mec=col, mew=0.95, zorder=5)

    sp_nb = mc["narrowband_basin_kt"]
    lm_r = [p["r"] for p in sp_nb["curve"] if p["r"] <= 4.2]
    lm_p = [p["p_laurent_massart_lean4"] for p in sp_nb["curve"] if p["r"] <= 4.2]
    ax1.semilogy(lm_r, lm_p, color=AMBER, lw=0.95, ls="--", alpha=0.88,
                 label="Laurent\u2013Massart Thm. 18 (basin)")

    ax1.set_xlim(1.0, 4.1)
    ax1.set_ylim(1e-5, 1.45)
    ax1.grid(True, which="major")
    ax1.set_xlabel(r"Safety ratio $r = B^* / \mu_E$ (mean energy $\mu_E < B^*$)")
    ax1.set_ylabel(r"Collapse / exceedance probability $\mathbb{P}$")
    ax1.set_title(r"(a) Certified Chernoff Envelopes vs. 50k-Run MC", fontweight="bold", color=NAVY, pad=5)
    ax1.legend(loc="lower left", frameon=True, facecolor="white", framealpha=0.93,
               edgecolor="#d5dbdb", ncol=1, borderpad=0.30, labelspacing=0.20, handlelength=1.5)
    ax1.text(0.97, 0.94, "Open markers: MC\n(0 / 52 violations)", transform=ax1.transAxes,
             ha="right", va="top", fontsize=5.7, color=NAVY,
             bbox=dict(boxstyle="round,pad=0.20", fc="#F4F7FA", ec="#cbd5e1", lw=0.6))

    # Panel (b): FEMA P695 smooth lognormal breakdown vs. Lean 4 left-truncated envelope (Hospital FPS)
    fema_fps = data["fema_p695_lognormal_breakdown"]["archetypes"]["hospital_fps"]
    B_star = fema_fps["B_star_mps"]
    th_m = fema_fps["theta_m_mps"]
    b_rtr = fema_fps["beta_RTR"]
    b_tot = fema_fps["beta_tot_FEMA"]

    ia_fail = np.sort([r["ida_IA_fail_mps"]["hospital_fps"] for r in eq_data["per_record"]])
    emp_cdf = (np.arange(1, len(ia_fail) + 1) - 0.5) / len(ia_fail)

    x_grid = np.geomspace(0.04, 160.0, 500)
    f_rtr = norm.cdf(np.log(x_grid / th_m) / b_rtr)
    f_tot = norm.cdf(np.log(x_grid / th_m) / b_tot)

    ax2.axvspan(0.04, B_star, color="#E8F8F5", alpha=0.80, zorder=0)
    ax2.axvline(B_star, color=TEAL, lw=1.45, ls="-", zorder=4)

    x_sub = x_grid[x_grid <= B_star]
    ax2.fill_between(x_sub, 1e-5, norm.cdf(np.log(x_sub / th_m) / b_tot),
                     color=CRIMSON, alpha=0.20, zorder=1)

    ax2.loglog(x_grid, f_tot, color=CRIMSON, lw=1.55, label=rf"FEMA P695 ($\beta_{{\mathrm{{tot}}}}={b_tot:.2f}$)")
    ax2.loglog(x_grid, f_rtr, color=SLATE, lw=1.1, ls=":", label=rf"IDA fit ($\beta_{{\mathrm{{RTR}}}}={b_rtr:.2f}$)")

    x_nb = np.geomspace(0.04, B_star, 200)
    p_nb_exact = 2.0 * norm.cdf(-np.sqrt(B_star / x_nb))
    ax2.loglog(x_nb, p_nb_exact, color=NAVY, lw=1.35, ls="-.",
               label=r"$\chi^2_1$ tail $2\Phi(-\sqrt{B^*/\mu_E})$ (Thm. 34)")

    # Common-probability-space integrated lognormal fragility E_E[F_LN(E)] under E = mu_E * Z^2
    z_gh = np.linspace(1e-4, 8.0, 2000)
    w_gh = 2.0 * norm.pdf(z_gh) * (z_gh[1] - z_gh[0])
    e_ln_nb = np.array([
        float(np.sum(norm.cdf(np.log(mu_val * z_gh * z_gh / th_m) / b_tot) * w_gh))
        for mu_val in x_nb
    ])
    ax2.loglog(x_nb, e_ln_nb, color=PURPLE, lw=1.25, ls="--",
               label=r"Common-space $\mathbb{E}[F_{\mathrm{LN}}(\mu_E Z^2)]$")

    idx_plot = np.unique(np.concatenate([np.arange(0, 12), np.linspace(12, 148, 22, dtype=int)]))
    ax2.loglog(ia_fail[idx_plot], emp_cdf[idx_plot], "o", ms=2.5, mfc="white",
               mec=TEAL, mew=0.85, zorder=5, label=r"149-rec. IDA ($0 < B^*$)")

    # Clean, collision-free annotations
    ax2.annotate(
        r"$B^* = 0.349\,\mathrm{m/s}$" + "\n" + r"Exact $P=0$ ($I_A < B^*$)",
        xy=(B_star, 0.0045), xytext=(2.2, 0.0020),
        fontsize=5.5, color=TEAL, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.72),
        bbox=dict(boxstyle="round,pad=0.16", fc="white", ec=TEAL, lw=0.55),
    )
    ax2.annotate(
        "15.3% spurious\nFEMA risk $< B^*$",
        xy=(0.22, 0.00075), xytext=(0.046, 0.0028),
        fontsize=5.5, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.72),
        bbox=dict(boxstyle="round,pad=0.16", fc="#FDEDEC", ec=CRIMSON, lw=0.55),
    )
    ax2.annotate(
        r"$77.9\times$ vs. $\mathbb{E}[F_{\mathrm{LN}}(E)]$" + "\n" + r"at $\mu_E = B^*/2$ ($240\times$ pt.)",
        xy=(B_star / 2.0, 0.1573), xytext=(0.48, 0.34),
        fontsize=4.9, color=NAVY, fontweight="bold", zorder=8,
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.72),
        bbox=dict(boxstyle="round,pad=0.15", fc="white", alpha=0.95, ec=NAVY, lw=0.45),
    )

    ax2.set_xlim(0.04, 160.0)
    ax2.set_ylim(1e-5, 1.45)
    ax2.grid(True, which="major")
    ax2.set_xlabel(r"Arias intensity $I_A$ or mean $\mu_E$ (m/s)")
    ax2.set_ylabel(r"Collapse / exceedance probability")
    ax2.set_title(r"(b) FEMA P695 Breakdown (Hospital FPS)", fontweight="bold", color=NAVY, pad=5)
    ax2.legend(loc="lower right", frameon=True, facecolor="white", framealpha=0.94,
               edgecolor="#d5dbdb", fontsize=5.3, borderpad=0.25, labelspacing=0.18, handlelength=1.4)

    out = FIG_DIR / "fig1_left_truncated_and_chernoff_fragility.svg"
    fig.savefig(out, format="svg")
    plt.close(fig)
    print(f"Saved {out}")


# =============================================================================
# FIGURE 2: 149-Record Real Spectral Bandwidth & Narrowband Risk Amplification
# =============================================================================

def make_fig2(data: dict) -> None:
    fig = plt.figure(figsize=(7.15, 2.88))
    gs = GridSpec(1, 2, figure=fig, width_ratios=[1.08, 0.98],
                  wspace=0.28, left=0.075, right=0.985, top=0.88, bottom=0.17)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[0, 1])

    recs = data["real_149_spectral_bandwidth"]["per_record_compact"]
    reg_sum = data["real_149_spectral_bandwidth"]["regime_summary"]

    reg_styles = [
        ("near_fault_pulse", CRIMSON, "o", r"Near-fault pulse ($n=88$, med. $12.4$)"),
        ("crustal_strong", AMBER, "s", r"Crustal strong ($n=16$, med. $15.8$)"),
        ("moderate_regional", SLATE, "^", r"Moderate regional ($n=18$, med. $20.3$)"),
        ("subduction_long_duration", TEAL, "D", r"Subduction ($n=27$, med. $30.8$)"),
    ]
    for reg, col, mk, lbl in reg_styles:
        sub = [r for r in recs if r["regime"] == reg]
        xs = [r["D5_95_s"] for r in sub]
        ys = [r["Neff_win_bin"] for r in sub]
        ax1.loglog(xs, ys, ls="none", marker=mk, ms=3.4, alpha=0.80, color=col,
                   mec="white", mew=0.35, label=lbl, zorder=3)

    nf_med = reg_sum["near_fault_pulse"]["Neff_win_bin"]["median"]
    sub_med = reg_sum["subduction_long_duration"]["Neff_win_bin"]["median"]
    ax1.axhline(nf_med, color=CRIMSON, lw=1.05, ls="--", alpha=0.85, zorder=2)
    ax1.axhline(sub_med, color=TEAL, lw=1.05, ls="--", alpha=0.85, zorder=2)

    annots = [
        ("norcia2016_3A_MZ24_HNN", "2016 Norcia\n($N_{\\mathrm{eff}}=2.7$)", (6.0, 2.35)),
        ("elbistan2023_TK_4612_HNN", "2023 Elbistan\n($3.9$)", (24.0, 2.85)),
        ("illapel2015_C1_CO03_HNE", "2015 Illapel\n($75.2$)", (98.0, 88.0)),
        ("kaikoura2016_NZ_CECS_HN1", "2016 Kaikoura\n($48.8$)", (100.0, 20.0)),
    ]
    by_id = {r["record_id"]: r for r in recs}
    for rid, txt, xy_t in annots:
        r = by_id[rid]
        ax1.annotate(
            txt, xy=(r["D5_95_s"], r["Neff_win_bin"]), xytext=xy_t,
            fontsize=5.4, color="#1a252f", ha="center",
            arrowprops=dict(arrowstyle="->", color="#4a5568", lw=0.65),
        )

    ax1.set_xlim(2.2, 165.0)
    ax1.set_ylim(1.8, 138.0)
    ax1.grid(True, which="major")
    ax1.set_xlabel(r"Strong-motion duration $D_{5\text{--}95}$ (s)")
    ax1.set_ylabel(r"Parseval bandwidth $N_{\mathrm{eff}} = \sum |A_k|^2 / \max |A_k|^2$")
    ax1.set_title(r"(a) Empirical $N_{\mathrm{eff}}$ Across 149 Real Earthquakes", fontweight="bold", color=NAVY, pad=5)
    ax1.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.93,
               edgecolor="#d5dbdb", fontsize=5.4, borderpad=0.26, labelspacing=0.18, markerscale=0.95)

    # Panel (b): Exponential narrowband vulnerability amplification (Theorem 20)
    r_grid = np.linspace(1.0, 3.2, 250)
    phi = rate_fn(r_grid)

    nf_p10 = reg_sum["near_fault_pulse"]["Neff_win_bin"]["p10"]
    curves_b = [
        (1.0, CRIMSON, "-", r"Single-mode ($N_1=1.0$) vs. Subd. ($30.8$)"),
        (nf_p10, AMBER, "--", rf"Near-fault p10 ($N_1={nf_p10:.2f}$) vs. Subd."),
        (nf_med, NAVY, "-.", rf"Near-fault med. ($N_1={nf_med:.1f}$) vs. Subd."),
        (15.78, SLATE, ":", r"Crustal med. ($N_1=15.8$) vs. Subd."),
    ]
    for n1, col, ls, lbl in curves_b:
        amp = np.exp(0.5 * (sub_med - n1) * phi)
        ax2.semilogy(r_grid, amp, color=col, lw=1.5, ls=ls, label=lbl)

    r_hl = 3.0
    phi_3 = float(rate_fn(r_hl))
    a_med_3 = math.exp(0.5 * (sub_med - nf_med) * phi_3)
    a_p10_3 = math.exp(0.5 * (sub_med - nf_p10) * phi_3)
    ax2.plot([r_hl], [a_med_3], "o", color=NAVY, ms=4.2, zorder=5)
    ax2.plot([r_hl], [a_p10_3], "s", color=AMBER, ms=4.2, zorder=5)
    ax2.annotate(r"$3.98\times 10^3\times$", xy=(r_hl, a_med_3), xytext=(2.36, 8.5),
                 fontsize=5.8, color=NAVY, fontweight="bold",
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.72))
    ax2.annotate(r"$1.39\times 10^5\times$", xy=(r_hl, a_p10_3), xytext=(1.95, 1.9e5),
                 fontsize=5.8, color="#A04000", fontweight="bold",
                 arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.72))

    ax2.set_xlim(1.0, 3.2)
    ax2.set_ylim(0.8, 3.5e6)
    ax2.grid(True, which="major")
    ax2.set_xlabel(r"Safety ratio $r = B^* / \mu_E$ (equal mean Arias energy)")
    ax2.set_ylabel(r"Chernoff bound ratio $\exp\!\left(\frac{N_2 - N_1}{2}\Psi(r)\right)$")
    ax2.set_title(r"(b) Chernoff Upper-Bound Ratio (Thm. 20)", fontweight="bold", color=NAVY, pad=5)
    ax2.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.93,
               edgecolor="#d5dbdb", fontsize=5.4, borderpad=0.26, labelspacing=0.18, handlelength=1.5)

    out = FIG_DIR / "fig2_spectral_bandwidth_149_real_records.svg"
    fig.savefig(out, format="svg")
    plt.close(fig)
    print(f"Saved {out}")


# =============================================================================
# FIGURE 3: Junction E Residual-Drift P-Delta Aftershock Fragility Explosion
# =============================================================================

def make_fig3(data: dict) -> None:
    fig = plt.figure(figsize=(7.15, 2.88))
    gs = GridSpec(1, 2, figure=fig, width_ratios=[1.04, 1.02],
                  wspace=0.29, left=0.078, right=0.985, top=0.88, bottom=0.17)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[0, 1])

    r0 = 4.0
    delta_crit = 1.0 - 1.0 / math.sqrt(r0)  # 0.50
    d_grid = np.linspace(0.0, 0.65, 300)
    r_aft = ((1.0 - d_grid) ** 2) * r0

    ax1.axvspan(delta_crit, 0.65, color="#FDEDEC", alpha=0.75, zorder=0)
    ax1.axvline(delta_crit, color=CRIMSON, lw=1.35, ls="--", zorder=3)

    for neff, col, ls, lbl in [
        (3.94, CRIMSON, "-", r"2023 Elbistan ($N_{\mathrm{eff}}=3.94$)"),
        (13.11, NAVY, "-", r"1999 Duzce ($N_{\mathrm{eff}}=13.1$)"),
        (30.75, TEAL, "-.", r"Broadband ($N_{\mathrm{eff}}=30.8$)"),
    ]:
        ax1.semilogy(d_grid, chernoff_vec(r_aft, neff), color=col, lw=1.55, ls=ls, label=lbl)

    dbls = data["aftershock_and_asce7"]["junction_e_historic_doublets"]
    d_iz = dbls[0]
    d_el = dbls[3]
    p_iz0 = chernoff_vec(np.array([r0]), 13.11)[0]
    ax1.plot([d_iz["theta_xp1"]], [d_iz["r0_4_p_damaged"]], "o", color=NAVY, ms=4.8, mec="white", mew=0.7, zorder=6)
    ax1.plot([d_el["theta_xp1"]], [d_el["r0_4_p_damaged"]], "s", color=CRIMSON, ms=4.8, mec="white", mew=0.7, zorder=6)
    ax1.plot([0.0], [p_iz0], "*", color=TEAL, ms=7.8, mec="white", mew=0.4, zorder=6)

    ax1.annotate(
        "1999 Izmit$\\to$Duzce\n($1.07\\times 10^4\\times$)",
        xy=(d_iz["theta_xp1"], d_iz["r0_4_p_damaged"]), xytext=(0.03, 1.3e-2),
        fontsize=5.5, color=NAVY, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.72),
    )
    ax1.annotate(
        "2023 Pazarcik$\\to$Elbistan\n(96.3% bound)",
        xy=(d_el["theta_xp1"], d_el["r0_4_p_damaged"]), xytext=(0.04, 1.15),
        fontsize=5.4, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.72),
    )
    ax1.text(delta_crit + 0.015, 2.2e-3, "Supercritical\n" + r"$r_{\mathrm{after}} \leq 1$" + "\n" + r"($\delta_{\mathrm{crit}}=0.50$)",
             fontsize=5.5, color=CRIMSON, fontweight="bold", va="bottom")
    ax1.annotate(
        "PT self-centering\n($\\theta x_{p1}=0$)",
        xy=(0.0, p_iz0), xytext=(0.04, 3.0e-6),
        fontsize=5.4, color=TEAL, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.72),
    )

    ax1.set_xlim(-0.02, 0.65)
    ax1.set_ylim(1e-6, 5.5)
    ax1.grid(True, which="major")
    ax1.set_xlabel(r"Post-mainshock residual drift fraction $\delta = \theta x_{p1}$")
    ax1.set_ylabel(r"Certified aftershock collapse bound ($r_0 = 4$)")
    ax1.set_title("(a) Junction E Chernoff Bound Inflation (Thms. 27\u201329)", fontweight="bold", color=NAVY, pad=5)
    ax1.legend(loc="lower right", frameon=True, facecolor="white", framealpha=0.94,
               edgecolor="#d5dbdb", fontsize=5.3, borderpad=0.25, labelspacing=0.18, handlelength=1.4)

    # Panel (b): Independent Nonlinear RK4 Stochastic Aftershock Verification
    mod_sw = data["nonlinear_ode_monte_carlo"]["pdelta_aftershock_moderate_sweep"]
    sub_sw = data["nonlinear_ode_monte_carlo"]["pdelta_aftershock_subthreshold_sweep"]

    ds_mod = [p["theta_xp1"] for p in mod_sw]
    p_rk4_mod = [100.0 * p["p_collapse_rk4_emp"] for p in mod_sw]
    b_contr = [100.0 * ((1.0 - d) ** 2) for d in ds_mod]

    ds_sub = [p["theta_xp1"] for p in sub_sw]
    p_ch_sub = [100.0 * p["p_chernoff_lean4_bound"] for p in sub_sw]
    p_exc_sub = [100.0 * p["p_IA_ge_Bafter_emp"] for p in sub_sw]

    ax2.plot(ds_mod, p_rk4_mod, "-o", color=CRIMSON, lw=1.55, ms=4.0, mfc="white", mew=1.0,
             label=r"RK4 collapse ($\mu_{I_A}=0.08\,\mathrm{m/s}$)")
    ax2.plot(ds_mod, b_contr, "--s", color=NAVY, lw=1.35, ms=3.3,
             label="Remaining barrier $(1-\\theta x_{p1})^2$ (%)")
    ax2.plot(ds_sub, p_ch_sub, "-.^", color=AMBER, lw=1.35, ms=3.3,
             label=r"Chernoff bound ($r_0=3$, $\delta_{\mathrm{crit}}=0.423$)")
    ax2.plot(ds_sub, p_exc_sub, ":", color=SLATE, lw=1.25,
             label=r"Empirical $\mathbb{P}(I_A \geq B^*_{\mathrm{after}})$ ($r_0=3$)")

    ax2.axhline(p_rk4_mod[0], color=TEAL, lw=1.05, ls=":", alpha=0.9)
    ax2.text(0.745, 36.2, "Self-centering\n" + r"($\theta x_{p1}=0$): 34.9%",
             ha="right", va="bottom", fontsize=5.2, color=TEAL, fontweight="bold")
    ax2.text(0.02, 103.5, "0 / 57,000 sub-barrier RK4 violations",
             fontsize=5.6, color=NAVY, fontweight="bold")

    ax2.set_xlim(-0.02, 0.76)
    ax2.set_ylim(-3.0, 113.0)
    ax2.grid(True, which="major")
    ax2.set_xlabel(r"Post-mainshock residual drift fraction $\delta = \theta x_{p1}$")
    ax2.set_ylabel(r"Probability / barrier retention (%)")
    ax2.set_title(r"(b) Nonlinear RK4 Collapse & Barrier Contraction", fontweight="bold", color=NAVY, pad=5)
    ax2.legend(loc="center right", bbox_to_anchor=(0.99, 0.66), frameon=True, facecolor="white",
               framealpha=0.94, edgecolor="#d5dbdb", fontsize=5.3, borderpad=0.25, labelspacing=0.18, handlelength=1.4)

    out = FIG_DIR / "fig3_aftershock_fragility_explosion.svg"
    fig.savefig(out, format="svg")
    plt.close(fig)
    print(f"Saved {out}")


# =============================================================================
# FIGURE 4: Certified ASCE 7 50-Year Collapse Risk & Required Barrier Design Map
# =============================================================================

def make_fig4(data: dict) -> None:
    fig = plt.figure(figsize=(7.15, 2.88))
    gs = GridSpec(1, 2, figure=fig, width_ratios=[1.08, 1.00],
                  wspace=0.28, left=0.078, right=0.985, top=0.88, bottom=0.17)
    ax1 = fig.add_subplot(gs[0, 0])
    ax2 = fig.add_subplot(gs[0, 1])

    c_ceus = data["aftershock_and_asce7"]["p50_continuous_curves"]["ceus_moderate"]
    c_mod = data["aftershock_and_asce7"]["p50_continuous_curves"]["moderate_seismic"]
    B_g = np.array(c_ceus["B_grid_mps"])

    ax1.loglog(B_g, 100.0 * np.array(c_ceus["P50_narrowband_N6"]), color=CRIMSON, lw=1.5,
               label=r"CEUS narrowband ($N_{\mathrm{eff}}=6$)")
    ax1.loglog(B_g, 100.0 * np.array(c_ceus["P50_broadband_N31"]), color=TEAL, lw=1.5,
               label=r"CEUS broadband ($N_{\mathrm{eff}}=30.8$)")
    ax1.loglog(B_g, 100.0 * np.array(c_mod["P50_broadband_N31"]), color=NAVY, lw=1.25, ls="--",
               label=r"West. US moderate ($N_{\mathrm{eff}}=30.8$)")

    ax1.axhline(1.0, color=AMBER, lw=1.15, ls="--", zorder=2)
    ax1.axhline(0.1, color=PURPLE, lw=1.05, ls=":", zorder=2)
    ax1.text(0.0033, 1.22, "ASCE 7 Cat. II (1% / 50 yr)", fontsize=5.5, color="#A04000", fontweight="bold")
    ax1.text(0.0033, 0.122, "ASCE 7 Cat. IV (0.1% / 50 yr)", fontsize=5.5, color=PURPLE, fontweight="bold")

    tbl = {r["key"]: r for r in data["aftershock_and_asce7"]["certified_50yr_hazard_table"]["ceus_moderate"]}
    markers = [
        ("mdof8_unbraced", "8-st. soft\nstory", (0.007, 25.0), CRIMSON),
        ("mdof8_spine", "Rocking\nspine", (0.022, 3.3), AMBER),
        ("rc_wall", "RC wall", (0.075, 0.42), SLATE),
        ("hospital_fps", "Hospital FPS\n(0.80%)", (1.45, 2.3), TEAL),
        ("enhanced_pt_spine", "PT spine\n(0.09%)", (0.68, 0.026), NAVY),
    ]
    for key, txt, xy_t, col in markers:
        r = tbl[key]
        bx = r["B_star_mps"]
        py = r["broadband_N31"]["P50_pct"]
        ax1.plot([bx], [py], "o", color=col, ms=4.3, mec="white", mew=0.65, zorder=6)
        ax1.annotate(
            txt, xy=(bx, py), xytext=xy_t, fontsize=5.3, color=col, fontweight="bold", ha="center",
            arrowprops=dict(arrowstyle="->", color=col, lw=0.65),
        )

    ax1.set_xlim(0.0028, 4.8)
    ax1.set_ylim(0.015, 160.0)
    ax1.grid(True, which="major")
    ax1.set_xlabel(r"Certified deterministic Lean 4 barrier $B^*$ (m/s)")
    ax1.set_ylabel(r"Certified 50-year collapse risk $P_{50}$ (%)")
    ax1.set_title(r"(a) Certified $P_{50}$ vs. Barrier $B^*$ & Cures", fontweight="bold", color=NAVY, pad=5)
    ax1.legend(loc="lower left", frameon=True, facecolor="white", framealpha=0.94,
               edgecolor="#d5dbdb", fontsize=5.3, borderpad=0.25, labelspacing=0.18, handlelength=1.4)

    # Panel (b): Closed-form Theorem 25-26 minimum required barrier B*_min / mu_DBE vs N_eff
    n_grid = np.geomspace(2.0, 65.0, 250)
    lam0 = 1.0 / 475.0
    targets = [
        ("ASCE 7 Cat. IV (0.1% / 50 yr)", -math.log(0.999) / 50.0, PURPLE, "-"),
        (r"Nuclear ($10^{-4}$ / yr)", 1.0e-4, CRIMSON, "-"),
        ("ASCE 7 Cat. II (1% / 50 yr)", -math.log(0.99) / 50.0, NAVY, "-"),
    ]

    reg_sum = data["real_149_spectral_bandwidth"]["regime_summary"]
    nf_p25 = reg_sum["near_fault_pulse"]["Neff_win_bin"]["p25"]
    nf_p75 = reg_sum["near_fault_pulse"]["Neff_win_bin"]["p75"]
    sub_p25 = reg_sum["subduction_long_duration"]["Neff_win_bin"]["p25"]
    sub_p75 = reg_sum["subduction_long_duration"]["Neff_win_bin"]["p75"]

    ax2.axvspan(nf_p25, nf_p75, color=CRIMSON, alpha=0.11, zorder=0)
    ax2.axvspan(sub_p25, sub_p75, color=TEAL, alpha=0.12, zorder=0)
    ax2.text(math.sqrt(nf_p25 * nf_p75), 6.2, "Near-fault\nIQR", ha="center", va="center",
             fontsize=5.4, color=CRIMSON, fontweight="bold")
    ax2.text(math.sqrt(sub_p25 * sub_p75), 4.6, "Subduction\nIQR", ha="center", va="center",
             fontsize=5.4, color=TEAL, fontweight="bold")

    for lbl, lam_t, col, ls in targets:
        kappa = (2.0 / n_grid) * np.log(lam0 / lam_t)
        r_suff = 1.0 + kappa + np.sqrt(kappa * kappa + 2.0 * kappa)
        r_ex = np.array([r_suff[i] for i in range(len(n_grid))])
        for i in range(len(n_grid)):
            rv = r_suff[i]
            kv = kappa[i]
            for _ in range(25):
                rv = max(1.0 + 1e-10, rv - (rv - 1.0 - math.log(rv) - kv) / (1.0 - 1.0 / rv))
            r_ex[i] = rv
        ax2.semilogx(n_grid, r_suff, color=col, lw=1.5, ls=ls, label=lbl)
        ax2.semilogx(n_grid, r_ex, color=col, lw=0.9, ls="--", alpha=0.75)

    # Clean non-overlapping log ticks!
    ax2.set_xticks([2, 3, 5, 10, 20, 30, 60])
    ax2.set_xticklabels(["2", "3", "5", "10", "20", "30", "60"])
    ax2.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())

    ax2.text(0.97, 0.57, "Solid: Thm. 25 closed-form\nDashed: exact $\\Psi^{-1}$",
             transform=ax2.transAxes, ha="right", va="center", fontsize=5.3, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="#d5dbdb", lw=0.55))

    ax2.set_xlim(2.0, 65.0)
    ax2.set_ylim(1.0, 11.8)
    ax2.grid(True, which="major")
    ax2.set_xlabel(r"Effective spectral bandwidth $N_{\mathrm{eff}}$ (log scale)")
    ax2.set_ylabel(r"Required barrier ratio $B^*_{\min} / \mu_{\mathrm{DBE}}$")
    ax2.set_title("(b) Minimum Barrier Ratio (Thms. 25\u201326)", fontweight="bold", color=NAVY, pad=5)
    ax2.legend(loc="upper right", frameon=True, facecolor="white", framealpha=0.94,
               edgecolor="#d5dbdb", fontsize=5.3, borderpad=0.25, labelspacing=0.18, handlelength=1.4)

    out = FIG_DIR / "fig4_asce7_annual_risk_and_cures.svg"
    fig.savefig(out, format="svg")
    plt.close(fig)
    print(f"Saved {out}")


def main() -> None:
    data = json.loads(DATA_PATH.read_text())
    eq_data = json.loads(EQ_DATA_PATH.read_text())
    make_fig1(data, eq_data)
    make_fig2(data)
    make_fig3(data)
    make_fig4(data)
    print("All 4 SVG vector figures generated successfully.")


if __name__ == "__main__":
    main()
