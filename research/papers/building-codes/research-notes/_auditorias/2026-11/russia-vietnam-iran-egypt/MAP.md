# Russia, Central Asia, Vietnam, Iran and Egypt: map of the building codes

Audit of 2026-11-29, following `docs/codes/METHOD.md` of the stabileo-code-audit worktree (steps 1 to 3:
find, evaluate, analyse against the mother; step 4 started). Nothing here is implemented in Stabileo, so
every code below is **not yet** in the "What Stabileo implements" sense.

How to read the status marks:
- **read**: the value was read in the official or legal text cited (one source);
- **cross-read**: read in two independent sources (for example SP 63 and its Vietnamese transcription TCVN 5574);
- **to confirm**: from a secondary source, a draft, an older edition or memory of the code. It must not be
  encoded as `checked` until the official text is read;
- clause numbers are those of the edition named. Values are short numbers only; no text is reproduced.

Units: kPa = kN/m²; 1 daN/m² = 0.01 kPa; 1 m/s² = 0.102 g; MSK-64 intensity in "balls" (баллы).

**Three traps apply to the whole family:**
1. **Russian-lineage codes are not load-factor-and-φ codes.** They are limit-state codes with *two* sets of
   factors: load reliability factors γf on normative loads, and material reliability factors that turn
   normative resistances into *design resistances* (Rb = Rbn/γb, Rs = Rsn/γs), plus *working-condition
   factors* (γbi, γc, mtr) that multiply resistances. A Stabileo profile for SP 63, TCVN 5574 or SP 16 is a
   table of design resistances plus multipliers, not a φ table.
2. **Concrete class B is a 150 mm cube at 95 % characteristic.** B25 ≈ C20/25 (cylinder 20 MPa). The design
   resistance Rb is a *prism* (axial) value already divided by γb = 1.3 (B25: Rbn 18.5, Rb 14.5 MPa). The same
   cube trap holds in Egypt (fcu, 150 mm cube) and partly in Iran (Topic 9 uses cylinder f′c).
3. **Seismic codes of this family are not R-codes either.** SP 14 multiplies an elastic force by an
   allowed-damage factor K1 (0.12 to 1.0), so 1/K1 ≈ 2.5 to 4 plays the role of R; Kazakhstan uses q; Vietnam
   and Egypt use the EN 1998 q/R; Iran's 5th edition of Standard 2800 has moved to an ASCE 7 type spectrum
   with Ru, Ω0, Cd.

**Sanctions (doc 15 §6, not legal advice).** This is a documentation task: nothing was bought or contracted.
Russian and Iranian sources were read from free public copies only. The doc 15 note stands: before promoting
Stabileo in Russia or Iran, a trade lawyer is consulted; Russian-language SP profiles are also useful for
Central Asia, and Iran stays last in the order.

---

## 0. What is in force on 2026-11-29, and what changed in 2024–2026

| Country | Code (role) | In force today | Legal instrument | Pending or recent |
|---|---|---|---|---|
| Russia | GOST 27751-2014 (reliability, basis) | Yes, with Amendment 1 from 2023-02-01 | Interstate standard (Russia, Kyrgyzstan and others); Rosstandart order 1974-st of 2014-12-11, in force 2015-07-01 (**read**). Amendment 1: MGS protocol 156-P of 2022-11-22, Rosstandart order 1571-st, in force 2023-02-01 (cross-read in listings) | A correction (поправка) dated 2026-04-20 is listed on stroyinf (**to confirm** content) |
| Russia | SP 20.13330.2016 (loads) | Yes | Minstroy order 891/pr of 2016-12-03, in force 2017-06-04; Amendments 1 (402/pr, 2018-07-05), 2 (49/pr, 2019-01-28), 3 (897/pr, 2020-12-30; several clauses from 2021-07-01) (**read** in the consolidated text), 4 (430/pr, 2022-05-30) (**read**, order only) | Amendment 6 draft (2024: a typo in D.1.8 and two Moscow wind STU); a **new SP pair "Loads and actions. Basic provisions" and "… Design rules"** was in public draft 2025-08-28 to 10-25 (TsNIISK); Amendment 5 not found |
| Russia | SP 14.13330.2018 (seismic) | Yes, **base 2018 text with the OSR-2015 maps** | Minstroy order 309/pr of 2018-05-24, in force 2018-11-25 (**read**) | Amendment 1 (order 886/pr of 2019-12-26) brought the **OSR-2016** maps and was **cancelled in March 2021**; OSR-2015 applies again (cross-read: normacs news 2021-03-15 and an expert answer). Drafts of Amendments 2 (2020–21), 3 (2022), 4 (2023) and 5 (comment until 2026-10-06) were found; their adoption is **to confirm** |
| Russia | SP 63.13330.2018 (concrete) | Yes | Minstroy order 832/pr of 2018-12-19, in force 2019-06-20; Amendments 1 (717/pr, 2019-11-22) and 2 (consolidated 2021-12-20) (**read**) | Later amendments **to confirm** |
| Russia | SP 16.13330.2017 (steel) | Yes | Minstroy order 126/pr of 2017-02-27; consolidated to Amendment 4 (946/pr, 2021-12-15) (**read**); Amendment 5 approved 2023 (cross-read in two listings) | — |
| Russia | Mandatory lists | — | Government decree 985 of 2020-07-04 (the four SPs above are listed); decree 815 of 2021-05-28 (as amended 2022-05-20) lists mandatory parts; GOST 27751 is listed **without** Amendment 1 (expert answer, **to confirm** whether a newer list exists) | — |
| Kazakhstan | SP RK 2.03-30-2017* (seismic) | Yes, with amendments | Order 312-NK of 2017-12-20 (date of entry 2017-12-20), replaced SNiP RK 2.03-30-2006 (**read**, KazNIISA copy marked "изм86") | A parallel Eurocode track (SP RK EN 1990–1998 with national annexes) exists since the mid-2010s; which track a project uses is a project choice (**to confirm** the current rule) |
| Uzbekistan | ShNK (KMK) 2.01.03-19 (seismic) | Yes | Ministry of Construction list (**read**, listing); KMK 2.01.03-96 superseded | Presidential decree UP-144 of 2022-05-30 (seismic safety concept to 2025) |
| Kyrgyzstan | SN KR 20-02:2024 (seismic) | Yes (**to confirm**) | Ministry of Construction; SN KR 20-02:2018* with order 42-npa of 2021-02-17 preceded it | Amendments to 20-02:2024 under discussion (October 2026 press) |
| Vietnam | TCVN 2737:2023 (loads) | Yes | MOST decision 1341/QĐ-BKHCN of 2023, effective 2023-06-29 (secondary, **to confirm**); replaces TCVN 2737:1995; its clause 11 and Annex G replace Annex M of TCVN 5574:2018 (**read**) | — |
| Vietnam | TCVN 9386-1:2025 and 9386-5:2025 (seismic) | Published; replace TCVN 9386:2012 (**cross-read**) | MOST decision 4647/QĐ-BKHCN of 2025-12-31 (listing; **to confirm**). Part 1 is based on BS EN 1998-1:2004 (2022 draft, secondary); Part 5 on BS EN 1998-5:2004 | One legal database gives an effective date of 2026-11-29 for 9386-5 (**to confirm**) |
| Vietnam | TCVN 5574:2018 (concrete) | Yes | MOST decision (number **to confirm**); replaces TCVN 5574:2012; "built on SP 63.13330.2012 and its 2016 amendments" (foreword, **read**) | — |
| Vietnam | QCVN 02:2022/BXD (natural data: wind, seismic) | Yes, mandatory | Circular 02/2022/TT-BXD, effective 2023-03-26 (secondary, cross-read); replaces QCVN 02:2009/BXD | Amendment 01:202x draft (2026) updates administrative names after the 2025 merger of units |
| Iran | Standard 2800, **5th edition** (seismic) | **Yes for new public-funded contracts from 1 Tir 1405 (2026-06-22)** | Plan and Budget Organization circular 1405/49981 of 13 Ordibehesht 1405 (2026-05-03), replacing the 4th-edition circular 98/60544 of 22 Dey 1398 (2020-01-12) (**read**, ISSS notice). Publisher BHRC, publication Z-1166, first print Farvardin 1405, ISBN 978-600-113-581-1 (**read**) | Use of the 4th edition (2014/2015) for private permits during transition **to confirm** |
| Iran | National Building Regulations Topic 6 (loads), Topic 9 (concrete), Topic 10 (steel) | Topic 6: 1398 (2019) edition; Topic 9: 1399 (2020) 5th edition, errata of 1399-12-26 (**read**, errata); Topic 10: 1401 (**to confirm**) | Ministry of Roads and Urban Development, Office of National Building Regulations | — |
| Egypt | ECP 201 (loads) | Yes, "2012" edition | Ministerial decree 431 of 2011, published 2011-04-29, effective 2011-10-30 (secondary listing, **to confirm**) | HBRC is studying a revision (press, 2025); no new edition found |
| Egypt | ECP 203-2020 (concrete) | Yes | Ministerial decree 612 of 2020 (application); decree 550 of 2024 (2024-06-12) adopts the **English version**, Official Gazette 2024-07-31 (**read**, secondary transcription of the decree) | No ECP 203-2025 found (one GitHub note cites "2025", unconfirmed) |
| Egypt | ECP 205 (steel) | ECP 205-2001 (ASD) and ECP-LRFD 2008 (**to confirm** both) | Ministerial decrees (**to confirm**) | — |

Four traps follow from the table:
1. **Russia, seismic maps:** an implementer who reads "SP 14.13330.2018 with Amendment 1" in an old database
   gets the OSR-2016 maps, which were cancelled. Encode the base 2018 text with OSR-2015 (A, B, C), and keep an
   `amendments` field so that Amendments 2+ can be added when their adoption is confirmed.
2. **Iran, two seismic codes at once:** the 5th edition of Standard 2800 is a different method (ASCE 7 type
   two-parameter spectrum with Ss, S1, Fs, F1, SDC 1–3, Ru/Ω0/Cd). The 4th edition (A·B·I/Ru with B1·N)
   remains relevant for projects started under it. Two profiles; the project picks.
3. **Vietnam, a split lineage:** loads (TCVN 2737) and concrete (TCVN 5574) are Russian; seismic (TCVN 9386)
   is EN 1998. TCVN 2737:2023 has also moved its wind to a 3 s gust with an ASCE-type height factor. A
   Vietnamese project therefore combines a Russian-style ULS (γf on loads, Rb/Rs on materials) with an EN-style
   seismic action — Stabileo's role model handles this, but the seismic combination must come from TCVN 9386
   (TCVN 2737 §6.3 defers to it).
4. **Egypt, the English text:** ECP 203-2020 is officially in Arabic; the English version became official
   only with decree 550 of 2024. Older "English ECP 203" copies are unofficial 2007 translations.

---

## 1. Russia

Russia has its own lineage (SNiP → SP "актуализированная редакция"). All five documents are "codes of
practice" (СП) of the Ministry of Construction (Минстрой), registered by Rosstandart, plus one interstate GOST.
They are free to read in the Kodeks/ConsultantPlus/Garant legal databases; docs.cntd.ru (Kodeks) refused
connections from this audit's network, so the texts were read in ConsultantPlus exports (RTF, edition dates
printed inside) and in the IISEE World List copy of SP 14. A Russian-language interface is in progress (doc 15
§5.1), and the same SPs serve much of Central Asia.

### 1.1 GOST 27751-2014, reliability of structures and foundations (basis of design)

| | |
|---|---|
| Issuer | Interstate (MGS); in Russia Rosstandart order 1974-st of 2014-12-11, in force 2015-07-01 (**read**) |
| Mother | EN 1990:2002 (NEQ) and ISO 2394:1998 (foreword, **read**) |
| Amendments | Amendment 1 in force 2023-02-01 (class KS-1/2/3 assignment wording); correction listed 2026-04-20 (**to confirm**) |
| Access | Free: meganorm / stroyinf legal databases (**read**) |

