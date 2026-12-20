import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

beforeAll(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});
afterAll(() => { vi.unstubAllGlobals(); });

describe('the tutorials catalogue', () => {
  it('lists the welcome and four PRO walkthroughs, each where it runs', async () => {
    const { DEMOS } = await import('../demos');
    expect(DEMOS.filter((d) => d.group === 'start').map((d) => [d.id, d.mode])).toEqual([['welcome', 'here']]);
    expect(DEMOS.filter((d) => d.group === 'pro').map((d) => [d.id, d.mode, d.desktopOnly])).toEqual([
      ['pro-tour', 'pro', true], ['pro-building', 'pro', true], ['pro-loads', 'pro', true], ['pro-analysis', 'pro', true],
    ]);
    expect(DEMOS.filter((d) => d.group === 'basics' || d.group === 'advanced').every((d) => d.mode === 'basico')).toBe(true);
  });

  it('shows durations in whole minutes, never zero', async () => {
    const { menuMinutes } = await import('../demos');
    expect([menuMinutes(30), menuMinutes(60), menuMinutes(61), menuMinutes(240)]).toEqual([1, 1, 2, 4]);
  });

  for (const locale of ['es', 'en', 'pt', 'de', 'ja'] as const) {
    it(`builds every walkthrough in ${locale} with every card written and every name filled in`, async () => {
      const { setLocale, ensureLocale } = await import('../../i18n');
      await ensureLocale?.(locale);
      setLocale(locale);
      const { DEMOS } = await import('../demos');
      for (const demo of DEMOS) {
        const steps = demo.build();
        expect(steps.length, demo.id).toBeGreaterThan(2);
        expect(new Set(steps.map((s) => s.id)).size, `${demo.id}: step ids are unique`).toBe(steps.length);
        for (const s of steps) {
          for (const text of [s.title, s.description, ...(s.multiAction ?? []).map((m) => m.label), s.actionButton?.label ?? '']) {
            expect(text, `${demo.id}/${s.id}`).not.toMatch(/^demo\.|\{\w+\}/);
          }
        }
        expect(steps.at(-1)!.target, `${demo.id} ends on a centred card`).toBe('none');
      }
      setLocale('en');
    });
  }
});
