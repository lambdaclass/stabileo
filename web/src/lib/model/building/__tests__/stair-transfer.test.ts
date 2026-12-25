/**
 * Where a stair's weight goes, and that what it is given stays with it.
 *
 * A stair put on its supports as loads is solved apart, as one simply supported slab along its
 * walking line, and each end's reaction is put on what carries that end: the beams under it (each
 * stretch on one beam, so beams drawn over each other take it once), a strip of the slab it lands
 * on, or at the building's lowest level the ground, where it goes into the soil and not into the
 * structure. An end on none of these is said to rest on nothing, by the end, the review and the
 * diagnostics.
 *
 * Every expected value is worked out here from the stair's geometry, not read back from what the
 * code put: per metre of width, a uniform load q over a span S puts q·S/2 on each end. The solved
 * reactions are checked against it, force and where it acts (the reactions' moments about the
 * origin), case by case.
 *
 * Its live load as stated (7 kN/m², or 0) is the one it keeps through every change: to loads and
 * back to plates, saved and opened, undone and done again.
 */
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import fc from 'fast-check';
import * as wasmSolver from '../../../engine/wasm-solver';
import { historyStore, modelStore, uiStore } from '../../../store';
import { footprintAt, placeBeamOnPlan, placeColumnOnPlan } from '../draw-on-plan';
import { placeSlabOnPlan } from '../slab-on-plan';
import { layoutCirculation, type CirculationSpec } from '../circulation';
import { circulationLive, placeCirculation, placeCirculationAsLoads, storedCirculations, type CirculationEnd } from '../circulation-on-plan';
import { editCirculationWhy } from '../element-edits';
import { buildingIssues } from '../review';
import { endTransfers, transferHolds } from '../stair-transfer';
import { meshBeforeAnalysis, preparePlatesForAnalysis } from '../../../store/physical-plates';
import { syncDefinedLoadsForAnalysis } from '../../../store/defined-loads';
import { deserializeProjectOrThrow, serializeProject } from '../../../store/file';
import { checkCurrentModel } from '../../../engine/solve-diagnostics';
import type { Level } from '../../grid';

const RUNS = Number(process.env.FC_RUNS ?? 12);
const SEED = Number(process.env.FC_SEED ?? 20261222);
const DEAD = 1, LIVE = 2;
const WAIST = 0.15;

beforeAll(async () => {
  await new Promise((r) => setTimeout(r, 0));
  expect(wasmSolver.isSolverReady(), 'real WASM solver required').toBe(true);
});
beforeEach(() => { meshBeforeAnalysis.value = true; });

const levels: Level[] = [{ id: 'N0', name: 'PB', z: 0 }, { id: 'N1', name: 'P1', z: 3 }];

interface Frame {
  /** The beam under the head, as stretches of y at x = 4.5 (absent, none). */
  head?: Array<[number, number]>;
  /** A slab from the head to x = 6 at the top. */
  slab?: boolean;
  /** A tie beam at the ground under the foot. */
  groundBeam?: boolean;
  width?: number;
  y?: number;
}

/**
 * Four columns 6 × 5 m, beams round the top; a straight stair from the ground at x = 0.3 to the top
 * at x = 4.5, across y = `y`, whose head is carried by what `o` puts at x = 4.5. No other load.
 */
