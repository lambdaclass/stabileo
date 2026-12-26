import { describe, expect, it } from 'vitest';
import { ALL_PROFILES, familyToShape } from '../../../data/steel-profiles';
import { profileCalled, profilesLike } from '../profile-names';
import { sectionFields } from '../changes/define-section';
import { SECTION_INPUT_DOC } from '../changes/define-section';

const none = () => { throw new Error('no material'); };

describe('a profile by the name people write', () => {
  it.each([
    ['RHS 200x100x6', 200, 100, 6], ['rhs 100x200x6', 200, 100, 6], ['SHS 100x5', 100, 100, 5], ['SHS 100x100x5', 100, 100, 5],
    ['CHS 219.1x8', 219.1, 219.1, 8], ['CHS 219,1x8', 219.1, 219.1, 8], ['CF RHS 200x100x6', 200, 100, 6],
  ])('%s is a tube of those sides and wall', (name, h, b, t) => {
    const p = profileCalled(name)!;
    expect([Math.max(p.h, p.b), Math.min(p.h, p.b), p.t]).toEqual([h, b, t]);
    if (name.startsWith('CF')) expect(p.name.startsWith('CF')).toBe(true);
  });

  it('every profile the tool\'s own text gives as an example is one the app takes', () => {
    const examples = [...SECTION_INPUT_DOC.matchAll(/"([A-Z][^"]*\d[^"]*)"/g)].map((m) => m[1]!);
    expect(examples.length).toBeGreaterThan(3);
    for (const name of examples) expect(sectionFields(name, none).a, name).toBeGreaterThan(0);
  });

  it('a name it does not have is answered with the closest it does', () => {
    expect(profilesLike('IPE 310')).toContain('IPE 300');
    expect(profilesLike('CHS 200x7').every((n) => familyToShape(ALL_PROFILES.find((p) => p.name === n)!.family) === 'CHS')).toBe(true);
    expect(() => sectionFields('IPE 310', none)).toThrow(/IPE 300/);
    expect(profilesLike('no such thing')).toEqual([]);
  });

  it('the size of a tube that is not made is not taken for another', () => {
    for (const name of ['RHS 200x100', 'CHS 219.1', 'RHS 203x111x6', 'CHS 219.1x100']) expect(profileCalled(name), name).toBeNull();
  });
});
