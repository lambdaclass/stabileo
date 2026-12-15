# Hispanic America: the codes Stabileo plans

None of these codes is implemented yet. This page records what is in force, where each code comes from, and what
an implementer has to build. Values marked "to confirm" in the 2026-11 map were not read in an official text.

## In force on 29 November 2026

| Country | Codes | Pending |
|---|---|---|
| Mexico (Mexico City) | NTC 2023: Criterios y Acciones, Sismo, Viento, Concreto, Acero; in force since 7 November 2023 | A revision of the Reglamento and the NTC was announced for 2024–2029 |
| Mexico (federal practice) | CFE MDOC Diseño por Sismo 2015 and Diseño por Viento 2020, reference manuals used outside Mexico City | |
| Colombia | NSR-10 (Decreto 926 of 2010) with Decretos 2525/2010, 092/2011, 340/2012, 945/2017, 2113/2019, 1711/2021, 1401/2023 and 1580/2023 — checked | AIS 100-24, the proposed successor, was presented title by title to the commission on 6 Feb 2026 and is not adopted |
| Peru | E.020 (2006), E.030-2026 (Resolución Ministerial 183-2026-VIVIENDA of 28 Apr 2026, checked), E.060 (DS 010-2009), E.090 (DS 011-2006, steel) | The transition keeps the 2018 edition for projects with an approved Invierte.pe file, a permit procedure already started, or Fast Track works; RM 217-2026 amended it (to confirm) |
| Chile | NCh 433 Of1996 Mod2009 (the 2026 decree calls it NCh 433:2010) with DS 61 (seismic), NCh 432.Of71 (wind), NCh 1537 (loads), NCh 3171:2017 (combinations, in force since about 17 Apr 2025 by Decreto Exento 54/2024), DS 60 with ACI 318S-08 (concrete), NCh 427/1 and /2 (steel) | NCh 433:2026 from about 10 Feb 2027 (MINVU Decreto Exento 28/2026, Diario Oficial 10 Aug 2026); NCh 432:2025 from about 18 Feb 2027 (MOP Decreto Exento 584/2026, Diario Oficial 18 Aug 2026). The mandatory NCh standards are free on MINVU's portal |
| Costa Rica, Guatemala, Bolivia | CSCR-2010 (2014 revision), AGIES NSE 2024 (in force since 1 October 2026), NBDS-2023 | CSCR-2025 awaits its decree; see [central-america-caribbean-andes.md](central-america-caribbean-andes.md) |

## Where they come from

| Code | Mother | Main differences |
|---|---|---|
| NTC CDMX 2023 | its own | Site spectra by coordinates from the SASID tool; three live-load intensities (Wm, Wa, W) instead of combination factors; load factors by occupancy group (1.3/1.5 or 1.5/1.7, 1.1 with an accidental action); reductions Q′ and R = k1·R0 + k2 |
| CFE MDOC Sismo 2015 | its own | National hazard by coordinates (PRODISIS) |
| NSR-10 Título A | NEHRP and ASCE 7-05 | Fa and Fv of ASCE 7-05 indexed by Aa = SS/2.5 and Av = S1; TL = 2.4·Fv; drift 1 % from unreduced elastic forces; R reduced by irregularity and redundancy factors |
| NSR-10 Título B | ASCE 7-05 | 1.6 W; its own live and partition loads; volcanic ash on roofs |
| NSR-10 Título C, DS 60 | ACI 318S-08 | One-way shear without the size effect of ACI 318-19 |
| E.030-2026 | its own, with NEHRP-like site terms | C(T) with TP and TL; S, TP and TL interpolated by Vs30 inside S2 and S3; C/R ≥ 0.11; drift 0.007 for concrete from 0.75·R or 0.85·R; the H/V site period for categories A and B in zone 4 (next worse profile when Ts > 0.65·TP); base isolation for new A1 health buildings in zones 3 and 4 |
| E.060 (2009) | ACI 318-05/08 layout with ACI 318-99 factors | 1.4D + 1.7L and 1.25(D + L) ± E; φ 0.85 in shear, 0.70 tied and 0.75 spiral columns; As,min = 0.22·√f'c/fy·bw·d |
| E.090 (2006) | AISC LRFD of the 1990s | φc 0.85, φb 0.90; 1.2D + 1.6L and 1.2D ± 1.0E + 0.5L + 0.2S |
| NCh 433 with DS 61, and NCh 433:2026 | its own | Sa = S·A0·α/(R*/I) with α by soil (checked: the soil table and the formulas agree in DS 61 and NCh 433:2026); R* = 1 + T*/(0.10·T0 + T*/R0); static C between Cmin = A0·S/6g and Cmax (checked); minimum modal shear I·S·A0·P/6g (checked); drift at the centre of mass 0.002, which NCh 433:2026 sets by system (0.0020 h concrete, 0.0025 h steel frames); importance down to 0.6; NCh 433:2026 adds type F sites near active faults |
| NCh 3171:2017 | ASCE 7 LRFD combinations | 1.2D + 1.4E + L + 0.2S and 0.9D + 1.4E, with E at service level from NCh 433; 1.6W, or 1.3W without Kd |
| NCh 432:2025 | ASCE 7-22 procedures | Keeps a 50-year 3-second gust at 10 m with importance factors 0.87, 1.00, 1.15, 1.22, used with 1.6 W of NCh 3171; it takes ASCE 7-22's procedures, not its strength-level maps |

