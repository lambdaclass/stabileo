# Africa and the Middle East: building codes for loads, seismic, wind, concrete and steel

Research of 2026-11-29, as of November 2026. Documentation only: nothing was bought and no repository was
edited. Downloads are in `/private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/world/dl/africa-me/`
(one folder per country). Running notes: `/private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/world/notes-africa-me.txt`.

**How to read the source weights.** O3 is the issuing body's own text or page. L2 is a government repository or
gazette. F2 is a faithful third-party copy with header or edition visible. U2 is a university, journal or
handbook. T1 is any other third party (press, vendor, search snippet). S0 marks a value seen only on a pirate
site (scribd, studylib and similar); it carries no weight. A value is **checked** only when its sources weigh
6 or more and include at least one O3 or L2. Otherwise it is **to confirm**.

**Access was the main problem.** Many official hosts refused automated access: HTTP 403, a refused connection,
or an HTML page served instead of the PDF. The hosts that failed were adala.justice.gov.ma, preventionweb,
MATEC/E3S, Springer, dm.gov.ae (DBC PDF), the KEBS gazette PDF, tiu.edu.iq, chamber.org.il, the GSA Ghana site,
L'Orient-Le Jour and medias24. Where that happened, the value rests on a search-engine summary (T1) or on a
university thesis (U2), and it stays **to confirm**. As a result only a handful of values reached
**checked** (see the summary at the end).

---

## Contents

1. South Africa · 2. Morocco · 3. Algeria · 4. Tunisia · 5. Nigeria · 6. Kenya · 7. Ethiopia · 8. Ghana ·
9. Tanzania and Uganda · 10. Israel · 11. United Arab Emirates · 12. Qatar · 13. Kuwait, Bahrain ·
14. Oman · 15. Jordan · 16. Lebanon · 17. Iraq · (a) comparison · (b) lineage graph · (c) sources ·
(d) Egypt, Saudi Arabia, Iran re-verification

---

## 1. South Africa

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| National Building Regulations, Regulation B1 (structural design) | GN R2378 of 1990 as amended | National Building Regulations and Building Standards Act 103 of 1977 | — | B1 is deemed satisfied by design to SANS 10400-B (acts.co.za copy of reg. B1, T1) |
| SANS 10400-B *Structural design* | Ed. 3, 2012 | Deemed-to-satisfy rules under the NBR | 2012 | Normative references are **undated**: SANS 10160 (all parts), SANS 10100-1/-2, SANS 10162-1/-2, SANS 10163; cl. 4.2.1.2 takes loads from SANS 10160 (read; Ndlambe municipality copy, F2) |
| SANS 10160-1 Basis of structural design | 2019 edition (calibrated γw = 1.6) | Through SANS 10400-B (undated reference, so the latest edition applies) | 2019 | Basis and combinations (Bakker et al. 2022, U2) |
| SANS 10160-2 Self-weight and imposed loads | 2011 (Ed. 1.01) | idem | 2011 | Imposed loads (SAI Global store listing, T1) |
| SANS 10160-3 Wind actions | 2019 | idem | 2019 | New basic wind speed map, v50 ∈ {32, 36, 40, 44} m/s assigned per municipality (Bakker et al. 2022, U2) |
| SANS 10160-4 Seismic actions | Ed. 2, 2017 (after 2010 + Amendment 2011) | idem | 2017 | Seismic; the 2017 revision added steel provisions (Roth & Gebremeskel 2017, U2) |
| SANS 10100-1 Structural use of concrete | 2000 (Ed. 2.x) | idem | — | RC design (**to confirm** edition) |
| SANS 10162-1 Limit-states design of hot-rolled steelwork | 2011 | idem | 2011 | Steel (Roth 2017 cites "SANS 10162-1:2011", U2) |

### Lineage

| Code | Mother | How |
|---|---|---|
| SANS 10160-1/-2/-3 (2011, 2019) | EN 1990 / EN 1991 | Adapts. SA format: γG 1.2, γQ 1.6, STR-P case 1.35G + 1.0Q, own wind map |
| SANS 10160-4 | EN 1998-1 (spectrum: Type 1 shape and S values) | Adapts. Own zones (zone I with ag = 0.1 g), redundancy factor ρ ≥ 1.2, UBC-style period-dependent drift limits |
| SANS 10100-1 | BS 8110 | Adapts (British limit-state family) |
| SANS 10162-1 | CSA S16 | Adopts with changes (**to confirm** from the text) |

### Numbers

| Item | Value | Clause | Sources (weights) | Status |
|---|---|---|---|---|
| ULS STR | 1.2Gk + 1.6Qk,1 + Σψ·1.6Qk,i; **sum for D = L = 1: 2.8** | SANS 10160-1 | Retief and Dunaiski background papers via search summary (T1) | to confirm |
| ULS STR-P (permanent dominant) | 1.35Gk + 1.0Qk (sum 2.35) | SANS 10160-1 | same (T1) | to confirm |
| Wind factor | **γw = 1.6** in SANS 10160-1:2019. The 2011 value was 1.3, which papers had called anomalously low | 10160-1:2019 | Bakker et al., JSAICE 64(1) 2022 (U2) | to confirm |
| Seismic combination | G + ψ2Q + AEd (γ = 1.0) | 10160-1 | expected (EN form), not read | to confirm |
| Office imposed load | Category B1 "office areas for general use", value not seen (2.5 kPa expected) | 10160-2 Table 1 | snippet of table heading only (T1) | to confirm |
| Seismic zone I | **ag = 0.1 g** (10 % in 50 years); zone II is mining-induced | 10160-4 | Roth 2017 (U2) | to confirm |
| Spectrum | EN Type 1 shape. Ground types 1–4 with S = 1.0, 1.2, 1.15, 1.35, so the elastic plateau is 0.25 / 0.30 / 0.29 / 0.34 g at ag = 0.1 g | 10160-4 | Roth 2017, Table 1 (U2); S back-calculated | to confirm |
| Redundancy factor | ρ ≥ 1.2, added because 0.1 g is below the newer hazard maps | 10160-4 cl. 7.4 | Roth 2017 (U2) | to confirm |
| Behaviour factor | RC structural walls **q = 5**. RC building frame with walls: 2.0, or 5.0 with Annex A/B detailing. Steel: braced 5.0, MRF 4.5 (2010/2011 text) | 10160-4 Table 4 | le Roux & Wium 2012 (U2); Roth 2017 (U2) | to confirm (RC moment-frame value not seen) |
| Drift limit | **dr ≤ 0.025hs if T < 0.7 s; ≤ 0.020hs if T > 0.7 s** | 10160-4:2011 p. 30 | le Roux 2012 (U2) | to confirm |
| Period | T1 = Ct·h^0.75, Ct = 0.05 for walls | 10160-4:2011 p. 27 | le Roux 2012 (U2) | to confirm |
| Concrete partial factors | γc 1.5, γs 1.15 (BS 8110 family) | SANS 10100-1 | not read | to confirm |
| Steel resistance factor | φ = 0.9 (CSA S16 family) | SANS 10162-1 | not read | to confirm |

**Common site.** South Africa's zone I is set at 0.1 g, so no 0.15–0.25 g site exists in the code. At ground
type 2 the elastic plateau is 0.30 g; with q = 5 and ρ = 1.2 the design value is 0.072 g.

### Free sources

| What | URL |
|---|---|
| SANS 10400-B:2012 (municipal copy) | https://www.ndlambe.gov.za/wp-content/uploads/2023/07/SANS10400-PART-B-STRUCTURAL-DESIGN.pdf |
| Regulation B1 text | https://www.acts.co.za/national-building/r2378_b1__design_requirement |
| JSAICE wind paper (γw 1.6, 2019 wind map) | https://scielo.org.za/pdf/jsaice/v64n1/03.pdf |
| JSAICE walls paper (q 5, drift) | https://scielo.org.za/pdf/jsaice/v54n1/08.pdf |
| Roth 2017 note (SANS 10160-4 revision) | https://repository.up.ac.za/items/2d34f76c-fe60-413b-9631-125d985b9be0 |
| Sold | All SANS parts are sold through the SABS webstore and SAI Global |

**Open questions.** What the 2017 edition of SANS 10160-4 changed beyond steel: is the ag map still 0.1 g?
The q value for RC moment frames. The office load in Table 1. Whether SANS 10100-1 has been revised or replaced
by an SANS adoption of EN 1992.

---

