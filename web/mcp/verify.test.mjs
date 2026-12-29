// verify.mjs against a small candidate built here and one mutation at a time: each mutation must be
// refused, with the inconsistency named and a non-zero exit, before anything could be installed.
// Node built-ins only: node --test mcp/verify.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { gzipSync, crc32 } from 'node:zlib';

const VERIFY = join(dirname(fileURLToPath(import.meta.url)), 'verify.mjs');
const ROOT = mkdtempSync(join(tmpdir(), 'stabileo-verify-test-'));
process.on('exit', () => rmSync(ROOT, { recursive: true, force: true }));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const COMMIT = 'a'.repeat(40);
const OTHER = 'b'.repeat(40);
const VERSION = '0.3.0-beta.9';

function tar(entries) {
  const blocks = [];
  for (const [name, { data, mode = 0o644 }] of entries) {
    const h = Buffer.alloc(512);
    h.write(name, 0, 100, 'utf8');
    h.write(`${mode.toString(8).padStart(7, '0')}\0`, 100);
    h.write('0000000\0', 108); h.write('0000000\0', 116);
    h.write(`${data.length.toString(8).padStart(11, '0')}\0`, 124);
    h.write('00000000000\0', 136);
    h.fill(' ', 148, 156);
    h[156] = 48;
    h.write('ustar\0', 257); h.write('00', 263);
    let sum = 0; for (const b of h) sum += b;
    h.write(`${sum.toString(8).padStart(6, '0')}\0 `, 148);
    blocks.push(h, data, Buffer.alloc((512 - (data.length % 512)) % 512));
  }
  blocks.push(Buffer.alloc(1024));
  return gzipSync(Buffer.concat(blocks));
}

function zip(entries) {
  const locals = []; const central = []; let off = 0;
  for (const [name, { data, mode = 0o644 }] of entries) {
    const n = Buffer.from(name); const crc = crc32(data);
    const l = Buffer.alloc(30); l.writeUInt32LE(0x04034b50, 0); l.writeUInt16LE(20, 4); l.writeUInt32LE(crc, 14); l.writeUInt32LE(data.length, 18); l.writeUInt32LE(data.length, 22); l.writeUInt16LE(n.length, 26);
    const c = Buffer.alloc(46); c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(0x0314, 4); c.writeUInt16LE(20, 6); c.writeUInt32LE(crc, 16); c.writeUInt32LE(data.length, 20); c.writeUInt32LE(data.length, 24); c.writeUInt16LE(n.length, 28); c.writeUInt32LE(((0o100000 | mode) << 16) >>> 0, 38); c.writeUInt32LE(off, 42);
    locals.push(l, n, data); central.push(c, n); off += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central);
  const e = Buffer.alloc(22); e.writeUInt32LE(0x06054b50, 0); e.writeUInt16LE(entries.length, 8); e.writeUInt16LE(entries.length, 10); e.writeUInt32LE(cd.length, 12); e.writeUInt32LE(off, 16);
  return Buffer.concat([...locals, cd, e]);
}

