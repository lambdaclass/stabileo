# ASCE/SEI 7-22: Minimum Design Loads and Associated Criteria for Buildings and Other Structures

## Identity

| | |
|---|---|
| Issuer | American Society of Civil Engineers, Structural Engineering Institute (ANSI-approved) |
| Edition in force | 2022 (published December 2021), with Supplement 1 (March 2023, referenced standards) and Supplement 2 (May 2023, Chapter 5 Flood rewritten) |
| Legal instrument | Referenced by the 2024 International Building Code and Residential Code, adopted state by state. The 2018 and 2021 IBC reference ASCE 7-16. |
| Next edition | ASCE 7-28, in development |
| Format | Strength design (LRFD, §2.3) and allowable stress design (§2.4), with target reliabilities by Risk Category (Chapter 1) |
| Hazard data | [ASCE Hazard Tool](https://asce7hazardtool.online), free: wind, snow, rain, ice, seismic, tornado and flood values by site |
| Access | Sold by ASCE. Free official commentary: ICC's *Demystifying Loads* course for the 2024 IBC and ASCE 7-22, and FEMA P-2082 (2020 NEHRP Provisions), the seismic basis of Chapters 11 and 12 |

## What it covers, and what Stabileo implements

Legend: **yes** implemented; **partly** some procedures; **no** not yet.

| Ch. | Subject | Main inputs and procedures | Stabileo |
|---|---|---|---|
| 1 | General | Risk Categories I–IV, importance factors (seismic Ie, ice Ii); target reliabilities | partly: the Risk Category sets Ie, the snow minimum and the maps |
| 2 | Combinations | LRFD 1.4D; 1.2D + 1.6L + (0.5Lr or 0.3S or 0.5R); 1.2D + (1.6Lr or 1.0S or 1.6R) + (L or 0.5W); 1.2D + 1.0W + L + (0.5Lr or 0.3S or 0.5R); 0.9D + 1.0W; seismic 1.2D + Ev + Eh + L + 0.15S and 0.9D − Ev + Eh; L at 0.5 where Lo ≤ 100 psf; ASD; flood, ice, tornado, Ω0 and extraordinary events | partly: LRFD, Ev, the 0.5L exception, service combinations |
| 3 | Dead, soil, hydrostatic | Self-weight; lateral soil pressure; uplift | partly: self-weight and typed dead loads |
| 4 | Live loads | Table 4.3-1; partitions 15 psf (none where Lo ≥ 80 psf); concentrated loads; guards and barriers; reduction (§4.7, KLL); roof live load Lr = 20R1R2, 12 to 20 psf | partly: the table, partitions, reduction §4.7.2 to §4.7.5, roof live load. Concentrated loads stop the plan for a manual check. |
| 5, 6 | Flood, tsunami | | no |
| 7 | Snow | pg per Risk Category at strength level; pf = 0.7·Ce·Ct·pg; Ct by roof insulation (Tables 7.3-2, 7.3-3); low-slope minimum pm; ps = Cs·pf; partial, unbalanced, drift (with the winter wind parameter W2), sliding, rain-on-snow, ponding | partly: pf, ps and pm |
| 8, 10 | Rain, atmospheric ice | | no |
| 11 | Seismic criteria | Site classes A to F (with BC, CD, DE); SDS = 2/3·SMS, SD1 = 2/3·SM1 from the USGS geodatabase; multi-period or two-period spectrum; Seismic Design Category | partly: typed SDS, SD1, S1 and TL; SDC; two-period spectrum |
| 12 | Seismic, buildings | Systems with R, Ω0, Cd (Table 12.2-1); irregularities; redundancy ρ; Eh, Ev; 100 % + 30 %; equivalent lateral force (Method 1 with Sa(T), Method 2 with SDS and SD1); effective weight; period; vertical and horizontal distribution; accidental torsion; drift; modal analysis; diaphragms | partly: equivalent lateral force by Method 2, effective weight, period, vertical distribution, accidental torsion, 100 % + 30 %, ρ (1.3 by default in SDC D to F), Ev |
| 13–23 | Nonstructural, nonbuilding, response history, isolation, damping, soil-structure interaction, site class, site-specific motion, maps | | no |
| 26 | Wind, general | V per Risk Category; Kd; exposure B, C, D; Kzt; Ke; Kz = 2.41(z/zg)^(2/α); qz = 0.00256·Kz·Kzt·Ke·V²; G; enclosure and (GCpi) | partly: all but computing Kzt (typed) and the flexible-building gust factor |
| 27 | Wind, MWFRS directional | p = q·Kd·G·Cp − qi·Kd·(GCpi); wall and roof Cp; load cases 1 to 4; minimum 16 psf on walls with 8 psf on the roof projection | partly: walls, gable and flat roofs, cases 1 to 4, the minimum |
| 28–32 | Envelope method, other structures, components and cladding, wind tunnel, tornado | | no |
| App. C | Serviceability | | partly: service combinations |

## Relations

- **Mother of:** CIRSOC 101, 102 and 104 (Argentina); SNI 1726 and 1727 (Indonesia, from ASCE 7-16); NSCP 2015 wind (Philippines, from ASCE 7-10; its seismic chapter follows UBC 97); BCP 2021 (Pakistan, through IBC 2021); SBC 301 (Saudi Arabia, from ASCE 7-10 with local maps); NSR-10 Título B wind (Colombia, from ASCE 7-05); NCh 432:2025 wind (Chile, from ASCE 7-22); NEC-15 (Ecuador, from ASCE 7-10); AGIES NSE 2024 (Guatemala, from ASCE 7-22); REP-2021 (Panamá, from ASCE 7-05); the Puerto Rico Building Code 2018 (ASCE 7-16 through IBC 2018); the Dubai Building Code 2021 (ASCE 7-16); Oman's seismic code 2013 (the ASCE 7-16 spectrum shape); Iraq's seismic code 2014 (ASCE 7-10 through IBC 2012); MNBC Part 3 (Myanmar, ASCE 7-05). The planned pages give each one's status.
- **Seismic chapters** come from the NEHRP Recommended Provisions (FEMA P-2082).
- **What changed from 7-16 to 7-22:**
  - snow maps per Risk Category at strength level, with snow load factors 1.0, 0.3 and 0.15 instead of 1.6, 0.5 and 0.2;
  - Ct by roof insulation;
  - new wind exposure constants, and Kd moved into the pressure equation;
  - multi-period seismic spectra and the site classes BC, CD and DE;
  - three new seismic systems;
  - tornado loads (Chapter 32);
  - 15 % of the snow in the seismic weight where pf exceeds 45 psf (20 % above 30 psf before).
- **Silent elsewhere:** ASCE 7-22 covers tornado, tsunami, risk-targeted ice, rain ponding, emergency vehicle live loads, wind on elevated buildings and ground-mounted solar, and target reliabilities. Codes that lack these can borrow them.

See [RELATIONS.md](../RELATIONS.md) for comparisons with the Eurocodes and CIRSOC.

## How Stabileo verifies it

The 2026-11 audit compared 193 implemented values with public sources:
- the ICC 2024 course;
- FEMA P-2082;
- the Seattle and New York City building codes, which adopt the IBC;
- SNI 1726:2019, which transcribes ASCE 7-16 Chapters 11 and 12.

Most values match. The ones that did not are corrected:
- the roof part of the minimum wind load;
- the 7-22 snow share in the seismic weight;
- the thermal factor default;
- ρ in high seismic categories;
- two clause numbers.

Values confirmed by fewer than three independent sources stay `transcribed` until the 7-22 text is read
once. The one-way slab limit of §4.7.6 is not applied yet, because the plan reduces by element kind, not
per slab.

## Official and legal sources

- ASCE: [ASCE/SEI 7-22](https://www.asce.org/publications-and-news/codes-and-standards/asce-sei-7-22) (sold), [ASCE Hazard Tool](https://asce7hazardtool.online).
- ICC: *Demystifying Loads, 2024 IBC and ASCE 7-22*, [Part 1](https://www.iccsafe.org/wp-content/uploads/DemystifyingLoads_24IBC_ASCE7-22_EC-85122-Part1.pdf) and [Part 2](https://www.iccsafe.org/wp-content/uploads/DemystifyingLoads_24IBC_ASCE7-22_EC-85122-Part2.pdf).
- FEMA: [P-2082, 2020 NEHRP Recommended Seismic Provisions](https://www.fema.gov/sites/default/files/2020-10/fema_2020-nehrp-provisions_part-1-and-part-2.pdf).
- Legal adoptions: [2021 Seattle Building Code, Chapter 16](https://www.seattle.gov/documents/Departments/SDCI/Codes/SeattleBuildingCode/2021SBCChapter16.pdf); [2022 New York City Building Code, Chapter 16](https://www.nyc.gov/assets/buildings/codes-pdf/cons_codes_2022/2022BC_Chapter16_StructuralDesignWBwm.pdf).
