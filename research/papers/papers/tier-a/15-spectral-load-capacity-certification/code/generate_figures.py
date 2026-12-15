#!/usr/bin/env python3
"""
Generate all 4 publication-grade vector SVG figures directly from
code/verified_ne6_data.json into figures/, plus temporary PNG previews
in /tmp/ne6_fig_preview/ for visual inspection.
"""
import json
import math
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.patches as patches
from matplotlib.gridspec import GridSpec
import numpy as np

# Paths
BASE_DIR = Path(__file__).resolve().parent.parent
DATA_PATH = BASE_DIR / "code" / "verified_ne6_data.json"
FIG_DIR = BASE_DIR / "figures"
PREVIEW_DIR = Path("/tmp/ne6_fig_preview")

FIG_DIR.mkdir(parents=True, exist_ok=True)
PREVIEW_DIR.mkdir(parents=True, exist_ok=True)

# Colorblind-safe publication palette matching article.typ
NAVY = "#1B3A5C"
ACCENT = "#2B5B84"
TEAL = "#117A65"
CRIMSON = "#C0392B"
AMBER = "#B7791F"
PURPLE = "#6C3483"
SLATE = "#475569"
LIGHT_GRAY = "#CBD5E1"
GRID_GRAY = "#E2E8F0"
TINT = "#F4F7FA"

plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["DejaVu Serif", "Computer Modern Roman", "Times New Roman"],
    "mathtext.fontset": "cm",
    "font.size": 9.2,
    "axes.titlesize": 9.8,
    "axes.labelsize": 9.2,
    "xtick.labelsize": 8.4,
    "ytick.labelsize": 8.4,
    "legend.fontsize": 7.8,
    "axes.edgecolor": SLATE,
    "axes.linewidth": 0.8,
    "xtick.color": "#1E293B",
    "ytick.color": "#1E293B",
    "text.color": "#1E293B",
    "svg.fonttype": "path",
})


def style_axes(ax, grid_axis="both"):
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_linewidth(0.8)
    ax.spines["bottom"].set_linewidth(0.8)
    if grid_axis:
        ax.grid(True, axis=grid_axis, color=GRID_GRAY, linewidth=0.6, linestyle="-", zorder=0)
    ax.set_axisbelow(True)


def save_fig(fig, stem):
    svg_path = FIG_DIR / f"{stem}.svg"
    png_path = PREVIEW_DIR / f"{stem}.png"
    fig.savefig(svg_path, format="svg", bbox_inches="tight", pad_inches=0.08)
    fig.savefig(png_path, format="png", dpi=240, bbox_inches="tight", pad_inches=0.08)
    plt.close(fig)
    print(f"Saved {svg_path.name} and preview {png_path}")


