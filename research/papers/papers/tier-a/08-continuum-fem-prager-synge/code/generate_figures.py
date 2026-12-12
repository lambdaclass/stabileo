#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern SVG vector figures for Paper 8:
  Zero-Trust 2D and 3D Continuum Finite-Element Certification via Prager-Synge
  Duality, Lax-Milgram Discharge, and Bounded-Bit Interval Verification in Lean 4.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_prager_synge_hypercircle_geometry.svg
  ../figures/fig2_continuum_meshes_and_stresses.svg
  ../figures/fig3_mesh_convergence_guaranteed_brackets.svg
  ../figures/fig4_certcheckfem_runtime_and_tamper_audit.svg
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.collections import PolyCollection
from matplotlib.patches import Circle, FancyArrowPatch, FancyBboxPatch, Polygon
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
    "axes.labelsize": 8.2,
    "axes.titlesize": 8.4,
    "legend.fontsize": 6.4,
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
IND_PATH = Path(__file__).resolve().parent / "industrial_verified_results.json"
V4_CORE_PATH = Path(__file__).resolve().parent / "v4_3d_verified_results.json"
V4_SCALE_PATH = Path(__file__).resolve().parent / "v4_3d_scaling_results.json"
V4_GLOB_PATH = Path(__file__).resolve().parent / "v4_3d_global_comparison.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def save_svg(fig, name: str):
    out = FIG_DIR / name
    fig.savefig(out, format="svg", bbox_inches="tight", pad_inches=0.05)
    plt.close(fig)
    print(f"Wrote {out}")


# =============================================================================
# Figure 1: Prager-Synge Hypercircle Geometry + Exact-Q Edge/Face Continuity
# =============================================================================

