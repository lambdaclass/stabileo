# Evaluation

Two kinds, kept apart.

## Deterministic (runs in CI, no assistant)

`web/src/lib/mcp/__tests__/`, 59 tests:

| File | What |
|---|---|
| `reference.test.ts` | 20 structures against closed forms or statics: beams, cantilever, continuous beam, plane truss, portal, space frame, footbridge girder, shed, self-weight, combined loads, applied moments, combinations, settlement, internal hinge, tension-only bracing, unstable model, modal, buckling, P-Delta, change and re-solve |
| `equivalence.test.ts` | MCP models opened through the app's link loader and project reader; every number of every case and combination compared with the app's own Solve |
| `trust.test.ts` | Verification as evidence, scopes never picked by default, buckling and P-Delta under a defined load state, no hidden mutation, rollback, self-weight statements |
| `files-bundles.test.ts` | The folder sandbox, no overwrite, size cap, bundle integrity against changed, forged, damaged and foreign files |
| `features.test.ts` | Units, every generator, sweeps, comparisons, the PDF report, the stiffness method, the published examples |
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
