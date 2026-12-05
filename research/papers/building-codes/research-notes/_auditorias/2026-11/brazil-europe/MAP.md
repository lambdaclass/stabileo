# Brazil and the European national annexes: map of the building codes

Audit of 2026-11-29, following `docs/codes/METHOD.md` of the stabileo-code-audit worktree (steps 1 to 3: find,
evaluate, analyse against the mother; step 4 started). It complements three sibling maps and does not redo them:
- `codes-audit/eu-loads/` (EN 1990, 1991-1-1, 1-3, 1-4, 1998-1 with recommended values and the UK annex, plus
  the German snow and wind annex);
- `codes-audit/eu-concrete/AUDIT.md` (EN 1992-1-1 recommended, UK, German and Danish annexes);
- `codes-audit/hispanoamerica/MAP.md` (structure followed here).

Nothing below is implemented in Stabileo yet. Every code is **not yet** in the "What Stabileo implements" sense,
except where a sibling audit says otherwise (EN recommended values and the UK annex).

How to read the status marks:
- **read**: the value was read in the official or legal text cited (one source, weight 3 or 2);
- **cross-read**: read in two independent sources;
- **to confirm**: from a secondary source, a slide, an older edition or memory of the code; it must not be encoded
  as `checked` until the official text is read;
- clause numbers are those of the edition named; values are short numbers only, no text is reproduced.

Access rule kept in this pass: third-party uploads of ABNT standards (Scribd, pdfcoffee, Studocu and similar) were
**not opened**. One attempt to open a Scribd page was refused by the session's permission system and was not
retried. Brazilian values therefore come from committee presentations, vendor guides, university and trade
material, and from the previous editions where the 2023 text keeps them. That is the main limitation of Part A.

Units: kN/m² = kPa; 1 m/s² = 0.102 g.

---

## 0. What is in force on 2026-11-29

| Country | Code | In force today | Pending or changing |
|---|---|---|---|
| Brazil | NBR 6118:2023 + **Emenda 1:2026** (concrete) | Yes. The emenda is dated 2026-03-11; with the 2023 text it "equals NBR 6118:2026" (ABECE news, seen in a search result) | Committee stays open; next revision in at most ~5 years |
| Brazil | **NBR 8681:2025** (actions and safety) | Yes. Published 2025-09-29, replaces the 2003 edition (ABECE, read) | |
| Brazil | NBR 6120:2019 (loads) | Yes | |
| Brazil | NBR 6123:2023 (wind) | Yes; the new S3 table entered with a transition agreed by the committee in September 2023 (trade press) | Isopleth map not revised (no consensus on method) |
| Brazil | NBR 15421:2023 (seismic) | Yes; published 2023-05-23 (Target listing), replaces the 2006 edition | |
| EU and EFTA | First-generation EN + national annexes | Yes, until **2028-03-30**, the latest withdrawal date of the first generation | Second generation: see §B.9 |
| Germany | DIN EN + NA, introduced through the MVV TB / Länder lists | Yes | Seismic: DIN EN 1998-1/NA:2023-11; building-law status **to confirm** (DIN 4149 was the introduced code for years) |
| France | NF EN + AN; seismic parameters fixed by law (arrêté of 2010-10-22, amended 2014) | Yes | |
| Italy | **NTC 2018** (DM 2018-01-17, GU SO n. 8 to GU n. 42 of 2018-02-20) + Circolare 2019; EN with the Italian NAs (DM 2012-07-31) admitted | Yes | |
| Spain | Código Estructural (RD 470/2021, concrete and steel); CTE DB SE and DB SE-AE (actions); **NCSE-02** (RD 997/2002, seismic) | Yes | A seismic code (called NCSR-22 or NCSR-23 in the press) that adopts EN 1998 with changes has been drafted and notified; **not approved** as of August 2026 |
| Sweden | **BFS 2024:6** (Boverket), in force 2025-07-01; transition with EKS/BBR ended 2026-07-01 | Yes | Lists only first-generation EN editions; EN 1998 not listed |
| Finland | Ministry of the Environment decrees 3/16 to 7/16 (2016, in force 2017-01-01) + guidance | Yes | 2G decrees "N/2027", introduction early 2028 |
| Denmark | DS/EN + DK NA:2024 (bygningsreglementet.dk) | Yes | |
| Netherlands | NEN-EN + NB, referenced by the Bbl | Yes; **free to view on NEN Connect since 2025-11-17** | |
| Poland, Portugal, Norway | PN-EN + NA; NP EN + NA (mandatory by Decree-Law 95/2019, to confirm); NS-EN + NA | Yes | |

Traps for implementers that follow from the table:
1. **Brazil's 2025 basis code.** NBR 8681:2025 replaced the 2003 edition. Its tables were not read in this pass.
   NBR 6118:2023 Table 11.1 now stands on its own (it no longer refers to NBR 8681:2003 for γ of permanent actions),
   so a concrete profile can be built from NBR 6118. A load-combination profile for steel, timber or foundations
   needs NBR 8681:2025, which is on the purchase list.
2. **"NBR 6118:2026".** The amendment is a separate document; projects cite "NBR 6118:2023 + Emenda 1:2026".
   The profile id should carry both.
3. **Sweden is not "EKS" any more.** BFS 2024:6 holds γd, the combinations, ψ, imposed loads, snow and wind maps
   and the concrete γM in the regulation itself (read). Profiles named "EKS 11" are out of date.
4. **Second generation in Finland and Spain moves choices into standards.** The 2G Finnish decree will set only
   some choices; the rest go into SFS standards, whose price is still an open question (RT presentation, read).
   Spain's 2G national annexes are written by UNE CTN 140. Free access in the first generation does not guarantee
   free access in the second.

---

# PART A. BRAZIL

Brazil writes its own codes through ABNT (committees CB-02 and its study commissions), with ABECE and IBRACON
behind most of the work. The codes are mandatory through the Consumer Defence Code (Law 8.078/1990, art. 39-VIII,
which forbids supplying products or services not complying with ABNT standards) and through municipal building
codes; ABNT sells them. **Nothing in Part A comes from the ABNT text itself.**

Mother codes, in short:
- NBR 6118 descends from the CEB-FIP Model Codes (1978, 1990) and shares most formulas with EN 1992-1-1, with its
  own factors (γc = 1.4, γf = 1.4) and Brazilian procedures (γz, Model I/II shear, reduced stiffnesses);
- NBR 8681 follows the CEB/ISO semi-probabilistic format (ψ0, ψ1, ψ2; normal, special, exceptional combinations);
- NBR 6123 is its own wind code (Blessmann school, UFRGS), with a 3-s gust basic speed like ASCE 7;
- NBR 15421 follows ASCE 7 / IBC for R, Cd, Ω0 and the equivalent lateral force, with a national map and an
  ASCE-like two-factor site amplification (Ca, Cv).

## A.1 NBR 8681: Ações e segurança nas estruturas (2025)

**Identity**

| | |
|---|---|
| Issuer | ABNT, committee CE-002:122.014 (ABNT/CB-02) |
| Edition in force | **NBR 8681:2025**, published 2025-09-29, replaces NBR 8681:2003 (Versão Corrigida 2004) (ABECE, read). The base text was chapter B4 of the IBRACON/ABECE book *Estruturas de Concreto Armado*, Vol. I (2022). 23 pages (Target listing) |
| Legal instrument | ABNT standard; mandatory through Law 8.078/1990 |
| Mother | CEB/ISO 2394 semi-probabilistic format (to confirm) |
| Access | Sold by ABNT. One third-party copy of the 2025 edition exists (not opened). CYPE lists it as implemented in version 2027.a (thirdParty listing) |

**Scope:** classification of actions (permanent, variable, exceptional); characteristic and representative values;
partial factors γf = γf1·γf2·γf3 split into γg, γq, γε; combinations for ULS (normal, special or construction,
exceptional) and SLS (quasi-permanent, frequent, rare). Applies to all structural materials; material codes may
override (NBR 6118 does, with its own Table 11.1).

**Values of the 2003 edition (to confirm against 2025; the 2025 changes were not found in any public source)**

- γg for permanent actions **grouped** (Table 2, 2003): 1.40 for buildings "type 2" (live load ≤ 5 kN/m²), 1.35 for
  "type 1" and large bridges (live load > 5 kN/m²) (to confirm). Taken separately (Table 1): 1.25 steel
  self-weight, 1.30 precast, 1.35 cast in place, up to 1.50 for general permanent actions (to confirm).
- γq grouped (Table 5): 1.4 buildings type 2, 1.5 type 1; separately: wind 1.4, temperature 1.2, general 1.5 (to confirm).
- ψ (Table 6, 2003), repeated in NBR 6118 Table 11.2 (two secondary sources agree on the residential and wind rows):

| Action | ψ0 | ψ1 | ψ2 |
|---|---|---|---|
| Live load, buildings without predominance of fixed equipment or high concentration of people (residential) | 0.5 | 0.4 | 0.3 |
| Live load, buildings with predominance of equipment fixed for long periods or high concentration of people (offices, commerce) | 0.7 | 0.6 | 0.4 |
| Libraries, archives, workshops and garages | 0.8 | 0.7 | 0.6 |
| Wind (dynamic pressure) | 0.6 | 0.3 | 0 |
| Temperature (mean variation) | 0.6 | 0.5 | 0.3 |

  One secondary page gives garages 0.6/0.5/0.3; that disagrees with the 2014 NBR 6118 Table 11.2 as widely
  reproduced, and should be treated as an error until the 2025 table is read.

- Combinations (2003 §5.1.3): normal ULS Fd = Σγg·Gk + γq·[Qk,1 + Σψ0j·Qk,j] (+ γε for imposed deformations);
  special: ψ0j,ef; exceptional: Fq,exc + Σγq·ψ0j,ef·Qk,j. Quasi-permanent Σ Gk + Σψ2j·Qk,j; frequent
  Σ Gk + ψ1·Qk,1 + Σψ2j·Qk,j; rare Σ Gk + Qk,1 + Σψ1j·Qk,j.

**Analysis against the mother (EN 1990, the nearest Stabileo profile):** same format (identical class), different
values (ψ by occupancy concentration instead of by category; γ 1.4 on both G and Q instead of 1.35/1.5; one
combination expression, no 6.10a/b), and the "rare" combination with ψ1 on companions has no EN equivalent (new
procedure, small).

## A.2 NBR 6120: Ações para o cálculo de estruturas de edificações (2019)

**Identity**

| | |
|---|---|
| Edition | NBR 6120:2019 (replaces the 1980 edition; a 2017 draft is hosted by PUC Goiás for teaching) |
| Access | Sold by ABNT; four third-party copies listed by the 2026-11-28 survey (not opened) |
| Mother | Its own lineage (NB-5); the 2019 revision aligned the layout and unit weights with EN 1991-1-1 (to confirm) |

**Scope:** unit weights of materials (an extended table), permanent loads of building components, live loads by
use, live-load reduction on multi-storey columns and foundations, horizontal loads on parapets, vehicle loads in
garages, loads in industrial areas.

**Values (to confirm unless noted)**

| Item | Value | Status |
|---|---|---|
| Reinforced concrete unit weight | 25 kN/m³ | to confirm (cross-read in two trade sources) |
| Dwellings (rooms, kitchens, bathrooms) | 1.5 kN/m² | cross-read (trade page + common knowledge of Table 10) |
| Service areas, laundries in dwellings | 2.0 kN/m² | to confirm |
| Offices | 2.5 kN/m² | to confirm |
| Common corridors and stairs | 3.0 kN/m² | to confirm |
| Garages, light vehicles | 3.0 kN/m² | to confirm |
| Roofs with access for maintenance only | 1.0 kN/m² (1980: 0.5) | to confirm |
| Partitions without defined position | uniform load ≥ 1/3 of the wall weight per metre, minimum 1.0 kN/m² | to confirm (same rule as 1980 §2.1.2) |
| Parapets | 1.0 kN/m horizontal, 2.0 kN/m vertical (1980 values; a trade page gives 0.8 and 2.0) | to confirm |
| Live-load reduction on columns and foundations by number of floors above | 0 % for 1 to 3 floors, 20 % for 4, 40 % for 5, 60 % for 6 or more (1980 Table 4); not for storage, garages or machinery | to confirm for 2019 (a trade page confirms the 20 % to 60 % range) |

**Analysis against the mother (EN 1991-1-1):** values change (dwellings 1.5 like the UK, offices 2.5 like the UK
and CIRSOC); the floor-count reduction is a different formula from EN αn = (2 + (n − 2)ψ0)/n (formula changes).

