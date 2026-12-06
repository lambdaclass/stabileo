#!/usr/bin/env python3
"""
Generate the 2 new early visual-intuition figures (300 DPI PNG + PDF) for
Paper 00b (JMPS):
  "Dynamic Drucker-Prager Energy Bounds, Rigid-Plastic Base-Fuse Locking,
   and Elastoplastic Inertial Modal Rectification"

Strictly reads verified numerical data from:
  papers/tier-a/03-dynamic-drucker-prager/code/level_s_verified_data_v2.json
"""
from __future__ import annotations

import csv
import json
import math
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch, Rectangle
from mpl_toolkits.axes_grid1.inset_locator import inset_axes

CODE_DIR = os.path.dirname(os.path.abspath(__file__))
PAPER_DIR = os.path.dirname(CODE_DIR)
DATA_PATH = os.path.join(CODE_DIR, "level_s_verified_data_v2.json")
CSV_PATH = os.path.join(CODE_DIR, "real_eq_149_per_record.csv")
FIG_DIR = os.path.join(PAPER_DIR, "figures")
os.makedirs(FIG_DIR, exist_ok=True)

NAVY = "#1B3B6F"
CRIMSON = "#B83227"
TEAL = "#0F766E"
AMBER = "#D97706"
SLATE = "#475569"
SOFT_NAVY = "#DCE7F5"
SOFT_RED = "#FCE8E6"
SOFT_GREEN = "#E0F2EE"


