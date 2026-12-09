/**
 * Joints of a shed proposed from the members that meet: what carries the rest is the member most
 * of the others lie in one plane with, an I column is never turned to suit a gusset, roof bracing
 * goes onto the chord it lies in a plane with, and a purlin running over an angle chord rests on
 * it on a seat, the chord turned with a flat leg up and the purlin square to it.
 */
import { describe, expect, it } from 'vitest';
import { proposeConnections, carriersOf } from '../propose';
import { placedMember } from '../scratch';
import { buildJoint } from '../build';
import { templateStudy } from '../scratch';
import { jointFeLayout } from '../../connection/fe/layout';
import { partsOf } from '../parts';
import { imbalance } from '../balance';
import type { JointStudy, StudyMember } from '../study';

const at = (azimuth: number, elevation: number) => ({ azimuth, elevation, roll: 0 });
const study = (members: StudyMember[], supported = false): JointStudy => ({
  id: 1, name: 'J', source: null, origin: [0, 0, 0], members, connections: proposeConnections(members, supported),
  cases: [{ id: 'c', name: 'c', forces: {}, fromModel: false }], plate: { fy: 240, fu: 370 }, weldFexx: 480, quality: 'fast', findLimit: false,
});

describe('a joint of a shed proposed from its members', () => {
  it('at the top of a column takes the roof brace onto the chord and leaves the column as the model has it', () => {
    const column = { ...placedMember(1, 'Column', 'column', 'IPE 300', at(0, -90)) };
    const chord = placedMember(2, 'Chord', 'beam', 'L 76.2x76.2x9.5', at(180, 11.5));
    const strut = placedMember(3, 'Strut', 'beam', 'UPN 120', at(-90, 0));
    const brace = placedMember(4, 'Brace', 'brace', 'L 50.8x50.8x7.9', at(236, 6.3), true);
    const s = study([column, chord, strut, brace]);
    const node = s.connections.find((c) => c.kind === 'trussNode' && c.members.some((m) => m.id === 4));
    expect(node && 'to' in node ? node.to : null).toBe(2);
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    expect(built.input.members.find((m) => m.id === 'm1')!.axes).toEqual(column.axes);
  });

  it('at the apex of a truss carries everything on a chord, cuts both chords at the apex and seats the purlin', () => {
    const members = [
      placedMember(1, 'Chord 1', 'beam', 'L 76.2x76.2x9.5', at(180, -11.5)), placedMember(2, 'Chord 2', 'beam', 'L 76.2x76.2x9.5', at(0, -11.5)),
      placedMember(3, 'Post', 'column', 'L 50.8x50.8x7.9', at(0, -90), true), placedMember(4, 'Purlin', 'beam', 'UPN 120', at(90, 0)),
    ];
    expect(carriersOf(members)[0]!.id).toBe(1);
    const s = study(members);
    expect(s.connections.find((c) => c.member === 4)?.kind).toBe('seat');
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    for (const id of ['m1', 'm2']) {
      const chord = built.input.members.find((m) => m.id === id)!;
      expect(chord.offset, `${id} does not run past the apex`).toBeGreaterThanOrEqual(0);
      expect(chord.cut, `${id} is cut at the bisector`).toBeDefined();
    }
    const g = built.input.plates!.find((p) => p.id.startsWith('gusset'))!;
    const corners = g.outline.map(([a, b]) => [0, 1, 2].map((k) => g.origin[k]! + a * g.u[k]! + b * g.v[k]!));
    const top = corners.reduce((best, q) => (q[2]! > best[2]! ? q : best));
    expect(Math.abs(top[0]!), 'the gusset peaks at the apex, not out along a chord').toBeLessThan(0.01);
    const slope = Math.tan((11.5 * Math.PI) / 180);
    for (const q of corners) expect(q[2]!, 'no corner stands above either chord').toBeLessThanOrEqual(top[2]! - slope * Math.abs(q[0]!) + 1e-3);
  });

  it('seats a purlin running over an angle chord, the chord with a flat leg up and the purlin square to it', () => {
    const run = (id: number, name: string, profile: string, azimuth: number, elevation: number): StudyMember[] => {
      const first = placedMember(id, `${name} 1`, 'beam', profile, at(azimuth, elevation));
      const { placed: _, ...rest } = placedMember(id + 1, `${name} 2`, 'beam', profile, at(azimuth, elevation));
      return [first, { ...rest, end: 'end' }];
    };
    const s = study([...run(1, 'Chord', 'L 76.2x76.2x9.5', 0, 11.5), ...run(3, 'Purlin', 'UPN 120', 90, 0)]);
    expect(s.connections.map((c) => c.kind)).toContain('seat');
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    const seat = built.input.members.find((m) => m.id.startsWith('seat'))!;
    expect(seat.axes[2][2]).toBeGreaterThan(0.95);
    const purlin = built.input.members.find((m) => m.id === 'm3' || m.id === 'm4')!;
    expect(Math.abs(purlin.axes[2][0] * seat.axes[2][0] + purlin.axes[2][1] * seat.axes[2][1] + purlin.axes[2][2] * seat.axes[2][2])).toBeGreaterThan(0.999);
    expect(built.geometry.welds.some((w) => w.plate.startsWith('seat'))).toBe(true);
  });

  it('lays every bar of a truss node on the same face of its gusset as the chord', () => {
    const names = { column: 'C', beam: 'B', brace: 'D', rafter: 'R', girder: 'G', chord: 'Ch', diagonal: 'Di', post: 'P', purlin: 'Pu' };
    const s = templateStudy('trussNode', 1, 'J', names, 'C1');
    const lay = jointFeLayout({ origin: s.origin, members: s.members, connections: s.connections, cases: [{ id: 't', forces: new Map() }] });
    if (!('input' in lay)) throw new Error(lay.unsupportedKey);
    const g = lay.input.plates!.find((p) => p.id === 'gusset')!;
    const n = [g.u[1] * g.v[2] - g.u[2] * g.v[1], g.u[2] * g.v[0] - g.u[0] * g.v[2], g.u[0] * g.v[1] - g.u[1] * g.v[0]];
    const side = (id: string) => { const m = lay.input.members.find((x) => x.id === id)!; return Math.sign([0, 1, 2].reduce((t, k) => t + (m.node[k]! - g.origin[k]!) * n[k]!, 0)); };
    const bars = ['m3', 'm4', 'm5'].map(side), chords = ['m1', 'm2'].map(side);
    expect(new Set(bars).size).toBe(1);
    expect(chords.every((c) => c === bars[0]!)).toBe(true);
  });

  it('at a ridge of a purlin pair seats each purlin on its own chord, over the roof gussets, the chords standing apart', () => {
    const pair = { profileName: 'UPN 120', arrangement: 'ridgeBack', gapMm: 200, tiltDeg: 11.31 };
    const parts = partsOf(placedMember(4, 'Purlin', 'beam', 'UPN 120', at(90, 0)), pair)!;
    const members = [
      placedMember(1, 'Chord 1', 'beam', 'L 76.2x76.2x9.5', at(180, -11.5)), placedMember(2, 'Chord 2', 'beam', 'L 76.2x76.2x9.5', at(0, -11.5)),
      placedMember(3, 'Post', 'column', 'L 50.8x50.8x7.9', at(0, -90), true), ...parts,
      placedMember(5, 'Brace 1', 'brace', 'L 50.8x50.8x7.9', at(236, -6.3), true), placedMember(6, 'Brace 2', 'brace', 'L 50.8x50.8x7.9', at(-56, -6.3), true),
    ];
    const s = study(members);
    const seats = s.connections.filter((c) => c.kind === 'seat');
    expect(seats.map((c) => c.member).sort()).toEqual([4001, 4002]);
    expect(new Set(seats.map((c) => ('to' in c ? c.to : null))).size).toBe(2);
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    const [a, b] = ['m1', 'm2'].map((id) => built.input.members.find((m) => m.id === id)!.cut![0]);
    expect(Math.hypot(a![0] - b![0], a![1] - b![1], a![2] - b![2]), 'the cut chords stand apart').toBeGreaterThan(0.005);
    expect(built.geometry.welds.some((w) => (w.plate.startsWith('seat') && w.to.startsWith('gusset')) || (w.to.startsWith('seat') && w.plate.startsWith('gusset'))), 'a seat rests on a roof gusset').toBe(true);
    for (const g of built.input.plates!.filter((p) => /^gusset~[56]$/.test(p.id))) {
      const side = g.id === 'gusset~5' ? -1 : 1;
      for (const [x, y] of g.outline) expect(side * (g.origin[0] + x * g.u[0] + y * g.v[0]), `${g.id} ends at the cut of its chord, clear of the other roof gusset`).toBeGreaterThan(0);
    }
    for (const bolt of built.geometry.bolts) for (const p of bolt.plates.filter((x) => /^m400[12]\//.test(x))) expect(p, `${bolt.id} goes through a purlin's web only`).toMatch(/\/web$/);
  });

  it('starts the ridge purlins on their chords, each profile of the pair on its own, the chords taking the roof alike', () => {
    const names = { column: 'C', beam: 'B', brace: 'D', rafter: 'R', girder: 'G', chord: 'Ch', diagonal: 'Di', post: 'P', purlin: 'Pu' };
    const s = templateStudy('ridgePurlins', 1, 'J', names, 'C1');
    const seats = s.connections.filter((c) => c.kind === 'seat');
    expect(seats.map((c) => c.member).sort()).toEqual([3001, 3002]);
    expect(new Set(seats.map((c) => ('to' in c ? c.to : null)))).toEqual(new Set([1, 2]));
    const f = s.cases[0]!.forces;
    expect(f[1]![0]).toBeLessThan(0);
    expect(f[1]![0]).toBe(f[2]![0]);
    for (const k of [1, 2, 3, 4, 5]) expect(f[1]![k]).toBe(0);
    const { force } = imbalance(s.members, f);
    expect(Math.hypot(...force)).toBeLessThan(0.05);
    const built = buildJoint(s);
    if (!('input' in built)) throw new Error(`${built.blockedKey} ${built.message ?? ''}`);
    expect(built.left).toEqual([]);
  });

  it('starts a purlin on a chord with the seat taking the purlin onto the chord', () => {
    const names = { column: 'C', beam: 'B', brace: 'D', rafter: 'R', girder: 'G', chord: 'Ch', diagonal: 'Di', post: 'P', purlin: 'Pu' };
    const s = templateStudy('purlinSeat', 1, 'J', names, 'C1');
    const purlins = s.members.filter((m) => m.id === 3 || m.id === 4);
    const down = imbalance(purlins, s.cases[0]!.forces).force[2];
    expect(down, 'the two lengths of the purlin bear down on the node').toBeLessThan(-11);
    expect(Math.abs(s.cases[0]!.forces[1]![2])).toBeGreaterThan(10);
  });

  it('joins two lengths of a column in line only when they are stated apart', () => {
    const column = (alone: boolean): StudyMember[] => {
      const below = placedMember(1, 'Column 1', 'column', 'HEB 200', at(0, -90));
      const { placed: _, ...above } = placedMember(2, 'Column 2', 'column', 'HEB 200', at(0, -90));
      return [{ ...below, ...(alone ? { alone } : {}) }, { ...above, end: 'end', ...(alone ? { alone } : {}) }];
    };
    const beam = placedMember(3, 'Beam', 'beam', 'IPE 300', at(0, 0));
    const through = study([...column(false), beam]);
    expect(through.connections.map((c) => c.member)).toEqual([3]);
    const apart = study([...column(true), beam]);
    expect(apart.connections.some((c) => (c.member === 1 && 'to' in c && c.to === 2) || (c.member === 2 && 'to' in c && c.to === 1))).toBe(true);
  });
});
