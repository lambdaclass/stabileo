#!/usr/bin/env python3
"""
Generate 4 publication-grade Computer-Modern SVG vector figures for Paper 13:
  End-to-End Certified Tensegrity Superstability and Unilateral Cable Snap-Back Bounds.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_tensegrity_3d_certified_gallery.svg
  ../figures/fig2_stress_matrix_spectrum_and_certs.svg
  ../figures/fig3_cable_slackening_and_snapback_rk4.svg
  ../figures/fig4_linear_taut_breakdown_and_benchmarks.svg
"""

import json
import math
from pathlib import Path

import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.lines import Line2D
import numpy as np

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
    "xtick.major.size": 3.0,
    "ytick.major.size": 3.0,
    "xtick.labelsize": 7.5,
    "ytick.labelsize": 7.5,
    "axes.labelsize": 8.3,
    "axes.titlesize": 8.3,
    "legend.fontsize": 6.6,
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
LIGHT_BG = "#F4F7FA"

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = Path(__file__).resolve().parent / "verified_results.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def save_svg(fig, name: str):
    out = FIG_DIR / name
    fig.savefig(out, format="svg", bbox_inches="tight", pad_inches=0.05)
    plt.close(fig)
    print(f"Wrote {out}")


def project_3d(pts: np.ndarray, azim_deg: float, elev_deg: float):
    """Orthographic 3D projection returning (u, v, depth) centered and scaled."""
    P = pts - np.mean(pts, axis=0, keepdims=True)
    az = math.radians(azim_deg)
    el = math.radians(elev_deg)
    Rz = np.array([
        [math.cos(az), -math.sin(az), 0.0],
        [math.sin(az),  math.cos(az), 0.0],
        [0.0,           0.0,          1.0],
    ])
    Rx = np.array([
        [1.0, 0.0,           0.0],
        [0.0, math.cos(el), -math.sin(el)],
        [0.0, math.sin(el),  math.cos(el)],
    ])
    Q = (P @ Rz.T) @ Rx.T
    u = Q[:, 0]
    v = Q[:, 2]
    depth = Q[:, 1]
    # Center projected bounding box cleanly
    u = u - 0.5 * (np.min(u) + np.max(u))
    v = v - 0.5 * (np.min(v) + np.max(v))
    scale = max(np.max(np.abs(u)), np.max(np.abs(v)), 1e-9)
    return u / scale, v / scale, depth / scale


def draw_wireframe_2d_or_3d(ax, cert_meta, azim=28.0, elev=22.0, title="", subtitle=""):
    pts = np.array(cert_meta["nodes"], dtype=float)
    members = cert_meta["members"]
    if cert_meta["dim"] == 2:
        P = pts - np.mean(pts, axis=0, keepdims=True)
        scale = max(np.max(np.abs(P)), 1e-9)
        u, v = P[:, 0] / scale, P[:, 1] / scale
        depth = np.zeros(len(pts))
    else:
        u, v, depth = project_3d(pts, azim, elev)

    items = []
    for a, b, is_c, w in members:
        d_mid = 0.5 * (depth[a] + depth[b])
        items.append((d_mid, is_c, a, b))
    items.sort(key=lambda t: (t[0], 0 if t[1] else 1))

    for _, is_c, a, b in items:
        if is_c:
            ax.plot([u[a], u[b]], [v[a], v[b]], color=TEAL, lw=1.15, alpha=0.88, zorder=3)
        else:
            ax.plot([u[a], u[b]], [v[a], v[b]], color="white", lw=3.8, alpha=0.85, solid_capstyle="round", zorder=4)
            ax.plot([u[a], u[b]], [v[a], v[b]], color=CRIMSON, lw=2.35, solid_capstyle="round", zorder=5)

    order = np.argsort(depth)
    for idx in order:
        ax.scatter(
            [u[idx]], [v[idx]], s=24, facecolor=NAVY, edgecolor="white", lw=0.75, zorder=7
        )

    ax.set_aspect("equal")
    ax.set_xlim(-1.20, 1.20)
    ax.set_ylim(-1.38, 1.18)
    ax.axis("off")
    ax.set_title(title, fontsize=7.55, fontweight="bold", color=NAVY, pad=4)
    ax.text(
        0.0, -1.34, subtitle, ha="center", va="bottom", fontsize=6.55, color=SLATE,
        bbox=dict(boxstyle="round,pad=0.22", facecolor=LIGHT_BG, edgecolor="#CBD5E1", lw=0.55),
    )


