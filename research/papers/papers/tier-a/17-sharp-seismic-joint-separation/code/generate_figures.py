#!/usr/bin/env python3
"""
Publication-Grade Vector Figure Generator (SVG + PDF) for Paper 17:
"Sharp Bounds on Seismic Separation under a Common Response-Spectrum Constraint"

Reads verified JSON outputs (`curve_data.json`, `certificates.json`,
`verified_earthquake_study.json`) and writes four crisp, publication-grade vector
figures to `figures/fig1..fig4.{svg,pdf}`:
  - fig1_slow_envelope_hierarchy.{svg,pdf}
  - fig2_unequal_and_witnesses.{svg,pdf}
  - fig3_physical_counterexample.{svg,pdf}
  - fig4_earthquake_benchmark.{svg,pdf}

Authors: Federico Carrone, Bautista Chesta, and Diego Kingston
"""

import json
import math
from fractions import Fraction
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

SCRIPT_DIR = Path(__file__).resolve().parent
PAPER_DIR = SCRIPT_DIR.parent
FIG_DIR = PAPER_DIR / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)

CURVE_JSON = SCRIPT_DIR / "curve_data.json"
CERT_JSON = SCRIPT_DIR / "certificates.json"
EQ_JSON = SCRIPT_DIR / "verified_earthquake_study.json"

# Clean SIAP / academic styling
plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["DejaVu Serif", "Computer Modern Roman", "Times New Roman"],
    "mathtext.fontset": "cm",
    "font.size": 9.5,
    "axes.titlesize": 10.0,
    "axes.labelsize": 9.5,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "legend.fontsize": 8.0,
    "axes.linewidth": 0.8,
    "grid.linewidth": 0.45,
    "grid.alpha": 0.35,
    "lines.linewidth": 1.6,
    "savefig.bbox": "tight",
    "savefig.pad_inches": 0.06,
})

# Okabe-Ito colorblind-safe palette
C_BLUE = "#0072B2"
C_VERM = "#D55E00"
C_GREEN = "#009E73"
C_PURPLE = "#CC79A7"
C_AMBER = "#E69F00"
C_SKY = "#56B4E9"
C_DARK = "#1F2937"
C_GRAY = "#6B7280"


def save_both(fig, stem):
    fig.savefig(FIG_DIR / f"{stem}.pdf")
    fig.savefig(FIG_DIR / f"{stem}.svg")
    plt.close(fig)
    print(f"  Saved {stem}.pdf and {stem}.svg")


def S_a_ec8_soilC(T):
    T = np.asarray(T, dtype=np.float64)
    out = np.empty_like(T)
    m1 = T <= 0.20
    m2 = (T > 0.20) & (T <= 0.60)
    m3 = (T > 0.60) & (T <= 2.00)
    m4 = T > 2.00
    out[m1] = 1.0 + (T[m1] / 0.20) * 1.5
    out[m2] = 2.5
    out[m3] = 2.5 * (0.60 / T[m3])
    out[m4] = 2.5 * (0.60 * 2.00 / (T[m4] ** 2))
    return out


def S_d_ec8_soilC(T):
    w = 2.0 * np.pi / np.asarray(T, dtype=np.float64)
    return S_a_ec8_soilC(T) / (w * w)


def m2_unequal_closed(delta, dp, dm):
    dmax, dmin = max(dp, dm), min(dp, dm)
    out = np.empty_like(delta, dtype=np.float64)
    cap = 4.0 * delta * delta * dmin * dmin <= (dmax * dmax - dmin * dmin)
    out[cap] = 2.0 * delta[cap] * dmin
    d_int = delta[~cap]
    disc = np.maximum(0.0, 4.0 * dp * dp * dm * dm - ((dp * dp - dm * dm) ** 2) / (d_int * d_int))
    out[~cap] = (d_int / np.sqrt(1.0 + d_int * d_int)) * np.sqrt(dp * dp + dm * dm + np.sqrt(disc))
    return out


