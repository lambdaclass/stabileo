#!/usr/bin/env python3
"""
Flagship C (00e) Pure Read-and-Plot Publication Figure Generator (EESD, V3).

Reads verified Stabileo V3 JSON (`flagship_c_stabileo_v3_data.json`),
V3 summary ledger (`flagship_c_summary.json`), and unit oracle (`opensees_unit_oracle.json`)
to render 5 museum-grade figures (300 DPI PNG + vector PDF) into `../figures/`.
"""

import json
import math
import os
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import Patch
from matplotlib.lines import Line2D

HERE = os.path.dirname(os.path.abspath(__file__))
FIG_DIR = os.path.abspath(os.path.join(HERE, "..", "figures"))
os.makedirs(FIG_DIR, exist_ok=True)

STAB_V3_PATH = os.path.join(HERE, "flagship_c_stabileo_v3_data.json")
STAB_V4_SUPP_PATH = os.path.join(HERE, "flagship_c_v4_supplement.json")
SUM_PATH = os.path.join(HERE, "flagship_c_summary.json")
ORACLE_PATH = os.path.join(HERE, "opensees_unit_oracle.json")

# Colorblind-safe Okabe-Ito / Tol palette
PAL = {
    "baseline":      "#D55E00",  # vermilion
    "asce_k2":       "#E69F00",  # amber
    "park_medina":   "#777777",  # slate gray (empirical mid-height parabolic perturbation)
    "chao_goel_lee": "#CC79A7",  # reddish purple (Chao, Goel & Lee 2007)
    "omega_iso":     "#009E73",  # bluish green
    "omega_upper":   "#0072B2",  # royal blue
    "dark":          "#222222",
    "gray":          "#666666",
    "lgray":         "#CCCCCC",
}
LABELS = {
    "baseline":      "ASCE 7-22 ELF (baseline)",
    "asce_k2":       "ASCE 7-22 ($k=2.0$)",
    "park_medina":   "Mid-height parabolic",
    "chao_goel_lee": "Chao, Goel & Lee (2007)",
    "omega_iso":     r"Legendre $\Omega_{\mathrm{iso}}$ (shear-sum norm.)",
    "omega_upper":   r"Legendre $\Omega_{\mathrm{upper}}$",
}
SHORT_LABELS = {
    "baseline":      "ELF\n(base)",
    "asce_k2":       "ASCE\n$k=2$",
    "park_medina":   "Mid-\nparab.",
    "chao_goel_lee": "Chao–\nGoel–Lee",
    "omega_iso":     r"$\Omega_{\mathrm{iso}}$",
    "omega_upper":   r"$\Omega_{\mathrm{upper}}$",
}
MARKERS = {
    "baseline":      "o",
    "asce_k2":       "s",
    "park_medina":   "v",
    "chao_goel_lee": "D",
    "omega_iso":     "^",
    "omega_upper":   "P",
}

plt.rcParams.update({
    "font.family": "DejaVu Sans",
    "font.size": 9.5,
    "axes.titlesize": 10.5,
    "axes.titleweight": "bold",
    "axes.labelsize": 9.5,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "legend.fontsize": 8.0,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "axes.grid": True,
    "grid.alpha": 0.25,
    "grid.linestyle": "--",
    "savefig.dpi": 300,
})


def save_fig(fig, stem):
    png = os.path.join(FIG_DIR, f"{stem}.png")
    pdf = os.path.join(FIG_DIR, f"{stem}.pdf")
    fig.savefig(png, dpi=300, bbox_inches="tight")
    fig.savefig(pdf, bbox_inches="tight")
    plt.close(fig)
    print(f"Saved {png}")


def norm_cdf(x):
    return 0.5 * (1.0 + np.vectorize(math.erf)(x / math.sqrt(2.0)))


def discrete_elf_shears(N, k_exp):
    w = np.array([(i + 1.0) ** k_exp for i in range(N)], dtype=float)
    w /= np.sum(w)
    v = np.cumsum(w[::-1])[::-1]
    return v / v[0]


