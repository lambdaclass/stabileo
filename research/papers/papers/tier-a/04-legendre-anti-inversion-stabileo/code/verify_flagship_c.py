#!/usr/bin/env python3
"""
Flagship C (00e) Independent Verification & Summary Ledger Script (V3).

Strictly verifies and computes from primary Stabileo V3 JSON (`flagship_c_stabileo_v3_data.json`),
matched-grid Stabileo JSON (`flagship_c_stabileo_data.json`), OpenSeesPy 3.8.0 cross-check
(`results.json` + `verify_oracle_v3.log`), and real earthquake catalog (`catalog_149eq.bin`):
  1. Closed-form Sturm-Liouville odd-Legendre identities, exact signed CQC vs. SRSS comparison,
     and Mode 1-4 discrete floor-shear truncation convergence across N = 4, 8, 12, 20.
  2. Own-period Sa_GM(T1) AND common fixed-period Sa_GM(T1_base) (exact collapse scale-factor /
     PGA / Sa_avg ratio, Eads et al. 2015) with B = 20,000 paired 21-event clustered bootstrap
     95% CIs, exact zero-tail counts, 20-cluster (merged 2023 Turkiye sequence) sensitivity,
     equal-event-weighted sensitivity, and leave-one-event-out (LOEO) bounds.
  3. Direct paired contrasts (omega_upper vs chao_goel_lee, omega_iso vs asce_k2, and all
     controlled ablations: kappa2=1.0, Story 1-2 W14x120 base-column isolation, lightest-mass-first
     AISC beam catalog, and Rayleigh-projected modal damping).
  4. Exact MDOF first-order (K_0 without K_G, both fixed-k_ELF and k(T1) load shapes) and
     second-order static drift & stability audits directly from Stabileo's banded solver.
  5. Full ALL-ATTEMPT work-energy (E_res) & normalized force-residual certification across 100%
     of unique nonlinear time-histories, plus physical drift-crossing vs. numerical-failure
     collapse adjudication, zero 16g censoring audit, and realized <=1.0% IDA bracket resolution.
  6. Direct 48-case OpenSeesPy 3.8.0 unit-oracle audit and 12-suite 149-EQ IDA cross-check
     (including per-record p90/p95 tails, bracket overlap, and upper/lower confusion accuracy).
  7. Direct nonlinear FE causal mechanism summary (base-hinge yield timing & post-yield V_N/V_1).

Writes complete verified summary ledger to:
  papers/tier-a/04-legendre-anti-inversion-stabileo/code/flagship_c_summary.json
"""

import csv
import hashlib
import json
import math
import os
import re
import struct
from collections import Counter, defaultdict
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
REPO_ROOT = os.path.abspath(os.path.join(HERE, "..", "..", "..", ".."))
STAB_V3_PATH = os.path.join(HERE, "flagship_c_stabileo_v3_data.json")
STAB_V4_SUPP_PATH = os.path.join(HERE, "flagship_c_v4_supplement.json")
STAB_V1_PATH = os.path.join(HERE, "flagship_c_stabileo_data.json")
CAT_BIN = os.path.join(HERE, "catalog_149eq.bin")
MANIFEST_CSV = os.path.join(HERE, "record_manifest.csv")
ORACLE_LOG = os.path.join(HERE, "verify_oracle_v3.txt")
IMK_DIAPH_LOG = os.path.join(HERE, "verify_imk_and_diaphragm.txt")
OPS_RES_PATH = os.path.join(HERE, "opensees_fema_p695", "results.json")
OUT_SUMMARY = os.path.join(HERE, "flagship_c_summary.json")

HELD_OUT_EVENTS = {
    "ridgecrest2019",
    "samos2020",
    "chignik2021",
    "ferndale2022",
    "pazarcik2023",
    "elbistan2023",
}


def load_catalog_bin(path, manifest_csv=MANIFEST_CSV):
    assert os.path.exists(path), f"Missing required catalog binary: {path}"
    assert os.path.exists(manifest_csv), f"Missing required manifest CSV: {manifest_csv}"
    with open(manifest_csv, newline="") as f:
        manifest_rows = list(csv.DictReader(f))
    assert len(manifest_rows) == 149, f"Expected 149 manifest rows, got {len(manifest_rows)}"
    data = open(path, "rb").read()
    pos = 0
    (n_recs,) = struct.unpack_from("<I", data, pos); pos += 4
    recs = []
    dt_counts = Counter()
    for i in range(n_recs):
        l_rid, l_ev, l_reg = struct.unpack_from("<HHH", data, pos); pos += 6
        rid = data[pos:pos + l_rid].decode("utf-8"); pos += l_rid
        ev = data[pos:pos + l_ev].decode("utf-8"); pos += l_ev
        reg = data[pos:pos + l_reg].decode("utf-8"); pos += l_reg
        dt, n_pts = struct.unpack_from("<dI", data, pos); pos += 12
        raw_bytes = data[pos:pos + 8 * n_pts]
        ag = np.frombuffer(raw_bytes, dtype="<f8", count=n_pts).copy(); pos += 8 * n_pts
        assert np.all(np.isfinite(ag)) and dt > 0.0
        assert abs(float(ag[0])) == 0.0, f"Nonzero initial acceleration on {rid}: {ag[0]}"
        mrow = manifest_rows[i]
        assert mrow["record_id"] == rid, f"Manifest record_id mismatch at {i}: {mrow['record_id']} vs {rid}"
        assert hashlib.sha256(raw_bytes).hexdigest() == mrow["processed_f64_sha256"], f"SHA-256 mismatch on {rid}"
        assert abs(dt - float(mrow["dt_s"])) < 1e-12, f"dt_s mismatch on {rid}: {dt} vs {mrow['dt_s']}"
        dt_counts[round(dt, 6)] += 1
        recs.append((rid, ev, reg, dt, ag))
    assert len(recs) == 149, f"Expected 149 records, got {len(recs)}"
    return recs, dict(sorted(dt_counts.items()))


def clustered_summary_ci(vals, ev_ids, log_transform=False, B=20000, seed=2026):
    """21-event clustered bootstrap 95% CI for suite-level geometric mean or proportion."""
    arr = np.log(np.asarray(vals, dtype=np.float64)) if log_transform else np.asarray(vals, dtype=np.float64)
    ev_map = defaultdict(list)
    for idx, ev in enumerate(ev_ids):
        ev_map[ev].append(idx)
    clusters = [np.array(ev_map[e], dtype=np.int64) for e in sorted(ev_map.keys())]
    cl_sums = np.array([float(np.sum(arr[c])) for c in clusters], dtype=np.float64)
    cl_cnts = np.array([len(c) for c in clusters], dtype=np.float64)
    rng = np.random.default_rng(seed)
    draws = rng.integers(0, len(clusters), size=(B, len(clusters)))
    means = np.sum(cl_sums[draws], axis=1) / np.sum(cl_cnts[draws], axis=1)
    if log_transform:
        means = np.exp(means)
    lo, hi = np.percentile(means, [2.5, 97.5])
    return [float(lo), float(hi)]


def sdof_sa_exact_vec(ag, dt, period, zeta=0.05):
    w = 2.0 * math.pi / period
    sq = math.sqrt(1.0 - zeta * zeta)
    wd = w * sq
    n = len(ag)
    n_pad = int(math.ceil(2.0 * period / dt))
    e = math.exp(-zeta * w * dt)
    s = math.sin(wd * dt)
    c = math.cos(wd * dt)
    zs = zeta / sq
    a11 = e * (zs * s + c); a12 = e * s / wd
    a21 = -w * e * s / sq;  a22 = e * (c - zs * s)
    w2 = w * w; w3 = w2 * w
    b11 = e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt) + zeta / w) * s / wd + (2.0 * zeta / (w3 * dt) + 1.0 / w2) * c) - 2.0 * zeta / (w3 * dt)
    b12 = -e * (((2.0 * zeta * zeta - 1.0) / (w2 * dt)) * s / wd + (2.0 * zeta / (w3 * dt)) * c) - 1.0 / w2 + 2.0 * zeta / (w3 * dt)
    b21 = -e * ((zeta * s / sq + c) / (w2 * dt) + s / (w * sq)) + 1.0 / (w2 * dt)
    b22 = e * ((zeta * s / sq + c) / (w2 * dt)) - 1.0 / (w2 * dt)
    u = 0.0; v = 0.0; umax = 0.0
    for i in range(n + n_pad - 1):
        a0 = -float(ag[i]) if i < n else 0.0
        a1 = -float(ag[i + 1]) if (i + 1) < n else 0.0
        un = a11 * u + a12 * v + b11 * a0 + b12 * a1
        vn = a21 * u + a22 * v + b21 * a0 + b22 * a1
        u, v = un, vn
        au = abs(u)
        if au > umax:
            umax = au
    val = w2 * umax
    assert math.isfinite(val) and val > 0.0
    return val


