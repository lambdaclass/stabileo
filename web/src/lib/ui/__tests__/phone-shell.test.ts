import { afterEach, describe, expect, it, vi } from 'vitest';
import { SHEET_MAX, SHEET_MIN, dragged, glide, restAt, speedOf, tapped } from '../sheet-motion';
import { menuPlace } from '../menu-place';
import { phoneBar } from '../phone-bar';

describe('the bottom sheet under a finger', () => {
  it('follows it between its ends and gives a little past them, always the same way', () => {
    for (let h = SHEET_MIN; h <= SHEET_MAX; h++) expect(dragged(h)).toBe(h);
    let last = -Infinity;
    for (let h = -40; h <= 140; h += 0.5) { const at = dragged(h); expect(at).toBeGreaterThanOrEqual(last); last = at; }
    expect(dragged(140)).toBeLessThanOrEqual(SHEET_MAX + 4);
    expect(dragged(-40)).toBeGreaterThan(0);
  });

  it('let go slowly, stays where it was left; past an end it goes back to it', () => {
    expect(restAt(37.4, 0, 45, true)).toBe(37.4);
    expect(restAt(SHEET_MAX + 5, 10, 45, true)).toBe(SHEET_MAX);
    expect(restAt(SHEET_MIN - 3, 0, 45, true)).toBe(SHEET_MIN);
  });

  it('flicked, goes to the next stop that way, and closes only from the lowest one', () => {
    expect(restAt(50, 200, 45, true)).toBe(SHEET_MAX);
    expect(restAt(30, 200, 45, true)).toBe(45);
    expect(restAt(70, -200, 45, true)).toBe(45);
    expect(restAt(40, -200, 45, true)).toBe(SHEET_MIN);
    expect(restAt(SHEET_MIN, -200, 45, true)).toBe('close');
    expect(restAt(SHEET_MIN, -200, 45, false)).toBe(SHEET_MIN);
  });

  it('pulled well under its lowest height, closes, unless it is on its way back up', () => {
    expect(restAt(10, 0, 45, true)).toBe('close');
    expect(restAt(10, 0, 45, false)).toBe(SHEET_MIN);
    expect(restAt(10, 200, 45, true)).toBe(45);
  });

  it('rests inside its ends or closes, whatever the release', () => {
    for (let h = -20; h <= 120; h += 3) for (const v of [-900, -61, -59, 0, 59, 61, 900]) for (const initial of [10, 45, 60, 95]) for (const closable of [true, false]) {
      const r = restAt(h, v, initial, closable);
      if (r === 'close') { expect(closable).toBe(true); continue; }
      expect(r).toBeGreaterThanOrEqual(SHEET_MIN);
      expect(r).toBeLessThanOrEqual(SHEET_MAX);
    }
  });

  it('reads the speed of the end of the drag, not of all of it', () => {
    expect(speedOf([])).toBe(0);
    expect(speedOf([{ t: 0, vh: 40 }])).toBe(0);
    expect(speedOf([{ t: 0, vh: 40 }, { t: 100, vh: 50 }, { t: 150, vh: 60 }])).toBeCloseTo(200);
    expect(speedOf([{ t: 0, vh: 20 }, { t: 900, vh: 80 }, { t: 1000, vh: 80 }])).toBe(0);
  });

  it('a tap opens it to the top and another brings it back', () => {
    expect(tapped(45, 45)).toBe(SHEET_MAX);
    expect(tapped(SHEET_MAX, 45)).toBe(45);
    expect(tapped(SHEET_MAX, 10)).toBe(SHEET_MIN);
  });
});

describe('the glide to rest', () => {
  afterEach(() => { vi.unstubAllGlobals(); });
  const still = (reduce: boolean) => vi.stubGlobal('window', { matchMedia: () => ({ matches: reduce }) });

  it('ends exactly there, never turning back, and at once where less motion is asked for', () => {
    const frames: FrameRequestCallback[] = [];
    vi.stubGlobal('requestAnimationFrame', (f: FrameRequestCallback) => frames.push(f));
    vi.stubGlobal('cancelAnimationFrame', () => {});
    still(false);
    const seen: number[] = [], done = vi.fn(), t0 = performance.now();
    glide(30, 86, (v) => seen.push(v), done);
    for (let i = 1; frames.length && i < 100; i++) frames.shift()!(t0 + i * 16);
    expect(seen.at(-1)).toBe(86);
    expect([...seen].sort((a, b) => a - b)).toEqual(seen);
    expect(done).toHaveBeenCalledTimes(1);

    still(true);
    const once: number[] = [];
    glide(30, 86, (v) => once.push(v), done);
    expect(once).toEqual([86]);
    expect(done).toHaveBeenCalledTimes(2);
  });
});

describe('where the menus of the bar open', () => {
  it('up from the foot of the window, down from its head, inside it either way', () => {
    expect(menuPlace({ top: 780, bottom: 830 }, 844)).toBe('bottom:68px;max-height:768px;overflow-y:auto');
    expect(menuPlace({ top: 54, bottom: 104 }, 844)).toBe('top:108px;max-height:728px;overflow-y:auto');
    expect(menuPlace({ top: 6, bottom: 8 }, 12)).toContain('max-height:0px');
  });
});

describe('the height the bar leaves free', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('stays that of the bar now on screen when the one it replaced goes', () => {
    const css = new Map<string, string>();
    vi.stubGlobal('document', { documentElement: { style: { setProperty: (k: string, v: string) => css.set(k, v), removeProperty: (k: string) => css.delete(k) } } });
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    const bar = (height: number) => ({ getBoundingClientRect: () => ({ height }) }) as unknown as HTMLElement;
    const basic = phoneBar(bar(50), 'bottom'), pro = phoneBar(bar(63.2), 'bottom');
    basic.destroy();
    expect(css.get('--st-phone-bar-h')).toBe('64px');
    pro.update('top');
    expect([...css]).toEqual([['--st-phone-bar-top-h', '64px']]);
    pro.update('bottom');
    expect([...css]).toEqual([['--st-phone-bar-h', '64px']]);
    pro.destroy();
    expect(css.size).toBe(0);
  });
});
