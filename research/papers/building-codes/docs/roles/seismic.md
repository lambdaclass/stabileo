# The seismic role across codes: inputs, process, checks and outputs

This page reads every documented seismic code by what an implementer has to handle: what the designer gives,
what the code computes, what it checks and what it hands to the analysis. Values come from the code pages and
keep the status those pages give; most planned codes are still to confirm.

## The families of methods

Seismic codes group into a few families by how they build the design force. A code in a family needs the
family's procedure plus its own data.

| Family | How the design force is built | Codes |
|---|---|---|
| Two-parameter spectrum (NEHRP, ASCE 7) | SDS and SD1 from mapped Ss and S1 (or a site value) times site factors; plateau up to Ts = SD1/SDS, then SD1/T, then SD1·TL/T²; divided by R/Ie; drift on Cd·δe/Ie | ASCE 7-22 (implemented), TBDY 2018 (implemented), KDS 41 17 00, SNI 1726, BCP 2021, Standard 2800 5th, NSE 2024, REP-2021, PRBC 2018, Dubai, Iraq, NBR 15421 (via Ca, Cv), NSR-10 Título A (Fa, Fv of ASCE 7-05), Taiwan, DPT 1301/1302 |
| EN 1998 shape | ag·S·η with corner periods TB, TC, TD by ground type and spectrum type; divided by q; damage limitation on ν·dr | EN 1998-1 (implemented), the national annexes, TCVN 9386, ECP 201, SANS 10160-4, RPA 2024, Kenya, Ethiopia, Israel, Malaysia, Singapore, NBC 105 Nepal (shape only), SP RK 2.03-30 (partly) |
| UBC 97 coefficients | Ca and Cv by zone and soil, near-source Na and Nv; 2.5·Ca plateau, Cv/T decay; R | INPRES-CIRSOC 103-2018 (implemented, mixed with ASCE and ENV 1998), NSCP 2015, CHOC-08, RPS 2011 (close), Ras Al Khaimah |
| Ductility-based reduction (Mexico) | Elastic spectrum by site, reduced by Q′ (ductility, period-dependent) and R (overstrength) | NTC CDMX 2023, CFE MDOC 2015; close: CSCR-2010 (global ductility μ, overstrength SR), RNC-07 |
| Chilean α(T) and R* | α(T) by soil; reduction R* that grows with period; base shear between Cmin and Cmax | NCh 433 with DS 61, NCh 433:2026 |
| Peruvian ZUCS/R | Z·U·C·S/R with C(T) from TP and TL; C/R floor | E.030-2026 |
| Indian Z/2 | Half the MCE zone factor, three fixed spectral shapes by soil, R up to 5 | IS 1893-1:2016; Nepal takes its seismic weight |
| Frequent earthquake with γRE (China) | αmax at the frequent level (63 % in 50 years), load factor 1.4 on the action, resistance divided by γRE 0.75 to 0.85; no R; ductility grades | GB 55002, GB/T 50011 |
| Two levels with Co and Ds (Japan) | First-level check at Co = 0.2 by allowable stress; ultimate check Qun = Ds·Fes·Qud with Co = 1.0 | Building Standard Law, Enforcement Order |
| Intensity with damage factor (Russia) | S = K0·K1·m·A·β·Kψ·η, A by intensity (1, 2, 4 m/s²), soil category moving the intensity a step; K1 0.30 to 0.35 for concrete frames | SP 14.13330 |
| Canada | S(Ta) uniform-hazard spectrum at 2 % in 50 years; V = S(Ta)·Mv·IE·W/(Rd·Ro) | NBC 2020 |
| New Zealand | C(T) = Ch(T)·Z·R·N; ductility μ and structural performance factor Sp | NZS 1170.5 |

## Inputs the designer gives

| Input | Two-parameter family | EN 1998 family | Others |
|---|---|---|---|
| Hazard | Ss, S1 (ASCE: from the USGS data; TBDY: AFAD map; NSE: by municipality) | agR by zone or map, spectrum type 1 or 2 | zone (CIRSOC, UBC, IS, SP intensity), site coordinates (NTC CDMX, CFE), αmax by intensity (China) |
| Site | class A to F by Vs30 (with BC, CD, DE in ASCE 7-22) | ground type A to E | CIRSOC SA to SF; NCh A to E; E.030 S0 to S3; China I0 to IV with design group; Russia categories I to III |
| Importance | Ie by risk category (1.0, 1.0, 1.25, 1.5) | γI by importance class (0.8 to 1.4) | Kd probability factor (Guatemala); IE 0.8 to 1.5 (Canada); U (Peru); I down to 0.6 (Chile) |
| System | R, Ω0, Cd from a table | q from type and ductility class | Q and R (Mexico); μ and SR (Costa Rica); Rd and Ro (Canada); Rμ and Ωu (Nepal); ductility grade (China); Ds (Japan); K1 (Russia) |
| Mass | effective weight (ASCE 12.7.2: 25 % of storage live load, partitions of at least 10 psf, and a share of the snow above a threshold) | G + ψE·Q | IS: share of imposed load; Russia about 60 % of Q; TBDY: n by use; Iran: 20 % of live load |
| Regularity | plan and vertical irregularities with ρ | regularity in plan and elevation | INPRES Tabla 2.5 decides whether the static method is allowed |

## Process

