// The candidates in one flat folder (mcp/dist/candidates): the npm .tgz, the .mcpb, their
// SHA256SUMS, checksums.json, manifest.json, server.json, and the dependency-free smoke client and
// verifier, so a CI artifact or a hand-off carries exactly what is installed. Run after `npm pack`.
import { readdirSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, rmSync } from 'node:fs';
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
console.log(readFileSync(join(out, 'SHA256SUMS'), 'utf8').trim());
