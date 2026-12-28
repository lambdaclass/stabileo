#!/usr/bin/env node
// Stabileo MCP over the network (Streamable HTTP), for assistants that cannot start a program on the
// engineer's machine. It computes nothing: each session that calls a tool gets a supervisor and an
// engine process of its own, with its own folder and limits, so no session can read or slow the memory
// of another. Connecting and listing the tools is answered from one shared process, because assistants
// do that in every conversation and an engine process takes hundreds of MB. A session left idle gives
// its processes back and keeps its state folder: its next call takes it up where it was. Node built-ins
// only. Every setting is in docs/REMOTE.md.
import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { closeSync, constants, createReadStream, fstatSync, lstatSync, mkdirSync, openSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { availableParallelism, homedir, totalmem } from 'node:os';
import { basename, dirname, join, relative, isAbsolute, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const text = (name, fallback = '') => process.env[name]?.trim() || fallback;
const num = (name, fallback) => { const v = Number(process.env[name]); return process.env[name]?.trim() && Number.isFinite(v) && v >= 0 ? v : fallback; };
const list = (name) => text(name).split(',').map((x) => x.trim()).filter(Boolean);

const HOST = text('STABILEO_MCP_HOST', '127.0.0.1');
const PORT = num('STABILEO_MCP_PORT', num('PORT', 8931));
const LOOPBACK = ['127.0.0.1', 'localhost', '::1'].includes(HOST);
const TOKENS = list('STABILEO_MCP_TOKENS');
const OPEN = text('STABILEO_MCP_OPEN') === '1';
const PUBLIC_URL = text('STABILEO_MCP_PUBLIC_URL').replace(/\/+$/, '');
const TRUSTED_PROXIES = num('STABILEO_MCP_TRUSTED_PROXIES', 0);
const ORIGINS = new Set(list('STABILEO_MCP_ORIGINS').length ? list('STABILEO_MCP_ORIGINS') : ['https://claude.ai', 'https://claude.com', 'https://chatgpt.com']);
const WORKER_MB = num('STABILEO_MCP_WORKER_MAX_MB', 1536);
const ACTIVE = Math.max(1, num('STABILEO_MCP_MAX_ENGINES', Math.min(availableParallelism(), Math.floor((totalmem() / 1048576) * 0.7 / 600))));
const IDLE_MS = num('STABILEO_MCP_IDLE_S', 600) * 1000;
const KEEP_MS = num('STABILEO_MCP_KEEP_H', 24) * 3_600_000;
const WAIT_MS = num('STABILEO_MCP_WAIT_S', 45) * 1000;
const CALL_S = num('STABILEO_MCP_CALL_TIMEOUT_S', 120);
const MAX_SESSIONS = num('STABILEO_MCP_MAX_SESSIONS', 20_000);
const MAX_BODY = num('STABILEO_MCP_BODY_MB', 9) * 1048576;
const SESSION_DISK = num('STABILEO_MCP_SESSION_DISK_MB', 200) * 1048576;
const TOTAL_DISK = num('STABILEO_MCP_TOTAL_DISK_MB', 10_240) * 1048576;
const PER_MINUTE = num('STABILEO_MCP_REQUESTS_PER_MINUTE', 12_000);
const CALLS_WAITING = num('STABILEO_MCP_CALLS_WAITING', 8);
const BEAT_MS = num('STABILEO_MCP_KEEPALIVE_MS', 15_000);
const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05'];
const RECORD = 'stabileo-mcp-remote/1';

const stop = (why) => { process.stderr.write(`Stabileo MCP remote did not start: ${why}\n`); process.exit(1); };
if (!LOOPBACK && !PUBLIC_URL) stop('set STABILEO_MCP_PUBLIC_URL to the https address clients use; download links are made from it.');
if (!LOOPBACK && !TOKENS.length && !OPEN) stop('it would answer anyone who reaches it. Set STABILEO_MCP_TOKENS to the keys allowed, or STABILEO_MCP_OPEN=1 to serve everyone.');
if (TOKENS.some((t) => t.length < 24)) stop('each key in STABILEO_MCP_TOKENS needs 24 characters or more.');

const rootAt = text('STABILEO_MCP_ROOT', join(homedir(), '.stabileo-mcp-remote'));
mkdirSync(rootAt, { recursive: true, mode: 0o700 });
const ROOT = realpathSync(rootAt);
const found = readdirSync(ROOT);
if (found.length && !found.includes('stabileo-mcp-remote')) stop(`${ROOT} holds other files. Give STABILEO_MCP_ROOT an empty folder: this server deletes sessions in it.`);
writeFileSync(join(ROOT, 'stabileo-mcp-remote'), 'Sessions of the Stabileo MCP remote server. It creates and deletes the folders here.\n');
mkdirSync(join(ROOT, 'sessions'), { recursive: true, mode: 0o700 });
const SESSIONS = join(ROOT, 'sessions');
const baseUrl = () => PUBLIC_URL || `http://127.0.0.1:${http.address()?.port ?? PORT}`;
const keptFor = KEEP_MS >= 3_600_000 ? `${+(KEEP_MS / 3_600_000).toFixed(1)} hours` : `${Math.max(1, Math.round(KEEP_MS / 60_000))} minutes`;

process.stderr.on('error', () => { /* nobody reads the log: the server goes on */ });
/** What happened and how long it took: never an argument, an answer, a file name or an address. */
const log = (event, more = {}) => process.stderr.write(`${JSON.stringify({ t: new Date().toISOString(), event, ...more })}\n`);
const digest = (s) => createHash('sha256').update(s).digest();
const inside = (root, p) => { const r = relative(root, p); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };

/** One supervisor over stdio. Ids are its own and never repeat across the times a session is taken up: the supervisor tells by id whether a call it interrupted had been confirmed. */
class Engine {
  constructor(dir, filesUrl, onExit) {
    this.pending = new Map();
    this.seq = 0;
    this.run = randomBytes(6).toString('hex');
    this.gone = false;
    mkdirSync(join(dir, 'files'), { recursive: true, mode: 0o700 });
    const secret = [[join(dir, 'files') + sep, ''], [dir, 'the session']].map(([a, b]) => [JSON.stringify(a).slice(1, -1), b]);
    this.hide = (line) => secret.reduce((s, [a, b]) => s.replaceAll(a, b), line);
    const env = {
      PATH: process.env.PATH ?? '', HOME: dir, TMPDIR: dir, TMP: dir, TEMP: dir, ...(process.env.SYSTEMROOT ? { SYSTEMROOT: process.env.SYSTEMROOT } : {}),
      ...(process.env.STABILEO_MCP_WORKER ? { STABILEO_MCP_WORKER: process.env.STABILEO_MCP_WORKER } : {}),
      ...(process.env.STABILEO_APP_URL ? { STABILEO_APP_URL: process.env.STABILEO_APP_URL } : {}),
      STABILEO_LOCALE: text('STABILEO_LOCALE', 'en'), STABILEO_MCP_DIR: join(dir, 'files'), STABILEO_MCP_STATE_HOME: join(dir, 'state'),
      STABILEO_MCP_FILES_URL: filesUrl, STABILEO_MCP_KEPT_FOR: keptFor,
      STABILEO_MCP_CALL_TIMEOUT_S: String(CALL_S), STABILEO_MCP_WORKER_MAX_MB: String(WORKER_MB), STABILEO_MCP_WORKER_HEAP_MB: String(Math.round(WORKER_MB * 0.6)),
      STABILEO_MCP_FILE_MB: '16', STABILEO_MCP_SESSION_MB: '128',
    };
    this.child = spawn(process.execPath, [join(here, 'supervisor.mjs')], { env, stdio: ['pipe', 'pipe', 'ignore'], windowsHide: true });
    this.child.stdin.on('error', () => { /* it ended: `exit` answers what was pending */ });
    this.exited = new Promise((resolve) => {
      const end = () => { if (this.gone) return; this.gone = true; for (const p of this.pending.values()) p.done(null); this.pending.clear(); onExit?.(); resolve(); };
      this.child.once('exit', end);
      this.child.once('error', end);
    });
    let buf = '';
    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        let m;
        try { m = JSON.parse(this.hide(line)); } catch { continue; }
        this.take(m);
      }
    });
  }

  take(m) {
    if (m.id !== undefined && !m.method) {
      const p = this.pending.get(m.id);
      if (!p) return;
      this.pending.delete(m.id);
      p.done({ ...m, id: p.id });
    } else if (m.method === 'notifications/progress') {
      for (const p of this.pending.values()) if (p.token !== undefined && p.token === m.params?.progressToken) { p.note?.(m); break; }
    }
  }

  send(m) { if (!this.gone) this.child.stdin.write(`${JSON.stringify(m)}\n`); }

  /** The answer, or null when the process ended first or the request was cancelled. */
  request(msg, note) {
    if (this.gone) return Promise.resolve(null);
    const id = `${this.run}-${++this.seq}`;
    return new Promise((done) => { this.pending.set(id, { id: msg.id, token: msg.params?._meta?.progressToken, note, done }); this.send({ ...msg, id }); });
  }

  cancel(clientId, reason) {
    for (const [id, p] of this.pending) if (p.id === clientId) { this.pending.delete(id); this.send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id, ...(reason ? { reason } : {}) } }); p.done(null); return; }
  }

  async open(init) {
    const a = await this.request({ ...init, id: 'open' });
    if (a?.result) this.send({ jsonrpc: '2.0', method: 'notifications/initialized' });
    return a;
  }

  /** Ended through its input, as an assistant that closes would, so the supervisor stops its engine; forced only if it does not. */
  async close() {
    if (this.gone) return;
    this.child.stdin.end();
    const late = setTimeout(() => this.child.kill('SIGTERM'), 5000), last = setTimeout(() => this.child.kill('SIGKILL'), 15_000);
    await this.exited;
    clearTimeout(late); clearTimeout(last);
  }
}

