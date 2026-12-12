# Central America, the Caribbean, Ecuador, Venezuela, Bolivia and the Southern Cone: the codes Stabileo plans

None of these codes is implemented yet. This page records the 2026-11 map, which read the official texts where
they are free (Ecuador, Costa Rica, Guatemala, Panamá, República Dominicana, with formulas checked on rendered
pages).
- **Checked** values are confirmed in sources weighing 6 with one official or legal.
- Everything else is **to confirm**, usually because only the official text was read.

Mexico, Colombia, Peru and Chile are in [hispanic-america.md](hispanic-america.md).

## In force on 29 November 2026

| Country | Codes | Instrument | Notes |
|---|---|---|---|
| Ecuador | NEC-15: NEC-SE-CG (loads), NEC-SE-DS (seismic), NEC-SE-HM (concrete), NEC-SE-AC (steel) | Acuerdos Ministeriales 0028 (19 Aug 2014, R.O. 319) and 0047 (15 Dec 2014, R.O. 413 of 10 Jan 2015) — checked | Public and private works; the NEC texts are online again at mit.gob.ec (uploaded March 2026); a NEC-SE-DS 2024 draft is still in public consultation |
| Costa Rica | Código Sísmico CSCR-2010, revision 2014, with a CFIA supplement for flat-slab systems; wind guidelines republished in Alcance 48 to La Gaceta 52 (21 Mar 2023) after the 2021 publication was voided | Decreto 37070-MIVAH-MICIT-MOPT (CSCR-2010) | The CFIA approved CSCR-2025 on 24 Nov 2025 (tall buildings, wind for the first time); its decree was still unsigned at the Presidency in November 2026 |
| Guatemala | AGIES NSE 2024 (all parts) under the NRD-1 | Acuerdo CN-14-2026 of CONRED, Diario de Centro América 30 Sep 2026, in force 1 Oct 2026 with no transition — checked | Art. 3 approves the update AGIES made official in June 2025. The CONRED files read "Edición Beta" only on front-matter pages of NSE 1 and 3; their bodies read 2024 and NSE 2 and 7.1 are dated June 2025. Whether they equal AGIES's printed edition is to confirm |
| Panamá | REP-2021 | Resolución JTIA-020-2022, Gaceta Oficial 29594-A (5 Aug 2022), in force 30 Apr 2023 | The spectral maps are only available at the JTIA offices; Resolución JTIA 017-2023 postponed its performance-based annex |
| República Dominicana | Código de Construcción (CDCRD) with Resolución 007-2026 of the MIVHED, free on mivhed.gob.do; R-001 and the other MOPC titles only as the optional transitional regime until about 10 Apr 2027 | Decreto 19-26 (12 Jan 2026) repealed the decrees behind R-001, R-033 and R-028 | The CDCRD follows ASCE 7-22 with its own maps and site factors, ACI 318-19 and AISC 360-22. The resolution's date line reads "dieciocho (10)", the source of the conflicting dates in the press |
| Puerto Rico | Puerto Rico Building Code 2018 (IBC 2018, so ASCE 7-16, ACI 318-14, AISC 360-16) | OGPe, in force 15 Nov 2018 | The update to the 2024 I-codes was only being contracted in March 2026 |
| Venezuela | COVENIN 1756-1:2019 (seismic, second revision), which states it fully replaces 1756-1:2001; NTF 1753 (concrete), 1618 (steel), COVENIN 2002-88 (loads), 2003-89 (wind) | 1756-1:2019 approved by FODENORCA's board on 22 May 2020, no mandatory gazette found (to confirm); 1756-1:2001 made mandatory by SENCAMER Resolución 0066, Gaceta Oficial 5.578 Extraordinario of 14 Feb 2002 | |
| El Salvador | Reglamento para la Seguridad Estructural de las Construcciones (Decreto Ejecutivo 105, 1996) and its normas técnicas, seismic NTDS 1994/1997 | Decreto 105 | An update is said to be pending |
| Honduras | Código Hondureño de Construcción CHOC-08 (CICH) | legal instrument not found | Seismic forces from UBC-94; an update is in preparation |
| Nicaragua | RNC-07 for the country; the Norma Sismorresistente de Managua (2021) for Managua | RM 01-2007 (La Gaceta 45, 2007); RM 242-2021 (La Gaceta 230, 2021, in force about June 2022) | Two regimes |
| Bolivia | Norma Boliviana de Diseño Sísmico NBDS-2023; NB 1225001 to 1225003 (concrete, loads, wind) | Resolución Ministerial 271 (27 Nov 2023), per secondary sources | The official text was not retrieved |
| Cuba | NC 46:2017 (seismic) | Oficina Nacional de Normalización | Sold |
| Uruguay | no mandatory structural regulation; UNIT 33 (loads), UNIT 50 (wind), UNIT 1050 (concrete) as references | — | No seismic code |
| Paraguay | no national structural code | — | Foreign codes in practice |

