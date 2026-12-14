"""INPRES-CIRSOC 103 Parte I (2018) — Reglamento Argentino para Construcciones Sismorresistentes.

Transcribed verbatim from `building-codes/docs/CIRSOC/markdown/inpres-cirsoc-103-i/`
(extracted via `pdftotext -layout` from the official 106-page INTI-CIRSOC PDF,
SHA-256 `49fe6c5b37c33865580f6333b47469b4107f0ab77153f0fb1238d32630eec0d8`) and
cross-checked against INPRES official clauses for §6.2.2 and §7.3.4.

Periods T, T1, T2, T3 are in seconds (represented as dimensionless ratios in `codecheck.expr`,
which tracks force and length dimensions); accelerations Sa, Ca, as, C, Cpk are in units of g;
displacements de, du are in cm.
"""
from codecheck.expr import CM, ONE, Num, Sym, max_, min_, sqrt
from codecheck.spec import Agreement, Example, Piecewise, Source, Spec, Var, vars_

T = Sym("T")
Ca, Cv, T3, xi = Sym("Ca"), Sym("Cv"), Sym("T3"), Sym("xi")
gr, R, Cd, beta = Sym("gr"), Sym("R"), Sym("Cd"), Sym("beta")
az = Sym("az")          # seismic zone effective acceleration a_s (Table 3.1)
de = Sym("de")          # reduced elastic displacement d_e (cm)
alpha_n = Sym("alpha_n")  # W_n h_n / sum(W_i h_i) top-level linear weight fraction
CE = Sym("CE")          # P-Delta stability coefficient (§8.4.4.1)
Ip, ap, Rp, zH = Sym("Ip"), Sym("ap"), Sym("Rp"), Sym("zH")

V = vars_(
    Var("T", ONE, "0.02", 15, desc="fundamental period T (s)"),
    Var("Ca", ONE, "0.09", "0.40", desc="spectral acceleration parameter Ca (Table 3.1)"),
    Var("Cv", ONE, "0.13", "1.08", desc="spectral velocity parameter Cv (Table 3.1, incl. Nv=1.2)"),
    Var("T3", ONE, choices=(3, 5, 8, 13), desc="long-period transition T3 (s, Table 3.2)"),
    Var("xi", ONE, "0.5", 5, desc="damping ratio ξ in % of critical (§3.5.1.2)"),
    Var("gr", ONE, choices=("0.8", 1, "1.3", "1.5"), desc="risk/importance factor γr (§2.4)"),
    Var("R", ONE, "1.5", 7, desc="global response reduction factor R (Table 5.1)"),
    Var("Cd", ONE, 2, 7, desc="deformation amplification factor Cd (Table 5.1; Cd = R ≤ 7 for RC walls)"),
    Var("beta", ONE, "0.5", 1, desc="demand-to-capacity story shear ratio β (§8.4.4.1, conservative β = 1.0)"),
    Var("az", ONE, "0.08", "0.35", desc="seismic zone effective ground acceleration as (Table 3.1: 0.08, 0.15, 0.25, 0.35)"),
    Var("de", CM, "0.1", 50, desc="elastic displacement under R-reduced seismic action de (cm)"),
    Var("alpha_n", ONE, "0.08", "0.50", desc="top-level linear load share Wn·hn / Σ(Wi·hi) (n ≥ 3 stories)"),
    Var("CE", ONE, "0.005", "0.25", desc="P-Delta stability coefficient CE (§8.4.4.1)"),
    Var("Ip", ONE, choices=(1, "1.5"), desc="nonstructural component importance factor Ip (§10.2.1)"),
    Var("ap", ONE, choices=(1, "1.5", 2, "2.5"), desc="component dynamic amplification factor ap (Tables 10.1-10.2)"),
    Var("Rp", ONE, choices=(1, "1.5", 2, "2.5", 3, 6), desc="component response modification factor Rp (Tables 10.1-10.2)"),
    Var("zH", ONE, 0, 1, desc="normalized attachment height z/H (§10.2.4)"),
)

# ---------------------------------------------------------------- Ch. 3: Elastic response spectra (pp. 49-50)

T2 = Cv / (Num("2.5") * Ca)   # [3.13]
T1 = Num("0.2") * T2          # [3.14]
fa = sqrt(Num(7) / (Num(2) + xi))  # [3.9]

