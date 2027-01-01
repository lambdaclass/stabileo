// The remote gateway against the real server: handshake, isolation between sessions, downloads, a
// session put to rest and taken up again (also by a new gateway), a place given up to another session,
// cancellation, keys, origins, and what it refuses. Node built-ins only:
//   node --test mcp/remote.test.mjs   (STABILEO_REMOTE: another remote.mjs, beside its server.js)
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { request as httpRequest } from 'node:http';
import { mkdtempSync, rmSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const REMOTE = resolve(process.env.STABILEO_REMOTE ?? join(here, 'dist/package/remote.mjs'));
const TEMP = mkdtempSync(join(tmpdir(), 'stabileo-remote-test-'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const gateways = [];
after(async () => { await Promise.all(gateways.map((g) => g.stop())); rmSync(TEMP, { recursive: true, force: true }); });

async function gateway(env = {}, root = mkdtempSync(join(TEMP, 'root-'))) {
  const child = spawn(process.execPath, [REMOTE], { env: { PATH: process.env.PATH, HOME: TEMP, SYSTEMROOT: process.env.SYSTEMROOT ?? '', STABILEO_MCP_PORT: '0', STABILEO_MCP_ROOT: root, SECRET_OF_THE_HOST: 'must not reach an engine', ...env }, stdio: ['ignore', 'ignore', 'pipe'] });
  const events = [];
  let raw = '';
  let buf = '';
  const ready = new Promise((ok, no) => {
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => {
      raw += d; buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); try { const e = JSON.parse(l); events.push(e); if (e.event === 'ready') ok(e); } catch { /* a message for people */ } }
    });
    child.once('exit', () => no(new Error(raw)));
  });
  const exited = new Promise((r) => child.once('exit', r));
  const g = { root, events, raw: () => raw, stop: async () => { if (child.exitCode === null) { child.kill('SIGTERM'); await exited; } }, until: async (event, n = 1) => { for (let i = 0; i < 200; i++) { if (events.filter((e) => e.event === event).length >= n) return; await sleep(50); } throw new Error(`no ${event}: ${raw}`); } };
  gateways.push(g);
  g.url = (await ready).url;
  return g;
}

const APPS = { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } };
async function client(g, { capabilities = {}, headers = {} } = {}) {
  let seq = 0;
  let session = null;
  const post = (body, more = {}, signal) => fetch(g.url, { method: 'POST', signal, headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(session ? { 'mcp-session-id': session, 'mcp-protocol-version': '2025-06-18' } : {}), ...headers, ...more }, body: JSON.stringify(body) });
  const read = async (r) => {
    if (!/event-stream/.test(r.headers.get('content-type') ?? '')) return { notes: [], message: r.status === 202 || r.status === 204 ? null : await r.json() };
    const all = (await r.text()).split('\n').filter((l) => l.startsWith('data: ')).map((l) => JSON.parse(l.slice(6)));
    return { notes: all.filter((m) => m.method), message: all.find((m) => !m.method) ?? null };
  };
  const send = async (method, params, id = ++seq) => read(await post({ jsonrpc: '2.0', id, method, params }));
  const r = await post({ jsonrpc: '2.0', id: ++seq, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities, clientInfo: { name: 'test', version: '1' } } });
  const hello = await r.json();
  session = r.headers.get('mcp-session-id');
  await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
  const call = async (name, args = {}) => { const { message } = await send('tools/call', { name, arguments: args }); return { error: !!message.result?.isError, text: message.result?.content[0].text, result: message.result, data: message.result?.isError ? null : JSON.parse(message.result.content[0].text) }; };
  return { hello, status: r.status, post, read, send, call, id: () => session, remove: () => fetch(g.url, { method: 'DELETE', headers: { 'mcp-session-id': session, ...headers } }) };
}

const beam = (name, q = -12) => ({
  name, nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }], materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }], sections: [{ id: 1, name: 'IPE 300' }],
  elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
  supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: false, rz: false } }],
  loads: [{ type: 'distributed3d', data: { elementId: 1, qZI: q, qZJ: q, caseId: 1 } }],
});
const SWEEP = (n) => ({ kind: 'shed', params: { spanM: 20, bayM: 6, frames: 5 }, vary: { param: 'spanM', values: Array.from({ length: n }, (_, k) => String(16 + k * 0.25)) } });
const reaction = async (c) => (await c.call('solve', { self_weight: false })).data.cases[0].reactions_sum_kN.fz;