def make_fig1():
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.25), gridspec_kw={"width_ratios": [1.06, 1.0]})
    fig.subplots_adjust(wspace=0.10)

    # --- Panel (a): Prager-Synge Hypercircle ---
    ax1.set_xlim(-0.85, 4.65)
    ax1.set_ylim(-0.62, 3.52)
    ax1.set_aspect("equal")
    ax1.axis("off")

    sx, sy = 1.05, 0.80
    hx, hy = 1.05, 2.72
    dx, dy = 3.55, 0.80
    mx, my = 0.5 * (hx + dx), 0.5 * (hy + dy)
    rad = 0.5 * math.hypot(dx - hx, dy - hy)

    ax1.add_patch(FancyBboxPatch((-0.75, -0.52), 5.30, 3.94, boxstyle="round,pad=0.05",
                                 facecolor=LIGHT_BG, edgecolor="#CBD5E1", lw=0.7, zorder=0))

    ax1.plot([sx, sx], [-0.30, 3.30], color=TEAL, lw=1.35, ls="--", alpha=0.85, zorder=2)
    ax1.plot([-0.45, 4.35], [sy, sy], color=CRIMSON, lw=1.35, ls="--", alpha=0.85, zorder=2)

    ax1.add_patch(Circle((mx, my), rad, facecolor="#D6EAF8", edgecolor=NAVY, lw=1.55, alpha=0.32, zorder=1))
    ax1.add_patch(Circle((mx, my), rad, facecolor="none", edgecolor=NAVY, lw=1.55, zorder=3))

    ax1.plot([sx, hx], [sy, hy], color=TEAL, lw=2.3, zorder=4)
    ax1.plot([sx, dx], [sy, dy], color=CRIMSON, lw=2.3, zorder=4)
    ax1.plot([hx, dx], [hy, dy], color=NAVY, lw=1.95, zorder=4)
    ax1.plot([mx, sx], [my, sy], color=AMBER, lw=1.75, ls=":", zorder=5)

    sq = 0.21
    ax1.plot([sx, sx + sq, sx + sq], [sy + sq, sy + sq, sy], color="#2c3e50", lw=1.1, zorder=5)

    ax1.scatter([sx], [sy], s=145, marker="*", facecolor=AMBER, edgecolor=NAVY, lw=0.9, zorder=8)
    ax1.scatter([hx], [hy], s=58, facecolor=TEAL, edgecolor="white", lw=0.9, zorder=8)
    ax1.scatter([dx], [dy], s=58, facecolor=CRIMSON, edgecolor="white", lw=0.9, zorder=8)
    ax1.scatter([mx], [my], s=52, facecolor=NAVY, edgecolor="white", lw=0.9, zorder=8)

    ax1.text(sx - 0.14, sy - 0.18, r"$\sigma^* = A u^*$" + "\n(Lax–Milgram)",
             ha="right", va="top", fontsize=7.4, color="#1a252f", fontweight="bold")
    ax1.text(hx - 0.14, hy + 0.04, r"$\sigma_h = C\varepsilon(u_h)$", ha="right", va="center",
             fontsize=7.9, color=TEAL, fontweight="bold")
    ax1.text(dx + 0.12, dy - 0.16, r"$\hat{\sigma}$ (equilibrated)", ha="center", va="top",
             fontsize=7.7, color=CRIMSON, fontweight="bold")
    ax1.text(mx + 0.14, my + 0.22, r"$\sigma_m = \frac{1}{2}(\sigma_h + \hat{\sigma})$",
             ha="left", va="bottom", fontsize=7.6, color=NAVY, fontweight="bold",
             bbox=dict(facecolor=LIGHT_BG, edgecolor="none", pad=0.6, alpha=0.88))

    ax1.text(sx - 0.14, 3.24, r"Kinematically" + "\n" + r"admissible $\mathcal{K}$", ha="right", va="top",
             fontsize=7.0, color=TEAL, style="italic")
    ax1.text(4.36, sy - 0.60, r"Statically admissible $\mathcal{S}$ ($\mathrm{div}\,\hat{\sigma}+b=0$)",
             ha="right", va="top", fontsize=6.9, color=CRIMSON, style="italic")

    ax1.text(sx - 0.14, 0.5 * (sy + hy), r"$\|\sigma_h - \sigma^*\|_{C^{-1}}$",
             ha="right", va="center", fontsize=7.2, color=TEAL, rotation=90)
    ax1.text(0.5 * (sx + dx), sy - 0.16, r"$\|\hat{\sigma} - \sigma^*\|_{C^{-1}}$",
             ha="center", va="top", fontsize=7.2, color=CRIMSON)
    ax1.text(2.68, 1.13, r"$\eta = \|\sigma_h - \hat{\sigma}\|_{C^{-1}}$",
             ha="center", va="center", fontsize=7.2, color=NAVY, rotation=-37.5,
             bbox=dict(facecolor="#EBF5FB", edgecolor="none", pad=0.6, alpha=0.88))
    ax1.text(0.5 * (sx + mx) - 0.10, 0.5 * (sy + my) + 0.22, r"$R = \frac{1}{2}\eta$",
             ha="right", va="bottom", fontsize=7.5, color="#9A6700", fontweight="bold",
             bbox=dict(facecolor="#EBF5FB", edgecolor="none", pad=0.6, alpha=0.85))

    ax1.text(4.44, 3.32,
             r"$\|\sigma_h - \hat{\sigma}\|^2 = \|\sigma_h - \sigma^*\|^2 + \|\hat{\sigma} - \sigma^*\|^2$" + "\n" +
             r"$E_{\mathrm{low}}(u_h) \leq E^* \leq E_{\mathrm{high}}(\hat{\sigma})$" + "\n" +
             r"Perturbed: $\|\sigma^* - \sigma_h\| \leq \eta + \delta$",
             ha="right", va="top", fontsize=6.9, color="#1a252f",
             bbox=dict(boxstyle="round,pad=0.34", facecolor="white", edgecolor=NAVY, lw=0.75))

    ax1.set_title(r"(a) Exact & Perturbed Prager–Synge Hypercircle ($\|\cdot\|_{C^{-1}}$)",
                  fontsize=8.4, fontweight="bold", color=NAVY, pad=6)

    # --- Panel (b): Two P2 Triangles & Pointwise H(div) Edge Continuity ---
    ax2.set_xlim(-0.45, 4.45)
    ax2.set_ylim(-0.52, 3.52)
    ax2.set_aspect("equal")
    ax2.axis("off")

    ax2.add_patch(FancyBboxPatch((-0.35, -0.42), 4.70, 3.84, boxstyle="round,pad=0.05",
                                 facecolor=LIGHT_BG, edgecolor="#CBD5E1", lw=0.7, zorder=0))

    P = np.array([1.70, 0.42])
    Q = np.array([2.35, 2.52])
    M = 0.5 * (P + Q)
    V1 = np.array([0.08, 1.72])
    V2 = np.array([3.95, 1.32])

    ax2.add_patch(Polygon([V1, P, Q], closed=True, facecolor="#D6EAF8", edgecolor=NAVY, lw=1.4, alpha=0.65, zorder=2))
    ax2.add_patch(Polygon([P, V2, Q], closed=True, facecolor="#E8F8F5", edgecolor=TEAL, lw=1.4, alpha=0.65, zorder=2))
    ax2.plot([P[0], Q[0]], [P[1], Q[1]], color=CRIMSON, lw=2.6, zorder=4)

    corners = [V1, P, Q, V2]
    mids = [0.5 * (V1 + P), 0.5 * (V1 + Q), M, 0.5 * (V2 + P), 0.5 * (V2 + Q)]
    for pt in corners:
        ax2.scatter([pt[0]], [pt[1]], s=46, facecolor=NAVY, edgecolor="white", lw=0.9, zorder=7)
    for pt in mids:
        ax2.scatter([pt[0]], [pt[1]], s=30, marker="s", facecolor=AMBER, edgecolor=NAVY, lw=0.75, zorder=7)

    edge_dir = Q - P
    n_unit = np.array([edge_dir[1], -edge_dir[0]]) / np.linalg.norm(edge_dir)
    for base in (P + 0.23 * edge_dir, Q - 0.23 * edge_dir):
        ax2.add_patch(FancyArrowPatch(base, base + 0.58 * n_unit, arrowstyle="-|>", mutation_scale=10,
                                      color=NAVY, lw=1.4, zorder=6))
        ax2.add_patch(FancyArrowPatch(base, base - 0.58 * n_unit, arrowstyle="-|>", mutation_scale=10,
                                      color=TEAL, lw=1.4, zorder=6))

    ax2.text(0.84, 1.66, r"$T_1$" + "\n" + r"$\mathrm{div}\,\hat{\sigma}_{T_1}+b_{T_1}=0$",
             ha="center", va="center", fontsize=7.4, color=NAVY, fontweight="bold")
    ax2.text(3.16, 1.48, r"$T_2$" + "\n" + r"$\mathrm{div}\,\hat{\sigma}_{T_2}+b_{T_2}=0$",
             ha="center", va="center", fontsize=7.4, color=TEAL, fontweight="bold")

    ax2.text(P[0] - 0.08, P[1] - 0.10, r"$P$", ha="right", va="top", fontsize=8.0, fontweight="bold", color=NAVY)
    ax2.text(Q[0] + 0.08, Q[1] + 0.05, r"$Q$", ha="left", va="bottom", fontsize=8.0, fontweight="bold", color=NAVY)
    ax2.text(M[0] - 0.14, M[1] + 0.06, r"$m_e$", ha="right", va="bottom", fontsize=7.8, fontweight="bold", color="#9A6700")
    ax2.text(V1[0] - 0.08, V1[1], r"$v_0$", ha="right", va="center", fontsize=7.6, color=NAVY)
    ax2.text(V2[0] + 0.08, V2[1], r"$v'_0$", ha="left", va="center", fontsize=7.6, color=TEAL)

    ax2.text(2.74, 0.55, r"$\nu_1 \in \mathbb{Q}^d$", ha="left", va="center", fontsize=7.3,
             color=NAVY, fontweight="bold",
             bbox=dict(facecolor="white", edgecolor="#CBD5E1", lw=0.45, pad=1.2, alpha=0.92))
    ax2.text(1.18, 0.72, r"$\nu_2 = -\nu_1$", ha="right", va="center", fontsize=7.3,
             color=TEAL, fontweight="bold",
             bbox=dict(facecolor="white", edgecolor="#CBD5E1", lw=0.45, pad=1.2, alpha=0.92))

    ax2.text(2.00, 3.32,
             r"Vertex traction continuity $\Rightarrow$ pointwise $H(\mathrm{div})$ on 2D edges & 3D faces:" + "\n" +
             r"$\hat{\sigma}_{T_1}(v)\nu_1 + \hat{\sigma}_{T_2}(v)\nu_2 = 0\quad \forall v \in \{P, Q\}$ (2D) or $\{A,B,C\}$ (3D)",
             ha="center", va="top", fontsize=6.7, color="#1a252f",
             bbox=dict(boxstyle="round,pad=0.30", facecolor="white", edgecolor=CRIMSON, lw=0.75))

    ax2.text(2.00, -0.32,
             r"Exact polynomial Green identity (2D $P_2$, 3D $P_1$, & 10-node 3D $P_2$):  " +
             r"$\int_T \hat{\sigma}:\varepsilon(v) + \int_T (\mathrm{div}\,\hat{\sigma})\cdot v = \sum_f \int_f (\hat{\sigma} n_f)\cdot v$",
             ha="center", va="bottom", fontsize=6.25, color="#1a252f",
             bbox=dict(boxstyle="round,pad=0.28", facecolor="white", edgecolor=NAVY, lw=0.7))

    ax2.set_title(r"(b) Zero-Sqrt Normals, Pointwise $H(\mathrm{div})$, & Exact Green Identity",
                  fontsize=8.4, fontweight="bold", color=NAVY, pad=6)

    save_svg(fig, "fig1_prager_synge_hypercircle_geometry.svg")


