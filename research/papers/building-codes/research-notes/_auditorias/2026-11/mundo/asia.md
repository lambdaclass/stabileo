# Asian building codes: new countries and re-verification (as of 29 November 2026)

Research report for Stabileo. Nothing in the repository was edited. Downloads are in
`/private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/world/dl/asia/` (one folder per
country).

**Weights:** official 3 (text from the issuing body), legal 2 (government repository or gazette), faithful copy 2
(third-party copy with the header and edition visible), university or handbook 2, third party 1, pirate 0.
**"checked"** means the sources weigh 6 or more and at least one of them is official or legal. Anything less is "to
confirm". Every formula marked "rendered" was read from a page image, not from extracted text.

**How the common site is defined.** It is the same reference site used in `east-asia.md` and `south-asia.md`:
- 475-year PGA of about 0.20 g on stiff soil;
- for ASCE-type codes, Ss = 0.90 and S1 = 0.36, which reproduces the existing table's ASCE 7-16 site C values
  (0.72 and 0.36).

---

## 1. Hong Kong (SAR)

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Loads | Code of Practice for Dead and Imposed Loads 2011 | 2021 Edition (consolidates Mar 2014, Aug 2016, Dec 2020 amendments; Dec 2020 changes in force 1 Feb 2021) | Buildings Ordinance (Cap. 123) and Building (Construction) Regulations (Cap. 123B, new regulation in force 1 Feb 2021); CoPs are "deemed to satisfy", not statutory | checked (BD site 3 + BD circular CL_COPDIL2021e 3) |
| Wind | Code of Practice on Wind Effects in Hong Kong 2019 | 2019 + Amendment Dec 2023 | as above | checked (BD site 3 + PDF 3) |
| Concrete | Code of Practice for Structural Use of Concrete 2013 | 2020 Edition + amendments Feb 2022, Jun 2023, Apr 2024 | as above | checked (BD site 3 + PDF 3) |
| Steel | Code of Practice for the Structural Use of Steel 2011 | 2023 Edition + amendment Apr 2026 | as above; foreword: "not a statutory document … deemed to satisfy" | checked (PDF foreword 3 + BD site 3) |
| Seismic | none statutory | A Code of Practice on Seismic-resistant Design Standards for Buildings is being drafted. BD's Environmental Report 2025 says the steering committee accepted the initial draft and Explanatory Notes; the legislative amendments were targeted for LegCo in 2025 | Cap. 123 has no seismic requirement for private buildings | to confirm (BD reports 3, but whether it reached LegCo is not confirmed) |

### Lineage
- **Concrete 2013:** the BS 8110 limit-state format is reproduced exactly: Table 2.1 with 1.4/1.6, 1.4/1.4 and
  1.2/1.2/1.2, and Table 2.3 with γm 1.5, 1.15, 1.25 and 1.4. Edge: draws on BS 8110 ("close").
- **Loads 2011:** class-based imposed loads with a concentrated load on a 50 mm square. Edge: close to BS 6399-1.
- **Steel 2011:** BS 5950-style; the 1.4Gk + 1.6Qk combination is printed in clause 2.4.
- **Wind 2019:** its own code, built on hourly-mean reference pressures Qo,z (Table 3-1).
- No foreword names a mother code, so every edge is "close" or "draws part" (to confirm).

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS D + L | 1.4G + 1.6Q (sum 3.0) | CoP SUC 2013 Table 2.1; SUOS 2011 Table 4.2 | concrete PDF 3, steel PDF 3 | checked |
| ULS with wind | 1.4(G+W); 1.2(G+Q+W) | Table 2.1 | concrete PDF 3, steel PDF 3 | checked |
| Office live load | 3.0 kPa, 4.5 kN concentrated ("offices for general use"); 5.0 kPa for offices for storage and filing | DIL 2011 Table 3.2 | DIL PDF 3 | to confirm (3; a second independent source is needed) |
| Concrete γm | 1.50 flexure and axial; 1.25 shear without links; 1.15 steel; 1.40 bond | Table 2.3 | concrete PDF 3 | to confirm (3) |
| Lateral deflection | H/500 at top under wind | CoP SUC 7.3.2; SUOS Table 5.x ("Height/500") | concrete 3, steel 3 | checked |
| Seismic spectrum, R, drift | n/a | none in force | BD 3 | — |

### Free and official sources
- Every BD code is free: bd.gov.hk, under Codes, design manuals and guidelines.
- Nothing structural is sold.
- The draft seismic code has not been released.

### Open questions
- Is the seismic code in LegCo and when is it due to commence?
- Does the BD expect a seismic design spectrum with an R-type factor or a China-style approach (GB 50011)?

---

## 2. Taiwan

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Loads (live, dead) | 建築技術規則建築構造編 (Building Technical Regulations, Structure) | last amended 10 May 2023 (112.05.10) | Building Act; Art. 17 live loads | checked for the existence and date (law.moj.gov.tw 2 + attachment PDF 2 + NLMA references 3) |
| Seismic | 建築物耐震設計規範及解說 | 2011 base text, partially revised by MOI order 台內營字第1110810765號 of 14 Jun 2022, **in force 1 Oct 2022** | Art. 41-1 of the Structure chapter delegates it to the central authority | checked (NLMA chapter PDFs 3 + TRECA copy of order 2 + PTS news 1) |
| Seismic, "2024 revision" | **none found**; NLMA republished the chapter files in Feb 2024 (PDF metadata), but no new order after 2022 was found | — | — | to confirm |
| Wind | 建築物耐風設計規範及解說 | edition to confirm | Art. 32 | to confirm |
| Concrete | 混凝土結構設計規範, partially revised by MOI order of 31 May 2017, in force 1 Jul 2017 (ACI 318-05 structure); a new **建築物混凝土結構設計規範 (112年版, 2023)** based on ACI 318-19 is cited by the 2025 precast code | 2017 text read; 2023 edition not read | Art. 332 | 2017 checked (NLMA PDF 3 + arch.org.tw order 2 + search 1); 2023 to confirm |
| Precast | 建築物預鑄混凝土結構設計規範 | MOI order 台內國字第1140800464號, 6 Feb 2025, in force immediately | — | to confirm (NLMA PDF 3) |
| Steel | 鋼構造建築物鋼結構設計技術規範 (LRFD, AISC-based) | edition to confirm | Art. 235-1 | to confirm |

