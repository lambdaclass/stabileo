// Turns the build in mcp/dist into the two candidates for distribution, without publishing either:
// the npm package (mcp/dist/package, packed to a .tgz by `npm pack`) and the Claude Desktop
// extension (mcp/dist/stabileo-mcp-<version>.mcpb). Run after `npm run mcp:build`.
import { readFileSync, writeFileSync, copyFileSync, chmodSync, readdirSync, statSync, mkdirSync, rmSync, existsSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { zipSync } from 'fflate';
import { extensionUrl } from './release.mjs';
import { writePlugin } from './plugin.mjs';

const web = fileURLToPath(new URL('..', import.meta.url));
const repo = join(web, '..');
const dist = join(web, 'mcp/dist');
const pkgDir = join(dist, 'package');
const source = readFileSync(join(web, 'src/lib/mcp/tool.ts'), 'utf8');
const VERSION = source.match(/SERVER_VERSION = '([^']+)'/)[1];
const NAME = '@stabileo/mcp';
const REGISTRY_NAME = 'com.stabileo/mcp';
const DESCRIPTION = 'Stabileo MCP Local (beta): structural analysis of 3D frames and trusses for AI assistants, with Stabileo\'s open-source engine running on your machine.';

for (const f of ['server.js', 'assets', 'wasm/dedaliano_engine_bg.wasm', 'viewer.html', 'bundled-packages.json']) {
  if (!existsSync(join(dist, f))) throw new Error(`mcp/dist/${f} is missing: run npm run mcp:build first`);
}

rmSync(pkgDir, { recursive: true, force: true });
mkdirSync(pkgDir, { recursive: true });
const server = readFileSync(join(dist, 'server.js'), 'utf8');
writeFileSync(join(pkgDir, 'server.js'), server.startsWith('#!') ? server : `#!/usr/bin/env node\n${server}`);
chmodSync(join(pkgDir, 'server.js'), 0o755);
cpSync(join(dist, 'assets'), join(pkgDir, 'assets'), { recursive: true });
mkdirSync(join(pkgDir, 'wasm'));
copyFileSync(join(dist, 'wasm/dedaliano_engine_bg.wasm'), join(pkgDir, 'wasm/dedaliano_engine_bg.wasm'));
copyFileSync(join(dist, 'viewer.html'), join(pkgDir, 'viewer.html'));
copyFileSync(join(web, 'mcp/supervisor.mjs'), join(pkgDir, 'supervisor.mjs'));
chmodSync(join(pkgDir, 'supervisor.mjs'), 0o755);
copyFileSync(join(web, 'mcp/remote.mjs'), join(pkgDir, 'remote.mjs'));
chmodSync(join(pkgDir, 'remote.mjs'), 0o755);
copyFileSync(join(repo, 'LICENSE'), join(pkgDir, 'LICENSE'));
copyFileSync(join(web, 'mcp/README.md'), join(pkgDir, 'README.md'));
mkdirSync(join(pkgDir, 'docs'));
for (const d of ['INSTALL', 'REMOTE', 'TOOLS', 'TRUST', 'LIMITATIONS', 'PRIVACY', 'SECURITY', 'ISOLATION', 'ARCHITECTURE', 'COMPATIBILITY', 'CHANGELOG', 'DEPENDENCIES']) copyFileSync(join(web, `mcp/docs/${d}.md`), join(pkgDir, `docs/${d}.md`));

