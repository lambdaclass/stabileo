import { describe, expect, it } from 'vitest';
import { computeCensus } from '../census';
import { AREA_GROUPS, COVERAGE_AREAS, VERIFICATION_STATES, type Census } from '../types';
import { ROADMAP, pending } from '../roadmap';
import { PUBLIC_LOCALES } from '../../i18n/offered';
import { PROFILE_FAMILIES } from '../../data/steel-profiles';
import { ALL_GRADES } from '../../data/structural-grades';
import { CONCRETE, TIMBER } from '../../data/non-metal-grades';
import { REINFORCING_STEELS } from '../../data/reinforcing-steels';
import { SHEET_CODE_LIST, SHEET_CODES } from '../../rc-sheets/types';
import { OTHER_CODES } from '../../engine/design/other-codes';
import { OTHER_CODE_CATALOG } from '../../engine/design/other-codes/catalog';
import { CENSUS_SOURCES, coverageCensusPlugin } from '../../../../scripts/coverage-census.mjs';
import { STANDING_PAGES } from '../../blog/pages';
import { FOREIGN_LOAD_OPTIONS, ROLE_CATALOG } from '../../codes/roles';
import { editionOfOption } from '../../codes/editions';
import { unifiedPlates } from '../../features';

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
    expect(sum('materials')).toBe(ALL_GRADES.length + REINFORCING_STEELS.reduce((n, r) => n + 1 + (r.alsoIn?.length ?? 0), 0) + CONCRETE.length + TIMBER.length);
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

  it('lists a steel sheet code the checkers do not catalogue, such as NSR-10 F.2, once and by its country', () => {
    expect(census.steel.filter((e) => e.name === 'NSR-10 Título F.2')).toEqual([expect.objectContaining({ key: 'nsr10-f2', country: 'CO' })]);
    expect(census.steel.filter((e) => /AISC 360/.test(e.name ?? ''))).toHaveLength(1);
    expect(new Set(census.steel.map((e) => e.name)).size).toBe(census.steel.length);
    expect(pending(census, 'steel', 'review')).toEqual([]);
  });

  it('counts the loads, wind and earthquake of every country the families serve', () => {
    for (const area of ['loads', 'wind', 'seismic'] as const) {
      const countries = new Set(census[area].filter((e) => !e.state).map((e) => e.country));
      for (const c of ['AR', 'US', 'EU', 'TR', 'EC', 'BR', 'MX', 'IN', 'CO', 'PE', 'BD', 'PK', 'CL', 'BO', 'VN', 'ID']) expect(countries.has(c) || !unifiedPlates(), `${area} ${c}`).toBe(true);
    }
  });

  it('lists the CIRSOC load, wind and seismic codes as available, and the foreign ones as on the way until the switch publishes them', () => {
    const names = (area: 'loads' | 'wind' | 'seismic', state?: 'review') => census[area].filter((e) => e.state === state).map((e) => e.name);
    expect(names('loads')).toEqual(expect.arrayContaining(['CIRSOC 101-2025', 'CIRSOC 104-2005']));
    expect(names('wind')).toContain('CIRSOC 102-2025');
    expect(names('seismic')).toContain('INPRES-CIRSOC 103-2018 Parte I');
    const nameOf = (o: (typeof FOREIGN_LOAD_OPTIONS)[number]) => (/^\d{4}$/.test(String(o.edition)) ? `${editionOfOption(o.adapterId)!.name}:${o.edition}` : String(o.edition));
    const foreign = new Set(FOREIGN_LOAD_OPTIONS.map(nameOf));
    const listed = [...census.loads, ...census.wind, ...census.seismic].filter((e) => foreign.has(e.name!));
    expect(new Set(listed.map((e) => e.name))).toEqual(foreign);
    expect(listed.every((e) => (e.state === 'review') === !unifiedPlates())).toBe(true);
    const abroad = [...census.loads, ...census.wind, ...census.seismic].filter((e) => e.country !== 'AR');
    expect(abroad.every((e) => (e.state === 'review') === !unifiedPlates())).toBe(true);
    expect(ROLE_CATALOG.some((o) => FOREIGN_LOAD_OPTIONS.some((f) => f.adapterId === o.adapterId))).toBe(unifiedPlates());
  });

  it('names a code whose edition is only a year by the code, so codes of one year do not merge', () => {
    const names = [...census.loads, ...census.wind, ...census.seismic].map((e) => e.name!);
    expect(names.filter((n) => /^\d{4}$/.test(n))).toEqual([]);
    expect(names).toEqual(expect.arrayContaining(['ABNT NBR 6123:2023', 'ABNT NBR 15421:2023', 'NTC-Viento CDMX:2023', 'NTC-Sismo CDMX:2023', 'IS 875 (Part 2):1987', 'IS 456:2000']));
    for (const [area, name] of [['loads', 'NBR 6120'], ['loads', 'IS 875'], ['wind', 'NBR 6123'], ['seismic', 'NBR 15421'], ['seismic', 'NTC CDMX 2023']] as const) {
      expect(pending(census, area, 'planned').map((e) => e.name), `${name} is no longer only planned`).not.toContain(name);
    }
  });

  it('lists the masonry and timber checks the design desk runs', () => {
    expect(census.masonry.map((e) => e.name)).toEqual(['INPRES-CIRSOC 103-2018 Parte III']);
    expect(census.timber.map((e) => e.name)).toEqual(['CIRSOC 601']);
  });

  it('names the other codes the checkers run, with their family', () => {
    expect(Object.keys(OTHER_CODE_CATALOG).sort()).toEqual(OTHER_CODES.map((c) => c.id).sort());
    for (const code of OTHER_CODES) expect(OTHER_CODE_CATALOG[code.id].family).toBe(code.family);
  });

  it('recounts in dev when a file the census reads changes, and not for anything else', () => {
    for (const file of ['src/lib/i18n/offered.ts', 'src/lib/features.ts', 'config/features.json', 'src/lib/data/steel-profiles.ts', 'src/lib/codes/roles.ts', 'src/lib/rc-sheets/types.ts', 'src/lib/i18n/locales/complete/de.ts', 'src/lib/bridge/codes.ts', 'src/lib/engine/design/materials/timber.ts']) {
      expect(CENSUS_SOURCES.test(`/repo/web/${file}`), file).toBe(true);
    }
    for (const file of ['src/lib/i18n/locales/es.ts', 'src/components/blog/CoveragePanel.svelte', 'src/lib/i18n/offered-research.ts', 'src/lib/featuresX.ts']) {
      expect(CENSUS_SOURCES.test(`/repo/web/${file}`), file).toBe(false);
    }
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
    const before: Census = { ...census, languages: [{ key: 'es' }] };
    const shipped: Census = { ...census, languages: [{ key: 'es' }, { key: 'ja' }] };
    expect(pending(before, 'languages', 'review').map((e) => e.key)).toContain('ja');
    expect(pending(shipped, 'languages', 'review').map((e) => e.key)).not.toContain('ja');
  });

  it('drops the bridge codes once the bridge module counts them', () => {
    const shipped: Census = { ...census, bridges: [{ key: 'cirsoc801', name: 'CIRSOC 801', country: 'AR' }, { key: 'aashto', name: 'AASHTO LRFD 2012', country: 'US' }, { key: 'eurocode', name: 'EN 1991-2', country: 'EU' }] };
    expect(pending(census, 'bridges', 'review').map((e) => e.key).sort()).toEqual(['aashto', 'cirsoc801', 'eurocode'].filter((k) => !census.bridges.some((b) => b.key === k)));
    expect(pending(shipped, 'bridges', 'review')).toEqual([]);
  });

  it('drops a planned code once the registries count it under their own key', () => {
    const shipped: Census = { ...census, concrete: [...census.concrete, { key: 'nscp-2015', name: 'NSCP 2015', country: 'PH' }], masonry: [...census.masonry, { key: 'TMS 402', name: 'TMS 402', country: 'US' }] };
    expect(pending(census, 'concrete', 'planned').map((e) => e.name)).toContain('NSCP 2015');
    expect(pending(shipped, 'concrete', 'planned').map((e) => e.name)).not.toContain('NSCP 2015');
    expect(pending(shipped, 'masonry', 'planned')).toEqual([]);
  });

  it('plans no concrete or steel code for a country whose own code the sheets design to', () => {
    for (const area of ['concrete', 'steel'] as const) {
      const own = new Set(census[area].map((e) => e.country));
      expect(pending(census, area, 'planned').filter((e) => own.has(e.country)).map((e) => e.name), area).toEqual([]);
    }
  });

  it('gives every entry a name the page can show', () => {
    for (const e of ROADMAP) expect(e.area === 'languages' || Boolean(e.name ?? e.country), `${e.area}:${e.key}`).toBe(true);
  });
});

