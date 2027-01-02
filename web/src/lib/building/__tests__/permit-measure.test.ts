import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import type { ArchitectureData, ArchWall, Room } from '../../engine/architecture/architecture';
import type { PlanPolygon } from '../../engine/physical/physical-frame';
import { assembleBuilding } from '../building';
import { AR_CABA } from '../permit/codes/ar-caba';
import { subjectsOf } from '../permit/measure';
import { review, type Subject } from '../permit/rules';
import { extentOf, frameOf, inscribed, sideOf } from '../permit/shapes';
import type { PermitData } from '../permit/types';
import { prism } from '../solids';
import type { StructurePiece } from '../structure';

const poly = (...p: Array<[number, number]>): PlanPolygon => ({ outer: p, holes: [] });
const rect = (x0: number, y0: number, x1: number, y1: number): PlanPolygon => poly([x0, y0], [x1, y0], [x1, y1], [x0, y1]);

describe('the side of a room', () => {
  it('is the shorter one of a rectangle turned any way, and the circle that fits in any other shape', () => {
    fc.assert(fc.property(fc.double({ min: 1, max: 9, noNaN: true }), fc.double({ min: 1, max: 9, noNaN: true }), fc.double({ min: 0, max: 3, noNaN: true }), (w, h, t) => {
      const c = Math.cos(t), s = Math.sin(t), p = poly(...([[0, 0], [w, 0], [w, h], [0, h]] as Array<[number, number]>).map(([x, y]): [number, number] => [x * c - y * s, x * s + y * c]));
      const e = extentOf(p);
      expect(e.whole).toBe(true);
      expect(sideOf(p)).toBeCloseTo(Math.min(w, h), 6);
      expect(Math.abs(inscribed(p) - Math.min(w, h))).toBeLessThan(0.0011);
    }), { numRuns: 60, seed: 3 });
    // An L of arms 2 m wide: the circle in its corner touches both outer sides and the inner corner.
    expect(inscribed(poly([0, 0], [5, 0], [5, 2], [2, 2], [2, 5], [0, 5]))).toBeCloseTo(2 * (4 - 2 * Math.SQRT2), 2);
    expect(inscribed(poly([0, 0], [6, 0], [0, 6]))).toBeCloseTo(6 * (2 - Math.SQRT2), 2);
  });

  it('reads a lot the same from either way round', () => {
    const lot = [{ x: 1, y: 2 }, { x: 11, y: 2 }, { x: 11, y: 37 }, { x: 1, y: 37 }], a = frameOf(lot, 0)!, b = frameOf([...lot].reverse(), 2)!;
    for (const f of [a, b]) { expect(f.width).toBeCloseTo(10); expect(f.depth).toBeCloseTo(35); expect(f.n.y).toBeCloseTo(1); }
  });
});

const T = 0.2;
const wall = (id: string, levelId: string, a: [number, number], b: [number, number], openings: ArchWall['openings'] = []): ArchWall => ({ id, name: id, levelId, z: 0, a: { x: a[0], y: a[1] }, b: { x: b[0], y: b[1] }, height: 2.8, constructionId: 'w', openings });
const room = (id: string, levelId: string, seed: [number, number], more: Partial<Room>): Room => ({ id, name: id, levelId, z: 0, outline: [], height: 2.8, seed: { x: seed[0], y: seed[1] }, ...more });
const slab = (ref: string, levelId: string, z: number, p: PlanPolygon): StructurePiece => ({ ref, kind: 'slab', mark: ref, levelId, elements: [], shells: [], solids: [prism(p, z - 0.2, z)], concrete: true, ifcIds: [] });
const beam = (ref: string, levelId: string, z: number, p: PlanPolygon, h: number): StructurePiece => ({ ...slab(ref, levelId, z, p), kind: 'beam', solids: [prism(p, z - h, z)] });
const LOT = { outline: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 30 }, { x: 0, y: 30 }], front: 0, datum: 0, unit: 'usam', street: 18, blockDepth: 100, blockSpecial: false, corner: false, nearCorner: false };

