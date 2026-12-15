"""CIRSOC 301-2018, chapters E and F, and Table B.4.1b.

Transcribed from the rendered pages of the official PDF (INTI, 340 pages). Page numbers are PDF pages.
Stresses in MPa, lengths in cm, moments in kNm, as the code writes them.
"""
from codecheck.expr import CM, CM3, KNM, MPA, ONE, PI, SQRT_MPA, Num, Scale, Sym, max_, min_, rpow, sqrt
from codecheck.spec import Agreement, Declaration, Example, Piecewise, Source, Spec, Var, vars_

S = {n: Sym(n) for n in "Fy Fyf Fr lc slr Cb rt Lb lam Sx sf kc d bf tf tw".split()}
Fy, Fyf, Fr, lc, slr, Cb, rt, Lb, lam, Sx, sf, kc = (S[n] for n in "Fy Fyf Fr lc slr Cb rt Lb lam Sx sf kc".split())
d, bf, tf, tw = S["d"], S["bf"], S["tf"], S["tw"]
bt, Rs, Sy, sfy, lamw, sfb, Dt, xb = (Sym(n) for n in "bt Rs Sy sfy lamw sfb Dt xb".split())
mob, kv, ah, hw = Sym("mob"), Sym("kv"), Sym("ah"), Sym("hw")

E = Num(200000, MPA)  # A.3
G = Num(77200, MPA)  # A.3
k3 = Scale("0.001")  # the code's (10)^-3

V = vars_(
    Var("Fy", MPA, 235, 450, desc="yield stress (F-24 to F-45)"),
    Var("Fyf", MPA, 235, 450, desc="flange yield stress"),
    Var("Fr", MPA, choices=(69, 114), desc="flange residual stress: 69 rolled, 114 welded"),
    Var("lc", ONE, "0.05", 4, desc="λc, slenderness factor"),
    Var("slr", ONE, 5, 300, desc="kL/r"),
    Var("Cb", ONE, 1, 3),
    Var("rt", CM, 1, 20),
    Var("Lb", CM, 10, 5000, desc="unbraced length"),
    Var("lam", ONE, 1, 60, desc="flange slenderness b/t"),
    Var("Sx", CM3, 20, 20000),
    Var("sf", ONE, "1.05", "1.25", desc="shape factor Zx/Sx"),
    Var("kc", ONE, "0.35", "0.763"),
    Var("d", CM, 10, 100, desc="I-section depth"),
    Var("bf", CM, 5, 50),
    Var("tf", CM, "0.4", 5),
    Var("tw", CM, "0.3", 3),
    Var("bt", ONE, 1, 60, desc="b/t or d/t of an unstiffened element"),
    Var("Rs", ONE, "0.2", "1.5", desc="Sxt/Sxc"),
    Var("Sy", CM3, 5, 5000),
    Var("sfy", ONE, "1.5", "1.6", desc="Zy/Sy, I-section about the weak axis"),
    Var("lamw", ONE, 10, 300, desc="web slenderness h/tw"),
    Var("sfb", ONE, "1.1", "1.3", desc="Z/S, box section"),
    Var("Dt", ONE, 5, 400, desc="D/t of a round tube"),
    Var("xb", ONE, 1, 2000, desc="Lb·d/t² of a rectangular bar"),
    Var("mob", ONE, "0.05", 20, desc="Mob/My, single angle"),
    Var("kv", ONE, choices=("1.2", 5), desc="web shear buckling coefficient: 1.2 tees and angles, 5 unstiffened"),
    Var("ah", ONE, "0.3", 6, desc="a/h, stiffener spacing over web depth"),
    Var("hw", ONE, 10, 345, desc="h/tw of a stiffened I-girder web (bounded by F.13.3 and F.13.4)"),
)

# ---------------------------------------------------------------- E.3 (pp. 97-98)

E3_lc = Piecewise(
    "E.3-λc", "E.3 flexural buckling, λc form", Source("E.3 (E.3.2), (E.3.3)", 97), "Fcr", MPA, "lc",
    [("1.5", Num("1.5"))],
    [("(a) E.3.2", rpow(Num("0.658"), lc ** 2) * Fy), ("(b) E.3.3", Num("0.877") / lc ** 2 * Fy)],
    monotone="decreasing")

