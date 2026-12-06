# AUDIT: ASCE/SEI 7-22 as Stabileo implements it

Repository: `stabileo-code-audit` (read only). Paths below are relative to `web/src/lib/`.
Audit date: 2026-11-29. Auditor did not run builds or tests.

## How to read this table

**Sources** use the ids of `SOURCES.md`. Weight per the three-source rule: official 3; legal or university 2;
handbook, official commentary or worked example 2; faithful third-party copy 2; third party of unclear provenance 1.

| Id | Short name | Kind | Weight |
|---|---|---|---|
| S1 | ICC, *Demystifying Loads for Building Officials*, 2024 IBC / ASCE 7-22, Part 1 (dead, live, rain, snow, combinations) | official commentary (ICC, publisher of the IBC that adopts ASCE 7-22) | 2 |
| S2 | Same course, Part 2 (wind, tornado, earthquake) | official commentary | 2 |
| S3 | 2021 Seattle Building Code, Ch. 16 (IBC 2021, ASCE 7-16 era) | legal | 2 |
| S4 | 2022 NYC Building Code, Ch. 16 (IBC 2015/2018 base, local amendments) | legal | 2 |
| S5 | FEMA P-2082-1, 2020 NEHRP Provisions, Part 1 (amendments to ASCE 7-16; basis of ASCE 7-22 Ch. 11–12) | official commentary (federal) | 2 |
| S6 | SNI 1726:2019 (Indonesia; transcription of ASCE 7-16 Ch. 11–12 in SI), university-hosted copy | legal (derived code) | 2 |
| S7 | CBS2 LAVA webinar slides, *Updates from IBC 2024* (2025) | third party | 1 |
| S8 | StructSuite, ASCE 7-22 Ch. 27 worked example | third party (worked example, author unclear) | 1 |
| S10 | Univ. of Michigan ARCH 314 lecture slide (search-engine snippet only; file 404) | university, not opened | 1 |
| S11 | ASCE Amplify page for §12.7.2 (search-engine snippet only; login wall) | official, not opened | 1 |
| S12 | Eng-Tips thread 495471 (snippet) | third party | 1 |
| S13 | Weyerhaeuser technical note on ASCE 7-22 snow in IBC 2024 (snippet) | third party | 1 |
| S14 | CIRSOC 102-2025 as transcribed in this repo (`codes/cirsoc102/wind.ts`) | derived official code, not opened by the auditor | 1 |
| S15 | CIRSOC 101-2025 as transcribed in this repo (`codes/cirsoc101/*`) | derived official code, not opened by the auditor | 1 |
| S16 | ICC Building Safety Journal, *Release of ASCE/SEI 7-22…* | official commentary (qualitative only) | 2 |
| S18 | harth.build, *ASCE 7-16 vs 7-22* (search snippet) | third party | 1 |

The ASCE 7-22 text itself (weight 3) is sold and was **not** read. No row below reaches weight 6 with the
official text; the weight comes from legal texts (IBC adoptions), official commentary (ICC, FEMA) and derived
codes that copy ASCE 7. Where a legal or official source is a prior-edition text (S3, S4, S6), it counts only
for values that S1/S2/S5 say did not change in 7-22. That is stated in the note.

**Verdicts.** OK: all sources agree and weight ≥ 6. MISMATCH: a source of weight ≥ 2 contradicts the value
or a rule is missing that changes the result. OUTDATED EDITION: the value or clause is ASCE 7-16's and 7-22
changed it. UNVERIFIED: weight < 6 or no source found; "low" = every source found agrees and the value has not
changed for several editions; "risky" = it can change a design.

---