def make_fig1(curve_data):
    rows = curve_data["curve"]
    d_pts = np.array([r["delta"] for r in rows])
    minf_lb = np.array([r["M_inf_lb"] for r in rows])
    minf_ub = np.array([r["M_inf_ub"] for r in rows])
    m3_lb = np.array([r["M_3_lb"] for r in rows])

    d_fine = np.linspace(0.02, 3.5, 500)
    L_fine = 2.0 * d_fine / (1.0 + d_fine ** 2)
    M2_fine = 2.0 * d_fine / np.sqrt(1.0 + d_fine ** 2)
    DDC_fine = np.sqrt(2.0) * d_fine / np.sqrt(1.0 + d_fine ** 2)
    B3_fine = np.where(d_fine > 0.05, L_fine * (1.0 + d_fine / np.sinh(np.pi / (2.0 * d_fine))), L_fine)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    fig.subplots_adjust(wspace=0.28)

    # Panel A: Master Hierarchy
    ax1.plot(d_fine, M2_fine, color=C_DARK, lw=1.8, ls="-", label=r"$M_2(\delta) = \frac{2\delta}{\sqrt{1+\delta^2}} = \sqrt{2}\,G_{\mathrm{DDC}}$")
    ax1.plot(d_fine, B3_fine, color=C_PURPLE, lw=1.4, ls="--", label=r"$B_3(\delta)$ (midpoint-filter UB)")
    mask_35 = d_pts <= 3.1
    ax1.plot(d_pts[mask_35], m3_lb[mask_35], color=C_AMBER, lw=1.5, ls="-.", marker="^", ms=3.5, label=r"$M_3(\delta)$ (3-oscillator LB)")
    ax1.fill_between(d_pts[mask_35], minf_lb[mask_35], minf_ub[mask_35], color=C_BLUE, alpha=0.24, label=r"$M_\infty(\delta)$ certified bracket")
    ax1.plot(d_pts[mask_35], 0.5 * (minf_lb[mask_35] + minf_ub[mask_35]), color=C_BLUE, lw=1.9, marker="o", ms=3.3)
    ax1.plot(d_fine, L_fine, color=C_GREEN, lw=1.4, ls=":", label=r"$L(\delta) = \frac{2\delta}{1+\delta^2}$ (midpoint tone)")
    ax1.plot(d_fine, DDC_fine, color=C_GRAY, lw=1.1, ls=(0, (3, 2, 1, 2)), label=r"$G_{\mathrm{DDC}}(\delta)$ (Jeng--Kasai--Maison)")

    # Code thresholds
    s2 = math.sqrt(2.0)
    ax1.axhline(s2, color=C_VERM, lw=1.1, ls="--", alpha=0.85)
    ax1.text(3.45, s2 + 0.03, r"$\mathrm{SRSS} = \sqrt{2}$", color=C_VERM, ha="right", va="bottom", fontsize=8.2)
    ax1.axhline(0.7 * s2, color=C_VERM, lw=1.0, ls=":", alpha=0.85)
    ax1.text(3.45, 0.7 * s2 - 0.04, r"$\mathrm{EC8}\ 0.7\,\mathrm{SRSS}$", color=C_VERM, ha="right", va="top", fontsize=8.0)

    # Certified crossing bracket shading
    ax1.axvspan(1.20, 1.24, color=C_BLUE, alpha=0.18)
    ax1.annotate(
        r"$\delta_\infty^{\mathrm{SRSS}} \in (1.20, 1.24)$",
        xy=(1.22, s2), xytext=(1.75, 1.15),
        fontsize=8.2, color=C_BLUE,
        arrowprops=dict(arrowstyle="->", color=C_BLUE, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.2", fc="white", ec=C_BLUE, alpha=0.9, lw=0.7),
    )
    ax1.plot([1.0], [s2], marker="s", color=C_DARK, ms=4.5, zorder=6)
    ax1.annotate(
        r"$\delta_2^{\mathrm{SRSS}} = 1$",
        xy=(1.0, s2), xytext=(0.35, 1.62),
        fontsize=8.2, color=C_DARK,
        arrowprops=dict(arrowstyle="->", color=C_DARK, lw=0.8),
    )

    ax1.set_xlim(0.0, 3.5)
    ax1.set_ylim(0.0, 2.05)
    ax1.set_xlabel(r"Dimensionless detuning $\delta = |\omega_2 - \omega_1|/(2\zeta\bar\omega)$")
    ax1.set_ylabel(r"Normalized peak separation $G / D$")
    ax1.set_title(r"(a) Universal slow-envelope hierarchy & SRSS shift")
    ax1.grid(True)
    ax1.legend(loc="lower right", frameon=True, framealpha=0.92, edgecolor="#D1D5DB", fontsize=7.3)

    # Panel B: Two-sided Exponential Contact Law (Theorem 4)
    # Plot (M_inf(delta) - L(delta)) / delta^2 vs pi/(2*delta) on semilogy!
    d_exp = np.linspace(0.14, 1.10, 200)
    x_exp = np.pi / (2.0 * d_exp)
    L_e = 2.0 * d_exp / (1.0 + d_exp ** 2)
    B3_e = L_e * (1.0 + d_exp / np.sinh(x_exp))
    M2_e = 2.0 * d_exp / np.sqrt(1.0 + d_exp ** 2)

    # Analytic bump lower bound with phi(s) = 16 s^2 (1-s)^2, eps = 1/16:
    # c_bump = (4 * (1/16) / pi) * int_0^1 u e^{-u} 16 u^2 (1-u)^2 du
    s_q = np.linspace(0, 1, 20001)
    I_phi = float(np.trapezoid(s_q * np.exp(-s_q) * 16.0 * s_q**2 * (1.0 - s_q)**2, s_q))
    c_bump = (4.0 / (16.0 * np.pi)) * I_phi
    bump_lb = c_bump * (d_exp ** 2) * np.exp(-x_exp)

    ax2.semilogy(x_exp, M2_e - L_e, color=C_DARK, lw=1.4, ls="-", label=r"$M_2(\delta) - L(\delta) \sim \delta^3$ (polynomial)")
    ax2.semilogy(x_exp, B3_e - L_e, color=C_PURPLE, lw=1.7, ls="--", label=r"$B_3(\delta) - L(\delta) \sim 4\delta^2 e^{-\pi/(2\delta)}$")
    ax2.semilogy(x_exp, bump_lb, color=C_GREEN, lw=1.6, ls="-.", label=r"Thm. 4 bump LB $c\,\delta^2 e^{-\pi/(2\delta)}$")

    # Numerical points with positive certified excess
    sub = [r for r in rows if 0.30 <= r["delta"] <= 1.25 and r["excess_lb"] > 0]
    xs = [np.pi / (2.0 * r["delta"]) for r in sub]
    ylb = [r["excess_lb"] for r in sub]
    yub = [r["excess_ub"] for r in sub]
    ax2.errorbar(
        xs,
        [0.5 * (a + b) for a, b in zip(ylb, yub)],
        yerr=[[0.5 * (b - a) for a, b in zip(ylb, yub)], [0.5 * (b - a) for a, b in zip(ylb, yub)]],
        fmt="o", color=C_BLUE, ms=4.5, capsize=2.5, lw=1.2,
        label=r"$M_\infty(\delta) - L(\delta)$ (primal--dual)",
    )
    ax2.set_xlim(1.2, 11.2)
    ax2.set_ylim(1e-7, 1.0)
    ax2.set_xlabel(r"Inverse detuning $\pi / (2\delta)$")
    ax2.set_ylabel(r"Excess above midpoint tone, $M(\delta) - L(\delta)$")
    ax2.set_title(r"(b) All-orders exponential contact $\Theta(\delta^2 e^{-\pi/(2\delta)})$")
    ax2.grid(True, which="both", alpha=0.3)
    ax2.legend(loc="lower left", frameon=True, framealpha=0.92, edgecolor="#D1D5DB", fontsize=7.5)

    save_both(fig, "fig1_slow_envelope_hierarchy")


def make_fig2(certs):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.2))
    fig.subplots_adjust(wspace=0.28)

    # Panel A: Unequal-Radius Geometry (Theorem 2)
    d = np.linspace(0.01, 4.0, 500)
    ratios = [1.0, 0.7, 0.5, 0.3]
    colors = [C_DARK, C_BLUE, C_VERM, C_GREEN]
    for rho, col in zip(ratios, colors):
        srss = math.hypot(1.0, rho)
        m2 = m2_unequal_closed(d, 1.0, rho) / srss
        d_cross = (1.0 + rho * rho) / (2.0 * rho)
        d_cap = math.sqrt(max(0.0, 1.0 - rho * rho)) / (2.0 * rho)
        ax1.plot(d, m2, color=col, lw=1.7, label=rf"$\rho = d_-/d_+ = {rho:.1f}$ ($\delta_2^{{\mathrm{{SRSS}}}}={d_cross:.2f}$)")
        ax1.plot([d_cross], [1.0], marker="o", color=col, ms=5.0, zorder=6)
        if d_cap > 0.02:
            y_cap = (2.0 * d_cap * rho) / srss
            ax1.plot([d_cap], [y_cap], marker="d", color=col, ms=4.5, mfc="white", mew=1.3, zorder=6)

    ax1.axhline(1.0, color=C_GRAY, lw=1.0, ls="--")
    ax1.text(3.95, 1.02, r"SRSS $= 1$", color=C_GRAY, ha="right", va="bottom", fontsize=8.2)
    ax1.axhline(0.7, color=C_GRAY, lw=0.9, ls=":")
    ax1.text(3.95, 0.715, r"EC8 $0.7\,\mathrm{SRSS}$", color=C_GRAY, ha="right", va="bottom", fontsize=8.0)
    ax1.annotate(
        "Hollow diamonds:\ncap-to-interior transition\n" + r"$\delta = \frac{\sqrt{1-\rho^2}}{2\rho}$",
        xy=(0.866, 0.775), xytext=(1.32, 0.44),
        fontsize=7.4, color=C_DARK,
        arrowprops=dict(arrowstyle="->", color=C_DARK, lw=0.8),
        bbox=dict(boxstyle="round,pad=0.25", fc="white", ec="#D1D5DB", alpha=0.95),
    )
    ax1.set_xlim(0.0, 4.0)
    ax1.set_ylim(0.0, 1.48)
    ax1.set_xlabel(r"Dimensionless detuning $\delta$")
    ax1.set_ylabel(r"$M_2(\delta; d_+, d_-) / \sqrt{d_+^2 + d_-^2}$")
    ax1.set_title(r"(a) Exact unequal-ordinate 2-oscillator law (Thm. 2)")
    ax1.grid(True)
    ax1.legend(loc="lower right", frameon=True, framealpha=0.92, edgecolor="#D1D5DB", fontsize=7.4)

    # Panel B: Certified Finite-Damping 5% Full-Line EC8 Witness (Package 4)
    w_ec8 = certs["package_4"]["ec8_1p2_0p6"]
    T0 = float(Fraction(w_ec8["T0"]))
    zeta = float(Fraction(w_ec8["zeta"]))
    M = int(w_ec8["M"])
    c_m = np.array([float(Fraction(s)) for s in w_ec8["c_m"]])
    s_m = np.array([float(Fraction(s)) for s in w_ec8["s_m"]])
    cs = c_m - 1j * s_m
    Om = np.arange(1, M + 1) * (2.0 * np.pi / T0)

    T_plot = np.geomspace(0.04, 6.0, 500)
    w_plot = 2.0 * np.pi / T_plot
    D_env = S_d_ec8_soilC(T_plot)
    ts = np.linspace(0.0, T0, 720, endpoint=False)
    E_mat = np.exp(1j * np.outer(ts, Om))
    H_mat = -1.0 / (w_plot[:, None] ** 2 - Om[None, :] ** 2 + 2j * zeta * w_plot[:, None] * Om[None, :])
    X_max = np.max(np.abs(np.real((H_mat * cs[None, :]) @ E_mat.T)), axis=1)

    ax2.loglog(T_plot, D_env, color=C_DARK, lw=2.0, label=r"EC8 Type-1 Soil C $S_{De}(T)$ ($\zeta=5\%$)")
    ax2.loglog(T_plot, X_max, color=C_BLUE, lw=1.7, label=r"Certified 12-harmonic witness $\max_t |x_\omega(t)|$")
    ax2.fill_between(T_plot, X_max, D_env, color=C_SKY, alpha=0.18)

    for Tv, lbl, xmul, ymul, ha in [(0.6, r"$T_2=0.6\,\mathrm{s}$", 0.85, 0.14, "right"), (1.2, r"$T_1=1.2\,\mathrm{s}$", 1.09, 0.22, "left")]:
        Dv = float(S_d_ec8_soilC(Tv))
        ax2.axvline(Tv, color=C_VERM, lw=0.9, ls="--", alpha=0.7)
        ax2.plot([Tv], [Dv], marker="o", color=C_VERM, ms=5.0, zorder=6)
        ax2.text(Tv * xmul, Dv * ymul, lbl, color=C_VERM, ha=ha, fontsize=8.0)

    r_srss_ec8 = w_ec8["float_G_over_SRSS"]
    r_07_ec8 = w_ec8["float_G_over_EC8_0p7"]
    r_abs_ec8 = 100.0 * w_ec8["float_G_over_ABS"]
    ax2.text(
        0.046, 0.115,
        "Certified on ALL $T \\in (0,\\infty)$:\n"
        rf"$G / \mathrm{{SRSS}} = {r_srss_ec8:.3f}\times$" + "\n"
        rf"$G / (0.7\,\mathrm{{SRSS}}) = {r_07_ec8:.3f}\times$" + "\n"
        rf"$G / (D_1 + D_2) = {r_abs_ec8:.1f}\%$",
        fontsize=7.7, color=C_DARK, va="top",
        bbox=dict(boxstyle="round,pad=0.3", fc="white", ec=C_BLUE, alpha=0.95, lw=0.9),
    )
    ax2.set_xlim(0.04, 6.0)
    ax2.set_ylim(5e-5, 0.16)
    ax2.set_xlabel(r"Natural period $T$ (s)")
    ax2.set_ylabel(r"Peak displacement $S_d(T)$ (normalized $a_g S = 1\,\mathrm{m/s}^2$)")
    ax2.set_title(r"(b) Full-line $\zeta=5\%$ EC8 witness (Package 4)")
    ax2.grid(True, which="both", alpha=0.3)
    ax2.legend(loc="lower right", frameon=True, framealpha=0.92, edgecolor="#D1D5DB", fontsize=7.6)

    save_both(fig, "fig2_unequal_and_witnesses")


