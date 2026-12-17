import { describe, expect, it } from 'vitest';
import { chartBuckets, fillDays, type DayCounts } from '../chart-buckets';
import { DEFAULT_QUERY, parseQuery, toParams, toSearch } from '../list-query';
import { costEach, ratio } from '../ads/ads-format';
import { usersQueryString } from '../../lib/api/admin';

const day = (i: number, n: Partial<DayCounts> = {}): DayCounts => ({
  day: new Date(Date.UTC(2026, 10, 1) + i * 86_400_000).toISOString().slice(0, 10),
  signups: 1,
  active: i,
  visits: 2,
  solving: 1,
  ...n,
});

describe('the chart', () => {
  it('shows days up to 120 and weeks past that: sums for what happened, the last day for active accounts', () => {
    const short = Array.from({ length: 120 }, (_, i) => day(i));
    expect(chartBuckets(short)).toEqual({ buckets: short, weekly: false });

    const { buckets, weekly } = chartBuckets(Array.from({ length: 121 }, (_, i) => day(i)));
    expect(weekly).toBe(true);
    expect(buckets).toHaveLength(18);
    expect(buckets[0]).toEqual({ day: '2026-11-01', signups: 7, visits: 14, solving: 7, active: 6 });
    expect(buckets[17]).toEqual({ day: day(119).day, signups: 2, visits: 4, solving: 2, active: 120 });
  });

  it('has every day of the span, zero where nothing was counted', () => {
    const days = fillDays('2026-11-29', '2026-12-02', new Map([['2026-12-01', { signups: 3 }]]));
    expect(days.map((d) => [d.day, d.signups, d.active])).toEqual([
      ['2026-11-29', 0, 0],
      ['2026-11-30', 0, 0],
      ['2026-12-01', 3, 0],
      ['2026-12-02', 0, 0],
    ]);
  });
});

describe('the users list by category', () => {
  it('reads and writes the category in the address, and asks the API with the definition', () => {
    const q = parseQuery('?cat=dormant');
    expect(q.category).toBe('dormant');
    expect(toSearch(q)).toBe('?cat=dormant');
    expect(parseQuery('?cat=vip').category).toBe('all');
    expect(toSearch(DEFAULT_QUERY)).toBe('');

    const params = toParams(q, { min_days: 3, window: 7 });
    expect(params).toMatchObject({ category: 'dormant', min_days: 3, window: 7 });
    expect(usersQueryString(params)).toContain('category=dormant&min_days=3&window=7');
    expect(usersQueryString(toParams(q, { min_days: 1, weeks: 4, min_weeks: 3 }))).toContain('min_days=1&weeks=4&min_weeks=3');
    expect(toParams(DEFAULT_QUERY).category).toBeUndefined();
  });
});

describe('cost per click and per sign-up', () => {
  const spend = [{ currency: 'USD', amount: '50.00' }];

  it('divides the spend by a known count and says nothing for an unknown one', () => {
    expect(costEach(spend, 40)).toContain('1.25');
    expect(costEach(spend, null)).toBe('—');
    expect(costEach(spend, 0)).toBe('∞');
    expect(costEach([], 40)).toBe('—');
  });

  it('gives a rate only when both counts are there', () => {
    expect(ratio(40, 1000)).toBe(0.04);
    expect(ratio(null, 1000)).toBeNull();
    expect(ratio(3, 0)).toBeNull();
    expect(ratio(3, null)).toBeNull();
  });
});
