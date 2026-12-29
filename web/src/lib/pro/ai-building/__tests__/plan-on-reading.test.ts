import { storedCirculations } from '../../../model/building/circulation-on-plan';
import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import { historyStore } from '../../../store/history.svelte';
import '../../../store/index';
import { draftBuilding } from '../draft';
import { parsePlanBuildingSpec } from '../plan-spec';
import { slabOutlines } from '../../../model/building/slab-outlines';
import { physicalGroups } from '../../../store/physical';
import { uiStore } from '../../../store/ui.svelte';
import type { ConfirmedReading } from '../../../plan-reading/stair-study';
import { flight, held, reading, ringBuilding, RING } from './reading-fixture';

type Placed = { refused?: string[]; problems?: string[]; exits?: Array<{ status: string; share: number; clearM: number | null; carried: boolean; asAsked: boolean }> };
const notes = (r: object) => ((r as Placed).refused ?? []).join('\n');
const problems = (r: object) => ((r as Placed).problems ?? []).join('\n');
const shoelace = (pts: Array<{ x: number; y: number }>) => Math.abs(pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]!; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;
const net = (z: number) => slabOutlines().filter((o) => Math.abs(o.z - z) < 1e-6).reduce((s, o) => s + shoelace(o.pts) - o.holes.reduce((h, l) => h + shoelace(l), 0), 0);
const stairs = () => physicalGroups().filter((g) => g.physical.kind === 'stair');
const RING_AREA = 2.7 * 5.08;

function build(spec: Record<string, unknown>, r?: ConfirmedReading | null) {
  return draftBuilding(parsePlanBuildingSpec(spec), { reading: r ?? null });
}

/** Whether a point of the plan lies on a slab of level z (inside its outline and out of its holes). */
function covered(z: number, x: number, y: number): boolean {
  const inside = (pts: Array<{ x: number; y: number }>) => {
    let c = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const a = pts[i]!, b = pts[j]!;
      if ((a.y > y) !== (b.y > y) && x < ((b.x - a.x) * (y - a.y)) / (b.y - a.y) + a.x) c = !c;
    }
    return c;
  };
  return slabOutlines().some((o) => Math.abs(o.z - z) < 1e-6 && inside(o.pts) && !o.holes.some(inside));
}

describe('a building on the plan without a confirmed reading (the DXF template, and every build while planReading is off)', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });

  it('is placed as written: a stair into a closed roof stands, the roof stays whole, and the slab left over its 6.72 m² of plan is a problem', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['Techo', 3]], slabs: [{ level: 'Techo', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'PB', top: 'Techo' }] }));
    expect(stairs()).toHaveLength(1);
    expect(net(3)).toBeCloseTo(RING_AREA, 6);
    expect(problems(r)).toMatch(/^stair 1 \(PB→Techo\): slab L1 at 3\.00 m still lies over 6\.72 m² of its well$/);
    expect(notes(r)).not.toMatch(/reading|well/);
  });

  it('keeps no trace of a reading built before it: the same spec places the same model', () => {
    const spec = ringBuilding({ levels: [['PB', 0], ['P1', 3], ['Techo', 6]], slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'P1', top: 'Techo' }] });
    build(spec, reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    modelStore.clear(); historyStore.clear();
    const r = build(spec);
    expect(stairs()).toHaveLength(1);
    expect(net(3)).toBeCloseTo(RING_AREA, 6);
    expect(notes(r)).not.toMatch(/reading/);
  });
});

