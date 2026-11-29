import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import type { SheetCode } from '../types';
import type { FootingAction, FootingContext, FootingDemand } from '../footing-types';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const act = (combo: string, N: number, My = 0): FootingAction => ({ combo, N, Mx: 0, My, Vx: 0, Vy: 0 });
const col = (n: number, x: number, combos: FootingAction[]): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: act('D + L', 400), lateralLeftOut: 0, combos, soil: { name: 'S', allowable: 150, presumed: true },
});
const LABEL = 'rcSheets.v.footNoCompression';
const refused = (r: { status: string; verifications: Array<{ label: string; ok: boolean; demand?: string }> }, demand: string) => {
  expect(r.status).toBe('fail');
  expect(r.verifications.find((v) => v.label === LABEL)).toMatchObject({ ok: false, demand });
};
const evaluated = (r: { verifications: Array<{ label: string }> }) => expect(r.verifications.filter((v) => v.label === LABEL)).toEqual([]);

describe.each(CODES)('a %s footing under a combination with no net compression', (code) => {
  const row = (d: FootingDemand) => rulesFor(code).footingRow(d, ctx, undefined, fmt);
  it.skip('known wrong result: #2670 under one column with zero axial force and an overturning couple is not verified for it', () => {
    refused(row(col(1, 0, [act('U1', 600), act('U2', 0, 200)])), 'U2');
  });
  it.skip('known wrong result: #2670 under one column pulled up is not verified for it', () => {
    refused(row(col(1, 0, [act('U1', 600), act('U2', -20, 5)])), 'U2');
  });
  it.skip('known wrong result: #2670 combined, one column pressing as much as the other lifts, is not verified for it', () => {
    refused(row({ ...col(1, 0, [act('U1', 400), act('U2', 300)]), carried: col(2, 3, [act('U1', 600), act('U2', -300)]) }), 'U2');
  });
  it.skip('known wrong result: #2670 strip under three columns whose loads cancel is not verified for it', () => {
    refused(row(groupDemand({ kind: 'strip', axis: 'x', reason: 'overlap', members: [col(1, 0, [act('U1', 600), act('U2', 200)]), col(2, 1.2, [act('U1', 600), act('U2', -400)]), col(3, 2.4, [act('U1', 600), act('U2', 200)])] })), 'U2');
  });
  it('is verified for every combination that presses on the soil, however lightly, and one with no action at all asks nothing', () => {
    evaluated(row(col(1, 0, [act('U1', 600), act('U2', 1e-3, 0)])));
    evaluated(row(col(1, 0, [act('U1', 600), act('U2', 0)])));
    evaluated(row({ ...col(1, 0, [act('U1', 400)]), carried: col(2, 3, [act('U1', 600)]) }));
  });
});