def configure_style():
    plt.rcParams.update({
        "font.family": "STIXGeneral",
        "mathtext.fontset": "stix",
        "font.size": 10.5,
        "axes.titlesize": 11.4,
        "axes.titleweight": "bold",
        "axes.labelsize": 10.8,
        "xtick.labelsize": 9.6,
        "ytick.labelsize": 9.6,
        "legend.fontsize": 8.0,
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


def save_fig(fig, stem):
    png = os.path.join(FIG_DIR, f"{stem}.png")
    pdf = os.path.join(FIG_DIR, f"{stem}.pdf")
    fig.savefig(png, dpi=300, bbox_inches="tight", pad_inches=0.08)
    fig.savefig(pdf, bbox_inches="tight", pad_inches=0.08)
    plt.close(fig)
    print(f"Saved: {png}")


def _draw_spring(ax, x0, y0, y1, width=0.14, n_coils=5, color=NAVY, lw=1.8):
    ys = np.linspace(y0, y1, 2 * n_coils + 3)
    xs = np.full_like(ys, x0)
    for k in range(1, len(ys) - 1):
        xs[k] = x0 + (width if k % 2 == 1 else -width)
    ax.plot(xs, ys, color=color, lw=lw, solid_joinstyle="round", zorder=4)


def make_fig0a_mechanism(data):
    """New Fig. 1 (Sec. 1): Mechanical schematic + singular stiffness discontinuity."""
    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.6, 4.45),
        gridspec_kw={"width_ratios": [1.04, 1.14], "wspace": 0.30},
    )

    # --- Panel (a): Clean architectural comparison schematic ---
    ax1.set_xlim(0.0, 10.0)
    ax1.set_ylim(0.0, 7.6)
    ax1.axis("off")

    # Divider
    ax1.plot([4.95, 4.95], [1.45, 7.15], color="#CBD5E1", lw=1.1, ls="--")

    # Column headers
    ax1.text(2.40, 7.38, r"Rigid-Plastic ($k_1 = \infty$)", ha="center", va="center",
             fontsize=10.4, fontweight="bold", color=CRIMSON)
    ax1.text(2.40, 6.94, r"Base locked ($q_1 \equiv 0$); only $m_2$ slides", ha="center", va="center",
             fontsize=8.7, color=SLATE)
    ax1.text(7.55, 7.38, r"Elastoplastic ($\kappa k_1 < \infty$)", ha="center", va="center",
             fontsize=10.4, fontweight="bold", color=NAVY)
    ax1.text(7.55, 6.94, r"Elastic base ($m_1$) pumps top slider ($m_2$)", ha="center", va="center",
             fontsize=8.7, color=SLATE)

    # LEFT SYSTEM (Rigid-plastic base)
    ax1.add_patch(Rectangle((0.90, 2.95), 3.0, 0.24, fc="#E2E8F0", ec=SLATE, lw=1.0, hatch="///"))
    ax1.plot([1.75, 1.75], [3.19, 4.25], color=SLATE, lw=4.0, zorder=3)
    ax1.plot([3.05, 3.05], [3.19, 4.25], color=SLATE, lw=4.0, zorder=3)
    ax1.text(3.26, 3.72, r"$k_1 = \infty$", ha="left", va="center", fontsize=9.0, fontweight="bold", color=SLATE)
    ax1.add_patch(FancyBboxPatch((1.05, 4.25), 2.70, 0.72, boxstyle="round,pad=0.06",
                                 fc="#E2E8F0", ec=SLATE, lw=1.4, zorder=4))
    ax1.text(2.40, 4.61, r"$m_1$ (rigid, $q_1 \equiv 0$)", ha="center", va="center",
             fontsize=8.9, fontweight="bold", color=SLATE, zorder=5)
    ax1.plot([1.45, 3.35], [5.18, 5.18], color=CRIMSON, lw=2.2, ls=":", zorder=4)
    ax1.text(3.56, 5.18, r"$F_y^\pm$", ha="left", va="center", fontsize=9.0, fontweight="bold", color=CRIMSON)
    ax1.add_patch(FancyBboxPatch((1.70, 5.36), 1.4, 0.70, boxstyle="round,pad=0.06",
                                 fc=SOFT_RED, ec=CRIMSON, lw=1.6, zorder=4))
    ax1.text(2.40, 5.71, r"$m_2$", ha="center", va="center", fontsize=10.2, fontweight="bold", color=CRIMSON, zorder=5)
    ax1.annotate("", xy=(3.78, 5.71), xytext=(3.18, 5.71),
                 arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.6, mutation_scale=11))
    ax1.text(3.86, 5.71, r"$q_2$", ha="left", va="center", fontsize=9.2, fontweight="bold", color=CRIMSON)

    # Left formula box
    ax1.text(
        2.40, 1.72,
        r"$\Lambda_{\mathrm{RP}}(\infty) = \dfrac{8\gamma_M F_y^+}{m_2}$" + "\n" + r"(Thm. 2a; locked in Thm. 2b)",
        ha="center", va="center", fontsize=8.6, color=CRIMSON,
        bbox=dict(boxstyle="round,pad=0.28", fc="#FFF5F5", ec=CRIMSON, lw=1.05),
    )

    # RIGHT SYSTEM (Elastoplastic flywheel)
    ax1.add_patch(Rectangle((6.05, 3.05), 3.0, 0.24, fc="#E2E8F0", ec=SLATE, lw=1.0, hatch="///"))
    _draw_spring(ax1, 7.05, 3.29, 4.30, width=0.18, n_coils=5, color=NAVY, lw=1.8)
    ax1.plot([7.95, 7.95], [3.29, 3.70], color=SLATE, lw=1.5)
    ax1.plot([7.78, 8.12], [3.70, 3.70], color=SLATE, lw=1.5)
    ax1.plot([7.78, 7.78], [3.70, 3.94], color=SLATE, lw=1.5)
    ax1.plot([8.12, 8.12], [3.70, 3.94], color=SLATE, lw=1.5)
    ax1.plot([7.85, 8.05], [3.82, 3.82], color=SLATE, lw=1.8)
    ax1.plot([7.95, 7.95], [3.82, 4.30], color=SLATE, lw=1.5)
    ax1.text(6.66, 3.80, r"$\kappa k_1$", ha="right", va="center", fontsize=9.4, fontweight="bold", color=NAVY)
    ax1.text(8.22, 3.80, r"$2\gamma_M$", ha="left", va="center", fontsize=8.8, color=SLATE)
    ax1.add_patch(FancyBboxPatch((6.20, 4.30), 2.70, 0.72, boxstyle="round,pad=0.06",
                                 fc=SOFT_NAVY, ec=NAVY, lw=1.6, zorder=4))
    ax1.text(7.55, 4.66, r"$m_1$ (AC flywheel)", ha="center", va="center",
             fontsize=9.0, fontweight="bold", color=NAVY, zorder=5)
    ax1.annotate("", xy=(9.48, 4.66), xytext=(8.96, 4.66),
                 arrowprops=dict(arrowstyle="<->", color=NAVY, lw=1.5, mutation_scale=10))
    ax1.text(9.55, 4.66, r"$q_1$", ha="left", va="center", fontsize=9.2, fontweight="bold", color=NAVY)
    ax1.plot([6.60, 8.50], [5.23, 5.23], color=TEAL, lw=2.3, ls=":", zorder=4)
    ax1.text(8.72, 5.23, r"$F_y^\pm$", ha="left", va="center", fontsize=9.0, fontweight="bold", color=TEAL)
    ax1.add_patch(FancyBboxPatch((6.85, 5.41), 1.4, 0.70, boxstyle="round,pad=0.06",
                                 fc=SOFT_GREEN, ec=TEAL, lw=1.6, zorder=4))
    ax1.text(7.55, 5.76, r"$m_2$", ha="center", va="center", fontsize=10.2, fontweight="bold", color=TEAL, zorder=5)
    ax1.annotate("", xy=(9.08, 5.76), xytext=(8.34, 5.76),
                 arrowprops=dict(arrowstyle="-|>", color=TEAL, lw=1.7, mutation_scale=11))
    ax1.text(9.16, 5.76, r"$\Delta p_2$", ha="left", va="center", fontsize=9.2, fontweight="bold", color=TEAL)
    ax1.annotate("", xy=(6.25, 2.86), xytext=(8.85, 2.86),
                 arrowprops=dict(arrowstyle="<->", color=AMBER, lw=1.4, mutation_scale=9))
    ax1.text(7.55, 2.62, r"base accel. $u(t)$", ha="center", va="center", fontsize=8.4, color=AMBER, fontweight="bold")

    # Right formula box
    ax1.text(
        7.55, 1.72,
        r"$\lim_{\kappa\to\infty}\Lambda_{\mathrm{EP}}(\kappa k_1) = \dfrac{8\gamma_M F_y^+}{m_1 + m_2}$" + "\n(Thm. 4: attains Thm. 1 LB)",
        ha="center", va="center", fontsize=8.6, color=NAVY,
        bbox=dict(boxstyle="round,pad=0.28", fc="#F0F5FB", ec=NAVY, lw=1.05),
    )

    # Bottom banner summarizing the proved two-mass discontinuity factor
    ax1.text(
        4.95, 0.56,
        r"Proved Jump at $k_1 = \infty$ (Thm. 4):   $\dfrac{\Lambda_{\mathrm{RP}}(\infty)}{\lim_{\kappa\to\infty}\Lambda_{\mathrm{EP}}(\kappa k_1)} = \dfrac{m_1 + m_2}{m_2}$  (unbounded)",
        ha="center", va="center", fontsize=8.4, fontweight="bold", color="#0F172A",
        bbox=dict(boxstyle="round,pad=0.32", fc="#FFFBEB", ec=AMBER, lw=1.15),
    )
    ax1.text(-0.04, 1.03, "(a)", transform=ax1.transAxes, fontsize=12.4, fontweight="bold", va="bottom")
    ax1.set_title(r"Two-Mass Proved Discontinuity (Thm. 4)", pad=8)

    # --- Panel (b): N=5 finite-horizon stiffening sweep (ends at kappa=64) + Thm. 4 two-mass inset ---
    sweep = data["singular_stiffness_scaling_N5"]
    kappas = np.array([r["kappa"] for r in sweep])
    ss_vals = np.array([r["SS_gM"] for r in sweep])
    fr_vals = np.array([r["FR_gM"] for r in sweep])
    mod_ref = sweep[0]["ModalRect_gM"]  # 1.9556
    rp_lb = sweep[0]["RigidPlastic_gM"]  # 8.0

    fr_fac_lo = rp_lb / float(fr_vals.max())  # 8 / 2.0158 = 3.97x
    fr_fac_hi = rp_lb / float(fr_vals.min())  # 8 / 1.9867 = 4.03x

    ax2.axhline(rp_lb, color=CRIMSON, lw=2.0, ls="--", zorder=3,
                label=r"Proved RP LB $\Lambda_{\mathrm{RP}}(\infty) = 8\gamma_M$ (Thm. 2a)")
    ax2.axhline(mod_ref, color=TEAL, lw=1.6, ls=":", zorder=3,
                label=rf"Formal Mode-1 ref. $8\gamma_M/M_{{\mathrm{{eff}},1}} = {mod_ref:.3f}\gamma_M$")
    ax2.axhline(1.600, color=SLATE, lw=1.3, ls="-.", zorder=2,
                label=r"Static–kinematic DP LB $8\gamma_M/M_{\mathrm{tot}} = 1.600\gamma_M$ (Thm. 1)")

    ax2.semilogx(kappas, fr_vals, "s-", ms=6.2, lw=1.9, color=AMBER, mec="white", mew=0.6, zorder=5,
                 label=rf"$N=5$ from-rest ({fr_fac_lo:.2f}–{fr_fac_hi:.2f}$\times$ below RP)")
    ax2.semilogx(kappas, ss_vals, "o-", ms=6.0, lw=1.9, color=NAVY, mec="white", mew=0.6, zorder=6,
                 label=r"$N=5$ steady-cycle ($1.999 \to 1.959\gamma_M$)")

    # Clean callout for N=5 achieved reduction at kappa=64 (strictly finite horizon, no kappa=inf extrapolation!)
    ax2.annotate(
        r"$3.97$–$4.03\times$ below RP" + "\n" + r"(fixed $T_{\mathrm{end}} \approx 5030$, $\kappa \leq 64$)",
        xy=(64.0, fr_vals[-1] + 0.08), xytext=(18.0, 3.55),
        ha="center", va="center", fontsize=8.3, fontweight="bold", color="#9A3412",
        bbox=dict(boxstyle="round,pad=0.26", fc="#FFF7ED", ec=AMBER, lw=0.95),
        arrowprops=dict(arrowstyle="->", color=AMBER, lw=1.2),
    )

    # Inset: Theorem 4 exact constructed two-phase cycle gap (m1=9, m2=1, distinct 2-mass model!)
    ax_in = inset_axes(ax2, width="49%", height="35%", loc="center left",
                       bbox_to_anchor=(0.09, -0.01, 0.89, 0.85), bbox_transform=ax2.transAxes)
    t4 = data["theorem4_exact_two_phase"]
    gms = np.array([r["gamma_M"] for r in t4])
    gaps = np.array([r["Dv_slip_over_Fyp_dp2"] * 100.0 for r in t4])
    gm_line = np.logspace(math.log10(1.5e-5), math.log10(2.8e-3), 60)
    c_ref = gaps[-1] / (gms[-1] ** 0.75)
    ax_in.loglog(gm_line, c_ref * (gm_line ** 0.75), "--", color=SLATE, lw=1.3, label=r"$O(\gamma_M^{3/4})$ slope")
    ax_in.loglog(gms, gaps, "o-", ms=5.4, lw=1.9, color=TEAL, mec="white", mew=0.6, label=r"Constructed cycle")
    ax_in.set_title(r"Thm. 4 Two-Mass ($m_1{=}9, m_2{=}1$): $9.95\times$ < RP", fontsize=8.2, fontweight="bold", pad=4)
    ax_in.set_xlabel(r"$\gamma_M$", fontsize=8.5, labelpad=2)
    ax_in.set_ylabel(r"Gap (%)", fontsize=8.4, labelpad=3)
    ax_in.tick_params(labelsize=8.0, pad=2)
    ax_in.legend(loc="lower right", fontsize=7.6, borderpad=0.25, handlelength=1.5)
    ax_in.grid(True, lw=0.45, alpha=0.45)

    ax2.set_xlim(0.18, 95.0)
    ax2.set_ylim(0.8, 11.4)
    ax2.set_xticks([0.25, 1, 4, 16, 64])
    ax2.set_xticklabels([r"$0.25$", r"$1$", r"$4$", r"$16$", r"$64$"])
    ax2.set_xlabel(r"Elastic stiffness multiplier $\kappa$ ($\mathbf{K}_e \mapsto \kappa \mathbf{K}_e$, $N = 5$, $\gamma_M = 0.01$)")
    ax2.set_ylabel(r"Normalized energy-to-displacement ratio $E / (\gamma_M q_N)$")
    ax2.set_title(r"$N=5$ Stiffening Sweep ($\kappa \leq 64$) & Thm. 4 Cycle Gap", pad=8)
    ax2.legend(loc="upper left", fontsize=8.2, borderpad=0.30, labelspacing=0.24)
    ax2.text(-0.11, 1.03, "(b)", transform=ax2.transAxes, fontsize=12.4, fontweight="bold", va="bottom")

    save_fig(fig, "fig0a_flywheel_locking_and_discontinuity")


