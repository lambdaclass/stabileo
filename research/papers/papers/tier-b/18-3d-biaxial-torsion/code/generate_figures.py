#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern SVG vector figures for Paper 18:
  Energy Lower Bounds for Idealized Biaxial Yielding and Elastic Diaphragm Torsion
  under Two-Component Excitation.

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_biaxial_yield_and_100_30_breakdown.svg
  ../figures/fig2_torsional_eccentricity_cliff.svg
  ../figures/fig3_real_52_pairs_biaxial_validation.svg
  ../figures/fig4_perimeter_spine_cure_and_benchmarks.svg
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import matplotlib.patches as patches
import numpy as np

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
    "xtick.labelsize": 7.4,
    "ytick.labelsize": 7.4,
    "axes.labelsize": 8.0,
    "axes.titlesize": 8.1,
    "legend.fontsize": 6.2,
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
LIGHT_BG = "#F4F7FA"

HERE = Path(__file__).resolve().parent
PAPER_DIR = HERE.parent
DATA_PATH = HERE / "verified_results.json"
FIG_DIR = PAPER_DIR / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def save_svg(fig, name: str) -> None:
    out = FIG_DIR / name
    fig.savefig(out, format="svg", bbox_inches="tight", pad_inches=0.05)
    plt.close(fig)
    print(f"Wrote {out}")


# ============================================================================
# FIGURE 1: Circular Yield Disk, Static Surrogate Polygons & 52-Pair IA Ratio
# ============================================================================

