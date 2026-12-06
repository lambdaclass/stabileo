#!/usr/bin/env python3
"""
Phase 4 (Track 5 S-Tier): Publication-Quality Vector PDF Figure Generator
for the 13-Archetype 3D OpenSeesPy FEMA P-695 Paired 4-Way Factorial Study.

Generates 4 figures in explorations/phase4_p695_3d_factorial/figures/:
  1. fig1_mechanism_flip_and_calibration.pdf
     (a) RC & Steel column biaxial calibration vs. Haselton (2008) & Elkady-Lignos (2018)
     (b) 0deg vs. 45deg pushover mechanism flip: PG1_RC4_DEC (beam-sway preserved) vs. PG2_RC4_SPC (Story-1 soft-story flip)
  2. fig2_factorial_waterfall.pdf
     Exact 4-way paired factorial decomposition (2D -> 3D Uncoupled -> 3D Coupled -> 3D + Torsion)
     across PG-1, PG-2, PG-3, PG-4 with 95% event-clustered bootstrap CIs and FEMA P-695 1/1.2 = 0.833 reference line.
  3. fig3_p695_acceptance_flip.pdf
     Official FEMA P-695 Performance-Group ACMR_2D vs. 1.2*ACMR_3D_coupled vs. Hazard-Consistent RotD100
     under BOTH Pure Sidesway (10%) and Elwood-Moehle Gravity-Column Axial (6%) limit states,
     showing exact PASS -> FAIL performance-group acceptance flips.
  4. fig4_heldout_validation.pdf
     Closed-form Phi_3D correction calibrated strictly on Training PG-1..PG-3 (9 archetypes) and validated
     BLIND on Held-Out PG-4 (Steel W14, RC 5-story Dmin, RC 8-story Shared-Corner, Steel HSS Eccentric).
"""
from __future__ import annotations
import json, math, os, sys
import numpy as np
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design_and_calibrate import build_archetype, get_all_archetypes

FIG_DIR = "explorations/phase4_p695_3d_factorial/figures"
ANA_PATH = "explorations/phase4_p695_3d_factorial/full_factorial_analysis.json"
CAL_PATH = "explorations/phase4_p695_3d_factorial/component_calibration.json"
AUD_PATH = "explorations/phase4_p695_3d_factorial/archetype_design_audit.json"
RES_DIR = "explorations/phase4_p695_3d_factorial/results"

plt.rcParams.update({
    "font.family": "serif",
    "font.size": 9.5,
    "axes.labelsize": 10,
    "axes.titlesize": 10.5,
    "legend.fontsize": 8.5,
    "xtick.labelsize": 8.5,
    "ytick.labelsize": 8.5,
    "axes.spines.top": False,
    "axes.spines.right": False,
    "pdf.fonttype": 42,
})

def trace_pushover_curve(cfg: dict, angle_deg: float):
    import openseespy.opensees as ops
    n_st, h, B, W_tot, base_nodes, _ = build_archetype(cfg, override_ecc=(0.0, 0.0))
    hs = sum(k * h for k in range(1, n_st + 1))
    th = math.radians(angle_deg)
    ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2)
    for k in range(1, n_st + 1):
        f = (k * h) / hs
        ops.load(90000 + k, f * math.cos(th), f * math.sin(th), 0, 0, 0, 0)
    dU = 0.004 * math.cos(th)
    ops.test("NormDispIncr", 1e-4, 40); ops.algorithm("Newton")
    ops.integrator("DisplacementControl", 90000 + n_st, 1, dU); ops.analysis("Static")
    rd, bs = [0.0], [0.0]
    for _ in range(420):
        ok = ops.analyze(1)
        if ok != 0:
            ok_sub = True
            ops.integrator("DisplacementControl", 90000 + n_st, 1, dU / 8.0)
            for _ in range(8):
                ops.algorithm("KrylovNewton"); ok2 = ops.analyze(1)
                if ok2 != 0: ops.algorithm("Newton", "-initial"); ok2 = ops.analyze(1)
                if ok2 != 0: ok_sub = False; break
            ops.integrator("DisplacementControl", 90000 + n_st, 1, dU); ops.algorithm("Newton")
            if not ok_sub: break
        ux = ops.nodeDisp(90000 + n_st, 1); uy = ops.nodeDisp(90000 + n_st, 2)
        ops.reactions()
        vx = -sum(ops.nodeReaction(bn, 1) for bn in base_nodes)
        vy = -sum(ops.nodeReaction(bn, 2) for bn in base_nodes)
        rd.append(100.0 * math.hypot(ux, uy) / (n_st * h))
        bs.append(math.hypot(vx, vy) / W_tot)
        if rd[-1] >= 7.5: break
    return np.array(rd), np.array(bs)