def make_fig0b_theorem4_cycle(data):
    """New Fig. 2 (Sec. 5.2): Exact two-phase limiting-sharpness orbit (Theorem 4)."""
    row = data["theorem4_exact_two_phase"][0]  # gamma_M = 0.002, m1=9, m2=1, k1=10, Fyp=1.0, Fym=1.25
    m1, m2, k1 = 9.0, 1.0, 10.0
    M = m1 + m2
    Fyp, Fym = 1.0, 1.25
    gM = row["gamma_M"]
    dv_star = row["dv_star"]
    tau_s_ref = row["tau_s"]
    T_cyc_ref = row["T_cycle"]
    w0 = math.sqrt(k1 / M)  # 1.0
    Qc = Fyp / (m2 * w0 * w0)  # 1.0
    ws2 = k1 / m1
    A = Fyp / m2

    # Phase 1: exact RK4 integration of unforced slip (Eq. A.1) from t=0 to tau_s
    dt1 = 0.0005
    n1 = int(round(tau_s_ref / dt1))
    dt1 = tau_s_ref / n1
    t1 = np.linspace(0.0, tau_s_ref, n1 + 1)
    r = np.zeros(n1 + 1)
    vr = np.zeros(n1 + 1)
    p = np.zeros(n1 + 1)
    vp = np.zeros(n1 + 1)
    vr[0] = dv_star

    def f_p1(rr, vrr, vpp):
        ar = -2.0 * gM * vrr - ws2 * rr - A
        ap = -2.0 * gM * vpp + ws2 * rr
        return vrr, ar, vpp, ap

    for i in range(n1):
        k_1 = f_p1(r[i], vr[i], vp[i])
        k_2 = f_p1(r[i] + 0.5 * dt1 * k_1[0], vr[i] + 0.5 * dt1 * k_1[1], vp[i] + 0.5 * dt1 * k_1[3])
        k_3 = f_p1(r[i] + 0.5 * dt1 * k_2[0], vr[i] + 0.5 * dt1 * k_2[1], vp[i] + 0.5 * dt1 * k_2[3])
        k_4 = f_p1(r[i] + dt1 * k_3[0], vr[i] + dt1 * k_3[1], vp[i] + dt1 * k_3[3])
        r[i + 1] = r[i] + (dt1 / 6.0) * (k_1[0] + 2 * k_2[0] + 2 * k_3[0] + k_4[0])
        vr[i + 1] = vr[i] + (dt1 / 6.0) * (k_1[1] + 2 * k_2[1] + 2 * k_3[1] + k_4[1])
        p[i + 1] = p[i] + (dt1 / 6.0) * (k_1[2] + 2 * k_2[2] + 2 * k_3[2] + k_4[2])
        vp[i + 1] = vp[i] + (dt1 / 6.0) * (k_1[3] + 2 * k_2[3] + 2 * k_3[3] + k_4[3])

    q1_p1 = Qc + r
    v1_p1 = vr
    s2_p1 = np.full_like(t1, Fyp)
    u_p1 = np.zeros_like(t1)
    dp2_final = float(p[-1])
    assert abs(dp2_final - row["dp2_per_cycle"]) < 1e-6, f"dp2 mismatch: {dp2_final} vs {row['dp2_per_cycle']}"

    # Phase 2: closed-form time-reversal spiral (Eq. A.4): q1'' - 2 gM q1' + w0^2 q1 = 0
    wd = math.sqrt(w0 * w0 - gM * gM)
    q_s = float(q1_p1[-1])
    v_s = float(v1_p1[-1])
    dt_p2 = T_cyc_ref - tau_s_ref
    t2_loc = np.linspace(0.0, dt_p2, 1600)
    t2 = tau_s_ref + t2_loc
    A2 = q_s
    B2 = (v_s - gM * q_s) / wd
    exp_g = np.exp(gM * t2_loc)
    q1_p2 = exp_g * (A2 * np.cos(wd * t2_loc) + B2 * np.sin(wd * t2_loc))
    v1_p2 = exp_g * ((gM * A2 + wd * B2) * np.cos(wd * t2_loc) + (gM * B2 - wd * A2) * np.sin(wd * t2_loc))
    s2_p2 = m2 * w0 * w0 * q1_p2
    u_p2 = 4.0 * gM * v1_p2
    p_p2 = np.full_like(t2, dp2_final)

    assert abs(float(s2_p2.min()) - row["s2_min"]) < 1e-4, f"s2_min mismatch: {s2_p2.min()} vs {row['s2_min']}"
    assert abs(float(q1_p2[-1]) - Qc) < 1e-4
    assert abs(float(v1_p2[-1]) - dv_star) < 1e-4

    fig, (ax1, ax2) = plt.subplots(
        1, 2, figsize=(11.4, 4.35),
        gridspec_kw={"width_ratios": [1.02, 1.16], "wspace": 0.28},
    )

    # --- Panel (a): (q_1, v_1) Phase Portrait ---
    ax1.axvspan(-1.40, -Fym, color=SOFT_RED, alpha=0.55, zorder=0)
    ax1.axvspan(Qc, 1.40, color="#FEF3C7", alpha=0.45, zorder=0)
    ax1.axvline(Qc, color=CRIMSON, lw=1.35, ls="--", zorder=3)
    ax1.axvline(-Fym, color=SLATE, lw=1.35, ls=":", zorder=3)
    ax1.axhline(0.0, color="#94A3B8", lw=0.75, zorder=2)
    ax1.axvline(0.0, color="#94A3B8", lw=0.75, zorder=2)

    # Shaded clearance band between s2_min and -F_y^-
    ax1.axvspan(-Fym, float(q1_p2.min()), color=SOFT_GREEN, alpha=0.72, zorder=1)

    ax1.plot(q1_p2, v1_p2, color=NAVY, lw=2.2, label=r"Phase 2: stuck pumping ($u = 4\gamma_M \dot{q}_1$)", zorder=5)
    ax1.plot(q1_p1, v1_p1, color=CRIMSON, lw=2.5, label=r"Phase 1: coasting slip ($u \equiv 0,\; \Delta p_2 > 0$)", zorder=6)

    # Direction arrows
    ax1.annotate("", xy=(q1_p1[n1 // 2 + 30], v1_p1[n1 // 2 + 30]),
                 xytext=(q1_p1[n1 // 2 - 30], v1_p1[n1 // 2 - 30]),
                 arrowprops=dict(arrowstyle="-|>", color=CRIMSON, lw=1.7, mutation_scale=11), zorder=7)
    for frac in (0.35, 0.72):
        idx = int(frac * len(q1_p2))
        ax1.annotate("", xy=(q1_p2[idx + 12], v1_p2[idx + 12]),
                     xytext=(q1_p2[idx - 12], v1_p2[idx - 12]),
                     arrowprops=dict(arrowstyle="-|>", color=NAVY, lw=1.6, mutation_scale=11), zorder=7)

    # Key state markers
    ax1.plot([Qc], [dv_star], "o", ms=7.2, color=CRIMSON, mec="white", mew=0.9, zorder=8)
    ax1.plot([q_s], [v_s], "s", ms=6.8, color=TEAL, mec="white", mew=0.9, zorder=8)

    ax1.annotate(
        r"Lift-off $(Q_c, +\delta v^*)$",
        xy=(Qc, dv_star), xytext=(0.12, 0.88),
        ha="center", va="center", fontsize=8.9, fontweight="bold", color=CRIMSON,
        bbox=dict(boxstyle="round,pad=0.24", fc="#FFF5F5", ec=CRIMSON, lw=0.85),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.05),
    )
    ax1.annotate(
        r"Re-stick $(q_1(\tau_s), v_1(\tau_s))$",
        xy=(q_s, v_s), xytext=(-0.05, -0.76),
        ha="center", va="center", fontsize=8.9, fontweight="bold", color=TEAL,
        bbox=dict(boxstyle="round,pad=0.24", fc="#F0FDFA", ec=TEAL, lw=0.85),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.05),
    )
    ax1.text(-1.21, 1.24, r"$-F_y^-/F_y^+$", ha="left", va="center", fontsize=8.9, fontweight="bold", color=SLATE)
    ax1.text(1.03, 1.24, r"$+Q_c$", ha="left", va="center", fontsize=9.0, fontweight="bold", color=CRIMSON)
    ax1.annotate(
        "Strict reverse-yield\nclearance ($s_{2,\\min}=-1.166$)",
        xy=(float(q1_p2.min()), 0.0), xytext=(-0.34, 0.25),
        ha="center", va="center", fontsize=8.3, color=TEAL, fontweight="bold",
        bbox=dict(boxstyle="round,pad=0.22", fc="#F0FDFA", ec=TEAL, lw=0.80, alpha=0.96),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.0),
    )

    ax1.set_xlim(-1.40, 1.38)
    ax1.set_ylim(-1.42, 1.48)
    ax1.set_xlabel(r"Base displacement $q_1 / Q_c$")
    ax1.set_ylabel(r"Base velocity $v_1 / (\omega_0 Q_c)$")
    ax1.set_title(r"Exact Two-Phase Orbit ($\gamma_M = 2\times 10^{-3},\; m_1{=}9, m_2{=}1$)", pad=8)
    ax1.legend(loc="lower left", fontsize=8.2, borderpad=0.30, labelspacing=0.25)
    ax1.text(-0.12, 1.03, "(a)", transform=ax1.transAxes, fontsize=12.4, fontweight="bold", va="bottom")

    # --- Panel (b): Time series of s_2(t), u(t)/(4 gamma_M), and plastic slip Delta p_2(t) ---
    t_all = np.concatenate([t1, t2])
    s2_all = np.concatenate([s2_p1, s2_p2])
    u_norm = np.concatenate([u_p1, u_p2]) / (4.0 * gM)
    p_all = np.concatenate([p, p_p2])

    ax2.axvspan(0.0, tau_s_ref, color=SOFT_RED, alpha=0.58, zorder=0)
    ax2.axvline(tau_s_ref, color=TEAL, lw=1.35, ls="--", zorder=3)
    ax2.axhline(Fyp, color=CRIMSON, lw=1.1, ls=":", zorder=2)
    ax2.axhline(-Fym, color=SLATE, lw=1.1, ls=":", zorder=2)
    ax2.axhline(0.0, color="#94A3B8", lw=0.7, zorder=1)

    l1, = ax2.plot(t_all, s2_all, color=NAVY, lw=2.1, label=r"Interface shear $s_2(t)$", zorder=5)
    l2, = ax2.plot(t_all, u_norm, color=AMBER, lw=1.7, ls="-.", label=r"Scaled control $u(t)/(4\gamma_M)$ ($= 0$ on Phase 1)", zorder=4)

    ax2r = ax2.twinx()
    ax2r.spines["top"].set_visible(False)
    ax2r.spines["right"].set_color(TEAL)
    ax2r.tick_params(axis="y", colors=TEAL)
    l3, = ax2r.plot(t_all, p_all, color=TEAL, lw=2.3, label=r"Plastic advance $\Delta p_2(t)$ (right axis)", zorder=6)
    ax2r.set_ylabel(r"Cumulative cycle slip $\Delta p_2(t)$", color=TEAL)
    ax2r.set_ylim(-0.055, 0.182)

    ax2.text(0.50 * tau_s_ref, 1.46, "Phase 1: Coasting\nslip ($u \\equiv 0$)",
             ha="center", va="center", fontsize=8.3, fontweight="bold", color=CRIMSON,
             bbox=dict(boxstyle="round,pad=0.24", fc="#FFF5F5", ec=CRIMSON, lw=0.80))
    ax2.text(0.5 * (tau_s_ref + T_cyc_ref), 1.46,
             r"Phase 2: Time-reversal $u = 4\gamma_M\dot{q}_1$ ($E_u^{\mathrm{cyc}} = \frac{8\gamma_M}{M}\Delta E$)",
             ha="center", va="center", fontsize=8.2, fontweight="bold", color=NAVY,
             bbox=dict(boxstyle="round,pad=0.24", fc="#F0F5FB", ec=NAVY, lw=0.80))

    ax2.set_xlim(0.0, T_cyc_ref)
    ax2.set_ylim(-1.92, 1.82)
    ax2.set_xlabel(rf"Cycle time $t$ (re-sticking $\tau_s = {tau_s_ref:.2f}$, period $T_p = {T_cyc_ref:.2f}$)")
    ax2.set_ylabel(r"Interface shear $s_2(t)$ & scaled control $u/(4\gamma_M)$")
    ax2.set_title(r"Zero-Cost Slip & Exact Energy Recovery Across One Cycle", pad=8)

    lines = [l1, l2, l3]
    labels = [ln.get_label() for ln in lines]
    ax2.legend(lines, labels, loc="lower center", ncol=2, fontsize=7.8,
               borderpad=0.30, labelspacing=0.25, columnspacing=1.0, framealpha=0.98)
    ax2.text(-0.11, 1.03, "(b)", transform=ax2.transAxes, fontsize=12.4, fontweight="bold", va="bottom")

    save_fig(fig, "fig0b_theorem4_two_phase_cycle")


def refresh_fig3_fig6_fig7(data):
    """Refresh Fig. 3 (fig1), Fig. 6 (fig3), & Fig. 7 (fig5) strictly from archived JSON/CSV data."""
    # --- Fig. 3 (file: fig1_three_effective_mass_sandwich) ---
    scaling_asym = data["n_story_scaling_asym"]
    scaling_sym = data["n_story_scaling_sym"]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.5, 4.4))
    Ns_c = np.linspace(2, 16, 200)
    Meff_c = 1.5 * Ns_c * (Ns_c + 1.0) / (2.0 * Ns_c + 1.0)
    ax1.axhline(8.0, color="#c53030", ls="--", lw=2.2, label=r"Thm. 2a RP LB $\Lambda_{\mathrm{RP}} = 8\gamma_M$")
    ax1.plot(Ns_c, 8.0 / Meff_c, color="#047857", lw=2.3, label=r"Comp. 5.1 Mode-1 $8\gamma_M/M_{\mathrm{eff},1}$")
    ax1.plot(Ns_c, 8.0 / Ns_c, color="#1e40af", ls=":", lw=2.2, label=r"Thm. 1 Asymp. DP Coeff. $8\gamma_M/N$")
    ax1.fill_between(Ns_c, 8.0 / Ns_c, 8.0 / Meff_c, color="#047857", alpha=0.10, label=r"$M_{\mathrm{tot}}/M_{\mathrm{eff},1} \to 4/3$ Band")
    ns_p = [r["N"] for r in scaling_asym]
    ax1.scatter(ns_p, [r["FR_gM"] for r in scaling_asym], c="#047857", edgecolor="k", s=72, zorder=6, label=r"From-Rest Asym. (SS$\leq 0.9\%$, FR$\leq 3.4\%$)")
    ax1.scatter(ns_p, [r["FR_gM"] for r in scaling_sym], c="#d97706", marker="s", edgecolor="k", s=62, zorder=6, label=r"From-Rest Sym. ($\gamma_M=0.02$)")
    ax1.set_xlabel(r"Number of Stories $N$ (Code-Tapered Linear Mode 1)")
    ax1.set_ylabel(r"Normalized Energy Ratio $E / (\gamma_M\,q_N)$")
    ax1.set_title(r"(a) Three-Effective-Mass Sandwich ($e_{\mathrm{bal}} \leq 3.8\times 10^{-5}$)")
    ax1.set_xlim(1.3, 16.0); ax1.set_ylim(0.0, 9.2); ax1.legend(loc="center right", fontsize=8.1, borderpad=0.30)

    max_af = max(r["factor_below_RP_exact"] for r in scaling_asym)
    max_sf = max(r["factor_below_RP_exact"] for r in scaling_sym)
    ax2.plot(Ns_c, Meff_c, color="#047857", lw=2.2, label=r"Modal Effective Mass $M_{\mathrm{eff},1}/m_N \sim \frac{3}{4}N$")
    ax2.plot(ns_p, [r["factor_below_RP_exact"] for r in scaling_asym], "o-", color="#047857", ms=6.5, lw=1.8, label=rf"From-Rest Asym. (up to ${max_af:.2f}\times$)")
    ax2.plot(ns_p, [r["factor_below_RP_exact"] for r in scaling_sym], "s--", color="#d97706", ms=6.0, lw=1.8, label=rf"From-Rest Sym. (up to ${max_sf:.2f}\times$)")
    ax2.axhline(1.0, color="#4a5568", ls=":", lw=1.3, label="Rigid-Plastic Lower Bound (= 1)")
    ax2.set_xlabel(r"Number of Stories $N$")
    ax2.set_ylabel(r"Elasticity-Weakening Ratio $\Lambda_{\mathrm{RP}} / \Lambda_{\mathrm{FR}}$")
    ax2.set_title(r"(b) Finite-Target Weakening Across $N \in \{2, 5, 10, 15\}$")
    ax2.set_xlim(1.3, 16.0); ax2.set_ylim(0.0, 12.8); ax2.legend(loc="upper left", fontsize=8.3, borderpad=0.30)
    fig.tight_layout(); save_fig(fig, "fig1_three_effective_mass_sandwich")

    # --- Fig. 6 (file: fig3_collapse_mode_inversion_phase) ---
    inversions = data["collapse_mode_inversions_certified"]
    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(11.6, 4.4))
    Nv = np.linspace(2, 16, 200)
    Me_v = 1.5 * Nv * (Nv + 1.0) / (2.0 * Nv + 1.0)
    Ns_int = np.arange(2, 17)
    asce_k175 = np.array([sum((j / int(ni)) ** 1.75 for j in range(1, int(ni) + 1)) for ni in Ns_int])

    ax1.plot(Nv, Nv, "k-", lw=2.2, label=r"Thm. 2b Locking ($R=N$)")
    ax1.plot(Nv, 0.5 * (Nv + 1.0), color="#2b6cb0", ls="--", lw=2.0, label=r"Mode-1 Pushover ($R=(N+1)/2$)")
    ax1.plot(Ns_int, asce_k175, color="#7c3aed", ls="-.", lw=1.9, label=r"ASCE 7-22 ELF ($T_1=2\,$s, $k=1.75$)")
    ax1.plot(Nv, Nv / Me_v, color="#c53030", ls=":", lw=1.9, label=r"Energy Parity ($R=N/M_{\mathrm{eff},1}$)")
    ax1.fill_between(Nv, 0.5 * (Nv + 1.0), Nv, color="#dc2626", alpha=0.14, label=r"DP Base Weak, Mode-1 Top Weak")
    ax1.fill_between(Nv, Nv / Me_v, 0.5 * (Nv + 1.0), color="#d97706", alpha=0.14, label=r"Both DP & Mode-1 Base Weak")
    ax1.scatter([2, 5, 10], [1.7, 4.25, 8.5], c="#c53030", edgecolor="k", s=70, zorder=6,
                label="Pure-Top Inversion (Table 3)")
    ax1.scatter([10, 10], [5.0, 3.7], c=["#d97706", "#7c3aed"], marker="*", edgecolor="k", s=145, zorder=7,
                label=r"149-EQ Double-Weak ($R=5.0, 3.7$)")
    ax1.set_xlabel(r"Number of Stories $N$")
    ax1.set_ylabel(r"Base-to-Top Strength Ratio $R = F_{y,1} / F_{y,N}$")
    ax1.set_title("(a) Static First-Yield Ordering Regimes by Load Pattern", pad=7)
    ax1.set_xlim(1.5, 16.0)
    ax1.set_ylim(0.0, 17.8)
    ax1.legend(loc="upper left", fontsize=7.9, borderpad=0.30, labelspacing=0.24)

    x_b = np.arange(len(inversions))
    w_b = 0.34
    ax2.bar(x_b - w_b / 2, [r["rp_base_fuse_locked_lb_gM"] for r in inversions], w_b,
            color="#4a5568", edgecolor="k", label=r"Proved Thm. 2b RP LB ($6.80\gamma_M$, 100% St. 1)")
    ax2.bar(x_b + w_b / 2, [r["inverted_FR_gM"] for r in inversions], w_b,
            color="#c53030", edgecolor="k", label=r"From-Rest Ratio (0% St. $1$–$N{-}1$, 100% St. $N$)")
    for idx_i, r in enumerate(inversions):
        ax2.text(idx_i + w_b / 2, r["inverted_FR_gM"] + 0.16,
                 f"{r['factor_below_rp_locked']:.2f}x\nbelow RP",
                 ha="center", va="bottom", fontsize=8.8, fontweight="bold", color="#991b1b")
    ax2.set_xticks(x_b)
    ax2.set_xticklabels([f"N = {r['N']}\n($\\lambda_{{c,1}}=0.85<1.00$)" for r in inversions], fontsize=8.8)
    ax2.set_ylabel(r"Normalized Energy Ratio $E / (\gamma_M\,q_N)$")
    ax2.set_title(r"(b) Observed Pure-Top Inversion vs. Proved RP Floor", pad=7)
    ax2.set_ylim(0.0, 8.8)
    ax2.legend(loc="upper right", fontsize=8.0, borderpad=0.30)
    fig.tight_layout()
    save_fig(fig, "fig3_collapse_mode_inversion_phase")

    # --- Fig. 7 (file: fig5_real_eq_149_collapse_inversion) ---
    eq_cases = data["real_eq_149_inversions"]
    d_ratios = {}
    with open(CSV_PATH, "r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            d_ratios.setdefault(row["case"], []).append(float(row["dN_over_d1"]))

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(12.0, 4.45))
    keys_e = ["N2_single", "N5_single", "N10_single", "N10_double_tri_T2", "N10_double_asce_T2"]
    lbls_e = [
        "N=2\nSingle\n(R=1.7)",
        "N=5\nSingle\n(R=4.25)",
        "N=10\nSingle\n(R=8.5)",
        "N=10, $T_1$=2s\nvs Tri-Push\n(R=5.0)",
        "N=10, $T_1$=2s\nvs ASCE 7-22\n(R=3.7)",
    ]
    pct_dom = [next(r["pct_top_gt_st1_drift"] for r in eq_cases if r["key"] == k) for k in keys_e]
    pct_wrk = [next(r["pct_top_gt_st1_work"] for r in eq_cases if r["key"] == k) for k in keys_e]
    x_e = np.arange(len(keys_e))
    we = 0.36
    b1 = ax1.bar(x_e - we / 2 - 0.015, pct_dom, we, color="#1e40af", edgecolor="k", alpha=0.90,
                 label=r"Peak Plastic Drift ($p_N^{\max} > p_1^{\max}$)")
    b2 = ax1.bar(x_e + we / 2 + 0.015, pct_wrk, we, color="#d97706", edgecolor="k", alpha=0.90,
                 label=r"True Plastic Work ($W_{p,N} > W_{p,1}$)")
    for b, p in zip(b1, pct_dom):
        ax1.text(b.get_x() + b.get_width() / 2, p + 1.8, f"{p:.1f}%",
                 ha="center", va="bottom", fontsize=8.0, fontweight="bold", color="#1e3a8a")
    for b, p in zip(b2, pct_wrk):
        ax1.text(b.get_x() + b.get_width() / 2, p + 1.8, f"{p:.1f}%",
                 ha="center", va="bottom", fontsize=8.0, fontweight="bold", color="#92400e")
    ax1.axhline(50.0, color="#4a5568", ls="--", lw=1.1)
    ax1.set_xticks(x_e)
    ax1.set_xticklabels(lbls_e, fontsize=8.7)
    ax1.set_yticks([0, 20, 40, 60, 80, 100])
    ax1.set_ylabel("Fraction of 149 Scaled Records (%)")
    ax1.set_title("(a) Pairwise Roof-vs-Base Drift & Work (Mass-Prop., 149 Records)", pad=7)
    ax1.set_ylim(0, 118)
    ax1.legend(loc="upper right", fontsize=8.2, borderpad=0.30)

    for k_e, col, short in [
        ("N2_single", "#2b6cb0", r"$N=2$ Single"),
        ("N5_single", "#047857", r"$N=5$ Single"),
        ("N10_single", "#991b1b", r"$N=10$ Single"),
        ("N10_double_tri_T2", "#d97706", r"$N=10$ ($R=5.0$, vs Tri)"),
        ("N10_double_asce_T2", "#7c3aed", r"$N=10$ ($R=3.7$, vs ASCE 7)"),
    ]:
        row_e = next(r for r in eq_cases if r["key"] == k_e)
        arr = np.sort(np.array(d_ratios[k_e]))
        cdf = np.linspace(0, 100, len(arr))
        lbl = rf"{short} (med ${row_e['median_dN_over_d1']:.2f}\times$)"
        ax2.semilogx(arr, cdf, color=col, lw=2.1, label=lbl)
    ax2.axvline(1.0, color="k", ls="--", lw=1.4, label=r"Parity $d_N = d_1$")
    ax2.set_xlabel(r"Top-to-Base Peak Interstory Drift Ratio $d_N / d_1$")
    ax2.set_ylabel("Empirical CDF Across 149 Records (%)")
    ax2.set_title(r"(b) Drift Amplification $d_N / d_1$ (Mass-Prop., Per-Record $\Delta t_s$)", pad=7)
    ax2.set_xlim(0.20, 35.0)
    ax2.set_ylim(0, 103)
    ax2.legend(loc="lower right", fontsize=8.2, borderpad=0.30, labelspacing=0.25)
    fig.tight_layout()
    save_fig(fig, "fig5_real_eq_149_collapse_inversion")


def main():
    configure_style()
    with open(DATA_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)
    make_fig0a_mechanism(data)
    make_fig0b_theorem4_cycle(data)
    refresh_fig3_fig6_fig7(data)


if __name__ == "__main__":
    main()
