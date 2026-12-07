"""Eurocode 8 — EN 1998-1:2004 (1st-Gen Design of Structures for Earthquake Resistance).

Scope & Edition Status (Tier 2 — simplified-formula discontinuities in 1st-gen EN 1998-1:2004):
  First-generation Eurocodes remain legally in force until March 2028; second-generation building
  provisions reside in EN 1998-1-2:2026 (not EN 1998-1-1:2024 alone).

  1. §4.3.3.2.2(1) — '+17.65% BASE SHEAR STEP AT T1 = 2·TC' [Tier 2]:
     For eligible regular buildings with >2 storeys under the lateral-force method
     (T1 ≤ min(4·TC, 2.0 s)), Fb = Sd(T1)·m·λ with λ = 0.85 for T1 ≤ 2·TC and λ = 1.00 for
     T1 > 2·TC, producing a one-sided +17.65% jump at T1 = 2·TC.

  2. §4.4.2.2(2) — '+11.1% SECOND-ORDER MULTIPLIER STEP AT θ = 0.10' [Tier 2]:
     Optional approximate P-Delta amplification switches from 1.00 (neglected for θ ≤ 0.10) to
     1/(1 - θ) (for 0.10 < θ ≤ 0.20) on relevant seismic action effects, stepping from 1.000 to
     1.111 (+11.1%) at θ = 0.10.

  (Removed Tier-3 items after adversarial audit: §3.2.2.5(4) short-period slope for q > 3.75 is an
  intentional JRC-documented interpolation replaced in EN 1998-1-1:2024 §6.4.1; constant-Sd
  3-storey mass comparison does not establish a building-level result because adding a storey
  changes period, mode shape, and eligibility.)
"""
from codecheck.expr import ONE, Num, Sym, max_
from codecheck.spec import Example, Piecewise, Source, Spec, Var, vars_

T = Sym("T")         # fundamental period T1 [s] in velocity-sensitive branch [TC, TD]
TC = Sym("TC")       # spectrum corner period TC [s]
TD = Sym("TD")       # spectrum corner period TD [s]
S = Sym("S")         # soil factor S [-]
q = Sym("q")         # behaviour factor q [-]
beta = Sym("beta")   # lower bound factor β = 0.2 [-]
theta = Sym("theta") # interstorey drift sensitivity coefficient θ [-]

V = vars_(
    Var("T", ONE, "0.40", "2.0", desc="fundamental period T1 (s, constant-velocity branch [TC, TD], lateral-force limit ≤ 2.0 s)"),
    Var("TC", ONE, choices=("0.40", "0.50", "0.60", "0.80"), desc="corner period TC (s, Type 1 Soil A–D)"),
    Var("TD", ONE, choices=("2.0",), desc="corner period TD (s, Type 1)"),
    Var("S", ONE, choices=("1.0", "1.15", "1.20", "1.35"), desc="soil factor S (Table 3.2)"),
    Var("q", ONE, "1.5", "6.5", desc="behaviour factor q (DCL 1.5 to DCH 6.5)"),
    Var("beta", ONE, choices=("0.2",), desc="lower bound factor β (§3.2.2.5(4)P recommended 0.2)"),
    Var("theta", ONE, "0.01", "0.20", desc="interstorey drift sensitivity coefficient θ (§4.4.2.2)"),
)

# 1. Normalized base shear coefficient Fb/(m·ag) = Sd(T)/ag · λ across T = 2·TC [Tier 2]
Sd_const_vel = max_(S * (Num("2.5") / q) * (TC / T), beta)

ec8_lambda_cliff = Piecewise(
    "4.3.3.2.2/lambda-T-cliff",
    "[Tier 2] EN 1998-1:2004 §4.3.3.2.2(1): Fb/(m·ag) steps +17.65% across T1 = 2·TC (λ: 0.85 → 1.00)",
    Source("EN 1998-1:2004 §4.3.3.2.2(1) & §3.2.2.5(4) Eq. (3.15)"), "Fb/(m·ag)", ONE, "T",
    [("2·TC", Num(2) * TC)],
    [("T1 ≤ 2·TC (λ = 0.85)", Num("0.85") * Sd_const_vel),
     ("T1 > 2·TC (λ = 1.00)", Num("1.00") * Sd_const_vel)],
    monotone="decreasing",
)