- Consequence classes KS-3 (higher), KS-2 (normal), KS-1 (lower) (§3.1). **Minimum γn (Table 2): 1.1, 1.0,
  0.8**; γn ≥ **1.2** for buildings over **250 m** or spans over **120 m** without intermediate supports
  (note to Table 2, **read**). γn multiplies load effects (or divides resistance) on top of γf.
- Two limit-state groups (ultimate, serviceability) and design situations (persistent, transient, accidental,
  seismic) as EN 1990.

### 1.2 SP 20.13330.2016, loads and actions (update of SNiP 2.01.07-85*)

| | |
|---|---|
| Issuer | Minstroy; developer TsNIISK named after Kucherenko (NIC Stroitelstvo) with the Voeikov Main Geophysical Observatory |
| Edition | 2016, in force 2017-06-04; Amendments 1–3 read in the ConsultantPlus text "ред. от 30.12.2020"; Amendment 4 (2022) not read |
| Mother | Own (SNiP 2.01.07-85*); partial harmonisation with EN in wind and snow |
| Access | Free legal databases; ConsultantPlus RTF on a public documentation site (**read**) |

**Classification and combinations (§5, §6, read)**
- Loads are permanent Pd, long-term Pl, short-term Pt and special Ps (§5.1). Floor live loads are
  short-term at their full value; a **reduced value = 0.35 × full** is the long-term part (§8.2.3 via
  Table 8.3 and Annex D; the 0.35 also appears in deflection loadings, Table D.1).
- **Basic combination** Cm = Pd + Σψl·Pl + Σψt·Pt with *design* values (normative × γf) (eq. 6.1):
  ψl1 = 1.0, other long-term 0.95 (eq. 6.3); **ψt1 = 1.0, ψt2 = 0.9, others 0.7** (eq. 6.4).
- **Special combination** Cs = Cm + Ps (eq. 6.2) with short-term ψt1 = 0.5 and others (value in a formula
  image; TCVN 2737 transcribes 0.3, **cross-read in TCVN, to confirm in SP 20**). The seismic special
  combination is replaced by SP 14 Table 5.1.
- **Live load reduction by tributary area** (§6.7, 6.8): φ1 = 0.4 + 0.6/√(A/A1), A1 = 9 m² (dwellings,
  offices); φ2 = 0.5 + 0.5/√(A/A2), A2 = 36 m² (assembly, retail); by number of floors n:
  φ3 = 0.4 + (φ1 − 0.4)/√n, φ4 = 0.5 + (φ2 − 0.5)/√n (eqs. 6.6–6.9, **read**; same in TCVN 2737 eqs. 3–6).

**Load factors γf (read)**
- Dead (Table 7.1): steel **1.05**; concrete > 1600 kg/m³, reinforced concrete, masonry, timber **1.1**;
  light concrete, insulation, screeds: factory **1.2**, site **1.3**; soil 1.1 / 1.15; **0.9** where
  favourable (§7.3, TCVN 2737 §7.3).
- **Uniform live loads: γf = 1.3 below 2.0 kPa, 1.2 at 2.0 kPa and above** (read; the clause number, in §8.2
  after Table 8.3, is to confirm).
- Snow **1.4** (§10.12); wind **1.4** (§11.1.12, **to confirm** clause number).

**Imposed loads (Table 8.3, normative, "not less than", read)**

| Use | kPa |
|---|---|
| Apartments, dormitories, hotel rooms, hospital wards (item 1) | **1.5** |
| Offices, administrative and technical staff rooms, classrooms (item 2) | **2.0** |
| Medical offices, labs, computer rooms, technical floors under 75 m (item 3) | 2.0 |
| Dining halls (4b) | 3.0 |
| Assembly, sport, fitness (4c); retail and exhibition (4d) | 4.0 |
| Stages (6) | 5.0 |
| Stands: fixed seats 4.0; standing 5.0 | |
| Attics 0.7; roofs: crowds 4.0, recreation 1.5, others 0.7 | |
| Balconies: 4.0 on a 0.8 m strip along the parapet, 2.0 elsewhere | |
| Lobbies, corridors, stairs serving items 1 / 2–3 / 4–6 | 3.0 / 4.0 / 5.0 |
| **Movable partitions** (§8.2.2) | by layout, **≥ 0.5** |

Note 5 to Table 8.3: dance halls, stages, stands need a 2 Hz dynamic load of 1.7 kPa amplitude.

**Snow and wind (read)**
- S0 = ce·ct·μ·Sg (eq. 10.1); Sg by zone I–VIII: **0.5, 1.0, 1.5, 2.0, 2.5, 3.0, 3.5, 4.0 kPa** (Table 10.1);
  site data: Sg = Sg,50/1.4 (50-year water-equivalent maximum).
- w0 by zone Ia–VII: **0.17, 0.23, 0.30, 0.38, 0.48, 0.60, 0.73, 0.85 kPa** (Table 11.1); from site data
  **w0 = 0.43·v50²** Pa, v50 a **10-minute** mean at 10 m, **50-year** (eq. 11.3). Mean component
  wm = w0·k(ze)·c (eq. 11.2) plus a pulsation component (dynamic, by natural frequency).

**Serviceability (Annex D and Annex L, read)**
- Vertical deflection, aesthetic (Table D.1 item 2a): l ≤ 1 m l/120; 3 m l/150; 6 m l/200; 24 m l/250;
  ≥ 36 m l/300, under permanent + long-term + 0.35 × Table 8.3 + 0.5 × snow.
- Horizontal displacement under wind (Table L.2, added by Amendment 3; the older D.2.4.1 was deleted
  from 2021-07-01): **whole multi-storey building h/500**; one storey hs/500 with rigidly attached brick or RC
  panel walls, **hs/700** with stone or ceramic cladding, **hs/300** with flexible attachment (**read**; the
  annex letter **to confirm** against the official print).

**Against ASCE 7 and EN 1990/1991:** own lineage. Lower live loads (offices 2.0 against 2.39 / 3.0), a
mean-wind basis like EN but 50-year with γf 1.4, combination ψ applied to *design* values (EN applies ψ to
characteristic values times γQ).

### 1.3 SP 14.13330.2018, construction in seismic regions (update of SNiP II-7-81*)

| | |
|---|---|
| Issuer | Minstroy; developer TsNIISK (NIC Stroitelstvo) |
| Instrument | Order 309/pr of 2018-05-24, in force 2018-11-25 (**read**) |
| Mother | Own (SNiP II-7-81*); the seismic-isolation clauses (§6.17) borrow EN 1998 drift and regularity rules |
| Access | **University-hosted copy of the official text**: IISEE World List (Japan) PDF (**read**, base text). Free legal databases also carry it |
| Maps | **OSR-2015** A, B, C: 10 %, 5 %, 1 % in 50 years (500, 1000, 5000-year mean intervals), MSK-64 intensity for average soil (§4.3, Annex A, **read**). OSR-2016 was brought by Amendment 1 and cancelled (§0) |

**Inputs (read)**
- Map choice (§4.3): map **A** for ordinary objects (Table 4.2 items 3–4; the client may choose B), **B** for
  item 2 (important), **C** for item 1 (critical); items 1–2 need site seismological studies.
- **Site intensity by soil category (Table 4.1):** category I (rock, Vs ≥ 700 m/s): map 7/8/9 → **7/7/8**;
  II (Vs 250–700): **7/8/9**; III (Vs 150–250): **8/9/>9**; IV (liquefiable): 8*/9*/>9*. Categories by Vs30
  and Vp/Vs, a layer of a worse category over 10 m thick in the top 30 m governs (note 2).
- **Importance K0 (Table 4.2)**: item 1 **1.2** (design earthquake, РЗ) / **2.0** (maximum earthquake, КЗ);
  item 2 (schools, hospitals, buildings over 75 m, spans over 60 m) **1.1 / 1.5**; item 3 ordinary **1.0 / 1.0**;
  item 4 temporary **0.8**.

**Two design levels (§5.2, read)**: **РЗ** (design earthquake, elastic models, every building) and **КЗ**
(maximum considered earthquake, nonlinear or limit-equilibrium checks, items 1–2 only), with one map for both.

**Force (§5.5, eqs. 5.1–5.2, read):** S_ik = K0·K1·S0_ik, S0_ik = m_k·A·β_i·Kψ·η_ik.
- **A = 1.0, 2.0, 4.0 m/s²** for site intensity **7, 8, 9** (0.10, 0.20, 0.41 g).
- **β (§5.6):** categories I–II: 1 + 15T (T ≤ 0.1 s), **2.5** (0.1–0.4 s), 2.5·(0.4/T)^0.5; categories III–IV:
  1 + 15T, 2.5 to **0.8 s**, 2.5·(0.8/T)^0.5; **β ≥ 0.8** always (eqs. 5.3–5.4). A **(T)^−0.5** descending
  branch, slower than the 1/T of EN and ASCE.
- **K1, allowed damage (Table 5.2):** no damage allowed 1.0; residual damage allowed: timber **0.15**; steel
  frame without bracing **0.25**, with bracing **0.22**; RC large-panel or cast walls **0.25**; RC volumetric
  blocks 0.3; **RC frame without diaphragms 0.35**, the same with masonry infill **0.4**, with diaphragms or
  bracing **0.3**; masonry 0.4; low-consequence objects 0.12. K1 = 1 in frequency-domain deformation analyses.
- **Kψ (Table 5.3):** towers and chimneys 1.5; **bare frames whose infill does not affect deformability 1.3**;
  others 1.0.
- η_ik: modal participation at point k (eqs. 5.5–5.7).
- Soil note 1 to §5.5: where intensity 8+ is raised **only** by category III–IV soil, multiply by **0.7**.

**Procedures (read)**
- Modes until **90 %** of mass (horizontal) and **75 %** (vertical); all modes over 5 %; residual term for
  irregular systems (§5.9). Cantilever model allowed for "simple" buildings (§5.3 note): 1 mode if T1 ≤ 0.4 s,
  ≥ 3 modes otherwise.
- **SRSS** (eq. 5.8); where consecutive periods differ by less than 10 %, a correlation term with ρ = 2 if
  Ti+1/Ti ≥ 0.9 (eq. 5.9) — a crude CQC.
- Vertical action (§5.4, 5.12): cantilevers, spans ≥ 24 m, overturning, masonry; Kψ = 1 and **× 0.75**;
  light cantilevers (balconies) with **βη = 5**; parapets and ground-floor heavy equipment βη = 5 (§5.13);
  non-structural walls βη ≥ 2 (§5.14).
- **Accidental eccentricity ≥ 0.1·B** for buildings over 30 m long in the cantilever model (§5.16).
- **Seismic (special) combination (Table 5.1):** permanent × **0.9**, long-term × **0.8**, short-term on
  floors and roofs × **0.5**, applied to design values; wind, temperature, crane braking excluded (§5.1).
- **Working-condition factor mtr on resistances (Table 5.4):** steel, timber, RC with rigid reinforcement
  **1.3**; RC with bars, normal sections **1.2**; RC shear (inclined sections) **1.0**; masonry compression 1.0,
  shear 0.8; welds 1.0; bolts 1.1; steel stability 1.0 (λ > 100) to 1.2 (λ < 20); 0.9 / 0.8 below −40 °C.
- Retaining walls: soil acceleration K0·K1·A, K1 = 0.5 by default (§5.17).
- Time-history at КЗ: peak acceleration ≥ 1.0, 2.0, 4.0 m/s² × K0, K1 = 1 (§5.2.2).

**Checks and limits (read)**
- **Height limits (Table 6.1):** steel frame ≤ 200 m; RC frame-wall 57 m (16 storeys) at 7, 43 m (12) at 8;
  flat-slab frame without walls 14 m (4) / 11 m (3); infilled frame 34 m (9) / 24 m (7); bare frame 24 m (7) at
  7 (values at 9 not extracted). Frames over **9 storeys** must have diaphragms, bracing or cores (§6.8.1).