# =============================================================================
# Figure 2: 2x2 Gallery of Certified 2D Continuum Meshes & Von Mises Stresses
# =============================================================================

def plot_mesh_panel(ax, bench: dict, title: str, load_arrow=None, clamp_line=None,
                    badge_loc="lower right", xpad=(0.10, 0.18), ypad=(0.12, 0.14),
                    horiz_cb: bool = False):
    tris = bench["viz"]["tris"]
    verts = [tr["pts"] for tr in tris]
    vms = np.array([tr["vm"] for tr in tris])

    pc = PolyCollection(verts, array=vms, cmap="viridis", edgecolor="#1a252f", linewidth=0.45, alpha=0.96)
    ax.add_collection(pc)
    ax.autoscale_view()
    ax.set_aspect("equal")

    xlim = ax.get_xlim()
    ylim = ax.get_ylim()
    dx = xlim[1] - xlim[0]
    dy = ylim[1] - ylim[0]
    ax.set_xlim(xlim[0] - xpad[0] * dx, xlim[1] + xpad[1] * dx)
    ax.set_ylim(ylim[0] - ypad[0] * dy, ylim[1] + ypad[1] * dy)

    if clamp_line is not None:
        x0, y0, x1, y1 = clamp_line
        ax.plot([x0, x1], [y0, y1], color=NAVY, lw=2.8, solid_capstyle="butt", zorder=6)

    if load_arrow is not None:
        (ax0, ay0), (ax1, ay1), lbl, lbl_pos = load_arrow
        arr = FancyArrowPatch((ax0, ay0), (ax1, ay1), arrowstyle="-|>", mutation_scale=11,
                              color=CRIMSON, lw=1.8, zorder=7)
        ax.add_patch(arr)
        lx, ly, ha, va = lbl_pos
        ax.text(lx, ly, lbl, color=CRIMSON, fontsize=7.0, fontweight="bold", ha=ha, va=va, zorder=8)

    if horiz_cb:
        cb = plt.colorbar(pc, ax=ax, orientation="horizontal", fraction=0.095, pad=0.28, aspect=26)
        cb.ax.tick_params(labelsize=6.8)
        cb.set_label(r"$\sigma_{\mathrm{vM}}(\sigma_m)$", fontsize=7.4, labelpad=2)
    else:
        cb = plt.colorbar(pc, ax=ax, fraction=0.044, pad=0.025, aspect=20)
        cb.ax.tick_params(labelsize=6.8)
        cb.set_label(r"$\sigma_{\mathrm{vM}}(\sigma_m)$", fontsize=7.4)

    badge_txt = (
        f"$E^* \\in [{bench['E_low']:.4f},\\,{bench['E_high']:.4f}]$\n"
        f"$\\eta_m \\leq {bench['mid_err_pct']:.2f}\\%$ ({bench['n_tris']} tris)"
    )
    if badge_loc == "lower right":
        bx, by, ha, va = 0.97, 0.04, "right", "bottom"
    elif badge_loc == "upper right":
        bx, by, ha, va = 0.97, 0.96, "right", "top"
    elif badge_loc == "lower left":
        bx, by, ha, va = 0.03, 0.04, "left", "bottom"
    else:
        bx, by, ha, va = 0.03, 0.96, "left", "top"

    ax.text(bx, by, badge_txt, transform=ax.transAxes, ha=ha, va=va, fontsize=6.9,
            color="#1a252f",
            bbox=dict(boxstyle="round,pad=0.28", facecolor="white", edgecolor=NAVY, lw=0.7, alpha=0.94),
            zorder=9)

    ax.set_title(title, fontsize=8.3, fontweight="bold", color=NAVY, pad=4)
    ax.set_xlabel(r"$x$", fontsize=7.6)
    ax.set_ylabel(r"$y$", fontsize=7.6)
    ax.grid(True, alpha=0.30)


def make_fig2(data: dict):
    by_name = {b["name"]: b for b in data["benchmarks"]}
    fig, axes = plt.subplots(2, 2, figsize=(10.5, 6.2))
    fig.subplots_adjust(wspace=0.24, hspace=0.34)

    plot_mesh_panel(
        axes[0, 0], by_name["cooks_membrane_refined"],
        r"(a) Cook's Membrane (Refined $4\times 4$, Plane Stress)",
        load_arrow=((50.5, 45.0), (50.5, 59.0), r"$F=1$", (50.5, 61.0, "center", "bottom")),
        clamp_line=(0.0, 0.0, 0.0, 44.0),
        badge_loc="lower right",
        xpad=(0.10, 0.22), ypad=(0.12, 0.16),
    )
    plot_mesh_panel(
        axes[0, 1], by_name["l_shaped_bracket"],
        r"(b) L-Shaped Re-Entrant Bracket ($270^\circ$ Singularity)",
        load_arrow=((2.10, 0.88), (2.10, 0.12), r"$F$", (2.18, 0.50, "left", "center")),
        clamp_line=(0.0, 2.0, 1.0, 2.0),
        badge_loc="upper right",
        xpad=(0.10, 0.20), ypad=(0.12, 0.12),
    )
    plot_mesh_panel(
        axes[1, 0], by_name["cantilever_end_shear"],
        r"(c) Timoshenko Cantilever Shear Beam ($4:1$, 32 Tris)",
        load_arrow=((8.35, 0.80), (8.35, -0.80), r"$P$", (8.55, 0.0, "left", "center")),
        clamp_line=(0.0, -1.0, 0.0, 1.0),
        badge_loc="upper right",
        xpad=(0.08, 0.16), ypad=(0.45, 0.95),
        horiz_cb=True,
    )
    plot_mesh_panel(
        axes[1, 1], by_name["notched_tension_plate"],
        r"(d) Quarter-Symmetry Notched Tension Plate (60 Tris)",
        load_arrow=((1.50, 3.06), (1.50, 3.45), r"$\bar{t}_y=10$", (1.65, 3.30, "left", "center")),
        clamp_line=(0.0, 0.0, 0.0, 3.0),
        badge_loc="lower right",
        xpad=(0.10, 0.14), ypad=(0.12, 0.22),
    )

    save_svg(fig, "fig2_continuum_meshes_and_stresses.svg")