## A.3 NBR 6123: Forças devidas ao vento em edificações (2023)

**Identity**

| | |
|---|---|
| Edition | NBR 6123:2023 (replaces 1988 and its 2013 erratum) |
| Mother | Its own (Blessmann, UFRGS wind tunnel); 3-s gust like ASCE 7 |
| Access | Sold by ABNT; the 1988 edition circulates widely as a teaching copy |

**What 2023 changed** (vendor slide deck and trade press, read; the ABNT text was not):
1. The **isopleth map is unchanged** (V0 from about 30 to 50 m/s).
2. **S1 and S2 keep the same procedure.**
3. **S3 rewritten** as Table 4 with a return period per group (slide, read):

| Group | Description (short) | S3 2023 | Tp (years) | S3 1988 |
|---|---|---|---|---|
| 1 | Post-storm essential buildings, bridges, hazardous contents; their claddings | **1.11** | 100 | 1.10 |
| 2 | Buildings with substantial risk to life (more than 300 people, nurseries over 150, schools over 250); their claddings | **1.06** | 75 | (in group 2 at 1.00) |
| 3 | Residences, hotels, commerce, industry; their claddings | 1.00 | 50 | 1.00 |
| 4 | Not for human occupation (depots, silos), no circulation around; their claddings | 0.95 | 37 | 0.95 |
| 5 | Temporary non-reusable; groups 1–4 during construction (≤ 2 years) | 0.83 | 15 | 0.83 |

   Claddings may be designed with 0.92·S3 (note to Table 4). The old group 4 "claddings at 0.88" is gone.
4. New chapters: vortex shedding; wind on bridges; revised comfort criteria (9.6) and dynamic-response parameters.

**Procedure (1988 text, unchanged in 2023 per the slide; values to confirm):**
- Vk = V0·S1·S2·S3; q = 0.613·Vk² (N/m², Vk in m/s).
- V0: 3-s gust, 50-year return, 10 m, open flat terrain (category II).
- S1 topography: 1.0 flat; hills and slopes by formula; 0.9 deep valleys protected from all winds.
- S2 = b·Fr·(z/10)^p, terrain categories I to V and size classes A (≤ 20 m), B (20–50 m), C (> 50 m); Fr = 1.00,
  0.98, 0.95 for A, B, C; gradient heights zg 250, 300, 350, 420, 500 m for I to V (to confirm).
- Force coefficients Ca, external Ce and internal Cpi pressure coefficients; dynamic method (chapter 9) for
  buildings with T1 > 1 s.

**Analysis against the mothers:** EN uses a 10-min mean (vb) with a peak factor; ASCE 7 a 3-s gust at 700 years
with factor 1.0. NBR 6123 is a 3-s gust at 50 years, factored by 1.4 (NBR 8681). Formula changes in every factor;
the profile needs its own hooks (S2 power law, S3 table, Brazilian Ce/Cpe tables).

## A.4 NBR 15421: Projeto de estruturas resistentes a sismos (2023)

**Identity**

| | |
|---|---|
| Edition | NBR 15421:2023, published 2023-05-23 (Target listing), replaces 2006 |
| Mother | ASCE 7 / IBC for R, Cd, Ω0, equivalent lateral force and drift; national hazard map |
| What 2023 changed (secondary, to confirm) | corrections to the hazard map; part of the territory set uniformly as zone 1 at 0.05 g; a new zone-2 pocket in Mato Grosso (0.05–0.075 g) |
| Access | Sold by ABNT; drafts and third-party copies exist (not opened) |

**Procedure and values of the 2006 edition (to confirm for 2023):**
- Zones 0 to 4: ag = 0.025 g (zone 0), 0.025–0.05 g (1), 0.05–0.10 g (2), 0.10–0.15 g (3), 0.15 g (4); 475-year
  return period. The 2023 zone-0 and zone-1 definitions were cross-read in a secondary source.
- Ground classes A to E by v̄s (> 1500; 760–1500; 370–760; 180–370; < 180 m/s), F needs a site study.
- Site factors: Ca (at T = 0) and Cv (at T = 1 s): for ag ≤ 0.10 g: A 0.8/0.8, B 1.0/1.0, C 1.2/1.7, D 1.6/2.4,
  E 2.5/3.5; for ag = 0.15 g: A 0.8/0.8, B 1.0/1.0, C 1.2/1.7, D 1.5/2.2, E 2.1/3.4; linear in between.
- ags0 = Ca·ag; ags1 = Cv·ag. Design spectrum: Sa = ags0·(18.75·T·Ca/Cv + 1) for T < 0.08·Cv/Ca; 2.5·ags0 up to
  0.4·Cv/Ca; ags1/T beyond.
- Use categories I, II, III with importance I = 1.0, 1.25, 1.50.
- Seismic categories A (zones 0, 1), B (zone 2), C (zones 3, 4). Category A: horizontal forces 0.01·wx at each
  level in each direction; B and C: equivalent lateral force, modal or time history.
- Equivalent lateral force: H = Cs·W; Cs = 2.5·(ags0/g)/(R/I) ≤ (ags1/g)/(T·(R/I)), ≥ 0.01. Ta = CT·hn^x
  (concrete frames 0.0466, 0.9; steel frames 0.0724, 0.8; others 0.0488, 0.75), with Cup·Ta as upper bound.
- R, Cd, Ω0 for RC: special moment frame 8, 5.5, 3; intermediate 5, 4.5, 3; ordinary 3, 2.5, 3; special walls 5, 5,
  2.5; ordinary walls 4, 4, 2.5 (the ASCE 7-05 values).
- Drift Δx = Cd·δxe/I ≤ 0.020·hsx (category I), 0.015 (II), 0.010 (III).
- Seismic weight: permanent loads plus 25 % of live load in storage areas.
- Combination: NBR 8681 exceptional combination (NBR 6118 Table 11.1 exceptional row: γg 1.2 unfavourable, 1.0
  favourable, γq 1.0).

**Analysis:** identical procedure to ASCE 7-05 chapter 12 for R/Cd/Ω0, Cs and drift (identical class); values
change in the map and the site factors (Ca, Cv a simplified Fa/Fv); the spectrum is a scaled version of the ASCE
two-period shape with 475-year hazard instead of 2/3 of MCE.

## A.5 NBR 6118: Projeto de estruturas de concreto (2023 + Emenda 1:2026)

**Identity**

| | |
|---|---|
| Issuer | ABNT, CE-002:124.015 (coordinator Suely Bueno, secretary Alio Kimura) |
| Edition | **NBR 6118:2023** (same sections as 2003/2014; 182 suggestions analysed, 134 approved; about 250 more received in the national consultation went to the amendment) + **Emenda 1:2026** dated 2026-03-11 |
| What the amendment changes | Rewrites the Technical Design Assessment (ATP, independent design review, based on ABECE Recommendation 002:2015); a trade blog mentions cantilevers and balconies. Clause list **not found**; to buy |
| Scope | Plain, reinforced and prestressed concrete with normal density 2000–2800 kg/m³, classes C20–C50 (group I) and C55–C90 (group II) (draft scope, read on a slide). Excludes lightweight, heavy and mass concrete. Fibre-reinforced concrete goes to NBR 16935 |
| Mother | CEB-FIP MC78/MC90; EN 1992-1-1 for most formulas, with Brazilian factors and procedures |
| Access | Sold by ABNT; the 2014 edition circulates widely, and the 2023 text keeps most of its values |

**What 2023 changed (read on the IE-SP slides of the committee and the AltoQi guide, both 2014-vs-2023):**
- ηc = (40/fck)^(1/3) ≤ 1 for concrete in compression (8.2.10.1): 1.00 up to C40, 0.93 C50, 0.87 C60, 0.83 C70,
  0.79 C80, 0.76 C90 (slide, read). How it combines with the 0.85 block factor is **to confirm**.
- Table 8.1 (estimated Eci, Ecs, αi by class) **deleted**; the formulas remain.
- New stress-strain curve for non-linear analysis with fcm = fck + 8 MPa and εc1 = 0.7·fcm^0.31 ≤ 2.8 ‰ (Figure 8.3).
- Table 7.1 (minimum quality by environmental aggressiveness class CAA I–IV), read: w/c ≤ 0.65/0.60/0.55/0.45 (RC),
  ≤ 0.60/0.55/0.50/0.45 (prestressed); class ≥ C20/C25/C30/C40 (RC), ≥ C25/C30/C35/C40 (prestressed).
- Table 11.1 (γf), read in the 2023 column: normal g 1.4 / 1.0 (unfavourable / favourable), q 1.4 (temperature
  1.2), prestress 1.2 / 0.9, settlements 1.2 / 0; special or construction g 1.3 / 1.0, q 1.2 (1.0), p 1.2 / 0.9,
  settlements 1.2 / 0; exceptional g 1.2 / 1.0, q 1.0 (0), p 1.2 / 0.9, settlements 0. Note a: permanent actions of
  small variability (self-weight, especially precast) may take 1.3.
- Table 13.4 (crack control), read: RC wk ≤ 0.4 mm (CAA I), 0.3 mm (II, III), 0.2 mm (IV) under the frequent
  combination; prestressed levels 1 to 3 with ELS-W, ELS-F and ELS-D as before; precast pretensioning sends to
  NBR 9062.
- Slenderness: λ ≤ 200 for columns; above λ = 140 local second-order effects multiplied by γn1 = 1 + (λ − 140)/140
  ≥ 1 (15.8.1, read).
- Prestress limits at jacking (9.6.1.2.1): 0.74·fptk pretensioned, 0.77 post-tensioned bonded, 0.80 unbonded,
  0.72 for CP-85/105 bars (read); compressive stress at transfer 0.7·fckj up to C50 and 0.7·[1 − (fckj − 50)/200]·fckj
  above (17.2.4.3.2, read).
- Equivalent stiffness of continuous beams weighted by segment lengths (Figure 17.3); wall-column effective length
  (Figure 15.4); clarifications in shear Model I (17.4.2.2, M0 for prestressed members), punching (19.5.3.2),
  hooks, supplementary stirrups, suspension reinforcement, progressive collapse (20.3.2.6), pile caps (22.7.4),
  vibrations (23.3).

**Main values unchanged from 2014 (to confirm in the 2023 text; widely reproduced in teaching material):**