- **RC (§6.7–6.8):** design to SP 63 with **ξR × 0.85 / 0.70 / 0.50 at intensity 7 / 8 / 9** (§6.7.2);
  preferred bars A500 (A600, B500, A400 25G2S allowed) (§6.7.3); δmax ≥ 2.5 % for all reinforcement; B500C at
  8–9: Agt ≥ 5 %, σu/σ0.2 ≥ 1.08 (§6.7.6–6.7.7); laps **+30 %** over SP 63, no lap splices from Ø20 (couplers or
  welding) (§6.7.12); column ties ≤ 400 mm, 12d (tied) / 15d (welded) for Rsc ≤ 450 MPa, ≤ 300 mm, 10d / 12d
  above; ≤ 8d, 250 mm if ρ > 3 % (§6.7.9–6.7.10); frame columns at 8–9: ties ≤ h/2 (frames) or h (frame-wall),
  Ø ≥ 8 mm (§6.8.2); **column steel ≤ 6 % (A400, A500), 4 % (A600)** (§6.8.7); joint zones 1.5h, ties ≤ 100 mm
  (frames) / 200 mm (with walls) (§6.8.8); prestressed capacity ≥ 1.25 × cracking (§6.7.13).
- **No general storey-drift limit for ordinary buildings** in the base text. The only drift limits are for
  **seismically isolated** structures (§6.17.16): 0.005h (brittle non-structural elements), 0.0075h (ductile),
  0.010h (none), combined with K1 (exact algebraic form garbled in the extraction, **to confirm**), with
  EN-style regularity: plan aspect ≤ 4, e0 ≤ 0.30·r, r ≥ ls (§6.17.18–6.17.19).

**Against ASCE 7 and EN 1998:** own method. New procedures: K1 by structural type instead of R, Kψ, mtr on
resistances, 0.9/0.8/0.5 mass factors, intensity-to-acceleration doubling per ball, soil category moving the
intensity by one ball. Silent where others are explicit: no drift limit, no capacity design rules
(strong-column) beyond detailing, no minimum base shear.

### 1.4 SP 63.13330.2018, concrete and reinforced concrete structures (update of SNiP 52-01-2003)

| | |
|---|---|
| Issuer | Minstroy; developer NIIZhB named after Gvozdev (NIC Stroitelstvo) |
| Edition | 2018, in force 2019-06-20; Amendments 1 (717/pr, 2019) and 2 (to 2021-12-20) read |
| Mother | Own (SNiP 52-01-2003), with partial EN 1992 harmonisation (nonlinear deformation model, strain limits) |
| Access | Free legal databases; ConsultantPlus RTF on a public documentation site (**read**; formulas are images) |
| Daughter | **TCVN 5574:2018** (Vietnam), built on SP 63.13330.2012 + 2016 amendments — the same values; used here as the second source (**cross-read**) |

**Materials and design resistances (read; cross-read in TCVN 5574 Tables 7 and 13)**
- Classes B (compressive, 150 mm cube, 95 %) B3.5 to B100; Bt (tensile); frost, water marks F, W.
- **γb = 1.3** on Rbn (compression), **γbt = 1.5** on Rbtn (tension, class by compression) (§6.1.11).
- Rbn / Rb (MPa): B20 15 / **11.5**; B25 18.5 / **14.5**; B30 22 / **17.0**; B35 25.5 / 19.5; B40 29 / 22.0.
  Rbt: B20 0.90; B25 **1.05**; B30 **1.15**; B35 1.30 (Tables 6.7, 6.8).
- **γb1 = 0.9 for long-term loads** (1.0 short-term) on Rb and Rbt; γb3 = 0.85 for vertical lifts over 1.5 m
  (§6.1.12; TCVN 6.1.2.3).
- **γs = 1.15** (A classes) (§6.2.8). Rs / Rsc (MPa): A240 210/210; **A400 340/340** (Amendment 1; 350 before);
  **A500 435/435 (400 short-term)**; A600 520/470 (400); B500 415/415 (380). **Rsw ≤ 300 MPa**: A240 170, A400
  280, A500 300 (Table 6.15).
- εb2 = **0.0035** (ultimate concrete strain, TCVN 1646); εs,u 0.025 (bars with a yield plateau).

**Design basis (read in TCVN 5574, the SP 63 formulas being images)**
- Two limit-state groups; sections by the **ultimate forces method** with a rectangular block of stress **Rb**
  over the height x, or by the **nonlinear deformation model** (§8.1.2).
- **ξR = 0.8 / (1 + εs,el/εb2)** (eq. 31 in TCVN; SP 63 §8.1.6): A400 → **0.54**, A500 → **0.49**. Beyond ξR the
  section is designed with ξ = ξR (compression steel), with the SP 14 seismic reduction on top.
- **Shear (§8.1.32–8.1.34):** strut Q ≤ **0.3·Rb·b·h0**; Q ≤ Qb + Qsw with **Qb = 1.5·Rbt·b·h0²/c**, bounded
  **0.5 to 2.5·Rbt·b·h0**, Qsw = **0.75**·qsw·c, h0 ≤ c ≤ 2h0, qsw = Rsw·Asw/sw.
- **Minimum longitudinal steel (§10.3.6):** **0.1 %** of b·h0 for bending and for compression with l0/i ≤ 17;
  **0.25 %** at l0/i ≥ 87, interpolated; doubled (on the gross section) for bars along the perimeter and in
  axial tension. Sections below it are "plain concrete".
- Stirrups where concrete alone does not carry shear: **s ≤ 0.5·h0 and ≤ 300 mm** (§10.3.13); compression bars
  restrained at s ≤ 15d, 500 mm (§10.3.14); tie Ø ≥ 0.25 × longitudinal, ≥ 6 mm (§10.3.12).
- Crack width and deflection checks in group 2 (crack limits acrc,ult 0.3 / 0.4 mm, **to confirm**);
  deflection limits from SP 20 Annex D.

**Against ACI 318 and EN 1992 (see §6.6)**: values change (γb 1.3 on a prism value), formulas change (shear by
inclined-section projection c, Qb independent of ρ and size), new procedures (long-term γb1, ξR).

### 1.5 SP 16.13330.2017, steel structures (update of SNiP II-23-81*)

- Order 126/pr of 2017-02-27; Amendments 1–4 read in the ConsultantPlus text (2021-12-15), Amendment 5 (2023)
  listed.
- **γm (Table 3, as rewritten by Amendment 4):** **1.025** for rolled products with statistical acceptance;
  **1.100** without statistics above 380 MPa yield, hot-formed tubes, imported products with a Russian
  conformity document; **1.050** otherwise (**read**). Ry = Ryn/γm. Service factors γc and γn on top. Welds
  Rwy = Ry (butt, inspected), 0.85·Ry (not inspected) (Table 4, **read**).
- Seismic: SP 14 mtr 1.0–1.3 on resistances (above). Own buckling curves (a, b, c), own lateral-torsional
  method; not EN 1993 or AISC (**to confirm** details).

---

## 2. Central Asia (brief)

Former Soviet republics kept SNiP II-7-81 and SNiP 2.01.07 as mothers and rewrote them nationally. A Russian
interface reaches all three. None was read in depth.

| Country | Seismic | Loads and design | Notes |
|---|---|---|---|
| **Kazakhstan** | **SP RK 2.03-30-2017*** (order 312-NK, 2017-12-20; KazNIISA bilingual copy **read**) | National SP RK in the Russian lineage, and a **parallel Eurocode track**: SP RK EN 1990–1998 with national annexes (mid-2010s; status of each part **to confirm**) | A hybrid: EN-style behaviour factor q and spectrum shape with Russian soil categories and its own PGA maps |
| **Uzbekistan** | **ShNK / KMK 2.01.03-19** (Ministry of Construction list, **read** listing) | KMK 2.01.07-96 loads (**to confirm**); concrete KMK on SNiP 2.03.01 (**to confirm**) | Regional accelerograms now required for new buildings (press) |
| **Kyrgyzstan** | **SN KR 20-02:2024** (**to confirm**; 20-02:2018* with order 42-npa of 2021 before it) | SNiP KR / Russian SPs by reference (**to confirm**) | GOST 27751 is interstate and adopted |

**Kazakhstan, SP RK 2.03-30-2017* (read):**
- Maps of peak ground acceleration for **475 and 2475 years** (OSZ-1/2 475 and 2475) and intensity maps in
  balls; agR on rock (§6.1).
- **ag = max(ag(475); ⅔·ag(2475))** (eq. 7.10), with soil factors S(agR) (Table 6.3).
- **Sd(T) = 2.5·ag/q for T ≤ TC; 2.5·ag·(TC/T)/q for T ≥ TC, but ≥ β·ag with β = 0.2** (eqs. 7.6–7.7). **TC =
  0.48 s** (soil IA, IB), **0.72 s** (II), **0.96 s** (III) (Table 7.5). Vertical: 2.25·agv/q, TCv 0.2 s, agv/ag
  0.7 / 0.8 / 0.9 by level (Table 7.7); q = 1.5 vertical.
- **q (Table 7.8):** no damage 1.0; RC cross-wall buildings 5.0 / 3.3 / 4.0; **RC frames with rigid joints,
  frame-bracing and frame-wall 4.0**; flat-slab frames without walls 2.5; other frames 3.3; masonry 3.3–3.5.
- Importance γIh (Table 7.x): classes I-II **0.5 / 1.0 / 1.25 / 1.5** by consequence class; tall buildings
  (III–V storeys classes) 1.06–1.8.
- Low-seismicity cut-offs: ag·γIh ≤ **0.08 g** simplified; ≤ **0.05 g** no seismic rules (note to §4).
- **Drift: drs ≤ ε·h/q** with ε = **0.020** (separated non-structural), **0.015** (ductile infill), **0.010**
  (rigid infill) (eq. 7.29, Table 7.11) — an EN-like "q × elastic drift ≤ limit" check.

---

## 3. Vietnam

Vietnam's national standards (TCVN) are voluntary by themselves and become mandatory through national
technical regulations (QCVN) and the Construction Law; the MOST "announces" each TCVN on a proposal of the
Ministry of Construction, drafted by IBST. The three codes below were found as university or company copies;
thuvienphapluat (the legal database) refused this audit's connections, and the MOC and IBST servers were
unreachable, so the national seismic values of TCVN 9386-1:2025 could not be read.

### 3.1 TCVN 2737:2023, loads and actions

| | |
|---|---|
| Issuer | IBST drafted; MOC proposed; STAMEQ appraised; MOST announced (foreword, **read**) |
| Instrument | Decision 1341/QĐ-BKHCN (2023), effective 2023-06-29 (secondary, **to confirm**) |
| Mother | **SP 20.13330.2016** for classification, combinations and reductions (same eqs. and factors); **a new wind chapter** with a 3 s gust, ASCE-type height factor and gust factor |
| Access | Company copy (hcdc.com.vn) and a university copy (TNUT) (**read**); IBST user guide in three parts (not reachable) |

**Values (read)**
- Combinations (§6.3–6.5): ψL1 = 1.0, others **0.95**; ψt1 = **1.0**, ψt2 = **0.9**, others **0.7**; special
  combination ψt1 = **0.5**, others **0.3**; seismic combinations from TCVN 9386 (§6.3).
- Area and storey reductions φ1–φ4 identical to SP 20 (eqs. 3–6).
- Dead γf (Table 1): metal 1.05; concrete > 1600 kg/m³, RC, masonry, timber **1.1**; light layers 1.2 / 1.3;
  soil 1.1 / 1.15; 0.9 when favourable (§7.3).
- **Uniform live loads γf = 1.3 for all values** (§8.3.5a) — SP 20 drops to 1.2 at 2.0 kPa and above.
- Imposed loads (Table 4): **dwellings 1.5** (balconies 2.0); dwelling lobbies and stairs 3.0; **offices
  (B1) 2.0** (balconies 2.5); labs, computer rooms (B2) 2.0; classrooms 2.0; dining 3.0; lobbies of B 3.0;
  tall buildings' lobbies ≥ 4.0–5.0 (notes 1–2). **Movable partitions ≥ 1.0 kPa** (§8.3.2; SP 20 ≥ 0.5).
  Reduced (long-term) value = **0.35** × full (§8.3.3). Concentrated loads on a 100 mm square (§8.4.1).
  Fire-truck loads on podium roofs (§8.6), helicopters (§8.7), forklift impact (§8.8) — new.
