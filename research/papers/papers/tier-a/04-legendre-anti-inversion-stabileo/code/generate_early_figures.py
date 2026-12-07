#!/usr/bin/env python3
"""
Flagship C (00e) Pure Read-and-Plot Early Overview Figure Generator (Page-2 Figure 1).

Reads ONLY the verified summary ledger (`flagship_c_summary.json`) plus the exact
closed-form Sturm-Liouville odd-Legendre polynomials (Section 2) to produce
`../figures/fig0_legendre_mechanism_and_headline.png` (+ vector PDF).
"""

import json
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

HERE = os.path.dirname(os.path.abspath(__file__))
FIG_DIR = os.path.abspath(os.path.join(HERE, "..", "figures"))
os.makedirs(FIG_DIR, exist_ok=True)
SUM_PATH = os.path.join(HERE, "flagship_c_summary.json")

PAL = {
    "baseline":      "#D55E00",
    "chao_goel_lee": "#CC79A7",
    "omega_iso":     "#009E73",
    "omega_upper":   "#0072B2",
    "amber":         "#E69F00",
    "dark":          "#1E293B",
    "gray":          "#64748B",
    "lgray":         "#CBD5E1",
}

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.2,
    "axes.titlesize": 10.2,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.2,
    "xtick.labelsize": 8.3,
    "ytick.labelsize": 8.3,
    "legend.fontsize": 7.6,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "grid.linestyle": "--",
    "savefig.dpi": 300,
})


