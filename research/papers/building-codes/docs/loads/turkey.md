# TBDY 2018, TS 498 and TS 500: Turkish loads

## Identity

| Code | Subject | Edition in Stabileo | Status in November 2026 |
|---|---|---|---|
| TBDY 2018, *Türkiye Bina Deprem Yönetmeliği* | Seismic | 2018 | In force (Resmî Gazete, 18 March 2018), free; site values from AFAD's hazard map (tdth.afad.gov.tr) |
| TS 498 | Imposed loads, snow, wind | 1997 | Replaced by TS 498:2021 with amendment T1:2023, which TBDY's undated reference makes the one to use. For steel buildings, the steel regulation takes snow and wind from TS EN 1991-1-3 and 1991-1-4 (to confirm) |
| TS 500 | Concrete; load combinations | 2000 with amendments of 2001, 2002 and 2014 | In force; TBDY §4.4.4 replaces its seismic combinations |

TS 498 and TS 500 are sold by TSE. University copies serve as cross-checks.

## What they cover, and what Stabileo implements

| Code | Subject | Stabileo |
|---|---|---|
| TBDY 2018 §2 | Hazard levels DD-1 to DD-4, site factors FS and F1, spectrum with TL = 6 s | yes, from SS and S1 typed for DD-2 |
| TBDY 2018 §3, §4 | Building importance, design class (DTS), height class (BYS), systems with R and D, irregularities, equivalent lateral load method, period, mass with n, accidental torsion with Dbi, 100 % + 30 %, vertical effect | yes; modal analysis is left to the analysis module |
| TBDY 2018 §4.9 | Drift at the DD-3 level: δ = (R/I)·Δ, λ·δmax/h ≤ 0.008·κ with brittle infill attached or 0.016·κ with infill separated by flexible joints, κ = 1 for concrete and 0.5 for steel, λ the DD-3 to DD-2 spectral ratio at the period | not yet |
| TS 498:1997 | Imposed loads (Çizelge 7), reduction by number of floors, snow by zone and altitude, wind by height band | yes |
| TS 498:2021 | Nine snow zones with the roof factors of TS EN 1991-1-3, a load added to balconies over 10 m² | not yet |
| TS 500:2000 §6.2.6 | Combinations 1.4G + 1.6Q, wind 1.3 | yes |
| TS 500:2000 | Concrete design | mapped only |

## Relations

- **TBDY 2018 follows NEHRP and ASCE 7** in its spectrum: two parameters with site factors and TA = 0.2·SD1/SDS,
  TB = SD1/SDS. Its differences:
  - it designs at the 475-year level directly, where ASCE takes 2/3 of the risk-targeted MCER;
  - TL is fixed at 6 s;
  - the reduction falls linearly from R/I at TB to D at T = 0, so stiff buildings get less reduction;
  - live load enters the mass in every occupancy (n = 0.3, 0.6 or 0.8), where ASCE counts only storage;
  - 100 % + 30 % always applies;
  - drift is checked at the 72-year level, like EN 1998.
- **Against EN 1998-1:**
  - between 2 and 6 s TBDY decays as 1/T where EN 1998 decays as 1/T², three times EN's shape value at 6 s;
  - its lower bound is about half of EN's;
  - its concrete frame periods are 33 % longer.
- **TS 498 against EN 1991-1-1 and ASCE 7:**
  - lighter for offices (2.0 kN/m², EN 3.0);
  - heavier for garages (5.0, ASCE 1.92), fixed-seat assembly, balconies and stairs;
  - reduction by number of floors only.
- **TS 498:1997 snow:**
  - roof factor 1.0 up to 30°, 25 % above EN's μ1 = 0.8;
  - a 0.75 kN/m² floor wherever it snows.
- **TS 498 wind:** one national height profile, with no terrain, gust or location factor.

Rules others could borrow:
- TBDY's short-period reduction;
- its site-specific drift level;
- n for every occupancy;
- TS 498's snow and wind simultaneity rule (Pk + W/2 or W + Pk/2).

See [RELATIONS.md](../RELATIONS.md).

## How Stabileo verifies it

The 2026-11 audit checked 111 values against:
- the official TBDY text;
- AFAD material;
- university copies of TS 498 and TS 500;
- published worked examples.

Checked and correct:
- the spectrum and site factors;
- importance, design and height classes;
- the R, D and BYS rows of Tablo 4.1;
- the base shear, its minimum and its distribution;
- n and the snow in the mass;
- the accidental eccentricity;
- the vertical effect and the combinations.

Corrections made:
- **Mixed-ductility systems:** they are barred from DTS 1a and 2a where BYS ≤ 6. The check read it reversed, so it
  accepted them in hospitals and schools 17.5 to 42 m tall.
- **Height classes in DTS 4:** A21, A22, C21 and C22 reach BYS 2 there.
- **Ductility by direction:** systems of different ductility levels in X and Y are refused.
- **Dbi:** it keeps its value above ηbi = 2.0; it used to fall back to 1.
- **Garages:** they take n = 0.3, as Tablo 4.3 lists car parks with dwellings.
- **Defaults:** an untyped site class is ZD and is reported, and so is an assumed regular building.
- **Flat roofs reached for maintenance:** up to 1/20 they carry the 2.0 kN/m² of an occasionally used roof.

Still open:
- the TS 498:2021 profile, with amendment T1:2023;
- the 1.2G of TBDY 4.4.4.2(a) for steel designed with load and resistance factors.

## Official sources

- [TBDY 2018, Resmî Gazete 18 March 2018](https://www.resmigazete.gov.tr/eskiler/2018/03/20180318M1-2-1.pdf)
- [AFAD, Turkish earthquake hazard map](https://tdth.afad.gov.tr)
