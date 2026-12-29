import { describe, expect, it } from 'vitest';
import { coverageSummary } from '../summary';
import { computeCensus } from '../census';
import { COVERAGE_AREAS, type Census } from '../types';
import { PUBLIC_LOCALES } from '../../i18n/offered';

const empty = (): Census => Object.fromEntries(COVERAGE_AREAS.map((a) => [a, []])) as unknown as Census;

describe('the coverage summary under the community map', () => {
  it('counts a code once across the areas it covers, and leaves out what is still in review', () => {
    const census = empty();
    census.languages = [{ key: 'en' }, { key: 'es' }, { key: 'fr', state: 'review' }];
    census.loads = [{ key: 'ASCE 7-22', name: 'ASCE/SEI 7-22', country: 'US' }, { key: 'EN 1990', name: 'EN 1990', country: 'EU' }];
    census.wind = [{ key: 'ASCE 7-22', name: 'ASCE/SEI 7-22', country: 'US' }];
    census.seismic = [{ key: 'TBDY', name: 'TBDY 2018', country: 'TR', state: 'review' }];
    census.concrete = [{ key: 'cirsoc201', name: 'CIRSOC 201-2025', country: 'AR' }];
    census.sections = [{ key: 'JP', country: 'JP', count: 400 }];
    expect(coverageSummary(census)).toEqual({ languages: 2, codes: 3, places: 3 });
  });

  it('matches the census the coverage page draws', () => {
    const summary = coverageSummary(computeCensus());
    expect(summary.languages).toBe(PUBLIC_LOCALES.length);
    expect(summary.codes).toBeGreaterThan(20);
    expect(summary.places).toBeGreaterThan(5);
  });
});
