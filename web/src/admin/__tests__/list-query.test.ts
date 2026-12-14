import { describe, it, expect } from 'vitest';
import { DEFAULT_QUERY, MAX_DAYS, PAGE_SIZE, days, pageCount, parseQuery, toParams, toSearch, toggleSort } from '../list-query';

describe('list query in the URL', () => {
  it('parses an empty search into the defaults', () => {
    expect(parseQuery('')).toEqual(DEFAULT_QUERY);
    expect(toSearch(DEFAULT_QUERY)).toBe('');
  });

  it('round-trips every field', () => {
    const q = { search: 'ada lovelace', status: 'disabled' as const, sortBy: 'email' as const, sortDir: 'asc' as const, page: 3, user: 'u-1', channel: 'meta', activeWithin: 30, inactiveFor: null, institution: 'i-1', category: 'dormant' };
    const search = toSearch(q);
    expect(search).toBe('?q=ada+lovelace&status=disabled&sort=email&dir=asc&page=3&channel=meta&active=30&inst=i-1&cat=dormant&user=u-1');
    expect(parseQuery(search)).toEqual(q);
  });

  it('falls back to defaults for values it does not know', () => {
    expect(parseQuery('?status=banned&sort=password&dir=up&page=-2')).toEqual(DEFAULT_QUERY);
    expect(parseQuery('?page=abc').page).toBe(1);
  });

  it('turns the page into limit and offset, 50 per page, and drops a blank search', () => {
    expect(PAGE_SIZE).toBe(50);
    expect(toParams({ ...DEFAULT_QUERY, page: 3, search: '  ' })).toEqual({
      search: undefined,
      status: 'all',
      sort_by: 'inserted_at',
      sort_dir: 'desc',
      limit: 50,
      offset: 100,
    });
  });

  it('counts pages from meta.total, never fewer than one', () => {
    expect(pageCount(0)).toBe(1);
    expect(pageCount(50)).toBe(1);
    expect(pageCount(51)).toBe(2);
    expect(pageCount(101, 50)).toBe(3);
  });

  it('flips the direction on the active column and resets to page one', () => {
    expect(toggleSort({ ...DEFAULT_QUERY, page: 4 }, 'inserted_at')).toMatchObject({ sortBy: 'inserted_at', sortDir: 'asc', page: 1 });
  });

  it('starts text columns ascending and date columns descending', () => {
    expect(toggleSort(DEFAULT_QUERY, 'name')).toMatchObject({ sortBy: 'name', sortDir: 'asc' });
    expect(toggleSort({ ...DEFAULT_QUERY, sortBy: 'email' }, 'last_sign_in_at')).toMatchObject({ sortBy: 'last_sign_in_at', sortDir: 'desc' });
  });

  it('reads one activity window: active wins over idle, and a window that is not a positive whole number is none', () => {
    expect(parseQuery('?active=7')).toMatchObject({ activeWithin: 7, inactiveFor: null });
    expect(parseQuery('?idle=90')).toMatchObject({ activeWithin: null, inactiveFor: 90 });
    expect(parseQuery('?active=7&idle=90')).toMatchObject({ activeWithin: 7, inactiveFor: null });
    for (const bad of ['0', '-3', '7d', 'abc', '1.5']) {
      expect(parseQuery(`?active=${bad}`).activeWithin, bad).toBeNull();
    }
    expect(parseQuery('?active=999999').activeWithin).toBe(MAX_DAYS);
  });

  it('sends the window as active_within or inactive_for, and sorts by last activity', () => {
    expect(toParams({ ...DEFAULT_QUERY, activeWithin: 30 })).toMatchObject({ active_within: 30 });
    expect(toParams({ ...DEFAULT_QUERY, inactiveFor: 90 })).toMatchObject({ inactive_for: 90 });
    expect(toParams(DEFAULT_QUERY)).not.toHaveProperty('active_within');
    expect(parseQuery('?sort=last_active_at').sortBy).toBe('last_active_at');
    expect(toggleSort(DEFAULT_QUERY, 'last_active_at')).toMatchObject({ sortBy: 'last_active_at', sortDir: 'desc' });
  });

  it('days() takes a positive whole number of days and caps it', () => {
    expect(days('14')).toBe(14);
    expect(days(14)).toBe(14);
    expect(days('')).toBeNull();
    expect(days(null)).toBeNull();
    expect(days(5000)).toBe(MAX_DAYS);
  });
});
