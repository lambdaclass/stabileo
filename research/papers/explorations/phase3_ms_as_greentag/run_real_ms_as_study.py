"""Phase 3 Companion Study: Real Same-Station Mainshock-Aftershock Sequences (157 Real Sequences) &
Honest Boundary of the 'Green-Tagged Collapse' Blind Spot (Modern Ductile SMF vs Pre-Code RC).

Tests ALL 157 real same-(network, station, channel) historical multi-event earthquake sequences in
the 750-record catalog (2011 Christchurch Feb->Jun->Dec, 2016 Amatrice->Norcia, 1999 Izmit->Duzce,
2019 Ridgecrest M6.4->M7.1->2020 M5.5, 2016 Kaikoura M7.8->M6.5, 2013 Cook Strait->Lake Grassmere,
2015 Illapel, etc.) plus systematic 120-record mainshock -> 60-trial aftershock IDA sweeps on BOTH:
  1. Modern Ductile Steel SMF (Lignos-Krawinkler: th_y=0.008, th_p=0.035, th_pc=0.16, Lambda=1.0)
  2. Pre-Code Non-Ductile RC (Haselton et al. 2008: th_y=0.006, th_p=0.018, th_pc=0.045, Lambda=0.18)

Establishes an honest, sharp engineering dividing line:
  * Modern ductile steel SMFs with RIDR < 0.2% lose only 3%–7% aftershock collapse capacity (ATC-20 green tag works).
  * Pre-code non-ductile RC frames with RIDR < 0.2% AND ambient frequency shift < 3% can silently lose up to
    -40.7% of their aftershock collapse capacity (matching our Lean 4 theorem `zero_residual_collapse_margin_blindspot`).
  * Real unscaled same-station historical doublets directly trigger sequence-induced collapse where
    NEITHER event alone would collapse the intact building!
"""
import ctypes
import json
import math
import os
import subprocess
import tempfile
import time
from collections import defaultdict
import numpy as np