## 2. Morocco

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| RPS 2000 (seismic) | original | Decree 2-02-177 of 22 Feb 2002 | 2002 | Buildings (studylib header S0; lavieeco T1) |
| **RPS 2000 – version 2011** | 2011 | Decree 2-12-682 (2013), Bulletin officiel 2013; in force 6 months after publication; fully in force May 2014 | 2013/2014 | Five acceleration zones instead of three, plus a second map for ground velocity (lavieeco 2013/2014, T1) |
| Zoning amendment | 2024 | Decree 2.24.766 of 22 Oct 2024, BO 7351 of 11 Nov 2024. Government council of 19 Sep 2024 adopted two decrees, one amending RPS and one amending RPCTerre (earthen buildings), revising the zoning of regions hit by the Al Haouz earthquake | 2024 | Zoning (consolidated decree on adala.justice.gov.ma per search summary, T1; the site refused connection) |
| Full revision | in preparation | Ministry tender of March 2024 (≈ 1.5 MDH); medias24 in April 2026 still calls it a priority project | — | No new edition as of Nov 2026 |
| Loads, wind, concrete, steel | none national | — | — | Practice follows French texts (BAEL 91 rev. 99, NV 65, NF P 06-001, CM 66) and Eurocodes; **to confirm** whether IMANOR NM EN adoptions are mandatory anywhere |

### Lineage

| Code | Mother | How |
|---|---|---|
| RPS 2000/2011 | PS 92 / UBC family (V = A·S·D·I·W/K) with an EN-like site classification | Draws part. Own two-map scheme (acceleration and velocity zones), ductility classes ND1–ND3 |
| Concrete practice | BAEL 91 rev. 99 | Used directly (no national code) |

### Numbers (all secondary)

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Zones | Za 0–4: Amax 0.04, 0.07, 0.10, 0.14, **0.18 g**, plus velocity zones Zv | RPS 2011 ch. 5 | paper via search summary (T1); course slides (S0) | to confirm |
| Base shear | V = A·S·D·I·W/K; design spectrum A(T) = (Amax/g)·D(T)/K | RPS 2011 | IJERD article (T1) | to confirm |
| Site coefficient | S1 1.0, S2 1.2, S3 1.4, S4 1.8 | RPS 2011 | course slides (S0) | to confirm |
| Importance | Class I 1.3, II 1.2, III 1.0 | RPS 2011 | S0 | to confirm |
| Behaviour factor K, RC frames | ND1 2, ND2 3.5, **ND3 5** (said to be unchanged since 2000) | RPS 2000 Table | conference paper (T1) | to confirm |
| Drift | **K·Δel ≤ 0.007h** (class I), **≤ 0.010h** (class II); total ≤ 0.004H; θ ≤ 0.10 | RPS 2011 | S0 | to confirm |
| ULS (BAEL practice) | 1.35G + 1.5Q (sum 2.85) | BAEL A.3.3 | expected | to confirm |
| γb, γs (BAEL) | 1.5 and 1.15 (accidental 1.15 and 1.0) | BAEL A.4.3 | expected | to confirm |

**Common site.** Amax 0.18 g in zone 4. The D(T) shape is not read, so no spectral value is computed.

### Free sources

| What | URL |
|---|---|
| Consolidated decree 2.02.177 (refused connection) | https://adala.justice.gov.ma/ (search "2.02.177") |
| PreventionWeb record (403) | https://www.preventionweb.net/publication/morocco-reglement-de-construction-parasismique |
| Sold or official | The ministry (MATNUHPV) distributes the RPS. No reachable official PDF was found |

**Open questions.** The official RPS 2011 text and its spectrum D(T). The content of the 2024 zoning decree.
The schedule of the full revision.

---

## 3. Algeria

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **RPA 2024** (DTR B.C 2.48) | 2024 | Announced by the housing minister on 21–22 May 2024. "Approved last September" (Radio Algérie, 10 Oct 2024), then in force. Reference "MHUV, RPA 2024, CGS, 2024" in a 2025 thesis. **Arrêté and Journal officiel number not found** | 2024 | Seismic design of buildings |
| RPA 99 / version 2003 (DTR B.C 2.48) | 2003 | Superseded by RPA 2024; transition **to confirm**. IISEE World List 2024 still lists it, with data copied from the 2020 list | 2003 | idem |
| DTR B.C 2.2 *Charges permanentes et charges d'exploitation* | 1988/89 | DTR (ministerial) | — | Loads (**to confirm**) |
| RNV 2013 (DTR C 2-4.7) | 2013 | DTR | — | Snow and wind (**to confirm**) |
| CBA 93 (DTR B.C 2.41) | 1993 | DTR | — | RC design (BAEL-based) |
| CCM 97 (DTR B.C 2.44) | 1997 | DTR | — | Steel (CM 66 / EC3 draft family) (**to confirm**) |

### Lineage

| Code | Mother | How |
|---|---|---|
| RPA 99/2003 | Own (UBC-like V = A·D·Q·W/R with 1.25A spectrum) | Own |
| **RPA 2024** | **EN 1998-1:2004** (two spectrum types, S·T1·T2·T3, 2/3 design branch, 0.2·A·I floor, ±0.3 component combination, ν-reduced drift) | Adapts, keeping RPA notation (A, R, quality factor QF) |
| CBA 93 | BAEL 91 | Adapts |
| RNV 2013 | EN 1991-1-3/1-4 | Adapts (**to confirm**) |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| RPA 2003 A, group 2 | I 0.10, **IIa 0.15**, IIb 0.20, III 0.25 (group 1A 0.15/0.25/0.30/0.40; 1B 0.12/0.20/0.25/0.30; group 3 0.07/0.10/0.14/0.18) | Table 4.1 | IISEE English RPA (F2, read); ENSTP 2025 thesis (U2) | to confirm (4, no O3/L2) |
| RPA 2003 spectrum | Sa/g = 1.25A(1 + (T/T1)(2.5ηQ/R − 1)) for 0–T1; **2.5η(1.25A)(Q/R)** for T1–T2; ×(T2/T)^(2/3) to 3 s; ×(T2/3)^(2/3)(3/T)^(5/3) beyond. The English copy prints T1/T in the first branch, a typo against the French T/T1 that the thesis confirms | eq. 4.13 (page rendered) | F2 + U2 | to confirm |
| RPA 2003 T1, T2 | T1 = 0.15 s; T2 = 0.30 / 0.40 / 0.50 / 0.70 s for sites S1–S4 | Table 4.7 | F2 + U2 (annex C-5) | to confirm |
| RPA 2003 R, RC | Frames without stiff infill **5**; with infill 3.5; walls 3.5; dual with interaction 5; frames braced by walls 4 | Table 4.3 | F2 + U2 (annex C-2) | to confirm |
| RPA 2003 combinations | G + Q ± E; 0.8G ± E; **G + Q ± 1.2E** for columns of frames | 5.2 | F2 + U2 | to confirm |
| RPA 2003 drift | δk = R·δek; Δk ≤ **1.0 % hk** | 4.4.3, 5.10 | F2 | to confirm |
| RPA 2024 zones (rock, 475 years) | 0 –, I 0.07, II 0.10, III 0.15, **IV 0.20**, V 0.25, VI 0.30. A March 2024 draft gave I 0.06 | §3 | ENSTP 2025 (U2); Tlemcen draft thesis (U2) | to confirm |
| RPA 2024 importance | 1A 1.4, 1B 1.2, 2 1.0, 3 0.8 | — | U2 | to confirm |
| RPA 2024 elastic spectrum | Sae/g = A·I·S·2.5η on T1–T2; ×T2/T to T3; ×T2T3/T² to 4 s. **Type 1 (zones IV–VI)**: S1 1.00/0.10/0.40/2.0; **S2 1.20/0.10/0.50/2.0**; S3 1.30/0.15/0.60/2.0; S4 1.35/0.15/0.70/2.0. **Type 2 (zones I–III)**: S1 1.00/0.05/0.25/1.2; S2 1.30/0.05/0.30/1.2; S3 1.55/0.10/0.40/1.2; S4 1.80/0.10/0.50/1.2 (values are S, T1, T2, T3). The March 2024 draft had S3 = 1.40 and an extra class SE | annexes C-8, C-9 | U2 (two theses that disagree on draft values) | to confirm |
| RPA 2024 design spectrum | A·I·S·[2/3 + (T/T1)(2.5QF/R − 2/3)]; plateau **A·I·S·2.5·QF/R**; never below **0.2·A·I** | eq. I-4 | U2 | to confirm |
| RPA 2024 R, RC | Frame system **5.5**; dual equivalent to frame 5.5; infilled 3.5; dual equivalent to walls 4.5; walls 4.5; core 3; inverted pendulum 2; large lightly reinforced walls 1.5 | annex C-6 | U2 | to confirm |
| RPA 2024 combinations | G + ψQ + E1/E2 with E1 = ±Ex ± 0.3Ey and E2 = ±0.3Ex ± Ey; the vertical component (E3–E5) enters if Av·I > 0.25 g | §5 | U2 | to confirm |
| RPA 2024 drift | νA·Δk ≤ **0.0075 hk** for RC (0.010 steel; 0.005 cold-formed and confined masonry), with νA = 0.5. δk = R·(QF?)·δek: the notation is ambiguous in the thesis | 5.10 | U2 | to confirm |
| RPA 2024 axial ratio | ν = Nd/(Bc·fc28) ≤ 0.35 (was 0.30) | 7.1.3 | U2 | to confirm |
| ULS (CBA 93) | 1.35G + 1.5Q (sum 2.85) | CBA A.3.3 | Tlemcen thesis uses it (U2) | to confirm |
| γb, γs | 1.5 / 1.15 (accidental 1.15 / 1.0) | CBA A.4.3 | Tlemcen shows γs = 1.15 (U2) | to confirm |
| Office load | 2.5 kN/m² expected | DTR B.C 2.2 | not seen | to confirm |

