# ACI 318 and CIRSOC 201: reinforced concrete

## Identity

| | |
|---|---|
| Mother code | ACI 318-19, *Building Code Requirements for Structural Concrete*, American Concrete Institute. ACI 318-25 is published. |
| Stabileo implements | CIRSOC 201-2025, which adopts ACI 318-19 with partial updates from ACI 318-25 (its preface says so), in SI units with Argentine materials |
| CIRSOC 201-2005 | Adopts ACI 318-05. In force from 2013 (Resolución SOP 247/2012) until Resolución 11/2026 put the 2025 edition in force on 22 January 2026. INTI publishes it for free. Stabileo lists it and refuses it today. |
| Seismic detailing in Argentina | CIRSOC 201-2025 §18.1 and §21.2.4 send it to INPRES-CIRSOC 103 Part II, which follows the New Zealand code NZS 3101 (both editions cite it). The concrete sheets design with its 2021 edition, the one in force, or with that of 2005 or ACI 318-19 chapter 18 if the project says so; the older member checks run chapter 18 marked "not verified". |
| Access | ACI 318 is sold by ACI; faculty get it free through the ACI Faculty Network. CIRSOC 201 is free on [INTI](https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos). |

## What it covers, and what Stabileo implements

| Ch. | Subject | Stabileo |
|---|---|---|
| 5, 6 | Loads; analysis, cracked stiffness, slenderness and moment magnifier, the 1.4 limit on second-order moments | yes, except redistribution and inelastic analysis |
| 7, 8 | One-way and two-way slabs: thickness, minimum steel, spacing, punching with moment transfer, drop panels, post-tensioned slabs, joists | partly: the direct design and equivalent frame coefficients, integrity bars and corner steel are not verified |
| 9 | Beams: strain limit, flexure, shear, torsion, minimum steel, development and cut-off, skin, stirrup spacing | yes; deep beams (9.9) no |
| 10 | Columns: dimensions, steel ratio 1 to 8 %, ties and spirals, biaxial bending | yes |
| 11 | Walls: in-plane shear, minimum reinforcement, spacing | yes; slender wall alternative (11.8) no |
| 12 | Diaphragms | no |
| 13 | Foundations: footings, combined footings, pile caps | partly; mats partly, deep foundation members no |
| 15, 16 | Joints; connections, corbels | partly |
| 17 | Anchoring to concrete | no |
| 18 | Earthquake-resistant structures | run as a check marked "not verified" |
| 19, 20 | Concrete and steel properties; cover | properties and cover yes; durability tables no |
| 21, 22 | Strength reduction factors; sectional strength | yes; bidirectional one-way shear (22.5.1.11) no |
| 23 | Strut-and-tie | no |
| 24 | Serviceability: deflection and crack control | yes |
| 25 | Reinforcement details: spacing, hooks, development, splices, transverse | partly: headed and mechanical bars and bundles no |
| 26, 27, App. A | Construction documents; existing structures; nonlinear response history | tolerances only |

## Relations

**Derived codes.**

| Code | Country | Mother |
|---|---|---|
| CIRSOC 201-2025 | Argentina | ACI 318-19 with partial ACI 318-25 updates |
| CIRSOC 201-2005 | Argentina | ACI 318-05 |
| SNI 2847:2019 | Indonesia | ACI 318M-14, with listed deviations |
| NSR-10 Título C | Colombia | ACI 318S-08 with modifications |
| E.060 (2009) | Peru | ACI 318-05/08 (not confirmed) |
| NCh 430 with DS 60 | Chile | ACI 318-08 with Chilean rules for walls (not confirmed) |
| NSCP 2015, SBC 304 | Philippines, Saudi Arabia | ACI 318-14 (not confirmed) |
| AGIES NSE 2024 | Guatemala | ACI 318S-19 with modifications (to confirm) |
| REP-2021 | Panamá | ACI 318-19 (to confirm) |
| CSCR-2010 | Costa Rica | ACI 318-08 by reference (to confirm) |
| Dubai Building Code 2021 | United Arab Emirates | ACI 318-19 (to confirm) |
| MNBC 2020/2025 Part 3 | Myanmar | ACI 318-08 with amendments (to confirm) |
| Ministerial Regulation B.E. 2566 | Thailand | the load and φ factors of ACI 318-99 (to confirm) |
| Concrete design specification 2017 | Taiwan | ACI 318-05 for the 2017 revision (to confirm: weight 5, a search excerpt counts nothing); a 2023 edition on ACI 318-19 is cited but not read |

