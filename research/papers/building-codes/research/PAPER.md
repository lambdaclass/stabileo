# Where building codes disagree

**Machine-checked axioms, lineage defects and implied reliability across the world's structural design codes**

Draft, 30 November 2026. Every number below is reproduced by `building-codes/formal/check.sh`; every claim keeps the
status it has in `building-codes/docs/` (checked, to confirm, blocked) under the source rules of `docs/METHOD.md`.

## Abstract

Structural design codes descend from a handful of mother documents (ACI 318, AISC 360, ASCE 7 and NEHRP, the
Eurocodes, the Soviet SNiP line, the British standards) through national derivatives that copy, convert, mix and
freeze them. We treat the codes as formulas that should respect a few engineering axioms (asking for more never gives
less, a stronger material never resists less, a curve does not jump where the physics does not, a unit conversion
rounds towards safety), search for violations with an SMT solver, and re-check each witness and each general
statement in the Lean 4 kernel. On the formulas we have encoded, the search rediscovers known errata on its own and
finds new defects in mother codes and in derivatives. We then follow defects along the lineage graph (69 codes,
70 edges), and compare the families on common members: one-way shear without stirrups varies by a factor of 5.2 at
3 m depth, short-period seismic forces by up to 1.9, and the reliability index implied by twelve gravity formats under
one statistical model ranges from 2.1 to 4.5. Each defect comes with a repair that the kernel proves never less safe
than the original.

## 1. Corpus and method

**Corpus.** `building-codes/docs/` documents about 70 codes in force or announced, with inputs, process, checks and
outputs per code, the lineage graph (`docs/README.md`) and per-value statuses. Seven code families run in Stabileo
(CIRSOC 101/102/104/201/301, INPRES-CIRSOC 103, ASCE 7-22, ACI 318-19 and AISC 360-16 as checks, EN 1990–1992 and 1998,
the UK annex, TBDY 2018, TS 498/500). The CIRSOC texts are free and available verbatim; the mothers were read through
faithful copies, official commentaries and worked examples, weighed by independence.

**Tools.** The method copies the one of the companion papers in this repository: an untrusted solver proposes, a small
trusted kernel disposes.

The same pattern drives `codecheck/` (clause specs written from the official PDFs, compiled to numbers, Z3 and Lean);
this paper's checks start from `docs/` and cover mother codes, cross-code comparisons and the lineage, so the two
overlap only on CIRSOC 201 and 301, where they agree (section 2).

| Step | Tool | Output |
|---|---|---|
| Encode a clause as a piecewise formula with its domain of application | Python, Z3 terms | `formal/axioms.py`, `formal/claims.py` |
| Ask for a violation of an axiom inside the domain | Z3 (nonlinear real arithmetic) | `sat` with a witness, or `unsat` (no violation exists) |
| Round the witness to short decimals and re-solve | Z3 | exact rational witness in `formal/certificates/axioms.json` |
| Re-check the witness; prove general statements and repairs | Lean 4 with Mathlib | `lean/BuildingCodes/Axioms.lean` (repository root), no `sorry` |
| Real powers outside Z3 (0.658^x, z^(2/α)) | interval arithmetic (mpmath) | enclosures of the exact value |
| Implied reliability | FORM, cross-checked by direct numerical integration | `formal/crosscode.py` |

Curry–Howard is what makes the last step a check rather than a second opinion: a Lean theorem is a type, and a proof
is a program of that type, so the kernel accepting `taper_never_below_cirsoc` means that a program exists turning
any live load into a proof that the repaired partition rule is at least the original one.

## 2. Engineering axioms

