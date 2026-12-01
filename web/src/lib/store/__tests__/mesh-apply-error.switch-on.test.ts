import { it, expect, vi, afterEach } from 'vitest';
import { tp } from '../../i18n';

const run = vi.hoisted(() => ({ landed: 0 }));
vi.mock('../physical-plates', async (original) => ({
  ...(await original<typeof import('../physical-plates')>()),
  amendWithPlateMeshesAsync: async (_plans: unknown, onProgress?: (done: number, total: number) => void) => {
    onProgress?.(0, 3);
    for (let k = 1; k <= run.landed; k++) onProgress?.(k, 3);
    throw new Error('meshing failed');
  },
}));

import { uiStore } from '../ui.svelte';
import { remeshInBackground } from '../mesh-apply';
import { meshProgress } from '../mesh-progress.svelte';
import type { PlateMeshPlan } from '../physical-plates';

afterEach(() => { vi.restoreAllMocks(); });

it.each([0, 2])('a background remesh that throws after %i plates landed reports the plate it could not mesh, and no count of plates meshed', async (landed) => {
  run.landed = landed;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  const toast = vi.spyOn(uiStore, 'toast');
  const then = vi.fn();
  remeshInBackground({ id: 41 } as PlateMeshPlan, then);
  await vi.waitFor(() => expect(meshProgress.now).toBeNull());
  expect(then).not.toHaveBeenCalled();
  expect(toast).toHaveBeenCalledTimes(1);
  const [message, kind] = toast.mock.calls[0]!;
  expect(kind).toBe('error');
  expect(message).toContain('#41');
  expect(message).not.toContain(tp('plates.meshApplied', { plates: 0, cells: 0 }));
});
