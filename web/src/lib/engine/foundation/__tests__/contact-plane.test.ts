/** The contact of a base pressed near its edge, against equilibrium with its load and the closed forms of a strip and of a corner. */
import { describe, expect, it } from 'vitest';
import { contactPlane } from '../contact-plane';
import { pressureField } from '../pressure-field';

const N = 300;
const SHARES = [0, 1e-13, 1e-6, 0.01, 0.1, 0.325, 0.34, 0.5, 0.7, 0.9, 0.95, 0.99, 0.995, 0.999, 0.9999, 0.999999];

describe('the plane of a narrow contact', () => {
  it('answers the load and both its moments, wherever it falls inside the base', () => {
    for (const [B, L] of [[3, 3], [1, 8], [12, 2]] as const) for (const u of SHARES) for (const v of SHARES) for (const [s, t] of [[1, 1], [-1, 1], [1, -1]] as const) {
      if (u + v < 1 / 3) continue;
      const eB = (s * u * B) / 2, eL = (t * v * L) / 2, f = contactPlane(B, L, N, eB, eL)!, at = `${B} × ${L}, ${s * u} · ${t * v}`;
      expect(f, at).not.toBeNull();
      for (const [dir, S, e] of [['x', B, eB], ['y', L, eL]] as const) {
        expect(Math.abs(f.between(dir, -S / 2, S / 2) / N - 1), at).toBeLessThan(1e-8);
        const n = 400;
        let M = 0;
        for (let i = 0; i < n; i++) M += (S / n) * (f.between(dir, -S / 2 + ((i + 0.5) * S) / n, S / 2) / N);
        expect(Math.abs(M - S / 2 - e) / S, at).toBeLessThan(2e-3);
      }
    }
  });

  it('is a strip three times the distance to the edge, and a corner four times to each side', () => {
    for (const u of [0.5, 0.95, 0.999]) {
      const wide = 1.5 * (2 - 2 * u), f = contactPlane(2, 3, N, u, 0)!;
      expect(f.contact).toBeCloseTo(wide / 2, 8);
      expect(f.qMax / ((2 * N) / (wide * 3))).toBeCloseTo(1, 8);
      const a = 4 * (1 - 0.8), b = 4 * (1.5 - 1.5 * u), g = contactPlane(2, 3, N, 0.8, 1.5 * u)!;
      if (u < 0.7) continue;
      expect(g.qMax / ((6 * N) / (a * b))).toBeCloseTo(1, 8);
      expect(g.contact).toBeCloseTo((a * b) / 12, 8);
    }
  });

  it('meets the iteration where that one takes over, and the straight line of a base that stays seated', () => {
    const qMax = (u: number, v: number) => pressureField(3, 3, N, 1.5 * N * u, 1.5 * N * v).qMax;
    for (const v of [0, 0.2, 0.4]) expect(qMax(0.9001, v) / qMax(0.8999, v), String(v)).toBeCloseTo(1, 1);
    expect(contactPlane(3, 3, N, 0.25, 0.25)!.qMax).toBeCloseTo((N / 9) * 2, 6);
  });

  it('has no answer for a load outside the base', () => {
    expect([contactPlane(2, 2, N, 1, 0), contactPlane(2, 2, N, 0, -1.2), contactPlane(2, 2, 0, 0, 0)]).toEqual([null, null, null]);
  });
});
