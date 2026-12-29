import { describe, expect, it } from 'vitest';
import { loadCodeFor } from '..';
import type { WindCode } from '../load-codes';
import type { LowRiseBuilding, LowRiseWind, LowRiseWindCase, RoofPlace } from '../low-rise-wind';

/** A 12 × 24 m building 6 m at the eaves and 7,2 m at the ridge (11,31°), the wind across it. */
const SHED: LowRiseBuilding = {
  wind: 'across', eaveM: 6, ridgeM: 7.2, meanRoofM: 6.6, alongM: 12, acrossM: 24, roof: 'duo', slopeDeg: 11.309932, ontoHighWall: false, spanM: 12, enclosure: 'enclosed',
};
const ALONG: LowRiseBuilding = { ...SHED, wind: 'along', alongM: 24, acrossM: 12 };

const INPUT: Record<string, Record<string, unknown>> = {
  'cirsoc102-2025': { basicSpeed: 48, exposure: 'C', siteAltitudeM: 0 },
  'asce7-22-wind': { V: 46, exposure: 'C' },
  'en1991-1-4': { vb0: 27, terrain: 'II' },
  'en1991-1-4-uk': { vbMap: 25, altitude: 60, terrain: 'II' },
  'ts498-1997-wind': {},
  'nbr6123-wind': { v0: 30, category: 'II' },
  'is875-3-wind': { zone: 47, terrain: 2 },
  'nsr10-wind': { region: 3, exposure: 'C' },
  'e020-wind': { speedKmh: 90 },
  'ntc23-wind': { vr: 33, roughness: 'R3' },
  'nec15-wind': { speed: 21, exposure: 'A' },
};
const IDS = Object.keys(INPUT);

const read = (id: string, b: LowRiseBuilding, input: unknown = INPUT[id]) => (loadCodeFor(id) as WindCode).lowRise(b, { [id]: input });
const wind = (id: string, b: LowRiseBuilding): LowRiseWind => {
  const w = read(id, b);
  if ('blocked' in w) throw new Error(`${id}: ${w.blocked.map((m) => m.key).join(', ')}`);
  return w;
};

const at = (slope: RoofPlace['slope'], from: number, fromSide = 6, behindRidge = slope === 'leeward' ? from - 6 : 0): RoofPlace => ({ slope, fromEdge: from, fromSpanEdge: from, behindRidge, fromSide });
/** Windward wall at the eave, leeward wall, a wall parallel to the wind mid-way, and the middle of each slope. */
const faces = (c: LowRiseWindCase) => [c.windward(6), c.leeward(6), c.side(8), c.roof(at('windward', 3)), c.roof(at('leeward', 9))];