def make_fig1(data: dict) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(9.8, 3.12), gridspec_kw={"width_ratios": [1.05, 1.0, 1.05]})
    plt.subplots_adjust(wspace=0.40)

    # (a) Assumed Circular Yield Disk vs. Static Octagonal Surrogates
    ax = axes[0]
    th = np.linspace(0, 2 * math.pi, 400)
    sq_x = [-1, 1, 1, -1, -1]
    sq_y = [-1, -1, 1, 1, -1]
    ax.fill(sq_x, sq_y, color=CRIMSON, alpha=0.06, zorder=1)
    ax.plot(sq_x, sq_y, color=CRIMSON, ls="--", lw=1.2, label=r"Uncoupled sq. ($2\times$ energy)", zorder=2)

    def octagon_pts(alpha: float):
        c = 1.0 / (1.0 + alpha)
        return (
            [1, c, 0, -c, -1, -c, 0, c, 1],
            [0, c, 1, c, 0, -c, -1, -c, 0],
        )

    ox30, oy30 = octagon_pts(0.30)
    ax.fill(ox30, oy30, color=AMBER, alpha=0.14, zorder=3)
    ax.plot(ox30, oy30, color=AMBER, lw=1.35, label=r"$\alpha=0.30$ oct. ($\frac{200}{169}$ norm$^2$)", zorder=4)

    ax.fill(np.cos(th), np.sin(th), color=NAVY, alpha=0.14, zorder=5)
    ax.plot(np.cos(th), np.sin(th), color=NAVY, lw=1.65, label=r"Yield disk $f_x^2+f_y^2\leq F_y^2$", zorder=6)

    ox41, oy41 = octagon_pts(math.sqrt(2.0) - 1.0)
    ax.plot(ox41, oy41, color=TEAL, ls="-.", lw=1.25, label=r"Inscribed ($\alpha^*=\sqrt{2}-1$)", zorder=7)

    ax.plot([0, 1.08], [0, 1.08], color=SLATE, ls=":", lw=0.85, zorder=2)
    c_circ = 1.0 / math.sqrt(2.0)
    c_30 = 10.0 / 13.0
    ax.scatter([c_circ, c_30, 1.0], [c_circ, c_30, 1.0],
               c=[NAVY, AMBER, CRIMSON], s=[24, 24, 24], edgecolors="white", lw=0.6, zorder=9)
    ax.annotate(r"$(1,1)$", xy=(1.0, 1.0), xytext=(0.48, 1.09), fontsize=6.4, color=CRIMSON)
    ax.annotate(r"$(\frac{10}{13},\frac{10}{13})$", xy=(c_30, c_30), xytext=(1.15, 0.34),
                fontsize=6.1, color=AMBER, ha="center",
                arrowprops=dict(arrowstyle="->", lw=0.6, color=AMBER))
    ax.annotate(r"$(\frac{1}{\sqrt{2}},\frac{1}{\sqrt{2}})$", xy=(c_circ, c_circ), xytext=(0.04, 0.30),
                fontsize=6.1, color=NAVY,
                arrowprops=dict(arrowstyle="->", lw=0.6, color=NAVY))

    ax.set_aspect("equal")
    ax.set_xlim(-1.26, 1.48)
    ax.set_ylim(-1.26, 1.32)
    ax.axhline(0, color="#95a5a6", lw=0.5, zorder=0)
    ax.axvline(0, color="#95a5a6", lw=0.5, zorder=0)
    ax.set_xlabel(r"Normalized force $f_x / F_y$")
    ax.set_ylabel(r"Normalized force $f_y / F_y$")
    ax.set_title(r"(a) Assumed Yield Disk vs. Polygons", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.23), ncol=2, frameon=True,
              facecolor="white", edgecolor="#d5dbdb", fontsize=5.3, handlelength=1.4, columnspacing=0.55)

    # (b) Compliance-Weighted Supply Ratio Q_K(1,1) / Q_K(1, alpha) vs. rho >= 0
    ax = axes[1]
    rho = np.linspace(0.0, 0.99, 200)
    a_star = math.sqrt(2.0) - 1.0
    ratio_30 = 2.0 * (1.0 + rho) / (1.09 + 0.6 * rho)
    ratio_41 = 2.0 * (1.0 + rho) / (1.0 + a_star ** 2 + 2.0 * a_star * rho)
    ax.fill_between(rho, 1.0, ratio_30, color=CRIMSON, alpha=0.10, zorder=1)
    ax.plot(rho, ratio_30, color=CRIMSON, lw=1.75, label=r"$(1,0.3)$: $\frac{2(1+\rho)}{1.09+0.6\rho}$")
    ax.plot(rho, ratio_41, color=TEAL, ls="-.", lw=1.45, label=r"$(1,\sqrt{2}-1)$: $\frac{2(1+\rho)}{1+\alpha^{*2}+2\alpha^*\rho}$")
    ax.axhline(2.0, color=NAVY, ls="--", lw=1.1, label=r"Single-axis $(1,0)$ at $\rho=0$ ($2\times$)")
    ax.axhline(1.0, color=SLATE, ls=":", lw=0.9)

    ax.scatter([0.0, 0.99], [200.0 / 109.0, 2.0 * 1.99 / (1.09 + 0.6 * 0.99)],
               color=CRIMSON, s=26, edgecolor="white", lw=0.6, zorder=6)
    ax.annotate(r"$\frac{200}{109} \approx 1.835\times$", xy=(0.0, 200.0 / 109.0),
                xytext=(0.14, 1.50), fontsize=6.8, color=CRIMSON,
                arrowprops=dict(arrowstyle="->", lw=0.65, color=CRIMSON))
    ax.annotate(r"$\to \frac{400}{169} \approx 2.367\times$", xy=(0.98, 2.355),
                xytext=(0.34, 2.38), fontsize=6.6, color=CRIMSON,
                arrowprops=dict(arrowstyle="->", lw=0.65, color=CRIMSON))
    ax.text(0.50, 1.07, r"Attenuated supply $< Q_K(1,1)$", fontsize=6.1, color=CRIMSON, ha="center", style="italic")

    ax.set_xlim(-0.03, 1.04)
    ax.set_ylim(0.95, 2.58)
    ax.grid(True)
    ax.set_xlabel(r"Cross-compliance $\rho = k_{xy}/\sqrt{k_{xx}k_{yy}} \geq 0$")
    ax.set_ylabel(r"Supply ratio $Q_K(1,1)/Q_K(1,\alpha)$")
    ax.set_title(r"(b) Synchronous Supply Ratio vs. $\rho$", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.23), ncol=1, frameon=True,
              facecolor="white", edgecolor="#d5dbdb", fontsize=5.4, handlelength=1.5)

    # (c) 52-Pair Historical Orthogonal Arias Ratio Distribution
    ax = axes[2]
    ratios = [r["ia_min_over_max"] for r in data["exp1_biaxial_circular_yield"]["per_pair"]]
    bins = np.linspace(0.0, 1.0, 16)
    ax.hist(ratios, bins=bins, color=NAVY, alpha=0.78, edgecolor="white", lw=0.7, zorder=3,
            label="52 recorded horizontal pairs")
    ax.axvline(0.09, color=CRIMSON, ls="--", lw=1.6, zorder=5, label=r"Reference line $0.30^2=0.09$")
    med_r = float(np.median(ratios))
    ax.axvline(med_r, color=TEAL, ls="-.", lw=1.6, zorder=5, label=f"Sample median = {med_r:.3f}")
    ax.axvspan(0.0, 0.09, color=CRIMSON, alpha=0.12, zorder=1)
    ax.annotate("52/52 pairs\n" + r"exceed $0.09$", xy=(0.09, 9.5), xytext=(0.20, 9.3),
                fontsize=6.6, fontweight="bold", color=CRIMSON,
                arrowprops=dict(arrowstyle="<-", lw=0.75, color=CRIMSON))

    ax.set_xlim(0.0, 1.02)
    ax.set_ylim(0, 12.2)
    ax.grid(True, axis="y")
    ax.set_xlabel(r"Pair Arias ratio $I_{A,\min} / I_{A,\max}$")
    ax.set_ylabel("Number of station pairs")
    ax.set_title(r"(c) Recorded Pair Energy Ratios", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper center", bbox_to_anchor=(0.5, -0.23), ncol=1, frameon=True,
              facecolor="white", edgecolor="#d5dbdb", fontsize=5.4, handlelength=1.5)

    save_svg(fig, "fig1_biaxial_yield_and_100_30_breakdown.svg")


