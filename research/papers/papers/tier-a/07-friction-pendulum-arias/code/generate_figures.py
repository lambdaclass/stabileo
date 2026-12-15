#!/usr/bin/env python3
"""
Generate crisp publication-grade SVG vector figures for Paper 3:
  Exact Minimum Arias Intensity for a Coulomb Friction-Pendulum Base Isolator.

Outputs (all vector SVG, Computer Modern math rendered to exact paths):
  ../figures/fig1_fps_system_and_phases.svg
  ../figures/fig2_phase_cascade_and_den_hartog.svg
  ../figures/fig3_optimal_waveforms.svg
  ../figures/fig4_epp_ratcheting.svg
"""

import json
import math
from pathlib import Path
import numpy as np
import matplotlib as mpl
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, Polygon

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
    "axes.titlesize": 8.6,
    "legend.fontsize": 6.9,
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

ROOT = Path(__file__).resolve().parent.parent
DATA_PATH = Path(__file__).resolve().parent / "verified_results.json"
COEX_PATH = Path(__file__).resolve().parent / "certified_coexistence.json"
FIG_DIR = ROOT / "figures"
FIG_DIR.mkdir(parents=True, exist_ok=True)


def bisect(f, a, b, tol=1e-14, max_iter=200):
    fa, fb = f(a), f(b)
    if abs(fa) <= tol:
        return a
    if abs(fb) <= tol:
        return b
    for _ in range(max_iter):
        m = 0.5 * (a + b)
        if b - a <= tol:
            return m
        fm = f(m)
        if abs(fm) <= tol:
            return m
        if fa * fm <= 0:
            b, fb = m, fm
        else:
            a, fa = m, fm
    return 0.5 * (a + b)


def sinc_inv(r):
    if r <= 0.0:
        return math.pi
    if r >= 1.0:
        return 0.0
    return bisect(lambda T: math.sin(T) / T - r, 1e-13, math.pi)


T_STICK = sinc_inv(0.5)
C2_CONST = (32.0 / (math.pi ** 2)) * (
    math.acos(math.pi / 4.0) - (math.pi / 4.0) * math.sqrt(1.0 - (math.pi / 4.0) ** 2)
)


def Phi_K(T, K):
    return (math.pi * K + T) / math.sin(T) - (2 * K + 1)


def Psi_K(T, K):
    s = math.sin(T)
    return 2.0 * (math.pi * K + T - s * math.cos(T)) / (s * s)


def E0_exact(mu):
    if mu <= 0.0:
        return 2.0 / math.pi
    T0 = sinc_inv(mu / (1.0 + mu))
    return 2.0 * (1.0 + mu) * (1.0 + mu - mu * math.cos(T0)) / T0


def EK_exact(mu, K):
    if K == 0:
        return E0_exact(mu), 1.0, sinc_inv(mu / (1.0 + mu))
    target = 1.0 / mu
    phi_stick = Phi_K(T_STICK, K)
    if target >= phi_stick:
        lo, hi = T_STICK, math.pi - 1e-13
        while Phi_K(hi, K) < target:
            hi = 0.5 * (hi + math.pi)
        T1 = bisect(lambda T: Phi_K(T, K) - target, lo, hi)
        a1 = mu * Phi_K(T1, 0)
        return mu * mu * Psi_K(T1, K), a1, T1
    V0_mu = mu * mu * Psi_K(T_STICK, 0)
    E_bound = V0_mu + (2.0 / (math.pi * K)) * ((1.0 + (2 * K - 1) * mu) ** 2)
    return E_bound, mu, T_STICK


def E_star_of_mu(mu):
    K_max = min(max(int(1.2 / max(mu, 1e-3)) + 5, 12), 160)
    best_E, best_K, best_a1, best_T1 = E0_exact(mu), 0, 0.0, sinc_inv(mu / (1.0 + mu))
    for K in range(1, K_max + 1):
        E, a1, T1 = EK_exact(mu, K)
        if E < best_E:
            best_E, best_K, best_a1, best_T1 = E, K, a1, T1
    return best_E, best_K, best_a1, best_T1


