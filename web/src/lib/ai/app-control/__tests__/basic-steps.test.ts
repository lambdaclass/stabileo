import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { historyStore, modelStore, uiStore } from '../../../store';
import { explainedSteps } from '../../../store/explained-steps.svelte';
import { offerStudy } from '../../../store/study-runs';
import { ADV_FUNCTIONS } from '../../../advanced/catalog';
import { OPEN_PANEL_EVENT } from '../../../tool-keys';
import { basicCommands } from '../basic';
import type { ChatHost } from '../types';

/**
 * The six step-by-step topics, asked by the assistant one after another. A topic's view takes
 * the place of the Advanced panel, so opening the next one cannot wait for that panel.
 */
const STEPS = ['stepsStiffness', 'stepsFlexibility', 'stepsContinuous', 'stepsFrames', 'stepsTrusses', 'stepsDeformation'] as const;
const command = (id: string) => basicCommands().find((c) => c.id === id)!;
const HOST: ChatHost = { draft: false, apply: async () => ({ ok: true }), discard: () => {} };

let opened: string[];
const noted = (e: Event) => { opened.push((e as CustomEvent<{ panel: string }>).detail.panel); };

beforeEach(() => {
  vi.useFakeTimers();
  uiStore.analysisMode = '2d';
  modelStore.clear();
  historyStore.clear();
  explainedSteps.close();
  opened = [];
  const page = new EventTarget();
  page.addEventListener(OPEN_PANEL_EVENT, noted);
  vi.stubGlobal('window', page);
});
afterEach(() => { vi.unstubAllGlobals(); explainedSteps.close(); vi.useRealTimers(); });

describe.each(['2d', '3d'] as const)('the step-by-step topics in Basic %s', (mode) => {
  beforeEach(() => { uiStore.analysisMode = mode; });

  it('are told to the model in words, never by a dictionary key', () => {
    for (const id of ['steps', ...STEPS]) {
      const c = command(id);
      expect(c.says, id).toMatch(/^open .+ step by step$/);
      expect(`${c.says} ${c.label}`, id).not.toMatch(/steps\.(group|catalog)\./);
    }
    expect(command('stepsStiffness').says).toBe('open the stiffness method step by step');
    expect(command('stepsFrames').says).toBe('open frames step by step');
  });

  it('open one after another with no panel to wait for: all six answer with the clock stopped', async () => {
    for (const id of STEPS) {
      const end = await command(id).run({}, HOST);
      expect(end, id).toEqual({ ok: true, stays: true });
      expect(explainedSteps.view, id).toBe('catalog');
      expect(explainedSteps.isOpen).toBe(true);
    }
    expect(opened).toEqual(STEPS.map(() => 'advanced'));
  });

  it('the catalogue itself opens the same way', async () => {
    expect(await command('steps').run({}, HOST)).toEqual({ ok: true, stays: true });
    expect(explainedSteps.view).toBe('catalog');
  });

  it('a function of the Advanced panel asked while a topic is open leaves the topic, so its panel comes back', async () => {
    await command('stepsStiffness').run({}, HOST);
    expect(explainedSteps.isOpen).toBe(true);
    const gone = offerStudy('basic', async (s) => ({ ok: true, data: { ran: s.id } }));
    try {
      const end = await command('modal').run({}, HOST);
      expect(explainedSteps.isOpen).toBe(false);
      expect(end).toMatchObject({ ok: true, data: { ran: 'modal' } });
    } finally { gone(); }
  });

  it('without its panel the rest still says so after its wait, as before', async () => {
    const asked = command('modal').run({}, HOST);
    await vi.advanceTimersByTimeAsync(8000);
    expect(await asked).toMatchObject({ ok: false });
  });
});

describe('every function of the Advanced panel has a title of its own for the model', () => {
  it('none is told as a key of the course dictionary', () => {
    uiStore.analysisMode = '2d';
    const steps = ADV_FUNCTIONS.filter((f) => f.titleKey.startsWith('steps.')).map((f) => f.id);
    expect(steps.sort()).toEqual(['steps', ...STEPS].sort());
  });
});
