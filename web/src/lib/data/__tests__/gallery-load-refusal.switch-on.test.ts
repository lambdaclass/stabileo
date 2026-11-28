import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PRO_EXAMPLES } from '../pro-examples';
import { initSolver } from '../../engine/wasm-solver';
import { runEngineActionAsync } from '../../store/engine-action';
import { uiStore } from '../../store/ui.svelte';
import { setLocale, t } from '../../i18n';
import { te } from '../../i18n/engine-text';
import { generateSavedLoads } from '../../store/saved-loads';
import '../../store/index';

vi.mock('../../store/saved-loads', async importOriginal => ({
  ...await importOriginal<typeof import('../../store/saved-loads')>(),
  generateSavedLoads: vi.fn(),
}));

beforeAll(async () => {
  await initSolver();
  uiStore.analysisMode = 'pro';
});
afterAll(() => {
  uiStore.analysisMode = '3d';
  setLocale('en');
});

const reasons = [
  { key: 'loadPlan.blocked.meshPhysicalPlate', params: { id: 37 } },
  { key: 'loadPlan.blocked.meshPhysicalPlate', params: { id: 61 } },
];

describe.skip('known wrong result: #2670 generated gallery load refusals', () => {
  it.each([['en', 'Could not generate loads'], ['es', 'No se pudieron generar las cargas']])(
    'shows both translated plate diagnostics for the named example in %s',
    async (language, heading) => {
      setLocale(language);
      const house = PRO_EXAMPLES.find(example => example.id === 'pro-rc-house')!;
      vi.mocked(generateSavedLoads).mockReturnValueOnce(reasons);
      const toast = vi.spyOn(uiStore, 'toast');
      try {
        await expect(runEngineActionAsync(() => house.load())).resolves.toBeUndefined();
        expect(toast).toHaveBeenCalledTimes(1);
        const [text, severity] = toast.mock.calls[0];
        expect(severity).toBe('error');
        for (const part of [heading, t(house.nameKey), ...reasons.map(te)]) expect(text).toContain(part);
        expect(text).not.toContain('loadPlan.');
        vi.mocked(generateSavedLoads).mockReturnValueOnce(null);
        await expect(runEngineActionAsync(() => house.load())).resolves.toBeUndefined();
        expect(toast).toHaveBeenCalledTimes(1);
      } finally {
        toast.mockRestore();
      }
    },
  );
});
