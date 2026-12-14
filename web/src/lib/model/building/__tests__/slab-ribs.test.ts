import { describe, it, expect, beforeAll } from 'vitest';
import { unifiedPlates } from '../../../features';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { physicalGroups } from '../../../store/physical';
import { readSlabPanel } from '../../../store/slab-panel-reading';
import { isDesignedMember } from '../../../engine/design/behaviour-demands';
import * as wasmSolver from '../../../engine/wasm-solver';
import { RIB_GROUP_KIND, syncSlabRibs } from '../slab-ribs';
import { spanAngleOf } from '../slab-span';
import { DEFAULT_RIBS } from '../slab-systems';

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});

const corners: Array<[number, number]> = [[0, 0], [6, 0], [6, 4], [0, 4]];
const LIVE = 5;

/** A 6 × 4 m panel on four beams and four columns, its slab 0.25 m deep of the given type. */
function panel(type: string, direction: number, beam = { b: 0.2, h: 0.5 }) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: corners.map((at) => ({ at, b: 0.3, h: 0.3, from: 'F', to: 'L1' })),
    beams: corners.map((a, i) => ({ level: 'L1', from: a, to: corners[(i + 1) % 4]!, ...beam })),
    slabs: [{ level: 'L1', at: [3, 2], thickness: 0.25, type, direction }],
    dead_load: 0, live_load: LIVE,
  }));
  preparePlatesForAnalysis();
  syncDefinedLoadsForAnalysis();
}

const ribs = () => [...modelStore.model.groups.values()].filter((g) => g.kind === RIB_GROUP_KIND).flatMap((g) => g.members.elements ?? []);

/** The share of the floor's load the 6 m beams (along X) bring to the columns, under self weight and live load. */
function longBeamShare(): { long: number; maxSag: number } {
  const res = modelStore.solve3D(true, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  const top = new Set([...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - 3) < 1e-6 && corners.some(([x, y]) => Math.hypot(n.x - x, n.y - y) < 1e-6)).map((n) => n.id));
  const forces = new Map(res.elementForces.map((f) => [f.elementId, f]));
  let long = 0, short = 0;
  for (const g of physicalGroups().filter((x) => x.physical.kind === 'beam')) {
    const els = g.members.elements ?? [];
    const e0 = modelStore.elements.get(els[0]!)!;
    const alongX = Math.abs(modelStore.nodes.get(e0.nodeI)!.y - modelStore.nodes.get(e0.nodeJ)!.y) < 1e-6;
    for (const id of els) {
      const e = modelStore.elements.get(id)!, f = forces.get(id)!;
      const v = (top.has(e.nodeI) ? Math.abs(f.vzStart) : 0) + (top.has(e.nodeJ) ? Math.abs(f.vzEnd) : 0);
      if (alongX) long += v; else short += v;
    }
  }
  return { long: long / (long + short), maxSag: Math.max(...res.displacements.map((d) => -d.uz)) };
}

