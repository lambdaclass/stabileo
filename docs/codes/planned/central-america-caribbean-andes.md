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
| Ecuador | NEC-15: NEC-SE-CG (loads), NEC-SE-DS (seismic), NEC-SE-HM (concrete), NEC-SE-AC (steel) | Acuerdos Ministeriales 0028 (19 Aug 2014, R.O. 319) and 0047 (15 Dec 2014, R.O. 413 of 10 Jan 2015) — checked | Public and private works; a NEC-SE-DS 2024 draft circulates with no adopting instrument found. The ministry was merged in 2025 and the official site no longer answers; the texts were read in archived captures of its own PDFs |
| Costa Rica | Código Sísmico CSCR-2010, revision 2014; wind guidelines in Alcance 224 to La Gaceta 213 (4 Nov 2021) | Decreto 37070-MIVAH-MICIT-MOPT (CSCR-2010) | The CFIA approved CSCR-2025 on 24 Nov 2025 (tall buildings, wind for the first time); its decree was still pending at the Presidency in September 2026 |
| Guatemala | AGIES NSE 2024 (all parts) under the NRD-1 | Acuerdo CN-14-2026 of CONRED, Diario de Centro América 30 Sep 2026, in force 1 Oct 2026 with no transition — checked | The PDFs CONRED hosts still read "Edición Beta"; whether they are the approved text is to confirm |
| Panamá | REP-2021 | Resolución JTIA-020-2022, Gaceta Oficial 29594-A (5 Aug 2022), in force 30 Apr 2023 | The spectral maps are only available at the JTIA offices |
| República Dominicana | R-001 (seismic, 2011) and the MOPC titles of the Reglamento General de Edificaciones | Decreto 201-11 | A new Código de Construcción (Resolución 007-2026 of the MIVHED) is optional until 10 Apr 2027 and mandatory after; its text and reference standards were not found |
| Puerto Rico | Puerto Rico Building Code 2018 (IBC 2018, so ASCE 7-16, ACI 318-14, AISC 360-16) | OGPe, in force 15 Nov 2018 | An update to the 2024 I-codes is under evaluation |
| Venezuela | COVENIN 1756-1:2001 (seismic); COVENIN 1753 (concrete), 1618 (steel), 2002-88 (loads), 2003-89 (wind) | mandatory by law; the 2001 gazette number was not found | A "1756-1:2019" is cited and is probably a draft; the official 2001 PDF is a scan with no text layer |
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
| NSE 2024 | ASCE 7-22 site classes and R, Ω, Cd; ACI 318S-19 and AISC 360-22 with modifications | own probability factor Kd instead of an importance factor; wind at service level × 1.3 |
| REP-2021 | ASCE 7-05 for loads and seismic; ACI 318-19; AISC 360-10 | three editions of three generations |
| R-001 | close to the IBC/ASCE 7-05 spectrum (2/3·Fa·Ss); its own Rd and Cd | |
| PRBC 2018 | IBC 2018 and ASCE 7-16 | |
| CHOC-08 | UBC-94 seismic | |
| RNC-07 | close to the Mexican NTC (Q, ao map) | |
| GBDS-2020 / NBDS-2023 | close to NSR-10 (R0 = 7) with an ASCE 7-16 site-factor analogy | |

## Numbers that matter

| Country | D = L = 1 | Offices | Ductile RC frames | Drift limit |
|---|---|---|---|---|
| Ecuador | 2.8 (to confirm) | 2.40 kN/m² (to confirm) | R = 8 (checked) | 0.02 (checked), ΔM = 0.75·R·ΔE |
| Costa Rica | 2.8 (checked) | 2.45 kN/m² (to confirm) | no R: μ = 6 (to confirm) and SR = 2 (checked) | 0.020 for frames, Δ = 0.7·μ·SR·Δe (to confirm) |
| Guatemala | 2.8 (to confirm) | 2.45 kN/m² (to confirm) | R = 8, Ω = 3, Cd = 5.5 (to confirm) | 0.020 hp, on Cd·Δe (to confirm) |
| Panamá | 2.8 through ASCE 7-05 (to confirm) | 2.4 kN/m², plus a 0.75 kN/m² partition minimum below L = 4 kN/m² (to confirm) | R = 8 (to confirm) | 0.020 hsx (to confirm) |
| República Dominicana | in the MOPC load title, not read | not read | Rd = 5.5, Cd = 4.75 (to confirm) | 0.008 h on Cd-amplified displacements (to confirm; very strict, to check on a rendered page) |
| Venezuela | to confirm | to confirm | R = 6 for ND3 frames (to confirm) | 0.018 or 0.024, Δ = 0.8·R·Δe (to confirm) |
| El Salvador | through ACI 318 | to confirm | R = 12 for special moment frames, working-stress era (to confirm) | 0.015 hsx (to confirm) |

**Combinations.**
- **Costa Rica** pairs the seismic action with 1.05 CP and 0.95 CP rather than 1.2 D and 0.9 D (checked).
- **Guatemala** factors service-level wind by 1.3, and **Panamá** by 1.6.
- **Ecuador** follows ASCE 7-10: wind and seismic at 1.0, from strength-level hazard.

**Spectra at about 0.25–0.30 g, stiff soil.**

| Case | Plateau | Sa(1 s) |
|---|---|---|
| Ecuador, Sierra, soil C | 0.81 g | 0.41 g |
| Guatemala, Chisec, about 0.29 g PGA | 0.73 g | 0.43 g |
| República Dominicana, zone II, site D | 0.76 g | 0.55 g |
| Costa Rica, zone III, S2, elastic | 0.83 g | 0.45 g |

These ordinates follow from the tables read; they are to confirm until the inputs are.

## What an implementer has to build

| Code | Profile on | Engine |
|---|---|---|
| NEC-15 | ASCE 7-10 loads (a profile on ASCE 7-22 with the older values) | the η·Z·Fa spectrum, ΔM = 0.75·R·ΔE |
| NSE 2024 | ASCE 7-22 | per-municipality Scr, S1r, TL by site class; Kd; 1.3 W |
| REP-2021 | ASCE 7-05 | the local maps (not online); wind × 1.6 |
| CSCR-2010 | its own family | FED spectra by ductility, SR, Δ = α·μ·SR·Δe; the 1.05/0.95 CP combinations |
| R-001, COVENIN 1756, NTDS, CHOC-08, RNC-07, NBDS-2023 | own profiles | after their official texts are read |

## Free and official sources

| Country | What is free | Where |
|---|---|---|
| Ecuador | every NEC chapter and both acuerdos | archived captures of habitatyvivienda.gob.ec |
| Costa Rica | CSCR-2010 and its commentary (the 2014 revision is sold) | codigosismico.or.cr |
| Guatemala | every NSE 2024 part and the acuerdos | conred.gob.gt/nrd |
| Panamá | REP-2021 inside the Gaceta Oficial (scan) | gacetaoficial.gob.pa |
| República Dominicana | R-001 | archived capture of mopc.gob.do |
| Venezuela | COVENIN 1756:2001 (scan) | archived capture of funvisis.gob.ve |

See [RELATIONS.md](../RELATIONS.md) and [the index](../README.md).
