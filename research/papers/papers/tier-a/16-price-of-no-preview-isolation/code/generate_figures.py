#!/usr/bin/env python3
"""
Generate 4 publication-grade vector SVG figures (+ temporary PNG previews) for
"The Price of Having No Preview in Stroke-Limited Seismic Isolation".

All numerical data are loaded directly from `code/verified_w3_data.json` and
exact analytical formulas in `code/verify_w3.py`.
"""

from __future__ import annotations

import json
import math
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.gridspec import GridSpec
from matplotlib.patches import FancyBboxPatch, Rectangle

CODE_DIR = Path(__file__).resolve().parent
PAPER_DIR = CODE_DIR.parent
FIG_DIR = PAPER_DIR / "figures"
PREVIEW_DIR = Path("/tmp/w3_fig_preview")
FIG_DIR.mkdir(parents=True, exist_ok=True)
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

sys.path.insert(0, str(CODE_DIR))
import verify_w3 as vw

with open(CODE_DIR / "verified_w3_data.json") as f:
    DATA = json.load(f)

# Colorblind-safe SICON palette
NAVY = "#1B3A5C"
TEAL = "#117A65"
CRIMSON = "#C0392B"
AMBER = "#B7791F"
SLATE = "#475569"
LIGHT_GRAY = "#CBD5E1"
TINT_BLUE = "#EAF1F8"
TINT_RED = "#FDECEA"
TINT_TEAL = "#E8F6F3"
TINT_AMBER = "#FEF5E7"

plt.rcParams.update(
    {
        "font.family": "serif",
        "font.serif": ["New Computer Modern", "CMU Serif", "DejaVu Serif"],
        "mathtext.fontset": "cm",
        "axes.labelsize": 9.3,
        "axes.titlesize": 9.5,
        "xtick.labelsize": 8.4,
        "ytick.labelsize": 8.4,
        "legend.fontsize": 7.4,
        "axes.edgecolor": "#334155",
        "axes.linewidth": 0.75,
        "grid.color": "#94A3B8",
        "grid.linestyle": "--",
        "grid.linewidth": 0.5,
        "grid.alpha": 0.35,
        "svg.fonttype": "path",
    }
)


def save_fig(fig, stem: str):
    svg_path = FIG_DIR / f"{stem}.svg"
    png_path = PREVIEW_DIR / f"{stem}.png"
    fig.savefig(svg_path, format="svg", bbox_inches="tight", pad_inches=0.07)
    fig.savefig(png_path, format="png", dpi=220, bbox_inches="tight", pad_inches=0.07)
    plt.close(fig)
    print(f"  Saved {svg_path.relative_to(PAPER_DIR)} & {png_path}")


