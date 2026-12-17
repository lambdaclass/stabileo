import { describe, expect, it } from 'vitest';
import { checksContext, riskFloor, underChecks } from '../review-risk';
import type { ReviewModelResponse } from '../client';
import type { SeniorItem } from '../../review/senior-review';

const review = (riskLevel: string): ReviewModelResponse => ({ findings: [], riskLevel, reviewOrder: [], riskyAssumptions: [], summary: 'ok', meta: {} as never });
const item = (status: SeniorItem['status'], title = 'x'): SeniorItem => ({ key: title, status, title, elementIds: [4] });

describe('an AI review under the app\'s checks', () => {
  it('is never lower than the checks: a failing check makes it high at least, one to review medium', () => {
    expect(underChecks(review('low'), [item('fail', 'IPE 100: utilization 1.4')])).toMatchObject({ riskLevel: 'high', raisedFrom: 'low' });
    expect(underChecks(review('low'), [item('warn')])).toMatchObject({ riskLevel: 'medium', raisedFrom: 'low' });
    expect(underChecks(review('critical'), [item('fail')])).toEqual(review('critical'));
    expect(underChecks(review('low'), [item('ok'), item('info')])).toEqual(review('low'));
    expect(riskFloor([])).toBe('low');
  });

  it('tells the model what the checks found, by member, before it concludes', () => {
    const c = checksContext([item('fail', 'IPE 100: utilization 1.4'), item('ok', 'fine')]);
    expect(c).toContain('FAIL: IPE 100: utilization 1.4');
    expect(c).toContain('[members 4');
    expect(c).not.toContain('fine');
    expect(checksContext([item('ok')])).toBe('');
  });
});
