// Checks a folder of Stabileo MCP candidates before anything is installed from it, and prints one JSON
// line. Node built-ins only, so it runs from the folder itself, outside the repository.
//
//   node verify.mjs <folder>              approve or refuse (exit 0 or 1; 2 for a wrong call)
//   node verify.mjs --diagnose <folder>   list every inconsistency of any folder, older ones included;
//                                         never approves (exit 3)
//
// References from outside the folder, checked when given: EXPECT_COMMIT (the full commit the build
// must come from), EXPECT_VERSION, EXPECT_TGZ_SHA256, EXPECT_MCPB_SHA256. Matching checksums written
// in the folder say the files are the ones the folder describes; they do not say who made them.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync, inflateRawSync } from 'node:zlib';

const args = process.argv.slice(2);
const diagnose = args.includes('--diagnose');
const dir = args.filter((a) => a !== '--diagnose')[0];
if (!dir) { console.error('usage: node verify.mjs [--diagnose] <folder>'); process.exit(2); }

const PACKAGE_NAME = '@stabileo/mcp';
const DESKTOP_NAME = 'stabileo-mcp';
const REGISTRY_NAME = 'com.stabileo/mcp';
const ENTRY = 'supervisor.mjs';
const EXECUTABLE = ['supervisor.mjs', 'server.js'];
const REQUIRED_COMMON = ['package.json', 'supervisor.mjs', 'server.js', 'wasm/dedaliano_engine_bg.wasm', 'viewer.html', 'LICENSE', 'THIRD_PARTY_NOTICES.md', 'README.md'];
const NPM_ONLY = ['remote.mjs'];
const FOLDER_FILES = ['SHA256SUMS', 'checksums.json', 'BUILD.json', 'manifest.json', 'server.json'];
const BINARY = /\.(wasm|png|jpe?g|gif|ico|woff2?|ttf)$/i;
const PRIVATE_PATH = /\/Users\/(?!(?:you|username|user|USER|<[^>]+>)\/)[A-Za-z0-9._-]+\/|\/home\/(?!(?:runner|you|username|user)\/)[A-Za-z0-9._-]+\/|[A-Za-z]:\\\\?Users\\\\?(?!(?:you|username|user|USER)\b)[A-Za-z0-9._-]+/;
const HEX64 = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;

const findings = [];
class Refusal extends Error {}
const fail = (m) => { findings.push(m); if (!diagnose) throw new Refusal(m); };
const sha = (b) => createHash('sha256').update(b).digest('hex');
const readJson = (name, buf) => {
  if (!buf || !buf.length) { fail(`${name} is empty`); return null; }
  try { return JSON.parse(buf.toString('utf8')); } catch (e) { fail(`${name} is not valid JSON (${e.message})`); return null; }
};
const readFolderFile = (f) => { try { return readFileSync(join(dir, f)); } catch { fail(`${f} is missing from ${dir}`); return null; } };

function untar(buf, where) {
  let raw;
  try { raw = gunzipSync(buf); } catch (e) { fail(`${where} is not a whole gzip file (${e.code ?? e.message})`); return null; }
  const out = new Map();
  let off = 0;
  for (; off + 512 <= raw.length;) {
    const h = raw.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const field = (a, b) => h.subarray(a, b).toString('utf8').replace(/\0.*$/s, '');
    const name = field(0, 100);
    const prefix = field(345, 500);
    const size = parseInt(field(124, 136).trim() || '0', 8);
    const mode = parseInt(field(100, 108).trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    if (!Number.isFinite(size) || off + 512 + size > raw.length) { fail(`${where} is truncated at ${prefix ? `${prefix}/` : ''}${name}`); return null; }
    const full = prefix ? `${prefix}/${name}` : name;
    if (type === '0' || type === '\0') {
      if (out.has(full)) fail(`${where} carries ${full} twice`);
      out.set(full, { data: raw.subarray(off + 512, off + 512 + size), mode });
    }
    off += 512 + Math.ceil(size / 512) * 512;
  }
  if (off + 512 > raw.length) { fail(`${where} ends without the closing blocks of a tar archive`); return null; }
  return out;
}

function unzip(buf, where) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) { fail(`${where} is not a whole zip file`); return null; }
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  try {
    for (let i = 0; i < count; i++) {
      if (buf.readUInt32LE(p) !== 0x02014b50) { fail(`${where}: its central directory is damaged`); return null; }
      const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), usize = buf.readUInt32LE(p + 24), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), attrs = buf.readUInt32LE(p + 38), local = buf.readUInt32LE(p + 42);
      const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
      const lstart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
      if (lstart + csize > buf.length) { fail(`${where} is truncated at ${name}`); return null; }
      const packed = buf.subarray(lstart, lstart + csize);
      if (!name.endsWith('/')) {
        let data = null;
        if (method === 0) data = packed;
        else if (method === 8) data = inflateRawSync(packed);
        else { fail(`${where}: ${name} uses compression method ${method}`); continue; }
        if (data.length !== usize) fail(`${where}: ${name} unpacks to ${data.length} bytes instead of ${usize}`);
        if (out.has(name)) fail(`${where} carries ${name} twice`);
        out.set(name, { data, mode: (attrs >>> 16) & 0o7777 });
      }
      p += 46 + nlen + xlen + clen;
    }
  } catch (e) { fail(`${where} cannot be read (${e.code ?? e.message})`); return null; }
  return out;
}

