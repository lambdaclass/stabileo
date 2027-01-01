#!/usr/bin/env node
// Stabileo MCP Local behind a supervisor. The supervisor speaks MCP (newline-delimited JSON-RPC over
// stdio) with the assistant and never computes. It keeps the tool calls in its own queue and hands
// the worker (the server in server.js) one at a time; every other message goes through at once.
// The worker confirms the session in a private state folder after every finished call
// (src/lib/mcp/persist.ts). A queued call that is cancelled never runs. When the running call is
// cancelled, runs past its time limit, the worker takes more memory than allowed, or the worker stops
// on its own, the supervisor stops the worker and starts the next generation on the same state only
// once the previous one has ended: until then no call runs and every call is told the session needs
// recovery. Only the current generation may confirm (the `generation` file). Nothing is undone: what
// an interrupted call did (confirmed, or files it had already written) is told, by request id, in the
// answer or in `supervisor_notices` of the next answer. The session lasts as long as the supervisor:
// it never looks at other folders, nor at sessions that ended before it started. Node built-ins only.
import { spawn, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, rmSync, readdirSync, unlinkSync, existsSync, readFileSync, writeFileSync, lstatSync, realpathSync } from 'node:fs';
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
const EXIT_WAIT_MS = num('STABILEO_MCP_EXIT_WAIT_MS', 10_000);
const STOP_SIGNAL = process.env.STABILEO_MCP_STOP_SIGNAL || 'SIGKILL';
const OWNER_FORMAT = 'stabileo-mcp-supervisor/1';

let onStdoutGone = () => process.exit(0);
process.stdout.on('error', () => onStdoutGone());
process.stderr.on('error', () => { /* nobody reads the diagnostics: the session goes on */ });

const passthrough = process.argv.slice(2).filter((a) => a.startsWith('--'));
if (process.argv[2] === 'remote') {
  await import('./remote.mjs');
} else if (passthrough.length) {
  const r = spawn(process.execPath, [WORKER, ...passthrough], { stdio: 'inherit' });
  r.on('exit', (code) => process.exit(code ?? 1));
} else {
  run();
}

function log(m) { process.stderr.write(`[stabileo-mcp supervisor] ${m}\n`); }

function alive(pid) { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } }

/** Writes into the new state folder who made it and the folder's own identity, and returns that identity. */
function claimState(state) {
  const st = lstatSync(state, { bigint: true });
  const me = { format: OWNER_FORMAT, pid: process.pid, ino: String(st.ino), dev: String(st.dev) };
  writeFileSync(join(state, 'owner'), JSON.stringify(me), { mode: 0o600 });
  return me;
}

/**
 * The state folder a session is to be kept in after this process ends (STABILEO_MCP_STATE_HOME, for the
 * remote gateway): made, or taken up again where it was left, with the generation it had reached. A
 * folder that is not one of ours is refused. Whoever sets it runs one supervisor at a time on it.
 */
function openKept(path) {
  mkdirSync(path, { recursive: true, mode: 0o700 });
  if (!lstatSync(path).isDirectory()) throw new Error(`${path} is not a folder`);
  const names = readdirSync(path);
  if (names.length) {
    let o = null;
    try { o = JSON.parse(readFileSync(join(path, 'owner'), 'utf8')); } catch { o = null; }
    if (o?.format !== OWNER_FORMAT) throw new Error(`${path} holds files that are not a session of this server`);
  }
  let last = 0;
  try { last = Number(readFileSync(join(path, 'generation'), 'utf8').match(/\d+/)?.[0] ?? 0); } catch { last = 0; }
  return { last, resumed: existsSync(join(path, 'session.json')) };
}

/**
 * Why the folder at `state` cannot be proved to be the one this supervisor made, or null when it can: the same
 * real folder (device and inode, not a link), of this user, holding the owner record written when it was made.
 */