# =============================================================================
# Figure 1: Physical Isolation Schematic + Exact C^2 USR Pair & Optimal Trajectories
# =============================================================================
def make_fig1():
    fig = plt.figure(figsize=(10.6, 4.45))
    gs = GridSpec(2, 2, width_ratios=[1.05, 1.25], height_ratios=[1.0, 1.20], wspace=0.28, hspace=0.28)
    ax_sch = fig.add_subplot(gs[:, 0])
    ax_f = fig.add_subplot(gs[0, 1])
    ax_x = fig.add_subplot(gs[1, 1], sharex=ax_f)

    ax = ax_sch
    ax.set_xlim(0.0, 10.0)
    ax.set_ylim(-0.35, 9.0)
    ax.axis("off")
    ax.set_title("(a) Stroke-limited seismic base isolation", fontsize=9.5, fontweight="bold", color=NAVY, pad=6)

    ax.add_patch(Rectangle((0.35, 0.95), 9.3, 0.72, facecolor="#CBD5E1", edgecolor=SLATE, linewidth=1.1, hatch="///"))
    ax.add_patch(Rectangle((0.35, 1.67), 0.72, 4.15, facecolor="#94A3B8", edgecolor=SLATE, linewidth=1.1))
    ax.add_patch(Rectangle((8.93, 1.67), 0.72, 4.15, facecolor="#94A3B8", edgecolor=SLATE, linewidth=1.1))
    ax.text(0.71, 3.74, "Moat\nwall", ha="center", va="center", fontsize=7.2, color="white", fontweight="bold", rotation=90)
    ax.text(9.29, 3.74, "Moat\nwall", ha="center", va="center", fontsize=7.2, color="white", fontweight="bold", rotation=90)

    ax.plot([1.16, 1.16], [1.75, 5.75], color=CRIMSON, lw=1.55, ls="--")
    ax.plot([8.84, 8.84], [1.75, 5.75], color=CRIMSON, lw=1.55, ls="--")

    sup = FancyBboxPatch((2.28, 3.62), 5.44, 2.02, boxstyle="round,pad=0.05,rounding_size=0.14",
                         facecolor=TINT_BLUE, edgecolor=NAVY, linewidth=1.55)
    ax.add_patch(sup)
    ax.text(5.0, 4.98, "Isolated Superstructure", ha="center", va="center", fontsize=8.8, fontweight="bold", color=NAVY)
    ax.text(5.0, 4.24, r"$\ddot{x} + 2\zeta\omega_0 \dot{x} + \omega_0^2 x = u(t) - w(t)$", ha="center", va="center", fontsize=8.2, color="#0F172A")

    ax.annotate("", xy=(1.16, 4.62), xytext=(2.24, 4.62), arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.3))
    ax.text(1.70, 5.00, r"$D$", ha="center", va="bottom", fontsize=8.6, color=CRIMSON, fontweight="bold")
    ax.annotate("", xy=(7.76, 4.62), xytext=(8.84, 4.62), arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.3))
    ax.text(8.30, 5.00, r"$D$", ha="center", va="bottom", fontsize=8.6, color=CRIMSON, fontweight="bold")
    ax.text(4.55, 5.96, r"Hard moat constraint: $|x(t)| \leq D\;\;\forall t \in [0, T]$", ha="center", va="bottom", fontsize=8.0, color=CRIMSON, fontweight="bold")

    sx = 3.15
    ys = np.linspace(1.67, 3.62, 11)
    xs = sx + np.array([0, 0, -0.24, 0.24, -0.24, 0.24, -0.24, 0.24, -0.24, 0, 0])
    ax.plot(xs, ys, color=NAVY, lw=1.35)
    ax.text(sx - 0.34, 2.65, r"$\omega_0^2 x$", ha="right", va="center", fontsize=7.9, color=NAVY)

    dx_p = 5.0
    ax.plot([dx_p, dx_p], [1.67, 2.34], color=SLATE, lw=1.35)
    ax.plot([dx_p - 0.25, dx_p - 0.25, dx_p + 0.25, dx_p + 0.25], [2.85, 2.34, 2.34, 2.85], color=SLATE, lw=1.25)
    ax.plot([dx_p - 0.18, dx_p + 0.18], [2.66, 2.66], color=SLATE, lw=1.75)
    ax.plot([dx_p, dx_p], [2.66, 3.62], color=SLATE, lw=1.35)
    ax.text(dx_p + 0.32, 2.65, r"$2\zeta\omega_0 \dot{x}$", ha="left", va="center", fontsize=7.9, color=SLATE)

    ax_p = 6.90
    ax.plot([ax_p, ax_p], [1.67, 2.24], color=TEAL, lw=1.45)
    ax.add_patch(FancyBboxPatch((ax_p - 0.44, 2.24), 0.88, 0.82, boxstyle="round,pad=0.02,rounding_size=0.08",
                                facecolor=TINT_TEAL, edgecolor=TEAL, linewidth=1.35))
    ax.text(ax_p, 2.65, r"$u(t)$", ha="center", va="center", fontsize=8.4, color=TEAL, fontweight="bold")
    ax.plot([ax_p, ax_p], [3.06, 3.62], color=TEAL, lw=1.45)

    ax.annotate("", xy=(6.8, 0.52), xytext=(3.2, 0.52), arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.8))
    ax.text(5.0, -0.08, r"Ground acceleration $w(t) = a_g(t) = -f(t)$", ha="center", va="bottom", fontsize=8.1, color=AMBER, fontweight="bold")

    obs_box = FancyBboxPatch((0.25, 6.72), 9.50, 1.72, boxstyle="round,pad=0.04,rounding_size=0.14",
                             facecolor="#F8FAFC", edgecolor=TEAL, linewidth=1.25)
    ax.add_patch(obs_box)
    ax.text(5.0, 7.92, r"$\tau_p$-Nonanticipative Policy:  $u(t) = \kappa(t,\, w|_{[0,\,\alpha(t,\tau_p)]})$",
            ha="center", va="center", fontsize=7.6, color=NAVY, fontweight="bold")
    ax.text(5.0, 7.18, r"$\tau_p > 0$: preview   |   $\tau_p = 0$: zero-preview   |   $\tau_p = -\tau_d < 0$: delay",
            ha="center", va="center", fontsize=7.2, color=SLATE)
    ax.annotate("", xy=(7.38, 2.65), xytext=(8.65, 6.72),
                arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.15, ls="--", connectionstyle="arc3,rad=-0.22"))

    ts = np.linspace(0.0, 3.2, 1601)
    f0 = vw.build_usr_pulse(ts, 0.4)
    f1 = vw.build_usr_pulse(ts, 1.2)
    ax_f.axvspan(0.0, 0.4, color=TINT_AMBER, alpha=0.85, zorder=0)
    ax_f.axhline(0.0, color=SLATE, lw=0.6, alpha=0.6)
    ax_f.plot(ts, f1, color=NAVY, lw=2.0, label=r"$f_{1.2}(t)$ (late reversal, $r = 1.2\,\mathrm{s}$)")
    ax_f.plot(ts, f0, color=CRIMSON, lw=1.85, ls="--", label=r"$f_{0.4}(t)$ (early reversal, $r = 0.4\,\mathrm{s}$)")
    ax_f.axvline(0.4, color=AMBER, lw=1.2, ls=":")
    ax_f.text(0.20, -0.95, "Identical\nprefix\n" + r"$[0, t_1]$", ha="center", va="center", fontsize=7.3, color=AMBER, fontweight="bold")
    ax_f.set_ylabel(r"Forcing $f_r(t)$ ($\mathrm{m/s^2}$)")
    ax_f.set_ylim(-1.75, 1.38)
    ax_f.set_xlim(0.0, 3.0)
    ax_f.grid(True)
    ax_f.spines["top"].set_visible(False)
    ax_f.spines["right"].set_visible(False)
    ax_f.legend(loc="upper right", frameon=True, framealpha=0.93, edgecolor=LIGHT_GRAY, fontsize=7.3)
    ax_f.set_title(r"(b) Extreme USR pair ($E_0 = \frac{879}{440}$) & causal vs. oracle responses ($D=0.25\,\mathrm{m}$)",
                   fontsize=9.2, fontweight="bold", color=NAVY, pad=6)
    plt.setp(ax_f.get_xticklabels(), visible=False)

    D = 0.25
    sol = vw.solve_exact_2branch_di(D, 0.0, mode="gamma")
    J0, J1 = sol["J0"], sol["J1"]
    gstar = sol["val_primal"]
    th, sm, sp = sol["theta"], sol["s_minus"], sol["s_plus"]
    d = 0.4
    b0, b1 = gstar * J0, gstar * J1
    segs0_caus = [(0.0, th, -b0), (th, d, +b0), (d, sm, +b0), (sm, 3.2, 0.0)]
    segs1_pre19 = [(0.0, th, -b0), (th, d, +b0), (d, sp, -b1), (sp, 1.9, +b1)]
    _, v19_arr = vw.exact_piecewise_xv_di(np.array([1.9]), 1.2, segs1_pre19)
    t_ret = 1.9 - float(v19_arr[0]) / b1
    segs1_caus = [(0.0, th, -b0), (th, d, +b0), (d, sp, -b1), (sp, t_ret, +b1), (t_ret, 3.2, 0.0)]

    t0_or = -2.0 * (D + 82237 / 75600) / (-59 / 60)
    t1_or = 2.0 * (D - (-366 / 175)) / (61 / 20)
    segs0_or = [(0.0, t0_or, +J0), (t0_or, 3.2, 0.0)]
    segs1_or_pre = [(0.0, t1_or, -J1), (t1_or, 1.9, +J1)]
    _, v19_or = vw.exact_piecewise_xv_di(np.array([1.9]), 1.2, segs1_or_pre)
    t_ret_or = 1.9 - float(v19_or[0]) / J1
    segs1_or = [(0.0, t1_or, -J1), (t1_or, t_ret_or, +J1), (t_ret_or, 3.2, 0.0)]

    x0_c, _ = vw.exact_piecewise_xv_di(ts, 0.4, segs0_caus)
    x1_c, _ = vw.exact_piecewise_xv_di(ts, 1.2, segs1_caus)
    x0_o, _ = vw.exact_piecewise_xv_di(ts, 0.4, segs0_or)
    x1_o, _ = vw.exact_piecewise_xv_di(ts, 1.2, segs1_or)

    ax_x.axvspan(0.0, 0.4, color=TINT_AMBER, alpha=0.85, zorder=0)
    ax_x.axhline(+D, color=CRIMSON, lw=1.1, ls="--", alpha=0.8)
    ax_x.axhline(-D, color=CRIMSON, lw=1.1, ls="--", alpha=0.8)
    ax_x.axhline(0.0, color=SLATE, lw=0.5, alpha=0.5)
    ax_x.plot(ts, x1_o, color=NAVY, lw=1.2, ls=":", alpha=0.65, label=r"Oracle $x^{\mathrm{or}}_{1.2}, x^{\mathrm{or}}_{0.4}$ ($\gamma = 1$)")
    ax_x.plot(ts, x0_o, color=CRIMSON, lw=1.2, ls=":", alpha=0.65)
    ax_x.plot(ts, x1_c, color=NAVY, lw=2.0, label=r"Optimal pair causal $x^*_{1.2}$ ($\gamma_2^* \approx 1.5959$)")
    ax_x.plot(ts, x0_c, color=CRIMSON, lw=1.85, ls="--", label=r"Optimal pair causal $x^*_{0.4}$ (shared $[0, t_1]$)")

    ax_x.scatter([sp, sm], [+D, -D], color=[NAVY, CRIMSON], s=32, zorder=5)
    ax_x.annotate(r"$s_+ \approx 1.46\,\mathrm{s}$", xy=(sp, +D), xytext=(sp + 0.34, +0.268),
                  fontsize=7.5, color=NAVY, fontweight="bold",
                  arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85))
    ax_x.annotate(r"$s_- \approx 2.18\,\mathrm{s}$", xy=(sm, -D), xytext=(sm + 0.16, -0.185),
                  fontsize=7.5, color=CRIMSON, fontweight="bold",
                  arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85))
    ax_x.axvline(th, color=TEAL, lw=1.0, ls="-.", alpha=0.8)
    ax_x.text(th - 0.03, 0.155, r"$\theta$", ha="right", va="center", fontsize=8.3, color=TEAL, fontweight="bold")
    ax_x.text(2.97, +D + 0.015, r"$+D$", ha="right", va="bottom", fontsize=7.6, color=CRIMSON)
    ax_x.text(2.97, -D - 0.018, r"$-D$", ha="right", va="top", fontsize=7.6, color=CRIMSON)

    ax_x.set_xlabel("Time $t$ (s)")
    ax_x.set_ylabel("Stroke $x(t)$ (m)")
    ax_x.set_ylim(-0.315, 0.325)
    ax_x.grid(True)
    ax_x.spines["top"].set_visible(False)
    ax_x.spines["right"].set_visible(False)
    ax_x.legend(loc="lower left", bbox_to_anchor=(0.01, 0.01), frameon=True, framealpha=0.93, edgecolor=LIGHT_GRAY, fontsize=7.0)

    save_fig(fig, "fig1_isolation_and_usr_family")