def main():
    with open(SUM_PATH) as f:
        summ = json.load(f)
    ct = summ["core_table"]

    fig, axes = plt.subplots(1, 3, figsize=(15.0, 4.55), constrained_layout=True)

    # ------------------------------------------------------------------
    # Panel (a): Exact Odd-Legendre Shear Leverage Ratios vs Height z
    # ------------------------------------------------------------------
    ax = axes[0]
    z = np.linspace(0.0, 0.999, 500)
    # Exact normalized leverage |v_m(z)/v_1(z)| / |v_m(0)/v_1(0)|
    # Mode 1: 1, Mode 2: |1 - 5 z^2| -> 4 at z->1, Mode 3: |21 z^4 - 14 z^2 + 1| -> 8 at z->1
    lev1 = np.ones_like(z)
    lev2 = np.abs(1.0 - 5.0 * z**2)
    lev3 = np.abs(21.0 * z**4 - 14.0 * z**2 + 1.0)

    ax.axhspan(0.70, 1.00, color="#EFF6FF", alpha=0.80, zorder=0)
    ax.plot(lev1, z, color=PAL["gray"], lw=1.7, ls="--", label=r"Mode 1 ($P_1$): ref. $1\times$")
    ax.plot(lev2, z, color=PAL["omega_iso"], lw=2.3, label=r"Mode 2 ($P_3$, $\omega_2/\omega_1=\sqrt{6}$): $\to 4\times$")
    ax.plot(lev3, z, color=PAL["omega_upper"], lw=2.5, label=r"Mode 3 ($P_5$, $\omega_3/\omega_1=\sqrt{15}$): $\to 8\times$")

    # Mark exact roof limits (4x and 8x)
    ax.scatter([4.0, 8.0], [1.0, 1.0], color=[PAL["omega_iso"], PAL["omega_upper"]],
               s=55, edgecolor="white", lw=0.9, zorder=6)
    ax.annotate("Exact $4\\times$\n($z\\to 1^-$)", xy=(4.0, 0.995), xytext=(4.35, 0.80),
                fontsize=8.0, fontweight="bold", color=PAL["omega_iso"],
                arrowprops=dict(arrowstyle="->", color=PAL["omega_iso"], lw=1.1))
    ax.annotate("Exact $8\\times$\n($z\\to 1^-$)", xy=(8.0, 0.995), xytext=(6.05, 0.77),
                fontsize=8.0, fontweight="bold", color=PAL["omega_upper"],
                arrowprops=dict(arrowstyle="->", color=PAL["omega_upper"], lw=1.1))
    ax.text(0.22, 0.96, "Upper-story\namplification zone", fontsize=7.4,
            color=PAL["omega_upper"], fontweight="bold", va="top",
            bbox=dict(boxstyle="round,pad=0.22", fc="white", ec=PAL["lgray"], alpha=0.92))

    # Small inset showing signed modal shear polynomials v_1, v_2, v_3
    ax_in = ax.inset_axes([0.50, 0.08, 0.46, 0.42])
    v1 = 1.0 - z**2
    v2 = (7.0 / 48.0) * (1.0 - z**2) * (1.0 - 5.0 * z**2)
    v3 = (11.0 / 192.0) * (1.0 - z**2) * (21.0 * z**4 - 14.0 * z**2 + 1.0)
    ax_in.axvline(0.0, color=PAL["dark"], lw=0.7)
    ax_in.plot(v1, z, color=PAL["gray"], lw=1.3, ls="--", label="$v_1$")
    ax_in.plot(v2, z, color=PAL["omega_iso"], lw=1.6, label="$v_2$")
    ax_in.plot(v3, z, color=PAL["omega_upper"], lw=1.6, label="$v_3$")
    ax_in.set_xlim(-0.30, 1.06)
    ax_in.set_ylim(0.0, 1.02)
    ax_in.set_xlabel(r"$v_n(z)$", fontsize=6.6, labelpad=1)
    ax_in.set_ylabel(r"$z$", fontsize=6.6, labelpad=1)
    ax_in.set_title("Signed Shears $v_n(z)$", fontsize=6.8, pad=2)
    ax_in.tick_params(labelsize=6.0)
    ax_in.legend(loc="upper right", frameon=False, fontsize=5.8, handlelength=1.2)

    ax.set_xlim(0.0, 8.65)
    ax.set_ylim(0.0, 1.04)
    ax.set_xlabel(r"Roof-Relative Shear Leverage $|v_n(z)/v_1(z)| / v_n(0)$")
    ax.set_ylabel(r"Normalized Elevation $z = y/H$")
    ax.set_title("(a) Odd-Legendre Roof Leverage (Thm. 2.1)")
    ax.legend(loc="center right", bbox_to_anchor=(0.99, 0.62), frameon=True, framealpha=0.95, fontsize=7.0)

    # ------------------------------------------------------------------
    # Panel (b): 8-Story Collapse-Mode Anti-Inversion Anatomy (149 EQs)
    # ------------------------------------------------------------------
    ax = axes[1]
    stories = np.arange(1, 9)
    h_base = ct["8st_baseline_modal"]["story_hist"]
    h_iso  = ct["8st_omega_iso_modal"]["story_hist"]
    h_up   = ct["8st_omega_upper_modal"]["story_hist"]

    bh = 0.27
    ax.axhspan(4.5, 8.6, color="#FEF2F2", alpha=0.72, zorder=0)
    ax.axhline(4.5, color=PAL["dark"], lw=1.0, ls="--", zorder=2)
    ax.barh(stories + bh, h_base, height=bh, color=PAL["baseline"], edgecolor="white", lw=0.4,
            label=r"ASCE 7-22 ELF (73.2% upper, 108 St. 8)")
    ax.barh(stories,      h_iso,  height=bh, color=PAL["omega_iso"], edgecolor="white", lw=0.4,
            label=r"Legendre $\Omega_{\mathrm{iso}}$ ($-1.3\%$ steel, 0 St. 8)")
    ax.barh(stories - bh, h_up,   height=bh, color=PAL["omega_upper"], edgecolor="white", lw=0.4,
            label=r"Legendre $\Omega_{\mathrm{upper}}$ ($+4.8\%$ steel, 0 St. 8)")

    # Direct callouts for headline numbers
    ax.text(h_base[7] + 2.5, 8 + bh, f"{h_base[7]}/149", va="center", ha="left",
            fontsize=8.0, fontweight="bold", color=PAL["baseline"])
    ax.text(h_iso[0] + 2.5,  1.0,    f"{h_iso[0]}", va="center", ha="left",
            fontsize=7.8, fontweight="bold", color=PAL["omega_iso"])
    ax.text(h_up[0] + 2.5,   1 - bh, f"{h_up[0]}", va="center", ha="left",
            fontsize=7.8, fontweight="bold", color=PAL["omega_upper"])
    ax.text(90.0, 6.2, "ELF roof collapse:\n108/149 at Story 8\n$\\to$ 0/149 under $\\Omega$",
            fontsize=7.8, fontweight="bold", color=PAL["baseline"], ha="center", va="center",
            bbox=dict(boxstyle="round,pad=0.30", fc="white", ec=PAL["baseline"], alpha=0.94))

    ax.set_yticks(stories)
    ax.set_yticklabels([f"Story {s}" for s in stories])
    ax.set_xlim(0, 165)
    ax.set_ylim(0.4, 8.6)
    ax.set_xlabel("Governing Collapse Count (149 Records, 21 EQs, Modal 5%)")
    ax.set_title("(b) 8-Story Collapse-Mode Anti-Inversion")
    ax.legend(loc="center right", bbox_to_anchor=(0.99, 0.42), frameon=True, framealpha=0.95, fontsize=6.9)

    # ------------------------------------------------------------------
    # Panel (c): Cross-Height Fixed-Period Gains (4-20 Stories, Modal)
    # ------------------------------------------------------------------
    ax = axes[2]
    heights = [4, 8, 12, 20]
    x = np.arange(len(heights))
    w = 0.26
    series = [
        ("chao_goel_lee", r"Chao, Goel & Lee (2007)", -w),
        ("omega_iso",     r"Legendre $\Omega_{\mathrm{iso}}$ (shear-sum norm.)", 0.0),
        ("omega_upper",   "Legendre $\\Omega_{\\mathrm{upper}}$ (+1.8\u20134.8% steel)", +w),
    ]
    for var, lbl, off in series:
        pts, lo_e, hi_e, tops = [], [], [], []
        for N in heights:
            r = ct[f"{N}st_{var}_modal"]
            pt = r["d_Sa_GM_fixed_pct"]
            ci = r["d_Sa_GM_fixed_paired_ci95"]
            pts.append(pt)
            lo_e.append(pt - ci[0])
            hi_e.append(ci[1] - pt)
            tops.append(r["story_hist"][-1])
        ax.bar(x + off, pts, width=w, yerr=[lo_e, hi_e], capsize=2.4,
               color=PAL[var], edgecolor="white", lw=0.4,
               error_kw=dict(ecolor=PAL["dark"], lw=0.85), label=lbl)
        if var == "omega_upper":
            for i, (pt, he, tp) in enumerate(zip(pts, hi_e, tops)):
                badge = f"+{pt:.1f}%\n(0 top)" if tp == 0 else f"+{pt:.1f}%"
                ax.text(x[i] + off, pt + he + 1.5, badge, ha="center", va="bottom",
                        fontsize=7.7, fontweight="bold", color=PAL["omega_upper"])

    ax.axhline(0.0, color=PAL["dark"], lw=0.85)
    ax.set_xticks(x)
    ax.set_xticklabels([f"{N}-Story" for N in heights])
    ax.set_ylim(-6.0, 84.0)
    ax.set_ylabel(r"Paired Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_title("(c) Cross-Height Capacity Gains (Modal 5%, 95% CIs)")
    ax.legend(loc="upper right", frameon=True, framealpha=0.95, fontsize=6.9)

    png = os.path.join(FIG_DIR, "fig0_legendre_mechanism_and_headline.png")
    pdf = os.path.join(FIG_DIR, "fig0_legendre_mechanism_and_headline.pdf")
    fig.savefig(png, dpi=300, bbox_inches="tight")
    fig.savefig(pdf, bbox_inches="tight")
    plt.close(fig)
    print(f"Saved {png}")


if __name__ == "__main__":
    main()
