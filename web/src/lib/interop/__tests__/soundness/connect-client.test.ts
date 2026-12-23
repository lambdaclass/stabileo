import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import { ConnectClient, TOKEN_KEY } from '../../connect/client';
import { fakeConnect } from '../../../../../e2e/fake-connect';

class Store {
  m = new Map<string, string>([[TOKEN_KEY, 't']]);
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

const junk = fc.oneof(
  fc.string({ maxLength: 60 }), fc.constantFrom('', '{', 'null', '[]', '{"v":1}', '{"v":2,"re":"1","ok":true}', '{"v":1,"re":"999","ok":true}', '{"v":1,"type":"event.sessions"}', '{"v":1,"re":"1"}', '{"v":"1","re":"1","ok":true}'),
  fc.json({ maxDepth: 3 }),
);

/** Connect in memory that also slips the given junk in before each real answer. */
function noisy(junkBefore: string[]) {
  const fake = fakeConnect({ sessions: [{ id: 's', program: 'demo', programVersion: '1', document: { title: 'd', path: 'd' }, can: { read: true, write: [] } }], snapshots: { s: { format: 'revit', data: { ok: 1 } } }, tokens: ['t'] });
  let k = 0;
  return class {
    readyState = 0;
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    constructor() { setTimeout(() => { this.readyState = 1; this.onopen?.({}); }, 0); }
    send(raw: string) {
      setTimeout(() => {
        for (let n = 0; n < 2; n++) if (junkBefore.length) this.onmessage?.({ data: junkBefore[k++ % junkBefore.length] });
        fake.receive(raw, (msg) => this.onmessage?.({ data: msg }));
      }, 0);
    }
    close() { setTimeout(() => this.onclose?.({}), 0); }
  };
}

describe('the client, whatever Connect sends besides its answers', () => {
  it('ignores junk and stray answers, and every request still gets its own answer', async () => {
    await fc.assert(fc.asyncProperty(fc.array(junk, { maxLength: 12 }), async (j) => {
      const c = new ConnectClient({ WebSocket: noisy(j) as never, ports: [1], probeMs: 50, storage: new Store() });
      expect(await c.connect()).toBe('ready');
      const [a, b, s] = await Promise.all([c.read('s'), c.read('s'), c.sessions()]);
      expect(a.format).toBe('revit');
      expect(b.format).toBe('revit');
      expect(s[0]!.id).toBe('s');
      await expect(c.read('missing')).rejects.toMatchObject({ code: 'noSession' });
      c.close();
    }), { numRuns: 200 });
  }, 120_000);

  it('fails pending requests, never hangs, when Connect goes away', async () => {
    const Silent = class {
      readyState = 0; onopen: ((e: unknown) => void) | null = null; onmessage: ((e: { data: unknown }) => void) | null = null;
      onclose: ((e: unknown) => void) | null = null; onerror: ((e: unknown) => void) | null = null;
      constructor() { setTimeout(() => this.onopen?.({}), 0); }
      send(raw: string) { const m = JSON.parse(raw); if (m.type === 'hello') setTimeout(() => this.onmessage?.({ data: JSON.stringify({ v: 1, re: m.id, ok: true, connect: { version: 'x', os: 'y' }, paired: true }) }), 0); else setTimeout(() => this.onclose?.({}), 5); }
      close() {}
    };
    const c = new ConnectClient({ WebSocket: Silent as never, ports: [1], probeMs: 50, storage: new Store() });
    expect(await c.connect()).toBe('ready');
    await expect(c.read('s')).rejects.toMatchObject({ code: 'protocol' });
    expect(c.state).toBe('closed');
  });
});