| Topic | NBR 6118 | Clause (2014 numbering) |
|---|---|---|
| γc / γs | 1.4 / 1.15 normal; 1.2 / 1.15 special; 1.2 / 1.0 exceptional | 12.4.1 |
| Stress block | 0.85·fcd over 0.8·x (≤ C50); λ = 0.8 − (fck − 50)/400 and αc = 0.85·[1 − (fck − 50)/200] above | 17.2.2 |
| Strains | εc2 = 2.0 ‰, εcu = 3.5 ‰ up to C50 | 8.2.10.1 |
| Ductility | x/d ≤ 0.45 (≤ C50), 0.35 (C55–C90) in beams and slabs | 14.6.4.3 |
| Eci, Ecs | Eci = αE·5600·√fck (αE 1.2 basalt, 1.0 granite, 0.9 limestone, 0.7 sandstone); Ecs = αi·Eci, αi = 0.8 + 0.2·fck/80 ≤ 1 | 8.2.8 |
| fctm | 0.3·fck^(2/3) (≤ C50); fctk,inf = 0.7·fctm | 8.2.5 |
| Shear Model I (θ = 45°) | VRd2 = 0.27·αv2·fcd·bw·d, αv2 = 1 − fck/250; Vc0 = 0.6·fctd·bw·d; Vsw with 0.9·d, fywd ≤ 435 MPa | 17.4.2.2 |
| Shear Model II | θ from 30° to 45°, Vc reduced as VSd grows | 17.4.2.3 |
| Minimum shear steel | ρsw,min = 0.2·fct,m/fywk | 17.4.1.1.1 |
| Stirrup spacing | 0.6·d ≤ 300 mm if VSd ≤ 0.67·VRd2; else 0.3·d ≤ 200 mm | 18.3.3.2 |
| Slabs without shear steel | VRd1 = [τRd·k·(1.2 + 40·ρ1) + 0.15·σcp]·bw·d, τRd = 0.25·fctd, k = 1.6 − d ≥ 1 (d in m; absolute value in the code), ρ1 ≤ 0.02 | 19.4.1 |
| Beam minimum steel | ρmin of Ac (ωmin = 0.035): 0.150 % C20–C30, 0.164 % C35, 0.179 % C40, 0.194 % C45, 0.208 % C50 | 17.3.5.2.1, Table 17.3 |
| Beam maximum steel | As + As' ≤ 4 % Ac outside laps | 17.3.5.2.4 |
| Columns | As,min = 0.15·Nd/fyd ≥ 0.004·Ac; As,max = 8 % Ac including laps; φl ≥ 10 mm; ties φt ≥ 5 mm and φl/4, s ≤ min(200 mm; b; 12·φl for CA-50) | 17.3.5.3, 18.4 |
| Column size | ≥ 19 cm; 14–19 cm with γn = 1.95 − 0.05·b on the actions; Ac ≥ 360 cm² | 13.2.3 |
| Slab thickness | 7 cm roofs, 8 cm floors, 10 cm cantilevers, 16 cm flat slabs, 14 cm slabs on drop panels; cantilevers < 19 cm with γn = 1.95 − 0.05·h | 13.2.4 |
| Minimum first-order moment | M1d,min = Nd·(0.015 + 0.03·h), h in m | 11.3.3.4.3 |
| Slenderness limit | λ1 = (25 + 12.5·e1/h)/αb, 35 ≤ λ1 ≤ 90; standard column with approximate curvature or stiffness κ up to 90; M-N-1/r up to 140; general method above | 15.8.2, 15.8.3 |
| Global second order | γz ≤ 1.10: neglect; up to 1.30: amplify horizontal action effects by 0.95·γz; α instability parameter as an alternative | 15.5 |
| Reduced stiffness for global analysis | slabs 0.3·EciIc; beams 0.4 (As' ≠ As) or 0.5 (As' = As); columns 0.8; 0.7 for beams and columns together when γz < 1.3 (changed in 2023, 15.7.3, to confirm) | 15.7.3 |
| Covers (Δc = 10 mm included) | CAA I/II/III/IV: slabs 20/25/35/45 mm, beams and columns 25/30/40/50 mm, members in contact with soil 30/30/40/50 mm | Table 7.2 |
| Deflection | total l/250 (visual), variable l/350 (vibration), and others in Table 13.3 | 13.3 |
| Punching | τRd1 = 0.13·(1 + √(20/d))·(100·ρ·fck)^(1/3) + 0.10·σcp at 2d (d in cm); τRd2 = 0.27·αv·fcd at the column face; with shear reinforcement τRd3 with fywd from 250 MPa (h ≤ 15 cm) to 435 MPa (h ≥ 35 cm) | 19.5.3 |

**Analysis against EN 1992-1-1 (the mother Stabileo already runs):**
- **Identical in form:** VRd2 = 0.27·αv2·fcd·bw·d is EN's vRd,max at θ = 45° with ν1 = 0.6·(1 − fck/250) and
  z = 0.9·d (0.5 · 0.6 · 0.9 = 0.27). Punching τRd1 is EN's vRd,c with CRd,c = 0.13 ≈ 0.18/1.4 and the same size
  factor written with d in cm. Strains, λ, stress-strain curves and the creep/shrinkage annex are EN-like.
- **Value changes:** γc 1.4 (EN 1.5); γf 1.4 on G and Q; αcc 0.85 always (like UK, DE, IT); ρmin of Ac; column
  minimum 0.4 % Ac; stirrup spacing 0.6·d; covers by CAA instead of exposure × structural class.
- **Formula changes:** shear in beams keeps a concrete term Vc0 = 0.6·fctd·bw·d with stirrups (EN has none);
  slab shear VRd1 uses τRd·k·(1.2 + 40ρ1) (an older CEB form); minimum moment Nd·(0.015 + 0.03h) is ACI's
  Pu·(15 mm + 0.03h), not EN's e0 = max(h/30; 20 mm).
- **New procedures:** γz and α for global stability; reduced stiffnesses for global analysis; γn for thin columns
  and slabs; λ1 by end moments with αb; Model II with variable θ and reduced Vc; the ATP review (Emenda 1).

**What Stabileo implements:** not yet. The EN 1992-1-1 engine covers most formulas; NBR needs a profile with the
values above and hooks for Vc0, VRd1, γz/α, γn, the M1d,min rule and λ1.

---

# PART B. EUROPE: THE NATIONAL ANNEXES AFTER THE UK

## B.0 How to read Part B

- The **mother** is the first-generation EN with the recommended values, which Stabileo runs (eu-loads,
  eu-concrete). Each country is a profile "EN + national annex"; Italy and Spain are national codes in Eurocode
  format and need their own profiles.
- Only parameters that **differ** from the recommended value, or that every annex must fix (maps), are listed.
- The UK and the German snow/wind and EC2 rows are in the sibling audits; they are repeated here only where a
  comparison needs them.
- "rec." = CEN recommended value. "tc" = to confirm.

## B.1 Identity, legal instrument and access, by country

| Country | Load codes in force | Concrete | Seismic | Legal instrument | Free official text of the national choices | Source ids |
|---|---|---|---|---|---|---|
| Germany | DIN EN 1990 + NA:2010-12; DIN EN 1991-1-1 + NA:2010-12; 1-3 + NA:2010-12; 1-4 + NA:2010-12 (+ A1 changes 2019) | DIN EN 1992-1-1 + NA:2011-01 (+ A1) | DIN EN 1998-1/NA:2023-11 (replaces 2021-07 and 2011-01); introduction status tc | MVV TB (DIBt model list) adopted by each Land | **Yes**: the Lower Saxony gazette Nds. MBl. Nr. 37 a, b, g / 2012 reprints the full DIN EN texts with their NAs; Nr. 3/2019 the A1 changes | DE-1, DE-2, DE-3 |
| France | NF EN + AN (NF EN 1990/NA:2011; 1991-1-3/NA:2007; 1991-1-4/NA:2008) | NF EN 1992-1-1/NA:2016 (tc) | NF EN 1998-1 + AN, **seismic parameters fixed by law**: Code de l'environnement R.563-1 to R.563-8 and the arrêté of 2010-10-22 (amended 2014-09-15) | Arrêtés; the Eurocodes are the reference for public works | Seismic parameters **yes** (Légifrance, read in a prefecture copy). The ANs are sold by AFNOR | FR-1, FR-2, FR-3 |
| Italy | **NTC 2018** chapters 2 and 3; Circolare 2019-01-21 n. 7 | NTC 2018 §4.1 | NTC 2018 §3.2 and chapter 7, with the national hazard grid (INGV) | Ministerial decree (law) | **Yes**: GU SO 8/2018 (law, no copyright); Italian NAs to EN by DM 2012-07-31 (GU SO 21 of 2013-03-27), free (tc) | IT-1 |
| Spain | CTE DB SE, DB SE-AE (RD 314/2006 and amendments) | **Código Estructural** (RD 470/2021) | **NCSE-02** (RD 997/2002); replacement drafted, not approved | Royal decrees | **Yes**: codigotecnico.org (CTE, read) and BOE (Código Estructural, NCSE-02). The UNE-EN NAs are UNE's (access tc) | ES-1 to ES-5 |
| Poland | PN-EN 1990, 1991-x with NA (annexes printed inside the PN-EN documents) | PN-EN 1992-1-1:2008 + NA | Not required, except mining-induced areas (tc) | Regulation on technical conditions (Warunki techniczne) referencing PN-EN (tc) | **No**: PKN sells them | PL-1 |
| Netherlands | NEN-EN 1990 + NB; 1991-1-1, 1-3, 1-4 + NB | NEN-EN 1992-1-1 + NB | Only Groningen (NPR 9998) | Bbl (Omgevingswet) | **Yes, view-only**: NEN Connect, free since **2025-11-17**, for all standards the Bbl cites (the list includes NEN-EN 1990, 1991-x, 1992-x and their NBs) | NL-1, NL-2 |
| Portugal | NP EN 1990, 1991-x + NA | NP EN 1992-1-1 + NA | NP EN 1998-1 + NA (two seismic actions) | Decree-Law 95/2019 (tc) | **No**: IPQ sells them (tc) | PT-1 |
| Denmark | DS/EN 1990 + DK NA:2024; 1991-1-1, 1-3 DK NA:2024; 1-4 DK NA (tc) | DS/EN 1992-1-1 DK NA:2024 | Not used | Bygningsreglementet (BR18) | **Yes**: all DK NAs on bygningsreglementet.dk (read) | DK-1 to DK-4 |
| Sweden | **BFS 2024:6** chapters 3 and 4 + Swedish NAs | BFS 2024:6 §3:17 (γM) + SS-EN 1992-1-1 | EN 1998 not listed | Boverket regulation | **Yes**: BFS 2024:6 on rinfo.boverket.se (read). Remaining choices in "Swedish national annexes"; their access tc | SE-1 |
| Finland | SFS-EN + Ministry decrees 3/16 (EN 1990), 4/16 (1-1), 6/16 (1-3), 7/16 (1-4) | Ministry guidance for EN 1992-1-1 | Not used | Ministry of the Environment decrees | **Yes**: Finlex; an Åland government copy of the national choices (2007, read) | FI-1 to FI-4 |
| Norway | NS-EN + NA (Standard Norge) | NS-EN 1992-1-1 + NA | NS-EN 1998-1 + NA (ag40Hz map) (tc) | TEK17 refers to the standards (tc) | **No** (Standard Norge sells them) (tc) | NO-1 |

## B.2 EN 1990: partial factors, combination expression and ψ

Recommended (Table A1.2(B), A1.1): γG = 1.35, γG,inf = 1.0, γQ = 1.5, ξ = 0.85; 6.10 or 6.10a/b as national choice;
ψ A, B 0.7/0.5/0.3; C, D 0.7/0.7/0.6; E 1.0/0.9/0.8; H 0/0/0; snow ≤ 1000 m 0.5/0.2/0; wind 0.6/0.2/0;
temperature 0.6/0.5/0.