| Id | Code | Axiom | Verdict | Witness or statement | Magnitude | Lean |
|---|---|---|---|---|---|---|
| AX1 | ASCE 7-22 §4.3.2 | more live load, more total load | **violated** | L0 = 3.80 → 4.00 kN/m² lowers L0 + partitions from 4.52 to 4.00 | up to −16 % | `asce_not_monotone` |
| AX1 | CIRSOC 101-2025 §4.3.2 | same | **violated** (inherited) | 3.85 → 3.86 kN/m²: 4.60 → 3.86 | −16 % | `cirsoc_drop_size` |
| AX1 | EN 1991-1-1 6.3.1.2(8) | same | holds | partitions added with no cut-off | — | — |
| AX2 | ASCE 7-22 §7.3.3 | design snow continuous in roof slope | **violated** | pg = 1 kN/m², Ce = Ct = Cs = 1: 14.9° → 15° drops 1.00 → 0.70 | −30 % (−37 % with Ce = 0.9) | `asce_snow_cliff` |
| AX2 | CIRSOC 104-2005 §3.4 | same | **violated** (inherited, plus a gable threshold at 21/W + 0.5 degrees and a definition of low slope as ≤ 15° in Ch. 1 against < 15° in §3.4) | as above | −30 % | `cirsoc_snow_cliff` |
| AX2 | EN 1991-1-3 | same | holds | μ1 continuous | — | — |
| AX3 | CIRSOC 301-2018 F.5.3–F.5.4 | LTB curve continuous at Lr | **violated** (erratum E-02, rediscovered) | jump Cb·(Fyf − 2Fr); F-36 welded 114 against 241 MPa | −53 % | `cirsoc_F53_jumps` |
| AX3 | AISC 360-16 F5-3–F5-4 | same | holds for every steel and section | — | — | `aisc_F5_continuous` |
| AX4 | AISC 360-16 F3, Table B4.1b case 10 | FLB curve continuous at λrf (rolled) | **violated**, latent | F3-1 gives 0.7·Fy·Sx, F3-2 gives 0.9·kc·Fy·Sx | −2 % (kc 0.76) to −55 % (kc 0.35) | `aisc_F3_rolled_drops` |
| AX4 | CIRSOC 301-2018 F.3 (LRFD 1999 form) | same | holds within 0.2 % with one FL; jumps by up to 17 % with the two FLs printed (E-03, found by `codecheck`) | 0.69/0.83² = 1.0016 | — | `cirsoc_F3_rolled_continuous` |
| AX5 | ACI 318-02 to 318-14 (beams allowed down to εt = 0.004) | stronger grade, same area, not weaker | **violated** | f'c 25, ρ = 1.4 %: 500 → 550 MPa lowers φMn, both beams allowed | −2.2 % | `aci14_stronger_grade_weaker` |
| AX5 | ACI 318-19 and CIRSOC 201-2025 (9.3.3.1, 8.3.3.1: beams and slabs tension-controlled) | same | holds for beams (Z3, and for every input in Lean) | — | — | `aci19_tension_controlled_monotone` |
| AX5 | EN 1992-1-1 | stronger grade not weaker (x/d ≤ 0.45) | holds for every input | — | — | `en_stronger_grade_stronger` |
| AX9 | partition allowances with a cut-off: ASCE 7-22, CIRSOC 101-2025, NCh 1537, KDS 41 12 00, REP-2021, German annex | more live load, more total load | **violated** in all six | one theorem for any allowance p > 0 that vanishes above a cut-off | up to the allowance | `cutoff_not_monotone` |
| AX9 | SP 20.13330 live load factor 1.3 below 2.0 kPa, 1.2 above | more load, more design load | **violated** | 1.99 kPa × 1.3 = 2.59 > 2.10 × 1.2 = 2.52 | −7.7 % at 2.0 | `sp20_factor_step` |
| AX9 | TCVN 2737:2023 (derived from SP 20) | same | holds: 1.3 on every floor load | — | — | `tcvn_monotone` |
| AX9 | GB 55001, γQ 1.4 for industrial floors above 4 kN/m² | same | **violated** | 4.00 × 1.5 = 6.00 > 4.25 × 1.4 = 5.95 | −6.7 % at 4.0 | `gb_factor_step` |
| AX9 | TBDY 2018 4.7.4 torsional amplification | more irregular, not less torsion | **violated** | (ηbi/1.2)² = 2.78 at ηbi = 2.0, then 1.0 above | −64 % of the eccentricity | `tbdy_torsion_step` |
| AX6 | ACI 318-19 Table 22.5.5.1 | Vc continuous in Av | jumps by 1/λs at Av,min | d = 1750 mm: λs = 1/2, Vc halves one stirrup below Av,min | ×2 | `aci_shear_cliff` |
| AX7 | ACI 318-19 SI | conversions round towards safety | 0.17 for 2√f'c rounds up; 0.66 and 0.33 round down | exact 0.16606, 0.66425, 0.33212 | +2.4 % unsafe | `aci_017_unsafe` |
| AX7 | CIRSOC 201-2005 | same | 1/6 is closer (+0.36 %) | — | — | `cirsoc_sixth_closer` |
| AX7 | CIRSOC 201-2025 §11.6.1 | same | 0.04·φ·αc, converted twice (erratum E-01) | 0.5/0.04 = 12.5 | threshold 12 times lower (conservative) | `e01_sicoefficient` |
| AX7 | CIRSOC 102-2025 | same | wall minimum 0.75 kN/m² below 16 psf; roof 0.40 above 8 psf; Kz floor at 5 m above 15 ft | — | −2.1 % on walls | `cirsoc_wall_minimum_low` |

