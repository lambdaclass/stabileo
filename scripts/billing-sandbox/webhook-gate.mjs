#!/usr/bin/env node
// The only door a tunnel may open onto a Paddle Sandbox test: one path, one method, a verified
// signature, a size cap and a rate cap, forwarded byte for byte to the local backend. Everything
// else is refused here and never reaches it. Logs carry no body, header or secret.
//
//   PADDLE_WEBHOOK_SECRET=… node scripts/billing-sandbox/webhook-gate.mjs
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

export function verify(raw, header, secret, toleranceS, nowS) {
  if (typeof header !== 'string' || !secret) return 'missing_signature';
  const parts = header.split(';').map((p) => p.split('='));
  const ts = Number(parts.find(([k]) => k === 'ts')?.[1]);
  const signatures = parts.filter(([k]) => k === 'h1').map(([, v]) => v);
  if (!Number.isInteger(ts) || signatures.length === 0) return 'missing_signature';
  if (Math.abs(nowS - ts) > toleranceS) return 'stale_signature';
  const expected = createHmac('sha256', secret).update(`${ts}:`).update(raw).digest();
  const match = signatures.some((hex) => {
    const given = Buffer.from(hex, 'hex');
    return given.length === expected.length && timingSafeEqual(given, expected);
  });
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

  const answer = (res, status, outcome, event = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ ok: status < 300 }));
    log(JSON.stringify({ at: new Date(now()).toISOString(), status, outcome, event_type: event.type ?? null, event_id: event.id ?? null }));
  };

  return createServer((req, res) => {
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
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) tooBig = true;
      else chunks.push(chunk);
    });
    req.on('end', () => {
      if (tooBig) return answer(res, 413, 'too_large');
      const raw = Buffer.concat(chunks);
      const verdict = verify(raw, req.headers['paddle-signature'], secret, toleranceS, Math.floor(now() / 1000));
      let event = {};
      try {
        const parsed = JSON.parse(raw.toString('utf8'));
        event = { type: typeof parsed.event_type === 'string' ? parsed.event_type : null, id: typeof parsed.event_id === 'string' ? parsed.event_id : null };
      } catch {
        return answer(res, 400, 'not_json');
      }
      if (verdict !== 'ok') return answer(res, 401, verdict, event);

      const forward = httpRequest(
        { hostname: upstream.hostname, port: upstream.port, path: PATH, method: 'POST', headers: { 'content-type': 'application/json', 'content-length': raw.length, 'paddle-signature': req.headers['paddle-signature'] } },
        (up) => {
          up.resume();
          up.on('end', () => answer(res, up.statusCode >= 200 && up.statusCode < 300 ? 200 : 502, `upstream_${up.statusCode}`, event));
        },
      );
      forward.on('error', () => answer(res, 502, 'upstream_unreachable', event));
      forward.end(raw);
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.GATE_PORT ?? 4190);
  const gate = createGate();
  gate.listen(port, '127.0.0.1', () => process.stdout.write(`webhook gate on 127.0.0.1:${port}, only POST ${PATH}\n`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => gate.close(() => process.exit(0)));
}