**Common site** (stiff soil S2, group 2, Q or QF = 1):
- RPA 2003, zone IIa (A = 0.15, ZPA = 1.25A = 0.19 g): elastic-equivalent plateau **0.47 g**, Sa(1 s) **0.25 g**.
  Design with R = 5 gives 0.094 g and 0.051 g.
- RPA 2024, zone IV (A = 0.20, Type 1): plateau **0.60 g**, Sa(1 s) **0.30 g**. Design with R = 5.5 gives
  0.109 g and 0.055 g.

### Free sources

| What | URL |
|---|---|
| IISEE World List page | https://iisee.kenken.go.jp/worldlist/Web/1_Algeria.htm |
| RPA 99/2003, English (IISEE) | https://iisee.kenken.go.jp/worldlist/01_Algeria/1_Algeria_Code.pdf |
| ENSTP thesis RPA 2003 vs 2024 (2025) | https://dspace.enstp.edu.dz/bitstreams/63849c50-78c6-489d-ae83-ed0e2913e0eb/download |
| Tlemcen thesis (RPA 2023 draft, March 2024) | https://dspace.univ-tlemcen.dz/server/api/core/bitstreams/9ca2c13f-e6bf-495a-adb9-f8906c18a2c5/content |
| Announcements | https://www.algerie-eco.com/2024/05/22/belaribi-publication-de-la-version-actualisee-des-regles-parasismiques-algeriennes/ ; https://news.radioalgerie.dz/fr/node/53305 |
| Sold | CGS sells the RPA (500 DA domestic; €40 plus shipping abroad; cgsd@cgs-dz.org) |

**Open questions.** The legal instrument for RPA 2024 (arrêté and JORADP number), its date and the transition
from RPA 2003. The final printed values (the drafts differ). The exact drift-amplification formula. Whether
DTR B.C 2.2, CBA 93 and RNV are being replaced by Eurocode-based DTRs.

---

## 4. Tunisia

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Seismic | **none** | AllAfrica (FR), 18 Mar 2026: the minister of equipment and habitat convened a session to draft Tunisian earthquake-resistance standards, and "no legal text or national standard currently exists" | 2026 | — (T1) |
| Concrete | French BAEL 91, CCBA 68 | practice | — | GEM (T1) |

**Lineage.** BAEL 91 and PS 92 / EN 1998 are used as foreign texts. No national code exists.

**Numbers.** None national. Tunisian practice uses 1.35G + 1.5Q and γb/γs 1.5/1.15 (**to confirm**).

**Free sources.** https://fr.allafrica.com/stories/202603180190.html ; https://www.iccsafe.org/products-and-services/global-services/countries/tunisia/

**Open questions.** Whether a draft standard appears in 2026–2027, and whether it will follow EN 1998 (likely,
as in Algeria 2024).

---

## 5. Nigeria

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| National Building Code | 2006 (first edition, approved by the Federal Executive Council) | Not binding nationally: the federal ministry asks states to adopt it into state law | 2006 | General; "based in part on IBC 2000" (ICC page, T1). A revision has been under review since about 2005 (slides, T1) |
| Structural design | none national | COREN-registered engineers approve designs; British and Eurocode designs are accepted | — | Practice: BS 6399-1/-2/-3, BS 8110, BS 5950, EN 1991/1992/1993 (structville 2020, T1). A Nigerian National Annex to the Eurocodes by NICE and NIStructE is described as ongoing |

**Lineage.** BS 8110 and EN 1992 are used directly. The NBC draws part of IBC 2000.

**Numbers.** BS 8110: 1.4G + 1.6Q (sum 3.0); EN: 1.35/1.5 (2.85). γm 1.5/1.15 in both. Nigeria has no seismic
code (**to confirm**).

**Free sources.** https://structville.com/2020/09/structural-design-and-detailing-standards-in-nigeria.html ;
https://fmhud.gov.ng/read/3347 (the page body did not load)

**Open questions.** The status of the NBC revision. Whether any state has made Eurocodes mandatory.

---

## 6. Kenya

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **National Building Code 2024** | 2024 | **Legal Notice No. 47 of 1 March 2024**, repealing the Local Government (Adoptive By-Laws) (Building) Order 1968. One-year transition from 1 Mar 2024 (NCA statements per search) | 2024–2025 | All buildings. Part VI *Structural design* = paras 60–86 |
| KS EN 1990–1998 (Eurocodes) | KS EN = EN 2002–2005 texts | Called up by NBC Part VI | — | ULS/SLS "in accordance with the relevant Eurocodes"; loads KS EN 1991-1-1; wind KS EN 1991-1-4; earthquake **KS EN 1998** with the Kenya seismic zoning map of the ministry responsible for mines and geology (NCA Handbook No. 5, O3, read) |
| Kenya National Annexes | KS EN 1992-1-1:2004/NA:2025 (plus NAs to EC0 and EC3) | Kenya Gazette Notice 15384 of 14 Oct 2025, published 24 Oct 2025 (KEBS copy, search summary) | 2025 | Concrete and steel NDPs |

### Lineage

| Code | Mother | How |
|---|---|---|
| NBC 2024 Part VI | EN 1990–1998 | Adopts (KS EN with national annexes) |
| Earlier practice | BS 8110, CP3 ch. V, Kenya seismic code 1973 | superseded |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| ULS | EN 6.10/6.10a-b per the Kenya NA to EN 1990 (NA content not seen) | KS EN 1990 NA | — | to confirm |
| Office load | EN 1991-1-1 category B (2.0–3.0 kPa range; NA value not seen) | KS EN 1991-1-1 NA | — | to confirm |
| Seismic | EN 1998-1 shape with the Kenyan map; ag values not seen | KS EN 1998 | NCA handbook (O3) for the reference only | to confirm |
| γc, γs | EN recommended 1.5 / 1.15; Kenya NA 2025 not seen | KS EN 1992-1-1/NA:2025 | — | to confirm |

**Free sources.** https://www.nca.go.ke:81/media/structural_design.pdf (read) ;
https://www.nca.go.ke:81/media/Draft_Building_Code_2024.pdf ;
https://climate-laws.org/document/legal-notice-no-47-approving-the-national-building-code-2024_166f ;
https://www.kebs.org/wp-content/uploads/2025/10/Gazette-Notice-no.-15384_24th-October-2025.pdf (download failed).
KS EN texts and NAs are sold by KEBS.

**Open questions.** The NDPs in the Kenya NAs (are they copies of the UK NA?). The Kenyan seismic map's ag values.
Whether an EN 1998 NA exists.

---

## 7. Ethiopia

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **ES EN 1990–1999 (Ethiopian Standards based on Euro Norms)** | 2015 | Issued by the Ministry of Construction (MoUDC), 2015. Legal hook is the Ethiopian Building Proclamation 624/2009 (**to confirm**) | 2015 | Replaces the EBCS 1995 series (Ministry of Works & Urban Development) |
| ES EN 1998 (seismic) | 2015 | idem | 2015 | 475-year hazard; five zones |
| EBCS-8:1995 | 1995 | superseded. IISEE World List 2024 still lists it (no update since 2020) | — | 100-year hazard |

