// A language still being translated renders English for what it lacks, so nothing at runtime
// notices a translation that stops half way; this gate does. A value equal to the English counts
// as translated only when listed in `same-as-english/<code>.ts`.
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ALL_DICTS, completeLocales, partialLocales } from '../locales/all';
import { OFFERED_LOCALES } from '../store.svelte';
import { SAME_AS_ENGLISH as deSame } from '../locales/same-as-english/de';
import { SAME_AS_ENGLISH as frSame } from '../locales/same-as-english/fr';
import { SAME_AS_ENGLISH as huSame } from '../locales/same-as-english/hu';
import { SAME_AS_ENGLISH as trSame } from '../locales/same-as-english/tr';
import { SAME_AS_ENGLISH as nlSame } from '../locales/same-as-english/nl';
import { SAME_AS_ENGLISH as itSame } from '../locales/same-as-english/it';
import { withSteelSame } from '../locales/same-as-english/steel';
import { POSTS } from '../../blog';
import { STANDING_PAGES } from '../../blog/pages';

const en = ALL_DICTS.en;
const enKeys = Object.keys(en);
const SAME: Record<string, readonly string[]> = { de: withSteelSame(deSame, 'de'), fr: withSteelSame(frSame, 'fr'), tr: withSteelSame(trSame, 'tr'), hu: withSteelSame(huSame, 'hu'), it: withSteelSame(itSame, 'it'), nl: withSteelSame(nlSame, 'nl') };
const BASELINE: Record<string, number> = JSON.parse(
  readFileSync(join(import.meta.dirname, 'coverage-baseline.json'), 'utf8'),
);

const names = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);

/** A placeholder glued to a word ("mode{s}") is a plural ending: a language whose plural is not a suffix leaves it out. */
const pluralEndings = (s: string) => new Set([...s.matchAll(/[\p{L})]\{(\w+)\}/gu)].map((m) => m[1]));

function placeholderMismatch(key: string, value: string): string | null {
  const optional = new Set([...pluralEndings(en[key]), ...pluralEndings(value)]);
  const want = names(en[key]).filter((n) => !optional.has(n)).sort().join(',');
  const got = names(value).filter((n) => !optional.has(n)).sort().join(',');
  return want === got ? null : `{${got}} vs en {${want}}`;
}

function translated(code: string): string[] {
  const dict = ALL_DICTS[code];
  const same = new Set(SAME[code] ?? []);
  return enKeys.filter(key => {
    if (!(key in dict)) return false;
    if (key === 'adv.failed' && dict[key] === '{analysis}: {error}') return en[key] === dict[key];
    return dict[key] !== en[key] || same.has(key) || !SAME[code];
  });
}

describe('the languages offered', () => {
  it('are each either complete or being translated, never neither', () => {
    const complete = completeLocales();
    const partial = partialLocales();
    for (const code of OFFERED_LOCALES) {
      expect(complete.includes(code) !== partial.includes(code), `${code}`).toBe(true);
    }
  });

  it('report how far each translation is', () => {
    const lines = partialLocales().map((code) => {
      const n = translated(code).length;
      return `${code}: ${n} of ${enKeys.length} keys (${((100 * n) / enKeys.length).toFixed(1)} %)`;
    });
    if (lines.length) console.info(`Translations in progress:\n  ${lines.join('\n  ')}`);
    expect(enKeys.length).toBeGreaterThan(10000);
  });
});