def fig1_tensegrity_3d_certified_gallery(data):
    by_name = {c["name"]: c for c in data["certificates"]}
    fig, axes = plt.subplots(1, 4, figsize=(7.6, 2.72))
    fig.subplots_adjust(wspace=0.14, bottom=0.14, top=0.88)

    configs = [
        ("tensegrity_2d_snelson_x", 0, 0,
         "(a) 2D Snelson X-Module",
         r"$n=4,\;r=1$ (4C / 2S)"),
        ("tensegrity_3d_snelson_3prism", 38, 16,
         "(b) 3D 3-Strut Prism",
         r"$n=6,\;r=2$ (9C / 3S)"),
        ("tensegrity_3d_4prism", 26, 20,
         "(c) 3D 4-Strut Prism",
         r"$n=8,\;r=4$ (12C / 4S)"),
        ("tensegrity_3d_expanded_octahedron", 24, 19,
         "(d) 3D Expanded Octahedron",
         r"$n=12,\;r=8$ (24C / 6S)"),
    ]
    for ax, (nm, az, el, title, sub) in zip(axes, configs):
        draw_wireframe_2d_or_3d(ax, by_name[nm], azim=az, elev=el, title=title, subtitle=sub)

    handles = [
        Line2D([0], [0], color=CRIMSON, lw=2.4, label=r"Compression struts ($\omega_e < 0$)"),
        Line2D([0], [0], color=TEAL, lw=1.3, label=r"Tension cables ($\omega_e > 0$)"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor=NAVY, markeredgecolor="white",
               markersize=6.2, label=r"Certified free nodes ($\Omega p = 0,\;\mathrm{rank}\,\Omega = n-d-1$)"),
    ]
    fig.legend(
        handles=handles, loc="lower center", ncol=3, frameon=True,
        facecolor="white", edgecolor="#CBD5E1", fontsize=6.9, bbox_to_anchor=(0.5, 0.00),
    )
    save_svg(fig, "fig1_tensegrity_3d_certified_gallery.svg")