// ---- The catalogue: what every client asks and no session changes.
const APPS = { extensions: { 'io.modelcontextprotocol/ui': { mimeTypes: ['text/html;profile=mcp-app'] } } };
const catalogue = { engine: null, ready: null, hello: null, tools: {} };
const showsApps = (init) => { const c = init.params?.capabilities ?? {}; return !!(c.extensions?.['io.modelcontextprotocol/ui'] ?? c.experimental?.['io.modelcontextprotocol/ui']) || /openai|chatgpt/i.test(init.params?.clientInfo?.name ?? ''); };

function openCatalogue() {
  return catalogue.ready ??= (async () => {
    const dir = join(ROOT, 'catalogue');
    rmSync(dir, { recursive: true, force: true });
    const engine = new Engine(dir, `${baseUrl()}/files/none`, () => { if (catalogue.engine === engine) { catalogue.engine = null; catalogue.ready = null; if (!closing) log('catalogue_ended'); } });
    catalogue.engine = engine;
    for (const [kind, capabilities] of [['apps', APPS], ['plain', {}]]) {
      const a = await engine.open({ jsonrpc: '2.0', method: 'initialize', params: { protocolVersion: PROTOCOLS[0], capabilities, clientInfo: { name: 'stabileo-remote', version: '1' } } });
      const t = await engine.request({ jsonrpc: '2.0', id: 't', method: 'tools/list', params: {} });
      if (!a?.result || !t?.result) { catalogue.ready = null; void engine.close(); throw new Error('the server process did not answer'); }
      catalogue.hello = a.result;
      catalogue.tools[kind] = t.result;
    }
  })();
}

