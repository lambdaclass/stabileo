# Central America, Caribbean, Ecuador, Venezuela, Bolivia, Southern Cone: second-level audit (29 Nov 2026)

Scope: verify, correct and deepen `docs/codes/planned/central-america-caribbean-andes.md` and the first-pass
report `_auditorias/2026-11/mundo/latam.md`. Values already settled there are repeated only when the status
changes. Downloads: `scratchpad/world2/dl/<cc>_*`. No pirated copies were used.

## Method

- Weights: official text 3, legal gazette or legal database 2, faithful copy 2, university material 2, handbook 2,
  third party 1. Snippets and anything not opened count 0.
- **checked** = independent sources weighing at least 6 agree, with at least one official or legal text among them.
  Otherwise **to confirm (n)**, where n is the weight reached.
- How I counted:
  - Chapters of one code count once (NEC-SE-CG and NEC-SE-DS are one source).
  - A copy of an official text adds nothing beside that text. So the CICP copy of NEC-SE-CG and the Berkeley copy
    of NEC-SE-DS, both counted 2 in the first pass, count 0 here. Several Ecuadorian "checked" rows were recounted
    for this reason.
  - The IISEE copy of CSCR-2010 Rev. 2014 copies a different edition from the free 2010 text, so it counts 2.
  - The CSCR commentary is published by the Editorial Tecnológica (TEC), so it counts as handbook (2), not
    official.
  - A later amending regulation published in La Gaceta counts as legal (2).
  - Theses count 2 each when their authors differ, even at the same university.
- "Render" means I read a rendered page image, not only the text layer.
- Excluded:
  - The UCV/FAU copy of COVENIN-MINDUR 2002-88. Its cover says "Distribución y Venta", so it is a sold standard.
- Blocked from here:
  - agies.org (bot wall), riujap.ujap.edu.ve (connection refused), jurisprudencia.gob.sv (403), ctbto.org (403).
  - Wayback replays of the Costa Rican gazette were truncated at 1 MB.

---

## 1. Ecuador: NEC-15

### In force

| Item | Finding | Sources | Status |
|---|---|---|---|
| Edition | NEC-15 (MIDUVI text dated Dec 2014). Expedited by AM 0028 (19 Aug 2014, R.O. 319, 26 Aug 2014); updated by AM 0047 (15 Dec 2014, R.O. 413, 10 Jan 2015) | AM 0028/0047 scans (official 3); NEC-SE-DS data page, MIT copy (official 3); UPS GT007485 (2026) calls it "vigente desde 2014" (2) | **checked (8)** |
| Host | **New:** the texts are again live and official, now at the Ministerio de Infraestructura y Transporte: mit.gob.ec/norma-ecuatoriana-de-la-construccion, 25 PDFs uploaded to /2026/03/. NEC-SE-CG and NEC-SE-DS are byte-for-byte the Dec 2014 text (same front matter, AM 0028/0047 data page). The MIT page cites DE 705 (2011) and **DE 102 (15 Aug 2025)**, which gave MIT the "rectoría técnica" of the NEC | MIT page, MIT PDFs (official 3) | to confirm (3) for DE 102 |
| NEC 2024 | Not adopted. The MIT page lists only the 2014 chapters; its one update item is a NEC-HS-EE (energy) consultation report of Sep 2026. UPS GT007485 (Guayaquil, 2026) describes "Borrador_DS_1 del 22 de marzo de 2024, publicado por el MIDUVI para consulta pública" as still a draft | MIT page 3; UPS GT007485 2 | to confirm (5) |
| Mandatory basis | COOTAD Disposición General Décimo Quinta (R.O. Supl. 166, 21 Jan 2014), as cited by MIT | MIT page 3 | to confirm (3) |

### Lineage
No change from the first pass. One addition about the **NEC-SE-DS 2024 draft** (UPS GT007485):
- it is a full rewrite on ASCE 7-16 with direct references to ACI 318-19;
- it introduces seismic design categories (CDS) by Z·Fa;
- it replaces ΦP·ΦE with ρ and ASCE-style irregularity rules;
- spectrum: Sa = 2.4·Z·Fa with r = 1.2 (Costa) or 1.0, Tc = 0.45·Fs·Fd/Fa, TL = 2.4·Fd;
- special RC frames: R 8, Ω0 3, Cd 5.5; drift δ = Cd·δe/Ie, limit 1.5% with rigid masonry infill;
- band-beam frames are not allowed as seismic systems.

All of this is a draft: to confirm (2).

### Inputs → process → checks → outputs (NEC-15)
- **Inputs:**
  - Z (zone map and town table);
  - η by region;
  - soil type A–F (Vs30, N, su);
  - I;
  - R by system;
  - ΦP and ΦE irregularity factors;
  - D, L, Lr, S, R loads;
  - wind V ≥ 21 m/s.
- **Process:** Sa(T) spectrum → V = I·Sa(Ta)·W/(R·ΦP·ΦE) → static or modal analysis → combinations.
- **Checks:**
  - ΔM = 0.75·R·ΔE ≤ 0.02 (RC, steel);
  - capacity design;
  - NEC-SE-HM φ factors.
