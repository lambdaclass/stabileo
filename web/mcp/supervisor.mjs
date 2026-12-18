#!/usr/bin/env node
// Stabileo MCP Local behind a supervisor. The supervisor speaks MCP (newline-delimited JSON-RPC over
// stdio) with the assistant and never computes. It keeps the tool calls in its own queue and hands
// the worker (the server in server.js) one at a time; every other message goes through at once.
// The worker keeps the session in a private state folder after every finished call
// (src/lib/mcp/persist.ts). A queued call that is cancelled is dropped from the queue and never runs.
// When the running call is cancelled, runs past its time limit, the worker takes more memory than
// allowed, or the worker stops on its own, the supervisor kills the worker, waits until it has ended,
// starts the next generation on the same state, and tells the interrupted call what happened (a
// cancelled call gets no answer, as the protocol asks). Messages of an earlier generation are ignored.
// A cancelled call that the worker had already kept is undone (session.prev.json, and the files it
// created removed). Node built-ins only.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, statSync, unlinkSync, existsSync, readFileSync, writeFileSync, renameSync, lstatSync, realpathSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname, basename, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WORKER = process.env.STABILEO_MCP_WORKER ?? join(here, 'server.js');
const num = (name, fallback) => { const v = Number(process.env[name]); return Number.isFinite(v) && v > 0 ? v : fallback; };
const CALL_TIMEOUT_MS = num('STABILEO_MCP_CALL_TIMEOUT_S', 600) * 1000;
const MAX_WORKER_MB = num('STABILEO_MCP_WORKER_MAX_MB', 4096);
const HEAP_MB = num('STABILEO_MCP_WORKER_HEAP_MB', 2048);
const CRASHES_PER_MINUTE = num('STABILEO_MCP_CRASHES_PER_MINUTE', 5);
const EXIT_WAIT_MS = 10_000;

const passthrough = process.argv.slice(2).filter((a) => a.startsWith('--'));
if (passthrough.length) {
  const r = spawn(process.execPath, [WORKER, ...passthrough], { stdio: 'inherit' });
  r.on('exit', (code) => process.exit(code ?? 1));
} else {
  run();
}

function log(m) { process.stderr.write(`[stabileo-mcp supervisor] ${m}\n`); }

process.stdout.on('error', () => process.exit(0));

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

/** State folders of supervisors that are gone, left by a crash of the supervisor itself. */
function pruneOldStates() {
  for (const d of readdirSync(tmpdir())) {
    if (!d.startsWith('stabileo-mcp-state-')) continue;
    const p = join(tmpdir(), d);
    try {
      const owner = Number(readFileSync(join(p, 'owner'), 'utf8'));
      if (!alive(owner) && Date.now() - statSync(p).mtimeMs > 60_000) rmSync(p, { recursive: true, force: true });
    } catch { /* not ours to judge */ }
  }
}

/** The resident memory of a process in MB, or null where it cannot be read. */
function rssMb(pid) {
  try {
    if (process.platform === 'linux') {
      const m = readFileSync(`/proc/${pid}/status`, 'utf8').match(/VmRSS:\s+(\d+) kB/);
      return m ? Number(m[1]) / 1024 : null;
    }
    if (process.platform === 'darwin') return Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' }).trim()) / 1024;
    if (process.platform === 'win32') {
      const line = execFileSync('tasklist', ['/FI', `PID eq ${pid}`, '/FO', 'CSV', '/NH'], { encoding: 'utf8' });
      const kb = line.split('","').at(-1)?.replace(/[^\d]/g, '');
      return kb ? Number(kb) / 1024 : null;
    }
  } catch { /* the process is gone */ }
  return null;
}

const inside = (root, p) => { const r = relative(root, p); return r !== '' && !r.startsWith('..') && !isAbsolute(r); };