Fe = PI ** 2 * E / slr ** 2  # (E.3.4a)
E3_slr = Piecewise(
    "E.3-kL/r", "E.3 flexural buckling, kL/r form", Source("E.3 (E.3.2a), (E.3.3a)", 97), "Fcr", MPA, "slr",
    [("4.71√(E/Fy)", Num("4.71") * sqrt(E / Fy))],
    [("(a) E.3.2a", rpow(Num("0.658"), Fy / Fe) * Fy), ("(b) E.3.3a", Num("0.877") * Fe)],
    monotone="decreasing")

E3_same = Agreement(
    "E.3/two-forms", "E.3: the λc form and its 'equivalent' kL/r form give the same Fcr",
    E3_lc, Source("E.3 (E.3.2)-(E.3.4)", 97), E3_slr, Source("E.3 (E.3.2a), (E.3.3a)", 97),
    a_subst={"lc": slr / PI * sqrt(Fy / E)})

# ---------------------------------------------------------------- F.2, compact rolled I-sections (pp. 129-132)

h = d - 2 * tf
geo = {
    "gA": 2 * bf * tf + h * tw,
    "gIy": (2 * tf * bf ** 3 + h * tw ** 3) / 12,
    "gSx": (bf * d ** 3 - (bf - tw) * h ** 3) / 12 * 2 / d,
    "gZx": bf * tf * (d - tf) + tw * h ** 2 / 4,
    "gJ": (2 * bf * tf ** 3 + (d - tf) * tw ** 3) / 3,
    "gCw": tf * bf ** 3 * (d - tf) ** 2 / 24,
}
gA, gIy, gSx, gZx, gJ, gCw = (Sym(n) for n in "gA gIy gSx gZx gJ gCw".split())
gry = sqrt(gIy / gA)
FL2 = min_(Fy - Num(69, MPA), Fy)  # F.2: FL = min(Fyf - Fr, Fyw), Fr = 69 rolled
X1 = PI / gSx * sqrt(E * G * gJ * gA / 2)  # (F.2.4c)
X2 = 4 * gCw / gIy * (gSx / (G * gJ)) ** 2  # (F.2.4d)
Lp2 = Num("1.76") * gry * sqrt(E / Fy)  # (F.2.5a)
Lr2 = gry * X1 / FL2 * sqrt(1 + sqrt(1 + X2 * FL2 ** 2))  # (F.2.6a)
Mp2 = Fy * gZx * k3  # (F.2.1)
Mr2 = FL2 * gSx * k3  # (F.2.7a)
Mcr2 = k3 * Cb * gSx * X1 * sqrt(Num(2)) / (Lb / gry) * sqrt(1 + X1 ** 2 * X2 / (2 * (Lb / gry) ** 2))  # (F.2.4a)
Mcr2_first = k3 * Cb * PI / Lb * sqrt(E * gIy * G * gJ + (PI * E / Lb) ** 2 * gIy * gCw)  # (F.2.4a), first form

F2 = Piecewise(
    "F.2.2", "F.2.2 lateral-torsional buckling, compact I-section", Source("F.2.2 (F.2.1)-(F.2.3)", 129), "Mn", KNM,
    "Lb", [("Lp", Lp2), ("Lr", Lr2)],
    [("(a) F.2.1", Mp2),
     ("(b) F.2.2", min_(Cb * (Mp2 - (Mp2 - Mr2) * ((Lb - Lp2) / (Lr2 - Lp2))), Mp2)),
     ("(c) F.2.3", min_(Mcr2, Mp2))],
    monotone="decreasing")

F2_forms = Agreement(
    "F.2.4a/two-forms", "F.2.4a: the two printed forms of Mcr are equal",
    Mcr2_first, Source("F.2.4a, first form", 130), Mcr2, Source("F.2.4a, second form with X1, X2", 130))

