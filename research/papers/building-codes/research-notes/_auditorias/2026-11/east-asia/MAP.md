# China, Korea and Japan: map of the building codes

Audit of 2026-11-29, following `docs/codes/METHOD.md` of the stabileo-code-audit worktree (steps 1 to 3: find,
evaluate, analyse against the mother; step 4 started). Nothing here is implemented in Stabileo yet, so every
code below is **not yet** in the "What Stabileo implements" sense.

How to read the status marks:
- **read**: the value was read in the official or legal text cited, or in a faithful copy of it (one source);
- **cross-read**: read in two independent sources;
- **to confirm**: from a secondary source, an older edition, a press summary or memory of the code. It must not
  be encoded as `checked` until the official text is read;
- **computed**: derived here from values that carry their own mark;
- clause numbers are those of the edition named. Values are short numbers only; no text is reproduced.

Units: kN/m² = kPa; 1 kgf ≈ 9.81 N; Japanese law writes loads in N/m² (1,800 N/m² = 1.8 kN/m²).

**Three traps apply to the whole family:**
1. **China measures concrete on 150 mm cubes.** C30 means fcu,k = 30 MPa on cubes, roughly a 24–25 MPa cylinder
   (f′c or EN fck). GB design values are already divided by γc (C30: fc = 14.3 MPa, ft = 1.43 MPa). Korea and
   Japan use cylinders (fck, Fc), as ACI and EN do.
2. **China and Japan have no response modification factor R.** China designs members for an elastic
   "frequent earthquake" (63 % in 50 years) with load factor 1.4 and a member factor γRE; Japan checks an elastic
   Co = 0.2 load by allowable stress and, for larger buildings, an explicit ultimate lateral strength
   Qun = Ds·Fes·Qud with Co = 1.0. A Stabileo profile cannot express either as "Cs = SDS/(R/Ie)".
3. **Japan's design is allowable stress, with no load factors and no φ.** Long-term G + P against Fc/3 and F/1.5;
   short-term G + P + K against 2Fc/3 and F (Order Arts. 82, 90, 91, **read**). The AIJ RC standard follows the
   same format. The concrete design module needs a second safety format, not a new φ table.

---

## 0. What is in force on 2026-11-29, and what changed in 2021–2026

| Country | Code (role) | In force today | Legal instrument | Pending or recent |
|---|---|---|---|---|
| China | **GB 55001-2021** General code for engineering structures (basis, actions, combinations) | Yes, from 2022-01-01 | MOHURD Announcement 2021 No. 70 (2021-04-09): mandatory code, every clause binding; conflicting clauses of other standards yield to it (**read**, announcement text in the mirror) | — |
| China | **GB 55002-2021** General code for seismic precaution of buildings and municipal engineering | Yes, from 2022-01-01 | MOHURD Announcement 2021 No. 61 (2021-04-09), same wording (**read**) | — |
| China | **GB 55008-2021** General code for concrete structures | Yes, from 2022-04-01 | MOHURD announcement, 2021-09-08 (dates from a paid translation, **to confirm**) | — |
| China | GB 55006-2021 General code for steel structures | Yes (from 2022-01-01, **to confirm**) | MOHURD | — |
| China | **GB 50009-2012** Load code for the design of building structures | Yes, as a design standard below GB 55001 | MOHURD Announcement No. 1405 (2012-05-28), from 2012-10-01 (**read**). Its mandatory clauses were repealed by GB 55001 and its partial factors 1.2/1.35/1.4 are overridden by 1.3/1.5 | A revision is in MOHURD's programme (not checked) |
| China | **GB/T 50010-2010 (2024 edition)** Standard for design of concrete structures | Yes, from 2024-08-01 | MOHURD announcement of 2024-04-24: partial revision of 26 clauses; renamed from 规范 (code) to 标准 (standard) and renumbered GB → **GB/T** (press summary, **to confirm** against the announcement; the Beijing commission cites "GB/T 50010-2010 (2024 edition)", **read**) | — |
| China | **GB/T 50011-2010 (2024 edition)** Standard for seismic design of buildings | Yes, from 2024-08-01 | **MOHURD Announcement 2024 No. 61** (2024-04-24), reposted by Panjin municipality: partial revision, renamed 建筑抗震设计标准, number GB/T 50011-2010 (**read** in the repost; the revised clauses are a scanned PDF not extracted) | — |
| China | **GB 18306-2015** Seismic ground motion parameters zonation map of China, **with Amendment No. 1** | Yes; amendment in force **2026-02-27** | National standard (mandatory, "GB"), SAMR/SAC; Amendment 1 approved in **SAMR/SAC National Standard Announcement 2026 No. 12** of 2026-02-27, implementation the same day (**read**, announcement reposted by the Xinjiang market regulator) | Content of the amendment not read |
| China | GB 50017-2017 Standard for design of steel structures | Yes | MOHURD | — |
| Korea | **KDS 41 12 00:2022** Building design loads | Yes | Korean Design Standard notified by MOLIT (October 2022, full revision of the building structural code announced in MOLIT Public Notice 2022-562, **read**); published by KCSC | **MOLIT notice 2026-464** (2026-04-01 to 04-21) proposed an amendment of KDS 41 12 00 on snow loads (search result only, **to confirm** whether adopted) |
| Korea | **KDS 41 17 00:2022** Seismic design of buildings | Yes, revised 2022-10-11 (enacted 2019-03-14) | Same notice; validity review every three years from 2023-01-01 (**read**, cover pages) | — |
| Korea | KDS 41 20 00 (building concrete) with the **KDS 14 20 xx** concrete series; KDS 41 30 10 (building steel) with KDS 14 31 xx | Yes | Same | — |
| Japan | **Building Standard Law** (Act No. 201 of 1950) | Yes; latest amendment loaded on e-Gov: Act No. 23 of 2026-05-27 | Statute (**read**, Art. 20) | — |
| Japan | **Enforcement Order** (Cabinet Order No. 338 of 1950), Arts. 36–106 (structure) | Yes; latest amendment loaded on e-Gov: Cabinet Order No. 284 of 2026-09-16 | Cabinet order (**read**, Arts. 74–97) | — |
| Japan | MLIT (ex-Ministry of Construction) notifications: 1793/1980 (Z, Rt, Ai), 1792/1980 (Ds, Fes), 1791/1980 (route 2), 593/2007 (route 1), 1454/2000 (wind), 1455/2000 (snow), 1457/2000 (CARLS) | Yes | Ministerial notifications under the Order (**read**: 1793 full; 1792 Fes part and Ds summary; 1454 amendment summary) | 1454 amended by MLIT Notification 1437 of 2020-12-07, in force 2022-01-01 (**read**) |
| Japan | AIJ Recommendations for Loads on Buildings, 5th ed. (2015) | Recommendation, not law | — | The next edition was being written for 2025; NDL lists none after 2015 (**read**, catalogue) |
| Japan | AIJ Standard for Structural Calculation of Reinforced Concrete Structures, **2024** | Academic standard, used to meet the Order | — | Published 2024-12, 578 pp., ISBN 978-4-8189-0682-2 (**read**, NDL record); 2018 edition before it |

Four traps follow from the table:
1. **"GB/T 50010-2024" and "GB/T 50011-2024" are not the official numbers.** The official designations are
   **GB/T 50010-2010 (2024 edition)** and **GB/T 50011-2010 (2024 edition)**. Profiles should use those, and the
   2010 base text with its 2015/2016 partial revisions plus the 2024 one.
2. **The general codes override the design standards.** Where GB/T 50011 still prints γG = 1.2 and γEh = 1.3
   (2016 text, §5.4.1, **read**), GB 55002 requires γG ≥ 1.3 and γEh ≥ 1.4 (§4.3.2, **read**). Where GB 50009 lists
   offices at 2.0 kN/m², GB 55001 requires 2.5 (Table 4.2.2, **read**). Encode the GB 550xx value; record the GB/T
   value as superseded.
3. **Korean numbering changed in 2022.** Building loads moved from KDS 41 10 15 to **KDS 41 12 00**, and building
   steel is **KDS 41 30 10**, not KDS 41 31. KDS 41 17 00:2022 still sends its load combinations to "KDS 41 10 15
   §1.5" (cl. 8.1.2, **read**), a stale cross-reference.
4. **Japan's seismic values are not in the Order.** Z, Rt, Ai, Ds, Fes, wind V0 and E live in MLIT notifications;
   the Order only gives the formulas, Co ≥ 0.2 and the checks. Both are free and official, in separate places.

---

## 1. China

### 1.0 The 2021–2024 reform: mandatory general codes and recommended design standards

Until 2021, mandatory force sat in individual "mandatory clauses" (强制性条文) scattered through the GB design codes
(GB 50009-2012 had 13, GB 50011-2010 had about 40). From 2022 China moved to the model of a few **mandatory
engineering construction codes** (工程建设强制性规范, numbered GB 550xx), each "fully mandatory", that set performance
targets and the minimum values; the old design codes become **standards** that show one way to comply:
- The announcements of GB 55001 and GB 55002 (**read**) say that every clause must be applied, that the mandatory
  clauses of existing standards are repealed at the same time, and that where an existing standard disagrees the
  general code prevails.
- In 2024 MOHURD went one step further for concrete and seismic design: GB 50010 and GB 50011 were partially revised,
  renamed from 规范 (code) to 标准 (standard) and renumbered **GB/T** ("T" = 推荐, recommended). Their values remain the
  normal design method, but legally they are recommended; the binding minimum is the GB 550xx code.
- GB 50009-2012 and GB 50017-2017 keep the "GB" prefix (not yet converted) but lost their mandatory clauses to
  GB 55001 and GB 55006.
- GB 18306-2015 is a **mandatory national standard** in its own right (SAMR/SAC), outside the MOHURD series.

For Stabileo: a Chinese profile is a **stack**: GB 550xx minima on top of the GB/T or GB design standard. The
validator should refuse a GB/T value lower than the GB 550xx floor.

### 1.1 GB 55001-2021, general code for engineering structures

| | |
|---|---|
| Issuer | MOHURD (with SAMR) |
| Instrument | MOHURD Announcement 2021 No. 70, in force 2022-01-01 (**read**) |
| Mother | None; replaces the mandatory clauses of GB 50068 (unified reliability), GB 50009 and others |
| Scope by role | Basis of design, design working life, safety classes, partial factors, imposed loads, snow, wind, thermal, accidental actions |
| Access | Official text published by MOHURD (portal unreachable from this audit); faithful mirror on readthedocs (thirdParty, **read**); paid translations |

**Values (read in the mirror; cross-check against the MOHURD PDF before encoding)**
- Design working life (Table 2.2.2-1): temporary 5, ordinary buildings 50, especially important 70 years.
- Safety classes 1/2/3 (Table 2.2.1); importance factor γ0 (Table 3.1.12): **1.1 / 1.0 / 0.9** for persistent and
  transient situations; **1.0** for accidental and seismic situations.
- Partial factors for buildings (§3.1.13): permanent **≥ 1.3** unfavourable, ≤ 1.0 favourable; prestress the same;
  variable **≥ 1.5**; industrial floor live loads above 4 kN/m² **≥ 1.4**; variable favourable 0.
