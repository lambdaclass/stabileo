// A stand-in for server.js in the supervisor's tests: it answers initialize, and the tool calls the
// tests need to put the supervisor in situations a real worker reaches only by chance. Not shipped as
// a server; used by supervisor.test.mjs only.
//   ping                       answers at once
//   hang                       never answers
//   confirm_then_hang {file}   confirms the call in session.json (with a created file), then never answers
//   publish_then_hang {file, replace, birth}  writes a file and its journal entry as files.ts does (replacing an
//                              existing one when `replace`; `birth: '0'` as on a file system without creation
//                              times), then never answers
//   temp_then_hang {file, cut}  makes a temporary and its record as files.ts does; `cut` leaves the record as a worker
//                              stopped before ('before') or while ('while') writing down the temporary's identity does
//   staged {file, stop, replace, birth}  goes through a call as the real worker does (temporary written down, file
//                              published, session confirmed, answer written) and stops at `stop`: started,
//                              writing (the file is published, nothing confirmed), confirmed, transit (half the
//                              answer written, no end of line) or delivered. Each step reached is printed on
//                              stderr as "STAGE <step> <request id> <pid>", so a test waits for it, not for a time.
// TEST_WORKER_ON_STOP: 'exit' (default), 'late:<ms>' (ends that long after SIGTERM), 'never' (ignores it).
import { writeFileSync, mkdirSync, openSync, closeSync, fstatSync, linkSync, statSync, renameSync, unlinkSync } from 'node:fs';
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
    } else if (name === 'staged') {
      const order = ['started', 'writing', 'confirmed', 'transit', 'delivered'];
      const upto = order.indexOf(args.stop);
      const step = (k) => process.stderr.write(`STAGE ${k} ${m.id} ${process.pid}\n`);
      step('started');
      if (upto >= 1) {
        const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.stg.tmp`);
        const record = join(state, 'temporaries', `${process.pid}-stg.json`);
        mkdirSync(join(state, 'temporaries'), { recursive: true });
        writeFileSync(record, JSON.stringify({ pid: process.pid, path: tmp }));
        const fd = openSync(tmp, 'wx');
        const st = fstatSync(fd, { bigint: true });
        writeFileSync(fd, `written by request ${m.id}`);
        closeSync(fd);
        writeFileSync(record, JSON.stringify({ pid: process.pid, path: tmp, ino: String(st.ino), dev: String(st.dev), birth: String(st.birthtimeNs) }));
        mkdirSync(join(state, 'journal'), { recursive: true });
        writeFileSync(join(state, 'journal', `${process.pid}.json`), JSON.stringify([{ path: target, kind: args.replace ? 'replaced' : 'created', ino: String(st.ino), dev: String(st.dev), birth: args.birth ?? String(st.birthtimeNs), bytes: 0 }]));
        if (args.replace) renameSync(tmp, target); else { linkSync(tmp, target); unlinkSync(tmp); }
        unlinkSync(record);
        step('writing');
      }
      if (upto >= 2) {
        writeFileSync(join(state, 'session.json'), JSON.stringify({ format: 'stabileo-mcp-state/1', order: [], files: {}, current: null, seq: 0, done: m.id, done_files: { created: [target], replaced: [] } }));
        step('confirmed');
      }
      const answer = JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: JSON.stringify({ written: target }) }] } });
      if (upto === 3) { process.stdout.write(answer.slice(0, Math.floor(answer.length / 2))); step('transit'); }
      if (upto >= 4) { process.stdout.write(`${answer}\n`); step('delivered'); }
    } else if (name === 'temp_then_hang') {
      const tmp = join(dirname(target), `.${basename(target)}.${process.pid}.abc.tmp`);
      const fd = openSync(tmp, 'wx');
      const st = fstatSync(fd, { bigint: true });
      closeSync(fd);
      mkdirSync(join(state, 'temporaries'), { recursive: true });
      writeFileSync(join(state, 'temporaries', `${process.pid}-${basename(target)}.json`), `${JSON.stringify({ pid: process.pid, path: tmp })}${args.cut === 'before' ? '' : `\n${JSON.stringify({ ino: String(st.ino), dev: String(st.dev), birth: String(st.birthtimeNs) }).slice(0, args.cut ? 12 : undefined)}`}`);
      ok(m.id, { temporary: tmp });
    }
  }
});
