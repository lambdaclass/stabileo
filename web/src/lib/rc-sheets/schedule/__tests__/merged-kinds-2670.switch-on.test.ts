import { describe, expect, it } from 'vitest';
import { hookedStraight, type BarShape } from '../../shape';
import { scheduleOf } from '../schedule';
import type { ScheduleElement } from '../pieces';
import { scheduleView } from '../views';
import { scheduleCsv } from '../exports';
import { scheduleTables } from '../../plans/schedule-table';
import { makeFmt } from '../../format';

const bar = (len: number): BarShape => hookedStraight(0, len, 0, 16, 0.096, [false, false], 1, 0);
const tr = (k: string) => k;
const beam = (key: string, support: number, span: number): ScheduleElement => ({ key, name: key, family: 'beam', level: 'N1', pieces: [
  { kind: 'support', count: support, shape: bar(2.4) }, { kind: 'span', count: span, shape: bar(2.4) }, { kind: 'continuous', count: 2, shape: bar(6) },
] });

describe('#2670 equal support and span bars in one beam', () => {
  it('share a mark and keep each use with its count', () => {
    const s = scheduleOf([beam('line:V1', 2, 3)], { code: 'cirsoc201-2025' });
    const row = s.rows.find((r) => r.shape.pts[1]![0] === 2.4)!;
    expect(row.total).toBe(5);
    expect(row.kinds).toEqual([{ kind: 'support', count: 2 }, { kind: 'span', count: 3 }]);
    for (const v of ['element', 'unified'] as const) {
      const r = scheduleView(s, v).groups[0]!.rows.find((x) => x.key === row.key)!;
      expect(r.kinds).toEqual(['support', 'span']);
    }
    const csv = scheduleCsv(s, tr, 'element').split('\n').find((l) => l.includes('rcSheets.line.kind.support'))!;
    expect(csv).toContain('rcSheets.line.kind.span');
    const written = scheduleTables('k', 't', s.rows, () => 'LONG', { scale: 20, fmt: makeFmt('.'), tr }, 'g').flatMap((d) => d.primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : []))).join('').replaceAll(' ', '');
    expect(written).toContain('rcSheets.line.kind.support×2rcSheets.line.kind.span×3');
  });

  it('do not group with a beam that splits them differently', () => {
    const s = scheduleOf([beam('line:V1', 2, 3), beam('line:V2', 3, 2)], { code: 'cirsoc201-2025' });
    expect(new Set(s.rows.map((r) => r.element))).toEqual(new Set(['line:V1', 'line:V2']));
  });

  it('a mark of one use keeps that use alone', () => {
    const s = scheduleOf([beam('line:V1', 2, 0)], { code: 'cirsoc201-2025' });
    expect(s.rows.map((r) => r.kind)).toEqual(['support', 'continuous']);
    expect(s.rows.every((r) => r.perElement === 2)).toBe(true);
  });
});