// Third-party notices: the app's own (its runtime closure, already generated and checked), and the
// licence text of every other package the bundle carries, read from that package.
const bundled = JSON.parse(readFileSync(join(dist, 'bundled-packages.json'), 'utf8'));
const appNotices = readFileSync(join(repo, 'THIRD_PARTY_NOTICES.md'), 'utf8');
const covered = (name) => appNotices.includes(`| ${name} |`) || appNotices.includes(`## ${name} `) || appNotices.includes(`## ${name}\n`);
const extra = [];
const licences = {};
for (const [name, version] of Object.entries(bundled)) {
  const dir = join(web, 'node_modules', name);
  const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  const licence = typeof pkg.license === 'string' ? pkg.license : pkg.license?.type ?? 'UNKNOWN';
  licences[name] = licence;
  if (covered(name)) continue;
  const file = readdirSync(dir).find((f) => /^(licen[cs]e|copying)(\.|$)/i.test(f));
  extra.push(`## ${name} ${version} (${licence})\n\n${file ? readFileSync(join(dir, file), 'utf8').trim() : `No licence file in the package; package.json declares ${licence}.`}\n`);
}
const ALLOWED = /^(MIT|ISC|BSD-2-Clause|BSD-3-Clause|Apache-2\.0|MPL-2\.0|0BSD|Unlicense|CC0-1\.0|BlueOak-1\.0\.0|\(MIT OR Apache-2\.0\)|MIT OR Apache-2\.0|Apache-2\.0 OR MIT|\(MIT OR CC0-1\.0\))$/;
const refused = Object.entries(licences).filter(([, l]) => !ALLOWED.test(l));
if (refused.length) throw new Error(`Licences not cleared for redistribution in the bundle: ${refused.map(([n, l]) => `${n} (${l})`).join(', ')}`);
writeFileSync(join(pkgDir, 'THIRD_PARTY_NOTICES.md'), `# Third-party notices of Stabileo MCP Local ${VERSION}\n\nStabileo is licensed under the GNU Affero General Public License v3.0 (LICENSE). The server bundle carries the packages below, each under its own licence.\n\nBundled packages: ${Object.entries(bundled).map(([n, v]) => `${n} ${v} (${licences[n]})`).join(', ')}.\n\n# Packages of the Stabileo app\n\n${appNotices}\n\n# Packages of the MCP server\n\n${extra.join('\n')}`);

writeFileSync(join(pkgDir, 'package.json'), `${JSON.stringify({
  name: NAME,
  version: VERSION,
  description: DESCRIPTION,
  mcpName: REGISTRY_NAME,
  type: 'module',
  bin: { 'stabileo-mcp': 'supervisor.mjs', 'stabileo-mcp-remote': 'remote.mjs' },
  files: ['supervisor.mjs', 'remote.mjs', 'server.js', 'assets', 'wasm', 'viewer.html', 'docs', 'README.md', 'LICENSE', 'THIRD_PARTY_NOTICES.md'],
  engines: { node: '>=20' },
  license: 'AGPL-3.0-only',
  homepage: 'https://stabileo.com/mcp',
  repository: { type: 'git', url: 'git+https://github.com/lambdaclass/stabileo.git', directory: 'web/mcp' },
  bugs: { url: 'https://github.com/lambdaclass/stabileo/issues' },
  keywords: ['mcp', 'model-context-protocol', 'structural-analysis', 'structural-engineering', 'finite-element', 'civil-engineering'],
}, null, 2)}\n`);