- **Outputs:** member demands, inelastic drift, base shear.

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Combinations | 1.4D; 1.2D+1.6L+0.5max(Lr,S,R); 1.2D+1.6max(Lr,S,R)+max(L,0.5W); 1.2D+1.0W+L+0.5max(Lr,S,R); 1.2D+1.0E+L+0.2S; 0.9D+1.0W; 0.9D+1.0E | NEC-SE-CG §3.4.3 | MIT NEC-SE-CG 3; ESPOL Bustos & Ortiz 2025 2; UPS TTS2229 2 (combo 2) | **checked (7)** |
| D+L at D = L | 2.8 | combo 2 | same | **checked (7)** |
| Footnote misprint | The official text reads "L=0.5 kN/m² si L0<=4.8 kN/m²" under combos 3–5. Exception (b) states the intended rule: the *factor* on L may be 0.5 (except parking and assembly) | §3.4.3 a and b | MIT 3 | record as an erratum |
| Office | 2.40 kN/m² (9.0 kN); corridors above the first floor 4.00; lobbies 4.80 | Tabla 9 | MIT 3; ESPOL 2 | to confirm (5) |
| Dwelling | 2.00 kN/m² (single- and two-family; hotel rooms and multifamily rooms) | Tabla 9 | MIT 3; ESPOL 2 (apartments 2.00) | to confirm (5) |
| Partitions | No partition allowance clause found in NEC-SE-CG | — | MIT 3 (absence) | to confirm |
| Wind | V ≥ 21 m/s (75 km/h) at 10 m; Vb = V·σ (Tabla 5: 1.00 at 10 m, category A). Wind enters the combinations at 1.0 W | §3.2.4 | MIT 3 | to confirm (3) |
| η | 1.80 Costa (except Esmeraldas); 2.48 Sierra, Esmeraldas, Galápagos; 2.60 Oriente | NEC-SE-DS §3.3.1 | MIT 3; TTS2229 2 (2.48); UPS GT007485 2 (1.80) | to confirm (5) per value. First pass "checked (7)" used the Berkeley copy |
| Soil C site factors | Fa 1.4/1.3/1.25/1.23/1.2/1.18; Fd 1.36/1.28/1.19/1.15/1.11/1.06; Fs 0.85/0.94/1.02/1.06/1.11/1.23 | Tablas 3–5 | MIT 3; ESPOL 2 (full rows); TTS2229 (Z = 0.40 column, reproduced through Tc = 0.565) | **checked (7)** for Z = 0.40; to confirm (5) elsewhere |
| Spectrum | Sa = η·Z·Fa up to Tc; ·(Tc/T)^r beyond; Tc = 0.55·Fs·Fd/Fa; r = 1 (1.5 for soil E) | §3.3.1 | MIT 3; UPS GT007485 2 (states η·Z·Fa and 0.55·Fs·Fd/Fa); TTS2229 2 (numbers reproduce) | **checked (7)** |
| R, special RC frames with drop beams | 8 (band-beam frames 5) | Tabla 15 | MIT 3; ESPOL 2; UPS GT007485 2 | **checked (7)** |
| Drift limit | 0.02 (RC, steel, timber) | Tabla 7 | MIT 3; ESPOL 2; TTS2229 2; UPS GT007485 2 | **checked (9)** |
| Drift basis | ΔM = 0.75·R·ΔE | §6.3.9 | MIT 3; UPS GT007485 2 | to confirm (5) |
| Concrete φ | 0.90 tension-controlled; 0.65 compression (0.75 spiral); 0.75 shear and torsion; 0.65 bearing; 0.60 shear where shear strength may be below flexural | NEC-SE-HM Tabla 12 | MIT 3; ESPOL 2 (φ shear 0.75) | to confirm (3); shear 0.75 to confirm (5) |
| Steel | AISC 360-10 (LRFD/ASD), AISC 341-10, AISC 358-10; also cites 341-05 and 358-05 | NEC-SE-AC | MIT 3 | to confirm (3) |

### Common-site spectrum and benchmarks

| Case | Result | Status |
|---|---|---|
| Z = 0.25, Sierra, soil C (η 2.48, Fa 1.3, Fd 1.28, Fs 0.94) | plateau 0.806 g; Tc 0.509 s; Sa(1 s) 0.410 g; TL 3.07 s | inputs checked |
| **Benchmark 1** (TTS2229, Quito, Z 0.40, soil C): Sa(T = 0.731 s) = 0.920 g | 2.48·0.40·1.2 = 1.190 g; Tc 0.565 s; 1.190·0.565/0.731 = 0.920 g | reproduced |
| **Benchmark 2** (UPS GT007485, Guayaquil, Z 0.40, soil D): current plateau 0.864 g, Tc 0.698 s; 2024 draft 1.050 g, Tc 0.548 s | 1.80·0.40·1.20 = 0.864 g; 0.55·1.28·1.19/1.2 = 0.698 s | reproduced (draft values to confirm) |

### Open questions
1. Which instrument, if any, will adopt the 2024 draft now that MIT holds the NEC portfolio.
2. A second source for the office load, ΔM = 0.75·R·ΔE, and η for the Oriente.

### Corrections to the Stabileo page
- "the official site no longer answers": the texts are live at mit.gob.ec (uploaded Mar 2026; DE 102 of 2025 moved the NEC to MIT).
- η and soil-C factors were marked checked on a copy that does not count. η is to confirm (5); the soil-C factors are checked only for the Z = 0.40 column.
- D = L = 2.8 and the combinations: promote to **checked (7)**.
- Add the misprint "L=0.5 kN/m²" in §3.4.3.

---

## 2. Venezuela: COVENIN 1756-1:2019 has replaced 1756-1:2001

### In force

| Item | Finding | Sources | Status |
|---|---|---|---|
| Current seismic code | **COVENIN 1756-1:2019 "Construcciones Sismorresistentes. Parte 1: Requisitos" (2da. Revisión).** Its prologue says it "sustituye totalmente a la Norma Venezolana COVENIN 1756-1:2001". Approved by the Consejo Directivo of FODENORCA on 22 May 2020; public consultation 20 Mar–4 May 2019. Drafted by the IMME-UCV and FUNVISIS group (coordinator O. A. López) | Official text with COVENIN watermark, hosted at comisionpresidencialucv.gob.ve (2024 Wayback capture; live site behind a captcha), official 3; GEM 1; El Diario (11 Aug 2026; Fundación Instituto de Ingeniería note of 10 Oct 2025) 1 | to confirm (5) |
| Gazette for 2019 | Not found. Whether a SENCAMER/FODENORCA resolution in the Gaceta Oficial made it mandatory is unknown | — | open |
| 2001 edition, legal basis | **New:** Resolución No. 0066 of SENCAMER / Ministerio de la Producción y el Comercio (4 Feb 2002), **Gaceta Oficial No. 5.578 Extraordinario, 14 Feb 2002**, approved COVENIN 1756-1:2001 and 1756-2:2001 (Comentarios) "de carácter obligatorio" | FAOLEX copy of the gazette (legal database 2); OAS evaluation "obligatoria por ley" (handbook 2) | to confirm (4) |
| Design standards cited by 2019 | NTF 1753 (concrete), NTF 1618-1 and 1618-2 (steel), COVENIN 5008 (masonry). As a transitory provision: ACI 318 for precast, EN 1998-1, AISI S100/S400, ASCE 7 for isolation and damping | 1756-1:2019 §1.2.2 | official 3 | to confirm (3) |
| Loads and wind | COVENIN-MINDUR 2002-88 and 2003-89, still cited. Not read: the only free copy found is a sold standard | — | open |
| Context | Destructive earthquakes on 24 Jun 2026. The CIV asked on 10 Aug 2026 for a Comisión Nacional Sismorresistente to update the norms | El Diario 1 | — |