let report = null;
try {
  let names;
  try { names = readdirSync(dir).filter((n) => statSync(join(dir, n)).isFile()); } catch { fail(`${dir} cannot be read`); names = []; }
  const one = (ext) => { const f = names.filter((n) => n.endsWith(ext)); if (f.length !== 1) fail(`expected exactly one ${ext} in ${dir}, found ${f.length}${f.length ? `: ${f.join(', ')}` : ''}`); return f[0] ?? null; };
  const tgzName = one('.tgz');
  const mcpbName = one('.mcpb');
  const folder = Object.fromEntries(FOLDER_FILES.map((f) => [f, readFolderFile(f)]));
  const build = folder['BUILD.json'] ? readJson('BUILD.json', folder['BUILD.json']) : null;
  const checks = folder['checksums.json'] ? readJson('checksums.json', folder['checksums.json']) : null;
  const folderManifest = folder['manifest.json'] ? readJson('manifest.json', folder['manifest.json']) : null;
  const serverJson = folder['server.json'] ? readJson('server.json', folder['server.json']) : null;

  const version = build?.version;
  if (typeof version !== 'string' || !/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(version)) fail(`BUILD.json has no version (${JSON.stringify(version)})`);
  if (!HEX40.test(build?.commit ?? '')) fail(`BUILD.json has no full commit (${JSON.stringify(build?.commit ?? null)}): the build cannot be named`);
  if (process.env.EXPECT_VERSION && process.env.EXPECT_VERSION !== version) fail(`the folder holds version ${version}, not the expected ${process.env.EXPECT_VERSION}`);
  if (process.env.EXPECT_COMMIT && process.env.EXPECT_COMMIT !== build?.commit) fail(`BUILD.json names commit ${build?.commit}, not the expected ${process.env.EXPECT_COMMIT}`);
  for (const [f, ext] of [[tgzName, 'tgz'], [mcpbName, 'mcpb']]) if (f && version && f !== `${DESKTOP_NAME}-${version}.${ext}`) fail(`${f} is not named for version ${version} (${DESKTOP_NAME}-${version}.${ext})`);

  const bytes = {};
  for (const f of [tgzName, mcpbName].filter(Boolean)) { bytes[f] = readFileSync(join(dir, f)); if (!bytes[f].length) fail(`${f} is empty`); }
  const hashes = Object.fromEntries(Object.entries(bytes).map(([f, b]) => [f, sha(b)]));

  const sums = new Map();
  if (folder.SHA256SUMS) {
    const lines = folder.SHA256SUMS.toString('utf8').split('\n').filter((l) => l.trim());
    for (const l of lines) {
      const m = l.match(/^([0-9a-f]{64}) [ *]([^\s].*)$/);
      if (!m) { fail(`SHA256SUMS has a line that is not "<sha256>  <file>": ${JSON.stringify(l.slice(0, 80))}`); continue; }
      if (sums.has(m[2])) fail(`SHA256SUMS lists ${m[2]} more than once`);
      sums.set(m[2], m[1]);
    }
    for (const f of sums.keys()) if (f !== tgzName && f !== mcpbName) fail(`SHA256SUMS lists ${f}, which is not one of the two candidates`);
    for (const f of [tgzName, mcpbName].filter(Boolean)) {
      if (!sums.has(f)) fail(`SHA256SUMS does not list ${f}`);
      else if (hashes[f] && sums.get(f) !== hashes[f]) fail(`${f}: SHA-256 ${hashes[f]} is not the one in SHA256SUMS (${sums.get(f)})`);
    }
  }
  const files = build?.files;
  if (!files || typeof files !== 'object') fail('BUILD.json does not name the files of the build');
  else {
    for (const f of Object.keys(files)) if (f !== tgzName && f !== mcpbName) fail(`BUILD.json names ${f}, which is not one of the two candidates`);
    for (const f of [tgzName, mcpbName].filter(Boolean)) {
      if (!(f in files)) fail(`BUILD.json does not name ${f}: it must name exactly the two files of the build`);
      else if (files[f] !== hashes[f]) fail(`BUILD.json names ${f} with SHA-256 ${files[f]}, the file has ${hashes[f]}`);
    }
  }
  if (tgzName && process.env.EXPECT_TGZ_SHA256 && process.env.EXPECT_TGZ_SHA256 !== hashes[tgzName]) fail(`${tgzName} is not the file the build made (expected ${process.env.EXPECT_TGZ_SHA256}, found ${hashes[tgzName]})`);
  if (mcpbName && process.env.EXPECT_MCPB_SHA256 && process.env.EXPECT_MCPB_SHA256 !== hashes[mcpbName]) fail(`${mcpbName} is not the file the build made (expected ${process.env.EXPECT_MCPB_SHA256}, found ${hashes[mcpbName]})`);

  if (checks) {
    if (checks.version !== version) fail(`checksums.json is of version ${checks.version}, BUILD.json of ${version}`);
    if (mcpbName && (checks.mcpb?.file !== mcpbName || checks.mcpb?.sha256 !== hashes[mcpbName])) fail(`checksums.json does not name ${mcpbName} with its SHA-256`);
    for (const k of ['server_js_sha256', 'wasm_sha256']) if (!HEX64.test(checks[k] ?? '') || checks[k] !== build?.[k]) fail(`checksums.json and BUILD.json differ on ${k}`);
  }

  const npm = tgzName && bytes[tgzName]?.length ? untar(bytes[tgzName], tgzName) : null;
  const zip = mcpbName && bytes[mcpbName]?.length ? unzip(bytes[mcpbName], mcpbName) : null;
  const common = { npm: new Map(), desktop: new Map() };
  if (npm) for (const [k, v] of npm) { if (k.startsWith('package/')) common.npm.set(k.slice(8), v); else fail(`${tgzName} carries ${k} outside package/`); }
  if (zip) for (const [k, v] of zip) { if (k.startsWith('server/')) common.desktop.set(k.slice(7), v); else if (k !== 'manifest.json' && k !== 'icon.png') fail(`${mcpbName} carries ${k} outside server/`); }
  if (npm && zip) {
    for (const f of REQUIRED_COMMON) {
      if (!common.npm.has(f)) fail(`${tgzName} does not carry package/${f}`);
      if (!common.desktop.has(f)) fail(`${mcpbName} does not carry server/${f}`);
    }
    for (const f of NPM_ONLY) {
      const e = common.npm.get(f);
      if (!e) fail(`${tgzName} does not carry package/${f}`);
      else if (!(e.mode & 0o111)) fail(`${tgzName}: ${f} is not executable (mode ${e.mode.toString(8)})`);
      if (common.desktop.has(f)) fail(`${mcpbName} carries server/${f}, which belongs in the npm package only`);
    }
    for (const f of new Set([...common.npm.keys(), ...common.desktop.keys()])) {
      if (NPM_ONLY.includes(f)) continue;
      const a = common.npm.get(f), b = common.desktop.get(f);
      if (!a) fail(`${f} is in the .mcpb only: both formats must carry the same files`);
      else if (!b) fail(`${f} is in the .tgz only: both formats must carry the same files`);
      else if (!a.data.equals(b.data)) fail(`${f} differs between the .tgz and the .mcpb: they are not the same build`);
    }
    for (const f of EXECUTABLE) for (const [where, m] of [[tgzName, common.npm], [mcpbName, common.desktop]]) {
      const e = m.get(f);
      if (e && where === tgzName && !(e.mode & 0o111)) fail(`${where}: ${f} is not executable (mode ${e.mode.toString(8)})`);
    }
    for (const [f, e] of common.npm) if (!BINARY.test(f) && PRIVATE_PATH.test(e.data.toString('utf8'))) fail(`${f} carries a local path (${e.data.toString('utf8').match(PRIVATE_PATH)[0]})`);
    const server = common.npm.get('server.js')?.data;
    const wasm = common.npm.get('wasm/dedaliano_engine_bg.wasm')?.data;
    if (server && sha(server) !== build?.server_js_sha256) fail('server.js is not the one BUILD.json names');
    if (wasm && sha(wasm) !== build?.wasm_sha256) fail('the engine is not the one BUILD.json names');

    const pkg = common.npm.get('package.json') ? readJson('package/package.json', common.npm.get('package.json').data) : null;
    if (pkg) {
      if (pkg.name !== PACKAGE_NAME) fail(`the package name is ${pkg.name}, not ${PACKAGE_NAME}`);
      if (pkg.version !== version) fail(`package.json is of version ${pkg.version}, the build of ${version}`);
      if (pkg.bin?.['stabileo-mcp'] !== ENTRY) fail(`the package's bin stabileo-mcp runs ${pkg.bin?.['stabileo-mcp']}, not ${ENTRY}`);
      if (Object.keys(pkg.bin ?? {}).length > 1 && !pkg.bin[PACKAGE_NAME.split('/')[1]]) fail(`npx cannot choose between the package's bins (${Object.keys(pkg.bin).join(', ')}): npx -y ${PACKAGE_NAME} would not start`);
      if (pkg.license !== 'AGPL-3.0-only') fail(`the package licence is ${pkg.license}`);
      if (pkg.dependencies && Object.keys(pkg.dependencies).length) fail(`the npm package declares runtime dependencies: ${Object.keys(pkg.dependencies).join(', ')}`);
    }
    const inner = zip.get('manifest.json') ? readJson(`${mcpbName} manifest.json`, zip.get('manifest.json').data) : null;
    if (!zip.has('manifest.json')) fail(`${mcpbName} does not carry manifest.json`);
    if (inner) {
      if (inner.name !== DESKTOP_NAME) fail(`the extension name is ${inner.name}, not ${DESKTOP_NAME}`);
      if (inner.version !== version) fail(`the extension manifest is of version ${inner.version}, the build of ${version}`);
      if (inner.server?.entry_point !== `server/${ENTRY}`) fail(`the extension's entry point is ${inner.server?.entry_point}, not server/${ENTRY}`);
      const cfg = inner.server?.mcp_config;
      if (cfg?.command !== 'node' || JSON.stringify(cfg?.args) !== JSON.stringify([`\${__dirname}/server/${ENTRY}`])) fail(`the extension starts ${JSON.stringify(cfg?.args)}, not server/${ENTRY}`);
      if (folderManifest && JSON.stringify(folderManifest) !== JSON.stringify(inner)) fail('manifest.json beside the files is not the one inside the .mcpb');
    }
  }
  if (serverJson) {
    const p0 = serverJson.packages?.[0];
    if (serverJson.name !== REGISTRY_NAME || serverJson.version !== version || p0?.identifier !== PACKAGE_NAME || p0?.version !== version || p0?.transport?.type !== 'stdio') fail(`server.json does not describe ${PACKAGE_NAME} ${version} over stdio as ${REGISTRY_NAME}`);
    const extension = serverJson.packages?.find((p) => p?.registryType === 'mcpb');
    if (!String(extension?.identifier).endsWith(`/releases/download/mcp-v${version}/${mcpbName}`) || extension?.fileSha256 !== hashes[mcpbName]) fail(`server.json does not name ${mcpbName} of the release mcp-v${version} with its SHA-256`);
  }

  const engine = build?.engine ?? null;
  const engineCommit = engine?.commit_recorded ?? null;
  let relation = null;
  if (!HEX40.test(engineCommit ?? '')) fail(`BUILD.json does not say which commit the engine was built at (${JSON.stringify(engineCommit)})`);
  else {
    const wasm = common.npm.get('wasm/dedaliano_engine_bg.wasm')?.data;
    if (wasm && !wasm.includes(Buffer.from(engineCommit))) fail(`the engine binary does not carry the commit BUILD.json says it was built at (${engineCommit})`);
    if (engineCommit !== build?.commit) {
      if (engine.relation !== 'engine-sources-identical') fail(`the engine was built at ${engineCommit}, the build is of ${build?.commit}, and BUILD.json gives no relation between them`);
      else relation = engine.relation;
    }
  }

  if (!findings.length) {
    report = {
      ok: true, version, commit: build.commit, engine_commit_recorded: engineCommit, engine_relation: relation, engine_version: engine?.version ?? null,
      anchored: { commit: Boolean(process.env.EXPECT_COMMIT), tgz: Boolean(process.env.EXPECT_TGZ_SHA256), mcpb: Boolean(process.env.EXPECT_MCPB_SHA256) },
      files: hashes, server_js_sha256: build.server_js_sha256, wasm_sha256: build.wasm_sha256, supervisor_sha256: sha(common.npm.get(ENTRY).data),
      common_files: common.npm.size, ci_run: build.ci_run ?? null,
    };
  }
} catch (e) {
  if (!(e instanceof Refusal)) findings.push(`unexpected error while checking: ${e.message}`);
}

if (diagnose) {
  console.log(JSON.stringify({ approved: false, diagnosis_only: true, findings }));
  process.exit(3);
}
if (findings.length || !report) {
  console.error(`verify: ${findings[0] ?? 'refused'}`);
  console.log(JSON.stringify({ ok: false, refused: findings[0] ?? 'refused' }));
  process.exit(1);
}
console.log(JSON.stringify(report));
