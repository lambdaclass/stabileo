import { describe, it, expect } from 'vitest';
import { count, percent, triggerLabel, channelLabel, costPer, money, decimalAmount, syncWaitMinutes, campaignLabel, countryLabel, unattributedShare } from '../ads/ads-format';
import fc from 'fast-check';
import { i18n, setLocale } from '../../lib/i18n';
import { LOCALE_NAMES } from '../../lib/i18n/offered';

describe('ads formatting', () => {
  it('shows a dash for what is not known, never zero', () => {
    expect(count(null)).toBe('—');
    expect(percent(null)).toBe('—');
    expect(count(0)).toBe('0');
  });

  it('words where an account came from and what asked for it', () => {
    expect(channelLabel('tiktok')).toBe('TikTok');
    expect(channelLabel('x')).toBe('X');
    expect(channelLabel('billboard')).toBe('billboard');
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

  it('sends an amount typed with a decimal comma as the backend reads it', () => {
    expect(decimalAmount(' 12,50 ')).toBe('12.50');
    expect(decimalAmount('12.5')).toBe('12.5');
    expect(decimalAmount('90')).toBe('90');
  });

  it('says how long Meta asked to wait, until the wait is over', () => {
    const now = Date.parse('2026-12-03T12:00:00Z');
    const refused = { at: '2026-12-03T11:50:00Z', ok: false, error: 'Too many calls', rate_limited: true, retry_after_minutes: 28, retry_at: '2026-12-03T12:18:00Z' };
    expect(syncWaitMinutes(refused, now)).toBe(18);
    expect(syncWaitMinutes(refused, now + 17.5 * 60_000)).toBe(1);
    expect(syncWaitMinutes(refused, now + 18 * 60_000)).toBeNull();
    expect(syncWaitMinutes({ at: refused.at, ok: false, error: 'HTTP 400' }, now)).toBeNull();
    expect(syncWaitMinutes({ at: refused.at, ok: true, lines: 3 }, now)).toBeNull();
    expect(syncWaitMinutes(null, now)).toBeNull();
  });

  it('names the X campaigns by their ad manager ids and drops the tag Meta appends', () => {
    expect(campaignLabel('x', 'x-en')).toBe('X · EN · pwvhx');
    expect(campaignLabel('x', 'X-PT')).toBe('X · PT · pwvhz');
    expect(campaignLabel('x', 'stabileo-en')).toBe('X · EN · pttvx (paused)');
    expect(campaignLabel('meta', 'stabileo-en')).toBe('stabileo-en');
    expect(campaignLabel('meta', 'Stabileo  · Stabileo ads 2026-12 · EN (30/day) [gos:161e69d7-9555]')).toBe('Stabileo · Stabileo ads 2026-12 · EN (30/day)');
  });

  it('names countries and counts what came with no origin', () => {
    expect(countryLabel('unknown')).not.toBe('unknown');
    expect(countryLabel('IN').length).toBeGreaterThan(2);
    expect(unattributedShare([])).toBeNull();
    expect(unattributedShare([{ channel: 'meta', accounts: 6 }, { channel: 'direct', accounts: 3 }, { channel: 'unknown', accounts: 1 }])).toBe(0.4);
  });

  it('cleans odd campaign names, and keeps the ones it has nothing better for', () => {
    expect(campaignLabel('meta', '')).toBe('—');
    expect(campaignLabel('meta', '   ')).toBe('—');
    expect(campaignLabel('meta', '[gos:1]')).toBe('[gos:1]');
    expect(campaignLabel('meta', 'Launch [gos:1] [gos:2]')).toBe('Launch');
    expect(campaignLabel('meta', 'Launch [gos:1] EN')).toBe('Launch [gos:1] EN');
    const hostile = '[gos:'.repeat(50_000);
    const began = performance.now();
    expect(campaignLabel('meta', hostile)).toBe(hostile);
    expect(performance.now() - began).toBeLessThan(500);
    expect(campaignLabel('x', '  X-En [gos:1]')).toBe('X · EN · pwvhx');
  });

  it('names every campaign, and naming it twice changes nothing', () => {
    const part = fc.oneof(fc.string(), fc.constantFrom('x-en', 'X-ES', 'x-pt', 'stabileo-en', ' ', '  ', '[gos:', ']', '[gos:1]', '[gos:]', '\n', '\t'));
    const name = fc.array(part, { maxLength: 6 }).map((parts) => parts.join(''));
    fc.assert(fc.property(fc.constantFrom('x', 'meta', 'google', ''), name, (channel, campaign) => {
      const once = campaignLabel(channel, campaign);
      expect(once.trim()).not.toBe('');
      expect(campaignLabel(channel, once)).toBe(once);
    }), { numRuns: 2000 });
  });

  it('keeps the share with no origin between none and all', () => {
    const channel = fc.record({ channel: fc.constantFrom('direct', 'unknown', 'meta', 'x', 'google', 'other'), accounts: fc.nat(1_000_000) });
    fc.assert(fc.property(fc.array(channel), (channels) => {
      const share = unattributedShare(channels);
      if (channels.every((c) => c.accounts === 0)) {
        expect(share).toBeNull();
        return;
      }
      expect(share).toBeGreaterThanOrEqual(0);
      expect(share).toBeLessThanOrEqual(1);
    }));
  });

  it('names a country in every language, and a code that is none as it came', () => {
    const before = i18n.locale;
    try {
      for (const locale of Object.keys(LOCALE_NAMES)) {
        setLocale(locale as typeof before);
        expect(countryLabel('AR').length, locale).toBeGreaterThan(2);
        expect(countryLabel('unknown'), locale).not.toMatch(/^(unknown|admin\..*|)$/);
        for (const odd of ['ZZZZ', '1', '??', 'A']) expect(countryLabel(odd), locale).toBe(odd);
      }
    } finally {
      setLocale(before);
    }
  });
});
