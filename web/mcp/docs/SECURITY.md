# Security of Stabileo MCP Local 0.3.0-beta.2

What the beta protects against, how, and what is left open. Each item points to the test that checks it.

## Transport and sessions

- stdio only. The HTTP transport, the live view the app followed over a local SSE port and WebMCP stay on the `local/mcp` branch and are not in this build: no port is opened.
- One process serves one session. The app's stores are global to the process, so two assistants never share models or results through one server; a second assistant starts a second process.
- Tool calls run one at a time (`exclusive`), so a call never sees another's half-made model.

## Files

- Every path is resolved inside one folder: `..`, absolute paths elsewhere, the folder itself, NUL bytes and names over 1024 characters are refused; the nearest existing ancestor's real path must be inside, so a linked folder at any depth is refused before anything is made; a link as the file is refused when it leads out or dangles (`files-hardening.test.ts`).
- Reading opens the real path with `O_NOFOLLOW` and checks the opened file's identity against it, and its size before reading (20 MB).
- Writing makes the folders on the way one at a time, checking each; writes the content to a fresh temporary name opened with `O_EXCL`; publishes it with a hard link, which fails when the name exists, so "no overwrite" holds even when another process writes the same name in between (twenty concurrent writers: one wins, the others are refused, no temporary file is left); `overwrite: true` renames over the file, never over a link. 200 MB write cap.
- Allowed extensions per tool (.json bundles, .ded and .txt models, .pdf reports); `list_files` does not follow links and hides temporary files.
- Tool arguments above 8 MB are refused. A session keeps at most 512 MB of models and undo history (`STABILEO_MCP_SESSION_MB`): the oldest history goes first, then new models are refused.
- Remaining race: a folder on the way replaced by a link between the check and the open of the file. It needs another process writing in the folder at that instant; closing it fully needs `openat` with `O_NOFOLLOW` per component, which Node does not offer.

## Inputs

- Arguments are JSON objects checked by each tool: every reference (node, member, section, material, case) is checked before anything is placed, and a refusal names the entry at fault.
- An edit that fails part way restores the model exactly as it was (`trust.test.ts`).
- Sizes: 20,000 nodes and members per model, 20 models per session, 100 members or nodes per result call, 50 claims per `verify_result`, 40 runs per sweep, 100 combinations.
- Bundles are checked whole (format, parts, digest, model fingerprint) before anything of them is restored (`files-bundles.test.ts`, "reproducibility bundles").
- The viewer escapes every text it draws that comes from the model.

## Robustness

- An unexpected error in a tool is answered as an error and leaves the session's models as they were before the call; unhandled errors in the process are logged to standard error and the server keeps running.
- Cancellation: a parametric sweep stops between runs. A single analysis runs to its end (the engine is synchronous WebAssembly); the supervisor that would cancel it is proposed and measured in [ISOLATION.md](ISOLATION.md).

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
