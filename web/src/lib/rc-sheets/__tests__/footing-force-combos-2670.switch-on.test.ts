import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import type { SheetCode } from '../types';
import type { FootingAction, FootingContext, FootingDemand, PileSpec } from '../footing-types';

const fmt = makeFmt('.');
const CODES: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'full', diameters: [10, 12, 16, 20, 25], columnBars: { count: 4, dia: 16, tension: false }, second: { columnBars: { count: 4, dia: 16, tension: false } } };
const spec: PileSpec = { diameter: 0.5, length: 12, capacity: 600, source: 'presumed', efficiency: 0.7 };
const act = (combo: string, N: number): FootingAction => ({ combo, N, Mx: 0, My: 0, Vx: 0, Vy: 0 });
const col = (n: number, x: number, N: number, combos: string[], over: Partial<FootingDemand> = {}): FootingDemand => ({
  key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.3, h: 0.3 },
  service: act('D + L', N), lateralLeftOut: 0, combos: combos.map((k) => act(k, 1.4 * N)),
  soil: { name: 'S', allowable: 150, presumed: true }, ...over,
});
const strip = (a: string[], b: string[], c: string[]) => groupDemand({ kind: 'strip', axis: 'x', reason: 'overlap', members: [col(1, 0, 600, a), col(2, 1.2, 600, b), col(3, 2.4, 600, c)] });
const pair = (a: string[], b: string[], over: Partial<FootingDemand> = {}) => ({ ...col(1, 0, 400, a, over), carried: col(2, 3, 600, b, over) });

const withheld = (r: { status: string; verifications: Array<{ label: string; ok: boolean; demand?: string }> }, label: string, demand?: string) => {
  expect(r.status).toBe('fail');
  expect(r.verifications.find((v) => v.label === label)).toMatchObject({ ok: false, ...(demand ? { demand } : {}) });
};
const read = (r: { verifications: Array<{ label: string }> }) =>
  expect(r.verifications.filter((v) => v.label === 'rcSheets.v.noForceCombos' || v.label === 'rcSheets.v.forcesMissing')).toEqual([]);

describe.each(CODES)('a %s footing', (code) => {
  const row = rulesFor(code).footingRow;
  it.skip('known wrong result: #2670 under one column that read no factored combination is withheld', () => {
    withheld(row(col(1, 0, 400, []), ctx, undefined, fmt), 'rcSheets.v.noForceCombos');
  });
  it.skip('known wrong result: #2670 combined under two columns, the second lacking a combination, names it missing', () => {
    withheld(row(pair(['U1', 'U2'], ['U1']), ctx, undefined, fmt), 'rcSheets.v.forcesMissing', 'U2');
  });
  it.skip('known wrong result: #2670 strip under three columns keeps a combination only a later column read, and names it missing', () => {
    withheld(row(strip(['U1'], ['U1', 'U2'], ['U1']), ctx, undefined, fmt), 'rcSheets.v.forcesMissing', 'U2');
  });
  it.skip('known wrong result: #2670 pile cap under two columns with disjoint combinations is withheld', () => {
    withheld(row(pair(['U1'], ['U2'], { piles: spec }), ctx, undefined, fmt), 'rcSheets.v.forcesMissing', 'U1, U2');
  });
  it('with every combination read by every column is not withheld for forces', () => {
    read(row(col(1, 0, 400, ['U1']), ctx, undefined, fmt));
    read(row(pair(['U1', 'U2'], ['U2', 'U1']), ctx, undefined, fmt));
    read(row(strip(['U1', 'U2'], ['U1', 'U2'], ['U2', 'U1']), ctx, undefined, fmt));
    read(row(pair(['U1'], ['U1'], { piles: spec }), ctx, undefined, fmt));
  });
});
