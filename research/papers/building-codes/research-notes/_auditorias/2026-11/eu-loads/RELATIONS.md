# RELATIONS: how the European load codes relate to other codes

Markers: [Sn] = checked in that source (SOURCES.md). **[not re-read]** = stated from general knowledge of the code, not re-read in this audit; a contributor should verify it before relying on it.

## 1. Lineage

### 1.1 Upstream

- The Eurocodes started as ENV prestandards:
  - ENV 1991-1:1994 (basis, later EN 1990);
  - ENV 1991-2-1 (densities and imposed loads);
  - ENV 1991-2-3 (snow);
  - ENV 1991-2-4 (wind);
  - ENV 1998-1-1/-1-2/-1-3.
- The EN texts say which ENV they supersede, for example:
  - "Supersedes ENV 1991-2-3:1995" on EN 1991-1-3 [S5];
  - ENV 1991-2-4:1995 on EN 1991-1-4 [S6];
  - ENV 1998-1-1:1994 on EN 1998-1 [S7].
- Technical roots:
  - the reliability format follows ISO 2394 and CEB/JCSS work;
  - the snow maps come from the 1998–1999 European Snow Load Research project behind Annex C;
  - the EC8 spectrum shape descends from the 1980s CEB Model Code for seismic design and the ENV.
  - **[not re-read]** for these three roots.

### 1.2 Within the EU and EFTA: national annexes

Each CEN member publishes the EN unchanged plus a National Annex (NA). The NA may only:
- set the NDPs listed in the foreword;
- decide the status of informative annexes;
- give non-contradictory complementary information (NCCI).

The foreword clause lists are reproduced in COVERAGE.md. The NA cannot change normative text. The UK NA to BS EN 1990 says so explicitly for A1.2.1(2) and (3) [S8].

### 1.3 Second generation (2G)

Under mandate M/515 the suite was rewritten:

| Part | 2G edition |
|---|---|
| EN 1990 | EN 1990-1:2023 (+A1:2026) for new structures; EN 1990-2 for existing structures [S17] |
| EN 1991-1-1 | EN 1991-1-1:2025 |
| EN 1991-1-3 | EN 1991-1-3:2025 |
| EN 1991-1-4 | EN 1991-1-4:2025 |
| EN 1998-1 | EN 1998-1-1:2024 (general rules and seismic action) and EN 1998-1-2 (buildings) |

National standards bodies withdraw the first generation on **30 March 2028** (BSI catalogue entries, search result). Main load-side changes:
- **EN 1990:** CC0–CC4; single-source principle explicit; γG = 1.35 and γG,fav = 1.0 kept as NDPs; ξ = 0.85 used in γG,stb = ξ·γG for equilibrium; new Annexes B (quality management) and E (robustness) [S17]. JRC reliability background: β = 3.8 at 50 years remains the central target. An optimisation study shows γG = 1.20 with γQ = 1.94 (wind), 2.35 (snow), 1.60 (imposed), but the drafters kept 1.35/1.50 [S17].
- **EN 1991-1-1:2025:** single combined table; offices qk 3.0 / **Qk 3.0** (1G: 4.5); roof H 0.4 / 1.0; partitions **0.4 kN/m²** for ≤ 1 kN/m (1G: 0.5); αA and αn simplified [S16].
- **EN 1991-1-3:2025:** climate-change factor fs,cc; Ce tied to the terrain categories of EN 1991-1-4; Ct may exceed 1; unbalanced snow in the fundamental situation and exceptional snow accidental; photovoltaic panels and other new cases [S16].
- **EN 1991-1-4:2025:** climate-change factor fw,cc; roughness values tabulated; structure-specific coefficients moved to annexes; simple or refined reference height [S16].
- **EN 1998-1-1:2024:** seismic action by Sα (plateau) and Sβ (1 s) with site amplification. This is a two-parameter format close to ASCE 7 and TBDY 2018. Ductility classes DC1–DC3. **[not re-read]** (text paid; drafts only on Scribd per the 28-Nov survey).

## 2. The NDP mechanism, with examples

### 2.1 United Kingdom (the second family in Stabileo)