Sa_5pct = Piecewise(
    "3.5.1-Sa-5pct", "§3.5.1 elastic acceleration spectrum Sa(T) at 5% damping",
    Source("§3.5.1 [3.1]-[3.4], [3.13]-[3.14]", 49), "Sa", ONE, "T",
    [("T1", T1), ("T2", T2), ("T3", T3)],
    [("[3.1] T ≤ T1", Ca * (Num(1) + Num("1.5") * T / T1)),
     ("[3.2] T1 < T ≤ T2", Num("2.5") * Ca),
     ("[3.3] T2 < T ≤ T3", Cv / T),
     ("[3.4] T > T3", Cv * T3 / T ** 2)],
)

Sa_damped = Piecewise(
    "3.5.1.2-Sa-damped", "§3.5.1.2 elastic acceleration spectrum Sa(T) for damping ξ ≤ 5%",
    Source("§3.5.1.2 [3.5]-[3.9]", 49), "Sa", ONE, "T",
    [("T1", T1), ("T2", T2), ("T3", T3)],
    [("[3.5] T ≤ T1", Ca * (Num(1) + (Num("2.5") * fa - Num(1)) * T / T1)),
     ("[3.6] T1 < T ≤ T2", Num("2.5") * fa * Ca),
     ("[3.7] T2 < T ≤ T3", fa * Cv / T),
     ("[3.8] T > T3", fa * Cv * T3 / T ** 2)],
)

Sa_5pct_agree = Agreement(
    "3.5.1/damping-5pct", "§3.5.1.2 [3.5]-[3.9] at ξ = 5% equals §3.5.1 [3.1]-[3.4]",
    Sa_5pct, Source("§3.5.1 [3.1]-[3.4]", 49),
    Sa_damped, Source("§3.5.1.2 [3.5]-[3.9] at ξ = 5%", 49),
    b_subst={"xi": Num(5)},
)

# ---------------------------------------------------------------- Ch. 6: Seismic base shear coefficient (p. 67)

# Continuity of [6.3] and [6.4] at T = T2 (ignoring floor clamps)
C_unclamped = Piecewise(
    "6.2.2-C-curve", "§6.2.2 base shear coefficient C(T) across T = T2 (without minimum floors)",
    Source("§6.2.2 [6.3]-[6.4]", 67), "C", ONE, "T",
    [("T2", T2), ("T3", T3)],
    [("[6.3] T ≤ T2", Num("2.5") * Ca * gr / R),
     ("[6.4] T2 < T ≤ T3", (Cv / T) * gr / R),
     ("[6.4] T > T3", (Cv * T3 / T ** 2) * gr / R)],
    monotone="decreasing",
)

# Minimum base shear floor C_min hazard-inversion checks across seismic zones (Table 3.1, p. 50; §6.2.2 [6.5]-[6.6], p. 67).
# Table 3.1 (p. 50): Na = 1 [3.11], Nv = 1.2 [3.12].
#   Soil Type 3 (SE): Zone 2 (as=0.15): Ca=0.30, Cv=0.50;
#                     Zone 3 (as=0.25): Ca=0.35, Cv=0.74*1.2=0.888;
#                     Zone 4 (as=0.35): Ca=0.36, Cv=0.90*1.2=1.08.
#   Soil Type 2 (SD): Zone 2 (as=0.15): Ca=0.22, Cv=0.32;
#                     Zone 3 (as=0.25): Ca=0.32, Cv=0.47*1.2=0.564.
# §6.2.2 [6.6]: C >= 0.11 Ca γr for zones 0, 1, 2 (includes γr, NO 1/R).
# §6.2.2 [6.5]: C >= 0.8 as Nv / R for zones 3, 4 (drops γr AND divides by R).
# Because higher seismic hazard zones MUST require strictly higher minimum base shear, we check
# positivity of C_min(higher zone) - C_min(lower zone) > 0 (0 breakpoints -> no spurious step-function
# continuity flags, exact Z3 + Lean 4 witness when a higher-hazard zone drops below Zone 2).
Cmin_Z2_SE = Num("0.11") * Num("0.30") * gr
Cmin_Z2_SD = Num("0.11") * Num("0.22") * gr
Cmin_Z3 = Num("0.8") * Num("0.25") * Num("1.2") / R
Cmin_Z4 = Num("0.8") * Num("0.35") * Num("1.2") / R

