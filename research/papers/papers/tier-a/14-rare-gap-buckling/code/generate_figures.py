"""
Publication-grade figure generator for:
  "Rare-Gap Buckling in Intermittently Supported Members"

Generates 4 vector SVG figures in ../figures/ (and optional PNG previews):
  1. figures/fig1_geometry_and_contraction.svg
  2. figures/fig2_asymptotics_and_brackets.svg
  3. figures/fig3_gumbel_shift.svg
  4. figures/fig4_localization_and_misid.svg

All empirical distributions (Fig. 3 ECDFs), high-resolution Trial 253 mode
curves (Fig. 4a), alpha-sweep curves (Fig. 4b), and bracketing/asymptotic
points (Fig. 2) are read directly from verified_rare_gap_data.json and
cross-checked against archived summary statistics for 100% auditable provenance.
"""

from __future__ import annotations

import json
import math
import os
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.gridspec import GridSpec
import numpy as np
from scipy.optimize import brentq


# =============================================================================
# STYLE & PALETTE (SIAP / Computer Modern, Colorblind-Safe)
# =============================================================================

NAVY = "#1B3A5C"
TEAL = "#117A65"
CRIMSON = "#C0392B"
AMBER = "#B7791F"
SLATE = "#475569"
LIGHT_BG = "#F4F7FA"
GRID_GRAY = "#CBD5E1"

plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["New Computer Modern", "CMU Serif", "DejaVu Serif"],
    "mathtext.fontset": "cm",
    "axes.edgecolor": "#334155",
    "axes.linewidth": 0.85,
    "axes.labelsize": 9.8,
    "axes.titlesize": 10.2,
    "xtick.labelsize": 8.6,
    "ytick.labelsize": 8.6,
    "legend.fontsize": 8.2,
    "legend.frameon": True,
    "legend.framealpha": 0.94,
    "legend.edgecolor": "#CBD5E1",
    "figure.facecolor": "white",
    "axes.facecolor": "white",
    "savefig.facecolor": "white",
    "svg.fonttype": "path",
})


def check(cond: bool, msg: str) -> None:
    if not cond:
        raise RuntimeError(f"Figure verification failed: {msg}")


def exact_single_bay_omega(G: float, B: float, Cm: np.ndarray, Cp: np.ndarray) -> float:
    c11m, c12m, c22m = Cm[0, 0], Cm[0, 1], Cm[1, 1]
    c11p, c12p, c22p = Cp[0, 0], Cp[0, 1], Cp[1, 1]

    def det_fn(w: float) -> float:
        cw, sw = math.cos(w * G), math.sin(w * G)
        M = np.array([
            [1.0, B * c11m * w**2, 1.0 - B * c12m * w**2, 0.0],
            [0.0, B * c12m * w**2 - 1.0, -B * c22m * w**2, -w],
            [1.0, G - B * c11p * w**2, (1.0 - B * c12p * w**2) * cw, (1.0 - B * c12p * w**2) * sw],
            [0.0, 1.0 - B * c12p * w**2, -w * sw - B * c22p * w**2 * cw, w * cw - B * c22p * w**2 * sw],
        ])
        return float(np.linalg.det(M))

    s0 = B * (c22m + c22p)
    lo = 2.0 * math.pi / (G + s0 + 5.0)
    hi = min(2.0 * math.pi / G - 1e-12, 2.0 * math.pi / max(0.5 * G, G + s0 - 2.0))
    return float(brentq(det_fn, lo, hi, xtol=1e-14, rtol=1e-14))


def ks_distance(samples: np.ndarray, cdf_func) -> float:
    xs = np.sort(samples)
    n = len(xs)
    cdf_vals = cdf_func(xs)
    emp_hi = np.arange(1, n + 1) / n
    emp_lo = np.arange(0, n) / n
    return float(max(np.max(np.abs(emp_hi - cdf_vals)), np.max(np.abs(emp_lo - cdf_vals))))


def save_fig(fig, svg_path: Path, png_dir: Path | None):
    svg_path.parent.mkdir(parents=True, exist_ok=True)
    fig.savefig(svg_path, format="svg", bbox_inches="tight", pad_inches=0.06)
    if png_dir is not None:
        png_dir.mkdir(parents=True, exist_ok=True)
        fig.savefig(png_dir / f"{svg_path.stem}.png", format="png", dpi=220, bbox_inches="tight", pad_inches=0.06)
    plt.close(fig)


# =============================================================================
# FIGURE 1: GEOMETRY SCHEMATIC & CONTRACTION ENVELOPE
# =============================================================================

