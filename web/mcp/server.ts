/**
 * Stabileo's MCP server. `node server.js` speaks stdio; `--http [--port 8787] [--host 127.0.0.1]`
 * serves Streamable HTTP at /mcp. Stdout carries the stdio protocol, so the app's own logging goes
 * to stderr, set before any of it is imported.
 */
for (const level of ['log', 'info', 'warn', 'debug'] as const) console[level] = (...a: unknown[]) => console.error(...a);

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const option = (name: string, fallback: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 && argv[i + 1] ? argv[i + 1]! : fallback; };

await import('../src/lib/i18n/full-dictionaries');
await import('../src/lib/store/index');
const { initSolver } = await import('../src/lib/engine/wasm-solver');
const { setLocale } = await import('../src/lib/i18n');
const { serverParts } = await import('../src/lib/mcp/parts');

await initSolver();
setLocale(process.env.STABILEO_LOCALE ?? 'en');
const parts = serverParts(new URL('.', import.meta.url));

if (flag('http')) {
  const { serveHttp } = await import('../src/lib/mcp/http');
  const port = Number(option('port', process.env.PORT ?? '8787'));
  const host = option('host', '127.0.0.1');
  serveHttp(parts, { port, host });
  console.error(`Stabileo MCP server at http://${host}:${port}/mcp`);
} else {
  const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
  const { makeServer } = await import('../src/lib/mcp/server-core');
  await makeServer(parts).connect(new StdioServerTransport());
}
