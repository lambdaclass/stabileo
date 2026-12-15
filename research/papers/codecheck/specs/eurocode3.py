"""Eurocode 3 — EN 1993-1-1:2005 & EN 1993-1-5:2006 (1st-Gen Design of Steel Structures).

Scope & Edition Status (Tier 2 — simplified-formula cliffs / non-monotonicities):
  First-generation Eurocodes remain legally in force through CEN's March 2028 withdrawal deadline
  (national publication of 2nd-generation editions due September 2027).

  1. EN 1993-1-1:2005 Annex B Table B.2 vs Eq. (6.62) [Tier 2]:
     In Table B.2 (Class 1/2 open sections susceptible to torsional deformations):
       k_zy = min(0.6 + λ̄z, 1 - 0.1·λ̄z·nz/(CmLT - 0.25))             for λ̄z < 0.4
            = max(1 - 0.1·λ̄z·nz/(CmLT - 0.25), 1 - 0.1·nz/(CmLT - 0.25)) for λ̄z ≥ 0.4
     Because k_zy decreases steeply as λ̄z grows from 0.4 to 1.0, increasing unbraced length can
     reduce Eq. (6.62) utilization U — verified on a fully clause-valid Class 1 HEB 400 (S460)
     column (ψ = -0.5, Cm = 0.4, exact Table 6.2 curve a₀ αy = αz = 0.13, Table 6.5 curve b
     αLT = 0.34, §6.2.9.1 & §6.2.8 V_Ed ≤ 0.5·Vpl,Rd satisfied, BOTH Eq. 6.61 & Eq. 6.62 checked;
     see TranscontinentalTheorems.lean). Note: EN 1993-1-1:2022 retains Method 2 in §8.3.3 with
     revised LTB and buckling-curve selection rules.

  2. EN 1993-1-1:2005 Annex B Table B.2 → Table B.1 [Tier 2, model-level comparison]:
     Comparing Table B.1 (torsionally braced) and Table B.2 (unbraced) at equal χLT = 1.000
     shows k_zy increases by up to +17.3% (Class 1/2) and +31.1% (Class 3/4) under uniform
     bending (Cm = 1.0). A full member-level check requires consistent restraint geometry, both
     interaction checks, Class 4 effective properties, and (in 2nd-gen) EN 1993-1-1:2022 §8.3.3(8).

  3. EN 1993-1-1:2005 Table 5.2 vs EN 1993-1-5:2006 §4.4 Eq. (4.2) [Tier 2, 1st-gen only]:
     In 1st-gen EC3, Table 5.2 sets the Class 3→4 internal compression limit at c/t = 42·ε
     (λ̄p = 0.7394 > 0.673 in EN 1993-1-5 Eq. 4.2), creating a -5.00% plate reduction-factor cliff
     (1.000 → 0.950; -1.82% for bending webs at 124·ε).
     *Addressed in 2nd-gen EN 1993-1-1:2022:* Class 3 pure-compression limit lowered to 38·ε
     (below 38.24·ε), removing the 42·ε splice.

  4. EN 1993-1-1:2005 Table 5.2 & §6.2.5 [Tier 2, 1st-gen only]:
     Upgrading steel grade fy shrinks ε = √(235/fy), pushing a Class 2 outstand past 10·ε into
     Class 3 (Wpl → Wel), dropping Mc,Rd by -13% to -33% depending on section shape factor.
     *Addressed in 2nd-gen EN 1993-1-1:2022:* Annex B elasto-plastic method provides continuous
     Class 2–3 transition for covered sections and loading.
"""
from codecheck.expr import MPA, ONE, Num, Sym, max_, min_, sqrt
from codecheck.spec import Agreement, Example, Piecewise, Source, Spec, Var, vars_