/** A whole candidate, described before it is written, so each test changes one thing. */
function candidate({ version = VERSION, commit = COMMIT, flavour = 'one' } = {}) {
  const wasm = Buffer.concat([Buffer.from('\0asm engine '), Buffer.from(commit), Buffer.from(` ${flavour}`)]);
  const pkgJson = Buffer.from(`${JSON.stringify({ name: '@stabileo/mcp', version, bin: { 'stabileo-mcp': 'supervisor.mjs' }, license: 'AGPL-3.0-only', type: 'module' }, null, 2)}\n`);
  const common = new Map([
    ['package.json', { data: pkgJson }],
    ['supervisor.mjs', { data: Buffer.from(`#!/usr/bin/env node\n// supervisor ${flavour}\n`), mode: 0o755 }],
    ['server.js', { data: Buffer.from(`#!/usr/bin/env node\n// server ${flavour}\n`), mode: 0o755 }],
    ['wasm/dedaliano_engine_bg.wasm', { data: wasm }],
    ['viewer.html', { data: Buffer.from(`<html>${flavour}</html>`) }],
    ['assets/registry.js', { data: Buffer.from(`export const x = '${flavour}';`) }],
    ['docs/INSTALL.md', { data: Buffer.from('# Install\n') }],
    ['README.md', { data: Buffer.from('# Stabileo MCP Local\n') }],
    ['LICENSE', { data: Buffer.from('AGPL-3.0\n') }],
    ['THIRD_PARTY_NOTICES.md', { data: Buffer.from('# Notices\n') }],
  ]);
  const manifest = { manifest_version: '0.3', name: 'stabileo-mcp', version, server: { type: 'node', entry_point: 'server/supervisor.mjs', mcp_config: { command: 'node', args: ['${__dirname}/server/supervisor.mjs'] } } };
  return {
    version, commit, engineCommit: commit, engineRelation: undefined,
    tgzName: `stabileo-mcp-${version}.tgz`, mcpbName: `stabileo-mcp-${version}.mcpb`,
    npm: new Map([...[...common].map(([k, v]) => [`package/${k}`, { ...v }]), ['package/remote.mjs', { data: Buffer.from('#!/usr/bin/env node\n// remote\n'), mode: 0o755 }]]),
    desktop: new Map([['manifest.json', { data: Buffer.from(JSON.stringify(manifest, null, 2)) }], ['icon.png', { data: Buffer.from('png') }], ...[...common].map(([k, v]) => [`server/${k}`, { ...v }])]),
    manifest,
    serverJson: { name: 'com.stabileo/mcp', version, packages: [{ registryType: 'npm', identifier: '@stabileo/mcp', version, transport: { type: 'stdio' } }] },
    extraFiles: {},
    edit: {},
  };
}

const registryEntry = (c, sha256) => ({
  ...c.serverJson,
  packages: [...c.serverJson.packages, { registryType: 'mcpb', identifier: `https://github.com/lambdaclass/stabileo/releases/download/mcp-v${c.version}/${c.mcpbName}`, version: c.version, fileSha256: sha256, transport: { type: 'stdio' } }],
});

/** Writes the candidate as stage.mjs would; `edit` hooks change one written piece after the fact. */
function write(c, name) {
  const dir = mkdtempSync(join(ROOT, `${name.replace(/[^a-z0-9]+/gi, '-')}-`));
  const tgz = c.edit.tgz ? c.edit.tgz(tar([...c.npm])) : tar([...c.npm]);
  const mcpb = c.edit.mcpb ? c.edit.mcpb(zip([...c.desktop])) : zip([...c.desktop]);
  const server = c.npm.get('package/server.js')?.data ?? Buffer.alloc(0);
  const wasm = c.npm.get('package/wasm/dedaliano_engine_bg.wasm')?.data ?? Buffer.alloc(0);
  const files = {};
  if (!c.omit?.tgz) { writeFileSync(join(dir, c.tgzName), tgz); files[c.tgzName] = sha(tgz); }
  if (!c.omit?.mcpb) { writeFileSync(join(dir, c.mcpbName), mcpb); files[c.mcpbName] = sha(mcpb); }
  const checks = { version: c.version, mcpb: { file: c.mcpbName, bytes: mcpb.length, sha256: sha(mcpb) }, wasm_sha256: sha(wasm), server_js_sha256: sha(server), bundled_packages: 0 };
  const build = { version: c.version, commit: c.commit, branch: null, files: { ...files }, server_js_sha256: sha(server), wasm_sha256: sha(wasm), engine: { version: '0.6.2', commit_recorded: c.engineCommit, ...(c.engineRelation ? { relation: c.engineRelation } : {}) }, ci_run: null };
  const sums = `${Object.entries(files).map(([f, h]) => `${h}  ${f}`).join('\n')}\n`;
  const out = {
    'checksums.json': `${JSON.stringify(c.edit.checks ? c.edit.checks(checks) : checks, null, 1)}\n`,
    'BUILD.json': `${JSON.stringify(c.edit.build ? c.edit.build(build) : build, null, 1)}\n`,
    SHA256SUMS: c.edit.sums ? c.edit.sums(sums, files) : sums,
    'manifest.json': JSON.stringify(c.edit.folderManifest ? c.edit.folderManifest(c.manifest) : c.manifest, null, 2),
    'server.json': `${JSON.stringify(c.edit.serverJson ? c.edit.serverJson(registryEntry(c, sha(mcpb))) : registryEntry(c, sha(mcpb)), null, 2)}\n`,
    'bundled-packages.json': '{}\n',
    'smoke.mjs': '// smoke\n',
    ...c.extraFiles,
  };
  for (const [f, t] of Object.entries(out)) if (t !== null) writeFileSync(join(dir, f), t);
  return dir;
}

