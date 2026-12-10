import { describe, expect, it } from 'vitest';
import { weldFacesOf, weldSolids } from '../weld-shape';
import type { FeJointGeometry, FePlateGeometry, Vec3 } from '../types';

const square = (id: string, origin: Vec3, u: Vec3, v: Vec3, size: [number, number], thickness: number, part = id): FePlateGeometry => ({
  id, part, origin, u, v, thickness, openings: [], outline: [[0, 0], [size[0], 0], [size[0], size[1]], [0, size[1]]],
});

/** A base 20 mm thick on z = 0 and a stem 10 mm thick standing on it in the plane x = 0, its edge on the base's mid-plane. */
const base = square('base', [-0.2, -0.2, 0], [1, 0, 0], [0, 1, 0], [0.4, 0.4], 0.02);
const stem = square('stem', [0, -0.1, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.15], 0.01);
const tee = (sides: 'one' | 'both', throat = 0.005): FeJointGeometry => ({
  plates: [base, stem], bolts: [], ends: [],
  welds: [{ id: 'stem>base', plate: 'stem', to: 'base', throat, sides, from: [0, -0.1, 0], until: [0, 0.1, 0] }],
});

const close = (a: Vec3, b: Vec3) => a.forEach((x, k) => expect(x).toBeCloseTo(b[k]!, 9));

describe('weldSolids', () => {
  it('lays a fillet on each side of a plate welded on both, in the corner it makes with the face below', () => {
    const solids = weldSolids(tee('both'));
    expect(solids.map((s) => s.kind)).toEqual(['fillet', 'fillet']);
    const leg = 0.005 * Math.SQRT2;
    const corners = solids.map((s) => s.sections[0][0]!).sort((a, b) => a[0] - b[0]);
    close(corners[0]!, [-0.005, -0.1, 0.01]);
    close(corners[1]!, [0.005, -0.1, 0.01]);
    for (const s of solids) {
      const [c, out] = s.sections[0], up = s.sections[0].at(-1)!;
      expect(out![2]).toBeCloseTo(0.01, 9);
      expect(Math.abs(out![0] - c![0])).toBeCloseTo(leg, 9);
      expect(up[2] - c![2]).toBeCloseTo(leg, 9);
      expect(up[0]).toBeCloseTo(c![0], 9);
      expect(s.sections[1][0]![1]).toBeCloseTo(0.1, 9);
    }
  });

  it('bulges the face of a fillet away from its root', () => {
    const [s] = weldSolids(tee('one'));
    const section = s!.sections[0], c = section[0]!, out = section[1]!, up = section.at(-1)!;
    const middle = section[Math.floor(section.length / 2)]!;
    const chord: Vec3 = [(out[0] + up[0]) / 2, (out[1] + up[1]) / 2, (out[2] + up[2]) / 2];
    expect(Math.hypot(middle[0] - c[0], middle[2] - c[2])).toBeGreaterThan(Math.hypot(chord[0] - c[0], chord[2] - c[2]));
  });

  it('lays a fillet welded on one side only on the outside of the member the plate is a wall of', () => {
    const wall = (id: string, x: number) => square(id, [x, -0.1, 0], [0, 1, 0], [0, 0, 1], [0.2, 0.15], 0.01, 'm1');
    const geometry: FeJointGeometry = {
      plates: [base, wall('m1/left', -0.05), wall('m1/right', 0.05)], bolts: [], ends: [],
      welds: ['left', 'right'].map((k) => ({ id: `m1/${k}>base`, plate: `m1/${k}`, to: 'base', throat: 0.004, sides: 'one' as const, from: [k === 'left' ? -0.05 : 0.05, -0.1, 0] as Vec3, until: [k === 'left' ? -0.05 : 0.05, 0.1, 0] as Vec3 })),
    };
    const [left, right] = weldSolids(geometry);
    expect(left!.sections[0][0]![0]).toBeCloseTo(-0.055, 9);
    expect(right!.sections[0][0]![0]).toBeCloseTo(0.055, 9);
  });

  it('runs a fillet on a lapped plate along its edge, on the face it lies on, no taller than the plate', () => {
    const lap = square('lap', [0, -0.1, 0.0125], [1, 0, 0], [0, 1, 0], [0.1, 0.2], 0.005);
    const geometry: FeJointGeometry = { plates: [base, lap], bolts: [], ends: [], welds: [{ id: 'lap>base#1', plate: 'lap', to: 'base', throat: 0.006, sides: 'one', from: [0, -0.1, 0.0125], until: [0, 0.1, 0.0125] }] };
    const [s] = weldSolids(geometry);
    const section = s!.sections[0], c = section[0]!, out = section[1]!, up = section.at(-1)!;
    close(c, [0, -0.1, 0.01]);
    expect(out[0]).toBeCloseTo(-0.006 * Math.SQRT2, 9);
    expect(up[2] - c[2]).toBeCloseTo(0.005, 9);
  });

  it('draws a full penetration weld as a collar round the root of its plate, proud of both faces', () => {
    const geometry: FeJointGeometry = { plates: [base, stem], bolts: [], ends: [], welds: [], butts: [{ id: 'stem>base', plate: 'stem', to: 'base', from: [0, -0.1, 0], until: [0, 0.1, 0] }] };
    const [s] = weldSolids(geometry);
    expect(s!.kind).toBe('butt');
    const xs = s!.sections[0].map((p) => p[0]);
    expect(Math.min(...xs)).toBeLessThan(-0.005);
    expect(Math.max(...xs)).toBeGreaterThan(0.005);
    expect(s!.sections[0].every((p) => p[2] >= 0.01 - 1e-12)).toBe(true);
  });

  it('crowns a full penetration weld between two plates in line on both faces', () => {
    const next = square('next', [0.2, -0.2, 0], [1, 0, 0], [0, 1, 0], [0.3, 0.4], 0.02);
    const geometry: FeJointGeometry = { plates: [base, next], bolts: [], ends: [], welds: [], butts: [{ id: 'next>base', plate: 'next', to: 'base', from: [0.2, -0.2, 0], until: [0.2, 0.2, 0] }] };
    const [s] = weldSolids(geometry);
    const zs = s!.sections[0].map((p) => p[2]);
    expect(Math.max(...zs)).toBeGreaterThan(0.01);
    expect(Math.min(...zs)).toBeLessThan(-0.01);
  });

  it('closes each solid with a strip per side of its section and both ends', () => {
    const [s] = weldSolids(tee('one'));
    expect(weldFacesOf(s!)).toHaveLength(s!.sections[0].length + 2);
  });

  it('draws nothing for a seam of no length or a plate it does not know', () => {
    const geometry = tee('both');
    geometry.welds.push({ id: 'ghost>base', plate: 'ghost', to: 'base', throat: 0.005, sides: 'both', from: [0, 0, 0], until: [0, 0.1, 0] });
    geometry.welds.push({ id: 'stem>base#2', plate: 'stem', to: 'base', throat: 0.005, sides: 'both', from: [0, 0, 0], until: [0, 0, 0] });
    expect(weldSolids(geometry)).toHaveLength(2);
  });
});
