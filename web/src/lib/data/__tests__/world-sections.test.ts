import { describe, it, expect } from 'vitest';
import * as EN from '../en-sections';
import * as ENH from '../en-hollow';
import * as AU from '../au-sections';
import { ALL_PROFILES, FAMILY_LIST, PROFILE_FAMILIES, familyToShape, profileByName, type ProfileFamily } from '../steel-profiles';
import { DESIGN_CODES, FAMILY_CLASSIFICATION, familyLabel } from '../section-catalog';
import { EN_HEM } from '../en-hem';

const rel = (a: number, b: number) => Math.abs(a - b) / b;
const NEW = [...Object.values(EN), ...Object.values(ENH), ...Object.values(AU)].flat();
const codeFamilies = (id: string) => DESIGN_CODES.find((c) => c.id === id)!.families;

describe('European, British and Australian section catalogues', () => {
  it('ships every producer range that two sources confirm', () => {
    const count = (f: ProfileFamily) => PROFILE_FAMILIES[f].length;
    expect([count('IPEA'), count('IPEAA'), count('IPEO'), count('IPEV'), count('HEAA'), count('HEC'), count('HE')]).toEqual([18, 9, 13, 5, 24, 12, 16]);
    expect([count('HL'), count('HD'), count('HPE'), count('UBP'), count('UPE')]).toEqual([35, 42, 31, 17, 14]);
    expect([EN.EN_IPE_DEEP.length, EN.EN_HEA_DEEP.length, EN.EN_HEB_DEEP.length, EN.EN_UPN_EXTRA.length]).toEqual([5, 5, 5, 6]);
    expect([count('AUUB'), count('AUUC'), count('AUTFB'), count('AUPFC'), count('AUEA'), count('AUUA'), count('AUWB'), count('AUWC')]).toEqual([28, 13, 2, 10, 46, 19, 22, 18]);
    expect([count('AUCHS'), count('AUSHS'), count('AURHS')]).toEqual([73, 81, 85]);
    expect([count('HFCHS'), count('HFSHS'), count('HFRHS'), count('CFCHS'), count('CFSHS'), count('CFRHS')]).toEqual([97, 123, 161, 101, 96, 137]);
    for (const p of NEW) expect(PROFILE_FAMILIES[p.family], p.name).toContain(p);
  });

  it('keeps the designation mass within 1.25 % of A at 7850 kg/m³', () => {
    for (const p of NEW) expect(rel(p.a * 0.785, p.weight), p.name).toBeLessThan(0.0125);
  });

  it('gives every open section the dimensions its outline needs', () => {
    for (const p of NEW) {
      const shape = familyToShape(p.family);
      if (shape === 'RHS' || shape === 'CHS' || shape === 'L') {
        expect(p.t, p.name).toBeGreaterThan(0);
        expect(2 * p.t!, p.name).toBeLessThan(Math.min(p.h, p.b));
      } else {
        for (const v of [p.tw, p.tf, p.r]) expect(v, p.name).toBeGreaterThanOrEqual(0);
        expect(p.tw! * p.tf!, p.name).toBeGreaterThan(0);
        expect(2 * p.tf!, p.name).toBeLessThan(p.h);
      }
    }
  });

  it('every name in the catalogue is unique, also once spacing and case are forgiven', () => {
    const names = ALL_PROFILES.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const p of NEW) expect(profileByName(p.name), p.name).toBe(p);
  });

  it('finds a section written the way its own tables write it', () => {
    expect(profileByName('HEAA 300')?.name).toBe('HE 300 AA');
    expect(profileByName('HE300AA')?.name).toBe('HE 300 AA');
    expect(profileByName('HEC 300')?.name).toBe('HE 300 C');
    expect(profileByName('HE 300 B')?.name).toBe('HEB 300');
    expect(profileByName('IPEA300')?.name).toBe('IPE A 300');
    expect(profileByName('HD 400x314')?.name).toBe('HD 400 x 314');
    expect(profileByName('310 UB 40.4')?.name).toBe('310UB40.4');
    expect(profileByName('100 x 100 x 10 EA')?.name).toBe('100x100x10EA');
    expect(profileByName('HF RHS 300x200x10')?.family).toBe('HFRHS');
    expect(profileByName('CF RHS 300x200x10')?.family).toBe('CFRHS');
    expect(profileByName('HEA 1000')?.h).toBe(990);
    expect(profileByName('UPN 400')?.h).toBe(400);
  });

  it('carries the Orange Book Iy of the HEM 450', () => {
    expect(EN_HEM.find((p) => p.name === 'HEM 450')!.iy).toBe(131000);
  });

  it('names a standard and a picker label for every family', () => {
    for (const f of FAMILY_LIST) {
      expect(FAMILY_CLASSIFICATION[f].family).toBe(f);
      expect(familyLabel(f).length, f).toBeGreaterThan(0);
    }
    expect(new Set(FAMILY_LIST.map(familyLabel)).size).toBe(FAMILY_LIST.length);
    expect(FAMILY_CLASSIFICATION.HFRHS).toMatchObject({ standard: 'EN 10210-2', material: 'hot-rolled-steel', series: 'hollow' });
    expect(FAMILY_CLASSIFICATION.CFRHS).toMatchObject({ standard: 'EN 10219-2', material: 'cold-formed-steel', series: 'hollow' });
    expect(FAMILY_CLASSIFICATION.AUUB).toMatchObject({ standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU' });
    expect(FAMILY_CLASSIFICATION.AUWB.standard).toBe('AS/NZS 3679.2');
  });

  it('offers European tubes under Eurocode 3 and the Australian range under AS 4100', () => {
    const ec3 = codeFamilies('eurocode-3');
    for (const f of ['HFCHS', 'CFRHS', 'UPE', 'HD', 'HEAA', 'IPEA'] as const) expect(ec3).toContain(f);
    for (const f of ['CHS', 'RHS', 'SHS'] as const) expect(ec3).not.toContain(f);
    expect([...codeFamilies('as-4100')].sort()).toEqual(FAMILY_LIST.filter((f) => FAMILY_CLASSIFICATION[f].country === 'AU').sort());
    for (const f of FAMILY_LIST) expect(DESIGN_CODES.some((c) => c.families.includes(f)), f).toBe(true);
  });
});
