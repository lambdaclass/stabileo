import { describe, expect, it } from 'vitest';
import { layoutCirculation } from '../../model/building/circulation';
import { stairLayout, stairRise, stairWalk, type StairLayout } from '../stairs';
import { readStairs, structurePrompt } from '../to-structure';
import { laidLayout, roofIntents, studyStairs } from '../stair-study';
import type { PlanItem, PlanReading, PlanSheet, Pt, RegionItem } from '../types';

const TREAD = 0.27;
const treadsAt = (x0: number, x1: number, y0: number, n: number) => Array.from({ length: n }, (_, i) => [x0, y0 + i * TREAD, x1, y0 + i * TREAD]).flat();
const wall = (a: Pt, b: Pt): PlanItem => ({ id: `w${a.join()}${b.join()}`, kind: 'wall', a, b, thicknessM: 0.24, bearing: 'unknown', certainty: 'read', source: 'code' });
const box = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

function sheet(items: PlanItem[], lines: number[]): PlanSheet {
  return { id: 's', name: 'Planta', role: 'plan', source: { kind: 'dxf', fileName: 'x.dxf', lines }, scale: { metresPerUnit: 1, by: 'dxf' }, items, flags: [] };
}

/** A stairwell 2.46 m wide: two flights of nine risers side by side from y 1.36 to 3.52, the landing up to the back wall's face at 4.84 (a window in it), the doors in the front wall. */
function uWell(edit?: RegionItem['stairEdit']): { sheet: PlanSheet; stair: RegionItem } {
  const stair: RegionItem = { id: 'st', kind: 'stair', outline: box(0, 1.33, 2.46, 3.55), certainty: 'read', source: 'code', ...(edit ? { stairEdit: edit } : {}) };
  const items: PlanItem[] = [
    wall([-0.24, -0.12], [2.7, -0.12]), wall([-0.24, 4.96], [2.7, 4.96]), wall([-0.12, -0.12], [-0.12, 4.96]), wall([2.58, -0.12], [2.58, 4.96]),
    { id: 'd1', kind: 'door', a: [0.06, -0.12], b: [0.96, -0.12], certainty: 'read', source: 'code' },
    { id: 'd2', kind: 'door', a: [1.5, -0.12], b: [2.4, -0.12], certainty: 'read', source: 'code' },
    { id: 'win', kind: 'window', a: [0.48, 4.96], b: [1.98, 4.96], certainty: 'read', source: 'code' },
    stair,
  ];
  const divider = [1.14, 1.3, 1.14, 3.58, 1.32, 1.3, 1.32, 3.58];
  return { sheet: sheet(items, [...treadsAt(0, 1.14, 1.36, 9), ...treadsAt(1.32, 2.46, 1.36, 9), ...divider]), stair };
}

const read = (s: { sheet: PlanSheet; stair: RegionItem }): StairLayout => stairLayout(s.sheet, s.stair)!;
const ys = (o: Pt[]) => o.map((p) => p[1]);
const xs = (o: Pt[]) => o.map((p) => p[0]);

