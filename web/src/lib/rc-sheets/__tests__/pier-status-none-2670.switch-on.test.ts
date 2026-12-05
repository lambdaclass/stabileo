import { describe, expect, it } from 'vitest';
import { verticalPiers } from '../vertical-list';
import type { ColumnRow } from '../column-row';
import type { WallRow } from '../wall-row';
import type { RowStatus } from '../types';

const col = (status: RowStatus) => ({ family: 'column', key: 'column:C1:N0', name: 'C1', level: 'N0', status, verifications: [], pier: { key: 'p', name: 'M1 + C1', walls: ['M1'], host: 'wall:M1:N0' } }) as unknown as ColumnRow;
const wall = (status: RowStatus, ok = true) => ({ family: 'wall', key: 'wall:M1:N0', name: 'M1', level: 'N0', status, verifications: [], pier: { key: 'p', name: 'M1 + C1', ratio: 0.6, ok, combo: 'U1', columns: [] } }) as unknown as WallRow;
const statusOf = (c: RowStatus, w: RowStatus, ok = true) => verticalPiers([col(c)], [wall(w, ok)])[0]!.status;

describe('a pier with a member that has no verdict', () => {
  it('has no verdict either', () => {
    expect(statusOf('none', 'ok')).toBe('none');
    expect(statusOf('ok', 'none')).toBe('none');
    expect(statusOf('warn', 'none')).toBe('none');
  });

  it('still fails where a member or its own check fails', () => {
    expect(statusOf('none', 'fail')).toBe('fail');
    expect(statusOf('none', 'ok', false)).toBe('fail');
  });

  it('keeps ok and warn where every member has a verdict', () => {
    expect(statusOf('ok', 'ok')).toBe('ok');
    expect(statusOf('warn', 'warn')).toBe('warn');
    expect(statusOf('ok', 'warn')).toBe('ok');
  });
});
