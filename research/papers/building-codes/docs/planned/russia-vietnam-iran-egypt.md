# Russia, Central Asia, Vietnam, Iran and Egypt: the codes Stabileo plans

None of these codes is implemented yet, and nothing reaches the three-source weight. Egypt rests on papers and
secondary transcriptions, and the values of Vietnam's 2025 seismic annex were not read. This page records what
the 2026-11 map found; it involves no purchase or contract.

## In force on 29 November 2026

| Country | Codes | Notes |
|---|---|---|
| Russia | SP 20.13330.2016 (loads), SP 14.13330.2018 (seismic), SP 63.13330.2018 (concrete), SP 16.13330 (steel), GOST 27751 (reliability) | SP 14 is encoded from its base 2018 text with the OSR-2015 maps: Amendment 1 brought the 2016 maps and was cancelled in March 2021; whether drafts 2 to 5 were adopted is not confirmed |
| Kazakhstan | SP RK 2.03-30-2017* (seismic) | A hybrid between the Russian structure and EN 1998 |
| Vietnam | TCVN 2737:2023 (loads), TCVN 9386-1:2025 and 9386-5:2025 (seismic, replacing 9386:2012), TCVN 5574:2018 (concrete), QCVN 02:2022/BXD (site accelerations) | Loads and concrete follow the Russian line; seismic follows EN 1998 |
| Iran | Standard 2800, 5th edition (mandatory for new public-funded contracts from 22 June 2026); National Building Regulations Topics 6, 9 and 10 | Projects started under the 4th edition keep it |
| Egypt | ECP 201-2012 (loads), ECP 203-2020 (concrete; the English version official since 2024), ECP 205 (steel) | Sold by HBRC; no legal free copy found. In August 2026 the HBRC head announced a "third edition of the Egyptian code" within two months without naming which code; no decree was found by November (to confirm) |

## How they work

| Code | Mother | Main differences |
|---|---|---|
| SP 20, SP 63, SP 16, GOST 27751 | the Russian SNiP line | Factors on normative loads (live 1.3 below 2.0 kPa, 1.2 above, dead 1.1); design resistances for materials (B25 concrete Rb = 14.5 MPa, A500 steel Rs = 435 MPa); concrete strength cut by 0.9 under long-term load; class B concrete on 150 mm cubes |
| SP 14.13330.2018 | its own | S = K0·K1·m·A·β·Kψ·η with A = 1, 2, 4 m/s² for intensity 7, 8, 9; the spectrum decays as 2.5·(0.4/T)^0.5; soil category moves the intensity by a whole step, doubling A, and categories III and IV also move the spectral corner to 0.8 s (× 0.7 where the step comes only from the soil); damage factor K1 0.35 for bare concrete frames, 0.4 with masonry infill and 0.3 with braces or diaphragms; storey-drift limits only for base-isolated buildings (0.005 to 0.010 h); combination factors 0.9 permanent, 0.8 long-term, 0.5 short-term on floors (all read in weight-2 copies of SP 14, to confirm); concrete frames; no storey-drift limit for ordinary buildings |
| SP RK 2.03-30-2017* | Russian structure with EN 1998 elements | Design acceleration the larger of the 475-year value and 2/3 of the 2475-year value; q = 4.0 for concrete frames; drift ε·h/q with ε 0.010 to 0.020 |
| TCVN 2737:2023 | the Russian line | Applies 1.3 to every uniform floor load (SP 20 splits 1.3 and 1.2); partitions at least 1.0 kN/m² (SP 20: 0.5); wind from a 3-second gust at 10 m, terrain B, 20-year return period, with γf = 2.1; an importance factor in the basic combinations. QCVN 02:2022 maps agR at 500 years on ground A, with an amendment in draft (all to confirm) |
| TCVN 5574:2018 | SP 63 | A transcription; in the concrete sheets since December 2026 (γb1 = 0.9 in every combination, since the sheets do not know the long-term share), without crack widths, seismic detailing or footings |
| TCVN 9386-1:2025 | EN 1998-1 (British edition) | National annex values to read |
| Standard 2800, 5th edition | the ASCE 7 form | Ss and S1 at 2475 years, site factors, SDS = 2/3·SMS, TL = 6 s; special concrete frames Ru 6.5 (ASCE 8), Ω0 3, Cd 5.5; drift 0.010h to 0.025h by importance; 20 % of live load in the seismic mass |
| Topic 9 (2013) | ACI-based with material factors | 0.65 on concrete, 0.85 on steel, EN strain limits; whether the 2020 edition keeps them is the first thing to read |
| ECP 201-2012 | EN 1998 | Design accelerations 0.10 to 0.30 g (Cairo 0.15 g); displacements 0.7·R times elastic; R = 5 usual for concrete frames |
| ECP 203-2020 | its own, on cube strength | Design block close to EN and IS 456 |

