# Stabileo MCP over the network

The same server and tools, reached at an https address. It serves assistants that cannot start a program on the engineer's computer (claude.ai and ChatGPT on the web, phones), and an office that wants one installation for everyone. `remote.mjs` is in the npm package beside the local server; the local server does not use it and opens no port.

No public address exists yet. Whether Stabileo SAS runs one is not decided.

## Run it

On your own computer, for yourself:

```bash
npx -y -p @stabileo/mcp stabileo-mcp-remote
```

It listens on `http://127.0.0.1:8931/mcp` and refuses other host names.

For an office, behind a proxy that has the certificate:

```bash
docker run -d --name stabileo-mcp -p 127.0.0.1:8931:8931 -v stabileo-mcp:/data \
  --read-only --tmpfs /tmp --cap-drop ALL --security-opt no-new-privileges --memory 8g \
  -e STABILEO_MCP_PUBLIC_URL=https://mcp.example.com \
  -e STABILEO_MCP_TOKENS=<a key of 24 characters or more, one per person> \
  -e STABILEO_MCP_TRUSTED_PROXIES=1 stabileo-mcp-remote
```

```caddy
mcp.example.com {
  reverse_proxy 127.0.0.1:8931 {
    flush_interval -1
  }
}
```

Then connect an assistant: `claude mcp add --transport http stabileo https://mcp.example.com/mcp --header "Authorization: Bearer <key>"`.

The engines need no network. Where the host allows it, deny them outgoing connections.

## How it works

- **A session is a process.** The app's state is global to a process, so each session that calls a tool gets a supervisor and an engine process of its own, with its own folder, memory limit and time limit. The host's environment is not passed to them.
- **Connecting costs nothing.** Assistants connect and list the tools in every conversation, whether they use them or not. One shared process answers that; an engine starts at the first tool call.
- **Rest.** After 10 minutes without a call a session gives its processes back and keeps its state on disk. The next call takes it up with its models and undo history, also after the server was restarted. When every place is taken, the session idle for longest rests first.
- **Files.** Reports, project files and figures go to the session's folder. Answers carry a download link with 256 random bits, valid while the session lasts. Files are always sent as downloads, never as pages of the server's address.
- **Long calculations** answer over an event stream, with progress and a beat every 15 seconds. Cancelling stops the calculation.

## Settings

| Variable | Default | |
|---|---|---|
| `STABILEO_MCP_HOST`, `STABILEO_MCP_PORT` | `127.0.0.1`, 8931 | Any other host needs the public URL, and keys or `STABILEO_MCP_OPEN=1` |
| `STABILEO_MCP_PUBLIC_URL` | | The https address clients use |
| `STABILEO_MCP_TOKENS` | | Keys allowed, separated by commas. A session answers only to the key that opened it |
| `STABILEO_MCP_OPEN` | | `1` serves anyone |
| `STABILEO_MCP_ORIGINS` | claude.ai, claude.com, chatgpt.com | Web pages that may call it from a browser |
| `STABILEO_MCP_TRUSTED_PROXIES` | 0 | How many proxies in front add to `X-Forwarded-For` |
| `STABILEO_MCP_ROOT` | `~/.stabileo-mcp-remote` | Its folder. Used by one server at a time |
| `STABILEO_MCP_MAX_ENGINES` | the smaller of the processors and 70 % of memory / 600 MB | Engines at once |
| `STABILEO_MCP_WORKER_MAX_MB` | 1536 | Memory of one engine |
| `STABILEO_MCP_CALL_TIMEOUT_S` | 120 | Longest calculation |
| `STABILEO_MCP_WAIT_S` | 45 | How long a call waits for a place before it is told the server is busy |
| `STABILEO_MCP_IDLE_S`, `STABILEO_MCP_KEEP_H` | 600, 24 | When a session rests, and when it is deleted, after its last use |
| `STABILEO_MCP_SESSION_DISK_MB`, `STABILEO_MCP_TOTAL_DISK_MB` | 200, 10240 | Past the total, the sessions unused for longest are deleted |
| `STABILEO_MCP_REQUESTS_PER_MINUTE` | 12000 | Per address; 0 turns it off. Everyone on claude.ai arrives from a few addresses, so a low value stops them all |

`/health` answers whether it is up. `node mcp/remote-sdk.mjs <url> [connections]` drives it with the protocol's official client.

## What it costs

Measured on a MacBook (Apple silicon, Node 24): 90 MB for the gateway and 350 MB for the shared process at rest; about 540 MB for a session that calculated a shed of six frames and a parametric study; 0.7 s for the first call of a session, engine start included. A thousand assistants that connect at once, list the tools and leave took 0.9 s and started no engine.

## Not solved

- **No accounts.** Keys are fixed in the settings. An open server can tell sessions apart, not people, so one person can take every place with several conversations.
- **One machine.** Sessions live in the memory and disk of one server.
- **The engineer's own files.** The server cannot read them. `import_model` takes the content of a text format (`.ded`, model code, `.s2k`, `.e2k`, `.std`, `.ifc`) as text, within what the assistant can write.