### Lineage
- **Seismic:** its own code, with a UBC 97/IBC hazard format (SDS, SD1, Fa, Fv, Vs30) and its own strength rule.
  - V = I·SaD/(1.4·αy·Fu)·W.
  - Fu comes from the allowable ductility Ra = 1 + (R−1)/1.5, which uses equal-energy and equal-displacement rules
    by period band.
  - Edge: dotted "draws part" to ASCE 7/IBC 2000 (site classes per ATC-32/IBC 2000, cited in the commentary).
- **Concrete 2017:** follows ACI 318-05; ACI 318-05 is listed as reference [1.3] and the numbering matches.
- **Concrete 2023:** follows ACI 318-19, according to an NTU thesis (to confirm).

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS D + L | 1.2D + 1.6L (sum 2.8); 1.4D alone | concrete spec 2017 §2.4.2 | NLMA PDF 3 | to confirm (3) |
| ULS with E and W | 1.2D + 1.0E + 1.0L + 0.2S; 0.9D + 1.0E; 1.2D + 1.6W + 1.0L | §2.4.2 | NLMA PDF 3 | to confirm (3) |
| Office live load | 300 kgf/m² (2.94 kPa) | Structure chapter Art. 17 table, G-2 offices | law.moj attachment 2 | to confirm (2) |
| Spectrum form | SaD = SDS(0.4 + 3T/T0) for T ≤ 0.2T0; SDS up to T0; SD1/T up to 2.5T0; 0.4SDS beyond; T0 = SD1/SDS (rendered) | Table 2-5(a) via Table 3-2 with B = 1; eq. 2-6 | NLMA ch. 2 and ch. 3 PDFs 3 | to confirm (3) |
| Hazard | SDS = Fa·SS^D, SD1 = Fv·S1^D; zones by township; design PGA = 0.4·SDS | eq. 2-4; commentary 2.10 | NLMA 3 | to confirm (3) |
| Common site | 0.2 g → SDS = 0.50, S1^D = 0.30 (to confirm), class 1 soil (Vs30 ≥ 270 m/s), Fa = Fv = 1.0 (to confirm) → **plateau 0.50 g, Sa(1 s) 0.30 g** | — | derived | to confirm |
| R, ductile RC frame | R = 4.8 (special RC moment frame); Ra = 1 + 3.8/1.5 = 3.53 | Table 1-3; eq. 2-10 (rendered) | NLMA ch. 1 and ch. 2 3 | to confirm (3) |
| αy | 1.5 for RC with ultimate strength design; 1.2 for steel/SRC with ultimate design | commentary 2.9 | NLMA 3 | to confirm |
| Design force at T = 1 s, common site | 0.30/(1.4·1.5·3.53) ≈ 0.040 W (plus minimums 2.10) | eq. 2-1 | derived | to confirm |
| Drift | 0.005 of storey height under V = (I·Fu/4.2)(SaD/Fu)m·W, about the 30-year earthquake, elastic, including torsion; the period cap 1.4·Tempirical and the 0.4SDS floor do not apply (rendered) | §2.16.1 | NLMA ch. 2 3 | to confirm (3) |
| Concrete φ | 0.90 tension-controlled; 0.65 compression-controlled with ties (ACI 318-05 values) | §2.3 | NLMA 3 | to confirm |

### Free and official sources
- **Laws:** law.moj.gov.tw (free).
- **Seismic chapters:** NLMA (nlma.gov.tw/uploads/files/…pdf, free). The site blocks scripted downloads; WebFetch or a
  browser user agent worked.
- **Concrete and precast specs:** free PDFs from NLMA.
- **Sold:** commentary books (營建署/NCREE), ACI translations from the Taiwan Concrete Institute.

### Open questions
- Tables 2-1 and 2-4 (zone values per township, and Fa and Fv) were not read.
- Is the 112年 concrete spec in force, and from what date?
- Is a 2024 or 2025 revision of the seismic spec in draft?

---

## 3. Thailand

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Loads, combinations, φ | กฎกระทรวงกำหนดการออกแบบโครงสร้างอาคาร และลักษณะและคุณสมบัติของวัสดุที่ใช้ในงานโครงสร้างอาคาร พ.ศ. 2566 (Ministerial Regulation 2023) | Royal Gazette vol. 140, part 54 ก, 6 Sep 2023; signed 25 Aug 2023; in force 180 days after publication (about 4 Mar 2024) | Building Control Act 1979, s. 8. Repeals Ministerial Regulations No. 6 (1984), No. 48 (1997) and No. 60 (2006); projects filed before keep No. 6 (cl. 25) | to confirm (gazette copy with header 2 + Yotathai listing 1) |
| Seismic (legal) | กฎกระทรวงการรับน้ำหนัก ความต้านทาน ความคงทนของอาคาร และพื้นดินที่รองรับอาคารในการต้านทานแรงสั่นสะเทือนของแผ่นดินไหว พ.ศ. 2564 | Royal Gazette vol. 138, part 16, 4 Mar 2021; in force after 180 days | Building Control Act | to confirm (news 1) |
| Seismic (technical) | มยผ. 1301/1302-61 (ฉบับปรับปรุงครั้งที่ 1), DPT seismic design standard | Revision 1, 2564 (2021); ISBN 978-974-458-614-8 | DPT standard referenced by the regulations | to confirm (faithful copy 2) |
| Wind | ตาราง 1–2 of MR 2566 (wind pressure by height and terrain); DPT 1311-50 for detailed design | — | MR 2566 | to confirm |
| Concrete, steel | φ factors fixed by MR 2566 cl. 8; design standards from EIT/DPT (e.g. EIT 1008) | — | — | to confirm |

### Lineage
- **MR 2566 combinations and φ:** ACI 318-99 load factors (1.4/1.7; 0.75 on wind and seismic combinations) and ACI
  318-99 φ values. Edge: ACI 318-99, dotted "older edition".