- **Wind (§10):** applicable to height ≤ 200 m, span ≤ 150 m (§10.1.1). **W0 = 0.0613·V0²** daN/m², V0 a **3 s
  gust at 10 m, 20-year** (eq. 11, §3.1.24); zones I–V **W0 = 65, 95, 125, 155, 185 daN/m²** (0.65–1.85 kPa)
  (Table 7, from QCVN 02:2022/BXD). **Wk = W3s,10·k(ze)·c·Gf** with W3s,10 = **0.852**·W0 (20 → 10-year)
  (eq. 10). k(ze) = **2.01·(ze/zg)^(2/α)** (eq. 12) — the ASCE 7 Kz form. **γf = 2.1** on the main wind,
  1.0 for vortex shedding (§10.1.6). Gust factor with damping 0.01 steel, 0.015 composite, 0.02 RC
  (eqs. 18–21).
- Deflection and displacement limits moved here from TCVN 5574 Annex M (clause 11, Annex G).

### 3.2 TCVN 9386-1:2025 and TCVN 9386-5:2025, seismic design (replace TCVN 9386:2012)

| | |
|---|---|
| Instrument | MOST decision 4647/QĐ-BKHCN of 2025-12-31 announcing masonry and seismic standards (listing, **to confirm**) |
| Mother | **BS EN 1998-1:2004** (Part 1, per the 2022 draft) and **BS EN 1998-5:2004** (Part 5, **cross-read** in two listings) |
| Site data | **QCVN 02:2022/BXD** §6: reference PGA **agR on ground type A, 475/500-year** by commune (Table 6.1) and by map; **Table 6.2 adds Ss and S1 for 2475 years on ground type B** (table of contents and secondary sources, **to confirm** values) |
| Access | Not read. Legal databases sell the text; the 2022 draft is on IBST's site (unreachable); TCVN 9386:2012 is in legal databases |

What an implementer can rely on today, from the 2012 lineage (**to confirm** each against the 2025 text):
- EN 1998-1 method with **ag = γI·agR**, Type 1 spectrum parameters (ground A–E: S 1.0/1.2/1.15/1.35/1.4;
  TB 0.15/0.15/0.2/0.2/0.15; TC 0.4/0.5/0.6/0.8/0.5; TD 2.0), β = 0.2.
- Importance classes with **γI = 1.25 / 1.00 / 0.75** (I, II, III), "special" works by site study.
- Low-seismicity rules at **ag < 0.08 g** (simplified) and very low at **ag ≤ 0.04 g** (no seismic design).
- Hanoi agR about 0.10 g; the north-west (Điện Biên, Lai Châu, Sơn La) the highest, around 0.15–0.2 g; the south
  low (press and 2012 annex, **to confirm**).
- Why the 2475-year Ss/S1 table in QCVN 02:2022 exists (an ASCE-type alternative or MCE checks for special
  works) must be established from the 2025 text before anything is encoded.

### 3.3 TCVN 5574:2018, concrete and reinforced concrete structures

| | |
|---|---|
| Mother | **SP 63.13330.2012 with its 2016 amendments** (foreword, **read**) |
| Access | University repository (TNUT) (**read**) |

Identical in method and values to SP 63 (§1.4): Rb/Rbt (Table 7) equal to SP 63 Table 6.8 (B25 14.5 / 1.05;
B30 17.0 / 1.15); γb1 0.9 long-term; ξR = 0.8/(1 + εs,el/0.0035); 0.3·Rb·b·h0 strut; Qb = 1.5·Rbt·b·h0²/c
within 0.5–2.5·Rbt·b·h0, Qsw = 0.75·qsw·c; minimum steel 0.1 % / 0.25 % by slenderness (§10.3.3.1) (all
**read**). Differences from SP 63-2018: Vietnamese bar grades **CB240-T, CB300-T/V, CB400-V, CB500-V** (TCVN
1651) with **Rs = 210, 260, 350, 435 MPa** (CB400-V 350 = the old Russian A400 value, not 340) (Table 13,
**read**); deflection/drift annex now in TCVN 2737:2023.

---

## 4. Iran

Iran's structural codes are the **National Building Regulations** (مقررات ملی ساختمان, 22 "Topics") of the
Ministry of Roads and Urban Development, and **Standard 2800** of BHRC (now the Road, Housing and Urban
Development Research Center). BHRC has historically distributed 2800 as a free PDF (IISEE World List). The
official topic portal (inbr.ir) refused this audit's connections. All texts are in Persian; Persian PDF
extraction reverses decimal numbers ("4 /1" is 1.4) — every value below was re-read with that in mind.

### 4.1 Standard 2800, 5th edition (2026)

| | |
|---|---|
| Issuer | BHRC, under the Permanent Committee for the Revision of the Code; publication Z-1166, Farvardin 1405, 370 pp. (**read**) |
| Instrument | PBO circular 1405/49981 of 2026-05-03: mandatory for **new public-funded contracts from 2026-06-22**; replaces the 4th-edition circular 98/60544 (**read**, ISSS) |
| Mother | **ASCE 7-16 / 7-22 Chapters 11–12 in method** (Ss, S1, Fs, F1, SDS = ⅔SMS, TL, SDC, Ru/Ω0/Cd, ρ, Cs,min), Iranian maps and site classes |
| Access | Official PDF reposted by the Iranian Society of Steel Structures with the circular (**read**); maps also announced on std2800.ir |

**Inputs (read)**
- Importance Ie (Table 1-1): group 1 **1.4**, group 2 **1.2**, group 3 **1.0**, group 4 **0.8**.
- **Ss, S1**: MCE 5 % spectral accelerations on bedrock at 0.2 s and 1 s from maps (Appendix 1); the MCE level
  is **2475 years** (definitions); bedrock PGA = **0.4·Ss** (§2-3-1).
- Site classes **I** (Vs > 750), **II** (375–750), **III** (175–375), **IV** (100–175), **V** (5–20 m of III/IV
  over rock with a 3× velocity contrast), **VI** (soft clay, site study) (Table 2-5).
- **Fs (Table 2-1)** at Ss = 0.5 / 0.75 / 1.0 / 1.25 / ≥ 1.5: I 1.0 (0.9 with downhole Vs); II 1.2, 1.2, 1.1,
  1.0, 1.0; III 1.3, 1.2, 1.1, 1.0, 1.0; IV 1.6, 1.3, 1.3, 1.1, 1.1; V 1.6, 1.4, 1.4, 1.2, 1.2.
- **F1 (Table 2-2)** at S1 = 0.2 / 0.3 / 0.4 / 0.5 / ≥ 0.6: I 1.0; II 1.5, 1.3, 1.3, 1.3, 1.3; III 2.2, 2.1, 2.1,
  2.1, 2.1; IV 3.3, 3.3, 3.2, 2.8, 2.8; V 2.2, 2.1, 2.1, 2.1, 2.1 (column order inferred from the monotonic
  trend; **to confirm** on the printed page).

**Spectrum and force (read)**
- SMS = Fs·Ss, SM1 = F1·S1; **SDS = ⅔·SMS, SD1 = ⅔·SM1** (eqs. 2-1, 2-2).
- Sa = SDS·(0.4 + 0.6T/T0); SDS; SD1/T; SD1·TL/T²; T0 = 0.2·SD1/SDS, Ts = SD1/SDS, **TL = 6 s** for all sites
  (eqs. 2-3). MCE spectrum = 1.5 × design (§2-5-1). Vertical spectrum with Cv and a geometric-mean-to-max-
  direction factor Fmd (1.0 to 1.3) (eqs. 2-4 to 2-11).
- **SDC-1/2/3 (Table 2-6)** by Ie·SDS (0.75), Ie·SD1 (0.40) and Ie·S1 (0.6).
- **V = C·W, C = Sa·Ie/Ru** (eqs. 3-1, 3-2); **Cmin = 0.044·SDS·Ie ≥ 0.01**, and **0.5·S1/(Ru/Ie)** where S1 ≥
  0.6 (eqs. 3-4, 3-5).
- Period: RC moment frames **T = 0.047·H^0.9** (H in m), steel 0.072·H^0.8, braced 0.073·H^0.75, others
  0.049·H^0.75 (eqs. 3-6 to 3-9); analytical T ≤ **1.4** × empirical (§3-9-2).
- **Equivalent static allowed** up to 3 storeys / 10.5 m, regular under 50 m, some irregular under 50 m, and
  regular over 50 m with T < 3.5·Ts (§3-8-1).
- **Seismic weight (Table 3-4):** dead + partitions in full + **20 %** of live load (residential, office, hotels,
  schools, parking, hospitals, retail, assembly), **≥ 40 %** libraries and storage, **100 %** liquids; roof snow
  20 % in heavy-snow regions.
- **Redundancy ρ (Table 3-2): 1.2 in SDC 1–2, 1.3 in SDC 3**, 1.0 under conditions (§3-5-2).

**Ru, Ω0, Cd and height (Table 3-1, read)**

| System | Ru | Ω0 | Cd | Hm (m) SDC 1 / 2 / 3 |
|---|---|---|---|---|
| **RC special moment frame** | **6.5** | 3 | 5.5 | 100 / 70 / 50 |
| RC intermediate moment frame | 4.5 | 3 | 4.5 | 21 / 18 / not permitted |
| RC ordinary moment frame | 3 | 3 | 2.5 | 10.5 / no / no |
| Steel special moment frame | 6.5 | 3 | 5.5 | 120 / 100 / 80 |
| Special RC shear wall, building frame | 6 | 2.5 | 5 | 50 / 50 / 50 |
| Dual: special MF + special RC wall | 7 | 2.5 | 5.5 | 200 |
| Dual: special MF + ductile coupled RC wall | 7.5 | 3 | 7.5 | 200 |

The RC special moment frame takes **Ru 6.5 against 8 in ASCE 7** and against 7.5 in the 4th edition.

**Drift (read)**
- **ΔM = Cd·Δeu/Ie** (eq. 3-19), elastic drifts computed with P-Δ under D + 0.5L (0.4·L0 below 5 kPa,
  0.8·L0 above) (§3-12-1); 100/30 directional combination for some irregular cases.
- **Allowed Δa (Table 3-5): 0.010h (group 1), 0.015h (group 2), 0.020h (group 3), 0.025h (group 4)**; divided
  by ρ for moment-frame-only directions subject to ρ (note 1); intermediate or ordinary moment frames tightened
  (about 0.0125h for group 2 and 0.015h for groups 3–4, note 3, **to confirm** — the extraction is garbled).
- Minimum base shear applies to drift (§3-12-4); drifts may use the analytical period (§3-12-5).

**Against ASCE 7-16:** the same procedure skeleton; values change (Ru 6.5 for special RC frames, Iranian site
classes I–VI with their own Fs/F1, TL = 6 s everywhere, drift limit 0.025 for group 4); new rules (20 % live
load in the mass for ordinary occupancies, 1.4 cap on analytical period, explicit seismic separation 0.005 × height
for buildings up to 5 storeys (§1-6-1)).

### 4.2 Standard 2800, 4th edition (2014/2015) — for projects started under it

ISBN 978-600-113-128-8 (IISEE). Not read in this audit; values **to confirm** (memory and secondary sources):
- C = A·B·I/Ru, B = B1·N; **A = 0.35, 0.30, 0.25, 0.20 g** (very high, high, moderate, low; 475-year).
- B1 = 1 + S·T/T0, then S + 1 to Ts, then (S + 1)·Ts/T; soil I–IV: T0 0.1/0.1/0.15/0.15, **Ts 0.4/0.5/0.7/1.0 s**
  (Ts 0.7 for type III cross-read in one paper), S 1.5–2.25 by zone; **N** amplifies long periods, a
  near-fault-type factor (cross-read in an arXiv paper), up to 1.7 (zones 1–2) or 1.4 (zones 3–4) beyond 4 s.
- RC special MF Ru 7.5; drift 0.025h (T < 0.7 s) / 0.020h; Cmin = 0.12·A·I.
- An English translation exists only for the **3rd edition (2007)**, free on IISEE.

