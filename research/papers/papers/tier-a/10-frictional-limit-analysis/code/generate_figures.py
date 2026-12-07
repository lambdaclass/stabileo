#!/usr/bin/env python3
"""
Generate crisp publication-grade SVG vector figures for Paper 1:
  Unloadable Contacts, Split-Slip Discontinuities, and End-to-End
  Certified Lower Bounds for Non-Associative Frictional Limit Analysis.

Reads raw exact-rational geometries directly from ../certificates/*.json.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_pier_discontinuity.svg
  ../figures/fig2_ferris_wall_and_arch.svg
  ../figures/fig3_benchmark_audit.svg
"""

import json
import math
from pathlib import Path
import numpy as np
import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon, Rectangle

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
    "xtick.major.size": 3.2,
    "ytick.major.size": 3.2,
    "xtick.labelsize": 7.8,
    "ytick.labelsize": 7.8,
    "axes.labelsize": 8.5,
    "axes.titlesize": 8.6,
    "legend.fontsize": 6.7,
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

ROOT = Path(__file__).resolve().parent.parent
CERT_DIR = ROOT / "certificates"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def rat(obj):
    return int(obj["n"]) / int(obj["d"])


# ---------------------------------------------------------------------------
# FIGURE 1: Canonical 2-Block Pier (a) + Discontinuity at mu* = 1/sqrt(2) (b)
# ---------------------------------------------------------------------------
def make_fig1():
    fig, (ax0, ax1) = plt.subplots(
        1, 2, figsize=(7.0, 2.90), gridspec_kw={"width_ratios": [0.95, 1.30], "wspace": 0.28}
    )

    # --- Panel (a): Canonical 2-Block Buttressed Pier (exact geometry) ---
    ax0.set_xlim(-0.95, 3.55)
    ax0.set_ylim(-0.72, 3.40)
    ax0.set_aspect("equal")
    ax0.axis("off")
    ax0.set_title("(a) Two-block buttressed pier", pad=6, fontweight="bold", color=NAVY)

    ax0.plot([-0.45, 3.30], [0.0, 0.0], color="#2c3e50", lw=1.3, zorder=3)
    for hx in np.linspace(-0.38, 3.22, 22):
        ax0.plot([hx, hx - 0.14], [0.0, -0.18], color="#7f8c8d", lw=0.6)

    b0 = Rectangle((0.0, 0.0), 1.0, 3.0, facecolor="#EBF0F5", edgecolor=NAVY, lw=1.25, zorder=4)
    b1 = Rectangle((1.0, 0.0), 2.0, 1.5, facecolor="#E8F4F2", edgecolor=TEAL, lw=1.25, zorder=4)
    ax0.add_patch(b0)
    ax0.add_patch(b1)

    ax0.plot([0.0, 1.0], [0.0, 0.0], color=CRIMSON, lw=3.2, solid_capstyle="butt", zorder=6)
    ax0.plot([1.0, 3.0], [0.0, 0.0], color=TEAL, lw=2.2, solid_capstyle="butt", zorder=5)
    ax0.plot([1.0, 1.0], [0.0, 1.5], color=AMBER, lw=2.2, solid_capstyle="butt", zorder=5)

    ax0.scatter([0.5, 2.0], [1.5, 0.75], s=16, color=NAVY, zorder=7)
    ax0.text(0.5, 2.48, "Block 0\n" + r"$(1\!\times\!3)$", fontsize=6.6, ha="center", va="center", color=NAVY, fontweight="bold", zorder=7)
    ax0.text(2.05, 1.15, "Block 1\n" + r"$(2\!\times\!\frac{3}{2})$", fontsize=6.6, ha="center", va="center", color=TEAL, fontweight="bold", zorder=7)

    ax0.annotate("", xy=(0.5, 0.85), xytext=(0.5, 1.48),
                 arrowprops=dict(arrowstyle="->", color=SLATE, lw=1.1), zorder=7)
    ax0.text(0.55, 1.12, r"$W_0$", fontsize=6.8, color=SLATE, va="center")
    ax0.annotate("", xy=(2.0, 0.22), xytext=(2.0, 0.72),
                 arrowprops=dict(arrowstyle="->", color=SLATE, lw=1.1), zorder=7)
    ax0.text(2.10, 0.48, r"$W_1$", fontsize=6.8, color=SLATE, va="center")

    ax0.annotate("", xy=(0.0, 1.5), xytext=(-0.82, 1.5),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.6), zorder=7)
    ax0.text(-0.44, 1.68, r"Live $\lambda$", fontsize=7.6, color=CRIMSON, ha="center", fontweight="bold")

    ax0.annotate(
        r"Joint 0 ($N_0\!=\!0$ for $\mu\!\geq\!1/\sqrt{2}$)" + "\n" + r"Split-slip ray $s_0^+, s_0^- \to \infty$",
        xy=(0.5, -0.02), xytext=(1.35, -0.49),
        fontsize=6.4, color=CRIMSON, fontweight="bold", ha="center", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85),
    )
    ax0.text(2.55, 0.14, "Joint 1", fontsize=6.5, color=TEAL, ha="center", fontweight="bold", zorder=7)
    ax0.text(1.09, 0.75, "J2", fontsize=6.5, color="#9A6008", fontweight="bold", zorder=7)

    # --- Panel (b): Exact Discontinuity at mu* = 1/sqrt(2) & Sign-Split Repair ---
    mu_star = 1.0 / math.sqrt(2.0)

    def lam_exact(m):
        if m <= 0.5:
            return (1.0 + 3.0*m + m*m) / (1.0 + m*m)
        return min((4.0 + 3.0*m) / (4.0 - 3.0*m), 6.0 * m, 7.0)

    def lam_assoc(m):
        return min(6.0 * m, 7.0)

    def L_right_rlt(m):
        return (21.0 + 37.0*m + 18.0*m*m) / (15.0 + 19.0*m - 18.0*m*m)

    mus_all = np.linspace(0.35, 1.25, 400)
    lam_ex_arr = np.array([lam_exact(m) for m in mus_all])
    lam_as_arr = np.array([lam_assoc(m) for m in mus_all])
    mus_mid = np.linspace(mu_star + 1e-4, 1.0, 160)
    rlt_mid = np.array([L_right_rlt(m) for m in mus_mid])

    pier_pts = [
        (0.40, 2.0059, 2.03448, 2.03448),
        (0.60, 2.1110, 2.63636, 2.63636),
        (0.70, 1.4917, 3.21053, 3.21053),
        (0.72, 1.4226, 2.94443, 3.34783),
        (0.75, 1.4400, 3.07843, 3.57143),
        (0.80, 1.4634, 3.32548, 4.00000),
        (0.90, 1.4917, 3.93151, 5.15385),
        (1.00, 1.5000, 4.75000, 6.00000),
        (1.20, 1.8000, 7.00000, 7.00000),
    ]
    pm = np.array([p[0] for p in pier_pts])
    pc = np.array([p[1] for p in pier_pts])
    prlt = np.array([p[2] for p in pier_pts])
    pspl = np.array([p[3] for p in pier_pts])

    ax1.axvspan(mu_star, 1.0, color=CRIMSON, alpha=0.055, zorder=0)
    ax1.axvline(mu_star, color=AMBER, ls="--", lw=1.0, zorder=2)

    ax1.fill_between(mus_all, lam_ex_arr, lam_as_arr, color=CRIMSON, alpha=0.08, zorder=1)
    ax1.plot(mus_all, lam_as_arr, color=CRIMSON, ls="--", lw=1.3, label="Assoc. / Gilbert (unsafe)", zorder=4)
    ax1.plot(mus_all, lam_ex_arr, color=NAVY, lw=2.0, label=r"Exact $\lambda^*(\mu)$ = Split-RLT", zorder=5)
    ax1.plot(mus_mid, rlt_mid, color=AMBER, lw=1.7, ls="-", label="Level-1 Base RLT (drops!)", zorder=5)
    ax1.plot([1.0, 1.20], [4.75, 7.0], color=AMBER, lw=1.2, ls=":", zorder=4)

    y_hi = lam_exact(mu_star)
    y_lo = L_right_rlt(mu_star)
    ax1.scatter([mu_star], [y_hi], s=26, color=NAVY, zorder=7)
    ax1.scatter([mu_star], [y_lo], s=26, facecolors="white", edgecolors=AMBER, lw=1.3, zorder=7)
    ax1.annotate(
        "", xy=(mu_star, y_lo + 0.04), xytext=(mu_star, y_hi - 0.04),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.4), zorder=8,
    )
    ax1.annotate(
        "Discontinuous drop\n" + rf"$\Delta L \geq {y_hi - y_lo:.4f}$",
        xy=(mu_star + 0.01, 0.5*(y_hi + y_lo)), xytext=(0.76, 2.22),
        fontsize=6.7, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.8),
        bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="#E6B0AA", lw=0.55, alpha=0.94),
    )

    ax1.scatter(pm, pspl, s=18, color=TEAL, edgecolor="white", lw=0.5, zorder=7, label=r"Lean certcheck (exact $\mathbb{Q}$)")
    ax1.scatter(pm[3:8], prlt[3:8], s=18, marker="v", color=AMBER, edgecolor="#7E5109", lw=0.5, zorder=6)
    ax1.plot(pm, pc, ".:", color=SLATE, lw=1.0, ms=3.5, label="Casapulla cohesive bound", zorder=3)

    ax1.text(mu_star - 0.018, 1.06, r"$\mu^* = 1/\sqrt{2}$", fontsize=6.8, color="#9A6008",
             rotation=90, va="bottom", ha="right", fontweight="bold")
    ax1.text(0.55, 3.72, "Unsafe\nzone", fontsize=6.7, color=CRIMSON, ha="center", style="italic")

    ax1.set_xlim(0.35, 1.24)
    ax1.set_ylim(0.95, 7.50)
    ax1.set_xlabel(r"Uniform friction coefficient $\mu$")
    ax1.set_ylabel(r"Collapse load multiplier $\lambda$")
    ax1.set_title(r"(b) RLT discontinuity at $\mu^* = 1/\sqrt{2}$ & split repair", pad=6, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper left", frameon=True, framealpha=0.94, edgecolor="#d5dbdb", fontsize=6.2, borderpad=0.25)

    fig.savefig(FIG_DIR / "fig1_pier_discontinuity.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 2: 10-Block Ferris-Tin-Loi Wall (a) + 12-Voussoir Stone Arch (b)
# ---------------------------------------------------------------------------
def make_fig2():
    fig, (ax0, ax1) = plt.subplots(1, 2, figsize=(7.0, 2.85), gridspec_kw={"wspace": 0.24})

    with open(CERT_DIR / "ferris_tin_loi_4x2_mu_0.65.json") as f:
        ft = json.load(f)
    blocks = ft["geometry"]["blocks"]
    joints = ft["geometry"]["joints"]

    H_c = 1.75
    ax0.set_xlim(-0.60, 5.95)
    ax0.set_ylim(-0.55, 7.65)
    ax0.set_aspect("equal")
    ax0.axis("off")
    ax0.set_title(r"(a) Ferris–Tin-Loi wall (10 blocks, 20 joints, $\mu\!=\!0.65$)", pad=6, fontweight="bold", color=NAVY, fontsize=8.1)

    ax0.plot([-0.35, 4.35], [0.0, 0.0], color="#2c3e50", lw=1.3, zorder=3)
    for hx in np.linspace(-0.25, 4.25, 22):
        ax0.plot([hx, hx - 0.14], [0.0, -0.22], color="#7f8c8d", lw=0.6)

    for idx, b in enumerate(blocks):
        cx, cy = rat(b["cx"]), rat(b["cy"])
        w_blk = 1.0 if abs(rat(b["f0y"])) < 2.5 else 2.0
        rect = Rectangle(
            (cx - 0.5*w_blk, cy - 0.5*H_c), w_blk, H_c,
            facecolor="#EBF0F5" if (idx % 2 == 0) else "#F4F7FA",
            edgecolor=NAVY, lw=1.0, zorder=4,
        )
        ax0.add_patch(rect)
        ax0.text(cx, cy, f"{idx}", fontsize=6.6, color=NAVY, ha="center", va="center", fontweight="bold", zorder=6)

    for j in joints:
        jx, jy = rat(j["jx"]), rat(j["jy"])
        ax0.scatter([jx], [jy], s=7, color=TEAL, zorder=7, alpha=0.85)

    for course in range(4):
        yc = (course + 0.5) * H_c
        ax0.annotate("", xy=(-0.04, yc), xytext=(-0.50, yc),
                     arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.15), zorder=7)
    ax0.text(-0.28, 7.22, r"$\lambda W_k$", fontsize=7.4, color=CRIMSON, ha="center", fontweight="bold")

    ax0.text(
        4.22, 3.6,
        "Casapulla: $0.0000$\n"
        r"$\mathbf{certcheck}$: $\mathbf{4/11}$" + "\n"
        r"  ($\mathbf{0.3636}$, exact)" + "\n"
        "Gilbert: $0.4358^*$\n"
        "  ($+19.8\\%$ unsafe!)\n"
        "Assoc.: $0.4571$",
        fontsize=6.4, va="center", ha="left", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.32", facecolor="#FDFEFE", edgecolor=NAVY, lw=0.7),
    )

    with open(CERT_DIR / "arch_12v_mu_0.35.json") as f:
        arch = json.load(f)
    ablocks = arch["geometry"]["blocks"]
    ajoints = arch["geometry"]["joints"]

    ax1.set_xlim(-1.42, 1.48)
    ax1.set_ylim(-0.34, 1.38)
    ax1.set_aspect("equal")
    ax1.axis("off")
    ax1.set_title(r"(b) 12-voussoir stone arch (13 joints, $\mu\!=\!0.35$)", pad=6, fontweight="bold", color=NAVY, fontsize=8.1)

    ax1.add_patch(Rectangle((-1.28, -0.22), 0.48, 0.22, facecolor="#D5D8DC", edgecolor="#2c3e50", lw=1.0, zorder=3))
    ax1.add_patch(Rectangle((0.80, -0.22), 0.48, 0.22, facecolor="#D5D8DC", edgecolor="#2c3e50", lw=1.0, zorder=3))
    ax1.plot([-1.32, 1.32], [-0.22, -0.22], color="#2c3e50", lw=1.1, zorder=2)

    r_in, r_out = 0.875, 1.125
    n_v = 12
    for k in range(n_v):
        th1 = math.pi * (1.0 - k / n_v)
        th2 = math.pi * (1.0 - (k + 1) / n_v)
        th_arc = np.linspace(th1, th2, 18)
        outer = np.column_stack([r_out * np.cos(th_arc), r_out * np.sin(th_arc)])
        inner = np.column_stack([r_in * np.cos(th_arc[::-1]), r_in * np.sin(th_arc[::-1])])
        poly = np.vstack([outer, inner])
        ax1.add_patch(Polygon(
            poly, closed=True,
            facecolor="#EBF0F5" if (k % 2 == 0) else "#E8F4F2",
            edgecolor=NAVY, lw=0.95, zorder=4,
        ))
        cx, cy = rat(ablocks[k]["cx"]), rat(ablocks[k]["cy"])
        ax1.scatter([cx], [cy], s=7, color=NAVY, zorder=6)
        if k in [1, 3, 5, 7, 9]:
            ax1.annotate("", xy=(cx + 0.16, cy), xytext=(cx + 0.02, cy),
                         arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.75), zorder=7)

    for j in ajoints:
        jx, jy = rat(j["jx"]), rat(j["jy"])
        ax1.scatter([jx], [jy], s=9, color=AMBER, edgecolor="#7E5109", lw=0.4, zorder=8)

    # Compact info badge cleanly centered INSIDE the arch opening (radius 0.875)
    ax1.text(
        0.0, 0.23,
        r"12 voussoirs, $r_{\mathrm{in}}/r_{\mathrm{out}} = 7/9$" + "\n"
        r"Casapulla: $0.0151$" + "\n"
        r"$\mathbf{certcheck}$: $\mathbf{7573/100000}$" + "\n"
        r"($0.07573$; $0.026\%$ margin)",
        fontsize=6.0, ha="center", va="center", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.26", facecolor="#FDFEFE", edgecolor=NAVY, lw=0.65),
    )

    fig.savefig(FIG_DIR / "fig2_ferris_wall_and_arch.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 3: Head-to-Head Normalized Benchmark Audit Across Structural Families
# ---------------------------------------------------------------------------
def make_fig3():
    # (label, Casapulla, Base RLT, Certified Lean certcheck, Gilbert, Exact U_feas)
    rows = [
        ("Pier $\\mu=0.60$",       2.1110, 29.0/11.0,  29.0/11.0,      3.6000, 29.0/11.0),
        ("Pier $\\mu=0.72$",       1.4226, 2.94443,    77.0/23.0,      4.3200, 77.0/23.0),
        ("Pier $\\mu=0.80$",       1.4634, 1553.0/467, 4.0,            4.8000, 4.0),
        ("Pier $\\mu=0.90$",       1.4917, 3.93151,    67.0/13.0,      5.4000, 67.0/13.0),
        ("5-blk wall $\\mu=0.80$", 0.0880, 1.0/3.0,    1.0/3.0,        0.5374, 1.0/3.0),
        ("Ferris–Tin-Loi",         0.0000, 4.0/11.0,   4.0/11.0,       0.4358, 4.0/11.0),
        ("Portal 5-blk",           0.1636, 39.0/98.0,  39.0/98.0,      39/98., 39.0/98.0),
        ("12-v arch",              0.0151, 0.07574966, 7573.0/100000., 0.07574966, 0.07574966),
        ("Rock wedge",             0.0000, 20.0,       20.0,           20.0,   20.0),
    ]

    fig, ax = plt.subplots(figsize=(7.0, 2.75))
    x = np.arange(len(rows))
    w = 0.20

    cas_pct = [100.0 * r[1] / r[5] for r in rows]
    rlt_pct = [100.0 * r[2] / r[5] for r in rows]
    spl_pct = [100.0 * r[3] / r[5] for r in rows]
    gil_pct = [100.0 * r[4] / r[5] for r in rows]

    ax.axhspan(100.0, 185.0, color=CRIMSON, alpha=0.07, zorder=0)
    ax.axhline(100.0, color=NAVY, ls="--", lw=1.0, zorder=2)

    ax.bar(x - 1.5*w, cas_pct, width=w, color=SLATE, alpha=0.75, label="Casapulla (safe)", zorder=3)
    ax.bar(x - 0.5*w, rlt_pct, width=w, color=AMBER, alpha=0.88, label="Base RLT (safe, drops on unloadable)", zorder=3)
    ax.bar(x + 0.5*w, spl_pct, width=w, color=TEAL, edgecolor="#0B5345", lw=0.5, label=r"Split-RLT + Lean certcheck (99.97–100%, safe)", zorder=4)
    ax.bar(x + 1.5*w, gil_pct, width=w, color=CRIMSON, alpha=0.85, label="Gilbert–Casapulla–Ahmed (unsafe > 100%)", zorder=3)

    for idx, gp in enumerate(gil_pct):
        if gp > 102.0:
            ax.text(x[idx] + 1.5*w, gp + 2.5, f"+{gp - 100.0:.0f}%", fontsize=6.4, color=CRIMSON,
                    ha="center", va="bottom", fontweight="bold")

    ax.text(8.42, 166.0, "UNSAFE OVERESTIMATE ZONE\n(> 100% of true collapse load)",
            fontsize=6.7, color=CRIMSON, ha="right", va="top", fontweight="bold")
    ax.set_xticks(x)
    ax.set_xticklabels([r[0] for r in rows], fontsize=7.0, rotation=14, ha="right")
    ax.set_ylim(0.0, 182.0)
    ax.set_ylabel(r"Bound / true load $U_{\mathrm{feas}}$ (%)")
    ax.set_title("Head-to-head safety & tightness audit across four structural families", pad=32, fontweight="bold", color=NAVY)
    ax.grid(True, axis="y")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.legend(loc="lower center", bbox_to_anchor=(0.5, 1.01), ncol=2, frameon=True, framealpha=0.95,
              edgecolor="#d5dbdb", fontsize=6.5, borderpad=0.25)

    fig.savefig(FIG_DIR / "fig3_benchmark_audit.svg", bbox_inches="tight")
    plt.close(fig)


def main():
    make_fig1()
    make_fig2()
    make_fig3()
    for p in sorted(FIG_DIR.glob("*.svg")):
        print(f"WROTE {p.relative_to(ROOT)} ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
