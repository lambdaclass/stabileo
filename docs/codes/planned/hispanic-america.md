# Hispanic America: the codes Stabileo plans

None of these codes is implemented yet. This page records what is in force, where each code comes from, and what
an implementer has to build. Values marked "to confirm" in the 2026-11 map were not read in an official text.

## In force on 29 November 2026

| Country | Codes | Pending |
|---|---|---|
| Mexico (Mexico City) | NTC 2023: Criterios y Acciones, Sismo, Viento, Concreto, Acero; in force since 7 November 2023 | A revision of the Reglamento and the NTC was announced for 2024–2029 |
| Mexico (federal practice) | CFE MDOC Diseño por Sismo 2015 and Diseño por Viento 2020, reference manuals used outside Mexico City | |
| Colombia | NSR-10 (Decreto 926 of 2010) with its amending decrees up to 1401 and 1580 of 2023 | AIS 100-24, the proposed successor, is not adopted |
| Peru | E.020 (2006), E.030 (2026, Resolución Ministerial 183-2026-VIVIENDA; projects already filed may keep the 2018 edition), E.060 (2009) | |
| Chile | NCh 433 Of1996 Mod2009 with DS 61 (seismic), NCh 432.Of71 (wind), NCh 1537 (loads), NCh 3171 (combinations), DS 60 with ACI 318S-08 (concrete) | NCh 433:2026 applies from 10 February 2027 and NCh 432:2025 from 18 February 2027 |
| Costa Rica, Guatemala, Bolivia | CSCR-2010 (2014 revision), AGIES NSE 2024 (in force since 1 October 2026), NBDS-2023 | CSCR-2025 awaits its decree; see [central-america-caribbean-andes.md](central-america-caribbean-andes.md) |

## Where they come from

| Code | Mother | Main differences |
|---|---|---|
| NTC CDMX 2023 | its own | Site spectra by coordinates from the SASID tool; three live-load intensities (Wm, Wa, W) instead of combination factors; load factors by occupancy group (1.3/1.5 or 1.5/1.7, 1.1 with an accidental action); reductions Q′ and R = k1·R0 + k2 |
| CFE MDOC Sismo 2015 | its own | National hazard by coordinates (PRODISIS) |
| NSR-10 Título A | NEHRP and ASCE 7-05 | Fa and Fv of ASCE 7-05 indexed by Aa = SS/2.5 and Av = S1; TL = 2.4·Fv; drift 1 % from unreduced elastic forces; R reduced by irregularity and redundancy factors |
| NSR-10 Título B | ASCE 7-05 | 1.6 W; its own live and partition loads; volcanic ash on roofs |
| NSR-10 Título C, DS 60 | ACI 318S-08 | One-way shear without the size effect of ACI 318-19 |
| E.030-2026 | its own, with NEHRP-like site terms | C(T) with TP and TL; C/R ≥ 0.11; drift 0.007 for concrete from 0.75·R or 0.85·R; site period from H/V measurements; base isolation for new major hospitals in zones 3 and 4 |
| E.060 (2009) | ACI 318-05/08 layout with ACI 318-99 factors | 1.4D + 1.7L and 1.25(D + L) ± E; φ 0.85 in shear, 0.70 for tied columns |
| NCh 433 with DS 61 | its own | Spectrum α(T) by soil; reduction R* by period; base shear between Cmin and Cmax; drift 0.002 at the centre of mass; importance down to 0.6 |
| NCh 432:2025 | ASCE 7-22 wind | Strength-level wind, while Chilean combinations have used 1.6 W |

## Numbers that matter

**Drift.** NSR-10, E.030 and NCh 433 are three to four times stricter than ASCE 7. On one basis (elastic drift
under reduced forces, R ≈ 8 frame):

| Code | Allowed elastic drift |
|---|---|
| ASCE 7-22 | 0.0036 |
| NTC CDMX | 0.0038 |
| NSR-10 | 0.0013 (0.0018 with cracked sections) |
| E.030-2026 | 0.0012 |
| NCh 433 | 0.002 under reduced forces with R* of 5 to 10 |

Each code computes drift its own way, so each needs its own procedure. Applying ASCE's limit to these countries
would be unsafe.

**Spectra at a common site** (rock PGA about 0.40 g, stiff soil):
- NSR-10 profile D plateau 1.10 g;
- E.030-2026 soil S2 plateau 1.24 g;
- NCh 433 soil D peak 1.48 g at 0.52 s.

The design ordinates for a concrete moment frame come out close: NSR-10 0.157 g, E.030 0.155 g, NCh 433 0.168 g
after its Cmax cap.

**Live loads, offices (kN/m²).** NSR-10 2.0; NTC CDMX 2.5 (1.8 in the seismic mass); NCh 1537 2.5; ASCE 7-22
2.39; CIRSOC 101-2025 2.5. NSR-10 asks for far more partition load where walls are masonry (2.0 to 3.0 as dead
load).

**Combinations, D = L = 1.** NTC group B 2.80, group A 3.20; NSR-10 2.80; E.060 3.10; NCh 3171 2.80;
ASCE 7-22 2.80.

## Rules others could borrow

- **NTC CDMX:**
  - the live-load triad;
  - the non-structural damage limit under the frequent earthquake;
  - overstrength computed from redundancy and period.
- **NSR-10:** drift on unreduced forces with an explicit cracked-section factor.
- **E.030-2026:**
  - the C/R floor;
  - the H/V site period check;
  - base isolation for major hospitals.
- **NCh 433:**
  - period-dependent R*;
  - the Cmin and Cmax bounds;
  - an importance factor below 1 for low-occupancy buildings.

## What an implementer has to build

| Code | Profile on | Procedures |
|---|---|---|
| NTC CDMX | its own | spectrum from typed SASID parameters, Q′ and R, combinations by intensity, performance checks |
| NSR-10 A and B | ASCE 7-05 | spectrum with TL = 2.4·Fv, R by φ factors, elastic drift; ASCE 7-05 wind |
| NSR-10 C, DS 60, E.060 | ACI 318-08, on the planned ACI 318-19 profile | 318-08 shear and development; Chilean wall boundary elements |
| E.030-2026 and 2018 | its own | C(T), the C/R floor, 0.75R and 0.85R, the H/V soil shift |
| NCh 433 with DS 61, and NCh 433:2026 | its own | α(T), R*, Cmin and Cmax, the 0.002 drift; the edition chosen by permit date |
| NCh 432:2025 | ASCE 7-22 wind | Chilean speeds |

## Sources

- [NTC CDMX 2023, Instituto para la Seguridad de las Construcciones](https://www.isc.cdmx.gob.mx)
- [NSR-10 and its decrees, Ministerio de Vivienda de Colombia](https://minvivienda.gov.co)
- [E.030-2026 and RM 183-2026-VIVIENDA](https://www.gob.pe/vivienda)
- [Diario Oficial de Chile](https://www.diariooficial.interior.gob.cl) and [LeyChile](https://www.bcn.cl/leychile), for DS 60, DS 61 and the decrees declaring NCh 433:2026 and NCh 432:2025

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
