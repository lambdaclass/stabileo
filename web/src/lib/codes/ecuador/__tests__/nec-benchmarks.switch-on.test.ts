/**
 * External worked examples that reproduce NEC-SE-DS's static method, the evidence that marks the
 * NEC-15 seismic option validated (`roles.ts`). Both are Quito, zone V, soil D.
 */
import { describe, expect, it } from 'vitest';
import { distributionK, necSpectrum, sa, storeyForces } from '../nec-spectrum';

describe('Andrade and Carrillo, EPN thesis CD-8968, five-storey frame, I = 1.5, R = 8', () => {
  const s = necSpectrum('V', 'sierra', 'D');

  it('the spectrum of its Figura 2.10: To 0.127 s, Tc 0.698 s, TL 2.86 s', () => {
    expect(0.1 * s.fs * s.fd / s.fa).toBeCloseTo(0.127, 3);
    expect(s.tc).toBeCloseTo(0.698, 3);
    expect(s.tl).toBeCloseTo(2.86, 2);
  });

  it('V = I Sa / R W = 0.223 W at T = 0.629 s', () => {
    expect((1.5 * sa(s, 0.629)) / 8).toBeCloseTo(0.223, 3);
  });

  it('its storey forces, 199.06 to 52.89 t, from V = 704.48 t and k at T = 0.629 s, within the 0.1 % of its h^k rounded to two decimals', () => {
    const levels = [[3, 726.832], [6, 663.732], [9, 649.582], [12, 625.712], [15, 493.232]].map(([h, w]) => ({ h: h!, w: w! }));
    const f = storeyForces(levels, 704.48, distributionK(0.629));
    [52.89, 101.09, 152.22, 199.22, 199.06].forEach((x, i) => expect(Math.abs(f[i]! - x) / x).toBeLessThan(1e-3));
  });
});

describe('UIDE thesis T-UIDE-1107, dwellings and a flat building, I = 1.0', () => {
  it('Sa = 1.190 on the plateau, V = 0.2381 W with R = 5 and 0.1488 W with R = 8', () => {
    const s = necSpectrum('V', 'sierra', 'D');
    for (const t of [0.253, 0.364, 0.486]) expect(sa(s, t)).toBeCloseTo(1.19, 3);
    expect(sa(s, 0.364) / 5).toBeCloseTo(0.2381, 4);
    expect(sa(s, 0.486) / 8).toBeCloseTo(0.1488, 4);
  });
});
