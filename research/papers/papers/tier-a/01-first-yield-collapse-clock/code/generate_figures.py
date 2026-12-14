#!/usr/bin/env python3
"""
Generate all 5 publication-grade figures (300 DPI PNG + vector PDF) for Flagship A (ARMA):
  "First Yield Sets the Exponential Clock for Eventual Collapse: Exact Small-Noise
   Asymptotics, Eyring-Kramers Prefactor, and Discontinuous Hardening Phase Transition
   for Elastoplastic P-Delta Systems"

Strictly reads verified numerical data from:
  papers/tier-a/01-first-yield-collapse-clock/code/flagship_a_data.json

Run from /home/unbalancedparen/projects/research-structural-engineering:
  OMP_NUM_THREADS=4 OPENBLAS_NUM_THREADS=4 NUMBA_NUM_THREADS=4 \
  uv run --with numpy --with scipy --with numba --with matplotlib \
      python3 papers/tier-a/01-first-yield-collapse-clock/code/generate_figures.py
"""

import json
import math
import os
import sys
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch
from mpl_toolkits.axes_grid1.inset_locator import inset_axes
from scipy.linalg import expm

CODE_DIR = os.path.dirname(os.path.abspath(__file__))
if CODE_DIR not in sys.path:
    sys.path.insert(0, CODE_DIR)

from verify_flagship_a import (
    classify_runaway_basin_1d,
    exact_c_od,
    exact_M_sigma,
    solve_exact_od_phys,
)


# =============================================================================
# PATHS & PUBLICATION STYLE
# =============================================================================

PAPER_DIR = os.path.dirname(CODE_DIR)
DATA_PATH = os.path.join(CODE_DIR, "flagship_a_data.json")
FIG_DIR = os.path.join(PAPER_DIR, "figures")
os.makedirs(FIG_DIR, exist_ok=True)

# Cohesive colorblind-safe ARMA / PNAS palette
NAVY = "#1B3B6F"
CRIMSON = "#B83227"
TEAL = "#0F766E"
AMBER = "#D97706"
PURPLE = "#6D28D9"
SLATE = "#475569"
SOFT_NAVY = "#DCE7F5"
SOFT_RED = "#FCE8E6"
SOFT_GREEN = "#E0F2EE"
SOFT_AMBER = "#FEF3C7"


def configure_style():
    plt.rcParams.update({
        "font.family": "STIXGeneral",
        "mathtext.fontset": "stix",
        "font.size": 10.5,
        "axes.titlesize": 11.5,
        "axes.titleweight": "bold",
        "axes.labelsize": 11.0,
        "xtick.labelsize": 9.8,
        "ytick.labelsize": 9.8,
        "legend.fontsize": 8.5,
        "legend.frameon": True,
        "legend.facecolor": "white",
        "legend.edgecolor": "#CBD5E1",
        "legend.framealpha": 0.96,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.linewidth": 0.9,
        "axes.edgecolor": "#334155",
        "xtick.color": "#1E293B",
        "ytick.color": "#1E293B",
        "text.color": "#0F172A",
        "axes.grid": True,
        "grid.color": "#CBD5E1",
        "grid.linewidth": 0.6,
        "grid.alpha": 0.55,
        "grid.linestyle": "--",
        "savefig.dpi": 300,
        "pdf.fonttype": 42,
        "ps.fonttype": 42,
    })


def save_figure(fig, stem):
    png_path = os.path.join(FIG_DIR, f"{stem}.png")
    pdf_path = os.path.join(FIG_DIR, f"{stem}.pdf")
    fig.savefig(png_path, dpi=300, bbox_inches="tight", pad_inches=0.08)
    fig.savefig(pdf_path, bbox_inches="tight", pad_inches=0.08)
    plt.close(fig)
    print(f"Saved: {png_path} and {pdf_path}")


def panel_label(ax, label, x=-0.11, y=1.05):
    ax.text(
        x, y, label, transform=ax.transAxes,
        fontsize=12.5, fontweight="bold", va="bottom", ha="left",
        color="#0F172A",
    )


# =============================================================================
# EXACT ANALYTIC HELPERS
# =============================================================================

def kramers_log_T_cons(inv_eps, theta, c=1.0, alpha=0.0):
    """Exact 2nd-order Kramers mean escape time log E[tau] over +/- q_coll."""
    w0 = math.sqrt(1.0 - theta)
    wb = math.sqrt(theta - alpha)
    S_cons = c * (1.0 - theta) * (1.0 - alpha) / (theta - alpha)
    lam_p = 0.5 * (-c + math.sqrt(c * c + 4.0 * wb * wb))
    pref = (math.pi * wb) / (lam_p * w0)
    return math.log(pref) + S_cons * inv_eps


def compute_three_phase_trajectory(theta=0.2, alpha=0.0, c=1.0, p_start=1.0, dp=0.0625, dt=0.0005):
    """Exact 3-phase trajectory from Lemma 3.2 in (z = q - q_eq(p(t)), v) coordinates."""
    a, b = 1.0 - theta, theta - alpha

    # Phase 2 backward RK4: y'' + c y' = F_+(p_start + dp - y)
    y, dy = 0.0, 0.0
    ys = [0.0]
    dys = [0.0]
    while y < dp:
        def f2(yy, dyy):
            return dyy, (a - b * (p_start + dp - yy)) - c * dyy
        k1 = f2(y, dy)
        k2 = f2(y + 0.5 * dt * k1[0], dy + 0.5 * dt * k1[1])
        k3 = f2(y + 0.5 * dt * k2[0], dy + 0.5 * dt * k2[1])
        k4 = f2(y + dt * k3[0], dy + dt * k3[1])
        y_n = y + (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        dy_n = dy + (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        if y_n >= dp:
            frac = (dp - y) / (y_n - y)
            ys.append(dp)
            dys.append(dy + frac * (dy_n - dy))
            break
        y, dy = y_n, dy_n
        ys.append(y)
        dys.append(dy)

    v1 = dys[-1]
    p_p2 = p_start + dp - np.array(ys[::-1])
    z_p2 = 1.0 - (b / a) * p_p2
    v_p2 = np.array(dys[::-1])

    # Phase 1 backward RK4: free damped linear oscillator from (q = p_start + 1, v = -v1)
    q_eq0 = ((a + b) / a) * p_start
    T1 = 22.0
    n1 = int(T1 / dt)
    qt, vt = p_start + 1.0, -v1
    q_rev = np.empty(n1 + 1)
    v_rev = np.empty(n1 + 1)
    q_rev[0], v_rev[0] = qt, vt
    for i in range(n1):
        def f1(qq, vv):
            return vv, -c * vv - a * (qq - q_eq0)
        k1 = f1(qt, vt)
        k2 = f1(qt + 0.5 * dt * k1[0], vt + 0.5 * dt * k1[1])
        k3 = f1(qt + 0.5 * dt * k2[0], vt + 0.5 * dt * k2[1])
        k4 = f1(qt + dt * k3[0], vt + dt * k3[1])
        qt += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        vt += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        q_rev[i + 1], v_rev[i + 1] = qt, vt

    z_p1 = q_rev[::-1] - q_eq0
    v_p1 = -v_rev[::-1]

    # Phase 3 forward RK4: u = 0 free damped rebound at p_new = p_start + dp
    p_new = p_start + dp
    q_eq1 = ((a + b) / a) * p_new
    T3 = 18.0
    n3 = int(T3 / dt)
    qt, vt = p_new + 1.0, 0.0
    q_p3 = np.empty(n3 + 1)
    v_p3 = np.empty(n3 + 1)
    q_p3[0], v_p3[0] = qt, vt
    for i in range(n3):
        def f3(qq, vv):
            return vv, -c * vv - a * (qq - q_eq1)
        k1 = f3(qt, vt)
        k2 = f3(qt + 0.5 * dt * k1[0], vt + 0.5 * dt * k1[1])
        k3 = f3(qt + 0.5 * dt * k2[0], vt + 0.5 * dt * k2[1])
        k4 = f3(qt + dt * k3[0], vt + dt * k3[1])
        qt += (dt / 6.0) * (k1[0] + 2.0 * k2[0] + 2.0 * k3[0] + k4[0])
        vt += (dt / 6.0) * (k1[1] + 2.0 * k2[1] + 2.0 * k3[1] + k4[1])
        q_p3[i + 1], v_p3[i + 1] = qt, vt

    z_p3 = q_p3 - q_eq1
    return z_p1, v_p1, z_p2, v_p2, z_p3, v_p3


# =============================================================================
# FIGURE 1: FIRST-YIELD CLOCK, STOPPING EQUIVALENCE & BARRIER GEOMETRY
# =============================================================================

def make_fig1(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.4, 5.0), gridspec_kw={"wspace": 0.26})

    b1 = data["block1_stopping_equivalence"]["basin_equivalence"]
    d02 = b1["th0.2_c1.0"]
    d05 = b1["th0.5_c1.0"]

    def extract_series(block, key):
        inv_e = np.array([1.0 / p["eps"] for p in block["points"]])
        means = np.array([p[key]["mean"] for p in block["points"]])
        lo = np.array([p[key]["ci95"][0] for p in block["points"]])
        hi = np.array([p[key]["ci95"][1] for p in block["points"]])
        y = np.log(means)
        yerr = np.vstack([y - np.log(lo), np.log(hi) - y])
        return inv_e, y, yerr

    x02, y02_c, e02_c = extract_series(d02, "tau_coll")
    _, y02_b, _ = extract_series(d02, "tau_basin")
    _, y02_y, e02_y = extract_series(d02, "tau_yield")

    x05, y05_c, e05_c = extract_series(d05, "tau_coll")
    _, y05_b, _ = extract_series(d05, "tau_basin")

    l02_c = d02["fit_coll"]["lambda_wls"]
    l02_b = d02["fit_basin"]["lambda_wls"]
    l02_y = d02["fit_yield"]["lambda_wls"]
    l05_c = d05["fit_coll"]["lambda_wls"]
    l05_b = d05["fit_basin"]["lambda_wls"]
    r02_last = d02["points"][-1]["ratio_basin_to_coll"]["ratio"]
    r05_last = d05["points"][-1]["ratio_basin_to_coll"]["ratio"]

    xg_cons02 = np.linspace(0.4, 3.35, 100)
    yg_cons02 = kramers_log_T_cons(xg_cons02, theta=0.2, c=1.0)
    ax1.plot(
        xg_cons02, yg_cons02, color=CRIMSON, lw=2.3, ls="-",
        label=r"Cons. twin ($\theta=0.2$, Kramers $S_{\mathrm{cons}}=4.000$)",
        zorder=4,
    )

    xg_cons05 = np.linspace(1.0, 13.6, 100)
    yg_cons05 = kramers_log_T_cons(xg_cons05, theta=0.5, c=1.0)
    ax1.plot(
        xg_cons05, yg_cons05, color=CRIMSON, lw=1.75, ls="--", alpha=0.85,
        label=r"Cons. twin ($\theta=0.5$, Kramers $S_{\mathrm{cons}}=1.000$)",
        zorder=3,
    )

    xg02 = np.linspace(2.4, 10.2, 80)
    anch02_c = y02_c[-1] - 0.800 * x02[-1]
    ax1.plot(xg02, anch02_c + 0.800 * xg02, color=NAVY, lw=1.55, ls="-", alpha=0.88, zorder=2)

    anch02_y = y02_y[-1] - 0.800 * x02[-1]
    ax1.plot(xg02, anch02_y + 0.800 * xg02, color=SLATE, lw=1.15, ls=":", alpha=0.88, zorder=2)

    xg05 = np.linspace(2.6, 14.5, 80)
    anch05_c = y05_c[-1] - 0.500 * x05[-1]
    ax1.plot(xg05, anch05_c + 0.500 * xg05, color=AMBER, lw=1.55, ls="-", alpha=0.88, zorder=2)

    xw = np.linspace(1.3, 3.05, 40)
    ax1.fill_between(
        xw, anch02_c + 0.800 * xw, kramers_log_T_cons(xw, 0.2, 1.0),
        color=SOFT_RED, alpha=0.58, zorder=1,
    )

    ax1.errorbar(
        x02, y02_c, yerr=e02_c, fmt="o", ms=6.2, color=NAVY, mfc=NAVY, mec="white", mew=0.6,
        ecolor=NAVY, elinewidth=1.2, capsize=2.8, zorder=6,
        label=rf"EP $\tau_{{\mathrm{{coll}}}}$ ($\theta=0.2$, $\hat{{\Lambda}}={l02_c:.3f}$; th. $0.800$)",
    )
    ax1.plot(
        x02, y02_b, "D", ms=6.9, mfc="none", mec=TEAL, mew=1.45, zorder=7,
        label=rf"EP $\tau_{{\mathrm{{basin}}}}$ ($\theta=0.2$, $\hat{{\Lambda}}={l02_b:.3f}$; overlaps $\tau_{{\mathrm{{coll}}}}$)",
    )
    ax1.errorbar(
        x02, y02_y, yerr=e02_y, fmt="^", ms=5.0, color=SLATE, mfc="white", mec=SLATE, mew=1.1,
        ecolor=SLATE, elinewidth=0.9, capsize=2.2, zorder=5,
        label=rf"First yield $\tau_{{\mathrm{{yield}}}}$ ($\theta=0.2$, $\hat{{\Lambda}}={l02_y:.3f}$)",
    )
    ax1.errorbar(
        x05, y05_c, yerr=e05_c, fmt="s", ms=5.6, color=AMBER, mfc=AMBER, mec="white", mew=0.6,
        ecolor=AMBER, elinewidth=1.1, capsize=2.5, zorder=6,
        label=rf"EP $\tau_{{\mathrm{{coll}}}}$ ($\theta=0.5$, $\hat{{\Lambda}}={l05_c:.3f}$; th. $0.500$)",
    )
    ax1.plot(
        x05, y05_b, "D", ms=6.3, mfc="none", mec="#92400E", mew=1.15, zorder=7,
        label=rf"EP $\tau_{{\mathrm{{basin}}}}$ ($\theta=0.5$, $\hat{{\Lambda}}={l05_b:.3f}$; tail $0.500$)",
    )

    ax1.annotate(
        r"$5\times$ Action Gap" + "\n" + r"($S_{\mathrm{cons}}=4.0$ vs $S_{\mathrm{yield}}=0.8$)",
        xy=(2.55, 9.75), xytext=(3.95, 11.15),
        fontsize=8.4, fontweight="bold", color=CRIMSON, ha="left", va="center",
        bbox=dict(boxstyle="round,pad=0.26", fc="white", ec=CRIMSON, lw=0.85, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.05, connectionstyle="arc3,rad=0.12"),
    )
    ax1.text(11.35, 14.25, r"slope $1.000$", color=CRIMSON, fontsize=8.8, rotation=27, ha="center")
    ax1.text(10.05, 10.82, r"slope $0.800$", color=NAVY, fontsize=8.8, fontweight="bold", rotation=22, ha="left")
    ax1.text(12.25, 9.05, r"slope $0.500$", color="#B45309", fontsize=8.8, fontweight="bold", rotation=15, ha="center")

    ax1.text(
        0.97, 0.04,
        r"Observed $\mathbb{E}[\tau_{\mathrm{basin}}]/\mathbb{E}[\tau_{\mathrm{coll}}]$:" + "\n"
        + rf"$\theta=0.2$ ($\varepsilon=0.11$): ${r02_last:.5f}$" + "\n"
        + rf"$\theta=0.5$ ($\varepsilon=0.072$): ${r05_last:.5f}$",
        transform=ax1.transAxes, fontsize=8.3, ha="right", va="bottom",
        color=TEAL,
        bbox=dict(boxstyle="round,pad=0.32", fc="#F0FDFA", ec=TEAL, lw=0.85, alpha=0.96),
    )

    ax1.set_xlim(0.2, 14.8)
    ax1.set_ylim(2.2, 17.2)
    ax1.set_xlabel(r"Inverse noise variance $1/\varepsilon$")
    ax1.set_ylabel(r"$\log\,\mathbb{E}[\tau]$")
    ax1.set_title(r"Arrhenius Scaling & Stopping-Event Equivalence ($c=1.0$)")
    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=7.5,
               handlelength=2.0, borderpad=0.32, labelspacing=0.27)
    panel_label(ax1, "(a)")

    # --- Panel (b): Equilibrium-continuum barrier geometry V_+/-(p) on M_eq ---
    theta, alpha = 0.2, 0.0
    a, b = 1.0 - theta, theta - alpha
    p_coll = a / b  # 4.0
    p_grid = np.linspace(-p_coll, p_coll, 400)
    V_plus_norm = (1.0 - (b / a) * p_grid) ** 2
    V_minus_norm = (1.0 + (b / a) * p_grid) ** 2
    S_cons_ratio = (1.0 - alpha) / (theta - alpha)  # 5.0

    ax2.axhspan(S_cons_ratio, 5.75, color=SOFT_RED, alpha=0.65, zorder=0)
    p_pos = np.linspace(0.0, p_coll, 200)
    ax2.fill_between(
        p_pos, (1.0 - (b / a) * p_pos) ** 2, 1.0,
        color=SOFT_GREEN, alpha=0.55, zorder=1,
        label=r"Downhill forward corridor ($V_+(p)<V_+(0)<V_-(p)$)",
    )

    ax2.plot(p_grid, V_plus_norm, color=NAVY, lw=2.3,
             label=r"Forward barrier $V_+(p)/V_0 = (1 - \frac{\theta-\alpha}{1-\theta}\frac{p}{q_y})^2$", zorder=4)
    ax2.plot(p_grid, V_minus_norm, color=CRIMSON, lw=2.0, ls="--",
             label=r"Reverse barrier $V_-(p)/V_0 = (1 + \frac{\theta-\alpha}{1-\theta}\frac{p}{q_y})^2$", zorder=4)

    ax2.axhline(1.0, color=SLATE, lw=1.2, ls=":", zorder=3)
    ax2.axhline(S_cons_ratio, color=CRIMSON, lw=1.8, ls="-.", zorder=3)

    ax2.axvline(p_coll, color="#64748B", lw=1.0, ls=":", zorder=2)
    ax2.axvline(-p_coll, color="#64748B", lw=1.0, ls=":", zorder=2)
    ax2.plot([0.0], [1.0], "o", ms=7.2, color=NAVY, mec="white", mew=0.9, zorder=7)
    ax2.plot([-p_coll, p_coll], [0.0, 0.0], "X", ms=7.8, color=CRIMSON, mec="white", mew=0.6, zorder=7)

    hop_ps = [0.0, 0.85, 1.85, 2.95, 4.0]
    hop_vs = [(1.0 - (b / a) * pp) ** 2 for pp in hop_ps]
    ax2.plot(hop_ps[1:-1], hop_vs[1:-1], "o", ms=5.0, color=TEAL, mec="white", mew=0.7, zorder=6)
    for j in range(len(hop_ps) - 1):
        arr = FancyArrowPatch(
            (hop_ps[j] + 0.07, hop_vs[j] + 0.06),
            (hop_ps[j + 1] - 0.07, hop_vs[j + 1] + 0.08),
            connectionstyle="arc3,rad=-0.28",
            arrowstyle="-|>,head_length=5,head_width=3",
            color=TEAL, lw=1.35, zorder=6,
        )
        ax2.add_patch(arr)

    ax2.text(
        0.0, 5.18,
        r"Single-excursion lower bound: $S_{\mathrm{path}} \geq S_{\mathrm{cons}} = \frac{1-\alpha}{\theta-\alpha}S_{\mathrm{yield}} = 5\,S_{\mathrm{yield}}$",
        ha="center", va="bottom", fontsize=8.8, fontweight="bold", color=CRIMSON,
    )
    ax2.annotate(
        r"First-yield bottleneck" + "\n" + r"$B_\pm(0) = S_{\mathrm{yield}}$",
        xy=(0.0, 1.0), xytext=(-2.55, 1.48),
        fontsize=8.5, color=NAVY, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=NAVY, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.0),
    )
    ax2.annotate(
        r"Sequential downhill hops" + "\n" + r"($V_+(p)\downarrow 0$, reverse exp. suppressed)",
        xy=(2.20, 0.30), xytext=(2.58, 1.38),
        fontsize=8.3, fontweight="bold", color=TEAL, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.25", fc="#F0FDFA", ec=TEAL, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.0),
    )
    ax2.text(p_coll - 0.12, 0.20, r"$+p_{\mathrm{coll}}$", ha="right", va="bottom", fontsize=9.0, fontweight="bold", color=CRIMSON)
    ax2.text(-p_coll + 0.12, 0.20, r"$-p_{\mathrm{coll}}$", ha="left", va="bottom", fontsize=9.0, fontweight="bold", color=CRIMSON)

    ax2.set_xlim(-4.35, 4.35)
    ax2.set_ylim(-0.18, 5.75)
    ax2.set_xlabel(r"Locked plastic drift $p / q_y$ along $\mathcal{M}_{\mathrm{eq}} = [-p_{\mathrm{coll}},\, p_{\mathrm{coll}}]$")
    ax2.set_ylabel(r"Normalized barrier $V_\pm(p)/V_+(0) = B_\pm(p)/S_{\mathrm{yield}}$")
    ax2.set_title(r"Equilibrium-Continuum Barrier Geometry ($\theta=0.2, \alpha=0$)")
    ax2.legend(loc="upper center", bbox_to_anchor=(0.50, 0.87), fontsize=7.9, borderpad=0.35, labelspacing=0.3)
    panel_label(ax2, "(b)")

    save_figure(fig, "fig1_first_yield_clock_and_action_gap")