# =============================================================================
# Figure 3: Industrial 2D (16,384 tris) & 3D (6,144 tets) Scaling + Linear O(m)
# =============================================================================

def make_fig3(ind: dict):
    cant2d = ind["scaling_2d_cantilever"]
    lbrk2d = ind["scaling_2d_l_bracket"]
    f2d = cant2d + lbrk2d
    f3d = ind["benchmarks_3d"]

    cant3d = [r for r in f3d if r["name"].startswith("cantilever_3d_")]
    lbrk3d = [r for r in f3d if r["name"].startswith("l_bracket_3d_")]

    fig, (ax1, ax2, ax3) = plt.subplots(1, 3, figsize=(11.3, 3.65))
    fig.subplots_adjust(wspace=0.31)

    # --- Panel (a): 2D Guaranteed Relative Error Decay (up to 16,384 tris) ---
    c2_m = np.array([r["tris"] for r in cant2d])
    c2_rel = np.array([r["rel_err_pct"] for r in cant2d])
    c2_mid = np.array([r["midpoint_rel_err_pct"] for r in cant2d])

    l2_m = np.array([r["tris"] for r in lbrk2d])
    l2_rel = np.array([r["rel_err_pct"] for r in lbrk2d])
    l2_mid = np.array([r["midpoint_rel_err_pct"] for r in lbrk2d])

    ax1.loglog(c2_m, c2_rel, "-o", color=NAVY, lw=1.65, ms=4.5, label=r"Cantilever primal $\eta/\sqrt{2E_{\mathrm{low}}}$")
    ax1.loglog(c2_m, c2_mid, "--o", color=TEAL, lw=1.35, ms=4.0, label=r"Cantilever midpoint $\eta_m$ (0.42% at 16k)")
    ax1.loglog(l2_m, l2_rel, "-s", color=CRIMSON, lw=1.65, ms=4.5, label=r"$270^\circ$ L-bracket primal (Williams $r^{-0.456}$)")
    ax1.loglog(l2_m, l2_mid, "--s", color=AMBER, lw=1.35, ms=4.0, label=r"L-bracket midpoint $\eta_m$ (2.90% at 12k)")

    xref = np.array([64.0, 16384.0])
    ax1.loglog(xref, 20.0 * (xref / 64.0) ** (-0.272), ":", color=SLATE, lw=1.1, label=r"Singularity rate $m^{-0.272}$")

    ax1.set_xticks([64, 256, 1024, 4096, 16384])
    ax1.set_xticklabels(["64", "256", "1k", "4k", "16k"])
    ax1.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax1.set_yticks([0.5, 1, 2, 5, 10, 25])
    ax1.set_yticklabels(["0.5", "1", "2", "5", "10", "25"])
    ax1.yaxis.set_minor_formatter(mpl.ticker.NullFormatter())

    ax1.set_xlabel(r"2D $P_2$ triangles $m$ ($\mathtt{scikit\text{-}fem}$ + FVS Airy)")
    ax1.set_ylabel("Certified relative error bound (%)")
    ax1.set_title("(a) 2D Industrial Error Decay (to 16,384 Tris)", fontsize=8.2, fontweight="bold", color=NAVY)
    ax1.grid(True, which="both", alpha=0.42)
    ax1.legend(loc="lower left", frameon=True, facecolor="white", framealpha=0.94, fontsize=5.8)

    # --- Panel (b): 3D Tetrahedral Certified Brackets (to 6,144 tets) ---
    c3_m = np.array([r["tets"] for r in cant3d])
    c3_lo = np.array([r["E_low"] for r in cant3d])
    c3_hi = np.array([r["E_high"] for r in cant3d])
    c3_mid = 0.5 * (c3_lo + c3_hi)

    ax2.fill_between(c3_m, c3_lo, c3_hi, color="#D6EAF8", alpha=0.68, label=r"3D certified $[E_{\mathrm{low}}, E_{\mathrm{high}}]$")
    ax2.plot(c3_m, c3_hi, "-s", color=CRIMSON, lw=1.65, ms=4.8, label=r"3D dual upper $E_{\mathrm{high}}(\hat{\sigma})$")
    ax2.plot(c3_m, c3_mid, "--o", color=NAVY, lw=1.25, ms=4.0, label=r"Midpoint energy ($\eta_m = 10.16\%$)")
    ax2.plot(c3_m, c3_lo, "-^", color=TEAL, lw=1.65, ms=5.0, label=r"3D primal lower $E_{\mathrm{low}}(u_h)$")

    ax2.set_xscale("log")
    ax2.set_xticks([192, 768, 1536, 6144])
    ax2.set_xticklabels(["192", "768", "1,536", "6,144"])
    ax2.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax2.set_xlabel(r"3D $P_1$ tetrahedra $m$ ($\mathtt{scikit\text{-}fem}$ $\mathtt{MeshTet}$)")
    ax2.set_ylabel(r"3D continuum strain energy $E$")
    ax2.set_title("(b) 3D Cantilever Bracket (192 to 6,144 Tets)", fontsize=8.2, fontweight="bold", color=NAVY)
    ax2.grid(True, alpha=0.45)
    ax2.legend(loc="lower right", frameon=True, facecolor="white", framealpha=0.94, fontsize=6.0)

    l3_txt = (
        f"3D L-Bracket ($270^\\circ$):\n"
        f"288 tets: $\\eta_m \\leq {lbrk3d[0]['midpoint_rel_err_pct']:.1f}\\%$\n"
        f"2,304 tets: $\\eta_m \\leq {lbrk3d[-1]['midpoint_rel_err_pct']:.1f}\\%$"
    )
    ax2.text(0.97, 0.95, l3_txt, transform=ax2.transAxes, ha="right", va="top", fontsize=6.1,
             color="#1a252f", bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor=SLATE, lw=0.65, alpha=0.93))

    # --- Panel (c): Strictly Linear O(m) Lean 4 Runtime & Constant Bit-Width ---
    all2_m = np.array([r["tris"] for r in f2d])
    all2_s = np.array([r["lean_ms"] / 1000.0 for r in f2d])
    order2 = np.argsort(all2_m)

    all3_m = np.array([r["tets"] for r in f3d])
    all3_s = np.array([r["lean_ms"] / 1000.0 for r in f3d])
    order3 = np.argsort(all3_m)

    ax3.loglog(all2_m[order2], all2_s[order2], "-o", color=TEAL, lw=1.65, ms=4.3,
               label=r"2D $\mathtt{certcheckfem\_fast}$ (~3.0 ms/tri, 36–38b)")
    ax3.loglog(all3_m[order3], all3_s[order3], "-D", color=CRIMSON, lw=1.65, ms=4.3,
               label=r"3D $\mathtt{certcheckfem3d}$ (~29 ms/tet, 32–33b)")

    xm = np.array([48.0, 16384.0])
    ax3.loglog(xm, 0.003 * xm, ":", color=NAVY, lw=1.15, label=r"Exact linear $O(m)$ slope $= 1.00$")
    ax3.loglog(np.array([24.0, 6144.0]), 0.029 * np.array([24.0, 6144.0]), ":", color=SLATE, lw=1.0)

    ax3.set_xticks([32, 256, 1024, 4096, 16384])
    ax3.set_xticklabels(["32", "256", "1k", "4k", "16k"])
    ax3.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax3.set_yticks([0.2, 1, 5, 25, 150])
    ax3.set_yticklabels(["0.2s", "1s", "5s", "25s", "150s"])
    ax3.yaxis.set_minor_formatter(mpl.ticker.NullFormatter())

    ax3.set_xlabel(r"Mesh elements $m$ (2D triangles or 3D tetrahedra)")
    ax3.set_ylabel("Compiled Lean 4 verification time (s)")
    ax3.set_title(r"(c) Near-Linear Runtime & Stable Bit-Widths", fontsize=8.2, fontweight="bold", color=NAVY)
    ax3.grid(True, which="both", alpha=0.42)
    ax3.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.94, fontsize=5.8)

    save_svg(fig, "fig3_mesh_convergence_guaranteed_brackets.svg")