describe('a slab system in the analysis', () => {
  it('joists carry the floor to the beams they bear on: turned, the load turns with them', () => {
    panel('solid', 0);
    const solid = longBeamShare();
    panel('joist', 90);
    expect(ribs().length, 'joists as members under the topping').toBeGreaterThan(20);
    const across = longBeamShare();
    panel('joist', 0);
    const along = longBeamShare();
    expect(across.long, 'joists spanning Y bear on the beams along X').toBeGreaterThan(solid.long + 0.1);
    expect(along.long, 'joists spanning X bear on the beams along Y').toBeLessThan(solid.long - 0.1);
    expect(along.maxSag, 'joists spanning the long way sag more').toBeGreaterThan(1.3 * across.maxSag);
  });

  it('a waffle works both ways, and is stiffer than joists of its depth', () => {
    panel('solid', 0);
    const solid = longBeamShare();
    panel('waffle', 0);
    const waffle = longBeamShare();
    panel('joist', 0);
    const joist = longBeamShare();
    expect(Math.abs(waffle.long - solid.long), 'shared out between the beams as a solid slab shares it').toBeLessThan(0.05);
    expect(waffle.maxSag).toBeLessThan(joist.maxSag);
  });

  it('hollow-core planks bear simply: their ends release bending and the panel reads no moment from the beams\' faces in', () => {
    panel('hollowCore', 90, { b: 0.3, h: 1.2 });
    const planks = ribs().map((id) => modelStore.elements.get(id)!);
    expect(planks.length).toBeGreaterThan(5);
    const uses = new Map<number, number>();
    for (const e of planks) for (const n of [e.nodeI, e.nodeJ]) uses.set(n, (uses.get(n) ?? 0) + 1);
    const ends = planks.flatMap((e) => [[e.nodeI, e.releaseI.my], [e.nodeJ, e.releaseJ.my]] as Array<[number, boolean]>);
    expect(ends.filter(([n]) => uses.get(n) === 1).every(([, released]) => released), 'each plank pinned where it bears').toBe(true);
    expect(ends.filter(([n]) => uses.get(n)! > 1).some(([, released]) => released), 'continuous along its length').toBe(false);
    const combo = modelStore.solveCombinations3D(true, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    const g = physicalGroups().find((x) => x.physical.kind === 'slab')!;
    const r = readSlabPanel(g, undefined, spanAngleOf(g.data) ?? 90)!;
    const beyondFace = r.neg.filter((x) => x.at > 0.3 / 2 && x.at < r.span - 0.3 / 2);
    expect(beyondFace.length).toBeGreaterThan(3);
    expect(Math.max(...beyondFace.map((x) => Math.abs(x.m))), 'no hogging from the beams\' faces in').toBeLessThan(0.05);
    expect(Math.max(...r.pos.map((p) => p.m))).toBeGreaterThan(10);
  });

  it('the design reads a joist floor as its T: span moment and the mean of its ends make up qL²/8', () => {
    panel('joist', 0, { b: 0.3, h: 1.2 });
    const combo = modelStore.solveCombinations3D(true, false, true);
    if (!combo || typeof combo === 'string') throw new Error(String(combo));
    resultsStore.setCombinationResults3D(combo.perCase, combo.perCombo, combo.envelope);
    const g = physicalGroups().find((x) => x.physical.kind === 'slab')!;
    const r = readSlabPanel(g, undefined, spanAngleOf(g.data) ?? 0)!;
    expect(r.dead, 'the system\'s own weight is not a load on it').toBeCloseTo(0, 9);
    const mid = Math.max(...r.pos.map((p) => p.m));
    const ends = (Math.abs(r.neg[0]!.m) + Math.abs(r.neg[r.neg.length - 1]!.m)) / 2;
    const weight = 25 * (DEFAULT_RIBS.c + (DEFAULT_RIBS.rib * (0.25 - DEFAULT_RIBS.c)) / DEFAULT_RIBS.spacing);
    const clear = 6 - 0.3;
    const statics = ((1.2 * weight + 1.6 * LIVE) * clear * clear) / 8;
    expect((mid + ends) / statics).toBeGreaterThan(0.85);
    expect((mid + ends) / statics).toBeLessThan(1.05);
  });

  it('a rib is designed with its slab, not as a member, and a copy of one left outside its slab goes at the next analysis', () => {
    panel('joist', 90);
    const id = ribs()[0]!;
    const e = modelStore.elements.get(id)!;
    expect(isDesignedMember(e, modelStore.sections)).toBe(false);
    const stray = modelStore.addElement(e.nodeI, e.nodeJ);
    modelStore.updateElement(stray, { slabRib: e.slabRib } as never);
    syncSlabRibs();
    expect(modelStore.elements.has(stray)).toBe(false);
    expect(modelStore.elements.has(id)).toBe(true);
  });
});

describe('the plan after an analysis put the ribs in', () => {
  it('reads the panels and the beams of the level as drawn, not the ribs', async () => {
    const { panelAround } = await import('../slab-panels');
    const { beamsAtLevel } = await import('../draw-on-plan');
    const { supportsAtLevel } = await import('../plan-supports');
    panel('joist', 90);
    expect(ribs().length).toBeGreaterThan(20);
    const outline = panelAround({ x: 3, y: 2 }, 3)!;
    const xs = outline.map((p) => p.x), ys = outline.map((p) => p.y);
    expect(Math.max(...xs) - Math.min(...xs), 'the panel spans beam to beam').toBeGreaterThan(5.5);
    expect(Math.max(...ys) - Math.min(...ys)).toBeGreaterThan(3.5);
    const rib = new Set(ribs());
    expect(beamsAtLevel(3).filter((b) => rib.has(b.id))).toEqual([]);
    expect(supportsAtLevel(3).filter((s) => s.bar && rib.has(s.bar.id))).toEqual([]);
  });
});

describe.runIf(!unifiedPlates())('ribs changed after a slab was meshed at the solve', () => {
  it('a slab placed to be meshed at the solve is meshed again along its new joists', async () => {
    const { parseBuildingSpec } = await import('../../../pro/ai-building/spec');
    const { seatSlabSystem } = await import('../slab-systems');
    const { meshDeferredSlabs } = await import('../deferred-slabs');
    modelStore.clear(); historyStore.clear();
    draftBuilding(parseBuildingSpec({ axes_x: [0, 6], axes_y: [0, 4], column_section: { b: 0.3, h: 0.3 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.25, wall_thickness: 0.2, dead_load: 0, live_load: 5,
      levels: [{ name: 'F', elevation: 0, columns: [] }, { name: 'L1', elevation: 3, columns: [[0, 0], [1, 0], [1, 1], [0, 1]], beams: [{ from: [0, 0], to: [1, 0] }, { from: [1, 0], to: [1, 1] }, { from: [0, 1], to: [1, 1] }, { from: [0, 0], to: [0, 1] }], slabs: [[0, 0]], walls: [] }] }));
    const g = physicalGroups().find((x) => x.physical.kind === 'slab')!;
    modelStore.setGroupData(g.id, { ...(modelStore.model.groups.get(g.id)!.data ?? {}), typology: 'joist' });
    const loose = () => {
      const shell = new Set([...modelStore.quads.values(), ...modelStore.plates.values()].flatMap((q) => q.nodes));
      return ribs().flatMap((id) => { const e = modelStore.elements.get(id)!; return [e.nodeI, e.nodeJ]; }).filter((n) => !shell.has(n));
    };
    seatSlabSystem(g.id, 'joist', { ...DEFAULT_RIBS, h: 0.25 }, 'x');
    meshDeferredSlabs(); preparePlatesForAnalysis();
    expect(ribs().length).toBeGreaterThan(20);
    expect(loose()).toEqual([]);
    seatSlabSystem(g.id, 'joist', { ...DEFAULT_RIBS, h: 0.25, spacing: 0.45 }, 'y');
    expect(meshDeferredSlabs().slabs, 'meshed again').toBe(1);
    preparePlatesForAnalysis();
    expect(loose()).toEqual([]);
    const along = ribs().map((id) => modelStore.elements.get(id)!).every((e) => Math.abs(modelStore.nodes.get(e.nodeI)!.x - modelStore.nodes.get(e.nodeJ)!.x) < 1e-6);
    expect(along, 'the joists now run along Y').toBe(true);
  });
});