# ---------------------------------------------------------------- F.3 flange local buckling (pp. 132-133, Table B.4.1b p. 76)

Mp3 = Fy * sf * Sx * k3
lpf = Num("0.38") * sqrt(E / Fy)  # Table B.4.1b, cases 11 and 12

FL_rolled_B41 = Num("0.7") * Fy  # Table B.4.1b note (b), rolled
FL_rolled_F3 = min_(Fy - Num(69, MPA), Fy)  # F.3.2 'siendo': min(Fyf - Fr, Fyw), Fr = 69 rolled
F3_rolled = Piecewise(
    "F.3-rolled", "F.3 flange local buckling, rolled I-section, λrf with FL from Table B.4.1b note (b)",
    Source("F.3.2 (F.3.1), (F.3.2a); B.4.1b case 11 and note (b)", 132),
    "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", Num("0.83") * sqrt(E / FL_rolled_B41))],
    [("compact, F.2", Mp3),
     ("(a) F.3.1", Mp3 - (Mp3 - FL_rolled_F3 * Sx * k3) * ((lam - lpf) / (Num("0.83") * sqrt(E / FL_rolled_B41) - lpf))),
     ("(b) F.3.2a", Num("0.69") * E * Sx / lam ** 2 * k3)],
    monotone="decreasing")

lrf_own = Num("0.83") * sqrt(E / FL_rolled_F3)
F3_rolled_own = Piecewise(
    "F.3-rolled-ownFL", "F.3 flange local buckling, rolled I-section, λrf with F.3's own FL (the other reading)",
    Source("F.3.2 (F.3.1), (F.3.2a); B.4.1b case 11 with F.3's FL", 132), "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf_own)],
    [("compact, F.2", Mp3),
     ("(a) F.3.1", Mp3 - (Mp3 - FL_rolled_F3 * Sx * k3) * ((lam - lpf) / (lrf_own - lpf))),
     ("(b) F.3.2a", Num("0.69") * E * Sx / lam ** 2 * k3)],
    monotone="decreasing", reference=True)
F3_readings = Agreement(
    "F.3-rolled/two-readings", "F.3 rolled: Mn is the same whichever FL the reader puts in λrf",
    F3_rolled, Source("λrf with note (b) FL = 0.7 Fy", 76), F3_rolled_own, Source("λrf with F.3's FL = Fy − 69", 133))

FL_welded = min_(Fy - Num(114, MPA), Fy)  # same in note (b) and F.3.2, Fr = 114 welded
lrf_w = Num("0.95") * sqrt(kc * E / FL_welded)
F3_welded = Piecewise(
    "F.3-welded", "F.3 flange local buckling, welded I-section", Source("F.3.2 (F.3.1), (F.3.2b); B.4.1b case 12", 133),
    "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf_w)],
    [("compact, F.2", Mp3),
     ("(a) F.3.1", Mp3 - (Mp3 - FL_welded * Sx * k3) * ((lam - lpf) / (lrf_w - lpf))),
     ("(b) F.3.2b", Num("0.9") * E * kc * Sx / lam ** 2 * k3)],
    monotone="decreasing")

FL_same = Agreement(
    "FL/two-definitions", "FL for rolled sections: Table B.4.1b note (b) and F.2/F.3 give the same value",
    FL_rolled_B41, Source("Table B.4.1b note (b)", 76), FL_rolled_F3, Source("F.2.7 / F.3.2 'siendo'", 132))

# ---------------------------------------------------------------- F.5 slender-web girders (p. 140)

Lp5 = Num("1.10") * rt * sqrt(E / Fyf)  # (F.5.5a)
Lr5 = PI * rt * sqrt(E / (Fyf - Fr))  # (F.5.5b)
F5 = Piecewise(
    "F.5.2", "F.5.2 lateral-torsional buckling, slender-web girder", Source("F.5.2 (F.5.3)-(F.5.5)", 140), "Fcr", MPA,
    "Lb", [("Lp", Lp5), ("Lr", Lr5)],
    [("(a) not critical", Fyf),
     ("(b) F.5.3", min_(Cb * (Fyf - (Fyf - Fr) * ((Lb - Lp5) / (Lr5 - Lp5))), Fyf)),
     ("(c) F.5.4", min_(Num(1970000, MPA) * Cb / (Lb / rt) ** 2, Fyf))],
    monotone="decreasing")

