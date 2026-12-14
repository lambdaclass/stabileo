#!/usr/bin/env python3
"""
Publication-Grade Figure Generator (JMPS) — Flagship B (Version 4.1)
"When Does Optimizing Excitation Commute With the Rigid-Plastic Limit?
 Continuum Acoustic Radiation, Sharp Commutation Thresholds, and Frequency-Domain Duality"

ZERO-SOLVE PLOTTING SCRIPT:
Generates all 5 publication-grade 2-panel figures (300 DPI PNG + vector PDF) reading all
optimization, QP, VI, and PDE datasets directly from the verified archive `flagship_b_data.json`,
and evaluating only the closed-form scalar spectral formula (20)-(21) (`M_eff_inf`) on fine plotting
grids plus PCHIP curve interpolants for visual smoothness. Zero QP, VI, PDE, or L-BFGS-B solves.

Run from workspace root:
    OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 uv run --with numpy --with scipy --with matplotlib \
        python3 papers/tier-b/02-continuum-rigid-plastic-commutation/code/generate_figures.py
"""

import argparse
import json
import math
import os
import time
import numpy as np
from scipy.interpolate import PchipInterpolator

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.ticker import NullFormatter, ScalarFormatter

# =============================================================================
# PATHS & JMPS PUBLICATION STYLE CONFIGURATION
# =============================================================================

CODE_DIR = os.path.dirname(os.path.abspath(__file__))
PAPER_DIR = os.path.dirname(CODE_DIR)
FIG_DIR = os.path.join(PAPER_DIR, "figures")
DATA_PATH = os.path.join(CODE_DIR, "flagship_b_data.json")

# Colorblind-safe, high-contrast scientific palette (JMPS print & screen friendly)
NAVY = "#1B365D"      # Primary continuum / stationary contact candidate
CRIMSON = "#C0392B"   # Rigid-plastic ceiling / highlight
TEAL = "#00796B"      # Theorem 2 comb bound / recovery / RP zone
AMBER = "#D97706"     # Theorem 1A spectral bound / tricritical / residual window
PLUM = "#6A3D9A"      # Symmetric / detuned / secondary branch
STEEL = "#3B7EA1"     # Secondary continuum / finite-G reference
SLATE = "#4A5568"     # Neutral reference / guidelines
LIGHT_GRAY = "#CBD5E0"


def apply_jmps_style():
    plt.rcParams.update({
        "font.family": "serif",
        "font.serif": ["STIXGeneral", "DejaVu Serif"],
        "mathtext.fontset": "stix",
        "font.size": 10.0,
        "axes.labelsize": 10.5,
        "axes.titlesize": 10.6,
        "axes.titleweight": "normal",
        "axes.linewidth": 0.85,
        "axes.edgecolor": "#2D3748",
        "axes.grid": True,
        "grid.color": "#CBD5E0",
        "grid.alpha": 0.45,
        "grid.linewidth": 0.55,
        "xtick.labelsize": 9.2,
        "ytick.labelsize": 9.2,
        "xtick.direction": "in",
        "ytick.direction": "in",
        "xtick.major.size": 4.0,
        "ytick.major.size": 4.0,
        "xtick.minor.size": 2.2,
        "ytick.minor.size": 2.2,
        "xtick.top": True,
        "ytick.right": True,
        "legend.fontsize": 8.0,
        "legend.frameon": True,
        "legend.framealpha": 0.94,
        "legend.edgecolor": "#CBD5E0",
        "legend.fancybox": False,
        "lines.linewidth": 1.85,
        "lines.markersize": 5.2,
        "savefig.dpi": 300,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    })


def save_figure(fig, basename):
    os.makedirs(FIG_DIR, exist_ok=True)
    png_path = os.path.join(FIG_DIR, f"{basename}.png")
    pdf_path = os.path.join(FIG_DIR, f"{basename}.pdf")
    fig.savefig(png_path, dpi=300, bbox_inches="tight", pad_inches=0.07)
    fig.savefig(pdf_path, bbox_inches="tight", pad_inches=0.07)
    plt.close(fig)
    print(f"  Saved {basename}.png and .pdf")
    return png_path, pdf_path


def add_panel_label(ax, label, x=-0.11, y=1.045):
    ax.text(
        x, y, label, transform=ax.transAxes,
        fontsize=12.0, fontweight="bold", va="bottom", ha="left",
        color="#1A202C",
    )


# =============================================================================
# EXACT CLOSED-FORM ELEMENTARY SPECTRAL EVALUATORS (THEOREM 1A)
# =============================================================================

def M_eff_inf(alpha, theta):
    t = np.asarray(theta, dtype=np.float64)
    out = np.empty_like(t)
    small = np.abs(t) < 1e-7
    out[small] = (1.0 - alpha) * (1.0 + (alpha ** 2) * (t[small] ** 2))
    ts = t[~small]
    s1 = np.sin(ts * (1.0 - alpha))
    c0 = np.cos(ts * alpha)
    num = (s1 / ts) ** 2
    den = (
        (s1 ** 2) * (0.5 * alpha - np.sin(2.0 * ts * alpha) / (4.0 * ts))
        + (c0 ** 2) * (0.5 * (1.0 - alpha) + np.sin(2.0 * ts * (1.0 - alpha)) / (4.0 * ts))
    )
    nodal = (s1 ** 2 + c0 ** 2) < 1e-28
    res = np.empty_like(ts)
    res[~nodal] = num[~nodal] / den[~nodal]
    if np.any(nodal):
        # Exact Eq. (21) simultaneous-zero branch: ((1 - alpha) / alpha) * (2 / theta^2)
        res[nodal] = ((1.0 - alpha) / alpha) * (2.0 / (ts[nodal] ** 2))
    out[~small] = res
    return out


def compute_exact_LB_inf(alpha, beta, th_grid):
    xi = th_grid / (0.5 * np.pi)
    m = M_eff_inf(alpha, th_grid)
    val = 8.0 * (1.0 + (beta * xi) ** 2) / m
    idx = int(np.argmin(val))
    return float(val[idx]), float(xi[idx])


def find_beta_c_spec_fast(alpha, th_grid):
    rp = 8.0 / (1.0 - alpha)
    m = M_eff_inf(alpha, th_grid)
    xi = th_grid / (0.5 * np.pi)
    mask = xi > 1e-6
    req = (rp * m[mask] / 8.0 - 1.0) / (xi[mask] ** 2)
    b2 = max(0.0, float(np.max(req)))
    return math.sqrt(b2)


# =============================================================================
# FIGURE 1: CONTINUUM COMMUTATION PHASE DIAGRAM & ALPHA=0.80 SLICE
# =============================================================================