**An independent pipeline agrees.** `codecheck/` at the root of this repository (F. Carrone) starts from the official
CIRSOC PDFs rather than from `docs/`, reproduces INTI's worked examples before checking anything, and runs generic
continuity, ordering, monotonicity, unit and agreement checks. It finds the same three CIRSOC errata with its own
witnesses: E-01 (the wall threshold, 92 % below ACI 318-19 in SI), E-02 (F.5.2 discontinuous at Lr and increasing in
Lb, a 410 % jump), and E-03 (FL defined twice, 17 % apart at Fy = 450 MPa). Its F.3 check also explains our AX4 row: the
rolled-flange curve is continuous when one FL is used, and jumps by up to 17 % with the two FLs the text prints. It adds
two findings outside our set: sub-0.05 % gaps where the E.3 column curve changes branch, and Mr declared in MPa in F.3.2
while its formula gives kN·m. Two pipelines built separately, on different transcriptions, reaching the same witnesses
is the strongest check this survey has.

**What the controls say.** E-02 (the F.5.3 jump) and E-04 (CIRSOC 101's competing partition rules) were found by
hand during the audit. The axiom search finds both without being told where to look, which is the reason to trust it
on the rows nobody had flagged: the partition cut-off in the mother itself, the snow cliff in both, the strain-
dependent φ in ACI 318-02 to 318-14, and the rolled-flange jump that AISC 360-05 introduced and LRFD 1999 did not have.

**Why AX5 happens, and how the mother closed it.** Since ACI 318-02 the strength reduction factor follows the net
tensile strain, and until ACI 318-14 a beam could sit in the transition band down to εt = 0.004. A stronger bar of the
same area raises the nominal moment but deepens the neutral axis; inside the band φ falls faster than Mn rises. ACI
318-19 requires beams and slabs to be tension-controlled (9.3.3.1, 8.3.3.1, read in CIRSOC 201-2025), so φ = 0.9 and the
design moment grows with the grade (proved). The band survives for members with Pu ≥ 0.10·f'c·Ag. The Eurocode ties
ductility to x/d limits instead of to φ, and its design moment grows with the grade for every input (proved).

*Correction during this survey.* A first run checked ACI 318-19 against the older εt ≥ 0.004 limit and reported a
7.2 % drop from Grade 80 to Grade 100 and 1.0 % in CIRSOC 201-2025. Reading 9.3.3.1 in the official CIRSOC text showed
that 318-19 no longer allows those beams; the rows above replace that result.

## 3. Repairs that are never less safe

| Defect | Repair | Proved in Lean |
|---|---|---|
| AX1 partitions | partitions = min(0.75, max(0, 4.60 − L0)): full allowance up to 3.85, tapering to zero at 4.60 kN/m² | `taper_monotone`, `taper_never_below_cirsoc` |
| AX2 snow | keep pm below 15°, reduce it linearly to zero at 20° | `taper_snow_never_below`; Z3: no 0.1° step drops the load by 20 % |
| AX3 F.5.3 | Fyf − Fr·(Lb − Lp)/(Lr − Lp), the AISC form | AISC form continuous: `aisc_F5_continuous` |
| AX4 F3 rolled | slender rolled flanges with 0.69·E·Sx/λ² (LRFD 1999) or λrf = 0.95·√(kc·E/FL) for both cases | `cirsoc_F3_rolled_continuous` |
| AX5 φ in the 318-02 to 318-14 derivatives | adopt ACI 318-19's tension-control requirement for beams and slabs; or, keeping the old rule, credit a bar at any lower grade: the design strength becomes the running maximum over grades | `aci19_tension_controlled_monotone`; `creditLower_monotone`, `creditLower_never_below`, `creditLower_aci14` |
| AX7 0.17 | 1/6, as CIRSOC 201-2005 printed | `cirsoc_sixth_closer` |

The cost of each repair is local: AX1 adds load only for 3.85 < L0 < 4.60 kN/m², AX2 only for slopes from 15° to 20°.

## 4. Safety against efficiency across families

The members below are the same in every code: same geometry, same nominal materials, same service loads.

### 4.1 One-way shear without stirrups (mats, footings, slabs, transfer members)

Design shear stress, f'c = fck = 25 MPa (`crosscode.py`):

| d (mm) | ρ | ACI 318-14 family | ACI 318-19 family | EN 1992-1-1 | 318-14 / 318-19 | EN / 318-19 |
|---|---|---|---|---|---|---|
| 200 | 0.2 % | 0.637 | 0.312 | 0.495 | 2.04 | 1.59 |
| 500 | 1 % | 0.637 | 0.435 | 0.573 | 1.46 | 1.32 |
| 1000 | 0.2 % | 0.637 | 0.197 | 0.305 | 3.23 | 1.54 |
| 2000 | 0.2 % | 0.637 | 0.147 | 0.270 | 4.34 | 1.84 |
| 3000 | 0.2 % | 0.637 | 0.122 | 0.258 | **5.21** | 2.11 |

ACI 318-19 added the size factor λs and the dependence on ρw for members below Av,min, after decades of tests and
failures of thick members without stirrups. Every code still on ACI 318-14 or earlier gives a 3 m mat with 0.2 % of
steel five times the design shear of the current mother. The Eurocode's k (capped at 2) and its vmin floor put it in
between. The safety question is which derived codes are still pinned before 2019 (section 5); the efficiency question
is the other way: for slabs of ordinary depth with normal steel, ACI 318-19 sits below EN by about a third.

### 4.2 Short-period seismic forces (most of the world's low-rise building stock)

Same site in the three codes (SDS = 1.0, SD1 = 0.4; for EN, ag·S = 0.4 so that the elastic plateau equals SDS); ductile
RC frame (ASCE R = 8; TBDY R = 8, D = 3; EN q = 5.85, ground type B):

| T (s) | TBDY / ASCE ELF | EN / ASCE ELF | reduction from the code's own elastic ordinate: ASCE / TBDY / EN |
|---|---|---|---|
| 0.05 | 1.71 | 1.88 | 6.2 / 3.6 / 2.6 |
| 0.10 | 1.88 | 1.62 | 8.0 / 4.3 / 3.9 |
| 0.20 | 1.45 | 1.37 | 8.0 / 5.5 / 5.9 |
| 0.40 | 1.00 | 1.37 | 8.0 / 8.0 / 5.9 |

ASCE's equivalent lateral force reaches the full R from T0 = 0.2·SD1/SDS, while TBDY lets the reduction grow from the
overstrength D at T = 0 to R at TB, and EN from 1.5 at T = 0 to q at TB. The Newmark–Hall relations, on which all three
rest, give a ductility reduction that vanishes as T → 0 and equals √(2μ − 1) in the short-period range, so TBDY and EN
follow the physics more closely; ASCE relies on overstrength and on the observed behaviour of low-rise buildings. One
to three storey frames (T ≈ 0.1 to 0.3 s) are designed for 1.2 to 1.9 times more force in TBDY than in ASCE and in its
derivatives that keep a constant R (NSR-10, E.030, SNI 1726, BCP, NEC-15 and others), on the same hazard.

### 4.3 Implied reliability of gravity formats

Steel-governed RC member in flexure, 50-year reference period. Same statistical model for every code (an assumption,
from the classical calibrations): dead load normal with bias 1.05 and COV 0.10; 50-year live load Gumbel with bias 1.00
and COV 0.25; resistance lognormal with bias 1.14 and COV 0.08. FORM, checked by direct numerical integration (largest
difference 0.019 in β).

| Format | β at L/(D+L) = 0.3 | 0.5 | 0.7 | Status of the factors |
|---|---|---|---|---|
| India IS 456, 1.5·(D + L), γs 1.15 | 4.54 | 3.65 | 3.10 | to confirm |
| Egypt ECP 203, Hong Kong, TS 500, 1.4D + 1.6L, γs 1.15 | 4.38 | 3.65 | 3.20 | checked for Hong Kong |
| ACI 318-99 factors, 1.4D + 1.7L, φ 0.90 (E.060, Thailand) | 4.30 | 3.65 | 3.24 | to confirm |
| EN 1990 6.10 alone (Germany, France, Spain) | 4.11 | 3.42 | 2.98 | checked for Germany |
| Brazil, 1.4·(D + L), γs 1.15 | 4.13 | 3.34 | 2.82 | to confirm |
| Canada NBC 2020 with CSA φs 0.85 | 3.94 | 3.36 | 2.98 | load side read |
| EN 1990 with the UK annex | 3.79 | 3.25 | 2.89 | implemented |
| ASCE 7 with ACI 318 (CIRSOC, NSR, NEC, SNI, SBC, BCP…) | 3.56 | 3.17 | 2.91 | implemented |
| China GB 55001, γs 1.11 | 3.75 | 3.17 | 2.80 | to confirm |
| Mexico City NTC 2023, group B | 3.92 | 3.17 | 2.69 | to confirm |
| EN 1990 recommended, 6.10a/b | 3.48 | 3.07 | 2.81 | implemented |
| Vietnam TCVN 2737:2023 | 2.95 | 2.60 | 2.34 | to confirm |
| Russia SP 20.13330 with SP 63 | 2.77 | 2.38 | 2.10 | to confirm |

Three things stand out. Every format loses reliability as the live load share grows, because a single factor on a
load with COV 0.25 cannot keep pace with one of COV 0.10; the formats with a high live load factor and a low dead load
factor (EN 6.10b, ASCE 1.6L) flatten the curve most. EN's recommended 6.10a/b is the least conservative of the western
formats, below EN 6.10 alone by 0.35 in β. And the Russian-line formats sit well below the rest on factors alone; their
normative loads, γn and condition factors may compensate, which only reading SP 20 and SP 63 in full will settle.

**Why the ranking does not depend on the model.** The ranking by required nominal resistance at each L/(D+L) is exact
arithmetic. For any statistical model in which the codes share the load and resistance statistics, a higher required
resistance shrinks the failure event, so the ordering of β is the same for every such model; only the gaps change.

### 4.4 Drift

On one basis (elastic drift under reduced forces, R ≈ 8 frame) the allowed drift goes from 0.0012 (E.030) and 0.0013
(NSR-10) to 0.0036 (ASCE 7) and 0.004 (IS 1893): a factor of 3.3 between codes that share the same spectral family.
No code we read justifies its value by reliability. The stiffer codes coincide with countries whose buildings are
dominated by walls (Chile, Peru), which performed well in the last great earthquakes; whether the limit caused that or
followed it is a question the natural experiment of sibling codes could answer (section 6).

### 4.5 Steel

- **Columns.** CIRSOC 301-2018 keeps φc = 0.85 from AISC LRFD 1999 with AISC's own column curve, while AISC moved to
  0.90 in 2005 on the same curve: 5.6 % more steel in every Argentine column, with no reliability argument in the text.
- **Bolted tension.** On an IPE 300 bolted by its flanges, EN 1993-1-1 gives 27 % more than AISC (0.9·Anet against
  0.75·U·An, U = 0.76). EN has no shear-lag factor for this connection; for short connections with a large
  eccentricity the gap grows. A test database would show which of the two is calibrated.

### 4.6 Wind: the speed and its factor travel together

A wind code is coherent when its load factor matches the return period and averaging of its map and whether its
pressure carries the directionality factor Kd. Taking the ASCE 7-05 service-level format (1.6·W with Kd = 0.85, that is
1.36 on the 50-year velocity pressure) as the unit, and assuming the ASCE calibration (the 700-year strength-level
pressure is about 1.6 times the 50-year one outside hurricane regions):

| Path | Speed basis | Factor | Kd in the pressure | Relative design pressure | Source and status |
|---|---|---|---|---|---|
| ASCE 7-05; NSR-10; NCh 3171 with NCh 432 | 50-year 3-s gust | 1.6 | yes | 1.00 | docs, implemented / checked |
| ASCE 7-10 to 7-22; CIRSOC 102-2025 | strength-level gust | 1.0 | yes | ≈ 1.00 by calibration | implemented |
| UBC 1997 and ASCE 7-95 format; NSR-10 and NCh 3171 alternative | 50-year | 1.3 | no | 0.96 | docs |
| Guatemala NSE 2-2024, CR6–CR7 | 50-year (2 % annual), UBC 1997 method, qs = 0.0048·V² | 1.3 | no | 0.96 | official text read (NSE 2-2024 §5.2–5.3, CR6, CR7) |
| **Guatemala, NSE 7.1-2024 §4.1.3 option: ASCE 7-22 combinations with NSE 2 loads** | 50-year | **1.0** | no | **0.74** | official text read; the reading is ours |
| Panamá REP-2021 | service level | 1.6 in ACI 318-19 §5.3 combinations | to confirm | 1.00 if Kd is applied | official (render) |
| Ecuador NEC-15 | V ≥ 21 m/s at 10 m, return period not stated in the text read | 1.0 | to confirm | below 1 unless V is a strength-level speed | to confirm |

NSE 7.1 replaces ACI 318S-19's Chapter 5 with NSE 2's loads and combinations (§4.1.1–4.1.2) and then, in §4.1.3,
permits ASCE 7-22's combinations as an option. ASCE 7-22's 1.0·W is meant for strength-level maps; with NSE 2's
50-year pressures it cuts the wind on a designer who takes the option by 23 % against NSE's own combinations, and by
about a quarter against the mother's intent. The fix is one sentence: the option applies with ASCE 7-22's wind loads,
or with W multiplied by 1.3 (`nse_wind_option_drop` in Lean).

## 5. Defects along the lineage

The lineage graph turns each change in a mother code into a question about every derivative: does it carry the old
text, the new one, or a mixture. `Inheritance.lean` decides exposure from the pinned editions in `docs/`.

### 5.1 Four ways a defect travels

| Pattern | Example | Mother | Derived | Effect |
|---|---|---|---|---|
| Mother's error inherited | E-01: 0.5·φ·αc converted twice into 0.04·φ·αc | ACI 318M-19 (probable source; to confirm on ACI's metric errata) | CIRSOC 201-2025; NSE 2024 if 318S-19 shares it (to check) | threshold 12 times lower (conservative) |
| Mother's error inherited | 0.17 for 2√f'c in the SI editions | ACI 318M / 318S | CIRSOC 201-2025 and the SI derivatives | +2.4 % on Vc; CIRSOC 201-2005 printed 1/6 |
| Mother's defect inherited | partition cut-off at 80 psf (AX1) | ASCE 7 | CIRSOC 101-2025, which adds a second rule from its 2005 text (E-04) | −16 % total load just above the cut-off |
| Mother's defect inherited | low-slope snow cliff at 15° (AX2) | ASCE 7 | CIRSOC 104-2005, with the older gable threshold 21/W + 0.5 degrees | −30 % |
| Mother corrected, derived codes pinned before | strain-dependent φ non-monotone in fy for beams (AX5) | ACI 318-02 to 318-14; fixed in 318-19 | the 12 derivatives pinned from 2002 to 2018 | −2.2 % |
| Derived code breaks the mother | E-02: F.5.3 drops the Fr term the AISC form has | AISC 360-10 F5-3 (continuous) | CIRSOC 301-2018 | −53 % near Lr |
| Derived code mixes editions | E-03: FL = 0.7Fy (AISC 360-05+) in Table B.4.1b and Fyf − Fr (LRFD 1999) in F.2–F.3 | AISC | CIRSOC 301-2018 | discontinuity at λrf, +14 % unsafe for F-36 in a band no common shape falls into |
| Derived code mixes editions | φc = 0.85 (LRFD 1999) on AISC 360-10's text | AISC | CIRSOC 301-2018 | 5.6 % more steel in columns |
| Derived code mixes editions | ACI 318-05/08 layout with ACI 318-99 load and resistance factors | ACI | E.060 (Peru), MR 2566 (Thailand) | coherent pair (1.4/1.7 with φ 0.85 shear, 0.70 columns), β 0.5 above the ASCE + ACI format (§4.3) |
| Derived code mixes editions | NSE 7.1-2024 §4.1.3 allows ASCE 7-22 combinations (1.0·W) on NSE 2's 50-year, UBC 1997 wind | ASCE 7-22, UBC 1997 | Guatemala | wind −23 % for a designer who takes the option (§4.6) |
| Derived code mixes editions | three generations: ASCE 7-05 loads and seismic, ACI 318-19, AISC 360-10 | — | REP-2021 (Panama) | to analyse clause by clause |
| Derived code better than the mother | slender rolled flanges continuous at λrf (AX4) | AISC 360-05+ broke what LRFD 1999 had | CIRSOC 301-2018 keeps the LRFD 1999 form | no jump |
| Derived code better than the mother | 1/6 instead of 0.17 | ACI 318M | CIRSOC 201-2005 | closer to exact |
| Derived code better than the mother | no reduction of one-way slabs under 5 kN/m²; Kz floored at 5 m (+1.8 %) | ASCE 7 | CIRSOC 101-2025, 102-2025 | more conservative, physically motivated |