# =============================================================================
# Figure 4: Exact-Q 2D + 3D Certified Errors, Runtimes & 15/15 Tamper Matrix
# =============================================================================

def make_fig4(data: dict, ind: dict):
    benches = data["benchmarks"]
    f2d_by_name = {r["name"]: r for r in ind["scaling_2d_cantilever"] + ind["scaling_2d_l_bracket"]}
    f3d_by_name = {r["name"]: r for r in ind["benchmarks_3d"]}
    b_by_name = {b["name"]: b for b in benches}

    fig, (ax1, ax_rt, ax2) = plt.subplots(
        1, 3, figsize=(11.8, 4.45), gridspec_kw={"width_ratios": [1.02, 0.56, 1.38]}
    )
    fig.subplots_adjust(wspace=0.22)

    short_names = [
        "2D Patch Tension (8t)",
        "2D Pure Bending (16t)",
        "2D Cantilever (32t)",
        "2D Cook Refined (64t)",
        "2D L-Bracket (48t)",
        "2D Notched Plate (60t)",
        "2D Strip Footing (48t)",
        "2D skfem Cant. (16k)",
        "3D Triaxial Patch (24t)",
        "3D Gravity Col. (192t)",
        "3D Cantilever (6,144t)",
        "3D L-Bracket (2,304t)",
    ]
    rows = [
        b_by_name["patch_tension_exact"],
        b_by_name["pure_bending_beam"],
        b_by_name["cantilever_end_shear"],
        b_by_name["cooks_membrane_refined"],
        b_by_name["l_shaped_bracket"],
        b_by_name["notched_tension_plate"],
        b_by_name["strip_footing_continuum"],
        f2d_by_name["cantilever_skfem_16384tri"],
        f3d_by_name["patch3d_triaxial_exact"],
        f3d_by_name["gravity_column_3d_192tet"],
        f3d_by_name["cantilever_3d_6144tet"],
        f3d_by_name["l_bracket_3d_2304tet"],
    ]

    y = np.arange(len(rows))
    primal_err = np.array([r["rel_err_pct"] for r in rows])
    mid_err = np.array([r.get("mid_err_pct", r.get("midpoint_rel_err_pct")) for r in rows])
    lean_ms = np.array([r["lean_ms"] for r in rows])

    h = 0.36
    ax1.barh(y - h / 2, primal_err, height=h, color="#A9CCE3", edgecolor=NAVY, lw=0.65,
             label=r"Primal $\eta/\sqrt{2E_{\mathrm{low}}}$ (%)")
    ax1.barh(y + h / 2, mid_err, height=h, color=TEAL, edgecolor="#0E6251", lw=0.65,
             label=r"Midpoint $\eta_m$ ($2\times$ sharper)")

    for i in range(len(rows)):
        if primal_err[i] == 0.0:
            ax1.text(0.8, y[i], r"EXACT $0.00\%$", va="center", ha="left",
                     fontsize=6.4, fontweight="bold", color=TEAL)
        elif primal_err[i] < 0.2:
            ax1.text(0.8, y[i], f"{primal_err[i]:.2f}% (mid {mid_err[i]:.2f}%)", va="center", ha="left",
                     fontsize=6.3, fontweight="bold", color=TEAL)
        else:
            ax1.text(primal_err[i] + 0.7, y[i] - h / 2, f"{primal_err[i]:.1f}%",
                     va="center", ha="left", fontsize=6.1, color=NAVY)
            ax1.text(mid_err[i] + 0.7, y[i] + h / 2, f"{mid_err[i]:.1f}%",
                     va="center", ha="left", fontsize=6.1, color=TEAL, fontweight="bold")

    ax1.axhline(6.5, color=SLATE, lw=0.75, ls=":")
    ax1.axhline(7.5, color=SLATE, lw=0.75, ls=":")
    ax1.set_yticks(y)
    ax1.set_yticklabels(short_names, fontsize=6.7)
    ax1.invert_yaxis()
    ax1.set_xlim(0, 49.5)
    ax1.set_xlabel("Guaranteed relative error (%)")
    ax1.grid(True, axis="x", alpha=0.45)
    ax1.legend(loc="upper right", frameon=True, facecolor="white",
               edgecolor="#CBD5E1", framealpha=0.96, fontsize=5.9)
    ax1.set_title("(a) 2D & 3D Certified Bounds", fontsize=8.1, fontweight="bold", color=NAVY, pad=7)

    # --- Panel (b): Compiled Lean 4 Latency (log scale ms -> s) ---
    ax_rt.hlines(y, 10.0, lean_ms, color="#E6B0AA", lw=1.8, zorder=2)
    ax_rt.scatter(lean_ms, y, marker="D", s=26, facecolor=CRIMSON, edgecolor="white", lw=0.5, zorder=4)
    for i, ms in enumerate(lean_ms):
        lbl = f"{ms/1000:.1f}s" if ms >= 1000 else f"{ms:.0f}ms"
        ax_rt.text(ms * 1.28, y[i], lbl, va="center", ha="left", fontsize=6.1, color=CRIMSON, fontweight="bold")
    ax_rt.set_xscale("log")
    ax_rt.axhline(6.5, color=SLATE, lw=0.75, ls=":")
    ax_rt.axhline(7.5, color=SLATE, lw=0.75, ls=":")
    ax_rt.set_yticks(y)
    ax_rt.set_yticklabels([])
    ax_rt.invert_yaxis()
    ax_rt.set_xlim(15, 4.5e6)
    ax_rt.set_xticks([30, 300, 3000, 30000, 300000])
    ax_rt.set_xticklabels(["30ms", "0.3s", "3s", "30s", "300s"], fontsize=6.1)
    ax_rt.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax_rt.set_xlabel("Lean 4 runtime (log)", color=CRIMSON)
    ax_rt.tick_params(axis="x", colors=CRIMSON)
    ax_rt.grid(True, axis="x", alpha=0.45)
    ax_rt.set_title("(b) Lean 4 Latency", fontsize=8.1, fontweight="bold", color=CRIMSON, pad=7)

    # --- Panel (c): 17/17 Adversarial Tamper-Rejection Matrix Across 3 Binaries ---
    ax2.set_xlim(-2.65, 5.75)
    ax2.set_ylim(-0.55, 8.75)
    ax2.invert_yaxis()
    ax2.axis("off")

    stages = [r"$LDL^\top$" + "\n" + r"($S\succ 0$)",
              r"Elem." + "\n" + r"$\mathrm{div}\,\hat{\sigma}+b$",
              r"Int." + "\n" + r"$H(\mathrm{div})$",
              "Geom /\nTopol.",
              "Bound /\nTol."]
    tampers = [
        ("T1: Broken div (Q/F2/3D)",     [1, 0, 1, 1, 1], "3/3"),
        ("T2: Interface jump (Q/F2/3D)", [1, 1, 0, 1, 1], "3/3"),
        ("T3: Bad Neumann BC (Q)",       [1, 1, 0, 1, 1], "1/1"),
        ("T4: Neg. LDL pivot (Q)",       [0, 1, 1, 1, 1], "1/1"),
        ("T5: Forged bound (Q/F2/3D)",   [1, 1, 1, 1, 0], "3/3"),
        ("T6: Warped P2 midpt (Q)",      [1, 1, 1, 0, 1], "1/1"),
        ("T7: Hidden edge/face",         [1, 1, 1, 0, 1], "3/3"),
        ("T8: Nonzero tol (F2/3D)",      [1, 1, 1, 1, 0], "2/2"),
    ]
    for j, st in enumerate(stages):
        ax2.text(j + 0.5, -0.10, st, ha="center", va="bottom", fontsize=6.2, fontweight="bold", color=NAVY)
    ax2.text(5.30, -0.10, "Catch", ha="center", va="bottom", fontsize=6.2, fontweight="bold", color=NAVY)

    for i, (tname, row, cnt) in enumerate(tampers):
        ax2.text(-0.08, i + 0.48, tname, ha="right", va="center", fontsize=6.3, fontweight="bold", color="#1a252f")
        for j, status in enumerate(row):
            if status == 1:
                fc, ec, txt, tc = "#E8F8F5", "#A3E4D7", "ok", TEAL
            else:
                fc, ec, txt, tc = "#FADBD8", CRIMSON, "CATCH", CRIMSON
            rect = FancyBboxPatch((j + 0.08, i + 0.14), 0.84, 0.68, boxstyle="round,pad=0.03",
                                  facecolor=fc, edgecolor=ec, lw=0.95 if status == 0 else 0.55)
            ax2.add_patch(rect)
            ax2.text(j + 0.5, i + 0.48, txt, ha="center", va="center",
                     fontsize=6.1 if status == 0 else 6.0,
                     fontweight="bold" if status == 0 else "normal", color=tc)
        pill = FancyBboxPatch((4.96, i + 0.14), 0.66, 0.68, boxstyle="round,pad=0.03",
                              facecolor=CRIMSON, edgecolor="#922B21", lw=0.65)
        ax2.add_patch(pill)
        ax2.text(5.29, i + 0.48, cnt, ha="center", va="center", fontsize=6.4, fontweight="bold", color="white")

    ax2.text(1.75, 8.38,
             "17 / 17 adversarial tamper vectors REJECTED (exit 1)\n"
             "across certcheckfem (7/7), certcheckfem_fast (5/5), certcheckfem3d (5/5)",
             ha="center", va="center", fontsize=6.3, color="#1a252f",
             bbox=dict(boxstyle="round,pad=0.28", facecolor=LIGHT_BG, edgecolor=NAVY, lw=0.72))

    ax2.set_title("(c) 17/17 Tamper-Rejection Matrix (All 3 Binaries)",
                  fontsize=8.1, fontweight="bold", color=NAVY, pad=7)

    save_svg(fig, "fig4_certcheckfem_runtime_and_tamper_audit.svg")


