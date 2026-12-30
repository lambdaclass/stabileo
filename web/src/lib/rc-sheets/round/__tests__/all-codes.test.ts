import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../codes';
import type { ColumnCase, ColumnRow } from '../../column-row';
import { SHEET_CODE_LIST, type SheetCode } from '../../types';
import { discArea, ringArea, ringClear, ringFits } from '../geometry';
import { context, failed, fmt, lineOf, roundDemand } from './fixture';

const FY: Partial<Record<SheetCode, number>> = { 'en1992-1-1': 500, 'bs-en1992-1-1': 500, 'ce2021-concrete': 500, 'ntc2018-concrete': 450, 'is456-2000': 415, 'nbr6118-2023': 500, 'tcvn5574-2018': 400 };
const cx = (code: SheetCode, o = {}) => context({ mat: { fc: 30, fy: FY[code] ?? 420 }, ...o });
const row = (code: SheetCode, D: number, cases: Array<Partial<ColumnCase> & { pu: number }>, o = {}, a?: ColumnRow['adopted'], stack = {}) =>
  rulesFor(code).columnRow(roundDemand(D, cases), cx(code, o), a, fmt, stack);
const bent = (pu: number, m: number, v = 0): Partial<ColumnCase> & { pu: number } => ({ pu, mxTop: m, mxBot: -m, vx: v });

