# What can be tested in each client without paid usage or personal configuration changes

| Client | Without a model call and without touching the user's configuration | Needs approval (config change or usage) |
|---|---|---|
| Any MCP client | Everything the protocol does: `mcp/smoke.mjs` (no dependencies) and `mcp/viewer/harness.mjs` (official SDK client) drive the installed server over stdio. Done for beta.2 | — |
| Claude Desktop | The extension file: `npx @anthropic-ai/mcpb@2.1.2 validate` on the unpacked .mcpb, and running its `server/server.js` as Desktop does. Done | Installing it in Desktop changes Desktop's extension list; a chat uses the account's plan |
| Claude Code | `claude mcp list` in a folder with a project `.mcp.json` lists the server (pending approval: project servers need a one-time approval inside `claude`). Done | `claude mcp add` writes the user's configuration; `claude -p` with the server uses the plan or API |
| Codex | Nothing without its configuration file: Codex reads MCP servers only from `~/.codex/config.toml` (or a profile there) | Adding the block; any `codex exec` run uses usage |
| Cursor | Nothing: servers are read from `~/.cursor/mcp.json` or a project's `.cursor/mcp.json` and only the app starts them | Opening a project with `.cursor/mcp.json` in Cursor; chats use the plan |

A safe way to test Codex and Cursor once authorised: a throwaway project folder with its own `.cursor/mcp.json`, and a Codex profile (`codex --profile stabileo-test`) in a copy of the configuration, removed afterwards. `mcp/eval/run.mjs` and `mcp/bench/run.mjs` refuse to run without `STABILEO_EVAL_ACCEPT_COSTS=1`.
