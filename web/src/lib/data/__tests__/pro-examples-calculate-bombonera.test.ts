/**
 * La Bombonera, opened from the gallery as the page opens it and completed with «¡Completala!»,
 * calculates with the Calculate button's own path, on the stadium's own 2.4 m slab meshes.
 */
import { describe, it, expect, vi } from 'vitest';
import { modelStore } from '../../store/model.svelte';
import { physicalPlates } from '../../store/physical-plates';
import { PRO_EXAMPLES, completeBombonera } from '../pro-examples';
import { calculates, openAsThePage, pageFlush } from './pro-examples-calculate';

vi.mock('svelte', async (importOriginal) => {
  const svelte = await importOriginal<typeof import('svelte')>();
  return { ...svelte, flushSync: (fn?: () => unknown) => { const r = svelte.flushSync(fn as never); pageFlush.after(); return r; } };
});

function ownSlabs(): void {
  const plates = physicalPlates();
  expect(plates.length).toBeGreaterThan(600);
  expect(plates.filter((p) => p.physical.provenance !== 'declared' || p.surface.mesh?.size !== 2.4).map((p) => p.name)).toEqual([]);
  const loaded = new Set([...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad').map((g) => (g.data as { target?: { groupId?: number } }).target?.groupId));
  expect(plates.filter((p) => !loaded.has(p.id)).map((p) => p.name), 'plates without the stands\' loads').toEqual([]);
}

describe('La Bombonera', () => {
  it('opens from the gallery with its own slabs and their loads, and calculates', async () => {
    await openAsThePage(() => PRO_EXAMPLES.find((e) => e.id === 'la-bombonera')!.load());
    ownSlabs();
    await calculates('la-bombonera');
  }, 600_000);

  it('completed with «¡Completala!», keeps its own slabs and their loads, and calculates', async () => {
    await openAsThePage(() => completeBombonera());
    ownSlabs();
    await calculates('la-bombonera completed');
  }, 600_000);
});
