import { describe, expect, it } from 'vitest';
import { generatedMemberBounds } from '../../../engine/member-span-loads';
import { rectGrid } from '../rect-grid';
import { onSide, seatOnMembers, type Line } from '../seat-on-members';
import type { Vec3 } from '../affine';

const FLOOR: { u: Vec3; v: Vec3 } = { u: [1, 0, 0], v: [0, 1, 0] };
const length = (p: Vec3, q: Vec3) => Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
const cut = ([a, b]: Line, p: Vec3) => generatedMemberBounds(length(a, b), [length(a, p), length(p, b)], [a, p, b]);
const turned = (angle: number, x: number, y: number, z = 3): Vec3 => [x * Math.cos(angle) - y * Math.sin(angle), x * Math.sin(angle) + y * Math.cos(angle), z];

describe('a point of a mesh on the members it cuts', () => {
  it.each([0, 0.4, Math.PI / 4, 1, Math.PI / 2])('stands on the member, turned %s, near enough for its loads to be shared', (angle) => {
    const beam: Line = [turned(angle, 0.1, 0.2), turned(angle, 7.433333, 0.2000007)], near = turned(angle, 2.9, 0.20003);
    expect(() => cut(beam, near)).toThrow();
    const p = seatOnMembers(near, [beam], FLOOR);
    expect(length(p, near)).toBeLessThan(4e-5);
    expect(cut(beam, p)).toHaveLength(3);
  });

  it.each([[0, Math.PI / 2], [0.4, 0.4 + Math.PI / 2], [0, 0.3], [0.2, 1]])('stands where two members cross, at %s and %s', (one, two) => {
    const through = (angle: number): Line => { const c = Math.cos(angle), s = Math.sin(angle); return [[5 - 4 * c, 2 - 4 * s, 3], [5 + 3 * c, 2 + 3 * s, 3]]; };
    const members = [through(one), through(two)], p = seatOnMembers([5.00003, 2.00002, 3], members, FLOOR);
    expect(length(p, [5, 2, 3])).toBeLessThan(1e-14);
    for (const m of members) expect(cut(m, p)).toHaveLength(3);
  });

  it('is left alone on a member, at its ends, beside one and past it', () => {
    const beam: Line = [[0, 0, 3], [6, 0, 3]], members: Line[] = [beam, [[0, 0, 0], [0, 0, 3]]];
    for (const p of [[2, 0, 3], [0, 0, 3], [3, 2e-4, 3], [6.5, 1e-7, 3], [3, 2, 3]] as Vec3[]) expect(seatOnMembers(p, members, FLOOR)).toBe(p);
    expect(seatOnMembers([2, 1e-7, 3], [], FLOOR)).toEqual([2, 1e-7, 3]);
  });

  it('follows one of two members that run together', () => {
    const members: Line[] = [[[0, 0, 3], [6, 0, 3]], [[1, 0, 3], [8, 0, 3]]], p = seatOnMembers([2, 1e-7, 3], members, FLOOR);
    expect(p).toEqual([2, 0, 3]);
  });

  it('stays in the plane of its mesh when a member leaves it', () => {
    const sloping: Line = [[0, 0, 3], [6, 0, 3.00001]], p: Vec3 = [2, 0, 3];
    expect(seatOnMembers(p, [sloping], FLOOR)).toBe(p);
    expect(seatOnMembers([2, 1e-7, 3], [sloping, [[2, -1, 3], [2.0000004, 3, 3]]], FLOOR)[2]).toBe(3);
  });
});

describe('a mesh point on a side of its outline', () => {
  const side: Line = [[0, 0, 3], [6, 4e-7, 3]];
  it('goes onto it, and only a hair away', () => {
    expect(length(onSide([3, 0, 3], [side], 1e-6)!, [3, 2e-7, 3])).toBeLessThan(1e-13);
    expect(onSide([3, 2e-6, 3], [side], 1e-6)).toBeNull();
    expect(onSide([6.1, 0, 3], [side], 1e-6)).toBeNull();
  });
  it('is left as it is when only rounding keeps it off', () => {
    const p: Vec3 = [1 / 3, 1e-16, 3];
    expect(onSide(p, [[[0, 0, 3], [6, 0, 3]]], 1e-6)).toBe(p);
  });
  it('an L turned in plan and a fraction of a micron off: the edge of its mesh runs along its sides', () => {
    const c = Math.cos(0.4), s = Math.sin(0.4), off = [3e-7, -4e-7, 1e-7, -2e-7, 4e-7, -1e-7];
    const outer = [[0, 0], [6, 0], [6, 2], [3, 2], [3, 5], [0, 5]].map(([x, y], i): Vec3 => [x! * c - y! * s + off[i]!, x! * s + y! * c - off[i]!, 3]);
    const mesh = rectGrid({ frame: { o: outer[0]!, u: [c, s, 0], v: [-s, c, 0], n: [0, 0, 1] }, outer, holes: [], a: 0.5, b: 0.5, element: 'quad', maxCells: 1000 })!;
    const sides = outer.map((p, i): Line => [p, outer[(i + 1) % 6]!]);
    const used = new Map<string, number[]>();
    for (const q of mesh.cells) q.forEach((a, i) => { const b = q[(i + 1) % 4]!, k = [a, b].sort((x, y) => x - y).join(); used.set(k, used.has(k) ? [] : [a, b]); });
    const edge = new Set([...used.values()].flat());
    expect([...mesh.boundary].sort()).toEqual([...edge].sort());
    for (const i of edge) expect(onSide(mesh.points[i]!, sides, 1e-14), String(mesh.points[i])).not.toBeNull();
  });
});
