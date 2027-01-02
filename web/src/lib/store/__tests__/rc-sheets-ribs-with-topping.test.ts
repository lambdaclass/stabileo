/** The shear and the moment of ribs, against the statics of their bay: a cut through their members and the topping over them balances the loads at either side. */
import { beforeAll, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { draftBuilding } from '../../pro/ai-building/draft';
import { parsePlanBuildingSpec } from '../../pro/ai-building/plan-spec';
import { seatSlabSystem, type Ribs } from '../../model/building/slab-systems';
import { preparePlatesForAnalysis } from '../physical-plates';
import { syncDefinedLoadsForAnalysis } from '../defined-loads';
import { physicalGroups, recognizePhysicalElements } from '../physical';
import { publishCombinations3D } from '../active-results';
import { buildSheetRows, setSheetCode } from '../rc-sheets.svelte';
import { toppingParts } from '../../rc-sheets/rib-topping';
import type { DemandInput, DemandSet } from '../../rc-sheets/demands';
import type { AnalysisResults3D } from '../../engine/types-3d';
import * as wasmSolver from '../../engine/wasm-solver';

beforeAll(async () => { await wasmSolver.initSolver(); });

const X = 6, L = 5, DEAD = 1, LIVE = 3;
const RIBS: Ribs = { h: 0.3, c: 0.05, spacing: 0.6, rib: 0.12 };
/** From the middle of the topping to the middle of the rib under it, m. */
const LEVER = RIBS.h / 2;
type Line = [[number, number], [number, number]];
const W = (1.2 * (25 * (RIBS.c + (RIBS.rib * (RIBS.h - RIBS.c)) / RIBS.spacing) + DEAD) + 1.6 * LIVE) * RIBS.spacing;

/** The floor under its live load alone, which is even over it. */
let live: AnalysisResults3D;

interface Bay { size: number; type?: 'joist' | 'waffle'; turn?: number; turned?: boolean; spans?: number; heads?: number }

/** `spans` bays of ribs on their beams, the mesh of `size`, the whole floor turned `turn` degrees in plan; `turned`, every other rib member drawn from its far end. */
function bay({ size, type = 'joist', turn = 0, turned = false, spans = 1, heads = 0 }: Bay) {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const co = Math.cos((turn * Math.PI) / 180), si = Math.sin((turn * Math.PI) / 180), at = (x: number, y: number): [number, number] => [x * co - y * si, x * si + y * co];
  const ys = Array.from({ length: spans + 1 }, (_, i) => i * L), far = spans * L;
  const across: Line[] = heads ? [] : ys.map((y) => [at(0, y), at(X, y)]), along: Line[] = type === 'waffle' && !heads ? ys.slice(1).flatMap((y) => [0, X].map((x): Line => [at(x, y - L), at(x, y)])) : [];
  draftBuilding(parsePlanBuildingSpec({
    levels: [{ name: 'F', elevation: 0 }, { name: 'L1', elevation: 3 }],
    columns: ys.flatMap((y) => [at(0, y), at(X, y)]).map((p) => ({ at: p, b: 0.4, h: 0.4, from: 'F', to: 'L1' })),
    beams: [...across, ...along].map(([from, to]) => ({ level: 'L1', from, to, b: 0.3, h: 1 })),
    slabs: [{ level: 'L1', outline: [at(0, 0), at(X, 0), at(X, far), at(0, far)], thickness: RIBS.h, type, direction: 90 + turn }],
    dead_load: DEAD, live_load: LIVE,
  } as never));
  const g = physicalGroups().find((x) => x.physical.kind === 'slab')!;
  seatSlabSystem(g.id, type, { ...RIBS, ...(heads ? { head: heads } : {}) } as Ribs, 90 + turn);
  const data = modelStore.model.groups.get(g.id)!.data as { surface: { mesh: { size: number } } };
  data.surface = { ...data.surface, mesh: { ...data.surface.mesh, size } };
  if (!preparePlatesForAnalysis().ok) throw new Error('the slab was not meshed');
  syncDefinedLoadsForAnalysis();
  recognizePhysicalElements();
  if (turned) [...modelStore.elements.values()].filter((e) => e.slabRib !== undefined).forEach((e, k) => { if (k % 2) modelStore.updateElement(e.id, { nodeI: e.nodeJ, nodeJ: e.nodeI } as never); });
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('U', modelStore.model.loadCases.map((c) => ({ caseId: c.id, factor: c.type === 'L' ? 1.6 : 1.2 })));
  const r = modelStore.solve3D(true, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setResults3D(r as never);
  const solved = modelStore.solveCombinations3D(true, false, true) as unknown as { perCase: Map<number, AnalysisResults3D> };
  publishCombinations3D(solved as never);
  setSheetCode('cirsoc201-2025');
  live = solved.perCase.get(modelStore.model.loadCases.find((c) => c.type === 'L')!.id)!;
}
const ribRows = () => buildSheetRows().slab.find((s) => s.ribs?.length)!.ribs!;

/** The floor cut across at `t`, along its ribs or, `way` 1, a waffle's other way: the members cut, alone and with the topping of its ribs, and all its shells. */
function cutAt(t: number, { turn = 0 }: Bay, way = 0) {
  const slab = physicalGroups().find((x) => x.physical.kind === 'slab')!, a = ((turn + (way ? 0 : 90)) * Math.PI) / 180, u = { x: Math.cos(a), y: Math.sin(a) };
  const at = (id: number) => { const p = modelStore.nodes.get(id)!; return { t: p.x * u.x + p.y * u.y, off: p.y * u.x - p.x * u.y, z: p.z ?? 0 }; };
  const level = [...modelStore.elements.values()].filter((e) => at(e.nodeI).z > 2.9 && at(e.nodeJ).z > 2.9 && Math.abs(at(e.nodeI).off - at(e.nodeJ).off) < 1e-3);
  const stretch = (e: (typeof level)[number]) => { const i = at(e.nodeI), j = at(e.nodeJ); return { id: e.id, t0: Math.min(i.t, j.t), t1: Math.max(i.t, j.t), off: i.off }; };
  const input = { nodes: modelStore.nodes, shells: { nodes: modelStore.nodes, quads: modelStore.quads, plates: modelStore.plates }, groups: [{ id: slab.id, name: '', kind: 'slab', elements: [], quads: slab.members.quads ?? [], plates: slab.members.plates ?? [] }], sets: [] } as unknown as DemandInput;
  const set = { name: 'L', result: live } as unknown as DemandSet, cut = level.filter((e) => { const s = stretch(e); return s.t0 < t && s.t1 > t; });
  const part = toppingParts(input, slab.id, RIBS.spacing, u, level.filter((e) => e.slabRib === slab.id).map(stretch))(set);
  const { t0, t1 } = stretch(cut[0]!), shells = toppingParts(input, slab.id, 100, u, [{ id: -1, t0, t1, off: 0 }])(set).get(-1)!;
  const out = { members: 0, shear: 0, moment: 0, shells: shells.shear, middle: (t0 + t1) / 2, step: t1 - t0 };
  for (const e of cut) {
    const s = stretch(e), f = live.elementForces.find((q) => q.elementId === e.id)!, v = ((f.vzStart + f.vzEnd) / 2) * (at(e.nodeJ).t > at(e.nodeI).t ? 1 : -1), p = part.get(e.id) ?? { shear: 0, moment: 0 };
    expect([s.t0, s.t1], 'every member is cut between the same two lines of the mesh').toEqual([expect.closeTo(t0, 6), expect.closeTo(t1, 6)]);
    out.members += v; out.shear += v + p.shear; out.moment += (f.myStart + f.myEnd) / 2 + (e.slabRib === slab.id ? f.nStart * LEVER : 0) + p.moment;
  }
  return out;
}

const CUTS = [0.31, 1.01, 1.51, 2.45, 3.51, 4.51];

describe('a rib with its topping', () => {
  it.each([0.6, 0.5, 0.3, 0.15].flatMap((size) => [0, 30, 90].map((turn) => [size, turn] as const)))('balances the loads of its bay on a mesh of %s m, turned %s° in plan', (size, turn) => {
    const o = { size, turn };
    bay(o);
    const cuts = CUTS.map((t) => cutAt(t, o)), ends = cuts.map((c) => LIVE * X * ((c.middle * (L - c.middle)) / 2 - c.step ** 2 / 8) - c.moment);
    for (const c of cuts) {
      const due = LIVE * X * (L / 2 - c.middle);
      expect(c.shear, `shear at ${c.middle} m`).toBeCloseTo(due, 4);
      if (Math.abs(due) > 1) expect(Math.abs(c.members), `its members alone at ${c.middle} m`).toBeLessThan(0.98 * Math.abs(due));
    }
    for (const e of ends) expect(e, 'the moment over the beams, the same from every cut').toBeCloseTo(ends[0]!, 4);
  });

  it('balances them between two cuts of each of two bays over a middle beam', () => {
    for (const size of [0.6, 0.3]) {
      const o = { size, spans: 2 };
      bay(o);
      for (const from of [0, L]) {
        const [a, b] = [0.4, 4.4].map((t) => cutAt(from + t, o)), apart = b!.middle - a!.middle, load = LIVE * X;
        expect(a!.shear - b!.shear).toBeCloseTo(load * apart, 4);
        expect(b!.moment - a!.moment).toBeCloseTo(a!.shear * apart - (load * apart ** 2) / 2 - (load * (b!.step ** 2 - a!.step ** 2)) / 8, 4);
      }
    }
  });

  it('balances them both ways of a waffle, beside its solid heads too', () => {
    for (const size of [0.6, 0.3]) for (const turn of [0, 30]) {
      const o: Bay = { size, type: 'waffle', turn };
      bay(o);
      for (const [way, span, width] of [[0, L, X], [1, X, L]] as const) for (const k of [0.07, 0.26, 0.43, 0.81]) {
        const c = cutAt(k * span, o, way), due = LIVE * width * (span / 2 - c.middle);
        expect((c.members + c.shells) / due, `way ${way} at ${c.middle} m, every shell with every member`).toBeCloseTo(1, 2);
        if (k > 0.1) expect(Math.abs(c.shear / due - 1), `way ${way} at ${c.middle} m, each rib with its topping: all but a strip of 0.2 m with no rib`).toBeLessThan(0.02);
        else expect(Math.abs(c.shear), 'beside the solid heads their shells take the rest').toBeLessThan(1.001 * Math.abs(due));
      }
    }
  });

  it('is designed for its whole moment and shear, whichever way it is turned and its members were drawn (at 30° the mesh is another, and the hogging beside a column follows it)', () => {
    const rows = (o: Bay) => { bay(o); return ribRows()[0]!.demand; }, size = 0.6, one = rows({ size }), mid = cutAt(2.45, { size }), end = cutAt(0.31, { size });
    const each = X / RIBS.spacing, factor = W / (LIVE * RIBS.spacing), crest = (mid.moment + (Math.abs(mid.shear) * mid.step) / 2) / each;
    expect(one.mPos.value, 'no less than the mean of the ribs at the middle of the bay').toBeGreaterThan(crest * factor * 0.999);
    expect(one.vu.value, 'nor than their mean shear at the ends').toBeGreaterThan((end.shear / each) * factor);
    for (const [other, within] of [[{ size, turned: true }, 1e-6], [{ size, turn: 90 }, 1e-6], [{ size, turn: 30 }, 0.12]] as Array<[Bay, number]>) {
      const same = other.turn === 30 ? (['mPos', 'vu'] as const) : (['mPos', 'mNeg', 'vu'] as const);
      const d = rows(other);
      for (const q of same) expect(Math.abs(d[q].value / one[q].value - 1), `${q}, ${JSON.stringify(other)}`).toBeLessThan(within);
    }
  });
});
