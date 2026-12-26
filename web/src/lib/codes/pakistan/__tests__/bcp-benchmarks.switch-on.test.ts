/**
 * Kunwar et al., Discover Civil Engineering (2024), open access: a four-storey special concrete frame on Site Class D
 * with SS = 1.8 and S1 = 0.55 under BCP 2021, recomputed to its printed digits.
 */
import { describe, expect, it } from 'vitest';
import { buildLoadPlan } from '../../../engine/loads/load-plan';
import { frame, planInput, SEISMIC_ON } from '../../__tests__/family-plan-helpers';
import { pkSpectrum } from '../bcp-spectrum';

describe('Kunwar et al. 2024: four storeys of 2.975 m, SS 1.8, S1 0.55, Site Class D, R = 8', () => {
  it('Fa = 1.0, Fv = 1.75, SMS = 1.8, SM1 = 0.9625, SDS = 1.2, SD1 = 0.642, Ts = 0.535 s', () => {
    const sp = pkSpectrum('D', 1.8, 0.55, false);
    if (sp === 'siteResponse') throw new Error('site response');
    expect([sp.fa, sp.fv]).toEqual([1, 1.75]);
    expect(sp.sms).toBeCloseTo(1.8, 12);
    expect(sp.sm1).toBeCloseTo(0.9625, 12);
    expect(sp.sds).toBeCloseTo(1.2, 12);
    expect(sp.sd1).toBeCloseTo(0.642, 3);
    expect(sp.ts).toBeCloseTo(0.535, 3);
  });
  it('Cs = SDS Ie/R = 0.15, Section 11.4.8 exception 2 keeping it on Site Class D below 1.5 Ts', () => {
    const p = buildLoadPlan(planInput('pakistan', {
      model: frame(4, 10.29, 2.975), seismic: SEISMIC_ON(false),
      codeInputs: { 'bcp2021-seismic': { ss: 1.8, s1: 0.55, siteClass: 'D', systemKey: 'concreteSMF', periodKey: 'concreteMRF', tl: 6 } },
    }));
    expect(p.blockedKeys).toEqual([]);
    expect(p.factors.baseShear!.value / p.factors.seismicWeight!.value).toBeCloseTo(0.15, 12);
    expect(p.derivation.map((m) => m.key)).toContain('loads.pk.seismic.derivation.dRule');
  });
});