### Lineage
- **1756-1:2019:**
  - ASCE 7-style coefficients: R, Ω0 and Cd by system and design level ND1–ND3; Cd replaces 0.8·R.
  - Two-parameter hazard maps (A0 at T = 0, A1 at 1 s, TL; 475 years, reference class BC with Vs30 = 760 m/s).
  - Site factors FA, FV, FD. Importance by return period: A1 2475 years, α 2.0; A2 975, 1.5; B1 689, 1.2; B2 475, 1.0; C 225, 0.7.
  - Its own spectral shape with β = 2.4, q by site class and an inelastic branch through T+.
- **1756-1:2001:**
  - Its own spectral family: Ao·φ·β, T*, p.
  - R by ND level.

### Inputs → process → checks → outputs (2019)
- **Inputs:**
  - A0, A1, TL from maps;
  - site class (A to F) with FA, FV, FD and the topography and bedrock-depth factors;
  - importance group (α);
  - structural type and ND level (R, Ω0, Cd);
  - irregularity FI and redundancy ρ.
- **Process:** elastic A(T) → inelastic Ad(T) = FI·β*·AA/R (with ρ) → static, modal or inelastic analysis.
- **Checks:**
  - ΔT = Cd·Δe;
  - Table 25 drift limits;
  - frequent and extreme earthquake checks;
  - separations.
- **Outputs:** design forces, total drift, separation to boundaries.

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| **2019** elastic spectrum | A = AA up to TA; linear rise to β*·AA at TB; β*·AA to TC; β*·AA·TC/T to TD; ·(TC/TD)·(TD/T)^q beyond. AA = FA·α·A0; AV = FV·α·A1; β = 2.4 (5% damping); β* = max(β, AV/AA); TA = 0.2·TB (0.02 ≤ TA ≤ 0.05 s); TB = 0.25·TC; TC = (1/2.4)·AV/AA; TD = TL·FD/FV; q = 1.5 (A, AB, B), 1.7 (BC, C), 1.9 (CD, D), 2.0 (DE, E) | eqs. 7.1–7.17, Tabla 17 (render) | official 3 | to confirm (3) |
| 2019 inelastic spectrum | Ad = ρ·FI·AA/1.5 for T ≤ TA; ramp to FI·β*·AA/R at T+; FI·β*·AA/R to TC; then as the elastic branches divided by R. T+ = 0.1(R−1) for R < 5, else 0.4, with 0.25·TC ≤ T+ ≤ TC | eqs. 7.18–7.23, Tabla 18 | official 3 | to confirm (3) |
| 2019 RC frames (type I-a) | ND3: R 6, Ω0 3, Cd 4¼. ND2: 4 / 3 / 3¾. ND1: 2 / 3 / 1¾. Steel frames ND3: 6 / 3 / 4¼ | Tabla 15 (render) | official 3 | to confirm (3) |
| 2019 drift | ΔTi = Cd·Δei. Limits for group B2, C: 0.012 (brittle components), **0.018 (ductile components)**, 0.022 (components not susceptible). B1: 0.010 / 0.016 / 0.020. A1, A2: 0.008 / 0.012 / 0.016. Extreme earthquake 2×; frequent earthquake 0.003 / 0.005; masonry 0.002 | §10.2, Tabla 25 (render) | official 3 | to confirm (3) |
| 2001 Ao | zones 1–7: 0.10, 0.15, 0.20, 0.25, 0.30, 0.35, 0.40; zone 0 none | Tabla 4.1 (render) | official FUNVISIS scan 3; OAS 2; UCV theses Zorrilla & Contreras and Kotzer 2+2 (Caracas zone 5 = 0.30) | **checked (9)** for zone 5; to confirm (5) for the table |
| 2001 spectral shapes | S1: T* 0.4, β 2.4, p 1.0. S2: 0.7, 2.6, 1.0. S3: 1.0, 2.8, 1.0. S4: 1.3, 3.0, 0.8. To = 0.25·T*; T+ = 0.4 for R ≥ 5 | Tablas 7.1–7.2 (render) | official 3; OAS 2; Zorrilla & Contreras 2 (β 2.6) | **checked (7)** |
| 2001 R, RC type I ND3 | 6.0 (ND2 4.0, ND1 2.0); steel type I ND3 also 6.0 | Tabla 6.4 (render) | official 3; OAS 2 | to confirm (5) |
| 2001 drift | Δi = 0.8·R·Δei; limits A 0.012/0.016, B1 0.015/0.020, **B2 0.018**/0.024 | §10.1, Tabla 10.1 (render) | official 3; OAS 2; Kotzer 2 (0.8·R, 0.018) | **checked (7)** |
| Combinations (steel, COVENIN 1618-98 §10.3) | 1.4CP; 1.2CP+1.6CV; 1.2CP+1.6CV+0.5CVt; 1.2CP+1.6CVt+0.5CV; 1.2CP+γCV±S; 0.9CP±S | 1618 | Zorrilla & Contreras 2 | to confirm (2); 1753 not read |
| Office load | 250 kgf/m² as used | 2002-88 | Kotzer 2 (industrial floor, same value) | to confirm (2) |

### Common-site spectrum
- **2001, zone 4** (Ao 0.25), dense soil 250–400 m/s, H 15–50 m → S2, φ 0.80, α 1.0:
  - elastic plateau 0.52 g; Sa(1 s) = 0.52·0.7 = 0.364 g;
  - design plateau at R 6 = 0.087.
  - Inputs checked except φ (3).
- **2001 benchmark** (Zorrilla & Contreras, Caracas, steel, R 6, α 1.15, β 2.6, Ao 0.30, φ 0.95): design plateau 1.15·0.95·2.6·0.30/6 = 0.142.
- **2019:** needs A0, A1 and TL from the maps (not tabulated). Formula only.

