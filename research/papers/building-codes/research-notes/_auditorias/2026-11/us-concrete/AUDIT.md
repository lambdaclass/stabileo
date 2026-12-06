# Audit: US concrete family (ACI 318) as Stabileo implements it through CIRSOC 201

Repository: `stabileo-code-audit` (read only). TypeScript paths are relative to `web/src/lib/`; Rust paths
start with `engine/src/`. Audit date: 2026-11-29. No build, test or git command was run.

Stabileo does not implement ACI 318 directly. It implements CIRSOC 201 in two editions:

- **CIRSOC 201-2025**, whose preface says it adopts ACI 318-19 "con actualizaciones parciales a partir del
  documento ACI 318-25" (`docs/codes/CIRSOC/markdown/cirsoc-201-2025/0-preliminares.md:110-117`);
- **CIRSOC 201-2005**, whose preface says it adopts ACI 318-05 (INTI PDF, p. 8). The brief's "ACI 318-02/-05"
  is narrowed to -05 by that text.

Seismic detailing is a separate Argentine code (INPRES-CIRSOC 103 Part II, NZS 3101 lineage). CIRSOC 201-2025
§18.1 and §21.2.4 send seismic design and seismic φ to "INPRES-CIRSOC 103 Parte II - 2026". Stabileo runs ACI
318-19 chapter 18 as a labelled substitute (`engine/design/check-rows-families.ts:160-171`).

## How to read the tables

**Source ids** are listed in section 5 (SOURCES). The ones used most often:

| Id | Source | Kind | Weight |
|---|---|---|---|
| C25 | CIRSOC 201-2025, official text: repository Markdown, with key pages re-rendered from the current INTI PDF | official | 3 |
| C25c | CIRSOC 201-2025 commentary column, where it states the previous rule | official commentary | 2 |
| C05 | CIRSOC 201-2005, official text (INTI `reglamento201completo.pdf`) | official | 3 |
| IC2 | INPRES-CIRSOC 103 Part II 2005, official (repository Markdown) | official | 3 |
| SNI | SNI 2847:2019 (= ACI 318M-14 MOD), BSN, copy hosted on a government LMS | legal (derived code) | 2 |
| GH | S.K. Ghosh, *An Overview of Changes from ACI 318-14 to ACI 318-19*, ICC | handbook / commentary | 2 |
| SP | StructurePoint, *ACI 318-19 Code Revisions Impact on StructurePoint Software* (2019) | handbook | 2 |
| EC2 | DIN EN 1992-1-1:2011 + NA, Nds. MBl. 37g/2012 (official reprint) | official (EN family) | 3 |

**Weighting rule.** A value is checked (OK) at Σ ≥ 6 with at least one official source, every source agreeing.
For a value the two CIRSOC editions share, C25 + C05 = 6. For a value new in 2025, the official text alone is 3,
so the row needs ACI-family sources (GH, SP, SNI where the 318-14 value is unchanged) or the 2025 commentary
stating the change. ACI 318-19 itself is sold and was not read. No pirated copy was opened.

**Verdicts.** OK. MISMATCH: the official text says something else, or a rule that changes the result is missing.
"Conservative" means the error is on the safe side. UNVERIFIED: Σ < 6. "low" means every source found agrees and
the value has not changed between editions. "risky" means it can change a design. OUTDATED EDITION: the value
belongs to an older edition than the one labelled. Where a row reads "official text read directly, Σ 3", the
CIRSOC text was read and agrees; only the count is short.

No CIRSOC 201 code-profile JSON exists (`code-profiles/profiles/rc/` holds only `en-1992-1-1.json` and
`bs-en-1992-1-1.json`). So every row below is from code. The EN profile is outside this family; it is used only
for RELATIONS.

---

## 1. AUDIT

### 1.1 Flexure basis and beam checker (`engine/src/postprocess/cirsoc201_check.rs`, `cirsoc201_section.rs`, `engine/codes/argentina/cirsoc201-basis.ts`)

`cirsoc201-basis.ts:1-16` states that β1, φ, axial caps and minimum steel are computed in Rust; the TS is a unit
boundary. The rows audit the Rust.