# =============================================================================
# FIGURE 2: TWO-SCALE 3-PHASE PROOF & SUPERMARTINGALE NON-REVERSAL (LEMMA 3.2)
# =============================================================================

def make_fig2(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.6, 5.1), gridspec_kw={"wspace": 0.26})

    b2_ill = data["block2_lemma32_verification"]["illustrative_macro_step_comparison"]
    f2a = b2_ill["fig2a_geometry"]

    # --- Panel (a): Exact 3-phase trajectory in (z = q - q_eq(p(t)), v) phase plane ---
    theta, alpha, c = 0.2, 0.0, 1.0
    a, b = 1.0 - theta, theta - alpha
    p_s = f2a["p_start"]      # 1.0
    dp = f2a["delta_prime"]   # 0.0625 = (b/(4a)) * p
    z1, v1, z2, v2, z3, v3 = compute_three_phase_trajectory(theta, alpha, c, p_start=p_s, dp=dp)

    p_end = p_s + dp
    dq_p0 = 1.0 - (b / a) * p_s
    dq_m1 = 1.0 + (b / a) * p_end
    E_t1 = f2a["E_el_t1_phase1_end"]
    Vp1 = f2a["E_el_t2_phase2_end_Vplus"]
    Vm1 = f2a["V_minus_end"]

    ax1.axvspan(dq_p0, 1.50, color=SOFT_NAVY, alpha=0.36, zorder=0)
    ax1.axvspan(-1.72, -dq_m1, color=SOFT_RED, alpha=0.46, zorder=0)
    ax1.axvline(dq_p0, color=NAVY, lw=1.15, ls="--", alpha=0.8, zorder=2)
    ax1.axvline(-dq_m1, color=CRIMSON, lw=1.35, ls="--", alpha=0.85, zorder=2)

    # Prominent reverse-wall non-reversal contour E_el = V_-(p + delta') AND Phase-3 start energy V_+(p + delta')
    ang = np.linspace(0.0, 2.0 * np.pi, 360)
    z_em = np.sqrt(2.0 * Vm1 / a) * np.cos(ang)
    v_em = np.sqrt(2.0 * Vm1) * np.sin(ang)
    z_ep = np.sqrt(2.0 * Vp1 / a) * np.cos(ang)
    v_ep = np.sqrt(2.0 * Vp1) * np.sin(ang)

    ax1.fill(z_em, v_em, color="#FEF2F2", alpha=0.35, zorder=1)
    ax1.plot(z_em, v_em, color=CRIMSON, lw=1.8, ls=":", zorder=2,
             label=rf"Non-reversal contour $E_{{\mathrm{{el}}}} = V_-(p+\delta') = {Vm1:.3f}$")
    ax1.fill(z_ep, v_ep, color=SOFT_GREEN, alpha=0.30, zorder=1)
    ax1.plot(z_ep, v_ep, color=TEAL, lw=1.25, ls="--", zorder=2,
             label=rf"Phase-3 energy $E_{{\mathrm{{el}}}}(t_2) = V_+(p+\delta') = {Vp1:.3f}$")

    # Plot the 3 exact phases
    ax1.plot(z1, v1, color=NAVY, lw=2.4, zorder=5,
             label=r"Phase 1: elastic launch ($u=2cv$)")
    ax1.plot(z2, v2, color=CRIMSON, lw=3.6, zorder=6,
             label=r"Phase 2: plastic slide ($p\to p+\delta'$)")
    ax1.plot(z3, v3, color=TEAL, lw=2.4, zorder=5,
             label=r"Phase 3: free rebound ($u=0$)")

    idx1 = int(len(z1) * 0.935)
    ax1.add_patch(FancyArrowPatch(
        (z1[idx1], v1[idx1]), (z1[idx1 + 80], v1[idx1 + 80]),
        arrowstyle="-|>,head_length=6.5,head_width=3.6",
        color=NAVY, lw=1.6, zorder=8,
    ))
    idx3 = int(len(z3) * 0.060)
    ax1.add_patch(FancyArrowPatch(
        (z3[idx3], v3[idx3]), (z3[idx3 + 80], v3[idx3 + 80]),
        arrowstyle="-|>,head_length=6.5,head_width=3.6",
        color=TEAL, lw=1.6, zorder=8,
    ))

    # Key state markers: equilibrium (0,0), Phase-1 end (t1), Phase-2 end (t2)
    ax1.plot([0.0], [0.0], "o", ms=6.0, color="#0F172A", mec="white", mew=0.8, zorder=9)
    ax1.plot([z2[0]], [v2[0]], "s", ms=6.2, color=CRIMSON, mec="white", mew=0.7, zorder=9)
    ax1.plot([z2[-1]], [v2[-1]], "D", ms=6.2, color=TEAL, mec="white", mew=0.7, zorder=9)

    ax1.text(-dq_m1 - 0.04, 0.25, "Reverse\nyield wall\n" + r"$-\Delta q_-$", color=CRIMSON,
             fontsize=8.0, ha="right", va="center", fontweight="bold")
    ax1.text(dq_p0 + 0.09, 1.07, "Forward\nyield wall\n" + r"$+\Delta q_+$", color=NAVY,
             fontsize=8.0, ha="left", va="center", fontweight="bold")

    # Clean Phase-1 / Phase-2 endpoint annotation showing true E_el(t1) > V_+(p+dp) but << V_-(p+dp)
    ax1.annotate(
        rf"Phase 1$\to$2 at $t_1$: $E_{{\mathrm{{el}}}}(t_1)={E_t1:.3f}$" + "\n"
        + r"$(+\Delta q_+(p), v_1)\to(+\Delta q_+(p+\delta'), 0)$ at $t_2$",
        xy=(z2[0], v2[0]), xytext=(-0.10, 0.85),
        fontsize=7.6, color=CRIMSON, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.23", fc="white", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=-0.10"),
    )
    ax1.annotate(
        r"Phase-3 free rebound ($t \geq t_2$):" + "\n"
        + rf"$E_{{\mathrm{{el}}}}(t)\leq V_+(p+\delta')={Vp1:.3f} \ll V_-={Vm1:.3f}$",
        xy=(z3[int(len(z3) * 0.08)], v3[int(len(z3) * 0.08)]), xytext=(-0.22, -0.94),
        fontsize=7.9, fontweight="bold", color=TEAL, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.25", fc="#F0FDFA", ec=TEAL, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.95, connectionstyle="arc3,rad=0.14"),
    )
    ax1.text(-0.08, -0.14, r"$(0,0)$", fontsize=8.3, color="#0F172A", ha="right", va="top")

    ax1.set_xlim(-1.72, 1.38)
    ax1.set_ylim(-1.28, 1.78)
    ax1.set_xlabel(r"Shifted displacement $z = q - q_{\mathrm{eq}}(p(t))$")
    ax1.set_ylabel(r"Velocity $v = \dot{q}$")
    ax1.set_title(r"Exact 3-Phase Path ($p=1.0,\; \delta'=\frac{b}{4a}p=0.0625,\; c=1.0$)")
    ax1.legend(loc="upper center", bbox_to_anchor=(0.50, 0.99), ncol=2, fontsize=7.1,
               columnspacing=0.8, handlelength=1.7, borderpad=0.32, labelspacing=0.26)
    panel_label(ax1, "(a)")

    # --- Panel (b): Illustrative macro-step comparison I_+(p0 -> p0 + dp') / S_yield vs dp'/p0 ---
    p0 = b2_ill["p0"]
    dp_two = b2_ill["delta_prime_two_scale"]
    S_y = b2_ill["S_yield"]
    y_two = b2_ill["two_scale_leg"]["I_over_Syield"]
    y_single = b2_ill["single_scale_ratio_to_Sy"]
    cap_ratio = b2_ill["target_outer_cap"] / S_y  # 0.9875

    ratios = np.linspace(0.0, 1.15, 300)
    dps = ratios * p0
    Bp0 = c * a * (1.0 - (b / a) * p0) ** 2
    W_pl = a * dps - 0.5 * b * ((p0 + dps) ** 2 - p0 ** 2)
    I_norm = (Bp0 + 2.0 * c * W_pl) / S_y

    idx_cross = np.argmin(np.abs(I_norm - 1.0))
    r_cross = ratios[idx_cross]
    r_two = dp_two / p0

    ax2.axhspan(1.0, 1.118, color=SOFT_RED, alpha=0.55, zorder=0)
    ax2.axvspan(0.0, b / (4.0 * a), color=SOFT_GREEN, alpha=0.68, zorder=0)
    ax2.axhspan(0.955, 1.0, color="#F8FAFC", alpha=0.4, zorder=0)

    ax2.axhline(1.0, color=CRIMSON, lw=1.6, ls="--", zorder=3,
                label=r"First-yield clock threshold $I_+ = S_{\mathrm{yield}}$")
    ax2.axhline(cap_ratio, color=TEAL, lw=1.35, ls=":", zorder=3,
                label=rf"Proof margin cap $(S_{{\mathrm{{yield}}}} - cbp_0)/S_{{\mathrm{{yield}}}} = {cap_ratio:.4f}$")
    ax2.axvline(b / (4.0 * a), color=TEAL, lw=1.1, ls="-.", alpha=0.8, zorder=2)

    ax2.plot(ratios, I_norm, color=NAVY, lw=2.4, zorder=4,
             label=r"Exact 3-phase action $I_+(p_0\to p_0+\delta')/S_{\mathrm{yield}}$")

    ax2.plot([r_two], [y_two], "o", ms=8.5, color=TEAL, mec="white", mew=1.0, zorder=7,
             label=rf"Illustrative two-scale step ($\delta'=\frac{{b}}{{4a}}p_0$, RK4): ${y_two:.3f} < 1$")
    ax2.plot([1.0], [y_single], "X", ms=9.5, color=CRIMSON, mec="white", mew=0.9, zorder=7,
             label=rf"Single-scale cell ($\delta'=p_0$, obstructed): ${y_single:.3f} > 1$")

    ax2.annotate(
        r"Single-scale obstruction" + "\n" + rf"$\delta'=p_0 \Rightarrow {y_single:.3f} > 1$",
        xy=(1.0, y_single), xytext=(0.86, 1.028),
        fontsize=8.5, fontweight="bold", color=CRIMSON, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.26", fc="white", ec=CRIMSON, lw=0.85, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.1, connectionstyle="arc3,rad=-0.10"),
    )
    ax2.annotate(
        r"Decoupled two-scale regime" + "\n" + rf"$\delta' = \frac{{b}}{{4a}}p_0 \Rightarrow {y_two:.3f} < 0.9875 < 1$",
        xy=(r_two, y_two), xytext=(0.55, 0.971),
        fontsize=8.5, fontweight="bold", color=TEAL, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.26", fc="#F0FDFA", ec=TEAL, lw=0.85, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.1, connectionstyle="arc3,rad=-0.10"),
    )
    ax2.text(0.031, 1.015, r"$\delta'\leq\frac{b}{4a}p_0$", color=TEAL, fontsize=8.0, fontweight="bold",
             rotation=90, ha="center", va="bottom")
    ax2.annotate(
        r"obstruction onset ($\delta'/p_0\approx 0.25$)",
        xy=(r_cross, 1.0), xytext=(0.52, 0.9935),
        fontsize=7.8, color=SLATE, ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.8),
    )

    ax2.set_xlim(-0.02, 1.15)
    ax2.set_ylim(0.956, 1.116)
    ax2.set_xlabel(r"Step-to-core scale ratio $\delta' / p_0$ (illustrative $p_0 = 0.05$)")
    ax2.set_ylabel(r"Normalized forward step action $I_+(p_0 \to p_0+\delta') / S_{\mathrm{yield}}$")
    ax2.set_title(r"Defeating the Single-Scale Obstruction (Illustrative $p_0=0.05$)")
    ax2.legend(loc="upper left", bbox_to_anchor=(0.075, 0.99), fontsize=7.45, borderpad=0.35, labelspacing=0.28)
    panel_label(ax2, "(b)")

    save_figure(fig, "fig2_two_scale_proof_and_supermartingale")


