"""ANSI/AISC 360-22 (Specification for Structural Steel Buildings, 2022) — Chapters E, F, G, H.

Audits base-text clauses of ANSI/AISC 360-22 (retaining only verified Tier 1 & Tier 2 items plus
consistent regression controls fixed between AISC 360-05/10/16 and AISC 360-22):

  * Tier 1 candidate (low severity):
    - §E7.2 Round HSS (Eqs. E7-6, E7-7; Table B4.1a Case 9): Ae/Ag = 0.038/0.11 + 2/3 = 1.01212 > 1
      inside the stated E7.2 range unless explicitly capped at Ag.

  * Tier 2 (formula-level simplified-model discontinuities):
    - §F3.2 Rolled I-shape FLB (Table B4.1b Case 10 + Eq. F3-2): Case 10 λrf = 1.0√(E/Fy) omits kc
      while Eq. F3-2 retains kc ∈ [0.35, 0.76], creating up to a 50.7% formula-level splice drop.
      Scope caveat: standard A992 (50 ksi) rolled W-shapes do not reach λ > 1.0√(E/Fy) ≈ 24.1,
      and F3 takes the lower of FLB and LTB; this is a formula-level splice check, not a claimed
      standard-catalog governing failure.
    - §G2.1(b)(2) Plate shear buckling coefficient kv across a/h = 3.0: steps -3.88% (5.5556 → 5.34),
      producing -1.96% in Cv1 when the buckling branch governs.

  * Consistent regression controls (Z3 unsat for gap > 1e-9 under encoded assumptions):
    - §F4 (F4-6a/b), §F5.2 (F5-3..F5-5), §F6.2 (F6-4 updated 0.69 → 0.70), §F9.3 (F9-14/F9-15),
      §G2.1 (two-branch Cv1), §H1.1 (continuous U = 1 interaction boundary at Pr/Pc = 0.2).

  (Removed Tier-3 items after adversarial audit: §G2.2 cross-boundary Cv2 comparison beyond its
  a/h ≤ 3.0 applicability limit; §H1.1 off-surface DCR jump; §E7.1 2-decimal c2 table rounding;
  §E3 4.71 vs 1.5π rounding; §F3.2 built-up 0.28% rounding; §F8.2 / §F10.3 / §F11.2 / §G2.2 Cv2
  minor rounding / section-dependent / masked steps.)
"""
from codecheck.expr import CM, CM3, KNM, MPA, ONE, PI, Num, Scale, Sym, max_, min_, sqrt
from codecheck.spec import Example, Piecewise, Source, Spec, Var, vars_

Fy, Cb = Sym("Fy"), Sym("Cb")
lam, Sx, Sy = Sym("lam"), Sym("Sx"), Sym("Sy")
sf, sfy, hw, hw_f3, Rs = Sym("sf"), Sym("sfy"), Sym("hw"), Sym("hw_f3"), Sym("Rs")
rt, Lb, Dt, ah, kv, pr = Sym("rt"), Sym("Lb"), Sym("Dt"), Sym("ah"), Sym("kv"), Sym("pr")

E = Num(200000, MPA)
k3 = Scale("0.001")  # MPa · cm³ -> kNm

V = vars_(
    Var("Fy", MPA, 235, 690, desc="yield stress Fy (MPa)"),
    Var("Cb", ONE, 1, 3, desc="lateral-torsional buckling modification factor Cb"),
    Var("lam", ONE, 1, 80, desc="flange width-to-thickness ratio bf/(2tf)"),
    Var("Sx", CM3, 20, 20000),
    Var("Sy", CM3, 5, 5000),
    Var("sf", ONE, "1.05", "1.25", desc="major-axis shape factor Zx/Sx"),
    Var("sfy", ONE, "1.5", "1.6", desc="minor-axis shape factor Zy/Sy"),
    Var("hw", ONE, 10, 260, desc="web slenderness h/tw for §G2 shear"),
    Var("hw_f3", ONE, 10, 120, desc="compact web slenderness h/tw ≤ 3.76√(E/Fy) for §F3"),
    Var("Rs", ONE, "0.2", "1.5", desc="Sxt/Sxc monosymmetry ratio (§F4)"),
    Var("rt", CM, 1, 20),
    Var("Lb", CM, 10, 5000),
    Var("Dt", ONE, 5, 400, desc="D/t of round HSS (§E7.2)"),
    Var("ah", ONE, "0.3", 6, desc="stiffener spacing ratio a/h (§G2.1)"),
    Var("kv", ONE, choices=("1.2", "5.34"), desc="web shear buckling coefficient kv (§G2.1)"),
    Var("pr", ONE, 0, "0.99", desc="axial load utilization ratio Pr/Pc < 1 (§H1)"),
)

