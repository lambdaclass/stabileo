import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../engine/loads/load-plan';
import { FLOOR, frame, planInput, SEISMIC_ON } from './family-plan-helpers';

/** Both lines of beams each way, 6 m long and 3 m wide. */
const AREA = 72;
const INPUTS: Record<string, Record<string, unknown>> = {
  chile: { 'nch433-seismic': { nchZone: 2, site: 'C' } },
  peru: { 'e030-seismic': { zone: 2, soil: 'S2' } },
  mexico: { 'ntc23-seismic': { zone: 'B', c: 0.45, k: 0.8, q: 3 } },
};
const weight = (family: string, slopeDeg: number, storeys = 1, extra: object = {}) => {
  const p = buildLoadPlan(planInput(family as never, {
    occupancyKey: FLOOR[family as never], model: frame(storeys, 6, 3), roof: { use: 'maintenance', dead: 1, slopeDeg }, seismic: SEISMIC_ON(false), codeInputs: INPUTS[family], ...extra,
  }));
  expect(p.blockedKeys.map((m) => m.key)).toEqual([]);
  return p.factors.seismicWeight!.value;
};

describe('the live load of a roof under maintenance weighs in the earthquake where the code says so', () => {
  it.each([
    ['chile', 'NCh 433 5.5.1, 25 % of NCh 1537 8.2', 0, (Math.atan(0.2) * 180) / Math.PI, 0.25 * (1 - (1 - 0.0233 * 20))],
    ['peru', 'E.030 Artículo 31, 25 % of E.020 7.1', 0, 13, 0.25 * 0.5],
    ['mexico', 'NTC-Criterios Tabla 6.1.1, Wa of a flat and of a sloping roof', 0, 11, 0.7 - 0.2],
  ] as const)('%s: %s', (family, _clause, flat, sloping, expected) => {
    expect((weight(family, flat) - weight(family, sloping)) / AREA).toBeCloseTo(expected, 2);
  });
  it('the roof live load weighs by its area, whatever the dead load', () => {
    const at = (dead: number) => weight('chile', 0, 1, { roof: { use: 'maintenance', dead, slopeDeg: 0 } });
    expect((at(3) - at(1)) / AREA).toBeCloseTo(2, 9);
    expect((at(3) - weight('chile', 0, 1, { roof: { use: 'maintenance', dead: 3, slopeDeg: (Math.atan(0.2) * 180) / Math.PI } })) / AREA).toBeCloseTo(0.25 * 0.466, 6);
  });
  it('NCh 433: partitions weigh once and whole, on the floors and not on the roof', () => {
    const partition = (storeys: number) => weight('chile', 0, storeys, { partitionLive: 1 }) - weight('chile', 0, storeys);
    expect(partition(1)).toBeCloseTo(0, 9);
    expect(partition(3) / AREA).toBeCloseTo(2, 9);
  });
});
