#!/usr/bin/env python3
"""
Early Intuition & Spectral-Mechanism Figures (300 DPI PNG + PDF) for:
  "When Does Optimizing Excitation Commute With the Rigid-Plastic Limit?
   Continuum Acoustic Radiation, Sharp Commutation Thresholds, and Frequency-Domain Duality"

ZERO-SOLVE PLOTTING SCRIPT:
Reads all reduced stationary-contact candidate points strictly from `flagship_b_data.json`
and evaluates only exact closed-form elementary expressions from Theorems 1A & 2 and
Proposition 1.1. Produces:
  1. figures/fig0a_continuum_commutation_mechanism.png  (Paper Figure 1, §1.1)
  2. figures/fig0b_tricritical_and_comb_extinction.png  (Paper Figure 2, §2.4)
"""

import json
import math
import os
import numpy as np

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as mpatches
from matplotlib.patches import FancyBboxPatch

CODE_DIR = os.path.dirname(os.path.abspath(__file__))
PAPER_DIR = os.path.dirname(CODE_DIR)
FIG_DIR = os.path.join(PAPER_DIR, "figures")
DATA_PATH = os.path.join(CODE_DIR, "flagship_b_data.json")

# Palette matched to generate_figures.py (colorblind-safe JMPS serif style)
NAVY = "#1B365D"
CRIMSON = "#C0392B"
TEAL = "#00796B"
AMBER = "#D97706"
STEEL = "#3B7EA1"
SLATE = "#4A5568"
LIGHT_GRAY = "#CBD5E0"


def apply_style():
    plt.rcParams.update({
        "font.family": "serif",
        "font.serif": ["STIXGeneral", "DejaVu Serif"],
        "mathtext.fontset": "stix",
        "font.size": 10.2,
        "axes.labelsize": 10.6,
        "axes.titlesize": 10.7,
        "axes.titleweight": "normal",
        "axes.linewidth": 0.85,
        "axes.edgecolor": "#2D3748",
        "axes.grid": True,
        "grid.color": "#CBD5E0",
        "grid.alpha": 0.45,
        "grid.linewidth": 0.55,
        "xtick.labelsize": 9.4,
        "ytick.labelsize": 9.4,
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
        "legend.framealpha": 0.96,
        "legend.edgecolor": "#CBD5E0",
        "legend.fancybox": False,
        "lines.linewidth": 1.95,
        "lines.markersize": 5.5,
        "savefig.dpi": 300,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    })


def save_figure(fig, basename):
    os.makedirs(FIG_DIR, exist_ok=True)
    png_path = os.path.join(FIG_DIR, f"{basename}.png")
    pdf_path = os.path.join(FIG_DIR, f"{basename}.pdf")
    fig.savefig(png_path, dpi=300, bbox_inches="tight", pad_inches=0.08)
    fig.savefig(pdf_path, bbox_inches="tight", pad_inches=0.08)
    plt.close(fig)
    print(f"  Saved {basename}.png and .pdf")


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
        res[nodal] = ((1.0 - alpha) / alpha) * (2.0 / (ts[nodal] ** 2))
    out[~small] = res
    return out


def compute_exact_spec_ratio_beta0(alpha, th_grid):
    m = M_eff_inf(alpha, th_grid)
    lam_spec = float(np.min(8.0 / m))
    lam_rp = 8.0 / (1.0 - alpha)
    return lam_spec / lam_rp


def find_beta_c_spec(alpha, th_grid):
    rp = 8.0 / (1.0 - alpha)
    m = M_eff_inf(alpha, th_grid)
    xi = th_grid / (0.5 * np.pi)
    mask = xi > 1e-6
    req = (rp * m[mask] / 8.0 - 1.0) / (xi[mask] ** 2)
    return math.sqrt(max(0.0, float(np.max(req))))


# =============================================================================
# FIGURE 1: CONTINUUM MECHANISM SCHEMATIC + BROADBAND NORMALIZED RATIO
# =============================================================================