# =============================================================================
# Figure 2: Certified Extreme-Pair Frontier on Omega_2 + Strict Continuum Escalation
# =============================================================================
def make_fig2():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.35), gridspec_kw={"width_ratios": [1.15, 1.0], "wspace": 0.24})

    # --- Panel (a): Certified extreme-pair frontier (DI continuous on Omega_2 + Osc discrete grid brackets) ---
    tps_dense = np.linspace(0.0, 0.40, 41)
    D_slices = [(0.22, NAVY, "-", r"DI pair, $D = 0.22\,\mathrm{m}$"),
                (0.25, TEAL, "-", r"DI pair, $D = 0.25\,\mathrm{m}$"),
                (0.34, AMBER, "-", r"DI pair, $D = 0.34\,\mathrm{m}$")]
    for D_val, col, ls, lab in D_slices:
        gvals = [1.0 if tp >= 0.3999 else vw.solve_exact_2branch_di(D_val, float(tp), mode="gamma")["val_primal"] for tp in tps_dense]
        ax1.plot(tps_dense, gvals, color=col, lw=2.0, ls=ls, label=lab)

    # Certified damped-oscillator DISCRETE GRID brackets at D = 0.25 m (explicitly distinguished from continuous curve!)
    osc_rows = [r for r in DATA["theorem2_damped_oscillator"]["frontier_certified_ct_brackets"] if abs(r["D"] - 0.25) < 1e-9]
    osc_rows.sort(key=lambda r: r["tau_p"])
    osc_tp = np.array([r["tau_p"] for r in osc_rows])
    osc_lb = np.array([r["gamma_2b_LB_ct"] for r in osc_rows])
    osc_ub = np.array([r["gamma_2b_UB_ct"] for r in osc_rows])
    osc_mid = 0.5 * (osc_lb + osc_ub)
    # Thin visual guide + explicit grid bracket markers (honest: certified at grid points only!)
    ax1.plot(osc_tp, osc_mid, color=CRIMSON, lw=1.0, ls=":", alpha=0.7)
    ax1.errorbar(osc_tp, osc_mid, yerr=[osc_mid - osc_lb, osc_ub - osc_mid], fmt="o", color=CRIMSON,
                 ms=5.0, capsize=3.0, elinewidth=1.4, label=r"Osc. pair grid brackets ($D=0.25\,\mathrm{m}$)")

    ax1.axvspan(0.22113, 0.27449, color=TINT_BLUE, alpha=0.80, zorder=0)
    ax1.text(0.248, 1.032, r"$\tau_p^{\mathrm{bnd}}(D)$" + "\n" + r"($U_2^* = J_+^*$)", ha="center", va="bottom",
             fontsize=7.2, color=NAVY, fontweight="bold")
    ax1.axvline(0.40, color=SLATE, lw=0.9, ls="--", alpha=0.6)
    ax1.text(0.396, 1.09, r"$\tau_p = t_1$" + "\n" + r"($d=0$)", ha="right", va="bottom", fontsize=6.8, color=SLATE)

    ax1.axhline(1.0, color=SLATE, lw=0.8, ls=":")
    ax1.set_xlim(0.0, 0.42)
    ax1.set_ylim(0.97, 1.84)
    ax1.set_xlabel(r"Preview horizon $\tau_p$ (s)")
    ax1.set_ylabel(r"Extreme-pair competitive ratio $\gamma_2^*(D, \tau_p)$")
    ax1.set_title(r"(a) Extreme-pair frontier on $\Omega_2$ & osc. grid brackets", fontsize=9.4, fontweight="bold", color=NAVY, pad=6)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper center", bbox_to_anchor=(0.50, 0.995), ncol=2, columnspacing=0.9, handlelength=1.8,
               frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.4)

    ax_in = ax1.inset_axes([0.54, 0.41, 0.44, 0.37])
    Ds = np.linspace(0.22, 0.34, 60)
    c0, cv = 82237.0 / 75600.0, -59.0 / 60.0
    fa, va = -366.0 / 175.0, 61.0 / 20.0
    J1_arr = va**2 / (2.0 * (Ds - fa)) - 1.5
    d_bnd = (cv + np.sqrt(0.5 * cv**2 + J1_arr * (c0 + Ds))) / J1_arr
    tp_bnd = 0.4 - d_bnd

    ax_in.fill_between(Ds, 0.0, 0.20, color=TINT_TEAL, alpha=0.85)
    ax_in.fill_between(Ds, 0.20, tp_bnd, color=TINT_AMBER, alpha=0.75)
    ax_in.fill_between(Ds, tp_bnd, 0.35, color=TINT_BLUE, alpha=0.92)
    ax_in.plot(Ds, tp_bnd, color=NAVY, lw=1.7)
    ax_in.axhline(0.20, color=TEAL, lw=1.0, ls="--")
    ax_in.text(0.28, 0.095, r"$\Omega_2^{U,\mathrm{int}}$: $U_2^* > J_+^*$", ha="center", va="center", fontsize=6.8, color=TEAL, fontweight="bold")
    ax_in.text(0.28, 0.312, r"$\Omega_2^{U,\mathrm{bnd}}$: $U_2^* \equiv J_+^*$", ha="center", va="center", fontsize=6.8, color=NAVY, fontweight="bold")
    ax_in.text(0.296, 0.228, r"$\tau_p^{\mathrm{bnd}}(D)$", ha="center", va="center", fontsize=6.8, color=NAVY, rotation=10)
    ax_in.set_xlim(0.22, 0.34)
    ax_in.set_ylim(0.0, 0.35)
    ax_in.set_xlabel(r"$D$ (m)", fontsize=7.3, labelpad=1.5)
    ax_in.set_ylabel(r"$\tau_p$ (s)", fontsize=7.3, labelpad=1.5)
    ax_in.set_title(r"2D Krawczyk domain $\Omega_2$", fontsize=7.4, fontweight="bold", color=NAVY, pad=2.5)
    ax_in.tick_params(labelsize=6.8)
    ax_in.set_xticks([0.22, 0.28, 0.34])
    ax_in.set_yticks([0.0, 0.20, 0.35])

    # --- Panel (b): Strict Continuum Escalation (STRICT DIRECTED ROUNDING >= 1.91187 > 1.59589!) ---
    di_K = DATA["theorem2_pure_inertia"]["nested_K_convergence_uniform_dt0005"]
    for tp_val, col, mk, lab in [(0.0, NAVY, "o", r"DI discrete LP, $\tau_p = 0.00\,\mathrm{s}$"),
                                 (0.1, TEAL, "s", r"DI discrete LP, $\tau_p = 0.10\,\mathrm{s}$"),
                                 (0.2, AMBER, "^", r"DI discrete LP, $\tau_p = 0.20\,\mathrm{s}$")]:
        pts = sorted([r for r in di_K if abs(r["tau_p"] - tp_val) < 1e-9], key=lambda r: r["K"])
        ax2.plot([r["K"] for r in pts], [r["gamma_star_K"] for r in pts], color=col, lw=1.9, marker=mk, ms=4.8, label=lab)

    osc_K = DATA["theorem2_damped_oscillator"]["K_convergence_D025_tp0"]
    ax2.plot([r["K"] for r in osc_K], [r["gamma_star_K"] for r in osc_K], color=CRIMSON, lw=1.7, ls="--", marker="D", ms=4.5,
             label=r"Osc. discrete LP, $\tau_p = 0.00\,\mathrm{s}$")

    esc = DATA["theorem2_pure_inertia"]["strict_continuum_escalation_3branch_ct_cert"]
    g3_lb = esc["gamma_3branch_certified_LB_ct"]
    g2_ex = esc["gamma_2branch_exact_ct"]
    ax2.axhline(g3_lb, color=CRIMSON, lw=1.35, ls=":")
    ax2.axhline(g2_ex, color=NAVY, lw=1.0, ls=":", alpha=0.65)
    ax2.annotate("", xy=(12.2, g3_lb), xytext=(12.2, g2_ex),
                 arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.4))
    ax2.text(13.4, 0.5 * (g3_lb + g2_ex) - 0.01,
             "Exact 3-branch CT separation:\n" + r"$\geq +19.80\%$ ($1.91187 > 1.59589$)",
             ha="left", va="center", fontsize=6.6, color=CRIMSON, fontweight="bold",
             bbox=dict(boxstyle="round,pad=0.22", facecolor=TINT_RED, edgecolor=CRIMSON, lw=0.7))

    ax2.set_xscale("log", base=2)
    ax2.set_xticks([2, 3, 5, 9, 17, 33])
    ax2.get_xaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax2.set_xlim(1.75, 52)
    ax2.set_ylim(1.10, 2.48)
    ax2.set_xlabel(r"Number of nested USR branches $K$ (at $D = 0.25\,\mathrm{m}$)")
    ax2.set_ylabel(r"Discrete $K$-branch ratio $\gamma_K^*(0.25, \tau_p)$")
    ax2.set_title(r"(b) Discrete $K$-branch escalation & exact CT separation", fontsize=9.4, fontweight="bold", color=NAVY, pad=6)
    ax2.grid(True)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="lower right", bbox_to_anchor=(0.99, 0.02), frameon=True, framealpha=0.93, edgecolor=LIGHT_GRAY, fontsize=6.7)

    save_fig(fig, "fig2_frontier_and_escalation")