const run = (dir, env = {}, args = []) => {
  const r = spawnSync(process.execPath, [VERIFY, ...args, dir], { encoding: 'utf8', timeout: 30_000, env: { ...process.env, EXPECT_TGZ_SHA256: '', EXPECT_MCPB_SHA256: '', EXPECT_COMMIT: '', EXPECT_VERSION: '', ...env } });
  let report = null;
  try { report = JSON.parse(r.stdout.trim().split('\n').at(-1)); } catch { report = null; }
  return { status: r.status, stdout: r.stdout, stderr: r.stderr, report };
};
const refused = (r, why) => {
  assert.notEqual(r.status, 0, `refused, exit status non-zero (stdout: ${r.stdout})`);
  assert.equal(r.report?.ok === true, false, 'no ok:true is printed');
  assert.match(r.stderr, why);
  assert.doesNotMatch(r.stderr, /^\s+at /m, 'a message, not a stack trace');
};
const swapIn = (c, where, key, data) => { const m = where === 'npm' ? c.npm : c.desktop; m.set(key, { ...m.get(key), data: Buffer.from(data) }); };

test('a whole, consistent candidate is accepted, named by version and full commit', () => {
  const r = run(write(candidate(), 'valid'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.report.ok, true);
  assert.equal(r.report.version, VERSION);
  assert.equal(r.report.commit, COMMIT);
  assert.equal(r.report.engine_commit_recorded, COMMIT);
});

test('BUILD.json is required: missing, empty, unreadable or without a full commit', () => {
  const cases = {
    missing: () => {},
    empty: (c) => { c.edit.build = () => undefined; },
    unreadable: (c) => { c.edit.build = () => undefined; },
    'no commit': (c) => { c.edit.build = (b) => ({ ...b, commit: null }); },
    'short commit': (c) => { c.edit.build = (b) => ({ ...b, commit: 'abc1234' }); },
    'no version': (c) => { c.edit.build = (b) => ({ ...b, version: undefined }); },
  };
  for (const [what, change] of Object.entries(cases)) {
    const c = candidate();
    change(c);
    const dir = write(c, `build-${what}`);
    if (what === 'missing') rmSync(join(dir, 'BUILD.json'));
    if (what === 'empty') writeFileSync(join(dir, 'BUILD.json'), '');
    if (what === 'unreadable') writeFileSync(join(dir, 'BUILD.json'), '{ "version": ');
    refused(run(dir), /BUILD\.json/);
  }
});

test('BUILD.json names exactly the two files, with their SHA-256', () => {
  const missing = candidate(); missing.edit.build = (b) => ({ ...b, files: Object.fromEntries(Object.entries(b.files).filter(([f]) => f.endsWith('.tgz'))) });
  refused(run(write(missing, 'build-files-missing')), /BUILD\.json.*(\.mcpb|two files|exactly)/s);
  const extra = candidate(); extra.edit.build = (b) => ({ ...b, files: { ...b.files, 'other.tgz': 'c'.repeat(64) } });
  refused(run(write(extra, 'build-files-extra')), /BUILD\.json.*other\.tgz/s);
  const wrong = candidate(); wrong.edit.build = (b) => ({ ...b, files: { ...b.files, [wrong.mcpbName]: 'd'.repeat(64) } });
  refused(run(write(wrong, 'build-files-wrong')), /BUILD\.json/);
});

test('SHA256SUMS lists each file once and nothing else', () => {
  const dup = candidate(); dup.edit.sums = (s) => s + s.split('\n')[0] + '\n';
  refused(run(write(dup, 'sums-duplicate')), /SHA256SUMS.*(twice|more than once|duplicate)/si);
  const dupOther = candidate(); dupOther.edit.sums = (s, files) => `${s}${'e'.repeat(64)}  ${Object.keys(files)[0]}\n`;
  refused(run(write(dupOther, 'sums-duplicate-other')), /SHA256SUMS/);
  const missing = candidate(); missing.edit.sums = (s) => `${s.split('\n')[0]}\n`;
  refused(run(write(missing, 'sums-missing')), /SHA256SUMS/);
  const extra = candidate(); extra.edit.sums = (s) => `${s}${'f'.repeat(64)}  notes.txt\n`;
  refused(run(write(extra, 'sums-extra')), /SHA256SUMS.*notes\.txt/s);
  const garbage = candidate(); garbage.edit.sums = () => 'not a checksum line\n';
  refused(run(write(garbage, 'sums-garbage')), /SHA256SUMS/);
});

test('files missing, empty or truncated are refused with a message, not a crash', () => {
  const noTgz = candidate(); noTgz.omit = { tgz: true };
  refused(run(write(noTgz, 'no-tgz')), /\.tgz/);
  const noMcpb = candidate(); noMcpb.omit = { mcpb: true };
  refused(run(write(noMcpb, 'no-mcpb')), /\.mcpb/);
  const cutTgz = candidate(); cutTgz.edit.tgz = (b) => b.subarray(0, Math.floor(b.length / 2));
  refused(run(write(cutTgz, 'cut-tgz')), /\.tgz/);
  const cutMcpb = candidate(); cutMcpb.edit.mcpb = (b) => b.subarray(0, Math.floor(b.length / 2));
  refused(run(write(cutMcpb, 'cut-mcpb')), /\.mcpb/);
  const emptyTgz = candidate(); emptyTgz.edit.tgz = () => Buffer.alloc(0);
  refused(run(write(emptyTgz, 'empty-tgz')), /\.tgz/);
  for (const f of ['checksums.json', 'manifest.json', 'server.json']) {
    const dir = write(candidate(), `missing-${f}`);
    rmSync(join(dir, f));
    refused(run(dir), new RegExp(f.replace('.', '\\.')));
  }
});

test('names and versions agree everywhere', () => {
  const name = candidate(); name.tgzName = `stabileo-mcp-0.3.0-beta.4.tgz`;
  refused(run(write(name, 'tgz-name')), /stabileo-mcp-0\.3\.0-beta\.4\.tgz|name/);
  const pkg = candidate(); const older = JSON.stringify({ name: '@stabileo/mcp', version: '0.3.0-beta.8', bin: { 'stabileo-mcp': 'supervisor.mjs' }, license: 'AGPL-3.0-only' });
  swapIn(pkg, 'npm', 'package/package.json', older); swapIn(pkg, 'desktop', 'server/package.json', older);
  refused(run(write(pkg, 'pkg-version')), /package\.json is of version 0\.3\.0-beta\.8/);
  const oneFormat = candidate(); swapIn(oneFormat, 'npm', 'package/package.json', older);
  refused(run(write(oneFormat, 'pkg-version-one-format')), /package\.json differs between/);
  const pkgName = candidate(); swapIn(pkgName, 'npm', 'package/package.json', JSON.stringify({ name: '@stabileo/mcp-dev', version: VERSION, bin: { 'stabileo-mcp': 'supervisor.mjs' }, license: 'AGPL-3.0-only' }));
  swapIn(pkgName, 'desktop', 'server/package.json', JSON.stringify({ name: '@stabileo/mcp-dev', version: VERSION, bin: { 'stabileo-mcp': 'supervisor.mjs' }, license: 'AGPL-3.0-only' }));
  refused(run(write(pkgName, 'pkg-name')), /@stabileo\/mcp-dev|package name/);
  const reg = candidate(); reg.serverJson = { ...reg.serverJson, version: '0.3.0-beta.8' };
  refused(run(write(reg, 'server-json-version')), /server\.json/);
  const expected = run(write(candidate(), 'expect-version'), { EXPECT_VERSION: '0.3.0-beta.5' });
  refused(expected, /0\.3\.0-beta\.5/);
});

test('both formats run the same supervisor, worker, engine, viewer and every other common file', () => {
  const sup = candidate(); swapIn(sup, 'desktop', 'server/supervisor.mjs', '#!/usr/bin/env node\n// supervisor of another build\n');
  refused(run(write(sup, 'supervisor-swapped')), /supervisor\.mjs/);
  const viewer = candidate(); swapIn(viewer, 'npm', 'package/viewer.html', '<html>another build</html>');
  refused(run(write(viewer, 'viewer-swapped')), /viewer\.html/);
  const onlyOne = candidate(); onlyOne.desktop.delete('server/docs/INSTALL.md');
  refused(run(write(onlyOne, 'file-only-in-one')), /docs\/INSTALL\.md/);
  const entry = candidate(); entry.manifest = { ...entry.manifest, server: { ...entry.manifest.server, entry_point: 'server/server.js', mcp_config: { command: 'node', args: ['${__dirname}/server/server.js'] } } };
  entry.desktop.set('manifest.json', { data: Buffer.from(JSON.stringify(entry.manifest)) });
  refused(run(write(entry, 'entry-point')), /entry/);
  const bin = candidate(); swapIn(bin, 'npm', 'package/package.json', JSON.stringify({ name: '@stabileo/mcp', version: VERSION, bin: { 'stabileo-mcp': 'server.js' }, license: 'AGPL-3.0-only' }));
  swapIn(bin, 'desktop', 'server/package.json', JSON.stringify({ name: '@stabileo/mcp', version: VERSION, bin: { 'stabileo-mcp': 'server.js' }, license: 'AGPL-3.0-only' }));
  refused(run(write(bin, 'bin')), /bin/);
  const two = candidate(); const twoBins = JSON.stringify({ name: '@stabileo/mcp', version: VERSION, bin: { 'stabileo-mcp': 'supervisor.mjs', 'stabileo-mcp-remote': 'remote.mjs' }, license: 'AGPL-3.0-only' });
  swapIn(two, 'npm', 'package/package.json', twoBins); swapIn(two, 'desktop', 'server/package.json', twoBins);
  refused(run(write(two, 'two-bins')), /npx cannot choose/);
  const folder = candidate(); folder.edit.folderManifest = (m) => ({ ...m, description: 'edited after the build' });
  refused(run(write(folder, 'folder-manifest')), /manifest\.json/);
  const mode = candidate(); mode.npm.set('package/supervisor.mjs', { ...mode.npm.get('package/supervisor.mjs'), mode: 0o644 });
  refused(run(write(mode, 'not-executable')), /executable|mode/);
});

test('server.json names the extension of this release by address and SHA-256', () => {
  const change = (name, f) => { const c = candidate(); c.edit.serverJson = (entry) => { f(entry.packages); return entry; }; return run(write(c, name)); };
  refused(change('entry-without-extension', (p) => p.pop()), /server\.json does not name/);
  refused(change('entry-other-bytes', (p) => { p[1].fileSha256 = '0'.repeat(64); }), /server\.json does not name/);
  refused(change('entry-other-release', (p) => { p[1].identifier = p[1].identifier.replace('/mcp-v', '/v'); }), /server\.json does not name/);
});

test('the remote server is in the npm package, executable, and not in the .mcpb', () => {
  const missing = candidate(); missing.npm.delete('package/remote.mjs');
  refused(run(write(missing, 'no-remote')), /does not carry package\/remote\.mjs/);
  const mode = candidate(); mode.npm.set('package/remote.mjs', { ...mode.npm.get('package/remote.mjs'), mode: 0o644 });
  refused(run(write(mode, 'remote-mode')), /remote\.mjs is not executable/);
  const both = candidate(); both.desktop.set('server/remote.mjs', { data: Buffer.from('x') });
  refused(run(write(both, 'remote-desktop')), /npm package only/);
});

test('two builds of one version mixed, with the outer sums made again afterwards, are refused', () => {
  const a = candidate({ flavour: 'build A' });
  const b = candidate({ flavour: 'build B' });
  const mixed = candidate({ flavour: 'build B' });
  mixed.npm = a.npm;
  mixed.desktop = b.desktop;
  refused(run(write(mixed, 'mixed-builds')), /differ|not the same/);
});

test('the commit and the files checked against references given from outside the folder', () => {
  const dir = write(candidate(), 'expect');
  refused(run(dir, { EXPECT_COMMIT: OTHER }), /commit/);
  refused(run(dir, { EXPECT_TGZ_SHA256: '0'.repeat(64) }), /\.tgz/);
  refused(run(dir, { EXPECT_MCPB_SHA256: '0'.repeat(64) }), /\.mcpb/);
  const ok = run(dir, { EXPECT_COMMIT: COMMIT });
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.report.anchored.commit, true);
  const loose = run(dir);
  assert.equal(loose.report.anchored.commit, false, 'without an outside reference the report says the commit is only what the folder claims');
});