| Country | Expression | γG,sup / γG,inf / γQ | ξ or equivalent | Reliability factor | ψ that differ from rec. | Status |
|---|---|---|---|---|---|---|
| Germany | **6.10 only** (6.10a/b not permitted) | 1.35 / 1.00 / 1.50 | – | KFI from Table B.3 on unfavourable actions for RC1/RC3 | Adds "other actions" 0.8/0.7/0.5 and settlements 1.0/1.0/1.0; below 1000 m only one of wind or snow as companion to a non-climatic leading action | read (DE-1 NDP A.1.2.2, A.1.3.1) |
| France | 6.10 | 1.35 / 1.00 / 1.50 | – | – | Category K helicopters 1.0/0.9/0.5; Saint-Pierre-et-Miquelon snow 0.7/0.5/0.2 | tc (SCIA summary, from the 2004 annex) |
| Italy (NTC 2018) | single fundamental expression [2.5.1] | **γG1 = 1.3** (structural; 1.0 fav.), **γG2 = 1.5** (non-structural permanent; **0.8** fav.), γQ = 1.5 (0 fav.); EQU 1.1/0.9 | – | – | Same as rec.; adds categories I, K | read (IT-1 Tab. 2.5.I, 2.6.I) |
| Spain (CTE DB SE) | 6.10 | 1.35 / **0.80** / 1.50; earth pressure 1.35/0.70; water 1.20/0.90 | – | – | **Wind ψ1 = 0.5**; temperature 0.6/0.5/0; category E (vehicles) 0.7/0.7/0.6 | read (ES-1 Tab. 4.1, 4.2) |
| Poland | 6.10a/b | 1.35 / 1.00 / 1.50 | 0.85 | – | rec. | tc (SCIA) |
| Netherlands | 6.10a/b | CC2: 1.35 (6.10a with ψ0Q) and 1.2 (6.10b) / 0.9 / 1.5; CC1 and CC3 by KFI 0.9 / 1.1 (or the NB's own CC tables, tc) | 0.89 | KFI 0.9 / 1.0 / 1.1 | **ψ0 = 0 for snow, wind and temperature**; A 0.4, B 0.5, C 0.6, D 0.4 (ψ1, ψ2 rec.) | tc (SCIA) |
| Portugal | 6.10 (tc) | rec. | – | – | rec. (tc) | tc |
| Denmark | 6.10a with **G only** at 1.2·KFI; 6.10b 1.0·KFI·G + 1.5·KFI·Q | see left; γG,inf 1.0 (0.9 in 6.10b) | – | **KFI 0.9 / 1.0 / 1.1** for CC1/CC2/CC3 (CC1 = 1.0 for geotechnics) | A 0.5/0.3/0.2; B 0.6/0.4/0.2; C, D 0.6/0.6/0.5; E 0.8/0.8/0.7; F 0.6/0.6/0.5; G 0.6/0.4/0.2; **snow 0.3/0.2/0** (0.6/0.2/0 with leading E or temperature, 0 with leading wind); **wind 0.3/0.2/0** (0.6 with leading E); temperature 0.6/0.5/0 | read (DK-1 Tables A1.1, A1.2(B+C) DK NA) |
| Sweden | LC1 γd·1.2·G + γd·1.5·Q + γd·1.5·ψ0·Q; LC2 γd·1.35·G | see left; favourable G 1.0 | (1.2/1.35 = 0.89) | **γd = 0.83 / 0.91 / 1.00** for safety classes 1/2/3 on every unfavourable action | **snow by zone: 0.6/0.3/0.1 (zones 1–1.5), 0.7/0.4/0.2 (2–2.5), 0.8/0.6/0.2 (≥ 3); wind 0.3/0.2/0** | read (SE-1 §3:2, Tab. 3:1, 3:5, 3:6) |
| Finland | "modified 6.10a" 1.35·KFI·G (G only); 6.10b 1.15·KFI·G + 1.5·KFI·Q | 1.35 or 1.15 / 0.9 / 1.5 | (1.15/1.35 = 0.85) | KFI 0.9 / 1.0 / 1.1 for RC1/RC2/RC3 | **C 0.7/0.7/0.3**; snow 0.7/0.4/0.2 (sk < 2.75) and 0.7/0.5/0.2 (sk ≥ 2.75); ice 0.7/0.3/0; ψ0 = 0 on terraces and balconies with A, B, F, G | read (FI-2, 2007 text; check decree 3/16) and cross-read (SCIA) |
| Norway | 6.10a/b | 1.35 / 1.00 / 1.50 | 0.89 | – | rec. | tc (SCIA) |

**Brazil, for comparison:** one expression, γg = γq = 1.4 (NBR 6118 Table 11.1, read); ψ by concentration of
people (§A.1).

## B.3 EN 1991-1-1: imposed loads, partitions and reductions

Recommended (Table 6.2, underlined values): A floors 2.0 / 2.0 kN; B 3.0 / 4.5; C1 3.0 / 4.0; C2 4.0 / 4.0; C3 5.0 / 4.0;
C4 5.0 / 7.0; C5 5.0 / 4.5; D1 4.0 / 4.0; D2 5.0 / 7.0; H 0.4 / 1.0; partitions 0.5, 0.8, 1.2 kN/m² for walls
≤ 1, 2, 3 kN/m; αA = 5/7·ψ0 + 10/A ≤ 1 (≥ 0.6 for C, D); αn = (2 + (n − 2)·ψ0)/n.

| kN/m² (qk / Qk kN) | Germany (Table 6.1DE) | Italy (NTC Tab. 3.1.II) | Spain (DB SE-AE Tab. 3.1) | Denmark (Table 6.2 DK NA) | Sweden (BFS Tab. 4:1) | Finland (Table 6.2 FI) | France (tc) | Netherlands (tc) |
|---|---|---|---|---|---|---|---|---|
| Dwellings | **A2 1.5 / –**; A3 (no transverse distribution) 2.0 / 1.0; A1 lofts 1.0 / 1.0 | 2.00 / 2.00 | A1 2 / 2 | A1 **1.5** / 2.0 | 2.0 / 2.0 | 2.0 / 2.0 | 1.5 / 2.0 | 1.75 / 3.0 |
| Offices | **B1 2.0 / 2.0**; B2 3.0; B3 heavy equipment 5.0 / 4.0 | **B1 2.00** / 2.00; B2 (open to public) 3.00 / 2.00 | **B 2 / 2** | B 2.5 / 2.5 | 2.5 / 3.0 | 2.5 / 2.0 | 2.5 / 4.0 | 2.5 / 3.0 |
| C1 tables (schools, cafés) | 3.0 / 4.0 | 3.00 / 3.00 | 3 / 4 | 2.5 / 3.0 | 2.5 / 3.0 | 2.5 / 3.0 | 2.5 / 3.0 | 4.0 / 7.0 |
| C2 fixed seats | 4.0 / 4.0 | 4.00 / 4.00 | 4 / 4 | – | 2.5 / 3.0 | 3.0 / 3.0 | 4.0 / 4.0 | 4.0 / 7.0 |
| C3 free movement | 5.0 / 4.0 | 5.00 / 5.00 | 5 / 4 | – | 3.0 / 3.0 | 4.0 / 4.0 | 4.0 / 4.0 | 5.0 / 7.0 |
| C5 crowds | 5.0 / 4.0; **C6 7.5 / 10.0** | 5.00 / 5.00 | 5 / 4 | – | 5.0 / 4.5 | 6.0 / 4.0 | 5.0 / 4.5 | 5.0 / 7.0 |
| D1 shops | **D1 small shops ≤ 50 m² 2.0 / 2.0**; D2 5.0 / 4.0; D3 5.0 / 7.0 | 4.00 / 4.00 | **5 / 4** | 4.0 / 4.0 | 4.0 / 4.0 | 4.0 / 4.0 | 5.0 / 5.0 | 4.0 / 7.0 |
| Storage E1 | E1.1 5.0 / 4.0; E1.2 6.0 / 7.0 (minimum) | ≥ 6.00 / 7.00 | – | – | 5.0 / 7.0 | – | 7.5 / 7.0 | – |
| Roof H | (national table, tc) | **0.50 / 1.20** | G1 1 / 2 (≤ 20°); light roofs 0.4 / 1; G2 0 (> 40°) | **0.0** / 1.5 (taken as 0 with snow) | **0.4 / 1.0** | – | – | – |
| Partitions | **0.8 kN/m² (walls ≤ 3 kN/m), 1.2 (≤ 5 kN/m)**, none for qk ≥ 5; as imposed load | **permanent G2**: 0.40, 0.80, 1.20, 1.60, 2.00 kN/m² for walls ≤ 1, 2, 3, 4, 5 kN/m | **permanent**: 1.0 kN/m² in dwellings | light walls as equivalent permanent load | – | – | (tc) | (tc) |
| αA | **0.5 + 10/A** (A, B, Z); **0.7 + 10/A** (C to E1.1) | 5/7·ψ0 + 10/A ≤ 1 (≥ 0.6 for C, D) | (tc) | **none** | **0.5 + 10/A ≤ 1** for A > 20 m² (≥ 0.6 for C, D) | **ψ0 + A0/A ≥ 0.7**, A0 = 10 m² | (tc) | (tc) |
| αn | **0.7 + 0.6/n** (A–D, Z); 1.0 for E, T | rec. | (tc) | (1 + (n − 1)·ψ0)/n | **0.7 + 0.6/n**; αA·αn ≥ 0.5 allowed for dwellings and offices | rec. form | (tc) | (tc) |
| Status | read (DE-1) | read (IT-1) | read (ES-2) | read (DK-2; eu-loads S11) | read (SE-1) | read (FI-2, 2007; check 4/16) | tc | tc |

Notes:
- **Sweden** also fixes escape-stair loads: walls 4 kN/m², flights 8 kN/m² up to 8 storeys; 6 and 12 above (§4:25,
  read). No other annex in this table has it.
- **Germany** has T1–T3 stairs (3.0/5.0/7.5) and Z balconies (4.0); the A3 value may drop by 0.5 kN/m² for load
  transfer to supports.
- **Spain**'s garage E 2 kN/m² with 2 × 10 kN, or 3.0 / 2.0 / 1.0 kN/m² equivalent for secondary, slab and primary
  members (footnote 1, read): a rule no EN annex has.
- Poland and Portugal: annex not opened; Portugal is believed to follow rec. values (tc).

## B.4 EN 1991-1-3: snow

Recommended: s = μi·Ce·Ct·sk; Ce 0.8 windswept / 1.0 normal / 1.2 sheltered; Ct = 1.0; sk from the Annex C
regional formulas; exceptional snow (Annex B) informative.

| Country | Ground snow sk | Ce | Ct | Exceptional snow | ψ (from EN 1990 annex) | Status |
|---|---|---|---|---|---|---|
| Germany | Zones 1, 1a, 2, 2a, 3 with altitude formulas and **minimum values 0.65, 0.81, 0.85, 1.06, 1.10 kN/m²** (eu-loads S27) | **1.0** | **1.0** | North German lowlands: accidental sAd = 2.3·sk (tc) | rec. | read (37b NDP 5.2(7), (8)) |
| France | Regions A1, A2, B1, B2, C1, C2, D, E with sk,200 = 0.45, 0.45, 0.55, 0.55, 0.65, 0.65, 0.90, 1.40 and an altitude increment; accidental sAd 1.00 (A2, B1, B2), 1.35 (C2), 1.80 (D) (tc) | user, 1.25 recommended where neighbouring buildings shelter the roof permanently | rec. | by region | rec. | tc (SCIA: method only) |
| Italy (NTC §3.4) | qsk zones I-Alpina, I-Mediterranea, II, III: 1.50, 1.50, 1.00, 0.60 kN/m² up to as = 200 m, then 1.39·[1 + (as/728)²], 1.35·[1 + (as/602)²], 0.85·[1 + (as/481)²], 0.51·[1 + (as/481)²] | CE 0.9 / 1.0 / 1.1 | 1.0 | – | ≤ 1000 m 0.5/0.2/0; > 1000 m 0.7/0.5/0.2 | tc (§3.4 not in the copy read) |
| Spain (DB SE-AE) | 7 winter-climate zones, Table E.2 by altitude: at 0 m 0.3, 0.4, 0.2, 0.2, 0.2, 0.2, 0.2; at 1000 m 1.7, 1.5, 0.7, 1.2, 0.9, 1.2, 0.2 kN/m²; Table 3.8 by provincial capital | (no Ce; μ only, tc) | – | – | ≤ 1000 m 0.5/0.2/0; > 1000 m 0.7/0.5/0.2 | read (ES-2 Tab. E.2) |
| Poland | Zones 1 to 5: 0.007·A − 1.4 ≥ 0.70; 0.9; 0.006·A − 0.6 ≥ 1.2; 1.6; 0.93·e^(0.00134·A) ≥ 2.0 (tc) | rec. | by annex | not considered | rec. | tc |
| Netherlands | **0.7 kN/m² everywhere** | **1.0** | **1.0** | not considered | **ψ0 = 0**, ψ1 0.2, ψ2 0 | tc (SCIA, from the NB) |
| Portugal | sk = Cz·[1 + (H/500)²], Cz = 0.30, 0.20, 0.10 for zones Z1, Z2, Z3 (tc) | rec. | rec. | – | rec. | tc |
| Denmark | **sk = 1.0 kN/m²** | **Ce = Ctop·Cs**: Ctop 0.8 windswept, 1.0 normal, 1.25 sheltered; Cs from building size | rec. | – | 0.3/0.2/0 (see B.2) | read (DK-3 4.1, 5.2(7) Table 5.1.a NA) |
| Sweden | S0 map (Figure 4:2), valid to 1500 m; zones about 1.0 to 5.5 kN/m² (tc: figure not read) | **minimum 1.0** | by rule | – | by zone (B.2) | read (SE-1 §4:28–31) |
| Finland | map (values are minima), about 2.0 to 3.5 kN/m² (tc) | Table 5.1 (FI); **1.0 on roofs whose shortest side exceeds 50 m** | may be reduced with study, the result ≥ 0.5 kN/m² | not considered | 0.7/0.4/0.2 or 0.7/0.5/0.2 | read (FI-2) |
| Norway | by municipality (tc) | rec. (tc) | rec. (tc) | – | rec. | tc |

## B.5 EN 1991-1-4: wind

Recommended: vb = cdir·cseason·vb,0 (10-min mean, 50 years, terrain II, 10 m); log-law cr(z) with kr; ρ = 1.25 kg/m³;
qp = [1 + 7·Iv]·½ρ·vm²; terrain categories 0, I, II, III, IV.

| Country | vb,0 (m/s) | Terrain and profile | Other | Status |
|---|---|---|---|---|
| Germany | zones WZ1–WZ4: **22.5, 25.0, 27.5, 30.0** (qb,0 0.32, 0.39, 0.47, 0.56 kN/m²) | **Power-law gust profiles** per category (I–IV and two mixed profiles "coast" and "inland"), replacing the log law; a **simplified constant qp up to 25 m**: WZ1 inland 0.50/0.65/0.75 kN/m² for h ≤ 10 / 18 / 25 m; WZ2 0.65/0.80/0.90 inland, 0.85/1.00/1.10 coast; WZ3 0.80/0.95/1.10 inland, 1.05/1.20/1.30 coast; WZ4 0.95/1.15/1.30 inland, 1.25/1.40/1.55 coast, 1.40 (h ≤ 10 m) North Sea islands | Altitude factor (0.2 + Hs/1000) above 800 m; categories I z0 0.01 m (α 0.12), II 0.05 (0.16) | read (DE-2 NA.A, NA.B.1, Table NA.B.3); vb,0 values from the map legend (tc) |
| France | mainland regions 1–4: **22, 24, 26, 28**; Guadeloupe 36, Guyane 17, Martinique 32, Réunion 34 | categories 0, II, **IIIa, IIIb**, IV with z0 = 0.005, 0.05, 0.20, 0.5, 1.0 m and zmin 1, 2, 5, 9, 15 m | ρ = 1.225; cprob K = 0.15/0.2, n = 0.5 | tc (SCIA) |
| Italy (NTC §3.3) | 9 zones, vb,0 = 25, 25, 27, 28, 28, 28, 28, 30, 31 with a0 and ks above altitude a0; vb = vb,0·ca | exposure categories I–V by zone and distance from the coast; ce(z) with kr, z0, zmin | ρ = 1.25 | tc (§3.3 not in the copy read) |
| Spain (DB SE-AE) | zones A, B, C: qb = **0.42, 0.45, 0.52 kN/m²** (vb 26, 27, 29) | 5 roughness classes (Table D.2), ce tabulated (Table 3.4) | ρ = 1.25 | read (ES-2 D.1(4)) |
| Poland | zones 1–3: 22, 26, 22 m/s with altitude terms (tc) | **own exposure factor ce(z) by terrain (power form); qp = qb·ce(z)**, no Iv needed | | tc (SCIA) |
| Netherlands | zones I, II, III: **29.5, 27.0, 24.5** (final NB; SCIA shows 29 from the draft) | cprob K and n by zone | | tc |
| Portugal | zones A, B: 27, 30 (tc) | rec. | | tc |
| Denmark | 24, rising to 27 in a coastal strip of western Jutland (tc: DK NA 1-4 not opened) | rec. | | tc |
| Sweden | vb map Figure 4:3, about 21–26 (tc: figure not read) | rec.; wk = μ·qpk (§4:37) | reduction for construction phases under 1 year | read (SE-1 §4:32–40) |
| Finland | **21 mainland; 22 sea areas and outer archipelago; 26 fell tops** | rec. | | read (FI-2) |
| Norway | by municipality, about 22–31 (tc) | rec. | | tc |

## B.6 EN 1998-1: seismic action, q and ductility

Recommended: agR (475 years) × γI (0.8, 1.0, 1.2, 1.4); type 1 and type 2 spectra with S, TB, TC, TD by ground A–E;
q0 for RC frames 3.0·αu/α1 (DCM), 4.5·αu/α1 (DCH); damage limitation dr·ν ≤ 0.005h, 0.0075h, 0.010h with
ν = 0.5 (0.4 for class III–IV).

| Country | Hazard | Spectrum and soil | Importance | q, ductility | Status |
|---|---|---|---|---|---|
| Germany | **DIN EN 1998-1/NA:2023-11: map of the spectral response acceleration SaP,R** (classes up to 4.0 m/s²), replacing the zone map of DIN 4149 / NA:2011 | NA spectrum built on SaP,R with geological subsoil and ground classes (tc) | γI by importance class (studied as not uniform-hazard by HSU Hamburg) (tc) | DCL common; tc | tc (DE-4) |
| France | **agr by zone (law): 1: 0.4; 2: 0.7; 3: 1.1; 4: 1.6; 5: 3.0 m/s²** | **S zones 1–4: A 1.0, B 1.35, C 1.5, D 1.6, E 1.8; zone 5: A 1.0, B 1.2, C 1.15, D 1.35, E 1.4. TB/TC/TD zones 1–4: A 0.03/0.20/2.5; B 0.05/0.25/2.5; C 0.06/0.40/2.0; D 0.10/0.60/1.5; E 0.08/0.45/1.25. Zone 5: A 0.15/0.40/2; B 0.15/0.50/2; C 0.20/0.60/2; D 0.20/0.80/2; E 0.15/0.50/2.** Vertical avg/ag 0.9 (zones 1–4), 0.8 (zone 5) | **γI 0.8 / 1.0 / 1.2 / 1.4** (categories I–IV); damage limitation ν = 0.4 for all categories | EN q; simplified rules (PS-MI) for small buildings | read (FR-1 art. 2, 4) |
| Italy (NTC 2018) | **site-specific ag, F0, TC* on the national grid** for each return period TR, from VR = VN·CU (VN 10 / 50 / 100 years; **CU 0.7 / 1.0 / 1.5 / 2.0** for use classes I–IV) | Se plateau ag·S·η·F0 (F0 ≥ 2.2); SS: B 1.00 ≤ 1.40 − 0.40·F0·ag/g ≤ 1.20; C 1.00 ≤ 1.70 − 0.60·F0·ag/g ≤ 1.50; D 0.90 ≤ 2.40 − 1.50·F0·ag/g ≤ 1.80; E 1.00 ≤ 2.00 − 1.10·F0·ag/g ≤ 1.60; CC: B 1.10·TC*^−0.20, C 1.05·TC*^−0.33, D 1.25·TC*^−0.50, E 1.15·TC*^−0.40; TC = CC·TC*, TB = TC/3, TD = 4.0·ag/g + 1.6 | through CU on the return period, not on ag | q0 frames: CD"A" 4.5·αu/α1, CD"B" 3.0·αu/α1; KR 0.8 if irregular in height (tc) | read for the spectrum (IT-1 §3.2.3.2.1, Tab. 3.2.IV, Tab. 2.4.I–II); q tc |
| Spain (NCSE-02) | ab/g map by municipality (Annex 1), up to about 0.24 | ac = S·ρ·ab; soil coefficient C 1.0 / 1.3 / 1.6 / 2.0 (types I–IV); S = C/1.25 for ρ·ab ≤ 0.1g, interpolated to 1.0 at 0.4g; contribution coefficient K (1.0–1.3); TA = K·C/10, TB = K·C/2.5, plateau 2.5 | ρ = 1.0 normal, 1.3 special | ductility μ = 4, 3, 2, 1 | tc (NCSE-02 not opened) |
| Portugal | **two actions**: type 1 (distant, interplate) zones 1.1–1.6 with agR about 2.5, 2.0, 1.5, 1.0, 0.6, 0.35 m/s²; type 2 (near) zones 2.1–2.5 with about 2.5, 2.0, 1.7, 1.1, 0.8 m/s² (tc) | Smax by soil, reduced as ag grows (S = Smax for ag ≤ 1 m/s², 1.0 at 4 m/s²) | γI by class, different for each action (about 0.65/1.00/1.45/1.95 type 1, 0.75/1.00/1.25/1.50 type 2) (tc) | EN | tc |
| Poland | not required except mining areas | | | | tc |
| Netherlands | Groningen only (NPR 9998) | | | | tc |
| Denmark, Sweden, Finland | not applied (Sweden: EN 1998 absent from the BFS 2024:6 list, read) | | | | read (SE) / tc |
| Norway | ag40Hz map, ag = 0.8·ag40Hz (tc) | NA spectrum (tc) | (tc) | (tc) | tc |

## B.7 EN 1992-1-1: concrete NDPs

Recommended: γc 1.5, γs 1.15; αcc 1.0; CRd,c 0.18/γc; vmin 0.035·k^1.5·fck^0.5; 1 ≤ cotθ ≤ 2.5;
ρw,min 0.08·√fck/fyk; beam As,min 0.26·fctm/fyk·bt·d ≥ 0.0013·bt·d; columns 0.10·NEd/fyd ≥ 0.002·Ac, φmin 8 mm.
The UK, German and Danish rows are read in eu-concrete (E3, U1, D1); repeated here for comparison.

| Country | γc / γs | αcc | CRd,c / vmin | cotθ | ρw,min | Beam As,min | Column min | Status |
|---|---|---|---|---|---|---|---|---|
| Germany | 1.5 / 1.15 | **0.85** | **0.15/γc**; (0.0525/γc)·k^1.5·fck^0.5 (d ≤ 600) | **≤ 3.0 by formula**; simplified 1.2 | **0.16·fctm/fyk** | for the cracking moment with σs = fyk | **0.15·NEd/fyd**; φ ≥ 12 | read (eu-concrete E3) |
| Denmark | **1.45·γ0·γ3 / 1.20·γ0·γ3** | 1.0 | rec. / 0.051/γc·… | tanα/2 to 2.5; ≤ 2.0 with curtailed bars | **0.063·√fck/fyk** | rec. | rec.; only the nominal-stiffness method for slender columns | read (eu-concrete D1) |
| Sweden | **1.5 / 1.15** (concrete E 1.2; piles 1.65; accidental γc 1.2), loads carry γd | 1.0 (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | γM read (SE-1 Tab. 3:7, §3:18); the rest tc |
| Finland | 1.5 / 1.15 (1.35 with extra quality control, tc) | **0.85** (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | tc |
| Norway | 1.5 / 1.15 | **0.85** (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. (tc) | tc |
| France | 1.5 / 1.15 | 1.0 | 0.18/γc; vmin **0.053/γc·k^1.5·fck^0.5** (beams), **0.34/γc·fck^0.5** (slabs with transverse redistribution), 0.35/γc·fck^0.5 (walls) (tc) | 1–2.5 (tc) | rec. (tc) | rec. | rec. | tc |
| Italy (NTC §4.1 and the Italian NA) | 1.5 / 1.15 | **0.85** | 0.18/γc; 0.035·k^1.5·fck^0.5 (tc) | 1–2.5 (tc) | stirrups ≥ 1.5·b mm²/m, ≥ 3 per metre, s ≤ 0.8·d (tc) | 0.26·fctm/fyk ≥ 0.0013 (tc) | **0.10·NEd/fyd ≥ 0.003·Ac**, φ ≥ 12, ≤ 4 % (tc) | tc |
| Spain (Código Estructural) | 1.5 / 1.15 | 1.0 (tc) | 0.18/γc; vmin **0.075/γc·k^1.5·fck^0.5** (EHE-08 lineage) (tc) | 1–2.5 for EN-type checks; EHE-08 allowed 0.5–2.0 (tc) | (tc) | (tc) | (tc) | tc |
| Poland | 1.4 (tc) / 1.15 | 1.0 (tc) | rec. (tc) | **1–2** (tc) | rec. (tc) | rec. | rec. | tc |
| Netherlands | 1.5 / 1.15 | 1.0 (tc) | rec. (tc) | 1–2.5 (tc) | rec. (tc) | rec. | rec. | tc |
| Portugal | 1.5 / 1.15 | 1.0 (tc) | rec. (tc) | rec. (tc) | rec. (tc) | rec. | rec. | tc |
| **Brazil (NBR 6118, for comparison)** | **1.4 / 1.15** | **0.85** | punching 0.13 (≈ 0.18/1.4); slabs τRd·k·(1.2 + 40ρ1) | θ = 45° (Model I) or 30–45° (Model II) | **0.2·fct,m/fywk** | ρmin of Ac, 0.150 % to C30 | **0.15·Nd/fyd ≥ 0.4 % Ac**, φ ≥ 10 | §A.5 |

## B.8 Italy and Spain as national codes

**Italy, NTC 2018 (read where marked in §B.2–B.6).**
- Identity: DM 2018-01-17, GU SO 8 to GU 42 of 2018-02-20, in force 2018-03-22; Circolare 2019-01-21 n. 7 (CSLP)
  explains it. Mother: the Eurocodes, rewritten as a national law. Free (official acts have no copyright in Italy).
- What differs from EN, by class:
  - **values change:** γG1 1.3 vs 1.35; γG2 1.5 for non-structural permanent loads with 0.8 favourable; αcc 0.85;
    offices B1 2.00 kN/m²; roof H 0.50 / 1.20; partitions as permanent G2 (0.40–2.00 kN/m²);
  - **formula changes:** the seismic spectrum with site-specific F0 and TC*, SS and CC by formula, TD = 4ag + 1.6;
  - **new procedures:** VN and CU on the return period (instead of γI on ag); use class; the hazard grid lookup
    (10,751 nodes, INGV) is site data, not code text; four limit states SLO, SLD, SLV, SLC with their own TR.
- Stabileo needs: a profile "NTC 2018" extending EN 1990/1991/1998 with the values above, a hook for the spectrum,
  and the grid as a data file (official and free from the CSLP spreadsheet, tc).

**Spain (read where marked).**
- CTE DB SE: γG 1.35/0.80, γQ 1.5; ψ wind 0.6/0.5/0. DB SE-AE: Table 3.1 imposed loads; tabiquería 1.0 kN/m² as
  permanent in dwellings; wind qb 0.42/0.45/0.52; snow 7 zones; ce Table 3.4.
- Código Estructural (RD 470/2021) replaced EHE-08 and EAE and transposes EN 1992 and EN 1993 with Spanish
  values (annex 19 for concrete, tc).
- NCSE-02 in force. A new seismic norm that "adopts the full EN 1998 text with point changes" and repeals NCSE-02
  and NCSP-07 was presented as NCSR-22 and approved by the government in March 2023 for EU notification according to
  one press source; no BOE publication found up to August 2026 (thirdParty press). Stabileo should implement
  NCSE-02 now and plan an EN 1998 + Spanish annex profile.

## B.9 Second generation: CEN dates and national adoption

**CEN publication (DAV) dates**, from the UNE CTN 140 presentation of 2025-12-04 (read; the later ones were
estimates on that date):

| Part | DAV | Note |
|---|---|---|
| EN 1990:2023 | 2023-03-22 | prA1 (EN 1990-1) and EN 1990-2 (existing structures) estimated 2026-02-28 |
| EN 1991-1-1 | 2025-02-26 | |
| EN 1991-1-3 | 2025-02-26 | |
| EN 1991-1-4 | **estimated 2026-02-28** | The sibling audits and `docs/codes` call it "EN 1991-1-4:2025"; the edition year is **to confirm** before a profile is named |
| EN 1992-1-1:2023 | 2023-11-22 | |
| EN 1998-1-1:2024 | 2024-09-25 | EN 1998-1-2 (buildings) estimated 2026-02-28 |

**Common deadlines** (JRC timeline page and secondary sources): last 2G texts to national bodies by 2026; national
publication of all parts with their annexes by **2027-09-30**; latest withdrawal of the first generation
**2028-03-30**.

| Country | Adoption of the second generation | Status |
|---|---|---|
| United Kingdom | BSI publishes UK NAs from 2026 (NA to BS EN 1992-1-1:2023 announced for 2026); first generation usable to 2028-03-30; mixing 2G provisions with 1G "not precluded" | eu-concrete X2; IStructE blog (listing) |
| Germany | DIN publishes 2G DIN EN + NA from autumn 2024 to autumn 2027; introduction into building law (MVV TB) is a separate step, "not before 2029" according to one secondary source; a 1G DIN EN is withdrawn when its 2G counterpart is published | DIN presentation (listing); tc |
| Finland | Ministry decree for SFS-EN 1990:2023 ("N/2027") plus SFS 1990-1:2027 (NA and complementary information); introduction in **early 2028**, transition undecided; bridges on their own schedule; the ministry stops issuing guidance, the rest goes into SFS standards | read (FI-3) |
| Spain | 2G NAs drafted by UNE CTN 140 with the ministries: EN 1990, 1991, 1997 very advanced, 1992 and 1998 advanced (Dec 2025); target one year after each EN; 1G repeal ≤ 2028. The CTE and the Código Estructural must be amended to cite them (no date) | read (ES-4) |
| Sweden | BFS 2024:6 (2025) lists only 1G editions; no 2G date found | read (SE-1) |
| Denmark, France, Italy, Poland, Netherlands, Portugal, Norway | No official adoption date found in this pass | – |

---

## RELATIONS (numbers)

### R.1 Lineage

| Code | Mother | What it keeps and changes |
|---|---|---|
| NBR 6118:2023 | CEB-FIP MC78/MC90; EN 1992-1-1 | EN formulas for VRd,max and punching with γc 1.4; αcc 0.85; own shear Models I/II with Vc0; γz; reduced stiffnesses; covers by CAA |
| NBR 8681:2025 | CEB/ISO 2394 format | γ = 1.4 on G and Q; ψ by occupancy concentration; rare combination |
| NBR 6120:2019 | own (NB-5) | dwellings 1.5, offices 2.5; reduction by floor count |
| NBR 6123:2023 | own (Blessmann) | 3-s gust, 50-year; power-law S2; S3 now by return period (15 to 100 years) |
| NBR 15421:2023 | ASCE 7-05 chapter 12 | R, Cd, Ω0 and drift as ASCE; 475-year map; Ca/Cv |
| DIN EN + NA | EN | 6.10 only; power-law wind; snow minimums; αA two-tier; EC2 DIN 1045-1 tradition (αcc 0.85, cotθ to 3.0) |
| NF EN + AN | EN | 6.10; seismic parameters in law with two parameter sets (zones 1–4 and 5); terrain IIIa/IIIb |
| NTC 2018 | EN, rewritten as law | G1/G2 split; F0/TC* spectra on a grid; CU on the return period |
| CTE + NCSE-02 + Código Estructural | EN for format; NCSE-02 own (K, C, ρ) | γG,inf 0.80; wind ψ1 0.5; partitions as permanent |
| DS/EN + DK NA | EN | KFI; 6.10a on G only; low ψ for snow and wind (0.3); Ce = Ctop·Cs; γc 1.45·γ0·γ3 |
| BFS 2024:6 | EN, with values in the regulation | γd on loads; LC1 1.2/1.5, LC2 1.35; snow ψ by zone |
| SFS-EN + decrees | EN | KFI; 1.35·G or 1.15·G + 1.5·Q; ψ2 C 0.3 |
| NEN-EN + NB | EN | ψ0 = 0 for climatic actions; CC-dependent γ |

### R.2 Combinations: dead and imposed load with G = Q = 1 (offices, consequence class 2, no other action)

| Code | G = Q | G = 3Q | How |
|---|---|---|---|
| NBR 8681 / NBR 6118 | **2.80** | **5.60** | 1.4G + 1.4Q |
| EN rec. (6.10a/b, ξ 0.85) | 2.65 | 5.10 | max(1.35G + 1.05Q; 1.15G + 1.5Q) |
| Germany, France, Spain (6.10) | **2.85** | **5.55** | 1.35G + 1.5Q |
| Italy (all G structural) | 2.80 | 5.40 | 1.3G1 + 1.5Q; non-structural G2 at 1.5 |
| United Kingdom (ξ 0.925) | 2.75 | 5.25 | 1.25G + 1.5Q |
| Netherlands CC2 | 2.70 | 5.10 | max(1.35G + 1.5·0.5Q; 1.2G + 1.5Q) |
| Norway (ξ 0.89) | 2.70 | 5.10 | max(1.35G + 1.05Q; 1.2G + 1.5Q) |
| Sweden, safety class 3 / class 2 | 2.70 / **2.46** | 5.10 / 4.64 | γd·max(1.2G + 1.5Q; 1.35G) with γd 1.0 / 0.91 |
| Finland RC2 | 2.65 | 4.95 | max(1.35G; 1.15G + 1.5Q) |
| Denmark CC2 | **2.50** | **4.50** | max(1.2G; 1.0G + 1.5Q) |
| ASCE 7-22 | 2.80 | 5.20 | 1.2D + 1.6L |

The load side alone ranges from 2.46 (Sweden, class 2) to 2.85 (Germany, France, Spain), 16 %. On the concrete
side the material factors pull the other way. A demand-to-strength index for a concrete-governed section,
(load factor sum at G = Q) / (αcc/γc), with the rectangular block over 0.8·x common to all:

| Code | αcc/γc (fraction of fck) | Index |
|---|---|---|
| NBR 6118 | 0.85/1.4 = 0.607 | 2.80/0.607 = **4.61** |
| EN rec. | 1.0/1.5 = 0.667 | 3.98 |
| Germany | 0.85/1.5 = 0.567 | **5.03** |
| Italy | 0.567 | 4.94 |
| France, Spain | 0.667 | 4.28 |
| Denmark CC2, normal control | 1.0/1.45 = 0.690 | **3.62** |
| Sweden class 2 | 1.0/1.5 (tc) | 3.69 |

Germany is about 39 % more demanding than Denmark on a concrete-governed section with these assumptions; Brazil sits
between France and Italy. Steel-governed sections (γs 1.15 everywhere) follow the load column alone.

### R.3 Imposed loads (kN/m²)

| Use | EN rec. | Germany | Italy | Spain | Denmark | Sweden | Finland | UK | NBR 6120 | ASCE 7-22 |
|---|---|---|---|---|---|---|---|---|---|---|
| Dwellings | 2.0 | 1.5 | 2.0 | 2.0 | 1.5 | 2.0 | 2.0 | 1.5 | 1.5 | 1.92 |
| Offices | 3.0 | 2.0 | 2.0 (3.0 open to public) | 2.0 | 2.5 | 2.5 | 2.5 | 2.5 | 2.5 | 2.39 |
| Schools, cafés (C1) | 3.0 | 3.0 | 3.0 | 3.0 | 2.5 | 2.5 | 2.5 | | 3.0 (tc) | |
| Retail (D1) | 4.0 | 2.0 small, 5.0 | 4.0 | 5.0 | 4.0 | 4.0 | 4.0 | 4.0 | 4.0 (tc) | 4.79 |
| Partitions | 0.5–1.2 imposed | 0.8–1.2 imposed | 0.4–2.0 permanent | 1.0 permanent (dwellings) | permanent | – | – | | ≥ 1.0 (1/3 of wall) | 0.72 |
| Maintenance roof | 0.4 | | 0.5 | 1.0 (G1) | 0.0 | 0.4 | | 0.6 | 1.0 (tc) | |

- **Offices:** Germany, Italy and Spain ask for 2.0, a third less than the EN recommendation; Brazil, the UK,
  Denmark, Sweden and Finland sit at 2.5.
- **Partitions as permanent load** (Italy, Spain, Denmark, Brazil's rule as dead load) get γG and no ψ, and stay
  in the seismic mass at 100 %; as imposed load (EN, Germany) they get γQ = 1.5 and ψ2 in the mass.

### R.4 Wind: 3-s gust (Brazil) against the 10-min mean (EN)

At 10 m in open terrain (EN category II, NBR category II, class A):
- EN: qp = ce(10)·½ρ·vb² with ce(10) = 2.35 (z0 = 0.05 m, kr = 0.19, Iv = 0.189), so qp = 1.47·vb²/1000 kN/m².
- NBR: q = 0.613·(S2·V0)² with S2 = b·Fr = 1.00, so q = 0.613·V0²/1000.
- Equal pressure when V0 ≈ 1.55·vb. Brazil's V0 = 30–50 m/s corresponds to vb ≈ 19–32 m/s, the range of Europe
  (Finland 21, Germany 22.5–30, France 22–28, Italy 25–31).
- Load factors differ: γq = 1.4 in Brazil, 1.5 in EN; Brazil's ψ0 = 0.6 for wind equals the EN recommendation;
  Denmark and Sweden use 0.3 and the Netherlands 0.
- At V0 = 40 m/s (São Paulo region): q = 0.98 kN/m² at 10 m (S1 = S3 = 1). The German simplified value for WZ2
  inland, h ≤ 10 m, is 0.65 kN/m²; for WZ4 coast 1.25.

### R.5 Seismic spectra at a common site

Site: rock PGA 0.15 g on stiff soil (EN ground C, NBR class C), ordinary building, 5 % damping.

| Code | Input | Elastic plateau (g) | Corners (s) | Sa at T = 1 s (g) |
|---|---|---|---|---|
| NBR 15421 (2006 factors, tc) | zone 4, ag 0.15 g, Ca 1.2, Cv 1.7 | 2.5·1.2·0.15 = **0.45** | 0.08Cv/Ca = 0.11; 0.4Cv/Ca = 0.57 | 1.7·0.15 = **0.255** |
| EN rec. type 1, ground C | S 1.15, TB 0.2, TC 0.6, TD 2.0 | **0.43** | 0.2; 0.6; 2.0 | **0.26** |
| EN rec. type 2, ground C | S 1.5, TB 0.1, TC 0.25, TD 1.2 | 0.56 | 0.1; 0.25; 1.2 | 0.14 |
| France, zone 4 (agr 1.6 m/s² = 0.163 g), class C | S 1.5, TB 0.06, TC 0.40, TD 2.0 | 2.5·1.5·0.163 = **0.61** | 0.06; 0.40; 2.0 | **0.24** |
| Italy, example node ag 0.15 g, F0 2.5, TC* 0.30 s, soil C | SS = 1.70 − 0.60·2.5·0.15 = 1.475; CC = 1.05·0.30^−0.33 = 1.56; TC = 0.47 | 0.15·1.475·2.5 = **0.55** | TB 0.16; TC 0.47; TD 2.2 | **0.26** |
| Spain NCSE-02 (tc), ab 0.15 g, ρ 1, soil II (C 1.3), K 1.0 | S ≈ 1.03, ac ≈ 0.155 g | **0.39** | TA 0.13; TB 0.52 | K·C/T·ac ≈ **0.20** |

- At this site **NBR 15421 and EN type 1 nearly coincide** (plateau 0.45 against 0.43 g; 0.255 against 0.26 g at
  1 s). The Brazilian Ca/Cv pair works as a simplified EN type 1 shape on ground C, with the plateau and the 1-s
  ordinate fixed separately.
- **France's short TC** (0.40 s on ground C, against 0.6 s recommended) raises the plateau (S = 1.5) but cuts the
  long-period branch; buildings above about 0.6 s get less than with the recommended type 1.
- Italy's spectrum, with F0 and TC* from the grid, lands close to the EN type 1 at 1 s for this node.

**Design level for an RC moment frame:** NBR R = 8 (special), Cd 5.5, drift ≤ 0.020·hsx; EN DCH q = 4.5·αu/α1 =
5.85 (αu/α1 = 1.3), DCM 3.9, damage limitation dr·ν ≤ 0.0075h (ν 0.5) on the reduced design action, so dr ≤
0.015h; France ν = 0.4 gives dr ≤ 0.019h; NTC uses q0 4.5/3.0·αu/α1 as EN. Brazil's plateau design ordinate
0.45/8 = 0.056 g; EN DCH 0.43/5.85 = 0.074 g (lower bound β·ag = 0.2·ag = 0.03 g; the lateral force method then multiplies by λ = 0.85 for buildings over two storeys, giving 0.063 g). EN asks for about 13 % to 30 %
more base shear on the plateau for the same frame; Brazil's drift limit is the looser one.

### R.6 Concrete: NBR 6118 against EN 1992-1-1 and ACI 318-19

C30/37 (fck = f'c = 30 MPa), fyk = fy = 500 MPa, unless noted.

| Topic | NBR 6118:2023 | EN 1992-1-1 rec. | ACI 318-19 | Stricter |
|---|---|---|---|---|
| Design compressive stress in the block | 0.85·30/1.4 = 18.2 MPa | 1.0·30/1.5 = 20.0 (17.0 with αcc 0.85) | 0.85·30 = 25.5 MPa × φ 0.90 (flexure) | NBR at αcc 1.0 EN |
| Beam minimum steel | 0.150 % of Ac (≈ 0.167 % of b·d at d = 0.9h) | 0.151 % of bt·d | 0.280 % of bw·d | ACI; NBR ≈ EN |
| Minimum shear steel | 0.2·2.90/500 = **0.116 %** | 0.088 % | 0.070 % | NBR |
| Beam shear without links (slab), d = 500 mm, ρ1 = 1 %, fck = 25 | VRd1/(bw·d) = 0.321·1.1·1.6 = **0.56 MPa** | vRd,c = 0.57 MPa | φVc = 0.44 MPa | ACI |
| Concrete term with links | Vc0 = 0.6·fctd = 0.6·1.448 = 0.87 MPa (C30) kept | none | Vc = 0.17·√f'c, φVc = 0.70 MPa | EN |
| Crushing limit at θ = 45° | 0.27·0.88·21.4 = **5.09 MPa** on bw·d | 0.5·0.528·20·0.9 = 4.75 MPa | 0.66·√f'c + Vc (≈ 4.5 MPa nominal) | EN (by γc only) |
| Stirrup spacing | 0.6·d ≤ 300 mm | 0.75·d | d/2 ≤ 600 mm | ACI ≈ NBR |
| Punching, 400 mm column, d = 200 mm, ρ = 1 %, at 2d | 0.13·2·(30)^(1/3) = 0.808 MPa × 4113 × 200 = **665 kN** | 614 kN (β = 1) | 594 kN at d/2 (φ included) | ACI |
| Column minimum steel, 400 × 400, Nd = 2000 kN | max(0.15·2000/434.8; 0.004·Ac) = **690 mm² (0.43 %)** | 460 mm² (0.29 %) | 1600 mm² (1 %) | ACI |
| Column maximum | 8 % with laps | 4 % (8 % at laps) | 8 % | same |
| Minimum eccentricity, h = 400 mm | 0.015 + 0.03·0.4 = **27 mm** | max(h/30; 20) = 20 mm | 15.24 + 0.03·400 = 27 mm | NBR = ACI |
| Crack width, interior RC | 0.3 mm (CAA II–III), frequent combination | 0.3 mm (XC2–XC4), quasi-permanent | spacing rule | NBR (frequent > quasi-permanent) |
| Global stability | γz ≤ 1.10 neglect; amplify by 0.95·γz up to 1.30 | 5.8.3.3 criterion; second-order analysis | stability index Q ≤ 0.05 | different methods |

### R.7 Rules one code has and others leave silent

**From the Brazilian codes**
- γz, the global second-order coefficient from a first-order analysis, and the amplification 0.95·γz (NBR 6118
  15.5): a quick sway check no EN annex has.
- Reduced stiffnesses for slabs, beams and columns in global analysis (0.3, 0.4/0.5, 0.8; NBR 6118 15.7.3).
- γn = 1.95 − 0.05·b on actions for thin columns and cantilever slabs (NBR 6118 13.2.3, 13.2.4), and γn1 for
  λ > 140 (2023).
- S3 by return period with a 0.92 factor for claddings (NBR 6123:2023 Table 4).
- ψ by concentration of people rather than by category (NBR 8681).
- The independent design review (ATP) written into the concrete code (Emenda 1:2026).

**From the European annexes**
- Germany: αA = 0.7 + 10/A for categories C to E1.1 (where EN only floors at 0.6); a constant qp table for
  buildings up to 25 m; minimum ground snow; "other actions" ψ 0.8/0.7/0.5; C6 crowd category 7.5 kN/m².
- France: a seismic parameter set written into law with a distinct set for the high zone (5); terrain categories
  IIIa/IIIb.
- Italy: non-structural permanent loads G2 with their own γ (1.5/0.8); partitions as G2 in five steps; return
  period from VN·CU; site spectra from a hazard grid with F0 and TC*; four seismic limit states.
- Spain: favourable γG = 0.80; garage load converted to uniform loads by member type (3.0/2.0/1.0 kN/m²);
  partitions 1.0 kN/m² permanent in dwellings.
- Denmark: KFI on loads with 6.10a on G only; topographic Ce; roof imposed load 0 with snow; low ψ0 = 0.3 for
  snow and wind; γc multiplied by control class γ3.
- Sweden: γd on actions by safety class; αA·αn combined down to 0.5; escape-stair loads 4/8 and 6/12 kN/m²;
  vehicle impact 5 kN; one reliability index per safety class (3.7, 4.3, 4.8 at one year).
- Finland: Ce = 1.0 on roofs longer than 50 m; snow ψ by sk; ψ0 = 0 on balconies.
- Netherlands: ψ0 = 0 for wind, snow and temperature as companions.

---

## What an implementer must do, code by code

| Code | Profile on | Data | Hooks |
|---|---|---|---|
| NBR 8681:2025 | own (EN 1990 format) | γ tables, ψ table by occupancy concentration | rare combination; buy the 2025 text first |
| NBR 6120:2019 | own | unit weights, Table 10 live loads, partitions rule | reduction by floor count |
| NBR 6123:2023 | own | V0 isopleths (map as data), S1, S2 (b, p, Fr), S3 Table 4, Ce/Cpe tables | S2 power law; topography S1; dynamic method |
| NBR 15421:2023 | ASCE 7-05 ch. 12 (seismic) | zone map, Ca/Cv, I, R/Cd/Ω0 table, CT/x | Ca/Cv spectrum; category A 1 % rule; drift by category |
| NBR 6118:2023 + Em. 1 | EN 1992-1-1 | γc 1.4, αcc 0.85, ηc, ρmin table, covers by CAA, wk by CAA | Vc0 in Model I/II; VRd1 slab shear; punching with d in cm; γz/α; γn; M1d,min; λ1 and λ ≤ 200 with γn1 |
| DIN EN + NA | EN rec. | Table 6.1DE, ψ extras, snow zones, wind zones, EC2 NDPs | 6.10 only; αA two-tier; power-law wind and the 25 m table; DE punching and cotθ formula |
| NF EN + AN | EN rec. | snow regions, wind regions, seismic law tables | terrain IIIa/IIIb; vmin by member type |
| NTC 2018 | EN rec. | Tab. 2.5.I, 2.6.I, 3.1.II, G2 steps, hazard grid | G1/G2 factors; F0/TC* spectrum; VN·CU return period |
| CTE + NCSE-02 + Código Estructural | EN rec. (CTE) and own (NCSE) | Tab. 3.1, E.2, 3.4, D.1; ab map | γG,inf 0.80; NCSE spectrum with K, C, ρ |
| DS/EN + DK NA | EN rec. | Tables A1.1, 6.2, 5.1.a DK NA; γc factors | KFI; 6.10a on G only; Ce = Ctop·Cs; nominal stiffness only |
| BFS 2024:6 | EN rec. | Tab. 3:1–3:7, 4:1–4:3, snow and wind maps | γd; LC1/LC2; αA·αn |
| SFS-EN + decrees | EN rec. | ψ, imposed loads, Ce, vb,0 | KFI; modified 6.10a |
| NEN-EN + NB | EN rec. | ψ, imposed loads, sk 0.7, wind zones | CC-dependent factors |
| PN-EN, NP EN, NS-EN | EN rec. | annexes to buy (PL, PT, NO) | PL wind ce(z); PT two seismic actions |

---

## SOURCES

Kind follows METHOD.md: official (issuer or government), legal (gazette or legal repository), university, handbook
(manual, commentary, worked example, draft or presentation by the issuer or its committee), thirdParty. "Read" means
the file was opened in this audit and the cited parts extracted or rendered; "listing" means only a search result or
index page was seen. Downloaded copies are in `scratchpad/codes-audit/brazil-europe/_dl/`, kept only to cross-check
values.

| # | Code / item | Source | Kind | Access | URL | Status |
|---|---|---|---|---|---|---|
| BR-1 | NBR 8681:2025 published 2025-09-29, replaces 2003 | ABECE news | handbook (professional association) | free | https://site.abece.com.br/em-vigor-a-nova-nbr-8681/ | read |
| BR-2 | NBR 8681:2025 listing (23 pages) | Target Normas | thirdParty | free listing | https://www.target.com.br/produtos/normas-tecnicas/27572/nbr8681-acoes-e-seguranca-nas-estruturas-procedimento | listing |
| BR-3 | NBR 8681:2025 implemented in CYPE 2027.a | CYPE | thirdParty | free | https://info.cype.com/en/codes/nbr-86812025/ | read |
| BR-4 | NBR 6118:2014 vs 2023, item by item (Table 11.1, 13.4, 17.4.2.2 and others) | AltoQi e-book "Guia completo NBR 6118 2023" | handbook (vendor guide) | free | https://lps.altoqi.com.br/hubfs/%5BMKT%5D%20Materiais%20Ricos/Ebooks/%5BEbook%5D%20Guia%20completo%20NBR%206118%202023.pdf | read (pages 8, 13 rendered) |
| BR-5 | NBR 6118:2023 main changes and future amendment (Bueno, Kimura, July 2023) | Instituto de Engenharia SP | handbook (committee coordinator and secretary) | free | https://www.institutodeengenharia.org.br/site/wp-content/uploads/2023/07/NBR-6118-IE-SP-2023.pdf | read (slides 13–32 rendered) |
| BR-6 | Emenda 1 national consultation (to 2025-08-11) | ABECE | handbook | free | https://site.abece.com.br/projeto-de-emenda-da-nbr-6118-em-consulta-nacional/ | read |
| BR-7 | Emenda 1:2026 published, dated 2026-03-11 | ABECE News, March 2026 | handbook | free (connection failed) | http://abece.com.br/abece_news/2026/edicao_mar26.html | listing (search snippet) |
| BR-8 | Emenda 1:2026 contents (ATP; cantilevers) | Master em Modelagem blog | thirdParty | free | https://www.masteremmodelagem.com.br/post/nbr-6118-2026-principais-mudan%C3%A7as-emenda-1-e-impactos-no-dimensionamento-de-estruturas-de-concret | read (low reliability) |
| BR-9 | NBR 6123:2023 main changes, S3 Table 4 | Calculista de Aço slide deck | thirdParty (trade) | free | https://calculistadeaco.com.br/wp-content/uploads/2023/12/Principais-Mudancas-NBR6123-23.pdf | read (slide 6 rendered) |
| BR-10 | NBR 6123:2023 publication, S3 transition, map unchanged | Abravidro news | thirdParty (trade) | free | https://abravidro.org.br/punoticias/publicada-norma-revisada-sobre-forcas-devidas-ao-vento-em-edificacoes | listing |
| BR-11 | NBR 6120:2019 values | Master em Modelagem blog | thirdParty | free | https://www.masteremmodelagem.com.br/post/nbr-6120-2019-como-definir-cargas-permanentes-e-vari%C3%A1veis-nas-estruturas-prof-ricardo-monteiro | read |
| BR-12 | NBR 6118 Tables 11.1/11.2 as cited | PascalC | thirdParty | free | https://www.pascalc.com.br/conteudo/combinacoes-acoes-nbr-8681 | read (garage row disagrees) |
| BR-13 | NBR 15421:2023 publication date | Target Normas | thirdParty | free listing | https://www.target.com.br/produtos/normas-tecnicas/27086/nbr15421-projeto-de-estruturas-resistentes-a-sismos-procedimento | listing |
| BR-14 | NBR 15421:2023 changes (map corrections, zone 1 at 0.05 g, Mato Grosso zone 2) | ResearchGate papers (Nóbrega; seismicity study) | university | free listing | https://www.researchgate.net/publication/356442524_Estudo_de_Sismicidade_do_Brasil_para_Revisao_da_ABNT_NBR_15421 | listing |
| BR-15 | Third-party copies of all five NBRs | RELEVAMIENTO-2026-11-28 | thirdParty | – | `_referencias/normas/RELEVAMIENTO-2026-11-28.md` | not opened (rule of this pass) |
| DE-1 | DIN EN 1990/NA:2010-12 and DIN EN 1991-1-1/NA:2010-12 | Nds. MBl. Nr. 37 a/2012, Anlagenband | official | free | https://www.niedersachsen.de/download/80784/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37a.pdf | read (NDP A.1.2.1, A.1.2.2, A.1.3.1; Table 6.1DE; NCI 6.3.1.2(8); NDP 6.3.1.2(10), (11)) |
| DE-2 | DIN EN 1991-1-3/NA and 1-4/NA:2010-12 | Nds. MBl. Nr. 37 b/2012 | official | free | https://www.niedersachsen.de/download/80801/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37b.pdf | read (NDP 5.2(7), (8); NA.A; NA.B.1; Table NA.B.3) |
| DE-3 | DIN EN 1992-1-1/NA:2011-01 | Nds. MBl. Nr. 37 g/2012 | official | free | https://www.niedersachsen.de/download/80807/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37g.pdf | read in eu-concrete (E2, E3), not re-read |
| DE-4 | DIN EN 1998-1/NA:2023-11 replaces 2021-07; SaP,R classes | DIN Media listing; Dlubal load-zone page | thirdParty | free listing | https://www.dinmedia.de/en/standard/din-en-1998-1-na/339669663 | listing |
| DE-5 | 2G timeline in Germany | DIBt annual report; DIN presentation | official / handbook | free | https://jahresbericht.dibt.de/en/the-second-generation-eurocodes | read |
| FR-1 | Arrêté of 2010-10-22 (amended 2014-09-15): agr, γI, ν, S, TB, TC, TD | Prefecture of Isère, printout of the consolidated Légifrance text (JORFTEXT000022941755) | legal | free | https://www.isere.gouv.fr/contenu/telechargement/30261/229080/file/Arr%C3%AAt%C3%A9%2022-10-10%20modifi%C3%A9%20classification.pdf | read (art. 2, 4) |
| FR-2 | French NA to EN 1990 (ψ, 6.10) | SCIA, Theoretical background, National annexes to EN 1990 (from NF P06-100-2:2004) | thirdParty | free | https://help.scia.net/19.1/en/pvt/attachments/theory_na_en_1990_enu.pdf | read |
| FR-3 | French NAs to EN 1991-1-3 and 1-4 (Ce, vb,0, terrain) | SCIA, National annexes to EN 1991 | thirdParty | free | https://help.scia.net/19.1/en/pvt/attachments/theory_na_en_1991_enu.pdf | read |
| IT-1 | NTC 2018, GU SO 8 to GU 42 of 2018-02-20 (chapters 2, 3, 6, 7 extract with Circolare) | University of Cagliari copy of the GU pages | legal (reproduction of the gazette) | free | https://web.unica.it/static/resources/cms/documents/NTCeCIRC2018_GET.pdf | read (Tab. 2.4.I, 2.4.II, 2.5.I, 2.6.I; §3.1.3; Tab. 3.1.II; §3.1.4.1; §3.2.3.2.1; Tab. 3.2.IV) |
| ES-1 | CTE DB SE | Código Técnico de la Edificación | official | free | https://www.codigotecnico.org/pdf/Documentos/SE/DBSE.pdf | read (Tab. 4.1, 4.2) |
| ES-2 | CTE DB SE-AE | Código Técnico de la Edificación | official | free | https://www.codigotecnico.org/pdf/Documentos/SE/DBSE-AE.pdf | read (§2.1 partitions, Tab. 3.1, D.1(4), Tab. E.2) |
| ES-3 | NCSE-02 (RD 997/2002) | Ministerio de Transportes | official | free | https://www.transportes.gob.es/recursos_mfom/0820200.pdf | listing |
| ES-4 | Spanish national annexes and 2G timeline (M. Ortega, UNE CTN 140, 2025-12-04) | Asociación de Ingenieros de Caminos | handbook (committee chair) | free | https://www.asociacioncaminos.es/wp-content/uploads/2025/12/MIGUEL-ORTEGA.pdf | read |
| ES-5 | NCSR draft status | Crónica del Henares (2026-08); Popes80 | thirdParty (press) | free | https://www.cronicadelhenares.com/2026/08/granada-zona-sismica-norma-antisismica-edificios-antiguos.html | listing |
| NL-1 | Bbl standards free to view from 2025-11-17 | IPLO (government information point) | official | free | https://iplo.nl/nieuws/2025/bouwnormen-vrij-toegankelijk-vanaf-17-november/ | read |
| NL-2 | List of Bbl standards (includes NEN-EN 1990, 1991-x, 1992-x and NBs) | NEN | official | free | https://www.nen.nl/media/PDF/Lijst_met_Bbl_normen_incl_namen_.pdf | read |
| NL-3 | Dutch NB values (ψ, KFI, sk, vb,0) | SCIA EN 1990 and EN 1991 documents | thirdParty | free | as FR-2, FR-3 | read |
| PL-1 | Polish NAs (ξ, snow and wind method) | SCIA EN 1990 and EN 1991 documents | thirdParty | free | as FR-2, FR-3 | read |
| PT-1 | Portuguese NAs | eu-loads RELATIONS §2.6 | – | – | – | not re-read |
| NO-1 | Norwegian NA to EN 1990 (ξ 0.89) | SCIA EN 1990 document | thirdParty | free | as FR-2 | read |
| DK-1 | DS/EN 1990 DK NA:2024 (rev. 2023-12-19) | Bygningsreglementet | official | free | https://www.bygningsreglementet.dk/media/c15hi1i4/ds-en-1990-dk-na-2024-rev-2023-12-19-final-version-a.pdf | read (Tables A1.1, A1.2(A)–(C) DK NA, KFI notes) |
| DK-2 | DS/EN 1991-1-1 DK NA:2024 | Bygningsreglementet | official | free | https://www.bygningsreglementet.dk/media/3cdnqepr/ds-en-199111-dk-na-2024-rev-20231219-final-version20240701-a.pdf | read (Table 6.2, roof H) |
| DK-3 | DS/EN 1991-1-3 DK NA:2024 | Bygningsreglementet | official | free | https://bygningsreglementet.dk/media/acwmshr5/ds-en-199113-dk-na-2024-rev-20231219-final-version20240701-a.pdf | read (sk, Ce, Table 5.1.a NA) |
| DK-4 | DS/EN 1992-1-1 DK NA:2024 | Bygningsreglementet | official | free | https://bygningsreglementet.dk/media/rtdfjh4m/ds-en-1992-1-1-dk-na-2024_2024-07-01-a.pdf | read in eu-concrete (D1) |
| SE-1 | BFS 2024:6, Boverket's regulation on load-bearing capacity, stability and durability | Boverket (rinfo) | official | free | https://rinfo.boverket.se/BFS2024-6/pdf/BFS2024-6.pdf | read (§2:1 general advice and EN list; §2:11 β; ch. 3 §1–18, Tab. 3:1–3:12; ch. 4 §10–40, Tab. 4:1–4:3; §1599 entry into force) |
| FI-1 | Notice 965/2016 listing decrees 3/16–7/16 (in force 2017-01-01) | Finlex | official | free | https://finlex.fi/api/media/statute/52194/mainPdf/main.pdf | read |
| FI-2 | Finnish national choices for EN 1990, 1991-1-1, 1-3, 1-4 (Åland government, 2007) | Ålands landskapsregering | official (regional government, older edition) | free | https://www.regeringen.ax/sites/default/files/attachments/page/eurokoder-nationella-val-15-10-2007.pdf | read (Table A1.1 (FI), 6.10/6.10a/b, KFI, Table 6.2 (FI), 6.1-FI, 6.2-FI, Ce, vb,0) |
| FI-3 | 2G Eurocodes in Finland (RT, 2025-12-04) | eurocodes.fi | handbook (industry federation) | free | https://www.eurocodes.fi/wp-content/uploads/2025-4-Lastunen.pdf | read (slides 34–40) |
| FI-4 | Decree 3/16 entry | Finlex | official | free | https://finlex.fi/en/authorities/regulations/miljoministeriet/2016/42808 | listing |
| EU-1 | 2G timeline | JRC Eurocodes | official | free | https://eurocodes.jrc.ec.europa.eu/2nd-generation-evolution/timeline-eurocodes-second-generation | read |
| EU-2 | 2G national publication by 2027-09-30, withdrawal 2028-03-30; UK "not precluded" | IStructE blog; Structures Centre | handbook | free | https://www.istructe.org/resources/blog/second-generation-eurocodes-when-to-start-using/ | listing |
| SIB-1 | EN recommended values, UK annex, German snow/wind | sibling audit eu-loads (S1–S27) | – | – | `codes-audit/eu-loads/` | reused |
| SIB-2 | EN 1992-1-1 recommended, UK, DE, DK NDPs | sibling audit eu-concrete (E1–E3, U1, D1) | – | – | `codes-audit/eu-concrete/AUDIT.md` | reused |

**Three-source status today.** No Brazilian value reaches weight 6: the strongest (NBR 6118 Table 11.1, ηc, Table
13.4, S3 Table 4) rest on one committee or vendor rendering of the official table (weight 2) and a second
secondary source. European values that are **read** in an official source (weight 3) are: the German EN 1990 and
1991-1-1 NAs, the German wind table, the Danish 1990/1991-1-1/1-3 NAs, BFS 2024:6, the French seismic parameters,
NTC 2018 chapters 2–3 (seismic spectrum), CTE DB SE and SE-AE. Each needs a worked example and a second source
(for example, the SCIA or Dlubal implementation notes, weight 1, plus a university example, weight 2).

**Purchase or request list for this family:**
- ABNT: **NBR 8681:2025**, **NBR 6118 Emenda 1:2026**, NBR 6118:2023, NBR 6120:2019, NBR 6123:2023,
  NBR 15421:2023. ABECE members may have discounts; universities with ABNT Coleção access can read them.
- AFNOR: NF EN 1990/NA, 1991-1-1/NA, 1991-1-3/NA, 1991-1-4/NA, 1992-1-1/NA.
- PKN: PN-EN 1990, 1991-1-1, 1-3, 1-4, 1992-1-1 (with NA).
- IPQ: NP EN 1990, 1991-1-x, 1992-1-1, 1998-1 (with NA).
- Standard Norge: NS-EN 1990, 1991-1-x, 1992-1-1, 1998-1 (with NA).
- Free but not yet opened: NCSE-02 (BOE), Código Estructural (BOE), NTC 2018 §3.3, §3.4, §4.1, §7.4 (GU), the
  Italian NAs (DM 2012-07-31), the Finnish decrees 3/16–7/16 (Finlex, current text), the DK NA to EN 1991-1-4, the
  Dutch NBs (NEN Connect, view-only, account needed).