// ---- Sessions.
const sessions = new Map();
const byToken = new Map();
const waiting = [];
let closing = false;
let engines = 0;

const keyOf = (id) => digest(id).toString('hex').slice(0, 40);
const dirOf = (s) => join(SESSIONS, s.key);

function remember(s) { sessions.set(s.key, s); byToken.set(s.token, s); }

function record(s) {
  mkdirSync(dirOf(s), { recursive: true, mode: 0o700 });
  const file = join(dirOf(s), 'session.json');
  writeFileSync(`${file}.tmp`, JSON.stringify({ format: RECORD, init: s.init, token: s.token, owner: s.owner, seen: s.seen }), { mode: 0o600 });
  renameSync(`${file}.tmp`, file);
  s.kept = true;
}

function takeUp() {
  for (const key of readdirSync(SESSIONS)) {
    if (!/^[0-9a-f]{40}$/.test(key)) continue;
    try {
      const r = JSON.parse(readFileSync(join(SESSIONS, key, 'session.json'), 'utf8'));
      if (r.format !== RECORD || !r.init || typeof r.token !== 'string') continue;
      remember({ key, token: r.token, init: r.init, owner: r.owner ?? null, seen: r.seen, busy: 0, running: new Map(), engine: null, starting: null, kept: true });
    } catch { /* a folder it could not finish: the next sweep finds it without a session */ }
  }
}

