"""Certified analytical structural mechanics evaluators (Papers VII, IX, XI & XII–XV).

Pure Python 3 standard library implementation (zero third-party dependencies)
covering:
  - Paper VII  (ProgressiveCollapse): column-loss DIF, arch-to-catenary, damped sandwich, sinc ramp
  - Paper IX   (BucklingSnapThrough): Koiter 2/3 & 1/2 knockdown, Budiansky–Roth, dynamic & friction snap-through
  - Paper XI   (AeroelasticWind): 4D Routh–Hurwitz flutter, Parseval–Routh gust energy, exact L2 TMD, friction-TMD
  - Paper XII  (CrowdLockIn): friction deadband, Dallard/Strogatz critical crowd, synchronous ceiling
  - Paper XIII (FatigueFracture): Basquin 2D (sigma_max, E) safe-life envelope & Miner two-level D_min(q)
  - Paper XIV  (StructuralFire): restrained thermal buckling & cooling-phase tension surge / survival
  - Paper 13   (TensegrityCables): unilateral prestressed cable slackening & rupture 2x unconservatism
"""

from __future__ import annotations

import math
from typing import Any, Callable, Dict, List, Optional, Tuple

from .certificates import SafetyCertificate
from .seismic import _bisect

PI = math.pi
G_NOM = 9.81

# Paper IX exact Budiansky-Roth step-load ratio for Von Mises shallow arch/truss
BUDIANSKY_ROTH_VM = 4.0 / (3.0 * math.sqrt(3.0))  # 0.769800358919501
VM_COEF = 2.0 / (3.0 * math.sqrt(3.0))

# Paper XIV Eurocode 3 (EN 1993-1-2) carbon steel retention tables
EC3_T_GRID = [20.0, 100.0, 200.0, 300.0, 400.0, 500.0, 600.0, 700.0, 800.0, 900.0, 1000.0, 1100.0, 1200.0]
EC3_KY_GRID = [1.00, 1.00, 1.00, 1.00, 1.00, 0.78, 0.47, 0.23, 0.11, 0.06, 0.04, 0.02, 0.00]
EC3_KE_GRID = [1.00, 1.00, 0.90, 0.80, 0.70, 0.60, 0.31, 0.13, 0.09, 0.0675, 0.045, 0.0225, 0.00]


def _interp1d(x: float, xs: List[float], ys: List[float]) -> float:
    if x <= xs[0]:
        return ys[0]
    if x >= xs[-1]:
        return ys[-1]
    for i in range(len(xs) - 1):
        if xs[i] <= x <= xs[i + 1]:
            t = (x - xs[i]) / (xs[i + 1] - xs[i])
            return ys[i] + t * (ys[i + 1] - ys[i])
    return ys[-1]


def ec3_k_y(T_c: float) -> float:
    """EN 1993-1-2 yield strength retention factor ``k_y(T)``."""
    return _interp1d(T_c, EC3_T_GRID, EC3_KY_GRID)


def ec3_k_E(T_c: float) -> float:
    """EN 1993-1-2 Young's modulus retention factor ``k_E(T)``."""
    return _interp1d(T_c, EC3_T_GRID, EC3_KE_GRID)


# =============================================================================
# PAPER VII: PROGRESSIVE COLLAPSE / SUDDEN COLUMN LOSS (ProgressiveCollapse)
# =============================================================================

def column_loss_bilinear_dif(mu: float, alpha: float = 0.0) -> Tuple[float, float, float]:
    """Exact undamped bilinear sudden column-loss ``(r_stat, lam_dyn, DIF)``.

    For EPP (``alpha = 0``): ``lam_dyn = (2*mu - 1)/(2*mu)``, ``DIF = 2*mu/(2*mu - 1)``.
    For bilinear hardening ``alpha > 1``: ``DIF > 2.0`` (breaks UFC/GSA cap!).
    """
    if mu < 1.0:
        raise ValueError(f"Ductility mu must be >= 1, got {mu}")
    r_stat = 1.0 + alpha * (mu - 1.0)
    lam_dyn = (2.0 * mu - 1.0 + alpha * ((mu - 1.0) ** 2)) / (2.0 * mu)
    return r_stat, lam_dyn, r_stat / lam_dyn


def column_loss_linear_ramp_dif(tr_over_T0: float) -> float:
    """Exact linear-ramp finite-removal-time DIF: ``1 + |sinc(pi * t_r / T_0)|``."""
    if tr_over_T0 < 0.0:
        raise ValueError("tr_over_T0 must be non-negative")
    if tr_over_T0 == 0.0:
        return 2.0
    half_tau = PI * tr_over_T0
    return 1.0 + abs(math.sin(half_tau) / half_tau)


def column_loss_damped_sandwich(
    U_fn: Callable[[float], float],
    lam: float,
    x_end: float,
    zeta: float,
    n_grid: int = 4000,
) -> Tuple[float, float]:
    """Exact two-sided damped viscous dissipation sandwich ``(D_lb, D_ub = I_W)``.

    ``I_W = 2*sqrt(2)*zeta * int_0^{x_end} sqrt((lam*s - U(s))_+) ds``,
    ``D_lb = (sqrt(I_W + 2*zeta^2*x_end^2) - sqrt(2)*zeta*x_end)^2``.
    """
    if zeta < 0.0 or x_end <= 0.0:
        raise ValueError("Require zeta >= 0 and x_end > 0")
    h = x_end / n_grid
    total = 0.0
    prev = math.sqrt(max(0.0, lam * 0.0 - U_fn(0.0)))
    for i in range(1, n_grid + 1):
        s = i * h
        cur = math.sqrt(max(0.0, lam * s - U_fn(s)))
        total += 0.5 * (prev + cur) * h
        prev = cur
    I_W = 2.0 * math.sqrt(2.0) * zeta * total
    D_lb = (math.sqrt(I_W + 2.0 * (zeta ** 2) * (x_end ** 2)) - math.sqrt(2.0) * zeta * x_end) ** 2
    return D_lb, I_W


def arch_catenary_exact(
    *,
    x_a: float = 1.0,
    R_a: float = 1.0,
    x_v: float = 1.0,
    rho: float = 0.25,
    x_c: float = 3.5,
    x_f: float = 6.0,
    R_cat: float = 2.0,
    p_cat: float = 1.0,
) -> Dict[str, Any]:
    """Exact Izzuddin pseudo-static & snap-through analysis of 4-stage arch-to-catenary curve."""
    def U(x: float) -> float:
        if x <= 0.0:
            return 0.0
        if x <= x_a:
            return 0.5 * (R_a / x_a) * x * x
        u_a = 0.5 * R_a * x_a
        if x_v > x_a and x <= x_v:
            dx = x - x_a
            slope = R_a * (1.0 - rho) / (x_v - x_a)
            return u_a + R_a * dx - 0.5 * slope * dx * dx
        u_v = u_a + 0.5 * R_a * (1.0 + rho) * (x_v - x_a)
        if x <= x_c:
            return u_v + rho * R_a * (x - x_v)
        u_c = u_v + rho * R_a * (x_c - x_v)
        span = max(x_f - x_c, 1e-12)
        dx = x - x_c
        return (
            u_c
            + rho * R_a * dx
            + (R_cat - rho * R_a) * span * ((dx / span) ** (p_cat + 1.0)) / (p_cat + 1.0)
        )

    def r_bar(x: float) -> float:
        return 0.0 if x <= 0.0 else U(x) / x

    # Arch threshold
    if x_v <= x_a:
        if rho <= 0.5:
            x_arch_crit, lam_arch = x_a, 0.5 * R_a
        else:
            x_arch_crit, lam_arch = x_c, r_bar(x_c)
    else:
        slope = R_a * (1.0 - rho) / (x_v - x_a)
        if slope <= 1e-15:
            x_arch_crit, lam_arch = x_c, r_bar(x_c)
        else:
            xs = math.sqrt(x_a * x_a + R_a * x_a / slope)
            if xs <= x_v:
                x_arch_crit, lam_arch = xs, r_bar(xs)
            elif r_bar(x_c) > r_bar(x_v):
                x_arch_crit, lam_arch = x_c, r_bar(x_c)
            else:
                x_arch_crit, lam_arch = x_v, r_bar(x_v)

    lam_cat = r_bar(x_f)
    if lam_cat > lam_arch:
        x_crit, lam_dyn = x_f, lam_cat
    else:
        x_crit, lam_dyn = x_arch_crit, lam_arch

    R_stat = max(R_a, R_cat)
    dif_exact = R_stat / lam_dyn

    x_jump: Optional[float] = None
    if lam_cat > lam_arch:
        if x_v == x_a and abs(p_cat - 1.0) < 1e-12 and rho < 0.5:
            kc = (R_cat - rho * R_a) / (x_f - x_c)
            delta = (0.5 - rho) * R_a
            Lv = x_c - x_a
            x_jump = x_c + (delta + math.sqrt(delta * delta + 2.0 * kc * delta * Lv)) / kc
        else:
            x_jump = _bisect(lambda s: r_bar(s) - lam_arch, x_c, x_f)

    if lam_cat <= lam_arch:
        phase = "Phase I (DIF>2)" if dif_exact > 2.0 + 1e-12 else "Phase I (DIF<=2)"
    else:
        phase = "Phase II-A (DIF>2)" if dif_exact > 2.0 + 1e-12 else "Phase II-B (DIF<=2)"

    return {
        "U_fn": U,
        "R_static_peak": R_stat,
        "lam_arch": lam_arch,
        "lam_catenary": lam_cat,
        "lam_dyn_exact": lam_dyn,
        "x_crit": x_crit,
        "dif_exact": dif_exact,
        "x_jump": x_jump,
        "phase": phase,
        "breaks_dif_2": dif_exact > 2.0 + 1e-12,
    }