### Open questions
1. A gazette or other mandatory instrument for 1756-1:2019.
2. Free official texts of NTF 1753, NTF 1618 and COVENIN 2002-88/2003-89.
3. The 2019 site-factor tables (pp. 71–72, not yet transcribed).

### Corrections to the Stabileo page
- "COVENIN 1756-1:2001 (seismic)… A 1756-1:2019 is cited and is probably a draft": **wrong**. 1756-1:2019 was approved on 22 May 2020 and replaces 2001 entirely. Its mandatory gazette is still to find.
- Record the 2001 legal basis: GO 5.578 Ext., 14 Feb 2002 (SENCAMER Res. 0066).
- New profile numbers:
  - ND3 RC frames: R 6, Ω0 3, Cd 4.25.
  - Drift Cd·Δe ≤ 0.018 (B2, ductile components).
- Concrete and steel standards are now NTF 1753 and NTF 1618-1/-2.

---

## 3. Guatemala: AGIES NSE 2024 under NRD-1

### In force: are CONRED's PDFs the approved text?

| Finding | Evidence | Status |
|---|---|---|
| CN-14-2026 Art. 3 approves the NSE "bajo la actualización oficializada por la AGIES en junio de 2025", listing NSE 1, 2, 2.1, 3, 4, 5.1, 5.2, 5.3, 6, 7.1, 7.3, 7.4, 7.5, 7.8, 7.9 and 8, each "EDICIÓN 2024" | CN-14-2026 render (DCA No. 64, 30 Sep 2026, pp. 9–11), official 3; CONRED NRD page 3 | **checked (6)** |
| Art. 4: complementary to local norms. Art. 7: municipalities enforce and set deadlines. Art. 8: national law still applies. Art. 10 repeals Acuerdo 02-2025. Art. 11: in force on approval and the day after publication. **No transition article** | same render | **checked (6)** |
| CONRED's NSE 2 and NSE 7.1 PDFs carry dates of **2 Jun 2025** (NSE 2 ModDate; NSE 7.1 CreationDate, author AGIES), matching "oficializada… junio de 2025" | PDF metadata | supports approval (no weight) |
| The NSE 3 PDF was created **31 Oct 2025** (author "Byron Paiz", MS Word). Its "EDICIÓN BETA" headers and "NSE 3 – 2018 \| Actualización 15/07/2020" footers appear only on 5 front-matter pages (TOC, preface). All 61 body pages read "NSE 3 – 2024". NSE 1 behaves the same way (3 front-matter pages); NSE 2 and NSE 7.1 have no beta header | text layer | finding |
| Conclusion: the body text is the 2024 edition. The "Beta" headers are leftover template on front matter. Whether CONRED's files are identical to AGIES's printed June-2025 edition cannot be verified (agies.org is behind a bot wall) | — | to confirm (3) |
| CONRED's page lists CN-14-2026, 01-2021 and 02-2019 ("Derogado"). Acuerdo 02-2025 is not posted | CONRED page 3 | open |

### Numbers
All were re-read on the CONRED PDFs (official 3). No independent source on the 2024 edition was found. A 2024 Universidad Rural lab manual uses the NSE 2018 edition, so it does not count. All values are therefore to confirm (3).

| Item | Value | Clause |
|---|---|---|
| Combinations | CR1 1.4M; CR2 1.2M+1.6V+0.5(Vt or PL or AR); CR3 1.2M+V+1.6(Vt/PL/AR); CR4 1.2M+V+Svd±Shd; CR5 0.9M−Svd±Shd (1.0M for walls, columns, footings: CR5-a); CR6 1.2M+V±1.3W+0.5(PL or Vt); CR7 0.9M±1.3W | NSE 2 §8.3.2–8.3.4 |
| D+L | 2.8 | CR2 |
| Office | 250 kg/m² (≈ 2.45 kPa); concentrated 800 kg | NSE 2 Tabla 3.7.1-1 |
| Kd | 0.66 ordinary (10%/50 years); 0.80 important (5%/50); 1.00 essential | NSE 2 Tabla 4.5.5 |
| Spectrum | Scd = Kd·Scr; S1d = Kd·S1r; Ts = S1d/Scd; T0 = 0.2·Ts; Sa = Scd(0.4+0.6T/T0) up to T0, Scd to Ts, S1d/T to TL, S1d·TL/T² beyond | NSE 2 §4.5 |
| Anexo A columns | **Resolved (render):** Tabla A-1 has 8 site columns, A, B, BC, C, CD, D, DE, E, each with (Scr, S1r, TL), plus a "Velocidad básica del viento (km/h)" column (100 or 110). The first pass's "6th group = D" is right. The class-E S1r values (2.6–7.6) are larger than class D and look wrong in the official table | NSE 2 Anexo A |
| R, ductile RC frames | R 8, Ωr 3, Cd 5.5 | NSE 3 Tabla 1.6.14-1 |
| Drift | 0.020·hp for buildings in general, categories II and III; 0.015·hp category IV | NSE 3 Tabla 4.3.3 |
| Wind | 1.3·W on service-level wind; basic speed per municipality in Tabla A-1 (100–110 km/h) | NSE 2 CR6–CR7, Anexo A |
| Concrete / steel | ACI 318S-19 and AISC 360-22 / 341-22, with NSE modifications | NSE 7.1, NSE 7.5 |

### Common-site spectrum (Chisec, Alta Verapaz, zone 3, Kd 0.66)

| Site | Scr, S1r, TL | Scd | S1d | Ts | Sa(1 s) |
|---|---|---|---|---|---|
| C | 1.12, 0.37, 3.19 | 0.739 g | 0.244 g | 0.330 s | 0.244 g |
| D | 1.11, 0.65, 3.35 | 0.733 g | 0.429 g | 0.586 s | 0.429 g |

### Corrections to the Stabileo page
- "The PDFs CONRED hosts still read 'Edición Beta'": that holds only for the NSE 1 and NSE 3 front matter; body pages read 2024. NSE 2 and NSE 7.1 are dated June 2025, which matches CN-14-2026 Art. 3.
- Anexo A order is A, B, BC, C, CD, D, DE, E. Flag the class-E S1r values.

---