def make_fig1(stab_v3, summ, oracle):
    """Fig 1: Exact discrete 8-story Legendre shear envelopes + OpenSeesPy 12-suite parity & modal speedup."""
    fig, axes = plt.subplots(1, 3, figsize=(14.6, 4.6), constrained_layout=True)

    # Panel (a): Exact DISCRETE 8-story design shears at story-base elevations z_j = j/8 (j=0..7)
    ax = axes[0]
    N = 8
    H8 = N * 3.6
    T1_est = 1.4 * 0.0724 * (H8 ** 0.8)
    k_elf = min(2.0, max(1.0, 1.0 + 0.5 * (T1_est - 0.5)))
    eta, Ts = 2.5, 0.6
    g2 = eta * min(max(T1_est / Ts, 1.0), math.sqrt(6.0)) * (0.8281 ** -0.4)
    g3 = eta * min(max(T1_est / Ts, 1.0), math.sqrt(15.0))
    den = math.sqrt(1.0 + (7.0 / 48.0 * g2) ** 2 + (11.0 / 192.0 * g3) ** 2)

    zj = np.arange(N, dtype=float) / N
    v_elf = discrete_elf_shears(N, k_elf)
    v_k2 = discrete_elf_shears(N, 2.0)
    # Exact discrete Chao, Goel & Lee (2007)
    wh_cum = np.cumsum(np.arange(1, N + 1, dtype=float)[::-1])[::-1]
    v_cgl = (wh_cum / wh_cum[-1]) ** (0.75 * (T1_est ** -0.2))
    v_cgl /= v_cgl[0]
    # Exact discrete Legendre multipliers evaluated at z_j = j/N
    v1d = 1.0 - zj**2
    v2d = (7.0 / 48.0) * (1.0 - zj**2) * (1.0 - 5.0 * zj**2)
    v3d = (11.0 / 192.0) * (1.0 - zj**2) * (21.0 * zj**4 - 14.0 * zj**2 + 1.0)
    ve_c = 1.0 - zj ** (k_elf + 1.0)
    om_d = np.maximum(1.0, np.sqrt(v1d**2 + (g2 * v2d)**2 + (g3 * v3d)**2) / (ve_c * den))
    v_om = v_elf * om_d
    # Exact discrete shear-sum normalization (0.95260 at 8st!)
    iso_fac = float(np.sum(v_elf) / np.sum(v_om))
    v_iso = v_om * iso_fac

    # Append roof zero point (z=1.0, V=0.0) for visual step closure while marking discrete stories 1..8
    zp = np.append(zj, 1.0)
    ax.plot(np.append(v_elf, 0.0), zp, color=PAL["baseline"], lw=2.1, marker="o", markersize=4.5, label=f"ASCE 7-22 ELF ($k={k_elf:.2f}$)")
    ax.plot(np.append(v_k2, 0.0), zp, color=PAL["asce_k2"], lw=1.6, ls="--", marker="s", markersize=4.0, label="ASCE 7-22 ($k=2.0$)")
    ax.plot(np.append(v_cgl, 0.0), zp, color=PAL["chao_goel_lee"], lw=1.7, ls="-.", marker="D", markersize=4.0, label="Chao, Goel & Lee (2007)")
    ax.plot(np.append(v_iso, 0.0), zp, color=PAL["omega_iso"], lw=2.0, ls=":", marker="^", markersize=4.5, label=rf"$\Omega_{{\mathrm{{iso}}}}$ (norm. {iso_fac:.4f})")
    ax.plot(np.append(v_om, 0.0), zp, color=PAL["omega_upper"], lw=2.4, marker="P", markersize=5.0, label=r"Legendre $\Omega_{\mathrm{upper}}\cdot v_{\mathrm{ELF}}$")
    ax.fill_betweenx(zp, np.append(v_elf, 0.0), np.append(v_om, 0.0), where=(np.append(v_om, 0.0) > np.append(v_elf, 0.0)),
                     color=PAL["omega_upper"], alpha=0.13)
    ax.axhline(7.0 / 8.0, color=PAL["dark"], lw=0.85, ls=":")
    ax.annotate(f"Top story $z=7/8$\n($\\Omega_{{\\mathrm{{upper}}}}={om_d[-1]:.2f}\\times$; $z\\to 1^-: 2.74\\times$)",
                xy=(v_om[-1], 7.0 / 8.0), xytext=(0.53, 0.90),
                fontsize=7.3, color=PAL["omega_upper"], fontweight="bold", ha="left", va="bottom",
                arrowprops=dict(arrowstyle="->", color=PAL["omega_upper"], lw=1.1))
    ax.set_xlabel("Normalized Discrete Story Shear $V_j / V_0$")
    ax.set_ylabel("Story Base Elevation $z_j = j/N$")
    ax.set_xlim(0.0, 1.07)
    ax.set_ylim(0.0, 1.02)
    ax.set_title("(a) 8-Story Discrete Design Story Shears")
    ax.legend(loc="lower left", frameon=True, framealpha=0.94, fontsize=7.2)

    # Panel (b): Stabileo vs OpenSeesPy 3.8.0 12-Suite 149-Record IDA Parity + Dynamic Pushover Inset
    ax = axes[1]
    xc = summ["opensees_ida_crosscheck"]["per_suite"]
    xs = [v["Sa_GM_ops"] for v in xc.values()]
    ys = [v["Sa_GM_stab"] for v in xc.values()]
    lo_v = min(min(xs), min(ys)) * 0.82
    hi_v = max(max(xs), max(ys)) * 1.12
    grid = np.linspace(lo_v, hi_v, 100)
    ax.fill_between(grid, 0.98 * grid, 1.02 * grid, color="#B0D4F1", alpha=0.45)
    ax.plot(grid, grid, color=PAL["dark"], lw=1.2, ls="--")
    for k, v in xc.items():
        var = "omega_upper" if "omega_upper" in k else ("omega_iso" if "omega_iso" in k else ("asce_k2" if "asce_k2" in k else ("park_medina" if "park_medina" in k else "baseline")))
        mk = "o" if "modal" in k else "s"
        ax.scatter([v["Sa_GM_ops"]], [v["Sa_GM_stab"]], color=PAL[var], marker=mk, s=55,
                   edgecolor="white", linewidth=0.7, zorder=4)
    mean_err = summ["opensees_ida_crosscheck"]["mean_Sa_GM_err_pct"]
    max_err = summ["opensees_ida_crosscheck"]["max_Sa_GM_err_pct"]
    n_m = summ["opensees_ida_crosscheck"]["n_suites_matched"]
    ax.text(0.04, 0.95,
            f"{n_m} matched 149-record suites\nMean $S_a^{{\\mathrm{{GM}}}}$ diff: {mean_err:.2f}%\nMax $S_a^{{\\mathrm{{GM}}}}$ diff: {max_err:.2f}%\nMax $T_1$ diff: {summ['opensees_ida_crosscheck']['max_T1_err_pct']:.5f}%",
            transform=ax.transAxes, va="top", fontsize=7.5,
            bbox=dict(boxstyle="round,pad=0.30", fc="white", ec=PAL["lgray"], alpha=0.95))
    ax.set_xlim(lo_v, hi_v)
    ax.set_ylim(lo_v, hi_v)
    leg_handles = [
        Patch(facecolor="#B0D4F1", alpha=0.55, label=r"$\pm 2\%$ parity band"),
        Line2D([0], [0], color=PAL["dark"], lw=1.2, ls="--", label="1:1 identity"),
        Line2D([0], [0], marker="o", color="w", markerfacecolor="#444444", markersize=6.5, label="Modal damping (10 suites)"),
        Line2D([0], [0], marker="s", color="w", markerfacecolor="#444444", markersize=6.0, label="Rayleigh $\\beta_{K,\\mathrm{comm}}$ (2 suites)"),
    ]
    ax.legend(handles=leg_handles, loc="upper left", bbox_to_anchor=(0.02, 0.67), frameon=True, framealpha=0.94, fontsize=7.1)
    ax.set_xlabel(r"OpenSeesPy 3.8.0 $S_a^{\mathrm{GM}}(T_1)$ [g]")
    ax.set_ylabel(r"Stabileo (Rust) $S_a^{\mathrm{GM}}(T_1)$ [g]")
    ax.set_title("(b) Independent Solver Parity (149-Record IDA)")

    # Inset: 8-story baseline pushover curve overlay with dynamically computed peak diff!
    ax_in = ax.inset_axes([0.55, 0.12, 0.42, 0.30])
    po_s = stab_v3["pushovers"]["8st_baseline"]
    po_o = oracle["models"]["8st_baseline"]["damping_cases"]["modal"]
    vmax_s = float(po_s["v_max_n"])
    vmax_o = float(po_o["pushover_Vmax_N"])
    po_diff_pct = 100.0 * abs(vmax_s - vmax_o) / vmax_o
    ax_in.plot(np.array(po_o["pushover_roof_m"]) / H8 * 100.0, np.array(po_o["pushover_Vbase_N"]) / 1e3,
               color=PAL["dark"], lw=2.2, label="OpenSeesPy")
    ax_in.plot(np.array(po_s["roof_disp_m"]) / H8 * 100.0, np.array(po_s["v_base_n"]) / 1e3,
               color=PAL["omega_upper"], lw=1.35, ls="--", label="Stabileo")
    ax_in.set_title(f"8st Base Pushover ({po_diff_pct:.3f}% $V_{{\\max}}$)", fontsize=6.4, pad=2)
    ax_in.legend(loc="lower left", frameon=False, fontsize=5.5, handlelength=1.4)
    ax_in.set_xlabel("Roof drift [%]", fontsize=6.5)
    ax_in.set_ylabel("$V_b$ [kN]", fontsize=6.5)
    ax_in.tick_params(labelsize=6.2)
    ax_in.grid(True, alpha=0.2)

    # Panel (c): Wall-clock speedup Stabileo vs OpenSeesPy — explicitly Modal-Damping Suites Only!
    ax = axes[2]
    heights_shown, t_stab, t_ops = [], [], []
    for Nh in [4, 8, 12]:
        ks = [k for k in xc.keys() if k.startswith(f"{Nh}st_") and k.endswith("_modal")]
        heights_shown.append(f"{Nh}-Story\n({len(ks)} modal suites)")
        t_stab.append(float(np.mean([xc[k]["stab_elapsed_s"] for k in ks])))
        t_ops.append(float(np.mean([xc[k]["ops_elapsed_s"] for k in ks])))
    x = np.arange(len(heights_shown))
    w = 0.35
    ax.bar(x - w / 2, t_ops, width=w, color="#888888", edgecolor="white", label="OpenSeesPy 3.8.0 (24 workers)")
    ax.bar(x + w / 2, t_stab, width=w, color=PAL["omega_upper"], edgecolor="white", label="Stabileo Rust + Rayon (24 threads)")
    ax.set_yscale("log")
    for i in range(len(heights_shown)):
        sp = t_ops[i] / t_stab[i]
        ax.text(x[i] + w / 2, t_stab[i] * 1.18, f"{t_stab[i]:.0f}s\n({sp:.1f}x)",
                ha="center", va="bottom", fontsize=7.6, fontweight="bold", color=PAL["omega_upper"])
        ax.text(x[i] - w / 2, t_ops[i] * 1.12, f"{t_ops[i]:.0f}s",
                ha="center", va="bottom", fontsize=7.6, color="#444444")
    ax.set_xticks(x)
    ax.set_xticklabels(heights_shown, fontsize=8.0)
    ax.set_ylim(10, max(t_ops) * 4.2)
    ax.legend(loc="upper left", frameon=True, framealpha=0.94, fontsize=7.5)
    ax.set_ylabel("Mean Wall-Clock Time per 149-Record Suite [s]")
    ax.set_title("(c) Throughput — Modal-Damping Suites Only")

    save_fig(fig, "fig1_legendre_and_verification")