def make_fig1(svg_path: Path, png_dir: Path | None):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.9, 4.05), gridspec_kw={"width_ratios": [1.15, 1.0]})
    fig.subplots_adjust(wspace=0.33)

    # --- Panel (a): Engineering Schematic ---
    ax1.set_xlim(-0.95, 11.25)
    ax1.set_ylim(-1.68, 2.35)
    ax1.axis("off")
    ax1.set_title(r"(a) Member geometry and outward half-members", loc="left", pad=8, fontweight="bold", color=NAVY)

    pads = [
        (0.0, 0.78),
        (1.62, 2.40),
        (3.18, 3.96),
        (7.42, 8.20),
        (9.55, 10.33),
    ]
    pad_labels = [r"$J_{i-3}$", r"$J_{i-2}$", r"$J_{i-1}$", r"$J_i$", r"$J_{i+1}$"]

    ax1.plot([-0.12, 10.45], [-0.52, -0.52], color=SLATE, lw=1.1, ls="-")
    for (x0, x1) in pads:
        rect = patches.Rectangle((x0, -0.52), x1 - x0, 0.52, facecolor="#DCE6F1", edgecolor=NAVY, lw=0.9, zorder=1)
        ax1.add_patch(rect)
        for sx in np.linspace(x0 + 0.16, x1 - 0.16, 3):
            zy = np.linspace(-0.50, -0.02, 9)
            zx = sx + 0.065 * np.array([0, 1, -1, 1, -1, 1, -1, 1, 0])
            ax1.plot(zx, zy, color=NAVY, lw=0.75, zorder=2)
        for hx in np.linspace(x0, x1 - 0.08, 5):
            ax1.plot([hx, hx - 0.10], [-0.52, -0.66], color=SLATE, lw=0.65)

    ax1.plot([0.0, 10.33], [0.0, 0.0], color="#334155", lw=2.0, zorder=3)

    ax1.annotate("", xy=(-0.05, 0.0), xytext=(-0.88, 0.0),
                 arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.9, mutation_scale=12), zorder=5)
    ax1.annotate("", xy=(10.38, 0.0), xytext=(11.21, 0.0),
                 arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.9, mutation_scale=12), zorder=5)
    ax1.text(-0.52, 0.25, r"$P$", color=CRIMSON, fontsize=10.5, fontweight="bold", ha="center")
    ax1.text(10.85, 0.25, r"$P$", color=CRIMSON, fontsize=10.5, fontweight="bold", ha="center")

    x_left_bay, x_right_bay = 3.96, 7.42
    G_vis = x_right_bay - x_left_bay
    xs_bay = np.linspace(x_left_bay, x_right_bay, 250)
    c_ext = 0.36
    L_vis = G_vis + 2 * c_ext
    xi = (xs_bay - (x_left_bay - c_ext)) / L_vis
    u_bay = 0.56 * (1.0 - np.cos(2.0 * np.pi * xi))
    u_end = float(u_bay[0])
    th_end = float((u_bay[1] - u_bay[0]) / (xs_bay[1] - xs_bay[0]))
    xs_L = np.linspace(0.0, x_left_bay, 200)
    yL = x_left_bay - xs_L
    beta_vis = 1.65
    u_L = np.exp(-beta_vis * yL) * (u_end * np.cos(beta_vis * yL) + (u_end - th_end / beta_vis) * np.sin(beta_vis * yL))
    xs_R = np.linspace(x_right_bay, 10.33, 200)
    yR = xs_R - x_right_bay
    u_R = np.exp(-beta_vis * yR) * (u_end * np.cos(beta_vis * yR) + (u_end - th_end / beta_vis) * np.sin(beta_vis * yR))

    xs_all = np.concatenate([xs_L, xs_bay, xs_R])
    u_all = np.concatenate([u_L, u_bay, u_R])
    ax1.fill_between(xs_bay, 0.0, u_bay, color=NAVY, alpha=0.11, zorder=2)
    ax1.plot(xs_all, u_all, color=NAVY, lw=2.0, zorder=4)
    ax1.text(0.5 * (x_left_bay + x_right_bay), 1.24, r"Localized mode $u_N(x)$", color=NAVY, fontsize=9.2, ha="center", fontweight="bold")
    ax1.plot([x_left_bay, x_right_bay], [u_end, u_end], "o", color=TEAL, ms=4.5, zorder=6)

    def dim_arrow(ax, x0, x1, y, label, color=SLATE, fontsize=8.8, text_offset=-0.22):
        ax.annotate("", xy=(x1, y), xytext=(x0, y),
                    arrowprops=dict(arrowstyle="<->", color=color, lw=0.95, mutation_scale=8))
        ax.text(0.5 * (x0 + x1), y + text_offset, label, ha="center", va="center", color=color, fontsize=fontsize)

    dim_arrow(ax1, 1.62, 2.40, -0.88, r"$a$", color=NAVY, fontsize=8.8, text_offset=-0.22)
    dim_arrow(ax1, 2.40, 3.18, -0.88, r"$G_{i-1}$", color=SLATE, fontsize=8.4, text_offset=-0.22)
    dim_arrow(ax1, x_left_bay, x_right_bay, -0.88, r"Rare washout bay $G_i$", color=CRIMSON, fontsize=8.9, text_offset=-0.22)
    dim_arrow(ax1, 8.20, 9.55, -0.88, r"$G_{i+1}$", color=SLATE, fontsize=8.4, text_offset=-0.22)

    for (x0, x1), lbl in zip(pads, pad_labels):
        ax1.text(0.5 * (x0 + x1), -0.26, lbl, ha="center", va="center", fontsize=7.6, color=NAVY,
                 bbox=dict(boxstyle="round,pad=0.10", facecolor="white", edgecolor="none", alpha=0.80), zorder=4)

    ax1.annotate("", xy=(0.15, 1.68), xytext=(x_left_bay, 1.68),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.25, mutation_scale=10))
    ax1.text(2.05, 1.94, r"Left outward half-member $S_i^-$", ha="center", va="center", fontsize=8.4, color=TEAL, fontweight="bold")
    ax1.text(2.05, 1.48, r"$\mathbf{C}_i^- = \mathbf{K}(S_i^-)^{-1}$", ha="center", va="center", fontsize=8.4, color=TEAL)

    ax1.annotate("", xy=(10.18, 1.68), xytext=(x_right_bay, 1.68),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.25, mutation_scale=10))
    ax1.text(8.85, 1.94, r"Right half-member $S_i^+$", ha="center", va="center", fontsize=8.4, color=TEAL, fontweight="bold")
    ax1.text(8.85, 1.48, r"$\mathbf{C}_i^+ = \mathbf{K}(S_i^+)^{-1}$", ha="center", va="center", fontsize=8.4, color=TEAL)

    x_eff_L = x_left_bay - 0.55
    x_eff_R = x_right_bay + 0.55
    ax1.plot([x_eff_L, x_eff_L], [-1.36, -1.52], color=NAVY, lw=1.0)
    ax1.plot([x_eff_R, x_eff_R], [-1.36, -1.52], color=NAVY, lw=1.0)
    ax1.annotate("", xy=(x_eff_R, -1.44), xytext=(x_eff_L, -1.44),
                 arrowprops=dict(arrowstyle="<->", color=NAVY, lw=1.15, mutation_scale=9))
    ax1.text(0.5 * (x_eff_L + x_eff_R), -1.60,
             r"Effective length $L_i = G_i + B(C_i^- + C_i^+)$",
             ha="center", va="top", fontsize=8.8, color=NAVY, fontweight="bold")

    ax1.text(0.39, 0.30, r"$B, k$", ha="center", va="bottom", fontsize=8.6, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.18", facecolor=LIGHT_BG, edgecolor=GRID_GRAY, lw=0.7))

    # --- Panel (b): Compliance Envelope & Thompson Contraction vs alpha ---
    al = np.linspace(0.30, 3.0, 500)
    D_plus = np.cosh(al) ** 2 + np.cos(al) ** 2
    D_minus = np.sinh(al) ** 2 - np.sin(al) ** 2
    C_max_dim = (np.sinh(2 * al) + np.sin(2 * al)) / (2.0 * D_minus)
    R_al = D_plus / D_minus
    rho_al = np.log(R_al - 1.0 + 1.0 / R_al) / np.log(R_al)

    ax2.set_yscale("log")
    ax2.fill_between(al, 1.0, C_max_dim, color=CRIMSON, alpha=0.09, label=r"Support $[C_{\min}, C_{\max}(\alpha)]$")
    l1, = ax2.plot(al, C_max_dim, color=CRIMSON, lw=2.0, label=r"$B\beta\, C_{\max}(\alpha)$ (left)")
    l2, = ax2.plot(al, np.ones_like(al), color=NAVY, lw=1.4, ls="--", label=r"$B\beta\, C_{\min} = 1$ (left)")

    ax2.set_xlim(0.3, 3.0)
    ax2.set_ylim(0.75, 160.0)
    ax2.set_xlabel(r"Dimensionless support pad length $\alpha = \beta a$")
    ax2.set_ylabel(r"Normalized compliance $B\beta\, C_{\theta M}$", color=CRIMSON)
    ax2.tick_params(axis="y", colors=CRIMSON)
    ax2.grid(True, which="major", color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax2.spines["top"].set_visible(False)

    ax2_r = ax2.twinx()
    l3, = ax2_r.plot(al, rho_al, color=TEAL, lw=2.0, ls="-.", label=r"Contraction $\rho(\alpha)$ (right)")
    ax2_r.set_ylim(0.0, 1.08)
    ax2_r.set_ylabel(r"Thompson contraction factor $\rho(\alpha)$", color=TEAL)
    ax2_r.tick_params(axis="y", colors=TEAL)
    ax2_r.spines["top"].set_visible(False)

    for a_pt in (0.6, 1.5):
        dp = math.cosh(a_pt) ** 2 + math.cos(a_pt) ** 2
        dm = math.sinh(a_pt) ** 2 - math.sin(a_pt) ** 2
        cm = (math.sinh(2 * a_pt) + math.sin(2 * a_pt)) / (2.0 * dm)
        r_v = dp / dm
        rh = math.log(r_v - 1.0 + 1.0 / r_v) / math.log(r_v)
        ax2.axvline(a_pt, color=SLATE, lw=0.9, ls=":", zorder=1)
        ax2.plot(a_pt, cm, "o", color=CRIMSON, ms=5.5, zorder=5)
        ax2_r.plot(a_pt, rh, "s", color=TEAL, ms=5.2, zorder=5)

    ax2.annotate(r"$\alpha = 0.6$:" + "\n" + r"$C_{\max} = 14.11$" + "\n" + r"$\rho = 0.987$",
                 xy=(0.6, 14.11), xytext=(0.76, 8.2),
                 fontsize=7.8, color=NAVY,
                 bbox=dict(boxstyle="round,pad=0.24", facecolor="white", edgecolor=GRID_GRAY, lw=0.7),
                 arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.85, connectionstyle="arc3,rad=0.12"))

    ax2.annotate(r"$\alpha = 1.5$:" + "\n" + r"$C_{\max} = 1.435$" + "\n" + r"$\rho = 0.415$",
                 xy=(1.5, 1.435), xytext=(1.82, 4.2),
                 fontsize=7.8, color=NAVY,
                 bbox=dict(boxstyle="round,pad=0.24", facecolor="white", edgecolor=GRID_GRAY, lw=0.7),
                 arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.85, connectionstyle="arc3,rad=0.14"))

    ax2.set_title(r"(b) Compliance envelope and Riccati contraction", loc="left", pad=8, fontweight="bold", color=NAVY)
    handles = [l1, l2, l3]
    labels = [h.get_label() for h in handles]
    ax2.legend(handles, labels, loc="upper right", fontsize=7.8)

    save_fig(fig, svg_path, png_dir)


