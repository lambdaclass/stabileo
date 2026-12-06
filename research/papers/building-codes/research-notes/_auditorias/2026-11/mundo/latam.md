# Latin America (second batch): building codes for loads, seismic, wind, concrete, steel

As of 29 November 2026. Countries: Ecuador, Costa Rica, Guatemala, Panamá, República Dominicana, Puerto Rico, Venezuela, El Salvador, Honduras, Nicaragua, Bolivia, Cuba, Uruguay, Paraguay (Belize and Haiti only briefly). Mexico, Colombia, Peru, Chile, Argentina and Brazil are out of scope except as parents in the lineage.

Method. Source weights: official 3 (text of the issuing body), legal 2 (gazette or government repository), faithful copy 2 (third-party copy with header or edition visible), university or handbook 2, third party 1. A value is **checked** when its sources add up to 6 or more and include an official or legal source. Otherwise it is **to confirm**, and the sum is shown. Equations were checked against page renders where marked "(render)". Downloads are in `scratchpad/world/dl/latam/<cc>/`. No pirated copies were used.

Notes on counting:
- A Wayback Machine capture of the issuing body's own PDF counts as official (3), because it is the same file.
- Two different documents from the same issuing body (for example a code and its official commentary) count separately when each one states the value.
- A capture of a press article counts 1.

---