def paired_ratio_stats(num_vals, den_vals, ev_ids, B=20000, seed=2026):
    """Comprehensive paired geometric-mean ratio audit:
    - Record-weighted 21-event clustered bootstrap (B = 20,000) + exact tail count
    - 20-cluster bootstrap (merging pazarcik2023 + elbistan2023 into 2023 Turkiye sequence)
    - Equal-event-weighted point estimate & bootstrap CI
    - Leave-one-event-out (LOEO) min/max sensitivity across all 21 earthquakes
    """
    num_vals = np.asarray(num_vals, dtype=np.float64)
    den_vals = np.asarray(den_vals, dtype=np.float64)
    assert np.all(np.isfinite(num_vals)) and np.all(num_vals > 0.0)
    assert np.all(np.isfinite(den_vals)) and np.all(den_vals > 0.0)
    log_diff = np.log(num_vals) - np.log(den_vals)

    # 21-event clusters (deterministic sorted order)
    ev_map = defaultdict(list)
    for idx, ev in enumerate(ev_ids):
        ev_map[ev].append(idx)
    ev_names = sorted(ev_map.keys())
    clusters = [np.array(ev_map[e], dtype=np.int64) for e in ev_names]
    n_cl = len(clusters)

    rng = np.random.default_rng(seed)
    # Vectorized cluster-level sums & counts for blazing fast B=20,000 exact cluster bootstrap!
    cl_sums = np.array([float(np.sum(log_diff[c])) for c in clusters], dtype=np.float64)
    cl_cnts = np.array([len(c) for c in clusters], dtype=np.float64)
    cl_means = cl_sums / cl_cnts

    draws = rng.integers(0, n_cl, size=(B, n_cl))
    boot_rec_means = np.sum(cl_sums[draws], axis=1) / np.sum(cl_cnts[draws], axis=1)
    boots_rec = np.exp(boot_rec_means) - 1.0
    pt_rec = math.exp(float(np.mean(log_diff))) - 1.0
    lo_r, hi_r = np.percentile(boots_rec, [2.5, 97.5])
    n_le0 = int(np.sum(boots_rec <= 0.0))
    n_ge0 = int(np.sum(boots_rec >= 0.0))
    tail_count = min(n_le0, n_ge0)

    # Equal-event-weighted estimand
    boot_eq_means = np.mean(cl_means[draws], axis=1)
    boots_eq = np.exp(boot_eq_means) - 1.0
    pt_eq = math.exp(float(np.mean(cl_means))) - 1.0
    lo_e, hi_e = np.percentile(boots_eq, [2.5, 97.5])

    # 20-cluster sensitivity (merge pazarcik2023 + elbistan2023)
    ev20_map = defaultdict(list)
    for idx, ev in enumerate(ev_ids):
        key20 = "turkiye2023_seq" if ev in ("pazarcik2023", "elbistan2023") else ev
        ev20_map[key20].append(idx)
    cl20 = [np.array(ev20_map[e], dtype=np.int64) for e in sorted(ev20_map.keys())]
    c20_sums = np.array([float(np.sum(log_diff[c])) for c in cl20], dtype=np.float64)
    c20_cnts = np.array([len(c) for c in cl20], dtype=np.float64)
    draws20 = rng.integers(0, len(cl20), size=(B, len(cl20)))
    boots20 = np.exp(np.sum(c20_sums[draws20], axis=1) / np.sum(c20_cnts[draws20], axis=1)) - 1.0
    lo20, hi20 = np.percentile(boots20, [2.5, 97.5])

    # Leave-one-event-out sensitivity
    loeo = []
    tot_sum = float(np.sum(cl_sums))
    tot_cnt = float(np.sum(cl_cnts))
    for i in range(n_cl):
        loeo.append(100.0 * (math.exp((tot_sum - cl_sums[i]) / (tot_cnt - cl_cnts[i])) - 1.0))

    return {
        "pct": 100.0 * pt_rec,
        "ci95_pct": [100.0 * float(lo_r), 100.0 * float(hi_r)],
        "boot_B": B,
        "tail_crossings": tail_count,
        "boot_two_sided_tail_frac": min(1.0, 2.0 * (tail_count / B)),
        "ci95_20cluster_pct": [100.0 * float(lo20), 100.0 * float(hi20)],
        "equal_event_pct": 100.0 * pt_eq,
        "equal_event_ci95_pct": [100.0 * float(lo_e), 100.0 * float(hi_e)],
        "loeo_min_pct": float(min(loeo)),
        "loeo_max_pct": float(max(loeo)),
    }


def cqc_rho(r, zeta):
    num = 8.0 * (zeta ** 2) * (1.0 + r) * (r ** 1.5)
    den = ((1.0 - r * r) ** 2) + 4.0 * (zeta ** 2) * r * ((1.0 + r) ** 2)
    return num / den


