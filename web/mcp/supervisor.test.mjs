// The supervisor against the real server: cancellation, time limit, memory limit, a worker that
// dies, interruption during a write, the undo history across a restart, two sessions at once, and
// no partial result given as valid. Node built-ins only, so it runs the same on Linux, Windows and
// macOS: node --test mcp/supervisor.test.mjs [folder with supervisor.mjs and server.js]
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, existsSync, utimesSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dirArg = process.argv.slice(2).find((a) => !a.startsWith('-') && existsSync(join(a, 'supervisor.mjs')));
const SUPERVISOR = resolve(process.env.STABILEO_SUPERVISOR ?? (dirArg ? join(dirArg, 'supervisor.mjs') : join(here, 'supervisor.mjs')));
const WORKER = process.env.STABILEO_MCP_WORKER ?? (existsSync(join(dirname(SUPERVISOR), 'server.js')) ? join(dirname(SUPERVISOR), 'server.js') : join(here, 'dist/server.js'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

const open = [];
afterEach(() => { for (const c of open.splice(0)) { try { c.kill('SIGKILL'); } catch { /* gone */ } } });

function session(env = {}, folder = mkdtempSync(join(tmpdir(), 'stabileo-sup-files-'))) {
  const child = spawn(process.execPath, [SUPERVISOR], { env: { ...process.env, STABILEO_MCP_DIR: folder, STABILEO_MCP_WORKER: WORKER, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  open.push(child);
  const answers = new Map();
  const waiters = new Map();
  const workers = [];
  let err = '';
  let out = '';
  let seq = 0;
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', (d) => {
    out += d;
    let i;
    while ((i = out.indexOf('\n')) >= 0) {
      const line = out.slice(0, i); out = out.slice(i + 1);
      if (!line.trim()) continue;
      const m = JSON.parse(line);
      if (m.id === undefined) continue;
      answers.set(m.id, m);
      waiters.get(m.id)?.(m);
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { err += d; for (const m of d.matchAll(/worker pid (\d+)/g)) workers.push(Number(m[1])); });
  const send = (msg) => child.stdin.write(`${JSON.stringify(msg)}\n`);
  const request = (method, params) => { const id = ++seq; send({ jsonrpc: '2.0', id, method, params }); return { id, answer: new Promise((r) => { if (answers.has(id)) r(answers.get(id)); else waiters.set(id, r); }) }; };
  const call = async (name, args = {}) => { const r = await request('tools/call', { name, arguments: args }).answer; return r; };
  const ok = async (name, args = {}) => { const r = await call(name, args); if (r.error || r.result.isError) throw new Error(`${name}: ${JSON.stringify(r.error ?? r.result.content[0].text)}`); return JSON.parse(r.result.content[0].text); };
  const cancel = (id) => send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'test' } });
  const ready = (async () => {
    await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'supervisor-test', version: '0' } }).answer;
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  })();
  const close = async () => { child.stdin.end(); await new Promise((r) => (child.exitCode !== null ? r() : child.on('exit', r))); };
  return { child, folder, request, call, ok, cancel, ready, close, workers, answers, stderr: () => err };
}

const STEEL = { id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5 };
const chain = (n, name) => ({
  name,
  nodes: Array.from({ length: n + 1 }, (_, i) => ({ id: i + 1, x: i * 0.5, y: 0, z: 0 })),
  elements: Array.from({ length: n }, (_, i) => ({ id: i + 1, type: 'frame', nodeI: i + 1, nodeJ: i + 2, sectionId: 1, materialId: 1 })),
  materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
  supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: n + 1, type: 'fixed3d' }],
  loads: Array.from({ length: n }, (_, i) => ({ type: 'distributed3d', data: { elementId: i + 1, qZI: -1, qZJ: -1, caseId: 1 } })),
});
const SLOW = chain(1000, 'slow chain');
const beam = chain(4, 'kept beam');

async function longSolve(s) {
  await s.ok('create_model', SLOW);
  const r = s.request('tools/call', { name: 'solve', arguments: { self_weight: false } });
  await sleep(1500);
  assert.equal(s.answers.has(r.id), false, 'the long solve must still be running');
  return r;
}

