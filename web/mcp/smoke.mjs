// A client with no dependencies that drives an installed server over stdio as an assistant's host
// would, and fails on any unexpected answer: initialize, the tool catalogue against the one the package
// publishes, build, solve, check, bundle and replay, PDF, link, viewer, an error that says what to do,
// save a .ded; behind the supervisor also a cancelled calculation, a worker that dies and comes back
// with the session, and a session closed and opened again in a new process from the .ded.
// stdout must carry JSON-RPC only; diagnostics go to stderr.
// Usage: node mcp/smoke.mjs <command> [args…]  (default: node mcp/dist/package/server.js)
import { spawn } from 'node:child_process';
import { mkdtempSync, existsSync, readFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, basename } from 'node:path';

const [cmd, ...args] = process.argv.length > 2 ? process.argv.slice(2) : ['node', new URL('./dist/package/server.js', import.meta.url).pathname];
const folder = process.env.STABILEO_MCP_DIR ?? mkdtempSync(join(tmpdir(), 'stabileo-mcp-smoke-'));
const entry = [cmd, ...args].reverse().find((a) => /\.(mjs|js)$/.test(a) || /stabileo-mcp$/.test(a)) ?? '';
const open = new Set();
const fail = (why, s) => { console.error(`FAIL: ${why}${s ? `\n--- server stderr ---\n${s.stderr().slice(-2000)}` : ''}`); for (const c of open) c.kill('SIGKILL'); process.exit(1); };

function start() {
  const child = spawn(cmd, args, { env: { ...process.env, STABILEO_MCP_DIR: folder }, stdio: ['pipe', 'pipe', 'pipe'] });
  open.add(child);
  let err = '';
  child.stderr.on('data', (d) => { err += d; });
  let buffer = '';
  const waiting = new Map();
  const notices = [];
  const s = { child, stderr: () => err, notices };
  child.stdout.on('data', (d) => {
    buffer += d;
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i); buffer = buffer.slice(i + 1);
      if (!line.trim()) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { fail(`stdout carries a line that is not JSON-RPC: ${line.slice(0, 120)}`, s); }
      if (msg.jsonrpc !== '2.0') fail(`stdout carries a message without jsonrpc 2.0: ${line.slice(0, 120)}`, s);
      try { notices.push(...(JSON.parse(msg.result?.content?.[0]?.text ?? '{}').supervisor_notices ?? [])); } catch { /* text */ }
      if (msg.id !== undefined && waiting.has(msg.id)) { waiting.get(msg.id)(msg); waiting.delete(msg.id); }
      else if (msg.id !== undefined) s.unexpected = (s.unexpected ?? 0) + 1;
    }
  });
  let seq = 0;
  s.send = (m) => child.stdin.write(`${JSON.stringify(m)}\n`);
  s.request = (method, params, ms = 120_000) => { const id = ++seq; const p = new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${method}: no answer in ${ms / 1000} s`)), ms);
    waiting.set(id, (m) => { clearTimeout(timer); resolve(m); });
  }); s.send({ jsonrpc: '2.0', id, method, params }); return { id, answer: p }; };
  s.raw = async (name, a = {}) => { const r = await s.request('tools/call', { name, arguments: a }).answer; if (r.error) fail(`${name}: protocol error ${JSON.stringify(r.error)}`, s); return r.result; };
  s.call = async (name, a = {}) => { const r = await s.raw(name, a); if (r.isError) fail(`${name}: ${r.content[0].text}`, s); return JSON.parse(r.content[0].text); };
  s.close = (ms = 20_000) => new Promise((resolve) => {
    const timer = setTimeout(() => fail(`the server did not end within ${ms / 1000} s of its input closing`, s), ms);
    child.on('exit', (code, signal) => { clearTimeout(timer); open.delete(child); resolve({ code, signal }); });
    child.stdin.end();
  });
  s.init = async () => {
    const t = Date.now();
    const init = await s.request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'stabileo-smoke', version: '0' } }).answer;
    if (init.error) fail(`initialize: ${JSON.stringify(init.error)}`, s);
    s.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    s.ready = Date.now() - t;
    return init.result;
  };
  s.supervised = () => /\[stabileo-mcp supervisor\] worker pid \d+/.test(err);
  s.workers = () => [...err.matchAll(/worker pid (\d+) \(generation (\d+)\)/g)].map((m) => ({ pid: Number(m[1]), generation: Number(m[2]) }));
  s.state = () => err.match(/state folder (.+)$/m)?.[1] ?? null;
  return s;
}
const until = async (what, test, ms, s) => { const t = Date.now(); while (!test()) { if (Date.now() - t > ms) fail(`${what} did not happen within ${ms / 1000} s`, s); await new Promise((r) => setTimeout(r, 20)); } };

const t0 = Date.now();
const a = start();
const info = await a.init();
console.log(`server ${info.serverInfo.name} ${info.serverInfo.version}, protocol ${info.protocolVersion}, ready in ${a.ready} ms`);
const tools = (await a.request('tools/list', {}).answer).result.tools;
console.log(`${tools.length} tools: ${tools.map((t) => t.name).join(', ')}`);
const offered = tools.map((t) => t.name).sort();
const pkgDir = dirname(existsSync(entry) ? realpathSync(entry) : entry);
const catalogues = [];
const toolsMd = join(pkgDir, 'docs/TOOLS.md');
if (existsSync(toolsMd)) {
  const doc = readFileSync(toolsMd, 'utf8');
  const listed = [...doc.matchAll(/^## ([a-z_]+)$/gm)].map((m) => m[1]).sort();
  if (JSON.stringify(listed) !== JSON.stringify(offered)) fail(`docs/TOOLS.md lists ${listed.length} tools, the server offers ${offered.length}: ${[...listed.filter((t) => !offered.includes(t)).map((t) => `-${t}`), ...offered.filter((t) => !listed.includes(t)).map((t) => `+${t}`)].join(' ')}`, a);
  if (!doc.startsWith(`# Stabileo MCP Local ${info.serverInfo.version}:`)) fail(`docs/TOOLS.md is the catalogue of another version: ${doc.split('\n')[0]}`, a);
  catalogues.push('docs/TOOLS.md');
}
const manifestFile = join(pkgDir, '..', 'manifest.json');
if (basename(pkgDir) === 'server' && existsSync(manifestFile)) {
  const manifest = JSON.parse(readFileSync(manifestFile, 'utf8'));
  const listed = (manifest.tools ?? []).map((t) => t.name).sort();
  if (JSON.stringify(listed) !== JSON.stringify(offered)) fail(`the extension manifest lists ${listed.length} tools, the server offers ${offered.length}`, a);
  if (manifest.version !== info.serverInfo.version) fail(`the extension manifest is of ${manifest.version}, the server says ${info.serverInfo.version}`, a);
  catalogues.push('manifest.json');
}
const res = (await a.request('resources/list', {}).answer).result.resources;
const prompts = (await a.request('prompts/list', {}).answer).result.prompts;
console.log(`${res.length} resources, ${prompts.length} prompts; catalogue checked against ${catalogues.join(' and ') || 'nothing published beside the entry point'}`);

