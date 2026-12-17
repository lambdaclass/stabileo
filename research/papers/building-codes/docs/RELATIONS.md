# How the codes relate

This page compares the codes Stabileo implements, value by value:
- where each one asks for more or less than its mother or its siblings;
- where one covers something the others leave silent, so that a project can borrow that rule.

The numbers come from the 2026-11 audits. Each one is cited in the code's own page, with its sources.

A comparison of loads alone does not rank the safety of a design. Load factors pair with resistance factors:
- EN partial factors on actions go with γM on the materials;
- ASCE and CIRSOC load factors go with φ on the strength.

Unit conversions: 1 psf = 0.04788 kN/m²; 1 lb = 4.448 N.

## Lineage

| Code | Mother | What it keeps and what it changes |
|---|---|---|
| CIRSOC 101-2025 | ASCE 7-10 and 7-16 (to confirm in the commentary) | The live load table and its reduction by tributary area, with the same KLL. Partitions 0.75 kN/m², none above 3.85 kN/m². One-way slabs under 5 kN/m² are not reduced. Garages 2.0 kN/m² (2.5 in 2005). Combinations keep the snow factors 1.6, 0.5 and 0.2 with snow at service level. |
| CIRSOC 102-2025 | ASCE 7-22 | The 7-22 exposure constants (α 7.5, 9.8, 11.5; zg 1000, 750, 590 m), Ke, and Figure 27.3-1 as Figure 2.4-1. Kd stays inside qz. Kz has its floor at 5 m (ASCE: 4.57 m). Minimum 0.75 kN/m² on walls and 0.40 kN/m² on roofs. |
| CIRSOC 104-2005 | ASCE 7 of the late 1990s | pf = 0.7·Ce·Ct·I·pg, minimum I·pg (pg ≤ 1 kN/m²) or I·1 kN/m², Cs curves, rain-on-snow 0.25 kN/m²; snow at service level, factored by 1.6. |
| INPRES-CIRSOC 103-2018 | its own | Argentine zones and spectra. |
| SNI 1726:2019 | ASCE 7-16 Chapters 11 and 12 | Transcribed in SI with national maps and site factors. Its seismic weight leaves out snow. |
| SNI 1727:2020 | ASCE 7-16 | Not yet opened. |
| BCP 2021 (Pakistan) | IBC 2021: ASCE 7-16, ACI 318-19, AISC 360-16 | Its own uniform-hazard maps, with no risk coefficient and no caps near faults; wind 100 mph inland and 120 mph on the coast. The only gazette notification found makes the 2007 seismic provisions (from UBC 97) binding. |
| SBC 301 (Saudi Arabia) | ASCE 7-10 (2018 edition) | With local maps. SBC 2024 has been mandatory since June 2025; the editions it follows are not confirmed. |
| NSR-10 Título B (Colombia) | ASCE 7-05 wind with its factors | 50-year gust with 1.6·W, or 1.3·W without Kd. ASCE 7-10's 1.0·W belongs to strength-level maps and does not apply here. |
| NCh 432:2025 (Chile) | ASCE 7-22 wind procedures | Declared by the MOP (Decreto Exento 584/2026), applicable from about 18 February 2027; until then NCh 432.Of71 applies. It keeps a 50-year 3-second gust with importance factors 0.87 to 1.22, used with NCh 3171's 1.6 W, rather than ASCE 7-22's strength-level maps. |
| BS EN with UK NA | EN | ξ = 0.925; wind ψ0 = 0.5; snow Ce = Ct = 1 with its own drift cases on pitched roofs; its own wind terrain method. |
| TCVN 9386:2012 (Vietnam) | EN 1998-1:2004 | A translation with a Vietnamese annex (ag map, type 1 spectrum). TCVN 9386-1:2025 replaces it. Vietnam's load code TCVN 2737:2023 follows the Russian lineage instead. |
| SS EN, MS EN (Singapore, Malaysia) | EN | National annexes: roofs ψ 0.7, wind ψ0 0.5. Malaysia keeps its own wind code, MS 1553. |
| TBDY 2018 (Türkiye) | NEHRP and ASCE 7 for the spectrum | Two-parameter spectrum (SDS, SD1, with FS and F1). TA = 0.2·SD1/SDS, TB = SD1/SDS, TL = 6 s. Its 2007 predecessor had an EN-like spectrum. The live load share in the mass and the ductility levels are its own. |

## Combinations

| Case | EN 1990, recommended | UK annex | ASCE 7-22 | CIRSOC 101-2025 |
|---|---|---|---|---|
| Dead only | 1.35G | 1.35G | 1.4D | 1.4D |
| Dead and imposed, G = Q = 1 | 6.10a/b: **2.65**; 6.10 alone: **2.85** | **2.75** | 1.2 + 1.6 = **2.80** | **2.80** |
| Dead three times the imposed | 6.10a/b: **5.10** | | **5.20** | **5.20** |
| Wind leading | 1.5·W, 50-year mean wind | 1.5·W | 1.0·W, strength-level wind | 1.0·W, strength-level wind |
| Snow leading | 1.5·S, 50-year snow | 1.5·S | 1.0·S, reliability-targeted snow | 1.6·S, service-level snow |
| Imposed load with wind leading | 1.05·Q | 1.05·Q | 0.5·L, or 1.0·L above 100 psf | 0.5·L, or 1.0·L above 5 kN/m² |
| Seismic | G + E + ψ2·Q | | 1.2D + Ev + Eh + L + 0.15S, with 0.5L up to 100 psf | 1.2D + E + L + 0.2S, with 0.5L up to 5 kN/m² |
| Serviceability | characteristic, frequent and quasi-permanent sets | same | commentary only (Appendix C) | |