test('a session from the handshake to the download of its report', async () => {
  const g = await gateway();
  const c = await client(g, { capabilities: APPS });
  assert.equal(c.hello.result.protocolVersion, '2025-06-18');
  assert.equal(c.hello.result.serverInfo.title, 'Stabileo (beta)');
  assert.match(c.hello.result.instructions, /download link/);
  assert.match(c.hello.result.instructions, /deleted 24 hours after its last use/);
  assert.doesNotMatch(c.hello.result.instructions, /on this machine/);
  const tools = (await c.send('tools/list', {})).message.result.tools;
  assert.ok(tools.some((t) => t.name === 'view_data'));
  assert.ok(!(await (await client(g)).send('tools/list', {})).message.result.tools.some((t) => t.name === 'view_data'));
  const viewer = (await c.send('resources/read', { uri: 'ui://stabileo/viewer.html' })).message.result.contents[0];
  assert.ok(viewer.text.length > 100_000);
  assert.ok(!g.events.some((e) => e.event === 'engine'), 'listing and reading start no engine');

  assert.ok(!(await c.call('create_model', beam('b'))).error);
  assert.ok(Math.abs(await reaction(c) - 72) < 1e-6);
  const pdf = (await c.call('report', { file: 'sub/viga ñ.pdf' })).data;
  assert.match(pdf.download, new RegExp(`^${new URL(g.url).origin}/files/`));
  const d = await fetch(pdf.download);
  assert.equal(d.status, 200);
  assert.match(d.headers.get('content-disposition'), /^attachment;/);
  assert.match(d.headers.get('content-security-policy'), /sandbox/);
  const bytes = Buffer.from(await d.arrayBuffer());
  assert.equal(bytes.length, pdf.bytes);
  assert.equal(bytes.subarray(0, 5).toString(), '%PDF-');
  const files = (await c.call('list_files')).data;
  assert.equal(files.folder, 'the folder of this session');
  assert.ok(files.files[0].download);

  const bad = await c.call('import_model', { file: '../../x.ded' });
  assert.ok(bad.error);
  assert.ok(!bad.text.includes(g.root) && !bad.text.includes('sessions'), bad.text);
  const base = pdf.download.split('/').slice(0, 5).join('/');
  for (const p of ['/..%2f..%2fsession.json', '/%2e%2e/session.json', '/sub', '/', '/nope.pdf', '/sub/..%5c..%5csession.json']) assert.equal((await fetch(base + p)).status, 404, p);

  const s = g.events.find((e) => e.event === 'call');
  assert.deepEqual(Object.keys(s).sort(), ['event', 'ms', 'session', 'status', 't', 'tool']);
  assert.ok(!g.raw().includes('viga') && !g.raw().includes(c.id()));
  assert.equal((await c.remove()).status, 204);
  assert.equal((await fetch(pdf.download)).status, 404);
  assert.equal((await c.post({ jsonrpc: '2.0', id: 99, method: 'ping' })).status, 404);
  assert.deepEqual(readdirSync(join(g.root, 'sessions')), []);
});

test('two sessions never see each other, and a file of one is not read from the other', async () => {
  const g = await gateway({ STABILEO_MCP_MAX_ENGINES: '2' });
  const [a, b] = await Promise.all([client(g), client(g)]);
  await Promise.all([a.call('create_model', beam('of a', -10)), b.call('create_model', beam('of b', -20))]);
  const [ra, rb] = await Promise.all([reaction(a), reaction(b)]);
  assert.ok(Math.abs(ra - 60) < 1e-6 && Math.abs(rb - 120) < 1e-6);
  await a.call('export_model', { format: 'ded', file: 'a.ded' });
  assert.deepEqual((await b.call('list_files')).data.files, []);
  assert.ok((await b.call('import_model', { file: 'a.ded' })).error);
  assert.equal((await a.call('list_models')).data.models.length, 1);
});