## Where they come from

| Code | Mother | How |
|---|---|---|
| NEC-15 loads | ASCE 7-10 | combinations and live loads adapted (offices 2.40 kN/m²) |
| NEC-15 seismic | its own spectrum (η·Z·Fa plateau, (Tc/T)^r decay) with NEHRP-style site classes; ASCE 7-10 as fallback | |
| NEC-15 concrete and steel | "the latest ACI 318" with chapter 21 numbering; AISC 360-10, 341-10, 358-10 | |
| CSCR-2010 | its own seismic method (global ductility μ and overstrength SR, no R), close in spirit to the Mexican NTC; ACI 318-08 and AISC 360-10 by reference | |
| NSE 2024 | ASCE 7-22 site classes and R, Ω, Cd; ACI 318S-19 and AISC 360-22 with modifications | own probability factor Kd instead of an importance factor; wind from UBC 1997 (50-year speed, qs = 0.0048·V², no Kd) × 1.3 in CR6–CR7, read in NSE 2-2024 §5.2–5.3. NSE 7.1-2024 §4.1.3 permits ASCE 7-22's combinations as an option, whose 1.0·W does not fit these pressures |
| REP-2021 | ASCE 7-05 for loads and seismic; ACI 318-19; AISC 360-10 | three editions of three generations |
| CDCRD (2026) | ASCE 7-22 | its own Vult maps (700 and 1700 years), 2475-year Ss and S1 in two zones, own Fa and Fv; special RC frames R 6 and Cd 4.25 (ASCE 8 and 5.5) |
| R-001 (transitional) | close to the IBC/ASCE 7-05 spectrum (2/3·Fa·Ss); its own Rd and Cd | |
| COVENIN 1756-1:2019 | its own, with ASCE-style R, Ω0 and Cd | NTF 1753 and 1618 for design; ASCE 7, EN 1998-1 and AISI as transitional references |
| PRBC 2018 | IBC 2018 and ASCE 7-16 | |
| CHOC-08 | UBC-94 seismic | |
| RNC-07 | close to the Mexican NTC (Q, ao map) | |
| GBDS-2020 / NBDS-2023 | close to NSR-10 (R0 = 7) with an ASCE 7-16 site-factor analogy | |

## Numbers that matter

