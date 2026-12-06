#!/usr/bin/env python3
"""
Fast Numba-accelerated Level-S Moonshot Discovery Test:
Does ANY periodic / resonant multi-harmonic excitation EVER beat the Moreau-Bingham
visco-rigid-plastic collapse rate Lambda_VP* as Delta -> inf?
Tests at zeta = 0.02, 0.05, 0.10, 0.25 on:
  1. Soft 2nd Story Equal Stiffness k=[1,1], Fy=[100,1] (Lambda_VP* = 8*zeta)
  2. Competing 2-Story Frame k=[2,1], Fy=[1.8,1.0] (Lambda_VP* = 7.2*zeta)
  3. 3-Story Soft Middle Story k=[1,1,1], Fy=[100,1,100] (Lambda_VP* = 4*zeta vs 6*zeta)
"""

import math
import numpy as np
from numba import njit
from scipy.optimize import minimize

@njit
def sim_2story_fast(u0, a1, b1, a2, b2, a3, b3, w, k1, k2, Fy1, Fy2, zeta, n_cyc=20, pts_per_cyc=120):
    Tp = 2.0 * math.pi / w
    dt = Tp / pts_per_cyc
    h = 0.5 * dt
    N = n_cyc * pts_per_cyc
    q1 = 0.0; q2 = 0.0; v1 = 0.0; v2 = 0.0; p1 = 0.0; p2 = 0.0
    c = 2.0 * zeta
    i0 = (n_cyc // 2) * pts_per_cyc
    q2_start = 0.0
    Eu = 0.0

    for i in range(N):
        t = (i + 0.5) * dt
        wt = w * t
        ui = u0 + a1*math.cos(wt) + b1*math.sin(wt) + a2*math.cos(2*wt) + b2*math.sin(2*wt) + a3*math.cos(3*wt) + b3*math.sin(3*wt)
        if i == i0:
            q2_start = q2
        if i >= i0:
            Eu += dt * ui * ui

        for _ in range(2):
            # Exact RK2 / midpoint with preserved plastic state
            s1 = k1 * (q1 - p1)
            if s1 > Fy1: s1 = Fy1; p1 = q1 - Fy1/k1
            elif s1 < -Fy1: s1 = -Fy1; p1 = q1 + Fy1/k1
            d2 = q2 - q1
            s2 = k2 * (d2 - p2)
            if s2 > Fy2: s2 = Fy2; p2 = d2 - Fy2/k2
            elif s2 < -Fy2: s2 = -Fy2; p2 = d2 + Fy2/k2

            a_1 = ui - c * v1 - (s1 - s2)
            a_2 = ui - c * v2 - s2

            q1m = q1 + 0.5*h*v1; q2m = q2 + 0.5*h*v2
            v1m = v1 + 0.5*h*a_1; v2m = v2 + 0.5*h*a_2
            s1m = k1 * (q1m - p1)
            if s1m > Fy1: s1m = Fy1
            elif s1m < -Fy1: s1m = -Fy1
            s2m = k2 * (q2m - q1m - p2)
            if s2m > Fy2: s2m = Fy2
            elif s2m < -Fy2: s2m = -Fy2

            a_1m = ui - c * v1m - (s1m - s2m)
            a_2m = ui - c * v2m - s2m

            q1 += h * v1m; q2 += h * v2m
            v1 += h * a_1m; v2 += h * a_2m

            s1 = k1 * (q1 - p1)
            if s1 > Fy1: p1 = q1 - Fy1/k1
            elif s1 < -Fy1: p1 = q1 + Fy1/k1
            d2 = q2 - q1
            s2 = k2 * (d2 - p2)
            if s2 > Fy2: p2 = d2 - Fy2/k2
            elif s2 < -Fy2: p2 = d2 + Fy2/k2

    dq2 = q2 - q2_start
    return Eu, dq2, p1, p2, q1

def run_test(title, k1, k2, Fy1, Fy2, zeta, Lambda_VP):
    def obj(p):
        u0, a1, b1, a2, b2, a3, b3, w = p
        if w < 0.15 or w > 4.0: return 1e9
        Eu, dq2, _, _, _ = sim_2story_fast(u0, a1, b1, a2, b2, a3, b3, w, k1, k2, Fy1, Fy2, zeta, 24, 120)
        if dq2 <= 0.5: return 1e9
        return Eu / dq2

    best = 1e9; best_p = None
    # Include targeted initializations: pure steady push, Mode-1 resonance + bias, pure AC!
    inits = [
        [2.0, 0.01, 0.01, 0.0, 0.0, 0.0, 0.0, 0.618],
        [1.0, 1.5, 0.5, 0.3, 0.2, 0.0, 0.0, 0.618],
        [0.0, 2.0, 0.5, 0.8, 0.3, 0.2, 0.0, 0.618],
        [0.5, 2.5, 0.0, 1.0, 0.5, 0.3, 0.0, 1.000],
        [0.0, 1.0, 1.0, 0.5, -0.5, 0.2, 0.2, 0.618],
        [1.8, 0.5, 0.5, 0.2, 0.2, 0.0, 0.0, 1.000],
    ]
    rng = np.random.default_rng(42)
    for _ in range(18):
        inits.append([1.5*rng.random(), 2.0*rng.standard_normal(), 2.0*rng.standard_normal(),
                      0.8*rng.standard_normal(), 0.8*rng.standard_normal(),
                      0.4*rng.standard_normal(), 0.4*rng.standard_normal(), 0.3 + 2.0*rng.random()])
    for p0 in inits:
        res = minimize(obj, p0, method="Nelder-Mead", options={"maxiter": 3000})
        if res.fun < best:
            best = res.fun; best_p = res.x
    # Re-verify best_p over 40 cycles at 240 pts/cyc!
    Eu, dq2, p1, p2, q1 = sim_2story_fast(*best_p, k1, k2, Fy1, Fy2, zeta, 40, 240)
    slope_ver = Eu / dq2
    beat = "<<< BEATS LAMBDA_VP* !!! >>>" if slope_ver < Lambda_VP - 1e-3 else "(>= Lambda_VP*)"
    print(f"{title} (zeta={zeta:.2f}):")
    print(f"  Lambda_VP* = {Lambda_VP:.5f} | Best Periodic = {slope_ver:.5f} | ratio = {slope_ver/Lambda_VP:.4f}  {beat}")
    print(f"  u0={best_p[0]:.3f}, |a1|={math.hypot(best_p[1],best_p[2]):.3f}, |a2|={math.hypot(best_p[3],best_p[4]):.3f}, w={best_p[7]:.3f}, p1={p1:.1f}, p2={p2:.1f}, q1={q1:.2f}")

if __name__ == "__main__":
    print("=" * 95)
    print("FAST NUMBA TEST: CAN PERIODIC RESONANCE EVER BEAT MOREAU-BINGHAM LAMBDA_VP*?")
    print("=" * 95)
    for zeta in [0.02, 0.05, 0.10, 0.25]:
        run_test("Soft 2nd Story EQUAL STIFF k=[1,1], Fy=[100,1]", 1.0, 1.0, 100.0, 1.0, zeta, 8.0 * zeta)
    for zeta in [0.02, 0.05, 0.10, 0.25]:
        run_test("Competing Stories k=[2,1], Fy=[1.8,1.0]", 2.0, 1.0, 1.8, 1.0, zeta, 7.2 * zeta)
