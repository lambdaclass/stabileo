import { describe, it, expect } from 'vitest';
import '../../store/index';
import { t } from '../../i18n';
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

/** What the review says of the rows it does not assess whole: only what fails, never a remedy nobody worked out. */
function partly(rows: SheetRows) {
  const items = review(rows), said = items.filter((i) => i.key.startsWith('concrete-partly-'));
  for (const i of said) expect([i.status, i.why]).toEqual(['fail', undefined]);
  expect(items.map((i) => i.key).filter((k) => k.startsWith('concrete-fails-') || k === 'concrete-by-hand' || k === 'concrete-ok')).toEqual([]);
  expect(reviewFacts({ items, steelKg: null, planAreaM2: null })).toMatchObject({ toFix: said.length, fails: true, partial: true });
  return { said: said.map((i) => [i.title, i.detail]), unread: items.find((i) => i.key === 'concrete-unread-none')!.title };
}

describe('the review of a row the sheets cannot assess whole', () => {
  const [OUT, FOOTINGS, JOINTS, FAILS] = [line('footCodeOut', false), t('rcSheets.family.footing'), t('rcSheets.family.punching'), t('rcSheets.status.fail')];

  it.each([['adopted', true], ['proposed', false]] as const)('names the soil an %s base overloads under a code with no footing design, and no other bars or section', (_, adopted) => {
    const rows = rowsOf([], [
      footing('C1', [line('footBearing', true, 0.8), OUT], 'none'),
      footing('C5', [line('footBearing', false, 6.43), OUT], 'none', adopted),
    ]);
    expect(concreteFacts(rows)).toMatchObject({ elements: 2, verify: 0, fail: 1, notVerified: 1 });
    const { said, unread } = partly(rows);
    expect(said).toEqual([[`${FOOTINGS}: C5. ${FAILS}`, t('rcSheets.v.footBearing')]]);
    expect(unread).toMatch(/C1.*C5/);
  });

  it('names the property line a base crosses', () => {
    const { said } = partly(rowsOf([], [footing('C2', [line('footBearing', true, 0.5), line('footBetweenLines', false), OUT], 'none')]));
    expect(said).toEqual([[`${FOOTINGS}: C2. ${FAILS}`, t('rcSheets.v.footBetweenLines')]]);
  });

  it('names the integrity bars missing at a joint whose punching is not supported', () => {
    const rows = rowsOf([joint('C2', [line('punchingUnsupported', false), line('punchingIntegrity', false)]), joint('C3', [line('punchingUnsupported', false), line('punchingIntegrity', true)])], []);
    expect(concreteFacts(rows)).toMatchObject({ verify: 0, fail: 1, notVerified: 1 });
    const { said, unread } = partly(rows);
    expect(said).toEqual([[`${JOINTS}: C2. ${FAILS}`, t('rcSheets.v.punchingIntegrity')]]);
    expect(unread).toMatch(/C2.*C3/);
  });

  it('leaves unread the rest of overlapping bases under a code with no footing design', () => {
    const over = [line('footBearing', true, 0.5), OUT, line('footOverlap', false)];
    const rows = rowsOf([], [footing('C1', over, 'fail'), footing('C2', over, 'fail')]);
    expect(concreteFacts(rows)).toMatchObject({ elements: 2, verify: 0, fail: 2, notVerified: 0 });
    expect(concreteFacts(rows)).not.toHaveProperty('overlap');
    const { said, unread } = partly(rows);
    expect(said).toEqual([[`${FOOTINGS}: C1, C2. ${FAILS}`, t('rcSheets.v.footOverlap')]]);
    expect(unread).toMatch(/C1.*C2/);
  });

  it('says the section or its bars fall short only of a row it assesses whole', () => {
    const items = review(rowsOf([], [footing('C1', [line('footBearing', false, 1.2)], 'fail', true)]));
    expect(items.find((i) => i.key === 'concrete-by-hand')?.why).toBe(t('review.rc.byHandWhy'));
    expect(items.some((i) => i.key.startsWith('concrete-partly-'))).toBe(false);
  });

  it('counts footings that only overlap apart from those that verify', () => {
    const over = [line('footBearing', true, 0.5), line('footOverlap', false)];
    const rows = rowsOf([], [footing('C1', over, 'fail'), footing('C2', over, 'fail'), footing('C3', [line('footBearing', true, 0.5)], 'ok')]);
    expect(concreteFacts(rows)).toMatchObject({ elements: 3, verify: 1, fail: 0, overlap: 2, notVerified: 0 });
    expect(review(rows).map((i) => i.key)).toEqual(expect.arrayContaining(['concrete-overlap', 'concrete-coverage']));
  });
});