test('the engine names the commit it was built at, and the binary carries it', () => {
  const other = candidate(); other.engineCommit = OTHER;
  refused(run(write(other, 'engine-other-commit')), /engine/);
  const related = candidate({ commit: COMMIT });
  related.engineCommit = COMMIT; related.commit = OTHER; related.engineRelation = 'engine-sources-identical';
  const r = run(write(related, 'engine-related'));
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.report.commit, OTHER);
  assert.equal(r.report.engine_commit_recorded, COMMIT);
  assert.equal(r.report.engine_relation, 'engine-sources-identical');
  const absent = candidate(); absent.engineCommit = 'c'.repeat(40);
  absent.engineRelation = 'engine-sources-identical';
  refused(run(write(absent, 'engine-commit-not-in-binary')), /engine/);
});

test('local paths and runtime dependencies are not shipped', () => {
  const path = candidate(); swapIn(path, 'npm', 'package/README.md', 'built in /Users/someone/stabileo\n'); swapIn(path, 'desktop', 'server/README.md', 'built in /Users/someone/stabileo\n');
  refused(run(write(path, 'private-path')), /\/Users\//);
  const deps = candidate();
  const p = JSON.stringify({ name: '@stabileo/mcp', version: VERSION, bin: { 'stabileo-mcp': 'supervisor.mjs' }, license: 'AGPL-3.0-only', dependencies: { leftpad: '1' } });
  swapIn(deps, 'npm', 'package/package.json', p); swapIn(deps, 'desktop', 'server/package.json', p);
  refused(run(write(deps, 'runtime-deps')), /dependencies/);
});

test('a folder of an older kind can be diagnosed, and the diagnosis never approves it', () => {
  const dir = write(candidate(), 'legacy');
  rmSync(join(dir, 'BUILD.json'));
  const r = run(dir, {}, ['--diagnose']);
  assert.notEqual(r.status, 0);
  assert.equal(r.report?.approved, false);
  assert.equal(r.report?.ok, undefined, 'a diagnosis prints no ok field');
  assert.ok(r.report.findings.some((f) => /BUILD\.json/.test(f)));
});