### 4.3 Topic 6 (loads, 1398 edition), Topic 9 (concrete, 1399), Topic 10 (steel)

- **Topic 6 (1398 = 2019, 4th edition):** sections 6-2 (combinations), 6-3 (dead, partitions), 6-5 (live
  loads) (table of contents, cross-read). Values **to confirm**: dwellings 2.0 kPa, offices 2.5 kPa, partitions
  ≥ 1.0 kPa; ASCE 7-type strength combinations (1.4D; 1.2D + 1.6L + 0.5(Lr or S); 1.2D + 1.0E + L + 0.2S;
  0.9D + 1.0E).
- **Topic 9 (1399 = 2020, 5th edition):** reorganised on ACI 318-14 numbering (clauses 9-6-5 effective
  stiffness, 9-7 load factors, cited in the 1399 errata, **read**). Its load-factor table **9-7-1** uses
  **1.0W / 0.5W** with strength-level wind and **1.6W / 0.8W** where wind is at service level (errata, **read**).
- **Topic 9 safety format — the defining difference.** The 1392 (2013, 4th) edition, **read** in a university
  copy, uses **material resistance factors φc = 0.65 (cast in place), 0.70 (precast) on concrete and φs = 0.85 on
  steel** (§9-13-10-1-2) — the CSA A23.3 format, not ACI's φ on members — and **εcu = 0.0035 up to C50, 0.0032 C55,
  0.0030 C60, 0.0028 from C70** (Table 9-14-1) — the EN 1992 strain model. Its combinations were 1.25D + 1.5L;
  D + 1.2L + 1.2(0.7E or W); 0.85D + 1.2(0.7E or W) (Table 9-13-1). Whether the 1399 edition keeps φc/φs is
  **to confirm**; it is the first thing to read.
- **Topic 10 (steel):** LRFD on AISC 360 (**to confirm** edition).

---

## 5. Egypt

Egypt's codes are issued by the **Housing and Building National Research Center (HBRC)** through permanent
committees and made binding by **ministerial decrees of the Minister of Housing** under Law 6 of 1964. HBRC
sells printed copies; its servers did not respond to this audit, and no official free copy was found. All
values below come from papers and secondary transcriptions; the whole family is **to confirm**.

### 5.1 ECP 201 (loads; the "2012" edition, decree 431 of 2011)

- **Seismic part (Chapter 8), EN 1998 type:** zones **1, 2, 3, 4, 5A, 5B** with design ground accelerations
  **0.10, 0.125, 0.15, 0.20, 0.25, 0.30 g** (zones 1, 3, 5B cross-read in a WIT paper; the others **to
  confirm**); **Cairo 0.15 g** (WIT). Two spectrum types taken from EN 1998: the **north-coast Port Said example
  uses S = 1.15, TB 0.2, TC 0.6, TD 2.0 on soil C** (EN Type 1 values; SCIRP paper) while another paper calls
  ECP's Type 1 "EN Type 2"; which type applies where is **to confirm**.
- **Sd = ag·γ·S·2.5/R** on the plateau (SCIRP), lower bound **0.2·ag·γ** (WIT), base shear **Fb = Sd(T1)·λ·W/g**
  with λ = 0.85 for multi-storey buildings with T1 ≤ 2TC (EN form; **to confirm** for ECP).
- Importance γ: 1.2 used for offices (WIT) and 1.25 for a school (SCIRP) — the table is **to confirm** (EN-type
  1.4 / 1.2 / 1.0 / 0.8 expected).
- R for RC moment frames: **R = 5 limited ductility** (the norm in Egypt per WIT; SCIRP uses 5); sufficiently
  ductile **R = 7** (**to confirm**).
- Period: T = Ct·H^0.75, **Ct = 0.075** for RC frames (SCIRP); modal period ≤ **1.2** × empirical (WIT).
- **Displacements: ds = 0.7·R·de** (since 2008; 2003 used 1.0·R) (WIT, cross-read in method); inter-storey drift
  limits on ds × ν (EN-type 0.005h / 0.0075h / 0.010h, **to confirm**).
- Live loads: residential 2.0 kPa, offices 2.5–3.0 kPa (WIT uses 3.0 for a typical office) — **to confirm**.
- Wind and snow: snow absent in practice; wind low (WIT).

### 5.2 ECP 203-2020 (concrete), Arabic, English version official since 2024

| | |
|---|---|
| Mother | Own, in the British limit-state family (CP 110 / BS 8110 format, cube strength), with ACI-type shear and seismic detailing chapters |
| Access | Sold by HBRC; library catalogues (Nile/NGU) list it; English 2007 translation is unofficial |

Values (secondary; **to confirm** every one):
- **fcu on 150 mm cubes**; γc = **1.5**, γs = **1.15**; design block **0.67·fcu/γc = 0.45·fcu** over 0.8·c
  (standard ECP values, not read).
- ULS **1.4D + 1.6L** (one 2020-era paper); seismic combination with αL (0.25 residential?, 0.5 public) from
  ECP 201 (**to confirm**).
- Shear (GitHub audit of a calculator citing printed pages 4-16 to 4-22): **qcu = 0.16·√(fcu/γc)** uncracked
  (eq. 4-29), **0.12·√(fcu/γc)** concrete share with stirrups (eqs. 4-30/4-33); **qu,max = 0.70·√(fcu/γc) ≤
  4.4 MPa** (eq. 4-27); **minimum stirrups 0.4/fy**, ≥ 0.15 % (mild) or 0.10 % (high-strength) (eq. 4-40);
  **stirrup spacing ≤ 200 mm**; web steel fy ≤ 420 MPa.
- Beam minimum steel **0.225·√fcu/fy ≥ 1.1/fy** (cited as clause 4-2-1-2-j, eq. 4-9; the note attributes it to
  a "2025" print — **to confirm** for 2020).

### 5.3 ECP 205 (steel)

ECP 205-2001 (allowable stress) and an LRFD code (2008) coexist (**to confirm** instruments). Not read.

---

## 6. RELATIONS

### 6.1 Lineage

| Code | Mother | What it keeps and changes |
|---|---|---|
| GOST 27751-2014 | EN 1990, ISO 2394 (NEQ) | KS-1/2/3 with γn 0.8 / 1.0 / 1.1 (1.2 above 250 m or 120 m spans) |
| SP 20.13330.2016 | SNiP 2.01.07-85* | γf on normative loads; ψ on design values; area and storey reduction; 10-min 50-year wind w0 = 0.43v² with γf 1.4; snow Sg = Sg,50/1.4 with γf 1.4 |
| SP 14.13330.2018 | SNiP II-7-81* | A = 1, 2, 4 m/s² per ball; β with T^−0.5 tail; K1 by system; Kψ; K0; mtr on resistance; 0.9/0.8/0.5 combination; OSR-2015 A/B/C |
| SP 63.13330.2018 | SNiP 52-01-2003 | Class B cubes; Rb = Rbn/1.3; γb1 0.9 long-term; ξR; inclined-section shear |
| SP 16.13330.2017 | SNiP II-23-81* | γm 1.025 / 1.05 / 1.10; Ry design resistances |
| SP RK 2.03-30-2017* | SNiP II-7-81* + EN 1998 | 475/2475 PGA maps, ag = max(ag475, ⅔ag2475), q, Russian soil categories |
| TCVN 2737:2023 | SP 20.13330.2016 | Same factors and reductions; γf live 1.3 always; partitions ≥ 1.0; **3 s, 20-year wind with ASCE-type Kz and γf 2.1** |
| TCVN 5574:2018 | SP 63.13330.2012 + 2016 amendments | Same values; Vietnamese CB bar grades |
| TCVN 9386-1/-5:2025 | BS EN 1998-1:2004, BS EN 1998-5:2004 | Vietnamese annex (values not read); agR from QCVN 02:2022 |
| Standard 2800 (5th, 2026) | ASCE 7-16/22 Ch. 11–12 in method | Iranian Ss/S1 (2475-year), site classes I–VI, TL 6 s, Ru 6.5 for special RC frames, 20 % live in mass |
| Standard 2800 (4th, 2014) | own (A·B·I/R with an N factor) | EN-like plateau with near-fault N factor |
| Topic 9 (1392 / 1399) | ACI 318 layout, CSA A23.3 φc/φs, EN 1992 strains | Material factors 0.65 / 0.85 (1392, read) |
| ECP 201 (2012) | EN 1998-1 (seismic), own loads | R instead of q, 0.7·R displacement factor |
| ECP 203-2020 | CP 110 / BS 8110 family (cubes), ACI-type shear limits | γc 1.5, γs 1.15, qcu by √(fcu/γc) |

The README graph should change: TCVN 9386 needs an arrow from **EN 1998-1:2004 (via BS EN)** labelled 2025;
add **SP 14 → SP RK 2.03-30** (with an EN 1998 dotted edge), **ASCE 7-16 → Standard 2800 (5th)** dotted
("method"), **EN 1998 → ECP 201** dotted, **CP 110 family → ECP 203** (shared with IS 456), and **CSA A23.3 →
Topic 9** dotted (material factors).

### 6.2 Spectra at a common site

Site: 475-year PGA about 0.20 g on firm ground; stiff soil (Vs30 360–760 m/s: SP 14 category II, SP RK II, EN
and TCVN ground C or B, Iran II, ASCE C); ordinary occupancy. Russia: intensity 8 (A = 2.0 m/s² ≈ 0.20 g).
Iran 5th and ASCE: Ss = 0.90 g, S1 = 0.36 g (the South Asia map's common site; bedrock PGA 0.4·Ss = 0.36 g at
2475 years). Values marked † use parameters still **to confirm**.

| Code | Site input | Elastic plateau (g) | Corners (s) | Elastic Sa at 1 s (g) |
|---|---|---|---|---|
| SP 14.13330.2018 | intensity 8, category II, A 0.20 g | 0.20·2.5 = **0.50** | 0.1, 0.4; tail (0.4/T)^0.5; floor β 0.8 | 0.50·0.632 = **0.32** |
| SP 14.13330.2018 | map 8 on category III → intensity 9, A 0.41 g × 0.7 | 0.41·0.7·2.5 = **0.71** | 0.1, 0.8 | 0.71·0.894 = **0.64** |
| SP RK 2.03-30-2017* | ag 0.20, soil II | 2.5·0.20 = **0.50** | TC 0.72 | **0.36** |
| TCVN 9386 / EN 1998 Type 1 † | ag 0.20, ground C (S 1.15) | 2.5·1.15·0.20 = **0.575** | 0.2, 0.6, 2.0 | **0.345** |
| ECP 201 † | zone 4, ag 0.20, soil C | **0.575** | 0.2, 0.6, 2.0 | **0.345** |
| Standard 2800 5th | Ss 0.90, S1 0.36, site II (Fs 1.14, F1 1.3) | SDS = **0.68** | T0 0.09, Ts 0.46, TL 6 | SD1 = **0.31** |
| Standard 2800 4th † | A 0.20 (low zone), soil II | 0.20·2.5 = **0.50** | 0.1, 0.5 | 0.25·N ≈ **0.26** |
| ASCE 7-16 / 7-22 (reference) | Ss 0.90, S1 0.36, site C | **0.72** | 0.10, 0.50, TL map | **0.36** |

- **Russia's descending branch is the slowest**: (0.4/T)^0.5 gives 0.32 g at 1 s and still 0.20 g at 2.5 s, where
  EN gives 0.11 g (beyond TD = 2 s) and ASCE 0.144 g. Long-period buildings get more force in SP 14.
- **Soil moves Russian intensity by a whole ball**, doubling A: on category III the plateau jumps from 0.50 to
  0.71 g even after the 0.7 nonlinear-soil factor; EN and ASCE add 15–50 %.
- Iran's 5th edition sits between ASCE and EN on the plateau; its site II Fs is close to ASCE site C.

**Design level for an RC moment frame on the plateau (ordinary occupancy)**

