import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { deserializeProject, serializeProject } from '../file';
import { floorSettings, floorVibration, setFloorSettings } from '../floor-vibration';
import { steelPieces } from '../../steel-sheets/pieces';
import type { SheetPiece } from '../../steel-sheets/sheet';
import { vibrationTable } from '../../steel-sheets/vibration-table';
import { floorModes, slabInertia, uncrackedInertia } from '../../engine/codes/brazil/nbr8800/floor-vibration';

const I = { a: 8.45e-3, iy: 2.313e-4, h: 0.4 }, LEVEL = '+4.00';

describe('floor vibration read from the model', () => {
  let ids: number[];
  beforeAll(async () => { await initSolver(); });
  beforeEach(() => { uiStore.analysisMode = 'pro'; });
  afterEach(() => { modelStore.clear(); uiStore.analysisMode = '3d'; });

  /** Two bays of 8 m of secondary beams at each third of a 9 m main beam; D 9 kN/m and L 6 kN/m on the secondaries. */
  function floor(): void {
    modelStore.clear();
    for (const c of modelStore.loadCases.slice(1)) modelStore.removeLoadCase(c.id);
    const dead = modelStore.loadCases[0]!.id, live = modelStore.addLoadCase('L', 'L');
    const steel = modelStore.addMaterial({ name: 'A572', e: 200000, nu: 0.3, rho: 0, fy: 345 } as never);
    const section = modelStore.addSection({ name: 'IPE 400', a: I.a, iy: I.iy, iz: 1.3e-5, j: 5e-7, b: 0.18, h: I.h, tw: 0.0086, tf: 0.0135, shape: 'I', fabrication: 'rolled' } as never);
    const n = new Map<string, number>(), at = (x: number, y: number) => { const k = `${x},${y}`; if (!n.has(k)) n.set(k, modelStore.addNode(x, y, 4)); return n.get(k)!; };
    ids = [];
    const add = (p: number, q: number, load = false) => {
      const id = modelStore.addElement(p, q, 'frame'); ids.push(id);
      modelStore.updateElementMaterial(id, steel); modelStore.updateElementSection(id, section);
      if (load) { modelStore.addDistributedLoad3D(id, 0, 0, -9, -9, undefined, undefined, dead); modelStore.addDistributedLoad3D(id, 0, 0, -6, -6, undefined, undefined, live); }
    };
    for (const y of [0, 8, 16]) for (const x of [0, 3, 6]) add(at(x, y), at(x + 3, y));
    for (const x of [3, 6]) { add(at(x, 0), at(x, 8), true); add(at(x, 16), at(x, 8), true); }
    for (const x of [0, 9]) for (const y of [0, 8, 16]) modelStore.addSupport(at(x, y), 'fixed3d');
  }
  function solve(): void {
    const r = modelStore.solveCombinations3D(false, false, true);
    if (!r || typeof r === 'string') throw new Error(String(r));
    resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  }
  const pieces = () => steelPieces(modelStore.model as never, ids, () => 'g') as unknown as SheetPiece[];

  it('takes the mass from the solved loads and the inertias from the profiles', () => {
    floor(); solve();
    setFloorSettings(LEVEL, { tc: 0.08, hF: 0.06, ceiling: true });
    const rows = floorVibration(pieces());
    expect(rows).toHaveLength(1);
    const slab = { tc: 0.08, hF: 0.06, light: false }, mass = (9 + 0.1 * 6) / 3 * 1000 / 9.81, row = rows[0]!;
    expect(row.secondaries).toHaveLength(4);
    expect(row.mass! / mass).toBeCloseTo(1, 4);
    const by = floorModes({ mass, Lb: 8, b: 3, Ib: uncrackedInertia(I, slab, 8, 3), Is: slabInertia(slab), spacings: 3, Ip: uncrackedInertia(I, slab, 9, 8), np: 1, nb: 2, use: 'office', ceiling: true, partitions: false, openPlan: false });
    expect(row.modes.map((m) => m.f0 / by.find((x) => x.mode === m.mode)!.f0)).toEqual([expect.closeTo(1, 4), expect.closeTo(1, 4)]);
    expect(row.governing!.verdict).toBe(row.verdict);
    const table = vibrationTable(rows, (k) => k, (v) => v);
    expect(table.rows).toHaveLength(2);
    for (const line of table.rows) expect(line).toHaveLength(table.header.length);
    expect(table.rows[0]!.slice(4, 7)).toEqual([8, 3, Math.round(mass)]);
    setFloorSettings(LEVEL, { use: 'parking' });
    expect(floorVibration(pieces())[0]!.mass! / (3000 / 9.81)).toBeCloseTo(1, 4);
  });

  it('asks for the slab and the mass it cannot read', () => {
    floor();
    resultsStore.clear3D();
    expect(floorVibration(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'slab' });
    setFloorSettings(LEVEL, { tc: 0.08 });
    expect(floorVibration(pieces())[0]).toMatchObject({ verdict: 'missing', missing: 'mass' });
    setFloorSettings(LEVEL, { mass: 350 });
    expect(floorVibration(pieces())[0]).toMatchObject({ mass: 350 });
  });

  it('the settings of each level are saved with the project, and undone', () => {
    floor();
    setFloorSettings(LEVEL, { use: 'ward', criterion: 'response', tc: 0.1 });
    const saved = serializeProject();
    setFloorSettings(LEVEL, { tc: undefined });
    expect(floorSettings(LEVEL).tc).toBeUndefined();
    deserializeProject(saved);
    expect(floorSettings(LEVEL)).toMatchObject({ use: 'ward', criterion: 'response', tc: 0.1 });
    expect(floorSettings('+8.00')).toMatchObject({ use: 'office', criterion: 'peak' });
  });

  it('a main beam at the edge of the floor has slab on one side only', () => {
    floor();
    for (const id of ids.filter((x) => { const e = modelStore.elements.get(x)!; return [e.nodeI, e.nodeJ].some((n) => modelStore.nodes.get(n)!.y > 8); })) modelStore.removeElement(id);
    ids = ids.filter((x) => modelStore.elements.has(x));
    solve();
    setFloorSettings(LEVEL, { tc: 0.08, hF: 0.06 });
    const row = floorVibration(pieces())[0]!, slab = { tc: 0.08, hF: 0.06, light: false };
    expect(row.bay.edge).toBe('main');
    expect(row.Ip).toBeCloseTo(uncrackedInertia(I, slab, 9, 8, true), 12);
    expect(row.Ib).toBeCloseTo(uncrackedInertia(I, slab, 8, 3), 12);
  });

  it('leaves out a slab or a mass outside the ranges a saved project keeps', () => {
    floor(); solve();
    setFloorSettings(LEVEL, { tc: 0.08, mass: 350 });
    setFloorSettings(LEVEL, { mass: 0, hF: -1 });
    expect(floorSettings(LEVEL)).toMatchObject({ tc: 0.08 });
    expect(floorSettings(LEVEL).mass).toBeUndefined();
    expect(floorSettings(LEVEL).hF).toBeUndefined();
    expect(Number.isFinite(floorVibration(pieces())[0]!.governing!.f0)).toBe(true);
  });
});