describe('the stair of the top storey and the roof, on a confirmed reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });
  const one = (top: ReturnType<typeof held>[], flights = [] as ReturnType<typeof flight>[]) => reading([['PB', 0]], flights, top);
  const roofSlab = { level: 'Techo', outline: RING, thickness: 0.12 };

  const roofAroundWell = { level: 'Techo', outline: [[-0.12, -0.12], [2.58, -0.12], [2.58, 1.33], [-0.12, 1.33]], thickness: 0.12 };
  for (const [name, slabs, area] of [['a closed roof', [roofSlab], RING_AREA], ['a roof the AI left open over the well', [roofAroundWell], 2.7 * 1.45], ['no roof slab', [], 0]] as const) {
    it(`builds no flight on to the roof when the engineer said it stops, with ${name}`, () => {
      const r = build(ringBuilding({ levels: [['PB', 0], ['Techo', 3]], slabs: [...slabs], stairs: [{ bottom: 'PB', top: 'Techo' }] }), one([held('PB', 'declined')]));
      expect(stairs()).toHaveLength(0);
      expect(notes(r)).toMatch(/stair 1 .*not built: the engineer said this stair climbs no further/);
      expect(net(3)).toBeCloseTo(area, 6);
    });
  }

  it('builds none either while the reading leaves it undecided, keeps the roof closed and says so', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['P1', 3], ['Techo', 6]], slabs: [roofSlab], stairs: [{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'Techo' }] }),
      reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')], [held('P1', 'doubt', 'noneBelow')]));
    expect(stairs()).toHaveLength(1);
    expect(notes(r)).toMatch(/stair 2 .*undecided whether this stair climbs on to the roof/);
    expect(notes(r)).toMatch(/stair on P1: whether it climbs on to the roof is undecided \(no flight from the storey below lands in it\)/);
    expect(net(6)).toBeCloseTo(RING_AREA, 6);
  });

  it('climbs on to the roof when asked, with the roof open over its well and the exit reported incomplete while nothing covers it', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['Techo', 3]], slabs: [roofSlab], stairs: [{ bottom: 'PB', top: 'Techo' }] }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    expect(stairs()).toHaveLength(1);
    expect(covered(3, 1.2, 3)).toBe(false);
    expect(covered(3, 1.2, 0.5)).toBe(true);
    expect(problems(r)).toMatch(/stair 1 .*exit to the roof asked but incomplete: no slab covers its well/);
    expect((r as Placed).exits).toEqual([expect.objectContaining({ status: 'incomplete', share: 0, clearM: null })]);
  });

  it('takes a small cap over the middle of the well for what it is: a bulkhead covering a sliver of it', () => {
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      slabs: [roofSlab, { level: 'Casilla', outline: [[1.0, 2.8], [1.5, 2.8], [1.5, 3.3], [1.0, 3.3]], thickness: 0.1 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    const e = (r as Placed).exits![0]!;
    expect(e.status).toBe('incomplete');
    expect(e.share).toBeLessThan(0.05);
    expect(problems(r)).toMatch(/slabs cover \d+% of its well/);
  });

  it('finds a bulkhead covering the whole well on beams carried down to the roof by columns: covered, its clear height measured', () => {
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      slabs: [roofSlab, { level: 'Casilla', outline: RING, thickness: 0.1 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    const e = (r as Placed).exits![0]!;
    expect(e).toMatchObject({ status: 'covered', carried: true, asAsked: true });
    expect(e.share).toBeGreaterThanOrEqual(0.98);
    expect(e.clearM!).toBeCloseTo(2.4 - 0.1, 6);
    expect(problems(r)).toBe('');
    expect(notes(r)).toMatch(/exit to the roof asked; bulkhead found over its whole well/);
  });

  it('does not take a bulkhead slab with an opening over the well for a cover', () => {
    const cover: Array<[number, number]> = [[-0.12, -0.12], [2.58, -0.12], [2.58, 4.96], [1.5, 4.96], [1.5, 2], [1, 2], [1, 4.96], [-0.12, 4.96]];
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      slabs: [roofSlab, { level: 'Casilla', outline: cover, thickness: 0.1 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    expect((r as Placed).exits![0]).toMatchObject({ status: 'incomplete' });
    expect((r as Placed).exits![0]!.share).toBeLessThan(0.98);
  });

  it('does not take a slab of another part of the building, high up but not over the well, for a cover', () => {
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Alto', 9]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      beams: [[[6, 0], [10, 0]], [[10, 0], [10, 4]], [[10, 4], [6, 4]], [[6, 4], [6, 0]]].map(([from, to]) => ({ level: 'Alto', from, to, b: 0.2, h: 0.4 })),
      columns: [...RING.map((at) => ({ at, b: 0.24, h: 0.24, from: 'PB', to: 'Techo' })), ...[[6, 0], [10, 0], [10, 4], [6, 4]].map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'Alto' }))],
      slabs: [roofSlab, { level: 'Alto', outline: [[6, 0], [10, 0], [10, 4], [6, 4]], thickness: 0.12 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    expect((r as Placed).exits![0]).toMatchObject({ status: 'incomplete', share: 0, clearM: null });
  });

  it('does not take a slab with nothing under it for a bulkhead', () => {
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      columns: RING.map((at) => ({ at, b: 0.24, h: 0.24, from: 'PB', to: 'Techo' })),
      slabs: [roofSlab, { level: 'Casilla', outline: RING, thickness: 0.1 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    expect((r as Placed).exits![0]).toMatchObject({ status: 'incomplete', carried: false });
    expect(problems(r)).toMatch(/beam ends carry down to no column or wall/);
  });

  it('reports a slab too low over where the stair arrives, even with a bulkhead above it', () => {
    const r = build(ringBuilding({
      levels: [['PB', 0], ['Techo', 3], ['Entrepiso', 4.8], ['Casilla', 7.2]], stairs: [{ bottom: 'PB', top: 'Techo' }],
      slabs: [roofSlab, { level: 'Entrepiso', outline: RING, thickness: 0.12 }, { level: 'Casilla', outline: RING, thickness: 0.1 }],
    }), one([held('PB', 'asked')], [flight('PB', 0, null)]));
    expect(problems(r)).toMatch(/slab \S+ leaves 1\.68 m clear over where it arrives, under the 2\.00 m of reference/);
  });

  it('refuses, with a bulkhead level above the roof, a stair the reading does not take there, and keeps the roof whole', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['Techo', 3], ['Casilla', 5.4]], slabs: [roofSlab], stairs: [{ bottom: 'PB', top: 'Techo' }] }), one([held('PB', 'arrives', 'typical')]));
    expect(stairs()).toHaveLength(0);
    expect(net(3)).toBeCloseTo(RING_AREA, 6);
    expect(notes(r)).toMatch(/stair 1 .*the flight arriving from below/);
  });
});

