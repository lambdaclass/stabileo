import { describe, it, expect } from 'vitest';
import * as EN from '../en-sections';
import * as ENH from '../en-hollow';
import * as AU from '../au-sections';
import * as IS from '../is-sections';
import * as JIS from '../jis-sections';
import * as BR from '../br-sections';
import * as BRWELD from '../br-welded-sections';
import * as AISC from '../aisc-sections';
import * as GB from '../gb-sections';
import * as MARKET from '../market-sections';
import * as CO from '../co-sections';
import * as ANGLES from '../market-angles';
import * as EC from '../ec-sections';
import { ALL_PROFILES, FAMILY_LIST, PROFILE_FAMILIES, familyToShape, profileByName, type ProfileFamily } from '../steel-profiles';
import { DESIGN_CODES, FAMILY_CLASSIFICATION, STANDARDS_BODIES, familyLabel } from '../section-catalog';
import { EN_HEM } from '../en-hem';

const rel = (a: number, b: number) => Math.abs(a - b) / b;
const NEW = [...Object.values(EN), ...Object.values(EC), ...Object.values(ENH), ...Object.values(AU), ...Object.values(IS), ...Object.values(JIS), ...Object.values(BR), ...Object.values(BRWELD),
  ...Object.values(AISC), ...Object.values(GB), ...Object.values(MARKET), ...Object.values(CO), ...Object.values(ANGLES)].flat();
const codeFamilies = (id: string) => DESIGN_CODES.find((c) => c.id === id)!.families;