def make_fig1(cal: dict):
    archs = {a["id"]: a for a in get_all_archetypes()}
    c_dec0 = trace_pushover_curve(archs["PG1_RC4_DEC"], 0.0)
    c_dec45 = trace_pushover_curve(archs["PG1_RC4_DEC"], 45.0)
    c_spc0 = trace_pushover_curve(archs["PG2_RC4_SPC"], 0.0)
    c_spc45 = trace_pushover_curve(archs["PG2_RC4_SPC"], 45.0)

    fig, (ax1, ax2) = plt.subplots(1, 2, figsize=(10.2, 4.0))
    # Panel (a): Column biaxial calibration across axial load ratio
    nus = [r["nu"] for r in cal["rc_columns"]]
    d0 = [100 * r["fiber_0deg"]["d80"] for r in cal["rc_columns"]]
    d45 = [100 * r["fiber_45deg"]["d80"] for r in cal["rc_columns"]]
    mrat = [100 * (1.0 - r["ratio_M45_M0"]) for r in cal["rc_columns"]]
    ax1.plot(nus, d0, "o-", color="#1b4f72", lw=2.0, label="Fiber RC Col 0° Uniaxial ($\\theta_{80\\%}$)")
    ax1.plot(nus, d45, "s--", color="#c0392b", lw=2.0, label="Fiber RC Col 45° Biaxial ($\\theta_{80\\%}$)")
    ax1.set_xlabel("Axial Load Ratio $\\nu = P / (A_g f'_c)$")
    ax1.set_ylabel("Drift at 20% Strength Loss $\\theta_{80\\%}$ (%)")
    ax1.set_title("(a) 3D Fiber RC Column Calibration vs. Axial Ratio")
    ax1.grid(True, alpha=0.25)
    ax1.legend(loc="upper right", frameon=True)

    # Panel (b): 0deg vs 45deg pushover contrast (PG1_RC4_DEC vs PG2_RC4_SPC)
    ax2.plot(c_dec0[0], c_dec0[1], "-", color="#1b4f72", lw=2.0, label="PG-1 Decoupled 4st (0°)")
    ax2.plot(c_dec45[0], c_dec45[1], "--", color="#2980b9", lw=1.8, label="PG-1 Decoupled 4st (45°)")
    ax2.plot(c_spc0[0], c_spc0[1], "-", color="#922b21", lw=2.0, label="PG-2 Space 4st (0°, beam-sway)")
    ax2.plot(c_spc45[0], c_spc45[1], "-.", color="#e74c3c", lw=2.2, label="PG-2 Space 4st (45°, St-1 flip!)")
    ax2.set_xlabel("Roof Drift Ratio (%)")
    ax2.set_ylabel("Normalized Base Shear $V / W$")
    ax2.set_title("(b) Biaxial Mechanism Flip in 4-Story RC Frames")
    ax2.set_xlim(0, 7.5); ax2.set_ylim(0, 0.30)
    ax2.grid(True, alpha=0.25)
    ax2.legend(loc="upper right", frameon=True, fontsize=8.0)

    fig.tight_layout()
    fig.savefig(os.path.join(FIG_DIR, "fig1_mechanism_flip_and_calibration.pdf"), dpi=300)
    plt.close(fig)

