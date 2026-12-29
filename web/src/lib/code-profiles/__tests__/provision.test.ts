import { describe, expect, it } from 'vitest';
import { indexProfiles, originOf, replacedValues } from '../load';
import { validateProfile } from '../validate';
import { profile, SHIPPED_PROFILES } from '../registry';
import en1992 from '../profiles/rc/en-1992-1-1.json';

const docs = indexProfiles(SHIPPED_PROFILES);
const at = (doc: unknown, path: string): Record<string, unknown> | undefined =>
  path.split('.').reduce<unknown>((x, k) => (x && typeof x === 'object' ? (x as Record<string, unknown>)[k] : undefined), doc) as Record<string, unknown> | undefined;

describe('the kind of provision a value is', () => {
  it('refuses a kind outside the list', () => {
    const doc = JSON.parse(JSON.stringify(en1992));
    doc.resistance.gammaC.provision = 'advice';
    expect(validateProfile(doc)).toEqual([{ path: 'resistance.gammaC.provision', message: 'unknown provision "advice"; one of obligation, permitted, nationalChoice, criterion, recommendation' }]);
  });

  it('marks as a national choice, in the profile a national annex extends, every value the annex replaces', () => {
    const NATIONAL_CODES = ['ce-anejo-19', 'ntc-2018-concrete'];
    const extending = [...docs.keys()].filter((id) => originOf(id, 'meta.extends', docs) === id);
    expect(extending.sort()).toEqual(['bs-en-1992-1-1', 'ce-anejo-19', 'en-1990-1991-uk', 'ntc-2018-concrete']);
    const annexes = extending.filter((id) => !NATIONAL_CODES.includes(id));
    for (const id of annexes) {
      const mother = (docs.get(id) as { meta: { extends: string } }).meta.extends;
      const replaced = replacedValues(id, docs);
      expect(replaced.length, id).toBeGreaterThan(0);
      for (const path of replaced) expect(at(docs.get(mother), path)?.provision, `${mother} ${path}`).toBe('nationalChoice');
    }
  });

  it('keeps the kind on the annex\'s own value, and says where each value comes from', () => {
    const uk = profile('en-1990-1991-uk') as unknown as Record<string, unknown>;
    expect(at(uk, 'combinations.xi')?.provision).toBe('nationalChoice');
    expect(originOf('en-1990-1991-uk', 'combinations.xi', docs)).toBe('en-1990-1991-uk');
    expect(originOf('bs-en-1992-1-1', 'resistance.gammaC', docs)).toBe('en-1992-1-1');
    expect(originOf('bs-en-1992-1-1', 'resistance.alphaCC', docs)).toBe('bs-en-1992-1-1');
    expect(originOf('en-1992-1-1', 'nowhere.at.all', docs)).toBeUndefined();
  });
});