### Lineage

| Code | Mother | How |
|---|---|---|
| ES EN 1990–1998:2015 | EN 1990–1998 (2002–2005) | Adopts with a national annex |
| EBCS 1995 | EN drafts (ENV) of the early 1990s | Adapted (historic) |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Zones (ag/g, 475 years) | 0: 0, 1: 0.04, 2: 0.07, 3: 0.10, 4: 0.15, **5: 0.20** | ES EN 1998 NA | Zewdie 2017, AAU MSc thesis (U2) | to confirm |
| Site S | Type 1/Type 2: A 1.0/1.0, **B 1.20/1.35**, C 1.15/1.50, D 1.35/1.80, E 1.40/1.60 (EN recommended values) | 3.2.2.2 | U2 | to confirm |
| Drift | ν·dr ≤ 0.005h (brittle), **0.0075h (ductile non-structural)**, 0.010h (separated). EBCS-8 1995 had 0.01h / 0.015h | 4.4.3.2 | U2 | to confirm |
| q, RC frames | EN: q0 = 3.0·αu/α1 (DCM) or 4.5·αu/α1 (DCH); NA not seen | 5.2.2.2 | — | to confirm |
| ULS, γc, γs | EN recommended 1.35/1.5 and 1.5/1.15 (NA not seen) | ES EN 1990/1992 | — | to confirm |

**Common site** (zone 5, ag 0.20 g, ground B, Type 1, EN recommended corners 0.15 / 0.5 / 2.0 s): elastic plateau
**0.60 g**, Sa(1 s) **0.30 g**.

**Free sources.** https://etd.aau.edu.et/bitstreams/f840093e-b8ab-4fcc-a8e2-72ba0db28e37/download (thesis);
https://iisee.kenken.go.jp/worldlist/Web/18_Ethiopia.htm. ES EN texts are sold by ESA (and printed by the
ministry).

**Open questions.** Confirm the ag table and whether the NA uses Type 1 or Type 2 spectra. Any 2020s revision.
The legal instrument making ES EN mandatory.

---

## 8. Ghana

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **Ghana Building Code GS 1207:2018** | 2018 | Ghana Standards Authority, launched Oct–Nov 2018. Mandatory status through the National Building Regulations 2019 (L.I. 2630) is **to confirm** | 2018 | "Modified adoption of the International Building Code" (GSA statements via search; Dezeen; ICC) |

**Lineage.** IBC (edition **to confirm**, probably 2015) → GS 1207:2018, adapted. Structural chapters presumably
follow IBC ch. 16 / ASCE 7, with BS/EN material codes still common in practice (**to confirm**).

**Numbers.** If the code follows IBC/ASCE 7: 1.2D + 1.6L (2.8), offices 2.4 kPa (50 psf). Not read, so
**to confirm**.

