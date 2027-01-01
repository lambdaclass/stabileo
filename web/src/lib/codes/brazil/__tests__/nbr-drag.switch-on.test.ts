/** NBR 6123:2023 Figura 4 and 6.1.4 through the wind plan. */
import { describe, expect, it } from 'vitest';
import { buildLoadPlan, type LoadPlanInput } from '../../../engine/loads/load-plan';
import { frame, planInput } from '../../__tests__/family-plan-helpers';
import { dragCoefficient } from '../nbr-drag';

const windOn = { enabled: true, basicSpeed: 40, exposure: 'B', enclosure: 'enclosed', siteAltitudeM: 0, kzt: 1, kztSurveyed: false, roofSlopeDeg: 0, rigid: true, directions: { x: true, y: true } } as LoadPlanInput['wind'];

describe('Figura 4, the drag coefficient of a rectangular building', () => {
  it.each([[1.1, 0.9, 1], [1.4, 1, 4.75], [1.2, 1, 1.5], [1.6, 3, 6], [2, 1.5, 24.3], [0.8, 0.4, 1.23], [1, 0.6, 1.72]])(
    'Ca = %s on its curve at ℓ1/ℓ2 = %s, h/ℓ1 = %s', (ca, plan, slender) => {
      expect(Math.abs(dragCoefficient(slender * 10, 10, 10 / plan)! - ca)).toBeLessThanOrEqual(0.05);
    });

  it('grows with the height, and stops where the chart does', () => {
    for (const plan of [0.25, 0.5, 1, 2, 4]) {
      let last = 0;
      for (let s = 0.5; s <= 40; s *= 1.1) {
        const ca = dragCoefficient(s, 1, 1 / plan)!;
        expect(ca).toBeGreaterThanOrEqual(last - 1e-9);
        last = ca;
      }
    }
    expect([dragCoefficient(4, 10, 10), dragCoefficient(500, 10, 10), dragCoefficient(20, 10, 45), dragCoefficient(20, 45, 10), dragCoefficient(20, 0, 10)]).toEqual([null, null, null, null, null]);
  });
});

describe('6.1.4, the torsion of the wind', () => {
  const plan = (torsion?: string) => buildLoadPlan(planInput('brazil', { model: frame(6, 6, 3), wind: windOn, codeInputs: { 'nbr6123-wind': { v0: 40, category: 'IV', ...(torsion ? { torsion } : {}) } } }));
  const resultant = (p: ReturnType<typeof plan>, index: number) => {
    const nodes = frame(6, 6, 3).nodes as unknown as Map<number, { x: number; y: number }>;
    const xs = [...nodes.values()].map((n) => n.x), ys = [...nodes.values()].map((n) => n.y);
    const cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2;
    return p.nodal.filter((n) => n.caseType === 'W' && n.caseIndex === index).reduce((s, n) => {
      const at = nodes.get(n.nodeId)!;
      return { fx: s.fx + n.fx, fy: s.fy + n.fy, mz: s.mz + (n.mz ?? 0) + (at.x - cx) * n.fy - (at.y - cy) * n.fx };
    }, { fx: 0, fy: 0, mz: 0 });
  };

  it.each([['isolated', 0.075], ['neighbours', 0.15]] as const)('%s: the same force at ±%s of the face', (torsion, e) => {
    const p = plan(torsion);
    expect(p.blockedKeys).toEqual([]);
    expect(p.cases.filter((c) => c.type === 'W')).toHaveLength(12);
    const [centred, plus, minus] = p.cases.flatMap((c, i) => (c.type === 'W' ? [i] : [])).slice(0, 3).map((i) => resultant(p, i));
    expect(centred!.fx).toBeGreaterThan(0);
    expect(centred!.mz).toBeCloseTo(0, 6);
    for (const [r, sign] of [[plus!, 1], [minus!, -1]] as const) {
      expect(r.fx).toBeCloseTo(centred!.fx, 6);
      expect(r.mz).toBeCloseTo(sign * e * 6 * centred!.fx, 6);
    }
  });

  it('is on unless it is turned off, and turned off it is reported', () => {
    expect(plan().cases.filter((c) => c.type === 'W')).toHaveLength(12);
    const off = plan('none');
    expect(off.cases.filter((c) => c.type === 'W')).toHaveLength(4);
    expect(off.unsupportedKeys.map((m) => m.key)).toContain('loads.nbr.wind.note.eccentricity');
    expect(plan('sideways').blockedKeys.length).toBeGreaterThan(0);
  });

  it('a slender building takes the drag coefficient, larger than its walls add up to', () => {
    const drag = plan('none').derivation.find((m) => m.key === 'loads.nbr.wind.derivation.drag');
    expect(drag?.params).toMatchObject({ ratio: 3, plan: 1, ca: 1.32 });
  });
});