## 1. Combinations: `codes/asce7/combinations.ts`

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| C1 | combinations.ts:8 | Principal factors on roof loads in combination 3 | Lr 1.6, S **1.0**, R 1.6 | §2.3.1 combo 3 | S1 (2), S7 (1), S10 (1), S13 (1) | 5 | UNVERIFIED (low) | All four agree: `1.2D + (1.6Lr or 1.0S or 1.6R) + (L or 0.5W)`. The 1.0 on S is the 7-22 change (strength-level snow). |
| C2 | combinations.ts:9 | Companion factors on roof loads in combinations 2 and 4 | Lr 0.5, S **0.3**, R 0.5 | §2.3.1 combos 2, 4 | S1 (2), S7 (1), S10 (1), S12 (1) | 5 | UNVERIFIED (low) | ICC prints `(0.5Lr or 0.3S or 0.5R)`; the code applies 0.3 directly to S, as printed. Not 0.5×0.3. |
| C3 | combinations.ts:10 | Snow in the seismic combination | 0.15 S | §2.3.6 combo 6 | S1/S2 (2), S18 (1) | 3 | UNVERIFIED (low) | ICC shows 0.2S struck and 0.15S inserted. |
| C4 | combinations.ts:11, :22–23 | Exception 1: 0.5 L where Lo ≤ 100 psf, not garages or public assembly | 100 psf = 4.788 kN/m²; any garage or assembly → 1.0 | §2.3.1 Exc. 1 | S4 (2), S15 (1) | 3 | UNVERIFIED (low) | NYC (IBC) f1 = 1 only for assembly over 100 psf and garages; ASCE excludes all public assembly. The code follows ASCE (stricter). |
| C5 | combinations.ts:39 | Combination 1 | 1.4 D | §2.3.1 combo 1 | S4 (2), S7 (1), S10 (1), S15 (1) | 5 | UNVERIFIED (low) | |
| C6 | combinations.ts:41–42 | Combination 2 | 1.2 D + 1.6 L + companion | §2.3.1 combo 2 | S1 (2), S4 (2), S7 (1), S10 (1) | 6 | OK | S4 has the 7-16 companion 0.5S; the D and L factors agree. |
| C7 | combinations.ts:44–48 | Combination 3 with (L or 0.5W) | 1.2 D + principal + (fL·L or 0.5 W) | §2.3.1 combo 3 | S1 (2), S4 (2), S7 (1), S10 (1) | 6 | OK | |
| C8 | combinations.ts:49–51 | Combination 4 | 1.2 D + 1.0 W + fL·L + companion | §2.3.1 combo 4 | S1 (2), S4 (2), S7 (1), S10 (1) | 6 | OK | 7-22 writes `1.0(W or WT)`; tornado WT not implemented (see COVERAGE). |
| C9 | combinations.ts:52 | Combination 5 | 0.9 D + 1.0 W | §2.3.1 combo 5 | S4 (2), S7 (1), S10 (1) | 4 | UNVERIFIED (low) | |
| C10 | combinations.ts:55 | Combination 6 (factors on D, E, L) | 1.2 D + 1.0 E + fL·L (+0.15 S) | §2.3.6 combo 6 | S1/S2 (2), S4 (2), S6 (2) | 6 | OK | E = ρQE with ρ in the case loads; Ev added by `asce7Vertical`. |
| C11 | combinations.ts:56 | Combination 7 | 0.9 D + 1.0 E | §2.3.6 combo 7 | S4 (2), S6 (2) | 4 | UNVERIFIED (low) | −Ev added by `asce7Vertical`. |
| C12 | combinations.ts:66 | Each combination also with companions set to zero | all subsets of companions | IBC 1605.1 / ASCE §2.3 | S4 (2) | 2 | UNVERIFIED (low) | Conservative and standard practice. |
| C13 | combinations.ts:80–81 | F, H, T not combined, user warned | warning only | §2.3.1 (F, H), §2.3.4 (T) | none needed | — | OK | Gap disclosed to the user (see COVERAGE). |
| C14 | combinations.ts:97–100 | Service combinations | D; D+L; D+0.5L; D+(Lr, S or R); D+0.5L+Wa | Appendix C, commentary CC.2 | S1 (2) | 2 | UNVERIFIED (risky, conservative) | 7-22 S is strength level. IBC 2024 Table 1604.3 note j allows 0.7 × design snow for deflection limits (S1). `D + 1.0 S` overstates service snow by 1/0.7 = 1.43. |
| C15 | combinations.ts:13–15 | Clause refs | §2.3.1, §2.3.6, Appendix C | — | S1 cites "ASCE 7 §2.3" only | — | UNVERIFIED (low) | In 7-16, basic combinations were §2.3.2 (§2.3.1 was "Applicability"). 7-22's subsection number was not confirmed. |

## 2. Imposed loads

### 2.1 Profile `code-profiles/profiles/loads/asce7-22.json` (Table 4.3-1)

For every row: S3 (IBC 2021 Table 1607.1, 2) + S4 (NYC 2022 Table 1607.1, 2) + S1 (ICC: 2024 IBC Table 1607.1
changes are "primarily reformatting" of garages, helipads and public restrooms, 2) = **6**, unless noted. psf ×
0.04788 = kN/m²; lb × 0.004448 = kN (`units.ts`).

