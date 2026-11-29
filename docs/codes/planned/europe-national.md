# Italy, Spain, France and the other continental codes: what Stabileo plans

None of these codes is implemented yet; the EN recommended values and the UK annex are
([eurocodes.md](../loads/eurocodes.md), [eurocode-2.md](../design/eurocode-2.md)). This page records the 2026-11
pass over the continental codes:
- **Italy and Spain** were read in full in their official texts, which are free. Their values are to confirm only
  because a second independent source of enough weight is still missing; two Italian values reach checked.
- **France's** seismic parameters were read in two faithful copies of the arrêté.
- **Belgium, the Netherlands and Austria** rest on industry fiches, engineering reports and a university thesis.
- **Germany, Switzerland, Poland, Hungary and Portugal** have their legal status recorded but their national
  values unread: the annexes and the SIA norms are sold. This page states no value that was not read.

## In force on 29 November 2026

| Country | Codes | Legal instrument | Notes |
|---|---|---|---|
| Italy | NTC 2018 and the Circolare n. 7 of 21 Jan 2019 (application instructions) | D.M. 17 Jan 2018, GU n. 42 of 20 Feb 2018, S.O. n. 8 | Chapter 12 recognises the Eurocodes with the 2012 national annexes as reference documents. New annexes for 58 parts got the Conferenza Unificata's agreement on 7 Jul 2026 and were not yet published in November |
| Spain | CTE DB SE (2019) and DB SE-AE (2009) for actions; NCSE-02 (seismic); Código Estructural (concrete and steel) | CTE; RD 997/2002 (BOE 11 Oct 2002); RD 470/2021 (BOE 10 Aug 2021) | NCSE-02 applies where ab ≥ 0.04 g, with exemptions. The EN 1998-based NCSR-23 was notified to the EU in 2023 and is marked withdrawn, procedure closed 19 Dec 2025, so NCSE-02 remains |
| France | NF EN 1990 to 1999 with French annexes; seismic by the arrêté of 22 Oct 2010 | Code de l'environnement R. 563-1 to R. 563-8; arrêté amended up to 17 Jun 2022 | Houses in category II within the CPMI-EC8 guides' scope follow those simplified rules |
| Germany | DIN EN with national annexes | MVV TB 2025/1 (DIBt, 20 May 2025), binding through each Land's VV TB | Seismic: DIN EN 1998-1/NA:2023-11 with site spectra from the GFZ hazard model, replacing the 2011 zones. No second-generation EN part is referenced for buildings. A 2026/1 amendment is notified to the EU |
| Austria | ÖNORM EN with the ÖNORM B national parts | OIB-Richtlinie 1 (May 2023) in the Länder building rules | |
| Switzerland | SIA 260 to 267, its own codes | cantonal building law refers to the recognised rules; SIA 261 in its 2020 edition (date to confirm) | Seismic zones Z1a to Z3b, subsoil classes A to F, building classes I to III |
| Belgium | NBN EN with Belgian annexes (ANB) | mandatory for public works through procurement (to confirm for private works) | |
| Netherlands | NEN-EN with national annexes; NPR 9998 for Groningen seismic | Besluit bouwwerken leefomgeving under the Omgevingswet | The status of NPR 9998 after gas production ended is to confirm |
| Portugal | NP EN 1990 to 1998 with national annexes | Despacho Normativo 21/2019, in force 16 Dec 2019; lists updated by LNEC Avisos 963/2020 and 6653/2022 | The transition from RSA and REBAP ended in September 2022. A 2024 draft decree extending the Eurocodes to bridges was not found adopted |
| Poland, Hungary | PN-EN and MSZ EN with national annexes | building law and its technical regulations | Not researched in depth; no value read |

## Where they come from

