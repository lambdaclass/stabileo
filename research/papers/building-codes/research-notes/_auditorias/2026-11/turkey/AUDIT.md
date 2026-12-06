# AUDIT: Turkish codes (TS 498, TBDY 2018, TS 500) as Stabileo implements them

Repository audited (read only): `stabileo-code-audit/web/src/lib/codes/turkey/*` (family, inputs, refs, tbdy-seismic, tbdy-spectrum, ts498-loads, ts498-roof, ts498-snow, ts498-wind, ts500-combinations and the four `__tests__`), `code-profiles/profiles/loads/ts498-1997.json`, and the Turkish entries in `codes/families/{index,stacks,partitions,occupancy-tables}.ts`, `codes/roles.ts:250-254`, `codes/regulation.ts:34`. No Rust in `engine/src` belongs to this family.

Date of the audit: 29 November 2026. Source numbers (S1…) refer to Section 5.

**Verdict key.** OK = weight ≥ 6 with an official or legal source. UNVERIFIED (match) = every source read agrees with our value but the weight is under 6. For TS 498 and TS 500 that is usually because the official text is sold by TSE and only faithful copies (S3, S4, S5, S6) were available. UNVERIFIED (risky) = not settled and a wrong reading would change results. MISMATCH = the official text says otherwise. OUTDATED EDITION = superseded.

**Where the editions stand in November 2026** (details in FINDINGS F1 and RELATIONS §4.1):
- **TBDY 2018** (Resmî Gazete 30364 mükerrer, 18-03-2018, in force since 01-01-2019) is still the regulation in force. mevzuat.gov.tr lists no amendments to it (S2). Press reports from December 2025 say AFAD's high council approved a new building earthquake regulation, and an AFAD implementing communiqué was reported for 1 March 2026. Neither was found in the Resmî Gazete; a third-party check dated 29 Oct 2026 also found no record (S12, S22). Status: **not verified, assume TBDY 2018**.
- **TS 498:2021** (TSE, September 2021, "TS 498:1997 yerine", adopted by the TSE Technical Board on 30-09-2021) replaces TS 498:1997 (S4). TBDY 2018 Tablo 1.1 cites TS 498 **without a date**, and TBDY 1.5 says an undated reference means the latest edition (S1). So since 2021 the load standard that TBDY designs use is TS 498:2021. Stabileo implements 1997.
- **TS 500:2000** is cited by TBDY Tablo 1.1 as "TS 500:2000+T1:2001+T2:2002+T3:2014" (S1). No newer TS 500 edition was found (not checked in the TSE catalogue, which was not reachable).
- TSE has adopted the Eurocodes as TS EN standards (TS EN 1990, 1991-1-1/-1-3/-1-4, 1992-1-1 are cited by TBDY and TS 498:2021). TS 498:2021 sends the roof snow shape rules to TS EN 1991-1-3 and the cases it does not cover to TS EN 1991-1-4 (S4).

---

## 1. AUDIT

### A. Family wiring, editions and clause labels

| # | file:line | What | Ours | Code clause | Sources (kind, weight) | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| A1 | family.ts:12-18 | Basis module: edition label and sections | "TS 500:2000 + TBDY 2018"; TS 500 §6.2.6, TBDY §4.4.4 | TS 500 §6.2.6; TBDY 4.4.4 | S5 3P 2, S6 univ 2, S1 off 3 | 7 | OK | Clause numbers right. The edition label leaves out the T1:2001, T2:2002 and T3:2014 amendments that TBDY Tablo 1.1 names (see A3). |
| A2 | family.ts:20-33; roles.ts:251; ts498-1997.json:7 | Loads module edition | TS 498:1997 | TS 498:2021 replaces 1997 | S4 3P 2 (foreword, "TS 498:1997 yerine"), S1 off 3 (Tablo 1.1 undated + 1.5 latest edition), S12 3P 1 | 6 | **OUTDATED EDITION** | FINDINGS F1. |
| A3 | refs.ts:7-9 | Edition ids used in every clause reference | ts-498 1997; ts-500 2000; tbdy 2018 | — | S1, S2 legal 2, S4 | 7 | TBDY OK; TS 498 **OUTDATED EDITION**; TS 500 UNVERIFIED (label) | TS 500 amendments T1–T3 not reflected. Their effect on §6.2.6 was not verified. |
| A4 | family.ts:22 | Section labels: dead "Madde 1, TS ISO 9194", live "Çizelge 7", reduction "Madde 13, Çizelge 8", partition "Madde 0.2.1" | 1997 numbering | 1997: as ours. 2021: dead §5 (+TS EN 1991-1-1 Annex A for materials not in TS ISO 9194), live Çizelge 6, reduction §16 Çizelge 7, partition §3.1 | S3 univ 2, S4 3P 2 | 4 | OUTDATED EDITION (cites) | Correct for 1997. |
| A5 | family.ts:26-27 | No concentrated live load left out | none | 1997 Çizelge 7 / 2021 Çizelge 6: uniform values only | S3, S4 | 4 | UNVERIFIED (match) | TS 498 gives no point loads. |
| A6 | family.ts:35-40 | Wind module: sections and dialog defaults | Madde 11, Çizelge 5, 6; basicSpeed 28, exposure B, enclosure enclosed | 1997 Madde 11, Çizelge 5, 6 (2021: §14, Çizelge 4, 5) | S3, S4 | 4 | UNVERIFIED (match) / OUTDATED (cites) | 28 m/s is the 0–8 m row of Çizelge 5. TS 498 has no exposure category; "B" and "enclosed" are carried over from other families and have no effect on the TS 498 module. |
| A7 | family.ts:42-46 | Snow module sections | Madde 7, 8, Çizelge 3, 4 | 1997 as ours; 2021 §11, Çizelge 3 (new) + TS EN 1991-1-3 | S3, S4 | 4 | OUTDATED EDITION | F1. |
| A8 | family.ts:48-56 | Seismic module sections | §2.3, §4.7, §4.4.4 | TBDY 2.3, 4.7, 4.4.4 | S1 off 3, S10 univ 2, S9 univ 2 | 7 | OK | |
| A9 | family.ts:55 | Seismic dialog defaults | zone 4, site "SD", group "B" | TBDY 2018 has no seismic zones (coordinate hazard map, 2.1), site classes ZA–ZF (16.4), use classes BKS 1–3 (3.1) | S1 | 3 | **MISMATCH (labels, low)** | The TBDY module itself uses `DEFAULT_TBDY` (inputs.ts:38). If the dialog shows these values they are not TBDY terms. F11. |
| A10 | family.ts:54; tbdy-seismic.ts:186-199 | Vertical component always applied | verticalByCode true | 4.5.1.2 ("Düşey deprem etkisi de 4.4.3'e göre hesaba katılacaktır"), 4.4.3.2 | S1 | 3 | UNVERIFIED (match) | |
| A11 | stacks.ts:15; index.ts:15-18; occupancy-tables.ts:19 | Family binding | basis ts500, loads/wind/snow ts498, seismic tbdy2018, thermal null | — | — | — | OK | Thermal T enters TS 500 Denk. 6.4 when the user has a T case (C3). TS 500 gives the values of T itself (§6.3.2); not generated. |
| A12 | roles.ts:250-254 | Maturity | IMPLEMENTED_PROVISIONAL | — | — | — | OK | Consistent with the profile's `maturity: provisional`. |
| A13 | regulation.ts:34; refs.ts:3-5 | Registry ids | 'ts-498', 'ts-500', 'tbdy' printed as raw ids | — | — | — | OK | The comment says the registry does not list them yet. |

### B. TBDY 2018 spectrum and classes (`tbdy-spectrum.ts`, `inputs.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| B1 | inputs.ts:21 | Site classes | ZA, ZB, ZC, ZD, ZE, ZF | 16.4, Tablo 16.1 (VS30 > 1500 / 760–1500 / 360–760 / 180–360 / < 180 m/s; ZF site-specific) | S1, S8 univ 2, S20 1 | 6 | OK | |
| B2 | tbdy-spectrum.ts:5-6 | Table columns | SS 0.25…1.50; S1 0.10…0.60 | Tablo 2.1, 2.2 headers (≤ first, ≥ last) | S1, S8 | 5 | UNVERIFIED (match) | |
| B3 | tbdy-spectrum.ts:8-14 | FS | ZA 0.8; ZB 0.9; ZC 1.3 1.3 1.2 1.2 1.2 1.2; ZD 1.6 1.4 1.2 1.1 1.0 1.0; ZE 2.4 1.7 1.3 1.1 0.9 0.8 | Tablo 2.1 | S1, S8 (reprints the table) | 5 | UNVERIFIED (match) | Every cell agrees with the official text. |
| B4 | tbdy-spectrum.ts:16-22 | F1 | ZA 0.8; ZB 0.8; ZC 1.5×5, 1.4; ZD 2.4 2.2 2.0 1.9 1.8 1.7; ZE 4.2 3.3 2.8 2.4 2.2 2.0 | Tablo 2.2 | S1, S8 | 5 | UNVERIFIED (match) | Every cell agrees. |
| B5 | tbdy-spectrum.ts:24-35 | Linear interpolation, clamped outside the table | as written | 2.3.3.1 "doğrusal enterpolasyon yapılabilir"; headers ≤ / ≥ | S1, S8 | 5 | UNVERIFIED (match) | Test tbdy.switch-on.test.ts:12-19 reproduces. |
| B6 | tbdy-seismic.ts:49 | ZF blocked | block | 2.3.3.2, 16.5 site response analysis | S1 | 3 | UNVERIFIED (match) | |
| B7 | tbdy-spectrum.ts:37 | TL | 6 s | 2.3.4.1 "LT = 6 s alınacaktır" | S1, S10 (TDTH report shows TL 6.000) | 5 | UNVERIFIED (match) | |
| B8 | tbdy-spectrum.ts:41-45 | SDS = SS·FS, SD1 = S1·F1, TA = 0.2 SD1/SDS, TB = SD1/SDS | as written | Denk. 2.1, 2.3 | S1, S9 (Istanbul SDS 1.349, SD1 0.462 → TA 0.07, TB 0.34), S10 (0.683/0.197 → TB 0.288) | 7 | OK | |
| B9 | tbdy-spectrum.ts:47-52 | Sae(T): (0.4+0.6T/TA)SDS; SDS; SD1/T; SD1·TL/T² | as written | Denk. 2.2 | S1, S10, S9 | 7 | OK | |
| B10 | tbdy-seismic.ts:48 | Spectrum needs SS and S1 typed | block if missing | 2.1, 2.3.2.1 (TDTH, DD-2 for force design, 4.4.1) | S1, S10 | 5 | UNVERIFIED (match) | The input does not say which level (DD-1…DD-4) the values belong to. Force design uses DD-2 (4.4.1, 3.2). A user who types DD-1 values gets forces about 1.5–2 times too large. Low risk; label it in the dialog (F12). |
| B11 | tbdy-spectrum.ts:54-56 | Ra(T) = R/I (T > TB); D + (R/I − D)·T/TB (T ≤ TB) | as written | Denk. 4.1a, 4.1b | S1, S9 (eq. 4.10, 4.11), S10 | 7 | OK | |
| B12 | tbdy-spectrum.ts:58-60 | SaR = Sae/Ra | as written | Denk. 4.8 | S1, S9, S10 | 7 | OK | |
| B13 | tbdy-spectrum.ts:62 | Importance I by BKS | 1.5 / 1.2 / 1.0 | Tablo 3.1 | S1, S12 1, S10 (1.0), S9 (1.0) | 8 | OK | |
| B14 | tbdy-spectrum.ts:66-69 | DTS from SDS and BKS | < 0.33 → 4; < 0.50 → 3; < 0.75 → 2; else 1; "a" for BKS 1 | Tablo 3.2 | S1, S12, S9 (three cities consistent), S10 (0.683 → DTS 2) | 8 | OK | |
| B15 | tbdy-spectrum.ts:71 | Columns of Tablo 3.3/4.4: {1,1a,2,2a}, {3,3a}, {4,4a} | as written | Tablo 3.3, 4.4 | S1 | 3 | UNVERIFIED (match) | |
| B16 | tbdy-spectrum.ts:73-83 | BYS limits | DTS 1–2: 70/56/42/28/17.5/10.5/7; DTS 3: 91/70/56/42/28/17.5/10.5; DTS 4: 105/91/56/42/28/17.5/10.5 | Tablo 3.3 (DTS 3 and 4 share the cells for BYS 4–8) | S1, S10 (HN 9 m, DTS 2 → BYS 7), S9 (Table 4.20, five of six cells consistent) | 7 | OK | S9 gives BYS 7 for HN 9.5 m in DTS 3, where the official table gives 8. The official text rules; the thesis is wrong on that cell. |
| B17 | tbdy-seismic.ts:87-90 | HN from the lowest level; BYS 1 blocked | as written | 3.3.1, 3.3.2.2, Ch. 13 | S1 | 3 | UNVERIFIED (match) | With rigid basements the base is the top of the basement walls (3.3.1.1). Stabileo measures from the lowest level and says so in `loads.tr.seismic.note.base`. |
| B18 | inputs.ts:38-40, 48-51 | Default site class when none is chosen | ZC, applied silently | 16.4: site class from site investigation; no default | S1 | 3 | **UNVERIFIED (risky)** | ZC gives lower F1 than ZD (1.5 vs 2.0 at S1 = 0.3). F8. |

