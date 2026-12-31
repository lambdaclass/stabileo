import { describe, expect, it } from 'vitest';
import { policyChanges } from '../policy-changes';

const saved = { refund_reach: 'undecided', tax_category: 'undecided', top_ups: 'plan_exhausted', welcome_expiry_days: null, origin_priority: ['promo', 'purchase'] };

describe('the policy form', () => {
  it('sends only what changed, so deciding one rule does not send the other back undecided', () => {
    expect(policyChanges(saved, { ...saved })).toEqual({});
    expect(policyChanges(saved, { ...saved, refund_reach: 'lot_only' })).toEqual({ refund_reach: 'lot_only' });
  });

  it('reads the days as a number, and an empty field as none', () => {
    expect(policyChanges(saved, { ...saved, welcome_expiry_days: '30' })).toEqual({ welcome_expiry_days: 30 });
    expect(policyChanges({ ...saved, welcome_expiry_days: 30 }, { ...saved, welcome_expiry_days: '' })).toEqual({ welcome_expiry_days: null });
  });
});
