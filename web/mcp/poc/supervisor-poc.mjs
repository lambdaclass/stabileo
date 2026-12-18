// Proof of concept for cancelling a long analysis without the engine's help (docs/ISOLATION.md):
// the server runs as a child process behind a supervisor; the supervisor keeps the session's models
// as .ded files the child writes after every change, kills the child when a call is cancelled or
// runs out of time, starts a fresh one and imports the models back. Not part of the package.
//   node mcp/poc/supervisor-poc.mjs [server.js]
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const server = process.argv[2] ?? new URL('../dist/package/server.js', import.meta.url).pathname;
const folder = mkdtempSync(join(tmpdir(), 'stabileo-supervisor-'));

function start() {
  const t0 = Date.now();
  const child = spawn(process.execPath, [server], { env: { ...process.env, STABILEO_MCP_DIR: folder }, stdio: ['pipe', 'pipe', 'ignore'] });
  let buf = ''; const wait = new Map(); let seq = 0;
  child.stdout.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (!l.trim()) continue; const m = JSON.parse(l); wait.get(m.id)?.(m); wait.delete(m.id); } });
  const request = (method, params) => new Promise((resolve) => { const id = ++seq; wait.set(id, resolve); child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`); });
  const call = async (name, args) => { const r = await request('tools/call', { name, arguments: args }); if (r.result.isError) throw new Error(r.result.content[0].text); return JSON.parse(r.result.content[0].text); };
  const ready = request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'supervisor', version: '0' } }).then(() => Date.now() - t0);
  return { child, call, ready, rss: () => process.platform === 'win32' ? null : null };
}

const n = 1000;
const chain = {
  name: 'slow chain',
  nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: i * 0.5, y: 0, z: 0 })),
  elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
  materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: n + 1, type: 'fixed3d' }],
  loads: Array.from({ length: n }, (_, i) => ({ type: 'distributed3d', data: { elementId: i + 1, qZI: -1, qZJ: -1, caseId: 1 } })),
};

let s = start();
console.log(`server up in ${await s.ready} ms`);
await s.call('create_model', { ...chain, nodes: chain.nodes.slice(0, 11), elements: chain.elements.slice(0, 10), supports: [{ nodeId: 1, type: 'fixed3d' }], loads: chain.loads.slice(0, 10), name: 'kept beam' });
await s.call('export_model', { format: 'ded', file: 'm1.ded' });
await s.call('create_model', chain);
const t0 = Date.now();
const slow = s.call('solve', { self_weight: false }).then(() => 'finished', (e) => `ended: ${e.message}`);
const cancelAfter = 2000;
const outcome = await Promise.race([slow, new Promise((r) => setTimeout(() => r('cancelled'), cancelAfter))]);
let killedAt = null;
if (outcome === 'cancelled') { s.child.kill('SIGKILL'); killedAt = Date.now() - t0; }
console.log(`long solve: ${outcome} after ${Date.now() - t0} ms${killedAt !== null ? ' (child killed; the supervisor answers the cancelled call at once)' : ''}`);
const t1 = Date.now();
s = start();
const up = await s.ready;
const back = await s.call('import_model', { file: 'm1.ded' });
const solved = await s.call('solve', { self_weight: false });
console.log(`fresh server in ${up} ms; kept model ${back.name} back as ${back.model} in ${Date.now() - t1} ms in all; it solves (reaction ${solved.cases[0].reactions_sum_kN.fz} kN)`);
s.child.kill();
process.exit(0);