function run() {
  pruneOldStates();
  const state = mkdtempSync(join(tmpdir(), 'stabileo-mcp-state-'));
  writeFileSync(join(state, 'owner'), String(process.pid));
  const env = { ...process.env, STABILEO_MCP_STATE_DIR: state };
  const docs = join(homedir(), 'Documents');
  const filesRoot = process.env.STABILEO_MCP_DIR?.trim() || join(existsSync(docs) ? docs : homedir(), 'Stabileo MCP');
  log(`state folder ${state}`);

  let worker = null;
  let generation = 0;
  let initialize = null;
  let initialized = null;
  const swallow = new Set();
  const pending = new Map();
  const queue = [];
  let inFlight = null;
  const restarts = [];
  let timer = null;
  let watch = null;
  let stopping = false;
  let restarting = false;
  let ready = false;

  const toClient = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
  const toWorker = (msg) => { if (worker && !restarting && worker.stdin.writable) worker.stdin.write(`${JSON.stringify(msg)}\n`); };
  const callName = (p) => p?.msg?.params?.name ?? p?.msg?.method ?? 'a call';

  function readState(f) { try { return JSON.parse(readFileSync(join(state, f), 'utf8')); } catch { return null; } }

  /** The temporaries a worker wrote down before making them (files.ts), removed when they are still there and inside the folder. */
  function removeTemporaries(pid) {
    const dir = join(state, 'temporaries');
    let n = 0;
    let records = [];
    try { records = readdirSync(dir); } catch { return 0; }
    for (const r of records) {
      if (!r.startsWith(`${pid}-`)) continue;
      try {
        const { pid: owner, path } = JSON.parse(readFileSync(join(dir, r), 'utf8'));
        const name = typeof path === 'string' ? basename(path) : '';
        if (owner === pid && name.startsWith('.') && name.endsWith('.tmp') && name.includes(`.${pid}.`)) {
          const st = lstatSync(path, { throwIfNoEntry: false });
          if (st?.isFile() && inside(realpathSync(filesRoot), realpathSync(path))) { unlinkSync(path); n++; }
        }
      } catch { /* already gone, or not a file this session can prove it made */ }
      try { unlinkSync(join(dir, r)); } catch { /* gone */ }
    }
    return n;
  }

  /** A cancelled call the worker had already kept: the state before it put back, and the files it created removed. */
  function undoKept(id) {
    const s = readState('session.json');
    if (!s || String(s.done) !== String(id)) return null;
    const removed = [];
    for (const f of s.done_files?.created ?? []) { try { if (inside(realpathSync(filesRoot), realpathSync(f))) { unlinkSync(f); removed.push(f); } } catch { /* gone */ } }
    if (existsSync(join(state, 'session.prev.json'))) renameSync(join(state, 'session.prev.json'), join(state, 'session.json'));
    else rmSync(join(state, 'session.json'), { force: true });
    return { removed, replaced: s.done_files?.replaced ?? [] };
  }

  function arm() {
    clearTimeout(timer);
    clearInterval(watch);
    if (inFlight === null || !worker) return;
    const gen = generation;
    timer = setTimeout(() => { if (gen === generation) restart('timeout', `the call ran for more than ${CALL_TIMEOUT_MS / 1000} s (STABILEO_MCP_CALL_TIMEOUT_S)`); }, CALL_TIMEOUT_MS);
    const pid = worker.pid;
    watch = setInterval(() => {
      if (gen !== generation) return;
      const mb = rssMb(pid);
      if (mb !== null && mb > MAX_WORKER_MB) restart('memory', `the engine process took ${Math.round(mb)} MB, more than the ${MAX_WORKER_MB} MB allowed (STABILEO_MCP_WORKER_MAX_MB)`);
    }, 500);
  }

  /** The next queued tool call to the worker, when none is running. */
  function pump() {
    if (inFlight !== null || restarting || !ready || !worker || !queue.length) return;
    inFlight = queue.shift();
    toWorker(pending.get(inFlight).msg);
    arm();
  }

  function settle(id) {
    pending.delete(id);
    const q = queue.indexOf(id);
    if (q >= 0) queue.splice(q, 1);
    if (inFlight === id) { inFlight = null; clearTimeout(timer); clearInterval(watch); }
  }

  function start() {
    const gen = ++generation;
    ready = false;
    const child = spawn(process.execPath, [`--max-old-space-size=${HEAP_MB}`, WORKER], { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    worker = child;
    child.stdin.on('error', () => { /* the worker is gone; what it did not read is sent again to the next one */ });
    let buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      if (gen !== generation || restarting) return;
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined)) {
          if (swallow.has(msg.id)) { swallow.delete(msg.id); ready = true; pump(); continue; }
          if (!pending.has(msg.id)) continue;
          if (initialize && msg.id === initialize.id) ready = true;
          const wasInFlight = inFlight === msg.id;
          settle(msg.id);
          toClient(msg);
          if (wasInFlight || ready) pump();
        } else {
          toClient(msg);
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => process.stderr.write(d));
    child.on('exit', (code, signal) => {
      if (gen !== generation || stopping || restarting) return;
      restart('crash', `the engine process stopped unexpectedly (${signal ? `signal ${signal}` : `exit code ${code}`})`);
    });
    log(`worker pid ${child.pid} (generation ${gen})`);
    if (initialize) {
      const id = `supervisor-init-${gen}`;
      swallow.add(id);
      child.stdin.write(`${JSON.stringify({ ...initialize, id })}\n`);
      if (initialized) child.stdin.write(`${JSON.stringify(initialized)}\n`);
    }
    for (const [, p] of pending) if (p.msg.method !== 'tools/call') child.stdin.write(`${JSON.stringify(p.msg)}\n`);
    pump();
  }

  function ended(child) {
    return new Promise((resolve) => {
      if (child.exitCode !== null || child.signalCode !== null) return resolve(true);
      const t = setTimeout(() => resolve(!alive(child.pid)), EXIT_WAIT_MS);
      child.once('exit', () => { clearTimeout(t); resolve(true); });
    });
  }

  async function restart(kind, why, cancelled = false) {
    if (stopping || restarting) return;
    restarting = true;
    clearTimeout(timer);
    clearInterval(watch);
    const old = worker;
    const id = inFlight;
    if (old) { try { old.kill('SIGKILL'); } catch { /* already gone */ } }
    const gone = old ? await ended(old) : true;
    if (!gone) log(`process ${old.pid} did not end within ${EXIT_WAIT_MS / 1000} s; the next generation starts anyway`);
    if (old) { const n = removeTemporaries(old.pid); if (n) log(`removed ${n} unfinished file(s) written down by process ${old.pid}`); }
    if (id !== null) {
      const p = pending.get(id);
      settle(id);
      if (cancelled) {
        const undone = undoKept(id);
        if (undone) log(`${callName(p)} had finished when it was cancelled: its changes to the models were undone${undone.removed.length ? `, files it created removed (${undone.removed.join(', ')})` : ''}${undone.replaced.length ? `; files it replaced keep their new content (${undone.replaced.join(', ')})` : ''}`);
      } else {
        const kept = String(readState('session.json')?.done) === String(id);
        const text = kept
          ? `${callName(p)} finished and its changes to the session's models were kept, but its answer was lost: ${why}. Ask for what you need again (list_models, get_model, the results); results are computed again.`
          : `${callName(p)} was stopped: ${why}. Nothing it computed is given, and nothing it changed was kept: the session's models are as they were before it, with their undo history. The engine process was restarted; the next call works as usual (results are computed again).`;
        toClient({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text }] } });
      }
      log(`${kind}: ${callName(p)} interrupted; ${why}`);
    } else {
      log(`${kind}: ${why}`);
    }
    let delay = 0;
    if (kind === 'crash') {
      const now = Date.now();
      restarts.push(now);
      while (restarts.length && now - restarts[0] > 60_000) restarts.shift();
      if (restarts.length > CRASHES_PER_MINUTE) delay = Math.min(30_000, 1000 * 2 ** (restarts.length - CRASHES_PER_MINUTE - 1));
    }
    if (delay) log(`the engine process stopped ${restarts.length} times in a minute: the next one starts in ${delay / 1000} s; calls wait for it`);
    if (delay) await new Promise((r) => setTimeout(r, delay));
    restarting = false;
    if (!stopping) start();
  }

  function shutdown(code = 0) {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    clearInterval(watch);
    const w = worker;
    try { w?.kill('SIGKILL'); } catch { /* gone */ }
    const finish = () => { if (w) removeTemporaries(w.pid); rmSync(state, { recursive: true, force: true }); process.exit(code); };
    if (w) ended(w).then(finish); else finish();
  }

  start();

  let inBuf = '';
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (d) => {
    inBuf += d;
    let i;
    while ((i = inBuf.indexOf('\n')) >= 0) {
      const line = inBuf.slice(0, i); inBuf = inBuf.slice(i + 1);
      if (!line.trim()) continue;
      let msg;
      try { msg = JSON.parse(line); } catch { continue; }
      if (msg.method === 'initialize' && msg.id !== undefined) initialize = msg;
      if (msg.method === 'notifications/initialized') initialized = msg;
      if (msg.method === 'notifications/cancelled') {
        const target = msg.params?.requestId;
        if (inFlight !== null && String(inFlight) === String(target)) { restart('cancelled', 'the assistant cancelled it', true); continue; }
        const queued = queue.find((q) => String(q) === String(target));
        if (queued !== undefined) { const p = pending.get(queued); settle(queued); log(`${callName(p)} was cancelled before it started: it will not run`); continue; }
        toWorker(msg);
        continue;
      }
      if (msg.id !== undefined && msg.method) {
        pending.set(msg.id, { msg });
        if (msg.method === 'tools/call') { queue.push(msg.id); pump(); continue; }
      }
      toWorker(msg);
    }
  });
  process.stdin.on('end', () => shutdown(0));
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => shutdown(0));
  process.on('exit', () => { try { worker?.kill('SIGKILL'); } catch { /* gone */ } try { rmSync(state, { recursive: true, force: true }); } catch { /* gone */ } });
}