# =============================================================================
# Figure 3: Pair v^2/8 vs. Continuum v^2/4 Delay Blowup & Scaled Ratio Convergence
# =============================================================================
def make_fig3():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.6, 4.35), gridspec_kw={"wspace": 0.25})

    curves_cfg = [
        ("DI_taud_0.15s", NAVY, "o", r"Curve A: DI, $\tau_d = 0.15\,\mathrm{s}$"),
        ("DI_taud_0.20s", TEAL, "s", r"Curve B: DI, $\tau_d = 0.20\,\mathrm{s}$"),
        ("Osc_2.5s_5pct_taud_0.15s", CRIMSON, "^", r"Curve C: Osc. ($2.5\,\mathrm{s}, 5\%$), $\tau_d = 0.15\,\mathrm{s}$"),
    ]

    # --- Panel (a): Log-log 1/delta effort blowup: Extreme Pair (v^2/8) vs Full Continuum (v^2/4, exact 2x!) ---
    curve_handles = []
    for key, col, mk, lab in curves_cfg:
        c = DATA["theorem3_delay_blowup"]["curves"][key]
        pts = [p for p in c["points"] if p["causal_feasible"]]
        deltas = np.array([p["delta"] for p in pts])
        u2_lb = np.array([p["U_LB_ct"] for p in pts])
        u2_ub = np.array([p["U_constructive_UB_ct"] for p in pts])
        uc_ub = np.array([p["U_continuum_constructive_UB_ct"] for p in pts])

        d_line = np.geomspace(deltas.min() * 0.85, deltas.max() * 1.15, 40)
        c_pair = c["exact_limit_delta_U_pair"]
        c_cont = c["exact_limit_delta_U_continuum"]
        ax1.plot(d_line, c_pair / d_line, color=col, lw=1.0, ls=":", alpha=0.75)
        ax1.plot(d_line, c_cont / d_line, color=col, lw=0.95, ls="-.", alpha=0.65)

        u2_mid = 0.5 * (u2_lb + u2_ub)
        eb = ax1.errorbar(deltas, u2_mid, yerr=[u2_mid - u2_lb, u2_ub - u2_mid], fmt=mk + "-", color=col,
                          lw=1.7, ms=4.6, capsize=2.2, elinewidth=1.1, label=lab)
        curve_handles.append(eb)
        ax1.plot(deltas, uc_ub, color=col, lw=1.35, ls="--", marker=mk, ms=4.2, mfc="white", mew=1.2)

    # Annotate exact 2x continuum amplification on Curve C at smallest delta
    cC = DATA["theorem3_delay_blowup"]["curves"]["Osc_2.5s_5pct_taud_0.15s"]
    ptC_min = [p for p in cC["points"] if abs(p["D_over_Dblind"] - 1.005) < 1e-9][0]
    ax1.annotate("", xy=(ptC_min["delta"] * 0.72, ptC_min["U_continuum_constructive_UB_ct"]),
                 xytext=(ptC_min["delta"] * 0.72, ptC_min["U_constructive_UB_ct"]),
                 arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.25))
    ax1.text(ptC_min["delta"] * 0.60, math.sqrt(ptC_min["U_continuum_constructive_UB_ct"] * ptC_min["U_constructive_UB_ct"]),
             r"$2\times$" + "\n" + r"($\frac{v^2}{4}$ vs $\frac{v^2}{8}$)",
             ha="right", va="center", fontsize=6.8, color=CRIMSON, fontweight="bold")

    leg1 = ax1.legend(handles=curve_handles, loc="upper right", frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.5)
    ax1.add_artist(leg1)
    h_p, = ax1.plot([], [], color=SLATE, lw=1.7, marker="o", ms=4.1, label=r"Solid filled: pair $U_2^*(\delta)$ ($\to v^2/8\delta$)")
    h_c, = ax1.plot([], [], color=SLATE, lw=1.35, ls="--", marker="o", ms=3.9, mfc="white", mew=1.2, label=r"Dashed open: continuum $U_{\mathrm{cont}}^{\mathrm{UB}}(\delta)$ ($\to v^2/4\delta$)")
    ax1.legend(handles=[h_p, h_c], loc="lower left", frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.1)

    x_tri = np.array([3.0e-3, 1.15e-2])
    y_tri = np.array([250.0, 250.0 * (3.0e-3 / 1.15e-2)])
    ax1.plot([x_tri[0], x_tri[1], x_tri[0], x_tri[0]], [y_tri[0], y_tri[1], y_tri[1], y_tri[0]], color=SLATE, lw=1.0)
    ax1.text(math.sqrt(x_tri[0] * x_tri[1]), y_tri[1] * 0.78, "slope $-1$", ha="center", va="top", fontsize=7.3, color=SLATE, fontweight="bold")

    ax1.set_xscale("log")
    ax1.set_yscale("log")
    ax1.set_xlim(7.5e-6, 1.8e-2)
    ax1.set_ylim(1.05, 2400)
    ax1.set_xlabel(r"Clearance margin $\delta = D - D_{\mathrm{blind}}(\tau_d)$ (m)")
    ax1.set_ylabel(r"Certified causal effort $U^*(\delta)$ ($\mathrm{m/s^2}$)")
    ax1.set_title(r"(a) Delay effort blowup: pair ($\frac{v^2}{8\delta}$) vs. continuum ($\frac{v^2}{4\delta}$)", fontsize=9.3, fontweight="bold", color=NAVY, pad=6)
    ax1.grid(True, which="major")
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)

    # --- Panel (b): Scaled extreme-pair ratio convergence + continuum ratio lower constants (>2x!) ---
    for key, col, mk, lab in curves_cfg:
        c = DATA["theorem3_delay_blowup"]["curves"][key]
        pts = [p for p in c["points"] if p["causal_feasible"]]
        rel = np.array([p["D_over_Dblind"] - 1.0 for p in pts])
        dg_lb = np.array([p["delta_times_gamma_LB"] for p in pts])
        dg_ub = np.array([p["delta_times_gamma_UB"] for p in pts])
        lim_lo, lim_hi = c["pair_limit_delta_gamma_enclosure"]
        lim_mid = 0.5 * (lim_lo + lim_hi)
        cont_lb = c["continuum_delay_theorem"]["continuum_limit_delta_gamma_LB_rigorous"]

        order = np.argsort(rel)
        ax2.fill_between(rel[order], dg_lb[order], dg_ub[order], color=col, alpha=0.18)
        ax2.plot(rel[order], dg_ub[order], color=col, lw=1.6, marker=mk, ms=4.4, label=lab)
        ax2.plot(rel[order], dg_lb[order], color=col, lw=1.35, ls="--", marker=mk, ms=3.7, mfc="white", mew=1.1)
        ax2.axhline(lim_mid, color=col, lw=1.1, ls=":", alpha=0.85)
        # Short horizontal continuum lower-constant marker at left edge (rel in [0.0045, 0.045])!
        ax2.plot([0.0045, 0.045], [cont_lb, cont_lb], color=col, lw=1.9, ls="-.")

    # Direct clean labels for pair limits AND strict downward-rounded continuum liminf lower bounds!
    ax2.text(0.0050, 0.02075, r"Cont. C $\liminf$ LB $\geq 0.02022$ ($\geq 2.084\times$)", fontsize=6.4, color=CRIMSON, fontweight="bold", va="bottom")
    ax2.text(0.0050, 0.01355, r"Cont. B $\liminf$ LB $\geq 0.01305$ ($\geq 2.044\times$)", fontsize=6.4, color=TEAL, fontweight="bold", va="bottom")
    ax2.text(0.0050, 0.00348, r"Cont. A $\liminf$ LB $\geq 0.00303$ ($\geq 2.028\times$)", fontsize=6.4, color=NAVY, fontweight="bold", va="bottom")

    ax2.text(0.0050, 0.00970 - 0.00055, r"Pair C: $0.00970$", fontsize=6.6, color=CRIMSON, va="top")
    ax2.text(0.0050, 0.00638 - 0.00055, r"Pair B: $0.00638$", fontsize=6.6, color=TEAL, va="top")
    ax2.text(0.0050, 0.00149 - 0.00030, r"Pair A: $0.00149$", fontsize=6.6, color=NAVY, va="top")

    ax2.plot([], [], color=SLATE, lw=1.6, label=r"Solid / dashed: pair $\delta\gamma_2^*$ UB / LB")
    ax2.plot([], [], color=SLATE, lw=1.1, ls=":", label=r"Dotted: pair limit $v^2 / [4(J_-^* + J_+^*)]$")
    ax2.plot([], [], color=SLATE, lw=1.9, ls="-.", label=r"Dash-dot: continuum $\liminf$ ratio LB")

    ax2.set_xscale("log")
    ax2.set_xlim(0.0042, 1.35)
    ax2.set_ylim(0.0, 0.0325)
    ax2.set_xlabel(r"Relative clearance margin $\delta / D_{\mathrm{blind}}(\tau_d)$")
    ax2.set_ylabel(r"Scaled competitive ratio $\delta \cdot \gamma^*(\delta)$ (m)")
    ax2.set_title(r"(b) Pair $\delta\gamma_2^*$ limit & continuum ratio amplification", fontsize=9.3, fontweight="bold", color=NAVY, pad=6)
    ax2.grid(True, which="major")
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper left", frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.2)

    save_fig(fig, "fig3_delay_blowup_matching")


