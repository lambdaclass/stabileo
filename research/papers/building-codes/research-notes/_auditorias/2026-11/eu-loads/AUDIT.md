# AUDIT: European load codes (EN 1990, EN 1991-1-1/-1-3/-1-4, EN 1998-1) and UK National Annexes

Repository audited: `stabileo-code-audit` (read only), web/src/lib/codes/eurocode/*, code-profiles/profiles/loads/en-1990-1991*.json, code-profiles/adapters/{combinations,occupancies}.ts, codes/families/{partitions,stacks,occupancy-tables}.ts. There is no Rust in `engine/src` for this family: every EN/UK load rule lives in TypeScript.

Date of the audit: 29 Nov 2026. Auditor: Claude agent (one reading). Source ids (S1…S27) are listed in SOURCES.md.

## How to read the verdicts

- Weight: official text 3; legal repository or university 2; handbook, official commentary or worked example 2; faithful third-party copy (header and edition visible) 2; third party of unclear provenance 1. A source that states a *different* value is listed with a minus sign and does not add weight.
- **OK**: our value equals the code's, total weight ≥ 6, with at least one legal or official source.
- **UNVERIFIED (match)**: every source read agrees with our value, but the weight is below 6. This is not a defect. It means the value still needs more sources before it can be marked `checked`.
- **UNVERIFIED**: not confirmed in any source read, or it depends on a text I could not get (the UK NA to BS EN 1991-1-1 and the UK NA to BS EN 1991-1-4 are "dark" on archive.org).
- **MISMATCH**: the code text says something else. This includes wrong clause citations, marked "(cite)".
- **OUTDATED EDITION**: the value is right for the edition cited, but a newer edition or amendment exists.

Copies of the EN texts. EN 1990 (S1, S2), EN 1991-1-1 (S3, S4), EN 1991-1-3 (S5) and EN 1991-1-4 (S6) were read in Public.Resource.Org copies, which are legal (weight 2). For EN 1990 and EN 1991-1-1 a second faithful copy was also read. EN 1998-1 was read in a CEN-headed copy hosted by ULB (S7, weight 2). Recommended values that the EN marks by underlining (Table 6.2) were read from rendered page images of both copies, because text extraction loses the underline.

## A. Combinations: EN 1990 (profile `en-1990-1991.json`, `basis.ts`)

| # | file:line | What | Ours | Code clause | Sources (kind, weight) | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| A1 | en-1990-1991.json:21 | γG,sup (STR, set B) | 1.35 | EN 1990 Table A1.2(B) Note 2 | S1 legal 2, S2 3P 2, S14 hb 2, S17 off.comm. 2 | 8 | OK | The 2G Annex A keeps γG = 1.35 as an NDP (S17). |
| A2 | :22 | γG,inf | 1.00 | Table A1.2(B) Note 2 | S1, S2, S14, S17 | 8 | OK | |
| A3 | :23 | γQ (leading and accompanying) | 1.5 | Table A1.2(B) Note 2 | S1, S2, S14, S17 | 8 | OK | γQ = 0 where favourable is handled by `notActing`. |
| A4 | :25 | ξ (reduction on unfavourable G in 6.10b) | 0.85 | Table A1.2(B) Note 2 | S1, S2, S17 (2G: ξ = 0.85 NDP in γG,stb) | 6 | OK | The choice between 6.10 and 6.10a/6.10b is itself an NDP (Note 1). Stabileo always uses 6.10a/b. |
| A5 | :31 | ψ cat. A | 0.7/0.5/0.3 | EN 1990 Table A1.1 | S1, S2, S8 (UK same value) legal 2, S19 3P 1 | 7 | OK | |
| A6 | :32 | ψ cat. B | 0.7/0.5/0.3 | Table A1.1 | S1, S2, S8, S19 | 7 | OK | |
| A7 | :33 | ψ cat. C | 0.7/0.7/0.6 | Table A1.1 | S1, S2, S8, S19 | 7 | OK | |
| A8 | :34 | ψ cat. D | 0.7/0.7/0.6 | Table A1.1 | S1, S2, S8, S19 | 7 | OK | |
| A9 | :35 | ψ cat. E | 1.0/0.9/0.8 | Table A1.1 | S1, S2, S8, S19 | 7 | OK | |
| A10 | :36 | ψ cat. F | 0.7/0.7/0.6 | Table A1.1 | S1, S2, S8 | 6 | OK | No F occupancy row is offered, so the row is never used. |
| A11 | :37 | ψ cat. G | 0.7/0.5/0.3 | Table A1.1 | S1, S2, S8 | 6 | OK | Same as A10. |
| A12 | :38 | ψ cat. H (roofs) | 0/0/0 | Table A1.1 | S1, S2, S19 | 5 | UNVERIFIED (match) | |
| A13 | :39 | ψ snow, H ≤ 1000 m | 0.5/0.2/0 | Table A1.1 | S1, S2, S8, S14, S19 | 9 | OK | |
| A14 | :40 | ψ snow, H > 1000 m | 0.7/0.5/0.2 | Table A1.1 | S1, S2, S19 | 5 | UNVERIFIED (match) | Finland, Iceland, Norway and Sweden take this row at any altitude. The `eurocode` family does not model that (see FINDINGS F15). |
| A15 | :41 | ψ wind | 0.6/0.2/0 | Table A1.1 | S1, S2, S19 | 5 | UNVERIFIED (match) | |
| A16 | :42 | ψ temperature | 0.6/0.5/0 | Table A1.1 | S1, S2, S19 | 5 | UNVERIFIED (match) | Not used: the EN family binds no thermal role. |
| A17 | :45 | Roof imposed load not combined with snow or wind | [Lr,S],[Lr,W] | EN 1991-1-1 3.3.2(1) | S3 legal 2, S4 3P 2, S8 (footnote a to Table NA.A1.1 points to 3.3.2(1)) 2 | 6 | OK | |
| A18 | :46 | Variable actions dropped where favourable (`notActing`) | true | EN 1990 Table A1.2(B) Note 2 (γQ = 0 favourable) | S1, S2, S8 Note 4 | 6 | OK | |
| A19 | :17 | H (earth pressure) and F (fluid) treated as permanent, at γG | mapping | EN 1990 4.1.1; EN 1997 | none read | 0 | UNVERIFIED | A design choice, and the app says so (`loads.ec.combo.hfAsPermanent`). EN 1990 4.1.1 allows water pressure to be permanent or variable. |
| A20 | basis.ts:34 | Altitude threshold for the snow ψ row | 1000 m | Table A1.1 | S1, S2, S8 | 6 | OK | |
| A21 | basis.ts:48-54 | L takes the ψ of the floor category; with several categories and no floor known, the largest | rule | EN 1991-1-1 3.3.1(2)P (all imposed loads in a load case are one action) | S3, S4, S13 hb 2 | 6 | OK | |
| A22 | basis.ts:106-110 | Accompanying L at ψ/αn (only one of ψ and αn applies) | rule | EN 1991-1-1 3.3.2(2)P | S3, S4 | 4 | UNVERIFIED (match) | The cite in `loads.ec.reduction.alphaNWithPsi` (§3.3.2(2)P) is right. |
| A23 | basis.ts:125-129 | Expression 6.10a: γG·G + γQ·ψ0·Q for every variable action | rule | EN 1990 6.4.3.2(3), eq. (6.10a) | S1, S2, S14 | 6 | OK | The 6.10a sets with all permanent actions favourable are dropped. They are covered by 6.10b with γG,inf. |
| A24 | basis.ts:126-135 | Expression 6.10b: ξ·γG,sup on unfavourable G only, γG,inf not reduced | rule | eq. (6.10b) | S1, S2, S14, S8 (UK form 0.925·1.35 Gsup + 1.00 Ginf) | 8 | OK | |
| A25 | basis.ts:137-143 | Seismic combination G + AEd + Σψ2·Q (no wind) | rule | EN 1990 6.4.3.4, eq. (6.12b); EN 1998-1 3.2.4(1)P | S1, S2, S7 | 6 | OK | |
| A26 | basis.ts:160-164 | Characteristic SLS: G + Qk,1 + Σψ0·Qk,i | rule | EN 1990 6.5.3, eq. (6.14b) | S1, S2 | 4 | UNVERIFIED (match) | |
| A27 | basis.ts:165-168 | Frequent SLS: G + ψ1·Qk,1 + Σψ2·Qk,i | rule | eq. (6.15b) | S1, S2 | 4 | UNVERIFIED (match) | |
| A28 | basis.ts:171-173 | Quasi-permanent SLS: G + Σψ2·Qk,i | rule | eq. (6.16b) | S1, S2 | 4 | UNVERIFIED (match) | |
| A29 | basis.ts:122,138,150,159 | Clauses cited: 6.4.3.2, 6.4.3.4, 6.5.3, EN 1991-1-1 3.3.2(1) | cites | — | S1, S2, S3 | 6 | OK | |

## B. UK National Annex to BS EN 1990 (profile `en-1990-1991-uk.json`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| B1 | en-1990-1991-uk.json:19 | ξ | 0.925 | NA to BS EN 1990 NA.2.2.3.2, Table NA.A1.2(B) | S8 legal 2, S13 hb 2, S14 hb 2 | 6 | OK | The UK NA allows either 6.10 or 6.10a/b (Note 1). |
| B2 | (inherited) | γG,sup / γG,inf / γQ | 1.35/1.00/1.5 | Table NA.A1.2(B) | S8, S13, S14 | 6 | OK | |
| B3 | :22 | ψ cat. H (roofs) | 0.7/0/0 | Table NA.A1.1 | S8, S14, S15 hb 2, S19 | 7 | OK | |
| B4 | :22 | ψ snow, H > 1000 m | **0.5/0.2/0** | Table NA.A1.1 | S8: **0.70/0.50/0.20**; S15: 0.7/0.5/0.2; S19: −(states 0.5/0.2/0) | 4 against ours | **MISMATCH** | The UK NA keeps two snow rows. Ours overrides the >1000 m row with the ≤1000 m values. The official text rules over S19. |
| B5 | :22 | ψ wind | 0.5/0.2/0 | Table NA.A1.1 | S8, S13, S14, S15, S19 | 9 | OK | |
| B6 | (inherited) | ψ snow ≤ 1000 m | 0.5/0.2/0 | Table NA.A1.1 | S8, S13, S14, S15 | 8 | OK | |
| B7 | (inherited) | ψ cat. A–G | as EN | Table NA.A1.1 | S8, S14, S15 | 6 | OK | |
| B8 | (inherited) | ψ temperature | 0.6/0.5/0 | Table NA.A1.1 | S8, S15 | 4 | UNVERIFIED (match) | Not used. |

## C. Imposed loads: EN 1991-1-1 (profile rows, `imposed.ts`, `roof-live.ts`, `partitions.ts`)

| # | file:line | What | Ours q / Q | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | en-1990-1991.json:56 | A floors | 2.0 / 2.0 | Table 6.2 (underlined) | S3, S4 | 4 | UNVERIFIED (match) | Range 1.5–2.0 / 2.0–3.0. The DK NA (S11) chose 1.5/2.0, a national choice. |
| C2 | :57 | A stairs | 2.0 / 2.0 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | 6.3.1.2(2): increase where needed. |
| C3 | :58 | A balconies | 2.5 / 2.0 | Table 6.2 | S3, S4, S11 official 3 (A5 2.5/2.0) | 7 | OK | |
| C4 | :59 | B offices | 3.0 / 4.5 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | The 2G EN 1991-1-1:2025 gives 3.0 / **3.0** (S16). |
| C5 | :60 | C1 | 3.0 / 4.0 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | |
| C6 | :61 | C2 | 4.0 / 4.0 | Table 6.2 (Qk "(4,0)") | S3, S4 | 4 | UNVERIFIED (match) | |
| C7 | :62 | C3 | 5.0 / 4.0 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | |
| C8 | :63 | C4 | 5.0 / 7.0 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | |
| C9 | :64 | C5 | 5.0 / 4.5 | Table 6.2 | S3, S4 | 4 | UNVERIFIED (match) | |
| C10 | :65 | D1 general retail | **5.0** / 4.0 | Table 6.2: qk range 4.0–5.0, **4.0 underlined**; Qk (4.0) | S3, S4, S11 (DK D1 4.0/4.0) | 7 against ours | **MISMATCH** | Recommended qk = 4.0 kN/m². 5.0 is the top of the range. Conservative by 25%. |
| C11 | :66 | D2 department stores | 5.0 / 7.0 | Table 6.2 | S3, S4, S11 (D2 5.0/7.0) | 7 | OK | |
| C12 | :67 | E1 storage | 7.5 / 7.0 | Table 6.4 | S3, S4, S11 | 7 | OK | |
| C13 | :67 | E1 marked `noReduction` (no αA) | no αA | 6.3.1.2(10) Note 1: αA "for categories A to E" | S3, S4 | 4 | MISMATCH (conservative) | αn is limited to A–D (6.3.1.2(11)), αA is not. The message `loads.ec.reduction.notAllowed` says "αA and αn apply to categories A to D", which is wrong for αA. |
| C14 | :68 | H roof (not accessible) | 0.4 / 1.0 | Table 6.10 Note 1 | S3, S4, S16 (2G keeps 0.4/1.0) | 6 | OK | Note 3: qk may act on A = 10 m² (recommended). Stabileo loads the whole roof, which is conservative. |
| C15 | roof-live.ts:10 | EN roof live load | 0.4 | Table 6.10 | S3, S4, S16 | 6 | OK | |
| C16 | imposed.ts:35-38 | αA = 5/7·ψ0 + A0/A ≤ 1.0 | formula | 6.3.1.2(10) eq. (6.1) | S3, S4, S16 (2G worked example: A = 54 m² → 0.69, consistent) | 6 | OK | |
| C17 | imposed.ts:28 | A0 | 10 m² | eq. (6.1) | S3, S4, S16 | 6 | OK | |
| C18 | imposed.ts:37 | αA ≥ 0.6 for C and D | 0.6 | eq. (6.1) restriction | S3, S4 | 4 | UNVERIFIED (match) | |
| C19 | imposed.ts:40-42 | αn = (2 + (n−2)ψ0)/n for n > 2 | formula | 6.3.1.2(11) eq. (6.2) | S3, S4, S16 (2G table: n = 3 → 0.900, 4 → 0.850, consistent) | 6 | OK | |
| C20 | imposed.ts:27 | ψ0 used in αA/αn | 0.7 | EN 1990 Table A1.1 (A–D) | S1, S2, S8 | 6 | OK | Valid because A–D all have ψ0 = 0.7. |
| C21 | imposed.ts:26,51-53 | αn only for columns | rule | 6.3.1.2(11) "columns and walls" | S3, S4 | 4 | UNVERIFIED (match) | Walls are not an element kind, so they never get αn. |
| C22 | partitions.ts:24 | Movable partitions 0.5/0.8/1.2 kN/m² for ≤1.0/2.0/3.0 kN/m of wall | values | 6.3.1.2(8) | S3, S4 | 4 | UNVERIFIED (match) | The 2G edition gives 0.4 kN/m² for ≤1 kN/m (S16). |
| C23 | partitions.ts:8 | "The UK annex keeps the clause" | claim | NA to BS EN 1991-1-1 | none (UK NA not obtained) | 0 | UNVERIFIED | |
| C24 | family.ts:45-50 | Qk acting alone, cited as **6.2.1(4)** | cite | 6.2.1(3)P and 6.3.1.2(3) | S3, S4 | 4 | MISMATCH (cite) | 6.2.1(4) is the αA clause. |
| C25 | family.ts:39-40 | Section labels (Table 6.2, Table 6.10, 6.3.1.2(8), (10), (11), 6.2.1(1), §5/Annex A) | cites | — | S3, S4 | 4 | UNVERIFIED (match) | All correct. |

## D. UK NA to BS EN 1991-1-1 (profile rows, `imposed.ts`, `roof-live.ts`)

The UK NA to BS EN 1991-1-1 (2005) is withdrawn from public view on archive.org ("dark"). Only one secondary source with values was found: the Concrete Centre lecture (S14). Its index entries are in BIP 2199 (S15).

| # | file:line | What | Ours q / Q | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| D1 | uk.json:28 | A1 self-contained dwellings | 1.5 / 2.0 | Table NA.3 | S14 | 2 | UNVERIFIED (match) | |
| D2 | :29 | A3 hotel bedrooms, wards, toilets | 2.0 / 2.0 | Table NA.3 | S14 | 2 | UNVERIFIED (match) | |
| D3 | :30 | A5 balconies, single-family | 2.5 / 2.0 | Table NA.3 | S14 | 2 | UNVERIFIED (match) | A6/A7 (hostels, hotels: same as the room served, ≥ 3.0 / ≥ 4.0) are not offered (S14 lists A7 4.0 min). |
| D4 | :31 | B1 offices, general | 2.5 / 2.7 | Table NA.3 | S14 | 2 | UNVERIFIED (match) | |
| D5 | :32 | B2 offices at or below ground floor | 3.0 / 2.7 | Table NA.3 | none | 0 | UNVERIFIED | |
| D6 | :33 | C11 dining, cafés | 2.0 / 3.0 | Table NA.3 | none | 0 | UNVERIFIED | |
| D7 | :34 | C13 classrooms | 3.0 / 3.0 | Table NA.3 | none | 0 | UNVERIFIED | |
| D8 | :35 | C21 fixed seating | 4.0 / 3.6 | Table NA.3 | none | 0 | UNVERIFIED | |
| D9 | :36 | C41 dance halls, gyms, stages | 5.0 / 3.6 | Table NA.3 | none | 0 | UNVERIFIED | |
| D10 | :37 | C51 assembly without fixed seats | 5.0 / 3.6 | Table NA.3 | S14 ("C5") | 2 | UNVERIFIED (match) | |
| D11 | :38-39 | D1 / D2 shopping | 4.0 / 3.6 | Table NA.3 | S14 ("D1/2") | 2 | UNVERIFIED (match) | |
| D12 | :40, roof-live.ts:12 | H roof: 0.6 for α < 30°, 0.6(60−α)/30 for 30–60°, 0 for ≥ 60°; Qk 0.9 | values | Table NA.7 | none (S15 lists only the title) | 0 | UNVERIFIED | |
| D13 | imposed.ts:44 | UK αA = 1 − A/1000 ≥ 0.75 | formula | NA.2.5, eq. NA.1 | S14; S13 names NA.2.5 | 2 | UNVERIFIED (match) | |
| D14 | imposed.ts:45-49 | UK αn = 1.1 − n/10 (1 ≤ n ≤ 5), 0.6 (6–10), 0.5 (> 10) | formula | NA.2.6, eq. NA.2 | S14; S13 names NA.2.6 | 2 | UNVERIFIED (match) | S14: "use either αA or αn". Stabileo picks one by element kind, which agrees. |

## E. Snow: EN 1991-1-3 and UK NA (`snow.ts`, `inputs.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| E1 | snow.ts:11 | Ce windswept / normal / sheltered (EN) | 0.8 / 1.0 / 1.2 | 5.2(7), Table 5.1 | S5 legal 2, S20 3P 1 | 3 | UNVERIFIED (match) | 5.2(7): Ce = 1.0 "unless otherwise specified". |
| E2 | snow.ts:11, :48 | Same Ce choice offered for the **UK** | 0.8–1.2 | UK NA.2.15: **Ce = 1.0 for all topographies** | S9 legal 2 | 2 | **MISMATCH** | "Windswept" lowers UK roof snow by 20%. |
| E3 | snow.ts:13-16 | μ1(α): 0.8 (0–30°), 0.8(60−α)/30, 0 (≥ 60°) | formula | Table 5.2 | S5, S16 (0.8 flat, 2G) | 4 | UNVERIFIED (match) | |
| E4 | snow.ts:64 | μ1 not below 0.8 where sliding is prevented | rule | 5.3.2(2), 5.3.3(2) | S5, S20 | 3 | UNVERIFIED (match) | |
| E5 | snow.ts:25 | Duopitch cases (i) μ1/μ1, (ii) 0.5μ1/μ1, (iii) μ1/0.5μ1 (EN) | factors | 5.3.3, Figure 5.3 | S5, S21 3P 1 | 3 | UNVERIFIED (match) | |
| E6 | snow.ts:25, :91 | Same EN cases used for the **UK** | factors | UK NA.2.17, Figure NA.2, Table NA.1 | S9 | 2 | **MISMATCH** | UK drifted cases: one slope loaded at μ1 = 0.8 (0–15°), 0.8 + 0.4(α−15)/15 (15–30°), 1.2(60−α)/30 (30–60°), 0 (≥ 60°); the other slope **zero**. |
| E7 | snow.ts:22 | s = μ·Ce·Ct·sk | formula | 5.2(3)a, eq. (5.1) | S5, S16 | 4 | UNVERIFIED (match) | |
| E8 | inputs.ts:71 | Ct default | 1.0 | 5.2(8) | S5, S9 (NA.2.16 "1,0 … as recommended"), S16 | 6 | OK | The UK NA fixes Ct = 1.0 for all roofs, yet the UK path lets the user type Ct (FINDINGS F12). |
| E9 | snow.ts:18-20 | UK sk = 0.15 + (0.1Z + 0.05) + (A − 100)/525 | formula | UK NA.2.8, eq. NA.1 (as corrected by corrigendum No. 1: A − 100) | S9 | 2 | UNVERIFIED (match) | |
| E10 | snow.ts:19 | UK: A not taken below 100 m | max(A,100) | NA.2.8 gives no such floor. Only "for coastal sites below 100 m" *with unusual local conditions* is the map value used without altitude modification | S9 | 2 | MISMATCH (conservative) | Zone 1 at sea level: formula 0.11 kN/m², ours 0.30. The test `actions.switch-on.test.ts:64` pins the floor. |
| E11 | snow.ts:35 | Cite NA.2.8 | cite | — | S9 | 2 | UNVERIFIED (match) | Correct. |
| E12 | snow.ts:74-77 | Cites 5.2, Table 5.1, 5.2(8), Table 5.2, 5.3.2/5.3.3 | cites | — | S5 | 2 | UNVERIFIED (match) | Correct for EN. For the UK, 5.3.3 is replaced by NA.2.17. |
| E13 | (missing) | Scope limit: sites ≤ 1500 m | none | 1.1(2); UK NA.2.1 | S5, S9 | 4 | UNVERIFIED | Not checked by the app (FINDINGS F13). |
| E14 | basis.ts:53, seismic.ts:97 | Snow ψ by altitude from the snow input | rule | EN 1990 Table A1.1 | S1, S2 | 4 | UNVERIFIED (match) | |

## F. Wind: EN 1991-1-4 and UK NA (`wind.ts`, `inputs.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| F1 | wind.ts:8-10 | z0 / zmin, categories 0–IV | 0.003/1, 0.01/1, 0.05/2, 0.3/5, 1.0/10 m | 4.3.2, Table 4.1 | S6 legal 2, S22 3P 1 (z0,II) | 3 | UNVERIFIED (match) | |
| F2 | wind.ts:11 | zmax | 200 m | 4.3.2(1) | S6, S22 | 3 | UNVERIFIED (match) | Above 200 m the app clamps; EN does not cover it. |
| F3 | wind.ts:12 | ρ (EN) | 1.25 kg/m³ | 4.5(1) Note 2 | S6, S22, S21 | 4 | UNVERIFIED (match) | |
| F4 | wind.ts:12 | ρ (UK) | 1.226 kg/m³ | UK NA to 4.5(1) | S14 | 2 | UNVERIFIED (match) | |
| F5 | wind.ts:14 | kr = 0.19(z0/0.05)^0.07 | formula | eq. (4.5) | S6, S22 | 3 | UNVERIFIED (match) | |
| F6 | wind.ts:16-19 | cr(z) = kr·ln(z/z0), cr(zmin) below zmin | formula | eq. (4.4) | S6, S22 | 3 | UNVERIFIED (match) | |
| F7 | wind.ts:21-24 | Iv = kI/(c0·ln(z/z0)), kI = 1.0 | formula | 4.4(1) Note 2, eq. (4.7) | S6 | 2 | UNVERIFIED (match) | |
| F8 | wind.ts:32-35 | qp = [1 + 7Iv]·½ρ·vm² | formula | 4.5(1) Note 1, eq. (4.8) | S6, S22 | 3 | UNVERIFIED (match) | |
| F9 | wind.ts:39-44 | cpe,10 D/E: +0.7/−0.3 (h/d ≤ 0.25), +0.8/−0.5 (1), +0.8/−0.7 (≥ 5), linear between | table | 7.2.2(2) Note 1, Table 7.1 | S6, S22 (DIN NA, same values at 1 and 0.25) | 3 | UNVERIFIED (match) | For h/d > 5 EN sends to 7.6–7.8 (Note 2). The app clamps instead. |
| F10 | wind.ts:46-49 | Lack of correlation 0.85 (h/d ≤ 1) to 1.0 (h/d ≥ 5) | factor | 7.2.2(3) Note | S6 | 2 | UNVERIFIED (match) | Applied only to walls, as recommended in 5.3(5) Note. |
| F11 | wind.ts:51-56, 125 | ze per Figure 7.4; leeward at qp(h) | rule | 7.2.2(1) and Note | S6, S22 | 3 | UNVERIFIED (match) | For h > 2b the app uses ze = z continuously in the middle part, a fine-strip version of Figure 7.4. |
| F12 | inputs.ts:68 | cdir = cseason = 1.0 | 1.0 | 4.2(2)P Notes 2–3 | S6, S22 | 3 | UNVERIFIED (match) | |
| F13 | wind.ts:88 | c0 default | 1.0 | 4.3.1(1) Note 1 | S6 | 2 | UNVERIFIED (match) | |
| F14 | wind.ts:89, 109 | cscd = 1 by default (the app states it) | 1.0 | 6.2(1)a: h < 15 m; c: framed buildings with walls, < 100 m and h < 4d | S6 | 2 | UNVERIFIED | Valid only within 6.2(1)a–c. There is no height check (FINDINGS F11). |
| F15 | wind.ts:58 | UK calt = 1 + 0.001·A | formula | UK NA eq. NA.2a (conservative for all z) | S14 (qb with calt), S23 (no formula) | 2 | UNVERIFIED (match) | The refined NA.2b form 1 + 0.001A(10/z)^0.2 is not used. That is conservative. |
| F16 | wind.ts:64-66 | UK vb,0 = vb,map·calt | formula | UK NA (cited NA.2.4) | S14 | 2 | UNVERIFIED | Clause number not checked. The UK NA text is dark on archive.org. |
| F17 | wind.ts:88-98 | UK peak pressure from EN Table 4.1 categories and the log law | method | UK NA: sea/country/town terrain by distance from shore and town edge; ce(z) (Figures NA.7, NA.8) or cr(z) method | S23, S14 ("ce(z) town or country") | — | UNVERIFIED (risky) | The app discloses it (`loads.ec.wind.ukRecommendedProfile`). The size of the error is not known without the NA (FINDINGS F5). |
| F18 | wind.ts:100-104 | Cites 4.2, Table 4.1, 4.3.2, 4.4, 4.5, 7.2.2, Table 7.1, 5.3 | cites | — | S6 | 2 | UNVERIFIED (match) | Correct. |
| F19 | family.ts:63 | Wind dialog defaults basicSpeed 45, exposure 'B' | ASCE-like | — | — | — | OK | Not an EN value. `planEcWind` reads `codeInputs`, not these (auto-loads-memory.ts:151-163). Harmless but misleading. |

## G. Seismic: EN 1998-1 (`seismic.ts`, `family.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| G1 | seismic.ts:15-17 | Type 1 S/TB/TC/TD for A–E | 1.0/.15/.4/2.0; 1.2/.15/.5/2.0; 1.15/.2/.6/2.0; 1.35/.2/.8/2.0; 1.4/.15/.5/2.0 | 3.2.2.2(2)P, Table 3.2 | S7 3P 2, S18 off.comm. 2 (row B only), S10 (UK NA reproduces the recommendation; text garbled) | 4 | UNVERIFIED (match) | |
| G2 | seismic.ts:19-21 | Type 2 S/TB/TC/TD | 1.0/.05/.25/1.2; 1.35/.05/.25/1.2; 1.5/.1/.25/1.2; 1.8/.1/.3/1.2; 1.6/.05/.25/1.2 | Table 3.3 | S7 | 2 | UNVERIFIED (match) | |
| G3 | seismic.ts:24 | γI classes I–IV | 0.8/1.0/1.2/1.4 | 4.2.5(5)P Note | S7, S10 legal 2, S18 (class II = 1.0) | 6 | OK | |
| G4 | seismic.ts:25 | Ct | 0.085 steel MRF, 0.075 RC MRF (and eccentrically braced steel), 0.050 other | 4.3.3.2.2(3), eq. (4.6) | S7 | 2 | UNVERIFIED (match) | The alternative Ct = 0.075/√Ac for walls (eq. 4.7) is not offered. |
| G5 | seismic.ts:26 | β (lower bound) | 0.2 | 3.2.2.5(4)P Note | S7, S10 | 4 | UNVERIFIED (match) | |
| G6 | seismic.ts:27 | Accidental eccentricity | ±0.05·L | 4.3.2(1)P, eq. (4.3) | S7, S18 | 4 | UNVERIFIED (match) | |
| G7 | seismic.ts:28 | avg/ag | 0.90 (Type 1), 0.45 (Type 2) | 3.2.2.3(1)P, Table 3.4 | S7, S10 | 4 | UNVERIFIED (match) | |
| G8 | seismic.ts:30 | Threshold for the vertical component | avg > 0.25 g | 4.3.3.5.2(1) | S7 | 2 | UNVERIFIED (match) | |
| G9 | seismic.ts:32 | q for the vertical component | 1.5 | 3.2.2.5(6) | S7 | 2 | UNVERIFIED (match) | |
| G10 | seismic.ts:34, 179 | Combination of components at 0.30 | 0.30 | 4.3.3.5.1(3), eqs. (4.18)–(4.19) | S7, S18 | 4 | UNVERIFIED (match) | |
| G11 | seismic.ts:33, 206, 229 | Vertical-component combinations cited as **"4.3.3.5.1, eq. 4.18–4.20"** | cite | **4.3.3.5.2(4), eqs. (4.20)–(4.22)** | S7 | 2 | MISMATCH (cite) | |
| G12 | seismic.ts:51-57 | Design spectrum Sd(T), four branches with the β·ag floor | formula | 3.2.2.5(4)P, eqs. (3.13)–(3.16) | S7 | 2 | UNVERIFIED (match) | |
| G13 | seismic.ts:59 | T1 = Ct·H^0.75 | formula | eq. (4.6) | S7, S18 | 4 | UNVERIFIED (match) | |
| G14 | seismic.ts:126 | Warning above H = 40 m | 40 m | 4.3.3.2.2(3) | S7 | 2 | UNVERIFIED (match) | |
| G15 | seismic.ts:127 | Lateral force method only if T1 ≤ min(4TC, 2.0 s) | limit | 4.3.3.2.1(2)a, eq. (4.4) | S7, S18 | 4 | UNVERIFIED (match) | Regularity in elevation is assumed and stated, not checked. |
| G16 | seismic.ts:60 | λ = 0.85 if T1 ≤ 2TC and more than two storeys | factor | 4.3.3.2.2(1)P | S7, S18 | 4 | UNVERIFIED (match) | EN says T1 < 2TC (strict). The difference is negligible. |
| G17 | seismic.ts:62-65 | Fi = Fb·zi·mi/Σzj·mj | formula | 4.3.3.2.3(3), eq. (4.11) | S7, S18 | 4 | UNVERIFIED (match) | |
| G18 | seismic.ts:67-70 | φ: A–C roof 1.0, correlated 0.8, independent 0.5; D–F 1.0 | table | 4.2.4(2)P, Table 4.2 | S7, S10, S18, S19 | 7 | OK | |
| G19 | seismic.ts:72-76 | ψE = φ·ψ2 | formula | eq. (4.2) | S7, S18 | 4 | UNVERIFIED (match) | |
| G20 | seismic.ts:97-109 | Mass: G + ψE·Q + ψ2·S | rule | 3.2.4(2)P, eq. (3.17) | S7, S1 | 4 | UNVERIFIED (match) | |
| G21 | seismic.ts:149 | kv = avg·2.5/1.5, the plateau of the vertical *design* spectrum (S = 1) | formula | 3.2.2.5(5)–(6) | S7 | 2 | UNVERIFIED (match) | Correctly uses the design factor 2.5, not the elastic 3.0 of eqs. (3.8)–(3.11). |
| G22 | seismic.ts:210-227 | EEdz applied as ±kv·**G only** | rule | 3.2.2.5(5) with the masses of 3.2.4 | S7 | 2 | UNVERIFIED (risky) | The vertical inertia comes from the same masses as the horizontal (G + ψE·Q). Leaving out ψE·Q is slightly unconservative (FINDINGS F9). |
| G23 | seismic.ts:150-153 | Vertical component on the whole structure (stated) | rule | 4.3.3.5.2(1),(3) | S7 | 2 | OK | Wider than EN. The app says so. |
| G24 | seismic.ts:181, 194 | Torsional moment Mai = eai·Fi at each storey | rule | 4.3.3.3.3, applied as the "more exact method" allowed by 4.3.3.2.4(1) | S7, S18 | 4 | UNVERIFIED (match) | |
| G25 | seismic.ts:139-143 | Cites 3.1.2, Tables 3.2/3.3, 3.2.2.5, 4.2.5, 4.3.3.2.2, 4.3.3.2.3, 4.3.2, 4.3.3.3.3, 3.2.4, 4.2.4, Table 4.2 | cites | — | S7 | 2 | UNVERIFIED (match) | Correct. |
| G26 | family.ts:80 | Seismic dialog defaults zone 4, 'SD', 'B' | CIRSOC-like | — | — | — | OK | Not read by `planEcSeismic`. |
| G27 | stacks.ts:13 | UK `seismic: null` | none | UK NA to BS EN 1998-1; PD 6698 | S10 | 2 | UNVERIFIED (match) | The UK NA exists, but for ordinary buildings it effectively points to PD 6698. Unbinding the role is a defensible product choice. |

## H. Editions and labels (`refs.ts`, `family.ts`)

| # | file:line | What | Ours | Current | Sources | Verdict | Note |
|---|---|---|---|---|---|---|---|
| H1 | refs.ts:7; family.ts:23 | EN 1990 | 2002 | EN 1990:2002+A1:2005 (+AC 2008, 2010); 2G **EN 1990(-1):2023** (+A1:2026) | S1, S17 | OUTDATED EDITION | 1G stays valid until withdrawal on 30 Mar 2028. Values unchanged for buildings. |
| H2 | refs.ts:8 | EN 1991-1-1 | 2002 | 2G **EN 1991-1-1:2025** (Feb 2025) | S3, S16 | OUTDATED EDITION | 2G changes office Qk (3.0) and partitions (0.4). |
| H3 | refs.ts:9 | EN 1991-1-3 | 2003 | 2003 + AC:2009 (+A1:2015); 2G **EN 1991-1-3:2025** | S5, S16 | OUTDATED EDITION | |
| H4 | refs.ts:10 | EN 1991-1-4 | 2005 | **2005+A1:2010**; 2G EN 1991-1-4:2025 | S6, S16 | OUTDATED EDITION | Table 4.1 and Table 7.1 are unchanged by A1. |
| H5 | refs.ts:11 | EN 1998-1 | 2004 | 2004 (+A1:2013); 2G **EN 1998-1-1:2024** and EN 1998-1-2 | S7 | OUTDATED EDITION | |
| H6 | refs.ts:13 | NA to BS EN 1990 | 2004 | NA to BS EN 1990:2002+A1:2005, BSI **2009** (incorporating NA amendment 1) | S8 | OUTDATED EDITION | Same values for buildings. |
| H7 | refs.ts:14 | NA to BS EN 1991-1-1 | 2005 | 2005 for the 1G standard; NA to BS EN 1991-1-1:**2025** published 30 Sep 2026 for the 2G standard | BSI catalogue (search result only) | UNVERIFIED | |
| H8 | refs.ts:15 | NA to BS EN 1991-1-3 | 2005 | 2005 incl. corrigendum No. 1 (BSI 2007) | S9 | OK | The corrigendum fixed A + 100 to A − 100, which Stabileo uses. |
| H9 | refs.ts:16 | NA to BS EN 1991-1-4 | 2008 | 2008 + A1 (law.resource.org lists the 2010 version) | S25 | OUTDATED EDITION | |
| H10 | en-1990-1991.json:7-10 | Profile maturity `provisional`, no statuses | — | — | — | OK | Consistent: no value is marked `checked`. |

## Counts

146 rows.

| Verdict | Rows |
|---|---|
| OK | 43 |
| MISMATCH | 8: B4, C10, C13, C24, E2, E6, E10, G11. C24 and G11 are wrong clause citations only. C13 and E10 are conservative. |
| UNVERIFIED | 88: 74 "match" (every source read agrees, weight < 6) and 14 with no source or a known risk (A19, C23, D5–D9, D12, E13, F14, F16, F17, G22, H7) |
| OUTDATED EDITION | 7: H1–H6, H9 |