describe('the world section catalogues', () => {
  it('ships every producer range that two sources confirm', () => {
    const count = (f: ProfileFamily) => PROFILE_FAMILIES[f].length;
    expect([count('IPEA'), count('IPEAA'), count('IPEO'), count('IPEV'), count('HEAA'), count('HEC'), count('HE')]).toEqual([18, 9, 13, 5, 24, 12, 16]);
    expect([count('HL'), count('HD'), count('HPE'), count('UBP'), count('UPE')]).toEqual([33, 42, 31, 17, 14]);
    expect([EN.EN_IPE_DEEP.length, EN.EN_HEA_DEEP.length, EN.EN_HEB_DEEP.length, EN.EN_UPN_EXTRA.length]).toEqual([5, 5, 5, 11]);
    expect([count('AUUB'), count('AUUC'), count('AUTFB'), count('AUPFC'), count('AUEA'), count('AUUA'), count('AUWB'), count('AUWC')]).toEqual([28, 13, 2, 10, 46, 19, 22, 18]);
    expect([count('AUCHS'), count('AUSHS'), count('AURHS')]).toEqual([73, 81, 85]);
    expect([count('HFCHS'), count('HFSHS'), count('HFRHS'), count('CFCHS'), count('CFSHS'), count('CFRHS')]).toEqual([97, 123, 161, 101, 96, 137]);
    expect([count('ISMB'), count('ISJB'), count('ISLB'), count('ISWB'), count('ISSC'), count('ISHB')]).toEqual([14, 4, 21, 14, 9, 17]);
    expect([count('ISMC'), count('ISJC'), count('ISLC'), count('ISMCP'), count('ISA')]).toEqual([20, 5, 15, 20, 202]);
    expect([count('NPB'), count('WPB'), count('PBP'), count('JISH'), count('JISI'), count('JISC')]).toEqual([70, 121, 32, 54, 14, 15]);
    expect([count('BRW'), count('BRHP')]).toEqual([99, 8]);
    expect([count('BRCS'), count('BRCVS'), count('BRVS'), count('BRCE'), count('BRCVE'), count('BRVE')]).toEqual([120, 134, 169, 13, 5, 18]);
    expect([count('STKR'), count('STK'), count('ISSHS'), count('ISRHS'), count('ISCHS')]).toEqual([212, 152, 58, 26, 80]);
    expect([count('AISCW'), count('AISCWT'), count('AISCHP'), count('AISCM'), count('AISCMT'), count('AISCS'), count('AISCST')]).toEqual([289, 289, 22, 16, 14, 28, 28]);
    expect([count('AISCC'), count('AISCMC'), count('AISCL'), count('AISCHSS'), count('AISCHSSR'), count('AISCPIPE')]).toEqual([32, 40, 137, 525, 189, 51]);
    expect([count('GBH'), count('GBHK'), count('GBI'), count('GBC'), count('GBPC'), count('GBL')]).toEqual([431, 378, 45, 41, 38, 215]);
    expect([count('GBSHS'), count('GBRHS'), count('GBCHS')]).toEqual([337, 601, 117]);
    expect([count('BRU'), count('BRUE'), count('BRCHS'), count('MXPC'), count('ECC'), count('ECG'), count('ECTUB'), count('ECCHS'), count('ECGI')]).toEqual([21, 25, 142, 6, 16, 16, 188, 67, 64]);
    expect([count('CLTUB'), count('CLCHS'), count('BDL'), count('VNH')]).toEqual([64, 21, 32, 40]);
    expect([count('COC'), count('COTUB'), count('COCHS'), count('PEL'), count('PHL')]).toEqual([46, 58, 18, 23, 70]);
    for (const p of NEW) expect(PROFILE_FAMILIES[p.family], p.name).toContain(p);
  });

  it('keeps the designation mass within 1.25 % of A at 7850 kg/m³ (Gerdau\'s nominal one within 3.1 %), plus half its last printed digit', () => {
    const misprinted = new Set(['ISMC 175 @ 22.7', 'ISMC 225 @ 30.7', 'AISC M4x4.08', 'AISC M3x2.9', 'AISC C3x3.5', '□260x180x12']);
    // AISC weighs HSS and pipe on the nominal wall but gives A on the design wall, 0.93 of it.
    const designWall = new Set(['AISCHSS', 'AISCHSSR', 'AISCPIPE']);
    const printed = (v: number) => 0.5 * 10 ** -((String(v).split('.')[1] ?? '').length) / v;
    for (const p of NEW) {
      const nominal = p.family === 'BRW' || p.family === 'BRHP' ? 0.031 : p.family === 'AISCPIPE' ? 0.04 : designWall.has(p.family) ? 0.035 : p.family.startsWith('AISC') ? 0.022 : 0.0125;
      const steel = designWall.has(p.family) ? p.a * 0.785 / 0.93 : p.a * 0.785;
      if (!misprinted.has(p.name)) expect(rel(steel, p.weight), p.name).toBeLessThan(nominal + printed(p.weight));
    }
  });

  it('gives every open section the dimensions its outline needs', () => {
    for (const p of NEW) {
      if (FAMILY_CLASSIFICATION[p.family].fidelity === 'propertiesOnly') continue;
      const shape = familyToShape(p.family);
      if (shape === 'RHS' || shape === 'CHS' || shape === 'L' || p.lip !== undefined) {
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
    expect(profileByName('ISMB 300')?.family).toBe('ISMB');
    expect(profileByName('ISHB 150 @ 30.6')?.b).toBe(153);
    expect(profileByName('ISA 50x50x5')?.family).toBe('ISA');
    expect(profileByName('H-400x200x8x13')?.family).toBe('JISH');
    expect(profileByName('[-200x80x7.5x11')?.family).toBe('JISC');
    expect(profileByName('W 310 x 38,7')?.family).toBe('BRW');
    expect(profileByName('W310x38.7')?.family).toBe('BRW');
    expect(profileByName('STKR 100x100x3.2')?.family).toBe('STKR');
    expect(profileByName('IS CHS 21.3x2')?.family).toBe('ISCHS');
    expect(profileByName('AISC W14x90')?.family).toBe('AISCW');
    expect(profileByName('W14x90')?.family).toBe('W');
    expect(profileByName('AISC HSS8x6x1/2')?.family).toBe('AISCHSS');
    expect(profileByName('H400x200x8x13')?.family).toBe('GBH');
    expect(profileByName('I20a')?.family).toBe('GBI');
    expect(profileByName('[20a')?.family).toBe('GBC');
    expect(profileByName('∠100x10')?.family).toBe('GBL');
    expect(profileByName('NBR Ue 200x75x25x3.00')?.family).toBe('BRUE');
    expect(profileByName('TCVN H 594x302x14x23')?.iz).toBe(10600);
    expect(profileByName('IPAC G 200x50x15x2')).toMatchObject({ family: 'ECGI', a: 6.34, iy: 354.94, iz: 18.6, r: 2 });
    expect(profileByName('INEN 200x70x4')).toMatchObject({ family: 'ECTUB', iy: 969.28, iz: 185.62 });
    expect(profileByName('INEN CHS 101.6x4')).toMatchObject({ family: 'ECCHS', a: 12.26, iy: 146.28 });
    expect(profileByName('Colmena C 220x80x19x2')).toMatchObject({ family: 'COC', a: 8.03, iy: 594.93, iz: 65.26, r: 4 });
    expect(profileByName('Colmena 200x100x4')).toMatchObject({ family: 'COTUB', iy: 1199.71, iz: 410.78 });
    expect(profileByName('PNS L 100x100x10')).toMatchObject({ family: 'PHL', weight: 15.04, r: 12, r2: 6 });
    expect(profileByName('Arequipa L 25x25x3')).toMatchObject({ family: 'PEL', weight: 1.11, r: 0 });
  });

  it('draws a tapered flange from the slope its own row tabulates', () => {
    const tapered = NEW.filter((p) => p.slope != null);
    expect(new Set(tapered.map((p) => p.family))).toEqual(new Set(['AUTFB', 'ISMB', 'ISJB', 'ISLB', 'ISWB', 'ISSC', 'ISHB', 'ISMC', 'ISJC', 'ISLC', 'ISMCP', 'JISI', 'JISC', 'GBI', 'GBC']));
    for (const p of tapered) expect(p.slope!, p.name).toBeLessThan(0.17);
    expect(profileByName('ISMB 300')!.slope).toBe(0.1405);
    expect(profileByName('ISHB 300')!.slope).toBe(0.0699);
  });

  it('carries the corrections the independent audit confirmed', () => {
    expect(profileByName('HL 1100 A')).toMatchObject({ r: 20, a: 436.5, iy: 867400, iz: 33120 });
    expect(profileByName('HL 1100 x 548')).toBeNull();
    expect(profileByName('WPB 250 x 250 x 73.14')?.b).toBe(250);
    expect(profileByName('STK 457.2x12.7')?.a).toBe(177.3);
    expect(profileByName('STKR 75x75x1.6')?.a).toBe(4.632);
    expect(profileByName('ISA 75x75x6')).toMatchObject({ a: 8.66, iy: 45.7, weight: 6.8 });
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
    for (const f of FAMILY_LIST) expect(STANDARDS_BODIES, f).toContain(FAMILY_CLASSIFICATION[f].standardsBody);
    expect(FAMILY_CLASSIFICATION.HFRHS).toMatchObject({ standard: 'EN 10210-2', material: 'hot-rolled-steel', series: 'hollow' });
    expect(FAMILY_CLASSIFICATION.CFRHS).toMatchObject({ standard: 'EN 10219-2', material: 'cold-formed-steel', series: 'hollow' });
    expect(FAMILY_CLASSIFICATION.AUUB).toMatchObject({ standard: 'AS/NZS 3679.1', standardsBody: 'SA/SNZ', country: 'AU' });
    expect(FAMILY_CLASSIFICATION.AUWB.standard).toBe('AS/NZS 3679.2');
    expect(FAMILY_CLASSIFICATION.ISMB).toMatchObject({ standard: 'IS 808', standardsBody: 'BIS', country: 'IN' });
    expect(FAMILY_CLASSIFICATION.WPB.standard).toBe('IS 12778');
    expect(FAMILY_CLASSIFICATION.JISH).toMatchObject({ standard: 'JIS G 3192', country: 'JP' });
    expect(FAMILY_CLASSIFICATION.BRW).toMatchObject({ standard: 'NBR 15980', standardsBody: 'ABNT', country: 'BR' });
    expect(FAMILY_CLASSIFICATION.AISCW).toMatchObject({ standard: 'ASTM A6', standardsBody: 'ASTM/AISC', country: 'US' });
    expect(FAMILY_CLASSIFICATION.GBH).toMatchObject({ standard: 'GB/T 11263', standardsBody: 'SAC', country: 'CN' });
    for (const f of ['AISCM', 'AISCMT', 'AISCS', 'AISCST', 'AISCC', 'AISCMC', 'AISCL'] as const) expect(FAMILY_CLASSIFICATION[f].fidelity, f).toBe('propertiesOnly');
  });

  it('offers each market its own mills beside the shapes its steel code is written for', () => {
    for (const id of ['ntc-acero', 'nec-se-ac', 'nch-427', 'bnbc-2020', 'nsr-10', 'e-090', 'nscp-2015', 'aisc-360-bo']) expect(codeFamilies(id), id).toEqual(expect.arrayContaining(['AISCW', 'AISCC', 'AISCL', 'AISCHSS']));
    expect(codeFamilies('ntc-acero')).toContain('MXPC');
    expect(codeFamilies('nec-se-ac')).toEqual(expect.arrayContaining(['ECC', 'ECG', 'ECGI', 'ECTUB', 'ECCHS']));
    expect(codeFamilies('nch-427')).toEqual(expect.arrayContaining(['CLTUB', 'CLCHS']));
    expect(codeFamilies('nsr-10')).toEqual(expect.arrayContaining(['IPE', 'HEA', 'COC', 'COTUB', 'COCHS']));
    expect(codeFamilies('e-090')).toContain('PEL');
    expect(codeFamilies('nscp-2015')).toEqual(expect.arrayContaining(['PHL', 'JISH', 'JISC', 'GBH', 'GBC']));
    expect(codeFamilies('aisc-360-bo')).toEqual(expect.arrayContaining(['BRW', 'BRHP', 'PEL']));
    expect(codeFamilies('tcvn-5575')).toEqual(['VNH', 'JISI', 'JISC']);
    expect(codeFamilies('nbr-8800')).toEqual(expect.arrayContaining(['BRU', 'BRUE', 'BRCHS', 'CFRHS', 'CFSHS']));
  });

  it('offers European tubes under Eurocode 3 and the Australian range under AS 4100', () => {
    const ec3 = codeFamilies('eurocode-3');
    for (const f of ['HFCHS', 'CFRHS', 'UPE', 'HD', 'HEAA', 'IPEA'] as const) expect(ec3).toContain(f);
    for (const f of ['CHS', 'RHS', 'SHS'] as const) expect(ec3).not.toContain(f);
    for (const [code, country] of [['as-4100', 'AU'], ['is-800', 'IN'], ['aij-steel', 'JP'], ['gb-50017', 'CN'], ['aisc-360', 'US']]) {
      expect([...codeFamilies(code)].sort(), code).toEqual(FAMILY_LIST.filter((f) => FAMILY_CLASSIFICATION[f].country === country).sort());
    }
    for (const f of ['BRW', 'BRHP', 'BRCS', 'BRCVS', 'BRVS', 'BRCE', 'BRCVE', 'BRVE'] as const) expect(codeFamilies('nbr-8800')).toContain(f);
    expect(FAMILY_CLASSIFICATION.BRCS).toMatchObject({ standard: 'NBR 5884', standardsBody: 'ABNT', country: 'BR' });
    expect(FAMILY_CLASSIFICATION.BRVE).toMatchObject({ standard: 'NBR 15279', standardsBody: 'ABNT', country: 'BR' });
    expect(profileByName('VE 350 x 35')?.weight).toBe(34.4);
    expect(profileByName('CS 300 x 62')?.family).toBe('BRCS');
    for (const f of FAMILY_LIST) expect(DESIGN_CODES.some((c) => c.families.includes(f)), f).toBe(true);
  });
});
