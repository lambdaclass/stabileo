import { describe, it, expect } from 'vitest';
import { computeColumnCapacity, type BarInstance } from '../station-design-forces';

const e = 0.041, b = 0.30;
const at = (x: number, y: number, i: number): BarInstance => ({ face: y > b / 2 ? 'top' : 'bottom', row: 0, index: i, diameter: 16, x, y });
const BARS = [at(e, e, 0), at(b / 2, e, 1), at(b - e, e, 2), at(e, b / 2, 3), at(b - e, b / 2, 4), at(e, b - e, 5), at(b / 2, b - e, 6), at(b - e, b - e, 7)];
const As = 8 * 2.01;
const cap = (Nu: number, Mu: number) => computeColumnCapacity(As, b, b, 25, 420, 0.025, 8, Nu, Mu, BARS, 'z');
const tensileLimit = () => { const probe = cap(-10000, 0); return -probe.ratio * 10000; };

describe('the uniaxial column check reads the moment at any nonzero moment', () => {
  it('fails a symmetric column at its tensile limit under 0.009 kN·m: no moment capacity remains', () => {
    const pt = tensileLimit();
    expect(pt).toBeLessThan(0);
    const r = cap(pt, 0.009);
    expect(r.phiMn).toBeLessThan(0.009);
    expect(r.ratio).toBeLessThan(1);
    expect(r.status).toBe('fail');
  });

  it('reads the axial ratio at exactly zero moment at the tensile limit', () => {
    const pt = tensileLimit();
    expect(cap(pt, 0).ratio).toBeCloseTo(1, 9);
  });

  it('fails every small moment in tension at the limit, 0.001 to 0.0099 kN·m', () => {
    const pt = tensileLimit();
    for (const m of [0.001, 0.005, 0.0099]) expect(cap(pt, m).status).toBe('fail');
  });

  it('still passes a compressed column under a small moment, at its axial ratio where that governs', () => {
    const r = cap(500, 0.009);
    expect(r.status).toBe('ok');
    expect(r.phiMn / 0.009).toBeGreaterThan(r.ratio);
    expect(r.ratio).toBe(cap(500, 0).ratio);
  });

  it('above the small-moment band the reading is unchanged', () => {
    const pt = tensileLimit();
    expect(cap(pt, 0.02).status).toBe('fail');
  });
});