- **DPT 1301/1302-61:** draws on ASCE 7-05 and ASCE 7-10 (both cited as references; Fa and Fv tables identical to
  ASCE 7-05 Table 11.4-1/2) and on ACI 318-14 detailing (§18.14 cited). Edge: dotted "draws part".

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS D + L | 1.4D + 1.7L (sum **3.1**) | MR 2566 cl. 7(1) | gazette copy 2 | to confirm |
| ULS with wind | 0.75(1.4D + 1.7L) + 1.6W; 0.9D + 1.6W | cl. 7(2) | 2 | to confirm |
| ULS with seismic | 0.75(1.4D + 1.7L) + 1.0E; 0.9D + 1.0E | cl. 7(3) | 2 | to confirm |
| Office live load | 250 kg/m² (2.45 kPa); 300 lobbies and corridors; 500 archives | MR 2566 cl. 11 table, group 2 | 2 | to confirm |
| Concrete φ | flexure 0.90; tension 0.90; spiral column 0.75; tied column 0.70; shear and torsion 0.85; bearing 0.70. Without a construction-quality specification: 0.75 / 0.75 / 0.625 / 0.60 / 0.70 / 0.60 | cl. 8 table | 2 | to confirm |
| Steel φ | 0.90 yield, compression, flexure, shear; 0.75 fracture and connections | cl. 8 | 2 | to confirm |
| Spectrum form | ASCE type: SMS = Fa·Ss, SM1 = Fv·S1, SDS = 2/3·SMS, SD1 = 2/3·SM1; separate spectra for the Bangkok basin (Tables 1.4-4 to 1.4-7) | §1.4.3–1.4.5 | copy 2 | to confirm |
| Common site (Ss 0.90, S1 0.36, site C, ASCE 7-05 factors Fa 1.04, Fv 1.44) | SDS 0.62, SD1 0.35 → **plateau 0.62 g, Sa(1 s) 0.35 g** | Tables 1.4-2/3 | derived | to confirm |
| R, ductile RC frame | special RC moment frame R = 8, Ω0 = 3, Cd = 5.5; intermediate 5/3/4.5; ordinary 3/3/2.5 | system table §2 | copy 2 | to confirm |
| Drift | 0.020·hsx for "other structures", category I or II (0.015 for III, 0.010 for IV); ASCE method (Cd × elastic / I) | Table 2.11-1 | copy 2 | to confirm |

### Free and official sources
- MR 2566 text: Royal Gazette ratchakitcha.soc.go.th; copy at stang.sc.mahidol.ac.th.
- DPT 1301/1302-61: printed by DPT; a free copy is circulated via yotathai (data.yotathai.org) and DPT's AnyFlip.
- DPT standards are free in principle; EIT standards are sold.

### Open questions
- MR 2564 (seismic) was not read: zones, and whether it cites DPT 1301/1302.
- The Ss and S1 maximum for Thailand (Table 1.4-1) was not extracted.
- Is a post-2025 revision in progress after the March 2025 Myanmar earthquake? It is likely; to confirm.

---

## 4. Singapore

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Basis | SS EN 1990:2008 + NA to SS EN 1990:2008+A1:2010 (2015) incl. Amd 1 and 2 | 2015 | Building Control Act and Regulations 2003; BCA Approved Document (Acceptable Solutions), latest v7.08 (1 Oct 2025); Eurocodes the only prescribed design standards for new submissions after 1 Apr 2015 (APPBCA-2015-05) | edition checked (SSC eShop 3 + NA foreword 3); legal link to confirm (BCA site migrated, PDFs 404) |
| Loads | SS EN 1991-1-1:2008 (2017) + NA+A1:2017 | 2017 | as above | checked for edition (eShop 3 + NA preview 3) |
| Wind | SS EN 1991-1-4 + NA (2009) | — | as above | to confirm |
| Concrete | SS EN 1992-1-1 + NA | edition to confirm | as above | to confirm |
| Seismic | SS EN 1998-1+A1:2013 (2021) + NA to SS EN 1998-1+A1:2013 (2021); BCA guidebook BC3:2013 | 2021 | Approved Document; mandatory since 2015 per NUS paper | to confirm (eShop 3 + NUS 2) |

### Lineage
- The NA to SS EN 1990 "is an adoption of the UK National Annex (NA to BS EN 1990:2002+A1:2005)". Edge: solid.
- The NA to SS EN 1991-1-1 is "an adoption of the UK National Annex". Edge: solid.
- The NA to SS EN 1998-1 is "based on the UK National Annex (NA to BS EN 1998-1:2004)". Edge: dotted, "draws part"
  (Singapore adds a ground-type annex NA.ZA and local spectra).
- All three statements are official forewords (weight 3).

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS D + L | UK NA: eq. 6.10 → 1.35 + 1.5 = 2.85, or 6.10a/b with ξ = 0.925 → 1.25 + 1.5 = **2.75** | NA.A1.2(B) | adoption statement 3; UK NA values not read | to confirm |
| Office live load | UK NA B1: 2.5 kPa | NA to SS EN 1991-1-1, Table 6.2 | adoption statement 3 | to confirm |
| Seismic | far-field Sumatra hazard; BC3 example uses DCL q = 1.5, ground type D | BC3:2013 | NUS slide paper 2 | to confirm |
| Drift | EN 1998-1 4.4.3.2 with Singapore's ν | NA | — | to confirm |
| Concrete γc, γs | 1.5, 1.15 (EN recommended; UK NA same) | NA to SS EN 1992-1-1 | — | to confirm |

### Free and official sources
- **Sold:** SSC eShop (singaporestandardseshop.sg), each NA about S$21–27.
- **Free:** preview PDFs and amendments on the same eShop.
- **BCA documents:** the Approved Document and BC3:2013 were free, but the old www1.bca.gov.sg links now return 404
  after the site migration.

### Open questions
- Current Approved Document v7.08 section B text.
- Singapore NA seismic parameters (ground type S1/S2, design spectrum).

---

## 5. Malaysia

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Seismic | MS EN 1998-1:2015 (National Annex: 2017) | declared a Malaysian Standard by the Minister on 23 Nov 2017 (Standards of Malaysia Act 1996, s. 15(1)) | made statutory under the Uniform Building By-Laws, gazetted 31 Dec 2021 (news) | edition and declaration checked (JSM declaration 3 + Star 1 + academic paper 2 = 6); the UBBL link rests on one news source and is to confirm |
| Wind | MS EN 1991-1-4:2017, declared 23 Nov 2017; MS 1553:2002 status to confirm | 2017 | as above | edition checked for existence (declaration 3); in-force status to confirm |
| Basis, loads, concrete | MS EN 1990:2010 (+NA; a 2024 NA is reported), MS EN 1991-1-1 + NA, MS EN 1992-1-1 + NA | — | UBBL amendment (2021) as reported | to confirm |

### Lineage
- MS EN = EN text with a Malaysian NA. Edges: solid to EN 1998-1:2004, EN 1990 and so on, for the NDPs only.
- BS 8110 and CP3 were used before.

### Numbers
- All to confirm. The Standards Malaysia portals (mysol.jsm.gov.my) and UNIMAS were unreachable from this
  environment.