# Mathematical continuity reference (note: moving β outside λ alters demands where β governs; requires calibration)
lam_ramp = Num("0.85") + Num("0.15") * (T - TC) / TC
Sd_unfloored = S * (Num("2.5") / q) * (TC / T)
ec8_lambda_fix = Piecewise(
    "4.3.3.2.2/ref-lambda-ramp",
    "Mathematical continuity reference: ramped λ(T) on [TC, 2·TC] with β outside λ (uncalibrated)",
    Source("Mathematical continuity reference for EN 1998-1:2004 §4.3.3.2.2(1)"), "Fb/(m·ag)", ONE, "T",
    [("2·TC", Num(2) * TC)],
    [("T1 ≤ 2·TC: max(λ_ramp·Sd, β)", max_(lam_ramp * Sd_unfloored, beta)),
     ("T1 > 2·TC: max(Sd, β)", max_(Sd_unfloored, beta))],
    monotone="decreasing", reference=True,
)

# 2. P-Delta approximate multiplier across θ = 0.10 (§4.4.2.2(2)) [Tier 2]
ec8_pdelta_cliff = Piecewise(
    "4.4.2.2/pdelta-theta-cliff",
    "[Tier 2] EN 1998-1:2004 §4.4.2.2(2): approximate second-order multiplier steps +11.1% at θ = 0.10",
    Source("EN 1998-1:2004 §4.4.2.2(2)"), "M_2nd/M_1st", ONE, "theta",
    [("θ = 0.10", Num("0.10"))],
    [("θ ≤ 0.10 (neglected: 1.00)", Num(1)),
     ("0.10 < θ ≤ 0.20: 1/(1 − θ)", Num(1) / (Num(1) - theta))],
    monotone="increasing",
)

ec8_pdelta_fix = Piecewise(
    "4.4.2.2/ref-pdelta-continuous",
    "Mathematical continuity reference: 1/(1 − θ) applied continuously (alters θ ≤ 0.10 demands)",
    Source("Mathematical continuity reference for EN 1998-1:2004 §4.4.2.2(2)"), "M_2nd/M_1st", ONE, "theta",
    [("θ = 0.10", Num("0.10"))],
    [("θ ≤ 0.10: 1/(1 − θ)", Num(1) / (Num(1) - theta)),
     ("0.10 < θ ≤ 0.20: 1/(1 − θ)", Num(1) / (Num(1) - theta))],
    monotone="increasing", reference=True,
)

examples = [
    Example(ec8_pdelta_cliff, {"theta": "0.10"}, 1.0, 1e-6, "EN 1998-1:2004 §4.4.2.2(2) at θ = 0.10"),
    Example(ec8_pdelta_cliff, {"theta": "0.15"}, 1.17647, 1e-4, "EN 1998-1:2004 §4.4.2.2(2) at θ = 0.15"),
    Example(ec8_lambda_cliff, {"T": "1.2", "TC": "0.6", "S": "1.15", "q": 4, "beta": "0.2"}, 0.30546875, 1e-5,
            "EN 1998-1:2004 §4.3.3.2.2(1) at T1 = 2·TC = 1.2s (Soil C, q=4, λ=0.85)"),
]

SPEC = Spec(
    name="eurocode8",
    code="Eurocode 8 — EN 1998-1:2004 (1st-Gen Seismic Design)",
    vars=V,
    constraints=[T >= TC, T <= TD],
    items=[ec8_lambda_cliff, ec8_pdelta_cliff, ec8_lambda_fix, ec8_pdelta_fix],
    examples=examples,
)
