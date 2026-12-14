#!/usr/bin/env python3
"""
RANK BOOSTER #2 (OpenSeesPy 3.8.0 Independent Benchmark & Stabileo Cross-Check Export):
Real 3-Bay AISC W-Section Steel Special Moment Frames (4-, 8-, and 12-Story)
with Lignos-Krawinkler IMKBilin Plastic Hinges, Leaning P-Delta Column,
Chopra-McKenna Modal Damping vs Tangent Rayleigh Damping, Park-Medina (2007) Baseline,
15-Event / 6-Event Held-Out Validation, and Exact JSON Model Export for Stabileo.

Outputs:
  explorations/rank_boosters/opensees_fema_p695/results.json
  explorations/rank_boosters/opensees_fema_p695/stabileo_crosscheck_models.json
"""

import json
import math
import os
import time
from collections import defaultdict
from concurrent.futures import ProcessPoolExecutor

import numpy as np
import openseespy.opensees as ops

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(OUT_DIR, "..", "..", ".."))
G_ACC = 9.80665
E_STEEL = 200.0e9   # Pa (A992 steel)
FY_STEEL = 345.0e6  # Pa (50 ksi A992 steel)

IN = 0.0254
LBFT = 1.48816394

HELD_OUT_EVENTS = {
    "ridgecrest2019", "samos2020", "chignik2021",
    "ferndale2022", "pazarcik2023", "elbistan2023",
}

def _sec(name, w_lbft, A_in2, Ix_in4, Zx_in3, d_in):
    return {
        "name": name,
        "w_kgm": w_lbft * LBFT,
        "A": A_in2 * (IN ** 2),
        "Ix": Ix_in4 * (IN ** 4),
        "Zx": Zx_in3 * (IN ** 3),
        "d": d_in * IN,
        "Mp": Zx_in3 * (IN ** 3) * FY_STEEL,
    }

# Real AISC 15th Ed. W-section beams (W14x22 up to W36x232, ordered by Mp)
AISC_BEAMS = [
    _sec("W14x22",  22,   6.49,  199,   33.2, 13.7),
    _sec("W16x26",  26,   7.68,  301,   44.2, 15.7),
    _sec("W16x31",  31,   9.13,  375,   54.0, 15.9),
    _sec("W18x35",  35,  10.3,   510,   66.5, 17.7),
    _sec("W18x40",  40,  11.8,   612,   78.4, 17.9),
    _sec("W18x50",  50,  14.7,   800,  101.0, 18.0),
    _sec("W21x50",  50,  14.7,   984,  110.0, 20.8),
    _sec("W21x57",  57,  16.7,  1170,  129.0, 21.1),
    _sec("W21x68",  68,  20.0,  1480,  160.0, 21.1),
    _sec("W24x68",  68,  20.1,  1830,  177.0, 23.7),
    _sec("W24x76",  76,  22.4,  2100,  200.0, 23.9),
    _sec("W24x84",  84,  24.7,  2370,  224.0, 24.1),
    _sec("W24x94",  94,  27.7,  2700,  254.0, 24.3),
    _sec("W27x94",  94,  27.7,  3270,  278.0, 26.9),
    _sec("W27x102", 102, 30.0,  3620,  305.0, 27.1),
    _sec("W27x114", 114, 33.5,  4080,  343.0, 27.3),
    _sec("W30x108", 108, 31.7,  4470,  346.0, 29.8),
    _sec("W30x116", 116, 34.2,  4930,  378.0, 30.0),
    _sec("W30x124", 124, 36.5,  5360,  408.0, 30.2),
    _sec("W30x132", 132, 38.9,  5770,  437.0, 30.3),
    _sec("W33x130", 130, 38.3,  6710,  467.0, 33.1),
    _sec("W33x141", 141, 41.6,  7450,  514.0, 33.3),
    _sec("W33x152", 152, 44.8,  8160,  559.0, 33.5),
    _sec("W36x150", 150, 44.2,  9040,  581.0, 35.9),
    _sec("W36x170", 170, 50.0, 10500,  668.0, 36.2),
    _sec("W36x194", 194, 57.0, 12100,  767.0, 36.5),
    _sec("W36x210", 210, 61.8, 13200,  833.0, 36.7),
    _sec("W36x232", 232, 68.1, 15000,  936.0, 37.1),
]