describe('the coverage groups', () => {
  it('put every area in one group, in the order of the cards', () => {
    expect(AREA_GROUPS.flatMap(([, areas]) => areas)).toEqual([...COVERAGE_AREAS]);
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
        expect(labels.units[area].one, `${l} ${area}`).toContain('{n}');
        expect(labels.units[area].other, `${l} ${area}`).toContain('{n}');
      }
      for (const [group] of AREA_GROUPS) expect(labels.groups[group].trim(), `${l} ${group}`).not.toBe('');
      for (const key of ['available', 'review', 'planned', 'none', 'map', 'mapNote'] as const) expect(labels[key].trim(), `${l} ${key}`).not.toBe('');
    }
  });
});

describe('how far each entry of the census is verified', () => {
  const entries = COVERAGE_AREAS.filter((a) => a !== 'languages').flatMap((a) => census[a].map((e) => ({ area: a, ...e })));

  it('states it for every code, catalogue and material it counts, in the six states only', () => {
    expect(entries.filter((e) => !e.verification).map((e) => `${e.area} ${e.key}`)).toEqual([]);
    for (const e of entries) for (const state of Object.keys(e.verification!)) expect(VERIFICATION_STATES).toContain(state);
  });

  it('accounts for every section and grade it counts', () => {
    for (const e of [...census.sections, ...census.materials]) {
      expect(Object.values(e.verification!).reduce((n, x) => n + x!, 0), e.key).toBe(e.count);
    }
  });

  it('never calls verified what is still on its way or unchecked by worked examples', () => {
    for (const e of entries.filter((x) => x.state === 'review')) expect(e.verification, e.key).toEqual({ toVerify: 1 });
    expect(census.steel.every((e) => e.verification!.verified === undefined)).toBe(true);
    const sheet = (name: string) => census.concrete.find((e) => e.name === name)!.verification;
    expect(sheet('CIRSOC 201-2025')).toEqual({ verified: 1 });
    expect(sheet('ACI 318-19')).toEqual({ partial: 1 });
    expect(sheet('CIRSOC 201-2005')).toEqual({ outdated: 1 });
  });

  it('counts a section verified only where the catalogue test checks its outline', () => {
    const us = census.sections.find((e) => e.country === 'US')!.verification!;
    expect(us.partial).toBeGreaterThan(0);
    expect(us.toVerify).toBeGreaterThan(0);
    expect(census.sections.find((e) => e.country === 'GB')!.verification).toEqual({ verified: census.sections.find((e) => e.country === 'GB')!.count });
  });
});
