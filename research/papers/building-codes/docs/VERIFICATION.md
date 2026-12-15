# Verifying each code with people outside the project

A code is trusted in Stabileo when people who did not write it have reproduced its results. This page sets out
how that is organised: what is checked, by whom, against what, and when a case counts as verified.
[METHOD.md](METHOD.md) covers how a code is found, broken down and encoded; this page starts where the code
already runs.

## What is checked for every code

For each code, four layers, each with its own evidence:

| Layer | Question | Evidence |
|---|---|---|
| Values | Is every factor, table cell and limit the one the official text prints? | Three sources per value, weighing 6 with one official or legal (the profile's `alsoIn`); a reviewer from the country rereads each citation |
| Procedures | Does each formula reproduce the clause, including its limits of application and its refusals? | A unit test per clause, written from the text, with the clause number in its name |
| Worked cases | Does a whole member, frame or load case come out as the issuing body or an independent author worked it? | Published worked examples reproduced by a test; for Argentina, INTI-CIRSOC's own example books |
| Cross-checks | Does the same case agree with an independent calculation and with the comparison against its mother and siblings? | A collaborator's own calculation (hand, spreadsheet or independent software, never named in the repository); the cases of [COMPARISON.md](COMPARISON.md) |

A code reaches **validated** for a role when the four layers are complete for that role. Until then it stays
**provisional**, and the app says so where it shows the result.

## The reference cases

Every code gets the same set of cases, so results can be compared across codes and repeated by any collaborator.

| Case | Content | Roles it exercises |
|---|---|---|
| R1 | Office floor: dead and live load on a 6 m simple span and a two-bay continuous beam, with and without live-load reduction | basis, imposed |
| R2 | Low-rise building, 10 m high, 20 × 30 m plan: wind on walls and roof, both directions | wind |
| R3 | Gabled roof at a snowy site, with drift at a parapet | snow |
| R4 | Three-storey concrete frame at a site of about 0.25 g on stiff soil: static and modal spectral base shear, storey drifts | seismic |
| R5 | The C1/C2 beam: flexure, shear with and without stirrups, minimum steel, deflection | concrete |
| R6 | A tied column under axial load and moment, and a slender one | concrete |
| R7 | The C3 column and C5 tension member; a braced and an unbraced IPE beam | steel |
| R8 | A bolted and a welded joint | steel connections |

The cases C1 to C3 and C5 to C8 (there is no C4) already run in the app for the codes it implements
(`web/src/lib/engine/design/other-codes/__tests__/code-comparison.test.ts`). Each new code adds its column to
them, and each case adds its rows as the engines grow.

## Who checks

| Collaborator | What they bring | What they check |
|---|---|---|
| University chairs that teach the code | Course material and worked examples; students for repeated calculation | Procedures and worked cases, R1 to R7 |
| Engineering firms that design with the code daily | Real projects and their calculation notes | Worked cases and cross-checks, with project data anonymised |
| The issuing body or its committees, where they take part | The official interpretation | Values and the errata the audit finds |
| Independent engineers | Their own calculations | Any case, as a second reading |

At least two collaborators from different organisations verify each case. A case counts as verified when both
agree with the app within the tolerance below, or when a disagreement is traced to a cause and fixed or recorded.

## Tolerances

| Quantity | Tolerance |
|---|---|
| A factor, coefficient or table value | exact |
| A load, force or strength computed from them | 0.5 %, or the rounding the worked example prints |
| A whole-structure result (base shear, drift, a member force) | 1 %, with the analysis model described so it can be repeated |

A larger difference is never accepted by widening the tolerance. It is traced to the input, the formula, the
example or the code text, and the cause is recorded with the case.

## How a collaborator takes part

1. Pick a code and a reference case from the status table below, or propose one.
2. Calculate it independently and send the inputs, the result and how it was obtained, in an issue or by email.
   The calculation is described by its method; commercial software is not named in the repository.
3. A maintainer compares it with the app. Agreement is recorded in the case's test, with the collaborator's
   organisation as the source; a disagreement opens an issue with both calculations.
4. Code text never enters the repository: only values with their clause numbers.

## Status

| Code | R1 | R2–R4 | R5–R6 | R7–R8 | Collaborators |
|---|---|---|---|---|---|
| CIRSOC 101-2025 | combinations (C6) | | | | to be invited |
| CIRSOC 102-2025 | | velocity pressure against ASCE 7-22 (C7) | | | to be invited |
| CIRSOC 201-2025 and 2005 | | | flexure and shear (C1, C2); INTI examples in the engine tests | | to be invited |
| CIRSOC 301-2018 | | | | compression and bolted tension (C3, C5); INTI examples in the engine tests | to be invited |
| ASCE 7-22 | combinations (C6) | velocity pressure (C7); seismic coefficient (C8) | | | to be invited |
| ACI 318-19 | | | flexure (C1) | | to be invited |
| AISC 360-16 | | | | C3, C5 | to be invited |
| EN 1990, recommended values and the UK annex | combinations (C6) | | | | to be invited |
| EN 1992-1-1 | | | flexure (C1) | | to be invited |
| EN 1993-1-1 | | | | C3, C5 | to be invited |
| TS 500:2000, TBDY 2018 | combinations (C6) | seismic coefficient against ASCE 7-22 (C8) | | | to be invited |

An entry means the case runs in the app and a test checks it against the clauses by hand. It becomes verified
when two collaborators have reproduced it. The empty cells are the work ahead, and planned codes join the table
when their profiles run.