## 4. Costa Rica: CSCR-2010 (Rev. 2014), plus two CFIA documents published in La Gaceta

### In force

| Item | Finding | Sources | Status |
|---|---|---|---|
| CSCR-2025 | Still not in force. Diario Extra (page metadata 8 Sep 2026, body says 28 Nov 2026): pending approval at the Presidencia, "sin una fecha definida para que entre en vigencia" | Diario Extra 1; CRHoy (first pass) 1; codigosismico.or.cr banner (CFIA approval 24 Nov 2025), first pass 3 | to confirm (5) |
| Wind guidelines | **Correction:** the Alcance 224 / La Gaceta 213 (4 Nov 2021) publication was **voided and republished in Alcance No. 48 to La Gaceta No. 52, 21 Mar 2023**, by CFIA Junta Directiva agreement No. 12, session 34-21/22-G.E. (16 Aug 2022). The title became **"Lineamientos para el diseño por viento de edificaciones en Costa Rica"** | CFIA PDF of the Alcance 48 text (official 3) | to confirm (3) |
| Supplement | **New:** "Especificaciones para Diseño y Construcción de Sistemas de Estructuras Tipo Mixto con Losa Plana (MLP)", a supplement to CSCR 2010 (Rev. 2014). First in Alcance 200 / Gaceta 191 (5 Oct 2021); republished after a CFIA letter JDG-0129-22/23 of 16 Dec 2022 (agreement 54, session 35-21/22). It adds MLP systems to Tablas 4.3, 7.1 and 7.2 | CFIA PDF (legal publication 2) | to confirm (2) |

### Numbers

| Item | Value | Sources | Status |
|---|---|---|---|
| Combinations [6-1]–[6-4] | 1.4CP; 1.2CP+1.6fR·CT+1.6CE; **1.05CP+f1·fR·CT±CS+CE**; 0.95CP±CS+CE | CSCR-2010 3; R14 copy 2 | to confirm (5). First pass "checked (8)" counted the commentary, which does not state them |
| D+L | 2.8 | same | to confirm (5) |
| Office / dwelling | 250 / 200 kg/m² (Tabla 6.1) | CSCR-2010 3; R14 2 | to confirm (5) |
| μ, frame type a (regular, optimal local ductility) | 6.0 (frame b and c 3.0, d 2.0; dual a 4.0) | CSCR 3; R14 2; MLP supplement Tabla 4.3 2 | **checked (7)** |
| SR | 2.0 for frame, dual and wall | CSCR 3; R14 2; Comentarios (TEC) 2 | **checked (7)** |
| α | 0.7 for frame, dual and wall; 1.0 for cantilever, other and one storey | CSCR 3; R14 2; MLP Tabla 7.1 2 | **checked (7)** |
| Drift basis | Δi = α·μ·SR·Δie [7-8] | CSCR 3; R14 2 | to confirm (5) |
| Drift limit, frames | 0.020 (B, D, E); 0.0125 (A, C); dual 0.018; wall 0.010 | CSCR 3; R14 2; MLP Tabla 7.2 2 | **checked (7)** |
| Wind basic speed | Vb = 3-s gust at 10 m, exposure III, TR = 50 years. Zones I 100*, II 100, III 115, IV 125, V 140 km/h (*zone I uses Cr = 3 for strength). San José: zone III. Site-specific Vb ≥ 90 km/h | Lineamientos §3.1, Fig. 3-1 (render) | official 3 | to confirm (3) |
| Wind pressure | qb = 0.005·Vb² kg/m² (Vb in km/h); q(z) = qb·Ce·Cr·Ct·Cd; Cr = [0.36 + 0.10·ln(12·TR)]² | Ec. 3-1, 3-2, Tabla 3-3 (render) | official 3 | to confirm (3) |
| Wind demand levels | TR 10–50 (service), 300, 700, 1700 years by building category (Tabla 2-2) | §2.3 | official 3 | to confirm (3) |
| Wind in combinations | strength via TR, factor 1.0: 1.2CP+1.6CTt+(f1·CTred or 0.5CV); 1.2CP+f1·CTred±CV+0.5CTt; 0.9CP±CV | Ec. 5-2–5-4 | official 3 | to confirm (3) |

Wind example: zone III, TR 700, so Cr = 1.597, about the 1.6 of ASCE 7-05 service-level wind. qb = 0.005·115² = 66.1 kg/m² (0.65 kPa); qb·Cr = 105.6 kg/m².

### Corrections to the Stabileo page
- The wind guidelines' legal reference is Alcance 48 / Gaceta 52 of 21 Mar 2023 (the 2021 publication was voided), under the new title.
- Add the MLP supplement.
- Costa Rica combinations and D = L = 2.8: downgrade to to confirm (5).
- Promote μ = 6, α = 0.7 and the 0.020 drift limit to checked.

---

## 5. Panamá: REP-2021

| Item | Value | Sources | Status |
|---|---|---|---|
| Instrument | JTIA-020-2022 (22 Jun 2022), GO 29594-A (5 Aug 2022); in force 30 Apr 2023 | GO 29594-A 3; **GO 29770-A (27 Apr 2023)**, which restates it, legal 2 | to confirm (5) |
| REP-DSBD-2021 (Annex 1) | Postponed 3 months by **Res. JTIA 017-2023 (19 Apr 2023, GO 29770-A)**, because its external Comité Revisor may restrict powers under DE 257 of 1965. No later act found | GO 29770-A 2 | to confirm (2); status after Jul 2023 open |
| Combinations | ASCE/SEI 7-05 chapter 2 | REP §1.4.1 (render) | 3 |
| Wind factor | W is service-level; ×1.6 in ACI 318-19 §5.3 combinations | REP §8.4 (render) | 3 |
| Partitions | 0.75 kPa minimum where L < 4 kPa (ASCE 7-05 §4.2.2) | REP ch. 2 (render) | 3 |
| Seismic | ASCE 7-05 ch. 11–12, 15, 19–21 with REP maps; Cs ≥ 0.044·SDS·I ≥ 0.01 (0.03 for nonbuilding structures, eq. 15.4-1) | REP §5.2.1 (render) | 3 |
| Concrete / steel | ACI 318-19; AISC 360-10, 341-10, 358-10 | REP ch. 8–9 (render) | 3 |