# =============================================================================
# FIGURE 3: UNIVERSAL PREFACTOR C_od(lambda) & MELNIKOV-MESHKOV TURNOVER
# =============================================================================

def make_fig3(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.6, 5.05), gridspec_kw={"wspace": 0.25})

    # --- Panel (a): Universal Eyring-Kramers Prefactor C_od(lambda) ---
    lam_grid = np.concatenate([
        np.linspace(0.05, 1.0, 30),
        np.linspace(1.1, 9.6, 85),
    ])
    cod_grid = np.array([exact_c_od(float(l)) for l in lam_grid])

    ax1.plot(lam_grid, cod_grid, color=NAVY, lw=2.4, zorder=3,
             label=r"Exact universal law $C_{\mathrm{od}}(\lambda)$ (Theorem 3)")

    c_conv = data["block3_exact_overdamped"]["c_od_convergence"]
    ode_lams, ode_vals = [], []
    for k in ["th0.5_c1.0", "th0.5_c2.0", "th0.333_c1.0", "th0.2_c1.0", "th0.1_c1.0"]:
        ode_lams.append(c_conv[k]["lambda"])
        ode_vals.append(c_conv[k]["rows"][-1]["ratio_Tc_Ty"])
    ax1.plot(ode_lams, ode_vals, "o", ms=7.2, mfc="white", mec=TEAL, mew=1.8, zorder=5,
             label=r"Refined overdamped ODE ($\varepsilon=5\times 10^{-5}$, $c\in\{1,2\}$)")

    b4_sw = data["block4_underdamped_damping_sweep"]["fixed_barrier_damping_sweep"]
    sde_lams, sde_vals, sde_lo, sde_hi = [], [], [], []
    for key in ["th0.5_lam1", "th0.2_lam4"]:
        row_c1 = [r for r in b4_sw[key]["rows"] if abs(r["c"] - 1.0) < 1e-9][0]
        sde_lams.append(b4_sw[key]["lambda"])
        val = row_c1["ratio_Tc_Ty"]["ratio"]
        ci = row_c1["ratio_Tc_Ty"]["ci95"]
        sde_vals.append(val)
        sde_lo.append(val - ci[0])
        sde_hi.append(ci[1] - val)

    ax1.errorbar(
        sde_lams, sde_vals, yerr=[sde_lo, sde_hi],
        fmt="s", ms=6.2, color=CRIMSON, mfc=CRIMSON, mec="white", mew=0.6,
        ecolor=CRIMSON, elinewidth=1.4, capsize=3.5, zorder=6,
        label=r"Kinetic SDE ($c=1.0$, $S_y/\varepsilon=6.2$, exact $q_{\mathrm{coll}}$, 95% CI)",
    )

    landmarks = [
        (1.0, exact_c_od(1.0), r"$\lambda=1$: $1+2G \approx 2.832$" + "\n" + r"(Catalan's constant $G$)", (2.55, 1.95), "left"),
        (2.0, 5.0,             r"$\lambda=2$: $C_{\mathrm{od}}(2) = 5$ (exact)",                         (4.10, 5.05), "left"),
        (4.0, 89.0 / 9.0,      r"$\lambda=4$: $89/9 \approx 9.889$",                                      (1.90, 12.6), "center"),
        (9.0, exact_c_od(9.0), r"$\lambda=9$: $23.831$",                                                  (7.65, 16.5), "center"),
    ]
    for idx_lm, (lx, ly, txt, (tx, ty), ha) in enumerate(landmarks):
        ax1.plot(
            [lx], [ly], "*", ms=9.5, color=AMBER, mec="#78350F", mew=0.6, zorder=7,
            label=r"Exact closed-form / elliptic landmarks" if idx_lm == 0 else None,
        )
        ax1.annotate(
            txt, xy=(lx, ly), xytext=(tx, ty),
            fontsize=8.5, ha=ha, va="center",
            color="#0F172A",
            bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="#CBD5E1", lw=0.8, alpha=0.96),
            arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.95, shrinkA=2, shrinkB=5),
        )

    ax1.set_xlim(0.0, 9.7)
    ax1.set_ylim(0.0, 26.5)
    ax1.set_xlabel(r"Dimensionless ductility parameter $\lambda = (1-\theta)/(\theta-\alpha) = p_{\mathrm{coll}}/q_y$")
    ax1.set_ylabel(r"Prefactor ratio $\mathbb{E}[\tau_{\mathrm{coll}}]\,/\,\mathbb{E}[\tau_{\mathrm{yield}}]$")
    ax1.set_title(r"Universal Eyring–Kramers Prefactor $C_{\mathrm{od}}(\lambda)$")
    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=7.6, borderpad=0.36)
    panel_label(ax1, "(a)")

    # --- Panel (b): Low-damping Melnikov-Meshkov turnover at exact |q| = q_coll ---
    cod4 = 89.0 / 9.0
    sw02 = b4_sw["th0.2_lam4"]["rows"]
    mt = data["block4_underdamped_damping_sweep"]["melnikov_turnover_th0.2"]

    ax2.axhline(cod4, color=NAVY, lw=1.7, ls="--", zorder=2,
                label=r"Overdamped $C_{\mathrm{od}}(4) = 89/9$")
    ax2.axvspan(0.9, 10.0, color=SOFT_AMBER, alpha=0.35, zorder=0)

    dm_sw = np.array([r["delta_Melnikov"] for r in sw02])
    rt_sw = np.array([r["ratio_Tc_Ty"]["ratio"] for r in sw02])
    lo_sw = rt_sw - np.array([r["ratio_Tc_Ty"]["ci95"][0] for r in sw02])
    hi_sw = np.array([r["ratio_Tc_Ty"]["ci95"][1] for r in sw02]) - rt_sw
    br_sw = np.array([100.0 * r["burst_fraction"] for r in sw02])

    ax2.errorbar(
        dm_sw, rt_sw, yerr=[lo_sw, hi_sw],
        fmt="o-", ms=6.2, lw=1.5, color="#0F172A", mfc="#0F172A", mec="white", mew=0.6,
        ecolor="#334155", elinewidth=1.1, capsize=2.8, zorder=6,
        label=r"$S_y/\varepsilon=6.2$ ($c \in [0.04, 5.0]$)",
    )

    sweep_styles = [
        ("c_0.04", CRIMSON, "^", r"$c=0.04$ ($S_y/\varepsilon: 4.5\to 9.0$)"),
        ("c_0.10", AMBER,   "s", r"$c=0.10$ ($S_y/\varepsilon: 4.5\to 9.0$)"),
        ("c_0.20", TEAL,    "D", r"$c=0.20$ ($S_y/\varepsilon: 4.5\to 9.0$)"),
        ("c_1.00", PURPLE,  "v", r"$c=1.00$ ($S_y/\varepsilon: 4.5\to 9.0$)"),
    ]
    for key, col, mk, lbl in sweep_styles:
        rows = mt[key]["rows"]
        dms = np.array([r["delta_Melnikov"] for r in rows])
        rts = np.array([r["ratio_Tc_Ty"]["ratio"] for r in rows])
        los = rts - np.array([r["ratio_Tc_Ty"]["ci95"][0] for r in rows])
        his = np.array([r["ratio_Tc_Ty"]["ci95"][1] for r in rows]) - rts
        ax2.errorbar(
            dms, rts, yerr=[los, his],
            fmt=f"{mk}-", ms=5.5, lw=1.25, color=col, mfc=col, mec="white", mew=0.5,
            ecolor=col, elinewidth=0.95, capsize=2.3, alpha=0.92, zorder=5,
            label=lbl,
        )

    drop_pct = 100.0 * (rt_sw[0] - cod4) / cod4
    matched_y = 0.5 * (mt["c_0.10"]["rows"][-1]["ratio_Tc_Ty"]["ratio"] + mt["c_0.20"]["rows"][0]["ratio_Tc_Ty"]["ratio"])
    ax2.annotate(
        rf"${drop_pct:+.1f}\%$ drop at $c=0.04$" + "\n" + rf"($\delta_M={dm_sw[0]:.2f}$, burst ${br_sw[0]:.1f}\%$)",
        xy=(dm_sw[0], rt_sw[0]), xytext=(2.85, 5.95),
        fontsize=8.0, fontweight="bold", color=CRIMSON, ha="left", va="center",
        bbox=dict(boxstyle="round,pad=0.24", fc="white", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0, connectionstyle="arc3,rad=-0.12"),
    )
    ax2.annotate(
        r"Matched $\delta_M=6.32$" + "\n" + r"($c=0.10$ vs $c=0.20$)",
        xy=(6.32, matched_y), xytext=(2.55, 9.45),
        fontsize=8.0, color=SLATE, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.22", fc="white", ec="#CBD5E1", lw=0.75, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=SLATE, lw=0.95, connectionstyle="arc3,rad=-0.12"),
    )
    ax2.text(1.12, 11.22, r"Low-$\delta_M$ burst regime" + "\n" + r"($\delta_M \lesssim 10$)",
             fontsize=8.0, fontweight="bold", color="#92400E", ha="left", va="top")

    ax2.set_xscale("log")
    ax2.set_xlim(0.95, 340.0)
    ax2.set_ylim(5.25, 13.15)
    ax2.set_xlabel(r"Melnikov–Meshkov parameter $\delta_M = \frac{2\pi c}{m\omega_0}\,\frac{S_{\mathrm{yield}}}{\varepsilon}$")
    ax2.set_ylabel(r"Prefactor ratio $\mathbb{E}[\tau_{\mathrm{coll}}]\,/\,\mathbb{E}[\tau_{\mathrm{yield}}]$")
    ax2.set_title(r"Low-Damping Turnover ($\theta=0.2, \lambda=4$, exact $|q|=q_{\mathrm{coll}}$)")
    ax2.legend(loc="upper center", bbox_to_anchor=(0.50, 0.99), ncol=2, fontsize=7.25,
               columnspacing=0.9, handlelength=1.9, borderpad=0.32, labelspacing=0.24)

    # Lower-right inset: Multi-slip burst fraction vs delta_M
    ax_in = inset_axes(ax2, width="43%", height="32%", loc="lower right",
                       bbox_to_anchor=(-0.015, 0.085, 1.0, 1.0), bbox_transform=ax2.transAxes)
    ax_in.plot(dm_sw, br_sw, "o-", ms=3.8, lw=1.2, color="#0F172A")
    for key, col, mk, _ in sweep_styles:
        rows = mt[key]["rows"]
        dms = np.array([r["delta_Melnikov"] for r in rows])
        brs = np.array([100.0 * r["burst_fraction"] for r in rows])
        ax_in.plot(dms, brs, f"{mk}-", ms=3.3, lw=1.0, color=col, alpha=0.9)
    ax_in.set_xscale("log")
    ax_in.set_xlim(0.95, 320.0)
    ax_in.set_ylim(-3.0, 48.0)
    ax_in.set_yticks([0, 20, 40])
    ax_in.set_xticks([1, 10, 100])
    ax_in.set_ylabel("Burst (%)", fontsize=7.6, labelpad=2)
    ax_in.set_xlabel(r"$\delta_M$", fontsize=7.6, labelpad=0.5)
    ax_in.set_title("Multi-slip burst fraction", fontsize=7.9, fontweight="bold", pad=2.5)
    ax_in.tick_params(labelsize=7.1)
    ax_in.grid(True, alpha=0.4, lw=0.5)
    ax_in.annotate(
        f"{br_sw[0]:.1f}%", xy=(dm_sw[0], br_sw[0]), xytext=(5.5, 37.5),
        fontsize=7.3, fontweight="bold", color=CRIMSON, ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.75),
    )
    ax_in.patch.set_facecolor("white")
    ax_in.patch.set_alpha(0.97)
    for sp in ax_in.spines.values():
        sp.set_visible(True)
        sp.set_edgecolor("#94A3B8")
        sp.set_linewidth(0.75)

    panel_label(ax2, "(b)")

    save_figure(fig, "fig3_prefactor_and_melnikov_turnover")


