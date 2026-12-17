# Compatibility of 0.3.0-beta.1

"Tested" means run on the packaged files, not on the checkout. Everything else is expected to work and not yet checked.

## Platforms and Node.js

| | Node 20.20.2 | Node 22.24.0 | Node 24.22.2 | Node 18 or older |
|---|---|---|---|---|
| macOS 26, Apple silicon | Tested | Tested | Tested | Refused at start with a message |
| macOS, Intel | Not tested | Not tested | Not tested | Refused |
| Windows 10/11 x64 | Not tested | Not tested | Not tested | Refused |
| Linux x64 / arm64 | Not tested | Not tested | Not tested | Refused |

The package is JavaScript and WebAssembly with no native code, so no platform-specific build is involved. "Tested" covers: clean install of the .tgz in an empty folder, `--doctor`, `--version`, and the stdio smoke client (initialize, tools, resources, prompts, create, combine, solve, verify, bundle and replay, PDF, link, viewer), all with networking denied by the operating system.

## Clients

| Client | How it starts the server | Status |
|---|---|---|
| Any MCP client over stdio | `node server.js` | Tested with a client written to the protocol (`mcp/smoke.mjs`) and with the official SDK client (`mcp/viewer/harness.mjs`) |
| Claude Desktop | `.mcpb` extension | Manifest validated with the official CLI (`@anthropic-ai/mcpb` 2.1.2, manifest 0.3); not installed in the app yet |
| Claude Code | `claude mcp add` | Configuration recognised by `claude mcp list` (project scope, pending approval); no session run |
| Codex | `~/.codex/config.toml` | Not tested |
| Cursor | `~/.cursor/mcp.json` | Not tested |
| MCP Apps viewer (inline 3D view) | `ui://stabileo/viewer.html` | Tested in a host page speaking the MCP Apps protocol (harness); hosts without MCP Apps get the structured results and files instead |

MCP protocol version negotiated in the tests: 2025-06-18. SDK: `@modelcontextprotocol/sdk` 1.32.2.