| # | json line | key | q (psf) | Q (lb) | Flags | Verdict | Note |
|---|---|---|---|---|---|---|---|
| T1 | 25 | accessOffice | 50 | 2000 | | OK | |
| T2 | 26 | accessComputer | 100 | 2000 | | OK | |
| T3 | 27 | armories | 150 | — | publicAssembly | OK (value) / MISMATCH (flag) | Value OK. S3 note b and S4 note n put it under the heavy-load rule (≤ 20 % reduction for 2+ floors), not under the no-reduction rule. See L9. |
| T4 | 28 | assemblyFixedSeats | 60 | — | publicAssembly | OK | Not reducible (S3 a, S4 m). |
| T5 | 29 | assemblyLobbies | 100 | — | publicAssembly | OK | |
| T6 | 30 | assemblyMovableSeats | 100 | — | publicAssembly | OK | |
| T7 | 31 | assemblyPlatforms | 100 | — | publicAssembly | OK | |
| T8 | 32 | assemblyStage | 150 | — | publicAssembly | OK (value) / UNVERIFIED (flag) | S3 (IBC 2021) note b, heavy rule; S4 (NYC) note m, not reducible. The sources disagree; the code takes the stricter one. |
| T9 | 33 | assemblyOther | 100 | — | publicAssembly | OK | |
| T10 | 34 | catwalks | 40 | 300 | | OK | |
| T11 | 35 | corridorsFirstFloor | 100 | — | | OK | Reducible (no note). |
| T12 | 36 | diningRooms | 100 | — | publicAssembly | OK | |
| T13 | 37 | fireEscapes | 100 | — | | OK | |
| T14 | 38 | fireEscapesDwellings | 40 | — | | OK | |
| T15 | 39 | garagePassenger | 40 | — | passengerGarage, see 4.10.1 | OK | 4.10.1 concentrated 3000 lb not modelled (blocked only if Q is set; here it is not: see note F3). |
| T16 | 40 | garageTrucks | null | — | see 4.10.2 | OK | 7-22 adds 4.10.3 (forklifts) and 4.10.4 (fire trucks) (S1). |
| T17 | 41 | hospitalOperating | 60 | 1000 | | OK | |
| T18 | 42 | hospitalPatient | 40 | 1000 | | OK | |
| T19 | 43 | hospitalCorridors | 80 | 1000 | | OK | |
| T20 | 44 | libraryReading | 60 | 1000 | | OK | |
| T21 | 45 | libraryStacks | 150 | 1000 | storage | OK | Heavy rule (S3 b, S4 b,n). |
| T22 | 46 | libraryCorridors | 80 | 1000 | | OK | |
| T23 | 47 | manufacturingLight | 125 | 2000 | | OK | |
| T24 | 48 | manufacturingHeavy | 250 | 3000 | | OK | |
| T25 | 49 | officeLobbies | 100 | 2000 | | OK | |
| T26 | 50 | offices | 50 | 2000 | | OK | |
| T27 | 51 | officeCorridors | 80 | 2000 | | OK | |
| T28 | 52 | penalCells | 40 | — | | OK | |
| T29 | 53 | penalCorridors | 100 | — | | OK | |
| T30 | 54 | bowling | 75 | — | publicAssembly | OK | Not reducible (S3 a). |
| T31 | 55 | danceHalls | 100 | — | publicAssembly | OK | |
| T32 | 56 | gymnasiums | 100 | — | publicAssembly | OK | |
| T33 | 57 | grandstands | 100 | — | publicAssembly | OK | |
| T34 | 58 | stadiumsFixedSeats | 60 | — | publicAssembly | OK | |
| T35 | 59 | atticNoStorage | 10 | — | | OK | |
| T36 | 60 | atticStorage | 20 | — | storage | OK | |
| T37 | 61 | habitableAttics | 30 | — | | OK | |
| T38 | 62 | dwellingOther | 40 | — | | OK | |
| T39 | 63 | residentialPrivate | 40 | — | | OK | |
| T40 | 64 | residentialPublic | 100 | — | publicAssembly | OK | "Public rooms and corridors serving them" (S3, S4). |
| T41 | 65 | roofOrdinary | 20 | — | noReduction, see 4.8 | OK | Reduced by §4.8.2 (roof-live.ts), not §4.7. The 300 lb roof point load is blocked (family.ts:33). |
| T42 | 66 | roofAssembly | 100 | — | publicAssembly | OK | |
| T43 | 67 | awningsFabric | 5 | — | noReduction | OK | |
| T44 | 68 | schoolClassrooms | 40 | 1000 | | OK | |
| T45 | 69 | schoolCorridorsUpper | 80 | 1000 | | OK | |
| T46 | 70 | schoolCorridorsFirst | 100 | 1000 | | OK | |
| T47 | 71 | sidewalksTrucking | 250 | 8000 | | OK | NYC amends to 300 psf (local); S3 and IBC 2024 keep 250. |
| T48 | 72 | stairs | 100 | 300 | | OK | |
| T49 | 73 | stairsDwellings | 40 | 300 | | OK | |
| T50 | 74 | storageAboveCeilings | 20 | — | storage | OK | |
| T51 | 75 | warehouseLight | 125 | — | storage | OK | |
| T52 | 76 | warehouseHeavy | 250 | — | storage | OK | |
| T53 | 77 | retailFirst | 100 | 1000 | | OK | |
| T54 | 78 | retailUpper | 75 | 1000 | | OK | |
| T55 | 79 | wholesale | 125 | 1000 | | OK | |
| T56 | 80 | walkways | 60 | — | | OK | |
| T57 | 81 | yardsTerraces | 100 | — | publicAssembly | OK | |
| T58 | 13 | meta.sources edition | "2022" | — | | UNVERIFIED (low) | Supplement 1 (Mar 2023, referenced standards) and Supplement 2 (May 2023, rewrite of Ch. 5 Flood) exist. Neither touches the values here; the meta should say "7-22 with Supplements 1–2" once checked. |
| T59 | 19 | units | psf / lbf | — | | OK | Converted by `units.ts`; tests check offices = 2.394 kN/m² and 8.896 kN. |

Rows of Table 4.3-1 **missing** from the profile (coverage, not mismatch): balconies and decks (1.5 × served,
≤ 100 psf), corridors on upper floors (same as served), elevator machine room grating (300 lb), light floor
plate (200 lb), scuttles and skylight ribs (200 lb), helipads (§4.11), roof concentrated loads (300 lb and
2000 lb rows), vegetative/landscaped roofs, screen enclosures, "follow spot, projection and control rooms"
(50 psf, present in IBC; presence in ASCE 7-22 not verified).

### 2.2 Live-load reduction: `codes/asce7/live-loads.ts`

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| L1 | live-loads.ts:9–10 | Clause refs | Table 4.3-1; Table 4.7-1 | — | S3 (IBC refers to ASCE tables by subject) | — | OK | |
| L2 | live-loads.ts:14 | Storage occupancies (for §12.7.2(1)) | rows tagged storage: libraryStacks, atticStorage, storageAboveCeilings, warehouseLight/Heavy | §12.7.2(1) | judgement | — | OK | Exceptions (storage ≤ 5 % of W; public garages) not applied; that only adds mass. |
| L3 | live-loads.ts:20 | Heavy live load limit | 100 psf | §4.7.3 | S3 (2), S4 (2), S1 (2, reduction only renumbered in IBC 2024), S15 (1) | 7 | OK | |
| L4 | live-loads.ts:21 | Threshold KLL·AT | 400 ft² = 37.16 m² | §4.7.2 | S3, S4, S1, S15 | 7 | OK | |
| L5 | live-loads.ts:35 | Eq. 4.7-1 | L = Lo (0.25 + 4.57/√(KLL AT)) [SI] | §4.7.2 | S3 (SI form printed), S4, S1, S15 | 7 | OK | Test hand-calculation 33.71 psf reproduces. |
| L6 | live-loads.ts:35 | Floors of the reduction | 0.50 Lo (one floor), 0.40 Lo (two or more) | §4.7.2 | S3, S4, S1, S15 | 7 | OK | |
| L7 | live-loads.ts:39–42 | 20 % cap for heavy loads and garages on 2+ floors, never below Eq. 4.7-1 | max(0.8 Lo, L(4.7-1)) | §4.7.3 Exc. 1; §4.7.4 Exc. | S3, S4, S1 | 6 | OK | |
| L8 | cirsoc101/live-loads.ts:157–167 (used at live-loads.ts:31) | KLL | 4, 4, 3, 2, 2, 2, 1 | Table 4.7-1 | S3 (2), S4 (2), S1 (2), S15 (1) | 7 | OK | Reused from the CIRSOC 101 module. |
| L9 | live-loads.ts:44 | Public assembly never reduced, whatever Lo | no reduction for any publicAssembly row | §4.7.5 | S3 (2), S4 (2) | 4 | MISMATCH (conservative) | §4.7.5 bars reduction only for assembly loads of 100 psf or less (that wording is not verified verbatim; it is inferred from the footnotes). IBC 2021 marks armories and stage floors (150 psf) "b" (heavy rule: up to 20 % reduction on 2+ floors). NYC marks armories "n" (heavy) but stage floors "m". The test at `__tests__/combinations-live.switch-on.test.ts:99` (duplicated at :115) asserts the stricter reading. |
| L10 | live-loads.ts:45–48 | Passenger garages | not reduced; 2+ floors by ≤ 20 % | §4.7.4 | S3, S4, S1 | 6 | OK | |
| L11 | live-loads.ts:28–63 (absent) | One-way slab tributary area cap | not implemented | §4.7.6 | S3 1607.12.1.1 (2), S4 (2), S1 (2) | 6 | MISMATCH (gap, unconservative) | AT ≤ span × 1.5 span. `reduceAsce7` has no slab input. `load-plan.ts:727` passes max(tributaryWidth², plan area per 4 nodes), which can exceed 1.5 L² for a one-way slab (KLL = 1). |
| L12 | live-loads.ts:43 | Rows the table marks non-reducible | `noReduction` → none | Table 4.3-1 | — | — | OK | |