def make_fig0a(data):
    print("Generating fig0a_continuum_commutation_mechanism...")
    pd = data["module2_Ginf_radiation"]["phase_diagram"]
    dense = data["module2_Ginf_radiation"]["dense_radiation_curve_M512"]
    ac = data["module2_Ginf_radiation"]["alpha_crit"]

    alpha_M1 = ac["M1"]
    alpha_cand = ac["cont_multi"]

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(12.4, 4.95),
        gridspec_kw={"width_ratios": [1.06, 1.14], "wspace": 0.21},
    )

    # -------------------------------------------------------------------------
    # PANEL (a): Clean Physical & PDE Schematic (Explicit Scope Separation!)
    # -------------------------------------------------------------------------
    ax1.set_xlim(-0.1, 11.05)
    ax1.set_ylim(-0.25, 10.15)
    ax1.axis("off")
    ax1.text(0.0, 10.25, "(a)", fontsize=12.0, fontweight="bold", color="#1A202C", va="bottom", ha="left")
    ax1.set_title("1D Elastoplastic Wave Continuum & Competing Regimes", fontsize=10.6, pad=10)

    bx = 0.88
    bw = 1.30
    y0, y1 = 2.00, 8.80
    yf = y0 + 0.65 * (y1 - y0)

    # Clamped ground hatching
    ax1.plot([bx - 0.50, bx + bw + 0.50], [y0, y0], color="#1A202C", lw=2.2)
    for hx in np.linspace(bx - 0.40, bx + bw + 0.40, 8):
        ax1.plot([hx, hx - 0.20], [y0, y0 - 0.34], color="#4A5568", lw=0.95)
    ax1.text(bx + bw / 2, y0 - 0.58, r"Base $x=0$: $w(0,t)=0$", fontsize=8.3, ha="center", va="top", color="#1A202C")

    # Base excitation arrow u(t)
    ax1.annotate(
        "", xy=(bx + bw + 0.58, y0 - 0.14), xytext=(bx - 0.58, y0 - 0.14),
        arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.45),
    )
    ax1.text(bx + bw / 2 + 0.30, 0.58, r"Base accel. $u(t)\in H_0^1(0,T)$", fontsize=8.5, fontweight="bold",
             color=CRIMSON, ha="center", va="center")
    ax1.text(bx + bw / 2 + 0.55, 0.02, r"$\mathcal{E}_{\tau_c}[u]=\int_0^T (u^2+\tau_c^2\dot{u}^2)\,dt,\;\beta=\tau_c\omega_1$",
             fontsize=8.0, color="#2D3748", ha="center", va="center")

    # Lower & upper elastic segments
    rect_lo = mpatches.Rectangle((bx, y0), bw, yf - y0 - 0.13, facecolor="#DCEAF7", edgecolor=NAVY, lw=1.4)
    ax1.add_patch(rect_lo)
    rect_hi = mpatches.Rectangle((bx, yf + 0.13), bw, y1 - (yf + 0.13), facecolor="#EBF4FF", edgecolor=NAVY, lw=1.4)
    ax1.add_patch(rect_hi)

    # Localized plastic fuse band
    rect_fuse = mpatches.Rectangle((bx - 0.06, yf - 0.13), bw + 0.12, 0.26,
                                   facecolor=CRIMSON, edgecolor="#7B1D1D", lw=1.1, zorder=5)
    ax1.add_patch(rect_fuse)

    # Bar labels (cleanly centered)
    ax1.text(bx + bw / 2, y1 + 0.22, r"Free roof $x=L$: $\sigma(L,t)=0$", fontsize=8.3, ha="center", va="bottom", color="#1A202C")
    ax1.text(bx + 0.50 * bw, y0 + 0.50 * (yf - y0),
             "Elastic\n" + r"$G=\kappa G_0$" + "\n" + r"$c_w=\sqrt{G/\rho}$",
             fontsize=7.3, ha="center", va="center", color=NAVY, linespacing=1.35)
    ax1.text(bx + 0.50 * bw, yf + 0.50 * (y1 - yf),
             "Upper\nblock\n" + r"$1-\alpha$",
             fontsize=7.6, ha="center", va="center", color=NAVY, linespacing=1.25)

    # Fuse height indicator on left
    ax1.annotate(
        "", xy=(bx - 0.28, yf), xytext=(bx - 0.28, y0),
        arrowprops=dict(arrowstyle="<->", color=SLATE, lw=0.95),
    )
    ax1.text(bx - 0.44, 0.5 * (y0 + yf), r"$x_0=\alpha L$", fontsize=8.5, color="#1A202C", ha="right", va="center", rotation=90)

    # Fuse label
    ax1.text(bx + bw + 0.15, yf + 0.12, "Plastic fuse", fontsize=7.6, color=CRIMSON, fontweight="bold", va="bottom", ha="left")
    ax1.text(bx + bw + 0.15, yf - 0.14, r"$[-\sigma_y^-,\sigma_y^+]$", fontsize=7.5, color=CRIMSON, va="top", ha="left")

    # Right side: Two cleanly framed regime boxes with honest PDE vs reduced scope
    box_x = 3.92
    box_w = 6.90

    box_rp = FancyBboxPatch(
        (box_x, 5.55), box_w, 3.70,
        boxstyle="round,pad=0.16", facecolor="#EDF7F5", edgecolor=TEAL, lw=1.4,
    )
    ax1.add_patch(box_rp)
    ax1.text(box_x + 0.22, 9.00, r"1. Proved PDE Commutation ($T\!\to\!\infty$ or $T_p$)",
             fontsize=8.6, fontweight="bold", color="#0F5132", va="top", ha="left")
    ax1.text(box_x + 0.22, 8.24,
             r"Rigid-plastic limit $\Lambda_{\mathrm{RP}}(\alpha) = 8\gamma_M\sigma_y^+ / (1-\alpha)$:" + "\n"
             r"  • All $\sigma_y^- \in (0,\infty]$: proved for $\beta \geq \beta_c^{\mathrm{spec}}(\alpha)$ (Thm. 1A)." + "\n"
             r"  • $\sigma_y^-<\infty,\; T,T_p=o(\sqrt{\kappa})$: proved for $\beta \geq \beta_c^{\mathrm{comb}}(\alpha)$" + "\n"
             r"    (all $\beta \geq 0$ when $\alpha \leq \alpha_{\mathrm{crit}}^{\mathrm{M1}} = 1 - 8/\pi^2$, Cor. 2.1).",
             fontsize=7.8, color="#1A202C", va="top", ha="left", linespacing=1.46)

    box_fly = FancyBboxPatch(
        (box_x, 1.25), box_w, 3.75,
        boxstyle="round,pad=0.16", facecolor="#FEF2F2", edgecolor=CRIMSON, lw=1.4,
    )
    ax1.add_patch(box_fly)
    ax1.text(box_x + 0.22, 4.76, r"2. Reduced Contact Model & Radiation ($\beta < \beta_c^{\mathrm{cand}}$)",
             fontsize=8.4, fontweight="bold", color="#9B1C1C", va="top", ha="left")
    ax1.text(box_x + 0.22, 4.00,
             r"Leading-order $G\to\infty$ resonant model (Thms. 3A–3C):" + "\n"
             r"  • Resonant pumping undercuts $\Lambda_{\mathrm{RP}}$ on upper fuses." + "\n"
             r"  • Commensurate odd modes ($c_m \neq 0$) radiate wave" + "\n"
             r"    energy: $R_{\mathrm{rad}}(\alpha,\beta) > 1$ (PDE recovery open, §4.4).",
             fontsize=7.8, color="#1A202C", va="top", ha="left", linespacing=1.46)

    ax1.annotate(
        "", xy=(box_x - 0.14, 7.20), xytext=(bx + bw + 0.90, yf + 0.44),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.2, connectionstyle="arc3,rad=-0.16"),
    )
    ax1.annotate(
        "", xy=(box_x - 0.14, 3.30), xytext=(bx + bw + 0.90, yf - 0.44),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.2, connectionstyle="arc3,rad=0.16"),
    )

    # -------------------------------------------------------------------------
    # PANEL (b): Broadband (beta = 0) Normalized Action Ratio vs. alpha
    # -------------------------------------------------------------------------
    th_grid = np.linspace(0.0, 3.0 * np.pi, 30001)
    a_dense = np.linspace(0.02, 0.99, 260)
    r_comb = np.minimum(1.0, (np.pi ** 2) * (1.0 - a_dense) / 8.0)
    r_spec = np.array([compute_exact_spec_ratio_beta0(a, th_grid) for a in a_dense])

    a_arc = np.array([r["alpha"] for r in dense] + [0.99])
    lam_arc = np.array([r["lam_multi"] for r in dense] + [pd[-1]["Lambda_fly_multi_0"]])
    order = np.argsort(a_arc)
    a_arc, lam_arc = a_arc[order], lam_arc[order]
    keep = np.concatenate(([True], np.diff(a_arc) > 1e-6))
    a_arc, lam_arc = a_arc[keep], lam_arc[keep]
    r_cand_arc = lam_arc / (8.0 / (1.0 - a_arc))

    ax2.axhspan(1.0, 1.46, color="#E6F4F1", alpha=0.48, zorder=0)
    ax2.axhspan(0.0, 1.0, color="#FEF2F2", alpha=0.38, zorder=0)
    ax2.axhline(1.0, color=CRIMSON, ls="--", lw=1.6, zorder=3,
                label=r"RP ceiling $\Lambda_{\mathrm{RP}}(\alpha)=8\gamma_M\sigma_y^+/(1-\alpha)$")

    ax2.plot(a_dense, r_spec, color=AMBER, ls=":", lw=1.95, zorder=4,
             label=r"Proved PDE spectral LB $\Lambda_{\mathrm{spec}}^{\mathrm{cont}}(0)/\Lambda_{\mathrm{RP}}$ (Thm. 1A)")
    ax2.plot(a_dense, r_comb, color=TEAL, ls="-", lw=2.0, zorder=5,
             label=r"Proved PDE comb LB $\Lambda_{\mathrm{comb}}(0)/\Lambda_{\mathrm{RP}}$ (Thm. 2)")
    ax2.plot(a_arc, r_cand_arc, color=NAVY, ls="-", lw=2.35, zorder=6,
             label=r"Reduced multi-harm. cand. $\Lambda_{\mathrm{fly}}^{\mathrm{cand}}(0)/\Lambda_{\mathrm{RP}}$ (Thm. 3C)")

    ax2.axvline(alpha_M1, color=TEAL, ls=":", lw=1.0, alpha=0.75, zorder=2)
    ax2.axvline(alpha_cand, color=NAVY, ls=":", lw=1.0, alpha=0.75, zorder=2)

    pts = [
        (alpha_M1, 1.0, TEAL, "o"),
        (alpha_cand, 1.0, NAVY, "s"),
        (0.50, (32.0 / 3.0) / 16.0, NAVY, "D"),
        (0.80, 10.108023 / 40.0, CRIMSON, "o"),
    ]
    for px, py, col, mk in pts:
        ax2.scatter([px], [py], s=44, color=col, marker=mk, edgecolors="white", linewidths=0.75, zorder=8)

    # Clean, de-cluttered, scope-accurate annotations
    ax2.annotate(
        r"Proved $\alpha_{\mathrm{crit}}^{\mathrm{M1}}=0.1894$" + "\n" + r"($\sigma_y^-<\infty,\; T,T_p=o(\sqrt{\kappa})$)",
        xy=(alpha_M1, 1.0), xytext=(0.03, 0.72),
        fontsize=7.65, color=TEAL, fontweight="bold", ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="#B2DFDB", alpha=0.96),
        zorder=9,
    )
    ax2.annotate(
        r"Reduced $\alpha_{\mathrm{crit}}^{\mathrm{cand}}\approx 0.2494$" + "\n" + r"($+31.7\%$ rad. shift)",
        xy=(alpha_cand, 1.0), xytext=(0.135, 1.335),
        fontsize=7.65, color=NAVY, fontweight="bold", ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.95, connectionstyle="arc3,rad=-0.12"),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec=LIGHT_GRAY, alpha=0.96),
        zorder=9,
    )
    ax2.annotate(
        r"Mid-bar $\alpha=\frac{1}{2}$: exact $\frac{2}{3}$" + "\n" + r"(reduced $\Lambda=\frac{32}{3}\gamma_M\sigma_y^+$)",
        xy=(0.50, 2.0 / 3.0), xytext=(0.61, 0.80),
        fontsize=7.8, color=NAVY, ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec=LIGHT_GRAY, alpha=0.96),
        zorder=9,
    )
    ax2.annotate(
        r"$\alpha=0.80$ (reduced cand.)" + "\n" + r"$0.253\times\Lambda_{\mathrm{RP}}$ ($3.96\times$ below RP)",
        xy=(0.80, 10.108023 / 40.0), xytext=(0.43, 0.29),
        fontsize=7.85, color=CRIMSON, fontweight="bold", ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.18", fc="white", ec="#FEB2B2", alpha=0.96),
        zorder=9,
    )
    ax2.text(0.84, 0.04,
             r"Roof $\alpha\to 1^-$: ratio $\to 0$" + "\n" + r"(unnorm. reduced $\Lambda\to 10\gamma_M\sigma_y^+$)",
             fontsize=7.45, color=NAVY, ha="right", va="bottom",
             bbox=dict(boxstyle="round,pad=0.16", fc="white", ec=LIGHT_GRAY, alpha=0.94))

    ax2.set_xlim(0.0, 1.0)
    ax2.set_ylim(0.0, 1.45)
    ax2.set_xlabel(r"Normalized plastic interface location $\alpha = x_0 / L$")
    ax2.set_ylabel(r"Ratio to RP floor: $\Lambda(\alpha,0)\,/\,\Lambda_{\mathrm{RP}}(\alpha)$")
    ax2.set_title(r"Broadband ($\beta=0$) PDE Floors vs. Reduced Candidate", fontsize=10.6, pad=10)
    ax2.legend(loc="upper right", fontsize=7.3, handlelength=2.0, borderpad=0.40)
    ax2.text(-0.11, 1.045, "(b)", transform=ax2.transAxes, fontsize=12.0, fontweight="bold", color="#1A202C", va="bottom")

    save_figure(fig, "fig0a_continuum_commutation_mechanism")