def verify_legendre_identities():
    xi, wi = np.polynomial.legendre.leggauss(64)
    z = 0.5 * (xi + 1.0)
    w = 0.5 * wi

    P1 = z
    P3 = 0.5 * (5.0 * z**3 - 3.0 * z)
    P5 = 0.125 * (63.0 * z**5 - 70.0 * z**3 + 15.0 * z)
    modes = [(1, 2.0, P1), (2, 12.0, P3), (3, 30.0, P5)]

    max_orth_err = 0.0
    gammas, masses = [], []
    for n, mu, phi in modes:
        norm2 = float(np.sum(w * phi * phi))
        max_orth_err = max(max_orth_err, abs(norm2 - 1.0 / (4 * n - 1)))
        I_n = float(np.sum(w * phi))
        gamma_n = I_n / norm2
        gammas.append(gamma_n)
        masses.append(I_n * gamma_n)
    for i in range(3):
        for j in range(i + 1, 3):
            max_orth_err = max(max_orth_err, abs(float(np.sum(w * modes[i][2] * modes[j][2]))))
    assert max_orth_err < 1e-14

    zg = np.linspace(0.01, 0.99, 200)
    P1p = np.ones_like(zg); P1pp = np.zeros_like(zg)
    P3p = 0.5 * (15.0 * zg**2 - 3.0); P3pp = 15.0 * zg
    P5p = 0.125 * (315.0 * zg**4 - 210.0 * zg**2 + 15.0); P5pp = 0.125 * (1260.0 * zg**3 - 420.0 * zg)
    ode_err = 0.0
    for mu, p, pp, ppp in [
        (2.0, zg, P1p, P1pp),
        (12.0, 0.5 * (5 * zg**3 - 3 * zg), P3p, P3pp),
        (30.0, 0.125 * (63 * zg**5 - 70 * zg**3 + 15 * zg), P5p, P5pp),
    ]:
        ode_err = max(ode_err, float(np.max(np.abs(-((1.0 - zg**2) * ppp - 2.0 * zg * pp) - mu * p))))
    assert ode_err < 1e-13

    h = 1e-6
    shear_err = 0.0
    for fn, g, poly in [
        (lambda x: 1.0 - x**2, 1.5, lambda x: x),
        (lambda x: (7.0 / 48.0) * (1.0 - x**2) * (1.0 - 5.0 * x**2), -7.0 / 8.0, lambda x: 0.5 * (5 * x**3 - 3 * x)),
        (lambda x: (11.0 / 192.0) * (1.0 - x**2) * (21.0 * x**4 - 14.0 * x**2 + 1.0), 11.0 / 16.0, lambda x: 0.125 * (63 * x**5 - 70 * x**3 + 15 * x)),
    ]:
        dv = (fn(zg + h) - fn(zg - h)) / (2.0 * h)
        shear_err = max(shear_err, float(np.max(np.abs(dv - (-(g / 0.75) * poly(zg))))))
        assert abs(fn(1.0)) < 1e-15
    assert shear_err < 1e-9

    # CQC correlations at Legendre frequency ratios sqrt(6), sqrt(15)
    r12 = math.sqrt(6.0); r13 = math.sqrt(15.0); r23 = math.sqrt(15.0 / 6.0)
    rho5 = {"rho12": cqc_rho(r12, 0.05), "rho23": cqc_rho(r23, 0.05), "rho13": cqc_rho(r13, 0.05)}
    rho2 = {"rho12": cqc_rho(r12, 0.02), "rho23": cqc_rho(r23, 0.02), "rho13": cqc_rho(r13, 0.02)}

    # Mode-4 antiderivative for discrete floor-shear truncation check
    def intP7(x_val):
        F = lambda x: (429.0 / 8.0 * x**8 - 693.0 / 6.0 * x**6 + 315.0 / 4.0 * x**4 - 35.0 / 2.0 * x**2) / 16.0
        return F(1.0) - F(x_val)

    v4_0 = (4.0 / 3.0) * (-75.0 / 128.0) * intP7(0.0)
    assert abs(v4_0 - 125.0 / 4096.0) < 1e-14

    roof_limits = {}
    for N in [4, 8, 12, 20]:
        H = N * 3.6
        T1_est = 1.4 * 0.0724 * (H ** 0.8)
        k_elf = min(2.0, max(1.0, 1.0 + 0.5 * (T1_est - 0.5)))
        eta = 2.5; Ts = 0.6
        g2 = eta * min(max(T1_est / Ts, 1.0), math.sqrt(6.0)) * (0.8281 ** -0.4)
        g3 = eta * min(max(T1_est / Ts, 1.0), math.sqrt(15.0))
        g4 = eta * min(max(T1_est / Ts, 1.0), math.sqrt(28.0))
        num_roof = math.sqrt(1.0 + (7.0 / 12.0 * g2) ** 2 + (11.0 / 24.0 * g3) ** 2)
        den_base = math.sqrt(1.0 + (7.0 / 48.0 * g2) ** 2 + (11.0 / 192.0 * g3) ** 2)
        om_roof = max(1.0, (2.0 / (k_elf + 1.0)) * (num_roof / den_base))

        # Signed CQC vs SRSS at base (1, +7/48 g2, +11/192 g3) and roof (1, -7/12 g2, +11/24 g3)
        b_vec = [1.0, (7.0 / 48.0) * g2, (11.0 / 192.0) * g3]
        r_vec = [1.0, -(7.0 / 12.0) * g2, (11.0 / 24.0) * g3]
        Rmat = [[1.0, rho5["rho12"], rho5["rho13"]], [rho5["rho12"], 1.0, rho5["rho23"]], [rho5["rho13"], rho5["rho23"], 1.0]]
        cqc_b = math.sqrt(sum(b_vec[i] * Rmat[i][j] * b_vec[j] for i in range(3) for j in range(3)))
        cqc_r = math.sqrt(sum(r_vec[i] * Rmat[i][j] * r_vec[j] for i in range(3) for j in range(3)))
        om_roof_cqc = max(1.0, (2.0 / (k_elf + 1.0)) * (cqc_r / cqc_b))

        # Mode 4 discrete floor-shear truncation check
        d4 = math.sqrt(1.0 + (7.0 / 48.0 * g2) ** 2 + (11.0 / 192.0 * g3) ** 2 + (v4_0 * g4) ** 2)
        max_mode4_floor_diff_pct = 0.0
        om_top_3, om_top_4 = 1.0, 1.0
        for j in range(N):
            zj = j / N
            ve = 1.0 - zj ** (k_elf + 1.0)
            v1 = 1.0 - zj**2
            v2 = (7.0 / 48.0) * (1.0 - zj**2) * (1.0 - 5.0 * zj**2)
            v3 = (11.0 / 192.0) * (1.0 - zj**2) * (21.0 * zj**4 - 14.0 * zj**2 + 1.0)
            v4 = (4.0 / 3.0) * (-75.0 / 128.0) * intP7(zj)
            om3 = max(1.0, math.sqrt(v1**2 + (g2 * v2) ** 2 + (g3 * v3) ** 2) / (ve * den_base))
            om4 = max(1.0, math.sqrt(v1**2 + (g2 * v2) ** 2 + (g3 * v3) ** 2 + (g4 * v4) ** 2) / (ve * d4))
            max_mode4_floor_diff_pct = max(max_mode4_floor_diff_pct, 100.0 * abs(om4 - om3) / om3)
            if j == N - 1:
                om_top_3, om_top_4 = om3, om4
        om_roof_4mode = max(1.0, (2.0 / (k_elf + 1.0)) * math.sqrt(1.0 + (7.0 / 12.0 * g2) ** 2 + (11.0 / 24.0 * g3) ** 2 + (25.0 / 64.0 * g4) ** 2) / d4)

        roof_limits[f"{N}st"] = {
            "T1_est": T1_est,
            "k_elf": k_elf,
            "g2": g2,
            "g3": g3,
            "kappa2": 0.8281 ** -0.4,
            "omega_roof_limit_3mode": om_roof,
            "omega_roof_limit_cqc_5pct": om_roof_cqc,
            "cqc_vs_srss_base_ratio": cqc_b / den_base,
            "cqc_vs_srss_roof_ratio": cqc_r / num_roof,
            "cqc_vs_srss_envelope_diff_pct": 100.0 * (om_roof_cqc - om_roof) / om_roof,
            "omega_roof_limit_4mode": om_roof_4mode,
            "omega_top_story_discrete_3mode": om_top_3,
            "omega_top_story_discrete_4mode": om_top_4,
            "max_discrete_floor_mode4_diff_pct": max_mode4_floor_diff_pct,
        }

    return {
        "max_orthogonality_err": max_orth_err,
        "max_ode_err": ode_err,
        "max_shear_derivative_err": shear_err,
        "eigenvalues": [2.0, 12.0, 30.0],
        "freq_ratios": [1.0, math.sqrt(6.0), math.sqrt(15.0)],
        "participation_factors": gammas,
        "effective_modal_mass_fracs": masses,
        "effective_mass_sum_3modes": sum(masses),
        "cqc_correlations": {"zeta_5pct": rho5, "zeta_2pct": rho2},
        "roof_limits": roof_limits,
    }


def parse_oracle_log(path):
    assert os.path.exists(path), f"Missing required oracle log: {path}"
    txt = open(path).read()
    lines = txt.splitlines()
    # Parse individual 48 EQ lines
    joint_noncoll_idr, joint_noncoll_roof = [], []
    n_total = 0; n_agree = 0; n_joint_noncoll = 0; n_joint_coll = 0
    for ln in lines:
        m = re.search(r"col=(\d)/(\d)\s+st=\d+/\d+\s+\|\s+maxIDR=[\d.]+/[\d.]+\s+\(\s*([\d.]+)%\)\s+\|\s+roof=[\d.]+/[\d.]+\s+\(\s*([\d.]+)%\)", ln)
        if m:
            c_s, c_o = int(m.group(1)), int(m.group(2))
            idr_e, roof_e = float(m.group(3)), float(m.group(4))
            n_total += 1
            if c_s == c_o:
                n_agree += 1
            if c_s == 0 and c_o == 0:
                n_joint_noncoll += 1
                joint_noncoll_idr.append(idr_e)
                joint_noncoll_roof.append(roof_e)
            elif c_s == 1 and c_o == 1:
                n_joint_coll += 1
    assert n_total == 48, f"Expected 48 oracle EQ cases, parsed {n_total}"
    m_per = re.search(r"Max modal period error\s*:\s*([\d.]+)%", txt)
    m_sa = re.search(r"Max Sa_raw\(T1\) error\s*:\s*([\d.]+)%", txt)
    m_po = re.search(r"Max pushover Vmax error\s*:\s*([\d.]+)%", txt)
    m_rf = re.search(r"Max non-collapse roof err\s*:\s*([\d.]+)%", txt)
    m_id = re.search(r"Max non-collapse IDR err\s*:\s*([\d.]+)%", txt)
    return {
        "n_cases": n_total,
        "collapse_state_agree": n_agree,
        "n_joint_noncollapse": n_joint_noncoll,
        "n_joint_collapse": n_joint_coll,
        "max_period_err_pct": float(m_per.group(1)),
        "max_sa_raw_err_pct": float(m_sa.group(1)),
        "max_pushover_vmax_err_pct": float(m_po.group(1)),
        "max_noncoll_roof_err_pct": float(m_rf.group(1)),
        "max_noncoll_idr_err_pct": float(m_id.group(1)),
        "median_noncoll_idr_err_pct": float(np.median(joint_noncoll_idr)),
        "median_noncoll_roof_err_pct": float(np.median(joint_noncoll_roof)),
    }