| NDP | EN recommended | UK NA | Source |
|---|---|---|---|
| 6.10 vs 6.10a/b | either (NA choice) | either | [S8] |
| ξ | 0.85 | **0.925** | [S1, S8] |
| ψ roofs H | 0/0/0 | **0.7/0/0** | [S1, S8] |
| ψ wind | 0.6/0.2/0 | **0.5/0.2/0** | [S1, S8] |
| ψ snow > 1000 m | 0.7/0.5/0.2 | 0.70/0.50/0.20 (same) | [S8] |
| Offices qk / Qk | 3.0 / 4.5 | **2.5 / 2.7** (B1); 3.0/2.7 at or below ground (B2) | [S3, S14] |
| Dwellings | 2.0 / 2.0 | **1.5 / 2.0** (A1) | [S14] |
| Shops | 4.0/4.0 (D1), 5.0/7.0 (D2) | **4.0 / 3.6** (D1 and D2) | [S3, S14] |
| αA | 5/7·ψ0 + 10/A (≥ 0.6 for C, D) | **1 − A/1000 ≥ 0.75** | [S3, S14] |
| αn | (2 + (n−2)ψ0)/n | **1.1 − n/10; 0.6; 0.5** | [S3, S14] |
| Roof H qk | 0.4 | **0.6** below 30°, falling to 0 at 60°, Qk 0.9 | (UK NA not read; Stabileo's values) |
| Ground snow | Annex C regional formula | **Figure NA.1 zones + eq. NA.1** | [S9] |
| Ce / Ct | 0.8–1.2 / 1.0 | **1.0 / 1.0** | [S5, S9] |
| Duopitch drift | 0.5μ1 / μ1 | **0 / μ1,UK**, μ1,UK up to 1.2 | [S5, S9] |
| Exceptional drifts | Annex B informative | **Annex B normative, accidental** | [S9] |
| ρ air | 1.25 | **1.226** kg/m³ | [S6, S14] |
| Terrain | categories 0–IV | **sea / country / town** by distance | [S23] |
| Seismic TNCR | 475 years | **2500 years** absent a project study | [S10] |

### 2.2 Germany (DIN EN + NA)

- **Snow** (DIN EN 1991-1-3/NA:2010-12, reproduced in the Lower Saxony official gazette Nds. MBl. 37b/2012 [S27]):
  - Zone 1: sk = 0.19 + 0.91·((A + 140)/760)², minimum 0.65 kN/m² up to 400 m;
  - Zone 2: sk = 0.25 + 1.91·((A + 140)/760)², minimum 0.85 kN/m² up to 285 m;
  - Zone 3: sk = 0.31 + 2.91·((A + 140)/760)², minimum 1.10 kN/m² up to 255 m;
  - Zones 1a and 2a: × 1.25;
  - Ce = 1.0 and Ct = 1.0.
  - These ground-snow **minimum values** have no EN or UK equivalent.
- **Wind** (DIN EN 1991-1-4/NA, same gazette [S27]):
  - wind-zone map (4 zones);
  - qp replaced by **power-law profiles** per terrain category, for example 2.1·qb·(z/10)^0.24 for category II and 1.6·qb·(z/10)^0.31 for III, instead of the EN log law;
  - qp raised by (0.2 + Hs/1000) above 800 m altitude.
- **Combinations:** Germany uses expression 6.10 (no 6.10a/b) **[not re-read]**.

### 2.3 Denmark (DS/EN + DK NA)

From DS/EN 1991-1-1 DK NA:2013 [S11]:
- **Own Table 6.2:** A1 1.5/2.0, B 2.5/2.5, C1 2.5/3.0, D1 4.0/4.0, D2 5.0/7.0;
- **no αA**;
- αn = (1 + (n − 1)ψ0)/n for n > 1, more generous than the EN's (2 + (n − 2)ψ0)/n;
- **roof H qk = 0.0**, Qk 1.5, taken as 0 together with snow;
- archives assigned to D2.

From the DK NA to EN 1991-1-3 [S12]: Ce = Ctop·Cs (topography × size).

### 2.4 Italy (NTC 2018 + Circolare 2019)

Italy designs with its own national code, the NTC 2018 (D.M. 17-01-2018, free at gazzettaufficiale.it). It follows the Eurocode format but is not the EN. The Eurocodes with the Italian NAs are allowed as an alternative. **[not re-read]**:
- partial factors γG1 = 1.3 (structural permanent) and γG2 = 1.5 (non-structural permanent; 0.8 favourable), γQ = 1.5;
- ψ table close to EN;
- snow qs = μi·qsk·CE·Ct, with zones I-Alpina, I-Mediterranea, II and III and altitude formulas;
- the seismic action is defined on a national hazard grid by ag, F0 and TC* at each site for each return period. The spectrum plateau is ag·S·η·F0, with F0 site-specific instead of the fixed 2.5;
- importance through VR = VN·CU, with CU = 0.7, 1.0, 1.5, 2.0.

Italy is the clearest example of a "Eurocode-shaped national code".

### 2.5 Spain (CTE DB SE / DB SE-AE, NCSE-02; Eurocodes with NA as alternative)

**[not re-read]**:
- CTE DB SE Table 4.1: γG = 1.35 unfavourable and **0.80 favourable** (EN: 1.00), γQ = 1.50;
- ψ wind = 0.6/**0.5**/0 (EN ψ1 = 0.2);
- DB SE-AE Table 3.1 imposed loads: dwellings 2 kN/m², offices 2 kN/m², C1–C5 3–5, D1/D2 5 kN/m²;
- NCSE-02 seismic: ac = S·ρ·ab with the contribution coefficient K and soil coefficient C. Spectrum corner periods TA = K·C/10 and TB = K·C/2.5, plateau 2.5. This is EC8-like in shape, with national parameters.

### 2.6 Portugal (NP EN + NA)

**[not re-read]**:
- the Eurocodes are the national codes;
- the seismic NA defines **two seismic actions**, Type 1 (distant, interplate) and Type 2 (near, intraplate), each with its own zone map;
- the soil factor S depends on ag (Smax for ag ≤ 1 m/s², reducing to 1.0 at 4 m/s²);
- the Eurocodes became mandatory by Decree-Law 95/2019 with a transition.

### 2.7 Poland (PN-EN + NA)

**[not re-read]**:
- the EN is adopted with Polish NAs, and the former PN-B load standards were withdrawn around 2010;
- combinations by 6.10a/6.10b with ξ = 0.85;
- national snow zones with altitude formulas;
- seismic design is generally not required except in mining-induced areas.

## 3. Codes outside the EU derived from, or related to, the Eurocodes

| Country | Code | Relation | Status |
|---|---|---|---|
| United Kingdom | BS EN 1990–1999 + UK NA | EN with NA (BSI remains a CEN member after Brexit) | [S8, S9, S10] |
| Switzerland, Norway, Iceland, Serbia, North Macedonia, Türkiye (TSE) | National adoptions of EN with NAs | CEN members outside the EU | **[not re-read]**; Norway's NA values are in [S19] |
| Türkiye | **TBDY 2018** (seismic, official, free) | **Not** an EC8 derivative in its spectrum. TBDY 2018 uses a two-parameter spectrum (SDS, SD1, with FS and F1 site factors, TA = 0.2·SD1/SDS, TB = SD1/SDS, TL = 6 s) on the NEHRP/ASCE 7 model. Its predecessor, the 2007 regulation (DBYBHY), had an EC8-like normalised spectrum with TA and TB by soil class. TBDY's mass participation (live-load factor n) and ductility levels are its own. EC8 2G is converging on the same two-parameter idea. | Stabileo's own TBDY profile uses FS/F1 tables (`twoParameter` form); text **[not re-read]** here |
| Vietnam | **TCVN 9386:2012** | A translation and adaptation of **EN 1998-1:2004**, with a Vietnamese NA (ag map, Type 1 spectrum). It superseded TCXDVN 375:2006. TCVN 9386-1:2025 is a new edition (per `_docs/15`). TCVN 2737:2023 loads follow the Soviet/Russian lineage (SNiP), not EN 1991. | **[not re-read]** |
| Singapore | **SS EN 1990 / 1991 / 1992 / 1993 … + Singapore NA** | EN with a Singapore NA. Mandatory for building plans since 2015, after the BS codes were phased out. NA values: ψ roofs 0.7, wind ψ0 0.5 [S19] | [S19]; mandate date **[not re-read]** |
| Malaysia | **MS EN 1990 / 1991 + Malaysian NA**; MS EN 1998-1 + NA (2017); wind **MS 1553:2002** (own, AS/NZS-like) | EN with NA; wind stays national. NA values: ψ roofs 0.7, wind ψ0 0.5 [S19] | [S19] partly |
| Ireland | IS EN + Irish NA | EN with NA. ψ roofs 0.6, wind ψ0 0.6 [S19] | [S19] |
| Ukraine | DSTU-N B EN 1990 / 1991 … | EN adopted as national standards with NAs alongside the DBN V.1.2-2 loads code | **[not re-read]** |
| Cyprus, Malta | CYS EN / MSA EN + NA | EU members; the Cyprus NAs are free at moi.gov.cy | NA seen, values not extracted |

## 4. EN compared with ASCE 7-22 (numbers)

ASCE 7-22 values below are as Stabileo encodes them (`asce7-22.json`, `asce7/combinations.ts`) and as widely published. Their verification belongs to the ASCE audit. The safety of a design depends on loads **and** resistances: EN partial factors on actions pair with γM on materials, while ASCE load factors pair with φ factors. Load-side comparisons alone do not rank overall safety.

### 4.1 Combinations

| Case | EN 1990 recommended | UK NA | ASCE 7-22 (LRFD) |
|---|---|---|---|
| Dead only | 1.35G (6.10a) | 1.35G | 1.4D |
| Dead + imposed, D = L = 1 | max(1.35 + 0.7·1.5 = 2.40, 0.85·1.35 + 1.5 = 2.65) = **2.65**; with 6.10 alone, **2.85** | max(2.40, 0.925·1.35 + 1.5 = 2.75) = **2.75** | 1.2 + 1.6 = **2.80** |
| Imposed accompanying wind | 1.5·0.7 = 1.05·L | 1.05·L | 0.5·L (f1) or 1.0·L for > 4.79 kN/m² |
| Wind leading | 1.5·W (50-year characteristic) | 1.5·W | 1.0·W (strength-level, 700-year MRI for RC II) |
| Snow leading | 1.5·S (50-year) | 1.5·S | **1.0·S** with reliability-targeted ground snow (7-22 changed it from 1.6) [S24] |
| Seismic | G + E + ψ2·Q (offices 0.3·L) | (not used) | 1.2D + 1.0E + f1·L + 0.2S (plus Ev) |

**Where EN is stricter:**
- the SLS combinations are explicit, with characteristic, frequent and quasi-permanent sets;
- with expression 6.10 alone, EN is above ASCE for heavy permanent loads: 1.35·G against 1.2·D.

**Where EN is more lenient:** with 6.10a/b and a high G/Q ratio. At G = 3Q:
- EN = max(4.05 + 1.05, 3.44 + 1.5) = 5.10;
- ASCE = 1.2·3 + 1.6 = 5.20.

### 4.2 Imposed loads (kN/m²; ASCE psf × 0.04788)

| Use | EN rec. qk / Qk | UK NA | ASCE 7-22 L0 / concentrated |
|---|---|---|---|
| Dwellings | 2.0 / 2.0 kN | 1.5 / 2.0 | 40 psf = 1.92 |
| Offices | 3.0 / 4.5 kN | 2.5 / 2.7 | 50 psf = 2.39 / 2000 lb = 8.9 kN |
| Fixed-seat assembly | 4.0 (C2) | 4.0 (C21) | 60 psf = 2.87 |
| Lobbies, open assembly | 5.0 (C3/C5) | 5.0 | 100 psf = 4.79 |
| Retail | 4.0 (D1), 5.0 (D2) | 4.0 | 100 psf = 4.79 (first floor), 75 psf = 3.59 (upper) |
| Storage | 7.5 (E1, then by density) | by height | 125 / 250 psf = 5.99 / 11.97 (light / heavy) |
| Roof, maintenance only | 0.4 / 1.0 kN | 0.6 / 0.9 kN | 20 psf = 0.96 (Lr, reducible to 12 psf) |
| Partitions | 0.5 / 0.8 / 1.2 by wall weight | (as EN, unverified) | ≥ 15 psf = 0.72, none if L0 ≥ 80 psf |

**Concentrated loads.** EN: 4.5 kN on a 50 × 50 mm square for offices, applied alone. ASCE: 8.9 kN on 0.76 × 0.76 m. ASCE is stricter on concentrated loads; EN is stricter on the uniform office load (3.0 against 2.39).

**Reductions.**

| | EN | ASCE 7-22 |
|---|---|---|
| Area | αA = 0.5 + 10/A for ψ0 = 0.7 → 0.6 at 100 m², 0.51 at 1000 m²; floor 0.6 only for C and D | L = L0(0.25 + 15/√(KLL·AT)) with AT in ft², only above KLL·AT ≥ 400 ft² (37.2 m²) |
| Lower limit | 0.6 (C, D only) | 0.50 (one floor), 0.40 (several floors) |
| Excluded | — | L0 > 100 psf and assembly (except 20% for columns supporting two or more floors) |
| Storeys | αn = 0.7 + 0.6/n → 0.80 at n = 6 | — |
| UK | 1 − A/1000 ≥ 0.75; αn down to 0.5 above 10 storeys | — |

On large tributary areas ASCE reduces more (to 0.4–0.5). The EN floor of 0.6 applies only to C/D, so A/B/E can go to about 0.5.

### 4.3 Snow

| Item | EN 1991-1-3 | ASCE 7-22 |
|---|---|---|
| Flat roof / ground ratio | μ1 = **0.8** (Ce = Ct = 1) | 0.7·Ce·Ct (Ce 0.7–1.2, Ct 1.0–1.3) |
| Return period of the ground value | 50 years (characteristic), × 1.5 | reliability-targeted per Risk Category, × 1.0 [S24] |
| Minimum roof snow | none (EN); Germany adds ground-snow minimum values [S27] | pm = Is·pg (pg ≤ 20 psf) or Is·20 psf for low-slope roofs **[not re-read]** |
| Rain-on-snow | qualitative 5.2(6) | +5 psf surcharge for pg ≤ 20 psf and slope < W/50 **[not re-read]** |
| Unbalanced, gable | case (ii)/(iii) 0.5μ1 / μ1; UK 0 / up to 1.2μ | drift surcharge on the leeward side with hd from pg and W; windward 0.3ps |
| Drift at steps and parapets | 5.3.6 and 6.2 (μw = (b1 + b2)/2h, capped by the NA) | ASCE 7-16: hd = 0.43·∛lu·∜(pg + 10) − 1.5 (ft); ASCE 7-22 revised the drift height with a winter-wind parameter W2 **[not re-read]** |
| Sliding off | μ1 → 0 at 60° | Cs slope factor → 0 at 70° (warm, slippery) **[not re-read]** |

The ASCE 7-22 cold-roof Ct = 1.2–1.3 raises the load where the EN has Ct ≤ 1.0 (1G). In 2G, EN Ct may exceed 1 as well [S16].

### 4.4 Wind

| Item | EN 1991-1-4 | ASCE 7-22 |
|---|---|---|
| Basic speed | 10-min mean, 50-year, terrain II, 10 m | 3-s gust, 700-year MRI (RC II), exposure C, 10 m |
| Pressure | qp = [1 + 7Iv]·½ρ·vm²; ρ 1.25 (UK 1.226) | qz = 0.613·Kz·Kzt·Ke·V² (N/m², V in m/s) |
| Directionality | cdir = 1.0 recommended | Kd = 0.85 for buildings |
| Gust / structural factor | cscd = 1 (h < 15 m etc.); lack of correlation 0.85 at h/d ≤ 1 | G = 0.85 for rigid buildings |
| Windward wall | cpe,10 = +0.8 (h/d ≥ 1), +0.7 (h/d ≤ 0.25) | Cp = +0.8 |
| Leeward wall | −0.5 at h/d = 1, −0.3 at 0.25, −0.7 at ≥ 5 (depends on **h/d**) | −0.5 (L/B ≤ 1), −0.3 (2), −0.2 (≥ 4) (depends on **L/B**) |
| Minimum design load | none | 16 psf (0.77 kN/m²) on walls, 8 psf on the roof projection **[not re-read]** |
| Load factor | 1.5 | 1.0 |

The EN 50-year mean speed × 1.5 load factor and the ASCE 700-year gust × 1.0 aim at similar reliability. Direct comparison needs the gust/mean conversion (about 1.4–1.5 in open terrain). The EN has no minimum wind load; ASCE does. That is a rule a user could borrow.

### 4.5 Seismic

| Item | EN 1998-1 | ASCE 7-22 |
|---|---|---|
| Design hazard | agR at 475 years × γI | SDS = 2/3·SMS (risk-targeted MCER, about 2% in 50 years) |
| Spectrum | fixed shape, plateau 2.5·S·ag, corner periods by ground type (Tables 3.2/3.3) | multi-period spectra (7-22) or the two-parameter SDS/SD1 shape |
| Importance | γI = 0.8 / 1.0 / 1.2 / 1.4 on ag [S7] | Ie = 1.0 / 1.25 / 1.5 on Cs |
| Lower bound | Sd ≥ β·ag = 0.2·ag | Cs ≥ max(0.044·SDS·Ie, 0.01); 0.5·S1/(R/Ie) where S1 ≥ 0.6 |
| Period, RC frames | T1 = 0.075·H^0.75 → H = 30 m: **0.96 s** | Ta = 0.0466·hn^0.9 (SI) → **1.00 s**, with Cu·Ta cap 1.4–1.7 × |
| Base shear | Fb = Sd(T1)·m·λ, λ = 0.85 | V = Cs·W, no λ |
| Seismic mass from live load | ψE = φ·ψ2: offices 0.8·0.3 = **0.24** (correlated) or 0.15 | 25% of storage live, partitions ≥ 10 psf, 20% of snow if pf > 30 psf; **no** office live load |
| Accidental torsion | ±0.05·L [S7] | ±0.05·L, × Ax amplification if torsionally irregular |
| Orthogonal effects | 100% + 30% or SRSS [S7] | 100% + 30% (§12.5) |
| Vertical component | only if avg > 0.25 g, and only for long spans, cantilevers, prestressed members and transfer beams | Ev = 0.2·SDS·D in **every** seismic combination |
| Drift | damage limitation dr·ν ≤ 0.005/0.0075/0.010·h with ν 0.4–0.5 | Δa = 0.020·hsx (RC II, most structures), after Cd amplification |

**Where EN is stricter:** it adds live-load mass (0.24·Q for offices). **Where it is more lenient:** the vertical component is required only above 0.25 g and on specific members.

## 5. What the EN covers that others leave silent (borrowable rules)

- **Lack of correlation** between windward and leeward pressures (0.85 at h/d ≤ 1, EN 1991-1-4 7.2.2(3)) [S6]. ASCE builds this into the Cp values.
- **Explicit frequent and quasi-permanent SLS combinations** with ψ1 and ψ2 (EN 1990 6.5.3) [S1]. ASCE leaves serviceability to the commentary (Appendix C).
- **Reduction of imposed loads by number of storeys** with the combination caveat "ψ or αn, not both" (EN 1991-1-1 3.3.2(2)P) [S3]. A clear rule for codes that only reduce by area.
- **Thermal actions with combination factors** (EN 1991-1-5, ψ 0.6/0.5/0) [S1]. ASCE 7 gives no temperature values.
- **Actions during execution** with return periods reduced by duration (EN 1991-1-6), and **accidental actions and robustness** with tying forces and key-element pressures (EN 1991-1-7) **[not re-read]**. ASCE handles these partly in ASCE 37 and §1.4.
- **Silos and tanks** (EN 1991-4) and **cranes** (EN 1991-3) **[not re-read]**.
- **Exceptional snow and exceptional drift** as accidental actions (EN 1991-1-3 Annex B; normative in the UK) [S5, S9].
- **German ground-snow minimum values** (0.65 / 0.85 / 1.10 kN/m²) [S27]: a simple floor that EN and ASCE (for ground values) lack.
- **Danish rule**: roof imposed load set to zero when combined with snow, and balconies loaded at least as A5 [S11].