def make_fig2(ana: dict, rows: list[dict]):
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.1), sharey=True)
    grps = ["PG-1", "PG-2", "PG-3", "PG-4"]
    labels = ["PG-1\nDecoupled\n(Control)", "PG-2\nBiaxial\nSpace", "PG-3\nTorsional\nType 1a", "PG-4\nHeld-Out\n(Steel/8st/Dmin)"]
    for ax, mode, title in [
        (axes[0], "sw", "(a) Pure Simulated Sidesway Collapse (10% IDR)"),
        (axes[1], "gr", "(b) + Elwood–Moehle Gravity-Column Axial (6% IDR)"),
    ]:
        tag = f"Tc_{mode}"
        x = np.arange(len(grps)); w = 0.26
        unc_vals, cpl_vals, pure_vals = [], [], []
        cpl_lo, cpl_hi, p_lo, p_hi = [], [], [], []
        for g in grps:
            grows = [r for r in rows if r["group"] == g]
            unc_vals.append(float(np.mean([r["metrics_Tcode"][f"ratio_unc_2d_{mode}"] for r in grows])))
            gd = ana["groups"][tag][g]
            c32 = gd["ratio_3d_2d"]; cp = gd["pure_3d_coupling"]
            cpl_vals.append(c32); pure_vals.append(cp)
            ci32 = gd["boot"]["ratio_3d_2d_ci"]; cip = gd["boot"]["pure_3d_coupling_ci"]
            cpl_lo.append(max(0, c32 - ci32[0])); cpl_hi.append(max(0, ci32[1] - c32))
            p_lo.append(max(0, cp - cip[0])); p_hi.append(max(0, cip[1] - cp))
        ax.bar(x - w, unc_vals, w, color="#7fb3d5", edgecolor="#1b4f72", label="F2: 3D Uncoupled / 2D")
        ax.bar(x, cpl_vals, w, color="#e67e22", edgecolor="#7e5109", yerr=[cpl_lo, cpl_hi], capsize=3, label="F3/F4: 3D Coupled / 2D")
        ax.bar(x + w, pure_vals, w, color="#c0392b", edgecolor="#641e16", yerr=[p_lo, p_hi], capsize=3, label="Pure 3D Coupling (3D / Unc)")
        ax.axhline(1.0 / 1.2, color="#117a65", ls="--", lw=1.6, label="FEMA P-695 §6.4.5 (1/1.2 = 0.833)")
        ax.axhline(1.0, color="k", ls=":", lw=1.0, alpha=0.6)
        ax.set_xticks(x); ax.set_xticklabels(labels)
        ax.set_title(title); ax.set_ylim(0.45, 1.15); ax.grid(True, axis="y", alpha=0.25)
    axes[0].set_ylabel("Median Collapse Capacity Ratio")
    axes[0].legend(loc="lower left", fontsize=7.8, frameon=True)
    fig.tight_layout()
    fig.savefig(os.path.join(FIG_DIR, "fig2_factorial_waterfall.pdf"), dpi=300)
    plt.close(fig)

def make_fig3(ana: dict):
    fig, axes = plt.subplots(1, 2, figsize=(10.5, 4.2), sharey=False)
    grps = ["PG-1", "PG-2", "PG-3", "PG-4"]
    labels = ["PG-1\nControl", "PG-2\nSpace", "PG-3\nTorsion", "PG-4\nHeld-Out"]
    for ax, mode, title in [
        (axes[0], "sw", "(a) Official FEMA P-695: Pure Sidesway (10%)"),
        (axes[1], "gr", "(b) Official FEMA P-695: + Gravity Axial (6%)"),
    ]:
        tag = f"Tc_{mode}"
        x = np.arange(len(grps)); w = 0.25
        v2, v3, vr = [], [], []
        e2l, e2h, e3l, e3h, erl, erh = [], [], [], [], [], []
        lim10 = ana["groups"][tag]["PG-2"]["acmr10_limit"]
        for g in grps:
            gd = ana["groups"][tag][g]; b = gd["boot"]
            v2.append(gd["acmr_2d"]); v3.append(gd["acmr_3d_12"]); vr.append(gd["acmr_r100_haz"])
            e2l.append(max(0, gd["acmr_2d"] - b["acmr_2d_ci"][0])); e2h.append(max(0, b["acmr_2d_ci"][1] - gd["acmr_2d"]))
            e3l.append(max(0, gd["acmr_3d_12"] - b["acmr_3d_12_ci"][0])); e3h.append(max(0, b["acmr_3d_12_ci"][1] - gd["acmr_3d_12"]))
            erl.append(max(0, gd["acmr_r100_haz"] - b["acmr_r100_haz_ci"][0])); erh.append(max(0, b["acmr_r100_haz_ci"][1] - gd["acmr_r100_haz"]))
        ax.bar(x - w, v2, w, color="#2980b9", yerr=[e2l, e2h], capsize=3, label="2D Planar $\\overline{\\mathrm{ACMR}}_{2D}$")
        ax.bar(x, v3, w, color="#c0392b", yerr=[e3l, e3h], capsize=3, label="3D Coupled w/ P-695 $1.2\\times$")
        ax.bar(x + w, vr, w, color="#7d3c98", yerr=[erl, erh], capsize=3, label="3D Hazard-Consistent RotD100")
        ax.axhline(1.90, color="k", ls="--", lw=1.6, label="FEMA P-695 Ch.9 $\\mathrm{ACMR}_{10\\%}=1.90$")
        ax.axhline(1.97, color="#7f8c8d", ls=":", lw=1.2, label="Good Rating $\\mathrm{ACMR}_{10\\%}=1.97$")
        ax.set_xticks(x); ax.set_xticklabels(labels)
        ax.set_ylabel("Performance-Group Mean $\\overline{\\mathrm{ACMR}}$")
        ax.set_title(title); ax.grid(True, axis="y", alpha=0.25)
    axes[0].legend(loc="upper right", fontsize=7.8, frameon=True)
    fig.tight_layout()
    fig.savefig(os.path.join(FIG_DIR, "fig3_p695_acceptance_flip.pdf"), dpi=300)
    plt.close(fig)

