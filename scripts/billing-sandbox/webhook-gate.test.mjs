// node --test scripts/billing-sandbox/webhook-gate.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import { createHmac } from 'node:crypto';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { connect } from 'node:net';
import { createBootstrap, createGate, PATH, verify } from './webhook-gate.mjs';

const SECRET = 'pdl_ntfset_test_only_secret';

function listen(server) {
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
}

function send(port, { path = PATH, method = 'POST', body = '', headers = {} }) {
  return new Promise((resolve, reject) => {
    const req = request({ hostname: '127.0.0.1', port, path, method, headers: { 'content-type': 'application/json', ...headers } }, (res) => {
      res.resume();
      res.on('end', () => resolve(res.statusCode));
    });
    req.on('error', reject);
    req.end(body);
  });
}

const sign = (body, ts, secret = SECRET) => `ts=${ts};h1=${createHmac('sha256', secret).update(`${ts}:${body}`).digest('hex')}`;

async function setup(extra = {}) {
  const received = [];
  const upstream = createServer((req, res) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      received.push({ path: req.url, body: Buffer.concat(chunks).toString(), signature: req.headers['paddle-signature'], cookie: req.headers.cookie });
      res.writeHead(200).end('{}');
    });
  });
  const upPort = await listen(upstream);
  const dir = mkdtempSync(join(tmpdir(), 'gate-'));
  const logs = [];
  const gate = createGate({ secret: SECRET, upstream: `http://127.0.0.1:${upPort}`, offFile: join(dir, 'off'), log: (l) => logs.push(l), ...extra });
  const port = await listen(gate);
  const close = () => { gate.close(); upstream.close(); rmSync(dir, { recursive: true, force: true }); };
  return { port, received, logs, dir, close };
}

const event = JSON.stringify({ event_id: 'evt_01', event_type: 'transaction.completed', data: { id: 'txn_1' } });

test('a signed notification is forwarded byte for byte with only its signature', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts), cookie: 'session=x' } }), 200);
  assert.deepEqual(g.received, [{ path: PATH, body: event, signature: sign(event, ts), cookie: undefined }]);
  g.close();
});

test('anything else never reaches the backend', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { path: '/api/v1/auth/me', method: 'GET' }), 404);
  assert.equal(await send(g.port, { path: '/api/v1/admin/billing/grants', body: event, headers: { 'paddle-signature': sign(event, ts) } }), 404);
  assert.equal(await send(g.port, { path: `${PATH}?x=1`, body: event, headers: { 'paddle-signature': sign(event, ts) } }), 404);
  assert.equal(await send(g.port, { method: 'GET' }), 405);
  assert.equal(await send(g.port, { body: event, headers: { 'content-type': 'text/plain', 'paddle-signature': sign(event, ts) } }), 415);
  assert.equal(await send(g.port, { body: event }), 401);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts, 'pdl_ntfset_other') } }), 401);
  assert.equal(await send(g.port, { body: event + ' ', headers: { 'paddle-signature': sign(event, ts) } }), 401);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts - 60) } }), 401);
  assert.equal(g.received.length, 0);
  g.close();
});

test('size and rate are capped', async () => {
  const g = await setup({ maxBytes: 64, perMinute: 2 });
  const ts = Math.floor(Date.now() / 1000);
  const big = JSON.stringify({ event_id: 'evt', pad: 'x'.repeat(200) });
  assert.equal(await send(g.port, { body: big, headers: { 'paddle-signature': sign(big, ts) } }), 413);
  const small = JSON.stringify({ event_id: 'e' });
  assert.equal(await send(g.port, { body: small, headers: { 'paddle-signature': sign(small, ts) } }), 200);
  assert.equal(await send(g.port, { body: small, headers: { 'paddle-signature': sign(small, ts) } }), 429);
  g.close();
});

test('the off file closes the gate at once', async () => {
  const g = await setup();
  writeFileSync(join(g.dir, 'off'), '');
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } }), 503);
  assert.equal(g.received.length, 0);
  g.close();
});

test('logs name the event and the outcome, never the body, a header or the secret', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } });
  await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts, 'pdl_ntfset_other') } });
  const text = g.logs.join('\n');
  assert.match(text, /"event_id":"evt_01"/);
  assert.match(text, /"outcome":"bad_signature","event_type":null,"event_id":null/);
  for (const secretish of [SECRET, 'txn_1', 'h1=', 'ts=']) assert.ok(!text.includes(secretish), secretish);
  g.close();
});

