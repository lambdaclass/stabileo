# Audit: structural steel design (CIRSOC 301-2018, AISC 360, EN 1993) as Stabileo implements it

Repository: `stabileo-code-audit` (read only). TypeScript paths are relative to `web/src/lib/`; Rust paths
start with `engine/src/`. Audit date: 2026-11-29. No build, test or git command was run. Steel design is not
offered to users (`codes/roles.ts:285-298`, every metallic capability gated in
`engine/design/adapters/cirsoc301-capabilities.ts`); this audit checks every value the code holds anyway and maps
the family for the roadmap.

## What Stabileo implements, and from which edition

| Path | Where | Code it states | Status in the app |
|---|---|---|---|
| CIRSOC 301 member checks | `engine/src/postprocess/cirsoc301_check.rs` (cc), `cirsoc301_inputs.rs`, `tension_net_area.rs` (tna); app boundary `engine/codes/argentina/cirsoc301*.ts`; `engine/steel/*` | CIRSOC 301-2018 | unsupported, gated |
| CIRSOC 301 connections | `connection/*.ts`, `connection/typology/*.ts`, `engine/connection-design.ts` | CIRSOC 301-2018 cap. J | PRO connections tab / joint design, gated |
| Table B.4.1 transcription | `codes/cirsoc301/table-b41.ts` | CIRSOC 301-2018 Tabla B.4.1 | only case 14 is read (`engine/steel/flange-local-buckling.ts`) |
| AISC 360 member checks | `engine/src/postprocess/steel_check.rs` (sc), `engine/design/other-codes/steel-codes.ts`, `steel-props.ts` | AISC 360-16/22 LRFD | "other codes", experimental |
| AISC weld/bolt groups | `engine/src/postprocess/connection_check.rs` | AISC 360 (elastic method) | WASM export only |
| EN 1993-1-1 member checks | `engine/src/postprocess/ec3_check.rs` (ec3), `other-codes/ec3-classify.ts`, `steel-codes.ts` | EN 1993-1-1 + EN 1993-1-5 4.4 | "other codes", experimental |
| Composite members | `engine/design/materials/composite.ts` | AISC 360-10 cap. I (CIRSOC 301-2018 cap. I refers to it) | experimental |
| HSS truss joints | `engine/design/connections/hss-truss.ts` | AISC 360-10 cap. K | experimental |
| Fire | `engine/design/fire/fire.ts` | CIRSOC 301 Ap. 4 + EN 1993-1-2 | experimental |
| Direct analysis | `engine/direct-analysis.ts` | AISC 360-16 cap. C (= CIRSOC 301-2018 cap. C) | analysis option |
| Cold-formed | `engine/src/postprocess/cfs_check.rs` | AISI S100 | experimental (outside CIRSOC 301; noted only) |
| Steel grades | `data/structural-grades.ts` | IRAM-IAS, ASTM, EN 10025 | data |

No code-profile JSON exists for steel (`code-profiles/profiles/` holds only `loads/` and `rc/`).

### The official text checked against today's INTI file