- Imposed loads (Table 4.2.2, kN/m², with ψc / ψf / ψq):

| Use | qk | ψc | ψf | ψq |
|---|---|---|---|---|
| Dwellings, dormitories, hotels, wards, nurseries | 2.0 | 0.7 | 0.5 | 0.4 |
| **Offices**, classrooms, outpatient rooms | **2.5** | 0.7 | 0.6 | 0.5 |
| Canteens, laboratories, reading and meeting rooms | 3.0 | 0.7 | 0.6 | 0.5 |
| Halls, theatres, fixed-seat stands | 3.5 | 0.7 | 0.5 | 0.3 |
| Shops, exhibition halls, stations, airport halls | 4.0 | 0.7 | 0.6 | 0.5 |
| Stands without fixed seats | 4.0 | 0.7 | 0.5 | 0.3 |
| Gyms, stages; sports halls, dance halls | 4.5 | 0.7 | 0.6 | 0.5 / 0.3 |
| Book stores and archives (shelves ≤ 2.5 m); compact shelving | 6.0; 12.0 | 0.9 | 0.9 | 0.8 |
| Plant rooms, lift machine rooms | 8.0 | 0.9 | 0.9 | 0.8 |
| Bathrooms, toilets | 2.5 | 0.7 | 0.6 | 0.5 |

- Reductions (§4.2.4–4.2.5): floor beams of dwellings with tributary area over 25 m², and of items 1(2) to 7 over
  50 m², ≥ 0.9; walls, columns and foundations by storeys above (Table 4.2.5): **2–3: 0.85; 4–5: 0.70; 6–8: 0.65;
  9–20: 0.60; > 20: 0.55**.
- Construction and maintenance point load on roof slabs, purlins, cantilevers ≥ 1.0 kN (§4.2.12); basement roof
  slab construction load ≥ 5.0 kN/m² (§4.2.13).
- Snow (§4.5): basic snow pressure at 50 years; ψ 0.7 / 0.6 / (0.5, 0.2 or 0 by climate zone); slope ≥ 60° gives
  zero snow when sliding is free.
- Wind (§4.6): basic wind pressure from the **10-minute mean speed at 10 m, 50-year return period**, **w0 ≥
  0.30 kN/m²** (§4.6.2); gust/response amplification for main structures **≥ 1.2** (§4.6.5); cladding factor
  ≥ 1 + 0.7·μz; topography factors ≥ 1.0 on hills, ≥ 0.75 in closed valleys, ≥ 1.20 at valley mouths
  (§4.6.6); directionality factor 1.0 unless ≥ 15 years of records (then max ≥ 1.0, min ≥ 0.8) (§4.6.7);
  wind ψ 0.6 / 0.4 / 0 (§4.6.10).

**Against ASCE 7 and EN 1990:** own lineage, closest to EN 1990 in form (ψ factors, γ0 by consequence class, a
50-year 10-minute wind with a factor of 1.5), but with ASCE-like products: 1.3G + 1.5Q = **2.80** at G = Q.

### 1.2 GB 50009-2012, load code

| | |
|---|---|
| Instrument | MOHURD Announcement No. 1405, in force 2012-10-01 (**read**) |
| Status | Design standard. Combination factors 1.2 (variable-controlled) and 1.35 (permanent-controlled) with 1.4 on variable loads (§3.2.4, **read**) are **superseded** by GB 55001 §3.1.13 |
| Access | Mirror on readthedocs (thirdParty, **read**); paid translations |

Still needed for what GB 55001 leaves to it:
- Wind: wk = βz·μs·μz·w0 for main structures and wk = βgz·μsl·μz·w0 for cladding (§8.1.1, **read**); basic wind
  pressure ≥ 0.3 kN/m², raised for high-rise and wind-sensitive structures (§8.1.2, **read**); w0 = v0²/1600
  (Annex E, **to confirm**); terrain categories A–D and the μz, βz, μs tables (not extracted).
- Snow: sk = μr·s0 with the μr cases of Table 7.2.1 (**to confirm**).
- City tables of w0 and s0 for 10, 50 and 100 years (Annex E, not extracted).
- Its office live load of **2.0 kN/m²** (Table 5.1.1, **read**) is overridden by GB 55001's 2.5.

### 1.3 GB 55002-2021 and GB/T 50011-2010 (2024 edition), seismic

**Identity**

| | GB 55002-2021 | GB/T 50011-2010 (2024 edition) |
|---|---|---|
| Issuer | MOHURD | MOHURD with AQSIQ (2010); MOHURD (2024 revision) |
| Instrument | Announcement 2021 No. 61, in force 2022-01-01 (**read**) | Base text 2010-05-31, in force 2010-12-01; partial revisions 2016 (Announcement No. 1199, from 2016-08-01: Appendix A cities and 10 clauses, to GB 18306-2015) and **2024 (Announcement 2024 No. 61, from 2024-08-01)** (**read**) |
| Role | Mandatory minima: performance levels, categories, αmax for all three levels, minimum shear coefficients, γ factors, γRE, seismic grades of RC buildings | The design method: site classification, spectrum shape, analysis rules, detailing |
| Access | readthedocs mirror (thirdParty, **read**) | 2016 Chinese text hosted by IISEE (BRI, Japan) and by a university (**read**); 2024 revised clauses: scanned PDF in the Panjin repost, not extracted |

**Inputs**
- Three ground-motion levels (GB 55002 Table 2.1.2, **read**): frequent (多遇) **63.2 % in 50 years**, design
  (设防) **10 % in 50 years**, rare (罕遇) **2 % in 50 years** (100-year exposure for utility tunnels).
- Intensity and design basic acceleration on **site class II** (GB 55002 Table 2.2.2-1, **read**): 6 → 0.05 g;
  7 → 0.10 g or 0.15 g; 8 → 0.20 g or 0.30 g; 9 → 0.40 g. Values come from GB 18306 (§1.4).
- Design earthquake group 1/2/3 from the GB 18306 characteristic period on class II: **0.35 / 0.40 / 0.45 s**
  (GB 55002 Table 2.2.2-2, **read**).
- Site classes I0, I1, II, III, IV by equivalent shear-wave velocity and overburden thickness (GB 50011 §4.1.6,
  **to confirm** the table); within ±15 % of a class boundary Tg is interpolated (GB 55002 §4.2.2, **read**).
- Precaution categories (GB 55002 §2.3, **read**): 甲 special, 乙 key (lifelines, schools, hospitals), 丙 standard,
  丁 moderate. **Categories 乙 and 甲 raise the seismic measures (detailing, grade) by one intensity, not the
  forces**; 甲 takes forces from a site-specific study. No importance factor multiplies the spectrum.
- Near-fault effect within 10 km of a seismogenic fault; topographic amplification of horizontal parameters
  **1.1 to 1.6** on ridges, isolated hills, slopes and bank edges (GB 55002 §4.1.1, **read**).

**Spectrum** (GB 55002 §4.2.2 and GB 50011 §5.1.4–5.1.5, **read**, 5 % damping):

| αmax | 6 (0.05 g) | 7 (0.10 g) | 7 (0.15 g) | 8 (0.20 g) | 8 (0.30 g) | 9 (0.40 g) |
|---|---|---|---|---|---|---|
| Frequent | 0.04 | 0.08 | 0.12 | 0.16 | 0.24 | 0.32 |
| Design | 0.12 | 0.23 | 0.34 | 0.45 | 0.68 | 0.90 |
| Rare | 0.28 | 0.50 | 0.72 | 0.90 | 1.20 | 1.40 |

| Tg (s) | I0 | I1 | II | III | IV |
|---|---|---|---|---|---|
| Group 1 | 0.20 | 0.25 | 0.35 | 0.45 | 0.65 |
| Group 2 | 0.25 | 0.30 | 0.40 | 0.55 | 0.75 |
| Group 3 | 0.30 | 0.35 | 0.45 | 0.65 | 0.90 |

- **Tg + 0.05 s for rare earthquakes.**
- Shape: linear rise from **0.45·αmax at T = 0** to η2·αmax at 0.1 s; plateau to Tg; **(Tg/T)^γ·η2·αmax** with
  γ = 0.9 to 5Tg; then a **linear** branch [η2·0.2^γ − η1(T − 5Tg)]·αmax to **6 s**, η1 = 0.02; periods over 6 s need
  special study. At 5 % damping η2 = 1.0; damping corrections γ = 0.9 + (0.05 − ζ)/(0.3 + 6ζ), η1 = 0.02 +
  (0.05 − ζ)/(4 + 32ζ) ≥ 0, η2 = 1 + (0.05 − ζ)/(0.08 + 1.6ζ) ≥ 0.55 (eqs. 5.1.5-1 to -3).
- **Site class changes only Tg, not αmax.** GB 18306 gives site amplification factors for PGA (Annex E, **to
  confirm**), but GB 50011's αmax table depends on intensity alone.

**Procedures**
- Base shear method: FEk = α1·Geq with **Geq = 0.85·GE** for multi-storey buildings; top additional force δn·FEk
  (§5.2.1, **read**). Mode superposition otherwise; time-history supplements for tall buildings (8 deg site I/II
  and 7 deg > 100 m, 8 deg III/IV > 80 m, 9 deg > 60 m; Table 5.1.2-1, **read**), each record ≥ 65 % and the
  average ≥ 80 % of the spectral base shear.
- Gravity representative value GE (GB 55002 Table 4.1.3, **read**): dead + **0.5 snow**, **0.5 floor live load**
  (equivalent uniform; **0.8** for libraries and archives; **1.0** when the live load is taken as actual), roof live
  load excluded, crane hook loads 0.3 (rigid) or 0.
- **Minimum storey shear** VEki ≥ λ·ΣGj at every storey (GB 55002 §4.2.3, **read**): λ0 = **0.008, 0.016, 0.024,
  0.032, 0.048, 0.064** (6, 7, 7 (0.15 g), 8, 8 (0.30 g), 9) for torsionally irregular or T < 3.5 s structures;
  0.75·λ0 for T > 5 s; (9.5 − T1)/6 · λ0 between; weak storeys × 1.15.
- Section check S ≤ R/γRE (GB 55002 §4.3.1–4.3.2, **read**):
  S = γG·SGE + γEh·SEhk + γEv·SEvk + ΣγDi·SDik + Σψi·γi·Sik, with **γG ≥ 1.3** (≤ 1.0 favourable), **γEh = 1.4** (with
  γEv = 0.5 when horizontal dominates), **γEv = 1.4** (γEh 0.5) when vertical dominates; wind ψw = 0 for ordinary
  buildings, **0.2** where wind controls; other variables γi ≥ 1.5. The 2016 text of GB 50011 §5.4.1 still prints
  1.2 / 1.3 / 1.4 (**read**); GB 55002 prevails.
- γRE (GB 55002 Table 4.3.1, **read**): RC beams in bending **0.75**; columns with axial ratio < 0.15 **0.75**, ≥ 0.15
  **0.80**; walls in eccentric compression **0.85**; all members in shear or eccentric tension **0.85**; steel members
  0.75 (strength), 0.80 (stability); masonry 0.9–1.0; **1.0** when vertical earthquake controls.
