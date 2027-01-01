# Security of Stabileo MCP Local 0.4.0-beta.8

What the beta protects against, how, and what is left open. Each item points to the test that checks it.

## Transport and sessions

- The local server speaks stdio only and opens no port. The remote server is a separate program in the npm package (`remote.mjs`, not in the .mcpb), which runs only when someone starts it: see below.
- One process serves one session. The app's stores are global to the process, so two assistants never share models or results through one server; a second assistant starts a second process.
- Tool calls run one at a time (`exclusive`), so a call never sees another's half-made model.

## The remote server

- It does not start on a network address without a public URL, nor without keys unless told to serve anyone; nor on a folder that holds other files (`remote.test.mjs`).
- Session ids and file links carry 256 random bits. The folder of a session is named by a hash of its id. With keys, a session answers only to the key that opened it, compared in constant time.
- Each session's engine is a process with its own folder, memory and time limit, and is given none of the host's environment.
- Files are sent only as downloads, with `sandbox` and `nosniff`: a page made by a client never runs on the server's address. Links, hidden names and paths out of the folder are refused.
- Other web origins are refused, and on a loopback address other host names too (DNS rebinding).
- The log has times, tool names, durations and outcomes: no arguments, answers, file names, session ids or addresses.
- Open: sessions share one system user, so the separation between them rests on the server's file checks and on the engine being WebAssembly. No accounts; on an open server one person can take every place.

## Files

- Every path is resolved inside one folder: `..`, absolute paths elsewhere, the folder itself, NUL bytes and names over 1024 characters are refused; the nearest existing ancestor's real path must be inside, so a linked folder at any depth is refused before anything is made; a link as the file is refused when it leads out or dangles (`files-hardening.test.ts`).
- Reading opens the real path with `O_NOFOLLOW` and checks the opened file's identity against it, and its size before reading, then reads exactly that many bytes.
- Writing makes the folders on the way one at a time, checking each; writes the content to a fresh temporary name opened with `O_EXCL`; publishes it with a hard link, which fails when the name exists, so "no overwrite" holds even when another process writes the same name in between (twenty concurrent writers: one wins, the others are refused, no temporary file is left); `overwrite: true` renames over the file, never over a link. Before the file gets its name, every byte is checked: short writes are continued, a write of nothing (a full disk) is refused, the size on disk must equal what was handed over, and the temporary file is read back and compared byte for byte; anything else leaves neither the file nor a temporary (`files-integrity.test.ts`).
- One size limit for reading and writing, 64 MB by default (`STABILEO_MCP_FILE_MB`), so every file the server writes, a bundle included, it can read back; a file above it is refused before anything is written.
- Allowed extensions per tool (.json bundles, .ded and .txt models, .pdf reports); `list_files` does not follow links and hides temporary files.
- Tool arguments above 8 MB are refused.
- Memory. `STABILEO_MCP_SESSION_MB` (512 by default) limits only the session's model snapshots, each model and its undo history measured as their JSON: past it the oldest undo entries of the whole session go first, whatever model they are of; an operation that would not fit even without any undo history is refused and changes nothing, the history of every model included (`files-hardening.test.ts`: creation, edit and replay against the limit). It is not a limit on the process. The JavaScript heap (parsed models, results, the server), the engine's WebAssembly memory (which grows with the largest model solved and is not given back while the process lives) and the resident size are outside it; `list_models` reports each apart. Measured: 268 MB resident at rest, 720 MB with a 1457-member shed solved. `STABILEO_MCP_MAX_RSS_MB`, off by default, refuses new models and new solves above a resident size; one solve already running can still go past it. The supervisor (`ISOLATION.md`) is what bounds the process.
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
- Releases are built on GitHub's machines from a commit of `main`, twice, on two machines and without caches; the release stops unless both give the same bytes. The files tested on the three systems are the ones published.
- npm receives the package from that workflow with a short-lived identity (no token is stored anywhere) and records which commit and workflow made it: `npm audit signatures` checks it. A maintainer approves each version with a second factor.
- The `.mcpb` carries GitHub's attestation: `gh attestation verify <file> --repo lambdaclass/stabileo`. It has no code-signing certificate.

## Secrets

The bundle contains no credentials, tokens or keys: the server needs none. The build reads `VITE_*` variables only through the app's own configuration, which the MCP build does not use; checked by searching the built files for key patterns before packing (see PUBLISHING.md).

## Reporting a problem

Through GitHub issues at https://github.com/lambdaclass/stabileo/issues, or privately to contact@stabileo.com. Send anything that could harm someone's files or results privately.
