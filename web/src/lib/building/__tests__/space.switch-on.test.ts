import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { add, dot, sub, type Bounds, type Vec3 } from '../solids';
import { cutBy, inside, kept, moved, spanOf, turned, wayOf, type Cut } from '../space/cut';
import { faceEdges, measured, snapped, type Mark } from '../space/measure';
import { goneWith, grown, isShown, withItsOwn } from '../space/seen';
import { EYE, lookOf, storey, turnedBy, walked, type Around, type Walker } from '../space/walk';
import { SpaceTools } from '../space/tools.svelte';
import type { SteelModel } from '../steel/types';
import type { BuildingElement } from '../building';
import { prism, volumeOf } from '../solids';
import { beforeEach } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { currentBuilding } from '../project';
import { exampleHouse } from '../examples';
import { exampleShed, exampleSteel } from '../examples-steel';
import { RayIndex } from '../space/ray';
import { closedSoup, soupOf, soupVolume } from '../space/geometry';
import { ALL, steelLook } from '../steel/look';
import { steelMesh } from '../steel/mesh';
import { buildSteel } from '../steel/model';

const box: Bounds = { min: [0, 0, 0], max: [20, 8, 6] }, eye: Vec3 = [-20, -25, 15];

describe('a cut through the building', () => {
  it('by level takes what is above, and upright what stands before the eye', () => {
    expect(inside(cutBy('level', [3, 3, 1.2], box, eye), [0, 0, 2])).toBeCloseTo(-0.8, 12);
    for (const way of ['long', 'cross'] as const) { const c = cutBy(way, [10, 4, 3], box, eye); expect(inside(c, eye)).toBeLessThan(0); expect(inside(c, [20, 8, 0])).toBeGreaterThan(0); }
    expect(cutBy('long', [10, 4, 3], box, eye).n.map(Math.abs)).toEqual([0, 1, 0]);
    expect(cutBy('long', [4, 10, 3], { min: [0, 0, 0], max: [8, 20, 6] }, eye).n.map(Math.abs)).toEqual([1, 0, 0]);
  });
  it('moves along itself to where it is told, and turned it keeps what it hid', () => {
    fc.assert(fc.property(fc.tuple(fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: -1, max: 1, noNaN: true }), fc.double({ min: 0.2, max: 1, noNaN: true })), fc.double({ min: -5, max: 25, noNaN: true }), fc.array(fc.double({ min: -9, max: 9, noNaN: true }), { minLength: 3, maxLength: 3 }), (v, to, q) => {
      const L = Math.hypot(...v), c: Cut = { id: 1, p: [1, 2, 3], n: [v[0] / L, v[1] / L, v[2] / L] }, m = moved(c, to), at = q as Vec3;
      expect(spanOf(m, box).at).toBeCloseTo(to, 9);
      expect(m.n).toEqual(c.n);
      expect(inside(turned(m), at)).toBeCloseTo(-inside(m, at), 9);
      wayOf(turned(m)).forEach((x, k) => expect(x).toBeCloseTo(wayOf(m)[k]!, 12));
    }));
    expect(spanOf(cutBy('level', [0, 0, 1], box, eye), box)).toEqual({ at: 1, from: 0, to: 6 });
  });
  it('a place is kept only by all of them', () => {
    const a = { ...cutBy('level', [0, 0, 3], box, eye), id: 1 }, b: Cut = { id: 2, p: [10, 0, 0], n: [1, 0, 0] };
    expect([[12, 1, 1], [12, 1, 4], [5, 1, 1]].map((q) => kept([a, b], q as Vec3))).toEqual([true, false, false]);
  });
});