describe('a stair read from the steps drawn', () => {
  it('reads two flights side by side as a U: up from the doors, the landing beyond them against the closed wall, never over the steps', () => {
    const l = read(uWell());
    expect(l.shape).toBe('U');
    expect(l.by).toBe('drawing');
    expect(l.flights.map((f) => f.risers)).toEqual([9, 9]);
    expect(l.flights[0]!.foot[1]).toBeCloseTo(1.36, 6);
    expect(l.flights[0]!.head[1]).toBeCloseTo(3.52, 6);
    expect(l.flights[1]!.foot[1]).toBeCloseTo(3.52, 6);
    expect(l.flights[1]!.head[1]).toBeCloseTo(1.36, 6);
    expect(l.landingRun).toBeCloseTo(1.32, 6);
    const landing = l.landings[0]!;
    expect(Math.min(...ys(landing))).toBeCloseTo(3.52, 6);
    expect(Math.max(...ys(landing))).toBeCloseTo(4.84, 6);
    expect(Math.min(...xs(landing))).toBeCloseTo(0, 6);
    expect(Math.max(...xs(landing))).toBeCloseTo(2.46, 6);
    for (const f of l.flights) for (const p of [f.foot, f.head]) expect(p[1]).toBeLessThanOrEqual(Math.min(...ys(landing)) + 1e-9);
  });

  it('turns as the engineer says: the other flight first, or the landing at the other end', () => {
    const plain = read(uWell());
    const reversed = read(uWell({ reverse: true }));
    expect(reversed.flights[0]!.foot[0]).toBeCloseTo(plain.flights[1]!.head[0], 6);
    expect(reversed.landings[0]).toEqual(plain.landings[0]);
    const other = read(uWell({ otherEnd: true }));
    expect(other.flights[0]!.foot[1]).toBeCloseTo(3.52, 6);
    expect(Math.max(...ys(other.landings[0]!))).toBeCloseTo(1.36, 6);
    expect(Math.min(...ys(other.landings[0]!))).toBeCloseTo(0, 6);
  });

  it('takes a flight cut by the plan at a metre as long as the one beside it', () => {
    const { sheet: s, stair } = uWell();
    const cut = s.source.lines!.filter((_, i) => !(Math.floor(i / 4) >= 13 && Math.floor(i / 4) < 18));
    const l = stairLayout({ ...s, source: { ...s.source, lines: cut } }, stair)!;
    expect(l.flights.map((f) => f.risers)).toEqual([9, 9]);
    expect(l.flights[1]!.head[1]).toBeCloseTo(1.36, 6);
  });

  it('reads two flights square to each other as an L, the landing where their axes meet', () => {
    const stair: RegionItem = { id: 'l', kind: 'stair', outline: box(0, -0.05, 3.2, 3.2), certainty: 'read', source: 'code' };
    const across = Array.from({ length: 9 }, (_, i) => [1 + i * TREAD, 2.16, 1 + i * TREAD, 3.16]).flat();
    const s = sheet([{ id: 'd', kind: 'door', a: [0.1, -0.6], b: [0.9, -0.6], certainty: 'read', source: 'code' }, stair], [...treadsAt(0, 1, 0, 9), ...across]);
    const l = stairLayout(s, stair)!;
    expect(l.shape).toBe('L');
    expect(l.flights[0]!.foot).toEqual([0.5, 0]);
    expect(l.flights[0]!.head[1]).toBeCloseTo(2.16, 6);
    expect(l.flights[1]!.foot[0]).toBeCloseTo(1, 6);
    expect(l.flights[1]!.head[0]).toBeCloseTo(3.16, 6);
    expect(Math.min(...xs(l.landings[0]!))).toBeCloseTo(0, 6);
    expect(Math.max(...xs(l.landings[0]!))).toBeCloseTo(1, 6);
    expect(Math.min(...ys(l.landings[0]!))).toBeCloseTo(2.16, 6);
    expect(Math.max(...ys(l.landings[0]!))).toBeCloseTo(3.16, 6);
    const walk = stairWalk(l, (p) => p);
    expect(walk.path).toEqual([[0.5, 0], [0.5, 2.66], [3.16, 2.66]]);
  });

  it('reads one flight as straight, up from the end nearer a door', () => {
    const stair: RegionItem = { id: 'r', kind: 'stair', outline: box(0, -0.05, 1.1, 3.3), certainty: 'read', source: 'code' };
    const s = sheet([{ id: 'd', kind: 'door', a: [0.1, 4], b: [0.9, 4], certainty: 'read', source: 'code' }, stair], treadsAt(0, 1.1, 0, 12));
    const l = stairLayout(s, stair)!;
    expect(l.shape).toBe('straight');
    expect(l.flights[0]!.foot[1]).toBeCloseTo(11 * TREAD, 6);
    expect(stairLayout(s, { ...stair, stairEdit: { reverse: true } })!.flights[0]!.foot[1]).toBeCloseTo(0, 6);
  });
});

