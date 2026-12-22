import { describe, it, expect } from 'vitest';
import { ConnectClient, ConnectError, TOKEN_KEY } from '../connect/client';
import { fakeConnect, type FakeConnect } from '../../../../e2e/fake-connect';

class Store {
  m = new Map<string, string>();
  getItem(k: string) { return this.m.get(k) ?? null; }
  setItem(k: string, v: string) { this.m.set(k, v); }
  removeItem(k: string) { this.m.delete(k); }
}

/** A socket wired to the fake on `port`, or one that never opens. */
function sockets(byPort: Record<number, FakeConnect>, opened: string[]) {
  return class {
    readyState = 0;
    onopen: ((e: unknown) => void) | null = null;
    onmessage: ((e: { data: unknown }) => void) | null = null;
    onclose: ((e: unknown) => void) | null = null;
    onerror: ((e: unknown) => void) | null = null;
    private fake: FakeConnect | undefined;
    constructor(url: string, protocol?: string | string[]) {
      opened.push(`${url} ${protocol}`);
      const port = Number(new URL(url).port);
      this.fake = byPort[port];
      setTimeout(() => (this.fake ? (this.readyState = 1, this.onopen?.({})) : this.onerror?.({})), 0);
    }
    send(raw: string) { setTimeout(() => this.fake!.receive(raw, (msg) => this.onmessage?.({ data: msg })), 0); }
    close() { this.readyState = 3; setTimeout(() => this.onclose?.({}), 0); }
  };
}

const SESSION = { id: 's1', program: 'staad' as const, programVersion: '2025', document: { title: 'frame.std', path: 'C:\\m\\frame.std' }, can: { read: true, write: ['std'] } };

describe('the app finding and pairing Stabileo Connect', () => {
  it('reports it absent when no port answers', async () => {
    const opened: string[] = [];
    const c = new ConnectClient({ WebSocket: sockets({}, opened) as never, probeMs: 50, storage: new Store() });
    expect(await c.connect()).toBe('absent');
    expect(opened).toEqual([47821, 47822, 47823].map((p) => `ws://127.0.0.1:${p}/stabileo stabileo-connect.v1`));
  });

  it('finds it on a later port, pairs with the code it shows, and is recognised next time', async () => {
    const fake = fakeConnect({ sessions: [SESSION], snapshots: { s1: { format: 'staad.std', data: 'STAAD SPACE\nFINISH\n' } } });
    const store = new Store();
    const first = new ConnectClient({ WebSocket: sockets({ 47822: fake }, []) as never, probeMs: 50, storage: store });
    expect(await first.connect()).toBe('unpaired');
    await expect(first.sessions()).rejects.toMatchObject({ code: 'unpaired' });
    await expect(first.pair('000 000')).rejects.toBeInstanceOf(ConnectError);
    await first.pair('123 456');
    expect(store.getItem(TOKEN_KEY)).toBe('tok-1');
    expect(await first.sessions()).toEqual([SESSION]);
    first.close();

    const again = new ConnectClient({ WebSocket: sockets({ 47822: fake }, []) as never, probeMs: 50, storage: store });
    expect(await again.connect()).toBe('ready');
    expect(again.connectVersion).toBe('0.1.0-test');
    expect((await again.read('s1')).format).toBe('staad.std');
  });

  it('forgets a token Connect no longer knows', async () => {
    const fake = fakeConnect({ sessions: [], snapshots: {} });
    const store = new Store();
    store.setItem(TOKEN_KEY, 'stale');
    const c = new ConnectClient({ WebSocket: sockets({ 47821: fake }, []) as never, probeMs: 50, storage: store });
    expect(await c.connect()).toBe('unpaired');
    expect(store.getItem(TOKEN_KEY)).toBeNull();
  });

  it('stops taking codes after five wrong ones', async () => {
    const fake = fakeConnect({ sessions: [], snapshots: {} });
    const c = new ConnectClient({ WebSocket: sockets({ 47821: fake }, []) as never, probeMs: 50, storage: new Store() });
    await c.connect();
    for (let k = 0; k < 5; k++) await expect(c.pair('999999')).rejects.toMatchObject({ code: 'badCode' });
    await expect(c.pair('123456')).rejects.toMatchObject({ code: 'tooManyTries' });
  });

  it('asks for the program\'s results with a read of what: results, and says when the model has none', async () => {
    const fake = fakeConnect({
      sessions: [SESSION, { ...SESSION, id: 's2' }], snapshots: { s1: { format: 'csi', data: {} }, s2: { format: 'csi', data: {} } },
      results: { s1: { format: 'csi.results', data: { schema: 'stabileo.csi.results' } }, s2: 'noResults' }, tokens: ['t'],
    });
    const store = new Store();
    store.setItem(TOKEN_KEY, 't');
    const c = new ConnectClient({ WebSocket: sockets({ 47821: fake }, []) as never, probeMs: 50, storage: store });
    await c.connect();
    expect((await c.read('s1')).format).toBe('csi');
    expect((await c.read('s1', 'results')).format).toBe('csi.results');
    await expect(c.read('s2', 'results')).rejects.toMatchObject({ code: 'noResults' });
  });

  it('sends a write and returns what Connect applied', async () => {
    const fake = fakeConnect({ sessions: [SESSION], snapshots: { s1: { format: 'revit', data: {} } }, tokens: ['t'] });
    const store = new Store();
    store.setItem(TOKEN_KEY, 't');
    const c = new ConnectClient({ WebSocket: sockets({ 47821: fake }, []) as never, probeMs: 50, storage: store });
    await c.connect();
    const out = await c.write('s1', { format: 'revit', data: { schema: 'stabileo.revit-changes', version: 1, members: [{ id: 'a' }, { id: 'b' }] } });
    expect(out.applied).toBe(2);
    expect(fake.writes).toHaveLength(1);
    await expect(c.read('nope')).rejects.toMatchObject({ code: 'noSession' });
  });
});
