#!/usr/bin/env node
// Stabileo MCP Local behind a supervisor. The supervisor speaks MCP (newline-delimited JSON-RPC over
// stdio) with the assistant and never computes: it passes every message to a worker, the server in
// server.js, and back. The worker keeps the session's models in a private state folder after every
// finished call (src/lib/mcp/persist.ts). When a running call is cancelled, runs past its time limit,
// takes more memory than allowed, or the worker stops on its own, the supervisor kills the worker,
// starts a new one on the same state, sends again the calls that had not started, and answers the
// interrupted one with what happened (a cancelled call gets no answer, as the protocol asks). The
// interrupted call's changes are not kept and none of its results is given. Node built-ins only.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, readdirSync, statSync, unlinkSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const WORKER = process.env.STABILEO_MCP_WORKER ?? join(here, 'server.js');
const num = (name, fallback) => { const v = Number(process.env[name]); return Number.isFinite(v) && v > 0 ? v : fallback; };
const CALL_TIMEOUT_MS = num('STABILEO_MCP_CALL_TIMEOUT_S', 600) * 1000;
const MAX_WORKER_MB = num('STABILEO_MCP_WORKER_MAX_MB', 4096);
const HEAP_MB = num('STABILEO_MCP_WORKER_HEAP_MB', 2048);
const CRASHES_PER_MINUTE = num('STABILEO_MCP_CRASHES_PER_MINUTE', 5);

const passthrough = process.argv.slice(2).filter((a) => a.startsWith('--'));
if (passthrough.length) {
  const r = spawn(process.execPath, [WORKER, ...passthrough], { stdio: 'inherit' });
  r.on('exit', (code) => process.exit(code ?? 1));
} else {
  run();
}

function log(m) { process.stderr.write(`[stabileo-mcp supervisor] ${m}\n`); }