function newSession(init, owner) {
  if (sessions.size >= MAX_SESSIONS) {
    const old = [...sessions.values()].filter((s) => !s.kept && !s.busy).sort((a, b) => a.seen - b.seen)[0];
    if (!old) return null;
    forget(old);
  }
  const id = randomBytes(32).toString('base64url');
  const s = { key: keyOf(id), token: randomBytes(32).toString('base64url'), init, owner, seen: Date.now(), busy: 0, running: new Map(), engine: null, starting: null, kept: false };
  remember(s);
  return { id, s };
}

function forget(s) {
  sessions.delete(s.key);
  byToken.delete(s.token);
  s.ended = true;
  const clear = () => rmSync(dirOf(s), { recursive: true, force: true });
  if (s.engine) return s.engine.close().then(clear);
  clear();
  return Promise.resolve();
}

function rest(s) {
  const e = s.engine;
  if (!e) return Promise.resolve();
  s.resting = true;
  record(s);
  log('rest', { session: s.key.slice(0, 8) });
  return e.close();
}

/** A place for one more engine: a free one, else the one of the session idle for longest, else the first to come free. */
async function place() {
  if (engines < ACTIVE) { engines++; return true; }
  const idle = [...sessions.values()].filter((s) => s.engine && !s.busy && !s.resting).sort((a, b) => a.seen - b.seen)[0];
  if (idle) void rest(idle);
  return new Promise((resolve) => {
    const w = { resolve };
    w.timer = setTimeout(() => { const i = waiting.indexOf(w); if (i >= 0) waiting.splice(i, 1); resolve(false); }, WAIT_MS);
    waiting.push(w);
  });
}

function free() {
  const w = waiting.shift();
  if (w) { clearTimeout(w.timer); w.resolve(true); } else engines--;
}

async function engineOf(s) {
  if (s.resting && s.engine) await s.engine.exited;
  if (s.engine) return s.engine;
  return s.starting ??= (async () => {
    try {
      if (!(await place())) return 'busy';
      if (s.ended || closing) { free(); return null; }
      const t0 = Date.now();
      record(s);
      const e = new Engine(dirOf(s), `${baseUrl()}/files/${s.token}`, () => { if (s.engine === e) { s.engine = null; s.resting = false; } free(); });
      s.engine = e;
      const a = await e.open(s.init);
      if (!a?.result) { await e.close(); return null; }
      log('engine', { session: s.key.slice(0, 8), ms: Date.now() - t0, engines });
      return e;
    } finally { s.starting = null; }
  })();
}

