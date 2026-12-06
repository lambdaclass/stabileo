# FINDINGS: European load codes and UK National Annexes

Only the MISMATCH, OUTDATED and risky UNVERIFIED rows of AUDIT.md, ordered by severity. Source ids are in SOURCES.md. "Unconservative" means a user gets a smaller load than the code asks for.

## High

### F1. UK duopitch roofs use the EN drifted-snow arrangement, not the UK one (AUDIT E6)

- **Where:** `web/src/lib/codes/eurocode/snow.ts:25` (`FACTORS`), used at `:68-72` and `:91` for both families; cites at `:76`.
- **What the UK NA says:** NA to BS EN 1991-1-3:2003, NA.2.17, replaces EN 5.3.3(4) with Figure NA.2 and Table NA.1 (S9, legal copy, page image read):
  - in drifted cases (ii) and (iii), one slope carries μ1(αi) and the other slope **zero**;
  - μ1 = 0.8 for 0° ≤ α ≤ 15°;
  - μ1 = 0.8 + 0.4(α − 15)/15 for 15° < α ≤ 30°;
  - μ1 = 1.2(60 − α)/30 for 30° < α < 60°;
  - μ1 = 0 for α ≥ 60°.
- **What Stabileo does:** the EN cases, 0.5μ1 on one slope and μ1 on the other with μ1 ≤ 0.8.
- **Consequence:** in the UK, the loaded slope of a duopitch roof steeper than 15° gets less snow than required. At 22.5° it is 0.8 instead of 1.0 (−20%). At 30° it is 0.8 instead of 1.2 (−33%), and the same −33% applies between 30° and 60°. The unloaded slope keeps 0.5μ1 instead of zero, which hides the worst asymmetric case for frames.
- **Smallest fix:** in `planEcSnow`, when `family === 'uk'`, generate cases (ii) and (iii) as μ1,UK(α) on one side and 0 on the other, with μ1,UK from Table NA.1. Keep case (i) at the EN μ1. Cite `UK_NA_1991_1_3('NA.2.17', 'Table NA.1')`. Add a test at 22.5°, 30° and 45°.

### F2. UK projects can choose Ce = 0.8 or 1.2; the UK NA fixes Ce = 1.0 (AUDIT E2)

- **Where:** `snow.ts:11` (`EXPOSURE_CE`) and `:48`. The exposure select is shown for both families in `web/src/components/pro/load-codes/eurocode/EcSnowInput.svelte:35-39`.
- **What the UK NA says:** NA.2.15: "the recommended value for exposure coefficient Ce in the UK is 1,0 for all topographies" (S9).
- **Consequence:** a UK user who picks "windswept" gets 20% less roof snow than the UK NA allows. "Sheltered" gives 20% more.
- **Smallest fix:** for `family === 'uk'`, force `ce = 1`, hide the select in the UK input, and cite NA.2.15.

## Medium

### F3. EN category D1 (general retail) uses qk = 5.0 kN/m²; the recommended value is 4.0 (AUDIT C10)

- **Where:** `web/src/lib/code-profiles/profiles/loads/en-1990-1991.json:65`.
- **What the EN says:** EN 1991-1-1:2002 Table 6.2. D1 qk range 4.0 to 5.0 with **4.0 underlined** (recommended); Qk 3.5 to 7.0 with (4.0) recommended. D2 is 4.0 to 5.0 with 5.0 underlined. Read on rendered page images of two independent copies (S3 legal, S4 third-party). The Danish NA, an official text, also adopts D1 = 4.0/4.0 and D2 = 5.0/7.0 (S11).
- **Consequence:** a 25% over-estimate of the uniform imposed load in retail areas. The app also labels it as the code's recommended value. It is conservative, but it is not what the profile claims to transcribe.
- **Smallest fix:** `"q": 4` for `ec-D1`. Keep `"Q": 4`.

### F4. UK snow ψ above 1000 m set to 0.5/0.2/0; the UK NA keeps 0.70/0.50/0.20 (AUDIT B4)

- **Where:** `web/src/lib/code-profiles/profiles/loads/en-1990-1991-uk.json:22` (`"snowHigh": [0.5, 0.2, 0]`). No test pins it.
- **What the UK NA says:** NA to BS EN 1990:2002+A1:2005 (BSI 2009), Table NA.A1.1. Snow at altitude H > 1 000 m: ψ0 = 0.70, ψ1 = 0.50, ψ2 = 0.20. At H ≤ 1 000 m: 0.50/0.20/0 (S8, page image read). BIP 2199 (S15) gives the same. The Tekla NDP page (S19) gives 0.5/0.2/0 for both rows; the official text rules over it.
- **Consequence:** small in practice, since few UK sites are above 1000 m. There, accompanying snow comes out 29% low (ψ0 0.5 instead of 0.7), and frequent and quasi-permanent snow is under-counted for SLS.
- **Smallest fix:** delete `"snowHigh"` from the UK profile so that it inherits the EN row [0.7, 0.5, 0.2]. Cite Table NA.A1.1. Add a test with altitude 1200 m.

