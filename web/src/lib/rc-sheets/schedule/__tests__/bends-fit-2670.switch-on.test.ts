import { describe, expect, it } from 'vitest';
import { uBar, type BarShape } from '../../shape';
import { scheduleOf } from '../schedule';
import type { ScheduleElement } from '../pieces';
import { fabricationIssue, fabricationReady, scheduleBvbs } from '../exports';

const head = { project: 'P', index: 'a', grade: 'B500B' };
const wall = (shape: BarShape): ScheduleElement[] => [{ key: 'wall:M1', name: 'M1', family: 'wall', level: 'N1', pieces: [{ kind: 'ubar', count: 10, shape }] }];
const ready = (shape: BarShape) => {
  const s = scheduleOf(wall(shape), { code: 'cirsoc201-2025' });
  return { s, ok: fabricationReady(s) };
};

describe('#2670 a U-bar whose two bends do not fit on its back', () => {
  const r = (0.096 + 0.016) / 2;

  it.skip('known wrong result: #2670 a 150 mm wall\'s Ø16 U-bar, 84 mm between legs on a 96 mm mandrel, is refused for fabrication', () => {
    const { s, ok } = ready(uBar(0.084, 0.3, 16, 0.096));
    expect(ok).toBe(false);
    expect(fabricationIssue(s)).toBe('rcSheets.bbs.unbendable');
    expect(() => scheduleBvbs(s, head)).toThrow('rcSheets.bbs.unbendable');
  });

  it.skip('known wrong result: #2670 is refused just under two radii and accepted at two', () => {
    expect(ready(uBar(2 * r - 1e-4, 0.3, 16, 0.096)).ok).toBe(false);
    expect(ready(uBar(2 * r, 0.3, 16, 0.096)).ok).toBe(true);
  });

  it.skip('known wrong result: #2670 is refused when a leg is shorter than its bend\'s radius', () => {
    expect(ready(uBar(0.2, r - 1e-4, 16, 0.096)).ok).toBe(false);
  });

  it('a U-bar that fits is exported', () => {
    const { s, ok } = ready(uBar(0.2, 0.3, 16, 0.096));
    expect(ok).toBe(true);
    expect(fabricationIssue(s)).toBeNull();
    expect(scheduleBvbs(s, head)).toContain('BF2D');
  });
});
