/**
 * NBR 6123:2023 as the CBCA manual "Ações devidas ao vento em estruturas" (Nov 2026) reproduces it:
 * its Tabela 5 is the code's Tabela 3 of S2, and its examples 3.3 and 3.4 are worked by hand.
 */
import { describe, expect, it } from 'vitest';
import { dynamicPressure, s2, S3, type BuildingClass } from '../nbr-wind';
import type { Terrain } from '../inputs';

const HEIGHTS = [4, 10, 15, 20, 30, 40, 50, 60, 80, 100, 120, 140, 160, 180, 200, 250];
// Rows by height, columns I A B C, II A B C, III A B C, IV A B C, V A B C; the first row is z < 5 m.
const TABLE = `
1.06 1.04 1.01 0.94 0.92 0.89 0.88 0.86 0.82 0.79 0.76 0.73 0.74 0.72 0.67
1.10 1.09 1.06 1.00 0.98 0.95 0.94 0.92 0.88 0.86 0.83 0.80 0.74 0.72 0.67
1.13 1.12 1.09 1.04 1.02 0.99 0.98 0.96 0.93 0.90 0.88 0.84 0.79 0.76 0.72
1.15 1.14 1.12 1.06 1.04 1.02 1.01 0.99 0.96 0.93 0.91 0.88 0.82 0.80 0.76
1.17 1.17 1.15 1.10 1.08 1.06 1.05 1.03 1.00 0.98 0.96 0.93 0.87 0.85 0.82
1.20 1.19 1.17 1.13 1.11 1.09 1.08 1.07 1.04 1.02 0.99 0.96 0.91 0.89 0.86
1.21 1.21 1.19 1.15 1.13 1.12 1.10 1.09 1.06 1.04 1.02 0.99 0.94 0.93 0.89
1.22 1.22 1.21 1.16 1.15 1.14 1.12 1.11 1.09 1.07 1.04 1.02 0.97 0.95 0.92
1.25 1.25 1.23 1.19 1.18 1.17 1.16 1.15 1.12 1.10 1.08 1.06 1.01 1.00 0.97
1.26 1.26 1.25 1.22 1.21 1.20 1.18 1.17 1.15 1.13 1.11 1.09 1.05 1.03 1.01
1.28 1.28 1.27 1.24 1.23 1.22 1.21 1.20 1.18 1.16 1.14 1.12 1.07 1.06 1.04
1.29 1.29 1.28 1.25 1.24 1.24 1.22 1.22 1.20 1.18 1.16 1.14 1.10 1.09 1.07
1.30 1.30 1.29 1.27 1.26 1.25 1.24 1.23 1.22 1.20 1.18 1.16 1.12 1.11 1.10
1.31 1.31 1.30 1.28 1.27 1.27 1.26 1.25 1.23 1.22 1.20 1.18 1.14 1.14 1.12
1.32 1.32 1.31 1.29 1.28 1.28 1.27 1.26 1.25 1.23 1.21 1.20 1.16 1.16 1.14
1.33 1.34 1.33 1.31 1.31 1.31 1.30 1.29 1.28 1.27 1.25 1.23 1.20 1.20 1.18`.trim().split('\n').map((r) => r.trim().split(/\s+/).map(Number));
const CATEGORIES: Terrain[] = ['I', 'II', 'III', 'IV', 'V'];
const CLASSES: BuildingClass[] = ['A', 'B', 'C'];

describe('NBR 6123:2023 Tabela 3 (Tabela 5 of the CBCA manual), S2 by height, category and class', () => {
  it.each(HEIGHTS.map((z, i) => [z, i]))('z = %s m', (z, i) => {
    CATEGORIES.forEach((cat, c) => CLASSES.forEach((cls, k) => {
      const printed = TABLE[i]![c * 3 + k]!;
      expect(Math.abs(s2(cat, cls, z) - printed), `${cat} ${cls} at ${z} m: ${s2(cat, cls, z).toFixed(4)} printed ${printed}`).toBeLessThanOrEqual(0.0051);
    }));
  });
});

describe('CBCA manual, example 3.4: a residential building in the Northeast, V0 = 30 m/s, category IV, class A', () => {
  it.each([[4.5, 0.791, 23.74, 0.346], [7.5, 0.831, 24.92, 0.381], [10.5, 0.865, 25.95, 0.413], [12, 0.879, 26.37, 0.426], [13.5, 0.892, 26.75, 0.439]])(
    'z = %s m: S2 %s, Vk %s m/s, q %s kN/m² (Tabela 41)', (z, s, vk, q) => {
      expect(s2('IV', 'A', z)).toBeCloseTo(s, 3);
      expect(30 * s2('IV', 'A', z) * S3[3]).toBeCloseTo(vk, 1);
      expect(dynamicPressure(30 * s2('IV', 'A', z))).toBeCloseTo(q, 3);
    });
});

describe('CBCA manual, example 3.3: a fuel station canopy, V0 = 40 m/s, category II, group 1, z = 7.2 m', () => {
  it('class B for the structure across the canopy, A along it, and 0.92 S3 for the cladding (Tabela 39)', () => {
    const vk = (cls: BuildingClass, s3: number) => 40 * s2('II', cls, 7.2) * s3;
    expect(s2('II', 'B', 7.2)).toBeCloseTo(0.951, 3);
    expect(vk('B', S3[1])).toBeCloseTo(42.24, 1);
    expect(dynamicPressure(vk('B', S3[1]))).toBeCloseTo(1.094, 3);
    expect(s2('II', 'A', 7.2)).toBeCloseTo(0.972, 3);
    expect(dynamicPressure(vk('A', S3[1]))).toBeCloseTo(1.143, 3);
    expect(dynamicPressure(vk('A', 0.92 * S3[1]))).toBeCloseTo(0.967, 3);
  });
});
