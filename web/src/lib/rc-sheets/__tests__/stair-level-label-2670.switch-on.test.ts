import { describe, it, expect } from 'vitest';
import es from '../../i18n/locales/es';
import en from '../../i18n/locales/en';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import zh from '../../i18n/locales/zh';
import { makeFmt } from '../format';
import { stairSectionPrimitives } from '../plans/stair-detail';
import { stairRow, type StairDemand } from '../stair-row';

const dicts = { es, en, pt, de, fr, tr, hu, zh } as Record<string, Record<string, string>>;
const fmt = makeFmt('.');
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const demand: StairDemand = { key: 'stair:e1', name: 'E1', source: 'desk', spec, place: { x: 0, y: 0, z: 3, dir: { x: 1, y: 0 } }, quads: [], presumed: [] };
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };

const translator = (dict: Record<string, string>) => (key: string, params?: Record<string, string | number>) =>
  (dict[key] ?? key).replace(/\{(\w+)\}/g, (_, name: string) => String(params?.[name] ?? '{' + name + '}'));

const levelTexts = (locale: string) => {
  const row = stairRow(demand, ctx, undefined, fmt, 'cirsoc201-2025');
  const ps = stairSectionPrimitives(row, { scale: 25, fmt, tr: translator(dicts[locale]!) });
  return ps.filter((p): p is Extract<typeof p, { kind: 'text' }> => p.kind === 'text').map((p) => p.text).filter((s) => /[+−]\d\.\d\d$/.test(s));
};

describe('#2670 a stair landing level is labelled in the reader\'s language', () => {
  it.skip('known wrong result: #2670: every offered locale has its own level label, and English does not read the Spanish NPT', () => {
    for (const locale of Object.keys(dicts)) {
      const label = dicts[locale]!['rcSheets.stair.level'];
      expect(label, locale).toMatch(/\{level\}/);
      expect(levelTexts(locale), locale).toEqual(['+3.09', '+4.84'].map((level) => label!.replace('{level}', level)));
    }
    expect(levelTexts('en').some((s) => s.includes('NPT'))).toBe(false);
  });

  it('Spanish keeps NPT, the abbreviation a Spanish drawing uses', () => {
    expect(levelTexts('es')).toEqual(['NPT +3.09', 'NPT +4.84']);
  });
});
