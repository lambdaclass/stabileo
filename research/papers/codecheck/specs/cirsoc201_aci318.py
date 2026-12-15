"""Derived against parent: CIRSOC 201-2025 §11.6.1 against ACI 318-19 §11.6.1.

CIRSOC 201-2025 p. 233 (rendered page of the official PDF, see docs/errata/INTI-CIRSOC-erratas-verificadas-es.md §3):
    Vu ≤ 0,04 φ αc λ √f'c Acv   [N, MPa, mm²], αc = 0,25 (hw/lw ≤ 1,5) to 0,17 (hw/lw ≥ 2,0), §11.5.4.3
ACI 318-19 §11.6.1, US units, as quoted by StructurePoint (2019); the standard itself is paid:
    Vu ≤ 0.5 φ αc λ √f'c Acv    [lb, psi, in²], αc = 3 to 2
The parent is converted to SI and the two thresholds must agree.
"""
from codecheck.expr import MM2, MPA, N, ONE, SQRT_MPA, Num, Sym, sqrt
from codecheck.spec import Agreement, Source, Spec, Var, vars_

fc, Acv, phi, lam = Sym("fc"), Sym("Acv"), Sym("phi"), Sym("lam")
PSI_PER_MPA = Num("145.0377")
MM2_PER_IN2 = Num("645.16")
N_PER_LB = Num("4.4482216")

V = vars_(
    Var("fc", MPA, 20, 60, desc="f'c"),
    Var("Acv", MM2, 100000, 10000000),
    Var("phi", ONE, choices=("0.75",)),
    Var("lam", ONE, choices=(1, "0.75")),
)


def cirsoc(ac):
    return Num("0.04", SQRT_MPA) * phi * Num(ac) * lam * sqrt(fc) * Acv


def aci(ac):  # inputs converted to psi and in², output to N
    return Num("0.5") * phi * Num(ac) * lam * sqrt(fc * PSI_PER_MPA) * (Acv / MM2_PER_IN2)


items = [
    Agreement(f"11.6.1/{name}", f"Wall shear threshold for minimum reinforcement, {name} walls: CIRSOC 201 equals ACI 318 in SI",
              cirsoc(ac_si), Source("CIRSOC 201-2025 §11.6.1", 233),
              aci(ac_us), Source("ACI 318-19 §11.6.1 (US units, via StructurePoint 2019)"),
              b_scale=N_PER_LB, unit_check=False)
    for name, ac_si, ac_us in (("squat (hw/lw ≤ 1.5)", "0.25", 3), ("slender (hw/lw ≥ 2)", "0.17", 2))
]

SPEC = Spec(name="cirsoc201-aci318", code="CIRSOC 201-2025 vs ACI 318-19", vars=V, items=items)
