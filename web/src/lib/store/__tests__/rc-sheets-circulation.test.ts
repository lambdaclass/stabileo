import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { historyStore } from '../history.svelte';
import { uiStore } from '../ui.svelte';
import '../index';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../../model/building/draw-on-plan';
import { layoutCirculation, type CirculationSpec } from '../../model/building/circulation';
import { placeCirculation, placeCirculationAsLoads } from '../../model/building/circulation-on-plan';
import { preparePlatesForAnalysis } from '../physical-plates';
import { recognizePhysicalElements } from '../physical';
import { designStairFromFlight } from '../stair-link';
import { stairEntries } from '../stairs-pt';
import type { Level } from '../../model/grid';

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); historyStore.clear(); resultsStore.clear(); modelStore.setGrid({ axes: [], levels }); });

function frame() {
  const conc = modelStore.addMaterial({ name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 });
  const pts = [[0, 0], [7, 0], [14, 0], [14, 6], [7, 6], [0, 6]] as const;
  for (const [x, y] of pts) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: conc, fixBase: true });
  for (const [a, b] of [[[0, 0], [7, 0]], [[7, 0], [14, 0]], [[14, 0], [14, 6]], [[14, 6], [7, 6]], [[7, 6], [0, 6]], [[0, 6], [0, 0]], [[7, 0], [7, 6]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: conc });
  return conc;
}

function solved() {
  modelStore.addCombination('1.4D', [{ caseId: modelStore.model.loadCases[0]!.id, factor: 1.4 }]);
  expect(preparePlatesForAnalysis().ok).toBe(true);
  recognizePhysicalElements();
  const r = modelStore.solve3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  publishCombinations3D(modelStore.solveCombinations3D(false, false, true) as never);
  return buildSheetRows();
}