def rk4_fps_chain(mu, n_per_seg=800):
    E_opt, K, a1, T1 = E_star_of_mu(mu)
    if K == 0:
        ts = np.linspace(0.0, T1, n_per_seg + 1)
        xs = np.zeros_like(ts)
        vs = np.zeros_like(ts)
        us = np.zeros_like(ts)
        x, v = 0.0, 0.0
        dt = T1 / n_per_seg
        def u_fn(t):
            return 2.0 * (1.0 + mu) / T1 * math.sin(T1 - t)
        for i in range(n_per_seg):
            t = ts[i]
            us[i] = u_fn(t)
            k1x, k1v = v, u_fn(t) - x - mu
            k2x, k2v = v + 0.5*dt*k1v, u_fn(t + 0.5*dt) - (x + 0.5*dt*k1x) - mu
            k3x, k3v = v + 0.5*dt*k2v, u_fn(t + 0.5*dt) - (x + 0.5*dt*k2x) - mu
            k4x, k4v = v + dt*k3v, u_fn(t + dt) - (x + dt*k3x) - mu
            x += (dt / 6.0) * (k1x + 2*k2x + 2*k3x + k4x)
            v += (dt / 6.0) * (k1v + 2*k2v + 2*k3v + k4v)
            xs[i + 1], vs[i + 1] = x, v
        us[-1] = u_fn(T1)
        return ts, xs, vs, us, [(0.0, 0.0), (T1, xs[-1])], K, E_opt, a1

    s0 = -1.0 if (K % 2 == 1) else +1.0
    da = (1.0 - a1) / K
    t_all, x_all, v_all, u_all = [], [], [], []
    reversals = [(0.0, 0.0)]
    t_offset = 0.0

    dt = T1 / n_per_seg
    x, v = 0.0, 0.0
    sgn = s0
    for i in range(n_per_seg):
        t = i * dt
        def u0(tt):
            return sgn * 2.0 * (a1 + mu) / T1 * math.sin(T1 - tt)
        t_all.append(t_offset + t)
        x_all.append(x)
        v_all.append(v)
        u_all.append(u0(t))
        k1x, k1v = v, u0(t) - x - sgn * mu
        k2x, k2v = v + 0.5*dt*k1v, u0(t + 0.5*dt) - (x + 0.5*dt*k1x) - sgn * mu
        k3x, k3v = v + 0.5*dt*k2v, u0(t + 0.5*dt) - (x + 0.5*dt*k2x) - sgn * mu
        k4x, k4v = v + dt*k3v, u0(t + dt) - (x + dt*k3x) - sgn * mu
        x += (dt / 6.0) * (k1x + 2*k2x + 2*k3x + k4x)
        v += (dt / 6.0) * (k1v + 2*k2v + 2*k3v + k4v)
    t_offset += T1
    reversals.append((t_offset, x))

    for _ in range(1, K + 1):
        sgn = -sgn
        S_j = da + 2.0 * mu
        dt = math.pi / n_per_seg
        v = 0.0
        def uj(tt, s_val=sgn, S_val=S_j):
            return s_val * (2.0 * S_val / math.pi) * math.sin(tt)
        for i in range(n_per_seg):
            t = i * dt
            t_all.append(t_offset + t)
            x_all.append(x)
            v_all.append(v)
            u_all.append(uj(t))
            k1x, k1v = v, uj(t) - x - sgn * mu
            k2x, k2v = v + 0.5*dt*k1v, uj(t + 0.5*dt) - (x + 0.5*dt*k1x) - sgn * mu
            k3x, k3v = v + 0.5*dt*k2v, uj(t + 0.5*dt) - (x + 0.5*dt*k2x) - sgn * mu
            k4x, k4v = v + dt*k3v, uj(t + dt) - (x + dt*k3x) - sgn * mu
            x += (dt / 6.0) * (k1x + 2*k2x + 2*k3x + k4x)
            v += (dt / 6.0) * (k1v + 2*k2v + 2*k3v + k4v)
        t_offset += math.pi
        reversals.append((t_offset, x))

    t_all.append(t_offset)
    x_all.append(x)
    v_all.append(v)
    u_all.append(0.0)
    return np.array(t_all), np.array(x_all), np.array(v_all), np.array(u_all), reversals, K, E_opt, a1


