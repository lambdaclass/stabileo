// The supervisor against the real server: cancellation, time limit, memory limit, a worker that
// dies, interruption during a write, the undo history across a restart, two sessions at once, and
// no partial result given as valid. Node built-ins only, so it runs the same on Linux, Windows and
// macOS: node --test mcp/supervisor.test.mjs [folder with supervisor.mjs and server.js]
import { test, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, existsSync, utimesSync, mkdirSync, writeFileSync, statSync, cpSync, symlinkSync, lstatSync, renameSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const dirArg = process.argv.slice(2).find((a) => !a.startsWith('-') && existsSync(join(a, 'supervisor.mjs')));
const SUPERVISOR = resolve(process.env.STABILEO_SUPERVISOR ?? (dirArg ? join(dirArg, 'supervisor.mjs') : join(here, 'supervisor.mjs')));
const WORKER = process.env.STABILEO_MCP_WORKER ?? (existsSync(join(dirname(SUPERVISOR), 'server.js')) ? join(dirname(SUPERVISOR), 'server.js') : join(here, 'dist/server.js'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (ready, ms = 15_000) => {
  const t0 = Date.now();
  for (;;) {
    try { if (ready()) return; } catch { /* not there yet, or half written */ }
    if (Date.now() - t0 > ms) throw new Error(`waited ${ms} ms for ${ready}`);
    await sleep(10);
  }
};
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };

// Every folder these tests make, the supervisors' state folders included, is inside TEMP, made for this run
// alone; the only folder the run removes is TEMP itself.
const TEMP = mkdtempSync(join(tmpdir(), 'stabileo-sup-temp-'));
const TEMP_ENV = { TMPDIR: TEMP, TMP: TEMP, TEMP };
process.on('exit', () => rmSync(TEMP, { recursive: true, force: true }));
const scratch = (name) => mkdtempSync(join(TEMP, `${name}-`));

const open = [];
afterEach(() => { for (const c of open.splice(0)) { try { c.kill('SIGKILL'); } catch { /* gone */ } } });

function session(env = {}, folder = scratch('files')) {
  const child = spawn(process.execPath, [SUPERVISOR], { env: { ...process.env, ...TEMP_ENV, STABILEO_MCP_DIR: folder, STABILEO_MCP_WORKER: WORKER, ...env }, stdio: ['pipe', 'pipe', 'pipe'] });
  open.push(child);
  const answers = new Map();
  const counts = new Map();
  const notices = [];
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
      counts.set(m.id, (counts.get(m.id) ?? 0) + 1);
      try { notices.push(...(JSON.parse(m.result?.content?.[0]?.text ?? '{}').supervisor_notices ?? [])); } catch { /* not JSON */ }
      answers.set(m.id, m);
      waiters.get(m.id)?.(m);
    }
  });
  child.stderr.setEncoding('utf8');
  child.stderr.on('data', (d) => { err += d; for (const m of d.matchAll(/worker pid (\d+)/g)) workers.push(Number(m[1])); });
  child.stdin.on('error', () => { /* the supervisor is gone: the answers below say so */ });
  child.on('exit', (code, signal) => { for (const [id, w] of waiters) if (!answers.has(id)) { const m = { id, error: { message: `the supervisor exited (${signal ?? code}) before answering` } }; answers.set(id, m); w(m); } });
  const send = (msg) => { if (child.stdin.writable) child.stdin.write(`${JSON.stringify(msg)}\n`); };
  const request = (method, params) => { const id = ++seq; send({ jsonrpc: '2.0', id, method, params }); return { id, answer: new Promise((r) => { if (answers.has(id)) r(answers.get(id)); else waiters.set(id, r); }) }; };
  const call = async (name, args = {}) => { const r = await request('tools/call', { name, arguments: args }).answer; return r; };
  const ok = async (name, args = {}) => { const r = await call(name, args); if (r.error || r.result.isError) throw new Error(`${name}: ${JSON.stringify(r.error ?? r.result.content[0].text)}`); return JSON.parse(r.result.content[0].text); };
  const cancel = (id) => send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, reason: 'test' } });
  const ready = (async () => {
    await request('initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'supervisor-test', version: '0' } }).answer;
    send({ jsonrpc: '2.0', method: 'notifications/initialized' });
  })();
  const close = async () => { child.stdin.end(); await new Promise((r) => (child.exitCode !== null ? r() : child.on('exit', r))); };
  return { child, folder, request, call, ok, cancel, ready, close, workers, answers, counts, notices, stderr: () => err };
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

const MEDIUM = { kind: 'shed', params: { spanM: 20, bayM: 6, frames: 6, clearHeightM: 7, columnKind: 'solid' }, vary: { param: 'frames', values: [6, 7, 8, 9] }, analyses: ['static', 'modal'] };
const stateOf = (s) => s.stderr().match(/state folder (.+)/)?.[1]?.trim();

test('modifications queued behind a running calculation and cancelled never run, and the calculation finishes normally', { timeout: 180_000 }, async () => {
  const s = session();
  await s.ready;
  const kept = await s.ok('create_model', beam);
  await s.ok('edit_model', { add_nodal_loads: [{ node: 2, fz: -1, case: 1 }] });
  const before = (await s.ok('list_models')).models;
  const sweep = s.request('tools/call', { name: 'parametric_sweep', arguments: MEDIUM });
  await sleep(300);
  const queued = [
    s.request('tools/call', { name: 'create_model', arguments: chain(4, 'never made') }),
    s.request('tools/call', { name: 'edit_model', arguments: { model: kept.model, add_nodal_loads: [{ node: 3, fz: -99, case: 1 }] } }),
    s.request('tools/call', { name: 'delete_model', arguments: { model: kept.model } }),
    s.request('tools/call', { name: 'export_bundle', arguments: { model: kept.model, file: 'never.json' } }),
  ];
  for (const q of queued) s.cancel(q.id);
  const done = await sweep.answer;
  assert.equal(done.result.isError, undefined, 'the calculation finished normally');
  assert.ok(JSON.parse(done.result.content[0].text).rows.length >= 4);
  await sleep(300);
  for (const q of queued) assert.equal(s.answers.has(q.id), false, 'a cancelled call gets no answer');
  const after = (await s.ok('list_models')).models;
  assert.deepEqual(after.map((m) => [m.id, m.name, m.revisions]), before.map((m) => [m.id, m.name, m.revisions]));
  assert.equal(existsSync(join(s.folder, 'never.json')), false);
  assert.equal(s.workers.length, 1, 'no restart: the queue was the supervisor\'s');
  await s.ok('undo', { model: kept.model });
  assert.match((await s.call('undo', { model: kept.model })).result.content[0].text, /no change to undo/);
  const solved = await s.ok('solve', { model: kept.model, self_weight: false });
  assert.equal(solved.cases[0].reactions_sum_kN.fz, 2);
  await s.close();
});

const CONFIRMED = /finished and was confirmed before it was stopped .*: its changes to the session's models are kept/;
const NOT_CONFIRMED = /was stopped before it was confirmed: .* its changes to the models were not kept/;

test('a response that crosses a cancellation, a time limit or a crash leaves the models as the answer says', { timeout: 240_000 }, async () => {
  const outcome = async (s, id) => {
    let listed = null;
    for (let tries = 0; !listed && tries < 20; tries++) {
      const r = await s.call('list_models');
      if (!r.error && !r.result.isError) listed = JSON.parse(r.result.content[0].text);
    }
    assert.ok(listed, 'list_models answered within 20 tries');
    const names = listed.models.map((m) => m.name);
    const a = s.answers.get(id);
    const notice = (listed.supervisor_notices ?? []).find((n) => String(n.request) === String(id));
    return { a, names, notice };
  };
  const tally = { answered: 0, silent: 0, stopped: 0, keptLost: 0 };
  // The interruptions are spread from at once to half again the time the same call takes untouched on this
  // machine: fixed delays let every interruption win on a slow runner, and then nothing crossed.
  const lasts = async (s, n) => { let most = 0; for (let k = 0; k < 2; k++) { const t0 = Date.now(); await s.ok('create_model', chain(n, `timing ${n} ${k}`)); most = Math.max(most, Date.now() - t0); } return most; };
  const seed = Number(process.env.STABILEO_SUP_SEED) || (Date.now() % 2 ** 31);
  let state = seed;
  const random = () => { state = (state * 1103515245 + 12345) % 2 ** 31; return state / 2 ** 31; };
  const spread = (i, ms) => Math.round((i * 1.5 * ms) / 7 + random() * 0.1 * ms);
  const c = session({ STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
  await c.ready;
  const cancelMs = await lasts(c, 60);
  for (let i = 0; i < 8; i++) {
    const r = c.request('tools/call', { name: 'create_model', arguments: chain(60, `cancel ${i}`) });
    await sleep(spread(i, cancelMs));
    c.cancel(r.id);
    const { a, names, notice } = await outcome(c, r.id);
    if (a) { tally.answered++; assert.equal(names.includes(`cancel ${i}`), !a.result.isError); }
    else {
      tally.silent++;
      assert.ok(notice, 'a cancelled call is accounted for in the next answer');
      assert.equal(names.includes(`cancel ${i}`), notice.outcome === 'confirmed_before_cancellation', `${notice.outcome}: the model is there exactly when the notice says the call was confirmed`);
    }
  }
  await c.close();
  const t = session({ STABILEO_MCP_CALL_TIMEOUT_S: '0.2', STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
  await t.ready;
  for (let i = 0; i < 8; i++) {
    const r = t.request('tools/call', { name: 'create_model', arguments: chain(5 + i * 60, `timed ${i}`) });
    const { a, names } = await outcome(t, r.id);
    const text = a.result.content[0].text;
    if (!a.result.isError) { tally.answered++; assert.ok(names.includes(`timed ${i}`)); }
    else if (CONFIRMED.test(text)) { tally.keptLost++; assert.ok(names.includes(`timed ${i}`), text); }
    else { tally.stopped++; assert.match(text, NOT_CONFIRMED); assert.equal(names.includes(`timed ${i}`), false, text); }
  }
  await t.close();
  const k = session({ STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
  await k.ready;
  const crashMs = await lasts(k, 100);
  for (let i = 0; i < 8; i++) {
    const r = k.request('tools/call', { name: 'create_model', arguments: chain(100, `crash ${i}`) });
    await sleep(spread(i, crashMs));
    const before = k.workers.length;
    process.kill(k.workers.at(-1), 'SIGKILL');
    while (k.workers.length === before) await sleep(20);
    const { a, names } = await outcome(k, r.id);
    const text = a.result.content[0].text;
    if (!a.result.isError) { tally.answered++; assert.ok(names.includes(`crash ${i}`)); }
    else if (CONFIRMED.test(text)) { tally.keptLost++; assert.ok(names.includes(`crash ${i}`), text); }
    else { tally.stopped++; assert.match(text, NOT_CONFIRMED); assert.equal(names.includes(`crash ${i}`), false, text); }
  }
  await k.close();
  console.log(`crossings: ${JSON.stringify(tally)} (an untouched call took ${cancelMs} ms and ${crashMs} ms; seed ${seed}, repeat with STABILEO_SUP_SEED=${seed})`);
  assert.ok(tally.silent + tally.stopped > 0, 'some interruptions won');
  assert.ok(tally.answered + tally.keptLost > 0, 'some answers won');
});

test('a call past its time limit is answered as stopped, with no number in it, and the next call computes again', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_CALL_TIMEOUT_S: '3' });
  await s.ready;
  await s.ok('create_model', beam);
  const made = await s.call('create_model', SLOW);
  const r = made.result.isError ? made : await s.call('solve', { self_weight: false });
  assert.equal(r.result.isError, true);
  const text = r.result.content[0].text;
  assert.match(text, /solve was stopped before it was confirmed: the call ran for more than 3 s/);
  assert.match(text, /Nothing it computed is given and its changes to the models were not kept/);
  assert.doesNotMatch(text, /reactions|kN|displacement_mm/);
  const fresh = await s.ok('solve', { model: 'm1', self_weight: false });
  assert.equal(fresh.cases[0].valid, true);
  await s.close();
});

test('a worker above the memory limit is replaced, and the call says why', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_WORKER_MAX_MB: '150' });
  await s.ready;
  const made = await s.call('create_model', SLOW);
  const r = made.result.isError ? made : await s.call('solve', { self_weight: false });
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
  const temps = join(stateOf(s), 'temporaries');
  mkdirSync(join(s.folder, 'sub'), { recursive: true });
  mkdirSync(temps, { recursive: true });
  const recorded = join(s.folder, 'sub', `.half.pdf.${dead}.abcdef.tmp`);
  writeFileSync(recorded, 'x');
  const rs = statSync(recorded, { bigint: true });
  writeFileSync(join(temps, `${dead}-abcdef.json`), JSON.stringify({ pid: dead, path: recorded, ino: String(rs.ino), dev: String(rs.dev), birth: String(rs.birthtimeNs) }));
  const unproven = `.half.json.${dead}.123456.tmp`;
  writeFileSync(join(s.folder, unproven), 'not written down by the worker: nothing proves this session made it');
  const other = `.other.json.${process.pid}.abcdef.tmp`;
  writeFileSync(join(s.folder, other), 'another live process is writing this');
  const outside = join(scratch('outside'), `.outside.json.${dead}.abcdef.tmp`);
  writeFileSync(outside, 'outside the folder');
  const os2 = statSync(outside, { bigint: true });
  writeFileSync(join(temps, `${dead}-fedcba.json`), JSON.stringify({ pid: dead, path: outside, ino: String(os2.ino), dev: String(os2.dev), birth: String(os2.birthtimeNs) }));
  const before = s.workers.length;
  process.kill(dead, 'SIGKILL');
  while (s.workers.length === before) await sleep(50);
  await s.ok('list_models');
  assert.equal(existsSync(recorded), false, 'the temporary the dead worker wrote down is removed');
  assert.deepEqual(readdirSync(s.folder).filter((f) => f.endsWith('.tmp')).sort(), [unproven, other].sort());
  assert.equal(existsSync(outside), true, 'a recorded path outside the folder is never removed');
  rmSync(outside);
  await s.close();
});

test('two sessions at once: each keeps its own models, a cancellation in one leaves the other alone, and one file name is taken once', { timeout: 180_000 }, async () => {
  const folder = scratch('shared');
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

const stateIn = (s) => s.stderr().match(/state folder (.+)$/m)[1];
const tree = (p) => { const out = {}; const walk = (d, rel) => { for (const f of readdirSync(d).sort()) { const full = join(d, f); const r = rel ? `${rel}/${f}` : f; const st = lstatSync(full); if (st.isSymbolicLink()) out[r] = 'link'; else if (st.isDirectory()) walk(full, r); else out[r] = readFileSync(full, 'utf8'); } }; walk(p, ''); return out; };

test('the tests work in a temporary folder of their own: every supervisor they start keeps its state inside it', { timeout: 30_000 }, async () => {
  const s = session();
  await s.ready;
  assert.ok(stateIn(s).startsWith(join(TEMP, 'stabileo-mcp-state-')), stateIn(s));
  assert.ok(s.folder.startsWith(TEMP));
  await s.close();
});

test('a supervisor that is killed leaves its state folder as it is, and its worker ends with it', { timeout: 60_000 }, async () => {
  const s = session();
  await s.ready;
  await s.ok('create_model', beam);
  const worker = s.workers[0];
  const state = stateIn(s);
  s.child.kill('SIGKILL');
  await sleep(2000);
  assert.equal(alive(worker), false, 'the worker ends when the supervisor is gone');
  assert.ok(existsSync(join(state, 'session.json')), 'what the session confirmed stays on disk, for no one: nothing adopts it');
});

test('an engine nobody reads any more ends, instead of failing to say so for ever', { timeout: 60_000 }, async () => {
  const child = spawn(process.execPath, [WORKER], { env: { ...process.env, ...TEMP_ENV, STABILEO_MCP_DIR: scratch('files') }, stdio: ['pipe', 'pipe', 'pipe'] });
  open.push(child);
  child.stdin.on('error', () => { /* it ended */ });
  const send = (id, method, params) => child.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', id, method, params })}\n`);
  send(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'gone', version: '0' } });
  await new Promise((r) => child.stdout.once('data', r));
  child.stdout.destroy();
  child.stderr.destroy();
  for (let id = 2; id < 7; id++) { send(id, 'tools/call', { name: 'list_models', arguments: {} }); await sleep(100); }
  assert.deepEqual(await allEnded([child.pid], 10_000), [], 'it ends on its own');
});

test('a client that closes the diagnostics alone keeps its session', { timeout: 60_000 }, async () => {
  const s = session();
  await s.ready;
  const { model } = await s.ok('create_model', beam);
  const first = s.workers.at(-1);
  s.child.stderr.destroy();
  process.kill(first, 'SIGKILL');
  await s.call('list_models');
  assert.deepEqual((await s.ok('list_models')).models.map((m) => m.id), [model], 'the worker is replaced, which the supervisor writes there, and the model is back');
  await s.close();
});

test('a session that starts removes nothing that was there before it, and one that ends removes only its own state folder', { timeout: 120_000 }, async () => {
  const dead = session();
  await dead.ready;
  await dead.ok('create_model', beam);
  const orphan = stateIn(dead);
  dead.child.kill('SIGKILL');
  await sleep(1500);
  const user = scratch('user');
  writeFileSync(join(user, 'owner'), '999999');
  writeFileSync(join(user, 'project.ded'), 'kept');
  const before = {
    orphan,
    beta4: join(TEMP, 'stabileo-mcp-state-Beta04'),
    copy: join(TEMP, 'stabileo-mcp-state-Copy01'),
    text: join(TEMP, 'stabileo-mcp-state-Text01'),
    pid: join(TEMP, 'stabileo-mcp-state-Pid001'),
    none: join(TEMP, 'stabileo-mcp-state-notes'),
    user,
  };
  cpSync(orphan, before.copy, { recursive: true });
  mkdirSync(before.beta4); writeFileSync(join(before.beta4, 'owner'), '999999'); writeFileSync(join(before.beta4, 'session.json'), '{}');
  mkdirSync(before.text); writeFileSync(join(before.text, 'owner'), 'someone'); writeFileSync(join(before.text, 'notes.txt'), 'kept');
  mkdirSync(before.pid); writeFileSync(join(before.pid, 'owner'), JSON.stringify({ format: 'stabileo-mcp-supervisor/1', pid: 999999, ino: '1', dev: '1' })); writeFileSync(join(before.pid, 'sheet.csv'), 'kept');
  mkdirSync(before.none); writeFileSync(join(before.none, 'notes.txt'), 'kept');
  const link = join(TEMP, 'stabileo-mcp-state-Link01');
  if (process.platform !== 'win32') symlinkSync(user, link);
  const old = new Date(Date.now() - 3_600_000);
  for (const p of Object.values(before)) utimesSync(p, old, old);
  const snapshot = Object.fromEntries(Object.entries(before).map(([k, p]) => [k, tree(p)]));

  const a = session();
  const b = session();
  await Promise.all([a.ready, b.ready]);
  await a.ok('create_model', chain(4, 'in a'));
  await b.ok('create_model', chain(5, 'in b'));
  const [stateA, stateB] = [stateIn(a), stateIn(b)];
  for (const [what, p] of Object.entries(before)) assert.deepEqual(tree(p), snapshot[what], `${what}: untouched by the sessions that started`);
  if (process.platform !== 'win32') assert.equal(lstatSync(link).isSymbolicLink(), true);

  const exported = await a.ok('export_model', { format: 'ded', file: 'kept.ded' });
  const exportedText = readFileSync(exported.path ?? join(a.folder, 'kept.ded'), 'utf8');
  await a.close();
  assert.equal(existsSync(stateA), false, 'the session that ended removed its own state folder');
  assert.equal(readFileSync(join(a.folder, 'kept.ded'), 'utf8'), exportedText, 'a file it exported stays');
  assert.ok(existsSync(join(stateB, 'session.json')), 'the other session\'s state folder is kept');
  assert.deepEqual((await b.ok('list_models')).models.map((m) => m.name), ['in b'], 'and the other session goes on');
  for (const [what, p] of Object.entries(before)) assert.deepEqual(tree(p), snapshot[what], `${what}: untouched by the session that ended`);
  await b.close();
  assert.equal(existsSync(stateB), false);
  for (const [what, p] of Object.entries(before)) assert.deepEqual(tree(p), snapshot[what], `${what}: untouched after both ended`);
  assert.equal(readFileSync(join(user, 'project.ded'), 'utf8'), 'kept');
});

test('at its end a session leaves its state folder as it is when the folder at that path cannot be proved to be the one it made', { timeout: 120_000 }, async () => {
  const cases = {
    moved: (state) => { renameSync(state, `${state}-moved`); mkdirSync(state); writeFileSync(join(state, 'notes.txt'), 'another folder now at this path'); },
    'owner record incomplete': (state) => writeFileSync(join(state, 'owner'), JSON.stringify({ format: 'stabileo-mcp-supervisor/1' })),
    'owner record gone': (state) => rmSync(join(state, 'owner')),
    'owner record of another folder': (state) => { const o = JSON.parse(readFileSync(join(state, 'owner'), 'utf8')); writeFileSync(join(state, 'owner'), JSON.stringify({ ...o, ino: '1' })); },
  };
  for (const [what, change] of Object.entries(cases)) {
    const s = session();
    await s.ready;
    await s.ok('create_model', beam);
    const state = stateIn(s);
    change(state);
    const left = tree(state);
    await s.close();
    assert.equal(existsSync(state), true, `${what}: left in place`);
    assert.deepEqual(tree(state), left, `${what}: nothing in it removed`);
    assert.match(s.stderr(), new RegExp(`the state folder .* is left as it is: `), what);
    if (what === 'moved') assert.ok(existsSync(join(`${state}-moved`, 'session.json')), 'the moved folder is not looked for');
  }
});

test('at its end a session removes its own state folder without following a link inside it, nor removing a file a record names unless it is the temporary it made', { timeout: 60_000 }, async () => {
  const s = session();
  await s.ready;
  await s.ok('create_model', beam);
  const exported = await s.ok('export_model', { format: 'ded', file: 'mine.ded' });
  const mine = exported.path ?? join(s.folder, 'mine.ded');
  const mineText = readFileSync(mine, 'utf8');
  const state = stateIn(s);
  const worker = s.workers.at(-1);
  const user = scratch('user');
  writeFileSync(join(user, 'project.ded'), 'kept');
  if (process.platform !== 'win32') symlinkSync(user, join(state, 'linked'));
  mkdirSync(join(state, 'temporaries'), { recursive: true });
  const ms = statSync(mine, { bigint: true });
  writeFileSync(join(state, 'temporaries', `${worker}-export.json`), JSON.stringify({ pid: worker, path: mine, ino: String(ms.ino), dev: String(ms.dev), birth: String(ms.birthtimeNs) }));
  const look = join(s.folder, `.mine.ded.${worker}.abcdef.tmp`);
  writeFileSync(look, 'named like a temporary of the worker, but not the file it made');
  writeFileSync(join(state, 'temporaries', `${worker}-look.json`), JSON.stringify({ pid: worker, path: look, ino: '1', dev: String(ms.dev), birth: String(ms.birthtimeNs) }));
  await s.close();
  assert.equal(existsSync(state), false);
  assert.equal(readFileSync(mine, 'utf8'), mineText, 'an exported file a record names is not a temporary');
  assert.equal(existsSync(look), true, 'a file with a temporary\'s name but another identity is kept');
  assert.equal(readFileSync(join(user, 'project.ded'), 'utf8'), 'kept', 'a link in the state folder is removed, not followed');
});

test('a supervisor asked to stop (SIGTERM) ends like a closed session: its worker first, then its own state folder', { timeout: 60_000, skip: process.platform === 'win32' ? 'on Windows a signal ends a process without running its handler' : false }, async () => {
  const s = session();
  await s.ready;
  await s.ok('create_model', beam);
  const state = stateIn(s);
  const worker = s.workers.at(-1);
  s.child.kill('SIGTERM');
  await new Promise((r) => (s.child.exitCode !== null ? r() : s.child.on('exit', r)));
  assert.equal(alive(worker), false);
  assert.equal(existsSync(state), false);
  assert.equal(existsSync(s.folder), true);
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

test('a session whose saved state is damaged comes back with every model it can, and says what needs attention', { timeout: 120_000 }, async () => {
  const s = session({ STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
  await s.ready;
  await s.ok('create_model', chain(4, 'first'));
  await s.ok('create_model', chain(5, 'second'));
  await s.ok('create_model', chain(6, 'third'));
  const dir = stateOf(s);
  const session1 = JSON.parse(readFileSync(join(dir, 'session.json'), 'utf8'));
  writeFileSync(join(dir, session1.files.m2), '{ not json');
  const kill = async () => { const before = s.workers.length; process.kill(s.workers.at(-1), 'SIGKILL'); while (s.workers.length === before) await sleep(20); };
  await kill();
  const first = await s.ok('list_models');
  assert.deepEqual(first.models.map((m) => m.name), ['first', 'third']);
  assert.deepEqual(first.session_recovered.restored.map((m) => m.id), ['m1', 'm3']);
  assert.match(first.session_recovered.attention.join(' '), /Model m2: its confirmed file .* is damaged and was set aside/);
  assert.ok(readdirSync(dir).some((f) => f.startsWith('damaged-model-m2')));
  assert.equal((await s.ok('list_models')).session_recovered, undefined, 'said once');
  rmSync(join(dir, 'session.json'));
  writeFileSync(join(dir, '.session.json.99999.tmp'), '{"half":');
  await kill();
  const second = await s.ok('list_models');
  assert.deepEqual(second.models.map((m) => m.name), ['first', 'third']);
  assert.match(second.session_recovered.attention.join(' '), /session\.json\) was missing.*backup copy.*was used/);
  assert.match(second.session_recovered.attention.join(' '), /unfinished write of the session state/);
  writeFileSync(join(dir, 'session.json'), 'garbage');
  await kill();
  const third = await s.ok('list_models');
  assert.deepEqual(third.models.map((m) => m.name), ['first', 'third']);
  assert.match(third.session_recovered.attention.join(' '), /was damaged and was set aside as damaged-session\.json.*backup copy/);
  await s.close();
});

const TEST_WORKER = join(here, 'supervisor-test-worker.mjs');
const STUBBORN_SKIP = process.platform === 'win32' ? 'on Windows any signal ends a process, so one that ignores it cannot be emulated' : false;
const fake = (env) => session({ STABILEO_MCP_WORKER: TEST_WORKER, STABILEO_MCP_STOP_SIGNAL: 'SIGTERM', ...env });
const texts = (r) => r.error ? r.error.message : r.result.content[0].text;
const noticesOf = (r) => { try { return JSON.parse(r.result.content[0].text).supervisor_notices ?? []; } catch { return []; } };

test('a worker that ends late keeps the session blocked until it has ended; only then does the next one start', { timeout: 60_000, skip: STUBBORN_SKIP }, async () => {
  const s = fake({ TEST_WORKER_ON_STOP: 'late:2500', STABILEO_MCP_EXIT_WAIT_MS: '700' });
  await s.ready;
  const first = s.workers[0];
  const hang = s.request('tools/call', { name: 'hang', arguments: {} });
  await sleep(200);
  s.cancel(hang.id);
  await sleep(1200);
  assert.match(s.stderr(), /did not end within 0.7 s: the session needs recovery/);
  const refused = await s.call('ping');
  assert.equal(refused.result.isError, true);
  assert.match(texts(refused), /The session needs recovery: the previous engine process \(\d+\) did not end/);
  const list = await s.request('tools/list', {}).answer;
  assert.match(list.error.message, /needs recovery/);
  assert.equal(s.workers.length, 1, 'no second worker while the first may still change the session');
  assert.equal(readFileSync(join(stateOf(s), 'generation'), 'utf8'), 'stopping-1');
  while (s.workers.length === 1) await sleep(100);
  assert.equal(alive(first), false, 'the next generation started after the first had ended');
  const pong = await s.ok('ping');
  assert.notEqual(pong.pid, first);
  assert.equal(readFileSync(join(stateOf(s), 'generation'), 'utf8'), '2');
  await s.close();
});

test('a worker that never confirms its end never shares the session: every call is told the session needs recovery', { timeout: 60_000, skip: STUBBORN_SKIP }, async () => {
  const s = fake({ TEST_WORKER_ON_STOP: 'never', STABILEO_MCP_EXIT_WAIT_MS: '500', STABILEO_MCP_CALL_TIMEOUT_S: '1' });
  await s.ready;
  const first = s.workers[0];
  const stopped = await s.call('hang');
  assert.match(texts(stopped), /was stopped: the call ran for more than 1 s .*needs recovery/s);
  for (let i = 0; i < 3; i++) { await sleep(500); assert.match(texts(await s.call('ping')), /needs recovery/); }
  assert.equal(s.workers.length, 1);
  assert.equal(alive(first), true);
  await s.close();
  await sleep(300);
  assert.equal(alive(first), false, 'the supervisor ends it when the session closes');
});

test('what a stopped or cancelled call did is told, never undone and never denied', { timeout: 60_000 }, async () => {
  const s = fake({ STABILEO_MCP_CALL_TIMEOUT_S: '1' });
  await s.ready;
  const confirmed = s.request('tools/call', { name: 'confirm_then_hang', arguments: { file: 'confirmed.txt' } });
  await until(() => JSON.parse(readFileSync(join(stateOf(s), 'session.json'), 'utf8')).done === confirmed.id);
  s.cancel(confirmed.id);
  const after = await s.call('ping');
  const n1 = noticesOf(after);
  assert.equal(n1.length, 1);
  assert.equal(n1[0].request, confirmed.id);
  assert.equal(n1[0].outcome, 'confirmed_before_cancellation');
  assert.deepEqual(n1[0].files_created, [join(s.folder, 'confirmed.txt')]);
  assert.equal(readFileSync(join(s.folder, 'confirmed.txt'), 'utf8'), 'written and confirmed', 'a confirmed file is not removed');

  const published = await s.call('publish_then_hang', { file: 'published.txt' });
  assert.match(texts(published), /was stopped before it was confirmed: the call ran for more than 1 s.*It had already written files, which stay as it left them: files it created: .*published\.txt/s);
  assert.ok(existsSync(join(s.folder, 'published.txt')));

  const replaced = s.request('tools/call', { name: 'publish_then_hang', arguments: { file: 'other.txt' } });
  await until(() => existsSync(join(s.folder, 'other.txt')));
  rmSync(join(s.folder, 'other.txt'));
  writeFileSync(join(s.folder, 'other.txt'), 'written by someone else meanwhile');
  s.cancel(replaced.id);
  const n2 = noticesOf(await s.call('ping'));
  assert.equal(n2[0].outcome, 'cancelled_without_effects', 'a file that is no longer the one the call wrote is not counted as its effect');
  assert.equal(readFileSync(join(s.folder, 'other.txt'), 'utf8'), 'written by someone else meanwhile');

  writeFileSync(join(s.folder, 'previous.txt'), 'the previous content');
  const overwritten = await s.call('publish_then_hang', { file: 'previous.txt', replace: true });
  assert.match(texts(overwritten), /It had already written files, which stay as it left them: files it replaced \(their previous content is not restored\): .*previous\.txt/s);
  assert.equal(readFileSync(join(s.folder, 'previous.txt'), 'utf8'), 'written by the call');

  writeFileSync(join(s.folder, 'previous.txt'), 'the previous content');
  const replacing = s.request('tools/call', { name: 'publish_then_hang', arguments: { file: 'previous.txt', replace: true } });
  await until(() => readFileSync(join(s.folder, 'previous.txt'), 'utf8') === 'written by the call');
  s.cancel(replacing.id);
  const n4 = noticesOf(await s.call('ping'));
  assert.equal(n4[0].outcome, 'cancelled_incomplete');
  assert.match(n4[0].detail, /a file it replaced keeps the new content; the previous one is not restored/);
  assert.deepEqual(n4[0].files_replaced, [join(s.folder, 'previous.txt')]);

  const unprovable = await s.call('publish_then_hang', { file: 'unprovable.txt', birth: '0' });
  assert.match(texts(unprovable), /files it was writing, which may now hold what it wrote .*unprovable\.txt/s);
  assert.doesNotMatch(texts(unprovable), /It wrote no file/);

  const running = s.request('tools/call', { name: 'hang', arguments: {} });
  const queued = s.request('tools/call', { name: 'ping', arguments: {} });
  await sleep(100);
  s.cancel(queued.id);
  const end = await running.answer;
  assert.match(texts(end), /It wrote no file/);
  const n3 = noticesOf(await s.call('ping'));
  assert.deepEqual(n3.map((n) => [n.request, n.outcome]), [[queued.id, 'cancelled_without_effects']]);
  await s.close();
});

test('a temporary is removed only while it is still the file the worker made', { timeout: 60_000 }, async () => {
  const s = fake({});
  await s.ready;
  const kept = await s.ok('temp_then_hang', { file: 'kept.txt' });
  const gone = await s.ok('temp_then_hang', { file: 'gone.txt' });
  rmSync(kept.temporary);
  writeFileSync(kept.temporary, 'another program put a file at this path');
  const hang = s.request('tools/call', { name: 'hang', arguments: {} });
  await sleep(200);
  s.cancel(hang.id);
  await s.ok('ping');
  assert.equal(existsSync(gone.temporary), false);
  assert.equal(readFileSync(kept.temporary, 'utf8'), 'another program put a file at this path');
  assert.match(s.stderr(), /left in place, as they are no longer the files process/);
  await s.close();
});

test('a temporary whose worker stopped before writing down which file it was is removed while it is empty, and only then', { timeout: 60_000 }, async () => {
  const s = fake({});
  await s.ready;
  const empty = [await s.ok('temp_then_hang', { file: 'before.txt', cut: 'before' }), await s.ok('temp_then_hang', { file: 'while.txt', cut: 'while' })];
  const filled = [await s.ok('temp_then_hang', { file: 'before-filled.txt', cut: 'before' }), await s.ok('temp_then_hang', { file: 'while-filled.txt', cut: 'while' })];
  for (const f of filled) writeFileSync(f.temporary, 'another program wrote here');
  const hang = s.request('tools/call', { name: 'hang', arguments: {} });
  s.cancel(hang.id);
  await s.ok('ping');
  for (const f of empty) assert.equal(existsSync(f.temporary), false, f.temporary);
  for (const f of filled) assert.equal(readFileSync(f.temporary, 'utf8'), 'another program wrote here');
  assert.match(s.stderr(), /left in place.*before-filled/);
  assert.deepEqual(readdirSync(join(stateOf(s), 'temporaries')), []);
  await s.close();
});

test('calls waiting behind one that is stopped each run once, and a failing call does not hold the queue', { timeout: 180_000 }, async () => {
  for (const how of ['timeout', 'crash']) {
    const s = session(how === 'timeout' ? { STABILEO_MCP_CALL_TIMEOUT_S: '4' } : { STABILEO_MCP_CRASHES_PER_MINUTE: '100' });
    await s.ready;
    const kept = await s.ok('create_model', beam);
    await s.ok('create_model', SLOW);
    const slow = s.request('tools/call', { name: 'solve', arguments: { self_weight: false } });
    const waiting = [1, 2, 3].map(() => s.request('tools/call', { name: 'edit_model', arguments: { model: kept.model, add_nodal_loads: [{ node: 2, fz: -1, case: 1 }] } }));
    const failing = s.request('tools/call', { name: 'edit_model', arguments: { model: kept.model, add_nodal_loads: [{ node: 999, fz: -1, case: 1 }] } });
    const last = s.request('tools/call', { name: 'list_models', arguments: {} });
    if (how === 'crash') { await sleep(1500); process.kill(s.workers.at(-1), 'SIGKILL'); }
    assert.match(texts(await slow.answer), /was stopped before it was confirmed/);
    for (const w of waiting) assert.equal((await w.answer).result.isError, undefined, how);
    assert.equal((await failing.answer).result.isError, true);
    assert.equal((await last.answer).result.isError, undefined);
    const solved = await s.ok('solve', { model: kept.model, self_weight: false });
    assert.equal(solved.cases[0].reactions_sum_kN.fz, 2 + 3, `${how}: the three waiting edits ran exactly once`);
    assert.equal((await s.ok('list_models')).models.find((m) => m.id === kept.model).revisions, 3);
    await s.close();
  }
});

const untilStderr = async (s, re, ms = 15_000) => {
  const t0 = Date.now();
  while (!re.test(s.stderr())) {
    if (Date.now() - t0 > ms) throw new Error(`waited ${ms} ms for ${re}; stderr ends: ${s.stderr().slice(-500)}`);
    await sleep(10);
  }
};
const exited = (s) => new Promise((r) => (s.child.exitCode !== null || s.child.signalCode !== null ? r() : s.child.on('exit', r)));
const allEnded = async (pids, ms = 5000) => { const t0 = Date.now(); while (pids.some(alive) && Date.now() - t0 < ms) await sleep(25); return pids.filter(alive); };
const listing = (dir) => readdirSync(dir).filter((f) => !f.startsWith('.') || f.endsWith('.tmp')).sort();
const CONFIRMED_LOST = /finished and was confirmed before it was stopped .*: its changes to the session's models are kept, but its answer was lost/s;
const STOPPED = /was stopped before it was confirmed: .* its changes to the models were not kept/s;
const MATRIX_STAGES = ['queued', 'started', 'writing', 'confirmed', 'transit', 'delivered'];
const MATRIX_STOPS = ['cancel', 'timeout', 'limit', 'crash', 'close', 'killed'];
const MATRIX_ENV = { timeout: { STABILEO_MCP_CALL_TIMEOUT_S: '1' }, limit: { STABILEO_MCP_WORKER_MAX_MB: '1' } };

async function matrixCell(stage, stop) {
  const s = fake({ STABILEO_MCP_CRASHES_PER_MINUTE: '100', ...(MATRIX_ENV[stop] ?? {}) });
  await s.ready;
  const before = listing(s.folder);
  const cell = { stage, stop };
  const x = stage === 'queued'
    ? { blocker: s.request('tools/call', { name: 'staged', arguments: { file: 'blocker.txt', stop: 'started' } }), call: null }
    : { call: s.request('tools/call', { name: 'staged', arguments: { file: 'x.txt', stop: stage } }) };
  if (stage === 'queued') {
    await untilStderr(s, new RegExp(`STAGE started ${x.blocker.id} `));
    x.call = s.request('tools/call', { name: 'staged', arguments: { file: 'q.txt', stop: 'delivered' } });
  } else {
    await untilStderr(s, new RegExp(`STAGE ${stage} ${x.call.id} `));
    if (stage === 'delivered') await x.call.answer;
  }
  const firstWorker = s.workers[0];
  if (stop === 'cancel') {
    s.cancel(x.call.id);
    if (stage === 'queued') { await sleep(50); s.cancel(x.blocker.id); }
  }
  if (stop === 'crash') { process.kill(firstWorker, 'SIGKILL'); await untilStderr(s, /worker pid \d+ \(generation 2\)/); }
  if (stop === 'close') await s.close();
  if (stop === 'killed') { s.child.kill('SIGKILL'); await exited(s); }
  const ends = stop === 'close' || stop === 'killed';
  if (!ends) {
    if (stage === 'queued' && stop !== 'cancel') await x.call.answer;
    else if (stage !== 'delivered' && stop !== 'cancel') await x.call.answer;
    const ping = await s.call('ping');
    cell.ping_after = ping.result?.isError ? 'error' : 'ok';
    if (stage === 'queued' && stop !== 'cancel') await x.blocker.answer;
    await s.close();
  }
  const stillAlive = await allEnded(s.workers);
  const after = listing(s.folder);
  const forX = { responses: s.counts.get(x.call.id) ?? 0, notices: s.notices.filter((n) => String(n.request) === String(x.call.id)) };
  const text = s.answers.get(x.call.id)?.result?.content?.[0]?.text ?? '';
  const ranQueued = new RegExp(`STAGE started ${x.call.id} `).test(s.stderr());
  Object.assign(cell, { responses: forX.responses, notices: forX.notices.map((n) => n.outcome), files_after: after.filter((f) => !before.includes(f)), orphans: stillAlive.length, answered_error: s.answers.get(x.call.id)?.result?.isError === true });
  return { s, x, forX, text, ranQueued, stillAlive, after, cell, firstWorker };
}

test('every call, at every step, meets every interruption with exactly one outcome that matches the files on disk, and leaves no process behind', { timeout: 300_000 }, async () => {
  const decoyRoot = scratch('decoys');
  const decoys = {
    owner_other_pid: join(TEMP, 'stabileo-mcp-state-DecoyA'),
    owner_garbage: join(TEMP, 'stabileo-mcp-state-DecoyB'),
    owner_absent: join(TEMP, 'stabileo-mcp-state-DecoyC'),
    leftover_of_another_session: join(TEMP, 'stabileo-mcp-state-Left01'),
  };
  mkdirSync(decoys.owner_other_pid); writeFileSync(join(decoys.owner_other_pid, 'owner'), JSON.stringify({ format: 'stabileo-mcp-supervisor/1', pid: 999999, ino: '1', dev: '1' })); writeFileSync(join(decoys.owner_other_pid, 'notes.txt'), 'decoy');
  mkdirSync(decoys.owner_garbage); writeFileSync(join(decoys.owner_garbage, 'owner'), '\u0000garbage');
  mkdirSync(decoys.owner_absent); writeFileSync(join(decoys.owner_absent, 'sheet.csv'), 'a,b');
  mkdirSync(join(decoys.leftover_of_another_session, 'journal'), { recursive: true }); writeFileSync(join(decoys.leftover_of_another_session, 'session.json'), '{"done":1}'); writeFileSync(join(decoys.leftover_of_another_session, 'journal', '4242.json'), '[]');
  writeFileSync(join(decoyRoot, 'kept.ded'), 'kept');
  if (process.platform !== 'win32') symlinkSync(decoyRoot, join(TEMP, 'stabileo-mcp-state-Link02'));
  const snapshot = Object.fromEntries(Object.entries(decoys).map(([k, p]) => [k, tree(p)]));
  const background = fake({});
  await background.ready;
  const bgState = stateIn(background);

  const results = [];
  for (const stage of MATRIX_STAGES) for (const stop of MATRIX_STOPS) {
    if (stage === 'delivered' && (stop === 'timeout' || stop === 'limit')) { results.push({ stage, stop, not_applicable: 'no call is running once its answer is delivered' }); continue; }
    if ((stop === 'killed') && !['started', 'writing', 'confirmed'].includes(stage)) continue;
    if (process.env.SUP_DEBUG) console.error(`cell ${stage} × ${stop}`);
    const r = await matrixCell(stage, stop);
    const { forX, text, cell } = r;
    const where = `${stage} × ${stop}`;
    assert.equal(r.stillAlive.length, 0, `${where}: no worker outlives the session`);
    const ends = stop === 'close' || stop === 'killed';
    if (stage === 'queued') {
      if (stop === 'cancel') {
        assert.equal(r.ranQueued, false, `${where}: a call cancelled in the queue never runs`);
        assert.deepEqual(forX.notices.map((n) => n.outcome), ['cancelled_without_effects'], where);
        assert.equal(forX.responses, 0, where);
        assert.equal(existsSync(join(r.s.folder, 'q.txt')), false, where);
      } else if (ends) {
        assert.equal(r.ranQueued, false, `${where}: nothing waiting runs once the session ends`);
        assert.equal(forX.responses + forX.notices.length, 0, where);
      } else {
        assert.equal((r.s.stderr().match(new RegExp(`STAGE started ${r.x.call.id} `, 'g')) ?? []).length, 1, `${where}: the waiting call runs once, on the next worker`);
        assert.equal(forX.responses, 1, where);
        assert.equal(forX.notices.length, 0, where);
        assert.equal(readFileSync(join(r.s.folder, 'q.txt'), 'utf8'), `written by request ${r.x.call.id}`, where);
      }
    } else if (ends) {
      assert.equal(forX.responses, stage === 'delivered' ? 1 : 0, `${where}: only an answer already delivered is ever seen`);
      assert.equal(forX.notices.length, 0, where);
      assert.deepEqual(r.after.filter((f) => f === 'x.txt'), stage === 'started' ? [] : ['x.txt'], `${where}: a published file stays; nothing is undone`);
      if (stop === 'close') assert.equal(existsSync(stateIn(r.s)), false, `${where}: a closed session removes its own state folder`);
      else assert.equal(existsSync(stateIn(r.s)), true, `${where}: a killed supervisor leaves its state folder as it is`);
    } else if (stage === 'delivered') {
      assert.equal(forX.responses, 1, where);
      assert.equal(forX.notices.length, 0, `${where}: an answer delivered is not told again`);
      assert.equal(cell.ping_after, 'ok', where);
    } else {
      assert.equal(forX.responses + forX.notices.length, 1, `${where}: exactly one outcome (${JSON.stringify(cell)})`);
      const created = stage === 'started' ? [] : [join(r.s.folder, 'x.txt')];
      if (stop === 'cancel') {
        const want = { started: 'cancelled_without_effects', writing: 'cancelled_incomplete', confirmed: 'confirmed_before_cancellation', transit: 'confirmed_before_cancellation' }[stage];
        assert.equal(forX.notices[0]?.outcome, want, where);
        assert.deepEqual(forX.notices[0].files_created, created, `${where}: the files told are the files on disk`);
      } else {
        if (stage === 'started') assert.match(text, /It wrote no file/, where);
        if (stage === 'writing') assert.match(text, STOPPED, where);
        if (stage === 'confirmed' || stage === 'transit') assert.match(text, CONFIRMED_LOST, where);
        if (created.length) assert.match(text, /files it created: .*x\.txt/, where); else assert.doesNotMatch(text, /x\.txt/, where);
        assert.doesNotMatch(r.s.stderr(), /SyntaxError|Unexpected token/, `${where}: half an answer never reaches the client`);
      }
      assert.deepEqual(r.after.filter((f) => f !== 'x.txt' || created.length).filter((f) => !f.endsWith('.tmp')), created.map(() => 'x.txt'), `${where}: no other file changed, no temporary left`);
      assert.equal(r.after.some((f) => f.endsWith('.tmp')), false, `${where}: no temporary left`);
      assert.equal(cell.ping_after, 'ok', `${where}: the session goes on`);
    }
    results.push(cell);
  }
  for (const [what, p] of Object.entries(decoys)) assert.deepEqual(tree(p), snapshot[what], `${what}: untouched by every start, cancellation, crash and end`);
  if (process.platform !== 'win32') assert.equal(lstatSync(join(TEMP, 'stabileo-mcp-state-Link02')).isSymbolicLink(), true);
  assert.equal(readFileSync(join(decoyRoot, 'kept.ded'), 'utf8'), 'kept');
  assert.equal((await background.ok('ping')).pong, true, 'the other session went on through all of it');
  assert.ok(existsSync(join(bgState, 'owner')));
  await background.close();
  console.log(`matrix: ${JSON.stringify(results)}`);
});

test('a call stopped after writing: a file it replaced keeps the new content, one that cannot be proved is named as uncertain, one the user changed meanwhile is not counted, and nothing else in the folder changes', { timeout: 60_000 }, async () => {
  const contentOf = (dir) => Object.fromEntries(readdirSync(dir).sort().map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  const cases = [
    { what: 'replaced, then cancelled', args: { replace: true }, stop: 'cancel', expect: (n, t, dir) => { assert.equal(n.outcome, 'cancelled_incomplete'); assert.deepEqual(n.files_replaced, [join(dir, 'x.txt')]); assert.match(n.detail, /keeps the new content; the previous one is not restored/); } },
    { what: 'replaced, then the time limit', args: { replace: true }, stop: 'timeout', expect: (n, t) => assert.match(t, /files it replaced \(their previous content is not restored\): .*x\.txt/s) },
    { what: 'no creation time, then cancelled', args: { birth: '0' }, stop: 'cancel', expect: (n, t, dir) => { assert.equal(n.outcome, 'cancelled_incomplete'); assert.deepEqual(n.files_uncertain, [join(dir, 'x.txt')]); assert.deepEqual(n.files_created, []); } },
    { what: 'no creation time, then the time limit', args: { birth: '0' }, stop: 'timeout', expect: (n, t) => { assert.match(t, /may now hold what it wrote .*x\.txt/s); assert.doesNotMatch(t, /It wrote no file/); } },
    { what: 'changed by the user before the cancellation', args: {}, stop: 'cancel', user: true, expect: (n) => { assert.equal(n.outcome, 'cancelled_without_effects'); assert.deepEqual(n.files_created, []); } },
  ];
  for (const c of cases) {
    const s = fake(c.stop === 'timeout' ? { STABILEO_MCP_CALL_TIMEOUT_S: '1' } : {});
    await s.ready;
    writeFileSync(join(s.folder, 'witness.txt'), 'the user\'s own file');
    if (c.args.replace) writeFileSync(join(s.folder, 'x.txt'), 'the previous content');
    const before = contentOf(s.folder);
    const r = s.request('tools/call', { name: 'staged', arguments: { file: 'x.txt', stop: 'writing', ...c.args } });
    await untilStderr(s, new RegExp(`STAGE writing ${r.id} `));
    if (c.user) { rmSync(join(s.folder, 'x.txt')); writeFileSync(join(s.folder, 'x.txt'), 'the user wrote this'); }
    if (c.stop === 'cancel') s.cancel(r.id);
    if (c.stop === 'timeout') await r.answer;
    await s.ok('ping');
    const notice = s.notices.find((n) => String(n.request) === String(r.id));
    const text = s.answers.get(r.id)?.result?.content?.[0]?.text ?? '';
    assert.equal((s.counts.get(r.id) ?? 0) + (notice ? 1 : 0), 1, `${c.what}: one outcome`);
    c.expect(notice, text, s.folder);
    const after = contentOf(s.folder);
    assert.equal(after['witness.txt'], before['witness.txt'], `${c.what}: the user's file is untouched`);
    assert.deepEqual(Object.keys(after), [...new Set([...Object.keys(before), 'x.txt'])].sort(), `${c.what}: no other file appears, no temporary is left`);
    assert.equal(after['x.txt'], c.user ? 'the user wrote this' : `written by request ${r.id}`, `${c.what}: the file holds what was last written; nothing is undone`);
    await s.close();
  }
});