test('a session at rest gives its engine back and keeps its models, also for a gateway started later', async () => {
  const g = await gateway({ STABILEO_MCP_IDLE_S: '0.4' });
  const c = await client(g);
  await c.call('create_model', beam('kept'));
  await c.call('edit_model', { add_member_loads: [{ members: [1], qz: -8 }] });
  await g.until('rest');
  const woken = await c.call('solve', { self_weight: false });
  assert.ok(Math.abs(woken.data.cases[0].reactions_sum_kN.fz - 120) < 1e-6);
  assert.ok(!('session_recovered' in woken.data), 'waking is not told as a recovery from a failure');
  assert.ok(!(await c.call('undo')).error, 'the undo history is kept too');
  await g.stop();
  const later = await gateway({}, g.root);
  const again = await fetch(later.url, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json', 'mcp-session-id': c.id() }, body: JSON.stringify({ jsonrpc: '2.0', id: 50, method: 'tools/call', params: { name: 'solve', arguments: { self_weight: false } } }) });
  const m = await again.json();
  assert.ok(Math.abs(JSON.parse(m.result.content[0].text).cases[0].reactions_sum_kN.fz - 72) < 1e-6);
});

test('with one engine allowed, an idle session gives its place, and a busy one gives it when it ends', async () => {
  const g = await gateway({ STABILEO_MCP_MAX_ENGINES: '1' });
  const [a, b] = [await client(g), await client(g)];
  await a.call('create_model', beam('a', -10));
  await b.call('create_model', beam('b', -20));
  const [ra, rb] = await Promise.all([reaction(a), reaction(b)]);
  assert.ok(Math.abs(ra - 60) < 1e-6 && Math.abs(rb - 120) < 1e-6);
  let running = 0;
  for (const e of g.events) { if (e.event === 'engine') assert.equal(e.engines, 1); running += e.event === 'engine' ? 1 : e.event === 'rest' ? -1 : 0; }
  assert.ok(running <= 1);
});

test('a session is deleted when its time is up', async () => {
  const g = await gateway({ STABILEO_MCP_KEEP_H: String(1.2 / 3600), STABILEO_MCP_IDLE_S: '0.5' });
  const c = await client(g);
  await c.call('create_model', beam('short'));
  await g.until('expired');
  await sleep(600);
  assert.equal((await c.post({ jsonrpc: '2.0', id: 9, method: 'tools/list' })).status, 404);
  assert.deepEqual(readdirSync(join(g.root, 'sessions')), []);
});

test('a long calculation tells its progress and can be cancelled, waiting or running, and the session goes on', async () => {
  const g = await gateway();
  const c = await client(g);
  await c.call('create_model', beam('long'));
  const sweep = (id, n) => c.post({ jsonrpc: '2.0', id, method: 'tools/call', params: { name: 'parametric_sweep', _meta: { progressToken: `p-${id}` }, arguments: SWEEP(n) } }).then(c.read);
  const told = await sweep('told', 4);
  assert.ok(!told.message.result.isError, told.message.result.content[0].text);
  assert.ok(told.notes.length >= 2 && told.notes.every((n) => n.method === 'notifications/progress' && n.params.progressToken === 'p-told'), JSON.stringify(told.notes));

  const running = sweep('running', 40);
  const waiting = c.post({ jsonrpc: '2.0', id: 'waiting', method: 'tools/call', params: { name: 'solve', arguments: {} } }).then(c.read);
  await sleep(60);
  assert.equal((await c.post({ jsonrpc: '2.0', id: 'waiting', method: 'tools/call', params: { name: 'list_models', arguments: {} } }).then(c.read)).message.error.code, -32600);
  for (const requestId of ['waiting', 'running']) await c.post({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId } });
  assert.equal((await waiting).message, null);
  assert.equal((await running).message, null);
  const cancelled = () => g.events.filter((e) => e.status === 'cancelled').length;
  for (let k = 0; k < 100 && cancelled() < 2; k++) await sleep(20);
  assert.equal(cancelled(), 2);
  const after = await c.call('list_models');
  assert.equal(after.data.models.length, 1);
  assert.ok(Math.abs(await reaction(c) - 72) < 1e-6);
});