/** q in kN/m² at the reference height, and the five faces of the first two cases as each code's own tables give them by hand. */
const HAND: Record<string, { q: number; cases: number[][] }> = (() => {
  const inside = (q: number, q6: number, external: number[], ci: number) => [external[0]! * q6 - ci * q, ...external.slice(1).map((v) => (v - ci) * q)];
  const us = 1.18994, us6 = us * (6 / 6.6) ** (2 / 9.8);
  const co = 0.374636 * 0.87, co6 = co * (6 / 6.6) ** (2 / 9.5);
  const usRoof = [-0.885, -0.5174];
  const eu = 0.978458, gb = 0.924457;
  const br = 0.49943, br6 = br * (6 / 7.2) ** 0.18;
  const pe = 0.005 * 90 ** 2 * 0.00980665;
  const mx = 0.52 * (0.832 * 33) ** 2 / 1000;
  const inn = 0.9 * 0.6 * 47 ** 2 / 1000;
  const ecSigma = (z: number) => 0.91 + (0.09 * (z - 5)) / 5, ec = 0.5 * 1.25 * (21 * ecSigma(7.2)) ** 2 / 1000, ec6 = ec * (ecSigma(6) / ecSigma(7.2)) ** 2;
  return {
    'asce7-22-wind': { q: us, cases: [1, -1].map((s) => inside(0.85 * us, 0.85 * us6, [0.68, -0.425, -0.595, ...(s > 0 ? usRoof : [-0.18, usRoof[1]!]).map((v) => 0.85 * v)], s * 0.18)) },
    'nsr10-wind': { q: co, cases: [1, -1].map((s) => inside(co, co6, [0.68, -0.425, -0.595, ...(s > 0 ? usRoof : [-0.18, usRoof[1]!]).map((v) => 0.85 * v)], s * 0.18)) },
    'en1991-1-4': { q: eu, cases: [
      inside(eu, eu, [0.7 + 0.1 * (0.35 / 0.75), -0.3 - 0.2 * (0.35 / 0.75), -0.8, -0.6 + 0.3 * 0.630993, -0.6 + 0.2 * 0.630993], 0.2),
      inside(eu, eu, [0.7 + 0.1 * (0.35 / 0.75), -0.3 - 0.2 * (0.35 / 0.75), -0.8, 0.2 * 0.630993, 0], -0.3),
    ] },
    'en1991-1-4-uk': { q: gb, cases: [
      inside(gb, gb, [0.7 + 0.1 * (0.35 / 0.75), -0.3 - 0.2 * (0.35 / 0.75), -0.8, -0.6 + 0.3 * 0.630993, -0.6 + 0.2 * 0.630993], 0.2),
      inside(gb, gb, [0.7 + 0.1 * (0.35 / 0.75), -0.3 - 0.2 * (0.35 / 0.75), -0.8, 0.2 * 0.630993, 0], -0.3),
    ] },
    'ts498-1997-wind': { q: 0.5, cases: [[0.4, -0.2, -0.2, 0.5 * (1.2 * 0.196116 - 0.4), -0.2]] },
    'nbr6123-wind': { q: br, cases: [0, -0.3].map((ci) => inside(br, br6, [0.7, -0.5, -0.5, -1.2 + 0.2 * 0.261986, -0.4], ci)) },
    'is875-3-wind': { q: inn, cases: [0.2, -0.2].map((ci) => inside(inn, inn, [0.7, -0.25, -0.6, -1.2 + 0.8 * 0.130993, -0.4], ci)) },
    'e020-wind': { q: pe, cases: [inside(pe, pe, [0.8, -0.6, -0.7, -0.7, -0.6], 0.3), inside(pe, pe, [0.8, -0.6, -0.7, 0.3, -0.6], -0.3)] },
    'ntc23-wind': { q: mx, cases: [0.25, -0.25].map((ci) => inside(mx, mx, [0.8, -0.4, -0.8, -1, -0.7], ci)) },
    'nec15-wind': { q: ec, cases: [inside(ec, ec6, [0.8, -0.6, -0.6, 0, -0.6], 0), inside(ec, ec6, [0.8, -0.6, -0.6, 0.3, -0.6], 0)] },
  };
})();

