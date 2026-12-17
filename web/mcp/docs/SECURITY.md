# Security of Stabileo MCP Local 0.3.0-beta.1

What the beta protects against, how, and what is left open. Each item points to the test that checks it.

## Transport and sessions

- stdio only. The HTTP transport, the live view the app followed over a local SSE port and WebMCP stay on the `local/mcp` branch and are not in this build: no port is opened.
- One process serves one session. The app's stores are global to the process, so two assistants never share models or results through one server; a second assistant starts a second process.
- Tool calls run one at a time (`exclusive`), so a call never sees another's half-made model.

## Files

- Every path is resolved inside one folder, after symlinks: `..`, absolute paths elsewhere, a link inside the folder that leads out, and a link to a file outside are refused (`files-bundles.test.ts`, "stay inside the folder").
- Allowed extensions per tool (.json bundles, .ded and .txt models, .pdf reports).
- Nothing is replaced unless the call says `overwrite: true`; files are written to a temporary name and renamed, so a failed write leaves no half file.
- Files above 20 MB are refused before being read; tool arguments above 8 MB are refused.

## Inputs

- Arguments are JSON objects checked by each tool: every reference (node, member, section, material, case) is checked before anything is placed, and a refusal names the entry at fault.
- An edit that fails part way restores the model exactly as it was (`trust.test.ts`).
- Sizes: 20,000 nodes and members per model, 20 models per session, 100 members or nodes per result call, 50 claims per `verify_result`, 40 runs per sweep, 100 combinations.
- Bundles are checked whole (format, parts, digest, model fingerprint) before anything of them is restored (`files-bundles.test.ts`, "reproducibility bundles").
- The viewer escapes every text it draws that comes from the model.

## Robustness

- An unexpected error in a tool is answered as an error and leaves the session's models as they were before the call; unhandled errors in the process are logged to standard error and the server keeps running.
- Cancellation: a parametric sweep stops between runs. A single analysis runs to its end (the engine is synchronous WebAssembly); time and memory figures are in [LIMITATIONS.md](LIMITATIONS.md).

## Supply chain

- The npm package has no runtime dependencies: everything is bundled at build time, and the packages bundled are recorded (`bundled-packages.json`) with their licences in `THIRD_PARTY_NOTICES.md`. The packaging refuses a bundled package whose licence is not on the allowed list.
- MCP SDK pinned at 1.32.2 (released 2026-10-23; 1.32.3 appeared the day of this audit and was not taken). `ajv` overridden to 8.20.0 for GHSA-2g4f-4pwh-qvx6. `npm audit --omit=dev`: 0 vulnerabilities at the time of the build.
- The engine binary's SHA-256 is printed by `--version` and `--doctor`, written into every answer's provenance and into `checksums.json` next to the packages.
- No install scripts in the package.
- Open: the package is not signed and has no npm provenance attestation yet; publishing from CI with `npm publish --provenance` is proposed in [PUBLISHING.md](PUBLISHING.md).

## Secrets

The bundle contains no credentials, tokens or keys: the server needs none. The build reads `VITE_*` variables only through the app's own configuration, which the MCP build does not use; checked by searching the built files for key patterns before packing (see PUBLISHING.md).

## Reporting a problem

Through GitHub issues at https://github.com/lambdaclass/stabileo/issues, or privately to the address Stabileo SAS sets for security reports [to be completed].
