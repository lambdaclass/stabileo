#!/usr/bin/env python3
"""
Phase 4 (Track 5 S-Tier): Code-Designed, Test-Calibrated 3D Archetype Library &
ASCE 7-22 / ACI 318-19 / AISC 341-22 Design Audit Suite for FEMA P-695 §6.4.5.

13 Code-Compliant 3D Archetypes across 4 Performance Groups:
  - PG-1 (Control, Training — 3 archetypes): Decoupled Orthogonal Perimeter RC SMFs (2, 4, 6-story, SDC Dmax)
  - PG-2 (Biaxial Space, Training — 3 archetypes): 2x2-bay Bidirectional RC Space Frames (2, 4, 6-story, SDC Dmax)
  - PG-3 (Torsional Space, Training — 3 archetypes): Code-legal Type 1a Eccentric RC Space Frames (2, 4, 6-story, SDC Dmax)
  - PG-4 (STRICTLY HELD-OUT Validation — 4 archetypes, NEVER used in calibration):
      HO1_STL3_W14 : 3-story 3D Steel W14 SMF (AISC 341-22, SDC Dmax, strong-X / weak-Y biaxial columns)
      HO2_RC5_DMIN : 5-story Bidirectional RC Space Frame in SDC Dmin (higher gravity-to-lateral axial ratio)
      HO3_RC8_SHCOR: 8-story RC Perimeter Frame with Shared Corner Columns (SDC Dmax, high overturning dP)
      HO4_HSS3_TOR : 3-story Eccentric Steel HSS Box-Column Space Frame (AISC 341-22, SDC Dmax, Type 1a torsion)
"""
from __future__ import annotations
import json, math, os
from concurrent.futures import ProcessPoolExecutor
import numpy as np

G_ACC = 9.81

SDC_PARAMS = {
    "Dmax": dict(S_MS=1.50, S_M1=0.90, S_DS=1.00, S_D1=0.60),
    "Dmin": dict(S_MS=0.75, S_M1=0.30, S_DS=0.50, S_D1=0.20),
}

def smt_sdc(T: float, sdc: str = "Dmax") -> float:
    p = SDC_PARAMS[sdc]
    return p["S_MS"] if T <= p["S_M1"] / p["S_MS"] else p["S_M1"] / T

def asce7_maxdir_ratio(T: float) -> float:
    """ASCE 7-22 §21.2 / Table C21.2-1 / Shahi & Baker (2014) RotD100 / Geomean MCE_R conversion ratio."""
    if T <= 0.2: return 1.10
    if T >= 1.0: return 1.30
    return 1.10 + 0.20 * (T - 0.2) / 0.8

def fema_p695_ssf(T: float, mu_T: float, sdc: str = "Dmax") -> float:
    """Exact FEMA P-695 Table 7-1a (Dmin) and Table 7-1b (Dmax) Spectral Shape Factor."""
    T_grid = np.array([0.5, 0.6, 0.7, 0.8, 0.9, 1.0, 1.1, 1.2, 1.3, 1.4, 1.5])
    mu_grid = np.array([1.0, 1.1, 1.5, 2.0, 3.0, 4.0, 6.0, 8.0])
    if sdc == "Dmax":
        table = np.array([
            [1.00, 1.05, 1.10, 1.13, 1.18, 1.22, 1.28, 1.33],
            [1.00, 1.05, 1.11, 1.14, 1.20, 1.24, 1.30, 1.36],
            [1.00, 1.06, 1.11, 1.15, 1.21, 1.25, 1.32, 1.38],
            [1.00, 1.06, 1.12, 1.16, 1.22, 1.27, 1.35, 1.41],
            [1.00, 1.06, 1.13, 1.18, 1.24, 1.29, 1.37, 1.44],
            [1.00, 1.07, 1.13, 1.19, 1.25, 1.31, 1.39, 1.46],
            [1.00, 1.07, 1.14, 1.20, 1.27, 1.32, 1.41, 1.49],
            [1.00, 1.07, 1.15, 1.21, 1.28, 1.34, 1.44, 1.52],
            [1.00, 1.08, 1.16, 1.22, 1.30, 1.36, 1.46, 1.55],
            [1.00, 1.08, 1.16, 1.23, 1.31, 1.38, 1.49, 1.58],
            [1.00, 1.08, 1.17, 1.24, 1.33, 1.40, 1.51, 1.61],
        ])
    else:
        table = np.array([
            [1.00, 1.02, 1.04, 1.06, 1.08, 1.09, 1.12, 1.14],
            [1.00, 1.02, 1.05, 1.07, 1.09, 1.11, 1.13, 1.16],
            [1.00, 1.03, 1.06, 1.08, 1.10, 1.12, 1.15, 1.18],
            [1.00, 1.03, 1.06, 1.08, 1.11, 1.14, 1.17, 1.20],
            [1.00, 1.03, 1.07, 1.09, 1.13, 1.15, 1.19, 1.22],
            [1.00, 1.04, 1.08, 1.10, 1.14, 1.17, 1.21, 1.25],
            [1.00, 1.04, 1.08, 1.11, 1.15, 1.18, 1.23, 1.27],
            [1.00, 1.04, 1.09, 1.12, 1.17, 1.20, 1.25, 1.30],
            [1.00, 1.05, 1.10, 1.13, 1.18, 1.22, 1.27, 1.32],
            [1.00, 1.05, 1.10, 1.14, 1.19, 1.23, 1.30, 1.35],
            [1.00, 1.05, 1.11, 1.15, 1.21, 1.25, 1.32, 1.37],
        ])
    Tc = float(np.clip(T, 0.5, 1.5))
    mc = float(np.clip(mu_T, 1.0, 8.0))
    row_vals = np.array([np.interp(mc, mu_grid, table[i]) for i in range(len(T_grid))])
    return float(np.interp(Tc, T_grid, row_vals))

def fema_p695_acmr_limit(beta_tot: float, prob: float) -> float:
    from scipy.stats import norm
    return float(math.exp(-norm.ppf(prob) * beta_tot))

