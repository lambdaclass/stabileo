#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern SVG vector figures for Paper 12:
  Globally Certified Minimum-Weight Truss Optimization with Euler Buckling & Singular Optima.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_kirsch_singular_whisker.svg
  ../figures/fig2_michell_vs_euler_buckling.svg
  ../figures/fig3_buckling_scaling_and_duality.svg
  ../figures/fig4_truss_benchmark_audit.svg
"""

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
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
    "xtick.major.size": 3.2,
    "ytick.major.size": 3.2,
    "xtick.labelsize": 7.6,
    "ytick.labelsize": 7.6,
    "axes.labelsize": 8.4,
    "axes.titlesize": 8.4,
    "legend.fontsize": 6.6,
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
LIGHT_BG = "#F4F7FA"

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = Path(__file__).resolve().parent / "verified_results.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def save_svg(fig, name: str):
    out = FIG_DIR / name
    fig.savefig(out, format="svg", bbox_inches="tight", pad_inches=0.05)
    plt.close(fig)
    print(f"Wrote {out}")


def fig1_kirsch_singular_whisker():
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(7.35, 3.15), gridspec_kw={"width_ratios": [0.96, 1.38]}
    )
    fig.subplots_adjust(wspace=0.28)

    # --- Panel (a): Canonical Kirsch (1990) 3-bar geometry ---
    ax1.set_aspect("equal")
    # Rigid ceiling wall
    ax1.plot([-1.32, 1.32], [1.0, 1.0], color="#2c3e50", lw=1.6, zorder=3)
    for hx in np.linspace(-1.28, 1.24, 18):
        ax1.plot([hx, hx + 0.08], [1.0, 1.12], color="#7f8c8d", lw=0.65)
    # Bars 1 & 2 (active)
    ax1.plot([-1.0, 0.0], [1.0, 0.0], color=NAVY, lw=2.6, zorder=4)
    ax1.plot([1.0, 0.0], [1.0, 0.0], color=NAVY, lw=2.6, zorder=4)
    # Bar 3 (singular, vanishes at global optimum)
    ax1.plot([0.0, 0.0], [1.0, 0.0], color=CRIMSON, lw=2.0, ls="--", zorder=4)
    # Pins
    for px, py in [(-1, 1), (0, 1), (1, 1)]:
        ax1.scatter([px], [py], s=28, facecolor="white", edgecolor=NAVY, lw=1.2, zorder=6)
    ax1.scatter([0], [0], s=36, facecolor=NAVY, edgecolor="white", lw=0.9, zorder=7)
    # External load F = (1, -1)
    ax1.annotate(
        "", xy=(0.56, -0.56), xytext=(0.0, 0.0),
        arrowprops=dict(arrowstyle="-|>,head_width=0.28,head_length=0.42", color=AMBER, lw=2.0),
        zorder=8,
    )
    ax1.text(0.58, -0.58, r"$\mathbf{F}=(1,-1)$", fontsize=7.6, color=AMBER, fontweight="bold", va="top")
    # Bar 1 & Bar 2 labels cleanly outside the triangle
    ax1.text(-0.62, 0.34, r"Bar 1 ($A_1=x$)" + "\n" + r"$L_1=\sqrt{2},\,|\sigma_1|\leq 1$",
             fontsize=6.7, color=NAVY, ha="right", va="center")
    ax1.text(0.62, 0.34, r"Bar 2 ($A_2=x$)" + "\n" + r"$L_2=\sqrt{2},\,|\sigma_2|\leq 1$",
             fontsize=6.7, color=NAVY, ha="left", va="center")
    # Bar 3 callout neatly placed in open lower-left quadrant with arrow to dashed crimson bar
    ax1.annotate(
        r"Bar 3 ($A_3\geq 0$, $L_3=1$)" + "\n" + r"$A_3>0 \Rightarrow |\sigma_3|\leq\frac{1}{4}$" + "\n" + r"$A_3=0 \Rightarrow$ vanished!",
        xy=(-0.03, 0.56), xytext=(-1.42, -0.55),
        fontsize=6.5, color=CRIMSON, ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=-0.18"),
        bbox=dict(boxstyle="round,pad=0.22", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.6),
        zorder=9,
    )
    ax1.text(-1.0, 1.18, r"$(-1,1)$", fontsize=6.8, ha="center", color=SLATE)
    ax1.text(0.0, 1.18, r"$(0,1)$", fontsize=6.8, ha="center", color=SLATE)
    ax1.text(1.0, 1.18, r"$(1,1)$", fontsize=6.8, ha="center", color=SLATE)
    ax1.text(0.06, -0.14, r"$(0,0)$", fontsize=6.6, ha="left", color=SLATE)
    ax1.set_xlim(-1.55, 1.55)
    ax1.set_ylim(-0.92, 1.34)
    ax1.axis("off")
    ax1.set_title(r"(a) Kirsch (1990) 3-bar singular truss", pad=5, fontweight="bold", color=NAVY)

    # --- Panel (b): Design space (x, A3) with 1D whisker and topological gap ---
    xs = np.linspace(0.45, 6.4, 500)
    a3_sig3 = 4.0 - xs / math.sqrt(2.0)
    a3_sig1 = np.full_like(xs, np.nan)
    mask1 = xs > 1.0 / math.sqrt(2.0) + 0.015
    xm = xs[mask1]
    a3_sig1[mask1] = xm / (2.0 * xm - math.sqrt(2.0)) - xm / math.sqrt(2.0)

    a3_lower = np.maximum(np.maximum(0.0, a3_sig3), np.nan_to_num(a3_sig1, nan=1e9))
    feas_mask = mask1 & (a3_lower <= 6.8)

    ax2.fill_between(
        xs[feas_mask], a3_lower[feas_mask], 6.8,
        color=TEAL, alpha=0.13, zorder=1, label=r"Interior feasible ($A_3 > 0$)"
    )
    ax2.plot(xs, np.maximum(0.0, a3_sig3), color=TEAL, lw=1.3, ls="-", zorder=2,
             label=r"$\sigma_3 = \frac{1}{4}$ wall ($\frac{x}{\sqrt{2}} + A_3 = 4$)")
    m_plot = mask1 & (a3_sig1 >= -0.05) & (a3_sig1 <= 6.8)
    ax2.plot(xs[m_plot], a3_sig1[m_plot], color=NAVY, lw=1.15, ls="-.", zorder=2,
             label=r"$\sigma_1 = 1$ boundary")

    # Weight contours W = 2*sqrt(2)*x + A3 = const
    for w_val, ls_c, col_c, lw_c in [(4.0, ":", CRIMSON, 1.05), (40.0 / 7.0, "--", NAVY, 1.0), (10.0, ":", SLATE, 0.7)]:
        yc = w_val - 2.0 * math.sqrt(2.0) * xs
        m_c = (yc >= -0.15) & (yc <= 6.8)
        ax2.plot(xs[m_c], yc[m_c], color=col_c, ls=ls_c, lw=lw_c, alpha=0.85, zorder=2)

    # 1D Singular Whisker on A3 = 0 for x >= sqrt(2)
    x_glob = math.sqrt(2.0)
    x_touch = 4.0 * math.sqrt(2.0)
    ax2.plot([x_glob, x_touch], [0.0, 0.0], color=CRIMSON, lw=3.0, solid_capstyle="butt", zorder=5,
             label=r"1D singular whisker ($A_3=0$)")
    ax2.plot([x_touch, 6.4], [0.0, 0.0], color=TEAL, lw=2.2, zorder=4)

    # Exact Euclidean disconnection arc of radius sqrt(6)
    ang = np.linspace(0.0, math.pi / 2.0, 120)
    r_disc = math.sqrt(6.0)
    ax2.plot(x_glob + r_disc * np.cos(ang), r_disc * np.sin(ang), color=AMBER, lw=1.1, ls=":", zorder=3)
    ax2.annotate(
        "", xy=(2.0 * math.sqrt(2.0), 2.0), xytext=(x_glob, 0.0),
        arrowprops=dict(arrowstyle="<->", color=AMBER, lw=1.25), zorder=6,
    )
    ax2.text(2.26, 0.54, r"$\mathrm{dist} \geq \sqrt{6}$", fontsize=7.0, color=AMBER, fontweight="bold", rotation=42)

    # Global optimum (sqrt(2), 0) — callout neatly placed in open lower-middle right (x=3.95, y=1.35)
    ax2.scatter([x_glob], [0.0], marker="*", s=120, color=CRIMSON, edgecolor="white", lw=0.6, zorder=8)
    ax2.annotate(
        r"Global opt. $(\sqrt{2},0)$" + "\n" + r"$W^* = 4$ (certified)",
        xy=(x_glob + 0.03, 0.06), xytext=(1.10, 5.10),
        fontsize=6.6, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=0.16"),
        bbox=dict(boxstyle="round,pad=0.20", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.6),
        zorder=9,
    )

    # Trapped interior NLP optimum (4*sqrt(2)/7, 24/7) — callout cleanly below legend!
    x_int = 4.0 * math.sqrt(2.0) / 7.0
    a3_int = 24.0 / 7.0
    ax2.scatter([x_int], [a3_int], marker="D", s=42, color=NAVY, edgecolor="white", lw=0.6, zorder=8)
    ax2.annotate(
        r"Trapped NLP opt." + "\n" + r"$W_{\mathrm{int}}=\frac{40}{7}\approx 5.71$" + "\n" + r"($+42.9\%$ gap!)",
        xy=(x_int + 0.05, a3_int), xytext=(3.88, 2.35),
        fontsize=6.5, color=NAVY, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.95, connectionstyle="arc3,rad=-0.16"),
        bbox=dict(boxstyle="round,pad=0.20", facecolor=LIGHT_BG, edgecolor=NAVY, lw=0.6),
        zorder=9,
    )

    # Contour annotations
    ax2.text(0.54, 2.45, r"$W=4$", fontsize=6.5, color=CRIMSON, rotation=-66)
    ax2.text(1.70, 1.50, r"$W=\frac{40}{7}$", fontsize=6.5, color=NAVY, rotation=-66)

    ax2.set_xlim(0.45, 6.2)
    ax2.set_ylim(-0.40, 6.75)
    ax2.set_xlabel(r"Outer bar area $x = A_1 = A_2$")
    ax2.set_ylabel(r"Middle bar area $A_3$")
    ax2.grid(True, alpha=0.45)
    ax2.legend(loc="upper right", framealpha=0.95, edgecolor="#cbd5e1", fontsize=6.0)
    ax2.set_title(r"(b) Disconnected 1D whisker & topology-split repair", pad=5, fontweight="bold", color=NAVY)

    save_svg(fig, "fig1_kirsch_singular_whisker.svg")


def draw_truss_panel(ax, bench: dict, mode_key: str, title: str, subtitle: str, extra_bottom: float = 0.44):
    nodes = bench["node_coords"]
    bars = bench["bar_incidences"]
    areas = bench[f"{mode_key}_areas"]
    forces = bench[f"{mode_key}_forces"]
    max_a = max(max(areas), 1e-6)

    for (i, j), a in zip(bars, areas):
        if a <= 1e-4:
            x1, y1 = nodes[i][0], nodes[i][1]
            x2, y2 = nodes[j][0], nodes[j][1]
            ax.plot([x1, x2], [y1, y2], color="#cbd5e1", lw=0.55, ls=":", zorder=1)

    for (i, j), a, fval in zip(bars, areas, forces):
        if a > 1e-4:
            x1, y1 = nodes[i][0], nodes[i][1]
            x2, y2 = nodes[j][0], nodes[j][1]
            col = NAVY if fval >= -1e-6 else CRIMSON
            lw = 0.85 + 3.4 * math.sqrt(a / max_a)
            ax.plot([x1, x2], [y1, y2], color=col, lw=lw, solid_capstyle="round", zorder=3)

    xs = [nd[0] for nd in nodes]
    ys = [nd[1] for nd in nodes]
    span_x = max(xs) - min(xs)
    span_y = max(ys) - min(ys)
    for x, y, fx_fix, fy_fix, fx, fy in nodes:
        if fx_fix and fy_fix:
            ax.scatter([x], [y], marker="s", s=30, facecolor="white", edgecolor="#2c3e50", lw=1.1, zorder=5)
        else:
            ax.scatter([x], [y], marker="o", s=18, facecolor="white", edgecolor="#2c3e50", lw=0.9, zorder=5)
        if abs(fy) > 1e-6 or abs(fx) > 1e-6:
            dy_a = -0.24 * span_y if fy < 0 else 0.24 * span_y
            ax.annotate(
                "", xy=(x, y + dy_a), xytext=(x, y),
                arrowprops=dict(arrowstyle="-|>,head_width=0.22,head_length=0.34", color=AMBER, lw=1.6),
                zorder=6,
            )

    x0 = min(xs)
    ax.plot([x0, x0], [min(ys) - 0.14 * span_y, max(ys) + 0.14 * span_y], color="#2c3e50", lw=1.4, zorder=4)
    for hy in np.linspace(min(ys) - 0.12 * span_y, max(ys) + 0.10 * span_y, 9):
        ax.plot([x0 - 0.055 * span_x, x0], [hy - 0.03 * span_y, hy], color="#7f8c8d", lw=0.6)

    ax.set_xlim(min(xs) - 0.11 * span_x, max(xs) + 0.11 * span_x)
    ax.set_ylim(min(ys) - extra_bottom * span_y, max(ys) + 0.18 * span_y)
    ax.set_aspect("equal")
    ax.axis("off")
    ax.set_title(title, pad=3, fontsize=8.0, fontweight="bold", color=NAVY)
    ax.text(
        0.5, 0.01, subtitle, transform=ax.transAxes, ha="center", va="bottom",
        fontsize=6.7, color="#2c3e50",
        bbox=dict(boxstyle="round,pad=0.18", facecolor=LIGHT_BG, edgecolor="#cbd5e1", lw=0.55),
    )


def fig2_michell_vs_euler_buckling(data: dict):
    bmap = {b["name"]: b for b in data["benchmarks"]}
    b10 = bmap["truss_10bar_slender_buckling"]
    b25 = bmap["michell_25bar_cantilever"]

    fig, axes = plt.subplots(2, 2, figsize=(7.35, 4.45), gridspec_kw={"height_ratios": [1.05, 1.32]})
    fig.subplots_adjust(wspace=0.18, hspace=0.22)

    draw_truss_panel(
        axes[0, 0], b10, "michell",
        r"(a) 10-bar slender: Classical Michell LP",
        rf"$W_{{\mathrm{{LP}}}}={b10['michell_lp_lb']:.2f}$  |  Naive rescale: ${b10['michell_rescaled_ub']:.2f}$ ($+{b10['naive_overshoot_pct']:.1f}\%$)",
        extra_bottom=0.52,
    )
    draw_truss_panel(
        axes[0, 1], b10, "buckling",
        r"(b) 10-bar slender: Certified Euler-buckling opt.",
        rf"$W^*={b10['global_ub']:.2f}$  |  Lean LB ${b10['cert_lb']:.2f}$ ({b10['leaves']} lvs, gap ${b10['cert_gap_pct']:.2f}\%$)",
        extra_bottom=0.52,
    )
    draw_truss_panel(
        axes[1, 0], b25, "michell",
        r"(c) 25-bar Michell: Classical LP",
        rf"$W_{{\mathrm{{LP}}}}={b25['michell_lp_lb']:.2f}$ (2 bars)  |  Naive rescale: ${b25['michell_rescaled_ub']:.2f}$ ($+{b25['naive_overshoot_pct']:.1f}\%$)",
        extra_bottom=0.34,
    )
    draw_truss_panel(
        axes[1, 1], b25, "buckling",
        r"(d) 25-bar Michell: Certified Euler-buckling opt.",
        rf"$W^*={b25['global_ub']:.2f}$ (4 braced bars)  |  Lean LB ${b25['cert_lb']:.2f}$ ({b25['leaves']} lvs, gap ${b25['cert_gap_pct']:.2f}\%$)",
        extra_bottom=0.34,
    )

    handles = [
        mpl.lines.Line2D([0], [0], color=NAVY, lw=2.6, label=r"Tension member ($N_e > 0$)"),
        mpl.lines.Line2D([0], [0], color=CRIMSON, lw=2.6, label=r"Compression / buckling member ($N_e < 0$)"),
        mpl.lines.Line2D([0], [0], color="#cbd5e1", lw=1.0, ls=":", label=r"Eliminated candidate ($A_e = 0$)"),
        mpl.lines.Line2D([0], [0], color=AMBER, lw=1.8, marker="v", markersize=4.5, label=r"External nodal load"),
    ]
    fig.legend(
        handles=handles, loc="upper center", ncol=4, frameon=True,
        facecolor="white", edgecolor="#cbd5e1", fontsize=6.6, bbox_to_anchor=(0.5, 1.00)
    )
    save_svg(fig, "fig2_michell_vs_euler_buckling.svg")


def fig3_buckling_scaling_and_duality(data: dict):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.35, 3.0))
    fig.subplots_adjust(wspace=0.28)

    # --- Panel (a): Exact yield-to-buckling transition curve A*(P) ---
    sw = data["strut_scaling_sweep"]
    pts = sw["points"]
    P_arr = np.array([p["P"] for p in pts])
    A_y = np.array([p["A_yield"] for p in pts])
    A_b = np.array([p["A_buck"] for p in pts])
    A_s = np.array([p["A_star"] for p in pts])
    P_tr = sw["P_trans"]
    A_tr = P_tr / sw["sigC"]

    ax1.loglog(P_arr, A_y, color=NAVY, lw=1.35, ls="--", label=r"Michell yield $A = P/\sigma_C \propto P^1$")
    ax1.loglog(P_arr, A_b, color=CRIMSON, lw=1.35, ls="-.", label=r"Euler buckling $A = \sqrt{P/c_e} \propto P^{1/2}$")
    ax1.loglog(P_arr, A_s, color="#1a252f", lw=2.1, label=r"Exact envelope $A^*(P)$ (Theorem 1)")
    ax1.fill_between(P_arr, A_y, A_s, where=(P_arr <= P_tr * 1.01), color=CRIMSON, alpha=0.13,
                     label=r"Buckling penalty ($V \propto P^{1/2} L^2$)")
    ax1.scatter([P_tr], [A_tr], s=42, color=AMBER, edgecolor=NAVY, lw=0.9, zorder=6)
    ax1.axvline(P_tr, color=AMBER, lw=0.9, ls=":")
    ax1.annotate(
        r"Transition $P_{\mathrm{tr}} = \frac{\sigma_C^2}{c_e} = 16$",
        xy=(P_tr, A_tr), xytext=(2.8, 4.4),
        fontsize=6.7, color=AMBER, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="#FEF9E7", edgecolor=AMBER, lw=0.55),
    )
    # Place parallel-split callout cleanly in open upper-left white space!
    ax1.text(
        0.58, 1.85,
        r"Parallel split penalty:" + "\n" + r"$2\sqrt{\frac{P/2}{c_e}} = \sqrt{2}\,A^*$",
        fontsize=6.5, color=CRIMSON,
        bbox=dict(boxstyle="round,pad=0.20", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.55),
    )
    ax1.set_xlabel(r"Compressive axial force $P = -N$")
    ax1.set_ylabel(r"Minimum bar area $A^*(P)$")
    ax1.set_xlim(0.5, 64.0)
    ax1.set_ylim(0.04, 10.5)
    ax1.grid(True, which="both", alpha=0.38)
    ax1.legend(loc="lower right", framealpha=0.95, edgecolor="#cbd5e1", fontsize=6.0)
    ax1.set_title(r"(a) Exact yield-to-buckling transition ($L=4$)", pad=5, fontweight="bold", color=NAVY)

    # --- Panel (b): Dual certificate tightness across slenderness (5-bar cantilever) ---
    sd = sorted(data["slenderness_duality_sweep"], key=lambda r: r["slenderness_index"])
    sl = np.array([r["slenderness_index"] for r in sd])
    w_mic = np.array([r["michell_lb"] for r in sd])
    w_sos = np.array([r["sos_lb"] for r in sd])
    w_rwc = np.array([r["root_wc_lb"] for r in sd])
    w_opt = np.array([r["global_ub"] for r in sd])

    ax2.plot(sl, w_opt, color=NAVY, lw=2.0, marker="o", ms=3.8, label=r"Certified global opt. $W^*$ (Branch-Tree)")
    ax2.plot(sl, w_rwc, color=TEAL, lw=1.55, marker="s", ms=3.5, ls="-", label=r"Root weight-cut secant LB (1 leaf)")
    ax2.plot(sl, w_sos, color=AMBER, lw=1.55, marker="^", ms=4.0, ls="-.", label=r"Global SOS conic dual LB (0 splits)")
    ax2.plot(sl, w_mic, color=SLATE, lw=1.35, ls="--", label=r"Classical Michell LP LB (no buckling)")
    ax2.fill_between(sl, w_mic, w_opt, color=CRIMSON, alpha=0.07)
    ax2.fill_between(sl, w_rwc, w_opt, color=TEAL, alpha=0.10)

    # Place SOS callout cleanly in open lower-right area below SOS curve!
    ax2.annotate(
        r"SOS beats Michell" + "\n" + r"by $+48.3\%$ (0 splits)",
        xy=(sl[-1], w_sos[-1]), xytext=(2.85, 14.35),
        fontsize=6.4, color=AMBER, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.95, connectionstyle="arc3,rad=0.18"),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="#FEF9E7", edgecolor=AMBER, lw=0.55),
    )
    ax2.set_xlabel(r"Slenderness index $\Lambda = \sqrt{200 / K_{\mathrm{buck}}}$")
    ax2.set_ylabel(r"Weight bound $W$")
    ax2.set_xlim(0.85, 4.65)
    ax2.set_ylim(12.2, 28.8)
    ax2.grid(True, alpha=0.45)
    ax2.legend(loc="upper left", framealpha=0.95, edgecolor="#cbd5e1", fontsize=6.0)
    ax2.set_title(r"(b) 3-level duality tightness vs. slenderness (5-bar)", pad=5, fontweight="bold", color=NAVY)

    save_svg(fig, "fig3_buckling_scaling_and_duality.svg")


def fig4_truss_benchmark_audit(data: dict):
    benches = data["benchmarks"]
    short_names = {
        "kirsch_3bar_singular_345": "Kirsch 3-bar (sing.)",
        "strut_buckling_1bar": "1-bar Euler strut",
        "truss_3bar_cantilever": "3-bar cantilever",
        "truss_5bar_cantilever": "5-bar cantilever",
        "truss_10bar_cantilever_buckling": "10-bar cant. (mod.)",
        "truss_10bar_slender_buckling": "10-bar cant. (slend.)",
        "michell_15bar_cantilever": "15-bar Michell",
        "michell_25bar_cantilever": "25-bar Michell",
        "michell_36bar_cantilever": "36-bar Michell",
        "bridge_warren_11bar": "11-bar Warren bridge",
        "bridge_pratt_17bar_cables": "17-bar Pratt (slender web)",
    }

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(7.4, 3.85), gridspec_kw={"width_ratios": [1.42, 0.98]}
    )
    fig.subplots_adjust(wspace=0.14, top=0.84)

    y = np.arange(len(benches))
    labels = [short_names[b["name"]] for b in benches]

    mic_ratio = [b["michell_lp_lb"] / b["global_ub"] for b in benches]
    cert_ratio = [b["cert_lb"] / b["global_ub"] for b in benches]
    naive_ratio = [b["michell_rescaled_ub"] / b["global_ub"] for b in benches]
    nlp_ratio = [b["nlp_interior_ub"] / b["global_ub"] for b in benches]

    # --- Panel (a): Normalized bounds vs Certified Global Optimum = 1.0 ---
    ax1.axvline(1.0, color=NAVY, lw=1.2, ls="-", zorder=2)
    h_bar = 0.34
    h_mic = ax1.barh(y - h_bar / 2, mic_ratio, height=h_bar, color="#95a5a6", alpha=0.72, edgecolor=SLATE, lw=0.4,
                     label=r"Michell LP LB (no buckling)")
    h_cert = ax1.barh(y + h_bar / 2, cert_ratio, height=h_bar, color=TEAL, alpha=0.88, edgecolor="#0b5345", lw=0.4,
                      label=r"Lean 4 certchecktruss LB")

    for i, (nr, nlpr) in enumerate(zip(naive_ratio, nlp_ratio)):
        if nr > 1.005:
            ax1.scatter([nr], [y[i]], marker="^", s=38, color=AMBER, edgecolor="#7e5109", lw=0.6, zorder=6)
        if nlpr > 1.005:
            cap_x = min(nlpr, 1.72)
            ax1.scatter([cap_x], [y[i]], marker="X", s=44, color=CRIMSON, edgecolor="white", lw=0.4, zorder=7)
            if nlpr > 1.72:
                ax1.text(1.74, y[i], rf"$+{100*(nlpr-1):.0f}\%$", fontsize=6.2, color=CRIMSON,
                         fontweight="bold", va="center", ha="left")
            elif nlpr > 1.05:
                ax1.text(nlpr + 0.025, y[i], rf"$+{100*(nlpr-1):.0f}\%$", fontsize=6.0, color=CRIMSON,
                         va="center", ha="left")

    ax1.set_yticks(y)
    ax1.set_yticklabels(labels, fontsize=7.2)
    ax1.invert_yaxis()
    ax1.set_xlim(0.70, 1.94)
    ax1.set_xlabel(r"Weight relative to certified global optimum ($W / W^*$)")
    ax1.grid(True, axis="x", alpha=0.45)
    ax1.set_title(r"(a) Normalized bounds vs. certified $W^*$ (11/11 verified)", pad=5, fontweight="bold", color=NAVY)

    # --- Panel (b): Certified global optimality gap (%) and Lean tree leaves ---
    gaps = [b["cert_gap_pct"] for b in benches]
    leaves = [b["leaves"] for b in benches]
    ax2.barh(y, gaps, height=0.55, color=NAVY, alpha=0.82, edgecolor="#10253a", lw=0.4)
    for i, (g, lvs, ms) in enumerate(zip(gaps, leaves, [b["lean_verify_ms"] for b in benches])):
        unit = "lf" if lvs == 1 else "lvs"
        ax2.text(
            g + 0.018, y[i],
            rf"${g:.2f}\%$ ({lvs} {unit}, {ms:.0f} ms)",
            va="center", ha="left", fontsize=6.2, color="#1a252f",
        )
    ax2.axvline(0.5, color=TEAL, lw=0.85, ls=":", zorder=1)
    ax2.set_yticks(y)
    ax2.set_yticklabels([])
    ax2.invert_yaxis()
    ax2.set_xlim(0.0, 0.98)
    ax2.set_xlabel(r"Certified global optimality gap $(\%)$")
    ax2.grid(True, axis="x", alpha=0.45)
    ax2.set_title(r"(b) Exact-$\mathbb{Q}$ gap, leaves & Lean time", pad=5, fontweight="bold", color=NAVY)

    # Clean shared top legend above both panels (zero overlap!)
    handles = [
        mpl.patches.Patch(facecolor="#95a5a6", edgecolor=SLATE, label=r"Michell LP LB (no buckling)"),
        mpl.patches.Patch(facecolor=TEAL, edgecolor="#0b5345", label=r"Lean 4 certchecktruss LB"),
        mpl.lines.Line2D([0], [0], color="none", marker="^", ms=6, mfc=AMBER, mec="#7e5109", label=r"Naive Michell-rescaled UB"),
        mpl.lines.Line2D([0], [0], color="none", marker="X", ms=6.5, mfc=CRIMSON, mec="white", label=r"Trapped NLP / interior UB"),
    ]
    fig.legend(
        handles=handles, loc="upper center", ncol=4, frameon=True,
        facecolor="white", edgecolor="#cbd5e1", fontsize=6.4, bbox_to_anchor=(0.50, 0.98)
    )

    save_svg(fig, "fig4_truss_benchmark_audit.svg")


def main():
    with open(DATA_PATH) as fh:
        data = json.load(fh)
    fig1_kirsch_singular_whisker()
    fig2_michell_vs_euler_buckling(data)
    fig3_buckling_scaling_and_duality(data)
    fig4_truss_benchmark_audit(data)
    print("All 4 SVG figures generated successfully.")


if __name__ == "__main__":
    main()