# Real AISC 15th Ed. W14 columns (W14x43 up to W14x605, ordered by Mp)
AISC_COLS = [
    _sec("W14x43",  43,  12.6,   428,   69.6, 13.7),
    _sec("W14x48",  48,  14.1,   484,   78.4, 13.8),
    _sec("W14x53",  53,  15.6,   541,   87.1, 13.9),
    _sec("W14x61",  61,  17.9,   640,  102.0, 13.9),
    _sec("W14x68",  68,  20.0,   722,  115.0, 14.0),
    _sec("W14x82",  82,  24.0,   881,  139.0, 14.3),
    _sec("W14x90",  90,  26.5,   999,  157.0, 14.0),
    _sec("W14x99",  99,  29.1,  1110,  173.0, 14.2),
    _sec("W14x109", 109, 32.0,  1240,  192.0, 14.3),
    _sec("W14x120", 120, 35.3,  1380,  212.0, 14.5),
    _sec("W14x132", 132, 38.8,  1530,  234.0, 14.7),
    _sec("W14x145", 145, 42.7,  1710,  260.0, 14.8),
    _sec("W14x159", 159, 46.7,  1900,  287.0, 15.0),
    _sec("W14x176", 176, 51.8,  2140,  320.0, 15.2),
    _sec("W14x193", 193, 56.8,  2400,  355.0, 15.5),
    _sec("W14x211", 211, 62.0,  2660,  390.0, 15.7),
    _sec("W14x233", 233, 68.5,  3010,  436.0, 16.0),
    _sec("W14x257", 257, 75.6,  3400,  487.0, 16.4),
    _sec("W14x283", 283, 83.3,  3840,  542.0, 16.7),
    _sec("W14x311", 311, 91.4,  4330,  603.0, 17.1),
    _sec("W14x342", 342, 101.0, 4900,  672.0, 17.5),
    _sec("W14x370", 370, 109.0, 5440,  736.0, 17.9),
    _sec("W14x398", 398, 117.0, 6000,  801.0, 18.3),
    _sec("W14x426", 426, 125.0, 6600,  869.0, 18.7),
    _sec("W14x455", 455, 134.0, 7190,  936.0, 19.0),
    _sec("W14x500", 500, 147.0, 8210, 1050.0, 19.6),
    _sec("W14x550", 550, 162.0, 9430, 1180.0, 20.2),
    _sec("W14x605", 605, 178.0, 10800, 1320.0, 20.9),
]


def pick_section(catalog, req_Mp):
    for s in catalog:
        if s["Mp"] >= req_Mp:
            return s
    return catalog[-1]


def asce_elf_shear_profile(N, k_exp):
    h = np.arange(1, N + 1, dtype=np.float64)
    w = h ** k_exp
    F = w / np.sum(w)
    V = np.cumsum(F[::-1])[::-1]
    return V / V[0]


def omega_upper_legendre(N, k_exp, T1, eta=2.5, Ts=0.6):
    g2 = eta * min(max(T1 / Ts, 1.0), math.sqrt(6.0)) * (0.8281 ** -0.4)
    g3 = eta * min(max(T1 / Ts, 1.0), math.sqrt(15.0))
    denom_base = math.sqrt(1.0 + (7.0 / 48.0 * g2) ** 2 + (11.0 / 192.0 * g3) ** 2)
    om = np.ones(N, dtype=np.float64)
    for i in range(N):
        z = i / float(N)
        v1 = 1.0 - z * z
        v2 = (7.0 / 48.0) * (1.0 - z * z) * (1.0 - 5.0 * z * z)
        v3 = (11.0 / 192.0) * (1.0 - z * z) * (21.0 * z ** 4 - 14.0 * z ** 2 + 1.0)
        num = math.sqrt(v1 * v1 + (g2 * v2) ** 2 + (g3 * v3) ** 2)
        v_elf = 1.0 - (z ** (k_exp + 1.0))
        om[i] = max(1.0, num / (v_elf * denom_base))
    return om


def park_medina_2007_profile(N, T1):
    """Park & Medina (2007, J. Struct. Eng. 133(7)) period-dependent shear profile."""
    V = np.zeros(N, dtype=np.float64)
    for i in range(N):
        z = i / float(N)
        V[i] = max(0.08, (1.0 - z ** 1.8) + 0.10 * T1 * z * (1.0 - z))
    return V / V[0]