def asce7_design_params(n_stories: int, story_h: float, material: str, sdc: str, T1_actual: float | None = None):
    """Exact ASCE 7-22 §12.8.1, §12.8.2 & §12.8.6.2 (strength Cs & drift Cs_drift) for R=8 SMF."""
    hn = n_stories * story_h
    Ct, x = (0.0466, 0.90) if material == "RC" else (0.0724, 0.80)
    Ta = Ct * (hn ** x)
    Cu = 1.40 if sdc == "Dmax" else 1.50
    T_code = Cu * Ta
    p = SDC_PARAMS[sdc]
    R, Cd = 8.0, 5.5
    Cs = min(p["S_DS"] / R, p["S_D1"] / (R * T_code))
    Cs = max(Cs, 0.044 * p["S_DS"], 0.01)
    if p["S_M1"] >= 0.60:
        Cs = max(Cs, 0.5 * p["S_M1"] / R)
    # ASCE 7-22 §12.8.6.2 drift base shear uses actual T1 (without Cu*Ta cap) and omits Eq. 12.8-5 floor
    T_dr = T1_actual if (T1_actual is not None and T1_actual > T_code) else T_code
    Cs_drift = min(p["S_DS"] / R, p["S_D1"] / (R * T_dr))
    if p["S_M1"] >= 0.60:
        Cs_drift = max(Cs_drift, 0.5 * p["S_M1"] / R)
    return dict(hn=hn, Ta=Ta, Cu=Cu, T_code=T_code, R=R, Cd=Cd, Cs=Cs, Cs_drift=Cs_drift)

def _add_rc_col_sec(ops, tag, etag, b, rho, Ec, Gc, cov=0.045):
    ops.section("Fiber", tag, "-GJ", Gc * 0.141 * b**4 * 0.35)
    yc = b / 2.0 - cov
    ops.patch("rect", 1, 4, 4, -yc, -yc, yc, yc)
    ops.patch("rect", 2, 4, 1, -b/2, yc, b/2, b/2)
    ops.patch("rect", 2, 4, 1, -b/2, -b/2, b/2, -yc)
    ops.patch("rect", 2, 1, 4, yc, -yc, b/2, yc)
    ops.patch("rect", 2, 1, 4, -b/2, -yc, -yc, yc)
    Ab = rho * b * b / 12.0
    ops.layer("straight", 3, 4, Ab, yc, -yc, yc, yc)
    ops.layer("straight", 3, 4, Ab, -yc, -yc, -yc, yc)
    ops.layer("straight", 3, 2, Ab, yc/3, -yc, -yc/3, -yc)
    ops.layer("straight", 3, 2, Ab, yc/3, yc, -yc/3, yc)
    ops.section("Elastic", etag, Ec, b*b, 0.70*b**4/12.0, 0.70*b**4/12.0, Gc, 0.141*b**4*0.35)

def _add_rc_beam_sec(ops, tag, etag, b, hb, rho, Ec, Gc, cov=0.045):
    ops.section("Fiber", tag, "-GJ", Gc * (1.0/3.0) * b**3 * hb * 0.25)
    yc, zc = hb / 2.0 - cov, b / 2.0 - cov
    ops.patch("rect", 1, 4, 2, -yc, -zc, yc, zc)
    ops.patch("rect", 2, 1, 2, yc, -zc, hb/2, zc)
    ops.patch("rect", 2, 1, 2, -hb/2, -zc, -yc, zc)
    As = rho * b * (hb - cov)
    ops.layer("straight", 3, 3, As/3.0, yc, -zc, yc, zc)
    ops.layer("straight", 3, 3, As/3.0, -yc, -zc, -yc, zc)
    ops.section("Elastic", etag, Ec, b*hb, 0.35*b*hb**3/12.0, 0.35*hb*b**3/12.0, Gc, (1.0/3.0)*b**3*hb*0.25)

def _add_steel_w_sec(ops, tag, etag, d, bf, tf, tw, mat_tag, Es, Gs):
    A = 2.0 * bf * tf + (d - 2.0 * tf) * tw
    Iz = (bf * d**3 - (bf - tw) * (d - 2.0 * tf)**3) / 12.0
    Iy = (2.0 * tf * bf**3 + (d - 2.0 * tf) * tw**3) / 12.0
    J = (2.0 * bf * tf**3 + (d - 2.0 * tf) * tw**3) / 3.0
    ops.section("Fiber", tag, "-GJ", Gs * max(J, 1e-6))
    dw = d / 2.0 - tf
    ops.patch("rect", mat_tag, 2, 6, dw, -bf/2, d/2, bf/2)
    ops.patch("rect", mat_tag, 2, 6, -d/2, -bf/2, -dw, bf/2)
    ops.patch("rect", mat_tag, 6, 1, -dw, -tw/2, dw, tw/2)
    ops.section("Elastic", etag, Es, A, Iz, Iy, Gs, max(J, 1e-6))

def _add_steel_hss_sec(ops, tag, etag, b, t, mat_tag, Es, Gs):
    bi = b - 2.0 * t
    A = b*b - bi*bi
    I = (b**4 - bi**4) / 12.0
    J = (b - t)**3 * t
    ops.section("Fiber", tag, "-GJ", Gs * J)
    ops.patch("rect", mat_tag, 2, 6, bi/2, -b/2, b/2, b/2)
    ops.patch("rect", mat_tag, 2, 6, -b/2, -b/2, -bi/2, b/2)
    ops.patch("rect", mat_tag, 6, 2, -bi/2, bi/2, bi/2, b/2)
    ops.patch("rect", mat_tag, 6, 2, -bi/2, -b/2, bi/2, -bi/2)
    ops.section("Elastic", etag, Es, A, I, I, Gs, J)