describe('a stair guessed from its outline', () => {
  it('lays a squat wide outline as a U with the landing at the end away from the door, and a narrow one as one flight', () => {
    const wide: RegionItem = { id: 'u', kind: 'stair', outline: box(0, 0, 2.4, 3.6), certainty: 'inferred', source: 'ai' };
    const door: PlanItem = { id: 'd', kind: 'door', a: [0.5, -0.1], b: [1.3, -0.1], certainty: 'read', source: 'code' };
    const u = stairLayout(sheet([door, wide], []), wide)!;
    expect(u.by).toBe('outline');
    expect(u.shape).toBe('U');
    expect(Math.max(...ys(u.landings[0]!))).toBeCloseTo(3.6, 6);
    expect(Math.min(...ys(u.landings[0]!))).toBeCloseTo(2.4, 6);
    const narrow: RegionItem = { ...wide, id: 'n', outline: box(0, 0, 1.1, 3.6) };
    expect(stairLayout(sheet([door, narrow], []), narrow)!.shape).toBe('straight');
  });

  it('leaves an outline no stair could fill unread rather than invent one', () => {
    const tiny: RegionItem = { id: 't', kind: 'stair', outline: box(0, 0, 0.4, 0.9), certainty: 'inferred', source: 'ai' };
    const huge: RegionItem = { id: 'h', kind: 'stair', outline: box(0, 0, 9, 11), certainty: 'inferred', source: 'ai' };
    expect(stairLayout(sheet([tiny], []), tiny)).toBeNull();
    expect(stairLayout(sheet([huge], []), huge)).toBeNull();
    expect(stairLayout({ ...sheet([huge], []), scale: { metresPerUnit: null, by: null } }, huge)).toBeNull();
  });
});

describe('what the steps must rise', () => {
  it('shares the storey height among the risers drawn and checks the step', () => {
    const l = read(uWell());
    const r = stairRise(l, 3, 1);
    expect(r.risers).toBe(18);
    expect(r.riser).toBeCloseTo(3 / 18, 9);
    expect(r.tread).toBeCloseTo(TREAD, 6);
    expect(r.blondel).toBeCloseTo(2 * (3 / 18) + TREAD, 6);
    expect(r.ok).toBe(true);
    expect(stairRise(l, 2.6, 1).ok).toBe(false);
    expect(stairRise(l, 3.8, 1).ok).toBe(false);
  });
});

describe('the stair laid in the model from the reading', () => {
  it('keeps the flights on the steps drawn and the landing against the wall, as deep as drawn', () => {
    const l = read(uWell());
    const w = stairWalk(l, (p) => p);
    const risers = Object.fromEntries(w.risers.flatMap((n, i) => (n === null ? [] : [[i, n]])));
    const layout = layoutCirculation({ path: w.path.map(([x, y]) => ({ x, y })), width: w.width, zFrom: 0, zTo: 3, riserTarget: 0.175, maxSlope: 0.08, risers, landingRun: w.landingRun! });
    expect(layout.flights.map((f) => f.risers)).toEqual([9, 9]);
    expect(layout.flights[0]!.a.y).toBeCloseTo(1.36, 6);
    expect(layout.flights[0]!.b.y).toBeCloseTo(3.52, 6);
    expect(layout.flights[1]!.a.y).toBeCloseTo(3.52, 6);
    expect(layout.flights[1]!.b.y).toBeCloseTo(1.36, 6);
    expect(layout.flights[0]!.tread).toBeCloseTo(TREAD, 6);
    expect(layout.flights[0]!.riser).toBeCloseTo(3 / 18, 6);
    expect(layout.landings).toHaveLength(1);
    const corners = layout.landings[0]!.corners;
    expect(Math.min(...corners.map((c) => c.y))).toBeCloseTo(3.52, 6);
    expect(Math.max(...corners.map((c) => c.y))).toBeCloseTo(4.84, 6);
    expect(Math.min(...corners.map((c) => c.x))).toBeCloseTo(0, 6);
    expect(Math.max(...corners.map((c) => c.x))).toBeCloseTo(2.46, 6);
    expect(layout.landings[0]!.z).toBeCloseTo(1.5, 6);
    expect(layout.issues).toEqual([]);
  });
});

