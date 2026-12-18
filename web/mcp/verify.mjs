// Checks a folder of Stabileo MCP candidates before anything is installed from it: exactly one
// .tgz and one .mcpb, their SHA-256 against SHA256SUMS (and against EXPECT_TGZ_SHA256 /
// EXPECT_MCPB_SHA256 when given), the files each must carry, and the server and engine inside each
// against checksums.json. Prints one JSON line with every hash. Node built-ins only.
// Usage: node verify.mjs <folder>
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { gunzipSync, inflateRawSync } from 'node:zlib';

const dir = process.argv[2];
if (!dir) { console.error('usage: node verify.mjs <folder>'); process.exit(2); }
const sha = (b) => createHash('sha256').update(b).digest('hex');
const fail = (m) => { console.error(`verify: ${m}`); process.exit(1); };

const names = readdirSync(dir);
const one = (ext) => { const f = names.filter((n) => n.endsWith(ext)); if (f.length !== 1) fail(`expected one ${ext} in ${dir}, found ${f.length}: ${names.join(', ')}`); return f[0]; };
const tgzName = one('.tgz');
const mcpbName = one('.mcpb');
for (const f of ['checksums.json', 'SHA256SUMS', 'smoke.mjs']) if (!names.includes(f)) fail(`${f} is missing from ${dir}`);

const tgz = readFileSync(join(dir, tgzName));
const mcpb = readFileSync(join(dir, mcpbName));
const sums = Object.fromEntries(readFileSync(join(dir, 'SHA256SUMS'), 'utf8').trim().split('\n').map((l) => { const [h, n] = l.split(/\s+\*?/); return [n, h]; }));
const checks = JSON.parse(readFileSync(join(dir, 'checksums.json'), 'utf8'));
const hashes = { tgz: sha(tgz), mcpb: sha(mcpb) };
if (sums[tgzName] !== hashes.tgz) fail(`${tgzName}: SHA-256 ${hashes.tgz} is not the one in SHA256SUMS (${sums[tgzName]})`);
if (sums[mcpbName] !== hashes.mcpb) fail(`${mcpbName}: SHA-256 ${hashes.mcpb} is not the one in SHA256SUMS (${sums[mcpbName]})`);
if (checks.mcpb?.sha256 !== hashes.mcpb) fail(`${mcpbName}: SHA-256 is not the one in checksums.json`);
if (process.env.EXPECT_TGZ_SHA256 && process.env.EXPECT_TGZ_SHA256 !== hashes.tgz) fail(`${tgzName} is not the file the build made (${process.env.EXPECT_TGZ_SHA256})`);
if (process.env.EXPECT_MCPB_SHA256 && process.env.EXPECT_MCPB_SHA256 !== hashes.mcpb) fail(`${mcpbName} is not the file the build made (${process.env.EXPECT_MCPB_SHA256})`);

function untar(buf) {
  const out = new Map();
  for (let off = 0; off + 512 <= buf.length;) {
    const h = buf.subarray(off, off + 512);
    if (h.every((b) => b === 0)) break;
    const name = h.subarray(0, 100).toString('utf8').replace(/\0.*$/s, '');
    const prefix = h.subarray(345, 500).toString('utf8').replace(/\0.*$/s, '');
    const size = parseInt(h.subarray(124, 136).toString('utf8').replace(/\0.*$/s, '').trim() || '0', 8);
    const type = String.fromCharCode(h[156] || 48);
    const full = prefix ? `${prefix}/${name}` : name;
    if (type === '0' || type === '\0') out.set(full, buf.subarray(off + 512, off + 512 + size));
    off += 512 + Math.ceil(size / 512) * 512;
  }
  return out;
}

function unzip(buf) {
  let eocd = buf.length - 22;
  while (eocd >= 0 && buf.readUInt32LE(eocd) !== 0x06054b50) eocd--;
  if (eocd < 0) fail('the .mcpb is not a zip file');
  const count = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  const out = new Map();
  for (let i = 0; i < count; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) fail('the .mcpb central directory is damaged');
    const method = buf.readUInt16LE(p + 10), csize = buf.readUInt32LE(p + 20), nlen = buf.readUInt16LE(p + 28), xlen = buf.readUInt16LE(p + 30), clen = buf.readUInt16LE(p + 32), local = buf.readUInt32LE(p + 42);
    const name = buf.subarray(p + 46, p + 46 + nlen).toString('utf8');
    const lstart = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(lstart, lstart + csize);
    if (!name.endsWith('/')) out.set(name, method === 0 ? data : method === 8 ? inflateRawSync(data) : fail(`${name}: compression ${method}`));
    p += 46 + nlen + xlen + clen;
  }
  return out;
}

const npm = untar(gunzipSync(tgz));
const zip = unzip(mcpb);
const need = (m, where, files) => { for (const f of files) if (!m.has(f)) fail(`${where} does not carry ${f}`); };
need(npm, tgzName, ['package/package.json', 'package/supervisor.mjs', 'package/server.js', 'package/wasm/dedaliano_engine_bg.wasm', 'package/viewer.html', 'package/LICENSE', 'package/THIRD_PARTY_NOTICES.md', 'package/README.md']);
need(zip, mcpbName, ['manifest.json', 'server/supervisor.mjs', 'server/server.js', 'server/wasm/dedaliano_engine_bg.wasm', 'server/viewer.html', 'server/LICENSE', 'server/package.json']);
const pkg = JSON.parse(npm.get('package/package.json').toString('utf8'));
const manifest = JSON.parse(zip.get('manifest.json').toString('utf8'));
if (pkg.version !== checks.version || manifest.version !== checks.version) fail(`versions differ: package ${pkg.version}, manifest ${manifest.version}, checksums ${checks.version}`);
if (pkg.dependencies && Object.keys(pkg.dependencies).length) fail(`the npm package declares runtime dependencies: ${Object.keys(pkg.dependencies).join(', ')}`);
const inside = {
  tgz_server_js: sha(npm.get('package/server.js')), tgz_wasm: sha(npm.get('package/wasm/dedaliano_engine_bg.wasm')),
  mcpb_server_js: sha(zip.get('server/server.js')), mcpb_wasm: sha(zip.get('server/wasm/dedaliano_engine_bg.wasm')),
};
if (inside.tgz_server_js !== checks.server_js_sha256 || inside.mcpb_server_js !== checks.server_js_sha256) fail(`server.js differs from checksums.json: ${JSON.stringify(inside)}`);
if (inside.tgz_wasm !== checks.wasm_sha256 || inside.mcpb_wasm !== checks.wasm_sha256) fail(`the engine differs from checksums.json: ${JSON.stringify(inside)}`);
let build = null;
try { build = JSON.parse(readFileSync(join(dir, 'BUILD.json'), 'utf8')); } catch { build = null; }
if (build) {
  if (build.version !== checks.version || build.server_js_sha256 !== checks.server_js_sha256 || build.wasm_sha256 !== checks.wasm_sha256) fail('BUILD.json does not match checksums.json');
  for (const [f, h] of Object.entries(build.files ?? {})) if (hashes[f === tgzName ? 'tgz' : f === mcpbName ? 'mcpb' : ''] !== h) fail(`BUILD.json names ${f} with another SHA-256`);
}
console.log(JSON.stringify({ ok: true, version: checks.version, commit: build?.commit ?? null, engine_commit_recorded: build?.engine?.commit_recorded ?? null, files: { [tgzName]: hashes.tgz, [mcpbName]: hashes.mcpb }, server_js_sha256: checks.server_js_sha256, wasm_sha256: checks.wasm_sha256, tgz_entries: npm.size, mcpb_entries: zip.size }));