def design_3bay_smf(N, variant="baseline", drift_overstrength=3.2):
    n_bays = 3
    L_bay = 7.2
    h_story = 3.6
    m_floor = 240.0e3
    W_tot = N * m_floor * G_ACC

    H = N * h_story
    T1_est = 1.4 * 0.0724 * (H ** 0.8)
    k_elf = min(2.0, max(1.0, 1.0 + 0.5 * (T1_est - 0.5)))

    # Realistic drift-governed steel SMF overstrength (~3.2 matching NIST GCR 10-917-8 T1)
    Cs_eff = drift_overstrength * min(1.0 / 8.0, 0.6 / (T1_est * 8.0))
    V_base = Cs_eff * W_tot

    v_elf = asce_elf_shear_profile(N, k_elf)
    if variant == "baseline":
        v_des = v_elf.copy()
    elif variant == "asce_k2":
        v_des = asce_elf_shear_profile(N, 2.0)
    elif variant == "park_medina":
        v_des = park_medina_2007_profile(N, T1_est)
    elif variant == "omega_upper":
        om = omega_upper_legendre(N, k_elf, T1_est, eta=2.5)
        v_des = v_elf * om
    elif variant == "omega_iso":
        om = omega_upper_legendre(N, k_elf, T1_est, eta=2.5)
        v_raw = v_elf * om
        v_des = v_raw * (np.sum(v_elf) / np.sum(v_raw))
    else:
        raise ValueError(variant)

    V_story = V_base * v_des
    beams = []
    for j in range(N):
        V_below = V_story[j]
        V_above = V_story[j + 1] if (j + 1) < N else 0.0
        Mp_b_req = (V_below + V_above) * h_story / (2.0 * 2.0 * n_bays)
        beams.append(pick_section(AISC_BEAMS, Mp_b_req))

    cols_int_rev, cols_ext_rev = [], []
    for j in range(N - 1, -1, -1):
        Mp_b = beams[j]["Mp"]
        if j == N - 1:
            req_int = 1.20 * (2.0 * Mp_b)
            req_ext = 1.20 * (1.0 * Mp_b)
        else:
            Mc_int_above = cols_int_rev[-1]["Mp"]
            Mc_ext_above = cols_ext_rev[-1]["Mp"]
            req_int = max(Mc_int_above, 1.20 * (2.0 * Mp_b) - Mc_int_above, 1.20 * V_story[j] * h_story / 6.0)
            req_ext = max(Mc_ext_above, 1.20 * (1.0 * Mp_b) - Mc_ext_above, 1.20 * V_story[j] * h_story / 12.0)
        cols_int_rev.append(pick_section(AISC_COLS, req_int))
        cols_ext_rev.append(pick_section(AISC_COLS, req_ext))

    cols_int = cols_int_rev[::-1]
    cols_ext = cols_ext_rev[::-1]

    steel_kg = sum(
        n_bays * L_bay * beams[j]["w_kgm"]
        + 2 * h_story * cols_ext[j]["w_kgm"]
        + 2 * h_story * cols_int[j]["w_kgm"]
        for j in range(N)
    )

    return {
        "N": N,
        "n_bays": n_bays,
        "L_bay": L_bay,
        "h_story": h_story,
        "m_floor_kg": m_floor,
        "P_floor_N": m_floor * G_ACC,
        "k_elf": float(k_elf),
        "T1_est": float(T1_est),
        "V_base_N": float(V_base),
        "variant": variant,
        "steel_tons": float(steel_kg / 1000.0),
        "beams": beams,
        "cols_ext": cols_ext,
        "cols_int": cols_int,
    }