def make_fig3(curve_data):
    c5 = curve_data["theorem5a_counterexample"]
    A, b = c5["A"], c5["b"]
    rows = c5["rows"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.1))
    fig.subplots_adjust(wspace=0.28)

    # Panel A: Spectral profile across omega in [0.8, 3.2] at zeta = 0.005 showing
    # max_{omega in J} |x_w| ~ 0.99002 < 1 on J = [0.9, 1.1] vs giant off-band third-harmonic resonance at omega = 3!
    zeta_demo = 0.005
    a1 = -2j * zeta_demo * A
    a3 = (-8.0 + 6j * zeta_demo) * b
    w_grid = np.unique(np.concatenate([
        np.linspace(0.8, 1.2, 600),
        np.linspace(1.2, 2.8, 200),
        np.linspace(2.8, 3.2, 600),
        np.linspace(2.96, 3.04, 400),
    ]))
    ts = np.linspace(0.0, 2.0 * np.pi, 360, endpoint=False)
    H1 = -a1 / (w_grid ** 2 - 1.0 + 2j * zeta_demo * w_grid)
    H3 = -a3 / (w_grid ** 2 - 9.0 + 6j * zeta_demo * w_grid)
    max_x = np.max(np.abs(np.real(H1[:, None] * np.exp(1j * ts[None, :]) + H3[:, None] * np.exp(3j * ts[None, :]))), axis=1)

    ax1.semilogy(w_grid, max_x, color=C_BLUE, lw=1.6, label=r"Peak displacement $\max_t |x_\omega(t)|$ ($\zeta=0.005$)")
    ax1.axvspan(0.9, 1.1, color=C_GREEN, alpha=0.18, label=r"Fixed design band $J = [0.9, 1.1]$ ($D \equiv 1$)")
    ax1.axhline(1.0, color=C_DARK, lw=1.1, ls="--")
    ax1.annotate(
        r"Inside $J$: $\max_{\omega\in J}|x_\omega| \approx 0.99002 < 1$" + "\n(3rd harmonic clips $\\cos t$ peaks)",
        xy=(1.0, 0.99), xytext=(1.22, 0.25),
        fontsize=7.8, color=C_DARK,
        arrowprops=dict(arrowstyle="->", color=C_DARK, lw=0.85),
        bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=C_GREEN, alpha=0.94),
    )
    ax1.annotate(
        r"Off-band resonance at $\omega = 3$" + "\n" + r"($|x_3| = O(1/\zeta) \approx 1.78 > 1$;" + "\neliminated by $J = [\\omega_{\\min}, \\infty)$)",
        xy=(3.0, float(np.max(max_x))), xytext=(1.45, 2.7),
        fontsize=7.8, color=C_VERM,
        arrowprops=dict(arrowstyle="->", color=C_VERM, lw=0.9),
        bbox=dict(boxstyle="round,pad=0.25", fc="white", ec=C_VERM, alpha=0.95),
    )
    ax1.set_xlim(0.8, 3.25)
    ax1.set_ylim(0.015, 12.0)
    ax1.set_xlabel(r"Oscillator frequency $\omega$ (normalized $\omega_0 = 1$)")
    ax1.set_ylabel(r"Steady peak response $\max_t |x_\omega(t)|$")
    ax1.set_title(r"(a) Third-harmonic peak-clipping mechanism (Thm. 5A)")
    ax1.grid(True, which="both", alpha=0.3)
    ax1.legend(loc="lower right", frameon=True, framealpha=0.92, edgecolor="#D1D5DB", fontsize=7.5)

    # Panel B: Convergence as zeta -> 0 strictly above B_3(1/4) >= M_inf(1/4)!
    zs = np.array([r["zeta"] for r in rows])
    rel_raw = np.array([r["rel_peak"] for r in rows])
    rel_norm = np.array([r["normalized_rel"] for r in rows])
    L_val = c5["L"]
    B3_val = c5["B3"]

    ax2.semilogx(zs, rel_norm, color=C_VERM, lw=1.8, marker="o", ms=4.5, label=r"Rescaled physical $G_{\mathrm{phys}}(\zeta)/\max_J |x_\omega|$")
    ax2.semilogx(zs, rel_raw, color=C_BLUE, lw=1.6, ls="-.", marker="s", ms=4.0, label=r"Unscaled feasible $G_{\mathrm{phys}}(\zeta)$ ($\max_J|x_\omega|<1$)")
    ax2.axhline(B3_val, color=C_PURPLE, lw=1.5, ls="--", label=rf"$B_3(1/4) = {B3_val:.6f} \geq M_\infty(1/4)$")
    ax2.axhline(L_val, color=C_GREEN, lw=1.3, ls=":", label=rf"$L(1/4) = {L_val:.6f}$")
    ax2.fill_between([zs.min() * 0.8, zs.max() * 1.2], L_val, B3_val, color=C_PURPLE, alpha=0.14)
    ax2.invert_xaxis()
    ax2.set_xlim(zs.max() * 1.3, zs.min() * 0.75)
    ax2.set_ylim(0.469, 0.482)
    ax2.set_xlabel(r"Damping ratio $\zeta$ (decreasing rightward, $\zeta \downarrow 0$)")
    ax2.set_ylabel(r"Relative displacement peak at $\delta = 1/4$")
    ax2.set_title(r"(b) Strict overshoot above $M_\infty(1/4)$ on fixed band $J$")
    ax2.grid(True, which="both", alpha=0.3)
    ax2.legend(loc="center right", bbox_to_anchor=(0.98, 0.30), frameon=True, framealpha=0.95, edgecolor="#D1D5DB", fontsize=7.3)

    save_both(fig, "fig3_physical_counterexample")