# =============================================================================
# FIGURE 4: DUCTILITY CLIFF & NESTED UNIVERSAL CROSSOVERS (3-PANEL, THEOREM 4)
# =============================================================================

def make_fig4(data):
    fig = plt.figure(figsize=(10.4, 7.15))
    gs = fig.add_gridspec(2, 6, height_ratios=[1.0, 1.05], hspace=0.40, wspace=0.72)
    ax1 = fig.add_subplot(gs[0, 1:5])
    ax2 = fig.add_subplot(gs[1, 0:3])
    ax3 = fig.add_subplot(gs[1, 3:6])

    b3 = data["block3_exact_overdamped"]

    # --- Panel (a): Discontinuous first-order Ductility Cliff across alpha = theta = 0.2 ---
    theta, c, p_ult = 0.2, 1.0, 2.0
    al_left = np.linspace(0.0, theta, 80)
    lam_left = np.full_like(al_left, c * (1.0 - theta))
    al_right = np.linspace(theta, 0.42, 80)
    lam_right = c * (1.0 - theta) + 2.0 * c * (1.0 - theta) * p_ult + c * (al_right - theta) * (p_ult ** 2)

    ax1.axvspan(0.0, theta, color=SOFT_NAVY, alpha=0.22, zorder=0)
    ax1.axvspan(theta, 0.425, color=SOFT_RED, alpha=0.18, zorder=0)

    ax1.plot(al_left, lam_left, color="#0F172A", lw=2.3, zorder=4, label=r"Exact limit $\Lambda_{\mathrm{od}}(\alpha)$ (Thm. 4)")
    ax1.plot(al_right, lam_right, color="#0F172A", lw=2.3, zorder=4)
    ax1.plot([theta, theta], [0.80, 4.00], color=CRIMSON, lw=1.6, ls="--", zorder=3)
    ax1.plot([theta], [0.80], "o", ms=6.5, color="#0F172A", mec="white", mew=0.8, zorder=6)
    ax1.plot([theta], [4.00], "o", ms=6.5, mfc="white", mec="#0F172A", mew=1.6, zorder=6)

    al_smooth = np.concatenate([
        np.linspace(0.0, 0.17, 10),
        np.linspace(0.18, 0.24, 15),
        np.linspace(0.26, 0.41, 8),
    ])
    elTc_smooth = []
    for al_v in al_smooth:
        lTc_s, _, _, _ = solve_exact_od_phys(1e-2, theta, float(al_v), p_ult, c=c, n_bl=1200, n_main=400)
        elTc_smooth.append(1e-2 * lTc_s)
    ax1.plot(al_smooth, elTc_smooth, color=AMBER, lw=1.4, ls="-", alpha=0.82, zorder=3)

    hs = b3["hardening_sweep"]
    al_pts, y_e2, y_e4m, y_e4 = [], [], [], []
    for k in ["alpha_0.00", "alpha_0.15", "alpha_0.20", "alpha_0.21", "alpha_0.25", "alpha_0.30", "alpha_0.40"]:
        entry = hs[k]
        al_pts.append(entry["alpha"])
        by_e = {r["eps"]: r["eps_log_Tc"] for r in entry["rows"]}
        y_e2.append(by_e[1e-2])
        y_e4m.append(by_e[5e-4])
        y_e4.append(by_e[1e-4])

    # Distinct nested markers so eps=5e-4 (larger hollow teal square) and eps=1e-4 (smaller solid navy dot)
    # remain crisply separated at every alpha!
    ax1.plot(al_pts, y_e2, "^", ms=5.8, color=AMBER, mec="white", mew=0.5, zorder=5,
             label=r"Exact ODE ($\varepsilon=10^{-2}$)")
    ax1.plot(al_pts, y_e4m, "s", ms=7.4, mfc="none", mec=TEAL, mew=1.55, zorder=6,
             label=r"Exact ODE ($\varepsilon=5\times 10^{-4}$)")
    ax1.plot(al_pts, y_e4, "o", ms=4.6, color=NAVY, mec="white", mew=0.45, zorder=7,
             label=rf"Exact ODE ($\varepsilon=10^{{-4}}$; $0.20\!\to\!0.21$: ${y_e4[2]:.3f}\!\to\!{y_e4[3]:.3f}$)")

    fit_sde0 = data["block1_stopping_equivalence"]["basin_equivalence"]["th0.2_c1.0"]["fit_coll"]
    lam_sde0 = fit_sde0["lambda_wls"]
    ci_sde0 = fit_sde0["lambda_wls_ci95"]
    ax1.errorbar(
        [0.0], [lam_sde0], yerr=[[lam_sde0 - ci_sde0[0]], [ci_sde0[1] - lam_sde0]],
        fmt="D", ms=6.2, color=CRIMSON, mfc=CRIMSON, mec="white", mew=0.7,
        ecolor=CRIMSON, elinewidth=1.4, capsize=3.5, zorder=8,
        label=r"Kinetic SDE ($\alpha=0$, $q_{\mathrm{coll}}=5.0$, 95% CI)",
    )

    arr_cliff = FancyArrowPatch(
        (0.20, 0.92), (0.20, 3.88),
        arrowstyle="<->,head_length=5.5,head_width=3.2",
        color=CRIMSON, lw=1.6, zorder=5,
    )
    ax1.add_patch(arr_cliff)
    ax1.text(
        0.215, 2.38,
        r"Ductility Cliff" + "\n" + r"$\Delta\Lambda = +2c(1-\theta)k q_y p_{\mathrm{ult}}$" + "\n" + r"$= +3.20$ at $\alpha = \theta$",
        fontsize=9.2, fontweight="bold", color=CRIMSON, ha="left", va="center",
        bbox=dict(boxstyle="round,pad=0.28", fc="white", ec=CRIMSON, lw=0.85, alpha=0.96),
    )
    ax1.text(0.095, 0.36, r"Softening ($\alpha < \theta$): $\Lambda_{\mathrm{od}} = S_y$", fontsize=8.3, color=NAVY, ha="center", va="center")
    ax1.text(0.320, 0.36, r"Hardening ($\alpha > \theta$): $\Lambda_{\mathrm{od}} = 2cV_{\mathrm{cons}}(q_{\mathrm{ult}})$", fontsize=8.1, color=CRIMSON, ha="center", va="center")

    ax1.set_xlim(-0.025, 0.425)
    ax1.set_ylim(0.0, 6.45)
    ax1.set_xlabel(r"Kinematic hardening ratio $\alpha$ ($\theta = 0.2, p_{\mathrm{ult}} = 2.0$)")
    ax1.set_ylabel(r"Exponential rate $\Lambda_{\mathrm{od}}(\alpha) = \lim_{\varepsilon\downarrow 0}\varepsilon\log\mathbb{E}[\tau_{\mathrm{ult}}]$")
    ax1.set_title(r"First-Order Ductility Cliff at $\alpha=\theta$")
    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=7.6, borderpad=0.30, labelspacing=0.22)
    panel_label(ax1, "(a)", x=-0.13)

    # --- Panel (b): Scale I - Universal LD Crossover (alpha - theta = O(eps)) ---
    xi_grid = np.linspace(-10.5, 10.5, 400)
    f_ld_grid = np.where(xi_grid > 0.0, np.log(np.cosh(xi_grid)) / np.where(xi_grid > 0, xi_grid, 1.0), 0.0)

    ax2.axhline(1.0, color=SLATE, lw=1.1, ls=":", zorder=2)
    ax2.axvline(0.0, color="#94A3B8", lw=0.9, ls=":", zorder=2)
    ax2.plot(xi_grid, f_ld_grid, color="#0F172A", lw=2.3, zorder=4,
             label=r"Exact $\mathcal{F}_{\mathrm{LD}}(\xi)$: $0$ ($\xi\leq 0$)," + "\n" + r"$\frac{\log\cosh\xi}{\xi}$ ($\xi>0$)")

    xi_tan = np.linspace(0.0, 1.8, 30)
    ax2.plot(xi_tan, 0.5 * xi_tan, color=SLATE, lw=1.1, ls="--", alpha=0.75, zorder=3)

    rows_ld = b3["crossover_ld_O_eps"]["rows"]
    xis = np.array([r["xi"] for r in rows_ld])
    styles_eps = [
        ("0.01",   AMBER,   "o", 6.2, "none",  r"Exact ODE ($\varepsilon=10^{-2}$)"),
        ("0.001",  TEAL,    "s", 5.5, TEAL,    r"Exact ODE ($\varepsilon=10^{-3}$)"),
        ("0.0001", CRIMSON, "^", 5.6, CRIMSON, r"Exact ODE ($\varepsilon=10^{-4}$)"),
    ]
    for e_key, col, mk, ms, mfc, lbl in styles_eps:
        ys = np.array([r["ode_by_eps"][e_key] for r in rows_ld])
        ax2.plot(xis, ys, mk, ms=ms, color=col, mfc=mfc, mec=col if mfc == "none" else "white",
                 mew=1.4 if mfc == "none" else 0.5, zorder=5 if e_key != "0.0001" else 6, label=lbl)

    ax2.annotate(
        r"Slope kink $+1/2$" + "\n" + r"at $\xi=0^+$",
        xy=(0.0, 0.0), xytext=(-5.6, 0.30),
        fontsize=9.0, color=SLATE, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.24", fc="white", ec="#CBD5E1", lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=SLATE, lw=1.0),
    )
    ax2.text(5.8, 1.045, r"Asymptote $1$ (full cliff $\Delta\Lambda$)", fontsize=8.8, color=SLATE, ha="center")

    ax2.set_xlim(-10.8, 10.8)
    ax2.set_ylim(-0.06, 1.18)
    ax2.set_xlabel(r"LD crossover variable $\xi = \frac{2c k q_y p_{\mathrm{ult}}(\alpha-\theta)}{\varepsilon}$")
    ax2.set_ylabel(r"$\frac{\varepsilon}{2c(1-\theta)kq_y p_{\mathrm{ult}}}\log\frac{\mathbb{E}[\tau_{\mathrm{ult}}]}{\mathbb{E}[\tau_{\mathrm{yield}}]}$")
    ax2.set_title(r"Scale I: $O(\varepsilon)$ LD Crossover ($c=1.5$)")
    ax2.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=8.4, borderpad=0.36, labelspacing=0.28)
    panel_label(ax2, "(b)", x=-0.18)

    # --- Panel (c): Scale II - Universal Prefactor Crossover (alpha - theta = O(eps^2)) ---
    sig_grid = np.linspace(-6.3, 6.3, 120)
    m_grid = np.array([exact_M_sigma(float(s)) for s in sig_grid])

    ax3.axhline(1.0, color="#94A3B8", lw=0.9, ls=":", zorder=2)
    ax3.axvline(0.0, color="#94A3B8", lw=0.9, ls=":", zorder=2)
    ax3.plot(sig_grid, m_grid, color="#0F172A", lw=2.3, zorder=4,
             label=r"Exact $\mathcal{M}(\sigma) = 2\!\int_0^1\! e^{\sigma x^2}\!\left(\int_0^x\! e^{-\sigma s^2}ds\right)\!dx$")

    rows_m = b3["crossover_pref_O_eps2"]["rows"]
    sigs = np.array([r["sigma"] for r in rows_m])
    for e_key, col, mk, ms, mfc, lbl in styles_eps:
        ys = np.array([r["ode_by_eps"][e_key] for r in rows_m])
        ax3.plot(sigs, ys, mk, ms=ms, color=col, mfc=mfc, mec=col if mfc == "none" else "white",
                 mew=1.4 if mfc == "none" else 0.5, zorder=5 if e_key != "0.0001" else 6, label=lbl)

    ax3.plot([0.0], [1.0], "o", ms=7.2, mfc="white", mec=NAVY, mew=1.8, zorder=7)
    ax3.annotate(
        r"Critical diffusive law" + "\n" + r"$\mathcal{M}(0) = 1$ ($\propto \varepsilon^{-2}$)",
        xy=(0.0, 1.0), xytext=(0.45, 0.34),
        fontsize=9.0, fontweight="bold", color=NAVY, ha="left", va="center",
        bbox=dict(boxstyle="round,pad=0.26", fc="white", ec=NAVY, lw=0.85, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.0),
    )
    ax3.text(3.8, 11.5, r"$\sim \frac{\sqrt{\pi}}{2}\sigma^{-3/2}e^\sigma$", fontsize=9.2, color=SLATE, ha="right")

    ax3.set_yscale("log")
    ax3.set_xlim(-6.5, 6.5)
    ax3.set_ylim(0.20, 48.0)
    ax3.set_xlabel(r"Prefactor crossover $\sigma = \frac{2c^2(1-\theta)k^2 q_y^2 p_{\mathrm{ult}}^2(\alpha-\theta)}{\varepsilon^2}$")
    ax3.set_ylabel(r"$\frac{\varepsilon^2}{2(c(1-\theta)kq_y p_{\mathrm{ult}})^2}\,\frac{\mathbb{E}[\tau_{\mathrm{ult}}]}{\mathbb{E}[\tau_{\mathrm{yield}}]}$")
    ax3.set_title(r"Scale II: $O(\varepsilon^2)$ Prefactor Crossover ($c=1.5$)")
    ax3.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=8.3, borderpad=0.36, labelspacing=0.28)
    panel_label(ax3, "(c)", x=-0.18)

    save_figure(fig, "fig4_ductility_cliff_and_nested_crossovers")