| Code | Mother | How |
|---|---|---|
| NTC 2018 | EN 1990 to 1998, in part | EN procedures with its own numbers: permanent load split into G1 and G2, site hazard (ag, F0, TC*) on a national grid, four seismic limit states, ductility classes CD"A" and CD"B" |
| CTE DB SE and SE-AE | close to EN 1990 and 1991 | Spanish values in the EN format |
| Código Estructural | EN 1990, 1992 and 1993 | a transposition: the annexes keep the EN clause numbers with Spanish choices |
| NCSE-02 | its own | spectrum and ductility concepts, not the EN 1998 procedure |
| DIN EN, ÖNORM EN, NF EN, NBN EN, NEN-EN, NP EN, PN-EN, MSZ EN | EN | the EN text with each national annex |
| SIA 260 to 267 | close to EN | partial factors and an EN-like spectrum with SIA's own procedures and numbers |
| NPR 9998 | EN 1998, in part | a Dutch practice guideline for induced seismicity |

## What the designer gives, what the code does

**Italy.** Nominal life VN and use class CU give the reference period VR = VN·CU; site coordinates give ag, F0
and TC* for each limit state; subsoil A to E and topography T1 to T4; use category A to K; ductility class and
height regularity. The elastic spectrum has S = SS·ST, TC = CC·TC*, TB = TC/3 and TD = 4.0·ag/g + 1.6, and the
behaviour factor is qlim = q0·KR. Checks: ULS and SLS; the seismic SLV resistance and the SLD/SLO drift.

**Spain.** The municipality gives ab and K; importance ρ = 1.0 or 1.3; soil I to IV with C = 1.0, 1.3, 1.6, 2.0;
ductility μ = 1 to 4. ac = S·ρ·ab with S = C/1.25 up to ρ·ab = 0.1 g; the normalised spectrum rises to 2.5 at
TA = K·C/10 and decays as K·C/T beyond TB = K·C/2.5; the response coefficient is ν/μ. NCSE-02 sets no explicit
seismic drift limit: 2 ‰ of the height at the top and θ < 0.10 are its second-order thresholds.

**France.** The EN 1998 procedure with the arrêté's parameters: agr by zone, γI by category, and its own soil and
corner-period tables (below).

## Numbers that matter

Read in the official text unless the source column says otherwise. "To confirm" means the weight-6 rule is not
yet met.

| Item | Italy NTC 2018 | Spain | Status |
|---|---|---|---|
| γG unfavourable / favourable | G1 1.3 / 1.0; G2 1.5 / 0.8 | 1.35 / 0.80 | to confirm |
| γQ | 1.5 | 1.5 | to confirm |
| Combination format | one expression, no 6.10a/b | one expression, the EN 6.10 | to confirm |
| D = L = 1 | 2.80 with structural permanent load (3.00 with non-structural) | 2.85 | to confirm |
| ψ0 / ψ1 / ψ2, dwellings | 0.7 / 0.5 / 0.3 | 0.7 / 0.5 / 0.3 | Italy ψ2 checked; the rest to confirm |
| ψ snow, up to 1000 m | 0.5 / 0.2 / 0.0 | 0.5 / 0.2 / 0 | Italy ψ2 checked |
| ψ wind | 0.6 / 0.2 / 0.0 | 0.6 / **0.5** / 0 | to confirm |
| Dwellings | 2.00 kN/m² | 2 kN/m² | to confirm |
| Offices | 2.00 (not open to the public), 3.00 (open) | 2 kN/m² | to confirm |
| Partitions | permanent G2, 0.40 to 2.00 kN/m² for walls of 1 to 5 kN/m | permanent; 1.0 kN/m² of floor is enough in dwellings | to confirm |
| γc / αcc / γs | 1.5 (1.4 with production control) / 0.85 / 1.15 | 1.5 / **1.00** / 1.15 | to confirm |
| γM0 / γM1 / γM2, buildings | 1.05 / 1.05 / 1.25 | 1.05 / 1.05 / 1.25 | to confirm |
| Ductile RC frames | q = 3.9 (CD"B"), 5.85 (CD"A") | μ = 4 for frames with deep beams; **μ = 2 for flat slabs and wide flat beams**, common in Spain | to confirm |
| Drift | q·dr ≤ 0.005 h with brittle infills, 0.0075 h ductile, 0.010 h isolated (SLD, use classes I–II) | none explicit | to confirm |
| Wind basis | 10-minute mean at 10 m, terrain II, 50 years; vb,0 25 to 31 m/s by zone | qb = 0.42, 0.45, 0.52 kN/m² in zones A, B, C | to confirm |

