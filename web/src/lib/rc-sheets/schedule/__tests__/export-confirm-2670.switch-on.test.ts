import { describe, expect, it } from 'vitest';
import type { BarShape } from '../../shape';
import { scheduleOf } from '../schedule';
import { scheduleCsv, scheduleSheets } from '../exports';
import { SCHEDULE_VIEWS } from '../views';
import type { ScheduleElement } from '../pieces';

const bar = (length: number): BarShape => ({ pts: [[0, 0], [length, 0]], mandrel: 0.1, dia: 16 });
const els: ScheduleElement[] = [{ key: 'C1', name: 'C1', family: 'column', level: 'N1', pieces: [{ kind: 'column', count: 4, shape: bar(3) }] }];
const tr = (k: string) => `«${k}»`;

describe('#2670 the schedule exports carry the warning that the bending rules are assumed', () => {
  it.skip('known wrong result: #2670 a TS 500 CSV and every workbook sheet say the bending rules are assumed', () => {
    const s = scheduleOf(els, { code: 'ts500-2000' });
    expect(s.confirm).toBe('rcSheets.bbs.confirmTs500');
    for (const view of SCHEDULE_VIEWS) expect(scheduleCsv(s, tr, view)).toContain('«rcSheets.bbs.confirmTs500»');
    for (const sheet of scheduleSheets(s, tr, 'TS 500')) expect(sheet.rows.flat()).toContain('«rcSheets.bbs.confirmTs500»');
  });

  it('a code with its own bending rules adds no such line', () => {
    const s = scheduleOf(els, { code: 'cirsoc201-2025' });
    expect(scheduleCsv(s, tr)).not.toContain('confirm');
    for (const sheet of scheduleSheets(s, tr, 'CIRSOC 201')) expect(sheet.rows.flat().some((c) => String(c).includes('confirm'))).toBe(false);
  });
});