| Step | What varies |
|---|---|
| Period | Ct·hn^x in most codes, with an upper limit (Cu·Ta in ASCE); concrete frame periods are 33 % longer in TBDY than in EN 1998 at any height (Ct 0.1 against 0.075, both on H^0.75); against ASCE the gap falls with height, about +50 % at 10 m, +30 % at 30 m and +20 % at 50 m |
| Spectrum | the family's shape; short-period reductions (TBDY's Ra rises from D at T = 0); long-period corner TL from 2.4·Fv (NSR-10) to 6 s (TBDY, Standard 2800) |
| Base shear floors | Cs,min (ASCE), C/R ≥ 0.11 (E.030), Cmin and Cmax (NCh 433), the minimum storey shear (China), 0.2·ag floor β (EN) |
| Distribution | inverse triangle with exponent k for long periods (ASCE, EN-like); modal combination for irregular buildings |
| Components | 100 % + 30 %; vertical component above a threshold (EN avg > 0.25 g) or in every zone (INPRES) |
| Torsion | accidental eccentricity 5 % in most; none for torsionally regular buildings under INPRES; ±0.05b in NBC 105:2025 (it was ±0.10b) |

## Checks

**Drift is where codes differ most, because each measures it differently.**

| Code | What is measured | Limit |
|---|---|---|
| ASCE 7-22 and its family | Cd·δe/Ie, design level | 0.020 hsx for risk category II (0.010 to 0.025 by category) |
| EN 1998-1 | ν·dr with dr = q·de, ν about 0.4 to 0.5 | 0.005 to 0.010 h by partition type |
| INPRES-CIRSOC 103-2018 | Cd·de/γr (6.17), at the most unfavourable edge | Tabla 6.4: 0.010 for groups Ao and A, 0.015 for B, where non-structural elements can be damaged; 0.015 and 0.025 where they cannot; not required for group C |
| NSR-10 | drift from unreduced elastic forces, optional cracked-section factor | 0.010 |
| E.030-2026 | 0.75·R or 0.85·R times elastic drift | 0.007 for concrete |
| NCh 433 | drift at the centre of mass under reduced forces | 0.002; NCh 433:2026 by system, 0.0020 h for concrete and 0.0025 h for steel frames, plus 0.001 h at any point |
| IS 1893 | drift under reduced forces, not amplified | 0.004 |
| NBC 2020 | Rd·Ro/IE-amplified | 0.025 hs, 0.02 high importance, 0.01 post-disaster |
| China | elastic drift under the frequent earthquake | 1/550 for concrete frames, from GB/T 50011 |
| Taiwan | elastic drift under about the 30-year earthquake | 0.005 |
| Japan | drift under K at Co = 0.2 (allowable stress) | 1/200, or 1/120 where no notable damage results |
| KDS 41 17 00, SNI 1726 | Cd-amplified, ASCE form | 0.010, 0.015, 0.020 by grade (Korea); 0.020, 0.015, 0.010 hsx by risk category (Indonesia) |
| TBDY 2018 | λ·(R/I)·Δ/h at DD-3, λ the DD-3 to DD-2 spectral ratio | 0.008·κ with attached brittle infill, 0.016·κ with separated infill; κ = 1 concrete, 0.5 steel |
| SP 14.13330 | none for ordinary buildings; base-isolated buildings 0.005 to 0.010 h | — |

On one basis (elastic drift under reduced forces for an R ≈ 8 frame) NSR-10, E.030 and NCh 433 allow about
0.0012 to 0.002: 1.8 to 3 times less than ASCE 7 (0.0036), and 2 to 3.3 times less than IS 1893 (0.004). Applying one code's limit
to another's drift would be wrong in either direction.

Other checks that some codes have and others leave silent: strong column factors (China 1.7 to 1.2 by grade,
IS 13920 1.4, ACI 318 6/5), axial load limits on columns (China 0.65 to 0.90), soft storey and flat slab drift
limits (IS 1893), a rare-earthquake elastoplastic drift check (China), and performance objectives tied to return
periods (NTC CDMX, NBC 105:2025's ULS and SLS).

## Outputs to the analysis

Every code hands the analysis the same kinds of results, built differently:
- an equivalent static load pattern per direction (storey forces), with accidental torsion;
- a design response spectrum for modal analysis, with the scaling to the static base shear the code requires
  (ASCE 7-22 to 100 % of the static base shear; several derived codes to 80 % or 90 %);
- the combination of the seismic action with gravity: 1.2D + E + L (ASCE family), G + AEd + ψ2·Q (EN),
  1.2D + 1.4E + L + 0.2S with E at service level (Chile, NCh 3171:2017), 1.05 CP and 0.95 CP (Costa Rica), the load factor 1.4 on the frequent earthquake (China), unfactored E
  at ULS (Nepal);
- the amplification for drift (Cd, q, 0.75·R, Rd·Ro, none) and the limit to compare with.

## What Stabileo runs today

| Code | Static method | Spectrum for modal | Drift check |
|---|---|---|---|
| INPRES-CIRSOC 103-2018 | yes, admitted by Tabla 2.5 | yes | yes |
| ASCE 7-22 | yes (equivalent lateral force) | two-period spectrum | not yet |
| EN 1998-1 | yes (lateral force method) | yes | not yet |
| TBDY 2018 | yes | yes | not yet (DD-3 level) |

See [COMPARISON.md](../COMPARISON.md) for the worked cases and [RELATIONS.md](../RELATIONS.md#seismic) for the
values side by side.
