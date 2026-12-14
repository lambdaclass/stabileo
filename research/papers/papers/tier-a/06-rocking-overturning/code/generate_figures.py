#!/usr/bin/env python3
"""
Generate crisp publication-grade SVG vector figures for Paper 2:
  Minimum Arias Intensity for Overturning a Slender Rocking Block:
  A Restitution Threshold and a Weak-Loss Limit.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_rocking_phase_and_bounds.svg
  ../figures/fig2_optimal_rocking_waveforms.svg
  ../figures/fig3_real_structures_arias.svg
"""

import json
import math
import sys
from pathlib import Path
import numpy as np
import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.patches import Polygon
from matplotlib.gridspec import GridSpec, GridSpecFromSubplotSpec

CODE_DIR = Path(__file__).resolve().parent
sys.path.insert(0, str(CODE_DIR))
import verify_rocking as vr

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
    "axes.titlesize": 8.5,
    "legend.fontsize": 6.8,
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

ROOT = CODE_DIR.parent
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def draw_rocking_schematic_inset(ax_in):
    ax_in.set_xlim(-1.05, 1.32)
    ax_in.set_ylim(-0.36, 1.62)
    ax_in.set_aspect("equal")
    ax_in.axis("off")

    ax_in.plot([-0.82, 1.18], [0.0, 0.0], color="#2c3e50", lw=1.1, zorder=3)
    for hx in np.linspace(-0.76, 1.12, 12):
        ax_in.plot([hx, hx - 0.09], [0.0, -0.11], color="#7f8c8d", lw=0.55)

    ox, oy = 0.36, 0.0
    w, h = 0.42, 1.15
    th = 0.27
    corners_loc = np.array([[-w, 0.0], [0.0, 0.0], [0.0, h], [-w, h]])
    c, s = math.cos(th), math.sin(th)
    rot = np.array([[c, s], [-s, c]])
    pts = corners_loc @ rot.T + np.array([ox, oy])

    ax_in.add_patch(Polygon(pts, closed=True, facecolor="#EBF0F5", edgecolor=NAVY, lw=1.05, zorder=4))
    cg = pts.mean(axis=0)
    ax_in.scatter([cg[0]], [cg[1]], s=12, color=NAVY, zorder=6)
    ax_in.plot([ox, cg[0]], [oy, cg[1]], color=SLATE, ls="--", lw=0.7, zorder=5)
    ax_in.plot([ox, ox], [oy, 1.34], color=SLATE, ls=":", lw=0.65, zorder=2)

    ax_in.scatter([ox], [oy], s=16, color=CRIMSON, zorder=7)
    ax_in.text(ox + 0.07, -0.17, r"$O$", color=CRIMSON, fontsize=7.0, fontweight="bold")
    ax_in.text(cg[0] - 0.16, cg[1] + 0.04, r"$G$", color=NAVY, fontsize=6.8, fontweight="bold")
    ax_in.text(ox + 0.26, 0.88, r"$\theta$", color=NAVY, fontsize=7.4)
    ax_in.text(-1.00, 1.54, r"$\alpha = \arctan\frac{b}{h}$" + "\n" + r"$\dot{\phi}^+ = r\,\dot{\phi}^-$",
               fontsize=5.9, color="#1a252f", va="top")
    ax_in.annotate("", xy=(0.18, -0.22), xytext=(-0.45, -0.22),
                   arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.95))
    ax_in.text(-0.14, -0.28, r"$a_g(t)$", color=CRIMSON, fontsize=6.6, ha="center", va="top")