# ============================================================================
# FIGURE 2: Asymmetric 3-DOF Square Diaphragm, Damping Compliance & Bounds
# ============================================================================

def make_fig2(data: dict) -> None:
    fig = plt.figure(figsize=(9.8, 3.15))
    gs = fig.add_gridspec(1, 3, width_ratios=[1.05, 1.02, 1.18], wspace=0.38)

    # (a) Asymmetric-Resistance Square Diaphragm Schematic
    ax = fig.add_subplot(gs[0, 0])
    slab = patches.Rectangle((-1.0, -1.0), 2.0, 2.0, facecolor=LIGHT_BG, edgecolor=NAVY, lw=1.35, zorder=1)
    ax.add_patch(slab)

    g = 0.30 * 2.0 / math.sqrt(6.0)
    cols = [
        (-1.0, -1.0, (1 - g) ** 2, CRIMSON),
        ( 1.0, -1.0, (1 + g) * (1 - g), SLATE),
        (-1.0,  1.0, (1 - g) * (1 + g), SLATE),
        ( 1.0,  1.0, (1 + g) ** 2, NAVY),
    ]
    for cx, cy, w, col in cols:
        rad = 0.14 * math.sqrt(w)
        circ = patches.Circle((cx, cy), rad, facecolor=col, edgecolor="white", lw=0.9, zorder=5)
        ax.add_patch(circ)
    ax.text(-1.02, -1.24, "Flexible corner\n" + r"$(-b,-b)$, $b=10\,$m", fontsize=6.1, color=CRIMSON, ha="left", va="top")
    ax.text(1.02, 1.23, "Stiff corner\n" + r"$(+b,+b)$", fontsize=6.1, color=NAVY, ha="right", va="bottom")

    ex_p, ey_p = 0.32, 0.32
    ax.scatter([0.0], [0.0], color=NAVY, s=34, marker="o", zorder=7)
    ax.scatter([ex_p], [ey_p], color=AMBER, s=44, marker="D", edgecolor="white", lw=0.6, zorder=8)
    ax.annotate("", xy=(ex_p, ey_p), xytext=(0.0, 0.0),
                arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.3), zorder=6)
    ax.text(-0.20, -0.22, "CM", fontsize=7.0, fontweight="bold", color=NAVY)
    ax.text(0.32, 0.56, r"CS $(e_x,e_y)$", fontsize=6.3, fontweight="bold", color=AMBER, ha="center")

    ax.annotate("", xy=(-0.56, 0.56), xytext=(0.56, -0.56),
                arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.35, ls="--"), zorder=6)
    ax.text(-0.92, 0.62, r"Max $K$: $\phi^*=135^\circ$" + "\n" + r"$(e_y, -e_x)$", fontsize=5.9, color=CRIMSON, ha="left")

    arc = patches.Arc((ex_p, ey_p), 0.70, 0.70, angle=0, theta1=200, theta2=310, color=TEAL, lw=1.15)
    ax.add_patch(arc)
    ax.text(0.30, -0.32, r"$\theta_z$", fontsize=7.6, color=TEAL, fontweight="bold")

    ax.set_aspect("equal")
    ax.set_xlim(-1.45, 1.45)
    ax.set_ylim(-1.70, 1.60)
    ax.axis("off")
    ax.set_title(r"(a) Square Floor ($20\times20\,$m, $\Omega_\theta=1$)", fontweight="bold", color=NAVY, pad=6)

    # (b) Polar Plot of Directional Stiffness-Damping Compliance kappa(phi) / kappa_0
    axp = fig.add_subplot(gs[0, 1], projection="polar")
    phi = np.linspace(0, 2 * math.pi, 360)
    for er, col, ls, lbl in [
        (0.00, TEAL, "-", r"$e/r_k=0.00$"),
        (0.15, AMBER, "-.", r"$e/r_k=0.15$"),
        (0.30, CRIMSON, "-", r"$e/r_k=0.30$"),
    ]:
        kap = (1.0 + er * er) * (np.cos(phi) ** 2 + np.sin(phi) ** 2) - 2.0 * (er * er) * np.cos(phi) * np.sin(phi)
        axp.plot(phi, kap, color=col, ls=ls, lw=1.5, label=lbl)
        if er == 0.30:
            axp.fill(phi, kap, color=CRIMSON, alpha=0.09)
    axp.scatter([0.0, 3 * math.pi / 4], [1.09, 1.18], color=[NAVY, CRIMSON], s=24, zorder=8)
    axp.annotate(r"$\lambda_{\max}=1.18$", xy=(3 * math.pi / 4, 1.18), xytext=(2.26, 1.46),
                 fontsize=6.2, color=CRIMSON, fontweight="bold",
                 arrowprops=dict(arrowstyle="->", lw=0.65, color=CRIMSON))
    axp.set_rmax(1.58)
    axp.set_rticks([0.5, 1.0, 1.5])
    axp.set_rlabel_position(22)
    axp.tick_params(labelsize=6.4, pad=1.5)
    axp.set_title(r"(b) Damping Compliance ($C=\beta K_s$)", fontweight="bold", color=NAVY, pad=12)
    axp.legend(loc="lower center", bbox_to_anchor=(0.5, -0.26), ncol=3, frameon=False, fontsize=5.7,
               handlelength=1.3, columnspacing=0.65)

    # (c) Un-Rescaled Elastic Lower Bounds vs. 52-Pair Limit-State Medians
    ax = fig.add_subplot(gs[0, 2])
    er_grid = np.linspace(0.0, 0.40, 200)
    b_over_rk = math.sqrt(6.0) / 2.0  # b = 10 m, r_k = r_g = 8.165 m (Omega_theta = 1)
    eta_c2_grid = (b_over_rk + er_grid) ** 2
    cliff_compliance = 1.0 / (1.0 + 2.0 * er_grid ** 2)
    # TRUE un-rescaled Theorem 4 unrestricted elastic lower bound relative to sym. theta=0 floor:
    # starts at 1/(1 + 1.5) = 0.400 at e = 0, falls to 0.255 at e/r_k = 0.30!
    bound_unrestricted = 1.0 / ((1.0 + 2.0 * er_grid ** 2) * (1.0 + eta_c2_grid))

    ax.plot(er_grid, cliff_compliance, color=NAVY, ls="--", lw=1.25,
            label=r"Compliance $(1+2(e/r_k)^2)^{-1}$")
    ax.plot(er_grid, bound_unrestricted, color=TEAL, ls="-.", lw=1.45,
            label=r"Unrestricted lb (Thm. 4, $C=\beta K_s$)")
    # Explicitly show the symmetry-improved e=0 point (theta == 0) & certificate-switch jump
    ax.scatter([0.0], [1.0], color=TEAL, marker="D", s=34, edgecolor="white", lw=0.7, zorder=8,
               label=r"Sym. $\theta\equiv 0$ lb at $e=0$ ($1.0$)")
    ax.plot([0.0, 0.0], [bound_unrestricted[0], 0.96], color=TEAL, ls=":", lw=1.0, alpha=0.8)

    el_data = data["exp2_torsional_eccentricity_sweep"]["elastic_stiff_damped"]
    nl_data = data["exp2_torsional_eccentricity_sweep"]["nonlinear_4col_mass_damped"]
    ers = [0.0, 0.15, 0.30]
    el_meds = [el_data[f"er_{e:.2f}"]["median_ratio_vs_sym"] for e in ers]
    nl_meds = [nl_data[f"er_{e:.2f}"]["median_ratio_vs_sym"] for e in ers]

    ax.plot(ers, el_meds, "-o", color=CRIMSON, lw=1.65, ms=4.8, markeredgecolor="white", markeredgewidth=0.6,
            label=r"52-pair elastic ($C=\beta K_s$, med.)")
    ax.plot(ers, nl_meds, "-s", color=AMBER, lw=1.65, ms=4.6, markeredgecolor="white", markeredgewidth=0.6,
            label=r"52-pair nonlin. ($C=c_M M$, med.)")

    ax.annotate(r"$-53.0\%$", xy=(0.30, el_meds[2]), xytext=(0.315, 0.445), fontsize=6.5, fontweight="bold", color=CRIMSON)
    ax.annotate(r"$-40.2\%$", xy=(0.30, nl_meds[2]), xytext=(0.315, 0.585), fontsize=6.5, fontweight="bold", color=AMBER)
    ax.annotate(r"$0.40\to 0.255$", xy=(0.30, bound_unrestricted[150]), xytext=(0.15, 0.195),
                fontsize=6.1, color=TEAL, fontweight="bold",
                arrowprops=dict(arrowstyle="->", lw=0.6, color=TEAL))

    ax.set_xlim(-0.025, 0.42)
    ax.set_ylim(0.15, 1.08)
    ax.grid(True)
    ax.set_xlabel(r"Per-axis eccentricity $e_x/r_k = e_y/r_k$ ($\Omega_\theta=1$)")
    ax.set_ylabel(r"Ratio to $e=0$ value ($I_A^{\mathrm{lb}}$ or med. $I_A$)")
    ax.set_title(r"(c) Elastic Bounds vs. 52-Pair Medians", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper center", bbox_to_anchor=(0.48, -0.22), ncol=2, frameon=True,
              facecolor="white", framealpha=0.95, edgecolor="#d5dbdb", fontsize=5.1,
              handlelength=1.35, columnspacing=0.55)

    save_svg(fig, "fig2_torsional_eccentricity_cliff.svg")