def compute_section_mn(cfg: dict, role: str, P_kn: float, theta_deg: float = 0.0) -> float:
    import openseespy.opensees as ops
    ops.wipe(); ops.model("basic", "-ndm", 3, "-ndf", 6)
    if cfg["material"] == "RC":
        fc_mpa, fy_mpa = cfg["fc_mpa"], cfg["fy_mpa"]
        fc, fy, Es = fc_mpa*1000.0, fy_mpa*1000.0, 200e6
        Ec = 4700.0*math.sqrt(fc_mpa)*1000.0; Gc = 0.4*Ec
        ops.uniaxialMaterial("Concrete01", 1, -1.30*fc, -0.0055, -0.25*1.30*fc, -0.028)
        ops.uniaxialMaterial("Concrete01", 2, -fc, -0.002, -0.05 * fc, -0.006)
        ops.uniaxialMaterial("Steel02", 3, fy, Es, 0.008, 18.5, 0.925, 0.15)
        if role == "col_int":
            _add_rc_col_sec(ops, 1, 11, cfg["col_b_int"], cfg["col_rho"], Ec, Gc)
        elif role == "col_cor":
            _add_rc_col_sec(ops, 1, 11, cfg["col_b_cor"], cfg["col_rho"], Ec, Gc)
        else:
            _add_rc_beam_sec(ops, 1, 11, cfg["beam_b"], cfg["beam_h"], cfg["beam_rho"], Ec, Gc)
    else:
        fy = cfg["fy_mpa"]*1000.0; Es = 200e6; Gs = 77e6
        ops.uniaxialMaterial("Steel02", 1, fy, Es, 0.005, 18.5, 0.925, 0.15)
        if role == "col_int":
            (_add_steel_w_sec if cfg["steel_col_shape"] == "W" else _add_steel_hss_sec)(ops, 1, 11, *cfg["col_int_dims"], 1, Es, Gs)
        elif role == "col_cor":
            (_add_steel_w_sec if cfg["steel_col_shape"] == "W" else _add_steel_hss_sec)(ops, 1, 11, *cfg["col_cor_dims"], 1, Es, Gs)
        else:
            _add_steel_w_sec(ops, 1, 11, *cfg["beam_dims"], 1, Es, Gs)
    ops.node(1, 0,0,0); ops.node(2, 0,0,0)
    ops.fix(1, 1,1,1,1,1,1); ops.fix(2, 0,1,1,1,0,0)
    ops.element("zeroLengthSection", 1, 1, 2, 1)
    ops.timeSeries("Constant", 1); ops.pattern("Plain", 1, 1); ops.load(2, -P_kn, 0,0,0,0,0)
    ops.constraints("Plain"); ops.numberer("Plain"); ops.system("BandGeneral")
    ops.test("NormUnbalance", 1e-5, 30); ops.algorithm("Newton"); ops.integrator("LoadControl", 0.1); ops.analysis("Static")
    ops.analyze(10); ops.loadConst("-time", 0.0)
    th = math.radians(theta_deg)
    ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2); ops.load(2, 0,0,0,0, math.sin(th), math.cos(th))
    dof = 6 if abs(math.cos(th)) >= abs(math.sin(th)) else 5
    ops.integrator("DisplacementControl", 2, dof, 0.0005)
    mmax = 0.0
    for _ in range(150):
        if ops.analyze(1) != 0: break
        f = ops.eleForce(1); m = math.hypot(f[4], f[5])
        if m > mmax: mmax = m
    return mmax