- An excerpt of the NA (via search) shows ground-type corner periods (Type C: TB 0.1, TC 0.6, TD 1.0) and low-seismicity
  thresholds ag ≤ 0.78 m/s² or ag·S ≤ 0.98 m/s². It is weight 1; to confirm.

### Free and official sources
- MySOL sells the standards; JSM declarations are free (jsm.gov.my).
- UBBL (Act 133 by-laws) is free in state gazettes.

### Open questions
- Exact UBBL amendment (P.U. number) and the date it binds each state.
- NA values: agR for Sabah, Sarawak and the Peninsula; q for DCM; γ and ψ.

---

## 6. Nepal

### In force

| Topic | Code | Edition | Legal instrument | Status |
|---|---|---|---|---|
| Seismic | **NBC 105:2025 (Second Revision)**, Seismic Design of Buildings in Nepal | approved by the Council of Ministers on 2082-07-16 BS (≈ 2 Nov 2025) and published in Nepal Gazette 2082-07-27 BS (≈ 13 Nov 2025); supersedes NBC 105:2020 | Building Act 2055 (1998), s. 10 makes the NBC mandatory | checked (DUDBC cover page 3 + DUDBC NBC list 3) |
| Seismic (previous) | NBC 105:2020 (first revision) | Council of Ministers approval reported 13 Aug 2020 | — | superseded |
| Imposed loads | NBC 103:1994 (reprint 2064), adopts IS 875 (Part 2):1987 | 1994 | NBC | checked for adoption (DUDBC PDF 3 + DUDBC list 3) |
| Wind | NBC 104:1994, adopts IS 875 (Part 3):1987 (to confirm) | 1994 | NBC | to confirm |
| Concrete | NBC 110:1994, Nepal amendments to IS 456-1978 | 1994 | NBC | to confirm (DUDBC PDF 3) |
| Steel | NBC 111 (IS 800 based) | — | NBC | to confirm |

### Lineage
- **NBC 105:2025** has an EN 1998-type spectrum. The 2025 shape is α between Ta and Tc, α·Tc/T up to Td, and
  α·Tc·Td/T² after Td.
- It also takes the NZS 1170.5-style split of Rμ and Ωu, with both ULS and SLS checks.
- Its references list IS 1893-1:2016, BNBC, NZS 1170.5:2004, GB 50011-2010, EC8, BCP 2008, IBC 2015 and ASCE 7-22.
- Edges, all dotted "draws part": EN 1998-1 (spectrum), NZS 1170.5 (ductility and overstrength, limit states),
  IS 1893 (seismic weight, λ).
- NBC 103 and NBC 104 adopt IS 875-2 and IS 875-3 (1987): solid edges.
- NBC 110 amends IS 456:1978: dotted "older edition".

### Numbers

| Item | Value | Clause | Sources (weight) | Status |
|---|---|---|---|---|
| ULS D + L | 1.2DL + 1.5LL (sum **2.7**) | NBC 105:2025 eq. 3.6(1) (rendered); same in 2020 §3.6.1 | DUDBC 2025 PDF 3 + 2020 PDF 2 | to confirm (5, both from the same issuer family) |
| Seismic combinations | DL + λLL ± E; 0.9DL ± E; 1.2DL + 0.5LL + S (S = 1.2 snow or liquid, 1.5 earth); λ = 0.3 (0.6 storage); E unfactored at ULS | eq. 3.6(1) | 3 | to confirm |
| Office live load | IS 875-2:1987 value via NBC 103: 2.5 kPa (to confirm, table not legible in the copy) | NBC 103 foreword | 3 (adoption) | to confirm |
| Spectrum (2025) | C(T) = Ch(T)·Z·I. Ch: 1 + (α−1)T/Ta below Ta; α from Ta to Tc; α·Tc/T from Tc to Td; α·Tc·Td/T² from Td to 6 s. Table 4-1: Ta 0.1/0.1/0.1/0.5, Tc 0.5/0.7/1.0/2.0, Td 4/4/4/5, α 2.5/2.5/2.5/2.25 for soils A–D (rendered); Ta = 0 for the equivalent static method | §4.1.2 | 2025 PDF 3 | to confirm |
| Spectrum (2020, superseded) | α[K + (1−K)(Tc/T)²](Tc/T)² with K 1.8 (A–C), 0.8 (D); rendered and checked against Fig. 4-2 (A at 1 s = 1.0, C at 2 s = 1.0) | 2020 §4.1.2 | 2020 PDF 2 | superseded |
| Soil classes (2025) | A Vs30 > 800; B 350–800; C 150–350; D below that | Table 4-2 | 3 | to confirm |
| Common site (Z = 0.20 hypothetical, the lowest Nepal zone is 0.25; I = 1; soil B) | **plateau 0.50 g, Sa(1 s) 0.35 g** (2020 formula would give 0.34 g) | — | derived | to confirm |
| Ductile RC frame | RC moment-resisting frame Rμ = 4, Ωu = 1.5, Ωs = 1.25; Cd = C(T)/(Rμ·Ωu) (rendered) → design 1/6 of elastic | Table 5-2; eq. 6.1(1) | 2025 PDF 3 + 2020 PDF 2 | to confirm (5) |
| SLS | 2020: Cs = 0.20·C(T), Cd = Cs/Ωs; 2025: SLS force stated as the 20-year return period | §4.2; §6.1.2 | 3 | to confirm |
| Drift | 0.025 at ULS on (elastic deflection × Rμ), times kd = 1.0 (1 storey) to 0.85 (6 or more storeys) in the 2025 ESM; 0.006 at SLS; effective stiffness Table 3-1 (beams 0.35EcIg ULS / 0.70 SLS, columns 0.70 / 0.90) | §5.5.1, §5.5.3, §6.5 | 2025 PDF 3 | to confirm |
| Accidental eccentricity | ±0.05b (2025; it was ±0.10b in 2020) | §5.6 | 3 | to confirm |
| Concrete | IS 456-1978 basis via NBC 110: γc 1.5, γs 1.15 | NBC 110 | 3 (amendment list) | to confirm |

### Free and official sources
- Every NBC is free at dudbc.gov.np, page "राष्ट्रीय भवन संहिता", with files on giwmscdnone.gov.np. This includes
  NBC 105:2025 and the NBC 105 commentary V1.2.
- NBC 105:2020 is also on IISEE.
- Nothing is sold.

### Open questions
- Is there a transition period between NBC 105:2020 and 2025?
- Z map changes in Annex C 2025.
- Status of NBC 103 and NBC 110 revisions, which are still 1994 texts tied to 1978–1987 Indian codes.