- Vertical earthquake required for long spans and long cantilevers at intensity ≥ 8, and tall buildings at 9
  (GB 55002 §4.1.2, **read**).

**Checks and limits**
- **Elastic drift under the frequent earthquake**, all load factors 1.0 (GB 50011 Table 5.5.1, **read**): RC frame
  **1/550**; frame–wall, flat slab–wall, frame–core tube **1/800**; walls and tube-in-tube **1/1000**; transfer
  storeys 1/1000; steel **1/250**.
- **Elastoplastic drift of the weak storey under the rare earthquake** (Table 5.5.5, **read**): RC frame **1/50**
  (raised 10 % for axial ratio < 0.40 and 20 % with 30 % extra confinement, 25 % at most); frame–wall 1/100; walls
  1/120; steel 1/50. Required for RC frames at 7–9 deg with storey yield-strength coefficient < 0.5, buildings over
  150 m, and others (§5.5.2).
- **Seismic grade** (抗震等级, one to four) of RC buildings by category, intensity, system and height (GB 55002 Table
  5.2.1; GB 50011 Table 6.1.2, **read**). Frame structures: 6 deg grade 4 (≤ 24 m) or 3; 7 deg 3 or 2; 8 deg 2 or 1;
  9 deg 1; frames of 18 m span or more one grade higher (**cross-read**, the frame row of the GB 55002 mirror table
  was lost in extraction and is taken from GB 50011).
- Maximum heights of RC systems (GB 50011 Table 6.1.1, **read**): frames 60 / 50 / 40 / 35 / 24 m (6, 7, 8 (0.2 g),
  8 (0.3 g), 9); frame–wall 130 / 120 / 100 / 80 / 50 m.
- Capacity design: column end moments ΣMc = ηc·ΣMb with **ηc = 1.7 / 1.5 / 1.3 / 1.2** for grades 1–4 in frame
  structures, **1.4 / 1.2 / 1.1** in frames of other systems; base of ground-floor columns × the same factors
  (GB 50011 §6.2.2–6.2.3, **read**); beam shear amplification ηvb (§6.2.4).
- **Axial compression ratio** N/(fc·A) limits for columns (GB 50011 Table 6.3.6, **read**): frame structures **0.65 /
  0.75 / 0.85 / 0.90** (grades 1–4); frame–wall and tubes 0.75 / 0.85 / 0.90 / 0.95; never above 1.05; −0.05 for shear
  span ratio ≤ 2; +0.10 with composite hoops, +0.05 with a core bar group.
- Beam end tension steel ≤ 2.5 %; continuous top and bottom bars ≥ 2φ14 (grades 1–2) or 2φ12 (§6.3.4, **read**);
  column sides ≥ 400 mm for grades 1–3 over two storeys (§6.3.5, **read**).
- Frame members of grade 2 or higher, transfer beams and columns: concrete **≥ C30** (GB 55002 §5.1.2, **read**).

**Against ASCE 7 and EN 1998:** own lineage. New procedures throughout (three levels, γRE, grades, axial ratio
limits, rare-earthquake drift check); the spectrum is one-parameter like EN but its descending branch decays as
T^−0.9 and it has a linear tail to 6 s instead of a 1/T² branch.

### 1.4 GB 18306-2015 with Amendment No. 1 (2026), seismic zoning map

| | |
|---|---|
| Issuer | AQSIQ and SAC (2015); SAMR and SAC (Amendment 1) |
| Instrument | Mandatory national standard; Amendment 1 in SAMR/SAC Announcement 2026 No. 12, effective 2026-02-27 (**read**) |
| Content | Maps of the basic peak ground acceleration (10 % in 50 years, class II site) and characteristic period; four ground-motion levels (frequent, basic, rare, very rare; frequent ≈ 1/3 of basic, rare ≈ 1.6–2.3 × basic, **to confirm**); site adjustment of PGA by site class (Annex E, **to confirm**); Appendix C tables of townships (Tables C.1–C.32) |
| Access | Mandatory GB standards are readable for free on SAMR's openstd viewer (not checked in this audit); paid translations |
| Amendment 1 | Content not read. A translation vendor lists it as folded into the 2015 text. Before encoding the township tables, read the amended Appendix C on openstd |

Since 2015 every township has at least 0.05 g (intensity 6); there is no non-seismic zone (**to confirm**).

### 1.5 GB 55008-2021 and GB/T 50010-2010 (2024 edition), concrete

| | GB 55008-2021 | GB/T 50010-2010 (2024 edition) |
|---|---|---|
| Role | Mandatory minima for concrete structures | Design standard (limit states with partial factors) |
| Instrument | MOHURD, 2021-09-08, in force 2022-04-01 (**to confirm**) | MOHURD announcement of 2024-04-24, in force 2024-08-01, renamed and renumbered GB/T (**to confirm**, press summary) |
| Mother | — | Own lineage (Chinese limit-state format, close to EN 1992 in method) |
| Access | Paid translation excerpt only; no free copy found | No free full text found; paid translations; online readers of uncertain provenance |

**What the 2024 revision changed** (press summary of the MOHURD announcement, **to confirm**, 26 clauses):
C15 removed; plain concrete ≥ **C20**; reinforced concrete ≥ **C25** (was C20); **≥ C30** with 500 MPa bars and for
members of seismic grade 2 or higher; HRB335 removed (to GB/T 1499.2-2018); minimum solid slab **80 mm** (was 60);
composite slab topping 50 mm (was 40); slabs with only 500 MPa bars ρmin = max(0.15 %, 0.45·ft/fy) (§8.5.1); the
extra 0.1 % column steel on site class IV removed (§11.4.12). GB 55008 sets the same C25 floor (**cross-read**:
paid translation excerpt and press summary).

**Design basis (GB 50010, to confirm every value against the 2024 text)**
- Strength classes on 150 mm cubes; prism characteristic fck = 0.88·αc1·αc2·fcu,k; design fc = fck/1.4 (C30: fck
  20.1, **fc 14.3**, ftk 2.01, **ft 1.43** MPa).
- Bars: HRB400 fyk 400, **fy 360**; HRB500 fyk 500, **fy 435** (γs 1.1 and 1.15).
- Flexure: rectangular block **α1·fc** over depth **x = β1·xn**, α1 = 1.0 and β1 = 0.8 up to C50; **εcu = 0.0033**;
  balanced depth ξb = β1/(1 + fy/(Es·εcu)) = **0.518** (HRB400), **0.482** (HRB500).
- Shear: slabs without links V ≤ 0.7·βh·ft·b·h0 with βh = (800/h0)^¼ (h0 below 800 taken as 800, so βh = 1.0);
  beams Vcs = αcv·ft·b·h0 + fyv·(Asv/s)·h0 with αcv = 0.7 (1.75/(λ + 1) for concentrated loads); minimum link ratio
  0.24·ft/fyv; section limit 0.25·βc·fc·b·h0.
- Punching: Fl ≤ 0.7·βh·ft·η·um·h0 (um at h0/2).
- Minimum steel (§8.5.1, a former mandatory clause): beams and slabs max(**0.20 %**, 45·ft/fy %) → 0.20 % for C30 with
  HRB400; columns total **0.55 %** (HRB400) or **0.50 %** (HRB500), each side 0.2 %; maximum column steel 5 %.
- Seismic columns (GB 50011 Table 6.3.7-1, **to confirm**): middle and side columns of frame structures 1.0 / 0.8 /
  0.7 / 0.6 % (grades 1–4), raised 0.05 % for 400 MPa bars below 500 MPa class.
- Serviceability: crack width wlim **0.3 mm** (environment class I) or **0.2 mm**; deflection l0/200 (l0 < 7 m),
  l0/250 (7–9 m), l0/300 (> 9 m) under the quasi-permanent combination with creep.

### 1.6 Steel: GB 55006-2021 and GB 50017-2017 (brief)

Limit states with resistance factors γR on fy: Q235 **1.090**, Q355 to Q460 **1.125** to 1.180 by thickness (GB
50017 Table 4.4.1, **to confirm**); design strength f (Q235, t ≤ 16 mm) 215 MPa, Q355 305 MPa (**to confirm**).
Seismic steel detailing in GB/T 50011 Chapter 8 by steel seismic grade. Not read; listed for the steel phase.

---

## 2. Korea

### 2.0 From KBC to KDS

- **History** (cross-read in the KDS cover pages and the CODIL history page): the Building Act's "Rules on
  structural standards of buildings" plus the Architectural Institute of Korea's building structural design code
  (KBC 2005, KBC 2009, KBC 2016). KBC 2009 already followed IBC 2006 / ASCE 7-05 in structure: SDS = S·2.5·Fa·⅔,
  SD1 = S·Fv·⅔, 2400-year MCE, site classes SA–SE (IISEE copy of KBC 2009 §0306, **read**).
- **2016–2019 code conversion:** MOLIT merged design standards and specifications into the Korean Design Standards
  (KDS) and Korean Construction Specifications (KCS), managed by the **Korea Construction Standards Center (KCSC)**
  of KICT. KDS 41 17 00 was enacted 2019-03-14 (**read**).
- **2022 full revision** of the building structural code (MOLIT Public Notice 2022-562, **read**): new
  classification; wind improved and flood loads and construction-stage loads added; composite, aluminium and
  glass structures added; cold-formed, stainless and ALC standards. Loads became **KDS 41 12 00:2022**; seismic
  **KDS 41 17 00:2022** (2022-10-11); building concrete **KDS 41 20 00**; building steel **KDS 41 30 10**; KDS 14 is the
  cross-sector series (concrete 14 20 xx, steel 14 31 xx) that the building codes cite.
- **Access:** every KDS is free on the KCSC portal (kcsc.re.kr) as PDF and viewer, official (portal confirmed via the
  CODIL links; the documents were read in a faithful copy carrying the KCSC header).

### 2.1 KDS 41 12 00:2022, building design loads

Not opened in this audit (the KCSC viewer is a script application). Values below are **to confirm**:
- Live loads (KBC 2016 lineage): dwellings 2.0 kN/m², offices 2.5 kN/m², office lobbies and corridors higher;
  live load reduction by influence area in the ASCE manner.
- Basic wind speed V0: **10-minute mean at 10 m**, with the regional table replaced by a **map** in 2022; 28 m/s is
  a common regional value; a directionality factor was introduced in 2022 (software release notes and a 2022 paper,
  handbook kind, **cross-read** for the map and directionality only).
- Combinations (ASCE family): 1.4D; 1.2D + 1.6L + 0.5(Lr or S or R); 1.2D + 1.0E + 1.0L + 0.2S; 0.9D + 1.0E; wind
  at 1.0W or 1.3W depending on edition (**to confirm**).
- Snow: ground snow by region, amendment proposed in 2026 (§0).

### 2.2 KDS 41 17 00:2022, seismic design of buildings

