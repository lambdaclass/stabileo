/**
 * Every PRO example the gallery shows, opened as the page opens it, calculates with the Calculate
 * button's own path: its plates meshed or kept, then every combination. La Bombonera has its own file.
 * P-Delta is covered where it is computed; here the steel columns' frame is solved linear.
 */
import { describe, it, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { PRO_EXAMPLES } from '../pro-examples';
import { calculates, openAsThePage, pageFlush } from './pro-examples-calculate';

vi.mock('svelte', async (importOriginal) => {
  const svelte = await importOriginal<typeof import('svelte')>();
  return { ...svelte, flushSync: (fn?: () => unknown) => { const r = svelte.flushSync(fn as never); pageFlush.after(); return r; } };
});

const SHOWN = PRO_EXAMPLES.filter((e) => !e.hidden && e.id !== 'la-bombonera');

describe.each(SHOWN.map((e) => [e.id, e] as const))('%s', (id, ex) => {
  it('opens from the gallery and calculates', async () => {
    await openAsThePage(() => ex.load());
    if (modelStore.analysis?.perCombination === 'pdelta') modelStore.setAnalysis({ perCombination: 'linear' });
    await calculates(id);
  }, 300_000);
});