---

## 7. Philippines (status only)

| Item | Finding | Sources (weight) | Status |
|---|---|---|---|
| Code in force | NSCP 2015 (7th ed.) remains the referral code of the National Building Code (PD 1096) | ASEP description 1 + aedoconstruction guide (Sep 2026) 1 + DLSU record 2 | to confirm (4) |
| 8th edition | "Launching of NSCP 8th Edition" with an overview by its chairman at ASEP's SMART 2024 convention; research describes the proposal as moving seismic from UBC 97 to ASCE 7-05 | ASEP convention programme 3 + ScienceDirect 2026 paper 2 + 2019 paper 2 | launch in 2024 checked (7) |
| Adoption of the 8th edition by DPWH for permits | not found (no DPWH order) | absence of evidence | to confirm |

---

## 8. Myanmar (brief)

| Item | Finding | Sources | Status |
|---|---|---|---|
| In force | MNBC 2020, by Ministry of Construction directive to the engineering and architectural councils from 1 Nov 2020. **MNBC 2025** has been published, prepared from 2024 and after the 28 Mar 2025 Mandalay earthquake | MNBC 2025 Part 3–4 foreword, YCDC portal 3 | to confirm (3) |
| Lineage | Part 3 is IBC-style: ASCE 7-05 (seismic and wind clauses cited) and ACI 318-08 amendments (§3.5.4). Edge: dotted "older edition" to ASCE 7-05 and ACI 318-08 | 3 | to confirm |
| D + L | 1.2D + 1.6L (sum 2.8) | Eq. 3.2.x | 3 | to confirm |
| Office | 50 psf (2.4 kPa), 2,000 lb | Table 3.2.2 | 3 | to confirm |
| Drift | 0.020hsx for other structures, category I/II | drift table | 3 | to confirm |
| Free | ybps.ycdc.gov.mm (Yangon permit system) hosts the English parts | | |

## 9. Sri Lanka, Mongolia, Cambodia, Laos (brief)

| Country | Finding | Sources | Status |
|---|---|---|---|
| Sri Lanka | No mandatory national structural code. BS 8110 and BS 6399 practice is shifting to SLS EN Eurocodes with SLSI National Annexes (NAs approved 2013, e.g. NA to SLS EN 1992-1-2, 2 Oct 2013). There is no adopted seismic code; national seismic guidelines based on EN 1998-1 have been proposed by the University of Moratuwa | UoM theses 2+2, CYPE 1, World Bank BRCA 2020 2 | to confirm |
| Mongolia | БНбД 22-01-01/2006 ("Construction in seismic zones"), SNiP II-7-81 lineage; Construction Law 2016 makes codes mandatory; JICA retrofit guide BD 22-106-18 (2018); no Eurocode-based revision found | MLIT summary 2, JICA 2, OpenQuake 1 | to confirm |
| Cambodia | Law on Construction promulgated 2 Nov 2019; national technical regulations to be issued by sub-decree; no structural code found, practice uses foreign codes | DFDL 1, ODM 2 | to confirm |
| Laos | nothing found | — | to confirm |

---

## Re-verification of `east-asia.md` and `south-asia.md`

"New sources" means sources found in this session. Weights are those of the new sources only; the pages' original
sources are not counted again.

### east-asia.md

| Claim in page | New sources (weight) | Agree? | Resulting status |
|---|---|---|---|
| GB 55001: γG ≥ 1.3, γQ ≥ 1.5 | gb55001.readthedocs.io transcription with title, issuer and in-force date 2022-01-01 visible (faithful copy 2) | agree (cl. 3.1.13 lists 1.3 and 1.5; 1.35 appears for another case) | to confirm (2) |
| Office 2.5 kN/m² in GB 55001 | same (2) | agree: Table 4.2.2 row "(2) 办公楼、教室、医院门诊室 2.5" | to confirm (2) |
| γEh = 1.4 (GB 55002) | gb55002.readthedocs.io (2) | agree: Table 4.3.2-2 γEh 1.4 | to confirm (2) |
| γRE 0.75 to 0.85 | gb55002 Table 4.3.1 (2) | agree (concrete 0.75 beams / 0.75 and 0.80 columns / 0.85 walls and shear) | to confirm (2) |
| China plateau 0.45 (design) / 0.16 (frequent) at 0.20 g | GB 55002 Table 4.2.2-1 (2): frequent 0.16, design 0.45, rare 0.90 | agree | to confirm (2) |
| China Sa(1 s) 0.197 / 0.070 | derived: αmax·(Tg/T)^0.9 with Tg = 0.40 s (site II, group 2, Table 4.2.2-2) gives 0.197 and 0.070 | agree, **provided the site is II and group 2**; the page should state Tg = 0.40 s | to confirm |
| Drift 1/550; strong column 1.7–1.2; axial limits 0.65–0.90 | not found in the GB 55002 transcription (chapters 4–6 searched) | not contradicted; these values live in GB/T 50011, not in the general code | to confirm (0 new) |
| γc 1.4, γs 1.1, ξb 0.518 | none found | — | to confirm |
| GB 18306 Amendment 1, in force 27 Feb 2026 | none found | — | to confirm |
| Korea KDS 41 17 00:2022, revised 11 Oct 2022 | KDS copy with cover "KDS 41 17 00 : 2022, 2022년 10월 11일 개정, kcsc.re.kr" (faithful copy 2) | agree | to confirm (2) |
| Korea special RC frame R 8, Ω0 3, Cd 5.5 | same copy, Table 6.2-1 row 3-h (2) | agree | to confirm (2) |
| Korea drift 0.010 / 0.015 / 0.020 by seismic grade | Table 8.2-1 (2) | agree | to confirm (2) |
| Korea hazard = zone factor × 2.0 | §3.2: S = Z × I with I = 2.0 for 2400 years; map value ≥ 80 % of Z·I (2) | agree (add the 80 % floor on map values) | to confirm (2) |
| Korea TL = 5 s | §7.2.2 definitions "：5초" (2; the symbol was lost in extraction) | agree | to confirm (2) |
| KDS 41 17 00 points combinations to KDS 41 10 15 | §8.1.2 (2) | agree | to confirm (2) |
| Korea zone 0.11 g at 500 years | not checked | — | to confirm |
| KDS 14 20: φ 0.85 tension, β1 0.80, εcu 0.0033 | not checked | — | to confirm |
| Japan offices 2.9 / 1.8 / 0.8 kN/m² | Enforcement Order Art. 85 via e-Gov API, official text (legal 2) | agree (2,900 / 1,800 / 800 N/m²) | to confirm (2) |
| Japan Co = 0.2 / Co = 1.0 for Qun | Art. 88(2), (3) via e-Gov (2) | agree | to confirm (2) |
| Japan column steel 0.8 %, tie ratio 0.2 %, ties at 100 or 150 mm, covers 20–60 mm | Arts 77 and 79 via e-Gov (2) | agree (covers: 20 slabs and non-bearing walls, 30 columns, beams and bearing walls, 40 in contact with soil, 60 foundations) | to confirm (2) |
| Japan basement coefficient decreasing with depth | Art. 88(4): k ≥ 0.1(1 − H/40)·Z, H ≤ 20 m (2) | agree | to confirm (2) |
| Ds 0.30–0.55 (RC); Fc/3 long-term | not checked (MLIT notifications) | — | to confirm |