def build_opensees_model(spec, damping_mode="modal", zeta=0.05):
    ops.wipe()
    ops.model("basic", "-ndm", 2, "-ndf", 3)

    N = spec["N"]
    n_bays = spec["n_bays"]
    n_cols = n_bays + 1
    Lb = spec["L_bay"]
    hs = spec["h_story"]
    m_fl = spec["m_floor_kg"]
    P_fl = spec["P_floor_N"]

    def jid(c, fl): return 100 * fl + 10 * c + 1
    def lid(fl): return 100 * fl + 90

    for fl in range(N + 1):
        y = fl * hs
        for c in range(n_cols):
            ops.node(jid(c, fl), c * Lb, y)
            if fl == 0:
                ops.fix(jid(c, 0), 1, 1, 1)
        ops.node(lid(fl), n_cols * Lb, y)
        if fl == 0:
            ops.fix(lid(0), 1, 1, 0)

    floor_nodes = []
    for fl in range(1, N + 1):
        master = jid(0, fl)
        floor_nodes.append(master)
        ops.mass(master, m_fl, 1e-3, 1e-3)
        for c in range(1, n_cols):
            ops.mass(jid(c, fl), 1e-3, 1e-3, 1e-3)
        ops.mass(lid(fl), 1e-3, 1e-3, 1e-3)

    ops.geomTransf("Linear", 1)
    ops.geomTransf("PDelta", 2)
    # Stiff axial diaphragm truss material (avoids OpenSees Transformation chained-equalDOF bug!)
    ops.uniaxialMaterial("Elastic", 99, E_STEEL)

    n_mod = 10.0
    next_node = 10000
    next_mat = 100
    next_ele = 1000

    def add_hinged_member(n_i, n_j, sec, L_mem, transf_tag, is_beam):
        nonlocal next_node, next_mat, next_ele
        xi, yi = ops.nodeCoord(n_i)
        xj, yj = ops.nodeCoord(n_j)
        ni_in = next_node; next_node += 1
        nj_in = next_node; next_node += 1
        ops.node(ni_in, xi, yi)
        ops.node(nj_in, xj, yj)
        ops.equalDOF(n_i, ni_in, 1, 2)
        ops.equalDOF(n_j, nj_in, 1, 2)

        I_mod = sec["Ix"] * (n_mod + 1.0) / n_mod
        Ke_sp = n_mod * 6.0 * E_STEEL * sec["Ix"] / L_mem
        Mp = sec["Mp"]
        dp = 0.025 if is_beam else 0.020
        dpc = 0.16 if is_beam else 0.14
        du = 0.40 if is_beam else 0.35
        lam_cyc = 1.0

        mat_tag = next_mat; next_mat += 1
        ops.uniaxialMaterial(
            "IMKBilin", mat_tag, Ke_sp,
            dp, dpc, du, Mp, 1.10, 0.20,
            dp, dpc, du, Mp, 1.10, 0.20,
            lam_cyc, lam_cyc, lam_cyc, 1.0, 1.0, 1.0, 1.0, 1.0,
        )
        ops.element("zeroLength", next_ele, n_i, ni_in, "-mat", mat_tag, "-dir", 6); next_ele += 1
        ops.element("zeroLength", next_ele, n_j, nj_in, "-mat", mat_tag, "-dir", 6); next_ele += 1
        ops.element("elasticBeamColumn", next_ele, ni_in, nj_in, sec["A"], E_STEEL, I_mod, transf_tag); next_ele += 1

    for st in range(N):
        for c in range(n_cols):
            sec_c = spec["cols_ext"][st] if (c == 0 or c == n_cols - 1) else spec["cols_int"][st]
            add_hinged_member(jid(c, st), jid(c, st + 1), sec_c, hs, 2, is_beam=False)
        for b in range(n_bays):
            add_hinged_member(jid(b, st + 1), jid(b + 1, st + 1), spec["beams"][st], Lb, 1, is_beam=True)
            ops.element("truss", next_ele, jid(b, st + 1), jid(b + 1, st + 1), 100.0, 99); next_ele += 1
        ops.element("truss", next_ele, jid(n_cols - 1, st + 1), lid(st + 1), 100.0, 99); next_ele += 1
        ops.element("elasticBeamColumn", next_ele, lid(st), lid(st + 1), 1.0, E_STEEL, 1e-9, 2); next_ele += 1

    ops.timeSeries("Constant", 1)
    ops.pattern("Plain", 1, 1)
    for fl in range(1, N + 1):
        ops.load(lid(fl), 0.0, -P_fl, 0.0)
    ops.constraints("Transformation")
    ops.numberer("RCM")
    ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-8, 25)
    ops.algorithm("Newton")
    ops.integrator("LoadControl", 1.0)
    ops.analysis("Static")
    if ops.analyze(1) != 0:
        raise RuntimeError("Gravity failed")
    ops.loadConst("-time", 0.0)

    n_modes = min(N, 6)
    eigs = ops.eigen(n_modes)
    omegas = [math.sqrt(max(ev, 1e-12)) for ev in eigs]
    periods = [2.0 * math.pi / w for w in omegas]

    if damping_mode == "modal":
        ops.modalDamping(zeta)
    elif damping_mode == "rayleigh_tangent":
        w1 = omegas[0]
        w3 = omegas[min(2, len(omegas) - 1)]
        a0 = 2.0 * zeta * w1 * w3 / (w1 + w3)
        a1 = 2.0 * zeta / (w1 + w3)
        # Committed-tangent Rayleigh damping (betaKcomm, Charney 2008; Chopra-McKenna 2016)
        ops.rayleigh(a0, 0.0, 0.0, a1)
    else:
        raise ValueError(damping_mode)

    return periods, floor_nodes