def make_fig4(eq_data, certs):
    periods = eq_data["metadata"]["period_grid_s"]
    n_p = len(periods)
    pairs = eq_data["comparison_a_45pairs"]
    p_idx = {p: i for i, p in enumerate(periods)}

    # Build upper-triangular heatmap of SRSS exceedance % (lower-tri: max G/SRSS!)
    mat_exc = np.full((n_p, n_p), np.nan)
    mat_max = np.full((n_p, n_p), np.nan)
    pair_map = {}
    for e in pairs:
        i = p_idx[e["T_short_s"]]
        j = p_idx[e["T_long_s"]]
        mat_exc[i, j] = 100.0 * e["two_sided_vs_SRSS"]["rec_exceed_rate"]
        mat_max[j, i] = e["two_sided_vs_SRSS"]["rec_max"]
        pair_map[(e["T_short_s"], e["T_long_s"])] = e

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.8, 4.5))
    fig.subplots_adjust(wspace=0.58)

    # Panel A: Upper triangle = % exceeding SRSS (0-80%); annotate every cell!
    im = ax1.imshow(mat_exc, cmap="YlOrRd", vmin=0.0, vmax=80.0, origin="upper", aspect="equal")
    for i in range(n_p):
        for j in range(n_p):
            if j > i:
                val = mat_exc[i, j]
                txt_col = "white" if val >= 52.0 else C_DARK
                ax1.text(j, i, f"{val:.0f}", ha="center", va="center", fontsize=6.8, color=txt_col, fontweight="bold")
            elif i > j:
                val = mat_max[i, j]
                ax1.text(j, i, f"{val:.2f}", ha="center", va="center", fontsize=6.5, color="#374151")
            else:
                ax1.text(j, i, "—", ha="center", va="center", fontsize=7.0, color="#9CA3AF")

    labels = [f"{p:.1f}" for p in periods]
    ax1.set_xticks(range(n_p))
    ax1.set_xticklabels(labels, fontsize=7.8)
    ax1.set_yticks(range(n_p))
    ax1.set_yticklabels(labels, fontsize=7.8)
    ax1.set_xlabel(r"Longer period $T_{\mathrm{long}}$ (s)  [upper: $\%$ of 149 records $>$ SRSS]")
    ax1.set_ylabel(r"Shorter period $T_{\mathrm{short}}$ (s)  [lower: $\max\,G_k/\mathrm{SRSS}_k$]")
    ax1.set_title(r"(a) Full 45-pair grid (149 real records, 21 events, $\zeta=5\%$)")
    cbar = fig.colorbar(im, ax=ax1, fraction=0.046, pad=0.03)
    cbar.set_label(r"Records $>$ SRSS ($\%$)", fontsize=8.0)

    # Panel B: Regime comparison bar/range plot across key pairs + code suites + certified witness!
    # Plot key comparisons horizontally (clean, zero clutter!)
    items = [
        ("Close (1.0, 1.2)s\n149 EQs (2-sided)", pair_map[(1.0, 1.2)]["two_sided_vs_SRSS"]["rec_median"], pair_map[(1.0, 1.2)]["two_sided_vs_SRSS"]["rec_max"], C_SKY),
        ("Mod. (0.8, 1.0)s\n149 EQs (2-sided)", pair_map[(0.8, 1.0)]["two_sided_vs_SRSS"]["rec_median"], pair_map[(0.8, 1.0)]["two_sided_vs_SRSS"]["rec_max"], C_SKY),
        ("2:1 (0.6, 1.2)s\n149 EQs (1-sided +)", pair_map[(0.6, 1.2)]["one_sided_pos_vs_SRSS"]["rec_median"], pair_map[(0.6, 1.2)]["one_sided_pos_vs_SRSS"]["rec_max"], C_AMBER),
        ("2:1 (0.6, 1.2)s\n149 EQs (2-sided)", pair_map[(0.6, 1.2)]["two_sided_vs_SRSS"]["rec_median"], pair_map[(0.6, 1.2)]["two_sided_vs_SRSS"]["rec_max"], C_BLUE),
        ("2:1 (0.5, 1.0)s\n149 EQs (2-sided)", pair_map[(0.5, 1.0)]["two_sided_vs_SRSS"]["rec_median"], pair_map[(0.5, 1.0)]["two_sided_vs_SRSS"]["rec_max"], C_BLUE),
        ("2:1 (1.0, 2.0)s\n149 EQs (2-sided)", pair_map[(1.0, 2.0)]["two_sided_vs_SRSS"]["rec_median"], pair_map[(1.0, 2.0)]["two_sided_vs_SRSS"]["rec_max"], C_BLUE),
        ("EC8 7-rec suites\n(0.6, 1.2)s mean", eq_data["comparison_c_code_suites"]["EC8_7record_suites"]["0.6_1.2"]["mean_G_over_SRSS_tar"], eq_data["comparison_c_code_suites"]["EC8_7record_suites"]["0.6_1.2"]["q05_q95_G_over_SRSS_tar"][1], C_PURPLE),
        ("Cert. EC8 witness\n(0.6, 1.2)s full-line", certs["package_4"]["ec8_1p2_0p6"]["float_G_over_SRSS"], certs["package_4"]["ec8_1p2_0p6"]["float_G_over_SRSS"], C_VERM),
    ]
    ys = np.arange(len(items))
    for y, (lbl, med, mx, col) in enumerate(items):
        if abs(mx - med) > 1e-4:
            ax2.hlines(y, med, mx, color=col, lw=3.0, alpha=0.75)
            ax2.plot([med], [y], marker="o", color=col, ms=6.0, zorder=5)
            ax2.plot([mx], [y], marker=">", color=col, ms=6.0, zorder=5)
        else:
            ax2.plot([med], [y], marker="*", color=col, ms=10.5, zorder=6)

    ax2.axvline(0.7, color=C_VERM, lw=1.2, ls=":", label=r"EC8 $0.7\,\mathrm{SRSS}$")
    ax2.axvline(1.0, color=C_DARK, lw=1.3, ls="--", label=r"Unreduced $\mathrm{SRSS} = 1.0$")
    ax2.axvline(3.0 / math.sqrt(5.0), color=C_GRAY, lw=1.0, ls="-.", label=r"2:1 ABS/SRSS $= 3/\sqrt{5} \approx 1.342$")

    ax2.set_yticks(ys)
    ax2.set_yticklabels([it[0] for it in items], fontsize=7.6)
    ax2.set_xlim(0.55, 1.66)
    ax2.set_xlabel(r"Separation ratio $G / \mathrm{SRSS}$  (circle: median/mean; arrow: max/95th pct)")
    ax2.set_title(r"(b) Real-EQ medians, maxima, suites & certified witness")
    ax2.grid(True, axis="x")
    ax2.legend(loc="upper left", frameon=True, framealpha=0.95, edgecolor="#D1D5DB", fontsize=7.2)

    save_both(fig, "fig4_earthquake_benchmark")


def main():
    curve_data = json.loads(CURVE_JSON.read_text())
    certs = json.loads(CERT_JSON.read_text())
    eq_data = json.loads(EQ_JSON.read_text())
    print("Generating 4 vector publication figures (SVG + PDF)...")
    make_fig1(curve_data)
    make_fig2(certs)
    make_fig3(curve_data)
    make_fig4(eq_data, certs)
    print("All 4 figures generated successfully.")


if __name__ == "__main__":
    main()
