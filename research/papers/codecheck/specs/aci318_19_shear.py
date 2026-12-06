"""ACI 318-19, ACI 318-25 & CIRSOC 201-2025 — One-Way Shear Provisions (Table 22.5.5.1 & §9.6.3.4).

Scope & Edition Status (Tier 2 — intentional threshold cliffs across Av = Av,min):
  Audits calculated nominal shear strength Vc and Vn = Vc + Vs (Nu = 0, SI units: MPa, mm, N)
  across the Av = Av,min threshold in the √f'c-governed regime (f'c > 31.87 MPa SI / 4444 psi US):

  * Av,min = 0.062·√f'c·bw·s / fyt  (§9.6.3.4, for f'c > 31.87 MPa, √f'c ≤ 8.3 MPa per §22.5.3.1)
  * When Av ≥ Av,min (Table 22.5.5.1 rows (a)/(b), Nu = 0):
        Vc = max(0.17, 0.66·ρw^(1/3)) · λ·√f'c·bw·d
  * When Av < Av,min (Table 22.5.5.1 row (c), Nu = 0):
      - ACI 318-19 & CIRSOC 201-2025 (no positive row-(c) floor):
            Vc = 0.66·λs·λ·ρw^(1/3)·√f'c·bw·d,   λs = min(1, √(2 / (1 + 0.004·d)))
            -> Total Vn drops up to -51.8% SI at d = 1500 mm, ρw^(1/3) = 0.14.
      - ACI 318-25 (§22.5.5.1.1 adds positive floor 0.083·λ·√f'c·bw·d SI / 1.0·λ·√f'c·bw·d US,
        except net axial tension and specified seismic provisions):
            Vc = max(0.083, 0.66·λs·ρw^(1/3)) · λ·√f'c·bw·d
            -> Limits the zero-axial d = 1500 mm total Vn drop to -37.5% SI (-36.36% US).

  Applicability notes:
    1. Where §9.6.3.1 mandates Av ≥ Av,min (e.g., beams with Vu > 0.5·φ·Vc and not exempt),
       a layout with Av < Av,min is noncompliant regardless of computed Vn.
    2. Width-variation check (bw-Vn) holds longitudinal reinforcement ratio ρw fixed (rather than
       fixed bar area As); holding As fixed further lowers ρw = As/(bw·d).
    3. Removed Tier-3 items after adversarial audit: SI-vs-US rounding drift (2.37%) and
       uncalibrated linear-blend 'drop-in fix' (raises credited resistance below Av,min without
       reliability calibration).
"""
from codecheck.expr import MM, MM2, MPA, N, ONE, SQRT_MPA, Num, Sym, max_, sqrt
from codecheck.spec import Example, Piecewise, Source, Spec, Var, vars_

fc = Sym("fc")      # concrete strength f'c [MPa]
fyt = Sym("fyt")    # stirrup yield strength [MPa]
bw = Sym("bw")      # web width [mm]
d = Sym("d")        # effective depth [mm]
s = Sym("s")        # stirrup spacing [mm]
Av = Sym("Av")      # stirrup area within spacing s [mm²]
r = Sym("r")        # cube root of reinforcement ratio ρw^(1/3) [-]
lam = Sym("lam")    # lightweight concrete factor λ [-]

V = vars_(
    Var("fc", MPA, 32, 68, desc="f'c (MPa, in √f'c-governed Av,min regime 31.87 < f'c ≤ 68.89 MPa)"),
    Var("fyt", MPA, choices=(420,), desc="stirrup yield strength fyt (MPa, §22.5.3.3 cap)"),
    Var("bw", MM, 250, 800, desc="beam web width bw (mm)"),
    Var("d", MM, 300, 1500, desc="beam effective depth d (mm, > 250 mm so λs < 1)"),
    Var("s", MM, 150, 300, desc="stirrup spacing s (mm)"),
    Var("Av", MM2, 50, 500, desc="provided shear reinforcement Av within spacing s (mm²)"),
    Var("r", ONE, "0.14", "0.25", desc="ρw^(1/3) (ρw = r³ ∈ [0.00274, 0.0156])"),
    Var("lam", ONE, choices=(1,), desc="normalweight concrete λ = 1"),
)

lam_s = sqrt(Num(2) / (Num(1) + Num("0.004", ONE / MM) * d))
Av_min = Num("0.062", SQRT_MPA) * sqrt(fc) * bw * s / fyt
Vc_ab = max_(Num("0.17", SQRT_MPA), Num("0.66", SQRT_MPA) * r) * lam * sqrt(fc) * bw * d
Vc_c_19 = Num("0.66", SQRT_MPA) * lam_s * lam * r * sqrt(fc) * bw * d
Vc_c_25 = max_(Num("0.083", SQRT_MPA), Num("0.66", SQRT_MPA) * lam_s * r) * lam * sqrt(fc) * bw * d
Vs_term = Av * fyt * d / s

fc_crit = (Av * fyt / (Num("0.062", SQRT_MPA) * bw * s)) ** 2
bw_crit = Av * fyt / (Num("0.062", SQRT_MPA) * sqrt(fc) * s)

