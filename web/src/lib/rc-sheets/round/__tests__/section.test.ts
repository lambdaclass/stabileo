import { describe, expect, it } from 'vitest';
import { discArea, ringAngles, ringArea, ringBars, ringClear, mostBars, ringFits, shearRectangle, spiralRatio } from '../geometry';
import { lawCapacity, neutralAxis, orientations, roundState, segment, utilisationOf, type RoundLaw } from '../section';
import { lawStress, type ConcreteLaw } from '../../parabola-rect';

const INCH = 0.0254, PSI = 6894.757e-6, KIP = 4.448222, KIP_FT = 1.3558179;

/** StructurePoint, "Interaction Diagram – Circular Spiral Reinforced Concrete Column (ACI 318-19)": 20 in, 8 bars of 1.27 in², f'c 5000 psi, fy 60 ksi. */
const SP = (() => {
  const fc = 5000 * PSI, fy = 60000 * PSI, es = 29e6 * PSI, r = 7.365 * INCH;
  const bars = ringAngles(8).map((t) => ({ x: r * Math.cos(t), y: r * Math.sin(t), area: 1.27 * INCH * INCH }));
  const law: RoundLaw = { top: () => 0.003, steel: (e) => Math.max(-fy, Math.min(fy, es * e)), concrete: { stress: 0.85 * fc, factor: 0.8 } };
  return { D: 20 * INCH, d5: (10 + 7.365) * INCH, bars, law, ey: fy / es };
})();

describe('segment of a disc', () => {
  it('is half the disc at the centre, its first moment two thirds of the cube of the radius', () => {
    const s = segment(0.3, 0.3);
    expect(s.area).toBeCloseTo((Math.PI * 0.09) / 2, 12);
    expect(s.moment).toBeCloseTo((2 / 3) * 0.027, 12);
    expect(segment(0.3, 0.6)).toEqual({ area: Math.PI * 0.09, moment: 0 });
    expect(segment(0.3, 0)).toEqual({ area: 0, moment: 0 });
  });
});

describe('a round section against StructurePoint’s circular spiral column', () => {
  const at = (epsT: number) => {
    const c = (SP.d5 * 0.003) / (0.003 + epsT);
    const s = roundState(SP.D, SP.bars, SP.law, Math.PI / 2, c);
    return { c: c / INCH, n: s.n / KIP, m: s.m / KIP_FT, epsT: s.epsT };
  };
  it.each([
    ['fs = 0', 0, 984.5 / 0.75, 208.16 / 0.75],
    ['fs = 0.5·fy', 0.5, 642.2 / 0.75, 281.43 / 0.75],
    ['balanced', 1, 389.2 / 0.75, 305.8 / 0.75],
  ])('%s', (_, share, n, m) => {
    const s = at(share * SP.ey);
    expect(s.n / n).toBeCloseTo(1, 3);
    expect(s.m / m).toBeCloseTo(1, 3);
  });
  it('tension control', () => {
    const s = at(SP.ey + 0.003);
    expect(s.n).toBeCloseTo(26.6 / 0.9, 0);
    expect(s.m / (295.31 / 0.9)).toBeCloseTo(1, 3);
  });
  it('pure bending', () => {
    const c = neutralAxis(SP.D, 0, (x) => roundState(SP.D, SP.bars, SP.law, Math.PI / 2, x).n)!;
    expect((roundState(SP.D, SP.bars, SP.law, Math.PI / 2, c).m / KIP_FT) * 0.9).toBeCloseTo(288.09, 0);
  });
});

describe('the parabola–rectangle over a disc', () => {
  const D = 0.6, laws: Array<[string, ConcreteLaw]> = [['n = 2', { peak: 20, ec2: 0.002, n: 2 }], ['n = 1.45', { peak: 40, ec2: 0.0024, n: 1.45 }]];
  const brute = (law: ConcreteLaw, c: number, top: number) => {
    let n = 0, m = 0; const N = 40000, end = Math.min(c, D);
    for (let i = 0; i < N; i++) { const u = ((i + 0.5) * end) / N, y = D / 2 - u, f = (lawStress(law, (top * (c - u)) / c) * 2 * Math.sqrt(Math.max(0, D * D / 4 - y * y)) * end) / N; n += f; m += f * y; }
    return { n: n * 1000, m: m * 1000 };
  };
  it.each(laws)('agrees with forty thousand strips, %s', (_, law) => {
    for (const c of [0.01, 0.08, 0.2, 0.35, 0.59, 0.61, 1.2, 6]) {
      const top = c <= D ? 0.0035 : 0.002 + 0.0015 * D / c;
      const s = roundState(D, [], { top: () => top, steel: () => 0, concrete: law }, 0.7, c), b = brute(law, c, top);
      expect(Math.abs(s.n - b.n)).toBeLessThan(2e-4 * law.peak * discArea(D) * 1000);
      expect(Math.abs(s.m - b.m)).toBeLessThan(2e-4 * law.peak * discArea(D) * D * 1000);
    }
  });
});