### 2.3 Roof live load: `codes/asce7/roof-live.ts`

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| R1 | roof-live.ts:10 | R1 | 1 (≤ 200 ft²); 1.2 − 0.001 At; 0.6 (≥ 600 ft²) | §4.8.2 Eq. 4.8-2…4 | S3 Eq. 16-11…13 (2), S4 Eq. 16-35 (2), S1 (2, "Reorg" only) | 6 | OK | |
| R2 | roof-live.ts:11 | F | 0.12 × slope % | §4.8.2 | S3 (2), S4 (2), S1 (2) | 6 | OK | Arches and domes (F = 32 × rise/span) not handled. |
| R3 | roof-live.ts:12 | R2 | 1 (F ≤ 4); 1.2 − 0.05 F; 0.6 (F ≥ 12) | §4.8.2 | S3, S4, S1 | 6 | OK | |
| R4 | roof-live.ts:13 | Lr bounds | 12 ≤ 20 R1 R2 ≤ 20 psf | §4.8.2 | S3, S4, S1 | 6 | OK | Lo fixed at 20 psf, the ordinary-roof value. |
| R5 | roof-live.ts:5 | Clause ref | §4.8.2 | — | S3 (IBC 1607.14.2.1 points to the same rule) | — | OK | |

### 2.4 Partitions: `codes/families/partitions.ts`

| # | file:line | What | Our value | Clause | Sources | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| P1 | partitions.ts:37 | Minimum partition load | 15 psf = 0.718 kN/m² | §4.3.2 | S1 (IBC 2024 text, "consistent with ASCE 7-22 §4.3.2", 2), S3 (2), S15 (1) | 5 | UNVERIFIED (low) | NYC treats partitions as superimposed dead load, so it does not count. |
| P2 | partitions.ts:38 | No partition load where Lo ≥ 80 psf | 80 psf = 3.83 kN/m² | §4.3.2 Exc. | S1 (2), S3 (2), S4 (2) | 6 | OK | |
| P3 | partitions.ts:46 | Partition load not reduced | added unreduced | §4.3.2 | S1 (2) | 2 | UNVERIFIED (low) | Conservative anyway. |

### 2.5 Family wiring: `codes/asce7/family.ts`

| # | file:line | What | Our value | Clause | Verdict | Note |
|---|---|---|---|---|---|---|
| F1 | family.ts:18 | Combination sections | §2.3.1, §2.3.6, App. C | — | UNVERIFIED (low) | See C15. |
| F2 | family.ts:25 | Section map | dead §3.1, live Table 4.3-1, roof §4.8, partition §4.3.2, reduction §4.7, patterns §4.3.3 | — | UNVERIFIED (low) | Numbering as in 7-16; S1 confirms §4.3.2 for 7-22. |
| F3 | family.ts:29–35 | Blocks generation when a row has a concentrated load or a roof exists | blocked, refs §4.4 and Table 4.3-1 | §4.4 | OK | Conservative: tells the user to check point loads by hand. Garages (§4.10.1, 3000 lb) are not blocked because their row has no Q. |
| F4 | family.ts:28 | Default occupancy | residentialPrivate (40 psf) | — | OK | Design choice. |
| F5 | family.ts:44 | Wind sections | §26.5–26.10, §27.3, Fig. 27.3-8 | — | OK | S2 lists the same sections for 7-22. |
| F6 | family.ts:57 | Live load in seismic mass | 0.25 for storage rows | §12.7.2(1) | see SP1 | |
| F7 | family.ts:60 | Seismic dialog defaults | zone 4, site 'SD', group 'B' | — | OK (n/a) | CIRSOC dialog fields; the ASCE path does not read them. |
| F8 | refs.ts:4 | Regulation id | 'asce-7', '2022', not in the registry | — | OK (note) | Comment says the registry does not list ASCE 7 yet. |