# =============================================================================
# FIGURE 5: 2-DOF COUNTEREXAMPLE (REMARK 5.1) & UNIVERSAL AUTOCORRELATION
# =============================================================================

def make_fig5(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.6, 5.05), gridspec_kw={"wspace": 0.26})

    b5_all = data["block5_2dof_frames"]
    rem = b5_all["remark51_2dof"]
    con = b5_all["contrast_2dof"]

    Sy1 = rem["S_y1_exact"]
    CS_lb = rem["naive_cauchy_schwarz_lb"]
    S_path = rem["opt_ctrl"]["cons_story1"]["action"]
    rel_gap_pct = 100.0 * rem["opt_ctrl"]["relative_gap_Spath_vs_Sy1"]

    # --- Panel (a): Arrhenius comparison on Remark 5.1 2-DOF counterexample (exact target 10/9) ---
    def get_2dof(kind):
        pts = rem["sde_sweep"][kind]["points"]
        inv_e = np.array([1.0 / p["eps"] for p in pts])
        m = np.array([p["tau_coll"]["mean"] for p in pts])
        lo = np.array([p["tau_coll"]["ci95"][0] for p in pts])
        hi = np.array([p["tau_coll"]["ci95"][1] for p in pts])
        y = np.log(m)
        yerr = np.vstack([y - np.log(lo), np.log(hi) - y])
        return inv_e, y, yerr, m

    xe, ye, ee, me = get_2dof("ep")
    xc, yc, ec, mc = get_2dof("cons")

    lam_ep = rem["sde_sweep"]["ep"]["fit_coll"]["lambda_wls"]
    lam_cons = rem["sde_sweep"]["cons"]["fit_coll"]["lambda_wls"]
    lam_cons_tail = rem["sde_sweep"]["cons"]["fit_coll"]["lambda_tail_wls"]
    sep_last = float(mc[-1] / me[-1])

    xg = np.linspace(4.0, 16.0, 100)
    anch_cons = yc[-1] - S_path * xc[-1]
    anch_ep = ye[-1] - Sy1 * xe[-1]
    anch_cs = ye[0] - CS_lb * xe[0]

    ax1.plot(xg, anch_cons + S_path * xg, color=CRIMSON, lw=1.7, ls="-", alpha=0.88, zorder=3,
             label=rf"OptCtrl cand. ($h=0.025$): ${S_path:.4f}$ ($> S_{{y,1}}$)")
    ax1.plot(xg, anch_ep + Sy1 * xg, color=NAVY, lw=1.7, ls="-", alpha=0.88, zorder=3,
             label=r"Exact Story-1 yield $S_{y,1} = 11/17 = 0.6471$")
    ax1.plot(xg, anch_cs + CS_lb * xg, color="#64748B", lw=1.7, ls="--", alpha=0.9, zorder=2,
             label=r"Naive Cauchy–Schwarz LB $= 5/9 = 0.5556$")

    ax1.errorbar(
        xc, yc, yerr=ec, fmt="s", ms=6.2, color=CRIMSON, mfc=CRIMSON, mec="white", mew=0.6,
        ecolor=CRIMSON, elinewidth=1.2, capsize=2.8, zorder=6,
        label=rf"2-DOF Cons. SDE ($\hat{{\Lambda}}_{{\mathrm{{CONS}}}}={lam_cons:.4f}$, tail ${lam_cons_tail:.4f}$)",
    )
    ax1.errorbar(
        xe, ye, yerr=ee, fmt="o", ms=6.2, color=NAVY, mfc=NAVY, mec="white", mew=0.6,
        ecolor=NAVY, elinewidth=1.2, capsize=2.8, zorder=6,
        label=rf"2-DOF EP SDE ($\hat{{\Lambda}}_{{\mathrm{{EP}}}}={lam_ep:.4f}$, 100% Story 1)",
    )

    ax1.annotate(
        rf"${sep_last:.2f}\times$ at $\varepsilon=0.065$" + "\n" + rf"($+{rel_gap_pct:.2f}\%$ cand. excess)",
        xy=(xe[-1], 0.5 * (yc[-1] + ye[-1])), xytext=(12.65, 13.05),
        fontsize=8.0, fontweight="bold", color=CRIMSON, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.24", fc="white", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0, connectionstyle="arc3,rad=-0.12"),
    )
    ax1.text(14.35, 9.48, r"naive CS slope $5/9$", color=SLATE, fontsize=8.0, rotation=22, ha="center")

    ax1.set_xlim(4.0, 16.2)
    ax1.set_ylim(3.8, 13.95)
    ax1.set_xlabel(r"Inverse noise variance $1/\varepsilon$")
    ax1.set_ylabel(r"$\log\,\mathbb{E}[\tau_{\mathrm{coll}}]$")
    ax1.set_title(r"2-DOF Counterexample (Remark 5.1; $k=10, \theta=0.9, c=1$)")
    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.99), fontsize=7.2, borderpad=0.32, labelspacing=0.25)

    # Bottom-right inset: Action hierarchy comparison across both 2-DOF frames
    c_sy1 = con["S_y1_exact"]
    c_cs = con["naive_cauchy_schwarz_lb"]
    c_sp = con["opt_ctrl"]["cons_story1"]["action"]
    c_ratio = con["opt_ctrl"]["ratio_Spath_over_Sy1"]

    ax_in = inset_axes(ax1, width="44%", height="33%", loc="lower right",
                       bbox_to_anchor=(-0.01, 0.075, 1.0, 1.0), bbox_transform=ax1.transAxes)
    ax_in.hlines(1.0, CS_lb, S_path, color="#CBD5E1", lw=2.4, zorder=1)
    ax_in.hlines(0.0, c_sy1, c_sp, color="#CBD5E1", lw=2.4, zorder=1)

    ax_in.plot([CS_lb, c_cs], [1.0, 0.0], "D", ms=5.5, color=SLATE, label="CS LB", zorder=4)
    ax_in.plot([Sy1, c_sy1], [1.0, 0.0], "o", ms=6.0, color=NAVY, label=r"$S_{y,1}$", zorder=5)
    ax_in.plot([S_path, c_sp], [1.0, 0.0], "s", ms=5.5, color=CRIMSON, label="Cand.", zorder=5)

    ax_in.text(0.75, 0.60, f"{CS_lb:.3f} < {Sy1:.3f} < {S_path:.3f}", fontsize=6.8, color="#1E293B", ha="center", va="center")
    ax_in.text(0.82, -0.37, rf"{c_sy1:.3f} < {c_cs:.3f} < {c_sp:.3f} (${c_ratio:.2f}\times$)",
               fontsize=6.8, color=NAVY, fontweight="bold", ha="center", va="center")

    ax_in.set_yticks([0.0, 1.0])
    ax_in.set_yticklabels(["Contrast\n" + r"($\theta=.30,.15$)", "Remark 5.1\n" + r"($\theta=.90$)"], fontsize=6.9)
    ax_in.set_xlim(0.32, 1.34)
    ax_in.set_ylim(-0.62, 1.76)
    ax_in.set_xlabel("Action value", fontsize=7.3, labelpad=1)
    ax_in.set_title("2-DOF Action Ordering", fontsize=7.8, fontweight="bold", pad=2.5)
    ax_in.tick_params(axis="x", labelsize=7.0)
    ax_in.grid(True, axis="x", alpha=0.4, lw=0.5)
    ax_in.legend(loc="upper center", bbox_to_anchor=(0.50, 0.99), fontsize=6.4, ncol=3,
                 handletextpad=0.2, columnspacing=0.5, borderpad=0.22, framealpha=0.95)
    ax_in.patch.set_facecolor("white")
    ax_in.patch.set_alpha(0.97)
    for sp in ax_in.spines.values():
        sp.set_visible(True)
        sp.set_edgecolor("#94A3B8")
        sp.set_linewidth(0.75)

    panel_label(ax1, "(a)")

    # --- Panel (b): Proposition 3 (Universal Autocorrelation Theorem) ---
    p = rem["params"]
    k1, k2, th1, th2, c_r = p["k1"], p["k2"], p["th1"], p["th2"], p["c"]
    k1e, k2e = (1.0 - th1) * k1, (1.0 - th2) * k2
    K_eff = np.array([[k1e + k2e, -k2e], [-k2e, k2e]])
    A_r = np.block([[np.zeros((2, 2)), np.eye(2)], [-K_eff, -c_r * np.eye(2)]])
    h1 = np.array([1.0, 0.0, 0.0, 0.0])
    h2 = np.array([-1.0, 1.0, 0.0, 0.0])
    x1_star = np.array(rem["x1_star"], dtype=np.float64)

    ts = np.linspace(0.0, 10.5, 600)
    d1_lin = np.array([float(h1 @ expm(A_r * t) @ x1_star) for t in ts])
    d2_lin = np.array([float(h2 @ expm(A_r * t) @ x1_star) for t in ts])
    peak_d2 = rem["autocorrelation_rollout"]["max_abs_d2_t_gt_0"]
    ub_d2 = rem["autocorrelation_rollout"]["prop3_story2_upper_bound_sqrt_Sy1_over_Sy2"]

    d_coll = 1.0 / th1  # 10/9

    ax2.axhspan(1.0, 1.32, color=SOFT_RED, alpha=0.52, zorder=0)
    ax2.axhspan(-1.32, -1.0, color=SOFT_RED, alpha=0.52, zorder=0)
    ax2.axhspan(-1.0, 1.0, color="#F8FAFC", alpha=0.45, zorder=0)

    ax2.axhline(1.0, color=CRIMSON, lw=1.6, ls="--", zorder=3, label=r"Yield boundaries $\pm d_{yj}$ ($\pm 1$)")
    ax2.axhline(-1.0, color=CRIMSON, lw=1.6, ls="--", zorder=3)
    ax2.axhline(d_coll, color=CRIMSON, lw=1.05, ls=":", alpha=0.8, zorder=2, label=r"Collapse saddle $d_{1,\mathrm{coll}}/d_{y1} = 10/9$")
    ax2.axhline(0.0, color="#94A3B8", lw=0.8, ls="-", zorder=1)

    ax2.plot(ts, d1_lin, color=NAVY, lw=2.4, zorder=5,
             label=r"Story 1: $d_1^{\mathrm{lin}}(t)/d_{y1} = \mathrm{Corr}(d_1(t), d_1(0))$")
    ax2.plot(ts, d2_lin, color=TEAL, lw=2.2, ls="-", zorder=5,
             label=rf"Story 2: $d_2^{{\mathrm{{lin}}}}(t)/d_{{y2}}$ (peak ${peak_d2:.3f} < {ub_d2:.3f}$)")

    ax2.plot([0.0], [1.0], "*", ms=10.5, color=AMBER, mec="#78350F", mew=0.7, zorder=7)
    idx_p2 = int(np.argmax(d2_lin))
    ax2.plot([ts[idx_p2]], [d2_lin[idx_p2]], "o", ms=6.0, color=TEAL, mec="white", mew=0.8, zorder=7)

    ax2.annotate(
        r"First-yield instanton $\mathbf{x}_1^*$" + "\n" + r"$d_1(0)=1,\;\dot{d}_1(0)=0$",
        xy=(0.0, 1.0), xytext=(3.18, 0.83),
        fontsize=8.2, fontweight="bold", color=NAVY, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.24", fc="white", ec=NAVY, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=1.0, connectionstyle="arc3,rad=0.14"),
    )
    ax2.annotate(
        rf"Peak $|d_2|/d_{{y2}} = {peak_d2:.3f} < \sqrt{{S_{{y,1}}/S_{{y,2}}}}$",
        xy=(ts[idx_p2], d2_lin[idx_p2]), xytext=(2.55, -0.22),
        fontsize=8.0, color=TEAL, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.22", fc="#F0FDFA", ec=TEAL, lw=0.75, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.95, connectionstyle="arc3,rad=-0.12"),
    )

    ax2.text(
        0.97, 0.14,
        r"$\mathbf{Proposition\ 3}$ (Universal Autocorrelation):" + "\n"
        + r"$|d_j^{\mathrm{lin}}(t)|/d_{yj} < \sqrt{S_{y,1}/S_{y,j}} \leq 1\;\;\forall\, t>0$" + "\n"
        + r"$\Rightarrow \mathbf{p}(t)\equiv\mathbf{0}$ and $\mathbf{x}_1^* \notin \mathcal{B}_{\mathrm{runaway}}$" + "\n"
        + r"(despite $H(\mathbf{x}_1^*)=0.618 > \Delta V_1=0.556$!)",
        transform=ax2.transAxes, fontsize=8.1, ha="right", va="bottom",
        color="#0F172A",
        bbox=dict(boxstyle="round,pad=0.34", fc="white", ec=NAVY, lw=0.85, alpha=0.97),
    )
    ax2.text(10.2, 1.155, "Yield / runaway region", fontsize=7.9, color=CRIMSON, fontweight="bold", ha="right")

    ax2.set_xlim(-0.25, 10.5)
    ax2.set_ylim(-1.26, 1.30)
    ax2.set_xlabel(r"Time $t$ along unforced conditional-expectation rollout $e^{\mathbf{A}t}\mathbf{x}_1^*$")
    ax2.set_ylabel(r"Normalized story drift $d_j^{\mathrm{lin}}(t) / d_{yj}$")
    ax2.set_title(r"Geometric Proof of Proposition 3 (Strict Elastic Containment)")
    ax2.legend(loc="upper right", bbox_to_anchor=(0.99, 0.87), fontsize=7.3, borderpad=0.32, labelspacing=0.26)
    panel_label(ax2, "(b)")

    save_figure(fig, "fig5_2dof_counterexample_and_autocorrelation")


