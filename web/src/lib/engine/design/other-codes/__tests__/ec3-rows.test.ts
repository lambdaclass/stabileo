import { describe, it, expect } from 'vitest';
import { ec3Rows } from '../steel-codes';

const ok = (ratio: number) => ({ demand: ratio * 100, capacity: 100, ratio, pass: ratio <= 1, clause: '6.3.2' });

describe('the EN 1993-1-1 rows of the steel sheets', () => {
  it('reads an interaction refused for the tension it combines as not evaluated, never as a failure', () => {
    const rows = ec3Rows({
      tension: { demand: 40, capacity: 0, ratio: null, pass: false, clause: '6.2.3', notEvaluated: { key: 'ec3.netSection' } },
      flexureY: ok(0.63),
      interaction: { demand: 0, capacity: 0, ratio: null, pass: false, clause: '6.3.3', notEvaluated: { key: 'ec3.netSection' } },
    });
    expect(rows.map((r) => [r.title, r.status, r.ratio])).toEqual([
      ['Tension', 'unsupported', null], ['Flexure, strong axis', 'ok', 0.63], ['Axial and flexure', 'unsupported', null],
    ]);
  });

  it('leaves out of the verdict a refusal where nothing loads the check', () => {
    const [shear] = ec3Rows({ shear: { demand: 0, capacity: 0, ratio: 0, pass: true, clause: '6.2.6', notEvaluated: { key: 'ec3.shearBuckling' } } });
    expect(shear!.status).toBe('ok');
  });
});
