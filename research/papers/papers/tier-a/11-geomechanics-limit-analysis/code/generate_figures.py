#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern vector SVG figures for Paper 8:
  End-to-End Certified Lower Bounds for Non-Associative Cohesive-Frictional Geomechanics.

Reads 100% verified numerical data from `verified_results.json` and raw exact-Q geometries
from `../certificates/*.json`.

Outputs (vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_mohr_coulomb_and_davis_gap.svg
  ../figures/fig2_bearing_capacity_Ngamma.svg
  ../figures/fig3_slope_and_retaining_wall_mechanisms.svg
  ../figures/fig4_benchmark_audit_geomech.svg
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon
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
FILL_A = "#EBF0F5"
FILL_B = "#E8F4F2"
FILL_C = "#FEF5E7"

CODE_DIR = Path(__file__).resolve().parent
ROOT = CODE_DIR.parent
CERT_DIR = ROOT / "certificates"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def rat(obj) -> float:
    return int(obj["n"]) / int(obj["d"])


def load_results() -> dict:
    with open(CODE_DIR / "verified_results.json") as fh:
        return json.load(fh)


def draw_ground_hatching(ax, x0, y0, x1, y1, n_ticks=14, depth=0.18, side=-1):
    """Draw clean geotechnical bedrock/ground line with angled hatch ticks."""
    ax.plot([x0, x1], [y0, y1], color="#2c3e50", lw=1.25, zorder=3)
    dx, dy = x1 - x0, y1 - y0
    L = math.hypot(dx, dy)
    if L < 1e-9:
        return
    ux, uy = dx / L, dy / L
    nx, ny = side * (-uy), side * ux
    for t in np.linspace(0.04, 0.96, n_ticks):
        px, py = x0 + t * dx, y0 + t * dy
        ex = px + depth * (0.75 * nx - 0.55 * ux)
        ey = py + depth * (0.75 * ny - 0.55 * uy)
        ax.plot([px, ex], [py, ey], color="#7f8c8d", lw=0.55, zorder=2)


# ---------------------------------------------------------------------------
# FIGURE 1: Canonical Dipping-Toe Wedge Geometry & Two-Sided Davis Breakdown
# ---------------------------------------------------------------------------
def make_fig1(data: dict):
    fig, (ax0, ax1) = plt.subplots(
        1, 2, figsize=(7.15, 3.00), gridspec_kw={"width_ratios": [0.96, 1.30], "wspace": 0.28}
    )

    # --- Panel (a): Canonical 2-Block Dipping-Toe Assembly ---
    ax0.set_xlim(-0.92, 3.90)
    ax0.set_ylim(-1.42, 3.38)
    ax0.set_aspect("equal")
    ax0.axis("off")
    ax0.set_title("(a) Canonical dipping-toe assembly", pad=7, fontweight="bold", color=NAVY)

    draw_ground_hatching(ax0, -0.35, 0.0, 1.0, 0.0, n_ticks=8, depth=0.20, side=-1)
    draw_ground_hatching(ax0, 1.0, 0.0, 3.65, -1.104, n_ticks=15, depth=0.20, side=-1)

    p0 = [(0.0, 0.0), (1.0, 0.0), (1.0, 3.0), (0.0, 3.0)]
    p1 = [(1.0, 0.0), (3.4, -1.0), (3.4, 0.5), (1.0, 1.5)]
    ax0.add_patch(Polygon(p0, closed=True, facecolor=FILL_A, edgecolor=NAVY, lw=1.2, zorder=4))
    ax0.add_patch(Polygon(p1, closed=True, facecolor=FILL_B, edgecolor=TEAL, lw=1.2, zorder=4))

    ax0.plot([0.0, 1.0], [0.0, 0.0], color=NAVY, lw=2.3, solid_capstyle="butt", zorder=5)
    ax0.plot([1.0, 3.4], [0.0, -1.0], color=TEAL, lw=2.6, solid_capstyle="butt", zorder=5)
    ax0.plot([1.0, 1.0], [0.0, 1.5], color=CRIMSON, lw=2.8, solid_capstyle="butt", zorder=6)

    # Centroid dot only on Block 0 (cleanly away from text); clear text on both blocks
    ax0.scatter([0.5], [1.5], s=14, color=NAVY, zorder=7)
    ax0.text(0.5, 2.38, "Block 0\n" + r"$W_0\!=\!3$", fontsize=6.5, ha="center", va="center", color=NAVY, fontweight="bold", zorder=7)
    ax0.text(2.42, 0.42, "Block 1\n" + r"$W_1\!=\!5$", fontsize=6.5, ha="center", va="center", color=TEAL, fontweight="bold", zorder=7)

    # Live horizontal thrust lambda
    ax0.annotate("", xy=(0.0, 1.5), xytext=(-0.82, 1.5),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.6), zorder=7)
    ax0.text(-0.42, 1.74, r"Live $\lambda$", fontsize=7.4, color=CRIMSON, ha="center", fontweight="bold")

    # Dipping velocity arrow (cleanly below Block 1 label)
    ax0.annotate("", xy=(2.85, -0.45), xytext=(2.15, -0.16),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.3), zorder=7)

    # Joint labels
    ax0.text(0.45, -0.34, "J0", fontsize=6.3, color=NAVY, ha="center", fontweight="bold")
    ax0.annotate(
        "J2: shear reverses\nat " + r"$\psi = \alpha = 22.6^\circ$",
        xy=(1.04, 1.15), xytext=(2.52, 2.42),
        fontsize=6.2, color=CRIMSON, fontweight="bold", ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85),
        bbox=dict(boxstyle="round,pad=0.24", facecolor="white", edgecolor="#E6B0AA", lw=0.6),
    )
    ax0.text(1.75, -0.98, r"J1 ($\tan\alpha = 5/12$)", fontsize=6.3, color=TEAL, ha="center", fontweight="bold")

    # Small dip angle arc at (1, 0)
    ax0.plot([1.0, 2.02], [0.0, 0.0], color=SLATE, ls=":", lw=0.75, zorder=5)
    th_arc = np.linspace(-math.atan(5 / 12), 0.0, 20)
    ax0.plot(1.0 + 0.62 * np.cos(th_arc), 0.62 * np.sin(th_arc), color=SLATE, lw=0.8, zorder=5)
    ax0.text(1.78, -0.16, r"$\alpha$", fontsize=6.7, color=SLATE, ha="center")

    # --- Panel (b): Exact Two-Sided Breakdown of Davis (1968) across psi/phi ---
    sw = data["dipping_toe_sweep"]
    ratios = np.array(sw["ratios"])
    alpha_ratio = sw["alpha_deg"] / sw["phi_deg"]

    assoc_c0 = np.array(sw["c0"]["assoc"])
    davis_c0 = np.array(sw["c0"]["davis"])
    true_c0 = np.array(sw["c0"]["true_na"])
    rad_c0 = np.array([v if v is not None else np.nan for v in sw["c0"]["radenkovic"]])

    ax1.fill_between(
        ratios, true_c0, assoc_c0, where=(assoc_c0 > true_c0 + 1e-4),
        color=CRIMSON, alpha=0.075, zorder=1
    )
    ax1.fill_between(
        ratios, true_c0, davis_c0, where=(davis_c0 > true_c0 + 1e-4),
        color=AMBER, alpha=0.24, zorder=2, label=r"Davis UNSAFE ($\psi\!\in\!(9.16^\circ,22.62^\circ]$)"
    )
    ax1.fill_between(
        ratios, davis_c0, true_c0, where=(davis_c0 < true_c0 - 1e-4),
        color=TEAL, alpha=0.075, zorder=1
    )

    ax1.axvline(alpha_ratio, color=SLATE, ls=":", lw=1.0, zorder=2)

    ax1.plot(ratios, assoc_c0, color=CRIMSON, ls="--", lw=1.35, label=r"Associative UB ($131/51$)", zorder=4)
    ax1.plot(ratios, davis_c0, color=AMBER, lw=1.75, label=r"Davis (1968) $\lambda_{\mathrm{Davis}}(\phi^*)$", zorder=5)

    mask_lo = ratios <= alpha_ratio + 1e-9
    mask_hi = ratios > alpha_ratio + 1e-9
    ax1.plot(np.append(ratios[mask_lo], alpha_ratio), np.full(np.sum(mask_lo) + 1, 31.0 / 15.0),
             color=NAVY, lw=1.6, ls="-", label=r"RLT LP sweep (41 pts) & Thm. 2 wit.", zorder=6)
    ax1.plot(np.insert(ratios[mask_hi], 0, alpha_ratio), np.full(np.sum(mask_hi) + 1, 131.0 / 51.0),
             color=NAVY, lw=1.6, ls="-", zorder=6)
    ax1.plot([alpha_ratio, alpha_ratio], [31.0 / 15.0, 131.0 / 51.0], color=NAVY, lw=0.95, ls=":", zorder=5)

    valid_rad = np.isfinite(rad_c0) & (rad_c0 >= 1.45)
    ax1.plot(ratios[valid_rad], rad_c0[valid_rad], color=SLATE, ls="-.", lw=1.05,
             label=r"Radenković LB ($\phi_{\mathrm{eff}}=\psi$)", zorder=3)

    r_psi16 = math.degrees(math.atan(7.0 / 24.0)) / sw["phi_deg"]
    # Lean Thm 2 + certcheckgeo exact benchmarks (psi = 0, arctan(7/24))
    ax1.scatter([0.0, r_psi16], [31.0 / 15.0, 31.0 / 15.0],
                s=34, marker="D", color=TEAL, edgecolor="white", lw=0.65, zorder=9,
                label=r"Lean Thm. 2 + certcheckgeo exact")
    # 9 additional certcheckgeo + witness exact grid points across [0, phi]
    extra_sub = [1.0 / 10.0, 1.0 / 6.0, 1.0 / 4.0, 1.0 / 3.0, 5.0 / 12.0]
    extra_sup = [11.0 / 24.0, 1.0 / 2.0, 5.0 / 8.0, 3.0 / 4.0]
    rx_sub = [math.degrees(math.atan(e)) / sw["phi_deg"] for e in extra_sub]
    rx_sup = [math.degrees(math.atan(e)) / sw["phi_deg"] for e in extra_sup]
    ax1.scatter(rx_sub + rx_sup, [31.0 / 15.0] * len(rx_sub) + [131.0 / 51.0] * len(rx_sup),
                s=22, marker="o", facecolors="white", edgecolors=TEAL, lw=1.05, zorder=8,
                label=r"certcheckgeo + wit. grid (9 pts)")
    ax1.scatter([0.0, r_psi16], [617.0 / 342.0, 5021.0 / 2226.0],
                s=22, marker="s", color=AMBER, edgecolor="#7E5109", lw=0.5, zorder=8)

    # Clean non-overlapping callouts
    ax1.annotate(
        r"Davis conservative" + "\n" + r"($617/342 < 31/15$)",
        xy=(0.01, 617.0 / 342.0 - 0.01), xytext=(0.04, 1.58),
        fontsize=5.8, color="#9A6008", fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.75),
    )
    ax1.annotate(
        r"Davis UNSAFE ($5021/2226 > 31/15$)",
        xy=(r_psi16, 5021.0 / 2226.0), xytext=(0.02, 2.38),
        fontsize=5.9, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.75),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="#E6B0AA", lw=0.5, alpha=0.95),
    )
    ax1.text(alpha_ratio + 0.02, 2.24, r"$\psi = \alpha$" + "\n" + r"($22.6^\circ$)",
             fontsize=6.0, color=SLATE, fontweight="bold", va="center", ha="left")

    ax1.set_xlim(-0.03, 1.03)
    ax1.set_ylim(1.50, 2.74)
    ax1.set_xlabel(r"Dilation ratio $\psi / \phi$ ($\phi = \arctan(3/4) \approx 36.9^\circ$, $c = 0$)")
    ax1.set_ylabel(r"Collapse load multiplier $\lambda$")
    ax1.set_title("(b) Two-sided Davis breakdown vs. certified NA", pad=7, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="lower right", frameon=True, framealpha=0.95, edgecolor="#d5dbdb", fontsize=5.25, borderpad=0.22, labelspacing=0.25)

    fig.savefig(FIG_DIR / "fig1_mohr_coulomb_and_davis_gap.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 2: Shallow Footing Bearing Capacity N_gamma(phi, psi) & Certified Bounds
# ---------------------------------------------------------------------------
def make_fig2(data: dict):
    fig, (ax0, ax1) = plt.subplots(
        1, 2, figsize=(7.15, 3.00), gridspec_kw={"width_ratios": [1.08, 1.08], "wspace": 0.30}
    )

    bs = data["bearing_capacity_sweep"]["phi_sweep"]
    phis = np.array([r["phi_deg"] for r in bs])
    vesic_as = np.array([r["vesic_assoc"] for r in bs])
    meyer_as = np.array([r["meyerhof_assoc"] for r in bs])
    vesic_d0 = np.array([r["vesic_davis_psi0"] for r in bs])
    vesic_dh = np.array([r["vesic_davis_psihalf"] for r in bs])
    p4_as = np.array([r["prandtl4w_assoc"] for r in bs])

    # --- Panel (a): N_gamma vs phi (log scale) ---
    ax0.fill_between(phis, vesic_d0, p4_as, color=CRIMSON, alpha=0.075, zorder=1)
    ax0.semilogy(phis, p4_as, color=CRIMSON, lw=1.6, ls="-", label=r"One-sided 4-wedge Assoc. (discrete)", zorder=4)
    ax0.semilogy(phis, vesic_as, color=CRIMSON, lw=1.25, ls="--", label=r"Vesić (1973) continuum $N_\gamma(\phi)$", zorder=4)
    ax0.semilogy(phis, meyer_as, color=SLATE, lw=1.05, ls=":", label=r"Meyerhof (1963) continuum", zorder=3)
    ax0.semilogy(phis, vesic_dh, color=AMBER, lw=1.45, ls="-.", label=r"Vesić Davis $N_\gamma(\phi^*)$, $\psi = \phi/2$", zorder=5)
    ax0.semilogy(phis, vesic_d0, color=AMBER, lw=1.65, ls="-", label=r"Vesić Davis $N_\gamma(\phi^*)$, $\psi = 0$", zorder=5)

    bmap = {b["name"]: b for b in data["benchmarks"]}
    f27 = bmap["footing_prandtl_phi27_psi0"]
    f31 = bmap["footing_prandtl_phi31_psi14"]
    ax0.scatter(
        [f27["phi_deg"], f31["phi_deg"]],
        [f27["cert_lb"] / 2.0, f31["cert_lb"] / 2.0],
        s=36, marker="D", color=TEAL, edgecolor="white", lw=0.65, zorder=8,
        label=r"Lean certcheckgeo (fixed 4-wedge)",
    )
    ax0.annotate(
        r"$\phi\!=\!26.6^\circ,\psi\!=\!0$" + "\n" + r"$N_\gamma\!=\!17.79$",
        xy=(f27["phi_deg"], f27["cert_lb"] / 2.0), xytext=(25.2, 43.0),
        fontsize=5.9, color=TEAL, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.8),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="#A3E4D7", lw=0.55),
    )
    ax0.annotate(
        r"$\phi\!=\!31.0^\circ,\psi\!=\!14^\circ$" + "\n" + r"$N_\gamma\!=\!36.56$",
        xy=(f31["phi_deg"], f31["cert_lb"] / 2.0), xytext=(32.6, 11.2),
        fontsize=5.9, color=TEAL, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.8),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="#A3E4D7", lw=0.55),
    )

    ax0.set_xlim(24.7, 37.8)
    ax0.set_ylim(4.0, 290.0)
    ax0.set_xlabel(r"Soil friction angle $\phi$ (deg)")
    ax0.set_ylabel(r"Bearing capacity factor $N_\gamma$")
    ax0.set_title(r"(a) Fixed-fan discrete vs. continuum $N_\gamma$", pad=7, fontweight="bold", color=NAVY)
    ax0.grid(True, which="major")
    ax0.spines["top"].set_visible(False)
    ax0.spines["right"].set_visible(False)
    ax0.legend(loc="upper left", frameon=True, framealpha=0.95, edgecolor="#d5dbdb", fontsize=5.35, borderpad=0.22)

    # --- Panel (b): 4-Wedge Prandtl Geometry + Dilation Sweep at phi = 31 deg ---
    sw31 = data["bearing_capacity_sweep"]["psi_sweep_31deg"]
    fr = np.array([r["psi_over_phi"] for r in sw31])
    p4a = np.array([r["prandtl4w_assoc"] for r in sw31])
    p4d = np.array([r["prandtl4w_davis"] for r in sw31])
    p4r = np.array([r["prandtl4w_rad"] if r["prandtl4w_rad"] is not None else np.nan for r in sw31])
    vd = np.array([r["vesic_davis"] for r in sw31])

    ax1.plot(fr, p4a, color=CRIMSON, ls="--", lw=1.35, label=r"Fixed 4-wedge Assoc. LP", zorder=4)
    ax1.plot(fr, p4d, color=AMBER, lw=1.7, label=r"Fixed 4-wedge Davis $N_\gamma(\phi^*)$", zorder=5)
    ax1.plot(fr, vd, color=NAVY, ls="-.", lw=1.25, label=r"Vesić continuum Davis $N_\gamma(\phi^*)$", zorder=4)
    ax1.plot(fr, p4r, color=SLATE, ls=":", lw=1.2, label=r"Fixed 4-wedge Radenković ($\phi_{\mathrm{eff}}=\psi$)", zorder=3)
    ax1.fill_between(fr, p4d, p4a, color=AMBER, alpha=0.10, zorder=1)

    ax1.scatter([f31["psi_deg"] / f31["phi_deg"]], [f31["cert_lb"] / 2.0],
                s=34, marker="D", color=TEAL, edgecolor="white", lw=0.65, zorder=8,
                label=r"Lean certcheckgeo ($14^\circ$, exact $\mathbb{Q}$)")

    # Clean inset of exact 4-wedge Prandtl strip footing geometry (generous y-limits so zero clipping!)
    inset = ax1.inset_axes([0.45, 0.08, 0.53, 0.40])
    inset.set_facecolor("#FDFEFE")
    polys = f31["polygons"]
    colors = [FILL_A, FILL_B, FILL_C, "#EAECEE"]
    for idx, poly in enumerate(polys):
        inset.add_patch(Polygon(poly, closed=True, facecolor=colors[idx], edgecolor=NAVY, lw=0.75, zorder=3))
    inset.plot([0.0, 2.0], [0.0, 0.0], color=CRIMSON, lw=2.2, zorder=5)
    inset.annotate("", xy=(1.0, 0.08), xytext=(1.0, 1.25),
                   arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.1), zorder=6)
    inset.text(1.0, 1.42, r"$Q = \lambda$", fontsize=5.5, color=CRIMSON, ha="center", fontweight="bold")
    inset.text(4.65, 0.72, "4 wedges\n7 joints", fontsize=5.3, color=NAVY, ha="center", fontweight="bold")
    inset.set_xlim(-0.35, 7.65)
    inset.set_ylim(-3.15, 2.05)
    inset.set_aspect("equal")
    inset.set_xticks([])
    inset.set_yticks([])
    for sp in inset.spines.values():
        sp.set_edgecolor("#bdc3c7")
        sp.set_linewidth(0.6)

    ax1.set_xlim(-0.03, 1.03)
    ax1.set_ylim(0.0, 56.0)
    ax1.set_xlabel(r"Dilation ratio $\psi / \phi$ ($\phi = 31.0^\circ$, $c = 0$)")
    ax1.set_ylabel(r"Bearing capacity factor $N_\gamma$")
    ax1.set_title("(b) Fixed 4-wedge fan vs. Davis proxy", pad=7, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper left", frameon=True, framealpha=0.95, edgecolor="#d5dbdb", fontsize=5.15, borderpad=0.22, labelspacing=0.25)

    fig.savefig(FIG_DIR / "fig2_bearing_capacity_Ngamma.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 3: Certified Multi-Wedge Slope, Seismic Retaining Wall, & Anchored Dam
# ---------------------------------------------------------------------------
def make_fig3(data: dict):
    bmap = {b["name"]: b for b in data["benchmarks"]}
    fig, (ax0, ax1, ax2) = plt.subplots(
        1, 3, figsize=(7.15, 2.65), gridspec_kw={"width_ratios": [1.14, 1.00, 1.02], "wspace": 0.18}
    )

    # Match aspect box spans so all 3 axes align horizontally with titles at identical height!
    # --- Panel (a): 3-Bench Cohesive-Frictional Slope ---
    b_sl = bmap["slope_3bench_coh_psi16"]
    ax0.set_xlim(-0.95, 5.85)
    ax0.set_ylim(-1.70, 4.35)
    ax0.set_aspect("equal", adjustable="box")
    ax0.axis("off")
    ax0.set_title(r"(a) 3-bench slope ($\psi\!=\!16.3^\circ$)", pad=6, fontweight="bold", color=NAVY, fontsize=7.9)

    draw_ground_hatching(ax0, -0.30, 0.0, 1.0, 0.0, n_ticks=6, depth=0.18, side=-1)
    draw_ground_hatching(ax0, 1.0, 0.0, 3.4, -1.0, n_ticks=11, depth=0.18, side=-1)
    draw_ground_hatching(ax0, 3.4, -1.0, 5.65, -1.0, n_ticks=10, depth=0.18, side=-1)

    cols = [FILL_A, FILL_B, FILL_C]
    edgs = [NAVY, TEAL, AMBER]
    for idx, poly in enumerate(b_sl["polygons"]):
        ax0.add_patch(Polygon(poly, closed=True, facecolor=cols[idx], edgecolor=edgs[idx], lw=1.1, zorder=4))
    ax0.plot([1.0, 1.0], [0.0, 1.5], color=CRIMSON, lw=2.2, zorder=6)
    ax0.plot([3.4, 3.4], [-1.0, 0.5], color=CRIMSON, lw=2.2, zorder=6)

    with open(CERT_DIR / "slope_3bench_coh_psi16.json") as fh:
        g_sl = json.load(fh)["geometry"]
    for idx, b in enumerate(g_sl["blocks"]):
        cx, cy = rat(b["cx"]), rat(b["cy"])
        ax0.text(cx, cy + (0.25 if idx == 0 else 0.0), f"B{idx}", fontsize=6.4, color=edgs[idx], ha="center", va="center", fontweight="bold", zorder=7)
    ax0.annotate("", xy=(0.0, 1.75), xytext=(-0.82, 1.75),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.45), zorder=7)
    ax0.text(-0.45, 2.05, r"$\lambda$", fontsize=7.5, color=CRIMSON, ha="center", fontweight="bold")
    ax0.annotate("", xy=(2.75, -0.45), xytext=(2.05, -0.15),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.1), zorder=7)
    ax0.annotate("", xy=(5.15, -0.60), xytext=(4.35, -0.60),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.1), zorder=7)

    ax0.text(
        3.62, 2.70,
        r"$n_b\!=\!3, n_j\!=\!5, c\!=\!0.20$" + "\n"
        r"Davis: $7.758$ ($-10.4\%$)" + "\n"
        r"$\mathbf{certcheckgeo}$: $\mathbf{8.656}$" + "\n"
        r"Assoc.: $9.154^*$ ($+5.7\%$)",
        fontsize=5.7, ha="center", va="center", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.26", facecolor="#FDFEFE", edgecolor=NAVY, lw=0.65),
    )

    # --- Panel (b): Active Seismic Retaining Wall ---
    b_wl = bmap["wall_active_seismic_psi0"]
    ax1.set_xlim(-0.90, 5.65)
    ax1.set_ylim(-0.75, 4.70)
    ax1.set_aspect("equal", adjustable="box")
    ax1.axis("off")
    ax1.set_title(r"(b) Seismic wall ($\psi\!=\!0^\circ$)", pad=6, fontweight="bold", color=NAVY, fontsize=7.9)

    draw_ground_hatching(ax1, -0.35, 0.0, 1.0, 0.0, n_ticks=7, depth=0.18, side=-1)
    draw_ground_hatching(ax1, 1.0, 0.0, 4.2, 4.267, n_ticks=15, depth=0.18, side=-1)

    ax1.add_patch(Polygon(b_wl["polygons"][0], closed=True, facecolor=FILL_A, edgecolor=NAVY, lw=1.15, zorder=4))
    ax1.add_patch(Polygon(b_wl["polygons"][1], closed=True, facecolor=FILL_B, edgecolor=TEAL, lw=1.15, zorder=4))
    ax1.plot([1.0, 1.0], [0.0, 4.0], color=CRIMSON, lw=2.2, zorder=6)

    ax1.text(0.5, 2.0, "Wall\n" + r"$W_0\!=\!8$", fontsize=6.0, color=NAVY, ha="center", va="center", fontweight="bold", zorder=7)
    ax1.text(2.05, 3.10, "Backfill\n" + r"$W_1\!=\!6$", fontsize=6.0, color=TEAL, ha="center", va="center", fontweight="bold", zorder=7)
    ax1.annotate("", xy=(-0.72, 2.95), xytext=(0.02, 2.95),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.35), zorder=7)
    ax1.annotate("", xy=(1.25, 2.35), xytext=(2.05, 2.35),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.2), zorder=7)
    ax1.text(-0.36, 3.30, r"$k_h W$", fontsize=6.6, color=CRIMSON, ha="center", fontweight="bold")
    ax1.annotate("", xy=(1.55, 0.90), xytext=(2.15, 1.70),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.1), zorder=7)

    ax1.text(
        4.10, 0.85,
        r"Davis: $0.3196$" + "\n"
        r"$\mathbf{certcheckgeo}$: $\mathbf{9/23}$" + "\n"
        r"  ($\mathbf{0.3913}$, exact)" + "\n"
        r"Assoc.: $0.4437^*$ ($+13.4\%$)",
        fontsize=5.5, ha="center", va="center", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.25", facecolor="#FDFEFE", edgecolor=NAVY, lw=0.65),
    )

    # --- Panel (c): Anchored Keyed Gravity Dam on Cohesive Dipping Rock ---
    b_dm = bmap["dam_keyed_anchored_psi16"]
    ax2.set_xlim(-0.85, 5.10)
    ax2.set_ylim(-2.25, 4.45)
    ax2.set_aspect("equal", adjustable="box")
    ax2.axis("off")
    ax2.set_title(r"(c) Anchored dam ($\psi\!=\!16.3^\circ$)", pad=6, fontweight="bold", color=NAVY, fontsize=7.9)

    draw_ground_hatching(ax2, -0.25, -1.0, 1.5, -1.0, n_ticks=8, depth=0.18, side=-1)
    draw_ground_hatching(ax2, 1.5, -1.0, 4.1, -2.083, n_ticks=12, depth=0.18, side=-1)

    ax2.add_patch(Polygon(b_dm["polygons"][0], closed=True, facecolor="#E5E8E8", edgecolor=NAVY, lw=1.15, zorder=4))
    ax2.add_patch(Polygon(b_dm["polygons"][1], closed=True, facecolor=FILL_A, edgecolor=NAVY, lw=1.05, zorder=4))
    ax2.add_patch(Polygon(b_dm["polygons"][2], closed=True, facecolor=FILL_B, edgecolor=TEAL, lw=1.1, zorder=4))
    ax2.plot([1.5, 1.5], [-1.0, 1.0], color=CRIMSON, lw=2.2, zorder=6)

    ax2.text(0.75, 1.80, "Dam\n" + r"$W\!+\!P_a$", fontsize=5.9, color=NAVY, ha="center", va="center", fontweight="bold", zorder=7)
    ax2.text(0.75, -0.50, "Rock 1", fontsize=5.7, color=NAVY, ha="center", va="center", fontweight="bold", zorder=7)
    ax2.text(2.75, -0.55, "Toe\nRock 2", fontsize=5.7, color=TEAL, ha="center", va="center", fontweight="bold", zorder=7)

    ax2.annotate("", xy=(0.0, 1.75), xytext=(-0.78, 1.75),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.45), zorder=7)
    ax2.text(-0.42, 2.08, r"$\lambda$", fontsize=7.4, color=CRIMSON, ha="center", fontweight="bold")
    ax2.annotate("", xy=(0.75, 2.85), xytext=(0.75, 3.92),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.35), zorder=7)
    ax2.text(0.75, 4.15, "Anchor", fontsize=5.7, color=TEAL, ha="center", fontweight="bold")

    ax2.text(
        3.40, 2.45,
        r"$n_b\!=\!3, n_j\!=\!5, c\!=\!0.25$" + "\n"
        r"$\mathbf{certcheckgeo}$: $\mathbf{6.020}$" + "\n"
        r"Davis: $6.247^*$ ($+3.8\%$!)" + "\n"
        r"Assoc.: $6.601^*$ ($+9.7\%$)",
        fontsize=5.6, ha="center", va="center", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.25", facecolor="#FDFEFE", edgecolor=NAVY, lw=0.65),
    )

    fig.savefig(FIG_DIR / "fig3_slope_and_retaining_wall_mechanisms.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 4: Full 16-Benchmark Safety & Tightness Audit Across 4 Families
# ---------------------------------------------------------------------------
def make_fig4(data: dict):
    benches = data["benchmarks"]
    n = len(benches)
    labels = [
        "Slope dip (0°, c=0)",
        "Slope dip (16°, c=0)",
        "Slope dip (16°, c=.25)",
        "Slope 3-bench (0°)",
        "Slope 3-bench (16°)",
        "Wall buttress (0°, c=0)",
        "Wall buttress (0°, c=.25)",
        "Wall seismic (0°, c=0)",
        "Wall seismic (14°, c=.1)",
        "Footing 4w (27°, 0°)",
        "Footing 4w (31°, 14°)",
        "Footing 4w (31°, c=.25)",
        "Footing layered (0°)",
        "Dam keyed (0°, c=0)",
        "Dam anchored (16°)",
        "Dam anchored (27°)",
    ]
    assert len(labels) == n

    u_feas = np.array([b["u_feas"] for b in benches])
    cert_pct = 100.0 * np.array([b["cert_lb"] for b in benches]) / u_feas
    base_pct = 100.0 * np.array([b["base_rlt"] for b in benches]) / u_feas
    davis_pct = 100.0 * np.array([b["davis"] for b in benches]) / u_feas
    assoc_pct = 100.0 * np.array([b["assoc_ub"] for b in benches]) / u_feas
    rad_pct = np.array([
        max(0.0, 100.0 * b["radenkovic_lb"] / b["u_feas"]) if b["radenkovic_lb"] is not None else np.nan
        for b in benches
    ])

    fig, ax = plt.subplots(figsize=(7.10, 3.70))
    y = np.arange(n)[::-1]

    ax.axvspan(100.0, 141.0, color=CRIMSON, alpha=0.075, zorder=0)
    ax.axvline(100.0, color=NAVY, ls="--", lw=1.1, zorder=2)

    for sep in [10.5, 6.5, 2.5]:
        ax.axhline(sep, color="#d5dbdb", ls="-", lw=0.7, zorder=1)

    ax.text(139.5, 13.0, "Slopes", fontsize=6.5, color=NAVY, fontweight="bold", ha="right", va="center", alpha=0.88)
    ax.text(139.5, 8.5, "Walls", fontsize=6.5, color=NAVY, fontweight="bold", ha="right", va="center", alpha=0.88)
    ax.text(139.5, 4.5, "Footings", fontsize=6.5, color=NAVY, fontweight="bold", ha="right", va="center", alpha=0.88)
    ax.text(139.5, 1.0, "Dams", fontsize=6.5, color=NAVY, fontweight="bold", ha="right", va="center", alpha=0.88)

    for i in range(n):
        lo = min(davis_pct[i], base_pct[i], cert_pct[i])
        hi = max(davis_pct[i], assoc_pct[i], cert_pct[i])
        ax.plot([lo, hi], [y[i], y[i]], color="#cbd5e1", lw=1.3, zorder=2)

    valid_r = np.isfinite(rad_pct)
    ax.scatter(rad_pct[valid_r], y[valid_r], s=20, marker="d", color=SLATE, alpha=0.75, zorder=4,
               label=r"Radenković LB ($\phi_{\mathrm{eff}}=\psi$)")
    ax.scatter(base_pct, y, s=26, marker="o", facecolors="white", edgecolors=AMBER, lw=1.1, zorder=5,
               label="Level-1 Base RLT")
    ax.scatter(davis_pct, y, s=28, marker="s", color=AMBER, edgecolor="#7E5109", lw=0.55, zorder=6,
               label=r"Davis (1968) ($\phi^*, c^*$) [4/16 UNSAFE!]")
    ax.scatter(assoc_pct, y, s=30, marker="^", color=CRIMSON, edgecolor="#7B241C", lw=0.5, zorder=6,
               label=r"Associative UB ($\psi=\phi$) [11/16 UNSAFE!]")
    ax.scatter(cert_pct, y, s=32, marker="o", color=TEAL, edgecolor="white", lw=0.55, zorder=7,
               label=r"Split-RLT + Lean certcheckgeo (16/16 exact)")

    ax.text(119.0, 15.68, "UNSAFE ZONE (>100%)", fontsize=6.5, color=CRIMSON, fontweight="bold", ha="center", va="center")
    ax.text(64.0, 15.68, "SAFE LOWER-BOUND ZONE (≤100%)", fontsize=6.5, color=TEAL, fontweight="bold", ha="center", va="center")

    ax.set_yticks(y)
    ax.set_yticklabels(labels, fontsize=7.0)
    ax.set_xlim(-3.0, 141.0)
    ax.set_ylim(-0.85, 16.35)
    ax.set_xlabel(r"Normalized collapse load $\lambda / U_{\mathrm{feas}}$ (%)")
    ax.set_title("16-benchmark safety & tightness audit across 4 geotechnical families", pad=7, fontweight="bold", color=NAVY)
    ax.grid(True, axis="x")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.legend(
        loc="lower left", bbox_to_anchor=(0.01, 0.01), frameon=True, framealpha=0.95,
        edgecolor="#d5dbdb", fontsize=6.05, borderpad=0.3, ncol=1,
    )

    fig.savefig(FIG_DIR / "fig4_benchmark_audit_geomech.svg", bbox_inches="tight")
    plt.close(fig)


def main():
    data = load_results()
    make_fig1(data)
    make_fig2(data)
    make_fig3(data)
    make_fig4(data)
    for f in sorted(FIG_DIR.glob("*.svg")):
        print(f"Generated {f.name} ({f.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