def make_fig1(data):
    print("Generating Figure 1: Continuum Commutation Phase Diagram...")
    pd = data["module2_Ginf_radiation"]["phase_diagram"]
    ac = data["module2_Ginf_radiation"]["alpha_crit"]
    m1 = data["module1_spectral"]
    b_slice = data["module2_Ginf_radiation"]["beta_slice_alpha08_M512"]
    adv = data["module3_adversarial_and_conv"]["adversarial_beta_switch"]

    alpha_tri = m1["alpha_tri"]
    beta_tri = m1["beta_tri"]
    alpha_M1 = ac["M1"]
    alpha_cand = ac["cont_multi"]

    # Dense exact analytical curves for proved spectral and comb bounds
    th_grid = np.linspace(0.0, 3.0 * np.pi, 30001)
    a_dense = np.linspace(0.005, 0.955, 240)
    bc_spec_dense = np.array([find_beta_c_spec_fast(a, th_grid) for a in a_dense])
    bc_comb_dense = np.sqrt(np.maximum(0.0, 8.0 / ((np.pi ** 2) * (1.0 - a_dense)) - 1.0))

    # Extract archived JSON stationary-contact candidate crossings
    a_pd = np.array([r["alpha"] for r in pd])
    bc_cand_pd = np.array([r["beta_c_cont"] for r in pd])
    row_08 = [r for r in pd if abs(r["alpha"] - 0.80) < 1e-6][0]
    bc_cand_08 = row_08["beta_c_cont"]
    bc_comb_08 = row_08["beta_c_comb"]
    bc_spec_08 = row_08["beta_c_spec"]

    mask_pos = a_pd >= alpha_cand - 1e-12
    pchip_cand = PchipInterpolator(a_pd[mask_pos], bc_cand_pd[mask_pos])
    bc_cand_dense = np.where(
        a_dense > alpha_cand,
        np.maximum(0.0, pchip_cand(np.clip(a_dense, alpha_cand, 0.99))),
        0.0,
    )
    bc_cand_dense = np.minimum(bc_cand_dense, bc_comb_dense)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.80), gridspec_kw={"wspace": 0.25})

    # -------------------------------------------------------------------------
    # PANEL (a): Master (alpha, beta) Geometric Phase Diagram
    # -------------------------------------------------------------------------
    y_max_a = 4.15
    x_max_a = 0.96

    # Shaded regions (honestly separated by evidentiary status!)
    ax1.fill_between(a_dense, bc_comb_dense, y_max_a, color="#E6F4F1", alpha=0.88, zorder=0)
    ax1.fill_between(a_dense, bc_cand_dense, bc_comb_dense, color="#FDE68A", alpha=0.82, zorder=1)
    ax1.fill_between(a_dense, 0.0, bc_cand_dense, color="#FDE8E8", alpha=0.72, zorder=0)

    ax1.axvline(alpha_M1, color=SLATE, ls="--", lw=1.10, alpha=0.85, zorder=2)
    ax1.axvline(alpha_cand, color=NAVY, ls=":", lw=1.20, alpha=0.75, zorder=2)
    ax1.axvline(0.80, color="#718096", ls="-.", lw=0.95, alpha=0.65, zorder=2)

    a_tan = np.linspace(0.0, 0.65, 80)
    ax1.plot(a_tan, 0.5 * np.pi * a_tan, color="#A0AEC0", ls=":", lw=1.0, zorder=2)

    l_spec, = ax1.plot(
        a_dense, bc_spec_dense, color=AMBER, ls="--", lw=1.7,
        label=r"Proved spectral LB $\beta_c^{\mathrm{spec}}$ (Thm. 1A, all $\sigma_y^-$)", zorder=4,
    )
    l_comb, = ax1.plot(
        a_dense, bc_comb_dense, color=TEAL, ls="-", lw=1.7,
        label=r"Proved comb LB $\beta_c^{\mathrm{comb}}$ (Thm. 2, $T,T_p=o(\sqrt{\kappa})$)", zorder=5,
    )
    l_cand, = ax1.plot(
        a_dense, bc_cand_dense, color=NAVY, ls="-", lw=2.2,
        label=r"Reduced overlay $\beta_c^{\mathrm{cand}}$ (not proved PDE)", zorder=6,
    )

    mask_pd_plot = (a_pd >= alpha_cand) & (a_pd <= 0.955)
    ax1.scatter(a_pd[mask_pd_plot], bc_cand_pd[mask_pd_plot], s=18, color=NAVY,
                edgecolors="white", linewidths=0.4, zorder=7)
    ax1.scatter([alpha_tri], [beta_tri], s=58, marker="*", color=CRIMSON,
                edgecolors="#1A202C", linewidths=0.55, zorder=9)
    ax1.scatter([0.80], [bc_cand_08], s=38, color=NAVY, edgecolors="white", linewidths=0.8, zorder=8)

    # Region titles (accurately distinguishing proved sufficient PDE regimes vs unresolved PDE region)
    ax1.text(0.715, 3.82, "Proved Sufficient PDE\nCommutation Regimes",
             fontsize=8.0, fontweight="bold", color="#0F5132", ha="center", va="top")
    ax1.text(0.715, 3.30, r"$\Lambda_{\mathrm{EP}} \to \Lambda_{\mathrm{RP}}(\alpha) = \frac{8\gamma_M\sigma_y^+}{1-\alpha}$"
             + "\n" + r"(Thm. 1A: $\beta \geq \beta_c^{\mathrm{spec}}$, all $\sigma_y^-$;"
             + "\n" + r"Thm. 2: $\beta \geq \beta_c^{\mathrm{comb}}$, $T,T_p=o(\sqrt{\kappa})$)",
             fontsize=7.25, color="#0F5132", ha="center", va="top")

    ax1.text(0.67, 0.48, "Unresolved PDE Region\n" + r"(below proved $\beta_c^{\mathrm{comb}},\,\beta_c^{\mathrm{spec}}$)",
             fontsize=8.1, fontweight="bold", color="#9B1C1C", ha="center", va="center")
    ax1.text(0.67, 0.13, r"Reduced overlay $<\Lambda_{\mathrm{RP}}$ for $\beta < \beta_c^{\mathrm{cand}}$ (PDE open)",
             fontsize=7.2, color="#9B1C1C", ha="center", va="center")

    # Tricritical callout placed clearly in open space left of alpha = 0.80 line
    ax1.annotate(
        r"Tricritical (Prop. 1.1)" + "\n" + r"$(0.3873, 0.6083)$",
        xy=(alpha_tri, beta_tri), xytext=(0.485, 1.50),
        fontsize=7.8, color="#1A202C", ha="left",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0, connectionstyle="arc3,rad=-0.14"),
        bbox=dict(boxstyle="round,pad=0.20", fc="white", ec=LIGHT_GRAY, alpha=0.96),
        zorder=10,
    )
    ax1.annotate(
        r"Slice (b): $\alpha = 0.80$",
        xy=(0.80, bc_cand_08), xytext=(0.625, 2.40),
        fontsize=8.0, color=SLATE, ha="center",
        arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=10,
    )

    # Enlarged, de-cluttered zoomed inset in empty upper-left teal region
    axins1 = ax1.inset_axes([0.055, 0.345, 0.430, 0.355])
    a_z = a_dense[(a_dense >= 0.12) & (a_dense <= 0.46)]
    s_z = bc_spec_dense[(a_dense >= 0.12) & (a_dense <= 0.46)]
    c_z = bc_comb_dense[(a_dense >= 0.12) & (a_dense <= 0.46)]
    f_z = bc_cand_dense[(a_dense >= 0.12) & (a_dense <= 0.46)]

    axins1.fill_between(a_z, c_z, 0.78, color="#E6F4F1", alpha=0.96, zorder=0)
    axins1.fill_between(a_z, f_z, c_z, color="#FDE68A", alpha=0.95, zorder=1)
    axins1.fill_between(a_z, 0.0, f_z, color="#FDE8E8", alpha=0.90, zorder=0)
    axins1.axvline(alpha_M1, color=SLATE, ls="--", lw=1.0, zorder=2)
    axins1.axvline(alpha_cand, color=NAVY, ls=":", lw=1.15, zorder=2)
    axins1.plot(a_z, 0.5 * np.pi * a_z, color="#A0AEC0", ls=":", lw=0.9, zorder=2)
    axins1.plot(a_z, s_z, color=AMBER, ls="--", lw=1.5, zorder=4)
    axins1.plot(a_z, c_z, color=TEAL, ls="-", lw=1.5, zorder=5)
    axins1.plot(a_z, f_z, color=NAVY, ls="-", lw=1.9, zorder=6)
    axins1.scatter([alpha_tri], [beta_tri], s=46, marker="*", color=CRIMSON, edgecolors="#1A202C", lw=0.45, zorder=9)

    axins1.annotate(
        "", xy=(alpha_cand, 0.075), xytext=(alpha_M1, 0.075),
        arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.2), zorder=10,
    )
    axins1.text(0.219, 0.195, "+31.7%", fontsize=7.6, fontweight="bold", color=CRIMSON, ha="center",
                bbox=dict(boxstyle="round,pad=0.12", fc="white", ec="none", alpha=0.90), zorder=11)
    axins1.text(0.181, 0.65, r"$\alpha_{\mathrm{crit}}^{\mathrm{M1}}$" + "\n0.1894",
                fontsize=7.3, color=SLATE, ha="right", va="top")
    axins1.text(0.258, 0.70, r"$\alpha_{\mathrm{crit}}^{\mathrm{cand}}\approx 0.2494$",
                fontsize=7.4, color=NAVY, ha="left", va="top")
    axins1.set_xlim(0.120, 0.445)
    axins1.set_ylim(0.0, 0.75)
    axins1.tick_params(labelsize=7.6, length=2.8)
    axins1.set_xticks([0.15, 0.25, 0.35, 0.44])
    axins1.set_yticks([0.0, 0.3, 0.6])
    axins1.grid(alpha=0.35, lw=0.4)
    for spine in axins1.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.85)

    p_win = mpatches.Patch(facecolor="#FDE68A", edgecolor="#D97706", lw=0.6,
                           label=r"Unresolved gap $[\beta_c^{\mathrm{cand}}, \beta_c^{\mathrm{comb}}]$")
    ax1.legend(
        handles=[l_cand, l_comb, l_spec, p_win],
        loc="upper left", bbox_to_anchor=(0.01, 0.99),
        fontsize=6.95, handlelength=1.6, borderpad=0.32, labelspacing=0.20,
    )

    ax1.set_xlim(0.0, x_max_a)
    ax1.set_ylim(0.0, y_max_a)
    ax1.set_xlabel(r"Interface location $\alpha = x_0 / L$")
    ax1.set_ylabel(r"Commutation parameter $\beta = \tau_c \omega_1(\kappa)$")
    ax1.set_title(r"Proved PDE Regimes vs. Reduced Overlay", pad=7)
    add_panel_label(ax1, "(a)")

    # -------------------------------------------------------------------------
    # PANEL (b): Slice at alpha = 0.80 (PURE READ FROM JSON!)
    # -------------------------------------------------------------------------
    beta_grid = np.linspace(0.0, 3.0, 220)
    lam_spec_grid = np.array([compute_exact_LB_inf(0.80, b, th_grid)[0] for b in beta_grid])
    lam_comb_grid = np.minimum((np.pi ** 2) * (1.0 + beta_grid ** 2), 40.0)

    b_sl = np.array([r["beta"] for r in b_slice])
    l_sl = np.array([r["Lambda_fly_multi"] for r in b_slice])
    # Insert exact archived crossing point (bc_cand_08, 40.0) so PCHIP matches exactly
    b_join = np.concatenate([b_sl, [bc_cand_08]])
    l_join = np.concatenate([l_sl, [40.0]])
    order = np.argsort(b_join)
    pchip_fly = PchipInterpolator(b_join[order], l_join[order])
    b_fly_dense = np.linspace(0.0, 2.0, 220)
    lam_fly_dense = pchip_fly(b_fly_dense)

    ax2.axvspan(bc_cand_08, bc_comb_08, color="#FDE68A", alpha=0.75, zorder=0)
    ax2.axhline(40.0, color=CRIMSON, ls="-", lw=1.6, alpha=0.9,
                label=r"Rigid-plastic floor $\Lambda_{\mathrm{RP}} = 40.0$", zorder=3)
    ax2.plot(beta_grid, lam_spec_grid, color=AMBER, ls="--", lw=1.65,
             label=rf"Proved spectral LB ($\beta_c^{{\mathrm{{spec}}}}={bc_spec_08:.4f}$)", zorder=4)
    ax2.plot(beta_grid, lam_comb_grid, color=TEAL, ls="-.", lw=1.65,
             label=rf"Proved comb LB ($\beta_c^{{\mathrm{{comb}}}}={bc_comb_08:.4f}$)", zorder=5)

    m_below = b_fly_dense <= bc_cand_08
    ax2.plot(b_fly_dense[m_below], lam_fly_dense[m_below], color=NAVY, ls="-", lw=2.2,
             label=rf"Reduced stationary cand. ($\beta_c^{{\mathrm{{cand}}}}={bc_cand_08:.4f}$)", zorder=6)
    ax2.plot(b_fly_dense[~m_below], lam_fly_dense[~m_below], color=NAVY, ls=":", lw=1.25, alpha=0.65, zorder=4)

    b_adv = np.array([r["beta"] for r in adv])
    l_adv = np.array([r["lam"] for r in adv])
    xi_adv = np.array([r["xi_dom"] for r in adv])
    is_fly = xi_adv > 0.5
    ax2.scatter(b_adv[is_fly], l_adv[is_fly], s=48, marker="o", facecolor="white",
                edgecolor=NAVY, linewidths=1.6, zorder=8,
                label=r"Sampled L-BFGS-B ($G=1600,N=20$, $\xi_{\mathrm{dom}}=1.00$)")
    ax2.scatter(b_adv[~is_fly], l_adv[~is_fly], s=46, marker="s", facecolor=CRIMSON,
                edgecolor="white", linewidths=0.7, zorder=8,
                label=r"Sampled L-BFGS-B ($G=1600,N=20$, $\xi_{\mathrm{dom}}=0.005$)")

    # Enlarged, cleanly legible zoomed inset around the switch
    axins2 = ax2.inset_axes([0.445, 0.085, 0.530, 0.505])
    axins2.axvspan(bc_cand_08, bc_comb_08, color="#FDE68A", alpha=0.82, zorder=0)
    axins2.axhline(40.0, color=CRIMSON, ls="-", lw=1.4, zorder=3)
    b_z = np.linspace(1.65, 1.82, 180)
    axins2.plot(b_z, [compute_exact_LB_inf(0.80, b, th_grid)[0] for b in b_z], color=AMBER, ls="--", lw=1.5, zorder=4)
    axins2.plot(b_z, np.minimum((np.pi ** 2) * (1.0 + b_z ** 2), 40.0), color=TEAL, ls="-.", lw=1.5, zorder=5)
    m_z_lo = b_z <= bc_cand_08
    axins2.plot(b_z[m_z_lo], pchip_fly(b_z[m_z_lo]), color=NAVY, ls="-", lw=1.9, zorder=6)
    axins2.plot(b_z[~m_z_lo], pchip_fly(b_z[~m_z_lo]), color=NAVY, ls=":", lw=1.35, alpha=0.80, zorder=6)

    for bc_val, col in [(bc_cand_08, NAVY), (bc_comb_08, TEAL), (bc_spec_08, AMBER)]:
        axins2.axvline(bc_val, color=col, ls=":", lw=0.95, alpha=0.85, zorder=2)

    m_z = (b_adv >= 1.68) & (b_adv <= 1.78)
    axins2.scatter(b_adv[m_z & is_fly], l_adv[m_z & is_fly], s=44, marker="o",
                   facecolor="white", edgecolor=NAVY, lw=1.6, zorder=9)
    axins2.scatter(b_adv[m_z & (~is_fly)], l_adv[m_z & (~is_fly)], s=42, marker="s",
                   facecolor=CRIMSON, edgecolor="white", lw=0.6, zorder=9)

    l_170 = float(l_adv[np.argmin(np.abs(b_adv - 1.70))])
    l_172 = float(l_adv[np.argmin(np.abs(b_adv - 1.72))])
    axins2.annotate(r"$\beta=1.70$" + "\n" + r"$\xi_{\mathrm{dom}}=1.000$",
                    xy=(1.70, l_170 + 0.05), xytext=(1.658, 41.45),
                    fontsize=7.3, color=NAVY, ha="left",
                    arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85),
                    bbox=dict(boxstyle="round,pad=0.14", fc="white", ec=LIGHT_GRAY, alpha=0.95), zorder=10)
    axins2.annotate(r"$\beta=1.72$" + "\n" + r"$\xi_{\mathrm{dom}}=0.005$",
                    xy=(1.72, l_172 + 0.05), xytext=(1.752, 41.80),
                    fontsize=7.3, color=CRIMSON, ha="center",
                    arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85),
                    bbox=dict(boxstyle="round,pad=0.14", fc="white", ec=LIGHT_GRAY, alpha=0.95), zorder=10)
    # Staggered vertical threshold labels so zero crowding occurs!
    axins2.text(1.713, 36.85, r"$\beta_c^{\mathrm{cand}}=1.718$", fontsize=7.1, color=NAVY, ha="right",
                bbox=dict(boxstyle="round,pad=0.10", fc="white", ec=LIGHT_GRAY, lw=0.5, alpha=0.94), zorder=8)
    axins2.text(1.747, 38.05, r"$\beta_c^{\mathrm{comb}}=1.747$", fontsize=7.1, color=TEAL, ha="center",
                bbox=dict(boxstyle="round,pad=0.10", fc="#FFFBEB", ec="#F59E0B", lw=0.5, alpha=0.95), zorder=8)
    axins2.text(1.768, 36.85, r"$\beta_c^{\mathrm{spec}}=1.764$", fontsize=7.1, color=AMBER, ha="left",
                bbox=dict(boxstyle="round,pad=0.10", fc="white", ec=LIGHT_GRAY, lw=0.5, alpha=0.94), zorder=8)

    axins2.set_xlim(1.652, 1.815)
    axins2.set_ylim(36.30, 43.55)
    axins2.set_xticks([1.68, 1.72, 1.76, 1.80])
    axins2.set_yticks([38, 40, 42])
    axins2.tick_params(labelsize=7.6, length=2.8)
    axins2.set_title("Finite-G sampled switch zoom", fontsize=8.0, pad=3)
    for spine in axins2.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.85)

    ax2.legend(loc="upper left", fontsize=7.25, borderpad=0.34, labelspacing=0.22, handlelength=1.75)
    ax2.set_xlim(0.0, 3.0)
    ax2.set_ylim(6.0, 50.0)
    ax2.set_xlabel(r"Commutation parameter $\beta = \tau_c \omega_1(\kappa)$")
    ax2.set_ylabel(r"Normalized cost $\Lambda(\beta) / (\gamma_M \sigma_y^+)$")
    ax2.set_title(r"Canonical Slice at $\alpha = 0.80$ & L-BFGS-B Switch", pad=7)
    add_panel_label(ax2, "(b)")

    fig.subplots_adjust(left=0.065, right=0.985, top=0.91, bottom=0.13, wspace=0.23)
    return save_figure(fig, "fig1_continuum_commutation_phase_diagram")