# =============================================================================
# FIGURE 1: Measurement Hierarchy Schematic + All-N Phase Transition
# =============================================================================
def make_fig1(data):
    fig = plt.figure(figsize=(10.6, 4.25))
    gs = GridSpec(1, 2, width_ratios=[1.12, 1.12], wspace=0.22)

    # --- Panel (a): Shear building & 4-model partial-order hierarchy ---
    ax = fig.add_subplot(gs[0])
    ax.set_xlim(0.0, 14.0)
    ax.set_ylim(0.0, 6.4)
    ax.axis("off")
    ax.set_title("(a) Shear-Chain Model & Measurement Hierarchy", loc="left",
                 fontweight="bold", color=NAVY, pad=6)

    # Draw fixed ground base on left side
    gx0, gx1, gy = 0.65, 2.75, 0.78
    ax.plot([gx0, gx1], [gy, gy], color=NAVY, linewidth=2.0)
    for hx in np.linspace(gx0 + 0.12, gx1 - 0.12, 9):
        ax.plot([hx, hx - 0.15], [gy, gy - 0.22], color=SLATE, linewidth=0.8)
    ax.text((gx0 + gx1) / 2, gy - 0.42, r"Fixed base ($u_0 \equiv 0$)",
            ha="center", va="top", fontsize=7.4, color=SLATE)

    # Floors: 1, 2, ..., N-1, N
    floor_ys = [1.80, 2.82, 4.42, 5.42]
    floor_labels = [r"$m_1$", r"$m_2$", r"$m_{N-1}$", r"$m_N$"]
    p_labels = [r"$\lambda p_1$", r"$\lambda p_2$", r"$\lambda p_{N-1}$", r"$\lambda p_N$"]
    k_labels = [r"$k_1$", r"$k_2$", None, r"$k_N$"]

    prev_y = gy
    for idx, (fy, mlab, plab, klab) in enumerate(zip(floor_ys, floor_labels, p_labels, k_labels)):
        if idx == 2:
            ax.plot([1.12, 1.12], [prev_y + 0.14, prev_y + 0.36], color=NAVY, lw=1.2)
            ax.plot([2.28, 2.28], [prev_y + 0.14, prev_y + 0.36], color=NAVY, lw=1.2)
            ax.text(1.70, (prev_y + fy) / 2, r"$\vdots$", ha="center", va="center",
                    fontsize=13, color=NAVY)
            ax.plot([1.12, 1.12], [fy - 0.48, fy - 0.14], color=NAVY, lw=1.2)
            ax.plot([2.28, 2.28], [fy - 0.48, fy - 0.14], color=NAVY, lw=1.2)
            ax.text(1.70, fy - 0.35, r"$k_{N-1}$", ha="center", va="center",
                    fontsize=7.6, color=ACCENT)
        else:
            ax.plot([1.12, 1.12], [prev_y + (0.0 if idx == 0 else 0.13), fy - 0.13],
                    color=NAVY, lw=1.55)
            ax.plot([2.28, 2.28], [prev_y + (0.0 if idx == 0 else 0.13), fy - 0.13],
                    color=NAVY, lw=1.55)
            ax.text(1.70, (prev_y + fy) / 2, klab, ha="center", va="center",
                    fontsize=8.1, color=ACCENT, fontweight="bold")

        rect = patches.FancyBboxPatch(
            (0.95, fy - 0.13), 1.50, 0.26,
            boxstyle="round,pad=0.02,rounding_size=0.05",
            facecolor=TINT, edgecolor=NAVY, linewidth=1.25
        )
        ax.add_patch(rect)
        ax.text(1.70, fy, mlab, ha="center", va="center", fontsize=8.1, color=NAVY, fontweight="bold")

        ax.annotate("", xy=(0.91, fy), xytext=(0.28, fy),
                    arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.05, mutation_scale=8.0))
        ax.text(0.14, fy + 0.16, plab, ha="left", va="bottom", fontsize=7.1, color=CRIMSON)

        if idx in (0, 3):
            ax.plot(2.58, fy, marker="o", markersize=4.6, color=TEAL, zorder=5)
            ax.text(2.74, fy, "roof" if idx == 3 else "base", ha="left", va="center",
                    fontsize=6.8, color=TEAL, style="italic")

        prev_y = fy

    ax.text(1.70, 6.02, r"$\lambda_c(k)=\min_i \Phi_i(k_i)/V_i$",
            ha="center", va="center", fontsize=7.5, color=NAVY,
            bbox=dict(boxstyle="round,pad=0.22", facecolor=TINT, edgecolor=ACCENT, lw=0.8))

    # Right half of panel (a): Clean non-overlapping DAG boxes with generous inner padding
    def draw_node(cx, cy, w, h, title, subtitle, fc, ec, tc):
        box = patches.FancyBboxPatch(
            (cx - w / 2, cy - h / 2), w, h,
            boxstyle="round,pad=0.04,rounding_size=0.14",
            facecolor=fc, edgecolor=ec, linewidth=1.25
        )
        ax.add_patch(box)
        ax.text(cx, cy + h * 0.24, title, ha="center", va="center",
                fontsize=6.4, fontweight="bold", color=tc)
        ax.text(cx, cy - h * 0.20, subtitle, ha="center", va="center",
                fontsize=6.0, color="#334155", linespacing=1.22)

    draw_node(8.85, 0.96, 5.40, 0.96,
              "M1: Complete Spectrum",
              r"$\sigma(k,M)=(\omega_1^2 < \dots < \omega_N^2)$",
              "#F8FAFC", SLATE, SLATE)
    draw_node(6.25, 2.95, 4.30, 1.06,
              "M2: Static Compliance",
              r"$\sigma + \{c_j\}_{j\in S}$" + "\n(roof/floor compliance)",
              "#FEF9E7", AMBER, AMBER)
    draw_node(6.25, 5.18, 4.30, 1.06,
              "M4: Calibrated FRF",
              r"$\sigma + \{G_{jj}(\lambda)\}_{j\in S}$" + "\n(driving-point residues)",
              "#FDEDEC", CRIMSON, CRIMSON)
    draw_node(11.78, 3.98, 4.05, 1.24,
              r"M3 / $\mathrm{M3}_q$: OMA",
              r"$\sigma + \{[\phi_r|_S]\}\subset\mathbb{RP}^{|S|-1}$" + "\n(uncalibrated modes)",
              "#E8F8F5", TEAL, TEAL)

    arrow_kw = dict(arrowstyle="-|>", color=NAVY, lw=1.2, mutation_scale=10)
    ax.annotate("", xy=(6.40, 2.36), xytext=(7.90, 1.48), arrowprops=arrow_kw)
    ax.annotate("", xy=(6.25, 4.59), xytext=(6.25, 3.53), arrowprops=arrow_kw)
    ax.text(6.05, 4.05, r"$G_{jj}(0)=c_j$", ha="right", va="center", fontsize=6.5, color=NAVY)
    ax.annotate("", xy=(11.15, 3.30), xytext=(9.75, 1.48), arrowprops=arrow_kw)
    # Incomparable note in clear gap between columns (x in [8.45, 9.70])
    ax.plot([8.58, 9.52], [3.98, 3.98], color=SLATE, lw=0.9, ls=":")
    ax.text(9.05, 3.82, "incomp.", ha="center", va="top", fontsize=6.0, color=SLATE, style="italic")

    # --- Panel (b): All-N Contiguous-Sensor Phase Transition ---
    ax2 = fig.add_subplot(gs[1])
    style_axes(ax2)
    Ns = np.arange(2, 21)
    r_bot = np.array([max(2, n // 2) for n in Ns])
    t_roof = np.array([n // 2 + 1 for n in Ns])
    s_opp = np.full_like(Ns, 2)

    ax2.step(Ns, t_roof, where="mid", color=CRIMSON, lw=1.95,
             label=r"Contiguous roof $t^*_{\mathrm{roof}}(N)=\lfloor N/2\rfloor+1$", zorder=4)
    ax2.step(Ns, r_bot, where="mid", color=NAVY, lw=1.95,
             label=r"Contiguous base $r^*_{\mathrm{bot}}(N)=\max(2,\lfloor N/2\rfloor)$", zorder=4)
    ax2.plot(Ns, s_opp, color=TEAL, lw=1.95, ls="--",
             label=r"Opposite ends $S=\{1,N\}$ ($|S|=2$ for all $N$)", zorder=4)

    N_gap = np.arange(4, 21)
    ax2.fill_between(N_gap, [max(2, n // 2) for n in N_gap], [n // 2 + 1 for n in N_gap],
                     step="mid", color=CRIMSON, alpha=0.10, zorder=2)

    # Fixed-unit-mass certified boundary failure witnesses
    ax2.scatter([6], [2], s=54, marker="s", facecolor="white", edgecolor=NAVY, lw=1.55, zorder=6,
                label="Exact rational / involution boundary witness")
    ax2.scatter([7, 8, 9], [2, 3, 3], s=54, marker="D", facecolor=NAVY, edgecolor="white", lw=0.7, zorder=6,
                label=r"55-digit Krawczyk witness (fixed $M=I_N$)")
    even_N = np.arange(4, 21, 2)
    ax2.scatter(even_N, even_N // 2, s=34, marker="s", facecolor="white", edgecolor=CRIMSON, lw=1.3, zorder=5)
    ax2.scatter([5, 7, 9], [2, 3, 4], s=52, marker="D", facecolor=CRIMSON, edgecolor="white", lw=0.7, zorder=6)

    # Clean non-overlapping annotations in open space below the diagonal
    ax2.annotate("+1 asymmetry\n(base vs. roof)", xy=(15.0, 7.5), xytext=(17.3, 5.15),
                 fontsize=7.6, color=CRIMSON, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.20", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.65),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=-0.15"))
    ax2.annotate(r"Fixed-$M$ Krawczyk" + "\n" + r"witnesses ($N\leq 9$)",
                 xy=(9.25, 3.0), xytext=(14.4, 3.05),
                 fontsize=7.5, color=NAVY, ha="center",
                 bbox=dict(boxstyle="round,pad=0.18", facecolor=TINT, edgecolor=NAVY, lw=0.65),
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.95))
    ax2.text(14.5, 1.32, r"Opposite ends $\{1,N\}$: exact for all $N\geq 2$",
             fontsize=7.6, color=TEAL, fontweight="bold", ha="center")

    ax2.set_xlim(1.5, 20.6)
    ax2.set_ylim(0.8, 12.6)
    ax2.set_xticks(range(2, 21, 2))
    ax2.set_yticks(range(2, 13, 2))
    ax2.set_xlabel(r"Number of stories $N$")
    ax2.set_ylabel(r"Minimum output-only sensors $|S|$")
    ax2.set_title("(b) Contiguous-Sensor Phase Transition (Model M3)", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax2.legend(loc="upper left", frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.96, borderpad=0.36, labelspacing=0.28, handlelength=1.7, fontsize=7.2)

    save_fig(fig, "fig1_hierarchy_and_phase_transition")


# =============================================================================
# FIGURE 2: Isospectral Scaling Laws + Krawczyk-Certified N=6, j=3 M4 Twins
# =============================================================================
def make_fig2(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.4, 4.15),
                                   gridspec_kw={"width_ratios": [1.10, 1.02], "wspace": 0.25})

    # --- Panel (a): Global M1 & M2 Ambiguity Scaling ---
    style_axes(ax1)
    Ns = np.arange(2, 13)
    Ns_3 = np.arange(3, 13)

    m1_roof_ceil = np.array([1.0 / (4.0 * math.sin(math.pi / (2.0 * (2 * n + 1))) ** 2) for n in Ns])
    m1_roof_lb = np.array([(2 * n - 1 + math.sqrt(4 * n * n - 8 * n + 1)) / 2.0 for n in Ns_3])

    m1_unif_ceil = []
    for n in Ns:
        k_vec = np.arange(n, 0, -1, dtype=float)
        K = np.zeros((n, n))
        for i in range(n):
            K[i, i] += k_vec[i]
            if i > 0:
                K[i - 1, i - 1] += k_vec[i]
                K[i - 1, i] -= k_vec[i]
                K[i, i - 1] -= k_vec[i]
        w1 = float(np.linalg.eigvalsh(K)[0])
        m1_unif_ceil.append(1.0 / w1)
    m1_unif_ceil = np.array(m1_unif_ceil)
    m1_unif_lb = np.array([(n - 1 + math.sqrt((n - 1) * (n - 2))) / (n - 1) for n in Ns_3])

    m2_roof_ceil = Ns.astype(float)
    m2_unif_gr = np.array([
        max(min((n - m1) / m1, n / (n - m1)) for m1 in range(1, (n + 1) // 2))
        for n in Ns_3
    ])

    ax1.semilogy(Ns, m1_roof_ceil, color=CRIMSON, lw=1.95, label=r"M1 roof ceiling (Thm. 2a, $\sim (2N+1)^2/\pi^2$)")
    ax1.semilogy(Ns_3, m1_roof_lb, color=CRIMSON, lw=1.65, ls="--", marker="o", ms=4.0,
                 label=r"M1 roof lower bound (Thm. 2d)")
    ax1.semilogy(Ns, m2_roof_ceil, color=AMBER, lw=1.6, ls=":",
                 label=r"M2 roof-compliance ceiling $=N$")
    ax1.semilogy(Ns, m1_unif_ceil, color=NAVY, lw=1.95,
                 label=r"M1 uniform ceiling (Laguerre, $\sim 0.692\,N$)")
    ax1.semilogy(Ns_3, m1_unif_lb, color=NAVY, lw=1.55, ls="--",
                 label=r"M1 uniform lower bound $\to 2$")
    ax1.semilogy(Ns_3, m2_unif_gr, color=TEAL, lw=1.75, marker="s", ms=3.8,
                 label=r"M2 two-block split bound $\to\varphi$")
    ax1.scatter([4, 8, 12], [1.5, 1.5, 1.5], s=56, marker="D", facecolor=AMBER,
                edgecolor=NAVY, lw=0.8, zorder=6, label=r"Same-stock $4m$ pair (ratio $3/2$)")

    phi_gr = (1 + math.sqrt(5)) / 2
    ax1.axhline(phi_gr, color=TEAL, lw=0.9, ls=":", alpha=0.7)
    ax1.text(12.22, phi_gr * 1.02, r"$\varphi$", color=TEAL, fontsize=8.8, va="center")

    ax1.annotate(r"$N=4$ ($4/3$)", xy=(4, 4 / 3), xytext=(4.15, 1.07),
                 fontsize=7.2, color=TEAL, ha="center",
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.8))
    ax1.annotate(r"$N=7$ ($7/5$)", xy=(7, 7 / 5), xytext=(7.85, 1.08),
                 fontsize=7.2, color=TEAL, ha="center",
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.8))

    ax1.set_xlim(1.7, 12.6)
    ax1.set_ylim(1.0, 220.0)
    ax1.set_xticks(range(2, 13))
    ax1.set_yticks([1, 2, 5, 10, 20, 50, 100, 200])
    ax1.get_yaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax1.set_xlabel(r"Number of stories $N$")
    ax1.set_ylabel(r"Capacity ambiguity ratio $R$ (log scale)")
    ax1.set_title("(a) Global M1 & M2 Capacity Ambiguity Scaling", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax1.legend(loc="upper left", frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.96, borderpad=0.30, labelspacing=0.20, fontsize=6.75)

    # --- Panel (b): Krawczyk-Certified N=6, j=3 Fixed-Unit-Mass M4 Twins ---
    style_axes(ax2, grid_axis="y")
    cert = data["module1_symbolic_and_allN_witnesses"]["theorem_3c_interior_M4"][
        "regime_II_N6_j3_fixed_unit_mass_Krawczyk_proof"
    ]
    kA = np.array(cert["kA_midpoint"], dtype=float)
    kB = np.array(cert["kB_midpoint"], dtype=float)
    stories = np.arange(1, 7)
    w = 0.35

    ax2.bar(stories - w / 2, kA, width=w, color=NAVY, edgecolor="white", lw=0.6,
            label=r"Chain $k^A$ ($\lambda_c^{\mathrm{unif}}=0.0252$)", zorder=3)
    ax2.bar(stories + w / 2, kB, width=w, color=CRIMSON, edgecolor="white", lw=0.6,
            label=r"Chain $k^B$ ($\lambda_c^{\mathrm{unif}}=0.0195$)", zorder=3)

    # Vertical sensor floor line j = 3
    ax2.axvline(3.5, color=TEAL, lw=1.55, ls="--", zorder=4)
    ax2.text(3.5, 1.76, r"Sensor floor $j=3$", ha="center", va="bottom",
             fontsize=7.9, color=TEAL, fontweight="bold",
             bbox=dict(boxstyle="round,pad=0.18", facecolor="#E8F8F5", edgecolor=TEAL, lw=0.7))

    # Exact Adjacent-Spring Swap annotation cleanly between bars 3 & 4
    ax2.annotate("", xy=(3.18, 1.52), xytext=(3.82, 1.52),
                 arrowprops=dict(arrowstyle="<->", color=AMBER, lw=1.45), zorder=6)
    ax2.text(3.5, 1.56, "exact swap", ha="center", va="bottom",
             fontsize=7.4, color=AMBER, fontweight="bold", zorder=7,
             bbox=dict(boxstyle="square,pad=0.06", facecolor="white", edgecolor="none", alpha=0.92))

    # Governing uniform-load stories (cleanly clear of bars)
    ax2.annotate(r"$\lambda_c^A$ (st. 1)", xy=(1 - w / 2, kA[0] + 0.02), xytext=(1.05, 1.20),
                 fontsize=7.4, color=NAVY, fontweight="bold", ha="center",
                 arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.9))
    ax2.annotate(r"$\lambda_c^B$ (st. 2)", xy=(2 + w / 2, kB[1] + 0.02), xytext=(2.25, 0.90),
                 fontsize=7.4, color=CRIMSON, fontweight="bold", ha="center",
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.9))

    # Callout box placed cleanly in open space above stories 5 & 6 (bars <= 1.00)
    callout = (
        "Identical $\\sigma(k,I_6)$ & $G_{33}(\\lambda)$\n"
        "(55-digit Krawczyk, $\\rho=10^{-35}$)\n"
        r"Uniform ratio: $\mathbf{1.2873\times}$" + "\n"
        r"Roof ratio: $\mathbf{1.4856\times}$"
    )
    ax2.text(5.46, 1.43, callout, ha="center", va="center",
             fontsize=6.7, color="#1E293B",
             bbox=dict(boxstyle="round,pad=0.22", facecolor=TINT, edgecolor=NAVY, lw=0.8))

    ax2.set_xlim(0.4, 6.72)
    ax2.set_ylim(0.0, 2.26)
    ax2.set_xticks(stories)
    ax2.set_xticklabels([f"St. {i}" for i in stories])
    ax2.set_ylabel(r"Story stiffness $k_i$ (slice $k_6^A = 1$)")
    ax2.set_title(r"(b) Certified $N=6, j=3$ Fixed-Mass M4 Twins", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax2.legend(loc="upper center", ncol=2, frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.96, borderpad=0.30, columnspacing=0.9, fontsize=7.2)

    save_fig(fig, "fig2_isospectral_scaling_and_m4_twins")


# =============================================================================
# FIGURE 3: Noisy Capacity Ambiguity Modulus + Conditioning Law A & Study B
# =============================================================================
def make_fig3(data):
    fig = plt.figure(figsize=(10.5, 4.65))
    gs = GridSpec(2, 2, width_ratios=[1.08, 1.08], height_ratios=[1.0, 1.18],
                  wspace=0.26, hspace=0.40)

    # --- Panel (a): N=4 Noisy Capacity Ambiguity Modulus ---
    ax1 = fig.add_subplot(gs[:, 0])
    style_axes(ax1)
    sw = data["module2_noisy_modulus_and_conditioning"]["noisy_modulus_sweep_N4_seed"]["results"]
    eps_vals = [r["eps"] for r in sw["M1_spectrum_only"]]

    curves = [
        ("M1_q2_spectrum_only", r"$\mathrm{M1}_{q=2}$ (2 modes only)", SLATE, ":", "v"),
        ("M1_spectrum_only", r"M1 (full spectrum)", CRIMSON, "-", "o"),
        ("M2_roof_compliance", r"M2$\{4\}$ (+ roof compliance)", AMBER, "--", "s"),
        ("M3_roof_adj_34", r"M3$\{3,4\}$ (roof pair)", PURPLE, "-.", "^"),
        ("M3_opp_ends_14", r"M3$\{1,4\}$ (opposite ends)", ACCENT, "-", "D"),
        ("M3_q2_lower_123", r"$\mathrm{M3}_{q=2}\{1,2,3\}$ (2 modes)", TEAL, "--", "P"),
        ("M3_base_adj_12", r"M3$\{1,2\}$ (base pair)", NAVY, "-", "o"),
        ("M4_mid_2", r"M4$\{2\}$ (calibrated floor 2)", "#1E8449", ":", "x"),
    ]
    for key, lab, col, ls, mk in curves:
        vals = [r["outer_modulus"] for r in sw[key]]
        ax1.plot(eps_vals, vals, color=col, ls=ls, marker=mk, ms=4.6, lw=1.7, label=lab, zorder=4)

    ax1.axhline(1.50, color=AMBER, lw=1.25, ls="--", alpha=0.85, zorder=2)
    ax1.axhline(1.564115, color=CRIMSON, lw=1.1, ls=":", alpha=0.85, zorder=2)
    ax1.axhspan(1.0, 1.50, color=TEAL, alpha=0.055, zorder=1)
    # Place exact reference labels cleanly in open space on far right (x > 0.038)
    ax1.text(0.0512, 1.570, r"M1 fiber $> 1.564$",
             ha="right", va="bottom", fontsize=6.4, color=CRIMSON, fontweight="bold",
             bbox=dict(boxstyle="square,pad=0.04", facecolor="white", edgecolor="none", alpha=0.88))
    ax1.text(0.0512, 1.472, r"Exact M2 fiber $= 3/2$",
             ha="right", va="top", fontsize=6.6, color=AMBER, fontweight="bold")
    ax1.text(0.036, 1.04, r"Below M2 reference ratio $3/2$", ha="center", va="bottom",
             fontsize=7.3, color=TEAL, style="italic")

    ax1.set_xlim(0.003, 0.052)
    ax1.set_ylim(1.0, 3.22)
    ax1.set_xticks(eps_vals)
    ax1.set_xticklabels([f"{e:g}" for e in eps_vals])
    ax1.set_xlabel(r"Channel & log-mass tolerance $\varepsilon$ (log / rad / res.)")
    ax1.set_ylabel(r"Numerical outer B&B modulus $\omega_S^{\mathrm{outer}}(\hat{y},\varepsilon)$")
    ax1.set_title(r"(a) Noisy Ambiguity Modulus ($N=4$ Benchmark)", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax1.legend(loc="upper left", ncol=1, frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.95, borderpad=0.33, labelspacing=0.24, fontsize=7.15)

    # --- Panel (b) top-right: Two-Mode k_2 Estimator Conditioning ---
    ax2 = fig.add_subplot(gs[0, 1])
    style_axes(ax2)
    lawA = data["module2_noisy_modulus_and_conditioning"]["conditioning_law_A_2mode_k2_estimator"]
    Ns_A = [r["N"] for r in lawA]
    amp12 = [r["mode_pair_12_amp"] for r in lawA]
    thy = [r["theory_2_over_pi2_N2"] for r in lawA]
    amp1b = [r["mode_pair_1b_amp"] for r in lawA]

    ax2.plot(Ns_A, amp12, color=CRIMSON, lw=1.85, marker="o", ms=4.3,
             label=r"Adjacent $(1,2)$ modes")
    ax2.plot(Ns_A, thy, color=SLATE, lw=1.2, ls=":",
             label=r"Asymptotic $\frac{2}{\pi^2}N^2$")
    ax2.plot(Ns_A, amp1b, color=TEAL, lw=1.85, marker="s", ms=4.0,
             label=r"Separated $(1,\lceil N/2\rceil+1)$")

    # Place annotation cleanly in empty white triangle below the red curve
    ax2.annotate("Ratio metric: $84.3\\times$ ($N=20$)\nAngular metric: $72.3\\times$",
                 xy=(19.8, 82.0), xytext=(15.9, 17.5),
                 fontsize=6.6, color=CRIMSON, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.17", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.65),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=0.15"))

    ax2.set_xlim(3.2, 20.8)
    ax2.set_ylim(-4, 96)
    ax2.set_xticks([4, 8, 12, 16, 20])
    ax2.set_xlabel(r"Stories $N$", labelpad=2)
    ax2.set_ylabel(r"Relative-ratio amp.")
    ax2.set_title(r"(b) Two-Mode $k_2$ Estimator Conditioning", loc="left",
                  fontweight="bold", color=NAVY, pad=5)
    ax2.legend(loc="upper left", frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.95, borderpad=0.26, labelspacing=0.20, fontsize=7.0)

    # --- Panel (c) bottom-right: Local First-Order LP Half-Widths ---
    ax3 = fig.add_subplot(gs[1, 1])
    style_axes(ax3)
    sb = data["module2_noisy_modulus_and_conditioning"]["conditioning_study_B_exact_LP_sensitivity"]
    tap12 = [r for r in sb["tapered_base_critical_p_N_1_1"] if r["N"] == 12][0]
    pod12 = [r for r in sb["podium_tower_10_to_1_uniform_load"] if r["N"] == 12][0]
    floors = np.arange(1, 13)
    m4_tap = [tap12["M4_all_floors"][f"M4_j{j}"] for j in floors]
    m4_pod = [pod12["M4_all_floors"][f"M4_j{j}"] for j in floors]

    ax3.semilogy(floors, m4_tap, color=CRIMSON, lw=1.75, marker="o", ms=4.0,
                 label=r"Tapered (base) M4$\{j\}$")
    ax3.axhline(tap12["M3_opp_ends_1N"], color=CRIMSON, lw=1.35, ls="--",
                label=rf"Tapered M3$\{{1,12\}}$ ({tap12['M3_opp_ends_1N']:.2f})")
    ax3.semilogy(floors, m4_pod, color=NAVY, lw=1.75, marker="s", ms=3.8,
                 label=r"Podium–tower M4$\{j\}$")
    ax3.axhline(pod12["M3_opp_ends_1N"], color=TEAL, lw=1.45, ls="--",
                label=rf"Podium M3$\{{1,12\}}$ ({pod12['M3_opp_ends_1N']:.2f})")

    # Put roof callout cleanly in open space on upper-right above curves
    ax3.annotate(r"Roof M4: $66.1$ ($8.37\times$ M3)",
                 xy=(12, m4_tap[-1]), xytext=(8.9, 128.0),
                 fontsize=7.2, color=CRIMSON, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.16", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.65),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85, connectionstyle="arc3,rad=-0.12"))

    ax3.set_xlim(0.6, 12.4)
    ax3.set_ylim(5.5, 190.0)
    ax3.set_xticks(range(1, 13))
    ax3.set_yticks([5, 10, 20, 50, 100])
    ax3.get_yaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax3.set_xlabel(r"Single-sensor M4 floor $j$ ($N=12$)")
    ax3.set_ylabel(r"Local LP half-width")
    ax3.set_title(r"(c) Local First-Order LP Half-Widths ($N=12$)", loc="left",
                  fontweight="bold", color=NAVY, pad=5)
    # Place legend cleanly in upper-left empty zone (j=1..6, y=35..190)
    ax3.legend(loc="upper left", ncol=1, frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.95, borderpad=0.24, labelspacing=0.18, fontsize=6.6)

    save_fig(fig, "fig3_noisy_modulus_and_conditioning")


# =============================================================================
# FIGURE 4: 2D Frame & Viaduct Bridge Pier FE Pushover Validation
# =============================================================================
def make_fig4(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.5, 4.55), gridspec_kw={"wspace": 0.22})

    # --- Panel (a): 2D Steel Moment Frames (4-story & 6-story, SF=1.25) ---
    style_axes(ax1, grid_axis="y")
    f4 = data["module3_frame_FE_pushover_validation"]["4story_2bay"]["heldout_scenarios"]
    f6 = data["module3_frame_FE_pushover_validation"]["6story_1bay"]["heldout_scenarios"]

    frame_items = [
        (f4[0], "4S\nSoft 1", True),
        (f4[1], "4S\nSoft 2", True),
        (f4[2], "4S\nSoft 4", True),
        (f4[3], "4S\nRetro.", True),
        (f6[0], "6S\nSoft 1", False),
        (f6[1], "6S\nSoft 2", False),
        (f6[2], "6S\nSoft 5", False),
    ]

    model_styles_frame = [
        ("M1_full", -0.24, SLATE, 3.6, r"$\mathrm{M1}_{\mathrm{full}}$"),
        ("M4_base_full", -0.08, AMBER, 3.6, r"$\mathrm{M4}_{\mathrm{base}}$ (4S)"),
        ("M1_q2", 0.08, ACCENT, 3.6, r"$\mathrm{M1}_{q=2}$"),
        ("M3_q2", 0.24, TEAL, 4.1, r"$\mathrm{M3}_{q=2}$ (lower)"),
    ]

    xs = np.arange(len(frame_items), dtype=float)
    xs[4:] += 0.35

    plotted_labels = set()
    for idx, (sc, lbl, is4) in enumerate(frame_items):
        x0 = xs[idx]
        ivs = sc["intervals"]
        for mkey, dx, col, lw, mlab in model_styles_frame:
            real_key = ("M3_q2_123" if is4 else "M3_q2_1234") if mkey == "M3_q2" else mkey
            if real_key not in ivs:
                continue
            iv = ivs[real_key]
            lo, hi = iv["sf125_env_lo"], iv["sf125_env_hi"]
            lab = mlab if mlab not in plotted_labels else None
            if lab:
                plotted_labels.add(mlab)
            ax1.plot([x0 + dx, x0 + dx], [lo, hi], color=col, lw=lw, solid_capstyle="round",
                     alpha=0.88, label=lab, zorder=3)
            ax1.plot([x0 + dx - 0.045, x0 + dx + 0.045], [lo, lo], color=col, lw=1.1, zorder=3)
            ax1.plot([x0 + dx - 0.045, x0 + dx + 0.045], [hi, hi], color=col, lw=1.1, zorder=3)

        lam_fe = sc["lam_FE_pushover"]
        ax1.plot([x0 - 0.31, x0 + 0.31], [lam_fe, lam_fe], color="#111827", lw=1.1, ls=":", zorder=4)
        lab_fe = r"FE reference $\lambda_c^{\mathrm{FE}}$" if idx == 0 else None
        ax1.scatter([x0], [lam_fe], s=42, marker="D", facecolor=CRIMSON, edgecolor="#111827",
                    lw=0.8, zorder=6, label=lab_fe)

    ax1.axvline(3.675, color=LIGHT_GRAY, lw=1.1, ls="--")
    ax1.text(1.5, 11.4, "4-Story 2-Bay Frame", ha="center", va="top",
             fontsize=8.2, color=NAVY, fontweight="bold")
    ax1.text(5.35, 11.4, "6-Story 1-Bay Frame", ha="center", va="top",
             fontsize=8.2, color=NAVY, fontweight="bold")

    # Completely unobstructed callout below 4S Soft 2..4 bars
    ax1.annotate("4S Soft 1 endpoint ratio:\n4.84 $\\to$ 2.99 $\\to$ 1.58 ($\\mathrm{M3}_{q=2}$)",
                 xy=(0.24, 2.38), xytext=(1.95, 0.72),
                 fontsize=7.0, color=TEAL, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.22", facecolor="#E8F8F5", edgecolor=TEAL, lw=0.7),
                 arrowprops=dict(arrowstyle="->", color=TEAL, lw=0.95, connectionstyle="arc3,rad=-0.16"))

    ax1.set_yscale("log")
    ax1.set_xlim(-0.55, xs[-1] + 0.55)
    ax1.set_ylim(0.55, 13.0)
    ax1.set_yticks([0.6, 1, 2, 4, 8, 12])
    ax1.get_yaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax1.set_xticks(xs)
    ax1.set_xticklabels([it[1] for it in frame_items], fontsize=7.8)
    ax1.set_ylabel(r"Collapse load factor $\lambda_c$ (log scale, $\mathrm{SF}=1.25$)")
    ax1.set_title("(a) Synthetic 2D Steel Frame Pushover Envelopes", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax1.legend(loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=3,
               frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.96, borderpad=0.32, columnspacing=0.85, labelspacing=0.25, fontsize=7.1)

    # --- Panel (b): 2D Viaduct Bridge Piers with EPP Scour Springs (SF=1.25) ---
    style_axes(ax2, grid_axis="y")
    b4 = data["module4_bridge_FE_pushover_validation"]["4tier_viaduct_pier"]["heldout_scenarios"]
    b6 = data["module4_bridge_FE_pushover_validation"]["6tier_viaduct_pier"]["heldout_scenarios"]

    bridge_items = [
        (b4[0], "4T\nScour*", True),
        (b4[1], "4T\nDebris*", True),
        (b4[2], "4T\nCorr.", True),
        (b4[3], "4T\nRetro.", True),
        (b6[0], "6T\nScour", False),
        (b6[1], "6T\nDebris*", False),
        (b6[2], "6T\nCorr.", False),
    ]

    model_styles_bridge = [
        ("M1_full", -0.24, SLATE, 3.6, r"$\mathrm{M1}_{\mathrm{full}}$"),
        ("M2_cap_full", -0.08, AMBER, 3.8, r"$\mathrm{M2}_{\mathrm{cap}}$ (4T)"),
        ("M1_q2", 0.08, ACCENT, 3.6, r"$\mathrm{M1}_{q=2}$"),
        ("M3_q2", 0.24, TEAL, 4.0, r"$\mathrm{M3}_{q=2}$ (lower)"),
    ]

    xs2 = np.arange(len(bridge_items), dtype=float)
    xs2[4:] += 0.35

    plotted_b = set()
    for idx, (sc, lbl, is4) in enumerate(bridge_items):
        x0 = xs2[idx]
        ivs = sc["intervals"]
        for mkey, dx, col, lw, mlab in model_styles_bridge:
            real_key = ("M3_q2_123" if is4 else "M3_q2_1234") if mkey == "M3_q2" else mkey
            if real_key not in ivs:
                continue
            iv = ivs[real_key]
            lo, hi = iv["sf125_env_lo"], iv["sf125_env_hi"]
            lab = mlab if mlab not in plotted_b else None
            if lab:
                plotted_b.add(mlab)
            ax2.plot([x0 + dx, x0 + dx], [lo, hi], color=col, lw=lw, solid_capstyle="round",
                     alpha=0.88, label=lab, zorder=3)
            ax2.plot([x0 + dx - 0.045, x0 + dx + 0.045], [lo, lo], color=col, lw=1.1, zorder=3)
            ax2.plot([x0 + dx - 0.045, x0 + dx + 0.045], [hi, hi], color=col, lw=1.1, zorder=3)

        lam_fe = sc["lam_FE_pushover"]
        is_prem = ivs["M1_full"]["sf125_componentwise_margin_ok"]
        ax2.plot([x0 - 0.31, x0 + 0.31], [lam_fe, lam_fe], color="#111827", lw=1.1, ls=":", zorder=4)
        fc_fe = CRIMSON if is_prem else "white"
        lab_fe = None
        if idx == 2:
            lab_fe = r"FE ref. (within margin)"
        elif idx == 0:
            lab_fe = r"FE ref. (exceeds margin*)"
        ax2.scatter([x0], [lam_fe], s=44, marker="D", facecolor=fc_fe,
                    edgecolor=CRIMSON if not is_prem else "#111827",
                    lw=1.3 if not is_prem else 0.8, zorder=6, label=lab_fe)

    ax2.axvline(3.675, color=LIGHT_GRAY, lw=1.1, ls="--")
    ax2.text(1.5, 56.0, "4-Tier Viaduct Pier", ha="center", va="top",
             fontsize=8.2, color=NAVY, fontweight="bold")
    ax2.text(5.35, 56.0, "6-Tier Viaduct Pier", ha="center", va="top",
             fontsize=8.2, color=NAVY, fontweight="bold")

    # Clean non-overlapping callouts
    ax2.annotate("5 m scour: lateral foundation\nsliding ($\\Delta_{\\mathrm{cap}}=0.438$*)",
                 xy=(0.0, b4[0]["lam_FE_pushover"]), xytext=(1.55, 25.5),
                 fontsize=7.0, color=CRIMSON, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.20", facecolor="#FDEDEC", edgecolor=CRIMSON, lw=0.7),
                 arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95, connectionstyle="arc3,rad=0.18"))
    ax2.annotate(r"$\mathrm{M2}_{\mathrm{cap}}$ gain: 1.93–2.56$\times$",
                 xy=(2.92, 1.62), xytext=(2.20, 0.90),
                 fontsize=7.1, color=AMBER, fontweight="bold", ha="center",
                 bbox=dict(boxstyle="round,pad=0.20", facecolor="#FEF9E7", edgecolor=AMBER, lw=0.7),
                 arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.9, connectionstyle="arc3,rad=-0.12"))

    ax2.set_yscale("log")
    ax2.set_xlim(-0.55, xs2[-1] + 0.55)
    ax2.set_ylim(0.70, 68.0)
    ax2.set_yticks([1, 2, 5, 10, 20, 50])
    ax2.get_yaxis().set_major_formatter(matplotlib.ticker.ScalarFormatter())
    ax2.set_xticks(xs2)
    ax2.set_xticklabels([it[1] for it in bridge_items], fontsize=7.8)
    ax2.set_ylabel(r"Collapse load factor $\lambda_c$ (log scale, $\mathrm{SF}=1.25$)")
    ax2.set_title("(b) Synthetic 2D Viaduct Pier Pushover Envelopes", loc="left",
                  fontweight="bold", color=NAVY, pad=6)
    ax2.legend(loc="upper center", bbox_to_anchor=(0.5, -0.14), ncol=3,
               frameon=True, facecolor="white", edgecolor=LIGHT_GRAY,
               framealpha=0.96, borderpad=0.30, columnspacing=0.65, labelspacing=0.25, fontsize=6.9)

    save_fig(fig, "fig4_fe_frame_and_bridge_validation")


def main():
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    make_fig1(data)
    make_fig2(data)
    make_fig3(data)
    make_fig4(data)
    print("All 4 vector SVG figures regenerated cleanly!")


if __name__ == "__main__":
    main()
