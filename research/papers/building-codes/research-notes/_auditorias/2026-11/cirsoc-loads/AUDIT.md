# AUDIT: the Argentine load codes as Stabileo implements them

CIRSOC 101-2025 (basis, combinations, dead and imposed loads, restraint), CIRSOC 102-2025 (wind),
CIRSOC 104-2005 (snow) and INPRES-CIRSOC 103-2018 Parte I (seismic).

- Repository: `stabileo-code-audit`, read only. Audit date: 2026-11-29. No build, test or git was run.
- Path prefixes: `codes/` = `web/src/lib/codes/`; `loads/` = `web/src/lib/engine/loads/`; `rs/` = `engine/src/loads/`;
  `profile` = `web/src/lib/code-profiles/profiles/loads/cirsoc-101-2025.json`; `md/` = `docs/codes/CIRSOC/markdown/`.
- Line numbers were taken from the files as they are on disk today.

## How the official texts were checked

| Text | File in the repository's `SOURCES.md` | File INTI serves today | Result |
|---|---|---|---|
| CIRSOC 101-2025 | SHA-256 `ab157874…03ec`, 4,585,231 B | `inti.gob.ar/…/02-Reglamento-tramite-de-aprobacion/Reglamento-CIRSOC-101-25.pdf` | **Identical digest.** |
| CIRSOC 102-2025 | `801edf11…7cd1`, 17,065,997 B | `icomunicacion.inti.gob.ar/2025/cirsoc/Reglamento-CIRSOC-102-25.pdf` | **Identical digest.** |
| CIRSOC 104-2005 | `e1e6d178…753f`, 10,142,125 B | `inti.gob.ar/…/vigencia-2013/area100/2021/14- CIRSOC 104-Reglamento.pdf` | **Identical digest.** |
| INPRES-CIRSOC 103 Parte I (2018) | `49fe6c5b…ec0d8`, 3,764,650 B | `inti.gob.ar/…/06_Area100_INPRES-CIRSOC-103-Parte-1-Reglamento-2018.pdf`: `647401a3…7a5f`, 3,387,851 B, ModDate 2019-09-11 | **Different file.** Text diff against the IISEE copy (ModDate 2018-03-20): INTI re-typeset the equations of pp. 49–50 ([3.1]–[3.14]). Pages 31, 32, 34 and 49 (Cap. 3, 6) were rendered to images from both files and read: every value used by the code is the same. |

The legal texts of CIRSOC 101-2025 and 102-2025 published with Res. 11/2026 (Infoleg mirror of the BORA annexes,
`res11-1.pdf`, `res11-2.pdf`) were extracted and diffed against the INTI files: the only difference is the GEDO
signature sheet. They count as a separate **legal** source (weight 2) for every CIRSOC 101/102 value.

The Markdown conversion of CIRSOC 101-2025 **drops three normative pages**: PDF p. 68 (Tabla 3.1 continuation:
bricks and blocks, timber, masonry with and without plaster, mortars and renders) and pp. 73 and 75 (Tabla 3.2
continuations). Its page markers jump from 67 to 69. The converter's table-of-contents filter is the likely cause
(right-aligned numbers). The 102 and 103-I conversions lose only index pages; the 104 conversion only index pages.

## Sources and weights used in the table

