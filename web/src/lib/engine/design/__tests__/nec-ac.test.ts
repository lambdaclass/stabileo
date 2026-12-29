import { describe, expect, it } from 'vitest';
import type { CheckRow } from '../../../design-contract';
import { necAcRows, necClause } from '../nec-ac';

const row = (clause: string, kind: string, ratio: number): CheckRow => ({
  code: 'aisc-360', edition: '2022', clause, title: kind, titleKey: `steelSheet.check.${kind}`, inputs: [], demand: 10, capacity: 20, unit: 'kN', ratio, status: 'ok',
});

describe('NEC-SE-AC over AISC 360-10', () => {
  it('cites AISC 360-10, with shear as that edition numbers it', () => {
    expect(['D2', 'E3', 'G2.1(a)', 'G2.2', 'G4', 'H1-1a', undefined].map(necClause))
      .toEqual(['AISC 360-10 D2', 'AISC 360-10 E3', 'AISC 360-10 G2.1(a)', 'AISC 360-10 G3', 'AISC 360-10 G5', 'AISC 360-10 H1-1a', '']);
  });

  it('keeps what both editions say alike and holds what 360-22 rewrote, with the interaction', () => {
    const rows = necAcRows([row('E7', 'compression', 0.4), row('F2', 'flexureStrong', 0.6), row('H1-1a', 'interaction', 0.8)]);
    expect(rows.map((r) => [r.code, r.edition, r.clause, r.status, r.ratio])).toEqual([
      ['nec-se-ac', '2015', 'AISC 360-10 E7', 'unsupported', null], ['nec-se-ac', '2015', 'AISC 360-10 F2', 'ok', 0.6], ['nec-se-ac', '2015', 'AISC 360-10 H1-1a', 'unsupported', null],
    ]);
  });
});