F5_fixed = Piecewise(
    "F.5.2-fixed", "F.5.2 with AISC 360's continuous F.5.3 (proposed fix, not the code's text)",
    Source("F.5.2, AISC 360 (F5-3) form", 140), "Fcr", MPA, "Lb", [("Lp", Lp5), ("Lr", Lr5)],
    [("(a) not critical", Fyf),
     ("(b) AISC form", min_(Cb * (Fyf - Fr * ((Lb - Lp5) / (Lr5 - Lp5))), Fyf)),
     ("(c) F.5.4", min_(Num(1970000, MPA) * Cb / (Lb / rt) ** 2, Fyf))],
    monotone="decreasing", reference=True)


# ---------------------------------------------------------------- E.7.1 Qs, unstiffened slender elements (pp. 121-123)

r = sqrt(Fy / E)
Qs = []
for key, case, page, lo, hi, a, b_, c, kcE in (
        ("a", "rolled flanges, case 1", 121, "0.56", "1.03", "1.415", "0.74", "0.69", False),
        ("b", "welded flanges, case 2", 121, "0.64", "1.17", "1.415", "0.65", "0.90", True),
        ("c", "single angles, case 3", 122, "0.45", "0.91", "1.34", "0.76", "0.53", False),
        ("d", "tee stems, case 4", 123, "0.75", "1.03", "1.908", "1.22", "0.69", False)):
    sk = sqrt(E * kc / Fy) if kcE else sqrt(E / Fy)
    slope = sqrt(Fy / (kc * E)) if kcE else r
    elastic = Num(c) * E * (kc if kcE else 1) / (Fy * bt ** 2)
    Qs.append(Piecewise(
        f"E.7.1-{key}", f"E.7.1({key}) Qs, {case}", Source(f"E.7.1({key})", page), "Qs", ONE, "bt",
        [(f"{lo}√", Num(lo) * sk), (f"{hi}√", Num(hi) * sk)],
        [("Qs = 1", Num(1)), ("linear", min_(Num(a) - Num(b_) * bt * slope, Num(1))),
         ("elastic", min_(elastic, Num(1)))],
        monotone="decreasing"))

# ---------------------------------------------------------------- F.4.6 FL for I-sections with non-compact webs (p. 135)

F46 = Piecewise(
    "F.4.6", "F.4.6 FL against Sxt/Sxc", Source("F.4.6a, F.4.6b", 135), "FL", MPA, "Rs",
    [("0.7", Num("0.7"))],
    [("(2) F.4.6b", max_(Fyf * Rs, Num("0.5") * Fyf)), ("(1) F.4.6a", min_(Fyf - Fr, Fyf))],
    monotone="increasing")

# ---------------------------------------------------------------- F.6 weak-axis I-sections (pp. 142-143, B.4.1b case 14)

Mp6 = min_(Fy * sfy * Sy * k3, Num("1.5") * Fy * Sy * k3)
lpf6, lrf6 = Num("0.38") * sqrt(E / Fy), Num("1.00") * sqrt(E / Fy)
F6 = Piecewise(
    "F.6.2", "F.6.2 flange local buckling, weak axis", Source("F.6.2, F.6.3; B.4.1b case 14", 142), "Mn", KNM, "lam",
    [("λpf", lpf6), ("λrf", lrf6)],
    [("compact", Mp6),
     ("(b) F.6.2", Mp6 - (Mp6 - Num("0.7") * Fy * Sy * k3) * ((lam - lpf6) / (lrf6 - lpf6))),
     ("(c) F.6.3", Num(138000, MPA) / lam ** 2 * Sy * k3)],
    monotone="decreasing")

# ---------------------------------------------------------------- F.7.4 web local buckling of box sections (p. 147, B.4.1b case 21 p. 77)

