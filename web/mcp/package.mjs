// Turns the build in mcp/dist into what is published: the npm package @stabileo/mcp (npx
// @stabileo/mcp), the Claude Desktop extension (stabileo.mcpb) and the MCP Registry entry
// (server.json). Run after `npm run mcp:build`.
import { readFileSync, writeFileSync, copyFileSync, chmodSync, readdirSync, statSync, mkdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync } from 'fflate';

const web = fileURLToPath(new URL('..', import.meta.url));
const dist = join(web, 'mcp/dist');
const sdk = JSON.parse(readFileSync(join(web, 'node_modules/@modelcontextprotocol/sdk/package.json'), 'utf8')).version;
const VERSION = '0.2.0';
const NAME = '@stabileo/mcp';
const REGISTRY_NAME = 'io.github.lambdaclass/stabileo';
const DESCRIPTION = 'Structural analysis for AI assistants: build, solve and review frames, trusses, sheds and footbridges with Stabileo\'s open-source engine. Every result carries a certificate.';

const server = join(dist, 'server.js');
const code = readFileSync(server, 'utf8');
if (!code.startsWith('#!')) writeFileSync(server, `#!/usr/bin/env node\n${code}`);
chmodSync(server, 0o755);

writeFileSync(join(dist, 'package.json'), `${JSON.stringify({
  name: NAME,
  version: VERSION,
  description: DESCRIPTION,
  mcpName: REGISTRY_NAME,
  type: 'module',
  bin: { 'stabileo-mcp': 'server.js' },
  files: ['server.js', 'assets', 'wasm', 'viewer.html', 'README.md', 'LICENSE'],
  dependencies: { '@modelcontextprotocol/sdk': sdk },
  engines: { node: '>=20' },
  license: 'AGPL-3.0-only',
  homepage: 'https://stabileo.com',
  repository: { type: 'git', url: 'git+https://github.com/lambdaclass/stabileo.git', directory: 'web/mcp' },
  bugs: { url: 'https://github.com/lambdaclass/stabileo/issues' },
  keywords: ['mcp', 'model-context-protocol', 'structural-analysis', 'structural-engineering', 'finite-element', 'fem', 'civil-engineering', 'steel', 'opensees', 'staad', 'saf', 'claude', 'chatgpt'],
}, null, 2)}\n`);
copyFileSync(join(web, '../LICENSE'), join(dist, 'LICENSE'));
copyFileSync(join(web, 'mcp/README.md'), join(dist, 'README.md'));

writeFileSync(join(web, 'mcp/server.json'), `${JSON.stringify({
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: REGISTRY_NAME,
  title: 'Stabileo',
  description: DESCRIPTION,
  websiteUrl: 'https://stabileo.com',
  repository: { url: 'https://github.com/lambdaclass/stabileo', source: 'github', subfolder: 'web/mcp' },
  version: VERSION,
  packages: [{ registryType: 'npm', registryBaseUrl: 'https://registry.npmjs.org', identifier: NAME, version: VERSION, transport: { type: 'stdio' } }],
  remotes: [{ type: 'streamable-http', url: 'https://mcp.stabileo.com/mcp' }],
}, null, 2)}\n`);

// Claude Desktop extension: the package and its dependencies in one zip with a manifest.
const files = {};
const add = (from, to) => {
  if (statSync(from).isDirectory()) { for (const f of readdirSync(from)) add(join(from, f), `${to}/${f}`); return; }
  files[to] = new Uint8Array(readFileSync(from));
};
for (const f of ['server.js', 'viewer.html', 'README.md', 'LICENSE', 'package.json']) add(join(dist, f), `server/${f}`);
add(join(dist, 'assets'), 'server/assets');
add(join(dist, 'wasm'), 'server/wasm');
const deps = new Set();
const walk = (name) => {
  if (deps.has(name)) return;
  deps.add(name);
  const pkg = JSON.parse(readFileSync(join(web, 'node_modules', name, 'package.json'), 'utf8'));
  for (const d of Object.keys(pkg.dependencies ?? {})) walk(d);
};
walk('@modelcontextprotocol/sdk');
for (const d of deps) add(join(web, 'node_modules', d), `server/node_modules/${d}`);
files['manifest.json'] = new TextEncoder().encode(JSON.stringify({
  manifest_version: '0.3',
  name: 'stabileo',
  display_name: 'Stabileo structural analysis',
  version: VERSION,
  description: DESCRIPTION,
  long_description: 'Build structural models (sheds, trusses, footbridges, frames, or member by member), combine their loads, and analyse them with Stabileo\'s engine: linear static, modal, buckling and P-Delta, each result with the engine\'s certificate. Draws the model and its results in the chat, compares alternatives, runs parametric studies, writes a PDF calculation report, imports STAAD, SAF and DXF and exports OpenSees. Runs on your machine; nothing is sent anywhere.',
  author: { name: 'Stabileo', url: 'https://stabileo.com' },
  homepage: 'https://stabileo.com',
  repository: { type: 'git', url: 'https://github.com/lambdaclass/stabileo.git' },
  support: 'https://github.com/lambdaclass/stabileo/issues',
  icon: 'icon.png',
  server: { type: 'node', entry_point: 'server/server.js', mcp_config: { command: 'node', args: ['${__dirname}/server/server.js'], env: { STABILEO_LOCALE: '${user_config.language}' } } },
  tools_generated: true,
  prompts_generated: true,
  keywords: ['structural analysis', 'engineering', 'fem', 'steel', 'bridges'],
  license: 'AGPL-3.0-only',
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=20.0.0' } },
  user_config: { language: { type: 'string', title: 'Language of the review and reports', description: 'en, es or pt', default: 'es', required: false } },
}, null, 2));
const icon = join(web, '../Logo.png');
try { files['icon.png'] = new Uint8Array(readFileSync(icon)); } catch { /* no icon in this checkout */ }
const zip = zipSync(files, { level: 9 });
writeFileSync(join(web, 'mcp/dist/stabileo.mcpb'), zip);
console.log(JSON.stringify({ package: `${NAME}@${VERSION}`, mcpb_mb: +(zip.length / 1e6).toFixed(1), dependencies: [...deps].length }, null, 1));
