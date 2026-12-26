/**
 * Independent worked examples of BNBC 2020, recomputed to their printed digits: the equivalent static analysis of a
 * 15-storey Dhaka building (AUST CE 412 lab manual, Fall 2022, pp. 37–40), an 8-storey Chattogram frame (Rana,
 * Bhuiyan and Alam, ICCESD 2026, paper 1413, Table 2 and Fig. 4), a three-storey Dhaka building (East West
 * University CE 410 project, 2026), and the Method 2 wall pressures of a 5-storey Dhaka building (AUST, pp. 50–54).
 */
import { describe, expect, it } from 'vitest';
import { designAcceleration, distributionK, normalizedSpectrum, period, seismicDesignCategory, storeyForces, systemRefusal, findSystem } from '../bnbc-spectrum';
import { designPressure } from '../bnbc-wind';

describe('AUST CE 412: 15 storeys of 3 m in Dhaka on SC, intermediate concrete frames (R = 5)', () => {
  const t = period(45, 'concreteFrames');
  const cs = normalizedSpectrum(t, 'SC');
  const { sa, raised } = designAcceleration(0.2, 1, 5, cs, 1.15);
  it('T = 1.433 s, Cs = 1.204, Sa = 0.0321 above the floor, k = 1.4665, category C where the system stands', () => {
    expect(t).toBeCloseTo(1.433, 3);
    expect(cs).toBeCloseTo(1.204, 3);
    expect(sa).toBeCloseTo(0.0321, 4);
    expect(raised).toBe(false);
    expect(distributionK(t)).toBeCloseTo(1.4665, 3);
    expect(seismicDesignCategory(2, 'SC', 'II')).toBe('C');
    expect(systemRefusal(findSystem('C5')!, 'C', 45)).toBeNull();
  });
  it('V = Sa W with W = 15 × 17 550 kN, and the fifteen storey forces of its table', () => {
    const PRINTED = [24.17, 66.79, 121.05, 184.58, 256.04, 334.53, 419.38, 510.11, 606.29, 707.59, 813.74, 924.5, 1039.65, 1159.01, 1282.42];
    const v = sa * 263250;
    expect(v).toBeCloseTo(8449.85, 1);
    const f = storeyForces(PRINTED.map((_, i) => ({ h: 3 * (i + 1), w: 17550 })), v, distributionK(t));
    f.forEach((x, i) => expect(x).toBeCloseTo(PRINTED[i]!, 1));
  });
});

describe('ICCESD 2026: 8 storeys of 3.05 m in Chattogram on SC, special concrete frames (R = 8)', () => {
  it('T = 0.826 s, Sa = 0.0487, V = 250.4 kN, and the storey forces of Fig. 4 with a lighter roof', () => {
    const t = period(24.4, 'concreteFrames');
    expect(t).toBeCloseTo(0.826, 3);
    const { sa } = designAcceleration(0.28, 1, 8, normalizedSpectrum(t, 'SC'), 1.15);
    expect(sa).toBeCloseTo(0.0487, 4);
    const v = sa * 5139.8;
    expect(v).toBeCloseTo(250.4, 1);
    const PRINTED = [5.8433, 13.085, 20.9678, 29.2993, 37.9807, 46.9517, 56.1707, 40.1327];
    const levels = PRINTED.map((_, i) => ({ h: 3.05 * (i + 1), w: i < 7 ? 675.3 : 413.0 }));
    storeyForces(levels, v, distributionK(t)).forEach((x, i) => expect(Math.abs(x - PRINTED[i]!)).toBeLessThan(0.01));
  });
});

describe('EWU CE 410: ground floor and two storeys in Dhaka on SD, special concrete frames (R = 8)', () => {
  it('T = 0.392 s on the plateau, Cs = 3.375, Sa = 0.05625, k = 1, and the forces of its frame C', () => {
    const t = period(10.668, 'concreteFrames');
    expect(t).toBeCloseTo(0.3923, 4);
    const cs = normalizedSpectrum(t, 'SD');
    expect(cs).toBeCloseTo(3.375, 12);
    const { sa } = designAcceleration(0.2, 1, 8, cs, 1.35);
    expect(sa).toBeCloseTo(0.05625, 12);
    expect(distributionK(t)).toBe(1);
    const w = [55.807, 115.955, 115.955, 86.972], h = [5, 15, 25, 35];
    const v = sa * w.reduce((s, x) => s + x, 0);
    expect(v).toBeCloseTo(21.076, 3);
    storeyForces(w.map((x, i) => ({ h: h[i]!, w: x })), v, 1).forEach((x, i) => expect(x).toBeCloseTo([0.74, 4.6, 7.67, 8.06][i]!, 2));
  });
});

describe('AUST CE 412 wind, Method 2, Dhaka, V = 65.7 m/s', () => {
  it('qz = 2.2491 Kz and the windward 1.5294 Kz ∓ 0.3279 and leeward −0.7743 ∓ 0.3279 kN/m² of Eqs. 6.2.17 and 6.2.19', () => {
    const q = (kz: number) => 0.613 * kz * 0.85 * 65.7 ** 2 / 1000;
    expect(q(1)).toBeCloseTo(2.2491, 4);
    const qh = q(0.81);
    for (const [kz, plus, minus] of [[0.7, 0.7427, 1.3985], [0.76, 0.8344, 1.4903], [0.81, 0.9109, 1.5667]] as const) {
      expect(designPressure(q(kz), qh, 0.8, 0.18)).toBeCloseTo(plus, 3);
      expect(designPressure(q(kz), qh, 0.8, -0.18)).toBeCloseTo(minus, 3);
    }
    expect(designPressure(qh, qh, -0.5, 0.18)).toBeCloseTo(-1.1022, 3);
    expect(designPressure(qh, qh, -0.5, -0.18)).toBeCloseTo(-0.4464, 3);
  });
});