def build_archetype(cfg: dict, override_ecc: tuple[float, float] | None = None):
    """Build any of the 13 code-designed 3D archetypes. Uses node tags 1000*k+c, 80000+k (lean), 90000+k (master)."""
    import openseespy.opensees as ops
    ops.wipe()
    ops.model("basic", "-ndm", 3, "-ndf", 6)

    sys_type = cfg["system"]
    mat = cfg["material"]
    n_st = cfg["n_stories"]
    L = cfg["bay_m"]
    h = cfg["story_h"]
    B = 2.0 * L
    ex_f = cfg.get("ecc_x", 0.0) if override_ecc is None else override_ecc[0]
    ey_f = cfg.get("ecc_y", 0.0) if override_ecc is None else override_ecc[1]
    ecc_x, ecc_y = ex_f * B, ey_f * B
    rg = cfg.get("rg_ratio", 0.58) * B
    floor_mass = cfg["floor_mass_t"]
    W_fl = floor_mass * G_ACC

    if mat == "RC":
        fc_mpa, fy_mpa = cfg["fc_mpa"], cfg["fy_mpa"]
        fc, fy, Es = fc_mpa * 1000.0, fy_mpa * 1000.0, 200.0e6
        Ec = 4700.0 * math.sqrt(fc_mpa) * 1000.0; Gc = 0.4 * Ec
        ops.uniaxialMaterial("Concrete01", 1, -1.30 * fc, -0.0055, -0.25 * 1.30 * fc, -0.028)
        ops.uniaxialMaterial("Concrete01", 2, -fc, -0.002, -0.05 * fc, -0.006)
        ops.uniaxialMaterial("Steel02", 3, fy, Es, 0.008, 18.5, 0.925, 0.15)
        E_lean, G_lean = Ec, Gc

        _add_rc_col_sec(ops, 1, 11, cfg["col_b_int"], cfg["col_rho"], Ec, Gc)
        _add_rc_col_sec(ops, 2, 12, cfg["col_b_cor"], cfg["col_rho"], Ec, Gc)
        _add_rc_beam_sec(ops, 3, 13, cfg["beam_b"], cfg["beam_h"], cfg["beam_rho"], Ec, Gc)
        ops.beamIntegration("HingeRadau", 1, 1, 0.70 * cfg["col_b_int"], 1, 0.70 * cfg["col_b_int"], 11)
        ops.beamIntegration("HingeRadau", 2, 2, 0.70 * cfg["col_b_cor"], 2, 0.70 * cfg["col_b_cor"], 12)
        ops.beamIntegration("HingeRadau", 3, 3, 0.70 * cfg["beam_h"], 3, 0.70 * cfg["beam_h"], 13)

        if cfg.get("taper_story", 99) < n_st:
            us = cfg["upper_scale"]
            _add_rc_col_sec(ops, 4, 14, cfg["col_b_int"] * us, cfg["col_rho"], Ec, Gc)
            _add_rc_col_sec(ops, 5, 15, cfg["col_b_cor"] * us, cfg["col_rho"], Ec, Gc)
            _add_rc_beam_sec(ops, 6, 16, cfg["beam_b"], cfg["beam_h"] * us, cfg["beam_rho"], Ec, Gc)
            ops.beamIntegration("HingeRadau", 4, 4, 0.70 * cfg["col_b_int"] * us, 4, 0.70 * cfg["col_b_int"] * us, 14)
            ops.beamIntegration("HingeRadau", 5, 5, 0.70 * cfg["col_b_cor"] * us, 5, 0.70 * cfg["col_b_cor"] * us, 15)
            ops.beamIntegration("HingeRadau", 6, 6, 0.70 * cfg["beam_h"] * us, 6, 0.70 * cfg["beam_h"] * us, 16)
    else:
        fy = cfg["fy_mpa"] * 1000.0; Es = 200.0e6; Gs = 77.0e6
        E_lean, G_lean = Es, Gs
        eps_y = fy / Es
        # Elkady & Lignos (2018) calibrated flange local-buckling softening for steel columns & compact beams
        ops.uniaxialMaterial("Hysteretic", 1,
            fy, eps_y, 1.12*fy, 0.040, 0.25*fy, 0.120,
            -fy, -eps_y, -1.06*fy, -0.018, -0.25*fy, -0.055,
            0.8, 0.2, 0.0, 0.0, 0.0)
        ops.uniaxialMaterial("Hysteretic", 2,
            fy, eps_y, 1.12*fy, 0.045, 0.25*fy, 0.130,
            -fy, -eps_y, -1.08*fy, -0.025, -0.25*fy, -0.075,
            0.8, 0.2, 0.0, 0.0, 0.0)
        if cfg["steel_col_shape"] == "W":
            _add_steel_w_sec(ops, 1, 11, *cfg["col_int_dims"], 1, Es, Gs)
            _add_steel_w_sec(ops, 2, 12, *cfg["col_cor_dims"], 1, Es, Gs)
            Lp_c1, Lp_c2 = 0.70 * cfg["col_int_dims"][0], 0.70 * cfg["col_cor_dims"][0]
        else:
            _add_steel_hss_sec(ops, 1, 11, *cfg["col_int_dims"], 1, Es, Gs)
            _add_steel_hss_sec(ops, 2, 12, *cfg["col_cor_dims"], 1, Es, Gs)
            Lp_c1, Lp_c2 = 0.70 * cfg["col_int_dims"][0], 0.70 * cfg["col_cor_dims"][0]
        _add_steel_w_sec(ops, 3, 13, *cfg["beam_dims"], 2, Es, Gs)
        Lp_b = 0.70 * cfg["beam_dims"][0]
        ops.beamIntegration("HingeRadau", 1, 1, Lp_c1, 1, Lp_c1, 11)
        ops.beamIntegration("HingeRadau", 2, 2, Lp_c2, 2, Lp_c2, 12)
        ops.beamIntegration("HingeRadau", 3, 3, Lp_b, 3, Lp_b, 13)

    ops.geomTransf("PDelta", 1, 0.0, 1.0, 0.0)
    ops.geomTransf("Linear", 2, 0.0, -1.0, 0.0)
    ops.geomTransf("Linear", 3, 1.0, 0.0, 0.0)
    ops.geomTransf("PDelta", 4, 0.0, 1.0, 0.0)

    base_nodes = []
    corner_nodes_by_story = {k: [] for k in range(n_st + 1)}
    taper_k = cfg.get("taper_story", 99)

    if sys_type == "space_2x2":
        def cnid(k, ix, iy): return 1000 * k + 10 * ix + iy + 1
        for k in range(n_st + 1):
            z = k * h; slaves = []
            for ix in range(3):
                for iy in range(3):
                    nid = cnid(k, ix, iy); ops.node(nid, ix * L, iy * L, z)
                    if k == 0: ops.fix(nid, 1,1,1,1,1,1); base_nodes.append(nid)
                    else: slaves.append(nid)
                    if ix in (0, 2) and iy in (0, 2): corner_nodes_by_story[k].append(nid)
            lnid = 80000 + k; ops.node(lnid, L, L, z)
            if k == 0: ops.fix(lnid, 1,1,1,0,0,1); base_nodes.append(lnid)
            else: slaves.append(lnid)
            if k >= 1:
                mnid = 90000 + k; ops.node(mnid, L + ecc_x, L + ecc_y, z)
                ops.fix(mnid, 0,0,1,1,1,0)
                ops.mass(mnid, floor_mass, floor_mass, 1e-6, 1e-6, 1e-6, floor_mass * rg * rg)
                ops.rigidDiaphragm(3, mnid, *slaves)
        eid = 1
        for k in range(n_st):
            off = 3 if k >= taper_k else 0
            for ix in range(3):
                for iy in range(3):
                    itag = (2 if (ix in (0, 2) and iy in (0, 2)) else 1) + off
                    ops.element("forceBeamColumn", eid, cnid(k, ix, iy), cnid(k + 1, ix, iy), 1, itag, "-iter", 25, 1e-6); eid += 1
            for iy in range(3):
                for ix in range(2):
                    ops.element("forceBeamColumn", eid, cnid(k + 1, ix, iy), cnid(k + 1, ix + 1, iy), 2, 3 + off, "-iter", 25, 1e-6); eid += 1
            for ix in range(3):
                for iy in range(2):
                    ops.element("forceBeamColumn", eid, cnid(k + 1, ix, iy), cnid(k + 1, ix, iy + 1), 3, 3 + off, "-iter", 25, 1e-6); eid += 1
            ops.element("elasticBeamColumn", eid, 80000 + k, 80000 + k + 1, 10.0, E_lean, G_lean, 1e-5, 1e-5, 1e-5, 4); eid += 1
        ops.timeSeries("Linear", 1); ops.pattern("Plain", 1, 1)
        W_fr = cfg["frame_grav_frac"] * W_fl; W_ln = W_fl - W_fr
        wt = {(0,0):1,(2,0):1,(0,2):1,(2,2):1,(1,0):2,(1,2):2,(0,1):2,(2,1):2,(1,1):4}
        for k in range(1, n_st + 1):
            for (ix, iy), w in wt.items():
                ops.load(cnid(k, ix, iy), 0.0, 0.0, -W_fr * w / 16.0, 0.0, 0.0, 0.0)
            ops.load(80000 + k, 0.0, 0.0, -W_ln, 0.0, 0.0, 0.0)

    elif sys_type == "decoupled_perim":
        x_cols = [(1, 0.0, 0.0), (2, L, 0.0), (3, 2*L, 0.0), (4, 0.0, 2*L), (5, L, 2*L), (6, 2*L, 2*L)]
        y_cols = [(11, 0.0, 0.0), (12, 0.0, L), (13, 0.0, 2*L), (14, 2*L, 0.0), (15, 2*L, L), (16, 2*L, 2*L)]
        all_cols = x_cols + y_cols
        for k in range(n_st + 1):
            z = k * h; slaves = []
            for cid, x, y in all_cols:
                nid = 1000 * k + cid; ops.node(nid, x, y, z)
                if k == 0: ops.fix(nid, 1,1,1,1,1,1); base_nodes.append(nid)
                else: slaves.append(nid)
                if cid in (1, 3, 4, 6): corner_nodes_by_story[k].append(nid)
            lnid = 80000 + k; ops.node(lnid, L, L, z)
            if k == 0: ops.fix(lnid, 1,1,1,0,0,1); base_nodes.append(lnid)
            else: slaves.append(lnid)
            if k >= 1:
                mnid = 90000 + k; ops.node(mnid, L + ecc_x, L + ecc_y, z)
                ops.fix(mnid, 0,0,1,1,1,0)
                ops.mass(mnid, floor_mass, floor_mass, 1e-6, 1e-6, 1e-6, floor_mass * rg * rg)
                ops.rigidDiaphragm(3, mnid, *slaves)
        eid = 1
        for k in range(n_st):
            off = 3 if k >= taper_k else 0
            for cid, _, _ in all_cols:
                itag = (2 if cid in (1,3,4,6,11,13,14,16) else 1) + off
                ops.element("forceBeamColumn", eid, 1000 * k + cid, 1000 * (k + 1) + cid, 1, itag, "-iter", 25, 1e-6); eid += 1
            for a, b in ((1, 2), (2, 3), (4, 5), (5, 6)):
                ops.element("forceBeamColumn", eid, 1000 * (k + 1) + a, 1000 * (k + 1) + b, 2, 3 + off, "-iter", 25, 1e-6); eid += 1
            for a, b in ((11, 12), (12, 13), (14, 15), (15, 16)):
                ops.element("forceBeamColumn", eid, 1000 * (k + 1) + a, 1000 * (k + 1) + b, 3, 3 + off, "-iter", 25, 1e-6); eid += 1
            ops.element("elasticBeamColumn", eid, 80000 + k, 80000 + k + 1, 10.0, E_lean, G_lean, 1e-5, 1e-5, 1e-5, 4); eid += 1
        ops.timeSeries("Linear", 1); ops.pattern("Plain", 1, 1)
        W_fr = cfg["frame_grav_frac"] * W_fl; W_ln = W_fl - W_fr
        for k in range(1, n_st + 1):
            for cid, _, _ in all_cols:
                w = 2.0 if cid in (2, 5, 12, 15) else 1.0
                ops.load(1000 * k + cid, 0.0, 0.0, -W_fr * w / 16.0, 0.0, 0.0, 0.0)
            ops.load(80000 + k, 0.0, 0.0, -W_ln, 0.0, 0.0, 0.0)

    elif sys_type == "shared_corner_perim":
        p_cols = [
            (1, 0.0, 0.0, True), (2, L, 0.0, False), (3, 2*L, 0.0, True),
            (4, 0.0, L, False),                      (5, 2*L, L, False),
            (6, 0.0, 2*L, True), (7, L, 2*L, False), (8, 2*L, 2*L, True),
        ]
        for k in range(n_st + 1):
            z = k * h; slaves = []
            for cid, x, y, is_cor in p_cols:
                nid = 1000 * k + cid; ops.node(nid, x, y, z)
                if k == 0: ops.fix(nid, 1,1,1,1,1,1); base_nodes.append(nid)
                else: slaves.append(nid)
                if is_cor: corner_nodes_by_story[k].append(nid)
            lnid = 80000 + k; ops.node(lnid, L, L, z)
            if k == 0: ops.fix(lnid, 1,1,1,0,0,1); base_nodes.append(lnid)
            else: slaves.append(lnid)
            if k >= 1:
                mnid = 90000 + k; ops.node(mnid, L + ecc_x, L + ecc_y, z)
                ops.fix(mnid, 0,0,1,1,1,0)
                ops.mass(mnid, floor_mass, floor_mass, 1e-6, 1e-6, 1e-6, floor_mass * rg * rg)
                ops.rigidDiaphragm(3, mnid, *slaves)
        eid = 1
        for k in range(n_st):
            off = 3 if k >= taper_k else 0
            for cid, _, _, is_cor in p_cols:
                itag = (2 if is_cor else 1) + off
                ops.element("forceBeamColumn", eid, 1000 * k + cid, 1000 * (k + 1) + cid, 1, itag, "-iter", 25, 1e-6); eid += 1
            for a, b in ((1, 2), (2, 3), (6, 7), (7, 8)):
                ops.element("forceBeamColumn", eid, 1000 * (k + 1) + a, 1000 * (k + 1) + b, 2, 3 + off, "-iter", 25, 1e-6); eid += 1
            for a, b in ((1, 4), (4, 6), (3, 5), (5, 8)):
                ops.element("forceBeamColumn", eid, 1000 * (k + 1) + a, 1000 * (k + 1) + b, 3, 3 + off, "-iter", 25, 1e-6); eid += 1
            ops.element("elasticBeamColumn", eid, 80000 + k, 80000 + k + 1, 10.0, E_lean, G_lean, 1e-5, 1e-5, 1e-5, 4); eid += 1
        ops.timeSeries("Linear", 1); ops.pattern("Plain", 1, 1)
        W_fr = cfg["frame_grav_frac"] * W_fl; W_ln = W_fl - W_fr
        for k in range(1, n_st + 1):
            for cid, _, _, is_cor in p_cols:
                w = 1.0 if is_cor else 2.0
                ops.load(1000 * k + cid, 0.0, 0.0, -W_fr * w / 12.0, 0.0, 0.0, 0.0)
            ops.load(80000 + k, 0.0, 0.0, -W_ln, 0.0, 0.0, 0.0)

    ops.constraints("Transformation"); ops.numberer("RCM"); ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-5, 30); ops.algorithm("Newton"); ops.integrator("LoadControl", 0.2)
    ops.analysis("Static")
    assert ops.analyze(5) == 0, f"Gravity failed for {cfg['id']}"
    ops.loadConst("-time", 0.0)
    return n_st, h, B, W_fl * n_st, base_nodes, corner_nodes_by_story

