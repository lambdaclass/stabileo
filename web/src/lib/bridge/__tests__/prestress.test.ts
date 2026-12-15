import { describe, it, expect } from 'vitest';
import { concreteModulus } from '../codes';
import { EP, losses, prestressStress, strandAt, totalStrandArea, transferCamber } from '../prestress';
import { defaultBridgeSpec, girderProps, STRAND_AREA, type PrestressSpec } from '../spec';

const spec = defaultBridgeSpec();
const g = girderProps(spec.deck);
const a1 = STRAND_AREA['15.2']!;

describe('the strands of a pretensioned girder', () => {
  it('transfer over 60 diameters from each bonded end and from the end of each sheathing', () => {
    const p = spec.prestress, L = 30, lt = 60 * 0.0152;
    expect(strandAt(p, L, 0).aps).toBe(0);
    const plain = 10 + 8 + p.harped.count;
    expect(strandAt(p, L, lt).aps).toBeCloseTo(plain * a1, 12);
    expect(strandAt(p, L, lt / 2).aps).toBeCloseTo((plain * a1) / 2, 12);
    expect(strandAt(p, L, 3 + lt).aps).toBeCloseTo(totalStrandArea(p), 12);
    expect(strandAt(p, L, L - lt).aps).toBeCloseTo(plain * a1, 12);
  });

  it('carry the harped strands from their end height down to the hold-down points', () => {
    const p: PrestressSpec = { ...spec.prestress, rows: [], harped: { count: 4, yEnd: 1.1, yHold: 0.1, hold: 0.4 } };
    expect(strandAt(p, 30, 2).yps).toBeCloseTo(1.1 - (1 * 2) / 12, 12);
    expect(strandAt(p, 30, 15).yps).toBeCloseTo(0.1, 12);
    expect(strandAt(p, 30, 15).slope).toBe(0);
    expect(strandAt(p, 30, 5).slope).toBeCloseTo(1 / 12, 12);
  });

  it('lose by elastic shortening at the force left after it, and long term by CIRSOC 802 5.9.5.3', () => {
    const p = spec.prestress, L = 29.75, fci = 35, mg = 1335;
    const ls = losses(p, g, fci, mg, L);
    const mid = strandAt(p, L, L / 2), e = g.yb - mid.yps;
    const fcgp = mid.aps * ls.fpt * (1 / g.a + (e * e) / g.ix) - ((mg / 1000) * e) / g.ix;
    expect(ls.es).toBeCloseTo((EP / concreteModulus(fci)) * fcgp, 9);
    const gh = 1.7 - 0.01 * 70, gst = 34.5 / (6.9 + 35);
    expect(ls.lt).toBeCloseTo(10 * 1395 * (totalStrandArea(p) / g.a) * gh * gst + 82.74 * gh * gst + 16.5, 9);
    expect(ls.fpe).toBeCloseTo(1395 - ls.es - ls.lt, 9);
  });

  it('stress the section by P/A ± P·e·y/I and camber it by P·e·L²/8EI', () => {
    const p: PrestressSpec = { ...spec.prestress, rows: [{ y: 0.05, count: 12, debondCount: 0, debondLength: 0 }], harped: { ...spec.prestress.harped, count: 0 } };
    const L = 30, s = strandAt(p, L, 15), f = 1200;
    const r = prestressStress(s, g, f);
    const P = 12 * a1 * f, e = g.yb - 0.05;
    expect(r.bot).toBeCloseTo(-P / g.a - (P * e * g.yb) / g.ix, 9);
    expect(r.top).toBeCloseTo(-P / g.a + (P * e * g.yt) / g.ix, 9);
    const c = transferCamber(p, g, 35, f, 0, L);
    const EI = concreteModulus(35) * 1000 * g.ix;
    expect(Math.abs(c.prestress / ((P * 1000 * e * L * L) / (8 * EI)) - 1)).toBeLessThan(0.01);
  });
});