### F5. UK peak velocity pressure uses the EN recommended terrain categories, not the UK NA method (AUDIT F17; risky UNVERIFIED)

- **Where:** `web/src/lib/codes/eurocode/wind.ts:88-98`. The app discloses it through `loads.ec.wind.ukRecommendedProfile`.
- **What the UK NA does:** the UK NA to BS EN 1991-1-4 replaces EN Table 4.1 categories 0–IV. Terrain is "sea", "country" or "town", set by the distance from the shore and from the edge of town, and qp comes from the exposure factor ce(z) (Figures NA.7, NA.8, with the town correction) or a cr(z) method (S23, S14). The NA text itself is "dark" on archive.org and was not read, so the size of the difference is not verified.
- **Consequence:** UK wind loads can differ from the UK NA, either way, by an unknown amount. Its own message says so, but the module is labelled "BS EN 1991-1-4 + UK NA".
- **Smallest fix:** until the UK method is implemented, keep the message and print "EN 1991-1-4 recommended profile" in the module title for the UK. Buy NA to BS EN 1991-1-4 (+A1) and PD 6688-1-4 to implement ce(z) and the sea/country/town logic.

### F6. UK imposed-load rows and the UK roof load rest on a single source (AUDIT D1–D14; risky UNVERIFIED)

- **Where:** `en-1990-1991-uk.json:28-40`, `roof-live.ts:12`, `imposed.ts:44-49`.
- **What is known:** the Concrete Centre lecture (S14) confirms A1, A3, A5, B1, C5x, D1/D2, αA = 1 − A/1000 ≥ 0.75 and αn = 1.1 − n/10 / 0.6 / 0.5. Nothing public was found for B2, C11, C13, C21, C41 or Table NA.7 (0.6 kN/m² below 30°, linear to zero at 60°, Qk 0.9).
- **Consequence:** these rows cannot be marked `checked`. If any of them is wrong, UK floors and roofs are mis-loaded.
- **Smallest fix:** buy NA to BS EN 1991-1-1:2002 (2005, with its corrections) from BSI and re-read every UK row. Note that a new NA to BS EN 1991-1-1:2025 appeared on 30 Sep 2026 for the 2G standard.

## Low

### F7. UK ground snow is not allowed below the 100 m map value (AUDIT E10; conservative)

- **Where:** `snow.ts:19` (`Math.max(altitudeM, 100)`), message `loads.ec.snow.ukSk`, test `web/src/lib/codes/eurocode/__tests__/actions.switch-on.test.ts:64-68`.
- **What the UK NA says:** NA.2.8, eq. NA.1, sk = [0.15 + (0.1Z + 0.05)] + (A − 100)/525, with no lower limit on A (S9). Only when the designer suspects unusual local conditions, "for coastal sites below 100 m the map value should be used without the altitude modification".
- **Consequence:** conservative by up to 100/525 = 0.19 kN/m². In zone 1 at sea level, ours is 0.30 kN/m² against 0.11 from the formula.
- **Smallest fix:** use A as typed, and add an optional "unusual local conditions (coastal, below 100 m)" switch that applies the floor. Update the test and the message.

### F8. EN category E1 is excluded from the area reduction αA (AUDIT C13; conservative)

- **Where:** `en-1990-1991.json:67` (`"noReduction": true`), message `loads.ec.reduction.notAllowed`.
- **What the EN says:** EN 1991-1-1 6.3.1.2(10) Note 1: the recommended αA applies "for categories A to E", with ψ0 = 1.0 for E. αn (6.3.1.2(11)) is limited to A–D (S3, S4).
- **Consequence:** storage floors are not reduced for large areas. The message misstates the EN.
- **Smallest fix:** allow αA for E1 with ψ0 = 1.0, so αA = 5/7 + 10/A. Keep αn off. Correct the message to "αA applies to A–E, αn to A–D". Alternatively, keep the conservative choice and only fix the message.

### F9. The vertical seismic component acts on G only, not on the ψE·Q mass (AUDIT G22)

- **Where:** `seismic.ts:210-227` (`ecVertical`: D ± kv).
- **What the EN says:** EEdz comes from the vertical design spectrum (3.2.2.5(5)–(6)) acting on the masses of 3.2.4, which are G + ψE·Q (S7).
- **Consequence:** slightly unconservative where live load is a large share of the mass (for example C and D floors, with ψE = 0.6 at φ = 1).
- **Smallest fix:** in the vertical variants, also add ±kv·ψE to the L terms, or document the omission next to `loads.ec.seismic.verticalWhole`.

