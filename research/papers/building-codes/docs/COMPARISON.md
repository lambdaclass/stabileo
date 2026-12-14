# Comparing codes on the same structure

This page compares what different codes ask of the same structure. It complements
[RELATIONS.md](RELATIONS.md), which lists the values of each code side by side.

Three comparisons answer three different questions:

| Comparison | Example | What it tells |
|---|---|---|
| A mother code and its derived code | ACI 318-19 and CIRSOC 201-2025; AISC 360-10 and CIRSOC 301-2018; EN 1990 and the UK annex | What the derived code changed, so an implementer knows which values the derived profile overrides, and a reviewer knows where it asks more or less |
| Two mother codes | ACI 318 and EN 1992; AISC 360 and EN 1993; ASCE 7 and EN 1990/1991 | How two design philosophies end up on one member: factors on loads and strength against partial factors on materials |
| Two derived codes | CIRSOC 201, NSR-10 Título C and E.060, all from ACI 318; the Latin American seismic codes | How siblings diverged from a common origin, often by keeping different editions of the mother |

## How the comparison is made

- **Like with like.** The same geometry, nominal materials and service loads go into every code. Where a code
  names the material differently (f'c and fck, Fy and fy), the nominal value is the same number.
- **Both sides of the inequality.** A code's load side (combinations, load factors) and its resistance side
  (φ, γM, the capacity formula) are reported apart, then together. A lower capacity can come with lower load
  factors, as in EN, so neither side alone ranks the codes.
- **Computed, then checked by hand.** Every number under "Worked cases" comes out of the app, running each code
  Stabileo implements, and is checked against the clauses by hand in
  `web/src/lib/engine/design/other-codes/__tests__/code-comparison.test.ts`. A change that moves one of them fails
  that test.
- **Planned codes** enter the comparison from their pages, with the status those pages give: a value "to confirm"
  stays to confirm here.

## Worked cases

### C1. Flexure of a reinforced concrete beam

A 30 × 50 cm beam, f'c = fck = 25 MPa, 4 Ø16 of fy = fyk = 420 MPa, cover 25 mm and Ø8 stirrups, so d = 459 mm.

| Code | Expression | Design moment |
|---|---|---|
| ACI 318-19 | φ·As·fy·(d − a/2), a = As·fy/(0.85·f'c·b), φ = 0.90 | 131.5 kN·m |
| CIRSOC 201-2025 | the same as ACI 318-19 | 131.5 kN·m |
| CIRSOC 201-2005 | the same block and φ (from ACI 318-05); computed by the engine, not yet selectable in the app | 131.5 kN·m |
| EN 1992-1-1, recommended values | As·fyd·(d − 0.4·x), x = As·fyd/(0.8·fcd·b), fcd = fck/1.5, fyd = fyk/1.15 | 126.2 kN·m (−4 %) |

### C2. Shear of the same beam

| Case | CIRSOC 201-2005 (ACI 318-05) | CIRSOC 201-2025 (ACI 318-19) |
|---|---|---|
| With Ø8 at 150 mm (above the minimum) | Vc = √f'c/6·bw·d = 114.8 kN | Vc = 0.17·√f'c·bw·d = 117.0 kN |
| Without stirrups | Vc = 114.8 kN, φVn = 86.1 kN | Vc = 0.66·λs·ρw^(1/3)·√f'c·bw·d = 68.7 kN, φVn = 51.5 kN (−40 %) |

The 2025 edition takes ACI 318-19's size effect λs = √(2/(1 + 0.004·d)) and the dependence on the
longitudinal steel ratio ρw. A beam or slab without stirrups that passed under 2005 can fail under 2025. For
comparison, EN 1992-1-1 6.2.2 gives VRd,c = 0.12·k·(100·ρl·fck)^(1/3)·bw·d = 67.0 kN for this beam (hand
calculation; the app does not compute EN shear for this case yet).

### C3. A steel column

An IPE 300 in S235, 4 m long, pinned at both ends, axial load only. E = 200 GPa in every code, so the
comparison isolates the formulas (EN 1993 uses 210 GPa, which would add 3.6 % to its result).

| Code | How | Design strength |
|---|---|---|
| AISC 360-16 | E3: Fcr = 0.658^(Fy/Fe)·Fy, φc = 0.90 | 559 kN |
| CIRSOC 301-2018 | the same Fcr, φc = 0.85 kept from AISC LRFD 1999 | 528 kN (−5.6 %) |
| EN 1993-1-1 | 6.3.1, curve b about the weak axis, γM1 = 1.0 | 538 kN (−3.8 %) |

### C5. A steel tension member with bolted ends

The same IPE 300, both flanges bolted at each end with two lines of three M20 at 70 mm.

| Code | How | Design strength |
|---|---|---|
| AISC 360-16 | min(0.90·Fy·Ag, 0.75·Fu·Ae), Ae = U·An, here Ae/An = 0.76 | 890 kN (rupture) |
| CIRSOC 301-2018 | the same D.2 and D.3 | 890 kN |
| EN 1993-1-1 | min(A·fy/γM0, 0.9·Anet·fu/γM2), γM2 = 1.25 | 1128 kN (+27 %) |

EN has no shear-lag coefficient for this connection: its factor 0.9 does the work of U. With holes deducted as
EN does (d0 = 22 mm instead of the 24 mm the app uses for every code), EN would give 1150 kN.

### C6. Gravity combinations

The factor sum on a dead load D and a live load L, as each implemented load basis writes its combinations.

| Code | D = L | D = 3·L |
|---|---|---|
| CIRSOC 101-2025 | 2.80 (1.2D + 1.6L) | 5.20 |
| ASCE 7-22 | 2.80 | 5.20 |
| EN 1990, recommended (6.10a and b) | 2.65 (0.85·1.35·D + 1.5·L) | 5.10 (1.35·D + 1.05·L) |
| EN 1990 with the UK annex (ξ = 0.925) | 2.75 | 5.25 |
| TS 500:2000 | 3.00 (1.4D + 1.6L) | 5.80 |

### C7. Wind velocity pressure, mother and derived code

The same 3-second gust of 50 m/s, exposure C, sea level, flat site, with Kd = 0.85 counted in both (ASCE 7-22 puts
it in the pressure equation, CIRSOC 102-2025 keeps it in qz).

| Height | ASCE 7-22 | CIRSOC 102-2025 |
|---|---|---|
| 10 m | 1301 N/m² | 1301 N/m² (−0.005 %: zg rounded to 750 m against 2460 ft) |
| 3 m | Kz floored at 4.57 m | Kz floored at 5 m: +1.8 % |

Inside one lineage the codes agree to the rounding of their constants; the difference sits where CIRSOC moved a
threshold to a round metric value.

### C8. Seismic coefficient, two codes of one family

ASCE 7-22 and TBDY 2018 both build the spectrum from SDS and SD1. With the same SDS = 1.0 and SD1 = 0.4
(TB = 0.4 s, TL = 6 s) and a ductile concrete frame (ASCE R = 8; TBDY R = 8, D = 3), importance 1.0:

| Period | ASCE 7-22, Cs | TBDY 2018, SaR or the minimum | Why |
|---|---|---|---|
| 0.2 s | 0.125 | 0.182 (+45 %) | TBDY's reduction Ra rises from D = 3 at T = 0 to R at TB; ASCE applies R/Ie from T = 0 |
| 0.4 s and 1.0 s | 0.125, 0.050 | the same | |
| 3.0 s | 0.044 (floor 0.044·SDS·Ie) | 0.040 (floor 0.04·I·SDS) | ASCE's floor is 10 % higher |

Site factors and the maps differ too; this case isolates the procedure.

### Both sides together

The C1 beam over a 6 m simple span, with the service loads that give 45 kN·m each (10 kN/m of D and 10 kN/m of
L), or 67.5 and 22.5 kN·m (D = 3L):

| Codes | D = L | D = 3·L |
|---|---|---|
| CIRSOC 201-2025 with CIRSOC 101-2025 | 0.96 | 0.89 |
| ACI 318-19 with ASCE 7-22 | 0.96 | 0.89 |
| EN 1992-1-1 with EN 1990 (recommended) | 0.94 | 0.91 |

With light permanent loads EN asks a little less of this beam than ACI; with heavy permanent loads, a little
more. The two philosophies land within 3 % of each other here. These ratios are the products of C1 and C6.

## A mother code and its derived code

| Mother → derived | What the worked cases show | What else changes |
|---|---|---|
| ACI 318-19 → CIRSOC 201-2025 | Identical flexure and shear (C1, C2) | Covers by exposure, the minimum slab steel, seismic detailing sent to INPRES-CIRSOC 103 Part II. See [aci-318-cirsoc-201.md](design/aci-318-cirsoc-201.md) |
| ACI 318-05 → CIRSOC 201-2005 | Identical flexure; Vc = √f'c/6 (C2) | The edition change from 2005 to 2025 moves unreinforced shear by −40 % (C2). See [cirsoc-earlier.md](editions/cirsoc-earlier.md) |
| AISC 360-10 → CIRSOC 301-2018 | φc 0.85 instead of 0.90 (C3, −5.6 %); identical tension (C5) | FL for rolled flanges, the printed F.5.3, mandatory slenderness limits 200 and 300. See [steel.md](design/steel.md) |
| ASCE 7-22 → CIRSOC 102-2025 | Identical velocity pressure above 5 m; +1.8 % near the ground (C7) | Three maps where ASCE has four, minimum loads 0.75 and 0.40 kN/m² |
| ASCE 7 → CIRSOC 101-2025 | Identical gravity combinations (C6) | Live loads, partitions, snow at service level factored by 1.6. See [RELATIONS.md](RELATIONS.md) |
| EN 1990 → UK annex | +3.8 % at D = L, +2.9 % at D = 3L (C6) | Imposed loads, wind and snow methods. See [eurocodes.md](loads/eurocodes.md) |

## Two mother codes

| Pair | Load side | Resistance side | Together |
|---|---|---|---|
| ACI 318 / EN 1992 | EN lighter at light permanent load, heavier at heavy (C6) | EN 4 % lower in flexure (C1); in unreinforced shear EN (67 kN) sits between ACI 318-19 (51.5 kN, after φ) and ACI 318-05 (86 kN) | Within 3 % on the C1 beam |
| AISC 360 / EN 1993 | as above | Buckling: one AISC curve against EN's four (C3, −3.8 % for curve b); tension: EN's 0.9·Anet against AISC's U·An (C5, +27 % for EN) | Steel members in tension are where the two diverge most |
| ASCE 7 / EN 1990 and 1991 | combinations (C6); live loads (EN 3.0 kN/m² on offices, ASCE 2.39) | — | See [RELATIONS.md](RELATIONS.md) for snow, wind and seismic |

## Two derived codes

Codes that come from the same mother often keep different editions of it, and that explains most of what
separates them.

**Gravity factor sum at D = L across the world.** Each value has the status its page gives it, and most are to
confirm; the ones marked checked rest on sources weighing 6 with one official or legal.

| Sum | Codes |
|---|---|
| 2.30 to 2.50 | Russia SP 20.13330 (2.30), Vietnam TCVN 2737 (2.40), Sweden safety class 2 (2.46), Denmark CC2 (2.50) |
| 2.65 to 2.75 | EN recommended (2.65), Belgium, Poland and Hungary (2.65), Netherlands (2.70), Nepal NBC 105 (2.70), Canada NBC 2020 (2.75, read in the official text), UK (2.75), Iran Topic 9 (2.75) |
| 2.80 | ASCE 7 and its derivatives: CIRSOC 101, NSR-10, NCh 3171, NEC-15, NSE 2024, SNI, BCP, BNBC, SBC 301, Taiwan; also China GB 55001 (1.3 + 1.5), Brazil (1.4 + 1.4), Italy, Costa Rica; checked for Ecuador and Italy |
| 2.85 | EN expression 6.10 alone: Germany (checked), France, Spain |
| 3.00 | India IS 456, Egypt ECP 203, Hong Kong (checked), TS 500 |
| 3.10 | Peru E.060 and Thailand MR 2566, both keeping the 1.4D + 1.7L of ACI 318-99 |
| 3.20 | Mexico City NTC 2023, occupancy group A (group B: 2.80) |

**Two-parameter spectra (C8).** Codes that take ASCE's spectrum keep its plateau and decay, and differ in the
reduction: TBDY 2018 reduces short periods less than ASCE does.

**Seismic design ordinates.** For a ductile concrete frame at a common site of about 0.40 g rock PGA on stiff soil, NSR-10, E.030 and
NCh 433 give design plateaus of 0.157, 0.155 and 0.168 g ([hispanic-america.md](planned/hispanic-america.md)),
while their drift limits are about two to three times stricter than ASCE 7's (1.8 to 3.0 on one basis). The Central American codes and the
Andean ones are tabulated in [central-america-caribbean-andes.md](planned/central-america-caribbean-andes.md).

**Concrete from ACI 318.** CIRSOC 201-2025 follows ACI 318-19, NSR-10 Título C and Chile's DS 60 follow
ACI 318S-08, E.060 keeps ACI 318-99's factors, and SNI 2847 follows ACI 318M-14. On the C2 beam without
stirrups, the 318-08 family gives about the 2005 value (114.8 to 117.0 kN of Vc, as each code rounds the 1/6 of
ACI 318M to 0.17 or not) and the 318-19 family the 2025 one (68.7 kN).

## Cases still to compute

The next cases run through codes Stabileo already implements, so they can be pinned the same way:
- the seismic base shear of a three-storey frame at one site under INPRES-CIRSOC 103, ASCE 7-22, EN 1998-1 and
  TBDY 2018;
- wind pressure on a 10 m building under EN 1991-1-4, the UK annex and TS 498 beside C7, once a common hazard is
  defined that converts gust to mean speed openly;
- a braced steel beam in flexure (CIRSOC 301, AISC 360, EN 1993) and the same beam with lateral-torsional
  buckling, once the three codes read the load height the same way;
- a column under axial load and moment in concrete (CIRSOC 201, ACI 318, EN 1992).

Codes that are only planned need their own engine profiles before they can join; until then their pages carry
the hand comparisons. How each case is checked by people outside the project is in
[VERIFICATION.md](VERIFICATION.md).