No 2025–2026 JTIA act on the REP was found among the 2026 resolutions seen (JTIA 014, 017, 018: other subjects).

Correction to the Stabileo page: add JTIA 017-2023 (Annex 1 postponed).

---

## 6. República Dominicana: CDCRD, Resolución 007-2026, and the repeal of R-001

### In force

| Item | Finding | Sources | Status |
|---|---|---|---|
| Resolution | **Res. núm. 007-2026, MIVHED**: "dispone la entrada en vigencia del Código de Construcción de la República Dominicana, aprobado por el CONARTED". Signed by Minister Víctor O. Bisonó Haza. The signature line reads "a los **dieciocho (10)** días del mes de abril… 2026": words and figures disagree, which explains the 10-Apr vs 18/28-Apr reports. It is in force from publication in a national newspaper (Art. 8) | MIVHED PDF (official 3, OCR plus render of p. 13) | to confirm (3) |
| Approval | CONARTED sessions 30 May, 9 Oct, 13 Nov and 16 Dec 2025 (Ley 160-21) | same | to confirm (3) |
| Transition | One year from publication: either regime may be chosen, but not mixed in one project (Arts. 4–5). Files deposited earlier keep their rules | same | to confirm (3) |
| **R-001 repealed** | The VISTOS cite **Decreto núm. 19-26 (12 Jan 2026)**, which repeals Decretos 284-91, 576-06, 577-06, 280-07, 436-07, 677-09, 572-10, 85-11, **201-11 (R-001)**, **50-12 (R-033 concrete)**, 361-15 and 232-17. R-001, R-033 and R-028 (steel) survive only as the transitional regime | same | to confirm (3) |
| Volume I structure | T1 general (new); **T2 Cargas mínimas** (updates R-001 and Boletín 9-80 on wind); T3 supervision (R-004, R-021); T4 soils (R-024); **T5 concrete** (R-033); T6 limited-ductility walls (under development); T7 aluminium (new); T8 masonry (R-027); **T9 steel** (R-028); T10 timber (R-029); T11 glass (new) | Art. 1 table | to confirm (3) |
| Texts | Vol. I Tomo 1 "JULIO 2026" (498 pp., T1–T5, uploaded 2026/08) and Tomo 2 (322 pp., T6–T11) are free on mivhed.gob.do | MIVHED PDFs (official 3) | — |

### Lineage
- CDCRD T2 is ASCE 7-22 in structure: LRFD and ASD combinations, Table 4 live loads equal to ASCE 7-22 in SI, wind by ASCE 7-22 ch. 26–30. It has its own Vult maps, its own 2475-year Ss and S1 maps with two zones (Ss > 0.95 g is zone I), and its own Fa and Fv tables.
- R, Ω0, Cd are close to ASCE but lower for special RC frames: **R 6, Cd 4.25** (ASCE 7: 8 and 5.5).
- T5 is its own text with ACI 318-19 clause references (23 mentions); T9 cites AISC 360-22.

### Numbers (CDCRD; all official 3, to confirm (3))

| Item | Value | Clause |
|---|---|---|
| LRFD combinations | 1.4(D+F); 1.2(D+F)+1.6L+(0.5Lr or 0.5R); 1.2(D+F)+(1.6Lr or 1.6R)+(L+0.5W); 1.2(D+F)+1.0W+L+(0.5Lr or 0.5R); 0.9D+1.0W; 1.2(D+F)+L+(Eh+Ev); 0.9(D+F)+(Eh−Ev); with overstrength EΩh | §2.4.2 |
| D+L | 2.8 | combo 2 |
| Office / dwelling | 2.40 kN/m² (8.90 kN); corridors above the first floor 3.83; residential "todas las demás áreas" 1.92 | Tabla 4 (render) |
| Partitions | movable partitions in offices: dead load ≥ 0.74 kN/m²; partitions over 1.80 m high designed for ≥ 0.24 kN/m² out of plane | §2.6.7, §2.7.10 |
| Wind | ASCE 7-22 ch. 26–30; Vult (mph, 10 m, exposure C) from maps: 700 years (risk I–II), 1700 years (III–IV); Vasd = √0.6·Vult; 1.0W in LRFD | §2.8.2–2.8.4 |
| Spectrum | Sa = SDS(0.4+0.6T/T0) up to T0; SDS to Ts; SD1/T beyond; T0 = 0.2·SD1/SDS; Ts = SD1/SDS; SDS = ⅔·SMS, SD1 = ⅔·SM1; near-fault variant without the ramp | §2.9.4.5 (render) |
| Fa (Ss 0.50…≥0.90) | C 1.20/1.20/1.10/1.00/1.00; D 1.30/1.30/1.20/1.20/1.20 | Tabla 7 |
| Fv (S1 0.20…≥0.50) | C 1.60/1.50/1.40/1.30; D 2.00/1.80/1.60/1.50 | Tabla 8 |
| Special RC frames | R 6, Ω0 3, Cd 4.25, no height limit in CDS C–F; intermediate 4.5 / 3 / 4 (C only); special RC walls 4.5 / 2.5 / 4.5 | Tabla 11 (render) |
| Drift | Δa: structures of 4 storeys or fewer with accommodating partitions 0.020 / 0.016 / 0.010·hsx for risk I-II / III / IV; **all other structures 0.016 / 0.010 / 0.008·hsx**; cantilever masonry walls 0.007; limited-ductility walls 0.005. Divided by ρ for moment frames in CDS D–F | Tabla 19, §2.10.11 |

Example with illustrative inputs (the maps are not tabulated): site D, Ss = 0.90, S1 = 0.40 → Fa 1.20, Fv 1.60. Assuming SMS = Fa·Ss (that equation was not read): SDS 0.72 g, SD1 0.427 g, Ts 0.59 s, Sa(1 s) 0.427 g.

**R-001** (transitional regime): drift 0.008·h on Cd-amplified displacements (Arts. 64, 71, 72). Art. 74 allows 0.016·h when non-structural elements are detached; 0.005·h for type D systems. Read on the text layer of the MOPC PDF, which is marked "PROHIBIDA LA VENTA" (official 3). The value is to confirm (3) but no longer suspect.

