# Stabileo AI: failures and the tests that keep them fixed

Every failure of the AI features a person met, or a test found, gets an entry: what was seen, why it
happened, what changed, and the test that fails if it comes back. An entry without a test is not
closed. New failures take the next number. This is the AI's counterpart of the engine's advisories.

| Id | Seen | Symptom | Cause | Fix | Regression test |
|---|---|---|---|---|---|
| AI-2026-001 | 2026-12-15, crane shed "Nave 18 42 m" | Sizing to CIRSOC 301 went round in circles and never finished | A member that failed in the heaviest profile of its family kept being retried in the same family, and a lighter split restarted from the profile it had | Sizing leaves the family (WIDER) when its heaviest fails, splits lighter members from the family's lightest, and stops at 12 passes with a change of scheme proposed | `web/src/lib/review/__tests__/sizing-beyond-family.test.ts` |
| AI-2026-002 | 2026-12-15, stadium request | "La validación falló: section 1: iz is not that of HEM 1000" | `create_model` sections were validated before the catalogue's geometry was put on them | Catalogue geometry first, then `validateSnapshot` | `web/src/lib/ai/capabilities/__tests__/build-model.test.ts`, `web/src/lib/ai/__tests__/ai-section-parity.test.ts` |
| AI-2026-003 | 2026-12-15, stadium request | "Otra consulta tuya sigue en curso" with nothing the person could do | A request cut on its way held the account's one slot until its 20-minute stale limit | `DELETE /api/v1/ai/requests/in-flight` ("Cancelar la consulta trabada"); a caller that hangs up frees the slot at once | `backend/apps/stabileo_ai/test/stabileo_ai/controllers/account_controller_test.exs`, `proxy_controller_test.exs` |
| AI-2026-004 | 2026-12-15, stadium request | "Falló la solicitud de IA" or "api error" with no cause | Provider errors raised mid-stream, with no status, were mapped to an unknown kind without their words | Mid-stream errors map to "unavailable" with the provider's own text, the key redacted | `web/src/lib/ai/__tests__/provider-errors.invariants.test.ts` (any thrown value, any key) |
| AI-2026-005 | 2026-12-15, plan reading | White boxes covering the drawing | The labels' halo was a CSS width, which in a viewBox to scale is that many metres | The halo is 2.5 screen pixels, set from the zoom | `web/e2e/plan-reading.spec.ts` (workspace flows); no unit test: a visual check |
| AI-2026-006 | 2026-12-15, plan reading | Walls missing where windows were; doors read as windows | Windows were on a furniture layer, and DXF arc angles were read as degrees when the parser gives radians | Openings read from gaps in the walls; a door is a gap with a quarter-turn swing of its width | `web/src/lib/plan-reading/__tests__/dxf-walls.test.ts`, `invariants.test.ts` |
| AI-2026-007 | 2026-12-16, invariant test | An upper floor placed half a metre off when its partitions sat half a metre from the lower floor's | Every wall weighed the same, so three partitions outvoted the façade, and a stair counted as met within 60 cm | Outline walls weigh three times a partition; a stair is met within 25 cm | `web/src/lib/plan-reading/__tests__/invariants.test.ts` |
| AI-2026-008 | 2026-12-16, contract fuzzer | Placing an AI arch truss threw the engine's raw "Enter a finite number" | A span or rise vanishing against the other passed the validators and gave an infinite radius | The AI's generator parsers refuse a geometry with a point at infinity | `web/src/lib/ai/__tests__/tool-contract.invariants.test.ts` |
| AI-2026-009 | 2026-12-15, review by Javier | An answer cut by the 15-minute timeout, a hang-up or a release was never charged | A stream cut before its usage chunk carries no cost | The generation id is kept as it arrives; its cost is read from OpenRouter later, once, with retries; `missing` when it never comes | `backend/apps/stabileo_ai/test/stabileo_ai/generation_cost_test.exs`, `ledger_invariants_test.exs` |
| AI-2026-010 | 2026-12-15, merge of main into #2729 | Two lines of #2874 (Gemini) appeared in #2729's merge | git rerere replayed a resolution recorded on a branch that had them | Resolution redone by hand; every merged line checked against both parents | Process: after a merge, every added line must exist in one of its parents (the check in the merge notes) |
| AI-2026-011 | 2026-12-16, example tests written against mutation survivors | French and Italian floor titles ("Premier étage", "Primo piano") named no floor, so those plans kept the reading order | JavaScript's `\b` takes an accented letter for a boundary, and "piano" was not a floor word | Titles matched as whole words with Unicode letters; "piano" and "piano terra" added | `web/src/lib/plan-reading/__tests__/dxf-floors.test.ts` |
| AI-2026-012 | 2026-12-16, example tests written against mutation survivors | Reordering the levels so a floor placed by hand became the reference shifted every other floor by that floor's old placement | The aligner placed the others over the new reference as it was placed, then dropped its placement | The others are placed over the reference on its own, and hand placements are restated in its frame | `web/src/lib/plan-reading/__tests__/align-cases.test.ts` |

## The invariant suites

| Suite | What must hold | Where |
|---|---|---|
| Plan reader | A drawing reads the same wherever it sits, turned by any quarter, in metres or millimetres; floors drawn side by side come out the same, ordered by their titles; the alignment of two floors recovers any shift and quarter turn through their shared stair | `web/src/lib/plan-reading/__tests__/invariants.test.ts` |
| Predimensioning | A longer span, heavier load or more storeys never give a smaller member; sizes stay at or above their minimum and on their step | `web/src/lib/ai/knowledge/__tests__/predimension-invariants.test.ts` |
| Tool contract | Every tool, fed inputs from its own schema and then bent, places a sound model or is refused with a reason; the same for every edit tool on a model | `web/src/lib/ai/__tests__/tool-contract.invariants.test.ts` |
| Provider errors | Whatever a provider, its SDK or the network throws reaches the person as a known kind, never with the key | `web/src/lib/ai/__tests__/provider-errors.invariants.test.ts` |
| Balance | Under any order of grants, answers, cuts, late and lost costs and releases mid-stream, the balance is the sum of the ledger and each request is charged at most once, its cost plus the markup | `backend/apps/stabileo_ai/test/stabileo_ai/ledger_invariants_test.exs` |

The suites run with fixed seeds in the normal unit passes. `FC_SEED=<n> FC_RUNS=<n>` searches longer
on demand; a counterexample found that way becomes a fixed case in its suite and, if it was a real
fault, an entry above. `make mutants.web.ai` measures how many planted defects in the AI's deterministic core these suites
catch. First run, 2026-12-16: 45 % (predimension.ts 63 %, align.ts 57 %, dxf-floors.ts 34 %, provider
error mapping 7 %). After example tests aimed at the survivors: predimension.ts 87 %, align.ts 71 %,
dxf-floors.ts 73 %, the error mapping 92 %; 75 % in all. The engine's critical TypeScript aims at 90 %.
