# Architecture

## The local server

```
assistant ──stdio JSON-RPC──▶ server.js (MCP SDK, stdio transport)
                                 │
                                 ▼
                     registry.callTool (one call at a time, units read, provenance added)
                                 │
            ┌────────────┬───────┴────────┬──────────────┬─────────────┐
            ▼            ▼                ▼              ▼             ▼
       tools-model   generators     tools-analysis   tools-trust   tools-interop, report, edu
            │            │                │              │             │
            └────────────┴──── the app's stores (modelStore, resultsStore, certificateStore) ──┘
                                          │
                                          ▼
                     the app's solve paths (live-calc runGlobalSolve, PRO advanced paths)
                                          │
                                          ▼
                           Stabileo engine (Rust → WebAssembly, in process)
```

The server is the web app's own code run in Node: the same stores, the same solve paths and the same engine binary. Nothing structural is reimplemented in the MCP layer, which is what makes the results equal to the app's (`equivalence.test.ts` opens MCP models through the app's link loader and project reader and compares every number).

| Module (`web/src/lib/mcp/`) | What |
|---|---|
| `workspace.ts` | The models of a session as snapshots; loads one into the stores when a tool needs it; revisions, undo, rollback of a failed change; size limits |
| `registry.ts` | The tool list, one entry point per call, units, provenance (server, engine, model revision and fingerprint), errors |
| `scope.ts` | Which load case or combination a call means; never a default when there are several |
| `results.ts` | Summaries of results, the verification of each, the app's Diagnostics |
| `create-model.ts`, `tools-model.ts`, `generators.ts` | Building and changing models through the store's own snapshot and CRUD, and PRO's generators |
| `tools-analysis.ts` | Solve (the app's Solve), modal and buckling and P-Delta (the PRO Advanced tab's paths with a load source) |
| `tools-trust.ts`, `fingerprint.ts` | verify_result, bundles, the structural fingerprint |
| `files.ts` | The one folder and every file access |
| `view.ts` + `web/mcp/viewer/` | What the MCP Apps viewer draws, and the viewer itself (three.js, one HTML file) |
| `doctor.ts`, `catalog.ts` | The installation check, the generated tool catalogue |
| `web/mcp/server.ts`, `vite.config.ts`, `package.mjs` | Entry point, bundling, packaging |

## What it depends on in the app

Main only. The beta does not depend on the AI chain (#2729 → #2874 → … → #2931). Modules of the app it calls: `store/model.svelte`, `store/results.svelte`, `store/certificate.svelte`, `store/dynamic-input`, `store/generator-apply`, `store/generated-structures`, `engine/live-calc`, `engine/advanced-load-source`, `engine/eigen-mesh`, `engine/known-issues`, `engine/wasm-solver`, `engine/generators/*`, `engine/diagrams-3d`, `pro/diagnostics-list`, `model/code/*`, `store/file`, `provenance/*`. One change to the app: the generators' default profiles moved to `engine/generators/default-profiles.ts`, read by the PRO panel and by the MCP.

## A shared layer for the MCP, the in-app AI and later integrations

Today the in-app assistant (AI chain) and the MCP each wrap the app with their own tool layer. They should share, not duplicate:

| Shared capability | Today in main | Today in the AI chain | Proposal |
|---|---|---|---|
| Model construction from a spec, with full validation | `mcp/create-model.ts` | `ai/capabilities/build-model` + `validate-snapshot` (short section list) | One `model/spec` module both call; the AI keeps its short list as a prompt choice, not as validation |
| Partial edits | `mcp/tools-model.ts` edit_model (store CRUD) | `ai/capabilities/edit-model` | One edit module over the store, used by both |
| Generators with parameters | PRO generators (`engine/generators/*`) | `ai/capabilities/parametric` (sheds, footbridges, with loads and sites) | Move the parametric layer under `engine/generators` so the MCP gets footbridges and loaded sheds without importing `ai/` |
| Scope resolution, verification statuses, result summaries | `mcp/scope.ts`, `mcp/results.ts` | parts inside the AI's tools | A `results/verified` module both use, so "certified" means the same in the chat and in the app |
| Engineering review | `pro/diagnostics-list` (Diagnostics) | `review/senior-review` (design-dependent) | MCP keeps Diagnostics until senior review leaves trial |

The rule: the MCP and the AI are clients of the same capabilities; neither owns engineering logic.

## Evolution

| Stage | What changes | Depends on |
|---|---|---|
| MCP Local (this beta) | stdio, local engine, no account | Nothing external |
| MCP Local 1.0 | Shared layer above; footbridge and loaded-shed generators; imports (STAAD, SAF, DXF) once tested; signed releases | The shared layer landing in main |
| MCP Cloud | Streamable HTTP with one isolated worker per session (the stores are process-global, so never two sessions per process), authentication, quotas, no file access, audit log | A security review of its own; `local/mcp` has a first HTTP transport to start from |
| Accounts and credits | The cloud server validates a Stabileo token; design-code checks offered to signed-in users when they leave trial | Backend accounts; the decision on what is paid |
| API for third parties | The same tool layer behind a versioned REST/JSON API; the bundle format as the exchange format | MCP Cloud's isolation |
| Python | A thin client over the API or over the local server's stdio (`local/mcp` has a draft) | API or stdio stability |
| BIM | IFC import exists in the app; MCP tools over it, SAF exchange | Tested importers |
| Large models remotely | The engine run in a worker pool server-side with progress and cancellation | MCP Cloud |
