import { describe, expect, it } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { gravityEndShears, seismicGravityFactors, type GravityFactors } from '../../engine/design/seismic/gravity-shear';

const forces = (id: number, vzStart: number, vzEnd: number) => ({ elementForces: [{ elementId: id, vyStart: 0, vyEnd: 0, vzStart, vzEnd }] }) as unknown as AnalysisResults3D;

describe('#2670 the gravity shear a seismic beam\'s capacity shear adds', () => {
  const perCase = new Map([[1, forces(7, 100, -100)], [2, forces(7, 40, -40)], [3, forces(7, 500, -500)], [4, forces(7, 30, -30)]]);
  const types = new Map([[1, 'D'], [2, 'L'], [3, 'E'], [4, 'W']]);
  const base: GravityFactors = { D: 1.2, L: 1.0, S: 0.2 };

  it('is 1,2D + L from the cases, at both ends, whatever else is solved', () => {
    const vg = gravityEndShears(perCase, (id) => types.get(id), { i: 7, iAtJ: false, j: 7, jAtI: false }, 'Vz', base);
    expect(vg[0]).toBeCloseTo(1.2 * 100 + 40, 9);
    expect(vg[1]).toBeCloseTo(-(1.2 * 100 + 40), 9);
  });

  it('reads a reversed piece at its other end', () => {
    const vg = gravityEndShears(new Map([[1, forces(7, 100, -60)]]), () => 'D', { i: 7, iAtJ: true, j: 7, jAtI: true }, 'Vz', base);
    expect(vg).toEqual([1.2 * -60, 1.2 * 100]);
  });

  it('adds the snow of INPRES-CIRSOC 103 Parte II §1.3.1, 1,20 D + f1 L + f2 S', () => {
    const withSnow = new Map([...perCase, [5, forces(7, 50, -50)]]);
    const snowTypes = new Map([...types, [5, 'S']]);
    const vg = gravityEndShears(withSnow, (id) => snowTypes.get(id), { i: 7, iAtJ: false, j: 7, jAtI: false }, 'Vz', { D: 1.2, L: 1.0, S: 0.7 });
    expect(vg[0]).toBeCloseTo(1.2 * 100 + 40 + 0.7 * 50, 9);
    expect(vg[1]).toBeCloseTo(-(1.2 * 100 + 40 + 0.7 * 50), 9);
  });

  describe('the factors, from INPRES-CIRSOC 103 Parte II §1.3.1', () => {
    const cases = [{ id: 1, type: 'D' }, { id: 2, type: 'L' }, { id: 3, type: 'E' }, { id: 5, type: 'S' }];

    it('take f2 = 0,20 with no seismic combination', () => {
      expect(seismicGravityFactors(cases, [])).toEqual({ D: 1.2, L: 1.0, S: 0.2 });
    });

    it('take the project seismic combination\'s larger snow factor', () => {
      const comb = [{ factors: [{ caseId: 1, factor: 1.2 }, { caseId: 3, factor: 1 }, { caseId: 5, factor: 0.7 }] }];
      expect(seismicGravityFactors(cases, comb)).toEqual({ D: 1.2, L: 1.0, S: 0.7 });
    });

    it('ignore the snow factor of a combination without the earthquake', () => {
      const comb = [{ factors: [{ caseId: 1, factor: 1.2 }, { caseId: 5, factor: 1.6 }] }];
      expect(seismicGravityFactors(cases, comb).S).toBe(0.2);
    });

    it('never fall below 0,20', () => {
      const comb = [{ factors: [{ caseId: 1, factor: 1.2 }, { caseId: 3, factor: 1 }, { caseId: 5, factor: 0.1 }] }];
      expect(seismicGravityFactors(cases, comb).S).toBe(0.2);
    });
  });
});