test('a cancelled call gets no answer, the worker is replaced, and every model and its history come back', { timeout: 120_000 }, async () => {
  const s = session();
  await s.ready;
  const kept = await s.ok('create_model', beam);
  for (const fz of [-1, -2, -3]) await s.ok('edit_model', { add_nodal_loads: [{ node: 2, fz, case: 1 }] });
  const r = await longSolve(s);
  s.cancel(r.id);
  const models = await s.ok('list_models');
  assert.equal(s.answers.has(r.id), false, 'no answer to a cancelled call');
  assert.equal(s.workers.length, 2);
  assert.equal(alive(s.workers[0]), false, 'the first worker is gone');
  assert.deepEqual(models.models.map((m) => m.id), [kept.model, 'm2']);
  assert.equal(models.models.find((m) => m.id === kept.model).revisions, 3);
  for (let i = 0; i < 3; i++) await s.ok('undo', { model: kept.model });
  const solved = await s.ok('solve', { model: kept.model, self_weight: false });
  assert.equal(solved.cases[0].reactions_sum_kN.fz, 4 * 0.5 * 1);
  await s.close();
});

test('a call cancelled before it started is not sent to the new worker, and its model is not made', { timeout: 120_000 }, async () => {
  const s = session();
  await s.ready;
  const r = await longSolve(s);
  const queued = s.request('tools/call', { name: 'create_model', arguments: beam });
  s.cancel(queued.id);
  s.cancel(r.id);
  const models = await s.ok('list_models');
  assert.deepEqual(models.models.map((m) => m.name), ['slow chain']);
  assert.equal(s.answers.has(queued.id), false);
  await s.close();
});

test('a call past its time limit is answered as stopped, with no number in it, and the next call computes again', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_CALL_TIMEOUT_S: '3' });
  await s.ready;
  await s.ok('create_model', beam);
  await s.ok('create_model', SLOW);
  const r = await s.call('solve', { self_weight: false });
  assert.equal(r.result.isError, true);
  const text = r.result.content[0].text;
  assert.match(text, /solve was stopped: the call ran for more than 3 s/);
  assert.match(text, /Nothing it computed is given, and nothing it changed was kept/);
  assert.doesNotMatch(text, /reactions|kN|displacement_mm/);
  const fresh = await s.ok('solve', { model: 'm1', self_weight: false });
  assert.equal(fresh.cases[0].valid, true);
  await s.close();
});

test('a worker above the memory limit is replaced, and the call says why', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_WORKER_MAX_MB: '150' });
  await s.ready;
  await s.ok('create_model', SLOW);
  const r = await s.call('solve', { self_weight: false });
  assert.equal(r.result.isError, true);
  assert.match(r.result.content[0].text, /took \d+ MB, more than the 150 MB allowed/);
  await s.close();
});

test('a worker that dies, idle or in the middle of a call, is replaced; the running call is told, the models stay', { timeout: 120_000 }, async () => {
  const s = session();
  await s.ready;
  await s.ok('create_model', beam);
  process.kill(s.workers[0], 'SIGKILL');
  await sleep(500);
  assert.equal((await s.ok('list_models')).models.length, 1);
  const r = s.request('tools/call', { name: 'create_model', arguments: SLOW });
  await r.answer;
  const solving = s.request('tools/call', { name: 'solve', arguments: { self_weight: false } });
  await sleep(1500);
  process.kill(s.workers.at(-1), 'SIGKILL');
  const a = await solving.answer;
  assert.equal(a.result.isError, true);
  assert.match(a.result.content[0].text, /stopped unexpectedly/);
  assert.equal((await s.ok('list_models')).models.length, 2);
  assert.equal(s.workers.length, 3);
  await s.close();
});