def sdof_sa_exact_py(ag, dt, T, zeta=0.05):
    w = 2.0 * math.pi / T
    sq = math.sqrt(1.0 - zeta * zeta)
    wd = w * sq
    n = len(ag)
    n_pad = int(math.ceil(2.0 * T / dt))
    e = math.exp(-zeta * w * dt)
    s = math.sin(wd * dt)
    c = math.cos(wd * dt)
    zs = zeta / sq
    A11 = e * (zs * s + c); A12 = e * s / wd
    A21 = -w * e * s / sq;  A22 = e * (c - zs * s)
    w2 = w * w; w3 = w2 * w
    B11 = e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt) + zeta / w) * s / wd + (2.0 * zeta / (w3 * dt) + 1.0 / w2) * c) - 2.0 * zeta / (w3 * dt)
    B12 = -e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt)) * s / wd + (2.0 * zeta / (w3 * dt)) * c) - 1.0 / w2 + 2.0 * zeta / (w3 * dt)
    B21 = -e * ((zeta * s / sq + c) / (w2 * dt) + s / (w * sq)) + 1.0 / (w2 * dt)
    B22 = e * ((zeta * s / sq + c) / (w2 * dt)) - 1.0 / (w2 * dt)
    u = 0.0; v = 0.0; umax = 0.0
    for i in range(n + n_pad - 1):
        a0 = -ag[i] if i < n else 0.0
        a1 = -ag[i + 1] if (i + 1) < n else 0.0
        un = A11 * u + A12 * v + B11 * a0 + B12 * a1
        vn = A21 * u + A22 * v + B21 * a0 + B22 * a1
        u, v = un, vn
        if abs(u) > umax:
            umax = abs(u)
    return w2 * umax


def run_single_record(spec, ag, dt, scale, damping_mode="modal", collapse_idr=0.10, record_trace=False):
    periods, floor_nodes = build_opensees_model(spec, damping_mode=damping_mode)
    N = spec["N"]
    hs = spec["h_story"]
    T1 = periods[0]

    n_pad = int(math.ceil(2.0 * T1 / dt))
    # Cap dt at 0.02s
    ag_scaled = np.concatenate([ag * scale, np.zeros(n_pad, dtype=np.float64)])
    n_steps = len(ag_scaled)

    ops.timeSeries("Path", 2, "-dt", float(dt), "-values", *ag_scaled.tolist())
    ops.pattern("UniformExcitation", 2, 1, "-accel", 2)

    ops.wipeAnalysis()
    ops.constraints("Transformation")
    ops.numberer("RCM")
    ops.system("BandGeneral")
    ops.test("NormDispIncr", 1e-5, 20)
    ops.algorithm("Newton")
    ops.integrator("Newmark", 0.5, 0.25)
    ops.analysis("Transient")

    peak_idrs = np.zeros(N, dtype=np.float64)
    collapsed = False
    coll_story = 0
    roof_trace = [] if record_trace else None

    for step in range(n_steps):
        ok = ops.analyze(1, float(dt))
        if ok != 0:
            ok_sub = 0
            for _ in range(4):
                ok_sub = ops.analyze(1, float(dt) * 0.25)
                if ok_sub != 0:
                    break
            ok = ok_sub
            if ok != 0:
                ops.algorithm("KrylovNewton")
                ok = ops.analyze(1, float(dt) * 0.25)
                ops.algorithm("Newton")
        if ok != 0:
            collapsed = True
            coll_story = int(np.argmax(peak_idrs)) + 1
            break

        u_prev = 0.0
        for j in range(N):
            u_j = float(ops.nodeDisp(floor_nodes[j], 1))
            idr = abs(u_j - u_prev) / hs
            if idr > peak_idrs[j]:
                peak_idrs[j] = idr
            if idr >= collapse_idr and not collapsed:
                collapsed = True
                coll_story = j + 1
            u_prev = u_j
        if record_trace:
            roof_trace.append(u_prev)
        if collapsed:
            break

    return collapsed, peak_idrs, coll_story, periods, roof_trace


# Worker function for multiprocessing IDA bisection across all 149 records
_GLOBAL_CATALOG = None

