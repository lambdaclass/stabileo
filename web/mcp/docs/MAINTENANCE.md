# Maintenance guide

## When the app or the engine changes

The MCP calls the app's stores and solve paths directly. A change in main reaches the MCP at the next build; the tests that would notice:

| Change in main | Test that notices |
|---|---|
| Solve, combinations, self-weight, certificates | `reference.test.ts` (closed forms), `trust.test.ts` |
| Link format, project file format | `equivalence.test.ts` (opens MCP models through the app's own loader and compares every number) |
| PRO generators | `features.test.ts` (every kind generates and solves), `reference.test.ts` 7 and 8 |
| Advanced load source, eigen divisions | `trust.test.ts` (buckling and P-Delta under a combination), `reference.test.ts` 17 to 19 |
| Diagnostics | `contract.test.ts`, `reference.test.ts` 16 |

Run the MCP's tests on every PR that touches `web/src/lib/store`, `web/src/lib/engine`, `web/src/lib/model/code` or `web/src/lib/mcp`:

```bash
npx vitest run --maxWorkers=4 src/lib/mcp/__tests__/
```

## When a tool changes

- Its description and schema are what the assistant reads: keep them exact, in units, and say what it refuses.
- Regenerate `docs/TOOLS.md`; `contract.test.ts` fails until the file matches the server.
- A new tool goes into `BETA_TOOLS` in `contract.test.ts` with its tests, or it is not offered.
- Never add a default load case or combination: ask for it.

## Dependencies

- The MCP SDK is pinned exactly. Update it deliberately: read its changelog, run the tests and the smoke client, check `npm audit --omit=dev`.
- New bundled packages appear in `bundled-packages.json` after a build; `package.mjs` refuses licences off the allowed list.

## Releases

See [PUBLISHING.md](PUBLISHING.md) and [VERSIONING.md](VERSIONING.md). Keep `COMPATIBILITY.md` to what was run.

## Issues from users

Ask for the output of `--doctor` and, for a numerical question, a bundle (`export_bundle`): it replays the exact model and says whether the engine build differs.