# =============================================================================
# Figure 4: 149-Record / 11-Held-Out-Earthquake Empirical Benchmark
# =============================================================================
def make_fig4():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.1, 4.75), gridspec_kw={"width_ratios": [1.0, 1.22], "wspace": 0.46})

    bm = DATA["benchmark_149_real_earthquakes"]["results_by_stroke"]
    tps = [0.0, 0.10, 0.25, 0.50, 1.00, 2.00]
    tp_keys = [f"tau_p_{tp:.2f}s" for tp in tps]

    # --- Panel (a): Conditional + Paired cohorts across D = 0.20, 0.30, 0.40 m ---
    stroke_cfgs = [
        ("D_0.20m", TEAL, "s", r"Cond. strong ($D=0.20\,\mathrm{m}$)"),
        ("D_0.30m", NAVY, "o", r"Cond. strong ($D=0.30\,\mathrm{m}$, $n=7$" + "\u2013" + r"$10$)"),
        ("D_0.40m", AMBER, "^", r"Cond. strong ($D=0.40\,\mathrm{m}$)"),
    ]
    for sk, col, mk, lab in stroke_cfgs:
        mpcs = bm[sk]["mpc_by_preview"]
        vals = [0.5 * (mpcs[k]["heldout_test_83"]["ratio_strong_vs_JUB_median"] + mpcs[k]["heldout_test_83"]["ratio_strong_vs_JLB_median"]) for k in tp_keys]
        ax1.plot(tps, vals, color=col, lw=1.9, marker=mk, ms=4.8, label=lab)

    mpcs30 = bm["D_0.30m"]["mpc_by_preview"]
    paired30_all = [0.5 * (mpcs30[k]["paired_fixed_cohort_test"]["all_active_paired_median_ratio_vs_JUB"]
                           + mpcs30[k]["paired_fixed_cohort_test"]["all_active_paired_median_ratio_vs_JLB"]) for k in tp_keys]
    paired30_str = [0.5 * (mpcs30[k]["paired_fixed_cohort_test"]["strong_Jge020_paired_median_ratio_vs_JUB"]
                           + mpcs30[k]["paired_fixed_cohort_test"]["strong_Jge020_paired_median_ratio_vs_JLB"]) for k in tp_keys]
    ax1.plot(tps, paired30_all, color=NAVY, lw=1.65, ls="--", marker="o", ms=4.2, mfc="white", mew=1.2,
             label=r"Paired all-active ($D=0.30\,\mathrm{m}, n=28$)")
    ax1.plot(tps, paired30_str, color=CRIMSON, lw=1.65, ls="-.", marker="D", ms=4.0, mfc="white", mew=1.2,
             label=r"Paired strong ($D=0.30\,\mathrm{m}, n=4$)")

    pass30 = 0.5 * (bm["D_0.30m"]["passive_dev_tuned"]["heldout_test_83"]["ratio_strong_vs_JUB_median"]
                    + bm["D_0.30m"]["passive_dev_tuned"]["heldout_test_83"]["ratio_strong_vs_JLB_median"])
    sa30 = 0.5 * (bm["D_0.30m"]["semiactive_dev_tuned"]["heldout_test_83"]["ratio_strong_vs_JUB_median"]
                  + bm["D_0.30m"]["semiactive_dev_tuned"]["heldout_test_83"]["ratio_strong_vs_JLB_median"])
    ax1.axhline(pass30, color=CRIMSON, lw=1.1, ls=":", label=f"Passive cond. strong ($D=0.30\\,\\mathrm{{m}}$: {pass30:.1f}x)")
    ax1.axhline(sa30, color=SLATE, lw=1.1, ls=":", label=f"Semi-Active cond. strong ($D=0.30\\,\\mathrm{{m}}$: {sa30:.1f}x)")
    ax1.axhline(1.0, color="#64748B", lw=0.7, ls="-", alpha=0.5)

    # Clean callout showing BOTH conditional and paired reductions at D = 0.30 m (no crossing arrow)
    ax1.text(0.02, 1.04,
             "At $D=0.30\\,\\mathrm{m}$ ($\\tau_p=0 \\to 2\\,\\mathrm{s}$):\n"
             "Cond. strong: 8.6x $\\to$ 1.5x\n"
             "Paired strong ($n=4$): 14.9x $\\to$ 1.9x",
             fontsize=6.6, color=NAVY, fontweight="bold", va="bottom", ha="left",
             bbox=dict(boxstyle="round,pad=0.24", facecolor=TINT_BLUE, edgecolor=NAVY, lw=0.65))

    ax1.set_yscale("log")
    ax1.set_xlim(-0.07, 2.12)
    ax1.set_ylim(0.92, 45.0)
    ax1.set_xticks([0.0, 0.25, 0.50, 1.00, 2.00])
    ax1.set_xticklabels(["0.0", "0.25", "0.5", "1.0", "2.0"])
    ax1.set_yticks([1, 2, 3, 5, 10, 20, 30])
    ax1.get_yaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax1.set_xlabel(r"Supplied preview horizon $\tau_p$ (s)")
    ax1.set_ylabel(r"Median ratio $\|u\|_\infty / J^*$ (held-out Test)")
    ax1.set_title("(a) Conditional & paired ratios vs. preview (83 Test records)", fontsize=9.2, fontweight="bold", color=NAVY, pad=6)
    ax1.grid(True, which="major")
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper right", frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.2)

    # --- Panel (b): 8 contributing active events + 3 explicitly marked empty events + 95% CIs ---
    ev_active = [
        ("2023 Kahramanmaras (Elbistan)", "2023 Elbistan (3/8)"),
        ("2011 Christchurch (NZ)", "2011 Christchurch (8/10)"),
        ("1999 Chi-Chi", "1999 Chi-Chi (7/12)"),
        ("2023 Kahramanmaras (Pazarcik)", "2023 Pazarcik (9/12)"),
        ("2010 El Mayor-Cucapah", "2010 El Mayor (1/2)"),
        ("2016 Kaikoura (NZ)", "2016 Kaikoura (3/14)"),
        ("2014 South Napa (CA)", "2014 South Napa (2/6)"),
        ("2019 Ridgecrest (CA)", "2019 Ridgecrest (1/9)"),
    ]
    ev_empty = [
        "2004 Parkfield (0/2)",
        "2016 Amatrice (0/4)",
        "2021 Chignik (0/4)",
    ]
    c_m0 = bm["D_0.30m"]["mpc_by_preview"]["tau_p_0.00s"]["heldout_event_level"]
    c_m05 = bm["D_0.30m"]["mpc_by_preview"]["tau_p_0.50s"]["heldout_event_level"]
    c_m20 = bm["D_0.30m"]["mpc_by_preview"]["tau_p_2.00s"]["heldout_event_level"]
    c_pa = bm["D_0.30m"]["passive_dev_tuned"]["heldout_event_level"]
    c_sa = bm["D_0.30m"]["semiactive_dev_tuned"]["heldout_event_level"]

    # Y positions: 8 active events (y=11..4), 3 empty events (y=3.1, 2.5, 1.9), then separator, then 3 CI rows
    y_act = np.linspace(11.0, 4.4, len(ev_active))
    y_emp = np.array([3.45, 2.85, 2.25])
    for idx, (ev_key, _) in enumerate(ev_active):
        y = y_act[idx]
        v0 = c_m0["per_event_all_11"][ev_key]["median_ratio_vs_JUB"]
        v05 = c_m05["per_event_all_11"][ev_key]["median_ratio_vs_JUB"]
        v20 = c_m20["per_event_all_11"][ev_key]["median_ratio_vs_JUB"]
        vpa = c_pa["per_event_all_11"][ev_key]["median_ratio_vs_JUB"]
        vsa = c_sa["per_event_all_11"][ev_key]["median_ratio_vs_JUB"]
        ax2.plot([v20, v0], [y, y], color=NAVY, lw=1.3, alpha=0.45, zorder=1)
        ax2.scatter([v0], [y], color=CRIMSON, marker="o", s=42, zorder=4, label=r"MPC $\tau_p=0.00\,\mathrm{s}$" if idx == 0 else None)
        ax2.scatter([v05], [y], color=AMBER, marker="s", s=36, zorder=4, label=r"MPC $\tau_p=0.50\,\mathrm{s}$" if idx == 0 else None)
        ax2.scatter([v20], [y], color=TEAL, marker="D", s=38, zorder=4, label=r"MPC $\tau_p=2.00\,\mathrm{s}$" if idx == 0 else None)
        ax2.scatter([vpa], [y], color=SLATE, marker="x", s=36, lw=1.35, zorder=3, label="Passive (RK4)" if idx == 0 else None)
        ax2.scatter([vsa], [y], color=NAVY, marker="+", s=48, lw=1.35, zorder=3, label="Semi-Active (RK4)" if idx == 0 else None)

    # Explicitly mark the 3 slack-only (empty) held-out events
    ax2.axhline(3.92, color=LIGHT_GRAY, lw=0.8, ls=":")
    for y_e in y_emp:
        ax2.text(1.35, y_e, r"$J^* = 0$ on all records (no active ratio; all feasible)", fontsize=6.6, color=SLATE, style="italic", va="center", ha="left")

    ax2.axhline(1.72, color=SLATE, lw=0.85, ls="--", alpha=0.7)
    ci_rows = [
        (1.22, c_m0, CRIMSON, "o"),
        (0.62, c_m05, AMBER, "s"),
        (0.02, c_m20, TEAL, "D"),
    ]
    for y_ci, cobj, col, mk in ci_rows:
        med = cobj["event_median_of_medians"]
        lo = cobj["cluster_bootstrap_95ci_lo"]
        hi = cobj["cluster_bootstrap_95ci_hi"]
        ax2.errorbar([med], [y_ci], xerr=[[med - lo], [hi - med]], fmt=mk, color=col,
                     ms=5.2, lw=1.7, capsize=3.2, elinewidth=1.5, zorder=5)
        ax2.text(hi * 1.14, y_ci, f"{med:.1f} [{lo:.1f}, {hi:.1f}]", va="center", ha="left",
                 fontsize=7.0, color=col, fontweight="bold")

    yticks_all = list(y_act) + list(y_emp) + [1.22, 0.62, 0.02]
    ylabels_all = (
        [lbl for _, lbl in ev_active]
        + ev_empty
        + [r"8-Ev. Med. ($\tau_p=0.0$)", r"8-Ev. Med. ($\tau_p=0.5$)", r"8-Ev. Med. ($\tau_p=2.0$)"]
    )
    ax2.set_yticks(yticks_all)
    ax2.set_yticklabels(ylabels_all, fontsize=7.2)
    ax2.set_xscale("log")
    ax2.set_xlim(1.1, 400)
    ax2.set_ylim(-0.45, 11.65)
    ax2.set_xticks([1, 2, 5, 10, 20, 50, 100, 200])
    ax2.get_xaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax2.set_xlabel(r"Per-event median ratio $\|u\|_\infty / J^*_{\mathrm{UB}}$ ($D = 0.30\,\mathrm{m}$)")
    ax2.set_title("(b) 8 contributing active events (of 11 held-out) & 95% CIs", fontsize=9.2, fontweight="bold", color=NAVY, pad=6)
    ax2.grid(True, axis="x", which="major")
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.legend(loc="upper right", frameon=True, framealpha=0.94, edgecolor=LIGHT_GRAY, fontsize=6.6)

    save_fig(fig, "fig4_earthquake_benchmark")


def main():
    print("Generating 4 upgraded publication-grade vector SVG figures...")
    make_fig1()
    make_fig2()
    make_fig3()
    make_fig4()
    print("All 4 figures generated cleanly!")


if __name__ == "__main__":
    main()