## Numbers that matter

**Spectra at a common site** (475-year PGA about 0.20 g, stiff soil):

| Code | Plateau (g) | Sa at 1 s (g) |
|---|---|---|
| SP 14, intensity 8, category II | 0.50 | 0.32 |
| SP 14, the same map on category III | 0.71 | 0.64 |
| SP RK 2.03-30 | 0.50 | 0.36 |
| TCVN 9386 / ECP 201, EN type 1, ground C | 0.575 | 0.345 |
| Standard 2800, 5th edition, site II | 0.68 | 0.31 |
| ASCE 7, site C (reference) | 0.72 | 0.36 |

The Russian descending branch is the slowest: still 0.20 g at 2.5 s, where EN gives 0.11 g.

**Design level for a concrete moment frame.**

| Code | Design ordinate on the plateau (g) |
|---|---|
| SP 14, bare frame | 0.23 (about 0.19 g after the 1.2 factor on concrete resistance) |
| SP RK | 0.125 |
| EN 1998, DCM | 0.147 |
| ECP 201 | 0.115 |
| Standard 2800, 5th edition | 0.105 |
| ASCE 7 | 0.090 |

- SP 14 asks about 2.1 to 2.6 times what ASCE asks (1.7 for a frame with walls).
- Iran's 5th edition asks 17 % more than ASCE.

**Drift.** The Russian code has no seismic drift limit for ordinary buildings, which is the largest gap an
implementer must flag. Kazakhstan, EN and Iran allow about 0.0025 to 0.005 of elastic drift under reduced forces.

**Loads and combinations.**
- **Floor loads:** Russia and Vietnam ask the least: dwellings 1.5 kPa, offices 2.0. With factors of 1.2 to 1.3,
  their design live loads are 35 to 47 % below ASCE and EN.
- **Seismic mass:** Russia puts the most live load in it, about 60 % of Q.
- **D = L = 1:** SP 2.30, TCVN 2.40, Topic 9 2.75, ECP 203 3.00, ASCE 2.80.

The Russian family pairs the lowest load factors with a strict effective material factor on concrete under
long-term load.

**Concrete.**
- **SP 63 is more lenient than ACI** on the depth limit: x/h0 up to 0.49 for A500, against 0.32. It is far more
  lenient on minimum steel: 0.10 %, against 0.28 %.
- **SP 63 is stricter** on transverse steel, capped at 300 MPa, and on stirrup spacing, at most 300 mm.
- **In seismic zones**, SP 14 cuts the depth limit to 0.70 at intensity 8 and to 0.50 at intensity 9.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| SP 20, SP 63, SP 16, GOST 27751, TCVN 2737, TCVN 5574 | new Russian-line profile | Design-resistance concrete with the long-term factor, on cube classes; Vietnam's concrete is in the sheets, and SP 63 can take its module |
| SP 14.13330.2018 | its own | S = K0·K1·m·A·β·Kψ·η, the slow spectral branch, the soil step; a drift check flagged as absent |
| SP RK 2.03-30 | its own, close to EN 1998 | The two-level acceleration and the ε·h/q drift |
| TCVN 9386-1:2025, ECP 201 | EN 1998 with national values | |
| Standard 2800, 5th edition | ASCE 7-16, shared with Indonesia, Pakistan and Korea | Iranian maps and R table; the 4th edition as a separate profile |
| Topic 9 | ACI with material factors | Read the 2020 edition first |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Iran | Standard 2800, 5th edition, with the circular; Topics 6 and 9 | publisher's PDF and the Iranian Society of Steel Structures; inbr.ir |
| Kazakhstan | SP RK 2.03-30-2017* | KazNIISA |
| Russia | SP 20, SP 14, SP 63, SP 16, GOST 27751 | Russian legal databases |
| Vietnam | QCVN 02:2022/BXD | Ministry of Construction |

Vietnam's TCVN 2737 and 5574 appear only as university or company copies, and TCVN 9386-1:2025 as a paid record.
Egypt's ECP 201, 203 and 205 are sold by HBRC.

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