# =============================================================================
# FIGURE 2: CONTINUUM ACOUSTIC RADIATION PENALTY & EXACT WAVEFORMS
# =============================================================================

def make_fig2(data):
    print("Generating Figure 2: Acoustic Radiation Penalty & Waveforms...")
    pd = data["module2_Ginf_radiation"]["phase_diagram"]
    dense = data["module2_Ginf_radiation"]["dense_radiation_curve_M512"]
    eb = data["module2_Ginf_radiation"]["exact_benchmarks"]
    wf = data["module2_Ginf_radiation"]["phase_profiles"]["alpha_0.80"]

    a_pd = np.array([r["alpha"] for r in pd])
    Rm_pd = np.array([r["R_rad_multi_0"] for r in pd])

    # Uniform M=512 (M=1024 for alpha >= 0.95) dense curve read directly from JSON + exact roof endpoint
    a_full = np.array([r["alpha"] for r in dense] + [1.0])
    R1_full = np.array([r["R_rad_1mode"] for r in dense] + [eb["roof_1mode_R_rad_pi4_over_96"]])
    Rm_full = np.array([r["R_rad_multi"] for r in dense] + [eb["roof_multi_R_rad_10_over_pi2"]])

    # Shift archived phase profile by +pi/2 so active pulse sits at pi/2 and mirror at 3*pi/2
    th_raw = np.array(wf["theta"])
    sig_raw = np.array(wf["sig"])
    r_raw = np.array(wf["r"])
    M_w = len(th_raw)
    shift = M_w // 4
    th_p = np.concatenate([th_raw, [2.0 * np.pi]])
    sig_p = np.roll(sig_raw, shift)
    sig_p = np.concatenate([sig_p, [sig_p[0]]])
    r_p = np.roll(r_raw, shift)
    r_p = np.concatenate([r_p, [r_p[0]]])
    duty_08 = 100.0 * float(np.mean(r_raw > 1e-9))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.80))

    # -------------------------------------------------------------------------
    # PANEL (a): Radiation Penalty R_rad(alpha, beta=0) vs alpha (4 Exact Constants!)
    # -------------------------------------------------------------------------
    ax1.axhline(1.0, color=TEAL, ls="--", lw=1.35, zorder=2,
                label=r"Mode-1 comb floor $R_{\mathrm{rad}} = 1$ ($\Lambda = \pi^2\gamma_M\sigma_y^+$)")
    ax1.fill_between(a_full, 1.0, Rm_full, color="#DBEAFE", alpha=0.55, zorder=1)

    ax1.plot(a_full, R1_full, color=AMBER, ls="--", lw=1.55, zorder=4,
             label=r"1-mode drive $R_{\mathrm{rad}}^{\mathrm{1mode}}(\alpha, 0)$ ($M\geq 512$)")
    ax1.plot(a_full, Rm_full, color=NAVY, ls="-", lw=2.1, zorder=5,
             label=r"6-harmonic cand. $R_{\mathrm{rad}}^{\mathrm{cand}}(\alpha, 0)$ ($M\geq 512$)")
    ax1.scatter(a_pd, Rm_pd, s=20, color=NAVY, edgecolors="white", linewidths=0.45, zorder=6)

    # Sampled peak (honestly labeled as sampled peak, not unproved global max!)
    idx_pk = int(np.argmax(Rm_full))
    a_pk, r_pk = float(a_full[idx_pk]), float(Rm_full[idx_pk])
    ax1.scatter([a_pk], [r_pk], s=48, color=CRIMSON, edgecolors="white", lw=0.7, zorder=8)
    ax1.annotate(
        rf"Sampled peak ($+{100*(r_pk-1):.2f}\%$)" + "\n" + rf"$\alpha = {a_pk:.3f},\; R_{{\mathrm{{rad}}}} = {r_pk:.4f}$",
        xy=(a_pk, r_pk), xytext=(0.245, 1.121),
        fontsize=7.55, color=CRIMSON, ha="left",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.19", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=9,
    )

    # Mode-3 nodal dip at alpha = 1/3
    r_dip3 = float(Rm_pd[np.argmin(np.abs(a_pd - 1.0 / 3.0))])
    ax1.scatter([1.0 / 3.0], [r_dip3], s=46, color=TEAL, edgecolors="white", lw=0.7, zorder=8)
    ax1.annotate(
        r"Mode-3 node $\alpha = 1/3$ ($c_3=0$)" + "\n" + rf"Dip to $+{100*(r_dip3-1):.2f}\%$ ($R={r_dip3:.4f}$)",
        xy=(1.0 / 3.0, r_dip3), xytext=(0.035, 1.015),
        fontsize=7.4, color="#0F5132", ha="left",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.9, connectionstyle="arc3,rad=0.14"),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec=LIGHT_GRAY, alpha=0.94),
        zorder=9,
    )

    # Exact Mid-bar constants (BOTH 1-mode tan(th0)=2*th0 AND newly proved exact 32/3!)
    r_half_1m = eb["alpha_half_R_rad_exact"]
    r_half_m = eb["alpha_half_multi_R_rad_32_over_3pi2"]
    ax1.scatter([0.50], [r_half_1m], s=50, marker="D", color=AMBER, edgecolors="#1A202C", lw=0.6, zorder=8)
    ax1.scatter([0.50], [r_half_m], s=50, marker="*", color=CRIMSON, edgecolors="#1A202C", lw=0.5, zorder=9)
    ax1.annotate(
        r"Mid-bar $\alpha = 1/2$ (Thm. 3C, exact):" + "\n"
        + r"1-mode: $\frac{\pi}{16}(4\theta_0^* + 1/\theta_0^*) = 1.0839$" + "\n"
        + r"Multi: $\frac{32}{3\pi^2} = 1.0808$ ($\Lambda=\frac{32}{3}$ exact)",
        xy=(0.50, r_half_m), xytext=(0.555, 1.091),
        fontsize=7.25, color="#1A202C", ha="left",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.9, connectionstyle="arc3,rad=-0.10"),
        bbox=dict(boxstyle="round,pad=0.19", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=9,
    )

    # Exact Roof limits alpha -> 1-
    r_roof_1m = eb["roof_1mode_R_rad_pi4_over_96"]
    r_roof_m = eb["roof_multi_R_rad_10_over_pi2"]
    ax1.scatter([1.0], [r_roof_1m], s=42, marker="^", color=AMBER, edgecolors="#1A202C", lw=0.5, zorder=9, clip_on=False)
    ax1.scatter([1.0], [r_roof_m], s=42, marker="o", color=NAVY, edgecolors="white", lw=0.6, zorder=10, clip_on=False)
    ax1.annotate(
        r"Roof $\alpha \to 1^-$ (Thm. 3C, exact):" + "\n"
        + r"1-mode: $\pi^4/96 = 1.0147$ ($\Lambda=\pi^6/96$)" + "\n"
        + r"Multi: $10/\pi^2 = 1.0132$ ($\Lambda=10$ exact)",
        xy=(0.995, r_roof_m), xytext=(0.610, 1.045),
        fontsize=7.2, color="#1A202C", ha="left",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9, connectionstyle="arc3,rad=-0.12"),
        bbox=dict(boxstyle="round,pad=0.19", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=10,
    )

    ax1.text(0.47, 1.004, r"Proved strict gap $R_{\mathrm{rad}}(\alpha, \beta) \geq 1 + c_{\mathrm{rad}}(\alpha) > 1$ (Thm. 3B)",
             fontsize=7.35, style="italic", color=NAVY, ha="center", va="bottom")

    ax1.legend(loc="upper right", bbox_to_anchor=(0.99, 0.995), fontsize=7.1, borderpad=0.32)
    ax1.set_xlim(0.0, 1.02)
    ax1.set_ylim(0.992, 1.152)
    ax1.set_xlabel(r"Interface location $\alpha = x_0 / L$")
    ax1.set_ylabel(r"Reduced radiation penalty $R_{\mathrm{rad}}(\alpha, 0) = \Lambda_{\mathrm{fly}}^{\mathrm{cont}} / (\pi^2\gamma_M\sigma_y^+)$")
    ax1.set_title(r"Reduced-Model Radiation Penalty & 4 Exact Constants", pad=7)
    add_panel_label(ax1, "(a)")

    # -------------------------------------------------------------------------
    # PANEL (b): Reduced Stationary Cycle at alpha = 0.80, beta = 0 (FROM JSON)
    # -------------------------------------------------------------------------
    ax2_r = ax2.twinx()

    a1_sig = (2.0 / M_w) * float(np.dot(sig_p[:-1], np.sin(th_p[:-1])))
    sig_rad_hi = sig_p - a1_sig * np.sin(th_p)

    act_mask = r_p > 1e-6
    ax2.fill_between(th_p, -1.06, 1.06, where=act_mask, color="#DBEAFE", alpha=0.34, zorder=0)
    neg_mask = sig_p <= -0.999
    ax2.fill_between(th_p, -1.06, 1.06, where=neg_mask, color="#FEE2E2", alpha=0.32, zorder=0)

    ax2.axhline(1.0, color=CRIMSON, ls="--", lw=1.0, alpha=0.75, zorder=2)
    ax2.axhline(-1.0, color=CRIMSON, ls=":", lw=1.0, alpha=0.75, zorder=2)
    ax2.axhline(0.0, color="#A0AEC0", ls="-", lw=0.7, zorder=1)
    ax2.axvline(np.pi, color="#718096", ls="-.", lw=0.9, alpha=0.7, zorder=2)

    l_sig, = ax2.plot(th_p, sig_p, color=NAVY, ls="-", lw=2.2, zorder=6,
                      label=r"Interface stress $\tilde{\sigma}(\theta) = \sigma(x_0,\theta)/\sigma_y^+$")
    l_rad, = ax2.plot(th_p, sig_rad_hi, color=AMBER, ls="--", lw=1.55, zorder=5,
                      label=r"Higher-odd-harmonic ripples $\tilde{\sigma}_{\geq 3}(\theta)$")

    r_max = float(np.max(r_p))
    l_r, = ax2_r.plot(th_p, r_p, color=TEAL, ls="-", lw=1.75, zorder=5,
                      label=r"Plastic slip rate $\tilde{r}(\theta)$ (right axis)")
    ax2_r.fill_between(th_p, 0.0, r_p, color=TEAL, alpha=0.17, zorder=4)

    ax2.annotate(
        rf"Active yield plateau ($\tilde{{\sigma}}=+1$, duty ${duty_08:.1f}\%$)",
        xy=(0.5 * np.pi, 1.01), xytext=(0.5 * np.pi, 1.24),
        fontsize=7.55, color=NAVY, fontweight="bold", ha="center",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85),
        zorder=10,
    )
    ax2.annotate(
        r"Forced anti-periodicity: $\tilde{\sigma}(\theta + \pi) = -\tilde{\sigma}(\theta)$",
        xy=(1.5 * np.pi, -1.01), xytext=(1.48 * np.pi, -1.28),
        fontsize=7.50, color=CRIMSON, fontweight="bold", ha="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85),
        zorder=10,
    )
    ax2.annotate(
        r"Higher-odd-harmonic" + "\n" + r"radiation ripples ($m \geq 3$)",
        xy=(1.5 * np.pi, float(np.interp(1.5 * np.pi, th_p, sig_rad_hi))),
        xytext=(1.50 * np.pi, 0.72),
        fontsize=7.55, color="#92400E", ha="center",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.20", fc="#FFFBEB", ec="#F59E0B", lw=0.7, alpha=0.95),
        zorder=10,
    )

    ax2.legend(
        handles=[l_sig, l_r, l_rad],
        loc="lower left", bbox_to_anchor=(0.01, 0.01),
        fontsize=7.1, borderpad=0.30, labelspacing=0.22, handlelength=1.7,
    )

    ax2.set_xlim(0.0, 2.0 * np.pi)
    ax2.set_xticks([0, 0.5 * np.pi, np.pi, 1.5 * np.pi, 2.0 * np.pi])
    ax2.set_xticklabels([r"$0$", r"$\pi/2$", r"$\pi$", r"$3\pi/2$", r"$2\pi$"])
    ax2.set_ylim(-1.45, 1.45)
    ax2.set_yticks([-1.0, -0.5, 0.0, 0.5, 1.0])
    ax2.set_xlabel(r"Resonant cycle phase $\theta = \omega_1 t$")
    ax2.set_ylabel(r"Normalized interface stress $\sigma(x_0, \theta) / \sigma_y^+$", color=NAVY)
    ax2.tick_params(axis="y", colors=NAVY)

    ax2_r.set_ylim(-r_max * 0.50, r_max * 1.50)
    ax2_r.set_yticks([0, 10, 20, 30])
    ax2_r.set_ylabel(r"Dimensionless slip rate $\tilde{r}(\theta)$", color=TEAL)
    ax2_r.tick_params(axis="y", colors=TEAL, direction="in")
    ax2_r.grid(False)

    ax2.set_title(rf"Stationary Cycle at $\alpha=0.80,\beta=0$ (cand. ${wf['lam_multi']:.3f}\gamma_M\sigma_y^+$)", pad=7)
    add_panel_label(ax2, "(b)")

    fig.subplots_adjust(left=0.075, right=0.925, top=0.91, bottom=0.13, wspace=0.27)
    return save_figure(fig, "fig2_acoustic_radiation_penalty_and_landmarks")


