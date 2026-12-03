import { describe, it, expect } from 'vitest';
import { count, percent, triggerLabel, channelLabel, costPer, money } from '../ads/ads-format';
import { i18n } from '../../lib/i18n';

describe('ads formatting', () => {
  it('shows a dash for what is not known, never zero', () => {
    expect(count(null)).toBe('—');
    expect(percent(null)).toBe('—');
    expect(count(0)).toBe('0');
  });

  it('words where an account came from and what asked for it', () => {
    expect(channelLabel('tiktok')).toBe('tiktok');
    expect(triggerLabel('gate.save')).not.toBe('gate.save');
    expect(triggerLabel('register.hero')).not.toBe('register.hero');
    expect(triggerLabel('something_new')).toBe('something_new');
    for (const notice of ['project_files', 'project_io']) {
      expect(triggerLabel(notice), notice).not.toBe(notice);
      expect(triggerLabel(notice), notice).not.toMatch(/_/);
    }
  });

  it('says what was spent, per currency, and what each conversion cost', () => {
    i18n.locale = 'en';
    const spend = [{ currency: 'USD', amount: '90.00' }];
    expect(money(spend)).toBe('$90.00');
    expect(money([...spend, { currency: 'ARS', amount: '1500.00' }]).replace(/\s/g, ' ')).toBe('$90.00 + ARS 1,500');
    expect(money([])).toBe('—');
    expect(costPer(spend, 45)).toBe('$2.00');
    expect(costPer(spend, 0)).toBe('∞');
    expect(costPer([], 3)).toBe('—');
  });
});
