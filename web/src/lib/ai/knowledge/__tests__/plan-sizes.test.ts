import { describe, expect, it } from 'vitest';
import { parsePlanBuildingSpec } from '../../../pro/ai-building/plan-spec';
import { panelsFromBoxes, predimensionPlanBuilding } from '../plan-sizes';
import { beamLines, fromPlan, lineSpans, reviewBuilding } from '../design-review';

function plan(xs: number[], ys: number[], extra: Record<string, unknown> = {}) {
  const levels = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'P2', elevation: 6 }];
  const columns = xs.flatMap((x) => ys.map((y) => ({ at: [x, y], b: 0.2, h: 0.2, from: 'PB', to: 'P2' })));
  const beams = ['P1', 'P2'].flatMap((level) => [
    ...ys.flatMap((y) => xs.slice(1).map((x, i) => ({ level, from: [xs[i], y], to: [x, y], b: 0.15, h: 0.3 }))),
    ...xs.flatMap((x) => ys.slice(1).map((y, i) => ({ level, from: [x, ys[i]], to: [x, y], b: 0.15, h: 0.3 }))),
  ]);
  const slabs = ['P1', 'P2'].flatMap((level) => xs.slice(1).flatMap((x, i) => ys.slice(1).map((y, j) => ({ level, at: [(xs[i]! + x) / 2, (ys[j]! + y) / 2], thickness: 0.08 }))));
  return parsePlanBuildingSpec({ levels, columns, beams, slabs, dead_load: 2, live_load: 2, ...extra });
}
const depthsAlong = (s: ReturnType<typeof plan>, y: number, level = 'P1') => s.beams.filter((b) => b.level === level && b.from[1] === y && b.to[1] === y).sort((a, b) => a.from[0] - b.from[0]).map((b) => b.h);

describe('a building on a plan predimensioned as it is built', () => {
  it('gives the spans of a line of like length one depth and one width', () => {
    const s = predimensionPlanBuilding(plan([0, 5, 10, 15.5], [0, 5])).spec;
    expect(new Set(depthsAlong(s, 0)).size).toBe(1);
    expect(new Set(s.beams.filter((b) => b.level === 'P1' && b.from[1] === 0 && b.to[1] === 0).map((b) => b.b)).size).toBe(1);
  });

  it('drops the depth once along a long light run beside a heavy span, and nowhere else', () => {
    const s = predimensionPlanBuilding(plan([0, 8, 12, 16, 20.5], [0, 4])).spec;
    expect(depthsAlong(s, 0)).toEqual([0.7, 0.4, 0.4, 0.4]);
  });

  it('sizes each slab panel by its own spans and keeps continuous panels within 2 cm', () => {
    const s = predimensionPlanBuilding(plan([0, 3, 9], [0, 6])).spec;
    const p1 = s.slabs.filter((x) => x.level === 'P1').sort((a, b) => a.at![0] - b.at![0]).map((x) => x.thickness);
    expect(p1[1]).toBeGreaterThan(p1[0]!);
    expect(p1[1]! - p1[0]!).toBeLessThanOrEqual(0.02 + 1e-9);
  });

  it('makes a corner column at least as big as an interior one carrying less, and passes its own review but for walls', () => {
    const s = predimensionPlanBuilding(plan([0, 5, 10], [0, 5, 10])).spec;
    const side = (x: number, y: number) => s.columns.find((c) => c.at[0] === x && c.at[1] === y)!.b;
    expect(side(0, 0)).toBeGreaterThanOrEqual(0.25);
    expect(side(5, 5)).toBeGreaterThanOrEqual(side(0, 0) - 0.05);
    expect(reviewBuilding(s).map((f) => f.kind)).toEqual([]);
  });

  it('takes the seismic minimums from the building\'s zone', () => {
    const s = predimensionPlanBuilding(plan([0, 6, 12], [0, 5], { seismic_zone: 3 })).spec;
    expect(Math.min(...s.beams.map((b) => b.b))).toBeGreaterThanOrEqual(0.25);
    expect(Math.min(...s.columns.map((c) => c.b))).toBeGreaterThanOrEqual(0.3);
    expect(reviewBuilding(s).map((f) => f.kind)).toEqual(['wallsSeismic']);
  });
});