def make_fig2(stab_v3, summ):
    """Fig 2: 8-Story 3-bay AISC SMF 149-record fragility, story localization (all 6 laws), and paired fixed-period gains."""
    fig, axes = plt.subplots(1, 3, figsize=(14.8, 4.6), constrained_layout=True)
    core = stab_v3["core_matrix"]
    ct = summ["core_table"]
    order = ["baseline", "park_medina", "asce_k2", "chao_goel_lee", "omega_iso", "omega_upper"]

    # Panel (a): Collapse fragility curves (8-story, modal damping)
    ax = axes[0]
    sa_grid = np.linspace(0.05, 1.80, 300)
    for var in order:
        s = core[f"8st_{var}_modal"]
        vals = np.sort(np.array(s["per_record_sa_coll_g"]))
        emp_p = (np.arange(1, len(vals) + 1) - 0.5) / len(vals)
        mu_ln = float(np.mean(np.log(vals)))
        sig_ln = float(np.std(np.log(vals), ddof=1))
        fit_p = norm_cdf((np.log(sa_grid) - mu_ln) / sig_ln)
        lw = 2.4 if "omega" in var else 1.7
        ax.step(vals, emp_p, where="post", color=PAL[var], lw=0.8, alpha=0.40)
        ax.plot(sa_grid, fit_p, color=PAL[var], lw=lw,
                label=f"{LABELS[var]} ({math.exp(mu_ln):.3f}g, $\\beta={sig_ln:.2f}$)")
    ax.axhline(0.50, color=PAL["gray"], lw=0.9, ls=":")
    ax.set_xlabel(r"Own-Period Collapse Intensity $S_a(T_1, 5\%)$ [g]")
    ax.set_ylabel(r"Probability of Threshold Crossing $P(C \mid S_a)$")
    ax.set_xlim(0.05, 1.65)
    ax.set_ylim(0.0, 1.02)
    ax.set_title("(a) 8-Story Collapse Fragility (Modal 5%, 149 Recs)")
    ax.legend(loc="lower right", frameon=True, framealpha=0.94, fontsize=6.6)

    # Panel (b): Story-by-story collapse localization histogram (ALL 6 LAWS, 100% adjudicated physical IDR>=10%!)
    ax = axes[1]
    stories = np.arange(1, 9)
    m_bars = len(order)
    w = 0.84 / m_bars
    offsets = [(i - 0.5 * (m_bars - 1)) * w for i in range(m_bars)]
    for var, off in zip(order, offsets):
        hist = ct[f"8st_{var}_modal"]["story_hist"]
        ax.bar(stories + off, hist, width=w, color=PAL[var], edgecolor="white", linewidth=0.30, label=LABELS[var])
    ax.axvline(4.5, color=PAL["dark"], lw=1.1, ls="--")
    ax.text(4.68, 156, "Upper-half zone\n(Stories 5–8)", fontsize=7.8, color=PAL["baseline"], fontweight="bold", va="top")
    ax.text(8 + offsets[0], ct["8st_baseline_modal"]["story_hist"][7] + 3,
            f"{ct['8st_baseline_modal']['story_hist'][7]}", ha="center", va="bottom",
            fontsize=7.0, fontweight="bold", color=PAL["baseline"])
    idx_iso = order.index("omega_iso")
    ax.text(1 + offsets[idx_iso], ct["8st_omega_iso_modal"]["story_hist"][0] + 3,
            f"{ct['8st_omega_iso_modal']['story_hist'][0]}", ha="center", va="bottom",
            fontsize=7.0, fontweight="bold", color=PAL["omega_iso"])
    ax.set_xticks(stories)
    ax.set_xlabel("Governing Collapse Story (Adjudicated IDR $\\geq 10\\%$)")
    ax.set_ylabel("Record Count (out of 149 Records)")
    ax.set_ylim(0, 168)
    ax.set_title("(b) Collapse Localization — All Six Laws (8-Story Modal)")
    ax.legend(loc="center", bbox_to_anchor=(0.48, 0.56), frameon=True, framealpha=0.95, fontsize=6.7)

    # Panel (c): PAIRED Common Fixed-Period Gains & 21-Event Clustered 95% CIs (Modal vs Rayleigh)
    ax = axes[2]
    non_base = [v for v in order if v != "baseline"]
    x = np.arange(len(non_base))
    w = 0.36
    for idx_d, (dkey, hatch) in enumerate([("modal", ""), ("rayleigh", "///")]):
        pts, lo_e, hi_e = [], [], []
        for var in non_base:
            r = ct[f"8st_{var}_{dkey}"]
            pt = r["d_Sa_GM_fixed_pct"]
            ci = r["d_Sa_GM_fixed_paired_ci95"]
            pts.append(pt)
            lo_e.append(pt - ci[0])
            hi_e.append(ci[1] - pt)
        pos = x + (-w / 2 if idx_d == 0 else w / 2)
        ax.bar(pos, pts, width=w, yerr=[lo_e, hi_e], capsize=2.5,
               color=[PAL[v] for v in non_base], alpha=(0.95 if idx_d == 0 else 0.52),
               edgecolor=PAL["dark"] if idx_d == 1 else "white", hatch=hatch, linewidth=0.55,
               error_kw=dict(ecolor=PAL["dark"], lw=0.85))
        if idx_d == 0:
            for i, var in enumerate(non_base):
                ax.text(pos[i], pts[i] + hi_e[i] + 1.8, f"{pts[i]:+.0f}%", ha="center", va="bottom",
                        fontsize=7.0, fontweight="bold", color=PAL[var])
    ax.axhline(0.0, color=PAL["dark"], lw=0.8)
    ax.set_xticks(x)
    ax.set_xticklabels([SHORT_LABELS[v] for v in non_base], fontsize=7.6)
    ax.set_ylabel(r"Paired Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_ylim(-4.0, 86.0)
    ax.set_title("(c) 8-Story Paired Fixed-Period Gains (95% CIs)")
    handles = [
        Patch(facecolor="#555555", edgecolor="white", label="Chopra–McKenna Modal 5% (labels)"),
        Patch(facecolor="#555555", alpha=0.52, edgecolor=PAL["dark"], hatch="///", label="Tangent Rayleigh ($\\beta_{K,\\mathrm{comm}}$)"),
    ]
    ax.legend(handles=handles, loc="upper left", frameon=True, framealpha=0.94, fontsize=7.2)

    save_fig(fig, "fig2_8story_fragility_and_inversion")


def make_fig3(stab_v3, summ):
    """Fig 3: Cross-height steel-vs-capacity trade-off, upper-half scaling, damping CIs, & 20-story localization."""
    fig, axes = plt.subplots(2, 2, figsize=(13.2, 9.2), constrained_layout=True)
    core = stab_v3["core_matrix"]
    ct = summ["core_table"]
    heights = [4, 8, 12, 20]
    variants = ["baseline", "park_medina", "asce_k2", "chao_goel_lee", "omega_iso", "omega_upper"]

    # Panel (a): Common Fixed-Period Steel vs. Capacity Trade-Off with Height-Specific Connecting Guides
    ax = axes[0, 0]
    ax.axvline(0.0, color=PAL["gray"], lw=1.0, ls="--")
    ax.axhline(0.0, color=PAL["gray"], lw=1.0, ls="--")
    ax.axvspan(-6.2, 0.0, ymin=0.35, ymax=1.0, color=PAL["omega_iso"], alpha=0.06)
    ax.text(-5.8, 54.0, "Zero-extra-steel\nzone ($\\Delta$steel $\\leq 0$)", fontsize=7.9, color=PAL["omega_iso"], fontweight="bold", va="top")

    # Draw subtle same-height upper Pareto envelopes (including mid_parabolic!)
    for N, ls_h in [(8, "-"), (12, "--"), (20, ":")]:
        pts_h = [(ct[f"{N}st_{v}_modal"]["d_steel_pct"], ct[f"{N}st_{v}_modal"]["d_Sa_GM_fixed_pct"])
                 for v in variants]
        pts_h.sort(key=lambda t: (t[0], -t[1]))
        env = []
        best_y = -1e9
        for px, py in pts_h:
            if py > best_y:
                env.append((px, py))
                best_y = py
        if len(env) >= 2:
            ax.plot([p[0] for p in env], [p[1] for p in env], color="#999999", lw=1.05, ls=ls_h, zorder=2,
                    label=f"{N}st Pareto env.")

    custom_off = {
        ("omega_upper", 4):    (0.30,  2.2, "left"),
        ("omega_upper", 8):    (0.28,  0.5, "left"),
        ("omega_upper", 12):   (0.28,  0.8, "left"),
        ("omega_upper", 20):   (0.28,  1.0, "left"),
        ("omega_iso", 4):      (0.28, -3.5, "left"),
        ("omega_iso", 8):      (-0.30, 1.4, "right"),
        ("omega_iso", 12):     (-0.28, -0.5, "right"),
        ("omega_iso", 20):     (0.30, -1.6, "left"),
        ("asce_k2", 4):        (0.28,  0.8, "left"),
        ("asce_k2", 8):        (0.28,  0.5, "left"),
        ("asce_k2", 12):       (0.28, -3.8, "left"),
        ("chao_goel_lee", 8):  (-0.28, 1.8, "right"),
        ("chao_goel_lee", 12): (-0.28, 1.8, "right"),
        ("chao_goel_lee", 20): (-0.30, 0.6, "right"),
        ("park_medina", 8):    (-0.28, 1.6, "right"),
        ("park_medina", 12):   (0.28, -1.0, "left"),
        ("park_medina", 20):   (0.28,  1.2, "left"),
    }
    for var in [v for v in variants if v != "baseline"]:
        for N in heights:
            r = ct[f"{N}st_{var}_modal"]
            x = r["d_steel_pct"]
            y = r["d_Sa_GM_fixed_pct"]
            sz = 46 + 5 * N
            ax.scatter([x], [y], color=PAL[var], marker=MARKERS[var], s=sz, edgecolor="white", lw=0.8, zorder=5)
            if (var == "park_medina" and N == 4) or (var == "asce_k2" and N == 20) or (var in ("chao_goel_lee", "omega_iso") and N == 4):
                continue
            lbl_txt = "4st (CGL/iso/up)" if (var == "omega_upper" and N == 4) else f"{N}st"
            dx_o, dy_o, ha = custom_off.get((var, N), (0.25, 1.2, "left"))
            ax.annotate(lbl_txt, (x, y), xytext=(x + dx_o, y + dy_o), fontsize=7.1,
                        color=PAL[var], fontweight="bold", ha=ha)
        ax.scatter([], [], color=PAL[var], marker=MARKERS[var], s=65, label=LABELS[var])
    ax.scatter([0.0], [0.0], color=PAL["baseline"], marker="o", s=78, edgecolor="white", zorder=6, label=LABELS["baseline"])
    ax.set_xlabel(r"Modeled Frame Steel Mass Change vs. ELF [%]")
    ax.set_ylabel(r"Paired Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_xlim(-6.2, 9.5)
    ax.set_ylim(-29.0, 58.0)
    ax.set_title("(a) Steel vs. Common Fixed-Period Capacity (Same-Height Envelopes)")
    ax.legend(loc="lower right", frameon=True, framealpha=0.94, fontsize=6.2, ncol=2)

    # Panel (b): Upper-half collapse fraction (%) vs building height N with slight x-jitter
    ax = axes[0, 1]
    jitters = np.linspace(-0.28, 0.28, len(variants))
    for var, jit in zip(variants, jitters):
        xs = [N + jit for N in heights]
        ys = [100.0 * ct[f"{N}st_{var}_modal"]["upper_frac"] for N in heights]
        lo = [100.0 * (ct[f"{N}st_{var}_modal"]["upper_frac"] - ct[f"{N}st_{var}_modal"]["upper_ci95"][0]) for N in heights]
        hi = [100.0 * (ct[f"{N}st_{var}_modal"]["upper_ci95"][1] - ct[f"{N}st_{var}_modal"]["upper_frac"]) for N in heights]
        ax.errorbar(xs, ys, yerr=[lo, hi], color=PAL[var], marker=MARKERS[var], lw=1.9, capsize=2.8,
                    markersize=6.0, label=LABELS[var])
    ax.set_xticks(heights)
    ax.set_xticklabels([f"{N}-Story" for N in heights])
    ax.set_ylabel("Upper-Half Threshold Crossings [%] (Stories $> N/2$)")
    ax.set_ylim(-3, 118)
    ax.set_yticks([0, 20, 40, 60, 80, 100])
    ax.set_title("(b) Upper-Half Localization vs. Frame Height (Modal 5%)")
    ax.legend(loc="upper center", frameon=True, framealpha=0.95, fontsize=6.9, ncol=2)

    # Panel (c): Modal vs Committed-Tangent Rayleigh Fixed-Period Gains WITH PAIRED 95% CIs!
    ax = axes[1, 0]
    x = np.arange(len(heights))
    w = 0.19
    series = [
        ("omega_iso",   "modal",    -1.5 * w, r"$\Omega_{\mathrm{iso}}$ (Modal)",    1.0, ""),
        ("omega_iso",   "rayleigh", -0.5 * w, r"$\Omega_{\mathrm{iso}}$ (Rayleigh)", 0.5, "///"),
        ("omega_upper", "modal",     0.5 * w, r"$\Omega_{\mathrm{upper}}$ (Modal)",  1.0, ""),
        ("omega_upper", "rayleigh",  1.5 * w, r"$\Omega_{\mathrm{upper}}$ (Rayleigh)", 0.5, "///"),
    ]
    for s_idx, (var, dmode, off, lab, alp, hat) in enumerate(series):
        vals, lo_e, hi_e = [], [], []
        for N in heights:
            r = ct[f"{N}st_{var}_{dmode}"]
            pt = r["d_Sa_GM_fixed_pct"]
            ci = r["d_Sa_GM_fixed_paired_ci95"]
            vals.append(pt); lo_e.append(pt - ci[0]); hi_e.append(ci[1] - pt)
        ax.bar(x + off, vals, width=w, yerr=[lo_e, hi_e], capsize=2.2, color=PAL[var], alpha=alp, hatch=hat,
               edgecolor=PAL["dark"] if hat else "white", lw=0.6, label=lab,
               error_kw=dict(ecolor=PAL["dark"], lw=0.8))
        for j_h, (xi, v, he) in enumerate(zip(x + off, vals, hi_e)):
            dy = 1.2 if (s_idx % 2 == 0 or j_h != 0) else 4.8
            ax.text(xi, v + he + dy, f"{v:+.0f}%", ha="center", va="bottom", fontsize=6.1,
                    color=PAL[var], fontweight="bold")
    ax.axhline(0.0, color=PAL["dark"], lw=0.9)
    ax.set_xticks(x)
    ax.set_xticklabels([f"{N}-Story" for N in heights])
    ax.set_ylim(-8, 86)
    ax.set_ylabel(r"Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_title("(c) Modal vs. Tangent-Rayleigh Fixed-Period Gains (95% CIs)")
    ax.legend(loc="upper left", frameon=True, framealpha=0.94, fontsize=7.4)

    # Panel (d): Tall-building (20-story) story collapse localization profile (100% adjudicated physical!)
    ax = axes[1, 1]
    st20 = np.arange(1, 21)
    show20 = [("baseline", 2.2, "-"), ("chao_goel_lee", 1.8, "-."), ("omega_iso", 2.2, "-"), ("omega_upper", 2.4, "-")]
    for var, lw, ls in show20:
        hist = np.array(ct[f"20st_{var}_modal"]["story_hist"], dtype=float) / 149.0 * 100.0
        ax.plot(hist, st20, color=PAL[var], lw=lw, ls=ls, marker=MARKERS[var], markersize=4.5, label=LABELS[var])
    ax.axhline(10.5, color=PAL["dark"], lw=1.0, ls="--")
    u_b = 100.0 * ct["20st_baseline_modal"]["upper_frac"]
    u_i = 100.0 * ct["20st_omega_iso_modal"]["upper_frac"]
    u_u = 100.0 * ct["20st_omega_upper_modal"]["upper_frac"]
    ax.text(17.5, 11.4, f"Upper half (Stories 11–20)\nELF: {u_b:.1f}%  $\\rightarrow$  Legendre: {u_i:.1f}–{u_u:.1f}%",
            fontsize=7.9, color=PAL["baseline"], fontweight="bold")
    ax.set_yticks([1, 5, 10, 15, 20])
    ax.set_xlim(-2, 72)
    ax.set_xlabel("Share of Threshold Crossings at Story [%] (149 Records)")
    ax.set_ylabel("20-Story Frame Story Number")
    ax.set_title("(d) 20-Story Tall SMF Collapse Localization (Modal 5%)")
    ax.legend(loc="center right", bbox_to_anchor=(0.98, 0.34), frameon=True, framealpha=0.95, fontsize=7.3)

    save_fig(fig, "fig3_height_scaling_pareto")


def make_fig4(summ):
    """Fig 4: Chronological 15/6 event split & 4 ground-motion regimes (ALL common fixed-period gains!)."""
    fig, axes = plt.subplots(1, 2, figsize=(13.6, 4.9), constrained_layout=True)
    ct = summ["core_table"]
    heights = [4, 8, 12, 20]

    # Panel (a): Fixed-Period Train 15 (1999-2018) vs Retrospective Split 6 (2019-2023)
    ax = axes[0]
    x = np.arange(len(heights))
    w = 0.20
    configs = [
        ("omega_iso",   "d_Sa_GM_train15_fixed_pct", -1.5 * w, r"$\Omega_{\mathrm{iso}}$ — 1999–2018 (15 events, 108 recs)", 0.95, ""),
        ("omega_iso",   "d_Sa_GM_ho6_fixed_pct",     -0.5 * w, r"$\Omega_{\mathrm{iso}}$ — 2019–2023 (6 events, 41 recs)",   0.55, "//"),
        ("omega_upper", "d_Sa_GM_train15_fixed_pct",  0.5 * w, r"$\Omega_{\mathrm{upper}}$ — 1999–2018 (15 events, 108 recs)", 0.95, ""),
        ("omega_upper", "d_Sa_GM_ho6_fixed_pct",      1.5 * w, r"$\Omega_{\mathrm{upper}}$ — 2019–2023 (6 events, 41 recs)",   0.55, "//"),
    ]
    for s_idx, (var, fkey, off, lab, alp, hat) in enumerate(configs):
        vals = [ct[f"{N}st_{var}_modal"][fkey] for N in heights]
        ax.bar(x + off, vals, width=w, color=PAL[var], alpha=alp, hatch=hat,
               edgecolor=PAL["dark"] if hat else "white", lw=0.6, label=lab)
        for j_h, (xi, v) in enumerate(zip(x + off, vals)):
            if v >= 0:
                dy = 1.0 if (s_idx % 2 == 0 or j_h != 0) else 4.2
                y_pos = v + dy
            else:
                y_pos = v - 4.5
            ax.text(xi, y_pos, f"{v:+.0f}%", ha="center", va="bottom", fontsize=6.4, fontweight="bold", color=PAL[var])
    ax.axhline(0.0, color=PAL["dark"], lw=0.8)
    ax.set_xticks(x)
    ax.set_xticklabels([f"{N}-Story" for N in heights])
    ax.set_ylim(-14, 72)
    ax.set_ylabel(r"Paired Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_title("(a) Chronological Split: 1999–2018 vs. 2019–2023 (Modal 5%)")
    ax.legend(loc="upper left", frameon=True, framealpha=0.95, fontsize=6.8, ncol=1)

    # Panel (b): Fixed-Period 4 Ground-Motion Regimes on 8-story & 20-story SMFs (with record AND event counts!)
    ax = axes[1]
    reg_order = ["near_fault_pulse", "subduction_long_duration", "moderate_regional", "crustal_strong"]
    reg_names = {
        "near_fault_pulse": "Near-Fault Pulse",
        "subduction_long_duration": "Subduction / Long-Dur.",
        "moderate_regional": "Moderate Regional",
        "crustal_strong": "Crustal Strong",
    }
    rinfo = ct["8st_omega_upper_modal"]["regimes_fixed"]
    reg_labels = [f"{reg_names[r]}\n({rinfo[r]['n_records']} recs, {rinfo[r]['n_events']} ev.)" for r in reg_order]
    x = np.arange(len(reg_order))
    w = 0.19
    series = [
        (8,  "omega_iso",   -1.5 * w, r"8st $\Omega_{\mathrm{iso}}$",   0.85, ""),
        (8,  "omega_upper", -0.5 * w, r"8st $\Omega_{\mathrm{upper}}$", 0.95, ""),
        (20, "omega_iso",    0.5 * w, r"20st $\Omega_{\mathrm{iso}}$",  0.52, "//"),
        (20, "omega_upper",  1.5 * w, r"20st $\Omega_{\mathrm{upper}}$",0.58, "//"),
    ]
    for N, var, off, lab, alp, hat in series:
        vals = [ct[f"{N}st_{var}_modal"]["regimes_fixed"][reg]["d_fixed_pct"] for reg in reg_order]
        ax.bar(x + off, vals, width=w, color=PAL[var], alpha=alp, hatch=hat,
               edgecolor=PAL["dark"] if hat else "white", lw=0.6, label=lab)
        for xi, v in zip(x + off, vals):
            ax.text(xi, v + 1.2, f"{v:+.0f}%", ha="center", va="bottom", fontsize=6.8, fontweight="bold", color=PAL[var])
    ax.axhline(0.0, color=PAL["dark"], lw=0.8)
    ax.set_xticks(x)
    ax.set_xticklabels(reg_labels, fontsize=7.9)
    ax.set_ylim(0, 90)
    ax.set_ylabel(r"Regime Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_title("(b) Robustness Across Four Ground-Motion Groups (Modal 5%)")
    ax.legend(loc="upper left", frameon=True, framealpha=0.95, fontsize=7.6, ncol=2)

    save_fig(fig, "fig4_generalization_and_regimes")


def make_fig5(stab_v3, summ):
    """Fig 5: Fixed-period sensitivity sweeps + ALL-ATTEMPT E_res certification + EXACT first-order MDOF drift audit."""
    fig, axes = plt.subplots(2, 2, figsize=(13.4, 9.0), constrained_layout=True)
    core = stab_v3["core_matrix"]
    sens = stab_v3["sensitivity_matrix"]
    ct = summ["core_table"]
    st = summ["sens_table"]

    # Panel (a): Amplification parameter sweep eta in {1.5, 2.0, 2.5, 3.0} (FIXED-PERIOD + rescaled 0-16% right axis!)
    ax = axes[0, 0]
    etas = [1.5, 2.0, 2.5, 3.0]
    ax2 = ax.twinx()
    for var in ["omega_upper", "omega_iso"]:
        gains = [st[f"sens_eta_{e:.1f}_{var}"]["d_fixed_pct"] for e in etas]
        uppers = [st[f"sens_eta_{e:.1f}_{var}"]["upper_pct"] for e in etas]
        ax.plot(etas, gains, color=PAL[var], lw=2.3, marker=MARKERS[var], markersize=7,
                label=f"{LABELS[var]} ($\\Delta S_a^{{\\mathrm{{GM}}}}$ fix)")
        ax2.plot(etas, uppers, color=PAL[var], lw=1.6, ls="--", marker="o", markersize=4.5, alpha=0.85,
                 label=f"{SHORT_LABELS[var]} Upper% (right)")
    ax.axvline(2.5, color=PAL["gray"], lw=1.0, ls=":")
    ax.text(2.53, 33.0, r"Nominal $\eta=2.5$", fontsize=8.0, color=PAL["gray"], fontweight="bold")
    ax.set_xlabel(r"Higher-Mode Spectral Amplification Factor $\eta$")
    ax.set_ylabel(r"8-Story Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_ylim(16, 56)
    ax2.set_ylabel("Upper-Half Threshold Crossings [%] (dashed)", color=PAL["gray"])
    ax2.spines["top"].set_visible(False)
    ax2.set_ylim(0, 16)
    ax.set_title(r"(a) Legendre Envelope Parameter Sensitivity ($\eta$)")
    h1, l1 = ax.get_legend_handles_labels()
    h2, l2 = ax2.get_legend_handles_labels()
    ax.legend(h1 + h2, l1 + l2, loc="lower left", frameon=True, framealpha=0.94, fontsize=6.9)

    # Panel (b): Structural & modeling sensitivity (theta_p, zeta, P-Delta) — FIXED-PERIOD GAINS!
    ax = axes[0, 1]
    groups = [
        (r"$\theta_p=0.015$", "sens_dp_0.015"),
        (r"$\theta_p=0.025$", "sens_dp_0.025"),
        (r"$\theta_p=0.035$", "sens_dp_0.035"),
        (r"$\zeta=2\%$",      "sens_zeta_2pct"),
        (r"$\zeta=3\%$",      "sens_zeta_3pct"),
        (r"$\zeta=5\%$",      "sens_zeta_5pct"),
        (r"$P\Delta=0.0$",    "sens_pdelta_0.0"),
        (r"$P\Delta=1.0$",    "sens_pdelta_1.0"),
        (r"$P\Delta=1.2$",    "sens_pdelta_1.2"),
    ]
    x = np.arange(len(groups))
    w = 0.36
    g_iso = [st[f"{pref}_omega_iso"]["d_fixed_pct"] for _, pref in groups]
    g_up = [st[f"{pref}_omega_upper"]["d_fixed_pct"] for _, pref in groups]
    ax.bar(x - w / 2, g_iso, width=w, color=PAL["omega_iso"], edgecolor="white", label=LABELS["omega_iso"])
    ax.bar(x + w / 2, g_up, width=w, color=PAL["omega_upper"], edgecolor="white", label=LABELS["omega_upper"])
    for xi, vu in zip(x, g_up):
        ax.text(xi + w / 2, vu + 1.2, f"+{vu:.0f}%", ha="center", va="bottom", fontsize=6.7, fontweight="bold", color=PAL["omega_upper"])
    ax.axvline(2.5, color=PAL["lgray"], lw=1.0, ls="--")
    ax.axvline(5.5, color=PAL["lgray"], lw=1.0, ls="--")
    ax.set_xticks(x)
    ax.set_xticklabels([g[0] for g in groups], rotation=28, ha="right", fontsize=7.8)
    ax.set_ylim(0, 84)
    ax.set_ylabel(r"Fixed-Period Gain $\Delta S_a^{\mathrm{GM}}(T_{1,\mathrm{base}})$ [%]")
    ax.set_title(r"(b) Ductility ($\theta_p$), Damping ($\zeta$), & Gravity ($P$–$\Delta$) Sweeps")
    ax.legend(loc="upper right", frameon=True, framealpha=0.94, fontsize=7.3)

    # Panel (c): ALL-ATTEMPT Work-Energy Residual E_res (ALL 91 labeled / 71 unique suites incl. Ablations!)
    ax = axes[1, 0]
    ablat = stab_v3["ablation_matrix"]
    n_uniq = summ["certification"]["n_unique_physical_suites"]
    n_runs = summ["certification"]["stored_suite_unique_time_histories"]
    gmax = summ["certification"]["all_attempts_eres_global_max"]
    cats = ["4st\nModal", "4st\nRayl.", "8st\nModal", "8st\nRayl.", "12st\nModal", "12st\nRayl.", "20st\nModal", "20st\nRayl.", "8st\nSens.", "8st\nAblat."]
    meds, p95s, maxs = [], [], []
    for Nh in [4, 8, 12, 20]:
        for dm in ["modal", "rayleigh"]:
            sub = [v for k, v in core.items() if k.startswith(f"{Nh}st_") and k.endswith(f"_{dm}")]
            meds.append(float(np.median([s["all_attempts_eres_median"] for s in sub])))
            p95s.append(float(np.max([s["all_attempts_eres_p95"] for s in sub])))
            maxs.append(float(np.max([s["all_attempts_eres_max"] for s in sub])))
    for group in (sens.values(), ablat.values()):
        meds.append(float(np.median([s["all_attempts_eres_median"] for s in group])))
        p95s.append(float(np.max([s["all_attempts_eres_p95"] for s in group])))
        maxs.append(float(np.max([s["all_attempts_eres_max"] for s in group])))
    xc = np.arange(len(cats))
    bw = 0.27
    ax.bar(xc - bw, meds, width=bw, color=PAL["omega_upper"], label="Median of suite-median $E_{\\mathrm{res}}$")
    ax.bar(xc,      p95s, width=bw, color=PAL["asce_k2"],     label="Max of suite 95th-pct $E_{\\mathrm{res}}$")
    ax.bar(xc + bw, maxs, width=bw, color=PAL["baseline"],    label="Observed global max $E_{\\mathrm{res}}$")
    ax.set_yscale("log")
    gmax_m, gmax_e = f"{gmax:.2e}".split("e")
    ax.axhline(1e-6, color=PAL["dark"], lw=1.1, ls="--",
               label=rf"$10^{{-6}}$ ref. (global max ${gmax_m}\times 10^{{{int(gmax_e)}}}$)")
    ax.set_xticks(xc)
    ax.set_xticklabels(cats, fontsize=7.2)
    ax.set_ylabel(r"Normalized Discrete Work Residual $E_{\mathrm{res}}$")
    ax.set_ylim(1e-15, 2e-4)
    ax.set_title(f"(c) Observed Work Residuals ({n_runs:,} Stored-Suite Runs, {n_uniq} Suites)")
    ax.legend(loc="upper left", frameon=True, framealpha=0.94, fontsize=6.2, ncol=2)

    # Panel (d): EXACT MDOF First-Order Uncapped-T1 Elastic Drift Audit — BOTH fixed-k_ELF (bars) & k(T1) (diamonds)!
    ax = axes[1, 1]
    heights = [4, 8, 12, 20]
    show_v = ["baseline", "park_medina", "chao_goel_lee", "omega_iso", "omega_upper"]
    x = np.arange(len(heights))
    w = 0.165
    offs = [(i - 0.5 * (len(show_v) - 1)) * w for i in range(len(show_v))]
    for var, off in zip(show_v, offs):
        dr_kf = [ct[f"{Nh}st_{var}_modal"]["compliance"]["drift_1st_uncapped_kfixed"] * 100.0 for Nh in heights]
        dr_kt = [ct[f"{Nh}st_{var}_modal"]["compliance"]["drift_1st_uncapped_kt1"] * 100.0 for Nh in heights]
        ax.bar(x + off, dr_kf, width=w, color=PAL[var], edgecolor="white", lw=0.4, label=LABELS[var])
        ax.scatter(x + off, dr_kt, color="white", edgecolor=PAL[var], marker="D", s=24, lw=1.1, zorder=5)
        if var in ("baseline", "park_medina", "omega_upper"):
            for xi, dr in zip(x + off, dr_kf):
                ax.text(xi, dr - 0.08, f"{dr:.2f}", ha="center", va="top", fontsize=5.8,
                        color="white", fontweight="bold", rotation=90)
    # Explicitly call out 8st k(T1) exceedances (2.004% baseline, 2.102% mid_parabolic)!
    ax.annotate("2.004%", xy=(1 + offs[0], 2.004), xytext=(1 + offs[0] - 0.25, 2.16),
                fontsize=6.2, fontweight="bold", color=PAL["baseline"], ha="center",
                arrowprops=dict(arrowstyle="->", color=PAL["baseline"], lw=0.8))
    ax.annotate("2.102%", xy=(1 + offs[1], 2.102), xytext=(1 + offs[1] + 0.12, 2.26),
                fontsize=6.2, fontweight="bold", color=PAL["park_medina"], ha="center",
                arrowprops=dict(arrowstyle="->", color=PAL["park_medina"], lw=0.8))
    ax.scatter([], [], color="white", edgecolor=PAL["dark"], marker="D", s=24, lw=1.1, label=r"$k(T_1)$ load shape")
    ax.axhline(2.0, color=PAL["dark"], lw=1.3, ls="--", label=r"2.0% ref. ($\Delta_a/\rho,\ \rho=1$)")
    ax.set_xticks(x)
    ax.set_xticklabels([f"{Nh}-Story" for Nh in heights])
    ax.set_ylabel(r"Exact 1st-Order Uncapped-$T_1$ Drift [%]")
    ax.set_ylim(0.0, 3.05)
    ax.set_title("(d) Exact First-Order MDOF Elastic Drift ($k_{\\mathrm{ELF}}$ Bars, $k(T_1)$ Diamonds)")
    ax.legend(loc="upper left", frameon=True, framealpha=0.94, fontsize=6.2, ncol=2)

    save_fig(fig, "fig5_sensitivity_and_certification")


def main():
    with open(STAB_V3_PATH) as f:
        stab_v3 = json.load(f)
    with open(STAB_V4_SUPP_PATH) as f:
        stab_v4_supp = json.load(f)
    with open(SUM_PATH) as f:
        summ = json.load(f)
    with open(ORACLE_PATH) as f:
        oracle = json.load(f)

    # Apply the 6 adjudicated physical drift_threshold endpoints + Mode-2-only ablation to stab_v3 in memory
    for adj in stab_v4_supp["adjudicated_6"]:
        sk = adj["suite_key"]
        for bucket in (stab_v3["core_matrix"], stab_v3["sensitivity_matrix"], stab_v3["ablation_matrix"]):
            if sk in bucket:
                s = bucket[sk]
                idx = s["per_record_ids"].index(adj["record_id"])
                s["per_record_sa_coll_g"][idx] = adj["sa_hi_g"]
                s["per_record_sa_lo_g"][idx] = adj["sa_lo_g"]
                s["per_record_coll_story"][idx] = adj["coll_story"]
                s["per_record_coll_cause"][idx] = adj["coll_cause"]
                break
    stab_v3["ablation_matrix"]["ablat_8st_baseline_modal_mode2_only"] = stab_v4_supp["mode2_only_ablation"]

    make_fig1(stab_v3, summ, oracle)
    make_fig2(stab_v3, summ)
    make_fig3(stab_v3, summ)
    make_fig4(summ)
    make_fig5(stab_v3, summ)
    print("All 5 Flagship C V4 publication figures generated successfully!")


if __name__ == "__main__":
    main()
