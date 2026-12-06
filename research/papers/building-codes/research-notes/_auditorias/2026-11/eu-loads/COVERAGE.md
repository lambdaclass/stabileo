# COVERAGE: what the European load codes cover, and what Stabileo implements

Scope of this map: EN 1990 (basis of design), the whole EN 1991 series (actions) and the whole EN 1998 series (seismic), first generation (1G), with notes on the second generation (2G).

For each part, the map gives:
- the subject;
- the inputs it asks for;
- what it produces;
- the procedures, checks and limits;
- the Nationally Determined Parameters (NDPs) its foreword opens;
- whether Stabileo implements it: **yes**, **partly** or **no**.

The NDP lists for EN 1990, EN 1991-1-1, -1-3, -1-4 and EN 1998-1 are copied from the clause lists in their forewords (S1, S3, S5, S6, S7). For the other parts the main NDPs are given from the part's structure and marked "(main NDPs; foreword not re-read)".

Edition legend. 1G: EN 199x published 2002–2007 with amendments; the first generation is withdrawn on 30 March 2028. 2G: EN 1990:2023, EN 1991-1-1:2025, EN 1991-1-3:2025, EN 1991-1-4:2025, EN 1998-1-1:2024 and the rest of the 2G suite (S16, S17, BSI catalogue).

---

## 1. EN 1990:2002+A1:2005, Basis of structural design

**Subject.** The reliability format for all Eurocodes:
- design working life (Table 2.1: 50 years for buildings);
- design situations (persistent, transient, accidental, seismic);
- limit states (ULS: EQU, STR, GEO, FAT; SLS);
- classification of actions (permanent, variable, accidental; fixed or free; static or dynamic);
- representative values (characteristic Fk, combination ψ0Fk, frequent ψ1Fk, quasi-permanent ψ2Fk);
- the partial factor method;
- combinations of actions;
- Annex A1, application to buildings; A2, bridges (added by A1:2005);
- Annex B, reliability differentiation: consequence classes CC1–CC3, KFI 0.9/1.0/1.1, design supervision and inspection levels;
- Annex C, basis for partial factors and reliability (β = 3.8 at 50 years for RC2);
- Annex D, design assisted by testing.

**Inputs.**
- design situation;
- characteristic values of every action;
- category of use for ψ;
- consequence class;
- site altitude, for the snow ψ.

**Outputs / procedures.**

| Item | Clause | Stabileo |
|---|---|---|
| Fundamental combination, single expression (6.10) | 6.4.3.2(3) | no (always 6.10a/6.10b) |
| Fundamental combination, less favourable of 6.10a and 6.10b | 6.4.3.2(3) | **yes** |
| Accidental combination (6.11b) | 6.4.3.3 | no |
| Seismic combination (6.12b) | 6.4.3.4 | **yes** |
| SLS characteristic (6.14b), frequent (6.15b), quasi-permanent (6.16b) | 6.5.3 | **yes** |
| EQU set A (Table A1.2(A)) | A1.3.1 | no |
| STR/GEO set B (Table A1.2(B)) | A1.3.1 | **yes** |
| Set C and design approaches 1–3 for GEO | A1.3.1(5) | no |
| ψ table for buildings (Table A1.1) | A1.2.2 | **yes**, A–H, snow, wind, temperature |
| Simultaneity rules ("not more than two variable actions" Note; actions that cannot coexist) | A1.2.1 | partly: roof imposed load versus snow and wind exclusivity |
| Reliability differentiation, KFI | Annex B | no |
| SLS deformation and vibration criteria | A1.4 | no |

**NDPs (foreword):** A1.1(1); A1.2.1(1); A1.2.2 (Table A1.1); A1.3.1(1) (Tables A1.2(A) to (C)); A1.3.1(5); A1.3.2 (Table A1.3); A1.4.2(2). Each gives:
- the 6.10 versus 6.10a/b choice;
- γG,sup, γG,inf, γQ and ξ;
- every ψ;
- the GEO design approach;
- the accidental and seismic factors;
- the SLS criteria.

