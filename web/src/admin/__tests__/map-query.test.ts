import { describe, it, expect } from 'vitest';
import { hasListFilters, mapParams, mapSearch, readMapQuery } from '../map-query';

describe('the map keeps the list filters', () => {
  it('reads and writes every filter of the users list, institution included', () => {
    const search = '?q=ana&status=active&channel=meta&active=30&inst=i-1&basis=signup';
    const q = readMapQuery(search);
    expect(q).toEqual({ search: 'ana', status: 'active', channel: 'meta', activeWithin: 30, inactiveFor: null, institution: 'i-1', basis: 'signup' });
    expect(mapSearch(q)).toBe(search);
    expect(hasListFilters(q)).toBe(true);
  });

  it('asks the backend with the same filters', () => {
    expect(mapParams(readMapQuery('?inst=none&idle=90'))).toEqual({
      search: undefined,
      status: 'all',
      channel: undefined,
      institution: 'none',
      basis: 'last',
      inactive_for: 90,
    });
  });

  it('an institution alone is a list filter the map says it kept', () => {
    expect(hasListFilters(readMapQuery('?inst=i-1'))).toBe(true);
    expect(hasListFilters(readMapQuery(''))).toBe(false);
  });
});