### Corrections to the Stabileo page
- "R-001… Decreto 201-11" in force: the decree was **repealed by Decreto 19-26 (12 Jan 2026)**. R-001 is now only the optional transitional regime.
- "text and reference standards were not found": the CDCRD is free at mivhed.gob.do. Profile it on ASCE 7-22 with R 6 / Cd 4.25 for SMRF, drift 0.016·hsx, ACI 318-19 and AISC 360-22.
- Resolution date: the document itself is inconsistent ("dieciocho (10)").

---

## 7. Puerto Rico

| Item | Finding | Sources | Status |
|---|---|---|---|
| Code in force | Puerto Rico Building Code 2018 (2018 I-codes; IBC 2018 → ASCE 7-16, ACI 318-14, AISC 360-16) | DDEC/OGPe RFP 2026-05 answers (government 2): ICC codes "adopted in Puerto Rico (2018 editions) and to be evaluated for update to the 2024 editions" | to confirm (2) |
| 2024 update | Under evaluation. The contract was to be awarded in late March 2026 with about a 7-month performance window. The contractor drafts only administrative and special amendments; a code committee decides content | same | to confirm (2) |

No 2024-based code is in force. The numbers are inherited from ASCE 7-16 and were not re-read.

---

## 8. Bolivia, Uruguay, Paraguay, Cuba, Honduras, El Salvador, Nicaragua

| Country | New this pass | Status |
|---|---|---|
| Bolivia | No official NBDS-2023 PDF found; the CTBTO news page returned 403. A USFX paper (Ingenium, Nov 2024; university 2) designs to "NBDS2023", which confirms use. GBDS-2020, re-read on the UAJMS copy (2): RC special moment frames R0 7, Cd0 5.5; steel special moment frames R0 8, Cd0 5.5; §6.6 "Analogía con ASCE/SEI 7-16" | NBDS-2023 instrument (RM 271, 27 Nov 2023) to confirm (3: GEM 1 + USFX 2); GBDS values to confirm (2) |
| Uruguay | Nothing new. UNIT 33:91 and UNIT 50:84 appear as references in public tenders (search only) | unchanged |
| Paraguay, Cuba | Not re-researched | unchanged |
| Honduras | No adopting instrument or newer code found in 2026 searches | unchanged |
| El Salvador | Decreto 105: jurisprudencia.gob.sv refuses downloads (403). An OPAMSS document (search snippet) gives its date as 23 Oct 1996. A 2026/09 decree file stays unreadable | open |
| Nicaragua | Not re-researched | unchanged |

---

## Cross-country table (29 Nov 2026)

| Country | Code in force | D+L at D = L | Office live | Partitions | Ductile RC frame | Drift (basis) | Wind basis | Concrete / steel |
|---|---|---|---|---|---|---|---|---|
| Ecuador | NEC-15 (AM 0028/0047) | **2.8 checked** | 2.40 kN/m² (5) | none found | **R 8 checked** | **0.02 checked**; 0.75·R·Δe (5) | V ≥ 21 m/s ×σ, 1.0W (3) | ACI 318 "latest" (ch. 21 numbering); AISC 360-10 |
| Venezuela | **COVENIN 1756-1:2019** (FODENORCA 22 May 2020) | 2.8 via 1618 (2) | 250 kgf/m² (2) | — | 2019: R 6, Ω0 3, Cd 4.25 (3); 2001: R 6 (5) | 2019: Cd·Δe ≤ 0.018 (3); 2001: 0.8R·Δe ≤ 0.018 **checked** | COVENIN 2003-89 (not read) | NTF 1753, NTF 1618 |
| Guatemala | NSE 2024 (CN-14-2026) | 2.8 (3) | 250 kg/m² (3) | — | R 8, Ω 3, Cd 5.5 (3) | 0.020·hp, Cd·Δe (3) | service ×1.3; 100–110 km/h by municipality (3) | ACI 318S-19; AISC 360-22 |
| Costa Rica | CSCR-2010 r2014; wind Lineamientos (Alcance 48, 2023) | 2.8 (5) | 250 kg/m² (5) | — | μ 6, SR 2 **checked** | 0.020, α·μ·SR·Δe; limit **checked** | 3-s gust 50 years ×Cr(TR), 1.0W (3) | ACI 318-08; AISC 360-10 |
| Panamá | REP-2021 (ASCE 7-05) | via ASCE 7-05 ch. 2 (factors not read) | via ASCE 7-05 (not read) | 0.75 kPa if L < 4 kPa (3) | via ASCE 7-05 (not read) | via ASCE 7-05 (not read) | service ×1.6 (3) | ACI 318-19; AISC 360-10 |
| Rep. Dominicana | **CDCRD** (Res. 007-2026); R-001 transitional to about Apr 2027 | 2.8 (3) | 2.40 kN/m² (3) | 0.74 kN/m² (3) | **R 6, Cd 4.25** (3) | 0.016·hsx (3); R-001 0.008·h | ASCE 7-22, Vult 700/1700 years, 1.0W (3) | ACI 318-19 refs; AISC 360-22 |
| Puerto Rico | PRBC 2018 | via ASCE 7-16 (not read) | via ASCE 7-16 (not read) | via ASCE 7-16 (not read) | via ASCE 7-16 (not read) | via ASCE 7-16 (not read) | ASCE 7-16 | ACI 318-14; AISC 360-16 |

### Common-site spectra (about 0.25–0.30 g)

| Case | Plateau | Sa(1 s) | Status |
|---|---|---|---|
| Ecuador, Z 0.25, Sierra, soil C | 0.806 g | 0.410 g | inputs checked |
| Venezuela 2001, zone 4, S2 | 0.52 g | 0.364 g | mostly checked |
| Guatemala, Chisec, class C / D | 0.739 / 0.733 g | 0.244 / 0.429 g | to confirm (3) |
| Costa Rica, zone III, S2, elastic | 0.825 g | 0.450 g | to confirm (5) |
| Rep. Dominicana CDCRD, illustrative Ss 0.90, S1 0.40, site D | 0.72 g | 0.427 g | illustrative |

---

## Coverage summary

