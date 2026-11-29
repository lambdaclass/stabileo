# CIRSOC and INPRES-CIRSOC: Argentine loads

## Identity

| Code | Subject | Edition in Stabileo | In force |
|---|---|---|---|
| CIRSOC 101 | Dead and imposed loads, combinations | 2025 | Resolución 11/2026, from 22 January 2026 |
| CIRSOC 102 | Wind | 2025 | Resolución 11/2026, from 22 January 2026 |
| CIRSOC 104 | Snow and ice | 2005 | Resolución 247/2012, from 1 January 2013 |
| INPRES-CIRSOC 103 Part I | Seismic, general | 2018 | Resolución 30/2019 |

INTI publishes all of them for free, with their commentaries. The 2005 editions of CIRSOC 101 and 102, which
Resolución 11/2026 replaced for national works, are also free on INTI. Stabileo lists them and refuses them
because it has not implemented them. [editions/cirsoc-earlier.md](../editions/cirsoc-earlier.md) records the
earlier generations and what changes between them.

## What they cover, and what Stabileo implements

| Code | Subject | Stabileo |
|---|---|---|
| CIRSOC 101 §2 | Strength combinations 1 to 7 with exceptions 1 and 2 | yes |
| CIRSOC 101 §2.3.3, §2.4.2 | Combinations with atmospheric ice; extraordinary events and residual capacity | partly: a model with ice or extraordinary cases is told they apply, with the clauses; the rows are not generated |
| CIRSOC 101 §3 | Unit weights of materials (Tablas 3.1 and 3.2) | partly: the converted text misses three pages of the tables (masonry, bricks, timber, mortars), which are typed by hand today |
| CIRSOC 101 §4 | Imposed loads (Tabla 4.1), partitions, concentrated loads, reduction by area, heavy loads, assembly, one-way slabs, roofs | yes; concentrated loads stop the plan for a manual check |
| CIRSOC 101 thermal | Temperature actions | yes |
| CIRSOC 102 | Velocity pressure, exposure, topography, gust factor, external and internal pressure, minimum load, service wind | yes for buildings; components and cladding partly |
| CIRSOC 104 | Ground snow for 166 localities, flat and sloped roofs, unbalanced and drifted snow, rain on snow | yes |
| INPRES-CIRSOC 103 I | Zones, site classes, spectrum, importance, R, Cd and Ω0, static method, period, vertical component, torsion, drift | yes for the static method, admitted by Tabla 2.5 from the declared plan regularity (torsion, re-entrant corners, orthogonality) and height regularity (stiffness, weak storey, mass, geometry); unstated height regularity is read as regular and said, and computed masses that jump 30 % between levels are flagged |

## Relations

| Code | Mother | What changes |
|---|---|---|
| CIRSOC 101-2025 | ASCE 7-10 and 7-16 | Classrooms 3.0 kN/m² (ASCE 1.92, +56 %); dwelling balconies 5.0 (ASCE 2.87, +74 %); offices 2.5 (+4 %); one-way slabs under 5 kN/m² not reduced; a roof live load for light roofs ASCE does not have; crowd impact × 1.5 near the load |
| CIRSOC 102-2025 | ASCE 7-16 and 7-22 | Three maps (risk categories I, II, III–IV) where ASCE has four; Kz floor at 5 m (ASCE 4.57 m); Kd kept inside qz; minimum 0.75 kN/m² on walls and 0.40 kN/m² on the roof projection (ASCE 0.766 and 0.383); arched-roof coefficients from wind-tunnel data where ASCE keeps a 1914 model; no tornadoes |
| CIRSOC 104-2005 | ASCE 7 of 1998–2002 | Snow at 50 years with a factor of 1.6, where ASCE 7-22 uses risk-targeted snow with 1.0; drift heights read from curves about 5 % below the ASCE formula |
| INPRES-CIRSOC 103-2018 I | UBC-97, ASCE 7 and ENV 1998 | Spectrum from Ca and Cv with Na = 1 and Nv = 1.2; R = 7 for concrete moment frames (ASCE 8); the vertical component in every zone; no accidental eccentricity for torsionally regular buildings; each direction alone for orthogonal systems, with no 30 % rule; drift 0.010 to 0.025 |

In zone 4 on site SD the INPRES plateau is 1.00 g, close to EN 1998 type 1 on ground C at 0.35 g (1.01 g). At
3 s INPRES gives 0.236 g and EN 1998 0.134 g, because the INPRES velocity branch runs to 13 s.

Rules others could borrow: the occupancy-probability table for the live load in the seismic mass (Tabla 3.3), and
CIRSOC 102's arched-roof coefficients. See [RELATIONS.md](../RELATIONS.md).

## How Stabileo verifies it

The repository holds the official texts converted from INTI's PDFs ([CIRSOC/](../CIRSOC/CAPABILITY-INDEX.md)),
and tests read them directly.

The 2026-11 audit checked 211 values against:
- the official texts, byte-identical to the files INTI serves today for CIRSOC 101, 102 and 104;
- the annexes of Resolución 11/2026 in the Boletín Oficial;
- ASCE 7 public material;
- the worked examples of the official commentaries.

Values checked and correct:
- all 166 ground-snow rows;
- the combinations, the live-load reduction and 49 of the 55 occupancy rows;
- the seismic spectrum, coefficient floors, period, R, Cd and Ω0, and the vertical action.

Corrections made:
- No basic wind speed is assumed: the plan asks for V from Fig. 1.5-1 for the risk category. The previous default
  was the 2005 Buenos Aires value, 45 m/s, against 55.1 m/s in the 2025 code, and the default exposure is now C.
- The minimum wind case adds the roof band.
- A partition allowance under 0.75 kN/m² is raised to it.
- Assembly loads above 5 kN/m² go on to the heavy-load reduction, as §4.7.5 reads.
- CIRSOC 104 records its legal instrument.

Closed since the audit: the height regularity of Tabla 2.5 before the static method (weak storey, stiffness, mass and
geometry irregularity, re-entrant corners, non-orthogonal elements; a computed mass jump of 30 % is flagged).

Still open:
- the ice and extraordinary-event combinations as generated rows;
- the missing pages of Tablas 3.1 and 3.2.

## Official sources

- [INTI, CIRSOC regulations](https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos)
- [Resolución 247/2012](https://www.argentina.gob.ar/normativa/nacional/norma-199224/texto), Secretaría de Obras Públicas
- [INPRES](https://www.inpres.gob.ar), zoning by department and by coordinates