function sizeOf(dir) {
  let n = 0;
  let names = [];
  try { names = readdirSync(dir, { withFileTypes: true }); } catch { return 0; }
  for (const d of names) { const p = join(dir, d.name); if (d.isDirectory()) n += sizeOf(p); else try { n += lstatSync(p).size; } catch { /* gone */ } }
  return n;
}

function sweep() {
  const now = Date.now();
  for (const s of [...sessions.values()]) {
    if (s.busy) continue;
    if (now - s.seen > KEEP_MS) { void forget(s); log('expired', { session: s.key.slice(0, 8) }); } else if (s.engine && !s.resting && now - s.seen > IDLE_MS) void rest(s);
  }
  for (const key of readdirSync(SESSIONS)) if (/^[0-9a-f]{40}$/.test(key) && !sessions.has(key)) { try { if (now - lstatSync(join(SESSIONS, key)).mtimeMs > 60_000) rmSync(join(SESSIONS, key), { recursive: true, force: true }); } catch { /* gone */ } }
  const kept = [...sessions.values()].filter((s) => s.kept).map((s) => ({ s, bytes: sizeOf(dirOf(s)) }));
  let total = kept.reduce((n, x) => n + x.bytes, 0);
  for (const x of kept.sort((a, b) => a.s.seen - b.s.seen)) {
    if (total <= TOTAL_DISK) break;
    if (x.s.busy || x.s.engine) continue;
    total -= x.bytes;
    void forget(x.s);
    log('dropped_for_space', { session: x.s.key.slice(0, 8) });
  }
}

// ---- HTTP.
const rates = new Map();
function tooMany(ip) {
  if (!PER_MINUTE) return false;
  const minute = Math.floor(Date.now() / 60_000);
  const r = rates.get(ip);
  if (!r || r.minute !== minute) { if (rates.size > 50_000) rates.clear(); rates.set(ip, { minute, n: 1 }); return false; }
  return ++r.n > PER_MINUTE;
}
function addressOf(req) {
  const hops = String(req.headers['x-forwarded-for'] ?? '').split(',').map((x) => x.trim()).filter(Boolean);
  return TRUSTED_PROXIES > 0 && hops.length ? hops[Math.max(0, hops.length - TRUSTED_PROXIES)] : req.socket.remoteAddress ?? '';
}

/** Which key a request carries: null when none is asked for, undefined when it is refused. */
function ownerOf(req) {
  if (!TOKENS.length) return null;
  const given = /^Bearer (.+)$/i.exec(req.headers.authorization ?? '')?.[1];
  if (!given) return undefined;
  const h = digest(given);
  const found = TOKENS.filter((t) => timingSafeEqual(digest(t), h))[0];
  return found ? digest(`owner:${found}`).toString('hex').slice(0, 16) : undefined;
}

const hostName = (h) => { try { return new URL(`http://${h}`).hostname; } catch { return ''; } };
const LOCAL_NAMES = new Set(['127.0.0.1', 'localhost', '[::1]', ...(PUBLIC_URL ? [new URL(PUBLIC_URL).hostname] : [])]);
function originAllowed(origin) {
  if (!origin || ORIGINS.has('*') || ORIGINS.has(origin)) return true;
  if (PUBLIC_URL && origin === new URL(PUBLIC_URL).origin) return true;
  try { return LOOPBACK && LOCAL_NAMES.has(new URL(origin).hostname); } catch { return false; }
}

function json(res, status, body, headers = {}) {
  if (res.headersSent) { res.end(); return; }
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}
const rpcError = (id, code, message) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } });
const toolRefusal = (id, message) => ({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: message }] } });

function bodyOf(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let n = 0;
    req.on('data', (c) => { n += c.length; if (n > MAX_BODY) { reject(Object.assign(new Error('too large'), { status: 413 })); req.pause(); } else parts.push(c); });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(parts).toString('utf8'))); } catch { reject(Object.assign(new Error('the body is not JSON'), { status: 400 })); } });
    req.on('error', reject);
  });
}