lz = Sym("lz")       # weak-axis slenderness λ̄z [-]
ly = Sym("ly")       # strong-axis slenderness λ̄y [-]
ny = Sym("ny")       # NEd / (χy·NRk/γM1) [-]
nz = Sym("nz")       # NEd / (χz·NRk/γM1) [-]
n_rat = Sym("n_rat") # NEd / (NRk/γM1) [-] (fixed axial load ratio as λ̄z varies)
m_rat = Sym("m_rat") # My,Ed / (χLT·My,Rk/γM1) [-]
Cmy = Sym("Cmy")     # Table B.3 moment factor Cmy ∈ [0.4, 1.0]
CmLT = Sym("CmLT")   # Table B.3 LTB moment factor CmLT ∈ [0.4, 1.0]
alpha = Sym("alpha") # Buckling imperfection factor α (Table 6.1: 0.13, 0.21, 0.34, 0.49)
ct = Sym("ct")       # Plate width-to-thickness ratio c/t [-]
fy = Sym("fy")       # Yield strength fy [MPa]
sf = Sym("sf")       # Cross-section shape factor Wpl / Wel [-]

V = vars_(
    Var("lz", ONE, "0.25", "1.5", desc="minor-axis non-dimensional slenderness λ̄z"),
    Var("ly", ONE, "0.4", "1.5", desc="major-axis non-dimensional slenderness λ̄y"),
    Var("ny", ONE, "0.1", "0.9", desc="major-axis axial utilization ny = NEd/(χy·Npl)"),
    Var("nz", ONE, "0.1", "0.9", desc="minor-axis axial utilization nz = NEd/(χz·Npl)"),
    Var("n_rat", ONE, "0.1", "0.5", desc="axial load ratio NEd/Npl"),
    Var("m_rat", ONE, "0.2", "0.95", desc="moment ratio My,Ed/(χLT·Mpl)"),
    Var("Cmy", ONE, "0.4", "1.0", desc="equivalent uniform moment factor Cmy (Table B.3)"),
    Var("CmLT", ONE, "0.4", "1.0", desc="equivalent uniform moment factor CmLT (Table B.3)"),
    Var("alpha", ONE, choices=("0.13", "0.21", "0.34", "0.49"), desc="buckling curve imperfection α (Table 6.1)"),
    Var("ct", ONE, 8, 140, desc="plate flat width-to-thickness ratio c/t"),
    Var("fy", MPA, 235, 460, desc="steel yield strength fy (MPa)"),
    Var("sf", ONE, "1.12", "1.50", desc="plastic-to-elastic shape factor Wpl/Wel"),
)

# ---------------------------------------------------------------- 1. Table B.2 k_zy non-monotonicity in λ̄z [Tier 2]
kzy_B2_low = min_(Num("0.6") + lz, Num(1) - Num("0.1") * lz * nz / (CmLT - Num("0.25")))
kzy_B2_hi = max_(Num(1) - Num("0.1") * lz * nz / (CmLT - Num("0.25")),
                 Num(1) - Num("0.1") * nz / (CmLT - Num("0.25")))

ec3_kzy_slenderness = Piecewise(
    "AnnexB.2/kzy-monotone", "[Tier 2] EN 1993-1-1:2005 Table B.2 (Class 1/2): kzy drops as λ̄z grows",
    Source("EN 1993-1-1:2005 Annex B Table B.2"), "kzy", ONE, "lz",
    [("λ̄z = 0.4", Num("0.4"))],
    [("λ̄z < 0.4", kzy_B2_low),
     ("λ̄z ≥ 0.4", kzy_B2_hi)],
    monotone="increasing",
)

phi_z = Num("0.5") * (Num(1) + alpha * (lz - Num("0.2")) + lz ** 2)
chi_z = Num(1) / (phi_z + sqrt(phi_z ** 2 - lz ** 2))
nz_expr = n_rat / chi_z
kzy_u_low = min_(Num("0.6") + lz, Num(1) - Num("0.1") * lz * nz_expr / (CmLT - Num("0.25")))
kzy_u_hi = max_(Num(1) - Num("0.1") * lz * nz_expr / (CmLT - Num("0.25")),
                Num(1) - Num("0.1") * nz_expr / (CmLT - Num("0.25")))

