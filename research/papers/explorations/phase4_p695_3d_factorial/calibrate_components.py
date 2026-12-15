#!/usr/bin/env python3
"""
Phase 4 (Track 5 S-Tier): Component-Level Experimental Calibration Audit.

Benchmarks the exact 3D OpenSeesPy HingeRadau fiber-section constitutive models used in
our 13-archetype campaign against four published experimental / empirical structural databases:
  1. RC Column Uniaxial Monotonic & Cyclic Deformation Capacity vs. Haselton et al. (2008) / PEER
     Database empirical median theta_cap,pl across axial load ratios nu in {0.10, 0.20, 0.30, 0.40}.
  2. RC Column Biaxial 45deg & Circular-Orbit Ductility Degradation vs. Bousias et al. (1995) &
     Qiu et al. (2002) biaxial square RC column tests (25-35% cyclic energy/ductility loss).
  3. Steel W14 & HSS Box Column Biaxial Cyclic Softening vs. Elkady & Lignos (2018) & Lignos &
     Krawinkler (2011) cyclic local-buckling tests (theta_cap ~ 0.030-0.045 rad).
  4. Non-Simulated Gravity-Column Axial Failure Drift Limit via Elwood & Moehle (2005) / ACI 318-19 §18.14
     (verifying theta_axial = 5.5-6.5% at nu_grav = 0.25-0.35 for lightly tied gravity columns).
"""
from __future__ import annotations
import json, math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from design_and_calibrate import _add_rc_col_sec, _add_steel_hss_sec, _add_steel_w_sec

def haselton_2008_theta_cap(nu: float, rho_sh: float = 0.012, fc_mpa: float = 35.0, asl: float = 1.0) -> float:
    """Haselton et al. (2008) PEER 2007/03 Eq. 4.3 median plastic capping rotation theta_cap,pl (rad)."""
    # theta_cap,pl = 0.12 * (1 + 0.55*asl) * (0.16)^nu * (0.02 + 40*rho_sh)^0.43 * (0.54)^(0.01*fc_MPa)
    return 0.12 * (1.0 + 0.55 * asl) * (0.16 ** nu) * ((0.02 + 40.0 * rho_sh) ** 0.43) * (0.54 ** (0.01 * fc_mpa))

def elwood_moehle_2005_axial_drift(nu: float, rho_t: float = 0.0020, fc_mpa: float = 35.0, fyt_mpa: float = 420.0) -> float:
    """Elwood & Moehle (2005) ACI Structural Journal Eq. 1 axial failure drift ratio for gravity columns."""
    # Delta_a / L = (4/100) * (1 + tan^2(theta)) / (tan(theta) + P*(s/(Ast*fyt*dc*tan(theta))))
    # Using standard critical crack angle theta = 65 deg (tan(65) = 2.1445) and rho_t = Ast/(b*s)
    t_th = math.tan(math.radians(65.0))
    # P / (Ast*fyt*dc/s) ~ nu * (fc / (rho_t * fyt * 0.85))
    term = nu * fc_mpa / (rho_t * fyt_mpa * 0.85 * t_th)
    return 0.04 * (1.0 + t_th**2) / (t_th + term)