/** The answer as an event stream when the client reads one, so progress arrives and no proxy closes a long calculation for silence. */
function channel(req, res) {
  if (!/text\/event-stream/.test(req.headers.accept ?? '')) return { note: undefined, end: (m) => (m ? json(res, 200, m) : json(res, 202, undefined)) };
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store, no-transform', 'x-accel-buffering': 'no' });
  res.write(': stabileo\n\n');
  const beat = setInterval(() => res.write(': working\n\n'), BEAT_MS);
  res.on('close', () => clearInterval(beat));
  const event = (m) => { if (!res.writableEnded) res.write(`event: message\ndata: ${JSON.stringify(m)}\n\n`); };
  return { note: event, end: (m) => { clearInterval(beat); if (m) event(m); res.end(); } };
}

async function callTool(s, msg, req, res) {
  const out = channel(req, res);
  if (s.running.has(msg.id)) return out.end(rpcError(msg.id, -32600, 'A request with that id is still running.'));
  if (s.busy >= CALLS_WAITING) return out.end(toolRefusal(msg.id, `${s.busy} calls of this session are still running or waiting. Wait for them to end, then call again.`));
  const t0 = Date.now();
  let status = 'ok';
  s.busy++;
  s.running.set(msg.id, false);
  const cancelled = () => s.running.get(msg.id) === true;
  try {
    if (s.kept && sizeOf(dirOf(s)) > SESSION_DISK) { status = 'full'; return out.end(toolRefusal(msg.id, `The files of this session take more than ${Math.round(SESSION_DISK / 1048576)} MB. Download the ones to keep and start a new conversation.`)); }
    const e = await engineOf(s);
    if (e === 'busy') { status = 'busy'; return out.end(toolRefusal(msg.id, 'The server is busy with other calculations and this one did not start. Nothing changed. Try again in a minute.')); }
    if (cancelled()) { status = 'cancelled'; return out.end(null); }
    const a = e ? await e.request(msg, out.note) : null;
    if (a) { status = a.error || a.result?.isError ? 'refused' : 'ok'; return out.end(a); }
    if (cancelled()) { status = 'cancelled'; return out.end(null); }
    status = 'lost';
    return out.end(toolRefusal(msg.id, 'The calculation process stopped before it answered. The session\'s models are as they were after the last call that finished. Call again.'));
  } finally {
    s.busy--;
    s.running.delete(msg.id);
    s.seen = Date.now();
    if (waiting.length && !s.busy && s.engine && !s.resting) void rest(s);
    log('call', { session: s.key.slice(0, 8), tool: catalogue.tools.apps?.tools.some((t) => t.name === msg.params?.name) ? msg.params.name : 'unknown', ms: Date.now() - t0, status });
  }
}