function frame(o: Frame = {}) {
  modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.setGrid({ axes: [], levels });
  for (const [x, y] of [[0, 0], [6, 0], [6, 5], [0, 5]] as const) {
    placeColumnOnPlan({ footprint: footprintAt({ x, y }, 0.3, 0.3, 0, [0, 0]), fixedPoint: [0, 0], levels, levelFrom: 'N0', levelTo: 'N1', materialId: 1, fixBase: true });
  }
  for (const [a, b] of [[[0, 0], [6, 0]], [[6, 0], [6, 5]], [[6, 5], [0, 5]], [[0, 5], [0, 0]]] as const) {
    placeBeamOnPlan({ a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  }
  for (const [y0, y1] of o.head ?? []) placeBeamOnPlan({ a: { x: 4.5, y: y0 }, b: { x: 4.5, y: y1 }, width: 0.2, height: 0.5, level: levels[1]!, materialId: 1 });
  if (o.slab) placeSlabOnPlan({ corners: [{ x: 4.5, y: 0 }, { x: 6, y: 0 }, { x: 6, y: 5 }, { x: 4.5, y: 5 }], level: levels[1]!, thickness: 0.15, materialId: 1 });
  if (o.groundBeam) placeBeamOnPlan({ a: { x: 0, y: 0 }, b: { x: 0, y: 5 }, width: 0.2, height: 0.4, level: levels[0]!, materialId: 1 });
  const y = o.y ?? 2.5;
  const spec: CirculationSpec = { path: [{ x: 0.3, y }, { x: 4.5, y }], width: o.width ?? 1.2, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, kinds: [] };
  return { spec, layout: layoutCirculation(spec) };
}

/** The reactions per metre of width a straight flight puts on each end, by case, worked out from its geometry. */
function expectedPerMetre(spec: CirculationSpec, live: number) {
  const f = layoutCirculation(spec).flights[0]!;
  const rho = modelStore.materials.get(1)!.rho;
  const S = f.length, cos = S / Math.hypot(S, f.zB - f.zA);
  const g = rho * WAIST / cos + rho * f.riser! / 2;
  return { S, dead: g * S / 2, live: live * S / 2 };
}

/** The line loads a stair put on beams, by case, kN. */
function lineLoads(): Map<number, number> {
  const out = new Map<number, number>();
  for (const l of modelStore.loads) {
    if (l.type !== 'distributed3d') continue;
    const d = l.data as unknown as { qZI: number; qZJ?: number; a?: number; b?: number; caseId?: number };
    const c = d.caseId ?? 1;
    out.set(c, (out.get(c) ?? 0) - ((d.qZI + (d.qZJ ?? d.qZI)) / 2) * ((d.b ?? 0) - (d.a ?? 0)));
  }
  return out;
}

/** The analysis as the Solve button runs it; each case's vertical reactions, and the point the load they balance acts at. */
function solve(): Map<number, { W: number; x: number; y: number }> {
  expect(preparePlatesForAnalysis()).toMatchObject({ ok: true });
  syncDefinedLoadsForAnalysis();
  const solved = modelStore.solveCombinations3D(false, false, true);
  expect(typeof solved === 'string' ? solved : null).toBeNull();
  const out = new Map<number, { W: number; x: number; y: number }>();
  for (const [c, r] of (solved as Exclude<typeof solved, string | null>).perCase) {
    let fz = 0, mx = 0, my = 0;
    for (const x of r.reactions) {
      const n = modelStore.nodes.get(x.nodeId)!;
      const z = n.z ?? 0;
      fz += x.fz; mx += n.y * x.fz - z * x.fy + x.mx; my += z * x.fx - n.x * x.fz + x.my;
    }
    out.set(c, { W: fz, x: fz ? -my / fz : NaN, y: fz ? mx / fz : NaN });
  }
  return out;
}

const issues = (kind: string) => buildingIssues().filter((i) => i.kind === kind);
const lostWarnings = () => checkCurrentModel().filter((d) => d.code === 'MODEL_STAIR_LOAD_LOST');

describe('a stair put on its supports as loads, end by end', () => {
  it('foot on the ground, head on the beam: the head carries g·S/2 and q·S/2 per metre, acting on the beam\'s line across the stair', () => {
    const { spec, layout } = frame({ head: [[0, 5]] });
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends).toEqual([{ on: 'ground', covered: 0 }, { on: 'beam', covered: 1 }]);
    const e = expectedPerMetre(spec, 7), W = spec.width;
    expect(lineLoads().get(DEAD)).toBeCloseTo(e.dead * W, 9);
    expect(lineLoads().get(LIVE)).toBeCloseTo(e.live * W, 9);
    expect(issues('stairHeadLost').concat(issues('stairFootLost'))).toEqual([]);
    expect(lostWarnings()).toEqual([]);
    const solved = solve();
    for (const [c, kN] of [[DEAD, e.dead * W], [LIVE, e.live * W]] as const) {
      const s = solved.get(c)!;
      expect(s.W, `case ${c}: the foot's half goes into the ground, not into the structure`).toBeCloseTo(kN, 6);
      expect(s.x, `case ${c}: on the beam`).toBeCloseTo(4.5, 6);
      expect(s.y, `case ${c}: across the stair`).toBeCloseTo(2.5, 6);
    }
  });

  it('a tie beam between the columns\' feet, 0.3 m behind the foot, takes the foot\'s half into the structure, the stair carried on to it', () => {
    const { spec, layout } = frame({ head: [[0, 5]], groundBeam: true });
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends).toEqual([{ on: 'beam', covered: 1 }, { on: 'beam', covered: 1 }]);
    expect(storedCirculations()[0]!.circulation.path.map((p) => [p.x, p.y])).toEqual([[0, 2.5], [4.5, 2.5]]);
    const e = expectedPerMetre({ ...spec, path: [{ x: 0, y: 2.5 }, { x: 4.5, y: 2.5 }] }, 7);
    const live = solve().get(LIVE)!;
    expect(live.W).toBeCloseTo(2 * e.live * spec.width, 6);
    expect(live.x, 'halfway between the foot\'s beam and the head\'s').toBeCloseTo(4.5 / 2, 6);
    expect(live.y).toBeCloseTo(2.5, 6);
  });

  it('two beams end to end under the head share it, each its own stretch, and none is lost', () => {
    const { spec, layout } = frame({ head: [[0, 2.2], [2.2, 5]] });
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends[1]).toEqual({ on: 'beam', covered: 1 });
    expect(lineLoads().get(LIVE)).toBeCloseTo(expectedPerMetre(spec, 7).live * spec.width, 9);
  });

  it('two beams drawn over each other under the head take it once, not twice', () => {
    const { spec, layout } = frame({ head: [[0, 5]] });
    const beam = [...modelStore.elements.values()].find((e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return Math.abs(a.x - 4.5) < 1e-9 && Math.abs(b.x - 4.5) < 1e-9 && (a.z ?? 0) === 3; })!;
    const twin = modelStore.addElement(beam.nodeI, beam.nodeJ, 'frame');
    modelStore.updateElement(twin, { sectionId: beam.sectionId, materialId: beam.materialId } as never);
    placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(lineLoads().get(LIVE)).toBeCloseTo(expectedPerMetre(spec, 7).live * spec.width, 9);
  });

  it('a beam under half the head: half the reaction is on nothing, and the review, the diagnostics and the numbers say so', () => {
    const { spec, layout } = frame({ head: [[0, 2.5]] });
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends[1]).toEqual({ on: 'nothing', covered: 0.5 });
    expect(lineLoads().get(LIVE)).toBeCloseTo(expectedPerMetre(spec, 7).live * spec.width / 2, 9);
    expect(issues('stairHeadLost').map((i) => [i.n, i.severity])).toEqual([[50, 'error']]);
    expect(lostWarnings().map((d) => d.details)).toEqual([expect.objectContaining({ end: 'head', carried: '50 %' })]);
  });

  it('no beam but a slab at the head: a strip of the slab takes it, all of it', () => {
    const { spec, layout } = frame({ slab: true });
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends[1]).toEqual({ on: 'slab', slab: expect.any(String) });
    expect(issues('stairHeadLost')).toEqual([]);
    const e = expectedPerMetre(spec, 7);
    const live = solve().get(LIVE)!;
    expect(live.W).toBeCloseTo(e.live * spec.width, 6);
    expect(live.y).toBeCloseTo(2.5, 6);
    // The strip is 0.2 m into the slab from the head: its centroid 0.1 m past it.
    expect(live.x).toBeCloseTo(4.6, 6);
  });

  it('a load at an end that goes into the ground is said as a finite share, not Infinity', () => {
    const nodes = new Map([[1, { x: 0, y: 0, z: 0 }], [2, { x: 1, y: 0, z: 0 }]]);
    const [foot] = endTransfers(
      { loads: [], live: 3, waist: WAIST, tag: 's', cases: [DEAD, LIVE], expected: [[10, 6], [10, 6]], ends: [{ on: 'ground', covered: 0 }, { on: 'beam', covered: 1 }] },
      { nodes, elements: new Map([[1, { nodeI: 1, nodeJ: 2 }]]), groups: new Map(), loads: [{ type: 'distributed3d', data: { generatedBy: 's:0', caseId: DEAD, elementId: 1, qZI: -8, qZJ: -8 } }] },
    )!;
    expect(foot!.share).toBeCloseTo(1.5, 9);
    expect(transferHolds(foot!)).toBe(false);
  });

  it('nothing at the head: all of it on nothing, said by the review, the diagnostics and the end itself', () => {
    const { spec, layout } = frame();
    const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    expect(r.ends[1]).toEqual({ on: 'nothing', covered: 0 });
    expect(r.supported).toEqual([true, false]);
    expect(issues('stairHeadLost').map((i) => i.n)).toEqual([100]);
    expect(lostWarnings()).toHaveLength(1);
  });
});

