import { describe, expect, it } from 'vitest';
import { freeEndRotations, hermite, memberStations, stationSlopes, STATION_INTERVALS } from '../member-stations';
import { eiOf } from '../../engine/member-deflection';
import type { Displacement3D, ElementForces3D } from '../../engine/types-3d';
import type { Element } from '../../store/model.svelte';

const rest = (nodeId: number, d: Partial<Displacement3D> = {}): Displacement3D => ({ nodeId, ux: 0, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0, ...d }) as Displacement3D;
const beam = (e: Partial<Element> = {}) => ({ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...e }) as Element;
const nodeI = { x: 0, y: 0, z: 0 }, nodeJ = { x: 4, y: 0, z: 0 };
const mid = STATION_INTERVALS / 2;

describe('a member\'s displacement along its length', () => {
  it('bends by its end rotations when there are no forces', () => {
    const s = memberStations(beam(), { nodeI, nodeJ, dispI: rest(1, { ry: 0.01 }), dispJ: rest(2, { ry: -0.01 }), roll: 0 })!;
    expect(s.u[mid * 3 + 2]).toBeCloseTo(-0.01 * 4 / 4, 8);
    expect(s.u[2]).toBeCloseTo(0, 12);
  });

  it('stays straight as a truss and in the quick view', () => {
    const ends = { nodeI, nodeJ, dispI: rest(1, { ry: 0.01 }), dispJ: rest(2, { uz: 0.02 }), roll: 0 };
    for (const s of [memberStations(beam({ type: 'truss' }), ends)!, memberStations(beam(), { ...ends, quick: true })!]) {
      expect(s.straight).toBe(true);
      expect(s.u[mid * 3 + 2]).toBeCloseTo(0.01, 8);
    }
  });

  it('gives a loaded, simply supported span its own deflection, 5qL⁴/384EI', () => {
    const section = { id: 1, name: 'R', a: 0.06, iz: 0.2 * 0.3 ** 3 / 12, iy: 0.2 * 0.3 ** 3 / 12, b: 0.2, h: 0.3 } as never;
    const ei = eiOf({ e: 30000, nu: 0.2 }, section, { shearDeformation: 'none' })!;
    const q = -10, L = 4, turn = (-q * L ** 3) / (24 * ei.EIy);
    const forces = { elementId: 1, length: L, distributedLoadsY: [], pointLoadsY: [], pointLoadsZ: [], distributedLoadsZ: [{ qI: q, qJ: q, a: 0, b: L }] } as unknown as ElementForces3D;
    const s = memberStations(beam(), { nodeI, nodeJ, dispI: rest(1, { ry: turn }), dispJ: rest(2, { ry: -turn }), forces, ei, roll: 0 })!;
    expect(s.u[mid * 3 + 2]! / ((5 * q * L ** 4) / (384 * ei.EIy))).toBeCloseTo(1, 4);
  });

  it('twists evenly between its ends, and follows the held one past a torsion release', () => {
    const turned = { nodeI, nodeJ, dispI: rest(1), dispJ: rest(2, { rx: 0.02 }), roll: 0 };
    expect(memberStations(beam(), turned)!.twist[mid]).toBeCloseTo(0.01, 8);
    const free = memberStations(beam({ releaseI: { my: false, mz: false, t: true } } as Partial<Element>), turned)!;
    expect([...free.twist].every((t) => Math.abs(t - 0.02) < 1e-8)).toBe(true);
  });

  it('turns a released end to where it carries no moment', () => {
    const [rI] = freeEndRotations(0, 9, 0.01, 0.002, 4, true, false);
    const h = 1e-3, w = (x: number) => hermite(x, 0, rI, 0.01, 0.002, 4);
    expect((w(0) - 2 * w(h) + w(2 * h)) / h ** 2).toBeCloseTo(0, 4);
    expect(freeEndRotations(0, 9, 0.02, 9, 4, true, true)).toEqual([0.005, 0.005]);
  });

  it('knows its slope at every station', () => {
    const s = memberStations(beam(), { nodeI, nodeJ, dispI: rest(1, { ry: 0.01 }), dispJ: rest(2, { ry: -0.01 }), roll: 0 })!;
    const slope = stationSlopes(s);
    expect(slope[2]).toBeCloseTo(-0.01, 6);
    expect(slope[mid * 3 + 2]).toBeCloseTo(0, 8);
    expect(slope[STATION_INTERVALS * 3 + 2]).toBeCloseTo(0.01, 6);
  });

  it('is nothing for a member of no length', () => {
    expect(memberStations(beam(), { nodeI, nodeJ: nodeI, dispI: rest(1), dispJ: rest(2), roll: 0 })).toBeNull();
  });
});
