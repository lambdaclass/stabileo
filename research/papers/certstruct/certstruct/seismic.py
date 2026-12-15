"""Certified analytical seismic safety evaluators (Papers II–VI & SafeZones).

All formulas are implemented using Python 3 standard library only (zero
third-party dependencies) and match the Lean 4 theorems in:
  - Paper 6  (RockingOverturning)
  - Paper 7 (FrictionIsolator)
  - Paper IV  (HystereticSeismic) & SafeZones
  - Paper V   (MDOFSeismic)
  - Paper VI  (CyclicCollapse)
"""

from __future__ import annotations

import math
from typing import Any, Callable, Dict, Optional, Tuple

from .certificates import SafetyCertificate

PI = math.pi
G_STD = 9.80665
G_NOM = 9.81

# Paper 6 exact weak-loss constant (verified to 12+ digits via Richardson extrapolation)
C_LIM_ROCKING = 5.503022588722534
QUARTIC_PREFACTOR_ROCKING = 0.75 * PI * C_LIM_ROCKING  # 12.96619150295205
R_CRIT_ROCKING = 0.5

# Paper 7 exact constants
MU_C_ISOLATOR = 0.3731513993546307
C1_WEAK_FRICTION = 16.0 / PI  # 5.092958178940651
C2_WEAK_FRICTION = (32.0 / (PI ** 2)) * (
    math.acos(PI / 4.0) - (PI / 4.0) * math.sqrt(1.0 - (PI / 4.0) ** 2)
)  # 0.5878344008876925
T1_INF_ISOLATOR = PI - math.asin(PI / 4.0)  # 2.2382535428232804

# Paper IV exact ratcheting constant
C_RATCHET_EXACT = 4.0 * (1.0 + math.sqrt(2.0)) / PI  # 3.0738721772653783
C_CYCLE_EXACT = 8.0 * (1.0 + math.sqrt(2.0)) / PI    # 6.147744354530757


# =============================================================================
# Internal Pure-Stdlib Root-Finding & 1D Optimization Primitives
# =============================================================================

def _bisect(
    fn: Callable[[float], float],
    a: float,
    b: float,
    tol: float = 1e-15,
    max_iter: int = 200,
) -> float:
    fa = fn(a)
    fb = fn(b)
    if abs(fa) <= tol:
        return a
    if abs(fb) <= tol:
        return b
    if fa * fb > 0.0:
        raise ValueError(f"Root not bracketed on [{a}, {b}]: f(a)={fa}, f(b)={fb}")
    for _ in range(max_iter):
        mid = 0.5 * (a + b)
        if b - a <= tol:
            return mid
        fm = fn(mid)
        if abs(fm) <= tol:
            return mid
        if fa * fm <= 0.0:
            b, fb = mid, fm
        else:
            a, fa = mid, fm
    return 0.5 * (a + b)


def _golden_section_max(
    fn: Callable[[float], float],
    a: float,
    b: float,
    tol: float = 1e-12,
    max_iter: int = 120,
) -> Tuple[float, float]:
    """Pure-stdlib golden-section maximization on unimodal [a, b]."""
    invphi = (math.sqrt(5.0) - 1.0) / 2.0
    invphi2 = (3.0 - math.sqrt(5.0)) / 2.0
    c = a + invphi2 * (b - a)
    d = a + invphi * (b - a)
    fc = fn(c)
    fd = fn(d)
    for _ in range(max_iter):
        if abs(b - a) <= tol:
            break
        if fc < fd:
            a = c
            c = d
            fc = fd
            d = a + invphi * (b - a)
            fd = fn(d)
        else:
            b = d
            d = c
            fd = fc
            c = a + invphi2 * (b - a)
            fc = fn(c)
    x_best = 0.5 * (a + b)
    return x_best, fn(x_best)


# =============================================================================
# PAPER II: ROCKING BLOCK OVERTURNING (RockingOverturning)
# =============================================================================

def rocking_k_phys(r: float) -> float:
    """Sharp physical-speed linear storage slope ``k_phys(r)`` (Theorem 6a)."""
    if not (0.0 < r < 1.0):
        raise ValueError(f"Restitution r must lie in (0, 1), got {r}")
    r0 = math.sqrt(2.0) - 1.0
    if r <= r0:
        return 4.0 * r0 / r
    return 8.0 * (1.0 - r) / (1.0 + r * r)


def rocking_linear_floor(r: float) -> float:
    """Global linear-storage dimensionless floor ``clipped_linear_floor(k_phys(r))``."""
    k = rocking_k_phys(r)
    return k - (k * k) / 8.0 if k <= 4.0 else 2.0


def rocking_zero_impact_pareto(M: float) -> float:
    """Exact 0-impact PGA–Arias Pareto frontier ``E_0(M)`` (Theorem 1c).

    Args:
        M: Dimensionless peak acceleration ratio ``PGA / (g * tan(alpha))`` (or ``PGA / (g * alpha)``
           in the slender limit).

    Returns:
        Minimum dimensionless ``L^2`` energy ``E_0(M)`` (+inf if ``M <= 1``).
    """
    if M <= 1.0:
        return math.inf
    if M < 2.0:
        return (M * M) * (0.5 + math.log(M / (2.0 * (M - 1.0))))
    return 2.0