| Id | Source | Kind | Weight |
|---|---|---|---|
| O1 | CIRSOC 101-2025, INTI PDF (= repo digest) and `md/cirsoc-101-2025` | official | 3 |
| O2 | CIRSOC 102-2025, INTI PDF (= repo digest) and `md/cirsoc-102-2025` | official | 3 |
| O3 | CIRSOC 104-2005, INTI PDF (= repo digest) and `md/cirsoc-104-2005` | official | 3 |
| O4 | INPRES-CIRSOC 103 Parte I 2018, INTI PDF (today's file) and `md/inpres-cirsoc-103-i` | official | 3 |
| L1 | Res. SOP 11/2026, Anexo I (CIRSOC 101-2025), Infoleg mirror of BORA | legal | 2 |
| L2 | Res. SOP 11/2026, Anexo II (CIRSOC 102-2025), Infoleg mirror of BORA | legal | 2 |
| F1 | INPRES-CIRSOC 103 Parte I 2018, copy hosted by IISEE/BRI (Japan) World List, header and edition visible | faithfulCopy | 2 |
| H1 | INPRES-CIRSOC 103 Parte I, *Comentarios* (Julio 2018; Anexo II of Res. 30/2019), IISEE copy | handbook (official commentary) | 2 |
| H2 | CIRSOC 104-2005 *Comentarios*, with worked Ejemplos 1–3 (INTI) | handbook (official commentary, worked examples) | 2 |
| P1 | CIRSOC 101-2005 (INTI, free) | official prior edition, counted 2 and only where the value did not change | 2 |
| P2 | CIRSOC 102-2005 (INTI, free) | as P1 | 2 |
| A1 | ASCE/SEI 7-16/7-22 public material as verified in `codes-audit/us-loads/AUDIT.md` (ICC *Demystifying Loads* Parts 1–2, IBC adoptions by Seattle and NYC, FEMA P-2082, SNI 1726) | official commentary / legal of the mother code | 2, only where the CIRSOC value is ASCE's value or a unit conversion within 1 % |
| U1 | UNCuyo, Facultad de Ingeniería, course sheet with a CIRSOC 104 flat-roof example (aulaabierta, id 92759; search-engine extract) | university | 2 |

A value is **OK** at weight ≥ 6 with O or L among the sources. Wiring rows that hold no code value are marked
**OK (n/a)**. **UNVERIFIED (low)**: every source found agrees, weight < 6 (most often the official text plus its
legal or faithful copy, 5). **UNVERIFIED (risky)**: it can change a design. **MISMATCH**: the official text says
otherwise, or a rule the text requires is missing in a way that changes a result.

---

## 1. AUDIT

### 1.1 Family wiring (`codes/families/`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| F1 | codes/families/cirsoc.ts:19–23 | Symbols → action categories | D, L, Lr, S, R, W, Wa, E, T, H, F (+ app symbols Cr, Tr, M, A, I) | 101 §2.2; 102 B.2 (Wa) | O1, O2 | — | OK (n/a) | 101 §2.2 also defines Ak, Di, Wi, Fa; the app maps A and I but no rule uses them (see C21). |
| F2 | cirsoc.ts:25–34 | Basis adapter: strength = §2.3.2, service = 102 B.4.2 | refs §2.3, §2.2, §2.3.2, §2.3.4 | 101 §2.3 | O1 | — | OK (n/a) | |
| F3 | cirsoc.ts:36–50 | Loads adapter; concentrated loads block automatic generation | sections Tabla 3.1, 4.1, §4.8, §4.3.2, §4.7.2, §4.3.3; blocker cites §4.4 | 101 §4.4 (1 kN roofs, 9 kN truss panel points, Tabla 4.1 Q) | O1 | — | OK (n/a) | Refusing is safe. |
| F4 | cirsoc.ts:55 (also components/pro/auto-loads-memory.ts:163) | Wind defaults | V = 45 m/s, exposure B, enclosed | 102 §1.5.1, Figs. 1.5-1A–D; §1.7 | O2 Fig. 1.5-1D (Buenos Aires RC II **55.1**, RC III–IV 59.1 m/s), L2, P2 (45.0 m/s is Buenos Aires in the **2005** 50-year map) | 7 | **MISMATCH** (outdated default) | 45 m/s is the 2005 value, meant for W × 1.6. The 2025 maps are strength level (W × 1.0, RC II ≈ 700 years per the commentary to §1.5.1). No risk-category input exists in the CIRSOC path. Exposure B is the least conservative of B/C/D (Kz at 10 m 0.71 vs 1.00 in C). |
| F5 | cirsoc.ts:58–61 | Snow adapter | CIRSOC 104-2005 | — | O3 | — | OK (n/a) | |
| F6 | cirsoc.ts:66 | Live load in the seismic mass | Tabla 3.3 f1 by occupancy probability | 103-I §3.6 | see S10 | — | OK (n/a) | |
| F7 | cirsoc.ts:67–84 | Vertical seismic action | Ev = (Ca/2)·γr·D, applied as ± on D's factor in every combination with E, Ca including Na | 103-I §3.5.2 [3.10], [3.18] | O4 (p. 31, rendered), F1, H1 C 3.5.2 | 7 | OK | Zone 4, SD, group B: Ev = 0.20 D, the same as ASCE's 0.2 SDS D for SDS = 2.5 Ca. |
| F8 | cirsoc.ts:85 | Seismic defaults | zone 4, SD, group B | — | — | — | OK (n/a) | The highest zone is conservative. |
| F9 | cirsoc.ts:88–91 | Thermal adapter | ref §2.3.4 | 101 §2.3.4 | O1 | — | OK (n/a) | |
| F10 | codes/families/occupancy-tables.ts:23–25 | Fallback table | CIRSOC 101 Tabla 4.1 | — | — | — | OK (n/a) | |
| F11 | codes/families/stacks.ts:11 | CIRSOC stack | 101-2025, 102-2025, 104-2005, 103-2018 | — | L3 (Res. 11/2026 puts 101/102-2025 in force from 22-01-2026), L4 (Res. 30/2019, 103-I 2018), L5 (Res. 247/2012, 104-2005) | — | OK (n/a) | The editions bound are the ones in force. |

### 1.2 Strength combinations (`rs/cirsoc101_combinations.rs`, adapter `codes/cirsoc101/combinations.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | rs/cirsoc101_combinations.rs:306 | Combination 1 | 1.4 D | 101 §2.3.2 (1) | O1, L1, A1 (US C5/C6, 7-16 text in NYC code) | 7 | OK | |
| C2 | rs:308–327 | Combination 2 | 1.2 D + 1.6 L + 0.5 (Lr, S or R) | §2.3.2 (2) | O1, L1, A1 (7-16 companion 0.5 S, US C6) | 7 | OK | 7-22 changed the snow companion to 0.3 S (strength-level snow). |
| C3 | rs:329–339 | Combination 3 | 1.2 D + 1.6 (Lr, S or R) + (fL·L or 0.5 W) | §2.3.2 (3) | O1, L1, A1 (US C7) | 7 | OK | |
| C4 | rs:341–362 | Combination 4 | 1.2 D + 1.0 W + fL·L + 0.5 (Lr, S or R) | §2.3.2 (4) | O1, L1, A1 (US C8) | 7 | OK | |
| C5 | rs:364–393 | Combination 5 | 1.2 D + 1.0 E + fL·L + 0.2 S | §2.3.2 (5) | O1, L1, A1 (US C10, 7-16 0.2 S) | 7 | OK | |
| C6 | rs:408–410 | Combination 6 | 0.9 D + 1.0 W | §2.3.2 (6) | O1, L1, A1 (US C9, 7-16 text) | 7 | OK | |
| C7 | rs:411–413 | Combination 7 | 0.9 D + 1.0 E | §2.3.2 (7) | O1, L1, A1 (US C11) | 7 | OK | |
| C8 | rs:169–178 | Exception 1 | fL = 0.5 when the governing Lo ≤ 5 kN/m², 1.0 with any garage or public-assembly area or unknown Lo | §2.3.2 Exc. 1 | O1, L1, O2 B.3.2 Exc. 1 (same body, counted 2) | 7 | OK | ASCE's threshold is 100 psf = 4.79 kN/m². |
| C9 | rs:197–199, 320–323, 355–358, 373–379 | Exception 2: snow companion in 2, 4, 5 is the flat-roof load pf | `snowBasis: flatRoof` | §2.3.2 Exc. 2 | O1, L1; **O2 B.3.2 Exc. 2 allows pf or ps** | 5 | UNVERIFIED (low) | The two CIRSOC texts differ; 101's (pf ≥ ps) is the conservative one. ASCE 7-10/16 allow pf or ps. |
| C10 | rs:205–215 | Fluids F | F with D's factor in 1–5 and 7, never in 6 | §2.3.2 | O1, L1 | 5 | UNVERIFIED (low) | 102 B.3.2 Exc. 3 says "1 and 2" of its own list, which are 101's 3 and 4: consistent. |
| C11 | rs:219–260 | Earth pressure H | 1.6 adding; 0.9 opposing and permanent; 0 otherwise; both cases when unknown | §2.3.2 | O1, L1, O2 B.3.2 Exc. 4 (2) | 7 | OK | |
| C12 | rs:414–421 | 0.9 D (+ H) with W and E absent | emitted as 6-noWE | §2.3.2 "cargas que no estén actuando" | O1 | — | OK (n/a) | Derived rule, conservative. |
| C13 | rs:423–461 | Companions not acting | every subset dropped; principal kept (dropped too when H is present) | §2.3.2, last paragraph | O1, L1, O2 B.3.2 (2) | 7 | OK | |
| C14 | rs:288–482 (no W with E) | W and E never together | rule | §2.3.2; 103-I §3.7.4 | O1, L1, O4 (2) | 7 | OK | |
| C15 | rs:364–406 | INPRES [3.16] companions | L at max(fL, f1); S at 0.2 (flat) and, in "5-seismic", at max(0.2, f2) | 103-I §3.7.1 [3.16] 1.2 D ± 1.0 E + f1 L + f2 S | O4 (p. 34 rendered), F1 | 5 | UNVERIFIED (low) | [3.16] with f1 < fL (dwellings 0.25 against 0.5) is never emitted; the set is conservative because the not-acting variants cover a beneficial L. |
| C16 | — (absent) | INPRES [3.19]/[3.20] Ω0 combinations | not generated | 103-I §3.7.1 (steel, overstrength-sensitive) | O4 | — | OK (n/a) | Gap; see COVERAGE. |
| C17 | rs:463–481 | Restraint T | T1 = 1.2 D + 1.2 T + 0.5 L; T2 = 1.2 D + 1.6 L + 1.0 T | §2.3.4 (factor ≥ 1.0, normative); C 2.3.4 prints both | O1, L1 | 5 | UNVERIFIED (low) | Both from the commentary column; ASCE 7-16 C2.3.5 prints the same pair (auditor's knowledge, not counted). |
| C18 | rs:180–188, 381 | Clause references | "2.3.2 Excepción 1/2", "inpres 3.7.1 [3.16]" | — | O1, O4 | — | OK (n/a) | |
| C19 | codes/cirsoc101/combinations.ts:57 | Symbols a combination names | D L Lr S R W Wa E F H T M A I | §2.2 | O1 | — | OK (n/a) | |
| C20 | combinations.ts:129–145 | Label formatting | one decimal unless more | — | — | — | OK (n/a) | |
| C21 | combinations.ts:53–56 | "M, A and I are in no rule of this code" | comment | 101 §2.3.3 (Di, Wi in 2, 4, 6) and §2.4.2 ([2.4.1] (0.9 or 1.2) D + Ak + 0.5 L + 0.2 S; [2.4.2] residual capacity) | O1, L1 | 5 | **MISMATCH** (documentation, gap) | The ice and extraordinary-event combinations exist in 101-2025 and are not generated. Users with ice (Patagonia, 104 hielo) or a robustness check get nothing and the comment says there is nothing to get. |

### 1.3 Service combinations (`codes/cirsoc101/service-combinations.ts`, `codes/cirsoc102/wind.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| SC1 | service-combinations.ts:56 | Wind service 3 | 0.6 D + 0.6 W | 102 B.4.2 (3) | O2, L2 | 5 | UNVERIFIED (low) | |
| SC2 | service-combinations.ts:57–61 | Wind service 4 | D + 0.75 L + 0.45 W + 0.75 (Lr, S or R) | 102 B.4.2 (4) | O2, L2 | 5 | UNVERIFIED (low) | Without L, D + 0.45 W + 0.75 roof load is emitted: consistent. |
| SC3 | service-combinations.ts:63–69 | Wind service 1 and 2 | D + Wa; D + 0.5 L + Wa | 102 B.4.2 (1), (2) | O2, L2, A1 (US C14: D + 0.5L + Wa) | 7 | OK | |
| SC4 | service-combinations.ts:47–50 | Characteristic gravity sets | D; D + L; D + (Lr, S or R); D + L + (…) | none (stated as no clause) | — | — | OK (n/a) | 101-2025 prints no service combinations; the app says so. |
| SC5 | codes/cirsoc102/wind.ts:326–329 | Service-wind speed factors | 500 y 1.23, 200 y 1.14, 100 y 1.07, 50 y 1.00, 25 y 0.93, 10 y 0.84, 5 y 0.78 | 102 Fig. C AB.4.2-1 (commentary) | O2, L2 | 5 | UNVERIFIED (low) | Same numbers as ASCE 7-05 Table C6-7 (auditor's knowledge, not counted). Relative to a 50-year speed: the dialog asks a separate `v50`, so the 2025 strength map is not fed into it. Correct. |

### 1.4 Dead loads (`codes/cirsoc101/dead-loads.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| D1 | dead-loads.ts:83–90 | Ceilings (8 rows) | 0.05 ×4, 0.10, 0.20, 0.50, 0.18 kN/m² | 101 Tabla 3.1 | O1, L1, P1 (2005 Tabla 3.1 same) | 7 | OK | |
| D2 | dead-loads.ts:93–113 | Roof coverings (21 rows) | 0.03 … 0.9 kN/m² as printed | Tabla 3.1 | O1, L1, P1 | 7 | OK | 2025 adds the (*) batten note to flamenco tile (0.7), which 2005 did not print; the code follows 2025. |
| D3 | dead-loads.ts:116–121 | Concretes (6 rows) | 23.5, 25, 25, 18, 36, 16 kN/m³ | Tabla 3.1 | O1, L1, P1 | 7 | OK | Ranges 8–20 and 5–12 kN/m³ left out (no single value). |
| D4 | dead-loads.ts:124–140 | Floors and screeds (17 rows) | 0.28 … 0.9 kN/m²; screeds 16, 18, 17, mortar tile 22 kN/m³ | Tabla 3.1 | O1, L1 | 5 | UNVERIFIED (low) | Wood blocks, glass tile and steel plate rows left out. |
| D5 | dead-loads.ts:143–146 | Partitions (4 rows) | 0.35, 0.55, 0.55, 0.65 kN/m² | Tabla 3.1 | O1, L1 | 5 | UNVERIFIED (low) | |
| D6 | dead-loads.ts:149–154 | Glazing (6 rows) | 0.05, 0.068, 0.09, 0.105, 0.072, 0.15 kN/m² | Tabla 3.1 | O1, L1 | 5 | UNVERIFIED (low) | Per-mm increments (0.025) and polycarbonates left out. |
| D7 | dead-loads.ts:161 | Batten deduction | 0.1 kN/m² on (*) rows | Tabla 3.1 note (*) | O1, L1, P1 | 7 | OK | |
| D8 | dead-loads.ts:223 | Partition exemption of §3.1.4 | Lo > 4 kN/m² | 101 §3.1.4 | O1, L1, P1 (2005 §3.1.5, 4 kN/m²) | 7 | OK | §4.3.2 uses 3.85; both are printed in 2025. |
| D9 | dead-loads.ts:262–310 | Partition check | dead + live allowance ≥ 0.75 | §3.1.4, §4.3.2 | O1 | — | OK (n/a) | Warning logic. |
| D10 | dead-loads.ts:76–78 | "No masonry wall: CIRSOC 101-2025 does not print one" | no masonry, brick, timber or mortar rows | Tabla 3.1 (cont.), PDF p. 68 | O1 (p. 68), L1 (same page) | 5 | **MISMATCH** | Page 68 prints bricks and blocks (e.g. solid clay brick 14 kN/m³), timber 6–13 kN/m³, masonry with plaster (solid clay 17, hollow load-bearing 12, non-load-bearing 10.5, concrete block 17 kN/m³), without plaster, and mortars 16–22 kN/m³. The Markdown conversion dropped the page. |

### 1.5 Imposed loads (`codes/cirsoc101/live-loads.ts`, `roof-live.ts`, profile)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| L1 | live-loads.ts:108 | Partition live load, minimum | 0.75 kN/m² | 101 §4.3.2 | O1, L1 | 5 | UNVERIFIED (low) | New in 2025 (2005 had none). ASCE 15 psf = 0.72. |
| L2 | live-loads.ts:111 | No partition load above | Lo > 3.85 kN/m² | §4.3.2 | O1, L1, A1 (80 psf = 3.83) | 7 | OK | |
| L3 | live-loads.ts:129–146 | Allowance below the minimum | used as asked, with a warning | §4.3.2 "deberá ser mayor o igual que 0,75 kN/m²" | O1, L1 | 5 | **MISMATCH** (unconservative) | A user typing 0.5 gets 0.5 kN/m² × 1.6. The ASCE twin `asce7Partition` raises to the minimum. |
| L4 | live-loads.ts:99–106; loads/load-plan.ts | Partition allowance not reduced | added unreduced | §4.7.1 reduces "Lo de la Tabla 4.1" | O1, L1 | 5 | UNVERIFIED (low) | Conservative reading. |
| L5 | live-loads.ts:157–167 | K_LL | 4, 4, 3, 2, 2, 2, 1 | Tabla 4.2 | O1 (p. 75 rendered, p. 76), L1, P1 (2005 Tabla 4.2), A1 (US L8) | 9 | OK | The Markdown loses the 4/3/2 cells of the column rows (wrapped cells); the PDF prints them. |
| L6 | live-loads.ts:170 | Reduction threshold | K_LL·At ≥ 37 m² | §4.7.2 | O1, L1, P1, A1 (400 ft² = 37.16) | 9 | OK | |
| L7 | live-loads.ts:287 | Eq. (4.1) | L = Lo (0.25 + 4.57/√(K_LL At)) | §4.7.2 | O1, L1, P1, A1 (US L5) | 9 | OK | |
| L8 | live-loads.ts:288–289 | Lower limits | 0.5 Lo (one floor), 0.4 Lo (two or more) | §4.7.2 | O1, L1, P1, A1 | 9 | OK | |
| L9 | live-loads.ts:268–276 | Heavy loads | Lo > 5 kN/m²: none, or 0.8 Lo for 2+ floors | §4.7.3 | O1, L1, P1 (2005 §4.8.2) | 7 | OK | ASCE: 100 psf = 4.79. |
| L10 | live-loads.ts:256–264 | Passenger garages | none, or 0.8 Lo for 2+ floors | §4.7.4 | O1, L1, P1 (§4.8.3) | 7 | OK | |
| L11 | live-loads.ts:237–240 | Public assembly | never reduced, any Lo | §4.7.5: not reduced when Lo ≤ 5 kN/m² | O1, L1, P1 (§4.8.4) | 7 | MISMATCH (conservative, minor) | Stage floors (7 kN/m²) could take §4.7.3's 20 % on 2+ floors. Same as the US audit's L9. |
| L12 | live-loads.ts:249–252 | One-way slabs | not reduced unless Lo > 5 | §4.7.6, first sentence | O1, L1, P1 (2005 §4.8.5) | 7 | OK | §4.7.6's At ≤ 1.5 L² cap matters only for Eq. (4.1), which is not reached. |
| L13 | live-loads.ts:231–234; profile `noReduction` | Table note (a) | rows flagged, no reduction | Tabla 4.1 note a) | O1, L1 | 5 | UNVERIFIED (low) | Archivos (7, no (a)) is stopped by §4.7.3 anyway. |
| L14 | profile rows `assembly` | Exception 1 / reduction flags | publicAssembly on assembly rows and public roofs; passengerGarage, truckGarage | §2.3.2 Exc. 1; §4.7.4–4.7.5 | O1 | — | OK (n/a) | Public roof terrace tagged as assembly: conservative. |
| R1 | roof-live.ts:34 | Heavy/light roof threshold | total weight > 0.5 kN/m² heavy | §4.8.1 | O1, L1 | 5 | UNVERIFIED (low) | New in 2025. |
| R2 | roof-live.ts:59 | Heavy roof Lr | 0.96 R1 R2, 0.58 ≤ Lr ≤ 0.96 | §4.8.1(a) (4.8.a) | O1, L1, P1 (2005 (4.2)), A1 (20 R1 R2, 12–20 psf; US R4) | 9 | OK | |
| R3 | roof-live.ts:56 | Heavy R1 | 1 (At < 20); 1.2 − 0.01076 At (20 ≤ At ≤ 60); 0.60 (> 60) m² | §4.8.1(a) | O1, L1, A1 (0.001/ft² = 0.01076/m², US R1) | 7 | OK | 2005 used 19/56 m² (P1), continuous at 0.6. 2025's 20/60 m² dips to 0.554 at 60 m²; the 0.58 floor on Lr masks it (0.96 × 0.554 = 0.53 → 0.58). |
| R4 | roof-live.ts:57–58 | Heavy R2 | F = 0.12 × slope %; 1 (F ≤ 4), 1.2 − 0.05 F, 0.6 (F ≥ 12) | §4.8.1(a) | O1, L1, P1, A1 (US R2–R3) | 9 | OK | Arches and domes (F = 32 rise/span) not handled. |
| R5 | roof-live.ts:64 | Light roof Lr | 0.45 R1 R2, 0.203 ≤ Lr ≤ 0.765 | §4.8.1(b) (4.8.b) | O1, L1 (and Tabla C 4.8.3 of the same text) | 5 | UNVERIFIED (low) | Argentine provision; no ASCE parent. |
| R6 | roof-live.ts:62 | Light R1 | 1; 1.125 − 0.00625 At; 0.75 (20/60 m²) | §4.8.1(b) | O1, L1 | 5 | UNVERIFIED (low) | Continuous at both ends. |
| R7 | roof-live.ts:63 | Light R2 | 1.70 (p < 3 %); 1.04 − 0.008 p (3–55 %); 0.60 (> 55 %) | §4.8.1(b) | O1, L1 (Tabla C 4.8.3: 1.70 at < 3 %, 1.016 at 3 %) | 5 | UNVERIFIED (low) | The step from 0.765 to 0.457 kN/m² at 3 % is printed, not a transcription error. Curved roofs (p = 200 f/L) not handled. |

**Tabla 4.1 rows (profile `cirsoc-101-2025.json`, lines 25–79).** Sources for every row: O1 (3) and L1 (2); P1
(2) where the 2005 Tabla 4.1 prints the same value. Uniform q in kN/m², concentrated Q in kN.

| # | profile line | Row | q / Q | P1 2005 | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|
| T1 | 25 | archivos | 7 | 7 | 7 | OK | (*) real loads recommended |
| T2 | 26 | reunion_asientos_fijos | 3 (a) | 3 | 7 | OK | |
| T3 | 27 | reunion_vestibulos | 5 (a) | 5 | 7 | OK | |
| T4 | 28 | reunion_asientos_moviles | 5 (a) | 5 | 7 | OK | |
| T5 | 29 | reunion_plataformas | 5 (a) | 5 | 7 | OK | |
| T6 | 30 | reunion_escenarios | 7 (a) | 7 | 7 | OK | |
| T7 | 31 | reunion_proyeccion | 5 (a) | 5 | 7 | OK | |
| T8 | 32 | reunion_otras | 5 | not found in 2005 | 5 | UNVERIFIED (low) | |
| T9 | 33 | azotea_publica | 5 | 5 | 7 | OK | |
| T10 | 34 | azotea_privada | 3 | 3 | 7 | OK | |
| T11 | 35 | azotea_inaccesible | 1 | 1 | 7 | OK | |
| T12 | 36 | balcon_vivienda | 5 | 5 | 7 | OK | |
| T13 | 37 | balcon_casa_pequena (1–2 families, ≤ 10 m²) | 3 | 3 | 7 | OK | |
| T14 | 38 | balcon_otros | see §4.11 | art. 4.11 | 7 | OK | |
| T15 | 39 | bano_vivienda | 2 | 2 | 7 | OK | |
| T16 | 40 | bano_otros | 3 | 3 | 7 | OK | |
| T17 | 41 | biblioteca_lectura | 3 / 4.5 | 3 / 4.5 | 7 | OK | |
| T18 | 42 | biblioteca_deposito | 7 (a, h) / 4.5 | 7 / 4.5 | 7 | OK | |
| T19 | 43 | biblioteca_pasillos_sup | 4 / 4.5 | 4 / 4.5 | 7 | OK | |
| T20 | 44 | biblioteca_pasillos_pb | 5 / 4.5 | 5 / 4.5 | 7 | OK | |
| T21 | 45 | cielorraso_liviano | 1 | 1 | 7 | OK | |
| T22 | 46 | cielorraso_ocasional | 0.5 | 0.5 | 7 | OK | |
| T23 | 47 | cielorraso_mantenimiento | — / 1 | — / 1 | 7 | OK | |
| T24 | 48 | cocina_vivienda | 2 | 2 | 7 | OK | |
| T25 | 49 | cocina_otros | 4 | 4 | 7 | OK | |
| T26 | 50 | comercio_minorista_pb | 5 / 4.5 | 5 / 4.5 | 7 | OK | |
| T27 | 51 | comercio_minorista_sup | 4 / 4.5 | 4 / 4.5 | 7 | OK | |
| T28 | 52 | comercio_mayorista | 6 (a) / 4.5 | 6 / 4.5 | 7 | OK | |
| T29 | 53 | cuarto_maquinas | 7.5 | 7.5 | 7 | OK | |
| T30 | 54 | cubierta_usual | 1 | (2005 sends roofs to art. 4.9) | 5 | UNVERIFIED (low) | Coexists with §4.8.1's Lr; ASCE 20 psf = 0.96. |
| T31 | 55 | cubierta_jardin | 5 | 5 (2005 §4.9.2) | 7 | OK | |
| T32 | 56 | cubierta_toldos | 0.25, not reducible | — | 5 | UNVERIFIED (low) | ASCE 5 psf = 0.24. |
| T33 | 57 | cubierta_cerramiento | 0.25 / 1.0, not reducible | — | 5 | UNVERIFIED (low) | ASCE 5 psf + 200 lb. |
| T34 | 58 | cubierta_otras | 1 | — | 5 | UNVERIFIED (low) | |
| T35 | 59 | deposito_liviano | 6 (a) | 6 | 7 | OK | |
| T36 | 60 | deposito_pesado | 12 (a), see §4.13 | 12 | 7 | OK | |
| T37 | 61 | escalera_privada | 2 (j) | 2 | 7 | OK | |
| T38 | 62 | escalera_otros | 5 (j, r) | 5 | 7 | OK | |
| T39 | 63 | escotillas | — / 1 | — / 1 | 7 | OK | |
| T40 | 64 | escuela_aulas | 3 / 4.5 | 3 / 4.5 | 7 | OK | ASCE 40 psf = 1.92: CIRSOC is 56 % higher. |
| T41 | 65 | escuela_pasillos_sup | 4 / 4.5 | 4 / 4.5 | 7 | OK | |
| T42 | 66 | escuela_pasillos_pb | 5 / 4.5 | 5 / 4.5 | 7 | OK | |
| T43 | 67 | entrepiso_liviano | — / 1 | — / 1 | 7 | OK | |
| T44 | 68 | garaje_autos | 2 (a, b, c), concentrated per §4.10.1 | **2.5** | 5 | UNVERIFIED (low) | 2025 prints 2 in Tabla 4.1 and §4.10.1; the profile's note is right. |
| T45 | 69 | garaje_camiones | see §4.10.3 | art. 4.10.3 | 7 | OK | |
| T46 | 70 | hospital_habitaciones | 2 / 4.5 | 2 / 4.5 | 7 | OK | |
| T47 | 71 | hospital_quirofanos | 3 / 4.5 | 3 / 4.5 | 7 | OK | |
| T48 | 72 | hospital_corredores | 4 / 4.5 | 4 / 4.5 | 7 | OK | |
| T49 | 73 | oficina | 2.5 / 9 | 2.5 / 9 | 7 | OK | |
| T50 | 74 | oficina_corredores_sup | 4 / 9 | 4 / 9 | 7 | OK | |
| T51 | 75 | oficina_corredores_pb | 5 / 9 | 5 / 9 | 7 | OK | |
| T52 | 76 | vivienda | 2 (**) | 2 | 7 | OK | |
| T53 | 77 | vivienda_dormitorio | 2 | 2 (note (4): bedrooms are "all other areas") | 7 | OK | 1.50 is printed only for habitable attics and sleeping areas under a roof. |
| T54 | 78 | fabrica_liviana | 6 (a) / 9, "see 4.12.1" | 6 / 9 | 7 | OK | Tabla 4.1 itself says "Ver art. 4.13" (forklifts); 4.12.1 is the factories article. |
| T55 | 79 | fabrica_pesada | 12 (a) / 14, "see 4.12.1" | 12 / 14 | 7 | OK | As T54. |

### 1.6 Wind (`codes/cirsoc102/`, and the load plan where it applies a CIRSOC rule)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| W1 | wind.ts:75–77 | α and zg | B 7.5/1000 m; C 9.8/750; D 11.5/590 | 102 Tabla 1.9-1 | O2, L2, A1 (US W1) | 7 | OK | 2005: 7.0/366, 9.5/274, 11.5/213 (P2). |
| W2 | wind.ts:75–77 | b̂, c, ℓ, ε̄, zmin | B 0.84/0.30/98/1/3.0/9.2; C 1.00/0.20/152/1/5.0/4.6; D 1.09/0.15/198/1/8.0/2.1 | Tabla 1.9-1 | O2, L2, P2 (same except D b̂ 1.07 in 2005) | 7 | OK | D b̂ 1.09 rests on O2 + L2 (5). |
| W3 | wind.ts:75–77 | α̂, ᾱ, b̄ | B 1/7.5, 1/4.5, 0.47; C 1/9.8, 1/6.4, 0.66; D 1/11.5, 1/8.0, 0.78 | Tabla 1.9-1 | O2, L2 | 5 | UNVERIFIED (low) | Changed from 2005 (B 1/7, 1/4.0, 0.45). |
| W4 | wind.ts:97–106 | Kz | 2.41 (z/zg)^(2/α), z < 5 m at 5 m, 2.41 above zg up to 1000 m | §1.13.1, Tabla 1.13-1 note 1 | O2, L2, A1 (2.41 form, US W3) | 7 | OK | ASCE's floor is 15 ft = 4.57 m. Reproduces Tabla 1.13-1 to ±0.005. |
| W5 | wind.ts:410–415 | qz | 0.613 Kz Kzt Kd Ke V² (N/m², m/s) | §1.13.2 (1.13-1) | O2, L2, P2 (0.613 constant) | 7 | OK | 7-22 moved Kd out of qz; CIRSOC keeps it in. Numerically equal for MWFRS. |
| W6 | wind.ts:109–111 | Ke | e^(−0.000119 z), Ke = 1 permitted | §1.12, Tabla 1.12-1 note 2 | O2, L2, A1 (US W8) | 7 | OK | |
| W7 | wind.ts:121–132 | Kd, buildings, arched roofs, signs, lattice, square and hexagonal chimneys, towers | 0.85, 0.85, 0.85, 0.85, 0.90, 0.95, 0.85/0.95 | Tabla 1.6-1 | O2, L2, P2 | 7 | OK | |
| W8 | wind.ts:126–127 | Kd, round and octagonal | 1.00 | Tabla 1.6-1 | O2, L2 | 5 | UNVERIFIED (low) | Note permits 0.95 for some round/octagonal structures; 1.00 is conservative. 2005 had 0.95 for round. |
| W9 | wind.ts:144–151 | (GCpi) | open 0; partially open ±0.18; partially enclosed ±0.55; enclosed ±0.18 | Tabla 1.11-1 | O2, L2, P2 (enclosed, partially enclosed, open) | 7 | OK | |
| W10 | wind.ts:165–178 | Enclosure classes | open A0 ≥ 0.8 Ag each wall; partially enclosed A0 > 1.10 A0i, A0 > min(0.4 m², 0.01 Ag), A0i/Agi ≤ 0.20; enclosed A0 ≤ min(0.01 Ag, 0.4 m²) | §1.2, Tabla 1.11-1 | O2, L2 | 5 | UNVERIFIED (low) | ASCE uses 4 ft² = 0.37 m². |
| W11 | wind.ts:183–203 | Wall Cp | 0.8 (qz); −0.5/−0.3/−0.2 by L/B, linear; −0.7 | Fig. 2.4-1 | O2, L2, P2 | 7 | OK | |
| W12 | wind.ts:219–234, 269–300 | Roof Cp, wind normal to ridge, θ ≥ 10° | grid as printed incl. 0.0* and 0.01θ | Fig. 2.4-1 | O2 (p. 104 text read), L2 | 5 | UNVERIFIED (low) | Equal to ASCE 7 Fig. 27.3-1 (auditor's knowledge, not counted). |
| W13 | wind.ts:315–319 | Roof Cp by distance (θ < 10° and parallel) | −0.9/−0.9/−0.5/−0.3 (h/L ≤ 0.5); −1.3/−0.7 (≥ 1.0); with −0.18 | Fig. 2.4-1 | O2, L2 | 5 | UNVERIFIED (low) | −1.3 area reduction (1.0/0.9/0.8 at 10/25/100 m²) not applied: conservative. For θ ≤ 10°, h is the eave height (Fig. 2.4-1 notation); the plan uses the top level (see W30). |
| W14 | wind.ts:270–272 | θ > 80° | Cp = 0.8 | Fig. 2.4-1 note | O2, L2 | 5 | UNVERIFIED (low) | |
| W15 | wind.ts:405; gust.ts:141 | G rigid | 0.85 | §1.9.4 | O2, L2, P2 | 7 | OK | |
| W16 | gust.ts:42–64, 132 | G calculated | 0.925 (1 + 1.7 gQ Iz̄ Q)/(1 + 1.7 gv Iz̄); gQ = gv = 3.4; z̄ = 0.6 h ≥ zmin; Iz̄, Lz̄, Q | §1.9.4 (1.9-6)–(1.9-9) | O2, L2, P2 | 7 | OK | |
| W17 | gust.ts:81–92, 149 | Gf flexible | (1.9-10)–(1.9-16): Rn, ηh = 4.6 n h/V̄, ηB 4.6, ηL 15.4, R² = Rn Rh RB (0.53 + 0.47 RL)/β, gR | §1.9.5 | O2, L2, P2 | 7 | OK | |
| W18 | gust.ts:167–174 | Approximate frequency | 8.58/h^0.8; 14.93/h^0.9; 22.86/h; only h < 90 m and h < 4 Lef | §1.9.2.1, §1.9.3 | O2, L2 | 5 | UNVERIFIED (low) | SI form of ASCE 7-22 §26.11.3 (auditor's conversion, not counted). |
| W19 | gust.ts:176–183 | Flexible-building eccentricity | Eq. (2.4-5) | §2.4.6 | O2, L2 | 5 | UNVERIFIED (low) | |
| W20 | gust.ts:186–194 | Aeroelastic triggers | warnings only (commentary C 1.1.2) | — | O2 | — | OK (n/a) | |
| W21 | wind.ts:477–508 | Design pressure | p = q G Cp − qi (GCpi), q = qz windward, qh elsewhere; qi = qh | §2.4.1 (2.4-1) | O2, L2, P2 | 7 | OK | qi = qh for positive internal pressure is the permitted conservative option. |
| W22 | wind.ts:518, 531–544 | Minimum MWFRS load values | 0.75 kN/m² walls, 0.40 roof (projected) | §2.1.5 | O2, L2 | 5 | UNVERIFIED (low) | 2005: 0.50 (P2). ASCE 16/8 psf = 0.766/0.383. |
| W23 | loads/load-plan-wind.ts:211–221 | Minimum load as applied | 0.75 kN/m² over the projection from the base to h; no 0.40 band from eave to ridge | §2.1.5 (walls and roof together) | O2, L2 | 5 | MISMATCH (minor) | For a gable roof the roof band carries 0.75 to mid-height instead of 0.40 to the ridge: about 6 % low on that band. Same gap as the US audit's W7. |
| W24 | other-structures.ts:169 | Minimum, other structures | 0.8 kN/m² × Af | §4.8 | O2, L2 | 5 | UNVERIFIED (low) | |
| W25 | cladding.ts:83–87 | C&C walls (Fig. 5.3-1) | zone 4 +1.0→0.7, −1.1→−0.8; zone 5 −1.4→−0.8, 1 to 50 m², log-linear | §5.3, Tabla C 5.3-1 | O2, L2 | 5 | UNVERIFIED (low) | Read from the commentary equations, which reproduce the normative figure. |
| W26 | cladding.ts:89–115 | C&C roofs, gable and hip (Figs. 5.3-2A–G) | as Tablas C 5.3-2 to C 5.3-8 | §5.3 | O2, L2 | 5 | UNVERIFIED (low) | Spot-checked C 5.3-1 and C 5.3-2 against the text. |
| W27 | cladding.ts:117–140 | C&C monoslope, sawtooth, h > 20 m (Figs. 5.3-5A/B, 5.3-6, 5.4-1) | read from the figure images | §5.3, §5.4 | O2 (figures) | 3 | UNVERIFIED (low) | No equation in the text; not re-read by the auditor. |
| W28 | cladding.ts:198–223 | C&C rules | minimum 0.80 kN/m² either way; walls × 0.9 when θ ≤ 10°; a = min(0.1 d, 0.4 h) ≥ max(0.04 d, 1 m), ≤ 0.8 h when θ ≤ 7° and d > 90 m; Part 1 h ≤ 20 m (or h < 30 m and h ≤ d); Part 2 a ≥ 1 m | §5.2.2, Figs. 5.3-1, 5.4-1 | O2, L2 | 5 | UNVERIFIED (low) | ASCE: 16 psf = 0.77, a ≥ 3 ft = 0.9 m, Part 1 h ≤ 60 ft = 18.3 m. |
| W29 | other-structures.ts:38–100, 105–169 | Free roofs CN, signs Cf, open signs, towers, chimneys | grids as printed (Figs. 2.4-4 to 2.4-7, 4.4-1, 4.5-1 to 4.5-3) | §2.4.3, §4.4–4.5 | O2, L2 | 5 | UNVERIFIED (low) | Equal to ASCE 7 Figs. 27.3-4…7, 29.3-1, 29.4-1…3 (auditor's knowledge, not counted). The monoslope γ = 0°/180° orientation is an interpretation, argued in the file header. |
| W30 | loads/load-plan-wind.ts (h = highest level) | Height h | top level | §2.4.1, Fig. 2.4-1 (h mean roof height; eave height for θ ≤ 10°) | O2 | 3 | UNVERIFIED (risky, minor) | Same as the US audit's W15. |
| W31 | wind.ts:426–437 | Flexible without frequency, open buildings, h > 1000 m | refused | §2.1.3, §2.4.3 | O2 | — | OK (n/a) | |

### 1.7 Snow (`codes/cirsoc104/`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| N1 | snow.ts:142 | Flat-roof snow | pf = 0.7 Ce Ct I pg | 104 Cap. 3 (1) | O3, H2 (Ej. 1–3), U1 | 7 | OK | |
| N2 | snow.ts:143–145 | Low-slope minimum | I·pg (pg ≤ 1), I·1 kN/m² (pg > 1) | §3.4 | O3, H2 (Ej. 3: 0.8 = I·pg), U1 (0.30 governs over 0.189) | 7 | OK | |
| N3 | snow.ts:81–83 | Low-slope roofs | mono < 15°; gable/hip ≤ 21/W + 0.5 | §3.4 | O3, H2 (Ej. 1: 2.8°) | 5 | UNVERIFIED (low) | Curved roofs (< 10°) not handled. |
| N4 | snow.ts:43–49 | Ce, Tabla 2 (15 cells) | A –/1.1/1.3; B 0.9/1.0/1.2; C 0.9/1.0/1.1; D 0.8/0.9/1.0; treeline 0.7/0.8/– | Tabla 2 | O3, H2 (C 1.0 and 0.9), U1 (B 0.9), A1 (7-22 B/C/D rows identical, US SN8) | 9 | OK | N/A cells refused (snow.ts:136–141). |
| N5 | snow.ts:54–56 | Ct, Tabla 3 | 1.0, 1.1, 1.2, 0.85 | Tabla 3 | O3, H2 (1.0, 1.2), U1 (1.0) | 7 | OK | |
| N6 | snow.ts:61–63 | I, Tabla 4 | 0.8, 1.0, 1.1, 1.2 | Tabla 4 | O3, H2 (1.1, 0.8, 1.0), U1 (1.0) | 7 | OK | |
| N7 | snow.ts:86–91 | Cs, Figura 2 | 1 up to 5°/30° (Ct ≤ 1.0), 10°/37.5° (1.1), 15°/45° (1.2), linear to 0 at 70° | Cap. 4, Fig. 2 | O3 (figure), H2 (Ej. 1: 0.91 at 34° → code 0.90; Ej. 2: 0.72 at 41° → 0.725), A1 (same start angles, US SN6) | 7 | OK | Differences are graph-reading precision. |
| N8 | snow.ts:94 | Snow density | γ = 0.426 pg + 2.2 ≤ 4.70 kN/m³ | §7.1 (4) | O3, H2 (Ej. 3: 2.63) | 5 | UNVERIFIED (low) | = ASCE 0.13 pg + 14 ≤ 30 pcf converted (auditor's conversion). |
| N9 | snow.ts:97–101 | β | 1 (pg ≤ 1); 1.5 − 0.5 pg; 0.5 (pg ≥ 2) | §6.1 (3) | O3, H2 (Ej. 1: 0.9 at 1.2) | 5 | UNVERIFIED (low) | |
| N10 | snow.ts:161–162 | Unbalanced, W ≤ 6 m | leeward 1.5 ps/Ce; windward 0 | §6.1 | O3 | 3 | UNVERIFIED (low) | |
| N11 | snow.ts:163 | Unbalanced, W > 6 m | leeward 1.2 (1 + β/2) ps/Ce; windward 0.3 ps | §6.1 | O3, H2 (Ej. 1: 1.32 and 0.23 kN/m², reproduced) | 5 | UNVERIFIED (low) | |
| N12 | snow.ts:159 | Unbalanced needed | 21/W + 0.5 ≤ θ ≤ 70° | §6.1 | O3, H2 | 5 | UNVERIFIED (low) | |
| N13 | snow.ts:149–154 | Rain on snow | 0.25 kN/m² where 0 < pg ≤ 1 and slope < 2.4°, less the §3.4 excess, ≤ 0.25 | Cap. 10 | O3; H2 Ej. 3 says it is not needed at pg = 1.0 | 3 | UNVERIFIED (low) | The example contradicts the normative "≤ 1"; the code follows the normative text (official rules). |
| N14 | ground-snow.ts:38–237 | Ground snow, Tablas 1.1–1.15 | 166 rows + 2 heading values (Uspallata 0.80, Villa Reynolds 0.45) | Cap. 2, Tablas 1.x | O3 (all 166 rows re-checked by script: locality, altitude, pg, (*) flag), H2 (El Calafate 1.2, Bariloche 2.0, Ushuaia 1.0) | 5 | UNVERIFIED (low) | No transcription error found. |
| N15 | drift.ts:52–67, 82–88 | Figura 9, hd | table read from vector paths, log-linear in lu | §7.1, Fig. 9 | O3 (figure), H2 (Ej. 3: 0.91 m at lu 30.5, 1.21 at 52; code 0.93 and 1.19) | 5 | UNVERIFIED (low) | ASCE 7-02 formula gives 0.98 and 1.26 m (auditor's computation): the printed curves run about 5 % below it, and the code follows the printed curves. |
| N16 | drift.ts:116–121, 128, 145 | Drift shape | none if hc/hb < 0.2; w = 4 hd and height hd if hd ≤ hc, else w = 4 hd²/hc and height hc; w ≤ 8 hc; truncated at the edge; pd = height·γ | §7.1 | O3, H2 (Ej. 3: w = 4 hd, pd = hd γ) | 5 | UNVERIFIED (low) | |
| N17 | drift.ts:140–142 | Windward drift | 0.75 hd with the lower roof's length; larger of the two | §7.1 | O3, H2 (Ej. 3) | 5 | UNVERIFIED (low) | |
| N18 | drift.ts:144–148 | Adjacent structure | factor (6 − s)/6; none for s ≥ 6 m | §7.2 | O3 | 3 | UNVERIFIED (low) | |
| N19 | drift.ts:157–167 | Parapets and projections | 0.75 hd, lu upwind | Cap. 8 | O3 | 3 | UNVERIFIED (low) | Exemption for sides < 4.5 m not applied: conservative. |
| N20 | drift.ts:170–174 | Sliding snow | 0.4 pf W per m over 4.5 m; smooth > 2 %, others > 16 % | Cap. 9 | O3 | 3 | UNVERIFIED (low) | |
| N21 | loads/load-plan-snow.ts:30–32 | Roof retains snow (for f2) | Cs ≥ 1 on some surface | 103-I Tabla 3.3 | O4 | — | OK (n/a) | Interpretation of "no permitan la evacuación de la nieve". |

### 1.8 Seismic (`rs/cirsoc103_seismic.rs`, adapters `codes/cirsoc103/`, `loads/seismic-cases.ts`)

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| S1 | rs/cirsoc103_seismic.rs:131–141 | Elastic spectrum | Ca (1 + 1.5 T/T1); 2.5 Ca; Cv/T; Cv T3/T² | 103-I §3.5.1 [3.1]–[3.4] | O4 (p. 31 rendered), F1, H1 (C 3.5: plateau 2.5, T3 branch) | 7 | OK | |
| S2 | rs:45–52 | Tabla 3.1, Ca and Cv (24 cells) | type 1: 0.37Na/0.51Nv, 0.29Na/0.39Nv, 0.18/0.25, 0.09/0.13; type 2: 0.40Na/0.59Nv, 0.32Na/0.47Nv, 0.22/0.32, 0.12/0.18; type 3: 0.36Na/0.90Nv, 0.35Na/0.74Nv, 0.30/0.50, 0.19/0.26 (zones 4, 3, 2, 1) | Tabla 3.1 | O4 (p. 32 rendered), F1 (p. 32 rendered) | 5 | UNVERIFIED (low) | Both prints agree cell by cell; no third public source found. |
| S3 | rs:35–37 | as by zone | 0.08, 0.15, 0.25, 0.35 | Tabla 3.1 headings | O4, F1 | 5 | UNVERIFIED (low) | |
| S4 | rs:40–42 | T3 by zone | 3, 5, 8, 13 s | Tabla 3.2 | O4, F1 | 5 | UNVERIFIED (low) | |
| S5 | rs:111–112 | T2, T1 | T2 = Cv/(2.5 Ca); T1 = 0.2 T2 | [3.13], [3.14] | O4, F1, A1 (Ts = SD1/SDS, T0 = 0.2 Ts) | 7 | OK | |
| S6 | rs:55–56, 103–108; codes/cirsoc103/spectrum.ts:100–109 | Na, Nv | zones 3–4 only; floors 1.0 and 1.2, user may raise | [3.11], [3.12] | O4 and F1 print **Na = 1, Nv = 1.2** (equality); H1 C 3.5: constant values after UBC-97, provinces may set others after fault studies | 7 | **MISMATCH** (wording, low) | The values used are right. The code says the table prints "Na ≥ 1" and "Nv ≥ 1,2"; it prints "=". Allowing larger values is supported by the commentary only. |
| S7 | rs:25–33 | Site → spectral type | SA–SC 1, SD 2, SE 3, SF refused | Tabla 2.2, §2.3.2 | O4, F1, H1 (C 2.3) | 7 | OK | |
| S8 | rs:96–98 | Zone 0 | refused | §2.5.2 | O4 | — | OK (n/a) | Safe; Ao in zone 0 and the 1.5 % W rule are not offered (COVERAGE). |
| S9 | rs:249–257; spectrum.ts:89–90 | γr | Ao 1.5, A 1.3, B 1.0, C 0.8 | §2.4.1–2.4.4 | O4, F1 | 5 | UNVERIFIED (low) | |
| S10 | rs:164–175; spectrum.ts:237–245 | f1, Tabla 3.3 | 0, 0.25, 0.50, 0.75, 1.00, other 0.20; garages (*) need analysis | Tabla 3.3 | O4 (today's PDF, text layer), F1 | 5 | UNVERIFIED (low) | The row "local verification, 1.00" is not offered. |
| S11 | rs:177–181 | f2 | 0.70 (flat or retaining roofs), 0.20 | Tabla 3.3 | O4, F1 | 5 | UNVERIFIED (low) | |
| S12 | rs:177–181 | Seismic weight | Wi = Di + f1 Li + f2 Si | §3.6 [3.15] | O4, F1, H1 (C 3.6) | 7 | OK | |
| S13 | codes/cirsoc103/behaviour.ts:71–77 | Tabla 5.1, RC rows 1–7 | row 1 formula (R = (3 + A/5) z, 5z ≤ R ≤ 7, Cd = R, Ω0 2.5); 7/5.5/3; 6/5/2.5; 4/4/2.5; 6/4/2.5; 2.5/2.5/1.5; 3.5/3.5/2.5 | Tabla 5.1 | O4, F1 | 5 | UNVERIFIED (low) | Row 1 has no R: the plan refuses (load-plan-seismic.ts:84–87). |
| S14 | behaviour.ts:80–93 | Tabla 5.1, masonry rows 8–17 | 3/2.3/2.5, 3.5/2.5/2.5, 4/3/2.5, 1.5/2/2; 2/2.3/2.5, 2.5/2.5/2.5, 3/3/2.5; 2.5/2.3/2.5, 3/2.5/2.5, 3.5/3/2.5 | Tabla 5.1 | O4, F1 | 5 | UNVERIFIED (low) | |
| S15 | behaviour.ts:96–114 | Tabla 5.1, steel rows 18–30 | 7/5.5/3, 4.5/4/3, 3/3/3, 6/5.5/3; 5/5.5/2, 3/3/2, 7/4/2; 6/5.5/2.5, 4/4/2.5, 7/4/2.5; 5/5/2.5, 3.5/3/2.5, 2.5/2.5/1.5 | Tabla 5.1 | O4, F1 | 5 | UNVERIFIED (low) | |
| S16 | behaviour.ts:117–124 | Tabla 5.1, timber and pinned rows 31–36 | 4/3/3, 3/3/2.5, 3/3/2.5, 2.5/2.5/2.5; 5/4/2.5, 4/5/2.5 | Tabla 5.1 | O4, F1 | 5 | UNVERIFIED (low) | |
| S17 | behaviour.ts:139–142 | Mixed systems | minimum R of the direction | §5.1.1 a) | O4 | — | OK (n/a) | Option a) of three. |
| S18 | behaviour.ts:38 | Elastic design | R = 1.5 | §5.1.2 [5.1] | O4, F1 | 5 | UNVERIFIED (low) | |
| S19 | rs:275–281 | Design coefficient | C = 2.5 Ca γr/R (T ≤ T2), Sa γr/R (T > T2) | §6.2.2 [6.3], [6.4] | O4 (p. 67 rendered), F1, A1 (Cs = SDS/(R/Ie) form) | 7 | OK | |
| S20 | rs:282–287 | Floor, zones 3–4 | C ≥ 0.8 as Nv/R (no γr) | [6.5] | O4 (p. 67 rendered), F1 | 5 | UNVERIFIED (low) | The rendered page confirms no γr. |
| S21 | rs:288–293 | Floor, zones 0–2 | C ≥ 0.11 Ca γr | [6.6] | O4, F1, A1 (0.044 SDS Ie ≡ 0.11 Ca for SDS = 2.5 Ca) | 7 | OK | |
| S22 | rs:201–216 | Cu, Tabla 6.1 | 1.70 (as ≤ 0.08), 1.60, 1.45, 1.40 (≥ 0.35), linear | Tabla 6.1 | O4, F1 | 5 | UNVERIFIED (low) | |
| S23 | rs:185–193; static-method.ts:63–69 | Cr, x, Tabla 6.2 | 0.0724/0.80, 0.0466/0.90, 0.0731/0.75, 0.0488/0.75 | Tabla 6.2 | O4, F1, A1 (US SE19, same SI values) | 7 | OK | |
| S24 | rs:196–199, 234–247 | Period | Ta = Cr H^x; computed T capped at Cu Ta | [6.7], [6.8] | O4, F1, A1 (§12.8.2) | 7 | OK | |
| S25 | rs:316–343 | Distribution | Fk = Wk hk V0/Σ Wh; when uncapped T > 2 T2: 0.9 of it and + 0.1 V0 at the top mass | §6.2.4.1 [6.11]–[6.13] | O4, F1 | 5 | UNVERIFIED (low) | [6.11] alone = ASCE k = 1. |
| S26 | rs:358–390 | Static method allowed | ≤ 3 levels or < 9 m always; otherwise Tabla 2.5 heights 12/30/45 m (zones 3–4) and 16/45/60 (0–2) for Ao/A/B; T > 3 T2 → dynamic | §2.7.2, Tabla 2.5, §2.7.3 | O4, F1 | 5 | UNVERIFIED (low) | Group C taken as B, announced. |
| S27 | rs:380–384; static-method.ts:228 | Regularity in the static-method check | one "plan" value: irregular blocks; medium blocks Ao | Tabla 2.5 columns (plan lines 1a–4b and **height lines 1a–5b**), Tablas 2.3, 2.4 | O4 | 3 | UNVERIFIED (risky) | Height irregularity (soft storey 5b, stiffness 1b/1c, mass 2, geometry 3) is never asked. A zone-4 building with a soft storey passes if the user calls its plan regular. |
| S28 | loads/seismic-cases.ts:6 | Accidental eccentricity | 0 (low torsional irregularity), 5 %, 10 % | §6.2.4.2, Tabla 6.3 | O4, F1 | 5 | UNVERIFIED (low) | Zero for regular buildings is INPRES's, not a slip. |
| S29 | loads/seismic-cases.ts:146–147 | Directions | X, Y and an optional 45° case | §3.2 | O4 | — | OK (n/a) | |
| S30 | rs:3, 195, 274; codes/cirsoc103/static-method.ts:25 | Equation and clause numbers in comments | "[6.5] Ta", floors "[6.6]/[6.7]", "[6.3]–[6.7]"; "rotational masses of §6.4" | Ta is [6.8]; floors [6.5]/[6.6]; rotational masses §6.6 (§6.4 is drift) | O4 | 3 | MISMATCH (comments only) | User-facing refs in `static-method.ts:41–48` are right. |
| S31 | rs:144–161 | Spectrum sampling | corners, 0.01 s to 2 s, 0.05 s after | — | — | — | OK (n/a) | |

### 1.9 Registry and documentation of the family

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| G1 | codes/regulation.ts:119–123, 134–138 | CIRSOC 101-2005 and 102-2005 | `textAvailable: false` ("text not supplied") | — | INTI page "Reglamentos": 101-2005 Reglamento and Comentarios, 102-2005 Reglamento, Comentarios and Guía de uso, all free | — | MISMATCH (status) | The auditor downloaded both (P1, P2). |
| G2 | regulation.ts:140–146 | CIRSOC 104-2005 legal status | `inForce: null` ("no instrument held") | — | L5: Res. 247/2012 (BO 04-07-2012) puts 101, 102 and 104 (2005) in force from 01-01-2013 | — | MISMATCH (status, low) | 104-2005 is still the snow code in force; Res. 11/2026 replaced only 101, 102, 200, 201. |
| G3 | regulation.ts:179–183 | INPRES-CIRSOC 103 Parte I legal status | `inForce: null` | — | L4: RESOL-2019-30-APN-SPTYCOP#MI (25-06-2019, BO 28-06-2019) puts Parte I, its Comentarios, Parte III and Parte V (Julio 2018) in force | — | MISMATCH (status, low) | |
| G4 | docs/codes/CIRSOC/SOURCES.md (103-I row) | 103-I file digest | `49fe6c5b…` | — | INTI serves `647401a3…` today | — | UNVERIFIED (low) | Re-typeset equations on pp. 49–50; values checked equal. |
| G5 | md/cirsoc-101-2025/capitulo-3-cargas-permanentes.md | Conversion | PDF pp. 68, 73, 75 missing | — | O1 | — | MISMATCH (documentation) | Root cause of D10. |

---

## 2. FINDINGS

Ordered by severity. "Correct value" always cites the official text first.

**1. Wind defaults and no risk category (F4).** `codes/families/cirsoc.ts:55`, `components/pro/auto-loads-memory.ts:163`.
- What the code does: V = 45 m/s and exposure B pre-filled; the CIRSOC wind dialog asks for no risk category.
- Correct: CIRSOC 102-2025 §1.5.1 takes V from Fig. 1.5-1A (RC II), 1.5-1B (RC III–IV) or 1.5-1C (RC I), strength
  level, with W × 1.0. Fig. 1.5-1D tabulates 31 cities, e.g. Buenos Aires 51.4/55.1/59.1, Córdoba 51.4/55.1/59.1,
  Rosario 57.1/61.2/65.7, Comodoro Rivadavia 77.1/82.7/88.7 m/s (RC I/II/III–IV). O2, L2. The 45 m/s is the
  2005 50-year Buenos Aires value (P2), which went with W × 1.6.
- Consequence: a Buenos Aires RC II building left at the default gets qz × (45/55.1)² = 0.67, a third less wind
  pressure; RC III–IV 0.58; Comodoro 0.30. Exposure B against C lowers Kz at 10 m from 1.00 to 0.71.
- Fix: no default speed (require the input), or the Fig. 1.5-1D city table plus a risk-category selector (CIRSOC 101
  §1.5.1 / CIRSOC 102 Tabla 1.14-1) that picks the column; default exposure C, as the ASCE path does.

**2. Partition allowance below the minimum is accepted (L3).** `codes/cirsoc101/live-loads.ts:129–146`.
- Correct: CIRSOC 101-2025 §4.3.2, the partition load "deberá ser mayor o igual que 0,75 kN/m²" where partitions
  may be built or moved and Lo ≤ 3.85 kN/m². O1, L1.
- Consequence: a typed 0.5 kN/m² is applied as 0.5 × 1.6; the floor is short 0.4 kN/m² factored. The ASCE twin raises it.
- Fix: `qKNm2 = q > 0 ? Math.max(q, PARTITION_LIVE_MINIMUM_KNM2) : 0`, keep the warning text.

**3. Masonry, brick, timber and mortar unit weights missing; the code says the code has none (D10, G5).**
`codes/cirsoc101/dead-loads.ts:76–78`, `md/cirsoc-101-2025/capitulo-3-cargas-permanentes.md`.
- Correct: CIRSOC 101-2025 Tabla 3.1 (cont.), PDF p. 68, prints bricks and blocks (6.5–14 kN/m³), timber by Janka
  hardness (6, 9, 11, 13), masonry with plaster (concrete block 17, light block 15, solid clay brick 17, hollow
  load-bearing < 60 % voids 12, non-load-bearing 10.5, refractory 26, gypsum 12, sandstone and granite 26) and
  without plaster (15, 12.5, 16, 10, 8), mortars and renders (13–22). Pages 73 and 75 (Tabla 3.2) are also absent. O1, L1.
- Consequence: the most common Argentine partition and wall loads must be typed by hand, recorded as assumptions,
  and the documentation tells reviewers the regulation is silent.
- Fix: re-run the converter with p. 68, 73, 75 excluded from the index filter; add the masonry rows as kN/m³ entries
  (thickness required, as the module already does); delete the sentence.

**4. Height irregularity never checked before the static method (S27).** `rs/cirsoc103_seismic.rs:380–384`,
`codes/cirsoc103/static-method.ts:228`.
- Correct: INPRES-CIRSOC 103-I §2.7.2 Tabla 2.5 admits the static method above 3 levels/9 m only when both the plan
  lines (Tabla 2.3) and the height lines (Tabla 2.4: 1a/1b stiffness, 2 mass, 3 geometry, 5a strength) listed for the
  zone and group hold; §2.6.3 a) sends extreme irregularities to redesign. O4.
- Consequence: a building with a soft storey (Tabla 2.4 line 5b) or a mass jump > 30 % gets an equivalent static load
  the regulation does not accept, with no warning.
- Fix: a second input (height regularity: regular / medium / irregular, or the lines themselves) checked against the
  Tabla 2.5 columns; the engine already returns reasons.

**5. Ice and extraordinary-event combinations absent; the comment says the code has none (C21).**
`codes/cirsoc101/combinations.ts:53–56`.
- Correct: CIRSOC 101-2025 §2.3.3 (in 2: 0.2 Di + 0.5 S; in 4: 0.2 Di + Wi + 0.5 S; in 6: Di + Wi) and §2.4.2
  ((0.9 or 1.2) D + Ak + 0.5 L + 0.2 S; residual (0.9 or 1.2) D + 0.5 L + 0.2 (Lr or S or R)). O1, L1.
- Consequence: towers and roofs under atmospheric ice (CIRSOC 104 hielo) and owner-required robustness checks get no
  combinations. Small for buildings; real for masts.
- Fix: correct the comment; add §2.3.3 when an I case exists and §2.4.2 as an opt-in.

**6. Wind minimum without the roof band (W23).** `loads/load-plan-wind.ts:211–221`.
- Correct: CIRSOC 102-2025 §2.1.5, 0.75 kN/m² on the wall area and 0.40 kN/m² on the roof area projected on a
  vertical plane, together. O2, L2.
- Consequence: for pitched roofs the minimum case is about 6 % low on the roof band (0.75 to mean height against 0.40
  to the ridge); for flat roofs nothing is missing.
- Fix: two fields, 0.75 from base to eave, 0.40 from eave to ridge.

**7. Na, Nv described as minimums (S6).** `codes/cirsoc103/spectrum.ts:100–109`.
- Correct: Tabla 3.1 note [3.11]–[3.12] prints Na = 1 and Nv = 1.2 (O4 rendered, F1 rendered); H1 C 3.5 says the
  values are constant for zones 3–4 after UBC-97 and that provinces may define others after fault studies.
- Consequence: none for the default. A user can raise them; that is supported by the commentary, not the table.
- Fix: change the comment and the assumption message to "= 1 / = 1.2; larger values only from a jurisdictional study (C 3.5)".

**8. Legal status and availability in the registry (G1–G3).** `codes/regulation.ts:119–183`.
- Correct: 101-2005 and 102-2005 are free on INTI (Reglamento, Comentarios, Guía); 104-2005 is in force by Res.
  247/2012 since 01-01-2013; 103 Parte I 2018 by Res. 30/2019 (BO 28-06-2019). INTI also lists an INPRES-CIRSOC 103
  Parte II **2021** "APROBADO" PDF, which contradicts the correction in `SOURCES.md` (outside this family; for the
  concrete audit).
- Consequence: the app states it cannot apply or cite editions it could; legal-status fields are blank.
- Fix: fill `inForce` for 104-2005 and 103-I-2018; mark 101/102-2005 as obtainable.

**9. Public assembly never reduced (L11, minor, conservative).** `live-loads.ts:237–240`. §4.7.5 bars reduction for
assembly loads ≤ 5 kN/m²; stage floors at 7 kN/m² fall under §4.7.3. Fix: test `publicAssembly && lo <= 5`.

**10. Comment-only citation errors (S30).** `rs/cirsoc103_seismic.rs:3, 195, 274`; `static-method.ts:25`. Use [6.8]
for Ta, [6.5]/[6.6] for the floors, §6.6 for rotational masses.

**11. Exception 2 differs between CIRSOC 101 and CIRSOC 102 (C9, documentation).** 101 §2.3.2 Exc. 2 asks pf; 102
B.3.2 Exc. 2 allows pf or ps. The code uses pf, the larger. Record the disagreement in `docs/codes/`.

**12. Rain-on-snow example contradicts the rule (N13, documentation).** H2 Ej. 3 drops rain-on-snow at pg = 1.0,
the normative Cap. 10 applies it for pg ≤ 1. The code follows Cap. 10; record it.

---

## 3. COVERAGE

### 3.1 CIRSOC 101-2025, *Reglamento Argentino de Cargas Permanentes y Sobrecargas Mínimas de Diseño para Edificios y Otras Estructuras*

Identity: Edición Julio 2025; in force from 22-01-2026 (Res. SOP 11/2026); limit-states (strength) format; Spanish;
derives from ASCE/SEI 7-10 and 7-16 (its commentary cites ASCE 7-2010 and 7-05 throughout); free (INTI, BORA annex).

| Part | Content | Inputs | Outputs | Stabileo |
|---|---|---|---|---|
| Cap. 1 Requisitos generales | scope; definitions; strength and stiffness; serviceability (§1.3.2); restraint forces; general integrity (notional lateral forces, load paths, anchorage); risk categories (§1.5.1); load tests | use, occupancy, consequences of failure | risk category I–IV | no (risk category not asked in the CIRSOC path) |
| Cap. 2 Combinaciones | §2.3.2 seven strength combinations, Exc. 1 and 2, F and H rules, loads not acting; §2.3.3 atmospheric ice; §2.3.4 restraint T (factor ≥ 1.0); §2.3.5 unspecified loads; §2.4 extraordinary events and residual capacity | load cases by symbol, governing Lo, garages/assembly, H sense | factored combinations | partly: §2.3.2 yes; §2.3.4 yes (commentary pair); §2.3.3, §2.4 no |
| Cap. 3 Cargas permanentes | definition; actual weights; fixed equipment; partitions (§3.1.4); Tabla 3.1 materials and elements (ceilings, roofs, concretes, bricks and blocks, timber, masonry, mortars, floors, partitions, glazing); Tabla 3.2 stored materials (fuels, liquids, construction materials, soils, …) | build-up, thicknesses | D | partly: Tabla 3.1 six groups (61 rows); bricks/masonry/timber/mortars and Tabla 3.2 no |
| Cap. 4 Sobrecargas | definitions; unspecified loads; Tabla 4.1 uniform and concentrated loads (≈ 100 rows with notes a–r); §4.3.2 partitions; §4.3.3 partial loading; §4.4 concentrated loads (0.75 m square; 9 kN truss panel points; 1 kN on roofs); §4.5 handrails 1 kN/m and 1 kN, grab bars 1 kN, vehicle barriers 30 kN at 0.5–0.7 m, fixed ladders 1.35 kN; §4.6 impact (machinery +20 %/+50 %, stadiums × 1.5); §4.7 reduction (Eq. 4.1, Tabla 4.2, limits); §4.8 roofs (heavy/light maintenance loads, special roofs); §4.9 cranes; §4.10 garages (2 kN/m², 14 kN on 114 mm square, 10 kN per wheel); §4.11 balconies; §4.12 factories; §4.13 forklifts | occupancy, tributary area, element type, floors supported, roof weight and slope | L, Lr, concentrated loads | partly: Tabla 4.1 55 common rows, partitions, reduction and roof Lr yes; partial loading listed (`§4.3.3` in the adapter, not audited); concentrated loads only as blockers; §4.5, 4.6, 4.9–4.13 no |
| Cap. 5 Lluvia | roof drainage, design rain load, ponding instability, controlled drainage | drainage geometry, rain intensity | R | no (R only as a case symbol) |

### 3.2 CIRSOC 102-2025, *Reglamento Argentino de Acción del Viento sobre las Construcciones*

Identity: Edición Julio 2025; in force from 22-01-2026; strength-level maps by risk category; Spanish; derives from
ASCE 7-16/7-22; free. Hybrid: ASCE 7-22 Kz constants (α, zg, 2.41) and Ke; ASCE 7-16 placement of Kd in qz and one map
for RC III and IV; own arched-roof coefficients (Natalini & Natalini 2017).

| Part | Content | Inputs | Outputs | Stabileo |
|---|---|---|---|---|
| Cap. 1 Requisitos generales | procedures; definitions; V maps Figs. 1.5-1A–C by RC and city table 1.5-1D; special regions; regional data; Kd (Tabla 1.6-1); exposure B/C/D and transitions (§1.7); topography Kzt (§1.8, Fig. 1.8-1); gust G and Gf, natural frequency (§1.9); enclosure (§1.10, glazing protection); (GCpi) and large-volume Ri (§1.11); Ke (§1.12); Kz, qz (§1.13); risk categories (Tabla 1.14-1) | location, RC, terrain, topography, frequency, damping, openings, altitude | qz, G, (GCpi) | partly: Kd, exposure constants, G/Gf, enclosure, (GCpi), Ke, Kz, qz yes; V maps, city table, RC no; Kzt typed (default 1.0 flagged); Ri no |
| Cap. 2 SPRFV, edificios | §2.1.5 minimum; Part 1 all heights (Fig. 2.4-1 walls and roofs; domes 2.4-2; vaults 2.4-3; open buildings free roofs 2.4-4 to 2.4-7; parapets; overhangs; load cases Fig. 2.4-8; flexible eccentricity 2.4-5); Part 2 low-rise (§2.5) | geometry, h, L/B, θ | p on surfaces, load cases | partly: Fig. 2.4-1, cases, minimum (walls only), free-roof CN yes; domes, vaults, parapets, overhangs, Part 2 no; open buildings refused for MWFRS of walls |
| Cap. 3 Procedimiento envolvente | envelope procedure for low-rise MWFRS | — | — | no |
| Cap. 4 Accesorios y otras estructuras | solid walls and signs (Fig. 4.4-1), chimneys, tanks, open signs, lattice towers (Figs. 4.5-1 to 4.5-3), parapets, overhangs, minimum 0.8 kN/m² | shape, solidity, h/D | F on Af | partly: coefficients yes (functions); application to models not audited |
| Cap. 5 Componentes y revestimientos | Part 1 h ≤ 20 m (walls, gable, hip, monoslope, stepped, multispan, sawtooth); Part 2 h > 20 m; parapets; overhangs; rooftop equipment; attached canopies; silos and tanks; rooftop solar panels; roof pavers; Part 3 simplified | effective area, zone, h, θ | p on elements | partly: walls, gable, hip, monoslope, sawtooth, Part 2 yes; stepped, multispan, domes, parapets, overhangs, equipment, canopies, solar, pavers no |
| Cap. 6 Túnel de viento | test conditions, dynamic response, peer review, CFD | — | — | no |
| Anexos I–VI, Apéndices B, C | force coefficients for other shapes, dynamic properties, pressure coefficients; Ap. B combinations with wind (strength B.3, service B.4, Fig. C AB.4.2-1); Ap. C | — | — | partly: B.4.2 service combinations and conversion factors yes |

### 3.3 CIRSOC 104-2005, *Reglamento Argentino de Acción de la Nieve y del Hielo sobre las Construcciones*

Identity: Edición Julio 2005; in force since 01-01-2013 (Res. 247/2012); 50-year ground snow (2 % annual), service
level, used with 1.6 S in CIRSOC 101; Spanish; derives from ASCE 7-98/7-02 (exposure category A, Ct 1.2 "unheated",
pre-2005 unbalanced load, rain-on-snow at 2.4°); free.

| Part | Content | Inputs | Outputs | Stabileo |
|---|---|---|---|---|
| Cap. 1–2 | general; pg by locality (Tablas 1.1–1.15, 166 localities with altitude, Figura 1 map); site studies above the listed altitude | locality, altitude | pg | yes (table; typed value otherwise) |
| Cap. 3 | pf = 0.7 Ce Ct I pg; minimum for low-slope roofs; Tablas 2–4 | terrain, roof exposure, thermal condition, category (Ap. B) | pf | yes |
| Cap. 4 | ps = Cs pf; warm/cold, smooth/other curves (Fig. 2); curved roofs (Fig. 3); folded plates, sawtooth, vaults Cs = 1; ice dams 2 pf on overhangs | slope, Ct, surface, R value | ps | partly: plane roofs yes; curved roofs, multiple folded, ice dams no |
| Cap. 5 | partial loads on continuous beams (3 cases) | spans | patterns | no (not found in the snow modules) |
| Cap. 6 | unbalanced: gable/hip, curved, sawtooth/vaults, domes | W, β, Ce | unbalanced loads | partly: gable/hip yes; others no |
| Cap. 7–9 | drifts at steps and adjacent structures (Fig. 9, γ), parapets and projections, sliding snow | lu, hc, s, W | pd, w, sliding load | yes (with the plan's panels) |
| Cap. 10–12 | rain on snow; ponding instability; existing roofs | slope, pg | surcharge, checks | partly: rain on snow yes; ponding warned only; existing roofs no |
| Hielo, Cap. 1–7 | ice from freezing rain, thickness, wind on iced structures, partial loads | location, Dc | Di, Wi | no |
| Apéndices A–C | exposure categories; building categories; combinations with snow | — | — | partly: A, B as inputs |

### 3.4 INPRES-CIRSOC 103-2018 Parte I, *Reglamento Argentino para Construcciones Sismorresistentes — Construcciones en General*

Identity: Edición Julio 2018; in force by Res. 30/2019; limit states with R, Cd, Ω0; Spanish; spectrum and near-fault
factors after UBC-97 (stated in C 3.5), period and behaviour tables after ASCE 7; free (INTI, IISEE copy). Parts II
(concrete, 2005; INTI also lists 2021), III (masonry), IV (steel), V (welding) are material parts.

| Part | Content | Inputs | Outputs | Stabileo |
|---|---|---|---|---|
| Cap. 1 | objectives, scope, administration | — | — | n/a |
| Cap. 2 | 5 zones (Tabla 2.1, Fig. 2.1, Anexo A by department, inpres.gob.ar by coordinates); site classes SA–SF by Vs30, N, Su (Tabla 2.2); groups Ao, A, B, C and γr; zone 0 rules; regularity in plan (Tabla 2.3) and height (Tabla 2.4); method selection (Tabla 2.5, T > 3 T2) | location, soil, use, geometry | zone, site, γr, method | partly: zone and site typed (no Anexo A lookup: deliberate), γr, Tabla 2.5 heights; regularity only plan, one value |
| Cap. 3 | horizontal components (two directions or + 45°); vertical component Ev = (Ca/2) γr D; reference level; spectra [3.1]–[3.4], Tablas 3.1–3.2, damping < 5 % [3.5]–[3.9]; seismic weight [3.15], Tabla 3.3; combinations [3.16]–[3.20] | zone, site, Na, Nv, ξ, f1, f2 | Sa(T), W, combinations | partly: spectrum, Ev, W, [3.16]–[3.18] yes; damping ≠ 5 %, Ω0 combinations no |
| Cap. 4 | simplified verification for wall buildings of groups B, C | wall areas | V, checks | no |
| Cap. 5 | R (Tabla 5.1, 36 rows), Cd, Ω0; mixed systems; elastic design R = 1.5 | system | R, Cd, Ω0 | yes (row 1 refused) |
| Cap. 6 | static method: V0 = C W, C and its floors, period (Cr, x, Cu; walls formula [6.9]–[6.10]), height distribution, accidental torsion (Tabla 6.3), vertical forces on sensitive components [6.15]–[6.16], drift du = Cd de/γr and limits (Tabla 6.4), rotational masses | W per level, H, system, regularity | forces, drift check | partly: C, T, distribution, torsion yes; wall-building period, §6.3, drift check, §6.6 no |
| Cap. 7 | modal spectral (modes, SRSS/CQC, minimum shear, torsion, drift) and linear time history | spectrum, model | responses | partly: spectrum points exported to the Advanced tab; the load plan refuses modal; §7.2.5 minimum shear not applied |
| Cap. 8 | analysis: diaphragms, soil flexibility, irregularity effects (§8.3.1), infill, flat slabs, drift and regularity control, P-Δ, pounding and joints | — | — | no (outside the load generator) |
| Cap. 9–11 | diaphragms and collectors, foundations and tie beams, separations; parts and nonstructural components (importance, dynamic amplification, Rp, height factor); existing buildings | — | — | no |
| Anexos A, B | zoning by department; liquefaction assessment | — | — | no (zone typed; SF refused) |

---

## 4. RELATIONS

### 4.1 Lineage

| Argentine code | Mother code(s) | Evidence |
|---|---|---|
| CIRSOC 101-2025 | ASCE/SEI 7-10 and 7-16 (combinations, Tabla 4.1 values, Eq. 4.1, K_LL, partitions 15 psf, §2.4 extraordinary events = ASCE 7-16 §2.5) | O1 commentary cites ASCE 7-2010 and 7-05; values are SI roundings |
| CIRSOC 101-2005 | ASCE 7-02/7-05 (Tabla 4.1, Eq. 4.1); no combinations (they lived in CIRSOC 201-2005) | P1 |
| CIRSOC 102-2025 | ASCE 7-16 and 7-22 (see 3.2); return periods of ASCE 7-10 | O2 C 1.5.1 |
| CIRSOC 102-2005 | ASCE 7-98/7-02 (exposure A, zg 366/274/213 m, Kz max 2.01, I factor, 50-year V) | P2 |
| CIRSOC 104-2005 | ASCE 7-98/7-02 snow | O3, H2, A1 |
| INPRES-CIRSOC 103-2018 I | UBC-97 (Ca, Cv, Na, Nv, plateau 2.5), ASCE 7 (Cr, x, Cu, R/Cd/Ω0 format), ENV 1998 (damping factor form) | H1 C 3.5; auditor's comparison |

No code derived from the Argentine ones was found. The us-loads audit lists the American family members that sit
beside CIRSOC (NSR-10, NCh 432:2025, SNI, SBC 301).

### 4.2 CIRSOC 101-2025 against ASCE 7-16 (its edition) and ASCE 7-22

| Item | CIRSOC 101-2025 | ASCE 7-16 | ASCE 7-22 | Note |
|---|---|---|---|---|
| Combinations 1–7 | 1.4D; 1.2D+1.6L+0.5(Lr/S/R); 1.2D+1.6(Lr/S/R)+(L/0.5W); 1.2D+W+L+0.5(…); 1.2D+E+L+0.2S; 0.9D+W; 0.9D+E | same | snow 1.0 S principal, 0.3 S companion, 0.15 S with E | 7-22 snow is strength level; CIRSOC 104 is 50-year |
| Exc. 1 threshold | Lo ≤ 5 kN/m² | 100 psf = 4.79 | same | CIRSOC 4 % more lenient |
| Exc. 2 snow companion | pf only | pf or ps | — | CIRSOC stricter (pf ≥ ps) |
| Partitions | ≥ 0.75; none above 3.85 | 15 psf = 0.72; none ≥ 80 psf = 3.83 | same | +4 % |
| Offices | 2.5 / 9 kN | 50 psf = 2.39 / 2000 lb = 8.9 kN | same | +4 % |
| Classrooms | 3.0 | 40 psf = 1.92 | same | **+56 %** |
| Corridors above ground floor | 4.0 | 80 psf = 3.83 | same | +4 % |
| Dwellings, all areas | 2.0 | 40 psf = 1.92 (sleeping 30 psf = 1.44) | same | +4 % (bedrooms +39 %) |
| Retail, upper floors | 4.0 | 75 psf = 3.59 | same | +11 % |
| Dwelling balconies | 5.0 | 1.5 × occupancy, ≤ 100 psf (2.87 for dwellings) | same | +74 % |
| Passenger garages | 2.0 (2005: 2.5) | 40 psf = 1.92 | same | +4 % |
| Library stacks, stage floors | 7.0 | 150 psf = 7.18 | same | −2.5 % |
| Heavy-load limit for reduction | 5 kN/m² | 100 psf = 4.79 | same | |
| One-way slabs | not reduced unless Lo > 5 | reduced, At ≤ 1.5 L² | same | CIRSOC stricter |
| Roof Lr, heavy roofs | 0.96 R1 R2, 0.58–0.96; R1 limits 20/60 m² | 20 R1 R2, 12–20 psf; 200/600 ft² (18.6/55.7 m²) | same | equal within rounding |
| Roof Lr, light roofs (≤ 0.5 kN/m²) | 0.45 R1 R2, 0.203–0.765 | none | none | Argentine provision, from CIRSOC 101-82 practice |
| Crowd impact | × 1.5 near the load (§4.6.4) | none | none | ASCE silent |

### 4.3 CIRSOC 102-2025 against ASCE 7-22 (and 2005)

| Item | CIRSOC 102-2025 | ASCE 7-22 | CIRSOC 102-2005 |
|---|---|---|---|
| Maps | RC I, II, III–IV (three maps), strength level; MRI as ASCE 7-10 | RC I, II, III, IV (four maps, Figs. 26.5-1A–D per us-loads W19; RC IV separate) | one 50-year map, × I, × 1.6 W |
| Buenos Aires V | 51.4 / 55.1 / 59.1 m/s | — | 45.0 m/s |
| Kz | 2.41 (z/zg)^(2/α), floor at **5 m** | same, floor at 15 ft = 4.57 m | 2.01 (z/zg)^(2/α), zg 366/274/213 m |
| Kz at the floor (B / C / D) | 0.59 / 0.87 / 1.05 | 0.57 / 0.85 / 1.03 | — |
| Kd | inside qz | in the pressure equation (7-16 had it in qz) | inside qz |
| Kd round chimneys | 1.00 (0.95 permitted for some) | 1.00 | 0.95 |
| Ke | e^(−0.000119 z) | same (e^(−0.0000362 z_ft)) | none |
| MWFRS minimum | 0.75 walls + 0.40 roof | 16 + 8 psf = 0.766 + 0.383 | 0.50 |
| Enclosure threshold | 0.4 m² | 4 ft² = 0.37 m² | — |
| C&C minimum; Part 1 limit; a minimum | 0.80 kN/m²; h ≤ 20 m; 1 m | 16 psf = 0.77; h ≤ 60 ft = 18.3 m; 3 ft = 0.9 m | — |
| Arched roofs | Natalini & Natalini (2017), BRE and UFRGS tunnel data (Fig. 2.4-3) | Smith 1914 model | ASCE |
| Tornadoes | not considered (§1.5.4) | Ch. 32 tornado loads | — |

A user could borrow CIRSOC 102's arched-roof coefficients (Fig. 2.4-3) where ASCE 7-22 keeps the 1914 model.

### 4.4 CIRSOC 104-2005 against ASCE 7-02 (mother) and ASCE 7-22

| Item | CIRSOC 104-2005 | ASCE 7-02 | ASCE 7-22 |
|---|---|---|---|
| Ground snow | 166 localities, 50-year | map, 50-year | risk-targeted strength maps by RC |
| pf | 0.7 Ce Ct I pg | 0.7 Ce Ct I pg | 0.7 Ce Ct pg (no Is) |
| Low-slope minimum | I·pg (pg ≤ 1), I·1.0 kN/m² | I·pg (≤ 20 psf), 20 I psf (0.96) | pm = min(pg, pm,max), pm,max 25–40 psf by RC |
| Ct | 1.0, 1.1, 1.2, 0.85 | same | adds 1.3 (freezers) and R-dependent Ct for heated roofs (Table 7.3-3) |
| Unbalanced, gable | 1.5 ps/Ce (W ≤ 6 m); 1.2(1+β/2) ps/Ce and 0.3 ps (W > 6 m) | same | I·pg (W ≤ 20 ft) or rectangular surcharge hd γ/√S |
| Drift height | Fig. 9 curves (≈ 5 % below the ASCE formula) | 0.43 ∛lu ∜(pg+10) − 1.5 ft | adds winter wind parameter W2 |
| Rain on snow | 0.25 kN/m², slope < 2.4°, 0 < pg ≤ 1 | 5 psf = 0.24, slope < ½ in/ft | 5 psf, slope < W/50 |
| Load factor | 1.6 S (CIRSOC 101) | 1.6 S | 1.0 S |

### 4.5 INPRES-CIRSOC 103-2018 I against ASCE 7-22 and EN 1998-1:2004

| Item | INPRES-CIRSOC 103-I | ASCE 7-22 | EN 1998-1 |
|---|---|---|---|
| Hazard | 5 zones, as 0.08–0.35 g on site B; zone by department or by coordinates on inpres.gob.ar | SS, S1 (risk-targeted MCER) by coordinates; multi-period spectra (us-loads) | national ag maps, reference 475 years |
| Spectrum shape | Ca(1+1.5T/T1); 2.5 Ca; Cv/T to T3; Cv T3/T² | SDS ramp, plateau, SD1/T to TL, SD1 TL/T² | ag S η: ramp, 2.5 plateau, TC/T to TD, TC TD/T² |
| Zone 4 / SD, numbers | plateau 2.5 × 0.40 = **1.00 g**; T2 = 0.708/(1.00) = 0.71 s (Cv = 0.59 × 1.2); T3 = 13 s | — | Type 1, ground C, ag 0.35: plateau 2.5 × 1.15 × 0.35 = **1.01 g**; TC 0.6 s; TD 2.0 s (eu-loads G1) |
| Sa at T = 3 s (same case) | 0.708/3 = **0.236 g** | — | 1.006 × 0.6 × 2.0/9 = **0.134 g** (INPRES 76 % higher) |
| Damping other than 5 % | fa = √(7/(2+ξ)), only ξ < 5 % | not compared (no source opened) | η = √(10/(5+ξ)) ≥ 0.55 (auditor's knowledge; ENV 1998 used √(7/(2+ξ))) |
| Near-fault | Na = 1, Nv = 1.2 constant in zones 3–4 | site-specific near-fault rules | none in Part 1 |
| Importance | γr 1.5 / 1.3 / 1.0 / 0.8 (Ao/A/B/C) | Ie 1.5 / 1.25 / 1.0 / 1.0 (IV/III/II/I) | γI 1.4 / 1.2 / 1.0 / 0.8 recommended (auditor's knowledge) |
| R, RC moment frames (top class) | 7, Cd 5.5, Ω0 3 | special MF 8, 5.5, 3 (US SE5) | q = 4.5 αu/α1 ≈ 5.85 (DCH, αu/α1 = 1.3; auditor's knowledge) |
| R, steel | SMF 7, IMF 4.5, OMF 3, EBF 7, SCBF 5, OCBF 3 | 8, 4.5, 3.5, 8, 6, 3.25 (US SE2–SE10) | DCH MRF q ≈ 6.5, EBF ≈ 6, CBF 4 (auditor's knowledge) |
| Design coefficient | C = Sa γr/R | Cs = Sa/(R/Ie) | Sd = Se/q |
| Lower bounds | 0.11 Ca γr (zones 0–2); 0.8 as Nv/R (zones 3–4: 0.336/R in zone 4) | 0.044 SDS Ie ≥ 0.01 (≡ 0.11 Ca); 0.5 S1/(R/Ie) for S1 ≥ 0.6 (0.30/R at S1 = 0.6) | β ag = 0.2 ag (0.07 g at 0.35 g) |
| Period cap | Cu 1.40–1.70 by as (0.25 → 1.45) | Cu 1.4–1.7 by SD1 (0.2 → 1.5) | — |
| Height distribution | k = 1; if T > 2 T2: 0.9 of it + 0.1 V0 at the top | k = 1 → 2 for T 0.5 → 2.5 s | linear or modal; λ = 0.85 when T1 ≤ 2 TC and > 2 storeys |
| Vertical component | Ev = 0.5 Ca γr D in every combination with E, all zones 1–4 | Ev = 0.2 SDS D (0 if SDS ≤ 0.125), ≡ 0.5 Ca D | only if avg > 0.25 g and only on long spans, cantilevers, prestressed and transfer members (eu-loads G8) |
| Accidental torsion | 0 (torsionally regular or low), 5 %, 10 % (Tabla 6.3) | 5 % always, amplified by Ax ≤ 3 | 5 % always (δ = 1 + 0.6 x/Le in the static method) |
| Orthogonal components | each direction alone for orthogonal systems; otherwise two directions + 45° | 100 % + 30 % in SDC C (nonparallel) and D–F where required | SRSS or 100 % + 30 % (eu-loads G10) |
| Drift | du = Cd de/γr; θ ≤ 0.010 / 0.015 (Ao, A; damageable / not), 0.015 / 0.025 (B); none for C | Δ = Cd δe/Ie ≤ 0.020 / 0.015 / 0.010 hsx (RC I–II / III / IV, "all other structures") | dr ν ≤ 0.005 / 0.0075 / 0.010 h, ν 0.5 or 0.4 → 0.010–0.020 h on dr |
| Static method limit | Tabla 2.5 heights (12–60 m) and regularity; dynamic if T > 3 T2 | ELF in SDC D–F unless T ≥ 3.5 Ts or certain irregularities | T1 ≤ min(4 TC, 2 s) and regular in elevation |
| Live load in the mass | f1 0 / 0.25 / 0.50 / 0.75 / 1.0 by occupancy probability, 0.20 others; f2 0.70 / 0.20 | 25 % of storage, partitions 10 psf, snow 20 % above 30 psf (7-22: 15 % above 45 psf, per us-loads) | ψE,i = φ ψ2,i |

Where INPRES is stricter: the vertical component in every zone and combination; Sa in the velocity branch out to
T3 = 13 s (zone 4), well above EN 1998's displacement branch beyond 2 s; the zone 3–4 floor 0.8 as Nv/R; lower R for
frames (7 against 8). Where it is more lenient: no accidental eccentricity for torsionally regular buildings; no
orthogonal 30 % combination for orthogonal systems; B-group drift with non-damageable partitions 0.025.
Rules a user could borrow: the occupancy-probability table for f1 (Tabla 3.3), which ASCE leaves to a few fixed cases.

---

## 5. SOURCES

| Id | Title, edition | Issuer | URL | Kind | Access | What was checked |
|---|---|---|---|---|---|---|
| O1 | Reglamento CIRSOC 101-25, Edición Julio 2025 | INTI-CIRSOC / SOP | https://www.inti.gob.ar/assets/uploads/files/cirsoc/02-Reglamento-tramite-de-aprobacion/Reglamento-CIRSOC-101-25.pdf | official | free | digest = repo; Cap. 2–4 values; Tabla 4.2 and Tabla 3.1 p. 68 rendered or extracted |
| O2 | Reglamento CIRSOC 102-25, Edición Julio 2025 | INTI-CIRSOC / SOP | https://icomunicacion.inti.gob.ar/2025/cirsoc/Reglamento-CIRSOC-102-25.pdf | official | free | digest = repo; Cap. 1, 2, 4, 5, Ap. B values; Fig. 1.5-1D city table |
| O3 | Reglamento CIRSOC 104, Edición Julio 2005 | INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/2021/14-%20CIRSOC%20104-Reglamento.pdf | official | free | digest = repo; Cap. 2–10, Tablas 1–4 (script over all 166 pg rows) |
| O4 | Reglamento INPRES-CIRSOC 103 Parte I, Edición Julio 2018 | INPRES / INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/06-reglamentos-2da-generacion/area100/06_Area100_INPRES-CIRSOC-103-Parte-1-Reglamento-2018.pdf | official | free | digest differs from repo; pp. 31, 32, 34, 49 (Cap. 3, 6) rendered; Tabla 3.3 extracted |
| L1 | Res. SOP 11/2026, Anexo I (CIRSOC 101-2025) | Boletín Oficial (Infoleg mirror) | https://servicios.infoleg.gob.ar/infolegInternet/anexos/420000-424999/422490/res11-1.pdf | legal | free | full text diff against O1: identical but for the signature sheet |
| L2 | Res. SOP 11/2026, Anexo II (CIRSOC 102-2025) | Boletín Oficial (Infoleg mirror) | https://servicios.infoleg.gob.ar/infolegInternet/anexos/420000-424999/422490/res11-2.pdf | legal | free | full text diff against O2: identical but for the signature sheet |
| L3 | Resolución 11/2026, Secretaría de Obras Públicas | BORA, aviso 337604, 21-01-2026 | https://www.boletinoficial.gob.ar/detalleAviso/primera/337604/20260121 | legal | free | puts 101-2025, 102-2025, 200-2024, 201-2025 in force from the next day; no derogation clause |
| L4 | RESOL-2019-30-APN-SPTYCOP#MI | SPTyCOP, BORA 28-06-2019 (aviso 210171) | https://www.inti.gob.ar/assets/uploads/files/cirsoc/resoluciones-legales/1B-Resolucion%20NACIONAL%2030-2019-aprobacion%20Reglamentos%20INPRES-CIRSOC%20103%20Parte%201%2C%20Parte%204%2C%20CIRSOC%20306%20y%20CIRSOC%20401.pdf | legal | free | annexes: 103 Parte I and Comentarios, Parte III, Parte V (Julio 2018), CIRSOC 306, 401 |
| L5 | Resolución 247/2012 | SOP, BORA 04-07-2012 | https://www.argentina.gob.ar/normativa/nacional/norma-199224/texto | legal | free | 2005 editions of 101, 102, 104 (and others) in force from 01-01-2013 (search extract; INTI's PDF copy not text-readable) |
| — | INTI CIRSOC "Reglamentos" page | INTI | https://www.inti.gob.ar/areas/servicios-industriales/construcciones-e-infraestructura/cirsoc/reglamentos | official listing | free | 101-2005 and 102-2005 downloads exist; 104-2005 and Comentarios; 103 Parte II 2021 "APROBADO"; no worked examples for 101/102/104 |
| F1 | INPRES-CIRSOC 103 Parte I (2018) | IISEE/BRI World List | https://iisee.kenken.go.jp/worldlist/02_Argentina/Argentina%20Reglamento-103_Parte%20I.pdf | faithfulCopy | free | text diff against O4; p. 32 rendered (Tabla 3.1, Na = 1, Nv = 1.2); Tablas 5.1, 6.1, 6.2, 6.4 extracted |
| H1 | Comentarios al Reglamento INPRES-CIRSOC 103 Parte I (2018) | INPRES / INTI (IISEE copy) | https://iisee.kenken.go.jp/worldlist/02_Argentina/Argentina%20Comentarios-103_Parte%20I.pdf | handbook (official commentary) | free | C 3.5 (UBC-97 origin, Na/Nv, plateau 2.5, T3), C 3.5.2, C 3.6 |
| H2 | Comentarios al Reglamento CIRSOC 104 (2005), Ejemplos 1–3 | INTI-CIRSOC | https://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/2021/15%20-Comentarios%20CIRSOC%20104.pdf | handbook (worked examples) | free | El Calafate, Bariloche and Ushuaia examples: Ce, Ct, I, Cs, β, unbalanced loads, γ, drift, rain on snow |
| P1 | Reglamento CIRSOC 101 (2005) | INTI-CIRSOC | http://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/Reglamento-cirsoc101-completo.pdf | official prior edition | free | Tablas 3.1, 4.1, 4.2; §3.1.5; §4.8–4.9 |
| P2 | Reglamento CIRSOC 102 (2005) | INTI-CIRSOC | http://www.inti.gob.ar/assets/uploads/files/cirsoc/vigencia-2013/area100/Reglamentos_CIRSOC_INPRES.pdf | official prior edition | free | exposure constants, Kz, Kd, minimum 0.50, qz with I, Buenos Aires 45 m/s |
| A1 | ASCE/SEI 7-16 and 7-22 values as verified in the sibling audit | (ICC, Seattle, NYC, FEMA, BSN) | `codes-audit/us-loads/AUDIT.md`, `COVERAGE-RELATIONS-SOURCES.md` | official commentary / legal | free | combinations, K_LL, Eq. 4.7-1, limits, roof Lr, Kz form, Ke, Kd, (GCpi), Ce table, Cs starts, Cr/x, Cu, R/Cd/Ω0, drift limits |
| E1 | EN 1998-1 values as verified in the sibling audit | CEN / national copies | `codes-audit/eu-loads/AUDIT.md`, `RELATIONS.md` | mixed | — | Type 1 S/TB/TC/TD, vertical threshold, 0.30 combination, λ = 0.85, drift limits (relations only) |
| U1 | UNCuyo Facultad de Ingeniería, course sheet with CIRSOC 104 flat-roof example | Universidad Nacional de Cuyo | https://aulaabierta.ingenieria.uncuyo.edu.ar/mod/resource/view.php?id=92759 | university | free (search-engine extract; file not opened) | B fully exposed Ce 0.9, Ct 1.0, I 1.0, pf 0.189, minimum 0.30 kN/m² |
| — | ASCE 7-02/7-16 drift formula; ASCE 7-05 Table C6-7; EN 1998 η and q; ASCE 7-16 C2.3.5 | — | — | auditor's knowledge | — | used only in notes and relations, never counted |

Not found or not usable: university notes reproducing INPRES Tabla 3.1 or 5.1 (searches returned none; the UNCuyo
TP 4 PDF had no readable text); worked examples for CIRSOC 101 or 102 (INTI publishes none); the 2024 public-discussion
draft of CIRSOC 102 (found, not opened).

### Counts

Rows in Section 1: 211 (wiring rows marked OK (n/a) are counted as OK).

| Verdict | Count |
|---|---|
| OK | 128 (of which 24 OK (n/a)) |
| MISMATCH | 12 (F4, C21, D10, L3, L11, W23, S6, S30, G1, G2, G3, G5) |
| UNVERIFIED | 71 (risky: 2, S27 and W30; the rest low) |
| OUTDATED EDITION | 0 |
