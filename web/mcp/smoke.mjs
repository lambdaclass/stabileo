// A client with no dependencies that drives an installed server over stdio as an assistant's host
// would: initialize, list the tools, build, solve, check and export a model, and fail on any
// unexpected answer. Usage: node mcp/smoke.mjs <command> [args…]  (default: node mcp/dist/package/server.js)
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [cmd, ...args] = process.argv.length > 2 ? process.argv.slice(2) : ['node', new URL('./dist/package/server.js', import.meta.url).pathname];
const folder = process.env.STABILEO_MCP_DIR ?? mkdtempSync(join(tmpdir(), 'stabileo-mcp-smoke-'));
const child = spawn(cmd, args, { env: { ...process.env, STABILEO_MCP_DIR: folder }, stdio: ['pipe', 'pipe', 'pipe'] });
let stderr = '';
child.stderr.on('data', (d) => { stderr += d; });
let buffer = '';
const waiting = new Map();
child.stdout.on('data', (d) => {
  buffer += d;
  let i;
  while ((i = buffer.indexOf('\n')) >= 0) {
    const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
    if (!line.trim()) continue;
    const msg = JSON.parse(line);
    if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
  }
});
let seq = 0;
const request = (method, params) => new Promise((resolve, reject) => {
  const id = ++seq;
  const timer = setTimeout(() => reject(new Error(`${method}: no answer in 120 s`)), 120_000);
  waiting.set(id, (m) => { clearTimeout(timer); resolve(m); });
  child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
});
const fail = (why) => { console.error(`FAIL: ${why}\n--- server stderr ---\n${stderr.slice(-2000)}`); child.kill(); process.exit(1); };
const call = async (name, a = {}) => {
  const r = await request('tools/call', { name, arguments: a });
  if (r.error) fail(`${name}: protocol error ${JSON.stringify(r.error)}`);
  const text = r.result.content[0].text;
  if (r.result.isError) fail(`${name}: ${text}`);
  return JSON.parse(text);
};

const t0 = Date.now();
const init = await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stabileo-smoke', version: '0' } });
if (init.error) fail(`initialize: ${JSON.stringify(init.error)}`);
child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' })}\n`);
console.log(`server ${init.result.serverInfo.name} ${init.result.serverInfo.version}, protocol ${init.result.protocolVersion}, ready in ${Date.now() - t0} ms`);
const tools = (await request('tools/list', {})).result.tools;
console.log(`${tools.length} tools: ${tools.map((t) => t.name).join(', ')}`);
const res = (await request('resources/list', {})).result.resources;
const prompts = (await request('prompts/list', {})).result.prompts;
console.log(`${res.length} resources, ${prompts.length} prompts`);

const L = 6, q = 12;
await call('create_model', {
  name: 'smoke beam',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: '300 cm', y: 0, z: 0 }, { id: 3, x: L, y: 0, z: 0 }],
  elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } }],
  loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: `-${q} kN/m`, qZJ: -q, caseId: 1 } })),
});
await call('set_combinations', { combinations: [{ name: '1.4D', factors: { D: 1.4 } }] });
const s = await call('solve', { self_weight: false });
const fz = s.combinations[0].reactions_sum_kN.fz;
if (Math.abs(fz - 1.4 * q * L) > 1e-6) fail(`reaction ${fz}, expected ${1.4 * q * L}`);
if (s.combinations[0].verification.status !== 'certified') fail(`verification ${JSON.stringify(s.combinations[0].verification)}`);
const v = await call('verify_result', { claims: [{ quantity: 'reactions_sum', component: 'fz', combination: '1.4D', value: 1.4 * q * L }] });
if (v.checks[0].verdict !== 'agrees' || v.every_compared_value_certified !== true || v.checks[0].evidence.certificate !== 'reaction_sum') fail(`verify_result ${JSON.stringify(v.checks[0])}`);
await call('export_bundle', { file: 'smoke.json' });
const replay = await call('replay_bundle', { file: 'smoke.json' });
if (!replay.identical) fail('replay not identical');
await call('report', { file: 'smoke.pdf', language: 'es' });
if (!existsSync(join(folder, 'smoke.pdf')) || readFileSync(join(folder, 'smoke.pdf')).subarray(0, 5).toString() !== '%PDF-') fail('no PDF');
const link = await call('open_in_stabileo');
if (!link.url.startsWith('https://stabileo.com/app/pro#code=')) fail(`link ${link.url.slice(0, 60)}`);
const viewer = (await request('resources/read', { uri: 'ui://stabileo/viewer.html' })).result.contents[0];
if (viewer.mimeType !== 'text/html;profile=mcp-app' || !viewer.text.includes('<canvas') && !viewer.text.includes('three') && viewer.text.length < 100_000) fail(`viewer not bundled: ${viewer.text.slice(0, 120)}`);
console.log(`ok: reaction ${fz} kN (certified), verify agrees, bundle replays bit for bit, PDF and link made, viewer ${Math.round(viewer.text.length / 1024)} KB; ${Date.now() - t0} ms in all; files in ${folder}`);
child.kill();
process.exit(0);