# ---------------------------------------------------------------------------
# FIGURE 1: Restitution Threshold + Certified Brackets (a) & Weak-Loss Limit (b)
# ---------------------------------------------------------------------------
def make_fig1(data, nl_data, cert_data):
    fig, (ax0, ax1) = plt.subplots(1, 2, figsize=(7.0, 2.88), gridspec_kw={"wspace": 0.34})

    C_lim = cert_data["C_lim"]["C_lim_float"]
    br = cert_data["table1_certified_brackets"]
    rs_tab = np.array([float(b["r_display"]) for b in br])
    L_quad_tab = np.array([float(b["L_cert_pub"]) for b in br])
    U_feas_tab = np.array([float(b["U_feas_pub"]) for b in br])

    rs_fine = np.linspace(0.25, 0.999, 300)
    L_lin_fine = np.array([vr.linear_floor(r) for r in rs_fine])

    # --- Panel (a): E*(r) certified brackets vs r ---
    ax0.axvspan(0.25, 0.50, color=NAVY, alpha=0.055, zorder=0)
    ax0.axvspan(0.50, 1.00, color=TEAL, alpha=0.055, zorder=0)
    ax0.axvline(0.50, color=AMBER, ls="--", lw=1.05, zorder=2)

    ax0.plot([0.25, 0.50], [2.0, 2.0], color=NAVY, lw=2.1, zorder=6)
    ax0.scatter([0.50], [2.0], s=26, color=AMBER, edgecolor="#7E5109", lw=0.8, zorder=7)

    r_br = np.concatenate([[0.50], rs_tab[rs_tab >= 0.60], [1.0]])
    L_br = np.concatenate([[2.0], L_quad_tab[rs_tab >= 0.60], [0.0]])
    U_br = np.concatenate([[2.0], U_feas_tab[rs_tab >= 0.60], [0.0]])
    ax0.fill_between(r_br, L_br, U_br, color=TEAL, alpha=0.22, label=r"Bracket $[L_{\mathrm{quad}}, U_{\mathrm{feas}}]$", zorder=3)
    ax0.plot(r_br, L_br, color=NAVY, lw=1.55, marker="o", ms=3.0, markevery=range(1, len(r_br)-1),
             label=r"Quad. floor $L_{\mathrm{quad}}$", zorder=5)
    ax0.plot(r_br, U_br, color=TEAL, lw=1.45, ls="-", marker="^", ms=3.1, markevery=range(1, len(r_br)-1),
             label=r"Feasible upper $U_{\mathrm{feas}}$", zorder=5)
    ax0.plot(rs_fine, L_lin_fine, color=SLATE, ls="--", lw=1.1, label=r"Linear floor $L_{\mathrm{lin}}$", zorder=4)

    r_tan = np.linspace(0.62, 1.0, 60)
    ax0.plot(r_tan, C_lim * (1.0 - r_tan), color=AMBER, ls=":", lw=1.25, label=r"$C_{\lim}(1-r)$", zorder=4)

    dj = data["dejong_comparison"]
    r_dj = np.array([d["r"] for d in dj])
    E_dj = np.array([d["E_bang_bang"] for d in dj])
    ax0.plot(r_dj, E_dj, color=CRIMSON, ls="-.", lw=1.35, marker="s", ms=3.0,
             label=r"DeJong (2012) bang-bang", zorder=5)

    ax0.text(0.382, 2.13, r"$\mathcal{E}^*(r) \equiv 2$" + "\n(0-impact)", fontsize=6.5, color=NAVY, ha="center", fontweight="bold")
    ax0.text(0.514, 0.22, r"$r_c = 1/2$", fontsize=7.1, color="#9A6008", rotation=90, va="bottom", fontweight="bold")

    ax_in = ax0.inset_axes([0.02, 0.03, 0.42, 0.45])
    ax_in.patch.set_facecolor("white")
    ax_in.patch.set_alpha(0.92)
    draw_rocking_schematic_inset(ax_in)

    ax0.set_xlim(0.25, 1.01)
    ax0.set_ylim(0.0, 3.22)
    ax0.set_xlabel(r"Impact coefficient of restitution $r$")
    ax0.set_ylabel(r"Dimensionless Arias energy $\mathcal{E}$")
    ax0.set_title(r"(a) Threshold $r_c = 1/2$ & certified brackets", pad=6, fontweight="bold", color=NAVY)
    ax0.grid(True)
    ax0.spines["top"].set_visible(False)
    ax0.spines["right"].set_visible(False)
    ax0.legend(loc="upper right", frameon=True, framealpha=0.94, edgecolor="#d5dbdb", fontsize=6.2, borderpad=0.26, handlelength=1.5)

    # --- Panel (b): Weak-loss ratio E/(1 - r) & Nonlinear Shooting ---
    mask = rs_tab >= 0.60
    r_m = rs_tab[mask]
    u_ratio = U_feas_tab[mask] / (1.0 - r_m)
    q_ratio = L_quad_tab[mask] / (1.0 - r_m)
    rs_wl = np.linspace(0.58, 0.998, 120)
    l_ratio = np.array([vr.linear_floor(r) / (1.0 - r) for r in rs_wl])

    ax1.axhline(C_lim, color=NAVY, ls=":", lw=1.25, zorder=2)
    ax1.axhline(4.0, color=AMBER, ls=":", lw=1.05, zorder=2)
    ax1.fill_between(r_m, q_ratio, u_ratio, color=TEAL, alpha=0.18, zorder=3)
    ax1.plot(r_m, u_ratio, "o-", color=TEAL, lw=1.55, ms=3.5, label=r"Feasible $U_{\mathrm{feas}}/(1-r)$", zorder=5)
    ax1.plot(r_m, q_ratio, "s-", color=NAVY, lw=1.5, ms=3.3, label=r"Certified $L_{\mathrm{quad}}/(1-r)$", zorder=5)
    ax1.plot(rs_wl, l_ratio, "--", color=SLATE, lw=1.15, label=r"Linear storage $L_{\mathrm{lin}}/(1-r)$", zorder=4)

    nl_pts = nl_data["multi_impact_weak_loss_check"]
    r_nl = np.array([p["r_rect"] for p in nl_pts])
    c_nl = np.array([p["C_eff_nl"] for p in nl_pts])
    c_nl_tan = np.array([p["C_eff_nl_tan_norm"] for p in nl_pts])
    ax1.plot(r_nl, c_nl, "D", color=CRIMSON, ms=4.1, markeredgecolor="white", markeredgewidth=0.5,
             label=r"NL shooting ($E_{\mathrm{NL}}/\alpha^2$)", zorder=7)
    ax1.plot(r_nl, c_nl_tan, "v", color=AMBER, ms=4.0, markeredgecolor="#7E5109", markeredgewidth=0.4,
             label=r"NL shooting ($E_{\mathrm{NL}}/\tan^2\alpha$)", zorder=6)

    ax1.text(0.59, C_lim + 0.08, r"$C_{\lim} = 5.5030$", fontsize=7.0, color=NAVY, fontweight="bold")
    ax1.text(0.995, 3.82, r"Linear storage limit $4$ ($72.7\%$)", fontsize=6.5, color="#9A6008", ha="right")
    ax1.annotate(
        r"$\alpha\!=\!0.10$ ($N\!=\!372$)" + "\n" + r"$+0.90\%$ vs. lin.",
        xy=(r_nl[0], c_nl[0]), xytext=(0.64, 6.72),
        fontsize=6.5, color=CRIMSON, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.8),
        bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="#E6B0AA", lw=0.5, alpha=0.92),
    )

    ax1.set_xlim(0.58, 1.005)
    ax1.set_ylim(3.65, 7.30)
    ax1.set_xlabel(r"Restitution $r$ (weak-loss limit $r \uparrow 1$)")
    ax1.set_ylabel(r"Normalized ratio $\mathcal{E} / (1 - r)$")
    ax1.set_title(r"(b) Weak-loss limit $C_{\lim}$ & NL shooting", pad=6, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="lower left", bbox_to_anchor=(0.01, 0.07), frameon=True, framealpha=0.94,
               edgecolor="#d5dbdb", fontsize=6.1, borderpad=0.24)

    fig.savefig(FIG_DIR / "fig1_rocking_phase_and_bounds.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 2: 0-Impact Clipped PGA Frontier (a) + Multi-Impact RK4 Trajectory (b)
# ---------------------------------------------------------------------------
def make_fig2(data):
    fig = plt.figure(figsize=(7.0, 2.95))
    outer = GridSpec(1, 2, figure=fig, width_ratios=[1.0, 1.18], wspace=0.33)

    # --- Left Panel (a): Clipped PGA-Arias Curve & Classical Pulses ---
    ax0 = fig.add_subplot(outer[0, 0])
    Ms = np.linspace(1.03, 2.0, 240)
    E_clip = (Ms ** 2) * (0.5 + np.log(Ms / (2.0 * (Ms - 1.0))))
    Ms_flat = np.linspace(2.0, 2.45, 40)
    E_flat = np.full_like(Ms_flat, 2.0)

    ax0.plot(Ms, E_clip, color=NAVY, lw=1.9, label=r"Exact clipped floor $\mathcal{E}_0(M)$", zorder=5)
    ax0.plot(Ms_flat, E_flat, color=NAVY, lw=1.9, zorder=5)
    ax0.scatter([2.0], [2.0], s=24, color=AMBER, edgecolor="#7E5109", zorder=6)

    pb = data["pulse_baselines"]
    ax0.axhline(pb["optimal_rectangular"], color=TEAL, ls="--", lw=1.15,
                label=f"Optimal rect. ({pb['optimal_rectangular']:.3f}, $+22.8\\%$)")
    ax0.axhline(pb["optimal_half_sine_physical"], color=CRIMSON, ls="-.", lw=1.15,
                label=f"Half-sine phys. ({pb['optimal_half_sine_physical']:.3f}, $+26.5\\%$)")
    ax0.axvline(1.0, color=SLATE, ls=":", lw=0.9)
    ax0.text(1.03, 4.72, r"Uplift $M\!=\!1$", fontsize=6.7, color=SLATE)
    ax0.annotate(
        r"$u_0(\tau) = 2e^{-\tau}$ ($M\!=\!2$)",
        xy=(2.0, 2.02), xytext=(1.42, 2.18),
        fontsize=6.6, color=NAVY, fontweight="bold",
        arrowprops=dict(arrowstyle="->", color=NAVY, lw=0.75),
    )

    ax_in = ax0.inset_axes([0.46, 0.52, 0.50, 0.42])
    tau = np.linspace(0.0, 4.5, 120)
    ax_in.plot(tau, 2.0 * np.exp(-tau), color=CRIMSON, lw=1.3, label=r"$u_0(\tau)$")
    ax_in.plot(tau, 1.0 - (1.0 + tau) * np.exp(-tau), color=NAVY, lw=1.3, label=r"$\phi_0(\tau)$")
    ax_in.axhline(1.0, color=SLATE, ls=":", lw=0.6)
    ax_in.set_xlim(0, 4.5)
    ax_in.set_ylim(0, 2.15)
    ax_in.set_xticks([0, 2, 4])
    ax_in.set_yticks([0, 1, 2])
    ax_in.tick_params(labelsize=6.0, length=2.0)
    ax_in.set_xlabel(r"$\tau$", fontsize=6.4, labelpad=1)
    ax_in.spines["top"].set_visible(False)
    ax_in.spines["right"].set_visible(False)
    ax_in.legend(loc="upper right", fontsize=5.9, frameon=False, handlelength=1.2)

    ax0.set_xlim(0.96, 2.42)
    ax0.set_ylim(1.22, 5.15)
    ax0.set_xlabel(r"Normalized peak acceleration cap $M = \mathrm{PGA}/(g\alpha)$")
    ax0.set_ylabel(r"0-impact Arias energy $\mathcal{E}_0$")
    ax0.set_title("(a) Exact 0-impact PGA–Arias frontier", pad=6, fontweight="bold", color=NAVY)
    ax0.grid(True)
    ax0.spines["top"].set_visible(False)
    ax0.spines["right"].set_visible(False)
    ax0.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#d5dbdb", fontsize=6.1, borderpad=0.22)

    # --- Right Panel (b): ODE-Verified Multi-Impact Trajectory at r = 0.80 ---
    inner = GridSpecFromSubplotSpec(2, 1, subplot_spec=outer[0, 1], hspace=0.14, height_ratios=[1.15, 1.0])
    ax_phi = fig.add_subplot(inner[0, 0])
    ax_u = fig.add_subplot(inner[1, 0])

    r_val = 0.80
    E_chain, steps = vr.dp_extract_feasible_chain(r_val, max_N=16, n_grid=100)

    t_all, phi_all, u_all = [], [], []
    impact_times = []
    t_off = 0.0
    x_cur = 0.0
    sgn = 1.0
    n_sub = 90
    for yk, Lk in steps:
        s, c = math.sinh(Lk), math.cosh(Lk)
        c1 = (2.0 * s - (x_cur + yk) * c) / (s * c + Lk)
        c2 = ((x_cur - yk) * s) / (s * c - Lk)
        h = (2.0 * Lk) / n_sub
        t = -Lk
        phi, vel = 0.0, x_cur
        for _ in range(n_sub):
            def u_fn(ti):
                return c1 * math.cosh(ti) + c2 * math.sinh(ti)
            t_all.append(t_off + (t + Lk))
            phi_all.append(sgn * phi)
            u_all.append(sgn * u_fn(t))
            k1 = (vel, phi - 1.0 + u_fn(t))
            k2 = (vel + 0.5*h*k1[1], (phi + 0.5*h*k1[0]) - 1.0 + u_fn(t + 0.5*h))
            k3 = (vel + 0.5*h*k2[1], (phi + 0.5*h*k2[0]) - 1.0 + u_fn(t + 0.5*h))
            k4 = (vel + h*k3[1], (phi + h*k3[0]) - 1.0 + u_fn(t + h))
            phi += (h / 6.0) * (k1[0] + 2*k2[0] + 2*k3[0] + k4[0])
            vel += (h / 6.0) * (k1[1] + 2*k2[1] + 2*k3[1] + k4[1])
            t += h
        t_off += 2.0 * Lk
        impact_times.append(t_off)
        x_cur = r_val * yk
        sgn = -sgn

    T_term = 3.2
    dt_term = T_term / 140
    phi, vel = 0.0, x_cur
    for i in range(141):
        s_t = i * dt_term
        u_t = 2.0 * (1.0 - x_cur) * math.exp(-s_t)
        t_all.append(t_off + s_t)
        phi_all.append(sgn * phi)
        u_all.append(sgn * u_t)
        if i < 140:
            def u_t_fn(ss):
                return 2.0 * (1.0 - x_cur) * math.exp(-ss)
            k1 = (vel, phi - 1.0 + u_t_fn(s_t))
            k2 = (vel + 0.5*dt_term*k1[1], (phi + 0.5*dt_term*k1[0]) - 1.0 + u_t_fn(s_t + 0.5*dt_term))
            k3 = (vel + 0.5*dt_term*k2[1], (phi + 0.5*dt_term*k2[0]) - 1.0 + u_t_fn(s_t + 0.5*dt_term))
            k4 = (vel + dt_term*k3[1], (phi + dt_term*k3[0]) - 1.0 + u_t_fn(s_t + dt_term))
            phi += (dt_term / 6.0) * (k1[0] + 2*k2[0] + 2*k3[0] + k4[0])
            vel += (dt_term / 6.0) * (k1[1] + 2*k2[1] + 2*k3[1] + k4[1])

    t_all = np.array(t_all)
    phi_all = np.array(phi_all)
    u_all = np.array(u_all)

    ax_phi.axhline(1.0, color=CRIMSON, ls="--", lw=0.8)
    ax_phi.axhline(-1.0, color=CRIMSON, ls="--", lw=0.8)
    ax_phi.axhline(0.0, color=SLATE, ls=":", lw=0.6)
    ax_phi.plot(t_all, phi_all, color=NAVY, lw=1.45, zorder=4)
    for ti in impact_times:
        ax_phi.axvline(ti, color=AMBER, ls=":", lw=0.55, alpha=0.65)
        ax_u.axvline(ti, color=AMBER, ls=":", lw=0.55, alpha=0.65)
    ax_phi.scatter(impact_times, np.zeros_like(impact_times), s=11, color=AMBER, edgecolor="#7E5109", lw=0.5, zorder=6)

    ax_phi.text(
        0.03, 0.79,
        f"$N={len(steps)}$ impacts, $U_{{\\mathrm{{feas}}}}={E_chain:.3f}$ ($-42.9\\%$ vs. $2$)",
        transform=ax_phi.transAxes, fontsize=6.5, color=NAVY, fontweight="bold",
        bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="#CBD5E1", lw=0.5, alpha=0.92),
    )
    ax_phi.set_xlim(0.0, t_all[-1])
    ax_phi.set_ylim(-1.12, 1.15)
    ax_phi.set_xticklabels([])
    ax_phi.set_ylabel(r"Rotation $\phi(\tau)$")
    ax_phi.set_title(r"(b) Resonant overturning ($r\!=\!0.80$)", pad=6, fontweight="bold", color=NAVY)
    ax_phi.grid(True)
    ax_phi.spines["top"].set_visible(False)
    ax_phi.spines["right"].set_visible(False)

    ax_u.axhline(0.0, color=SLATE, ls=":", lw=0.6)
    ax_u.fill_between(t_all, 0.0, u_all, where=(u_all >= 0), color=TEAL, alpha=0.18, interpolate=True)
    ax_u.fill_between(t_all, 0.0, u_all, where=(u_all < 0), color=CRIMSON, alpha=0.18, interpolate=True)
    ax_u.plot(t_all, u_all, color=TEAL, lw=1.2, zorder=4)
    ax_u.set_xlim(0.0, t_all[-1])
    um = np.max(np.abs(u_all)) * 1.22
    ax_u.set_ylim(-um, um)
    ax_u.set_xlabel(r"Dimensionless time $\tau = p t$")
    ax_u.set_ylabel(r"Input $u(\tau)$")
    ax_u.grid(True)
    ax_u.spines["top"].set_visible(False)
    ax_u.spines["right"].set_visible(False)

    fig.savefig(FIG_DIR / "fig2_optimal_rocking_waveforms.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 3: Real-World Rocking Structures Physical Arias Reduction (1-column)
# ---------------------------------------------------------------------------
def make_fig3(cert_data):
    structs = sorted(cert_data["table2_representative_geometries"], key=lambda s: float(s["reduction_ratio_pub_dn_2d"]))

    fig, ax = plt.subplots(figsize=(3.48, 2.75))
    y_pos = np.arange(len(structs))

    short_names = {
        "Dry nuclear fuel cask": "Nuclear cask†\n($r=0.60$)",
        "Data-center server rack": "Server rack†\n($r=0.79$)",
        "Precarious balanced rock": "Balanced rock\n($r=0.88$)",
        "Tall rocking bridge pier": "Bridge pier\n($r=0.91$)",
        "Unreinforced masonry parapet": "Masonry parapet\n($r=0.91$)",
        "Parthenon Doric column": "Parthenon col.\n($r=0.95$)",
    }

    for idx, s in enumerate(structs):
        ia0 = float(s["IA_0_pub"])
        ia_feas = float(s["IA_feas_pub_up"])
        ia_lin = float(s["IA_lin_pub_dn"])
        red_str = s["reduction_ratio_pub_dn_2d"]
        ax.plot([ia_lin, ia_feas], [idx, idx], color=NAVY, lw=3.0, alpha=0.25, solid_capstyle="round", zorder=2)
        ax.annotate(
            "", xy=(ia_feas * 1.03, idx), xytext=(ia0 * 0.97, idx),
            arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.25),
            zorder=3,
        )
        ax.scatter([ia0], [idx], s=26, facecolors="white", edgecolors=SLATE, lw=1.2, zorder=5,
                   label=r"0-impact $I_{A,0}$" if idx == 0 else None)
        ax.scatter([ia_feas], [idx], s=28, color=NAVY, zorder=6,
                   label=r"Feasible $I_{A,\mathrm{feas}}$" if idx == 0 else None)
        ax.scatter([ia_lin], [idx], s=18, marker="|", color=AMBER, lw=1.6, zorder=6,
                   label=r"Lean $I_{A,\mathrm{lin}}$" if idx == 0 else None)
        ax.text(ia0 * 1.15, idx, f"$\\mathbf{{{red_str}\\times}}$", fontsize=6.8, color=TEAL, va="center")

    ax.set_xscale("log")
    ax.set_xlim(0.055, 16.5)
    ax.set_ylim(-0.55, 5.55)
    ax.set_yticks(y_pos)
    ax.set_yticklabels([short_names[s["structure"]] for s in structs], fontsize=6.8)
    ax.set_xlabel(r"Slender-model overturning Arias intensity $I_A$ (m/s)")
    ax.set_title("Slender-model Arias brackets across geometries", pad=22, fontweight="bold", color=NAVY, fontsize=8.0)
    ax.grid(True, axis="x", which="major")
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.legend(loc="lower center", bbox_to_anchor=(0.46, 1.01), ncol=3, frameon=True, framealpha=0.95,
              edgecolor="#d5dbdb", fontsize=5.8, borderpad=0.22, handletextpad=0.25, columnspacing=0.7)

    fig.savefig(FIG_DIR / "fig3_real_structures_arias.svg", bbox_inches="tight")
    plt.close(fig)


def main():
    with open(CODE_DIR / "verified_results.json") as f:
        data = json.load(f)
    with open(CODE_DIR / "nonlinear_multi_results.json") as f:
        nl_data = json.load(f)
    with open(CODE_DIR / "certified_witnesses.json") as f:
        cert_data = json.load(f)
    make_fig1(data, nl_data, cert_data)
    make_fig2(data)
    make_fig3(cert_data)
    for p in sorted(FIG_DIR.glob("*.svg")):
        print(f"WROTE {p.relative_to(ROOT)} ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