describe('the stair handed to the AI with the confirmed reading', () => {
  const reading = (): PlanReading => ({
    version: 1, stage: 'confirmed', sheets: [uWell().sheet],
    levels: [{ id: 'l', name: 'Piso', elevationM: 0, heightM: 3, sheetId: 's', repeats: 2 }],
  });

  it('gives its walking line, risers and landing in the reading\'s frame, once per storey whose plan shows it but the top one', () => {
    const stairs = readStairs(reading());
    expect(stairs.map((s) => s.storey)).toEqual(['Piso 1']);
    const s = stairs[0]!;
    expect(s.shape).toBe('U');
    expect(s.risers).toEqual([9, null, 9]);
    expect(s.landingRun).toBeCloseTo(1.32, 6);
    const shift = (p: Pt): Pt => [p[0] + 0.24, p[1] + 0.12];
    const expected = [[0.57, 1.36], [0.57, 4.18], [1.89, 4.18], [1.89, 1.36]].map((p) => shift(p as Pt));
    s.path.forEach((p, i) => { expect(p[0]).toBeCloseTo(expected[i]![0], 6); expect(p[1]).toBeCloseTo(expected[i]![1], 6); });
    expect(s.well.max[1]).toBeCloseTo(4.84 + 0.12, 6);
  });

  it('writes it into the request so the AI copies it rather than lays its own', () => {
    const p = structurePrompt(reading());
    expect(p).toContain('a U stair read from the steps drawn: walking line 0.81,1.48 0.81,4.30 2.13,4.30 2.13,1.48, width 1.14; risers 9, 0, 9 (18 of 0.17 m for 3.00 m); landing_run 1.32; landing');
    expect(p).toContain('never over a flight');
  });

  it('climbs from the top storey on to the roof only when the engineer says so, and the request says which', () => {
    const r = reading();
    r.levels[0]!.repeats = 3;
    expect(structurePrompt(r)).toContain('climbs from Piso 1, Piso 2 to the level above each, none from the top storey');
    expect(structurePrompt(r)).toContain('Roof at 9.00, closed over every stair well: no stair climbs to it.');
    (r.sheets[0]!.items.find((i) => i.kind === 'stair') as RegionItem).stairEdit = { toRoof: true };
    const stairs = readStairs(r);
    expect(stairs.map((s) => [s.storey, s.elevationM, !!s.toRoof])).toEqual([['Piso 1', 0, false], ['Piso 2', 3, false], ['Piso 3', 6, true]]);
    const p = structurePrompt(r);
    expect(p).toContain('climbs from Piso 1, Piso 2, Piso 3 to the level above each, the last flight from Piso 3 on to the roof');
    expect(p).toContain('a stair bulkhead covers it: a level 2.40 m above the roof');
    expect(p).toContain('leaves its well open, so nobody climbing it meets a slab overhead');
  });

  it('takes the stair of a one-storey plan with its steps drawn on to the roof, unless the engineer says it stops', () => {
    const r = reading();
    r.levels[0]!.repeats = 1;
    expect(readStairs(r).map((s) => [s.storey, !!s.toRoof])).toEqual([['Piso', true]]);
    expect(roofIntents(r).get('s:st')).toMatchObject({ roof: 'inferred', why: 'oneStorey' });
    (r.sheets[0]!.items.find((i) => i.kind === 'stair') as RegionItem).stairEdit = { toRoof: false };
    expect(readStairs(r)).toEqual([]);
    expect(roofIntents(r).get('s:st')).toMatchObject({ roof: 'declined', why: 'edit' });
    expect(structurePrompt(r)).toContain('the engineer says it climbs no further than the top storey; the roof closes over it.');
  });

  it('leaves the risers to the model when the steps drawn cannot climb the storey', () => {
    const r = reading();
    r.levels[0]!.heightM = 4.5;
    expect(readStairs(r)[0]!.risers).toBeNull();
  });
});

const ALIGNED = { dx: 0, dy: 0, quarter: 0 as const, by: 'user' as const, score: 1, sure: true };

/** A plan of its own, walls round a stair region `outline`, with its id and the stair's. */
function plan(id: string, stairId: string, outline: Pt[], o: { stair?: boolean; aligned?: boolean; steps?: boolean } = {}): PlanSheet {
  const xs = outline.map((p) => p[0]), ys = outline.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs) - 0.12, Math.max(...xs) + 0.12, Math.min(...ys) - 1.45, Math.max(...ys) + 1.41];
  const w = (a: Pt, b: Pt): PlanItem => ({ id: `w${id}${a.join()}${b.join()}`, kind: 'wall', a, b, thicknessM: 0.24, bearing: 'unknown', certainty: 'read', source: 'code' });
  const stair: RegionItem = { id: stairId, kind: 'stair', outline, certainty: 'read', source: 'code' };
  const lines = o.steps === false ? [] : [...treadsAt(xs.length ? Math.min(...xs) : 0, Math.min(...xs) + 1.14, Math.min(...ys) + 0.03, 9), ...treadsAt(Math.min(...xs) + 1.32, Math.min(...xs) + 2.46, Math.min(...ys) + 0.03, 9)];
  return {
    id, name: id, role: 'plan', source: { kind: 'dxf', fileName: `${id}.dxf`, lines }, scale: { metresPerUnit: 1, by: 'dxf' }, flags: [],
    items: [w([x0, y0], [x1, y0]), w([x1, y0], [x1, y1]), w([x1, y1], [x0, y1]), w([x0, y1], [x0, y0]), ...(o.stair === false ? [] : [stair])],
    ...(o.aligned ? { align: ALIGNED } : {}),
  };
}
const WELL_BOX: Pt[] = box(0, 1.33, 2.46, 3.55);
const storeys = (sheets: string[]): PlanReading['levels'] => sheets.map((sheetId, k) => ({ id: `l${k}`, name: `P${k}`, elevationM: 3 * k, heightM: 3, sheetId, repeats: 1 }));