ec3_eq662_slenderness = Piecewise(
    "6.3.3/Eq6.62-longer-passes", "[Tier 2] EN 1993-1-1:2005 Eq. (6.62) + Table B.2: U_662 drops as λ̄z grows (fixed χLT)",
    Source("EN 1993-1-1:2005 §6.3.3 Eq. (6.62), §6.3.1.2, Table B.2"), "U_662", ONE, "lz",
    [("λ̄z = 0.4", Num("0.4"))],
    [("λ̄z < 0.4", nz_expr + kzy_u_low * m_rat),
     ("λ̄z ≥ 0.4", nz_expr + kzy_u_hi * m_rat)],
    monotone="increasing",
)

# ---------------------------------------------------------------- 2. Table B.1 vs Table B.2 model comparison [Tier 2]
kyy_c12 = min_(Cmy * (Num(1) + (ly - Num("0.2")) * ny), Cmy * (Num(1) + Num("0.8") * ny))
kzy_B1_c12 = Num("0.6") * kyy_c12
kzy_B2_c12_ge04 = max_(Num(1) - Num("0.1") * lz * nz / (CmLT - Num("0.25")),
                       Num(1) - Num("0.1") * nz / (CmLT - Num("0.25")))

ec3_bracing_c12 = Agreement(
    "AnnexB/B1-vs-B2-Class12",
    "[Tier 2] EN 1993-1-1:2005 Table B.1 vs Table B.2 model kzy gap (Class 1/2, equal χLT=1, Cmy=CmLT, ly=lz, ny=nz)",
    kzy_B1_c12, Source("EN 1993-1-1:2005 Table B.1 (torsionally braced)"),
    kzy_B2_c12_ge04, Source("EN 1993-1-1:2005 Table B.2 (unbraced, λ̄z ≥ 0.4)"),
    a_subst={"ly": lz, "ny": nz, "Cmy": CmLT},
)

kyy_c34 = min_(Cmy * (Num(1) + Num("0.6") * ly * ny), Cmy * (Num(1) + Num("0.6") * ny))
kzy_B1_c34 = Num("0.8") * kyy_c34
kzy_B2_c34 = max_(Num(1) - Num("0.05") * lz * nz / (CmLT - Num("0.25")),
                  Num(1) - Num("0.05") * nz / (CmLT - Num("0.25")))

ec3_bracing_c34 = Agreement(
    "AnnexB/B1-vs-B2-Class34",
    "[Tier 2] EN 1993-1-1:2005 Table B.1 vs Table B.2 model kzy gap (Class 3/4, up to +31.1% at stipulated ratios)",
    kzy_B1_c34, Source("EN 1993-1-1:2005 Table B.1 (torsionally braced)"),
    kzy_B2_c34, Source("EN 1993-1-1:2005 Table B.2 (unbraced)"),
    a_subst={"ly": lz, "ny": nz, "Cmy": CmLT},
)

# ---------------------------------------------------------------- 3. 1st-Gen Table 5.2 vs EN 1993-1-5 Eq. (4.2) [Tier 2; 42ε fixed in 2022]
eps = sqrt(Num(235, MPA) / fy)

lp_int = ct / (Num("56.8") * eps)
rho_int = (lp_int - Num("0.22")) / (lp_int ** 2)

ec3_plate_int = Piecewise(
    "5.5-1.5/internal-comp-Class3-4",
    "[Tier 2, 1st-gen] EN 1993-1-1:2005 Table 5.2 (42ε) vs EN 1993-1-5 Eq. (4.2) ρ (-5.0% plate cliff; 2022 lowers limit to 38ε)",
    Source("EN 1993-1-1:2005 Table 5.2 (Sheet 1); EN 1993-1-5:2006 §4.4 Eq. (4.2)"), "rho", ONE, "ct",
    [("42ε (2005 Table 5.2 Class 3 limit)", Num(42) * eps)],
    [("Class 1–3: ρ = 1", Num(1)),
     ("Class 4: EN 1993-1-5 Eq. (4.2)", rho_int)],
    monotone="decreasing",
)