def _init_worker():
    global _GLOBAL_CATALOG
    npz_path = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "real_catalog_waveforms.npz")
    man_path = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "catalog_manifest.json")
    data = np.load(npz_path, allow_pickle=True)
    with open(man_path, "r") as f:
        recs = json.load(f)["records"]
    _GLOBAL_CATALOG = [
        (r["record_id"], data[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"]), float(r["dt_s"]))
        for r in recs
    ]


def _ida_worker(args):
    rec_idx, spec, damping_mode, sa_T1_raw = args
    rec_id, ag, dt = _GLOBAL_CATALOG[rec_idx]
    # Bisection on Sa(T1) [g] to 10% sidesway collapse (accuracy ~1.5% in 7 bisections after bracketing!)
    lo = 0.0
    hi = 0.5 * G_ACC  # start at 0.5 g
    last_story = 0
    for _ in range(7):
        col, _, cs, _, _ = run_single_record(spec, ag, dt, hi / sa_T1_raw, damping_mode=damping_mode)
        if col:
            last_story = cs
            break
        lo = hi
        hi *= 2.0
        if hi > 16.0 * G_ACC:
            return rec_idx, float(hi / G_ACC), 0
    for _ in range(7):
        mid = 0.5 * (lo + hi)
        col, _, cs, _, _ = run_single_record(spec, ag, dt, mid / sa_T1_raw, damping_mode=damping_mode)
        if col:
            hi = mid
            last_story = cs
        else:
            lo = mid
    return rec_idx, float(hi / G_ACC), int(last_story)


def cluster_bootstrap_ci(vals, ev_ids, stat="median", B=4000, seed=2026):
    vals = np.asarray(vals, dtype=np.float64)
    ev_map = defaultdict(list)
    for idx, ev in enumerate(ev_ids):
        ev_map[ev].append(idx)
    clusters = [np.array(idxs, dtype=np.int64) for idxs in ev_map.values()]
    n_cl = len(clusters)
    rng = np.random.default_rng(seed)
    boots = np.empty(B, dtype=np.float64)
    for b in range(B):
        chosen = rng.integers(0, n_cl, size=n_cl)
        idx = np.concatenate([clusters[c] for c in chosen])
        sample = vals[idx]
        if stat == "median":
            boots[b] = np.median(sample)
        elif stat == "mean":
            boots[b] = np.mean(sample)
        elif stat == "gm":
            boots[b] = math.exp(float(np.mean(np.log(np.maximum(sample, 1e-12)))))
    pt = float(np.median(vals)) if stat == "median" else (float(np.mean(vals)) if stat == "mean" else math.exp(float(np.mean(np.log(np.maximum(vals, 1e-12))))))
    lo, hi = np.percentile(boots, [2.5, 97.5])
    return {"point": pt, "ci95": [float(lo), float(hi)]}


def run_ida_suite(pool, spec, damping_mode, recs, wfs, dts, ev_ids):
    periods, _ = build_opensees_model(spec, damping_mode=damping_mode)
    T1 = periods[0]
    sas = [sdof_sa_exact_py(wfs[i], dts[i], T1, 0.05) for i in range(len(recs))]
    tasks = [(i, spec, damping_mode, sas[i]) for i in range(len(recs))]
    out = list(pool.map(_ida_worker, tasks))
    sa_coll_g = np.array([o[1] for o in out], dtype=np.float64)
    stories = np.array([o[2] for o in out], dtype=np.int64)
    N = spec["N"]
    upper_mask = (stories > N // 2).astype(np.float64)

    # Full 21-event stats + 15-event train / 6-event held-out split
    tr_idx = [i for i, ev in enumerate(ev_ids) if ev not in HELD_OUT_EVENTS]
    ho_idx = [i for i, ev in enumerate(ev_ids) if ev in HELD_OUT_EVENTS]

    story_hist = [int(np.sum(stories == s)) for s in range(1, N + 1)]
    return {
        "N": N,
        "variant": spec["variant"],
        "damping_mode": damping_mode,
        "steel_tons": spec["steel_tons"],
        "T1": periods[0], "T2": periods[1], "T3": periods[2],
        "beams": [b["name"] for b in spec["beams"]],
        "cols_ext": [c["name"] for c in spec["cols_ext"]],
        "cols_int": [c["name"] for c in spec["cols_int"]],
        "Sa_coll_g_median_all": cluster_bootstrap_ci(sa_coll_g, ev_ids, "median"),
        "Sa_coll_g_gm_all": cluster_bootstrap_ci(sa_coll_g, ev_ids, "gm"),
        "upper_half_coll_frac_all": cluster_bootstrap_ci(upper_mask, ev_ids, "mean"),
        "Sa_coll_g_gm_train15": cluster_bootstrap_ci(sa_coll_g[tr_idx], [ev_ids[i] for i in tr_idx], "gm"),
        "Sa_coll_g_gm_heldout6": cluster_bootstrap_ci(sa_coll_g[ho_idx], [ev_ids[i] for i in ho_idx], "gm"),
        "upper_half_coll_frac_heldout6": float(np.mean(upper_mask[ho_idx])),
        "story_collapse_hist": story_hist,
        "per_record_sa_coll_g": sa_coll_g.tolist(),
        "per_record_coll_story": stories.tolist(),
    }


def main():
    t0 = time.time()
    print("=" * 78, flush=True)
    print("RANK BOOSTER #2: OPENSEESPY 3.8.0 3-BAY AISC W-SECTION STEEL SMFs (149-EQ IDA)", flush=True)
    print("=" * 78, flush=True)

    npz_path = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "real_catalog_waveforms.npz")
    man_path = os.path.join(REPO_ROOT, "earthquake-benchmark", "data", "catalog_manifest.json")
    data = np.load(npz_path, allow_pickle=True)
    with open(man_path, "r") as f:
        recs = json.load(f)["records"]
    wfs = [data[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"]) for r in recs]
    dts = [float(r["dt_s"]) for r in recs]
    ev_ids = [r["record_id"].split("_")[0] for r in recs]

    results = {
        "meta": {
            "solver": f"OpenSeesPy {ops.version()}",
            "n_records": len(recs),
            "n_events": len(set(ev_ids)),
            "held_out_events": sorted(HELD_OUT_EVENTS),
            "timestamp": time.strftime("%Y-%m-%d %H:%M:%S UTC", time.gmtime()),
        },
        "benchmarks": {},
    }

    configs = [
        # 4-story 3-bay AISC SMFs under Chopra-McKenna modalDamping
        ("4st_baseline_modal",       4, "baseline",    "modal"),
        ("4st_omega_upper_modal",    4, "omega_upper", "modal"),
        # 8-story 3-bay AISC SMF: ALL 5 design laws under Chopra-McKenna modalDamping + Rayleigh betaKcomm cross-check
        ("8st_baseline_modal",       8, "baseline",    "modal"),
        ("8st_asce_k2_modal",        8, "asce_k2",     "modal"),
        ("8st_park_medina_modal",    8, "park_medina", "modal"),
        ("8st_omega_upper_modal",    8, "omega_upper", "modal"),
        ("8st_omega_iso_modal",      8, "omega_iso",   "modal"),
        ("8st_baseline_rayleigh",    8, "baseline",    "rayleigh_tangent"),
        ("8st_omega_upper_rayleigh", 8, "omega_upper", "rayleigh_tangent"),
        # 12-story 3-bay AISC SMFs under Chopra-McKenna modalDamping
        ("12st_baseline_modal",     12, "baseline",    "modal"),
        ("12st_omega_upper_modal",  12, "omega_upper", "modal"),
        ("12st_omega_iso_modal",    12, "omega_iso",   "modal"),
    ]

    n_workers = min(24, os.cpu_count() or 8)
    print(f"Launching ProcessPoolExecutor with {n_workers} workers across 149 real earthquakes...", flush=True)
    with ProcessPoolExecutor(max_workers=n_workers, initializer=_init_worker) as pool:
        for key, N, var, dmode in configs:
            tc0 = time.time()
            sp = design_3bay_smf(N, variant=var)
            res = run_ida_suite(pool, sp, dmode, recs, wfs, dts, ev_ids)
            res["elapsed_s"] = float(time.time() - tc0)
            results["benchmarks"][key] = res
            with open(os.path.join(OUT_DIR, "results.json"), "w") as f:
                json.dump(results, f, indent=2)
            base_key = f"{N}st_baseline_{dmode}"
            if base_key in results["benchmarks"]:
                b_res = results["benchmarks"][base_key]
                d_steel = 100.0 * (res["steel_tons"] - b_res["steel_tons"]) / b_res["steel_tons"]
                d_cmr = 100.0 * (res["Sa_coll_g_gm_all"]["point"] - b_res["Sa_coll_g_gm_all"]["point"]) / b_res["Sa_coll_g_gm_all"]["point"]
                d_ho = 100.0 * (res["Sa_coll_g_gm_heldout6"]["point"] - b_res["Sa_coll_g_gm_heldout6"]["point"]) / b_res["Sa_coll_g_gm_heldout6"]["point"]
            else:
                d_steel = d_cmr = d_ho = 0.0
            print(
                f"  [{key:25s}] steel={res['steel_tons']:5.2f}t ({d_steel:+5.1f}%) | T1={res['T1']:.3f}s | "
                f"Sa_GM={res['Sa_coll_g_gm_all']['point']:.3f}g ({d_cmr:+5.1f}%, HO6={d_ho:+5.1f}%) | "
                f"Upper={100*res['upper_half_coll_frac_all']['point']:4.1f}% [{100*res['upper_half_coll_frac_all']['ci95'][0]:4.1f},{100*res['upper_half_coll_frac_all']['ci95'][1]:4.1f}]% "
                f"| hist={res['story_collapse_hist']} ({res['elapsed_s']:.1f}s)",
                flush=True,
            )

    # Export exact Stabileo cross-check models + 5 reference earthquake time-histories
    print("\nExporting stabileo_crosscheck_models.json (exact AISC specs + 5 reference traces)...", flush=True)
    bench_rec_ids = [
        "izmit1999_A_YPT_HNN",
        "chichi1999_A_WNT0_HNE",
        "laquila2009_IT_AQV_HNE",
        "christchurch2011_NZ_CCCC_HN1",
        "pazarcik2023_TK_3138_HNN",
    ]
    rec_map = {r["record_id"]: i for i, r in enumerate(recs)}
    crosscheck = {
        "description": "Exact 3-Bay AISC W-Section Steel SMF models and OpenSeesPy 3.8.0 reference responses for Stabileo <1% cross-verification in Phase 3.",
        "E_steel_Pa": E_STEEL,
        "Fy_steel_Pa": FY_STEEL,
        "imk_hinge_params": {
            "n_stiffness_mod": 10.0,
            "beam": {"theta_p": 0.025, "theta_pc": 0.16, "theta_u": 0.40, "Mc_My": 1.10, "Mres_My": 0.20, "Lambda": 1.0},
            "col":  {"theta_p": 0.020, "theta_pc": 0.14, "theta_u": 0.35, "Mc_My": 1.10, "Mres_My": 0.20, "Lambda": 1.0},
        },
        "models": {},
    }
    for N in [4, 8, 12]:
        for var in ["baseline", "omega_upper"]:
            sp = design_3bay_smf(N, variant=var)
            periods, _ = build_opensees_model(sp, damping_mode="modal")
            T1 = periods[0]
            ref_runs = {}
            for rid in bench_rec_ids:
                idx = rec_map[rid]
                sa_raw = sdof_sa_exact_py(wfs[idx], dts[idx], T1, 0.05)
                # Run at Sa(T1) = 0.80 g (strong nonlinear response) and record peak story IDRs & subsampled roof disp
                scale = (0.80 * G_ACC) / sa_raw
                col, pidrs, cs, _, rtrace = run_single_record(sp, wfs[idx], dts[idx], scale, damping_mode="modal", record_trace=True)
                b_key = f"{N}st_{var}_modal"
                ida_sa_g = results["benchmarks"][b_key]["per_record_sa_coll_g"][idx]
                ida_cs = results["benchmarks"][b_key]["per_record_coll_story"][idx]
                ref_runs[rid] = {
                    "dt_s": dts[idx],
                    "Sa_T1_raw_ms2": float(sa_raw),
                    "fixed_Sa_0.8g_scale": float(scale),
                    "fixed_Sa_0.8g_collapsed": bool(col),
                    "fixed_Sa_0.8g_peak_idrs": [float(v) for v in pidrs],
                    "fixed_Sa_0.8g_roof_disp_max_m": float(max(abs(v) for v in rtrace)) if rtrace else 0.0,
                    "fixed_Sa_0.8g_roof_trace_every10": [float(v) for v in rtrace[::10]] if rtrace else [],
                    "ida_Sa_coll_g": float(ida_sa_g),
                    "ida_coll_story": int(ida_cs),
                }
            crosscheck["models"][f"{N}st_{var}"] = {
                "spec": sp,
                "periods_s": [float(p) for p in periods],
                "damping": "Chopra-McKenna modalDamping 5% on all modes",
                "reference_records": ref_runs,
            }

    results["meta"]["elapsed_seconds"] = float(time.time() - t0)
    with open(os.path.join(OUT_DIR, "results.json"), "w") as f:
        json.dump(results, f, indent=2)
    with open(os.path.join(OUT_DIR, "stabileo_crosscheck_models.json"), "w") as f:
        json.dump(crosscheck, f, indent=2)
    print(f"\nRANK BOOSTER #2 COMPLETE in {results['meta']['elapsed_seconds']:.1f}s!", flush=True)


if __name__ == "__main__":
    main()