### F10. Wrong clause citations (AUDIT C24, G11)

- `web/src/lib/codes/eurocode/family.ts:45` and `:50` cite **EN 1991-1-1 6.2.1(4)** for "Qk acting alone". The correct clauses are **6.2.1(3)P** and **6.3.1.2(3)**. 6.2.1(4) is the αA clause (S3, S4). The same cite is in i18n `loads.ec.live.localQk` in every locale.
- `web/src/lib/codes/eurocode/seismic.ts:33`, `:206` and `:229` cite the three-component combinations as **"4.3.3.5.1, eq. 4.18–4.20"**. The correct cite is **4.3.3.5.2(4), eqs. (4.20)–(4.22)**. Eqs. 4.18–4.19 are the two-component rule of 4.3.3.5.1(3) (S7).
- **Fix:** change the strings. There is no numerical effect.

### F11. cscd = 1 without checking EN 6.2(1) (AUDIT F14)

- **Where:** `wind.ts:89`; the assumption is printed by `loads.ec.wind.cscdOne`.
- **What the EN says:** EN 1991-1-4 6.2(1) allows cscd = 1 only for:
  - buildings under 15 m;
  - framed buildings with structural walls, under 100 m and with h < 4d;
  - otherwise 6.3 or Annex D applies (S6).
- **Consequence:** slender or tall buildings may be under-loaded if the user leaves the default.
- **Smallest fix:** add a warning in `planEcWind` when h ≥ 15 m and (h ≥ 100 m or h ≥ 4·d).

### F12. UK users can type Ct; the UK NA fixes Ct = 1.0 (AUDIT E8 note)

- **Where:** `EcSnowInput.svelte:31-32` (Ct field shown for both families) and `snow.ts:48`.
- **What the UK NA says:** NA.2.16: Ct = 1.0 for all roofing materials (S9).
- **Fix:** hide the field or fix Ct = 1 for the UK.

### F13. Snow altitude scope not checked (AUDIT E13)

- **What the codes say:** EN 1991-1-3 1.1(2) does not apply above 1500 m; the UK NA.2.1 says to seek Met Office advice (S5, S9).
- **Fix:** add an `unsupportedKeys` message when the snow altitude is above 1500 m.

### F14. First-generation editions and stale amendment labels (AUDIT H1–H6, H9; OUTDATED EDITION)

- **Where:** `web/src/lib/codes/eurocode/refs.ts:7-16` and `family.ts:22-25`.
- **Labels behind their current amendment:**
  - EN 1991-1-4 is labelled 2005, but is 2005+A1:2010;
  - EN 1990 is 2002+A1:2005;
  - the NA to BS EN 1990 is labelled 2004, but is the BSI 2009 reissue;
  - the UK NA to BS EN 1991-1-4 has an A1.
- **Second-generation editions now published** (S16, S17, BSI catalogue):
  - EN 1990:2023;
  - EN 1991-1-1:2025, EN 1991-1-3:2025, EN 1991-1-4:2025;
  - EN 1998-1-1:2024.
  - The first generation is withdrawn on 30 Mar 2028.
- **Consequence:** none on today's numbers for buildings, but citations should show the amendment, and the profiles will need 2G children before 2028. Known 2G changes: office Qk 4.5 → 3.0, partitions 0.5 → 0.4 kN/m², climate-change factors fs,cc and fw,cc, and the seismic action redefined by Sα and Sβ.
- **Smallest fix:** update the edition strings now. Plan `en-1990-1991-2g.json` extending the 1G profile.

### F15. Nordic snow ψ is not modelled in the `eurocode` family (AUDIT A14 note)

- **What the EN says:** EN 1990 Table A1.1 gives Finland, Iceland, Norway and Sweden ψ = 0.70/0.50/0.20 for snow at any altitude (S1). Their NAs go further, by sk band (S19).
- **Consequence:** a Nordic user of the "recommended values" family who leaves the altitude below 1000 m gets ψ0 = 0.5. That is unconservative, but those countries would use their own NA profiles anyway.
- **Fix:** document it in the profile notes, or add a "Nordic" switch.

### F16. Movable-partition allowance changes in the 2G edition (AUDIT C22)

- Today's values (0.5/0.8/1.2) are right for the 1G EN 1991-1-1. EN 1991-1-1:2025 gives qk,p = 0.4 kN/m² for walls ≤ 1 kN/m (S16).
- **Fix:** put it in the 2G child profile.