lp_web = ct / (Num("28.4") * sqrt(Num("23.9")) * eps)
rho_web = (lp_web - Num("0.11")) / (lp_web ** 2)

ec3_plate_web = Piecewise(
    "5.5-1.5/internal-web-Class3-4",
    "[Tier 2, 1st-gen] EN 1993-1-1:2005 Table 5.2 (124ε) vs EN 1993-1-5 Eq. (4.2) ρ for bending web (-1.82% plate cliff)",
    Source("EN 1993-1-1:2005 Table 5.2 (Sheet 1); EN 1993-1-5:2006 §4.4 Eq. (4.2)"), "rho", ONE, "ct",
    [("124ε (2005 Table 5.2 Class 3 limit)", Num(124) * eps)],
    [("Class 1–3: ρ = 1", Num(1)),
     ("Class 4: EN 1993-1-5 Eq. (4.2)", rho_web)],
    monotone="decreasing",
)

lp_thresh_int = Num("0.5") + sqrt(Num("0.03"))
ec3_plate_int_fix = Piecewise(
    "5.5-1.5/fix-internal-comp",
    "Continuous Class 3→4 threshold c/t = 56.8·(0.5+√0.03)·ε ≈ 38.24ε (cf. EN 1993-1-1:2022 38ε)",
    Source("Continuous reference matching EN 1993-1-5 Eq. (4.2) onset"), "rho", ONE, "ct",
    [("56.8·(0.5+√0.03)·ε", Num("56.8") * lp_thresh_int * eps)],
    [("Class 1–3: ρ = 1", Num(1)),
     ("Class 4: EN 1993-1-5 Eq. (4.2)", rho_int)],
    monotone="decreasing", reference=True,
)

# ---------------------------------------------------------------- 4. 1st-Gen Class 2→3 Cliff [Tier 2; 2022 Annex B addresses]
fy_c2_limit = Num(235, MPA) * (Num(10) / ct) ** 2
ec3_fy_cliff = Piecewise(
    "6.2.5/fy-Class2-3-cliff",
    "[Tier 2, 1st-gen] EN 1993-1-1:2005 Table 5.2 + §6.2.5: Class 2→3 cliff on fy upgrade (addressed by 2022 Annex B)",
    Source("EN 1993-1-1:2005 Table 5.2 (Sheet 2: c/tf ≤ 10ε), §6.2.5(2)"), "Mc,Rd/Wel", MPA, "fy",
    [("fy where c/tf = 10ε", fy_c2_limit)],
    [("Class 2 (Wpl·fy)", sf * fy),
     ("Class 3 (Wel·fy)", fy)],
    monotone="increasing",
)

examples = [
    Example(ec3_plate_int, {"ct": 42, "fy": 235}, 1.0, 1e-6, "EN 1993-1-1:2005 Table 5.2 Class 3 boundary at S235"),
    Example(ec3_plate_int, {"ct": "42.001", "fy": 235}, 0.95003, 1e-3, "EN 1993-1-5:2006 Eq. (4.2) immediately above 42ε"),
    Example(ec3_kzy_slenderness, {"lz": 1, "nz": "0.9", "CmLT": "0.4"}, 0.4, 1e-6, "EN 1993-1-1:2005 Table B.2 Class 1/2 at λ̄z=1, nz=0.9, CmLT=0.4"),
]

SPEC = Spec(
    name="eurocode3",
    code="Eurocode 3 — EN 1993-1-1:2005 & EN 1993-1-5:2006 (1st-Gen)",
    vars=V,
    items=[
        ec3_kzy_slenderness, ec3_eq662_slenderness,
        ec3_bracing_c12, ec3_bracing_c34,
        ec3_plate_int, ec3_plate_web, ec3_fy_cliff,
        ec3_plate_int_fix,
    ],
    examples=examples,
)
