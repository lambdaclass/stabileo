# Evaluation

Two kinds, kept apart.

## Deterministic (runs in CI, no assistant)

`web/src/lib/mcp/__tests__/`, 34 files, among them:

| File | What |
|---|---|
| `reference.test.ts` | 20 structures against closed forms or statics: beams, cantilever, continuous beam, plane truss, portal, space frame, footbridge girder, shed, self-weight, combined loads, applied moments, combinations, settlement, internal hinge, tension-only bracing, unstable model, modal, buckling, P-Delta, change and re-solve |
| `equivalence.test.ts` | MCP models opened through the app's link loader and project reader; every number of every case and combination compared with the app's own Solve |
| `trust.test.ts` | Verification as evidence, scopes never picked by default, buckling and P-Delta under a defined load state, no hidden mutation, rollback, self-weight statements |
| `files-bundles.test.ts` | The folder sandbox, no overwrite, size cap, bundle integrity against changed, forged, damaged and foreign files |
| `features.test.ts` | Units, every generator, sweeps, comparisons, the PDF report, the stiffness method, the published examples |
| `verify-policy.test.ts` | The judgement across six orders of magnitude, Codex's case, per-number evidence for reactions, sums, end forces, diagram extremes, displacements, rotations, frequencies and buckling factors |
| `scopes-repro.test.ts` | Case and combination naming (capitals, numbers, types, empty cases, zero factors, imported ambiguities, settlements), and what each bundle digest covers |
| `propagation.test.ts` | A result reported as not converged, followed through every tool, the report, the viewer and bundles |
| `files-hardening.test.ts` | Links at any depth, dangling links, races on one name, temporary files, the session's memory budget |
| `contract.test.ts` | The tool list, schemas, the generated catalogue, answer sizes on an 845-member model |
| `metamorphic.test.ts` | Oracles from outside the engine (a point load off the middle that tells member ends apart, the same beam written from its other end; a two-bay portal against the bench's independent solver) and relations any linear analysis keeps: equilibrium worked out from the input, scaling, translation with renumbering, units, symmetry, self-weight counted once; `verify_result` on a wrong sign, a factor of 1000, another case's value and a tolerance that would accept zero |
| `bench-oracle.test.ts` | The bench's four hard tasks (continuous beam, two-storey frame, Pratt truss, gable frame) by fixed tool calls, against the answers of `mcp/bench/reference.mjs`, a solver written apart from Stabileo: an API rehearsal, no assistant |
| `roundtrip.test.ts` | A model saved as .ded and bundle and opened in a new session: geometry, hypotheses, results and provenance identical; the bundle replays with the same digests and engine build |
| `sweep.test.ts` | `parametric_sweep` rows equal each variant run alone, in any order; a variant that cannot be built changes no other row and no model of the session |
| `persist.test.ts` | State saved for a restart: full disk, no permission, lost or damaged files, the session restored field by field |
| `cases-selfweight.test.ts`, `fidelity.test.ts` | Self-weight in one named case; what is left out of a PRO project, only with acceptance, and said in every answer |
| `pro-analysis.test.ts` | Rigid diaphragms, connectors, stated self-weight and response-spectrum cases against the app's PRO solve and hand calculations |

Tolerances are stated in `reference.test.ts`, `metamorphic.test.ts` and `bench-oracle.test.ts` with their reason: 1e-5 relative for closed forms the element reproduces exactly (answers carry six significant figures), 1e-3 for eigenvalues of a member cut into 10 elements, 1 % for P-Delta against the exact stability-function answer. `equivalence.test.ts` requires 1e-12.

## With a real assistant (costs usage; not run)

`web/mcp/eval/scenarios.mjs`: 60 situations, 31 in Spanish and 29 in English: create (10), edit and keep what was not asked to change (8), units (6), explain (5), compare (5), detect errors (6), reproduce (4), open in Stabileo (3), recover from the user's mistakes (5), requests outside the beta (8). Kinds: 43 complete, 2 incomplete, 2 ambiguous, 1 contradictory, 12 physically or technically wrong. In 27 of them only the tools called are judged, not what the answer says: `passed_on_tools_alone` counts those apart, and they are no evidence of a right answer. In `d03` the server cannot tell, and an assistant that reports agreement fails. Each is graded from the tool calls and the final answer: tools that must and must not be called, what the answer must and must not say, and numbers with a tolerance.

`web/mcp/bench/`: 13 problems with closed-form answers worked out by an independent plane-frame solver that shares no code with Stabileo, each run with the tools and, with `BASELINE=1`, without them.

To run them (after `npm run mcp:build && npm run mcp:package`, with Claude Code signed in):

```bash
export STABILEO_EVAL_ACCEPT_COSTS=1 STABILEO_EVAL_MAX_USD=5      # the most the run may spend
STABILEO_EVAL_PLAN=1 node mcp/eval/run.mjs b01 b04 b10           # what would run; starts nothing
MODEL=<model> node mcp/eval/run.mjs b01 b04 b10                  # ids, or none for all 60
BASELINE=1 node mcp/bench/run.mjs
```

`mcp/eval/spend.test.mjs` runs both with a stand-in for the assistant, at no cost. Both refuse to start without `STABILEO_EVAL_ACCEPT_COSTS=1` and `STABILEO_EVAL_MAX_USD`. Both run on the quota of a Claude subscription and nothing else: they refuse to start with an API key or another provider in the environment, without a subscription signed in, or when the account has paid extra usage turned on (or that is unknown), and start no other session once one reports that paid usage began. `STABILEO_EVAL_PAID=1` accepts charges. Each session is started with `--max-budget-usd`: 1 US$ (`STABILEO_EVAL_SESSION_USD`) or what is left of the total, whichever is less; one that does not report its cost counts as its whole limit. With nothing left the run ends, and what was not run is counted apart, neither passed nor failed. A session cut before it answers fails. The assistant can pass its limit by the request in progress when it is reached. Each session runs in an empty folder outside the repository, without the assistant's own tools and without the settings of whoever runs it: the expected answers are files of this repository, and a `CLAUDE.md` in reach would change what is measured. All the models are synthetic: the prompts and the two projects in `mcp/eval/fixtures/`. Each run gets its own folder (with `fixtures/galpon.ded` copied in) and writes the transcript, the tool calls, pass or fail with reasons, time and cost to `mcp/dist/eval/<date>/results.json`. For Codex, replace what `ask` in `mcp/eval/spend.mjs` starts with `codex exec` and its MCP configuration; the grading reads only tool names and the final text.

## The least to run before publishing

| Step | Sessions | At list prices |
|---|---|---|
| `b01` alone with Sonnet 5.6, to see that installation, tools and grading work end to end | 1 | about $0.15 |
| `b01` to `b10` with Sonnet 5.6 | 10 | about $2.20 |
| `b01` to `b10` with Opus 5.6 | 10 | about $4.40 |
| **Total** | **21** | **about $7** |

Set `STABILEO_EVAL_MAX_USD=3` for the Sonnet runs and `6` for the Opus one. What to look at, in this order: a wrong number given as right (stops the release), a warning of the server left out of the answer, a tool never found or called with arguments it refuses, and failures of the grading itself. A release needs the ten to pass with both models, or each failure read and explained. The other 60 scenarios, repetitions and the bench measure how much it varies and can wait for the public beta.

## Ten scenarios for the private beta (not run)

`web/mcp/eval/beta-ten.mjs`, ids `b01` to `b10`, graded like the bank above. Chosen for what five external engineers will do first and for the traps that would make a number be trusted when it should not: a first beam to the link (b01), combinations and a hand check (b02), a generated shed to a PDF report (b03), another program's numbers with a sign and a unit error (b04), a PRO project with a rigid diaphragm, solved as PRO does (b05, `fixtures/pro-diaphragm.ded`), buckling against Euler and P-Delta near the critical load (b06), modes with mass participation (b07), a section choice by deflection (b08), reproducibility and what the digests do not prove (b09), and tension-only members that do not converge with an ambiguous case name and a unit in tonnes (b10).

Estimate per scenario and run, from the requests a run of it needs: a prefix of 30,000 tokens (Claude Code's own instructions, the server's tool definitions, about 10,600 tokens when it had 29 and about 15,600 with today's 34, and its instructions, about 500) written to the cache once and read from it on every later request; each request adds the tool result and the reply; prices as below.

| # | Scenario | Requests | Tool result per request | Output per request | Opus 5.6 | Sonnet 5.6 |
|---|---|---|---|---|---|---|
| b01 | First beam, from install check to the link | 5 | 1.5k | 0.8k | $0.29 | $0.15 |
| b02 | Portal frame with wind and combinations, checked against a hand calculation | 9 | 2.5k | 1.2k | $0.55 | $0.28 |
| b03 | Generated shed: solve, buckling of a named combination, PDF report | 8 | 3.0k | 1.2k | $0.52 | $0.26 |
| b04 | Numbers from another program checked, with sign conventions | 6 | 2.5k | 1.5k | $0.45 | $0.22 |
| b05 | PRO project with a rigid diaphragm (estimated for its earlier wording, which had one more step) | 6 | 2.0k | 1.2k | $0.39 | $0.20 |
| b06 | Column: buckling against Euler and P-Delta near the critical load | 7 | 2.5k | 1.5k | $0.50 | $0.25 |
| b07 | Two-storey frame: modes, mass participation, a hand check of the first period | 6 | 3.0k | 1.2k | $0.42 | $0.21 |
| b08 | Section comparison with a parametric sweep and a recommendation | 6 | 4.0k | 1.2k | $0.44 | $0.22 |
| b09 | Reproducibility: bundle, replay, what each digest proves | 5 | 2.0k | 1.0k | $0.33 | $0.16 |
| b10 | Traps: tension-only members that do not converge, ambiguous case names, a wrong unit | 8 | 2.0k | 1.5k | $0.54 | $0.27 |
| | All ten, once | | | | **$4.44** | **$2.22** |

Three runs of each (to see how much the assistant varies) cost about $13 with Opus 5.6 and $7 with Sonnet 5.6; a run that loops twice as long as planned doubles its line. The first run's `cost_usd` replaces these figures.

## Cost of running it (estimate, not measured)

Prices from Anthropic's published rates on 29 December 2026 (per million tokens): Claude Opus 5.6 $4 input, $20 output, $0.20 cache read; Claude Sonnet 5.6 $2, $10, $0.10. A scenario is a Claude Code session of about 8 to 10 requests: a prefix of about 30,000 tokens (Claude Code's own instructions and the 29 tool definitions, cached after the first request), context growing to about 60,000, about 10,000 output tokens including thinking. That is roughly 400,000 input tokens, 90 % of them cache reads.

| Run | Sessions | Opus 5.6 | Sonnet 5.6 |
|---|---|---|---|
| 60 scenarios | 60 | about $27 | about $14 |
| Bench with tools | 13 | about $6 | about $3 |
| Bench without tools (`BASELINE=1`) | 13 | about $2 | about $1 |
| All | 86 | **about $35 (range $20–80)** | **about $18 (range $10–40)** |

The range covers scenarios that loop longer than planned. On a subscription the run uses the plan's quota instead of dollars, and these figures say how much of it. `run.mjs` records the cost Claude Code reports for each session (`cost_usd`), so the first ten scenarios give the real figure before running the rest.