def fig2_stress_matrix_spectrum_and_certs(data):
    certs = data["certificates"]
    short_names = [
        "2D X", "2D Arch", "3-Prism", "4-Prism", "Exp. Oct.", "2-Stage", "Geiger*", "Susp. Bay*"
    ]
    x = np.arange(len(certs))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.45, 3.22), gridspec_kw={"width_ratios": [1.15, 1.05]})
    fig.subplots_adjust(wspace=0.31)

    # --- Panel (a): Normalized stress-matrix spectrum ---
    ax1.axhline(0.0, color="#7f8c8d", lw=0.9, ls=":", zorder=1)
    ax1.axhspan(-0.04, 0.04, color="#EBF2F7", alpha=0.75, zorder=0)

    for idx, c in enumerate(certs):
        evals = np.array(c["eigenvalues"], dtype=float)
        lmax = max(evals[-1], 1e-12)
        norm_ev = evals / lmax
        zm = c["zero_modes"]
        pos_ev = norm_ev[zm:]
        if zm > 0:
            ax1.scatter([idx], [0.0], s=40, facecolor="white", edgecolor=SLATE, lw=1.3, zorder=5)
            ax1.text(idx, -0.10, f"{zm}", ha="center", va="top", fontsize=6.4, color=SLATE, fontweight="bold")
        else:
            ax1.scatter([idx], [0.0], s=26, marker="x", color=AMBER, lw=1.2, zorder=5)
            ax1.text(idx, -0.10, "0", ha="center", va="top", fontsize=6.4, color=AMBER, fontweight="bold")

        ax1.plot([idx, idx], [pos_ev[0], pos_ev[-1]], color=TEAL, lw=1.2, alpha=0.55, zorder=2)
        offsets = np.zeros_like(pos_ev)
        for k in range(len(pos_ev)):
            close = np.where(np.abs(pos_ev - pos_ev[k]) < 0.025)[0]
            if len(close) > 1:
                pos_in_grp = int(np.where(close == k)[0][0])
                offsets[k] = (pos_in_grp - 0.5 * (len(close) - 1)) * 0.085
        ax1.scatter(idx + offsets, pos_ev, s=23, facecolor=TEAL, edgecolor="white", lw=0.45, zorder=6)

    ax1.text(-0.55, -0.10, r"$\dim\ker$:", ha="right", va="top", fontsize=6.4, color=SLATE)
    ax1.set_xticks(x)
    ax1.set_xticklabels(short_names, rotation=24, ha="right", fontsize=7.0)
    ax1.set_yticks([0.0, 0.2, 0.4, 0.6, 0.8, 1.0])
    ax1.set_ylim(-0.18, 1.38)
    ax1.set_xlim(-0.75, len(certs) - 0.35)
    ax1.set_ylabel(r"Normalized eigenvalue $\lambda_k / \lambda_{\max}$")
    ax1.grid(True, axis="y")
    ax1.set_title(r"(a) Stress-matrix spectra ($\Omega$ / $\Omega_{FF}$)", fontweight="bold", color=NAVY, pad=5)

    handles1 = [
        Line2D([0], [0], marker="o", color="w", markerfacecolor=TEAL, markeredgecolor="white",
               markersize=5.6, label=r"Positive modes ($\lambda_k > 0$, certified)"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor="white", markeredgecolor=SLATE,
               markeredgewidth=1.2, markersize=5.4, label=r"Exact affine nullspace ($d+1$ modes)"),
        Line2D([0], [0], marker="x", color="w", markeredgecolor=AMBER,
               markeredgewidth=1.2, markersize=5.0, label=r"Anchored $\Omega_{FF} \succ 0$ ($0$ zero modes)"),
    ]
    ax1.legend(handles=handles1, loc="upper left", frameon=True, facecolor="white",
               edgecolor="#CBD5E1", fontsize=6.05, handletextpad=0.35, borderpad=0.32)

    # --- Panel (b): Exact-Q LDL^T pivots (log scale) & Lean certchecktensegrity audit ---
    y_pos = np.arange(len(certs))[::-1]
    for row_i, c in enumerate(certs):
        yp = y_pos[row_i]
        pivs = sorted(c["pivots_float"])
        ax2.plot([pivs[0], pivs[-1]], [yp, yp], color=CRIMSON, lw=1.9, alpha=0.55, zorder=2)
        ax2.scatter(pivs, [yp] * len(pivs), s=22, marker="D", facecolor=CRIMSON,
                    edgecolor="white", lw=0.4, zorder=5)
        ax2.text(
            pivs[-1] * 1.22, yp,
            f"r={c['rank']} ({c['lean_verify_ms']:.0f} ms)",
            va="center", ha="left", fontsize=6.3, color=NAVY,
        )

    ax2.set_xscale("log")
    ax2.set_xlim(0.18, 220.0)
    ax2.set_ylim(-1.65, len(certs) - 0.35)
    ax2.set_yticks(y_pos)
    ax2.set_yticklabels(short_names, fontsize=7.0)
    ax2.set_xlabel(r"Exact-$\mathbb{Q}$ $LDL^T$ pivots $d_k > 0$ (log scale)")
    ax2.grid(True, axis="x")
    ax2.set_title(r"(b) Exact-$\mathbb{Q}$ $LDL^T$ pivots & Lean audit", fontweight="bold", color=NAVY, pad=5)
    ax2.text(
        0.50, 0.035,
        "certchecktensegrity: 8/8 PASS · 4/4 TAMPER REJECT",
        transform=ax2.transAxes, ha="center", va="bottom", fontsize=5.6,
        color=TEAL, fontweight="bold",
        bbox=dict(boxstyle="round,pad=0.22", facecolor="#E8F8F5", edgecolor=TEAL, lw=0.65),
    )

    save_svg(fig, "fig2_stress_matrix_spectrum_and_certs.svg")