- **Heavy permanent loads.** EN 6.10 alone asks for more than ASCE (1.35·G against 1.2·D).
- **Light permanent loads.** Expressions 6.10a/b ask for less than ASCE.
- **Snow.** The ASCE and CIRSOC products end up close: 7-22 factors a strength-level snow by 1.0, and CIRSOC
  factors a service-level snow by 1.6.

## Imposed loads

| Use, kN/m² | EN recommended | UK annex | ASCE 7-22 | CIRSOC 101-2025 |
|---|---|---|---|---|
| Dwellings | 2.0 | 1.5 | 1.92 (40 psf) | 2.0 |
| Offices | 3.0 | 2.5 | 2.39 (50 psf) | 2.5 |
| Fixed-seat assembly | 4.0 | 4.0 | 2.87 (60 psf) | 3.0 |
| Lobbies, open assembly | 5.0 | 5.0 | 4.79 (100 psf) | 5.0 |
| Retail, ground floor | 4.0 (D1) | 4.0 | 4.79 (100 psf) | 5.0 |
| Partitions | 0.5, 0.8 or 1.2 by wall weight | | 0.72 (15 psf), none from 3.83 | 0.75, none from 3.85 |
| Office concentrated load | 4.5 kN on 50 × 50 mm | 2.7 kN | 8.9 kN on 0.76 × 0.76 m | 9 kN |

- **Uniform loads.** EN asks for more on offices and fixed-seat assembly.
- **Concentrated loads.** ASCE and CIRSOC ask for more.

**Reductions.**

| | EN | ASCE 7-22 and CIRSOC 101 |
|---|---|---|
| By area | αA = 0.5 + 10/A (ψ0 = 0.7): 0.6 at 100 m² | L0·(0.25 + 15/√(KLL·AT)), AT in ft², from KLL·AT ≥ 400 ft² (37.2 m²) |
| Lowest value | 0.6, for categories C and D only | 0.50 on one floor, 0.40 on several |
| Excluded | | L0 above 100 psf, and assembly (columns over two floors may still take 20 %) |
| By storeys | αn = 0.7 + 0.6/n; ψ or αn, never both | |
| UK annex | 1 − A/1000 ≥ 0.75; αn down to 0.5 above 10 storeys | |

On large tributary areas ASCE reduces more.

## Snow

| | EN 1991-1-3 | ASCE 7-22 | CIRSOC 104-2005 |
|---|---|---|---|
| Flat roof to ground | μ1 = 0.8 | 0.7·Ce·Ct | 0.7·Ce·Ct·I |
| Ground value | 50-year, factored by 1.5 | reliability-targeted per Risk Category, factored by 1.0 | service level, factored by 1.6 |
| Thermal factor | Ct ≤ 1 | up to 1.2 to 1.3 for cold roofs | |
| Minimum on low-slope roofs | none in the EN; Germany sets ground minimums of 0.65, 0.85 and 1.10 kN/m² | pm | I·pg or I·1 kN/m² |
| Unbalanced gable | 0.5·μ1 and μ1; UK 0 and its own μ | leeward drift from pg and the winter wind W2 | |
| Snow in the seismic weight | ψ2 from the annex | 15 % where pf exceeds 45 psf | |

## Wind

| | EN 1991-1-4 | ASCE 7-22 | CIRSOC 102-2025 |
|---|---|---|---|
| Basic speed | 10-minute mean, 50-year, terrain II, 10 m | 3-second gust, 700-year (Risk Category II), exposure C, 10 m | as ASCE |
| Pressure | qp = (1 + 7Iv)·½ρ·vm² | qz = 0.613·Kz·Kzt·Ke·V² N/m² (V in m/s) | Kd kept inside qz |
| Directionality | cdir = 1.0 | Kd = 0.85 | 0.85 |
| Leeward wall | by h/d: −0.3 to −0.7 | by L/B: −0.5 to −0.2 | as ASCE |
| Minimum load | none | 0.77 kN/m² on walls, 0.38 kN/m² on the roof projection | 0.75 and 0.40 kN/m² |
| Load factor | 1.5 | 1.0 | 1.0 |

EN combines a 50-year mean speed with a factor of 1.5. ASCE combines a 700-year gust with a factor of 1.0. The two
aim at similar reliability, and comparing them needs the gust-to-mean conversion, about 1.4 to 1.5 in open
terrain.

## Seismic