Cmin_Z3_gt_Z2_SE = Piecewise(
    "6.2.2-Cmin-Z3-vs-Z2-SE", "§6.2.2 Zone 3 minimum floor exceeds Zone 2 (Site Type 3 / SE): Cmin(Z3) − Cmin(Z2) > 0",
    Source("§6.2.2 [6.5]-[6.6]; Table 3.1 (p. 50)", 67), "ΔC_min", ONE, "R",
    [], [("Zone 3 [6.5] − Zone 2 [6.6]", Cmin_Z3 - Cmin_Z2_SE)],
)

Cmin_Z4_gt_Z2_SE = Piecewise(
    "6.2.2-Cmin-Z4-vs-Z2-SE", "§6.2.2 Zone 4 minimum floor exceeds Zone 2 (Site Type 3 / SE): Cmin(Z4) − Cmin(Z2) > 0",
    Source("§6.2.2 [6.5]-[6.6]; Table 3.1 (p. 50)", 67), "ΔC_min", ONE, "R",
    [], [("Zone 4 [6.5] − Zone 2 [6.6]", Cmin_Z4 - Cmin_Z2_SE)],
)

Cmin_Z3_gt_Z2_SD = Piecewise(
    "6.2.2-Cmin-Z3-vs-Z2-SD", "§6.2.2 Zone 3 minimum floor exceeds Zone 2 (Site Type 2 / SD): Cmin(Z3) − Cmin(Z2) > 0",
    Source("§6.2.2 [6.5]-[6.6]; Table 3.1 (p. 50)", 67), "ΔC_min", ONE, "R",
    [], [("Zone 3 [6.5] − Zone 2 [6.6]", Cmin_Z3 - Cmin_Z2_SD)],
)

# Full base shear coefficient C = max(Sa γr / R, C_min) at T = 5.0 s on Site Type 3 (SE):
Cfull_Z2_SE_5s = max_(Num("0.50") / Num(5) * gr / R, Cmin_Z2_SE)
Cfull_Z3_SE_5s = max_(Num("0.888") / Num(5) * gr / R, Cmin_Z3)
Cfull_Z4_SE_5s = max_(Num("1.08") / Num(5) * gr / R, Cmin_Z4)

Cfull_Z3_gt_Z2_SE_5s = Piecewise(
    "6.2.2-Cfull-Z3-vs-Z2-SE-5s", "§6.2.2 full base shear at T = 5.0 s: C(Z3) − C(Z2) > 0 (Site Type 3 / SE)",
    Source("§6.2.2 [6.4]-[6.6]; Tables 3.1-3.2", 67), "ΔC", ONE, "R",
    [], [("Zone 3 − Zone 2 at T=5s", Cfull_Z3_SE_5s - Cfull_Z2_SE_5s)],
)

Cfull_Z4_gt_Z2_SE_5s = Piecewise(
    "6.2.2-Cfull-Z4-vs-Z2-SE-5s", "§6.2.2 full base shear at T = 5.0 s: C(Z4) − C(Z2) > 0 (Site Type 3 / SE)",
    Source("§6.2.2 [6.4]-[6.6]; Tables 3.1-3.2", 67), "ΔC", ONE, "R",
    [], [("Zone 4 − Zone 2 at T=5s", Cfull_Z4_SE_5s - Cfull_Z2_SE_5s)],
)

# Proposed fix (UBC-97 Eqs. 30-6 & 30-7): apply 0.11*Ca*γr in ALL zones AND include γr in 0.8*as*Nv*γr/R.
Cmin_Z3_SE_fixed = max_(Num("0.11") * Num("0.35") * gr, Num("0.8") * Num("0.25") * Num("1.2") * gr / R)
Cmin_Z3_gt_Z2_SE_fixed = Piecewise(
    "6.2.2-Cmin-Z3-vs-Z2-SE-fixed", "§6.2.2 proposed UBC-97 fix: Cmin_fixed(Z3) − Cmin(Z2) > 0 (Site Type 3 / SE)",
    Source("UBC-97 Eqs. (30-6)-(30-7) form", 67), "ΔC_min", ONE, "R",
    [], [("Zone 3 fixed − Zone 2", Cmin_Z3_SE_fixed - Cmin_Z2_SE)],
    reference=True,
)

# ---------------------------------------------------------------- Ch. 6: Vertical force distribution (p. 69)

Fn_share = Piecewise(
    "6.2.4.1-Fn", "§6.2.4.1 top-level seismic force share Fn / Vo across T = 2 T2",
    Source("§6.2.4.1 [6.11], [6.13]", 69), "Fn/Vo", ONE, "T",
    [("2 T2", Num(2) * T2)],
    [("[6.11] T ≤ 2 T2", alpha_n),
     ("[6.13] T > 2 T2", Num("0.9") * alpha_n + Num("0.1"))],
    monotone="increasing",
)