# =============================================================================
# NEW EARLY FIGURE A: MECHANISM AT A GLANCE (HYSTERESIS & RATCHETING PATH)
# =============================================================================

def _simulate_sample_ratchet_path(theta=0.5, alpha=0.0, c=1.0, eps=0.16, dt=0.02):
    """Find a representative BAOAB trajectory illustrating virgin oscillation,
    first yield, tilted-equilibrium ratcheting, basin entry, and collapse."""
    a = 1.0 - theta
    b = theta - alpha
    q_coll = (1.0 - alpha) / b
    p_coll = a / b
    V_cons = 0.5 * a * (1.0 - alpha) / b
    e_c = math.exp(-c * dt)
    sig_v = math.sqrt(eps * (1.0 - e_c * e_c) / (2.0 * c))

    best = None
    for seed in range(101, 450):
        rng = np.random.default_rng(seed)
        q = v = p = 0.0
        t = 0.0
        tau_y = tau_b = tau_c = None
        ts = [0.0]
        qs = [0.0]
        ps = [0.0]
        vs = [0.0]
        n_steps = 40000
        for step in range(1, n_steps + 1):
            g0 = a * q - (a + b) * p
            v += 0.5 * dt * (-g0)
            q += 0.5 * dt * v
            if q - p > 1.0:
                p = q - 1.0
            elif q - p < -1.0:
                p = q + 1.0
            v = e_c * v + sig_v * rng.standard_normal()
            q += 0.5 * dt * v
            if q - p > 1.0:
                p = q - 1.0
            elif q - p < -1.0:
                p = q + 1.0
            g1 = a * q - (a + b) * p
            v += 0.5 * dt * (-g1)
            t = step * dt
            ts.append(t)
            qs.append(q)
            ps.append(p)
            vs.append(v)

            if tau_y is None and abs(q) >= 1.0:
                tau_y = t
            if tau_b is None:
                need_check = False
                if p == 0.0:
                    if 0.5 * v * v + 0.5 * a * q * q >= V_cons:
                        need_check = True
                else:
                    if abs(p) >= p_coll:
                        need_check = True
                    else:
                        q_eq = ((a + b) / a) * p
                        E_el = 0.5 * v * v + 0.5 * a * (q - q_eq) ** 2
                        dq_min = min(1.0 - (b / a) * p, 1.0 + (b / a) * p)
                        if E_el >= 0.5 * a * dq_min * dq_min:
                            need_check = True
                if need_check and classify_runaway_basin_1d(q, v, p, theta, alpha, c, 160.0) == 1:
                    tau_b = t
            if tau_c is None and abs(q) >= q_coll:
                tau_c = t
                # continue past collapse until unmistakable runaway tail
                post_steps = int(round(6.5 / dt))
                for _ in range(post_steps):
                    g0 = a * q - (a + b) * p
                    v += 0.5 * dt * (-g0)
                    q += 0.5 * dt * v
                    if q - p > 1.0:
                        p = q - 1.0
                    elif q - p < -1.0:
                        p = q + 1.0
                    v = e_c * v + sig_v * rng.standard_normal()
                    q += 0.5 * dt * v
                    if q - p > 1.0:
                        p = q - 1.0
                    elif q - p < -1.0:
                        p = q + 1.0
                    g1 = a * q - (a + b) * p
                    v += 0.5 * dt * (-g1)
                    t += dt
                    ts.append(t)
                    qs.append(q)
                    ps.append(p)
                    vs.append(v)
                    if abs(q) > 2.52:
                        break
                break

        if tau_y is None or tau_b is None or tau_c is None:
            continue
        if tau_y < 15.0:
            continue
        gap_yb = tau_b - tau_y
        gap_bc = tau_c - tau_b
        # Look for a super clear textbook ratcheting trace:
        # modest post-yield window (28..58 time units), clean lag (3.0..7.5),
        # monotone-sign ratcheting without reversing across zero after yield.
        if 28.0 <= gap_yb <= 56.0 and 3.2 <= gap_bc <= 7.5:
            ts_arr = np.array(ts)
            qs_arr = np.array(qs)
            ps_arr = np.array(ps)
            sgn = 1.0 if qs_arr[np.searchsorted(ts_arr, tau_c)] > 0 else -1.0
            qs_arr = sgn * qs_arr
            ps_arr = sgn * ps_arr
            mask_mid = (ts_arr >= tau_y) & (ts_arr <= tau_b)
            p_mid = ps_arr[mask_mid]
            # Require at least one clear plateau in [0.18, 0.72] and no negative drift
            if p_mid.min() >= -0.02 and np.any((p_mid >= 0.22) & (p_mid <= 0.65)):
                # Measure time spent in intermediate plateau [0.18, 0.72]
                frac_mid = float(np.mean((p_mid >= 0.18) & (p_mid <= 0.72)))
                if frac_mid >= 0.45:
                    best = (seed, ts_arr, qs_arr, ps_arr, tau_y, tau_b, tau_c)
                    break

    if best is None:
        raise RuntimeError("No representative ratcheting trajectory found in seed range.")
    return best