describe.each(SHEET_CODE_LIST)('round columns by %s', (code) => {
  it('proposes a ring that carries the demands, or says none does', () => {
    let designed = 0;
    for (const D of [0.35, 0.5, 0.8]) for (const share of [-0.02, 0, 0.1, 0.3, 0.5, 0.9]) for (const ecc of [0, 0.08, 0.35]) {
      const load = 30000 * discArea(D), pu = share * load, m = ecc * D * Math.max(Math.abs(pu), 0.05 * load), r = row(code, D, [bent(pu, m, m / 1.6)]);
      const a = r.adopted, where = `D ${D} N ${pu.toFixed(0)} M ${m.toFixed(0)}: ${failed(r).join(' ')}`;
      expect(a.ring! % 2, where).toBe(0);
      expect(a.ring!, where).toBeGreaterThanOrEqual(6);
      expect(r.checks.area).toBeCloseTo(ringArea(a), 9);
      for (const v of r.verifications) if (v.ratio !== undefined) expect(v.ratio, `${where} · ${v.label}`).not.toBeNaN();
      if (r.checks.ok) {
        designed++;
        expect(r.checks.ratio, where).toBeLessThanOrEqual(1 + 1e-6);
        expect(r.checks.shearX, where).toBeLessThanOrEqual(1 + 1e-6);
        expect(ringFits(D, a, 0.04, 0.02), where).toBe(true);
      } else expect(failed(r).length, where).toBeGreaterThan(0);
    }
    expect(designed).toBeGreaterThan(25);
  });

  it('answers alike whichever way the moment points', () => {
    const at = (t: number) => row(code, 0.5, [{ pu: 1200, mxTop: 180 * Math.cos(t), myTop: 180 * Math.sin(t), mxBot: -90 * Math.cos(t), myBot: -90 * Math.sin(t), vx: 85 * Math.cos(t), vy: 85 * Math.sin(t) }]);
    const first = at(0);
    for (const t of [0.4, Math.PI / 4, 1.3, Math.PI / 2, 2.5]) {
      const r = at(t);
      expect(r.adopted).toEqual(first.adopted);
      expect(r.checks.ratio).toBeCloseTo(first.checks.ratio, 6);
      expect(r.checks.shearX).toBeCloseTo(first.checks.shearX, 6);
    }
  });

  it('asks more of the section as the moment grows and less as it holds more steel', () => {
    const base = row(code, 0.5, [bent(1000, 100)]).proposed, keep = { ...base, corner: 20, ring: 8 };
    const ratios = [40, 80, 120, 160, 220, 300].map((m) => row(code, 0.5, [bent(1000, m)], {}, keep).checks.ratio);
    for (let i = 1; i < ratios.length; i++) expect(ratios[i]!).toBeGreaterThanOrEqual(ratios[i - 1]! - 1e-6);
    expect(ratios.at(-1)!).toBeGreaterThan(ratios[0]! * 1.5);
    const rings = [6, 8, 10, 12].map((ring) => row(code, 0.5, [bent(1000, 220)], {}, { ...keep, ring }).checks.ratio);
    for (let i = 1; i < rings.length; i++) expect(rings[i]!).toBeLessThan(rings[i - 1]!);
  });

  it('keeps an adopted ring and fails it where it is short, crowded or too far apart', () => {
    const a = { corner: 20, nx: 0, dx: 20, ny: 0, dy: 20, ring: 8, tieDia: 10, tieSpacing: 0.15 };
    const r = row(code, 0.5, [bent(900, 60)], {}, a);
    expect(r.isAdopted).toBe(true);
    expect(r.adopted).toMatchObject({ ring: 8, corner: 20, tieSpacing: 0.15 });
    expect(failed(r)).toEqual([]);
    expect(lineOf(row(code, 0.5, [bent(900, 60)], {}, { ...a, ring: 3 }), 'rcSheets.round.v.leastBars')!.ok).toBe(false);
    const crowded = { ...a, corner: 32, ring: 24 };
    expect(ringClear(0.5, crowded, 0.04)).toBeLessThan(0.032);
    expect(row(code, 0.5, [bent(900, 60)], {}, crowded).checks.spacingOk).toBe(false);
    expect(row(code, 0.5, [bent(900, 60)], {}, { ...a, tieSpacing: 0.5 }).checks.tieOk).toBe(false);
    expect(row(code, 0.5, [bent(9000, 60)], {}, a).checks.ok).toBe(false);
  });

  it('winds a spiral within its pitch and never weaker than the hoops', () => {
    const o = { spiral: true }, r = row(code, 0.6, [bent(2500, 150, 120)], o), a = r.adopted;
    expect(a.spiral).toBe(true);
    expect(failed(r)).toEqual([]);
    expect(a.tieSpacing - a.tieDia / 1000).toBeGreaterThanOrEqual(0.025 - 1e-9);
    const hoops = row(code, 0.6, [bent(2500, 150, 120)], {}, { ...a, spiral: undefined });
    expect(r.checks.ratio).toBeLessThanOrEqual(hoops.checks.ratio + 1e-6);
  });

  it('carries the storey below up in the same ring where it is enough', () => {
    const r = row(code, 0.5, [bent(800, 40)], {}, undefined, { fromBelow: true, belowDia: 20, pattern: { nx: 0, ny: 0, ring: 10, maxDia: 20 } });
    expect(r.adopted.ring).toBe(10);
    expect(r.adopted.corner).toBeLessThanOrEqual(20);
    expect(r.lap!.length).toBeGreaterThan(0.2);
  });

  it('takes no layout of a rectangular column, nor gives it one', () => {
    const rect = { corner: 20, nx: 1, dx: 20, ny: 1, dy: 20, tieDia: 8, tieSpacing: 0.15 }, d = roundDemand(0.5, [bent(900, 60)]);
    expect(rulesFor(code).columnRow(d, cx(code), rect, fmt).isAdopted).toBe(false);
    const square = rulesFor(code).columnRow({ ...d, round: undefined }, cx(code), { ...rect, ring: 8 }, fmt);
    expect(square.isAdopted).toBe(false);
    expect(square.adopted.ring).toBeUndefined();
  });

  it('is the worse designed for a longer storey', () => {
    const at = (lu: number) => rulesFor(code).columnRow(roundDemand(0.35, [{ pu: 700, mxTop: 100, mxBot: 100 }], { length: lu + 0.5, lu }), cx(code), { corner: 20, nx: 0, dx: 20, ny: 0, dy: 20, ring: 8, tieDia: 10, tieSpacing: 0.15 }, fmt).checks.ratio;
    expect(at(7)).toBeGreaterThan(at(2.5) * 1.02);
  });
});