| | |
|---|---|
| Issuer | MOLIT (Building Safety Division); drafted by the Architectural Institute of Korea; advisory review KCSC |
| Edition | Enacted 2019-03-14, revised **2022-10-11** (**read**) |
| Mother | ASCE 7 / IBC (through KBC 2009–2016): same SDS–SD1 spectrum, R–Ω0–Cd table, SDC A–D, ELF formula |
| Access | Official and free at KCSC; faithful copy with KCSC header on kim2kie.com (**read**) |

**Inputs (read)**
- Seismic grades and importance factor IE (Table 2.2-1): grade 특 (special) **1.5**, grade I **1.2**, grade II **1.0**.
- Performance objectives by grade (Table 2.4-2): special: life safety at **2400 years** and operational at 1000;
  grade I: collapse prevention 2400, life safety **1400** years; grade II: collapse prevention 2400, life safety
  **1000** years. The design earthquake is ⅔ of the MCE spectrum times IE.
- Effective ground acceleration **S = Z × 2.0** (risk factor for 2400 years, KDS 17 10 00 Table 4.2-3); zone factor
  Z from KDS 17 10 00 Tables 4.2-1/2: zone I **0.11 g**, zone II **0.07 g** (500-year; values **to confirm** in KDS 17 10
  00), so S = **0.22 g** and **0.14 g**; a value from the national hazard map is allowed but ≥ 80 % of Z × 2.0 (§3.2).
- Site classes per KDS 17 10 00 §4.2.1.2, by depth to bedrock and soil shear-wave velocity (S1 rock, S2–S3 shallow,
  S4–S5 deep; **to confirm** the class definitions). Site factors (Tables 4.2-1/2, **read**):

| Site | Fa at S ≤ 0.1 / 0.2 / 0.3 | Fv at S ≤ 0.1 / 0.2 / 0.3 |
|---|---|---|
| S1 | 1.12 / 1.12 / 1.12 | 0.84 / 0.84 / 0.84 |
| S2 | 1.4 / 1.4 / 1.3 | 1.5 / 1.4 / 1.3 |
| S3 | 1.7 / 1.5 / 1.3 | 1.7 / 1.6 / 1.5 |
| S4 | 1.6 / 1.4 / 1.2 | 2.2 / 2.0 / 1.8 |
| S5 | 1.8 / 1.3 / 1.3 | 3.0 / 2.7 / 2.4 |

- Fv × 0.8 where bedrock is deeper than 20 m and Vs ≥ 360 m/s; Fa and Fv × 1.1 for S5 of unknown depth; site-specific
  results ≥ 80 % of the table values (§4.2.2–4.2.3, **read**).

**Spectrum and base shear**
- SDS = S·2.5·Fa·⅔ and SD1 = S·Fv·⅔ (eqs. 4.2-4/5; equation images lost in extraction, **cross-read** with KBC 2009
  eqs. 0306.3.1/2); four branches (ramp, plateau SDS, SD1/T, SD1·TL/T²) with **TL = 5 s** (§7.2, **read** "5초").
- SDC (Tables 5.2-1/2, **read**): SDS ≥ 0.50 or SD1 ≥ 0.20 → D for every grade; 0.33–0.50 / 0.14–0.20 → D for
  special, C otherwise; 0.17–0.33 / 0.07–0.14 → C or B.
- Cs = SDS/(R/IE) ≤ SD1/((R/IE)·T) (and SD1·TL/((R/IE)·T²) beyond TL), with a lower bound (eq. 7.2-5; value lost
  in extraction, **to confirm**: 0.044·SDS·IE or 0.01).
- Approximate period Ta = Ct·hn^x, **Ct = 0.0466, x = 0.9** for RC moment frames (§7.2.4, **read**); upper-limit
  coefficient Cu on computed periods (Table 7.2-1, 1.4 at SD1 ≥ 0.4, **read**).
- Load combinations: by reference to "KDS 41 10 15 §1.5" (cl. 8.1.2, **read**; stale, see §0).

**Systems and limits (read)**
- Table 6.2-1 (R, Ω0, Cd): RC **special moment frame 8, 3, 5.5**; intermediate 5, 3, 4.5; ordinary **3, 3, 2.5** (30 m
  height limit in SDC D); steel special 8, 3, 5.5; intermediate 4.5, 3, 4; ordinary 3.5, 3, 3; composite special
  8, 3, 5.5.
- Allowable storey drift Δa (Table 8.2-1): **0.010·hsx** (special), **0.015·hsx** (grade I), **0.020·hsx** (grade II),
  on Cd·δe/IE as ASCE. Operational checks: 1.0 % for special, 0.5 % for grades I and II (§15).
- Special moment frame steel connections ≥ 0.03 rad plastic rotation, intermediate ≥ 0.01 rad (§10.8, **read**).