| Code | Reduction | Design ordinate (g) | At T = 1 s | Minimum | Factor on E at ULS |
|---|---|---|---|---|---|
| SP 14, bare RC frame | K1 0.35 × Kψ 1.3 (≈ R 2.2) | 0.50·0.455 = **0.23** | 0.14 | none | 1.0, with nc 0.9/0.8/0.5 on gravity and **mtr 1.2** on RC resistance (→ ≈ 0.19 g equivalent) |
| SP 14, RC frame with walls | K1 0.30, Kψ 1.0 (R 3.3) | **0.15** | 0.095 | none | as above |
| SP RK, RC frame | q 4.0 | **0.125** | 0.09 | 0.2·ag = 0.04 | 1.0 (**to confirm**) |
| TCVN 9386 / EN, DCM † | q 3.9 | **0.147** | 0.088 | 0.04 | 1.0 |
| TCVN 9386 / EN, DCH † | q 5.85 | **0.098** | 0.059 | 0.04 | 1.0 |
| ECP 201, limited ductility † | R 5 (λ 0.85 on Fb) | **0.115** (0.098 with λ) | 0.069 | 0.2·ag·γ = 0.04 | 1.0 |
| Standard 2800 5th, special | Ru 6.5 | 0.68/6.5 = **0.105** | 0.048 | 0.044·SDS = 0.030 | 1.0 (ρ 1.2–1.3) |
| Standard 2800 4th, special † | Ru 7.5 | **0.067** | 0.035 | 0.12·A·I = 0.024 | **0.7·E·1.2** in Topic 9-1392 combinations (≈ 0.84·E) |
| ASCE 7, special (reference) | R 8 | **0.090** | 0.045 | 0.032 | 1.0 |

- **SP 14 asks for the most**, about 1.7 to 2.5 times ASCE on the plateau, even after mtr: K1 0.30–0.35 is an
  R of 2.9–3.3 (2.2 with Kψ 1.3), with no system-specific ductility classes. Russian practice offsets part of it
  with γf = 1.0 on E, 0.9 on dead loads and mtr 1.2–1.3 on resistance; no capacity design is required.
- Iran's 5th edition asks **17 % more than ASCE 7** for special RC frames (Ru 6.5 against 8) and about 55 %
  more than its own 4th edition (†).

### 6.3 Reduction factors for RC moment frames, and drift

| Code | System | Reduction (companions) | Drift limit | How drift is computed | Allowed elastic drift under reduced forces |
|---|---|---|---|---|---|
| SP 14.13330.2018 | RC frame, residual damage allowed | K1 0.35 (0.4 infilled, 0.3 with walls), Kψ 1.3 bare | **none** for ordinary buildings; isolated structures 0.005–0.010h with K1 | — | unlimited (wind check h/500 overall, hs/300–700 per storey under SP 20 service wind) |
| SP RK 2.03-30-2017* | RC frame | q 4.0 | drs ≤ ε·h/q, ε 0.010 / 0.015 / 0.020 | elastic under reduced loads | **0.0025 / 0.0038 / 0.005** |
| TCVN 9386 / EN 1998 | DCM frame | q 3.9 | dr·ν ≤ 0.005 / 0.0075 / 0.010h, ν 0.5 | dr = q·de | **0.0026 / 0.0038 / 0.0051** |
| ECP 201 † | limited ductility | R 5 | ν·dr ≤ 0.005–0.010h (to confirm) | ds = 0.7·R·de | ≈ **0.0029** (brittle) |
| Standard 2800 5th | special RC MF | Ru 6.5, Ω0 3, Cd 5.5 | 0.020h (group 3), ÷ρ for moment frames | Cd·Δe/Ie | **0.0036** (0.0028 with ρ 1.3) |
| ASCE 7-22 | special RC MF | R 8, Ω0 3, Cd 5.5 | 0.020h (RC II), ÷ρ in SDC D–F | Cd·δe/Ie | 0.0036 (0.0028) |

- **The Russian code is silent on seismic drift** for ordinary buildings — the biggest gap an implementer
  must flag. Kazakhstan, which kept the Russian structure, added an EN-like check.
- Iran's 5th edition copies the ASCE limits with a fourth class (0.025h for group 4).

### 6.4 Imposed loads, partitions and the seismic mass

| kPa | SP 20 (Russia) | TCVN 2737:2023 | Topic 6 (Iran) † | ECP 201 † | ASCE 7-22 | EN 1991-1-1 |
|---|---|---|---|---|---|---|
| Dwellings | **1.5** | **1.5** | 2.0 | 2.0 | 1.92 | 2.0 |
| Offices | **2.0** | **2.0** | 2.5 | 2.5–3.0 | 2.39 | 3.0 |
| Design value, dwellings | 1.5·1.3 = **1.95** | 1.5·1.3 = **1.95** | 1.6·2.0 = 3.2 | 1.6·2.0 = 3.2 | 1.6·1.92 = 3.07 | 1.5·2.0 = 3.0 |
| Design value, offices | 2.0·1.2 = **2.40** | 2.0·1.3 = **2.60** | 4.0 | 4.0–4.8 | 3.83 | 4.5 |
| Movable partitions | ≥ **0.5** | ≥ **1.0** | ≥ 1.0 | | 0.72 | 0.5–1.2 |
| Live load in the seismic mass | 0.8 × long-term part (0.35·Q) + 0.5 × short-term part ≈ **0.6·Q** (**to confirm** practice) | from TCVN 9386: ψE = φ·ψ2 (0.24·Q expected) | **20 %** (5th edition) | αL (0.25 / 0.5, **to confirm**) | storage 25 % only | 0.24·Q (offices) |
| Dead load in the seismic mass | **0.9 × design dead (γf 1.1) ≈ 0.99·D** | 1.0·D | 1.0·D | 1.0·D | 1.0·D | 1.0·D |
| Reduction | area φ1 (A1 9 m²) and storeys φ3 | same as SP 20 | (ASCE-type, to confirm) | | KLL area | αA, αn |

- **Russia and Vietnam ask the least on floors** (1.5 / 2.0 kPa), and with γf 1.2–1.3 their *design* live loads
  are 35–47 % below ASCE and EN.
- **Russia puts the most live load in the seismic mass** (about 60 % of Q against 20–30 % elsewhere).
- Vietnam's partition minimum (1.0) doubles Russia's (0.5).

### 6.5 Combinations, dead and imposed with G = Q = 1

| | SP 20 / SP 63 | TCVN 2737 / 5574 | Topic 9-1392 (Iran) | ECP 203-2020 † | ASCE 7 | EN 1990 6.10a/b |
|---|---|---|---|---|---|---|
| D + L (RC, Q ≥ 2 kPa) | 1.1 + 1.2 = **2.30** | 1.1 + 1.3 = **2.40** | 1.25 + 1.5 = **2.75** | 1.4 + 1.6 = **3.00** | **2.80** | **2.65** |
| D = 3L | **4.50** | **4.60** | **5.25** | **5.80** | **5.20** | **5.10** |
| Importance | × γn 1.0 / 1.1 (GOST 27751) | (QCVN 03 class, to confirm) | Ie only in seismic | | Ie only in seismic | KFI optional |
| Material side | Rb = Rbn/1.3, × γb1 0.9 long-term; Rs = Rsn/1.15 | same | φc 0.65, φs 0.85 | γc 1.5, γs 1.15 | φ 0.9 / 0.75 / 0.65 | γc 1.5, γs 1.15 |
| Seismic | 0.9·D + 0.8·Lsust + 0.5·Lshort + E | TCVN 9386 (EN) | D + 1.2L + 0.84E (1392) | 1.12D + αL + E (2007 form, to confirm) | 1.2D + Ev + Eh + L | G + E + ψ2Q |

The Russian family has the **lowest load factors** but the **highest effective material factor on
concrete** once γb1 = 0.9 applies: a long-term load on B25 sees 14.5·0.9 = 13.1 MPa, 1.42 below the 18.5 MPa
prism value and 1.53 below a 20 MPa cylinder — between EN with αcc = 1.0 (1.50) and αcc = 0.85 (1.76).
Comparisons of load factors alone mislead here even more than for ASCE against EN.

### 6.6 Concrete codes against ACI 318 and EN 1992

| Topic | SP 63 / TCVN 5574 | Topic 9 (1392, Iran) | ECP 203-2020 † | ACI 318-19 | EN 1992-1-1 |
|---|---|---|---|---|---|
| Strength measured on | **150 mm cube** (class B, 95 %) | cylinder f′c (C-classes) | **150 mm cube** fcu | cylinder f′c | cylinder fck |
| B25 / C20/25 in each | Rbn 18.5 prism, **Rb 14.5** | f′c 20 | fcu 25 | f′c 20 | fck 20 |
| Design compressive stress (B25 class) | **14.5 MPa** (0.73 of cylinder) | 0.85·0.65·20 = **11.1** | 0.45·25 = **11.2** | 0.85·20 = 17 × φ 0.9 = **15.3** | 0.85·20/1.5 = **11.3** |
| Block | Rb over x (x is the block height) | α1·φc·f′c over β1·c (CSA type, **to confirm**) | 0.67fcu/γc over 0.8c | 0.85f′c over β1·c | η·fcd over 0.8x |
| Ultimate strain | 0.0035 | 0.0035 to C50, 0.0028 from C70 | 0.003 (**to confirm**) | 0.003 | 0.0035 to C50 |
| Depth limit | **ξR = x/h0 ≤ 0.49 (A500), 0.54 (A400)**; × 0.70 at intensity 8, × 0.50 at 9 | (**to confirm**) | c/d ≤ (to confirm) | εt ≥ 0.005 for φ 0.9 (c/dt ≤ 0.375, block a/d ≤ 0.32) | x/d ≤ 0.45 (no redistribution) |
| Beam minimum steel | **0.10 %** of b·h0 | (**to confirm**) | 0.225√fcu/fy ≥ 1.1/fy (0.31 % at fcu 30, fy 400) | 0.28 % (f′c 30, fy 500) | 0.15 % |
| Column steel | **0.1 %–0.25 %** by slenderness (× 2 on the gross section if bars along the perimeter) to **6 %** (SP 14, A400/A500) | | (to confirm) | 1 %–8 % | 0.2 % (or 0.1NEd/fyd) to 4 % |
| Shear without stirrups | Qb ≥ **0.5·Rbt·b·h0** = 0.53 MPa (B25), no ρ, no size effect; up to 2.5·Rbt with c | (ACI-type, to confirm) | 0.16·√(fcu/γc) = **0.65 MPa** (fcu 25) | φVc/bd = 0.44 MPa (d 500, ρ 1 %, f′c 25) | 0.57 MPa |
| Strut / maximum shear | 0.3·Rb = **4.35 MPa** (B25) | | 0.7√(fcu/γc) ≤ 4.4 MPa | φ·0.83√f′c = 3.1 MPa | ν·fcd/(cotθ+tanθ) = 3.1–3.7 MPa (θ 45°, αcc 0.85–1.0) |
| Stirrup spacing | 0.5·h0 ≤ **300 mm** | | ≤ **200 mm** | d/2 ≤ 600 mm | 0.75·d |
| Transverse steel strength | **Rsw ≤ 300 MPa** | φs·fy | fy ≤ 420 | fyt ≤ 420 (550 for some) | fywd |
| Load duration on concrete | **γb1 = 0.9** for long-term loads | — | — | — | αcc 0.85–1.0 (NA) |
| Seismic detailing | SP 14 §6.7–6.8 (laps +30 %, ties h/2, ≤ 100 mm at joints) | Topic 9 seismic chapter (ACI 18 type) | ECP 203 chapter (to confirm) | Chapter 18 | EN 1998 §5 |

- **SP 63 is more lenient than ACI on the depth limit** (block depth up to 0.49·h0 for A500 against 0.32) and far
  more lenient on minimum steel (0.1 % against 0.28 %); **stricter** on transverse-steel strength (300 MPa cap)
  and stirrup spacing (300 mm), and it alone reduces concrete strength for sustained load.
- SP 14 compensates in seismic zones by cutting ξR to 0.70·ξR (intensity 8) and 0.50·ξR (9).
- **Topic 9 is the only one of the five with CSA-style material factors**; its design concrete stress (0.55·f′c)
  equals EN's (0.567·fck), and ACI's φ on the member gives 0.77·f′c in tension-controlled flexure.