describe('the storeys a stair climbs, on a confirmed reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });
  const r2 = () => reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')]);
  const levels: Array<[string, number]> = [['PB', 0], ['P1', 3], ['P2', 6]];

  it('refuses a stair written across two storeys', () => {
    const r = build(ringBuilding({ levels, stairs: [{ bottom: 'PB', top: 'P2' }] }), reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')]));
    expect(stairs()).toHaveLength(0);
    expect(notes(r)).toMatch(/stair 1 .*climbs past P1; a stair of the reading climbs one storey/);
  });

  it('refuses a level named for one storey that stands at the height of another', () => {
    const r = build(ringBuilding({ levels: [['P1', 0], ['P2', 3], ['Techo', 6]], stairs: [{ bottom: 'P1', top: 'P2' }] }), r2());
    expect(stairs()).toHaveLength(0);
    expect(notes(r)).toMatch(/level P1 bears the name of the reading's P1 but stands at the height of PB/);
  });

  it('accepts levels shifted together against the reading by a common height, two of them agreeing on it', () => {
    const r = build(ringBuilding({ levels: [['PB', 0.5], ['P1', 3.5], ['P2', 6.5]], stairs: [{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'P2' }] }), reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')]));
    expect(stairs()).toHaveLength(2);
    expect(notes(r)).toMatch(/the levels stand 0\.5 m above the reading's floors of the same name/);
  });

  it('refuses a stair written twice from the same storey of the reading', () => {
    const r = build(ringBuilding({ levels, stairs: [{ bottom: 'PB', top: 'P1' }, { bottom: 'PB', top: 'P1' }] }), reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')]));
    expect(stairs()).toHaveLength(1);
    expect(notes(r)).toMatch(/stair 2 .*already written once/);
  });

  it('refuses a stair that stands alike on two flights of the reading from its storey, whatever order they come in', () => {
    const twin = flight('PB', 0, 'P1', { key: 's:twin', regionId: 'twin' });
    for (const flights of [[flight('PB', 0, 'P1'), twin], [twin, flight('PB', 0, 'P1')]]) {
      modelStore.clear(); historyStore.clear();
      const r = build(ringBuilding({ levels: [['PB', 0], ['P1', 3]], stairs: [{ bottom: 'PB', top: 'P1' }] }), reading([['PB', 0], ['P1', 3]], flights));
      expect(stairs()).toHaveLength(0);
      expect(notes(r)).toMatch(/stands on two stairs of the reading climbing from PB alike/);
    }
  });

  it('places the same stairs whatever order the AI writes them in', () => {
    const order = (o: Array<{ bottom: string; top: string }>) => { modelStore.clear(); historyStore.clear(); build(ringBuilding({ levels, slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }, { level: 'P2', outline: RING, thickness: 0.12 }], stairs: o }), reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')])); return { stairs: stairs().length, p1: +net(3).toFixed(4), p2: +net(6).toFixed(4) }; };
    expect(order([{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'P2' }])).toEqual(order([{ bottom: 'P1', top: 'P2' }, { bottom: 'PB', top: 'P1' }]));
  });

  it('keeps open the well of a flight of the reading the AI did not write, and says so', () => {
    const r = build(ringBuilding({ levels, slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }, { level: 'P2', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'PB', top: 'P1' }] }),
      reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')]));
    expect(covered(6, 1.2, 3)).toBe(false);
    expect(problems(r)).toMatch(/the reading's stair from P1 to P2 has no flight built \(not written, or refused above\): its well is kept open on P2/);
  });

  it('says so when the building has no level where a flight of the reading arrives', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['Techo', 6]], slabs: [{ level: 'Techo', outline: RING, thickness: 0.12 }] }), reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    expect(stairs()).toHaveLength(0);
    expect(problems(r)).toMatch(/the reading's stair from PB to P1 has no flight built: no level of the building is P1 of the reading/);
  });

  it('keeps a stair written where the reading draws none when no slab covers its arrival, and refuses it, cutting nothing, when one does', () => {
    const far = [[6, 0], [6, 3]];
    let r = build(ringBuilding({ levels: [['PB', 0], ['P1', 3]], stairs: [{ bottom: 'PB', top: 'P1', path: far }] }), r2());
    expect(stairs()).toHaveLength(1);
    modelStore.clear(); historyStore.clear();
    r = build(ringBuilding({ levels: [['PB', 0], ['P1', 3]], slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'PB', top: 'P1', path: [[1.2, 0.2], [1.2, 1.2]] }] }), reading([['PB', 0]], []));
    expect(stairs()).toHaveLength(0);
    expect(net(3)).toBeCloseTo(RING_AREA, 6);
    expect(notes(r)).toMatch(/stair 1 .*a slab of P1 lies over its flights, and the reading draws no stair there/);
  });
});