# =============================================================================
# Figure 5: 3D Global vs. Local Alfeld vs. Unsplit Macro Comparison & 50k Scaling
# =============================================================================

def make_fig5(v4_core: dict, v4_scale: dict, v4_glob: dict):
    by_g = {b["name"]: b for b in v4_glob["benchmarks"]}

    fig, (ax1, ax2, ax3) = plt.subplots(
        1, 3, figsize=(11.6, 3.85), gridspec_kw={"width_ratios": [1.12, 1.00, 1.06]}
    )
    fig.subplots_adjust(wspace=0.29)

    # --- Panel (a): Normalized Bracket Width W / W_global vs. Wall-Clock Time ---
    cases = [
        ("fichera_3d_adaptive_L5_1048", "Fichera L5 (1,048)", TEAL, "o"),
        ("manufactured_cubic_navier_1536", "Cubic Navier (1,536)", NAVY, "s"),
        ("cantilever_3d_p2_1296", "Cantilever (1,296)", CRIMSON, "^"),
        ("negctrl_L2_3072_alfeld_3d", "NegCtrl L2 (3,072)", PURPLE, "D"),
        ("cantilever_3d_p2_scale_3072", r"Scale ($n_{\mathrm{sm}}=0$, 3k)", AMBER, "P"),
    ]

    ax1.axhline(1.0, color=SLATE, lw=0.95, ls="--", zorder=1)

    for nm, lbl, col, mk in cases:
        b = by_g[nm]
        g = b["global_alfeld_fp"]
        a = b["alfeld_local_certified"]
        m = b["unsplit_macro_fp"]
        w_gl = g["bracket_width"]

        t_gl = g["total_fp_time_s"]
        t_af_fp = a["equil_time_s"]
        t_af_cert = a["cert_total_excl_fem_s"]
        w_af_r = a["bracket_width"] / w_gl

        # Connector from global FP -> local FP -> local full cert
        ax1.plot([t_gl, t_af_fp], [1.0, w_af_r], color=col, lw=0.85, ls=":", alpha=0.65, zorder=2)
        ax1.plot([t_af_fp, t_af_cert], [w_af_r, w_af_r], color=col, lw=1.45, ls="-", alpha=0.85, zorder=3)

        # Global Alfeld FP (hollow marker at y = 1.0)
        ax1.scatter([t_gl], [1.0], s=38, marker=mk, facecolor="white", edgecolor=col, lw=1.25, zorder=5)
        # Local Alfeld FP (light-gray filled marker)
        ax1.scatter([t_af_fp], [w_af_r], s=36, marker=mk, facecolor="#D5D8DC", edgecolor=col, lw=1.15, zorder=6)
        # Local Alfeld Full Certified (solid filled marker)
        ax1.scatter([t_af_cert], [w_af_r], s=44, marker=mk, facecolor=col, edgecolor="white", lw=0.65, zorder=7, label=lbl)

        # Unsplit Macro (when feasible)
        if m["feasible"]:
            w_m_r = m["bracket_width"] / w_gl
            ax1.scatter([m["total_fp_time_s"]], [w_m_r], s=42, marker="x", color=col, lw=1.35, zorder=6)
        # Extruded plane-stress on negctrl_L2
        if "extruded_ps_certified" in b:
            ext = b["extruded_ps_certified"]
            t_ext_cert = ext["equil_time_s"] + ext["lean_time_s"]
            ax1.scatter([t_ext_cert], [ext["width_over_global"]], s=54, marker="*",
                        facecolor=PURPLE, edgecolor="white", lw=0.5, zorder=7)
            ax1.annotate("Extruded PS\n(3.18×)", xy=(t_ext_cert, ext["width_over_global"]),
                         xytext=(0.45, 3.50),
                         fontsize=5.7, color=PURPLE, fontweight="bold", ha="center", va="center",
                         arrowprops=dict(arrowstyle="->", color=PURPLE, lw=0.7))

    b_cn = by_g["manufactured_cubic_navier_1536"]
    w_cn_m = b_cn["unsplit_macro_fp"]["bracket_width"] / b_cn["global_alfeld_fp"]["bracket_width"]
    ax1.annotate("Unsplit macro\nCubic (2.91×)",
                 xy=(b_cn["unsplit_macro_fp"]["total_fp_time_s"], w_cn_m),
                 xytext=(0.46, 2.58),
                 fontsize=5.6, color=NAVY, fontweight="bold", ha="center", va="center",
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.7))

    ax1.text(0.03, 0.44,
             "Fill = solver stage:\n"
             "  Hollow: Global Alfeld FP\n"
             "  Gray: Local Alfeld FP\n"
             "  Solid: Full Lean Cert\n"
             "  ×: Macro (INFEAS Cant.)",
             transform=ax1.transAxes, ha="left", va="center", fontsize=5.15, color="#1a252f",
             bbox=dict(boxstyle="round,pad=0.24", facecolor="white", edgecolor="#CBD5E1", lw=0.6, alpha=0.95))

    ax1.set_xscale("log")
    ax1.set_yscale("log")
    ax1.set_xlim(0.14, 24.0)
    ax1.set_ylim(0.88, 4.15)
    ax1.set_yticks([1.0, 1.2, 1.5, 2.0, 3.0, 4.0])
    ax1.set_yticklabels(["1.0×", "1.2×", "1.5×", "2.0×", "3.0×", "4.0×"])
    ax1.yaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax1.set_xticks([0.2, 0.5, 1.0, 2.0, 5.0, 10.0, 20.0])
    ax1.set_xticklabels(["0.2s", "0.5s", "1s", "2s", "5s", "10s", "20s"])
    ax1.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax1.set_xlabel("Wall time excl. shared FEM (s, log)")
    ax1.set_ylabel(r"Bracket width ratio $W / W_{\mathrm{global}}$")
    ax1.set_title(r"(a) Bracket Width vs. FP & Full Cert Time", fontsize=8.0, fontweight="bold", color=NAVY)
    ax1.grid(True, which="both", alpha=0.38)
    ax1.legend(loc="upper right", frameon=True, facecolor="white", framealpha=0.95, fontsize=5.25, handletextpad=0.3)

    # --- Panel (b): Adaptive 3D Fichera & Cubic Navier (Alfeld vs. Global vs. Unsplit Macro) ---
    fich_names = [
        "fichera_3d_adaptive_L0_168",
        "fichera_3d_adaptive_L1_240",
        "fichera_3d_adaptive_L2_320",
        "fichera_3d_adaptive_L3_432",
        "fichera_3d_adaptive_L4_752",
        "fichera_3d_adaptive_L5_1048",
    ]
    f_m = np.array([by_g[n]["n_sub_tets"] for n in fich_names], dtype=float)
    f_alf = np.array([by_g[n]["alfeld_local_certified"]["eta_logged"] for n in fich_names])
    f_gl = np.array([by_g[n]["global_alfeld_fp"]["eta"] for n in fich_names])
    f_mac = np.array([by_g[n]["unsplit_macro_fp"]["eta"] for n in fich_names])

    cn_names = [
        "manufactured_cubic_navier_24",
        "manufactured_cubic_navier_192",
        "manufactured_cubic_navier_1536",
    ]
    c_m = np.array([by_g[n]["n_sub_tets"] for n in cn_names], dtype=float)
    c_alf = np.array([by_g[n]["alfeld_local_certified"]["eta_logged"] for n in cn_names])
    c_gl = np.array([by_g[n]["global_alfeld_fp"]["eta"] for n in cn_names])
    c_mac = np.array([by_g[n]["unsplit_macro_fp"]["eta"] for n in cn_names])

    ax2.loglog(f_m, f_mac, "--x", color=CRIMSON, lw=1.35, ms=4.8, label=r"Fichera unsplit macro FP")
    ax2.loglog(f_m, f_alf, "-o", color=TEAL, lw=1.75, ms=4.6, label=r"Fichera Alfeld cert ($\leq 1.018\times$)")
    ax2.loglog(f_m, f_gl, ":o", color="#0E6251", lw=1.1, ms=3.2, mfc="white", label=r"Fichera global Alfeld FP")

    ax2.loglog(c_m, c_mac, "--s", color=AMBER, lw=1.35, ms=4.2, mfc="white", label=r"Cubic macro ($O(h^{1.24})$ lock)")
    ax2.loglog(c_m, c_alf, "-^", color=NAVY, lw=1.75, ms=4.8, label=r"Cubic Alfeld cert ($O(h^{1.72})$)")
    ax2.loglog(c_m, c_gl, ":^", color=SLATE, lw=1.0, ms=3.0, mfc="white")

    ax2.annotate("L5 (1,048):\n51.4%→21.4%\n(mid 10.7%)", xy=(1048, f_alf[-1]), xytext=(520, 1.32),
                 fontsize=5.55, color=TEAL, fontweight="bold", ha="center",
                 bbox=dict(facecolor="white", edgecolor="none", pad=1.0, alpha=0.88),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.75))
    ax2.annotate("1.67× worse\n(locking)", xy=(1536, c_mac[-1]), xytext=(500, 0.35),
                 fontsize=5.6, color="#9A6700", fontweight="bold", ha="center",
                 bbox=dict(facecolor="white", edgecolor="none", pad=1.0, alpha=0.88),
                 arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.75))

    ax2.set_xticks([24, 100, 400, 1536])
    ax2.set_xticklabels(["24", "100", "400", "1,536"], fontsize=6.6)
    ax2.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax2.set_yticks([0.1, 0.2, 0.5, 1.0, 2.0])
    ax2.set_yticklabels(["0.1", "0.2", "0.5", "1.0", "2.0"])
    ax2.yaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax2.set_xlabel(r"Alfeld sub-tetrahedra $m$ (log)")
    ax2.set_ylabel(r"Energy error bound $\eta = \|\sigma_h - \hat{\sigma}\|_{C^{-1}}$")
    ax2.set_title("(b) 3D Fichera & Cubic Convergence", fontsize=8.0, fontweight="bold", color=NAVY)
    ax2.grid(True, which="both", alpha=0.38)
    ax2.legend(loc="lower left", frameon=True, facecolor="white", framealpha=0.95, fontsize=5.2)

    # --- Panel (c): Unstructured 3D Scaling (384 -> 50,400 sub-tets) & Global LU Crossover ---
    sc = v4_scale["scaling_cantilever_3d_p2"]
    s_m = np.array([r["n_sub_tets"] for r in sc], dtype=float)
    s_fem = np.array([r["fem_time_s"] for r in sc])
    s_eq = np.array([r["equil_time_s"] for r in sc])
    s_pr = np.array([r["project_time_s"] for r in sc])
    s_ln = np.array([r["verify_time_s"] for r in sc])
    s_tot = s_eq + s_pr + np.array([r["serialize_time_s"] for r in sc]) + s_ln

    gl_m = np.array([384.0, 1296.0, 3072.0])
    gl_t = np.array([
        by_g["cantilever_3d_p2_scale_384"]["global_alfeld_fp"]["total_fp_time_s"],
        by_g["cantilever_3d_p2_scale_1296"]["global_alfeld_fp"]["total_fp_time_s"],
        by_g["cantilever_3d_p2_scale_3072"]["global_alfeld_fp"]["total_fp_time_s"],
    ])

    ax3.loglog(gl_m, gl_t, "-D", color=CRIMSON, lw=1.85, ms=4.8,
               label=r"Global Alfeld FP LU ($O(m^{1.7})$, 49M nnz)")
    m_ext = np.array([3072.0, 10368.0])
    ax3.loglog(m_ext, gl_t[-1] * (m_ext / 3072.0) ** 1.71, "--", color=CRIMSON, lw=1.0, alpha=0.65)

    ax3.loglog(s_m, s_tot, "-s", color=NAVY, lw=1.75, ms=4.3, label=r"Full Alfeld cert (excl. FEM)")
    ax3.loglog(s_m, s_ln, "-^", color=TEAL, lw=1.55, ms=4.3, label=r"Lean replay (0.67–0.75 ms/tet)")
    ax3.loglog(s_m, s_eq, "-o", color=AMBER, lw=1.55, ms=4.2, label=r"Local Alfeld FP equil (16w)")
    ax3.loglog(s_m, s_fem, ":v", color=SLATE, lw=1.25, ms=3.8, label=r"Shared primal FEM ($P_2$)")

    ax3.annotate("Crossover\n(~1.4k tets)", xy=(1400, 0.85), xytext=(480, 4.8),
                 fontsize=5.6, color=CRIMSON, fontweight="bold",
                 bbox=dict(facecolor="white", edgecolor="none", pad=0.8, alpha=0.88),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.75))
    ax3.annotate("50,400 sub-tets\n33.9s Lean replay\n6.05% midpoint", xy=(50400, 33.93), xytext=(15500, 0.16),
                 fontsize=5.55, color=TEAL, fontweight="bold", ha="center",
                 bbox=dict(facecolor="white", edgecolor="#A3E4D7", lw=0.55, pad=1.8, alpha=0.94),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.75))

    ax3.set_xticks([384, 1296, 3072, 10368, 50400])
    ax3.set_xticklabels(["384", "1.3k", "3.1k", "10.4k", "50.4k"], fontsize=6.5)
    ax3.xaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax3.set_yticks([0.05, 0.2, 1.0, 5.0, 25.0, 100.0])
    ax3.set_yticklabels(["0.05s", "0.2s", "1s", "5s", "25s", "100s"])
    ax3.yaxis.set_minor_formatter(mpl.ticker.NullFormatter())
    ax3.set_ylim(0.02, 140.0)
    ax3.set_xlabel(r"Alfeld sub-tetrahedra $m$ (cantilever)")
    ax3.set_ylabel("Wall-clock time (s, log)")
    ax3.set_title("(c) 3D Scaling to 50.4k & LU Crossover", fontsize=8.0, fontweight="bold", color=NAVY)
    ax3.grid(True, which="both", alpha=0.38)
    ax3.legend(loc="upper left", frameon=True, facecolor="white", framealpha=0.95, fontsize=5.1)

    save_svg(fig, "fig5_3d_global_comparison_and_scaling.svg")


def main():
    data = json.loads(DATA_PATH.read_text())
    ind = json.loads(IND_PATH.read_text())
    v4_core = json.loads(V4_CORE_PATH.read_text())
    v4_scale = json.loads(V4_SCALE_PATH.read_text())
    v4_glob = json.loads(V4_GLOB_PATH.read_text())
    make_fig1()
    make_fig2(data)
    make_fig3(ind)
    make_fig4(data, ind)
    make_fig5(v4_core, v4_scale, v4_glob)
    print("All 5 polished Computer-Modern SVG figures generated successfully.")


if __name__ == "__main__":
    main()
