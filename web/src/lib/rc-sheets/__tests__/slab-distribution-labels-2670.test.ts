import { describe, it, expect } from 'vitest';
import { SLAB_FACES } from '../slab-row';
import en from '../../i18n/locales/en';
import es from '../../i18n/locales/es';
import pt from '../../i18n/locales/pt';
import de from '../../i18n/locales/de';
import fr from '../../i18n/locales/fr';
import tr from '../../i18n/locales/tr';
import hu from '../../i18n/locales/hu';
import itDict from '../../i18n/locales/it';
import zh from '../../i18n/locales/zh';

describe('the slab distribution-steel check', () => {
  it('has a label for every face it can be checked on, in every sheet language', () => {
    for (const [code, dict] of Object.entries({ en, es, pt, de, fr, tr, hu, it: itDict, zh })) {
      for (const face of SLAB_FACES) expect(dict[`rcSheets.v.slabDistribution.${face}`], `${code} ${face}`).toMatch(/\S/);
    }
  });
});
