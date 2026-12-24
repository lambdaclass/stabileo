/**
 * A level's slab edges are read at the height its floor stands at. The party-wall building's floors
 * each hold a stair landing 1.4 m above them, and the level's beams were looked for at the mean of
 * the two heights: no slab found a beam, and every one lost its deflection to "solve the cases".
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { historyStore, modelStore, uiStore, resultsStore } from '..';
import { runGlobalSolve } from '../../engine/live-calc';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { galleryExample } from '../../data/__tests__/gallery-examples';
import { floorHeight } from '../../rc-sheets/slab-plan';
import { tp } from '../../i18n';

beforeAll(async () => { await wasmSolver.initSolver(); });

describe('the height a level is read at', () => {
  it('is the one most of its slab area lies at', () => {
    const floor = { x0: 0, x1: 8, y0: 0, y1: 20, z: 3 };
    expect(floorHeight([floor, { x0: 2, x1: 4, y0: 13, y1: 14, z: 4.4 }])).toBe(3);
    expect(floorHeight([])).toBeNull();
  });

  it('finds the beams of a floor that holds a stair landing, and every slab has its deflection', async () => {
    modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
    await galleryExample('pro-rc-party-wall').load();
    expect((await runGlobalSolve()).ok).toBe(true);
    setSheetCode('cirsoc201-2025');
    const rows = buildSheetRows();
    const corner = rows.slab.find((r) => r.name === `${tp('exData.plate.slab', { id: '1A–2Ba' })} · ${tp('exData.level.floor', { n: '1' })}`)!;
    expect(Object.values((corner.demand as unknown as { edges: Record<string, { kind: string }> }).edges).filter((e) => e.kind === 'beam')).toHaveLength(3);
    for (const r of rows.slab) expect(r.verifications.map((v) => v.label), r.name).not.toContain('rcSheets.v.deflectionNoService');
  }, 600_000);
});
