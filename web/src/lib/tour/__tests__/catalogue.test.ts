import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';

beforeAll(() => {
  const mem = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => mem.get(k) ?? null, setItem: (k: string, v: string) => void mem.set(k, v), removeItem: (k: string) => void mem.delete(k) });
});
// The demos' own timers (up to 120 ms) still reach for the stubbed window after the last test.
afterAll(async () => { await new Promise((r) => setTimeout(r, 200)); vi.unstubAllGlobals(); });
// The first import builds the whole app's stores and dictionaries; under a loaded machine that alone outruns the default 5 s.
beforeAll(async () => { await import('../demos'); }, 60_000);

describe('the tutorials catalogue', () => {
  it('lists the welcome and four PRO walkthroughs, each where it runs', async () => {
    const { DEMOS } = await import('../demos');
    expect(DEMOS.filter((d) => d.group === 'start').map((d) => [d.id, d.mode])).toEqual([['welcome', 'here']]);
    expect(DEMOS.filter((d) => d.group === 'pro').map((d) => [d.id, d.mode, d.desktopOnly])).toEqual([
      ['pro-tour', 'pro', true], ['pro-building', 'pro', true], ['pro-loads', 'pro', true], ['pro-analysis', 'pro', true],
    ]);
    expect(DEMOS.filter((d) => d.group === 'basics' || d.group === 'advanced').every((d) => d.mode === 'basico')).toBe(true);
  });

  it('lists Basic in the order it is best learned, then PRO, each tab handing on to its next', async () => {
    const { DEMOS, nextDemo, demoTab } = await import('../demos');
    expect(DEMOS.filter((d) => demoTab(d) === 'basic').map((d) => d.id)).toEqual([
      'basics-2d', 'modelling-2d', 'navigation', 'results', 'basics-3d', 'settings', 'kinematics', 'section-analysis',
    ]);
    expect(DEMOS.filter((d) => demoTab(d) === 'pro').map((d) => d.id)).toEqual(['pro-tour', 'pro-building', 'pro-loads', 'pro-analysis']);
    expect(nextDemo('settings')?.id).toBe('kinematics');
    expect(nextDemo('section-analysis')).toBeUndefined();
    expect(nextDemo('pro-loads')?.id).toBe('pro-analysis');
    expect(nextDemo('welcome')).toBeUndefined();
  });

  it('records a walkthrough as done on its last card, and offers the next one there unless the card has its own choices', async () => {
    const { stepsOf } = await import('../demos');
    const { tutorialProgress } = await import('../progress.svelte');
    const { t } = await import('../../i18n');
    const steps = stepsOf('basics-2d');
    const last = steps.at(-1)!;
    expect(last.multiAction?.map((m) => m.label)).toEqual([expect.stringContaining(t('demo.modelling.title'))]);
    expect(tutorialProgress.has('basics-2d')).toBe(false);
    steps[0].onEnter = undefined;
    last.onEnter?.();
    expect(tutorialProgress.has('basics-2d')).toBe(true);
    expect(localStorage.getItem('stabileo-tutorials-done')).toBe('["basics-2d"]');

    const welcome = stepsOf('welcome').at(-1)!;
    expect(welcome.multiAction?.map((m) => m.label)).not.toContainEqual(expect.stringContaining(t('demo.menu.nextUp').split('{')[0]));
    expect(stepsOf('section-analysis').at(-1)!.multiAction).toBeUndefined();
  });

  it('the admin site names every walkthrough as the menu does', async () => {
    const { DEMOS } = await import('../demos');
    const { DEMO_TITLE_KEYS } = await import('../demo-titles');
    expect(DEMO_TITLE_KEYS).toEqual(Object.fromEntries(DEMOS.map((d) => [d.id, d.titleKey])));
  });

  it('shows durations in whole minutes, never zero', async () => {
    const { menuMinutes } = await import('../demos');
    expect([menuMinutes(30), menuMinutes(60), menuMinutes(61), menuMinutes(240)]).toEqual([1, 1, 2, 4]);
  });

  it('building every walkthrough, as the menu search does, changes nothing in the editor', async () => {
    const { DEMOS } = await import('../demos');
    const { modelStore } = await import('../../store/model.svelte');
    const { uiStore } = await import('../../store/ui.svelte');
    const { tabManager } = await import('../../store/tabs.svelte');
    const state = () => JSON.stringify({ model: modelStore.snapshot(), mode: uiStore.analysisMode, tool: uiStore.currentTool, tabs: tabManager.tabs.length, active: tabManager.activeTabId });
    const before = state();
    for (const demo of DEMOS) demo.build();
    expect(state()).toBe(before);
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
