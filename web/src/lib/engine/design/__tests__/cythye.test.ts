import { beforeAll, describe, expect, it } from 'vitest';
import type { CheckRow } from '../../../design-contract';
import { initSolver } from '../../wasm-solver';
import { checkSteelCompression, checkSteelFlexure, checkSteelShear, type SteelDesignParams } from '../../codes/argentina/cirsoc301';
import { cythyeClause, cythyeRows } from '../cythye';
import { withDesignWall } from '../tube-design-wall';

const row = (clause: string, kind: string, ratio: number): CheckRow => ({
  code: 'aisc-360', edition: '2022', clause, title: kind, titleKey: `steelSheet.check.${kind}`, inputs: [], demand: 10, capacity: 20, unit: 'kN', ratio, status: 'ok',
});
const S355 = { spec: 'aisc360-22', Fy: 355, Fu: 510, E: 200000 } as const;
const HE450A: SteelDesignParams = {
  ...S355, shape: 'I', A: 178e-4, Iz: 63720e-8, Iy: 9465e-8, h: 0.44, b: 0.3, tw: 0.0115, tf: 0.021, hw: 0.344, L: 10, Lb: 10,
  Zx: 3216e-6, Sx: 2896e-6, Zy: 965.5e-6, Sy: 631e-6, J: 243.8e-8, Cw: 9465e-8 * 0.419 ** 2 / 4, Cb: 1.14, builtUp: false, loadPosition: 'web',
};
const HE450B: SteelDesignParams = {
  ...S355, shape: 'I', A: 218e-4, Iz: 218e-4 * 0.1914 ** 2, Iy: 218e-4 * 0.0733 ** 2, h: 0.45, b: 0.3, tw: 0.014, tf: 0.026, hw: 0.344, L: 9, Lb: 4.5, Ly: 4.5, Lz: 4.5, builtUp: false,
};

describe('ÇYTHYE 2018 over AISC 360', () => {
  it('numbers the sections as the regulation does', () => {
    expect(['D2', 'E3', 'E4', 'E5', 'E6', 'E7', 'F2', 'F11', 'G2.1(a)', 'G2.2', 'G3', 'G4', 'G5', 'G6', 'H1-1a', 'H1-1b', 'H1.3', 'H2', undefined].map(cythyeClause))
      .toEqual(['7.2', '8.2.1', '8.2.2', '8.3', '8.4', '8.5', '9.2', '9.11', '10.2.1(a)', '10.2.2', '10.5', '10.3', '10.4', '10.6', '11.1.1 (11.1a)', '11.1.1 (11.1b)', '11.1.3', '11.2', '']);
  });

  it('bounds the slenderness at 200 in compression (8.1.1) and 300 in tension (7.1.1), and keeps every AISC ratio', () => {
    const slender = { ...HE450A, L: 20 }, iy = Math.sqrt(slender.Iy / slender.A);
    const rows = cythyeRows([row('D2', 'tension', 0.1), row('E7', 'compression', 0.4), row('F5', 'flexureStrong', 0.2)], { inputs: [slender] });
    expect(rows.map((r) => [r.code, r.edition, r.clause, r.status])).toEqual([
      ['cythye', '2018', '7.2', 'ok'], ['cythye', '2018', '7.1.1', 'ok'], ['cythye', '2018', '8.5', 'ok'], ['cythye', '2018', '8.1.1', 'fail'], ['cythye', '2018', '9.5', 'ok'],
    ]);
    expect(rows.map((r) => r.ratio)).toEqual([0.1, 20 / iy / 300, 0.4, 20 / iy / 200, 0.2]);
    expect(rows[2]!.derivationMessages).toEqual([{ key: 'steelSheet.cythye.basis', params: { clause: '8.5', aisc: 'E7' } }]);
  });

  it('asks no slenderness of a rod', () => {
    expect(cythyeRows([row('D2', 'tension', 0.1)], { inputs: [{ ...HE450A, shape: 'rod', L: 40 }] })).toHaveLength(1);
  });
});

