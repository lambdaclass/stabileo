import { describe, it, expect, vi, afterEach } from 'vitest';
import { applyTheme, clearTheme, resolveTheme, THEME_KEY } from '../theme.svelte';

describe('the editor theme', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

  it('System follows the device; the other two are what they say', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('starts dark, remembers the choice, and reads it back', async () => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, v); },
    });
    const first = await import('../theme.svelte');
    expect(first.theme.current).toBe('dark');
    first.theme.pref = 'light';
    expect(store.get(THEME_KEY)).toBe('light');
    vi.resetModules();
    const again = await import('../theme.svelte');
    expect(again.theme.pref).toBe('light');
    expect(again.theme.light).toBe(true);
  });

  it('marks the editor root with its theme, and leaving the editor clears it', () => {
    const root = { dataset: {} as Record<string, string> } as unknown as HTMLElement;
    applyTheme('light', root);
    expect(root.dataset.theme).toBe('light');
    applyTheme('dark', root);
    expect(root.dataset.theme).toBe('dark');
    clearTheme(root);
    expect(root.dataset.theme).toBeUndefined();
  });
});