**2G (EN 1990-1:2023 + A1:2026):**
- Annex A.1 is buildings;
- consequence classes widen to CC0–CC4;
- the "single-source principle" is stated explicitly;
- γG = 1.35 and γG,fav = 1.00 remain NDPs;
- ξ = 0.85 now appears in γG,stb = ξ·γG for equilibrium;
- new annexes on robustness (E) and technical management measures (B) (S17);
- EN 1990-2 covers the assessment of existing structures.

---

## 2. EN 1991, Actions on structures

### 2.1 EN 1991-1-1:2002, Densities, self-weight, imposed loads for buildings

**Subject.**
- densities of construction and stored materials (Annex A tables);
- self-weight;
- imposed loads on floors, stairs, balconies, roofs, garages and traffic areas, helicopter pads;
- horizontal loads on parapets and barriers;
- load arrangements and reductions.

**Inputs.**
- category of use (Table 6.1: A residential; B offices; C1–C5 congregation; D1–D2 shopping; E1–E2 storage and industrial; F/G traffic by vehicle weight; H/I/K roofs);
- loaded or tributary area;
- number of storeys;
- partition weight per metre;
- roof slope (NA dependent);
- materials and densities.

**Outputs / procedures.**

| Item | Clause | Stabileo |
|---|---|---|
| Densities and self-weight of materials | 4, 5, Annex A | partly: self-weight from the model; the EN family offers no Annex A density table |
| Imposed loads A–D, qk and Qk | 6.3.1, Tables 6.1–6.2 | **yes**, recommended values (one value is wrong: D1; FINDINGS F3) |
| Storage E1 | 6.3.2, Table 6.4 | **yes** |
| Industrial E2, forklifts FL1–FL6, transport vehicles | 6.3.2.3, Tables 6.5–6.6 | no |
| Garages F/G | 6.3.3, Table 6.8 | no (the ψ rows exist, no occupancy row) |
| Roofs H (maintenance), I (accessible), K (helicopters HC1/HC2) | 6.3.4, Tables 6.9–6.11 | partly: H yes; I through floor rows used as roof occupancy; K no |
| Movable partitions, 0.5/0.8/1.2 kN/m² | 6.3.1.2(8) | **yes** |
| Area reduction αA | 6.3.1.2(10) | **yes** (E1 excluded, which is conservative; FINDINGS F8) |
| Storey reduction αn | 6.3.1.2(11) | **yes**, columns only |
| One of ψ or αn, not both | 3.3.2(2)P | **yes** |
| Roof imposed load not with snow or wind | 3.3.2(1) | **yes** |
| Concentrated Qk acting alone (local check) | 6.2.1(3)P, 6.3.1.2(3) | partly: reported as a note, not generated |
| Free-action patterning on floors | 6.2.1(1) | yes (handled by the generic pattern logic) |
| Horizontal loads on parapets and barriers | 6.4, Table 6.12 | no |
| Dynamic, fatigue and vibration models | 3.3.1(3)–(4) | no |

**NDPs (foreword):**
- 2.2(3);
- 5.2.3(1) to (5);
- 6.3.1.1 (Table 6.1);
- 6.3.1.2(1)P (Table 6.2);
- 6.3.1.2(10) and (11);
- 6.3.2.2(1)P (Table 6.4);
- 6.3.2.2(3);
- 6.3.3.2(1) (Table 6.8);
- 6.3.4.2 (Table 6.10);
- 6.4(1)P (Table 6.12).

**UK NA (2005):**
- own subcategories A1–A7, B1–B2, C11–C53, D1–D2, E11–E17 and so on (Table NA.3), with different q and Q;
- roofs Table NA.7, slope dependent;
- αA = 1 − A/1000 ≥ 0.75;
- αn = 1.1 − n/10, then 0.6 and 0.5;
- either αA or αn (S14).

**2G (EN 1991-1-1:2025):**
- a single table of categories and values;
- new categories (garages, stairs, terraces);
- office qk 3.0 / Qk 3.0;
- roof H 0.4 / 1.0;
- partitions qk,p = 0.4 kN/m² for ≤ 1 kN/m;
- simplified αA and αn with the same ψ0 everywhere (S16).