describe("the worked examples of the ministry's guide", () => {
  beforeAll(async () => { await initSolver(); });

  it('8.1: HE 450 B of 9 m held at mid-height about its weak axis, 5245 kN', () => {
    expect(checkSteelCompression(HE450B, 4860).phiPn / 5245.41).toBeCloseTo(1, 2);
  });

  it('9.3: HE 450 A over 10 m unbraced, elastic lateral-torsional buckling, 724 kN·m', () => {
    expect(checkSteelFlexure(HE450A, 800, 'strong').phiMn / 724.35).toBeCloseTo(1, 1.9);
  });

  it('9.7: HE 450 A about its weak axis, 308 kN·m', () => {
    expect(checkSteelFlexure({ ...HE450A, L: 3, Lb: 3 }, 279, 'weak').phiMn).toBeCloseTo(308.48, 1);
  });

  it('10.1: a rolled web in shear at φ = 1, 1078 kN', () => {
    expect(checkSteelShear(HE450A, 1200).phiVn).toBeCloseTo(1077.78, 1);
  });

  it('10.4: a welded girder with a slender web and no stiffeners, 0.6 × 355 × 1650 × 10 × 0.377 (the guide writes 1352 for these 1325 kN)', () => {
    const girder: SteelDesignParams = { ...S355, shape: 'I', builtUp: true, A: 510e-4, Iz: 2.65e-2, Iy: 1.43e-3, h: 1.65, b: 0.7, tw: 0.01, tf: 0.025, L: 6, Lb: 6 };
    expect(checkSteelShear(girder, 1000).phiVn / (0.9 * 1324.97)).toBeCloseTo(1, 2);
  });

  it('10.7: a welded tube 168.3×10 in shear, on 0.93 of its wall (5.4.2)', () => {
    const tube: SteelDesignParams = { ...S355, Fy: 235, Fu: 360, shape: 'CHS', A: 4970e-6, Iz: 1564e-8, Iy: 1564e-8, h: 0.1683, b: 0.1683, tw: 0.01, tf: 0.01, L: 3, Lb: 3 };
    expect(checkSteelShear(withDesignWall(tube, 'cythye-2018', 'CFCHS'), 168).phiVn / (0.9 * 0.6 * 235 * 4645.5 / 2 / 1000)).toBeCloseTo(1, 1.9);
  });
});

describe('the design wall of a tube (5.4.2)', () => {
  const tube: SteelDesignParams = { ...S355, shape: 'RHS', A: 50e-4, Iz: 1e-5, Iy: 1e-5, h: 0.2, b: 0.1, tw: 0.01, tf: 0.01, L: 3, Lb: 3, tensionConnection: { resolved: { Ae: 40e-4, steps: [] } } as never };

  it('goes with the area, the inertias and the net area, and keeps the radius of gyration', () => {
    const p = withDesignWall(tube, 'cythye-2018', 'CFRHS');
    expect(p.tw).toBeCloseTo(0.0093, 12);
    expect(p.A).toBeCloseTo(46.5e-4, 12);
    expect(p.Iy / p.A).toBeCloseTo(tube.Iy / tube.A, 12);
    expect((p.tensionConnection as { resolved: { Ae: number } }).resolved.Ae).toBeCloseTo(37.2e-4, 12);
    expect(p.h).toBe(tube.h);
  });

  it('is the whole wall for hot-finished tubes, for AISC tables and for what is not a tube', () => {
    expect(withDesignWall(tube, 'cythye-2018', 'HFRHS')).toBe(tube);
    expect(withDesignWall(tube, 'cythye-2018', 'AISCHSS')).toBe(tube);
    expect(withDesignWall({ ...tube, shape: 'box' }, 'cythye-2018', undefined).A).toBe(tube.A);
    expect(withDesignWall(tube, 'cythye-2018', undefined).A).toBeLessThan(tube.A);
  });
});
