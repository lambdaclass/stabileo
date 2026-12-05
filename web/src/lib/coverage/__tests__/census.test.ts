import { describe, expect, it } from 'vitest';
import { computeCensus } from '../census';
import { COVERAGE_AREAS, type Census } from '../types';
import { ROADMAP, pending } from '../roadmap';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { PROFILE_FAMILIES } from '../../data/steel-profiles';
import { ALL_GRADES } from '../../data/structural-grades';
import { CONCRETE, TIMBER } from '../../data/non-metal-grades';
import { SHEET_CODE_LIST, SHEET_CODES } from '../../rc-sheets/types';
import { OTHER_CODES } from '../../engine/design/other-codes';
import { OTHER_CODE_CATALOG } from '../../engine/design/other-codes/catalog';
import { coverageCensusPlugin } from '../../../../scripts/coverage-census.mjs';
import { STANDING_PAGES } from '../../blog/pages';

const census = computeCensus();
const sum = (area: keyof Census) => census[area].reduce((n, e) => n + (e.count ?? 0), 0);

describe('the coverage census', () => {
  it('counts every published language', () => {
    expect(census.languages.map((e) => e.key)).toEqual([...PUBLIC_LOCALES]);
  });

  it('counts every steel section once, by the country of its standard', () => {
    expect(sum('sections')).toBe(Object.values(PROFILE_FAMILIES).reduce((n, list) => n + list.length, 0));
    expect(census.sections.every((e) => e.country && e.country.length === 2 && e.detail)).toBe(true);
  });

  it('counts every material grade, by region', () => {
    expect(sum('materials')).toBe(ALL_GRADES.length + CONCRETE.length + TIMBER.length);
  });

  it('lists every concrete code the sheets design to, and the calculator edition beside them', () => {
    const names = census.concrete.map((e) => e.name);
    for (const code of SHEET_CODE_LIST) expect(names).toContain(SHEET_CODES[code].name);
    expect(names).toContain('CIRSOC 201-2005');
    expect(new Set(names).size).toBe(names.length);
  });

  it('lists CIRSOC 301 and every steel and cold-formed code a member can be checked to', () => {
    const keys = census.steel.map((e) => e.key);
    expect(keys).toContain('cirsoc-301-2018');
    for (const code of OTHER_CODES.filter((c) => c.family !== 'concrete')) expect(keys).toContain(code.id);
  });

  it('names the other codes the checkers run, with their family', () => {
    expect(Object.keys(OTHER_CODE_CATALOG).sort()).toEqual(OTHER_CODES.map((c) => c.id).sort());
    for (const code of OTHER_CODES) expect(OTHER_CODE_CATALOG[code.id].family).toBe(code.family);
  });

  it('gives the page, through the plugin, the same census', async () => {
    const plugin = coverageCensusPlugin() as unknown as { resolveId: (s: string) => string | null; load: (id: string) => Promise<string> };
    const id = plugin.resolveId('virtual:coverage-census')!;
    const code = await plugin.load(id);
    expect(JSON.parse(code.replace(/^export default /, '').replace(/;$/, ''))).toEqual(census);
  }, 60_000);
});

describe('the coverage roadmap', () => {
  it('names each entry once in its area', () => {
    const keys = ROADMAP.map((e) => `${e.area}:${e.key}`);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('drops an entry the census already counts', () => {
    const shipped: Census = { ...census, languages: [...census.languages, { key: 'nl' }] };
    expect(pending(census, 'languages', 'review').map((e) => e.key)).toContain('nl');
    expect(pending(shipped, 'languages', 'review').map((e) => e.key)).not.toContain('nl');
  });

  it('drops the bridge codes once the bridge module counts them', () => {
    const shipped: Census = { ...census, bridges: [{ key: 'cirsoc801', name: 'CIRSOC 801', country: 'AR' }, { key: 'aashto', name: 'AASHTO LRFD 2012', country: 'US' }] };
    expect(pending(census, 'bridges', 'review').map((e) => e.key).sort()).toEqual(census.bridges.length ? [] : ['aashto', 'cirsoc801']);
    expect(pending(shipped, 'bridges', 'review')).toEqual([]);
  });

  it('gives every entry a name the page can show', () => {
    for (const e of ROADMAP) expect(e.area === 'languages' || Boolean(e.name ?? e.country), `${e.area}:${e.key}`).toBe(true);
  });
});

describe('the coverage page', () => {
  const page = STANDING_PAGES.find((p) => p.path === '/coverage')!;

  it('carries one panel in every language, with a label for each area', () => {
    for (const l of PUBLIC_LOCALES) {
      const panels = page.i18n[l]!.blocks.filter((b) => b.k === 'coverage');
      expect(panels, l).toHaveLength(1);
      const { labels } = panels[0] as Extract<(typeof panels)[number], { k: 'coverage' }>;
      for (const area of COVERAGE_AREAS) {
        expect(labels.areas[area], `${l} ${area}`).toBeTruthy();
        expect(labels.units[area], `${l} ${area}`).toContain('{n}');
      }
      for (const key of ['available', 'review', 'planned', 'none', 'map', 'mapNote'] as const) expect(labels[key].trim(), `${l} ${key}`).not.toBe('');
    }
  });
});