### 2.2 EN 1991-1-2:2002, Actions on structures exposed to fire

**Subject.** Thermal and mechanical actions for structural fire design:
- nominal fire curves (standard ISO 834, external, hydrocarbon);
- parametric fires (Annex A);
- localised fires (Annex C);
- advanced models;
- fire load densities by occupancy (Annex E);
- the combination for the accidental fire situation (with ψ1 or ψ2 on the leading variable action, an NDP of EN 1990).

**Main NDPs** (foreword not re-read): choice of nominal versus natural fire models, fire load densities, and the δq factors.

**Stabileo:** no.

### 2.3 EN 1991-1-3:2003 (+AC:2009, +A1:2015), Snow loads

**Subject.** Snow loads on roofs for sites up to 1500 m:
- characteristic ground snow sk, from the national map or the Annex C regional formulas;
- roof snow load s = μi·Ce·Ct·sk;
- load arrangements (undrifted and drifted);
- shape coefficients for monopitch, pitched, multi-span and cylindrical roofs, and roofs abutting taller construction;
- local effects (drifting at projections, overhang at eaves, snow guards);
- exceptional snow (Ces = 2.0) and exceptional drifts (Annex B) as accidental actions;
- snow density (Annex E).

**Inputs.**
- site climatic region and altitude;
- sk or map zone;
- topography (Ce);
- roof thermal transmittance (Ct);
- roof geometry (slopes, spans, heights, parapets);
- obstructions.

**Outputs / procedures.**

| Item | Clause | Stabileo |
|---|---|---|
| Ground snow sk from a national map, or the Annex C regional formulas | 4.1, Annex C | partly: EN sk typed by the user; UK formula NA.1 with zone and altitude |
| Exposure Ce (Table 5.1) and thermal Ct | 5.2(7)–(8) | **yes** (UK should fix Ce = Ct = 1.0; FINDINGS F2, F12) |
| Monopitch μ1 | 5.3.2, Table 5.2 | **yes** |
| Pitched roofs, cases (i)–(iii) | 5.3.3, Figure 5.3 | **yes** for EN (UK uses NA.2.17 instead; FINDINGS F1) |
| Multi-span μ2 | 5.3.4 | no |
| Cylindrical μ3 | 5.3.5 | no |
| Roofs abutting taller construction, μs + μw | 5.3.6 | no |
| Drifting at projections and obstructions | 6.2 | no |
| Snow overhang at eaves, forces on snow guards | 6.3, 6.4 | no |
| Exceptional ground snow, exceptional drifts | 4.3, Annex B | no |
| Sliding prevented (μ ≥ 0.8) | 5.3.2(2), 5.3.3(2) | **yes** |
| Scope limit at 1500 m | 1.1(2) | no check (FINDINGS F13) |

**NDPs (foreword):**
- 1.1(2), 1.1(3), 1.1(4);
- 2(3), 2(4);
- 3.3(1), 3.3(3);
- 4.1(1), 4.1(2), 4.2(1), 4.3(1);
- 5.2(2), 5.2(5), 5.2(6), 5.2(7), 5.2(8);
- 5.3.3(4), 5.3.4(3), 5.3.4(4), 5.3.5(1), 5.3.5(3), 5.3.6(1), 5.3.6(3);
- 6.2(2), 6.3(1), 6.3(2);
- A(1) (Table A.1).

**UK NA:**
- sk from Figure NA.1 and eq. NA.1;
- Ce = 1.0 and Ct = 1.0;
- duopitch drift by Figure NA.2 and Table NA.1;
- Annex B for multi-span, abutting roofs and obstructions (accidental);
- case B2 of Table A.1 is the only exceptional case;
- overhang only above 800 m (S9).

**2G (EN 1991-1-3:2025):**
- climate-change factor fs,cc;
- Ce linked to the terrain categories of EN 1991-1-4;
- Ct may be above or below 1;
- unbalanced snow treated in the fundamental situation;
- new cases such as photovoltaic panels;
- local effects in the main text (S16).

