# AUDIT: reinforced concrete design to EN 1992-1-1 (recommended values) and the UK National Annex, as Stabileo implements it

Repository audited (read only): `stabileo-code-audit`. Date: 29 Nov 2026. One reading by a Claude agent; no build, test or git command was run.

Files read in full: `web/src/lib/code-profiles/profiles/rc/en-1992-1-1.json`, `bs-en-1992-1-1.json`, `code-profiles/adapters/ec2.ts`, `code-profiles/formulas.ts`, `code-profiles/registry.ts`, `engine/design/eurocode/ec2-params.ts`, `ec2-beam.ts`, `ec2-column.ts`, `ec2-member.ts`, `ec2-provided.ts`, `engine/design/other-codes/concrete-codes.ts` (EC2 part), `engine/design/foreign/matrix.ts` (EC2 rows), `store/foreign-design.ts` (creep and sway part), `rc-sheets/ec2/*.ts` (basis, index, beam-row, beam-section, beam-checks, beam-line, beam-report, column-row, slab-row, wall-row, punching-row), `rc-sheets/concrete-classes.ts`, `rc-sheets/deflection.ts` (EC2 part), `rc-sheets/column-ties.ts` and `rc-sheets/wall-detail.ts` (EC2 branches), `rc-sheets/beam-line.ts` (the generic curtailment and support rules that the EC2 sheets call), `engine/advanced-analyses.ts` (EC2 creep and shrinkage), `data/non-metal-grades.ts` (EN concrete grades), and the Rust files `engine/src/postprocess/ec2_check.rs`, `engine/src/solver/creep_shrinkage.rs`, `engine/src/solver/prestress.rs` (EC2-labelled parts). The other hits of the grep (blog posts, i18n strings, 3D helpers) hold no EC2 value.

## How to read the verdicts

- Weights: official text 3; legal repository or university 2; handbook, official commentary or worked example 2; faithful third-party copy 2; third party of unclear provenance 1. A value is **OK** at weight ≥ 6 with at least one official or legal source.
- **UNVERIFIED (match)**: every source read agrees with our value, but the weight is under 6. Not a defect.
- **UNVERIFIED**: not confirmed, or the rule is a Stabileo choice that the code neither states nor forbids.
- **MISMATCH**: the code says something else (including a rule borrowed from another code under an EC2 label).
- **OUTDATED EDITION**: right for the edition cited, but a later amendment or edition changes it.

Source ids (full list in section 5):

| Id | Source | Kind (weight) |
|---|---|---|
| E1 | EN 1992-1-1:2004 incl. corrigenda Jan 2008 and Nov 2010 (Public.Resource.Org copy) | legal (2) |
| E2 | DIN EN 1992-1-1:2011-01 (German text of EN 1992-1-1:2004 + AC:2010, with the CEN notes and recommended values), reproduced in Nds. MBl. Nr. 37 g/2012 | official (3) |
| E3 | DIN EN 1992-1-1/NA:2011-01, German National Annex, same gazette | official (3) |
| U1 | NA to BS EN 1992-1-1:2004 incorporating National Amendment No. 1 (BSI 2009), Public.Resource.Org copy. Table NA.1 restates the CEN recommendation next to each UK decision, so it also confirms the recommended values | legal (2) |
| W1 | JRC Report EUR 26566 EN (2014), *Eurocode 2: Background & Applications, Design of concrete buildings, Worked examples* (law.resource.org) | worked example (2) |
| J1 | JRC/CEN TC250 workshop *The Second Generation Eurocodes: EN 1992* (Pérez Caldentey, June 2025) | official commentary (2) |
| D1 | DS/EN 1992-1-1 DK NA:2024 (Bygningsreglementet) | official (3) |
| T1 | The Concrete Centre, EC2 webinar course, Lecture 1 (2017) | handbook (2) |
| T2 | The Concrete Centre, web page *Punching shear* (Eurocode 2) | handbook (2) |
| T3 | The Concrete Centre, *How to design concrete structures using Eurocode 2* (Beams, Columns), seen only through third-party uploads and search excerpts | thirdParty (1) |
| X1 | eurocodeapplied.com, punching shear (NDP lists, kmax, AC:2010 change) | thirdParty (1) |
| X2 | BSI / resellers' catalogue entries for NA+A2:2014 and for the NA to BS EN 1992-1-1:2023 | thirdParty (1) |
| X3 | Tekla Structural Designer help, second order effects in EC2 columns | thirdParty (1) |
| C1 | CIRSOC 201-2025 text in the repo (`docs/codes/CIRSOC/markdown/cirsoc-201-2025`), the SI mirror of ACI 318-19, used only for RELATIONS | official (3) |

A note on the UK NA edition: the only free legal copy (U1) is the 2005 NA with Amendment 1 (Dec 2009), which still states the pre-AC:2010 recommendation vRd,max = 0,5·ν·fcd. The NA in force for first-generation design is NA+A2:2014 to BS EN 1992-1-1:2004+A1:2014 (paid; X2 says it changed punching and ductility values). A UK NA to BS EN 1992-1-1:2023 is listed by BSI as effective 31 March 2026 (X2, not read). UK rows below are therefore checked against the 2009 text.

---

## 1. AUDIT

### A. Profiles, adapter and formula catalog