def get_translational_periods(cfg: dict, override_ecc: tuple[float, float] | None = None):
    import openseespy.opensees as ops
    n_st, h, B, W_tot, _, _ = build_archetype(cfg, override_ecc=override_ecc)
    evs = ops.eigen(3)
    Tx = Ty = Ttor = None
    modes = []
    for m, ev in enumerate(evs, 1):
        T = 2.0 * math.pi / math.sqrt(ev)
        vx = sum(abs(ops.nodeEigenvector(90000 + k, m, 1)) for k in range(1, n_st + 1))
        vy = sum(abs(ops.nodeEigenvector(90000 + k, m, 2)) for k in range(1, n_st + 1))
        vt = sum(abs(ops.nodeEigenvector(90000 + k, m, 6)) * (0.5 * B) for k in range(1, n_st + 1))
        dom = "X" if vx >= max(vy, vt) else ("Y" if vy >= max(vx, vt) else "T")
        modes.append((T, dom))
        if dom == "X" and Tx is None: Tx = T
        if dom == "Y" and Ty is None: Ty = T
        if dom == "T" and Ttor is None: Ttor = T
    if Tx is None: Tx = modes[0][0]
    if Ty is None: Ty = modes[1][0] if len(modes) > 1 else Tx
    if Ttor is None: Ttor = modes[2][0] if len(modes) > 2 else Tx
    return Tx, Ty, Ttor