# ============================================================================
# FIGURE 3: 52-Pair Benchmark Validation & Component-Attenuated Surrogates
# ============================================================================

def make_fig3(data: dict) -> None:
    fig, axes = plt.subplots(1, 3, figsize=(9.8, 3.08), gridspec_kw={"width_ratios": [1.12, 1.08, 1.05]})
    plt.subplots_adjust(wspace=0.40)

    exp1 = data["exp1_biaxial_circular_yield"]
    recs = exp1["per_pair"]

    # (a) All 52 Recorded Pairs vs. Lean 4 Certified Lower Bound (Delta = 4)
    # Group factually by recorded catalog event Mw band (no mislabeled tectonic regimes)
    ax = axes[0]
    floor_d4 = exp1["IA_floor_d4"]
    xs_all = [r["ia_min_over_max"] for r in recs]
    ys_all = [r["ia_real_d4"] for r in recs]
    ax.scatter(xs_all, ys_all, c=NAVY, marker="o", s=24, alpha=0.84, edgecolors="white", lw=0.45,
               label="52 recorded pairs (12 events)", zorder=4)

    ax.axhline(floor_d4, color=TEAL, ls="--", lw=1.6, zorder=5)
    ax.axhspan(0.05, floor_d4, color=TEAL, alpha=0.11, zorder=1)
    ax.text(0.16, floor_d4 * 0.78, f"Lean 4 floor = {floor_d4:.3f} m/s (0/52 viol.)",
            fontsize=6.0, fontweight="bold", color=TEAL, va="top")
    ax.text(0.16, floor_d4 * 2.15, f"Min margin = {exp1['summary']['margin_d4']['min']:.2f}x",
            fontsize=6.1, color=NAVY, fontweight="bold")

    ax.set_yscale("log")
    ax.set_xlim(0.12, 1.02)
    ax.set_ylim(0.06, 230.0)
    ax.grid(True, which="major")
    ax.set_xlabel(r"Pair Arias ratio $I_{A,\min}/I_{A,\max}$")
    ax.set_ylabel(r"First-passage $I_{A,\mathrm{tot}}$ at $\Delta=4$ [m/s]")
    ax.set_title(r"(a) 52 Pairs vs. Lean 4 Lower Bound", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.92, edgecolor="#d5dbdb", fontsize=5.6)

    # (b) Fraction of Pairs with Surrogate Scale > Full Simultaneous Scale
    ax = axes[1]
    uc = exp1["unsafe_counts"]
    nl30 = data["exp2_torsional_eccentricity_sweep"]["nonlinear_4col_mass_damped"]["er_0.30"]
    cats = ["Yield\n" + r"($\Delta=1$)", "Ductile\n" + r"($\Delta=4$)",
            r"$P$--$\Delta$ peak" + "\n" + r"($\Delta=10$)", "3-DOF\nAsym.\n" + r"($e/r_g=.3$)"]
    x = np.arange(len(cats))
    w = 0.27
    att_rates = [
        100.0 * uc["asce_100_30_d1"] / 52.0,
        100.0 * uc["asce_100_30_d4"] / 52.0,
        100.0 * uc["asce_100_30_pd"] / 52.0,
        nl30["asce30_unsafe_pct"],
    ]
    uniax_rates = [
        100.0 * uc["uniaxial_d1"] / 52.0,
        100.0 * uc["uniaxial_d4"] / 52.0,
        100.0 * uc["uniaxial_pd"] / 52.0,
    ]
    ax.bar(x - w, [1.2] * 4, width=w * 0.92, color=TEAL, edgecolor="white", lw=0.6, label="Lean 4 bound viol. (0/52)")
    ax.bar(x, att_rates, width=w * 0.92, color=CRIMSON, edgecolor="white", lw=0.6, label=r"Attenuated $(1,\pm 0.3)$")
    ax.bar(x[:3] + w, uniax_rates, width=w * 0.92, color=AMBER, edgecolor="white", lw=0.6, label="Separate uniaxial (1D)")

    for i, v in enumerate(att_rates):
        y_off = 8.0 if i == 0 else (4.5 if i in (1, 2) else 2.5)
        ax.text(x[i] - 0.04, v + y_off, f"{v:.0f}%", ha="center", va="bottom",
                fontsize=5.9, fontweight="bold", color=CRIMSON)
    for i, v in enumerate(uniax_rates):
        ax.text(x[i] + w + 0.05, v + 1.5, f"{v:.0f}%", ha="center", va="bottom",
                fontsize=5.7, color=AMBER)
    for i in range(4):
        ax.text(x[i] - w, 2.5, "0%", ha="center", va="bottom", fontsize=5.7, fontweight="bold", color=TEAL)

    ax.set_xticks(x)
    ax.set_xticklabels(cats, fontsize=6.3)
    ax.set_ylim(0, 128)
    ax.grid(True, axis="y")
    ax.set_ylabel(r"Share with $s_{\mathrm{surr}} > s_{\mathrm{full}}$ [%]")
    ax.set_title(r"(b) Surrogate Overestimates (52 Pairs)", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper right", frameon=True, facecolor="white", framealpha=0.92, edgecolor="#d5dbdb", fontsize=5.3)

    # (c) Sorted Squared Scale Ratios (s_surr / s_full)^2 Across 52 Pairs
    ax = axes[2]
    rank = np.arange(1, 53)
    ov_d4 = np.sort([r["asce30_overest_d4"] for r in recs])
    ov_pd = np.sort([r["asce30_overest_pd"] for r in recs])
    ov_un = np.sort([r["uniax_overest_d4"] for r in recs])

    ax.axhline(1.0, color=SLATE, ls=":", lw=1.0, zorder=1)
    ax.axhspan(1.0, 3.45, color=CRIMSON, alpha=0.06, zorder=0)
    ax.plot(rank, ov_d4, color=CRIMSON, lw=1.65, label=r"Attenuated $(1,\pm 0.3)$, $\Delta=4$")
    ax.plot(rank, ov_pd, color=NAVY, ls="--", lw=1.45, label=r"Attenuated $(1,\pm 0.3)$, $P$--$\Delta$")
    ax.plot(rank, ov_un, color=AMBER, ls="-.", lw=1.35, label=r"Separate uniaxial, $\Delta=4$")

    ax.annotate(f"Max {ov_d4[-1]:.2f}x", xy=(52, ov_d4[-1]), xytext=(31, 2.38),
                fontsize=6.3, fontweight="bold", color=CRIMSON,
                arrowprops=dict(arrowstyle="->", lw=0.65, color=CRIMSON))
    ax.annotate(f"Max {ov_un[-1]:.2f}x", xy=(52, ov_un[-1]), xytext=(34, 2.94),
                fontsize=6.1, color=AMBER,
                arrowprops=dict(arrowstyle="->", lw=0.65, color=AMBER))
    ax.text(28, 0.72, r"Above $1.0$: $s_{\mathrm{surr}} > s_{\mathrm{full}}$", fontsize=5.8, color=CRIMSON, style="italic", ha="center")

    ax.set_xlim(1, 53)
    ax.set_ylim(0.55, 3.45)
    ax.grid(True)
    ax.set_xlabel("Sorted station-pair rank (1--52)")
    ax.set_ylabel(r"Squared scale ratio $(s_{\mathrm{surr}}/s_{\mathrm{full}})^2$")
    ax.set_title(r"(c) Surrogate Scale-Ratio Spread", fontweight="bold", color=NAVY, pad=6)
    ax.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.92, edgecolor="#d5dbdb", fontsize=5.2)

    save_svg(fig, "fig3_real_52_pairs_biaxial_validation.svg")