**Against ASCE 7-16:** identical procedures and system coefficients; changes are the hazard definition (zone
factor × 2.0 instead of mapped Ss, S1), Korean site classes and factors, grade-dependent drift (0.010 / 0.015 /
0.020 instead of ASCE's risk-category table), and performance objectives at 1000 / 1400 / 2400 years.

### 2.3 KDS 14 20 xx and KDS 41 20 00, concrete

| | |
|---|---|
| Mother | **KCI 2012** (Korea Concrete Institute) for the first KDS 14 (2016), then **KCI 2017** for the 2021 revision; both on the ACI 318 strength-design model |
| Access | Free at KCSC (not opened); values from a university journal paper citing KDS 14 20 20:2021 (**read**) |

**Values**
- Flexure (KDS 14 20 20:2021, from KCI 2017; **read** in the paper, Table 1): stress **η·(0.85·fck)** over depth
  **β1·c**, with η = **1.00** (fck ≤ 40), 0.97 (50), 0.95 (60), 0.91 (70), 0.87 (80), 0.84 (90 MPa) and β1 = **0.80**
  (≤ 50), 0.76 (60), 0.74 (70), 0.72 (80), 0.70 (90). KCI 2012 had ACI's β1 = 0.85 to 0.65.
- εcu = 0.0033 up to 40 MPa, reducing above (**to confirm**).
- An alternative parabola–rectangle method with **material factors φc = 0.65, φs = 0.90** applied to the stresses
  (limit-state format, from the KCI 2017 appendix; **read** in the paper).
- Strength reduction factors: tension-controlled **0.85** (ACI 318: 0.90), compression-controlled 0.65 tied and 0.70
  spiral, shear and torsion 0.75 (**to confirm**).
- Minimum flexural steel by φMn ≥ 1.2·Mcr instead of ACI's ρmin formula (**to confirm**).
- Load factors as ASCE 7 (1.2D + 1.6L).

### 2.4 Steel: KDS 14 31 xx and KDS 41 30 10

LRFD in the AISC 360 model; seismic steel in KDS 14 31 60 (cited by KDS 41 17 00 §10.8, **read**). Not opened.

---

## 3. Japan

### 3.0 The legal structure

| Level | Instrument | What it holds | Access |
|---|---|---|---|
| Statute | Building Standard Law, Act No. 201 of 1950, Art. 20 | The four structural categories by height and construction (**read**): over **60 m** → time-history analysis and the **Minister's individual approval**; ≤ 60 m and timber ≥ 4 storeys or > 16 m, steel ≥ 4 storeys, **RC or SRC over 20 m** → seismic deformation check (routes 2 or 3, or CARLS); smaller → allowable stress (route 1) | e-Gov, official, free |
| Cabinet order | Enforcement Order, No. 338 of 1950 | Arts. 36–80: construction rules by material (RC Arts. 71–79); Arts. 81–82-6: calculation routes; Arts. 83–88: loads and seismic force; Arts. 89–99: allowable stresses and material strengths (**read**) | e-Gov, official, free |
| Ministerial notifications | MLIT (formerly Ministry of Construction) 告示 | Z, Rt, Ai (1793/1980), Ds and Fes (1792/1980), route 2 per material (1791/1980), route 1 (593/2007), wind E, V0 and Cf (1454/2000), snow (1455/2000), CARLS (1457/2000), time history (1461/2000), material F values (2464/2000 bars, 1794/1980 history) | MLIT notice database and building-guidance pages, official, free |
| Technical guidance | "Technical standards for structural calculation of buildings" (MLIT-supervised commentary, sold) and MLIT's 2024 tentative English guideline (**read**, hosted by IISEE) | Commentary and worked rules | partly free |
| Academic standards | AIJ: RC standard 2024; Recommendations for Loads 2015; steel standards | Member formulas used to satisfy the Order; loads recommendations beyond the law | **sold** |

### 3.1 Loads in the Order and the notifications

**Combinations for allowable stress design** (Order Art. 82 item ii, **read**): no load factors.

| State | General | Heavy-snow areas |
|---|---|---|
| Long-term, normal | G + P | G + P |
| Long-term, snow | — | G + P + 0.7S |
| Short-term, snow | G + P + S | G + P + S |
| Short-term, storm | G + P + W | G + P + W; G + P + 0.35S + W |
| Short-term, earthquake | G + P + K | G + P + 0.35S + K |

For overturning and pull-out, P is reduced to the actual live load. Ultimate checks under CARLS use **G + P + 1.4S**
and **G + P + 1.6W** (+ 0.35S in heavy-snow areas) (Art. 82-5 item ii, **read**).

**Live loads** (Art. 85, **read**; N/m² → kN/m²): three values per room, for slabs / beams–columns–foundations /
seismic force.

| Room | Slab | Frame | Seismic |
|---|---|---|---|
| Dwelling rooms; bedrooms and wards | 1.8 | 1.3 | **0.6** |
| Offices | **2.9** | **1.8** | **0.8** |
| Classrooms | 2.3 | 2.1 | 1.1 |
| Department-store and shop floors | 2.9 | 2.4 | 1.3 |
| Assembly, fixed seats | 2.9 | 2.6 | 1.6 |
| Assembly, other | 3.5 | 3.2 | 2.1 |
| Garages and car aisles | 5.4 | 3.9 | 2.0 |
| Corridors, entrances, stairs serving (3)–(5) | as assembly "other" | | |
| Roof terraces, balconies | as dwellings (schools, department stores: as shops) | | |

- Column and foundation axial force reduced by number of floors supported (Art. 85 §2): **0.95** (2), 0.90 (3), 0.85
  (4), 0.80 (5), 0.75 (6), 0.70 (7), 0.65 (8), **0.60** (9 or more); not for assembly floors.
- Commercial warehouses ≥ **3.9 kN/m²** (Art. 85 §3).

**Snow** (Art. 86, **read**): unit weight **≥ 20 N/m² per cm** of depth (heavy-snow areas may set more); design
depth set by the local authority under Notification 1455; roof shape factor **μb = √cos(1.5β)** (zero at β > 60°);
depth may be reduced to 1 m where snow removal is customary, with a posted notice.

**Wind** (Art. 87, **read**): q = **0.6·E·V0²** N/m²; **V0 between 30 and 46 m/s** set by MLIT per municipality
(Notification 1454); E = Er²·Gf with Er from terrain roughness I–IV and height, Gf the gust factor (**read** in a
prefecture guide; Zb, ZG, α values **to confirm**); q may be halved behind an effective windbreak (§3); force
coefficients by notification or wind tunnel (§4). Roughness rules amended by Notification 1437 of 2020, in force
2022-01-01 (**read**).

**Seismic force** (Art. 88 and Notification 1793, **read**):
- Storey shear coefficient **Ci = Z·Rt·Ai·Co** applied to the weight above level i (dead + seismic live load, + snow in
  heavy-snow areas).
- **Z = 1.0, 0.9, 0.8 or 0.7** by region (Okinawa 0.7; Tokyo and Osaka 1.0).
- **Co ≥ 0.2** for allowable stress; **≥ 0.3** for timber buildings on designated very soft ground; **Co ≥ 1.0** when
  computing the required ultimate lateral strength (Art. 88 §2–3).
- Design period **T = h·(0.02 + 0.01·α)**, α = share of the height in timber or steel storeys (so T = 0.02·h for
  RC).
- Soil types and **Tc: type 1 (rock, hard gravel, Tertiary) 0.4 s; type 2 (others) 0.6 s; type 3 (alluvium ≥ about
  30 m, recent fill) 0.8 s**.
- **Rt = 1** for T < Tc; **1 − 0.2·(T/Tc − 1)²** for Tc ≤ T < 2Tc; **1.6·Tc/T** for T ≥ 2Tc. A special study may lower
  Rt, but not below **¾** of the formula.
- **Ai = 1 + (1/√αi − αi)·2T/(1 + 3T)**, αi = weight above level i over total weight (a distribution of the shear
  coefficient, not of forces).
- Basement: horizontal seismic coefficient **k ≥ 0.1·(1 − H/40)·Z**, H the depth in m (capped at 20 m).

### 3.2 Seismic calculation routes

| Route | Applies to | Checks |
|---|---|---|
| Allowable stress only (route 1) | Small buildings below the Art. 20 item ii thresholds (RC up to 20 m) | Art. 82 with Co = 0.2; plus Notification 593 of 2007: for RC, enough wall and column area (Σ2.5·α·Aw + Σ0.7·α·Ac ≥ Z·W·Ai, α = √(Fc/18) ≤ √2, **to confirm**) or for steel, larger seismic force and brace-end and joint rules (**read** in the MLIT guideline, values to confirm) |
| Route 2 (許容応力度等計算) | Specified buildings ≤ **31 m** | Art. 82; **drift ≤ 1/200** under Co = 0.2 (**1/120** if finishes can follow) (Art. 82-2); **stiffness ratio Rs ≥ 0.6** and **eccentricity ratio Re ≤ 0.15** in every storey (Art. 82-6); material rules of Notification 1791 (for RC, wall and column area and shear amplification, **to confirm**) |
| Route 3 (保有水平耐力計算) | Buildings over 31 m (up to 60 m), and lower ones that fail route 2 | Art. 82, drift 1/200, and **Qu ≥ Qun = Ds·Fes·Qud** per storey, with Qud from Co = 1.0 (Art. 82-3) |
| CARLS (限界耐力計算) | Alternative to route 3 | Response-spectrum method (Art. 82-5, §3.3) |
| Time history and Minister's approval | Over **60 m** (Act Art. 20 item i) | Notification 1461 of 2000 |

**Ds** (Notification 1792): RC **0.30 to 0.55**, steel and timber **0.25 to 0.50** (**cross-read**: MLIT 2024 English
guideline and MLIT's notice summary). For RC, by member rank FA–FD and wall rank WA–WD and the wall share βu: frame
dominated (βu ≤ 0.3) FA 0.30, FB 0.35, FC 0.40, FD 0.45; wall dominated (βu > 0.7) up to 0.55 (**read** in the MLIT
summary table, cells partly garbled; **to confirm** each cell).

**Fes = Fs·Fe** (Notification 1792 item 7, **cross-read**): **Fs = 1.0 for Rs ≥ 0.6, 2.0 − Rs/0.6 below**; **Fe = 1.0
for Re ≤ 0.15, 1.5 for Re ≥ 0.30**, linear between. So Fes reaches 3.0 at most.

### 3.3 CARLS spectrum (Art. 82-5 and Notification 1457)

At outcropped engineering bedrock, in m/s² (Art. 82-5 item iii and v, **read**):

| | T < 0.16 s | 0.16–0.64 s | T ≥ 0.64 s |
|---|---|---|---|
| Damage limit (rare) | (0.64 + 6T) | **1.6** | 1.024/T |
| Safety limit (extremely rare) | (3.2 + 30T) | **8.0** | 5.12/T |

multiplied by Bi (distribution), Fh (damping reduction, **1.5/(1 + 10h)**), Z and Gs (surface amplification).
Simplified Gs (Notification 1457 §10, **read** in the MLIT guideline): type 1: 1.5 (T < 0.576), 0.864/T, 1.35
(T ≥ 0.64); types 2 and 3: 1.5 (T < 0.64), 1.5·T/0.64 up to **gv = 2.025** (type 2) or **2.7** (type 3) at Tu =
0.64·gv/1.5; detailed Gs ≥ 0.23. Damage-limit drift 1/200 (1/120). **Allowable stress for the damage limit, material
strength for the safety limit.**

### 3.4 Reinforced concrete: the Order and the AIJ RC standard

**Order rules (read)**
- Concrete: 4-week compressive strength ≥ **12 N/mm²** (9 lightweight) (Art. 74).
- Columns (Art. 77): ≥ 4 main bars; ties ≥ **6 mm**, spacing ≤ **150 mm** (≤ **100 mm** within twice the column's
  smaller dimension from beams or slabs) and ≤ **15 × smallest bar diameter**; **tie ratio ≥ 0.2 %**; smaller dimension
  ≥ **1/15** of the distance between supports (unless calculated); main bars **≥ 0.8 %** of the concrete section.
- Beams: doubly reinforced, with stirrups (Art. 78).
- Cover (Art. 79): non-bearing walls and slabs **20 mm**; bearing walls, columns and beams **30 mm**; elements in contact
  with soil **40 mm**; foundations **60 mm** (excluding blinding).
- Allowable stresses (Art. 91): long-term compression **Fc/3**, tension and shear **Fc/30** (Notification values above
  Fc 21), bond 0.7 (0.6 lightweight); short-term **twice** the long-term values. Material strength (Art. 97):
  compression Fc, tension and shear **Fc/10**, bond 2.1.
- Bars (Art. 90, 96): long-term F/1.5; short-term F; shear reinforcement capped at **390 N/mm²** for deformed bars
  (295 for round bars) in both allowable and material strength. F per Notification 2464 of 2000 (SD345 → 345, SD390
  → 390, **to confirm**); material strength of JIS bars may be taken as 1.1·F (**to confirm**).
- Steel (Art. 90, 96): long-term F/1.5, shear F/(1.5√3); short-term 1.5 × long-term; material strength F.

**AIJ Standard for Structural Calculation of RC Structures (2024)** (not read; sold; values **to confirm**)
- Allowable-stress member design: beams by pt with long-term steel stress capped (around 195–215 N/mm² by grade and
  size), short-term at F; shear long-term fs = min(Fc/30, 0.49 + Fc/100), short-term 1.5·fs, plus pw·wft terms.
- Minimum tension steel in beams **0.4 %** of b·d or 4/3 of the required; minimum shear reinforcement ratio 0.2 %.
- Ultimate formulas used for route 3 (in the MLIT-supervised technical standard): beam flexure Mu ≈ 0.9·at·σy·d;
  shear by the Arakawa mean–minus formula; Ds member ranks FA–FD from these and from the axial stress ratio.
- The 2024 revision is a new edition of 2018 (bond, foundations and shear walls were the topics of the last major
  revision, **to confirm** which edition).

### 3.5 AIJ Recommendations for Loads on Buildings, 5th edition (2015)

A non-binding reference (sold; abridged English versions about ¥1,650): reliability-based loads, wind including
across-wind and torsion, snow, seismic, tsunami and impact loads (2015 additions, **read** in a lecture summary).
Useful only as a fourth source and for rules the law leaves silent; never as a legal value.

---

## 4. RELATIONS

### 4.1 Lineage

| Code | Mother | What it keeps and what it changes |
|---|---|---|
| GB 55001-2021 | own (GB 50068 reliability) | EN-like format (ψ factors, γ0 by safety class, 50-year 10-minute wind) with 1.3/1.5 factors; offices 2.5 kN/m² |
| GB 50009-2012 | own | Superseded factors 1.2/1.35/1.4; wind and snow method still the working text |
| GB 55002-2021 + GB/T 50011-2010 (2024) | own (Soviet-era intensity scale origin, 1974–2010 lineage) | Three levels; frequent-earthquake design without R; γEh 1.4 with γRE; grades 1–4; axial ratio limits; T^−0.9 spectrum to 6 s |
| GB 18306-2015 + Amd. 1 | own | PGA and Tg on class II; no zone below 0.05 g |
| GB 55008-2021 + GB/T 50010-2010 (2024) | own (close to EN 1992 in method) | Cube grades; γc 1.4, γs 1.1/1.15; εcu 0.0033; generous concrete shear term |
| KDS 41 17 00:2022 | ASCE 7 / IBC through KBC 2009–2016 | Zone factor × 2.0; Korean site classes and factors; drift 0.010/0.015/0.020 by grade; TL 5 s |
| KDS 41 12 00:2022 | ASCE 7 (live loads, combinations); own wind map | Offices 2.5; 10-minute wind (to confirm) |
| KDS 14 20 xx (2021) | KCI 2017 → ACI 318 | φ 0.85 in tension (to confirm); η and β1 by fck; an alternative φc 0.65 / φs 0.90 method |
| BSL, Order and MLIT notifications | own (1981 "new seismic design method") | Two phases: Co 0.2 elastic allowable stress; Co 1.0 with Ds·Fes ultimate check; Ai distribution |
| AIJ RC 2024 | own | Allowable stress with ultimate-strength appendices; no φ |

The README graph should add: a China node group (GB 55001 → GB 50009; GB 55002 → GB/T 50011 ← GB 18306; GB 55008 →
GB/T 50010), an ASCE 7 → KDS 41 17 00 dotted edge ("via KBC 2009–2016"), ACI 318 → KCI 2017 → KDS 14 20 dotted
edge, and Japan as its own lineage (BSL/Order → notifications; AIJ beside them).

### 4.2 Spectra at a common site

Site: 475-year PGA about 0.20 g on stiff soil (China intensity 8 (0.20 g), site class II, group 2; ASCE 7
Ss 0.90, S1 0.36, site C, as in the South Asia map; EN ag = 0.20 g, ground B). **Korea cannot reach this site:** its
highest zone has a 500-year PGA of 0.11 g; it is shown at zone I, site S2. **Japan has no hazard map in the law:** the
site is taken as Z = 1.0, type 2 soil. All values computed; inputs carry their own marks.

| Code | Level | Plateau (g) | Corners (s) | Sa at T = 1 s (g) |
|---|---|---|---|---|
| GB 55002 / GB/T 50011 | frequent (63 %/50 y) | **0.16** | 0.1, Tg 0.40, 5Tg 2.0 | 0.16·(0.40)^0.9 = **0.070** |
| GB 55002 / GB/T 50011 | design (10 %/50 y) | **0.45** | 0.1, 0.40 | **0.197** |
| GB 55002 / GB/T 50011 | rare (2 %/50 y), Tg 0.45 | **0.90** | 0.1, 0.45 | **0.439** |
| ASCE 7 (two-parameter), site C | design (⅔ MCE) | SDS **0.72** | T0 0.10, Ts 0.50 | SD1 **0.36** |
| EN 1998-1, type 1, ground B | design (475 y) | 2.5·1.2·0.20 = **0.60** | TB 0.15, TC 0.50, TD 2.0 | **0.30** |
| KDS 41 17 00, zone I (S 0.22), S2 | design (⅔ of 2400 y) | SDS = 0.22·2.5·1.38·⅔ = **0.51** | T0 0.08, Ts 0.40, TL 5 | SD1 = 0.22·1.38·⅔ = **0.20** |
| Order Art. 88, Z 1.0, type 2 | moderate, Co 0.2 | **0.20** (Rt = 1 to 0.6 s) | Tc 0.6, 2Tc 1.2 | 0.2·0.911 = **0.18** |
| Order Art. 88, Z 1.0, type 2 | severe, Co 1.0 (elastic) | **1.00** | 0.6, 1.2 | **0.91** |
| CARLS, Z 1.0, type 2, h 5 % | damage limit at surface | 1.6·1.5 = 2.4 m/s² = **0.24** | 0.16, 0.64, Tu 0.86 | 1.024·2.025 = **0.21** |
| CARLS, Z 1.0, type 2, h 5 % | safety limit at surface | 8.0·1.5 = 12 m/s² = **1.22** | 0.16, 0.64, Tu 0.86 | 5.12·2.025 = **1.06** |

- **China's design-level spectrum is low against ASCE and EN** (0.45 against 0.60–0.72) because its αmax is about
  2.25 × PGA on class II and site class changes only Tg. Its frequent level is about 0.36 of the design level.
- **Japan's severe level (Co = 1.0, about 1.0 g elastic) is above every other code's design level**, and CARLS's
  safety-limit surface spectrum (1.2 g) shows the hazard it represents: a large earthquake at Z = 1.0, roughly the
  rare level of China.
- Korea's zone I design plateau (0.51 g) comes from a low PGA with a 2.5 × ⅔ × Fa chain; its corner Ts 0.40 s is
  close to China's Tg on class II.
- Long periods: China decays as T^−0.9 to 5Tg and linearly to 6 s; Japan's Rt keeps 1.6·Tc/T (1/T) with no 1/T²
  branch; ASCE, EN and Korea go to 1/T² beyond TL or TD.

### 4.3 Design level for an RC moment frame, and force reduction

| Code | Reduction | Design ordinate on the plateau | Load factor on E | Member side | Demand relative to nominal or characteristic strength |
|---|---|---|---|---|---|
| ASCE 7 (site C) | R 8, Ω0 3, Cd 5.5 | 0.72/8 = **0.090** | 1.0 | φ 0.90 (flexure) | ≈ **0.10** |
| KDS 41 17 00 (zone I, S2) | R 8, Ω0 3, Cd 5.5 | 0.51/8 = **0.063** | 1.0 | φ 0.85 (to confirm) | ≈ 0.074 (Korean hazard) |
| EN 1998-1 DCM / DCH | q = 3.0·αu/α1 = 3.9 / 4.5·αu/α1 = 5.85 | 0.60/3.9 = **0.154** / 0.103 | 1.0 | γM on materials | ≈ 0.15–0.10 on design strengths |
| GB 55002 + GB/T 50011, 8 deg | none; frequent level ≈ design/2.8 | **0.16** | **1.4** → 0.224 | γRE 0.75 (beams) – 0.85, on design strengths (fc/1.4, fy/1.1) | ≈ 0.75·0.224 = **0.17** on design strengths |
| BSL route 1/2, Z 1.0 | none (elastic) | **0.20** | 1.0, allowable short-term stress (steel at F, concrete 2Fc/3) | — | ≈ 0.20 at first yield |
| BSL route 3, Z 1.0 | Ds 0.30 (FA frame) to 0.55, × Fes 1.0–3.0 | **0.30** to 0.55 (Fes = 1) | 1.0 | ultimate strength (material strength, 1.1F for bars) | ≈ **0.30** at mechanism |

- **China and Japan ask for more explicit strength than ASCE and Korea.** China's member demand at 8 deg (about 0.17 W
  on design strengths) is about 1.7 times ASCE's 0.10 W on nominal strength; Japan asks for 0.20 W at first yield and
  0.30 W at mechanism for the most ductile RC frame. ASCE and Korea rely on overstrength and Ω0 to reach similar
  capacities, so the comparison of base shear alone overstates the difference.
- An implementer must not map Ds to 1/R: Ds multiplies an elastic Co = 1.0 shear and is checked against a computed
  mechanism strength, not against member design strengths.

### 4.4 Drift limits

| Code | Limit | Level and how drift is computed | Allowed elastic drift under the design-basis elastic spectrum (computed) |
|---|---|---|---|
| GB/T 50011 Table 5.5.1 | RC frame **1/550**; frame–wall 1/800; walls 1/1000; steel 1/250 | elastic, frequent earthquake, factors 1.0 | 0.00182/0.356 = **0.0051** (RC frame) |
| GB/T 50011 Table 5.5.5 | RC frame **1/50**; frame–wall 1/100; walls 1/120 | elastoplastic, rare earthquake, weak storey | — |
| KDS 41 17 00 Table 8.2-1 | **0.010 / 0.015 / 0.020·hsx** (special / I / II) | Cd·δe/IE under SDS/R forces | 0.020·8/5.5 = **0.029** (grade II) |
| Order Art. 82-2 | **1/200** (1/120 with flexible finishes) | elastic under Co = 0.2 | 5·0.005 = **0.025** under Co = 1.0 |
| ASCE 7 | 0.020·hsx (RC II, most buildings) | Cd·δe/Ie | **0.029** |
| EN 1998-1 | 0.005 / 0.0075 / 0.010·h (with ν 0.5) | q·de at the damage-limitation level | **0.010** (ductile finishes) to 0.005 |

- **China is the strictest on RC frame drift:** about 5 to 6 times ASCE, Korea and Japan, and twice EN, measured as
  elastic drift under the design-basis earthquake. It sits with the Andean codes of the Hispanic America map.
- Japan's 1/200 looks strict but is checked under Co = 0.2; Korea copies ASCE but tightens by grade.
- China also checks a rare-earthquake elastoplastic drift (1/50 for RC frames), which ASCE checks only through
  Cd·δe at the design level.

### 4.5 Live loads

| kN/m² | GB 55001-2021 | GB 50009-2012 | KDS 41 12 00 (to confirm) | Order Art. 85 (slab / frame / seismic) | ASCE 7-22 | EN 1991-1-1 |
|---|---|---|---|---|---|---|
| Dwellings | 2.0 | 2.0 | 2.0 | 1.8 / 1.3 / 0.6 | 1.92 | 2.0 (1.5–2.0) |
| Offices | **2.5** | 2.0 | 2.5 | **2.9 / 1.8 / 0.8** | 2.39 | 3.0 (2.0–3.0) |
| Live load in the seismic mass | **50 %** (80 % archives) | 50 % | storage 25 % (ASCE, to confirm) | explicit: dwellings 0.6, offices **0.8** (28–33 % of the slab value) | storage 25 % | ψE = φ·ψ2: offices 0.15–0.30 |
| Reduction for columns | by storeys: 0.85 (2–3) to **0.55** (> 20) | by storeys | by area (to confirm) | by floors supported: 0.95 (2) to **0.60** (≥ 9) | KLL area, ≥ 0.4 | αA or αn |
| Reduction for beams | ≥ 0.9 above 25 m² (dwellings) or 50 m² | yes | — | none (frame column already lower) | KLL area | αA |

- **Japan uses three values per room**, so its slab design load for offices (2.9) is above ASCE, while beams and columns
  use 1.8, below everyone, and the seismic mass carries 0.8.
- **China puts half of all floor live load in the seismic mass**, like India and Bangladesh; Korea and ASCE put none
  outside storage.
- China raised offices from 2.0 to 2.5 in 2022, matching Korea; EN asks more (3.0).

### 4.6 Combinations, dead and live with G = Q = 1

| | GB 55001 | GB 50009 (superseded) | KDS (ASCE family) | Order Art. 82 (Japan) | ASCE 7 | EN 1990 (6.10a/b) |
|---|---|---|---|---|---|---|
| D + L | 1.3 + 1.5 = **2.80** (× γ0 1.1 for class 1) | 1.2 + 1.4 = 2.60 | **2.80** | **2.00**, allowable stress | 2.80 | 2.65 |
| D = 3L | **5.40** | 5.00 (1.35·3 + 0.98 = 5.03) | 5.20 | 4.00 | 5.20 | 5.10 |
| Seismic | 1.3·GE + 1.4·Eh (GE with 0.5L) | 1.2·GE + 1.3·Eh | 1.2D + 1.0E + 1.0L + 0.2S | G + P + K (short-term allowable) | 1.2D + Ev + Eh + L + 0.15S | G + E + ψ2Q |
| Wind with gravity | ψw 0.2 only where wind controls, else 0 | — | (to confirm) | G + P + W | 1.0W | 1.5W |

- China and ASCE coincide at G = Q (2.80). For heavy dead load China asks 4 % more (5.40 against 5.20).
- Japan's unfactored sums pair with allowable stresses Fc/3 (long-term) and F/1.5, so the margin sits in the
  materials: roughly a global factor of 3 on concrete and 1.5 on steel at service level.

### 4.7 Concrete design against ACI 318 and EN 1992

| Topic | GB/T 50010 (2024) + GB 55008 | KDS 14 20 (2021) | AIJ RC 2024 + Order | ACI 318-19 | EN 1992-1-1, recommended |
|---|---|---|---|---|---|
| Strength measured on | **150 mm cube** (C30 ≈ f′c 24–25) | cylinder fck | cylinder Fc | cylinder f′c | cylinder fck |
| Safety format | γc 1.4, γs 1.1 (1.15 for 500 MPa), with 1.3G + 1.5Q, γ0 | φ (0.85 tension, to confirm), 1.2D + 1.6L | allowable stress, no factors | φ 0.90 / 0.75 / 0.65, 1.2D + 1.6L | γc 1.5, γs 1.15, 1.35G / 1.5Q |
| Minimum concrete for RC | **C25** (C30 with 500 MPa bars or grade ≥ 2) | (to confirm) | 12 MPa (Order Art. 74) | 17 MPa (21 in seismic) | by exposure class |
| Block stress × depth | **α1·fc** (1.0·fc) over **0.8·xn** | **η·0.85·fck** over **0.80·c** (≤ 50 MPa) | — (allowable stress; ultimate ≈ 0.9·at·σy·d) | 0.85·f′c over β1·c (0.85 at ≤ 28 MPa) | η·αcc·fck/γc over 0.8·x |
| εcu | **0.0033** | 0.0033 (to confirm) | — | 0.003 | 0.0035 |
| Depth limit in flexure | ξb **0.518** (HRB400), 0.482 (HRB500) | εt rules as ACI (to confirm) | — | c/dt ≤ 0.375 tension-controlled | x/d ≤ 0.45 without redistribution |
| Beam minimum steel | max(**0.20 %**, 45·ft/fy) = 0.20 % (C30, HRB400) | φMn ≥ 1.2·Mcr (to confirm) | 0.4 % or 4/3 of required (to confirm) | 0.28 % (f′c 30, fy 500) | 0.15 % (C30, fyk 500) |
| Column steel | **0.55 %** (HRB400) to 5 %; seismic frames 0.6–1.0 % | 1 %–8 % (to confirm) | **≥ 0.8 %** (Order Art. 77) | 1 %–8 % | 0.2 % to 4 % |
| Concrete shear term (25 MPa class, d 500, ρ 1 %) | 0.7·ft = **1.0 MPa design**, in beams with links and slabs without; no size effect below h0 800 | (1/6)·√fck, ACI 318-11 style (to confirm) → φVc/bd ≈ 0.63 | long-term min(Fc/30, 0.49 + Fc/100) ≈ 0.73 MPa (Fc 24), short-term × 1.5 (to confirm) | 0.44 MPa (with λs and ρw) | 0.57 MPa |
| Minimum ties / links | ρsv ≥ 0.24·ft/fyv | as ACI (to confirm) | **0.2 %** (Order Art. 77 for columns; AIJ for beams) | max(0.062√f′c, 0.35)/fyt | 0.08·√fck/fyk |
| Punching, 400 mm column, d 200 mm, ρ 1 % | 0.7·1.43·2400·200 = **480 kN** (C30, design; computed, formula to confirm) | as ACI (to confirm) | — | 594 kN (f′c 25) | 577 kN |
| Strong column factor | **ηc 1.7 / 1.5 / 1.3 / 1.2** (frame structures, grades 1–4) | 1.2 (to confirm) | none in law; mechanism chosen through Ds | 1.2 | 1.3 |
| Column axial limit in seismic frames | **0.65 / 0.75 / 0.85 / 0.90** (N/(fc·A), grades 1–4) | none (ACI) | in Ds member ranking (to confirm) | none | νd ≤ 0.65 (DCM), 0.55 (DCH) |
| Cover | by environment (GB 50010 Table 8.2.1, not read) | by exposure | **20 / 30 / 40 / 60 mm** (Order Art. 79) | 40 mm beams and columns (interior) | by exposure and structural class |
| Crack width | **0.3 mm / 0.2 mm** | (to confirm) | (AIJ, long-term stress caps) | indirect (bar spacing) | 0.3 mm (XC2–XC4) |

- **China's flexure is EN-like on cylinder terms** (design stress ≈ 0.58·f′c over 0.8·x, εcu 0.0033). The differences
  from ACI are the safety format (γ on materials), the larger balanced depth (0.52 against 0.375 for tension control)
  and the strong-column factor, up to 1.7.
- **China is more lenient on concrete shear** (0.7·ft with links, no size effect in beams) and **stricter on punching**
  (480 kN against 577–594) and on column axial load.
- **Korea is ACI with three local changes:** φ 0.85 in tension, η–β1 tied to fck (β1 0.80 at normal strengths where ACI
  gives 0.85) and εcu 0.0033. All three are marked to confirm.
- **Japan has no strength-design format:** a Stabileo module for Japan needs allowable stresses (Order Arts. 90–91)
  and, for route 3, member ultimate strengths and a pushover to Qun.

### 4.8 Rules one code has and others leave silent

**From GB 55002 and GB/T 50011**
- three explicit hazard levels, with a rare-earthquake elastoplastic drift check (RC frames 1/50) for weak storeys;
- a minimum shear coefficient at **every storey**, not only at the base, × 1.15 in weak storeys, reduced to 0.75 for
  long periods;
- topographic amplification of 1.1 to 1.6 and a near-fault rule within 10 km;
- Tg + 0.05 s for the rare level;
- axial compression ratio limits by seismic grade;
- category-based upgrading of detailing by one intensity without raising forces;
- vertical earthquake mandatory for long spans and cantilevers at 8 and 9 deg.

**From GB 55001**
- a design working life table (5 / 50 / 70 years) with γ0 by safety class;
- a minimum basic wind pressure of 0.30 kN/m², a minimum gust amplification of 1.2, and topography factors for closed
  valleys (0.75) and valley mouths (1.20);
- storey-count live load reduction to 0.55 above 20 storeys;
- helipad, construction and basement-roof construction loads (5.0 kN/m²).

**From KDS 41 17 00**
- performance objectives tied to return periods (1000, 1400, 2400 years) by seismic grade;
- site-factor adjustments for deep stiff soils (Fv × 0.8) and unknown-depth soft soils (× 1.1);
- a floor of 80 % of the zone-derived S on map values and site-specific results;
- drift limits graded by importance (0.010, 0.015, 0.020).

**From the Japanese Order and notifications**
- the **Ai distribution** of shear coefficients over height;
- an explicit **ultimate lateral strength check** (Qun = Ds·Fes·Qud) with numeric regularity penalties: stiffness ratio
  (Fs up to 2.0) and eccentricity ratio (Fe up to 1.5);
- numeric regularity limits Rs ≥ 0.6 and Re ≤ 0.15 that decide the calculation route;
- three live load values per room (slab, frame, seismic) and a floor-count reduction to 0.6;
- a basement seismic coefficient that decreases with depth, k ≥ 0.1·(1 − H/40)·Z;
- Co = 0.3 for timber on designated soft ground;
- snow unit weight per cm of depth, the roof factor √cos(1.5β), and reduction where snow removal is customary;
- halved wind pressure behind effective windbreaks;
- the CARLS bedrock spectrum with damping reduction 1.5/(1 + 10h) and surface amplification Gs;
- prescriptive RC minima in the law itself: column steel 0.8 %, tie ratio 0.2 %, tie spacing 100/150 mm, column
  slenderness 1/15, covers 20 to 60 mm.

---

## 5. What an implementer must build, code by code

| Code | Profile on | Data | Hooks |
|---|---|---|---|
| GB 55001-2021 | own (new "GB general" profile) | γ0, γG ≥ 1.3, γQ ≥ 1.5 (1.4 industrial > 4 kN/m²), Table 4.2.2 with ψc/ψf/ψq, storey reductions, w0 ≥ 0.30, snow and wind ψ | floor-value validator for any GB/GB/T profile beneath it; combination generator (fundamental, characteristic, frequent, quasi-permanent) |
| GB 50009-2012 | on GB 55001 | μz, μs, βz tables, terrain A–D, w0 and s0 by city (Annex E), μr cases | wk = βz·μs·μz·w0 (≥ 1.2 amplification per GB 55001); superseded 1.2/1.35/1.4 kept as history only |
| GB 18306-2015 + Amd. 1 | data only | PGA and Tg by township (Appendix C after Amd. 1), site adjustment factors | lookup by administrative code; record the amendment date |
| GB 55002 + GB/T 50011 (2024) | own (new) | αmax for three levels, Tg table, λ0, γRE, grade tables, height limits, drift tables | spectrum with T^−0.9 and linear tail to 6 s, damping corrections; Geq = 0.85·GE; storey-wise λ check; S ≤ R/γRE with γEh 1.4; elastic drift under frequent; weak-storey elastoplastic drift under rare; seismic grade → ηc and axial ratio limits |
| GB 55008 + GB/T 50010 (2024) | own (new; shares the partial-factor engine with EN 1992) | cube→fc, ft tables, fy by grade, ξb, ρmin, wlim, deflection limits, minimum grades | α1·fc block on 0.8·xn; ξb check; 0.7·ft shear terms; punching with η; seismic detailing from GB/T 50011 Chapter 6 |
| KDS 41 12 00:2022 | ASCE 7-16 style loads profile | live loads, wind map V0 (10-minute), snow | read the KCSC PDF first; flag the 2026 snow amendment |
| KDS 41 17 00:2022 | **ASCE 7-16** (shared with SNI 1726 and BCP 2021) | Z × 2.0, Fa/Fv tables, IE, R/Ω0/Cd, drift by grade, TL 5 s | site-factor adjustments (Fv × 0.8, × 1.1); 80 % floors; grade-based drift |
| KDS 14 20 xx (2021) / KDS 41 20 00 | ACI 318 (planned in Stabileo) | φ table, η and β1 by fck, εcu | φMn ≥ 1.2Mcr minimum (to confirm); optional φc/φs parabola–rectangle method |
| Order + MLIT notifications (loads) | own (new "allowable stress" family) | Art. 85 triple live loads and reduction, Z by region, Tc, V0 by municipality, Er/Gf, snow depth by authority | Ci = Z·Rt·Ai·Co with Rt and Ai formulas; T = h(0.02 + 0.01α); combinations of Art. 82 (long/short term; heavy-snow variants); basement k |
| Order + Notifications 1791, 1792, 593 (seismic routes) | own | Ds tables, Fs/Fe rules, route thresholds (20 m, 31 m, 60 m) | route selector; drift 1/200; Rs and Re; Qun = Ds·Fes·Qud against a pushover Qu |
| Order Art. 82-5 + Notification 1457 (CARLS) | own, optional | bedrock spectra, Gs, Fh | capacity-spectrum iteration; later phase |
| AIJ RC 2024 + Order Arts. 71–79, 90–91, 97 | own (allowable stress design module) | allowable stresses, prescriptive minima | long/short-term member checks; ultimate strengths for route 3 (needs the AIJ text or the MLIT technical standard) |

**Profiles and engines Stabileo does not have and this family needs:** a partial-factor concrete engine on cube
strength (China); a frequent-earthquake design path with γRE and storey-wise minimum shear (China); ASCE 7-16 (Korea,
shared with Indonesia and Pakistan); ACI 318 with a modified φ table (Korea); an allowable stress design format for
loads and concrete, and a storey pushover for Qun (Japan).

**Order of work suggested by access:** Korea seismic first (official, free, ASCE-shaped, small delta); Japan loads and
seismic force next (official, free, formulas complete); China general codes and seismic after obtaining clean copies
of GB/T 50010 and GB/T 50011 (2024); Japanese RC member design last (AIJ sold).

---

## 6. SOURCES

Kind follows METHOD.md: official (issuer or government), legal (gazette or legal repository), university,
handbook (manual, commentary, worked example, issuer's guidance), thirdParty. "Read" means the file was opened in
this audit; "listing" means only a search result or index page was seen. No pirated copy was downloaded; paid
translations are listed only as thirdParty listings.

| # | Code / item | Source | Kind | Access | URL | Status |
|---|---|---|---|---|---|---|
| CN-1 | GB 55001-2021 full text with MOHURD Announcement 2021 No. 70 | readthedocs mirror (chapters 2–4) | thirdParty (faithful copy, announcement and headers) | free | https://gb55001.readthedocs.io/zh/latest/ | read |
| CN-2 | GB 55002-2021 full text with MOHURD Announcement 2021 No. 61 | readthedocs mirror (chapters 2, 4, 5) | thirdParty (faithful copy) | free | https://gb55002.readthedocs.io/zh/latest/ | read |
| CN-3 | GB 50009-2012 with Announcement No. 1405 | readthedocs mirror (chapters 3, 5, 8) | thirdParty (faithful copy) | free | https://gb50009.readthedocs.io/zh/latest/ | read |
| CN-4 | GB 50011-2010 (2016 edition), Chinese | IISEE/BRI World List 2024 | university (research institute) | free | https://iisee.kenken.go.jp/worldlist/10_China/China%20GB%2050011-2010%20(Edition%202016)%20%20(in%20Chinese).pdf | read (Ch. 5–6) |
| CN-5 | GB 50011-2010, English translation | IISEE/BRI | university | free | https://iisee.kenken.go.jp/worldlist/10_China/China%20GB50011-2010%20(in%20English).pdf | opened (scanned, no text) |
| CN-6 | GB 50011-2010 (2016), Chinese | Chongqing (csdp.edu.cn) | university | free | https://www.csdp.edu.cn/upload/attachment/201610/18/023005/%E5%BB%BA%E7%AD%91%E6%8A%97%E9%9C%87%E8%AE%BE%E8%AE%A1%E8%A7%84%E8%8C%83.pdf | listing |
| CN-7 | MOHURD Announcement 2024 No. 61 (GB/T 50011 renamed, from 2024-08-01) | MOHURD | official | free (unreachable from this audit) | https://www.mohurd.gov.cn/gongkai/zc/wjk/art/2024/art_17339_778179.html | listing |
| CN-8 | Same announcement, reposted with the revised clauses (scanned PDF) | Panjin Housing and Construction Bureau | official | free | https://zjj.panjin.gov.cn/2025_05/08_09/content-519972.html | read (page; PDF not extracted) |
| CN-9 | GB/T 50010 2024 revision: 26 clauses, C25, C30, HRB335 removed, slab 80 mm | Sina Finance, citing MOHURD | thirdParty (press) | free | https://cj.sina.com.cn/articles/view/1891139885/70b8812d0200155js | read |
| CN-10 | GB/T 50010-2010 (2024 edition) and GB/T 50011-2010 cited as current | Beijing Planning and Natural Resources Commission, 2026 | official | free | https://ghzrzyw.beijing.gov.cn/biaozhunguanli/bzxg/202601/P020260106390139747133.pdf | read |
| CN-11 | SAMR/SAC Announcement 2026 No. 12: GB 18306-2015 Amendment 1, from 2026-02-27 | Xinjiang market regulator (repost) | official | free | https://scjgj.xinjiang.gov.cn/xjaic/tzgg/202603/3477c62fde184065997b1f7315c0a253/files/ | read |
| CN-12 | GB 18306-2015/XG1-2026 listing | codeofchina | thirdParty (paid translation) | paid | https://www.codeofchina.com/standard/GB18306-2015XG1-2026.html | listing |
| CN-13 | Mandatory national standards viewer (GB 18306) | SAMR openstd | official | free viewer | https://openstd.samr.gov.cn | not checked |
| CN-14 | GB/T 50011-2010 (2024) listing | codeofchina | thirdParty (paid) | paid | https://www.codeofchina.com/standard/GBT50011-2010(2024).html | listing |
| CN-15 | GB 55008-2021 English excerpt (C25 minimum, dates) | chinesestandard.net | thirdParty (paid) | paid excerpt | https://www.chinesestandard.net/PDF.aspx/GB55008-2021 | listing |
| CN-16 | China seismic code index (editions to 2010) | IISEE | university | free | https://iisee.kenken.go.jp/net/seismic_design_code/china/china.htm | read |
| CN-17 | MOHURD 2024 standards work plan | gov.cn | official | free | https://www.gov.cn/zhengce/zhengceku/202405/P020240522484716002383.docx | read (not relevant to values) |
| KR-1 | KDS 41 17 00:2022, full text with KCSC header | copy on kim2kie.com | thirdParty (faithful copy of the KCSC PDF) | free | https://www.kim2kie.com/res/html/0_formula/00%20Dynamics/KDS%2041/KDS%2041%2017%2000.pdf | read |
| KR-2 | KCSC portal (all KDS, free) | Korea Construction Standards Center (KICT) | official | free | https://www.kcsc.re.kr | portal confirmed; documents not opened |
| KR-3 | KCSC viewer links for KDS 41 10 05 … 41 30 20 | CODIL (KICT) structural code history | official | free | https://www.codil.or.kr/storyTelling/st06/st06.html | read |
| KR-4 | MOLIT Public Notice 2022-562 (full revision of the building structural code) | MOLIT | official | free | https://www.molit.go.kr/USR/law/m_46/dtl.jsp?r_id=7817 | read (notice PDF) |
| KR-5 | MOLIT notice 2026-464 (KDS 41 12 00 snow amendment proposal) | MOLIT | official | free | https://www.molit.go.kr/USR/law/m_46/dtl.jsp?r_id=9819 | listing |
| KR-6 | KBC 2009 seismic chapter (English) | IISEE/BRI World List | university | free | https://iisee.kenken.go.jp/worldlist/32_Korea/KoreaCode2009_Seismic.pdf | read |
| KR-7 | KDS 14 20 20:2021 stress block (KCI 2017 Table 1), φc 0.65 / φs 0.90 | J. Korea Academia-Industrial Cooperation Society 22(9), 2021 | university | free | https://www.kais99.org/jkais/journal/Vol22No09/vol22no09p70.pdf | read |
| KR-8 | KDS 2022: wind map, KDS 41 12 and 41 20 revised in October 2022 | midas release notes | handbook | free | https://support.midasuser.com/hc/article_attachments/45906296438041 | read |
| KR-9 | Korea entry (KDS 41, free, 2018) | IISEE World List 2024 | university | free | https://iisee.kenken.go.jp/worldlist/Web/32_Korea.htm | read |
| JP-1 | Enforcement Order (Cabinet Order 338/1950), current to Order 284 of 2026-09-16 | e-Gov law API | official | free | https://laws.e-gov.go.jp/law/325CO0000000338 | read (Arts. 36, 74–97) |
| JP-2 | Building Standard Law (Act 201/1950), current to Act 23 of 2026-05-27 | e-Gov law API | official | free | https://laws.e-gov.go.jp/law/325AC0000000201 | read (Art. 20) |
| JP-3 | Notification 1793 of 1980 (Z, Rt, Ai, soft ground), amended 1987 and 2007 | MLIT notice database | official | free | https://www.mlit.go.jp/notice/noticedata/pdf/201703/00006623.pdf | read |
| JP-4 | Notification 1897 of 1987 (soft-ground areas) | MLIT notice database | official | free | https://www.mlit.go.jp/notice/noticedata/pdf/201703/00006634.pdf | read |
| JP-5 | 1980 seismic notifications summary, including the Ds table of 1792 | MLIT notice database | official | free | https://www.mlit.go.jp/notice/noticedata/sgml/099/81000085/81000085.html | read |
| JP-6 | Earthquake Resistant Design Method for Buildings 2024 (tentative English; Art. 88, routes, Fes, CARLS, Gs) | MLIT, hosted by IISEE | handbook (issuer's guidance) | free | https://iisee.kenken.go.jp/worldlist/31_Japan/Japan_1_Building%202024.pdf | read |
| JP-7 | Notification 1454 roughness amendment (Notification 1437 of 2020, from 2022-01-01) | MLIT | official | free | https://www.mlit.go.jp/jutakukentiku/build/content/H12-1454.pdf | read |
| JP-8 | Wind and snow guidance (E = Er²·Gf, V0 by municipality) | Shizuoka and Kumamoto prefectures | official | free | https://www.pref.shizuoka.jp/_res/projects/default_project/_page_/001/052/541/kazeyukikaju.pdf | listing |
| JP-9 | Notification 1347 of 2000 (foundations) | MLIT notice database | official | free | https://www.mlit.go.jp/notice/noticedata/pdf/201703/00006441.pdf | read (not used for values) |
| JP-10 | AIJ RC standard 2024 (578 pp., ISBN 978-4-8189-0682-2) | National Diet Library | official (catalogue) | free record; book sold | https://ndlsearch.ndl.go.jp/en/books/R100000002-I033900480 | read |
| JP-11 | AIJ Recommendations for Loads, editions to 2015 | National Diet Library | official (catalogue) | free record; book sold | https://ndlsearch.ndl.go.jp/en/search?cs=bib&keyword=建築物荷重指針・同解説 | read |
| JP-12 | AIJ Loads 2015 contents and next revision for 2025 | JCI Shikoku lecture; AIJ 2023 panel | university | free | https://www.jci-net.or.jp/~branchi_shikoku/H270306/2014_kaju_koshu.pdf | listing |
| JP-13 | AIJ errata and Q&A | AIJ | official (issuer) | free | https://www.aij.or.jp/books/errata.html | listing |
| JP-14 | AIJ RC 2010 English (abridged) | Scribd | thirdParty | — | Scribd /514616609 | not opened |

**Three-source status today.** Nothing reaches weight 6 yet. Closest:
- Japan's Order values (official e-Gov, 3) plus the MLIT English guideline (2) for Art. 88, Rt, Ai, Fes and CARLS:
  weight 5; a third source (the MLIT-supervised technical standard, or BRI papers) closes them;
- GB 55002 and GB/T 50011 seismic tables: mirror (2) plus the IISEE copy of GB 50011 (2) where the values are the
  same (αmax frequent and rare, Tg, γRE, drift): weight 4; the MOHURD PDFs (3) close them;
- KDS 41 17 00: faithful copy (2) plus KBC 2009 (2, older edition) for the formulas: weight 4; the KCSC PDF (3)
  closes it.

**Not to be used:** copies on Scribd, pdfcoffee and similar of GB, KDS or AIJ texts; online "readers" of GB standards
of unclear licence (jianbiaoku and similar, whose certificate did not even match its host); codeofchina and
chinesestandard translations except as listings.

**Purchase or request list for this family:**
1. GB/T 50010-2010 (2024 edition) and GB/T 50011-2010 (2024 edition): MOHURD publishes the revised clauses; the full
   consolidated texts are sold by China Architecture & Building Press (or read on MOHURD's standards portal from a
   network that reaches it).
2. GB 55008-2021 and GB 55006-2021 from the MOHURD portal (free, official; not reachable from this audit).
3. GB 18306-2015 with Amendment 1 on openstd.samr.gov.cn (free viewer).
4. KDS 41 12 00:2022, KDS 14 20 10/20/22/24 and KDS 17 10 00 from KCSC (free).
5. The MLIT-supervised "Technical standards for structural calculation of buildings" (2020 or later edition, sold)
   for route 1/2 RC rules and the RC ultimate-strength formulas.
6. AIJ RC standard 2024 (sold; abridged English about ¥1,000 for the 2010 edition) and AIJ Loads 2015 (abridged English
   about ¥1,650).