### 5.2 Exposure to the two 2019 changes in ACI 318 (decided in Lean)

| Exposure | Codes |
|---|---|
| No size effect in one-way shear (`size_effect_exposure`) | CIRSOC 201-2005, NSR-10 Título C, DS 60, E.060, SNI 2847:2019, NSCP 2015, SBC 304-2018, CSCR-2010, Taiwan RC 2017, MR 2566, MNBC, DPT 1301/1302, PRBC 2018, NEC-15 |
| Non-monotone φ in beams (`strain_phi_exposure`) | CIRSOC 201-2005, NSR-10 Título C, DS 60, SNI 2847:2019, NSCP 2015, SBC 304-2018, CSCR-2010, Taiwan RC 2017, MNBC, DPT 1301/1302, PRBC 2018, NEC-15 |
| Both (`both_defects`) | the same twelve: every derivative pinned between ACI 318-02 and 318-14 |
| Neither (`aci19_codes_clear`) | the codes on ACI 318-19: CIRSOC 201-2025, BCP 2021, REP-2021, DBC 2021, NSE 2024 |

E.060 and MR 2566 keep ACI 318-99's constant flexural φ, so they escape the φ anomaly and keep only the missing size
effect. The φ anomaly is an efficiency and consistency defect; the size effect is a safety one, and it is the most consequential
finding of this survey: fourteen codes in force give thick members without stirrups up to five times the shear
capacity of the current mother (§4.1). Rewriting one table (22.5.5.1) in each of them closes it.