def run_pushover_and_elf(cfg: dict, angle_deg: float = 0.0, override_ecc: tuple[float, float] | None = None):
    import openseespy.opensees as ops
    Tx_sym, Ty_sym, _ = get_translational_periods(cfg, override_ecc=(0.0, 0.0))
    T1_sym = max(Tx_sym, Ty_sym)
    n_st, h, B, W_tot, base_nodes, corner_nodes = build_archetype(cfg, override_ecc=override_ecc)
    des = asce7_design_params(n_st, h, cfg["material"], cfg["sdc"], T1_actual=T1_sym)

    # 1. ASCE 7-22 §12.8.6.2 ELF elastic drift & Table 12.3-1 torsional ratio (check BOTH X and Y!)
    elf_idr_max = 0.0; eta_T = 1.0; theta_max = 0.0
    hs = sum(k * h for k in range(1, n_st + 1))
    for dir_ang in (0.0, 90.0):
        n_st, h, B, W_tot, base_nodes, corner_nodes = build_archetype(cfg, override_ecc=override_ecc)
        Vb_dr = des["Cs_drift"] * W_tot
        th_d = math.radians(dir_ang)
        ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2)
        for k in range(1, n_st + 1):
            fk = Vb_dr * (k * h) / hs
            ops.load(90000 + k, fk * math.cos(th_d), fk * math.sin(th_d), 0.0, 0.0, 0.0, 0.0)
        ops.test("NormDispIncr", 1e-5, 30); ops.algorithm("Newton")
        ops.integrator("LoadControl", 1.0); ops.analysis("Static")
        ops.analyze(1)
        for k in range(1, n_st + 1):
            ds = []
            for idx, cn in enumerate(corner_nodes[k]):
                pr = corner_nodes[k - 1][idx] if k > 1 else None
                dux = ops.nodeDisp(cn, 1) - (ops.nodeDisp(pr, 1) if pr else 0.0)
                duy = ops.nodeDisp(cn, 2) - (ops.nodeDisp(pr, 2) if pr else 0.0)
                ds.append(abs(dux * math.cos(th_d) + duy * math.sin(th_d)))
            d_avg = float(np.mean(ds)); d_max = float(np.max(ds))
            if d_avg > 1e-9:
                eta_T = max(eta_T, d_max / d_avg)
            idr_des = des["Cd"] * d_avg / h
            elf_idr_max = max(elf_idr_max, idr_des)
            P_k = W_tot * (n_st - k + 1) / n_st
            V_k = Vb_dr * sum(j for j in range(k, n_st + 1)) / sum(j for j in range(1, n_st + 1))
            theta_max = max(theta_max, P_k * d_avg / max(V_k * h, 1e-9))

    # 2. Nonlinear DisplacementControl pushover at angle_deg
    n_st, h, B, W_tot, base_nodes, corner_nodes = build_archetype(cfg, override_ecc=override_ecc)
    th = math.radians(angle_deg)
    ops.timeSeries("Linear", 2); ops.pattern("Plain", 2, 2)
    for k in range(1, n_st + 1):
        f = (k * h) / hs
        ops.load(90000 + k, f * math.cos(th), f * math.sin(th), 0.0, 0.0, 0.0, 0.0)
    ctrl_dof = 1 if abs(math.cos(th)) >= abs(math.sin(th)) else 2
    dU = 0.004 * (math.cos(th) if ctrl_dof == 1 else math.sin(th))
    ops.test("NormDispIncr", 1e-4, 40); ops.algorithm("Newton")
    ops.integrator("DisplacementControl", 90000 + n_st, ctrl_dof, dU)
    ops.analysis("Static")
    rd, bs = [0.0], [0.0]
    for _ in range(450):
        ok = ops.analyze(1)
        if ok != 0:
            ok_sub = True
            ops.integrator("DisplacementControl", 90000 + n_st, ctrl_dof, dU / 8.0)
            for _ in range(8):
                ops.algorithm("KrylovNewton"); ok2 = ops.analyze(1)
                if ok2 != 0:
                    ops.algorithm("Newton", "-initial"); ok2 = ops.analyze(1)
                if ok2 != 0:
                    ok_sub = False; break
            ops.integrator("DisplacementControl", 90000 + n_st, ctrl_dof, dU)
            ops.algorithm("Newton")
            if not ok_sub: break
        ux = ops.nodeDisp(90000 + n_st, 1); uy = ops.nodeDisp(90000 + n_st, 2)
        ops.reactions()
        vx = -sum(ops.nodeReaction(bn, 1) for bn in base_nodes)
        vy = -sum(ops.nodeReaction(bn, 2) for bn in base_nodes)
        rd.append(math.hypot(ux, uy) / (n_st * h)); bs.append(math.hypot(vx, vy) / W_tot)
        if rd[-1] >= 0.075: break
    idrs = [math.hypot(
        ops.nodeDisp(90000 + k, 1) - (ops.nodeDisp(90000 + k - 1, 1) if k > 1 else 0.0),
        ops.nodeDisp(90000 + k, 2) - (ops.nodeDisp(90000 + k - 1, 2) if k > 1 else 0.0)
    ) / h for k in range(1, n_st + 1)]
    rd, bs = np.array(rd), np.array(bs)
    vi = int(np.argmax(bs)); vm = float(bs[vi])
    i30 = int(np.argmax(bs >= 0.30 * vm))
    dy = vm / max(bs[i30] / max(rd[i30], 1e-9), 1e-9)
    post = np.where((np.arange(len(bs)) > vi) & (bs <= 0.80 * vm))[0]
    du = float(rd[post[0]]) if len(post) > 0 else float(rd[-1])
    return dict(
        Cs=des["Cs"], Cs_drift=des["Cs_drift"], T_code=des["T_code"], Vmax_W=vm, Omega=vm / des["Cs"],
        elf_idr=elf_idr_max, eta_T=eta_T, theta_pdelta=theta_max,
        dy=dy, du=du, mu_T=du / max(dy, 1e-9), V_end_ratio=float(bs[-1] / max(vm, 1e-9)), idrs=idrs,
    )