# ---------------------------------------------------------------- Tier 1 candidate: E7.2 Round HSS (Ae > Ag)
E7_round = Piecewise(
    "E7.2-round-HSS", "[Tier 1 candidate] AISC 360-22 E7.2 round HSS effective area Ae/Ag exceeds 1.0 (1.01212)",
    Source("AISC 360-22 §E7.2 (E7-6), (E7-7); Table B4.1a Case 9"), "Ae/Ag", ONE, "Dt",
    [("0.11 E/Fy", Num("0.11") * E / Fy)],
    [("E7-6", Num(1)),
     ("E7-7", Num("0.038") * E / (Fy * Dt) + Num(2) / Num(3))],
    monotone="decreasing",
)

# ---------------------------------------------------------------- Tier 2: F3.2 Rolled FLB splice & G2.1 kv step
kc_web = min_(Num("0.76"), max_(Num("0.35"), Num(4) / sqrt(hw_f3)))
Mp3 = Fy * sf * Sx * k3
lpf = Num("0.38") * sqrt(E / Fy)
lrf_rolled = Num("1.0") * sqrt(E / Fy)

F3_rolled = Piecewise(
    "F3.2-rolled", "[Tier 2] AISC 360-22 F3.2 formula-level splice: rolled λrf (Case 10) vs kc in Eq. (F3-2)",
    Source("AISC 360-22 §F3.2 (F3-1), (F3-2); Table B4.1b Case 10"), "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf_rolled)],
    [("compact, F2", Mp3),
     ("F3-1", Mp3 - (Mp3 - Num("0.7") * Fy * Sx * k3) * ((lam - lpf) / (lrf_rolled - lpf))),
     ("F3-2", Num("0.9") * E * kc_web * Sx / lam ** 2 * k3)],
    monotone="decreasing",
)

G2_kv = Piecewise(
    "G2.1-kv", "[Tier 2] AISC 360-22 G2.1(b)(2) shear buckling coefficient kv steps -3.88% across a/h = 3.0",
    Source("AISC 360-22 §G2.1(b)(2) (G2-5), (G2-6)"), "kv", ONE, "ah",
    [("a/h = 3.0", Num(3))],
    [("a/h ≤ 3.0: 5 + 5/(a/h)²", Num(5) + Num(5) / ah ** 2),
     ("a/h > 3.0: 5.34", Num("5.34"))],
    monotone="decreasing",
)

# ---------------------------------------------------------------- Consistent controls verified in AISC 360-22
F4_FL = Piecewise(
    "F4-FL", "AISC 360-22 F4-6a/b FL against Sxt/Sxc (consistent control)",
    Source("AISC 360-22 §F4 (F4-6a), (F4-6b)"), "FL", MPA, "Rs",
    [("0.7", Num("0.7"))],
    [("F4-6b", max_(Fy * Rs, Num("0.5") * Fy)),
     ("F4-6a", Num("0.7") * Fy)],
    monotone="increasing",
)

Lp5 = Num("1.1") * rt * sqrt(E / Fy)
Lr5 = PI * rt * sqrt(E / (Num("0.7") * Fy))
F5_LTB = Piecewise(
    "F5.2-LTB", "AISC 360-22 F5.2 slender-web girder LTB (consistent control)",
    Source("AISC 360-22 §F5.2 (F5-3), (F5-4), (F5-5)"), "Fcr", MPA, "Lb",
    [("Lp", Lp5), ("Lr", Lr5)],
    [("F5.2(a)", Fy),
     ("F5-3", min_(Cb * (Fy - Num("0.3") * Fy * ((Lb - Lp5) / (Lr5 - Lp5))), Fy)),
     ("F5-4", min_(Cb * PI ** 2 * E / (Lb / rt) ** 2, Fy))],
    monotone="decreasing",
)

