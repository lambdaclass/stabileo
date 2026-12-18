// The candidates in one flat folder (mcp/dist/candidates): the npm .tgz, the .mcpb, their
// SHA256SUMS, checksums.json, manifest.json, server.json, and the dependency-free smoke client and
// verifier, so a CI artifact or a hand-off carries exactly what is installed. Run after `npm pack`.
import { readdirSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const mcp = fileURLToPath(new URL('.', import.meta.url));
const dist = join(mcp, 'dist');
const out = join(dist, 'candidates');
const { version } = JSON.parse(readFileSync(join(dist, 'checksums.json'), 'utf8'));
const tgz = readdirSync(dist).filter((f) => f.endsWith('.tgz') && f.includes(version));
const mcpb = `stabileo-mcp-${version}.mcpb`;
if (tgz.length !== 1) throw new Error(`expected one .tgz of ${version} in mcp/dist, found ${tgz.length}: run npm pack in mcp/dist/package`);
rmSync(out, { recursive: true, force: true });
mkdirSync(out);
for (const f of [tgz[0], mcpb, 'checksums.json', 'manifest.json', 'server.json', 'bundled-packages.json']) copyFileSync(join(dist, f), join(out, f));
for (const f of ['smoke.mjs', 'verify.mjs', 'supervisor.test.mjs', 'supervisor-test-worker.mjs']) copyFileSync(join(mcp, f), join(out, f));
const sha = (f) => createHash('sha256').update(readFileSync(join(out, f))).digest('hex');
writeFileSync(join(out, 'SHA256SUMS'), [tgz[0], mcpb].map((f) => `${sha(f)}  ${f}`).join('\n') + '\n');
// The build's identity: the same version built at another commit is another build (the engine records
// its commit), so a candidate is named by version and commit together.
const checks = JSON.parse(readFileSync(join(out, 'checksums.json'), 'utf8'));
const git = (...a) => { try { return execFileSync('git', a, { cwd: mcp, encoding: 'utf8' }).trim(); } catch { return null; } };
const reported = spawnSync(process.execPath, [join(dist, 'package', 'server.js'), '--version'], { encoding: 'utf8' });
let engine = null;
try { engine = JSON.parse(reported.stderr.slice(reported.stderr.indexOf('{'))); } catch { engine = null; }
writeFileSync(join(out, 'BUILD.json'), `${JSON.stringify({
  version, commit: git('rev-parse', 'HEAD'), branch: git('rev-parse', '--abbrev-ref', 'HEAD'),
  files: Object.fromEntries([tgz[0], mcpb].map((f) => [f, sha(f)])), server_js_sha256: checks.server_js_sha256, wasm_sha256: checks.wasm_sha256,
  engine: engine ? { version: engine.engine, commit_recorded: engine.engine_commit } : null,
  ci_run: process.env.GITHUB_RUN_ID ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}` : null,
}, null, 1)}\n`);
console.log(readFileSync(join(out, 'SHA256SUMS'), 'utf8').trim());