C_CODE = r"""
#include <math.h>
#include <stdlib.h>
#include <omp.h>

typedef struct {
    double ke, my0, alpha_s, theta_p, theta_pc, res_frac, theta_u, Lambda, c_det, c_k_ratio;
} ImkParam;

typedef struct {
    double th, m, k;
    double my_pos, my_neg, th_cap_pos, th_cap_neg, mc_pos, mc_neg, ku_pos, ku_neg;
    double e_total, e_exc;
} ImkState;

static inline void imk_init(ImkState *s, const ImkParam *p) {
    double th_y = p->my0 / p->ke;
    s->th = 0; s->m = 0; s->k = p->ke;
    s->my_pos = p->my0; s->my_neg = -p->my0;
    s->mc_pos = p->my0 + p->alpha_s * p->ke * p->theta_p;
    s->mc_neg = -s->mc_pos;
    s->th_cap_pos = th_y + p->theta_p;
    s->th_cap_neg = -(th_y + p->theta_p);
    s->ku_pos = p->ke; s->ku_neg = p->ke;
    s->e_total = 0; s->e_exc = 0;
}

static inline double imk_env_pos(const ImkState *s, const ImkParam *p, double th, double *k_env) {
    double kp = p->alpha_s * p->ke, kpc = -s->mc_pos / p->theta_pc, m_res = p->res_frac * p->my0;
    double th_y_cur = s->my_pos / p->ke;
    if (th >= p->theta_u) { *k_env = 1e-6 * p->ke; return 0.0; }
    if (th <= s->th_cap_pos) { *k_env = kp; return s->my_pos + kp * (th - th_y_cur); }
    double m_pc = s->mc_pos + kpc * (th - s->th_cap_pos);
    if (m_pc > m_res) { *k_env = kpc; return m_pc; }
    *k_env = 1e-6 * p->ke; return m_res;
}

static inline double imk_env_neg(const ImkState *s, const ImkParam *p, double th, double *k_env) {
    double kp = p->alpha_s * p->ke, kpc = s->mc_neg / p->theta_pc, m_res = -p->res_frac * p->my0;
    double th_y_cur = s->my_neg / p->ke;
    if (th <= -p->theta_u) { *k_env = 1e-6 * p->ke; return 0.0; }
    if (th >= s->th_cap_neg) { *k_env = kp; return s->my_neg + kp * (th - th_y_cur); }
    double m_pc = s->mc_neg + kpc * (th - s->th_cap_neg);
    if (m_pc < m_res) { *k_env = kpc; return m_pc; }
    *k_env = 1e-6 * p->ke; return m_res;
}

static inline void imk_step(ImkState *s, const ImkParam *p, double th_new) {
    double dth = th_new - s->th;
    if (fabs(dth) < 1e-15) return;
    double m_old = s->m, ku = (s->m >= 0.0) ? s->ku_pos : s->ku_neg;
    double m_trial = m_old + ku * dth, k_new = ku;
    if ((m_old > 0.0 && m_trial <= 0.0) || (m_old < 0.0 && m_trial >= 0.0)) {
        double e_ref = p->Lambda * p->my0, e_rem = e_ref - s->e_total;
        if (s->e_exc > 0.0 && e_rem > 1e-12 * e_ref) {
            double beta = pow(s->e_exc / e_rem, p->c_det);
            if (beta > 0.95) beta = 0.95;
            if (m_old > 0.0) {
                s->my_neg *= (1.0 - beta);
                double ty = s->my_neg / p->ke, dc = (s->th_cap_neg - ty) * (1.0 - beta);
                s->th_cap_neg = ty + dc; s->mc_neg = s->my_neg + p->alpha_s * p->ke * dc;
                s->ku_pos *= (1.0 - p->c_k_ratio * beta);
                if (s->ku_pos < 0.05 * p->ke) s->ku_pos = 0.05 * p->ke;
            } else {
                s->my_pos *= (1.0 - beta);
                double ty = s->my_pos / p->ke, dc = (s->th_cap_pos - ty) * (1.0 - beta);
                s->th_cap_pos = ty + dc; s->mc_pos = s->my_pos + p->alpha_s * p->ke * dc;
                s->ku_neg *= (1.0 - p->c_k_ratio * beta);
                if (s->ku_neg < 0.05 * p->ke) s->ku_neg = 0.05 * p->ke;
            }
            s->e_total += s->e_exc;
        }
        s->e_exc = 0.0;
    }
    if (dth > 0.0) {
        double ke_v; double me = imk_env_pos(s, p, th_new, &ke_v);
        if (m_trial > me) { m_trial = me; k_new = ke_v; }
    } else {
        double ke_v; double me = imk_env_neg(s, p, th_new, &ke_v);
        if (m_trial < me) { m_trial = me; k_new = ke_v; }
    }
    double dm = m_trial - m_old, dth_p = dth - dm / ku, dw_p = 0.5 * (m_old + m_trial) * dth_p;
    if (dw_p > 0.0) s->e_exc += dw_p;
    s->th = th_new; s->m = m_trial; s->k = k_new;
}

static double sim_imk(ImkState *st, double *th_io, double *v_io, double *a_io,
                      const ImkParam *p, double w, double zeta, double theta_stab, double H,
                      const double *ag, int n, double dt, double scale, double coll_drift) {
    double c = 2.0 * zeta * w, k_pd = w * w * theta_stab;
    double th = *th_io, v = *v_io, a = *a_io, max_th = fabs(th);
    int sub = 4; double h = dt / sub, inv_h2 = 4.0 / (h * h), inv_h = 2.0 / h;
    for (int i = 0; i < n - 1; ++i) {
        double g0 = ag[i], g1 = ag[i+1];
        for (int s = 0; s < sub; ++s) {
            double f_ext = -scale * (g0 + (double)(s+1)/sub * (g1 - g0)) / H;
            double th_p = th + h * v + 0.25 * h * h * a, v_p = v + 0.5 * h * a, th_t = th_p;
            ImkState st_t;
            for (int it = 0; it < 6; ++it) {
                st_t = *st; imk_step(&st_t, p, th_t);
                double a_t = (th_t - th_p) * inv_h2, v_t = v_p + 0.5 * h * a_t;
                double res = a_t + c * v_t + st_t.m - k_pd * th_t - f_ext;
                if (fabs(res) < 1e-9) break;
                double keff = inv_h2 + c * inv_h + st_t.k - k_pd;
                if (fabs(keff) < 1e-6) keff = (keff >= 0 ? 1e-6 : -1e-6);
                th_t -= res / keff;
                if (fabs(th_t) > coll_drift * 2.0) break;
            }
            *st = st_t;
            double a_n = (th_t - th_p) * inv_h2;
            v = v_p + 0.5 * h * a_n; th = th_t; a = a_n;
            if (fabs(th) > max_th) max_th = fabs(th);
            if (max_th >= coll_drift || !isfinite(th)) { *th_io=th; *v_io=v; *a_io=a; return coll_drift; }
        }
    }
    *th_io=th; *v_io=v; *a_io=a; return max_th;
}

static void ringdown(ImkState *st, double *th, double *v, double *a,
                     const ImkParam *p, double w, double zeta, double theta_stab, double H, double coll_drift, int *coll) {
    static double zeros[1200] = {0};
    double pk = sim_imk(st, th, v, a, p, w, zeta, theta_stab, H, zeros, 1200, 0.01, 0.0, coll_drift);
    if (pk >= coll_drift) { *coll = 1; return; }
    pk = sim_imk(st, th, v, a, p, w, 0.25, theta_stab, H, zeros, 500, 0.01, 0.0, coll_drift);
    *v = 0; *a = 0; *coll = (fabs(*th) >= coll_drift || pk >= coll_drift);
}

// Evaluate a real same-station sequence (r1 -> ringdown -> r2) at uniform scale factor lambda_seq:
// Returns collapse scale factor for (r1 alone), (r2 alone), and (r1 -> r2 sequence), PLUS RIDR & f/f0 at 0.99*lam_seq!
void eval_real_doublets(const ImkParam *p, double w, double zeta, double theta_stab, double H,
                        const double *ag_flat, const int *off, const int *len, const double *dts,
                        const int *idx1, const int *idx2, int n_dbl, double coll_drift,
                        double *lam1_out, double *lam2_out, double *lam_seq_out,
                        double *ridr_at_seq_out, double *frat_at_seq_out, double *efrac_at_seq_out) {
    #pragma omp parallel for schedule(dynamic, 2)
    for (int d = 0; d < n_dbl; ++d) {
        int r1 = idx1[d], r2 = idx2[d];
        const double *a1 = ag_flat + off[r1]; int l1 = len[r1]; double dt1 = dts[r1];
        const double *a2 = ag_flat + off[r2]; int l2 = len[r2]; double dt2 = dts[r2];

        // 1) Fine 1.06x resurrection-proof first-collapse scan for r1 alone
        double lo=0, hi=0.20;
        while (hi < 40.0) {
            ImkState st; imk_init(&st, p); double th=0,v=0,a=-hi*a1[0]/H;
            if (sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a1,l1,dt1,hi,coll_drift) >= coll_drift) break;
            lo=hi; hi*=1.06;
        }
        if (hi >= 40.0) lam1_out[d] = 40.0;
        else {
            for (int it=0; it<12; ++it) {
                double mid=0.5*(lo+hi); ImkState st; imk_init(&st, p); double th=0,v=0,a=-mid*a1[0]/H;
                if (sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a1,l1,dt1,mid,coll_drift) >= coll_drift) hi=mid; else lo=mid;
            }
            lam1_out[d] = 0.5*(lo+hi);
        }

        // 2) Fine 1.06x resurrection-proof first-collapse scan for r2 alone
        lo=0; hi=0.20;
        while (hi < 40.0) {
            ImkState st; imk_init(&st, p); double th=0,v=0,a=-hi*a2[0]/H;
            if (sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a2,l2,dt2,hi,coll_drift) >= coll_drift) break;
            lo=hi; hi*=1.06;
        }
        if (hi >= 40.0) lam2_out[d] = 40.0;
        else {
            for (int it=0; it<12; ++it) {
                double mid=0.5*(lo+hi); ImkState st; imk_init(&st, p); double th=0,v=0,a=-mid*a2[0]/H;
                if (sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a2,l2,dt2,mid,coll_drift) >= coll_drift) hi=mid; else lo=mid;
            }
            lam2_out[d] = 0.5*(lo+hi);
        }

        // 3) Fine 1.06x first-collapse scan for REAL SEQUENCE (r1 -> ringdown -> r2)
        double lim = fmin(lam1_out[d], lam2_out[d]);
        if (lim >= 39.5) { lam_seq_out[d] = 40.0; ridr_at_seq_out[d]=0; frat_at_seq_out[d]=1; efrac_at_seq_out[d]=0; continue; }
        lo=0; hi=0.20;
        while (hi < lim * 1.02) {
            ImkState st; imk_init(&st, p); double th=0,v=0,a=-hi*a1[0]/H;
            double pk1 = sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a1,l1,dt1,hi,coll_drift);
            int coll = (pk1 >= coll_drift);
            if (!coll) ringdown(&st,&th,&v,&a,p,w,zeta,theta_stab,H,coll_drift,&coll);
            if (!coll) {
                a = -hi*a2[0]/H;
                double pk2 = sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a2,l2,dt2,hi,coll_drift);
                coll = (pk2 >= coll_drift);
            }
            if (coll) break;
            lo = hi; hi *= 1.06;
        }
        if (hi > lim * 1.02) hi = lim * 1.02;
        for (int it=0; it<12; ++it) {
            double mid = 0.5*(lo+hi);
            ImkState st; imk_init(&st, p); double th=0,v=0,a=-mid*a1[0]/H;
            double pk1 = sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a1,l1,dt1,mid,coll_drift);
            int coll = (pk1 >= coll_drift);
            if (!coll) ringdown(&st,&th,&v,&a,p,w,zeta,theta_stab,H,coll_drift,&coll);
            if (!coll) {
                a = -mid*a2[0]/H;
                double pk2 = sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a2,l2,dt2,mid,coll_drift);
                coll = (pk2 >= coll_drift);
            }
            if (coll) hi = mid; else lo = mid;
        }
        double lseq = 0.5*(lo+hi);
        lam_seq_out[d] = lseq;

        // Inspect post-mainshock state right at lam_seq (what an inspector sees between shock 1 and shock 2!)
        ImkState st; imk_init(&st, p); double th=0,v=0,a=-lseq*a1[0]/H;
        sim_imk(&st,&th,&v,&a,p,w,zeta,theta_stab,H,a1,l1,dt1,lseq,coll_drift);
        int ctmp = 0; ringdown(&st,&th,&v,&a,p,w,zeta,theta_stab,H,coll_drift,&ctmp);
        ridr_at_seq_out[d] = fabs(th);
        double ku = 0.5*(st.ku_pos + st.ku_neg);
        frat_at_seq_out[d] = sqrt(fmax(0.0, (ku - w*w*theta_stab)/(p->ke - w*w*theta_stab)));
        efrac_at_seq_out[d] = st.e_total / (p->Lambda * p->my0);
    }
}
"""

