import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import type { SheetCode } from '../types';
import type { FootingAction, FootingContext, FootingDemand } from '../footing-types';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const act = (combo: string, N: number, My = 0): FootingAction => ({ combo, N, Mx: 0, My, Vx: 0, Vy: 0 });
const col = (n: number, x: number, combos: FootingAction[]): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: act('D + L', 400), lateralLeftOut: 0, combos, soil: { name: 'S', allowable: 150, presumed: true },
});
const LABEL = 'rcSheets.u.footColumnLift';
const lines = (r: { verifications: Array<{ label: string; ok: boolean; demand?: string }> }) => r.verifications.filter((v) => v.label === LABEL).map((v) => [v.ok, v.demand]);

describe.each(CODES)('#2670 a %s footing under several columns where one lifts while the total presses down', (code) => {
  const row = (d: FootingDemand) => rulesFor(code).footingRow(d, ctx, undefined, fmt);
  it.skip('known wrong result: #2670: combined: the lifting column is named, not verified, and the row fails', () => {
    const r = row({ ...col(1, 0, [act('U1', 400), act('U2', 600)]), carried: col(2, 3, [act('U1', 600), act('U2', -100)]) });
    expect(lines(r)).toEqual([[false, 'U2 (C2)']]);
    expect(r.status).toBe('fail');
    expect(r.verifications.some((v) => v.label === 'rcSheets.v.footNoCompression')).toBe(false);
  });
  it.skip('known wrong result: #2670: strip: the lifting column is named in each combination it lifts', () => {
    const r = row(groupDemand({ kind: 'strip', axis: 'x', reason: 'overlap', members: [col(1, 0, [act('U1', 600), act('U2', 500), act('U3', 500)]), col(2, 1.2, [act('U1', 600), act('U2', -50), act('U3', 400)]), col(3, 2.4, [act('U1', 600), act('U2', 500), act('U3', -1)])] }));
    expect(lines(r)).toEqual([[false, 'U2 (C2), U3 (C3)']]);
    expect(r.status).toBe('fail');
  });
  it('a combination whose net pulls up is left to the no-compression line, not named twice', () => {
    const r = row({ ...col(1, 0, [act('U1', 400), act('U2', 300)]), carried: col(2, 3, [act('U1', 600), act('U2', -300)]) });
    expect(lines(r)).toEqual([]);
  });
  it('every column pressing, however lightly, or at zero, carries no such line', () => {
    expect(lines(row({ ...col(1, 0, [act('U1', 400), act('U2', 600)]), carried: col(2, 3, [act('U1', 600), act('U2', 0)]) }))).toEqual([]);
    expect(lines(row({ ...col(1, 0, [act('U1', 400), act('U2', 600)]), carried: col(2, 3, [act('U1', 600), act('U2', 1e-3)]) }))).toEqual([]);
    expect(lines(row(col(1, 0, [act('U1', 600), act('U2', 50, 30)])))).toEqual([]);
  });
});

it.skip('known wrong result: #2670: every offered locale names the lifting column as not verified', () => {
  for (const [l, dict] of Object.entries(dicts)) expect(dict[LABEL], l).toBeTruthy();
});