### 2.4 EN 1991-1-4:2005+A1:2010, Wind actions

**Subject.** Wind actions on buildings and civil works up to 200 m, and on bridges up to 200 m span:
- basic velocity vb = cdir·cseason·vb,0 (10-min mean, 50-year, terrain II, 10 m);
- probability factor cprob;
- mean wind (roughness cr, orography c0, neighbouring structures, displacement height);
- turbulence Iv;
- peak velocity pressure qp;
- structural factor cscd (6.2 simplified, 6.3 and Annex B/C detailed);
- pressure and force coefficients for buildings (walls, flat, mono-, duo-, hipped and multi-span roofs, vaulted roofs, domes, internal pressure, friction);
- canopies, free walls and signboards, structural elements of various sections, lattices, flags;
- aeroelastic effects (Annex E: vortex shedding, galloping, flutter);
- bridges (Section 8).

**Inputs.**
- vb,0 from the national map;
- direction and season factors;
- terrain category per sector;
- orography;
- building geometry (h, b, d, roof shape and slope);
- openings (for cpi);
- natural frequency and damping (for cscd).

**Outputs / procedures.**

| Item | Clause | Stabileo |
|---|---|---|
| vb = cdir·cseason·vb,0 | 4.2 | **yes** (cdir and cseason typed) |
| Probability factor cprob | 4.2 Note 4 | no |
| cr log law, Table 4.1, zmin, zmax | 4.3.2 | **yes** |
| Orography c0 (Annex A.3 procedure) | 4.3.3 | partly: c0 typed, no A.3 procedure |
| Neighbouring structures, displacement height | 4.3.4, 4.3.5, A.4–A.5 | no |
| Iv, qp | 4.4, 4.5 | **yes** |
| Structural factor cscd | 6 | partly: typed, default 1, no 6.2 check (FINDINGS F11) |
| Walls, zones D and E, Table 7.1, ze per Figure 7.4, lack of correlation | 7.2.2 | **yes** (A, B, C side zones no) |
| Roofs (flat, mono-, duo-, hipped, multi-span, vaulted) | 7.2.3–7.2.8 | no |
| Internal pressure cpi | 7.2.9 | no |
| Friction | 7.5 | no |
| Asymmetric and torsional loading (Figure 7.1) | 7.1.2 | no |
| Canopies, free walls, structural members, lattices | 7.3–7.13 | no |
| Dynamic response, vortex shedding | 6.3, Annex E | no |
| Bridges | 8 | no |

**NDPs (foreword):** 1.5(2); 4.1(1); 4.2(1)P Note 2; 4.2(2)P Notes 1, 2, 3, 5; 4.3.1(1) Notes 1, 2; 4.3.2(1); 4.3.2(2); 4.3.3(1); 4.3.4(1); 4.3.5(1); 4.4(1) Note 2; 4.5(1) Notes 1, 2; 5.3(5); 6.1(1); 6.3.1(1) Note 3; 6.3.2(1); 7.1.2(2); 7.1.3(1); 7.2.1(1) Note 2; 7.2.2(1); 7.2.2(2) Note 1; 7.2.3(2); 7.2.3(4); 7.2.4(1); 7.2.4(3); 7.2.5(1); 7.2.5(3); 7.2.6(1); 7.2.6(3); 7.2.7; 7.2.8(1); 7.2.9(2); 7.2.10(3) Notes 1, 2; 7.3(6); 7.4.1(1); 7.4.3(2); 7.6(1) Note 1; 7.7(1) Note 1; 7.8(1); 7.9.2(2); 7.10(1) Note 1; 7.11(1) Note 2; 7.13(1); 7.13(2); Table 7.14; 8.1(1) Notes 1, 2; 8.1(4); 8.1(5); 8.2(1) Note 1; 8.3(1); 8.3.1(2); 8.3.2(1); 8.3.3(1) Note 1; 8.3.4(1); 8.4.2(1); A.2(1); E.1.3.3(1); E.1.5.1(1) Notes 1, 2; E.1.5.1(3); E.1.5.2.6(1) Note 1; and a few more in Annex E (S6).