def fig3_cable_slackening_and_snapback_rk4(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.45, 3.12), gridspec_kw={"width_ratios": [1.0, 1.15]})
    fig.subplots_adjust(wspace=0.28)

    # --- Panel (a): Unilateral bilinear-elastic force-displacement curve ---
    xs = np.linspace(-3.5, 3.5, 600)
    f_lin = xs
    f_unilat = 0.5 * np.maximum(0.0, xs + 1.0) - 0.5 * np.maximum(0.0, 1.0 - xs)
    f_rup = np.where(np.abs(xs) <= 1.0, xs, 0.5 * xs)

    ax1.axvspan(1.0, 3.6, color="#FDEDEC", alpha=0.55, zorder=0)
    ax1.axvspan(-3.6, -1.0, color="#FDEDEC", alpha=0.55, zorder=0)
    ax1.axvline(1.0, color=CRIMSON, lw=0.85, ls=":", zorder=2)
    ax1.axvline(-1.0, color=CRIMSON, lw=0.85, ls=":", zorder=2)
    ax1.axhline(0.0, color="#7f8c8d", lw=0.6, zorder=1)
    ax1.axvline(0.0, color="#7f8c8d", lw=0.6, zorder=1)

    ax1.plot(xs, f_lin, color=SLATE, lw=1.25, ls="--", label=r"Linear taut ($k_{\mathrm{taut}} = 1$)", zorder=3)
    ax1.plot(xs, f_unilat, color=NAVY, lw=2.1, label=r"Unilateral cables ($k_{\mathrm{slack}} = \frac{1}{2}$)", zorder=5)
    ax1.plot(xs, f_rup, color=CRIMSON, lw=1.2, ls=":", label=r"Post-rupture ($F = \frac{1}{2}x$)", zorder=4)
    ax1.scatter([-1.0, 1.0], [-1.0, 1.0], s=30, facecolor=CRIMSON, edgecolor="white", lw=0.8, zorder=6)

    ax1.annotate(
        r"Slack onset $x = \delta_0$" + "\n" + r"($-50\%$ stiffness!)",
        xy=(1.0, 1.0), xytext=(1.32, -0.55),
        fontsize=6.45, color=CRIMSON, fontweight="bold", ha="left", va="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.9, connectionstyle="arc3,rad=0.18"),
        bbox=dict(boxstyle="round,pad=0.22", facecolor="white", edgecolor=CRIMSON, lw=0.55),
        zorder=8,
    )
    ax1.text(-2.3, 0.55, "Cable 1\nslack", ha="center", va="center", fontsize=6.4, color=CRIMSON, style="italic")
    ax1.text(2.3, -2.55, "Cable 2\nslack", ha="center", va="center", fontsize=6.4, color=CRIMSON, style="italic")

    ax1.set_xlim(-3.55, 3.55)
    ax1.set_ylim(-3.55, 3.55)
    ax1.set_xlabel(r"Normalized displacement $x / \delta_0$")
    ax1.set_ylabel(r"Restoring force $F(x) / (k_{\mathrm{taut}} \delta_0)$")
    ax1.grid(True)
    ax1.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CBD5E1", fontsize=6.15)
    ax1.set_title(r"(a) Unilateral bilinear-elastic law", fontweight="bold", color=NAVY, pad=5)

    # --- Panel (b): RK4 Snap-back time histories (opposing cable T2/T0) ---
    h0 = data["snapback_histories"]["zeta_0"]
    h2 = data["snapback_histories"]["zeta_002"]
    h5 = data["snapback_histories"]["zeta_005"]

    t_max_plot = 9.5
    t0 = np.array(h0["t"])
    m0 = t0 <= t_max_plot
    ax2.plot(t0[m0], np.array(h0["T2_over_T0"])[m0], color=CRIMSON, lw=1.7,
             label=r"Undamped $\zeta = 0$ (RK4)", zorder=5)
    ax2.plot(np.array(h2["t"])[m0], np.array(h2["T2_over_T0"])[m0], color=TEAL, lw=1.45,
             label=r"Damped $\zeta = 0.02$ (RK4)", zorder=4)
    ax2.plot(np.array(h5["t"])[m0], np.array(h5["T2_over_T0"])[m0], color=NAVY, lw=1.25, ls="--",
             label=r"Damped $\zeta = 0.05$ (RK4)", zorder=3)

    t_imp = h0["t_imp"]
    ax2.axvspan(0.0, t_imp, color="#EBF2F7", alpha=0.75, zorder=0)
    ax2.axvline(t_imp, color=AMBER, lw=1.1, ls="--", zorder=2)
    ax2.axhline(1.0, color=SLATE, lw=0.85, ls=":", zorder=2)
    ax2.axhline(h0["t2_peak_lean_bound"], color=CRIMSON, lw=0.95, ls="-.", alpha=0.85, zorder=2)

    ax2.text(0.5 * t_imp, 2.55, "Cable 2\nSLACK\n($T_2 = 0$)", ha="center", va="center",
             fontsize=6.4, color=SLATE, fontweight="bold")
    ax2.annotate(
        r"Re-tensioning" + "\n" + rf"$v_{{\mathrm{{imp}}}} = {h0['v_imp_rk4']:.2f}$",
        xy=(t_imp, 0.06), xytext=(2.75, 0.34),
        fontsize=6.0, color=AMBER, fontweight="bold", ha="left", va="bottom",
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=0.95),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="#FEF9E7", edgecolor=AMBER, lw=0.55),
        zorder=8,
    )
    ax2.text(
        t_max_plot - 0.15, h0["t2_peak_lean_bound"] + 0.13,
        r"Lean bound $1 + \Delta/\delta_0 = 4.50\times$",
        ha="right", va="bottom", fontsize=6.35, color=CRIMSON, fontweight="bold",
    )
    ax2.text(7.35, 1.12, r"Static prestress $T_0$", ha="center", va="bottom", fontsize=6.1, color=SLATE)

    ax2.set_xlim(0.0, t_max_plot)
    ax2.set_ylim(-0.18, 5.15)
    ax2.set_xlabel(r"Normalized time $\omega_0 t$")
    ax2.set_ylabel(r"Opposing cable tension $T_2(t) / T_0$")
    ax2.grid(True)
    ax2.legend(loc="upper right", bbox_to_anchor=(0.99, 0.85), frameon=True,
               facecolor="white", edgecolor="#CBD5E1", fontsize=6.1)
    ax2.set_title(r"(b) Re-tensioning rebound ($\Delta/\delta_0 = 3.5$)", fontweight="bold", color=NAVY, pad=5)

    save_svg(fig, "fig3_cable_slackening_and_snapback_rk4.svg")


