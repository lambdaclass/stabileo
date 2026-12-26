# Compatibility of 0.4.0-beta.2

"Tested" means run on the packaged files, installed from the candidate folder, not on the checkout. A protocol client driving the server over stdio is not an installation inside an assistant: the last table says which clients have run it.

## Platforms and Node.js

| | Node 20 | Node 22 | Node 24 | Node 18 or older |
|---|---|---|---|---|
| macOS, Apple silicon | Tested (CI matrix; locally 20.20.2 and 24.22.2) | Tested (CI matrix) | Tested (CI matrix; locally 24.22.2) | Refused at start with a message |
| Linux x64 | Tested (CI matrix) | Tested (CI matrix) | Tested (CI matrix) | Refused |
| Windows x64 | Tested (CI matrix; 3 supervisor tests skipped) | Tested (CI matrix; same) | Tested (CI matrix; same) | Refused |
| macOS Intel, Linux arm64 | Not tested | Not tested | Not tested | Refused |

The CI matrix is `.github/workflows/mcp-install.yml`: it builds the two candidates once, then on `ubuntu-latest`, `windows-latest` and `macos-latest` with Node 20, 22 and 24 checks that the artifact received is the one built (`verify.mjs`, anchored to the commit and the SHA-256 of the build), installs the npm package in an empty folder, runs `--version`, `--doctor`, the stdio client `smoke.mjs` and the supervisor tests against the installed package, and unpacks the .mcpb, validates its manifest with the official CLI and runs it the same way. On Windows three supervisor tests are skipped: a process that ignores being stopped cannot be emulated there, and a signal ends a process without running its handler. The run of each build is named in its `BUILD.json` (`ci_run`).

The package is JavaScript and WebAssembly with no native code, so no platform-specific build is involved.

## Clients

| Client | How it starts the server | Status |
|---|---|---|
| Any MCP client over stdio | `stabileo-mcp` (the supervisor) | Tested with clients written to the protocol (`mcp/smoke.mjs`, the deterministic walks in `mcp/eval/`) and with the official SDK client (`mcp/viewer/harness.mjs`) |
| Claude Desktop | `.mcpb` extension | Manifest validated with the official CLI (`@anthropic-ai/mcpb` 2.1.2, manifest 0.3). 0.3.0-beta.6 installed in the app on macOS on 2026-12-26: configuration, tool permissions, a first request and the viewer inside the chat worked; the viewer's own drawings were wrong and are replaced in 0.4.0, which waits for the same installation |
| Claude Code | `claude mcp add` | Configuration recognised by `claude mcp list` (project scope, pending approval); no session run |
| Codex | `~/.codex/config.toml` | Not tested |
| Cursor | `~/.cursor/mcp.json` | Not tested |
| Gemini CLI | `gemini mcp add` | Not run. Every tool schema stays inside the part of JSON Schema Gemini's function declarations take (`schema-portability.test.ts`). The Gemini app on the web runs only remote servers over HTTPS |
| MCP Apps viewer (figures and 3D in the chat) | `ui://stabileo/viewer.html` | Tested in a host page speaking the MCP Apps protocol on every pull request (`harness.mjs --check` in the install workflow's viewer job), and in Claude Desktop (0.3.0-beta.6). Hosts that do not say they show apps get a compact view; `figure` writes the figures as files for them |

What each client allows testing without usage or configuration changes: [CLIENTS.md](CLIENTS.md). MCP protocol version negotiated in the tests: 2025-06-18. SDK: `@modelcontextprotocol/sdk` 1.32.2.