If e-Gov is counted as the issuing body's text (it is the Digital Agency's official law database for Cabinet Orders),
the Japan rows reach 3 each. They still need a second source to reach 6.

### south-asia.md

| Claim in page | New sources (weight) | Agree? | Resulting status |
|---|---|---|---|
| IS 1893-1:2025 withdrawn in March 2026; 2016 applies | BIS "Know your standards": IS 1893 (Part 1):2025 and (Part 5):2025 listed "(Withdrawn)" (official 3); Vision IAS/ET, gazette of 3 Mar 2026 (1); Drishti 13 Mar 2026 (1); Utkarsh (1) | agree | **checked (6)** |
| IS 1893-1:2025 "notified in November 2025" | standards.ie lists it published 22 Dec 2025 (1); Vision IAS "three months after its announcement" (1) | partial disagreement on the month (Nov vs Dec 2025) | to confirm |
| Title of the 2025 series | BIS listing: "Design Earthquake Hazard and Criteria for Earthquake-Resistant Design of Structures", Part 1 General Provisions and **Part 5 Buildings** (seventh revision) (3) | new detail: the 2025 revision split buildings into Part 5 | record it |
| IS 1893 drift 0.004 under unfactored design forces | IS 1893-1:2016 §7.11.1.1 (Public.Resource.Org copy, faithful 2) | agree ("with partial safety factor for all loads taken as 1.0") | to confirm (2; likely the page's own source) |
| IS 1893 zone factors (V = 0.36) | 2016 Table 3 (2) | agree | to confirm |
| IS 13920 strong column 1.4 | IS 13920:2016 §7.2.1 (2) | agree (ΣMc ≥ 1.4 ΣMb) | to confirm |
| IS 456: 0.42xu, γs 1.15, xu,max/d 0.53/0.48/0.46 | IS 456:2000 copy (2) | agree | to confirm |
| IS 800 γm0 1.10, γm1 1.25 | IS 800:2007 copy, Table 5 (2) | agree | to confirm |
| IS 875 office 2.5 / 4.0, 2.7 kN | IS 875-2:1987 copy (2), but the table values are illegible in the OCR | not verified | to confirm |
| Philippines: 8th edition presented 2024, not adopted | ASEP SMART 2024 programme (3), 2026 guide (1), ScienceDirect (2) | agree | presentation checked (6); non-adoption to confirm |
| NSCP 2015 lineage UBC 97 seismic | ScienceDirect 2026 ("current 7th edition reference of UBC 97") (2) | agree | to confirm |
| NSCP 2015 plateau 0.70, Sa(1 s) 0.40 at Z = 0.2, SD | arithmetic: UBC Table 16-Q/R give Ca 0.28 and Cv 0.40 → 2.5Ca = 0.70 | agree (arithmetic only; no new source read) | to confirm |
| BNBC 2020 is a law in the gazette | Daily Star and Prothom Alo: gazette of 11 Feb 2021 (1+1); ICC Building Safety Journal (1); UoM-style slides (1) | agree | to confirm (4; no gazette or legal source read) |
| BNBC 2020 plateau 0.69, Sa(1 s) 0.41 (zone 4, site C) | arithmetic: (2/3)·0.36·1.15·2.5 = 0.69; ×0.6 at 1 s = 0.41 | agree (arithmetic) | to confirm |
| SBC 2024 mandatory from 30 June 2025 | Amlak (1), SIMA (1), AESG/IFSJ (1); committee statement quoted: 180-day transition from Jan 2025 | agree | to confirm (3) |
| SBC 301 and 304-2024 mother editions | none found | — | to confirm |
| Pakistan: only the 2007 seismic gazette found | not rechecked | — | to confirm |
| Indonesia SNI list; SNI 1727 has no wind map | not rechecked | — | to confirm |

**Disagreements found:**
- **India, notification month:** IS 1893-1:2025 was published, per the BIS-sourced shop listing, on 22 Dec 2025, not
  November.
- **India, the 2025 series:** it was the seventh revision, and buildings moved to a new Part 5. The page calls it "IS
  1893-1:2025" only.
- **China, attribution:** 1/550, the strong column factors and the axial limits are not in GB 55002, as far as the
  transcription shows. The page's table heading "GB 55002 and GB/T 50011" is fine, but an implementer should know that
  these values come from the recommended standard. The general code does carry γEh, γRE, αmax and the minimum storey
  shear.
- **China, site:** the spectrum values at 1 s silently assume site II, group 2 (Tg = 0.40 s); the page should say so.
- **No numeric disagreement** was found for Korea or Japan.

---

## (a) Comparison of the new countries

| Country | ULS D + L (D = L = 1) | Office live load (kPa) | Ductile RC frame factor | Drift limit and how it is computed |
|---|---|---|---|---|
| Hong Kong | 3.0 (1.4/1.6) | 3.0 | none (no seismic code) | H/500 at top under wind |
| Taiwan | 2.8 (1.2/1.6) | 2.94 | R 4.8 → Ra 3.53, with 1.4·αy (αy 1.5) in the denominator | 0.005, elastic, under the ~30-year force I·Fu/4.2·(SaD/Fu)m |
| Thailand | 3.1 (1.4/1.7) | 2.45 | R 8, Ω0 3, Cd 5.5 | 0.020hsx (cat. I/II) on Cd·δe/I |
| Singapore | 2.85 (6.10) or 2.75 (6.10b) via the UK NA | 2.5 (to confirm) | EN 1998 q; DCL q 1.5 typical | EN 1998 4.4.3.2 |
| Malaysia | EN with NA (to confirm) | to confirm | EN 1998 q (to confirm) | EN 1998 (to confirm) |
| Nepal | 2.7 (1.2/1.5) | 2.5 via IS 875-2 (to confirm) | Rμ 4 × Ωu 1.5 = 6 | 0.025 at ULS on Rμ·δ (× kd 0.85–1.0); 0.006 at SLS |
| Myanmar | 2.8 (1.2/1.6) | 2.4 | ASCE 7-05 (R 8 to confirm) | 0.020hsx (ASCE) |
| Philippines | NSCP 2015 (see south-asia) | — | — | — |

**Spectra at the common site:**

| Code | Plateau (g) | Sa at 1 s (g) |
|---|---|---|
| Taiwan, class 1 (Fa, Fv, S1 to confirm) | 0.50 | 0.30 |
| Thailand, ASCE 7-05 factors, site C | 0.62 | 0.35 |
| Nepal 2025, soil B, Z = 0.20 | 0.50 | 0.35 |

---

## (b) Proposed lineage edges

```mermaid
graph LR
  BS8110[BS 8110] -.->|close| HKSUC[HK CoP Concrete 2013]
  BS6399[BS 6399-1] -.->|close| HKDIL[HK CoP Dead and Imposed Loads 2011]
  BS5950[BS 5950] -.->|close| HKSTEEL[HK CoP Steel 2011]
  UKNA1990[UK NA to BS EN 1990] --> SGNA1990[SG NA to SS EN 1990]
  UKNA19911[UK NA to BS EN 1991-1-1] --> SGNA19911[SG NA to SS EN 1991-1-1]
  UKNA1998[UK NA to BS EN 1998-1] -.->|draws part| SGNA1998[SG NA to SS EN 1998-1]
  EN1998[EN 1998-1] --> MYNA1998[MS EN 1998-1 NA 2017]
  ASCE705[ASCE 7-05 / 7-10] -.->|draws part| DPT1301[DPT 1301/1302-61]
  ACI31814[ACI 318-14] -.->|detailing| DPT1301
  ACI31899[ACI 318-99] -.->|older edition: factors and phi| THMR2566[Thai MR 2566]
  IBC2000[IBC 2000 / ATC-32] -.->|draws part: site classes| TWSEIS[Taiwan seismic spec 2011/2022]
  ACI31805[ACI 318-05] -.->|older edition| TWRC2017[Taiwan concrete spec 2017]
  ACI31819[ACI 318-19] -.->|draws part, to confirm| TWRC2023[Taiwan concrete spec 2023]
  EN1998 -.->|draws part: spectrum| NBC105[Nepal NBC 105:2025]
  NZS11705[NZS 1170.5] -.->|draws part: Rmu, Omega, ULS/SLS| NBC105
  IS1893[IS 1893-1:2016] -.->|draws part: seismic weight| NBC105
  IS8752[IS 875-2:1987] --> NBC103[Nepal NBC 103]
  IS8753[IS 875-3:1987] --> NBC104[Nepal NBC 104]
  IS456[IS 456:1978] -.->|older edition, amended| NBC110[Nepal NBC 110]
  ASCE705 -.->|older edition| MNBC[Myanmar MNBC 2020/2025 Part 3]
  ACI31808[ACI 318-08] -.->|older edition| MNBC
  UBC97[UBC 97] --> NSCP2015[NSCP 2015]
  ASCE705 -.->|proposed| NSCP8[NSCP 8th ed., launched 2024]
  SNIP[SNiP II-7-81] -.->|older edition, to confirm| MNG[Mongolia BNbD 22-01-01/2006]
```

---

## (c) Sources

| # | Source | URL | Weight |
|---|---|---|---|
| 1 | BD Hong Kong, Codes and design manuals page | https://www.bd.gov.hk/en/resources/codes-and-references/codes-and-design-manuals/index.html | 3 |
| 2 | HK CoP Dead and Imposed Loads 2011 (2021 Ed.) | https://www.bd.gov.hk/doc/en/resources/codes-and-references/code-and-design-manuals/DIL2011e.pdf | 3 |
| 3 | HK CoP Structural Use of Concrete 2013 (2020 Ed.) | https://www.bd.gov.hk/doc/en/resources/codes-and-references/code-and-design-manuals/CoP_SUC2013e.pdf | 3 |
| 4 | HK CoP Structural Use of Steel 2011 (2023 Ed.) | https://www.bd.gov.hk/doc/en/resources/codes-and-references/code-and-design-manuals/SUOS2011.pdf | 3 |
| 5 | HK CoP Wind Effects 2019 | https://www.bd.gov.hk/doc/en/resources/codes-and-references/code-and-design-manuals/WindEffects2019e.pdf | 3 |
| 6 | BD circular, DIL 2021 edition | https://www.bd.gov.hk/doc/en/resources/codes-and-references/practice-notes-and-circular-letters/circular/CL_COPDIL2021e.pdf | 3 |
| 7 | BD Environmental Reports 2024/2025 (seismic code) | https://www.bd.gov.hk/doc/en/resources/codes-and-references/notices-and-reports/env_reports/EnvironmentalReport2025e.pdf | 3 |
| 8 | Taiwan seismic spec, ch. 1 (NLMA) | https://www.nlma.gov.tw/uploads/files/aecbe2d5916554a9631bacbc69b0f1b7.pdf | 3 |
| 9 | Taiwan seismic spec, ch. 2 static method (NLMA) | https://www.nlma.gov.tw/uploads/files/26e22debb8e2339ac04e410f8fa49b44.pdf | 3 |
| 10 | Taiwan seismic spec, ch. 3 dynamic (NLMA) | https://www.nlma.gov.tw/uploads/files/5cf77b5e6f4e97835a4e48ae9bdaec20.pdf | 3 |
| 11 | MOI order of 14 Jun 2022, in force 1 Oct 2022 (TRECA copy) | https://www.treca.org.tw/component/k2/download/14760_55fc82f3efe4a6e23a6efef3611bd8b3.html | 2 |
| 12 | Taiwan Building Technical Regulations, Structure (law.moj) | https://law.moj.gov.tw/LawClass/LawAll.aspx?pcode=D0070116 | 2 |
| 13 | Art. 17 attachment (live loads) | https://law.moj.gov.tw/LawClass/LawGetFile.ashx?FileId=0000341671&lan=C | 2 |
| 14 | Taiwan concrete spec 2017 revision (NLMA) | https://www.nlma.gov.tw/uploads/files/3416db2f4626f64d16d4225421da00ef.pdf | 3 |
| 15 | Taiwan precast design spec 2025 (NLMA) | https://www.nlma.gov.tw/uploads/files/c3966af832c2949155554e6ee3f50c7d.pdf | 3 |
| 16 | NTU thesis on the new RC code (ACI 318-19 basis) | https://tdr.lib.ntu.edu.tw/handle/123456789/88873 | 2 |
| 17 | Thai MR 2566 (gazette copy, Mahidol) | https://stang.sc.mahidol.ac.th/pdf/Construction_act_2566.pdf | 2 |
| 18 | DPT 1301/1302-61 rev. 1 (2564) copy | https://data.yotathai.org/d/c24mn7.pdf | 2 |
| 19 | Thansettakij on MR 2564 seismic | https://www.thansettakij.com/general-news/471122 | 1 |
| 20 | SSC eShop, NA to SS EN 1990 | https://www.singaporestandardseshop.sg/Product/SSPdtDetail/98f8c162-f198-445f-9940-b58f47d5b7f6 | 3 |
| 21 | SSC eShop, NA to SS EN 1991-1-1 | https://www.singaporestandardseshop.sg/Product/SSPdtDetail/0a46b2e7-732c-4287-b8ef-b0cb67914c6d | 3 |
| 22 | SSC eShop, NA to SS EN 1998-1 | https://www.singaporestandardseshop.sg/Product/SSPdtDetail/8f16a66c-98a1-4965-9755-cf2e62b09da0 | 3 |
| 23 | Kong K.H. (NUS), BC3 and SS EN 1998-1 example | https://www.civil.hku.hk/IRASD19/pdf/IRASD19_KONG_KH.pdf | 2 |
| 24 | JSM declaration of 23 Nov 2017 (MS EN 1998-1 NA, MS EN 1991-1-4) | https://www.jsm.gov.my/images/2-standards/declarations/document/new/2017/23112017.pdf | 3 |
| 25 | The Star, 4 Sep 2023 (UBBL gazette 31 Dec 2021) | https://thestar.com.my/metro/metro-news/2023/09/04/shoring-up-construction-standards-in-malaysia | 1 |
| 26 | NBC 105:2025 (DUDBC) | https://giwmscdnone.gov.np/media/files/NBC_105_2025_Seismic%20Design%20of%20Buildings%20in%20Nepal_lqqvx6a.pdf | 3 |
| 27 | DUDBC NBC list | https://www.dudbc.gov.np/pages/24231978 | 3 |
| 28 | NBC 105:2020 (IISEE copy) | https://iisee.kenken.go.jp/worldlist/37_Nepal/Nepal%20NBC%20105%202020.pdf | 2 |
| 29 | NBC 103:1994 (DUDBC) | https://giwmscdnone.gov.np/media/app/public/54/posts/1679823542_78.pdf | 3 |
| 30 | NBC 110:1994 (DUDBC) | https://giwmscdnone.gov.np/media/app/public/54/posts/1679824202_6.pdf | 3 |
| 31 | Himalayan Times, NBC 105:2020 approval | https://thehimalayantimes.com/kathmandu/government-updates-national-building-code | 1 |
| 32 | ASEP SMART 2024 programme (NSCP 8th launch) | https://sites.google.com/view/asepsmart/program | 3 |
| 33 | ScienceDirect 2026, proposed NSCP 8th seismic | https://www.sciencedirect.com/science/article/pii/S2590123026007620 | 2 |
| 34 | aedoconstruction NSCP guide (Sep 2026) | https://aedoconstruction.com/blog/nscp-guide-philippines/ | 1 |
| 35 | MNBC 2025 Part 3–4 (YCDC) | https://ybps.ycdc.gov.mm/gwt_assets/files/mnbc_part_3_4_en.pdf | 3 |
| 36 | GB 55001 transcription | https://gb55001.readthedocs.io/zh/latest/ | 2 |
| 37 | GB 55002 transcription | https://gb55002.readthedocs.io/zh/latest/ | 2 |
| 38 | KDS 41 17 00:2022 copy | https://www.kim2kie.com/res/html/0_formula/00%20Dynamics/KDS%2041/KDS%2041%2017%2000.pdf | 2 |
| 39 | Japan Enforcement Order via e-Gov API | https://laws.e-gov.go.jp/api/1/lawdata/325CO0000000338 | 2 (3 if e-Gov counted as official) |
| 40 | BIS listing, IS 1893 (Part 1):2025 (Withdrawn) | https://www.services.bis.gov.in/php/BIS_2.0/bisconnect/knowyourstandards/Indian_standards/isdetails/NjU2MDk= | 3 |
| 41 | BIS listing, IS 1893 (Part 5):2025 (Withdrawn) | https://www.services.bis.gov.in/php/BIS_2.0/bisconnect/knowyourstandards/Indian_standards/isdetails_mnd/65574 | 3 |
| 42 | Vision IAS / ET, withdrawal (3 Mar 2026 gazette) | https://visionias.in/current-affairs/upsc-daily-news-summary/article/2026-03-07/the-economic-times/environment/bis-revokes-new-seismic-map-with-high-risk-zone-vi | 1 |
| 43 | Drishti IAS, 13 Mar 2026 | https://www.drishtiias.com/daily-updates/daily-news-analysis/rollback-of-seismic-code-of-2025 | 1 |
| 44 | IS copies (Public.Resource.Org on archive.org): IS 1893-1:2016, IS 456, IS 875-2, IS 13920, IS 800 | https://archive.org/details/gov.in.is.1893.1.2016 (and siblings) | 2 |
| 45 | Daily Star / Prothom Alo on the BNBC 2020 gazette | https://en.prothomalo.com/bangladesh/how-much-longer-to-wait-for-an-authority | 1 |
| 46 | Amlak, SBC 2024 mandatory 30 June 2025 | https://amlak.net.sa/en/73090/ | 1 |
| 47 | Cambodia Law on Construction 2019 (DFDL) | https://www.dfdl.com/insights/legal-and-tax-updates/cambodia-legal-update-the-construction-law-has-been-promulgated-by-the-royal-krorm/ | 1 |
| 48 | Mongolia regulatory summary (MLIT) | https://www.mlit.go.jp/common/001368959.pdf | 2 |
| 49 | University of Moratuwa, Eurocodes in Sri Lanka | https://dl.lib.uom.lk/handle/123/24443 | 2 |

No pirated copies (Scribd and similar) were used, although several appeared in searches.