## 3. Wind: `codes/asce7/wind.ts`, `wind-plan.ts`, shared CIRSOC 102 and engine helpers

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| W1 | wind.ts:6–10 | Terrain exposure constants α, zg | B 7.5 / 3280 ft; C 9.8 / 2460 ft; D 11.5 / 1935 ft | Table 26.11-1 | S2 Kz table (2), S14 (1), S8 (1) | 4 | UNVERIFIED (low) | Auditor reproduced S2's 7-22 Kz table with these constants: B 0.57 (0–15 ft), 0.74 (40), 1.04 (140); C 0.85 (15), 1.34 (140); and ICC Example 5.12 (Exp. B: 0.57 at 9.5 ft, 0.68 at 28.5 ft, 1.04 at 142.5 ft). With 7-16 constants (7.0/1200, 9.5/900) the table's struck values come out instead. |
| W2 | wind.ts:11 | Minimum height for Kz | 15 ft = 4.572 m | Table 26.10-1 note | S2 (2), S14 (1), S8 (1) | 4 | UNVERIFIED (low) | The 0.70 floor for Exp. B below 30 ft applies only to Ch. 28 (S2); not used here. |
| W3 | wind.ts:31–36 | Kz | 2.41 (z/zg)^(2/α); 2.41 above zg | §26.10.1 | S2 (2), S14 (1), S8 (1) | 4 | UNVERIFIED (low) | See W1. |
| W4 | wind.ts:12 | Kd, buildings | 0.85 | Table 26.6-1 | S2 (2), S8 (1), S14 (1) | 4 | UNVERIFIED (low) | |
| W5 | wind.ts:13 | G, rigid | 0.85 | §26.11.1 | S2 (2), S8 (1), S14 (1) | 4 | UNVERIFIED (low) | Flexible buildings blocked (wind-plan.ts:33). |
| W6 | wind.ts:14 | Minimum wall load | 16 psf | §27.1.5 | S8 (1), S14 (0.75 kN/m², 1) | 2 | UNVERIFIED (low) | |
| W7 | wind-plan.ts:101; engine/loads/wind-cases.ts:190–197 | Minimum-load case | 16 psf on walls only | §27.1.5 | S8 (1) | 1 | MISMATCH (gap, minor) | §27.1.5 also asks for 8 psf on the roof area projected on a vertical plane, applied together with the 16 psf. Only walls up to h are loaded. |
| W8 | wind.ts:38 | Ke | e^(−0.000119 zg[m]) | Table 26.9-1 | S14 (1), S2 lists Ke (2, no formula) | 3 | UNVERIFIED (low) | = e^(−0.0000362 zg[ft]). Ke = 1 when no elevation is given (wind-plan.ts:47), which is permitted and conservative. |
| W9 | wind.ts:41–43 | qz | 0.613 Kz Kzt Ke V² [N/m², m/s], **no Kd** | Eq. 26.10-1 | S2 (2), S7 (1), S8 (1) | 4 | UNVERIFIED (low) | 0.613 = 0.00256 × (mph→m/s, psf→Pa). Kd moved out of qz in 7-22 (S2, S7). |
| W10 | wind.ts:53–55 | Design pressure | q Kd G Cp − qi Kd (GCpi) | Eq. 27.3-1 | S2 (2), S8 (1), S7 (1) | 4 | UNVERIFIED (low) | wind-plan.ts:107 passes qh·Kd to the roof cases so both terms carry Kd. |
| W11 | cirsoc102/wind.ts:144–151 (via wind.ts:45) | (GCpi) | enclosed 0.18; partially enclosed 0.55; partially open 0.18; open 0 | Table 26.13-1 | S2 (enclosed ±0.18, 2), S8 (all four, 1), S14 (1) | 4 | UNVERIFIED (low) | Open buildings blocked (wind-plan.ts:36). |
| W12 | cirsoc102/wind.ts:183–203 (via wind.ts:49–51) | Wall Cp | windward 0.8; leeward −0.5 (L/B ≤ 1), −0.3 (2), −0.2 (≥ 4), linear; side −0.7 | Fig. 27.3-1 | S8 (1), S14 (1) | 2 | UNVERIFIED (low) | Unchanged since ASCE 7-95 (auditor's knowledge, not counted). |
| W13 | cirsoc102/wind.ts:219–300 (via wind-cases.ts) | Roof Cp, wind normal and parallel to ridge | grids of Fig. 2.4-1 (CIRSOC 102-2025) | Fig. 27.3-1 | S8 (partial: −0.9/−0.5/−0.3 strips, 1), S14 (1) | 2 | UNVERIFIED (low) | Values are CIRSOC 102-2025's copy of ASCE's figure; not compared cell by cell with 7-22. |
| W14 | engine/loads/wind-cases.ts:60, 215, 231, 236 | Load cases 2–4 | 0.75 with e = ±0.15 B; 0.75 both axes; 0.563 both axes with e | Fig. 27.3-8 | S2 (2), S8 (1), S14 (1) | 4 | UNVERIFIED (low) | Appendix D exemptions not applied unless the user picks "cases 1 and 3" (conservative). |
| W15 | wind-plan.ts:51 | Height h | highest level above the lowest | §26.2 (h = mean roof height; eave height for θ ≤ 10°) | S2 (2) | 2 | UNVERIFIED (risky, minor) | For pitched roofs the levels may not include the mean roof height. |
| W16 | wind-plan.ts:69–79 | Windward pressure per storey | Simpson mean of qz over the band | §27.3.1 | — | — | OK | Numerical treatment. |
| W17 | wind-plan.ts:33–36 | Refusals | flexible, non-building, open | — | — | — | OK | |
| W18 | inputs.ts:60–62 | Defaults | RC II, Exp. C, Kzt 1, enclosed, rigid | §26.7 | S2 (80 % of buildings are Exp. B) | — | OK | Exposure C is conservative against B. |
| W19 | en.ts strings, `loads.asce7.ui.windSpeedHint` | Map figures | "Fig. 26.5-1, 26.5-2" | §26.5 | S2 ("F26.5-1A-D") | 2 | UNVERIFIED (low) | 7-22 maps by Risk Category are Figs. 26.5-1A–D. |

## 4. Snow: `codes/asce7/snow.ts`

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| SN1 | snow.ts:27 | Flat roof snow load | pf = 0.7 Ce Ct pg (no Is) | Eq. 7.3-1 | S1 (2), S7 (1), S13 (1), Nivometra (1) | 5 | UNVERIFIED (low) | Is removed in 7-22 because pg is mapped per Risk Category. |
| SN2 | snow.ts:21 | pm,max by Risk Category | I 25, II 30, III 35, IV 40 psf | §7.3.3 | S1 (2), S7 (1) | 3 | UNVERIFIED (low) | S1 prints the table; its worked example has pm = 30 psf for RC II with pg = 39 psf. |
| SN3 | snow.ts:32 | pm | min(pg, pm,max) on slopes < 15° | §7.3.3 | S1 (2) | 2 | UNVERIFIED (low) | Curved roofs (vertical angle < 10°) not handled. |
| SN4 | snow.ts:16 | Clause cited for pm | §7.3.4 | §7.3.3 in 7-22 | S1 (2, twice: slide 38 and the supplemental data table) | 2 | OUTDATED EDITION | 7-16 numbering (7.3.3 was Is). Also in the en strings `loads.asce7.snow.derivation.pm`, `pmGoverns` and `psSurface`. |
| SN5 | snow.ts:22 | Low-slope limit | 15° | §7.3.3 | S15-like CIRSOC 104 `isLowSlope` (1) | 1 | UNVERIFIED (low) | |
| SN6 | snow.ts:30 → cirsoc104/snow.ts:86–91 | Cs curves | starts 5°/30° (Ct ≤ 1.0), 10°/37.5° (Ct ≤ 1.1), 15°/45° (Ct > 1.1); 0 at 70° | Fig. 7.4-1 | S1 (2: 7-22 revised the ranges to Ct < 1.1, 1.1 ≤ Ct < 1.2, Ct ≥ 1.2) | 2 | MISMATCH (conservative) | For 1.0 < Ct < 1.1 the code takes the cold curve and for 1.1 < Ct < 1.2 the coldest one; both give a larger Cs. The code already warns (`loads.asce7.snow.assumption.csCurve`). The start angles of the 7-22 curves were not verified. |
| SN7 | inputs.ts:64 (used at snow.ts:54) | Default Ct | 1.0 | Tables 7.3-2, 7.3-3 | S1 (2) | 2 | MISMATCH (unconservative default) | 7-22: heated unventilated roofs take Ct from Table 7.3-3, 1.00–1.20 (e.g. R = 30, pg = 30 psf → 1.14; R ≥ 50 → 1.2); unheated/open-air/cold-ventilated 1.2; freezer 1.3; greenhouses 0.85. The 7-16 "all others = 1.0" row is gone. The code tells the user Ct was assumed. |
| SN8 | inputs.ts:64 | Default Ce | 1.0 | Table 7.3-1 | S1 (2, table printed: B 0.9/1.0/1.2, C 0.9/1.0/1.1, D 0.8/0.9/1.0) | 2 | OK | 1.0 = partially exposed in B or C; assumption message shown. |
| SN9 | snow.ts:34 | Balanced load | max(ps, pm) | §7.3.3, §7.4 | — | — | OK | pm is a separate minimum; taking the larger as one case is safe. |
| SN10 | snow.ts:68 | Not generated | unbalanced, drifts, sliding, rain-on-snow, partial | §7.5–7.10 | — | — | OK (gap disclosed) | See COVERAGE. W2 (winter wind parameter, 7-22) not needed until drifts exist. |
| SN11 | snow.ts:12–18 | Other refs | §7.2, Eq. 7.3-1, Table 7.3-1, Table 7.3-2, Eq. 7.4-1, Fig. 7.4-1 | — | S1 (2) | 2 | OK | S1 uses the same numbers for 7-22. |

## 5. Seismic: `codes/asce7/seismic.ts`, `seismic-plan.ts`

| # | file:line | What | Our value | Clause | Sources (weight) | Σ | Verdict | Note |
|---|---|---|---|---|---|---|---|---|
| SE1 | seismic.ts:23 | Ie | I 1.0, II 1.0, III 1.25, IV 1.5 | Table 1.5-2 | S6 Tabel 4 (2), S5 §11.5.1 refers to Table 1.5-2 (2, no values), S2 (Ie = 1.0 for RC II, 2) | 6 | OK | |
| SE2 | seismic.ts:28 | steelSMF | R 8, Ω0 3, Cd 5.5 | Table 12.2-1 C.1 | S6 (2), S5 (2: 2020 NEHRP only *adds* systems to Table 12.2-1), S2 (2: "three new SFRS" are the only table change) | 6 | OK | Same three sources for SE2–SE18. |
| SE3 | seismic.ts:29 | steelIMF | 4.5, 3, 4 | C.3 | S6, S5, S2 | 6 | OK | |
| SE4 | seismic.ts:30 | steelOMF | 3.5, 3, 3 | C.4 | S6, S5, S2 | 6 | OK | |
| SE5 | seismic.ts:31 | concreteSMF | 8, 3, 5.5 | C.5 | S6, S5, S2 | 6 | OK | |
| SE6 | seismic.ts:32 | concreteIMF | 5, 3, 4.5 | C.6 | S6, S5, S2 | 6 | OK | |
| SE7 | seismic.ts:33 | concreteOMF | 3, 3, 2.5 | C.7 | S6, S5, S2 | 6 | OK | |
| SE8 | seismic.ts:34 | steelEBF | 8, 2, 4 | B.1 | S6, S5, S2 | 6 | OK | |
| SE9 | seismic.ts:35 | steelSCBF | 6, 2, 5 | B.2 | S6, S5, S2 | 6 | OK | |
| SE10 | seismic.ts:36 | steelOCBF | 3.25, 2, 3.25 | B.3 | S6, S5, S2 | 6 | OK | |
| SE11 | seismic.ts:37 | steelBRBF | 8, 2.5, 5 | B.26 | S6, S5, S2 | 6 | OK | |
| SE12 | seismic.ts:38 | specialRCWallBearing | 5, 2.5, 5 | A.1 | S6, S5, S2 | 6 | OK | |
| SE13 | seismic.ts:39 | ordinaryRCWallBearing | 4, 2.5, 4 | A.2 | S6, S5, S2 | 6 | OK | |
| SE14 | seismic.ts:40 | specialRCWallFrame | 6, 2.5, 5 | B.4 | S6, S5, S2 (also ICC Ex. 6.10 uses R = 6 for B4) | 6 | OK | |
| SE15 | seismic.ts:41 | ordinaryRCWallFrame | 5, 2.5, 4.5 | B.5 | S6, S5, S2 | 6 | OK | |
| SE16 | seismic.ts:42 | dualSMFSCBF | 7, 2.5, 5.5 | D.2 | S6, S5, S2 | 6 | OK | |
| SE17 | seismic.ts:43 | dualSMFSpecialRCWall | 7, 2.5, 5.5 | D.3 | S6, S5, S2 | 6 | OK | |
| SE18 | seismic.ts:44 | steelNotDetailed | 3, 3, 3 | H | S6, S5, S2 | 6 | OK | |
| SE19 | seismic.ts:48–53 | Ct, x (SI) | steel MRF 0.0724/0.8; concrete MRF 0.0466/0.9; EBF/BRBF 0.0731/0.75; other 0.0488/0.75 | Table 12.8-2 | S6 Tabel 18 (2, same SI values), S5 (2: 12.8.2 not amended) | 4 | UNVERIFIED (low) | Auditor converted 0.028/0.016/0.03/0.02 (ft) and got the same SI values. |
| SE20 | seismic.ts:56–64 | Cu | 1.7 (≤ 0.1), 1.6 (0.15), 1.5 (0.2), 1.4 (≥ 0.3), linear between | Table 12.8-1 | S6 Tabel 17 (2), S5 (2, not amended), S2 (Cu = 1.4 for SD1 = 0.93, 2) | 6 | OK | Linear interpolation is customary; the table has no interpolation note (not verified). |
| SE21 | seismic.ts:69–75 | SDC | SDS 0.167/0.33/0.50; SD1 0.067/0.133/0.20; RC IV one step up; S1 ≥ 0.75 → E (I–III) or F (IV) | §11.6, Tables 11.6-1, 11.6-2 | S5 (2, full text), S6 (2) | 4 | UNVERIFIED (low) | The optional "Table 11.6-1 alone" route (S1 < 0.75, Ta < 0.8 Ts …) not used: conservative. |
| SE22 | seismic.ts:80–81 | Cs, Method 2: SDS/(R/Ie), capped by SD1/(T R/Ie) (T ≤ TL) or SD1 TL/(T² R/Ie) | as written | §12.8.1.1 Method 2 | S2 ("Method 2 unchanged, based on SDS and S1", 2), S6 eq. 31–33 (2) | 4 | UNVERIFIED (low) | Method 1 (Cs = Sa(T)/(R/Ie), multi-period) not implemented; either method is permitted (S2). In ICC Ex. 6.10, Method 2 gives 0.201, Method 1 0.192. |
| SE23 | seismic.ts:83 | Cs lower bound | max(0.044 SDS Ie, 0.01) | §12.8.1.1 item 3 | S2 (applies to both methods, 2), S6 eq. 34 (2) | 4 | UNVERIFIED (low) | |
| SE24 | seismic.ts:84 | Cs lower bound for S1 ≥ 0.6 | 0.5 S1/(R/Ie) | §12.8.1.1 | S6 eq. 35 (2) | 2 | UNVERIFIED (low) | |
| SE25 | seismic.ts:94 | k | 1 (T ≤ 0.5), 2 (T ≥ 2.5), linear | §12.8.3 | S6 (2), S5 (not amended, 2), S2 (k = 1.14 at T = 0.77 s matches 1 + 0.27/2, 2) | 6 | OK | |
| SE26 | seismic.ts:96–99 | Fx = Cvx V | w h^k / Σ w h^k | §12.8.3 | S6 (2), S5 (2), S2 (2) | 6 | OK | |
| SE27 | seismic.ts:15–19 and en strings | Equation numbers | 12.8-5 (min), 12.8-6 (S1 min), 12.8-7 (Ta) | 7-22 numbering | S2 (Fx = Eq. 12.8-12 and Cvx = Eq. 12.8-13 in 7-22, against 12.8-11 and 12.8-12 in 7-16) | 2 | OUTDATED EDITION (cites only) | Method 1 added an equation, so the Ch. 12.8 numbers after 12.8-2 moved by one. Likely 7-22 numbers: min 12.8-6, S1 min 12.8-7, Ta 12.8-8 (inferred, not read). Eq. 12.8-1 (V = Cs W) is unchanged. |
| SE28 | seismic.ts:6–20 | Section refs | 11.4, 11.4.4, Table 1.5-2, 11.6, Table 12.2-1, 12.3.4, 12.4.2.2, 12.5, 12.7.2, 12.8.1.1, Table 12.8-1, Table 12.8-2, 12.8.3, 12.8.4.2 | — | S2 (same numbers in its 7-22 data tables), S5 | 4 | OK (low) | |
| SE29 | en strings `noS1`, `noTl` | Clauses cited for S1 and TL | S1 §11.4.2; TL §11.4.6 | 7-22: S1 in §11.4.3; TL in §11.4.5.2 (Figs. 22-14…22-17) | S5 (2, structure of §11.4), S2 (§11.4.2 = site class, 2) | 4 | MISMATCH (cites only) | §11.4.6 is the MCER spectrum. |
| SP1 | seismic-plan.ts:14 | Live load in W for storage | 25 % | §12.7.2(1) | S6 (2), S11 (1) | 3 | UNVERIFIED (low) | |
| SP2 | seismic-plan.ts:15, :64 | Partitions in W | max(typed, 10 psf = 0.479 kN/m²) when partitions are present | §12.7.2(2) | S6 (0.48 kN/m², 2), S11 (1) | 3 | UNVERIFIED (low) | |
| SP3 | seismic-plan.ts:16, :69, :73 | Snow in W | 20 % of pf where pf > 30 psf | §12.7.2(4) | S11 (ASCE page snippet: 45 psf and 15 %, 1), S7 ("Pf exceeds 45 psf (used to be 30 psf), 15 % (used to be 20 %)", 1), S18 (1), S1 (IBC 2024 §1605 exception changed in step from 30→45 psf and 20→15 %, 2) | 5 | OUTDATED EDITION | 7-16 values. The en string `loads.asce7.seismic.derivation.weight` also says 30 psf. |
| SP4 | seismic-plan.ts:17, :133 | Accidental torsion | ±5 % of the plan dimension across the force | §12.8.4.2 | S6 (2), S5 (not amended, 2), S2 (TIR uses accidental torsion per §12.8.4, 2) | 6 | OK | Always applied when the toggle is on (default): conservative for structures where 7-22 lets it be omitted. |
| SP5 | seismic-plan.ts:133 (orthogonal cases) | Torsion of the 30 % component too | M = 0.05 F (across + 0.3 along) | §12.8.4.2 | S6 (2: the 5 % need not be applied in both orthogonal directions at once) | 2 | MISMATCH (conservative, minor) | Intentional (test "the 30 % companion carries its own accidental torsion"). |
| SP6 | seismic-plan.ts:31–32 | SDS, SD1 from MCE | 2/3 SMS, 2/3 SM1 | §11.4.4 Eqs. 11.4-1, 11.4-2 | S5 (2, printed), S6 (2) | 4 | UNVERIFIED (low) | |
| SP7 | seismic-plan.ts:35 | Site class F | blocked | §11.4.2, §20.2.1 | S5 (2), S2 (2) | 4 | OK (safe) | Refusing is always safe. |
| SP8 | inputs.ts:38–39 | Site classes | A, B, BC, C, CD, D, DE, E, F | §11.4.2, Table 20.2-1 | S5 (2), S2 (2) | 4 | UNVERIFIED (low) | |
| SP9 | inputs.ts:66 | Default site class | D | §11.4.2.1: the most critical of C, CD and D | S5 (2), S2 (2) | 4 | UNVERIFIED (low) | Label only: SDS/SD1 are typed, so the class does not change numbers here. |
| SP10 | seismic-plan.ts:84–86 | Period | Ta = Ct hn^x; T = min(T computed, Cu Ta) or Ta | §12.8.2, §12.8.2.1 | S6 (2), S5 (2), S2 (2) | 6 | OK | |
| SP11 | seismic-plan.ts:92 | ρ multiplies the E case | Eh = ρ QE | §12.4.2.1 | S6 (2), S2 (redundancy §12.3.4, 2) | 4 | UNVERIFIED (low) | |
| SP12 | inputs.ts:66; seismic-plan.ts:45, :94 | Default ρ | 1.0, warned only when ρ > 1 in SDC A–C | §12.3.4.2 | S2 (2: example gives ρ = 1.3 in one direction of an SDC D building) | 2 | UNVERIFIED (risky) | For SDC D–F, ρ = 1.3 unless §12.3.4.2 is met. No warning when ρ = 1.0 in SDC D–F. |
| SP13 | inputs.ts:66 | Default system | steelSMF (R = 8) | — | — | — | UNVERIFIED (risky) | The largest R in the list is the default: a user who skips the field gets the smallest base shear. |
| SP14 | seismic-plan.ts:136 | Orthogonal combination | 100 % + 30 % | §12.5.3.1(b), §12.5.4 | S6 (2), S2 (2) | 4 | UNVERIFIED (low) | |
| SP15 | seismic-plan.ts:158 | Ev = 0 when SDS ≤ 0.125 | as written | §12.4.2.2 Exc. | S6 (2) | 2 | UNVERIFIED (low) | |
| SP16 | seismic-plan.ts:159 | Ev | 0.2 SDS D | §12.4.2.2 | S6 (2), S1/S2 (Ev in combos 6/7, 2, no coefficient) | 2–4 | UNVERIFIED (low) | The 7-22 alternative with the vertical spectrum (§11.9, Ev = 0.3 Sav D) not implemented. |
| SP17 | seismic-plan.ts:165 | Sign of Ev | + in combination 6, − in combination 7 | §2.3.6 | S6 (2) | 2 | UNVERIFIED (low) | |
| SP18 | seismic-plan.ts:95 | Not generated | Ω0 combinations, Ax, drift with Cd, height limits | §12.4.3, §12.8.4.3, §12.8.6, §12.12, Table 12.2-1 | — | — | OK (gap disclosed) | |
| SP19 | seismic-plan.ts (absent) | §12.8.1.3 cap of SDS for Cs | not applied | §12.8.1.3 (7-22 adds R ≥ 3) | S2 (2) | — | OK | Permissive provision; omitting it is conservative. |

---

## Counts

| Verdict | Count | Rows |
|---|---|---|
| OK | 118 | 57 occupancy values (T1–T57) + T59; 17 seismic systems (SE2–SE18); the rest listed above |
| MISMATCH | 8 | T3 (armories reduction flag), L9, L11, W7, SN6, SN7, SE29, SP5 |
| OUTDATED EDITION | 3 | SN4, SE27, SP3 |
| UNVERIFIED | 52 | risky: C14, W15, SP12, SP13; the other 48 are low risk (all sources found agree, weight < 6) |

Rows with two verdicts (T3, T8) count the value as OK and the reduction flag separately: T3's flag as
MISMATCH, T8's flag as UNVERIFIED (the two legal sources disagree). F6 points to SP1 and is not counted.
