import { describe, expect, it } from 'vitest';
import type { BarShape } from '../../shape';
import { scheduleOf } from '../schedule';
import { scheduleBvbs } from '../exports';
import type { ScheduleElement } from '../pieces';

const bar = (length: number, dia = 16): BarShape => ({ pts: [[0, 0], [length, 0]], mandrel: 0.1, dia });
const el = (key: string, name: string, level: string, length: number): ScheduleElement => ({ key, name, family: 'column', level, pieces: [{ kind: 'column', count: 4, shape: bar(length) }] });
const head = { project: 'P', index: '0', grade: 'ADN 420' };
const records = (bvbs: string) => bvbs.split('\r\n').filter(Boolean).map((r) => ({ plan: /@r([^@]*)@/.exec(r)![1]!, mark: /@p([^@]*)@/.exec(r)![1]!, length: Number(/@l(\d+)@/.exec(r)![1]) }));

describe('#2670 every BVBS record names one fabricated bar', () => {
  it.skip.each([
    ['N1', 'N2'],
    ['1º', '1ª'],
  ])('known wrong result: #2670 two columns named C1 on levels %s and %s get distinct plan and mark pairs', (a, b) => {
    const s = scheduleOf([el('column:1:0', 'C1', a, 3), el('column:1:1', 'C1', b, 3.5)], { code: 'cirsoc201-2025', scope: 'element' });
    const rs = records(scheduleBvbs(s, head));
    expect(rs).toHaveLength(2);
    expect(rs.map((r) => r.mark)).toEqual(['A', 'A']);
    expect(new Set(rs.map((r) => `${r.plan}|${r.mark}`)).size).toBe(2);
    expect(rs.map((r) => r.length).sort()).toEqual([3000, 3500]);
  });

  it.skip('known wrong result: #2670 names that agree in their first 30 characters stay apart', () => {
    const long = 'C'.repeat(40);
    const s = scheduleOf([el('k1', long, 'N1', 3), el('k2', long + 'X', 'N1', 3.5)], { code: 'cirsoc201-2025', scope: 'element' });
    const rs = records(scheduleBvbs(s, head));
    expect(new Set(rs.map((r) => `${r.plan}|${r.mark}`)).size).toBe(rs.length);
  });

  it('a project-wide mark keeps one record per mark', () => {
    const s = scheduleOf([el('column:1:0', 'C1', 'N1', 3), el('column:1:1', 'C1', 'N2', 3.5)], { code: 'cirsoc201-2025', scope: 'project' });
    const rs = records(scheduleBvbs(s, head));
    expect(new Set(rs.map((r) => r.mark)).size).toBe(2);
  });
});
