# South and Southeast Asia, and Saudi Arabia: map of the building codes

Audit of 2026-11-29, following `docs/codes/METHOD.md` of the stabileo-code-audit worktree
(steps 1 to 3: find, evaluate, analyse against the mother; step 4 started). Nothing here is implemented in
Stabileo yet, so every code below is **not yet** in the "What Stabileo implements" sense.

How to read the status marks:
- **read**: the value was read in the official or legal text cited (one source, weight 3 or 2);
- **cross-read**: read in two independent sources;
- **to confirm**: from a secondary source, a draft, an older edition or memory of the code. It must not be
  encoded as `checked` until the official text is read;
- clause numbers are those of the edition named. Values are short numbers only; no text is reproduced.

Units: kN/m² = kPa; 1 psf = 0.04788 kN/m²; 1 mph = 0.447 m/s.

**One trap applies to all of India:** IS codes give concrete strength as `fck`, the characteristic strength
of a **150 mm cube**. M25 means fck = 25 MPa on cubes, which is roughly a 20 MPa cylinder (f′c or EN fck).
Every comparison below that puts IS next to ACI or EN says which strength it uses.

---

## 0. What is in force on 2026-11-29, and what changed in 2024–2026

| Country | Code (role) | In force today | Legal instrument | Pending or recent |
|---|---|---|---|---|
| India | IS 875 Parts 1, 2 (1987), 3 (2015), 5 (1987); IS 1893 (Part 1):2016; IS 456:2000; IS 13920:2016; IS 800:2007 | Yes | BIS standards (BIS Act 2016). They are voluntary by themselves; they bind through the National Building Code of India 2016 (SP 7), Part 6 Section 1, and the state and municipal building bye-laws that adopt the NBC (model: MoHUA's Model Building Bye-Laws 2016) | **IS 1893 (Part 1):2025** (seventh revision, with a Zone VI) was notified in November 2025 and **withdrawn in March 2026** after a Cabinet Secretariat direction; the 2016 edition applies again (§1.4). A draft IS 800 (fourth revision) circulated in 2025. NBC revision under way. |
| Indonesia | SNI 1726:2019 (seismic), SNI 1727:2020 (loads), SNI 2847:2019 (concrete), SNI 1729:2020 (steel) | Yes | BSN decrees 693/KEP/BSN/12/2019 (SNI 1726, **read**) and 694/KEP/BSN/12/2019 (SNI 2847, **read**); 235/KEP/BSN/7/2020 for SNI 1727 and 232/KEP/BSN/7/2020 for SNI 1729 (secondary sources disagree on which number is which, **to confirm**). SNIs bind through the building regulations under the Buildings Law (PP 16/2021, **to confirm** the article) | None found |
| Pakistan | BCP-SP 2007 (seismic) notified; **BCP 2021** (whole building code, on IBC 2021 / ASCE 7-16 / ACI 318-19) published by PEC | **Disputed.** The only notification found is S.R.O. 971(I)/2008 (2008-09-08), which makes the **Seismic Provisions 2007** binding through PEC's bye-laws. PEC prints it in front of BCP 2021 with a note that the code "has been updated"; secondary sources say BCP 2021 was approved by PEC's Governing Body but no new gazette notification was found | S.R.O. 971(I)/2008 under the PEC Act 1976, s. 25 (**read**, reproduced in BCP 2021) | A gazette notification of BCP 2021 (not found) |
| Philippines | NSCP 2015, 7th edition, Volume I | Yes | Referral code of the National Building Code, PD 1096; published by ASEP (adopting DPWH issuance **to confirm**) | The **NSCP 8th edition** was launched as an overview at ASEP's SMART 2024 convention (**read** in the programme); no publication or adoption for permits found. A 2026 paper calls its seismic provisions "proposed". |
| Bangladesh | BNBC 2020 | Yes | S.R.O. No. 55-Law/2020 (notification dated 2020-02-18) under s. 18A of the Building Construction Act 1952; published in the Bangladesh Gazette 2021-02-11; "comes into force at once"; repeals BNBC 2006 (**read**) | Enforcement by the Bangladesh Building Regulatory Authority (BBRA) |
| Saudi Arabia | SBC 2024, including SBC 301 (loads, seismic, wind) and SBC 304 (concrete) | Yes, mandatory from **2025-06-30**; 180-day transition from January 2025, projects approved under SBC 2018 may continue (secondary sources, **to confirm** against the SBCNC notice) | Saudi Building Code Law (Royal Decree, 2017) and its implementing regulations; Saudi Building Code Center / SBCNC | — |

Three traps follow from the table:
1. **India:** the BIS "Know your standard" record for IS 1893 (Part 1):2016 now prints the **2025 title**
   ("Design Earthquake Hazard and Criteria for Earthquake-Resistant Design of Structures, Part 1 General
   Provisions, Seventh Revision") under the 2016 number, with "no amendment issued", while the legal copy of
   the 2016 text carries Amendments 1 (2017) and 2 (2020). The official database is inconsistent after the
   withdrawal; implementers must encode the **2016 text with both amendments**.
2. **Pakistan:** a Stabileo profile called "BCP 2021" is defensible as the published code, but a project
   whose authority enforces only the notified text needs **BCP-SP 2007** (UBC 97 lineage), which is a
   different seismic method. Both profiles are needed; the project picks.
3. **ASCE 7 edition:** Indonesia and Pakistan follow **ASCE 7-16**, not 7-22 (§7). Saudi SBC 301-2024's mother
   edition could not be confirmed (SBC 301-2018 followed ASCE 7-10 with parts of 7-16).

---

## 1. India

India has its own lineage. IS 456 and IS 800 are limit-state codes with partial factors on materials, closer
in format to the British CP 110 / BS 8110 and EN 1993 than to ACI; IS 1893 has its own zone-factor spectrum.
Every IS code below is free: from the BIS standards portal with registration ("indigenous" standards are free
to download; adoptions of ISO/IEC are not), and as legal copies on Public.Resource.Org and archive.org.

### 1.1 IS 875: design loads other than earthquake

**Identity**

| Part | Edition | Status | Free legal copy |
|---|---|---|---|
| Part 1 Dead loads, unit weights | 1987 (reaffirmed) | in force | PRO `is.875.1.1987` |
| Part 2 Imposed loads | 1987, 1 amendment | in force | PRO `is.875.2.1987` (**read**) |
| Part 3 Wind loads | 2015 (third revision), Amd. 1 (April 2016), Amd. 2 (June 2020) | in force | archive.org `gov.in.is.875.3.2015` (**read**, with both amendments) |
| Part 4 Snow | 1987 | in force | PRO |
| Part 5 Special loads and combinations | 1987, 1 amendment | in force | PRO `is.875.5.1987` (**read**) |

Issuer: BIS, committee CED 37 (Structural Safety). Mother: none (own lineage). Scope by role: unit weights,
imposed loads, wind, snow, combinations (working-stress sets; factored sets live in IS 456 Table 18 and IS 800
Table 4).

**Part 2, imposed loads (read in the PRO copy)**

| Use (Table 1), kN/m² | UDL | Concentrated |
|---|---|---|
| Dwellings: all rooms and kitchens | 2.0 | 1.8 kN |
| Dwellings: corridors, stairs | 3.0 | 4.5 kN |
| Offices, rooms with separate storage | 2.5 | 2.7 kN |
| Offices, rooms without separate storage | 4.0 | 4.5 kN |
| Office corridors, lobbies, stairs | as the floor served, ≥ 4.0 | 4.5 kN |
| Roof ≤ 10°, access provided (Table 2) | 1.5 | |
| Roof ≤ 10°, no access | 0.75 | |

- Concentrated loads act on 0.3 × 0.3 m for local effects (§3.1.1).
- **Light partitions** (§3.1.2): UDL ≥ one third of the weight per metre run of the partitions, minimum
  1.0 kN/m², valid while the partition weighs ≤ 1.5 kN/m² of wall and ≤ 4.0 kN per metre.
- **Reduction by storeys carried** (§3.2.1), for columns, walls, piers and foundations: 1 floor 0 %, 2 floors
  10 %, 3 floors 20 %, 4 floors 30 %, 5 to 10 floors 40 %, over 10 floors 50 %. Not for storage, warehouses,
  garages or machinery; floors at ≥ 5.0 kN/m² may be reduced only down to what 5.0 kN/m² unreduced would give.
- **Reduction for beams** (§3.2.2): 5 % per 50 m² supported, up to 25 %, not on roofs or partitions.

**Part 3 (2015), wind (read)**

- Basic speed Vb: 3-second gust, 10 m, open terrain (category 2), **50-year** return period (§6.2); zones
  33, 39, 44, 47, 50 and 55 m/s. Amendment 2 (2020) **deleted the map from IS 875-3** and points to Fig. 1 of
  NBC 2016 Part 6 Section 1; Annex A lists cities (Delhi 50, Mumbai 44, Chennai 50, Kolkata 50, Bengaluru 33,
  Ahmedabad 39 m/s).
- Vz = Vb·k1·k2·k3·k4 (§6.3): k1 risk coefficient, k2 terrain and height, k3 topography, **k4 importance factor
  for the cyclonic belt** (60 km wide on the east coast and Gujarat): 1.30 post-cyclone emergency structures,
  1.15 industrial, 1.00 others (§6.3.4).
- pz = **0.6·Vz²** N/m² (§7.2; the note says 0.6 reflects average Indian air conditions).
- pd = Kd·Ka·Kc·pz, and **pd ≥ 0.70·pz** (§7.2). Kd = 0.90 for buildings, 1.0 for circular forms and **1.0 in
  cyclone regions** (§7.2.1). Ka area averaging: 1.0 at ≤ 10 m², 0.9 at 25 m², 0.8 at ≥ 100 m² (Table 4).
  Kc combination factor, 0.9 where several surfaces act together (§7.3.3.13).

**Against ASCE 7:** own lineage. Values change (0.6 against 0.613; 50-year gust against ASCE's 700-year
strength level, so IS wind takes a load factor of 1.5); new procedures (k4, Ka, Kc).

### 1.2 IS 456:2000, plain and reinforced concrete (fourth revision)

| | |
|---|---|
| Issuer | BIS, CED 2 (Cement and Concrete) |
| Edition | 2000 with Amendments 1 (June 2001) to 6 (April 2024); reaffirmed (BIS tables show 2021). The PRO copy carries Amendments 1 and 2 only. A fifth revision is in preparation. |
| Mother | Own lineage (limit state with partial factors, in the British CP 110 / BS 8110 family). Not ACI, not EN. |
| Access | Free: BIS portal; PRO `is.456.2000` (**read**) |

**Design basis (read in the PRO copy)**
- Partial factors on materials: **γm = 1.5 on concrete**, applied on top of 0.67·fck for strength in the
  structure; **γm = 1.15 on steel** (§38.1(c), (e)). Design steel stress 0.87·fy.
- Flexure (§38.1, Fig. 22): rectangular-parabolic stress block with resultant **0.36·fck·b·xu** acting at
  **0.42·xu**; εcu = 0.0035; steel strain at failure ≥ 0.87·fy/Es + 0.002.
- Limiting neutral axis xu,max/d: **0.53 (Fe 250), 0.48 (Fe 415), 0.46 (Fe 500)** (note to §38.1). Sections
  beyond it are doubly reinforced, not allowed to be over-reinforced.
- Short axial column (§39.3): Pu = **0.4·fck·Ac + 0.67·fy·Asc** when e_min ≤ 0.05·D; helical columns ×1.05
  (§39.4).
- Minimum eccentricity (§25.4): l/500 + D/30, ≥ 20 mm (**to confirm** the clause wording; standard value).
- Load factors (Table 18): ULS 1.5(DL + IL); 1.5(DL + WL) or 0.9DL + 1.5WL; 1.2(DL + IL + WL). SLS 1.0,
  and 1.0DL + 0.8IL + 0.8WL (**to confirm** against Amendment 1, which edits Table 18 col. 4).
- Beam steel (§26.5.1.1): minimum **As/(b·d) = 0.85/fy**; maximum 0.04·b·D, compression also ≤ 0.04·b·D.
- Slab minimum (§26.5.2.1): 0.15 % mild steel, **0.12 %** high-strength bars.
- Column steel (§26.5.3.1): **0.8 % to 6 %** of the gross section (4 % recommended).
- Shear (Table 19, design τc with γm included): M25 at 100·As/(b·d) = 1.00 → **0.64 MPa**, M30 → 0.66 MPa;
  maximum τc,max (Table 20): M20 2.8, M25 3.1, M30 3.5 MPa; slabs get a depth factor k up to 1.3 (§40.2.1.1)
  and half τc,max (§40.2.3.1). **No size effect in beams.** Minimum stirrups in all beams (§26.5.1.6,
  Asv/(b·sv) ≥ 0.4/(0.87·fy), **to confirm** the exemptions), spacing ≤ 0.75·d and 300 mm.
- Deflection: span/depth 7 cantilever, 20 simply supported, 26 continuous, modified by steel ratio (§23.2.1);
  limits span/250 total, span/350 or 20 mm after partitions (**to confirm** clause numbers).
- Covers by exposure (Table 16): mild 20, moderate 30, severe 45, very severe 50, extreme 75 mm; minimum grade
  M20 for reinforced concrete (Table 5) (**to confirm** values in the amended table).
- **Working stress design** is kept as Annex B, with permissible stresses (Table 23: M25 at 1 % → 0.30 MPa).

### 1.3 IS 13920:2016, ductile design and detailing (first revision)

| | |
|---|---|
| Edition | 2016, Amendments 1 (September 2017) and 2 (November 2020); reaffirmed 2021 |
| Access | Free: BIS portal; archive.org `gov.in.is.13920.2016` (**read**, with both amendments) |
| Scope | Mandatory for all RC structures in Seismic **Zones III, IV and V**; optional in Zone II (§1.1) |

Values (read):
- Concrete ≥ M20, **M25 for buildings over 15 m in Zones III to V** (§5.2).
- Steel (§5.3.1 as rewritten by Amd. 2): elongation ≥ 14.5 %; ultimate / 0.2 % proof between 1.15 and 1.25;
  grades 415, 500 or 550 MPa only. Actual proof strength ≤ 1.2 × characteristic (§5.3.2).
- Beams: b/D preferably > 0.3, b ≥ 200 mm, D ≤ clear span/4 (§6.1); at least 2 bars of 12 mm top and bottom;
  ρmin = 0.24·√fck/fy on each face (§6.2.1, **to confirm** the expression, garbled in OCR); **ρmax = 0.025**
  (§6.2.2); hoops near ends at ≤ d/4, 6·db, 100 mm (Amd. 1); hook extension 8·db ≥ 75 mm (Amd. 1).
- Columns: rules apply when factored axial stress > 0.08·fck; axial stress limited to **0.40·fck** in seismic
  combinations (§7.1); minimum dimension **≥ 20 × largest beam bar diameter and ≥ 300 mm** (§7.1.1, Amd. 1);
  aspect ratio ≥ 0.4 (Amd. 1).
- **Strong column, weak beam: ΣMc ≥ 1.4·ΣMb** (§7.2.1); otherwise the column is a gravity column only.
- Special confining zone length ≥ max(D, l/6, 450 mm) and hoop spacing ≤ b/4, 6·db, 100 mm (**to confirm**).
- Walls: boundary elements where compressive stress exceeds 0.2·fck (§10.4.1, standard value **to confirm**).

### 1.4 IS 1893 (Part 1):2016, earthquake-resistant design (sixth revision), and the 2025 episode

**Identity**

| | |
|---|---|
| Issuer | BIS, CED 39 (Earthquake Engineering) |
| Edition in force | 2016, with Amendment 1 (September 2017) and Amendment 2 (November 2020); reaffirmed 2021 |
| Legal force | Through NBC 2016 Part 6 and state bye-laws; IS 13920 and IS 800 seismic clauses bind with it (§6.3.1.1) |
| Access | Free: BIS portal; archive.org `gov.in.is.1893.1.2016` (**read**, with both amendments) |

**What happened to IS 1893 (Part 1):2025 (cross-read in four secondary sources; no official notice text found)**
- BIS notified the **seventh revision** in **November 2025** in the Gazette. It brought a PSHA-based zonation
  with **five zones, II to VI** (Zone VI covering the Himalayan arc and the Andaman and Nicobar Islands),
  coefficients tied to several return periods, spectra to 10 s, and new rules on dual systems, SSI and
  liquefaction. Reported base-shear increases: 10 % to 30 %.
- In February 2026 the Ministry of Housing and Urban Affairs warned of cost increases (10 % to 15 % for buildings
  in Zones V and VI, up to 50 % for infrastructure) and of inadequate consultation. On the **Cabinet
  Secretariat's advice** BIS withdrew the 2025 notification in **March 2026** (dates reported: 3 or 10 March).
  One professional source says the directions covered **Parts 1 and 5**, and that NBC 2016 is to be "diluted"
  in a further revision. The matter went back to committee.
- Practical status: **IS 1893 (Part 1):2016 applies.** Some municipalities had already enforced 2025
  (Ahmedabad) while others used a six-month transition (Surat, Vadodara, Rajkot).
- For Stabileo: encode 2016 + Amd. 1 + Amd. 2. Do not build a 2025 profile until BIS republishes; its text is
  not legally available now.

**Inputs**
- Zone factor Z (Table 3, **read**): Zone II 0.10, III 0.16, IV 0.24, V 0.36. Z is the MCE zero-period
  acceleration; the design basis earthquake is **Z/2**.
- Soil type (Table 4): I rock or hard soil; II medium or stiff soil; III soft soil; Type D unstable or
  liquefiable soils need site-specific study.
- Importance factor I (§6.4.2 and Table 8, **read**): **1.5** critical and lifeline, schools, hospitals and the
  like; **1.2** residential or commercial buildings with occupancy over 200 persons (business continuity);
  **1.0** the rest.

**Spectrum** (§6.4.2, **read**): Ah = (Z/2)·(I/R)·(Sa/g), 5 % damping.

| Soil | Plateau 2.5 | Descending branch | Beyond 4 s |
|---|---|---|---|
| I rock / hard | to 0.40 s | 1.00/T | 0.25 |
| II medium | to 0.55 s | 1.36/T | 0.34 |
| III soft | to 0.67 s | 1.67/T | 0.42 |

- For the equivalent static method the plateau starts at T = 0; for response spectrum analysis the ramp
  1 + 15T applies below 0.10 s.
- **Constant floor beyond 4 s** (0.25, 0.34, 0.42), no 1/T² branch.
- For T ≤ 0.1 s, Ah not less than Z/2 whatever R/I (§6.4.2; cross-read in Trimble's help, **to confirm** in
  the printed page).
- Base at ≥ 30 m depth: Ah halved at the base, interpolated above (§6.4.5).
- Vertical spectrum (§6.4.6): two thirds of the horizontal form, Sa/g from the vertical period (exact
  expression garbled in the OCR, **to confirm**).

**Procedures**
- Equivalent static only for **regular buildings under 15 m in Zone II**; linear dynamic analysis for all
  others (§7.7.1, **read**).
- Response spectrum base shear scaled up to the static VB computed with Ta (§7.7.3); Amd. 2: displacements are
  not scaled (§7.7.3.2, §7.11.1.2).
- Period Ta (§7.6.2, **read**): bare RC MRF 0.075·h^0.75; RC-steel composite 0.080·h^0.75; steel MRF
  0.085·h^0.75; RC walls 0.075·h^0.75/√Aw with a floor of 0.09·h/√d (formula replaced by Amd. 1, **to
  confirm**); other buildings 0.09·h/√d.
- Seismic weight (Table 10, **read**): **25 % of imposed load up to 3.0 kN/m², 50 % above**; roof imposed load
  excluded (§7.3.2).
- Minimum base shear (Table 7, **read**, OCR partly lost): ρ = 0.7 % (II), 1.1 % (III), 1.6 % (IV), 2.4 % (V)
  of W.
- Accidental eccentricity ±5 % of plan dimension, dynamic amplification 1.5 on static eccentricity (§7.8.2).
- Combinations with earthquake (§6.3.2.2, **read**): **1.2(DL + IL ± EL)**, **1.5(DL ± EL)**,
  **0.9DL ± 1.5EL**; with EL = ELx + 0.3·ELy and vice versa for non-orthogonal systems; three-component sets in
  §6.3.4.
- Vertical shaking (§6.3.3.1 as rewritten by Amd. 2) is required in Zones IV and V, for irregular buildings,
  soft soil, long spans, large overhangs and prestressed structures or members.

**Checks and limits (read)**
- **Storey drift ≤ 0.004·h under the design base shear VB with load factors 1.0** (§7.11.1.1); R is not applied
  to the drift. Non-seismic members must carry R × storey displacement (§7.11.2). Separation between units:
  R × sum of displacements (§7.11.3).
- Response reduction factor R (Table 9): RC OMRF 3.0, **RC SMRF 5.0**, steel OMRF 3.0, steel SMRF 5.0;
  ordinary RC walls 3.0, ductile RC walls 4.0; duals 3.0 to 5.0 (ductile walls + SMRF 5.0); URM 1.5 to 2.5;
  flat slab–wall systems 3.0 (column values lost in the OCR; **to confirm** from the printed table; the
  1.5 / 2.0 / 2.5 / 3.0 entries that survived match).
- **OMRFs and ordinary walls are not allowed in Zones III, IV and V** (Table 9 note 1, **read**).
- Flat slab–wall buildings: roof drift ≤ 0.1 % (Table 9 note 4, **read**).
- Amendment 2 irregularity rules (**read**): torsional irregularity between 1.2 and 1.4 times the average
  displacement requires the fundamental torsional period to be shorter than the first two translational
  periods, plus 3D dynamic analysis, and above 1.4 the configuration must change; soft storeys need dynamic analysis and **0.2 % drift**
  in that storey and below; URM infills modelled when they exceed 20 % of the structural plan density;
  in-plane discontinuity not permitted in Zones III to V; strength irregularity not permitted; floating
  columns undesirable.

### 1.5 IS 800:2007, general construction in steel (third revision)

| | |
|---|---|
| Edition | 2007 with Amendment 1 (January 2012); fourth revision circulated as a draft in 2025, not published |
| Mother | Own, close to EN 1993 in method (buckling curves, section classes) |
| Access | Free: BIS portal; PRO `is.800.2007` (**read**) |

- Partial factors (Table 5, **read**): γm0 = **1.10** (yielding and buckling), γm1 = **1.25** (ultimate);
  bolts and rivets 1.25; welds 1.25 shop, 1.50 field.
- Load factors (Table 4, **read**): 1.5(DL + LL); 1.2(DL + LL + WL/EL) with accompanying LL 0.53 to 1.2 per the
  table; 1.5(DL + WL/EL), 0.9 DL where it stabilises.
- Column buckling curves a, b, c, d with α = 0.21, 0.34, 0.49, 0.76 (§7.1.2.1, **read**), as EN 1993.
- Working stress method kept (Section 11).

---

## 2. Indonesia

### 2.1 SNI 1726:2019, seismic design of buildings and non-buildings

| | |
|---|---|
| Issuer | Badan Standardisasi Nasional (BSN); prepared by technical committee 91-01 (PUPR) |
| Instrument | Decree of the Head of BSN No. **693/KEP/BSN/12/2019**, revising SNI 1726:2012 (**read**, in the letter that heads the official copy) |
| Mother | **ASCE 7-16** Chapters 11, 12 and related, transcribed in SI with national maps (2017 national hazard maps, MCER) |
| Access | **Official and free:** the full 254-page text with the decree on PUPR's SiTABA portal (**read**). Earlier list entries (akses-sni.bsn.go.id, ciptakarya) not checked. |

**Values (read in the official copy)**
- Ie (Table 4): Risk Categories I and II 1.0, III **1.25**, IV 1.50.
- Spectrum (§6.4, eq. 11–13): Sa = SDS·(0.4 + 0.6·T/T0) below T0; SDS on the plateau; SD1/T to TL; SD1·TL/T²
  beyond. T0 = 0.2·SD1/SDS, Ts = SD1/SDS. SDS = ⅔·Fa·Ss, SD1 = ⅔·Fv·S1 with the 7-16 site-coefficient tables
  and their footnotes on site classes SD and SE (§6.2). TL from a national map (Figure 20; values not extracted
  from the figure, **to confirm**).
- Combinations (§4.2.2, **read**): 1.4D; 1.2D + 1.6L + 0.5(Lr or R); 1.2D + 1.6(Lr or R) + (L or 0.5W);
  1.2D + 1.0W + L + 0.5(Lr or R); 0.9D + 1.0W; **1.2D + Ev + Eh + L**; **0.9D − Ev + Eh**. L may be 0.5 where
  Lo ≤ 4.78 kN/m², except garages and assembly. **No snow terms anywhere** (ASCE 7-16 has 0.2S in the seismic
  combination).
- Seismic weight (§7.7.2): 25 % of storage live load (with the ASCE exceptions); partitions at the larger of
  actual or **0.48 kN/m²**; permanent equipment; roof gardens. No snow.
- RC special moment frame (Table 12, row C.5): **R 8, Ω0 3, Cd 5½**, no height limit in SDC B to F.
- Minimum Cs = 0.044·SDS·Ie ≥ 0.01 (eq. 34).
- Drift (Table 20): 0.025 / 0.020 / 0.015·hsx (Risk Categories I–II / III / IV) for low-rise with designed
  partitions; masonry walls 0.010 and 0.007; **all other structures 0.020 / 0.015 / 0.010**. Moment frames in
  SDC D to F divided by ρ (note b).
- Modal scaling to **100 %** of the ELF base shear (§7.9.1.4.1), drifts scaled where Vt < Cs·W (§7.9.1.4.2), as
  ASCE 7-16.

**Against ASCE 7-16:** identical procedures; values change only where national data replace US maps (Ss, S1,
TL) and where snow is removed.

### 2.2 SNI 1727:2020, minimum design loads

| | |
|---|---|
| Instrument | BSN decree 235/KEP/BSN/7/2020 (doc 15; one secondary source gives 232 — **to confirm**) |
| Mother | ASCE 7-16 (secondary sources, cross-read) |
| Access | Only third-party copies found (kupdf, Scribd); BSN's free reading service and SIMSTAN with login not tried. Status **dubious**. |

- Live loads should be the ASCE 7-16 Table 4.3-1 values in SI: residential 1.92, offices 2.40, office corridors
  above the first floor 3.83 kN/m², partitions 0.72 kN/m² (**to confirm**; SNI 1726 quotes 4.78 kN/m² as the
  100 psf threshold, consistent with an SI transcription).
- **No basic wind speed map.** Two university papers state SNI 1727:2020 gives no design wind speed; the
  designer must derive it from meteorological data (BMKG) for the chosen return period. Stabileo must take V as
  a typed input with its source.

### 2.3 SNI 2847:2019, structural concrete for buildings

| | |
|---|---|
| Instrument | BSN decree **694/KEP/BSN/12/2019**, revising SNI 2847:2013 (**read**) |
| Mother | **ACI 318M-14 and ACI 318RM-14, modified adoption (MOD)** (foreword, **read**) |
| Access | University copy (UGM, 720 pages, **read**); the foreword tells users to consult ACI 318M-14 in case of doubt |

- Same chapter structure and numbering as ACI 318-14; φ in Table 21.2.1 as ACI (0.90, 0.75, 0.65, 0.75 spiral).
- f′c ≥ 17 MPa; bars to ASTM A615M / A706M or SNI 2052 (cited).
- The foreword does not list the deviations; none were found in the clauses sampled. Treat as an ACI 318-14
  profile until a clause-by-clause comparison is done.

### 2.4 SNI 1729:2020, steel

AISC 360-16 transcribed (BSN decree 232 or 235/KEP/BSN/7/2020, **to confirm**); seismic steel in SNI 7860:2020
(AISC 341-16, **to confirm**). Not read.

---

## 3. Pakistan

### 3.1 Building Code of Pakistan 2021 (BCP 2021)

| | |
|---|---|
| Issuer | Pakistan Engineering Council (PEC), with ICC (copyright licence), NED-UET, World Bank, NDRMF |
| Edition | "Final draft dated 26.10.2021", the file PEC itself publishes (ISBN 978-969-23159-3-7 for the PDF) |
| Legal instrument | See §0: only S.R.O. 971(I)/2008 (Seismic Provisions 2007) found. PEC's preface says the 2008 notification requires revision every five years and that BCP 2021 is that revision. |
| Mother | **IBC 2021**, so **ASCE/SEI 7-16** for loads (Chapter 16 says so) and **ACI 318-19** for concrete (the referenced-standards list cites 318—19, with IBC §1905 modifications); AISC 360-16 and 341-16 for steel |
| Access | **Official and free** on pec.org.pk (**read**); also on a Sindh government site (mecsindh.gov.pk) |

**Pakistan-specific values (read)**
- Chapter 16 keeps IBC/ASCE 7-16 but replaces ground snow (§1608.2), basic wind speed (§1609.3), rainfall
  (§1611.1), flood maps (§1612.3), seismic maps (§1613.2.1 and Appendix C) and tsunami zones (§1615.1).
- **Wind (§1609.3): V = 100 mph (44.7 m/s) in the interior, 120 mph (53.6 m/s) along the coast**, one value for
  every Risk Category; mountains and gorges need site-specific data approved by the authority.
- **Seismic maps (§1613.2.1): Ss and S1 are uniform-hazard values, 2 % in 50 years (2475-year), with CRS = CR1 =
  1, without the 1.1 maximum-direction factor and without the deterministic caps near active faults.** Site class
  D by default when soil is unknown. Mapped values not extracted (images).
- Appendix C (optional) gives Ss and S1 maps for 43, 72, 225, 475 and 975-year return periods, for ASCE 41-17
  evaluation (Appendix A).
- Live loads, combinations, R/Ω0/Cd, drift and spectrum shape: by reference to ASCE 7-16.

### 3.2 BCP Seismic Provisions 2007 (the notified text)

- Approved by the Federal Cabinet 2007-08-09, notified by **S.R.O. 971(I)/2008** of 2008-09-08 as bye-law 10 of
  PEC's consulting engineers' bye-laws (**read**).
- Mother: **UBC 97** (cross-read in two secondary sources). Zones 1, 2A, 2B, 3, 4 with PGA bands 0.05–0.08,
  0.08–0.16, 0.16–0.24, 0.24–0.32 and > 0.32 g; Z = 0.20 in Zone 2B (one source); Islamabad and Karachi
  in 2B (2007 press), Quetta in Zone 4 (**to confirm**).
- Same method as NSCP 2015 below (Ca, Cv, near-source factors). Text not read; PEC sells it.

---

## 4. Philippines: NSCP 2015

| | |
|---|---|
| Title | National Structural Code of the Philippines, Volume I: Buildings, Towers and Other Vertical Structures, 7th edition (2015) |
| Issuer | Association of Structural Engineers of the Philippines (ASEP) |
| Legal force | Referral code of the National Building Code (PD 1096); DPWH adoption instrument **to confirm** |
| Next edition | 8th edition: launched as an overview at ASEP's SMART 2024 convention (chair A. P. Santos, **read**); a 2026 paper treats its seismic provisions as a proposal; no publication or permit adoption found |
| Mothers | Seismic (§208): **UBC 97** procedure with PHIVOLCS source data. Wind (§207): **ASCE 7-10** (software documentation, cross-read). Concrete (Chapter 4): **ACI 318-14** (preface, per secondary sources). Steel (Chapter 5): AISC 360-10 (**to confirm**). |
| Access | **Sold** by ASEP; only user-uploaded copies found (not opened). |

**Seismic (all to confirm against the text; cross-read in lecture notes and guides only)**
- Two zones: Zone 2 (Palawan, Sulu, Tawi-Tawi) Z = 0.20; Zone 4 (rest) Z = 0.40, 475-year.
- Soil profiles SA to SF; Ca and Cv by zone and soil: Zone 4 SC 0.40·Na and 0.56·Nv, SD 0.44·Na and 0.64·Nv.
- Near-source factors Na, Nv by seismic source type (A, B, C) and distance to the fault.
- Base shear V = Cv·I·W/(R·T) ≤ 2.5·Ca·I·W/R, ≥ 0.11·Ca·I·W, and in Zone 4 ≥ 0.8·Z·Nv·I·W/R.
- Period T = Ct·hn^¾, Ct = 0.0731 for RC moment frames (m).
- RC SMRF R = 8.5 (Ω0 2.8); IMRF 5.5; OMRF 3.5 (UBC 97 values).
- Drift: ΔM = 0.7·R·ΔS ≤ 0.025·h for T < 0.7 s, ≤ 0.020·h for T ≥ 0.7 s.
- Combinations (§203.3): 1.4D; 1.2D + 1.6L + 0.5(Lr or R); 1.2D + 1.0E + f1·L; 0.9D + 1.0E, with f1 = 1.0 for
  assembly, garages and L > 4.8 kPa, 0.5 otherwise.

**Live loads (to confirm):** residential 1.9 kPa, offices 2.4 kPa, partitions 1.0 kPa.

---

## 5. Bangladesh: BNBC 2020

| | |
|---|---|
| Issuer | Ministry of Housing and Public Works; custodian HBRI (Housing and Building Research Institute) |
| Instrument | **S.R.O. No. 55-Law/2020**, notification of 2020-02-18 under s. 18A of the Building Construction Act 1952; **Bangladesh Gazette, extraordinary, 2021-02-11**; in force at once; repeals BNBC 2006 (**read**) |
| Mother | Mixed: loads and combinations from **ASCE 7-05**; seismic spectrum **EN 1998-1** shape with ASCE R, Ω0, Cd and drift; seismic weight as IS 1893; concrete **ACI 318** layout (Part 6 Chapter 6, referenced as ACI 318/318M) |
| Access | **Legal:** the gazetted text (2,499 pages) hosted by HBRC (**read**). The HBRI portal did not respond. IISEE hosts Part 6 Chapter 2 of the 2017 final draft (**read**; the values sampled match the gazette). |

**Inputs and spectrum (read)**
- Seismic zones (§2.5.4.2): **Z = 0.12, 0.20, 0.28, 0.36** (Zones 1 to 4); Z is the **MCE PGA** (2 % in 50
  years) on site class SA. Dhaka 0.20, Chittagong 0.28, Sylhet 0.36 (Table 6.2.15).
- Site classes SA to SE plus S1, S2 (site-specific). Table 6.2.16:

| Site | S | TB (s) | TC (s) | TD (s) |
|---|---|---|---|---|
| SA | 1.0 | 0.15 | 0.40 | 2.0 |
| SB | 1.2 | 0.15 | 0.50 | 2.0 |
| SC | 1.15 | 0.20 | 0.60 | 2.0 |
| SD | 1.35 | 0.20 | 0.80 | 2.0 |
| SE | 1.4 | 0.15 | 0.50 | 2.0 |

- **Sa = ⅔·(Z·I/R)·Cs** (eq. 6.2.34), the design basis earthquake being ⅔ of the MCE. Cs is the EN 1998 type 1
  shape: S·(1 + T/TB·(2.5η − 1)), 2.5·S·η, 2.5·S·η·TC/T, 2.5·S·η·TC·TD/T² up to 4 s (eq. 6.2.35); η =
  √(10/(5 + ξ)) ≥ 0.55. Lower bound Sa ≥ 0.67·β·Z·I·S with β = 0.11. I/R ≤ 1.
- Importance (Table 6.2.17): occupancy categories I and II 1.00, III 1.25, IV 1.50.
- RC moment frames (Table 6.2.19): **special R 8, Ω0 3, Cd 5.5**; intermediate 5, 3, 4.5 (not permitted in SDC
  D); ordinary 3, 3, 2.5 (only SDC B).
- Period (eq. 6.2.38, Table 6.2.20): T = Ct·hn^m, RC moment frames **0.0466·hn^0.9** (as ASCE 7).
- Equivalent static only where T < 4·TC and < 2 s and no vertical irregularity (§2.5.6). Alternative for T ≤ 2 s:
  ASCE 7-02 base shear with Appendix C parameters, Sa ≥ 0.044·SDS·I (§2.5.7.1).
- Seismic weight (§2.5.7.3): 25 % of live load up to 3 kN/m², **50 % above**, 100 % of heavy equipment and
  sustained loads (as IS 1893).
- Vertical: Ev = 0.50·ah·D with ah = ⅔·Z·S (eq. 6.2.56).
- Drift (Table 6.2.21): ASCE values 0.025 / 0.020 / 0.015 and **0.020 / 0.015 / 0.010·hsx** for all other
  structures; moment frames in SDC D divided by the redundancy factor q (1.0, or 1.3 for low redundancy);
  Δ = Cd·δe/I.

**Loads and combinations (read)**
- Live loads (Table 6.2.3): offices 2.40 kN/m² with 9.0 kN concentrated; office lobbies and first-floor
  corridors 4.80; corridors above the first floor 3.80; dwellings, hotel rooms and their corridors 2.00; public
  rooms 4.80.
- Partitions not on plans (§2.3.6): live load, ≥ **33 %** of the weight per metre run, minimum **1.2 kN/m²**,
  where partitions weigh ≤ 5.5 kN/m.
- Basic wind speed: 3-second gust at 10 m, **Exposure B**, **50-year**; Dhaka **65.7 m/s**, Chittagong 80.0,
  Sylhet 61.1 (Table 6.2.8).
- Strength combinations (§2.7.3.1): 1.4(D + F); 1.2(D + F + T) + 1.6(L + H) + 0.5(Lr or R);
  1.2D + 1.6(Lr or R) + (L or 0.8W); **1.2D + 1.6W + L** + 0.5(Lr or R); **1.2D + 1.0E + 1.0L**; 0.9D + 1.6W +
  1.6H; 0.9D + 1.0E + 1.6H. L at 0.5 where Lo ≤ 5.0 kN/m² (not garages or assembly). Concrete designed to
  Chapter 6 may use **1.3W** instead of 1.6W where W was not reduced by Kd. Coastal tidal-surge zones replace
  1.6W by **1.6W + 2.0Fa**; inland flood zones by 0.8W + 1.0Fa.

**Concrete (Part 6 Chapter 6, read in part)**
- φ (§6.2.3.2): tension-controlled 0.90; compression-controlled spiral 0.75, other 0.65; shear and torsion 0.75
  (ACI 318-11/14 values).
- **Optional lower φ** for compression-controlled sections where construction control is poor: 0.70 spiral,
  0.60 other (§6.2.3.2.3).

---

## 6. Saudi Arabia: SBC 2024

| | |
|---|---|
| Issuer | Saudi Building Code National Committee (SBCNC); portal run by the Saudi Building Code Center |
| Instrument | Saudi Building Code Law (Royal Decree, 2017) and its implementing regulations; Article 5 requires an update every five years. SBC 2024 mandatory from 2025-06-30 (secondary sources) |
| SBC 301-2024 | "Saudi Code for Structural Design Loads, Seismic, and Wind". Listed **free (price 0)** on sbc.gov.sa, behind sign-in and cart (**read**, page only). Mother edition **to confirm**: SBC 301-2018 followed ASCE 7-10 with parts of 7-16; vendors now link it to ASCE 7-22 without evidence. |
| SBC 304-2024 | "Saudi Code for Concrete Structures", free on the same portal (**read**, page only). Mother **to confirm**: SBC 304-2018 followed ACI 318-14; one consultancy cites "SBC 304 + ACI 318-19". |
| New in 2024 | Three new codes, among them a Saudi code for seismic design of steel and one for repair and rehabilitation of concrete structures (trade press) |
| Access | Official and free with registration (the 2018 editions are also on third-party sites; the gda.com.sa copy is the obsolete **2007** edition) |

Nothing technical was read for 2024. The next pass must register on sbc.gov.sa and read SBC 301 Chapters 2, 4,
11 to 12 and 26 to 27 (if it keeps ASCE numbering), the national seismic maps (the north-west near the Gulf of
Aqaba and the south-west near Jazan carry the highest hazard) and the wind map.

---

## 7. RELATIONS

### 7.1 Lineage

| Code | Mother | What it keeps and changes |
|---|---|---|
| IS 875 (1987, 2015) | own | 50-year gust wind with 0.6·V², k4 cyclone factor, Kd 1.0 in cyclone belts, pd ≥ 0.7pz; live loads with storey reduction |
| IS 1893-1:2016 | own | Z/2 as design earthquake; three fixed spectra by soil; R up to 5; drift 0.004 under reduced forces; dynamic analysis almost always |
| IS 456:2000 | own (CP 110 / BS 8110 family) | γc 1.5, γs 1.15, 0.36·fck·b·xu block on cube strength, xu,max/d limits; working stress annex |
| IS 13920:2016 | own, ACI chapter 21/18 ideas | ΣMc ≥ 1.4ΣMb; axial ≤ 0.40fck; zones III–V mandatory |
| IS 800:2007 | own, EN 1993 method | γm0 1.10, γm1 1.25; curves a–d |
| SNI 1726:2019 | ASCE 7-16 | Transcribed in SI with national maps; no snow |
| SNI 1727:2020 | ASCE 7-16 | No wind speed map |
| SNI 2847:2019 | ACI 318M-14 (MOD) | Deviations not listed |
| SNI 1729:2020 | AISC 360-16 | |
| BCP 2021 | IBC 2021 → ASCE 7-16, ACI 318-19, AISC 360-16 | Uniform-hazard maps without CR or caps; wind 100/120 mph flat |
| BCP-SP 2007 | UBC 97 | Notified text |
| NSCP 2015 | UBC 97 (seismic), ASCE 7-10 (wind), ACI 318-14 | Two zones; near-source factors |
| BNBC 2020 | ASCE 7-05, EN 1998-1 spectrum, IS 1893 mass, ACI 318 | Hybrid; flood/surge combinations; optional low φ |
| SBC 301 / 304-2024 | ASCE 7 / ACI 318, editions to confirm | |

The README graph should change: SBC 301 is drawn "7-10" (true of 2018, unknown for 2024); BCP's concrete is
ACI 318-19, not 318-14; BNBC needs an EN 1998 edge and an ASCE 7-05 edge; NSCP needs a UBC 97 node (shared with
BCP-SP 2007).

### 7.2 Spectra at a common site

Site: MCE (2475-year) rock PGA about 0.36 g, so a 475-year rock PGA about 0.18–0.20 g; stiff soil
(Vs30 360–760 m/s, or IS "medium" soil with N 10–30); ordinary occupancy (I = 1). The ASCE family is placed with
Ss = 0.90 g, S1 = 0.36 g (ratio typical of active crust). NSCP and BCP-SP 2007 take Z = 0.20 (their 475-year
zone nearest to the site).

| Code | Site input | Design-level elastic plateau (g) | Corners (s) | Elastic Sa at T = 1 s (g) |
|---|---|---|---|---|
| IS 1893-1:2016 | Zone V, Z = 0.36, medium soil | (0.36/2)·2.5 = **0.45** | 0.10 (RSA), 0.55; floor beyond 4 s | 0.18·1.36 = **0.245** |
| IS 1893-1:2016 | Zone V, rock | **0.45** | 0.10, 0.40 | **0.18** |
| BNBC 2020 | Zone 4, Z = 0.36, SC | ⅔·0.36·2.5·1.15 = **0.69** | TB 0.20, TC 0.60, TD 2.0 | 0.69·0.60 = **0.41** |
| BNBC 2020 | Zone 4, SD | ⅔·0.36·2.5·1.35 = **0.81** | 0.20, 0.80, 2.0 | **0.65** |
| ASCE 7-16 (SNI 1726, BCP 2021) | Ss 0.90, S1 0.36, site C (Fa 1.2, Fv 1.5) | SDS = **0.72** | T0 0.10, Ts 0.50, TL map | SD1 = **0.36** |
| ASCE 7-16 (SNI 1726, BCP 2021) | same, site D (Fa 1.14, Fv 1.94) | SDS = **0.68** | 0.14, 0.68 | SD1 = **0.47** (site D with S1 ≥ 0.2 triggers §11.4.8) |
| NSCP 2015, BCP-SP 2007 | Z = 0.20, SD (Ca 0.28, Cv 0.40) | 2.5·Ca = **0.70** | 0.11, Ts = Cv/(2.5Ca) = 0.57 | Cv = **0.40** |
| NSCP 2015 | Zone 4, Z = 0.40, SD, far from faults (Ca 0.44, Cv 0.64) | **1.10** | 0.12, 0.58 | **0.64** |

- **India's design earthquake is the lowest:** half the MCE (Z/2) against two thirds elsewhere, so its elastic
  plateau is about 0.65 times the others for the same MCE.
- BNBC's EN-type corners are longer than ASCE's on soft soil (TC 0.80 s on SD) and it has no TL beyond 4 s.
- Pakistan's uniform-hazard maps without CR, the 1.1 factor or the fault caps can come out higher or lower than
  ASCE 7-16 practice at the same physical site; near major faults they are higher, because the deterministic
  cap is absent.

**Design level for an RC special moment frame on the plateau (I = 1)**

| Code | R | Design ordinate | At T = 1 s | Minimum | Load factor on E at ULS |
|---|---|---|---|---|---|
| IS 1893 | 5 | 0.45/5 = **0.090** | 0.049 | ρ = 0.024 (Zone V) | **1.5** (D + E) or 1.2 (D + L + E) |
| ASCE 7-16 family, site C | 8 | 0.72/8 = **0.090** | 0.045 | 0.044·SDS = 0.032 | 1.0 |
| BNBC 2020, SC | 8 | 0.69/8 = **0.086** | 0.052 | 0.67·0.11·Z·S = 0.031 | 1.0 |
| NSCP 2015, Z 0.20, SD | 8.5 | 0.70/8.5 = **0.082** | 0.047 | 0.11·Ca = 0.031 | 1.0 |

The unfactored design ordinates agree within 10 %: India's low R (5) cancels its low design earthquake. **At
ULS India asks 20 % to 50 % more** because its combinations factor EL by 1.2 or 1.5 (paired, in IS 456, with
γm on materials rather than φ on strength).

### 7.3 R for RC moment frames, and drift

| Code | System | R (companions) | Drift limit | How drift is computed | Allowed elastic drift under reduced forces |
|---|---|---|---|---|---|
| IS 1893-1:2016 | SMRF | R 5; no Ω0 or Cd | **0.004** | design base shear, load factor 1.0, not amplified | **0.0040** |
| ASCE 7-16 (SNI, BCP, SBC) | special RC MF | R 8, Ω0 3, Cd 5.5 | 0.020·hsx (RC II); ÷ρ for moment frames in SDC D–F | Cd·δe/Ie | 0.0036 (0.0028 with ρ 1.3) |
| BNBC 2020 | special RC MF | R 8, Ω0 3, Cd 5.5 | 0.020·hsx; ÷q (1.0 or 1.3) | Cd·δe/I | 0.0036 (0.0028) |
| NSCP 2015 (to confirm) | SMRF | R 8.5, Ω0 2.8 | 0.025 (T < 0.7 s), 0.020 (T ≥ 0.7 s) | 0.7·R·ΔS | 0.0042 / 0.0034 |
| for reference: NSR-10, E.030, NCh433 | | | | | 0.0013, 0.0012, 0.002 |

This family sits with ASCE 7 at about 0.003–0.004 of elastic drift under reduced forces, three times more
lenient than the Andean codes in the Hispanic America map. IS 1893's 0.004 looks small but is applied to
unamplified drifts; an implementer who multiplies by R or Cd before checking 0.004 would be five times too strict.

### 7.4 Live loads and partitions

| kN/m² | IS 875-2:1987 | SNI 1727:2020 (to confirm) | BCP 2021 = ASCE 7-16 | NSCP 2015 (to confirm) | BNBC 2020 | ASCE 7-22 |
|---|---|---|---|---|---|---|
| Dwellings | 2.0 | 1.92 | 1.92 | 1.9 | 2.0 | 1.92 |
| Offices | **2.5**; **4.0** without separate storage | 2.40 | 2.40 | 2.4 | 2.40 | 2.39 |
| Office corridors | ≥ 4.0 | 3.83 | 3.83 | | 3.80 (above first floor) | 3.83 |
| Office concentrated load | 2.7 kN on 0.3 × 0.3 m | 8.9 kN | 8.9 kN | | 9.0 kN on 0.3 × 0.3 m | 8.9 kN |
| Partitions | ⅓ of wall weight per m, ≥ 1.0 | 0.72 | 0.72 | 1.0 | 33 % of weight per m, ≥ **1.2** | 0.72 |
| Live load in seismic mass | **25 % (≤ 3.0), 50 % (> 3.0)**; roof excluded | storage 25 %, partitions 0.48 | storage 25 %, partitions 0.48 | storage 25 % | **25 % / 50 %** | storage 25 %, partitions |
| Reduction | by storeys, 0 % to 50 % | KLL area | KLL area | (UBC style, to confirm) | KLL area (§2.3.13) | KLL area |

- **IS asks for more on offices without separate storage (4.0)** and puts 25 % to 50 % of all live load in the
  seismic mass, where ASCE puts none outside storage. BNBC copies IS on the mass.
- IS's concentrated office load (2.7 kN) is a third of ASCE's.

### 7.5 Combinations, dead and live with G = Q = 1

| | IS 456 / IS 800 / IS 1893 | ASCE 7-16 (SNI 1726, BCP 2021) | NSCP 2015 (to confirm) | BNBC 2020 |
|---|---|---|---|---|
| D + L | 1.5 + 1.5 = **3.00** | **2.80** | **2.80** | **2.80** |
| D = 3L | **6.00** | **5.20** | **5.20** | **5.20** |
| Seismic | 1.2(D + L + E); 1.5(D + E); 0.9D + 1.5E | 1.2D + Ev + Eh + L (0.5L ≤ 4.78 kN/m²); SNI drops the snow term | 1.2D + 1.0E + f1·L | 1.2D + 1.0E + 1.0L (0.5L ≤ 5.0) |
| Ev | in 6.3.4 sets where required | 0.2·SDS·D | 0.5·Ca·I·D | 0.5·⅔·Z·S·D |
| Wind factor | 1.5 (50-year gust) | 1.0 (strength-level, 700-year in RC II) | 1.0 | **1.6** (50-year gust); 1.3 without Kd |

The ASCE 7-16 combinations are identical in every derived code except for snow. IS asks 7 % more for D = L and
15 % more for heavy dead load, but its materials carry γm (concrete 1.5 on 0.67·fck, steel 1.15) instead of φ.

### 7.6 Concrete codes against ACI 318 and EN 1992

| Topic | IS 456:2000 (+ IS 13920) | ACI 318-19 (BCP 2021); 318-14 (SNI 2847, NSCP, SBC 304-2018) | BNBC 2020 Ch. 6 | EN 1992-1-1, recommended |
|---|---|---|---|---|
| Strength measured on | **150 mm cube**, fck | cylinder, f′c | cylinder | cylinder, fck |
| Safety format | γc 1.5, γs 1.15 with factored loads 1.5 | φ 0.90 / 0.75 / 0.65 with 1.2D + 1.6L | φ as ACI, optional 0.60 / 0.70 | γc 1.5, γs 1.15 with 1.35G / 1.5Q |
| Design concrete stress | 0.67·fck,cube/1.5 = 0.446·fck,cube | 0.85·f′c, × φ | as ACI | αcc·fck/γc = 0.567·fck (αcc 0.85) |
| Stress block resultant | **0.36·fck·b·xu at 0.42·xu** | 0.85·f′c·β1·c·b (β1 0.85 at ≤ 28 MPa) | as ACI | 0.8·x × 0.567·fck |
| Same block in cylinder terms (fck,cube ≈ 1.25·f′c) | ≈ 0.45·f′c·b·xu (design) | 0.72·f′c·b·c nominal, 0.65 after φ = 0.9 | | 0.45·fck·b·x (design) |
| εcu | 0.0035 | 0.003 | 0.003 | 0.0035 |
| Depth limit in flexure | xu,max/d **0.48** (Fe 415), **0.46** (Fe 500) | tension-controlled c/dt ≤ 0.375; beams εt ≥ 0.004 | as ACI | x/d ≤ 0.45 for no redistribution (practice) |
| Beam minimum steel, fy 500 | 0.85/fy = **0.17 %**; seismic 0.24·√fck/fy = 0.24 % at M25 | max(0.25·√f′c; 1.4)/fy = 0.28 % | as ACI | 0.26·fctm/fyk ≥ 0.13 % = 0.15 % at C30 |
| Column steel | **0.8 % to 6 %** (4 % advised) | 1 % to 8 % | as ACI | 0.2 % (or 0.1·NEd/fyd) to 4 % |
| Shear without stirrups, ρ 1 %, comparable concrete | τc = 0.66 MPa (M30 ≈ f′c 24), no size effect in beams | φVc/bd = 0.44 MPa (f′c 25, d 500 mm, with λs) | 318-11 style, no size effect (to confirm) | vRd,c = 0.57 MPa |
| Stirrup spacing | 0.75·d ≤ 300 mm | d/2 ≤ 600 mm | as ACI | 0.75·d |
| Minimum eccentricity | l/500 + D/30 ≥ 20 mm | none (0.80·Po cap) | as ACI | h/30 ≥ 20 mm |
| Strong column factor | **1.4** | 1.2 (6/5) | as ACI | 1.3 (EN 1998) |
| Seismic hoop spacing (columns) | ≤ b/4, 6·db, 100 mm | ≤ b/4, 6·db, so (100–150 mm) | as ACI | EN 1998 by ductility class |
| Alternative method | working stress, Annex B | none since 318-02 | | none |

- IS 456's design stress block, read on cylinder strength, is almost the EN one; the difference with ACI is in
  the safety format, not the mechanics.
- IS is **more lenient than ACI on the depth limit** (xu,max/d 0.46–0.48 against 0.375) and on shear without
  stirrups, **stricter** on the strong-column factor (1.4) and on concrete grades for tall seismic buildings.
- The SNI 2847, NSCP and SBC 304-2018 profiles are ACI 318-14 profiles; BCP 2021 is ACI 318-19 with IBC §1905
  edits. ACI 318-14 lacks the 318-19 one-way shear size effect (λs) and the ρw term, so it gives larger Vc in
  deep, lightly reinforced members.

### 7.7 Rules one code has and others leave silent

**From IS 1893 (Part 1):2016**
- design earthquake as half the MCE, with fixed spectra and a constant floor beyond 4 s;
- Ah ≥ Z/2 for very stiff structures (T ≤ 0.1 s) regardless of R;
- dynamic analysis required for every building except regular ones under 15 m in Zone II;
- ordinary frames and walls banned in Zones III to V;
- drift 0.004 on unamplified drifts, 0.2 % in soft storeys and offset storeys, 0.1 % roof drift for flat slabs;
- infill modelling once infills exceed 20 % of the structural plan density;
- a quantitative torsional-irregularity band (1.2 to 1.4) with a mode-order requirement;
- half the acceleration at bases 30 m deep;
- liquefaction screening (Annex F) and increased bearing pressure under seismic loads (Table 1).

**From IS 875**
- storey-count live load reduction (0 % to 50 %) and beam area reduction (5 % per 50 m², ≤ 25 %);
- cyclone importance factor k4 (1.30 / 1.15) and Kd = 1.0 in cyclone belts;
- floor on design wind pressure pd ≥ 0.7·pz, area averaging Ka and combination factor Kc.

**From IS 456 and IS 13920**
- minimum eccentricity for all compression members;
- steel ductility rules (elongation ≥ 14.5 %, ultimate/proof 1.15–1.25, overstrength ≤ 1.2);
- axial stress cap 0.40·fck in seismic frame members;
- working stress design annex (useful for checking legacy designs).

**From BCP 2021**
- seismic maps for 43 to 975-year return periods (Appendix C), usable for ASCE 41 evaluation;
- uniform-hazard mapping stated explicitly (no CR, no 1.1, no caps), which documents what other maps hide.

**From SNI 1726 / 1727**
- nothing new against ASCE 7-16; the absence of a wind map is a gap, not a rule.

**From NSCP 2015 (and BCP-SP 2007)**
- near-source amplification Na, Nv tied to fault distance and source type (UBC 97);
- the Zone 4 floor 0.8·Z·Nv·I/R.

**From BNBC 2020**
- coastal tidal-surge and inland flood combinations (1.6W + 2.0Fa; 0.8W + 1.0Fa);
- 1.3W instead of 1.6W for concrete where W lacks Kd;
- optional reduced φ (0.60 / 0.70) for poorly controlled construction;
- partitions at 33 % of weight per metre with a 1.2 kN/m² floor;
- a lower-bound spectral acceleration tied to the soil factor (0.67·β·Z·I·S).

---

## 8. What an implementer must do, code by code

| Code | Profile on | Data | Hooks |
|---|---|---|---|
| IS 875-2 | own | Table 1 UDL and concentrated loads; partitions ⅓ ≥ 1.0 | storey reduction 0–50 %; beam reduction 5 %/50 m² |
| IS 875-3:2015 | own | Vb by city (NBC Fig. 1, Annex A), k1–k4, Ka, Kc, Cp tables | Vz = Vb·k1·k2·k3·k4; pd = Kd·Ka·Kc·0.6·Vz² ≥ 0.7pz |
| IS 456 + IS 875-5 | own | Table 18 factors, Tables 19/20, covers, xu,max/d | 0.36fck block on cube strength; xu,max check; min eccentricity; τc table lookup; working stress optional |
| IS 13920 | on IS 456 | ρ limits, 1.4 factor, 0.40fck | ductile detailing in Zones III–V |
| IS 1893-1:2016 | own | Z, soil spectra, I, R (Table 9), Table 7, Table 10 | Ah with Z/2 and Z/2 floor; Ta formulas; scaling to static VB with Ta; 0.004 unamplified drift; Zone III–V system bans; irregularity rules of Amd. 2 |
| IS 800 | own (EN 1993 method) | γm0 1.10, γm1 1.25, curves | |
| SNI 1726 | **ASCE 7-16** | national Ss, S1, TL maps; Ie | drop snow terms; seismic weight partitions 0.48 |
| SNI 1727 | ASCE 7-16 | live loads in SI | V typed by the user (no map) |
| SNI 2847 | **ACI 318-14** | | none found |
| BCP 2021 | **ASCE 7-16**, ACI 318-19 | wind 100 / 120 mph; Pakistan Ss, S1 (uniform hazard) | none beyond 7-16; flag that BCP-SP 2007 may be the enforced text |
| BCP-SP 2007, NSCP 2015 | **UBC 97** (new profile) | Z, Ca, Cv, Na, Nv tables | V = Cv·I·W/(R·T) with caps and floors; 0.7·R drift |
| BNBC 2020 | ASCE 7-05 loads + own seismic | Z, S, TB, TC, TD; R/Ω0/Cd; live table; wind table | EN-type Cs; ⅔ factor; 0.67βZIS floor; IS-type mass; flood combinations; 1.3W option |
| SBC 301 / 304-2024 | ASCE 7 / ACI 318 (edition unknown) | Saudi maps | read first |

**Profiles Stabileo does not have yet and these codes need:** ASCE 7-16 (SNI, BCP), ACI 318-14 (SNI 2847, NSCP,
SBC 304-2018), UBC 97 seismic (NSCP, BCP-SP 2007), ASCE 7-05 loads (BNBC, shared with NSR-10 Título B), and the
whole IS family.

ASCE 7-16 against 7-22, for the derived profiles: Fa and Fv tables (7-16 Tables 11.4-1/2) instead of
multi-period spectra; §11.4.8 site-specific triggers for site D with S1 ≥ 0.2 and site E; Kd inside qz and the
7-16 exposure constants (α 7.0, 9.5, 11.5; zg 365.76, 274.32, 213.36 m); 20 % of snow in the seismic weight (moot
in this family); ELF with SDS and SD1 only.

---

## 9. SOURCES

Kind follows METHOD.md: official (issuer or government), legal (gazette or legal repository), university,
handbook (manual, commentary, worked example, issuer's draft), thirdParty. "Read" means the file was opened in
this audit; "listing" means only a search result or index page was seen.

| # | Code / item | Source | Kind | Access | URL | Status |
|---|---|---|---|---|---|---|
| IN-1 | IS 456:2000 with Amd. 1–2 | Public.Resource.Org | legal | free | https://law.resource.org/pub/in/bis/S03/is.456.2000.pdf | read |
| IN-2 | IS 875 (Part 2):1987 | Public.Resource.Org | legal | free | https://law.resource.org/pub/in/bis/S03/is.875.2.1987.pdf | read |
| IN-3 | IS 875 (Part 5):1987 | Public.Resource.Org | legal | free | https://law.resource.org/pub/in/bis/S03/is.875.5.1987.pdf | read |
| IN-4 | IS 800:2007 with Amd. 1 | Public.Resource.Org | legal | free | https://law.resource.org/pub/in/bis/S03/is.800.2007.pdf | read |
| IN-5 | IS 1893 (Part 1):2016, Amd. 1 (2017), Amd. 2 (2020) | archive.org, Public.Resource.Org upload | legal | free | https://archive.org/details/gov.in.is.1893.1.2016 | read |
| IN-6 | IS 13920:2016, Amd. 1 (2017), Amd. 2 (2020) | archive.org, Public.Resource.Org upload | legal | free | https://archive.org/details/gov.in.is.13920.2016 | read |
| IN-7 | IS 875 (Part 3):2015, Amd. 1 (2016), Amd. 2 (2020) | archive.org, Public.Resource.Org upload | legal | free | https://archive.org/details/gov.in.is.875.3.2015 | read |
| IN-8 | Indian standards manifest (editions on PRO) | Public.Resource.Org | legal | free | https://law.resource.org/pub/in/manifest.in.csv | read |
| IN-9 | IS 1893 (Part 1) record (shows 2025 title under 2016 number) | BIS Know your standard | official | free | https://www.services.bis.gov.in/php/BIS_2.0/bisconnect/knowyourstandards/Indian_standards/isdetails/ODQwMQ== | read |
| IN-10 | How to download indigenous IS free | BIS | official | free | https://www.bis.gov.in/wp-content/uploads/2021/09/STEPS-TO-DOWNLOAD-INDIAN-STANDARDS.pdf | listing |
| IN-11 | BIS standards portal | BIS | official | free with registration | https://standardsbis.bsbedge.com | not checked |
| IN-12 | IS 1893:2025 withdrawal (Cabinet Secretariat, MoHUA) | ETV Bharat opinion, 2026-03-11 | thirdParty (press) | free | https://www.etvbharat.com/en/opinion/a-bold-policy-reversed-the-withdrawal-of-indias-2025-seismic-code-enn26031103638 | read |
| IN-13 | Same | Drishti IAS, 2026-03-13 | thirdParty | free | https://www.drishtiias.com/daily-updates/daily-news-analysis/rollback-of-seismic-code-of-2025 | read |
| IN-14 | Parts 1 and 5 withdrawn; NBC to be revised | M. Mittal (BIS committee context), 2026-03-28 | thirdParty | free | https://www.manojmittal.in/post/nbc-diluted-is-1893-2025-parts-1-5-withdrawn-a-wake-up-call-for-all-stakeholders | read |
| IN-15 | 2016 against 2025 provisions | BuiltX | thirdParty | free | https://www.builtxsdc.com/blog/is-1893-2025-vs-2016-what-changed-and-what-is-currently-applicable | read |
| IN-16 | IS 1893:2016 parameters | Bentley STAAD.Pro help | handbook | free | https://docs.bentley.com/LiveContent/web/STAAD.Pro%20Help-v21/en/STD_DEFINE_IS1893_2016.html | read |
| IN-17 | IS 1893:2016 periods, importance | Autodesk Robot help | handbook | free | https://help.autodesk.com/cloudhelp/2027/ENU/RSAPRO-UsersGuide/files/GUID-1DFE3234-1AF0-4A7D-8744-C91C323C827E.htm | read |
| IN-18 | IS 1893 spectra, Z/2 floor | Trimble Tekla help | handbook | free | https://help.trimble.com/doc/tekla-structural-designer/2025/sei_is893horizontaldesignspectrum | read |
| IN-19 | IS 456 Amendment 6 (2024) | standards.ie listing | thirdParty | listing | https://shop.standards.ie/en-ie/standards/is-456-amd-6-2024-184374_saig_bis_bis_3450013 | listing |
| IN-20 | IS 800 draft fourth revision (2025) | civilengineeringweb | thirdParty | free | https://civilengineeringweb.com/?p=9080 | listing |
| ID-1 | SNI 1726:2019 full text with BSN decree 693/2019 | PUPR SiTABA | official | free | https://sitaba.pu.go.id/user/file/2024_04_24_03_12_25.874450_file.pdf | read |
| ID-2 | SNI 2847:2019 | Universitas Gadjah Mada | university | free | https://tekonsipil.sv.ugm.ac.id/wp-content/uploads/sites/938/2020/01/SNI-2847-2019-Persyaratan-Beton-Struktural-Untuk-Bangunan-Gedung-1.pdf | read |
| ID-3 | Mandatory SNI list, January 2025 | BSN | official | free | https://bsn.go.id/uploads/attachment/sni_wajib_jan_2025.pdf | listing |
| ID-4 | SNI 1727:2020 copy | kupdf | thirdParty | free | https://kupdf.net/download/div-class2qs3tf-truncatedtext-modulewrapperfg1km9p-classtruncatedtext-modulelineclamped85ulhh-style-max-lines5sni-1727-2020-p-div_67337d95b6d692f2288b47b2_pdf | listing, not opened |
| ID-5 | SNI 1727:2020 gives no wind speed | ITB Jurnal Teknik Sipil | university | free | https://journals.itb.ac.id/index.php/jts/article/view/25546 | listing |
| ID-6 | Wind map development, West Java | Int. J. Disaster Risk Science (Springer) | university | free | https://link.springer.com/article/10.1007/s13753-022-00420-7 | listing |
| ID-7 | Indonesia entry (2012 only) | IAEE/IISEE World List 2024 | university | free | https://iisee.kenken.go.jp/worldlist/Web/27_Indonesia.htm | read |
| PK-1 | BCP 2021 with S.R.O. 971(I)/2008 | PEC | official | free | https://www.pec.org.pk/wp-content/uploads/2024/09/BCP2021-Final-Draft-dated-26.10.2021.pdf | read |
| PK-2 | Same file | Sindh government site | official | free | http://mecsindh.gov.pk/docs/BCP2021-Final-Draft-dated-26.10.2021.pdf | listing |
| PK-3 | BCP 2021 based on IBC 2021 | ICC news release, 2021-11-12 | handbook (partner) | free | https://www.iccsafe.org/wp-content/uploads/ICC-Draft-Building-Code-of-Pakistan-2021-News-Release-final.pdf | listing |
| PK-4 | BCP 2021 awaiting ministry approval | Civil MDC, 2022 | thirdParty | free | https://civilmdc.com/2022/02/18/building-code-of-pakistan-2021-bcp-2021/ | listing |
| PK-5 | No gazette for BCP 2021 found | RN Tech Associates | thirdParty | free | https://rntechassociates.com/guides/seismic-zone-building-code-rawalpindi-islamabad/ | listing |
| PK-6 | BCP-SP 2007 zones | IISEE seismic design code index | university | free | https://iisee.kenken.go.jp/net/seismic_design_code/pakistan/pakistan.htm | listing |
| PK-7 | 2007 zoning of tehsils | Dawn, 2007 | thirdParty (press) | free | https://www.dawn.com/news/270254 | listing |
| PH-1 | NSCP 8th edition launch | ASEP SMART 2024 programme | official (issuer) | free | https://sites.google.com/view/asepsmart/program | read |
| PH-2 | 8th edition seismic provisions "proposed" | Results in Engineering (2026) | university | free | https://www.sciencedirect.com/science/article/pii/S2590123026007620 | listing |
| PH-3 | Philippines entry (2010) | IAEE/IISEE World List 2024 | university | free | https://iisee.kenken.go.jp/worldlist/Web/43_Philippines.htm | read |
| PH-4 | NSCP 2015 wind on ASCE 7-10 | SkyCiv documentation | handbook | free | https://skyciv.com/docs/load-generator/wind/nscp-2015-wind-load-calculations/ | read |
| PH-5 | NSCP 2015 seismic summaries | AEDO guides | thirdParty | free | https://aedoconstruction.com/blog/nscp-seismic-design-philippines/ | listing |
| PH-6 | NSCP 2015 (sold) | ASEP | official | paid | https://aseponline.org | not checked |
| BD-1 | BNBC 2020, Gazette 2021-02-11, S.R.O. 55-Law/2020 | HBRC (copy of the gazette) | legal | free | https://www.hbrcbd.org/wp-content/uploads/2023/12/BNBC-2020-Gazetted-Enhanced-unlocked.pdf | read |
| BD-2 | BNBC Part 6 Chapter 2 (2017 final draft) | IAEE/IISEE World List | university | free | https://iisee.kenken.go.jp/worldlist/06_Bangladesh/Bangladesh_BNBC_Part6_Chap_2.pdf | read |
| BD-3 | Entry into force, BBRA | The Business Standard, 2021-02-25 | thirdParty (press) | free | https://www.tbsnews.net/node/207469 | read |
| BD-4 | BNBC 2012 draft | Public.Resource.Org | legal | free | https://law.resource.org/pub/bd/bnbc.2012/gov.bd.bnbc.2012.01.01.pdf | listing |
| BD-5 | HBRI portal | HBRI | official | free | https://hbri.portal.gov.bd | did not respond |
| SA-1 | SBC 301-2024 | Saudi Building Code Center | official | free with sign-in | https://sbc.gov.sa/En/BC/Pages/BuildingCode/BCDetails.aspx?codeId=301&year=2024 | read (page only) |
| SA-2 | SBC 304-2024 | Saudi Building Code Center | official | free with sign-in | https://sbc.gov.sa/En/BC/Pages/BuildingCode/BCDetails.aspx?codeId=304&year=2024 | read (page only) |
| SA-3 | Law on implementation of the SBC | MOMAH | legal | free | https://momah.gov.sa/sites/default/files/2022-02/Law%20on%20Implementation%20of%20the%20Saudi%20Building%20Code.pdf | listing |
| SA-4 | SBC 2024 mandatory 2025-06-30, transition | International Fire & Safety Journal (AESG) | thirdParty | free | https://internationalfireandsafetyjournal.com/sbc-2024-compliance-aesg/ | listing |
| SA-5 | Same | Gulf Construction Online | thirdParty | free | https://gulfconstructiononline.com/Article/390690/ | listing |
| SA-6 | Three new codes in 2024 | Amlak | thirdParty | free | https://amlak.net.sa/en/73090/ | listing |
| SA-7 | SBC 301-2007 (obsolete) | gda.com.sa | thirdParty | free | https://gda.com.sa/pdf/SBC301.pdf | read (wrong edition) |

**Three-source status today.** Nothing reaches weight 6 yet. Closest:
- the IS family: legal copies (weight 2) of every code, plus software handbooks for IS 1893; BIS portal copies
  would add weight 3;
- SNI 1726 (official, 3) plus ASCE 7-16 as mother;
- BNBC 2020 (legal gazette, 2) plus the 2017 draft (handbook) for Part 6 Chapter 2.

**Not to be used:** user-uploaded copies of NSCP 2015 on archive.org and Scribd, and Scribd copies of SBC and
SNI 1727. None was opened.

**Purchase or request list for this family:**
1. NSCP 2015 Volume I from ASEP (no legal free copy).
2. Registration on sbc.gov.sa for SBC 301 and 304-2024 (free).
3. BIS portal registration for the IS codes with all amendments (free), especially IS 456 Amendments 3–6.
4. BCP-SP 2007 from PEC, if the notified text is to be profiled.
5. SNI 1727:2020 through BSN's reading service.
