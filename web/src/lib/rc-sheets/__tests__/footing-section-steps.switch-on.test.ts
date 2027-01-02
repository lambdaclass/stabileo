import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { columnRect } from '../footing-mechanics';
import { criticalSections } from '../footing-critical';
import { makeFmt } from '../format';
import type { FootingAdopted, FootingContext, FootingDemand } from '../footing-types';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';

const fmt = makeFmt(',');
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], preferred: { x: 16, y: 16 }, columnBars: { count: 4, dia: 16, tension: false } };
const demand: FootingDemand = { key: 'footing:n1', name: 'C1', nodeId: 1, at: { x: 0, y: 0, z: 0 }, column: { b: 0.4, h: 0.4 }, service: { combo: 'D + L', N: 400, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0, combos: [{ combo: 'U', N: 560, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: '', allowable: 300, presumed: true } };
const base: FootingAdopted = { B: 2, L: 2, h: 0.5, ex: 0, ey: 0, x: { dia: 16, spacing: 0.15 }, y: { dia: 16, spacing: 0.15 } };
const rowOf = (ex: number, ey: number, o: Partial<FootingAdopted> = {}) => rulesFor('cirsoc201-2025').footingRow(demand, ctx, { ...base, ex, ey, ...o }, fmt);
const told = (ex: number, ey: number, o?: Partial<FootingAdopted>) => rowOf(ex, ey, o).steps.flatMap((g) => g.steps).filter((s) => s.label.startsWith('rcSheets.s.footSec'));
const useOf = (v?: string) => Number(v!.split('= ').at(-1)!.replace(',', '.'));

describe('the sheet tells which sections round a column were read and which governs', () => {
  it('in the middle of the footing: the closed one governs, and the corner is left out without a number', () => {
    const s = told(0, 0);
    expect(s.map((k) => k.label)).toEqual(['rcSheets.s.footSecGoverns.interior', 'rcSheets.s.footSecLeftOut']);
    expect(s[1]).toEqual({ label: 'rcSheets.s.footSecLeftOut', tip: 'rcSheets.s.footSecLeftOutTip' });
  });

  it('in the middle of a narrow one: the closed one beside the one that runs out across it, the worse first', () => {
    const s = told(0, 0, { B: 1.5, L: 2.2 });
    expect(s.map((k) => k.label.replace('Governs', '')).sort()).toEqual(['rcSheets.s.footSec.edge', 'rcSheets.s.footSec.interior', 'rcSheets.s.footSecLeftOut']);
    expect(s[0]!.label).toContain('footSecGoverns');
    expect(useOf(s[0]!.value)).toBeGreaterThanOrEqual(useOf(s[1]!.value));
  });

  it('moved along one axis only, the corner is still told without a number', () => {
    expect(told(-0.1, 0).at(-1)).toEqual({ label: 'rcSheets.s.footSecLeftOut', tip: 'rcSheets.s.footSecLeftOutTip' });
  });

  it('moved towards two edges within the middle third, it carries the number it would give', () => {
    const last = told(-0.1, -0.1).at(-1)!;
    expect(last.label).toBe('rcSheets.s.footSecLeftOut');
    expect(last.value).toMatch(/^bo = \d,\d\d m · vu\/φvc = \d,\d\d$/);
    expect(useOf(last.value)).toBeGreaterThan(useOf(told(-0.1, -0.1)[0]!.value));
    expect(last.ok).toBeUndefined();
  });

  it('near both edges the corner is read and governs, first in the list, with the use of the check', () => {
    const r = rowOf(-0.5, -0.5), s = told(-0.5, -0.5);
    expect(s[0]!.label).toBe('rcSheets.s.footSecGoverns.corner');
    expect(s.some((k) => k.label === 'rcSheets.s.footSecLeftOut')).toBe(false);
    expect(useOf(s[0]!.value)).toBeCloseTo(r.punching!.utilization, 2);
    expect(r.punching!.position).toBe('corner');
  });

  it('with room all round there is one section and nothing to tell', () => {
    expect(told(0, 0, { B: 4, L: 4 })).toEqual([]);
  });

  it('the checks keep one punching line, on the section that governs', () => {
    expect(rowOf(-0.5, -0.5).verifications.filter((v) => v.label === 'rcSheets.v.footPunching')).toHaveLength(1);
  });

  it('past the stirrups or a drop, an edge is near by the column\'s own place', () => {
    const plan = { B: 3, L: 3, xc: 0, yc: 0, b: 0.4, h: 0.4 }, sides = (k: { sides: unknown[] }) => k.sides.length;
    expect(criticalSections(columnRect(plan), 0.875, 3, 3, { area: columnRect(plan), off: 0.25 }).map(sides)).toEqual([4, 3, 3, 3, 3]);
    expect(criticalSections(columnRect(plan), 0.875, 3, 3).map(sides)).toContain(2);
  });

  it('its labels read in Spanish and English', () => {
    for (const d of [en, es] as Array<Record<string, string>>) for (const k of ['footSecGoverns.interior', 'footSecGoverns.edge', 'footSecGoverns.corner', 'footSec.interior', 'footSec.edge', 'footSec.corner', 'footSecLeftOut', 'footSecLeftOutTip']) expect(d[`rcSheets.s.${k}`], k).toMatch(/\S/);
  });
});