**Free sources.** https://iisee.kenken.go.jp/worldlist/Web/22_Ghana.htm. The code is sold on ICC Digital Codes
(https://codes.iccsafe.org/content/GHBCBC2018/) and by GSA.

**Open questions.** Which material codes the structural part calls up (ACI or EN?). The status of L.I. 2630.

---

## 9. Tanzania and Uganda (brief)

| Country | Code | Edition | Notes | Status |
|---|---|---|---|---|
| Uganda | **US 319:2003** *Seismic code of practice for structural designs* (UNBS) | 1st ed., June 2003 (IISEE PDF, read, F2) | NZS 4203-type: C(T)·Z·I with a structural response factor P; Z = 1.0 / 0.8 / 0.7 for zones 1–3; I = 1.0 for class III; inter-storey drift ≤ **0.010** of storey height | to confirm (F2 only) |
| Uganda | Building Control Act 2013, National Building Code (2019?) | — | Not researched | to confirm |
| Tanzania | TBS adoption of Eurocodes as TZS EN; seismic zoning per TZS (?) | — | Not found in this pass | open |

Free: https://iisee.kenken.go.jp/worldlist/54_Uganda/54_Uganda_Code.pdf

---

## 10. Israel

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **SI 413** *Design of structures for earthquake resistance: general rules, seismic actions and rules for buildings* | **June 2023** (new edition) | Published 29/06/2023; Reshumot (gazette) 05/07/2023, Y.P. 11466. Three-year transition: SI 413 (June 1995, with amendments to June 2023) **cancelled 05/07/2026**; SI 1225 part 4 (2009) cancelled 29/06/2026 | 2023–2026 | Buildings and civil works in seismic areas. Chapters 2–10 mirror EN 1998-1: performance requirements, seismic actions and combinations, general building rules, concrete, steel, composite, timber, masonry, base isolation (SII page, O3) |
| **SI 412 part 1.1** *Basis of structural design* | June 2023 | Published 29/06/2023; Reshumot 05/07/2023, Y.P. 11466. Replaces SI 412 (May 1992 + amendment 1, Aug 1993) and SI 109 (Sep 1996), both cancelled 05/07/2026 | 2023–2026 | "Translation of 1.1 of the European standard with national changes and additions" (SII, O3) |
| SI 412 part 1.2 *Densities, self-weight and imposed loads for buildings* | June 2023 | idem; old texts cancelled 05/07/2026 (SII page via search, T1) | 2023 | EN 1991-1-1 analogue (price ₪767) |
| SI 414 Wind | edition with amendment 4 (map) | — | — | **to confirm** |
| **SI 466 part 1** *Concrete code: general principles* | **2022** | Published 15/08/2022; Reshumot Y.P. 10764 of 28/08/2022; replaces the 2003 edition. Erratum Sep 2025 (Y.P. 13873, 15/10/2025) | 2022 | Concrete (SII, O3). Part 2 (elements) 2015; part 3 (prestressed) 2017 |
| SI 1225 (steel) | parts | — | — | **to confirm** |

### Lineage

| Code | Mother | How |
|---|---|---|
| **SI 413:2023** | **EN 1998-1:2004** | Adapts (translation with national changes) |
| SI 413:1995 + amendment 5 (2013) | UBC-type code later amended toward **ASCE 7** (Ss, S1, TL maps of 10 / 5 / 2 % in 50 years) | Drew part (historic; cancelled July 2026) |
| **SI 412-1.1:2023, 1.2:2023** | **EN 1990, EN 1991-1-1** | Adapt |
| SI 466 | Own (**to confirm**; historically CEB/EN-like material factors) | — |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| SI 413:2023 publication, gazette and transition | 29/06/2023; Reshumot 05/07/2023; old SI 413 cancelled 05/07/2026 | — | SII page id 1540 (O3); SII page id 1535 for the same gazette and transition scheme (O3); IISEE "amended 2023" (T1) | **checked** (7) |
| SI 413:2023 basis | EN 1998-1 structure (ch. 2–10, Annex C) | — | SII 1540 (O3) + chapter list | to confirm (3) |
| SI 412-1.1 replaces SI 412:1992 and SI 109:1996 on 05/07/2026 | — | — | SII 1535 (O3); SII 1536 via search (T1) | to confirm (4) |
| Combinations, office load, q, drift, ag/Ss | Not available (the standards are sold). Free seismic data on the SII public page: PGA maps (125 / 475 / 975 / 2475 years) and Ss/S1/TL maps of the 1995 edition's amendments | — | O3 (maps only) | to confirm |
| SI 466 γc, γs | not seen | — | — | to confirm |

**Common site.** Not computable: the SI 413:2023 NDPs are not read.

### Free sources

| What | URL |
|---|---|
| SI 413 page | https://www.sii.org.il/he/lobby/standardization/standard-page/?id=1540 |
| SI 412-1.1 page | https://www.sii.org.il/he/lobby/standardization/standard-page?id=1535 |
| SI 466-1 page | https://www.sii.org.il/lobby/standardization/standard-page?id=1677 |
| Free seismic maps and tables | https://www.sii.org.il/lobby/standardization/puublic-standards/413/ |
| IISEE | https://iisee.kenken.go.jp/worldlist/Web/29_Israel.htm |
| Sold | All standards are sold by SII |

**Open questions.** The SI 413:2023 national choices: ag map or PGA map, q values, ν, combination ψ2. The SI 412
NDPs (γG, γQ, office load). Is SI 466 being replaced by an EN 1992 adaptation? (The 2023 Eurocode-style package
suggests yes, eventually.)

---

## 11. United Arab Emirates

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **Dubai Building Code (DBC)**, Part F *Structure* | **2021 edition** (the only edition listed on the DM page on 27 Nov 2026) | Approved Oct 2020 (ICC BSJ). Implemented 20/30 Dec 2021: the Trakhees circular CEDGR-135 cites "Decree No. 45 of 2021" (**to confirm**) | 2021 | US codes for structure, BS EN for geotechnics; wind and seismic loading aligned to **ASCE 7-16** with Dubai-specific studies; concrete aligned to **ACI 318-19**; robustness per ASCE 7-16 (DDA summary, O3) |
| Dubai Bylaw on Building Requirements, as amended by **Administrative Resolution 37 of 2021** | 2021 | Dubai Legislation Portal (L2, read) | 2021 | Allows the latest American, European or British codes for concrete and loads, with Dubai minima (see Numbers). Seismic per ASCE 7 with a Dubai PGA/Ss/S1 table (the table is an image, not read). Steel: AISC 360/341, ASCE 7-05/10/16, BS EN 1993, BS 5950 |
| Abu Dhabi International Building Code (ADIBC) | 2013 (ICC-based; 2009 I-codes adopted from 2010) | Abu Dhabi Building Codes; voluntary on government projects for one year from Oct 2013 | 2013 | IBC base (edition 2012 **to confirm**). No newer edition found |
| Ras Al Khaimah Municipality *Structural regulations* | current web document | Municipal regulation (O3, read) | — | ASCE 7-16 loads and wind; **UBC 97 zone 2A** for seismic; ACI 318-19; AISC 360-16 and 341-16; IBC 2018 general |

### Lineage

| Code | Mother | How |
|---|---|---|
| DBC 2021 Part F | ASCE 7-16; ACI 318-19 | Adopts with Dubai parameters |
| Resolution 37/2021 | ASCE 7-05/10/16, EN, BS | Allows any of them (menu) |
| ADIBC 2013 | IBC 2012 (**to confirm**) | Adapts |
| RAK regulations | ASCE 7-16 + UBC 97 + ACI 318-19 | Adopts (mixed) |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Dubai minimum live loads | Mezzanine ≥ 5 kN/m²; car parks ≥ 3; flat-slab and PT slabs ≥ 3 (2 allowed with pattern loading plus ceiling services) | Res. 37/2021 Art. 54(a)1 | L2 | to confirm (2) |
| Dubai minimum partition SDL | 4.5 (lightweight) / 5.5 (normal) / 4 (dry wall) kN/m²; façade 1.5 kN/m | idem 1.4 | L2 | to confirm |
| Dubai wind | Factor **1.6** with ASCE 7-05 speeds; **1.0** with ASCE 7-10/16 ULS speeds; ≥ 1 kN/m²; wind tunnel above 120 m; temporary buildings 32 m/s (3-s gust, 50 years) | Art. 54(a)2 | L2 | to confirm |
| Dubai seismic | ASCE 7; FPGA, Fa, Fv per ASCE 7 tables 11.8-1 / 11.4-1 / 11.4-2; Ie per Table 1.5-2; liquefaction at M 6.2; seismic mass = 100 % D + 25 % storage L + 100 % mechanical L | Art. 54(a)4 | L2 | to confirm |
| ULS (ASCE 7) | 1.2D + 1.6L (**2.8**); 1.2D + 1.0W + L; 1.2D + Ev + Eh + L | ASCE 7-16 §2.3 | via adoption | to confirm |
| R, special RC moment frame | 8 (ASCE 7-16 Table 12.2-1) | — | via adoption | to confirm |
| Drift | Δa = 0.020hsx (risk category I–II, other structures), with δx = Cd·δxe/Ie | ASCE 7-16 Table 12.12-1 | via adoption | to confirm |
| φ (ACI 318-19) | 0.90 flexure (tension-controlled); 0.65 tied compression; 0.75 shear | ACI 318-19 Table 21.2.1 | via adoption | to confirm |
| RAK office live load | **2.5 kN/m²**; residential 2.0; car parks 3.5; public areas 4.8 | RAK regs | O3 | to confirm (3) |
| RAK seismic | UBC 97 zone 2A for all buildings; PGA 0.2 g for liquefaction | RAK regs | O3 | to confirm |
| RAK drift | inelastic h/50 (T > 0.7 s), h/40 (T < 0.7 s); wind h/400 and H/500 | RAK regs | O3 | to confirm |

**Common site.** RAK: UBC 97 zone 2A (Z = 0.15), soil SC (Ca 0.18, Cv 0.25). Elastic plateau 2.5Ca = **0.45 g**,
Sa(1 s) = Cv/T = **0.25 g**. With R = 8.5 (SMRF) the design values are 0.053 g and 0.029 g. The Dubai DBC
values are not read.

### Free sources

| What | URL |
|---|---|
| Res. 37/2021 | https://dlp.dubai.gov.ae/Legislation%20Reference/2021/Administrative%20Resolution%20No.%20(37)%20of%202021%20Amending%20the%20Bylaw%20Concerning.html |
| DBC page and PDF (PDF blocked to scripts) | https://www.dm.gov.ae/business/dubai-building-code/ ; https://dm.gov.ae/wp-content/uploads/2021/12/Dubai%20Building%20Code_English_2021%20Edition_compressed.pdf |
| DDA DBC summary | https://dda.gov.ae/-/media/B6D27743B4FC484C80BF40509A6F3D55.pdf |
| Trakhees circular | https://pcfc.ae/en/Rules%20and%20Regulations/Trakhees/Civil%20Engineering%20Department/Permits%20(Facilities)/Circulars/CEDGR-135%20Dubai%20Building%20Code%20Circular%202021.pdf |
| RAK regulations | https://sanad.mun.rak.ae/docs/structural-regulations |
| Sold | The DBC is free. ASCE 7, ACI 318 and the ADIBC (ICC) are sold |

**Open questions.** The Dubai Ss, S1, PGA and design wind speed tables (images in Res. 37; DBC Part F text not
read). The instrument number for the DBC. Whether Abu Dhabi has moved to a 2021/2024 I-code base.

---

## 12. Qatar

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Qatar Construction Specifications (QCS) | **2014**; amended Nov 2017 | Issued by the Minister of Environment, in force 3 months after gazette publication (The Peninsula, Feb 2015); supersedes QCS 2010 | 2015 | Construction specification. The structural design references are BS EN 1992 (EC2) and others, per S0 snippets only |
| QCS 2024 | exists (S0 copies) | No official launch found | — | **to confirm** |
| Qatar National Building Code | not found | — | — | **to confirm** |

**Lineage.** BS 8110 (QCS 2010) → BS EN (QCS 2014), dotted and **to confirm**.

**Numbers.** If BS EN: 1.35/1.5 (2.85), γc/γs 1.5/1.15. **to confirm**.

**Free sources.** https://thepeninsulaqatar.com/article/04/02/2015/minister-issues-construction-specifications-2014 ;
https://www.qna.org.qa/en/News-Area/News/2017-11/09/ministry-of-municipality-environment-amends-construction-specifications.
QCS is sold by the Ministry of Municipality.

**Open questions.** The QCS 2024 status and its design-code references. Whether a structural loading and seismic
regulation exists beyond QCS.

---

## 13. Kuwait and Bahrain

| Country | Status | Sources | Status |
|---|---|---|---|
| Kuwait | No national structural design or seismic code identified. Kuwait Municipality permits; practice uses ACI 318 / ASCE 7 / BS. GEM's claim that seismic provisions came "via SBC-301-2007" in 2007 is doubtful | GEM docs via search (T1); lexis.ae 30 Oct 2025 "Kuwait Municipality updates building specifications" (not read) | to confirm |
| Bahrain | No national design code or seismic regulation (GEM, citing 2008). Ministry of Works, Municipalities and Urban Planning regulates | GEM (T1); ICC (T1) | to confirm |
| GCC | GSO signed an agreement with ACI (2017) for ACI 318 toward a Gulf Building Code | PR Newswire (T1) | to confirm |

---

## 14. Oman

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **Oman Seismic Code for Buildings (OSC)** | 2013 | Ministry of Housing; instrument **to confirm** | 2013 | Buildings with Hn ≤ 60 m; two zones; detailing complements the Eurocodes |
| **Oman Building Code (OBC)** | 2024 | Ministry of Housing and Urban Planning with ICC, announced 27 Oct 2024 (Oman Observer). Decree and effective date not stated | 2024 | ICC I-codes backbone; **ASCE 7** loads; **ACI 318** concrete |

### Lineage

| Code | Mother | How |
|---|---|---|
| OSC 2013 | EN 1998-1 framework (q, DCL/DCN) **plus an ASCE 7-type two-parameter spectrum** (SSD, S1D, TS = S1D/SSD, TL) | Draws part from both |
| OBC 2024 | IBC / ASCE 7 / ACI 318 | Adopts (ICC partnership) |

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Zones | Zone 1 (PGA ≥ 50 gal): Muscat, Sohar, Diba, Khasab. Zone 2 (< 50 gal): Nizwa, Sur, Salalah | OSC §2 | Waris, Al-Jabri, El-Hussain, TJER 19(1) 2022 (U2) | to confirm |
| SSD / S1D (g), zone 1 | A 0.16/0.064; B 0.20/0.080; **C 0.24/0.136**; D 0.32/0.192; E 0.50/0.28. Zone 2 is half | OSC Table 1 | U2 (a scribd copy agrees, S0) | to confirm |
| Spectrum | 0.4SSD + 0.6SSD·T/T0 up to T0 = 0.2TS; SSD up to TS = S1D/SSD; S1D/T up to TL = **8 s**; S1D·TL/T² beyond. Design SAR = SAE/qR(T) with qR = 1 + (q/I − 1)T/TS below TS and q/I above | eqs. 2–6 | U2 | to confirm |
| q, RC moment frame | DCL (EC2 design only) **1.0**; DCN (OSC detailing) **3.5** | OSC Table | U2 | to confirm |
| Importance | I = 1.0 for normal occupancy | — | U2 | to confirm |
| Period | T = 0.075·Hn^0.75 for RC MRF | eq. 4 | U2 | to confirm |

**Common site** (zone 1, soil C, which is below a 0.15 g PGA): plateau **0.24 g**, Sa(1 s) **0.136 g**. DCN
design values are 0.069 g and 0.039 g.

**Free sources.** https://distantreader.org/stacks/journals/tjer/tjer-4051.pdf ;
https://www.omanobserver.om/article/1161238/business/economy/oman-building-code-paving-the-way-for-safety-and-sustainability-in-construction

**Open questions.** How the OBC 2024 relates to the OSC 2013 (does the OSC survive as the seismic chapter?). The
legal instruments. Drift limits.

---

## 15. Jordan

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Jordanian National Building Codes (Jordanian National Building Council, under the National Building Law) | various | National Building Law (number **to confirm**; "Law 7 of 1993" commonly cited) | — | — |
| Jordanian Code for Loads and Forces | 1990 (IISEE World List 2024 lists this; first seismic provisions in the 1985 loads code) | — | 1990 | Loads (and seismic, historically) |
| Jordanian Code for Earthquake-Resistant Buildings | 2005, "updated 2009" (NBC secretary, Jordan News 24 Feb 2023) | — | 2005/2009 | Seismic |
| Seismic map update | new map of 35 zones discussed by the NBC (Jordan News 16 Sep 2023) | draft | 2023 | **to confirm** whether published |
| Concrete | Jordanian concrete code (ACI-based?); "the Arab concrete code" is mentioned in the press | — | — | **to confirm** |

**Lineage.** One source says the structural provisions follow IBC. UBC 97/IBC for seismic and ACI 318 for
concrete are likely (**to confirm**).

**Numbers.** None read.

**Free sources.** https://iisee.kenken.go.jp/worldlist/Web/63_Jordan.htm (with a 1990 PDF at
`../63_Jordan/63_Jordan_Code.pdf`, not downloaded) ;
https://www.jordannews.jo/Section-109/News/Jordan-approves-climate-codes-maps-35-earthquake-zones-30914

