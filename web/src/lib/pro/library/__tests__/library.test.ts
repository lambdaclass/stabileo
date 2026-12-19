import { describe, expect, it } from 'vitest';
import { PRO_EXAMPLES, SHOWN_PRO_EXAMPLES } from '../../../data/pro-examples';
import { COLLECTIONS, LIBRARY_CARDS, cardMatches, shownCards, uncarded } from '../collections';
import { essentialSettings } from '../load-levels';
import { autoLoadsDefaults } from '../../../../components/pro/auto-loads-memory';

describe('the PRO example library', () => {
  it('lists every offered example in a card, and only examples that exist', () => {
    expect(uncarded()).toEqual([]);
    const ids = new Set(PRO_EXAMPLES.map((e) => e.id));
    expect(LIBRARY_CARDS.flatMap((c) => c.variants.map((v) => v.example)).filter((id) => !ids.has(id))).toEqual([]);
    const listed = LIBRARY_CARDS.flatMap((c) => c.variants.map((v) => v.example));
    expect(new Set(listed).size).toBe(listed.length);
  });

  it('files each card under collections it names and offers the chosen featured ones', () => {
    for (const c of LIBRARY_CARDS) {
      expect(c.collections.length).toBeGreaterThan(0);
      expect(c.collections.every((k) => (COLLECTIONS as readonly string[]).includes(k))).toBe(true);
    }
    const featured = shownCards().flatMap((c) => c.variants.filter((v) => v.featured).map((v) => v.example));
    expect(featured).toEqual(['pro-rc-party-wall', 'pro-simple-shed', 'pro-crane-hangar', 'pro-elevated-tank', 'pro-steel-silo', 'pro-hypar-umbrellas', 'la-bombonera']);
    expect(shownCards().filter((c) => c.collections.length > 1).length).toBeGreaterThan(5);
  });

  it('leaves out a card none of whose variants is offered', () => {
    const offered = SHOWN_PRO_EXAMPLES.filter((e) => e.id !== 'pro-gas-sphere');
    expect(shownCards(offered).some((c) => c.id === 'gas-sphere')).toBe(false);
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