describe('the wind of each code on a low building', () => {
  it.each(Object.keys(HAND))('%s gives the pressures its tables give by hand', (id) => {
    const w = wind(id, SHED), hand = HAND[id]!;
    expect(w.q).toBeCloseTo(hand.q, 4);
    hand.cases.forEach((expected, k) => faces(w.cases[k]!).forEach((p, j) => expect(p, `${id}, case ${k + 1}, face ${j + 1}`).toBeCloseTo(expected[j]!, 3)));
  });

  it('the Eurocode loads a roof strip by strip from the windward edge, the corners apart', () => {
    const w = wind('en1991-1-4', ALONG), q = 0.978458, e = 12;
    const t = 0.630993, f = -1.6 + 0.3 * t, g = -1.3, h = -0.7 + 0.1 * t, i = -0.6 + 0.1 * t;
    const strip = (from: number, side: number) => w.cases[0]!.roof(at('along', from, side));
    expect([strip(0.6, 1), strip(0.6, 5), strip(3, 1), strip(8, 1)]).toEqual([f, g, h, i].map((cp) => expect.closeTo(q * (cp - 0.2), 3)));
    expect(w.cuts.fromEdge).toEqual([e / 10, e / 2].map((x) => expect.closeTo(x, 9)));
    const wall = wind('en1991-1-4', SHED);
    expect([1, 8, 20].map((x) => wall.cases[0]!.side(x))).toEqual([-1.2, -0.8, -0.5].map((cp) => expect.closeTo(q * (cp - 0.2), 3)));
  });

  it('CIRSOC, ASCE 7 and NSR-10 keep their least design wind; the others print none here', () => {
    const least = Object.fromEntries(IDS.map((id) => [id, wind(id, SHED).minimum]));
    expect(least).toMatchObject({ 'asce7-22-wind': { wall: expect.closeTo(0.766, 2), roof: expect.closeTo(0.383, 2) }, 'cirsoc102-2025': { wall: expect.any(Number) }, 'nsr10-wind': { wall: 0.4, roof: 0.4 } });
    expect(IDS.filter((id) => least[id]).sort()).toEqual(['asce7-22-wind', 'cirsoc102-2025', 'nsr10-wind']);
  });

  it.each(IDS)('%s reads any low building or says which it does not, never a pressure that is not a number', (id) => {
    let refused = 0;
    for (const roof of ['duo', 'mono'] as const) for (const slopeDeg of [0, 3, 5, 9.9, 10, 15, 20, 30, 40, 45, 59]) for (const dir of ['across', 'along'] as const) {
      for (const enclosure of ['enclosed', 'partiallyEnclosed'] as const) for (const [span, long, eave] of [[8, 60, 4], [24, 24, 8], [40, 20, 12]] as const) {
        const rise = Math.tan((slopeDeg * Math.PI) / 180) * (roof === 'duo' ? span / 2 : span);
        const b: LowRiseBuilding = {
          wind: dir, eaveM: eave, ridgeM: eave + rise, meanRoofM: eave + rise / 2, alongM: dir === 'across' ? span : long, acrossM: dir === 'across' ? long : span,
          roof, slopeDeg, ontoHighWall: roof === 'mono' && long === 60, spanM: span, enclosure,
        };
        const w = read(id, b), what = `${id} ${roof} ${slopeDeg}° ${dir} ${enclosure} ${span}×${long}×${eave}`;
        if ('blocked' in w) { refused += 1; expect(w.blocked.length, what).toBeGreaterThan(0); continue; }
        expect(w.q, what).toBeGreaterThan(0.1);
        expect(w.derivation.length, what).toBeGreaterThan(0);
        for (const c of w.cases) {
          const slopes = dir === 'along' ? ['along'] as const : ['windward', 'leeward'] as const;
          const roofs = slopes.flatMap((sl) => [0.1, b.alongM / 3, b.alongM * 0.7, b.alongM].map((x) => c.roof(at(sl, x, 0.5, sl === 'leeward' ? x : 0))));
          for (const p of [c.windward(0), c.windward(eave), c.leeward(eave), c.side(0.1), c.side(b.alongM), ...roofs]) expect(Math.abs(p), what).toBeLessThan(6 * w.q);
          expect(c.windward(eave), what).toBeGreaterThan(c.leeward(eave));
        }
        const up = w.cases[0]!.roof(at(dir === 'along' ? 'along' : 'windward', 0.1, 0.5)), down = Math.max(...w.cases.map((c) => c.roof(at(dir === 'along' ? 'along' : 'windward', 0.1, 0.5))));
        expect(up, what).toBeLessThanOrEqual(down + 1e-9);
      }
    }
    expect(refused, id).toBeLessThan(100);
  });

  it('the whole sweep holds for Mexico outside its capital too', () => {
    const country = { place: 'country', vr: 40, roughness: 'R2', altitudeM: 0, minTempC: 20 };
    for (const slopeDeg of [0, 9.9, 10, 20, 34, 45, 59]) for (const dir of ['across', 'along'] as const) for (const enclosure of ['enclosed', 'partiallyEnclosed'] as const) {
      const w = read('ntc23-wind', { ...(dir === 'across' ? SHED : ALONG), slopeDeg, enclosure }, country) as LowRiseWind;
      const [up, down] = w.cases.map((c) => c.roof(at(dir === 'along' ? 'along' : 'windward', 0.1)));
      expect(up!, `${slopeDeg}° ${dir}`).toBeLessThan(down!);
      expect(w.cases[0]!.windward(6)).toBeGreaterThan(w.cases[0]!.leeward(6));
    }
  });

  it('with no speed for the place there is no wind to guess, and the reason is given', () => {
    for (const id of ['asce7-22-wind', 'en1991-1-4', 'en1991-1-4-uk', 'is875-3-wind', 'e020-wind', 'ntc23-wind']) {
      const w = read(id, SHED, {});
      expect('blocked' in w && w.blocked.length, id).toBeGreaterThan(0);
    }
  });
});