describe('a stair of plates put as loads where an end would rest on nothing', () => {
  it('is refused, naming the end, and the plates, their loads and the stair stay as they were', () => {
    const { spec, layout } = frame();
    const placed = placeCirculation(spec, layout, { materialId: 1, waist: WAIST, live: 7 });
    const before = { quads: [...modelStore.quads.keys()], loads: modelStore.loads.map((l) => l.data.id), groups: [...modelStore.model.groups.keys()] };
    const r = editCirculationWhy(placed.groupId!, { asLoads: true }, 1);
    expect(r).toEqual({ refused: 'transfer', ends: [{ on: 'ground', covered: 0 } as CirculationEnd, { on: 'nothing', covered: 0 } as CirculationEnd] });
    expect([...modelStore.quads.keys()]).toEqual(before.quads);
    expect(modelStore.loads.map((l) => l.data.id)).toEqual(before.loads);
    expect([...modelStore.model.groups.keys()]).toEqual(before.groups);
    expect(storedCirculations()[0]!.circulation.asLoads).toBeUndefined();
  });
});

describe('the live load a stair is given stays its own', () => {
  it.each([7, 0])('%s kN/m² as plates, as loads, as plates again, saved and opened, undone and done again', (live) => {
    const { spec, layout } = frame({ head: [[0, 5]] });
    const id = placeCirculation(spec, layout, { materialId: 1, waist: WAIST, live }).groupId!;
    expect(storedCirculations()[0]!.circulation.live, 'written, 0 included').toBe(live);
    const asLoads = editCirculationWhy(id, { asLoads: true }, 1);
    expect('id' in asLoads).toBe(true);
    const loads = storedCirculations()[0]!.circulation;
    expect(loads.asLoads?.live).toBe(live);
    const e = expectedPerMetre(spec, live);
    expect(lineLoads().get(LIVE) ?? 0).toBeCloseTo(e.live * spec.width, 9);
    const back = editCirculationWhy((asLoads as { id: number }).id, { asLoads: false }, 1);
    expect('id' in back).toBe(true);
    expect(storedCirculations()[0]!.circulation.live).toBe(live);
    const text = serializeProject();
    modelStore.clear();
    deserializeProjectOrThrow(text);
    uiStore.analysisMode = 'pro';
    expect(storedCirculations()[0]!.circulation.live).toBe(live);
    const st = storedCirculations()[0]!;
    expect(circulationLive(st)).toBe(live);
    historyStore.clear();
    const again = editCirculationWhy(st.id, { asLoads: true }, 1);
    expect(storedCirculations()[0]!.circulation.asLoads?.live).toBe(live);
    historyStore.undo();
    expect(storedCirculations()[0]!.circulation.asLoads, 'undone: plates again').toBeUndefined();
    expect(storedCirculations()[0]!.circulation.live).toBe(live);
    historyStore.redo();
    expect(storedCirculations()[0]!.circulation.asLoads?.live).toBe(live);
    expect('id' in again).toBe(true);
  });

  it('a stair of an older project, which wrote no live load down, keeps the one its plates carry', () => {
    const { spec, layout } = frame({ head: [[0, 5]] });
    const id = placeCirculation(spec, layout, { materialId: 1, waist: WAIST, live: 7 }).groupId!;
    const g = modelStore.model.groups.get(id)!;
    const { live: _l, uid: _u, ...old } = (g.data as { circulation: Record<string, unknown> }).circulation;
    modelStore.setGroupData(id, { ...(g.data as object), circulation: old });
    expect(circulationLive(storedCirculations()[0]!)).toBeCloseTo(7, 9);
    expect('id' in editCirculationWhy(id, { asLoads: true }, 1)).toBe(true);
    expect(storedCirculations()[0]!.circulation.asLoads?.live).toBeCloseTo(7, 9);
  });

  it('the explicit 7 and the one the stair keeps give the same reactions', () => {
    const run = (explicit: boolean) => {
      const { spec, layout } = frame({ head: [[0, 5]] });
      const id = placeCirculation(spec, layout, { materialId: 1, waist: WAIST, live: 7 }).groupId!;
      editCirculationWhy(id, { asLoads: true, ...(explicit ? { live: 7 } : {}) }, 1);
      return solve().get(LIVE)!.W;
    };
    expect(run(false)).toBeCloseTo(run(true), 9);
  });
});