test('an engine is given none of the host\'s environment, and none is left running when the server stops', async () => {
  const spy = join(TEMP, 'spy.mjs');
  const seen = join(TEMP, 'seen.txt');
  writeFileSync(spy, `import { appendFileSync } from 'node:fs';\nappendFileSync(${JSON.stringify(seen)}, JSON.stringify({ pid: process.pid, env: Object.keys(process.env) }) + '\\n');\nawait import(${JSON.stringify(pathToFileURL(join(dirname(REMOTE), 'server.js')).href)});\n`);
  const g = await gateway({ STABILEO_MCP_WORKER: spy });
  const c = await client(g);
  await c.call('create_model', beam('x'));
  const workers = readFileSync(seen, 'utf8').trim().split('\n').map((l) => JSON.parse(l));
  assert.equal(workers.length, 2);
  for (const w of workers) assert.ok(!w.env.includes('SECRET_OF_THE_HOST') && w.env.includes('STABILEO_MCP_DIR'));
  await g.stop();
  for (const w of workers) assert.throws(() => process.kill(w.pid, 0), { code: 'ESRCH' });
});

test('it serves only who may use it', async () => {
  const key = 'k'.repeat(32), other = 'o'.repeat(32);
  const g = await gateway({ STABILEO_MCP_TOKENS: `${key},${other}` });
  const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
  const send = (headers, body = init) => fetch(g.url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
  const none = await send({});
  assert.equal(none.status, 401);
  assert.equal(none.headers.get('www-authenticate'), 'Bearer');
  assert.equal((await send({ authorization: `Bearer ${'x'.repeat(32)}` })).status, 401);
  const c = await client(g, { headers: { authorization: `Bearer ${key}` } });
  assert.equal(c.status, 200);
  assert.equal((await send({ authorization: `Bearer ${other}`, 'mcp-session-id': c.id() }, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).status, 404, 'the session of another key');

  const auth = { authorization: `Bearer ${key}` };
  assert.equal((await send({ ...auth, origin: 'https://evil.example' })).status, 403);
  assert.equal((await send({ ...auth, origin: 'https://claude.ai' })).headers.get('access-control-allow-origin'), 'https://claude.ai');
  assert.equal((await send(auth, '{"jsonrpc"')).status, 400);
  assert.equal((await send(auth, [init])).status, 400);
  assert.equal((await send(auth, { jsonrpc: '2.0', id: 2, method: 'tools/list' })).status, 400);
  assert.equal((await send({ ...auth, 'content-type': 'text/plain' })).status, 415);
  assert.equal((await send({ ...auth, 'mcp-protocol-version': '1999-01-01' })).status, 400);
  assert.equal((await fetch(g.url, { headers: auth })).status, 405);
  const rebound = await new Promise((ok, no) => { const u = new URL(g.url); const r = httpRequest({ host: u.hostname, port: u.port, path: '/mcp', method: 'POST', headers: { host: 'rebound.example', 'content-type': 'application/json' } }, (x) => { x.resume(); ok(x.statusCode); }); r.on('error', no); r.end('{}'); });
  assert.equal(rebound, 403);
});

test('too many requests and too large a body are refused', async () => {
  const g = await gateway({ STABILEO_MCP_REQUESTS_PER_MINUTE: '3', STABILEO_MCP_BODY_MB: '0.01' });
  const send = (body) => fetch(g.url, { method: 'POST', headers: { 'content-type': 'application/json' }, body }).then((r) => r.status);
  assert.equal(await send(JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'x', params: 'y'.repeat(20_000) })), 413);
  const got = [];
  for (let i = 0; i < 6; i++) got.push(await send('{}'));
  assert.ok(got.includes(429), got.join());
});

test('it does not start open to a network by accident, nor on a folder with other files', async () => {
  const refused = (env, root) => gateway(env, root).then(() => null, (e) => e.message);
  assert.match(await refused({ STABILEO_MCP_HOST: '0.0.0.0' }), /STABILEO_MCP_PUBLIC_URL/);
  assert.match(await refused({ STABILEO_MCP_HOST: '0.0.0.0', STABILEO_MCP_PUBLIC_URL: 'https://mcp.example' }), /STABILEO_MCP_TOKENS/);
  assert.match(await refused({ STABILEO_MCP_TOKENS: 'short' }), /24 characters/);
  const other = mkdtempSync(join(TEMP, 'other-'));
  writeFileSync(join(other, 'mine.txt'), 'x');
  assert.match(await refused({}, other), /holds other files/);
  assert.equal(readFileSync(join(other, 'mine.txt'), 'utf8'), 'x');
});
