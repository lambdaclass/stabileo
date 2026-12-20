import { describe, expect, it } from 'vitest';
import { PRO_EXAMPLES, SHOWN_PRO_EXAMPLES } from '../../../data/pro-examples';
import { BUILT, COLLECTIONS, LIBRARY_CARDS, cardMatches, shownCards, uncarded } from '../collections';
import { DESIGN_CARDS } from '../design';
import { essentialSettings } from '../load-levels';
import { autoLoadsDefaults } from '../../../../components/pro/auto-loads-memory';

describe('the PRO example library', () => {
  it('lists every offered example in a card, and only examples that exist', () => {
    expect(uncarded()).toEqual([]);
    const ids = new Set(PRO_EXAMPLES.map((e) => e.id));
    expect(Object.values(BUILT).filter((id) => !ids.has(id))).toEqual([]);
    const listed = LIBRARY_CARDS.flatMap((c) => c.variants.map((v) => v.example));
    expect(new Set(listed).size).toBe(listed.length);
    const slugs = new Set(DESIGN_CARDS.flatMap((c) => c[2].map((v) => v[0])));
    expect(Object.keys(BUILT).filter((slug) => !slugs.has(slug)), 'every built model is a variant of the approved library').toEqual([]);
    expect(LIBRARY_CARDS).toHaveLength(85);
    expect(slugs.size).toBe(190);
    expect(DESIGN_CARDS.flatMap((c) => c[2]).filter((v) => v[2])).toHaveLength(40);
  });

  it('has a title for every card it shows, in the library order', () => {
    expect(shownCards().map((c) => c.id)).toEqual(['party', 'casa', 'torres', 'cochera', 'losas', 'escaleras', 'acero-nucleo', 'compuesta', 'galpon', 'nave', 'deposito', 'grua', 'pipe', 'silos', 'malla', 'paraguas', 'guyed', 'tanque-elev', 'arco', 'platea', 'tanques-ha', 'tanque-api', 'esfera', 'cascaras', 'bombonera', 'bench-laminas']);
  });

  it('files each card under collections it names and offers the chosen featured ones', () => {
    for (const c of LIBRARY_CARDS) {
      expect(c.collections.length).toBeGreaterThan(0);
      expect(c.collections.every((k) => (COLLECTIONS as readonly string[]).includes(k))).toBe(true);
    }
    const featured = shownCards().flatMap((c) => c.variants.filter((v) => v.featured).map((v) => v.example));
    const chosen = DESIGN_CARDS.flatMap((c) => c[2].filter((v) => v[2] && BUILT[v[0]]).map((v) => BUILT[v[0]]!));
    expect(featured).toEqual(chosen);
    expect(featured).toContain('la-bombonera');
    expect(shownCards().filter((c) => c.collections.length > 1).map((c) => c.id)).toEqual(['silos', 'paraguas', 'guyed', 'tanque-elev', 'cascaras']);
  });

  it('leaves out a card none of whose variants is offered', () => {
    const offered = SHOWN_PRO_EXAMPLES.filter((e) => e.id !== 'pro-gas-sphere');
    expect(shownCards(offered).some((c) => c.id === 'esfera')).toBe(false);
    expect(shownCards(offered).length).toBe(shownCards().length - 1);
  });

  it('matches a query word by word, without accents or case', () => {
    expect(cardMatches('tanque ELEVADO', 'Tanque de agua elevado de H.A.')).toBe(true);
    expect(cardMatches('cupula', 'Cúpula esférica')).toBe(true);
    expect(cardMatches('cupula acero', 'Cúpula esférica de hormigón')).toBe(false);
    expect(cardMatches('  ', 'anything')).toBe(true);
  });

  it("cuts the generator's saved settings to one wind case per axis and no patterns", () => {
    const m = { ...autoLoadsDefaults(), windDirs: ['+x', '-x', '-y'] as const, windCaseSet: 'all' as const, livePatterns: 'checkerboard' as const };
    const e = essentialSettings({ ...m, windDirs: [...m.windDirs] });
    expect(e.windDirs).toEqual(['+x', '+y']);
    expect(e.windCaseSet).toBe('case1');
    expect(e.livePatterns).toBe('none');
    expect(e.seismicMethod.vertical).toBe(false);
  });
});
