# India, Indonesia and South Asia: the codes Stabileo plans

None of these codes is implemented yet. Values marked "to confirm" in the 2026-11 map were not read in an official
or legal text.

## In force on 29 November 2026

| Country | Codes | Notes |
|---|---|---|
| India | IS 875 Part 1:1987, Part 2:1987, Part 3:2015 (with amendments of 2016 and 2020), Part 4:2021 and Part 5:1987; IS 1893 Part 1:2016 with Amendments 1 (2017) and 2 (2020); IS 456:2000; IS 13920:2016; IS 800:2007 | The 2025 seventh revision split IS 1893 into Part 1 (general provisions) and Part 5 (buildings); both were withdrawn in March 2026, and the BIS listing still shows them withdrawn (to confirm: a later pass could not reproduce it). The 2016 edition applies. A BIS notification of 13 Nov 2025 says both parts were established on 3 Nov 2025, with the 2016 edition to be withdrawn on 3 May 2026; a shop listing gives 22 Dec 2025 (a disagreement on the date, to confirm). No re-issue was found by November 2026. |
| Indonesia | SNI 1726:2019 (seismic), SNI 1727:2020 (loads), SNI 2847:2019 (concrete), SNI 1729:2020 (steel) | SNI 1727 has no wind map, so wind speed is typed |
| Pakistan | BCP 2021 | The only gazette notification found makes the 2007 seismic provisions binding |
| Philippines | NSCP 2015 | The eighth edition was launched in 2024 (checked), moving seismic from UBC 97 to ASCE 7-05; no DPWH order adopting it was found (to confirm) |
| Bangladesh | BNBC 2020 | A law in the gazette |
| Saudi Arabia | SBC 2024 (301 loads, 304 concrete, 306 steel, and the new 307, 310, 311, 312 and 313-TG; free on sbc.gov.sa with registration) | Mandatory since 30 June 2025, after a 180-day transition from January 2025 (three secondary sources, to confirm). The mother editions are not stated in anything read: SBC 301-2024 keeps ASCE 7's chapter and table numbering, and the Saudi engineering council trained on SBC 304 with ACI 318-19 (to confirm); the 2018 editions followed ASCE 7-10, with parts of 7-16, and ACI 318-14 |

## Where they come from

| Code | Mother | Main differences |
|---|---|---|
| IS 875 | its own | 50-year gust wind with q = 0.6·V²; a cyclone factor; live load reduction by number of storeys |
| IS 1893-1:2016 | its own | Design earthquake as half the MCE (Z/2); three fixed spectra by soil; R up to 5 (special RC frames); drift 0.004·h under the unfactored design forces; a minimum base-shear table (read with both amendments in the BIS text on Public.Resource.Org, to confirm) |
| IS 456:2000 | the CP 110 and BS 8110 family | Strength on 150 mm cubes; γc 1.5 on 0.67·fck, γs 1.15; block 0.36·fck·b·xu at 0.42·xu; xu,max/d 0.48 (Fe 415) or 0.46 (Fe 500) |
| IS 13920:2016 | its own, with ACI chapter 18 ideas | Strong column factor 1.4 |
| IS 800:2007 | its own, with the EN 1993 method | γm0 1.10, γm1 1.25; buckling curves a to d |
| SNI 1726:2019, SNI 1727:2020 | ASCE 7-16 | National maps; no snow. Read in SNI 1726 (BSN decree 693/KEP/BSN/12/2019): the ASCE 7-16 combinations with 0.5·L below 4.78 kN/m², SDS = 2/3·Fa·SS, special RC frames R 8, Ω0 3, Cd 5.5, Cs ≥ 0.044·SDS·Ie, drift 0.020, 0.015, 0.010 hsx (to confirm) |
| SNI 2847:2019 | ACI 318M-14 | With listed deviations |
| BCP 2021 | IBC 2021: ASCE 7-16, ACI 318-19, AISC 360-16 | Uniform-hazard maps with no risk coefficient; wind 100 mph inland and 120 mph on the coast |
| NSCP 2015 | UBC 97 (seismic), ASCE 7-10 (wind), ACI 318-14 | Two zones with near-source factors |
| BNBC 2020 | ASCE 7-05, EN 1998-1 spectrum, IS 1893 mass, ACI 318 | A hybrid; wind factored by 1.6 |
| SBC 301 and 304-2024 | ASCE 7 and ACI 318 | Editions to confirm; the 2018 editions followed ASCE 7-10, with parts of 7-16, and ACI 318-14 |