### 5.3 Parameters pinned older than the code they sit in

A window on the edition cannot see CIRSOC 301-2018's φc: the code follows AISC 360-10 but kept the 1999 value
(`phiC_window_misses_cirsoc`). The same pattern (a parameter frozen while the text around it moves) is what E-03 and
E.060 show, and what a clause-level lineage, rather than a code-level one, would catch.

### 5.4 What the sweep of the whole corpus adds

A read-only pass over every page of `docs/` and the research notes (one agent, every number recomputed, quotes with
line numbers kept in the session record) found these lineage patterns beyond the ones above. Each keeps its status;
none is promoted here.

| Pattern | Finding | Size | Status |
|---|---|---|---|
| Mother corrected, derived codes pinned before | NEHRP 2015 / ASCE 7-16 raised Fv on soft sites; NSR-10 (7-05), REP-2021 (7-05), Thailand (7-05) and the Dominican CDCRD (7-10 values inside a 7-22 code) keep the older table; TBDY took the newer one | −16 % at S1 = 0.4 and −17 % at 0.5 on site D | to confirm on ASCE 7-16 Table 11.4-2 |
| Mother corrected, derived code kept the old form | EN 1998-1:2004 replaced the ENV damping correction √(7/(2+ξ)) by √(10/(5+ξ)); INPRES-CIRSOC 103 kept ENV | +11 % at ξ = 2 % (conservative) | to confirm |
| Mother corrected, derived codes kept the old rule | ACI 318-19 made the shallow-member stirrup exemption conditional on Vu ≤ φVc; CIRSOC 201-2005 keeps it unconditional | — | to confirm in the other derivatives |
| Derived code breaks the mother | BCP 2021 (Pakistan) applies ASCE 7-16 procedures to uniform-hazard maps without the risk coefficient, the 1.1 maximum-direction factor or the fault caps, and one wind speed for every risk category | essential facilities get ordinary wind | to confirm |
| Derived code breaks the mother | CIRSOC 102-2025 takes ASCE 7-22's exposure constants but merges risk categories III and IV on ASCE 7-10's return periods | essential facilities at 1700 years where 7-16/22 use 3000 | read in the audit; the pressure ratio is not in the corpus |
| Derived code breaks the mother | E.060 (Peru) As,min = 0.22·√f'c/fy·bw·d against ACI's max(0.25·√f'c; 1.4)/fy | −28 % at f'c 21, fy 420 | one source |
| Derived code contradicts itself | KDS 41 12 00 states the wind return period as 500 years in §5.5.2 and 100 years in its definitions, with factor 1.0 | (V500/V100)² ≈ 1.2–1.3 if the shorter one is used | to confirm |
| Mixing across a country's own generations | Argentina did not repeal the 2005 CIRSOC editions: a 2005 wind speed (50-year, × 1.6) with the 2025 combinations (× 1.0), or CIRSOC 104's service-level snow with ASCE 7-22's 1.0·S | −37.5 % | arithmetic checked; no code text guards against it |
| Derived code repairs the mother | TCVN 2737:2023 removes SP 20's step (AX9); TBDY's Ra(T) adds the short-period reduction ASCE lacks (§4.2); SANS 10160-1:2019 raised its wind factor from 1.3 to 1.6; CIRSOC 102 replaced ASCE's arched-roof coefficients with wind-tunnel data | — | docs |

**A guard only two codes state.** Dubai's code ties the wind factor to the speed basis (1.6 with ASCE 7-05 speeds, 1.0
with 7-10/16 strength-level speeds), and Iran's Topic 9-1399 does the same (1.0·W at strength level, 1.6·W at service
level). Every other code in the corpus leaves the pairing implicit, and §4.6 and the Argentine row above show what that
costs. One sentence per code closes the whole family of wind and snow mixing errors.