describe('whether the top storey\'s stair climbs on to the roof, read from plans of their own', () => {
  it('is the flight arriving when the plan below, placed over it with certainty, has a stair landing in it', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX), plan('B', 'b', WELL_BOX, { aligned: true })], levels: storeys(['A', 'B']) };
    const s = studyStairs(r);
    expect(s.top).toEqual([expect.objectContaining({ key: 'B:b', roof: 'arrives', why: 'below' })]);
    expect(s.flights.map((f) => [f.key, f.storey, f.toStorey])).toEqual([['A:a', 'P0', 'P1']]);
    expect(s.gaps).toEqual([]);
  });

  it('is in doubt, not on the roof, when the plan below is not placed over it with certainty', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX), plan('B', 'b', WELL_BOX)], levels: storeys(['A', 'B']) };
    expect(roofIntents(r).get('B:b')).toMatchObject({ roof: 'doubt', why: 'notAligned' });
    expect(readStairs(r).some((f) => f.toRoof)).toBe(false);
    expect(structurePrompt(r)).toContain('the plans do not settle whether it climbs on to the roof');
  });

  it('is in doubt when the storey below has a plan but no stair lands in it: a stair two storeys down does not count', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX), plan('B', 'b', WELL_BOX, { stair: false, aligned: true }), plan('C', 'c', WELL_BOX, { aligned: true })], levels: storeys(['A', 'B', 'C']) };
    const s = studyStairs(r);
    expect(s.top).toEqual([expect.objectContaining({ key: 'C:c', roof: 'doubt', why: 'noneBelow' })]);
    expect(s.gaps).toEqual([{ key: 'A:a', storey: 'P0', above: 'P1', why: 'noStair' }]);
    expect(structurePrompt(r)).toContain('the flight from P0 lands on P1, whose plan shows no stair where it lands');
  });

  it('is in doubt when the storey below has no plan', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX)], levels: [{ id: 'l0', name: 'P0', elevationM: 0, heightM: 3, sheetId: null, repeats: 1 }, { id: 'l1', name: 'P1', elevationM: 3, heightM: 3, sheetId: 'A', repeats: 1 }] };
    expect(roofIntents(r).get('A:a')).toMatchObject({ roof: 'doubt', why: 'noPlanBelow' });
  });

  it('is in doubt on a one-storey plan whose steps are not drawn', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX, { steps: false })], levels: storeys(['A']) };
    expect(roofIntents(r).get('A:a')).toMatchObject({ roof: 'doubt', why: 'outline' });
  });

  it('does what the engineer said, either way, whatever the plans show', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX), plan('B', 'b', WELL_BOX, { aligned: true })], levels: storeys(['A', 'B']) };
    (r.sheets[1]!.items.find((i) => i.kind === 'stair') as RegionItem).stairEdit = { toRoof: true };
    expect(roofIntents(r).get('B:b')).toMatchObject({ roof: 'asked', why: 'edit' });
    expect(readStairs(r).map((f) => [f.key, f.toStorey, !!f.toRoof])).toEqual([['A:a', 'P1', false], ['B:b', null, true]]);
  });

  it('keeps the roof decision of each sheet\'s stair apart when two sheets use the same local id', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'x1', WELL_BOX), plan('B', 'x1', box(6, 1.33, 8.46, 3.55), { aligned: true })], levels: storeys(['A', 'B']) };
    (r.sheets[1]!.items.find((i) => i.kind === 'stair') as RegionItem).stairEdit = { toRoof: true };
    const intents = roofIntents(r);
    expect([...intents.keys()]).toEqual(['B:x1']);
    expect(readStairs(r).map((f) => f.key)).toEqual(['A:x1', 'B:x1']);
  });

  it('lays no flights guessed from an L-shaped outline over the room in its notch: the stair is left to be laid within its outline', () => {
    const L: Pt[] = [[0, 0], [3, 0], [3, 1.2], [1.2, 1.2], [1.2, 3], [0, 3]];
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'L', L, { steps: false })], levels: [{ id: 'l', name: 'P', elevationM: 0, heightM: 3, sheetId: 'A', repeats: 2 }] };
    const s = studyStairs(r);
    expect(s.flights).toEqual([]);
    expect(s.unlaid).toEqual([{ key: 'A:L', storey: 'P 1', toStorey: 'P 2', outline: expect.any(Array) }]);
    const shoelace = (pts: Pt[]) => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    expect(shoelace(s.unlaid[0]!.outline)).toBeCloseTo(3 * 1.2 + 1.2 * 1.8, 9);
    const sheet = r.sheets[0]!;
    expect(laidLayout(sheet, sheet.items.find((i) => i.kind === 'stair') as RegionItem), 'the stair card shows it unread too').toBeNull();
  });

  it('gives the well of a stair read from its steps as its outline joined with its landing, not the box round both', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [uWell().sheet], levels: [{ id: 'l', name: 'P', elevationM: 0, heightM: 3, sheetId: 's', repeats: 2 }] };
    const f = readStairs(r)[0]!;
    const shoelace = (pts: Pt[]) => Math.abs(pts.reduce((a, p, i) => { const q = pts[(i + 1) % pts.length]!; return a + p[0] * q[1] - q[0] * p[1]; }, 0)) / 2;
    expect(f.wellShape.reduce((a, ring) => a + shoelace(ring), 0)).toBeCloseTo(2.46 * (4.84 - 1.33), 6);
  });

  it('takes two stairs of the top plan apart: one asked on to the roof, the one beside it, side by side with it, arriving', () => {
    const below = plan('A', 'a', WELL_BOX);
    const top = plan('B', 'b', WELL_BOX, { aligned: true });
    const beside: RegionItem = { id: 'b2', kind: 'stair', outline: box(2.46, 1.33, 4.92, 3.55), certainty: 'read', source: 'code', stairEdit: { toRoof: true } };
    top.items.push(beside);
    top.source.lines = [...(top.source.lines ?? []), ...treadsAt(2.46, 3.6, 1.36, 9), ...treadsAt(3.78, 4.92, 1.36, 9)];
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [below, top], levels: storeys(['A', 'B']) };
    const intents = roofIntents(r);
    expect(intents.get('B:b')).toMatchObject({ roof: 'arrives', why: 'below' });
    expect(intents.get('B:b2')).toMatchObject({ roof: 'asked', why: 'edit' });
    expect(readStairs(r).filter((f) => f.toRoof).map((f) => f.key)).toEqual(['B:b2']);
  });

  it('does not take a well beside the one below, touching it, for the same stairwell', () => {
    const r: PlanReading = { version: 1, stage: 'confirmed', sheets: [plan('A', 'a', WELL_BOX), plan('B', 'b', box(2.46, 1.33, 4.92, 3.55), { aligned: true })], levels: storeys(['A', 'B']) };
    expect(roofIntents(r).get('B:b')).toMatchObject({ roof: 'doubt', why: 'noneBelow' });
  });

  it('decides the same whatever order the sheets are listed in', () => {
    const sheets = [plan('A', 'a', WELL_BOX), plan('B', 'b', WELL_BOX, { stair: false, aligned: true }), plan('C', 'c', WELL_BOX, { aligned: true })];
    const one = studyStairs({ version: 1, stage: 'confirmed', sheets, levels: storeys(['A', 'B', 'C']) });
    const other = studyStairs({ version: 1, stage: 'confirmed', sheets: [...sheets].reverse(), levels: storeys(['A', 'B', 'C']) });
    expect(other.top).toEqual(one.top);
    expect(other.flights.map((f) => f.key)).toEqual(one.flights.map((f) => f.key));
    expect(other.gaps).toEqual(one.gaps);
  });
});

