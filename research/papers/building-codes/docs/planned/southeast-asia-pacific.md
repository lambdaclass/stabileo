# Hong Kong, Taiwan, Southeast Asia and Nepal: the codes Stabileo plans

None of these codes is implemented yet. The 2026-11 map read the official texts where they are free: the Hong
Kong codes of practice, the Taiwanese chapters and orders, the Thai ministerial regulation, the Nepalese
NBC 105:2025, and the Myanmar code.
- **Checked** values are confirmed in sources weighing 6 with one official or legal.
- Everything else is **to confirm**, usually because only the official text was read.

China, Korea and Japan are in [east-asia.md](east-asia.md). India, Indonesia, Pakistan, the Philippines and
Bangladesh are in [south-asia.md](south-asia.md).

## In force on 29 November 2026

| Country | Codes | Instrument | Notes |
|---|---|---|---|
| Hong Kong | Codes of practice for dead and imposed loads 2011 (2021 edition), wind 2019 (amended 2023), concrete 2013 (2020 edition, amended through 2024), steel 2011 (2023 edition, amended 2026) — checked | Buildings Ordinance (Cap. 123), where the codes are deemed to satisfy | No statutory seismic code. A seismic code of practice is drafted and was to go to the Legislative Council in 2025 |
| Taiwan | Building Technical Regulations, structure chapter (amended 10 May 2023); seismic design specification, 2011 text partially revised by MOI order 1110810765, in force 1 Oct 2022 (checked); concrete design specification revised 2017 | Building Act; the structure chapter delegates each specification | A 2023 concrete specification on ACI 318-19 is cited by the 2025 precast code but was not read. No seismic revision after 2022 was found |
| Thailand | Ministerial Regulation on structural design B.E. 2566 (Royal Gazette 6 Sep 2023, in force about March 2024); seismic regulation B.E. 2564 (2021) with the DPT 1301/1302-61 standard | Building Control Act 1979 | MR 2566 fixes the combinations and φ factors itself |
| Singapore | SS EN 1990, 1991, 1992 and 1998 with Singapore national annexes; Approved Document v7.08 (1 Oct 2025) | Building Control Act and Regulations; Eurocodes the only prescribed standards for new submissions since 1 Apr 2015 | The national annexes to SS EN 1990 and 1991-1-1 state they adopt the UK ones |
| Malaysia | MS EN 1998-1:2015 with its 2017 national annex; MS EN 1991-1-4:2017; MS EN 1990, 1991-1-1 and 1992-1-1 with national annexes | declared under the Standards of Malaysia Act on 23 Nov 2017 (checked); made statutory through the Uniform Building By-Laws, gazetted 31 Dec 2021 (to confirm) | |
| Nepal | NBC 105:2025, second revision (seismic), checked; NBC 103 and 104 (loads and wind, adopting IS 875 parts 2 and 3 of 1987); NBC 110 (Nepalese amendments to IS 456:1978) | Building Act 2055 (1998), s. 10; NBC 105:2025 published in the Nepal Gazette on about 13 Nov 2025 | Supersedes NBC 105:2020 |
| Myanmar | Myanmar National Building Code 2020, mandatory from 1 Nov 2020; MNBC 2025 published after the 28 Mar 2025 Mandalay earthquake | Ministry of Construction directive | Whether the 2025 edition is mandatory yet is to confirm |
| Philippines | NSCP 2015 (7th edition) still in force | DPWH | The 8th edition was launched in 2024, moving seismic from UBC 97 to ASCE 7-05; no DPWH order adopting it was found |
| Sri Lanka | no mandatory national code; BS practice moving to SLS EN with national annexes approved from 2013 | — | No adopted seismic code |
| Mongolia | BNbD 22-01-01/2006 (seismic), of SNiP II-7-81 lineage | Construction Law 2016 | |
| Cambodia, Laos | no structural code found; foreign codes in practice | Cambodia: Law on Construction, 2019 | |

## Where they come from

