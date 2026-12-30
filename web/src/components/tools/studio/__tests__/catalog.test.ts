import { describe, expect, it } from 'vitest';
import { PROFILE_FAMILIES } from '../../../../lib/data/steel-profiles';
import catalog from '../kit/catalog.json';
import { CODES, codeOfCountry, loadSections, shortName, type Form } from '../kit/catalog';
import { buildCatalog } from '../kit/catalog-source';
import { SCHEMA as BEAM } from '../beam/state';
import { SCHEMA as TRUSS } from '../truss/state';
import { SCHEMA as ARCH } from '../arch/state';

const FORMS: readonly Form[] = ['round', 'square', 'beam'];

describe('studio catalogue', () => {
  it('is what the profile tables give: run `scripts/build-tool-catalog.ts` after changing them', () => {
    expect(catalog).toEqual(JSON.parse(JSON.stringify(buildCatalog())));
  });

  it.each(CODES)('%s lists sections from light to heavy, each stiffer than any lighter one, as the tables have them', async (code) => {
    const known = new Map(Object.values(PROFILE_FAMILIES).flat().map(p => [p.name, p]));
    for (const form of FORMS) {
      const sections = await loadSections(code, form);
      expect(sections.length).toBeGreaterThan(8);
      expect(new Set(sections.map(s => s.name)).size).toBe(sections.length);
      sections.forEach((s, k) => {
        const p = known.get(s.name)!;
        expect(s.a).toBeCloseTo(p.a * 1e-4, 12);
        expect(s.i).toBeCloseTo(p.iy * 1e-8, 14);
        const nominal = code === 'aisc360' && form !== 'beam' ? 1 / 0.93 : 1;
        expect(s.mass / (s.a * 7850), s.name).toBeGreaterThan(0.93);
        expect(s.mass / (s.a * 7850), s.name).toBeLessThan(1.04 * nominal);
        if (k) expect(s.a, s.name).toBeGreaterThanOrEqual(sections[k - 1].a);
        if (k) expect(form === 'beam' ? s.w : s.i, s.name).toBeGreaterThan(Math.max(...sections.slice(0, k).map(q => (form === 'beam' ? q.w : q.i))) * (1 - 1e-12));
      });
    }
  });

  it('every name survives a link', async () => {
    for (const code of CODES) for (const form of FORMS) for (const s of await loadSections(code, form)) {
      for (const codec of [BEAM.section, ARCH.section, TRUSS.top]) expect(codec.read(codec.write(s.name)), s.name).toBe(s.name);
      expect(shortName(s)).not.toMatch(/^(AISC|CF) /);
    }
  });

  it('a reader starts with the code nearest to their country', () => {
    expect(['AR', 'ES', 'DE', 'TR', 'US', 'MX', 'BR', 'IN'].map(codeOfCountry)).toEqual(['cirsoc301', 'ec3', 'ec3', 'ec3', 'aisc360', 'aisc360', 'aisc360', 'aisc360']);
  });
});