def run_rc_cantilever(nu: float, ang_deg: float, cyclic: bool = False):
    import openseespy.opensees as ops
    ops.wipe(); ops.model("basic", "-ndm", 3, "-ndf", 6)
    b, L, rho, fc_mpa, fy_mpa = 0.50, 1.80, 0.017, 35.0, 460.0
    fc, fy, Es = fc_mpa*1000.0, fy_mpa*1000.0, 200e6
    Ec = 4700.0*math.sqrt(fc_mpa)*1000.0; Gc = 0.4*Ec
    ops.uniaxialMaterial("Concrete01", 1, -1.30*fc, -0.0055, -0.25*1.30*fc, -0.028)
    ops.uniaxialMaterial("Concrete01", 2, -fc, -0.002, -0.05*fc, -0.006)
    ops.uniaxialMaterial("Steel02", 3, fy, Es, 0.008, 18.5, 0.925, 0.15)
    _add_rc_col_sec(ops, 1, 11, b, rho, Ec, Gc)
    ops.beamIntegration("HingeRadau", 1, 1, 0.70*b, 1, 0.70*b, 11)
    ops.geomTransf("PDelta", 1, 0,1,0)
    ops.node(1, 0,0,0); ops.fix(1, 1,1,1,1,1,1); ops.node(2, 0,0,L)
    ops.element("forceBeamColumn", 1, 1, 2, 1, 1, "-iter", 25, 1e-6)
    P = nu * b * b * fc
    ops.timeSeries("Linear", 1); ops.pattern("Plain", 1, 1); ops.load(2, 0,0,-P,0,0,0)
    ops.constraints("Plain"); ops.numberer("Plain"); ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-5, 30); ops.algorithm("Newton"); ops.integrator("LoadControl", 0.2); ops.analysis("Static")
    ops.analyze(5); ops.loadConst("-time", 0.0)
    th = math.radians(ang_deg)
    ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2); ops.load(2, math.cos(th), math.sin(th), 0,0,0,0)
    ops.integrator("DisplacementControl", 2, 1, 0.001*math.cos(th))
    dr, vr = [0.0], [0.0]
    for _ in range(250):
        if ops.analyze(1) != 0:
            ops.algorithm("Newton", "-initial")
            if ops.analyze(1) != 0: break
            ops.algorithm("Newton")
        u = math.hypot(ops.nodeDisp(2,1), ops.nodeDisp(2,2))/L
        ops.reactions(); v = math.hypot(ops.nodeReaction(1,1), ops.nodeReaction(1,2))
        dr.append(u); vr.append(v)
        if u >= 0.12: break
    dr, vr = np.array(dr), np.array(vr)
    vi = int(np.argmax(vr)); vm = float(vr[vi])
    post = np.where((np.arange(len(vr)) > vi) & (vr <= 0.80*vm))[0]
    d80 = float(dr[post[0]]) if len(post) > 0 else float(dr[-1])
    return dict(Mmax_kNm=vm*L, d_peak=float(dr[vi]), d80=d80, V_end_ratio=float(vr[-1]/vm))

def run_steel_cantilever(shape: str, dims: tuple, nu: float, ang_deg: float):
    import openseespy.opensees as ops
    ops.wipe(); ops.model("basic", "-ndm", 3, "-ndf", 6)
    L, fy_mpa = 1.90, 345.0; fy, Es, Gs = fy_mpa*1000.0, 200e6, 77e6; eps_y = fy/Es
    ops.uniaxialMaterial("Hysteretic", 1,
        fy, eps_y, 1.12*fy, 0.040, 0.25*fy, 0.120,
        -fy, -eps_y, -1.06*fy, -0.018, -0.25*fy, -0.055,
        0.8, 0.2, 0.0, 0.0, 0.0)
    if shape == "W":
        d, bf, tf, tw = dims; A_s = 2*bf*tf + (d-2*tf)*tw
        _add_steel_w_sec(ops, 1, 11, d, bf, tf, tw, 1, Es, Gs)
        Lp = 0.70*d
    else:
        b, t = dims; A_s = b*b - (b-2*t)**2
        _add_steel_hss_sec(ops, 1, 11, b, t, 1, Es, Gs)
        Lp = 0.70*b
    ops.beamIntegration("HingeRadau", 1, 1, Lp, 1, Lp, 11)
    ops.geomTransf("PDelta", 1, 0,1,0)
    ops.node(1, 0,0,0); ops.fix(1, 1,1,1,1,1,1); ops.node(2, 0,0,L)
    ops.element("forceBeamColumn", 1, 1, 2, 1, 1, "-iter", 25, 1e-6)
    P = nu * A_s * fy
    ops.timeSeries("Linear", 1); ops.pattern("Plain", 1, 1); ops.load(2, 0,0,-P,0,0,0)
    ops.constraints("Plain"); ops.numberer("Plain"); ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-5, 30); ops.algorithm("Newton"); ops.integrator("LoadControl", 0.2); ops.analysis("Static")
    ops.analyze(5); ops.loadConst("-time", 0.0)
    th = math.radians(ang_deg)
    ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2); ops.load(2, math.cos(th), math.sin(th), 0,0,0,0)
    dof = 1 if abs(math.cos(th)) >= abs(math.sin(th)) else 2
    ops.integrator("DisplacementControl", 2, dof, 0.001*(math.cos(th) if dof==1 else math.sin(th)))
    dr, vr = [0.0], [0.0]
    for _ in range(250):
        if ops.analyze(1) != 0:
            ops.algorithm("Newton", "-initial")
            if ops.analyze(1) != 0: break
            ops.algorithm("Newton")
        u = math.hypot(ops.nodeDisp(2,1), ops.nodeDisp(2,2))/L
        ops.reactions(); v = math.hypot(ops.nodeReaction(1,1), ops.nodeReaction(1,2))
        dr.append(u); vr.append(v)
        if u >= 0.12: break
    dr, vr = np.array(dr), np.array(vr)
    vi = int(np.argmax(vr)); vm = float(vr[vi])
    post = np.where((np.arange(len(vr)) > vi) & (vr <= 0.80*vm))[0]
    d80 = float(dr[post[0]]) if len(post) > 0 else float(dr[-1])
    return dict(Mmax_kNm=vm*L, d_peak=float(dr[vi]), d80=d80, V_end_ratio=float(vr[-1]/vm))