- ECP 203, read on cube strength, has almost the EN and IS 456 design block (0.45·fcu ≈ 0.56·f′c).

### 6.7 Rules one code has and others leave silent

**From SP 14.13330.2018**
- two seismic levels with one map: elastic design at РЗ for all, nonlinear or limit-equilibrium checks at КЗ for
  important objects, with K0 1.2/2.0 and 1.1/1.5;
- hazard maps at 500, 1000 and 5000 years chosen by consequence (A, B, C) instead of an importance factor alone;
- the soil category shifting the design intensity by one ball, with a 0.7 factor for soil-only increases;
- reduction of the limiting compression-zone height ξR in seismic zones (0.85 / 0.70 / 0.50);
- working-condition factors on resistances under seismic loads (mtr 1.0–1.3, lower below −40 °C);
- vertical seismic load on light cantilevers with βη = 5, and on spans ≥ 24 m;
- laps 30 % longer in seismic zones; no lap splices from Ø20 regardless of seismicity;
- permafrost soil categories (frozen and thawed principles) in the site table.

**From SP 20.13330.2016 / TCVN 2737:2023**
- live-load reduction by storeys with separate formulas for light (A1 9 m²) and heavy (A2 36 m²) occupancies;
- a "reduced" long-term part of every live load (0.35), used for creep, deflection and the seismic mass;
- dynamic loads of 1.7 kPa at 2 Hz for dance floors, stages and stands;
- horizontal displacement limits under service wind by façade attachment (hs/300 to hs/700);
- fire-truck loads on podium roofs, helicopter pads and forklift impact (TCVN 2737:2023).

**From SP 63 / TCVN 5574**
- γb1 = 0.9 on concrete strength under long-term loads;
- a cap of 300 MPa on transverse reinforcement design strength;
- doubling of minimum steel for perimeter-reinforced and axially tensioned members.

**From GOST 27751**
- γn ≥ 1.2 for buildings over 250 m and spans over 120 m.

**From SP RK 2.03-30-2017***
- design acceleration as the larger of the 475-year value and ⅔ of the 2475-year value (a two-level hazard rule);
- drift limit expressed as ε·h/q with ε by façade connection.

**From Standard 2800 (5th)**
- a fourth importance class (0.8) with its own drift limit (0.025h);
- live-load share in the mass fixed by occupancy (20 % / 40 % / 100 %), including ordinary offices;
- a vertical spectrum built from the horizontal one with Cv and a max-direction factor Fmd;
- explicit minimum setback from the plot boundary (0.005 × storey height) for buildings up to 5 storeys or 18 m.

**From Topic 9 (Iran)**
- CSA-type material resistance factors with EN 1992 strain limits in an ACI-numbered code.

**From ECP 201**
- a 0.7 factor between R-amplified and real inelastic displacements (EN uses qd = q).

---

## 7. What an implementer must do, code by code

| Code | Profile on | Data | Hooks |
|---|---|---|---|
| GOST 27751-2014 | **new Russian basis profile** | KS classes, γn table | γn multiplier on effects; 1.2 rule over 250 m / 120 m |
| SP 20.13330.2016 | **new Russian loads profile** | Table 8.3, Table 7.1 γf, γf live 1.3/1.2, Sg and w0 zone tables, ψ sets, Annex D/L limits | basic combination on design values with ψl/ψt ordering by influence; φ1–φ4 reductions; long-term part 0.35; mean + pulsation wind |
| SP 14.13330.2018 | **new seismic profile** | OSR-2015 A/B/C intensities (Annex A city list), Table 4.1 soil shifts, K0, K1, Kψ, mtr, A per ball | β(T) with T^−0.5 tail and 0.8 floor; S = K0·K1·m·A·β·Kψ·η; SRSS with the 0.9 correlation rule; 90 % / 75 % mass; nc 0.9/0.8/0.5 combination; 0.1B eccentricity; ξR reduction passed to the concrete profile; flag "no drift limit" |
| SP 63.13330.2018 | **new concrete profile (own format)** | Rbn/Rb/Rbt by class, Rs/Rsc/Rsw by bar class, γb1, εb2 | design-resistance format (no φ); ξR; inclined-section shear with search over c; minimum steel by slenderness; group 2 crack and deflection |
| SP 16.13330.2017 | **new steel profile** | γm table, Ryn/Run by steel grade, γc | own buckling and LTB; mtr from SP 14 |
| SP RK 2.03-30-2017* | **on the SP 14 profile** (soil categories) with EN-type spectrum code | ag475/ag2475 maps, S(agR), TC, q table, γIh, ε | ag = max(ag475, ⅔ag2475); Sd = 2.5ag/q with β 0.2; drift ε·h/q |
| ShNK 2.01.03-19, SN KR 20-02:2024 | SP 14 lineage (to confirm) | read first | read first |
| TCVN 2737:2023 | **on the SP 20 profile** | Table 4, partitions 1.0, γf live 1.3, W0 zones | override wind with 3 s/20-year W0, γT 0.852, Kz = 2.01(z/zg)^(2/α), Gf, γf 2.1 |
| TCVN 9386-1:2025 | **EN 1998-1 profile** (Stabileo has the recommended values) with a Vietnamese annex | agR from QCVN 02:2022 (by commune), γI, ground parameters, low-seismicity thresholds | read the 2025 text first; decide what the 2475-year Ss/S1 table is for |
| TCVN 5574:2018 | **on the SP 63 profile** (2012 + 2016 values) | CB240–CB500 Rs/Rsc | none beyond SP 63 |
| Standard 2800 5th | **ASCE 7-16 profile** (also needed for SNI 1726 and BCP 2021) | Iranian Ss/S1 grids, Fs/F1, Ie, Ru/Ω0/Cd/Hm, ρ, drift table, mass % | TL 6 s; Cmin; 1.4 period cap; drift by importance group; vertical Cv·Fmd spectrum |
| Standard 2800 4th | own (A·B·I/R) | A zones, B1 parameters by soil and zone, N, Ru | B1·N spectrum (read the official text first) |
| Topic 6 (1398) | ASCE 7-type combinations (to confirm) | live loads | read first |
| Topic 9 (1399) | **ACI 318-14 profile** with a CSA-type material-factor variant | φc, φs, α1/β1 (to confirm), εcu by class | material-factor format switch in the ACI engine |
| ECP 201 | **EN 1998-1 profile** with Egyptian values | zones and ag, spectrum types by region, γ, R | ds = 0.7·R·de; R in place of q |
| ECP 203-2020 | own (cube strength), shares the "cube" switch with IS 456 | γc 1.5, γs 1.15, qcu formulas, μmin | √(fcu/γc) shear family; 200 mm stirrup spacing |

**Profiles Stabileo does not have yet and these codes need:** the whole Russian format (SP 20, SP 14, SP 63,
SP 16, GOST 27751) — a design-resistance concrete engine distinct from ACI's φ and EN's γ; ASCE 7-16 (Iran 5th,
also needed by Indonesia and Pakistan); a cube-strength concrete switch (shared with IS 456 and ECP 203); a
CSA-type material-factor variant for the ACI engine (Topic 9).

**Order inside the package (doc 15 §5.2 #10 and #12):** GOST 27751 + SP 20 → SP 63 (with TCVN 5574 as the
second source, which halves the cost of Vietnam) → SP 14 → TCVN 2737 overrides → TCVN 9386 on the EN profile →
SP RK. Iran and Egypt wait for the RTL work; for Iran the 5th edition goes first because it reuses ASCE 7-16.

---

## 8. SOURCES