## Numbers that matter

**Drift.** NSR-10, E.030 and NCh 433 are about two to three times stricter than ASCE 7 (1.8 to 3.0 in the table below). On one basis (elastic drift
under reduced forces, R ≈ 8 frame):

| Code | Allowed elastic drift |
|---|---|
| ASCE 7-22 | 0.0036 |
| NTC CDMX | 0.0038 |
| NSR-10 | 0.0013 (0.0018 with cracked sections); with Colombia's own R0 = 7 for special concrete frames, 0.0014 and 0.0020 |
| E.030-2026 | 0.0012 |
| NCh 433 | 0.002 under reduced forces with R* of 5 to 10 (NCh 433:2026: 0.0020 concrete, 0.0025 steel frames) |

Each code computes drift its own way, so each needs its own procedure. Applying ASCE's limit to these countries
would be unsafe.

**Spectra at a common site** (rock PGA about 0.40 g, stiff soil):
- NSR-10 profile D plateau 1.10 g;
- E.030-2026 soil S2 plateau 1.24 g, the upper bound in zone 4 (S2 now interpolates by Vs30);
- NCh 433 soil D peak 1.48 g at 0.52 s.

The design ordinates for a concrete moment frame come out close: NSR-10 0.157 g, E.030 0.155 g, NCh 433 0.168 g
after its Cmax cap.

**Live loads, offices (kN/m²).** NSR-10 2.0; NTC CDMX 2.5 (1.8 in the seismic mass); NCh 1537 2.5 for private
offices without equipment and 5.0 for public ones; ASCE 7-22 2.39; CIRSOC 101-2025 2.5. NSR-10 takes partitions
as dead load by use and storey height (Table B.3.4.3-1): in offices 1.0 for movable full-height partitions and 2.0
for masonry, in dwellings 2.0 light and 3.0 masonry.

**Combinations, D = L = 1.** NTC group B 2.80, group A 3.20; NSR-10 2.80; E.060 3.10; NCh 3171 2.80;
ASCE 7-22 2.80.

## The large codes in more detail (2026-11, second pass)

Values are to confirm unless marked checked; most were read in one official text.

**Mexico City, NTC-Sismo 2023.** Site coordinates give a0, c, k, Ta, Tb and Ts from SASID. Sa = a0 + (c − a0)·T/Ta
below Ta, c up to Tb, c·p·(Tb/T)² beyond, with p = k + (1 − k)·(Tb/T)². The elastic ordinate is divided by Q′
(ductility, period-dependent) and by R′, with overstrength R = k1·R0 + k2 (R0 2.0 for Q ≥ 3, k1 0.8 to 1.25 by
the number of bays, k2 = 0.5·[1 − (T/Ta)^½]). Three performance levels: life safety (drifts × Q·R′ ≤ γSV, 0.030
for a high-ductility concrete frame), immediate occupancy (R′ = 0.75·R, drifts × R′ ≤ γOI = 0.0075), and
non-structural damage under the frequent intensity (Ks = 1/6 to 1/4 of the base design, drift 0.002, or 0.004 with
detached elements). Return periods: frequent at least 20 years, base design at least 250, infrequent at least 475.
Group A concrete and steel buildings are held to γSV ≤ 0.015. The 2023 text was read in its version prepared for
publication and the load factors in the 2017 Gaceta: all to confirm until the 2023 Gaceta is read.