**Where CIRSOC 201-2025 differs from ACI 318-19.**

| Topic | ACI 318-19 | CIRSOC 201-2025 |
|---|---|---|
| Stirrup spacing caps (Table 9.7.6.2.2) | 600 / 300 mm | 400 / 200 mm |
| fy in the squash load | ≤ 550 MPa | ≤ 500 MPa |
| Hooked development | the 318-19 equation in db^1.5 | the 318-14 linear equation |
| Column dimensions | none | ≥ 200 mm and bars ≥ Ø12; spirals ≥ 300 mm and Ø10 |
| Cover | 40 mm beams and columns | 35 mm ≥ db + 5 to main bars, 25 mm to stirrups, 55 mm on lean concrete, plus 5 mm without execution control |
| Compression lap | 0.071·fy·db, a third longer below 21 MPa | 0.07·fy·db, for f'c ≥ 20 MPa |
| Minimum f'c | 17 MPa | 20 MPa |
| Wall threshold (11.6.1) | 0.5·φ·αc·λ·√f'c·Acv with US αc | printed as 0.04·φ·αc·λ·√f'c·Acv with SI αc |

The printed wall threshold is about twelve times lower than the SI form of ACI's, which suggests a unit conversion
applied twice. It asks for more steel, never less. Stabileo applies the official text, and the question is
worth raising with INTI-CIRSOC.

**Compared with EN 1992-1-1** (same nominal materials; load factors differ, so these show tendencies):
- the ACI family asks about twice the beam minimum steel and five times the column minimum;
- its shear strength without stirrups is lower at depth;
- its stirrup spacing caps are tighter;
- punching capacities come out close at ρ = 1 %, and EN rewards more flexural steel where ACI does not.

See [RELATIONS.md](../RELATIONS.md).

## How Stabileo verifies it

The 2026-11 audit compared 147 implemented values with:
- the official CIRSOC 201-2025 text, re-rendering pages where the converted text lost glyphs;
- the CIRSOC 201-2005 text;
- SNI 2847:2019, a legal copy of a derived code;
- published commentary on the ACI 318 editions.

Corrections made:
- beams up to 250 mm deep get the minimum stirrups once Vu exceeds φVc (Table 9.6.3.1);
- the wall threshold carries αc as printed;
- columns whose second-order moment exceeds 1.4 times the first-order one fail (§6.2.5.3);
- a column above 0.75·Pc reads as unstable;
- √f'c is capped at 8.3 MPa in two punching and pile cap expressions;
- the compression lap is 0.07·fy·db;
- the printed stirrup hook is max(6db; 75 mm).

Closed since the audit:
- spiral column cover, 35 mm or 40 mm by bar (Tabla 20.5.1.3.1 (c));
- the CIRSOC 201-2005 values that differ (slab steel 0.0018·420/fy ≥ 0.0014, slab spacing 25·db and 300 mm,
  1.33·dagg between bars), kept in the engine for the edition choice.

Still open: bidirectional one-way shear (22.5.1.11).

The INTI download of CIRSOC 201-2025 today differs from the file the repository converted only in its signature
sheet; the numbers agree page by page.

## Official sources

- [CIRSOC 201-2025](https://icomunicacion.inti.gob.ar/2025/cirsoc/Reglamento_CIRSOC_201-25.pdf) and [CIRSOC 201-2005](https://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/area100a/reglamento201completo.pdf), INTI
- [INPRES-CIRSOC 103 Part II, April 2021 edition](https://www.inti.gob.ar/assets/uploads/files/cirsoc/06-reglamentos-2da-generacion/area100/06_Area100_06-Reglamento-IC-103-Parte-II-2021_APROBADO.pdf), INTI
- [ACI 318-25 seminar summary](https://www.concrete.org/Portals/0/Files/PDF/Seminar_318-25_ConcreteDesignStandard.pdf), ACI
- [An overview of changes from ACI 318-14 to ACI 318-19](https://iccsafe.org/wp-content/uploads/An-Overview-of-Changes-from-ACI-318-14-to-ACI-318-19.pdf), ICC