test('a worker killed while writing a file leaves either the whole file or none, and no temporary file', { timeout: 300_000 }, async () => {
  const s = session({ STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
  await s.ready;
  await s.ok('create_model', chain(300, 'to export'));
  await s.ok('solve', { self_weight: false });
  let whole = 0, none = 0;
  for (let i = 0; i < 12; i++) {
    const file = `b${i}.json`;
    const r = s.request('tools/call', { name: 'export_bundle', arguments: { file } });
    await sleep(5 + ((i * 37) % 60));
    process.kill(s.workers.at(-1), 'SIGKILL');
    if (process.env.SUP_DEBUG) console.error(`iteration ${i}: killed ${s.workers.at(-1)}`);
    await r.answer;
    if (process.env.SUP_DEBUG) console.error(`iteration ${i}: answered`);
    const p = join(s.folder, file);
    if (existsSync(p)) { JSON.parse(readFileSync(p, 'utf8')); whole++; } else none++;
    await s.ok('list_models');
  }
  assert.equal(whole + none, 12);
  const dead = s.workers.at(-1);
  mkdirSync(join(s.folder, 'sub'), { recursive: true });
  writeFileSync(join(s.folder, `.half.json.${dead}.abcdef.tmp`), 'x');
  writeFileSync(join(s.folder, 'sub', `.half.pdf.${dead}.abcdef.tmp`), 'x');
  writeFileSync(join(s.folder, `.other.json.${process.pid}.abcdef.tmp`), 'another live process is writing this');
  const before = s.workers.length;
  process.kill(dead, 'SIGKILL');
  while (s.workers.length === before) await sleep(50);
  await s.ok('list_models');
  assert.deepEqual([...readdirSync(s.folder), ...readdirSync(join(s.folder, 'sub'))].filter((f) => f.endsWith('.tmp')), [`.other.json.${process.pid}.abcdef.tmp`]);
  rmSync(join(s.folder, `.other.json.${process.pid}.abcdef.tmp`));
  assert.deepEqual(readdirSync(s.folder).filter((f) => f.endsWith('.tmp')), []);
  await s.close();
});

test('two sessions at once: each keeps its own models, a cancellation in one leaves the other alone, and one file name is taken once', { timeout: 180_000 }, async () => {
  const folder = mkdtempSync(join(tmpdir(), 'stabileo-sup-shared-'));
  const a = session({}, folder);
  const b = session({}, folder);
  await Promise.all([a.ready, b.ready]);
  await a.ok('create_model', beam);
  await b.ok('create_model', chain(6, 'other beam'));
  const r = await longSolve(a);
  const inB = b.ok('solve', { self_weight: false });
  a.cancel(r.id);
  const solvedB = await inB;
  assert.equal(solvedB.cases[0].reactions_sum_kN.fz, 3);
  assert.deepEqual((await a.ok('list_models')).models.map((m) => m.name), ['kept beam', 'slow chain']);
  assert.deepEqual((await b.ok('list_models')).models.map((m) => m.name), ['other beam']);
  const [ea, eb] = await Promise.all([a.call('export_model', { model: 'm1', format: 'ded', file: 'same.ded' }), b.call('export_model', { format: 'ded', file: 'same.ded' })]);
  assert.equal([ea, eb].filter((x) => !x.result.isError).length, 1);
  assert.match([ea, eb].find((x) => x.result.isError).result.content[0].text, /already exists/);
  await Promise.all([a.close(), b.close()]);
  rmSync(folder, { recursive: true, force: true });
});

test('the supervisor leaves nothing behind: its worker ends with it, and a state folder of a dead supervisor is removed by the next', { timeout: 60_000 }, async () => {
  const s = session();
  await s.ready;
  await s.ok('create_model', beam);
  const worker = s.workers[0];
  s.child.kill('SIGKILL');
  await sleep(2000);
  assert.equal(alive(worker), false, 'the worker ends when the supervisor is gone');
  const stale = mkdtempSync(join(tmpdir(), 'stabileo-mcp-state-'));
  writeFileSync(join(stale, 'owner'), '999999');
  utimesSync(stale, new Date(Date.now() - 3_600_000), new Date(Date.now() - 3_600_000));
  const next = session();
  await next.ready;
  assert.equal(existsSync(stale), false);
  await next.close();
});

test('a worker that keeps dying is started again after a growing pause, and the calls made meanwhile are answered', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_CRASHES_PER_MINUTE: '2' });
  await s.ready;
  await s.ok('create_model', beam);
  for (let i = 0; i < 4; i++) {
    const before = s.workers.length;
    process.kill(s.workers.at(-1), 'SIGKILL');
    while (s.workers.length === before) await sleep(50);
  }
  assert.match(s.stderr(), /stopped 3 times in a minute: the next one starts in 1 s/);
  assert.match(s.stderr(), /stopped 4 times in a minute: the next one starts in 2 s/);
  assert.equal((await s.ok('list_models')).models.length, 1);
  await s.close();
});
