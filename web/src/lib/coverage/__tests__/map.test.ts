import { describe, expect, it } from 'vitest';
import { computeCensus } from '../census';
import { coverageByCountry } from '../map';
import { EU_MEMBERS, LANGUAGE_COUNTRIES, countriesOf } from '../countries';
import type { Census } from '../types';

const census = computeCensus();

describe('the coverage map', () => {
  it('colours a country by the best state of what it has', () => {
    const only = (keys: string[]): Census => ({ ...census, languages: keys.map((key) => ({ key })) });
    const languages = coverageByCountry(only(['es', 'fr']), 'languages');
    expect(languages.get('AR')?.state).toBe('available');
    expect(languages.get('BE')?.state).toBe('available');
    expect(languages.get('CH')?.entries.map((e) => `${e.state}:${e.entry.key}`)).toEqual(['available:fr']);
    expect(languages.get('JP')?.state).toBe('review');
    expect(languages.get('IR')?.state).toBe('planned');
  });

  it('spreads an EU code over the member states and leaves the rest uncoloured', () => {
    const concrete = coverageByCountry(census, 'concrete');
    for (const code of EU_MEMBERS) expect(concrete.get(code)?.state, code).toBe('available');
    expect(concrete.get('AR')?.state).toBe('available');
    expect(concrete.get('CO')?.state).toBe('available');
    expect(concrete.get('PE')?.state).toBe('available');
    expect(concrete.has('NG')).toBe(false);
  });

  it('turns a country available once the census counts what the roadmap promised', () => {
    const shipped: Census = { ...census, languages: [{ key: 'es' }, { key: 'ja' }] };
    expect(coverageByCountry({ ...census, languages: [{ key: 'es' }] }, 'languages').get('JP')?.state).toBe('review');
    expect(coverageByCountry(shipped, 'languages').get('JP')?.state).toBe('available');
  });

  it('reads the AS/NZS catalogues for New Zealand too, and the other regions as themselves', () => {
    expect(countriesOf('sections', 'AU', 'AU')).toEqual(['AU', 'NZ']);
    expect(countriesOf('materials', 'AU', 'AU')).toEqual(['AU']);
    expect(countriesOf('steel', 'cirsoc-301-2018', 'AR')).toEqual(['AR']);
    expect(countriesOf('steel', 'x')).toEqual([]);
  });

  it('names every country by its two-letter code, and the EU by its 27 members', () => {
    expect(EU_MEMBERS).toHaveLength(27);
    for (const codes of Object.values(LANGUAGE_COUNTRIES)) for (const code of codes) expect(code).toMatch(/^[A-Z]{2}$/);
  });
});