/** Two storeys between party walls on a lot of 10 by 30: a living room to the street, a bedroom to a court and another to the back. */
function flats(permit: Partial<PermitData> = {}, change: (d: { a: ArchitectureData; pieces: StructurePiece[] }) => void = () => {}): Subject[] {
  const a: ArchitectureData = { constructions: [{ id: 'w', name: 'w', kind: 'wall', layers: [{ name: 'b', thickness: T, lambda: 1, density: 1000 }], rsi: 0.13, rse: 0.04 }], walls: [], rooms: [], openingTypes: [{ id: 'v', name: 'V', kind: 'window', width: 2, height: 1.5, sill: 1, leaves: 2, operation: 'sliding' }, { id: 'f', name: 'F', kind: 'window', width: 2, height: 1.5, sill: 1, leaves: 1, operation: 'swing' }, { id: 'd', name: 'D', kind: 'door', width: 0.9, height: 2.05, sill: 0, leaves: 1, operation: 'swing' }], permit: { code: 'ar-caba', lot: LOT, ...permit } };
  const pieces: StructurePiece[] = [];
  for (const [l, z] of [['l0', 3], ['l1', 6]] as const) {
    a.walls.push(
      wall(`${l}-front`, l, [0.1, 0.1], [9.9, 0.1], [{ id: `${l}-o1`, typeId: 'v', at: 4 }]), wall(`${l}-right`, l, [9.9, 0.1], [9.9, 15.9]), wall(`${l}-back`, l, [9.9, 15.9], [0.1, 15.9], [{ id: `${l}-o2`, typeId: 'f', at: 5 }]), wall(`${l}-left`, l, [0.1, 15.9], [0.1, 0.1]),
      wall(`${l}-m1`, l, [0.1, 6.1], [9.9, 6.1], [{ id: `${l}-d1`, typeId: 'd', at: 1.5 }]), wall(`${l}-m2`, l, [0.1, 11.9], [9.9, 11.9]), wall(`${l}-m3`, l, [5.1, 6.1], [5.1, 11.9], [{ id: `${l}-o3`, typeId: 'f', at: 3 }]),
    );
    a.rooms.push(room(`${l}-living`, l, [5, 3], { purpose: 'living', dwelling: 'A' }), room(`${l}-bed`, l, [2, 9], { purpose: 'bedroom', dwelling: 'A', roomClass: '3' }), room(`${l}-court`, l, [7, 9], { purpose: 'court' }), room(`${l}-bed2`, l, [5, 14], { purpose: 'bedroom', dwelling: 'A' }));
    const over = l === 'l0' ? 'l1' : 'l2';
    pieces.push(slab(`${l}-s`, over, z, poly([0, -1], [10, -1], [10, 0], [10, 6], [5, 6], [5, 12], [10, 12], [10, 16], [0, 16])), beam(`${l}-b`, over, z, rect(0, 2.9, 10, 3.1), 0.5));
  }
  const d = { a, pieces }; change(d);
  return subjectsOf(assembleBuilding(d.a, [{ id: 'l0', name: 'PB', z: 0 }, { id: 'l1', name: '1', z: 3 }, { id: 'l2', name: '2', z: 6 }], d.pieces), d.a, AR_CABA);
}
const value = (s: Subject | undefined, name: string) => { const k = s?.facts[name]; return k && 'value' in k ? k.value : k; };
const of = (list: Subject[], kind: string, id: string) => list.find((s) => s.kind === kind && s.id === id);
const close = (s: Subject | undefined, o: Record<string, number>, digits = 3) => { for (const [k, v] of Object.entries(o)) expect([k, Math.round(Number(value(s, k)) * 10 ** digits) / 10 ** digits + 0]).toEqual([k, Math.round(v * 10 ** digits) / 10 ** digits]); };

