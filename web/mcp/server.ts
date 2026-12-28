/**
 * Stabileo MCP Local: the server over stdio, one session per process. `--doctor` checks the
 * installation and exits; `--version` prints the versions. Stdout carries the protocol, so the
 * app's own logging goes to stderr, set before any of it is imported.
 */
for (const level of ['log', 'info', 'warn', 'debug'] as const) console[level] = (...a: unknown[]) => console.error(...a);

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const MIN_NODE = 20;

const major = Number(process.versions.node.split('.')[0]);
if (!(major >= MIN_NODE)) {
  console.error(`Stabileo MCP needs Node.js ${MIN_NODE} or later; this is ${process.versions.node}. Install a current Node.js from https://nodejs.org and try again.`);
  process.exit(1);
}

process.stdout.on('error', () => process.exit(0));
process.stderr.on('error', () => { /* nobody reads the diagnostics; without this, reporting that fails and is reported for ever */ });
process.on('uncaughtException', (e) => console.error('[stabileo-mcp] unexpected error, the server keeps running:', e instanceof Error ? e.message : e));
process.on('unhandledRejection', (e) => console.error('[stabileo-mcp] unexpected error, the server keeps running:', e instanceof Error ? e.message : e));

await import('../src/lib/i18n/full-dictionaries');
await import('../src/lib/store/index');
const { initSolver } = await import('../src/lib/engine/wasm-solver');
const { setLocale } = await import('../src/lib/i18n');
const { serverParts } = await import('../src/lib/mcp/parts');
const { SERVER_VERSION } = await import('../src/lib/mcp/tool');
const { buildIdentity } = await import('../src/lib/provenance/build-identity');

if (flag('version')) {
  await initSolver();
  const id = buildIdentity();
  console.error(JSON.stringify({ stabileo_mcp: SERVER_VERSION, engine: id.engineVersion, engine_commit: id.engineCommit, wasm_sha256: id.wasmHash, node: process.versions.node }, null, 1));
  process.exit(0);
}

if (flag('list-tools')) {
  const { mcpTools } = await import('../src/lib/mcp/registry');
  process.stdout.write(`${JSON.stringify(mcpTools().filter((t) => !t.appOnly).map((t) => ({ name: t.name, title: t.title })), null, 1)}\n`);
  process.exit(0);
}

if (flag('catalog')) {
  const { toolCatalogue } = await import('../src/lib/mcp/catalog');
  process.stdout.write(toolCatalogue());
  process.exit(0);
}

if (flag('doctor')) {
  const { doctor } = await import('../src/lib/mcp/doctor');
  process.exit(await doctor());
}

try {
  await initSolver();
} catch (e) {
  console.error(`Stabileo MCP could not load its engine: ${e instanceof Error ? e.message : String(e)}. Run it with --doctor to see what is missing.`);
  process.exit(1);
}
const OFFERED = ['es', 'en', 'pt'];
const systemLanguage = () => {
  for (const raw of [process.env.LC_ALL, process.env.LANG, Intl.DateTimeFormat().resolvedOptions().locale]) {
    const code = String(raw ?? '').slice(0, 2).toLowerCase();
    if (OFFERED.includes(code)) return code;
  }
  return 'en';
};
const asked = (process.env.STABILEO_LOCALE ?? '').trim().slice(0, 2).toLowerCase();
setLocale(OFFERED.includes(asked) ? asked : systemLanguage());
const parts = serverParts(new URL('.', import.meta.url));
const { StdioServerTransport } = await import('@modelcontextprotocol/sdk/server/stdio.js');
const { makeServer } = await import('../src/lib/mcp/server-core');
const { Workspace } = await import('../src/lib/mcp/workspace');
const { restoreSession } = await import('../src/lib/mcp/persist');
const ws = new Workspace();
const restored = await restoreSession(ws);
await makeServer(parts, ws).connect(new StdioServerTransport());
console.error(`Stabileo MCP Local ${SERVER_VERSION} ready (stdio, pid ${process.pid})${restored ? `; restored ${restored.restored.length} model(s)${restored.attention.length ? `; needs attention: ${restored.attention.join(' ')}` : ''}` : ''}.`);
