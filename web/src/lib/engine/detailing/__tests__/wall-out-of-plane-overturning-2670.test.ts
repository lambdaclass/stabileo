import { describe, expect, it } from 'vitest';
import { wallOutOfPlane } from '../../../rc-sheets/wall-member';
import { designWall } from '../wall-design';
import type { WallReinforcement } from '../../../design-contract/reinforcement';

const r: WallReinforcement = { vertical: { diameter: 10, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, curtains: 2 };
const L = 3;
const base = { length: L, thickness: 0.2, cover: 0.025, fc: 25, fy: 420, muH: 0, r };
const vertical = (pu: number, mu: number, muV: number) => wallOutOfPlane({ ...base, pu, mu, muV } as never).find((c) => c.category === 'Out-of-plane (vertical bars)')!;

describe('#2670 the out-of-plane strip carries the axial force in-plane overturning leaves at each end', () => {
  const pu = 600, mu = 600, muV = 12;
  const tensionEnd = pu / L - 6 * mu / L ** 2, compressionEnd = pu / L + 6 * mu / L ** 2;

  it.skip('known wrong result: #2670 checks the strip at the end in tension, Pu/L − 6·Mu/L²', () => {
    const atTension = vertical(tensionEnd * L, 0, muV), atCompression = vertical(compressionEnd * L, 0, muV);
    const both = vertical(pu, mu, muV);
    expect(tensionEnd).toBeLessThan(0);
    expect(both.utilization).toBeCloseTo(Math.max(atTension.utilization, atCompression.utilization), 9);
    expect(both.utilization).toBeGreaterThan(vertical(pu, 0, muV).utilization);
    expect(both.ok).toBe(atTension.ok && atCompression.ok);
  });

  it.skip('known wrong result: #2670 fails the strip the average axial force would pass', () => {
    expect(vertical(pu, 0, muV).ok).toBe(true);
    expect(vertical(pu, mu, muV).ok).toBe(false);
  });

  it('with no in-plane moment checks the average strip as before', () => {
    const plain = vertical(pu, 0, muV);
    expect(plain.description).toContain(`Pu = ${(pu / L).toFixed(0)} kN/m`);
  });

  it.skip('known wrong result: #2670 reaches the production wall design', () => {
    const input = { wallId: 'W1', length: L, height: 3, thickness: 0.2, cover: 0.025, fc: 25, fy: 420, barDiameterMm: 10, edition: '2025' as const, pu, muInPlane: mu, vuInPlane: 10, muOutOfPlane: muV, provided: r, seismicRequired: false };
    const out = (m: number) => designWall({ ...input, muInPlane: m } as never).checks.find((c) => c.category === 'Out-of-plane (vertical bars)')!;
    expect(out(0).ok).toBe(true);
    expect(out(mu).ok).toBe(false);
    expect(out(mu).utilization).toBeCloseTo(vertical(pu, mu, muV).utilization, 9);
  });
});
