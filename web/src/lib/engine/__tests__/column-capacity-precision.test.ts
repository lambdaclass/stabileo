import { describe, expect, it } from 'vitest';
import { computeColumnCapacity, computeBiaxialCapacity, prepareColumnCapacity, type BarInstance, type ColumnCapacitySection } from '../station-design-forces';
import { checkBiaxial } from '../codes/argentina/cirsoc201';

function section(b = 0.4, h = 0.4): ColumnCapacitySection {
  const bars = Array.from({ length: 8 }, (_, i): BarInstance => ({
    face: i < 4 ? 'bottom' : 'top', row: 0, index: i, diameter: 20,
    x: 0.045 + (i % 4) * (b - 0.09) / 3, y: i < 4 ? 0.045 : h - 0.045,
  }));
  return { b, h, AsProv_cm2: 8 * 3.14, fc: 25, fy: 420, cover: 0.025, stirrupDia: 8, bars };
}
const s = section();
const uniaxial = (Nu: number, Mu: number) => computeColumnCapacity(s.AsProv_cm2, s.b, s.h, s.fc, s.fy, s.cover, s.stirrupDia, Nu, Mu, s.bars, 'z');
const biaxial = (Nu: number, Muy: number, Muz: number) => computeBiaxialCapacity(s.AsProv_cm2, s.b, s.h, s.fc, s.fy, s.cover, s.stirrupDia, Nu, Muy, Muz, s.bars);

describe('a column\'s capacity ratio is the full-precision quotient of its capacity and demand', () => {
  const Nu = 600;

  it('the load contour\'s utilisation agrees with its moment capacity within the capacity\'s rounding', () => {
    for (const k of [0.3, 0.55, 0.7143, 0.9]) {
      const Muz = 100 * k, Muy = 60 * k;
      const r = biaxial(Nu, Muy, Muz);
      const Mres = Math.hypot(Muy, Muz);
      expect(Math.abs(r.ratio * Mres - r.phiMn)).toBeLessThanOrEqual(0.005 + 1e-9);
      const v = checkBiaxial({ fc: s.fc, fy: s.fy, b: s.b, h: s.h, cover: s.cover, stirrupDia: s.stirrupDia } as never, { Nu, Muy, Mu: Muz } as never, s.AsProv_cm2, { barCount: 8, barDia: 20 });
      expect(Math.abs(v.ratio * v.phiMn - v.Mres)).toBeLessThanOrEqual(0.005 * v.ratio + 1e-9);
    }
  });

  it('the uniaxial capacity ratio agrees with its moment capacity within the capacity\'s rounding', () => {
    for (const Mu of [40, 77.7, 120]) {
      const r = uniaxial(Nu, Mu);
      expect(Math.abs(r.ratio * Mu - r.phiMn)).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it('fails a load contour demand 0.04 % above its capacity, and does not fail one 0.04 % below', () => {
    const direction = biaxial(Nu, 60, 100);
    const capacity = direction.phiMn;
    const over = 1.0004 * capacity / Math.hypot(60, 100), under = 0.9996 * capacity / Math.hypot(60, 100);
    expect(biaxial(Nu, 60 * over, 100 * over).ratio).toBeLessThan(1);
    expect(biaxial(Nu, 60 * over, 100 * over).status).toBe('fail');
    expect(biaxial(Nu, 60 * under, 100 * under).ratio).toBeGreaterThan(1);
    expect(biaxial(Nu, 60 * under, 100 * under).status).not.toBe('fail');
    const prepared = prepareColumnCapacity(s);
    expect(prepared.biaxial(Nu, 60 * over, 100 * over).status).toBe('fail');
  });

  it('fails a uniaxial demand 0.04 % above its capacity, and does not fail one 0.04 % below', () => {
    const capacity = uniaxial(Nu, 100).phiMn;
    expect(uniaxial(Nu, 1.0004 * capacity).status).toBe('fail');
    expect(uniaxial(Nu, 0.9996 * capacity).status).not.toBe('fail');
    expect(prepareColumnCapacity(s).uniaxial(Nu, 1.0004 * capacity, 'z').status).toBe('fail');
  });
});