# =============================================================================
# FIGURE 2: GLOBAL TRICRITICALITY + FOUR-BAND COMB EXTINCTION
# =============================================================================

def make_fig0b(data):
    print("Generating fig0b_tricritical_and_comb_extinction...")
    m1 = data["module1_spectral"]
    alpha_tri = m1["alpha_tri"]
    beta_tri = m1["beta_tri"]

    th_grid = np.linspace(0.0, 3.0 * np.pi, 30001)
    bc_025 = 0.5 * np.pi * 0.25
    bc_060 = find_beta_c_spec(0.60, th_grid)
    bc_080 = find_beta_c_spec(0.80, th_grid)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.2, 4.85), gridspec_kw={"wspace": 0.23})

    # -------------------------------------------------------------------------
    # PANEL (a): Proposition 1.1 Exact Landau-Style Tricritical Transition
    # -------------------------------------------------------------------------
    xi = np.linspace(0.0, 1.28, 1200)
    th = 0.5 * np.pi * xi

    curves = [
        (0.25, bc_025, TEAL, "--", r"Sub-tricritical $\alpha=0.25$ ($\beta_c^{\mathrm{spec}}=0.3927$)"),
        (alpha_tri, beta_tri, AMBER, "-", r"Tricritical $\alpha_{\mathrm{tri}}=0.3873$ ($\beta_{\mathrm{tri}}=0.6083$)"),
        (0.60, bc_060, STEEL, "-.", r"First-order $\alpha=0.60$ ($\beta_c^{\mathrm{spec}}=1.0309$, $\xi_{\mathrm{jump}}=0.861$)"),
        (0.80, bc_080, NAVY, "-", r"First-order $\alpha=0.80$ ($\beta_c^{\mathrm{spec}}=1.7639$, $\xi_{\mathrm{jump}}=0.948$)"),
    ]

    ax1.axhline(1.0, color=CRIMSON, ls=":", lw=1.4, zorder=2, label=r"RP threshold $= 1.00$ ($\Lambda_{\mathrm{spec}}=\Lambda_{\mathrm{RP}}$)")
    for a, b, col, ls, lab in curves:
        y = (1.0 - a) * (1.0 + (b * xi) ** 2) / M_eff_inf(a, th)
        ax1.plot(xi, y, color=col, ls=ls, lw=2.1 if col in (NAVY, AMBER) else 1.8, label=lab, zorder=4)

    ax1.scatter([0.0, 0.94782], [1.0, 1.0], s=50, color=CRIMSON, edgecolors="white", lw=0.8, zorder=7)

    ax1.annotate(
        r"Sixth-order flat trough" + "\n" + r"($O(\theta^6)$, $p(\alpha_{\mathrm{tri}})=0$)",
        xy=(0.24, 1.0002), xytext=(0.24, 0.946),
        fontsize=8.0, color="#92400E", ha="center", va="top",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.17", fc="#FFFBEB", ec="#F59E0B", alpha=0.96),
        zorder=9,
    )
    ax1.annotate(
        r"Coexisting jump min" + "\n" + r"$\xi_{\mathrm{jump}}=0.9478$",
        xy=(0.94782, 1.0), xytext=(0.76, 0.946),
        fontsize=8.1, fontweight="bold", color=NAVY, ha="center", va="top",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.17", fc="white", ec=LIGHT_GRAY, alpha=0.96),
        zorder=9,
    )
    ax1.annotate(
        "Double-well barrier\n(first-order jump)",
        xy=(0.46, 1.164), xytext=(0.20, 1.195),
        fontsize=8.0, color=NAVY, ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.17", fc="white", ec=LIGHT_GRAY, alpha=0.95),
        zorder=9,
    )

    ax1.set_xlim(-0.02, 1.26)
    ax1.set_ylim(0.885, 1.355)
    ax1.set_xlabel(r"Normalized excitation frequency $\xi = \omega / \omega_1(\kappa)$")
    ax1.set_ylabel(r"Normalized cost $(1-\alpha)(1+\beta_c^2\xi^2)\,/\,M_{\mathrm{eff}}(\alpha,\frac{\pi}{2}\xi)$")
    ax1.set_title(r"Global Tricritical Transition at $\beta = \beta_c^{\mathrm{spec}}(\alpha)$ (Prop. 1.1)", fontsize=10.6, pad=10)
    ax1.legend(loc="upper left", fontsize=7.55, handlelength=2.05, borderpad=0.40)
    ax1.text(-0.11, 1.045, "(a)", transform=ax1.transAxes, fontsize=12.0, fontweight="bold", color="#1A202C", va="bottom")

    # -------------------------------------------------------------------------
    # PANEL (b): M_eff(0.80, theta) & Theorem 2 Four-Band Extinction Partition
    # -------------------------------------------------------------------------
    xi2 = np.linspace(0.0, 4.35, 3000)
    m08 = M_eff_inf(0.80, 0.5 * np.pi * xi2)

    ax2.axvspan(0.0, 0.22, color="#D1FAE5", alpha=0.72, zorder=0, label=r"$\mathcal{N}_0$ (DC band; width illustrative)")
    for k_idx, xm in enumerate([1.0, 3.0]):
        ax2.axvspan(xm - 0.10, xm + 0.10, color="#DBEAFE", alpha=0.82, zorder=0,
                    label=r"$\mathcal{N}_{\mathrm{res}}$ (odd comb $m=1,3,\dots$)" if k_idx == 0 else None)
    for k_idx, xb in enumerate([1.25, 3.75]):
        ax2.axvspan(xb - 0.08, xb + 0.08, color="#FEF3C7", alpha=0.85, zorder=0,
                    label=r"$\mathcal{N}_{\mathrm{base}}$ (open-fuse $\frac{2j-1}{\alpha}$)" if k_idx == 0 else None)

    ax2.axhline(8.0 / (np.pi ** 2), color=TEAL, ls="--", lw=1.5, zorder=3,
                label=r"Mode-1 comb $8/\pi^2 = 0.8106$")
    ax2.axhline(0.20, color=CRIMSON, ls=":", lw=1.4, zorder=3,
                label=r"RP floor $1-\alpha = 0.2000$")

    ax2.plot(xi2, m08, color=NAVY, lw=2.25, zorder=5,
             label=r"$M_{\mathrm{eff}}(0.80, \frac{\pi}{2}\xi)$ (Thm. 1A)")

    ax2.scatter([1.0], [8.0 / (np.pi ** 2)], s=46, color=TEAL, edgecolors="white", lw=0.75, zorder=7)
    ax2.scatter([1.06249], [0.83520], s=56, marker="*", color=CRIMSON, edgecolors="#1A202C", lw=0.45, zorder=8)
    ax2.scatter([1.25], [0.8 * 8.0 / (np.pi ** 2)], s=40, color=AMBER, edgecolors="#1A202C", lw=0.5, zorder=7)
    ax2.scatter([3.0], [8.0 / (9.0 * np.pi ** 2)], s=40, color=TEAL, edgecolors="white", lw=0.7, zorder=7)

    # Clean, strictly separated callouts with generous whitespace
    ax2.annotate(
        r"Off-resonant peak $\xi_{\mathrm{spec}}=1.0625\in\Omega_{\mathrm{nr}}$" + "\n"
        + r"(signed work extinguished by Thm. 2)",
        xy=(1.06249, 0.83520), xytext=(0.06, 1.035),
        fontsize=7.65, fontweight="bold", color=CRIMSON, ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0, connectionstyle="arc3,rad=-0.10"),
        bbox=dict(boxstyle="round,pad=0.17", fc="#FEF2F2", ec="#FEB2B2", alpha=0.96),
        zorder=9,
    )
    ax2.annotate(
        r"Open-fuse zero $\xi=\frac{1}{\alpha}=1.25$" + "\n" + r"$M_{\mathrm{eff}}=\frac{8\alpha}{\pi^2}=0.6485<\frac{8}{\pi^2}$",
        xy=(1.25, 0.64846), xytext=(1.78, 0.455),
        fontsize=7.75, color="#92400E", ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.95, connectionstyle="arc3,rad=-0.10"),
        bbox=dict(boxstyle="round,pad=0.17", fc="#FFFBEB", ec="#F59E0B", alpha=0.96),
        zorder=9,
    )
    ax2.annotate(
        r"Mode 3 ($\xi=3$): $\frac{8}{9\pi^2}=0.090$",
        xy=(3.0, 0.09006), xytext=(3.18, 0.295),
        fontsize=7.75, color=TEAL, ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.16", fc="white", ec="#B2DFDB", alpha=0.96),
        zorder=9,
    )
    ax2.text(1.42, 0.042,
             r"White bands $\Omega_{\mathrm{nr}}$: signed $D_{\mathrm{nr}}\to 0$ ($T,T_p=o(\sqrt{\kappa}),\;\sigma_y^-<\infty$)",
             fontsize=7.55, color="#1A202C", ha="center", va="bottom",
             bbox=dict(boxstyle="round,pad=0.16", fc="white", ec="#A0AEC0", alpha=0.96))

    ax2.set_xlim(0.0, 4.30)
    ax2.set_ylim(0.0, 1.15)
    ax2.set_xlabel(r"Normalized excitation frequency $\xi = \omega / \omega_1(\kappa)$")
    ax2.set_ylabel(r"Continuum effective mass $M_{\mathrm{eff}}(0.80, \frac{\pi}{2}\xi)$")
    ax2.set_title(r"Spectral Efficiency & Four-Band Extinction ($\alpha=0.80$)", fontsize=10.6, pad=10)
    ax2.legend(loc="upper right", fontsize=7.45, handlelength=1.8, borderpad=0.38)
    ax2.text(-0.11, 1.045, "(b)", transform=ax2.transAxes, fontsize=12.0, fontweight="bold", color="#1A202C", va="bottom")

    save_figure(fig, "fig0b_tricritical_and_comb_extinction")


def main():
    apply_style()
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    make_fig0a(data)
    make_fig0b(data)
    print("Done generating 00d early figures.")


if __name__ == "__main__":
    main()
