import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { withEdges } from '../footing-edges';
import type { FootingContext, FootingDemand } from '../footing-types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const LABEL = 'rcSheets.u.footCarriedLine';
const fmt = makeFmt('.');
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const col = (n: number, x: number, y: number): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
  combos: [{ combo: 'U', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150, presumed: true },
});
const others = [col(3, 8, 0), col(4, 0, 6), col(5, 8, 6)];
const rowsOf = (pair: FootingDemand) => withEdges([pair, ...others], { lines: { minX: true }, setup: {}, straps: [] });

describe('#2670 a modelled combined footing whose carried column stands at a property line', () => {
  it.skip('known wrong result: #2670: the carried column at the line is named, and the row fails on that line in every footing code', () => {
    const pair = { ...col(1, 2.5, 3), carried: col(2, 0, 3) };
    const d = rowsOf(pair)[0]!;
    expect(d.carriedHeld).toEqual([-1, 0]);
    for (const code of ['cirsoc201-2025', 'aci318-19'] as const) {
      const r = rulesFor(code).footingRow(d, ctx, undefined, fmt);
      expect(r.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.demand])).toEqual([[false, 'C2']]);
      expect(r.status).toBe('fail');
    }
  });

  it('a pair whose own column holds that line, or whose carried column stands inward, has no such line (negative)', () => {
    expect(rowsOf({ ...col(1, 0, 3), carried: col(2, 2.5, 3) })[0]!.carriedHeld).toBeUndefined();
    const inward = rowsOf({ ...col(1, 2.5, 3), carried: col(2, 5, 3) })[0]!;
    expect(inward.carriedHeld).toBeUndefined();
    expect(rulesFor('cirsoc201-2025').footingRow(inward, ctx, undefined, fmt).verifications.some((v) => v.label === LABEL)).toBe(false);
  });

  it.skip('known wrong result: #2670: the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries({ es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>)) expect(dict[LABEL], l).toMatch(/\S/);
  });
});
