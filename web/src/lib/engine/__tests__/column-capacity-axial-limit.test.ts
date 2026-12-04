import { describe, expect, it } from 'vitest';
import { computeColumnCapacity, computeBiaxialCapacity, prepareColumnCapacity, type BarInstance, type ColumnCapacitySection } from '../station-design-forces';
import { checkBiaxial } from '../codes/argentina/cirsoc201';
import { REBAR_DB } from '../codes/argentina/cirsoc201-rebar';

const b = 0.4, h = 0.4, dia = 20;
const barArea = REBAR_DB.find(r => r.diameter === dia)!.area;
const bars = Array.from({ length: 8 }, (_, i): BarInstance => ({
  face: i < 4 ? 'bottom' : 'top', row: 0, index: i, diameter: dia,
  x: 0.045 + (i % 4) * (b - 0.09) / 3, y: i < 4 ? 0.045 : h - 0.045,
}));
const s: ColumnCapacitySection = { b, h, AsProv_cm2: 8 * barArea, fc: 25, fy: 420, cover: 0.025, stirrupDia: 8, bars };
const uniaxial = (Nu: number, Mu: number, axis: 'z' | 'y' = 'z') =>
  computeColumnCapacity(s.AsProv_cm2, b, h, s.fc, s.fy, s.cover, s.stirrupDia, Nu, Mu, bars, axis);
const prepared = (Nu: number, Mu: number, axis: 'z' | 'y' = 'z') => prepareColumnCapacity(s).uniaxial(Nu, Mu, axis);
const biaxial = (Nu: number, Muy: number, Muz: number) =>
  computeBiaxialCapacity(s.AsProv_cm2, b, h, s.fc, s.fy, s.cover, s.stirrupDia, Nu, Muy, Muz, bars);
const preparedBiaxial = (Nu: number, Muy: number, Muz: number) => prepareColumnCapacity(s).biaxial(Nu, Muy, Muz);
const checked = (Nu: number, Muy: number, Muz: number) => checkBiaxial(
  { fc: s.fc, fy: s.fy, b, h, cover: s.cover, stirrupDia: s.stirrupDia } as never,
  { Nu, Muy, Mu: Muz } as never, s.AsProv_cm2, { barCount: 8, barDia: dia });

const tensionLimit = -0.9 * s.fy * 1e3 * 8 * barArea * 1e-4;
const axialCap = () => 1e6 * uniaxial(1e6, 0).ratio;
const entryPoints = [
  ['computeColumnCapacity z', (Nu: number, Mu: number) => uniaxial(Nu, Mu, 'z')],
  ['computeColumnCapacity y', (Nu: number, Mu: number) => uniaxial(Nu, Mu, 'y')],
  ['prepareColumnCapacity.uniaxial z', (Nu: number, Mu: number) => prepared(Nu, Mu, 'z')],
  ['prepareColumnCapacity.uniaxial y', (Nu: number, Mu: number) => prepared(Nu, Mu, 'y')],
] as const;
const contourEntryPoints = [
  ['computeBiaxialCapacity', biaxial],
  ['prepareColumnCapacity.biaxial', preparedBiaxial],
] as const;

describe('a column at an axial limit has its moment checked', () => {
  for (const [name, check] of entryPoints) {
    it.fails(`known wrong result: #2731 ${name} fails a moment of 0.009 kN·m at the tensile limit`, () => {
      expect(check(tensionLimit, 0).status).not.toBe('fail');
      const r = check(tensionLimit, 0.009);
      expect(r.ratio).toBeLessThan(1);
      expect(r.status).toBe('fail');
    });

    it.fails(`known wrong result: #2731 ${name} fails an axial force 0.05 kN above φPn,max with a moment`, () => {
      const r = check(axialCap() + 0.05, 0.5);
      expect(r.ratio).toBeLessThan(1);
      expect(r.status).toBe('fail');
    });
  }

});

describe('a column around its axial limits keeps its answer', () => {
  for (const [name, check] of entryPoints) {
    it(`${name}: zero moment is the axial check at both limits`, () => {
      const cap = axialCap();
      expect(check(tensionLimit, 0).ratio).toBeCloseTo(1, 9);
      expect(check(cap, 0).ratio).toBeCloseTo(1, 9);
      expect(check(0.9 * cap, 0).ratio).toBeCloseTo(1 / 0.9, 9);
      expect(check(0.5 * tensionLimit, 0).ratio).toBeCloseTo(2, 9);
    });

    it(`${name}: a tiny moment well inside the axial limits passes, and never above the axial ratio`, () => {
      const cap = axialCap();
      for (const Mu of [1e-12, 0.009]) {
        for (const Nu of [0.9 * cap, 600, 0.5 * tensionLimit]) {
          const r = check(Nu, Mu);
          expect(r.status).not.toBe('fail');
          expect(r.ratio).toBeLessThanOrEqual(check(Nu, 0).ratio);
        }
        expect(check(cap * (1 - 1e-12), Mu).ratio).toBeLessThanOrEqual(1 + 1e-9);
      }
    });

    it(`${name}: a moment just inside the plateau at φPn,max passes, and beyond the tensile limit fails`, () => {
      const cap = axialCap();
      expect(check(cap * (1 - 1e-12), 0.5).status).not.toBe('fail');
      expect(check(tensionLimit - 0.05, 0).status).toBe('fail');
      expect(check(tensionLimit - 0.05, 0.5).status).toBe('fail');
      expect(check(cap + 0.05, 0).status).toBe('fail');
    });
  }

  for (const [name, check] of contourEntryPoints) {
    it(`${name}: a tiny moment fails at the tensile limit and passes well inside it`, () => {
      expect(check(tensionLimit, 0, 0).ratio).toBeLessThanOrEqual(1);
      expect(check(0.5 * tensionLimit, 0, 0).ratio).toBeCloseTo(2, 3);
      for (const [Muy, Muz] of [[3e-10, 4e-10], [0.006, 0.008]]) {
        expect(check(tensionLimit, Muy, Muz).status).toBe('fail');
        for (const Nu of [600, 0.5 * tensionLimit]) expect(check(Nu, Muy, Muz).status).not.toBe('fail');
      }
    });
  }

  it('checkBiaxial: a tiny moment fails at the tensile limit and passes well inside it', () => {
    expect(checked(tensionLimit, 3e-10, 4e-10).status).toBe('fail');
    expect(checked(600, 3e-10, 4e-10).status).not.toBe('fail');
    expect(checked(0.5 * tensionLimit, 3e-10, 4e-10).status).not.toBe('fail');
  });
});
