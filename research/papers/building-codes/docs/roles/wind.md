# The wind role across codes: inputs, process, checks and outputs

This page reads every documented wind code by what an implementer has to handle. Values come from the code pages
and keep their status; values not yet read in an official text are marked to confirm.

## What sets a code apart: the speed and its factor

A wind code is defined first by what its basic speed means (averaging time, return period, terrain, height) and
by the load factor that goes with it. The two always travel together: a strength-level speed takes a factor near
1.0, a 50-year speed one near 1.5. Mixing one code's speed with another's factor is the most common wind error.

| Basis | Factor in the strength combination | Codes |
|---|---|---|
| 3-second gust, strength level (700-year for ordinary buildings), exposure C, 10 m | 1.0·W | ASCE 7-10 to 7-22 (implemented); CIRSOC 102-2025 (implemented, three maps where ASCE has four); BCP 2021 (100 mph inland, 120 mph on the coast, one speed for every risk category; return period not stated, to confirm); Dubai |
| Own minimum speed, return period not stated in the text read | 1.0·W | NEC-15 (V ≥ 21 m/s at 10 m, σ table; to confirm: below a strength-level speed, the pairing under-designs) |
| 3-second gust, service level (50-year), as in ASCE 7-05 | 1.6·W (1.3·W without Kd in NSR-10 and NCh 3171) | NSR-10 Título B, REP-2021, BNBC 2020; NCh 432:2025 from February 2027, which takes ASCE 7-22's procedures with Chile's 50-year gust and importance factors 0.87 to 1.22 |
| 50-year speed (2 % annual), UBC 1997 method, q = 0.0048·V² kg/m² with V in km/h, no Kd | 1.3·W | Guatemala NSE 2-2024 (CR6, CR7; read in the official text). NSE 7.1-2024 §4.1.3 also permits ASCE 7-22's combinations, whose 1.0·W with these pressures would drop the wind by 23 % (see `research/PAPER.md` §4.6) |
| 3-second gust, own national map | the code's own factor | NBR 6123:2023 (Brazil, 50 years, S3 by return period); IS 875 Part 3 with q = 0.6·V² and a cyclone factor; TCVN 2737:2023 (20-year gust with γf = 2.1, to confirm) |
| 10-minute mean, 50 years, terrain II, 10 m, with a gust factor inside qp | 1.5·W | EN 1991-1-4 (implemented) and the national annexes; the UK annex with its own terrain method (sea, country, town; not implemented, and the app says so) |
| Regional gust speeds by importance level | 1.0·Wu | AS/NZS 1170.2:2021 (to confirm in the text) |
| Reference velocity pressure, 1-in-50 | 1.4·W | NBC 2020 (read in the official text) |
| Basic pressure w0, 50-year 10-minute mean, at least 0.30 kN/m² | 1.5 (γQ), with an amplification of at least 1.2 on the main structure (to confirm) | GB 50009 under GB 55001 |
| 10-minute mean, 50 years, terrain A | 1.4 | SP 20.13330 (Russia, to confirm) |
| 10-minute mean at 10 m, terrain C, 500 years (100 in the code's own definitions) | 1.0 | KDS 41 12 00 (Korea, to confirm) |
| V0 of 30 to 46 m/s set by the ministry, q = 0.6·E·V0² | allowable stress, no factor | Japan's Enforcement Order (to confirm) |
| Pressure by height band, no terrain or gust factor | 1.3·W (TS 500) | TS 498:1997 (implemented) |

Comparing an EN speed with an ASCE one needs the gust-to-mean conversion, about 1.4 to 1.5 in open terrain
([RELATIONS.md](../RELATIONS.md#wind)).

## Inputs the designer gives

| Input | What varies |
|---|---|
| Basic speed or pressure | from a map by risk category (ASCE, CIRSOC), by return period (NBR S3), or typed where no map is published (SNI 1727) |
| Terrain | exposure B, C, D (ASCE, CIRSOC, NCh 432); terrain categories 0 to IV (EN); sea, country, town (UK); none (TS 498) |
| Topography | Kzt (typed in Stabileo for ASCE and CIRSOC); c0(z) in EN |
| Building | height, plan dimensions, roof shape and slope, enclosure (open, partially enclosed, enclosed) |
| Importance | risk category in the map choice (ASCE, CIRSOC); a factor in older codes |

## Process

1. The velocity pressure at height z: qz = 0.613·Kz·Kzt·Ke·V² N/m² (ASCE 7-22, V in m/s, Kd moved into the
   pressure equation; CIRSOC keeps Kd inside qz and floors Kz at 5 m), or qp(z) = (1 + 7·Iv)·½·ρ·vm² (EN).
2. Pressure coefficients by zone on walls and roofs, external and internal.
3. Load cases: ASCE's cases 1 to 4 with torsion; EN's zones A to E on walls and F to J on roofs.
4. The structural or gust factor: G (ASCE, CIRSOC), cs·cd (EN).

## Checks

- **Minimum wind load:** 0.77 kN/m² on walls and 0.38 kN/m² on the roof projection (ASCE 16 and 8 psf); CIRSOC
  0.75 and 0.40 kN/m²; a floor pd ≥ 0.7·pz in some South Asian codes.
- **Serviceability:** drift under wind, H/500 at the top in Hong Kong (checked); the service-level wind case
  of CIRSOC 101 B.4.2 (D + Wa).
- **Simultaneity:** TS 498's snow and wind rule (Pk + W/2 or W + Pk/2); EN's ψ0 for wind (0.6 recommended, 0.5 in
  the UK, 0 in the Netherlands).

## Outputs

Pressures by zone and direction, turned into member and nodal loads per wind case, plus the combinations that
carry them. Stabileo writes one load case per direction and case, with the clause it came from.

## What Stabileo runs today

| Code | Walls | Roofs | Internal pressure | Components and cladding |
|---|---|---|---|---|
| CIRSOC 102-2025 | yes | yes | yes | partly |
| ASCE 7-22 | yes (cases 1 to 4) | gable and flat | yes | no |
| EN 1991-1-4 | zones D and E | not yet | not yet | no |
| TS 498:1997 | the national pressure profile by height band | as the code gives it | | |

See [asce-7-22.md](../loads/asce-7-22.md), [eurocodes.md](../loads/eurocodes.md), [cirsoc.md](../loads/cirsoc.md)
and [turkey.md](../loads/turkey.md).
