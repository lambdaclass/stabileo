// The candidates in one flat folder (mcp/dist/candidates): the npm .tgz, the .mcpb, their
// SHA256SUMS, checksums.json, BUILD.json, manifest.json, server.json, and the dependency-free smoke
// client and verifier, so a CI artifact or a hand-off carries exactly what is installed. Run after
// `npm pack`. A candidate comes from one clean commit (mcp/source.mjs); the folder is checked with
// verify.mjs before this step succeeds, the same check an installer runs.
import { readdirSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { check } from './source.mjs';

const mcp = fileURLToPath(new URL('.', import.meta.url));
const dist = join(mcp, 'dist');
const out = join(dist, 'candidates');
const stop = (m) => { console.error(m.startsWith('stage:') ? m : `stage: ${m}`); process.exit(1); };

let source;
try { source = check('stage'); } catch (e) { stop(e.message); }
const { version } = JSON.parse(readFileSync(join(dist, 'checksums.json'), 'utf8'));
const tgz = readdirSync(dist).filter((f) => f.endsWith('.tgz') && f.includes(version));
const mcpb = `stabileo-mcp-${version}.mcpb`;
if (tgz.length !== 1) stop(`expected one .tgz of ${version} in mcp/dist, found ${tgz.length}: run npm pack in mcp/dist/package`);
if (tgz[0] !== `stabileo-mcp-${version}.tgz`) stop(`the .tgz is named ${tgz[0]}, not stabileo-mcp-${version}.tgz`);

const reported = spawnSync(process.execPath, [join(dist, 'package', 'server.js'), '--version'], { encoding: 'utf8' });
let engine = null;
try { engine = JSON.parse(reported.stderr.slice(reported.stderr.indexOf('{'))); } catch { engine = null; }
const engineCommit = engine?.engine_commit ?? null;
if (!/^[0-9a-f]{40}$/.test(engineCommit ?? '')) stop(`the engine does not report the full commit it was built at (${JSON.stringify(engineCommit)})`);
let relation;
if (engineCommit !== source.commit) {
  const same = spawnSync('git', ['diff', '--quiet', engineCommit, source.commit, '--', 'engine', 'Cargo.toml', 'Cargo.lock', 'rust-toolchain.toml'], { cwd: mcp });
  if (same.status !== 0) stop(`the engine was built at ${engineCommit} and its sources differ from ${source.commit} (or that commit is unknown here): build the engine for this commit`);
  relation = 'engine-sources-identical';
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of [tgz[0], mcpb, 'checksums.json', 'manifest.json', 'server.json', 'bundled-packages.json']) copyFileSync(join(dist, f), join(out, f));
for (const f of ['smoke.mjs', 'verify.mjs', 'supervisor.test.mjs', 'supervisor-test-worker.mjs', 'remote.test.mjs']) copyFileSync(join(mcp, f), join(out, f));
const sha = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex');
writeFileSync(join(out, 'SHA256SUMS'), [tgz[0], mcpb].map((f) => `${sha(f)}  ${f}`).join('\n') + '\n');
const checks = JSON.parse(readFileSync(join(out, 'checksums.json'), 'utf8'));
const describe = (() => { try { return execFileSync('git', ['describe', '--always', '--dirty'], { cwd: mcp, encoding: 'utf8' }).trim(); } catch { return null; } })();
writeFileSync(join(out, 'BUILD.json'), `${JSON.stringify({
  version, commit: source.commit, branch: source.branch, detached: source.detached, describe,
  files: Object.fromEntries([tgz[0], mcpb].map((f) => [f, sha(f)])), server_js_sha256: checks.server_js_sha256, wasm_sha256: checks.wasm_sha256,
  engine: { version: engine.engine, commit_recorded: engineCommit, ...(relation ? { relation } : {}) },
  ci_run: process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
}, null, 1)}\n`);

const verified = spawnSync(process.execPath, [join(out, 'verify.mjs'), out], { encoding: 'utf8', env: { ...process.env, EXPECT_COMMIT: source.commit, EXPECT_VERSION: version } });
if (verified.status !== 0) stop(`the staged folder does not pass verify.mjs: ${verified.stderr.trim()}`);
console.log(readFileSync(join(out, 'SHA256SUMS'), 'utf8').trim());
console.log(verified.stdout.trim());
