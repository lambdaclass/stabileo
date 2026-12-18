import { describe, expect, it } from 'vitest';
import type { CheckRow } from '../../../design-contract';
import { nsrClause, nsrRows } from '../nsr10-f2';

const row = (clause: string, kind: string, ratio: number, keys: Array<[string, Record<string, unknown>?]> = []): CheckRow => ({
  code: 'aisc-360', edition: '2022', clause, title: kind, titleKey: `steelSheet.check.${kind}`, inputs: [], demand: 10, capacity: 20, unit: 'kN', ratio, status: 'ok',
  derivationMessages: keys.map(([key, params]) => ({ key, ...(params ? { params } : {}) })) as never,
});

describe('NSR-10 F.2 numbering of AISC 360 clauses', () => {
  it('chapters D to H are F.2.4 to F.2.8, equations keep their number', () => {
    expect(['D2', 'E3', 'E4', 'F2', 'F6', 'F7', 'F8', 'H1-1a', 'H1-1b', 'H2', 'G2.1(a)', 'F2-6'].map(nsrClause)).toEqual([
      'F.2.4.2', 'F.2.5.3', 'F.2.5.4', 'F.2.6.2', 'F.2.6.6', 'F.2.6.7', 'F.2.6.8', 'F.2.8.1-1a', 'F.2.8.1-1b', 'F.2.8.2', 'F.2.7.2.1(a)', 'F.2.6.2-6',
    ]);
  });
  it('shear as 360-10 numbers it: 360-22 G2.2 and G3 to G7 are F.2.7.3 and F.2.7.4 to F.2.7.8', () => {
    expect(['G3', 'G4', 'G5', 'G6', 'G7'].map(nsrClause)).toEqual(['F.2.7.4', 'F.2.7.5', 'F.2.7.6', 'F.2.7.7', 'F.2.7.8']);
    expect(['G2.2', 'G2.2(a)', 'G2.1(b)'].map(nsrClause)).toEqual(['F.2.7.3', 'F.2.7.3(a)', 'F.2.7.2.1(b)']);
  });
});

describe('NSR-10 F.2 rows', () => {
  it('a compact I member keeps every ratio, under the NSR clause, with the basis said first', () => {
    const rows = nsrRows([row('E3', 'compression', 0.4), row('F2', 'flexureStrong', 0.6), row('G2.1', 'shear', 0.2, [['a360.g.aiscRolled']]), row('H1-1a', 'interaction', 0.8)]);
    expect(rows.map((r) => [r.code, r.edition, r.clause, r.ratio, r.status])).toEqual([
      ['nsr-10-f', '2010', 'F.2.5.3', 0.4, 'ok'], ['nsr-10-f', '2010', 'F.2.6.2', 0.6, 'ok'], ['nsr-10-f', '2010', 'F.2.7.2.1', 0.2, 'ok'], ['nsr-10-f', '2010', 'F.2.8.1-1a', 0.8, 'ok'],
    ]);
    expect(rows[0]!.derivationMessages![0]).toEqual({ key: 'steelSheet.nsr.basis', params: { clause: 'F.2.5.3', aisc: 'E3' } });
    expect(rows[2]!.derivationMessages![1]!.key).toBe('a360.g.aiscRolled');
  });

  it('slender elements in compression (E7) are held, and the interaction with them', () => {
    const rows = nsrRows([row('E7', 'compression', 0.4), row('F2', 'flexureStrong', 0.6), row('H1-1a', 'interaction', 0.8)]);
    expect(rows.map((r) => [r.clause, r.ratio, r.status])).toEqual([['F.2.5.7', null, 'unsupported'], ['F.2.6.2', 0.6, 'ok'], ['F.2.8.1-1a', null, 'unsupported']]);
    expect(rows[0]!.derivationMessages).toEqual([{ key: 'steelSheet.nsr.held', params: { clause: 'F.2.5.7', aisc: 'E7' } }]);
    expect(rows[0]!.demand).toBeUndefined();
  });

  it('angles, tees and slender webs in flexure are held; a held shear leaves the interaction alone', () => {
    for (const c of ['F4', 'F5', 'F9', 'F10', 'F11', 'E5', 'E6', 'G3']) expect(nsrRows([row(c, 'flexureStrong', 0.5)])[0]!.status, c).toBe('unsupported');
    const rows = nsrRows([row('G3', 'shear', 0.3), row('H1-1a', 'interaction', 0.8)]);
    expect(rows[1]!.status).toBe('ok');
  });

  it('E4 of a doubly symmetric shape stays; its flexural-torsional cases are held', () => {
    expect(nsrRows([row('E4', 'compression', 0.5, [['a360.e.e4Torsional'], ['a360.e.e4Fcr']])])[0]!.status).toBe('ok');
    expect(nsrRows([row('E4', 'compression', 0.5, [['a360.e.e4Ftb']])])[0]!.status).toBe('unsupported');
  });

  it('F7 boxes stay unless the 2016 web local buckling or lateral-torsional buckling enters', () => {
    expect(nsrRows([row('F7', 'flexureStrong', 0.5, [['a360.f.boxFlange']])])[0]!.status).toBe('ok');
    expect(nsrRows([row('F7', 'flexureStrong', 0.5, [['a360.f.boxLtb']])])[0]!.status).toBe('unsupported');
    expect(nsrRows([row('F7', 'flexureStrong', 0.5, [['a360.f.boxWlb']])])[0]!.status).toBe('unsupported');
  });

  it('a web between 1.10·√(5·E/Fy) and 1.10·√(5.34·E/Fy): Cv = 1 in 360-22, less in 360-10, so held', () => {
    const lim = 1.1 * Math.sqrt((5.34 * 200000) / 250);
    const at = (htw: number) => nsrRows([row('G2.1', 'shear', 0.3, [['a360.g.aiscCv1', { htw, lim, Cv1: 1 }]])])[0]!.status;
    expect(at(1.1 * Math.sqrt((5 * 200000) / 250) - 0.1)).toBe('ok');
    expect(at(1.1 * Math.sqrt((5 * 200000) / 250) + 0.1)).toBe('unsupported');
  });
});