def make_fig0a_mechanism():
    """New Figure 1: Bilinear P-Delta hysteresis & locked equilibria + real ratcheting path."""
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.4, 4.35),
        gridspec_kw={"width_ratios": [1.02, 1.18], "wspace": 0.26},
    )

    # --- Panel (a): Force-displacement backbone, conservative energy, and shifted branch ---
    theta, alpha = 0.5, 0.0
    a, b = 1.0 - theta, theta - alpha  # 0.5, 0.5
    q_y = 1.0
    q_coll = 2.0
    p_demo = 0.45
    q_eq = ((a + b) / a) * p_demo  # 0.90

    q_el = np.linspace(-q_y, q_y, 200)
    q_pos = np.linspace(q_y, 2.48, 200)
    q_neg = np.linspace(-2.48, -q_y, 200)

    # Shaded energy areas
    q_tri1 = np.linspace(0.0, q_y, 100)
    ax1.fill_between(q_tri1, 0.0, a * q_tri1, color=SOFT_NAVY, alpha=0.80, zorder=1)
    q_tri2 = np.linspace(q_y, q_coll, 100)
    ax1.fill_between(q_tri2, 0.0, a * q_y - b * (q_tri2 - q_y), color=SOFT_RED, alpha=0.85, zorder=1)

    ax1.axhline(0.0, color="#64748B", lw=0.9, zorder=2)
    ax1.axvline(0.0, color="#94A3B8", lw=0.75, ls=":", zorder=2)

    # Backbone curves
    ax1.plot(q_el, a * q_el, color=NAVY, lw=2.4, label=r"Virgin elastic $g(q, 0) = (1-\theta)k q$", zorder=4)
    ax1.plot(q_pos, a * q_y - b * (q_pos - q_y), color=CRIMSON, lw=2.3,
             label=r"Plastic softening $F_+(q - q_y)$ ($\alpha < \theta$)", zorder=4)
    ax1.plot(q_neg, -a * q_y - b * (q_neg + q_y), color=CRIMSON, lw=1.6, ls="--", alpha=0.65, zorder=3)

    # Unloading / shifted elastic line at p = 0.45
    q_sh = np.linspace(p_demo - q_y, p_demo + q_y, 200)
    g_sh = a * q_sh - (a + b) * p_demo
    ax1.plot(q_sh, g_sh, color=TEAL, lw=2.2,
             label=rf"Shifted elastic branch ($p = {p_demo:.2f}\,q_y$)", zorder=5)
    # Dashed arrows tracing loading -> unloading to shifted equilibrium
    ax1.annotate(
        "", xy=(p_demo + q_y, a * (q_y - p_demo)), xytext=(q_y, a * q_y),
        arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.5, mutation_scale=11), zorder=6,
    )
    ax1.annotate(
        "", xy=(q_eq + 0.04, 0.02), xytext=(p_demo + q_y - 0.03, a * (q_y - p_demo) - 0.015),
        arrowprops=dict(arrowstyle="-|>", color=TEAL, lw=1.5, mutation_scale=11), zorder=6,
    )

    # Key points
    ax1.plot([0.0], [0.0], "o", ms=6.2, color=NAVY, mec="white", mew=0.8, zorder=7)
    ax1.plot([q_y], [a * q_y], "s", ms=6.0, color=NAVY, mec="white", mew=0.8, zorder=7)
    ax1.plot([q_eq], [0.0], "o", ms=6.8, color=TEAL, mec="white", mew=0.9, zorder=8)
    ax1.plot([q_coll], [0.0], "X", ms=7.8, color=CRIMSON, mec="white", mew=0.7, zorder=8)

    # Vertical dashed drop lines at shifted yield walls
    ax1.plot([p_demo + q_y, p_demo + q_y], [0.0, a * (q_y - p_demo)], color=TEAL, lw=0.9, ls=":", zorder=3)
    ax1.plot([p_demo - q_y, p_demo - q_y], [0.0, a * (-q_y - p_demo)], color=TEAL, lw=0.9, ls=":", zorder=3)

    # Margin span arrows: Delta q_+(p) and Delta q_-(p)
    y_fwd = -0.17
    ax1.annotate(
        "", xy=(p_demo + q_y, y_fwd), xytext=(q_eq, y_fwd),
        arrowprops=dict(arrowstyle="<->", color=TEAL, lw=1.35), zorder=6,
    )
    ax1.text(0.5 * (q_eq + p_demo + q_y), y_fwd - 0.055, r"$\Delta q_+(p)$",
             ha="center", va="top", fontsize=8.8, fontweight="bold", color=TEAL)

    y_rev = -0.34
    ax1.annotate(
        "", xy=(q_eq, y_rev), xytext=(p_demo - q_y, y_rev),
        arrowprops=dict(arrowstyle="<->", color=SLATE, lw=1.25), zorder=6,
    )
    ax1.text(-0.08, y_rev + 0.055, r"$\Delta q_-(p) > q_y > \Delta q_+(p)$",
             ha="center", va="bottom", fontsize=7.9, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.14", fc="white", ec="none", alpha=0.88), zorder=6)

    # Area and point callouts
    ax1.text(0.56, 0.085, r"$V_{\mathrm{el}}(q_y)$", ha="center", va="center",
             fontsize=8.8, fontweight="bold", color=NAVY)
    ax1.annotate(
        "Extra monotonic work\n(0 exp. gain for $\\alpha < \\theta$)",
        xy=(1.42, 0.14), xytext=(1.83, 0.54),
        fontsize=7.9, fontweight="bold", color=CRIMSON, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.25", fc="#FFF5F5", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0),
    )
    ax1.annotate(
        r"$q_{\mathrm{eq}}(p) = \frac{1-\alpha}{1-\theta} p$",
        xy=(q_eq, 0.0), xytext=(0.48, -0.60),
        fontsize=8.4, fontweight="bold", color=TEAL, ha="center", va="center",
        bbox=dict(boxstyle="round,pad=0.22", fc="#F0FDFA", ec=TEAL, lw=0.8),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.0),
    )
    ax1.text(q_coll + 0.06, 0.055, r"$q_{\mathrm{coll}}$", ha="left", va="bottom",
             fontsize=9.2, fontweight="bold", color=CRIMSON)
    ax1.text(2.15, -0.22, "Gravity\nrunaway", ha="center", va="top",
             fontsize=7.9, style="italic", color=CRIMSON)

    ax1.set_xlim(-1.45, 2.55)
    ax1.set_ylim(-0.74, 0.72)
    ax1.set_xlabel(r"Displacement $q / q_y$")
    ax1.set_ylabel(r"Net restoring force $g(q, p) / (k q_y)$")
    ax1.set_title(r"Bilinear $P$–$\Delta$ Hysteresis & Shifted Equilibria", pad=8)
    ax1.legend(loc="upper left", fontsize=8.0, borderpad=0.30, labelspacing=0.25)
    panel_label(ax1, "(a)", x=-0.12, y=1.04)

    # --- Panel (b): Representative real BAOAB stochastic ratcheting collapse path ---
    seed, ts, qs, ps, tau_y, tau_b, tau_c = _simulate_sample_ratchet_path(
        theta=0.5, alpha=0.0, c=1.0, eps=0.16, dt=0.02
    )
    q_eq_t = 2.0 * ps
    t_start = max(0.0, tau_y - 16.0)
    mask = ts >= t_start
    t_rel = ts[mask] - tau_y
    q_win = qs[mask]
    p_win = ps[mask]
    qeq_win = q_eq_t[mask]

    ax2.axhspan(q_coll, 2.55, color=SOFT_RED, alpha=0.55, zorder=0)
    ax2.axhline(q_coll, color=CRIMSON, lw=1.4, ls="-.", zorder=2, label=r"Collapse saddle $q_{\mathrm{coll}} = 2 q_y$")
    ax2.axhline(q_y, color=SLATE, lw=1.0, ls=":", zorder=2, label=r"Virgin yield wall $q_y = 1$")
    ax2.axhline(0.0, color="#94A3B8", lw=0.75, zorder=1)

    ax2.plot(t_rel, q_win, color=NAVY, lw=1.15, alpha=0.92, label=r"Displacement $q_t^\varepsilon$", zorder=4)
    ax2.plot(t_rel, qeq_win, color=TEAL, lw=1.9, ls="--", label=r"Locked equilibrium $q_{\mathrm{eq}}(p_t^\varepsilon)$", zorder=5)
    ax2.plot(t_rel, p_win, color=AMBER, lw=1.65, label=r"Plastic memory $p_t^\varepsilon$", zorder=5)

    # Vertical stopping-time markers
    tb_rel = tau_b - tau_y
    tc_rel = tau_c - tau_y
    ax2.axvline(0.0, color=NAVY, lw=1.25, ls="--", zorder=3)
    ax2.axvline(tb_rel, color=PURPLE, lw=1.35, ls="--", zorder=3)
    ax2.axvline(tc_rel, color=CRIMSON, lw=1.35, ls="--", zorder=3)

    ax2.plot([0.0], [1.0], "o", ms=5.8, color=NAVY, mec="white", mew=0.8, zorder=7)
    q_at_b = float(qs[np.searchsorted(ts, tau_b)])
    ax2.plot([tb_rel], [q_at_b], "D", ms=5.8, color=PURPLE, mec="white", mew=0.8, zorder=7)
    ax2.plot([tc_rel], [q_coll], "X", ms=7.2, color=CRIMSON, mec="white", mew=0.7, zorder=7)

    # Clean non-overlapping stopping-time pill labels (absolute times)
    ax2.text(
        0.0, -0.78, rf"abs. $\tau_{{\mathrm{{yield}}}}={tau_y:.1f}$",
        ha="center", va="center", fontsize=8.2, fontweight="bold", color=NAVY,
        bbox=dict(boxstyle="round,pad=0.23", fc="white", ec=NAVY, lw=0.8, alpha=0.96),
    )
    ax2.annotate(
        rf"abs. $\tau_{{\mathrm{{basin}}}}={tau_b:.1f}$",
        xy=(tb_rel, q_at_b), xytext=(tb_rel - 12.2, 2.26),
        ha="center", va="center", fontsize=8.2, fontweight="bold", color=PURPLE,
        bbox=dict(boxstyle="round,pad=0.23", fc="#F5F3FF", ec=PURPLE, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=PURPLE, lw=1.0),
    )
    ax2.annotate(
        rf"abs. $\tau_{{\mathrm{{coll}}}}={tau_c:.1f}$",
        xy=(tc_rel, q_coll), xytext=(tc_rel - 10.5, -0.45),
        ha="center", va="center", fontsize=8.2, fontweight="bold", color=CRIMSON,
        bbox=dict(boxstyle="round,pad=0.23", fc="#FFF5F5", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0),
    )

    ax2.set_xlim(t_rel[0], t_rel[-1])
    ax2.set_ylim(-0.98, 2.55)
    ax2.set_xlabel(rf"Elapsed time since first yield $t - \tau_{{\mathrm{{yield}}}}$ (seed {seed}, $\varepsilon = 0.16, c = 1$)")
    ax2.set_ylabel(r"State variables $q_t^\varepsilon,\; q_{\mathrm{eq}}(p_t^\varepsilon),\; p_t^\varepsilon \; / \; q_y$")
    ax2.set_title(r"Sample Kinetic Collapse Trajectory ($\tau_{\mathrm{yield}} < \tau_{\mathrm{basin}} < \tau_{\mathrm{coll}}$)")
    ax2.legend(loc="upper left", fontsize=7.9, ncol=1, borderpad=0.28, labelspacing=0.24)
    panel_label(ax2, "(b)")

    print(f"  Sample ratchet trajectory: seed={seed}, tau_y={tau_y:.2f}, tau_b={tau_b:.2f}, tau_c={tau_c:.2f}")
    save_figure(fig, "fig0a_mechanism_hysteresis_and_ratchet")


# =============================================================================
# NEW EARLY FIGURE B: PHASE-PLANE RUNAWAY BASIN & OVERDAMPED REFLECTED STRIP
# =============================================================================

def _rollout_unforced_1d(q0, v0, p0, theta=0.5, alpha=0.0, c=1.0, T=14.0, dt=0.005):
    a, b = 1.0 - theta, theta - alpha
    n = int(round(T / dt))
    qs = np.empty(n + 1)
    vs = np.empty(n + 1)
    q, v, p = q0, v0, p0
    qs[0], vs[0] = q, v
    for k in range(1, n + 1):
        g0 = a * q - (a + b) * p
        vm = v + 0.5 * dt * (-c * v - g0)
        qm = q + 0.5 * dt * v
        pm = p
        if qm - pm > 1.0:
            pm = qm - 1.0
        elif qm - pm < -1.0:
            pm = qm + 1.0
        gm = a * qm - (a + b) * pm
        v += dt * (-c * vm - gm)
        q += dt * vm
        if q - p > 1.0:
            p = q - 1.0
        elif q - p < -1.0:
            p = q + 1.0
        qs[k], vs[k] = q, v
        if abs(q) > 2.85 or abs(v) > 2.75:
            return qs[: k + 1], vs[: k + 1]
    return qs, vs