| Country | D = L = 1 | Offices | Ductile RC frames | Drift limit |
|---|---|---|---|---|
| Ecuador | 2.8 (checked) | 2.40 kN/m² (to confirm) | R = 8 (checked) | 0.02 (checked), ΔM = 0.75·R·ΔE |
| Costa Rica | 2.8 (to confirm: the commentary does not state the combinations) | 2.45 kN/m² (to confirm) | no R: μ = 6 and SR = 2 (to confirm, weight 5: the 2014 revision is the same code) | 0.020 for frames, 0.0125 for categories A and C, Δ = α·μ·SR·Δe with α = 0.7 (to confirm, weight 5) |
| Guatemala | 2.8 (to confirm) | 2.45 kN/m² (to confirm) | R = 8, Ω = 3, Cd = 5.5 (to confirm) | 0.020 hp, on Cd·Δe (to confirm) |
| Panamá | 2.8 through ASCE 7-05 (to confirm) | 2.4 kN/m², plus a 0.75 kN/m² partition minimum below L = 4 kN/m² (to confirm) | R = 8 (to confirm) | 0.020 hsx (to confirm) |
| República Dominicana | 2.8, CDCRD (to confirm) | 2.40 kN/m², CDCRD (to confirm) | CDCRD: R = 6, Cd = 4.25 (to confirm); R-001: Rd = 5.5, Cd = 4.75 | CDCRD: 0.016·hsx for risk categories I–II (to confirm); R-001: 0.008·h on Cd-amplified displacements, 0.016·h with detached non-structural elements |
| Venezuela | to confirm | to confirm | 2019: R = 6, Ω0 = 3, Cd = 4.25 for ND3 frames (to confirm); 2001: R = 6 | 2019: Cd·Δe ≤ 0.018 for group B2 with ductile components (to confirm); 2001: 0.8·R·Δe ≤ 0.018 for B2 (checked) |
| El Salvador | through ACI 318 | to confirm | R = 12 for special moment frames, working-stress era (to confirm) | 0.015 hsx (to confirm) |

**Combinations.**
- **Costa Rica** pairs the seismic action with 1.05 CP and 0.95 CP rather than 1.2 D and 0.9 D (to confirm).
- **Guatemala** factors its 50-year UBC 1997 wind by 1.3 (official text read), and **Panamá** its service-level wind by 1.6. Guatemala's optional ASCE 7-22 combinations (NSE 7.1 §4.1.3) would factor the same wind by 1.0.
- **Ecuador** takes ASCE 7-10's combinations (wind and seismic at 1.0). Its seismic hazard is strength level; its wind is its own minimum V ≥ 21 m/s with no return period in the text read, so the 1.0·W pairing is to confirm.

**Spectra at about 0.25–0.30 g, stiff soil.**

| Case | Plateau | Sa(1 s) |
|---|---|---|
| Ecuador, Sierra, soil C (η 2.48, Fa 1.3; two university examples reproduce it) | 0.81 g | 0.41 g |
| Guatemala, Chisec, about 0.29 g PGA | 0.73 g | 0.43 g |
| República Dominicana, R-001 zone II, site D | 0.76 g | 0.55 g |
| Costa Rica, zone III, S2, elastic | 0.83 g | 0.45 g |

These ordinates follow from the tables read; they are to confirm until the inputs are.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| NEC-15 | ASCE 7-10 loads (a profile on ASCE 7-22 with the older values) | the η·Z·Fa spectrum, ΔM = 0.75·R·ΔE |
| NSE 2024 | ASCE 7-22 | per-municipality Scr, S1r, TL by site class; Kd; 1.3 W |
| REP-2021 | ASCE 7-05 | the local maps (not online); wind × 1.6 |
| CSCR-2010 | its own family | FED spectra by ductility, SR, Δ = α·μ·SR·Δe; the 1.05/0.95 CP combinations |
| CDCRD | ASCE 7-22 | Dominican maps and site factors; R 6 and Cd 4.25 for special RC frames |
| COVENIN 1756-1:2019, NTDS, CHOC-08, RNC-07, NBDS-2023 | own profiles | after their official texts are read (1756-1:2019 is read) |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Ecuador | every NEC chapter and both acuerdos | mit.gob.ec |
| Costa Rica | CSCR-2010 and its commentary (the 2014 revision is sold) | codigosismico.or.cr |
| Guatemala | every NSE 2024 part and the acuerdos | conred.gob.gt/nrd |
| Panamá | REP-2021 inside the Gaceta Oficial (scan) | gacetaoficial.gob.pa |
| República Dominicana | the CDCRD and Resolución 007-2026; R-001 | mivhed.gob.do; archived capture of mopc.gob.do |
| Venezuela | COVENIN 1756:2001 (scan) and 1756-1:2019 | archived captures of funvisis.gob.ve and of a UCV commission page |

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