| Code | Mother | How |
|---|---|---|
| Hong Kong codes of practice | close to BS 8110, BS 6399-1 and BS 5950 | no foreword names a mother code |
| Taiwan seismic specification | IBC 2000 and ATC-32 site classes | its own two-parameter spectrum and the αy overstrength term |
| Taiwan concrete specification 2017 | ACI 318-05 | structure and φ values of that edition |
| Thai MR 2566 | ACI 318-99 | the 1.4/1.7 factors and φ of that edition |
| DPT 1301/1302-61 | ASCE 7-05 and 7-10 for the spectrum and R, Ω0, Cd; ACI 318-14 detailing | |
| Singapore national annexes | UK national annexes | adopted for EN 1990 and 1991-1-1; the EN 1998-1 annex is based on the UK one |
| MS EN | EN with Malaysian national annexes | |
| NBC 105:2025 | EN 1998-1 spectrum shape; NZS 1170.5 split of Rμ and Ωu with ULS and SLS checks; IS 1893 seismic weight | its own zones |
| MNBC Part 3 | ASCE 7-05 and ACI 318-08 | IBC-style |

## Numbers that matter

| Country | D = L = 1 | Offices | Ductile RC frames | Drift limit |
|---|---|---|---|---|
| Hong Kong | 3.0 (1.4 G + 1.6 Q), checked | 3.0 kPa (to confirm) | no seismic code | H/500 at the top under wind, checked |
| Taiwan | 2.8 (to confirm) | 2.94 kPa (to confirm) | R = 4.8, Ra = 3.53, with 1.4·αy (αy = 1.5) in the denominator (to confirm) | 0.005, elastic, under about the 30-year earthquake (to confirm) |
| Thailand | 3.1 (1.4 + 1.7), to confirm | 2.45 kPa (to confirm) | R = 8, Ω0 = 3, Cd = 5.5 (to confirm) | 0.020 hsx on Cd·δe/I (to confirm) |
| Singapore | 2.85 by eq. 6.10 or 2.75 by 6.10a/b through the UK annex (to confirm) | 2.5 kPa (to confirm) | EN 1998 q; DCL with q = 1.5 is usual | EN 1998-1 4.4.3.2 |
| Nepal | 2.7 (1.2 + 1.5), to confirm | 2.5 kPa through IS 875-2 (to confirm) | Rμ = 4, Ωu = 1.5, design force 1/6 of elastic (to confirm) | 0.025 at ULS on Rμ·δ, times kd 0.85–1.0; 0.006 at SLS (to confirm) |
| Myanmar | 2.8 (to confirm) | 2.4 kPa (to confirm) | ASCE 7-05, R = 8 (to confirm) | 0.020 hsx (to confirm) |

**Thailand** keeps strength-design factors from ACI 318-99 and lowers φ when the work has no
construction-quality specification (0.75 in flexure instead of 0.90).

**Spectra at about 0.2 g, stiff soil.**

| Case | Plateau | Sa(1 s) |
|---|---|---|
| Taiwan, class 1 soil | 0.50 g | 0.30 g |
| Thailand, ASCE 7-05 site factors, site C | 0.62 g | 0.35 g |
| Nepal 2025, soil B, Z = 0.20 | 0.50 g | 0.35 g |

All three are to confirm until their inputs are.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| Singapore | UK national annex (an SS EN profile over the UK one, with the Singapore EN 1998 values) | the EN 1998 spectrum for far-field Sumatra hazard |
| Malaysia | EN with its national annexes | the EN 1998 spectrum with the Malaysian map |
| Thailand | ACI 318-99 factors over the ACI family; ASCE 7-05 seismic | the Bangkok basin spectra |
| Taiwan | own family | the township SDS and SD1 table; Ra and αy; the 30-year drift check |
| Nepal | IS 875 loads; own seismic | the NBC 105:2025 spectrum, Rμ·Ωu, ULS and SLS |
| Myanmar | ASCE 7-05 and ACI 318-08 (older-edition profiles) | site data from the national maps |
| Hong Kong | own loads family | wind only |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Hong Kong | every structural code of practice | bd.gov.hk |
| Taiwan | the seismic and concrete specifications by chapter, the orders and the structure chapter | nlma.gov.tw, law.moj.gov.tw |
| Thailand | the ministerial regulations | ratchakitcha.soc.go.th |
| Nepal | NBC 105:2025 and the older NBC parts | dudbc.gov.np |
| Myanmar | the English parts of MNBC 2025 | ybps.ycdc.gov.mm |

Singapore and Malaysia sell their standards; the Singapore Approved Document is free.

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
