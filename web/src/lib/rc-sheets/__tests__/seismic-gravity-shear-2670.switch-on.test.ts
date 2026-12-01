import { describe, expect, it } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { gravityEndShears } from '../../engine/design/seismic/gravity-shear';

const forces = (id: number, vzStart: number, vzEnd: number) => ({ elementForces: [{ elementId: id, vyStart: 0, vyEnd: 0, vzStart, vzEnd }] }) as unknown as AnalysisResults3D;

describe('#2670 the gravity shear a seismic beam\'s capacity shear adds', () => {
  const perCase = new Map([[1, forces(7, 100, -100)], [2, forces(7, 40, -40)], [3, forces(7, 500, -500)], [4, forces(7, 30, -30)]]);
  const types = new Map([[1, 'D'], [2, 'L'], [3, 'E'], [4, 'W']]);

  it('is 1,2D + L from the cases, at both ends, whatever else is solved', () => {
    const vg = gravityEndShears(perCase, (id) => types.get(id), { i: 7, iAtJ: false, j: 7, jAtI: false }, 'Vz');
    expect(vg[0]).toBeCloseTo(1.2 * 100 + 40, 9);
    expect(vg[1]).toBeCloseTo(-(1.2 * 100 + 40), 9);
  });

  it('reads a reversed piece at its other end', () => {
    const vg = gravityEndShears(new Map([[1, forces(7, 100, -60)]]), () => 'D', { i: 7, iAtJ: true, j: 7, jAtI: true }, 'Vz');
    expect(vg).toEqual([1.2 * -60, 1.2 * 100]);
  });
});