**France, arrêté of 22 Oct 2010** (two faithful copies, weight 4, to confirm): agr = 0.4, 0.7, 1.1, 1.6, 3.0 m/s²
by zone; γI = 0.8, 1.0, 1.2, 1.4; ground B S = 1.35 with TB/TC/TD = 0.05/0.25/2.5 s in zones 1–4, and S = 1.2 with
0.15/0.5/2.0 s in zone 5; ν = 0.4. The vertical ratio avg/ag reads 0.8 (zones 1–4) and 0.9 (zone 5) in the 2010
Journal officiel and the other way round in the consolidated text: a disagreement to settle in the official
consolidated version.

**Belgium** (industry fiches, to confirm): 6.10a and 6.10b with ξ = 0.85, so D = L = 1 gives 2.65; snow ψ1 = 0;
offices 3.0 kN/m²; αn by storeys from 0.90 at three storeys to 0.73 at twenty.

**Netherlands** (engineering reports, to confirm): 6.10b with 1.20·G, so 2.70; ψ0 = 0.4 for dwellings and 0 for
snow and wind; dwellings 1.75 kN/m²; movable partitions add 0.80 kN/m².

**Austria** (a university thesis citing ÖNORM B 1991-1-1:2017, to confirm): offices 3.0 kN/m² in office buildings,
2.0 in office areas of existing buildings; dwellings 2.0.

**Spectra at about 0.25 g, stiff soil.**

| Case | Plateau | Sa(1 s) |
|---|---|---|
| Italy, ag 0.25 g, ground B, F0 = 2.4 and TC* = 0.30 s (typical grid values, assumed) | 0.70 g | 0.29 g |
| Spain, ρ·ab = 0.25 g, soil II, K = 1.0 (the top of the Spanish map) | 0.64 g | 0.33 g (0.43 g with K = 1.3) |
| France, zone 1–4 parameters, ag 0.25 g, ground B | 0.84 g | 0.21 g |
| France, zone 5 parameters (the Antilles) | 0.75 g | 0.375 g |

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| NTC 2018 | own profile over EN | the site grid spectrum with F0, TC* and CC; G1/G2; four limit states; qlim with KR |
| Código Estructural | EN 1992 and 1993 profiles with Spanish choices | αcc = 1.0, γM0 = 1.05 |
| CTE DB SE and SE-AE | own loads profile over EN | Spanish ψ, partitions as permanent load |
| NCSE-02 | own seismic family | ac = S·ρ·ab, the K·C spectrum, ν/μ by ductility |
| NF EN, DIN EN, NBN EN, NEN-EN, NP EN | national-annex profiles over EN, like the UK one | each annex's values, once read |
| SIA 260 to 267 | own family | after the norms are bought |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Italy | NTC 2018 in full | gazzettaufficiale.it |
| Spain | CTE, NCSE-02, Código Estructural | codigotecnico.org, boe.es |
| France | the seismic arrêté | Légifrance, AIDA-INERIS |
| Germany | MVV TB; the GFZ hazard tool | dibt.de, gfz.de |
| Portugal | the despacho and the LNEC avisos | Diário da República, lnec.pt |
| Belgium | summary fiches of the annexes to EN 1990 and 1991-1-1 | cstc.be |

**Worked examples for verification:** the JRC's Eurocode 8 worked examples (an RC building in DCM and DCH and a
steel building), the JRC's steel building examples under EN 1990, 1991 and 1993, and an NTC 2018 seminar example
from the Lecco engineers' order. With each country's values swapped in, they become national benchmarks.

See [brazil-europe.md](brazil-europe.md) for the factor sums of the Nordic annexes and the second generation,
[RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