# =============================================================================
# FIGURE 3: UNRESTRICTED EXTINCTION, SPATIAL CONVERGENCE, & H_0^1 RECOVERY
# =============================================================================

def make_fig3(data):
    print("Generating Figure 3: Unrestricted Extinction & Convergence...")
    offres = data["module3_adversarial_and_conv"]["offres_long_horizon"]
    det = data["module2_Ginf_radiation"]["detuned_vi_alpha08"]
    fvm = data["module1_spectral"]["fvm_O_1_N2_conv"]
    rec_fly = data["module4_recovery_and_dispersion"]["flywheel_H01_recovery"]
    rec_rp = data["module4_recovery_and_dispersion"]["rp_H01_recovery"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.80))

    # -------------------------------------------------------------------------
    # PANEL (a): Unrestricted Non-Resonant Extinction & Detuned VI Inset
    # -------------------------------------------------------------------------
    Gs = [400.0, 1600.0, 6400.0]

    def get_lam(G, T, syn):
        for r in offres:
            if abs(r["G"] - G) < 1e-6 and abs(r["T"] - T) < 1e-6 and abs(r["sy_neg"] - syn) < 1e-3:
                return r["lam"]
        raise ValueError((G, T, syn))

    ax1.axhline(9.5786, color=AMBER, ls="--", lw=1.25, zorder=2,
                label=r"Spectral LB $\Lambda_{\mathrm{spec}}^{\mathrm{cont}}(0.8, 0) = 9.579$")
    ax1.axhline(np.pi ** 2, color=TEAL, ls="-.", lw=1.35, zorder=2,
                label=r"Comb LB $\Lambda_{\mathrm{comb}} = \pi^2 = 9.870$ (Thm. 2)")
    ax1.axhline(10.1080, color=SLATE, ls=":", lw=1.2, zorder=2,
                label=r"Stationary cand. $\Lambda_{\mathrm{fly}}^{\mathrm{cand}} = 10.108$")

    t_styles = [
        (10.0, "o", 0.94, r"$T=10$"),
        (40.0, "s", 1.00, r"$T=40$"),
        (160.0, "^", 1.06, r"$T=160$"),
    ]
    y_sy2_160 = [get_lam(G, 160.0, 2.0) for G in Gs]
    y_sy100_160 = [get_lam(G, 160.0, 100.0) for G in Gs]

    ax1.plot(Gs, y_sy2_160, color=CRIMSON, lw=2.0, zorder=4)
    ax1.plot(Gs, y_sy100_160, color=NAVY, lw=2.0, zorder=4)

    for T_val, mk, jfac, _ in t_styles:
        xs = [G * jfac for G in Gs]
        y2 = [get_lam(G, T_val, 2.0) for G in Gs]
        y100 = [get_lam(G, T_val, 100.0) for G in Gs]
        ax1.scatter(xs, y2, s=42, marker=mk, color=CRIMSON, edgecolors="white", lw=0.55, zorder=6)
        ax1.scatter(xs, y100, s=42, marker=mk, color=NAVY, edgecolors="white", lw=0.55, zorder=6)

    # Consistent T = 160 values directly from JSON!
    ax1.annotate(
        r"$\sigma_y^- = 2$ ($T=160$; near-invariant in $T$)" + "\n"
        + rf"${y_sy2_160[0]:.2f} \to {y_sy2_160[1]:.2f} \to {y_sy2_160[2]:.2f}$",
        xy=(6100.0, y_sy2_160[2]), xytext=(2750.0, 25.30),
        fontsize=7.35, color=CRIMSON, ha="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.20", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=8,
    )
    ax1.annotate(
        r"$\sigma_y^- \in \{100, 10^6\}$ ($T=160$; identical)" + "\n"
        + rf"${y_sy100_160[0]:.2f} \to {y_sy100_160[1]:.2f} \to {y_sy100_160[2]:.2f}$",
        xy=(6150.0, y_sy100_160[2]), xytext=(3450.0, 19.35),
        fontsize=7.35, color=NAVY, ha="center",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.20", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=8,
    )

    mk_handles = [
        plt.Line2D([], [], color=SLATE, marker="o", ls="none", ms=5.2, label=r"$T = 10$"),
        plt.Line2D([], [], color=SLATE, marker="s", ls="none", ms=5.2, label=r"$T = 40$"),
        plt.Line2D([], [], color=SLATE, marker="^", ls="none", ms=5.4, label=r"$T = 160$"),
    ]
    leg_ref = ax1.legend(loc="lower right", bbox_to_anchor=(0.99, 0.145), fontsize=7.0,
                         borderpad=0.3, labelspacing=0.22, handlelength=1.7)
    ax1.add_artist(leg_ref)
    ax1.legend(handles=mk_handles, loc="lower right", bbox_to_anchor=(0.99, 0.01),
               ncol=3, fontsize=7.0, columnspacing=0.7, handletextpad=0.2,
               title="Horizon (x-offset for visibility):", title_fontsize=6.95, borderpad=0.28)

    # Detuned VI inset (newly solved to kkt <= 7.1e-15!)
    axins_a = ax1.inset_axes([0.072, 0.565, 0.365, 0.385])
    d_vals = np.array([r["delta"] for r in det])
    l_det = np.array([r["lam_1mode"] for r in det])
    kkt_det_max = max(r["kkt"] for r in det)
    axins_a.plot(d_vals, l_det, color=PLUM, lw=1.75, marker="o", ms=3.8,
                 markerfacecolor="white", markeredgewidth=1.3, zorder=5)
    axins_a.axhline(l_det[0], color=SLATE, ls=":", lw=0.9, zorder=2)
    axins_a.annotate(f"{l_det[0]:.3f}", xy=(0.0, l_det[0]), xytext=(0.14, 10.72),
                     fontsize=6.8, color=PLUM, fontweight="bold")
    axins_a.annotate(f"{l_det[-1]:.3f}", xy=(1.0, l_det[-1]), xytext=(0.66, 12.82),
                     fontsize=6.8, color=PLUM, fontweight="bold")
    axins_a.set_xlim(-0.04, 1.06)
    axins_a.set_ylim(9.85, 13.55)
    axins_a.set_xticks([0.0, 0.5, 1.0])
    axins_a.set_yticks([10, 11, 12, 13])
    axins_a.tick_params(labelsize=7.0, length=2.4)
    axins_a.set_xlabel(r"Detuning $\delta = (\omega-\omega_1)/\gamma_M$", fontsize=7.1, labelpad=1.5)
    axins_a.set_ylabel(r"$\Lambda_{\mathrm{1m}}/(\gamma_M\sigma_y^+)$", fontsize=7.1, labelpad=1.5)
    axins_a.set_title(r"Detuned VI (KKT $\leq 7.11\times 10^{-15}$)", fontsize=7.1, pad=2.5)
    for spine in axins_a.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.75)

    ax1.set_xscale("log")
    ax1.set_xlim(300.0, 8600.0)
    ax1.set_xticks([400, 1600, 6400])
    ax1.get_xaxis().set_major_formatter(ScalarFormatter())
    ax1.xaxis.set_minor_formatter(NullFormatter())
    ax1.set_ylim(8.4, 28.0)
    ax1.set_xlabel(r"Elastic shear modulus $G$ (wave speed $c_w = \sqrt{G} \in \{20, 40, 80\}$)")
    ax1.set_ylabel(r"Off-resonant cost $\Lambda / (\gamma_M \sigma_y^+)$ at $\xi = 1.0625$")
    ax1.set_title(r"Off-Resonant Wavepacket Cost ($\xi=1.0625$, $N=20$) & Detuned VI", pad=7)
    add_panel_label(ax1, "(a)")

    # -------------------------------------------------------------------------
    # PANEL (b): Spatial Convergence & From-Rest H_0^1 Recovery (Joint G, T disclosed!)
    # -------------------------------------------------------------------------
    Ns = np.array([r["N"] for r in fvm], dtype=float)
    err_om1 = np.array([r["om1_rel_err"] for r in fvm])
    err_meff = np.array([r["sup_Meff_err"] for r in fvm])

    ax2.loglog(Ns, err_meff, color=NAVY, marker="s", ms=5.5, lw=2.0, zorder=5,
               label=r"$|\sup M_{\mathrm{eff},N} - \sup M_{\mathrm{eff}}|$ ($G=10^4$)")
    ax2.loglog(Ns, err_om1, color=TEAL, marker="o", ms=5.5, lw=2.0, zorder=6,
               label=r"$|\omega_{1,N} - \omega_1| / \omega_1$ ($\to 4.0\times 10^{-6}$)")

    N_ref = np.array([14.0, 110.0])
    y_ref = 0.042 / (N_ref ** 2)
    ax2.loglog(N_ref, y_ref, color=CRIMSON, ls="--", lw=1.25, alpha=0.85, zorder=3)
    ax2.text(28.0, 2.2e-5, r"Slope $-2$: $\mathcal{O}(1/N^2)$", fontsize=8.1,
             color=CRIMSON, fontweight="bold", rotation=-26, ha="center", va="center")

    ax2.annotate(r"$4.02\times 10^{-6}$", xy=(156, err_om1[-1]), xytext=(86, 2.3e-6),
                 fontsize=7.6, color=TEAL, fontweight="bold",
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.85))
    ax2.annotate(r"$8.40\times 10^{-6}$", xy=(156, err_meff[-1] * 1.05), xytext=(105, 3.0e-5),
                 fontsize=7.6, color=NAVY, fontweight="bold",
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85))

    # Recovery inset: dynamically formatted from JSON + clean spacing away from main blue curve
    axins_b = ax2.inset_axes([0.445, 0.560, 0.525, 0.385])
    fly_b0 = [r for r in rec_fly if abs(r["beta"] - 0.0) < 1e-6]
    fly_b1 = [r for r in rec_fly if abs(r["beta"] - 1.0) < 1e-6]
    rp_b2 = [r for r in rec_rp if abs(r["beta"] - 2.0) < 1e-6]
    rp_b5 = [r for r in rec_rp if abs(r["beta"] - 5.0) < 1e-6]

    gT_fly0 = [r["gamma_T"] for r in fly_b0]
    ov_fly0 = [r["overhead_pct"] for r in fly_b0]
    gT_fly1 = [r["gamma_T"] for r in fly_b1]
    ov_fly1 = [r["overhead_pct"] for r in fly_b1]
    gT_rp2 = [2.0 * r["T"] for r in rp_b2]
    ov_rp2 = [r["overhead_pct"] for r in rp_b2]
    gT_rp5 = [2.0 * r["T"] for r in rp_b5]
    ov_rp5 = [r["overhead_pct"] for r in rp_b5]

    axins_b.loglog(gT_fly0, ov_fly0, color=NAVY, marker="o", ms=4.0, lw=1.6,
                   label=rf"Fly $\beta=0$ (${fly_b0[-1]['lam']:.3f}$ vs ${fly_b0[-1]['target_Ginf']:.3f}$)")
    axins_b.loglog(gT_fly1, ov_fly1, color=STEEL, marker="^", ms=3.8, lw=1.35, ls="--",
                   label=rf"Fly $\beta=1$ (${fly_b1[-1]['lam']:.3f}$ vs ${fly_b1[-1]['target_Ginf']:.3f}$)")
    axins_b.loglog(gT_rp2, ov_rp2, color=CRIMSON, marker="s", ms=3.8, lw=1.6,
                   label=rf"RP $\beta=2$ (${rp_b2[-1]['lam']:.3f}$ vs $40.000$)")
    axins_b.loglog(gT_rp5, ov_rp5, color=AMBER, marker="d", ms=3.6, lw=1.3, ls="-.",
                   label=rf"RP $\beta=5$ (${rp_b5[-1]['lam']:.3f}$ vs $40.000$)")

    axins_b.annotate(f"+{ov_fly0[-1]:.2f}%", xy=(gT_fly0[-1], ov_fly0[-1]), xytext=(116.0, 0.16),
                     fontsize=6.5, color=NAVY, fontweight="bold", ha="center",
                     arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.7))
    axins_b.annotate(f"+{ov_rp2[-1]:.2f}%", xy=(gT_rp2[-1], ov_rp2[-1]), xytext=(105.0, 1.35),
                     fontsize=6.5, color=CRIMSON, fontweight="bold", ha="center",
                     arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.7))
    axins_b.set_xlim(13.0, 175.0)
    axins_b.set_ylim(0.13, 24.0)
    axins_b.set_xticks([16, 32, 64, 128])
    axins_b.set_xticklabels(["16", "32", "64", "128"])
    axins_b.xaxis.set_minor_formatter(NullFormatter())
    axins_b.set_yticks([0.3, 1.0, 3.0, 10.0])
    axins_b.set_yticklabels(["0.3%", "1%", "3%", "10%"])
    axins_b.tick_params(labelsize=6.4, length=2.2)
    axins_b.set_xlabel(r"Joint $\gamma_M T$ ($G=400, 1600, 6400$)", fontsize=6.7, labelpad=1.2)
    axins_b.set_ylabel("Overhead vs limit", fontsize=6.7, labelpad=1.0)
    axins_b.set_title(r"From-Rest $H_0^1(0,T)$ Tests ($N=40$/$20$)", fontsize=7.0, pad=2.0)
    axins_b.legend(loc="lower left", fontsize=5.7, borderpad=0.18, labelspacing=0.12, handlelength=1.35)
    for spine in axins_b.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.75)

    ax2.legend(loc="lower left", fontsize=7.35, borderpad=0.35, labelspacing=0.26)
    ax2.set_xlim(8.2, 200.0)
    ax2.set_xticks([10, 20, 40, 80, 160])
    ax2.get_xaxis().set_major_formatter(ScalarFormatter())
    ax2.xaxis.set_minor_formatter(NullFormatter())
    ax2.set_ylim(1.5e-6, 1.6e-2)
    ax2.set_xlabel(r"Staggered-FVM spatial resolution $N$")
    ax2.set_ylabel(r"Relative / spectral discretization error")
    ax2.set_title(r"FVM Spectral $O(1/N^2)$ Convergence & $H_0^1$ Tests", pad=7)
    add_panel_label(ax2, "(b)")

    fig.subplots_adjust(left=0.065, right=0.985, top=0.91, bottom=0.13, wspace=0.23)
    return save_figure(fig, "fig3_unrestricted_extinction_and_convergence")