**Open questions.** The current seismic code edition and its basis. The concrete code edition. The 35-zone map
values.

---

## 16. Lebanon

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| **Decree 14293/2005** (public safety: buildings, installations, lifts, fire and earthquake protection) | 2005 | Decree, in force 24 Mar 2005; repeals decrees 11264/1997 and 12266/1997 (earthquake requirements) | 2005 | Requires earthquake-resistant design (FAOLEX/LEAP record via search, L2-type, page refused) |
| **Decree 7964/2012** | 2012 | Decree of 7 Apr 2012 amending 14293 | 2012 | **Minimum horizontal design acceleration raised from 0.20 g to 0.25 g** (press via search) |
| Design codes | none national | — | — | Foreign standards (American or French) adopted de facto (IFPO / OpenEdition book, T1) |

**Lineage.** UBC 97 / IBC / ACI 318 or PS 92 / EN 1998 are used directly ("close"). The decree only fixes the
hazard floor.

### Numbers

| Item | Value | Clause | Sources | Status |
|---|---|---|---|---|
| Minimum horizontal acceleration | 0.25 g (was 0.20 g) | Decree 7964/2012 | search summaries of press (T1) | to confirm |

**Free sources.** https://leap.unep.org/en/countries/lb/national-legislation/decree-no-14293-2005-issuing-requirements-and-conditions (403) ;
https://books.openedition.org/ifpo/13276

**Open questions.** The decree text itself: which code the 0.25 g enters (UBC Z or EN ag?), and any
importance/soil rules. Enforcement since 2012.

---

## 17. Iraq

### In force

| Code | Edition | Instrument | Date | Scope |
|---|---|---|---|---|
| Iraqi Seismic Code | **2014** (replacing the 1997 code) | Ministry of Construction & Housing (code number **to confirm**) | 2014 | Seismic |
| Iraqi building design codes | from 1987 (GEM) | — | — | Loads and concrete (**to confirm**) |

### Lineage

| Code | Mother | How |
|---|---|---|
| Iraqi Seismic Code 2014 | **IBC 2012 / ASCE 7-10** | Adapts (spectrum like ASCE except the long-period branch) |
| Iraqi Seismic Code 1997 | UBC 1985 | Adapted (historic) |

**Numbers.** Base shear in the Kurdistan region is much higher under 2014 than 1997 (Taha & Hasan, EAJSE 2018,
via search). No parameters read. **to confirm**.

**Free sources.** https://eajse.tiu.edu.iq/index.php/eajse/article/view/318 ;
https://conferences.tiu.edu.iq/iec/wp-content/uploads/2018/02/iec2018.03.pdf (both blocked to scripts)

**Open questions.** The code number and text. The Ss/S1 values for Baghdad, Erbil and Sulaymaniyah. R for RC
frames. The concrete code (Iraqi code vs ACI 318).

---

## (a) Comparison across countries

D = L = 1 is the ULS factor sum for dead + live. Values marked † are inherited from the mother code because the
national text was not read; all are **to confirm** unless marked.