FL_box = min_(Fy - Num(114, MPA), Fy)  # general symbol list: min(Fyf - Fr, Fyw); box sections are welded
lpw = Num("3.76") * sqrt(E / Fy)
lrw_table = Num("5.70") * sqrt(E / FL_box)  # Table B.4.1b case 21 as printed
lrw_example = Num(2550, SQRT_MPA) / sqrt(Fy)  # INTI Ejemplos, Ej. 16 p. 117: 5.70 √(E/Fy)
Mp7, Mr7 = Fy * sfb * Sx * k3, Fy * Sx * k3  # (F.7.17)
F7 = Piecewise(
    "F.7.4", "F.7.4 web local buckling, box section (F.7.16 as printed)", Source("F.7.16; B.4.1b case 21", 147),
    "Mn", KNM, "lamw", [("λpw", lpw), ("λrw", lrw_table)],
    [("compact", Mp7),
     ("F.7.16", min_(Mp7 - (Mp7 - Mr7) * ((lamw - lpw) / (lrw_table - lamw)), Mp7)),
     ("beyond λrw: no rule", Mr7)],  # F.7 covers compact and non-compact webs only
    monotone="decreasing")
F7_fixed = Piecewise(
    "F.7.4-fixed", "F.7.4 with denominator λrw − λpw (proposed fix)", Source("F.7.16, corrected"), "Mn", KNM,
    "lamw", [("λpw", lpw), ("λrw", lrw_table)],
    [("compact", Mp7),
     ("F.7.16 fixed", min_(Mp7 - (Mp7 - Mr7) * ((lamw - lpw) / (lrw_table - lpw)), Mp7)),
     ("beyond λrw: no rule", Mr7)],
    monotone="decreasing", reference=True)
F7_same = Agreement(
    "F.7.16/printed-vs-fixed", "F.7.16 as printed equals F.7.16 with denominator λrw − λpw",
    F7, Source("F.7.16 as printed", 147), F7_fixed, Source("F.7.16 with λrw − λpw"))
LRW_same = Agreement(
    "B.4.1b-21/λrw", "Box webs: Table B.4.1b case 21 λrw equals the λrw INTI's worked example uses",
    lrw_table, Source("Table B.4.1b case 21: 5.70√(E/FL)", 77), lrw_example,
    Source("INTI Ejemplos 301-2018, Ej. 16 p. 117: 2550/√Fy"))

# ---------------------------------------------------------------- F.8 round tubes (p. 148, B.4.1b case 23)

kk = 1 - 2 / Dt
ZS = 16 * (1 - kk ** 3) / (3 * PI * (1 - kk ** 4))  # Z/S of a round tube from D/t
Mp8 = Fy * ZS * Sx * k3
F8 = Piecewise(
    "F.8.2", "F.8 local buckling, round tube", Source("F.8.1-F.8.3; B.4.1b case 23", 148), "Mn", KNM, "Dt",
    [("λp", Num("0.07") * E / Fy), ("λr", Num("0.31") * E / Fy)],
    [("(1) F.8.1", Mp8),
     ("(2) F.8.2", (Num("0.021") * E / Dt + Fy) * Sx * k3),
     ("(3) F.8.3", Num("0.33") * E / Dt * Sx * k3)],
    monotone="decreasing")

# ---------------------------------------------------------------- F.9.3 tee flanges (p. 150, B.4.1b case 11)

My9 = Fy * Sx * k3
Mp9 = min_(Fy * sf * Sx * k3, Num("1.5") * My9)  # stem in tension: Mp ≤ 1.5 My (F.9.2)
lrf9 = Num("0.83") * sqrt(E / FL_rolled_B41)
F9 = Piecewise(
    "F.9.3", "F.9.3 flange local buckling, tee (λrf from case 11, FL from note (b))",
    Source("F.9.6, F.9.7; B.4.1b case 11", 150), "Mn", KNM, "lam",
    [("λpf", lpf), ("λrf", lrf9)],
    [("(a) compact", Mp9),
     ("(b) F.9.6", min_(Mp9 - (Mp9 - Num("0.7") * Fy * Sx * k3) * ((lam - lpf) / (lrf9 - lpf)), Num("1.5") * My9)),
     ("(c) F.9.7", Num("0.7") * E * Sx / lam ** 2 * k3)],
    monotone="decreasing")