def rk4_epp_ratchet(Delta=3.0, M=25, a=0.08):
    t_all, x_all, xp_all, u_all = [0.0], [0.0], [0.0], [0.0]
    t_now, x, v, xp = 0.0, 0.0, 0.0, 0.0

    def step_elastic(dt, u_fn, n_steps):
        nonlocal t_now, x, v
        for i in range(n_steps):
            t = i * dt
            u0 = u_fn(t)
            u_mid = u_fn(t + 0.5 * dt)
            u1 = u_fn(t + dt)
            k1x, k1v = v, u0 - (x - xp)
            k2x, k2v = v + 0.5*dt*k1v, u_mid - (x + 0.5*dt*k1x - xp)
            k3x, k3v = v + 0.5*dt*k2v, u_mid - (x + 0.5*dt*k2x - xp)
            k4x, k4v = v + dt*k3v, u1 - (x + dt*k3x - xp)
            x += (dt / 6.0) * (k1x + 2*k2x + 2*k3x + k4x)
            v += (dt / 6.0) * (k1v + 2*k2v + 2*k3v + k4v)
            t_now += dt
            t_all.append(t_now)
            x_all.append(x)
            xp_all.append(xp)
            u_all.append(u1)

    u_amp = 2.0 / (M * math.pi)
    for k in range(M):
        sgn = 1.0 if (k % 2 == 0) else -1.0
        step_elastic(math.pi / 40, lambda tt, s=sgn: s * u_amp * math.sin(tt), 40)

    step_elastic(math.pi / 40, lambda tt: 0.0, 40)

    while x < Delta:
        t_hit = bisect(
            lambda tt: -math.cos(tt) + 0.5 * a * (math.sin(tt) - tt * math.cos(tt)) - 1.0,
            0.01,
            math.pi,
        )
        step_elastic(t_hit / 60, lambda tt: a * math.sin(tt), 60)
        dt = v / 30
        for _ in range(30):
            x += v * dt - 0.5 * dt * dt
            v -= dt
            xp = x - 1.0
            t_now += dt
            t_all.append(t_now)
            x_all.append(x)
            xp_all.append(xp)
            u_all.append(0.0)
        if x >= Delta:
            break
        step_elastic(math.pi / 40, lambda tt: 0.0, 40)

    return np.array(t_all), np.array(x_all), np.array(xp_all), np.array(u_all)