**UK NA:**
- vb,map from Figure NA.1, with calt = 1 + 0.001A (or the (10/z)^0.2 form);
- directional and seasonal factors (Tables NA.1, NA.2);
- ρ = 1.226 kg/m³;
- sea/country/town terrain by distance;
- ce(z) and ce,T charts or a cr(z) method;
- its own orography rules (S14, S23).

**2G (EN 1991-1-4:2025):**
- climate-change factor fw,cc;
- roughness values in table form;
- the main text keeps general procedures and moves structure-specific coefficients to annexes;
- simple and refined reference-height options (S16).

### 2.5 EN 1991-1-5:2003, Thermal actions

**Subject.** Temperature changes in buildings, bridges and other structures:
- uniform component ΔTu;
- linear gradients ΔTM;
- non-linear components;
- shade air temperatures Tmax and Tmin from national maps, with return-period adjustment;
- surface absorptivity;
- bridge deck types 1–3;
- chimneys, pipelines, silos, tanks and cooling towers.

**Main NDPs** (foreword not re-read): Tmax, Tmin, internal temperatures, bridge-deck ΔT values, and the combination with ψ of EN 1990.

**Stabileo:** no for EN. CIRSOC has a thermal role; the EN family binds `thermal: null`. The EN ψ row exists but is unused.

### 2.6 EN 1991-1-6:2005, Actions during execution

**Subject.** Construction loads (personnel, storage, temporary works, equipment), reduced return periods for climatic actions during execution (by duration), accidental execution actions, and the seismic action during execution.

**Main NDPs** (foreword not re-read): return periods by duration, and construction loads qca–qcf.

**Stabileo:** no.

### 2.7 EN 1991-1-7:2006 (+A1:2014), Accidental actions

**Subject.** Identified accidental actions:
- impact from road vehicles, forklifts, trains, ships and helicopters;
- internal explosions (gas, dust);
- strategies for unidentified actions;
- robustness through consequence classes CC1, CC2a/b and CC3, with tying, notional removal and key elements of 20–34 kN/m² (Annex A);
- risk assessment (Annex B).

**Main NDPs:** impact forces, and the pressure values for key elements and explosions.

**Stabileo:** no.

### 2.8 EN 1991-2:2003, Traffic loads on bridges

**Subject.**
- road bridges: Load Models LM1–LM4 and fatigue models FLM1–5;
- footbridges: crowd 5 kN/m², service vehicle, dynamic;
- railway bridges: LM71, SW/0, SW/2, HSLM, dynamic factors Φ;
- horizontal forces (braking, centrifugal, nosing);
- groups of loads.

**Main NDPs:** adjustment factors αQ, αq, α, and the classification of lines.

**Stabileo:** no.

### 2.9 EN 1991-3:2006, Actions induced by cranes and machinery

**Subject.** Overhead travelling cranes (dynamic factors φ1–φ7, skewing, buffer forces, fatigue classes S0–S9) and machinery (rotating machines, dynamic forces).

**Main NDPs:** dynamic factors and partial factors for crane actions.

**Stabileo:** no.

### 2.10 EN 1991-4:2006, Silos and tanks

**Subject.**
- filling and discharge pressures in silos, by Action Assessment Class 1–3 and slenderness, with patch loads, eccentric discharge and hopper loads;
- properties of particulate solids (Annex E);
- liquid pressures in tanks.

**Main NDPs:** solid properties, the Action Assessment Class limits, and the patch load factor.

**Stabileo:** no.

---

## 3. EN 1998, Design of structures for earthquake resistance

### 3.1 EN 1998-1:2004 (+A1:2013), General rules, seismic actions and rules for buildings

