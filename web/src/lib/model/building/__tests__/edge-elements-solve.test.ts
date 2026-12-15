/**
 * A storey drawn as the capture had it, solved through the app's path: walls flush with the columns'
 * outer faces (tied to them), a party-wall beam flush with them too, a door in one wall, and a slab
 * placed by a click in the panel they leave open on one side. It solves, and carries its weight
 * down to the ground.
 */
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { planDraw } from '../../../store/plan-draw.svelte';
import { physicalGroups } from '../../../store/physical';
import { beamFromRect, footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeWallOnPlan, setWallOpenings } from '../wall-on-plan';
import { slabOutlines } from '../slab-outlines';
import { slabSupport } from '../slab-support';
import type { Level } from '../../grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  planDraw.stop();
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; uiStore.clearSelection();
  modelStore.setGrid({ axes: [], levels });
  uiStore.nodeCreateZ = 0;
});

describe('a storey with party walls and an open panel', () => {
  it('solves, its walls tied to the columns, the door cut, the slab resting on the walls and the beam', async () => {
    for (const [x, y] of [[0, 0], [5, 0], [0, 6], [5, 6]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.4, 0.4, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    const wall = (p: { x: number; y: number }, q: { x: number; y: number }) => { const l = beamFromRect(p, q)!; return placeWallOnPlan({ a: l.a, b: l.b, thickness: l.width, levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, meshSize: 0.5, fixBase: true }); };
    // Flush with the outer faces: the left wall at x = −0.2 … −0.05, the bottom one at y = −0.2 … −0.05.
    expect(wall({ x: -0.2, y: -0.2 }, { x: -0.05, y: 6.2 }).created).toBe(1);
    expect(wall({ x: -0.2, y: -0.2 }, { x: 5.2, y: -0.05 }).created).toBe(1);
    // The top beam flush with the columns' outer face, a dropped one.
    expect(placeBeamOnPlan({ a: { x: 0, y: 6.1 }, b: { x: 5, y: 6.1 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1, typology: 'dropped' }).created).toBe(1);
    const left = physicalGroups().find((g) => g.physical.kind === 'wall' && g.name === 'M1')!;
    expect(typeof setWallOpenings(left.id, [{ offset: 2, width: 0.9, sill: 0, height: 2.1 }])).toBe('number');
    expect(modelStore.constraints.length, 'the walls tied to the columns').toBeGreaterThan(0);

    planDraw.start('slab');
    planDraw.setMode('panel');
    planDraw.add({ x: 2.5, y: 3 });
    planDraw.stop();
    const o = slabOutlines()[0];
    expect(o, 'the panel open on its right closes between the columns').toBeDefined();
    const rest = slabSupport(o!, modelStore.model.groups.get(o!.id)?.data);
    expect(rest.sides.filter((e) => e.support === 'wall')).toHaveLength(2);
    expect(rest.sides.filter((e) => e.support === 'beam')).toHaveLength(1);
    expect(rest.sides.filter((e) => e.support === 'free')).toHaveLength(1);

    const run = await runGlobalSolve({ directBase: true });
    expect(run, JSON.stringify(run)).toMatchObject({ ok: true });
    const r = resultsStore.results3D!;
    expect(r).toBeTruthy();
    const up = r.reactions.reduce((t, x) => t + x.fz, 0);
    expect(up, 'its weight carried down to the ground').toBeGreaterThan(0);
    for (const d of r.displacements) expect(Number.isFinite(d.uz) && Math.abs(d.uz) < 0.05).toBe(true);
  });
});