**Colombia, NSR-10.** Aa and Av by municipality (Bogotá 0.15 and 0.20, Medellín 0.15 and 0.20, Cali 0.25 and
0.25), soil profiles A to F with Fa and Fv, use groups with I = 1.0 to 1.5. Plateau 2.5·Aa·Fa·I up to
TC = 0.48·Av·Fv/(Aa·Fa), then 1.2·Av·Fv·I/T, and 1.2·Av·Fv·TL·I/T² beyond TL = 2.4·Fv. The structure is analysed
for the motion not divided by R, drifts are checked at 1.0 % of the storey height (0.5 % for ordinary masonry,
× 0.7 with cracked sections), and the element forces take E = Fs/R with factor 1.0 (stated in Títulos A and B;
to confirm, since two titles of one code are one source). Concrete follows
ACI 318-08 (φ 0.90, 0.75 and 0.65; β1 0.85 to 0.65; As,min = max(0.25·√f'c, 1.4)/fy·bw·d) and steel AISC 360-05
(φ 0.90). Wind is a 3-second gust at 10 m, exposure C, with 1.6 W or 1.3 W without Kd.

**Chile.** Zones 1 to 3 with A0 = 0.20, 0.30, 0.40 g; site types A to F; categories I to IV with I = 0.6, 1.0,
1.2, 1.2; special concrete frames R = 7 for the static method and R0 = 11 for the modal one. Its spectrum is in
design format: S·A0·α is divided by R*, which is about 7 at 1 s on soil D, so its raw ordinates (1.11 g peak at
A0 = 0.30 g on soil D) are not comparable with an elastic 475-year plateau. Loads: dwellings 2.0 kPa, offices 2.5
private and 5.0 public, movable partitions at least 0.7 kN/m² unless L ≥ 4.0.

**Peru.** V = Z·U·C·S·P/R with Z = 0.45, 0.35, 0.25, 0.10; U = 1.5, 1.3, 1.0; R = R0·Ia·Ip with R0 = 8 for
concrete frames, 7 dual, 6 walls, 3.5 limited-ductility walls; the static method uses C = 2.5 up to TP; modal
combination 0.25·Σ|r| + 0.75·√Σr². Drift limits: concrete 0.007, steel 0.010, masonry 0.005, limited-ductility
walls 0.004. At Z = 0.25 on S2 the plateau is 0.81 g and Sa(1 s) 0.49 g, against NSR-10's 0.81 g and 0.57 g at
Aa = Av = 0.25 on profile D. The E.020 load values were not read.

**Sources that settle values.** Chile's mandatory standards are free on MINVU's portal (normastecnicas.minvu.cl),
which raised four Chilean values to checked; Colombia's titles are published by the ministry; Peru's E.030-2026,
E.060 and E.090 are on gob.pe. Mexico City's servers and several university repositories refused automated
access, which leaves the Mexican 2023 values and most second sources open.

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
| NCh 433 with DS 61, and NCh 433:2026 | its own | α(T), R*, Cmin and Cmax, the drift by system; the edition chosen by permit date |
| NCh 3171:2017 | ASCE 7-22 combinations, with its own factors | 1.4E at service level, 1.6W |
| NCh 432:2025 | ASCE 7-22 wind procedures | the 50-year gust with Chile's importance factors |

## Sources

- [NTC CDMX 2023, Instituto para la Seguridad de las Construcciones](https://www.isc.cdmx.gob.mx)
- [NSR-10 and its decrees, Ministerio de Vivienda de Colombia](https://minvivienda.gov.co)
- [E.030-2026 and RM 183-2026-VIVIENDA](https://www.gob.pe/vivienda)
- [Diario Oficial de Chile](https://www.diariooficial.interior.gob.cl) and [LeyChile](https://www.bcn.cl/leychile), for DS 60, DS 61 and the decrees declaring NCh 433:2026 and NCh 432:2025

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