test('it refuses to start without a notification secret or with a remote upstream', () => {
  assert.throws(() => createGate({ secret: '' }));
  assert.throws(() => createGate({ secret: 'pdl_sdbx_apikey_x' }));
  assert.throws(() => createGate({ secret: SECRET, upstream: 'https://api.stabileo.com' }));
});

test('malformed signatures are refused as such, never thrown, and the gate keeps serving', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  const good = sign(event, ts).split('h1=')[1];
  const malformed = [
    'h1', 'ts', 'ts=;h1=', `ts=${ts};h1`, `ts=${ts};h1=zz`, `ts=${ts};h1=${good.slice(1)}`, `ts=abc;h1=${good}`,
    `ts=${ts}.5;h1=${good}`, `ts=${ts};h1=${'0'.repeat(64)}`, `ts=${ts};h1=${good}x`, `${'a'.repeat(5000)}`, '=;=;==', ';;;',
  ];
  for (const header of malformed) {
    assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': header } }), 401, header.slice(0, 40));
  }
  assert.equal(g.received.length, 0);
  assert.ok(g.logs.every((l) => JSON.parse(l).event_id === null && JSON.parse(l).event_type === null));
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } }), 200);
  g.close();
});

test('verify never throws on any header shape', () => {
  for (const header of [undefined, null, 42, ['ts=1', 'h1=2'], {}, '', 'h1=', 'ts=1;h1=' + 'f'.repeat(63)]) {
    assert.doesNotThrow(() => verify(Buffer.from('{}'), header, SECRET, 5, 1));
  }
});

test('a signed body that is not JSON is 400 and not forwarded; a broken HTTP request does not take the gate down', async () => {
  const g = await setup();
  const ts = Math.floor(Date.now() / 1000);
  const junk = '\u0000\u00ff not json';
  assert.equal(await send(g.port, { body: junk, headers: { 'paddle-signature': sign(junk, ts) } }), 400);
  await new Promise((resolve) => {
    const s = connect(g.port, '127.0.0.1', () => s.end('GARBAGE /\r\n\x00\x01\r\n\r\n'));
    s.on('close', resolve);
    s.on('error', resolve);
    s.resume();
  });
  assert.equal(await send(g.port, { body: event, headers: { 'paddle-signature': sign(event, ts) } }), 200);
  assert.equal(g.received.length, 1);
  g.close();
});

test('a backend that does not answer in time is 504, and the gate goes on', async () => {
  const hung = createServer(() => {});
  const upPort = await listen(hung);
  const dir = mkdtempSync(join(tmpdir(), 'gate-'));
  const gate = createGate({ secret: SECRET, upstream: `http://127.0.0.1:${upPort}`, offFile: join(dir, 'off'), log: () => {}, upstreamTimeoutMs: 200 });
  const port = await listen(gate);
  const ts = Math.floor(Date.now() / 1000);
  assert.equal(await send(port, { body: event, headers: { 'paddle-signature': sign(event, ts) } }), 504);
  assert.equal(await send(port, { method: 'GET' }), 405);
  gate.close();
  hung.closeAllConnections();
  hung.close();
  rmSync(dir, { recursive: true, force: true });
});

test('bootstrap answers 503 to everything, needs no secret and reaches nothing', async () => {
  let reached = 0;
  const backend = createServer((_req, res) => { reached += 1; res.end(); });
  await listen(backend);
  const saved = process.env.PADDLE_WEBHOOK_SECRET;
  delete process.env.PADDLE_WEBHOOK_SECRET;
  const logs = [];
  const gate = createBootstrap({ log: (l) => logs.push(l) });
  const port = await listen(gate);
  const ts = Math.floor(Date.now() / 1000);
  for (const req of [{}, { method: 'GET', path: '/' }, { path: '/api/v1/auth/me', method: 'GET' }, { body: event, headers: { 'paddle-signature': sign(event, ts) } }]) {
    assert.equal(await send(port, req), 503);
  }
  assert.equal(reached, 0);
  assert.ok(logs.every((l) => !l.includes('evt_01')));
  gate.close();
  backend.close();
  if (saved !== undefined) process.env.PADDLE_WEBHOOK_SECRET = saved;
});
