import { describe, it, expect } from 'vitest';
import { steelProfileSource as source } from '../catalogue';
import {
  CATALOGUE_REGIONS, codesOffering, familiesBySeries, familyMatches, familyName, familyRegions,
  familyStandard, scopeFamilies, scopeGradeRegion, scopeQuery,
} from '../catalogue-scope';
import { STANDARDS_BODIES } from '../../data/section-catalog';

const english: Record<string, string> = {
  AR: 'Argentina', EU: 'Europe', GB: 'United Kingdom', US: 'United States', BR: 'Brazil',
  AU: 'Australia and New Zealand', IN: 'India', JP: 'Japan', CN: 'China',
};
const name = (r: string) => english[r];

describe('narrowing the catalogue by code or by country', () => {
  it('offers every family when nothing is chosen', () => {
    expect(scopeFamilies(source, 'all')).toEqual([...source.families()]);
    expect(scopeQuery('all')).toEqual({});
  });

  it('narrows by design code exactly as the code lists its families', () => {
    expect(scopeQuery('code:is-800')).toEqual({ designCode: 'is-800' });
    expect(scopeFamilies(source, 'code:as-4100')).toEqual(
      source.families().filter((f) => source.classify(f).country === 'AU'),
    );
  });

  it('narrows by country on the rows, so Argentina keeps its own angles inside the European family', () => {
    const ar = scopeFamilies(source, 'region:AR');
    expect(ar).toContain('L');
    expect(ar).toContain('W');
    expect(ar).not.toContain('IPE');
    const rows = source.list({ families: ['L'], ...scopeQuery('region:AR') });
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((e) => e.standardsBody === 'IRAM-IAS')).toBe(true);
  });

  it('covers every publishing body with exactly one country', () => {
    const bodies = CATALOGUE_REGIONS.flatMap((r) => r.bodies);
    expect(new Set(bodies).size).toBe(bodies.length);
    expect(new Set(bodies)).toEqual(new Set(STANDARDS_BODIES));
  });

  it('says whose steels a profile picked in the scope arrives in', () => {
    expect(scopeGradeRegion(source, 'all')).toBeNull();
    expect(scopeGradeRegion(source, 'code:cirsoc-301')).toBe('AR');
    expect(scopeGradeRegion(source, 'region:GB')).toBe('EU');
    expect(scopeGradeRegion(source, 'region:JP')).toBe('JP');
  });
});

describe('finding a family', () => {
  it('matches the name, the standard, the country and the codes that offer it', () => {
    expect(familyMatches(source, 'WPB', 'wpb', name)).toBe(true);
    expect(familyMatches(source, 'WPB', 'IS 12778', name)).toBe(true);
    expect(familyMatches(source, 'WPB', 'india', name)).toBe(true);
    expect(familyMatches(source, 'WPB', 'IS 800', name)).toBe(true);
    expect(familyMatches(source, 'WPB', 'japan', name)).toBe(false);
    expect(familyMatches(source, 'HFRHS', 'EN 10210', name)).toBe(true);
    expect(familyMatches(source, 'AUUB', 'UB (AS)', name)).toBe(true);
    expect(familyMatches(source, 'IPE', '', name)).toBe(true);
  });

  it('names a family by its label and every standard its rows come from', () => {
    expect(familyName(source, 'AUUB')).toBe('UB (AS)');
    expect(familyName(source, 'IPE')).toBe('IPE');
    expect(familyStandard(source, 'L')).toBe('IRAM-IAS U 500-558 / EN 10056-1');
    expect(familyRegions(source, 'L')).toEqual(['AR', 'EU']);
    expect(codesOffering(source, 'IPE').map((c) => c.id)).toEqual(['eurocode-3']);
  });

  it('groups families by the shape of section, I-beams first', () => {
    const groups = familiesBySeries(source, ['L', 'UPN', 'IPE', 'CHS']);
    expect(groups.map((g) => g.series)).toEqual(['i-beam', 'channel', 'angle', 'hollow']);
    expect(groups[0].families).toEqual(['IPE']);
  });
});
