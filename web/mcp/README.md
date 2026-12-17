# Stabileo MCP server

Structural analysis for AI assistants. Claude, ChatGPT, Cursor or any MCP client builds a
structural model, combines its loads and analyses it with [Stabileo](https://stabileo.com)'s
open-source engine, and every result comes with the engine's **certificate**: a proven bound on
its error. The model and its results are drawn in the chat, in 3D.

![A shed's axial forces drawn in the chat](docs/shed-axial.png)

Runs on your machine: no account, nothing sent anywhere. Free and open source (AGPL-3.0).

## Install

**Claude Code**

```bash
claude mcp add stabileo -- npx -y @stabileo/mcp
```

**Claude Desktop**: double-click `stabileo.mcpb` (one click, Node bundled with the app), or add to
`claude_desktop_config.json`:

```json
{ "mcpServers": { "stabileo": { "command": "npx", "args": ["-y", "@stabileo/mcp"] } } }
```

**Cursor, VS Code and other clients**: the same command, `npx -y @stabileo/mcp`.

**On the web (claude.ai, ChatGPT)**: the remote server at `https://mcp.stabileo.com/mcp`
(Streamable HTTP), or run your own with `npx @stabileo/mcp --http --port 8787`.

**Python**: `pip install stabileo` gives the same tools as methods (`web/mcp/python`).

## What an assistant can do with it

| | Tools |
|---|---|
| Build | `create_shed`, `create_roof_truss`, `create_footbridge`, `create_structure` (Stabileo's generators); `create_model` member by member; `edit_model`; `import_model` from STAAD.Pro (.std), SAF (.xlsx), DXF or Stabileo files |
| Combine | `set_combinations` with the factors of your code |
| Analyse | `solve` (every case and combination), `modal`, `buckling`, `pdelta`, each certified |
| Read | `member_results`, `node_results`, `review_model` (what a senior engineer checks), `find_sections` |
| Explore | several models per session (`list_models`, `copy_model`, `compare_models`, `undo`), `parametric_sweep` over a generator's parameters |
| Trust | `verify_result` checks numbers from anyone against the model; `export_bundle` and `replay_bundle` reproduce an analysis bit for bit |
| Hand over | `report` (a PDF calculation memo in Spanish, English or Portuguese), `open_in_stabileo` (a link), `live_view` (the model live in the app as the assistant works), `export_model` to OpenSees, SAF, model code or .ded |
| Learn | `explain_stiffness_method`: the direct stiffness method step by step, every matrix |

Quantities may be written with their units (`"24 m"`, `"12 kN/m"`, `"250 MPa"`). Resources carry
the conventions, a review checklist, a guide to refusals and worked examples with verified
answers; prompts start the usual jobs (a shed, a footbridge study, a second opinion on a STAAD
model, learning the stiffness method).

## In the chat

Hosts that show [MCP Apps](https://modelcontextprotocol.io/extensions/apps) (Claude, ChatGPT…) draw
the model: deformed shape, axial forces and moments per combination, mode shapes, a parametric
study's chart. Click a member to ask the assistant about it.

| Mode shapes | Parametric study | Ask about a member |
|---|---|---|
| ![](docs/footbridge-mode.png) | ![](docs/sweep.png) | ![](docs/shed-member.png) |

## Scope of this version

Analysis only, with the loads and combination factors you give. Code-generated wind and earthquake
loads, code combinations and design checks (CIRSOC 301, AISC, Eurocode…) are in trial in the app
and come to the server when they leave it.

## Develop

```bash
cd web
npm run mcp:build          # server bundle and viewer to mcp/dist
npm run mcp:smoke          # an MCP client drives every tool
node mcp/viewer/harness.mjs   # the viewer in a simulated MCP Apps host, with screenshots
node mcp/package.mjs       # npm package, stabileo.mcpb and server.json
node mcp/bench/run.mjs     # Stabileo-Bench (calls Claude: costs API usage)
```

The tools are the app's own code (`src/lib/mcp`): the same generators, solver and review the app
runs, tested in `src/lib/mcp/__tests__` and `e2e/mcp-live.spec.ts`.