describe('measuring between two places', () => {
  const seen = (q: Vec3) => [q[0] * 100, q[1] * 100] as const, up: Vec3 = [0, 0, 1], tri: [Vec3, Vec3, Vec3] = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
  const snap = (x: number, y: number, bolts = [] as Parameters<typeof snapped>[4]) => snapped([x, y, 0], up, tri, [], bolts, seen, 10);
  it('goes to a corner, to the middle of an edge, to the edge or stays, in that order', () => {
    expect(snap(0.95, 0.04)).toMatchObject({ snap: 'corner', at: [1, 0, 0] });
    expect(snap(0.53, 0.05)).toMatchObject({ snap: 'middle', at: [0.5, 0, 0] });
    expect(snap(0.25, 0.05)).toMatchObject({ snap: 'edge', at: [0.25, 0, 0] });
    expect(snap(0.3, 0.3)).toMatchObject({ snap: 'face', at: [0.3, 0.3, 0] });
  });
  it('the outline of a face leaves out the lines that only split it', () => {
    const q: Vec3[] = [[0, 0, 0], [2, 0, 0], [2, 1, 0], [0, 1, 0], [0, 0, 1]], soup = [0, 1, 2, 0, 2, 3, 0, 1, 4].flatMap((i) => q[i]!);
    const e = faceEdges(soup, 0, 3, 1).map(([a, b]) => Math.hypot(...sub(a, b)));
    expect(e.sort()).toEqual([1, 1, 2, 2]);
    expect(snapped([1, 0.5, 0], up, [q[0]!, q[2]!, q[3]!], faceEdges(soup, 0, 3, 1), [], seen, 10).snap).toBe('face');
  });
  it('a tap on a bolt is its axis, on the face that was tapped', () => {
    const m = snap(0.305, 0.3, [{ at: [0.3, 0.3, -0.01], n: [0, 0, -1], d: 0.02, grip: 0.02 }]);
    expect(m.snap).toBe('bolt');
    expect(m.at.map((v) => +v.toFixed(9))).toEqual([0.3, 0.3, 0]);
    expect(snap(0.305, 0.3, [{ at: [0.3, 0.3, -0.5], n: [0, 0, 1], d: 0.02, grip: 0.02 }]).snap).toBe('face');
  });
  it('says the straight line, what of it is level and what is height, and how far apart two faces are', () => {
    const face = (at: Vec3, n: Vec3): Mark => ({ at, n, snap: 'face' });
    const m = measured({ a: face([0, 0, 0], [1, 0, 0]), b: face([3, 4, 12], [-1, 0, 0]) });
    expect([m.d, m.level, m.rise, m.apart]).toEqual([13, 5, 12, 3]);
    expect(measured({ a: face([0, 0, 0], [1, 0, 0]), b: face([3, 4, 12], [0, 1, 0]) }).apart).toBeUndefined();
  });
});

describe('walking through the building', () => {
  const w: Walker = { at: [0, 0, 0], turn: 0, tilt: 0 }, open: Around = { floor: () => 0, wall: () => null }, ahead = { ahead: 1, side: 0, fast: false };
  it('goes where it looks, at a walking pace, no faster aslant, and its right is its right', () => {
    expect(walked(w, ahead, 1, open).at[0]).toBeCloseTo(1.6, 9);
    expect(Math.hypot(...walked(w, { ahead: 1, side: 1, fast: false }, 1, open).at)).toBeCloseTo(1.6, 9);
    expect(walked(w, { ahead: 0, side: 1, fast: false }, 1, open).at[1]).toBeLessThan(0);
    const turned = turnedBy(w, -Math.PI / 2, 0);
    expect(walked(turned, ahead, 1, open).at.map((v) => +v.toFixed(6))).toEqual([0, 1.6, 0]);
    expect(lookOf(turned).map((v) => +v.toFixed(6))).toEqual([0, 1, 0]);
    expect(turnedBy(w, 0, -9).tilt).toBeLessThan(Math.PI / 2);
  });
  it('a wall stops it straight on and is followed aslant', () => {
    const wall: Around = { floor: () => 0, wall: (q, way, reach) => (way[0] > 0 && q[0] + way[0] * reach > 1 ? [-1, 0, 0] : null) };
    let a = w, b: Walker = { ...w, turn: Math.PI / 4 };
    for (let i = 0; i < 100; i++) { a = walked(a, ahead, 0.05, wall); b = walked(b, ahead, 0.05, wall); }
    expect(a.at[0]).toBeGreaterThan(0.55); expect(a.at[0]).toBeLessThanOrEqual(0.7 + 1e-9);
    expect(b.at[0]).toBeLessThanOrEqual(0.75); expect(b.at[1]).toBeGreaterThan(4);
  });
  it('goes up a stair and down it, and level over a drop', () => {
    const rise = 0.17, run = 0.28, stair = (x: number) => Math.min(10, Math.max(0, Math.floor(x / run) + 1)) * rise, steps: Around = { floor: (q, from) => (q[0] > 4 ? null : stair(q[0]) <= from ? stair(q[0]) : null), wall: () => null };
    let p: Walker = { ...w, at: [-1, 0, 0] };
    for (let i = 0; i < 60; i++) p = walked(p, ahead, 0.05, steps);
    expect(p.at[2]).toBeCloseTo(1.7, 9);
    for (let i = 0; i < 40; i++) p = walked(p, ahead, 0.05, steps);
    expect(p.at[0]).toBeGreaterThan(4); expect(p.at[2]).toBeCloseTo(1.7, 9);
    expect(walked({ ...w, at: [0, 0, 3] }, ahead, 0.1, open).at[2]).toBe(3);
    expect(EYE).toBeGreaterThan(1.5);
  });
  it('goes from one storey to the next, and up in the air over the last', () => {
    expect([storey(w, [0, 3, 6], true).at[2], storey({ ...w, at: [0, 0, 3.1] }, [0, 3, 6], false).at[2], storey({ ...w, at: [0, 0, 6] }, [0, 3, 6], true).at[2]]).toEqual([3, 0, 9]);
  });
});