| Country | D+L sum | Office live load | Behaviour factor, ductile RC frame | Drift limit and how it is computed |
|---|---|---|---|---|
| South Africa | 2.8 (1.2 + 1.6); STR-P 1.35 + 1.0 | 2.5 kPa expected (SANS 10160-2 B1) | q 5 for walls (frames: value not seen) | 0.025h (T < 0.7 s), 0.020h (T > 0.7 s), on q-amplified displacement |
| Morocco | 2.85 (BAEL practice) | NF P 06-001 practice: 2.5 kPa † | K = 5 (ND3), 3.5 (ND2) | K·Δel ≤ 0.007h (class I), 0.010h (class II) |
| Algeria, RPA 2003 | 2.85 (CBA 93) | 2.5 kPa (DTR B.C 2.2) | R = 5 | R·δe ≤ 1.0 % h |
| Algeria, RPA 2024 | 2.85 | idem | **R = 5.5** | νA·Δ ≤ 0.0075h (νA = 0.5) |
| Tunisia | 2.85 (BAEL) | — | no code | no code |
| Nigeria | 3.0 (BS 8110) or 2.85 (EN) | 2.5 kPa (BS 6399) † | no seismic code | — |
| Kenya | EN per Kenya NA † | EN cat. B, NA † | EN q (DCM 3.9 multi-bay) † | EN ν·dr ≤ 0.005/0.0075/0.010h † |
| Ethiopia | 2.85 † | EN cat. B † | EN q0 † | ν·dr ≤ 0.005 / **0.0075** / 0.010h |
| Ghana | 2.8 (IBC/ASCE) † | 2.4 kPa † | R 8 (SMF) † | 0.020h with Cd † |
| Uganda | (BS practice) 3.0 † | — | P factor (NZS 4203 style) | ≤ 0.010 |
| Israel 2023 | EN-type † (SI 412-1.1 NDPs not read) | SI 412-1.2 not read | EN-type q † | EN-type ν·dr † |
| UAE Dubai | 2.8 (ASCE 7-16) | per chosen code (ASCE 2.4 kPa) | R 8 (ASCE 7-16) | 0.020hsx with Cd·δe/Ie |
| UAE RAK | 2.8 | **2.5 kN/m²** (official) | R 8.5 (UBC 97 SMRF) † | h/40 (T < 0.7 s), h/50 (T > 0.7 s), inelastic (UBC 0.7R·ΔS) |
| Qatar | 2.85 (BS EN) † | — | — | — |
| Oman OSC | — | — | **q 3.5** (DCN), 1.0 (DCL) | not read |
| Oman OBC 2024 | 2.8 (ASCE 7) † | 2.4 kPa † | R 8 † | 0.020h † |
| Jordan | 2.8 or 3.1 (ACI) † | — | — | — |
| Lebanon | ACI practice † | — | UBC/ACI practice † | — |
| Iraq 2014 | 2.8 (ASCE 7-10) † | — | R 8 † | 0.020h † |
| Egypt | 3.0 (1.4 + 1.6, ECP 203) | 2.5–3.0 kPa | R 5 limited ductility (7 sufficiently ductile) | ν on ds = 0.7·R·de |
| Saudi Arabia | 2.8 (SBC 301, ASCE 7) | 2.4 kN/m² | R 8 | 0.020hsx (ASCE) |
| Iran | 2.8 (Topic 6, 1.2 + 1.6) † | Topic 6 | Ru 6.5 (2800 5th ed.) | 0.020–0.025 by group |

Elastic spectra at the common site (stiff soil, about 0.15–0.25 g; ordinary occupancy):

| Code | Input | Plateau (g) | Sa at 1 s (g) | Design plateau, RC frame |
|---|---|---|---|---|
| RPA 2003 | zone IIa grp 2, A 0.15 (ZPA 0.19 g), S2 | 0.47 | 0.25 | 0.094 (R 5) |
| RPA 2024 | zone IV, A 0.20, Type 1, S2 | 0.60 | 0.30 | 0.109 (R 5.5) |
| ES EN 1998:2015 | zone 5, ag 0.20, B, Type 1 (EN corners) | 0.60 | 0.30 | 0.15 (q 3.9) † |
| SANS 10160-4 | zone I, ag 0.10 (the only zone), ground 2 | 0.30 | 0.15 † | 0.072 (q 5, ρ 1.2) |
| OSC 2013 | zone 1, soil C | 0.24 | 0.136 | 0.069 (q 3.5) |
| RAK (UBC 97 2A) | Z 0.15, SC | 0.45 | 0.25 | 0.053 (R 8.5) |

---

## (b) Proposed lineage edges (mermaid)

```mermaid
flowchart LR
  EN1990["EN 1990/1991"]
  EN1998["EN 1998-1:2004"]
  EN1992["EN 1992-1-1"]
  ASCE716["ASCE 7-16"]
  ASCE710["ASCE 7-10"]
  ACI19["ACI 318-19"]
  IBC["IBC"]
  UBC97["UBC 97"]
  BS8110["BS 8110"]
  BAEL["BAEL 91"]
  CSA["CSA S16"]
  NZS4203["NZS 4203:1992"]

  EN1990 -. "adapts (SA format 1.2/1.6)" .-> SANS160["SANS 10160-1..3<br/>South Africa"]
  EN1998 -. "EN 1998 spectrum, own zones/drift" .-> SANS4["SANS 10160-4:2017<br/>South Africa"]
  BS8110 -. "adapts" .-> SANS100["SANS 10100-1<br/>South Africa"]
  CSA -. "adapts" .-> SANS162["SANS 10162-1<br/>South Africa"]

  UBC97 -. "close" .-> RPS["RPS 2000/2011<br/>Morocco"]
  BAEL --> MAPR["BAEL practice<br/>Morocco/Tunisia"]

  EN1998 -. "adapts (RPA notation)" .-> RPA24["RPA 2024<br/>Algeria"]
  RPA03["RPA 99/2003<br/>Algeria"] -. "superseded" .-> RPA24
  BAEL -. "adapts" .-> CBA["CBA 93<br/>Algeria"]

  EN1990 --> KSEN["KS EN 1990-1998 + NA<br/>Kenya NBC 2024"]
  EN1998 --> KSEN
  EN1992 --> KSEN
  EN1990 --> ESEN["ES EN 1990-1998:2015<br/>Ethiopia"]
  EN1998 --> ESEN

  IBC -. "modified adoption" .-> GHBC["GS 1207:2018<br/>Ghana"]
  IBC -. "IBC 2000 in part" .-> NBCN["NBC 2006<br/>Nigeria"]
  BS8110 --> NGP["BS/EN practice<br/>Nigeria"]
  NZS4203 -. "close" .-> US319["US 319:2003<br/>Uganda"]

  EN1998 -. "adapts" .-> SI413["SI 413:2023<br/>Israel"]
  EN1990 -. "adapts" .-> SI412["SI 412-1.1/1.2:2023<br/>Israel"]
  ASCE710 -. "amendment 5 (2013), Ss/S1/TL" .-> SI413old["SI 413:1995+A5<br/>Israel (cancelled 2026)"]

  ASCE716 --> DBC["DBC 2021 Part F<br/>Dubai"]
  ACI19 --> DBC
  IBC -. "IBC 2012?" .-> ADIBC["ADIBC 2013<br/>Abu Dhabi"]
  UBC97 -. "seismic zone 2A" .-> RAK["RAK regulations<br/>UAE"]
  ASCE716 --> RAK

  EN1992 -. "QCS 2014 refs" .-> QCS["QCS 2014<br/>Qatar"]
  EN1998 -. "q, DCL/DCN" .-> OSC["OSC 2013<br/>Oman"]
  ASCE716 -. "SSD/S1D spectrum shape" .-> OSC
  IBC --> OBC["OBC 2024<br/>Oman"]

  UBC97 -. "close" .-> JNBC["JNBC seismic 2005/2009<br/>Jordan"]
  UBC97 -. "practice" .-> LEB["Decree 14293/2005 + 7964/2012<br/>Lebanon"]
  ASCE710 -. "IBC 2012/ASCE 7-10" .-> ISC14["Iraqi Seismic Code 2014"]

  EN1998 -. "EN 1998" .-> ECP201["ECP 201-2012<br/>Egypt"]
  ASCE716 -. "SBC 301-2018; 2024 base TBC" .-> SBC301["SBC 301<br/>Saudi Arabia"]
  ASCE716 -. "method" .-> STD2800["Standard 2800 5th<br/>Iran"]
```

---

## (c) Sources