| # | file:line | What | Our value | Clause 2025 [2005]; ACI 318-19 | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| A1 | cirsoc201_check.rs:183; cirsoc201_section.rs:36 | Ultimate concrete strain | εcu = 0,003 | 22.2.2.1 [10.2.3]; ACI 22.2.2.1 | C25 (3), C05 (3) | 6 | OK | |
| A2 | cirsoc201_check.rs:208-213 | β1 for 2025 | 0,85 up to 28 MPa, −0,05 per 7 MPa, ≥ 0,65 | Tabla 22.2.2.4.3; ACI Table 22.2.2.4.3 | C25 (3) | 3 | UNVERIFIED (low) | Official text read directly; it has a 20 MPa floor on row (a) that only defines scope. |
| A3 | cirsoc201_check.rs:208-213 | β1 for 2005 (same function, no edition switch) | break at **28 MPa** | **[10.2.7.3]: 0,85 up to 30 MPa, then 0,85 − 0,05(f'c − 30)/7 ≥ 0,65** | C05 (3) | 3 | MISMATCH | Conservative. At H-30 code 0,836 vs 0,85; at H-35 0,800 vs 0,814. A lower β1 gives a deeper c, a lower εt and a lower or equal φ. |
| A4 | cirsoc201_check.rs:223 | εty = fy/Es (the permitted 0,002 is not used) | fy/200 000 | 21.2.2.1 [10.3.3]; ACI 21.2.2.1 | C25 (3), C05 (3), GH (2) | 8 | OK | GH quotes 21.2.2.1 as fy/Es, with 0,002 permitted for Grade 60. |
| A5 | cirsoc201_check.rs:229 | Tension-controlled limit for 2025 | εty + 0,003 | Tabla 21.2.2; ACI Table 21.2.2 | C25 (3), GH (2), SP (2) | 7 | OK | |
| A6 | cirsoc201_check.rs:230 | Tension-controlled limit for 2005 | 0,005 | [10.3.4, 9.3.2.1] | C05 (3), C25c (2), SP (2) | 7 | OK | C21.2.2 and SP both state the former 0,005. |
| A7 | cirsoc201_check.rs:245; cirsoc201_section.rs:55-64 | φ transition, ties | 0,65 + 0,25·(εt − εty)/(εtc − εty) | Tabla 21.2.2 [9.3.2.2] | C25 (3), C05 (3) | 6 | OK | 2005 ramps from fy/Es = 0,0021 where the text allows 0,002 (conservative). |
| A8 | cirsoc201_section.rs:49-51 | Compression-controlled φ | ties 0,65; spiral 0,75 (2025) / 0,70 (2005) | Tabla 21.2.2 [9.3.2.2 a, b] | C25 (3), C05 (3) | 6 | OK | |
| A9 | cirsoc201_check.rs:258 | Beam ductility, 2005 | εt ≥ 0,004 when Pu < 0,10 f'c Ag | [10.3.5] | C05 (3), C25c C9.3.3.1 (2), SP (2) | 7 | OK | |
| A10 | cirsoc201_check.rs:236, :555-557 | Beam ductility, 2025 | tension-controlled when Pu < 0,10 f'c Ag | 9.3.3.1; ACI 9.3.3.1 | C25 (3), SP (2), GH (2) | 7 | OK | SP quotes 318-19 9.3.3.1. For Grade 60 the limit is ≈ 0,0051 (was 0,004). |
| A11 | cirsoc201_check.rs:346 | Stress block | 0,85 f'c over a = β1·c | 22.2.2.4.1 [10.2.7.1] | C25 (3), C05 (3) | 6 | OK | |
| A12 | cirsoc201_check.rs:185, :462 | √f'c cap in shear | 8,3 MPa | 22.5.3.1 [11.1.2] | C25 (3), C05 (3), GH (2) | 8 | OK | The 22.5.3.2 permission is not taken (allowed). |
| A13 | cirsoc201_check.rs:186, :469 | fyt cap in Vs | 420 MPa | 22.5.3.3 → 20.2.1.3 [11.5.2] | C25 (3), C05 (3) | 6 | OK | 2005 allows 500 MPa for welded wire; not modelled (conservative). |
| A14 | cirsoc201_check.rs:184 | φ shear | 0,75 | Tabla 21.2.1(b) [9.3.2.3] | C25 (3), C05 (3) | 6 | OK | |
| A15 | cirsoc201_check.rs:478 | Av,min, 2025 | max(0,062√f'c; 0,35)·bw·s/fyt | Tabla 9.6.3.4 (a), (b); ACI Table 9.6.3.4 | C25 (3), SNI (2) | 5 | UNVERIFIED (low) | Same expression in 318-14 (SNI). |
| A16 | cirsoc201_check.rs:479 | Av,min, 2005 | max(√f'c/16; 0,33)·bw·s/fyt | [11.5.6.3, eq. 11-13] | C05 (3) | 3 | UNVERIFIED (low) | Official text read directly. |
| A17 | cirsoc201_check.rs:489-501 | Vc, 2025: row (a) when Av ≥ Av,min, row (c) otherwise; Nu/6Ag ≤ 0,05 f'c; 0 ≤ Vc ≤ 0,42λ√f'c·bw·d | 0,17λ√f'c + Nu/6Ag; 0,66λsλρw^⅓√f'c + Nu/6Ag | Tabla 22.5.5.1, 22.5.5.1.1-2 | C25 (3), SP (2), GH (2) | 7 | OK | Row (b) is not used; it is a permitted alternative. SP quotes 22.5.5.1.1 (5√f'c psi = 0,42) and 22.5.5.1.2. |
| A18 | cirsoc201_check.rs:495 | Size factor | λs = √(2/(1 + 0,004d)) ≤ 1, d in mm | 22.5.5.1.3 | C25 (3), SP (2), GH (2) | 7 | OK | SP gives the in-lb form √(2/(1 + d/10)). |
| A19 | cirsoc201_check.rs:503-510 | Vc, 2005 | (1 + Nu/14Ag)·√f'c/6 in compression; (1 + 0,3Nu/Ag)·√f'c/6 ≥ 0 in tension | [11.3.1.2; 11.3.2.3, eq. 11-8] | C05 (3) | 3 | UNVERIFIED (low) | The tension form is the "detailed" 11.3.2.3. 11.3.1.3 otherwise sets Vc = 0. Permitted. |
| A20 | cirsoc201_check.rs:516-519 | Section limit on Vs | 0,66√f'c·bw·d (2025); ⅔√f'c·bw·d (2005) | 22.5.1.2 [11.5.7.9] | C25 (3), C05 (3) | 6 | OK | |
| A21 | cirsoc201_check.rs:538 | Threshold above which Av,min is required, 2025 | φ·0,085·λ√f'c·bw·d | 9.6.3.1 | C25, rendered PDF p.199 (3) | 3 | UNVERIFIED (low) | CIRSOC prints **0,085**; ACI 318M-19 uses 0,083 (1/12). Code follows CIRSOC. |
| A22 | cirsoc201_check.rs:540 | Same threshold, 2005 | 0,5·φ·Vc | [11.5.6.1] | C05 (3) | 3 | UNVERIFIED (low) | Official text read directly. |
| A23 | cirsoc201_check.rs:546-549 | Exemption for shallow beams | h ≤ 250 mm: Av,min **never** required | 9.6.3.1 + Tabla 9.6.3.1: exempt only while **Vu ≤ φVc**; Av,min required when Vu > φVc [11.5.6.1(c): unconditional, h ≤ max(250; 2,5hf; 0,5bw)] | C25, rendered p.199 (3), C05 (3) | 6 | MISMATCH (2025) | Unconservative for 2025. The verifier holds such members as `enginePending` (`engine/station-design-forces.ts:3047-3054`, `store/verification.svelte.ts:90-96`). The Rust check and the legacy designer (A47) still exempt them. 2005 behaviour is correct. |
| A24 | cirsoc201_section.rs:74 | Po | 0,85 f'c (Ag − Ast) + fy·Ast | 22.4.2.2 [10.3.6] | C25 (3), C05 (3) | 6 | OK | |
| A25 | cirsoc201_section.rs:81-82 | Pn,max | 0,80·Po ties; 0,85·Po spiral | Tabla 22.4.2.1 [10.3.6.1-2] | C25 (3), C05 (3) | 6 | OK | |
| A26 | cirsoc201-basis.ts:101, :104 | fy in Po, 2025 | min(fy; 500 MPa) | 22.4.2.1 | C25 (3), C05 9.4 (3) | 6 | OK | CIRSOC 500; ACI 318-19 is 80 ksi ≈ 550 MPa (SP). C05 9.4 caps every design fy at 500. |
| A27 | cirsoc201_section.rs:366 | Tension cap | φ·Pnt,max = 0,90·fy·Ast | 22.4.3.1 | C25 (3) | 3 | UNVERIFIED (low) | |
| A28 | cirsoc201_section.rs:91 | Minimum flexural steel | max(0,25√f'c/fy; 1,4/fy)·bw·d | 9.6.1.2 [10.5.1] | C25 (3), C05 (3) | 6 | OK | The statically determinate flange-in-tension rule (9.6.1.2 / [10.5.2]: bw → min(2bw; bf)) is not implemented. Gap, see FINDINGS. |
| A29 | cirsoc201_section.rs:95-96; cirsoc201-basis.ts:123 | Column steel ratio | 0,01-0,08 Ag | 10.6.1.1 [10.9.1] | C25 (3), C05 (3) | 6 | OK | |
| A30 | cirsoc201-basis.ts:136-137 | √f'c cap in torsion Tth, Tcr | 8,3 MPa | 22.7.2.1 [11.1.2, whole chapter] | C25 (3), C05 (3) | 6 | OK | |
| A31 | cirsoc201-basis.ts:143-144 | fy, fyt cap in torsion | 420 MPa | 22.7.2.2 [11.5.2, 11.6.3.4] | C25 (3), C05 (3) | 6 | OK | 2005 path refuses fy > 420 (`cirsoc201.ts:772`). |

### 1.2 Slab provisions (`engine/src/postprocess/cirsoc201_design.rs:236-262`, used by `engine/codes/argentina/losas.ts:104`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| B1 | cirsoc201_design.rs:258 | As,min of a slab, 2025 | 0,0018·Ag, any fy | 7.6.1, 8.6.1.1, 24.4.3.2; ACI same | C25 (3), SP (2), GH (2) | 7 | OK | Code cites "7.6.1.1"; CIRSOC numbers it 7.6.1 (label only). |
| B2 | cirsoc201_design.rs:258 | Main bars, one-way slab | s ≤ min(3h; 300 mm) | 7.7.2.3 | C25 (3) | 3 | UNVERIFIED (low) | |
| B3 | cirsoc201_design.rs:258 | Two-way slab | s ≤ min(2h; 300 mm) | 8.7.2.2: 2h/300 at critical sections, 3h/300 elsewhere | C25 (3) | 3 | UNVERIFIED (low) | Applies 2h everywhere (conservative). |
| B4 | cirsoc201_design.rs:258 | Shrinkage and temperature steel | s ≤ min(5h; 450 mm) | 24.4.3.3 | C25 (3) | 3 | UNVERIFIED (low) | |
| B5 | cirsoc201_design.rs:260 | As,min, 2005 | 0,0020 for fy < 420; 0,0018 from 420 | [7.12.2.1, Tabla 7.12.2.1: 0,0018 for ADN 420 and smooth welded mesh; 0,0018·420/fy ≥ 0,0014 above 420] | C05 (3) | 3 | MISMATCH | Conservative. The comment (`:243`) says the 2005 text was not available; it now is. |
| B6 | cirsoc201_design.rs:261 | Main bars, one-way slab, 2005 | s ≤ min(2,5h; 250 mm) | **[7.6.5, 10.5.4: s ≤ min(2,5h; 25db; 300 mm)]** | C05 (3) | 3 | MISMATCH | **Unconservative for small bars.** The 25db term is missing: Ø6 → 150 mm, Ø8 → 200 mm, both below 250 mm. `losas.ts:206` allows Ø6 primary bars. |
| B7 | cirsoc201_design.rs:261 | Two-way slab, 2005 | s ≤ min(2h; 250 mm) | [13.3.2: 2h; 7.6.5 also 25db and 300 mm] | C05 (3) | 3 | MISMATCH | Same missing 25db term. |
| B8 | cirsoc201_design.rs:261 | Shrinkage and temperature steel, 2005 | s ≤ min(3h; 250 mm) | [7.12.2.2: min(3h; 300 mm)] | C05 (3) | 3 | MISMATCH | Conservative. |

### 1.3 Legacy designer and slenderness (`engine/codes/argentina/cirsoc201.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | cirsoc201.ts:248 | φ shear | 0,75 | Tabla 21.2.1(b) [9.3.2.3] | C25 (3), C05 (3) | 6 | OK | |
| C2 | cirsoc201.ts:389 | Practical ceiling on As | 0,04·b·h | not a clause (stated) | — | — | OK | Disclosed as practice. Flagged as "AsMaxPractical", not as a code limit. |
| C3 | cirsoc201.ts:641-643 | When Av,min is required (legacy designer, primary face) | iff h > 250 mm, at any Vu | 9.6.3.1 + Tabla 9.6.3.1 | C25 (3) | 3 | MISMATCH | Same gap as A23 for h ≤ 250 mm. It is conservative for h > 250 mm, where it ignores the φ·0,085 threshold. |
| C4 | cirsoc201.ts:770 | Tcr | 0,33√f'c·Acp²/pcp | 22.7.5.1 [11.6.2.2(a): √f'c/3] | C25 (3), C05 (3) | 6 | OK | |
| C5 | cirsoc201.ts:777 | Torsion stirrups | At/s = Tu/(φ·2·0,85Aoh·fyt), θ = 45° | 22.7.6.1 [11.6.3.6] | C25 (3), C05 (3) | 6 | OK | θ = 45° (cot θ = 1) is permitted. |
| C6 | cirsoc201.ts:873-880, :891 | Effective length factor from Ψ | k = 1 − 1/(5 + 9ΨA) − 1/(5 + 9ΨB) − 1/(10 + ΨA·ΨB), k ≥ 0,6, Ψ in [0,2; 20] | 6.6.4.4.3 [10.12.1]: k from the alignment chart (commentary) | — | 0 | UNVERIFIED (low) | This is the Duan-King-Chen approximation of the braced chart, not CIRSOC text. Used only when Ψ is supplied; otherwise k = 1 (`:1054`). Fixed support Ψ = 0,2 is a practice value. |
| C7 | cirsoc201.ts:976, :994 | Cracked stiffness for Ψ | columns 0,70·Ig, beams 0,35·Ig | Tabla 6.6.3.1.1(a) [10.11.1] | C25 (3), SNI (2) | 5 | UNVERIFIED (low) | |
| C8 | cirsoc201.ts:1040 | Radius of gyration | r = 0,3·h | 6.2.5.2 [10.11.2] | C25 (3), C05 (3) | 6 | OK | |
| C9 | cirsoc201.ts:1069 | Braced slenderness limit | 34 − 12·M1/M2 (M1/M2 > 0 in single curvature), ≤ 40, ≥ 22 | 6.2.5.1(b), sign convention reversed: 34 + 12·M1/M2 with M1/M2 < 0 in single curvature [10.12.2] | C25 (3), C05 (3) | 6 | OK | Same limit. The step text prints the 2005 sign convention on 2025 rows. |
| C10 | cirsoc201.ts:1103 | Cm | max(0,4; 0,6 + 0,4·M1/M2), 2005 sign convention | 6.6.4.5.3(a): 0,6 − 0,4·M1/M2, **no 0,4 floor** [10.12.3.1: floor 0,4] | C25 (3), C05 (3) | 6 | MISMATCH (2025) | Conservative. In double curvature 2025 allows Cm down to 0,2. 2005 behaviour is correct. |
| C11 | cirsoc201.ts:1112-1118 | βdns | (PuD + 0,2·PuL)/Pu; default 0,6 without data | 6.6.4.4.4: largest factored sustained axial load over the largest factored axial load | — | 0 | UNVERIFIED (risky) | The 0,2 share of live load and the 0,6 default are assumptions. In the 1,4D combination every load is sustained (βdns = 1); 0,6 then overstates EI by 1,25 and understates δns. |
| C12 | cirsoc201.ts:1124 | EIeff | 0,4·Ec·Ig/(1 + βdns) | 6.6.4.4.4(a) [10.12.3, eq. 10-12] | C25 (3), C05 (3) | 6 | OK | |
| C13 | cirsoc201.ts:1130-1131 | δns | Cm/(1 − Pu/(0,75·Pc)) ≥ 1 | 6.6.4.5.2 [10.12.3, eq. 10-9] | C25 (3), C05 (3) | 6 | OK | |
| C14 | cirsoc201.ts:1018 | M2,min | Pu·(15 mm + 0,03h) | 6.6.4.5.4 [10.12.3.2] | C25 (3), C05 (3), SNI (2) | 8 | OK | |
| C15 | cirsoc201.ts:1531 | Limit on second-order effects | warning only above δns = 2,0 | **6.2.5.3: Mu including second-order effects ≤ 1,4·Mu of first order** | C25 (3) | 3 | MISMATCH (2025) | Missing check (ACI 318-19 6.2.5.3). Between δ = 1,4 and 2,0 the member passes silently. Not in 2005. |
| C16 | cirsoc201.ts:1227 | Tension lap in the detailing table | Class B = 1,3·ld | Tabla 25.5.2.1 [12.15.1] | C25 (3), C05 (3) | 6 | OK | |
| C17 | cirsoc201.ts:1239 | Minimum clear spacing in the report | max(db; 25 mm; 4/3·19 mm) | 25.2.1 [7.6.1] | C25 (3), C05 (3) | 6 | OK | Aggregate is fixed at 19 mm (not stated to the user). |
| C18 | cirsoc201.ts:1241-1243 | Stirrup hook printed in the report | 135° + 6db (db ≤ 16) or 8db (db > 16), labelled "CIRSOC 201 7.1.3" | **Tabla 25.3.2: 135° hook, max(6dbe; 75 mm) for Ø10-25** | C25, rendered (3) | 3 | MISMATCH | Report text only. The 75 mm floor is missing (Ø8 → 48 mm printed), 8db is in no table, and the label is a 2005 clause. `codes/cirsoc201/bar-geometry.ts:113` has it right. |
| C19 | cirsoc201.ts:1218-1224 | ld and ldh in the report | always `edition: '2025'` | for a 2005 project: [12.2.2] (12/25, 3/5, 18/25, 9/10)·fy/√f'c·db | C05 (3) | 3 | MISMATCH (2005) | 2025 Table 25.4.2.3 vs 2005: db > 16 favourable row 1/1,7 = 0,588 vs 0,600 (−2 %); db ≤ 16 other row −0,8 %; db > 16 other row +1 %. ψg = 1,15 for fy 500 is 2025-only (conservative). |

### 1.4 Torsion (`codes/cirsoc201/torsion.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| D1 | torsion.ts:124-125 | Av,min threshold on the secondary face | beams 2025: φ·0,085√f'c·b·d; columns and 2005: φVc/2 | 9.6.3.1, 10.6.2.1 [11.5.6.1] | C25 (3), C05 (3) | 6 | OK | |
| D2 | torsion.ts:141-144 | (Av + 2At)/s minimum | 2005 max(√f'c/16; 0,33)·bw/fyt; 2025 max(0,062√f'c; 0,35)·bw/fyt, fyt ≤ 420 | 9.6.4.2 [11.6.5.2] | C25 (3), C05 (3) | 6 | OK | Capping fyt here is conservative. |
| D3 | torsion.ts:203-211 | Threshold φTth | 2025: φ·0,083·√f'c(≤ 8,3)·Acp²/pcp·√(1 + Nu/(0,33·Ag·√f'c)); 2005: 1/12 and 1/3 | Tabla 22.7.4.1(a) [11.6.1(c)] | C25 (3), C05 (3) | 6 | OK | |
| D4 | torsion.ts:239-241 | Aoh, Ao | Aoh to the stirrup centreline; Ao = 0,85·Aoh | 22.7.6.1.1 [11.6.3.6] | C25 (3), C05 (3) | 6 | OK | |
| D5 | torsion.ts:246-248 | Section limit under V + T | √((Vu/bw·d)² + (Tu·ph/1,7Aoh²)²) ≤ φ(Vc/bw·d + 0,66√f'c) | 22.7.7.1(a) [11.6.3.1, ⅔√f'c] | C25 (3), C05 (3) | 6 | OK | For 2005 uses 0,66 for ⅔ (−1 %, conservative). |
| D6 | torsion.ts:285 | Al | (At/s)·ph·(fyt/fy), θ = 45° | 22.7.6.1 [11.6.3.7] | C25 (3), C05 (3) | 6 | OK | |
| D7 | torsion.ts:286 | Al,min | 0,42√f'c·Acp/fy − max(At/s; 0,175bw/fyt)·ph·fyt/fy (the lesser of 9.6.4.3 a, b) | 9.6.4.3 [11.6.5.3: 5/12 = 0,417] | C25 (3), C05 (3) | 6 | OK | 2005 reads 0,42 for 5/12 (+0,8 %, conservative). |
| D8 | torsion.ts:287 | Torsion stirrup spacing | ≤ min(ph/8; 300 mm) | 9.7.6.3.3 [11.6.6.1] | C25 (3), C05 (3) | 6 | OK | |
| D9 | torsion.ts:103-104 | ρw of a column face for shear | As,total/(3·b·h) | not a clause | — | 0 | UNVERIFIED (low) | Assumes a third of the bars are in tension. |

### 1.5 Development, hooks and laps (`codes/cirsoc201/anchorage.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| E1 | anchorage.ts:18-19, :48, :182-183 | Simplified ld | fy·ψt·ψe·ψg/(k·√f'c)·db, k = 2,1 / 1,7 (favourable), 1,4 / 1,1 (other cases), split at db ≤ 16 mm | Tabla 25.4.2.3 | C25 (3), C25c C25.4.2.3 worked example (2) | 5 | UNVERIFIED (low) | CIRSOC splits at 16 mm; ACI splits at No. 19 / No. 22. |
| E2 | anchorage.ts:114 | ψs in the general equation | 0,8 for db ≤ 16 mm, else 1,0 | Tabla 25.4.2.5 | C25 (3) | 3 | UNVERIFIED (low) | |
| E3 | anchorage.ts:158-162 | ψg | 1,0 for fy ≤ 420; 1,15 for 500 (code: up to 550); 1,3 above | Tabla 25.4.2.5: 220 / 420 → 1,0; 500 → 1,15 | C25 (3) | 3 | UNVERIFIED (low) | The 1,3 above 550 is ACI's; CIRSOC has no such grade. |
| E4 | anchorage.ts:146 | ψt | 1,3 with > 300 mm of fresh concrete below | Tabla 25.4.2.5 [12.2.4] | C25 (3), C05 (3) | 6 | OK | |
| E5 | anchorage.ts:42 | Minimum ld | 300 mm | 25.4.2.1(b) [12.2.1] | C25 (3), C05 (3) | 6 | OK | |
| E6 | anchorage.ts:55 | √f'c cap | 8,3 MPa | 25.4.1.4 [12.1.2] | C25 (3), C05 (3) | 6 | OK | |
| E7 | anchorage.ts:29, :97, :182 | General equation | fy·ψt·ψe·ψs·ψg/(1,1·λ·√f'c·(cb + Ktr)/db)·db, (cb + Ktr)/db ≤ 2,5 | 25.4.2.4 [12.2.3: 9/10] | C25 (3) | 3 | UNVERIFIED (low) | 2005 has 9/10 (= 1/1,111), not 1/1,1. |
| E8 | anchorage.ts:261-263 | ldh | max(0,24·fy·ψe·ψs·ψcc·ψr/(λ√f'c)·db; 8db; 150 mm) | 25.4.3.1 [12.5.2, 12.5.1] | C25 (3), C05 (3) | 6 | OK | CIRSOC 2025 keeps the 318-14 linear form. ACI 318-19 changed to db^1,5/23 (GH). See RELATIONS. |
| E9 | anchorage.ts:298-300 | ldc, 2025 | max(0,24·fy/(λ√f'c); 0,043·fy)·db ≥ 200 mm | 25.4.9.2 | C25 (3), SNI (2) | 5 | UNVERIFIED (low) | |
| E10 | anchorage.ts:298-300 | ldc for 2005 (same code) | 0,043·fy·db | **[12.3.2: 0,04·fy·db]** | C05 (3) | 3 | MISMATCH (2005) | Conservative (+7,5 %). |
| E11 | anchorage.ts:312-313 | Compression lap | 0,071·fy·db (fy ≤ 420); (0,13fy − 24)·db; ≥ 300 mm; ×4/3 if f'c < 21 MPa | **25.5.5.1: 0,07·fy·db; (0,13fy − 24)·db; ≥ 300 mm; scope f'c ≥ 20 MPa; no ×4/3 clause** [12.16.1, same] | C25 (3), C05 (3) | 6 | MISMATCH | Conservative. An H-20 column, the commonest Argentine grade, gets 4/3·0,071/0,07 = +35 %. `rc-sheets/column-row.ts:371` uses the same rule. The 0,071 and ×4/3 are ACI 318M's (SNI). |
| E12 | anchorage.ts:337 | Tension laps | Class A 1,0·ld, Class B 1,3·ld, ≥ 300 mm; B unless both A conditions are shown | Tabla 25.5.2.1 [12.15.1-2] | C25 (3), C05 (3) | 6 | OK | |

### 1.6 Cover, spacing, crack control, flanges, skin, deflection

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| F1 | codes/cirsoc201/cover.ts:33 | Footing bottom cover | 55 mm (control) / 60 mm | Tabla 20.5.1.3.1(a) | C25 (3) | 3 | UNVERIFIED (low) | CIRSOC-specific table (ACI: 75 mm cast against earth). |
| F2 | cover.ts:34 | Weather or soil exposure | db > 16: 40 / 45; ≤ 16: 35 / 40 | Tabla 20.5.1.3.1(b) | C25 (3) | 3 | UNVERIFIED (low) | Applies the main-bar value to the outermost steel (conservative). |
| F3 | cover.ts:35 | Interior slabs and walls | 25 mm ≥ db + 5 (control); db > 32: db + 5 | Tabla 20.5.1.3.1(c) | C25 (3) | 3 | UNVERIFIED (low) | |
| F4 | cover.ts:24, :37 | Interior beams and columns | main bars 35 ≥ db + 5; stirrups 25 | Tabla 20.5.1.3.1(c) | C25 (3) | 3 | UNVERIFIED (low) | |
| F5 | cover.ts:30-38 | Spiral columns | not distinguished (stirrup row, 25 mm) | Tabla 20.5.1.3.1(c): spirals 35 / 40 mm | C25 (3) | 3 | MISMATCH | Unconservative by 10 mm for spiral columns. |
| F6 | codes/cirsoc201/spacing.ts:89 | Bars in one layer, 2025 | ≥ max(25 mm; db; 4/3·dagg) | 25.2.1 [7.6.1] | C25 (3), C05 (3) | 6 | OK | |
| F7 | spacing.ts:107 | Column bars, 2025 | ≥ max(40 mm; 1,5db; 4/3·dagg) | 25.2.3 [7.6.3] | C25 (3), C05 (3) | 6 | OK | |
| F8 | spacing.ts:86, :104, comment :23-31 | 2005 branch | aggregate term left out "because 2005 handled aggregate separately" | **[7.6.1 and 7.6.3 both include ≥ 1,33 × the nominal maximum aggregate size]** | C05 (3) | 3 | MISMATCH (2005) | Unconservative when 1,33·dagg governs: dagg > 18,8 mm in beams, > 30 mm in columns. |
| F9 | spacing.ts:119, :136 | Between layers | 25 mm, and ≥ the larger bar | 25.2.2 [7.6.2] | C25 (3), C05 (3) | 6 | OK | The "≥ larger bar" floor is a stated design choice. |
| F10 | codes/cirsoc201/crack-control.ts:103-104 | Spacing for crack control | min(380·(280/fs) − 2,5cc; 300·(280/fs)) | Tabla 24.3.2 [10.6.4, eq. 10-4] | C25 (3), C05 (3) | 6 | OK | |
| F11 | crack-control.ts:99 | fs | ⅔·fy when not given | 24.3.2.1 [10.6.4] | C25 (3), C05 (3) | 6 | OK | |
| F12 | crack-control.ts:114-117 | Clause cited for a 2005 project | "24.3.2" with edition 2005 | [10.6.4] | C05 (3) | 3 | MISMATCH (2005) | Label only; the values are identical. |
| F13 | codes/cirsoc201/skin.ts:9 | Skin reinforcement trigger | h > 0,9 m, spacing per 24.3.2 with cc to the skin bar | 9.7.2.3 [10.6.7] | C25 (3), C05 (3) | 6 | OK | |
| F14 | codes/cirsoc201/effective-flange.ts:14 | Effective flange | T: each side min(8hf; sw/2; ln/8); L: min(6hf; sw/2; ln/12) | Tabla 6.3.2.1 [8.10.2-3] | C25 (3), C05 (3) | 6 | OK | |
| F15 | codes/cirsoc201/effective-inertia.ts:29 | Modulus of rupture | fr = 0,62λ√f'c | 19.2.3.1 | C25 (3) | 3 | UNVERIFIED (low) | 2005 uses 0,625√f'c [9.5.2.3, eq. 9-10]. |
| F16 | effective-inertia.ts:37-41; rc-sheets/deflection.ts:224-265 | Ie | Ig while Ma ≤ ⅔Mcr, else Icr/(1 − (⅔Mcr/Ma)²·(1 − Icr/Ig)) | Tabla 24.2.3.5 | C25 (3), SP (2) | 5 | UNVERIFIED (low) | SP confirms 318-19 adopted Bischoff-Scanlon and dropped Branson. |
| F17 | effective-inertia.ts; rc-sheets/deflection.ts (no edition branch) | Ie for a 2005 project | Bischoff, fr 0,62 | [9.5.2.3: Branson (Mcr/Ma)³, fr = 0,625√f'c] | C05 (3) | 3 | MISMATCH (2005) | Usually conservative: Bischoff gives larger deflections at low ρ. |
| F18 | effective-inertia.ts:44 | Long-term multiplier | λΔ = ξ/(1 + 50ρ′) | 24.2.4.1.1 [9.5.2.5, eq. 9-11] | C25 (3), C05 (3) | 6 | OK | |
| F19 | rc-sheets/deflection.ts:98 | ξ | 1,0 / 1,2 / 1,4 / 2,0 at 3 / 6 / 12 / ≥ 60 months | Tabla 24.2.4.1.3 [9.5.2.5] | C25 (3), C05 (3) | 6 | OK | |
| F20 | rc-sheets/deflection.ts:194-199 | Minimum depth, beams and one-way slabs | ℓ/16, 18,5, 21, 8 (beams); ℓ/20, 24, 28, 10 (slabs); ×(0,4 + fy/700) | Tablas 9.3.1.1, 7.3.1.1 [Tabla 9.5(a)] | C25 (3), C05 (3), SNI (18,5 present) (2) | 8 | OK | |
| F21 | rc-sheets/deflection.ts:202-221 | Two-way slab minimum depth | 8.3.1.1 table by fy (ℓn/33-36 at 280; 30-33 at 420; 27-30 at 550), floor 120 mm under CIRSOC; 8.3.1.2 with αfm, floors 120 / 90 mm | Tablas 8.3.1.1, 8.3.1.2 | C25 (3) | 3 | UNVERIFIED (low) | C25 prints 120 mm and 100 mm (with drops) as floors where ACI has 125 / 100. |
| F22 | rc-sheets/deflection.ts:25-27 | Sustained share 0,3 and creep φ = 2,5 defaults | 0,3; 2,5 | not CIRSOC (the creep value is EN 1992 Fig. 3.1, used in the EC2 path) | — | 0 | UNVERIFIED (low) | Defaults, editable. |
| F23 | store/serviceability.ts:30-43 | Deflection limits read | ℓ/180, ℓ/360, ℓ/480, ℓ/240 by case | Tabla 24.2.2 [Tabla 9.5(b)] | C25 (3), C05 (3) | 6 | OK | |
| F24 | engine/codes/argentina/serviceability.ts:35-90 | Crack width (Gergely-Lutz) with limits 0,33 / 0,25 mm | w = 11·10⁻⁶·β·fs·∛(dc·A); limits 0,33 interior, 0,25 exterior | not in CIRSOC 201-2005 or -2025 (both control cracking by spacing) | — | 0 | UNVERIFIED (low) | Dead code: `checkCrackWidth` has no caller. The limits have no source, and the header labels it "CIRSOC 201 §10.6". |
| F25 | serviceability.ts:51 | Ec | 4700√f'c | 19.2.2.1 [8.5.1, eq. 8-1] | C25 (3), C05 (3) | 6 | OK | |

### 1.7 Shear spacing, ties, hooks, tolerances

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| G1 | codes/cirsoc201/transverse-spacing.ts:218, :309 | Row threshold of Table 9.7.6.2.2 | Vs,req ≤ 0,33√f'c·bw·d | Tabla 9.7.6.2.2 [11.5.5.3: ⅓√f'c] | C25 (3), C05 (3) | 6 | OK | |
| G2 | transverse-spacing.ts:221, :225-226 | Stirrup spacing along and across | row 1: d/2 and d, ≤ 400 mm; row 2: d/4 and d/2, ≤ 200 mm | Tabla 9.7.6.2.2 [11.5.5.1: d/2 ≤ 400 mm, halved in row 2] | C25 (3), C05 (3) | 6 | OK | CIRSOC caps 400 / 200 where ACI 318-19 caps 600 / 300. The along-length value is shared by both editions. |
| G3 | transverse-spacing.ts:96-124, :286-300 | 2005 projects | refused (limits 0, no clause), so no beam verifies under the 2005 adapter | [11.5.5.1-11.5.5.3] | C05 (3) | 3 | MISMATCH (2005) | The refusal was justified by "the 2005 text is not supplied"; it now is. The comment also says 2005 "caps at 600 mm" (`:103`); it caps at **400 mm**. 2005 has no across-width rule. |
| G4 | transverse-spacing.ts:374 | Vc used to pick the row | (1/6)·√f'c·bw·d | Tabla 22.5.5.1(a) prints 0,17 | C25 (3) | 3 | MISMATCH | Conservative (Vc 2 % low, Vs,req higher). The comment says 2025 prints decimals throughout. |
| G5 | transverse-spacing.ts:512-529 | Column tie spacing | min(16db (2025) / **12db (2005)**; 48 dbe; least dimension) | 25.7.2.1(b) [7.10.5.2] | C25 (3), C05 (3) | 6 | OK | CIRSOC 2005 tightened ACI 318-05's 16db to 12db; 2025 returned to 16db. |
| G6 | rc-sheets/column-row.ts:251, :266 | Minimum tie diameter | Ø6 to db 16, Ø8 to 25, Ø10 to 32, Ø12 above and bundles | Tabla 25.7.2.2 [Tabla 7.10.5.1] | C25 (3), C05 (3) | 6 | OK | CIRSOC table; ACI uses No. 10 / No. 13. |
| G7 | rc-sheets/column-row.ts:556 | Unsupported bars | ≤ min(15 dbe; 150 mm) clear from a supported bar | 25.7.2.3(b) [7.10.5.3: 15 dbe] | C25 (3), C05 (3) | 6 | OK | ACI has 150 mm only. |
| G8 | codes/cirsoc201/bar-geometry.ts:66-87 | Bend diameters | longitudinal Ø10-25 6db, Ø32 8db, Ø40+ 10db; stirrups Ø10-16 4db, Ø20-25 6db | Tablas 25.3.1, 25.3.2 | C25, rendered (3) | 3 | UNVERIFIED (low) | |
| G9 | bar-geometry.ts:111-119 | Hook extensions | stirrups 90°: max(6db; 75) for Ø10-16, 12db for Ø20-25; 135°: max(6db; 75); 180°: max(4db; 65); longitudinal 90° 12db, 180° max(4db; 65) | Tablas 25.3.1, 25.3.2 | C25, rendered (3) | 3 | UNVERIFIED (low) | Ø6 and Ø8 stirrups, common in Argentina, fall outside the table's Ø10-25 rows. The code applies the Ø10-16 row to them. |
| G10 | bar-geometry.ts:96-97 | Bent-up bars (not hooks) | 9db / 12db / 15db | not CIRSOC (stated: FIUBA notes §11.4) | — | 0 | UNVERIFIED (low) | Disclosed criterion. |
| G11 | codes/cirsoc201/placement.ts:42, :99-110 | Tolerances | d ≤ 200: ±10 mm, cover −min(10; c/3); d > 200: ±15, −min(15; c/3); bottom −5 mm | Tabla 26.6.2.1(a) | C25 (3) | 3 | UNVERIFIED (low) | CIRSOC values (ACI: ±10/±13, bottom −6 mm). |

### 1.8 Punching, joints, splices, walls, special members (`engine/detailing/`, `engine/design/`, `rc-sheets/`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| H1 | engine/detailing/punching-shear.ts:300-311 | vc in two-way shear | min(0,33; 0,17(1 + 2/β); 0,083(2 + αs·d/bo))·λs·λ·√f'c | Tabla 22.6.5.2 [11.12.2.1: √f'c/3, (1 + 2/β)√f'c/6, (αs·d/bo + 2)√f'c/12, no λs] | C25 (3), SP (2), GH (2) | 7 | OK | λs in all three is 318-19 (SP). |
| H2 | punching-shear.ts:62-65 | αs | 40 / 30 / 20 | 22.6.5.3 [11.12.2.1] | C25 (3), C05 (3) | 6 | OK | |
| H3 | punching-shear.ts:75-77 | √f'c cap, two-way | 8,3 MPa | 22.6.3.1 [11.1.2] | C25 (3), C05 (3) | 6 | OK | |
| H4 | engine/detailing/punching-moment.ts:137 | √f'c with punching reinforcement | √min(f'c; 70) = 8,37 MPa | 22.6.3.1: 8,3 MPa | C25 (3) | 3 | MISMATCH | Unconservative by 0,8 %. Same in `engine/foundation/pile-cap.ts:74`. `rigid-footing.ts:109` was already fixed. |
| H5 | punching-moment.ts:138-139 | With stirrups | vc = 0,17λs√f'c; vu/φ ≤ 0,5√f'c | Tablas 22.6.6.1, 22.6.6.2 | C25 (3) | 3 | UNVERIFIED (low) | The 22.6.7.1 / 8.7.6 limits (d ≥ 150 mm, d ≥ 16 dbe) were not seen in this module. |
| H6 | punching-moment.ts:65 | γv | 1 − 1/(1 + ⅔√(b1/b2)) | 8.4.2.2.2, 8.4.4.2.2 [13.5.3.2, 11.12.6.1] | C25 (3), C05 (3) | 6 | OK | |
| H7 | engine/detailing/joint-shear.ts:221-231 | Joint shear outside seismic frames | 2,0 / 1,7 / 1,7 / 1,3 / 1,7 / 1,3 / 1,3 / 1,0·√f'c·Aj | Tabla 15.4.2.3 | C25 (3) | 3 | UNVERIFIED (low) | New chapter in 318-19; matches the C25 table cell by cell. jd = 0,875d is disclosed as an assumption (`:76-80`). |
| H8 | engine/detailing/splice-checks.ts:72-77 | Lap rules | no lap above db 32; non-contact pitch ≤ min(ℓst/5; 150 mm); fy > 500 → Ktr ≥ 0,5db held open; Class B 1,3 | 25.5.1.1, 25.5.1.3, 25.5.1.5, Tabla 25.5.2.1 | C25 (3) | 3 | UNVERIFIED (low) | 25.5.1.5 adds "separated less than 150 mm"; the code holds every case open (conservative). |
| H9 | rc-sheets/wall-design.ts:93 | Wall in-plane shear above which 11.6.2 applies | Vu > 0,04·φ·√f'c·Acv | **11.6.1 / 11.6.2 as printed: 0,04·φ·αc·λ·√f'c·Acv**, αc = 0,25-0,17 (11.5.4.3) | C25, rendered p.233 (3), SP (2) | 5 | MISMATCH | The code omits αc and λ. Against the printed CIRSOC text its threshold is 4 to 6 times too high (unconservative). ACI 318-19 11.6.1 reads 0,5·φ·αc·λ·√f'c·Acv in US units (SP), i.e. 0,085-0,125 in SI. CIRSOC's "0,04 αc" looks like a double unit conversion. Ask CIRSOC; meanwhile the official text rules. |
| H10 | wall-design.ts:95-97 | 11.6.2 ratios | ρt ≥ 0,0025; ρl ≥ max(0,0025; 0,0025 + 0,5(2,5 − hw/lw)(ρt − 0,0025)) | 11.6.2 [11.10.9: same] | C25 (3), C05 (3) | 6 | OK | |
| H11 | wall-design.ts:104-105 | Table 11.6.1 | ρl 0,0012 (db ≤ 16, fy ≥ 420) / 0,0015; ρt 0,0020 / 0,0025 | Tabla 11.6.1 [14.3.2, 14.3.3] | C25 (3), C05 (3) | 6 | OK | |
| H12 | wall-design.ts:120 | Wall bar spacing | ≤ min(3h; 450 mm) | 11.7.2.1, 11.7.3.1 [14.3.5: 3h, 300 mm?] | C25 (3) | 3 | UNVERIFIED (low) | 2005 14.3.5 not read. |
| H13 | wall-design.ts:130 | Bearing wall thickness | ≥ max(100 mm; min(hu, lu)/25) | 11.3.1.1 [14.5.3.1] | C25 (3), C05 (3) | 6 | OK | |
| H14 | wall-design.ts:179-182 | Vn limit | 0,66√f'c·Acv for both editions (the 0,83 of 2005 appears only in comments, `:16`, `:179-180`) | 11.5.4.2 [11.10.3: (5/6)√f'c·h·d with d = 0,8lw (11.10.4) = 0,667√f'c·Acv] | C25 (3), C05 (3), SP (2) | 8 | OK | The two editions are equivalent (0,66 vs 0,667·Acv). |
| H15 | wall-design.ts:178 | Vc of a wall | 0,17λ√f'c·Acv | 11.5.4.3: αc = 0,25-0,17 by hw/lw | C25 (3) | 3 | MISMATCH | Conservative for squat walls (hw/lw ≤ 1,5 allows 0,25). Not checked whether `wall-design.ts` interpolates αc elsewhere. |
| H16 | engine/design/special/corbel.ts:53, :58, :60, :62, :66-67 | Corbel | Nuc ≥ 0,2Vu (or 0,2·1,6·sustained); μ = 1,4λ monolithic; Asc ≥ 0,04(f'c/fy)bw·d; Ah = 0,5(Asc − An); Vn ≤ min(0,2f'c; 3,3 + 0,08f'c; 11)·bw·d | 16.5.3.5, Tabla 22.9.4.2, 16.5.5.1(c), 16.5.5.2, Tabla 16.5.2.4 | C25 (3) | 3 | UNVERIFIED (low) | Values are the ACI ones; C25 chapter 16 was not opened cell by cell. |
| H17 | engine/design/slabs/ribbed.ts:65-69, :96 | Joists | bw ≥ 100; h ≤ 3,5bw; clear ≤ 750; topping ≥ max(s/12; 40 or 50 mm); Vc × 1,1 | 9.8.1.2-9.8.1.5, 8.8 | C25 (3) | 3 | UNVERIFIED (low) | |
| H18 | engine/design/slabs/drop-panels.ts:17-26 | Drop panel | projection ≥ h/4; extension ≥ ℓ/6 | 8.2.4 | C25 (3) | 3 | UNVERIFIED (low) | |
| H19 | engine/design/slabs/stairs.ts:105, :120-137 | Stairs | 1,4D or 1,2D + 1,6L; As,min 0,0018h; s ≤ min(3h; 300); distribution 0,0018 at ≤ min(5h; 450); h ≥ ℓ/20 or ℓ/24·(0,4 + fy/700); Mneg = wu·ℓn²/24 | 5.3.1, 7.6.1, 7.7.2.3, 24.4.3, Tabla 7.3.1.1, Tabla 6.5.2 | C25 (3) | 3 | UNVERIFIED (low) | |
| H20 | engine/design/slabs/post-tensioned.ts:162-188, :216, :227 | Post-tensioned slabs | fpj ≤ min(0,94fpy; 0,80fpu); 0,70fpu after transfer; P/A ≥ 0,9 MPa; 0,60f'ci and 0,25√f'ci at transfer; 0,45 / 0,60 f'c in service; Class U ft ≤ 0,5√f'c; bonded As 0,00075·Acf, Nc/(0,5fy) when ft > 0,17√f'c; fps of Tabla 20.3.2.4.1; φ with εty = 0,002; tendon spacing ≤ min(8h; 1,5 m) | 20.3.2.5.1, 8.6.2.1, 24.5.3, 24.5.4.1, 24.5.2.1, 8.6.2.3, 20.3.2.4.1, 21.2.2.2, 8.7.2.3 | C25 (3) | 3 | UNVERIFIED (low) | All are the ACI 318-19 values. C25 chapters 20 and 24 were not opened for each cell. |
| H21 | engine/foundation/rigid-footing.ts:110, :117; pile-cap.ts:108 | Footing flexure | As = Mu/(0,9·0,9·d·fy) ≥ 0,0018·W·t | 22.3 (strain compatibility), 13.3.3 → 7.6.1 / 8.6.1.1 | C25 (3) | 3 | UNVERIFIED (low) | A lever arm of 0,9d is an approximation, safe for lightly reinforced footings. One-way shear uses 13.2.6.2(a) correctly. The λs = 1 permission of 13.2.6.2(b) is not taken (conservative). |
| H22 | engine/foundation/pile-cap.ts:65-78 | Pile-cap one-way shear | row (c) of Tabla 22.5.5.1 with λs, ≤ 0,42; 2005: 0,17√f'c | Tabla 22.5.5.1, 13.2.6.2 | C25 (3) | 3 | UNVERIFIED (low) | For 2005 the 0,17 = 1/6 approximation uses √min(f'c; 70) (see H4). |

### 1.9 Seismic substitute (ACI 318-19 chapter 18; `rc-sheets/seismic.ts`, `wall-seismic.ts`, `column-ties.ts`, `engine/design/seismic/capacity.ts`)

These rows are not CIRSOC 201 values. CIRSOC 201-2025 §18.1 and §21.2.4 send seismic design to INPRES-CIRSOC
103 Part II 2026. The app runs them as "substitute, not verified" (`check-rows-families.ts:168`). The rows are
audited against ACI 318-19 / 318-14 as a substitute.

| # | file:line | What | Our value | ACI 318-19 clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| S1 | engine/design/seismic/capacity.ts:162-163 | lo and so | lo ≥ max(h; lu/6; 450 mm); so = 100 + (350 − hx)/3 within 100-150 mm | 18.7.5.1, 18.7.5.3(c) | SNI (2) | 2 | UNVERIFIED (low) | Unchanged from 318-14 (SNI 18.7.5.3). |
| S2 | capacity.ts:168-169 | Ash | max(0,3(Ag/Ach − 1)f'c/fyt; 0,09f'c/fyt; 0,2kf·kn·Pu/(fyt·Ach) when Pu > 0,3Ag·f'c or f'c > 70); kf = f'c/175 + 0,6 ≥ 1, kn = nl/(nl − 2) | Tabla 18.7.5.4 | SNI (2) | 2 | UNVERIFIED (low) | kf and kn were introduced in 318-14 (SNI). |
| S3 | capacity.ts:158 | High-axial column | Pu > 0,3·Ag·f'c or f'c > 70 → every bar held, hx ≤ 200 mm | 18.7.5.2(f) | SNI (2) | 2 | UNVERIFIED (low) | |
| S4 | capacity.ts:187, :197 | Joint shear in special frames | φ = 0,85; γ = 1,7 / 1,2 / 1,0 | Tabla 18.8.4.1, 21.2.4.4 | SNI (2) | 2 | UNVERIFIED (low) | SNI Table 18.8.4.1 shows the same γ. 318-19 adds column-continuity rows (not modelled). |
| S5 | capacity.ts:68-72, :139-140 | Capacity shear | Vc = 0 when the seismic share ≥ 0,5Ve (columns also Pu < Ag·f'c/20); beam hoops at s ≤ min(d/4; 6db; 150) | 18.6.5.2, 18.7.6.2.1, 18.6.4.4 | SNI (2) | 2 | UNVERIFIED (low) | 6db is for Grade 420 (5db for Grade 550 in 318-19). |
| S6 | rc-sheets/column-row.ts:26 | ρ max in special-frame columns | 0,06 | 18.7.4.1 | SNI (2) | 2 | UNVERIFIED (low) | |
| S7 | rc-sheets/column-ties.ts:88 | Mid-height hoop spacing | min(6db; 150 mm) | 18.7.5.5 | SNI (2) | 2 | UNVERIFIED (low) | |
| S8 | rc-sheets/seismic.ts:36-39 | Beam moment ratios | M+ ≥ ½M− at the face; any section ≥ ¼ of the end maximum | 18.6.3.2 | SNI (2) | 2 | UNVERIFIED (low) | |
| S9 | rc-sheets/wall-seismic.ts:50-51, :64, :81-87, :105-115 | Special walls | two curtains if Vu > 0,17√f'c·Acv or hw/lw ≥ 2; σ ≥ 0,2f'c triggers boundary elements, carried while ≥ 0,15f'c; length max(c − 0,1lw; c/2); hx ≤ min(350; 2t/3); s ≤ min(t/3; 6db; so); Ash 0,3 / 0,09; edge ties when ρ > 2,8/fy at s ≤ min(200; 8db) | 18.10.2.2, 18.10.6.3, 18.10.6.4, 18.10.6.5 | SNI (2) | 2 | UNVERIFIED (low) | hw/lw ≥ 2 for two curtains and hx ≤ 2t/3 are 318-19 additions; SNI does not confirm them. |
| S10 | engine/design/check-rows-families.ts:164-171 | Status of every chapter 18 row | "substitute, not verified", ratio null | CIRSOC 201-2025 §18.1, §21.2.4 | C25 (3) | 3 | OK | Correctly labelled. Under 2005, CIRSOC 201-2005 §9.3.4 sends seismic combinations to IC2 §1.6: φ = 0,90 for flexure with any axial force, 0,85 shear and torsion, 1,00 for capacity actions. See FINDINGS. |

**Totals (rows in section 1):** OK 73 · MISMATCH 22 · UNVERIFIED 52 (1 risky: C11) · OUTDATED EDITION 0 (147 rows).
Of the 22 mismatches, 9 are unconservative: A23, C3, B6, B7, C15, F5, F8, H9, and H4 (0,8 %). The other 13
are conservative or concern labels only.

---

## 2. FINDINGS

By severity. "Unconservative" means the app can pass something the code forbids.

**F-1. Shallow beams under CIRSOC 201-2025 skip the minimum shear reinforcement (A23, C3).**
`engine/src/postprocess/cirsoc201_check.rs:546-549` returns "not missing" for every beam with h ≤ 250 mm.
`engine/codes/argentina/cirsoc201.ts:641-643` does the same in the legacy designer.
- *Correct:* CIRSOC 201-2025 9.6.3.1 and Tabla 9.6.3.1 exempt such beams only while Vu ≤ φVc. Above φVc,
  Av,min is required (checked on the rendered INTI page 199; same in ACI 318-19 9.6.3.1).
- *Consequence:* a shallow beam with Vu > φVc and Av < Av,min passes the Rust check. The verifier catches it as
  `enginePending` (`engine/station-design-forces.ts:3047-3054`). The legacy designer and any caller of the batch
  check do not.
- *Fix:* `let shallow = m.h <= 0.25 && m.edition == E2005;`. For 2025, return `vu > φ·vc && av_below_min` when
  h ≤ 0,25. Mirror this at `cirsoc201.ts:643`.

**F-2. 2005 slab bar spacing omits the 25·db limit (B6, B7).**
`engine/src/postprocess/cirsoc201_design.rs:261` uses min(2,5h; 250 mm) one-way and min(2h; 250 mm) two-way.
- *Correct:* CIRSOC 201-2005 7.6.5 and 10.5.4 give s ≤ min(2,5h; **25db**; 300 mm); 13.3.2 gives ≤ 2h for
  two-way, with 7.6.5 also applying.
- *Consequence:* `losas.ts:142-206` chooses Ø6 to Ø16 bars. A 2005 slab with Ø6 at 200-250 mm, or Ø8 at 225-250
  mm, is accepted; 2005 allows 150 and 200 mm.
- *Fix:* return the limit as a function of db, or pass db to `slab_provisions`, and take
  min(2,5h; 25db; 0,30) one-way, min(2h; 25db; 0,30) two-way, min(3h; 0,30) for shrinkage steel. Also correct
  As,min to 0,0018 (fy ≤ 420) and 0,0018·420/fy ≥ 0,0014 above (B5, B8, both conservative today).

**F-3. Wall minimum-reinforcement threshold differs from the printed CIRSOC text (H9).**
`rc-sheets/wall-design.ts:93` uses Vu > 0,04·φ·√f'c·Acv.
- *Printed text:* CIRSOC 201-2025 11.6.1 and 11.6.2 read Vu ≤ / > 0,04·φ·**αc·λ**·√f'c·Acv, with αc =
  0,25-0,17 (rendered INTI page 233). That makes the code's threshold 4 to 6 times too high against the printed
  text.
- *ACI:* ACI 318-19 11.6.1 is 0,5·φ·αc·λ·√f'c·Acv in US units, with αc = 3-2 (SP). In SI that is 0,085-0,125.
  So CIRSOC's printed formula appears to carry a unit-conversion error.
- *Consequence:* walls with 0,007-0,01·φ√f'c·Acv < Vu ≤ 0,04·φ√f'c·Acv get Table 11.6.1 minimums (ρl down to
  0,0012) instead of 11.6.2 (ρ ≥ 0,0025).
- *Fix:* apply the printed formula, and record the disagreement with ACI in the clause note. Better, raise it
  with INTI-CIRSOC as a possible erratum. The smallest code change multiplies the threshold by αc (and λ).

**F-4. No limit on second-order moments (C15).**
`cirsoc201.ts:1531` only warns above δns = 2,0.
- *Correct:* CIRSOC 201-2025 6.2.5.3: Mu including second-order effects ≤ 1,4·Mu from first-order analysis
  (ACI 318-19 6.2.5.3).
- *Consequence:* a slender column with δ between 1,4 and 2,0 passes silently.
- *Fix:* fail (or refuse) when Mc/M2 > 1,4 under 2025. `rc-sheets/column-row.ts:632-640` computes the ratio
  already ("moment with every second-order effect over the first-order moment"); check that it enforces 1,4.

**F-5. 2005 bar spacing drops the aggregate term (F8).**
`codes/cirsoc201/spacing.ts:86, :104`.
- *Correct:* CIRSOC 201-2005 7.6.1 (beams: ≥ db, 25 mm, 1,33·dagg) and 7.6.3 (columns: ≥ 1,5db, 40 mm,
  1,33·dagg). The comment at `:23-31` asserting the opposite is wrong.
- *Consequence:* with 25 mm aggregate a beam layout at 25-33 mm clear passes under 2005.
- *Fix:* pass `(4/3)·maxAggregateSizeMm` in the 2005 branches as in 2025, and cite 7.6.1 / 7.6.3.

**F-6. βdns default 0,6 and "PuD + 0,2·PuL" (C11).**
`cirsoc201.ts:1112-1118`.
- *Correct:* βdns is the ratio of the largest factored sustained axial load to the largest factored axial load
  (6.6.4.4.4). In 1,4D it is 1,0.
- *Consequence:* EIeff is overstated by up to 25 %, so δns is understated, in dead-load-dominated combinations.
- *Fix:* default βdns = 1,0 when no split is given (the conservative reading), or compute it per combination
  from the load cases the combination holds.

**F-7. 2005 shear-spacing rule now implementable; the comment is wrong (G3).**
`codes/cirsoc201/transverse-spacing.ts:96-124`.
- *Correct:* CIRSOC 201-2005 11.5.5.1: s ≤ d/2 ≤ 400 mm, halved when Vs > ⅓√f'c·bw·d (11.5.5.3). The comment
  says 600 mm.
- *Consequence:* no beam reaches VERIFIED under 2005.
- *Fix:* add a 2005 evaluator with those two rows (no across-width rule) and correct the comment.

**F-8. Spiral columns take the stirrup cover (F5).**
`codes/cirsoc201/cover.ts:36-37`.
- *Correct:* Tabla 20.5.1.3.1(c): spirals 35 mm (control) / 40 mm.
- *Consequence:* 10 mm short for a spiral column.
- *Fix:* add `spiral?: boolean` and use 35 / 40.

**F-9. Edition leaks (2005 projects computed or labelled with 2025 rules).** All are low severity, and most are
conservative:
- β1 break at 28 instead of 30 MPa (A3, conservative);
- ld from Table 25.4.2.3 instead of [12.2.2] (C19, ±2 %);
- ldc 0,043 instead of 0,04 (E10, conservative);
- Bischoff Ie instead of Branson (F17, usually conservative);
- crack-control clause label (F12);
- for seismic combinations CIRSOC 201-2005 9.3.4 sends φ to INPRES-CIRSOC 103-II §1.6 (0,90 flexure and axial,
  0,85 shear and torsion). The app uses 9.3.2 (lower φ, conservative).

*Fix:* branch on edition where the 2005 text differs; the 2005 PDF is free on INTI (see SOURCES).

**F-10. Compression lap (E11).**
`codes/cirsoc201/anchorage.ts:312-313` and `rc-sheets/column-row.ts:371`.
- *Correct:* CIRSOC 201-2025 25.5.5.1 and 2005 12.16.1 use 0,07·fy·db and state the scope f'c ≥ 20 MPa, with no
  ×4/3 clause.
- *Consequence:* for H-20 the lap comes out 35 % long. This is conservative, but it costs steel in every
  Argentine column.
- *Fix:* `0.07`, and drop the ×4/3 for CIRSOC (keep it in the ACI family path, where 318-19 has f'c < 21 MPa).

**F-11. Report text for stirrup hooks (C18).**
`cirsoc201.ts:1241-1243`.
- *Correct:* Tabla 25.3.2 asks max(6dbe; 75 mm) at 135°.
- *Consequence:* a printed detail that is too short.
- *Fix:* reuse `standardHook` from `codes/cirsoc201/bar-geometry.ts`.

**F-12. Minor.**
- √min(f'c; 70) where 8,3 MPa is the cap (H4: `engine/detailing/punching-moment.ts:137`,
  `engine/foundation/pile-cap.ts:74`; 0,8 % unconservative).
- (1/6) where the 2025 table prints 0,17 (G4, conservative).
- Cm floor 0,4 kept under 2025 (C10, conservative).
- Wall Vc fixed at 0,17 (H15, conservative for squat walls).
- Flange-in-tension minimum steel (A28, a gap).
- Dead crack-width code with unsourced limits (F24).

**Risky UNVERIFIED rows.** C11 (βdns, also listed as F-6) is the only one. Bidirectional one-way shear
(CIRSOC 201-2025 22.5.1.11, ACI 318-19 22.5.1.11) was not found anywhere in the code (searched
`22.5.1.11`, "bidirectional"). A column with Vu,x/φVn,x and Vu,y/φVn,y both above 0,5 must satisfy
Vu,x/φVn,x + Vu,y/φVn,y ≤ 1,5. That is a coverage gap that can pass a column the code fails.

---

## 3. COVERAGE: ACI 318-19 and what Stabileo implements (through CIRSOC 201-2025)

ACI 318-19 *Building Code Requirements for Structural Concrete* covers design and construction of structural
concrete in buildings and, where the building code adopts it, other structures. It uses strength design (load
factors from ASCE 7 or its chapter 5, φ factors in chapter 21) and SI or US units, with US governing. Its scope
limits:

- f'c ≥ 17 MPa (2500 psi) for structural concrete;
- fy limited by member and use (Table 20.2.2.4, up to Grade 100 / 690 MPa in some members since 318-19).

CIRSOC 201-2025 adopts it chapter by chapter, raises the minimum f'c to 20 MPa and keeps reinforcement to
220 / 420 / 500 MPa (ψg rows).

Legend: **yes** implemented and checked; **partly** some provisions; **no** not implemented; *substitute* run
from ACI 318-19 but labelled not verified.

| Ch. | Content (inputs → outputs, checks, limits) | Stabileo |
|---|---|---|
| 1 | General: scope, jurisdiction, licensed design professional, construction documents, approval of special systems. | partly (project metadata; scope limits not enforced as checks) |
| 2 | Notation and terminology. | n/a |
| 3 | Referenced standards (ASTM, AWS, ASCE 7). | n/a |
| 4 | Structural system requirements: materials, design loads, load path, strength, serviceability, durability, sustainability, structural integrity, fire resistance, seismic design category. Inputs: system and SDC. Outputs: which chapters apply. | partly (system choice; seismic category via the loads family) |
| 5 | Loads: factored combinations (5.3.1: 1,4D; 1,2D + 1,6L + 0,5(Lr or S or R); …; 0,9D + 1,0E), load-pattern rules (5.3.4). | yes, in the loads family (CIRSOC 101 / ASCE 7 combinations; out of this audit) |
| 6 | Structural analysis: modelling assumptions, effective flange (6.3.2), approximate coefficients (6.5), first-order elastic with cracked stiffness (6.6.3: 0,70Ig columns, 0,35Ig beams, 0,25Ig slabs), slenderness limits (6.2.5), moment magnifier (6.6.4: Q, k, EIeff, Cm, δns, δs, M2,min), 1,4 cap on second-order moments (6.2.5.3), redistribution (6.6.5), second-order elastic (6.7), inelastic (6.8), FE (6.9). | partly: 6.3.2 yes; 6.5 partly (stairs); 6.6.3 yes; 6.6.4 yes (braced and sway, Q ≤ 0,05, δs ≤ 1,5); 6.2.5.3 **no** (F-4); 6.7 via the solver's P-Δ; 6.6.5 and 6.8 not verified |
| 7 | One-way slabs: minimum thickness (Tabla 7.3.1.1), strain limit, As,min 0,0018Ag, spacing min(3h; 450) [CIRSOC 300], shear, shrinkage and temperature, integrity (7.7.7, new). | yes (7.7.7 not verified) |
| 8 | Two-way slabs: minimum thickness (8.3.1.1-2), strength, moment transfer γf·Msc in bslab and γv·Msc in shear (8.4.2-8.4.4), As,min, spacing (8.7.2.2), integrity (8.7.4.2), corner reinforcement (8.7.3), shear reinforcement (8.7.6-8.7.7), drop panels (8.2.4), post-tensioned slabs (8.6.2, 8.7.5), joists (8.8), direct design and equivalent frame (8.10-8.11). | partly: thickness, punching with moment transfer, stirrups, drop panels, PT load balancing, joists yes; DDM/EFM coefficients, integrity bars, corner steel, headed studs not verified or no |
| 9 | Beams: minimum depth (9.3.1), strain limit (9.3.3.1), flexure, shear and torsion strength, As,min (9.6.1), Av,min (9.6.3), torsion minimums (9.6.4), development and cut-off (9.7.3), skin (9.7.2.3), stirrup spacing along and across (9.7.6.2.2), torsion spacing (9.7.6.3.3), integrity (9.7.7), hangers (9.7.6.2.1 commentary), joists (9.8), deep beams (9.9). | yes for 9.3-9.7 (with F-1); deep beams (9.9) **no**; hangers partly |
| 10 | Columns: dimension limits (CIRSOC adds 200 mm and Ø12, spirals 300 mm and Ø10), ρ 1-8 %, minimum bars (4 / 3 / 6), splices (10.7.5), ties and spirals (10.7.6), minimum shear (10.6.2), biaxial bending. | yes (minimum 6 bars for spirals not seen in the circular calculator) |
| 11 | Walls: minimum thickness, axial-flexure, simplified axial (11.5.3), in-plane shear (11.5.4: αc, ρt, 0,66 cap), out-of-plane shear, minimum reinforcement (11.6), spacing (11.7), slender walls alternative (11.8). | partly: 11.3, 11.5.4, 11.6 (F-3), 11.7 yes; 11.8 no |
| 12 | Diaphragms: design forces, collectors, chords, shear transfer, minimum reinforcement. | no (design checks); rigid-diaphragm assumption in analysis only |
| 13 | Foundations: shallow footings (flexure at face, one-way and two-way shear, bar distribution γs = 2/(β + 1), 13.2.6.2 permissions), mats, pile caps (13.4.2.5 reaction share), deep foundation members (13.4). | partly: isolated and combined footings, pile caps yes; mats partly; deep piles structural design no |
| 14 | Plain concrete. | no |
| 15 | Beam-column and slab-column joints (new in 318-19): joint shear (Tabla 15.4.2.3), confinement by transverse beams (15.2.8), transverse reinforcement (15.7). | partly (15.4 yes; 15.7 through column ties) |
| 16 | Connections: force transfer at column bases (16.3: bearing, dowels ≥ 0,005Ag), horizontal shear in composite members (16.4), corbels and brackets (16.5). | partly: corbels yes; dowels at footings partly; 16.4 no |
| 17 | Anchoring to concrete (cast-in and post-installed anchors: steel, breakout, pullout, side-face blowout, pryout, interaction). | no in the concrete module (base plates are in the steel connection module; not audited) |
| 18 | Earthquake-resistant structures: ordinary, intermediate and special frames, special walls, coupling beams, diaphragms, foundations, members not in the SFRS (18.14); capacity design (Mpr, Ve), confinement (lo, so, Ash), strong column (ΣMnc ≥ 1,2ΣMnb), joint shear, boundary elements, drift capacity of walls. | *substitute* (frames, joints, walls); coupling beam by INPRES-CIRSOC 103-II 2005 §3.8.1; not verified by design |
| 19 | Concrete: specified strength, Ec = 4700√f'c, fr = 0,62λ√f'c, λ, durability (exposure categories F, S, W, C; max w/cm; min f'c; air; cementitious limits). | partly: mechanical properties yes; durability tables **no** (CIRSOC: Tablas 19.3.1, 19.3.2 not used by the cover routine) |
| 20 | Steel reinforcement properties (fy limits, Es), prestressing steel stresses (20.3.2), embedments, cover (Tabla 20.5.1.3.1 [CIRSOC table]), corrosion protection. | yes (cover table, PT stresses); durability-driven cover increase (20.5.1.3.7) no |
| 21 | Strength reduction factors: Tabla 21.2.1, Tabla 21.2.2 (εty to εty + 0,003), seismic modifications (21.2.4). | yes (21.2.4 → INPRES-CIRSOC 103-II, substitute) |
| 22 | Sectional strength: assumptions (22.2), flexure (22.3), axial and combined (22.4), one-way shear (22.5, Tabla 22.5.5.1, λs, 22.5.1.11 bidirectional), two-way shear (22.6, λs, shear reinforcement), torsion (22.7), bearing (22.8), shear friction (22.9). | yes, except 22.5.1.11 **no** and 22.8 partly |
| 23 | Strut-and-tie method: struts (βs), ties, nodes (βn), minimum distributed reinforcement, φ = 0,75. | no |
| 24 | Serviceability: deflection (Tabla 24.2.2 limits; Ie of Tabla 24.2.3.5; λΔ), crack control (Tabla 24.3.2), shrinkage and temperature (24.4), prestressed classes U, T, C (24.5). | yes |
| 25 | Reinforcement details: spacing (25.2), hooks and bends (25.3), development (25.4: straight, hooked, headed, mechanical, compression, bundled, welded wire), splices (25.5), bundles (25.6), transverse (25.7), PT anchorage zones (25.9). | partly: 25.2, 25.3, 25.4 straight / hooked / compression, 25.5, 25.7 yes; headed and mechanical bars, bundles, PT anchorage zones no |
| 26 | Construction documents and inspection: design information, compliance, tolerances (26.6.2), formwork, inspection. | partly (tolerances, drawing data) |
| 27 | Strength evaluation of existing structures (analytical, load tests: 0,9·… criteria). | no |
| App. A | Design verification using nonlinear response history analysis (new in 318-19). | no |

**ACI 318-25 additions** (ACI seminar flyer, ICC course listings; qualitative):
- post-installed reinforcing bars;
- clarified one-way shear with a lower bound on Vc;
- anchorage of closely spaced bar groups;
- headed bars as shear reinforcement;
- deep foundations fully included;
- new mechanical-splice rules;
- revised seismic detailing (relief on special-wall shear amplification);
- appendices on sustainability and resilience and on performance-based wind design;
- references to ACI CODE-319, ACI/PTI 320 and ACI 440.11 (GFRP).

None of these is implemented. CIRSOC 201-2025 takes "partial updates" from 318-25; which ones was not audited
clause by clause.

---

## 4. RELATIONS

**Derivation.** These rows rest on the official prefaces, the Indonesian standard's own title page and
ICC/StructurePoint summaries. Rows marked "not verified" were not confirmed this session.

| Code | Country | Mother edition | Source of the statement |
|---|---|---|---|
| CIRSOC 201-2025 | AR | ACI 318-19 with partial ACI 318-25 updates | CIRSOC 201-2025 preface (official) |
| CIRSOC 201-2005 | AR | ACI 318-05 | CIRSOC 201-2005 preface (official); C25 commentary C13.2.6.2 also writes "CIRSOC 201-05 (ACI 318-05)" |
| INPRES-CIRSOC 103 Part II 2005 / 2021 | AR | NZS 3101 lineage (Paulay-Priestley capacity design), not ACI 318 Ch. 18 | 2021 edition's references list NZS 3101:1995/2006 (INTI PDF) |
| NSR-10 Título C | CO | ACI 318S-08 with modifications | UNAL/Escuela Colombiana lecture (Segura); Decreto 926/2010 |
| E.060 (2009) | PE | ACI 318-05/-08 | not verified |
| NTC Concreto CDMX 2023 | MX | own code; detailing partly ACI-aligned | not verified |
| NCh 430:2008 + DS 60 (2011) | CL | ACI 318-05 adopted with Chilean exceptions; DS 60 updates to ACI 318-08 and adds wall rules after 2010 Maule | not verified |
| SNI 2847:2019 | ID | ACI 318M-14 "MOD", with a list of technical deviations (Lampiran B) | SNI 2847:2019 title page and Annex B (legal) |
| NSCP 2015 Sec. 4 | PH | ACI 318-14 | not verified (copy listed in RELEVAMIENTO) |
| SBC 304-2018 | SA | ACI 318-14 | not verified (3P copy listed) |
| BNBC 2020 Part 6 Ch. 5 | BD | ACI 318 (edition not verified) | not verified |
| Topic 9 (Mabhas 9) | IR | partly ACI-based, with material factors instead of φ | not verified |
| TS 500 (2000) | TR | hybrid: ACI-style detailing, European γc = 1,5 / γs = 1,15 | not verified |

**CIRSOC 201-2025 against its mother (ACI 318-19)**, from the official text this session:

| Topic | ACI 318-19 | CIRSOC 201-2025 | Direction |
|---|---|---|---|
| Stirrup spacing caps (Tabla 9.7.6.2.2) | 600 mm / 300 mm | 400 mm / 200 mm | CIRSOC stricter |
| Av,min threshold (9.6.3.1) | φ·0,083λ√f'c·bw·d (SI) | φ·0,085λ√f'c·bw·d | CIRSOC 2 % more lenient |
| fy in Po (22.4.2.1) | ≤ 550 MPa (80 ksi) (SP) | ≤ 500 MPa | CIRSOC stricter |
| Hooked development (25.4.3.1) | (fy·ψe·ψr·ψo·ψc/(23λ√f'c))·db^1,5 (GH) | 0,24·fy·ψe·ψs·ψcc·ψr/(λ√f'c)·db (318-14 form) | 318-19 is longer for large bars; CIRSOC kept the older equation. ACI 318-25 returns to the 318-14 form with a bar-size modifier (ICC listing) |
| Development split (Tabla 25.4.2.3) | No. 19 and smaller / No. 22 and larger | db ≤ 16 / db > 16 mm | CIRSOC: Ø20 takes the 1,7 / 1,1 row (longer) |
| Grade factor ψg | 280/420 → 1,0; 550 → 1,15; 690 → 1,3 | 220/420 → 1,0; 500 → 1,15 | grades adapted |
| Column dimensions (10.3.1) | none | ≥ 200 mm, bars ≥ Ø12; spiral columns ≥ 300 mm, spiral ≥ Ø10 | CIRSOC adds limits |
| Tie diameters (Tabla 25.7.2.2) | No. 10 (≤ No. 32), No. 13 above | Ø6 / Ø8 / Ø10 / Ø12 by bar size | CIRSOC allows Ø6 ties for ≤ Ø16 bars |
| Unsupported bars (25.7.2.3b) | ≤ 150 mm clear | ≤ min(15 dbe; 150 mm) | CIRSOC stricter for thin ties |
| Cover (Tabla 20.5.1.3.1) | 40 mm beams/columns, 20 mm slabs (≤ No. 36), 75 mm cast against earth | 35 ≥ db + 5 (25 to stirrups), 25 ≥ db + 5 slabs, 55 footings on lean concrete; +5 mm without execution control | CIRSOC values from CIRSOC 200-2024 |
| Compression lap (25.5.5.1) | 0,071·fy·db, +⅓ if f'c < 21 MPa | 0,07·fy·db, scope f'c ≥ 20 MPa | equal in practice |
| Tolerances (Tabla 26.6.2.1a) | ±10 / ±13 mm, bottom −6 mm (soft metric) | ±10 / ±15 mm, bottom −5 mm | CIRSOC more lenient on d > 200 mm |
| Minimum f'c | 17 MPa | 20 MPa (scope rows) | CIRSOC stricter |
| Seismic (Ch. 18, 21.2.4) | inside the code | delegated to INPRES-CIRSOC 103-II "2026" | different family (NZ) |
| Wall threshold (11.6.1) | 0,5·φ·αc·λ·√f'c·Acv (US αc) | printed 0,04·φ·αc·λ·√f'c·Acv (SI αc) | probable erratum (F-3) |

**CIRSOC 201-2005 against ACI 318-05**, from the 2005 text:
- β1 breaks at 30 MPa (ACI 28);
- column ties at 12db (ACI 16db) and the tie-diameter table above;
- ldc constant 0,04 (ACI SI 0,043);
- fy and fyt ≤ 500 MPa for design (9.4);
- seismic φ from INPRES-CIRSOC 103-II §1.6 (0,90 / 0,85);
- shear spacing ≤ 400 mm (ACI 600);
- fr = 0,625√f'c.

**ACI 318-14 → 318-19 → 318-25.** Sources: GH, SP, ACI seminar flyer.

- *One-way shear:* the eight expressions of 318-14 22.5.5-22.5.7 become Tabla 22.5.5.1.
  - Row (a) when Av ≥ Av,min: 0,17λ√f'c + Nu/6Ag.
  - Row (b), also permitted: 0,66λρw^⅓√f'c + Nu/6Ag.
  - Row (c) when Av < Av,min: 0,66λsλρw^⅓√f'c + Nu/6Ag.
  - Limits: Nu/6Ag ≤ 0,05f'c and Vc ≤ 0,42λ√f'c·bw·d.
  - Size factor λs = √(2/(1 + 0,004d)) ≤ 1, also in all three two-way expressions.
  - Bidirectional one-way shear interaction (22.5.1.11) is new.
- *Minimum shear:* threshold rewritten as φ·0,083λ√f'c·bw·d (was 0,5φVc). Table 9.6.3.1 exemptions now hold
  only while Vu ≤ φVc. A new across-width leg spacing (Tabla 9.7.6.2.2).
- *Strain limits:* tension-controlled at εty + 0,003. Slabs and beams must be tension-controlled (was εt ≥ 0,004).
- *Slab minimum steel:* 0,0018Ag for every grade (318-14: 0,0020 below Grade 60, 0,0018·60/fy ≥ 0,0014 above).
- *High-strength bars:* Grade 80 and 100.
  - ψg 1,15 and 1,3.
  - Ktr ≥ 0,5db along laps and development for fy ≥ 550 MPa (9.7.1.4, 10.7.1.3, 25.5.1.5).
  - fy ≤ 550 MPa in As,min of beams and in Po.
  - two-way slab deflections with fy > 550 MPa checked with a reduced fr = 5√f'c psi (≈ 0,42√f'c MPa) (8.3.1.1, SP).
  - Special walls allow Grade 100 (GH).
- *Hooks and headed bars:* ldh = (fy·ψe·ψr·ψo·ψc/(23λ√f'c))·db^1,5 with new ψo, ψc and ψp (headed). ACI 318-25
  returns to the 318-14 linear equation with a bar-size modifier.
- *Deflection:* Bischoff-Scanlon Ie replaces Branson.
- *Walls:* 11.5.4 unified with 18.10.4 (αc form, 0,66√f'c·Acv cap). 11.6.1 threshold changed to
  0,5φαcλ√f'c·Acv (US).
- *Seismic Ch. 18 (318-19):*
  - special walls: shear amplification Ωv·ωv, drift-capacity check of special boundary elements, hx ≤ 2t/3 and
    ≤ 350 mm, two curtains when hw/lw ≥ 2;
  - columns: Ash with kf·kn above 0,3Ag·f'c;
  - ductile coupled walls;
  - 5db spacing for Grade 550.
- *ACI 318-25:* relief on special-wall shear, A615 no longer allowed as longitudinal bars in special systems,
  post-installed rebar, new appendices (see COVERAGE).

**US family against EN 1992-1-1** (recommended values, EC2 official reprint). Comparisons are at the same
nominal materials; load factors differ (ACI 1,2D + 1,6L, EN 1,35G + 1,5Q), so they show tendency, not exact
safety.

| Topic | ACI 318-19 / CIRSOC 201-2025 | EN 1992-1-1 | Example and verdict |
|---|---|---|---|
| Beam minimum tension steel | max(0,25√f'c; 1,4)/fy·bw·d | max(0,26·fctm/fyk; 0,0013)·bt·d (9.2.1.1) | f'c 25 / C25/30 at fy 500: US 0,0028; EC2 0,26·2,6/500 = 0,00135. **US ≈ 2× stricter** |
| Slab minimum steel | 0,0018·Ag (gross) | same as beams, on bt·d | h 200, d 170: US 0,0021·bd vs EC2 0,00135·bd. **US stricter** |
| Column minimum and maximum steel | 1 % and 8 % of Ag | max(0,10NEd/fyd; 0,002Ac) and 4 % (8 % at laps) (9.5.2) | **US 5× stricter on the minimum**, EC2 stricter on the maximum outside laps |
| Minimum shear reinforcement | max(0,062√f'c; 0,35)/fyt | ρw,min = 0,08√fck/fyk (9.5N; DE NA 0,16fctm/fyk) | f'c 25, fy 420: US 0,00083; EC2 at 500: 0,0008. Similar |
| Shear without stirrups | φ·0,66λsρw^⅓√f'c (row c), φ = 0,75 | 0,12·k·(100ρl·fck)^⅓, k = 1 + √(200/d) ≤ 2, ≥ 0,035k^1,5·fck^0,5 (6.2.2) | d 500, ρ 1 %, 25 MPa: US φVc/bd = 0,44 MPa; EC2 0,57 MPa. **US more conservative** at depth (same √(1/d)-type size effect) |
| Maximum stirrup spacing | d/2 ≤ 600 (ACI), ≤ 400 (CIRSOC) | 0,75d (9.6N) | **US stricter** |
| Punching, no reinforcement | φ·0,33λs√f'c at d/2 | 0,12·k·(100ρl·fck)^⅓ at 2d (6.47) | square column 400, d 200, ρ 1 %, 25 MPa: US 0,75·0,33·5·2400·200 = 594 kN; EC2 0,70·4113·200 = 577 kN. Close; EC2 rewards higher ρ, US ignores ρ |
| Column ties | min(16db; 48dt; b) (ACI, CIRSOC 2025); 12db (CIRSOC 2005) | min(20φ; b; 400 mm), × 0,6 near beams and laps (9.5.3) | **US stricter** in the field; EC2 has the 0,6 zones, ACI only seismic lo |
| Slab bar spacing | min(3h; 450) [CIRSOC 300]; two-way 2h at critical sections | 3h ≤ 400 main, 3,5h ≤ 450 secondary (9.3.1.1) | similar; CIRSOC strictest |
| Crack control | bar spacing (Tabla 24.3.2), no width check | wk ≤ 0,3-0,4 mm (7.3.1) or bar tables | different method |
| Deflection | span tables (Tabla 9.3.1.1) or Ie with limits ℓ/240-ℓ/480 | ℓ/d with ρ (7.16), limits span/250 and span/500 | EC2 ℓ/d depends on ρ; US does not |

**Where the US family covers what EN 1992 leaves to others, or the reverse:**
- ACI 318 holds seismic detailing (Ch. 18), anchoring to concrete (Ch. 17), strut-and-tie (Ch. 23), evaluation
  of existing structures (Ch. 27) and joint shear outside seismic frames (Ch. 15). EN puts these in EN 1998-1,
  EN 1992-4, Annex J/§6.5 and nowhere (assessment is national).
- A CIRSOC user can borrow ACI 318-19 chapter 17 for anchors, since CIRSOC 201-2025 chapter 17 transcribes it.
- EN 1992-1-2 fire design has no ACI 318 counterpart (ACI 216.1). Stabileo's `engine/design/fire/fire.ts` is
  outside this family.

---

## 5. SOURCES

| Id | Title | Edition | Issuer | URL | Kind | Access | What was checked |
|---|---|---|---|---|---|---|---|
| C25 | Reglamento CIRSOC 201-2025, Reglamento Argentino de Estructuras de Hormigón | 2025 | INTI-CIRSOC / Secretaría de Obras Públicas | https://icomunicacion.inti.gob.ar/2025/cirsoc/Reglamento_CIRSOC_201-25.pdf (converted in repo `docs/codes/CIRSOC/markdown/cirsoc-201-2025/`) | official | free | Every 2025 clause in section 1. Pages 199 (9.6.3.1) and 233 (11.6.1) were re-rendered from the INTI PDF to read glyphs lost in the Markdown. The file INTI serves today is 31 243 386 bytes, SHA-256 `cecd21d7…78a3`. The repo's SOURCES lists 13 885 242 bytes, `ee91d038…03ec`. The two pages compared agree; a re-issue with errata cannot be excluded and was not diffed. |
| C25c | Same, commentary column | 2025 | INTI-CIRSOC | as above | official commentary | free | C9.3.3.1 (former 0,004), C21.2.2 (former 0,005), C25.4.2.3 example, C13.2.6.2 |
| C05 | Reglamento CIRSOC 201-2005 | 2005 (in force from 2013 by Res. SOP 247/2012) | INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/area100a/reglamento201completo.pdf | official | free | Preface (ACI 318-05); 7.6.1, 7.6.3, 7.6.5, 7.10.5.1-3, 7.12.2; 8.5.1, 8.10; 9.3.2-9.3.5, 9.4, 9.5.2.3, 9.5.2.5; 10.2.7.3, 10.3.5, 10.5.1-4, 10.6.4, 10.6.7, 10.9.1, 10.11.2, 10.12.2-3; 11.1.2, 11.3.2.3, 11.5.2, 11.5.5, 11.5.6, 11.5.7.9, 11.10.3; 12.1.2, 12.2.2, 12.3.2, 12.5.2, 12.16.1, 12.17.2; 13.3.2; 14.3.2-3, 14.5.3.1 |
| IC2 | INPRES-CIRSOC 103 Parte II, Construcciones de Hormigón Armado | 2005 | INPRES / INTI-CIRSOC | repo `docs/codes/CIRSOC/markdown/inpres-cirsoc-103-ii/` | official | free | §1.6 φ factors |
| IC2-21 | INPRES-CIRSOC 103 Parte II | Edición abril 2021 ("APROBADO") | INPRES / INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/06-reglamentos-2da-generacion/area100/06_Area100_06-Reglamento-IC-103-Parte-II-2021_APROBADO.pdf | official | free | Cover, edition, NZS 3101 references. Not audited further. The repo states no 2021 edition was supplied; it is public. Whether it is the "2026" edition CIRSOC 201-2025 §18.1 names was **not verified**. |
| SNI | SNI 2847:2019, Persyaratan beton struktural untuk bangunan gedung (ACI 318M-14 MOD) | 2019 | BSN (Indonesia) | https://lmsspada.kemdiktisaintek.go.id/pluginfile.php/543340/mod_resource/content/1/SNI%202847-2019%20Persyaratan%20Beton%20Struktural%20Untuk%20Bangunan%20Gedung%20dan%20penjelasan.pdf | legal (derived code, government LMS copy) | free | Mother edition (title page); Tabel 18.8.4.1; Tabel 18.7.5.4, kf, so, hx; 0,062 in Av,min; 0,071 / 0,13fy compression lap; 18,5 in Tabel 9.3.1.1; 16db; 0,043; 0,70Ig / 0,35Ig; Pu(15 + 0,03h). Equations are partly images; only grep-confirmed values were counted. |
| GH | S.K. Ghosh, *An Overview of Changes from ACI 318-14 to ACI 318-19* (ICC Spring Interchange) | 2019 | ICC / S.K. Ghosh Associates | https://iccsafe.org/wp-content/uploads/An-Overview-of-Changes-from-ACI-318-14-to-ACI-318-19.pdf | handbook / commentary | free | 7.3.3.1 and 9.3.3.1 strain limits; 21.2.2.1; 0,0018Ag; λs introduced for beams and two-way slabs; three Vc expressions; 22.5.3.1 10 000 psi; hooked bars db^1,5; Grade 100 walls |
| SP | StructurePoint, *ACI 318-19 Code Revisions Impact on StructurePoint Software* | Apr 2019 | StructurePoint (formerly PCA software) | https://www.structurepoint.org/pdfs/StructurePoint_Software_Impact_of_changes_from_ACI_318-14_to_ACI-318-19.pdf | handbook | free | Quotes of 7.3.3.1, 7.6.1.1, 8.3.1.1, 9.3.3.1, 9.6.1.2, 9.7.1.4, 10.7.1.3, 11.5.4.2, 11.6.1 (0,5φαcλ√f'c·Acv), 13.2.6.2, 19.2.4, Tabla 21.2.2, 22.4.2.1 (80 ksi), 22.5.1.11, 22.5.5.1.1-3, Tabla 22.6.5.2 with λs, 24.2.3.5 (Bischoff), 24.4.3.2 |
| ACI25 | *ACI 318-25: Changes to the Concrete Design Standard*, seminar flyer | 2025 | American Concrete Institute | https://www.concrete.org/Portals/0/Files/PDF/Seminar_318-25_ConcreteDesignStandard.pdf | official (qualitative) | free | List of 318-25 changes |
| ICC25 | ICC course pages *An Overview of Significant Changes in ACI 318-25*, Parts 1-3; informedinfrastructure.com article (search snippets only; the article returned 403) | 2025 | ICC; third party | https://shop.iccsafe.org/part-1-an-overview-of-significant-changes-in-aci-318-25.html | third party (snippet) | free (snippet) | Hooked-bar equation back to the 318-14 form with a bar-size modifier; Vc lower bound; special-wall shear relief; A615 restriction. Weight 1 each, qualitative only |
| EC2 | DIN EN 1992-1-1:2011-01 (EN 1992-1-1:2004 + AC:2010) and DIN EN 1992-1-1/NA, reprinted in Nds. MBl. Nr. 37 g/2012 | 2004 + AC:2010 | CEN / DIN; Land Niedersachsen (official gazette) | https://www.niedersachsen.de/download/80807/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37g.pdf | official (EN family) | free | Eq. 9.1N, 9.5N, 9.6N, 9.12N, 6.2.a, 6.3N, 6.47; 9.5.2(3); 9.5.3(3)-(4); DE NA ρw,min 0,16fctm/fyk |
| SEG | J. Segura, *Las cimentaciones en el Título C Concreto Estructural NSR-09* | 2009 | Escuela Colombiana de Ingeniería encounter (UNAL author) | https://tycho.escuelaing.edu.co/contenido/encuentros-suelosyestructuras/documentos/5_encuentro/jueves_7_mayo/02-Las-cimentaciones-en-el-titulo-C-Concreto-Estructural-NSR09-Jorge-Segura.pdf | university (search summary) | free | Título C based on ACI 318S-08 with modifications |
| D926 | Decreto 926 de 2010 (NSR-10) | 2010 | Gobierno de Colombia | https://normas.cra.gov.co/Gestor/Docs/decreto_0926_2010.htm | legal (search summary) | free | NSR-10 issued; Título C "Concreto estructural" |
| INTI | INTI CIRSOC "Reglamentos" page | live 2026-11-29 | INTI | https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos | official | free | Download links for C25, C05, IC2-21, CIRSOC-FLEX workbook |
| RELEV | RELEVAMIENTO-2026-11-28 (internal source survey) | 2026-11-28 | Stabileo | `/Users/batui/claude/stabileo-branches/_referencias/normas/RELEVAMIENTO-2026-11-28.md` | internal | — | Leads to SNI, NSCP, SBC, TS 500 copies. Third-party ACI 318-19 / -25 copies listed there were **not** opened. |

Downloaded working files (not part of the deliverable) are under
`/private/tmp/claude-501/-Users-batui-claude/f080889e-0767-4ec5-9e29-971b0a0ea082/scratchpad/codes-audit/_dl-usc/`.
