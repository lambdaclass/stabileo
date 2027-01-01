/** The top bars of a base that lifts, anchored past every column face that lifts and not only past the one with the largest moment (§13.2.8.3). */
import { describe, it, expect } from 'vitest';
import { CIRSOC_FOOTING_ANCHORAGE, rulesFor } from '../codes';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { analyseGroup } from '../footing-group';
import { proposeGroup } from '../footing-group-propose';
import { UNLOADED, worseOf } from '../footing-mechanics';
import { makeFmt } from '../format';
import type { FootingAction, FootingAdopted, FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const fmt = makeFmt('.');
const run = rulesFor('cirsoc201-2025').footingRow;
const bars = { count: 8, dia: 16, tension: false };
const context = (diameters: number[]): FootingContext => ({ fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters, columnBars: bars });
const act = (combo: string, N: number, My = 0, Mx = 0, k = 0.9): FootingAction => ({ combo, N, Mx, My, Vx: 0, Vy: 0, dead: { least: k, most: k } });
const column = (n: number, x: number, side: number, N: number, combos: FootingAction[]): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: side, h: side, storey: 3 }, founding: -1.5,
  service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 1,
  combos: [act('1.2D+1.6L', 1.3 * N, 0, 0, 1.2), ...combos], soil: { name: 'S', allowable: 200 },
});

describe('an isolated footing with its column off the middle', () => {
  const mesh = { dia: 16, spacing: 0.15 };
  /** 2.6 m along x with the column 0.9 m off: 2.0 m of base past one face and 0.2 m past the other. */
  const base: FootingAdopted = { B: 2.6, L: 2.6, h: 0.5, ex: 0.9, ey: 0, x: mesh, y: mesh, tops: { x: mesh, y: mesh }, dowels: { count: 8, dia: 16 } };
  const of = (...combos: FootingAction[]) => run(column(1, 0, 0.4, 300, combos), context([12, 16]), base, fmt)!;
  const long = act('0.9D-E', 60, -160), short = act('0.9D+E', 60, 160);
  const line = (r: ReturnType<typeof of>) => r.verifications.find((v) => v.label === 'rcSheets.v.footTopAnchor');
  const ldh = CIRSOC_FOOTING_ANCHORAGE.ldh({ fc: 25, fy: 420 }, 16);

  it('anchors them where only the long side lifts: 0.6 m of bar behind its face', () => {
    const k = of(long).x!.lifted!;
    expect(k.anchorage.available).toBeCloseTo(0.6 - 0.05, 6);
    expect(ldh).toBeLessThan(0.55);
    expect(line(of(long))).toMatchObject({ ok: true });
  });

  it('fails where another combination lifts the short side, whose 0.2 m take no hook, though its moment is the smaller', () => {
    const one = of(long).x!.lifted!, both = of(long, short).x!.lifted!, alone = of(short).x!.lifted!;
    expect(alone.mu).toBeGreaterThan(0);
    expect(alone.mu).toBeLessThan(one.mu / 10);
    expect(both.mu).toBeCloseTo(one.mu, 9);
    expect(both.anchorage.available).toBeCloseTo(0.2 - 0.05, 6);
    expect(both.anchorage.ok).toBe(false);
    for (const r of [of(long, short), of(short, long)]) expect([line(r)!.ok, r.status]).toEqual([false, 'fail']);
  });

  it('takes no length from a reading in which nothing lifts', () => {
    const lifted = { ...UNLOADED, top: 40, room: 0.7 };
    expect(worseOf(lifted, { ...UNLOADED, mu: 90, vu: 50 })).toEqual({ mu: 90, vu: 50, top: 40, up: 0, room: 0.7 });
    expect(worseOf(lifted, { ...UNLOADED, top: 5, room: 0.3 })).toMatchObject({ top: 40, room: 0.3 });
    expect(worseOf({ ...UNLOADED, top: 5, room: 0.3 }, lifted)).toMatchObject({ top: 40, room: 0.3 });
  });
});

describe('a strip along a property line, its columns 0.3 m deep against it', () => {
  const code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
  const strip: FootingGroup = {
    kind: 'strip', axis: 'x', reason: 'overlap',
    members: [0, 2.4, 4.8].map((x, i) => ({ ...column(i + 1, x, 0.3, 150, [act('0.9D+E', 60, 0, 90), act('0.9D-E', 60, 0, -90)]), edge: { anchor: [0, -1], partners: [] } } as unknown as FootingDemand)),
  };
  const lifted = (diameters: number[]) => {
    const c = context(diameters), p = proposeGroup(strip, c, code)!;
    return { p, bands: analyseGroup(strip, c, p.adopted, code).bands.map((b) => b.lifted) };
  };

  it('proposes top bars across that anchor in the columns\' depth, and says it holds', () => {
    const { p, bands } = lifted([12, 16, 20, 25]);
    expect(p.reached).toBe(true);
    for (const k of bands) { expect(k.mu).toBeGreaterThan(1); expect(k.anchorage.ok).toBe(true); }
    expect(CIRSOC_FOOTING_ANCHORAGE.ldh({ fc: 25, fy: 420 }, p.adopted.tops!.y!.dia)).toBeLessThanOrEqual(0.3 - 0.05);
  });

  it('with no bar that does, it does not say it holds, nor widens the base to no end', () => {
    const thin = lifted([12, 16, 20, 25]).p.adopted, { p, bands } = lifted([16]);
    expect(p.reached).toBe(false);
    expect(bands.some((k) => !k.anchorage.ok)).toBe(true);
    for (const k of bands) expect(k.anchorage.available).toBeCloseTo(0.25, 6);
    expect(p.adopted.L).toBeCloseTo(thin.L, 9);
  });
});