function notProvedOurs(state, me) {
  try {
    const st = lstatSync(state, { bigint: true });
    if (!st.isDirectory()) return 'it is no longer a folder';
    if (String(st.ino) !== me.ino || String(st.dev) !== me.dev) return 'another folder is at its path';
    const uid = process.getuid?.();
    if (uid !== undefined && Number(st.uid) !== uid) return 'it belongs to another user';
    const o = JSON.parse(readFileSync(join(state, 'owner'), 'utf8'));
    if (o.format !== me.format || o.pid !== me.pid || o.ino !== me.ino || o.dev !== me.dev) return 'its owner record is not the one written when it was made';
    return null;
  } catch (e) {
    return e?.code === 'ENOENT' && !existsSync(state) ? 'it is gone' : 'its owner record cannot be read';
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

/**
 * The file at `path` is still the very one written down: same device, inode and creation time (to the
 * nanosecond: an inode number can be given to a new file as soon as the old one is deleted), a regular
 * file inside the folder. Where the file system keeps no creation time, nothing can be proved.
 */
function sameFile(root, path, ino, dev, birth) {
  if (typeof ino !== 'string' || typeof dev !== 'string' || typeof birth !== 'string' || birth === '0') return false;
  try {
    const st = lstatSync(path, { bigint: true });
    return st.isFile() && String(st.ino) === ino && String(st.dev) === dev && String(st.birthtimeNs) === birth && inside(realpathSync(root), realpathSync(path));
  } catch { return false; }
}

/** A temporary whose worker stopped before writing down its identity: files.ts names it at random in the record first, and gives it content only after. */
function neverWritten(root, path) {
  try {
    const st = lstatSync(path);
    return st.isFile() && st.size === 0 && inside(realpathSync(root), realpathSync(path));
  } catch { return false; }
}

function readRecord(file) {
  const rec = {};
  for (const line of readFileSync(file, 'utf8').split('\n')) { try { Object.assign(rec, JSON.parse(line)); } catch { break; } }
  return rec;
}

function run() {
  const kept = process.env.STABILEO_MCP_STATE_HOME?.trim() || null;
  const from = kept ? openKept(kept) : { last: 0, resumed: false };
  const state = kept ?? mkdtempSync(join(tmpdir(), 'stabileo-mcp-state-'));
  const me = claimState(state);
  const docs = join(homedir(), 'Documents');
  const filesRoot = process.env.STABILEO_MCP_DIR?.trim() || join(existsSync(docs) ? docs : homedir(), 'Stabileo MCP');
  log(`state folder ${state}`);

  let worker = null;
  let generation = from.last;
  let initialize = null;
  let initialized = null;
  const swallow = new Set();
  const pending = new Map();
  const queue = [];
  let inFlight = null;
  const restarts = [];
  const notices = [];
  let timer = null;
  let watch = null;
  let stopping = false;
  let restarting = false;
  let ready = false;
  let blocked = null;

  const toClient = (msg) => process.stdout.write(`${JSON.stringify(msg)}\n`);
  const toWorker = (msg) => { if (worker && !restarting && worker.stdin.writable) worker.stdin.write(`${JSON.stringify(msg)}\n`); };
  const callName = (p) => p?.msg?.params?.name ?? p?.msg?.method ?? 'a call';
  const setGeneration = (g) => writeFileSync(join(state, 'generation'), String(g));

  function readState(f) { try { return JSON.parse(readFileSync(join(state, f), 'utf8')); } catch { return null; } }

  /** A tool answer with the notices of earlier calls added: in its JSON when it is JSON, else after its text. */
  function withNotices(msg) {
    if (!notices.length || !msg.result || !Array.isArray(msg.result.content) || msg.result.content[0]?.type !== 'text') return msg;
    const list = notices.splice(0);
    const text = msg.result.content[0].text;
    let data = null;
    try { data = JSON.parse(text); } catch { data = null; }
    const content = [...msg.result.content];
    content[0] = { type: 'text', text: data && typeof data === 'object' && !Array.isArray(data) ? JSON.stringify({ supervisor_notices: list, ...data }) : `${text}\n\nAbout earlier calls: ${JSON.stringify({ supervisor_notices: list })}` };
    const structured = msg.result.structuredContent;
    return { ...msg, result: { ...msg.result, content, ...(structured ? { structuredContent: { supervisor_notices: list, ...structured } } : {}) } };
  }

  /** Temporaries a stopped worker wrote down (files.ts): removed only while still the very file it made, or while empty if it had no time to say which. */
  function removeTemporaries(pid) {
    const dir = join(state, 'temporaries');
    let records = [];
    try { records = readdirSync(dir); } catch { return { removed: [], left: [] }; }
    const removed = [];
    const left = [];
    for (const r of records) {
      if (!r.startsWith(`${pid}-`)) continue;
      try {
        const rec = readRecord(join(dir, r));
        const name = typeof rec.path === 'string' ? basename(rec.path) : '';
        if (rec.pid === pid && name.startsWith('.') && name.endsWith('.tmp') && name.includes(`.${pid}.`)) {
          if (sameFile(filesRoot, rec.path, rec.ino, rec.dev, rec.birth) || (rec.ino === undefined && neverWritten(filesRoot, rec.path))) { unlinkSync(rec.path); removed.push(rec.path); } else if (existsSync(rec.path)) left.push(rec.path);
        }
      } catch { /* a record it could not finish */ }
      try { unlinkSync(join(dir, r)); } catch { /* gone */ }
    }
    return { removed, left };
  }

  /** The files a stopped worker had published for its call: each found at its path with the identity written down. */
  function publishedBy(pid) {
    const file = join(state, 'journal', `${pid}.json`);
    let list = [];
    try { list = JSON.parse(readFileSync(file, 'utf8')); } catch { list = []; }
    try { unlinkSync(file); } catch { /* none */ }
    const ok = list.filter((p) => sameFile(filesRoot, p.path, p.ino, p.dev, p.birth));
    const unprovable = list.filter((p) => p.birth === '0' && typeof p.path === 'string' && existsSync(p.path)).map((p) => p.path);
    return { created: ok.filter((p) => p.kind === 'created').map((p) => p.path), replaced: ok.filter((p) => p.kind === 'replaced').map((p) => p.path), uncertain: unprovable };
  }

  /** What an interrupted call left: confirmed (with its files), or not confirmed with the files it had already written. */
  function effectsOf(id, pid) {
    const s = readState('session.json');
    if (s && String(s.done) === String(id)) return { confirmed: true, created: s.done_files?.created ?? [], replaced: s.done_files?.replaced ?? [], uncertain: [] };
    return { confirmed: false, ...publishedBy(pid) };
  }

  const filesSaid = (e) => [
    e.created.length ? `files it created: ${e.created.join(', ')}` : '',
    e.replaced.length ? `files it replaced (their previous content is not restored): ${e.replaced.join(', ')}` : '',
    e.uncertain?.length ? `files it was writing, which may now hold what it wrote (this file system keeps no creation time, so it cannot be told): ${e.uncertain.join(', ')}` : '',
  ].filter(Boolean).join('; ');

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
    }, process.platform === 'win32' ? 3000 : 500);
  }

  const recoveryText = () => `The session needs recovery: the previous engine process (${blocked.pid}) did not end within ${EXIT_WAIT_MS / 1000} s after it was stopped, and no other process may work on the session while it could still change it. No call runs until it has ended. If this lasts, restart the assistant; the session's state stays in ${state} until then.`;

  /** The next queued tool call to the worker, when none is running; while the session needs recovery, each is refused instead. */
  function pump() {
    if (blocked) {
      while (queue.length) { const id = queue.shift(); pending.delete(id); toClient({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: recoveryText() }] } }); }
      return;
    }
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
    setGeneration(gen);
    const child = spawn(process.execPath, [`--max-old-space-size=${HEAP_MB}`, WORKER], { env: { ...process.env, STABILEO_MCP_STATE_DIR: state, STABILEO_MCP_GENERATION: String(gen), STABILEO_MCP_RESUMED: from.resumed && gen === from.last + 1 ? '1' : '' }, stdio: ['pipe', 'pipe', 'pipe'], windowsHide: true });
    worker = child;
    child.stdin.on('error', () => { /* the worker is gone; calls it did not take wait for the next one */ });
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
          const isTool = pending.get(msg.id)?.msg?.method === 'tools/call';
          settle(msg.id);
          toClient(isTool ? withNotices(msg) : msg);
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
    setGeneration(`stopping-${generation}`);
    const old = worker;
    const id = inFlight;
    if (old) { try { old.kill(STOP_SIGNAL); } catch { /* already gone */ } }
    const gone = old ? await ended(old) : true;
    if (!gone) {
      blocked = { pid: old.pid };
      log(`process ${old.pid} did not end within ${EXIT_WAIT_MS / 1000} s: the session needs recovery; no call runs until it ends`);
    }
    if (id !== null) {
      const p = pending.get(id);
      settle(id);
      const e = gone ? effectsOf(id, old.pid) : { confirmed: false, created: [], replaced: [], uncertain: [], unknown: true };
      const files = filesSaid(e);
      if (cancelled) {
        const outcome = e.unknown ? 'recovery_needed' : e.confirmed ? 'confirmed_before_cancellation' : e.created.length || e.replaced.length || e.uncertain.length ? 'cancelled_incomplete' : 'cancelled_without_effects';
        const detail = {
          recovery_needed: 'cancelled, but the engine process did not end: what the call did cannot be told yet; the session needs recovery',
          confirmed_before_cancellation: 'it had finished and was confirmed before the cancellation arrived: its changes to the models are kept',
          cancelled_incomplete: `cancelled before it was confirmed: its changes to the models were not kept, but it had already written files, which stay as it left them${e.replaced.length ? ' (a file it replaced keeps the new content; the previous one is not restored)' : ''}`,
          cancelled_without_effects: 'cancelled before it was confirmed: nothing it did was kept and it wrote no file',
        }[outcome];
        notices.push({ request: id, tool: callName(p), outcome, detail, files_created: e.created, files_replaced: e.replaced, ...(e.uncertain.length ? { files_uncertain: e.uncertain } : {}) });
        log(`${callName(p)} (request ${id}) ${detail}${files ? `; ${files}` : ''}`);
      } else {
        const text = e.unknown
          ? `${callName(p)} was stopped: ${why}. ${recoveryText()}`
          : e.confirmed
            ? `${callName(p)} finished and was confirmed before it was stopped (${why}): its changes to the session's models are kept, but its answer was lost${files ? `; ${files}` : ''}. Ask again for what you need (list_models, get_model, the results).`
            : `${callName(p)} was stopped before it was confirmed: ${why}. Nothing it computed is given and its changes to the models were not kept: they are as they were before it, with their undo history.${files ? ` It had already written files, which stay as it left them: ${files}.` : ' It wrote no file.'} The next call works as usual (results are computed again).`;
        toClient({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text }] } });
      }
      log(`${kind}: ${callName(p)} interrupted; ${why}`);
    } else {
      log(`${kind}: ${why}`);
    }
    if (old && gone) { const t = removeTemporaries(old.pid); if (t.removed.length) log(`removed ${t.removed.length} unfinished file(s) of process ${old.pid}`); if (t.left.length) log(`left in place, as they are no longer the files process ${old.pid} made: ${t.left.join(', ')}`); }
    if (blocked) {
      pump();
      const waitFor = old;
      const poll = setInterval(() => {
        if (stopping) { clearInterval(poll); return; }
        if (alive(waitFor.pid) && waitFor.exitCode === null && waitFor.signalCode === null) return;
        clearInterval(poll);
        removeTemporaries(waitFor.pid);
        const left = publishedBy(waitFor.pid);
        if (left.created.length || left.replaced.length || left.uncertain.length) notices.push({ request: id, tool: 'the call that was running', outcome: 'recovered_after_stuck_process', detail: 'the process that did not end has now ended; these files it wrote stay as it left them', files_created: left.created, files_replaced: left.replaced, ...(left.uncertain.length ? { files_uncertain: left.uncertain } : {}) });
        log(`process ${waitFor.pid} has ended: the session is recovered`);
        blocked = null;
        restarting = false;
        if (!stopping) start();
      }, 250);
      return;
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
    const finish = (gone) => {
      if (!gone) log(`process ${w.pid} did not end: the state folder ${state} is left as it is`);
      else {
        if (w) removeTemporaries(w.pid);
        const why = notProvedOurs(state, me);
        if (kept) log(`the session is kept in ${state}`);
        else if (why === null) rmSync(state, { recursive: true, force: true });
        else if (why !== 'it is gone') log(`the state folder ${state} is left as it is: ${why}`);
      }
      process.exit(code);
    };
    if (w) ended(w).then(finish); else finish(true);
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
        if (queued !== undefined) {
          const p = pending.get(queued);
          settle(queued);
          notices.push({ request: queued, tool: callName(p), outcome: 'cancelled_without_effects', detail: 'cancelled while it waited in the queue: it never ran', files_created: [], files_replaced: [] });
          log(`${callName(p)} was cancelled before it started: it will not run`);
          continue;
        }
        toWorker(msg);
        continue;
      }
      if (blocked && msg.id !== undefined && msg.method && msg.method !== 'tools/call') { toClient({ jsonrpc: '2.0', id: msg.id, error: { code: -32000, message: recoveryText() } }); continue; }
      if (msg.id !== undefined && msg.method) {
        pending.set(msg.id, { msg });
        if (msg.method === 'tools/call') { queue.push(msg.id); pump(); continue; }
      }
      toWorker(msg);
    }
  });
  process.stdin.on('end', () => shutdown(0));
  onStdoutGone = () => shutdown(0);
  for (const s of ['SIGINT', 'SIGTERM', 'SIGHUP']) process.on(s, () => shutdown(0));
  process.on('exit', () => { if (!stopping) { try { worker?.kill('SIGKILL'); } catch { /* gone */ } } });
}
