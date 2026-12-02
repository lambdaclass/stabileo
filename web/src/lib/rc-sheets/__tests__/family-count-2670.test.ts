import { afterEach, describe, expect, it } from 'vitest';
import { setLocale, t, tpn } from '../../i18n';
import { familyCountText } from '../family-count';

afterEach(() => setLocale('en'));

describe('family button counts', () => {
  it('says the previewed footings are not adopted, so "0 failing" does not read as a verified foundation', () => {
    setLocale('en');
    expect(familyCountText({ n: 12, fail: 0 }, true, { t, tpn })).toBe('12 members · 0 failing · not adopted');
    setLocale('es');
    expect(familyCountText({ n: 12, fail: 0 }, true, { t, tpn })).toBe('12 elementos · 0 no verifican · sin adoptar');
  });

  it('keeps the plain counts for an adopted foundation and for every other family', () => {
    setLocale('en');
    expect(familyCountText({ n: 12, fail: 2 }, false, { t, tpn })).toBe('12 members · 2 failing');
    expect(familyCountText({ n: 0, fail: 0 }, true, { t, tpn })).toBe('—');
  });

  it('has the label in every language the sheets speak', () => {
    for (const l of ['en', 'es', 'pt', 'de', 'fr', 'hu', 'tr', 'zh'] as const) {
      setLocale(l);
      expect(t('rcSheets.countNotAdopted'), l).not.toBe('rcSheets.countNotAdopted');
    }
  });
});
