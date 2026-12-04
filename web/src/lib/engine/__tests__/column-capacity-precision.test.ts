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
const checked = (Nu: number, Muy: number, Muz: number) => checkBiaxial(
  { fc: s.fc, fy: s.fy, b: s.b, h: s.h, cover: s.cover, stirrupDia: s.stirrupDia } as never,
  { Nu, Muy, Mu: Muz } as never, s.AsProv_cm2, { barCount: 8, barDia: 20 });
const Nu = 600;

describe('a column\'s capacity ratio is the full-precision quotient of its capacity and demand', () => {
  it.fails('known wrong result: #2670 the load contour\'s utilisation agrees with its moment capacity within the capacity\'s rounding', () => {
    for (const k of [0.3, 0.55, 0.7143, 0.9]) {
      const Muz = 100 * k, Muy = 60 * k;
      const r = biaxial(Nu, Muy, Muz);
      expect(Math.abs(r.ratio * Math.hypot(Muy, Muz) - r.phiMn)).toBeLessThanOrEqual(0.005 + 1e-9);
      const v = checked(Nu, Muy, Muz);
      expect(Math.abs(v.ratio * v.phiMn - v.Mres)).toBeLessThanOrEqual(0.005 * v.ratio + 1e-9);
    }
  });

  it.fails('known wrong result: #2670 the uniaxial capacity ratio agrees with its moment capacity within the capacity\'s rounding', () => {
    for (const Mu of [40, 77.7, 120]) {
      const r = uniaxial(Nu, Mu);
      expect(Math.abs(r.ratio * Mu - r.phiMn)).toBeLessThanOrEqual(0.005 + 1e-9);
      const p = prepareColumnCapacity(s).uniaxial(Nu, Mu, 'z');
      expect(Math.abs(p.ratio * Mu - p.phiMn)).toBeLessThanOrEqual(0.005 + 1e-9);
    }
  });

  it.fails('known wrong result: #2670 computeBiaxialCapacity fails a load contour demand 0.04 % above its capacity', () => {
    const over = 1.0004 * biaxial(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    const r = biaxial(Nu, 60 * over, 100 * over);
    expect(r.ratio).toBeLessThan(1);
    expect(r.status).toBe('fail');
  });

  it.fails('known wrong result: #2670 prepareColumnCapacity.biaxial fails a load contour demand 0.04 % above its capacity', () => {
    const prepared = prepareColumnCapacity(s);
    const over = 1.0004 * prepared.biaxial(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    expect(prepared.biaxial(Nu, 60 * over, 100 * over).status).toBe('fail');
  });

  it.fails('known wrong result: #2670 checkBiaxial fails a load contour demand 0.04 % above its capacity', () => {
    const over = 1.0004 * checked(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    const v = checked(Nu, 60 * over, 100 * over);
    expect(v.ratio).toBeGreaterThan(1);
    expect(v.status).toBe('fail');
  });

  it.fails('known wrong result: #2670 computeColumnCapacity fails a uniaxial demand 0.04 % above its capacity', () => {
    const r = uniaxial(Nu, 1.0004 * uniaxial(Nu, 100).phiMn);
    expect(r.ratio).toBeLessThan(1);
    expect(r.status).toBe('fail');
  });

  it.fails('known wrong result: #2670 prepareColumnCapacity.uniaxial fails a uniaxial demand 0.04 % above its capacity', () => {
    const prepared = prepareColumnCapacity(s);
    expect(prepared.uniaxial(Nu, 1.0004 * prepared.uniaxial(Nu, 100, 'z').phiMn, 'z').status).toBe('fail');
  });

  it.fails('known wrong result: #2670 computeColumnCapacity fails an axial demand 0.04 % above the axial cap', () => {
    const cap = uniaxial(1e6, 0).phiPn;
    const r = uniaxial(1.0004 * cap, 0);
    expect(r.ratio).toBeLessThan(1);
    expect(Math.abs(r.ratio * 1.0004 * cap - r.phiPn)).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(r.status).toBe('fail');
  });

  it.fails('known wrong result: #2670 a demand 0.04 % below the capacity has a capacity ratio above 1', () => {
    const under = 0.9996 * biaxial(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    expect(biaxial(Nu, 60 * under, 100 * under).ratio).toBeGreaterThan(1);
    expect(uniaxial(Nu, 0.9996 * uniaxial(Nu, 100).phiMn).ratio).toBeGreaterThan(1);
  });

  it('does not fail demands 0.04 % below the capacity through any entry point', () => {
    const contour = biaxial(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    const under = 0.9996 * contour;
    expect(biaxial(Nu, 60 * under, 100 * under).status).not.toBe('fail');
    expect(prepareColumnCapacity(s).biaxial(Nu, 60 * under, 100 * under).status).not.toBe('fail');
    const checkedUnder = 0.9996 * checked(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    expect(checked(Nu, 60 * checkedUnder, 100 * checkedUnder).status).not.toBe('fail');
    const moment = uniaxial(Nu, 100).phiMn;
    expect(uniaxial(Nu, 0.9996 * moment).status).not.toBe('fail');
    expect(prepareColumnCapacity(s).uniaxial(Nu, 0.9996 * moment, 'z').status).not.toBe('fail');
    const axial = uniaxial(1e6, 0).phiPn;
    expect(uniaxial(0.9996 * axial, 0).status).not.toBe('fail');
  });

  it('a column well inside its capacity is ok, and one well beyond it fails', () => {
    expect(uniaxial(Nu, 0.5 * uniaxial(Nu, 100).phiMn).status).toBe('ok');
    expect(uniaxial(Nu, 1.1 * uniaxial(Nu, 100).phiMn).status).toBe('fail');
    const contour = biaxial(Nu, 60, 100).phiMn / Math.hypot(60, 100);
    expect(biaxial(Nu, 30 * contour, 50 * contour).status).toBe('ok');
    expect(biaxial(Nu, 66 * contour, 110 * contour).status).toBe('fail');
  });
});