def certify_rocking(
    *,
    b_half: Optional[float] = None,
    h_half: Optional[float] = None,
    alpha_rad: Optional[float] = None,
    p_rad_s: Optional[float] = None,
    r: Optional[float] = None,
    pga_g: Optional[float] = None,
    arias_demand_mps: Optional[float] = None,
    g: float = G_NOM,
) -> SafetyCertificate:
    """Evaluate Paper 6 machine-checked rocking-block overturning bounds.

    Provide either rectangular block half-dimensions ``(b_half, h_half)`` [m]
    OR direct Housner parameters ``(alpha_rad, p_rad_s, r)``.

    Args:
        b_half: Half-width ``b`` [m] of rectangular rocking block.
        h_half: Half-height ``h`` [m] of rectangular rocking block.
        alpha_rad: Slenderness angle ``alpha`` [rad].
        p_rad_s: Frequency parameter ``p = sqrt(3g / (4R))`` [rad/s].
        r: Velocity coefficient of restitution ``r in (0, 1)``. If omitted and
           ``alpha_rad`` is known, defaults to Housner slender value ``1 - 1.5*sin^2(alpha)``.
        pga_g: Optional peak ground acceleration [g] for 2D (PGA, Arias) Pareto check.
        arias_demand_mps: Optional earthquake Arias intensity demand [m/s].
        g: Gravitational acceleration [m/s^2] (default 9.81 matching Paper 6).
    """
    if b_half is not None and h_half is not None:
        if b_half <= 0.0 or h_half <= 0.0:
            raise ValueError("b_half and h_half must be positive")
        R_rad = math.hypot(b_half, h_half)
        alpha = math.atan2(b_half, h_half)
        p = math.sqrt(3.0 * g / (4.0 * R_rad))
        if r is None:
            r_val = 1.0 - 1.5 * (math.sin(alpha) ** 2)
        else:
            r_val = r
    else:
        if alpha_rad is None or p_rad_s is None:
            raise ValueError("Provide either (b_half, h_half) or (alpha_rad, p_rad_s)")
        if alpha_rad <= 0.0 or p_rad_s <= 0.0:
            raise ValueError("alpha_rad and p_rad_s must be positive")
        alpha = alpha_rad
        p = p_rad_s
        r_val = (1.0 - 1.5 * (math.sin(alpha) ** 2)) if r is None else r

    if not (0.0 < r_val < 1.0):
        raise ValueError(f"Restitution r must lie in (0, 1), got {r_val}")

    scale_IA = (PI * g * (alpha ** 2)) / (2.0 * p)
    IA_0_impact = (PI * g * (alpha ** 2)) / p  # = scale_IA * 2.0

    k_p = rocking_k_phys(r_val)
    E_lin = rocking_linear_floor(r_val)
    below_rc = r_val <= R_CRIT_ROCKING
    E_cert_lb = 2.0 if below_rc else E_lin
    IA_lin_cert = scale_IA * E_lin
    IA_cert_lb = scale_IA * E_cert_lb

    # Weak-loss quartic scaling asymptote
    E_weak_loss_asymp = C_LIM_ROCKING * (1.0 - r_val)
    IA_weak_loss_asymp = scale_IA * E_weak_loss_asymp
    IA_quartic_slender = (QUARTIC_PREFACTOR_ROCKING * g * (alpha ** 4)) / (2.0 * p)
    # Wait: check exact identity:
    # scale_IA * C_lim * (3/2) * alpha^2 = (pi*g*alpha^2/(2p)) * C_lim * (3/2)*alpha^2
    # = (3*pi*C_lim/4) * g * alpha^4 / p!
    IA_quartic_slender = (QUARTIC_PREFACTOR_ROCKING * g * (alpha ** 4)) / p

    # Optional 0-impact PGA-Arias Pareto frontier
    pga_uplift_g = math.tan(alpha)
    E0_pareto: Optional[float] = None
    IA_0_pareto: Optional[float] = None
    M_ratio: Optional[float] = None
    if pga_g is not None:
        if pga_g < 0.0:
            raise ValueError("pga_g must be non-negative")
        M_ratio = pga_g / pga_uplift_g
        E0_pareto = rocking_zero_impact_pareto(M_ratio)
        IA_0_pareto = math.inf if math.isinf(E0_pareto) else scale_IA * E0_pareto

    regime = (
        "0-impact globally optimal (r <= r_c = 1/2)"
        if below_rc
        else "Multi-impact resonant overturning lowers floor (r > r_c = 1/2)"
    )

    warnings = []
    if not below_rc:
        warnings.append(
            f"Restitution r={r_val:.4f} > r_c=0.5: multi-impact rocking strictly beats "
            f"the 0-impact floor I_A,0*={IA_0_impact:.4g} m/s (weak-loss asymptote ~ {IA_weak_loss_asymp:.4g} m/s)."
        )

    status = "CERTIFIED_BOUND"
    if arias_demand_mps is not None:
        effective_floor = IA_cert_lb
        if IA_0_pareto is not None and below_rc:
            effective_floor = max(effective_floor, IA_0_pareto)
        if pga_g is not None and pga_g <= pga_uplift_g:
            status = "CERTIFIED_SAFE_NO_UPLIFT"
        elif arias_demand_mps < effective_floor:
            status = "CERTIFIED_SAFE"
        else:
            status = "EXCEEDS_CERTIFIED_SAFE_ZONE"
            warnings.append(
                f"Demand I_A={arias_demand_mps:.4g} m/s >= certified lower bound {effective_floor:.4g} m/s."
            )

    inputs_dict: Dict[str, Any] = {
        "alpha_rad": alpha,
        "p_rad_s": p,
        "r": r_val,
        "g_m_s2": g,
    }
    if b_half is not None and h_half is not None:
        inputs_dict["b_half_m"] = b_half
        inputs_dict["h_half_m"] = h_half
    if pga_g is not None:
        inputs_dict["pga_g"] = pga_g
    if arias_demand_mps is not None:
        inputs_dict["arias_demand_mps"] = arias_demand_mps

    bound_dict: Dict[str, Any] = {
        "regime": regime,
        "r_c_threshold": R_CRIT_ROCKING,
        "below_r_c": below_rc,
        "E_0_impact_exact": 2.0,
        "IA_0_impact_mps": IA_0_impact,
        "k_phys": k_p,
        "E_linear_floor": E_lin,
        "E_certified_lower_bound": E_cert_lb,
        "IA_linear_certified_mps": IA_lin_cert,
        "IA_certified_lower_bound_mps": IA_cert_lb,
        "C_lim_weak_loss": C_LIM_ROCKING,
        "E_weak_loss_asymp": E_weak_loss_asymp,
        "IA_weak_loss_asymp_mps": IA_weak_loss_asymp,
        "IA_quartic_slender_mps": IA_quartic_slender,
        "pga_uplift_g": pga_uplift_g,
    }
    if M_ratio is not None:
        bound_dict["pga_ratio_M"] = M_ratio
        bound_dict["E_0_pareto_M"] = E0_pareto
        bound_dict["IA_0_pareto_mps"] = IA_0_pareto

    code_comp = {
        "housner_0_impact_IA_mps": IA_0_impact,
        "reduction_factor_0impact_over_asymp": (
            IA_0_impact / IA_weak_loss_asymp if IA_weak_loss_asymp > 0 else math.inf
        ),
        "housner_rect_pulse_over_opt": 2.455407591702297 / 2.0,
        "housner_half_sine_over_opt": 2.5294119729221216 / 2.0,
    }

    return SafetyCertificate(
        title="Rocking Block Overturning — Exact Arias Intensity Floor & Phase Transition",
        theorem_name=(
            "zero_impact_finite_time_floor, zero_impact_pga_arias_bound, "
            "linear_certificate_global_floor, weak_loss_tendsto_C_lim, quartic_slenderness_scaling"
        ),
        lean_module="RockingOverturning.Core / Certificates / WeakLossAsymptotics",
        paper_ref="Paper 6 (Rocking Overturning)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER III: COULOMB FRICTION-PENDULUM BASE ISOLATOR (FrictionIsolator)
# =============================================================================

def sinc_inv(r: float) -> float:
    """Unique root ``T in (0, pi)`` of ``sin(T) / T = r`` for ``r in (0, 1)``."""
    if r <= 0.0:
        return PI
    if r >= 1.0:
        return 0.0
    return _bisect(lambda T: math.sin(T) / T - r, 1e-13, PI)


T_STICK_ISOLATOR = sinc_inv(0.5)  # 1.8954942670339832


def isolator_Phi_K(T: float, K: int) -> float:
    return (PI * K + T) / math.sin(T) - (2 * K + 1)


def isolator_Psi_K(T: float, K: int) -> float:
    s = math.sin(T)
    return 2.0 * (PI * K + T - s * math.cos(T)) / (s * s)


def isolator_E0(mu: float) -> float:
    """Exact 0-reversal minimum dimensionless Arias energy ``E_0(mu)`` (Theorem `E0_exact_formula`)."""
    if mu < 0.0:
        raise ValueError(f"mu must be non-negative, got {mu}")
    if mu == 0.0:
        return 2.0 / PI
    T0 = sinc_inv(mu / (1.0 + mu))
    return 2.0 * (1.0 + mu) * (1.0 + mu - mu * math.cos(T0)) / T0


def isolator_EK(mu: float, K: int) -> Tuple[float, float, float]:
    """Exact K-reversal parametric minimum ``(E_K(mu), a1_star, T1)`` (Theorem `EK_exact_parametric`)."""
    if mu <= 0.0:
        raise ValueError(f"mu must be positive, got {mu}")
    if K < 0:
        raise ValueError(f"K must be non-negative, got {K}")
    if K == 0:
        T0 = sinc_inv(mu / (1.0 + mu))
        return isolator_E0(mu), 1.0, T0
    mu_max = 1.0 / isolator_Phi_K(T_STICK_ISOLATOR, K)
    if mu <= mu_max:
        T1 = _bisect(
            lambda T: 1.0 / isolator_Phi_K(T, K) - mu,
            T_STICK_ISOLATOR,
            PI - 1e-14,
        )
        E = mu * mu * isolator_Psi_K(T1, K)
        a1 = mu * (T1 / math.sin(T1) - 1.0)
        return E, a1, T1
    a1 = mu
    E = mu * mu * isolator_E0(1.0) + (2.0 / (PI * K)) * ((1.0 - mu + 2.0 * K * mu) ** 2)
    return E, a1, T_STICK_ISOLATOR


def isolator_E_star_global(mu: float) -> Tuple[float, int, float, float]:
    """Global minimum ``(E*(mu), K*, a1*, T1*)`` over all ``K >= 0`` (Theorem `global_optimality_all_chains`)."""
    if mu <= 0.0:
        raise ValueError(f"mu must be positive, got {mu}")
    best_E = isolator_E0(mu)
    best_K = 0
    best_a1 = 1.0
    best_T1 = sinc_inv(mu / (1.0 + mu))
    if mu >= MU_C_ISOLATOR + 1e-12:
        return best_E, best_K, best_a1, best_T1
    K_est = max(1, int(round(1.0 / (2.0 * mu))))
    candidates = set(range(1, 10)) | set(range(max(1, K_est - 10), K_est + 11))
    for K in sorted(candidates):
        E, a1, T1 = isolator_EK(mu, K)
        if E < best_E:
            best_E, best_K, best_a1, best_T1 = E, K, a1, T1
    return best_E, best_K, best_a1, best_T1


def certify_isolator(
    *,
    mu: Optional[float] = None,
    R_m: Optional[float] = None,
    mu_f: Optional[float] = None,
    D_m: Optional[float] = None,
    pga_g: Optional[float] = None,
    arias_demand_mps: Optional[float] = None,
    g: float = G_NOM,
) -> SafetyCertificate:
    """Evaluate Paper 7 exact Coulomb Friction-Pendulum base-isolator bounds.

    Provide either physical FPS parameters ``(R_m, mu_f, D_m)`` OR dimensionless ``mu = mu_f * R / D``.
    """
    physical = R_m is not None and mu_f is not None and D_m is not None
    if physical:
        assert R_m is not None and mu_f is not None and D_m is not None
        if R_m <= 0.0 or mu_f <= 0.0 or D_m <= 0.0:
            raise ValueError("R_m, mu_f, and D_m must be positive")
        mu_val = mu_f * R_m / D_m
        omega_n = math.sqrt(g / R_m)
        T_iso = 2.0 * PI / omega_n
        scale_IA = (PI / (2.0 * g)) * (omega_n ** 3) * (D_m ** 2)
    else:
        if mu is None or mu <= 0.0:
            raise ValueError("Provide either (R_m, mu_f, D_m) or positive dimensionless mu")
        mu_val = mu
        omega_n = None
        T_iso = None
        scale_IA = None

    E0 = isolator_E0(mu_val)
    E_star, K_star, a1_star, T1_star = isolator_E_star_global(mu_val)
    E_polar = 4.0 * mu_val
    E_two_term = C1_WEAK_FRICTION * mu_val - C2_WEAK_FRICTION * (mu_val ** 2)
    E_den_hartog = (8.0 / PI) * mu_val
    ratio_dh = E_star / E_den_hartog

    is_monotonic = mu_val >= MU_C_ISOLATOR
    regime = (
        f"Monotonic (K*=0, mu >= mu_c={MU_C_ISOLATOR:.6f})"
        if is_monotonic
        else f"Multi-reversal resonant (K*={K_star}, mu < mu_c={MU_C_ISOLATOR:.6f})"
    )

    warnings = []
    if not is_monotonic:
        savings_pct = 100.0 * (1.0 - E_star / E0)
        warnings.append(
            f"mu={mu_val:.4f} < mu_c={MU_C_ISOLATOR:.6f}: resonant {K_star}-reversal drive "
            f"reduces failure energy by {savings_pct:.2f}% relative to 0-reversal E_0={E0:.6g}."
        )

    E_pga_clip: Optional[float] = None
    IA_pga_clip: Optional[float] = None
    if pga_g is not None and physical:
        assert mu_f is not None and R_m is not None and D_m is not None and scale_IA is not None
        if pga_g <= mu_f:
            E_pga_clip = math.inf
            IA_pga_clip = math.inf
        else:
            M_val = pga_g * R_m / D_m
            E_clip_only = (M_val * M_val) / (M_val - mu_val) if M_val < 2.0 * mu_val else 4.0 * mu_val
            E_pga_clip = max(E_star, E_clip_only)
            IA_pga_clip = scale_IA * E_pga_clip

    status = "CERTIFIED_BOUND"
    if arias_demand_mps is not None and scale_IA is not None:
        IA_opt = scale_IA * E_star
        if pga_g is not None and mu_f is not None and pga_g <= mu_f:
            status = "CERTIFIED_SAFE_STICKING"
        else:
            eff_IA = IA_pga_clip if IA_pga_clip is not None else IA_opt
            if arias_demand_mps < eff_IA:
                status = "CERTIFIED_SAFE"
            else:
                status = "EXCEEDS_CERTIFIED_SAFE_ZONE"
                warnings.append(
                    f"Demand I_A={arias_demand_mps:.4g} m/s >= exact FPS capacity {eff_IA:.4g} m/s."
                )

    inputs_dict: Dict[str, Any] = {"mu_dimless": mu_val}
    if physical:
        inputs_dict.update({"R_m": R_m, "mu_f": mu_f, "D_m": D_m, "T_iso_s": T_iso, "g_m_s2": g})
    if pga_g is not None:
        inputs_dict["pga_g"] = pga_g
    if arias_demand_mps is not None:
        inputs_dict["arias_demand_mps"] = arias_demand_mps

    bound_dict: Dict[str, Any] = {
        "regime": regime,
        "mu_c_threshold": MU_C_ISOLATOR,
        "K_star": K_star,
        "a1_star": a1_star,
        "T1_star_rad": T1_star,
        "E_star_global": E_star,
        "E_0_reversal": E0,
        "E_polar_filippov_lb": E_polar,
        "E_two_term_sandwich": E_two_term,
        "weak_friction_C1": C1_WEAK_FRICTION,
        "weak_friction_C2": C2_WEAK_FRICTION,
    }
    if scale_IA is not None:
        bound_dict["IA_star_mps"] = scale_IA * E_star
        bound_dict["IA_0_reversal_mps"] = scale_IA * E0
        bound_dict["IA_polar_lb_mps"] = scale_IA * E_polar
    if IA_pga_clip is not None:
        bound_dict["E_pga_arias_barrier"] = E_pga_clip
        bound_dict["IA_pga_arias_barrier_mps"] = IA_pga_clip

    code_comp: Dict[str, Any] = {
        "E_den_hartog": E_den_hartog,
        "ratio_true_over_den_hartog": ratio_dh,
        "den_hartog_conservative": True,
        "savings_vs_E0_pct": 100.0 * (1.0 - E_star / E0),
    }
    if scale_IA is not None:
        code_comp["IA_den_hartog_mps"] = scale_IA * E_den_hartog

    return SafetyCertificate(
        title="Coulomb Friction-Pendulum Base Isolator — Exact Global Arias Intensity",
        theorem_name=(
            "E0_exact_formula, EK_exact_parametric, exists_unique_mu_c, "
            "global_optimality_all_chains, polar_universal_lower_bound_4mu, "
            "E_star_two_term_sandwich, den_hartog_factor_of_two"
        ),
        lean_module="FrictionIsolator.HalfCycle / MultiReversal / GlobalOptimality / WeakFriction",
        paper_ref="Paper 7 (Friction Pendulum Isolator)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER IV & SAFE ZONES: HYSTERETIC SDOF BUILDING (HystereticSeismic / SafeZones)
# =============================================================================

def bilinear_viscous_lower_bound(Delta: float, alpha: float, zeta: float) -> float:
    """Exact universal viscous–hardening–P-Delta lower bound (Paper IV Theorem 1a/1b).

    ``8 * zeta * (Delta - 1/2 + (alpha/2) * (Delta - 1)^2)`` for ``Delta >= 1``,
    and ``4 * zeta * Delta^2`` for ``Delta <= 1``.
    """
    if Delta < 0.0:
        raise ValueError("Delta must be non-negative")
    if zeta < 0.0:
        raise ValueError("zeta must be non-negative")
    if Delta <= 1.0:
        return 4.0 * zeta * (Delta ** 2)
    return 8.0 * zeta * (Delta - 0.5 + 0.5 * alpha * ((Delta - 1.0) ** 2))


def undamped_ratcheting_asymptotic(Delta: float, alpha: float) -> float:
    """Exact undamped bilinear ratcheting law ``(4*(1+sqrt(2))/pi) * alpha * (Delta - 1)^2``."""
    if Delta <= 1.0:
        return 0.0
    if alpha <= 0.0:
        return 0.0
    return C_RATCHET_EXACT * alpha * ((Delta - 1.0) ** 2)


def jacobsen_bilinear(Delta: float, alpha: float, zeta: float = 0.0) -> Optional[float]:
    """Exact Jacobsen (1930) / FEMA 440 equivalent-linearization Arias energy.

    Returns ``None`` if P-Delta softening makes ``F_max <= 0`` (collapsed statically).
    """
    if Delta <= 0.0:
        return 0.0
    if Delta <= 1.0:
        return 4.0 * zeta * (Delta ** 2)
    F_max = 1.0 + alpha * (Delta - 1.0)
    if F_max <= 0.0:
        return None
    k_eff = F_max / Delta
    w_eff = math.sqrt(k_eff)
    zeta_hyst = (2.0 / PI) * (1.0 - alpha) * (Delta - 1.0) / (Delta * F_max)
    return 4.0 * (zeta + zeta_hyst) * (w_eff ** 3) * (Delta ** 2)


def pt_flag_polar_barrier(Delta: float, alpha: float, beta: float) -> float:
    """Exact unconditional zero-core PT self-centering polar barrier (Theorem 4b/4c).

    ``2 * beta * sqrt((2 - beta) * Delta + alpha * Delta^2)``.
    """
    if Delta < 0.0 or beta < 0.0 or beta > 2.0:
        raise ValueError("Require Delta >= 0 and 0 <= beta <= 2")
    rad = (2.0 - beta) * Delta + alpha * (Delta ** 2)
    if rad < 0.0:
        raise ValueError("Negative radicand in PT polar barrier")
    return 2.0 * beta * math.sqrt(rad)


def jacobsen_pt_flag(Delta: float, alpha: float, beta: float) -> float:
    """Exact Jacobsen Arias prediction for zero-core PT self-centering flag."""
    return (4.0 / PI) * beta * math.sqrt(Delta + alpha * (Delta ** 2))


def drenick_finite_duration_floor(zeta: float, T_dim: float) -> float:
    """Exact finite-duration linear Drenick floor ``E_Drenick(zeta, T) > 4*zeta`` (SafeZones).

    Args:
        zeta: Viscous damping ratio in ``(0, 1)``.
        T_dim: Dimensionless duration ``omega_0 * T = 2*pi * (T / T_0) > 0``.
    """
    if not (0.0 < zeta < 1.0):
        raise ValueError(f"zeta must lie in (0, 1), got {zeta}")
    if T_dim <= 0.0:
        raise ValueError(f"T_dim must be positive, got {T_dim}")
    wd = math.sqrt(1.0 - zeta * zeta)
    Q = (1.0 - zeta * zeta * math.cos(2.0 * wd * T_dim) + zeta * wd * math.sin(2.0 * wd * T_dim)) / (
        1.0 - zeta * zeta
    )
    norm_sq = (1.0 - math.exp(-2.0 * zeta * T_dim) * Q) / (4.0 * zeta)
    return 1.0 / norm_sq


def linear_pga_cutoff(zeta: float) -> float:
    """Exact hard PGA cutoff ``M_cut = tanh(pi * zeta / (2 * omega_d))`` (SafeZones)."""
    if not (0.0 < zeta < 1.0):
        raise ValueError(f"zeta must lie in (0, 1), got {zeta}")
    wd = math.sqrt(1.0 - zeta * zeta)
    return math.tanh(0.5 * PI * zeta / wd)


def finite_duration_ratchet_floor(Delta: float, alpha: float, N_cycles: int) -> float:
    """Exact finite-duration N-cycle ratcheting lower floor (SafeZones `finite_duration_ratchet_lower_bound`)."""
    if N_cycles <= 0:
        return math.inf
    if Delta <= 1.0:
        return 0.0
    d_avg = math.sqrt(1.0 + 2.0 * (Delta - 1.0) / N_cycles) - 1.0
    E_pure_N = (2.0 * N_cycles / PI) * (d_avg ** 2)
    if alpha <= 0.0:
        return E_pure_N

    def f_gamma(g_val: float) -> float:
        c_alpha = 8.0 * (1.0 + math.sqrt(2.0 * (1.0 - g_val))) / PI
        term_alpha = c_alpha * 0.5 * alpha * max(0, N_cycles - 1) * (Delta - 1.0) * d_avg
        return g_val * E_pure_N + term_alpha

    _, best_val = _golden_section_max(f_gamma, 0.0, 1.0)
    return max(E_pure_N, best_val)


def certify_building(
    *,
    Delta: float,
    alpha: float,
    zeta: float,
    T0: Optional[float] = None,
    Cy: Optional[float] = None,
    beta_pt: Optional[float] = None,
    duration_s: Optional[float] = None,
    N_cycles: Optional[int] = None,
    pga_g: Optional[float] = None,
    arias_demand_mps: Optional[float] = None,
    g: float = G_STD,
) -> SafetyCertificate:
    """Evaluate Paper IV & SafeZones certified bounds for hysteretic SDOF buildings.

    Supports bilinear kinematic-hardening (``alpha >= 0``), P-Delta gravity softening
    (``alpha = -theta < 0``), and zero-core post-tensioned self-centering flags
    (when ``beta_pt`` is provided).
    """
    if Delta <= 0.0:
        raise ValueError("Delta must be positive")
    if zeta < 0.0 or zeta >= 1.0:
        raise ValueError("zeta must lie in [0, 1)")

    physical = T0 is not None and Cy is not None
    if physical:
        assert T0 is not None and Cy is not None
        if T0 <= 0.0 or Cy <= 0.0:
            raise ValueError("T0 and Cy must be positive")
        scale_IA = (Cy * Cy * g * T0) / 4.0
    else:
        scale_IA = None

    # P-Delta handling
    is_pdelta = alpha < 0.0
    theta = -alpha if is_pdelta else 0.0
    Delta_col = (1.0 + 1.0 / theta) if is_pdelta else None
    effective_Delta = min(Delta, Delta_col) if (is_pdelta and Delta_col is not None) else Delta

    L_visc = (
        4.0 * zeta * Delta_col
        if (is_pdelta and Delta_col is not None and Delta >= Delta_col)
        else bilinear_viscous_lower_bound(effective_Delta, alpha, zeta)
    )

    # Lock-in hyperbola and undamped ratcheting
    eta_lock = alpha * (Delta - 1.0) if (Delta > 1.0 and alpha >= 0.0) else 0.0
    ratchet_locked = (alpha > 0.0 and Delta > 1.0 and eta_lock >= 1.0)
    alpha_lock = (1.0 / (Delta - 1.0)) if Delta > 1.0 else math.inf
    E_ratchet_asymp = (
        None
        if (is_pdelta or ratchet_locked or Delta <= 1.0)
        else undamped_ratcheting_asymptotic(Delta, alpha)
    )

    # Jacobsen comparison
    if beta_pt is not None:
        L_polar_pt = pt_flag_polar_barrier(Delta, max(alpha, 0.0), beta_pt)
        E_jac = jacobsen_pt_flag(Delta, max(alpha, 0.0), beta_pt)
        E_cert_lb = max(L_visc, L_polar_pt)
    else:
        L_polar_pt = None
        E_jac = jacobsen_bilinear(Delta, alpha, zeta)
        E_cert_lb = L_visc

    # SafeZones: hard PGA cutoff, finite-duration Drenick & finite-duration ratcheting
    M_cut = linear_pga_cutoff(zeta) if zeta > 0.0 else 0.0
    pga_cut_g = (Cy * M_cut) if (Cy is not None and zeta > 0.0) else None

    E_drenick_finite: Optional[float] = None
    if duration_s is not None and T0 is not None and zeta > 0.0:
        T_dim = 2.0 * PI * (duration_s / T0)
        E_drenick_finite = drenick_finite_duration_floor(zeta, T_dim)
        if Delta <= 1.0:
            E_cert_lb = max(E_cert_lb, (Delta ** 2) * E_drenick_finite)

    E_ratchet_finite: Optional[float] = None
    if N_cycles is not None and Delta > 1.0 and alpha >= 0.0:
        E_ratchet_finite = finite_duration_ratchet_floor(Delta, alpha, N_cycles)

    # Warnings & status classification
    warnings = []
    jacobsen_unsafe = False
    if beta_pt is None:
        if is_pdelta:
            jacobsen_unsafe = True
            warnings.append(
                f"P-Delta softening (theta={theta:.4g}): static collapse ductility Delta_col={Delta_col:.4g}, "
                f"damped collapse barrier L_col={4.0 * zeta * (1.0 + 1.0 / theta):.4g} "
                f"(undamped barrier collapses to ZERO). Jacobsen linearization is UNSAFE."
            )
        elif not ratchet_locked and E_jac is not None:
            # Low-hardening ratcheting beats Jacobsen when zeta=0 (and often at realistic zeta=0.02-0.05)
            ref_est = L_visc + (E_ratchet_asymp or 0.0)
            if E_jac > ref_est:
                jacobsen_unsafe = True
                warnings.append(
                    f"JACOBSEN UNSAFE: E_Jacobsen={E_jac:.4g} overestimates low-hardening ratcheting "
                    f"(L_visc={L_visc:.4g}, E_ratchet_undamped={E_ratchet_asymp:.4g}; "
                    f"eta=alpha*(Delta-1)={eta_lock:.4g} < 1 lock-in threshold)."
                )
    else:
        # PT self-centering flag strictly beats Jacobsen unconditionally!
        jacobsen_unsafe = False

    status = "WARNING_JACOBSEN_UNSAFE" if jacobsen_unsafe else "CERTIFIED_BOUND"
    if beta_pt is not None:
        status = "CERTIFIED_SELF_CENTERING_SAFE_VS_JACOBSEN"
    if arias_demand_mps is not None and scale_IA is not None:
        IA_cert = scale_IA * E_cert_lb
        if pga_g is not None and pga_cut_g is not None and pga_g <= pga_cut_g:
            status = "CERTIFIED_SAFE_BELOW_PGA_CUTOFF"
        elif arias_demand_mps < IA_cert:
            status = "CERTIFIED_SAFE"
        else:
            status = "EXCEEDS_CERTIFIED_SAFE_ZONE"
            warnings.append(
                f"Demand I_A={arias_demand_mps:.4g} m/s >= certified lower bound {IA_cert:.4g} m/s."
            )

    inputs_dict: Dict[str, Any] = {
        "Delta": Delta,
        "alpha": alpha,
        "zeta": zeta,
    }
    if beta_pt is not None:
        inputs_dict["beta_pt"] = beta_pt
    if physical:
        inputs_dict.update({"T0_s": T0, "Cy": Cy, "g_m_s2": g})
    if duration_s is not None:
        inputs_dict["duration_s"] = duration_s
    if N_cycles is not None:
        inputs_dict["N_cycles"] = N_cycles
    if pga_g is not None:
        inputs_dict["pga_g"] = pga_g
    if arias_demand_mps is not None:
        inputs_dict["arias_demand_mps"] = arias_demand_mps

    bound_dict: Dict[str, Any] = {
        "L_viscous_lower_bound": L_visc,
        "E_certified_lower_bound": E_cert_lb,
        "lock_in_parameter_eta": eta_lock,
        "alpha_lock_in_threshold": alpha_lock,
        "ratcheting_locked_out": ratchet_locked,
        "M_pga_hard_cutoff": M_cut,
    }
    if E_ratchet_asymp is not None:
        bound_dict["E_undamped_ratchet_asymp"] = E_ratchet_asymp
    if Delta_col is not None:
        bound_dict["Delta_collapse_pdelta"] = Delta_col
        bound_dict["L_collapse_pdelta"] = 4.0 * zeta * Delta_col
    if L_polar_pt is not None:
        bound_dict["L_polar_pt_flag"] = L_polar_pt
    if E_drenick_finite is not None:
        bound_dict["E_drenick_finite_duration"] = E_drenick_finite
    if E_ratchet_finite is not None:
        bound_dict["E_ratchet_finite_N_floor"] = E_ratchet_finite
    if scale_IA is not None:
        bound_dict["IA_certified_lower_bound_mps"] = scale_IA * E_cert_lb
        if pga_cut_g is not None:
            bound_dict["pga_hard_cutoff_g"] = pga_cut_g

    code_comp: Dict[str, Any] = {
        "E_jacobsen": E_jac,
        "jacobsen_unsafe_warning": jacobsen_unsafe,
        "ratio_jacobsen_over_cert_lb": (
            E_jac / E_cert_lb if (E_jac is not None and E_cert_lb > 0.0) else None
        ),
    }
    if scale_IA is not None and E_jac is not None:
        code_comp["IA_jacobsen_mps"] = scale_IA * E_jac

    theorems = (
        "bilinear_viscous_hardening_lower_bound, ratchet_lock_in_threshold, "
        "E_jacobsen_bilinear_derivation, pga_linear_hard_cutoff"
    )
    if beta_pt is not None:
        theorems += ", flag_pt_universal_polar_lower_bound, flag_pt_beats_jacobsen_unconditionally"
    if is_pdelta:
        theorems += ", cor_pdelta_collapse_barrier"
    if E_drenick_finite is not None:
        theorems += ", finite_duration_drenick_lower_bound"
    if E_ratchet_finite is not None:
        theorems += ", finite_duration_ratchet_lower_bound"

    return SafetyCertificate(
        title="Hysteretic SDOF Building — Exact Arias Lower Bound & Safe-Zone Envelope",
        theorem_name=theorems,
        lean_module="HystereticSeismic.Core / AsymmetricRatcheting / SelfCenteringAndPDelta & SafeZones.FiniteDurationAndPGA",
        paper_ref="Paper IV (Hysteretic Seismic) & SafeZones",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER V: MDOF SOFT-STORY CLIFF, ROCKING SPINE & CQC MODAL COMBINATION
# =============================================================================

def newmark_hall_lb_ratio(R: float, alpha: float = 0.0) -> float:
    """Exact ratio ``E_lb(Delta=R) / E_elastic(R) = (2R - 1 + alpha*(R-1)^2) / R^2``."""
    if R < 1.0:
        raise ValueError(f"Response modification factor R must be >= 1, got {R}")
    return (2.0 * R - 1.0 + alpha * ((R - 1.0) ** 2)) / (R * R)


def spine_amplification(N: int) -> float:
    """Exact uniform rocking-spine amplification ``Lambda_spine(N) = 2N(2N+1)/(3(N+1))``."""
    if N < 1:
        raise ValueError(f"Number of stories N must be >= 1, got {N}")
    return (2.0 * N * (2.0 * N + 1.0)) / (3.0 * (N + 1.0))


def rho_cqc_exact(r: float, zeta1: float, zeta2: Optional[float] = None) -> float:
    """Exact 2-mode L2 / Der Kiureghian (1981) CQC modal correlation ``rho_12``."""
    z2 = zeta1 if zeta2 is None else zeta2
    if r <= 0.0 or zeta1 <= 0.0 or z2 <= 0.0:
        raise ValueError("Require r > 0, zeta1 > 0, zeta2 > 0")
    num = 8.0 * math.sqrt(zeta1 * z2) * (zeta1 + r * z2) * (r ** 1.5)
    den = (
        ((1.0 - r * r) ** 2)
        + 4.0 * zeta1 * z2 * r * (1.0 + r * r)
        + 4.0 * (zeta1 * zeta1 + z2 * z2) * (r * r)
    )
    return num / den


def certify_mdof(
    *,
    N: int,
    R: float = 4.0,
    alpha: float = 0.0,
    zeta: float = 0.02,
    theta0: Optional[float] = None,
    theta_pdelta: Optional[float] = None,
    mode_freq_ratio: Optional[float] = None,
    zeta2: Optional[float] = None,
    r1: float = 1.0,
    r2: float = 1.0,
    T0: Optional[float] = None,
    Ce: Optional[float] = None,
    g: float = G_NOM,
) -> SafetyCertificate:
    """Evaluate Paper V MDOF Newmark–Hall breakdown, 1/N cliff, rocking spine & CQC laws.

    Args:
        N: Number of stories (>= 1).
        R: ASCE 7 response modification factor ``R = mu`` (>= 1).
        alpha: Post-yield hardening ratio (default 0.0 EPP).
        zeta: Fundamental damping ratio (> 0).
        theta0: Per-story unit gravity P-Delta coefficient (for spine vs. soft-story P-Delta).
        theta_pdelta: SDOF P-Delta stability coefficient ``theta`` for Newmark-Hall 1/R^2 collapse.
        mode_freq_ratio: Optional 2-mode frequency ratio ``r = omega_2 / omega_1`` for CQC vs SRSS.
        zeta2: Optional mode-2 damping ratio (defaults to ``zeta``).
        r1, r2: Modal participation weights for 2-mode CQC vs SRSS ratio.
        T0, Ce: Optional elastic period [s] and elastic base-shear coefficient ``C_e`` for physical I_A.
        g: Gravitational acceleration [m/s^2] (default 9.81 matching Paper V).
    """
    if N < 1:
        raise ValueError("N must be >= 1")
    if R < 1.0:
        raise ValueError("R must be >= 1")
    if zeta <= 0.0:
        raise ValueError("zeta must be positive")

    nh_ratio = newmark_hall_lb_ratio(R, alpha)
    nh_epp_ratio = newmark_hall_lb_ratio(R, 0.0)
    nh_pdelta_inv_R2 = 1.0 / (R * R)

    soft_over_unif = 1.0 / N
    lam_spine = spine_amplification(N)

    # P-Delta spine amplification
    pd_spine_ratio: Optional[float] = None
    theta_soft: Optional[float] = None
    theta_spine: Optional[float] = None
    if theta0 is not None and theta0 > 0.0:
        theta_soft = N * theta0
        theta_spine = 0.5 * (N + 1.0) * theta0
        pd_spine_ratio = lam_spine * (1.0 + 1.0 / theta_spine) / (1.0 + 1.0 / theta_soft)

    # Newmark-Hall P-Delta physical collapse scaling
    IA_pdelta_R1: Optional[float] = None
    IA_pdelta_R: Optional[float] = None
    if theta_pdelta is not None and theta_pdelta > 0.0:
        Delta_col = 1.0 + 1.0 / theta_pdelta
        E_col_lb = 4.0 * zeta * Delta_col
        if T0 is not None and Ce is not None:
            IA_pdelta_R1 = (Ce * Ce * g * T0 / 4.0) * E_col_lb
            IA_pdelta_R = IA_pdelta_R1 * nh_pdelta_inv_R2

    # Optional 2-mode CQC vs SRSS exact identity
    rho_cqc: Optional[float] = None
    srss_over_exact: Optional[float] = None
    exact_over_srss: Optional[float] = None
    if mode_freq_ratio is not None:
        rho_cqc = rho_cqc_exact(mode_freq_ratio, zeta, zeta2)
        srss_num = r1 * r1 + r2 * r2
        cqc_den = r1 * r1 + 2.0 * rho_cqc * r1 * r2 + r2 * r2
        exact_over_srss = srss_num / cqc_den
        srss_over_exact = cqc_den / srss_num

    warnings = []
    if R > 1.0 and alpha < 1.0:
        warnings.append(
            f"Newmark-Hall R=mu={R:g} reduces certified Arias capacity to {nh_ratio:.4f}x "
            f"of elastic reference (EPP 2/R law: {nh_epp_ratio:.4f}x; P-Delta collapse scales as 1/R^2={nh_pdelta_inv_R2:.4g})."
        )
    if N >= 2:
        warnings.append(
            f"N={N}-story soft-story localization cuts lower bound by 1/N={soft_over_unif:.4f}x; "
            f"a pinned rocking spine amplifies it by Lambda_spine({N})={lam_spine:.4f}x."
        )
    if rho_cqc is not None and srss_over_exact is not None and srss_over_exact > 1.05:
        warnings.append(
            f"Closely spaced modes (r={mode_freq_ratio:g}, rho_CQC={rho_cqc:.4f}): "
            f"SRSS is UNCONSERVATIVE by {srss_over_exact:.3f}x relative to exact L2/CQC!"
        )

    status = "WARNING_NEWMARK_HALL_AND_SOFT_STORY_CLIFF" if (R > 1.0 or N >= 2) else "CERTIFIED_BOUND"

    inputs_dict: Dict[str, Any] = {
        "N_stories": N,
        "R_factor": R,
        "alpha": alpha,
        "zeta": zeta,
    }
    if theta0 is not None:
        inputs_dict["theta0_per_story"] = theta0
    if theta_pdelta is not None:
        inputs_dict["theta_pdelta"] = theta_pdelta
    if mode_freq_ratio is not None:
        inputs_dict["mode_freq_ratio_r"] = mode_freq_ratio
        inputs_dict["zeta2"] = zeta if zeta2 is None else zeta2
        inputs_dict["modal_weights"] = [r1, r2]
    if T0 is not None and Ce is not None:
        inputs_dict.update({"T0_s": T0, "Ce": Ce})

    bound_dict: Dict[str, Any] = {
        "newmark_hall_lb_ratio": nh_ratio,
        "newmark_hall_epp_ratio": nh_epp_ratio,
        "newmark_hall_pdelta_inv_R2": nh_pdelta_inv_R2,
        "soft_story_1_over_N_cliff": soft_over_unif,
        "rocking_spine_amplification_Lambda": lam_spine,
    }
    if pd_spine_ratio is not None:
        bound_dict["theta_soft_story"] = theta_soft
        bound_dict["theta_rocking_spine"] = theta_spine
        bound_dict["pdelta_spine_reduction_factor"] = theta_soft / theta_spine  # type: ignore[operator]
        bound_dict["pdelta_spine_over_soft_amplification"] = pd_spine_ratio
    if IA_pdelta_R is not None:
        bound_dict["IA_pdelta_collapse_R1_mps"] = IA_pdelta_R1
        bound_dict["IA_pdelta_collapse_R_mps"] = IA_pdelta_R
    if rho_cqc is not None:
        bound_dict["rho_L2_exact_eq_rho_CQC"] = rho_cqc
        bound_dict["E_exact_over_SRSS"] = exact_over_srss
        bound_dict["E_SRSS_over_exact"] = srss_over_exact

    code_comp: Dict[str, Any] = {
        "asce7_newmark_hall_claimed_ratio": 1.0,
        "true_lb_over_elastic_ratio": nh_ratio,
        "asce7_pdelta_collapse_penalty": nh_pdelta_inv_R2,
        "spine_vs_soft_story_gain": lam_spine,
    }
    if srss_over_exact is not None:
        code_comp["srss_error_ratio_E_srss_over_exact"] = srss_over_exact

    theorems = (
        "newmark_hall_bilinear_lb_ratio, newmark_hall_pdelta_quadratic_collapse, "
        "soft_story_one_over_N_cliff, rocking_spine_exact_amplification_uniform"
    )
    if pd_spine_ratio is not None:
        theorems += ", rocking_spine_pdelta_amplification"
    if rho_cqc is not None:
        theorems += ", cqc_exact_for_linear_arias, srss_exact_ratio_and_sign_split"

    return SafetyCertificate(
        title="Multi-Story Seismic Building — Newmark-Hall, Soft-Story Cliff, Rocking Spine & CQC",
        theorem_name=theorems,
        lean_module="MDOFSeismic.NewmarkHallBreakdown / SoftStoryAndSpine / ModalCombination",
        paper_ref="Paper V (MDOF Soft-Story & Rocking Spine)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )


# =============================================================================
# PAPER VI: CYCLIC DEGRADATION, PARK-ANG & IMK COLLAPSE CLIFFS (CyclicCollapse)
# =============================================================================

def park_ang_lower_bound(
    Delta_u: float,
    alpha: float,
    beta: float,
    zeta: float,
) -> Tuple[float, float, float]:
    """Exact universal viscous Park–Ang collapse barrier (Paper VI Theorems 2 & 3).

    Returns ``(L_tight, Delta_star, L_terminal)``.
    """
    if Delta_u <= 1.0:
        raise ValueError(f"Ultimate ductility Delta_u must be > 1, got {Delta_u}")
    if alpha < 0.0 or alpha >= 1.0:
        raise ValueError(f"Hardening alpha must lie in [0, 1), got {alpha}")
    if beta < 0.0:
        raise ValueError(f"Park-Ang beta must be >= 0, got {beta}")
    if zeta < 0.0:
        raise ValueError(f"zeta must be >= 0, got {zeta}")

    Y = Delta_u - 1.0
    # First-hit tight bound
    if alpha <= 1e-14:
        y_star = Y / (1.0 + beta)
        J_tight = 0.5 + y_star
    elif Y <= 1.0 + beta * (1.0 + alpha):
        y_star = Y / (1.0 + beta * (1.0 + alpha))
        J_tight = 0.5 + y_star + 0.5 * alpha * (y_star ** 2)
    else:
        disc = (1.0 + beta) ** 2 + alpha * beta * (2.0 * Y - alpha * beta)
        y_star = (-(1.0 + beta) + math.sqrt(disc)) / (alpha * beta)
        J_tight = 0.5 + y_star + 0.5 * alpha * (y_star ** 2)
    L_tight = 8.0 * zeta * J_tight
    Delta_star = 1.0 + y_star

    # Terminal bound (valid at ANY T with D(T) >= 1)
    if Y <= 0.5 * beta:
        L_term = 4.0 * zeta
    elif alpha <= 1e-14:
        y_t = (Y - 0.5 * beta) / (1.0 + beta)
        L_term = 8.0 * zeta * (0.5 + y_t)
    else:
        disc_t = (1.0 + beta) ** 2 + alpha * beta * (2.0 * Y - beta)
        y_t = (-(1.0 + beta) + math.sqrt(disc_t)) / (alpha * beta)
        L_term = 8.0 * zeta * (0.5 + y_t + 0.5 * alpha * (y_t ** 2))

    return L_tight, Delta_star, L_term


def park_ang_beta_crossover(
    Delta_u: float,
    alpha: float,
    zeta: float,
) -> Tuple[float, float]:
    """Exact ductility-vs.-fatigue phase-transition crossover ``(beta_c, beta_c_visc)``."""
    if Delta_u <= 1.0:
        raise ValueError("Delta_u must be > 1")
    if alpha <= 1e-14:
        return math.inf, math.inf
    Y = Delta_u - 1.0
    a_q = 2.0 * alpha * (1.0 - alpha)
    b_visc = alpha * Y + 4.0 * alpha - 2.0
    c_q = -2.0
    beta_c_visc = (-b_visc + math.sqrt(b_visc * b_visc - 4.0 * a_q * c_q)) / (2.0 * a_q)
    if zeta <= 1e-14:
        return 0.0, beta_c_visc
    kappa = 1.0 + C_RATCHET_EXACT / (4.0 * zeta)
    b_comp = kappa * alpha * Y + 4.0 * alpha - 2.0
    beta_c = (-b_comp + math.sqrt(b_comp * b_comp - 4.0 * a_q * c_q)) / (2.0 * a_q)
    return beta_c, beta_c_visc


def imk_travel_cliff(gamma: float, zeta: float, alpha: float = 0.0) -> float:
    """Exact IMK linear plastic-travel collapse barrier ``4 * zeta * (1 - alpha) / gamma``."""
    if gamma <= 0.0:
        raise ValueError("IMK travel decay rate gamma must be positive")
    return 4.0 * zeta * (1.0 - alpha) / gamma


def imk_energy_cliff(gamma_E: float, zeta: float) -> float:
    """Exact IMK energy-capacity collapse barrier ``8 * zeta / gamma_E``."""
    if gamma_E <= 0.0:
        raise ValueError("IMK energy decay rate gamma_E must be positive")
    return 8.0 * zeta / gamma_E


def pdelta_imk_harmonic_cliff(theta: float, gamma: float, zeta: float) -> float:
    """Exact combined P-Delta + IMK harmonic-sum collapse barrier ``4 * zeta * (1 + theta) / (theta + gamma)``."""
    if theta < 0.0 or gamma < 0.0 or (theta + gamma) <= 0.0:
        raise ValueError("Require theta >= 0, gamma >= 0, and theta + gamma > 0")
    return 4.0 * zeta * (1.0 + theta) / (theta + gamma)


def certify_cyclic(
    *,
    zeta: float,
    Delta_u: float = 6.0,
    alpha: float = 0.05,
    beta: float = 0.15,
    gamma: Optional[float] = None,
    gamma_E: Optional[float] = None,
    theta: Optional[float] = None,
    T0: Optional[float] = None,
    Cy: Optional[float] = None,
    g: float = G_STD,
) -> SafetyCertificate:
    """Evaluate Paper VI Park–Ang, IMK travel/energy, and combined P-Delta+IMK collapse cliffs."""
    if zeta < 0.0:
        raise ValueError("zeta must be non-negative")

    physical = T0 is not None and Cy is not None
    scale_IA = (Cy * Cy * g * T0) / 4.0 if physical else None  # type: ignore[operator]

    L_pa, Delta_star, L_pa_term = park_ang_lower_bound(Delta_u, alpha, beta, zeta)
    beta_c, beta_c_visc = park_ang_beta_crossover(Delta_u, alpha, zeta)
    delta_sweet = (PI * zeta) / (2.0 * (1.0 - alpha)) if alpha < 1.0 else math.inf
    E_fatigue_theory = 8.0 * zeta * (0.5 + (Delta_u - 1.0) / beta) if beta > 0.0 else math.inf

    if beta <= 0.0:
        dominant_mode = "Pure Monotonic Drift (beta = 0)"
    elif zeta == 0.0:
        dominant_mode = "Zero-Barrier Undamped Cyclic Fatigue (E* = 0)"
    elif beta > beta_c:
        dominant_mode = "Cyclic Fatigue Dominates (beta > beta_c)"
    else:
        dominant_mode = "Drift Ratcheting Dominates (beta <= beta_c)"

    L_imk_tr = imk_travel_cliff(gamma, zeta, alpha) if (gamma is not None and gamma > 0.0) else None
    L_imk_en = imk_energy_cliff(gamma_E, zeta) if (gamma_E is not None and gamma_E > 0.0) else None
    L_pd_imk = (
        pdelta_imk_harmonic_cliff(theta, gamma or 0.0, zeta)
        if (theta is not None and theta > 0.0)
        else None
    )

    warnings = []
    if zeta == 0.0:
        warnings.append(
            "ZERO-BARRIER FATIGUE PARADOX (zeta=0): Even positive strain hardening alpha>0 "
            "has zero cyclic collapse barrier (E* -> 0 as N -> inf)."
        )
    if beta > beta_c and zeta > 0.0:
        warnings.append(
            f"Ductility-vs.-fatigue phase transition crossed (beta={beta:.4g} > beta_c={beta_c:.4g}): "
            f"low-amplitude cyclic fatigue destroys the structure before monotonic drift capacity."
        )
    if L_pd_imk is not None and theta is not None and gamma is not None and gamma > 0.0:
        L_pd_only = 4.0 * zeta * (1.0 + 1.0 / theta)
        warnings.append(
            f"Combined P-Delta (theta={theta:g}) + IMK (gamma={gamma:g}) harmonic-sum cliff: "
            f"L_comb={L_pd_imk:.4g} vs P-Delta-only {L_pd_only:.4g}."
        )

    E_jac = jacobsen_bilinear(Delta_u, alpha, zeta)
    status = "WARNING_ZERO_BARRIER_UNDAMPED" if zeta == 0.0 else "CERTIFIED_BOUND"
    if beta > beta_c and zeta > 0.0:
        status = "CERTIFIED_FATIGUE_DOMINATED_REGIME"

    inputs_dict: Dict[str, Any] = {
        "zeta": zeta,
        "Delta_u": Delta_u,
        "alpha": alpha,
        "beta_park_ang": beta,
    }
    if gamma is not None:
        inputs_dict["gamma_imk_travel"] = gamma
    if gamma_E is not None:
        inputs_dict["gamma_E_imk_energy"] = gamma_E
    if theta is not None:
        inputs_dict["theta_pdelta"] = theta
    if physical:
        inputs_dict.update({"T0_s": T0, "Cy": Cy})

    bound_dict: Dict[str, Any] = {
        "L_park_ang_tight": L_pa,
        "Delta_star_park_ang": Delta_star,
        "L_park_ang_terminal": L_pa_term,
        "beta_c_crossover": beta_c,
        "beta_c_viscous_limit": beta_c_visc,
        "dominant_collapse_mode": dominant_mode,
        "fatigue_sweet_spot_delta_star": delta_sweet,
        "E_fatigue_asymptotic": E_fatigue_theory,
    }
    if L_imk_tr is not None:
        bound_dict["L_imk_travel_cliff"] = L_imk_tr
    if L_imk_en is not None:
        bound_dict["L_imk_energy_cliff"] = L_imk_en
    if L_pd_imk is not None:
        bound_dict["L_pdelta_imk_harmonic_cliff"] = L_pd_imk
    if scale_IA is not None:
        bound_dict["IA_park_ang_lb_mps"] = scale_IA * L_pa
        if L_imk_tr is not None:
            bound_dict["IA_imk_travel_lb_mps"] = scale_IA * L_imk_tr
        if L_imk_en is not None:
            bound_dict["IA_imk_energy_lb_mps"] = scale_IA * L_imk_en
        if L_pd_imk is not None:
            bound_dict["IA_pdelta_imk_lb_mps"] = scale_IA * L_pd_imk

    code_comp: Dict[str, Any] = {
        "E_jacobsen_monotonic_Du": E_jac,
        "ratio_jacobsen_over_park_ang_lb": (
            E_jac / L_pa if (E_jac is not None and L_pa > 0.0) else None
        ),
    }
    if scale_IA is not None and E_jac is not None:
        code_comp["IA_jacobsen_mps"] = scale_IA * E_jac

    theorems = (
        "park_ang_bilinear_first_hit_lower_bound, park_ang_phase_transition_threshold, "
        "damped_fatigue_sweet_spot_amgm"
    )
    if L_imk_tr is not None:
        theorems += ", imk_linear_travel_collapse_barrier"
    if L_imk_en is not None:
        theorems += ", imk_energy_collapse_barrier"
    if L_pd_imk is not None:
        theorems += ", pdelta_imk_combined_collapse_barrier"

    return SafetyCertificate(
        title="Cyclically Degrading Oscillator — Park-Ang, IMK & Combined P-Delta Cliffs",
        theorem_name=theorems,
        lean_module="CyclicCollapse.ParkAngTransition / StrengthDegradation / Core",
        paper_ref="Paper VI (Cyclic Degradation & Collapse)",
        inputs=inputs_dict,
        guaranteed_bound=bound_dict,
        code_comparison=code_comp,
        status=status,
        warnings=warnings,
    )