**Subject.**
- performance requirements: no-collapse at TNCR = 475 years (10% in 50 years) and damage limitation at TDLR = 95 years;
- ground types A–E, S1 and S2 (Table 3.1);
- seismic action: zones with agR, importance factor γI, elastic spectra Type 1 and Type 2 (horizontal and vertical), design spectrum with behaviour factor q, displacement spectrum, time-history representation;
- mass combination (3.17), with ψE = φ·ψ2;
- building design: regularity in plan and elevation, structural types, q factors (Sections 5–9 by material), ductility classes DCL, DCM and DCH;
- analysis: lateral force method, modal response spectrum, pushover (N2, Annex B), time-history;
- accidental torsion e = ±0.05L;
- combination of components (SRSS or 100/30);
- vertical component;
- displacements ds = qd·de;
- damage limitation drift (dr·ν ≤ 0.005h, 0.0075h or 0.010h);
- second-order sensitivity θ (0.1–0.2);
- secondary elements;
- capacity design and detailing for RC (5), steel (6), composite (7), timber (8) and masonry (9);
- base isolation (10).

**Inputs.**
- site agR (national map) or a project study;
- ground type;
- spectrum type (Ms > 5.5 → Type 1);
- importance class;
- structural system and ductility class (for q);
- regularity;
- storey masses and heights;
- fundamental period;
- categories of use (for ψE).

**Outputs / procedures.**

| Item | Clause | Stabileo |
|---|---|---|
| Ground types, Tables 3.2/3.3 spectra | 3.1.2, 3.2.2.2 | **yes** (A–E; S1/S2 no) |
| Vertical spectrum (Table 3.4) | 3.2.2.3 | partly: plateau of the design spectrum, used as kv on G |
| Design spectrum with q and β | 3.2.2.5 | **yes** (q typed by the user) |
| Low and very low seismicity thresholds | 3.2.1(4)–(5) | no |
| Masses, ψE = φ·ψ2 | 3.2.4, 4.2.4 | **yes** (φ correlated/independent typed) |
| Importance γI | 4.2.5 | **yes** |
| Regularity criteria | 4.2.3 | no (assumed, and stated) |
| Behaviour factor q by system, kw, αu/α1 | 5.2.2.2, 6.3, 7.3 … | no (typed) |
| Lateral force method: T1 limit, λ, distribution | 4.3.3.2 | **yes** |
| T1 = Ct·H^3/4 (Ct for frames) | 4.3.3.2.2(3) | **yes** (wall Ct of eq. 4.7 no) |
| Modal response spectrum analysis | 4.3.3.3 | not in the EN load generator |
| Pushover / N2 (Annex B), time-history | 4.3.3.4 | no |
| Accidental torsion as storey moments | 4.3.2, 4.3.3.3.3 | **yes** |
| δ = 1 + 0.6x/Le alternative | 4.3.3.2.4 | no |
| Combination of components, 0.30 | 4.3.3.5.1(3) | **yes** |
| Vertical component above avg > 0.25 g | 4.3.3.5.2 | **yes**, on the whole structure (wider than required) |
| Displacements, drift limits, θ | 4.3.4, 4.4.2.2, 4.4.3.2 | no |
| Material sections 5–9: detailing and capacity design | 5–9 | no (outside loads) |
| Base isolation | 10 | no |

**NDPs (foreword, buildings part):**
- Annexes A and B status: 1.1.2(7);
- performance and site: 2.1(1)P (TNCR and TDLR); 3.1.1(4); 3.1.2(1); 3.2.1(1), (2), (3) (zones and agR); 3.2.1(4), (5) (low and very low seismicity);
- spectra: 3.2.2.1(4) and 3.2.2.2(1)P (S, TB, TC, TD); 3.2.2.3(1)P (vertical); 3.2.2.5(4)P (β);
- buildings and analysis: 4.2.3.2(8); 4.2.4(2)P (φ); 4.2.5(5)P (γI); 4.3.3.1(4); 4.3.3.1(8); 4.4.2.5(2); 4.4.3.2(2) (ν);
- concrete: 5.2.1(5); 5.2.2.2(10); 5.2.4(1), (3); 5.4.3.5.2(1); 5.8.2(3)–(5); 5.11.1.3.2(3); 5.11.1.4; 5.11.1.5(2); 5.11.3.4(7)e;
- steel and composite: 6.1.2(1); 6.1.3(1); 6.2(3); 6.2(7); 6.5.5(7); 6.7.4(2); 7.1.2(1); 7.1.3(1), (3), (4); 7.7.2(4);
- timber and masonry: 8.3(1); 9.2.1(1) and further masonry clauses;
- base isolation: 10.3(2) (S7).