| Document | Repo (`docs/codes/CIRSOC/SOURCES.md`) | INTI today | Result |
|---|---|---|---|
| CIRSOC 301-2018 | `cbfd04b8…b223b321`, 8,106,042 B, 340 pp | `inti.gob.ar/…/08-reglamentos-3ra-generacion/area300/08_Area300-1A-301-Reglamento-CIRSOC-301-18-APROBADO.pdf`: SHA-256 `62f2d792…dfe48d`, 6,034,461 B, 340 pp, created 2023-10-03 | **Different file, same text.** Every page's numeric tokens were compared with the repo Markdown (script in `_scripts-steel/cmp.py`): the only differences are running headers, page numbers and glued tokens on pp. 99–125. Tables B.4.1a/b (pp. 75–77) and F.5.2–F.5.6 (p. 140), which are images or equations the Markdown lost, were rendered from the INTI file and read. |
| Legal status | SOURCES.md says "out of scope for this RC work" | **Resolución MOP 112/2023**, Anexo I (IF-2023-40400963-APN-DNYE#MOP) puts CIRSOC 301-2018 in force, with its Comentarios (Anexo II). | In force. SOURCES.md should record it. |

## How to read the tables

| Id | Source | Kind | Weight |
|---|---|---|---|
| C18 | CIRSOC 301-2018, official text (repo Markdown, cross-checked with the current INTI PDF; tables rendered) | official | 3 |
| IE18 | Troglia, Troglia, Angulo Bocco, *Ejemplos de Aplicación del Reglamento CIRSOC 301-2018*, INTI-CIRSOC 2018 (official worked examples) | worked example | 2 |
| A16 | ANSI/AISC 360-16 Specification and Commentary, AISC's own PDF, copy hosted by Univ. of Maryland (aisc.org returns a bot challenge) | faithful copy of official text | 2 |
| DE | DIN EN 1993-1-1:2010-12 + NA:2010-12 and DIN EN 1993-1-2:2010-12, official reprint in Nds. MBl. Nr. 37 h/2012 | official (EN family) | 3 |
| E05 | EN 1993-1-1:2005 + AC:2009 (Public.Resource.Org copy, mirror phd.eng.br) | legal | 2 |
| E15 | EN 1993-1-5:2006 (+A1) (same mirror) | legal | 2 |
| SBE | SCI/CTICM *Steel Buildings in Europe*, MS Part 8 and SS Part 4, worked examples (steelconstruction.info) | worked example | 2 |
| C201 | CIRSOC 201-2025 cap. 17 (repo Markdown) | official (anchors) | 3 |

**Weighting.** A value is OK at Σ ≥ 6 with at least one official source, every source agreeing. A derived
code's identical value (CIRSOC for AISC, or the reverse) counts as 2. The repository's own record of reproduced
examples (`testing/docs/DESIGN_EXAMPLES.md`, `SECTIONS_CONNECTIONS.md`) is cited in notes but not counted: it is
not independent. **UNVERIFIED (low)**: every source found agrees, the official text was read directly, only the
count is short (most CIRSOC-only values land here, since AISC changed many of them after 2010 and no second
official Argentine text exists). **UNVERIFIED (risky)**: sources disagree, or the value is an assumption that can
change a design. **MISMATCH**: the official text says otherwise, or a limit state the code claims is missing.
"Latent" means the value is held but no verdict reads it today.

---

## 1. AUDIT

Verdict counts over 175 rows: OK 23, MISMATCH 19 (3 of them documentation, 5 latent), UNVERIFIED 133 (123 low, 10 risky), OUTDATED EDITION 0.

### 1.1 CIRSOC 301-2018 member checks (Rust `cc` = `engine/src/postprocess/cirsoc301_check.rs`)

`engine/codes/argentina/cirsoc301.ts` holds no clause (header lines 3-31): it maps inputs and renders messages.
The Rust is audited.

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| S1 | cc:30 | φt yielding | 0,90 | D.2.1 | C18 3, A16 D2 2, IE18 Ej.4 2 | 7 | OK | |
| S2 | cc:31 | φt rupture | 0,75 | D.2.2 | C18 3, A16 D2 2, IE18 Ej.4 2 | 7 | OK | |
| S3 | cc:32 | φc | 0,85 | E.1 | C18 3, IE18 Ej.10 2 | 5 | UNVERIFIED (low) | AISC 360-05 on: 0,90. CIRSOC keeps the LRFD-1999 value. |
| S4 | cc:33 | φb | 0,90 | F.1(1) | C18 3, A16 F1 2, IE18 Ej.14 2 | 7 | OK | |
| S5 | cc:34 | φv | 0,90 always | G.1 | C18 3, A16 G1 (general case) 2, IE18 Ej.14 2 | 7 | OK | CIRSOC has no φv = 1,00 for rolled I (AISC G2.1(a)). |
| S6 | cc:36-37 | Residual stress Fr | 69 rolled, 114 welded | F.2.6–F.2.7, F.3.2, F.4.6a | C18 3, IE18 Ej.14 (V1 FL = Fy − 69; V3 Fr = 114) 2, A16 Commentary F2 ("changed from Fy − Fr in the 1999 edition to 0.7Fy") 2 | 7 | OK | |
| S7 | cc:39 | G | 77 200 MPa | A.3.5(b) | C18 3, A16 symbols 2 | 5 | UNVERIFIED (low) | |
| S8 | cc:487-493; tna:561 | Hole width for An | nominal hole (Tabla J.3.3) + 2 mm | B.4.2.2 | C18 3, A16 B4.3b ("1/16 in. (2 mm)") 2, IE18 Ej.4 (An = 26,08 cm²) 2 | 7 | OK | |
| S9 | cc:488-491; tna:449-470 | Stagger | + s²·t/(4g) per diagonal, worst chain | B.4.2.2 | C18 3, A16 B4.3b 2 | 5 | UNVERIFIED (low) | No published CIRSOC stagger example. |
| S10 | cc:534-535; tna:471-474 | Shear lag U | 1 − x̄/L ≤ 0,9 | D.3.2 | C18 3, IE18 Ej.4 (0,93 → 0,9) 2 | 5 | UNVERIFIED (low) | AISC 360-10/16 Table D3.1 case 2 has no 0,9 cap. |
| S11 | cc:540-545; tna:475-479 | U floor, open sections | ≥ A connected/Ag | D.3 (bullet 2) | C18 3, A16 Table D3.1 case 2 2 | 5 | UNVERIFIED (low) | |
| S12 | cc:521-528; tna:503-516 | Plate welded on both edges | L ≥ 2w 1,0; ≥1,5w 0,87; ≥w 0,75; L < w refused; on Ag | D.3.5 | C18 3, A16 Table D3.1 case 4 2 | 5 | UNVERIFIED (low) | |
| S13 | tna:526-530 | Transverse welds only | Ae = A connected, U = 1 | D.3.4 | C18 3, A16 Table D3.1 case 3 2 | 5 | UNVERIFIED (low) | |
| S14 | tna:625-631 | One bolt per line | Ae = An of connected elements | D.3(2)(a), last sentence | C18 3 | 3 | UNVERIFIED (low) | Reads "una fila de bulones" as one bolt along the force; the text does not define "fila". |
| S15 | cc:550-553; tna:532-538 | Welded end, Ae base | Ag·U | D.3.3 | C18 3, A16 D3 2 | 5 | UNVERIFIED (low) | |
| S16 | cc:584-586 | kc | 4/√(h/tw), 0,35 ≤ kc ≤ 0,763 | Tabla B.4.1 obs. (a); F.3.2 | C18 3 (table rendered) | 3 | UNVERIFIED (low) | AISC: 0,35–0,76. |
| S17 | cc:593-618 | Element widths for classification | I: bf/2; U: bf; T stem: d; box: b − 2tw; RHS: b − 3t; L: full leg; web h = d − 2tf (no fillet) | B.4.1(a), (b) | C18 3 | 3 | UNVERIFIED (low) | h without fillet is ≥ the real h: conservative. |
| S18 | cc:640-652 | CHS in compression | D/t ≤ 0,11E/Fy: Q = 1; ≤ 0,45E/Fy: Q = 0,038E/(Fy·D/t) + 2/3; above: refused | B.4.1a case 10; E.7.2(c) | C18 3, A16 E7.2(c) 2 | 5 | UNVERIFIED (low) | |
| S19 | cc:674-681 | Unstiffened, rolled | λr 0,56√(E/Fy); Qs = 1,415 − 0,74(b/t)√(Fy/E); > 1,03√: 0,69E/(Fy(b/t)²) | B.4.1a case 1; E.7.4–E.7.6 | C18 3 (table rendered) | 3 | UNVERIFIED (low) | AISC 360-16 replaced Qs by effective width. |
| S20 | cc:682-690 | Unstiffened, welded | λr 0,64√(kcE/Fy); 1,415 − 0,65…; > 1,17√: 0,90Ekc/(Fy(b/t)²) | case 2; E.7.7–E.7.9 | C18 3 | 3 | UNVERIFIED (low) | |
| S21 | cc:692-698 | Angle legs | λr 0,45; 1,34 − 0,76…; > 0,91√: 0,53E/(Fy(b/t)²) | case 3; E.7.10–E.7.12 | C18 3 | 3 | UNVERIFIED (low) | |
| S22 | cc:700-706 | Tee stem | λr 0,75; 1,908 − 1,22…; > 1,03√: 0,69E/(Fy(d/t)²) | case 4; E.7.13–E.7.15 | C18 3 | 3 | UNVERIFIED (low) | |
| S23 | cc:708-727 | Stiffened elements | λr 1,49; be = 1,91t√(E/f)[1 − 0,34/(b/t)·√(E/f)] ≤ b, f = Fcr with Q = 1 | case 5/8; E.7.17 | C18 3, IE18 Ej.10(c) 2 | 5 | UNVERIFIED (low) | AISC 360-10 prints 1,92. |
| S24 | cc:729-736 | Tube walls | λr 1,40; be with 1,91 and 0,38, f = Fy | case 6; E.7.18 (f = Fy permitted) | C18 3 | 3 | UNVERIFIED (low) | Conservative option of the text. |
| S25 | cc:751-753 | Qa, Q | Qa = Aef/Ag; Q = Qs·Qa | E.7.16, E.7.19 | C18 3, IE18 Ej.10(c) 2 | 5 | UNVERIFIED (low) | |
| S26 | cc:768-775 | Column curve | λc√Q ≤ 1,5: Q·0,658^(Qλc²)·Fy; else 0,877Fy/λc² | E.3.2/E.3.3, E.7.2/E.7.3 | C18 3, A16 E3 (same constants) 2, IE18 Ej.10(a)(b) 2 | 7 | OK | |
| S27 | cc:818-830 | E.4 doubly symmetric | Fe = (π²ECw/(kzL)² + GJ)/(Ix + Iy) | E.4.4 | C18 3, A16 E4-2 2 | 5 | UNVERIFIED (low) | |
| S28 | cc:839-843 | Fez, ro², H | E.4.9–E.4.11 | E.4.9–E.4.11 | C18 3, A16 E4-9…E4-11 2 | 5 | UNVERIFIED (low) | |
| S29 | cc:845-851 | Tee, non-slender | Fcr = (Fcry + Fcrz)/(2H)·[1 − √(1 − 4FcryFcrzH/(…)²)], Fcrz = GJ/(Ag ro²) | E.4.2, E.4.3 | C18 3 | 3 | UNVERIFIED (low) | AISC 360-16 dropped this form. |
| S30 | cc:853-860 | Singly symmetric | E.4.5 with Fes about the symmetry axis (strong axis of a channel) | E.4.5 | C18 3, A16 E4-5 2 | 5 | UNVERIFIED (low) | |
| S31 | cc:820-825 | I without J, Cw | E.4 skipped only if kz·Lz ≤ ky·L, else refused | E.4 scope | C18 3 | 3 | UNVERIFIED (low) | |
| S32 | cc:1097-1103 | Single angle (kL/r)m | (a) 72 + 0,75L/rx (≤ 80), 32 + 1,25L/rx ≤ 200; (b) 60 + 0,80L/rx (≤ 75), 45 + L/rx ≤ 200 | E.5.1–E.5.4 | C18 3, A16 E5 2 | 5 | UNVERIFIED (low) | |
| S33 | cc:1088-1116 | Unequal legs | short leg with bl/bs ≥ 1,7 refused; + 4[(bl/bs)² − 1] or + 6[…]; floor 0,95L/rz or 0,82L/rz | E.5(a), (b) | C18 3, A16 E5 2 | 5 | UNVERIFIED (low) | |
| S34 | cc:1137-1165 | E.4 on single angles | evaluated on both E.5 paths with K·L (not (kL/r)m), Cw = 0 | E.5 bullet 1 | C18 3 | 3 | UNVERIFIED (low) | Conservative reading. |
| S35 | cc:1207-1214 | Double angles, modified slenderness | snug bolts √((kL/r)o² + (a/ri)²); welded: a/ri ≤ 20 unchanged, else ki = 0,50 in contact / 0,86 otherwise | E.6.1, E.6.2a/b | C18 3 | 3 | UNVERIFIED (low) | AISC E6 gives 0,50 to angles back to back whether or not in contact: CIRSOC is stricter for Group II. |
| S36 | cc:1229-1233 | Connector spacing | a/ri ≤ 3/4 governing slenderness | E.6.2.2(a)(3), (b)(3) | C18 3 | 3 | UNVERIFIED (low) | |
| S37 | cc:1252-1274 | Double angle E.4(a) | Fcry with (kL/r)m, Fcrz with Cw = 0, xo = 0 | E.4(a), Observación | C18 3 | 3 | UNVERIFIED (low) | |
| S38 | cc:1358-1378 | Section defaults | Sx = I/(h/2); Zx, Zy plate sums; Sy = Iy/(b/2) | geometry | — | — | UNVERIFIED (low) | Not code values; plate sums omit the fillet (Z lower: conservative). |
| S39 | cc:1482-1490 | Plastic moment cap | Mp = min(Fy·Zx, 1,5·My) | F.2.1 | C18 3, IE18 Ej.14 (Mp 43,95; 362,2) 2 | 5 | UNVERIFIED (low) | AISC 360-16 F2-1 has no cap (LRFD 1999 had it). The clause map still says the cap is missing (D2). |
| S40 | cc:1406 | Lp, load on web | 1,76·ry·√(E/Fy) | F.2.5a | C18 3, A16 F2-5 2, IE18 Ej.14 2 | 7 | OK | |
| S41 | cc:1406 | Lp, load on top flange | 1,59·ry·√(E/Fy) | F.2.5b | C18 3, IE18 Ej.14 (Lp 79,1 cm) 2 | 5 | UNVERIFIED (low) | Argentine addition; not in AISC. |
| S42 | cc:1420-1428 | X1, X2, Lr | X1 = (π/Sx)√(EGJA/2); X2 = 4(Cw/Iy)(Sx/GJ)²; Lr = ryX1/FL·√(1 + √(1 + X2FL²)); top flange 1,28·ryX1/FL | F.2.4c/d, F.2.6a/b | C18 3, IE18 Ej.14 (Lr 335 cm) 2 | 5 | UNVERIFIED (low) | |
| S43 | cc:1429-1448 | LTB branches | Cb[Mp − (Mp − FL·Sx)(Lb − Lp)/(Lr − Lp)] ≤ Mp; Mcr (F.2.4a) or 1,28CbSxX1/(Lb/ry) (F.2.4b); default load on top flange | F.2.2–F.2.4 | C18 3, IE18 Ej.14 (Cb 1,298, Mn 42,12, Mcr 20,43) 2 | 5 | UNVERIFIED (low) | Top-flange default is the lower reading (`cirsoc301-verdict.ts`). |
| S44 | cc:1494 | λpf | 0,38√(E/Fy) | Tabla B.4.1b cases 11/12 | C18 3 (rendered), A16 cases 10/11 2 | 5 | UNVERIFIED (low) | |
| S45 | cc:1495 | λrf, rolled | 0,83·√(E/(0,7·Fy)) | case 11: 0,83√(E/FL); obs. (b) FL = 0,7Fy rolled; F.3.2 FL = Fyf − Fr | C18 3 | 3 | UNVERIFIED (risky) | The text gives two FL for rolled flanges; Mr in F.3.1 uses Fy − 69. See finding F6. |
| S46 | cc:1495 | λrf, welded | 0,95√(kcE/FL), FL = Fy − 114 | case 12, obs. (b) | C18 3, A16 case 11 2 | 5 | UNVERIFIED (low) | Sxt/Sxc ≥ 0,7 branch only (doubly symmetric). |
| S47 | cc:1497-1498 | Web limits | λpw 3,76, λrw 5,70 (√(E/Fy)) | case 16 | C18 3, A16 case 15 2 | 5 | UNVERIFIED (low) | |
| S48 | cc:1505-1515 | F.3 flange local buckling | noncompact: Mp − (Mp − FL·Sx)(λ − λpf)/(λrf − λpf); slender: 0,69ESx/λ² rolled, 0,9EkcSx/λ² built-up | F.3.1, F.3.2a/b, F.4.13 | C18 3, A16 F3-2 (0,9Ekc) 2 | 5 | UNVERIFIED (low) | |
| S49 | cc:1534-1540 | F.4 compression flange yield | Rpc by F.4.9a/b, Myc = Fy·Sx | F.4.1, F.4.9 | C18 3, IE18 Ej.14 V2 (Mn 317,9) 2 | 5 | UNVERIFIED (low) | |
| S50 | cc:1554-1556 | F.4 Lp, Lr | 1,10·rt√(E/Fy); 1,95·rt(E/FL)√(J/(Sxho) + √((…)² + 6,76(FL/E)²)) | F.4.7, F.4.8 | C18 3, IE18 Ej.14 V2 (Lp 162,4, Lr 711,2) 2 | 5 | UNVERIFIED (low) | |
| S51 | cc:1558-1572 | F.4 LTB | F.4.2 inelastic to FL·Sxc; F.4.5 Fcr = Cbπ²E/(Lb/rt)²√(1 + 0,078(cJ/(Sxcho))(Lb/rt)²) | F.4.2–F.4.5 | C18 3, A16 F4-5 2 | 5 | UNVERIFIED (low) | |
| S52 | cc:1453-1467 | rt | I: bfc/√(12(ho/d + aw·h²/(6ho·d))); channel: rt² = √(IyCw)/Sx | F.4.10, F.4.11 | C18 3, A16 F4-11 2 | 5 | UNVERIFIED (low) | |
| S53 | cc:1546-1550 | Channel c | (ho/2)√(Iy/Cw) | F.4 | C18 3, A16 F2-8b 2 | 5 | UNVERIFIED (low) | |
| S54 | cc:1586-1589 | F.5 scope | aw ≤ 10; channels refused | F.5.6 | C18 3, A16 F5 2 | 5 | UNVERIFIED (low) | |
| S55 | cc:1591-1592 | F.5 Lp, Lr | 1,10·rt√(E/Fy); π·rt·√(E/(Fyf − Fr)) | F.5.5a/b | C18 3 (p. 140 rendered), IE18 Ej.14 V3 (Lp 307,4, Lr 1223,6) 2 | 5 | UNVERIFIED (low) | |
| S56 | cc:1595-1599 | F.5 LTB stress | Cb[Fyf − (Fyf − Fr)(Lb − Lp)/(Lr − Lp)] ≤ Fyf; 1 970 000·Cb/(Lb/rt)² ≤ Fyf | F.5.3, F.5.4 | C18 3 (rendered), IE18 Ej.14 V3 (Fcr 143,5 by this form) 2 | 5 | UNVERIFIED (risky) | Faithful to the printed text, which is discontinuous at Lr. Finding F10. |
| S57 | cc:1600-1607 | F.5 flange buckling | λrf case 12; Fyf − (Fyf − FL)(…); 0,9Ekc/λ² (= 180 000kc/λ²) | F.5.8, F.5.9 | C18 3 | 3 | UNVERIFIED (low) | |
| S58 | cc:1610 | Rpg | 1 − aw/(1200 + 300aw)·(hc/tw − 5,70√(E/Fcrf)) ≤ 1 | F.5.6 | C18 3, A16 F5-6 2 | 5 | UNVERIFIED (low) | |
| S59 | cc:1630 | F.6 plastic | min(Fy·Zy, 1,5·Fy·Sy) | F.6.1 | C18 3 | 3 | UNVERIFIED (low) | AISC F6-1: 1,6·Fy·Sy. |
| S60 | cc:1634-1649 | F.6.2 | λ = b/tf (bf/2 for I); λp 0,38, λr 1,00; Mp − (Mp − 0,7FySy)(…); 0,69E/λ² (= 138 000/λ²) | F.6.2, F.6.3, case 14 | C18 3, A16 F6 2 | 5 | UNVERIFIED (low) | |
| S61 | cc:1681-1700 | G.4 angles | Aw = b·t of the SHORTER leg; kv 1,2; Cv as G.2.1 | G.4 | C18 3, A16 G3 2 | 5 | UNVERIFIED (low) | Shorter leg is conservative. |
| S62 | cc:1702-1706 | Web area | Aw = d·tw rolled, hw·tw built-up; h = d − 2tf | G.2.1 (G.2.2) | C18 3, IE18 Ej.14 V2 2 | 5 | UNVERIFIED (low) | |
| S63 | cc:1709-1717 | Cv | kv = 5; ≤ 1,10√(kvE/Fy): 1; ≤ 1,37√: 1,10√(kvE/Fy)/(h/tw); else 1,51Ekv/((h/tw)²Fy) | G.2.3–G.2.5 | C18 3, IE18 Ej.14 (Cv 0,336) 2 | 5 | UNVERIFIED (low) | AISC 360-16: kv 5,34 and the Cv1 form. |
| S64 | cc:1729-1735 | Interaction | Pu/φPn ≥ 0,2: Pu/φPn + 8/9(…); else Pu/(2φPn) + (…) | H.1.1a/b | C18 3, A16 H1-1 2 | 5 | UNVERIFIED (low) | |
| S65 | cc:1858-1899 | Tension with bending | H.1.1 with φtPn | H.1.2 | C18 3, A16 H1.2 2 | 5 | UNVERIFIED (low) | No Cb increase for tension (AISC permits one): conservative. |
| S66 | cc:1902-1909 | Biaxial, no axial | H.1.1b without the axial term | H.1.1 bullet 1 | C18 3 | 3 | UNVERIFIED (low) | |
| S67 | cirsoc301-weak-shear.ts:41-49 | Weak-axis shear | Aw = 2·bf·tf; b/tf with b = bf/2 (I) or bf (U); kv 1,2; φ 0,90 | G.6 | C18 3, A16 G6 2 | 5 | UNVERIFIED (low) | |
| S68 | cirsoc301_inputs.rs:133-201 | Cb | 12,5Mmax/(2,5Mmax + 3MA + 4MB + 3MC); no Rm, no 3,0 cap; 1 for free cantilevers and for singly symmetric sections in double curvature | F.1(3), (4) | C18 3, A16 F1-1 2, IE18 Ej.14 2 | 7 | OK | |
| S69 | cirsoc301_inputs.rs:283-309 | Constants when the catalogue lacks them | J = (2btf³ + hwtw³)/3; Cw = Iy·h0²/4 (I); channel Cw and c (AISC DG 9); channel Sy | E.4 Observación (Cw of I); DG 9 | C18 3 | 3 | UNVERIFIED (low) | DG 9 not opened. |
| S70 | cc (whole file) | Slenderness limits | not checked | E.2 (kL/r ≤ 200; 150 dynamic), D.1 (L/r ≤ 300; 250) | C18 3 | 3 | MISMATCH | A missing rule, not a wrong value. Finding F11. |

### 1.2 CIRSOC 301-2018 Tabla B.4.1 transcription (`codes/cirsoc301/table-b41.ts`)

Read only for case 14 today (`engine/steel/flange-local-buckling.ts`). Compared with the rendered table (INTI PDF
pp. 75–77).

| # | file:line | What | Our value | Official value | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| B1 | table-b41.ts:41-50 | B.4.1a cases 1–10 | 0,56; 0,64√kc; 0,45; 0,75; 1,49; 1,40; 1,40; 1,49; 1,86; 0,11E/Fy | same | C18 3, A16 Table B4.1a 2 | 5 | UNVERIFIED (low) | |
| B2 | table-b41.ts:52 | Case 11 λr | 1,0·√(E/Fy) | 0,83·√(E/FL) | C18 3 | 3 | MISMATCH | Latent. −0,8 % (FL = 0,7Fy) to +7 % (FL = Fy − 69, Fy 355) apart; also differs from cc:1495. |
| B3 | table-b41.ts:53-57 | Cases 12–16 | 0,38/0,95√(kcE/FL); 0,54/0,91; 0,38/1,00; 0,84/1,03; 3,76/5,70 | same | C18 3, A16 2 | 5 | UNVERIFIED (low) | |
| B4 | table-b41.ts:58 | Case 17 λp (singly symmetric web) | 3,76√(E/Fy) | (hc/hp)√(E/Fy)/(0,54Mp/My − 0,09)² ≤ λr | C18 3 | 3 | MISMATCH | Latent. |
| B5 | table-b41.ts:60 | Case 19 λr (welded box flanges) | 1,40 | 1,49 | C18 3 | 3 | MISMATCH | Latent, conservative. |
| B6 | table-b41.ts:62 | Case 21 (box webs) | λp 2,42, λr 5,70√(E/Fy) | λp 3,76, λr 5,70√(E/FL) | C18 3 | 3 | MISMATCH | Latent, conservative. |
| B7 | table-b41.ts:63 | Case 22 λr (cover plates) | 1,49 | 1,40 | C18 3 | 3 | MISMATCH | Latent, unconservative (+6 %). |
| B8 | table-b41.ts:59, 61, 64 | Cases 18, 20, 23 | 1,12/1,40; 2,42/5,70; 0,07/0,31 E/Fy | same | C18 3, A16 2 | 5 | UNVERIFIED (low) | |

### 1.3 CIRSOC 301-2018 connections (`connection/*.ts`, `connection/typology/*.ts`, `engine/connection-design.ts`)

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | bolted-joint.ts:55-60 | Bolt Fnt / Fnv (MPa) | A307 260/140; A325 620/330 (N), 415 (X); A490 778/414 (N), 517 (X) | Tabla J.3.2 | C18 3, IE18 Ej.1, 5, 8 (806 − 2,5fv) 2 | 5 | UNVERIFIED (low) | AISC 360-16 values are higher (RELATIONS). ISO 4.6/8.8/10.9 read as the A307/A325/A490 rows, as the table names them. |
| C2 | bolted-joint.ts:63 | φ bolts, bearing | 0,75 | Tabla J.3.2; J.3.10 | C18 3, A16 J3.6/J3.10 2, IE18 Ej.1 2 | 7 | OK | |
| C3 | bolted-joint.ts:166-169 | Ab | nominal body area πd²/4 | J.3.6 | C18 3, A16 J3.6 2, IE18 Ej.1 (1,98 cm²) 2 | 7 | OK | |
| C4 | bolted-joint.ts:310-347 | Combined tension and shear | F′nt = 1,3Fnt − Fnt/(φFnv)·frv ≤ Fnt, frv without φ | J.3.7, Tabla J.3.6 | C18 3, A16 J3-3a 2, IE18 Ej.8 2 | 7 | OK | |
| C5 | bolted-joint.ts:202-240, 349-375 | Bearing | 1,2Lc·t·Fu ≤ 2,4d·t·Fu (1,5/3,0 if deformation allowed); Lc end e − dh/2, interior s − dh; Σ min(shear, bearing) | J.3.10 (J.3.6a/b) | C18 3, A16 J3.10 2, IE18 Ej.1, 5 2 | 7 | OK | Long slots normal to the force (1,0/2,0, J.3.6c) not offered. |
| C6 | bolt-geometry.ts:90-92, 221-237 | Holes (mm) | standard 8…30 for 6…27, d + 3 above 28; oversize 9…35, d + 8 | Tabla J.3.3 | C18 3, A16 Table J3.3M 2 | 5 | UNVERIFIED (low) | |
| C7 | bolt-geometry.ts:67-78, 160-166 | Minimum edge (mm) | sheared 12…52, rolled 10…38 for 6…30; > 30: 1,75d / 1,25d | Tabla J.3.4 | C18 3 | 3 | UNVERIFIED (low) | Footnotes (c) −3 mm and (d) 32 mm not applied: conservative. |
| C8 | bolt-geometry.ts:142-144 | Minimum spacing | 3d | J.3.3 | C18 3 | 3 | UNVERIFIED (low) | AISC: 2⅔d minimum, 3d preferred. |
| C9 | bolt-geometry.ts:169-182 | Maximum edge, spacing | 12t ≤ 150; 24t ≤ 300 (14t ≤ 180 weathering) | J.3.5 | C18 3, A16 J3.5 2 | 5 | UNVERIFIED (low) | |
| C10 | fillet-weld.ts:100, 196 | Fillet strength | φ 0,60 × 0,60·FEXX × throat | Tabla J.2.5, J.2.4 | C18 3, IE18 Ej.2, 3 2 | 5 | UNVERIFIED (low) | AISC: φ 0,75 and a directional increase. |
| C11 | fillet-weld.ts:133-134 | Throat | 0,707w; submerged arc: w up to 9 mm, 0,707w + 3 mm above | J.2.2(a) | C18 3 | 3 | UNVERIFIED (low) | |
| C12 | fillet-weld.ts:108-113 | Minimum leg | 3/5/6/8 mm for thicker part ≤ 6/13/19/> 19 | Tabla J.2.4 | C18 3, IE18 Ej.2 2 | 5 | UNVERIFIED (low) | AISC 360-05 on reads the thinner part. |
| C13 | fillet-weld.ts:121-123 | Maximum leg along an edge | t below 6 mm; t − 2 mm above | J.2.2(b) | C18 3, A16 J2.2b 2 | 5 | UNVERIFIED (low) | |
| C14 | fillet-weld.ts:222-233 | Minimum length | 4w; below, size taken as L/4 | J.2.2(b) | C18 3, A16 J2.2b 2 | 5 | UNVERIFIED (low) | |
| C15 | fillet-weld.ts:146-153; connection_check.rs:126-135 | End-loaded fillets | β = 1,2 − 0,002L/w ≤ 1 for 100w < L ≤ 300w; Le = 180w above | J.2.1 | C18 3, A16 J2-1 2 | 5 | UNVERIFIED (low) | Repo reports AISC Design Example J.1 reproduced. |
| C16 | connection-design.ts:34-36, 79-112 | PRO calculator | as C1–C5, φ 0,60 weld; hole d + 2 (d + 3 from 24) | as above | C18 3, IE18 2 | 5 | UNVERIFIED (low) | Interior bolts at 3d when spacing is unknown: conservative. |
| C17 | typology/shared.ts:45 | Standard hole in joint design | d + 2 up to Ø24, d + 3 above (M24 → 26) | Tabla J.3.3: M24 → 27 | C18 3 | 3 | MISMATCH | Unconservative by 1 mm on An, Lc, block shear. |
| C18b | typology/shared.ts:52; used shear-tab.ts:17, splice.ts:17, gusset.ts:19 | Bearing per bolt in joint design | 0,75·2,4·d·t·Fu, no tear-out term | J.3.10: min(1,2Lc·t·Fu, 2,4d·t·Fu) | C18 3, A16 2 | 5 | MISMATCH | With the layout the typologies draw (le = max(1,5d; 35), s = 3d) the end bolt's tear-out governs. Finding F2. |
| C19 | typology/shared.ts:61 | Electrode | FEXX = 480 MPa | CIRSOC 304 (not read) | — | 0 | UNVERIFIED (low) | Assumption (E70xx). |
| C20 | typology/*.ts (splice.ts:20-23, gusset.ts:22-26, shear-tab.ts:20-22, base.ts:14-16, end-plate.ts:24) | Plate and anchor steel | Fy 240, Fu 370 hard-coded | assumption | — | 0 | UNVERIFIED (risky) | F-24 assumed for every plate and for anchor rods; see M1 (Fy 235 in INTI's examples). |
| C21 | connecting-elements.ts:22-25 | Tension of connecting elements | φ 0,90 Fy·Ag; φ 0,75 Fu·Ae, Ae = An ≤ 0,85Ag bolted | J.4.1 | C18 3, A16 J4.1 2 | 5 | UNVERIFIED (low) | |
| C22 | connecting-elements.ts:27-30 | Shear of connecting elements | φ 0,90·0,6Fy·Agv; φ 0,75·0,6Fu·Anv | J.4.2 | C18 3 | 3 | UNVERIFIED (low) | AISC 360-10/16: φ 1,00 for shear yielding. |
| C23 | connecting-elements.ts:31-35 | Block shear | φ 0,75 (0,6FuAnv + UbsFuAnt) ≤ (0,6FyAgv + UbsFuAnt); Ubs 1 | J.4.3 | C18 3, A16 J4-5 2 | 5 | UNVERIFIED (low) | |
| C24 | connecting-elements.ts:42-45; splice.ts:20; gusset.ts:22 | Net areas in joint design | holes deducted at the nominal hole dh | B.4.2.2: hole + 2 mm for net area in tension and shear | C18 3 | 3 | MISMATCH | Unconservative: 2 mm per hole on An, Anv, Ant. |
| C25 | typology/gusset.ts:23 | Gusset in compression | 0,85·Fy·lw·t, kL/r ≤ 25 assumed | J.4.4 | C18 3 | 3 | UNVERIFIED (risky) | The kL/r ≤ 25 condition is not checked. Whitmore 30° is AISC Manual practice, not CIRSOC. |
| C26 | column-web.ts:15 | Flange local bending | φ 0,90 × 0,625·tf²·Fyf | J.10.1 | C18 3, A16 J10-1 2 | 5 | UNVERIFIED (low) | |
| C27 | column-web.ts:15, 39-47 | 50 % within 10tf of the member end | not applied | J.10.1 | C18 3 | 3 | MISMATCH | Unconservative at roof joints. Finding F5. |
| C28 | column-web.ts:16-18 | Web local yielding | φ 1 × (5k + N)Fyw·tw; (2,5k + N) within d | J.10.2, J.10.3 eq. | C18 3, A16 J10-2/3 2 | 5 | UNVERIFIED (low) | |
| C29 | column-web.ts:19-22 | Panel zone | φ 0,90 × 0,6Fy·dc·tw; ×(1,4 − Pu/Py) above 0,4Py | J.10.6 (J.10.9/J.10.10) | C18 3, A16 J10-9/10 2 | 5 | UNVERIFIED (low) | |
| C30 | column-web.ts:39-47 | Web crippling, sidesway buckling, web compression buckling | not checked; the header promises four checks and three are returned | J.10.3, J.10.4, J.10.5 | C18 3 | 3 | MISMATCH | Finding F5. |
| C31 | base-plate.ts:43 | Concrete bearing | fp = 0,60·0,85f′c·√(A2/A1), √ ≤ 2 | J.8 | C18 3 | 3 | UNVERIFIED (low) | AISC 360-10/16: φc 0,65. |
| C32 | base-plate.ts:42; typology/base.ts:13 | A2 when not stated | A2 = 4A1 (√(A2/A1) = 2); the base typology never passes A2 | J.8.1/J.8.2 | C18 3 | 3 | MISMATCH | Doubles the bearing limit. Finding F1. |
| C33 | base-plate.ts:51-63 | Plate thickness | l = max(m, n, √(d·bf)/4), m = (N − 0,95d)/2, n = (B − 0,8bf)/2; t = l√(2Pu/(0,9FyBN)); 1,5m√(fp/Fy); 2,11√(Tx/(BFy)) | AISC Design Guide 1 (not CIRSOC) | — | 0 | UNVERIFIED (low) | DG 1 not opened; λ = 1 is its conservative value. |
| C34 | base-plate.ts:66-67 | Anchor rods | φ 0,75; Fnt 0,75Fu; Fnv 0,40Fu (threads included) | J.9 → Tabla J.3.2 | C18 3 | 3 | UNVERIFIED (low) | AISC 360-16: 0,450Fu. |
| C35 | base-plate.ts:70-74 | Concrete breakout | φ 0,70, kc 10, ANco = 9hef², ψ factors 1; default hef 300 mm; no edge or cracking factors | CIRSOC 201-2025 17.6.2 | C201 3 (φ 0,70, kc 10, 9hef² confirmed) | 3 | UNVERIFIED (risky) | Default embedment and missing ψed,N can overstate Ncb. Finding F3. |
| C36 | prying.ts:13-16 | Prying | tc = √(4Bb′/(φpFu)), φ 0,90; α′; T = B(t/tc)²(1 + δα′) ≤ B | AISC Manual Part 9 (not CIRSOC) | — | 0 | UNVERIFIED (low) | J.3.6 requires prying, gives no method. |
| C37 | connection_check.rs:222, 474-477 | AISC weld group | φ 0,75 default, Fnw 0,60FEXX, elastic method, no directional increase | AISC J2.4 | A16 2 | 2 | UNVERIFIED (low) | AISC path; conservative without the increase. Only a WASM export. |

### 1.4 AISC 360 member checks (Rust `sc` = `engine/src/postprocess/steel_check.rs`; `other-codes/steel-codes.ts`, `steel-props.ts`)

Only A16 (AISC 360-16, university-hosted copy) was available; AISC 360-22 was not opened (aisc.org 403). So no
row reaches Σ 6.

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| A1 | sc:247-254 | φ factors | φc 0,90, φt 0,90/0,75, φb 0,90, φv 0,90 | E1, D2, F1, G1 | A16 2 | 2 | UNVERIFIED (low) | φv 0,90 where G2.1(a) allows 1,00: conservative (repo D9). |
| A2 | sc:396-409; steel-codes.ts:128-131 | Tension rupture | φ 0,75·Fu·An·U, An default Ag, U default 1; the caller sends neither | D2(b), D3 | A16 2 | 2 | UNVERIFIED (risky) | Rupture is rated on Ag·1 for every member. Finding F8. |
| A3 | sc:413-421 | Shear | 0,90·0,6Fy·Aw·Cv1, Cv1 default 1 | G2.1 | A16 2 | 2 | UNVERIFIED (low) | Webs beyond 1,10√(5,34E/Fy) are flagged (steel-codes.ts:88). |
| A4 | sc:443-497 | E3, E4-2 | 4,71√(E/Fy); 0,658^(Fy/Fe)Fy; 0,877Fe; Fe torsional (π²ECw/Lcz² + GJ)/(Ix + Iy); G = E/2,6 default | E3, E4 | A16 2 | 2 | UNVERIFIED (low) | Constrained-axis torsion (girts) open (repo D20). |
| A5 | sc:512-569 | E7 effective width | λr per element; c1/c2 0,18/1,31, 0,20/1,38, 0,22/1,49; Fel = (c2λr/λ)²Fy | E7, Table E7.1 | A16 2 | 2 | UNVERIFIED (low) | |
| A6 | sc:585-588 | Load height | Cb/1,4 on top flange (default) | Commentary F1 (not the Specification) | A16 commentary 2 | 2 | UNVERIFIED (low) | Conservative. |
| A7 | sc:601-675 | F2 | Lp 1,76ry√(E/Fy); rts² = √(IyCw)/Sx; ho = 2√(Cw/Iy); Lr 1,95rts(E/0,7Fy)√(…6,76…); F2-2; F2-3/4 with 0,078 | F2 | A16 2 | 2 | UNVERIFIED (low) | Applied to RHS and CHS too (F7, F8 not implemented); see COVERAGE. |
| A8 | sc:680-706 | F3 | λpf 0,38, λrf 1,0; 0,7FySx; slender 0,9E·0,35·Sx/λ² | F3, Table B4.1b case 10 | A16 2 | 2 | UNVERIFIED (low) | kc = 0,35 lower bound: conservative. |
| A9 | sc:710-731 | F6 | Mp ≤ 1,6FySy; 0,38/1,0; 0,69E/λ² | F6 | A16 2 | 2 | UNVERIFIED (low) | |
| A10 | sc:734-742 | H1-1 | 0,2; 8/9 | H1 | A16 2 | 2 | UNVERIFIED (low) | |
| A11 | steel-codes.ts:70-90 | Gaps flagged | CHS 0,07/0,11E/Fy; RHS 1,12/1,40, 2,42/5,70; I 0,38/3,76, 0,56/1,49; shear 1,10√(kv) with kv 5,34 (I), 5 (RHS) | B4.1, G2.1, G4 | A16 2 | 2 | UNVERIFIED (low) | |
| A12 | steel-codes.ts:99-109 | E7 elements | rolled/welded flange by catalogue family; web h − 2tf; RHS b − 3t | B4.1 | A16 2 | 2 | UNVERIFIED (low) | |
| A13 | steel-props.ts:66 | RHS shear area | Aw = 2·h·t | G4: Aw = 2·h·t with h = clear depth (h − 3t if radius unknown) | A16 2 | 2 | MISMATCH | Unconservative +8 % (200×100×5) to +43 % (100×100×10). Finding F4. |
| A14 | steel-props.ts:57, 77 | I and CHS shear areas | d·tw; A/2 | G2.1; G5 | A16 2 | 2 | UNVERIFIED (low) | |
| A15 | steel-codes.ts:138 | G | E/(2(1 + ν)), ν 0,3 → 76 923 at E 200 000 | A3 (77 200) | A16 2 | 2 | UNVERIFIED (low) | 0,4 % low: conservative. |
| A16r | direct-analysis.ts:61, 179-210, 320, 382 | Direct analysis | Ni = 0,002Yi (gravity-only always; with lateral load only if Δ2/Δ1 > 1,7); 0,80 on every E; τb = 1 or 4(Pr/Py)(1 − Pr/Py), Py = FyAg; τb = 1 with + 0,001Yi | C2.2b, C2.3 (CIRSOC C.2.2, C.2.3) | C18 3, A16 2 | 5 | UNVERIFIED (low) | CIRSOC and AISC agree. Py = FyAg ignores slender sections (AISC 360-16 uses Pns). |

### 1.5 EN 1993-1-1 member checks (Rust `ec3` = `engine/src/postprocess/ec3_check.rs`; `ec3-classify.ts`, `steel-codes.ts`)

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| E1 | ec3:36-43; steel-codes.ts:180 | Imperfection factors | a0 0,13, a 0,21, b 0,34, c 0,49, d 0,76 | Table 6.1, 6.3 | DE 3, E05 2, SBE 2 | 7 | OK | |
| E2 | ec3:626-640 | χ | 1 for λ̄ ≤ 0,2; 1/(Φ + √(Φ² − λ̄²)) ≤ 1 | 6.3.1.2 (6.49) | DE 3, E05 2, SBE 2 | 7 | OK | |
| E3 | ec3:729-739 | Ncr, λ̄ | π²EI/Lcr²; √(A·fy/Ncr), Aeff for Class 4 | 6.3.1.3 (6.50, 6.51) | DE 3, E05 2, SBE 2 | 7 | OK | |
| E4 | ec3:747-760; 235-265 | LTB | Mcr = C1π²EIz/L²·[√(Iw/Iz + L²GIt/(π²EIz) + (C2zg)²) − C2zg], k = kw = 1, zg = +h/2 default; χLT by 6.3.2.2 | 6.3.2.2 (6.56); Mcr from NCCI SN003b | DE 3, E05 2, SBE (Mcr with zg, C1, C2) 2 | 7 | OK | The general case is the lower one (repo D10). |
| E5 | ec3:707-711 | Defaults | γM0 = γM1 = 1,00, E 210 000, G = E/2,6 | 6.1 Note 2B; 3.2.6 | E05 2, SBE 2 | 4 | UNVERIFIED (low) | CEN recommended values. German NA: γM1 = 1,10 (DE). The checker states which NA it follows nowhere. |
| E6 | ec3:766 | Vpl,Rd | Av·fy/(√3·γM0) | 6.2.6(2) | DE 3, E05 2, SBE 2 | 7 | OK | |
| E7 | ec3:677-703 | Av from geometry | rolled I: A − 2btf + (tw + 2r)tf ≥ hw·tw (η = 1); RHS: A·h/(b + h); CHS: 2A/π | 6.2.6(3) | DE 3, E05 2, SBE 2 | 7 | OK | η = 1 is the permitted conservative value. |
| E8 | steel-codes.ts:229 | Av actually sent | I h·tw; RHS 2·h·t; CHS A/2 (overrides E7) | 6.2.6(3) | DE 3 | 3 | MISMATCH | RHS with h > b: +3,5 % (200×100×5) to +11 % (100×100×10). I and CHS are conservative. Finding F4. |
| E9 | ec3:501-536 | Plate buckling | λp = √(fy/σcr), ν 0,3; internal ρ = 1 up to 0,5 + √(0,085 − 0,055ψ), else (λp − 0,055(3 + ψ))/λp²; outstand 0,748, (λp − 0,188)/λp²; kσ 8,2/(1,05 + ψ), 7,81 − 6,29ψ + 9,78ψ², 5,98(1 − ψ)², 0,43, 0,57 − 0,21ψ + 0,07ψ² | EN 1993-1-5 4.4, Tables 4.1, 4.2 | E15 2 | 2 | UNVERIFIED (low) | Internal-element limit is the EN 1993-1-5/A1 form. Repo reports LC19 Example 2 reproduced. |
| E10 | ec3:565-618 | Effective section geometry | r = 0 (root radius not held); RHS c = h − 3t | 1-5 4.4; 1-1 Table 5.2 | E15 2 | 2 | UNVERIFIED (low) | Wider c: conservative. |
| E11 | ec3:808-856; steel-codes.ts:238-241 | Interaction factors | Tables B.1/B.2 for Class 1–2 and 3–4; kzz I: (2λ̄z − 0,6), RHS (λ̄z − 0,2); Cm = 1,0 default (Table B.3 maximum) | 6.3.3, Annex B | DE 3, E05 2, SBE (kyy, kzy computed) 2 | 7 | OK | |
| E12 | ec3-classify.ts:32-45 | Section class | outstand 9/10/14ε; internal compression 33/38/42ε; bending 72/83/124ε; CHS 50/70/90ε²; c without root radius; web in compression if any compression | Table 5.2 | DE 3, E05 2, SBE 2 | 7 | OK | |
| E13 | ec3-classify.ts:51-57 | Flexural buckling curves | rolled I h/b > 1,2: a/b (tf ≤ 40), b/c (≤ 100); h/b ≤ 1,2: b/c (≤ 100), d/d; welded b/c (≤ 40), c/d; tubes c; other shapes c | Table 6.2 | DE 3, E05 2, SBE 2 | 7 | OK | S460 curves a0 read as the S235 ones and L as c: conservative. Parametric I read as welded: conservative. |
| E14 | ec3-classify.ts:60-64 | LTB curves | rolled I a/b at h/b = 2; welded c/d; other d | Table 6.4 | DE 3 (NA: "Es gilt die Empfehlung, einschließlich der Tabellen 6.3 und 6.4"), E05 2 | 5 | UNVERIFIED (low) | |
| E15 | steel-codes.ts:186-196, 263 | Torsional buckling | Ncr,T = (GIt + π²EIw/lT²)/i0², G = E/2,6, χ with the z curve, γM1 1,0 | 6.3.1.4 | DE 3, E05 2, SBE (MS8 torsional, curve b) 2 | 7 | OK | |
| E16 | steel-codes.ts:255-258 | Flags | VEd > 0,5Vpl (6.2.8) and hw/tw > 72ε/η, η = 1,2 (6.2.6(6)) reported as unevaluated | 6.2.8, 6.2.6(6) | DE 3, E05 2 | 5 | UNVERIFIED (low) | |
| E17 | ec3:723, 995 | Tension | Npl,Rd = A·fy/γM0 only | 6.2.3(2)(a); (b) Nu,Rd = 0,9Anet·fu/γM2 missing | DE 3 | 3 | UNVERIFIED (risky) | A member with holes is never checked on its net section. Finding F8. |
| E18 | ec3:46-48, 110-119, 294-296 | Engine defaults | Class 1 and curve b when the input omits them | — | — | 0 | UNVERIFIED (risky) | The TS caller always sets both; risky only for direct WASM use. |

### 1.6 Materials (`data/structural-grades.ts`)

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| M1 | structural-grades.ts:204-214 | IRAM grades | F-24 240/370, F-26 260/420, F-36 360/520 MPa; −20 MPa above 30 mm | IRAM-IAS U 500-503 (paid, not read) | IE18 ("Acero F24 Fy = 235 MPa", Fu 370) 2; third-party table copy (Scribd, via search snippet: F-24 235 MPa up to 16 mm, lower bands above) 1 | 3 | UNVERIFIED (risky) | Sources disagree with the file's 240 MPa (+2,1 %) and its 30 mm band. The file says U 500-503 was read; no copy was available here. Finding F7. |
| M2 | structural-grades.ts:188 | E, G, ν | 200 000, 77 200, 0,30 | A.3.5 | C18 3, A16 2 | 5 | UNVERIFIED (low) | |
| M3 | structural-grades.ts:246-259 | EN 10025-2 | S235 235/360 (215/360), S275 275/430 (255/410), S355 355/490 (335/470), S450 440/550 (410/550) | EN 1993-1-1 Table 3.1 (+AC:2009) | DE 3, E05 2 | 5 | UNVERIFIED (low) | S355 fu 490 is the corrected value. |
| M4 | structural-grades.ts:262-265 | EN 10025-3 | S275N 275/390 … S460N 460/540, no band above 40 mm | Table 3.1 | DE 3, E05 2 | 5 | UNVERIFIED (risky) | Above 40 mm the table drops fy by 20–30 MPa; the file does not (repo already reports it). |
| M5 | structural-grades.ts:219-233 | ASTM | A36 250/400, A572-50 345/450, A992 345/450 … | ASTM (paid) | — | 0 | UNVERIFIED (low) | Repo reports a check against ASTM. |

### 1.7 Other steel modules

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| X1 | composite.ts:21-22 | Concrete modulus | 0,043·2320^1,5·√f′c | AISC 360-10 I2.1b | A16 I2.1b 2 | 2 | UNVERIFIED (low) | |
| X2 | composite.ts:55 | Composite column curve | Pno/Pe ≤ 2,25: Pno·0,658^(Pno/Pe); else 0,877Pe | I2-2, I2-3 | A16 2 | 2 | UNVERIFIED (low) | |
| X3 | composite.ts:70-75 | Filled sections | compact limit 2,26√(E/Fy) (rect.), 0,15E/Fy (round); C2 0,85/0,95; C3 = 0,6 + 2ρ ≤ 0,9 | Table I1.1a; I2-9b; I2-13 (360-10) | A16 (limits, C2) 2 | 2 | UNVERIFIED (low) | C3 is the 360-10 form (360-16: 0,45 + 3ρ). CIRSOC cap. I names 360-10, so the edition is the right one. |
| X4 | composite.ts:80-84 | Encased | Pno = FyAs + FysrAsr + 0,85f′cAc; C1 = 0,1 + 2ρ ≤ 0,3; EIeff = EsIs + 0,5EsIsr + C1EcIc | I2-4, I2-6, I2-7 (360-10) | — | 0 | UNVERIFIED (low) | 360-10 not opened; 360-16 changed C1 to 0,25 + 3ρ ≤ 0,7. |
| X5 | composite.ts:144, 157-158 | φ | φb 0,90 (positive flexure), φc 0,75, φt 0,90 | I3.2a, I2.1b, I2.2b | A16 2 | 2 | UNVERIFIED (low) | |
| X6 | composite.ts:136 | Stud | Qn = 0,5Asa√(f′cEc) ≤ Rg·Rp·Asa·Fu, Rg 1, Rp 0,75 | I8-1 | A16 2 | 2 | UNVERIFIED (low) | Solid slab only. |
| X7 | composite.ts:129 | Shear φv | 1,0 for any I with h/tw ≤ 2,24√(E/Fy) | AISC G2.1(a): rolled I only; CIRSOC G.1: 0,90 always | A16 2, C18 3 | 5 | MISMATCH | +11 % for welded I, and against CIRSOC. |
| X8 | composite.ts:148 | Minimum composite action | ΣQn/min(…) ≥ 0,25, labelled "I3.2d" | not a 360-10 Specification rule (commentary practice) | A16 2 | 2 | UNVERIFIED (low) | Label overstates its status. |
| X9 | composite.ts:161 | Encased core | As ≥ 0,01Ag | I2.1a | A16 2 | 2 | UNVERIFIED (low) | |
| X10 | hss-truss.ts:99-133 | Limits of applicability | Fy/Fu ≤ 0,8; −0,55 ≤ e/D ≤ 0,25; Db/tb ≤ min(50; 0,05E/Fyb); β ranges; RHS H/B 0,5–2, B/t ≤ 35 (1,25√(E/Fy) in compression), Bb/B ≥ 0,1 + γ/50, βeff ≥ 0,35, ζ ≥ 0,5(1 − βeff) | Tables K2.1A, K2.2A (360-10) | A16 (K3 tables) 2 | 2 | UNVERIFIED (low) | |
| X11 | hss-truss.ts:155-177 | Round joints | Qf = 1 − 0,3U(1 + U); T/Y Fy t²(3,1 + 15,6β²)γ^0,2Qf; X 5,7/(1 − 0,81β); K (2,0 + 11,33Db/D)QgQf, Qg; punching 0,6Fy t π Db(1 + sinθ)/(2sin²θ); φ 0,90/0,95 | K2.1 (360-10) | A16 (K3-…) 2 | 2 | UNVERIFIED (low) | |
| X12 | hss-truss.ts:190-247 | Rectangular joints | gapped K 9,8βeffγ^0,5Qf (φ 0,90); Qf = 1,3 − 0,4U/β ≤ 1; punching 0,6Fy t B(2η + β + βeop) φ 0,95; sidewall crippling 48t³/(H − 3t)√(EFy)Qf (φ 0,90) and 1,6t²(1 + 3N/(H − 3t))√(EFy)Qf (φ 0,75); gap shear G5 kv 5 | K2.2 (360-10) | A16 2 | 2 | UNVERIFIED (low) | |
| X13 | fire.ts:38 | Standard fire | θg = 20 + 345·log10(8t + 1) | EN 1991-1-2 3.2.1 (ISO 834) | DE (DIN EN 1993-1-2 refers to it) 3 | 3 | UNVERIFIED (low) | |
| X14 | fire.ts:42-47 | ky,θ, kE,θ | Table 3.1 values 20–1100 °C | EN 1993-1-2 Table 3.1 | DE 3 (read) | 3 | UNVERIFIED (low) | Every value matches. |
| X15 | fire.ts:63-72 | Critical temperature | θ where ky,θ = μ0 (linear interpolation) | EN 1993-1-2 4.2.4 eq. (4.22), Table 4.1 | DE 3 | 3 | MISMATCH | Differs from (4.22): +9 °C at μ0 0,40 (629 vs 620), +7 at 0,30, −5 at 0,80. Finding F9. |
| X16 | fire.ts:105-140 | Steel heating | unprotected (4.25) αc 25, εm·εf 0,7, ρa 7850, Δt 5 s; protected (4.27) Δt 30 s; ca(θ) 3.4.1.2 | 4.2.5.1, 4.2.5.2 | DE 3 | 3 | UNVERIFIED (low) | |
| X17 | fire.ts:87-101 | Section factor | I contour 2h + 4b − 2tw (4 sides), box 2(h + b); CHS 3 sides 0,75πD | Table 4.2 | DE 3 | 3 | UNVERIFIED (low) | The 0,75πD three-sided CHS is not a Table 4.2 entry. |
| X18 | cfs_check.rs:147-150, 239-331 | AISI S100 | φc 0,85, φt 0,90, φb 0,90, φv 0,95; 0,658^λc² / 0,877/λc²; distortional 0,561/0,25/0,6 and 0,673/0,22/0,5; LTB 2,78Fy/0,56Fy; shear kv 5,34, 0,60Fy, 1,51 | AISI S100-16 | — | 0 | UNVERIFIED (low) | S100 not opened. Outside CIRSOC 301; the Argentine code is CIRSOC 303-2009. |

### 1.8 Documentation that contradicts the engine

| # | file:line | What it says | Engine does | Verdict | Note |
|---|---|---|---|---|---|
| D1 | engine/design/adapters/cirsoc301-capabilities.ts:9-25 | "ZERO tests", "invents tw/tf as b/10, b/15 and fu as 1,25·fy", "769 lines of AISC 360" | worked-example tests exist; no invented tw/tf/fu found; clauses moved to Rust | MISMATCH | Documentation only; feeds the gating rationale. |
| D2 | engine/design/adapters/cirsoc301-clause-map.ts:28-33, 189-191, 227-237, 250-253, 268-270 | Mp has no 1,5My cap; F.6.2 not implemented; B.4.1 not implemented (tables are images); Cb not computed; Lr simplified without J | cap at cc:1485; F.6.2 at cc:1634; classification at cc:1492-1500; Cb from `cirsoc301_inputs.rs`; LTB refused without J (cc:1415-1418) | MISMATCH | The per-expression map a reviewer would sign is stale. |
| D3 | engine/steel/torsional-buckling.ts:1-20 | "reports instead of computing" E.4 | E.4 computed at cc:801-862 | MISMATCH | Stale module comment. |

---

## 2. FINDINGS

Ordered by severity. "Experimental" paths (AISC, EC3, composite, fire) are not offered to users, but their
numbers are shown in PRO.

**F1. Base plate bearing doubled when the support area is not stated.** `connection/base-plate.ts:42`
(`A2 ?? 4·A1`), reached from every column base the joint design proposes (`connection/typology/base.ts:13`
never passes A2). CIRSOC 301-2018 J.8.1 is Pp = 0,85f′c·A1 when the plate covers the support; the √(A2/A1) ≤ 2
increase of J.8.2 needs a larger, concentric support that the model does not describe (C18 J.8, Figura J.9.1;
AISC 360-16 J8 the same). Consequence: the bearing limit fp and the plate's required thickness are computed
with fp twice too high, so a plate can be reported adequate at half the real margin. Fix: default A2 = A1, and let
the user state the pedestal.

**F2. Bolt bearing in the joint design ignores tear-out.** `connection/typology/shared.ts:52` returns
0,75·2,4·d·t·Fu per bolt; shear tab, splice and gusset compare V/n with it (`shear-tab.ts:17`, `splice.ts:17`,
`gusset.ts:19`). J.3.10 (C18 eq. J.3.6a; A16 J3.10; IE18 Ej. 1) is min(1,2·Lc·t·Fu, 2,4·d·t·Fu) per bolt,
summed. With the geometry these typologies draw (M20, le = 35 mm, s = 60 mm, hole 22): end bolt 1,2·24 = 28,8
against 48 (×t·Fu), interior 1,2·38 = 45,6. For 3 bolts the group is 120 instead of 144 (+20 % overstated), for 2
bolts 74 instead of 96 (+29 %); per end bolt the overstatement is 67 %. On an 8 mm F-24 plate the end bolt's
tear-out (0,75·28,8·8·370 = 64 kN) falls below the A325 bolt's shear (78 kN), so it governs. The clause module
`bolted-joint.ts:202-240` (`boltGroupBearing`, line 216) already does it right. Fix: call it from `shared.ts`. Also fix
the hole rule there (C17: M24 → 27 mm, not 26) and add the B.4.2.2 2 mm to the net areas (C24).

**F3. Anchor breakout uses a default embedment and no edge or cracking factors.** `base-plate.ts:70-74`:
hef = 300 mm when not given, ψed,N = ψc,N = 1, the group's projected area counted for two anchors only. CIRSOC
201-2025 17.6.2 (C201: φ 0,70, kc 10, ANco = 9hef², all three confirmed) needs the real hef and the edge
distances. Consequence: Ncb is unknown in either direction for short anchors or anchors near the pedestal edge;
with hef = 300 mm it is very likely overstated for typical 200–250 mm anchors (Ncb ∝ hef^1,5: 300 against 200 is
+84 %). Fix: refuse breakout without hef and the edge distances, or take them from the pedestal.

**F4. Shear areas of rectangular tubes too large on the AISC and EC3 paths.** `engine/design/other-codes/
steel-props.ts:66` sets Aw = 2·h·t, and `steel-codes.ts:229` sends it as EC3's Av, overriding the checker's own
correct formula (`ec3_check.rs:696-699`). AISC 360-16 G4: Aw = 2ht with h the clear depth (outside depth − 3t
when the radius is unknown); EN 1993-1-1 6.2.6(3)(f): Av = A·h/(b + h) (DE, E05). For 100×100×10: AISC +43 %,
EC3 +11 %; for 200×100×5: AISC +8 %, EC3 +3,5 %. Fix: Aw = 2(h − 3t)t for AISC; do not send `av` for RHS/CHS to
EC3 (let `shear_area` compute it).

**F5. Column checks at moment joints miss limit states and a reduction.** `connection/column-web.ts`: J.10.1 is
not halved when the flange force acts within 10tf of the column end (C18 J.10.1), so roof-level knees and end
plates are overstated by 2×; J.10.3 (web crippling), J.10.4 and J.10.5 (web compression buckling under a pair of
flange forces) are not checked though the header says "four checks". Consequence: stiffeners may be reported as
unnecessary. Fix: pass `nearEnd` to J.10.1 too, and add J.10.3/J.10.5 for the compression flange.

**F6. Rolled-flange λrf and Mr use two different FL (CIRSOC path).** `engine/src/postprocess/
cirsoc301_check.rs:1495` takes λrf = 0,83√(E/(0,7Fy)) (Tabla B.4.1b obs. (b)) while F.3.1 interpolates towards
Mr = (Fy − 69)·Sx (F.3.2 definition of FL). C18 states both. At Fy = 355–360 the two λrf are 21,9 and 23,5, and in
that band the interpolation gives up to 286·Sx where F.3.2a gives 249·Sx (+14 %). No common rolled section falls
there (bf/2tf > 22), and at F-24 the gap is 0,5 %. Fix: use one FL in both (Fy − Fr makes the curve continuous);
report the ambiguity to INTI-CIRSOC. `table-b41.ts:52` (B2) holds a third value, 1,0√(E/Fy).

**F7. F-24 yield 240 MPa against 235 in INTI-CIRSOC's own examples.** `data/structural-grades.ts:204`. IE18
uses "Acero F24 Fy = 235 MPa, Fu = 370 MPa" throughout; a third-party copy of the U 500-503 table shows 235 MPa
up to 16 mm and bands at 16/40 mm, not 30 mm. The file states that U 500-503 was read and gives 240. Not
resolved here (the IRAM standard is sold). Consequence: +2,1 % on every F-24 resistance if 235 is right, and the
30 mm band may start too late. Fix: settle with the IRAM text; until then use 235 (the issuing body's examples)
and record the conflict.

**F8. Tension rupture never on a net section on the AISC and EC3 paths.** `steel_check.rs:396-409` takes An = Ag
and U = 1 when absent, and `steel-codes.ts` never sends them; `ec3_check.rs` has no Nu,Rd (EN 1993-1-1
6.2.3(2)(b)). The CIRSOC path refuses rupture without the end connection (cc:450-555). Consequence: a bolted
brace is rated on its gross area (for A36: 0,75·400 = 300 against 0,9·250 = 225 MPa, so yield governs and
holes up to 25 % of Ag pass unnoticed). Fix: refuse rupture without the connection, as CIRSOC does, or reuse
`tension_net_area.rs`.

**F9. Fire critical temperature by inversion of ky,θ, not by EN 1993-1-2 (4.22).** `fire.ts:63-72`. Against
Table 4.1 (DE): μ0 0,30: 671 vs 664 °C; 0,40: 629 vs 620; 0,50: 590 vs 585; 0,80: 491 vs 496. Up to 9 °C
unconservative in the common range. Fix: use (4.22) with μ0 ≥ 0,013.

**F10. F.5.3 as printed is discontinuous; the code follows it.** C18 p. 140 prints Fcr = Cb[Fyf − (Fyf − Fr)·
(Lb − Lp)/(Lr − Lp)], which gives Fcr = Fr at Lb = Lr, while F.5.4 gives Fyf − Fr there (Lr = π·rt·√(E/(Fyf −
Fr))). AISC's form is Fyf − 0,3Fyf·(…), i.e. Fyf − Fr·(…) in CIRSOC's notation. IE18 Ej. 14 V3 uses the printed
form (143,5 MPa). Consequence: conservative; for a welded F-36 girder at Lb → Lr, 114 instead of 241 MPa (−53 %);
for F-24 114 instead of 121 (−6 %). Fix: none in code until INTI-CIRSOC rules; record it as a probable erratum and
ask the committee.

**F11. Slenderness limits not checked.** CIRSOC 301-2018 E.2 (kL/r ≤ 200, 150 with dynamic actions) and D.1
(L/r ≤ 300, 250) are not evaluated anywhere in `cirsoc301_check.rs` or the app boundary. Fix: a warning row.

**F12. Composite shear φv = 1,00 for any I-section.** `composite.ts:129`. AISC 360-10/16 G2.1(a) limits it to
rolled shapes; CIRSOC (which sends cap. I to AISC 360-10 but keeps its own G.1) uses 0,90. +11 % on welded
sections. Fix: φv = 1,00 only for rolled sections, and 0,90 under CIRSOC.

**F13. Latent errors in `table-b41.ts`.** Cases 11 (B2), 17 (B4), 19 (B5), 21 (B6) and 22 (B7) differ from the
rendered official table; case 22 is unconservative (1,49 against 1,40). Only case 14 is read today. Fix: copy the
rendered values (section 1.2).

**F14. Stale documentation in the steel gate.** D1–D3: the capability file, the clause map and
`torsional-buckling.ts` describe a checker that no longer exists (no tests, invented thicknesses, missing
1,5My cap, no classification, no E.4). The clause map is meant to be signed clause by clause; signing it as is
would certify statements the engine contradicts. Fix: regenerate the clause map from `cirsoc301_check.rs`.

**F15. Assumed values in joint design.** C20 (Fy 240/Fu 370 for every plate and anchor rod), C19 (FEXX 480),
C25 (gusset kL/r ≤ 25 never checked), E5 (γM1 1,0 with no national annex). Not wrong values, but undeclared
assumptions that can change a result (German γM1 1,1 is 10 % lower than what the EC3 path shows).

---

## 3. COVERAGE

### 3.1 CIRSOC 301-2018 (Reglamento Argentino de Estructuras de Acero para Edificios)

Scope (cap. A): hot-rolled and welded steel members of buildings, LRFD with CIRSOC 101/102/104 loads and INPRES-
CIRSOC 103 seismic actions (Parte IV-2005 for steel seismic detailing); tubes go to CIRSOC 302-2005, cold-formed to
CIRSOC 303-2009, round-bar lattices to CIRSOC 308-2007, composite to CIRSOC 309-2024 (in preparation; cap. I says
use AISC 360-10). Materials: IRAM-IAS U 500 steels, ASTM bolts and electrodes per CIRSOC 304/305. E = 200 000 MPa,
G = 77 200 MPa, ν = 0,30.

| Chapter / appendix | Content | Stabileo |
|---|---|---|
| A | Scope, materials, referenced codes | partly (grades, E, G) |
| B | Design basis, LRFD; B.4 classification (Tablas B.4.1a/b), gross and net area | yes (classification inside cc; net area cc/tna) |
| C | Stability: direct analysis (C.2: Ni = 0,002Yi, 0,80EI/EA, τb), effective length (Ap. 7) | yes, analysis option (`direct-analysis.ts`); K is user input |
| D | Tension: D.2 yield/rupture, D.3 Ae, D.4 built-up, D.5 pin-connected | D.2, D.3 yes; D.1 L/r limit no; D.4, D.5 no |
| E | Compression: E.3 flexural, E.4 torsional/FTB (incl. cubic), E.5 single angles, E.6 built-up groups I–V, E.7 slender (Qs, Qa) | E.3, E.4, E.5, E.6 (Groups I–II), E.7 yes; E.6 Groups III–V partly (batten geometry only); E.2 limit no |
| F | Flexure: F.2–F.5 I and channels (with top-flange load equations), F.6 weak axis, F.7 boxes, F.8 CHS, F.9 tees and double angles, F.10 single angles, F.11 solid bars, F.12 asymmetric, F.13 proportioning | F.2–F.6 yes (doubly symmetric I; channels F.2–F.4); F.7–F.13 no (refused) |
| G | Shear: G.2 (kv 5), G.3 tension field, G.4 angles, G.5 tubes (to CIRSOC 302), G.6 weak axis, G.7 beams with openings | G.2 unstiffened, G.4, G.6 yes; G.2 stiffened, G.3 no |
| H | Combined forces: H.1 doubly/singly symmetric, H.1.3 separate in- and out-of-plane, H.2 unsymmetric, H.3 torsion | H.1.1, H.1.2 yes; H.1.3, H.2, H.3 no |
| I | Composite: not developed, refers to AISC 360-10 cap. I | AISC 360-10 cap. I experimental (`composite.ts`) |
| J | Connections: J.1 general, J.2 welds (Tablas J.2.1–J.2.5), J.3 bolts (holes, spacing, edges, bearing-type, slip-critical J.3.8–J.3.9, bearing J.3.10), J.4 connecting elements (tension, shear, block shear, compression, flexure), J.5 fillers, J.6 splices, J.7 bearing, J.8 base plates, J.9 anchors, J.10 concentrated forces | J.2 fillets yes (groups only on the AISC path); J.3.3–J.3.7, J.3.10 yes; J.3.8–J.3.9 no; J.4.1–J.4.4 yes (J.4.5 no); J.8, J.9 yes (with F1, F3); J.10.1, J.10.2, J.10.6 yes; J.10.3–J.10.5, J.10.7–J.10.9 no; complete-penetration and partial-penetration welds no |
| K | HSS connections: not developed, refers to CIRSOC 302-2005 | AISC 360-10 cap. K experimental (`hss-truss.ts`) |
| L | Serviceability (deflection, drift, vibration, ponding) | partly (generic deflection checks outside this family) |
| M, N | Fabrication, erection, quality | no |
| Ap. 1 | Inelastic analysis | no |
| Ap. 2 | Ponding | no |
| Ap. 3 | Fatigue | no |
| Ap. 4 | Fire (gives no numbers) | partly, with EN 1993-1-2 numbers (`fire.ts`) |
| Ap. 5 | Evaluation of existing structures | no |
| Ap. 6 | Bracing for stability | no (Cb and Lb never certify bracing) |
| Ap. 7 | Effective length and first-order methods | no (K input) |
| Ap. 8 | Approximate second-order analysis (B1, B2) | partly (P-Delta reports B2; not audited) |

Inputs a check needs that the model does not hold today: end-connection geometry (Ae), load height, rolled or
welded, bracing positions, Cw/J for some catalogue entries, connection layouts. The checker refuses rather than
assumes for most of them (`cirsoc301-verdict.ts`).

### 3.2 AISC 360 (mother code), with 341 and 358

| Chapter | Content | Stabileo |
|---|---|---|
| A, B | Materials, LRFD/ASD, classification (B4) | LRFD only; B4 limits held twice (Rust `sc`, `steel-codes.ts`) |
| C | Direct analysis method | yes (`direct-analysis.ts`, 360-16) |
| D | Tension (D2, D3 Table D3.1, D4–D6) | D2 yes but without Ae (F8) |
| E | E3, E4 (doubly symmetric only), E5 angles, E6 built-up, E7 effective width | E3, E4-2, E7 yes; E4 singly symmetric/asymmetric, E5, E6 no; constrained-axis torsion no |
| F | F2–F13 | F2, F3 (kc 0,35), F6 yes; F4, F5, F7–F13 no (F2 is applied to tubes) |
| G | G2 (kv 5,34, Cv1), G3 tension field, G4–G7 | G2 with Cv1 = 1 (flagged beyond), weak axis without Cv2 |
| H | H1, H2, H3 | H1 only |
| I | Composite | 360-10 version (`composite.ts`) |
| J | Welds (directional increase, groups), bolts (Groups A, B, C), J4, J8–J10 | elastic weld and bolt groups in Rust (no IC method); member-level J under CIRSOC only |
| K | HSS connections (K3 in 360-16/22) | 360-10 K2 equations (`hss-truss.ts`) |
| L, M, N, App. 1–8 | | Ap. 4 via EN 1993-1-2; others no |
| AISC 341 (seismic provisions) | SMF/IMF/OMF, SCBF/OCBF, EBF, BRBF, SPSW, Ry, capacity design, protected zones | no (nor INPRES-CIRSOC 103 Parte IV) |
| AISC 358 (prequalified moment connections) | RBS, BUEEP, BSEEP, WUF-W, etc. | no |

### 3.3 EN 1993 (first generation; second generation published 2022–2025, not covered)

| Part | Content | Stabileo |
|---|---|---|
| 1-1 General rules | 3 materials (Table 3.1); 5 analysis, imperfections (5.3), classification (Table 5.2); 6.2 cross-sections (tension incl. Nu,Rd, compression, bending, shear, M-V, M-N, bi-axial); 6.3 buckling (6.3.1 flexural/torsional, 6.3.2 LTB general and rolled, 6.3.3 interaction Annex A/B, 6.3.4 general method); 6.4 built-up; 7 SLS; Annexes A, B, BB | Table 3.1, Table 5.2, 6.2.3(a), 6.2.4, 6.2.5, 6.2.6, 6.3.1 (incl. 6.3.1.4 for I), 6.3.2.2, 6.3.3 Annex B: yes. 6.2.3(b), 6.2.8–6.2.10 (M-V, M-N, bi-axial cross-section), 6.3.2.3/4, Annex A, 6.3.4, 6.4, 5.3 imperfections: no |
| 1-2 Fire | Table 3.1 reductions, 4.2.3–4.2.5 | partly (`fire.ts`, F9) |
| 1-3 Cold-formed | effective sections, distortional buckling, connections | no (the CFS path is AISI S100) |
| 1-4 Stainless | material, members | grades only (data) |
| 1-5 Plated elements | 4.4 effective width; shear buckling 5; patch loading 6; interaction 7 | 4.4 for doubly symmetric I and RHS: yes; 5–7 no (6.2.6(6) flagged) |
| 1-6 Shells | CHS Class 4 | no (refused) |
| 1-8 Joints | bolts (Table 3.4), welds (4.5 directional/simplified), component method (6), hollow-section joints (7) | no |
| 1-9 Fatigue | detail categories | no |
| 1-10 Toughness | steel grade selection | no |
| 1-12 High strength (S460–S700) | extensions | no |

---

## 4. RELATIONS

### 4.1 Lineage

| Code | Edition | Derives from | Status / note |
|---|---|---|---|
| CIRSOC 301 | 2018 (in force by Res. MOP 112/2023) | ANSI/AISC 360-10 (stated, 0-preliminares p. 6), keeping several AISC LRFD-1999 / CIRSOC 301-2005 rules | C18, R112 |
| CIRSOC 301 | 2005 | AISC LRFD 1999 | INTI page (vigencia 2013) |
| CIRSOC 301 | 1982/84 | German DIN practice (allowable stress) | not verified |
| AISC 360 | -05, -10, -16, -22 | AISC LRFD 1986/1993/1999 + ASD 1989 | A16 commentary states the 1999 → 0,7Fy change |
| NSR-10 Título F (Colombia) | 2010 | AISC 360-05 (F.2), AISC 341-05 (F.3) | not verified (secondary knowledge) |
| NTC Acero CDMX (Mexico) | 2017, 2023 | own lineage, aligned with AISC 360 | not verified |
| SNI 1729 (Indonesia) | 2020 (2015) | AISC 360-16 (360-10) | not verified |
| NCh 427/1 (Chile) | 2016 | AISC 360-10 | not verified |
| E.090 (Peru) | 2006 | AISC LRFD 1993/1999 | not verified |
| NSCP Ch. 5 (Philippines) | 2015 | AISC 360-10 | not verified |
| SBC 306 (Saudi Arabia) | 2018 | AISC 360-16 | not verified |
| KDS 41 31 00 (Korea) | 2022 | AISC 360 | not verified |
| Turkish steel regulation (ÇYTHYE) | 2016/2018 | AISC 360-10/-16 (LRFD and ASD) | not verified |
| NBR 8800 (Brazil) | 2008 | own, with AISC 360-05 influence; γa1 1,10 | not verified |
| IS 800 (India) | 2007 | own limit-state code with EN-type buckling curves (α 0,21–0,76), γm0 1,10, γm1 1,25 | not verified |
| EN 1993-1-1 | 2005 + AC:2009; 2022 (2nd generation) | ENV 1993-1-1:1992 | E05, DE |
| National annexes | DIN EN 1993-1-1/NA:2010-12; NA to BS EN 1993-1-1; others | EN 1993-1-1 | DE read: γM0 1,0, γM1 1,1, γM2 1,25 |

### 4.2 CIRSOC 301-2018 against its mother (AISC 360-10) and AISC 360-16/22, with numbers

Where CIRSOC is stricter (−) or more lenient (+) than AISC 360-16 (A16 read; 360-22 keeps these values unless
noted, not verified):

| Item | CIRSOC 301-2018 | AISC 360-16 | Effect |
|---|---|---|---|
| φc | 0,85 (E.1) | 0,90 (E1) | −5,6 % on every column |
| Mp cap, strong axis | ≤ 1,5My (F.2.1) | none (F2-1) | − for high shape factors |
| Weak-axis Mp | ≤ 1,5FySy (F.6.1) | ≤ 1,6FySy (F6-1) | −6 % for I weak axis |
| FL in Lr, Mr (rolled) | Fy − 69 MPa (F.2.7) | 0,7Fy | Fy 235: 166 vs 164,5 (≈); Fy 355: 286 vs 248,5 (+15 % Mr) |
| Top-flange loading | explicit (Lp 1,59, Lr and Mcr with 1,28) | Commentary only | CIRSOC covers what AISC leaves to commentary: borrowable rule |
| Slender compression elements | Qs·Qa (E.7, 360-10 form) | effective width (E7, c1/c2) | different procedures; same family |
| Double angles not in contact | ki 0,86 (E.6.2.1) | ki 0,50 for any back-to-back angles | − for Group II |
| U shear lag | 1 − x̄/L ≤ 0,9 (D.3.2) | Table D3.1, no 0,9 cap | − up to 10 % for long connections |
| Shear φv rolled I | 0,90 | 1,00 with Cv = 1 (G2.1(a)) | −10 % |
| Shear kv unstiffened | 5 | 5,34 | − (yield limit 3,2 % lower h/tw) |
| Bolt Fnv, threads included / excluded (A325) | 330 / 415 MPa | 372 / 469 (Group A) | −11 % / −12 % |
| A490 Fnv | 414 / 517 | 469 / 579 (Group B) | −12 % / −11 % |
| A307 Fnt / Fnv | 260 / 140 | 310 / 186 | −16 % / −25 % |
| Long joints | −20 % beyond 1000 mm (Tabla J.3.2 (e)) | 83,3 % beyond 950 mm | similar |
| Fillet weld φ | 0,60 | 0,75, plus (1 + 0,5sin^1,5θ) | −20 % longitudinal; −47 % transverse |
| Fillet minimum by | thicker part (Tabla J.2.4) | thinner part | − (larger minimum) |
| Submerged-arc throat | w (≤ 9 mm) or 0,707w + 3 | test-based only | + |
| Connecting elements, shear yield | φ 0,90 (J.4.2) | φ 1,00 | −10 % |
| Concrete bearing | φc 0,60 (J.8) | 0,65 | −7,7 % |
| Threaded rod shear | 0,40Fu / 0,50Fu | 0,450Fu / 0,563Fu | −11 % |
| Net-area hole allowance | +2 mm | +1/16 in. (2 mm) | same |
| Cb | F.1.1 without Rm or cap | F1-1 without Rm or cap (since 360-10) | same |
| Direct analysis | C.2.2/C.2.3 | C2.2/C2.3 | same values (Py = FyAg as 360-10) |

### 4.3 AISC 360-16 against EN 1993-1-1 (recommended values), with numbers

| Item | AISC 360-16 (LRFD) | EN 1993-1-1 | Numbers |
|---|---|---|---|
| Resistance factors | φ 0,90 (yield, buckling, flexure), 0,75 (rupture), φv 1,00/0,90 | γM0 1,00, γM1 1,00, γM2 1,25 (DE: γM1 1,10) | EN gross-section yield 11 % above AISC; net section 0,9·Anet·fu/1,25 = 0,72 vs 0,75 Ae·Fu |
| Column curve, design χ (λ̄ = λc) | 0,90·0,658^λ² (λ ≤ 1,5); CIRSOC with 0,85 | χ from curves a0–d | λ̄ 0,5: AISC 0,81, CIRSOC 0,77, EN a 0,92, b 0,88, c 0,84; λ̄ 1,0: 0,59 / 0,56 / 0,67 / 0,60 / 0,54; λ̄ 1,5: 0,35 / 0,33 / 0,37 / 0,34 / 0,31 |
| LTB | Lp/Lr with linear inelastic range, Cb | χLT from Mcr (C1, C2zg), curves a–d (6.3.2.2) or 6.3.2.3 with λ̄LT,0 0,4, β 0,75 | AISC/CIRSOC plateau to Lp ≈ 1,76ry√(E/Fy); EN plateau to λ̄LT 0,2 (0,4 in 6.3.2.3) |
| Shear | 0,60·Fy·d·tw (rolled, φ 1,0) | Av·fy/√3 with Av rolled ≈ A − 2btf + (tw + 2r)tf | IPE 300: AISC 1278·fy, CIRSOC 1150·fy, EN 1482·fy (N) |
| Bolt shear per plane, 8.8 / A325 threads included, per Ab | φFnv = 0,75·372 = 279 MPa (CIRSOC 248) | 0,6·800·As/1,25, As ≈ 0,78Ab → 300 MPa | EN +8 % over AISC, +21 % over CIRSOC |
| Bolt tension 8.8 / A325, per Ab | 0,75·620 = 465 | 0,9·800·As/1,25 ≈ 449 | −3 % |
| Bearing cap | 0,75·2,4 = 1,80·d·t·Fu | k1·αb ≤ 2,5·1 → 2,0·d·t·fu | EN +11 % at the cap |
| Fillet weld (S355 / E70) | 0,75·0,6·483 = 217 MPa longitudinal, ×1,5 transverse; CIRSOC 173 | fu/(√3·βw·γM2) = 490/(1,732·0,9·1,25) = 251 MPa (simplified method) | |
| Classification | λp, λr on b/t with √(E/Fy) | c/t with ε = √(235/fy), Classes 1–4 | flange: AISC λp 0,38√(E/Fy) = 11,1 on bf/2tf at 235 MPa; EN Class 2 limit 10 on c/t (c < bf/2) |

### 4.4 What one code covers and the others leave silent

- CIRSOC 301-2018 F.2.4b/F.2.5b/F.2.6b give top-flange loading in the Specification; AISC and EN leave it to
  commentary and NCCI. Borrowable as is.
- CIRSOC E.6 groups I–V give built-up members with battens and lacing in full detail (E.6.3, E.6.19); AISC E6
  covers fewer cases.
- EN 1993-1-1 Table 6.2 ties the buckling curve to the section and its residual stresses; AISC has one curve.
- EN 1993-1-2 gives fire numbers; CIRSOC Ap. 4 gives the method without numbers (Stabileo borrows EN 1993-1-2).
- AISC 360 cap. I and K cover composite members and HSS joints, which CIRSOC 301-2018 leaves undeveloped
  (pointing to AISC 360-10 and CIRSOC 302-2005).
- Probable erratum to report to INTI-CIRSOC: F.5.3 (F10) and the two FL of rolled flanges (F6).

---

## 5. SOURCES

| Id | Title | Edition | Issuing body | URL | Kind | Access | What was checked |
|---|---|---|---|---|---|---|---|
| C18 | Reglamento CIRSOC 301-2018, Reglamento Argentino de Estructuras de Acero para Edificios | Julio 2018 (file of 2023-10-03) | INTI-CIRSOC / SOP | https://www.inti.gob.ar/assets/uploads/files/cirsoc/08-reglamentos-3ra-generacion/area300/08_Area300-1A-301-Reglamento-CIRSOC-301-18-APROBADO.pdf (repo Markdown `docs/codes/CIRSOC/markdown/cirsoc-301-2018/`) | official | free | digest vs repo; page-by-page numeric comparison; caps. A–N read for every row; Tablas B.4.1a/b (pp. 75–77) and p. 140 rendered |
| R112 | Resolución MOP 112/2023 (and Rectificación 170/2023) | 2023 | Ministerio de Obras Públicas | https://www.inti.gob.ar/assets/uploads/files/cirsoc/resoluciones-legales/03/03_01_04-A-RS-2023-112-APN-MOP.pdf | legal | free | Anexos I–II: CIRSOC 301-2018 and Comentarios put in force |
| — | INTI CIRSOC "Reglamentos" page | current | INTI | https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos | official listing | free | links to 301-2018, Comentarios, Recomendación 301-1, examples; 301-2005 and 301-1984 still listed |
| IE18 | Ejemplos de Aplicación del Reglamento CIRSOC 301-2018 (G. Troglia, D. Troglia, J. Angulo Bocco) | Julio 2018 | INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/08-reglamentos-3ra-generacion/ejemplos-aplicacion/09_01-Ejemplos-CIRSOC301-2018-Completo.pdf | worked example | free | Ej. 1–4, 8, 10, 14 values cited; F24 Fy 235/Fu 370; F.5.3 use (Fcr 143,5) |
| A16 | ANSI/AISC 360-16 Specification for Structural Steel Buildings, with Commentary | July 7, 2016 | AISC | https://enme.umd.edu/~ccfu/ref/a360-16-spec-and-commentary.pdf (official copy at aisc.org returned 403 / bot challenge) | faithful copy of official text | free | Table J3.2, B4.3b, E7.1, G2.1 kv, J2-5, J8 φc, Table D3.1, symbols (G), F2 commentary on Fy − Fr, K3, I2/I8 |
| — | ANSI/AISC 360-22 | 2022 | AISC | https://www.aisc.org/2022spec | official | free (blocked here) | not opened (403) |
| DE | DIN EN 1993-1-1:2010-12 + NA:2010-12; DIN EN 1993-1-2:2010-12; DIN EN 1993-1-3 NA (Nds. MBl. Nr. 37 h/2012, Anlagenband) | 2010-12 texts, gazette 30-10-2012 | DIN / Land Niedersachsen | https://www.niedersachsen.de/download/80808/Nds._MBl._Nr._37_2012_vom_30.10.2012_Anlagenband_37h.pdf | official | free | Tables 3.1, 5.2, 6.1, 6.2; NDP 6.1 (γM0 1,0, γM1 1,1, γM2 1,25), 6.3.2.2 (Tables 6.3/6.4 recommended); EN 1993-1-2 Table 3.1, eq. 4.22, Table 4.1 |
| E05 | EN 1993-1-1:2005 incl. AC:2009 (Public.Resource.Org copy) | 2005 | CEN | https://www.phd.eng.br/wp-content/uploads/2015/12/en.1993.1.1.2005.pdf (index https://law.resource.org/pub/eu/eurocode.html) | legal | free | 6.1 Note 2B recommended γM; Table 3.1 (S355 fu 490); Tables 6.1, 6.4, 6.5; 6.3.2.3 |
| E15 | EN 1993-1-5:2006 (incl. A1) | 2006 | CEN | https://www.phd.eng.br/wp-content/uploads/2015/12/en.1993.1.5.2006.pdf | legal | free | 4.4 ρ (internal A1 form, outstand), Tables 4.1/4.2 kσ |
| — | EN 1993-1-2:2005 (same mirror) | 2005 | CEN | https://www.phd.eng.br/wp-content/uploads/2015/12/en.1993.1.2.2005.pdf | legal | free | downloaded; values read in the DIN reprint (DE) |
| SBE | SCI/CTICM, Steel Buildings in Europe: Multi-Storey Part 8 (Worked Example 2); Single-Storey Part 4 (App. D) | 2010 | SCI / CTICM (RFCS) | https://www.steelconstruction.info/images/8/8f/SBE_MS8.pdf ; https://www.steelconstruction.info/images/b/b8/SBE_SS4.pdf | worked example | free | α values, 9ε limit, Av formula, Annex B kyy/kzy (Table B.2) and CmLT, torsional buckling curve |
| C201 | CIRSOC 201-2025 cap. 17 (repo Markdown) | Julio 2025 | INTI-CIRSOC | `docs/codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-17-anclaje-al-hormigon.md` | official | free | φ 0,70, kc 10, ANco = 9hef² |
| — | IRAM-IAS U 500-503 (steel grades F-24, F-26, F-36) | 2003 (?) | IRAM-IAS | — | official | paid, not read | only via the third-party copy below |
| — | "Comparación aceros IRAM F-24 / ASTM A36" (table copy, Scribd), seen through a search snippet only | — | third party | https://es.scribd.com/document/273414610/Comparacion-Aceros-IRAM-F-24-ASTM-A36 | thirdParty | free viewer | F-24 235 MPa ≤ 16 mm, bands above (not opened) |
| — | Decreto 217/2014 (Uruguay), steel quality regulation | 2014 | IMPO | https://impo.com.uy/bases/decretos-reglamento/217-2014/2 | legal | free | checked for F-24 values: none listed |
| — | Repository verification records | 2026-10-17 | Stabileo | `testing/docs/DESIGN_EXAMPLES.md`, `testing/docs/SECTIONS_CONNECTIONS.md` | internal | — | which external examples were reproduced (cited in notes, not counted) |
| — | AISC Design Examples v15.1 / v16.0; SCI P364; Lee & Chiew 2019; AISI Cold-Formed Steel Design Manual 2008 | various | AISC, SCI, ASC, AISI | as listed in DESIGN_EXAMPLES.md | worked example | free | not re-opened here |

Scratch material (not part of the report): downloads in `codes-audit/_dl-steel/`, rendered pages in
`codes-audit/_png/steel/`, comparison script in `codes-audit/_scripts-steel/`.