describe('the least of two orientations', () => {
  const steel = (e: number) => Math.max(-435, Math.min(435, 2e5 * e));
  const law: RoundLaw = { top: () => 0.0035, steel, concrete: { stress: 0.85 * 20, factor: 0.8 } };
  it.each([4, 5, 6, 7, 8, 11, 12])('is no more than the moment at any other, %i bars', (n) => {
    const D = 0.5, a = { ring: n, corner: 20, tieDia: 8 }, bars = ringBars(D, a, 0.03), as = bars.reduce((s, b) => s + b.area, 0);
    const limits = { max: (0.85 * 20 * (discArea(D) - as) + 435 * as) * 1000, min: -435 * as * 1000 };
    const cap = lawCapacity(D, bars, law, limits);
    for (const share of [-0.5, 0, 0.1, 0.3, 0.6]) {
      const pu = share < 0 ? -share * limits.min : share * limits.max, least = cap.momentAt(pu);
      let scan = Infinity;
      for (let k = 0; k < 72; k++) {
        const theta = (2 * Math.PI * k) / 72 / 1, c = neutralAxis(D, pu, (x) => roundState(D, bars, law, theta, x).n)!;
        scan = Math.min(scan, roundState(D, bars, law, theta, c).m);
      }
      expect(least).toBeLessThanOrEqual(scan * 1.012 + 1e-9);
      expect(least).toBeGreaterThanOrEqual(scan * 0.999);
    }
    expect(orientations(n)[1] - orientations(n)[0]).toBeCloseTo(Math.PI / n, 12);
  });
  it('reads a demand past the limits by its axial force and one with no moment by the same', () => {
    const cap = { max: 1000, min: -200, momentAt: () => 100 };
    expect(utilisationOf(cap, { pu: 1500, m: 10 })).toBeCloseTo(1.5);
    expect(utilisationOf(cap, { pu: -100, m: 0 })).toBeCloseTo(0.5);
    expect(utilisationOf(cap, { pu: 900, m: 20 })).toBeCloseTo(0.9);
    expect(utilisationOf(cap, { pu: 100, m: 50 })).toBeCloseTo(0.5);
  });
});

describe('the ring', () => {
  const a = { ring: 8, corner: 20, tieDia: 8 };
  it('stands every bar against the hoop and as many as the clear spacing leaves', () => {
    const bars = ringBars(0.5, a, 0.03);
    expect(bars).toHaveLength(8);
    for (const b of bars) expect(Math.hypot(b.x, b.y)).toBeCloseTo(0.25 - 0.03 - 0.008 - 0.01, 12);
    expect(bars[0]!.x).toBeCloseTo(0, 12);
    expect(bars[0]!.y).toBeGreaterThan(0);
    expect(ringArea(a)).toBeCloseTo(8 * Math.PI, 1);
    const most = mostBars(0.5, a, 0.03, 0.04);
    expect(ringFits(0.5, { ...a, ring: most }, 0.03, 0.04)).toBe(true);
    expect(ringFits(0.5, { ...a, ring: most + 1 }, 0.03, 0.04)).toBe(false);
    expect(ringClear(0.5, { ...a, ring: most }, 0.03)).toBeGreaterThanOrEqual(0.04);
  });
  it('reads a spiral’s ratio out to out of the core', () => {
    // 4·Asp·ds/(s·Dc²): Ø10 at 5 cm in a 50 cm column with 4 cm of cover.
    expect(spiralRatio(0.5, { tieDia: 10, tieSpacing: 0.05 }, 0.04)).toBeCloseTo((4 * 0.785e-4 * 0.41) / (0.05 * 0.42 * 0.42), 4);
  });
  it('stands a rectangle for the disc in shear, no larger than it', () => {
    const { bw, d } = shearRectangle(0.5, 0.2);
    expect(d).toBeCloseTo(0.25 + 0.4 / Math.PI, 12);
    expect(bw).toBeLessThan(0.5);
    expect(bw * d).toBeLessThan(discArea(0.5));
  });
});