for (const code of OFFERED_LOCALES) {
  if (code === 'en') continue;
  describe(`${code}`, () => {
    const dict = ALL_DICTS[code];

    it('has no key the English no longer has', () => {
      const stale = Object.keys(dict).filter((k) => !(k in en));
      expect(stale, `${stale.length} stale key(s)`).toEqual([]);
    });

    it('keeps the English placeholders in every value', () => {
      const wrong = Object.keys(dict)
        .filter((k) => k in en && placeholderMismatch(k, dict[k]))
        .map((k) => `${k}: ${placeholderMismatch(k, dict[k])}`);
      expect(wrong).toEqual([]);
    });

    if (SAME[code]) {
      it('lists as same-as-English only keys whose value is the English', () => {
        const wrong = SAME[code].filter((k) => !(k in dict) || dict[k] !== en[k]);
        expect(wrong).toEqual([]);
      });
    }

    if (completeLocales().includes(code)) {
      it('has every key, and nothing left in English that is not meant to be', () => {
        const missing = enKeys.filter((k) => !(k in dict));
        expect(missing, `${missing.length} key(s) missing`).toEqual([]);
        if (SAME[code]) {
          const done = new Set(translated(code));
          const left = enKeys.filter((k) => !done.has(k));
          expect(left.length, `left as English: ${left.slice(0, 20).join(', ')}`).toBe(0);
        }
      });

      it('has every blog post and standing page written in it', () => {
        const posts = POSTS.filter((p) => !(p.i18n as Record<string, unknown>)[code]).map((p) => p.slug);
        const pages = STANDING_PAGES.filter((p) => !(p.i18n as Record<string, unknown>)[code]).map((p) => p.path);
        expect({ posts, pages }).toEqual({ posts: [], pages: [] });
      });
    } else {
      it('does not go backwards', () => {
        expect(BASELINE[code], `no baseline for ${code} in coverage-baseline.json`).toBeTypeOf('number');
        expect(translated(code).length).toBeGreaterThanOrEqual(BASELINE[code]);
      });

      it('is marked complete once it is', () => {
        expect(
          translated(code).length,
          `${code} translates every key: set COMPLETE = true in locales/full/${code}.ts`,
        ).toBeLessThan(enKeys.length);
      });
    }
  });
}

it('#2532 translates the discarded session history warning in every locale dictionary', () => {
  for (const [code, dict] of Object.entries(ALL_DICTS)) {
    expect.soft(dict['file.sessionHistoryDiscarded'], code).toContain('{names}');
  }
});

it.each(['it', 'nl'])('#2613 — a changed English failure message needs review in %s', code => {
  const original = en['adv.failed'];
  const localized = ALL_DICTS[code]['adv.failed'];
  try {
    en['adv.failed'] = ALL_DICTS[code]['adv.failed'] = 'Analysis failed';
    expect(translated(code)).not.toContain('adv.failed');
  } finally {
    en['adv.failed'] = original;
    ALL_DICTS[code]['adv.failed'] = localized;
  }
});

it.each(['nl', 'it'])('known wrong result: #2613 — an English-only change invalidates the neutral %s template', code => {
  const original = en['adv.failed'];
  try {
    en['adv.failed'] = '{analysis} failed: {error}';
    expect(translated(code)).not.toContain('adv.failed');
  } finally {
    en['adv.failed'] = original;
  }
});

it('names the Z roller in every support dictionary', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    expect(dict['pro.rollerZ'], locale).toBe(dict['pro.rollerY'].replace('Y', 'Z'));
  }
});