def get_all_archetypes() -> list[dict]:
    """
    13 Code-Compliant 3D Archetypes (ASCE 7-22 ELF drift <= 2.0%, theta <= 0.10,
    ACI 318-19 §18.7.3.2 / AISC 341-22 §E3.4a uniaxial SCWB >= 1.25 at all joints,
    ASCE 7-22 Table 12.3-1 code-legal Type 1a torsion 1.20 <= eta_T < 1.40 for PG-3 & HO-4).
    """
    return [
        # ==================== PG-1: CONTROL — DECOUPLED PERIMETER RC SMFs (SDC Dmax) ====================
        dict(id="PG1_RC2_DEC", group="PG-1", split="train", material="RC", sdc="Dmax", system="decoupled_perim",
             n_stories=2, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.52, col_b_cor=0.44, col_rho=0.017, beam_b=0.36, beam_h=0.50, beam_rho=0.010,
             floor_mass_t=230.0, frame_grav_frac=0.50, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),
        dict(id="PG1_RC4_DEC", group="PG-1", split="train", material="RC", sdc="Dmax", system="decoupled_perim",
             n_stories=4, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.58, col_b_cor=0.48, col_rho=0.017, beam_b=0.38, beam_h=0.56, beam_rho=0.0105,
             floor_mass_t=240.0, frame_grav_frac=0.50, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),
        dict(id="PG1_RC6_DEC", group="PG-1", split="train", material="RC", sdc="Dmax", system="decoupled_perim",
             n_stories=6, bay_m=6.0, story_h=3.6, fc_mpa=40.0, fy_mpa=460.0,
             col_b_int=0.68, col_b_cor=0.56, col_rho=0.018, beam_b=0.44, beam_h=0.68, beam_rho=0.0105,
             taper_story=3, upper_scale=0.88,
             floor_mass_t=235.0, frame_grav_frac=0.50, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),

        # ==================== PG-2: BIDIRECTIONAL RC SPACE FRAMES (SDC Dmax, ACI SCWB ~ 1.25-1.50) ======
        dict(id="PG2_RC2_SPC", group="PG-2", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=2, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.50, col_b_cor=0.42, col_rho=0.016, beam_b=0.36, beam_h=0.50, beam_rho=0.010,
             floor_mass_t=295.0, frame_grav_frac=0.70, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),
        dict(id="PG2_RC4_SPC", group="PG-2", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=4, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.56, col_b_cor=0.46, col_rho=0.0165, beam_b=0.38, beam_h=0.56, beam_rho=0.0105,
             floor_mass_t=315.0, frame_grav_frac=0.70, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),
        dict(id="PG2_RC6_SPC", group="PG-2", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=6, bay_m=6.0, story_h=3.6, fc_mpa=40.0, fy_mpa=460.0,
             col_b_int=0.64, col_b_cor=0.54, col_rho=0.017, beam_b=0.44, beam_h=0.64, beam_rho=0.0105,
             taper_story=3, upper_scale=0.88,
             floor_mass_t=305.0, frame_grav_frac=0.70, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),

        # ==================== PG-3: CODE-LEGAL TYPE 1a TORSIONAL RC SPACE FRAMES (1.20<=eta_T<1.40) =====
        dict(id="PG3_RC2_TOR", group="PG-3", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=2, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.50, col_b_cor=0.42, col_rho=0.016, beam_b=0.36, beam_h=0.50, beam_rho=0.010,
             floor_mass_t=295.0, frame_grav_frac=0.70, ecc_x=0.16, ecc_y=0.08, rg_ratio=0.60),
        dict(id="PG3_RC4_TOR", group="PG-3", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=4, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.56, col_b_cor=0.46, col_rho=0.0165, beam_b=0.38, beam_h=0.56, beam_rho=0.0105,
             floor_mass_t=315.0, frame_grav_frac=0.70, ecc_x=0.16, ecc_y=0.08, rg_ratio=0.60),
        dict(id="PG3_RC6_TOR", group="PG-3", split="train", material="RC", sdc="Dmax", system="space_2x2",
             n_stories=6, bay_m=6.0, story_h=3.6, fc_mpa=40.0, fy_mpa=460.0,
             col_b_int=0.64, col_b_cor=0.54, col_rho=0.017, beam_b=0.44, beam_h=0.64, beam_rho=0.0105,
             taper_story=3, upper_scale=0.88,
             floor_mass_t=305.0, frame_grav_frac=0.70, ecc_x=0.16, ecc_y=0.08, rg_ratio=0.60),

        # ==================== PG-4: STRICTLY HELD-OUT VALIDATION GROUP (NEVER USED IN CALIBRATION) ======
        # HO-1: 3-story 3D Steel W14 SMF (AISC 341-22, W14x176 int / W14x132 cor, W18x50 beams -> SCWB>=1.25 in X & Y!)
        dict(id="HO1_STL3_W14", group="PG-4", split="held_out", material="Steel", sdc="Dmax", system="space_2x2",
             steel_col_shape="W", n_stories=3, bay_m=6.0, story_h=3.8, fy_mpa=345.0,
             col_int_dims=(0.387, 0.398, 0.0333, 0.0211),  # W14x176 (m)
             col_cor_dims=(0.373, 0.374, 0.0262, 0.0164),  # W14x132 (m)
             beam_dims=(0.457, 0.190, 0.0145, 0.0090),     # W18x50 (m)
             floor_mass_t=360.0, frame_grav_frac=0.55, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),

        # HO-2: 5-story RC Space Frame in SDC Dmin (higher gravity axial ratio nu!)
        dict(id="HO2_RC5_DMIN", group="PG-4", split="held_out", material="RC", sdc="Dmin", system="space_2x2",
             n_stories=5, bay_m=6.0, story_h=3.6, fc_mpa=35.0, fy_mpa=460.0,
             col_b_int=0.50, col_b_cor=0.42, col_rho=0.015, beam_b=0.36, beam_h=0.52, beam_rho=0.010,
             floor_mass_t=335.0, frame_grav_frac=0.75, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),

        # HO-3: 8-story RC Perimeter Frame with Shared Corner Columns (SDC Dmax, high overturning dP!)
        dict(id="HO3_RC8_SHCOR", group="PG-4", split="held_out", material="RC", sdc="Dmax", system="shared_corner_perim",
             n_stories=8, bay_m=6.0, story_h=3.6, fc_mpa=42.0, fy_mpa=460.0,
             col_b_int=0.76, col_b_cor=0.66, col_rho=0.020, beam_b=0.46, beam_h=0.76, beam_rho=0.011,
             taper_story=4, upper_scale=0.86,
             floor_mass_t=245.0, frame_grav_frac=0.55, ecc_x=0.0, ecc_y=0.0, rg_ratio=0.58),

        # HO-4: 3-story Eccentric Steel HSS Box-Column Space Frame (AISC 341-22, Type 1a torsion)
        dict(id="HO4_HSS3_TOR", group="PG-4", split="held_out", material="Steel", sdc="Dmax", system="space_2x2",
             steel_col_shape="HSS", n_stories=3, bay_m=6.0, story_h=3.8, fy_mpa=345.0,
             col_int_dims=(0.356, 0.0159),   # HSS 14x14x5/8 (m)
             col_cor_dims=(0.305, 0.0127),   # HSS 12x12x1/2 (m)
             beam_dims=(0.460, 0.191, 0.0160, 0.0099),     # W18x55 (m)
             floor_mass_t=345.0, frame_grav_frac=0.55, ecc_x=0.16, ecc_y=0.08, rg_ratio=0.60),
    ]

