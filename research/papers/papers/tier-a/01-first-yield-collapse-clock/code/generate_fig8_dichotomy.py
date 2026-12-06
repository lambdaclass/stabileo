#!/usr/bin/env python3
"""Generate publication-grade Fig. 8 for Paper 01 (JMPS):
Kinetic Rank-One Coupled Two-Story Dual-Frame Collapse-Exponent Dichotomy (Theorem 7)
and Phase-Space Cooperative Wedge Geometry.

Reads verified dataset `code/dual_frame_dichotomy_data.json` and outputs vector PDFs to:
  - figures/fig8_dual_frame_dichotomy.pdf
  - jmps/figures/fig8_dual_frame_dichotomy.pdf
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import numpy as np

CODE_DIR = Path(__file__).resolve().parent
PAPER_DIR = CODE_DIR.parent
DATA_PATH = CODE_DIR / "dual_frame_dichotomy_data.json"

NAVY = "#1B3B6F"
CRIMSON = "#B83227"
TEAL = "#0F766E"
AMBER = "#D97706"
PURPLE = "#6D28D9"
SLATE = "#475569"
SOFT_NAVY = "#DCE7F5"
SOFT_RED = "#FCE8E6"
SOFT_GREEN = "#E0F2EE"


def configure_style() -> None:
    plt.rcParams.update({
        "font.family": "STIXGeneral",
        "mathtext.fontset": "stix",
        "font.size": 9.8,
        "axes.titlesize": 10.6,
        "axes.titleweight": "bold",
        "axes.labelsize": 10.2,
        "xtick.labelsize": 9.0,
        "ytick.labelsize": 9.0,
        "legend.fontsize": 7.8,
        "legend.frameon": True,
        "legend.facecolor": "white",
        "legend.edgecolor": "#CBD5E1",
        "legend.framealpha": 0.96,
        "axes.spines.top": False,
        "axes.spines.right": False,
        "axes.linewidth": 0.85,
    })


def main() -> None:
    configure_style()
    data = json.loads(DATA_PATH.read_text())

    fig, axes = plt.subplots(1, 3, figsize=(13.2, 4.15), constrained_layout=True)

    # -------------------------------------------------------------------------
    # Panel (a): Kinetic Rank-One Arrhenius Verification (Regime I vs II-B)
    # -------------------------------------------------------------------------
    ax = axes[0]
    for key, label, col, mk in [
        ("W_I", r"Regime I ($W_{\mathrm{I}}$, $\mathcal{R}_1=0.48$)", NAVY, "o"),
        ("W_IIB_highxi", r"Regime II-B ($W_{\mathrm{II\text{-}B}}^{\mathrm{hi}}$, $\mathcal{R}_1=2.23$)", CRIMSON, "s"),
        ("W_IIB_underdamped", r"Regime II-B ($c=1$, $\mathcal{R}_1=1.88$)", TEAL, "^"),
    ]:
        rows = data["block2_dual_mc"][key]["rows"]
        x = np.array([1.0 / r["eps"] for r in rows])
        y_fy1 = np.array([math.log(r["E_fy1"]) for r in rows])
        y_col = np.array([math.log(r["E_coll"]) for r in rows])
        ax.plot(x, y_col, color=col, marker=mk, ms=5.0, lw=1.7, label=label + r" ($\overline{\tau}_{\mathrm{coll}}$)")
        ax.plot(x, y_fy1, color=col, marker=mk, ms=3.8, lw=1.1, ls="--", alpha=0.65)

    # Reference slope lines anchored at rightmost point of W_I and W_IIB_underdamped
    rows_I = data["block2_dual_mc"]["W_I"]["rows"]
    inv_I = data["block1_certificates"]["W_I"]["invariants"]
    xI = np.array([1.0 / rows_I[0]["eps"], 1.0 / rows_I[-1]["eps"]])
    yI_ref = math.log(rows_I[-1]["E_coll"]) + inv_I["Sy1"] * (xI - xI[-1])
    ax.plot(xI, yI_ref, color=SLATE, ls=":", lw=1.3, label=r"Exact $S_{y,1}=0.838$ slope ($W_{\mathrm{I}}$)")

    ax.set_xlabel(r"Inverse noise intensity $1/\varepsilon$")
    ax.set_ylabel(r"$\log\,\overline{\tau}$ (solid: collapse; dashed: Story-1 yield)")
    ax.set_title(r"(a) Kinetic Rank-One Collapse Clocks")
    ax.grid(True, alpha=0.25, lw=0.6)
    ax.legend(loc="upper left", fontsize=7.3)

    # -------------------------------------------------------------------------
    # Panel (b): Redistribution Phase Transition across R1 = 1
    # -------------------------------------------------------------------------
    ax = axes[1]
    sweep = data["block3_r1_sweep"]
    r1_vals = np.array([r["R1"] for r in sweep])
    sy1_val = sweep[0]["Sy1"]
    sy3_val = sweep[0]["Sy3"]

    # Analytical exponent curves across R1
    r1_left = np.linspace(0.45, 0.999, 80)
    ax.plot(r1_left, np.full_like(r1_left, sy1_val), color=NAVY, lw=2.3, label=r"Exact Regime I clock $S_{y,1}$")

    # Regime II proved lower bound curve from analytical formula
    kred_sw = 10.0 * 1.4 / 11.4
    r1_right = np.linspace(1.03, 1.65, 100)
    low_curve = []
    bot3_curve = []
    a1, a2, a3, y1, y3, c = 1.0, 10.0, 1.4, 0.14, 0.38, 7.0
    aeff1 = a1 + kred_sw
    S_CS_y1 = c * 0.5 * aeff1 * y1 ** 2
    for rv in r1_right:
        b1v = kred_sw / rv
        kbar1 = a1 + b1v
        betah = kred_sw - b1v
        u1s = (a2 * y3 - kbar1 * y1) / (a2 - b1v)
        p1s = u1s - y1
        Vbot = 0.5 * aeff1 * y1 ** 2 + aeff1 * y1 * p1s + 0.5 * betah * p1s ** 2 + 0.5 * (a2 + a3) * (y3 - (a2 / (a2 + a3)) * u1s) ** 2
        Sbot = c * Vbot
        q = math.sqrt(sy1_val / S_CS_y1)
        pc = y1 * (q - 1.0) / ((betah / aeff1) * (q + 1.0))
        Eeq_c = c * (0.5 * kbar1 * (1.0 - kbar1 / aeff1) * pc ** 2 + kbar1 * y1 * pc)
        low_curve.append(Sbot - Eeq_c)
        bot3_curve.append(Sbot)
    low_curve = np.array(low_curve)
    bot3_curve = np.array(bot3_curve)

    ax.plot(r1_right, low_curve, color=CRIMSON, lw=2.2, label=r"Proved lower bound $\Lambda_{\mathrm{II}}^{\mathrm{low}}$")
    ax.axhline(sy3_val, color=SLATE, ls="--", lw=1.2, label=r"Virgin Spine-3 cost $S_{y,3}^{\mathrm{virg}}$")
    ax.axvline(1.0, color="black", ls=":", lw=1.1)

    # Mark certified Kamke enclosures for W_IIA and W_IIB at R1 = 1.293
    cert_B = data["block1_certificates"]["W_IIB"]["kamke_certificate"]
    cert_A = data["block1_certificates"]["W_IIA"]["kamke_certificate"]
    inv_B = data["block1_certificates"]["W_IIB"]["invariants"]
    ax.plot([inv_B["R1"], inv_B["R1"]], [inv_B["Lambda_II_low"], cert_B["I_coop_certified_upper"]],
            color=PURPLE, lw=4.0, alpha=0.8, label=r"Numerical $W_{\mathrm{II\text{-}B}}$ band $[\Lambda_{\mathrm{II}}^{\mathrm{low}}, \bar{I}_{\mathrm{coop}}]$")
    ax.scatter([inv_B["R1"]], [cert_A["I_coop_certified_upper"]], color=AMBER, marker="D", s=32, zorder=5,
               label=r"Numerical $\bar{I}_{\mathrm{coop}}$ ($W_{\mathrm{II\text{-}A}}$)")

    ax2 = ax.twinx()
    ax2.spines["top"].set_visible(False)
    ratios = np.array([r["ratio_coll_fy1"] for r in sweep])
    ax2.plot(r1_vals, ratios, color=TEAL, marker="o", ms=4.2, lw=1.4, ls="-.", label=r"MC $\overline{\tau}_{\mathrm{coll}}/\overline{\tau}_{\mathrm{fy},1}$ ($\varepsilon=0.12$)")
    ax2.set_ylabel(r"Finite-noise ratio $\overline{\tau}_{\mathrm{coll}} / \overline{\tau}_{\mathrm{fy},1}$", color=TEAL)
    ax2.tick_params(axis="y", colors=TEAL)

    ax.set_xlabel(r"Redistribution stability number $\mathcal{R}_1 = k_{\mathrm{red}} / b_1$")
    ax.set_ylabel(r"Collapse exponent / bounds")
    ax.set_title(r"(b) Dichotomy Across $\mathcal{R}_1 = 1$")
    ax.set_ylim(0.0, 1.42)
    ax.grid(True, alpha=0.25, lw=0.6)
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, loc="upper left", fontsize=6.7)

    # -------------------------------------------------------------------------
    # Panel (c): (p1, p3) Phase-Space Geometry of W_{II-B} (Pure Coupled Collapse)
    # -------------------------------------------------------------------------
    ax = axes[2]
    p_B = data["block1_certificates"]["W_IIB"]["params"]
    a1, b1, a2, a3, b3 = p_B["a1"], p_B["b1"], p_B["a2"], p_B["a3"], p_B["b3"]
    y1, y3 = p_B["y1"], p_B["y3"]
    kbar1, kbar3 = a1 + b1, a3 + b3
    K0 = np.array([[a1 + a2, -a2], [-a2, a2 + a3]], dtype=float)
    M_eq = np.linalg.inv(K0) @ np.diag([kbar1, kbar3]) - np.eye(2)

    # Vertices of M_eq^safe parallelogram in order
    verts = np.array([
        np.linalg.solve(M_eq, np.array([+y1, +y3])),
        np.linalg.solve(M_eq, np.array([-y1, +y3])),
        np.linalg.solve(M_eq, np.array([-y1, -y3])),
        np.linalg.solve(M_eq, np.array([+y1, -y3])),
    ])
    poly = np.vstack([verts, verts[0]])
    ax.fill(poly[:, 0], poly[:, 1], color=SOFT_NAVY, alpha=0.55, edgecolor=NAVY, lw=1.3, label=r"Equilibrium manifold $\mathcal{M}_{\mathrm{eq}}^{\mathrm{safe}}$")

    # Story-1 balance line p3 = m_flip * p1
    m_flip = inv_B["m_flip"]
    psi = np.array(inv_B["perron_psi"])
    Phi_w = inv_B["Phi_w_85"]
    p1_line = np.linspace(-0.55, 0.65, 200)
    ax.plot(p1_line, m_flip * p1_line, color=AMBER, ls="--", lw=1.5, label=r"Story-1 balance $p_3 = m_{\mathrm{flip}} p_1$")

    # Perron cooperative collapse wedge R_coop^+ (shaded green)
    # Boundaries: p3 >= m_flip * p1, psi1*p1 + psi2*p3 >= Phi_w, p1 >= 0, p3 >= 0, inside plot box
    p1_g = np.linspace(0.0, 0.65, 300)
    p3_g = np.linspace(0.0, 0.35, 300)
    P1, P3 = np.meshgrid(p1_g, p3_g)
    kred3 = inv_B["kred3"]
    mask_coop = (
        (psi[0] * P1 + psi[1] * P3 >= Phi_w)
        & (P3 >= m_flip * P1)
        & (a2 * kbar1 * P1 >= (a1 + a2) * (kred3 - b3) * P3)
    )
    ax.contourf(P1, P3, mask_coop.astype(float), levels=[0.5, 1.5], colors=[SOFT_GREEN], alpha=0.85)
    ax.contour(P1, P3, mask_coop.astype(float), levels=[0.5], colors=[TEAL], linewidths=1.3)
    ax.plot([], [], color=TEAL, lw=2.0, label=r"Perron collapse wedge $\mathcal{R}_{\mathrm{coop}}^+$")

    # Joint (1, 3) collapse saddle p_sad
    p_sad = inv_B["p_sad13"]
    ax.scatter([p_sad[0]], [p_sad[1]], color=CRIMSON, marker="*", s=110, zorder=6, label=r"Joint $(1,3)$ saddle $\mathbf{p}_{\mathrm{sad}}^{(1,3)}$")
    ax.scatter([0.0], [0.0], color="black", s=30, zorder=6)
    ax.annotate(r"$\mathbf{0}$", (0.0, 0.0), xytext=(-14, -12), textcoords="offset points", fontsize=9)
    ax.annotate(r"$\mathcal{R}_{\mathrm{coop}}^+$", (0.39, 0.21), color=TEAL, fontsize=9.5, fontweight="bold")

    ax.set_xlim(-0.55, 0.65)
    ax.set_ylim(-0.22, 0.34)
    ax.set_xlabel(r"Story-1 plastic slip $p_1$")
    ax.set_ylabel(r"Reserve-spine plastic slip $p_3$")
    ax.set_title(r"(c) Cooperative Wedge Geometry ($W_{\mathrm{II\text{-}B}}$)")
    ax.grid(True, alpha=0.25, lw=0.6)
    ax.legend(loc="lower right", fontsize=7.0)

    for out_dir in [PAPER_DIR / "figures", PAPER_DIR / "jmps" / "figures"]:
        out_dir.mkdir(parents=True, exist_ok=True)
        out_pdf = out_dir / "fig8_dual_frame_dichotomy.pdf"
        fig.savefig(out_pdf, bbox_inches="tight")
        print(f"Saved {out_pdf}")


if __name__ == "__main__":
    main()
