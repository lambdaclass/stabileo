import { describe, expect, it } from 'vitest';
import type { CheckRow } from '../../../design-contract';
import { klr } from '../aisc-slenderness';
import { nch427Rows, nchClause } from '../nch427';

const row = (clause: string, kind: string, ratio: number): CheckRow => ({
  code: 'aisc-360', edition: '2022', clause, title: kind, titleKey: `steelSheet.check.${kind}`, inputs: [], demand: 10, capacity: 20, unit: 'kN', ratio, status: 'ok',
});
const IPE200 = { Fy: 250, Fu: 400, E: 200000, A: 28.5e-4, Iz: 1943e-8, Iy: 142e-8, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085, L: 4, Lb: 4 } as never;
const with_ = (over: object) => ({ ...(IPE200 as object), ...over }) as never;

describe('NCh 427/1:2016 over AISC 360-10', () => {
  it('sections with a point, shear as 360-10 numbers it, equations as printed', () => {
    expect(['D2', 'E3', 'F6', 'G2.1(a)', 'G2.2', 'G3', 'G4', 'G6', 'H1-1a', undefined].map(nchClause)).toEqual(['D.2', 'E.3', 'F.6', 'G.2.1(a)', 'G.3', 'G.4', 'G.5', 'G.7', 'H1-1a', '']);
  });

  it('KL/r about the worse axis, with the length and factor of each', () => {
    const rx = Math.sqrt(1943e-8 / 28.5e-4), ry = Math.sqrt(142e-8 / 28.5e-4);
    expect(klr(IPE200)).toBeCloseTo(4 / ry, 9);
    expect(klr(with_({ Ky: 0.5, Ly: 2 }))).toBeCloseTo(Math.max(4 / rx, 1 / ry), 9);
    expect(klr(with_({ shape: 'L' }))).toBeNull();
  });

  it('E.2 fails a compressed member past 200 whatever its strength, and is silent without compression', () => {
    const rows = nch427Rows([row('E3', 'compression', 0.1), row('F2', 'flexureStrong', 0.2)], { inputs: [with_({ L: 5 })] });
    expect(rows.map((r) => [r.code, r.clause, r.status])).toEqual([['nch-427-1', 'E.3', 'ok'], ['nch-427-1', 'E.2', 'fail'], ['nch-427-1', 'F.2', 'ok']]);
    expect(rows[1]!.ratio!).toBeCloseTo(5 / Math.sqrt(142e-8 / 28.5e-4) / 200, 9);
    expect(nch427Rows([row('E3', 'compression', 0.1)], { inputs: [IPE200] })[1]).toMatchObject({ clause: 'E.2', capacity: 200, status: 'ok' });
    expect(nch427Rows([row('D2', 'tension', 0.1)], { inputs: [with_({ L: 9 })] })).toHaveLength(1);
  });

  it('holds what 360-22 rewrote, and the interaction with it', () => {
    const rows = nch427Rows([row('E7', 'compression', 0.4), row('F2', 'flexureStrong', 0.6), row('H1-1a', 'interaction', 0.8)], { inputs: [] });
    expect(rows.map((r) => [r.clause, r.status])).toEqual([['E.7', 'unsupported'], ['F.2', 'ok'], ['H1-1a', 'unsupported']]);
    expect(rows[0]!.derivationMessages).toEqual([{ key: 'steelSheet.nch427.held', params: { clause: 'E.7', aisc: 'E7' } }]);
  });
});