const L = 6, q = 12;
await a.call('create_model', {
  name: 'smoke beam',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: '300 cm', y: 0, z: 0 }, { id: 3, x: L, y: 0, z: 0 }],
  elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
  materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 }], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 3, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } }],
  loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: `-${q} kN/m`, qZJ: -q, caseId: 1 } })),
});
await a.call('set_combinations', { combinations: [{ name: '1.4D', factors: { D: 1.4 } }] });
const s = await a.call('solve', { self_weight: false });
const fz = s.combinations[0].reactions_sum_kN.fz;
if (Math.abs(fz - 1.4 * q * L) > 1e-6) fail(`reaction ${fz}, expected ${1.4 * q * L}`, a);
if (s.combinations[0].verification.status !== 'certified') fail(`verification ${JSON.stringify(s.combinations[0].verification)}`, a);
const v = await a.call('verify_result', { claims: [{ quantity: 'reactions_sum', component: 'fz', combination: '1.4D', value: 1.4 * q * L }] });
if (v.checks[0].verdict !== 'agrees' || v.every_compared_value_certified !== true || v.checks[0].evidence.certificate !== 'reaction_sum') fail(`verify_result ${JSON.stringify(v.checks[0])}`, a);
await a.call('export_bundle', { file: 'smoke.json' });
const replay = await a.call('replay_bundle', { file: 'smoke.json' });
if (!replay.identical) fail('replay not identical', a);
await a.call('report', { file: 'smoke.pdf', language: 'es' });
if (!existsSync(join(folder, 'smoke.pdf')) || readFileSync(join(folder, 'smoke.pdf')).subarray(0, 5).toString() !== '%PDF-') fail('no PDF', a);
const link = await a.call('open_in_stabileo');
if (!link.url.startsWith('https://stabileo.com/app/pro#code=')) fail(`link ${link.url.slice(0, 60)}`, a);
const viewer = (await a.request('resources/read', { uri: 'ui://stabileo/viewer.html' }).answer).result.contents[0];
if (viewer.mimeType !== 'text/html;profile=mcp-app' || !viewer.text.includes('<canvas') && !viewer.text.includes('three') && viewer.text.length < 100_000) fail(`viewer not bundled: ${viewer.text.slice(0, 120)}`, a);
const wrong = await a.raw('get_model', { model: 'm99' });
if (!wrong.isError || !/m99/.test(wrong.content[0].text)) fail(`a call on a model that does not exist is not refused with its name: ${JSON.stringify(wrong).slice(0, 160)}`, a);
await a.call('export_model', { format: 'ded', file: 'smoke.ded' });
if (!existsSync(join(folder, 'smoke.ded'))) fail('no .ded written', a);
const steps = [`reaction ${fz} kN (certified)`, 'verify agrees', 'bundle replays bit for bit', 'PDF and link made', `viewer ${Math.round(viewer.text.length / 1024)} KB`, 'an error names what is wrong', '.ded saved'];