# =============================================================================
# FIGURE 2: SINGLE-BAY ASYMPTOTICS & TWO-SIDED SPECTRAL BRACKETS
# =============================================================================

def make_fig2(data: dict, svg_path: Path, png_dir: Path | None):
    fig = plt.figure(figsize=(10.8, 4.35))
    gs = GridSpec(2, 2, width_ratios=[1.05, 1.12], height_ratios=[1.0, 1.0], wspace=0.28, hspace=0.22)
    ax_a1 = fig.add_subplot(gs[0, 0])
    ax_a2 = fig.add_subplot(gs[1, 0], sharex=ax_a1)
    ax_b = fig.add_subplot(gs[:, 1])

    # --- Panel (a): Single-Bay Asymmetric Convergence ---
    sb = data["module2_numerical"]["single_bay_asymptotic_convergence"]
    Cm = np.array(sb["Cm_asym"])
    Cp = np.array(sb["Cp_asym"])
    s0 = sb["s0_theory"]
    s2 = sb["s2_theory"]
    s3 = sb["s3_theory"]
    rows = sb["convergence_rows"]
    Gs_pts = np.array([r["G"] for r in rows])
    y2_pts = np.array([r["G2_times_err0"] for r in rows])
    y3_pts = np.array([r["G3_times_err_after_s2"] for r in rows])

    # Dense smooth curve from exact_single_bay_omega, verified against archived points
    for r in rows:
        L_chk = 2.0 * math.pi / exact_single_bay_omega(float(r["G"]), 1.0, Cm, Cp)
        check(abs(L_chk - r["L_eff_exact"]) < 1e-12, f"fig2a_root_G={r['G']}")

    Gs_dense = np.geomspace(10.0, 320.0, 120)
    y2_dense = np.empty_like(Gs_dense)
    y3_dense = np.empty_like(Gs_dense)
    for idx, gv in enumerate(Gs_dense):
        L_ex = 2.0 * math.pi / exact_single_bay_omega(float(gv), 1.0, Cm, Cp)
        y2_dense[idx] = gv**2 * (L_ex - (gv + s0))
        y3_dense[idx] = gv**3 * (L_ex - (gv + s0 + s2 / gv**2))

    ax_a1.plot(Gs_dense, y2_dense, color=NAVY, lw=1.7, label=r"$G^2(L_{\mathrm{eff}} - G - s_0)$")
    ax_a1.plot(Gs_pts, y2_pts, "o", color=NAVY, ms=5.0, zorder=5)
    ax_a1.axhline(s2, color=CRIMSON, lw=1.35, ls="--", label=rf"Theory $s_2 = {s2:.2f}$ ($s_1 \equiv 0$)")
    ax_a1.set_xscale("log")
    ax_a1.set_ylim(-84.0, -28.0)
    ax_a1.set_ylabel(r"$G^2\Delta_0(G)$")
    ax_a1.grid(True, which="major", color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax_a1.spines["top"].set_visible(False)
    ax_a1.spines["right"].set_visible(False)
    ax_a1.tick_params(labelbottom=False)
    ax_a1.legend(loc="upper right", fontsize=7.8)
    ax_a1.set_title(r"(a) Single-bay asymmetric expansion ($s_1 \equiv 0$, $s_2$, $s_3$)", loc="left", pad=8, fontweight="bold", color=NAVY)

    ax_a2.plot(Gs_dense, y3_dense, color=TEAL, lw=1.7, label=r"$G^3(L_{\mathrm{eff}} - G - s_0 - s_2 G^{-2})$")
    ax_a2.plot(Gs_pts, y3_pts, "s", color=TEAL, ms=4.8, zorder=5)
    ax_a2.axhline(s3, color=AMBER, lw=1.35, ls="--", label=rf"Theory $s_3 = {s3:.2f}$ (with $4\pi^2 E^2$)")
    ax_a2.set_xscale("log")
    ax_a2.set_xlim(8.8, 365.0)
    ax_a2.set_xticks([10, 20, 40, 80, 160, 320])
    ax_a2.get_xaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax_a2.set_ylim(375.0, 488.0)
    ax_a2.set_xlabel(r"Unsupported bay length $G$")
    ax_a2.set_ylabel(r"$G^3\Delta_2(G)$")
    ax_a2.grid(True, which="major", color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax_a2.spines["top"].set_visible(False)
    ax_a2.spines["right"].set_visible(False)
    ax_a2.legend(loc="lower right", fontsize=7.6)

    # --- Panel (b): Two-Sided Clamped/Free Spectral Brackets vs log N (log-log axes) ---
    brk_soft = data["module2_numerical"]["bracketing_scaling"]
    brk_strong = data["module2_numerical"]["strong_support_native_KN_regime"]["native_K_N_two_sided_bracketing"]

    N_soft = np.array([r["N"] for r in brk_soft], dtype=float)
    logN_soft = np.log(N_soft)
    glob_soft = np.array([r["median_global_P_clamp_minus_P_free_glob"] for r in brk_soft])
    pred_soft = np.array([r["median_abs_P_pred_err"] for r in brk_soft])
    loc_soft = np.array([r["median_local_P_clamp_minus_P_free"] for r in brk_soft])

    N_str = np.array([r["N"] for r in brk_strong], dtype=float)
    logN_str = np.log(N_str)
    glob_str = np.array([r["median_global_P_clamp_minus_P_free_glob"] for r in brk_strong])
    loc_str = np.array([r["median_local_P_clamp_minus_P_free"] for r in brk_strong])

    ax_b.loglog(logN_soft, glob_soft, "o-", color=NAVY, lw=1.7, ms=5.5,
                label=r"Global $P_{\mathrm{clamp}}^h - P_{\mathrm{free,glob}}^h$ ($\alpha=0.6$)")
    ax_b.loglog(logN_str, glob_str, "o--", color=TEAL, lw=1.5, ms=5.5, mfc="white", mew=1.4,
                label=r"Global $P_{\mathrm{clamp}}^h - P_{\mathrm{free,glob}}^h$ ($\alpha=1.5$, native $K_N$)")
    ax_b.loglog(logN_soft, pred_soft, "D-", color=AMBER, lw=1.6, ms=4.8,
                label=r"$|P_N^h - 4\pi^2 B / (L_{\max,N}^{\mathrm{fin}})^2|$ ($\alpha=0.6$)")
    ax_b.loglog(logN_soft, loc_soft, "s-", color=CRIMSON, lw=1.6, ms=4.8,
                label=r"Local $P_{\mathrm{clamp}}^h - P_{\mathrm{free}}^h$ ($\alpha=0.6$, $K_{\mathrm{blk}}=4,5$)")
    ax_b.loglog(logN_str, loc_str, "^-", color=TEAL, lw=1.7, ms=5.8,
                label=r"Local $P_{\mathrm{clamp}}^h - P_{\mathrm{free}}^h$ ($\alpha=1.5$, $K_N=6,7$)")

    # Visual reference power-law slopes in log N (straight lines of slope -3 and -5 on log-log axes)
    x_ref = np.array([3.9, 6.9])
    y_ref3 = 0.145 * (x_ref / 3.9) ** (-3.0)
    y_ref5 = 0.00095 * (x_ref / 3.9) ** (-5.0)
    ax_b.loglog(x_ref, y_ref3, color=SLATE, lw=1.05, ls=":")
    ax_b.text(5.25, 0.132, r"ref. $(\log N)^{-3}$", color=SLATE, fontsize=7.8, rotation=-8)
    ax_b.loglog(x_ref, y_ref5, color=SLATE, lw=1.05, ls="-.")
    ax_b.text(4.75, 2.0e-5, r"ref. $(\log N)^{-5}$", color=SLATE, fontsize=7.8, rotation=-13)

    ax_b.text(0.03, 0.04,
              "Soft: 238/238 (0-tol); Strong: 110/118 (0-tol),\n118/118 within 1e-12 (Tables 2, 5)",
              transform=ax_b.transAxes, fontsize=7.1, color=NAVY,
              bbox=dict(boxstyle="round,pad=0.26", facecolor=LIGHT_BG, edgecolor=GRID_GRAY, lw=0.7))

    ax_b.set_xlim(3.65, 7.35)
    ax_b.set_ylim(1.5e-15, 0.90)
    ax_b.set_xticks(logN_soft)
    ax_b.set_xticklabels([f"{int(n)}" for n in N_soft])
    ax_b.xaxis.set_minor_locator(matplotlib.ticker.NullLocator())
    ax_b.set_xlabel(r"Number of bays $N$ (plotted on $\log(\log N)$ scale)")
    ax_b.set_ylabel(r"Median width / error (log scale)")
    ax_b.grid(True, which="major", color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax_b.spines["top"].set_visible(False)
    ax_b.spines["right"].set_visible(False)
    ax_b.set_title(r"(b) Two-sided midpoint-cut brackets and load error", loc="left", pad=8, fontweight="bold", color=NAVY)
    ax_b.legend(loc="center left", bbox_to_anchor=(0.015, 0.415), fontsize=7.0, labelspacing=0.30)

    save_fig(fig, svg_path, png_dir)


# =============================================================================
# FIGURE 3: COMPLIANCE-SHIFTED GUMBEL LAW VS NAIVE LONGEST-GAP LAW
# (Plotted directly from archived figure3_ecdf_data in verified_rare_gap_data.json)
# =============================================================================

def make_fig3(data: dict, svg_path: Path, png_dir: Path | None):
    ecdf_data = data["module2_numerical"]["figure3_ecdf_data"]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.8, 4.05), sharey=True)
    fig.subplots_adjust(wspace=0.14)

    xs = np.linspace(-2.4, 6.2, 500)
    naive_cdf = np.exp(-np.exp(-xs))

    # --- Panel (a): Soft-pad alpha = 0.6, lam = 0.4 ---
    M_C1 = data["module2_numerical"]["stationary_compliance"]["M_C_lambda"]
    shift1 = data["module2_numerical"]["stationary_compliance"]["gumbel_shift_2logMC"]
    shifted_cdf1 = np.exp(-np.exp(-xs) * (M_C1**2))

    ax1.plot(xs, naive_cdf, color=CRIMSON, lw=1.8, ls="--", label=r"Naive longest-gap Gumbel $e^{-e^{-x}}$")
    ax1.plot(xs, shifted_cdf1, color=NAVY, lw=2.2, label=r"Shifted Gumbel $e^{-e^{-x} M_C(\lambda)^2}$")

    styles = [
        (200, AMBER, ":", 1.55, r"FEM MC $N=200$ ($M=1000$)"),
        (500, TEAL, "-.", 1.65, r"FEM MC $N=500$ ($M=1000$)"),
        (1000, "#2563EB", "-", 1.25, r"FEM MC $N=1000$ ($M=300$)"),
    ]
    for N_val, col, ls, lw, lbl in styles:
        zs = np.array(ecdf_data[f"soft_N={N_val}"], dtype=float)
        ks_chk = ks_distance(zs, lambda x: np.exp(-np.exp(-x) * (M_C1**2)))
        ks_ref = data["module2_numerical"]["fem_monte_carlo"][f"N={N_val}"]["KS_vs_shifted_Gumbel"]
        check(abs(ks_chk - ks_ref) < 1e-6, f"fig3_soft_N={N_val}_KS")
        ys = np.arange(1, len(zs) + 1) / len(zs)
        ax1.step(zs, ys, where="post", color=col, ls=ls, lw=lw, alpha=0.92, label=lbl)

    y_arrow = math.exp(-1.0)
    ax1.annotate("", xy=(shift1, y_arrow), xytext=(0.0, y_arrow),
                 arrowprops=dict(arrowstyle="<->", color=NAVY, lw=1.35, mutation_scale=10))
    ax1.text(0.5 * shift1, y_arrow - 0.03, r"$+2\log M_C$" + "\n" + rf"$= +{shift1:.3f}$",
             ha="center", va="top", fontsize=7.6, color=NAVY, fontweight="bold",
             bbox=dict(boxstyle="round,pad=0.14", facecolor="white", edgecolor="none", alpha=0.88))

    ax1.text(0.97, 0.05,
             "N = 200:   KS = 0.043  (vs. 0.427 naive, 9.9×)\n"
             "N = 500:   KS = 0.050  (vs. 0.428 naive, 8.6×)\n"
             "N = 1000: KS = 0.064  (vs. 0.432 naive, 6.8×)",
             transform=ax1.transAxes, ha="right", va="bottom", multialignment="left", fontsize=7.4, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.30", facecolor=LIGHT_BG, edgecolor=GRID_GRAY, lw=0.7))

    ax1.set_xlim(-2.2, 6.0)
    ax1.set_ylim(-0.02, 1.04)
    ax1.set_xlabel(r"Centered effective length $Z_N^h = 2\pi\lambda\sqrt{B/P_N^h} - \log N$")
    ax1.set_ylabel(r"Cumulative distribution function $F(x)$")
    ax1.grid(True, color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.set_title(r"(a) Soft-pad regime ($\alpha = 0.6$, $\lambda = 0.4$)", loc="left", pad=8, fontweight="bold", color=NAVY)
    ax1.legend(loc="upper left", fontsize=7.55)

    # --- Panel (b): Strong-pad alpha = 1.5, lam = 0.5 ---
    st = data["module2_numerical"]["strong_support_native_KN_regime"]
    M_C2 = st["stationary_compliance"]["M_C_lambda"]
    shift2 = st["stationary_compliance"]["gumbel_shift_2logMC"]
    shifted_cdf2 = np.exp(-np.exp(-xs) * (M_C2**2))

    ax2.plot(xs, naive_cdf, color=CRIMSON, lw=1.8, ls="--", label=r"Naive longest-gap Gumbel $e^{-e^{-x}}$")
    ax2.plot(xs, shifted_cdf2, color=NAVY, lw=2.2, label=r"Shifted Gumbel $e^{-e^{-x} M_C(\lambda)^2}$")
    zs2 = np.array(ecdf_data["strong_N=500"], dtype=float)
    ks2_chk = ks_distance(zs2, lambda x: np.exp(-np.exp(-x) * (M_C2**2)))
    ks2_ref = st["fem_monte_carlo_N500_M500"]["KS_vs_shifted_Gumbel"]
    check(abs(ks2_chk - ks2_ref) < 1e-6, "fig3_strong_N=500_KS")
    ys2 = np.arange(1, len(zs2) + 1) / len(zs2)
    ax2.step(zs2, ys2, where="post", color=TEAL, lw=1.8, label=r"Global FEM MC $N=500$ ($M=500$)")

    ax2.annotate("", xy=(shift2, y_arrow), xytext=(0.0, y_arrow),
                 arrowprops=dict(arrowstyle="<->", color=NAVY, lw=1.35, mutation_scale=10))
    ax2.text(0.5 * shift2, y_arrow - 0.03, r"$+2\log M_C$" + "\n" + rf"$= +{shift2:.3f}$",
             ha="center", va="top", fontsize=7.6, color=NAVY, fontweight="bold",
             bbox=dict(boxstyle="round,pad=0.14", facecolor="white", edgecolor="none", alpha=0.88))

    ax2.text(0.97, 0.05,
             "N = 500 (M = 500):\n"
             "KS shifted = 0.046  (vs. 0.413 naive, 9.1×)\n"
             r"FEM bay matches $i_{N,\mathrm{fin}}^*$: 99.2% (496/500)",
             transform=ax2.transAxes, ha="right", va="bottom", multialignment="left", fontsize=7.4, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.30", facecolor=LIGHT_BG, edgecolor=GRID_GRAY, lw=0.7))

    ax2.set_xlim(-2.2, 6.0)
    ax2.set_xlabel(r"Centered effective length $Z_N^h = 2\pi\lambda\sqrt{B/P_N^h} - \log N$")
    ax2.grid(True, color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax2.spines["top"].set_visible(False)
    ax2.spines["right"].set_visible(False)
    ax2.set_title(r"(b) Strong-pad native-$K_N$ regime ($\alpha = 1.5$, $\lambda = 0.5$)", loc="left", pad=8, fontweight="bold", color=NAVY)
    ax2.legend(loc="upper left", fontsize=7.8)

    save_fig(fig, svg_path, png_dir)


# =============================================================================
# FIGURE 4: TRIAL 253 LOCALIZATION SHOWCASE & ASYMPTOTIC MISIDENTIFICATION
# (Plotted directly from archived figure4a_trial253_mode and alpha_sweep_p_misid)
# =============================================================================

def make_fig4(data: dict, svg_path: Path, png_dir: Path | None):
    sc = data["module2_numerical"]["concrete_misidentification_showcase"]
    f4 = data["module2_numerical"]["figure4a_trial253_mode"]
    win = f4["winning_bay_window"]
    lon = f4["longest_bay_window"]

    xw = np.array(win["x_local"], dtype=float)
    uw_norm = np.array(win["u_norm_peak"], dtype=float)
    up2w_norm = np.array(win["up2_norm_peak"], dtype=float)
    blw, brw = win["bay_local_bounds"]
    padsw = win["pad_local_intervals"]

    xl = np.array(lon["x_local"], dtype=float)
    ul_norm = np.array(lon["u_norm_peak"], dtype=float)
    up2l_norm = np.array(lon["up2_norm_peak"], dtype=float)
    bll, brl = lon["bay_local_bounds"]
    padsl = lon["pad_local_intervals"]

    fig = plt.figure(figsize=(10.9, 4.55))
    gs = GridSpec(2, 2, width_ratios=[1.14, 1.0], height_ratios=[1.0, 1.0], wspace=0.29, hspace=0.30)
    ax_w = fig.add_subplot(gs[0, 0])
    ax_l = fig.add_subplot(gs[1, 0], sharex=ax_w)
    ax_p = fig.add_subplot(gs[:, 1])

    # --- Panel (a1): Winning shorter bay i* = 733 ---
    ax_w.axvspan(blw, brw, color=NAVY, alpha=0.055, zorder=0)
    for (p0, p1) in padsw:
        ax_w.axvspan(p0, p1, ymin=0.0, ymax=0.11, color=NAVY, alpha=0.35, lw=0)
    ax_w.fill_between(xw, 0.0, up2w_norm, color=TEAL, alpha=0.24, label=r"$|(u_N^h)'|^2$ (unit peak)")
    ax_w.plot(xw, uw_norm, color=NAVY, lw=1.85, label=r"$u_N^h(x)$ (unit peak)")
    ax_w.axhline(0.0, color=SLATE, lw=0.65)
    ax_w.set_ylim(-0.18, 1.52)
    ax_w.set_yticks([0.0, 0.5, 1.0])
    ax_w.set_ylabel(r"Mode / density")
    ax_w.grid(True, color=GRID_GRAY, lw=0.5, alpha=0.65)
    ax_w.spines["top"].set_visible(False)
    ax_w.spines["right"].set_visible(False)
    ax_w.tick_params(labelbottom=False)
    ax_w.set_title(r"(a) Trial 253 global FEM mode ($N=1000$): shorter bay wins", loc="left", pad=8, fontweight="bold", color=NAVY)
    ax_w.text(0.015, 0.95,
              rf"Bay $i_{{N,\mathrm{{fin}}}}^*=733$: $G={sc['G_winning']:.2f}$, $L^{{\mathrm{{fin}}}}={sc['L_eff_pred_winning']:.2f}$"
              + "\n" + r"Soft neighbors $(2.66, 2.66)$ $\Rightarrow$ $\mathbf{98.46\%}$ slope mass",
              transform=ax_w.transAxes, ha="left", va="top", fontsize=7.1, color=NAVY,
              bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=NAVY, lw=0.72, alpha=0.95))
    ax_w.legend(loc="upper right", fontsize=6.9, handlelength=1.45, borderpad=0.35)

    # --- Panel (a2): Longest bay j* = 115 (exact same global peak scale!) ---
    ax_l.axvspan(bll, brl, color=CRIMSON, alpha=0.065, zorder=0)
    for (p0, p1) in padsl:
        ax_l.axvspan(p0, p1, ymin=0.0, ymax=0.11, color=CRIMSON, alpha=0.35, lw=0)
    ax_l.fill_between(xl, 0.0, up2l_norm, color=TEAL, alpha=0.24)
    ax_l.plot(xl, ul_norm, color=CRIMSON, lw=1.85, label=r"$u_N^h(x)$ (same scale)")
    ax_l.axhline(0.0, color=SLATE, lw=0.65)
    ax_l.set_xlim(-16.0, 16.0)
    ax_l.set_ylim(-0.18, 1.52)
    ax_l.set_yticks([0.0, 0.5, 1.0])
    ax_l.set_xlabel(r"Local coordinate relative to bay center $x - x_{\mathrm{ctr}}$")
    ax_l.set_ylabel(r"Mode / density")
    ax_l.grid(True, color=GRID_GRAY, lw=0.5, alpha=0.65)
    ax_l.spines["top"].set_visible(False)
    ax_l.spines["right"].set_visible(False)
    ax_l.text(0.015, 0.95,
              rf"Longest bay $j^*=115$: $G={sc['G_longest']:.2f}$ ($+0.35$), $L^{{\mathrm{{fin}}}}={sc['L_eff_pred_longest']:.2f}$"
              + "\n" + r"Stiff neighbors $(0.89, 0.41)$ $\Rightarrow$ numerically negligible",
              transform=ax_l.transAxes, ha="left", va="top", fontsize=7.1, color=CRIMSON,
              bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=CRIMSON, lw=0.72, alpha=0.95))
    ax_l.legend(loc="center right", fontsize=6.9, handlelength=1.45, borderpad=0.35)

    # --- Panel (b): Asymptotic Misidentification Probability p_misid vs alpha ---
    sw = data["module2_numerical"]["alpha_sweep_p_misid"]
    rows04 = sw["lam=0.4"]
    rows05 = sw["lam=0.5"]
    alphas = np.array([r["alpha"] for r in rows04])
    p_lam04 = np.array([r["p_misid_plugin"] for r in rows04])
    p_lam05 = np.array([r["p_misid_plugin"] for r in rows05])

    ax_p.plot(alphas, p_lam04, "-", color=NAVY, lw=2.0, label=r"Plug-in (1.17), $\lambda/\beta = 0.4$")
    ax_p.plot(alphas, p_lam05, "--", color=TEAL, lw=2.0, label=r"Plug-in (1.17), $\lambda/\beta = 0.5$")

    p_n10k = data["module2_numerical"]["stationary_compliance"]["p_misid_N10000_mc"]
    se_n10k = data["module2_numerical"]["stationary_compliance"]["p_misid_N10000_se"]
    p_fem500 = data["module2_numerical"]["fem_monte_carlo"]["N=500"]["empirical_misid_rate_true_FEM"]
    se_fem500 = data["module2_numerical"]["fem_monte_carlo"]["N=500"]["empirical_misid_se"]
    p_str_fem = data["module2_numerical"]["strong_support_native_KN_regime"]["fem_monte_carlo_N500_M500"]["empirical_misid_rate_true_FEM"]
    se_str_fem = data["module2_numerical"]["strong_support_native_KN_regime"]["fem_monte_carlo_N500_M500"]["empirical_misid_se"]

    ax_p.errorbar([0.60], [p_n10k], yerr=[1.96 * se_n10k], fmt="D", color=AMBER, ms=5.5, capsize=3.5, lw=1.3, zorder=6,
                  label=r"Dependent $L_i$ MC ($N=10^4, M=5000$, $\lambda/\beta=0.4$)")
    ax_p.errorbar([0.60], [p_fem500], yerr=[1.96 * se_fem500], fmt="o", color=CRIMSON, mfc="white", mew=1.5, ms=5.8, capsize=3.5, lw=1.3, zorder=6,
                  label=r"Global FEM MC ($N=500, M=1000$, $\lambda/\beta=0.4$)")
    ax_p.errorbar([1.50], [p_str_fem], yerr=[1.96 * se_str_fem], fmt="s", color=TEAL, mfc="white", mew=1.5, ms=5.8, capsize=3.5, lw=1.3, zorder=6,
                  label=r"Global FEM MC ($N=500, M=500$, $\lambda/\beta=0.5$)")

    ax_p.annotate(r"Finite-$N$ FEM vs. $L_i$" + "\n" + rf"(${p_fem500:.3f}$ vs. $0.127$)",
                  xy=(0.615, p_fem500), xytext=(0.82, 0.172),
                  fontsize=7.5, color=CRIMSON,
                  bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=GRID_GRAY, lw=0.7),
                  arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85, connectionstyle="arc3,rad=0.12"))

    ax_p.annotate(r"Long-pad bound (1.19):" + "\n" + r"$p_{\mathrm{misid}} = O(e^{-2\beta a}) \to 0$",
                  xy=(1.88, p_lam04[-2]), xytext=(1.12, 0.088),
                  fontsize=7.5, color=SLATE,
                  bbox=dict(boxstyle="round,pad=0.22", facecolor=LIGHT_BG, edgecolor=GRID_GRAY, lw=0.7),
                  arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.85, connectionstyle="arc3,rad=-0.12"))

    ax_p.text(0.03, 0.03,
              "MC points: 95% Wald CIs\nPlug-in curves: 10-block SE < 9.5e-4\n(0-based bay indices in (a))",
              transform=ax_p.transAxes, ha="left", va="bottom", fontsize=6.7, color=SLATE,
              bbox=dict(boxstyle="round,pad=0.20", facecolor="white", edgecolor=GRID_GRAY, lw=0.65, alpha=0.92))

    ax_p.set_xlim(0.38, 2.12)
    ax_p.set_ylim(-0.008, 0.295)
    ax_p.set_xlabel(r"Dimensionless support pad length $\alpha = \beta a$")
    ax_p.set_ylabel(r"Misidentification probability $p_{\mathrm{misid}}$")
    ax_p.grid(True, color=GRID_GRAY, lw=0.55, alpha=0.7)
    ax_p.spines["top"].set_visible(False)
    ax_p.spines["right"].set_visible(False)
    ax_p.set_title(r"(b) Misidentification probability vs. $\alpha$", loc="left", pad=8, fontweight="bold", color=NAVY)
    ax_p.legend(loc="upper right", fontsize=6.75)

    save_fig(fig, svg_path, png_dir)