# 1. ACI 318-19 & CIRSOC 201-2025 (uncapped row (c)) [Tier 2]
shear_Av_Vc = Piecewise(
    "22.5.5.1/Av-Vc", "[Tier 2] ACI 318-19 & CIRSOC 201-2025 Table 22.5.5.1: Vc across Av = Av,min",
    Source("ACI 318M-19 Table 22.5.5.1; CIRSOC 201-2025 Tabla 22.5.5.1"), "Vc", N, "Av",
    [("Av,min", Av_min)],
    [("row (c): Av < Av,min", Vc_c_19),
     ("rows (a)/(b): Av ≥ Av,min", Vc_ab)],
    monotone="increasing",
)

shear_Av_Vn = Piecewise(
    "22.5.5.1/Av-Vn", "[Tier 2] ACI 318-19 & CIRSOC 201-2025: calculated Vn = Vc + Vs across Av = Av,min",
    Source("ACI 318M-19 §22.5.1.1, Table 22.5.5.1, §9.6.3.4; CIRSOC 201-2025"), "Vn", N, "Av",
    [("Av,min", Av_min)],
    [("row (c): Av < Av,min", Vc_c_19 + Vs_term),
     ("rows (a)/(b): Av ≥ Av,min", Vc_ab + Vs_term)],
    monotone="increasing",
)

shear_fc_Vn = Piecewise(
    "22.5.5.1/fc-Vn-318-19", "[Tier 2] ACI 318-19 & CIRSOC 201-2025: calculated Vn drops up to 51.8% as f'c crosses fc,crit",
    Source("ACI 318M-19 Table 22.5.5.1 & §9.6.3.4; CIRSOC 201-2025"), "Vn", N, "fc",
    [("fc,crit where Av = Av,min", fc_crit)],
    [("Av ≥ Av,min (rows a/b + Vs)", Vc_ab + Vs_term),
     ("Av < Av,min (row c + Vs, uncapped)", Vc_c_19 + Vs_term)],
    monotone="increasing",
)

shear_bw_Vn = Piecewise(
    "22.5.5.1/bw-Vn-318-19", "[Tier 2] ACI 318-19 & CIRSOC 201-2025: calculated Vn drops as bw crosses bw,crit (fixed Av, ρw)",
    Source("ACI 318M-19 Table 22.5.5.1 & §9.6.3.4; CIRSOC 201-2025"), "Vn", N, "bw",
    [("bw,crit where Av = Av,min", bw_crit)],
    [("Av ≥ Av,min (rows a/b + Vs)", Vc_ab + Vs_term),
     ("Av < Av,min (row c + Vs, uncapped)", Vc_c_19 + Vs_term)],
    monotone="increasing",
)

# 2. ACI 318-25 (§22.5.5.1.1 adds 0.083·λ·√f'c·bw·d SI floor for Nu ≥ 0 non-seismic) [Tier 2]
shear_fc_Vn_25 = Piecewise(
    "22.5.5.1.1/fc-Vn-318-25",
    "[Tier 2] ACI 318M-25 §22.5.5.1.1 (with 0.083 floor): residual Vn drop is 37.5% SI as f'c crosses fc,crit",
    Source("ACI 318M-25 §22.5.5.1.1, Table 22.5.5.1, §9.6.3.4"), "Vn", N, "fc",
    [("fc,crit where Av = Av,min", fc_crit)],
    [("Av ≥ Av,min (rows a/b + Vs)", Vc_ab + Vs_term),
     ("Av < Av,min (row c with 0.083 floor + Vs)", Vc_c_25 + Vs_term)],
    monotone="increasing",
)

examples = [
    Example(shear_Av_Vc, {"fc": 36, "fyt": 420, "bw": 400, "d": 1000, "s": 200, "Av": 71, "r": "0.16", "lam": 1},
            408000.0, 1e-4, "ACI 318M-19 Table 22.5.5.1(a) at Av = 71 mm² ≥ Av,min"),
    Example(shear_Av_Vc, {"fc": 36, "fyt": 420, "bw": 400, "d": 1000, "s": 200, "Av": 70, "r": "0.16", "lam": 1},
            160289.1, 1e-3, "ACI 318M-19 Table 22.5.5.1(c) at Av = 70 mm² < Av,min"),
    Example(shear_fc_Vn_25, {"fc": 36, "fyt": 420, "bw": 400, "d": 1500, "s": 200, "Av": 70, "r": "0.14", "lam": 1},
            519300.0, 1e-3, "ACI 318M-25 §22.5.5.1.1 floor governs at d=1500 mm, r=0.14 (Vc=0.083√f'c·bw·d + Vs)"),
]

SPEC = Spec(
    name="aci318_19_shear",
    code="ACI 318-19 / 318-25 & CIRSOC 201-2025 (One-Way Shear)",
    vars=V,
    items=[shear_Av_Vc, shear_Av_Vn, shear_fc_Vn, shear_bw_Vn, shear_fc_Vn_25],
    examples=examples,
)
