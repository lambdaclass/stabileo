/**
 * A stair modelled with plates whose head bears on the beam that edges a slab is analysed in PRO,
 * whatever was meshed first: the slab's mesh puts nodes along that beam, and the stair's plates are
 * meshed again to share each of them, carrying the loads its flights were given. What each case puts
 * on the stair is the same on any mesh, and the stair the desk designs follows its plate.
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import fc from 'fast-check';
import * as wasmSolver from '../../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '../../../store';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { layoutCirculation } from '../circulation';
import { placeCirculation } from '../circulation-on-plan';
import { buildingIssues } from '../review';
import {
  applyPlateMeshes, meshBeforeAnalysis, physicalPlates, planPlateMesh, planPlateMeshes, plateLoadDefs, plateShellKeys, plateStatus,
  onAfterPlateMeshes, platesNeedingMesh, preparePlatesForAnalysis, preparePlatesForAnalysisAsync,
} from '../../../store/physical-plates';
import { ensurePlates } from '../../../store/plates-from-shells';
import { plateAnalysisIssue } from '../../physical/plate-analysis';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { stairEntries } from '../../../store/stairs-pt';
import { stairPlates } from '../../../store/stair-link';
import { deserializeProjectOrThrow, serializeProject } from '../../../store/file';
import type { Level } from '../../grid';

const RUNS = Number(process.env.FC_RUNS ?? 12);
const SEED = Number(process.env.FC_SEED ?? 20261221);

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
beforeEach(() => { meshBeforeAnalysis.value = true; });

interface Frame { storey?: number; width?: number; run?: number; y?: number; size?: number }

/** Two bays of 3 × 5 m on columns, beams all round and between them, a slab on the right bay and a stair in the left one whose head bears on the middle beam. */
function frame(o: Frame = {}) {
  const h = o.storey ?? 3, width = o.width ?? 1.2, run = o.run ?? 2.8, y = o.y ?? 1.2;
  const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: h }];
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.setGrid({ axes: [], levels });
  for (const [x, yy] of [[0, 0], [3, 0], [6, 0], [6, 5], [3, 5], [0, 5]] as const) {
    placeColumnOnPlan({ footprint: footprintAt({ x, y: yy }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  }
  for (const [a, b] of [[[0, 0], [3, 0]], [[3, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [3, 5]], [[3, 5], [0, 5]], [[0, 5], [0, 0]], [[3, 0], [3, 5]]] as const) {
    placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  }
  placeSlabOnPlan({ corners: [{ x: 3, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 3, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
  const spec = { path: [{ x: 3 - run, y }, { x: 3, y }], width, zFrom: 0, zTo: h, riserTarget: 0.175, maxSlope: 0.08 };
  const placed = placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 3 });
  expect(placed.created).toBe(1);
  expect(buildingIssues().filter((i) => i.severity === 'error'), 'the stair is carried by the beam').toEqual([]);
  ensurePlates();
  if (o.size) {
    const slab = physicalPlates().find((p) => p.physical.kind === 'slab')!;
    modelStore.batch(() => { const g = modelStore.model.groups.get(slab.id)!; modelStore.setGroupData(slab.id, { ...(g.data as object), surface: { ...slab.surface, mesh: { ...slab.surface.mesh, size: o.size } } }); });
  }
  return { planArea: width * run };
}

const stairs = () => physicalPlates().filter((p) => p.physical.kind === 'stair');
const slabs = () => physicalPlates().filter((p) => p.physical.kind === 'slab');

function quadArea(id: number): number {
  const P = modelStore.quads.get(id)!.nodes.map((n) => modelStore.nodes.get(n)!);
  const d1 = [P[2]!.x - P[0]!.x, P[2]!.y - P[0]!.y, (P[2]!.z ?? 0) - (P[0]!.z ?? 0)], d2 = [P[3]!.x - P[1]!.x, P[3]!.y - P[1]!.y, (P[3]!.z ?? 0) - (P[1]!.z ?? 0)];
  return Math.hypot(d1[1]! * d2[2]! - d1[2]! * d2[1]!, d1[2]! * d2[0]! - d1[0]! * d2[2]!, d1[0]! * d2[1]! - d1[1]! * d2[0]!) / 2;
}

/** Σ q·A of the area loads on the given quads, by case, kN. */
function areaLoad(quads?: ReadonlySet<number>): Map<number, number> {
  syncDefinedLoadsForAnalysis();
  const out = new Map<number, number>();
  for (const l of modelStore.loads) {
    if (l.type !== 'surface3d' || l.data.on === 'plate' || (quads && !quads.has(l.data.quadId))) continue;
    const c = l.data.caseId ?? 1;
    out.set(c, (out.get(c) ?? 0) + l.data.q * quadArea(l.data.quadId));
  }
  return out;
}
const stairQuads = () => new Set(stairs().flatMap((p) => p.group.members.quads ?? []));

/** The analysis as the Solve button runs it: plates prepared, then every case solved; each case's vertical reactions balance its loads. */
function analyse() {
  const prep = preparePlatesForAnalysis();
  expect(prep, JSON.stringify(prep)).toMatchObject({ ok: true });
  for (const p of physicalPlates()) expect(plateStatus(p.id), p.name).toBe('current');
  expect(plateAnalysisIssue(modelStore.model as never), 'every joint shares its nodes').toBeNull();
  const loads = areaLoad();
  const solved = modelStore.solveCombinations3D(false, false, true);
  expect(typeof solved === 'string' ? solved : null).toBeNull();
  for (const [c, r] of (solved as Exclude<typeof solved, string | null>).perCase) {
    expect(r.reactions.reduce((s, x) => s + x.fz, 0), `case ${c}`).toBeCloseTo(loads.get(c) ?? 0, 6);
  }
}

describe('a stair whose head bears on the beam that edges a slab', () => {
  it('is analysed with the slab, sharing every node the slab puts along the beam', () => {
    const { planArea } = frame();
    const before = areaLoad(stairQuads());
    analyse();
    const stair = stairs()[0]!;
    expect(stair.group.members.quads!.length, 'meshed again, not kept on its first shells').toBeGreaterThan(2);
    expect(plateLoadDefs(stair.id).length, 'its loads are the plate\'s own, so they follow any mesh').toBe(before.size);
    const after = areaLoad(stairQuads());
    for (const [c, kN] of before) expect(after.get(c), `case ${c}`).toBeCloseTo(kN, 9);
    expect(after.get(2), 'the live load is 3 kN/m² of plan').toBeCloseTo(3 * planArea, 9);
  });

  it.each([['synchronous', preparePlatesForAnalysis], ['asynchronous', preparePlatesForAnalysisAsync]] as const)(
    'is analysed when the slab was meshed after the stair, which put the stair out of date (%s)', async (_mode, prepare) => {
      frame();
      const slab = slabs()[0]!;
      applyPlateMeshes([planPlateMesh(slab.id)!]);
      expect(plateStatus(stairs()[0]!.id)).toBe('stale');
      expect(await prepare()).toMatchObject({ ok: true });
      analyse();
    });

  it.each([0.5, 0.7, 0.35])('is analysed when the stair was meshed at %s m and the slab, at 0.4 m, not yet', (size) => {
    frame({ size: 0.4 });
    const stair = stairs()[0]!;
    expect(applyPlateMeshes([planPlateMesh(stair.id, { size })!]).refused).toEqual([]);
    expect(plateStatus(stair.id)).toBe('current');
    expect(plateStatus(slabs()[0]!.id)).toBe('unmeshed');
    analyse();
  });

  it('without meshing before the analysis, names the stair, and its pending mesh can be made from the plates panel', async () => {
    frame();
    applyPlateMeshes([planPlateMesh(slabs()[0]!.id)!]);
    meshBeforeAnalysis.value = false;
    const stair = stairs()[0]!;
    expect(preparePlatesForAnalysis()).toEqual({ ok: false, reason: 'needsMesh', plates: [stair.name] });
    const pending = platesNeedingMesh();
    expect(pending).toEqual([stair.id]);
    const plans = (await planPlateMeshes(pending))!;
    expect(plans.map((p) => p.localLoads), 'the flight\'s uniform loads are carried by the new mesh').toEqual([0]);
    expect(applyPlateMeshes(plans).refused).toEqual([]);
    analyse();
  });

  it('keeps the stair the desk designs on the plate\'s new mesh, and undo takes both back', () => {
    frame();
    const [entry] = stairEntries();
    expect(entry).toBeDefined();
    const first = [...entry!.analysisQuads!];
    analyse();
    const stair = stairs()[0]!;
    expect(stairPlates(stairEntries()[0]!).sort((a, b) => a - b)).toEqual([...stair.group.members.quads!].sort((a, b) => a - b));
    historyStore.undo();
    expect(stairEntries()[0]!.analysisQuads).toEqual(first);
    expect(first.every((q) => modelStore.quads.has(q))).toBe(true);
  });

  it('is analysed again as it was once saved and opened', () => {
    frame();
    analyse();
    const text = serializeProject();
    modelStore.clear();
    deserializeProjectOrThrow(text);
    uiStore.analysisMode = 'pro';
    expect(platesNeedingMesh()).toEqual([]);
    analyse();
  });

  it('meets the slab for any width, run, place, storey height and slab mesh size', () => {
    fc.assert(fc.property(
      fc.record({
        width: fc.double({ min: 0.9, max: 1.5, noNaN: true }),
        run: fc.double({ min: 2.2, max: 2.9, noNaN: true }),
        y: fc.double({ min: 0.8, max: 4.2, noNaN: true }),
        storey: fc.constantFrom(2.8, 3, 3.2),
        size: fc.constantFrom(0.4, 0.5, 0.6),
      }).filter((o) => o.y - o.width / 2 > 0.2 && o.y + o.width / 2 < 4.8),
      (o) => {
        frame(o);
        const before = areaLoad(stairQuads());
        analyse();
        const after = areaLoad(stairQuads());
        for (const [c, kN] of before) expect(after.get(c), `case ${c}`).toBeCloseTo(kN, 9);
        for (const key of stairs().flatMap((p) => plateShellKeys(p.id))) expect(key[0]).toBe('q');
      },
    ), { numRuns: RUNS, seed: SEED });
  });
});

describe('a stair modelled with plates that rests on a slab without sharing its mesh', () => {
  it('still stops the analysis, named, and the analysis leaves its plates and loads as they are', () => {
    const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    modelStore.setGrid({ axes: [], levels });
    for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
    for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
    placeSlabOnPlan({ corners: [{ x: 0, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 0, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
    const spec = { path: [{ x: 0.8, y: 1.2 }, { x: 5, y: 1.2 }], width: 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08 };
    placeCirculation(spec, layoutCirculation(spec), { materialId: 1, waist: 0.15, live: 3 });
    expect(buildingIssues().some((i) => i.kind === 'stairOnSlab')).toBe(true);
    ensurePlates();
    const quads = stairs().map((p) => [...(p.group.members.quads ?? [])]);
    const loads = areaLoad(stairQuads());
    const prep = preparePlatesForAnalysis();
    expect(prep.ok).toBe(false);
    expect(prep.ok === false && 'error' in prep ? prep.error : JSON.stringify(prep)).toContain('E1');
    expect(stairs().map((p) => [...(p.group.members.quads ?? [])])).toEqual(quads);
    expect(areaLoad(stairQuads())).toEqual(loads);
    expect(stairs().flatMap((p) => plateLoadDefs(p.id))).toEqual([]);
  });
});

let failMidway = false;
onAfterPlateMeshes(() => { if (failMidway) throw new Error('induced failure after the first meshes'); return 0; });

/** What an analysis may change of the model: its shells, nodes, loads and plates' state. */
const state = () => JSON.stringify({
  quads: [...modelStore.quads.keys()], nodes: [...modelStore.nodes.keys()], loads: modelStore.loads.map((l) => l.data.id),
  groups: [...modelStore.model.groups.values()].map((g) => [g.id, g.members, g.data]), stale: platesNeedingMesh({ coarse: false }),
});

describe('a stair whose meshing fails half way', () => {
  it.each([['synchronous', preparePlatesForAnalysis], ['asynchronous', preparePlatesForAnalysisAsync]] as const)(
    'leaves the model as it was before the analysis, which then runs as if nothing had happened (%s)', async (_mode, prepare) => {
      frame();
      const before = state();
      const saved = serializeProject();
      failMidway = true;
      try {
        await expect(async () => { await prepare(); }).rejects.toThrow(/induced failure/);
      } finally { failMidway = false; }
      expect(state()).toBe(before);
      analyse();
      modelStore.clear();
      deserializeProjectOrThrow(saved);
      uiStore.analysisMode = 'pro';
      analyse();
    });
});

describe('the loads on a stair\'s plates the analysis meshes again', () => {
  it('a load a person put on one plate only stops the new mesh, said, and nothing of it is lost or moved', () => {
    frame();
    const stair = stairs()[0]!;
    const q = stair.group.members.quads![0]!;
    modelStore.addSurfaceLoad3D(q, 4, 2);
    const slab = slabs()[0]!;
    applyPlateMeshes([planPlateMesh(slab.id)!]);
    const loads = areaLoad(stairQuads());
    const quads = [...stair.group.members.quads!];
    const prep = preparePlatesForAnalysis();
    expect(prep.ok).toBe(false);
    expect(JSON.stringify(prep)).toMatch(/localLoads|E1|L\d/);
    expect(stairs()[0]!.group.members.quads).toEqual(quads);
    expect(areaLoad(stairQuads())).toEqual(loads);
  });

  it('uniform loads in every case it has, wind included, follow the new mesh case by case', () => {
    frame();
    const stair = stairs()[0]!;
    for (const q of stair.group.members.quads!) modelStore.addSurfaceLoad3D(q, 0.8, 3);
    const before = areaLoad(stairQuads());
    expect(before.size).toBe(3);
    analyse();
    const after = areaLoad(stairQuads());
    for (const [c, kN] of before) expect(after.get(c), `case ${c}`).toBeCloseTo(kN, 9);
    expect(plateLoadDefs(stairs()[0]!.id).length).toBe(3);
  });
});