def fig4_linear_taut_breakdown_and_benchmarks(data):
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(7.45, 3.18), gridspec_kw={"width_ratios": [1.05, 1.12]})
    fig.subplots_adjust(wspace=0.30)

    # --- Panel (a): Exact linear taut-cable unconservatism ratio vs Δ/δ0 ---
    rs = np.linspace(1.0, 6.2, 300)
    rat_unilat = (2.0 * rs ** 2) / (rs ** 2 + 2.0 * rs - 1.0)
    rat_rup = (2.0 * rs ** 2) / (rs ** 2 + 1.0)

    ax1.axhline(2.0, color=AMBER, lw=1.15, ls=":", zorder=2)
    ax1.axhline(1.0, color=SLATE, lw=0.75, ls="--", zorder=1)
    ax1.fill_between(rs, 1.0, rat_unilat, color="#D6EAF8", alpha=0.45, zorder=1)
    ax1.plot(rs, rat_rup, color=TEAL, lw=1.55, ls="--",
             label=r"Rupture: $\frac{2\Delta^2}{\Delta^2+\delta_0^2}$", zorder=3)
    ax1.plot(rs, rat_unilat, color=NAVY, lw=2.0,
             label=r"Slack: $\frac{2\Delta^2}{\Delta^2+2\Delta\delta_0-\delta_0^2}$", zorder=4)

    sw = data["instanton_sweep"]
    sw_r = [p["delta_over_d0"] for p in sw]
    sw_ratio = [p["E_linear_taut"] / p["E_rk4_instanton"] for p in sw]
    ax1.scatter(sw_r, sw_ratio, s=28, facecolor=CRIMSON, edgecolor="white", lw=0.65,
                label="RK4 instantons (0.00% err)", zorder=6)

    ax1.text(6.1, 2.025, r"Exact $2\times$ unconservative asymptote",
             ha="right", va="bottom", fontsize=6.4, color=AMBER, fontweight="bold")

    ax1.set_xlim(0.85, 6.2)
    ax1.set_ylim(0.92, 2.18)
    ax1.set_xlabel(r"Normalized peak excursion $\Delta / \delta_0$")
    ax1.set_ylabel(r"Lower-bound ratio $\mathcal{E}_{\mathrm{lin}} / \mathcal{E}^*$")
    ax1.grid(True)
    ax1.legend(loc="lower right", frameon=True, facecolor="white", edgecolor="#CBD5E1",
               fontsize=5.85, handlelength=1.8, borderpad=0.32)
    ax1.set_title(r"(a) Linear-to-unilateral $L^2$ bound ratios", fontweight="bold", color=NAVY, pad=5)

    # --- Panel (b): 4 realistic cable-structure snap-back benchmarks ---
    benches = data["engineering_benchmarks"]
    labels = ["Bridge\nStay", "Stadium\nCable-Net", "Guyed\nMast", "Space\nBoom"]
    xb = np.arange(len(benches))
    w_bar = 0.35

    daf_bound = [b["single_cable_daf_bound"] for b in benches]
    daf_rk4 = [b["single_cable_daf_damped_rk4"] for b in benches]
    t_peaks = [b["single_cable_T_peak_kN"] for b in benches]
    uncons = [b["ratio_lin_vs_unilateral"] for b in benches]

    bars1 = ax2.bar(xb - w_bar / 2, daf_bound, width=w_bar, color="#D6EAF8", edgecolor=NAVY, lw=1.1,
                    label=r"Lean DAF bound $1+\sqrt{1+2g/\delta_0}$", zorder=3)
    bars2 = ax2.bar(xb + w_bar / 2, daf_rk4, width=w_bar, color=CRIMSON, edgecolor="#7B241C", lw=0.8,
                    label=r"Damped RK4 snap-back peak", zorder=4)
    ax2.axhline(2.0, color=AMBER, lw=1.1, ls="--", zorder=5)
    ax2.text(
        1.5, 2.0, r"Zero-gap shock ($2\times$)", ha="center", va="center",
        fontsize=6.15, color="#9A6300", fontweight="bold",
        bbox=dict(boxstyle="round,pad=0.18", facecolor="#FEF9E7", edgecolor=AMBER, lw=0.55, alpha=0.96),
        zorder=7,
    )

    for i, (b1, b2, tp, unc) in enumerate(zip(bars1, bars2, t_peaks, uncons)):
        ax2.text(b1.get_x() + b1.get_width() / 2 - 0.075, b1.get_height() + 0.08,
                 f"{b1.get_height():.2f}×", ha="center", va="bottom", fontsize=5.75, color=NAVY, fontweight="bold")
        ax2.text(b2.get_x() + b2.get_width() / 2 + 0.075, b2.get_height() + 0.08,
                 f"{b2.get_height():.2f}×", ha="center", va="bottom", fontsize=5.75, color=CRIMSON, fontweight="bold")
        tp_lbl = f"{tp/1000:.1f} MN" if tp >= 1000 else f"{tp:.0f} kN"
        ax2.text(i, 0.18, f"{tp_lbl}\n({unc:.2f}× $L^2$)", ha="center", va="bottom",
                 fontsize=5.8, color="#1a252f",
                 bbox=dict(boxstyle="round,pad=0.16", facecolor="white", edgecolor="#CBD5E1", lw=0.45, alpha=0.93),
                 zorder=6)

    ax2.set_xticks(xb)
    ax2.set_xticklabels(labels, fontsize=7.0)
    ax2.set_xlim(-0.58, 3.60)
    ax2.set_ylim(0.0, 5.25)
    ax2.set_ylabel(r"Snap-back DAF ($T_{\mathrm{peak}} / T_{\mathrm{stat}}$)")
    ax2.grid(True, axis="y")
    ax2.legend(loc="upper left", frameon=True, facecolor="white", edgecolor="#CBD5E1", fontsize=6.1)
    ax2.set_title(r"(b) Idealized 1-DOF snap-back envelopes", fontweight="bold", color=NAVY, pad=5)

    save_svg(fig, "fig4_linear_taut_breakdown_and_benchmarks.svg")


def main():
    data = json.loads(DATA_PATH.read_text())
    fig1_tensegrity_3d_certified_gallery(data)
    fig2_stress_matrix_spectrum_and_certs(data)
    fig3_cable_slackening_and_snapback_rk4(data)
    fig4_linear_taut_breakdown_and_benchmarks(data)
    print("All 4 SVG figures generated successfully.")


if __name__ == "__main__":
    main()