if (a.supervised()) {
  const sweep = a.request('tools/call', { name: 'parametric_sweep', arguments: { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 7, columnKind: 'solid' }, vary: { param: 'frames', values: [6, 7, 8, 9] }, analyses: ['static', 'modal'] } });
  let answered = false;
  sweep.answer.then(() => { answered = true; }, () => {});
  await new Promise((r) => setTimeout(r, 300));
  a.send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: sweep.id, reason: 'smoke' } });
  const after = await a.call('list_models');
  const told = a.notices.filter((n) => String(n.request) === String(sweep.id));
  if (Number(answered) + told.length !== 1) fail(`a cancelled calculation must have exactly one outcome: answered ${answered}, notices ${JSON.stringify(told)}`, a);
  if (!after.models.some((m) => m.name === 'smoke beam')) fail('the model was lost after a cancellation', a);
  steps.push(answered ? 'cancellation crossed the answer (answered once)' : `calculation cancelled (${told[0].outcome})`);

  const before = a.workers().length;
  process.kill(a.workers().at(-1).pid, 'SIGKILL');
  await until('a new worker after a crash', () => a.workers().length > before, 30_000, a);
  const back = await a.call('list_models');
  if (!back.models.some((m) => m.name === 'smoke beam')) fail('the session did not come back after the worker died', a);
  steps.push('worker killed and the session came back');

  const state = a.state();
  if (!state) fail('the supervisor did not name its state folder in its log', a);
  const end = await a.close();
  if (end.code !== 0) fail(`the server ended with ${JSON.stringify(end)} when its input closed`, a);
  if (existsSync(state)) fail(`the closed session left its state folder ${state}`, a);
  const ended = a.workers().map((w) => w.pid).filter((pid) => { try { process.kill(pid, 0); return true; } catch { return false; } });
  if (ended.length) fail(`workers still alive after the session closed: ${ended.join(', ')}`, a);
  steps.push('closed cleanly (exit 0, state folder removed, no worker left)');

  const b = start();
  await b.init();
  if ((await b.call('list_models')).models.length) fail('a new session started with models of the previous one', b);
  await b.call('import_model', { file: 'smoke.ded' });
  await b.call('set_combinations', { combinations: [{ name: '1.4D', factors: { D: 1.4 } }] });
  const again = await b.call('solve', { self_weight: false });
  if (Math.abs(again.combinations[0].reactions_sum_kN.fz - fz) > 1e-9) fail(`the .ded opened in a new session gives ${again.combinations[0].reactions_sum_kN.fz} kN, not ${fz}`, b);
  await b.close();
  steps.push('the .ded opens in a new session with the same reaction');
} else {
  a.child.kill();
  steps.push('not behind the supervisor: cancellation, recovery and reopening not driven');
}
console.log(`ok: ${steps.join(', ')}; ${Date.now() - t0} ms in all; files in ${folder}`);
process.exit(0);