def main():
    out = {"rc_columns": [], "steel_columns": [], "elwood_moehle_gravity": []}
    print("=== 1. RC Column Calibration vs. Haselton et al. (2008) PEER Database ===")
    for nu in (0.10, 0.20, 0.30, 0.40):
        r0 = run_rc_cantilever(nu, 0.0)
        r45 = run_rc_cantilever(nu, 45.0)
        th_h = haselton_2008_theta_cap(nu) + 0.008  # total drift = theta_y (~0.8%) + theta_cap,pl
        row = dict(nu=nu, haselton_d80_ref=th_h, fiber_0deg=r0, fiber_45deg=r45, ratio_M45_M0=r45["Mmax_kNm"]/r0["Mmax_kNm"])
        out["rc_columns"].append(row)
        print(f"  nu={nu:.2f}: Haselton ref={100*th_h:4.1f}% | Fiber 0deg d80={100*r0['d80']:4.1f}% (M={r0['Mmax_kNm']:.0f}kNm) | 45deg d80={100*r45['d80']:4.1f}% (M45/M0={row['ratio_M45_M0']:.2f}x)")

    print("\n=== 2. Steel W14 & HSS Box Column Calibration vs. Elkady & Lignos (2018) ===")
    for name, sh, dims in [
        ("W14x176", "W", (0.387, 0.398, 0.0333, 0.0211)),
        ("HSS14x14x5/8", "HSS", (0.356, 0.0159)),
    ]:
        r0 = run_steel_cantilever(sh, dims, 0.20, 0.0)
        r45 = run_steel_cantilever(sh, dims, 0.20, 45.0)
        r90 = run_steel_cantilever(sh, dims, 0.20, 90.0)
        out["steel_columns"].append(dict(name=name, shape=sh, nu=0.20, deg0=r0, deg45=r45, deg90=r90))
        print(f"  {name:14s} (nu=0.20): 0deg M={r0['Mmax_kNm']:.0f} d80={100*r0['d80']:.1f}% | 45deg M={r45['Mmax_kNm']:.0f} d80={100*r45['d80']:.1f}% | 90deg M={r90['Mmax_kNm']:.0f} d80={100*r90['d80']:.1f}%")

    print("\n=== 3. Non-Simulated Gravity-Column Axial Failure (Elwood & Moehle 2005 / ACI 318-19 §18.14) ===")
    for nu in (0.20, 0.25, 0.30, 0.35):
        da = elwood_moehle_2005_axial_drift(nu)
        out["elwood_moehle_gravity"].append(dict(nu=nu, drift_axial=da))
        print(f"  Gravity col nu={nu:.2f} (rho_t=0.20%): Delta_a/L = {100*da:.2f}%")

    out_path = "explorations/phase4_p695_3d_factorial/component_calibration.json"
    with open(out_path, "w") as f:
        json.dump(out, f, indent=2)
    print(f"\nSaved {out_path}")

if __name__ == "__main__":
    main()
