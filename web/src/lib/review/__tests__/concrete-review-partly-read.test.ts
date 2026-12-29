import { describe, it, expect } from 'vitest';
import '../../store/index';
import type { SheetRow, SheetRows } from '../../store/rc-sheets.svelte';
import type { CheckLine } from '../../rc-sheets/types';
import { reviewFacts } from '../../ai/flow/next-step';
import { concreteFacts, concreteReviewSteps } from '../concrete-review';

const line = (label: string, ok: boolean, ratio?: number): CheckLine => ({ label: `rcSheets.v.${label}`, ok, ...(ratio === undefined ? {} : { ratio }) }) as CheckLine;
const joint = (name: string, verifications: CheckLine[], status: SheetRow['status'] = 'none') =>
  ({ family: 'punching', key: `punching:${name}`, name, status, isAdopted: true, verifications, utilization: 0, demand: { joint: {}, adjoining: [] } }) as unknown as SheetRow;
const footing = (name: string, verifications: CheckLine[], status: SheetRow['status'], isAdopted = false) =>
  ({ family: 'footing', key: `footing:${name}`, name, status, isAdopted, verifications, utilization: 0, demand: {} }) as unknown as SheetRow;
const rowsOf = (punching: SheetRow[], footings: SheetRow[]) =>
  ({ code: 'cirsoc201-2025', line: [], beam: [], column: [], wall: [], slab: [], punching, footing: footings, stair: [] }) as unknown as SheetRows;
function review(rows: SheetRows) {
  const steps = concreteReviewSteps(rows);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

describe('the review of a row the sheets cannot assess whole', () => {
  it('reports the soil a base overloads under a code with no footing design, and that the rest is unread', () => {
    const rows = rowsOf([], [
      footing('C1', [line('footBearing', true, 0.8), line('footCodeOut', false)], 'none'),
      footing('C5', [line('footBearing', false, 6.43), line('footCodeOut', false)], 'none', true),
    ]);
    expect(concreteFacts(rows)).toMatchObject({ elements: 2, verify: 0, fail: 1, notVerified: 1 });
    const items = review(rows), failed = items.find((i) => i.key === 'concrete-by-hand')!;
    expect(failed).toMatchObject({ status: 'fail', title: expect.stringContaining('C5') });
    expect(failed.title).not.toContain('C1');
    expect(items.find((i) => i.key === 'concrete-unread-none')!.title).toMatch(/C1.*C5/);
    expect(items.some((i) => i.key === 'concrete-ok')).toBe(false);
    expect(reviewFacts({ items, steelKg: null, planAreaM2: null })).toMatchObject({ toFix: 1, fails: true, partial: true });
  });

  it('reports the integrity bars missing at a joint whose punching is not supported', () => {
    const rows = rowsOf([joint('C2', [line('punchingUnsupported', false), line('punchingIntegrity', false)]), joint('C3', [line('punchingUnsupported', false), line('punchingIntegrity', true)])], []);
    expect(concreteFacts(rows)).toMatchObject({ verify: 0, fail: 1, notVerified: 1 });
    const items = review(rows);
    expect(items.find((i) => i.key === 'concrete-fails-0')).toMatchObject({ status: 'fail', title: expect.stringContaining('C2') });
    expect(items.some((i) => i.key === 'concrete-ok')).toBe(false);
  });

  it('counts footings that only overlap apart from those that verify', () => {
    const over = [line('footBearing', true, 0.5), line('footOverlap', false)];
    const rows = rowsOf([], [footing('C1', over, 'fail'), footing('C2', over, 'fail'), footing('C3', [line('footBearing', true, 0.5)], 'ok')]);
    expect(concreteFacts(rows)).toMatchObject({ elements: 3, verify: 1, fail: 0, overlap: 2, notVerified: 0 });
    expect(review(rows).map((i) => i.key)).toEqual(expect.arrayContaining(['concrete-overlap', 'concrete-coverage']));
  });
});