| # | file:line | What | Ours | Code clause | Sources (kind, weight) | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| A1 | en-1992-1-1.json:7 | Edition cited | 2004 (sources list "EN 1992-1-1, 2004") | EN 1992-1-1:2004 + AC:2008 + AC:2010 + A1:2014 | E1 (incl. AC 2010), X1 (A1:2014 adds kmax to 6.4.5(1)), X2 | 4 | OUTDATED EDITION | Values follow AC:2010 (0,4·ν·fcd), but A1:2014 is not reflected (kmax, see G13). Say "2004+AC:2010" or adopt A1. |
| A2 | en-1992-1-1.json:18 | Es | 200 000 MPa | 3.2.7(4) | E1, E2, W1 (εyd = 435/200) | 7 | OK | Not an NDP. |
| A3 | en-1992-1-1.json:23 | γc | 1,5 | 2.4.2.4(1), Table 2.1N | E1, E2, U1 (restates), W1 | 9 | OK | DK uses 1,45·γ0·γ3 (D1). |
| A4 | en-1992-1-1.json:24 | γs | 1,15 | Table 2.1N | E1, E2, U1, W1 | 9 | OK | DK 1,20·γ0·γ3. |
| A5 | en-1992-1-1.json:25 | αcc | 1,0 | 3.1.6(1)P Note | E1, E2, U1 (restates 1,0), X1 | 8 | OK | Range 0,8–1,0 allowed. |
| A6 | en-1992-1-1.json:26 | αcc for shear | 1,0 | 3.1.6(1)P | E1, E2, U1 | 7 | OK | The EN has one αcc; the split is a UK construct. Harmless with 1,0. |
| A7 | en-1992-1-1.json:27 | αct | 1,0 | 3.1.6(2)P | E1, E2, U1 | 7 | OK | DE 0,85 (1,0 for bond), E3. |
| A8 | en-1992-1-1.json:30 | Beam As,min | max(0,26·fctm/fyk; 0,0013)·bt·d | 9.2.1.1(1), (9.1N) | E1, E2, U1, W1 | 9 | OK | DE replaces (9.1N) by a cracking-moment rule (E3). |
| A9 | en-1992-1-1.json:31 | Beam As,max | 0,04·Ac | 9.2.1.1(3) | E1, E2, U1, W1 | 9 | OK | Applies to tension or compression steel, outside laps. |
| A10 | en-1992-1-1.json:39 | xu/d limit, fck ≤ 50 | 0,45 | 5.5(4) with δ = 1: (1 − k1)/k2, k1 = 0,44, k2 = 1,25·(0,6 + 0,0014/εcu2) | E1, E2, U1 (restates k1–k4), W1 (x = 0,45·d balanced) | 9 | OK | Exact value 0,448; 0,45 rounds up 0,4 %. 5.5(4) is a redistribution rule; using it at δ = 1 as a ductility limit is a Stabileo choice (common in practice, T3). |
| A11 | en-1992-1-1.json:39 | xu/d limit, fck > 50 | 0,32 | 5.5(4): (1 − k3)/k4, k3 = 0,54 | E1, E2, U1 | 7 | OK | 0,32 is the C90/105 value (0,323); C55 would allow 0,351. Conservative between. |
| A12 | en-1992-1-1.json:41 | ρw,min | 0,08·√fck/fyk | 9.2.2(5), (9.5N) | E1, E2, U1, W1 | 9 | OK | DE 0,16·fctm/fyk (E3); DK 0,063·√fck/fyk (D1). |
| A13 | en-1992-1-1.json:42 | sl,max | 0,75·d | 9.2.2(6), (9.6N), α = 90° | E1, E2, U1, W1 | 9 | OK | DE replaces it by Table NA.9.1 (E3). |
| A14 | en-1992-1-1.json:46 | CRd,c | 0,18 (÷γc in the adapter) | 6.2.2(1) | E1, E2, U1, W1 | 9 | OK | DE 0,15/γc (E3). |
| A15 | en-1992-1-1.json:46 | k1 (σcp) | 0,15 | 6.2.2(1) | E1, E2, U1 | 7 | OK | DE 0,12. For punching the EN recommends k1 = 0,1 (6.4.4(1)); the sheets ignore σcp in punching (safe side). |
| A16 | en-1992-1-1.json:46 | vmin coefficient | 0,035·k^1,5·fck^0,5 | 6.2.2(1), (6.3N) | E1, E2, U1, W1 | 9 | OK | DE 0,0525/γc (d ≤ 600 mm); DK 0,051/γc. |
| A17 | en-1992-1-1.json:46 | cotθ range | 1 to 2,5 | 6.2.3(2), (6.7N) | E1, E2, U1, W1 | 9 | OK | UK: 1,25 with external axial tension (see G-UK3). |
| A18 | en-1992-1-1.json:46 | ν1 factor | 1 → ν1 = ν = 0,6·(1 − fck/250) | 6.2.3(3) Note 1, (6.6N) | E1, E2, U1, W1 | 9 | OK | Note 2 (ν1 = 0,6 when fywd < 0,8·fyk) not used: safe side. |
| A19 | en-1992-1-1.json:50 | vRd,max punching | 0,4·ν·fcd | 6.4.5(3) Note (AC:2010) | E1, E2, W1, X1 | 8 | OK | U1 still prints the pre-2010 recommendation 0,5·ν·fcd. |
| A20 | en-1992-1-1.json:53 | Column As,min | max(0,10·NEd/fyd; 0,002·Ac) | 9.5.2(2), (9.12N) | E1, E2, U1, W1 | 9 | OK | DE 0,15·NEd/fyd. |
| A21 | en-1992-1-1.json:54 | Column As,max | 0,04·Ac | 9.5.2(3) | E1, E2, U1 | 7 | OK | 0,08·Ac at laps is not modelled (a lap zone is not checked). |
| A22 | en-1992-1-1.json:55 | φmin column bars | 8 mm | 9.5.2(1) | E1, E2, U1, T1 | 9 | OK | |
| A23 | en-1992-1-1.json:56 | λlim coefficient | 20 (λlim = 20·A·B·C/√n) | 5.8.3.1(1), (5.13N) | E1, E2, U1, W1 | 9 | OK | DE: 25 or 16/√n (E3). |
| A24 | bs-en-1992-1-1.json:8 | UK NA edition | "2004 + NA 2005" | NA to BS EN 1992-1-1 | U1 (2005 + Amd 1 2009), X2 (NA+A2:2014; NA to BS EN 1992-1-1:2023 effective 2026) | 3 | OUTDATED EDITION | Cite NA+A2:2014; plan for the 2023 NA. |
| A25 | bs-en-1992-1-1.json:18 | UK αcc (flexure, axial) | 0,85 | NA 3.1.6(1)P | U1, T3 | 3 | UNVERIFIED (match) | Only one legal source; current NA paid. |
| A26 | bs-en-1992-1-1.json:19 | UK αcc (shear) | 1,0 | NA 3.1.6(1)P ("1,0 for other phenomena") | U1 | 2 | UNVERIFIED (match) | |
| A27 | bs-en-1992-1-1.json:29 | UK xu/d, fck ≤ 50 | 0,60 | NA 5.5(4): k1 = 0,4, k2 = 0,6 + 0,0014/εcu2 | U1, T3 (K' = 0,208 at δ = 1) | 3 | UNVERIFIED (match) | U1 restricts these k values to fyk ≤ 500 MPa; not enforced. T3: UK practice often limits K' to 0,168 (xu/d 0,45). |
| A28 | bs-en-1992-1-1.json:29 | UK xu/d, fck > 50 | 0,52 | NA 5.5(4), k3 = 0,4 | U1 | 2 | UNVERIFIED (match) | Exact at C90: 0,527. |
| A29 | bs-en-1992-1-1.json:33 | UK vRd,max punching | 0,5·ν·fcd | NA 6.4.5(3) | U1 | 2 | UNVERIFIED (match) | The same NA row adds vEd ≤ 2·vRd,c at u1: not modelled (finding F3). |
| A30 | bs-en-1992-1-1.json:36 | UK φmin column bars | 12 mm | NA 9.5.2(1) | U1, T1 | 4 | UNVERIFIED (match) | |
| A31 | bs-en-1992-1-1.json (absent) | UK NDPs that equal the recommendation (γ, CRd,c, vmin, k1, ν, cotθ, ρw,min, sl,max, st,max, As,min/max, λlim, β, 9.3.1.1(3), 9.5.3(3) ≤ C50/60, 9.6) | inherited | NA Table NA.1 "use the recommended value" | U1 | 2 | UNVERIFIED (match) | Inheritance is correct for every row read. |
| A32 | adapters/ec2.ts:14 | CRd,c ÷ γc | crdc = 0,18/γc | 6.2.2(1) | E1 | 2 | OK (logic) | Pure plumbing; matches the catalog expression. |
| A33 | formulas.ts:8-16 | Formula catalog (variableStrut, tensileRatio, sqrtFc, axialOrArea, limitABC, punching.vmax) | expressions as in A8–A23 | as above | E1, E2 | 5 | OK (logic) | Expressions transcribe the EN forms faithfully. `punching.vmax` has no slot for kmax or the UK 2·vRd,c cap. |

### B. Materials and section model

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| B1 | ec2-params.ts:55 | fcm | fck + 8 | Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| B2 | ec2-params.ts:56 | fctm | 0,30·fck^(2/3) (≤ C50); 2,12·ln(1 + fcm/10) | Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| B3 | ec2-params.ts:57; concrete-classes.ts:31; non-metal-grades.ts:100 | Ecm | 22 000·(fcm/10)^0,3 | Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| B4 | ec2-params.ts:59-60 | λ, η of the block | 0,8 / 1,0; 0,8 − (fck − 50)/400; 1 − (fck − 50)/200 | 3.1.7(3), (3.19)–(3.22) | E1, E2, W1 (0,8·x) | 7 | OK | The 10 % cut of η·fcd when the compression width narrows towards the fibre (3.1.7(3) Note) is never applied; no shape in the sheets triggers it except T-beams with the web in compression (hogging), where width does not narrow towards the fibre. |
| B5 | ec2-params.ts:61-62 | εcu3, εc3 | 3,5 ‰, 1,75 ‰; 2,6 + 35·[(90 − fck)/100]^4; 1,75 + 0,55·(fck − 50)/40 | Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| B6 | basis.ts:21 | εc2 | 2,0 ‰; 2,0 + 0,085·(fck − 50)^0,53 | Table 3.1 | E1 | 2 | UNVERIFIED (match) | |
| B7 | basis.ts:22 | fctk,0,05 for fctd, capped at C60 | 0,7·fctm(min(fck; 60)) | 3.1.6(2)P, 8.4.2(2) | E1, E2 | 5 | UNVERIFIED (match) | The C60/75 cap is a bond rule (8.4.2(2)); the sheets also use it for TRd,c: safe side. |
| B8 | basis.ts:42-45 | Strain field, x > h | pivot at (1 − εc2/εcu3)·h with εc2 | 6.1(5), Figure 6.1 | E1 (figure rendered) | 2 | UNVERIFIED | Figure 6.1 allows (1 − εc2/εcu2)·h, or (1 − εc3/εcu3)·h with the bilinear law. With the rectangular block, εc2 is a defensible choice; the field is continuous at x = h. |
| B9 | ec2-column.ts:45 | Strain field, x > h (column engine) | pivot at 3h/7 with strain εc3 | Figure 6.1: with εc3 the pivot is at (1 − εc3/εcu3)·h = h/2 | E1 (figure rendered), E2 | 5 | MISMATCH | Mixes the εc2 geometry with the εc3 strain: at x = h the top strain drops from 3,5 ‰ to 3,06 ‰, so N(x) jumps down. Mostly conservative; see F8. |
| B10 | basis.ts:46-58 | Displaced concrete under compression bars | subtracted when the bar is inside the block | 6.1(2) (equilibrium) | E1 | 2 | OK (logic) | Correct mechanics. |
| B11 | ec2-column.ts:46; basis.ts:52 | Steel law | elastic–perfectly plastic at fyd | 3.2.7(2) b | E1, E2 | 5 | UNVERIFIED (match) | Allowed alternative; no strain limit needed. |
| B12 | concrete-classes.ts:11 | Concrete classes | C12/15 … C90/105 (14 classes) | Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| B13 | non-metal-grades.ts:123 | Unit weight of RC | 25 kN/m³ | EN 1991-1-1 Table A.1 | (eu-loads audit) | – | UNVERIFIED | Out of this family; noted only. |

### C. Beam design engine (`ec2-beam.ts`, `ec2-member.ts` beam part, `basis.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | ec2-beam.ts:56-66 | Flexure, singly reinforced | η·fcd·b·λx·(d − λx/2) = M | 6.1, 3.1.7(3) | E1, E2, W1 | 7 | OK | |
| C2 | ec2-beam.ts:65 | Lever arm cap | z ≤ 0,95·d | not in EN (practice) | T3 | 1 | UNVERIFIED | Conservative practice (TCC). |
| C3 | ec2-beam.ts:69-73; basis.ts:87-90 | Compression steel at x = xu,lim | fsc = min(fyd; Es·εcu3·(xlim − d2)/xlim) | 6.1(2) | E1, E2 | 5 | UNVERIFIED (match) | |
| C4 | ec2-beam.ts:6-7 (doc) | Doc of the xu/d limit | "0,35 above C50" | profile holds 0,32 | – | – | MISMATCH (doc) | Comment stale; value used is the profile's 0,32. |
| C5 | ec2-beam.ts:90 | k | 1 + √(200/d) ≤ 2,0 | 6.2.2(1) | E1, E2, W1 | 7 | OK | |
| C6 | ec2-beam.ts:91 | ρl cap | ≤ 0,02 | 6.2.2(1) | E1, E2, W1 | 7 | OK | |
| C7 | ec2-beam.ts:93 | σcp | NEd/Ac < 0,2·fcd, tension negative | 6.2.2(1) | E1, E2 | 5 | UNVERIFIED (match) | |
| C8 | ec2-beam.ts:94 | VRd,c | [max(CRd,c·k·(100ρl·fck)^1/3; vmin) + k1·σcp]·bw·d | 6.2.2(1), (6.2a,b) | E1, E2, W1 | 7 | OK | |
| C9 | ec2-beam.ts:95 | z for shear | 0,9·d | 6.2.3(1) | E1, E2, W1 | 7 | OK | |
| C10 | ec2-beam.ts:96 | VRd,max | αcw·bw·z·ν1·fcd/(cotθ + tanθ), αcw = 1 | 6.2.3(3), (6.9), Note 3 | E1, E2, W1 | 7 | OK | fcd with αcc for shear (UK 1,0). |
| C11 | ec2-beam.ts:99-109 | Strut search and links | flattest cotθ with VRd,max ≥ VEd; Asw/s = VEd/(z·fywd·cotθ) | 6.2.3(3), (6.8) | E1, E2, W1 | 7 | OK | For UK members in axial tension cotθ must be 1,25 (F7). |
| C12 | ec2-beam.ts:97 | Minimum links | ρw,min·bw everywhere in beams | 9.2.2(5) | E1, E2, U1 | 7 | OK | |
| C13 | ec2-beam.ts:144 | As,min with bt = b | as A8 | 9.2.1.1(1) | E1 | 2 | OK (logic) | |
| C14 | ec2-member.ts:80-81 | Axial force left out of beam flexure | compression ≤ 0,1·fcd·Ac, tension ≤ 0,01·fcd·Ac, else "not verified" | not in EN | – | 0 | UNVERIFIED | A disclosed Stabileo screen; safe side for compression below the balanced point. |
| C15 | ec2-beam.ts:120; ec2-member.ts:258 | Column link spacing | min(20·φ; min(b, h); 400 mm) | 9.5.3(3) | E1, E2, U1, W1 | 9 | OK | The 0,6 reduction of 9.5.3(4) is not applied in the member design (it is in the sheets, D17). |

### D. Columns (`ec2-column.ts`, `ec2-member.ts` column part, `rc-sheets/ec2/column-row.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| D1 | ec2-column.ts:151 | Imperfection | ei = l0/400 | 5.2(7), 5.2(9) | E1, E2, W1 | 7 | OK | Also used for unbraced members, where θi·l0/2 with αh ≤ 1 gives ≤ l0/400: safe side. |
| D2 | ec2-column.ts:151 | Minimum eccentricity | e0 = max(h/30; 20 mm) | 6.1(4) | E1, E2 | 5 | UNVERIFIED (match) | |
| D3 | ec2-column.ts:153-154 | rm with imperfection in both end moments | rm = M01/M02 | 5.8.3.1(1); 5.8.8.2(1) | E1, E2, T3 | 6 | OK | TCC practice. Transverse load → rm = 1, as the note asks. |
| D4 | ec2-column.ts:156 | Slenderness | λ = l0/(h/√12) | 5.8.3.2(1) | E1, E2 | 5 | UNVERIFIED (match) | |
| D5 | ec2-column.ts:157 | A, B, C | A = 1/(1 + 0,2·φef); B = 1,1; C = 1,7 − rm braced, 0,7 unbraced | 5.8.3.1(1) | E1, E2, U1, W1 | 9 | OK | |
| D6 | ec2-column.ts:163 | Kr | (nu − n)/(nu − 0,4) ≤ 1, nu = 1 + ω | 5.8.8.3(3) | E1, E2, W1 | 7 | OK | |
| D7 | ec2-column.ts:164 | Kφ | 1 + β·φef ≥ 1, β = 0,35 + fck/200 − λ/150 | 5.8.8.3(4) | E1, E2, W1 | 7 | OK | |
| D8 | ec2-column.ts:165 | 1/r0 | εyd/(0,45·d), d = h − d2 | 5.8.8.3(1), (2) | E1, E2 | 5 | MISMATCH (minor) | With bars along the faces parallel to bending (the sheets pass `bars`), 5.8.8.3(2) asks d = h/2 + is. h − d2 overstates d by about 5–10 %, so curvature is understated (F10). |
| D9 | ec2-column.ts:165; wall-row.ts:41 | Curvature distribution factor | c = 10 always | 5.8.8.2(4): 10 normally, "a lower value should be considered" (8 lower limit) for constant first-order moment | E1, E2 | 5 | MISMATCH (minor) | M2 up to 25 % low for equal end moments (F9). |
| D10 | ec2-column.ts:169-171 | MEd, braced | max(M02; M0e + M2; M01 + M2/2; NEd·e0), M0e = 0,6·M02 + 0,4·M01 ≥ 0,4·M02 | 5.8.8.2(1), (2); 6.1(4) | E1, E2, W1 (5.8.8.2(2)), T3 (M01 + 0,5·M2), X3 | 8 | OK | The M01 + M2/2 term is TCC/PD 6687 practice, not EN text; conservative. |
| D11 | ec2-column.ts:170 | MEd, unbraced | M02 + M2 | 5.8.8.2 | E1, E2 | 5 | UNVERIFIED (match) | |
| D12 | ec2-column.ts:198 | Separate checks allowed | λy/λz ≤ 2 and ≥ 0,5, and one relative eccentricity ≤ 0,2 of the other | 5.8.9(3), (5.38a,b) | E1, E2 | 5 | UNVERIFIED (match) | Pairing of e with the depth in the same plane is right. |
| D13 | ec2-column.ts:179-184 | Exponent a | 1 at NEd/NRd ≤ 0,1; 1,5 at 0,7; 2 at 1,0; linear | 5.8.9(4), (5.39) | E1, E2 | 5 | UNVERIFIED (match) | |
| D14 | ec2-column.ts:201 | NRd | Ac·fcd + As·fyd | 5.8.9(4) | E1, E2 | 5 | UNVERIFIED (match) | |
| D15 | column-row.ts:18-22 | l0 | braced (5.15), unbraced (5.16), k ≥ 0,1 | 5.8.3.2(3) | E1, E2, W1 | 7 | OK | |
| D16 | column-row.ts:19 | k from ψ | k = ψ/2 (beams θ/M = l/(2EI)) | 5.8.3.2(3)–(5) | W1 (θ/M = l/(2EI) for beams, cracking allowed for) | 2 | UNVERIFIED (match) | Matches the JRC worked example. For unbraced frames (double curvature, l/(6EI)) ψ/2 overstates k: safe side. |
| D17 | column-row.ts:30, 33-34 | Ties | φt ≥ max(6; φmax/4); s ≤ 0,6·min(20·φmin; min(b, h); 400) everywhere | 9.5.3(1), (3), (4) | E1, E2, U1, W1 | 9 | OK | The 0,6 factor everywhere is stricter than (4), which asks it only near beams/slabs and laps; column-ties.ts:99-107 draws the zones correctly. |
| D18 | column-row.ts:13, 37 | Restrained bars | no bar > 150 mm from a restrained bar | 9.5.3(6) | E1, E2 | 5 | UNVERIFIED (match) | |
| D19 | column-row.ts:25 | Sway screen | Q = ΣN·Δ/(V·h) > 1/11 → unbraced | 5.8.2(6) (10 % rule) | E1, E2 | 5 | UNVERIFIED | Reasonable reading of 5.8.2(6); not the 5.8.3.3 criterion. Same in foreign-design.ts:193. |
| D20 | column-row.ts:68-71 | φef in the sheets | φ(∞,t0)·NEd,G/NEd with factored dead load | 5.8.4(2): φ(∞,t0)·M0Eqp/M0Ed | E1, E2 | 5 | MISMATCH (minor) | Uses axial instead of moment, factored G instead of G + ψ2·Q. 1,35·G ≥ G + 0,3·Q while Q ≤ 1,17·G, so usually safe; unsafe for heavy imposed load (F14). foreign-design.ts:200-232 does it right. |
| D21 | ec2-params.ts:77-82; column-row.ts:69 | φ(∞,t0) | Annex B with RH 50 %, t0 = 28 d, class N | B.1–B.5, B.8 | E1, E2 | 5 | UNVERIFIED (match) | Formulas match (B.3a/b threshold fcm 35). Assumptions disclosed. |
| D22 | ec2-params.ts:91-96 | ψ2 by case type | imposed 0,3; snow, wind, roof, rain, T, E 0 | EN 1990 Table A1.1 | (eu-loads audit) | – | UNVERIFIED | Categories C/D (0,6), E (0,8) and snow above 1000 m (0,2) not told apart (F14). |
| D23 | ec2-member.ts:262; column-row.ts:103 | Column shear | half the steel as ρl; σcp = NEd/Ac (min compression in the sheets) | 6.2.2(1) | E1 | 2 | OK (logic) | |
| D24 | column-row.ts:111, 190 | φmin | profile value (8 / UK 12) | 9.5.2(1) | as A22, A30 | – | OK | |
| D25 | column-row.ts:182 | Column lap | α6 = 1,5 tension lap | 8.7.3 | E1, E2 | 5 | UNVERIFIED (match) | Conservative for compression laps. |
| D26 | ec2-member.ts (absent) | φmin, tie diameter, 0,6 zones in the member design | not checked | 9.5.2(1), 9.5.3 | – | – | UNVERIFIED | The foreign-design path checks only link area and spacing. |

### E. Torsion (`ec2-member.ts:99-144`, `beam-checks.ts:10-30`, `beam-row.ts:76-94`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| E1 | ec2-member.ts:105; beam-checks.ts:11 | tef | A/u ≥ 2·(edge to bar centre), ≤ min(b, h)/2 | 6.3.2(1) | E1, E2 | 5 | UNVERIFIED (match) | Upper cap is practice (EN caps only hollow sections). |
| E2 | ec2-member.ts:107-108 | TRd,c | 2·Ak·tef·fctd, fctd = αct·0,7·fctm/γc | 6.3.2(5) (τ = fctd), (6.26) | E1, E2 | 5 | UNVERIFIED (match) | |
| E3 | ec2-member.ts:109-110 | TRd,max | 2·ν·αcw·fcd·Ak·tef·sinθ·cosθ, ν = 0,6·(1 − fck/250) | 6.3.2(4), (6.30) | E1, E2 | 5 | UNVERIFIED (match) | |
| E4 | ec2-member.ts:112-115 | Minimum-steel screen | TEd/TRd,c + VEd/VRd,c ≤ 1 | 6.3.2(5), (6.31) | E1, E2 | 5 | UNVERIFIED (match) | |
| E5 | ec2-member.ts:127-128 | Interaction | TEd/TRd,max + VEd/VRd,max ≤ 1, same θ | 6.3.2(2), (4), (6.29) | E1, E2 | 5 | UNVERIFIED (match) | |
| E6 | ec2-member.ts:130-131 | Links and longitudinal steel | Asw/s = T/(2·Ak·fywd·cotθ) per leg; ΣAsl = T·uk·cotθ/(2·Ak·fyd) | 6.3.2(3), (6.28) | E1, E2 | 5 | UNVERIFIED (match) | |
| E7 | beam-row.ts:94; beam-row.ts:156 | Spacing of torsion links / longitudinal bars | ≤ min(0,75d; uk/8; min(b,h)); bars ≤ 350 mm | 9.2.3(3), (4) | E1, E2 | 5 | UNVERIFIED (match) | |
| E8 | beam-row.ts:79 | Compatibility torsion neglected when asked | user switch | 6.3.1(2) | E1, E2 | 5 | UNVERIFIED (match) | |

### F. Beam sheets: detailing, anchorage, curtailment (`beam-row.ts`, `beam-report.ts`, `ec2/beam-line.ts`, generic `rc-sheets/beam-line.ts`, `basis.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| F1 | beam-row.ts:91 | st,max (transverse leg spacing) | min(0,75·d; 600 mm) | 9.2.2(8), (9.8N) | E1, E2, U1 | 7 | OK | |
| F2 | basis.ts:163 | Clear bar spacing | max(φ; dg + 5 mm; 20 mm) | 8.2(2), k1 = 1, k2 = 5 | E1, E2, U1 | 7 | OK | DE k2 = 0 for dg ≤ 16 (E3). |
| F3 | basis.ts:133 | Mandrel | 4φ (φ ≤ 16), 7φ (φ > 16) | 8.3(2), Table 8.1N | E1, E2, U1 (Table NA.6a same) | 7 | OK | |
| F4 | basis.ts:138 | Extensions past bends; link hooks | 5φ past a bend; links 5φ ≥ 50 mm (135°), 10φ ≥ 70 mm (90°) | Figures 8.1, 8.5 | E1 (figures, not text-extractable), E2 | 5 | UNVERIFIED (match) | |
| F5 | basis.ts:116 | fbd | 2,25·η1·η2·fctd; η1 = 1/0,7; η2 = 1 or (132 − φ)/100 | 8.4.2(2) | E1, E2 | 5 | UNVERIFIED (match) | |
| F6 | ec2/beam-line.ts:11 | Good bond | bottom bars, or top bars with h ≤ 250 mm | Figure 8.2 | E1, E2 | 5 | UNVERIFIED (match) | Top bars of h > 600 mm members more than 300 mm below the top would be "good"; not used (safe side). |
| F7 | basis.ts:118 | lb,rqd | (φ/4)·(fyd/fbd) | 8.4.3(2), (8.3) | E1, E2 | 5 | UNVERIFIED (match) | σsd = fyd: safe side. |
| F8 | basis.ts:120-123 | lbd, lb,min (tension) | α·lb,rqd ≥ max(0,3·lb,rqd; 10φ; 100 mm); α1 = 0,7 for hooks with cd > 3φ, α2–α5 = 1 | 8.4.4(1), (8.4), (8.6), Table 8.2 | E1, E2 | 5 | UNVERIFIED (match) | α2, α3, α5 taken as 1: safe side. |
| F9 | basis.ts:125-129 | Lap | l0 = 1,5·lb,rqd ≥ max(0,3·1,5·lb,rqd; 15φ; 200 mm) | 8.7.3, (8.10), (8.11), Table 8.3 | E1, E2 | 5 | UNVERIFIED (match) | α6 = 1,5 always (> 50 % lapped): safe side. |
| F10 | ec2/beam-line.ts:57 | Shift rule | al = z·cotθ/2 = 0,45·d·cotθ | 9.2.1.3(2), (9.2) | E1, E2, W1 | 7 | OK | |
| F11 | rc-sheets/beam-line.ts:549, 569, 577, 610, 628; ec2/beam-line.ts:41 | Cut-off point of curtailed bars | x(MRd,cont = shifted MEd) + max(d; 12·φ), and ≥ face + lbd | 9.2.1.3(3), Figure 9.2: the curtailed bar's force ramps over lbd from its end; the resisting diagram must cover the shifted envelope | E1, E2 | 5 | MISMATCH | max(d; 12·φ) is ACI 318-19 §9.7.3.3. With al already applied, EC2 needs the bar to reach lbd past the point where it stops being needed (or a ramp check). lb,rqd ≈ 36φ (C30, good bond) to 51φ (poor bond). See F1. |
| F12 | rc-sheets/beam-line.ts:575; ec2/beam-line.ts:41 | One third of top steel past the inflection point + max(d; 12φ; ln/16) | applied under EC2 | ACI 318-19 §9.7.3.8.4; no EC2 rule | – | – | MISMATCH (label) | Conservative extra, but printed as an EC2 formula. |
| F13 | rc-sheets/beam-line.ts:316-319 | Bottom steel into supports | max(0,25·As,span; at simple ends max(As/3; 0,75·VEd/fyk)) | 9.2.1.4(1) β2 = 0,25; 9.2.1.4(2) FE = VEd·al/z + NEd | E1, E2, U1 | 7 | MISMATCH | 0,25 is right and 1/3 is stricter, but EC2 also needs As ≥ FE/fyd = 0,575·cotθ·VEd/fyk, i.e. 1,44·VEd/fyk at cotθ = 2,5. 0,75·VEd/fyk (FIUBA rule) is short above cotθ ≈ 1,3 (F5). |
| F14 | beam-row.ts (absent) | Links holding compression bars used in MRd | not checked | 9.2.1.2(3): spacing ≤ 15φ | E1, E2 | 5 | UNVERIFIED | Missing check where As2 > 0 (FINDINGS F13). |
| F15 | beam-row.ts (absent) | Top steel at monolithic end supports | not designed | 9.2.1.2(1): β1 = 0,15 (UK 0,25) of span moment | E1, E2, U1 | 7 | UNVERIFIED | Coverage gap (slabs have the 9.3.1.2(2) reach, G4). |
| F16 | beam-checks.ts:46-53 | Skin reinforcement | h ≥ 1 m: As = 0,5·fctm·b·(h/2)/fyk, spacing from Table 7.3N at σs/2 | 7.3.3(3), 7.3.2(2) with k = 0,5, σs = fyk | E1, E2 | 5 | UNVERIFIED (match) | kc = 1 and Act = b·h/2 are readings, stated in the step. |

### G. Slabs, walls, punching

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| G1 | slab-row.ts:9-12 | Bar spacing | principal 3h ≤ 400 (2h ≤ 250 at peaks); secondary 3,5h ≤ 450 (3h ≤ 400) | 9.3.1.1(3) | E1, E2, U1 | 7 | OK | DE: 150–250 mm by thickness (E3). |
| G2 | slab-row.ts:40-42 | Slab minimum steel | principal 9.2.1.1(1); secondary ≥ 20 % | 9.3.1.1(1), (2) | E1, E2, U1 | 7 | OK | |
| G3 | slab-row.ts:29 | No crack check for h ≤ 200 mm | yes | 7.3.3(1) | E1, E2 | 5 | UNVERIFIED (match) | |
| G4 | ec2/index.ts:15-18 | Top-bar reach | 0,2–0,3·span | 9.3.1.2(2) (≥ 0,2·span) | E1, E2 | 5 | UNVERIFIED (match) | The 25 % / 15 % moment of 9.3.1.2(2) was not traced in the plan code. |
| G5 | slab-row.ts:84 | Slab shear | VRd,c with bw = 1 m | 6.2.2(1) | E1 | 2 | OK (logic) | |
| G6 | wall-row.ts:78 | Wall vertical steel | ≥ 0,002·Ac | 9.6.2(1) | E1, E2, U1 | 7 | OK | DE 0,15·NEd/fyd ≥ 0,0015·Ac (E3). |
| G7 | wall-row.ts:125 | Wall vertical max | 0,04·Ac | 9.6.2(1) | E1, E2, U1 | 7 | OK | |
| G8 | wall-row.ts:78 | Wall horizontal steel | ≥ max(0,25·ρv; 0,001) | 9.6.3(1) | E1, E2, U1 | 7 | OK | |
| G9 | wall-row.ts:80 | Wall spacing | vertical ≤ min(3t; 400); horizontal ≤ 400 | 9.6.2(3), 9.6.3(2) | E1, E2 | 5 | UNVERIFIED (match) | |
| G10 | wall-row.ts:129 | ρv > 2 % | fails the wall | 9.6.4(1): links required (as for columns) | E1, E2 | 5 | MISMATCH (minor) | EC2 asks for links, not a cap; wall-detail.ts:94-96 draws those links. Conservative but blocks valid walls (F19). |
| G11 | wall-detail.ts:108-110 | Cross-links | ≥ 4 per m² | 9.6.4(2) | E1 | 2 | UNVERIFIED (match) | The mesh/φ ≤ 16/cover > 2φ exemption is not used: safe side. |
| G12 | wall-row.ts:34, 38-41 | Out-of-plane slenderness | λlim = 20·0,7·1,1·0,7/√n; l0 = hw; Kr = 1; φef = φ(∞,t0) | 5.8.3.1, 5.8.8 | E1, E2 | 5 | UNVERIFIED (match) | Default A, B, C of 5.8.3.1; all simplifications on the safe side. |
| G13 | punching-row.ts:74-76 | Punching with links | Asw from vRd,cs; no upper limit at u1 | 6.4.5(1) as amended by A1:2014: vEd ≤ kmax·vRd,c, kmax = 1,5 recommended; UK 2009 NA: vEd ≤ 2·vRd,c | U1, X1 | 3 | OUTDATED EDITION | See F3. The row fails anyway when links are needed; the Asw advice can be impossible. |
| G14 | punching-row.ts:7 | β (Figure 6.21N) | 1,15 / 1,4 / 1,5 | 6.4.3(6) | E1, E2, U1, W1, T2 | 11 | OK | DE 1,10 interior, plus 1,35 / 1,20 for wall ends and corners (E3). |
| G15 | punching-row.ts:12-19 | u0, u1 | interior 2(c1+c2), +4πd; edge min(c2+3d; c2+2c1), c2+2c1+2πd; corner min(3d; c1+c2), c1+c2+πd | 6.4.2, 6.4.5(3) | E1, E2, W1 | 7 | OK | |
| G16 | punching-row.ts:22 | k of Table 6.1 | 0,45 / 0,60 / 0,70 / 0,80 at c1/c2 = 0,5 / 1 / 2 / 3, interpolated | Table 6.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| G17 | punching-row.ts:32 | β interior, biaxial | 1 + 1,8·√((ex/(h+4d))² + (ey/(b+4d))²) | 6.4.3(3), (6.43) | E1, E2 | 5 | UNVERIFIED | The EN pairs ey with bz (a known ambiguity of the printed formula); which axis `unbalancedMomentX` and `h` refer to was not traced. |
| G18 | punching-row.ts:33-37 | β edge/corner | 1 + k·(M/V)·u1/W1 with the interior u1 and W1 | 6.4.3(4), (5): u1/u1* (+ k·u1/W1·epar for edges) | E1, E2 | 5 | MISMATCH (minor) | Floors of 1,4/1,5 usually govern (F12). |
| G19 | punching-row.ts:61-63 | vRd,c punching | CRd,c·k·(100ρl·fck)^1/3 ≥ vmin, ρl ≤ 0,02 | 6.4.4(1), (6.47) | E1, E2, U1, W1 | 9 | OK | The sheet states the ρl needed instead of reading the top steel (disclosed). |
| G20 | punching-row.ts:71-72 | vRd,max | coeff·ν·fcd at u0 with β | 6.4.5(3), (6.53) | E1, E2, W1 | 7 | OK | |
| G21 | punching-row.ts:74, 76 | fywd,ef; vRd,cs | 250 + 0,25·d ≤ fywd; 0,75·vRd,c + 1,5·(d/sr)·Asw·fywd,ef/(u1·d), sr = 0,75·d | 6.4.5(1), (6.52), 9.4.3 | E1, E2, T2 | 7 | OK | |
| G22 | punching-row.ts:77 | uout,ef | β·VEd/(vRd,c·d) | 6.4.5(4), (6.54) | E1, E2, T2 | 7 | OK | k = 1,5 (outer perimeter within 1,5·d of uout) is not laid out. |
| G23 | punching-row.ts:45 | d | h − c − φ (mean of two layers) | 6.4.2(1) | E1, W1 | 4 | UNVERIFIED (match) | |

### H. Serviceability (`beam-checks.ts`, `slab-row.ts`, `deflection.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| H1 | basis.ts:143 | Table 7.2N, wk = 0,3 mm | 160→32 … 450→5 | Table 7.2N | E1, E2 | 5 | UNVERIFIED (match) | Every value read. |
| H2 | basis.ts:144 | Table 7.3N, wk = 0,3 mm | 160→300 … 360→50 | Table 7.3N | E1, E2 | 5 | UNVERIFIED (match) | |
| H3 | basis.ts:158 | Corrected bar size, bending | φ*·(fct,eff/2,9)·kc·hcr/(2(h − d)), kc = 0,4, hcr = h/2 | (7.6N) as corrected by AC | E1, E2 | 5 | UNVERIFIED (match) | |
| H4 | beam-checks.ts:39; slab-row.ts:50 | σs (quasi-permanent) | fyd·(As,req/As,prov)/1,35 | 7.3.3(2) (σs under the relevant combination) | – | 0 | UNVERIFIED | Upper bound of the QP stress (G + ψ2·Q ≤ ULS/1,35); safe side. |
| H5 | beam-checks.ts:41 | Either table suffices | s ≤ s,max or φ ≤ φs | 7.3.3(2) Note | E1, E2 | 5 | UNVERIFIED (match) | wk = 0,3 always; recommended wmax for X0/XC1 is 0,4 (Table 7.1N), UK 0,3 (Table NA.4): safe side. |
| H6 | deflection.ts:289 | K | 1,0 / 1,3 / 1,5 / 1,2 flat / 0,4 cantilever | Table 7.4N | E1, E2, U1 (Table NA.5 same) | 7 | OK | |
| H7 | deflection.ts:290-294 | l/d formula | (7.16a); (7.16b) without ρ' | 7.4.2(2), ρ0 = √fck·10⁻³ | E1, E2, W1 | 7 | OK | Dropping ρ' is conservative. |
| H8 | deflection.ts:295 | 310/σs | (500/fyk)·(As,prov/As,req) ≤ 1,5 | (7.17); UK NA Table NA.5 Note 5 (cap 1,5) | E1, E2, U1 | 7 | OK | The 1,5 cap is UK; applied to the recommended set too (safe side). |
| H9 | deflection.ts:296-297 | 0,8 for flanges; 7/l and 8,5/l | bf/bw > 3 → 0,8; spans > 7 m (8,5 m flat slabs) with brittle partitions | 7.4.2(2) | E1, E2 | 5 | UNVERIFIED (match) | |
| H10 | deflection.ts (absent) | UK absolute cap | none | UK NA Table NA.5 Note 6: l/d ≤ 40·K | U1 | 2 | MISMATCH (UK) | F4. DE: l/d ≤ 35·K and ≤ 150·K²/l (E3). |
| H11 | deflection.ts:314-316 | Ecm, fctm, Ec,eff | as Table 3.1; Ecm/(1 + φ) | 7.4.3(5), (7.20) | E1, E2 | 5 | UNVERIFIED (match) | |
| H12 | deflection.ts:321-323 | ζ | 1 − β·(Mcr/M)², β = 1 short, 0,5 sustained | 7.4.3(3), (7.19) | E1, E2 | 5 | UNVERIFIED (match) | |
| H13 | deflection.ts:327 | Limits | l/250 (QP), l/500 after construction | 7.4.1(4), (5) | E1, E2 | 5 | UNVERIFIED (match) | |
| H14 | deflection.ts:338 | Shrinkage curvature | omitted (stated) | 7.4.3(6), (7.21) | E1, E2 | 5 | MISMATCH (disclosed) | F6. |

### I. Engine checker, creep, prestress (Rust and TS)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| I1 | ec2_check.rs:3 | Header: "parabolic-rectangular stress block" | uses the rectangular block | 3.1.7(3) | E1 | 2 | MISMATCH (doc) | |
| I2 | ec2_check.rs:46 | Comment: "αcc default 1,0 per UK NA, 0,85 per some NAs" | default 1,0 | UK NA: 0,85 in flexure | U1 | 2 | MISMATCH (doc) | 1,0 is the CEN recommendation, not the UK value. |
| I3 | ec2_check.rs:186-195 | Block, εcu3 | as B4, B5 | 3.1.7(3), Table 3.1 | E1, E2 | 5 | UNVERIFIED (match) | |
| I4 | ec2_check.rs:283-313 | VRd,c with σcp (cap 0,2·fcd) | CRd,c 0,18/γc, k1 0,15, vmin 0,035 | 6.2.2(1) | E1, E2, U1 | 7 | OK | Hard-coded recommended values (no profile). |
| I5 | ec2_check.rs:325-339 | cotθ default 2,5, clamp 1–2,5 | yes | 6.2.3(2) | E1, E2, U1 | 7 | OK | Not optimised: min(VRd,s; VRd,max) at 2,5 can understate VRd (safe side). |
| I6 | ec2_check.rs:345-347 | VRd,max, αcw = 1, ν1 = 0,6(1 − fck/250) | yes | 6.2.3(3) | E1, E2, U1 | 7 | OK | |
| I7 | ec2_check.rs:350 | VRd | VRd,s capped at VRd,max when links exist, else VRd,c | 6.2.1, 6.2.3 | E1 | 2 | OK (logic) | With weak links VRd,s < VRd,c counts: safe side. |
| I8 | concrete-codes.ts:37, 161 | Beam axial screen | 0,1·fck/1,5·Ac | – | – | 0 | UNVERIFIED | Disclosed screen. |
| I9 | advanced-analyses.ts:142-161 | φ(t,t0) (UI path) | B.1–B.9 with α = −1/0/1, α1–α3 | Annex B | E1, E2 | 5 | UNVERIFIED (match) | Correct transcription. |
| I10 | advanced-analyses.ts:163-186 | εcs(t) (UI path) | B.2 εcd,0, kh of Table 3.3, βds, εca | 3.1.4, B.2, (3.9)–(3.13) | E1, E2 | 5 | UNVERIFIED (match) | |
| I11 | creep_shrinkage.rs:102-107 | φRH | always (B.3b) with α1, α2 | B.3a for fcm ≤ 35 has no α | E1, E2 | 5 | MISMATCH | +13 % φRH at C20 (h0 200, RH 50). Not on the UI path (I9 replaces it) but exported to WASM (F15). |
| I12 | creep_shrinkage.rs:116-122 | Cement class | exponent 0,38/0,25/0,20 | B.9: α = −1 (S), 0 (N), +1 (R) | E1, E2 | 5 | MISMATCH | The numbers are the s of 3.1.2(6), not B.9. |
| I13 | creep_shrinkage.rs:130-131 | βH coefficient | (35/fcm)^0,7 | B.8b: α3 = (35/fcm)^0,5 | E1, E2 | 5 | MISMATCH | |
| I14 | creep_shrinkage.rs:148-159 | εcd,0; kh | αds1·αds2·exp(−0,01·fc)·βRH·10⁻³; no kh | B.2: 0,85·[(220 + 110·αds1)·exp(−αds2·fcm/10)]·10⁻⁶·βRH; εcd = βds·kh·εcd,0 | E1, E2 | 5 | MISMATCH | Close at C30 class N, −22 % at C50; kh missing (+43 % at h0 ≥ 500). Same formula in prestress.rs:274-289. |
| I15 | creep_shrinkage.rs:29 | fc meaning | one field used as fcm (creep) and fck (autogenous) | B.1 uses fcm, (3.12) uses fck | E1 | 2 | MISMATCH | advanced-analyses.ts:9-10 records that the panel passed f'c as fcm. |
| I16 | prestress.rs:296-301 | Relaxation | fpi·ρ1000·(t/1000)^(0,75(1−μ))·(μ − 0,55)/0,45 | 3.3.2(7), (3.28)–(3.30) | E1, E2 | 5 | MISMATCH | Not the EC2 expression; function has no caller outside its test (dead code). |
| I17 | prestress.rs:242-262 | Creep loss inputs | t0 = 7 d fixed, σcgp = 0,45·fci | 5.10.6 | – | 0 | UNVERIFIED | Heuristic; dead code. |

### Verdict count

OK 69 (7 of them "OK (logic)", plumbing checked against the clause) · MISMATCH 20 (4 doc or label only, 5 minor, 1 disclosed in the app) · UNVERIFIED (match) 60 · UNVERIFIED 13 · OUTDATED EDITION 3. Total 165 rows. B13 and D22 are cross-references to the loads audit and count as UNVERIFIED.

---

## 2. FINDINGS

Ordered by consequence for a user. "Recommended" = the `en-1992-1-1` profile; "UK" = `bs-en-1992-1-1`.

**F1. Curtailed bars stop max(d; 12φ) past the theoretical point, an ACI rule, instead of being anchored as Figure 9.2 asks (both sets).**
- Where: `rc-sheets/beam-line.ts:549, 569, 577, 610, 628` (generic), printed for EC2 at `rc-sheets/ec2/beam-line.ts:41` (`cut: … + max(d; 12·Ø) ≥ c + lbd`).
- Code: EN 1992-1-1 9.2.1.3(1)–(3) and Figure 9.2 (E1, E2). After the shift al, the resisting tensile force of a curtailed bar may only be counted as rising linearly over lbd from its end. The usual safe reading is: bar end ≥ point where it is no longer needed (on the shifted envelope) + lbd. Otherwise the linear ramp must be checked against the envelope.
- Consequence: lbd ≈ 36φ (C30/37, B500, good bond, α = 1) to 51φ (poor bond, top bars). A Ø20 top bar in a d = 400 mm beam stops about 0,3 m short. It is unsafe in tension zones wherever face + lbd does not govern. The extra "one third past the inflection point + max(d; 12φ; ln/16)" (ACI §9.7.3.8.4, `beam-line.ts:575`) is conservative but is printed as an EC2 formula.
- Fix: in `ec2LineCode` give a `cutExtension(dia) = lbd(dia, bond)` hook and use it in place of `Math.max(s.d, 12·dia)` for EC2. Or check the ramp FRs(x) ≥ Fs(x) on the shifted envelope. Remove the "third" rule from the EC2 text, or label it as a Stabileo choice.

**F2. UK: shear strength above C50/60 is not limited (UK NA 3.1.2(2)P).**
- Where: `ec2-beam.ts:90-97` (VRd,c, vmin, ν), `rc-sheets/ec2/punching-row.ts:61-72`, `rc-sheets/ec2/basis.ts:97-114`, `ec2-member.ts:109` (torsion ν).
- Code: U1 3.1.2(2)P. For classes above C50/60, shear strength comes from tests, or is limited to that of C50/60. The NA repeats the warning under 6.2.2(1), 6.2.2(6), 6.2.3(3) and 6.4.4(1).
- Consequence: at C90/105 the UK set overstates vRd,c by (90/50)^(1/3) − 1 = 22 %, vmin by 34 % and VRd,max by 44 % (ν·fcd 23,0 against 16,0 MPa). This holds for beams, columns, slabs and punching.
- Fix: in `EC2_UK`, add `shearFckCap: 50` (profile key `shear.k.fckMax`). Use `min(fck, cap)` in `ec2Shear`, in `punchingRow` and in the torsion ν.

**F3. Punching with shear reinforcement has no upper limit at u1 (A1:2014 kmax = 1,5 recommended; UK 2009 NA: vEd ≤ 2·vRd,c).**
- Where: `punching-row.ts:74-76, 84`.
- Code: EN 1992-1-1/A1:2014 6.4.5(1) (X1). U1, row 6.4.5(3): "vEd should be limited to 2·vRd,c at the first control perimeter". NA+A2:2014 sets a UK value too (X2, not read).
- Consequence: the row already fails when links are needed, so no unsafe pass results. But the Asw it suggests can be impossible: no reinforcement helps above kmax·vRd,c, and the slab must thicken.
- Fix: add `kmax` to the profile (1,5 recommended, 2,0 UK, to confirm in NA+A2:2014). When vEd > kmax·vRd,c(ρ = 0,02), say "depth or column size", not "Asw".

**F4. UK: the span/depth check has no 40·K ceiling.**
- Where: `deflection.ts:292-307`.
- Code: U1, Table NA.5 Note 6: the l/d value may not in any case exceed 40·K.
- Consequence: for lightly reinforced slabs (7.16a with ρ well below ρ0) the sheet spares the deflection calculation. At C30, ρ = 0,3 % and K = 1, (7.16a) gives l/d ≈ 39, times up to 1,5 = 59, where the UK allows 40. Unsafe for thin UK slabs. The recommended set has no ceiling in the EN. DE caps 35·K and 150·K²/l (E3); RELATIONS records it as a rule to borrow.
- Fix: in the UK set, `limitLd = min(limitLd, 40·K)`. Add a profile key `deflection.ldMaxK` (40 UK, 35 DE).

**F5. Bottom steel at simple end supports ignores the anchorage force FE of 9.2.1.4(2).**
- Where: `rc-sheets/beam-line.ts:316-319` (`0.75·Vu/fy`).
- Code: E1 9.2.1.4(2), (9.3): FE = |VEd|·al/z + NEd. With al = z·cotθ/2, the steel needed is As ≥ FE/fyd = 0,575·cotθ·VEd/fyk.
- Consequence: at cotθ = 2,5 EC2 asks 1,44·VEd/fyk; the sheet asks 0,75·VEd/fyk (a FIUBA course rule). It is short whenever cotθ > 1,30 and neither 25 % nor 1/3 of the span steel governs (short, heavily loaded beams).
- Fix: an EC2 hook `endAnchorArea(V, cotθ) = V·cotθ/(2·fyd)`, using the cotθ of `shiftOf`.

**F6. Calculated deflection leaves out shrinkage curvature (disclosed).**
- Where: `deflection.ts:323-327, 338`.
- Code: E1 7.4.3(6), (7.21).
- Consequence: long-term deflection can be 15–40 % low for slabs (εcs ≈ 0,4–0,5 ‰), so the l/250 and l/500 checks may pass wrongly. The step says so, but the check still reads "ok".
- Fix: add 1/rcs = εcs·αe·S/I (cracked and uncracked, ζ-weighted). Use `ec2ShrinkageStrain` from `advanced-analyses.ts` with RH 50 %.

**F7. UK: cotθ must be 1,25 where shear acts with external axial tension.**
- Where: `ec2-beam.ts:98-108` (all callers); columns in tension in `ec2-member.ts:259-263` and `column-row.ts:100-107`.
- Code: U1 6.2.3(2).
- Consequence: VRd,s is overstated by 2,5/1,25 = 2× for UK tension members (ties, columns in uplift). Beams above 0,01·fcd·Ac tension are already flagged "not verified"; below that, and in columns, they are not.
- Fix: pass `cotMax = 1.25` to `ec2Shear` when the set is UK and σcp < 0 from external load.

**F8. Column section engine: wrong pivot for x > h.**
- Where: `ec2-column.ts:45`.
- Code: E1 Figure 6.1. With the εc3/εcu3 law the pivot is at (1 − εc3/εcu3)·h = h/2 (≤ C50). The code puts it at 3h/7 with strain εc3, so the strain field jumps at x = h (top strain 3,5 → 3,06 ‰).
- Consequence: steel strains in compression-dominated sections are slightly low (safe side). But N(x) is not monotonic at x = h, and the bisection in `momentAt` assumes it is. Near pure compression it can pick a wrong root. `basis.ts:44` does it consistently.
- Fix: `(m.ec3 * (x - y)) / (x - (1 - m.ec3 / m.ecu3) * h)`, or reuse `strainAt` from `basis.ts`.

**F9. Nominal curvature always uses c = 10.**
- Where: `ec2-column.ts:165`; `wall-row.ts:41`.
- Code: E1 5.8.8.2(4). For a constant first-order moment a lower value should be considered; 8 is the lower limit.
- Consequence: M2 up to 25 % low for braced columns with equal end moments (rm = 1) and for walls under uniform eccentricity.
- Fix: c = 8 when the first-order moment is constant (|M01| ≈ |M02|, same sign), interpolating up to 10 for triangular distributions. Or use π² ≈ 9,87 only where it applies.

**F10. Curvature uses d = h − d2 even with face bars.**
- Where: `ec2-column.ts:165`.
- Code: E1 5.8.8.3(2): d = h/2 + is when bars lie along the faces parallel to bending.
- Consequence: 1/r is 5–10 % low for columns with intermediate bars (the sheets always pass them).
- Fix: compute is from `bars` when given.

**F11. UK items not modelled.**
- UK 9.5.3(3): for classes above C50/60, the confinement αn·αs·ωwd ≥ 0,04 (U1) is not checked in `column-row.ts:173-197`.
- UK 5.5(4): the k values hold only for fyk ≤ 500 MPa, and nothing warns for higher grades.
- UK 9.2.1.2(1): β1 = 0,25 (U1, against 0,15 recommended) is not implemented at all (F15 of the AUDIT).
- Fix: a warning row for each.

**F12. Edge and corner punching β ignores u1*.**
- Where: `punching-row.ts:29-38`.
- Code: E1 6.4.3(4), (5), (6.44)–(6.46).
- Consequence: the floor values 1,4 and 1,5 normally govern, so β can only be low for large eccentricities parallel to an edge.
- Fix: implement (6.44) and (6.46) with u1* = c2 + 2·min(0,5·c1; 1,5d) + πd (edge).

**F13. Links holding compression bars are not limited to 15φ.**
- Where: `beam-row.ts:91-95`.
- Code: E1 9.2.1.2(3).
- Consequence: a doubly reinforced section can pass with links at 0,75·d > 15φ.
- Fix: `sMax = min(sMax, 15·φcomp)` when As2 > 0.

**F14. Creep inputs underestimate φef for heavy imposed load.**
- Where: `ec2-params.ts:91-96` takes ψ2 = 0,3 for every imposed load (C/D 0,6, E 0,8). `column-row.ts:70-71` takes φef with the factored dead axial share instead of M0Eqp/M0Ed.
- Code: EN 1990 Table A1.1; E1 5.8.4(2).
- Consequence: in storage buildings φef is low by up to about 50 %, so slender columns get low M2.
- Fix: carry the occupancy category to ψ2. In the sheets, reuse `creepOf` from `foreign-design.ts`.

**F15. The Rust creep/shrinkage and prestress-loss formulas labelled EC2 are wrong.**
- Where: `creep_shrinkage.rs:102-162` (B.3a, B.8b, B.9, B.2, kh, fc/fcm) and `prestress.rs:242-301` (same shrinkage formula, non-EC2 relaxation).
- Consequence: today none is on a UI path. The TS port in `advanced-analyses.ts:142-186` is correct and is what the panel uses, and `time_dependent_losses` has no caller. But `solve_creep_shrinkage_2d/3d` are exported through WASM (`wasm-solver.ts:2134`), so any future caller gets wrong φ and εcs.
- Fix: port the TS formulas to Rust, or delete or flag the Rust functions.

**F16. Comments and edition labels.**
- `ec2_check.rs:3` and `:46` (I1, I2) and `ec2-beam.ts:6-7` (C4) state wrong values.
- Profile editions: the EN profile lacks A1:2014; the UK profile cites "NA 2005", while the current NA is NA+A2:2014 and a 2023-generation UK NA is listed for 2026 (A1, A24).
- Fix: correct the comments; set `edition` to "2004+AC:2010" (or adopt A1:2014) and to "NA+A2:2014"; note the 2023 transition in the profile meta.

**F17. Wall ρv > 2 % is treated as a cap.**
- Where: `wall-row.ts:129`.
- Code: E1 9.6.4(1) asks for column-type links where ρv > 2 %, not for a cap.
- Consequence: valid walls with confined boundary zones fail.
- Fix: replace the check with a "links per 9.5.3 provided" check (wall-detail.ts already draws them).

---

## 3. COVERAGE

### 3.1 The EN 1992 family (first generation, 2004–2006) and where Stabileo stands

| Part | Title, scope | Inputs | Main outputs and checks | Stabileo |
|---|---|---|---|---|
| EN 1992-1-1:2004 (+AC:2008, +AC:2010, +A1:2014) | General rules and rules for buildings: plain, reinforced and prestressed concrete, normal and lightweight aggregate, C12/15–C90/105, reinforcement fyk 400–600 MPa (Annex C) | geometry; concrete class; steel class (A/B/C ductility); exposure class (XC/XD/XS/XF/XA); structural class (S1–S6); design working life; load effects from EN 1990/1991/1998 | durability covers; structural analysis rules (imperfections, redistribution, plastic analysis, second order, prestress); ULS bending/axial, shear, torsion, punching, strut-and-tie, anchorages, fatigue; SLS stress limits, cracking, deflection; detailing of beams, slabs, columns, walls, deep beams, foundations, tying systems; plain concrete (Section 12) | partly (see 3.2) |
| EN 1992-1-2:2004 | Structural fire design | fire exposure (EN 1991-1-2), R/E/I minutes, axis distance a, member widths, moisture | tabulated data (Section 5), 500 °C isotherm and zone methods (Annex B), advanced methods, spalling (4.5) | no |
| EN 1992-2:2005 | Bridges | as 1-1 plus traffic and fatigue from EN 1991-2 | modified rules for shear, fatigue, crack widths, minimum steel, deck slab detailing | no |
| EN 1992-3:2006 | Liquid retaining and containment structures | tightness class 0–3, hydraulic pressure, restraint | crack width limits by tightness class (7.3.1), restraint cracking (Annex L/M) | no |
| EN 1992-4:2018 | Design of fastenings for use in concrete (replaced CEN/TS 1992-4) | anchor type, edge distances, cracked/uncracked concrete, ETA data | steel, pull-out, concrete cone, splitting, pry-out, edge failure | no |

Second generation: EN 1992-1-1:2023 (merges 1-1, 2 and 3), EN 1992-1-2:2023 and EN 1992-4 revision. National application is expected by 2027–2028 (co-existence period). Changes are in RELATIONS 4.3.

### 3.2 EN 1992-1-1:2004, section by section

NDP = clause leaves a Nationally Determined Parameter. "Yes / partly / no" refers to what Stabileo implements under `en-1992-1-1` or `bs-en-1992-1-1`.

| Section | Content | NDPs (clauses) | Stabileo |
|---|---|---|---|
| 1 General | scope, assumptions, symbols | – | – |
| 2 Basis of design | partial factors for materials, prestress, shrinkage, fatigue | 2.3.3(3) (joint spacing), 2.4.2.1(1) γSH, 2.4.2.2(1–3) γP, 2.4.2.3(1) γF,fat, 2.4.2.4(1) γc, γs, 2.4.2.4(2) SLS γ, 2.4.2.5(2) kf | partly: γc, γs persistent/transient only. Accidental values (γc 1,2, γs 1,0) not offered |
| 3 Materials | Table 3.1 properties; creep and shrinkage (3.1.4, Annex B); design strengths αcc, αct; stress-strain laws (parabola-rectangle, bilinear, rectangular block); reinforcement classes and ductility; prestressing steel | 3.1.2(2)P Cmax, 3.1.2(4) kt, 3.1.6(1)P αcc, 3.1.6(2)P αct, 3.2.2(3)P fyk range, 3.2.7(2) εud, 3.3.4(5), 3.3.6(7) | partly: Table 3.1, αcc, αct, block, Annex B creep/shrinkage (columns, Advanced panel). Steel ductility class not modelled; inclined top branch of steel not used |
| 4 Durability and cover | exposure classes (Table 4.1), cmin,b, cmin,dur (Table 4.4N), Δcdur, Δcdev | 4.4.1.2(3), (5)–(8), (13); 4.4.1.3(1)P, (3), (4) | no: covers are user data; the cover notice is CIRSOC's table only |
| 5 Structural analysis | load arrangements; imperfections θ0 = 1/200, αh, αm, ei = l0/400; effective flange width; effective span; linear, redistribution (5.5), plastic (5.6), nonlinear; second order (5.8: criteria, l0, creep φef, general method, nominal stiffness, nominal curvature, biaxial); lateral buckling of beams (5.9); prestress (5.10) | 5.1.3(1)P, 5.2(5) θ0, 5.5(4) k1–k6, 5.6.3(4), 5.8.3.1(1) λlim, 5.8.3.3(1), (2) k1, k2, 5.8.5(1), 5.8.6(3) γcE, 5.10.x | partly: imperfection ei, l0 (5.15/5.16), λlim, φef, nominal curvature, biaxial (5.39), flange width (5.3.2.1). Not: redistribution, plastic analysis, nominal stiffness (5.8.7), global criterion 5.8.3.3, beam lateral stability (5.9), prestress |
| 6.1 Bending with/without axial force | strain limits, e0, Figure 6.1 | – | yes (beams, columns, walls, slabs) |
| 6.2 Shear | VRd,c, variable strut, VRd,max, members with inclined chords, longitudinal shear in flanges (6.2.4), interfaces (6.2.5) | 6.2.2(1) CRd,c, vmin, k1; 6.2.2(6) ν; 6.2.3(2) cotθ; 6.2.3(3) ν1, αcw; 6.2.4(4), (6) | partly: 6.2.2, 6.2.3 vertical links. Not: bent-up bars, flange–web shear (6.2.4), construction joints (6.2.5), loads near supports β = av/2d (6.2.2(6), 6.2.3(8)) |
| 6.3 Torsion | thin-walled section, TRd,c, TRd,max, interaction | – | yes for solid rectangles |
| 6.4 Punching | control perimeters, β, vRd,c, vRd,max, shear reinforcement, uout, column bases | 6.4.3(6) β, 6.4.4(1) CRd,c, vmin, k1, 6.4.5(1) kmax (A1:2014), 6.4.5(3) vRd,max, 6.4.5(4) k | partly: slabs at columns (β simplified at edges, no kmax, no column bases/footings) |
| 6.5 Strut-and-tie | strut, tie and node strengths | 6.5.2(2) ν', 6.5.4(4) k1–k3, 6.5.4(6) k4 | no |
| 6.6 Anchorages and laps (ULS) | refers to Section 8 | – | see Section 8 |
| 6.7 Partially loaded areas | FRdu | – | no |
| 6.8 Fatigue | S-N curves, damage equivalent stress | 6.8.4(1), (5), 6.8.6(1), (3), 6.8.7(1) | no |
| 7.2 Stress limitation | k1–k5 on σc and σs | 7.2(2), (3), (5) | no |
| 7.3 Crack control | wmax (Table 7.1N), minimum steel (7.3.2), tables 7.2N/7.3N, direct calculation (7.3.4) | 7.3.1(5) wmax, 7.3.2(4) σct,p, 7.3.4(3) k3, k4 | partly: tables at wk = 0,3, skin steel. Not: As,min for cracking (7.3.2(2)), direct wk (7.3.4), restraint cracking |
| 7.4 Deflection | limits l/250, l/500; l/d (Table 7.4N, 7.16); calculation (7.18–7.21) | 7.4.2(2) K | partly: l/d and calculation without shrinkage curvature |
| 8 Detailing, general | bar spacing, mandrels, anchorage (fbd, lb,rqd, lbd, α1–α5), links, laps (α6), welded mesh, large bars, bundles, prestressing anchorages | 8.2(2) k1, k2, 8.3(2) φm,min, 8.6(2), 8.8(1) φlarge | partly: 8.2, 8.3, 8.4 (α1 only), 8.5, 8.7.3 (α6 = 1,5). Not: welded transverse bars α4, bundles, large bars, mesh laps |
| 9.2 Beams | As,min/max, β1, curtailment and shift, end/intermediate anchorage, links (β3, ρw,min, sl,max, sb,max, st,max), torsion links, surface reinforcement, indirect supports | 9.2.1.1(1), (3), 9.2.1.2(1) β1, 9.2.1.4(1) β2, 9.2.2(4)–(8) | partly: As,min/max, ρw,min, sl,max, st,max, torsion detailing, β2 = 0,25. Curtailment uses ACI extension (F1); FE at supports missing (F5); β1 and 9.2.1.2(3) missing |
| 9.3 Solid slabs | minimum/maximum steel, secondary 20 %, smax,slabs, reinforcement near supports, corners, free edges, shear reinforcement in slabs | 9.3.1.1(3) | partly: 9.3.1.1, 9.3.1.2 reach. Not: corner and free-edge reinforcement rules, slab shear links |
| 9.4 Flat slabs | column strips, edge columns, punching reinforcement detailing | – | partly: Asw per perimeter at sr = 0,75·d; no layout |
| 9.5 Columns | φmin, As,min/max, links (diameter, spacing, 0,6 zones, 150 mm rule) | 9.5.2(1)–(3), 9.5.3(3) | yes |
| 9.6 Walls | vertical, horizontal, transverse links | 9.6.2(1), 9.6.3(1) | yes (9.6.4(1) misread as a cap, F17) |
| 9.7 Deep beams | orthogonal mesh 0,1 % (UK 0,2 %) | 9.7(1) | no |
| 9.8 Foundations | pile caps, footings (bars, anchorage), tie beams, bored piles | 9.8.1(3), 9.8.2.1(1), 9.8.3(1), (2), 9.8.4(1), 9.8.5(3) | no: EC2 footings return "not covered" (`uncoveredFootingRow`) |
| 9.9 Discontinuity regions | strut-and-tie detailing | – | no |
| 9.10 Tying systems | peripheral, internal, horizontal, vertical ties | 9.10.2.2(2), 9.10.2.3(3), (4), 9.10.2.4(2) | no |
| 10 Precast | additional rules | 10.3.1.1(3), 10.3.2.2(5), 10.9.x | no |
| 11 Lightweight aggregate | η1–η3 factors | 11.3.5(1)P, (2)P, 11.3.7(1), 11.6.1(1), 11.6.2(1), 11.6.4.2(1), (2) | no |
| 12 Plain and lightly reinforced | αcc,pl, αct,pl, walls and columns | 12.3.1(1), 12.6.3(2) | no |
| Annex A | modification of partial factors | A.2.1(1), (2), A.2.2(1), (2), A.2.3(1) | no |
| Annex B | creep and shrinkage | – | yes (TS); Rust copy wrong (F15) |
| Annex C | reinforcement properties (classes A, B, C) | C.1(1), (3), C.3(2) | no |
| Annex D | relaxation losses | – | no |
| Annex E | indicative strength classes for durability | E.1(2) | no |
| Annex F | in-plane stress conditions | – | no |
| Annex G | soil-structure interaction | – | no |
| Annex H | global second order effects | – | no |
| Annex I | flat slabs and shear walls analysis | – | no |
| Annex J | detailing for particular situations (surface reinforcement, frame corners, corbels) | J.1(2), J.2.2(2), J.3(2), (3) | no |

### 3.3 EN 1998-1:2004 Section 5 (concrete buildings in seismic regions)

Stabileo's EC2 sheets set `seismic: false` (`rc-sheets/ec2/index.ts:24`), so none of this is implemented under EN 1992. The eu-loads audit covers the EN 1998-1 actions.

| Clause | Content | NDPs | Stabileo |
|---|---|---|---|
| 5.2.1, 5.2.2 | Ductility classes DCL, DCM, DCH; structural types; behaviour factor q = q0·kw (Table 5.1); αu/α1 | 5.2.1(5)P (use of DCL), 5.2.2.2(10) q0 increase | no |
| 5.2.3 | Design criteria: local resistance, global/local ductility (μφ from q0 and T1), redundancy, secondary members | – | no |
| 5.3 | DCL design to EN 1992-1-1 (class B/C steel; q ≤ 1,5) | – | no (would be the natural first step) |
| 5.4 | DCM: material limits (≥ C16/20, class B/C), geometric constraints, capacity design of beams and columns (ΣMRc ≥ 1,3·ΣMRb), shear capacity design, wall design envelopes; detailing of critical regions (lcr, ωwd ≥ 0,08, αωwd ≥ 30μφνdεsy,d·bc/b0 − 0,035, hoop spacing min(b0/2; 175 mm; 8dbL)), νd ≤ 0,65 | 5.4.3.5.2 (walls) | no |
| 5.5 | DCH: stricter limits (≥ C20/30, class C, νd ≤ 0,55, hoop spacing min(b0/3; 125 mm; 6dbL)), diagonal reinforcement in coupling beams, beam-column joints (5.5.2.3, 5.5.3.3) | – | no |
| 5.6 | Anchorage and splicing | – | no |
| 5.7 | Foundation elements | – | no |
| 5.8 | Local effects from masonry infills | – | no |
| 5.9 | Provisions for concrete diaphragms | – | no |
| 5.10 | Precast structures | 5.11.1.3.2(3), 5.11.1.4, 5.11.1.5(2), 5.11.3.4.7(4) | no |

### 3.4 What a contributor needs to adapt a national annex

The profile schema already carries every NDP the beam/column/punching/slab/wall code reads, but the following NDPs are hard-coded today and would need profile keys before an annex can change them:
- β of Figure 6.21N (`punching-row.ts:7`);
- smax,slabs (`slab-row.ts:9-12`);
- wall limits 9.6.2/9.6.3 (`wall-row.ts:78-80`);
- st,max (`beam-row.ts:91`);
- scl,tmax and its 0,6 factor (`column-row.ts:33-34`);
- k1, k2 of 8.2(2) (`basis.ts:163`);
- Table 8.1N (`basis.ts:133`);
- wmax and Tables 7.2N/7.3N (`basis.ts:143-144`);
- K of Table 7.4N (`deflection.ts:289`);
- β2 (`beam-line.ts:319`);
- l/d caps (absent);
- kmax (absent);
- the UK shear fck cap (absent).

---

## 4. RELATIONS

### 4.1 Lineage

- **Ancestors.** EN 1992-1-1 descends from the CEB-FIP Model Code 1978 and 1990 (MC90), through ENV 1992-1-1:1991 and its parts 1-3 to 1-6 (precast, lightweight, unbonded and external tendons), which the EN supersedes (E1 cover page). It reached its 2004 text with the UK (BS 8110) and German (DIN 1045-1:2001) traditions as the main inputs. BS 8110 survives in the UK αcc = 0,85 and in the UK punching and deflection habits; DIN 1045-1 survives in the German NA (E3).
- **Amendments.** AC:2008 and AC:2010 (corrigenda; AC:2010 changed the recommended vRd,max from 0,5·ν·fcd to 0,4·ν·fcd), then A1:2014 (kmax for punching with reinforcement, Annex C ductility, plain-concrete creep; X1, X2).
- **Successor.** EN 1992-1-1:2023 (second generation) merges Parts 1-1, 2 (bridges) and 3 (liquid retaining) (J1).
- **Codes outside the EU.**
  - **Adopted with a national annex:** Singapore SS EN 1992-1-1 + SG NA, which largely follows the UK NA; Malaysia MS EN 1992-1-1:2010 + MY NA; also Iceland, Norway, Switzerland, North Macedonia, Serbia, Türkiye's TS EN 1992-1-1 [adoption list not re-read in this pass].
  - **Aligned without adopting it:**
    - TS 500:2000 (Türkiye): EC-style material factors (γmc 1,5, γms 1,15) with an ACI-style flexure block (k1·0,85·fcd);
    - SANS 10100 (South Africa) and Hong Kong CoP 2013, both BS 8110 descendants;
    - India IS 456 [not re-read];
    - Italy's NTC 2018, a national code whose RC rules are close to EC2 with αcc = 0,85 [not re-read];
    - Spain's Código Estructural 2021, which replaced EHE-08 and transposes the Eurocodes [not re-read].

### 4.2 Nationally Determined Parameters across annexes

Verified rows: CEN recommended (E1, E2), UK (U1, 2009 text), DE (E3, DIN EN 1992-1-1/NA:2011-01), DK (D1, DK NA:2024). FR, IT, ES, NL and PL are given from memory and marked [not verified]; their annexes were not opened in this pass (the RELEVAMIENTO lists third-party copies of the FR and PL texts).

| NDP | CEN recommended | UK | DE | DK | Notes |
|---|---|---|---|---|---|
| γc / γs (persistent) | 1,5 / 1,15 | same | same | 1,45·γ0·γ3 / 1,20·γ0·γ3 | DK multiplies by consequence (γ0) and control (γ3) factors |
| αcc | 1,0 | 0,85 flexure/axial, 1,0 other (0,85 for all allowed) | 0,85 (≤ 1 for short-term loads) | 1,0 (unchanged) | FR 1,0, IT 0,85, NL 1,0, PL 1,0 [not verified] |
| αct | 1,0 | 1,0 | 0,85 (1,0 for bond) | 1,0 | |
| Cmax and shear above C50/60 | C90/105 | C90/105, shear limited to C50/60 unless tested | C100/115 allowed by NCI to (3.20), (3.22) | – | UK rule not modelled (F2) |
| 5.5(4) k1/k2 | 0,44 / 1,25(0,6 + 0,0014/εcu2) | 0,4 / 0,6 + 0,0014/εcu2 (fyk ≤ 500) | 0,64 / 0,8 | – | xu/d at δ = 1: 0,448 rec., 0,60 UK, 0,45 DE |
| λlim | 20·A·B·C/√n | same | 25 (n ≥ 0,41), 16/√n | – | DK permits only the nominal stiffness method (5.8.5(1)), not nominal curvature: Stabileo's column method would not be allowed in Denmark |
| CRd,c | 0,18/γc | same | 0,15/γc | – | |
| vmin | 0,035·k^1,5·fck^0,5 | same | (0,0525/γc)·k^1,5·fck^0,5 (d ≤ 600 mm), (0,0375/γc)… (d > 800 mm) | (0,051/γc)·k^1,5·fck^0,5 | DE's vmin at γc = 1,5 equals the CEN value (0,035) for d ≤ 600 |
| k1 (σcp) | 0,15 | same | 0,12 | – | |
| cotθ | 1–2,5 | 1–2,5; 1,25 with external tension | 1,0 ≤ cotθ ≤ (1,2 + 1,4σcd/fcd)/(1 − VRd,cc/VEd) ≤ 3,0; simplified 1,2 (bending, compression), 1,0 (tension) | tanα/2 ≤ cotθ ≤ 2,5 for class B/C steel; ≤ 2,0 with curtailed bars | |
| ν1 | ν = 0,6(1 − fck/250) | ν(1 − 0,5cosα) | 0,75·ν2, ν2 = 1,1 − fck/500 ≤ 1 | – | at C30: rec. 0,528, DE 0,75 |
| ρw,min | 0,08·√fck/fyk | same | 0,16·fctm/fyk | 0,063·√fck/fyk | at C30/B500: 0,088 %, 0,093 %, 0,069 % |
| sl,max (links) | 0,75·d | same | 0,7h/0,5h/0,25h with 300/300/200 mm caps by VEd/VRd,max | unchanged | |
| β punching | 1,15 / 1,4 / 1,5 | same | 1,10 / 1,4 / 1,5, plus wall end 1,35 and wall corner 1,20 | unchanged | |
| vRd,max punching | 0,4·ν·fcd (AC:2010) | 0,5·ν·fcd and vEd ≤ 2·vRd,c at u1 (2009) | vEd,u1 ≤ 1,4·vRd,c,u1 | unchanged | DE checks the maximum at u1, not u0 |
| CRd,c punching | 0,18/γc, k1 = 0,1 | same | 0,18/γc·(0,1·u0/d + 0,6) for u0/d < 4; 0,15/γc for footings; ρl ≤ 0,5·fcd/fyd | – | |
| Beam As,min | 0,26·fctm/fyk ≥ 0,0013 | same | for the cracking moment with σs = fyk | – | |
| β1 (top steel at monolithic end supports) | 0,15 | 0,25 | 25 % also at simply supported slab ends | – | |
| Column φmin | 8 mm | 12 mm | 12 mm | unchanged | |
| Column As,min / As,max | 0,10NEd/fyd ≥ 0,002Ac / 0,04Ac (0,08 at laps) | same (≤ C50/60) | 0,15·NEd/fyd / 0,09·Ac including laps | unchanged | |
| scl,tmax | min(20φ; b; 400) | same; above C50/60 a confinement check | min(12φ; b; 300) | – | |
| smax,slabs | 3h ≤ 400 / 3,5h ≤ 450 | same | 150–250 mm by thickness; 250 mm secondary | – | |
| Wall As,vmin | 0,002·Ac | same | 0,15·NEd/fyd ≥ 0,0015·Ac; 0,003·Ac for slender or highly loaded walls | – | |
| l/d caps | none | 310/σs ≤ 1,5; l/d ≤ 40·K | l/d ≤ 35·K and ≤ 150·K²/l | – | |
| Deep beam mesh | 0,1 % ≥ 150 mm²/m | 0,2 % each face | – | – | |

### 4.3 First generation (2004) against second generation (EN 1992-1-1:2023)

From J1 (official commentary), not from the 2023 text, which was not opened (paid; the RELEVAMIENTO lists third-party copies):

- **Shear without links:** a new model derived from the Critical Shear Crack Theory replaces the CRd,c·k·(100ρl·fck)^1/3 form. It accounts for size effect, shear slenderness (a_cs, simplified as 4d) and axial tension. The CRd,c constant disappears.
- **Punching:** a new formulation (also CSCT-based) with a shear-resisting control perimeter at 0,5·dv, replacing u1 at 2d.
- **Concrete:** a brittleness factor ηcc on the design strength replaces the strength-dependent block parameters. εc0 = 2,0 ‰ and εcu = 3,5 ‰ hold for all classes. The reference age may be 28–91 days.
- **Durability:** Exposure Resistance Classes (performance-based) replace Table 4.4N's structural classes.
- **Serviceability:** a crack model with a cover term and kfl; a simplified deflection model based on linear elastic analysis.
- **Detailing:** a new development-length formulation; anchorage of headed bars.
- **Factors and NDPs:** material partial factors can be modified rationally (Annex A); fewer NDPs.
- **New annexes:** existing structures (I), CFRP strengthening (J), steel-fibre concrete (L), recycled aggregate (M), stainless steel (Q), FRP reinforcement (R).
- **Part 1-2:** the 500 °C isotherm method is deleted.

Stabileo implements none of the 2023 rules. The profile's `shear.variableStrut` form would not represent the 2023 VRd,c; it needs a new formula or a hook.

### 4.4 EC2 (recommended values) against ACI 318-19

ACI numbers are read from CIRSOC 201-2025 (C1), the SI mirror of ACI 318-19, where the clause was opened (9.6.1.2, 9.6.3.4, 10.6.1.1, 24.3.2). The rest are ACI 318-19 values from memory, marked [not re-read]. Example: C30/37 (fck = 30 MPa) against f'c = 30 MPa; reinforcement fyk = fy = 500 MPa.

| Topic | EN 1992-1-1 | ACI 318-19 | Stricter |
|---|---|---|---|
| Minimum flexural steel (beam) | max(0,26·fctm/fyk; 0,0013)·bt·d = 0,151 % | max(0,25√f'c/fy; 1,4/fy)·bw·d = 0,280 % (C1 9.6.1.2) | ACI, 1,86× (1,67× at C50) |
| Minimum shear steel | ρw,min = 0,08√fck/fyk = 0,088 %, in every beam (9.2.2(5)) | Av,min/(bw·s) = max(0,062√f'c; 0,35)/fyt = 0,070 % (C1 9.6.3.4), only where Vu > φ·0,083λ√f'c·bw·d, with exemptions (shallow beams, slabs, joists) | EC2: +25 %, and with no exemption |
| Shear strength without links, d = 500 mm, ρl = 1 % | vRd,c = 0,12·k·(100ρl·fck)^1/3 = 0,608 MPa (design) | Vc = 0,66·λs·ρw^1/3·√f'c = 0,636 MPa nominal, φVc = 0,477 MPa [not re-read] | ACI (EC2 is 28 % higher; 46 % at d = 1000 mm) |
| Shear with minimum links | VRd = VRd,s only (no concrete term) | Vc = 0,17λ√f'c (φVc = 0,70 MPa) plus Vs | EC2 needs more links just above VRd,c; ACI is more lenient up to ~2·Vc |
| Punching, interior 400 × 400 column, d = 200 mm, ρl = 1 % | vRd,c = 0,746 MPa on u1 = 4113 mm → 614 kN; with β = 1,15 → 534 kN concentric. With ρl = 0,5 %: 423 kN | vc = 0,33√f'c = 1,81 MPa on b0 = 2400 mm → Vc = 868 kN, φVc = 651 kN (independent of ρ; moment transfer handled separately by γv) [not re-read] | EC2 (by about 20 % at ρ = 1 %, 50 % at 0,5 %), though β and γv are not like for like |
| Punching maximum with reinforcement | vRd,max = 0,4·ν·fcd at u0 (4,22 MPa at C30) and, since A1:2014, ≤ 1,5·vRd,c at u1 | φ·0,5√f'c at d/2 with stirrups (φ·0,66√f'c with headed studs) [not re-read] | depends on ρ; EC2's kmax ties the cap to ρl |
| Column longitudinal steel | max(0,10NEd/fyd; 0,002Ac) to 0,04Ac (0,08 at laps). 400 × 400, NEd = 2000 kN: 460 mm² (0,29 %) | 0,01Ag to 0,08Ag (C1 10.6.1.1): 1600 mm² | ACI, about 3.5× at the minimum |
| Column ties | min(20φmin; b; 400), × 0,6 near beams/slabs and laps. Ø20 bars in a 400 column: 400 (240 at ends) | min(16db; 48dtie; b): 320 mm [not re-read] | ACI in the middle, EC2 at the ends |
| Cover (interior beam, Ø8 links) | cnom = cmin,dur + Δcdev = 15 + 10 = 25 mm (XC1, S4); 35 mm for XC3; 45–55 mm for XD/XS | 40 mm (beams/columns not exposed), 20 mm slabs, 50 mm exposed (bars ≥ No. 6) [not re-read] | ACI for interior, EC2 for chloride exposure |
| Crack control | Table 7.3N at the QP stress: σs = 200 MPa → s ≤ 250 mm; 280 MPa → 150 mm (wk 0,3) | s ≤ min(380(280/fs) − 2,5cc; 300(280/fs)) with fs = 2/3 fy = 333 MPa, cc = 50: 194 mm (C1 24.3.2) | similar; EC2 tighter at high stress, ACI at low |
| Deflection, span/depth | Table 7.4N (per d): simply supported 14 (ρ 1,5 %) to 20 (0,5 %); end span 18–26; interior 20–30; cantilever 6–8; (7.16a) gives ~39 at ρ = 0,3 % | Table 9.3.1.1 (per h, fy 420): l/16, l/18,5, l/21, l/8 for beams; l/20, 24, 28, 10 for one-way slabs; × (0,4 + fy/700) [not re-read] | EC2 for normal steel ratios; ACI for very lightly reinforced slabs (EC2's 7.16a grows without bound, which is why the UK caps 40K and DE 35K) |
| Minimum slab steel | 0,26fctm/fyk·b·d ≥ 0,0013bd (h = 200, d = 170 mm: 0,257 mm²/mm) | 0,0018·Ag (0,36 mm²/mm) [not re-read] | ACI, +40 % |
| Ductility limit in flexure | none explicit without redistribution (5.5(4) only with δ < 1); As,max = 0,04Ac | εt ≥ 0,004 (members with axial load < 0,10f'cAg), φ = 0,90 at εt ≥ εty + 0,003 | ACI |
| Slender columns | λlim = 20ABC/√n; nominal curvature or stiffness; creep through φef | k·lu/r ≤ 22 (sway), 34 + 12M1/M2 ≤ 40 (non-sway); moment magnifier; creep through βdns | method-dependent; EC2's creep term is explicit |

### 4.5 Rules a user could borrow

- From the UK NA, the l/d ≤ 40·K ceiling and the 310/σs ≤ 1,5 cap, for any code whose span/depth formula grows without bound at low ρ.
- From DE: l/d ≤ 35·K and ≤ 150·K²/l, plus the extra β values for wall ends (1,35) and wall corners (1,20) in punching, which the CEN Figure 6.21N leaves silent.
- From UK and DE, where the CEN text is silent or permissive, a limit on the shear benefit of high-strength concrete:
  - UK: C50/60 cap;
  - DE: ρl ≤ 0,5·fcd/fyd in punching.
- From EC2 into ACI-family codes:
  - the explicit creep factor φef in column slenderness;
  - the shift rule al = z·cotθ/2 tied to the strut angle;
  - durability covers by exposure and structural class.

---

## 5. SOURCES

| Id | Title | Edition | Issuer | URL | Kind | Access | What I checked |
|---|---|---|---|---|---|---|---|
| E1 | EN 1992-1-1, Eurocode 2: Design of concrete structures, Part 1-1 (Public.Resource.Org "Edict of Government" copy) | Dec 2004, incorporating corrigenda Jan 2008 and Nov 2010 | CEN; posted by Public.Resource.Org | https://www.phd.eng.br/wp-content/uploads/2015/12/en.1992.1.1.2004.pdf (index https://law.resource.org/pub/eu/eurocode.html) | legal (2) | free | NDP list; Table 2.1N; 3.1.6; Table 3.1; 3.1.7(3); 4.4.1 Table 4.4N; 5.2; 5.5(4); 5.8.3.1, 5.8.3.2, 5.8.3.3, 5.8.4, 5.8.8.2, 5.8.8.3, 5.8.9; 6.1 and Figure 6.1 (page rendered); 6.2.2, 6.2.3; 6.3.2; 6.4.3–6.4.5, Table 6.1, Figure 6.21N; 7.3.3 Tables 7.2N/7.3N, (7.6N); 7.4.2 (7.16), (7.17), Table 7.4N; 8.2, 8.3 Table 8.1N, 8.4.2, 8.4.4 (8.6), 8.7.3 Table 8.3; 9.2.1.1–9.2.1.5; 9.2.2; 9.2.3; 9.3.1.1, 9.3.1.2; 9.5.2, 9.5.3; 9.6.2–9.6.4; 9.7; Annex B (B.1–B.9, B.2) |
| E2 | DIN EN 1992-1-1:2011-01 (German version of EN 1992-1-1:2004 + AC:2010), in Nds. MBl. Nr. 37 g/2012, Anlagenband | 2011-01 text, gazette 30 Oct 2012 | DIN / State of Lower Saxony | https://www.niedersachsen.de/download/80807/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37g.pdf | official (3) | free | Table 2.1N; λ, η; CEN notes with recommended values (0,44, 0,18/γc, 0,035, 1 ≤ cotθ ≤ 2,5, 0,26, 0,08, 0,75d, 0,10NEd, 0,002Ac, 20ABC, l0/400, h/30, 0,4·ν·fcd); Tables 7.2N, 7.3N, 7.4N; 2,25; 132 − φ; α6; Kr; β = 0,35 + fck/200; B.8 |
| E3 | DIN EN 1992-1-1/NA:2011-01, German National Annex, same gazette | 2011-01 | DIN / Lower Saxony | as E2 | official (3) | free | NDPs to 3.1.6, 5.5(4), 5.8.3.1, 6.2.2(1), 6.2.3(2), (3), 6.4.3(6), 6.4.4(1), 6.4.5(3), (4), 7.4.2(2) + NCI caps, 8.2(2), 9.2.1.1(1), 9.2.2(5), (6), 9.3.1.1(3), 9.3.1.2(2), 9.5.2(1)–(3), 9.5.3(3), 9.6.2, 9.6.3 |
| U1 | NA to BS EN 1992-1-1:2004, UK National Annex, incorporating National Amendment No. 1 (PRO copy) | first ed. Dec 2005; Amd 1 Dec 2009 (BSI 2009) | BSI; Public.Resource.Org via archive.org | https://archive.org/details/bs.na.en.1992.1.1.2004 | legal (2) | free | Table NA.1 (UK decision and CEN recommendation) for 2.4.2.4, 3.1.2(2)P, 3.1.6, 5.5(4), 5.8.3.1, 6.2.2(1), (6), 6.2.3(2), (3), 6.2.4, 6.4.3(6), 6.4.4(1), 6.4.5(3), (4), 7.3.1(5), 7.4.2(2), 8.2(2), 8.3(2), 9.2.1.1, 9.2.1.2(1), 9.2.1.4(1), 9.2.2(4)–(8), 9.3.1.1(3), 9.5.2, 9.5.3(3), 9.6.2, 9.6.3, 9.7; Table NA.4 (wmax); Table NA.5 and Notes 4–6 (1,5 and 40K); Tables NA.6a/b |
| W1 | Eurocode 2: Background & Applications, Design of concrete buildings, Worked examples (Biasioli, Mancini, Just, Curbach, Walraven et al.) | Report EUR 26566 EN, 2014 | European Commission JRC | https://law.resource.org/pub/eu/eurocode/guidance/1110_WS_EC2.pdf | worked example (2) | free | γc, γs; fyd, εyd; balanced x = 0,45d; cotθ range; ρw,min; sl,max; As,min 0,26fctm/fyk; al; CRd,c, vmin; β = 1,15; vRd,max 0,4·ν·fcd at u0; u1 = 2(c1 + c2) + 4πd; λlim; k for beams θ/M = l/(2EI); nbal; Kφ; 0,10NEd/fyd; scl,tmax; (7.16) with K = 1,3 |
| J1 | The Second Generation Eurocodes, key changes and benefits through design examples: EN 1992 (A. Pérez Caldentey) | workshop 3–5 June 2025 | JRC / CEN TC250 | https://eurocodes.jrc.ec.europa.eu/sites/default/files/2025-08/2025_2G-Eurocodes-Workshop_EN1992_Final_website.pdf | official commentary (2) | free | list of key changes to 1-1 and 1-2 (shear CSCT, punching, brittleness factor, εc0/εcu, reference age, ERCs, cracking model, deflection, development length, headed bars, Annex A factors, new annexes) |
| D1 | DS/EN 1992-1-1 DK NA:2024 (rev. 2024-02-01) | 2024 | Danish Standards / Bygningsreglementet | https://bygningsreglementet.dk/media/rtdfjh4m/ds-en-1992-1-1-dk-na-2024_2024-07-01-a.pdf | official (3) | free | Table 2.1Na NA (γc 1,45·γ0·γ3, γs 1,20·γ0·γ3); 3.1.6 unchanged; 5.8.5(1) nominal stiffness only; vmin 0,051/γc; cotθ limits; ρw,min 0,063√fck/fyk; 6.4.3(6), 6.4.5(3), 9.5.2 unchanged |
| T1 | Eurocode 2 webinar course, Lecture 1: Introduction and background | Autumn 2017 | The Concrete Centre | https://concretecentre.com/TCC/media/TCCMediaLibrary/PDF%20attachments/Lecture-1-Intro-and-background.pdf | handbook (2) | free | φmin 8 mm (text), 12 mm (UK NA) |
| T2 | Punching shear (Eurocode 2 web guidance) | current | The Concrete Centre | https://concretecentre.com/Codes/Eurocode-2/Punching-Shear.aspx | handbook (2) | free | β 1,15/1,4/1,5 and their conditions; vRd,cs; fywd,ef; Asw per perimeter; 1,5d from uout |
| T3 | How to design concrete structures using Eurocode 2: Beams; Columns (Moss, Brooker) | 2006 (1st ed.) | The Concrete Centre | seen via https://www.scribd.com/doc/288800555/How2-Columns-FINAL and search excerpts of How2 Beams | thirdParty (1) | third-party upload | K' = 0,208 at δ = 1 and the UK habit of K' ≤ 0,168; M01 + 0,5M2 term; z ≤ 0,95d |
| X1 | Punching shear, circular internal column | current | eurocodeapplied.com | https://eurocodeapplied.com/design/en1992/punching-shear-circular-internal-column | thirdParty (1) | free | kmax added to 6.4.5(1) by A1:2014, recommended 1,5; vRd,max change at AC:2010; NDP options |
| X2 | Catalogue entries: NA+A2:14 to BS EN 1992-1-1:2004+A1:2014; NA to BS EN 1992-1-1:2023 | 2015 publication; 2026 effective date | BSI and resellers | https://knowledge.bsigroup.com/products/uk-national-annex-to-eurocode-2-design-of-concrete-structures-general-rules-and-rules-for-buildings ; https://www.en-standard.eu/na-a2-14-to-bs-en-1992-1-1-2004-a1-2014-uk-national-annex-to-eurocode-2-design-of-concrete-structures-general-rules-and-rules-for-buildings/ | thirdParty (1) | free listing | existence, scope of changes (punching, ductility, plain-concrete creep), effective date of the 2023 NA (not verified beyond the listing) |
| X3 | Overview of second order effects (concrete column, EC2) | 2025 docs | Trimble Tekla | https://support.tekla.com/doc/tekla-structural-designer/2025/ref_overviewofsecondordereffectscolumnsec2 | thirdParty (1) | free | 6.1(4) minimum moment in column design (search excerpt) |
| C1 | CIRSOC 201-2025 (SI mirror of ACI 318-19), repo markdown | 2025 | INTI-CIRSOC | `docs/codes/CIRSOC/markdown/cirsoc-201-2025` | official (3) | in repo | 9.6.1.2 (As,min), 9.6.3.4 (Av,min), 10.6.1.1 (column 1–8 %), 24.3.2 (crack spacing) |

Downloaded copies are in `scratchpad/codes-audit/_dl-ec2/` (EN 1992-1-1 PRO copy and text, UK NA PRO copy and text, Nds. MBl. 37g with DIN EN 1992-1-1 and its NA, DK NA 2024, JRC EUR 26566, JRC 2G slides). They are kept only to cross-check values; no code text is reproduced here beyond single values and clause numbers.

### Sources looked for and not obtained

- The current UK NA (NA+A2:2014) and PD 6687-1: paid. UK rows rest on the 2009 NA copy.
- EN 1992-1-1:2023 and the UK NA to it: paid (third-party copies exist per the RELEVAMIENTO; not opened).
- The Concrete Centre *How to design* and *Worked Examples to Eurocode 2* PDFs: not found on an official host; seen only as third-party uploads. TCC Lecture 6 (deflection and crack control) returned 404.
- The French, Italian, Spanish, Dutch, Polish, Irish, Czech, Slovak and Maltese annexes: not opened in this pass.
- ACI 318-19 itself: not opened; values come from the CIRSOC 201-2025 mirror where marked, otherwise from memory and marked [not re-read].
