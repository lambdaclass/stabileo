import { describe, expect, it } from 'vitest';
import type { DemandInput, El } from '../demands';
import type { RibSystemInput } from '../rib-demands';
import { barsAcross, hoggingOver, laidAcrossStrips, throughStrips, type RibRun, type RibStation } from '../rib-strips';

const EDGE = 0.4, L = 6;
const box = (x0: number, y0: number, x1: number, y1: number): Array<readonly [number, number]> => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

interface Line { a: [number, number, number]; b: [number, number, number]; rib?: boolean }
/** A model of straight members, each rib a run of its own, read from its start to its end. */
function model(lines: readonly Line[], walls: ReadonlyArray<ReadonlyArray<[number, number, number]>> = []): { m: DemandInput; runs: RibRun[] } {
  const nodes = new Map<number, { x: number; y: number; z: number }>(), elements = new Map<number, El>(), quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  const add = ([x, y, z]: readonly [number, number, number]) => { const id = nodes.size + 1; nodes.set(id, { x, y, z }); return id; };
  const runs: RibRun[] = [];
  lines.forEach(({ a, b, rib }, k) => {
    const e = { id: k + 1, nodeI: add(a), nodeJ: add(b), sectionId: 1, ...(rib ? { slabRib: 1 } : {}) } as unknown as El;
    elements.set(e.id, e);
    if (rib) runs.push({ run: [{ e, forward: true }], nodes: [e.nodeI, e.nodeJ], length: Math.hypot(b[0] - a[0], b[1] - a[1]) });
  });
  walls.forEach((w, k) => quads.set(k + 1, { id: k + 1, nodes: w.map(add), thickness: 0.2 }));
  return { m: { nodes, elements, sections: new Map(), supportNodes: new Set(), shells: { nodes, quads, plates: new Map() }, groups: [], sets: [] } as unknown as DemandInput, runs };
}
const system = (strips: RibSystemInput['strips']): RibSystemInput => ({ slab: 1, name: 'L1', typology: 'joist', bw: 0.12, h: 0.3, hf: 0.05, spacing: 0.6, drop: 0.15, angles: [0], elements: [], strips });
const X = { x: 1, y: 0 };
const beam = (x: number): Line => ({ a: [x, -3, 3], b: [x, 3, 3] });
const rib = (x0: number, x1: number, y = 0): Line => ({ a: [x0, y, 3], b: [x1, y, 3], rib: true });
const across = [0, L, 2 * L].map((x) => box(Math.max(0, x - EDGE), -3, Math.min(2 * L, x + EDGE), 3));
const close = (pairs: ReadonlyArray<readonly [number, number]>) => pairs.map(([a, b]) => [expect.closeTo(a, 6), expect.closeTo(b, 6)]);