## Numbers that matter

**IS concrete is measured on cubes.** M25 is roughly a 20 MPa cylinder. Read on cylinder strength, the IS 456
design block (about 0.45·f′c·b·xu) is almost the EN 1992 one. The difference from ACI is the safety format:
- IS is more lenient on the depth limit, 0.46 to 0.48 against 0.375;
- IS is more lenient on shear without stirrups;
- IS is stricter on the strong column factor, 1.4 against 1.2.

**Cracking in IS 456 beams** is controlled by the clear distance between bars, 43.1 with Table 15 of 26.3.3(a): 300,
180 and 150 mm for Fe 250, Fe 415 and Fe 500 without redistribution. The sheets check it at every section in tension,
interpolate between grades and hold fy·s past Fe 500. The crack width of Annex F, the code's alternative, is not implemented.

**Combinations.** D = L = 1:
- IS 3.00;
- ASCE 7-16 and its derivatives 2.80;
- BNBC 2.80.

IS factors earthquake by 1.2 or 1.5. The design spectra come out the same as the ASCE family (about 0.09 g for a
special concrete frame at a common site), but India asks 20 to 50 % more at ultimate.

**Drift.** IS 1893's limit of 0.004 is checked on the drift under the reduced design forces, not multiplied by R,
and is about equal to ASCE's 0.020/Cd. Multiplying by R first would make the check about five times too strict.
The family allows about 0.003 to 0.004 of elastic drift, about three times what NSR-10, E.030 and NCh 433 allow.

**Spectra at a common site** (475-year rock PGA about 0.18 to 0.20 g, stiff soil):

| Code | Plateau (g) | Sa at 1 s (g) |
|---|---|---|
| IS 1893, zone V, medium soil | 0.45 | 0.245 |
| ASCE 7-16 (SNI 1726, BCP 2021), site C | 0.72 | 0.36 |
| BNBC 2020, zone 4, site C | 0.69 | 0.41 |
| NSCP 2015, Z = 0.20, site SD | 0.70 | 0.40 |

**Live loads.**
- **Offices:** IS asks 2.5 kN/m², or 4.0 without separate storage, where the ASCE family asks 2.40.
- **Seismic mass:** IS and BNBC put 25 % to 50 % of all live load in it, where ASCE puts none outside storage.
- **Concentrated office load:** 2.7 kN in IS, a third of ASCE's.

## Rules others could borrow

- **From IS 1893:**
  - a floor Ah ≥ Z/2 for very stiff structures;
  - drift limits for soft storeys and flat slabs;
  - liquefaction screening (Annex F).
- **From IS 875:**
  - live load reduction by number of storeys;
  - the cyclone factor;
  - a floor on the design wind pressure, pd ≥ 0.7·pz.
- **From IS 13920:** the 1.4 strong column factor.

## What an implementer has to build

| Code | Profile on | Notes |
|---|---|---|
| IS 875, IS 1893, IS 456, IS 13920, IS 800 | their own | Cube strength throughout; drift on unamplified drifts |
| SNI 1726, SNI 1727, BCP 2021 | ASCE 7-16, a profile Stabileo does not have yet | Typed wind speed for SNI 1727 |
| SNI 2847, NSCP, SBC 304-2018 | ACI 318-14, on the planned ACI 318-19 | |
| BCP 2021 concrete | ACI 318-19 | With IBC §1905 edits |
| NSCP 2015, Pakistan's 2007 seismic provisions | the UBC 97 seismic method | |
| BNBC 2020 | ASCE 7-05 loads with the EN 1998 spectrum | |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| India | Every BIS-written standard | BIS portal, with registration; legal copies on Public.Resource.Org and archive.org |
| Indonesia | SNI 1726:2019 | a BSN committee copy on the Public Works portal (sitaba.pu.go.id), marked not for commercial use |
| Pakistan | BCP 2021 | pec.org.pk |
| Bangladesh | BNBC 2020 | Bangladesh gazette |
| Saudi Arabia | SBC 301 and 304-2024 | sbc.gov.sa, with registration |
| Philippines | none; NSCP 2015 is sold by ASEP | |

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