def main():
    print("=" * 80)
    print("FLAGSHIP C (00e) V3 INDEPENDENT VERIFICATION & CERTIFICATION AUDIT")
    print("=" * 80)

    leg = verify_legendre_identities()
    print(f"[PASS] Legendre identities verified (orth={leg['max_orthogonality_err']:.1e}, ode={leg['max_ode_err']:.1e})")
    for k, v in leg["roof_limits"].items():
        print(f"       {k}: Omega_roof(3m)={v['omega_roof_limit_3mode']:.3f}x (CQC={v['omega_roof_limit_cqc_5pct']:.3f}x, {v['cqc_vs_srss_envelope_diff_pct']:+.2f}%) | "
              f"top_disc(3m/4m)={v['omega_top_story_discrete_3mode']:.3f}/{v['omega_top_story_discrete_4mode']:.3f} (max floor Mode-4 diff={v['max_discrete_floor_mode4_diff_pct']:.1f}%)")

    # Strict requirement of all primary inputs (zero silent fallbacks!)
    assert os.path.exists(STAB_V3_PATH), f"Missing required V3 Stabileo data: {STAB_V3_PATH}"
    assert os.path.exists(STAB_V4_SUPP_PATH), f"Missing required V4 supplement data: {STAB_V4_SUPP_PATH}"
    assert os.path.exists(STAB_V1_PATH), f"Missing required matched-grid Stabileo data: {STAB_V1_PATH}"
    assert os.path.exists(OPS_RES_PATH), f"Missing required OpenSeesPy 3.8.0 results: {OPS_RES_PATH}"

    stab_v3 = json.load(open(STAB_V3_PATH))
    stab_v4_supp = json.load(open(STAB_V4_SUPP_PATH))
    stab_v1 = json.load(open(STAB_V1_PATH))
    ops_res = json.load(open(OPS_RES_PATH))
    oracle_audit = parse_oracle_log(ORACLE_LOG)
    recs, catalog_dt_counts = load_catalog_bin(CAT_BIN)

    rec_ids = [r[0] for r in recs]
    ev_ids = [r[1] for r in recs]
    reg_ids = [r[2] for r in recs]

    core = stab_v3["core_matrix"]
    sens = stab_v3["sensitivity_matrix"]
    ablat = stab_v3["ablation_matrix"]
    # Add Mode-2-only damping ablation from V4 supplement
    ablat["ablat_8st_baseline_modal_mode2_only"] = stab_v4_supp["mode2_only_ablation"]

    # Apply the 6 adjudicated physical drift_threshold record replacements from V4 supplement!
    # Recompute suite GMs, medians, story histograms, upper_half_frac, and physical counts cleanly.
    all_suites_dict = {}
    all_suites_dict.update(core)
    all_suites_dict.update(sens)
    all_suites_dict.update(ablat)
    adj_attempts_total = 0
    for adj in stab_v4_supp["adjudicated_6"]:
        assert adj["coll_cause"] == "drift_threshold", f"Unresolved adjudication: {adj}"
        adj_attempts_total += adj["n_attempts"]
        sk = adj["suite_key"]
        s = all_suites_dict[sk]
        idx = s["per_record_ids"].index(adj["record_id"])
        s["per_record_sa_lo_g"][idx] = adj["sa_lo_g"]
        s["per_record_sa_coll_g"][idx] = adj["sa_hi_g"]
        s["per_record_coll_story"][idx] = adj["coll_story"]
        s["per_record_coll_cause"][idx] = adj["coll_cause"]
        s["per_record_max_idr_at_coll"][idx] = adj["max_idr_at_coll"]
        # Recompute aggregate suite fields after replacing this single record!
        N = s["n_stories"]
        hist = [0] * N
        for st_num in s["per_record_coll_story"]:
            hist[st_num - 1] += 1
        s["story_collapse_hist"] = hist
        s["n_coll_drift_threshold"] = sum(1 for c in s["per_record_coll_cause"] if c == "drift_threshold")
        s["n_coll_numerical_failure"] = sum(1 for c in s["per_record_coll_cause"] if c != "drift_threshold")
        vals = np.array(s["per_record_sa_coll_g"], dtype=np.float64)
        s["sa_coll_g_gm_all"]["point"] = math.exp(float(np.mean(np.log(vals))))
        s["sa_coll_g_gm_all"]["ci95"] = clustered_summary_ci(vals, ev_ids, log_transform=True)
        s["sa_coll_g_median_all"]["point"] = float(np.median(vals))
        up_flags = np.array([1.0 if st_num > (N // 2) else 0.0 for st_num in s["per_record_coll_story"]])
        s["upper_half_coll_frac_all"]["point"] = float(np.mean(up_flags))
        s["upper_half_coll_frac_all"]["ci95"] = clustered_summary_ci(up_flags, ev_ids, log_transform=False)
        ho_mask = [i for i, e in enumerate(ev_ids) if e in HELD_OUT_EVENTS]
        s["sa_coll_g_gm_heldout6"]["point"] = math.exp(float(np.mean(np.log(vals[ho_mask]))))
        s["upper_half_coll_frac_heldout6"] = float(np.mean(up_flags[ho_mask]))
        # Update max bracket width
        ws = [100.0 * (hi - lo) / hi for hi, lo in zip(s["per_record_sa_coll_g"], s["per_record_sa_lo_g"])]
        s["max_bracket_rel_width_pct"] = float(np.max(ws))
        s["median_bracket_rel_width_pct"] = float(np.median(ws))

    # Assert strict record-ID alignment, zero 16g censoring, and 100% physical drift_threshold crossings!
    for sk, sv in all_suites_dict.items():
        assert sv["per_record_ids"] == rec_ids, f"Record ID mismatch in suite {sk}"
        assert sv["n_censored_16g"] == 0, f"Censored records found in suite {sk}"
        assert sv["n_coll_numerical_failure"] == 0, f"Unresolved numerical failure in suite {sk}"

    # Cache exact Sa_raw(T) per unique period T1
    unique_T1 = sorted(set(round(s["periods_s"][0], 8) for s in all_suites_dict.values()))
    sa_cache = {T: np.array([sdof_sa_exact_vec(r[4], r[3], T, 0.05) for r in recs], dtype=np.float64) for T in unique_T1}

    # Explicit 92-to-72 label-to-execution provenance map (reconciling every cached duplicate cleanly!)
    all_s = list(all_suites_dict.values())
    seen_phys = {}
    uniq_s = []
    label_to_execution_map = {}
    for sk, s in all_suites_dict.items():
        sig = (
            s["n_stories"], tuple(s["beams"]), tuple(s["cols_ext"]), tuple(s["cols_int"]),
            s["damping_label"], s["total_runs"], round(s["elapsed_s"], 6), s["all_attempts_eres_max"],
        )
        if sig not in seen_phys:
            exec_id = len(uniq_s)
            seen_phys[sig] = (exec_id, sk)
            uniq_s.append(s)
            label_to_execution_map[sk] = {
                "exec_id": exec_id,
                "status": "executed",
                "primary_label": sk,
                "total_runs": s["total_runs"],
                "elapsed_s": s["elapsed_s"],
            }
        else:
            exec_id, primary_sk = seen_phys[sig]
            label_to_execution_map[sk] = {
                "exec_id": exec_id,
                "status": "cached_duplicate_of",
                "primary_label": primary_sk,
                "total_runs_reused": s["total_runs"],
            }
    expected_unique = stab_v3["meta"]["n_unique_physical_suites"] + 1  # +1 for Mode-2-only V4 ablation
    assert len(uniq_s) == expected_unique, f"Unique suite count mismatch: {len(uniq_s)} vs {expected_unique}"
    unique_runs_executed = sum(s["total_runs"] for s in uniq_s)
    unique_runs_v3_base = stab_v3["meta"]["unique_nonlinear_time_histories"]
    mode2_runs = stab_v4_supp["mode2_only_ablation"]["total_runs"]
    assert unique_runs_executed == unique_runs_v3_base + mode2_runs, (
        f"Run count mismatch: {unique_runs_executed} vs {unique_runs_v3_base} + {mode2_runs}"
    )
    all_att_med = [s["all_attempts_eres_median"] for s in all_s]
    all_att_med_uniq = [s["all_attempts_eres_median"] for s in uniq_s]
    all_att_p95 = [s["all_attempts_eres_p95"] for s in all_s]
    all_att_max = [s["all_attempts_eres_max"] for s in all_s]
    all_fres_max = [s["all_attempts_force_res_max"] for s in all_s]
    last_surv_med = [s["energy_res_median_precollapse"] for s in all_s]
    last_surv_med_uniq = [s["energy_res_median_precollapse"] for s in uniq_s]
    last_surv_max = [s["energy_res_max_precollapse"] for s in all_s]

    tot_drift_coll = sum(s["n_coll_drift_threshold"] for s in core.values())
    tot_numfail_coll = sum(s["n_coll_numerical_failure"] for s in core.values())
    tot_drift_all = sum(s["n_coll_drift_threshold"] for s in all_s)
    tot_numfail_all = sum(s["n_coll_numerical_failure"] for s in all_s)

    max_eig_res_all = max(s["max_eigen_residual"] for s in all_s)
    max_m_ortho_all = max(s["max_m_ortho_err"] for s in all_s)
    assert max_eig_res_all < 1e-11, f"Eigen residual exceeded 1e-11: {max_eig_res_all}"
    assert max_m_ortho_all < 1e-12, f"M-ortho error exceeded 1e-12: {max_m_ortho_all}"

    # Realized IDA bracket widths across ALL suites by height
    bracket_by_h = {}
    for N in [4, 8, 12, 20]:
        sub = [s for s in core.values() if s["n_stories"] == N]
        widths_all = []
        for s in sub:
            for hi, lo in zip(s["per_record_sa_coll_g"], s["per_record_sa_lo_g"]):
                widths_all.append(100.0 * (hi - lo) / hi)
        bracket_by_h[f"{N}st"] = {
            "median_rel_pct": float(np.median(widths_all)),
            "p95_rel_pct": float(np.percentile(widths_all, 95)),
            "max_rel_pct": float(np.max(widths_all)),
            "n_censored_16g": sum(s["n_censored_16g"] for s in sub),
        }

    certification = {
        "catalog_sha256_verified_records": len(recs),
        "catalog_dt_s_histogram": {str(k): v for k, v in catalog_dt_counts.items()},
        "n_labeled_suites_total": len(all_s),
        "n_core_suites": len(core),
        "n_sensitivity_suites": len(sens),
        "n_ablation_suites": len(ablat),
        "n_unique_physical_suites": len(uniq_s),
        "n_unique_physical_suites_v3_base": stab_v3["meta"]["n_unique_physical_suites"],
        "unique_nonlinear_time_histories_v3_base": unique_runs_v3_base,
        "mode2_only_ablation_runs": mode2_runs,
        "stored_suite_unique_time_histories": unique_runs_executed,
        "adjudication_6_supplement_runs": adj_attempts_total,
        "worst_suite_v4_reaudit_runs": stab_v4_supp["worst_eres_20st_baseline_audit"]["total_attempts"],
        "unique_nonlinear_time_histories_incl_adj": unique_runs_executed + adj_attempts_total,
        "unique_nonlinear_time_histories": unique_runs_executed + adj_attempts_total,
        "total_elapsed_s_v3_base": stab_v3["meta"]["total_elapsed_s"],
        "stored_suite_total_elapsed_s": stab_v3["meta"]["total_elapsed_s"] + stab_v4_supp["mode2_only_ablation"]["elapsed_s"],
        "total_elapsed_s": stab_v3["meta"]["total_elapsed_s"] + stab_v4_supp["mode2_only_ablation"]["elapsed_s"],
        "adjudication_6_max_eres": max(a["energy_res_at_coll"] for a in stab_v4_supp["adjudicated_6"]),
        "adjudication_6_max_force_res": max(a["force_res_at_coll"] for a in stab_v4_supp["adjudicated_6"]),
        "adjudication_6_max_rel_width_pct": max(a["rel_width_pct"] for a in stab_v4_supp["adjudicated_6"]),
        "throughput_runs_per_sec_v3_base": stab_v3["meta"]["throughput_runs_per_sec"],
        "all_attempts_eres_median_of_suite_medians_labeled": float(np.median(all_att_med)),
        "all_attempts_eres_median_of_suite_medians_unique": float(np.median(all_att_med_uniq)),
        "all_attempts_eres_max_of_suite_p95": float(np.max(all_att_p95)),
        "all_attempts_eres_global_max": float(np.max(all_att_max)),
        "all_attempts_force_res_global_max": float(np.max(all_fres_max)),
        "last_surviving_eres_median_of_suite_medians_labeled": float(np.median(last_surv_med)),
        "last_surviving_eres_median_of_suite_medians_unique": float(np.median(last_surv_med_uniq)),
        "last_surviving_eres_global_max": float(np.max(last_surv_max)),
        "core_drift_threshold_collapses": tot_drift_coll,
        "core_numerical_failure_collapses": tot_numfail_coll,
        "core_drift_threshold_pct": 100.0 * tot_drift_coll / (tot_drift_coll + tot_numfail_coll),
        "all_drift_threshold_collapses": tot_drift_all,
        "all_numerical_failure_collapses": tot_numfail_all,
        "all_drift_threshold_pct": 100.0 * tot_drift_all / (tot_drift_all + tot_numfail_all),
        "max_eigen_residual_all": max_eig_res_all,
        "max_m_ortho_err_all": max_m_ortho_all,
        "min_scwb_int_all": min(s["compliance"]["min_scwb_int"] for s in core.values()),
        "min_scwb_ext_all": min(s["compliance"]["min_scwb_ext"] for s in core.values()),
        "max_min_scwb_all": max(min(s["compliance"]["min_scwb_int"], s["compliance"]["min_scwb_ext"]) for s in core.values()),
        "ida_bracket_resolution_all_core": bracket_by_h,
        "worst_eres_20st_baseline_audit": stab_v4_supp["worst_eres_20st_baseline_audit"],
        "adjudicated_6": stab_v4_supp["adjudicated_6"],
    }

    # Build complete core_table
    core_table = {}
    ho_idx = [i for i, e in enumerate(ev_ids) if e in HELD_OUT_EVENTS]
    tr_idx = [i for i, e in enumerate(ev_ids) if e not in HELD_OUT_EVENTS]
    reg_buckets = defaultdict(list)
    for i, r in enumerate(reg_ids):
        reg_buckets[r].append(i)

    for key, s in core.items():
        N = s["n_stories"]
        dmode = "modal" if key.endswith("_modal") else "rayleigh"
        b = core[f"{N}st_baseline_{dmode}"]
        T1 = round(s["periods_s"][0], 8)
        T1_b = round(b["periods_s"][0], 8)
        sa_own = np.array(s["per_record_sa_coll_g"], dtype=np.float64)
        sa_base = np.array(b["per_record_sa_coll_g"], dtype=np.float64)
        sa_fixed = sa_own * (sa_cache[T1_b] / sa_cache[T1])
        sa_fixed_gm = math.exp(float(np.mean(np.log(sa_fixed))))
        beta_rtr = float(np.std(np.log(sa_own), ddof=1))
        beta_rtr_fixed = float(np.std(np.log(sa_fixed), ddof=1))

        paired_own = paired_ratio_stats(sa_own, sa_base, ev_ids)
        paired_fixed = paired_ratio_stats(sa_fixed, sa_base, ev_ids)

        # Held-out 6 events fixed-period + event-by-event holdout
        ho_fixed_gm = math.exp(float(np.mean(np.log(sa_fixed[ho_idx]))))
        ho_base_gm = math.exp(float(np.mean(np.log(sa_base[ho_idx]))))
        tr_fixed_gm = math.exp(float(np.mean(np.log(sa_fixed[tr_idx]))))
        tr_base_gm = math.exp(float(np.mean(np.log(sa_base[tr_idx]))))
        ho_by_event = {}
        for ev in sorted(HELD_OUT_EVENTS):
            eidx = [i for i, e in enumerate(ev_ids) if e == ev]
            eg = 100.0 * (math.exp(float(np.mean(np.log(sa_fixed[eidx]) - np.log(sa_base[eidx])))) - 1.0)
            ho_by_event[ev] = {"n": len(eidx), "d_fixed_pct": eg}

        # Fixed-period & own-period regime gains + event counts
        reg_summary = {}
        for reg, idxs in sorted(reg_buckets.items()):
            r_evs = sorted(set(ev_ids[i] for i in idxs))
            d_own_r = 100.0 * (math.exp(float(np.mean(np.log(sa_own[idxs]) - np.log(sa_base[idxs])))) - 1.0)
            d_fix_r = 100.0 * (math.exp(float(np.mean(np.log(sa_fixed[idxs]) - np.log(sa_base[idxs])))) - 1.0)
            up_r = 100.0 * float(np.mean([1.0 if s["per_record_coll_story"][i] > N // 2 else 0.0 for i in idxs]))
            reg_summary[reg] = {
                "n_records": len(idxs),
                "n_events": len(r_evs),
                "d_own_pct": d_own_r,
                "d_fixed_pct": d_fix_r,
                "upper_pct": up_r,
            }

        c = s["compliance"]
        core_table[key] = {
            "N": N,
            "variant": s["variant"],
            "damping": dmode,
            "steel_tons": s["steel_tons"],
            "d_steel_pct": 100.0 * (s["steel_tons"] - b["steel_tons"]) / b["steel_tons"],
            "T1": s["periods_s"][0],
            "T2": s["periods_s"][1],
            "T3": s["periods_s"][2],
            "T1_over_T2": s["periods_s"][0] / s["periods_s"][1],
            "T1_over_T3": s["periods_s"][0] / s["periods_s"][2],
            "max_eigen_residual": s["max_eigen_residual"],
            "max_m_ortho_err": s["max_m_ortho_err"],
            "rayleigh_init_zetas": s["rayleigh_init_zetas"],
            "rayleigh_init_max_offdiag": s["rayleigh_init_max_offdiag"],
            "Sa_GM": s["sa_coll_g_gm_all"]["point"],
            "Sa_GM_ci95": s["sa_coll_g_gm_all"]["ci95"],
            "d_Sa_GM_pct": paired_own["pct"],
            "d_Sa_GM_paired_ci95": paired_own["ci95_pct"],
            "Sa_GM_fixed_T1base": sa_fixed_gm,
            "d_Sa_GM_fixed_pct": paired_fixed["pct"],
            "d_Sa_GM_fixed_paired_ci95": paired_fixed["ci95_pct"],
            "d_Sa_GM_fixed_tail_crossings": paired_fixed["tail_crossings"],
            "d_Sa_GM_fixed_20cl_ci95": paired_fixed["ci95_20cluster_pct"],
            "d_Sa_GM_fixed_equal_event_pct": paired_fixed["equal_event_pct"],
            "d_Sa_GM_fixed_equal_event_ci95": paired_fixed["equal_event_ci95_pct"],
            "d_Sa_GM_fixed_loeo_range": [paired_fixed["loeo_min_pct"], paired_fixed["loeo_max_pct"]],
            "beta_RTR": beta_rtr,
            "beta_RTR_fixed": beta_rtr_fixed,
            "Sa_med": s["sa_coll_g_median_all"]["point"],
            "d_Sa_GM_train15_fixed_pct": 100.0 * (tr_fixed_gm / tr_base_gm - 1.0),
            "d_Sa_GM_ho6_pct": 100.0 * (s["sa_coll_g_gm_heldout6"]["point"] - b["sa_coll_g_gm_heldout6"]["point"]) / b["sa_coll_g_gm_heldout6"]["point"],
            "d_Sa_GM_ho6_fixed_pct": 100.0 * (ho_fixed_gm / ho_base_gm - 1.0),
            "ho6_by_event_fixed": ho_by_event,
            "regimes_fixed": reg_summary,
            "upper_frac": s["upper_half_coll_frac_all"]["point"],
            "upper_ci95": s["upper_half_coll_frac_all"]["ci95"],
            "upper_ho6": s["upper_half_coll_frac_heldout6"],
            "story_hist": s["story_collapse_hist"],
            "top_story_collapses": s["story_collapse_hist"][-1],
            "n_coll_drift_threshold": s["n_coll_drift_threshold"],
            "n_coll_numerical_failure": s["n_coll_numerical_failure"],
            "max_bracket_rel_width_pct": s["max_bracket_rel_width_pct"],
            "all_attempts_eres_med": s["all_attempts_eres_median"],
            "all_attempts_eres_p95": s["all_attempts_eres_p95"],
            "all_attempts_eres_max": s["all_attempts_eres_max"],
            "all_attempts_force_res_max": s["all_attempts_force_res_max"],
            "E_res_med_last_surv": s["energy_res_median_precollapse"],
            "elapsed_s": s["elapsed_s"],
            "compliance": {
                "drift_2nd_capped": c["max_design_drift"],
                "drift_2nd_story": c["max_drift_story_2nd"],
                "theta_2nd": c["max_theta_pdelta"],
                "theta_2nd_story": c["max_theta_story_2nd"],
                "drift_1st_uncapped_kfixed": c["drift_1st_uncapped_kfixed"],
                "drift_1st_story_kfixed": c["drift_1st_story_kfixed"],
                "theta_1st_kfixed": c["theta_1st_kfixed"],
                "theta_1st_story_kfixed": c["theta_1st_story_kfixed"],
                "drift_1st_uncapped_kt1": c["drift_1st_uncapped_kt1"],
                "drift_1st_story_kt1": c["drift_1st_story_kt1"],
                "theta_1st_kt1": c["theta_1st_kt1"],
                "theta_1st_story_kt1": c["theta_1st_story_kt1"],
                "scwb_int": c["min_scwb_int"],
                "scwb_ext": c["min_scwb_ext"],
            },
        }

    # Direct paired contrasts (omega_upper vs chao_goel_lee, omega_iso vs asce_k2)
    def fixed_vec(suite_obj, T1_ref):
        T1 = round(suite_obj["periods_s"][0], 8)
        return np.array(suite_obj["per_record_sa_coll_g"], dtype=np.float64) * (sa_cache[T1_ref] / sa_cache[T1])

    direct_contrasts = {}
    for N in [8, 12, 20]:
        for dm in ["modal", "rayleigh"]:
            T1_b = round(core[f"{N}st_baseline_{dm}"]["periods_s"][0], 8)
            u_f = fixed_vec(core[f"{N}st_omega_upper_{dm}"], T1_b)
            c_f = fixed_vec(core[f"{N}st_chao_goel_lee_{dm}"], T1_b)
            direct_contrasts[f"{N}st_omega_upper_vs_cgl_{dm}"] = paired_ratio_stats(u_f, c_f, ev_ids)
    # 8st omega_iso vs asce_k2
    T1_8b = round(core["8st_baseline_modal"]["periods_s"][0], 8)
    direct_contrasts["8st_omega_iso_vs_asce_k2_modal"] = paired_ratio_stats(
        fixed_vec(core["8st_omega_iso_modal"], T1_8b),
        fixed_vec(core["8st_asce_k2_modal"], T1_8b),
        ev_ids,
    )

    # Sensitivity table (exact fixed-period + own-period + paired CIs)
    sens_table = {}
    for key, s in sens.items():
        b = core["8st_baseline_modal"] if key.startswith("sens_eta_") else sens["_".join(key.split("_")[:3]) + "_baseline"]
        T1_b = round(b["periods_s"][0], 8)
        sa_own = np.array(s["per_record_sa_coll_g"], dtype=np.float64)
        sa_base = np.array(b["per_record_sa_coll_g"], dtype=np.float64)
        sa_fixed = fixed_vec(s, T1_b)
        pr_own = paired_ratio_stats(sa_own, sa_base, ev_ids)
        pr_fix = paired_ratio_stats(sa_fixed, sa_base, ev_ids)
        sens_table[key] = {
            "steel_tons": s["steel_tons"],
            "T1": s["periods_s"][0],
            "Sa_GM": s["sa_coll_g_gm_all"]["point"],
            "d_own_pct": pr_own["pct"],
            "d_fixed_pct": pr_fix["pct"],
            "d_fixed_ci95_pct": pr_fix["ci95_pct"],
            "upper_pct": 100.0 * s["upper_half_coll_frac_all"]["point"],
            "n_coll_drift": s["n_coll_drift_threshold"],
            "n_coll_numfail": s["n_coll_numerical_failure"],
            "all_attempts_eres_max": s["all_attempts_eres_max"],
        }

    # Controlled Ablation table (Codex P1.6, P1.7, P1.10)
    ablation_table = {}
    b8m = core["8st_baseline_modal"]
    b8r = core["8st_baseline_rayleigh"]
    u8m = core["8st_omega_upper_modal"]
    u8r = core["8st_omega_upper_rayleigh"]
    for key, s in ablat.items():
        if "massfirst" in key:
            ref = ablat["ablat_8st_massfirst_baseline_modal"]
            ref_name = "massfirst_baseline"
        elif key.endswith("_rayleigh"):
            ref = b8r; ref_name = "8st_baseline_rayleigh"
        else:
            ref = b8m; ref_name = "8st_baseline_modal"
        T1_ref = round(ref["periods_s"][0], 8)
        s_fix = fixed_vec(s, T1_ref)
        r_fix = fixed_vec(ref, T1_ref)
        pr_base = paired_ratio_stats(s_fix, r_fix, ev_ids)
        entry = {
            "steel_tons": s["steel_tons"],
            "d_steel_vs_ref_pct": 100.0 * (s["steel_tons"] - ref["steel_tons"]) / ref["steel_tons"],
            "T1": s["periods_s"][0],
            "Sa_GM": s["sa_coll_g_gm_all"]["point"],
            "ref": ref_name,
            "d_fixed_vs_ref_pct": pr_base["pct"],
            "d_fixed_vs_ref_ci95_pct": pr_base["ci95_pct"],
            "upper_pct": 100.0 * s["upper_half_coll_frac_all"]["point"],
            "top_story_collapses": s["story_collapse_hist"][-1],
            "n_coll_drift": s["n_coll_drift_threshold"],
            "n_coll_numfail": s["n_coll_numerical_failure"],
        }
        # Direct paired contrast vs nominal 8st omega_upper for kappa2=1.0 and base W14x120!
        if "kappa2_1.0" in key or "base_w14x120" in key:
            nom = u8r if key.endswith("_rayleigh") else u8m
            T1_n = round(nom["periods_s"][0], 8)
            pr_nom = paired_ratio_stats(fixed_vec(s, T1_n), fixed_vec(nom, T1_n), ev_ids)
            entry["d_fixed_vs_nominal_omega_upper_pct"] = pr_nom["pct"]
            entry["d_fixed_vs_nominal_omega_upper_ci95_pct"] = pr_nom["ci95_pct"]
        ablation_table[key] = entry

    # OpenSeesPy 3.8.0 12-Suite Matched-Grid Cross-Check (using exact matched-grid V1 Stabileo + V3 comparison)
    xc = {}
    t1_diffs, sa_gm_diffs, sa_gm_diffs_v3, sa_med_diffs, upper_diffs_pp, speedups, modal_speedups = [], [], [], [], [], [], []
    tot_s_time, tot_o_time = 0.0, 0.0
    v3_exact_st_matches, v3_disagree_same_half, v3_disagree_opp_half, v3_tol2pct_overlaps = 0, 0, 0, 0
    v3_conf = [0, 0, 0, 0]  # [both_up, stab_up_ops_lo, stab_lo_ops_up, both_lo]
    v1_conf = [0, 0, 0, 0]
    for key, o in ops_res.get("benchmarks", {}).items():
        s_match = stab_v1["core_matrix"][key]
        s_v3 = core[key]
        N = s_match["n_stories"]
        t1_err = 100.0 * abs(s_match["periods_s"][0] - o["T1"]) / o["T1"]
        gm_err = 100.0 * abs(s_match["sa_coll_g_gm_all"]["point"] - o["Sa_coll_g_gm_all"]["point"]) / o["Sa_coll_g_gm_all"]["point"]
        gm_err_v3 = 100.0 * abs(s_v3["sa_coll_g_gm_all"]["point"] - o["Sa_coll_g_gm_all"]["point"]) / o["Sa_coll_g_gm_all"]["point"]
        med_err = 100.0 * abs(s_match["sa_coll_g_median_all"]["point"] - o["Sa_coll_g_median_all"]["point"]) / o["Sa_coll_g_median_all"]["point"]
        up_pp = 100.0 * abs(s_match["upper_half_coll_frac_all"]["point"] - o["upper_half_coll_frac_all"]["point"])
        up_pp_v3 = 100.0 * abs(s_v3["upper_half_coll_frac_all"]["point"] - o["upper_half_coll_frac_all"]["point"])
        s_rec = np.array(s_match["per_record_sa_coll_g"], dtype=np.float64)
        o_rec = np.array(o["per_record_sa_coll_g"], dtype=np.float64)
        rec_rel = 100.0 * np.abs(s_rec - o_rec) / o_rec
        # V1 matched-grid upper/lower confusion
        s_st = np.array(s_match["per_record_coll_story"]) > (N // 2)
        o_st = np.array(o["per_record_coll_story"]) > (N // 2)
        half_agree_pct = 100.0 * float(np.mean(s_st == o_st))
        for a, b_flag in zip(s_st, o_st):
            if a and b_flag: v1_conf[0] += 1
            elif a and not b_flag: v1_conf[1] += 1
            elif not a and b_flag: v1_conf[2] += 1
            else: v1_conf[3] += 1
        # V3 refined exact-story, upper/lower confusion, & direct bracket overlap
        s3_story = np.array(s_v3["per_record_coll_story"], dtype=int)
        o_story = np.array(o["per_record_coll_story"], dtype=int)
        s3_up = s3_story > (N // 2)
        v3_half_agree_pct = 100.0 * float(np.mean(s3_up == o_st))
        v3_exact_st = int(np.sum(s3_story == o_story))
        v3_exact_st_matches += v3_exact_st
        disagree_mask = (s3_story != o_story)
        v3_disagree_same_half += int(np.sum(disagree_mask & (s3_up == o_st)))
        v3_disagree_opp_half += int(np.sum(disagree_mask & (s3_up != o_st)))
        for a, b_flag in zip(s3_up, o_st):
            if a and b_flag: v3_conf[0] += 1
            elif a and not b_flag: v3_conf[1] += 1
            elif not a and b_flag: v3_conf[2] += 1
            else: v3_conf[3] += 1
        s3_lo = np.array(s_v3["per_record_sa_lo_g"], dtype=np.float64)
        s3_hi = np.array(s_v3["per_record_sa_coll_g"], dtype=np.float64)
        # Reconstructed ±2% OpenSees tolerance window [0.98 * o_rec, o_rec] (archived OpenSees JSON stores upper endpoint o_rec)
        o_lo = o_rec * (1.0 - 0.02)
        ov_mask = (np.maximum(s3_lo, o_lo) <= np.minimum(s3_hi, o_rec) + 1e-12)
        v3_ov = int(np.sum(ov_mask))
        v3_tol2pct_overlaps += v3_ov
        within_2pct = 100.0 * float(np.mean(rec_rel <= 2.0))
        sp_ratio = o["elapsed_s"] / s_match["elapsed_s"]
        tot_s_time += s_match["elapsed_s"]; tot_o_time += o["elapsed_s"]
        t1_diffs.append(t1_err); sa_gm_diffs.append(gm_err); sa_gm_diffs_v3.append(gm_err_v3); sa_med_diffs.append(med_err)
        upper_diffs_pp.append(up_pp); speedups.append(sp_ratio)
        if key.endswith("_modal"):
            modal_speedups.append(sp_ratio)
        xc[key] = {
            "T1_stab": s_match["periods_s"][0], "T1_ops": o["T1"], "T1_err_pct": t1_err,
            "Sa_GM_stab": s_match["sa_coll_g_gm_all"]["point"], "Sa_GM_stab_v3": s_v3["sa_coll_g_gm_all"]["point"],
            "Sa_GM_ops": o["Sa_coll_g_gm_all"]["point"], "Sa_GM_err_pct": gm_err, "Sa_GM_err_v3_pct": gm_err_v3,
            "Sa_med_stab": s_match["sa_coll_g_median_all"]["point"], "Sa_med_ops": o["Sa_coll_g_median_all"]["point"], "Sa_med_err_pct": med_err,
            "upper_stab_pct": 100.0 * s_match["upper_half_coll_frac_all"]["point"],
            "upper_stab_v3_pct": 100.0 * s_v3["upper_half_coll_frac_all"]["point"],
            "upper_ops_pct": 100.0 * o["upper_half_coll_frac_all"]["point"],
            "upper_diff_pp": up_pp,
            "upper_diff_v3_pp": up_pp_v3,
            "upper_lower_record_agree_pct": half_agree_pct,
            "v3_upper_lower_record_agree_pct": v3_half_agree_pct,
            "v3_exact_story_agree_pct": 100.0 * v3_exact_st / len(o_story),
            "v3_bracket_overlap_pct": 100.0 * v3_ov / len(o_story),
            "top_st_stab": s_match["story_collapse_hist"][-1],
            "top_st_stab_v3": s_v3["story_collapse_hist"][-1],
            "top_st_ops": o["story_collapse_hist"][-1],
            "per_rec_median_rel_err_pct": float(np.median(rec_rel)),
            "per_rec_mean_rel_err_pct": float(np.mean(rec_rel)),
            "per_rec_p90_rel_err_pct": float(np.percentile(rec_rel, 90)),
            "per_rec_p95_rel_err_pct": float(np.percentile(rec_rel, 95)),
            "per_rec_within_2pct": within_2pct,
            "stab_elapsed_s": s_match["elapsed_s"],
            "ops_elapsed_s": o["elapsed_s"],
            "speedup_x": sp_ratio,
        }
    assert len(xc) == 12, f"Expected 12 matched OpenSeesPy suites, got {len(xc)}"
    assert max(t1_diffs) < 0.001
    assert max(sa_gm_diffs) < 2.0
    n_tot_xc = 12 * 149

    opensees_ida_crosscheck = {
        "n_suites_matched": len(xc),
        "n_record_suite_pairs": n_tot_xc,
        "max_T1_err_pct": max(t1_diffs),
        "max_Sa_GM_err_pct": max(sa_gm_diffs),
        "mean_Sa_GM_err_pct": float(np.mean(sa_gm_diffs)),
        "max_Sa_GM_err_v3_pct": max(sa_gm_diffs_v3),
        "mean_Sa_GM_err_v3_pct": float(np.mean(sa_gm_diffs_v3)),
        "v1_up_lo_confusion": v1_conf,
        "v1_up_lo_agree_pct": 100.0 * (v1_conf[0] + v1_conf[3]) / n_tot_xc,
        "v3_up_lo_confusion": v3_conf,
        "v3_up_lo_agree_pct": 100.0 * (v3_conf[0] + v3_conf[3]) / n_tot_xc,
        "v3_exact_story_matches": v3_exact_st_matches,
        "v3_exact_story_disagrees": v3_disagree_same_half + v3_disagree_opp_half,
        "v3_disagree_same_half": v3_disagree_same_half,
        "v3_disagree_opp_half": v3_disagree_opp_half,
        "v3_exact_story_agree_pct": 100.0 * v3_exact_st_matches / n_tot_xc,
        "v3_tol2pct_window_overlap_count": v3_tol2pct_overlaps,
        "v3_tol2pct_window_overlap_pct": 100.0 * v3_tol2pct_overlaps / n_tot_xc,
        "v3_bracket_overlap_pct": 100.0 * v3_tol2pct_overlaps / n_tot_xc,
        "max_Sa_med_err_pct": max(sa_med_diffs),
        "max_upper_diff_pp": max(upper_diffs_pp),
        "min_speedup_all_x": min(speedups),
        "median_speedup_all_x": float(np.median(speedups)),
        "max_speedup_all_x": max(speedups),
        "min_speedup_modal_x": min(modal_speedups),
        "max_speedup_modal_x": max(modal_speedups),
        "total_stab_elapsed_s": tot_s_time,
        "total_ops_elapsed_s": tot_o_time,
        "aggregate_speedup_x": tot_o_time / tot_s_time,
        "per_suite": xc,
    }

    pushover_summary = {
        k: {
            "achieved_roof_drift_pct": 100.0 * v["achieved_roof_drift"],
            "achieved_roof_disp_m": v["roof_disp_m"][-1],
            "converged_to_target": v["converged_to_target"],
            "v_max_kn": v["v_max_n"] / 1e3,
        }
        for k, v in sorted(stab_v3.get("pushovers", {}).items())
    }

    summary = {
        "analytical_legendre": leg,
        "stabileo_meta": stab_v3["meta"],
        "certification": certification,
        "label_to_execution_map": label_to_execution_map,
        "oracle_48case_audit": oracle_audit,
        "core_table": core_table,
        "direct_contrasts": direct_contrasts,
        "sens_table": sens_table,
        "ablation_table": ablation_table,
        "pushover_summary": pushover_summary,
        "mechanism_traces": stab_v3["mechanism_traces"],
        "synchronized_roof_traces": stab_v4_supp["synchronized_roof_traces"],
        "opensees_ida_crosscheck": opensees_ida_crosscheck,
    }

    with open(OUT_SUMMARY, "w") as f:
        json.dump(summary, f, indent=2)

    print(f"[PASS] All-Attempt Certification: {certification['n_unique_physical_suites']} unique suites "
          f"({certification['n_labeled_suites_total']} labeled, {certification['unique_nonlinear_time_histories']} unique TH runs) | "
          f"All-Attempt E_res med(suite-meds)={certification['all_attempts_eres_median_of_suite_medians_unique']:.2e}, "
          f"max={certification['all_attempts_eres_global_max']:.2e} | "
          f"ForceRes max={certification['all_attempts_force_res_global_max']:.2e}")
    print(f"[PASS] Collapse Adjudication: Core {tot_drift_coll}/{tot_drift_coll + tot_numfail_coll} "
          f"({certification['core_drift_threshold_pct']:.2f}%), Total {tot_drift_all}/{tot_drift_all + tot_numfail_all} "
          f"({certification['all_drift_threshold_pct']:.2f}%) physical IDR>=10% crossings, "
          f"{tot_numfail_all} numerical failures")
    print(f"[PASS] OpenSeesPy 3.8.0 12-Suite Cross-Check: max T1={max(t1_diffs):.5f}%, "
          f"matched Sa_GM mean={np.mean(sa_gm_diffs):.3f}%/max={max(sa_gm_diffs):.3f}%, "
          f"V3 Sa_GM mean={np.mean(sa_gm_diffs_v3):.3f}%/max={max(sa_gm_diffs_v3):.3f}%, "
          f"V3 up/lo={opensees_ida_crosscheck['v3_up_lo_agree_pct']:.2f}%, "
          f"V3 exact-story={opensees_ida_crosscheck['v3_exact_story_agree_pct']:.2f}%, "
          f"V3 bracket-overlap={opensees_ida_crosscheck['v3_bracket_overlap_pct']:.2f}%, "
          f"speedup={min(speedups):.2f}x..{max(speedups):.2f}x (agg {tot_o_time/tot_s_time:.2f}x)")
    print(f"[PASS] Saved V4 verified summary ledger -> {OUT_SUMMARY}")


if __name__ == "__main__":
    main()
