#!/usr/bin/env python3
"""
Generate Page-2 Overview Figure (Figure 1) for 05-universal-seismic-energy.
Strictly read-and-plot from code/master_verified_data_v3.json + exact closed-form laws.
"""

import json
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

CODE_DIR = os.path.dirname(os.path.abspath(__file__))
FIG_DIR = os.path.join(os.path.dirname(CODE_DIR), "figures")
os.makedirs(FIG_DIR, exist_ok=True)

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 8.6,
    "axes.titlesize": 9.4,
    "axes.titleweight": "bold",
    "axes.labelsize": 8.6,
    "xtick.labelsize": 8.0,
    "ytick.labelsize": 8.0,
    "legend.fontsize": 7.2,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": True,
    "grid.alpha": 0.24,
    "grid.linestyle": "--",
})

BLUE = "#1d4ed8"
TEAL = "#0f766e"
RED = "#b91c1c"
AMBER = "#b45309"
DARK = "#1f2937"
GRAY = "#64748b"


def main():
    with open(os.path.join(CODE_DIR, "master_verified_data_v3.json")) as f:
        d = json.load(f)

    pl = d["powerlaw_opt"]
    rock = d["nonlinear_rocking"]
    bilin = d["theorem6_bilinear_candidates_replayed"]
    fvb = d["real_eq_flag_vs_bilinear_v2"]

    fig, axes = plt.subplots(1, 3, figsize=(13.0, 3.85), gridspec_kw={"wspace": 0.28})

    # ------------------------------------------------------------------
    # Panel (a): Universal Breakdown Law kappa(alpha) = 2/(alpha + 1)
    # ------------------------------------------------------------------
    ax = axes[0]
    a_g = np.linspace(0.0, 3.0, 300)
    kap = 2.0 / (a_g + 1.0)
    ax.fill_between(a_g, kap, 1.0, where=(a_g <= 1.0), color=BLUE, alpha=0.12)
    ax.fill_between(a_g, kap, 1.0, where=(a_g >= 1.0), color=RED, alpha=0.14)
    ax.plot(a_g, kap, color=DARK, lw=2.1, label=r"Cor. 2a: $\kappa(\alpha)=\frac{2}{\alpha+1}$")
    ax.axhline(1.0, color=GRAY, ls="--", lw=1.2, label=r"Linear benchmark ($\alpha=1$)")

    pts = [r for r in pl if r["c"] in [0.05, 0.10]]
    ax.scatter([r["alpha"] for r in pts], [r["ratio_opt_EL"] for r in pts],
               c=AMBER, edgecolor=DARK, s=42, zorder=5, label=r"Branch / Adjoint ref. ($c\leq 0.10$)")
    ax.scatter([1.0], [1.0], c=DARK, s=46, zorder=6)

    ax.annotate("Conservative\n(Coulomb: 2.00×)", xy=(0.05, 1.95), xytext=(0.42, 1.88),
                fontsize=7.3, fontweight="bold", color=BLUE,
                arrowprops=dict(arrowstyle="->", color=BLUE, lw=0.85))
    ax.annotate("Unconservative\n(Drag: 0.67×)", xy=(2.0, 2.0/3.0), xytext=(1.55, 1.24),
                fontsize=7.3, fontweight="bold", color=RED,
                arrowprops=dict(arrowstyle="->", color=RED, lw=0.85))

    ax.set_xlim(-0.08, 3.08)
    ax.set_ylim(0.32, 2.24)
    ax.set_xlabel(r"Damping Exponent $\alpha$ ($F_d = c|\dot x|^\alpha\operatorname{sgn}\dot x$)")
    ax.set_ylabel(r"Reference / Harmonic Comparator $\mathcal{E}_{\mathrm{ref}}/\mathcal{E}_{\mathrm{EL}}$")
    ax.set_title(r"(a) Power-Law Breakdown (Cor. 2a)")
    ax.legend(loc="lower left", framealpha=0.95)

    # ------------------------------------------------------------------
    # Panel (b): Finite-Angle Rocking H vs H+V Monotonicity Reversal
    # ------------------------------------------------------------------
    ax = axes[1]
    al = [r["alpha"] for r in rock]
    ch = [r["C_lim_H"] for r in rock]
    c9 = [r["C_lim_hv94"] for r in rock]
    c1 = [r["C_lim_hv1"] for r in rock]

    ax.plot(al, ch, color=DARK, marker="o", ms=4.3, lw=2.0, label=r"Horizontal only $C_{\lim}^H(\alpha)$ ($\uparrow$)")
    ax.plot(al, c9, color=BLUE, ls="-.", marker="^", ms=4.2, lw=1.6, label=r"Coupled H+V ($w_v = 9/4$)")
    ax.plot(al, c1, color=RED, marker="s", ms=4.2, lw=2.0, label=r"Equal H+V ($w_v = 1$, $\downarrow$)")
    ax.axhline(5.5030226, color=GRAY, ls=":", lw=1.1)

    ax.annotate("", xy=(0.98, c1[-1] + 0.15), xytext=(0.98, ch[-1] - 0.15),
                arrowprops=dict(arrowstyle="<->", color=RED, lw=1.3))
    ax.text(0.92, 8.65, "\u221264.6%\nat $\\alpha=1$", ha="right", va="center",
            fontsize=7.6, fontweight="bold", color=RED,
            bbox=dict(boxstyle="round,pad=0.22", fc="#fef2f2", ec=RED, lw=0.7))

    ax.set_xlim(0.0, 1.06)
    ax.set_ylim(3.2, 14.0)
    ax.set_xlabel(r"Rocking Block Slenderness $\alpha$ (rad)")
    ax.set_ylabel(r"Weak-Loss Constant $C_{\lim}(\alpha; w_v)$")
    ax.set_title("(b) Rocking Monotonicity Reversal (Cor. 2b)")
    ax.legend(loc="upper left", framealpha=0.95)

    # ------------------------------------------------------------------
    # Panel (c): Bilinear Ratcheting & 149-EQ Self-Centering Inversion
    # ------------------------------------------------------------------
    ax = axes[2]
    mrf_r = bilin[0]["ratio_cand_over_Jac"]
    rc_r = bilin[1]["ratio_cand_over_Jac"]
    jac_flag = fvb["exact_jacobsen_ratio_beta095"]
    med_flag = fvb["median_pairwise_ratio"]
    min_flag = fvb["min_ratio_flag_over_bilin"]

    labels = [
        "Steel MRF\n(Cand/Jac)",
        "RC Wall\n(Cand/Jac)",
        "Flag/Bilin\nJacobsen",
        "Flag/Bilin\n149 Med.",
        "Flag/Bilin\n149 Min.",
    ]
    vals = [mrf_r, rc_r, jac_flag, med_flag, min_flag]
    cols = [RED, "#dc2626", GRAY, BLUE, TEAL]
    xp = np.array([0.0, 0.98, 2.28, 3.26, 4.24])
    bars = ax.bar(xp, vals, width=0.64, color=cols, edgecolor=DARK, lw=0.65, alpha=0.90)
    ax.axhline(1.0, color=DARK, ls="--", lw=1.2)
    ax.axvline(1.63, color=GRAY, ls=":", lw=1.15)

    for i, (b, v) in enumerate(zip(bars, vals)):
        cx = b.get_x() + b.get_width() / 2
        if i == 3:
            ax.text(cx, v - 0.05, f"{v:.3f}×\n(med.)",
                    ha="center", va="top", fontsize=6.1, fontweight="bold", color="white")
        elif i == 4:
            ax.text(cx, v + 0.028, f"{v:.3f}×\n(+{(v-1)*100:.1f}%)",
                    ha="center", va="bottom", fontsize=6.9, fontweight="bold", color=TEAL)
        else:
            ax.text(cx, v + 0.028, f"{v:.3f}×",
                    ha="center", va="bottom", fontsize=6.9, fontweight="bold", color=DARK)

    ax.text(0.49, 1.25, "Ratcheting:\n99% one-sided", ha="center", va="center",
            fontsize=6.9, fontweight="bold", color=RED,
            bbox=dict(boxstyle="round,pad=0.22", fc="#fef2f2", ec=RED, lw=0.65))
    ax.text(3.26, 1.35, "Matched SDOF (149 rec.)", ha="center", va="center",
            fontsize=6.8, color=DARK)

    ax.set_xticks(xp)
    ax.set_xticklabels(labels, fontsize=6.7)
    ax.set_xlim(-0.55, 4.82)
    ax.set_ylim(0.0, 1.46)
    ax.set_ylabel("Energy Ratio (Cand/Jac | Flag/Bilin)")
    ax.set_title("(c) Ratcheting Cand. & Flag SDOF (Rem. 4, §8.3)")

    png = os.path.join(FIG_DIR, "fig0_universal_energy_overview.png")
    pdf = os.path.join(FIG_DIR, "fig0_universal_energy_overview.pdf")
    fig.savefig(png, dpi=300, bbox_inches="tight")
    fig.savefig(pdf, bbox_inches="tight")
    plt.close(fig)
    print(f"Saved {png}")


if __name__ == "__main__":
    main()