def certify_column_loss(
    *,
    mode: str = "bilinear",
    mu: float = 4.0,
    alpha: float = 0.0,
    zeta: float = 0.0,
    tr_over_T0: Optional[float] = None,
    # Arch-catenary parameters
    x_a: float = 1.0,
    R_a: float = 1.0,
    x_v: float = 1.0,
    rho: float = 0.25,
    x_c: float = 3.5,
    x_f: float = 6.0,
    R_cat: float = 2.0,
    p_cat: float = 1.0,
    # Damped sandwich evaluation load/displacement
    lam_eval: Optional[float] = None,
    x_end: Optional[float] = None,
) -> SafetyCertificate:
    """Evaluate Paper VII progressive-collapse / sudden column-loss certified bounds.

    ``mode`` can be ``"bilinear"`` (covers EPP when ``alpha=0``), ``"arch_catenary"``,
    or ``"ramp"`` (finite removal time ``t_r / T_0``).
    """
    warnings: List[str] = []
    inputs_dict: Dict[str, Any] = {"mode": mode, "zeta": zeta}
    bound_dict: Dict[str, Any] = {}
    code_comp: Dict[str, Any] = {"ufc_gsa_max_dif": 2.0}

    if mode == "bilinear":
        r_stat, lam_dyn, dif_ex = column_loss_bilinear_dif(mu, alpha)
        breaks = dif_ex > 2.0 + 1e-12
        pra_ratio = max(mu - 1.0, 1e-6)
        dif_ufc_steel = min(2.0, 1.08 + 0.76 / (pra_ratio + 0.83)) if mu > 1.0 else 2.0
        dif_ufc_rc = min(2.0, 1.04 + 0.45 / (pra_ratio + 0.48)) if mu > 1.0 else 2.0
        inputs_dict.update({"mu": mu, "alpha": alpha})
        bound_dict.update(
            {
                "r_static_peak": r_stat,
                "lam_dyn_exact": lam_dyn,
                "DIF_exact_undamped": dif_ex,
                "breaks_code_DIF_2": breaks,
            }
        )
        code_comp.update(
            {
                "DIF_ufc_steel": dif_ufc_steel,
                "DIF_ufc_rc": dif_ufc_rc,
                "exact_over_ufc_steel": dif_ex / dif_ufc_steel,
            }
        )
        if zeta > 0.0:
            lam_use = lam_eval if lam_eval is not None else lam_dyn
            x_use = x_end if x_end is not None else mu

            def U_bilin(x: float) -> float:
                return 0.5 * x * x if x <= 1.0 else (x - 0.5 + 0.5 * alpha * ((x - 1.0) ** 2))

            D_lb, D_ub = column_loss_damped_sandwich(U_bilin, lam_use, x_use, zeta)
            bound_dict["D_visc_sandwich_lb"] = D_lb
            bound_dict["D_visc_sandwich_ub_IW"] = D_ub
        if breaks:
            warnings.append(
                f"BREAKS CODE DIF = 2.0 CAP: exact DIF*={dif_ex:.4f} > 2.0 (UFC/GSA is unconservative!)."
            )
        theorems = "izzuddin_pseudostatic_exact_undamped, damped_dissipation_exact_sandwich"
        module = "ProgressiveCollapse.Core"

    elif mode == "arch_catenary":
        ac = arch_catenary_exact(
            x_a=x_a, R_a=R_a, x_v=x_v, rho=rho, x_c=x_c, x_f=x_f, R_cat=R_cat, p_cat=p_cat
        )
        inputs_dict.update(
            {
                "x_a": x_a,
                "R_a": R_a,
                "x_v": x_v,
                "rho": rho,
                "x_c": x_c,
                "x_f": x_f,
                "R_cat": R_cat,
                "p_cat": p_cat,
            }
        )
        bound_dict.update(
            {
                "phase": ac["phase"],
                "R_static_peak": ac["R_static_peak"],
                "lam_arch_exact": ac["lam_arch"],
                "lam_catenary_exact": ac["lam_catenary"],
                "lam_dyn_exact": ac["lam_dyn_exact"],
                "DIF_exact_undamped": ac["dif_exact"],
                "x_jump_snapthrough": ac["x_jump"],
                "breaks_code_DIF_2": ac["breaks_dif_2"],
            }
        )
        code_comp.update(
            {
                "gsa_overestimate_ratio": ac["dif_exact"] / 2.0,
            }
        )
        if zeta > 0.0:
            lam_use = lam_eval if lam_eval is not None else ac["lam_dyn_exact"]
            x_use = x_end if x_end is not None else x_f
            D_lb, D_ub = column_loss_damped_sandwich(ac["U_fn"], lam_use, x_use, zeta)
            bound_dict["D_visc_sandwich_lb"] = D_lb
            bound_dict["D_visc_sandwich_ub_IW"] = D_ub
        if ac["breaks_dif_2"]:
            warnings.append(
                f"BREAKS CODE DIF = 2.0 CAP ({ac['phase']}): exact DIF*={ac['dif_exact']:.4f} > 2.0 "
                f"(GSA/UFC static capacity / 2 overestimates dynamic collapse load by {ac['dif_exact']/2.0:.2f}x!)."
            )
        theorems = (
            "izzuddin_pseudostatic_exact_undamped, arch_catenary_snapthrough_jump, "
            "catenary_arrest_necessary_and_sufficient, damped_dissipation_exact_sandwich"
        )
        module = "ProgressiveCollapse.Core / ArchCatenaryAndCascade"

    elif mode == "ramp":
        if tr_over_T0 is None:
            raise ValueError("Provide tr_over_T0 for mode='ramp'")
        dif_ramp = column_loss_linear_ramp_dif(tr_over_T0)
        is_node = tr_over_T0 > 0.0 and abs(tr_over_T0 - round(tr_over_T0)) < 1e-9
        inputs_dict["tr_over_T0"] = tr_over_T0
        bound_dict.update(
            {
                "tau_r_rad": 2.0 * PI * tr_over_T0,
                "DIF_linear_ramp_exact": dif_ramp,
                "zero_overshoot_node": is_node,
            }
        )
        code_comp["reduction_vs_sudden_step_2"] = 2.0 - dif_ramp
        theorems = "linear_ramp_exact_dif, finite_removal_time_energy_bound"
        module = "ProgressiveCollapse.ArchCatenaryAndCascade"
    else:
        raise ValueError(f"Unknown column-loss mode '{mode}'; choose 'bilinear', 'arch_catenary', or 'ramp'")

    if tr_over_T0 is not None and mode != "ramp":
        bound_dict["DIF_linear_ramp_ref"] = column_loss_linear_ramp_dif(tr_over_T0)

    status = (
        "WARNING_BREAKS_CODE_DIF_2"
        if bound_dict.get("breaks_code_DIF_2", False)
        else "CERTIFIED_BOUND"
    )

    return SafetyCertificate(
        title="Progressive Collapse / Sudden Column Loss — Exact DIF & Arrest Barrier",
        theorem_name=theorems,
        lean_module=module,
        paper_ref="Paper VII (Progressive Collapse)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER IX: KOITER KNOCKDOWN & DYNAMIC SNAP-THROUGH (BucklingSnapThrough)
# =============================================================================

def koiter_pitchfork_critical_load(eps: float, c: float = 1.0) -> float:
    """Exact Koiter 2/3-power static knockdown ``lam_c = 1 - 3*(c/4)^(1/3)*eps^(2/3)``."""
    if eps < 0.0 or c <= 0.0:
        raise ValueError("Require eps >= 0 and c > 0")
    return 1.0 - 3.0 * ((c / 4.0) ** (1.0 / 3.0)) * (eps ** (2.0 / 3.0))


def koiter_pitchfork_barrier(lam: float, eps: float = 0.0, c: float = 1.0) -> Tuple[float, float, float]:
    """Exact Vieta potential barrier ``(Delta_V, x0, xs)`` for subcritical pitchfork."""
    lam_c = koiter_pitchfork_critical_load(eps, c)
    if lam >= lam_c:
        return 0.0, 0.0, 0.0
    if eps == 0.0:
        xs = math.sqrt((1.0 - lam) / c)
        return 0.25 * ((1.0 - lam) ** 2) / c, 0.0, xs
    r = (eps / (2.0 * c)) ** (1.0 / 3.0)
    x_max = math.sqrt((1.0 - lam) / c) + 1.0

    def dV(x: float) -> float:
        return (1.0 - lam) * x - c * (x ** 3) - eps

    x0 = _bisect(dV, 0.0, r)
    xs = _bisect(dV, r, x_max)
    dv = 0.25 * c * ((xs - x0) ** 3) * (xs + x0)
    return dv, x0, xs


def koiter_asymmetric_barrier(lam: float, eps: float = 0.0, a: float = 1.0) -> Tuple[float, float]:
    """Exact Koiter 1/2-power asymmetric knockdown ``(lam_c, Delta_V)``."""
    if eps < 0.0 or a <= 0.0:
        raise ValueError("Require eps >= 0 and a > 0")
    lam_c = 1.0 - 2.0 * math.sqrt(a * eps)
    if lam >= lam_c:
        return lam_c, 0.0
    disc = (1.0 - lam) ** 2 - 4.0 * a * eps
    return lam_c, (disc ** 1.5) / (6.0 * a * a)


def von_mises_shallow_barrier(rho: float) -> Dict[str, float]:
    """Exact Viète trigonometric snap-through barrier for Von Mises shallow arch/truss."""
    if not (0.0 <= rho < 1.0):
        raise ValueError(f"Preload ratio rho must lie in [0, 1), got {rho}")
    psi = math.asin(rho) / 3.0
    theta = PI / 6.0 - psi
    frac = (16.0 / math.sqrt(3.0)) * (math.sin(theta) ** 3) * math.cos(theta)
    return {
        "rho": rho,
        "barrier_fraction": frac,
        "Delta_V_dimless": 0.25 * frac,
        "budiansky_roth_ratio": BUDIANSKY_ROTH_VM,
    }


def certify_buckling(
    *,
    model: str = "pitchfork",
    lam: float = 0.5,
    eps: float = 0.01,
    zeta: float = 0.02,
    mu: float = 0.0,
    c: float = 1.0,
    a: float = 1.0,
    omega: float = 1.0,
    b: float = 1.0,
    rho: float = 0.5,
    Delta_V_override: Optional[float] = None,
) -> SafetyCertificate:
    """Evaluate Paper IX static Koiter knockdown, Budiansky–Roth & dynamic/frictional snap-through."""
    if zeta < 0.0 or mu < 0.0:
        raise ValueError("zeta and mu must be non-negative")

    inputs_dict: Dict[str, Any] = {"model": model, "zeta": zeta, "mu_friction": mu}
    bound_dict: Dict[str, Any] = {}
    code_comp: Dict[str, Any] = {}
    warnings: List[str] = []

    if Delta_V_override is not None:
        dv = Delta_V_override
        inputs_dict["Delta_V"] = dv
        theorems = "damped_snapthrough_lower_bound, combined_viscous_frictional_well_barrier"
        module = "BucklingSnapThrough.DynamicEscape / FrictionalSnapThrough"
    elif model == "pitchfork":
        lam_c = koiter_pitchfork_critical_load(eps, c)
        dv, x0, xs = koiter_pitchfork_barrier(lam, eps, c)
        dv_perf = 0.25 * ((1.0 - lam) ** 2) / c if lam < 1.0 else 0.0
        inputs_dict.update({"lam": lam, "eps": eps, "c": c})
        bound_dict.update(
            {
                "lam_c_koiter_2_3": lam_c,
                "static_knockdown_pct": 100.0 * (1.0 - lam_c),
                "Delta_V": dv,
                "x0_stable": x0,
                "xs_saddle": xs,
                "dynamic_barrier_ratio_to_perfect": (dv / dv_perf) if dv_perf > 0 else 0.0,
                "dynamic_knockdown_pct": 100.0 * (1.0 - dv / dv_perf) if dv_perf > 0 else 100.0,
            }
        )
        code_comp["perfect_Delta_V"] = dv_perf
        if lam >= lam_c:
            warnings.append(f"STATICALLY BUCKLED: load lam={lam:g} >= Koiter critical lam_c={lam_c:.4f}!")
        theorems = (
            "koiter_two_thirds_knockdown_exact, pitchfork_imperfect_vieta_barrier, "
            "damped_snapthrough_lower_bound, combined_viscous_frictional_well_barrier"
        )
        module = "BucklingSnapThrough.StaticKoiter / DynamicEscape / FrictionalSnapThrough"
    elif model == "asymmetric":
        lam_c, dv = koiter_asymmetric_barrier(lam, eps, a)
        dv_perf = ((1.0 - lam) ** 3) / (6.0 * a * a) if lam < 1.0 else 0.0
        inputs_dict.update({"lam": lam, "eps": eps, "a": a})
        bound_dict.update(
            {
                "lam_c_koiter_1_2": lam_c,
                "static_knockdown_pct": 100.0 * (1.0 - lam_c),
                "Delta_V": dv,
                "dynamic_barrier_ratio_to_perfect": (dv / dv_perf) if dv_perf > 0 else 0.0,
            }
        )
        code_comp["perfect_Delta_V"] = dv_perf
        if lam >= lam_c:
            warnings.append(f"STATICALLY BUCKLED: load lam={lam:g} >= lam_c={lam_c:.4f}!")
        theorems = (
            "koiter_asymmetric_exact_barrier, dynamic_koiter_asymmetric_imperfect_barrier, "
            "combined_viscous_frictional_well_barrier"
        )
        module = "BucklingSnapThrough.StaticKoiter / DynamicEscape / FrictionalSnapThrough"
    elif model == "fold":
        dv = (omega ** 6) / (6.0 * b * b)
        inputs_dict.update({"omega": omega, "b": b})
        bound_dict["Delta_V"] = dv
        theorems = "fold_exact_potential_barrier, dynamic_fold_escape_barrier, fold_frictional_first_exit_barrier"
        module = "BucklingSnapThrough.StaticKoiter / DynamicEscape / FrictionalSnapThrough"
    elif model == "von_mises":
        vm = von_mises_shallow_barrier(rho)
        dv = vm["Delta_V_dimless"]
        inputs_dict["rho_preload"] = rho
        bound_dict.update(
            {
                "Delta_V": dv,
                "barrier_fraction_of_unloaded": vm["barrier_fraction"],
                "budiansky_roth_step_ratio": BUDIANSKY_ROTH_VM,
            }
        )
        code_comp["budiansky_roth_exact_4_over_3sqrt3"] = BUDIANSKY_ROTH_VM
        theorems = (
            "von_mises_viete_exact_barrier, von_mises_budiansky_roth_step_load, "
            "dynamic_von_mises_escape_barrier, von_mises_frictional_unloaded_barrier"
        )
        module = "BucklingSnapThrough.StaticKoiter / DynamicEscape / FrictionalSnapThrough"
    else:
        raise ValueError(f"Unknown buckling model '{model}'; choose pitchfork, asymmetric, fold, or von_mises")

    E_visc = 8.0 * zeta * dv
    E_fric = 4.0 * mu * math.sqrt(2.0 * dv) if dv > 0.0 else 0.0
    E_total = E_visc + E_fric

    bound_dict["E_viscous_exact_8zDV"] = E_visc
    bound_dict["E_friction_polar_4mu_sqrt2DV"] = E_fric
    bound_dict["E_combined_certified_barrier"] = E_total

    status = "UNSTABLE_STATICALLY_BUCKLED" if dv <= 0.0 else "CERTIFIED_BOUND"

    return SafetyCertificate(
        title="Buckling & Dynamic Snap-Through — Koiter Knockdown & Exact Escape Barrier",
        theorem_name=theorems,
        lean_module=module,
        paper_ref="Paper IX (Buckling & Dynamic Snap-Through)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XI: AEROELASTIC BRIDGE FLUTTER, PARSEVAL-ROUTH GUST & L2 TMD
# =============================================================================

CANONICAL_BRIDGES: Dict[str, Dict[str, Any]] = {
    "great_belt": {
        "name": "Great Belt East",
        "B": 31.0,
        "mass_kg_m": 22740.0,
        "inertia_kg_m2_m": 2470000.0,
        "fh_hz": 0.099,
        "fa_hz": 0.278,
        "zh": 0.005,
        "za": 0.005,
        "Ck": 0.75,
    },
    "akashi": {
        "name": "Akashi Kaikyo",
        "B": 35.5,
        "mass_kg_m": 41900.0,
        "inertia_kg_m2_m": 5450000.0,
        "fh_hz": 0.064,
        "fa_hz": 0.150,
        "zh": 0.005,
        "za": 0.005,
        "Ck": 0.42,
    },
    "golden_gate": {
        "name": "Golden Gate (Retrofitted)",
        "B": 27.4,
        "mass_kg_m": 32000.0,
        "inertia_kg_m2_m": 3200000.0,
        "fh_hz": 0.116,
        "fa_hz": 0.193,
        "zh": 0.005,
        "za": 0.005,
        "Ck": 0.60,
    },
    "tacoma": {
        "name": "Old Tacoma Narrows (1940)",
        "B": 11.9,
        "mass_kg_m": 8500.0,
        "inertia_kg_m2_m": 177000.0,
        "fh_hz": 0.130,
        "fa_hz": 0.200,
        "zh": 0.005,
        "za": 0.005,
        "Ck": None,
        "a11": -0.028,
        "a12": -0.010,
        "b12": -0.040,
        "a21": +0.012,
        "a22": +0.00676,
        "b22": +0.030,
    },
}


def build_bridge_model(
    *,
    preset: Optional[str] = None,
    B: Optional[float] = None,
    mass_kg_m: Optional[float] = None,
    inertia_kg_m2_m: Optional[float] = None,
    fh_hz: Optional[float] = None,
    fa_hz: Optional[float] = None,
    zh: float = 0.005,
    za: float = 0.005,
    Ck: float = 0.75,
    rho_air: float = 1.225,
) -> Dict[str, Any]:
    """Construct dimensionless 2-DOF Scanlan/Theodorsen bridge model."""
    if preset is not None:
        key = preset.lower().replace("-", "_")
        if key not in CANONICAL_BRIDGES:
            raise ValueError(f"Unknown bridge preset '{preset}'; choose {sorted(CANONICAL_BRIDGES)}")
        spec = dict(CANONICAL_BRIDGES[key])
        B = spec["B"]
        mass_kg_m = spec["mass_kg_m"]
        inertia_kg_m2_m = spec["inertia_kg_m2_m"]
        fh_hz = spec["fh_hz"]
        fa_hz = spec["fa_hz"]
        zh = spec["zh"]
        za = spec["za"]
        Ck_spec = spec["Ck"]
        name = spec["name"]
    else:
        if any(v is None for v in (B, mass_kg_m, inertia_kg_m2_m, fh_hz, fa_hz)):
            raise ValueError("Provide either preset or (B, mass_kg_m, inertia_kg_m2_m, fh_hz, fa_hz)")
        Ck_spec = Ck
        spec = {}
        name = "Custom 2-DOF Bridge Deck"

    assert B is not None and mass_kg_m is not None and inertia_kg_m2_m is not None
    assert fh_hz is not None and fa_hz is not None
    r_m = math.sqrt(inertia_kg_m2_m / mass_kg_m)
    rho_r = B / r_m
    mu_m = rho_air * (B ** 2) / (2.0 * mass_kg_m)
    wh = 2.0 * PI * fh_hz
    wa = 2.0 * PI * fa_hz
    gamma = wa / wh

    if Ck_spec is None:
        a11, a12, b12 = spec["a11"], spec["a12"], spec["b12"]
        a21, a22, b22 = spec["a21"], spec["a22"], spec["b22"]
    else:
        a11 = -2.0 * PI * mu_m * Ck_spec
        a12 = -0.5 * PI * mu_m * rho_r * Ck_spec
        b12 = -2.0 * PI * mu_m * rho_r * Ck_spec
        a21 = +0.5 * PI * mu_m * rho_r * Ck_spec
        a22 = -0.125 * PI * mu_m * (rho_r ** 2) * (2.0 - Ck_spec)
        b22 = +0.5 * PI * mu_m * (rho_r ** 2) * Ck_spec

    return {
        "name": name,
        "B": B,
        "wh": wh,
        "wa": wa,
        "gamma": gamma,
        "zh": zh,
        "za": za,
        "rho_r": rho_r,
        "a11": a11,
        "a12": a12,
        "b12": b12,
        "a21": a21,
        "a22": a22,
        "b22": b22,
    }


def bridge_routh_parseval(U: float, b: Dict[str, Any], output: str = "edge") -> Dict[str, Any]:
    """Exact 4D Routh–Hurwitz invariants and Parseval–Routh gust energy ``E*_gust(U)``."""
    d1 = 2.0 * b["zh"] - b["a11"] * U
    d2 = 2.0 * b["za"] * b["gamma"] - b["a22"] * U
    c12 = -b["a12"] * U
    c21 = -b["a21"] * U
    k1 = 1.0
    k2 = b["gamma"] ** 2 - b["b22"] * (U ** 2)
    k12 = -b["b12"] * (U ** 2)

    c3 = d1 + d2
    c2 = k1 + k2 + d1 * d2 - c12 * c21
    c1 = d1 * k2 + d2 * k1 - k12 * c21
    c0 = k1 * k2
    delta3 = c1 * c2 * c3 - c1 * c1 - c0 * c3 * c3

    rho_r = b["rho_r"]
    beta_h = 1.0
    beta_a = -0.25 * rho_r

    nh2, nh1, nh0 = beta_h, beta_h * d2 - beta_a * c12, beta_h * k2 - beta_a * k12
    na2, na1, na0 = beta_a, beta_a * d1 - beta_h * c21, beta_a * k1

    if output == "edge":
        n2, n1, n0 = nh2 + 0.5 * rho_r * na2, nh1 + 0.5 * rho_r * na1, nh0 + 0.5 * rho_r * na0
    elif output == "heave":
        n2, n1, n0 = nh2, nh1, nh0
    elif output == "pitch":
        n2, n1, n0 = na2, na1, na0
    else:
        raise ValueError(f"Unknown output channel '{output}'")

    b2 = n2 * n2
    b1 = n1 * n1 - 2.0 * n0 * n2
    b0 = n0 * n0
    N_poly = c0 * c1 * b2 + c0 * c3 * b1 + (c2 * c3 - c1) * b0

    stable = (c0 > 0.0) and (c1 > 0.0) and (c2 > 0.0) and (c3 > 0.0) and (delta3 > 0.0)
    E_exact = (2.0 * c0 * delta3 / N_poly) if (stable and N_poly > 0.0) else 0.0
    return {
        "c0": c0,
        "c1": c1,
        "c2": c2,
        "c3": c3,
        "delta3": delta3,
        "N_poly": N_poly,
        "stable": stable,
        "E_gust_exact": E_exact,
    }


def bridge_critical_speeds(b: Dict[str, Any]) -> Tuple[float, float, str]:
    """Exact critical flutter speed ``U_cr`` and divergence speed ``U_div`` (pure stdlib)."""
    U_div = b["gamma"] / math.sqrt(b["b22"]) if b["b22"] > 0.0 else 1e6
    u_hi = min(U_div * 0.99999, 50.0)
    n_scan = 2000

    def margin(u: float) -> float:
        r = bridge_routh_parseval(u, b)
        return min(r["c0"], r["c1"], r["c2"], r["c3"], r["delta3"])

    prev_u = 1e-6
    prev_m = margin(prev_u)
    if prev_m <= 0.0:
        return 0.0, U_div, "unstable_at_zero"
    for i in range(1, n_scan + 1):
        u = prev_u + (u_hi - 1e-6) * (i / n_scan)
        m = margin(u)
        if m <= 0.0:
            u_prev = 1e-6 + (u_hi - 1e-6) * ((i - 1) / n_scan)
            U_cr = _bisect(margin, u_prev, u, tol=1e-13)
            r_cr = bridge_routh_parseval(U_cr, b)
            mode = "divergence" if abs(r_cr["c0"]) < 1e-7 else "flutter"
            return U_cr, U_div, mode
    return U_div, U_div, "divergence"


def tmd_gust_energy(mu_d: float, f: float, zeta2: float) -> float:
    """Exact Parseval–Routh L^2 gust energy for undamped tower + viscous TMD (`tmdGustEnergy`)."""
    denom = (
        1.0
        - (f ** 2) * (2.0 + mu_d)
        + (f ** 4) * ((1.0 + mu_d) ** 2)
        + 4.0 * (zeta2 ** 2) * (f ** 2) * (1.0 + mu_d)
    )
    return 4.0 * mu_d * zeta2 * f / denom


def tmd_compare_l2_vs_den_hartog(mu_d: float) -> Dict[str, float]:
    """Exact L^2 gust-optimal TMD tuning vs. Den Hartog (1928) H_infinity tuning."""
    if mu_d <= 0.0:
        raise ValueError("Mass ratio mu_d must be positive")
    f_dh = 1.0 / (1.0 + mu_d)
    z2_dh = math.sqrt(3.0 * mu_d / (8.0 * (1.0 + mu_d)))
    E_dh = tmd_gust_energy(mu_d, f_dh, z2_dh)

    f_l2 = math.sqrt(1.0 + 0.5 * mu_d) / (1.0 + mu_d)
    z2_l2 = math.sqrt(mu_d * (1.0 + 0.75 * mu_d) / (4.0 * (1.0 + mu_d) * (1.0 + 0.5 * mu_d)))
    E_l2 = math.sqrt(mu_d * (1.0 + mu_d) / (1.0 + 0.75 * mu_d))
    return {
        "mu_d": mu_d,
        "f_den_hartog": f_dh,
        "zeta2_den_hartog": z2_dh,
        "E_den_hartog": E_dh,
        "f_l2_optimal": f_l2,
        "zeta2_l2_optimal": z2_l2,
        "E_l2_optimal": E_l2,
        "gain_l2_over_den_hartog_pct": 100.0 * (E_l2 / E_dh - 1.0),
        "damping_reduction_pct": 100.0 * (1.0 - z2_l2 / z2_dh),
    }


def certify_wind(
    *,
    mode: str = "bridge",
    preset: str = "great_belt",
    U: Optional[float] = None,
    V_ms: Optional[float] = None,
    output: str = "edge",
    B: Optional[float] = None,
    mass_kg_m: Optional[float] = None,
    inertia_kg_m2_m: Optional[float] = None,
    fh_hz: Optional[float] = None,
    fa_hz: Optional[float] = None,
    zh: float = 0.005,
    za: float = 0.005,
    Ck: float = 0.75,
    # TMD / friction-TMD mode parameters
    mu_d: float = 0.015,
    zeta_eff: float = 0.0,
    mu_friction: float = 0.05,
) -> SafetyCertificate:
    """Evaluate Paper XI aeroelastic bridge flutter, Parseval–Routh gust energy, or L2/friction TMD."""
    warnings: List[str] = []

    if mode == "bridge":
        use_preset = preset if B is None else None
        b = build_bridge_model(
            preset=use_preset,
            B=B,
            mass_kg_m=mass_kg_m,
            inertia_kg_m2_m=inertia_kg_m2_m,
            fh_hz=fh_hz,
            fa_hz=fa_hz,
            zh=zh,
            za=za,
            Ck=Ck,
        )
        U_cr, U_div, instab = bridge_critical_speeds(b)
        V_scale = b["B"] * b["wh"]
        V_cr_ms = U_cr * V_scale
        V_div_ms = U_div * V_scale

        if U is None and V_ms is not None:
            U_val = V_ms / V_scale
        elif U is not None:
            U_val = U
        else:
            U_val = 0.8 * U_cr

        V_val = U_val * V_scale
        rp = bridge_routh_parseval(U_val, b, output=output)
        if not rp["stable"]:
            warnings.append(
                f"FLUTTER/DIVERGENCE UNSTABLE at U={U_val:.4f} (V={V_val:.2f} m/s >= V_cr={V_cr_ms:.2f} m/s): "
                f"Delta_3={rp['delta3']:.4g}, c_0={rp['c0']:.4g}."
            )
        elif U_val >= 0.90 * U_cr:
            warnings.append(
                f"PRE-FLUTTER GUST COLLAPSE ZONE: U/U_cr={U_val/U_cr:.3f} >= 0.90 — gust energy "
                f"E*_gust collapses linearly to 0 as U -> U_cr."
            )

        status = "UNSTABLE_FLUTTER" if not rp["stable"] else "CERTIFIED_AEROELASTIC_STABLE"
        return SafetyCertificate(
            title=f"Aeroelastic Bridge Flutter & Worst-Case Gust Energy — {b['name']}",
            theorem_name=(
                "exact_parseval_routh_gust_lower_bound, preflutter_gust_collapse_limit, "
                "routh_lyapunov_forced_l2_lower_bound"
            ),
            lean_module="AeroelasticWind.FlutterCertificates / GustEnergyBounds",
            paper_ref="Paper XI (Aeroelastic Wind & Flutter)",
            inputs={
                "bridge": b["name"],
                "U_reduced": U_val,
                "V_wind_ms": V_val,
                "output_channel": output,
            },
            guaranteed_bound={
                "stable_routh_hurwitz": rp["stable"],
                "Delta_3_routh": rp["delta3"],
                "c0_divergence": rp["c0"],
                "E_gust_exact": rp["E_gust_exact"],
                "U_cr_flutter": U_cr,
                "V_cr_ms": V_cr_ms,
                "U_div_divergence": U_div,
                "V_div_ms": V_div_ms,
                "instability_mode": instab,
                "U_over_U_cr": U_val / U_cr if U_cr > 0 else math.inf,
            },
            code_comparison={
                "E_gust_at_zero_wind": bridge_routh_parseval(0.0, b, output=output)["E_gust_exact"],
                "flutter_margin_pct": 100.0 * max(0.0, 1.0 - U_val / U_cr) if U_cr > 0 else 0.0,
            },
            status=status,
            warnings=warnings,
        )

    elif mode == "tmd":
        comp = tmd_compare_l2_vs_den_hartog(mu_d)
        return SafetyCertificate(
            title="Supertall Tower TMD — Exact L2 Gust-Optimal Tuning vs. Den Hartog (1928)",
            theorem_name="tmd_routh_delta3_exact, tmd_exact_l2_global_optimum, tmd_l2_beats_den_hartog_strictly",
            lean_module="AeroelasticWind.GallopingAndTMD",
            paper_ref="Paper XI (Aeroelastic Wind & TMD)",
            inputs={"mu_d": mu_d},
            guaranteed_bound={
                "f_l2_optimal": comp["f_l2_optimal"],
                "zeta2_l2_optimal": comp["zeta2_l2_optimal"],
                "E_l2_optimal": comp["E_l2_optimal"],
            },
            code_comparison={
                "f_den_hartog_1928": comp["f_den_hartog"],
                "zeta2_den_hartog_1928": comp["zeta2_den_hartog"],
                "E_den_hartog_1928": comp["E_den_hartog"],
                "l2_gust_gain_over_den_hartog_pct": comp["gain_l2_over_den_hartog_pct"],
                "damper_damping_reduction_pct": comp["damping_reduction_pct"],
            },
            status="CERTIFIED_BOUND",
        )

    elif mode == "friction_tmd":
        if mu_friction < 0.0 or zeta_eff < 0.0:
            raise ValueError("mu_friction and zeta_eff must be non-negative")
        E_additive = 4.0 * zeta_eff + 4.0 * mu_friction
        return SafetyCertificate(
            title="Lockout-Free Friction-TMD — Exact Additive Viscous + Polar Floor",
            theorem_name="friction_tmd_wind_gust_lower_bound, friction_tmd_zero_damping_floor",
            lean_module="AeroelasticWind.GallopingAndTMD",
            paper_ref="Paper XI (Aeroelastic Wind & Friction TMD)",
            inputs={"zeta_eff": zeta_eff, "mu_friction": mu_friction},
            guaranteed_bound={
                "E_viscous_part": 4.0 * zeta_eff,
                "E_friction_polar_part": 4.0 * mu_friction,
                "E_additive_lower_bound": E_additive,
            },
            code_comparison={
                "bare_viscous_floor": 4.0 * zeta_eff,
                "nonzero_at_zero_viscous_damping": mu_friction > 0.0,
            },
            status="CERTIFIED_BOUND",
        )

    raise ValueError(f"Unknown wind mode '{mode}'; choose 'bridge', 'tmd', or 'friction_tmd'")


# =============================================================================
# PAPER XII: CROWD-INDUCED LATERAL LOCK-IN (CrowdLockIn)
# =============================================================================

def certify_crowd(
    *,
    M_kg: float,
    f0_hz: float,
    zeta: float,
    G_N: float = 35.0,
    F_mu_N: float = 0.0,
    kp_Ns_m: float = 300.0,
    phi_sq_mean: float = 1.0,
    N_crowd: Optional[int] = None,
) -> SafetyCertificate:
    """Evaluate Paper XII crowd friction deadband, Dallard threshold, and synchronous ceiling."""
    if M_kg <= 0.0 or f0_hz <= 0.0 or zeta <= 0.0 or G_N <= 0.0:
        raise ValueError("M_kg, f0_hz, zeta, and G_N must be positive")
    if F_mu_N < 0.0 or kp_Ns_m <= 0.0 or phi_sq_mean <= 0.0:
        raise ValueError("Invalid friction or Dallard coupling parameters")

    omega0 = 2.0 * PI * f0_hz
    N_dead = int(math.floor(F_mu_N / G_N))
    N_c_dallard = (2.0 * zeta * M_kg * omega0) / (phi_sq_mean * kp_Ns_m)

    bound_dict: Dict[str, Any] = {
        "omega0_rad_s": omega0,
        "N_deadband_zero_motion": N_dead,
        "N_c_dallard_threshold": N_c_dallard,
    }
    code_comp: Dict[str, Any] = {}
    warnings: List[str] = []
    status = "CERTIFIED_BOUND"

    if N_crowd is not None:
        if N_crowd < 0:
            raise ValueError("N_crowd must be non-negative")
        A_harm = (N_crowd * G_N) / (2.0 * zeta * M_kg * (omega0 ** 2))
        F_net = max(N_crowd * G_N - F_mu_N, 0.0)
        A_sync_ceil = (2.0 * F_net) / (PI * zeta * M_kg * (omega0 ** 2))
        bound_dict["A_max_sync_ceiling_m"] = A_sync_ceil
        code_comp["A_harmonic_no_friction_m"] = A_harm
        if N_crowd <= N_dead:
            status = "CERTIFIED_ZERO_MOTION_DEADBAND"
        elif N_crowd < N_c_dallard:
            status = "CERTIFIED_NON_LOCKIN_DALLARD"
        else:
            status = "WARNING_ABOVE_DALLARD_LOCKIN_THRESHOLD"
            warnings.append(
                f"Crowd N={N_crowd} >= Dallard critical crowd N_c={N_c_dallard:.1f} "
                f"(sync amplitude ceiling with friction: {A_sync_ceil*1000:.2f} mm)."
            )

    inputs_dict: Dict[str, Any] = {
        "M_kg": M_kg,
        "f0_hz": f0_hz,
        "zeta": zeta,
        "G_pedestrian_N": G_N,
        "F_mu_friction_N": F_mu_N,
        "kp_dallard_Ns_m": kp_Ns_m,
        "phi_sq_mean": phi_sq_mean,
    }
    if N_crowd is not None:
        inputs_dict["N_crowd"] = N_crowd

    return SafetyCertificate(
        title="Crowd-Induced Lateral Lock-In — Friction Deadband & Dallard Threshold",
        theorem_name=(
            "friction_deadband_crowd_threshold, finite_N_critical_crowd_threshold, "
            "friction_sync_amplitude_reduction"
        ),
        lean_module="CrowdLockIn.FrictionQuenching / FiniteNLockIn",
        paper_ref="Paper XII (Crowd Lock-In & Stadium Resonance)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XIII: FATIGUE SAFE-LIFE ENVELOPE & MINER BREAKDOWN (FatigueFracture)
# =============================================================================

def miner_two_level_d_min(q: float) -> float:
    """Exact High-Low global minimum ``D_min(q) = 1 - (1 - q) * q^(q/(1 - q))`` for ``q in (0, 1)``."""
    if not (0.0 < q < 1.0):
        raise ValueError(f"Exponent ratio q must lie in (0, 1), got {q}")
    return 1.0 - (1.0 - q) * (q ** (q / (1.0 - q)))


def certify_fatigue(
    *,
    sigma_max: float,
    E_l2: float,
    A_sn: float,
    m: float = 3.0,
    N_cycles: Optional[int] = None,
    q_miner: Optional[float] = None,
    S_knee: Optional[float] = None,
    m2: Optional[float] = None,
) -> SafetyCertificate:
    """Evaluate Paper XIII Basquin 2D ``(sigma_max, E)`` safe-life envelope & Miner ``D_min(q)``."""
    if sigma_max < 0.0 or E_l2 < 0.0 or A_sn <= 0.0 or m < 2.0:
        raise ValueError("Require sigma_max >= 0, E_l2 >= 0, A_sn > 0, and m >= 2")

    if S_knee is not None and m2 is not None:
        A2 = A_sn * (S_knee ** (m2 - m))
        D_env = ((sigma_max ** (m2 - 2.0)) * E_l2 / A2) if sigma_max <= S_knee else ((sigma_max ** (m - 2.0)) * E_l2 / A_sn)
    else:
        D_env = (sigma_max ** (m - 2.0)) * E_l2 / A_sn

    bound_dict: Dict[str, Any] = {
        "D_max_safe_life_envelope": D_env,
        "certified_safe_life_D_lt_1": D_env < 1.0,
    }
    code_comp: Dict[str, Any] = {}
    warnings: List[str] = []

    if N_cycles is not None and N_cycles > 0:
        sigma_rms = math.sqrt(E_l2 / N_cycles)
        D_rms = N_cycles * (sigma_rms ** m) / A_sn
        D_rayleigh = math.gamma(1.0 + 0.5 * m) * D_rms
        crest = sigma_max / sigma_rms if sigma_rms > 0.0 else 0.0
        amp_factor = crest ** (m - 2.0) if sigma_rms > 0.0 else 1.0
        code_comp.update(
            {
                "sigma_rms": sigma_rms,
                "crest_factor": crest,
                "D_rms_constant_amp": D_rms,
                "D_rayleigh_gaussian": D_rayleigh,
                "crest_amplification_D_env_over_D_rms": amp_factor,
            }
        )
        if D_rayleigh < 1.0 <= D_env:
            warnings.append(
                f"CREST-FACTOR BREAKDOWN: Gaussian/Rayleigh predicts safe (D={D_rayleigh:.3f} < 1), "
                f"but exact 2D (sigma_max, E) worst-case damage reaches D_env={D_env:.3f} >= 1!"
            )

    if q_miner is not None:
        d_min = miner_two_level_d_min(q_miner)
        d_max_dual = 2.0 - d_min
        bound_dict["miner_D_min_high_low"] = d_min
        bound_dict["miner_D_max_low_high_dual"] = d_max_dual
        code_comp["miner_rule_claimed_sum"] = 1.0
        warnings.append(
            f"MINER RULE UNSAFE UNDER HIGH-LOW SEQUENCE (q={q_miner:g}): "
            f"exact failure sum drops to D_min(q)={d_min:.4f} < 1.0 (dual Low-High D_max={d_max_dual:.4f})."
        )

    status = "CERTIFIED_SAFE_LIFE" if D_env < 1.0 else "EXCEEDS_SAFE_LIFE_ENVELOPE"

    inputs_dict: Dict[str, Any] = {
        "sigma_max": sigma_max,
        "E_l2_stress_energy": E_l2,
        "A_sn": A_sn,
        "m_basquin": m,
    }
    if N_cycles is not None:
        inputs_dict["N_cycles"] = N_cycles
    if q_miner is not None:
        inputs_dict["q_miner"] = q_miner

    theorems = "basquin_pga_energy_exact_bound, crest_factor_exact_amplification"
    if q_miner is not None:
        theorems += ", miner_failure_exact_minimum, miner_failure_exact_maximum_and_duality"

    return SafetyCertificate(
        title="Metallic Fatigue & Fracture — Exact 2D (sigma_max, E) Envelope & Miner Bound",
        theorem_name=theorems,
        lean_module="FatigueFracture.BasquinCrestBreakdown / ParisWheelerSequence",
        paper_ref="Paper XIII (Fatigue & Fracture)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XIV: STRUCTURAL FIRE & COOLING-PHASE COLLAPSE PARADOX (StructuralFire)
# =============================================================================

def certify_fire(
    *,
    L_m: float,
    kb0_N_m: float,
    rho_restraint: float,
    N_E0_N: Optional[float] = None,
    T_max_C: float = 700.0,
    T0_C: float = 20.0,
    alpha_T: float = 1.4e-5,
    delta_lock_m: Optional[float] = None,
    N_conn0_N: Optional[float] = None,
    delta_conn_cap_m: float = 0.0,
) -> SafetyCertificate:
    """Evaluate Paper XIV restrained thermal buckling & cooling-phase tension surge."""
    if L_m <= 0.0 or kb0_N_m <= 0.0 or rho_restraint < 0.0:
        raise ValueError("Require L_m > 0, kb0_N_m > 0, and rho_restraint >= 0")

    ka = rho_restraint * kb0_N_m

    def k_eff(T: float) -> float:
        kb = ec3_k_E(T) * kb0_N_m
        if ka == 0.0 or kb == 0.0:
            return 0.0
        return (ka * kb) / (ka + kb)

    keff_T0 = k_eff(T0_C)
    keff_Tmax = k_eff(T_max_C)
    delta_th_max = alpha_T * (T_max_C - T0_C) * L_m

    # Restrained thermal buckling temperature T_cr (solving k_eff(T) * alpha_T*(T - T0)*L = k_E(T)*N_E0)
    T_cr_buckling: Optional[float] = None
    if N_E0_N is not None and N_E0_N > 0.0 and ka > 0.0:
        def resid(T: float) -> float:
            # Cancellation form: ka * kb0 * alpha_T * (T - T0) * L - N_E0 * (ka + k_E(T) * kb0) = 0
            return ka * kb0_N_m * alpha_T * (T - T0_C) * L_m - N_E0_N * (ka + ec3_k_E(T) * kb0_N_m)

        if resid(T0_C) < 0.0 < resid(1199.0):
            T_cr_buckling = _bisect(resid, T0_C, 1199.0, tol=1e-9)

    # Cooling-phase tension surge back to T0_C
    d_lock = delta_lock_m if delta_lock_m is not None else delta_th_max
    N_cool_T0 = keff_T0 * max(0.0, d_lock - delta_conn_cap_m)
    N_cool_const_stiff = keff_Tmax * max(0.0, d_lock - delta_conn_cap_m)
    stiffness_regain_excess = (keff_T0 - keff_Tmax) * max(0.0, d_lock - delta_conn_cap_m)
    snap_energy_J = (N_cool_T0 ** 2) / (2.0 * ka) if ka > 0.0 else 0.0

    warnings: List[str] = []
    status = "CERTIFIED_BOUND"
    cooling_survives: Optional[bool] = None
    ka_safe_max: Optional[float] = None
    if N_conn0_N is not None:
        if keff_T0 == 0.0:
            cooling_survives = True
        else:
            cooling_survives = (N_conn0_N / keff_T0 + delta_conn_cap_m) >= d_lock
        if kb0_N_m * d_lock > N_conn0_N:
            ka_safe_max = kb0_N_m * N_conn0_N / (kb0_N_m * d_lock - N_conn0_N)
        else:
            ka_safe_max = math.inf
        if cooling_survives:
            status = "CERTIFIED_COOLING_SURVIVAL"
        else:
            status = "WARNING_COOLING_PHASE_FRACTURE"
            warnings.append(
                f"COOLING-PHASE COLLAPSE PARADOX: Ambient cooling tension N_cool(T0)={N_cool_T0/1e3:.1f} kN "
                f"exceeds connection capacity N_conn0={N_conn0_N/1e3:.1f} kN! "
                f"(Stiffness-regain excess alone adds {stiffness_regain_excess/1e3:.1f} kN.)"
            )

    bound_dict: Dict[str, Any] = {
        "k_eff_T0_N_m": keff_T0,
        "k_eff_Tmax_N_m": keff_Tmax,
        "thermal_expansion_max_m": delta_th_max,
        "delta_lock_m": d_lock,
        "N_cool_T0_N": N_cool_T0,
        "stiffness_regain_excess_N": stiffness_regain_excess,
        "snap_strain_energy_J": snap_energy_J,
        "snap_recoil_DAF_exact": 2.0,
    }
    if T_cr_buckling is not None:
        bound_dict["T_cr_restrained_buckling_C"] = T_cr_buckling
    if cooling_survives is not None:
        bound_dict["certified_cooling_survival"] = cooling_survives
        bound_dict["ka_safe_restraint_threshold_N_m"] = ka_safe_max

    return SafetyCertificate(
        title="Structural Fire — Restrained Thermal Buckling & Cooling-Phase Tension Surge",
        theorem_name=(
            "restrained_thermal_buckling_cancellation, cooling_tension_exact_formula, "
            "cooling_tension_stiffness_amplification, certified_ductile_connection_survival"
        ),
        lean_module="StructuralFire.ThermalBuckling / CoolingCollapseParadox",
        paper_ref="Paper XIV (Structural Fire & Cooling Collapse)",
        inputs={
            "L_m": L_m,
            "kb0_N_m": kb0_N_m,
            "rho_restraint": rho_restraint,
            "T_max_C": T_max_C,
            "T0_C": T0_C,
            "alpha_T": alpha_T,
            "N_E0_N": N_E0_N,
            "N_conn0_N": N_conn0_N,
            "delta_conn_cap_m": delta_conn_cap_m,
        },
        guaranteed_bound=bound_dict,
        code_comparison={
            "constant_stiffness_cooling_tension_N": N_cool_const_stiff,
            "stiffness_regain_amplification_ratio": (
                N_cool_T0 / N_cool_const_stiff if N_cool_const_stiff > 0.0 else 1.0
            ),
        },
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XV: UNILATERAL CABLE SLACKENING & RUPTURE (TensegrityCables)
# =============================================================================

def certify_cable(
    *,
    Delta: float,
    delta_0: float,
    zeta: float,
) -> SafetyCertificate:
    """Evaluate Paper 13 unilateral prestressed cable slackening & rupture barriers.

    Proves linear taut-cable analysis ``E_lin = 4*zeta*Delta^2`` strictly overestimates:
      1. Unilateral prestressed slackening: ``E_slack = 2*zeta*(Delta^2 + 2*Delta*delta_0 - delta_0^2)``,
         ratio ``2*Delta^2 / (Delta^2 + 2*Delta*delta_0 - delta_0^2) -> 2``.
      2. Opposing-cable rupture: ``E_rup = 2*zeta*(Delta^2 + delta_0^2)``,
         ratio ``2*Delta^2 / (Delta^2 + delta_0^2) -> 2``.
    """
    if Delta <= 0.0 or delta_0 <= 0.0 or zeta <= 0.0:
        raise ValueError("Require Delta > 0, delta_0 > 0, and zeta > 0")

    E_lin = 4.0 * zeta * (Delta ** 2)
    E_onset = 4.0 * zeta * (delta_0 ** 2)
    slackened = Delta > delta_0

    if slackened:
        E_slack = 2.0 * zeta * (Delta * Delta + 2.0 * Delta * delta_0 - delta_0 * delta_0)
        E_rup = 2.0 * zeta * (Delta * Delta + delta_0 * delta_0)
        ratio_slack = (2.0 * Delta * Delta) / (Delta * Delta + 2.0 * Delta * delta_0 - delta_0 * delta_0)
        ratio_rup = (2.0 * Delta * Delta) / (Delta * Delta + delta_0 * delta_0)
    else:
        E_slack = E_lin
        E_rup = E_lin
        ratio_slack = 1.0
        ratio_rup = 1.0

    warnings = []
    if slackened:
        warnings.append(
            f"CABLE SLACKENING ACTIVATED (Delta={Delta:g} > delta_0={delta_0:g}): "
            f"linear taut-cable analysis overestimates true Arias barrier by "
            f"{ratio_slack:.4f}x (slackening) and {ratio_rup:.4f}x (opposing-cable rupture), approaching 2.0x!"
        )

    status = "WARNING_LINEAR_TAUT_UNCONSERVATIVE" if slackened else "CERTIFIED_TAUT_REGIME"

    return SafetyCertificate(
        title="Unilateral Prestressed Cable System — Slackening & Rupture Energy Barrier",
        theorem_name="cable_slackening_viscous_lower_bound, prestressed_cable_linear_vs_slack_ratio",
        lean_module="TensegrityCables.CableSnapBack",
        paper_ref="Paper 13 (Tensegrity & Unilateral Cables)",
        inputs={"Delta": Delta, "delta_0_prestress": delta_0, "zeta": zeta},
        guaranteed_bound={
            "slackening_activated": slackened,
            "E_slackening_onset": E_onset,
            "E_unilateral_slack_exact": E_slack,
            "E_opposing_rupture_exact": E_rup,
            "ratio_linear_over_slack": ratio_slack,
            "ratio_linear_over_rupture": ratio_rup,
        },
        code_comparison={
            "E_linear_taut_cable": E_lin,
            "asymptotic_unconservatism_factor": 2.0,
        },
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XVI: 3D BIAXIAL & TORSIONAL BUILDING DUALITY (BiaxialTorsion)
# =============================================================================

ALPHA_OCTAGON_EXACT = math.sqrt(2.0) - 1.0  # 0.41421356237309515 (100%–41.4% rule)


def certify_biaxial(
    *,
    alpha_rule: float = 0.30,
    rho_cross: float = 0.0,
    eta_x: float = 0.0,
    eta_y: float = 0.0,
    eta_c: float = 0.0,
    N_stories: int = 4,
    zeta: float = 0.05,
    mu_pt: float = 0.0,
) -> SafetyCertificate:
    """Evaluate Paper XVI 3D biaxial yield interaction, ASCE 7 100%-30% breakdown & torsional cliff."""
    if not (0.0 <= alpha_rule <= 1.0):
        raise ValueError("Require 0 <= alpha_rule <= 1")
    if not (-1.0 < rho_cross < 1.0):
        raise ValueError("Require -1 < rho_cross < 1 for SPD compliance correlation")
    if N_stories < 1 or zeta < 0.0 or mu_pt < 0.0:
        raise ValueError("Require N_stories >= 1, zeta >= 0, and mu_pt >= 0")

    contained = alpha_rule >= ALPHA_OCTAGON_EXACT - 1e-15
    protrusion_ratio = 2.0 / ((1.0 + alpha_rule) ** 2)
    arias_deficit = (2.0 * (1.0 + rho_cross)) / (1.0 + alpha_rule * alpha_rule + 2.0 * alpha_rule * rho_cross)
    torsion_cliff = 1.0 / ((1.0 + eta_x * eta_x + eta_y * eta_y) * (1.0 + eta_c * eta_c))
    spine_gain_3d = ((2.0 * N_stories * (2.0 * N_stories + 1.0)) / (3.0 * (N_stories + 1.0))) * (1.0 + eta_c * eta_c)
    pt_isotropic_floor = 8.0 * zeta + 4.0 * mu_pt * math.sqrt(2.0)

    warnings: List[str] = []
    if not contained:
        warnings.append(
            f"ASCE 7 100%-{100.0*alpha_rule:.0f}% RULE UNSAFE: circular yield protrudes {protrusion_ratio:.4f}x "
            f"(exact threshold alpha >= sqrt(2)-1 = 41.42%) and excitation Arias deficit is {arias_deficit:.4f}x!"
        )
    if torsion_cliff < 1.0:
        warnings.append(
            f"TORSIONAL ECCENTRICITY CLIFF: asymmetric plan retains only {100.0*torsion_cliff:.2f}% "
            f"of concentric certified capacity ({100.0*(1.0 - torsion_cliff):.2f}% loss)."
        )

    status = "CERTIFIED_OCTAGON_CONTAINED" if (contained and torsion_cliff == 1.0) else "WARNING_BIAXIAL_TORSIONAL_UNSAFE"

    return SafetyCertificate(
        title="3D Biaxial & Torsional Building Duality — ASCE 7 Breakdown & Spine Cure",
        theorem_name=(
            "exact_inscribed_octagon_threshold_sqrt2_minus_1, asce7_100_30_arias_deficit_200_over_109, "
            "compound_torsional_double_cliff, biaxial_3d_rocking_spine_amplification_ge_N"
        ),
        lean_module="BiaxialTorsion.BiaxialYieldInteraction / TorsionalCoupling / PerimeterSpineCure",
        paper_ref="Paper XVI (3D Biaxial & Torsional Building Duality)",
        inputs={
            "alpha_rule": alpha_rule,
            "rho_cross": rho_cross,
            "eta_x": eta_x,
            "eta_y": eta_y,
            "eta_c": eta_c,
            "N_stories": N_stories,
            "zeta": zeta,
            "mu_pt": mu_pt,
        },
        guaranteed_bound={
            "alpha_octagon_exact_sqrt2_minus_1": ALPHA_OCTAGON_EXACT,
            "circular_yield_contained": contained,
            "octagon_protrusion_ratio": protrusion_ratio,
            "asce_arias_deficit_ratio": arias_deficit,
            "torsional_double_cliff_retention": torsion_cliff,
            "torsional_capacity_loss_pct": 100.0 * (1.0 - torsion_cliff),
            "balanced_3d_spine_amplification": spine_gain_3d,
            "pt_spine_isotropic_floor_unit_E": pt_isotropic_floor,
        },
        code_comparison={
            "asce7_100_30_protrusion_200_169": 200.0 / 169.0,
            "asce7_100_30_arias_deficit_200_109": 200.0 / 109.0,
            "recommended_min_combination_pct": 100.0 * ALPHA_OCTAGON_EXACT,
        },
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER XVIII: STOCHASTIC COLLAPSE FRAGILITY & ASCE 7 RISK (StochasticFragility)
# =============================================================================

def chernoff_rate_function(r: float) -> float:
    """Exact chi-square Cramér-Chernoff rate function ``Phi(r) = r - 1 - ln(r)`` for ``r > 0``."""
    if r <= 0.0:
        raise ValueError("Safety ratio r must be strictly positive")
    return r - 1.0 - math.log(r)


def certify_risk(
    *,
    B_star: float,
    mu_E: float,
    N_eff: float,
    lambda_0: float = 1.0 / 475.0,
    theta_xp1: float = 0.0,
    target_p50: float = 0.01,
) -> SafetyCertificate:
    """Evaluate Paper 9 + Junction H non-asymptotic collapse probability & 50-yr ASCE 7 risk."""
    if B_star <= 0.0 or mu_E <= 0.0 or N_eff < 1.0:
        raise ValueError("Require B_star > 0, mu_E > 0, and N_eff >= 1")
    if lambda_0 <= 0.0 or not (0.0 < target_p50 < 1.0):
        raise ValueError("Require lambda_0 > 0 and 0 < target_p50 < 1")
    if not (0.0 <= theta_xp1 < 1.0):
        raise ValueError("Require 0 <= theta_xp1 < 1")

    r0 = B_star / mu_E
    B_after = ((1.0 - theta_xp1) ** 2) * B_star
    r_after = B_after / mu_E

    p_undamaged = math.exp(-0.5 * N_eff * chernoff_rate_function(r0)) if r0 > 1.0 else 1.0
    p_after = math.exp(-0.5 * N_eff * chernoff_rate_function(r_after)) if r_after > 1.0 else 1.0
    lam_col = lambda_0 * p_after
    p50_ub = 1.0 - math.exp(-50.0 * lam_col)

    lam_target = -math.log(1.0 - target_p50) / 50.0
    if lambda_0 > lam_target:
        kappa = (2.0 / N_eff) * math.log(lambda_0 / lam_target)
        r_req = 1.0 + kappa + math.sqrt(kappa * kappa + 2.0 * kappa)
        B_min_req = mu_E * r_req
    else:
        kappa = 0.0
        r_req = 1.0
        B_min_req = mu_E

    flip_thresh = (1.0 - 1.0 / math.sqrt(r0)) if r0 > 1.0 else 0.0
    inflation = (p_after / p_undamaged) if p_undamaged > 0.0 else math.inf

    warnings: List[str] = []
    if r_after <= 1.0:
        warnings.append(
            f"SUPERCRITICAL REGIME (r_after={r_after:.3f} <= 1.0): mean excitation energy mu_E={mu_E:g} "
            f"exceeds certified barrier B_after={B_after:g}; sub-Gaussian tail guarantee is lost!"
        )
    elif p50_ub > target_p50:
        warnings.append(
            f"EXCEEDS 50-YR RISK TARGET: certified P_50 <= {100.0*p50_ub:.3f}% > target {100.0*target_p50:.2f}% "
            f"(required deterministic barrier B*_min = {B_min_req:.4g})."
        )
    if theta_xp1 > 0.0:
        warnings.append(
            f"JUNCTION H AFTERSHOCK RISK INFLATION (theta*xp1={theta_xp1:.3f}, flip at {flip_thresh:.3f}): "
            f"certified collapse probability inflated by {inflation:.3g}x."
        )

    if r_after <= 1.0:
        status = "UNSAFE_SUPERCRITICAL_REGIME"
    elif p50_ub <= target_p50:
        status = "CERTIFIED_ASCE7_COMPLIANT"
    else:
        status = "EXCEEDS_RISK_TARGET"

    return SafetyCertificate(
        title="Certified Stochastic Collapse Risk — Sub-Gaussian Spectral-Bandwidth Envelope",
        theorem_name=(
            "broadband_collapse_probability_upper_bound, certified_annual_collapse_rate_bound, "
            "fifty_year_collapse_risk_bound, asce7_fifty_year_sufficient_barrier, "
            "pdelta_aftershock_to_stochastic_fragility_law"
        ),
        lean_module="StochasticFragility.SpectralBandwidth / AnnualRiskAndCodes",
        paper_ref="Paper 9 (Certified Probabilistic Collapse Risk Above B*)",
        inputs={
            "B_star": B_star,
            "mu_E": mu_E,
            "N_eff": N_eff,
            "lambda_0_annual": lambda_0,
            "theta_xp1": theta_xp1,
            "target_p50": target_p50,
        },
        guaranteed_bound={
            "safety_ratio_r0": r0,
            "B_after_junction_E": B_after,
            "safety_ratio_r_after": r_after,
            "p_collapse_ub_undamaged": p_undamaged,
            "p_collapse_ub_certified": p_after,
            "annual_collapse_rate_ub": lam_col,
            "p50_collapse_ub": p50_ub,
            "certified_meets_p50_target": p50_ub <= target_p50 and r_after > 1.0,
            "B_min_sufficient_for_p50_target": B_min_req,
            "aftershock_flip_threshold_delta_crit": flip_thresh,
            "aftershock_risk_inflation_factor": inflation,
        },
        code_comparison={
            "asce7_cat_II_target_p50": 0.01,
            "asce7_cat_IV_target_p50": 0.001,
            "sub_barrier_exact_fragility": 0.0,
        },
        status=status,
        warnings=warnings,
    )