async function post(req, res, owner) {
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) return json(res, 415, rpcError(null, -32600, 'Send application/json.'));
  let msg;
  try { msg = await bodyOf(req); } catch (e) { return json(res, e.status ?? 400, rpcError(null, -32700, e.message), { connection: 'close' }); }
  if (!msg || typeof msg !== 'object' || Array.isArray(msg) || msg.jsonrpc !== '2.0') return json(res, 400, rpcError(null, -32600, 'Send one JSON-RPC 2.0 message.'));
  const version = req.headers['mcp-protocol-version'];
  if (version && !PROTOCOLS.includes(version)) return json(res, 400, rpcError(msg.id, -32600, `Protocol version ${String(version).slice(0, 20)} is not spoken here: ${PROTOCOLS.join(', ')}.`));

  if (msg.method === 'initialize') {
    if (msg.id === undefined) return json(res, 400, rpcError(null, -32600, 'initialize needs an id.'));
    if (JSON.stringify(msg).length > 65_536) return json(res, 413, rpcError(msg.id, -32600, 'initialize is too large.'));
    await openCatalogue();
    const asked = msg.params?.protocolVersion;
    const protocolVersion = PROTOCOLS.includes(asked) ? asked : PROTOCOLS[0];
    const init = { jsonrpc: '2.0', method: 'initialize', params: { protocolVersion, capabilities: msg.params?.capabilities ?? {}, clientInfo: { name: String(msg.params?.clientInfo?.name ?? 'client').slice(0, 100), version: String(msg.params?.clientInfo?.version ?? '0').slice(0, 50) } } };
    const made = newSession(init, owner);
    if (!made) return json(res, 503, rpcError(msg.id, -32000, 'The server is full. Try again later.'), { 'retry-after': '120' });
    return json(res, 200, { jsonrpc: '2.0', id: msg.id, result: { ...catalogue.hello, protocolVersion } }, { 'mcp-session-id': made.id });
  }

  const id = req.headers['mcp-session-id'];
  if (!id) return json(res, 400, rpcError(msg.id, -32000, 'Start with initialize, then send its Mcp-Session-Id.'));
  const s = sessions.get(keyOf(String(id)));
  if (!s || s.owner !== owner) return json(res, 404, rpcError(msg.id, -32001, 'That session ended. Start a new one with initialize.'));
  s.seen = Date.now();

  if (msg.id === undefined || !msg.method) {
    const target = msg.params?.requestId;
    if (msg.method === 'notifications/cancelled' && s.running.has(target)) { s.running.set(target, true); s.engine?.cancel(target, msg.params?.reason); }
    return json(res, 202, undefined);
  }
  if (msg.method === 'ping') return json(res, 200, { jsonrpc: '2.0', id: msg.id, result: {} });
  if (msg.method === 'tools/call') { await openCatalogue(); return callTool(s, msg, req, res); }
  await openCatalogue();
  if (msg.method === 'tools/list') return json(res, 200, { jsonrpc: '2.0', id: msg.id, result: catalogue.tools[showsApps(s.init) ? 'apps' : 'plain'] });
  const a = await catalogue.engine?.request(msg);
  return a ? json(res, 200, a) : json(res, 503, rpcError(msg.id, -32000, 'The server is starting again. Try once more.'), { 'retry-after': '2' });
}

const TYPES = { '.pdf': 'application/pdf', '.svg': 'image/svg+xml', '.html': 'text/html; charset=utf-8', '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.ded': 'application/json' };