Mp6 = min_(Fy * sfy * Sy * k3, Num("1.6") * Fy * Sy * k3)
F6_FLB = Piecewise(
    "F6.2-FLB", "AISC 360-22 F6.2 minor-axis FLB with F6-4 = 0.70 (consistent control)",
    Source("AISC 360-22 §F6.2 (F6-1)-(F6-4); Table B4.1b Case 10"), "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf_rolled)],
    [("F6-1", Mp6),
     ("F6-2", Mp6 - (Mp6 - Num("0.7") * Fy * Sy * k3) * ((lam - lpf) / (lrf_rolled - lpf))),
     ("F6-3/F6-4 (0.70)", Num("0.70") * E * Sy / lam ** 2 * k3)],
    monotone="decreasing",
)

My9 = Fy * Sx * k3
Mp9 = min_(Fy * sf * Sx * k3, Num("1.6") * My9)
F9_FLB = Piecewise(
    "F9.3-FLB", "AISC 360-22 F9.3 tee flange local buckling (consistent control)",
    Source("AISC 360-22 §F9.3 (F9-14), (F9-15); Table B4.1b Case 10"), "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf_rolled)],
    [("compact", Mp9),
     ("F9-14", min_(Mp9 - (Mp9 - Num("0.7") * Fy * Sx * k3) * ((lam - lpf) / (lrf_rolled - lpf)), Num("1.6") * My9)),
     ("F9-15", Num("0.7") * E * Sx / lam ** 2 * k3)],
    monotone="decreasing",
)

sv = sqrt(kv * E / Fy)
G2_Cv1 = Piecewise(
    "G2.1-Cv1", "AISC 360-22 G2.1 web shear strength coefficient Cv1 (consistent control)",
    Source("AISC 360-22 §G2.1 (G2-3), (G2-4)"), "Cv1", ONE, "hw",
    [("1.10√(kvE/Fy)", Num("1.10") * sv)],
    [("G2-3", Num(1)),
     ("G2-4", Num("1.10") * sv / hw)],
    monotone="decreasing",
)

H1_Mallow = Piecewise(
    "H1-1-surface", "AISC 360-22 H1-1a/b allowable moment ratio on U = 1 boundary (consistent control)",
    Source("AISC 360-22 §H1.1 (H1-1a), (H1-1b)"), "M_allow", ONE, "pr",
    [("0.2", Num("0.2"))],
    [("H1-1b (Pr/Pc < 0.2)", Num(1) - pr / Num(2)),
     ("H1-1a (Pr/Pc ≥ 0.2)", (Num(1) - pr) * Num(9) / Num(8))],
    monotone="decreasing",
)

SPEC = Spec(
    name="aisc360_22",
    code="ANSI/AISC 360-22",
    vars=V,
    constraints=[
        Dt <= Num("0.45") * E / Fy,
        hw_f3 <= Num("3.76") * sqrt(E / Fy),
    ],
    items=[
        E7_round,
        F3_rolled, G2_kv,
        F4_FL, F5_LTB, F6_FLB, F9_FLB, G2_Cv1, H1_Mallow,
    ],
    examples=[
        Example(G2_kv, {"ah": 3}, 5 + 5 / 9, 1e-6, "AISC 360-22 G2-5 at a/h = 3.0 -> kv = 5.5556"),
        Example(G2_kv, {"ah": "3.01"}, 5.34, 1e-6, "AISC 360-22 G2.1(b)(2) at a/h > 3.0 -> kv = 5.34"),
        Example(E7_round, {"Fy": 345, "Dt": 64}, 0.038 * 200000 / (345 * 64) + 2 / 3, 1e-6,
                "AISC 360-22 E7-7 at D/t = 64 > 0.11*E/Fy = 63.77 gives Ae/Ag = 1.0109 > 1"),
    ],
)