Kind follows METHOD.md: official (issuer or government), legal (gazette or legal repository, including the free
Russian legal databases), university, handbook (manual, commentary, worked example, issuer's draft), thirdParty.
"Read" means the file was opened in this audit; "listing" means only a search result, catalogue or index page was
seen; "refused" means the server refused this audit's connection.

| # | Code / item | Source | Kind | Access | URL | Status |
|---|---|---|---|---|---|---|
| RU-1 | SP 14.13330.2018, base text | IISEE World List 2024 (BRI Japan) copy of the official print | university | free | https://iisee.kenken.go.jp/worldlist/46_Russia/Russia_1.SP-14.13330.2018.pdf | read |
| RU-2 | IISEE Russia entry (editions, FCS as distributor) | IISEE | university | free | https://iisee.kenken.go.jp/worldlist/Web/46_Russia.htm | read |
| RU-3 | SP 63.13330.2018 with Amendments 1–2 (ConsultantPlus export, ed. 2021-12-20) | Polus user documentation (ReadTheDocs) | legal (ConsultantPlus text) | free | https://polus-user-doc.readthedocs.io/ru/latest/_downloads/67d12d468c6e14005fece129728dcbc8/24.%20%D0%A1%D0%9F%2063.13330.2018.%20%D0%A1%D0%B2%D0%BE%D0%B4%20%D0%BF%D1%80%D0%B0%D0%B2%D0%B8%D0%BB.%20%D0%91%D0%B5%D1%82%D0%BE%D0%BD%D0%BD%D1%8B%D0%B5%20%D0%B8%20%D0%B6%D0%B5%D0%BB%D0%B5%D0%B7%D0%BE%D0%B1%D0%B5%D1%82%D0%BE%D0%BD%D0%BD%D1%8B%D0%B5%20%D0%BA%D0%BE%D0%BD.rtf | read |
| RU-4 | SP 20.13330.2016 with Amendments 1–3 (ed. 2020-12-30) | same site | legal (ConsultantPlus text) | free | https://polus-user-doc.readthedocs.io/ru/latest/_downloads/4449052feb154be04d2aa6c01cbe9f2f/5.%20%D0%A1%D0%9F%2020.13330.2016.%20%D0%A1%D0%B2%D0%BE%D0%B4%20%D0%BF%D1%80%D0%B0%D0%B2%D0%B8%D0%BB.%20%D0%9D%D0%B0%D0%B3%D1%80%D1%83%D0%B7%D0%BA%D0%B8%20%D0%B8%20%D0%B2%D0%BE%D0%B7%D0%B4%D0%B5%D0%B9%D1%81%D1%82%D0%B2%D0%B8%D1%8F.%20%D0%90%D0%BA%D1%82%D1%83%D0%B0.rtf | read |
| RU-5 | SP 16.13330.2017 with Amendments 1–4 (ed. 2021-12-15) | same site | legal (ConsultantPlus text) | free | https://polus-user-doc.readthedocs.io/ru/latest/_downloads/2f38a46928bdb7a3b8dd88a29380b03c/4.%20%D0%A1%D0%9F%2016.13330.2017.%20%D0%A1%D0%B2%D0%BE%D0%B4%20%D0%BF%D1%80%D0%B0%D0%B2%D0%B8%D0%BB.%20%D0%A1%D1%82%D0%B0%D0%BB%D1%8C%D0%BD%D1%8B%D0%B5%20%D0%BA%D0%BE%D0%BD%D1%81%D1%82%D1%80%D1%83%D0%BA%D1%86%D0%B8%D0%B8.%20%D0%90%D0%BA%D1%82%D1%83%D0%B0%D0%BB%D0%B8.rtf | read |
| RU-6 | GOST 27751-2014 (γn table, foreword) | meganorm | legal | free | https://meganorm.ru/Data2/1/4293767/4293767358.htm | read |
| RU-7 | GOST 27751-2014 Amendment 1 (in force 2023-02-01) | meganorm | legal | free | https://meganorm.ru/mega_doc/norm/prikaz/13/izmenenie_N_1_gost_27751-2014_nadezhnost_stroitelnykh.html | listing |
| RU-8 | GOST 27751 correction 2026-04-20 | stroyinf | legal | free | https://files.stroyinf.ru/Index/58/58469.htm | listing |
| RU-9 | Order 430/pr of 2022-05-30 approving SP 20 Amendment 4 | pravo.ppt.ru | legal | free | https://pravo.ppt.ru/prikaz/minstroy/n-430-pr-268359 | read (order only) |
| RU-10 | SP 20 Amendment 6 draft (2024) | NormaCS | handbook (draft listing) | free | https://www.normacs.info/projects/11799 | read |
| RU-11 | New SP "Loads and actions. Design rules" draft (2025) | NormaCS | handbook (draft listing) | free | https://www.normacs.info/projects/12444 | read |
| RU-12 | Cancellation of SP 14 Amendment 1 and OSR-2016 (2021-03-15) | NormaCS news | thirdParty | free | https://www.normacs.info/news/67183 | read |
| RU-13 | SP 14 Amendment 1 text (OSR-2016) | meganorm | legal | free | https://meganorm.ru/Data2/0/4294789/4294789771.htm | listing |
| RU-14 | Order 309/pr approving SP 14.13330.2018 | legalacts.ru | legal | free | https://legalacts.ru/doc/prikaz-minstroja-rossii-ot-24052018-n-309pr-ob-utverzhdenii/ | listing |
| RU-15 | Order 717/pr (SP 63 Amendment 1) | rulaws.ru | legal | free | https://rulaws.ru/acts/Prikaz-Minstroya-Rossii-ot-22.11.2019-N-717_pr | listing |
| RU-16 | Government decree 985 of 2020-07-04 (mandatory list) | Garant | legal | free | https://www.garant.ru/products/ipo/prime/doc/74257052/?prime | read (garbled encoding) |
| RU-17 | SP 16 Amendment 5 (2023) | russiangost.com | thirdParty | listing | https://www.russiangost.com/p-441026-amendment-5.aspx | read |
| RU-18 | SP 16 with Amendments 1–5 | Garant | legal | free | https://base.garant.ru/408556499/ | listing |
| RU-19 | docs.cntd.ru (Kodeks) for all SPs | Kodeks | legal | free | https://docs.cntd.ru/document/456044318 | refused |
| KZ-1 | SP RK 2.03-30-2017* (bilingual, with amendments) | KazNIISA (state research institute, the developer) | official | free | https://kazniisa.kz/wp-content/uploads/2023/04/СП-РК-2.03-30-2017-Строительство-в-сейсмических-зонах-изм86-1.pdf | read |
| KZ-2 | SN KR 20-02:2018 (Kyrgyzstan) | KazNIISA | thirdParty (foreign institute) | free | https://kazniisa.kz/wp-content/uploads/2023/04/СН-КР-20-02-2018-рус_-11.06.21.pdf | listing |
| KZ-3 | Kyrgyz amendments to SN KR 20-02:2024 | kaktus.media | thirdParty (press) | free | https://kaktus.media/doc/546471_v_kyrgyzstane_predlagaut_obnovit_normy_seysmostoykogo_stroitelstva._chto_izmenitsia.html | listing |
| KZ-4 | Uzbekistan norms list (KMK 2.01.03-19) | Ministry of Construction, gov.uz | official | free | https://gov.uz/oz/mc/pages/shaharsozlik-normalari-va-qoidalari | listing |
| VN-1 | TCVN 2737:2023 | HCDC (company) | thirdParty | free | https://www.hcdc.com.vn/upload/cdn/files/TCVN%202737%202023.pdf | read |
| VN-2 | TCVN 2737:2023 | TNUT university repository | university | free | https://thuvienso.tnut.edu.vn/bitstream/123456789/1151/1/TCVN%202737-2023%20Tai%20trong%20va%20tac%20dong_ketcaupro.com.pdf | listing |
| VN-3 | TCVN 2737:2023 user guide, part 1 | IBST (drafter) | handbook | free | https://ibst.vn/upload/documents/file_upload/1746602171Huong-dan-TCVN-2737-2023-Phan-1-.pdf | refused |
| VN-4 | TCVN 5574:2018 | TNUT university repository | university | free | https://tailieuso.tnut.edu.vn/bitstream/123456789/1173/1/%5b2%5d%20TCVN5574-2018%20pdf.pdf | read |
| VN-5 | TCVN 9386-1:2025 record | thuvienphapluat | legal | paid / refused | https://thuvienphapluat.vn/TCVN/Xay-dung/TCVN-9386-1-2025-Thiet-ke-ket-cau-chiu-dong-dat-Phan-1-Quy-dinh-chung-cho-nha-922314.aspx | refused |
| VN-6 | TCVN 9386-5:2025 record (replaces 9386:2012; BS EN 1998-5 basis) | hethongphapluat | legal | paid | https://hethongphapluat.com/tieu-chuan-quoc-gia-tcvn-9386-5-2025-ve-thiet-ke-ket-cau-chiu-dong-dat-phan-5-nen-mong-ket-cau-chan-va-cac-van-de-dia-ky-thuat.html | read (summary) |
| VN-7 | TCVN 9386-1:2022 draft (BS EN 1998-1:2004 basis) | IBST | handbook (draft) | free | https://ibst.vn/upload/documents/file_upload/1651716243TCVN-9386-1-2022-05-5.pdf | refused |
| VN-8 | Decision 4647/QĐ-BKHCN (2025) | luatvietnam | legal | members | https://luatvietnam.vn/xay-dung/quyet-dinh-4647-qd-bkhcn-2025-cong-bo-tieu-chuan-quoc-gia-ve-thi-cong-ket-cau-khoi-xay-va-thiet-ke-ket-cau-chiu-dong-dat-424170-d1.html | listing |
| VN-9 | Decision 3560/QĐ-BKHCN (2012; TCVN 9386-1/-2:2012, 9379:2012) | luatvietnam | legal | free | https://luatvietnam.vn/khoa-hoc/quyet-dinh-3560-qd-bkhcn-bo-khoa-hoc-va-cong-nghe-78140-d1.html | read |
| VN-10 | QCVN 02:2022/BXD (official) | Ministry of Construction | official | free | https://dns1.moc.gov.vn/Images/editor/files/Quy%20Chu%E1%BA%A9n/QCKTQG_s%E1%BB%91%20li%E1%BB%87u%20%C4%91i%E1%BB%81u%20ki%E1%BB%87n%20t%E1%BB%B1%20nhi%C3%AAn%20d%C3%B9ng%20trong%20x%C3%A2y%20d%E1%BB%B1ng(1).pdf | refused |
| VN-11 | Circular 02/2022/TT-BXD with QCVN 02:2022 | Tra Vinh Department of Construction | official | free | https://sxd.travinh.gov.vn/SiteFolders/sxd/1449/Thong%20tu%20so%2002-2022-tt-bxd_qcvn.pdf | refused |
| VN-12 | QCVN 02 amendment draft 01:202x | IBST | handbook (draft) | free | https://ibst.vn/upload/documents/file_upload/1770624570-Sua-doi-01-202x-QCVN02_IBST-.pdf | listing |
| IR-1 | Standard 2800, 5th edition (BHRC Z-1166, 1405) | ISSS mirror of the official PDF | official (BHRC text, society mirror) | free | https://www.isss.ir/Files/content/Media/Standard2800-Rv05.pdf | read |
| IR-2 | 5th-edition circular 1405/49981 and in-force date | ISSS news | thirdParty (professional society) | free | https://www.isss.ir/fa/news/standard2800-ver5 | read |
| IR-3 | Spectral-acceleration maps (attachments) | ISSS mirror | official (BHRC) | free | https://www.isss.ir/Files/content/Media/Standard2800-Rv05(Attachments).rar | listing (not opened) |
| IR-4 | IISEE Iran entry (editions, free BHRC PDF) | IISEE | university | free | https://iisee.kenken.go.jp/worldlist/Web/28_Iran.htm | read |
| IR-5 | Standard 2800, 3rd edition (2007) in English | IISEE | university | free | https://iisee.kenken.go.jp/worldlist/26_Iran/Iran%20National%20Seismic%20Code_2007_3rd%20Version_English.pdf | listing |
| IR-6 | 4th edition N factor (near-fault) | arXiv 1907.03234 | university | free | https://arxiv.org/pdf/1907.03234 | read (qualitative) |
| IR-7 | Topic 9, 4th edition (1392) | University of Sistan and Baluchestan | university | free | https://www.usb.ac.ir/FileStaff/5183_2020-2-10-16-24-43.pdf | read |
| IR-8 | Topic 9, 1399 errata (load factors 9-7-1) | Noavar publisher | thirdParty | free | https://noavarpub.com/download/43302980 | read |
| IR-9 | Topic 6 (1398) contents | shenasname.ir | thirdParty | free | https://shenasname.ir/rah/79644-%D9%85%D8%A8%D8%AD%D8%AB-%D8%B4%D8%B4%D9%85-%D9%85%D9%82%D8%B1%D8%B1%D8%A7%D8%AA-%D9%85%D9%84%DB%8C-%D8%B3%D8%A7%D8%AE%D8%AA%D9%85%D8%A7%D9%86 | listing |
| IR-10 | National Building Regulations portal | Ministry of Roads (inbr.ir) | official | free | https://inbr.ir/%D9%85%D8%A8%D8%A7%D8%AD%D8%AB-%D9%85%D9%82%D8%B1%D8%B1%D8%A7%D8%AA-%D9%85%D9%84%DB%8C/ | refused |
| IR-11 | BHRC publications site | BHRC | official | free | http://pub.bhrc.ac.ir | refused |
| EG-1 | ECP 201 seismic: zones 1/3/5B ag, Cairo 0.15 g, 0.2·ag floor, 1.2 × T cap, 0.7·R displacements | WIT Transactions vol. 126 | university | free | https://www.witpress.com/Secure/elibrary/papers/SU12/SU12033FU1.pdf | read |
| EG-2 | ECP 201-2012 Port Said example (S, TB, TC, TD, R 5, Ct 0.075) | Open Journal of Civil Engineering 2016 | university | free | https://scirp.org/pdf/OJCE_2016031415071255.pdf | read |
| EG-3 | Decree 550 of 2024 adopting the English ECP 203-2020; decree 612 of 2020 | alberonsy.com transcription | thirdParty (legal blog) | free | https://alberonsy.com/?p=4909 | read |
| EG-4 | Decree 431 of 2011 (ECP 201 in force 2011-10-30) | manshurat.org | legal | free | https://manshurat.org/node/10475 | listing |
| EG-5 | ECP 203-2020 shear clauses (printed pp. 4-16 to 4-22) | GitHub PR (calculator audit) | thirdParty | free | https://github.com/engahmed121314/civileg2/pull/79 | read |
| EG-6 | ECP 203-2020 catalogue record | Nile/NGU library | university | listing | https://lib-catalog.ngu.edu.eg/bib/1734 | listing |
| EG-7 | IISEE Egypt entry (1988 regulation only) | IISEE | university | free | https://iisee.kenken.go.jp/worldlist/Web/16_Egypt.htm | read |
| EG-8 | HBRC (publisher) | HBRC | official | paid | http://www.hbrc.edu.eg | refused |

**Three-source status today.** Nothing reaches weight 6 yet. Closest:
- **SP 63 values**: ConsultantPlus SP 63-2018 (legal) + TCVN 5574:2018 (university copy of a derived official
  standard) agree on Rb, Rbt, Rs (except A400 340 vs CB400-V 350, an amendment difference) — a third legal copy
  (Garant, meganorm) closes it;
- **SP 20 combinations and reductions**: ConsultantPlus SP 20 + TCVN 2737:2023 (transcription);
- **Standard 2800 5th**: one official PDF; BHRC's own site and the std2800.ir maps are the next sources;
- **SP 14**: IISEE copy of the base print; a legal database copy with the amendment history is needed to settle
  Amendments 2–5.

**Not to be used:** Scribd and slideshare copies of ECP 201 and ECP 203; the atnasr.ir copy of Standard 2800
(third-party); kupdf / pdfcoffee copies of any of these codes. None was opened.

**Purchase or request list for this family:**
1. ECP 201 (2012) and ECP 203-2020 (English, 2024) from HBRC — no legal free copy found.
2. TCVN 9386-1:2025 from the Vietnam standards agency (or a legal database subscription) — needed for the
   Vietnamese annex values; QCVN 02:2022/BXD is official and free but its server must be reached from another
   network.
3. Topic 6 (1398) and Topic 9 (1399) — official PDFs exist on inbr.ir (refused from this network); try another
   network before buying.
4. A Kodeks/Garant consolidated text of SP 14.13330.2018 to fix which of Amendments 2–5 are in force.