# =============================================================================
# FIGURE 4: SMOOTHLY TAPERED CONTINUUM DUAL FREQUENCY & SPATIAL TRANSITION
# =============================================================================

def make_fig4(data):
    print("Generating Figure 4: Smoothly Tapered Continuum Spatial Transition...")
    tap = data["module5_distributed_tapered"]
    sw20 = tap["beta_sweep_N20"]
    nconv = tap["N_convergence"]
    lam_rp_exact = tap["analytical_RP_lam_over_g"]
    xp_exact = tap["analytical_RP_centroid"]

    # Read archived spatial profiles directly from JSON (zero on-the-fly L-BFGS-B!)
    prof_fly = [r for r in sw20 if abs(r["beta"] - 0.0) < 1e-6][0]
    prof_rp = [r for r in sw20 if abs(r["beta"] - 2.0) < 1e-6][0]
    row_n80 = [r for r in nconv if r["N"] == 80][0]
    xy_80_b0 = [r["x_yield"] for r in row_n80["betas"] if abs(r["beta"] - 0.0) < 1e-6][0]
    xy_80_b2 = [r["x_yield"] for r in row_n80["betas"] if abs(r["beta"] - 2.0) < 1e-6][0]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.80))

    # -------------------------------------------------------------------------
    # PANEL (a): Lambda_EP/gamma_M and xi_dom vs beta across N in {20, 40, 80}
    # -------------------------------------------------------------------------
    ax1_r = ax1.twinx()

    b20 = np.array([r["beta"] for r in sw20])
    l20 = np.array([r["lam"] for r in sw20])
    x20 = np.array([r["xi_dom"] for r in sw20])

    ax1.axvspan(0.78, 0.85, color="#FDE68A", alpha=0.65, zorder=0)
    ax1.axhline(lam_rp_exact, color=CRIMSON, ls="--", lw=1.4, zorder=2,
                label=r"Exact $\Lambda_{\mathrm{RP}}^{\mathrm{taper}}/\gamma_M = 32.0$ (Prop. 5.3)")

    m_lo = b20 <= 0.79
    m_hi = b20 >= 0.82
    ax1.plot(b20[m_lo], l20[m_lo], color=NAVY, lw=2.1, marker="o", ms=5.4, zorder=6,
             label=r"$\Lambda_{\mathrm{cand}}/\gamma_M$ ($N=20$, 5 sampled $\beta$)")
    ax1.plot(b20[m_hi], l20[m_hi], color=NAVY, lw=2.1, marker="o", ms=5.4, zorder=6)
    ax1.plot([b20[2], b20[3]], [l20[2], l20[3]], color=NAVY, ls=":", lw=1.2, alpha=0.75, zorder=4)

    for row_n in nconv:
        Nn = row_n["N"]
        if Nn == 20:
            continue
        mk, col, dx_hi = ("s", STEEL, -0.04) if Nn == 40 else ("^", PLUM, -0.08)
        bs_n = [r["beta"] if r["beta"] < 1.5 else (r["beta"] + dx_hi) for r in row_n["betas"]]
        ls_n = [r["lam"] for r in row_n["betas"]]
        ax1.scatter(bs_n, ls_n, s=46, marker=mk, color=col, edgecolors="white", lw=0.6, zorder=8,
                    label=rf"$\Lambda_{{\mathrm{{cand}}}}/\gamma_M$ ($N={Nn}$, offset at $\beta=2$)")

    ax1_r.plot(b20[m_lo], x20[m_lo], color=TEAL, lw=1.85, ls="-.", marker="D", ms=4.8,
               markerfacecolor="white", markeredgewidth=1.4, zorder=5,
               label=r"Dominant freq. $\xi_{\mathrm{dom}}$ ($N=20$, right)")
    ax1_r.plot(b20[m_hi], x20[m_hi], color=TEAL, lw=1.85, ls="-.", marker="D", ms=4.8,
               markerfacecolor="white", markeredgewidth=1.4, zorder=5)
    ax1_r.plot([b20[2], b20[3]], [x20[2], x20[3]], color=TEAL, ls=":", lw=1.25, alpha=0.8, zorder=4)

    ax1.annotate(
        r"Sampled branch switch" + "\n" + r"between $\beta=0.78$ & $0.85$",
        xy=(0.815, 29.0), xytext=(1.04, 26.5),
        fontsize=7.6, color="#92400E", fontweight="bold", ha="left",
        arrowprops=dict(arrowstyle="->", color="#D97706", lw=0.95),
        bbox=dict(boxstyle="round,pad=0.20", fc="#FFFBEB", ec="#F59E0B", lw=0.7),
        zorder=9,
    )
    ax1_r.text(0.32, 1.045, r"Mode-1 flywheel ($\xi_{\mathrm{dom}} = 1.000$)",
               fontsize=7.6, color=TEAL, fontweight="bold", ha="center")
    ax1_r.text(1.44, 0.065, r"Quasi-static RP ($\xi_{\mathrm{dom}} = 0.0083$)",
               fontsize=7.6, color=TEAL, fontweight="bold", ha="center")

    h1, lb1 = ax1.get_legend_handles_labels()
    h2, lb2 = ax1_r.get_legend_handles_labels()
    ax1.legend(h1 + h2, lb1 + lb2, loc="lower right", bbox_to_anchor=(0.99, 0.13),
               fontsize=6.85, borderpad=0.30, labelspacing=0.20, handlelength=1.6)

    ax1.set_xlim(-0.08, 2.12)
    ax1.set_ylim(16.0, 36.5)
    ax1.set_xlabel(r"Commutation parameter $\beta = \tau_c \omega_1(\kappa)$")
    ax1.set_ylabel(r"Sampled candidate cost $\Lambda_{\mathrm{cand}} / \gamma_M$", color=NAVY)
    ax1.tick_params(axis="y", colors=NAVY)

    ax1_r.set_ylim(-0.08, 1.18)
    ax1_r.set_yticks([0.0, 0.25, 0.5, 0.75, 1.0])
    ax1_r.set_ylabel(r"Dominant excitation frequency $\xi_{\mathrm{dom}} = \omega_{\mathrm{dom}}/\omega_1$", color=TEAL)
    ax1_r.tick_params(axis="y", colors=TEAL, direction="in")
    ax1_r.grid(False)

    ax1.set_title(r"Tapered Continuum $\sigma_y^+(x)=1+4(1-x)^2$ ($G=1600$)", pad=7)
    add_panel_label(ax1, "(a)")

    # -------------------------------------------------------------------------
    # PANEL (b): Archived Spatial Plastic-Strain Profiles (FROM JSON!)
    # -------------------------------------------------------------------------
    x_if = np.array(prof_fly["x_if"])
    dx = 1.0 / len(x_if)
    p_fly = np.array(prof_fly["density"])
    p_rp = np.array(prof_rp["density"])

    x_box = np.array([0.0, 0.0, 0.5, 0.5, 1.0])
    y_box = np.array([0.0, 2.0, 2.0, 0.0, 0.0])

    ax2.bar(x_if, p_rp, width=dx * 0.92, align="edge", color="#FECACA", edgecolor=CRIMSON,
            linewidth=0.85, alpha=0.72, zorder=3,
            label=rf"$\beta = 2.0$ ($N=20$ RP cand., $x_{{\mathrm{{yield}}}} = {prof_rp['x_yield']:.3f}$)")
    ax2.bar(x_if, p_fly, width=dx * 0.92, align="edge", color="#BFDBFE", edgecolor=NAVY,
            linewidth=0.95, alpha=0.78, zorder=4,
            label=rf"$\beta = 0.0$ ($N=20$ flywheel cand., $x_{{\mathrm{{yield}}}} = {prof_fly['x_yield']:.3f}$)")
    ax2.plot(x_box, y_box, color="#7F1D1D", ls="--", lw=1.75, zorder=6,
             label=r"Steady RP ref. $2\cdot\mathbf{1}_{[0, 1/2]}(x)$ ($\bar{x}_p = 0.250$)")

    ax2.axvline(xp_exact, color=CRIMSON, ls=":", lw=1.3, zorder=5)
    ax2.axvline(prof_fly["x_yield"], color=NAVY, ls=":", lw=1.3, zorder=5)

    ax2.annotate(
        "", xy=(0.250, 3.45), xytext=(prof_fly["x_yield"], 3.45),
        arrowprops=dict(arrowstyle="->", color="#1A202C", lw=1.5), zorder=8,
    )
    ax2.text(0.405, 3.65, "Failure-zone switch\n" + rf"$x_{{\mathrm{{yield}}}}: {prof_fly['x_yield']:.3f} \to {prof_rp['x_yield']:.3f}$",
             fontsize=7.6, fontweight="bold", color="#1A202C", ha="center", va="bottom",
             bbox=dict(boxstyle="round,pad=0.18", fc="white", ec=LIGHT_GRAY, alpha=0.95),
             zorder=9)
    ax2.text(0.24, 2.22, r"$\bar{x}_p = 0.2500$", fontsize=7.6, color="#7F1D1D", ha="center", fontweight="bold")

    # Inset: centroid vs beta across N=20, 40, 80
    axins_4 = ax2.inset_axes([0.675, 0.545, 0.305, 0.41])
    xy20 = np.array([r["x_yield"] for r in sw20])
    axins_4.axvspan(0.78, 0.85, color="#FDE68A", alpha=0.7, zorder=0)
    axins_4.axhline(0.25, color=CRIMSON, ls="--", lw=1.1, zorder=2)
    axins_4.plot(b20[m_lo], xy20[m_lo], color=NAVY, lw=1.55, marker="o", ms=3.6, zorder=5, label=r"$N=20$")
    axins_4.plot(b20[m_hi], xy20[m_hi], color=NAVY, lw=1.55, marker="o", ms=3.6, zorder=5)
    axins_4.plot([b20[2], b20[3]], [xy20[2], xy20[3]], color=NAVY, ls=":", lw=1.0, zorder=4)

    for row_n in nconv:
        Nn = row_n["N"]
        if Nn == 20:
            continue
        mk, col = ("s", STEEL) if Nn == 40 else ("^", PLUM)
        axins_4.scatter([r["beta"] for r in row_n["betas"]],
                        [r["x_yield"] for r in row_n["betas"]],
                        s=26, marker=mk, color=col, edgecolors="white", lw=0.45, zorder=7,
                        label=rf"$N={Nn}$")

    axins_4.text(0.06, 0.47, f"{xy_80_b0:.3f}\n($N=80$)", fontsize=6.1, color=PLUM, ha="left", va="top")
    axins_4.text(2.02, 0.295, f"{xy_80_b2:.3f}", fontsize=6.4, color=CRIMSON, fontweight="bold", ha="right")
    axins_4.set_xlim(-0.12, 2.18)
    axins_4.set_ylim(0.18, 0.62)
    axins_4.set_xticks([0.0, 0.8, 1.6])
    axins_4.set_yticks([0.25, 0.40, 0.55])
    axins_4.tick_params(labelsize=6.7, length=2.2)
    axins_4.set_xlabel(r"$\beta$", fontsize=7.3, labelpad=0.8)
    axins_4.set_ylabel(r"$x_{\mathrm{yield}}(\beta)$", fontsize=7.2, labelpad=0.6)
    axins_4.set_title("Yield centroid switch", fontsize=7.3, pad=2.5)
    axins_4.legend(loc="upper right", fontsize=5.8, borderpad=0.18, labelspacing=0.12, handletextpad=0.25)
    for spine in axins_4.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.75)

    ax2.legend(loc="upper left", fontsize=7.0, borderpad=0.30, labelspacing=0.20)
    ax2.set_xlim(0.0, 1.0)
    ax2.set_ylim(0.0, 6.75)
    ax2.set_xlabel(r"Normalized bar coordinate $x / L$")
    ax2.set_ylabel(r"Post-ring-down plastic density $p(x, T+T_{\mathrm{ring}}) / \Delta$")
    ax2.set_title(r"Simultaneous Spatial Failure-Zone Switch", pad=7)
    add_panel_label(ax2, "(b)")

    fig.subplots_adjust(left=0.065, right=0.985, top=0.91, bottom=0.13, wspace=0.27)
    return save_figure(fig, "fig4_tapered_continuum_spatial_transition")