describe('what a building measures', () => {
  const all = flats();

  it('reads the lot and each storey against it', () => {
    close(of(all, 'project', 'project'), { lotWidth: 10, lotDepth: 30, dwellings: 2, storeysOver: 1 });
    close(of(all, 'storey', 'l0'), { top: 3, base: 0, front: 0, rear: 16, left: 0, right: 0, freeHeight: 2.8, storeyHeight: 3 });
    expect(value(of(all, 'storey', 'l0'), 'ground')).toBe(true);
    close(of(all, 'storey', 'l1'), { top: 6, base: 3 });
  });

  it('reads rooms to their faces: area, side, height under the slab and under the beam', () => {
    close(of(all, 'room', 'l0-living'), { area: 9.6 * 5.8, side: 5.8, ratio: 1.655, height: 2.8, underBeams: 2.5 });
    close(of(all, 'room', 'l0-bed'), { area: 4.8 * 5.6, side: 4.8, underBeams: 2.8 });
    close(of(all, 'court', 'l0-court'), { area: 4.6 * 5.6, side: 4.6 });
  });

  it('knows what each window looks on, and that the balcony over it covers it', () => {
    close(of(all, 'room', 'l0-living'), { litCovered: 3, litOpen: 0, litCourt: 0, airOpen: 1.5, overhang: 1 }, 1);
    close(of(all, 'room', 'l0-bed'), { litCourt: 3, litOpen: 0, airCourt: 3, facing: 4.6 }, 1);
    close(of(all, 'room', 'l0-bed2'), { litOpen: 3, litCovered: 0, airOpen: 3 }, 1);
  });

  it('counts a balcony by what goes past the street line', () => {
    const b = all.filter((s) => s.kind === 'balcony');
    expect(b.map((s) => [s.levelId, value(s, 'faces')])).toEqual([['l1', 'street'], ['l2', 'street']]);
    close(b[0], { reach: 1, toSide: 0 });
  });

  it('asks for what the drawing does not say instead of supposing it', () => {
    expect(of(all, 'door', 'l0-d1')!.facts).toMatchObject({ hole: { value: expect.closeTo(0.9, 6) }, clearWidth: { missing: ['doorLoss'] } });
    expect(value(of(flats({ doorLoss: { width: 0.08, height: 0.05 } }), 'door', 'l0-d1'), 'clearWidth')).toBeCloseTo(0.82, 6);
    const unnamed = flats({}, ({ a }) => { a.rooms = a.rooms.map((r) => (r.id === 'l0-court' ? { ...r, purpose: undefined } : r)); });
    expect(of(unnamed, 'project', 'project')!.facts.dwellings).toEqual({ missing: ['purpose'] });
    expect(of(unnamed, 'room', 'l0-court')!.facts.class).toEqual({ missing: ['purpose'] });
    const nolot = flats({ lot: undefined });
    expect(of(nolot, 'storey', 'l0')!.facts).toMatchObject({ front: { missing: ['lot'] }, rear: { missing: ['lot'] } });
    expect(of(nolot, 'room', 'l0-living')!.facts.litOpen).toEqual({ missing: ['looks'] });
    const open = flats({}, ({ pieces }) => { pieces.splice(0, pieces.length); });
    expect(of(open, 'room', 'l1-living')!.facts.height).toEqual({ missing: ['ceiling'] });
  });

  it('does not take a window onto a neighbour, nor onto a yard nobody called a court, as light', () => {
    const party = flats({}, ({ a }) => { const w = a.walls.find((x) => x.id === 'l0-right')!; w.openings = [{ id: 'bad', typeId: 'v', at: 3 }]; });
    expect(of(party, 'room', 'l0-living')!.facts.litOpen).toEqual({ missing: ['looks'] });
    const yard = flats({}, ({ a }) => { a.rooms = a.rooms.filter((r) => r.id !== 'l0-court'); });
    expect(of(yard, 'room', 'l0-bed')!.facts.litCourt).toEqual({ missing: ['looks'] });
  });

  it('tells a wall that goes past the side of the lot from one that stands on it', () => {
    const over = flats({ lot: { ...LOT, outline: [{ x: 0.1, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 30 }, { x: 0.1, y: 30 }] } });
    close(of(over, 'storey', 'l0'), { left: -0.1, right: 0 });
    expect(review(AR_CABA, over, '2027-01-01').findings.find((f) => f.rule.id === 'sides')!.verdict).toBe('fail');
  });

  it('takes from a court what is built over it', () => {
    const narrowed = flats({}, ({ pieces }) => { pieces.push(slab('x', 'l1', 3, rect(5, 6, 10, 8))); });
    close(of(narrowed, 'court', 'l0-court'), { area: 4.6 * 3.8, side: 3.8 });
  });

  it.each([0.1, 0.7, 1.3, 2.2, 3, 4.4, 5.9])('measures the same building the same wherever it stands and turned %f rad', (t) => {
    const c = Math.cos(t), s = Math.sin(t), turn = <P extends { x: number; y: number }>(p: P): P => ({ ...p, x: 40 + p.x * c - p.y * s, y: -7 + p.x * s + p.y * c });
    const turned = flats({ lot: { ...LOT, outline: LOT.outline.map(turn) } }, ({ a, pieces }) => {
      a.walls = a.walls.map((w) => ({ ...w, a: turn(w.a), b: turn(w.b) })); a.rooms = a.rooms.map((r) => ({ ...r, seed: turn(r.seed!) }));
      for (const p of pieces) p.solids = p.solids.map((q) => ({ ...q, base: q.base.map(([x, y, z]) => { const v = turn({ x, y }); return [v.x, v.y, z] as [number, number, number]; }) }));
    });
    expect(turned.length).toBe(all.length);
    for (const s0 of all) {
      const s1 = turned.find((x) => x.kind === s0.kind && x.levelId === s0.levelId && (s0.kind === 'balcony' || x.id === s0.id))!;
      for (const [k, v] of Object.entries(s0.facts)) { const w = s1.facts[k]!; if ('value' in v && typeof v.value === 'number') expect([s0.id, k, 'value' in w && Math.abs(Number(w.value) - v.value) < 0.06]).toEqual([s0.id, k, true]); else expect([s0.id, k, 'value' in w ? w.value : w]).toEqual([s0.id, k, 'value' in v ? v.value : v]); }
    }
  });
});