Fk_factor = Piecewise(
    "6.2.4.1-Fk", "§6.2.4.1 intermediate-level force multiplier across T = 2 T2",
    Source("§6.2.4.1 [6.11], [6.12]", 69), "Fk/(αk·Vo)", ONE, "T",
    [("2 T2", Num(2) * T2)],
    [("[6.11] T ≤ 2 T2", Num(1)),
     ("[6.12] T > 2 T2", Num("0.9"))],
    monotone="decreasing",
)

# ---------------------------------------------------------------- Ch. 7: Double division by R in §7.3.4 [7.7] (p. 77)

du_static_modal = Cd * de / gr         # §6.4 [6.17] (p. 71) and §7.2.7 [7.3] (p. 76)
du_time_history = Cd * de / (R * gr)   # §7.3.4 [7.7] (p. 77) as printed, where line 282 ALREADY divided de by R!

du_agree = Agreement(
    "7.3.4/double-R",
    "§7.3.4 [7.7] ultimate displacement du (where de is already reduced by R) equals §6.4 [6.17] / §7.2.7 [7.3]",
    du_static_modal, Source("§6.4 [6.17] (p. 71) & §7.2.7 [7.3] prose (p. 76)", 71),
    du_time_history, Source("§7.3.4 [7.7] as printed (p. 77)", 77),
)

# ---------------------------------------------------------------- Ch. 8: P-Delta stability (p. 84)

CE_max = min_(Num("0.5") / (beta * Cd), Num("0.25"))  # [8.5]

PDelta_amp = Piecewise(
    "8.4.4-PDelta", "§8.4.4 P-Delta amplification Ψ(CE) across CE = 0.10 and CEMÁX = min(0.5/(β·Cd), 0.25)",
    Source("§8.4.4.1 [8.3], [8.5]; §8.4.4.2 [8.6]", 84), "Ψ", ONE, "CE",
    [("0.10", Num("0.10")), ("CEMÁX", CE_max)],
    [("CE ≤ 0.10 (ignored)", Num(1)),
     ("0.10 < CE ≤ CEMÁX [8.6]", Num(1) / (Num(1) - CE)),
     ("CE > CEMÁX (redesign)", Num(1) / (Num(1) - CE))],
    monotone="increasing",
)

# ---------------------------------------------------------------- Ch. 10: Nonstructural components (pp. 92-94)

fhk = Num(1) + Num(2) * zH  # [10.4]
Cpk_raw = Ip * Ca * ap * fhk / Rp  # [10.2]
Cpk_clamped = max_(Num("0.75") * Ca * Ip, min_(Num("4.00") * Ca * Ip, Cpk_raw))  # [10.3]

Cpk_height = Piecewise(
    "10.2-Cpk", "§10.2 nonstructural component coefficient Cpk(z/H) with [10.3] bounds",
    Source("§10.2 [10.2]-[10.4]", 92), "Cpk", ONE, "zH",
    [("0.5", Num("0.5"))],
    [("lower half", Cpk_clamped), ("upper half", Cpk_clamped)],
    monotone="increasing",
)