# =============================================================================
# FIGURE 5: SYMMETRIC CONTINUUM REGIMES & REPAIRED N=2 FINITE-DAMPING SATURATION
# =============================================================================

def make_fig5(data):
    print("Generating Figure 5: Symmetric Continuum & Finite-Damping Saturation...")
    sym_qp = data["module2_Ginf_radiation"]["sym_Ginf_unidirectional_qp"]
    sym_fg = data["module6_repaired_symmetric"]["sym_uniform_finiteG_lbfgs"]
    step_mesh = data["module6_repaired_symmetric"]["stepped_continuum_bar_mesh_conv"]
    step_beta = data["module6_repaired_symmetric"]["stepped_continuum_bar_H1_beta_sweep"]
    n2_sat = data["module1_spectral"]["repaired_N2_saturation"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.80))

    # -------------------------------------------------------------------------
    # PANEL (a): Strictly Symmetric Yield (sy- = sy+ = 1): Uniform vs 3:1 Stepped
    # -------------------------------------------------------------------------
    ax1.axhline(1.0, color=CRIMSON, ls="--", lw=1.5, zorder=2,
                label=r"Rigid-plastic floor $\Lambda / \Lambda_{\mathrm{RP}} = 1$")

    # (i) Uniform bar reduced G -> inf coupled odd/even/DC QP (Prop. 5.1)
    b_sq = np.array([r["beta"] for r in sym_qp])
    l_sq = np.array([r["lam_multi"] for r in sym_qp]) / 40.0
    p_sq = PchipInterpolator(b_sq, l_sq)
    # Solve p_sq(b) = 1.0 accurately on [1.0, 1.25]
    b_fine_sq = np.linspace(0.0, 1.25, 2500)
    bc_sym_uni = float(b_fine_sq[np.argmin(np.abs(p_sq(b_fine_sq) - 1.0))])
    b_sq_d = np.linspace(0.0, 1.25, 160)
    m_sq_lo = b_sq_d <= bc_sym_uni
    ax1.plot(b_sq_d[m_sq_lo], p_sq(b_sq_d[m_sq_lo]), color=NAVY, lw=2.15, zorder=5,
             label=rf"Uniform bar reduced QP ($\Lambda_0={sym_qp[0]['lam_multi']:.2f}$, $\beta_c={bc_sym_uni:.3f}$)")
    ax1.plot(b_sq_d[~m_sq_lo], p_sq(b_sq_d[~m_sq_lo]), color=NAVY, ls=":", lw=1.2, alpha=0.7, zorder=4)
    ax1.scatter(b_sq[:-1], l_sq[:-1], s=22, color=NAVY, edgecolors="white", lw=0.4, zorder=6)

    # Uniform bar finite-G L-BFGS-B archived in Module 6a!
    b_fg = np.array([r["beta"] for r in sym_fg])
    l_fg = np.array([r["lam"] for r in sym_fg]) / 40.0
    is_fg_fly = np.array([r["xi_dom"] > 0.5 for r in sym_fg])
    ax1.scatter(b_fg[is_fg_fly], l_fg[is_fg_fly], s=44, marker="o", facecolor="white",
                edgecolor=STEEL, linewidths=1.55, zorder=8,
                label=r"Uniform finite-$G$ L-BFGS-B ($G=1600,N=20$, fly)")
    ax1.scatter(b_fg[~is_fg_fly], l_fg[~is_fg_fly], s=40, marker="s", facecolor=CRIMSON,
                edgecolor="white", linewidths=0.6, zorder=8,
                label=r"Uniform finite-$G$ L-BFGS-B ($G=1600,N=20$, RP)")

    # (ii) 3:1 Impedance-stepped bar + tip slider (N=21, u_0=0, re-optimized beta sweep!)
    b_sb = np.array([r["beta"] for r in step_beta])
    l_sb = np.array([r["lam_reopt_gM"] for r in step_beta]) / 8.0
    p_sb = PchipInterpolator(b_sb, l_sb)
    b_fine_sb = np.linspace(0.0, float(b_sb[-1]), 3000)
    bc_step = float(b_fine_sb[np.argmin(np.abs(p_sb(b_fine_sb) - 1.0))])
    b_sb_d = np.linspace(0.0, float(b_sb[-1]), 220)
    l_sb_d = p_sb(b_sb_d)
    m_sb_lo = b_sb_d <= bc_step
    fac_21 = step_mesh[0]["factor_below_RP_SS"]
    ax1.plot(b_sb_d[m_sb_lo], l_sb_d[m_sb_lo], color=TEAL, lw=2.15, zorder=5,
             label=rf"3:1 stepped+slider ($N=21, u_0\equiv 0$, soft-pen., ${fac_21:.1f}\times<$RP)")
    ax1.plot(b_sb_d[~m_sb_lo], l_sb_d[~m_sb_lo], color=TEAL, ls=":", lw=1.3, alpha=0.8, zorder=4)
    ax1.scatter(b_sb, l_sb, s=36, marker="D", color=TEAL, edgecolors="white", lw=0.55, zorder=7)

    ax1.scatter([bc_sym_uni], [1.0], s=42, color=NAVY, edgecolors="white", lw=0.7, zorder=9)
    ax1.scatter([bc_step], [1.0], s=42, color=TEAL, edgecolors="white", lw=0.7, zorder=9)
    ax1.annotate(rf"$\beta_c^{{\mathrm{{sym,uni}}}}={bc_sym_uni:.3f}$", xy=(bc_sym_uni, 0.99), xytext=(1.38, 0.78),
                 fontsize=7.5, color=NAVY, fontweight="bold", ha="center",
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.85),
                 bbox=dict(boxstyle="round,pad=0.16", fc="white", ec=LIGHT_GRAY, alpha=0.92), zorder=9)
    ax1.annotate(rf"$\beta_c^{{\mathrm{{step}}}} \approx {bc_step:.2f}$", xy=(bc_step, 1.01), xytext=(2.25, 1.24),
                 fontsize=7.5, color=TEAL, fontweight="bold", ha="center",
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.85),
                 bbox=dict(boxstyle="round,pad=0.16", fc="white", ec=LIGHT_GRAY, alpha=0.92), zorder=9)

    # Inset: Per-mesh re-optimized 3:1 stepped bar (N = 21, 41, 81) cleanly below teal curve!
    axins_5 = ax1.inset_axes([0.700, 0.080, 0.285, 0.345])
    ndofs = np.array([r["ndof"] for r in step_mesh])
    x_pos = np.arange(len(ndofs))
    ub_h = [r["constructive_UB_8_Mharm"] for r in step_mesh]
    st_m = [r["true_stationary_min"] for r in step_mesh]
    ss_v = [r["SS_gM"] for r in step_mesh]
    fr_v = [r["FR_H01_gM"] for r in step_mesh]

    axins_5.plot(x_pos, ub_h, color=AMBER, ls="--", lw=1.45, marker="^", ms=4.0,
                 label=rf"2-mode harm. ({ub_h[0]:.3f})")
    axins_5.plot(x_pos, st_m, color=PLUM, ls="-.", lw=1.45, marker="s", ms=3.8,
                 label=rf"2-mode stat. ({st_m[0]:.3f})")
    axins_5.plot(x_pos, ss_v, color=TEAL, ls="-", lw=1.6, marker="o", ms=4.2,
                 label=rf"Sim SS ({ss_v[0]:.2f}..{ss_v[-1]:.2f})")
    axins_5.plot(x_pos, fr_v, color=NAVY, ls=":", lw=1.35, marker="d", ms=3.8,
                 label=rf"Drive-window ({fr_v[0]:.2f}..{fr_v[-1]:.2f})")

    axins_5.set_xticks(x_pos)
    axins_5.set_xticklabels([rf"$N\!=\!{n}$" for n in ndofs])
    axins_5.set_xlim(-0.3, 2.3)
    axins_5.set_ylim(0.50, 1.15)
    axins_5.set_yticks([0.6, 0.8, 1.0])
    axins_5.tick_params(labelsize=6.5, length=2.2)
    axins_5.set_ylabel(r"$\Lambda / (\gamma_M F_y)$", fontsize=6.9, labelpad=1.0)
    axins_5.set_title(r"Stepped+Slider ($\beta=0$)", fontsize=7.0, pad=2.0)
    axins_5.legend(loc="upper left", fontsize=5.2, borderpad=0.15, labelspacing=0.10, handlelength=1.25)
    for spine in axins_5.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.75)

    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=6.55,
               borderpad=0.28, labelspacing=0.19, handlelength=1.6)
    ax1.set_xlim(-0.05, 3.12)
    ax1.set_ylim(0.0, 1.46)
    ax1.set_xlabel(r"Commutation parameter $\beta = \tau_c \omega_1(\kappa)$")
    ax1.set_ylabel(r"Cost relative to rigid-plastic $\Lambda(\beta) / \Lambda_{\mathrm{RP}}$")
    ax1.set_title(r"Symmetric Yield ($\sigma_y^- = \sigma_y^+$): Uniform & Stepped+Slider", pad=7)
    add_panel_label(ax1, "(a)")

    # -------------------------------------------------------------------------
    # PANEL (b): Repaired N=2 Finite-Damping Spectral Effective Mass Saturation
    # -------------------------------------------------------------------------
    m1_v, m2_v = 10.0, 1.0
    M_v = m1_v + m2_v
    z_crit = 1.0 / math.sqrt(2.0)

    z_dense = np.linspace(0.03, 1.52, 400)
    supM_dense = np.where(
        z_dense < z_crit,
        M_v / (1.0 + 4.0 * (m1_v / m2_v) * (z_dense ** 2) * (1.0 - z_dense ** 2)),
        m2_v,
    )
    z_pts = np.array([r["zeta0"] for r in n2_sat])
    supM_pts = np.array([r["sup_Meff_num"] for r in n2_sat])
    xstar_pts = np.array([r["x_star_num"] for r in n2_sat])

    ax2.axvspan(z_crit, 1.55, color="#E6F4F1", alpha=0.80, zorder=0)
    ax2.axvline(z_crit, color=CRIMSON, ls="--", lw=1.35, zorder=3)
    ax2.axhline(m2_v, color=TEAL, ls=":", lw=1.25, zorder=2)

    ax2.semilogy(z_dense, supM_dense, color=NAVY, lw=2.3, zorder=5,
                 label=r"Exact $\sup_\Omega M_{\mathrm{eff}}^{(N=2)}(\Omega)$ (Thm. 1B)")
    ax2.scatter(z_pts, supM_pts, s=46, color=CRIMSON, edgecolors="white", lw=0.7, zorder=7,
                label=r"Numerical verification (rel. err. $\leq 2.2\times 10^{-16}$)")

    ax2_sec = ax2.secondary_yaxis(
        "right",
        functions=(lambda y: 8.0 / np.maximum(y, 1e-12), lambda y: 8.0 / np.maximum(y, 1e-12)),
    )
    ax2_sec.set_ylabel(r"Spectral lower bound $\Lambda_{\mathrm{spec}}^{(N=2)} / (\gamma_M F_y^+) = 8 / \sup M_{\mathrm{eff}}$",
                       color=TEAL, fontsize=9.8)
    ax2_sec.set_yticks([0.8, 1.0, 2.0, 4.0, 8.0])
    ax2_sec.set_yticklabels(["0.8", "1.0", "2.0", "4.0", "8.0"])
    ax2_sec.yaxis.set_minor_formatter(NullFormatter())
    ax2_sec.tick_params(axis="y", colors=TEAL, direction="in", labelsize=9.0)

    ax2.annotate(
        r"Exact saturation threshold" + "\n" + r"$\zeta_0 = 1/\sqrt{2} = 0.7071$",
        xy=(z_crit, 1.01), xytext=(0.24, 1.55),
        fontsize=7.9, color=CRIMSON, fontweight="bold", ha="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=0.14"),
        bbox=dict(boxstyle="round,pad=0.20", fc="white", ec=LIGHT_GRAY, alpha=0.94),
        zorder=9,
    )
    ax2.text(
        1.13, 1.28,
        r"Locked cleanly at $m_2 = 1.0$" + "\n" + r"$\Lambda_{\mathrm{spec}} \equiv 8\gamma_M F_y^+/m_2 = \Lambda_{\mathrm{RP}}$",
        fontsize=7.9, color="#0F5132", fontweight="bold", ha="center", va="bottom",
        bbox=dict(boxstyle="round,pad=0.22", fc="white", ec=TEAL, lw=0.7, alpha=0.94),
        zorder=8,
    )

    axins_b5 = ax2.inset_axes([0.48, 0.515, 0.485, 0.44])
    xstar_dense = np.maximum(0.0, 1.0 - 2.0 * (z_dense ** 2))
    axins_b5.axvspan(z_crit, 1.55, color="#E6F4F1", alpha=0.75, zorder=0)
    axins_b5.axvline(z_crit, color=CRIMSON, ls="--", lw=1.0, zorder=2)
    axins_b5.plot(z_dense, xstar_dense, color=PLUM, lw=1.8, zorder=5)
    axins_b5.scatter(z_pts, xstar_pts, s=26, color=CRIMSON, edgecolors="white", lw=0.45, zorder=6)
    axins_b5.text(0.24, 0.28, r"$x_* = 1 - 2\zeta_0^2$", fontsize=7.4, color=PLUM, fontweight="bold", ha="center")
    axins_b5.text(1.12, 0.14, r"$x_* \equiv 0$", fontsize=7.5, color="#0F5132", fontweight="bold", ha="center")
    axins_b5.text(0.75, 0.93, r"$\zeta_0 = 1/\sqrt{2}$", fontsize=6.9, color=CRIMSON, ha="left", va="center")
    axins_b5.set_xlim(0.0, 1.52)
    axins_b5.set_ylim(-0.07, 1.12)
    axins_b5.set_xticks([0.0, 0.5, 1.0, 1.5])
    axins_b5.set_yticks([0.0, 0.5, 1.0])
    axins_b5.tick_params(labelsize=7.0, length=2.3)
    axins_b5.set_xlabel(r"Damping ratio $\zeta_0$", fontsize=7.2, labelpad=1.0)
    axins_b5.set_ylabel(r"Peak $x_* = \Omega_*^2/\omega_0^2$", fontsize=7.2, labelpad=1.4)
    axins_b5.set_title(r"Interior Spectral Peak Locus", fontsize=7.5, pad=2.5)
    for spine in axins_b5.spines.values():
        spine.set_edgecolor("#4A5568")
        spine.set_linewidth(0.75)

    ax2.legend(loc="lower left", bbox_to_anchor=(0.01, 0.015), fontsize=7.2, borderpad=0.30, labelspacing=0.20)
    ax2.set_xlim(0.0, 1.54)
    ax2.set_ylim(0.55, 14.8)
    ax2.set_yticks([1.0, 2.0, 5.0, 10.0])
    ax2.set_yticklabels(["1", "2", "5", "10"])
    ax2.yaxis.set_minor_formatter(NullFormatter())
    ax2.set_xlabel(r"Damping ratio $\zeta_0 = \gamma_M / \omega_0$ ($m_1 = 10,\; m_2 = 1$)")
    ax2.set_ylabel(r"Peak effective mass $\sup_\Omega M_{\mathrm{eff}}^{(N=2)}(\Omega)$", color=NAVY)
    ax2.tick_params(axis="y", colors=NAVY, right=False)
    ax2.set_title(r"Two-Mass ($N\!=\!2$) Finite-Damping Spectral Saturation", pad=7)
    add_panel_label(ax2, "(b)")

    fig.subplots_adjust(left=0.065, right=0.925, top=0.91, bottom=0.13, wspace=0.25)
    return save_figure(fig, "fig5_symmetric_continuum_and_finite_damping")


# =============================================================================
# CLI ENTRY POINT
# =============================================================================

def main():
    parser = argparse.ArgumentParser(description="Generate JMPS publication figures for Flagship B (V2 pure read-and-plot).")
    parser.add_argument(
        "--fig", nargs="*", type=int, default=[1, 2, 3, 4, 5],
        help="Subset of figure numbers (1..5) to generate. Defaults to all 5.",
    )
    args = parser.parse_args()

    t0 = time.time()
    apply_jmps_style()
    with open(DATA_PATH, "r") as f:
        data = json.load(f)

    dispatch = {
        1: make_fig1,
        2: make_fig2,
        3: make_fig3,
        4: make_fig4,
        5: make_fig5,
    }
    generated = []
    for num in args.fig:
        if num in dispatch:
            generated.append(dispatch[num](data))

    print(f"\nDone generating {len(generated)} figure(s) in {time.time() - t0:.2f}s (pure read-and-plot).")


if __name__ == "__main__":
    main()
