import { describe, it, expect } from 'vitest';
import type { PressureField } from '../../engine/foundation/pressure-field';
import { footingPunching } from '../footing-mechanics';
import { punchingReading, type PunchingSite } from '../footing-punching';
import { punchingChecks } from '../footing-punching-row';
import { analyseCombined } from '../footing-combined';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { SheetCode } from '../types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const uniform = (q: number): PressureField => ({ at: () => q, qMax: q, contact: 1, plane: { a: 0, b: 0, c: q } } as unknown as PressureField);
const act = (N: number) => ({ combo: 'U', N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const LABEL = 'rcSheets.u.footPunchSection';
const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;

describe('#2670 a footing column whose critical section the edges cut other than its edge category reads is not verified', () => {
  it('a footing 0,8 m wide cut on both sides by the section (two sides left, read as one edge) is not verified', () => {
    const plan = { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(false);
  });

  it('the same column through the mat reading is not verified either', () => {
    const site: PunchingSite = { plan: { B: 0.8, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, d: 0.5, stub: 0, fc: 25, fy: 420, h: 0.6, cover: 0.05, reach: 1 };
    const r = punchingReading([{ f: uniform(200), a: act(400), combo: 'U' }], site)!;
    expect(r.sectionChecked).toBe(false);
    expect(punchingChecks([{ name: 'C1', punching: { ...r } }], fmt).filter((v) => !v.ok).map((v) => [v.label, v.clause])).toEqual([[LABEL, '§22.6.4.1 · C1']]);
  });

  it('a column 0,1 m in from an edge, whose section runs its side faces to that edge, is not verified', () => {
    const plan = { B: 3, L: 3, xc: 1.2, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(false);
  });

  it('a column flush with an edge keeps the three-sided section it had: bo = 0,9 + 2 × 0,65 m', () => {
    const plan = { B: 3, L: 3, xc: 1.3, yc: 0, b: 0.4, h: 0.4 };
    const r = footingPunching(uniform(200), plan, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(0.9 + 2 * 0.65, 9);
    expect(r.position).toBe('edge');
    expect(r.sectionChecked).toBe(true);
  });

  it('a column whose section clears the edge by a millimetre is read on four sides and verified; one 1 mm short is not verified', () => {
    const clear = footingPunching(uniform(200), { B: 3, L: 3, xc: 1.5 - 0.2 - 0.251, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(clear.bo).toBeCloseTo(4 * 0.9, 9);
    expect(clear.position).toBe('interior');
    expect(clear.sectionChecked).toBe(true);
    const short = footingPunching(uniform(200), { B: 3, L: 3, xc: 1.5 - 0.2 - 0.249, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(short.position).toBe('edge');
    expect(short.sectionChecked).toBe(false);
  });

  it('an interior column keeps bo = 4 × 0,9 m and vu = Vu/(bo·d) (negative case)', () => {
    const r = footingPunching(uniform(200), { B: 3, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, 0.5, act(400), 0, 25);
    expect(r.bo).toBeCloseTo(3.6, 9);
    expect(r.vu).toBeCloseTo((400 - 200 * 0.81) / (3.6 * 0.5) / 1000, 9);
    expect(r.sectionChecked).toBe(true);
  });

  it('a combined footing 0,6 m wide, cut on both sides at each column, is not verified at either column; through every footing code the row fails on that line', () => {
    const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
    const col = (key: string, name: string, x: number, N: number): FootingDemand => ({
      key, name, nodeId: Number(key.slice(9)), at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
      service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
      combos: [{ combo: 'U', N: 1.4 * N, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true },
    });
    const pair: FootingDemand = { ...col('footing:n1', 'C1', 0, 400), carried: col('footing:n2', 'C2', 3, 600) };
    const B = 3 + 0.3 + 2;
    const a: FootingAdopted = { B, L: 0.6, h: 0.6, ex: B / 2 - 0.15 - 1, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 12, spacing: 0.2 } };
    const r = analyseCombined(pair, ctx, a, { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE });
    expect(r.punching.map((p) => p.sectionChecked)).toEqual([false, false]);
    for (const code of CODES) {
      const row = rulesFor(code).footingRow(pair, ctx, a, fmt);
      expect(row.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.clause])).toEqual([[false, '§22.6.4.1 · C1'], [false, '§22.6.4.1 · C2']]);
      expect(row.status).toBe('fail');
    }
  });

  it('a single footing with its column 0,1 m in from an edge fails on that line in every footing code; centred, it has none', () => {
    const d: FootingDemand = { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 }, service: { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0, combos: [{ combo: 'U', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 150, presumed: true } };
    const ctx1: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 12, y: 12 }, columnBars: { count: 4, dia: 16, tension: false } };
    const base: FootingAdopted = { B: 3, L: 3, h: 0.6, ex: 0, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 16, spacing: 0.15 } };
    for (const code of CODES) {
      const off = rulesFor(code).footingRow(d, ctx1, { ...base, ex: -1.2 }, fmt);
      expect(off.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.clause])).toEqual([[false, '§22.6.4.1 · C1']]);
      expect(off.status).toBe('fail');
      const mid = rulesFor(code).footingRow(d, ctx1, base, fmt);
      expect(mid.verifications.some((v) => v.label === LABEL)).toBe(false);
    }
  });

  it('the line reads in every offered locale', () => {
    for (const [l, dict] of Object.entries(dicts)) expect(dict[LABEL], l).toMatch(/\S/);
  });
});