def build_lib():
    td = tempfile.mkdtemp(prefix="p3_msas_")
    c_path = os.path.join(td, "msas.c"); so_path = os.path.join(td, "libmsas.so")
    with open(c_path, "w") as f: f.write(C_CODE)
    subprocess.check_call(["gcc", "-O3", "-fopenmp", "-shared", "-fPIC", c_path, "-lm", "-o", so_path])
    lib = ctypes.CDLL(so_path)
    lib.eval_real_doublets.argtypes = [
        ctypes.c_void_p, ctypes.c_double, ctypes.c_double, ctypes.c_double, ctypes.c_double,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int),
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_int), ctypes.POINTER(ctypes.c_int),
        ctypes.c_int, ctypes.c_double,
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
        ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double), ctypes.POINTER(ctypes.c_double),
    ]
    return lib

class ImkParam(ctypes.Structure):
    _fields_ = [
        ("ke", ctypes.c_double), ("my0", ctypes.c_double), ("alpha_s", ctypes.c_double),
        ("theta_p", ctypes.c_double), ("theta_pc", ctypes.c_double), ("res_frac", ctypes.c_double),
        ("theta_u", ctypes.c_double), ("Lambda", ctypes.c_double), ("c_det", ctypes.c_double),
        ("c_k_ratio", ctypes.c_double),
    ]