it('translates Explore, launcher search, mobile tabs and the material form in every offered language', () => {
  const keys = [
    ...enKeys.filter(key => key.startsWith('advCat.')),
    'advCat.search.label', 'advCat.search.placeholder', 'advCat.search.clear', 'advCat.search.results',
    'advCat.search.empty', 'advCat.search.emptyHint', 'advCat.search.step', 'advCat.search.stepOf',
    'table.addMaterial', 'tabBar.tabs', 'tabBar.switcher', 'tabBar.renameTab',
    'tabBar.tabName', 'whatif.atPlace', 'whatif.alongMember', 'whatif.show',
    'whatif.node', 'whatif.member', 'whatif.elements', 'whatif.showResults', 'whatif.showLoads', 'whatif.nodes', 'whatif.noLoads',
    'whatif.noSupports', 'whatif.factor', 'whatif.position', 'whatif.atNode',
    'whatif.pickMember', 'whatif.pickNode', 'whatif.manyNodes', 'whatif.supportN',
    'whatif.supportType', 'whatif.paint', 'whatif.paint.axial', 'whatif.paint.moment',
    'whatif.paint.ratio', 'whatif.resp.delta', 'whatif.resp.momentResultant', 'whatif.resp.shearResultant',
    'whatif.invalidPlacement', 'whatif.resp.moment', 'whatif.resp.shear', 'whatif.resp.axial',
    'whatif.resp.reaction', 'whatif.resp.original', 'whatif.resp.now', 'matEdit.nameLabel',
    'matEdit.e', 'matEdit.nu', 'matEdit.gamma', 'matEdit.fy',
    'matEdit.alpha', 'matEdit.extra', 'matEdit.fyHelp', 'matEdit.save',
    'matEdit.delete', 'matEdit.invent', 'materials.alphaInvalid',
    'materials.workbookAlphaInvalid', 'whatif.nodeTag', 'whatif.memberTag', 'whatif.thermalTerm',
    'materials.alphaHelp', 'whatif.paint.axialUnavailable', 'whatif.resp.momentBound', 'whatif.resp.shearBound',
  ];
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    for (const key of keys) expect.soft(dict[key]?.trim(), locale + ' ' + key).toBeTruthy();
    expect.soft(dict['materials.alphaHelp'], locale).toMatch(/12.*12/);
  }
});

it('keeps the mode count and hidden-mechanism degree in both forms in every dictionary', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    for (const suffix of ['', 'Plural']) {
      expect(names(dict['kinematic.mechanismDetected' + suffix]).sort(), locale).toEqual(['n']);
      expect(names(dict['kinematic.hiddenMechanism' + suffix]).sort(), locale).toEqual(['degree', 'n']);
    }
  }
});

it('counts mechanism modes in Chinese without a Latin plural suffix', () => {
  for (const key of ['kinematic.hiddenMechanism','kinematic.mechanismDetected']) expect(ALL_DICTS.zh[key]).not.toContain('{s}');
});

it.each(['custom-thermal-family', 'signed-thermal-expansion', 'invalid-thermal-coefficient'])('explains %s in every dictionary language', id => {
  const entry = JSON.parse(readFileSync(join(import.meta.dirname, '../../provenance/result-changes', id + '.json'), 'utf8'));
  for (const locale of Object.keys(ALL_DICTS)) for (const field of ['title', 'explanation']) {
    expect.soft(entry[field][locale]?.trim(), locale + ' ' + field).toBeTruthy();
    if (locale !== 'en') expect.soft(entry[field][locale]).not.toBe(entry[field].en);
  }
});

it('names the placement modes, groups and numbered destinations in every language', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) {
    expect.soft(dict['whatif.elements']?.trim(), locale).toBeTruthy();
    for (const key of ['whatif.node', 'whatif.member']) expect.soft(dict[key], locale + key).toContain('{n}');
    expect.soft(dict['whatif.atPlace'], locale).not.toBe(dict['whatif.position']);
  }
});

it('known wrong result: #2491 explains the stress comparison using the yield strength', () => {
  for (const [locale, dict] of Object.entries(ALL_DICTS)) expect.soft(dict['matEdit.fyHelp'], locale).toContain('σ/fy');
});

it('known wrong result: #2491 describes effective lengths for compression members and redundant forces in Korean', () => {
  const compression = { en: 'compression', es: 'comprimid', pt: 'comprimid', fr: 'comprim', de: 'Druck', hu: 'nyomott',
    tr: 'basınç', zh: '受压', ar: 'المضغوط', hi: 'संपीड़', id: 'tekan', it: 'compress', ja: '圧縮', ko: '압축', ru: 'сжат' };
  for (const [locale, term] of Object.entries(compression)) {
    expect.soft(ALL_DICTS[locale as keyof typeof compression]['advCat.fn.buckling.desc'], locale).toContain(term);
  }
  expect(Object.values(ALL_DICTS.ko).some(value => value.includes('여력') && value.includes('선택'))).toBe(false);
});