describe('what is shown', () => {
  const m = { bars: new Map(([['s1', [0, 0, 0], [6, 0, 0]], ['s2', [6, 0, 0], [6, 0, 4]], ['s3', [20, 0, 0], [26, 0, 0]]] as Array<[string, Vec3, Vec3]>).map(([id, a, b]) => [id, { id, a, b }])), joints: [{ id: 'j1', on: 's2', bars: ['s1'] }, { id: 'j2', on: null, bars: ['s2'] }, { id: 'j3', on: null, bars: ['s3'] }], left: [] } as unknown as SteelModel;
  const wall = { uid: 'w', solids: [prism({ outer: [[6.05, -1], [7, -1], [7, 1], [6.05, 1]], holes: [] }, 2, 3)] } as unknown as BuildingElement, far = { ...wall, uid: 'f', solids: [prism({ outer: [[40, 0], [41, 0], [41, 1]], holes: [] }, 0, 3)] } as BuildingElement;
  it('a bar comes with its joints and a joint with its bars', () => {
    expect([...withItsOwn(['s1'], m)].sort()).toEqual(['j1', 's1']);
    expect([...withItsOwn(['j1'], m)].sort()).toEqual(['j1', 's1', 's2']);
  });
  it('a joint goes with the last of its bars', () => {
    const one = goneWith(['s1'], new Set(), m), two = goneWith(['s2'], one, m);
    expect([one.has('j1'), two.has('j1'), two.has('j2'), two.has('j3')]).toEqual([false, true, true, false]);
  });
  it('grows to what touches it, steel or not, and no further', () => {
    const one = grown(new Set(['s1', 'j1']), [wall, far], m), two = grown(one, [wall, far], m);
    expect([...one].sort()).toEqual(['j1', 'j2', 's1', 's2']);
    expect([two.has('w'), two.has('f'), two.has('s3')]).toEqual([true, false, false]);
  });
  it('is what was asked for, less what was hidden', () => {
    const s = { only: new Set(['a', 'b']), hidden: new Set(['b']) };
    expect(['a', 'b', 'c'].map((id) => isShown(s, id))).toEqual([true, false, false]);
  });
});

