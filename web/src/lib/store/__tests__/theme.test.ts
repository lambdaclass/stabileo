import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyTheme, parsePref, resolveTheme, THEME_KEY } from '../theme.svelte';

function fakeStorage() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => { store.set(k, v); },
  });
  return store;
}

type StorageEventLike = { key: string | null; newValue: string | null };

function fakeWindow(prefersLight: boolean) {
  const storage: ((e: StorageEventLike) => void)[] = [];
  const device: ((e: { matches: boolean }) => void)[] = [];
  const query = { matches: prefersLight, addEventListener: (_: string, fn: never) => { device.push(fn); } };
  vi.stubGlobal('window', {
    matchMedia: () => query,
    addEventListener: (type: string, fn: never) => { if (type === 'storage') storage.push(fn); },
  });
  return {
    storageEvent: (e: StorageEventLike) => { for (const fn of storage) fn(e); },
    deviceTurns: (light: boolean) => { query.matches = light; for (const fn of device) fn({ matches: light }); },
  };
}

function fakeRoot() {
  const meta = { content: '', setAttribute(_: string, v: string) { this.content = v; } };
  const root = { dataset: {} as Record<string, string>, ownerDocument: { querySelector: () => meta } } as unknown as HTMLElement;
  return { root, meta };
}

describe('the theme', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('System follows the device; the other two are what they say', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('follows the device until the user picks one, then keeps the pick', async () => {
    const store = fakeStorage();
    expect(parsePref(null)).toBe('system');
    expect(parsePref('garbage')).toBe('system');
    const first = await import('../theme.svelte');
    expect(first.theme.pref).toBe('system');
    first.theme.toggle();
    expect(store.get(THEME_KEY)).toBe(first.theme.current);
    vi.resetModules();
    const again = await import('../theme.svelte');
    expect(again.theme.pref).toBe(first.theme.current);
  });

  it('toggling picks the opposite of the theme on screen, whatever System resolved to', async () => {
    fakeStorage();
    fakeWindow(true);
    const light = await import('../theme.svelte');
    expect(light.theme.current).toBe('light');
    light.theme.toggle();
    expect(light.theme.pref).toBe('dark');
    light.theme.toggle();
    expect(light.theme.pref).toBe('light');

    vi.resetModules();
    fakeStorage();
    fakeWindow(false);
    const dark = await import('../theme.svelte');
    expect(dark.theme.current).toBe('dark');
    dark.theme.toggle();
    expect(dark.theme.pref).toBe('light');
  });

  it('System moves with the device; an explicit choice stays put', async () => {
    fakeStorage();
    const win = fakeWindow(false);
    const { theme } = await import('../theme.svelte');
    expect(theme.current).toBe('dark');
    win.deviceTurns(true);
    expect(theme.current).toBe('light');
    win.deviceTurns(false);
    expect(theme.current).toBe('dark');
    theme.pref = 'light';
    win.deviceTurns(true);
    win.deviceTurns(false);
    expect(theme.current).toBe('light');
  });

  it('a choice made in another tab reaches this one', async () => {
    const store = fakeStorage();
    const win = fakeWindow(false);
    const { theme } = await import('../theme.svelte');
    store.set(THEME_KEY, 'light');
    win.storageEvent({ key: THEME_KEY, newValue: 'light' });
    expect(theme.pref).toBe('light');
    store.set(THEME_KEY, 'dark');
    win.storageEvent({ key: THEME_KEY, newValue: 'dark' });
    expect(theme.current).toBe('dark');
    store.set(THEME_KEY, 'light');
    win.storageEvent({ key: 'other', newValue: 'light' });
    expect(theme.pref).toBe('dark');
    expect(theme.current).toBe('dark');
  });

  it('a queued event from another tab cannot undo a newer choice made here', async () => {
    fakeStorage();
    const win = fakeWindow(false);
    const { theme } = await import('../theme.svelte');
    theme.pref = 'light';
    theme.pref = 'dark';
    win.storageEvent({ key: THEME_KEY, newValue: 'light' });
    expect(theme.pref).toBe('dark');
  });

  it('clearing the storage in another tab puts this one back on System', async () => {
    const store = fakeStorage();
    const win = fakeWindow(true);
    const { theme } = await import('../theme.svelte');
    theme.pref = 'dark';
    store.clear();
    win.storageEvent({ key: null, newValue: null });
    expect(theme.pref).toBe('system');
    expect(theme.current).toBe('light');
  });

  it('the editor always carries its theme; a public page only carries light, since its dark is the ink default', () => {
    const { root, meta } = fakeRoot();
    applyTheme('light', 'editor', root);
    expect(root.dataset.theme).toBe('light');
    applyTheme('dark', 'editor', root);
    expect(root.dataset.theme).toBe('dark');
    expect(meta.content).toBe('#23272f');
    applyTheme('light', 'public', root);
    expect(root.dataset.theme).toBe('light');
    expect(meta.content).toBe('#f4f7fa');
    applyTheme('dark', 'public', root);
    expect(root.dataset.theme).toBeUndefined();
    expect(meta.content).toBe('#0c1620');
  });
});