**Safety gaps by silence.** Russia (SP 14) and Spain (NCSE-02) have no seismic drift limit for ordinary buildings; only
ASCE 7-22 covers tornadoes; EN has no minimum wind load and no minimum low-slope snow; INPRES-CIRSOC 103 drops
accidental torsion and the 30 % orthogonal rule for qualifying buildings where TBDY applies 100 % + 30 % always.

### 5.5 Errors in our own documentation, found and fixed

The same pass listed 46 internal inconsistencies in `docs/` and the notes. The high-confidence ones were fixed on 30 November 2026; the rest stay listed for the next pass:
- CIRSOC 101-2025's mother edition was given four ways; it is now ASCE 7-10 and 7-16 everywhere (to confirm).
- SBC 301-2018's mother was both ASCE 7-10 and 7-16; it is now "7-10 with parts of 7-16", as the audit read it.
- COMPARISON placed the Andean design ordinates at 0.25–0.30 g; the spectra are at about 0.40 g rock PGA.
- Canada's page labelled EN 6.10 (2.85) as "EN recommended"; the recommended 6.10a/b gives 2.65.
- RELATIONS paired NSR-10's 50-year wind with "7-10 factors"; it uses 1.6·W, or 1.3·W without Kd.
- NEC-15 and BCP 2021 were listed as strength-level wind without a return period in any source.
- roles/concrete stated the ACI 318-14 beam strain limit; ACI 318-19 requires tension control (this also corrected
  the AX5 result, §2).
