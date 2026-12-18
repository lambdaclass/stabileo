/**
 * NSR-10 Título A against a published worked example: Bentley's STAAD.Pro verification model
 * "NSR-10 Static Seismic Short Structure" (STAAD.Pro Help, section V), a two-storey steel moment
 * frame in Florencia on soil B, use group II, 150 kN a floor at 3 and 6 m. Its hand calculation
 * and STAAD agree on Ta = 0.302 s, TC = 0.36 s, Sa = 0.55, Vs = 165 kN and 55 / 110 kN a floor;
 * the example stops at Vs = Fs and does not divide by R.
 */
import { describe, expect, it } from 'vitest';
import { PERIOD, distributionK, nsrSpectrum, sa, storeyForces } from '../nsr-spectrum';
import { municipality } from '../nsr-municipios';

describe('STAAD.Pro verification model, NSR-10 static seismic, short structure', () => {
  const florencia = municipality('18001')!;
  const spec = nsrSpectrum(florencia.aa, florencia.av, 'B', 'II');
  const { ct, alpha } = PERIOD.steelFrame;
  const ta = ct * 6 ** alpha;

  it('Florencia: Aa = 0.20 and Av = 0.15 from Apéndice A-4; Fa = Fv = 1.0 on soil B; I = 1.1', () => {
    expect([florencia.aa, florencia.av]).toEqual([0.2, 0.15]);
    expect([spec.fa, spec.fv, spec.i]).toEqual([1, 1, 1.1]);
  });

  it('Ta = 0.072 · 6^0.8 = 0.302 s, inside the plateau up to TC = 0.36 s', () => {
    expect(ta).toBeCloseTo(0.302, 3);
    expect(spec.tc).toBeCloseTo(0.36, 12);
    expect(ta).toBeLessThan(spec.tc);
  });

  it('Sa = 2.5 Aa Fa I = 0.55 and Vs = Sa W = 165 kN', () => {
    expect(sa(spec, ta)).toBeCloseTo(0.55, 12);
    expect(sa(spec, ta) * 300).toBeCloseTo(165, 9);
  });

  it('k = 1 and the floors take 55 and 110 kN', () => {
    expect(distributionK(ta)).toBe(1);
    const f = storeyForces([{ h: 3, w: 150 }, { h: 6, w: 150 }], sa(spec, ta) * 300, distributionK(ta));
    expect(f[0]).toBeCloseTo(55, 9);
    expect(f[1]).toBeCloseTo(110, 9);
  });
});