| | EN 1998-1 | ASCE 7-22 | TBDY 2018 |
|---|---|---|---|
| Design hazard | agR, 475 years, times γI | SDS = 2/3·SMS, risk-targeted | SDS, SD1 from the AFAD map |
| Spectrum | fixed shape, plateau 2.5·S·ag | multi-period, or two parameters | two parameters |
| Importance | γI = 0.8, 1.0, 1.2, 1.4 on ag | Ie = 1.0, 1.25, 1.5 on Cs | importance factor on the spectrum |
| Lower bound | 0.2·ag | Cs ≥ max(0.044·SDS·Ie, 0.01) | |
| Period of a 30 m concrete frame | 0.075·H^0.75 = 0.96 s | 0.0466·hn^0.9 = 0.99 s | |
| Base shear | Sd(T1)·m·λ, λ = 0.85 | Cs·W | |
| Live load in the mass | ψE·Q: offices 0.24 or 0.15 | storage 25 %; partitions; offices none | its own factor n |
| Redundancy | | ρ = 1.3 in categories D to F unless shown otherwise | |
| Vertical component | above 0.25 g, for long spans, cantilevers, prestressed and transfer members | Ev = 0.2·SDS·D in every seismic combination | |
| Drift | 0.005, 0.0075 or 0.010·h with ν | 0.020·hsx for most buildings in Risk Category II | |

- **EN asks for more** on the mass: offices carry 0.24·Q.
- **ASCE asks for more** on the vertical component, which goes into every seismic combination.

## Rules one code has and others leave silent

These rules can fill a gap in another code, when the engineer of record accepts them. Stabileo lists them so a
project can take them on purpose, with the source shown on every result.

**From ASCE 7-22**
- minimum wind load;
- snow drifts with the winter wind parameter W2;
- tornado loads (Chapter 32);
- tsunami (Chapter 6);
- risk-targeted atmospheric ice;
- rain ponding;
- live loads from emergency vehicles, forklifts and helipads;
- multi-period seismic spectra;
- wind on elevated buildings and on ground-mounted solar;
- target reliabilities by Risk Category.

**From the Eurocodes**
- lack of correlation between windward and leeward pressure (0.85 for h/d ≤ 1, EN 1991-1-4 7.2.2(3));
- explicit frequent and quasi-permanent combinations (EN 1990 6.5.3);
- reduction of imposed loads by number of storeys (EN 1991-1-1 6.3.1.2);
- thermal actions with their combination factors (EN 1991-1-5);
- actions during execution, with return periods shortened by duration (EN 1991-1-6);
- accidental actions and robustness: tying forces and key elements (EN 1991-1-7);
- exceptional snow and exceptional drifts as accidental actions (EN 1991-1-3 Annex B, normative in the UK).

**From national annexes**
- the German minimum ground snow;
- the Danish rule that drops the roof imposed load when snow acts, and loads balconies at least as category A5.

**From CIRSOC 101-2025**
- no reduction of one-way slabs under 5 kN/m² (ASCE 7-22 §4.7.6 sets a related limit by tributary area).

## Concrete design

The same nominal materials on both sides; the load factors differ, so these numbers show tendencies.

| Topic | ACI 318-19 and CIRSOC 201-2025 | EN 1992-1-1, recommended |
|---|---|---|
| Beam minimum steel, f'c 30, fy 500 | max(0.25·√f'c; 1.4)/fy = 0.28 % | max(0.26·fctm/fyk; 0.0013) = 0.15 % |
| Column steel | 1 % to 8 % of Ag | max(0.10·NEd/fyd; 0.002·Ac) to 4 % (8 % at laps) |
| Minimum shear steel | max(0.062·√f'c; 0.35)/fyt, where Vu > φ·0.083·√f'c·bw·d, with exemptions | 0.08·√fck/fyk in every beam |
| Shear without links, d = 500 mm, ρ = 1 %, 25 MPa | φVc/(bw·d) = 0.44 MPa | vRd,c = 0.57 MPa |
| Stirrup spacing | d/2, ≤ 600 mm (CIRSOC ≤ 400 mm) | 0.75·d |
| Punching, 400 mm column, d = 200 mm, ρ = 1 % | 594 kN, independent of ρ | 577 kN, and less with less flexural steel |
| Column ties | min(16·db; 48·dt; b) | min(20·φ; b; 400 mm), times 0.6 near beams and laps |
| Deflection | span tables by h, or Ie with ℓ/240 to ℓ/480 | span/depth by ρ (7.16), span/250 and span/500 |
| Seismic detailing | chapter 18, inside the code (CIRSOC sends it to INPRES-CIRSOC 103 Part II) | EN 1998-1 section 5 |

**Rules one code has and others leave silent**
- From the UK annex to EN 1992: span/depth at most 40·K, for any code whose span/depth formula grows without
  bound at low steel ratios.
- From the German annex: span/depth at most 35·K and 150·K²/l, and punching β for wall ends (1.35) and wall
  corners (1.20).
- From EN 1992 into the ACI family: the explicit creep factor φef in column slenderness; the shift al = z·cotθ/2
  tied to the strut angle; covers by exposure and structural class.
- From ACI 318: anchoring to concrete (chapter 17), strut-and-tie (chapter 23) and the evaluation of existing
  structures (chapter 27). CIRSOC 201-2025 transcribes chapter 17.