/** A file of a session, always as a download: what it holds is the client's, and must never run as a page of this address. */
function download(req, res, path) {
  const missing = () => json(res, 404, { error: 'There is no such file, or its session has ended.' });
  const [, , token, ...rest] = path.split('/');
  const s = byToken.get(token ?? '');
  let names;
  try { names = rest.map(decodeURIComponent); } catch { return missing(); }
  if (!s || !names.length || names.some((n) => !n || n.startsWith('.') || /[/\\\0]/.test(n))) return missing();
  const files = join(dirOf(s), 'files');
  const file = join(files, ...names);
  let fd;
  try {
    if (!lstatSync(file).isFile() || !inside(realpathSync(files), realpathSync(file))) return missing();
    fd = openSync(file, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const st = fstatSync(fd);
    const name = basename(file);
    res.writeHead(200, {
      'content-type': TYPES[/\.[a-z]+$/i.exec(name)?.[0].toLowerCase()] ?? 'application/octet-stream', 'content-length': st.size,
      'content-disposition': `attachment; filename="${name.replace(/[^\x20-\x7e]|["\\]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)}`,
      'content-security-policy': "default-src 'none'; sandbox", 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'referrer-policy': 'no-referrer', 'x-robots-tag': 'noindex',
    });
    if (req.method === 'HEAD') { closeSync(fd); res.end(); return; }
    const stream = createReadStream('', { fd, end: Math.max(0, st.size - 1) });
    stream.on('error', () => res.destroy());
    res.on('close', () => stream.destroy());
    stream.pipe(res);
  } catch { if (fd !== undefined) { try { closeSync(fd); } catch { /* closed */ } } missing(); }
}

async function handle(req, res) {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/health') return json(res, closing ? 503 : 200, { ok: !closing, version: catalogue.hello?.serverInfo?.version ?? null });
  if (LOOPBACK && !LOCAL_NAMES.has(hostName(req.headers.host ?? ''))) return json(res, 403, { error: 'That host name is not served here.' });
  if (closing) return json(res, 503, rpcError(null, -32000, 'The server is restarting.'), { 'retry-after': '10' });
  if (tooMany(addressOf(req))) return json(res, 429, rpcError(null, -32000, 'Too many requests in a minute.'), { 'retry-after': '30' });
  if (path.startsWith('/files/') && (req.method === 'GET' || req.method === 'HEAD')) return download(req, res, path);
  if (path !== '/mcp') return json(res, 404, { error: 'The MCP endpoint is /mcp.' });
  const origin = req.headers.origin;
  if (!originAllowed(origin)) return json(res, 403, rpcError(null, -32000, 'That origin is not allowed.'));
  if (origin) { res.setHeader('access-control-allow-origin', origin); res.setHeader('vary', 'Origin'); res.setHeader('access-control-expose-headers', 'mcp-session-id, www-authenticate'); }
  if (req.method === 'OPTIONS') { res.writeHead(204, { 'access-control-allow-methods': 'POST, DELETE, OPTIONS', 'access-control-allow-headers': 'content-type, accept, authorization, mcp-session-id, mcp-protocol-version, last-event-id', 'access-control-max-age': '600' }); return res.end(); }
  const owner = ownerOf(req);
  if (owner === undefined) return json(res, 401, rpcError(null, -32000, 'This server asks for a key: Authorization: Bearer <key>.'), { 'www-authenticate': 'Bearer' });
  if (req.method === 'POST') return post(req, res, owner);
  if (req.method === 'DELETE') {
    const s = sessions.get(keyOf(String(req.headers['mcp-session-id'] ?? '')));
    if (!s || s.owner !== owner) return json(res, 404, rpcError(null, -32001, 'That session ended.'));
    await forget(s);
    return json(res, 204, undefined);
  }
  return json(res, 405, rpcError(null, -32000, 'Answers come with each POST: there is no separate stream.'), { allow: 'POST, DELETE, OPTIONS' });
}

const http = createServer({ requestTimeout: 60_000, headersTimeout: 20_000, maxHeaderSize: 16_384 }, (req, res) => {
  res.setHeader('x-content-type-options', 'nosniff');
  handle(req, res).catch((e) => { log('error', { kind: e?.code ?? e?.name ?? 'error' }); if (!res.headersSent) json(res, 500, rpcError(null, -32603, 'The server failed to answer.')); else res.destroy(); });
});

async function shutdown() {
  if (closing) return;
  closing = true;
  log('stopping');
  http.close();
  const until = Date.now() + num('STABILEO_MCP_DRAIN_S', 25) * 1000;
  while ([...sessions.values()].some((s) => s.busy) && Date.now() < until) await new Promise((r) => setTimeout(r, 100));
  await Promise.all([...sessions.values()].map((s) => rest(s)).concat(catalogue.engine?.close() ?? []));
  for (const s of sessions.values()) if (s.kept) record(s);
  process.exit(0);
}
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => void shutdown());

takeUp();
http.on('error', (e) => stop(e.message));
http.listen(PORT, HOST, () => {
  setInterval(sweep, Math.max(250, Math.min(15_000, IDLE_MS / 2, KEEP_MS / 2))).unref();
  openCatalogue().then(() => log('ready', { url: `${baseUrl()}/mcp`, version: catalogue.hello.serverInfo.version, engines: ACTIVE, keys: TOKENS.length, sessions: sessions.size }), (e) => stop(e.message));
});