| # | Source | URL | Weight | Used for |
|---|---|---|---|---|
| 1 | IISEE World List 2024, Algeria | https://iisee.kenken.go.jp/worldlist/Web/1_Algeria.htm | T1 | RPA status, CGS price |
| 2 | RPA 99/2003, English (IISEE PDF) | https://iisee.kenken.go.jp/worldlist/01_Algeria/1_Algeria_Code.pdf | F2 | RPA 2003 values (p. 29 rendered) |
| 3 | Derradji & Merabet, ENSTP thesis 2025 | https://dspace.enstp.edu.dz/bitstreams/63849c50-78c6-489d-ae83-ed0e2913e0eb/download | U2 | RPA 2024 values |
| 4 | Tlemcen thesis (RPA 2023 draft) | https://dspace.univ-tlemcen.dz/server/api/core/bitstreams/9ca2c13f-e6bf-495a-adb9-f8906c18a2c5/content | U2 | draft differences |
| 5 | Algérie-Éco 22 May 2024 | https://www.algerie-eco.com/2024/05/22/belaribi-publication-de-la-version-actualisee-des-regles-parasismiques-algeriennes/ | T1 | RPA 2024 announcement |
| 6 | Radio Algérie 10 Oct 2024 | https://news.radioalgerie.dz/fr/node/53305 | T1 | approval Sept. 2024 |
| 7 | SANS 10400-B:2012 (Ndlambe) | https://www.ndlambe.gov.za/wp-content/uploads/2023/07/SANS10400-PART-B-STRUCTURAL-DESIGN.pdf | F2 | SA reference chain |
| 8 | le Roux & Wium, JSAICE 54(1) 2012 | https://scielo.org.za/pdf/jsaice/v54n1/08.pdf | U2 | q 5 walls, drift |
| 9 | Roth & Gebremeskel, JSAICE 59(1) 2017 | https://repository.up.ac.za/items/2d34f76c-fe60-413b-9631-125d985b9be0 | U2 | ag 0.1 g, ρ, q steel |
| 10 | Bakker et al., JSAICE 64(1) 2022 | https://scielo.org.za/pdf/jsaice/v64n1/03.pdf | U2 | γw 1.6, wind map 2019 |
| 11 | SII SI 413 page | https://www.sii.org.il/he/lobby/standardization/standard-page/?id=1540 | O3 | SI 413:2023 |
| 12 | SII SI 412-1.1 page | https://www.sii.org.il/he/lobby/standardization/standard-page?id=1535 | O3 | SI 412:2023 |
| 13 | SII SI 466-1 page | https://www.sii.org.il/lobby/standardization/standard-page?id=1677 | O3 | SI 466:2022 |
| 14 | SII public SI 413 annexes | https://www.sii.org.il/lobby/standardization/puublic-standards/413/ | O3 | free maps |
| 15 | IISEE Israel | https://iisee.kenken.go.jp/worldlist/Web/29_Israel.htm | T1 | amended 2023 |
| 16 | Dubai Res. 37/2021 | https://dlp.dubai.gov.ae/Legislation%20Reference/2021/Administrative%20Resolution%20No.%20(37)%20of%202021%20Amending%20the%20Bylaw%20Concerning.html | L2 | Dubai loads |
| 17 | DDA DBC summary | https://dda.gov.ae/-/media/B6D27743B4FC484C80BF40509A6F3D55.pdf | O3 | DBC Part F basis |
| 18 | DM DBC page | https://www.dm.gov.ae/business/dubai-building-code/ | O3 | 2021 only edition listed |
| 19 | ICC BSJ on DBC | https://www.iccsafe.org/building-safety-journal/bsj-technical/dubai-executive-council-issues-dubais-new-building-code | T1 | DBC dates |
| 20 | RAK structural regulations | https://sanad.mun.rak.ae/docs/structural-regulations | O3 | RAK values |
| 21 | Emirates247 on ADIBC 2013 | https://emirates247.com/news/emirates/new-abu-dhabi-building-code-2013-10-01-1.522966 | T1 | ADIBC |
| 22 | Waris et al., TJER 19(1) 2022 | https://distantreader.org/stacks/journals/tjer/tjer-4051.pdf | U2 | OSC 2013 |
| 23 | Oman Observer 27 Oct 2024 | https://www.omanobserver.om/article/1161238/business/economy/oman-building-code-paving-the-way-for-safety-and-sustainability-in-construction | T1 | OBC 2024 |
| 24 | NCA Handbook No. 5 (Kenya) | https://www.nca.go.ke:81/media/structural_design.pdf | O3 | KS EN references |
| 25 | Climate-laws LN 47/2024 | https://climate-laws.org/document/legal-notice-no-47-approving-the-national-building-code-2024_166f | T1 | Kenya LN date |
| 26 | KEBS Gazette Notice 15384 | https://www.kebs.org/wp-content/uploads/2025/10/Gazette-Notice-no.-15384_24th-October-2025.pdf | L2 (not read; via search) | Kenya NAs 2025 |
| 27 | Zewdie 2017, AAU thesis | https://etd.aau.edu.et/bitstreams/f840093e-b8ab-4fcc-a8e2-72ba0db28e37/download | U2 | ES EN 1998:2015 |
| 28 | IISEE Ethiopia, Ghana, Uganda, Jordan | https://iisee.kenken.go.jp/worldlist/Web/WorldList_TOP.htm | T1 | status |
| 29 | US 319:2003 PDF | https://iisee.kenken.go.jp/worldlist/54_Uganda/54_Uganda_Code.pdf | F2 | Uganda |
| 30 | AllAfrica Tunisia 18 Mar 2026 | https://fr.allafrica.com/stories/202603180190.html | T1 | no Tunisian code |
| 31 | Structville 2020 | https://structville.com/2020/09/structural-design-and-detailing-standards-in-nigeria.html | T1 | Nigeria practice |
| 32 | Jordan News 2023 (×2) | https://www.jordannews.jo/Section-109/News/Earthquake-building-code-in-force-since-1993-official-27198 | T1 | Jordan |
| 33 | LEAP/FAOLEX Decree 14293/2005 | https://leap.unep.org/en/countries/lb/national-legislation/decree-no-14293-2005-issuing-requirements-and-conditions | L2-type (via search only) | Lebanon |
| 34 | Taha & Hasan, EAJSE 2018 | https://eajse.tiu.edu.iq/index.php/eajse/article/view/318 | U2 (via search only) | Iraq |
| 35 | Decree 550/2024 transcription | https://alberonsy.com/?p=4909 | T1 (faithful transcription with gazette date) | Egypt |
| 36 | Amlak / SIMA on SBC 2024 | https://amlak.net.sa/en/73090/ ; https://sima-ksa.com/market-insight/update-of-the-saudi-building-code-system-2024 | T1 + T1 | Saudi SBC 2024 |
| 37 | Prior audit map (Egypt, Iran) | `/private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/codes-audit/russia-vietnam-iran-egypt/MAP.md` | — | baseline |

---

## (d) Egypt, Saudi Arabia, Iran: re-verification

| Question | Finding as of Nov 2026 | Sources | Status | Difference from the prior notes |
|---|---|---|---|---|
| Is ECP 201-2012 still in force? | **Yes**, as far as found: no decree for a new loads/seismic code. An Akhbar El-Yom report (Aug 2026) quotes the HBRC head saying a "third edition of the Egyptian code" would be issued within two months. The code is not named; a Parlmany piece (Aug 2026) speaks of a seismic-code update after a 2026 earthquake. Neither is confirmed | search summaries (T1) | to confirm | **New**: a possible ECP 201 third edition in late 2026; watch for a decree |
| Is ECP 203-2020 English version official? | **Yes**: Ministerial Decree 550 of 2024, issued 12 Jun 2024, published in Al-Waqa'i al-Misriya 31 Jul 2024. Art. 1: "the English version of the Egyptian Code for Design and Construction of Concrete Structures 2020, attached, is adopted" | alberonsy transcription (T1, read); prior audit (same decree) | to confirm (no gazette scan) | Same as before; date and gazette confirmed again |
| SBC 2024: editions and dates | The National Committee announced the **SBC 2024** suite replacing SBC 2018. 180-day transition from early Jan 2025; **mandatory from 30 Jun 2025**. Three new codes: seismic design of steel; repair and rehabilitation of concrete structures; GFRP-reinforced concrete | Amlak 8 Jan 2025 (T1); SIMA (T1); search summary of AESG/Argaam | to confirm (2, no O3) | **New** relative to the SBC 2018 baseline |
| SBC 301-2024 / 304-2024 mother codes | **Not found**. SBC 301-2018 follows ASCE 7-16 and SBC 304-2018 follows ACI 318-14. No source states ASCE 7-22 or ACI 318-19 for 2024 | — | to confirm | Gap: read sbc.gov.sa |
| Standard 2800 5th edition status | Binding for new public-funded contracts from **1 Tir 1405 (22 Jun 2026)**: PBO circular 1405/49981 of 13 Ordibehesht 1405 (3 May 2026), replacing the 4th-edition circular 98/60544. BHRC publication Z-1166, ISBN 978-600-113-581-1. ASCE 7-16/22 method (Ss, S1, SDC, Ru/Ω0/Cd) | prior audit read the circular (ISSS notice) and the BHRC PDF; a fresh search found nothing new or contrary | as in prior audit | No change |

---

## Coverage summary

- **Countries covered:** 22, plus the 3 re-verifications. Depth varies widely. Algeria (RPA 2003 and 2024),
  Israel (2023 Eurocode package) and South Africa have the most detail. Ghana, Qatar, Jordan, Iraq, Kuwait,
  Bahrain and Tanzania are thin.
- **Values marked checked:** 1. The SI 413:2023 publication, gazette and transition, with the 1995 edition
  cancelled 05/07/2026; it rests on two official SII pages. Everything else is **to confirm**. That is mostly
  because official texts are sold, or their hosts blocked automated access.