describe('any straight stair put as loads, with a beam under any share of its head', () => {
  it('puts that share of q·S/2 per metre on the beam, and the rest is said to be on nothing', () => {
    fc.assert(fc.property(
      fc.record({
        width: fc.double({ min: 0.9, max: 1.6, noNaN: true }),
        y: fc.double({ min: 1.2, max: 3.8, noNaN: true }),
        cover: fc.double({ min: 0, max: 1, noNaN: true }),
        live: fc.constantFrom(0, 2, 3, 5, 7),
      }),
      (o) => {
        const lo = o.y - o.width / 2;
        const top = lo + o.cover * o.width;
        const { spec, layout } = frame({ width: o.width, y: o.y, ...(o.cover > 0.01 ? { head: [[0, top] as [number, number]] } : {}) });
        const share = o.cover > 0.01 ? Math.min(1, (top - lo) / o.width) : 0;
        const r = placeCirculationAsLoads(spec, layout, { materialId: 1, waist: WAIST, live: o.live });
        const e = expectedPerMetre(spec, o.live);
        expect(lineLoads().get(DEAD) ?? 0).toBeCloseTo(e.dead * o.width * share, 6);
        expect(lineLoads().get(LIVE) ?? 0).toBeCloseTo(e.live * o.width * share, 6);
        const head = r.ends[1];
        if (share >= 1 - 1e-3) expect(head).toEqual({ on: 'beam', covered: 1 });
        else {
          expect(head.on).toBe('nothing');
          expect((head as { covered: number }).covered).toBeCloseTo(share, 6);
          expect(issues('stairHeadLost').map((i) => i.n)).toEqual([Math.round(100 * (1 - share))]);
        }
      },
    ), { numRuns: RUNS, seed: SEED });
  });
});