# ---------------------------------------------------------------- F.11 rectangular bars, strong axis (p. 156)

My11 = Fy * Sx * k3
Mp11 = min_(Fy * Num("1.5") * Sx * k3, Num("1.5") * My11)  # Z = 1.5 S for a rectangle
F11 = Piecewise(
    "F.11", "F.11 rectangular bar, lateral-torsional buckling", Source("F.11.1-F.11.4", 156), "Mn", KNM, "xb",
    [("0.08E/Fy", Num("0.08") * E / Fy), ("1.9E/Fy", Num("1.9") * E / Fy)],
    [("F.11.1", Mp11),
     ("F.11.2", min_(Cb * (Num("1.52") - Num("0.274") * xb * Fy / E) * My11, Mp11)),
     ("F.11.3", min_(Num("1.9") * E * Cb / xb * Sx * k3, Mp11))],
    monotone="decreasing")

# ---------------------------------------------------------------- F.10 single angles (pp. 152-155)

F10_2 = Piecewise(
    "F.10.2", "F.10.2 single angle, lateral-torsional buckling (Mn/My against Mob/My)",
    Source("F.10.2, F.10.3", 153), "Mn/My", ONE, "mob",
    [("Mob = My", Num(1))],
    [("(a) F.10.2", (Num("0.92") - Num("0.17") * mob) * mob),
     ("(b) F.10.3", min_(Num("1.92") - Num("1.17") * sqrt(1 / mob), Num("1.5")))],
    monotone="increasing")

Qs_angle = min_(Num("0.53") * E / (Fy * bt ** 2), Num(1))  # E.7.1(c) for b/t > 0.91√(E/Fy)
lp10 = Num("0.54") * sqrt(E / Fy)
F10_3 = Piecewise(
    "F.10.3", "F.10.3 single angle, leg local buckling (Qs from E.7.1(c))",
    Source("F.10.7-F.10.9; E.7.1(c)", 155), "Mn", KNM, "bt",
    [("0.54√(E/Fy)", lp10), ("0.91√(E/Fy)", Num("0.91") * sqrt(E / Fy))],
    [("F.10.7", Num("1.5") * Fy * Sx * k3),
     ("F.10.8", Fy * Sx * k3 * (Num("1.5") - Num("0.93") * (bt / lp10 - 1))),
     ("F.10.9", Num("1.34") * Qs_angle * Fy * Sx * k3)],
    monotone="decreasing")

# ---------------------------------------------------------------- G.2.1 web shear (pp. 164-165)

sv = sqrt(kv * E / Fy)
G2_Cv = Piecewise(
    "G.2.1-Cv", "G.2.1 web shear coefficient Cv against h/tw", Source("G.2.3-G.2.5", 164), "Cv", ONE, "lamw",
    [("1.10√(kvE/Fyw)", Num("1.10") * sv), ("1.37√(kvE/Fyw)", Num("1.37") * sv)],
    [("a.1 G.2.3", Num(1)), ("a.2 G.2.4", Num("1.10") * sv / lamw),
     ("a.3 G.2.5", Num("1.51") * kv * E / (lamw ** 2 * Fy))],
    monotone="decreasing")


def cv_of(k):  # G.2.3-G.2.5 as one expression: the min picks a.2 or a.3 except in the 0.2 % band at 1.37
    return min_(Num(1), min_(Num("1.10") * sqrt(k * E / Fy) / hw, Num("1.51") * k * E / (hw ** 2 * Fy)))


G2_kv = Piecewise(
    "G.2.1-kv", "G.2.1 stiffened web: Cv against stiffener spacing a/h (kv by G.2.6)",
    Source("G.2.6 and the 'kv = 5 cuando (a/h) > 3,00 ó (a/h) > [260/(h/tw)]²' rule", 165), "Cv", ONE, "ah",
    [("min(3, [260/(h/tw)]²)", min_(Num(3), (Num(260) / hw) ** 2))],
    [("kv = 5 + 5/(a/h)²", cv_of(Num(5) + Num(5) / ah ** 2)), ("kv = 5", cv_of(Num(5)))],
    monotone="decreasing")