describe('what the review says of sizes hard to build', () => {
  it('flags a beam line broken for too little, continuous slabs too far apart and a solid panel too large', () => {
    const s = plan([0, 6.5, 13, 19.5], [0, 7]);
    const beams = s.beams.map((b) => (b.level === 'P1' && b.from[1] === 0 && b.to[1] === 0 ? { ...b, h: b.from[0] === 6.5 ? 0.65 : 0.6 } : { ...b, h: 0.75 }));
    const slabs = s.slabs.map((x, i) => ({ ...x, thickness: i % 2 ? 0.12 : 0.18 }));
    const kinds = reviewBuilding({ ...s, beams, slabs }).map((f) => f.kind);
    expect(kinds).toEqual(expect.arrayContaining(['beamBreaks', 'slabStep', 'slabPanelLarge']));
    const sized = predimensionPlanBuilding(plan([0, 5, 10, 15], [0, 5])).spec;
    expect(reviewBuilding(sized).map((f) => f.kind).filter((k) => ['beamBreaks', 'slabStep', 'slabPanelLarge'].includes(k)), 'the predimensioned plan raises none').toEqual([]);
  });
});

describe('slab panels against each other', () => {
  const box = (x0: number, y0: number, x1: number, y1: number) => ({ x0, y0, x1, y1 });
  const seg = (a: [number, number], b: [number, number]) => [a, b] as const;
  // Two panels: A 0–4 × 0–4 and B 4–7 × 1–4, sharing 3 m of A's 4 m side x = 4 (75 %) and all of B's.
  const A = box(0, 0, 4, 4), B = box(4, 1, 7, 4);
  const framing = [seg([0, 0], [4, 0]), seg([0, 4], [7, 4]), seg([0, 0], [0, 4]), seg([4, 0], [4, 4]), seg([4, 1], [7, 1]), seg([7, 1], [7, 4])];

  it('are continuous at exactly the rule\'s share of the edge, and both see it whichever is read first', () => {
    const ab = panelsFromBoxes([A, B], framing), ba = panelsFromBoxes([B, A], framing);
    expect(ab[0]!.continuousWith).toEqual([1]);
    expect(ab[1]!.continuousWith).toEqual([0]);
    expect(ba[0]!.continuousWith).toEqual([1]);
    expect(ba[1]!.continuousWith).toEqual([0]);
    expect(ab[0]!.panel.continuous.x1).toBe(true);
    expect(ab[1]!.panel.continuous.x0).toBe(true);
    expect(ba[1]!.panel).toEqual(ab[0]!.panel);
  });

  it('under the share are not continuous, and neither is a side no beam or wall holds', () => {
    const short = box(4, 1.5, 7, 4);
    expect(panelsFromBoxes([A, short], framing)[0]!.panel.continuous.x1, '2.5 of 4 m').toBe(false);
    const open = framing.filter(([p, q]) => !(p[0] === 4 && q[0] === 4));
    const [a, b] = panelsFromBoxes([A, B], open);
    expect(a!.panel.supported.x1).toBe(false);
    expect(a!.panel.continuous.x1).toBe(false);
    expect(a!.continuousWith).toEqual([]);
    expect(b!.continuousWith).toEqual([]);
  });

  it('count every neighbour along a side together', () => {
    const lo = box(4, 0, 7, 2), hi = box(4, 2, 7, 4);
    const all = [...framing, seg([4, 2], [7, 2]), seg([4, 0], [7, 0])];
    expect(panelsFromBoxes([A, lo, hi], all)[0]!.panel.continuous.x1).toBe(true);
  });

  it('leave a slab that rests on no beam at its thickness and say so, never as a cantilever', () => {
    const s = parsePlanBuildingSpec({
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
      columns: [[0, 0], [4, 0], [0, 4], [4, 4]].map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'P1' })),
      beams: [], slabs: [{ level: 'P1', outline: [[0, 0], [4, 0], [4, 4], [0, 4]], thickness: 0.2 }], dead_load: 2, live_load: 2,
    });
    const r = predimensionPlanBuilding(s);
    expect(r.unsized).toEqual([{ slab: 0, reason: 'unsupported' }]);
    expect(r.spec.slabs[0]!.thickness).toBe(0.2);
    expect(reviewBuilding(r.spec).map((f) => f.kind)).toContain('slabSupport');
  });
});