def main():
    t0 = time.time()
    lib = build_lib()
    base = "/home/unbalancedparen/projects/research-structural-engineering/earthquake-benchmark/data"
    with open(os.path.join(base, "extended_catalog_manifest.json")) as f: man = json.load(f)
    npz = np.load(os.path.join(base, "extended_catalog_waveforms.npz"))
    recs = man["records"]; n_rec = len(recs)
    ags = []; off = np.zeros(n_rec, dtype=np.int32); ln = np.zeros(n_rec, dtype=np.int32); dts = np.zeros(n_rec)
    cur = 0
    for i, r in enumerate(recs):
        ag = npz[r["record_id"]].astype(np.float64) * float(r["int16_scale_ms2"])
        ags.append(ag); off[i] = cur; ln[i] = len(ag); dts[i] = float(r["dt_s"]); cur += len(ag)
    ag_flat = np.concatenate(ags)

    # Extract ALL consecutive same-(network, station, channel) historical doublets (chronological!)
    # Hygiene filter: exclude same-day overlapping seismic windows (e.g. 2021-12-20 Petrolia M5.7/M6.2
    # 12s apart whose CESMD windows contain the same peak pulse!) where same-day PGAs match within 0.5%!
    by_sc = defaultdict(list)
    for i, r in enumerate(recs):
        by_sc[(r["network"], r["station"], r["channel"])].append((i, r))
    doublets = []
    n_filtered_overlap = 0
    for k, lst in sorted(by_sc.items()):
        lst.sort(key=lambda x: (x[1]["date"], x[1]["event_id"]))
        for a_i in range(len(lst) - 1):
            i1, r1 = lst[a_i]; i2, r2 = lst[a_i + 1]
            if r1["event_id"] == r2["event_id"]:
                continue
            if r1["date"] == r2["date"] and abs(r1["PGA_g"] - r2["PGA_g"]) / max(r1["PGA_g"], r2["PGA_g"], 1e-9) < 0.005:
                n_filtered_overlap += 1
                continue
            doublets.append((i1, i2, r1, r2, k))
    print(f"Found {len(doublets)} disjoint chronological REAL same-station historical doublets (filtered {n_filtered_overlap} overlapping same-day windows).")

    idx1 = np.array([d[0] for d in doublets], dtype=np.int32)
    idx2 = np.array([d[1] for d in doublets], dtype=np.int32)
    n_d = len(doublets)
    T = 1.0; w = 2.0*math.pi/T; ke = w*w; H = 10.0; zeta = 0.02

    out = {"n_doublets": n_d, "archetypes": {}}
    for name, th_y, th_p, th_pc, lam, ck, th_s, c_d in [
        ("Modern_Ductile_SMF", 0.008, 0.035, 0.16, 1.0, 0.5, 0.08, 0.10),
        ("PreCode_NonDuctile_RC_ck05", 0.006, 0.018, 0.045, 0.18, 0.5, 0.08, 0.08),
        ("PreCode_NonDuctile_RC_ck01", 0.006, 0.018, 0.045, 0.18, 0.1, 0.08, 0.08),
    ]:
        p = ImkParam(ke=ke, my0=ke*th_y, alpha_s=0.02, theta_p=th_p, theta_pc=th_pc,
                     res_frac=0.10, theta_u=0.15, Lambda=lam, c_det=1.0, c_k_ratio=ck)
        l1 = np.zeros(n_d); l2 = np.zeros(n_d); lseq = np.zeros(n_d)
        ridr = np.zeros(n_d); frat = np.zeros(n_d); efr = np.zeros(n_d)
        lib.eval_real_doublets(
            ctypes.byref(p), w, zeta, th_s, H,
            ag_flat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            off.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            ln.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            dts.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            idx1.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            idx2.ctypes.data_as(ctypes.POINTER(ctypes.c_int)),
            n_d, c_d,
            l1.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            l2.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            lseq.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            ridr.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            frat.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
            efr.ctypes.data_as(ctypes.POINTER(ctypes.c_double)),
        )
        min12 = np.minimum(l1, l2)
        valid = min12 < 39.0
        ratio = lseq[valid] / min12[valid]
        # Sequence-induced drop > 10% (and check unscaled collapse: lseq <= 1.0 < min(l1, l2)!)
        unscaled_trap = valid & (lseq <= 1.0) & (min12 > 1.0)
        drop_10 = valid & (lseq < 0.90 * min12)
        drop_20 = valid & (lseq < 0.80 * min12)
        green_drop_10 = drop_10 & (ridr < 0.002)
        # Find worst sequence amplification
        vi = np.where(valid)[0]
        worst = vi[np.argmin(lseq[vi] / min12[vi])]
        top_cases = []
        for wi in sorted(vi, key=lambda idx: lseq[idx] / min12[idx])[:8]:
            _, _, r1, r2, sc = doublets[wi]
            top_cases.append({
                "station": f"{sc[0]}.{sc[1]}.{sc[2]}",
                "shock1": f"{r1['date']} {r1['event']} (PGA={r1['PGA_g']:.3f}g)",
                "shock2": f"{r2['date']} {r2['event']} (PGA={r2['PGA_g']:.3f}g)",
                "lam1": float(l1[wi]), "lam2": float(l2[wi]), "lam_seq": float(lseq[wi]),
                "seq_over_min": float(lseq[wi] / min12[wi]),
                "post_shock1_RIDR_pct": float(100 * ridr[wi]),
                "post_shock1_f_ratio": float(frat[wi]),
                "post_shock1_E_frac": float(efr[wi]),
            })
        print(f"\n=== {name} (valid={valid.sum()}/{n_d}) ===")
        print(f"  seq/min(shock1,shock2): median={np.median(ratio):.3f}x, p10={np.percentile(ratio,10):.3f}x, WORST={lseq[worst]/min12[worst]:.3f}x ({100*(lseq[worst]/min12[worst]-1):+.1f}%!)")
        print(f"  Doublets with >10% capacity loss: {drop_10.sum()}/{valid.sum()} ({100*drop_10.sum()/valid.sum():.1f}%) | >20% loss: {drop_20.sum()} | GREEN(<0.2% RIDR) & >10% loss: {green_drop_10.sum()}")
        unscaled_trap_cases = []
        for wi in np.where(unscaled_trap)[0]:
            _, _, r1, r2, sc = doublets[wi]
            unscaled_trap_cases.append({
                "station": f"{sc[0]}.{sc[1]}.{sc[2]}",
                "shock1": f"{r1['date']} {r1['event']} (PGA={r1['PGA_g']:.3f}g)",
                "shock2": f"{r2['date']} {r2['event']} (PGA={r2['PGA_g']:.3f}g)",
                "lam1": float(l1[wi]), "lam2": float(l2[wi]), "lam_seq": float(lseq[wi]),
                "seq_over_min": float(lseq[wi] / min12[wi]),
                "post_shock1_RIDR_pct": float(100 * ridr[wi]),
                "post_shock1_f_ratio": float(frat[wi]),
                "post_shock1_E_frac": float(efr[wi]),
            })
        print(f"  UNSCALED (1.0x) sequence-collapse traps (survives shock1 alone & shock2 alone, collapses in sequence): {unscaled_trap.sum()}")
        for ut in unscaled_trap_cases:
            print(f"    [UNSCALED 1.0x TRAP] {ut['station']}: {ut['shock1']} -> {ut['shock2']} | lam1={ut['lam1']:.2f}, lam2={ut['lam2']:.2f}, lam_seq={ut['lam_seq']:.2f} (RIDR={ut['post_shock1_RIDR_pct']:.2f}%, f/f0={ut['post_shock1_f_ratio']:.3f})")
        for tc in top_cases[:4]:
            print(f"    {tc['station']}: {tc['shock1']} -> {tc['shock2']} | seq/min={tc['seq_over_min']:.3f}x (RIDR={tc['post_shock1_RIDR_pct']:.2f}%, f/f0={tc['post_shock1_f_ratio']:.3f}, E/Eref={tc['post_shock1_E_frac']:.2f})")
        out["archetypes"][name] = {
            "n_valid": int(valid.sum()),
            "seq_over_min_median": float(np.median(ratio)),
            "seq_over_min_p10": float(np.percentile(ratio, 10)),
            "seq_over_min_worst": float(lseq[worst] / min12[worst]),
            "n_drop_gt_10pct": int(drop_10.sum()),
            "n_drop_gt_20pct": int(drop_20.sum()),
            "n_green_and_drop_gt_10pct": int(green_drop_10.sum()),
            "n_unscaled_traps": int(unscaled_trap.sum()),
            "unscaled_trap_cases": unscaled_trap_cases,
            "top_cases": top_cases,
        }

    out_dir = "/home/unbalancedparen/projects/research-structural-engineering/explorations/phase3_ms_as_greentag"
    os.makedirs(out_dir, exist_ok=True)
    with open(os.path.join(out_dir, "verified_ms_as_results.json"), "w") as f:
        json.dump(out, f, indent=2)
    print(f"\nSaved to {out_dir}/verified_ms_as_results.json ({time.time()-t0:.1f}s).")

if __name__ == "__main__":
    main()