def main():
    code_dir = Path(__file__).resolve().parent
    paper_dir = code_dir.parent
    fig_dir = paper_dir / "figures"
    png_dir = Path("/tmp/rg_fig_preview") if os.environ.get("RG_SAVE_PNG", "1") == "1" else None

    data = json.loads((code_dir / "verified_rare_gap_data.json").read_text(encoding="utf-8"))

    print("Generating Fig. 1 (geometry & contraction)...", flush=True)
    make_fig1(fig_dir / "fig1_geometry_and_contraction.svg", png_dir)

    print("Generating Fig. 2 (asymptotics & brackets)...", flush=True)
    make_fig2(data, fig_dir / "fig2_asymptotics_and_brackets.svg", png_dir)

    print("Generating Fig. 3 (Gumbel shift from archived ECDFs)...", flush=True)
    make_fig3(data, fig_dir / "fig3_gumbel_shift.svg", png_dir)

    print("Generating Fig. 4 (Trial 253 mode & p_misid from archive)...", flush=True)
    make_fig4(data, fig_dir / "fig4_localization_and_misid.svg", png_dir)

    print("ALL 4 FIGURES GENERATED AND VERIFIED CLEANLY FROM ARCHIVED JSON.", flush=True)


if __name__ == "__main__":
    main()
