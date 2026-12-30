import { describe, expect, it } from 'vitest';
import { barArea } from '../../bars';
import { rulesFor } from '../../codes';
import type { ColumnDemand } from '../../column-row';
import { ES, tcvnMat } from '../../tcvn5574/basis';
import { discArea, ringBars, ringRadius } from '../geometry';
import { discSecondOrder, tcvnCapacity } from '../tcvn5574';
import { context, failed, fmt, lineOf, roundDemand } from './fixture';

const mat = { fc: 25, fy: 400 }, t = tcvnMat(mat, true), D = 0.5;
const cx = (o = {}) => context({ mat, diameters: [12, 16, 20, 25], ...o });
const ring = (n: number, dia: number) => ({ corner: dia, nx: 0, dx: dia, ny: 0, dy: dia, ring: n, tieDia: 8, tieSpacing: 0.2 });
const row = (d: ColumnDemand, a?: ReturnType<typeof ring>, o = {}) => rulesFor('tcvn5574-2018').columnRow(d, cx(o), a, fmt, {});

describe('round columns by TCVN 5574', () => {
  it('Ncr and η by hand: the ring stands as A·rs²/2 and the disc as π·D⁴/64', () => {
    const a = ring(8, 20), rs = ringRadius(D, a, 0.04), area = 8 * barArea(20), l0 = 5.2, e0 = 90 / 1500;
    const bars = ringBars(D, a, 0.04).reduce((s, b) => s + b.area * b.y ** 2, 0);
    expect((area * 1e-4 * rs * rs) / 2).toBeCloseTo(bars, 12);
    const rigidity = ((0.15 * t.eb * Math.PI * D ** 4 / 64) / (2 * (0.3 + 0.15)) + 0.7 * ES * bars) * 1000, ncr = Math.PI ** 2 * rigidity / l0 ** 2;
    const s = discSecondOrder(t, D, l0, D / 30, { pu: 1500, m2: 90 }, area, rs);
    expect(s.e0).toBeCloseTo(e0, 12);
    expect(s.ncr).toBeCloseTo(ncr, 6);
    expect(s.total).toBeCloseTo(90 / (1 - 1500 / ncr), 6);
    expect(discSecondOrder(t, D, l0, D / 30, { pu: ncr * 1.01, m2: 90 }, area, rs)).toMatchObject({ stable: false, total: Infinity });
    expect(discSecondOrder(t, D, 14 * D / 4, D / 30, { pu: 1500, m2: 90 }, area, rs)).toMatchObject({ slender: false, eta: 1, total: 90 });
  });

  it('squashes at Rb over the concrete and Rsc over the bars, and pulls at Rs', () => {
    const bars = ringBars(D, ring(8, 20), 0.04), as = 8 * barArea(20) * 1e-4, cap = tcvnCapacity(t, D, bars);
    expect(cap.max).toBeCloseTo((t.rb * (discArea(D) - as) + Math.min(t.rsc, ES * t.ec2) * as) * 1000, 6);
    expect(cap.min).toBeCloseTo(-t.rs * as * 1000, 9);
  });

  it('balances the disc at a neutral axis on its centre, counted strip by strip', () => {
    const bars = ringBars(D, ring(24, 12), 0.04), c = D / 2, strips = 4000;
    let n = 0, m = 0;
    for (let i = 0; i < strips; i++) {
      const y = D / 2 - (i + 0.5) * D / strips, eps = t.ecu * (y - (D / 2 - c)) / c;
      if (eps <= 0) continue;
      const f = t.rb * Math.min(1, eps / 0.0015) * 2 * Math.sqrt((D / 2) ** 2 - y * y) * (D / strips) * 1000;
      n += f; m += f * y;
    }
    for (const b of bars) {
      const eps = t.ecu * (b.y - (D / 2 - c)) / c, held = eps > 0 ? t.rb * Math.min(1, eps / 0.0015) : 0, s = Math.max(-t.rs, Math.min(t.rsc, ES * eps)) - held;
      n += s * b.area * 1000; m += s * b.area * 1000 * b.y;
    }
    const carried = tcvnCapacity(t, D, bars).momentAt(n);
    expect(carried).toBeLessThanOrEqual(m * 1.001);
    expect(carried).toBeGreaterThan(m * 0.998);
  });

  it('fails a column past its critical force and names it, and stops at ℓ0/i = 120', () => {
    const slim = row(roundDemand(0.25, [{ pu: 900, mxTop: 10, mxBot: 10 }], { length: 8, lu: 8 }), ring(6, 12));
    expect(failed(slim)).toEqual(expect.arrayContaining(['rcSheets.tcvn5574.v.ncr']));
    expect(slim.status).toBe('fail');
    const long = row(roundDemand(0.25, [{ pu: 5, mxTop: 1, mxBot: 1 }], { length: 9.5, lu: 9.5 }));
    expect(lineOf(long, 'rcSheets.tcvn5574.v.slenderness')).toMatchObject({ ok: false });
  });

  it('keeps the bars 50 mm clear and 400 mm apart, and the hoops closer over 3 % of steel', () => {
    const r = row(roundDemand(0.6, [{ pu: 900, mxTop: 60, mxBot: -40, vx: 40 }]));
    expect(failed(r)).toEqual([]);
    expect(r.adopted.ring!).toBeGreaterThanOrEqual(6);
    const dense = row(roundDemand(0.4, [{ pu: 900, mxTop: 20, mxBot: -20 }]), { ...ring(10, 25), tieSpacing: 0.3 });
    expect(dense.checks.area / (discArea(0.4) * 1e4)).toBeGreaterThan(0.03);
    expect(dense.verifications.filter((v) => v.label === 'rcSheets.v.tieSpacing').map((v) => [v.ok, v.clause])).toEqual([[true, '10.3.4'], [false, '10.3.4']]);
  });
});
