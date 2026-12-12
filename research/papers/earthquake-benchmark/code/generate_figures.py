#!/usr/bin/env python3
"""
Generate 3 publication-grade Computer-Modern SVG vector figures for the
Real Recorded Earthquake Catalog Benchmark (Papers II–VI + SafeZones):

  1. ../figures/fig1_catalog_vs_lean_floors.svg
  2. ../figures/fig2_empirical_jacobsen_and_rank_inversion.svg
  3. ../figures/fig3_empirical_soft_story_vs_rocking_spine.svg
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
import numpy as np
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from mpl_toolkits.axes_grid1.inset_locator import inset_axes
from scipy.optimize import brentq

mpl.rcParams.update({
    "font.family": "serif",
    "font.serif": ["DejaVu Serif", "Computer Modern Roman"],
    "mathtext.fontset": "cm",
    "svg.fonttype": "path",
    "axes.linewidth": 0.78,
    "axes.edgecolor": "#2c3e50",
    "axes.labelcolor": "#1a252f",
    "xtick.color": "#2c3e50",
    "ytick.color": "#2c3e50",
    "xtick.major.width": 0.65,
    "ytick.major.width": 0.65,
    "xtick.major.size": 3.2,
    "ytick.major.size": 3.2,
    "xtick.minor.size": 1.8,
    "ytick.minor.size": 1.8,
    "xtick.labelsize": 7.4,
    "ytick.labelsize": 7.4,
    "axes.labelsize": 8.4,
    "axes.titlesize": 8.7,
    "legend.fontsize": 6.3,
    "grid.color": "#bdc3c7",
    "grid.linewidth": 0.45,
    "grid.linestyle": "--",
    "grid.alpha": 0.48,
})

NAVY = "#1B3A5C"
CRIMSON = "#C0392B"
TEAL = "#117A65"
AMBER = "#D68910"
SLATE = "#5D6D7E"
PURPLE = "#6C3483"
ROYAL = "#2471A3"
GREEN = "#1E8449"

PI = math.pi
G_ACC = 9.80665

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = Path(__file__).resolve().parent / "verified_earthquake_results.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def save_svg(fig, name: str) -> None:
    out = FIG_DIR / name
    fig.savefig(out, format="svg", bbox_inches="tight", pad_inches=0.07)
    plt.close(fig)
    print(f"Wrote {out}")


def linear_pga_cutoff(zeta: float) -> float:
    wd = math.sqrt(1.0 - zeta * zeta)
    r = math.exp(-PI * zeta / wd)
    return (1.0 - r) / (1.0 + r)


def linear_clipped_pontryagin_E(M: float, zeta: float) -> float:
    M_cut = linear_pga_cutoff(zeta)
    if M <= M_cut * (1.0 + 1e-12):
        return float("inf")
    wd = math.sqrt(1.0 - zeta * zeta)
    T_eff = min(14.0 / zeta, 600.0)
    s = np.linspace(0.0, T_eff, 6000)
    g = np.abs(np.exp(-zeta * s) * np.sin(wd * s) / wd)
    g_l2_sq = float(np.trapezoid(g * g, s))
    g_max = float(np.max(g))
    lam0 = 1.0 / g_l2_sq
    if lam0 * g_max <= M:
        return 1.0 / g_l2_sq
    def x_of_lam(lam: float) -> float:
        return float(np.trapezoid(np.minimum(lam * g, M) * g, s)) - 1.0
    lo, hi = lam0, lam0 * 2.0
    while x_of_lam(hi) < 0.0 and hi < 1e8:
        hi *= 2.0
    if x_of_lam(hi) < 0.0:
        return float("inf")
    lam_s = brentq(x_of_lam, lo, hi, xtol=1e-8)
    excess = np.maximum(0.0, lam_s * g - M)
    return 2.0 * lam_s - (lam_s ** 2) * g_l2_sq + float(np.trapezoid(excess * excess, s))


def fps_curve_points(pga_grid: np.ndarray, R: float, mu_f: float, D: float, IA_opt: float):
    fac = (PI * math.sqrt(G_ACC) * D * D) / (2.0 * (R ** 1.5))
    E_opt = IA_opt / fac
    mu = mu_f * R / D
    xs, ys = [], []
    for pga in pga_grid:
        if pga <= mu_f * 1.005:
            continue
        M = pga * R / D
        E_clip = (M * M) / (M - mu) if M < 2.0 * mu else 4.0 * mu
        xs.append(pga)
        ys.append(fac * max(E_opt, E_clip))
    return np.array(xs), np.array(ys)


# ---------------------------------------------------------------------------
# FIGURE 1: Catalog IDA vs. Lean 4 Floors (a) + 2D Safe Zones Overlay (b)
# ---------------------------------------------------------------------------

def build_fig1(data: dict) -> None:
    recs = data["per_record"]
    floors = data["floors_and_baselines"]
    rng = np.random.default_rng(2026)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.6, 4.35), gridspec_kw={"width_ratios": [1.22, 1.0]})
    fig.subplots_adjust(wspace=0.25)

    # ===== PANEL (a): Normalized IDA Margin I_{A,fail} / I_{A,Lean4}^* across 10 Archetypes =====
    models = [
        ("imk_braced",     floors["imk_braced"]["IA_lean4_mps"],    "IMK Braced (P6)"),
        ("pt0_wall",       floors["pt0_wall"]["IA_lean4_mps"],      "PT Wall (P4)"),
        ("hospital_fps",   floors["hospital_fps"]["IA_lean4_mps"],  "Hosp. FPS (P3)"),
        ("soft_pdelta",    floors["soft_pdelta"]["IA_lean4_mps"],   "Soft $P$–$\\Delta$ (P4)"),
        ("rc_wall",        floors["rc_wall"]["IA_lean4_mps"],       "RC Wall (P4)"),
        ("park_ang_rc",    floors["park_ang_rc"]["IA_lean4_mps"],   "Park–Ang (P6)"),
        ("lng_fps",        floors["lng_fps"]["IA_lean4_mps"],       "LNG FPS (P3)"),
        ("mdof4_unbraced", floors["mdof4"]["IA_mdof_lb_mps"],       "4-St. MDOF (P5)"),
        ("mdof8_unbraced", floors["mdof8"]["IA_mdof_lb_mps"],       "8-St. MDOF (P5)"),
        ("rocking_pier",   floors["rocking_pier"]["IA_lean4_mps"],  "Rock. Pier (P2)"),
    ]

    ax1.axhspan(0.32, 1.0, color="#FADBD8", alpha=0.55, zorder=0)
    ax1.axhline(1.0, color=CRIMSON, lw=1.7, ls="-", zorder=4)
    ax1.text(
        4.5, 0.56,
        r"$\mathbf{FORBIDDEN\;BY\;LEAN\;4\;THEOREMS}\;\;(0\;/\;2{,}235\;\mathrm{violations})$",
        fontsize=7.0, color="#922B21", ha="center", va="center", zorder=5,
        bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=CRIMSON, alpha=0.93, lw=0.65),
    )

    reg_style = {
        "near_fault_pulse":         (CRIMSON, "o", 10.5, 0.42, "Near-fault pulse (n=88)"),
        "subduction_long_duration": (ROYAL,   "s", 10.5, 0.52, "Subduction / long-dur. (n=27)"),
        "crustal_strong":           (AMBER,   "^", 10.5, 0.48, "Crustal strong (n=16)"),
        "moderate_regional":        (GREEN,   "D", 9.5,  0.50, "Moderate regional (n=18)"),
    }

    for idx, (mkey, flr, lbl) in enumerate(models):
        ratios = np.array([r["ida_IA_fail_mps"][mkey] / flr for r in recs])
        regs = [r["regime"] for r in recs]

        for reg_name, (col, mk, sz, alp, _) in reg_style.items():
            mask = np.array([rg == reg_name for rg in regs])
            if not np.any(mask):
                continue
            ys = np.minimum(ratios[mask], 1800.0)
            xs = idx + rng.uniform(-0.22, 0.22, size=len(ys))
            ax1.scatter(xs, ys, s=sz, marker=mk, color=col, alpha=alp, edgecolors="none", zorder=2)

        p10, med, p90 = np.percentile(ratios, [10, 50, 90])
        r_min = float(np.min(ratios))
        ax1.plot([idx, idx], [p10, min(p90, 1800.0)], color=NAVY, lw=1.6, zorder=5)
        ax1.plot([idx - 0.14, idx + 0.14], [p10, p10], color=NAVY, lw=1.15, zorder=5)
        ax1.plot([idx - 0.14, idx + 0.14], [min(p90, 1800.0), min(p90, 1800.0)], color=NAVY, lw=1.15, zorder=5)
        ax1.scatter([idx], [med], s=30, marker="D", facecolor="white", edgecolor=NAVY, lw=1.2, zorder=6)
        ax1.scatter([idx], [r_min], s=46, marker="*", facecolor="#F4D03F", edgecolor="#1a252f", lw=0.6, zorder=7)

        # Clean staggered minimum labels (zero collision between 8-St. and Rock. Pier!)
        if idx == 8:
            y_txt = r_min * 0.64
            ax1.text(idx - 0.10, y_txt, f"{r_min:.2f}×", fontsize=5.7, fontweight="bold",
                     color="#1a252f", ha="center", va="top", zorder=8)
        elif idx == 9:
            y_txt = r_min * 0.42
            ax1.text(idx + 0.05, y_txt, f"{r_min:.2f}×", fontsize=5.7, fontweight="bold",
                     color="#1a252f", ha="center", va="top", zorder=8)
        else:
            y_txt = r_min * 0.67 if r_min > 4.2 else r_min * 0.63
            ax1.text(idx, max(1.16, y_txt), f"{r_min:.2f}×", fontsize=5.8, fontweight="bold",
                     color="#1a252f", ha="center", va="top", zorder=8)

    ax1.set_yscale("log")
    ax1.set_xlim(-0.65, len(models) - 0.30)
    ax1.set_ylim(0.32, 2400.0)
    ax1.set_xticks(range(len(models)))
    ax1.set_xticklabels([m[2] for m in models], fontsize=6.4, rotation=32, ha="right", rotation_mode="anchor")
    ax1.set_ylabel(r"Empirical Collapse Ratio $I_{A,\mathrm{fail}}^{\mathrm{real}} / I_{A,\mathrm{Lean4}}^*$")
    ax1.set_title(r"(a) Exact IDA Margins Over Lean 4 Floors (149 Real Earthquakes)", pad=6)
    ax1.grid(True, axis="y", which="major")
    ax1.grid(True, axis="y", which="minor", alpha=0.18, lw=0.3)

    leg_a = [
        Line2D([0], [0], marker="*", color="none", markerfacecolor="#F4D03F", markeredgecolor="#1a252f", ms=7.2, label="Closest real record to Lean 4 floor"),
        Line2D([0], [0], marker="D", color=NAVY, markerfacecolor="white", markeredgecolor=NAVY, lw=1.4, ms=4.8, label="Median & 10th–90th percentile"),
    ]
    ax1.legend(handles=leg_a, loc="upper left", fontsize=6.0, frameon=True, framealpha=0.95, edgecolor="#cbd5e1")

    # ===== PANEL (b): Unscaled 149 Real Recordings Overlaid on 2D (PGA, I_A) Safe Zones =====
    x_min, x_max = 0.014, 2.35
    y_min, y_max = 0.015, 44.0
    pga_grid = np.geomspace(0.014, x_max, 110)

    pd_fac = (0.12 ** 2) * G_ACC * 1.2 / 4.0
    pd_IA = pd_fac * (4.0 * 0.02 * 11.0)
    ax2.plot([x_min, x_max], [pd_IA, pd_IA], color=CRIMSON, lw=1.35, ls="--", zorder=4,
             label=r"Soft-Story $P\text{--}\Delta$ ($I_A^*=0.037\,\mathrm{m/s}$)")
    ax2.fill_between([x_min, x_max], y_min, pd_IA, color="#FADBD8", alpha=0.35, zorder=1)

    rc_cut = floors["rc_wall"]["PGA_cut_g"]
    rc_IA = floors["rc_wall"]["IA_lean4_mps"]
    rc_xs = [rc_cut] + [p for p in pga_grid if p > rc_cut * 1.02]
    rc_ys = [y_max * 1.2] + [max(rc_IA, ((0.20 ** 2) * G_ACC * 0.8 / 4.0) * linear_clipped_pontryagin_E(p / 0.20, 0.05)) for p in pga_grid if p > rc_cut * 1.02]
    ax2.plot(rc_xs, rc_ys, color=AMBER, lw=1.6, ls="-", zorder=4,
             label=r"8-Story RC Wall ($\zeta{=}5\%$: $0.016g,\,0.113\,\mathrm{m/s}$)")
    ax2.fill_between(rc_xs[1:], y_min, np.minimum(rc_ys[1:], y_max), color="#FCF3CF", alpha=0.28, zorder=1)

    fps_IA = floors["hospital_fps"]["IA_lean4_mps"]
    fx, fy = fps_curve_points(pga_grid, 2.2, 0.06, 0.35, fps_IA)
    fx_p = np.concatenate([[0.0604], fx])
    fy_p = np.concatenate([[y_max * 1.2], fy])
    ax2.plot(fx_p, fy_p, color=NAVY, lw=1.75, ls="-", zorder=5,
             label=r"Hospital FPS ($\mu_f{=}0.06$: $0.060g,\,0.349\,\mathrm{m/s}$)")
    ax2.fill_between(fx_p, y_min, np.minimum(fy_p, y_max), color="#D4E6F1", alpha=0.24, zorder=1)
    ax2.fill_betweenx([y_min, y_max], x_min, 0.060, color="#D4E6F1", alpha=0.22, zorder=1)

    pt_cut = floors["pt0_wall"]["PGA_cut_g"]
    pt_IA = floors["pt0_wall"]["IA_lean4_mps"]
    ax2.plot([pt_cut, pt_cut, x_max], [y_max * 1.2, pt_IA, pt_IA], color=TEAL, lw=1.75, ls="-", zorder=5,
             label=r"PT Self-Centering Wall ($0.20g,\,0.284\,\mathrm{m/s}$)")

    rk_cut = floors["rocking_pier"]["PGA_cut_g"]
    rk_IA = floors["rocking_pier"]["IA_lean4_mps"]
    ax2.plot([rk_cut, rk_cut, x_max], [y_max * 1.2, rk_IA, rk_IA], color=PURPLE, lw=1.55, ls="-.", zorder=5,
             label=r"Rocking Bridge Pier ($0.245g,\,0.311\,\mathrm{m/s}$)")

    for reg_name, (col, mk, _, _, reg_lbl) in reg_style.items():
        sub = [r for r in recs if r["regime"] == reg_name]
        ax2.scatter([r["PGA_g"] for r in sub], [r["IA_mps"] for r in sub],
                    s=21, marker=mk, facecolor=col, edgecolor="#1a252f", lw=0.45, alpha=0.84, zorder=7)

    # Zero-overlap landmark annotations positioned strictly in open white space!
    landmarks = [
        ("chichi1999_A_B084_HNE",        "1999 Chi-Chi\nTCU084",     (0.46, 25.0), "right", "center"),
        ("pazarcik2023_TK_2708_HNE",     "2023 Pazarcik\nTK.2708",   (0.28, 12.2), "right", "center"),
        ("christchurch2011_NZ_HVSC_HN2", "2011 Chch.\nHVSC (1.53g)", (1.42, 2.05), "center", "top"),
        ("illapel2015_C1_CO03_HNE",      "2015 Illapel\nCO03 (44s)", (0.145, 5.2), "right", "center"),
        ("illapel2015_C1_VA01_HNN",      "2015 Illapel\nVA01 (safe)",(0.055, 0.50), "center", "bottom"),
    ]
    rec_map = {r["record_id"]: r for r in recs}
    for rid, txt, (tx, ty), ha, va in landmarks:
        if rid not in rec_map:
            continue
        r = rec_map[rid]
        ax2.annotate(
            txt, xy=(r["PGA_g"], r["IA_mps"]), xytext=(tx, ty), textcoords="data",
            fontsize=5.6, color="#1a252f", ha=ha, va=va, zorder=10,
            bbox=dict(boxstyle="round,pad=0.14", facecolor="white", edgecolor="none", alpha=0.78),
            arrowprops=dict(arrowstyle="-", color="#566573", lw=0.55, shrinkA=1, shrinkB=2.5),
        )

    # Narrow PGA-immune badge fitting 100% INSIDE the [0.016, 0.056] strip!
    ax2.text(
        0.0295, 22.0,
        "FPS / PT /\nPier\nPGA-\nIMMUNE\n(0/127\nviol.)",
        fontsize=5.2, fontweight="bold", color=NAVY, ha="center", va="top",
        bbox=dict(boxstyle="round,pad=0.20", facecolor="white", edgecolor=NAVY, alpha=0.92, lw=0.55),
        zorder=9,
    )

    ax2.set_xscale("log")
    ax2.set_yscale("log")
    ax2.set_xlim(x_min, x_max)
    ax2.set_ylim(y_min, y_max)
    ax2.set_xlabel(r"Unscaled Recorded $\mathrm{PGA}$ [$g$]")
    ax2.set_ylabel(r"Unscaled Recorded Arias Intensity $I_A$ [m/s]")
    ax2.set_title(r"(b) 149 Real Recordings vs. 2D $(\mathrm{PGA},\, I_A)$ Safe Zones", pad=6)
    ax2.grid(True, which="major")
    ax2.grid(True, which="minor", alpha=0.18, lw=0.3)

    handles_reg = [
        Line2D([0], [0], marker=mk, color="none", markerfacecolor=col, markeredgecolor="#1a252f",
               markeredgewidth=0.45, ms=4.8, label=lbl)
        for col, mk, _, _, lbl in reg_style.values()
    ]
    handles_sz, _ = ax2.get_legend_handles_labels()
    fig.legend(
        handles=handles_reg + handles_sz,
        loc="upper center", bbox_to_anchor=(0.5, -0.095), ncol=3,
        fontsize=6.0, frameon=True, framealpha=0.96, edgecolor="#cbd5e1",
        handlelength=1.8, columnspacing=1.0,
    )

    save_svg(fig, "fig1_catalog_vs_lean_floors.svg")


# ---------------------------------------------------------------------------
# FIGURE 2: Empirical Jacobsen Sign Reversal (a) & PT vs RC Inversion (b)
# ---------------------------------------------------------------------------

def build_fig2(data: dict) -> None:
    recs = data["per_record"]
    s4 = data["summary"]["paper4_jacobsen_and_rank_inversion"]
    floors = data["floors_and_baselines"]

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.4, 4.10))
    fig.subplots_adjust(wspace=0.28)

    # ===== PANEL (a): Empirical Exceedance CDF of Record-by-Record Jacobsen EL Ratio =====
    r_mrf = np.sort([r["equiv_linear_IA_mps"]["steel_mrf_jac_el"] / r["ida_IA_fail_mps"]["steel_mrf"] for r in recs])
    r_rc = np.sort([r["equiv_linear_IA_mps"]["rc_wall_jac_el"] / r["ida_IA_fail_mps"]["rc_wall"] for r in recs])
    r_pt0 = np.sort([r["equiv_linear_IA_mps"]["pt_wall_jac_el"] / r["ida_IA_fail_mps"]["pt0_wall"] for r in recs])
    exc = 100.0 * (1.0 - np.arange(len(recs)) / len(recs))

    ax1.axvspan(1.0, 16.0, color="#FADBD8", alpha=0.36, zorder=0)
    ax1.axvspan(0.20, 1.0, color="#D1F2EB", alpha=0.32, zorder=0)
    ax1.axvline(1.0, color="#1a252f", lw=1.35, ls="--", zorder=3)

    ax1.step(r_mrf, exc, where="post", color=CRIMSON, lw=2.0, zorder=5,
             label=rf"4-Story Steel MRF ($\zeta{{=}}2\%$): $\mathbf{{92.0\%}}$ UNSAFE (med {s4['steel_mrf_jac_el_over_real_ratio']['median']:.2f}×)")
    ax1.step(r_rc, exc, where="post", color=AMBER, lw=1.9, ls="-.", zorder=5,
             label=rf"8-Story RC Wall ($\zeta{{=}}5\%$): $\mathbf{{89.9\%}}$ UNSAFE (med {s4['rc_wall_jac_el_over_real_ratio']['median']:.2f}×)")
    ax1.step(r_pt0, exc, where="post", color=TEAL, lw=2.1, zorder=6,
             label=rf"PT Self-Centering Wall ($\zeta{{=}}2\%$): $\mathbf{{79.9\%}}$ SAFE (med {s4['pt0_jac_el_over_real_ratio']['median']:.2f}×)")

    ax1.scatter([1.0, 1.0, 1.0],
                [s4["steel_mrf_jacobsen_el_unsafe_pct"], s4["rc_wall_jacobsen_el_unsafe_pct"], s4["pt0_jacobsen_el_unsafe_pct"]],
                s=36, color=[CRIMSON, AMBER, TEAL], edgecolor="#1a252f", lw=0.75, zorder=7)

    ax1.text(0.42, 13.5, "SAFE\n(Jacobsen\nconservative)", fontsize=6.4, fontweight="bold",
             color=TEAL, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=TEAL, alpha=0.92, lw=0.6))
    ax1.text(5.4, 65.0, "UNSAFE\n(Jacobsen overestimates\nreal capacity up to 12×)", fontsize=5.9, fontweight="bold",
             color="#922B21", ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=CRIMSON, alpha=0.92, lw=0.6))

    ax1.annotate("", xy=(1.06, 20.1), xytext=(1.06, 92.0),
                 arrowprops=dict(arrowstyle="<->", color=NAVY, lw=1.25), zorder=6)
    ax1.text(1.14, 37.5, "Paper IV\nSign\nReversal", fontsize=5.9, fontweight="bold", color=NAVY, ha="left", va="center")

    ax1.set_xscale("log")
    ax1.set_xlim(0.22, 16.0)
    ax1.set_ylim(-2.0, 105.0)
    ax1.set_xlabel(r"Record-by-Record Jacobsen EL Ratio $I_{A,\mathrm{Jac\text{-}EL}}(a_g) / I_{A,\mathrm{true}}(a_g)$")
    ax1.set_ylabel(r"Exceedance Probability across 149 Real EQs [%]")
    ax1.set_title(r"(a) Jacobsen (1930) Empirical Sign-Reversal Failure", pad=6)
    ax1.grid(True, which="major")
    ax1.grid(True, which="minor", alpha=0.18, lw=0.3)
    ax1.legend(loc="upper center", bbox_to_anchor=(0.5, -0.175), ncol=1,
               fontsize=6.0, frameon=True, framealpha=0.96, edgecolor="#cbd5e1")

    # ===== PANEL (b): PT Self-Centering (2%) vs. 5%-Damped RC Wall Scatter + Residual Drift Inset =====
    lo_v, hi_v = 0.08, 120.0
    diag = np.geomspace(lo_v, hi_v, 100)
    ax2.fill_between(diag, diag, hi_v, color="#D1F2EB", alpha=0.32, zorder=0)
    ax2.plot(diag, diag, color="#1a252f", lw=1.2, ls="--", zorder=3)

    ax2.axvline(floors["rc_wall"]["IA_lean4_mps"], color=AMBER, lw=1.15, ls=":", zorder=2)
    ax2.axhline(floors["pt0_wall"]["IA_lean4_mps"], color=TEAL, lw=1.15, ls=":", zorder=2)

    reg_style = [
        ("near_fault_pulse",         CRIMSON, "o", "Near-fault pulse (65.9% PT wins)"),
        ("subduction_long_duration", ROYAL,   "s", "Subduction long-dur. (74.1% PT wins)"),
        ("crustal_strong",           AMBER,   "^", "Crustal strong (75.0% PT wins)"),
        ("moderate_regional",        GREEN,   "D", "Moderate regional (66.7% PT wins)"),
    ]
    for rname, col, mk, lbl in reg_style:
        sub = [r for r in recs if r["regime"] == rname]
        ax2.scatter([r["ida_IA_fail_mps"]["rc_wall"] for r in sub],
                    [r["ida_IA_fail_mps"]["pt0_wall"] for r in sub],
                    s=21, marker=mk, facecolor=col, edgecolor="#1a252f", lw=0.42, alpha=0.84, zorder=5, label=lbl)

    ax2.text(
        0.13, 55.0,
        r"$\mathbf{PT\;(2\%\;damp)\;BEATS\;RC\;(5\%\;damp)}$" + "\n"
        + rf"$102/149\;(\mathbf{{68.5\%}})$ overall · $\mathbf{{74.1\%}}$ subduction" + "\n"
        + rf"Median capacity ratio: $\mathbf{{{s4['pt0_over_rc_IA_ratio']['median']:.2f}\times}}$",
        fontsize=6.0, color="#0E6251", ha="left", va="top",
        bbox=dict(boxstyle="round,pad=0.25", facecolor="white", edgecolor=TEAL, alpha=0.95, lw=0.65),
        zorder=8,
    )

    # Floating inset cleanly raised ABOVE the bottom x-axis spine (ZERO tick collision!)
    ax_in = ax2.inset_axes([0.555, 0.145, 0.415, 0.34], zorder=12)
    res_rc_med = s4["rc_residual_drift_at_fail"]["median"]
    res_rc_p90 = s4["rc_residual_drift_at_fail"]["p90"]
    res_ptf_med = s4["ptf_residual_drift_at_fail"]["median"]
    res_pt0_med = s4["pt0_residual_drift_at_fail"]["median"]

    ax_in.bar([0, 1, 2], [res_rc_med, res_ptf_med, max(res_pt0_med, 0.005)],
              color=[CRIMSON, AMBER, TEAL], edgecolor="#1a252f", lw=0.6, width=0.60, zorder=4)
    ax_in.plot([0, 0], [res_rc_med, res_rc_p90], color="#1a252f", lw=1.0, zorder=5)
    ax_in.plot([-0.12, 0.12], [res_rc_p90, res_rc_p90], color="#1a252f", lw=0.9, zorder=5)
    ax_in.text(0, res_rc_p90 + 0.10, f"{res_rc_med:.2f}", fontsize=5.3, fontweight="bold", color=CRIMSON, ha="center", va="bottom")
    ax_in.text(1, res_ptf_med + 0.12, f"{res_ptf_med:.2f}", fontsize=5.3, fontweight="bold", color="#9A7D0A", ha="center", va="bottom")
    ax_in.text(2, 0.12, "0.000", fontsize=5.3, fontweight="bold", color=TEAL, ha="center", va="bottom")
    ax_in.set_xticks([0, 1, 2])
    ax_in.set_xticklabels(["RC\n(5%)", "PT-f\n(2%)", "PT-0\n(2%)"], fontsize=5.3)
    ax_in.set_ylim(0, res_rc_p90 + 0.65)
    ax_in.set_ylabel(r"Res. $|\delta|/u_y$", fontsize=5.4, labelpad=1.5)
    ax_in.set_title(r"Residual Drift @ $\Delta{=}4$", fontsize=5.7, pad=2.5)
    ax_in.tick_params(axis="y", labelsize=5.1, pad=1)
    ax_in.tick_params(axis="x", pad=1.5)
    ax_in.grid(True, axis="y", alpha=0.35)
    ax_in.set_facecolor("white")
    ax_in.patch.set_alpha(0.98)

    ax2.set_xscale("log")
    ax2.set_yscale("log")
    ax2.set_xlim(lo_v, hi_v)
    ax2.set_ylim(lo_v, hi_v)
    ax2.set_xlabel(r"8-Story RC Shear Wall ($\zeta{=}5\%$) Failure $I_A$ [m/s]")
    ax2.set_ylabel(r"PT Self-Centering Wall ($\zeta{=}2\%$) Failure $I_A$ [m/s]")
    ax2.set_title(r"(b) Empirical Rank-Order Inversion & Zero Residual Drift", pad=6)
    ax2.grid(True, which="major")
    ax2.grid(True, which="minor", alpha=0.18, lw=0.3)
    ax2.legend(loc="upper center", bbox_to_anchor=(0.5, -0.175), ncol=2,
               fontsize=5.7, frameon=True, framealpha=0.96, edgecolor="#cbd5e1", columnspacing=0.8)

    save_svg(fig, "fig2_empirical_jacobsen_and_rank_inversion.svg")


# ---------------------------------------------------------------------------
# FIGURE 3: Paper V MDOF Soft-Story vs. Rocking Spine (a) & Paper VI Fatigue (b)
# ---------------------------------------------------------------------------

def build_fig3(data: dict) -> None:
    recs = data["per_record"]
    s5 = data["summary"]["paper5_mdof_and_rocking_spine"]
    s6 = data["summary"]["paper6_cyclic_degradation"]
    floors = data["floors_and_baselines"]
    rng = np.random.default_rng(77)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(9.5, 4.20), gridspec_kw={"width_ratios": [1.18, 1.0]})
    fig.subplots_adjust(wspace=0.27)

    # ===== PANEL (a): Paper V — 4-Story & 8-Story Soft-Story vs. FEMA 440 vs. Rocking Spine =====
    groups = [
        (0.0, [r["ida_IA_fail_mps"]["mdof4_unbraced"] for r in recs],       CRIMSON, "Unbraced\nSoft-St.",  floors["mdof4"]["IA_mdof_lb_mps"]),
        (1.0, [r["equiv_linear_IA_mps"]["mdof4_fema440_el"] for r in recs], SLATE,   "FEMA 440\n(EL Pred.)", None),
        (2.0, [r["ida_IA_fail_mps"]["mdof4_spine"] for r in recs],          ROYAL,   "Elastic\nSpine",      floors["mdof4"]["IA_spine_lb_mps"]),
        (3.0, [r["ida_IA_fail_mps"]["mdof4_pt_spine"] for r in recs],       TEAL,    "PT Self-\nCent. Spine", None),
        (4.5, [r["ida_IA_fail_mps"]["mdof8_unbraced"] for r in recs],       CRIMSON, "Unbraced\nSoft-St.",  floors["mdof8"]["IA_mdof_lb_mps"]),
        (5.5, [r["equiv_linear_IA_mps"]["mdof8_fema440_el"] for r in recs], SLATE,   "FEMA 440\n(EL Pred.)", None),
        (6.5, [r["ida_IA_fail_mps"]["mdof8_spine"] for r in recs],          ROYAL,   "Elastic\nSpine",      floors["mdof8"]["IA_spine_lb_mps"]),
        (7.5, [r["ida_IA_fail_mps"]["mdof8_pt_spine"] for r in recs],       TEAL,    "PT Self-\nCent. Spine", None),
    ]

    ax1.axvline(3.75, color="#95a5a6", lw=0.95, ls="--", zorder=2)

    for xpos, vals, col, lbl, flr in groups:
        arr = np.asarray(vals, dtype=float)
        ys_clip = np.clip(arr, 1e-4, 380.0)
        xs = xpos + rng.uniform(-0.22, 0.22, size=len(arr))
        ax1.scatter(xs, ys_clip, s=9.5, color=col, alpha=0.33, edgecolors="none", zorder=2)

        p10, p25, med, p75, p90 = np.percentile(arr, [10, 25, 50, 75, 90])
        ax1.add_patch(plt.Rectangle((xpos - 0.24, p25), 0.48, p75 - p25, facecolor=col, alpha=0.30, edgecolor=col, lw=1.1, zorder=4))
        ax1.plot([xpos, xpos], [p10, p25], color=col, lw=1.25, zorder=4)
        ax1.plot([xpos, xpos], [p75, min(p90, 380.0)], color=col, lw=1.25, zorder=4)
        ax1.plot([xpos - 0.24, xpos + 0.24], [med, med], color="#1a252f", lw=2.0, zorder=6)

        if flr is not None:
            fcol = "#922B21" if col == CRIMSON else NAVY
            ax1.plot([xpos - 0.30, xpos + 0.30], [flr, flr], color=fcol, lw=1.9, ls="-", zorder=7)
            ax1.scatter([xpos], [flr], s=20, marker="^", color=fcol, zorder=7)

    ax1.text(1.5, 295.0, r"$\mathbf{4\text{-}Story\;Soft\text{-}First\text{-}Story\;RC}$", fontsize=7.1, color=NAVY, ha="center", va="top")
    ax1.text(6.0, 295.0, r"$\mathbf{8\text{-}Story\;Soft\text{-}First\text{-}Story\;Frame}$", fontsize=7.1, color=NAVY, ha="center", va="top")

    ax1.text(1.0, 0.025, f"FEMA 440:\n{s5['mdof4_fema440_el_unsafe_pct']:.0f}% UNSAFE", fontsize=5.6, fontweight="bold",
             color="#922B21", ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.55))
    ax1.text(2.0, 128.0, f"{s5['mdof4_spine_gain']['median']:.1f}×", fontsize=6.5, fontweight="bold",
             color=ROYAL, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor=ROYAL, lw=0.6))
    ax1.text(3.0, 128.0, f"{s5['mdof4_pt_spine_gain']['median']:.1f}×", fontsize=6.5, fontweight="bold",
             color=TEAL, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor=TEAL, lw=0.6))

    ax1.text(5.5, 0.0115, f"FEMA 440:\n{s5['mdof8_fema440_el_unsafe_pct']:.0f}% UNSAFE", fontsize=5.6, fontweight="bold",
             color="#922B21", ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.55))
    ax1.text(6.5, 128.0, f"{s5['mdof8_spine_gain']['median']:.1f}×", fontsize=6.5, fontweight="bold",
             color=ROYAL, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor=ROYAL, lw=0.6))
    ax1.text(7.5, 128.0, f"{s5['mdof8_pt_spine_gain']['median']:.1f}×", fontsize=6.5, fontweight="bold",
             color=TEAL, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor=TEAL, lw=0.6))

    ax1.set_yscale("log")
    ax1.set_xlim(-0.55, 8.05)
    ax1.set_ylim(0.0016, 420.0)
    ax1.set_xticks([g[0] for g in groups])
    ax1.set_xticklabels([g[3] for g in groups], fontsize=5.8, rotation=24, ha="right")
    ax1.set_ylabel(r"Collapse Arias Intensity $I_{A,\mathrm{fail}}$ [m/s] ($\mu = 4$)")
    ax1.set_title(r"(a) MDOF Soft-Story vs. FEMA 440 vs. Rocking Spine (Paper V)", pad=6)
    ax1.grid(True, axis="y", which="major")
    ax1.grid(True, axis="y", which="minor", alpha=0.18, lw=0.3)

    # Legend cleanly OUTSIDE below Panel (a) so Lean 4 floor markers are 100% unobstructed!
    leg_a = [
        Line2D([0], [0], marker="^", color="#922B21", lw=1.6, ms=4.6, label="Exact Lean 4 N-DOF / Spine floor (0 violations)"),
        Patch(facecolor=TEAL, edgecolor=TEAL, alpha=0.35, label="Rocking Spine improves 149/149 (100%) of real EQs"),
    ]
    ax1.legend(handles=leg_a, loc="upper center", bbox_to_anchor=(0.5, -0.21), ncol=1,
               fontsize=5.9, frameon=True, framealpha=0.96, edgecolor="#cbd5e1")

    # ===== PANEL (b): Paper VI — Park-Ang Fatigue-vs-Drift Transition Across Real Duration D_{5-95} =====
    durs = np.array([r["D5_95_s"] for r in recs])
    fshare = np.array([r["diagnostics"]["park_ang_brb_fatigue_share"] for r in recs])

    ax2.axhspan(0.50, 0.82, color="#F4ECF7", alpha=0.55, zorder=0)
    ax2.axhline(0.50, color=PURPLE, lw=1.45, ls="--", zorder=3)
    ax2.axvline(15.0, color="#95a5a6", lw=0.8, ls=":", zorder=2)
    ax2.axvline(30.0, color="#95a5a6", lw=0.8, ls=":", zorder=2)

    reg_style = [
        ("near_fault_pulse",         CRIMSON, "o", "Near-fault pulse (n=88)"),
        ("subduction_long_duration", ROYAL,   "s", "Subduction / long-dur. (n=27)"),
        ("crustal_strong",           AMBER,   "^", "Crustal strong (n=16)"),
        ("moderate_regional",        GREEN,   "D", "Moderate regional (n=18)"),
    ]
    for rname, col, mk, lbl in reg_style:
        sub = [r for r in recs if r["regime"] == rname]
        ax2.scatter([r["D5_95_s"] for r in sub], [r["diagnostics"]["park_ang_brb_fatigue_share"] for r in sub],
                    s=21, marker=mk, facecolor=col, edgecolor="#1a252f", lw=0.42, alpha=0.82, zorder=5, label=lbl)

    bins = np.geomspace(3.0, 105.0, 7)
    bx, by = [], []
    for i in range(len(bins) - 1):
        m = (durs >= bins[i]) & (durs < bins[i + 1])
        if np.sum(m) >= 4:
            bx.append(float(np.exp(np.mean(np.log(durs[m])))))
            by.append(float(np.median(fshare[m])))
    ax2.plot(bx, by, "-o", color=NAVY, lw=2.0, ms=4.8, markerfacecolor="white", markeredgewidth=1.4,
             zorder=7, label="Binned median trend")

    ax2.text(3.2, 0.775, r"$\mathbf{CYCLIC\text{-}FATIGUE\text{-}DOMINATED\;COLLAPSE}$ ($\beta E_h / \Delta_u > 0.50$)",
             fontsize=5.9, color=PURPLE, ha="left", va="top")
    ax2.text(108.0, 0.202, r"$\mathbf{DRIFT\text{-}DOMINATED}$ ($\max|x|/\Delta_u > 0.50$)",
             fontsize=5.9, color=SLATE, ha="right", va="bottom",
             bbox=dict(boxstyle="round,pad=0.14", facecolor="white", edgecolor="none", alpha=0.82))

    ax2.text(6.6, 0.680, f"Short pulses\n($D_{{5\\text{{–}}95}} \\leq 15\\,$s):\n{s6['park_ang_brb_fatigue_dominated_short_pct']:.1f}% fatigue",
             fontsize=5.8, fontweight="bold", color="#922B21", ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.20", facecolor="white", edgecolor=CRIMSON, alpha=0.93, lw=0.55), zorder=8)
    ax2.text(58.0, 0.345, f"Long subduction\n($D_{{5\\text{{–}}95}} \\geq 30\\,$s):\n{s6['park_ang_brb_fatigue_dominated_long_pct']:.1f}% fatigue!",
             fontsize=5.9, fontweight="bold", color=NAVY, ha="center", va="center",
             bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=ROYAL, alpha=0.94, lw=0.65), zorder=8)

    ax2.set_xscale("log")
    ax2.set_xlim(2.7, 118.0)
    ax2.set_ylim(0.18, 0.80)
    ax2.set_xlabel(r"Real Strong-Motion Duration $D_{5\text{--}95}$ [s]")
    ax2.set_ylabel(r"Park–Ang Fatigue Damage Share $\beta E_h / \Delta_u$ at $D{=}1$")
    ax2.set_title(r"(b) Long-Duration Subduction Fatigue Transition (Paper VI)", pad=6)
    ax2.grid(True, which="major")
    ax2.grid(True, which="minor", alpha=0.18, lw=0.3)
    ax2.legend(loc="upper center", bbox_to_anchor=(0.5, -0.21), ncol=2,
               fontsize=5.8, frameon=True, framealpha=0.96, edgecolor="#cbd5e1", columnspacing=0.9)

    save_svg(fig, "fig3_empirical_soft_story_vs_rocking_spine.svg")


def main() -> None:
    data = json.loads(DATA_PATH.read_text())
    build_fig1(data)
    build_fig2(data)
    build_fig3(data)
    print("Generated all 3 polished publication-grade Computer-Modern SVG figures.")


if __name__ == "__main__":
    main()
