// A stand-in for server.js in the supervisor's tests: it answers initialize, and the tool calls the
// tests need to put the supervisor in situations a real worker reaches only by chance. Not shipped as
// a server; used by supervisor.test.mjs only.
//   ping                       answers at once
//   hang                       never answers
//   confirm_then_hang {file}   confirms the call in session.json (with a created file), then never answers
//   publish_then_hang {file, replace, birth}  writes a file and its journal entry as files.ts does (replacing an
//                              existing one when `replace`; `birth: '0'` as on a file system without creation
//                              times), then never answers
//   temp_then_hang {file}      makes a temporary and its record as files.ts does, then never answers
// TEST_WORKER_ON_STOP: 'exit' (default), 'late:<ms>' (ends that long after SIGTERM), 'never' (ignores it).
import { writeFileSync, mkdirSync, openSync, closeSync, fstatSync, linkSync, statSync, renameSync } from 'node:fs';
import { join, dirname, basename } from 'node:path';

const state = process.env.STABILEO_MCP_STATE_DIR;
const root = process.env.STABILEO_MCP_DIR;
const onStop = process.env.TEST_WORKER_ON_STOP ?? 'exit';
if (onStop === 'never') process.on('SIGTERM', () => {});
else if (onStop.startsWith('late:')) process.on('SIGTERM', () => setTimeout(() => process.exit(0), Number(onStop.slice(5))));
process.stderr.write(`Stabileo test worker ready (pid ${process.pid}, generation ${process.env.STABILEO_MCP_GENERATION}).\n`);

const out = (m) => process.stdout.write(`${JSON.stringify(m)}\n`);
const ok = (id, data) => out({ jsonrpc: '2.0', id, result: { content: [{ type: 'text', text: JSON.stringify(data) }] } });

let buf = '';
process.stdin.setEncoding('utf8');
process.stdin.on('data', (d) => {
  buf += d;
  let i;
  while ((i = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, i); buf = buf.slice(i + 1);
    if (!line.trim()) continue;
    const m = JSON.parse(line);
    if (m.method === 'initialize') { out({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'test-worker', version: '0' } } }); continue; }
    if (m.method === 'tools/list') { out({ jsonrpc: '2.0', id: m.id, result: { tools: [] } }); continue; }
    if (m.method !== 'tools/call') continue;
    const { name, arguments: args = {} } = m.params;
    const target = args.file ? join(root, args.file) : null;
    if (name === 'ping') ok(m.id, { pong: true, pid: process.pid });
    else if (name === 'confirm_then_hang') {
      writeFileSync(target, 'written and confirmed');
      writeFileSync(join(state, 'session.json'), JSON.stringify({ format: 'stabileo-mcp-state/1', order: [], files: {}, current: null, seq: 0, done: m.id, done_files: { created: [target], replaced: [] } }));
    } else if (name === 'publish_then_hang') {
      const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.abc.tmp`);
      writeFileSync(tmp, 'written by the call', { flag: 'wx' });
      const st = statSync(tmp, { bigint: true });
      mkdirSync(join(state, 'journal'), { recursive: true });
      writeFileSync(join(state, 'journal', `${process.pid}.json`), JSON.stringify([{ path: target, kind: args.replace ? 'replaced' : 'created', ino: String(st.ino), dev: String(st.dev), birth: args.birth ?? String(st.birthtimeNs), bytes: 19 }]));
      if (args.replace) renameSync(tmp, target); else linkSync(tmp, target);
    } else if (name === 'temp_then_hang') {
      const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.abc.tmp`);
      const fd = openSync(tmp, 'wx');
      const st = fstatSync(fd, { bigint: true });
      closeSync(fd);
      mkdirSync(join(state, 'temporaries'), { recursive: true });
      writeFileSync(join(state, 'temporaries', `${process.pid}-${basename(target)}.json`), JSON.stringify({ pid: process.pid, path: tmp, ino: String(st.ino), dev: String(st.dev), birth: String(st.birthtimeNs) }));
      ok(m.id, { temporary: tmp });
    }
  }
});