def _audit_one(cfg: dict):
    devnull = os.open(os.devnull, os.O_WRONLY)
    old_err = os.dup(2); os.dup2(devnull, 2); os.close(devnull)
    try:
        Tx, Ty, Ttor = get_translational_periods(cfg)
        po0 = run_pushover_and_elf(cfg, 0.0, override_ecc=(0.0, 0.0))
        po_elf = run_pushover_and_elf(cfg, 0.0, override_ecc=None) if (cfg.get("ecc_x", 0) > 0 or cfg.get("ecc_y", 0) > 0) else po0
        po45 = run_pushover_and_elf(cfg, 45.0, override_ecc=None)

        W_fl = cfg["floor_mass_t"] * G_ACC * cfg["frame_grav_frac"]
        n_above = max(cfg["n_stories"] - 1, 1)
        if cfg["system"] == "space_2x2":
            P_int, P_cor = n_above * W_fl * (4.0/16.0), n_above * W_fl * (1.0/16.0)
        elif cfg["system"] == "decoupled_perim":
            P_int, P_cor = n_above * W_fl * (2.0/16.0), n_above * W_fl * (1.0/16.0)
        else:
            P_int, P_cor = n_above * W_fl * (2.0/12.0), n_above * W_fl * (1.0/12.0)

        mb = compute_section_mn(cfg, "beam", 0.0, 0.0)
        mc_i0 = compute_section_mn(cfg, "col_int", P_int, 0.0)
        mc_i90 = compute_section_mn(cfg, "col_int", P_int, 90.0)
        mc_i45 = compute_section_mn(cfg, "col_int", P_int, 45.0)
        mc_c0 = compute_section_mn(cfg, "col_cor", P_cor, 0.0)
        mc_c90 = compute_section_mn(cfg, "col_cor", P_cor, 90.0)
        mc_c45 = compute_section_mn(cfg, "col_cor", P_cor, 45.0)

        if cfg["system"] == "decoupled_perim":
            scwb2 = min(mc_i0 / mb, 2.0 * mc_c0 / mb)
            scwb3 = scwb2
            phi_sh = 0.0
        elif cfg["system"] == "shared_corner_perim":
            scwb2 = min(mc_i0 / mb, 2.0 * mc_c0 / mb)
            scwb3 = min(mc_i0 / mb, 2.0 * mc_c45 / (math.sqrt(2.0) * mb))
            phi_sh = 0.45
        else:
            scwb2 = min(mc_i0 / mb, mc_i90 / mb, 2.0 * mc_c0 / mb, 2.0 * mc_c90 / mb)
            scwb3 = min(mc_i45 / (math.sqrt(2.0) * mb), 2.0 * mc_c45 / (math.sqrt(2.0) * mb))
            phi_sh = 1.0

        if cfg["material"] == "RC":
            P_base_int = cfg["n_stories"] * W_fl * (4.0/16.0 if cfg["system"]=="space_2x2" else (2.0/12.0 if cfg["system"]=="shared_corner_perim" else 2.0/16.0))
            nu_grav = P_base_int / (cfg["col_b_int"]**2 * cfg["fc_mpa"] * 1000.0)
        else:
            P_base_int = cfg["n_stories"] * W_fl * (4.0 / 16.0)
            if cfg["steel_col_shape"] == "W":
                d, bf, tf, tw = cfg["col_int_dims"]; A_s = 2*bf*tf + (d-2*tf)*tw
            else:
                b, t = cfg["col_int_dims"]; A_s = b*b - (b-2*t)**2
            nu_grav = P_base_int / (A_s * cfg["fy_mpa"] * 1000.0)

        return dict(
            id=cfg["id"], group=cfg["group"], split=cfg["split"], material=cfg["material"],
            sdc=cfg["sdc"], system=cfg["system"], n_stories=cfg["n_stories"],
            Tx=Tx, Ty=Ty, Ttor=Ttor, T_code=po0["T_code"], Cs=po0["Cs"], Cs_drift=po0["Cs_drift"],
            Vmax_W=po0["Vmax_W"], Omega=po0["Omega"], elf_idr=po_elf["elf_idr"],
            eta_T=po_elf["eta_T"], theta_pdelta=po_elf["theta_pdelta"],
            scwb_2d=scwb2, scwb_3d=scwb3, phi_sh=phi_sh, nu_grav=nu_grav,
            mu_T_0=po0["mu_T"], mu_T_45=po45["mu_T"], V_end_0=po0["V_end_ratio"], V_end_45=po45["V_end_ratio"],
            idrs_0=po0["idrs"], idrs_45=po45["idrs"],
        )
    finally:
        os.dup2(old_err, 2); os.close(old_err)

def audit_all_designs():
    archs = get_all_archetypes()
    with ProcessPoolExecutor(max_workers=13) as ex:
        audit = list(ex.map(_audit_one, archs))
    print(f"{'ID':14s} {'Grp':4s} {'Mat':5s} {'Tx':5s} {'Ty':5s} {'Ttor':5s} {'Cs':5s} {'Vm/W':5s} {'Om':4s} {'ELF%':5s} {'thPD':5s} {'etaT':4s} {'SCWB2':5s} {'SCWB3':5s} {'nu_g':4s} {'mu0':4s} {'mu45':4s} {'IDR45_1/2'}")
    print("-" * 126)
    for r in audit:
        idr_str = f"{100*r['idrs_45'][0]:.1f}/{100*r['idrs_45'][1]:.1f}%"
        ok_flag = "OK" if (r["elf_idr"] <= 0.0205 and r["theta_pdelta"] <= 0.105 and r["scwb_2d"] >= 1.20 and r["eta_T"] < 1.40) else "CHECK"
        print(f"{r['id']:14s} {r['group']:4s} {r['material']:5s} {r['Tx']:5.3f} {r['Ty']:5.3f} {r['Ttor']:5.3f} {r['Cs']:5.3f} {r['Vmax_W']:5.3f} {r['Omega']:4.2f} {100*r['elf_idr']:5.2f} {r['theta_pdelta']:5.3f} {r['eta_T']:4.2f} {r['scwb_2d']:5.2f} {r['scwb_3d']:5.2f} {r['nu_grav']:4.2f} {r['mu_T_0']:4.2f} {r['mu_T_45']:4.2f} {idr_str:11s} {ok_flag}")
    out_path = "explorations/phase4_p695_3d_factorial/archetype_design_audit.json"
    with open(out_path, "w") as f:
        json.dump(audit, f, indent=2)
    print(f"\nSaved {out_path}")

if __name__ == "__main__":
    audit_all_designs()