describe('a building against the code', () => {
  const verdicts = (list: Subject[]) => new Map(review(AR_CABA, list, '2027-01-01').findings.map((f) => [`${f.rule.id} ${f.subject.id}`, f.verdict]));
  it('finds what is wrong with it, and only that', () => {
    const v = verdicts(flats());
    expect(v.get('height l0')).toBe('ok'); expect(v.get('rear l0')).toBe('ok'); expect(v.get('sides l0')).toBe('ok'); expect(v.get('roomHeight l0-living')).toBe('ok');
    expect(v.get('court l0-court')).toBe('fail'); // 25.76 m² where 26 are asked
    expect(v.get('thirdLight l0-bed')).toBe('fail'); // the wall across the court is 4.6 m away, not 5
    expect(v.get('firstLight l0-living')).toBe('fail'); // 3 m² of window for a room of 55.68 m²
    expect(v.get('needs l0/A')).toBe('fail'); expect(v.get('door l0-d1')).toBe('missing'); expect(v.get('storage l0/A')).toBe('missing');
    expect([...v].filter(([k]) => k.startsWith('frontBalcony')).map(([, x]) => x)).toEqual(['fail', 'fail']); // it runs to the party walls
  });

  it('a wider court and the lot of a low district change the answer', () => {
    expect(verdicts(flats({ lot: { ...LOT, unit: 'usab2' } })).get('court l0-court')).toBe('ok');
    expect(verdicts(flats({ lot: { ...LOT, blockDepth: undefined } })).get('rear l0')).toBe('missing');
  });
});