describe('a beam line in runs that are built as one beam', () => {
  const lv = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }];
  const col = (x: number) => ({ at: [x, 0], b: 0.25, h: 0.25, from: 'PB', to: 'P1' });
  const beam = (x0: number, x1: number) => ({ level: 'P1', from: [x0, 0], to: [x1, 0], b: 0.2, h: 0.3 });
  const spec = (cols: number[], beams: Array<[number, number]>) => parsePlanBuildingSpec({ levels: lv, columns: cols.map(col), beams: beams.map(([a, b]) => beam(a, b)), slabs: [], dead_load: 2, live_load: 2 });
  const depths = (s: ReturnType<typeof spec>) => s.beams.slice().sort((a, b) => a.from[0] - b.from[0]).map((b) => b.h);

  it('sizes two beams on one axis that do not meet apart: a short one does not take the long one\'s depth', () => {
    // 0–8 m one beam on two columns, a gap, 10–13 m another: independent, collinear.
    const s = predimensionPlanBuilding(spec([0, 8, 10, 13], [[0, 8], [10, 13]])).spec;
    const [long, short] = depths(s);
    expect(long).toBeGreaterThan(short!);
    expect(short).toBe(predimensionPlanBuilding(spec([10, 13], [[10, 13]])).spec.beams[0]!.h);
  });

  it('lowers only a run of spans that follow each other across one support, never across a gap', () => {
    // 0–9 m heavy and 9–13 m light on one beam; past a gap, 14–18 m light on another. The two light
    // spans make 8 m only if the gap is jumped: the 9–13 m span keeps the heavy depth.
    const s = predimensionPlanBuilding(spec([0, 9, 13, 14, 18], [[0, 9], [9, 13], [14, 18]])).spec;
    const d = depths(s);
    expect(d[1]).toBe(d[0]);
    expect(d[2]).toBe(predimensionPlanBuilding(spec([14, 18], [[14, 18]])).spec.beams[0]!.h);
    expect(d[2]).toBeLessThan(d[0]!);
  });

  it('sizes a beam running past its last column as a cantilever, never leaving it at the AI\'s size', () => {
    const s = predimensionPlanBuilding(spec([0, 5], [[0, 5], [5, 7.5]])).spec;
    const over = s.beams.find((b) => b.from[0] === 5)!;
    expect(over.h).not.toBe(0.3);
    expect(over.h).toBeGreaterThanOrEqual(2.5 / 8 - 1e-9);
  });
});

describe('what the predimensioning cannot read', () => {
  const lv = [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }];
  const corners = [[0, 0], [6, 0], [6, 6], [0, 6]];
  const base = (slabs: unknown[], walls: unknown[] = []) => parsePlanBuildingSpec({
    levels: lv, columns: corners.map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'P1' })),
    beams: [[[0, 0], [6, 0]], [[0, 6], [6, 6]], [[0, 0], [0, 6]], [[6, 0], [6, 6]]].map(([from, to]) => ({ level: 'P1', from, to, b: 0.2, h: 0.5 })),
    walls, slabs, dead_load: 2, live_load: 2,
  });

  it('counts a beam and a wall along the same line once: a side half covered by both is not covered twice', () => {
    // Along x = 0 a beam over 0–2 and a wall over 0–2 too: 2 of 6 m, a third, not two thirds.
    const boxes = [{ x0: 0, y0: 0, x1: 4, y1: 6 }];
    const twice = [[[0, 0], [0, 2]], [[0, 0], [0, 2]], [[4, 0], [4, 6]], [[0, 0], [4, 0]], [[0, 6], [4, 6]]] as const;
    expect(panelsFromBoxes(boxes, twice as never)[0]!.panel.supported.x0).toBe(false);
  });

  it('leaves an L-shaped slab and one with no outline unsized, and says why; the review says so too', () => {
    const L = [[0, 0], [6, 0], [6, 3], [3, 3], [3, 6], [0, 6]];
    const s = base([{ level: 'P1', outline: L, thickness: 0.2 }, { level: 'P1', at: [20, 20], thickness: 0.15 }]);
    const r = predimensionPlanBuilding(s);
    expect(r.unsized).toEqual(expect.arrayContaining([{ slab: 0, reason: 'irregular' }, { slab: 1, reason: 'geometry' }]));
    expect(r.spec.slabs[0]!.thickness).toBe(0.2);
    expect(reviewBuilding(r.spec).find((f) => f.kind === 'slabUnread')?.params).toMatchObject({ n: 2, irregular: 1 });
  });

  it('breaks a beam line at a gap wherever it falls between two columns, not only at the middle', () => {
    // Columns at 0 and 9 m; beams over 0–3 and 4–9: the middle (4.5 m) is covered, the gap at 3–4 m is not.
    const spec = parsePlanBuildingSpec({
      levels: lv, columns: [[0, 0], [9, 0]].map((at) => ({ at, b: 0.25, h: 0.25, from: 'PB', to: 'P1' })),
      beams: [[[0, 0], [3, 0]], [[4, 0], [9, 0]]].map(([from, to]) => ({ level: 'P1', from, to, b: 0.2, h: 0.5 })),
      slabs: [], dead_load: 2, live_load: 2,
    });
    const frame = fromPlan(spec);
    const spans = beamLines(frame.beams).flatMap((l) => lineSpans(l, frame.cols, frame.walls));
    expect(spans.filter((x) => x.ends !== 'cantilever' && Math.abs(x.span - 9) < 1e-6)).toEqual([]);
  });
});