## 1. Ecuador: NEC-15 (Norma Ecuatoriana de la Construcción)

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| NEC-SE-CG Cargas (no sísmicas) | NEC-15 (Dec 2014 text) | Acuerdo Ministerial MIDUVI No. 0028 (expedition); R.O. Año II No. 319 | AM 19-Aug-2014; R.O. 26-Aug-2014 | Mandatory nationwide, public and private. Municipalities (GAD) must issue local ordinances that are not less strict (AM 0028 Art. 3) |
| NEC-SE-DS Peligro sísmico, diseño sismo resistente | NEC-15 | AM 0028; updated by AM No. 0047, R.O. Año II No. 413 | AM 0047 15-Dec-2014; R.O. 10-Jan-2015 | same |
| NEC-SE-HM Hormigón armado | NEC-15 | AM 0028 / AM 0047 | same | same |
| NEC-SE-AC Estructuras de acero | NEC-15 | AM 0047 (the acuerdo's file title covers AC, MD, VIVIENDA, HS-VIDRIO) | 15-Dec-2014 | same |
| Wind | inside NEC-SE-CG §3.2.4 | AM 0028 | 2014 | same |

Transitions (AM 0028, rendered pages 4–5):
- Projects that already held a permit finish under the old code (CEC-2001, AM 01243 of 13-Jun-2001, R.O. 382 of 2-Aug-2001).
- Projects with paperwork in progress had 6 months from publication in the R.O. to obtain a permit under the old code.
- Every project submitted more than 6 months after publication must follow NEC.

Newer edition: a **draft update "NEC-SE-DS 2024"** circulates. University of Politécnica Salesiana theses (2025) compare it with the 2015 text:
- Z changes, for example 0.40 → 0.47 at a Sierra site;
- η Sierra 2.48 → 2.40;
- new Fa, Fd and Fs values;
- V = I·Sa/R without φP and φE.

I found no acuerdo adopting it (to confirm).

Institutional change: INEC says MIDUVI was absorbed by the Ministerio de Infraestructura y Transporte in August 2025 (Decreto Ejecutivo 102; INEC weight 2, to confirm). The NEC web page (habitatyvivienda.gob.ec) redirects to atencionintegral.gob.ec in 2026 Wayback captures, and the live site did not answer.

### Lineage

| NEC chapter | Mother code | How |
|---|---|---|
| NEC-SE-CG combinations | ASCE 7-10 §2.3.2 | Adapts. Same factors (1.2D+1.6L+0.5Lr; 1.2D+1.0W+L; 1.2D+1.0E+L; 0.9D+1.0W/E). Cites ASCE/SEI 7-10 for stairs, guards and vehicle barriers |
| NEC-SE-CG live loads | ASCE 7-10 Table 4-1 | Draws (kN/m² values match 50 psf = 2.40, 100 psf = 4.80) |
| NEC-SE-CG wind | own (Spanish-style σ table, V ≥ 21 m/s) | Own method |
| NEC-SE-DS | Own spectrum (η·Z·Fa plateau, (Tc/T)^r decay). Site classes A–F and Fa, Fd, Fs in the NEHRP/ASCE style. Says it studied ASCE 7-10 and NSR-10 spectral forms | Takes part and adapts; ASCE 7 is the fallback "for structures not covered" |
| NEC-SE-HM | ACI 318: "the most recent specifications" (§2.3.1), with chapter 21 named, which is ACI 318-08/-11 numbering | Dynamic reference to the latest ACI 318 plus its own ductile rules (capacity design, ωf) |
| NEC-SE-AC | ANSI/AISC 360-10, AISC 341-10, AISC 358-10 | Adopts by reference |

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| Ultimate combos | 1.4D; 1.2D+1.6L+0.5max(Lr,S,R); 1.2D+1.6max(Lr,S,R)+max(L,0.5W); 1.2D+1.0W+L+0.5max(Lr,S,R); 1.2D+1.0E+L+0.2S; 0.9D+1.0W; 0.9D+1.0E. L factor in combos 3–5 may be 0.5 when L0 ≤ 4.8 kN/m² (except parking and assembly) | NEC-SE-CG §3.4.3 | EC-1 official 3; EC-9 CICP copy 2 | to confirm (5) |
| D=L=1 sum | 2.8 | §3.4.3 combo 2 | as above | to confirm (5) |
| Wind factor / seismic factor | 1.0 W, 1.0 E | §3.4.3 | as above | to confirm (5) |
| Office live load | 2.40 kN/m² (concentrated load 9.0 kN); lobbies 4.80; corridors above first floor 4.00 | NEC-SE-CG Tabla 9 (p.27, render) | EC-1 3; EC-9 2 | to confirm (5) |
| Wind | V ≥ 21 m/s (75 km/h) at 10 m; Vb = V·σ (Tabla 5) | §3.2.4 | EC-1 3 | to confirm (3) |
| Spectrum | Sa = η·Z·Fa for 0 ≤ T ≤ Tc; Sa = η·Z·Fa·(Tc/T)^r for T > Tc; Tc = 0.55·Fs·Fd/Fa; TL = 2.4·Fd; r = 1 (r = 1.5 for soil E); 475-yr return period, 5% damping | NEC-SE-DS §3.3.1 (p.34, render) | EC-2 3; EC-6 Berkeley copy 2 | to confirm (5) |
| η | 1.80 Costa (except Esmeraldas); 2.48 Sierra, Esmeraldas, Galápagos; 2.60 Oriente | §3.3.1 | EC-2 3; EC-6 2; EC-7 thesis 2 | **checked** (7) |
| Site factors, soil C | Fa 1.4/1.3/1.25/1.23/1.2/1.18; Fd 1.36/1.28/1.19/1.15/1.11/1.06; Fs 0.85/0.94/1.02/1.06/1.11/1.23 for Z = 0.15/0.25/0.30/0.35/0.40/≥0.5 | Tablas 3–5 | EC-2 3; EC-6 2; EC-7 2 (Z = 0.40 column: 1.2/1.11/1.11) | **checked** (7) |
| Example, Z = 0.25 (zone II), Sierra, soil D (Vs 180–360; Fa 1.4, Fd 1.45, Fs 1.06) | plateau 0.868 g; Tc = 0.604 s; Sa(1 s) = 0.524 g | computed | from the rows above | to confirm (inputs 5) |
| Example, Z = 0.25, Sierra, soil C | plateau 0.806 g; Tc = 0.509 s; Sa(1 s) = 0.410 g | computed | checked inputs | follows checked inputs |
| Example, Z = 0.25, Costa (η 1.8), soil D | plateau 0.630 g; Sa(1 s) = 0.381 g | computed | | to confirm |
| Base shear | V = I·Sa(Ta)/(R·φP·φE)·W | NEC-SE-DS §6.3.2 | EC-2 3; EC-7 2 | to confirm (5) |
| R, special RC moment frames ("vigas descolgadas") | 8 (band-beam frames: 5; duals: 8) | Tabla 15, §6.3.4 | EC-2 3; EC-6 2; EC-7 2 | **checked** (7) |
| Drift limit | ΔM ≤ 0.02 (RC, steel, timber); 0.01 masonry | Tabla 7, §4.2.2 | EC-2 3; EC-6 2; EC-7 2 ("2%") | **checked** (7) |
| How drift is computed | ΔM = 0.75·R·ΔE (ΔE from reduced forces, cracked sections, torsion and P-Δ included) | §6.3.9 | EC-2 3; EC-6 2 | to confirm (5) |
| Concrete φ | 0.90 tension-controlled; 0.65 compression (0.75 spiral); 0.75 shear and torsion; 0.65 bearing; **0.60 shear** for members allowed to have less shear capacity than flexural capacity | NEC-SE-HM §3.3.4 Tabla 12 | EC-3 3 | to confirm (3); matches ACI 318-08/11 §9.3 |

### Free sources

| Doc | URL |
|---|---|
| NEC portal (down in Nov 2026; Wayback capture of 5-Dec-2025) | https://www.habitatyvivienda.gob.ec/documentos-normativos-nec-norma-ecuatoriana-de-la-construccion/ |
| NEC-SE-CG | http://web.archive.org/web/20240611035136/https://www.habitatyvivienda.gob.ec/wp-content/uploads/2023/03/1.-NEC-SE-CG-Cargas-No-Sismicas.pdf |
| NEC-SE-DS parts 1–4 | …/2023/03/2.-NEC-SE-DS-Peligro-Sismico-parte-1.pdf (also parte-2, -3, -4) |
| NEC-SE-HM | http://web.archive.org/web/20250619192004/https://www.habitatyvivienda.gob.ec/wp-content/uploads/2023/03/8.-NEC-SE-HM-Hormigon-Armado.pdf |
| NEC-SE-AC | …/2023/03/9.-NEC-SE-AC-Estructuras-de-Acero.pdf |
| AM 0028 / AM 0047 (scans) | …/wp-content/uploads/2020/07/2014-08-19_Acuerdo-Ministerial-No.-0028_… and …/2014-12-15_Acuerdo-Ministerial-No.-0047_… |
| Berkeley copy of NEC-SE-DS | https://ce.berkeley.edu/sites/default/files/assets/news/NEC_SE_DS_%28peligro%20sismico%29.pdf |

All free; nothing is sold.

### Open questions

1. Status of the NEC-SE-DS 2024 draft, and which ministry would issue it after the MIDUVI merger.
2. NEC-SE-HM's "most recent ACI 318" is a dynamic reference. Does it now point to ACI 318-19 in practice, given the chapter 21 numbering?
3. Find a third independent source for the NEC-SE-CG combinations and office load.

---

## 2. Costa Rica: CSCR-2010 (Revisión 2014), with CSCR-2025 approved but not yet in force

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Código Sísmico de Costa Rica | 2010, Revisión 2014 (revision approved by the CFIA Asamblea de Representantes 29-Apr-2014) | Decreto Ejecutivo N° 37070-MIVAH-MICIT-MOPT (CSCR-2010). Sources disagree on the publication: Alcance 94 to La Gaceta 136 of 13-Jul-2012, or La Gaceta 43 of 3-Mar-2015. I found no separate decree for the 2014 revision | 2012 (to confirm) | National; the CFIA reviews permits. Contains loads (ch. 6 combinations, live-load table 6.1), seismic, and concrete, steel, masonry and timber seismic chapters |
| Wind | "Lineamientos técnicos para el cálculo y la aplicación de las fuerzas de viento…" | Alcance N° 224 to La Gaceta N° 213 | 4-Nov-2021 | National |
| Concrete / steel | ACI 318-08 (CSCR ch. 8 replaces its seismic chapter); ANSI/AISC 360-10, 341-10, 358-10 (ch. 10) | via CSCR | | |

Newer edition: **CSCR-2025**.
- The CFIA Asamblea de Representantes approved the final text on 24-Nov-2025 (official site banner).
- The CFIA sent it to the ministries on 4-Dec-2025. It was adjusted in June 2026 at MIVAH's request.
- As of 7-Sep-2026 the executive decree was still pending at Presidencia (CRHoy).
- Changes reported: rules for tall buildings (20 storeys or more), more data on Pacific-central hazard, and wind considered for the first time.
- Not in force as of Nov 2026: no decree found. To confirm.

### Lineage

| Item | Parent | How |
|---|---|---|
| Seismic method | Own: aef·I·FED/SR, with FED depending on global ductility μ; inelastic drift = α·μ·SR·Δe | Own; close in spirit to the Mexican NTC (Q, overstrength) |
| Combinations | ASCE 7 / ACI factors 1.2/1.6, but seismic uses 1.05CP + f1·CT ± CS and 0.95CP ± CS | Adapts |
| Concrete | ACI 318-08 | Adopts, except its seismic chapter, which CSCR ch. 8 replaces |
| Steel | AISC 360-10, 341-10, 358-10 | Adopts by reference |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Ultimate combos | CU = 1.4CP; 1.2CP + 1.6·fR·CT + 1.6CE; 1.05CP + f1·fR·CT ± CS + CE; 0.95CP ± CS + CE. f1 = 0.5 (low occupancy), 1.0 (warehouses, assembly, parking), 0 (roofs); f1·fR ≥ 0.5 | §6.2.1 eq. [6-1]…[6-4] | CR-1 CSCR-2010 official 3; CR-2 R14 copy (IISEE) 2; CR-3 Comentarios 2010 official 3 (f1) | **checked** (8) |
| D=L=1 sum | 2.8 | [6-2] | same | **checked** (8) |
| Seismic factor | 1.0 CS, paired with 1.05CP | [6-3] | same | **checked** |
| Office live load | 250 kg/m² (2.45 kPa) | Tabla 6.1 | CR-1 3; CR-2 2 | to confirm (5) |
| aef (475 yr) | Zone II: S1 0.20, S2 0.24, S3 0.28, S4 0.34. Zone III: 0.30, 0.33, 0.36, 0.36. Zone IV: 0.40, 0.40, 0.44, 0.36. Site classes S1 Vs ≥ 760; S2 350–760; S3 180–350; S4 ≤ 180 | Tabla 2.3, Tabla 2.2 | CR-1 3; CR-2 2 | to confirm (5) |
| Spectrum / coefficient | C = aef·I·FED/SR (FED from figures 5.1–5.12 and tables E.1–E.12; elastic plateau FED = 2.5) | §5 [5-1] | CR-1 3; CR-2 2 | to confirm (5) |
| Example, zone III S2 (aef 0.33) | elastic plateau 0.825 g; elastic Sa(1 s) = 0.33 × 1.364 = 0.450 g. Design (μ = 6, SR = 2, I = 1): plateau 0.124, T = 1 s: 0.0436 | Tabla E.6 | CR-2 2 | to confirm |
| Example, zone III S3 (aef 0.36) | elastic plateau 0.90 g; Sa(1 s) = 0.36 × 1.50 = 0.54 g | Tabla E.7 | CR-2 2 | to confirm |
| Ductile RC frame | No R. Global ductility μ = 6.0 (frame, regular, optimal local ductility) and SR = 2.0 for static or dynamic analysis of frame, dual and wall systems (1.2 for cantilever and "other") | Tabla 4.3; §5 | μ: CR-1 3 + CR-2 2 (5); SR: CR-1 3 + CR-2 2 + CR-3 3 (8) | μ to confirm (5); SR **checked** (8) |
| Drift limit | Di/Hi ≤ 0.020 for frames in categories B, D, E (0.0125 for A, C); dual 0.018; wall 0.010; up to +50% with optimal local ductility and alternative methods | Tabla 7.2, §7.8 | CR-1 3; CR-2 2 | to confirm (5) |
| How drift is computed | Δi = α·μ·SR·Δi^e, α = 0.7 for frame, dual and wall (1.0 single-storey) | [7-8], Tabla 7.1 | CR-2 2 | to confirm (2) |
| Concrete φ | per ACI 318-08, except CSCR's own Tabla 9.1 for masonry | §8 | CR-1 3 | to confirm |

### Free sources

| Doc | URL |
|---|---|
| CSCR-2010 (original, free) | https://www.codigosismico.or.cr/descargas/CSCR2010.pdf |
| Comentarios CSCR-2010 | https://www.codigosismico.or.cr/descargas/Comentarios2010.pdf |
| CSCR-2010 Rev. 2014 (sold by CFIA; free copy hosted by IISEE) | https://iisee.kenken.go.jp/worldlist/12_CostaRica/CSCR2010-R14.pdf |
| Wind guidelines (Gaceta) | https://www.imprentanacional.go.cr/pub/2021/11/04/ALCA224_04_11_2021.pdf (download failed from here) |
| Status of the CSCR-2025 decree | https://crhoy.com/nacionales/presidencia-tiene-pendiente-desde-2025-publicar-decreto-de-nuevo-codigo-sismico/ |

The 2014 revision is sold by CFIA (the site links to "contáctenos"). The 2010 text and its commentary are free.

### Open questions

1. Decree number and Gaceta for the 2014 revision, if any.
2. CSCR-2025 decree number and date, and its transition rules.
3. Which wind clauses CSCR-2025 absorbs from the 2021 guidelines.

---

## 3. Guatemala: AGIES NSE 2024 under NRD-1 (in force since 1-Oct-2026)

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| NRD-1 "Normas de Seguridad Estructural para la República de Guatemala". It adopts AGIES NSE 1, 2, 2.1, 3, 4, 5.1–5.3, 6, 7.1, 7.3, 7.4, 7.5, 7.8, 7.9 and 8, all **Edición 2024** ("actualización oficializada por AGIES en junio de 2025") | NSE 2024 | **Acuerdo CN-14-2026**, Consejo Nacional para la Reducción de Desastres (CONRED), dated Guatemala 27-Aug-2026. Published in the Diario de Centro América No. 64, 30-Sep-2026 (render) | In force the day after publication (Art. 11), i.e. 1-Oct-2026. Repeals Acuerdo 02-2025 (Art. 10) | All new works and remodels nationwide, public and private (Art. 4). Municipalities enforce (Art. 7). Important and essential works must be signed by engineers or architects with 10 years of practice (Art. 5) |

Earlier: Acuerdo 02-2019 adopted NSE 2018 (marked "derogado" on CONRED's page). Acuerdo 01-2021 and 02-2025 were intermediate.

The PDF headers of the NSE 2024 files hosted by CONRED still say "EDICIÓN BETA", and some headers say "NSE 3 – 2018 | Actualización 15/07/2020" (to confirm whether CONRED hosts the final files).

No transition period appears in CN-14-2026.

### Lineage

| NSE | Parent | How |
|---|---|---|
| NSE 2 (loads, hazard) | ASCE/SEI 7-22 | Takes part: the 2024 edition adopts the ASCE 7-22 site classification and drops the Fa, Fv factors. Site parameters Scr, S1r and TL are tabulated per municipality and site class (Anexo A). Uses its own probability factor Kd instead of an importance factor |
| NSE 2 combinations | ASCE 7 (older) | Adapts: CR1 1.4M; CR2 1.2M+1.6V+0.5(Vt/PL/AR); CR4 1.2M+V+Svd±Shd; CR6 1.2M+V±**1.3W** (service-level W); CR7 0.9M±1.3W |
| NSE 3 (R, Cd, Ωr; drift) | ASCE/SEI 7-22 | Adapts (R = 8, Ω = 3, Cd = 5.5 for ductile RC frames, like ASCE 7) |
| NSE 7.1 concrete | **ACI 318S-19** | Adopts as the reference standard with modifications (its ch. 6 "Modificaciones a ACI 318S-19") |
| NSE 7.5 steel | AISC 360-22, AISC 341-22 | Adopts with modifications |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Legal instrument | CN-14-2026, 27-Aug-2026, DCA 30-Sep-2026, in force 1-Oct-2026 | Arts. 3, 10, 11 | GT-1 Acuerdo scan, CONRED official 3; GT-2 CONRED NRD page listing, official 3 | **checked** (6) |
| Ultimate combos | CR1 = 1.4M; CR2 = 1.2M + 1.6V + 0.5(Vt or PL or AR); CR3 = 1.2M + V + 1.6(Vt/PL/AR); CR4 = 1.2M + V + Svd ± Shd; CR5 = 0.9M − Svd ± Shd (1.0M for walls, columns, footings); CR6 = 1.2M + V ± 1.3W + 0.5(PL/Vt); CR7 = 0.9M ± 1.3W | NSE 2-2024 §8.3.2–8.3.4 | GT-3 official 3 | to confirm (3) |
| D=L=1 sum | 2.8 | CR2 | GT-3 | to confirm (3) |
| Wind / seismic factors | 1.3 W; 1.0 S | CR6, CR4 | GT-3 | to confirm (3) |
| Office live load | 250 kg/m² (≈ 2.45 kPa), Pv 800 kg; corridors and stairs 300 | NSE 2 Tabla 3.7.1-1 | GT-3 3 | to confirm (3) |
| Spectrum | Ts = S1r/Scr; T0 = 0.2·Ts. Scd = Kd·Scr; S1d = Kd·S1r. Sa = Scd(0.4 + 0.6T/T0) for T < T0; Scd for T0–Ts; S1d/T for Ts–TL; S1d·TL/T² beyond. Kd = 0.66 (10%/50 yr, ordinary works), 0.80 (5%/50, important), 1.00 (2%/50, essential), 0.55 (minimum). Vertical Svd = 0.20·Scd; AMSd = 0.40·Scd | NSE 2 §4.5.2–4.5.7; Tabla 4.5.3-1; Tabla 4.2.2-1 | GT-3 3 | to confirm (3) |
| Example, Ciudad de Guatemala (zone 4.1), 6th column group (= class D if the order is A, B, BC, C, CD, D, DE, E) | Scr 1.461, S1r 0.92, TL 3.16. Kd 0.66 → Scd 0.964 g, S1d 0.607 g, Ts = 0.63 s, Sa(1 s) = 0.607 g, AMSd ≈ 0.39 g | Anexo A Tabla A-1, row 79 | GT-3 3 | to confirm |
| Example ~0.3 g: Chisec, Alta Verapaz (zone 3), 6th group | Scr 1.11, S1r 0.65 → Scd 0.733 g, S1d 0.429 g, Ts = 0.586 s, Sa(1 s) = 0.429 g, AMSd ≈ 0.29 g | row 2 | GT-3 3 | to confirm |
| R, ductile RC moment frames (DA) | R = 8, Ωr = 3, Cd = 5.5, no height limit; intermediate (DI) 5 / 3 / 4.5; low (DB) 3 / 3 / 2.5 | NSE 3-2024 Tabla 1.6.14-1 | GT-4 3 | to confirm (3) |
| Drift limit | ΔU = 0.020·hp for buildings in general, categories II and III; 0.015·hp category IV; 0.010 for NSE 7.9 walls; 0.007 for masonry | NSE 3 Tabla 4.3.3 | GT-4 3 | to confirm (3) |
| How drift is computed | ΔcP ≤ ΔU/Cd (elastic drift under design forces, between centres of mass; average of extreme drifts allowed) | NSE 3 eq. 4.3.4-1 | GT-4 3 | to confirm (3) |
| Concrete φ | ACI 318S-19 values unless modified in NSE 7.1 ch. 6 | NSE 7.1 §1.2 | GT-5 3 | to confirm |

### Free sources

All NSE 2024 parts and the acuerdos are free at https://conred.gob.gt/nrd/. Examples:
- https://conred.gob.gt/wp-content/uploads/2026/02/NSE-2-2024-Demandas-estructurales-y-condiciones-de-carga-.pdf
- https://conred.gob.gt/wp-content/uploads/2026/09/CN-14-2026.pdf

AGIES sells printed copies.

### Open questions

1. Anexo A has 8 (Scr, S1r, TL) column groups, but the text of §4.3.1 lists the classes as "AB, C, CD, D, DE, E, F". The column labels need a visual check. The last group shows S1r values of 2.8–8.9, which look wrong.
2. Whether the "BETA" PDFs hosted by CONRED are the texts the acuerdo approved.
3. What Acuerdo 02-2025 contained.

---

## 4. Panamá: REP-2021

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Reglamento de Diseño Estructural para la República de Panamá (REP-2021), "Versión 01, octubre de 2021" | 2021 | Resolución **JTIA-020-2022** of 22-Jun-2022 (Junta Técnica de Ingeniería y Arquitectura). Gaceta Oficial Digital No. 29594-A, 5-Aug-2022. Full text included and stamped "fiel copia" by the JTIA | REP-2021 **in force 30-Apr-2023** (resolution Art. 2nd) | National, all structures |
| Performance-based annex REP-DSBD-2021 | | Entry into force postponed by a later JTIA resolution (search snippet; to confirm) | | |

Previous editions: REP-84, REP-94, REP-2004, REP-2014.

After a recent earthquake, UTP experts proposed revising the REP (Panamá América, Oct 2026; third party 1).

### Lineage

| Item | Parent | How |
|---|---|---|
| Combinations, dead and live loads, seismic | **ASCE/SEI 7-05** (chapters 2, 3, 4, 11, 12, 19, 20, 21) | Adopts by reference, with local spectral maps (Ss, S1 for site class B, available as PDFs at the JTIA offices) and a modified minimum Cs = 0.044·SDS·I ≥ 0.01 |
| Wind | own chapter 4 (new statistics from Balboa-FAA, Gamboa and Gatún). W is service-level; multiply by 1.6 in the ACI combinations (REP §8.4) | Own, ASCE 7-05 format |
| Concrete | **ACI 318-19** | Adopts (ch. 8) |
| Steel | **AISC 360-10**, AISC 341-10, AISC 358-10, AWS D1.1:2020 | Adopts (ch. 9) |
| Construction loads | SEI/ASCE 37-02 | Adopts |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Legal instrument | JTIA-020-2022; GO 29594-A, 5-Aug-2022; in force 30-Apr-2023 | Gazette p. 2 | PA-1 gazette (legal 2 + JTIA certified text, official 3: one document, counted 3); vLex snippet 1 | to confirm (4) |
| Combinations | ASCE 7-05 §2.3.2 (1.4D; 1.2D+1.6L+0.5Lr; 1.2D+1.6W+L; 1.2D+1.0E+L; 0.9D+1.6W/1.0E) | REP §1.4.1 (render) | PA-1 3 for the reference; the ASCE 7-05 factors were not read here | to confirm |
| D=L=1 sum | 2.8 | via ASCE 7-05 | | to confirm |
| Office live load | ASCE 7-05 Table 4-1: 50 psf = 2.4 kPa. REP adds a 0.75 kPa minimum for partitions when L < 4 kPa | REP §2.1, 2.2 (render) | PA-1 3 | to confirm |
| R, special RC moment frames | 8 (Cd 5.5) via ASCE 7-05 Table 12.2-1 | REP §5.2 | PA-1 3 (reference only) | to confirm |
| Drift | 0.020·hsx (risk category I/II, "other structures"); δx = Cd·δxe/I | ASCE 7-05 §12.8.6, Table 12.12-1 | | to confirm |
| Spectrum | ASCE 7-05 §11.4 with REP maps; Cs,min = 0.044·SDS·I ≥ 0.01 | REP §5.2.1, §5.12 | PA-1 3 | to confirm |
| Concrete φ | ACI 318-19 | REP §8.1 | PA-1 3 | to confirm |

### Free sources

| Doc | URL |
|---|---|
| Gazette with the full REP-2021 text (scanned; the live site blocks scripts) | http://web.archive.org/web/20250625015217/https://www.gacetaoficial.gob.pa/pdfTemp/29594_A/92903.pdf |
| Spectral maps | at the JTIA offices; not found online |

The ASCE 7-05 text it relies on is sold.

### Open questions

1. Ss and S1 values for Panama City and other cities (the maps are not online).
2. Status of the REP-DSBD-2021 postponement.
3. Whether a post-earthquake revision is underway.

---

## 5. República Dominicana: R-001 (2011) now, Código de Construcción (CDCRD) mandatory from 10-Apr-2027

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| R-001 "Reglamento para el Análisis y Diseño Sísmico de Estructuras" (MOPC) | 2011 | **Decreto No. 201-11** | Signed 24-Mar-2011 | All structures. Part of the Reglamento General de Edificaciones, Unidad 5: Título 1-A Cargas y combinaciones; 1-B Sismo; 1-C Viento; Títulos 2–5 concrete, masonry, timber, steel (separate MOPC regulations, not checked) |
| **Código de Construcción de la República Dominicana (CDCRD)**, 5 volumes (structural design and seismic analysis, supervision, soils and foundations, concrete/steel/timber, installations, architecture) | 2026 | **Resolución núm. 007-2026**, MIVHED (Ministerio de la Vivienda, Hábitat y Edificaciones). Press gives the date as 10-Apr-2026 or 28-Apr-2026 | One-year transition (Art. 4): either regime may be chosen until **10-Apr-2027**; after that the CDCRD is mandatory (Art. 5). Files already deposited keep the old rules | All buildings, public and private, temporary or permanent (Art. 2) |

### Lineage

| Item | Parent | How |
|---|---|---|
| R-001 spectrum | IBC/NEHRP style: SDS = 2/3·Fa·Ss, SD1 = 2/3·Fv·S1, Fa and Fv tables identical to IBC 2003–2009 / ASCE 7-05 | Takes part (close) |
| R-001 Rd, Cd | Own values (Rd 5.5 for special frames), lower than ASCE's R = 8 | Own |
| CDCRD reference standards | not found | to confirm |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Ss, S1 (2475-yr map) | Zone I: Ss 1.55 g, S1 0.75 g. Zone II (incl. Distrito Nacional and Santo Domingo): Ss 0.95 g, S1 0.55 g | R-001 Art. 9, Tabla 1; Art. 10, Tabla 2 | DO-1 official 3 | to confirm (3) |
| Spectrum | Sa = SDS(0.4 + 0.6T/T0) for T ≤ T0; SDS for T0–Ts; SD1/T beyond. T0 = 0.2·SD1/SDS; Ts = 5·T0 | Art. 34 | DO-1 3 | to confirm (3) |
| Example, zone II, site D (Fa 1.2, Fv 1.5) | SDS 0.76 g, SD1 0.55 g, Ts = 0.72 s, Sa(1 s) = 0.55 g (PGA ≈ 0.4·SDS ≈ 0.30 g) | Tablas 4, 5 | DO-1 3 | to confirm |
| Base shear | Cb = Sa·U/Rd ≥ 0.03; U = 1.5/1.4/1.2/1.0/0.9 for groups I–V | Arts. 35–36, Tabla 7 | DO-1 3 | to confirm |
| Special RC moment frames | Rd = 5.5, Cd = 4.75 (Ko 0.13) | Tabla 8 (A-IV) | DO-1 3 | to confirm (3) |
| Drift limit | 0.008·h for frame, wall and dual systems (Art. 23 A, B, C); 0.005·h for type D; total ≤ 0.008·H | Arts. 72–73 | DO-1 3 | to confirm (3). Very strict: verify against a render |
| How drift is computed | Elastic displacements from reduced forces × Cd (Art. 64); DTOT = abs(DCM) + abs(DT) + abs(DPΔ) (Art. 71) | | DO-1 3 | to confirm |
| Combinations, office load, wind | in separate MOPC titles (1-A, 1-C), not retrieved | | | to confirm |

### Free sources

| Doc | URL |
|---|---|
| R-001 (the MOPC page is now a single-page app; Wayback capture) | http://web.archive.org/web/20230319205111/https://www.mopc.gob.do/media/1039/r-001-reglamento-sismico.pdf |
| CDCRD | official text not found online; press: https://inmobiliario.do/que-implica-el-nuevo-codigo-de-construccion-que-entrara-en-vigor-en-2027/ |

### Open questions

1. CDCRD official text, its reference standards (IBC, ASCE 7, ACI 318 editions) and whether it replaces R-001.
2. Exact date of Res. 007-2026.
3. The MOPC load (1-A), wind (1-C), concrete and steel titles.

---

## 6. Puerto Rico

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Puerto Rico Building Code 2018 (Código de Construcción de PR), based on the 2018 I-codes: IBC 2018, which references ASCE 7-16, ACI 318-14 and AISC 360-16 | 2018 | OGPe adoption (Reglamento; see Ley 109-2018 summary) | Effective 15-Nov-2018 | Territory-wide |

Newer: in 2026 DDEC/OGPe ran RFP 2026-05 for services "to evaluate update to the 2024 editions". A Sep-2025 notice concerned repealing a building regulation (Reg. 6059). No 2024-based code is in force (to confirm).

### Lineage and numbers

The code follows IBC 2018 and therefore ASCE 7-16 (solid edge). Numbers are inherited and were not re-read here:
- 1.2D + 1.6L (sum 2.8); 1.0W at strength level; 1.0E;
- office live load 50 psf = 2.4 kPa;
- special RC moment frame R = 8, Cd = 5.5;
- drift 0.020·hsx (risk category II), δx = Cd·δxe/Ie;
- spectrum from USGS Ss and S1 for PR.

All **to confirm** (would come from the US/ASCE report).

Sources:
- ICC press release https://www.iccsafe.org/building-safety-journal/press-releases/puerto-rico-adopts-international-codes/ (third party 1)
- DDEC RFP https://docs.pr.gov/files/DDEC/Aviso%20Pu%CC%81blico/RFP-DDEC-OGPe%202026-05%20%20Specialized%20Professional%20Services.pdf (legal 2, read only as a search snippet)

Open question: PR amendments to ASCE 7-16 (wind speeds, local seismic).

---

## 7. Venezuela

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| COVENIN 1756-1:2001 "Edificaciones Sismorresistentes" (Funvisis / Fondonorma). Approved 9-Dec-1998, revised March 2001 | 2001 | "Obligatoria por ley" (OAS evaluation). The 1988 edition was made mandatory by Gaceta Oficial 33.982 of 7-Jun-1988. The 2001 gazette number was not found | 2001 | National |
| Concrete COVENIN 1753; steel COVENIN 1618; loads COVENIN 2002-88; wind COVENIN 2003-89 | (1753:2006, 1618:1998, from memory) | not checked | | |

A source lists a "COVENIN 1756-1:2019 Construcciones Sismorresistentes". This is probably a draft (to confirm). CRHoy (Sep 2026) mentions recent destructive earthquakes in Colombia and Venezuela, so a revision push is plausible (to confirm).

### Lineage

Own spectrum family (Ao·φ·β, T*, p) with ND1–ND3 detailing levels. Concrete follows ACI 318-05 per COVENIN 1753:2006 (from memory, to confirm).

### Numbers (from the OAS/EIRD expert evaluation; handbook weight 2)

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Ao | zones 1–7: 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40 | §4.2 | VE-2 2 | to confirm (2) |
| Spectrum | Ad = α·φ·β·Ao on the plateau (To = 0.25·T* to T*); ·(T*/T)^p beyond. S1: T* 0.4, β 2.4, p 1.0. S2: 0.7, 2.6, 1.0. S3: 1.0, 2.8, 1.0. S4: 1.3, 3.0, 0.8. Design: divide by R for T > T+ (T+ = 0.4 for R ≥ 5) | §7.2 | VE-2 2 | to confirm |
| Example, zone 4 (Ao 0.25), dense soil 250–400 m/s, H 15–50 m → S2, φ 0.80, α 1.0 | plateau 0.52 g; Sa(1 s) = 0.364 g | | | to confirm |
| R, RC type I frame, ND3 | 6.0 (ND2 4.0, ND1 2.0) | Tabla 6.4 | VE-2 2 | to confirm |
| Drift | Δi = 0.8·R·Δei; limit 0.018 (group B2, non-structural elements prone to damage) or 0.024 (not prone); group A 0.012/0.016 | §10 | VE-2 2 | to confirm |
| Combos, office load | COVENIN 1753/2002: 1.4CP, 1.2CP + 1.6CV, 1.2CP + γCV ± S; office 250 kgf/m² (from memory) | | none read | to confirm |

Free source: official PDF (scanned, 124 pages, no text layer) at http://web.archive.org/web/20120416234321/http://www.funvisis.gob.ve:80/archivos/pdf/libros/covenin1756_2001.pdf. The OAS evaluation is at https://www.eird.org/cd/acs/Espanol/EvalCodi/HablaEsp/Sismos/VENEZecs.pdf.

Open questions: render the official pages (Tabla 6.4, ch. 7 and Tabla 10.1) to promote these values; status of any 2019 revision.

---

## 8. El Salvador

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Reglamento para la Seguridad Estructural de las Construcciones | 1996 | Decreto Ejecutivo No. 105 (MOP). It delegates the procedures to technical norms | 1996 | National |
| Norma Técnica para Diseño por Sismo (NTDS) and its commentary | 1994 text, 1997 edition | under the Reglamento | 1994/1997 | National |
| Other normas técnicas (concrete, steel, wind, loads) | 1994–1997 | same | | |

University of El Salvador work (2024 or earlier) calls NTDS-97 the norm in force and an update pending. A jurisprudencia.gob.sv decree file dated 2026/09 could not be opened (403). Open question.

### Lineage

Close to UBC-88/91 and the 1991 NEHRP Provisions (the OAS evaluation says the CsR curve "is very similar" to NEHRP 1991). Combinations come from the material codes (ACI 318, edition not given).

### Numbers (OAS evaluation of the 1994 text, handbook 2; IISEE hosts it)

| Item | Value | Status |
|---|---|---|
| A | 0.40 zone I, 0.30 zone II | to confirm (2) |
| Spectrum | Cs = A·I·Co/R·(To/T)^(2/3), with Cs ≤ A·I·Co/R. S1: Co 2.5, To 0.3. S2: 2.75, 0.5. S3 and S4: 3.0, 0.6/0.9 | to confirm |
| Example, zone II S2 | elastic plateau 0.825 g; Sa(1 s) = 0.52 g | to confirm |
| R | 12 for SMRF (Cd 8). The evaluation's row label says "steel"; whether concrete SMRF is also 12 is to confirm. Working-stress-era R values | to confirm |
| Drift | Cd·δxe ≤ 0.015·hsx (occupancy II, "all other buildings"); 0.020 for steel without brittle finishes | to confirm |

Free sources: https://iisee.kenken.go.jp/worldlist/17_El_Salvador/El_Salvador_Evaluation_of_Seismic_Code_El_Salvador.pdf; Decreto 105 at jurisprudencia.gob.sv (the download was refused from here).

---

## 9. Honduras

| Code | Edition | Instrument | Status |
|---|---|---|---|
| Código Hondureño de Construcción CHOC-08 (Colegio de Ingenieros Civiles de Honduras, CICH) | 2008 | Legal instrument not found | In use as the "primary reference" (UNAH SEAPI), with ACI 318-19 supplementary. The CICH is working on an update (La Prensa). To confirm |

- Lineage: seismic forces taken from **UBC-94** (Martínez Reyes & Nungaray, *Informes de la Construcción*, 2019; university 2). The code has no steel seismic provisions and allows ordinary steel moment frames in high-hazard zones. Dotted edge "UBC 94".
- Numbers: zone factor 0.10–0.60 per CYPE (third party 1). UBC-94-style Rw (12 for SMRF) is to confirm.
- Combinations, office load, drift: to confirm. No free official text was found.

---

## 10. Nicaragua

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Reglamento Nacional de Construcción RNC-07 (MTI) | 2007 | Resolución Ministerial 01-2007 (11-Jan-2007), La Gaceta No. 45, 5-Mar-2007 | 2007 | All departments except Managua (RM 242-2021, 2nd) |
| **Norma Sismorresistente para la Ciudad de Managua** (updates RNC-07 titles I, II, III and IX and annexes A–C) | 2021 | **RM 242-2021** (9-Nov-2021), La Gaceta No. 230, 14-Dec-2021 | In force 180 days after publication (≈ 12-Jun-2022) | Managua |
| MTI norms CR-001 (concrete), AE-001 (steel), MP-001 (masonry) | 2017 | catalogue entry only | | to confirm |

Sources: leybook copies of the gazette text (faithful copy 2):
- https://leybook.com/doc/27133/pdf
- https://leybook.com/doc/27191/pdf

Lineage: Mexican NTC style (ductility Q, overstrength Ω, ao isoacceleration map, amplification S by zone and soil). Close to the Mexico RCDF/NTC; to confirm.

Numbers, from the IISEE summary (handbook 2; it looks garbled):
- ao 0.1/0.2/0.3 for zones A/B/C;
- S 1.0–2.4;
- importance factor 1.5 for group A.

R, drift and combinations are to confirm.

---

## 11. Bolivia

| Code | Edition | Instrument | Status |
|---|---|---|---|
| Norma Boliviana de Diseño Sísmico NBDS-2023 (Ministerio de Obras Públicas, Servicios y Vivienda): 14 chapters, 3 annexes | 2023 | **Resolución Ministerial 271**, 27-Nov-2023 (GEM, third party 1; press) | Current per GEM; official text not retrieved. To confirm |
| Earlier: NBDS-2006; Guía Boliviana de Diseño Sísmico GBDS-2018 and 2020 | | | superseded |
| Concrete NB 1225001 (IBNORCA), said to be based on ACI 318-14; loads NB 1225002; wind NB 1225003 | | | to confirm |

Lineage of GBDS-2020 (faithful copy hosted by UAJMS, weight 2):
- R0 and Cd0 tables plus a §6.6 "analogy with ASCE/SEI 7-16" (Fa, Fv);
- RC special moment frames R0 = 7, Cd0 = 5.5 (NSR-10-like R0 = 7);
- δx = Cd·δxe/Ie.

Edges: NSR-10 dotted "close", ASCE 7-16 dotted. NBDS-2023 values to confirm.

Free: https://www.uajms.edu.bo/relinter/wp-content/uploads/2020/10/SISMICO_2020.pdf (GBDS-2020).

---

## 12. Cuba

- NC 46:2017 "Construcciones sismorresistentes. Requisitos básicos para el diseño y construcción" (Oficina Nacional de Normalización) is the current seismic code (CYPE 1; UCLV conference abstract proposing its update, university 2). It replaced NC 46:1999.
- Loads, combinations, wind and concrete standards (NC 450, NC 284, NC 285, NC 207) were not confirmed. Redalyc articles were unreachable (502).
- All numbers are to confirm. The NC standards are sold by the ONN.

## 13. Uruguay

- No mandatory structural design regulation. A 2014 FING-UdelaR report states there are no compulsory regulations for structural calculation (university 2, to confirm with a newer source).
- Reference standards (UNIT, sold): UNIT 33:91 loads, UNIT 50:84 wind, UNIT 1050:2005 concrete. UNIT 975 is also cited.
- No seismic code; low seismicity.
- Lineage of UNIT 1050: to confirm.

## 14. Paraguay

- No national structural code or construction law (ABC Color 2021; experts 2025; third party 1).
- INTN NP standards become mandatory only through executive technical regulations, and none was found for structures.
- In practice engineers use foreign codes (to confirm which).

## 15. Belize and Haiti (brief)

- **Belize:** Belize National Building Act and Building Code, CUBiC/IBC-based (not checked).
- **Haiti:** Code National du Bâtiment d'Haïti (CNBH 2012, MTPTC), IBC/ASCE 7-05 based (not checked).

Both to confirm.

---

## (a) Comparison across countries

| Country | Code in force (Nov 2026) | D=L=1 factor sum | Office live load | R, ductile RC frames | Drift limit (how computed) |
|---|---|---|---|---|---|
| Ecuador | NEC-15 | 2.8 (to confirm, 5) | 2.40 kPa (to confirm, 5) | **8 (checked)** | **0.02 (checked)**, ΔM = 0.75·R·ΔE |
| Costa Rica | CSCR-2010 r.2014 | **2.8 (checked)** | 250 kg/m² = 2.45 kPa (to confirm) | no R: μ = 6, **SR = 2 (checked)** | 0.020, Δ = 0.7·μ·SR·Δe (to confirm) |
| Guatemala | NSE 2024 (since 1-Oct-2026) | 2.8 (to confirm, 3) | 250 kg/m² = 2.45 kPa (to confirm) | 8 (Ω 3, Cd 5.5) (to confirm) | 0.020·hp cat. II/III; Cd·Δe ≤ ΔU (to confirm) |
| Panamá | REP-2021 (ASCE 7-05) | 2.8 via ASCE 7-05 (to confirm) | 2.4 kPa via ASCE 7-05 (to confirm) | 8 (to confirm) | 0.020·hsx, Cd·δe/I (to confirm) |
| Rep. Dominicana | R-001 (2011); CDCRD from 10-Apr-2027 | to confirm | to confirm | Rd = 5.5, Cd 4.75 (to confirm) | **0.008·h** on Cd-amplified displacements (to confirm) |
| Puerto Rico | PRBC 2018 (IBC 2018 / ASCE 7-16) | 2.8 (to confirm) | 2.4 kPa (to confirm) | 8 (to confirm) | 0.020·hsx (to confirm) |
| Venezuela | COVENIN 1756-1:2001 | 2.8? (to confirm) | 250 kgf/m²? (to confirm) | 6 (ND3) (to confirm) | 0.018 / 0.024, Δ = 0.8·R·Δe (to confirm) |
| El Salvador | NTDS 1994/97 | via ACI 318 (edition?) | to confirm | 12 (SMRF, working-stress era) (to confirm) | 0.015·hsx, Cd·δe (to confirm) |
| Honduras | CHOC-08 (UBC-94) | to confirm | to confirm | Rw 12? (to confirm) | to confirm |
| Nicaragua | RNC-07 / Managua 2021 | to confirm | to confirm | Q-based (to confirm) | to confirm |
| Bolivia | NBDS-2023 | to confirm | to confirm | GBDS-2020 R0 = 7 (to confirm) | to confirm |
| Cuba | NC 46:2017 | to confirm | to confirm | to confirm | to confirm |
| Uruguay | none mandatory (UNIT) | to confirm | to confirm | n/a (no seismic code) | n/a |
| Paraguay | none | n/a | n/a | n/a | n/a |

## (b) Proposed lineage edges (mermaid)

```mermaid
flowchart LR
  ASCE7 -. "7-10 (combos, live loads)" .-> NEC_CG["NEC-SE-CG 2015<br/>Ecuador"]
  ASCE7 -. "7-10 (site classes, fallback)" .-> NEC_DS["NEC-SE-DS 2015<br/>Ecuador"]
  NSR10["NSR-10<br/>Colombia"] -. "close (spectral form studied)" .-> NEC_DS
  ACI318 -. "318-08/11 ('latest'), ch.21" .-> NEC_HM["NEC-SE-HM 2015<br/>Ecuador"]
  AISC360 -->|"360-10 / 341-10 / 358-10"| NEC_AC["NEC-SE-AC 2015<br/>Ecuador"]

  ACI318 -. "318-08 (seismic chapter replaced)" .-> CSCR["CSCR-2010 r.2014<br/>Costa Rica"]
  AISC360 -. "360-10 / 341-10" .-> CSCR
  NTC_MX["NTC/RCDF<br/>Mexico"] -. "close (μ, overstrength)" .-> CSCR

  ASCE7 -. "7-22 (site classes, R/Cd/Ω)" .-> NSE["NSE 2024<br/>Guatemala"]
  ACI318 -->|"318S-19 + modifications"| NSE71["NSE 7.1-2024<br/>Guatemala"]
  AISC360 -->|"360-22 / 341-22 + modifications"| NSE75["NSE 7.5-2024<br/>Guatemala"]

  ASCE7 -->|"7-05"| REP["REP-2021<br/>Panamá"]
  ACI318 -->|"318-19"| REP
  AISC360 -->|"360-10 / 341-10"| REP

  ASCE7 -. "close (2/3·Fa·Ss, Fa/Fv tables)" .-> R001["R-001 2011<br/>Rep. Dominicana"]

  IBC -->|"2018"| PRBC["PRBC 2018<br/>Puerto Rico"]
  ASCE7 -->|"7-16"| PRBC

  ACI318 -. "318-05 (to confirm)" .-> COV1753["COVENIN 1753<br/>Venezuela"]

  UBC -. "88/91 close" .-> NTDS["NTDS 1994/97<br/>El Salvador"]
  NEHRP -. "1991 close" .-> NTDS

  UBC -. "94" .-> CHOC["CHOC-08<br/>Honduras"]

  NTC_MX -. "close (Q, ao map)" .-> RNC["RNC-07 / NSM-2021<br/>Nicaragua"]

  NSR10 -. "close (R0, Cd0)" .-> GBDS["GBDS-2020 → NBDS-2023<br/>Bolivia"]
  ASCE7 -. "7-16 (Fa/Fv analogy)" .-> GBDS
  ACI318 -. "318-14 (to confirm)" .-> NB1225["NB 1225001<br/>Bolivia"]
```

## (c) Sources

| ID | Source | URL | Type | Weight |
|---|---|---|---|---|
| EC-1 | NEC-SE-CG (MIDUVI PDF, Wayback) | http://web.archive.org/web/20240611035136/https://www.habitatyvivienda.gob.ec/wp-content/uploads/2023/03/1.-NEC-SE-CG-Cargas-No-Sismicas.pdf | official | 3 |
| EC-2 | NEC-SE-DS parts 1–4 (MIDUVI, Wayback) | …/2023/03/2.-NEC-SE-DS-Peligro-Sismico-parte-1.pdf, …parte-2…4 | official | 3 |
| EC-3 | NEC-SE-HM (MIDUVI, Wayback 2025-06-19) | …/2023/03/8.-NEC-SE-HM-Hormigon-Armado.pdf | official | 3 |
| EC-4 | NEC-SE-AC | …/2023/03/9.-NEC-SE-AC-Estructuras-de-Acero.pdf | official | 3 |
| EC-5 | AM 0028 (19-Aug-2014) and AM 0047 (15-Dec-2014), scans | …/2020/07/2014-08-19_Acuerdo-Ministerial-No.-0028_…pdf; …/2014-12-15_Acuerdo-Ministerial-No.-0047_…pdf | official / legal | 3 |
| EC-6 | Berkeley copy of NEC-SE-DS (Dec 2014) | https://ce.berkeley.edu/sites/default/files/assets/news/NEC_SE_DS_%28peligro%20sismico%29.pdf | faithful copy | 2 |
| EC-7 | UPS thesis TTS2229 (NEC-SE-DS 2015 vs 2024 draft) | https://dspace.ups.edu.ec/bitstream/123456789/30735/1/TTS2229.pdf | university | 2 |
| EC-8 | INEC note on the MIDUVI → MIT merger | https://www.ecuadorencifras.gob.ec/documentos/web-inec/Estadisticas_Economicas/Encuesta_Edificaciones/2026/Trimestral_II/18.2026_ESED_Evolucion_historica.pdf | government | 2 (snippet only) |
| EC-9 | CICP copy of NEC-SE-CG | http://www.cicp-ec.com/documentos/NEC_2015/NEC_SE_CG_Cargas_Sismicas.pdf | faithful copy | 2 |
| CR-1 | CSCR-2010 (CFIA) | https://www.codigosismico.or.cr/descargas/CSCR2010.pdf | official | 3 |
| CR-2 | CSCR-2010 Rev. 2014 (IISEE copy) | https://iisee.kenken.go.jp/worldlist/12_CostaRica/CSCR2010-R14.pdf | faithful copy | 2 |
| CR-3 | Comentarios CSCR-2010 | https://www.codigosismico.or.cr/descargas/Comentarios2010.pdf | official | 3 |
| CR-4 | codigosismico.or.cr home (CSCR-2025 approval 24-Nov-2025) | https://www.codigosismico.or.cr/ | official | 3 |
| CR-5 | CRHoy, 7-Sep-2026 (decree pending) | https://crhoy.com/nacionales/presidencia-tiene-pendiente-desde-2025-publicar-decreto-de-nuevo-codigo-sismico/ | third party | 1 |
| GT-1 | Acuerdo CN-14-2026 (DCA 30-Sep-2026 scan) | https://conred.gob.gt/wp-content/uploads/2026/09/CN-14-2026.pdf | official / legal | 3 |
| GT-2 | CONRED NRD page | https://conred.gob.gt/nrd/ | official | 3 |
| GT-3 | NSE 2-2024 | https://conred.gob.gt/wp-content/uploads/2026/02/NSE-2-2024-Demandas-estructurales-y-condiciones-de-carga-.pdf | official | 3 |
| GT-4 | NSE 3-2024 | https://conred.gob.gt/wp-content/uploads/2026/02/NSE-3-2024-Diseno-estructural-de-edificaciones-1.pdf | official | 3 |
| GT-5 | NSE 7.1-2024 | https://conred.gob.gt/wp-content/uploads/2026/02/NSE-7.1-2024-Diseno-de-edificaciones-de-concreto.pdf | official | 3 |
| GT-6 | NSE 1-2024 | https://conred.gob.gt/wp-content/uploads/2026/02/NSE-1-2024-Generalidades-administracion-de-las-normas-y-supervision-tecnica-2.pdf | official | 3 |
| PA-1 | GO 29594-A (5-Aug-2022) with Res. JTIA-020-2022 and the REP-2021 text | http://web.archive.org/web/20250625015217/https://www.gacetaoficial.gob.pa/pdfTemp/29594_A/92903.pdf | legal + official (one document) | 3 |
| PA-2 | Panamá América (UTP proposes REP revision) | https://www.panamaamerica.com.pa/nacion/proponen-revision-del-rep-sismo-sera-caso-de-estudio-1267560 | third party | 1 |
| DO-1 | R-001 / Decreto 201-11 (MOPC, Wayback) | http://web.archive.org/web/20230319205111/https://www.mopc.gob.do/media/1039/r-001-reglamento-sismico.pdf | official | 3 |
| DO-2 | inmobiliario.do on Res. 007-2026 (CDCRD) | https://inmobiliario.do/que-implica-el-nuevo-codigo-de-construccion-que-entrara-en-vigor-en-2027/ | third party | 1 |
| DO-3 | Presidencia news (MIVHED one-year transition; 403 here) | https://presidencia.gob.do/noticias/mivhed-establece-periodo-de-transicion-de-un-ano-para-implementacion-del-nuevo-codigo-de | government news | 2 (not read) |
| PR-1 | ICC press release (PR adopts 2018 codes) | https://www.iccsafe.org/building-safety-journal/press-releases/puerto-rico-adopts-international-codes/ | third party | 1 |
| PR-2 | DDEC RFP 2026-05 | https://docs.pr.gov/files/DDEC/Aviso%20Pu%CC%81blico/RFP-DDEC-OGPe%202026-05%20%20Specialized%20Professional%20Services.pdf | government | 2 (snippet) |
| VE-1 | COVENIN 1756-1:2001 (Funvisis, Wayback; scanned) | http://web.archive.org/web/20120416234321/http://www.funvisis.gob.ve:80/archivos/pdf/libros/covenin1756_2001.pdf | official (not rendered) | 3 (not used for values) |
| VE-2 | OAS/EIRD evaluation of COVENIN 1756-98 (Rev. 2001) | https://www.eird.org/cd/acs/Espanol/EvalCodi/HablaEsp/Sismos/VENEZecs.pdf | handbook | 2 |
| SV-1 | OAS evaluation of El Salvador 1994 norms (IISEE) | https://iisee.kenken.go.jp/worldlist/17_El_Salvador/El_Salvador_Evaluation_of_Seismic_Code_El_Salvador.pdf | handbook | 2 |
| SV-2 | UES thesis on NTDS-97 update | https://oldri.ues.edu.sv/id/eprint/14685/ | university | 2 (snippet) |
| HN-1 | Martínez Reyes & Nungaray 2019, *Informes de la Construcción* | https://informesdelaconstruccion.revistas.csic.es/index.php/informesdelaconstruccion/article/download/5978/7210/13993 | university | 2 |
| HN-2 | CYPE CHOC-08 page | https://info.cype.com/en/new-feature/improved-code-application-choc-08-honduras | third party | 1 |
| NI-1 | RM 01-2007 (leybook copy of La Gaceta) | https://leybook.com/doc/27133/pdf | faithful copy | 2 |
| NI-2 | RM 242-2021 Managua norm (leybook copy) | https://leybook.com/doc/27191/pdf | faithful copy | 2 |
| NI-3 | IISEE Nicaragua tables | https://iisee.kenken.go.jp/net/seismic_design_code/nicaragua/nicaragua-table_figure.htm | handbook | 2 |
| BO-1 | GEM seismic regulations, Bolivia | https://www.globalquakemodel.org/seismic-regulations/bolivia | third party | 1 |
| BO-2 | GBDS-2020 (UAJMS copy) | https://www.uajms.edu.bo/relinter/wp-content/uploads/2020/10/SISMICO_2020.pdf | faithful copy | 2 |
| CU-1 | CYPE NC 46:2017 | https://info.cype.com/es/novedad/implementacion-de-normativa-nc-462017-cuba | third party | 1 |
| CU-2 | UCLV abstract on updating NC 46:2017 | https://convencion.uclv.cu/event/13rd-colloquium-on-structural-analysis-design-and-monitoring-192/track/researches-to-the-cuban-seismic-code-updating-7458 | university | 2 (snippet) |
| UY-1 | FING-UdelaR 2014 report | https://www.fing.edu.uy/sites/default/files/2016/25086/2014-Informe%2001.pdf | university | 2 (snippet) |
| PY-1 | ABC Color 2021 | https://www.abc.com.py/nacionales/2021/07/07/paraguay-no-tiene-una-ley-que-regule-el-mercado-de-la-construccion-y-prevencion-de-riesgos-en-estructuras/ | third party | 1 |

**Checked count: 10 value rows.**
- Ecuador (5): η; soil-C site factors; R = 8; drift limit 0.02; legal instruments AM 0028/0047 with R.O. 319/413 (AM scan 3 + NEC-SE-HM data page 3).
- Costa Rica (4): combinations (including the f1 values); D=L=1 sum 2.8; seismic factor 1.0 CS; SR = 2.
- Guatemala (1): legal instrument CN-14-2026.

Everything else is "to confirm". Most of it comes from a single official text (weight 3) that was read directly but has no second independent source yet.
