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

  it('a choice made in another tab reaches this one', async () => {
    fakeStorage();
    const listeners: ((e: { key: string; newValue: string | null }) => void)[] = [];
    vi.stubGlobal('window', { addEventListener: (type: string, fn: never) => { if (type === 'storage') listeners.push(fn); } });
    const { theme } = await import('../theme.svelte');
    for (const fn of listeners) fn({ key: THEME_KEY, newValue: 'light' });
    expect(theme.pref).toBe('light');
    for (const fn of listeners) fn({ key: THEME_KEY, newValue: 'dark' });
    expect(theme.current).toBe('dark');
    for (const fn of listeners) fn({ key: 'other', newValue: 'light' });
    expect(theme.current).toBe('dark');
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
