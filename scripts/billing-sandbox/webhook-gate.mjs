#!/usr/bin/env node
// The only door a tunnel may open onto a Paddle Sandbox test: one path, one method, a verified
// signature, a size cap and a rate cap, forwarded byte for byte to the local backend. Everything
// else is refused here and never reaches it. The signature is checked on the raw bytes before
// anything in the body is read; an unauthenticated request is logged by its outcome alone. No
// input, however malformed, takes the process down. Logs carry no body, header or secret.
//
//   PADDLE_WEBHOOK_SECRET=… node scripts/billing-sandbox/webhook-gate.mjs
//   node scripts/billing-sandbox/webhook-gate.mjs --bootstrap
//
// --bootstrap answers every request 503 and nothing else: no secret is read, there is no
// upstream, so a Notification Destination can be created and pointed here before its secret exists.
//
// Environment: GATE_PORT (default 4190), UPSTREAM (default http://127.0.0.1:4170),
// GATE_OFF_FILE (default ~/.config/stabileo/paddle-gate.off: while it exists every request is
// answered 503), GATE_MAX_BYTES (262144), GATE_PER_MINUTE (120), GATE_TOLERANCE_S (5).

import { createServer, request as httpRequest } from 'node:http';
import { createHmac, timingSafeEqual } from 'node:crypto';
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const PATH = '/api/v1/billing/webhooks/paddle';

const SIGNATURE_MAX = 1_024;

export function verify(raw, header, secret, toleranceS, nowS) {
  if (typeof header !== 'string' || header.length > SIGNATURE_MAX || !secret) return 'missing_signature';
  const fields = header.split(';').map((p) => {
    const at = p.indexOf('=');
    return at < 0 ? [p.trim(), ''] : [p.slice(0, at).trim(), p.slice(at + 1).trim()];
  });
  const tsText = fields.find(([k]) => k === 'ts')?.[1] ?? '';
  const signatures = fields.filter(([k, v]) => k === 'h1' && /^[0-9a-f]{64}$/i.test(v)).map(([, v]) => v);
  if (!/^\d{1,12}$/.test(tsText) || signatures.length === 0) return 'missing_signature';
  const ts = Number(tsText);
  if (Math.abs(nowS - ts) > toleranceS) return 'stale_signature';
  const expected = createHmac('sha256', secret).update(`${ts}:`).update(raw).digest();
  const match = signatures.some((hex) => timingSafeEqual(Buffer.from(hex, 'hex'), expected));
  return match ? 'ok' : 'bad_signature';
}

