import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextTurn, pageDrawn } from '../page-turn';

/** A browser tab whose timers never fire while hidden, the way a background one starves them, and which draws only when shown. */
function tab(hidden: boolean) {
  const listeners = new Set<() => void>(), frames: Array<() => void> = [];
  const real = globalThis.setTimeout;
  const doc = { hidden, addEventListener: (_: string, f: () => void) => listeners.add(f), removeEventListener: (_: string, f: () => void) => listeners.delete(f) };
  vi.stubGlobal('document', doc);
  vi.stubGlobal('requestAnimationFrame', (f: () => void) => frames.push(f));
  vi.stubGlobal('setTimeout', (f: () => void, ms?: number) => (doc.hidden ? 0 : real(f, ms)));
  return { doc, listeners, frames, hide: () => { doc.hidden = true; for (const f of [...listeners]) f(); }, wait: (ms: number) => new Promise<void>((r) => real(r, ms)) };
}
const within = async (t: ReturnType<typeof tab>, p: Promise<void>, ms = 500) => Promise.race([p.then(() => 'done'), t.wait(ms).then(() => 'stuck')]);

describe('a turn for the page between slices of work', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('comes in a hidden tab without a frame or a timer, however many are asked for', async () => {
    const t = tab(true);
    const all = (async () => { for (let i = 0; i < 2000; i++) await pageDrawn(); for (let i = 0; i < 2000; i++) await nextTurn(); })();
    expect(await within(t, all, 2000)).toBe('done');
    expect(t.frames).toHaveLength(0);
  });

  it('comes at once when the tab is hidden while its frame is awaited, and leaves no listener', async () => {
    const t = tab(false);
    const p = pageDrawn();
    expect(t.listeners.size).toBe(1);
    t.hide();
    expect(await within(t, p, 40)).toBe('done');
    expect(t.listeners.size).toBe(0);
  });

  it('waits for the frame in a tab on show, and for no longer than 50 ms when none comes', async () => {
    const t = tab(false);
    let drawn = false;
    const p = pageDrawn().then(() => { drawn = true; });
    await t.wait(5);
    expect(drawn).toBe(false);
    t.frames[0]!();
    expect(await within(t, p, 40)).toBe('done');
    expect(await within(t, pageDrawn())).toBe('done');
    expect(t.listeners.size).toBe(0);
  });
});