describe('the slabs over a stair, on a confirmed reading', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); });
  const r3 = () => reading([['PB', 0], ['P1', 3], ['P2', 6]], [flight('PB', 0, 'P1'), flight('P1', 3, 'P2')], [held('P2', 'arrives', 'typical')]);
  const spec = (order: number[]) => {
    const slabs = [
      { level: 'P1', outline: RING, thickness: 0.12 }, { level: 'P2', outline: RING, thickness: 0.12 }, { level: 'Techo', outline: RING, thickness: 0.12 },
    ];
    return ringBuilding({ levels: [['PB', 0], ['P1', 3], ['P2', 6], ['Techo', 9]], slabs: order.map((k) => slabs[k]), stairs: [{ bottom: 'PB', top: 'P1' }, { bottom: 'P1', top: 'P2' }, { bottom: 'P2', top: 'Techo' }] });
  };
  const census = () => ({ p1: +net(3).toFixed(4), p2: +net(6).toFixed(4), roof: +net(9).toFixed(4), stairs: stairs().length });

  it('places the same building whatever order the slabs come in', () => {
    const seen = [[0, 1, 2], [2, 1, 0], [1, 2, 0], [2, 0, 1]].map((o) => { modelStore.clear(); historyStore.clear(); build(spec(o), r3()); return census(); });
    for (const c of seen) expect(c).toEqual(seen[0]);
    expect(seen[0]).toMatchObject({ stairs: 2, roof: +RING_AREA.toFixed(4) });
    expect(seen[0]!.p1).toBeLessThan(RING_AREA - 8);
  });

  it('leaves no slab over a well on the levels the stairs arrive at, read back from the model', () => {
    const r = build(spec([0, 1, 2]), r3());
    for (const z of [3, 6]) for (const [x, y] of [[0.3, 1.5], [1.2, 3], [2.2, 4.6]]) expect(covered(z, x!, y!), `z ${z} at ${x}, ${y}`).toBe(false);
    expect(covered(3, 1.2, 0.5)).toBe(true);
    expect(problems(r)).toBe('');
  });

  it('cuts a hole in a slab that runs all round a well, instead of leaving the panel without a slab', () => {
    const big: Array<[number, number]> = [[-3, -3], [6, -3], [6, 8], [-3, 8]];
    const r = build({
      ...ringBuilding({ levels: [['PB', 0], ['P1', 3]], stairs: [{ bottom: 'PB', top: 'P1' }] }),
      columns: big.map((at) => ({ at, b: 0.3, h: 0.3, from: 'PB', to: 'P1' })),
      beams: big.map((from, k) => ({ level: 'P1', from, to: big[(k + 1) % 4], b: 0.2, h: 0.5 })),
      slabs: [{ level: 'P1', outline: big, thickness: 0.15 }],
    }, reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    expect(slabOutlines().filter((o) => Math.abs(o.z - 3) < 1e-6)).toHaveLength(1);
    expect(slabOutlines()[0]!.holes).toHaveLength(1);
    expect(net(3)).toBeCloseTo(9 * 11 - 2.46 * 3.51, 4);
    expect(covered(3, 1.2, 3)).toBe(false);
    expect(notes(r)).toMatch(/slab 1 .*cut around the stair well, which stays open: 8\.63 m² taken out/);
  });

  it('reports as an error a slab piece left round a well that cannot be placed, here because the AI wrote the slab twice', () => {
    const r = build(ringBuilding({ levels: [['PB', 0], ['P1', 3]], slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }, { level: 'P1', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'PB', top: 'P1' }] }), reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    expect(problems(r)).toMatch(/slab 2 .*the part of it left round the stair well could not be placed \(overlaps L\d+\)/);
  });

  it('with no beam to put it on, a flight of the reading as loads lands its head on the floor round its well, which stays open', () => {
    const r = build({ ...ringBuilding({ levels: [['PB', 0], ['P1', 3]], slabs: [{ level: 'P1', outline: RING, thickness: 0.12 }], stairs: [{ bottom: 'PB', top: 'P1', plates: false }] }), beams: [] }, reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    expect(problems(r)).toBe('');
    expect(storedCirculations()[0]!.circulation.asLoads?.ends).toEqual([{ on: 'ground', covered: 0 }, { on: 'slab', slab: expect.any(String) }]);
    expect(covered(3, 1.2, 3)).toBe(false);
  });

  it('keeps the slab system of a ribbed slab on the pieces cut round a well', () => {
    build(ringBuilding({ levels: [['PB', 0], ['P1', 3]], slabs: [{ level: 'P1', outline: RING, thickness: 0.3, type: 'joist', direction: 90 }], stairs: [{ bottom: 'PB', top: 'P1' }] }), reading([['PB', 0], ['P1', 3]], [flight('PB', 0, 'P1')]));
    const slabs = physicalGroups().filter((g) => g.physical.kind === 'slab');
    expect(slabs.length).toBeGreaterThan(0);
    expect(slabs.every((g) => g.physical.typology === 'joist' && Math.abs(((g.data as { spanAngle?: number }).spanAngle ?? 0) - 90) < 1e-6)).toBe(true);
  });

  it('refused by the parser, it leaves the model, its history, loads, groups and selection as they were', () => {
    build(spec([0, 1, 2]), r3());
    const node = [...modelStore.nodes.keys()][0]!;
    uiStore.selectNode(node);
    const before = { steps: historyStore.undoCount, last: historyStore.lastStep, loads: modelStore.loads.length, groups: modelStore.model.groups.size, census: census() };
    const bad = { ...spec([0, 1, 2]), stairs: [{ path: [[0, 0]], width: 1, bottom: 'PB', top: 'P1' }] };
    expect(() => build(bad, r3())).toThrow(/path must list at least two points/);
    expect({ steps: historyStore.undoCount, last: historyStore.lastStep, loads: modelStore.loads.length, groups: modelStore.model.groups.size, census: census() }).toEqual(before);
    expect([...uiStore.selectedNodes]).toEqual([node]);
  });

  it('is one undo step: undone the model is empty, redone it is the same building', () => {
    build(spec([0, 1, 2]), r3());
    const after = census();
    historyStore.undo();
    expect(modelStore.elements.size).toBe(0);
    expect(slabOutlines()).toHaveLength(0);
    historyStore.redo();
    expect(census()).toEqual(after);
  });
});
