import { afterEach, describe, it, expect } from 'vitest';
import { beamAggregateMm, setBeamAggregate } from '../bars';
import { beamRow, type BeamDemand } from '../beam-row';
import { keptReadings } from '../kept-readings';
import { bctx, fmt, pulled } from './fixtures/pulled-line';

describe('readings kept between the cages a line tries', () => {
  it('reads an item again only under a key it has not kept', () => {
    const of = keptReadings<object, object, string>(), span = {}, item = {}, asked: string[] = [];
    const read = (s: object, i: object, key: string) => of(s)(i, key, () => { asked.push(key); return `r:${key}`; });
    expect([read(span, item, 'a'), read(span, item, 'b'), read(span, item, 'a')]).toEqual(['r:a', 'r:b', 'r:a']);
    expect(asked).toEqual(['a', 'b']);
    read(span, {}, 'a'); read({}, item, 'a');
    expect(asked).toEqual(['a', 'b', 'a', 'a']);
  });

  it('lets go of the spans it read longest ago', () => {
    const of = keptReadings<object, object, number>(), spans = [1, 2, 3, 4, 5].map(() => ({})), item = {};
    let made = 0;
    for (const s of spans) of(s)(item, 'k', () => ++made);
    expect(of(spans[4]!)(item, 'k', () => ++made)).toBe(5);
    expect(of(spans[0]!)(item, 'k', () => ++made)).toBe(6);
  });
});

describe('a beam read twice', () => {
  const usual = beamAggregateMm();
  afterEach(() => setBeamAggregate(usual));
  const demand = () => pulled(1, 6, 0.5, 0.2, [{ sag: 60, hog: 40, n: -180 }, { sag: 20, hog: 90, n: 40 }], 4)[0]!.demand;
  const plain = (d: BeamDemand, ctx = bctx) => JSON.stringify(beamRow(d, ctx as never, undefined, fmt));

  it.each([
    ['a larger aggregate, which spreads the bars of a row', () => setBeamAggregate(1.6 * beamAggregateMm()), bctx],
    ['another concrete', () => {}, { ...bctx, mat: { fc: 20, fy: 420 } }],
    ['another cover', () => {}, { ...bctx, cover: 0.04 }],
    ['compatibility torsion', () => {}, { ...bctx, torsion: 'compatibility' as const }],
  ])('gives under %s what it gives read for the first time', (_, change, ctx) => {
    const d = demand(), before = plain(d);
    expect(plain(d)).toBe(before);
    change();
    expect(plain(d, ctx as never)).toBe(plain(structuredClone(d), ctx as never));
  });
});
