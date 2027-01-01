# Installing Stabileo MCP Local

Stabileo MCP Local runs as a program on your computer that your assistant starts and talks to over standard input and output (the MCP "stdio" transport). It needs Node.js 20 or later.

<!-- until-published -->
> **Before publication.** The package is not on npm yet and the extension is not in any directory. Until it is, install from the two candidate files of a candidate folder (see [PUBLISHING.md](PUBLISHING.md)), after `node verify.mjs <folder>` approves it: `stabileo-mcp-<version>.mcpb` for Claude Desktop, and `stabileo-mcp-<version>.tgz` for the rest (`npm install -g ./stabileo-mcp-<version>.tgz`, then use `stabileo-mcp` where the examples below say `npx -y @stabileo/mcp`).
<!-- /until-published -->

## 1. Node.js

Check it in a terminal:

```bash
node --version
```

If it prints v20 or later, go on. Otherwise install the LTS version from [nodejs.org](https://nodejs.org) and open a new terminal. Claude Desktop does not need this step: it runs extensions with its own Node.js.

## 2. Your assistant

### Claude Desktop

1. Download `stabileo-mcp-<version>.mcpb`.
2. Open it (double click), or in Claude Desktop go to Settings → Extensions and drag it in.
3. Claude Desktop shows what the extension asks for: the folder where it keeps models, bundles and reports (by default `Stabileo MCP` in Documents) and the language of the app's messages. Accept.
4. In a new chat, ask: "Using Stabileo, model a 6 m simply supported IPE 300 beam with 12 kN/m and give me the moment and the deflection."

Update: open the new `.mcpb`; it replaces the old one. Remove: Settings → Extensions → Stabileo MCP Local → Uninstall. Your files in the folder stay.

### Claude Code

```bash
claude mcp add --scope user stabileo -- npx -y @stabileo/mcp
claude mcp list
```

`claude mcp list` should show `stabileo` as connected. Remove with `claude mcp remove stabileo`.

### Codex (CLI, app and IDE extension)

```bash
codex mcp add stabileo -- npx -y @stabileo/mcp
codex mcp list
```

Or write it in `~/.codex/config.toml`, which all three read:

```toml
[mcp_servers.stabileo]
command = "npx"
args = ["-y", "@stabileo/mcp"]
```

Remove with `codex mcp remove stabileo`.

### Cursor

Add to `~/.cursor/mcp.json` (or `.cursor/mcp.json` in a project):

```json
{
  "mcpServers": {
    "stabileo": { "command": "npx", "args": ["-y", "@stabileo/mcp"] }
  }
}
```

### VS Code

```bash
code --add-mcp '{"name":"stabileo","command":"npx","args":["-y","@stabileo/mcp"]}'
```

### Gemini CLI

```bash
gemini mcp add -s user stabileo npx -y @stabileo/mcp
gemini mcp list
```

The Gemini app on the web reaches only remote servers over HTTPS, so it cannot run this one; the CLI can.

Clients that show no viewer in the chat (Claude Code, Codex, Gemini CLI, Cursor) get the figures with the `figure` tool: one figure as an SVG, or the whole viewer as a page that opens in a browser with no connection, in the server's folder.

### Any other MCP client

Command `npx`, arguments `-y @stabileo/mcp`, transport stdio.

### Another folder or language

The server keeps its files in `Stabileo MCP` inside Documents and uses the computer's language. Two environment variables change that, in the `env` of the client's configuration: `STABILEO_MCP_DIR` (the full path of the folder) and `STABILEO_LOCALE` (`en`, `es` or `pt`, for the messages that come from the app). In Claude Code they go after the name: `claude mcp add --scope user stabileo -e STABILEO_MCP_DIR="$HOME/projects" -- npx -y @stabileo/mcp`.

## 3. Check the installation

```bash
npx -y @stabileo/mcp --doctor
```

```
Stabileo MCP Local 0.4.0-beta.8: installation check
ok   Node.js   24.22.2
ok   Platform  darwin arm64
ok   Engine    0.6.2 (df9ff6c35ead), WASM SHA-256 8afdf30db4396ef5…
ok   Folder    /Users/you/Documents/Stabileo MCP
ok   Solve     cantilever solved in 498 ms, reaction 20 kN (expected 20), verification certified
Everything needed is in place.
```

A failed check says what to do. `--version` prints the server version, the engine version, its commit and the SHA-256 of the engine binary.

## Updating

With `npx -y @stabileo/mcp`, the assistant gets the latest version the next time it starts the server. To stay on one version, write it: `@stabileo/mcp@0.4.0-beta.8`. With a global install: `npm install -g @stabileo/mcp@latest`.

## Uninstalling

Remove the server from the assistant's configuration as shown above. With a global install, also `npm uninstall -g @stabileo/mcp`. The folder with your models, bundles and reports is yours: delete it by hand if you no longer want it.

## When something fails

| What you see | What to do |
|---|---|
| The assistant does not list Stabileo's tools | Run `--doctor`; restart the assistant after changing its configuration |
| On Windows, the assistant cannot start `npx` | `npm install -g @stabileo/mcp`, then use `stabileo-mcp` as the command, with no arguments |
| `Stabileo MCP needs Node.js 20 or later` | Install Node.js from nodejs.org and restart the assistant |
| `… is outside the folder this server works in` | Move the file into the folder, or set `STABILEO_MCP_DIR` |
| `… already exists` | Give another name, or ask to overwrite it |
| A calculation takes long | Modal and buckling on models of more than about 1000 members take tens of seconds; see [LIMITATIONS.md](LIMITATIONS.md) |
| Anything else | Open an issue at https://github.com/lambdaclass/stabileo/issues with the output of `--doctor` |