SPEC = Spec(
    name="cirsoc301", code="CIRSOC 301-2018", vars=V,
    constraints=[
        2 * tf < d, tw < bf,
        bf / (2 * tf) <= Num("0.38") * sqrt(E / Fy),  # compact flange, B.4.1b case 11 (F.2 applies)
        (d - 2 * tf) / tw <= Num("3.76") * sqrt(E / Fy),  # compact web, case 16
        Dt <= Num("0.45") * E / Fy,  # scope of F.8
        hw <= Num("11.7") * sqrt(E / Fy),  # F.13.3, a/h ≤ 1.5
        hw <= Num("0.48") * E / sqrt(Fy * (Fy + Num(114, MPA))),  # F.13.4, a/h > 1.5; both kept so witnesses hold either way
    ],
    derived=geo,
    items=[F2, F2_forms, F3_rolled, F3_readings, FL_same, F46, F5, F6,
           F7, F7_fixed, F7_same, LRW_same, F9, F10_2, G2_kv],
    examples=[
        Example(E3_lc, {"lc": "1.31", "Fy": 235}, 114.6, 0.005, "INTI Ejemplos 301-2018, p. 63 (Fcr = 114,6)"),
        Example(E3_lc, {"lc": "1.22", "Fy": 235}, 126.04, 0.005, "INTI Ejemplos 301-2018, p. 65 (Fcr = 126,04)"),
        Example(E3_lc, {"lc": "1.054", "Fy": 235}, 147.6, 0.005, "INTI Ejemplos 301-2018, p. 70 (Fcr = 147,6)"),
        Example(F5, {"Fyf": 235, "Fr": 114, "Cb": 1, "rt": "9.58", "Lb": 1000}, 143.5, 0.003,
                "INTI Ejemplos 301-2018, Ej. 15, p. 106 (Fcr = 143,5)"),
    ],
    notes=[
        ("[Tier 1 clarification] F.5 uses FL and Fr without defining them: F.5.8 needs FL, F.5.5b needs Fr, and F.5's 'siendo' gives Fr no value",
         ("F.5.3 (F.5.8), F.5.5b, p. 140-141", "general symbol list p. 33"),
         "The reader must fall back on the general list (FL = min(Fyf - Fr, Fyw); Fr = 69 rolled, 114 welded). "
         "AISC 360 F5-8 uses 0.7 Fyf here."),
        ("[Tier 1 coordination] FL for box sections is undefined, yet Table B.4.1b case 21 uses it",
         ("Table B.4.1b case 21 and note (b), p. 77", "F.7, pp. 143-147"),
         "Note (b) defines FL only for rolled sections and built-up I-sections bent about the strong axis."),
        ("[Tier 1 editorial] G.2.2 cites 'Sección G.2.1 (b)', which does not exist: G.2.1 has only item (a)",
         ("G.2.2, p. 165", "G.2.1, pp. 164-165"),
         "AISC 360-05 G2.1 had (a) rolled I-shapes exception and (b) all other webs. CIRSOC omitted (a), relabelled (b) as (a), "
         "and left G.2.2 pointing at the missing label (the intended kv = 5 reference is identifiable; G.2.2 addresses stiffened built-up girders)."),
        ("[Tier 1 clarification] kv is undefined for unstiffened webs with h/tw > 260",
         ("G.2.1 'kv', p. 165",),
         "kv = 5 is given only for 'almas sin rigidizadores transversales y con (h/tw) ≤ 260'; no other value or "
         "prohibition is stated in G.2."),
    ],
    declarations=[
        Declaration("Mr", KNM, "F.2.7a 'siendo', p. 129", Mr2),
        Declaration("Mr", MPA, "F.3.2 'siendo', p. 133", FL_rolled_F3 * Sx * k3),
    ],
)
