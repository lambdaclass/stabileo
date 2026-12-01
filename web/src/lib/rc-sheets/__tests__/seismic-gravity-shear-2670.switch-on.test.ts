import { describe, expect, it } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { gravityEndShears } from '../../engine/design/seismic/gravity-shear';

const issue2670 = process.env.RUN_KNOWN_WRONG === '2670' ? it : it.skip;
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

  issue2670('known wrong result: #2670 adds the snow of INPRES-CIRSOC 103 Parte II §1.3.1, 1,20 D + f1 L + f2 S', () => {
    const withSnow = new Map([...perCase, [5, forces(7, 50, -50)]]);
    const snowTypes = new Map([...types, [5, 'S']]);
    const vg = gravityEndShears(withSnow, (id) => snowTypes.get(id), { i: 7, iAtJ: false, j: 7, jAtI: false }, 'Vz', { D: 1.2, L: 1.0, S: 0.7 } as never);
    expect(vg[0]).toBeCloseTo(1.2 * 100 + 40 + 0.7 * 50, 9);
    expect(vg[1]).toBeCloseTo(-(1.2 * 100 + 40 + 0.7 * 50), 9);
  });
});