SPEC = Spec(
    name="cirsoc103_i",
    code="INPRES-CIRSOC 103 Parte I (2018)",
    vars=V,
    constraints=[
        T2 < T3,  # holds for all Table 3.1-3.2 combinations (max T2 = 1.08/(2.5*0.36) = 1.20 s < min T3 = 3 s)
        Cv >= Num("1.2") * Ca,  # Table 3.1 range: Cv/Ca ∈ [1.37, 3.00]
        Cv <= Num("3.0") * Ca,
    ],
    items=[
        Sa_5pct, Sa_damped, Sa_5pct_agree,
        C_unclamped, Cmin_Z3_gt_Z2_SE, Cmin_Z4_gt_Z2_SE, Cmin_Z3_gt_Z2_SD,
        Cfull_Z3_gt_Z2_SE_5s, Cfull_Z4_gt_Z2_SE_5s, Cmin_Z3_gt_Z2_SE_fixed,
        Fn_share, Fk_factor,
        du_agree,
        PDelta_amp,
        Cpk_height,
    ],
    examples=[
        # Direct Table 3.1 / Eq. [3.2], [3.13] check: Zone 4, Soil Type 1 (Ca=0.37, Cv=0.51*1.2=0.612)
        Example(Sa_5pct, {"Ca": "0.37", "Cv": "0.612", "T3": 13, "T": "0.5"}, 0.925, 1e-6,
                "§3.5.1 [3.2] Zone 4 Site 1 plateau Sa = 2.5*0.37 = 0.925g"),
        # Eq. [3.9] check at ξ = 5%: fa = sqrt(7/7) = 1.0
        Example(Sa_damped, {"Ca": "0.37", "Cv": "0.612", "T3": 13, "xi": 5, "T": "0.5"}, 0.925, 1e-6,
                "§3.5.1.2 [3.6],[3.9] at ξ = 5% reproduces [3.2]"),
        # Eq. [6.5]-[6.6] hospital (γr = 1.5, R = 7, SE): Zone 2 gives 0.0495, Zone 3 gives 0.034286 -> diff = -0.015214
        Example(Cmin_Z3_gt_Z2_SE, {"gr": "1.5", "R": 7}, 0.24 / 7 - 0.0495, 1e-6,
                "§6.2.2 [6.5]-[6.6] Zone 3 − Zone 2 (SE, Group Ao, R=7) = −0.01521"),
        Example(Cmin_Z4_gt_Z2_SE, {"gr": "1.5", "R": 7}, 0.336 / 7 - 0.0495, 1e-6,
                "§6.2.2 [6.5]-[6.6] Zone 4 − Zone 2 (SE, Group Ao, R=7) = −0.00150"),
    ],
    notes=[
        ("[Tier 2 — high-priority committee review] §6.2.2 [6.5]-[6.6] invert minimum base-shear floors between Zone 2 and Zones 3/4, propagating into dynamic scaling via §7.2.5 / §7.3.2",
         ("§6.2.2 [6.5]-[6.6], p. 67", "§7.2.5 [7.2], p. 75", "§7.3.2 [7.6], p. 77"),
         "UBC-97 applied V ≥ 0.11 Ca I W in ALL zones plus V ≥ 0.8 Z Nv I W / R in Zone 4. "
         "INPRES-CIRSOC 103-I (2018) dropped γr from [6.5] and made [6.5] and [6.6] mutually exclusive by zone. "
         "For essential hospital areas (Group Ao, γr = 1.5) with ductile frames/walls (R = 7) on Soil SE, Zone 3 minimum C_min = 0.0343 "
         "is 30.7% lower than Zone 2 (0.0495), and Zone 4 (0.0480) is 3.0% lower than Zone 2. "
         "Note: T = 5.0 s falls outside direct static-method applicability (§2.7.3); its design relevance enters via Chapter 7 dynamic scaling (0.85 Voe) where the minimum governs. "
         "Because adopting the UBC-97 floor raises force demands, committee confirmation of intent or a technical amendment is required."),
        ("[Tier 1] §7.3.4 [7.7] divides by R twice in linear time-history ultimate displacement calculations",
         ("§7.3.4 [7.7], p. 77", "§6.4 [6.17], p. 71", "§7.2.7 [7.3], p. 76"),
         "§7.3.4 explicitly defines de as the average elastic displacement ALREADY reduced by R, and prose states du = Cd·de/γr; "
         "yet printed Eq. [7.7] writes du = Cd·de/(R·γr), returning 1/R of the prose-prescribed displacement (85.7% drift calculation error at R = 7). "
         "Note: seismic separation (§8.4.5.3) has its own formulas and minimums, so the factor R does not automatically transfer unchanged to final joint width."),
        ("[Tier 1 editorial] Table 2.3 (torsional irregularity) and Table 2.4 (stiffness irregularity) overlap at exact boundaries 1.4 and 1.7",
         ("Tabla 2.3 rows 1b-1c, p. 37", "Tabla 2.4 rows 1b-1c, p. 38"),
         "Row 1b uses ≤ 1.4 (≤ 1.7) while row 1c uses ≥ 1.4 (≥ 1.7), creating an editorial boundary overlap at the classification threshold that can trigger redesign under §8.3.1.1."),
        ("[Tier 1 editorial] Tables 10.1 and 10.2 captions mislabel ap ('Factor de amplificación dinámica') as 'Factor de riesgo'",
         ("Tabla 10.1, p. 93", "Tabla 10.2, p. 94", "§10.2.2, p. 92"),
         "Both table headings say 'Factor de riesgo y modificación de respuesta', whereas column 1 is ap (dynamic amplification factor), not risk factor γr or Ip."),
    ],
)