def make_fig0b_geometry():
    """New Figure 2: Exact runaway basin slice on monotonic loading manifold + overdamped strip."""
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.4, 4.45),
        gridspec_kw={"width_ratios": [1.14, 1.00], "wspace": 0.27},
    )

    # --- Panel (a): Exact phase-plane runaway basin B_runaway on p = p_mon(q) ---
    theta, alpha, c = 0.5, 0.0, 1.0
    a, b = 1.0 - theta, theta - alpha
    q_y, q_coll = 1.0, 2.0
    V_el = 0.5 * a * q_y * q_y        # 0.25
    V_cons_coll = 0.5 * a * 2.0       # 0.50

    q_grid = np.linspace(-2.55, 2.55, 320)
    v_grid = np.linspace(-2.75, 2.75, 320)
    Q, V = np.meshgrid(q_grid, v_grid)
    basin = np.zeros_like(Q, dtype=np.int8)
    for j in range(len(v_grid)):
        vv = float(v_grid[j])
        for i in range(len(q_grid)):
            qq = float(q_grid[i])
            pp = max(0.0, qq - 1.0) if qq >= 0.0 else min(0.0, qq + 1.0)
            basin[j, i] = classify_runaway_basin_1d(qq, vv, pp, theta, alpha, c, 160.0)

    # Light tint for virgin elastic strip |q| <= q_y
    ax1.axvspan(-q_y, q_y, color="#F1F5F9", alpha=0.85, zorder=0)
    # Runaway basin shading + crisp separatrix boundary
    ax1.contourf(Q, V, basin, levels=[0.5, 1.5], colors=["#FECACA"], alpha=0.72, zorder=1)
    ax1.contour(Q, V, basin, levels=[0.5], colors=[CRIMSON], linewidths=1.55, zorder=4)

    # Forward-invariant runaway cones U = {|q| > q_coll, sgn(q) v > 0}
    ax1.fill_between([q_coll, 2.55], 0.0, 2.75, color="#FCA5A5", alpha=0.45, hatch="///", edgecolor=CRIMSON, lw=0.0, zorder=2)
    ax1.fill_between([-2.55, -q_coll], -2.75, 0.0, color="#FCA5A5", alpha=0.45, hatch="///", edgecolor=CRIMSON, lw=0.0, zorder=2)

    # Conservative-twin potential contour 0.5 v^2 + V_cons(q) = V_cons(q_coll)
    q_c = np.linspace(-q_coll, q_coll, 500)
    V_c = np.where(
        np.abs(q_c) <= q_y,
        0.5 * a * q_c * q_c,
        V_el + a * q_y * (np.abs(q_c) - q_y) - 0.5 * b * (np.abs(q_c) - q_y) ** 2,
    )
    v_sep = np.sqrt(np.maximum(0.0, 2.0 * (V_cons_coll - V_c)))
    ax1.plot(q_c, v_sep, color=CRIMSON, lw=1.75, ls="--",
             label=r"$\frac{1}{2}v^2 + V_{\mathrm{cons}}(q) = V_{\mathrm{cons}}(q_{\mathrm{coll}})$ ($=H_0$ on $|q|\leq q_y$)", zorder=5)
    ax1.plot(q_c, -v_sep, color=CRIMSON, lw=1.75, ls="--", zorder=5)

    # Virgin elastic yield energy ellipse H_0 = V_el(q_y)
    ang = np.linspace(0.0, 2.0 * np.pi, 300)
    ax1.plot(q_y * np.cos(ang), math.sqrt(2.0 * V_el) * np.sin(ang), color=NAVY, lw=2.0,
             label=r"Virgin yield ellipse $H_0 = V_{\mathrm{el}}(q_y)$", zorder=6)

    # Two certified unforced orbits from virgin strip p = 0: one escaping, one trapped
    assert classify_runaway_basin_1d(0.65, 2.38, 0.0, theta, alpha, c, 160.0) == 1
    assert classify_runaway_basin_1d(0.45, 1.15, 0.0, theta, alpha, c, 160.0) == 0
    q_esc, v_esc = _rollout_unforced_1d(0.65, 2.38, 0.0, theta, alpha, c, T=8.0)
    ax1.plot(q_esc, v_esc, color=CRIMSON, lw=1.7, zorder=6)
    ax1.plot([0.65], [2.38], "o", ms=5.4, color=CRIMSON, mec="white", mew=0.75, zorder=7)
    idx_e = min(len(q_esc) - 1, 140)
    ax1.annotate(
        "", xy=(q_esc[idx_e], v_esc[idx_e]), xytext=(q_esc[max(0, idx_e - 25)], v_esc[max(0, idx_e - 25)]),
        arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.5, mutation_scale=10), zorder=7,
    )

    q_trp, v_trp = _rollout_unforced_1d(0.45, 1.15, 0.0, theta, alpha, c, T=12.0)
    ax1.plot(q_trp, v_trp, color=TEAL, lw=1.55, zorder=6)
    ax1.plot([0.45], [1.15], "o", ms=5.4, color=TEAL, mec="white", mew=0.75, zorder=7)
    ax1.annotate(
        "", xy=(q_trp[260], v_trp[260]), xytext=(q_trp[220], v_trp[220]),
        arrowprops=dict(arrowstyle="-|>", color=TEAL, lw=1.45, mutation_scale=10), zorder=7,
    )

    # Vertical strip guides and saddles
    ax1.axvline(q_y, color=SLATE, lw=0.9, ls=":", zorder=3)
    ax1.axvline(-q_y, color=SLATE, lw=0.9, ls=":", zorder=3)
    ax1.axvline(q_coll, color=CRIMSON, lw=0.85, ls=":", alpha=0.65, zorder=3)
    ax1.axvline(-q_coll, color=CRIMSON, lw=0.85, ls=":", alpha=0.65, zorder=3)
    ax1.axhline(0.0, color="#94A3B8", lw=0.75, zorder=2)
    ax1.plot([0.0], [0.0], "o", ms=5.5, color=NAVY, mec="white", mew=0.8, zorder=7)
    ax1.plot([-q_coll, q_coll], [0.0, 0.0], "X", ms=7.2, color=CRIMSON, mec="white", mew=0.7, zorder=8)

    # Crisp annotations
    ax1.text(2.27, 2.28, r"$\mathcal{U}_+$", ha="center", va="center",
             fontsize=10.5, fontweight="bold", color=CRIMSON)
    ax1.text(-2.27, -2.28, r"$\mathcal{U}_-$", ha="center", va="center",
             fontsize=10.5, fontweight="bold", color=CRIMSON)
    ax1.annotate(
        "Pre-yield basin entry\n($|q|<q_y,\\; H_0 > V_{\\mathrm{cons}}$)",
        xy=(0.62, 2.34), xytext=(-1.12, 2.18),
        ha="center", va="center", fontsize=7.8, fontweight="bold", color=CRIMSON,
        bbox=dict(boxstyle="round,pad=0.24", fc="#FFF5F5", ec=CRIMSON, lw=0.8, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.0),
    )
    ax1.text(0.0, -1.42, "Virgin elastic strip\n($|q| \\leq q_y,\\; p=0$)",
             ha="center", va="center", fontsize=7.6, color=SLATE,
             bbox=dict(boxstyle="round,pad=0.20", fc="white", ec="#CBD5E1", lw=0.7, alpha=0.93))
    ax1.text(-1.55, 0.16, "Trapped", ha="center", va="bottom", fontsize=8.3, color=TEAL, fontweight="bold")

    ax1.set_xlim(-2.55, 2.55)
    ax1.set_ylim(-2.75, 2.75)
    ax1.set_xlabel(r"Displacement $q / q_y$ (slice $p = \mathrm{sgn}(q)(|q|-q_y)_+$)")
    ax1.set_ylabel(r"Velocity $v / (\sqrt{k/m}\,q_y)$")
    ax1.set_title(r"Runaway Basin $\mathcal{B}_{\mathrm{runaway}}$ & Theorem 1 Separation ($c=1$)", pad=8)
    ax1.legend(loc="lower right", fontsize=7.25, borderpad=0.28, labelspacing=0.24)
    panel_label(ax1, "(a)", x=-0.12, y=1.04)

    # --- Panel (b): Overdamped 2D reflected strip Omega_stop = [-q_y, q_y] x [-p_stop, p_stop] ---
    p_stop = 1.65
    # Domain box
    ax2.fill_between([-1.0, 1.0], -p_stop, p_stop, color="#F8FAFC", zorder=0)
    ax2.plot([-1.0, -1.0], [-p_stop, p_stop], color=NAVY, lw=2.2, zorder=4)
    ax2.plot([1.0, 1.0], [-p_stop, p_stop], color=NAVY, lw=2.2, zorder=4)
    ax2.plot([-1.0, 1.0], [p_stop, p_stop], color=SLATE, lw=1.1, ls="--", zorder=3)
    ax2.plot([-1.0, 1.0], [-p_stop, -p_stop], color=SLATE, lw=1.1, ls="--", zorder=3)

    # Three equilibrium drift lines s_eq(p) = ((theta - alpha)/(1 - theta)) * p
    p_ln = np.linspace(-p_stop, p_stop, 200)
    slope_soft = 0.58   # alpha < theta: tilts toward absorbing corners
    slope_hard = -0.58  # alpha > theta: tilts away from absorbing corners
    ax2.plot(np.clip(slope_soft * p_ln, -1.0, 1.0), p_ln, color=CRIMSON, lw=2.1,
             label=r"Softening ($\alpha < \theta$): tilts to exit", zorder=5)
    ax2.plot(np.zeros_like(p_ln), p_ln, color=SLATE, lw=1.6, ls=":",
             label=r"Critical ($\alpha = \theta$): $s_{\mathrm{eq}} \equiv 0$", zorder=5)
    ax2.plot(np.clip(slope_hard * p_ln, -1.0, 1.0), p_ln, color=NAVY, lw=2.1, ls="-.",
             label=r"Hardening ($\alpha > \theta$): confines", zorder=5)

    # Horizontal drift arrows toward s_eq(p) for softening case
    for pp in [-1.10, -0.45, 0.45, 1.10]:
        seq = slope_soft * pp
        if 0.92 - seq > 0.24:
            ax2.annotate(
                "", xy=(seq + 0.08, pp), xytext=(min(0.92, seq + 0.44), pp),
                arrowprops=dict(arrowstyle="-|>", color="#E11D48", lw=1.0, alpha=0.55, mutation_scale=8), zorder=3,
            )
        if seq - (-0.92) > 0.24:
            ax2.annotate(
                "", xy=(seq - 0.08, pp), xytext=(max(-0.92, seq - 0.44), pp),
                arrowprops=dict(arrowstyle="-|>", color="#E11D48", lw=1.0, alpha=0.55, mutation_scale=8), zorder=3,
            )

    # Oblique boundary reflection arrows (-1, +1) on s=+1 and (+1, -1) on s=-1
    for pp in [-1.15, -0.35, 0.45, 1.25]:
        ax2.annotate(
            "", xy=(0.74, pp + 0.26), xytext=(1.0, pp),
            arrowprops=dict(arrowstyle="-|>", color=TEAL, lw=1.45, mutation_scale=10), zorder=6,
        )
    for pp in [-1.25, -0.45, 0.35, 1.15]:
        ax2.annotate(
            "", xy=(-0.74, pp - 0.26), xytext=(-1.0, pp),
            arrowprops=dict(arrowstyle="-|>", color=TEAL, lw=1.45, mutation_scale=10), zorder=6,
        )

    # Corners: absorbing (+1, +p_stop) & (-1, -p_stop) vs reflecting opposite corners
    ax2.plot([1.0, -1.0], [p_stop, -p_stop], "*", ms=11.5, color=CRIMSON, mec="white", mew=0.6, zorder=8)
    ax2.plot([-1.0, 1.0], [p_stop, -p_stop], "o", ms=6.0, color=TEAL, mec="white", mew=0.8, zorder=7)
    ax2.plot([0.0], [0.0], "o", ms=5.5, color="#0F172A", mec="white", mew=0.8, zorder=7)

    # Corner & boundary annotations
    ax2.text(1.06, p_stop + 0.04, "Absorbing\nexit corner", ha="left", va="center",
             fontsize=7.8, fontweight="bold", color=CRIMSON)
    ax2.text(-1.06, -p_stop - 0.02, "Absorbing\nexit corner", ha="right", va="center",
             fontsize=7.8, fontweight="bold", color=CRIMSON)
    ax2.text(-1.06, p_stop + 0.04, "Reflecting\ncorner", ha="right", va="center",
             fontsize=7.6, color=TEAL)
    ax2.text(1.06, -p_stop - 0.02, "Reflecting\ncorner", ha="left", va="center",
             fontsize=7.6, color=TEAL)
    ax2.text(1.08, 0.12, r"Oblique" + "\n" + r"$T_s = T_p$" + "\n" + r"$(-1,+1)$",
             ha="left", va="center", fontsize=7.8, fontweight="bold", color=TEAL)
    ax2.text(-1.08, -0.12, r"Oblique" + "\n" + r"$T_s = T_p$" + "\n" + r"$(+1,-1)$",
             ha="right", va="center", fontsize=7.8, fontweight="bold", color=TEAL)

    ax2.set_xlim(-1.62, 1.62)
    ax2.set_ylim(-2.06, 2.52)
    ax2.set_xticks([-1.0, 0.0, 1.0])
    ax2.set_xticklabels([r"$-q_y$", r"$0$", r"$+q_y$"])
    ax2.set_yticks([-p_stop, 0.0, p_stop])
    ax2.set_yticklabels([r"$-p_{\mathrm{stop}}$", r"$0$", r"$+p_{\mathrm{stop}}$"])
    ax2.set_xlabel(r"Elastic coordinate $s = q - p$")
    ax2.set_ylabel(r"Plastic memory $p$")
    ax2.set_title(r"Overdamped Reflected Strip $\Omega_{\mathrm{stop}}$ (Prop. 2 & Thms. 3–4)", pad=8)
    ax2.legend(loc="upper center", bbox_to_anchor=(0.50, 0.995), fontsize=7.25,
               ncol=1, borderpad=0.24, labelspacing=0.20)
    panel_label(ax2, "(b)", x=-0.12, y=1.04)

    save_figure(fig, "fig0b_basin_and_reflected_strip")


# =============================================================================
# MAIN
# =============================================================================

def main():
    configure_style()
    with open(DATA_PATH, "r") as f:
        data = json.load(f)

    make_fig0a_mechanism()
    make_fig0b_geometry()
    make_fig1(data)
    make_fig2(data)
    make_fig3(data)
    make_fig4(data)
    make_fig5(data)
    print("\nAll 7 figures generated successfully in:", FIG_DIR)


if __name__ == "__main__":
    main()