describe('a rib that stops at solid strips is laid out whole', () => {
  it('from beam to beam, over the one between, whichever way its members were drawn', () => {
    for (const second of [rib(L + EDGE, 2 * L - EDGE), rib(2 * L - EDGE, L + EDGE)]) {
      const { m, runs } = model([beam(0), beam(L), beam(2 * L), rib(EDGE, L - EDGE), second]);
      const [one, ...rest] = laidAcrossStrips(m, system(across), X, runs, () => false);
      expect(rest).toEqual([]);
      expect(one!.length).toBeCloseTo(2 * L, 6);
      expect(one!.supports).toEqual([0, L, 2 * L].map((v) => expect.closeTo(v, 6)));
      expect(one!.over).toEqual(close([[0, EDGE], [L - EDGE, L + EDGE], [2 * L - EDGE, 2 * L]]));
      expect(one!.runs.map((r) => r.from)).toEqual([expect.closeTo(EDGE, 6), expect.closeTo(L + EDGE, 6)]);
    }
  });

  it('through the solid heads over the columns as well', () => {
    const { m, runs } = model([beam(0), beam(L), rib(1, L - 1)]), head = (x: number) => box(x - 0.6, -1, x + 0.6, 1);
    const strip = (x: number) => box(x, -3, x + EDGE, 3), heads = [box(EDGE, -1, 1, 1), box(L - 1, -1, L - EDGE, 1), head(20)];
    const lay = (extra: object) => laidAcrossStrips(m, { ...system([strip(0), strip(L - EDGE)]), ...extra }, X, runs, () => false)[0]!;
    expect(lay({ heads }).supports).toEqual(close([[0, L]])[0]);
    expect(lay({}).supports, 'a rib that ends off its strip is free there').toEqual([]);
  });

  it('with its top bars in the strips only where it hogs', () => {
    const { m, runs } = model([beam(0), beam(L), beam(2 * L), rib(EDGE, L - EDGE, 1.5), rib(L + EDGE, 2 * L - EDGE, 1.5)]);
    const [one] = laidAcrossStrips(m, system(across), X, runs, () => false);
    expect(barsAcross(one!, [[L - 1, L + 1]])).toEqual([{ off: expect.closeTo(1.5, 6), from: expect.closeTo(L - EDGE, 6), to: expect.closeTo(L + EDGE, 6) }]);
    expect(barsAcross(one!, [[1, 3]])).toEqual([]);
  });

  it('apart from the rib past an opening, and free at its side', () => {
    const { m, runs } = model([beam(0), beam(2 * L), rib(EDGE, 4), rib(8, 2 * L - EDGE)]);
    const ribs = laidAcrossStrips(m, system([across[0]!, across[2]!]), X, runs, () => false);
    expect(ribs.map((r) => [r.length, r.supports])).toEqual([[expect.closeTo(4, 6), [expect.closeTo(0, 6)]], [expect.closeTo(4, 6), [expect.closeTo(4, 6)]]]);
  });

  it('on a beam askew, each where its own line meets it, and on a wall', () => {
    const askew: Line = { a: [L - 0.3, -3, 3], b: [L + 0.3, 3, 3] }, strip: Array<readonly [number, number]> = [[L - 0.3 - EDGE, -3], [L - 0.3 + EDGE, -3], [L + 0.3 + EDGE, 3], [L + 0.3 - EDGE, 3]];
    const wall: Array<[number, number, number]> = [[0, -3, 0], [0, 3, 0], [0, 3, 3], [0, -3, 3]];
    const { m, runs } = model([askew, rib(EDGE, L - 0.2 - EDGE, 1 - 3), rib(EDGE, L + 0.2 - EDGE, 2)], [wall]);
    const ribs = laidAcrossStrips(m, system([across[0]!, strip]), X, runs, () => false);
    expect(ribs.map((r) => r.supports)).toEqual([[expect.closeTo(0, 6), expect.closeTo(L - 0.2, 6)], [expect.closeTo(0, 6), expect.closeTo(L + 0.2, 6)]]);
  });
});

describe('the hogging over a beam from a rib that stops short of it', () => {
  const w = 5, n = 24;
  /** A rib of a continuous beam of two equal spans under `w`: 3/8 of the load on the outer support, from `from` to `to` along it. */
  const stations = (from: number, to: number, mirror = false): RibStation[] => Array.from({ length: n + 1 }, (_, k) => {
    const x = from + ((to - from) * k) / n, t = mirror ? 2 * L - x : x, R = 0.375 * w * L;
    return { x, m: R * t - (w * t * t) / 2, v: (mirror ? -1 : 1) * (R - w * t) };
  });
  const solidNoWeight = { ...system(across), spacing: 0.12 };

  it('is the continuous beam’s w·L²/8, whichever side it is read from', () => {
    expect(hoggingOver(solidNoWeight, stations(EDGE, L - EDGE), 'end', EDGE)).toBeCloseTo((w * L * L) / 8, 9);
    expect(hoggingOver(solidNoWeight, stations(L + EDGE, 2 * L - EDGE, true), 'start', EDGE)).toBeCloseTo((w * L * L) / 8, 9);
    expect(hoggingOver(solidNoWeight, stations(EDGE, L - EDGE), 'start', EDGE)).toBeCloseTo(0, 9);
  });

  it('adds what the strip weighs past the ribs', () => {
    const more = hoggingOver(system(across), stations(EDGE, L - EDGE), 'end', EDGE) - (w * L * L) / 8;
    expect(more).toBeCloseTo((1.4 * 25 * 0.25 * 0.48 * EDGE * EDGE) / 2, 9);
  });

  it('goes into the rib’s stations at each support, so its top bars cross the strip', () => {
    const { m, runs } = model([beam(0), beam(L), beam(2 * L), rib(EDGE, L - EDGE), rib(L + EDGE, 2 * L - EDGE)]);
    const [laid] = laidAcrossStrips(m, solidNoWeight, X, runs, () => false);
    const { list, over } = throughStrips(solidNoWeight, laid!, [stations(EDGE, L - EDGE), stations(L + EDGE, 2 * L - EDGE, true)]);
    expect(over).toBeCloseTo((w * L * L) / 8, 9);
    expect(list.map((p) => p.x)).toEqual([...list.map((p) => p.x)].sort((a, b) => a - b));
    expect(list.find((p) => Math.abs(p.x - L) < 1e-9)!.m).toBeCloseTo(-(w * L * L) / 8, 9);
    expect(list[0]).toMatchObject({ x: 0, m: expect.closeTo(0, 9) });
  });
});