/** Up along y from the front beam's line, a square landing at the turn, then along x to the middle beam. */
const lStair: CirculationSpec = { path: [{ x: 1, y: 0.2 }, { x: 1, y: 4.4 }, { x: 6.8, y: 4.4 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };

describe("the Building mode's stairs and ramps in the sheets", () => {
  it('designs a stair of plates a flight at a time, each with the landing it reaches, and leaves none of its plates undesigned', () => {
    const conc = frame();
    const layout = layoutCirculation(lStair);
    expect(layout.flights.length).toBe(2);
    expect(layout.landings.length).toBe(1);
    const placed = placeCirculation(lStair, layout, { materialId: conc, waist: 0.2 });
    const sheets = solved();
    const rows = sheets.stair.filter((r) => r.demand.group === placed.groupId);
    expect(rows.map((r) => r.name)).toEqual(['E1-1', 'E1-2']);
    const run = layout.landings[0]!.run;
    expect(rows[0]!.demand.spec.landingTop).toBeCloseTo(run, 6);
    expect(rows[1]!.demand.spec.landingBottom).toBeCloseTo(run, 6);
    expect(rows.every((r) => r.demand.spec.ends === 'monolithic')).toBe(true);
    expect(rows.map((r) => r.key).sort(), 'linked to the stairs the desk keeps for each flight').toEqual(placed.stairs.map((id) => `stair:${id}`).sort());
    expect(new Set(rows.flatMap((r) => r.demand.quads)).size, 'its flights and its landing').toBe(placed.quads);
    expect(sheets.stair.length, 'the desk stairs are not listed a second time').toBe(2);
    expect((sheets.left ?? []).filter((l) => l.name === 'E1')).toEqual([]);
    for (const r of rows) expect(r.design).not.toBeNull();
  });

  it('spans a flight over the depth of the half landing it turns on, not over the way round it', () => {
    const conc = frame();
    const u: CirculationSpec = { path: [{ x: 1, y: 0.2 }, { x: 1, y: 5.2 }, { x: 2.4, y: 5.2 }, { x: 2.4, y: 0.2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    const layout = layoutCirculation(u);
    expect(layout.landings.map((l) => l.run), 'round the turn').toEqual([expect.closeTo(2.6, 9)]);
    placeCirculation(u, layout, { materialId: conc, waist: 0.2 });
    const rows = solved().stair.sort((a, b) => a.name.localeCompare(b.name));
    expect(rows[0]!.demand.spec.landingTop).toBeCloseTo(1.2, 6);
    expect(rows[1]!.demand.spec.landingBottom).toBeCloseTo(1.2, 6);
    for (const r of rows) expect(r.design!.geometry.span).toBeCloseTo(r.section.run + 1.2, 6);
  });

  it('keeps a desk stair for every flight, however fast they are made', () => {
    const steps = { riser: 0.175, tread: 0.28, steps: 8, waist: 0.15 };
    const ids = [designStairFromFlight(steps, 1.2, [1]), designStairFromFlight(steps, 1.2, [2]), designStairFromFlight(steps, 1.2, [3])];
    expect(new Set(ids).size).toBe(3);
    expect(stairEntries().filter((e) => ids.includes(e.id)).map((e) => e.analysisQuads)).toEqual([[1], [2], [3]]);
  });

  it('designs a stair put on its supports as loads as the simple span it was solved as', () => {
    const conc = frame();
    const spec: CirculationSpec = { path: [{ x: 8, y: 0.2 }, { x: 8, y: 5.8 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    const { groupId } = placeCirculationAsLoads(spec, layoutCirculation(spec), { materialId: conc, waist: 0.2, live: 4 });
    const row = solved().stair.find((r) => r.demand.group === groupId)!;
    expect(row).toMatchObject({ key: `stair:c${groupId}-0`, name: 'E1' });
    expect(row.demand.spec).toMatchObject({ ends: 'simple', waist: 0.2, live: 4 });
    expect(row.demand.presumed).toContain('rcSheets.stair.asLoadsSpan');
    expect(row.verifications.some((v) => v.label === 'rcSheets.v.stairTop')).toBe(false);
    expect(row.design).not.toBeNull();
    const thickness = row.verifications.find((v) => v.label === 'rcSheets.v.stairThickness')!;
    const developed = row.design!.geometry.developed;
    expect(Number(thickness.demand!.split(' ')[0]!.replace(',', '.')), 'h ≥ ℓ/20·(0.4 + fy/700), simply supported').toBeCloseTo((developed / 20) * (0.4 + 420 / 700) * 100, 0);
  });

  it('designs a ramp put as loads as a sloped slab with no steps, under any code', () => {
    const conc = frame();
    const spec: CirculationSpec = { path: [{ x: 8, y: 0.2 }, { x: 8, y: 5.8 }], kinds: ['ramp'], width: 1.5, zFrom: 2.4, zTo: 3, riserTarget: 0.175, maxSlope: 0.12 };
    const { groupId } = placeCirculationAsLoads(spec, layoutCirculation(spec), { materialId: conc, waist: 0.18, live: 5 });
    for (const code of ['cirsoc201-2025', 'en1992-1-1', 'ts500-2000'] as const) {
      setSheetCode(code);
      const row = solved().stair.find((r) => r.demand.group === groupId)!;
      expect(row.demand.spec.ramp, code).toBe(true);
      const g = row.design!.geometry;
      expect(g.rise, code).toBeCloseTo(0.6, 6);
      // Its head, drawn 0.2 m short of the beam at y = 6, is carried on to it, as a stair with plates is (`reachEnds`): it spans 5.8 m.
      expect(g.run, code).toBeCloseTo(5.8, 6);
      expect(row.design!.loads.deadFlight, `${code}: no steps' weight`).toBeCloseTo(25 * 0.18 / Math.cos(g.angleRad) + 1, 2);
      expect(row.section.outline[2], `${code}: the slope drawn straight from its foot to its head`).toEqual([5.8, 0.6]);
      expect(row.status, code).not.toBe('none');
      for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    }
    setSheetCode('cirsoc201-2025');
  });
});