# ============================================================================
# FIGURE 4: Idealized 4-Story Models, Kinematic Spines & Single-Pair Sweep
# ============================================================================

def make_fig4(data: dict) -> None:
    fig = plt.figure(figsize=(9.8, 3.25))
    gs = fig.add_gridspec(1, 2, width_ratios=[1.62, 1.0], wspace=0.26)

    # (a) 6 Idealized 4-Story Models Across 52 Recorded Pairs
    ax = fig.add_subplot(gs[0, 0])
    arch = data["exp3_archetypes_and_cures"]
    order = [
        ("rc_4story_asym_soft", "Asym. 4-St. Soft-Base RC\n" + r"($e/r_g=0.30$, baseline)", CRIMSON),
        ("steel_4story_asym_mrf", "Asym. 4-St. Soft-Base Steel\n" + r"($e/r_g=0.25$, $\zeta=3\%$)", AMBER),
        ("rc_balanced_perimeter", "Balanced Square Soft-Base\n" + r"($e=0, k_{xy}=0, +25\%\,K$)", SLATE),
        ("rc_biaxial_pt_spine_undamped", "4-St. Uniform-Tilt PT Spine\n" + r"($\zeta=0$, polar $\mu>0$)", TEAL),
        ("rc_biaxial_hyst_spine", "4-St. Uniform-Tilt Hyst. Spine\n" + r"($\zeta=5\%$, §5)", NAVY),
        ("rc_biaxial_pt_spine_damped", "4-St. Uniform-Tilt PT Spine\n" + r"($\zeta=5\%$, Thm. 5)", "#0E6251"),
    ]
    y_pos = np.arange(len(order))

    for idx, (key, lbl, col) in enumerate(order):
        r = arch[key]
        fl = r["IA_floor_lean4"]
        st = r["IA_fail_stats"]
        ax.plot([st["p10"], st["p90"]], [idx, idx], color=col, lw=2.8, alpha=0.38, solid_capstyle="round", zorder=2)
        ax.plot([fl, st["min"]], [idx, idx], color=col, lw=0.9, ls=":", alpha=0.8, zorder=2)
        ax.scatter([fl], [idx], color=col, marker=">", s=42, edgecolor="white", lw=0.5, zorder=5)
        ax.scatter([st["median"]], [idx], color=col, marker="o", s=44, edgecolor="white", lw=0.7, zorder=6)
        if idx == 0:
            tag = f"{st['median']:.1f} m/s (1.0x base)"
        elif idx == 1:
            tag = f"{st['median']:.1f} m/s (1.2x med)"
        else:
            tag = f"{st['median']:.1f} m/s ({r['median_gain_vs_rc_asym']:.2f}x | {r['floor_gain_vs_rc_asym']:.1f}x lb)"
        ax.text(st["p90"] * 1.18, idx, tag, va="center", ha="left",
                fontsize=6.0, fontweight="bold" if idx in (0, 3, 5) else "normal", color=col)

    h_tri = plt.Line2D([], [], color=NAVY, marker=">", linestyle="None", ms=6.0, label="Model lower bound (0/52 viol.)")
    h_med = plt.Line2D([], [], color=NAVY, marker="o", linestyle="None", ms=5.8, label="52-pair sample median (p10--p90)")
    ax.legend(handles=[h_tri, h_med], loc="upper center", bbox_to_anchor=(0.5, -0.22), ncol=2,
              frameon=True, facecolor="white", framealpha=0.94, edgecolor="#d5dbdb", fontsize=5.7)

    ax.set_xscale("log")
    ax.set_xlim(0.006, 95000.0)
    ax.set_yticks(y_pos)
    ax.set_yticklabels([o[1] for o in order], fontsize=6.2)
    ax.grid(True, axis="x", which="major")
    ax.set_xlabel(r"First-passage total Arias intensity $I_{A,x} + I_{A,y}$ [m/s] (log scale)")
    ax.set_title(r"(a) Idealized 4-Story Models (52 Recorded Pairs)", fontweight="bold", color=NAVY, pad=6)

    # (b) Single-Record Azimuthal Sweep on 2016 Norcia 8P.T1213 (10 deg grid)
    axp = fig.add_subplot(gs[0, 1], projection="polar")
    az = data["exp4_azimuthal_sweep"]
    degs = list(az["angles_deg"]) + [360]
    rads = np.radians(degs)
    el_arr = np.array(az["asym_elastic_IA"] + [az["asym_elastic_IA"][0]])
    nl_arr = np.array(az["asym_nonlin_IA"] + [az["asym_nonlin_IA"][0]])
    pt_arr = np.array(az["pt_spine_IA"] + [az["pt_spine_IA"][0]])

    el_norm = el_arr / np.mean(el_arr[:-1])
    nl_norm = nl_arr / np.mean(nl_arr[:-1])
    pt_norm = pt_arr / np.mean(pt_arr[:-1])

    axp.plot(rads, pt_norm, color=TEAL, lw=2.0, label=r"Radial PT spine ($<10^{-6}$ spread)")
    axp.plot(rads, el_norm, color=NAVY, ls="--", lw=1.45, label=f"Asym. elastic ({az['asym_elastic_max_over_min']:.2f}x swing)")
    axp.plot(rads, nl_norm, color=CRIMSON, lw=1.6, label=f"Asym. nonlin. ({az['asym_nonlin_max_over_min']:.2f}x swing)")
    axp.fill(rads, nl_norm, color=CRIMSON, alpha=0.10)

    axp.set_rmax(1.68)
    axp.set_rticks([0.5, 1.0, 1.5])
    axp.set_rlabel_position(34)
    axp.tick_params(labelsize=6.4, pad=1.5)
    axp.set_title(r"(b) Single-Pair Sweep (Norcia 8P.T1213)", fontweight="bold", color=NAVY, pad=12)
    axp.legend(loc="lower center", bbox_to_anchor=(0.5, -0.28), ncol=1, frameon=True,
               facecolor="white", framealpha=0.92, edgecolor="#d5dbdb", fontsize=5.5)

    save_svg(fig, "fig4_perimeter_spine_cure_and_benchmarks.svg")


def main() -> None:
    data = json.loads(DATA_PATH.read_text())
    make_fig1(data)
    make_fig2(data)
    make_fig3(data)
    make_fig4(data)
    print("All 4 polished Computer-Modern SVG figures generated successfully.")


if __name__ == "__main__":
    main()