- A unit (an EN concentrated load in kN/m²), a missing ρ in a South African ordinate, a range in the Russian
  comparison (2.1–2.6, not 1.7–2.5) and the count of comparison cases.
- Five "checked" marks that counted one source twice (France's arrêté, Japan's Z, Taiwan's edition, India's BIS
  listing, two page headers) are back to "to confirm", and three research-note summaries contradicted by later passes
  were updated.

## 6. New directions

The companion papers in this repository found exact counterexamples to classical results (Davis 1968 on
non-associated slopes, Kirsch 1990 on singular truss optima, Den Hartog 1931 on friction dampers) by encoding the
claim, letting a solver search for a violation and certifying the witness in Lean. Building codes are a larger and
more consequential target for the same method: thousands of formulas written by committees, converted between unit
systems, copied across borders and frozen at different editions. The directions below each have a first experiment
in `formal/`, and each is reproducible with an AI-driven pipeline (harvest clauses, encode, search, certify, triage by
an engineer).

1. **Axiom audit at scale.** Section 2 covered about twenty formulas. Stabileo's engine already holds several hundred
   code formulas as code; generating monotonicity, continuity and limit properties for each input, with the physical
   sign of the dependence, and searching them with SMT turns the engine itself into the formalization. The controls
   (E-02, E-04 rediscovered) calibrate the search.