# ---------------------------------------------------------------------------
# FIGURE 1: FPS Schematic (a) + Global Minimum Energy & Benchmarks (b)
# ---------------------------------------------------------------------------
def make_fig1(data):
    fig, (ax0, ax1) = plt.subplots(
        1, 2, figsize=(7.0, 2.85), gridspec_kw={"width_ratios": [0.95, 1.25], "wspace": 0.34}
    )

    # --- Panel (a): Clean Engineering Vector Schematic of Spherical FPS ---
    ax0.set_xlim(-1.42, 1.48)
    ax0.set_ylim(-0.68, 1.52)
    ax0.set_aspect("equal")
    ax0.axis("off")
    ax0.set_title("(a) Spherical FPS isolator", pad=6, fontweight="bold", color=NAVY)

    R = 2.10
    yc = 2.02
    th_dish = np.linspace(-0.54, 0.54, 200)
    xd = R * np.sin(th_dish)
    yd = yc - R * np.cos(th_dish)
    dish_poly = np.vstack([
        np.column_stack([xd, yd]),
        [[xd[-1], -0.28], [xd[0], -0.28]],
    ])
    ax0.add_patch(Polygon(dish_poly, closed=True, facecolor="#EBF0F5", edgecolor=NAVY, lw=1.1, zorder=2))
    ax0.plot([-1.25, 1.25], [-0.28, -0.28], color="#2c3e50", lw=1.2, zorder=3)
    for hx in np.linspace(-1.18, 1.16, 17):
        ax0.plot([hx, hx - 0.10], [-0.28, -0.40], color="#7f8c8d", lw=0.6, zorder=2)

    ax0.plot([0, 0], [-0.22, 1.38], color=SLATE, ls=":", lw=0.8, zorder=1)
    th_D = 0.44
    xD = R * np.sin(th_D)
    yD = yc - R * np.cos(th_D)
    ax0.plot([xD, xD], [yD - 0.03, 1.22], color=CRIMSON, ls="--", lw=0.95, zorder=3)
    ax0.text(xD + 0.04, 1.18, r"Rim $D$", color=CRIMSON, fontsize=7.5, fontweight="bold", va="top")

    th_s = 0.25
    xs = R * np.sin(th_s)
    ys = yc - R * np.cos(th_s)
    ax0.plot([xs, 0.0], [ys, yc], color=SLATE, ls="--", lw=0.75, zorder=1)
    ax0.text(0.08, 1.28, r"$R$", color=SLATE, fontsize=8.0)
    ax0.text(0.05, 0.85, r"$\theta$", color=SLATE, fontsize=7.8)

    tx, ty = math.cos(th_s), math.sin(th_s)
    nx, ny = -math.sin(th_s), math.cos(th_s)
    w_s, h_s = 0.21, 0.10
    puck = np.array([
        [xs - w_s*tx, ys - w_s*ty],
        [xs + w_s*tx, ys + w_s*ty],
        [xs + w_s*tx + h_s*nx, ys + w_s*ty + h_s*ny],
        [xs - w_s*tx + h_s*nx, ys - w_s*ty + h_s*ny],
    ])
    ax0.add_patch(Polygon(puck, closed=True, facecolor=AMBER, edgecolor="#7E5109", lw=0.9, zorder=5))

    cx_m, cy_m = xs + 0.10 * nx, ys + 0.10 * ny + 0.25
    mass_box = FancyBboxPatch(
        (cx_m - 0.35, cy_m - 0.21), 0.70, 0.42,
        boxstyle="round,pad=0.02,rounding_size=0.04",
        facecolor=NAVY, edgecolor="#0E2238", lw=1.0, alpha=0.92, zorder=6,
    )
    ax0.add_patch(mass_box)
    ax0.text(cx_m, cy_m, r"$m$", color="white", fontsize=9.6, ha="center", va="center", fontweight="bold", zorder=7)

    # Clean displacement arrow x_phys well above mass box
    ax0.annotate(
        "", xy=(xs, 1.03), xytext=(0.0, 1.03),
        arrowprops=dict(arrowstyle="<->", color=NAVY, lw=0.95, shrinkA=0, shrinkB=0),
        zorder=7,
    )
    ax0.text(0.5 * xs + 0.04, 1.08, r"$x_{\mathrm{phys}}$", color=NAVY, fontsize=7.6, ha="center", va="bottom")

    # Tangential restoring + Coulomb friction arrow & label CLEARLY ABOVE dish on left
    ax0.annotate(
        "", xy=(xs - 0.56*tx, ys - 0.56*ty + 0.02), xytext=(xs - 0.18*tx, ys - 0.18*ty + 0.02),
        arrowprops=dict(arrowstyle="->", color=TEAL, lw=1.3),
        zorder=7,
    )
    ax0.text(
        -0.78, 0.44,
        r"$\frac{mg}{R}x + \mu_f mg\,\mathrm{Sgn}(\dot{x})$",
        color=TEAL, fontsize=6.7, ha="center", va="bottom",
        bbox=dict(boxstyle="round,pad=0.18", facecolor="white", edgecolor="#A3E4D7", lw=0.55, alpha=0.95),
        zorder=8,
    )

    ax0.annotate(
        "", xy=(0.55, -0.50), xytext=(-0.55, -0.50),
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=1.35),
        zorder=7,
    )
    ax0.text(0.0, -0.58, r"Ground acceleration $a_g(t)$", color=CRIMSON, fontsize=7.4, ha="center", va="top")

    ax0.text(
        -1.38, 1.46,
        r"$\ddot{x} + x + \mu\,\mathrm{Sgn}(\dot{x}) \ni u$" + "\n" + r"$\mu = \mu_f R / D$",
        fontsize=7.0, va="top", ha="left", color="#1a252f",
        bbox=dict(boxstyle="round,pad=0.28", facecolor="#F8FAFC", edgecolor="#B0BEC5", lw=0.65),
    )

    # --- Panel (b): Exact Global Minimum Energy vs. mu ---
    mu_c1 = data["phase_transition_cascade"][0]["mu_c"]
    mu_c2 = data["phase_transition_cascade"][1]["mu_c"]
    mu_c3 = data["phase_transition_cascade"][2]["mu_c"]

    mus = np.concatenate([np.linspace(0.008, 0.06, 80), np.linspace(0.06, 0.72, 260)])
    E_star = np.array([E_star_of_mu(m)[0] for m in mus])
    E_zero = np.array([E0_exact(m) for m in mus])
    E_dh = (8.0 / math.pi) * mus
    E_polar = 4.0 * mus

    ax1.axvspan(0.0, mu_c1, color=TEAL, alpha=0.065, zorder=0)
    ax1.axvspan(mu_c1, 0.72, color=NAVY, alpha=0.045, zorder=0)
    ax1.axvline(mu_c1, color=AMBER, ls="--", lw=1.0, zorder=2)

    ax1.plot(mus, E_zero, color=SLATE, ls="--", lw=1.25, label=r"0-reversal $E_0(\mu)$", zorder=3)
    ax1.plot(mus, E_star, color=NAVY, lw=1.9, label=r"Exact global $\mathcal{E}^*(\mu)$", zorder=5)
    ax1.plot(mus, E_polar, color=AMBER, ls=":", lw=1.15, label=r"Polar bound $4\mu$", zorder=3)
    ax1.plot(mus, E_dh, color=CRIMSON, ls="-.", lw=1.35, label=r"Den Hartog $\frac{8}{\pi}\mu$", zorder=4)

    for mc in [mu_c1, mu_c2, mu_c3]:
        ax1.scatter([mc], [E_star_of_mu(mc)[0]], s=18, color=AMBER, edgecolor="#7E5109", zorder=6)

    # Non-overlapping callouts for real FPS benchmarks straddling mu_c
    fps_labels = {
        0.18: ("LNG", (-22, 16)),
        0.26666666666666666: ("Tall bldg", (-44, 10)),
        0.37714285714285717: ("Hospital", (8, -14)),
        0.48: ("Stiff bridge", (8, -15)),
    }
    for bench in data["fps_engineering_benchmarks"]:
        m_val = bench["mu_dimless"]
        if m_val in fps_labels:
            e_val = E_star_of_mu(m_val)[0]
            lbl, offset = fps_labels[m_val]
            ax1.scatter([m_val], [e_val], marker="D", s=22, color=TEAL, edgecolor="white", lw=0.6, zorder=7)
            ax1.annotate(
                lbl, xy=(m_val, e_val), xytext=offset, textcoords="offset points",
                fontsize=6.6, color=TEAL, fontweight="bold",
                arrowprops=dict(arrowstyle="-", color=TEAL, lw=0.6, alpha=0.85),
            )

    ax1.text(0.185, 3.38, r"Resonant ($K^*\!\geq\!1$)", fontsize=7.0, color=TEAL, ha="center", fontweight="bold")
    ax1.text(0.555, 3.38, r"Monotonic ($K^*\!=\!0$)", fontsize=7.0, color=NAVY, ha="center", fontweight="bold")
    ax1.text(mu_c1 + 0.012, 0.25, r"$\mu_c = 0.3732$", fontsize=7.0, color="#9A6008", rotation=90, va="bottom")

    ax1.set_xlim(0.0, 0.72)
    ax1.set_ylim(0.0, 3.65)
    ax1.set_xlabel(r"Dimensionless friction parameter $\mu = \mu_f R / D$")
    ax1.set_ylabel(r"Dimensionless Arias energy $\mathcal{E}$")
    ax1.set_title(r"(b) Global minimum $\mathcal{E}^*(\mu)$ & FPS designs", pad=6, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="upper left", bbox_to_anchor=(0.01, 0.90), frameon=True, framealpha=0.93,
               edgecolor="#d5dbdb", fontsize=6.5, borderpad=0.28, handlelength=1.6)

    fig.savefig(FIG_DIR / "fig1_fps_system_and_phases.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 2: Den Hartog 2x Breakdown (a) + First-Order Order-Parameter Jump (b)
# ---------------------------------------------------------------------------
def make_fig2(data, coex):
    fig, (ax0, ax1) = plt.subplots(1, 2, figsize=(7.0, 2.85), gridspec_kw={"wspace": 0.33})

    mus = np.concatenate([np.linspace(0.004, 0.05, 100), np.linspace(0.05, 0.50, 360)])
    E_star_arr = np.array([E_star_of_mu(m)[0] for m in mus])
    E0_arr = np.array([E0_exact(m) for m in mus])

    # --- Panel (a): E*(mu)/mu & Exact Factor-of-Two Breakdown ---
    c1 = 16.0 / math.pi
    c_dh = 8.0 / math.pi

    ax0.plot(mus, E_star_arr / mus, color=NAVY, lw=1.85, label=r"Exact $\mathcal{E}^*(\mu)/\mu$", zorder=5)
    ax0.plot(mus, E0_arr / mus, color=SLATE, ls="--", lw=1.15, label=r"0-reversal $E_0(\mu)/\mu$", zorder=3)

    mu_sw = np.linspace(0.002, 0.125, 80)
    lo_sw = c1 - C2_CONST * mu_sw
    hi_sw = c1 - C2_CONST * mu_sw + (64.0 / math.pi) * (mu_sw ** 2)
    ax0.fill_between(mu_sw, lo_sw, hi_sw, color=TEAL, alpha=0.24, label=r"Thm. 6 sandwich ($\mu < \frac{1}{8}$)", zorder=4)
    ax0.plot(mu_sw, lo_sw, color=TEAL, lw=0.85, zorder=4)

    ax0.axhline(c1, color=NAVY, ls=":", lw=0.85, alpha=0.75)
    ax0.axhline(4.0, color=AMBER, ls=":", lw=1.05, label=r"Polar bound $4$")
    ax0.axhline(c_dh, color=CRIMSON, ls="-.", lw=1.5, label=r"Den Hartog $8/\pi \approx 2.55$", zorder=4)

    # Factor-of-2 double arrow cleanly positioned to the left of legend!
    ax0.annotate(
        "", xy=(0.045, c1 - 0.03), xytext=(0.045, c_dh + 0.03),
        arrowprops=dict(arrowstyle="<->", color=CRIMSON, lw=1.35),
        zorder=6,
    )
    ax0.text(
        0.058, 4.38,
        "Exact 2× gap\n" + r"($16/\pi$ vs. $8/\pi$)",
        color=CRIMSON, fontsize=6.9, fontweight="bold", va="center",
        bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="#E6B0AA", lw=0.55, alpha=0.95),
        zorder=7,
    )
    ax0.text(0.495, c1 + 0.15, r"$16/\pi = 5.093$", fontsize=6.9, color=NAVY, ha="right")

    coex_rows = coex["coexistence_table"]
    for entry in coex_rows[:5]:
        m_k = float(entry["mu_K_lo"])
        e_over_m = float(entry["E_over_mu_6d"])
        ax0.scatter([m_k], [e_over_m], s=14, color=AMBER, edgecolor="#7E5109", zorder=6)

    ax0.set_xlim(0.0, 0.50)
    ax0.set_ylim(2.05, 6.25)
    ax0.set_xlabel(r"Dimensionless friction $\mu$")
    ax0.set_ylabel(r"Normalized Arias ratio $\mathcal{E} / \mu$")
    ax0.set_title("(a) Weak-friction sandwich & 2× gap", pad=6, fontweight="bold", color=NAVY)
    ax0.grid(True)
    ax0.spines["top"].set_visible(False)
    ax0.spines["right"].set_visible(False)
    ax0.legend(loc="lower right", frameon=True, framealpha=0.94, edgecolor="#d5dbdb", fontsize=6.4, borderpad=0.25)

    # --- Panel (b): First-Order Order Parameter a1*(mu) & Two-Branch Coexistence ---
    ax1.fill_between(mus, 0.0, mus, color="#D5D8DC", alpha=0.45, zorder=1)
    ax1.plot(mus, mus, color=SLATE, ls=":", lw=0.9, zorder=2)

    mu_c1 = float(coex_rows[0]["mu_K_lo"])
    ax1.plot([mu_c1, 0.50], [0.0, 0.0], color=NAVY, lw=1.95, zorder=5)

    bounds = [float(r["mu_K_lo"]) for r in coex_rows[:10]]
    colors_k = [TEAL, NAVY, TEAL, NAVY, TEAL, NAVY, TEAL, NAVY, TEAL]
    for idx in range(len(bounds) - 1):
        K_val = idx + 1
        m_hi, m_lo = bounds[idx], bounds[idx + 1]
        ms = np.linspace(m_lo + 1e-6, m_hi - 1e-6, 80)
        a1s = [EK_exact(m, K_val)[1] for m in ms]
        ax1.plot(ms, a1s, color=colors_k[idx], lw=1.75, zorder=5)

    # Mark BOTH coexisting minimizing amplitudes (a1^{*,-}, a1^{*,+}) at each transition mu_K
    for idx, entry in enumerate(coex_rows[:7]):
        K_val = entry["K"]
        m_k = float(entry["mu_K_lo"])
        a1_m = float(entry["a1_minus_lo"])
        a1_p = float(entry["a1_plus_lo"])
        if K_val == 1:
            ax1.plot([m_k, m_k], [a1_p, a1_m], color=CRIMSON, ls="--", lw=1.15, zorder=4)
        else:
            ax1.plot([m_k, m_k], [a1_m, a1_p], color=AMBER, ls=":", lw=0.95, zorder=4)

        sz_m = 24 if K_val <= 4 else (14 if K_val <= 6 else 10)
        sz_p = 20 if K_val <= 4 else (12 if K_val <= 6 else 8)
        lbl_m = r"$a_1^{*,-}$ (branch $K$)" if idx == 0 else None
        lbl_p = r"$a_1^{*,+}$ (branch $K\!-\!1$)" if idx == 0 else None
        ax1.scatter(
            [m_k], [a1_m], marker="o", s=sz_m, color=CRIMSON,
            edgecolor="white", lw=0.55, zorder=7, label=lbl_m,
        )
        ax1.scatter(
            [m_k], [a1_p], marker="D", s=sz_p, color=AMBER,
            edgecolor="#7E5109", lw=0.6, zorder=7, label=lbl_p,
        )

    ax1.annotate(
        r"Coexistence at $\mu_c$" + "\n" + r"$a_1^{*,-}\!=\!0.453,\; a_1^{*,+}\!=\!0$",
        xy=(mu_c1 + 0.002, float(coex_rows[0]["a1_minus_lo"]) + 0.006),
        xytext=(0.405, 0.558),
        fontsize=6.3, color=CRIMSON, fontweight="bold", ha="center",
        arrowprops=dict(arrowstyle="->", color=CRIMSON, lw=0.85, connectionstyle="arc3,rad=0.14"),
    )

    ax1.text(0.442, 0.036, r"$K^*\!=\!0$", fontsize=7.2, color=NAVY, ha="center", fontweight="bold")
    ax1.text(0.292, 0.422, r"$K^*\!=\!1$", fontsize=7.2, color=TEAL, ha="center", fontweight="bold")
    ax1.text(0.180, 0.340, r"$2$", fontsize=7.0, color=NAVY, ha="center", fontweight="bold")
    ax1.text(0.130, 0.264, r"$3$", fontsize=6.8, color=TEAL, ha="center", fontweight="bold")
    ax1.text(0.097, 0.218, r"$4$", fontsize=6.6, color=NAVY, ha="center", fontweight="bold")
    ax1.text(0.435, 0.215, "Deadband\n" + r"$a_1 < \mu$", fontsize=6.7, color=SLATE, ha="center")

    ax1.set_xlim(0.0, 0.50)
    ax1.set_ylim(-0.025, 0.665)
    ax1.set_xlabel(r"Dimensionless friction $\mu$")
    ax1.set_ylabel(r"First-reversal peak $a_1^*(\mu)$")
    ax1.set_title("(b) First-order cascade & branch coexistence", pad=6, fontweight="bold", color=NAVY)
    ax1.grid(True)
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(
        loc="upper left", frameon=True, framealpha=0.94,
        edgecolor="#d5dbdb", fontsize=6.2, borderpad=0.25, handletextpad=0.35,
    )

    fig.savefig(FIG_DIR / "fig2_phase_cascade_and_den_hartog.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 3: Exact RK4 Optimal Waveforms across K* = 0, 1, 4
# ---------------------------------------------------------------------------
def make_fig3():
    fig, axes = plt.subplots(
        2, 3, figsize=(7.0, 3.05),
        gridspec_kw={"hspace": 0.18, "wspace": 0.31, "height_ratios": [1.15, 1.0]},
    )

    cases = [
        (0.40, r"(a) Monotonic $K^*\!=\!0$ ($\mu\!=\!0.40$)"),
        (0.25, r"(b) 1-Reversal $K^*\!=\!1$ ($\mu\!=\!0.25$)"),
        (0.10, r"(c) Cascade $K^*\!=\!4$ ($\mu\!=\!0.10$)"),
    ]

    for col, (mu_val, title) in enumerate(cases):
        ts, xs, vs, us, revs, K, E_opt, a1 = rk4_fps_chain(mu_val)
        ax_x = axes[0, col]
        ax_u = axes[1, col]

        ax_x.axhline(1.0, color=CRIMSON, ls="--", lw=0.8, alpha=0.85)
        ax_x.axhline(0.0, color=SLATE, ls=":", lw=0.6)
        ax_x.plot(ts, xs, color=NAVY, lw=1.7, zorder=4)
        rt = [r[0] for r in revs[1:]]
        rx = [r[1] for r in revs[1:]]
        ax_x.scatter(rt, rx, s=20, color=AMBER, edgecolor="#7E5109", lw=0.7, zorder=6)
        for t_r in rt[:-1]:
            ax_x.axvline(t_r, color=AMBER, ls=":", lw=0.7, alpha=0.7)
            ax_u.axvline(t_r, color=AMBER, ls=":", lw=0.7, alpha=0.7)

        E0 = E0_exact(mu_val)
        sav = 100.0 * (1.0 - E_opt / E0)
        info = f"$\\mathcal{{E}}^*={E_opt:.3f}$" if K == 0 else f"$\\mathcal{{E}}^*={E_opt:.3f}$ ($-{sav:.1f}\\%$)"
        ax_x.text(
            0.04, 0.08 if K > 0 else 0.78, info, transform=ax_x.transAxes,
            fontsize=6.7, color=NAVY, fontweight="bold",
            bbox=dict(boxstyle="round,pad=0.2", facecolor="white", edgecolor="#CBD5E1", lw=0.5, alpha=0.92),
        )
        ax_x.set_title(title, pad=5, fontweight="bold", color=NAVY, fontsize=7.9)
        ax_x.set_xlim(0.0, ts[-1] * 1.02)
        ax_x.set_ylim(-0.95 if K > 0 else -0.10, 1.18)
        ax_x.set_xticklabels([])
        ax_x.grid(True)
        ax_x.spines["top"].set_visible(False)
        ax_x.spines["right"].set_visible(False)
        if col == 0:
            ax_x.set_ylabel(r"Displacement $x(\tau)$")

        ax_u.axhline(0.0, color=SLATE, ls=":", lw=0.6)
        ax_u.fill_between(ts, 0.0, us, where=(us >= 0), color=TEAL, alpha=0.18, interpolate=True)
        ax_u.fill_between(ts, 0.0, us, where=(us < 0), color=CRIMSON, alpha=0.18, interpolate=True)
        ax_u.plot(ts, us, color=TEAL, lw=1.45, zorder=4)
        ax_u.set_xlim(0.0, ts[-1] * 1.02)
        u_max = np.max(np.abs(us)) * 1.22
        ax_u.set_ylim(-u_max if K > 0 else -0.12 * u_max, u_max)
        ax_u.set_xlabel(r"Dimensionless time $\tau = \omega_0 t$")
        ax_u.grid(True)
        ax_u.spines["top"].set_visible(False)
        ax_u.spines["right"].set_visible(False)
        if col == 0:
            ax_u.set_ylabel(r"Control $u^*(\tau)$")

    fig.savefig(FIG_DIR / "fig3_optimal_waveforms.svg", bbox_inches="tight")
    plt.close(fig)


# ---------------------------------------------------------------------------
# FIGURE 4: Companion EPP Undamped Ratcheting Paradox (1-column)
# ---------------------------------------------------------------------------
def make_fig4(data):
    fig, (ax0, ax1) = plt.subplots(
        2, 1, figsize=(3.45, 3.55),
        gridspec_kw={"hspace": 0.58, "height_ratios": [1.05, 1.0]},
    )

    ts, xs, xps, _ = rk4_epp_ratchet(Delta=3.0, M=25, a=0.08)
    ax0.axhline(3.0, color=CRIMSON, ls="--", lw=0.85)
    ax0.plot(ts, xs, color=NAVY, lw=1.0, alpha=0.88, label=r"Total $x(\tau)$")
    ax0.plot(ts, xps, color=TEAL, lw=1.65, label=r"Plastic drift $x_p(\tau)$")
    ax0.text(ts[-1] * 0.03, 3.12, r"Target ductility $\Delta = 3$", fontsize=6.9, color=CRIMSON, fontweight="bold")
    ax0.set_xlim(0.0, ts[-1])
    ax0.set_ylim(-1.25, 3.55)
    ax0.set_xlabel(r"Dimensionless time $\tau$")
    ax0.set_ylabel(r"Displacement")
    ax0.set_title(r"(a) Undamped EPP ratcheting ($a\!=\!0.08$, $\mathcal{E}\!=\!0.183$)", pad=4, fontweight="bold", color=NAVY, fontsize=8.0)
    ax0.grid(True)
    ax0.spines["top"].set_visible(False)
    ax0.spines["right"].set_visible(False)
    ax0.legend(loc="lower right", frameon=True, framealpha=0.93, edgecolor="#d5dbdb", fontsize=6.5, borderpad=0.25)

    epp = data["epp_undamped_ratcheting"]
    amps = np.array([e["a_amp"] for e in epp])
    etots = np.array([e["E_total_rk4"] for e in epp])

    ax1.loglog(amps, etots, "o-", color=TEAL, lw=1.7, ms=4.5, markeredgecolor="white", markeredgewidth=0.6,
               label=r"Undamped EPP RK4 ($\Delta\!=\!3, \zeta\!=\!0$)", zorder=5)
    a_line = np.logspace(-2.2, -0.5, 40)
    ax1.loglog(a_line, 2.0 * a_line, ":", color=SLATE, lw=0.95, label=r"Asymptotic $(\Delta\!-\!1)a \to 0$")
    ax1.axhline(0.898259, color=NAVY, ls="-", lw=1.35, label=r"FPS exact $\mathcal{E}^*(0.18) = 0.898$")
    ax1.axhline(0.72, color=AMBER, ls="--", lw=1.1, label=r"FPS polar floor $4\mu = 0.72$")

    ax1.set_xlim(0.005, 0.38)
    ax1.set_ylim(0.009, 1.9)
    ax1.invert_xaxis()
    ax1.set_xlabel(r"Drive amplitude $a$ (decreasing $\longrightarrow$)")
    ax1.set_ylabel(r"Total energy $\mathcal{E}$")
    ax1.set_title(r"(b) $\inf\,\mathcal{E}_{\mathrm{EPP}} = 0$ vs. FPS strict barrier", pad=4, fontweight="bold", color=NAVY, fontsize=8.0)
    ax1.grid(True, which="major")
    ax1.spines["top"].set_visible(False)
    ax1.spines["right"].set_visible(False)
    ax1.legend(loc="lower left", frameon=True, framealpha=0.93, edgecolor="#d5dbdb", fontsize=6.1, borderpad=0.22)

    fig.savefig(FIG_DIR / "fig4_epp_ratcheting.svg", bbox_inches="tight")
    plt.close(fig)


def main():
    with open(DATA_PATH) as f:
        data = json.load(f)
    with open(COEX_PATH) as f:
        coex = json.load(f)
    make_fig1(data)
    make_fig2(data, coex)
    make_fig3()
    make_fig4(data)
    for p in sorted(FIG_DIR.glob("*.svg")):
        print(f"WROTE {p.relative_to(ROOT)} ({p.stat().st_size:,} bytes)")


if __name__ == "__main__":
    main()