// Claude Desktop extension: the same files under server/, with the manifest the MCPB CLI validates.
const files = {};
const add = (from, to) => {
  if (statSync(from).isDirectory()) { for (const f of readdirSync(from)) add(join(from, f), `${to}/${f}`); return; }
  files[to] = new Uint8Array(readFileSync(from));
};
for (const f of readdirSync(pkgDir)) if (f !== 'remote.mjs') add(join(pkgDir, f), `server/${f}`);
const toolList = JSON.parse(readFileSync(join(dist, 'tools.json'), 'utf8'));
const manifest = {
  manifest_version: '0.3',
  name: 'stabileo-mcp',
  display_name: 'Stabileo MCP Local (beta)',
  version: VERSION,
  description: DESCRIPTION,
  long_description: 'Build 3D frame and truss models (with Stabileo\'s generators or member by member), load and combine them, and analyse them with Stabileo\'s engine on your machine: linear static, modal, linear buckling and P-Delta under a named load case or combination. Each result says whether the engine proved a bound on its error. Writes reproducibility bundles and PDF reports to one folder, and opens the model in the Stabileo web app. No account, no credits, no telemetry. Design code checks are not included.',
  author: { name: 'Stabileo', url: 'https://stabileo.com' },
  homepage: 'https://stabileo.com/mcp',
  documentation: 'https://github.com/lambdaclass/stabileo/tree/main/web/mcp',
  repository: { type: 'git', url: 'https://github.com/lambdaclass/stabileo.git' },
  support: 'https://github.com/lambdaclass/stabileo/issues',
  license: 'AGPL-3.0-only',
  icon: 'icon.png',
  server: {
    type: 'node',
    entry_point: 'server/supervisor.mjs',
    mcp_config: {
      command: 'node',
      args: ['${__dirname}/server/supervisor.mjs'],
      env: { STABILEO_MCP_DIR: '${user_config.folder}', STABILEO_LOCALE: '${user_config.language}' },
    },
  },
  tools: toolList.map((t) => ({ name: t.name, description: t.title })),
  tools_generated: false,
  prompts_generated: true,
  keywords: ['structural analysis', 'engineering', 'fem', 'frames', 'trusses'],
  compatibility: { platforms: ['darwin', 'win32', 'linux'], runtimes: { node: '>=20.0.0' } },
  user_config: {
    folder: { type: 'directory', title: 'Folder for models, bundles and reports', description: 'The only folder the server reads and writes', default: '${DOCUMENTS}/Stabileo MCP', required: true },
    language: { type: 'string', title: 'Language of messages from the app', description: 'en, es or pt. Empty: the computer\'s language', default: '', required: false },
  },
};
files['manifest.json'] = new TextEncoder().encode(JSON.stringify(manifest, null, 2));
files['icon.png'] = new Uint8Array(readFileSync(join(repo, 'Logo.png')));
const zip = zipSync(Object.fromEntries(Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))), { level: 9, mtime: new Date(2026, 0, 1) });
const mcpb = join(dist, `stabileo-mcp-${VERSION}.mcpb`);
writeFileSync(mcpb, zip);
writeFileSync(join(dist, 'manifest.json'), JSON.stringify(manifest, null, 2));

const sha = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
const sums = { version: VERSION, mcpb: { file: mcpb.split('/').at(-1), bytes: zip.length, sha256: sha(mcpb) }, wasm_sha256: sha(join(pkgDir, 'wasm/dedaliano_engine_bg.wasm')), server_js_sha256: sha(join(pkgDir, 'server.js')), bundled_packages: Object.keys(bundled).length };
// The MCP Registry entry, for when the package is on npm: written here, never sent anywhere by this script.
writeFileSync(join(dist, 'server.json'), `${JSON.stringify({
  $schema: 'https://static.modelcontextprotocol.io/schemas/2025-12-11/server.schema.json',
  name: REGISTRY_NAME,
  title: 'Stabileo MCP Local',
  description: 'Structural analysis of 3D frames and trusses with Stabileo\'s open-source engine, on your machine.',
  websiteUrl: 'https://stabileo.com/en/mcp/',
  repository: { url: 'https://github.com/lambdaclass/stabileo', source: 'github', subfolder: 'web/mcp' },
  version: VERSION,
  packages: [
    {
      registryType: 'npm', registryBaseUrl: 'https://registry.npmjs.org', identifier: NAME, version: VERSION, runtimeHint: 'npx', transport: { type: 'stdio' },
      environmentVariables: [
        { name: 'STABILEO_MCP_DIR', description: 'The only folder the server reads and writes. Default: "Stabileo MCP" in Documents', format: 'filepath' },
        { name: 'STABILEO_LOCALE', description: 'Language of the messages that come from the app. Default: the language of the computer', choices: ['en', 'es', 'pt'] },
      ],
    },
    { registryType: 'mcpb', identifier: extensionUrl(VERSION), version: VERSION, fileSha256: sums.mcpb.sha256, transport: { type: 'stdio' } },
  ],
}, null, 2)}\n`);

writePlugin(join(dist, 'plugin'), { name: NAME, version: VERSION, description: DESCRIPTION, licence: join(repo, 'LICENSE') });
writeFileSync(join(dist, 'checksums.json'), `${JSON.stringify(sums, null, 1)}\n`);
console.log(JSON.stringify(sums, null, 1));