2. **Defects as advisories on a dependency graph.** A derived code pinned to an edition of its mother behaves like a
   software package pinned to a vulnerable version. Corrections in the mother (an edition change motivated by tests or
   failures, an erratum) are advisories; the lineage graph gives the exposure of every derivative; Lean decides it
   (`Inheritance.lean`). Section 5 is the first list.
3. **Certified counterexamples to the assumptions behind the factors.** Turkstra's rule behind ψ0, the equal-
   displacement and equal-energy rules behind R and q, the gust-to-mean conversions behind wind maps: each is a claim
   about a stochastic or dynamic model, and each can be tested for parameter regions where it is unconservative, with
   interval-certified witnesses (the rocking and friction-pendulum papers here show how).
4. **Risk consistency across hazards within one code.** ASCE 7-22 sets gravity by β ≈ 3 over 50 years, wind by a
   700-year strength-level speed, snow by reliability targets, and earthquakes by a 1 % collapse risk in 50 years. The
   implied annual failure probabilities can be computed per hazard and per code, and compared: a code is only as safe
   as its least reliable load case and only as efficient as its most conservative one.
5. **Minimal safe repairs by synthesis.** Section 3's repairs were written by hand and proved. A counterexample-guided
   synthesis loop can search a template (a taper, a cap, a running maximum) for the cheapest rule that is never below
   the original and respects the axiom, with the cost measured on a population of members.
6. **Dimensional types.** A formula library where each constant carries its unit in its type (Curry–Howard: a
   well-typed formula is a proof of dimensional consistency) makes every unit-bearing constant explicit and turns a
   US-to-SI conversion into a proof obligation. `Units.lean` does it for §11.6.1: the type of the threshold forces the
   coefficient to carry √stress (`threshold_coefficient_dim`), ACI's SI coefficient discharges the conversion
   (`aci_threshold_si`), and CIRSOC 201-2025's cannot (`cirsoc_threshold_does_not_convert`).
7. **Differential testing of codes.** Random members through every implemented code, ranked by disagreement, with the
   extreme ones certified: section 4.1 is one slice. Disagreement maps tell committees where their code is an outlier.
8. **The cost of choice.** Many codes allow alternative methods (two Vc expressions in ACI 318-19 Table 22.5.5.1,
   6.10 or 6.10a/b in EN 1990, directional or envelope wind in ASCE 7). A designer who takes the least demanding one
   gets the minimum of several resistances, whose reliability is lower than that of any one of them. The size of that
   loss has not been measured across codes.
9. **Sibling codes as natural experiments.** Chile, Peru, Colombia and the United States share a spectral family and
   differ by a factor of three in drift limits; post-earthquake damage databases could estimate what the limit buys.
10. **A benchmark of code theorems for AI provers.** The certificates here seed a set of statements (monotonicity,
    continuity, equivalence between editions and unit systems) for automated provers, in the spirit of StructLean-Hard.
11. **Proof-carrying code profiles.** A profile in Stabileo could carry, with each value, its `Method.Checked`
    certificate (sources and weights) and, with each formula, its axiom certificates; the app would refuse a value that
    has none, or say so on every result.

## 7. Limitations and what needs collaborators

- The axioms were checked on formulas encoded by hand from the official text (CIRSOC) or from faithful copies and
  official commentaries (ACI, AISC, ASCE). Each mother-code row must be confirmed on the official text; the statuses in
  `docs/` say which.
- The reliability model is one model. The ranking is model-free (section 4.3, `Reliability.lean`); the gaps are not.
- Section 4.2 compares procedures on one hazard; it does not say which code's buildings performed better.
- Several derived-code facts (editions followed, factors) are to confirm; they are listed in `docs/VERIFICATION.md`
  with what each collaborator would need to check.