/** State folders of supervisors that are gone, left by a crash of the supervisor itself. */
function pruneOldStates() {
  for (const d of readdirSync(tmpdir())) {
    if (!d.startsWith('stabileo-mcp-state-')) continue;
    const p = join(tmpdir(), d);
    try {
      const owner = Number(readFileSync(join(p, 'owner'), 'utf8'));
      let alive = false;
      try { process.kill(owner, 0); alive = true; } catch (e) { alive = e.code === 'EPERM'; }
      if (!alive && Date.now() - statSync(p).mtimeMs > 60_000) rmSync(p, { recursive: true, force: true });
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

/** The temporary files a killed worker can leave in the user's folder (files.ts names them .<name>.<pid>.<hex>.tmp). */
function removeTemporaries(root, pid) {
  if (!root || !existsSync(root)) return 0;
  let n = 0;
  const walk = (dir, depth) => {
    let entries = [];
    try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const d of entries) {
      const p = join(dir, d.name);
      if (d.isDirectory() && !d.isSymbolicLink() && depth < 4) walk(p, depth + 1);
      else if (d.isFile() && d.name.startsWith('.') && d.name.endsWith('.tmp') && d.name.includes(`.${pid}.`)) { try { unlinkSync(p); n++; } catch { /* gone */ } }
    }
  };
  walk(root, 0);
  return n;
}

function run() {
  pruneOldStates();
  const state = mkdtempSync(join(tmpdir(), 'stabileo-mcp-state-'));
  writeFileSync(join(state, 'owner'), String(process.pid));
  const env = { ...process.env, STABILEO_MCP_STATE_DIR: state };

  let worker = null;
  let initialize = null;
  let initialized = null;
  let swallow = new Set();
  const pending = new Map();
  const toolQueue = [];
  const cancelled = new Set();
  const restarts = [];
  let timer = null;
  let watch = null;
  let stopping = false;
  let filesRoot = null;

  const toClient = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
  const toWorker = (msg) => { if (worker?.stdin.writable) worker.stdin.write(`${JSON.stringify(msg)}\n`); };

  function running() { return toolQueue.length ? toolQueue[0] : null; }

  function armRunning() {
    clearTimeout(timer);
    clearInterval(watch);
    const id = running();
    if (id === null || !worker) return;
    const started = Date.now();
    pending.get(id).started = started;
    timer = setTimeout(() => restart('timeout', `the call ran for more than ${CALL_TIMEOUT_MS / 1000} s (STABILEO_MCP_CALL_TIMEOUT_S)`), CALL_TIMEOUT_MS);
    const pid = worker.pid;
    watch = setInterval(() => {
      const mb = rssMb(pid);
      if (mb !== null && mb > MAX_WORKER_MB) restart('memory', `the engine process took ${Math.round(mb)} MB, more than the ${MAX_WORKER_MB} MB allowed (STABILEO_MCP_WORKER_MAX_MB)`);
    }, 500);
  }

  function settle(id) {
    pending.delete(id);
    const i = toolQueue.indexOf(id);
    if (i >= 0) toolQueue.splice(i, 1);
    cancelled.delete(id);
    if (i === 0) armRunning();
  }

  function start() {
    const child = spawn(process.execPath, [`--max-old-space-size=${HEAP_MB}`, WORKER], { env, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    worker = child;
    let buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (d) => {
      buf += d;
      let i;
      while ((i = buf.indexOf('\n')) >= 0) {
        const line = buf.slice(0, i); buf = buf.slice(i + 1);
        if (!line.trim()) continue;
        let msg;
        try { msg = JSON.parse(line); } catch { process.stdout.write(`${line}\n`); continue; }
        if (msg.id !== undefined && (msg.result !== undefined || msg.error !== undefined)) {
          if (swallow.has(msg.id)) { swallow.delete(msg.id); continue; }
          if (!pending.has(msg.id)) continue;
          const drop = cancelled.has(msg.id);
          settle(msg.id);
          if (!drop) toClient(msg);
        } else {
          toClient(msg);
        }
      }
    });
    child.stderr.setEncoding('utf8');
    child.stderr.on('data', (d) => process.stderr.write(d));
    child.on('exit', (code, signal) => {
      if (child !== worker || stopping) return;
      restart('crash', `the engine process stopped unexpectedly (${signal ? `signal ${signal}` : `exit code ${code}`})`);
    });
    log(`worker pid ${child.pid}`);
    return child;
  }

  function sendAgain() {
    if (initialize) {
      const id = `supervisor-init-${Date.now()}`;
      swallow.add(id);
      toWorker({ ...initialize, id });
      if (initialized) toWorker(initialized);
    }
    for (const [, p] of pending) toWorker(p.msg);
    armRunning();
  }

  function restart(kind, why) {
    if (stopping) return;
    clearTimeout(timer);
    clearInterval(watch);
    const old = worker;
    worker = null;
    const id = running();
    if (old) {
      old.removeAllListeners('exit');
      try { old.kill('SIGKILL'); } catch { /* already gone */ }
      const n = removeTemporaries(filesRoot, old.pid);
      if (n) log(`removed ${n} unfinished file(s) of process ${old.pid}`);
    }
    if (id !== null) {
      const p = pending.get(id);
      const wasCancelled = cancelled.has(id);
      settle(id);
      if (!wasCancelled) {
        const kept = lastDone() === String(id);
        const text = kept
          ? `${callName(p)} finished and its changes to the session's models were kept, but its answer was lost: ${why}. Ask for what you need again (list_models, get_model, the results); results are computed again.`
          : `${callName(p)} was stopped: ${why}. Nothing it computed is given, and nothing it changed was kept: the session's models are as they were before it, with their undo history. The engine process was restarted; the next call works as usual (results are computed again).`;
        toClient({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text }] } });
      }
      log(`${kind}: ${callName(p)} interrupted; ${why}`);
    } else {
      log(`${kind}: ${why}`);
    }
    for (const c of [...cancelled]) if (pending.has(c)) settle(c);
    let delay = 0;
    if (kind === 'crash') {
      const now = Date.now();
      restarts.push(now);
      while (restarts.length && now - restarts[0] > 60_000) restarts.shift();
      if (restarts.length > CRASHES_PER_MINUTE) delay = Math.min(30_000, 1000 * 2 ** (restarts.length - CRASHES_PER_MINUTE - 1));
    }
    if (delay) log(`the engine process stopped ${restarts.length} times in a minute: the next one starts in ${delay / 1000} s; calls wait for it`);
    const again = () => { if (stopping) return; start(); sendAgain(); };
    if (delay) setTimeout(again, delay); else again();
  }

  /** The request id of the last call whose changes the worker kept (persist.ts writes it with the state). */
  function lastDone() {
    try { const d = JSON.parse(readFileSync(join(state, 'session.json'), 'utf8')).done; return d === undefined ? null : String(d); } catch { return null; }
  }

  function callName(p) { return p?.msg?.params?.name ?? p?.msg?.method ?? 'a call'; }

  function shutdown(code = 0) {
    if (stopping) return;
    stopping = true;
    clearTimeout(timer);
    clearInterval(watch);
    try { worker?.kill('SIGKILL'); } catch { /* gone */ }
    if (worker) removeTemporaries(filesRoot, worker.pid);
    rmSync(state, { recursive: true, force: true });
    process.exit(code);
  }

  const docs = join(homedir(), 'Documents');
  filesRoot = process.env.STABILEO_MCP_DIR?.trim() || join(existsSync(docs) ? docs : homedir(), 'Stabileo MCP');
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
      try { msg = JSON.parse(line); } catch { if (worker) worker.stdin.write(`${line}\n`); continue; }
      if (msg.method === 'initialize' && msg.id !== undefined) initialize = msg;
      if (msg.method === 'notifications/initialized') initialized = msg;
      if (msg.method === 'notifications/cancelled') {
        const target = msg.params?.requestId;
        if (pending.has(target)) {
          cancelled.add(target);
          if (running() === target) { restart('cancelled', 'the assistant cancelled it'); continue; }
        }
        toWorker(msg);
        continue;
      }
      if (msg.id !== undefined && msg.method) {
        pending.set(msg.id, { msg });
        if (msg.method === 'tools/call') { toolQueue.push(msg.id); if (toolQueue.length === 1) armRunning(); }
      }
      toWorker(msg);
    }
  });
  process.stdin.on('end', () => shutdown(0));
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => shutdown(0));
  process.on('exit', () => { try { worker?.kill('SIGKILL'); } catch { /* gone */ } rmSync(state, { recursive: true, force: true }); });
}