export function createGate(options = {}) {
  const secret = options.secret ?? process.env.PADDLE_WEBHOOK_SECRET;
  const upstream = new URL(options.upstream ?? process.env.UPSTREAM ?? 'http://127.0.0.1:4170');
  const offFile = options.offFile ?? process.env.GATE_OFF_FILE ?? join(homedir(), '.config/stabileo/paddle-gate.off');
  const maxBytes = options.maxBytes ?? Number(process.env.GATE_MAX_BYTES ?? 262_144);
  const perMinute = options.perMinute ?? Number(process.env.GATE_PER_MINUTE ?? 120);
  const toleranceS = options.toleranceS ?? Number(process.env.GATE_TOLERANCE_S ?? 5);
  const now = options.now ?? (() => Date.now());
  const log = options.log ?? ((line) => process.stdout.write(`${line}\n`));
  if (!secret || !secret.startsWith('pdl_ntfset_')) throw new Error('PADDLE_WEBHOOK_SECRET is missing or is not a notification secret');
  if (!['127.0.0.1', 'localhost', '[::1]'].includes(upstream.hostname)) throw new Error('the upstream must be this machine');

  let window = { start: 0, count: 0 };

  const upstreamTimeoutMs = options.upstreamTimeoutMs ?? Number(process.env.GATE_UPSTREAM_TIMEOUT_MS ?? 10_000);

  const answer = (res, status, outcome, event = {}) => {
    if (res.headersSent || res.writableEnded) return;
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: status < 300 }));
    log(JSON.stringify({ at: new Date(now()).toISOString(), status, outcome, event_type: event.type ?? null, event_id: event.id ?? null }));
  };

  const handle = (req, res) => {
    if (existsSync(offFile)) return answer(res, 503, 'gate_off');
    const url = new URL(req.url, 'http://gate');
    if (url.pathname !== PATH || url.search) return answer(res, 404, 'not_the_webhook');
    if (req.method !== 'POST') return answer(res, 405, 'method');
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) return answer(res, 415, 'content_type');

    const t = now();
    if (t - window.start > 60_000) window = { start: t, count: 0 };
    if (++window.count > perMinute) return answer(res, 429, 'rate_limited');

    const chunks = [];
    let size = 0;
    let tooBig = false;
    req.on('error', () => answer(res, 400, 'broken_request'));
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) tooBig = true;
      else chunks.push(chunk);
    });
    req.on('end', () => guarded(res, () => received(req, res, tooBig, Buffer.concat(chunks))));
  };

  const received = (req, res, tooBig, raw) => {
    if (tooBig) return answer(res, 413, 'too_large');
    const verdict = verify(raw, req.headers['paddle-signature'], secret, toleranceS, Math.floor(now() / 1000));
    if (verdict !== 'ok') return answer(res, 401, verdict);

    let event;
    try {
      const parsed = JSON.parse(raw.toString('utf8'));
      event = { type: typeof parsed?.event_type === 'string' ? parsed.event_type.slice(0, 80) : null, id: typeof parsed?.event_id === 'string' ? parsed.event_id.slice(0, 80) : null };
    } catch {
      return answer(res, 400, 'not_json');
    }

    const forward = httpRequest(
      { hostname: upstream.hostname, port: upstream.port, path: PATH, method: 'POST', timeout: upstreamTimeoutMs, headers: { 'content-type': 'application/json', 'content-length': raw.length, 'paddle-signature': req.headers['paddle-signature'] } },
      (up) => {
        up.resume();
        up.on('error', () => answer(res, 502, 'upstream_broken', event));
        up.on('end', () => answer(res, up.statusCode >= 200 && up.statusCode < 300 ? 200 : 502, `upstream_${up.statusCode}`, event));
      },
    );
    let timedOut = false;
    forward.on('timeout', () => {
      timedOut = true;
      forward.destroy();
    });
    forward.on('error', () => answer(res, timedOut ? 504 : 502, timedOut ? 'upstream_timeout' : 'upstream_unreachable', event));
    forward.on('close', () => { if (timedOut) answer(res, 504, 'upstream_timeout', event); });
    forward.end(raw);
  };

  const guarded = (res, fn) => {
    try {
      fn();
    } catch {
      answer(res, 400, 'malformed');
    }
  };

  const server = createServer((req, res) => guarded(res, () => handle(req, res)));
  server.on('clientError', (_err, socket) => {
    if (socket.writable) socket.end('HTTP/1.1 400 Bad Request\r\nconnection: close\r\n\r\n');
    else socket.destroy();
  });
  return server;
}

/** Answers 503 to everything, reads no secret and has no upstream. */
export function createBootstrap(options = {}) {
  const log = options.log ?? ((line) => process.stdout.write(`${line}\n`));
  const server = createServer((req, res) => {
    req.resume();
    res.writeHead(503, { 'content-type': 'application/json', 'cache-control': 'no-store', 'retry-after': '3600' });
    res.end('{"ok":false}');
    log(JSON.stringify({ at: new Date().toISOString(), status: 503, outcome: 'bootstrap' }));
  });
  server.on('clientError', (_err, socket) => socket.destroy());
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.GATE_PORT ?? 4190);
  const bootstrap = process.argv.includes('--bootstrap');
  const gate = bootstrap ? createBootstrap() : createGate();
  process.on('uncaughtException', (e) => process.stderr.write(`gate kept running after: ${e?.name ?? 'error'}\n`));
  gate.listen(port, '127.0.0.1', () =>
    process.stdout.write(bootstrap ? `bootstrap gate on 127.0.0.1:${port}: every request is answered 503\n` : `webhook gate on 127.0.0.1:${port}, only POST ${PATH}\n`),
  );
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => gate.close(() => process.exit(0)));
}