### C. TBDY 2018 systems, method and ELF (`tbdy-spectrum.ts:85-154`, `tbdy-seismic.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | tbdy-spectrum.ts:91 | A11 RC high-ductility frames | R 8, D 3, BYS ≥ 3 | Tablo 4.1 | S1, S10 (R 8, D 3) | 5 | UNVERIFIED (match) | |
| C2 | tbdy-spectrum.ts:92-96 | A12–A16 | 7/2.5/≥2; 6/2.5/≥2; 8/2.5/≥2; 7/2.5/≥2; 3/2/single storey ≤ 12 m | Tablo 4.1 | S1 | 3 | UNVERIFIED (match) | All five rows agree. |
| C3 | tbdy-spectrum.ts:97-100 | A21–A24 mixed | 6/2.5/≥4; 5/2.5/≥4; 6/2.5/≥6; 5/2.5/≥6 | Tablo 4.1 | S1 | 3 | UNVERIFIED (match) | |
| C4 | tbdy-spectrum.ts:101-103 | A31–A33 limited | 4/2.5/≥7; 4/2/≥6; 4/2/≥6 | Tablo 4.1 | S1 | 3 | UNVERIFIED (match) | |
| C5 | tbdy-spectrum.ts:104-109 | C11–C16 steel high | 8/3/≥3; 8/2.5/≥2; 5/2/≥4; 8/3/≥2; 6/2.5/≥2; 4/2/single | Tablo 4.1 | S1, S11 hb 2 (reprints C11–C16) | 5 | UNVERIFIED (match) | |
| C6 | tbdy-spectrum.ts:110-114 | C21, C22, C31–C33 | 6/2.5/≥4; 5/2/≥4; 4/2.5/≥7; 3/2/=8; 4/2/≥7 | Tablo 4.1 | S1 | 3 | UNVERIFIED (match) | C32 "BYS = 8" is coded as minBys 8: same thing. |
| C7 | tbdy-spectrum.ts:90-115 | Systems offered | A (cast-in-place RC) and C (steel) only | Tablo 4.1 also has B (precast RC, B11–B34), D (light steel), E (masonry), F (timber) | S1 | 3 | OK (gap) | An unknown key is blocked by name (tbdy-seismic.ts:51). |
| C8 | tbdy-spectrum.ts:91,101 | Ct of RC frames (A11, A31) | 0.1 | 4.7.3.4(a) | S1, S10 (0.1·9^0.75) | 5 | UNVERIFIED (match) | |
| C9 | tbdy-spectrum.ts:104-114 | Ct of steel frames and braced frames (C11–C13, C31–C33) | 0.08 | 4.7.3.4(a) | S1 | 3 | UNVERIFIED (match) | |
| C10 | tbdy-spectrum.ts:92-93,102 | Ct of wall-only RC systems (A12, A13, A32) | null → blocked unless typed | 4.7.3.4(b), Denk. 4.28a/b (Ct = 0.1/√At ≤ 0.07) | S1 | 3 | UNVERIFIED (match) | Correct: needs wall areas. |
| C11 | tbdy-spectrum.ts:94-100,103,107-111 | Ct 0.07 for frame–wall, mixed, single-storey and C14/C15/C21/C22 | 0.07 | 4.7.3.4(a) "diğer tüm binalarda 0.07" | S1 | 3 | UNVERIFIED (match) | C14/C15/C21/C22 may be all-steel (frames + steel braces), for which (a) gives 0.08. 0.07 gives a shorter period, which is conservative for T > TB. |
| C12 | tbdy-spectrum.ts:120 | Single-storey systems (A16, C16) | refuse if > 1 storey or HN > 12 m | Tablo 4.1 rows A16, C16 | S1, S11 | 5 | UNVERIFIED (match) | |
| C13 | tbdy-spectrum.ts:121 | Minimum BYS per system | refuse if BYS < minBys | Tablo 4.1, 4.3.1 | S1 | 3 | UNVERIFIED (match) | |
| C14 | tbdy-spectrum.ts:122 | Limited systems not in DTS 1a…4a | refuse | 4.3.4.1(a) | S1, S12 1 | 4 | UNVERIFIED (match) | |
| C15 | tbdy-spectrum.ts:123 | A31/C31 only in DTS 3 and 4 | refuse in DTS 1, 2 | 4.3.4.3 | S1, S12 | 4 | UNVERIFIED (match) | 4.3.4.3 also classes joist-slab frames without walls as limited ductility. The user has to choose the system; Stabileo cannot see it. |
| C16 | tbdy-spectrum.ts:124 | Mixed systems in DTS 1a, 2a | refused when **BYS ≥ 6** | 4.3.4.1(b): mixed systems may not be used where **BYS ≤ 6** and DTS = 1a or 2a | S1 (printed "BYS 6≤", the same glyph order the PDF uses for 4.7.3.3 "BYS 6≥" = BYS ≥ 6), S12 1 ("BYS ≤ 6") | 4 | **MISMATCH** | The inequality is reversed. F2. |
| C17 | (missing) | A21, A22, C21, C22 may go down to BYS ≥ 2 in DTS 4 | not implemented: refused below BYS 4 | 4.3.1.2 | S1 | 3 | **MISMATCH (conservative)** | F7. |
| C18 | tbdy-seismic.ts:92-95 | Both axes checked, each with its system | both refused separately | 4.3.4.2: both directions must have the same ductility level; R and D may differ | S1 | 3 | UNVERIFIED (gap) | A high-ductility X with a mixed or limited Y is not caught. F10. |
| C19 | (missing) | (4/5)R where one wall takes > 1/3 of M0 or the edge walls take < 1/6 (DTS 1–2) | not applied | 4.3.2.4 | S1, S13 1 | 4 | OK (gap) | Needs analysis results. Worth a note in the derivation. |
| C20 | (missing) | Dual systems: wall share of M0 between 40 % and 75 % (Denk. 4.2), mixed ≥ 75 % (4.3) | not checked | 4.3.4.5–4.3.4.7 | S1 | 3 | OK (gap) | Needs analysis results. |
| C21 | (missing) | Rigid-basement lower part R/I = 2.5, D = 1.5 | not applied | 4.3.2.3 | S1, S13 | 4 | OK (gap) | |
| C22 | tbdy-spectrum.ts:128-132 | ELF permitted by Tablo 4.4 | regular (ηbi ≤ 2, no B2): BYS ≥ 4 (DTS 1–2) / ≥ 5 (3–4); otherwise ≥ 5 / ≥ 6 | Tablo 4.4 | S1 | 3 | UNVERIFIED (match) | |
| C23 | inputs.ts:38-39; tbdy-seismic.ts:96-97 | Default `regular: true`, ηbi = 1 | as written | Tablo 4.4, 3.6 | S1 | 3 | UNVERIFIED (risky) | An unchecked default lets ELF run one BYS lower. F9. |
| C24 | tbdy-spectrum.ts:134 | Empirical period allowed: DTS 1–2 with BYS ≥ 6; all DTS 3–4 | as written | 4.7.3.3 | S1 | 3 | UNVERIFIED (match) | Otherwise Tp must be typed (blocked by name). |
| C25 | tbdy-spectrum.ts:136 | TpA = Ct·HN^0.75 | as written | Denk. 4.27 | S1, S10 | 5 | UNVERIFIED (match) | |
| C26 | tbdy-seismic.ts:106 | Typed Tp capped at 1.4·TpA | min(Tp, 1.4 TpA) | 4.7.3.2 | S1, S10 (checks 1.4 TpA) | 5 | UNVERIFIED (match) | |
| C27 | tbdy-spectrum.ts:151-154 | VtE = mt·SaR(Tp) ≥ 0.04·mt·I·SDS·g | as written (weights) | Denk. 4.19 | S1, S9 (eq. 4.9), S10, S11 | 9 | OK | |
| C28 | tbdy-spectrum.ts:142-149 | ΔFN = 0.0075·N·VtE on top; rest by wi·Hi | as written | Denk. 4.21–4.23 | S1, S10, S11 | 7 | OK | |
| C29 | tbdy-spectrum.ts:138 | Live-load mass participation n | storage 0.8; assembly 0.6; residential 0.3 | Tablo 4.3: depo/antrepo 0.80; okul, yurt, spor, sinema, tiyatro, konser, ibadethane, lokanta, mağaza 0.60; konut, işyeri, otel, hastane, **otopark** 0.30 | S1 | 3 | UNVERIFIED (match) | The three values are right. The row tags in the profile are audited in P2. |
| C30 | tbdy-spectrum.ts:140; tbdy-seismic.ts:75 | Snow in the roof mass | 30 % | 4.5.9.2 "kar yüklerinin %30'u" | S1 | 3 | UNVERIFIED (match) | |
| C31 | tbdy-seismic.ts:72-79 | W = G + n·Q (+ roof occupancy's n) + 0.3 S over the levels above the base | as written | Denk. 4.16, 4.20 | S1, S9, S10 | 7 | OK | Not done: n = 1 for fixed equipment in industrial buildings (4.5.9.2). |
| C32 | tbdy-seismic.ts:36-38 | Occupancy without a TBDY group | 'residential' (n = 0.3) | Tablo 4.3 | S1 | 3 | UNVERIFIED (risky, low) | The fallback is the lowest n. It is only reached for keys outside the Turkish table. |
| C33 | tbdy-seismic.ts:23, 137, 162 | Accidental eccentricity: Mt = ±0.05·L⊥·F at each storey | as written | 4.5.10.2(b), (c), Denk. 4.17 | S1, S15 off 3 (EN 1998-1 uses the same 5 %) | 3 | UNVERIFIED (match) | S15 is a sibling code, not a TBDY source; weight not counted. |
| C34 | tbdy-seismic.ts:136-137 | Amplification Dbi = (ηbi/1.2)² for 1.2 < ηbi ≤ 2, else 1 | as written | 4.7.4, Denk. 4.29 | S1 | 3 | UNVERIFIED (risky) | Literal, but at ηbi > 2 (still ELF under Tablo 4.4 row 2) Dbi falls from 2.78 to 1.0. F5. |
| C35 | tbdy-seismic.ts:24, 151-167 | Orthogonal 100/30 | eight E cases per axis pair: ±0.3 cross × ±e | 4.4.2.1, Denk. 4.9 | S1, S15 (EN 1998-1 eq. 4.18/4.19 same 0.30) | 3 | UNVERIFIED (match) | Opposite senses of the main force come from the combination engine (`combination-cases.ts:202-204`, `bothSenses.E`); not audited here. |
| C36 | tbdy-seismic.ts:172 | Note: vertical spectrum needed for spans ≥ 20 m, cantilevers ≥ 5 m, columns on beams, inclined columns in DTS 1–2 | note | 4.4.3.1 | S1 | 3 | UNVERIFIED (match) | |
| C37 | tbdy-seismic.ts:186-199 | Vertical effect: E(Z) ≈ (2/3)·SDS·G, entered as ±0.3·E(Z) on G | 4.11: G·(1 + 0.2 SDS); 4.12: G·(0.9 − 0.2 SDS) | Denk. 4.10, 4.11, 4.12 | S1 | 3 | UNVERIFIED (match) | plan.switch-on.test.ts:100-101 (1.24 D, 0.66 D for SDS 1.2). |
| C38 | (missing) | Drift limit λ·δmax/h ≤ 0.008κ (rigid infill) or 0.016κ; κ = 1 RC, 0.5 steel; δ = (R/I)·Δ without the 1.4 TpA cap and the minimum shear | not checked | 4.9.1, Denk. 4.32–4.34 | S1, S12 | 4 | OK (gap) | λ = DD-3/DD-2 spectral ratio. Drifts from Stabileo's E cases include the minimum shear, so they would overestimate (4.9.1.1). |
| C39 | (missing) | Second-order indicator θII ≤ 0.12·D·Ch/R | not checked | 4.9.2, Denk. 4.35–4.36 | S1 | 3 | OK (gap) | |

### D. Combinations (`ts500-combinations.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| D1 | :50 | 1.4G + 1.6Q (Q = L, Lr or S) | as written | TS 500 Denk. 6.3 | S5 3P 2, S6 univ 2 | 4 | UNVERIFIED (match) | |
| D2 | :51 | 1.0G + 1.2Q + 1.2T | as written | Denk. 6.4 | S5, S6 | 4 | UNVERIFIED (match) | |
| D3 | :52-61 | 1.0G + 1.3Q + 1.3W; 0.9G + 1.3W | as written | Denk. 6.5, 6.6 | S5, S6 | 4 | UNVERIFIED (match) | `TS500-6.5-0` (G + 1.3W, no Q) is the Q = 0 case of 6.5: harmless. |
| D4 | :69-72 | 1.4G + 1.6Q + 1.6H; 0.9G + 1.6H | as written | Denk. 6.9, 6.10 | S5, S6 | 4 | UNVERIFIED (match) | |
| D5 | :27, :34 | Fluid ×1.4 in every combination that names Q | as written | §6.2.6(e) | S5, S6 | 4 | UNVERIFIED (match) | The module also puts 1.4F into the TBDY seismic combination (`namesQ = true` at :65). TBDY 4.4.4 does not name F. Message `fluidInSeismic` discloses it. |
| D6 | :25, :39 | Service: every factor 1.0, no earthquake | as written | §6.2.6(f) | S5, S6 | 4 | UNVERIFIED (match) | |
| D7 | :38-47; :80 | Snow treated as a live load (Q), never together with Lr | rule | TS 498:1997 Madde 7 "Kar yükü hareketli yük sınıfına girer" | S3 univ 2, S4 (2021 §3.1 keeps snow in the live-load definition) | 4 | UNVERIFIED (match) | Lr and S as alternatives is an interpretation; disclosed (`roofLiveOrSnow`). |
| D8 | :56-58 | Snow with wind: S + W/2 or W + S/2, inside 6.5 | 1.3S + 0.65W and 1.3W + 0.65S | TS 498:1997 9.1 (2021 §12.1) | S3, S4 | 4 | UNVERIFIED (match) | 9.1 covers roofs up to 45°. Above 45° (9.2) the simultaneous case is only needed for drift-prone roofs or heavy-snow regions. Applying 9.1 everywhere is conservative. |
| D9 | :63-68 | G + Q + 0.2S + E (with Lr in Q); 0.9G + H + E | as written | TBDY Denk. 4.11, 4.12 | S1 | 3 | UNVERIFIED (match) | TBDY rules over TS 500 Denk. 6.7/6.8 (TBDY 7.2.2: where the standards differ, the regulation governs). Using TBDY's form is right. |
| D10 | (missing) | Steel buildings with LRFD (YDKT): 1.2G in Denk. 4.11; Q may be halved if ≤ 5.0 kN/m² (not garages or crowded buildings); ASD (GKT) uses Denk. 9.1 | not implemented | TBDY 4.4.4.2(a), 9.2.5.1, 9.2.5.2 | S1, S12 | 4 | **MISMATCH (gap)** | Today Stabileo designs only RC with this family. F6. |
| D11 | :15-18 | Clause refs | TS 500 6.2.6 Denk. 6.3–6.10, (e), (f); TS 498 9.1, 7; TBDY 4.4.4.1 | as listed | S1, S3, S5 | 7 | OK (TS 500, TBDY) / OUTDATED (TS 498 cites) | 2021 numbers: §12.1 and §11. |

### E. TS 498 imposed loads (`ts498-loads.ts`, `ts498-roof.ts`, `partitions.ts:57-61`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| E1 | ts498-loads.ts:25 | β row (a): dwellings, offices | 1, 1, 1, 0.95, 0.88, 0.80, 0.71, 0.65, 0.60, 0.60, 0.60, 0.60 | 1997 Çizelge 8 (2021 Çizelge 7, unchanged) | S3, S4 | 4 | UNVERIFIED (match) | The "% eksiltme" row printed above β has typos in both editions (… 80, 80, 90, 40 …). β is the value to use and it is consistent with the 40 % cap. |
| E2 | ts498-loads.ts:26 | β row (b): light workplaces, workshops, manufacturing, shops | 1, 1, 1, 0.98, 0.94, 0.90, 0.86, 0.83, 0.80, 0.80, 0.80, 0.80 | same | S3, S4 | 4 | UNVERIFIED (match) | 20 % cap. |
| E3 | ts498-loads.ts:28-31 | Row choice | residential/office → (a); other reducible → (b) | Madde 13 (a), (b) | S3, S4 | 4 | UNVERIFIED (match) | `tr_shop_small` (shops ≤ 50 m² in dwellings) gets row (b): conservative. |
| E4 | ts498-loads.ts:33, 38 | Elements reduced | columns only | Madde 13: columns, tie beams, shear walls, foundation walls "and similar", and the soil pressure under them | S3, S4 | 4 | UNVERIFIED (match, partial) | Walls and foundations are not reduced: conservative. |
| E5 | ts498-loads.ts:39-40 | No reduction for ≤ 3 floors | as written | Madde 13 "en az üç tam kattan fazla" | S3, S4 | 4 | UNVERIFIED (match) | |
| E6 | ts498-loads.ts:43 | Beyond 12 floors | last value (0.60 / 0.80) | Çizelge 8 stops at 12 | S3, S4 | 4 | UNVERIFIED (match) | The caps make this exact. |
| E7 | ts498-loads.ts:37; json `noReduction` | Not reducible: heavy industry, manufacturing, storage; anything outside (a)/(b) | rows flagged | Madde 13 | S3, S4 | 4 | UNVERIFIED (match) | Hospitals, schools, assembly are not listed as reducible, so flagging them is right. |
| E8 | ts498-roof.ts:6-8 | Roof used only for maintenance | Lr = 0 (snow governs) | 1997 Çizelge 7 (2021 Çizelge 6) row 2, "Zaman zaman kullanılan çatılar", roofs horizontal or up to 1/20: **2.0 kN/m²**. No value for steeper roofs. | S3, S4 | 4 | **UNVERIFIED (risky)** | A flat roof reached for maintenance is plausibly "occasionally used". In a no-snow location the roof carries no variable load at all. F4. |
| E9 | partitions.ts:57-61 | Light partitions | user's value, else 0 | 1997 0.2.1 (2021 §3.1): light non-load-bearing partitions are a live load; no value given | S3, S4 | 4 | UNVERIFIED (match) | Turkish practice usually models infill walls as dead load. |
| E10 | family.ts:22 | Dead loads | TS ISO 9194 | 1997 Madde 1.1–1.7 (2021 §5.1–5.7, plus TS EN 1991-1-1 Annex A for what TS ISO 9194 lacks) | S3, S4 | 4 | UNVERIFIED (match) / OUTDATED (cite) | |

### F. TS 498 snow (`ts498-snow.ts`, `inputs.ts:12-19`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| F1 | inputs.ts:12; ts498-snow.ts:9-15 | Zones and Pk0 table | 4 zones (I–IV) × 9 altitude rows, 0.75–1.60 kN/m² | 1997 Çizelge 4 (values identical) | S3 | 2 | **OUTDATED EDITION** | 2021 Çizelge 3 has **9 zones** (0.75–1.60 kN/m²) and a new province/district list (Ek 1). Example: Bursa Osmangazi was zone IV (0.75 kN/m² at ≤ 200 m) and is zone 9 (0.85 kN/m²); Ankara Çankaya was II, is 4. F1. |
| F2 | ts498-snow.ts:19 | Above 1000 m | 1000 m value ×1.10 up to 1500 m, ×1.15 above | 1997 Çizelge 4 row 5; same text in 2021 Çizelge 3 | S3, S4 | 4 | UNVERIFIED (match) | At exactly 1500 m ours gives 1.10, as "1500 m'ye kadar" reads. |
| F3 | ts498-snow.ts:20 | Between altitude rows | next row up | Çizelge 4 gives rows only | S3 | 2 | UNVERIFIED (match) | Conservative. |
| F4 | ts498-snow.ts:24-31 | Slope factor m = 1 − (α − 30°)/40°, truncated to Çizelge 3's two decimals; 1 if sliding is prevented | as written | 1997 Madde 7, Çizelge 3 | S3 | 2 | **OUTDATED EDITION** | Matches 1997 exactly (31° → 0.97, 45° → 0.62, 69° → 0.02, 70° → 0). 2021 §11 replaces it with TS EN 1991-1-3: μ1 = 0.8 for 0–30°, 0.8(60 − α)/30, 0 at 60°, plus drift and unbalanced cases. |
| F5 | ts498-snow.ts:58, 64 | Pk on the plan projection | `frame: 'projected'` | 1997 Madde 7 "çatı alanının plandaki düzgün yayılı yükü" | S3 | 2 | UNVERIFIED (match) | |
| F6 | ts498-snow.ts:36 | No-snow locations | 0 | 1997 Madde 7 and Çizelge 4 note | S3, S4 | 4 | UNVERIFIED (match) | |
| F7 | ts498-snow.ts:81 | Uniform load only | note `uniformOnly` | 1997: special roofs by test (8.1); 2021: TS EN 1991-1-3 load arrangements | S3, S4 | 4 | OUTDATED EDITION | Disclosed for 1997; under 2021 the drift and unbalanced cases are required. |

### G. TS 498 wind (`ts498-wind.ts`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| G1 | :8 | q by height above ground | 0–8 m 0.5; to 20 m 0.8; to 100 m 1.1; > 100 m 1.3 kN/m² | 1997 Çizelge 5 (2021 Çizelge 4, unchanged) | S3, S4 | 4 | UNVERIFIED (match) | Rows printed 0–8, 9–20, 21–100: the code closes the gaps at 8 and 20 m. Values = v²/1600 with v = 28, 36, 42, 46 m/s. |
| G2 | :9, :13-16 | High, steep slope | q = 1.1 kN/m² (taken as a floor: max(q, 1.1)) | 1997 Çizelge 5 note | S3, S4 | 4 | UNVERIFIED (match) | Keeping 1.3 above 100 m is a sensible reading. |
| G3 | :10-11 | Force coefficient C (pressure + suction) | 1.2 general; 1.6 tower | Çizelge 6 1.1.1 a, b | S3, S4 | 4 | UNVERIFIED (match) | |
| G4 | :54 | Tower test | h ≥ 5 × mean plan width | Çizelge 6 note (*) | S3, S4 | 4 | UNVERIFIED (match) | |
| G5 | :18-24, :28-41 | W = C·Σ qi·Ai by storey bands | as written | 11.2.1 footnote | S3, S4 | 4 | UNVERIFIED (match) | Test ts498.switch-on.test.ts:22-31. |
| G6 | :84 | Not generated: roof and cladding pressures, Cp, the +1/4 for individual members, open buildings (1.2) | note | 11.2.3, Çizelge 6 1.1.2, 1.2 | S3, S4 | 4 | OK (gap disclosed) | |
| G7 | :59 | Clause refs | 11.2, Çizelge 5, 6 | 2021: 14.2, Çizelge 4, 5 | S4 | 2 | OUTDATED (cites) | |

### H. Occupancy profile (`ts498-1997.json`)

| # | file:line | What | Ours | Code clause | Sources | W | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| P1 | json:25-55 | Çizelge 7 values (31 rows) | attic rooms 1.5; occasionally used roofs, dwellings, offices, shops ≤ 50 m² in dwellings, hospital rooms 2.0; roof terraces/gardens, hospital kitchens/exam rooms, classrooms, dormitories, amphitheatres, dwelling stairs 3.5; mosques, theatres, sport/dance/exhibition halls, fixed-seat stands, meeting/waiting rooms, shops, restaurants, libraries, archives, light workshops, large kitchens, slaughterhouses, bakeries, barns, balconies ≤ 10 m², public corridors and stairs 5.0; stands without fixed seats 7.5; garages (≤ 2.5 t) 5.0 | 1997 Çizelge 7; 2021 Çizelge 6 (same values) | S3, S4, S12 1 (residential, office, hospital, classroom, corridor rows) | 5 | UNVERIFIED (match) | Every row agrees. 2021 adds to balconies over 10 m² "0.35 kN/m² per m²" more; not implemented (F1). |
| P2 | json:55 | `tr_garage_2_5t` mass group | "assembly" (n = 0.6) | TBDY Tablo 4.3 lists **otopark** under 0.30 | S1 | 3 | **MISMATCH** (conservative) | F3. |
| P3 | json:44 | `tr_library` mass group | "assembly" (0.6) | Tablo 4.3 does not name libraries; stacks are storage-like (0.80) | S1 | 3 | UNVERIFIED (risky, low) | Reading rooms 0.6, stacks 0.8. Note it, or offer both rows. |
| P4 | json:25-54 | Other mass groups | dwellings, offices, hospitals, workshops, balconies 0.3; schools, dormitories, assembly, shops, restaurants, kitchens, public corridors/stairs 0.6; archive 0.8 | Tablo 4.3 | S1 | 3 | UNVERIFIED (match) | Slaughterhouses, bakeries, barns as "işyeri" 0.3 is a reasonable reading. |
| P5 | json:9; json:15 | Maturity and notes | provisional; "use" tag = TBDY group | — | — | — | OK | |
| P6 | json:13 | Source entry | TS 498 1997, kind official | — | S4 | 2 | OUTDATED EDITION | F1. |

### I. Tests (`__tests__`)

| # | file:line | What | Verdict | Note |
|---|---|---|---|---|
| T1 | tbdy.switch-on.test.ts:2-4 | Cites the official Resmî Gazete PDF | OK | The URL works (downloaded for this audit). |
| T2 | tbdy.switch-on.test.ts:69 | `mixedInA` asserted at BYS 6 | OK as far as it goes | Both readings refuse BYS 6, so the test does not catch the reversed inequality (C16). Add BYS 5 (refuse) and BYS 7 (allow). |
| T3 | ts498.switch-on.test.ts:1-3 | Cites the ITU copy of TS 498:1997 | OUTDATED EDITION | F1. |
| T4 | plan.switch-on.test.ts:80-93 | W = Σ(G + 0.3Q) + 0.3·0.95·3·22 (snow) | OK | Consistent with C30, C31. |
| T5 | combinations.switch-on.test.ts | TS 500 / TBDY labels | OK | Matches D1–D9. |

**Counts.** 111 rows: A1–A13, B1–B18, C1–C39, D1–D11, E1–E10, F1–F7, G1–G7, P1–P6. Tests are not counted. A row with a split verdict counts once, under its first verdict (A3 and D11 under OK, A6 and E10 under UNVERIFIED).

| Verdict | Count | Rows |
|---|---|---|
| OK | 26 | Includes 7 "OK (gap)" rows (C7, C19, C20, C21, C38, C39, G6), where the code asks for something Stabileo does not do and Stabileo says so or blocks |
| MISMATCH | 5 | A9, C16, C17, D10, P2 |
| UNVERIFIED | 72 | Of these, 7 are risky: B10, B18, C23, C32, C34, E8, P3. Most of the rest match every source read and fall short of weight 6 only because the official TS 498/TS 500 texts are paid, or because TBDY tables have just one reprint besides the official text |
| OUTDATED EDITION | 8 | A2, A4, A7, F1, F4, F7, G7, P6 |

---

## 2. FINDINGS

Ordered by severity.

### F1. TS 498:1997 is superseded by TS 498:2021 — OUTDATED EDITION (high for snow, low elsewhere)
- **Where:** family.ts:20-46; refs.ts:7; roles.ts:251-253; ts498-1997.json:7, 13; inputs.ts:12; ts498-snow.ts:9-31; all TS 498 clause labels.
- **What is current:** TS 498:2021 (TSE, September 2021, "TS 498:1997 yerine", Technical Board 30-09-2021) (S4). TBDY 2018 Tablo 1.1 cites TS 498 without a date, and TBDY 1.5 says an undated reference takes the latest edition (S1). So designs under TBDY use TS 498:2021. Weight 6 (S1 3, S4 2, S12 1).
- **What changed:**
  - Snow (§11, Çizelge 3, Ek 1): 9 zones instead of 4, new district list, and the roof load is found with TS EN 1991-1-3 (shape coefficients μ, drift and unbalanced cases). Lattice, light-steel and space-frame roofs use TS EN 1991-1-3 Annex E Table E.1 for the most critical value. The text prints "TS EN 1191-1-3", an obvious typo for 1991-1-3.
  - Balconies over 10 m²: 0.35 kN/m² added "for each m²" over 10 m² (2021 Çizelge 6 row 4). The wording is ambiguous; not verified how it is applied in practice.
  - Dead loads: TS EN 1991-1-1 Annex A for materials not in TS ISO 9194.
  - Wind: same Çizelge 4 and 5 values. Buildings or roof shapes the clause does not cover go to TS EN 1991-1-4.
  - Live loads (Çizelge 6), reduction (Çizelge 7) and the snow + wind rule (§12.1): same values. Clauses renumbered.
- **Consequence:** zone choices from the 1997 list can be wrong under 2021, and the roof factor differs. On a flat roof 1997 gives 1.0·Pk0. 2021 gives μ1 = 0.8 times the new Sk, before drift. Example: a flat roof in Bursa Osmangazi at 150 m: 1997 0.75 kN/m², 2021 0.8 × 0.85 = 0.68 kN/m², plus the drift cases 1997 never asked for. Where 2021 raised zones (8–9 at low altitude: 0.80–0.85 against 0.75), uniform loads on steep roofs go up.
- **Smallest fix:** keep the 1997 module as a legacy edition. Add a `ts498-2021` profile: wind and live tables copied (values unchanged), clause numbers updated, snow as Sk(zone 1–9, altitude) feeding the EN 1991-1-3 roof machinery already in `codes/eurocode` (μ1, drift), and the Ek 1 district list as data. Bind the Turkish stack to 2021 by default. Until then, say in the snow derivation that TS 498:2021 governs and that the result follows 1997.

### F2. Mixed-ductility systems in DTS 1a/2a: the BYS limit is reversed — MISMATCH (medium-high, unconservative)
- **Where:** tbdy-spectrum.ts:124 `if (s.ductility === 'mixed' && bys >= 6 && (dts === '1a' || dts === '2a')) return 'mixedInA';`
- **Correct:** TBDY 4.3.4.1(b): in buildings with **BYS ≤ 6** and DTS 1a or 2a, mixed systems (A21–A24, C21, C22) may not be used (S1; S12 states "BYS ≤ 6"). The PDF prints the inequality glyph after the number ("BYS 6≤"), the same way it prints 4.7.3.3 ("BYS 6≥" = BYS ≥ 6), which the module reads correctly at line 134.
- **Consequence:** for BKS 1 buildings (hospitals, schools, dormitories) in high seismicity, Stabileo **accepts** mixed systems at BYS 4–5 (HN 17.5–42 m in DTS 1a/2a), which TBDY forbids. It **refuses** them at BYS 7–8 (HN ≤ 10.5 m), where TBDY allows them. With A23/A24 (minimum BYS 6) the only legal place, BYS 7–8, is refused.
- **Smallest fix:** `bys <= 6`. Add test cases at BYS 5 (refused) and BYS 7 (allowed).

### F3. Parking takes n = 0.6 instead of 0.3 — MISMATCH (low, conservative)
- **Where:** ts498-1997.json:55 `tr_garage_2_5t … "tags": {"use": "assembly"}`.
- **Correct:** TBDY Tablo 4.3 puts "otopark" with dwellings, offices, hotels and hospitals at n = 0.30 (S1).
- **Consequence:** the live share of the mass doubles on parking floors. For a 5.0 kN/m² garage floor, 3.0 instead of 1.5 kN/m² enters W. Base shear and storey forces go up (conservative); the mass distribution and periods shift.
- **Smallest fix:** `"use": "residential"` on that row (the group's label is "konut, işyeri, otel, hastane, otopark").

### F4. A flat roof used only for maintenance gets no imposed load — UNVERIFIED (risky, medium)
- **Where:** ts498-roof.ts:6-8 (`lr: 0`), used for every roof whose use is "maintenance" (load-plan.ts:836-871).
- **Code:** 1997 Çizelge 7 row 2 (2021 Çizelge 6 row 2): "zaman zaman kullanılan çatılar", roofs horizontal or sloped up to 1/20, 2.0 kN/m². No value is given for steeper roofs (S3, S4).
- **Consequence:** a flat roof (≤ 1/20 ≈ 2.9°) modelled as "maintenance" gets only snow, ≥ 0.75 kN/m², instead of 2.0 kN/m². In a no-snow location (Madde 7) it carries no variable load at all. Whether "occasionally used" includes maintenance access is not stated, but the table offers nothing lighter for flat roofs.
- **Smallest fix:** for roofs with slope ≤ 5 % (1/20), apply `tr_roof_occasional` (2.0 kN/m²) or block with a message asking for the roof occupancy. Keep Lr = 0 with the snow note for steeper roofs.

### F5. Torsional amplification drops to 1 above ηbi = 2 — UNVERIFIED (risky, medium)
- **Where:** tbdy-seismic.ts:136 `const dbi = eta > 1.2 && eta <= 2 ? (eta / 1.2) ** 2 : 1;`
- **Code:** 4.7.4 defines Dbi = (ηbi/1.2)² only "for 1.2 < ηbi ≤ 2.0". Tablo 4.4 row 2 still allows the ELF method for buildings with ηbi > 2 (BYS ≥ 5 in DTS 1–2, ≥ 6 in DTS 3–4) (S1). The text is silent on Dbi above 2.
- **Consequence:** at ηbi = 2.0 the eccentricity is 5 % × 2.78 = 13.9 %. At ηbi = 2.01 it falls back to 5 %: a strongly irregular building gets about a third of the torsion of a milder one.
- **Smallest fix:** for ηbi > 2 either block the ELF path and ask for modal analysis (safest), or cap Dbi at (2/1.2)² = 2.78 with a message. ASCE 7 §12.8.4.3 uses the same (δmax/1.2δavg)² with a cap of 3.0 (not re-read here).

### F6. No 1.2G for steel buildings designed with LRFD — MISMATCH (gap; low today, medium when steel design arrives)
- **Where:** ts500-combinations.ts:63-68.
- **Code:** TBDY 4.4.4.2(a): with YDKT (LRFD) steel design, G becomes 1.2G in Denk. 4.11. TBDY 9.2.5.1 allows Q × 0.5 when Q ≤ 5.0 kN/m², except in garages and crowded buildings. GKT (ASD) uses Denk. 9.1 (S1).
- **Consequence:** none while only RC is designed. A future steel design reading these combinations would be under-loaded by 0.2G in 4.11.
- **Smallest fix:** make the basis module take the design material. For steel LRFD use 1.2 on D in TBDY-4.11 (and offer the 0.5Q variant when eligible).

### F7. A21/A22/C21/C22 refused below BYS 4 even in DTS 4 — MISMATCH (low, conservative)
- **Where:** tbdy-spectrum.ts:97-98, 110-111, 121.
- **Code:** 4.3.1.2: for these four systems, limited to DTS 4 buildings, the permitted height class may be raised to BYS ≥ 2 (S1).
- **Consequence:** valid tall DTS 4 buildings are blocked by name.
- **Smallest fix:** in `systemRefusal`, take minBys = 2 for those keys when the DTS starts with "4".

### F8. Default site class ZC applied silently — UNVERIFIED (risky, medium)
- **Where:** inputs.ts:38-40, merged by `seismicInputOf` (inputs.ts:48-51).
- **Code:** TBDY 16.4 requires the site class from site investigation. There is no default (ASCE 7 uses D when unknown, us-loads audit SP9).
- **Consequence:** a user who never chooses gets ZC. With S1 = 0.3, F1 is 1.5 on ZC against 2.0 on ZD, so SD1 and long-period forces are 25 % lower than on ZD. The derivation prints the soil but no assumption flag.
- **Smallest fix:** require the soil class (block like SS/S1), or default to ZD and report it as an assumption.

### F9. `regular: true` by default — UNVERIFIED (risky, low)
- **Where:** inputs.ts:39; tbdy-seismic.ts:97.
- **Consequence:** an unchecked building is treated as free of B2 and torsional irregularity. ELF is then allowed one BYS lower (Tablo 4.4), and Dbi = 1.
- **Smallest fix:** report "regular" as an assumption in the derivation, or default to false.

### F10. Different ductility levels in X and Y not refused — UNVERIFIED (gap, low)
- **Where:** tbdy-seismic.ts:50, 92-95.
- **Code:** 4.3.4.2: both directions must have the same ductility level; R and D may differ.
- **Smallest fix:** refuse when `sysX.ductility !== sysY.ductility`.

### F11. Seismic dialog defaults use pre-2018 or foreign vocabulary — MISMATCH (labels, low)
- **Where:** family.ts:55 `{ zone: 4, site: 'SD', group: 'B' }`.
- **Consequence:** if the dialog shows them, a Turkish user sees a "zone", an ASCE-style site letter and a group that TBDY 2018 does not have.
- **Smallest fix:** map them to soil 'ZC'/'ZD', BKS 3, or hide them for the TBDY module.

### F12. The DD level of SS and S1 is not stated — UNVERIFIED (low)
- **Where:** inputs.ts:24-25; tbdy-seismic.ts:48.
- **Code:** force design uses DD-2 (2.2.2, 3.2, 4.4.1). TDTH reports give DD-1 to DD-4 side by side.
- **Smallest fix:** label the inputs "DD-2 (475 years)".

Also noted, no action needed: TS 500 edition label without T1–T3 (A1, A3); 1.4F inside the seismic combination (D5, disclosed); 0.07 for all-steel C14/C15 (C11, conservative); library mass group (P3).

---

## 3. COVERAGE

### 3.1 TS 498 — design loads for buildings (TSE; 1997, superseded by 2021)

**Scope.** Characteristic ("hesap değeri") loads for load-bearing members of dwellings, offices, public buildings, schools, hospitals, sports and entertainment buildings, garages, in any material. Excluded: bridges, hydraulic structures, industrial structures with significant dynamic effects, transmission lines. Temperature, shrinkage and earthquake come from the material standards and regulations (1997 0.3 NOTE; 2021 §1 NOTE).

| Part (1997 clause / 2021 clause) | Content | Inputs | Output | Stabileo |
|---|---|---|---|---|
| Definitions (0.2 / 3) | live load includes people, furniture, light partitions, storage, machines, cranes, wind, snow; dead load | — | — | yes (snow as live: D7; partitions: E9) |
| Dead loads (1 / 5) | densities and self-weights by TS ISO 9194 Annex A/B (2021: + TS EN 1991-1-1 Annex A) | materials | kN/m³, kN/m² | yes, user-entered (not tabulated) |
| Cohesionless soils (2, Çizelge 1 / 6, Çizelge 1) | γ natural/saturated/submerged, φ by soil type and density | soil class, density | γ, φ | no |
| Cohesive soils (3, Çizelge 2 / 7) | γ, φ', c', cu by plasticity and consistency | soil | γ, φ', c', cu | no |
| Limits of use, wall friction δ = 2/3 φ or 1/3 φ, earth-pressure width (4–6 / 8–10) | rules for earth pressure | wall roughness, element width | δ, design width | no (H is user-entered) |
| Snow (7–8, Çizelge 3–4, Ek 1 / 11, Çizelge 3, Ek 1–2) | 1997: Pk0 by zone I–IV and altitude, Pk = m·Pk0, m = 1 − (α−30)/40; 2021: Sk by zone 1–9 and altitude, roof by TS EN 1991-1-3 | zone, altitude, slope | Pk / S on plan | partly: 1997 uniform only (F1) |
| Snow + wind (9 / 12) | Pk + W/2 or W + Pk/2 for roofs ≤ 45° | — | combination rule | yes (D8) |
| Ice (10 / 13) | 3 cm of ice at γ = 7 kN/m³ above 400 m where icing is expected | altitude, exposure | kN/m² | no |
| Wind (11, Çizelge 5–6 / 14, Çizelge 4–5) | W = Cf·q·A; q by height band (0.5/0.8/1.1/1.3); C = 1.2 general, 1.6 towers, ×sin α on inclined faces, open buildings, free-standing walls 1.6, frames and walls in series; members ×1.25 | height, geometry | storey forces, pressures | partly: building storey forces (G1–G5); no roof, cladding, open buildings, inclined faces |
| Uniform imposed loads (12, Çizelge 7 / 15, Çizelge 6) | 1.5–7.5 kN/m² by use; stair note | occupancy | kN/m² | yes (P1) |
| Live-load reduction (13, Çizelge 8 / 16, Çizelge 7) | β by floors carried: (a) dwellings/offices to 0.60, (b) light work/shops to 0.80; none for heavy industry, storage | floors carried, occupancy | reduced load | partly: columns only (E4) |
| Snow zones by district (Ek 1 / Ek 1) and snow map (Ek 2) | lists | location | zone | no (user picks the zone) |

### 3.2 TBDY 2018 — Türkiye Bina Deprem Yönetmeliği (AFAD; RG 30364 mükerrer, 18-03-2018; in force 01-01-2019)

**Scope (1.1).** Earthquake design of new buildings and assessment/retrofit of existing ones, in cast-in-place and precast RC, steel, light steel, masonry and timber. Special chapters for tall buildings (BYS 1), isolated buildings and existing buildings. Active/passive control other than isolation is excluded.

| Chapter | Content | Key inputs | Key outputs/checks | Stabileo |
|---|---|---|---|---|
| 1 General | scope, design supervision, test-based design (TS EN 1990 Annex D), referenced standards (Tablo 1.1) | — | — | n/a |
| 2 Ground motion | TDTH hazard maps (coordinate-based, tdth.afad.gov.tr); DD-1 2475 yr, DD-2 475 yr, DD-3 72 yr, DD-4 43 yr; SS, S1 at VS30 = 760 m/s; FS, F1 (Tablo 2.1–2.2); horizontal spectrum (Denk. 2.2, TL = 6 s); displacement spectrum; vertical spectrum (Denk. 2.5, 0.8·SDS plateau); site-specific spectra; time histories; accelerometers | coordinates, site class | Sae(T), SaeD(T) | partly: horizontal spectrum from typed SS, S1 (B2–B12); no vertical spectrum, no site-specific |
| 3 Classification | BKS and I (Tablo 3.1); DTS (Tablo 3.2); building base and HN; BYS (Tablo 3.3); performance levels and targets (KK, SH, KH, GÖ; Tablo 3.4–3.5); irregularities A1–A3, B1–B3 (Tablo 3.6) with ηbi, ηci, ηki | use, SDS, height, plan/elevation | classes, design approach | partly: I, DTS, BYS (B13–B17); irregularity typed as ηbi and "regular" |
| 4 Force-based design (linear) | Ra(T) (Denk. 4.1); capacity design; systems, R, D, permitted BYS (Tablo 4.1, A–F); ductility rules (4.3.4); SaR (4.8); 100/30 (4.9); vertical E(Z) (4.10); combinations (4.11–4.12, steel 4.4.4.2); modelling (cracked stiffness Tablo 4.2, masses 4.16 with n of Tablo 4.3, 30 % snow, accidental eccentricity 5 %); method choice (Tablo 4.4); ELF (4.19–4.29); modal methods (4.8, EK 4B); drift (4.32–4.34); second order (4.35–4.36); design forces and foundations (4.10) | system, masses, geometry | base shear, storey forces, combinations, drift and θ checks | partly: ELF, mass, torsion, 100/30, vertical, combinations (C1–C37, D9); not modal, drift, second order, Tablo 4.2 stiffness (analysis side) |
| 5 Deformation-based design (nonlinear) | pushover, nonlinear time history, material models (EK 5A), acceptance limits | — | — | no |
| 6 Non-structural elements | equivalent loads, displacement limits | — | — | no |
| 7 Cast-in-place RC | C25 minimum (7.2.5.1), B420C/B500C; TS 500 assumptions mandatory (7.2.4); high/limited ductility columns, beams, joints, walls; slabs; drawings | — | detailing checks | no (RC design is done to other codes) |
| 8 Precast RC | connections MFB/MAB, diaphragms | — | — | no |
| 9 Steel | combinations with ÇYTHYE (9.2.5), frames, braced frames, BRB, connections | — | — | no |
| 10 Light steel; 11 Masonry; 12 Timber | system rules, simple checks | — | — | no |
| 13 Tall buildings (BYS 1) | performance-based design | — | — | blocked by name (B17) |
| 14 Isolated buildings | design of isolation units and superstructure | — | — | no |
| 15 Existing buildings | assessment and strengthening | — | — | no |
| 16 Soils and foundations | site classes ZA–ZF (Tablo 16.1, VS30, N60, cu), site response, liquefaction, foundation design | soil data | site class | partly: class typed |
| 17 Simple regular RC buildings | simplified rules | — | — | no |

### 3.3 TS 500:2000 — design and construction of reinforced concrete structures (TSE; with T1:2001, T2:2002, T3:2014)

Stabileo does not design to TS 500. Coverage map:

| Chapter | Content (key values) | Stabileo |
|---|---|---|
| 0 Scope | RC buildings and structures; not above C50 (TBDY 7.2.4 sends C50+ to TS EN 1992-1-1) | no |
| 1 Notation; 2 Documents | — | n/a |
| 3 Materials | classes C16–C50 (Tablo 3.1, fck, fctk, Ec); Ecj = 3250√fckj + 14000 MPa (Denk. 3.2); steels S220, S420, S500 (TS 708) | no |
| 4 Preparation; 5 Formwork | concrete placing, curing, cover, formwork loads and stripping times | no |
| 6 Design principles | limit states; γmc = 1.5 (1.4 precast, 1.7 poor quality control), γms = 1.15; load combinations §6.2.6 (Denk. 6.3–6.10); analysis, redistribution, live-load patterning (6.3.3) | combinations only (D1–D8) |
| 7 Flexure and axial | εcu = 0.003; block 0.85fcd over k1·c, k1 = 0.85 (≤ C25) down to 0.70 (C50); ρ − ρ' ≤ 0.85ρb; column limits; slenderness (moment magnifier) | no |
| 8 Shear and torsion | Vcr, Vd ≤ 0.22fcd·bw·d; punching; corbels; deep beams | no |
| 9 Anchorage and detailing | development, splices, hooks, bending, spacing | no |
| 10 Footings | strip and isolated footings; cover ≥ 50 mm; sizing with all factors 1.0 | no |
| 11 Slabs | one-way and two-way, ribbed; minimum ratios (0.002 S420/S500 one-way) | no |
| 12 Walls | dimensions, reinforcement | no |
| 13 Serviceability | deflection and crack control | no |
| 14 Strength of existing buildings | analytical assessment and load testing (0.85(1.4G + 1.6Q) criterion) | no |

---

## 4. RELATIONS

### 4.1 Lineage and current editions

- **TBDY 2018** replaced the 2007 regulation (DBYBHY 2007, RG 26454), which TBDY art. 4 repealed (S12). It moved from four seismic zones to the coordinate-based TDTH maps (S1 2.1; S20). The four-level hazard scheme and the spectrum shape follow the US NEHRP / ASCE 7 approach (below). R with a separate overstrength D, capacity design and the ductility classes keep the Turkish 1998/2007 framework. ΔFN = 0.0075·N·VtE also comes from the 2007 code (not re-read here). No newer edition is in force as of 29-11-2026 (Status at top; not verified beyond S2, S12, S22).
- **TS 498** dates from 1987 (TS 498:1987 + T1:1997 merged into the 1997 second printing, S3 cover and foreword). Its tables are older than the Eurocodes. The 2021 revision keeps the tables and points to the Eurocodes for snow, missing materials and missing wind cases (S4).
- **TS 500:2000** (first printing February 2000, English translation 2003, S7) uses the CEB/ACI limit-state approach. TBDY 7.2.4 makes its assumptions compulsory for seismic RC design up to C50; above C50, TS EN 1992-1-1 (S1).
- **Siblings adopted in Turkey:** TS EN 1990, TS EN 1991-1-1/-1-3/-1-4, TS EN 1992-1-1, TS EN 1993-1-3, TS EN 1995-1-1, TS EN 1996-1-1 (TBDY Tablo 1.1; TS 498:2021 §2). No Turkish national annex text was read. A web source claims that the TS EN 1991-1-3 national annex still uses the four 1997 zones (not verified).

### 4.2 TBDY 2018 against ASCE 7 / NEHRP

| Item | TBDY 2018 | ASCE 7 | Comment |
|---|---|---|---|
| Hazard used for design forces | DD-2 = 475-yr spectral values **directly** (2.2.2, 4.4.1) | 2/3 × MCER (risk-targeted, about 2475 yr) (us-loads SP6) | Same shape, different anchor. Where DD-1/DD-2 ≈ 1.5, the two give similar SDS (approximate; site-dependent). |
| Site factors | FS, F1, 6 columns: C 1.3/1.3/1.2/1.2/1.2/1.2; D 1.6/1.4/1.2/1.1/1.0/1.0; E 2.4/1.7/1.3/1.1/0.9/0.8; F1 C 1.5…1.4, D 2.4…1.7, E 4.2…2.0 | ASCE 7-10: 5 columns, Fa C 1.2/1.2/1.1/1.0/1.0, B 1.0, E 2.5/1.7/1.2/0.9/0.9; Fv C 1.7…1.3, D 2.4/2.0/1.8/1.6/1.5, E 3.5/3.2/2.8/2.4/2.4 (S17). ASCE 7-16 adopted the NEHRP 2015 six-column tables. ASCE 7-22 dropped tables for multi-period site-class spectra (us-loads SP8). | TBDY is **not** the 7-10 table (B 0.9 vs 1.0; C 1.3 vs 1.2). The TBDY numbers appear to be the ASCE 7-16 / NEHRP 2015 values without 7-16's "site-specific required" footnotes for D and E. That match is from memory and was not re-read here. |
| Spectrum corners | TA = 0.2·SD1/SDS, TB = SD1/SDS, **TL = 6 s fixed**; 0.4SDS at T = 0 | T0 = 0.2·SD1/SDS, TS = SD1/SDS, TL mapped 4–16 s; 0.4SDS at T = 0 (7-16) | Identical shape up to TL. |
| Class thresholds | DTS by SDS: 0.33 / 0.50 / 0.75 | SDC by SDS: 0.167 / 0.33 / 0.50 (us-loads SE21) | TBDY drops ASCE's lowest step and adds 0.75. |
| Importance | I = 1.0 / 1.2 / 1.5 (BKS 3/2/1); enters as R/I | Ie = 1.0 / 1.0 / 1.25 / 1.5 (us-loads SE1) | TBDY's middle class (malls, sports halls, worship) is 1.2 where ASCE II/III give 1.0/1.25. In TBDY, Ra(0) = D does not depend on I. |
| R and overstrength | A11 RC frame 8/D 3; A13 RC walls 6/2.5; A14 frame + coupled walls 8/2.5; A15 frame + walls 7/2.5; A31 limited RC frame 4/2.5; C12 EBF/BRB 8/2.5; C13 SCBF 5/2; C31 limited steel MRF 4/2.5 | RC SMF 8/Ω0 3; special RC walls (building frame) 6/2.5, bearing 5/2.5; dual SMF + special walls 7/2.5; RC IMF 5/3; EBF 8/2; BRBF 8/2.5; SCBF 6/2; steel IMF 4.5/3 (us-loads SE2–SE17) | TBDY D works both as Ω0 (brittle forces) and as Ra at T = 0. TBDY is **more lenient** for frame + coupled-wall duals (8 vs 7) and **stricter** for concentric braces (5 vs 6) and limited RC frames (4 vs 5 for IMF). No Cd: TBDY amplifies drift by R/I (4.33), ASCE by Cd/Ie. |
| Short-period reduction | Ra falls linearly from R/I at TB to D at T = 0 | constant R | TBDY demands more strength from stiff buildings. |
| Minimum base shear | 0.04·I·SDS·W | Cs ≥ max(0.044·SDS·Ie, 0.01) (us-loads SE23) | TBDY about 9 % lower. |
| Empirical period | TpA = Ct·HN^0.75; Ct 0.1 RC frames, 0.08 steel frames/braces, 0.07 others; cap 1.4·TpA | Ta = Ct·hn^x: RC MRF 0.0466/0.9, steel MRF 0.0724/0.8, EBF/BRBF 0.0731/0.75, others 0.0488/0.75; cap Cu·Ta, Cu = 1.4 for SD1 ≥ 0.3 (us-loads SE19, SE20) | 12 m RC frame: TBDY 0.645 s, ASCE 0.436 s (×1.4 = 0.61 s). TBDY's empirical periods are longer, so forces are lower beyond TB. |
| Vertical distribution | wi·Hi plus ΔFN = 0.0075·N·VtE at the top | wx·hx^k, k = 1 to 2 | Different treatment of higher modes. |
| Seismic mass | G + n·Q, n = 0.3 (dwellings, offices, hospitals, parking), 0.6 (schools, assembly, shops), 0.8 (storage); 30 % of roof snow | 25 % of storage live load, partitions; snow 20 % of pf where pf > 30 psf (7-16) or 15 % above 45 psf (7-22) (us-loads SP1, SP3) | TBDY counts live load in **every** occupancy; ASCE only in storage. TBDY's snow share is higher (30 % vs 15–20 %) and always applies. |
| Accidental torsion | ±5 %; Dbi = (ηbi/1.2)² for 1.2 < ηbi ≤ 2 | ±5 %; Ax = (δmax/1.2δavg)² ≤ 3.0 (§12.8.4.3; not re-read here) | Same formula; TBDY applies it only up to ηbi = 2 (F5). |
| Orthogonal effects | 100 % + 30 % always (4.4.2.1) | 100/30 required for SDC C+ with certain irregularities (§12.5) | TBDY is stricter. |
| Vertical effect | 0.3·(2/3)·SDS·G = **0.2·SDS·G** | Ev = 0.2·SDS·D (§12.4.2.2) | Numerically identical. |
| Seismic combination | G + Q + 0.2S + E(H) + 0.3E(Z); 0.9G + H + E(H) − 0.3E(Z); steel LRFD 1.2G | 1.2D + Ev + Eh + L + 0.2S; 0.9D − Ev + Eh (§2.3.6; not re-read here) | TBDY uses 1.0G for RC (lower than ASCE's 1.2D). Q at 1.0 (ASCE allows 0.5L for L ≤ 100 psf except garages and assembly; TBDY allows 0.5Q only for steel, 9.2.5.1). |
| Drift | λ·(R/I)·Δ/h ≤ 0.008κ (brittle infill touching the frame) or 0.016κ (separated infill), κ = 1 RC, 0.5 steel; λ = DD-3/DD-2 ratio | Cd·δ/Ie ≤ 0.020h (RC II), 0.015h (III), 0.010h (IV) at the design level (not re-read here) | TBDY checks drift at the 72-yr level (λ ≈ 0.37–0.41 for Istanbul ZC, from S9's DD-2/DD-3 values), like EC8. |

### 4.3 TBDY 2018 against EN 1998-1:2004

| Item | TBDY 2018 | EN 1998-1 | Comment |
|---|---|---|---|
| Spectrum | site factors on SS and S1 (two-parameter); TL = 6 s | one ag, soil factor S and fixed TB/TC/TD per ground type; Type 1 TD = 2.0 s (eu-loads G1) | Between 2 and 6 s, EC8 decays as 1/T² while TBDY still decays as 1/T: at 6 s TBDY gives 3 times EC8's shape value. |
| Behaviour factor | R and D; R = 8 for high-ductility RC frames | q0 = 4.5·αu/α1 for DCH frames, αu/α1 = 1.3 for multi-storey multi-bay frames → 5.85 (S15 5.2.2.2) | TBDY's R is larger, but Ra at short periods falls to D = 3. |
| Lower bound | 0.04·I·SDS·W | Sd ≥ β·ag, β = 0.2 recommended (S15 3.2.2.5) | With SDS ≈ 2.5·S·ag, TBDY's floor ≈ 0.1·S·ag·I: about half EC8's. |
| Period | Ct 0.1 (RC frames) | Ct 0.075 RC frames and EBF, 0.085 steel MRF, 0.050 others, H^0.75 (S15 4.3.3.2.2(3)) | TBDY's RC frame periods are 33 % longer. |
| Mass | n = 0.3/0.6/0.8; 30 % snow | ψE = φ·ψ2: residential 0.15–0.3, offices 0.15–0.3, shops/assembly 0.3–0.6, storage 0.8 (eu-loads G18–G20); snow ψ2 = 0 below 1000 m | TBDY equals EC8's upper values and adds roof snow that EC8 leaves out at low altitude. Parking: TBDY 0.3, EC8 cat. F ψ2 = 0.6. |
| Accidental eccentricity | ±5 % × Dbi | ±0.05·Li; lateral-force method uses δ = 1 + 0.6x/Le (S15 4.3.2, 4.3.3.2.4) | |
| Orthogonal | 100/30 | EEdx + 0.30EEdy and reverse (S15 eq. 4.18, 4.19) | Same. |
| Vertical | always, approximate 0.2SDS·G; spectrum analysis for long spans, long cantilevers, columns on beams, inclined columns in DTS 1–2 | only if avg > 0.25 g, and then for similar elements (S15 4.3.3.5.2) | TBDY always includes it. |
| Damage limitation | λ·δ ≤ 0.008κh / 0.016κh | ν·dr ≤ 0.005h (brittle), 0.0075h (ductile), 0.010h (none); ν = 0.4–0.5 (S15 4.4.3.2) | Both scale to a frequent event. For RC with brittle infill TBDY allows 0.008 against EC8's 0.005 (more lenient); for steel (κ = 0.5) 0.004 (stricter). |

### 4.4 TS 498 against EN 1991-1-1 and ASCE 7 (imposed loads)

kN/m². EN values are the recommended ones (eu-loads C1–C25); ASCE from us-loads T rows (1 psf = 0.0479 kN/m²).

| Use | TS 498 (1997 = 2021) | EN 1991-1-1 | ASCE 7 |
|---|---|---|---|
| Dwellings | 2.0 | A 2.0 (range 1.5–2.0) | 40 psf = 1.92 |
| Offices | **2.0** | B 3.0 | 50 psf = 2.40 |
| Classrooms | 3.5 | C1 3.0 | 40 psf = 1.92 |
| Public corridors | 5.0 | C3 5.0 | 80–100 psf = 3.83–4.79 |
| Fixed-seat assembly | 5.0 | C2 4.0 | 60 psf = 2.87 |
| Stands without fixed seats | 7.5 | C5 5.0 | 100 psf = 4.79 |
| Shops | 5.0 | D1 4.0, D2 5.0 | not compared |
| Libraries/archives | 5.0 | E1 7.5 (storage) | reading 60 psf = 2.87; stacks 150 psf = 7.18 |
| Garages (light vehicles) | **5.0** | not compared | 40 psf = 1.92 |
| Balconies | 5.0 (≤ 10 m²) | A 2.5 | not compared |
| Dwelling stairs | 3.5 | A 2.0 | not compared |
| Roof, not accessible | none (flat roofs used occasionally: 2.0) | H 0.4 | 20 psf = 0.96 |
| Partitions | none given | 0.5 / 0.8 / 1.2 | 15 psf = 0.72 |

- TS 498 is **lighter for offices** (−33 % against EN) and **much heavier for garages, assembly, balconies and stairs**.
- **Reduction** is by floors only: none up to 3 floors, then β to 0.60 (dwellings, offices) or 0.80 (light work, shops). No area reduction for beams or slabs. EN αn = (2 + (n−2)ψ0)/n gives 0.85 at n = 4 (TS 0.95) and 0.77 at n = 9 (TS 0.60), plus αA for areas. ASCE reduces by KLL·AT down to 0.5Lo (one floor) or 0.4Lo (us-loads L5, L6). TS 498 gives less reduction up to about 5 floors and more beyond 8.
- **What TS 498 covers that others leave out:** none of note. Its earth-pressure parameter tables for soils (Çizelge 1–2) are a convenience the load Eurocodes do not give.

### 4.5 TS 498 snow against EN 1991-1-3 and ASCE 7

- **Ground value:** TS 498:1997 never goes below 0.75 kN/m² wherever it snows, whatever the altitude (Çizelge 4). The 2021 table keeps the 0.75 floor. EN and ASCE take ground values from maps with no floor (ASCE adds a minimum roof load pm, us-loads SN2).
- **Roof factor:** TS 498:1997 uses 1.0 up to 30° and 1 − (α−30)/40 to zero at 70°. EN μ1 is 0.8 up to 30° and reaches zero at 60°. ASCE uses 0.7·Ce·Ct with Cs slope curves reaching zero at 70° (us-loads SN1, SN6). So the 1997 rule gives 25 % more than EN and about 43 % more than ASCE (Ce = Ct = 1) on flat roofs. It also keeps load on steeper roofs: at 45°, 0.62 against EN 0.4.
- **Missing in 1997:** drift, unbalanced and sliding cases. TS 498:2021 imports them from TS EN 1991-1-3.

### 4.6 TS 498 wind against EN 1991-1-4 and ASCE 7

- **TS 498:** a single national profile: q = 0.5 / 0.8 / 1.1 / 1.3 kN/m² by height band, from v = 28 / 36 / 42 / 46 m/s with q = v²/1600. No terrain, gust, direction, topography factors (except q = 1.1 on high steep slopes) and no location dependence.
- **Coefficients:** TS 498's net C = 1.2 (1.6 for towers with h ≥ 5b). EN Table 7.1 (S16) gives zones D + E = 0.8 + 0.5 = 1.3 at h/d = 1 (×0.85 lack of correlation = 1.1), 1.5 at h/d = 5 (×1.0), 1.0 at h/d ≤ 0.25 (×0.85 = 0.85). ASCE uses 0.8 windward and −0.5 leeward at L/B ≤ 1, times G = 0.85 (us-loads W5, W12): about 1.1. The coefficients agree within about 10 %.
- **Velocity pressure:** the gap is in the pressure. TS 498 has no gust or exposure factor. At 0–8 m, 0.5 kN/m² is just the mean pressure of 28 m/s. EN's peak pressure and ASCE's Kz·V² at the same height in open terrain are larger multiples of their basic pressures, and their basic speeds are mapped. A direct number needs a site and was not computed here.

### 4.7 TS 500 combinations against EN 1990 and ASCE 7

- Gravity: TS 500 uses 1.4G + 1.6Q. EN 1990 6.10a/b gives 1.35G + 1.05Q or 1.15G + 1.5Q (ψ0 = 0.7, ξ = 0.85; eu-loads A3–A5, A24). ASCE gives 1.4D or 1.2D + 1.6L. For Q/G = 0.5, TS 500 is about 8 % above ASCE's 1.2D + 1.6L.
- Wind: TS 500 uses 1.0G + 1.3Q + 1.3W and 0.9G + 1.3W. The wind factor 1.3 is lower than EN's 1.5. It is compared with ASCE 7-22's 1.0W on strength-level maps; that comparison was not re-read here.
- Earthquake: TS 500 6.7/6.8 is superseded for buildings by TBDY 4.11/4.12 (TBDY 7.2.2).

### 4.8 Rules a user could borrow

- **TBDY's Ra transition** (D at T = 0 rising to R/I at TB) is a simple way to avoid over-reducing stiff short-period buildings. ASCE and EC8 handle this only implicitly.
- **TBDY's drift check at the 72-yr level** with λ from the actual DD-3/DD-2 spectra replaces EC8's fixed ν with site-specific hazard.
- **TBDY's n for every occupancy** (0.3–0.8) and 30 % roof snow: more mass than ASCE for dwellings and offices. Usable where a code is silent on live load in the mass.
- **TS 498's snow + wind rule** (Pk + W/2 or W + Pk/2): a ready simultaneity rule where a code gives none.

---

## 5. SOURCES

| # | Title | Edition | Issuer | URL | Kind | Access | What was checked |
|---|---|---|---|---|---|---|---|
| S1 | Türkiye Bina Deprem Yönetmeliği (TBDY 2018), Resmî Gazete 30364 mükerrer | 18-03-2018 | AFAD / T.C. Resmî Gazete | https://www.resmigazete.gov.tr/eskiler/2018/03/20180318M1-2-1.pdf | official (3) | free | Full text extracted: 1.1, 1.5 and Tablo 1.1 (TS 498 undated, TS 500:2000+T1+T2+T3), 2.2–2.3.5, Tablo 2.1, 2.2, 3.1–3.3, 3.6, 4.1 (Denk. 4.1), 4.3.1–4.3.4, Tablo 4.1, 4.4.1–4.4.4, 4.5.9–4.5.10, Tablo 4.3, Tablo 4.4, 4.7.1–4.7.4, 4.9.1–4.9.2, 7.2.2–7.2.5, 9.2.5, Tablo 16.1 |
| S2 | mevzuat.gov.tr record of TBDY (MevzuatNo 24468) | accessed 29-11-2026 | Presidency, legislation database | https://www.mevzuat.gov.tr/mevzuat?MevzuatNo=24468&MevzuatTur=7&MevzuatTertip=5 | legal (2) | free | RG date and issue; no amendments listed; no repeal |
| S3 | TS 498 Yapı Elemanlarının Boyutlandırılmasında Alınacak Yüklerin Hesap Değerleri (course copy, TSE header) | Kasım 1997 (TS 498:1987 + T1:1997) | TSE (copy hosted by ITU) | https://web.itu.edu.tr/mdaskiran/wp-content/uploads/2014/09/TS498.pdf | university (2), faithful copy | free | Full text: 0.2, 0.3, 1, 7–13, Çizelge 3–8, Ek 1 |
| S4 | TS 498 (third-party copy, TSE header and copyright notice) | Eylül 2021, "TS 498:1997 yerine" | TSE (copy hosted by betoncelik.com) | http://www.betoncelik.com/images/TS-498%202021.pdf | thirdParty faithful copy (2) | free | Foreword (adopted 30-09-2021), §1–5, §11–16, Çizelge 3–7, Ek 1 sample |
| S5 | TS 500 Betonarme Yapıların Tasarım ve Yapım Kuralları | Şubat 2000 | TSE (copy on regbar.com) | https://regbar.com/wp-content/uploads/2019/09/TS500.pdf | thirdParty faithful copy (2) | free | §0.3, 3 (Tablo 3.1, Denk. 3.2), 6.2.5, 6.2.6 (Denk. 6.3–6.10, e, f), 6.3.2, 7.1, 8, 10.1, 11, contents |
| S6 | TS 500 (course copy) | Şubat 2000 | TSE (EMU course page) | https://staff.emu.edu.tr/cemalgenes/Documents/courses/INSA471_2019_20_Bahar/TS500.pdf | university (2) | free | §6.2.6 combinations |
| S7 | TS 500 Requirements for Design and Construction of RC Structures (English translation) | Feb 2000, printed 2003 | TSE (EMU course page) | https://staff.emu.edu.tr/cemalgenes/Documents/courses/Civl471_2019_20_Spring/330321606-TS-500-English-Version.pdf | university (2) | free | Contents and scope only (text layer partly garbled) |
| S8 | Karaca, H., "2007 ve 2018 Deprem Yönetmelikleri Kullanılarak … Tasarım İvmelerinin Karşılaştırılması" | Afet ve Risk Dergisi 4(1) 2021, 42–52 | Dergipark | https://dergipark.org.tr/tr/download/article-file/1407009 | university (2) | free | Reprint of TBDY Tablo 2.1 and 2.2 (every cell) |
| S9 | METU MSc thesis, comparison of ASCE 7-16, TBEC 2018 and TEC 2007 for RC buildings | 2022–2023 | METU (open.metu.edu.tr 11511/101202) | https://open.metu.edu.tr/bitstream/handle/11511/101202/THESIS%20PRINT%20v4.pdf | university (2) | free | DD-2/DD-3 SDS and SD1 for Istanbul, Ankara, Adana; TA, TB; DTS; BYS (one cell disagrees with S1); Denk. 4.1, 4.19 |
| S10 | "Eşdeğer Deprem Yükü Yöntemi" lecture (TBDY 2018 worked example) | n.d. | Toros University | https://toros.edu.tr/storage/files/228/eşdeğerdeprem.pdf | university (2) | free | Ct = 0.1, TpA, 1.4·TpA, I = 1.0 for BKS 3, DTS 2 at SDS 0.683, BYS 7 at 9 m, A11 R 8 D 3, TL 6, Ra, VtE minimum, ΔFN |
| S11 | Darılmaz, K., Depreme Dayanıklı Binaların Tasarımına Giriş, 2nd ed. (sample pages) | 2023 | ITU (author's page) | https://web.itu.edu.tr/~darilmazk/tr/DDBTG_2023_OrnekSayfalar.pdf | handbook (2) | free (sample) | Tablo 4.1 rows C11–C16; 0.04 minimum; ΔFN |
| S12 | yapidan.com: "1 Mart 2026 Deprem Yönetmeliği Uygulama Tebliği" and "Hareketli yük değerleri tablosu" | accessed 29-11-2026 (page states a check on 29-10-2026) | third party | https://yapidan.com/kategoriler/dp/1-mart-2026-deprem-yonetmeligi-uygulama-tebligi ; https://yapidan.com/kategoriler/ya/hareketli-yuk-degerleri-tablosu | thirdParty (1) | free | 2026 communiqué not found in the RG; TBDY 4.3.4.1(b) "BYS ≤ 6"; Tablo 3.1/3.2; drift rules; TS 498:2021 cited by İller Bankası and a ministry guide; some Çizelge 7 values |
| S13 | ideCAD help, "R and D coefficients … (4.3.2)" | accessed 29-11-2026 | ideCAD (software vendor) | https://help.idecad.com/ideCAD/r-and-d-coefficients-for-seismic-force-resisting-s | handbook (1) | free | 4.3.2.3 basement R/I 2.5, D 1.5; 4.3.2.4 (4/5)R |
| S14 | TBDY Kapsamında Yapılacak Binalarla İlgili Uygulama Esaslarına Dair Tebliğ | RG 17-07-2019 / 30834 | AFAD (via Lexpera) | https://www.lexpera.com.tr/resmi-gazete/metin/turkiye-bina-deprem-yonetmeligi-kapsaminda-yapilacak-binalarla-ilgili-uygulama-esaslarina-dair-1 | legal (2) | free | Scope of application (permits after 01-01-2019); no technical changes |
| S15 | EN 1998-1:2004 | 2004 | CEN | local copy from the eu-loads audit (`codes-audit/_dl-eu/en1998-1.txt`) | official (3) | (copy) | 3.2.2.5 β = 0.2; 4.3.2 accidental eccentricity; 4.3.3.2.2 Ct; 4.3.3.5 orthogonal and vertical; 4.4.3.2 damage limitation; 5.2.2.2 q0 and αu/α1 |
| S16 | EN 1991-1-4:2005 | 2005 | CEN | local copy from the eu-loads audit (`codes-audit/_dl-eu/en1991-1-4.txt`) | official (3) | (copy) | Table 7.1 zones D and E; lack-of-correlation note |
| S17 | CIVL 5750 class notes, reproduction of ASCE 7-10 §11.4 | n.d. | HKUST | https://gwang.people.ust.hk/CIVL575/CIVL5750ClassNotes2_Handout_ASCE7.pdf | university (2) | free | ASCE 7-10 Tables 11.4-1 and 11.4-2 |
| S18 | eu-loads audit | 28-11-2026 | this project | `codes-audit/eu-loads/AUDIT.md` | internal | — | EN 1990/1991-1-1/1998-1 values used for comparison (A3–A5, A24, C1–C25, G1, G18–G20) |
| S19 | us-loads audit | 28-11-2026 | this project | `codes-audit/us-loads/AUDIT.md` | internal | — | ASCE 7-22 values used for comparison (T rows, L5–L6, SN1–SN6, W5, W12, SE1–SE23, SP1, SP3, SP6, SP8, SP9) |
| S20 | Aksoylu, Mobark, Arslan, Erkan, "A comparative study on ASCE 7-16, TBEC-2018 and TEC-2007 for RC buildings" | Revista de la Construcción 19(2) 2020, 282–305 | PUC Chile | https://ojs.uc.cl/index.php/RDLC/article/view/14052 | university (abstract and listing only, 1) | free | Site-class correspondence (Z1–Z4 ↔ ZA–ZE ↔ A–E); move to hazard maps |
| S21 | TDTH, Türkiye Deprem Tehlike Haritaları | live site | AFAD | https://tdth.afad.gov.tr/ | official | free (e-Devlet) | Not reachable from this audit (connection reset). The TDTH report format was seen in S10. |
| S22 | Press and blog reports on a TBDY revision (Emlakkulisi 02-12-2025; insaatpanel; tekindaginsaat) | 2025 | third parties | https://emlakkulisi.com/guncel/bina-deprem-yonetmeligi-degisiyor/1677473 (403 when fetched) | thirdParty (1) | free | Claims of a new TBDY approved by AFAD's high council; not confirmed in the RG |
| S23 | Relevamiento de normas 2026-11-28 | 28-11-2026 | this project | `_referencias/normas/RELEVAMIENTO-2026-11-28.md` | internal | — | Pointer to the TS 498:2021 copy and the TS 500 copy |

Not obtained: the official TSE sales copies of TS 498:2021 and TS 500:2000 with T1–T3 (paid, TSE catalogue not reached); the TS EN 1991-1-3 Turkish national annex; ASCE 7-16 Chapter 11 tables (needed to confirm the NEHRP 2015 match in 4.2).
