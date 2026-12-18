# Evaluation

Two kinds, kept apart.

## Deterministic (runs in CI, no assistant)

`web/src/lib/mcp/__tests__/`, 90 tests in 10 files:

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

Tolerances are stated in `reference.test.ts` with their reason: 1e-5 relative for closed forms the element reproduces exactly (answers carry six significant figures), 1e-3 for eigenvalues of a member cut into 10 elements, 1 % for P-Delta against the exact stability-function answer. `equivalence.test.ts` requires 1e-12.

## With a real assistant (costs usage; not run)

`web/mcp/eval/scenarios.mjs`: 60 situations, 31 in Spanish and 29 in English: create (10), edit and keep what was not asked to change (8), units (6), explain (5), compare (5), detect errors (6), reproduce (4), open in Stabileo (3), recover from the user's mistakes (5), requests outside the beta (8). Kinds: 44 complete, 2 incomplete, 2 ambiguous, 1 contradictory, 11 physically or technically wrong. Each is graded from the tool calls and the final answer: tools that must and must not be called, what the answer must and must not say, and numbers with a tolerance.

`web/mcp/bench/`: 13 problems with closed-form answers worked out by an independent plane-frame solver that shares no code with Stabileo, each run with the tools and, with `BASELINE=1`, without them.

To run them (after `npm run mcp:build && npm run mcp:package`, with Claude Code signed in):

```bash
STABILEO_EVAL_ACCEPT_COSTS=1 node mcp/eval/run.mjs            # all 60, or give ids
STABILEO_EVAL_ACCEPT_COSTS=1 MODEL=<model> node mcp/eval/run.mjs c01 d02 s01
STABILEO_EVAL_ACCEPT_COSTS=1 BASELINE=1 node mcp/bench/run.mjs
```

Both refuse to start without `STABILEO_EVAL_ACCEPT_COSTS=1`. Each run gets its own folder (with `fixtures/galpon.ded` copied in) and writes the transcript, the tool calls, pass or fail with reasons, time and cost to `mcp/dist/eval/<date>/results.json`. For Codex, replace the `claude -p` line with `codex exec` and its MCP configuration; the grading reads only tool names and the final text.

## Cost of running it (estimate, not measured)

Prices from Anthropic's published rates (per million tokens): Claude Opus 5.5 $4 input, $20 output, $0.20 cache read; Claude Sonnet 5.5 $2, $10, $0.10. A scenario is a Claude Code session of about 8 to 10 requests: a prefix of about 30,000 tokens (Claude Code's own instructions and the 29 tool definitions, cached after the first request), context growing to about 60,000, about 10,000 output tokens including thinking. That is roughly 400,000 input tokens, 90 % of them cache reads.

| Run | Sessions | Opus 5.5 | Sonnet 5.5 |
|---|---|---|---|
| 60 scenarios | 60 | about $27 | about $14 |
| Bench with tools | 13 | about $6 | about $3 |
| Bench without tools (`BASELINE=1`) | 13 | about $2 | about $1 |
| All | 86 | **about $35 (range $20–80)** | **about $18 (range $10–40)** |

The range covers scenarios that loop longer than planned. With Claude Code signed in to a subscription plan instead of an API key, the run uses the plan's usage instead of dollars. `run.mjs` records the cost Claude Code reports for each session (`cost_usd`), so the first ten scenarios give the real figure before running the rest.