### Promoted to checked
- **Ecuador:** combinations and D+L 2.8 (7); spectrum form (7); R 8 (7); drift 0.02 (9); legal instruments (8); soil-C factors for Z = 0.40 (7).
- **Venezuela 2001:** spectral shapes (7); 0.8R and drift limits (7); Ao for zone 5 (9).
- **Costa Rica:** μ 6, SR 2, α 0.7, drift 0.020 (7 each).
- **Guatemala:** CN-14-2026 Art. 3, the absence of a transition, and the repeal (6).

### Downgraded
- **Ecuador:** η (5) and soil-C factors except Z = 0.40 (5). The first pass counted a copy of the official text.
- **Costa Rica:** combinations and D+L (5). The commentary does not state them.

### New facts not in the first pass
1. Venezuela: COVENIN 1756-1:2019 replaces 2001; GO 5.578 Ext. (2002) is the 2001 instrument.
2. República Dominicana:
   - Decreto 19-26 repealed R-001, R-033 and R-028;
   - the CDCRD text is free;
   - CDCRD numbers (R 6 / Cd 4.25, drift 0.016·hsx, ASCE 7-22 base);
   - the resolution date is internally inconsistent.
3. Ecuador:
   - NEC hosted again at mit.gob.ec (DE 102 of 2025);
   - the NEC-SE-DS 2024 draft is still in consultation in 2026;
   - two reproducible benchmarks;
   - the "L=0.5 kN/m²" misprint.
4. Costa Rica:
   - wind guidelines republished in Alcance 48 (2023) under a new title, with numbers read on renders;
   - MLP supplement.
5. Guatemala:
   - the "Beta" headers are confined to front matter;
   - file dates match the June-2025 oficialización;
   - Anexo A column order resolved; the class-E S1r anomaly flagged.
6. Panamá: JTIA 017-2023 (REP-DSBD postponed).
7. Puerto Rico: the 2024 update was only in contracting in March 2026.

### Still to confirm
- Everything else listed with a weight below 6. Most of it comes from a single official text: Guatemala, Panamá, República Dominicana CDCRD, Venezuela 2019, Costa Rica wind.
- Not reached:
  - Bolivia NBDS-2023 text;
  - El Salvador Decreto 105 text;
  - Venezuelan concrete, steel, loads and wind standards;
  - Cuba, Paraguay, Nicaragua (no new work).

## Sources opened in this pass

| ID | Source | Type | Weight |
|---|---|---|---|
| EC-M | mit.gob.ec NEC page and PDFs (NEC-SE-CG, -DS, -HM, -AC; /2026/03/) | official | 3 |
| EC-AM | AM 0028 / AM 0047 renders (first-pass downloads, re-OCR'd) | official/legal | 3 |
| EC-U1 | ESPOL, Bustos & Ortiz 2025, INGE-2895 (dspace.espol.edu.ec …/67973/…) | university | 2 |
| EC-U2 | UPS Guayaquil GT007485, 2026 (dspace.ups.edu.ec …/33796/…) | university | 2 |
| EC-U3 | UPS Quito TTS2229 (re-opened) | university | 2 |
| VE-O1 | COVENIN 1756-1:2001, FUNVISIS scan, rendered pp. 15, 21, 29, 34–35, 57–58 | official | 3 |
| VE-O2 | COVENIN 1756-1:2019, comisionpresidencialucv.gob.ve/wp-content/uploads/2024/01/Normas.pdf (Wayback 20240307) | official | 3 |
| VE-L | Gaceta Oficial 5.578 Ext., 14 Feb 2002 (faolex.fao.org/docs/pdf/ven192714.pdf) | legal database | 2 |
| VE-H | OAS/EIRD evaluation of 1756-98 r2001 (re-opened) | handbook | 2 |
| VE-U1 | UCV TEG, Zorrilla & Contreras (saber.ucv.ve …/11246/…) | university | 2 |
| VE-U2 | UCV TEG, Kotzer 2011 (saber.ucv.ve …/11747/…) | university | 2 |
| VE-P | GEM Venezuela page; El Diario 11 Aug 2026 | third party | 1 each |
| GT-1 | CN-14-2026, DCA No. 64 (re-rendered pp. 1–3) | official/legal | 3 |
| GT-2 | conred.gob.gt/nrd page | official | 3 |
| GT-3 | NSE 1, 2, 3, 7.1 2024 PDFs and metadata (re-opened); Anexo A render | official | 3 |
| CR-1 | CSCR-2010 (re-opened) | official | 3 |
| CR-2 | CSCR-2010 R14, IISEE copy (re-opened) | faithful copy | 2 |
| CR-3 | Comentarios CSCR-2010 (Editorial Tecnológica de CR, 2007/2013) | handbook | 2 |
| CR-4 | CFIA "Lineamientos para el diseño por viento…", Alcance 48 / Gaceta 52, 21 Mar 2023 (cfia.or.cr …/lineamientos-tecnicos-…-viento-….pdf) | official | 3 |
| CR-5 | CFIA MLP supplement to CSCR (cfia.or.cr …/suplemento-codigo-sismico.pdf) | legal publication | 2 |
| CR-6 | Diario Extra, "Atrasan aprobación de nuevo Código Sísmico" | third party | 1 |
| PA-1 | GO 29594-A with REP-2021 (first-pass renders, re-OCR'd) | official/legal | 3 |
| PA-2 | GO 29770-A, Res. JTIA 017-2023 (doyc.mupa.gob.pa/wp-content/uploads/2023/04/98178.pdf) | legal | 2 |
| DO-1 | MIVHED Res. 007-2026 (mivhed.gob.do/wp-content/uploads/2026/04/MIVHED-Resolucion_No_007-2026.pdf) | official | 3 |
| DO-2 | CDCRD Vol. I Tomo 1 (…/2026/08/TOMO-1-VOLUMEN-1-JULIO-2026.pdf) and Tomo 2 | official | 3 |
| DO-3 | R-001 MOPC PDF (re-opened) | official | 3 |
| PR-1 | DDEC/OGPe RFP 2026-05 answers (docs.pr.gov) | government | 2 |
| BO-1 | USFX Ingenium Nov 2024 (revistas.usfx.bo …/1908/…) | university | 2 |
| BO-2 | GBDS-2020 UAJMS copy (re-opened) | faithful copy | 2 |
| — | Excluded: UCV/FAU copy of COVENIN-MINDUR 2002-88 (sold standard) | — | 0 |