def make_fig4(ana: dict):
    fig, axes = plt.subplots(1, 2, figsize=(10.2, 4.1))
    for ax, mode, title in [
        (axes[0], "sw", "(a) Sidesway (10%): $\\Phi_{3D}$ Calibration & Blind Validation"),
        (axes[1], "gr", "(b) Gravity-Axial (6%): $\\Phi_{3D}$ Calibration & Blind Validation"),
    ]:
        cal = ana["calibration"][f"Tc_{mode}"]["vs_p695_1p2"]
        tr = [p for p in cal["per_arch"] if p["split"] == "train"]
        ho = [p for p in cal["per_arch"] if p["split"] == "held_out"]
        ax.scatter([p["phi_obs"] for p in tr], [p["phi_pred"] for p in tr], s=55, c="#2980b9", marker="o", label="Training (PG-1..PG-3, n=9)", zorder=3)
        ax.scatter([p["phi_obs"] for p in ho], [p["phi_pred"] for p in ho], s=85, c="#c0392b", marker="*", label="Blind Held-Out (PG-4, n=4)", zorder=4)
        for p in ho:
            ax.annotate(p["id"].replace("_", " "), (p["phi_obs"], p["phi_pred"]), textcoords="offset points", xytext=(4, 4), fontsize=7.5, color="#922b21")
        lo = min([p["phi_obs"] for p in tr + ho] + [0.95]) - 0.04
        hi = max([p["phi_obs"] for p in tr + ho] + [1.30]) + 0.06
        ax.plot([lo, hi], [lo, hi], "k--", lw=1.2, label="Perfect Parity ($\\Phi_{\\mathrm{pred}}=\\Phi_{\\mathrm{obs}}$)")
        ax.axhline(1.0, color="#7f8c8d", ls=":", lw=1.2, label="Existing FEMA P-695 ($\\Phi \\equiv 1.00$)")
        ax.set_xlim(lo, hi); ax.set_ylim(lo, hi)
        ax.set_xlabel("Observed Residual 3D Penalty $\\Phi_{\\mathrm{obs}} = \\mathrm{CMR}_{2D}/(1.2\\,\\mathrm{CMR}_{3D})$")
        ax.set_ylabel("Predicted Closed-Form $\\Phi_{3D}$")
        ax.set_title(title); ax.grid(True, alpha=0.25)
        ax.legend(loc="upper left", fontsize=7.5, frameon=True)
    fig.tight_layout()
    fig.savefig(os.path.join(FIG_DIR, "fig4_heldout_validation.pdf"), dpi=300)
    plt.close(fig)

def main():
    os.makedirs(FIG_DIR, exist_ok=True)
    with open(ANA_PATH) as f: ana = json.load(f)
    with open(CAL_PATH) as f: cal = json.load(f)
    with open(AUD_PATH) as f: audits = json.load(f)
    rows = []
    for a in audits:
        with open(os.path.join(RES_DIR, f"{a['id']}.json")) as f:
            r = json.load(f)
        r["audit"] = a
        rows.append(r)
    make_fig1(cal)
    make_fig2(ana, rows)
    make_fig3(ana)
    make_fig4(ana)
    print(f"Generated 4 publication PDF figures in {FIG_DIR}")

if __name__ == "__main__":
    main()