**UK NA:**
- TNCR = 2500 years where no project-specific assessment exists;
- PD 6698 gives further guidance;
- in practice, ordinary UK buildings need no seismic design (S10).

**2G (EN 1998-1-1:2024 general rules and seismic action; EN 1998-1-2 buildings).** This description comes from published summaries; the text is paid and was not read:
- the seismic action is defined through the plateau spectral acceleration Sα and the 1-second value Sβ, with site amplification factors;
- performance levels and consequence classes replace importance classes;
- ductility classes DC1–DC3.

### 3.2 EN 1998-2:2005, Bridges

**Subject.**
- seismic design of bridges: conceptual design, spatial variability of ground motion;
- q values for piers;
- capacity design;
- bearings and seismic links, minimum overlap lengths;
- isolation.

**Main NDPs:** q values, overlap lengths, and the spatial variability parameters.

**Stabileo:** no.

### 3.3 EN 1998-3:2005, Assessment and retrofitting of buildings

**Subject.**
- limit states NC, SD and DL with their return periods;
- knowledge levels KL1–KL3 with confidence factors CF;
- assessment by q-factor or non-linear methods;
- member capacities (chord rotation, shear) for RC, steel and masonry;
- retrofit design.

**Main NDPs:** return periods per limit state and the CF values.

**Stabileo:** no.

### 3.4 EN 1998-4:2006, Silos, tanks and pipelines

**Subject.** Seismic action on silos (granular mass), tanks (impulsive and convective hydrodynamic pressures, sloshing), and above-ground and buried pipelines.

**Main NDPs:** reliability factors and damping values.

**Stabileo:** no.

### 3.5 EN 1998-5:2004, Foundations, retaining structures and geotechnical aspects

**Subject.**
- site stability (faults, slopes, liquefaction, settlement);
- foundation design under seismic action;
- soil–structure interaction;
- seismic earth pressures on retaining structures (Mononobe–Okabe pseudo-static, Annex E), with kh and kv.

**Main NDPs:** partial factors for soil properties and the liquefaction criteria.

**Stabileo:** no.

### 3.6 EN 1998-6:2005, Towers, masts and chimneys

**Subject.** Seismic design of tall slender structures: modal analysis with several modes, q values, rotational components, masonry chimneys, guyed masts.

**Main NDPs:** q values and guy damping.

**Stabileo:** no.

---

## 4. Summary of Stabileo coverage

| Part | Stabileo |
|---|---|
| EN 1990 (buildings, STR/GEO set B, seismic, SLS) | partly: EQU, accidental, 6.10 single expression, KFI missing |
| EN 1991-1-1 | partly: A–E1 and H, partitions, αA, αn; F, G, E2, I/K, barriers missing |
| EN 1991-1-2 | no |
| EN 1991-1-3 | partly: mono- and duopitch only; UK NA partly (sk yes; Ce, drift case and Ct wrong for the UK) |
| EN 1991-1-4 | partly: walls D/E net force per level only; UK NA profile not implemented |
| EN 1991-1-5 | no (EN thermal role unbound) |
| EN 1991-1-6 / -1-7 / -2 / -3 / -4 | no |
| EN 1998-1 | partly: spectra, lateral force method, masses, torsion, components, vertical; q, regularity, drift and θ not implemented |
| EN 1998-2 to -6 | no |

**Order of the gaps a contributor would close first, because they change everyday building loads:**
1. roof wind pressures and cpi (EN 1991-1-4 §7.2.3–7.2.9);
2. multi-span and abutting-roof snow, and drift at obstructions (EN 1991-1-3 §5.3.4, 5.3.6, 6.2);
3. EN 1998-1 q by system and the drift check;
4. EN 1991-1-5 thermal;
5. the EN 1990 accidental combination and EN 1991-1-7.