describe('the tools', () => {
  it('two taps are a measure, and going back leaves one thing at a time', () => {
    const s = new SpaceTools(), at = (x: number): Mark => ({ at: [x, 0, 0], n: [0, 0, 1], snap: 'corner' });
    s.use('measure'); s.mark(at(0)); s.mark(at(2)); s.mark(at(5));
    expect([s.measures.length, measured(s.measures[0]!).d]).toEqual([1, 2]);
    expect([s.back(), s.from, s.mode]).toEqual([true, null, 'measure']);
    expect([s.back(), s.mode, s.back()]).toEqual([true, 'select', false]);
  });
  it('keeps six cuts, and dropping one leaves another to move', () => {
    const s = new SpaceTools();
    for (let i = 0; i < 8; i++) s.addCut({ p: [0, 0, i], n: [0, 0, -1] });
    expect(s.cuts.map((c) => c.id)).toEqual([3, 4, 5, 6, 7, 8]);
    s.moveCut(2.5); expect(s.cuts.at(-1)!.p[2]).toBeCloseTo(2.5, 12);
    s.dropCut(); expect(s.cut).toBe(7);
    expect(dot(sub(add([0, 0, 1], [0, 0, 0]), s.cuts[0]!.p), [0, 0, 1])).toBe(-1);
  });
});

describe('the faces that a cut is filled by', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; });
  it('of every element of a house close on themselves and look out', () => {
    exampleHouse((k: string) => k);
    const all = currentBuilding().elements.filter((e) => e.solids.length);
    expect(all.length).toBeGreaterThan(40);
    const wrong = all.flatMap((e) => { const v = soupVolume(closedSoup(e.solids)), real = volumeOf(e.solids); return soupOf(e.solids).position.length && Math.abs(v - real) < 1e-4 * real + 1e-9 ? [] : [`${e.kind} ${e.uid} ${v.toFixed(4)} ${real.toFixed(4)}`]; });
    expect(wrong).toEqual([]);
  });
  it.each([['shed', exampleShed], ['building', exampleSteel]])('of every plate of the %s look out', async (_, open) => {
    await open((k: string) => k);
    const m = steelMesh(buildSteel(), steelLook({ colours: 'part', picked: '', laid: new Set() })), q = m.position, turned: number[] = [];
    for (let t = 0; t < q.length / 9; t++) { const [a, b, c] = [0, 3, 6].map((k): Vec3 => [q[t * 9 + k]!, q[t * 9 + k + 1]!, q[t * 9 + k + 2]!]) as [Vec3, Vec3, Vec3], u = sub(b, a), v = sub(c, a), n: Vec3 = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; if (dot(n, [m.normal[t * 9]!, m.normal[t * 9 + 1]!, m.normal[t * 9 + 2]!]) < -1e-9) turned.push(t); }
    expect(turned.length).toBe(0);
    expect(m.owners.filter((o, i) => soupVolume(q, o.from, m.owners[i + 1]?.from) <= 0).map((o) => o.id)).toEqual([]);
    expect(ALL()).toBe(true);
  });
});

describe('the face that a line of sight meets', () => {
  const index = new RayIndex();
  [[0, 'a'], [5, 'b']].forEach(([x, id]) => index.add(closedSoup([prism({ outer: [[x as number, 0], [(x as number) + 1, 0], [(x as number) + 1, 1], [x as number, 1]], holes: [] }, 0, 1)]), id as string, id === 'b'));
  it('is the nearest one there is, looking back at the eye', () => {
    const h = index.cast([-3, 0.5, 0.5], [1, 0, 0])!;
    expect([h.id, h.far, h.at, h.n.map((v) => v + 0), h.steel]).toEqual(['a', 3, [0, 0.5, 0.5], [-1, 0, 0], false]);
    expect(index.cast([0.5, 0.4, 0.5], [1, 0, 0])!.at[0]).toBe(1);
  });
  it('passes what is hidden and stops at its reach', () => {
    expect(index.cast([-3, 0.5, 0.5], [1, 0, 0], Infinity, (q) => q.at[0] > 0.5)!.at[0]).toBe(1);
    expect(index.cast([-3, 0.5, 0.5], [1, 0, 0], Infinity, (q) => q.id === 'b')).toMatchObject({ id: 'b', steel: true, far: 8 });
    expect([index.cast([-3, 0.5, 0.5], [1, 0, 0], 2), index.cast([-3, 2, 0.5], [1, 0, 0])]).toEqual([null, null]);
  });
});
