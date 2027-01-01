import { describe, expect, it } from 'vitest';
import { REGULATION_ROLES, allOptionsForRole, findOption, optionIsAvailable } from '../../../../lib/codes/roles';
import { roleSelectOptions } from '../role-select-options';
import { choiceOf, roleCodes } from '../role-codes';

const later = (role: Parameters<typeof allOptionsForRole>[0]) => allOptionsForRole(role).filter((o) => !optionIsAvailable(o));

describe('the code and edition pickers of a role', () => {
  it('know the country of every code of every role, for the flag in front of its name', () => {
    for (const role of REGULATION_ROLES) {
      for (const c of roleCodes(roleSelectOptions(role, null), later(role), null)) expect(c.region, `${role}: ${c.code}`).toMatch(/^[A-Z]{2}$/);
    }
  });

  it('group the editions of one code, the current first and the superseded after, disabled when not offered', () => {
    const codes = roleCodes(roleSelectOptions('concrete', 'cirsoc'), later('concrete'), 'cirsoc');
    const cirsoc = choiceOf(codes, 'cirsoc')!;
    expect(cirsoc.name).toBe('CIRSOC 201');
    expect(cirsoc.region).toBe('AR');
    expect(cirsoc.editions.map((e) => [e.adapterId, e.edition, e.status, e.disabled])).toEqual([
      ['cirsoc', '2025', 'current', false],
      ['cirsoc-2005', '2005', 'superseded', true],
    ]);
    expect(cirsoc.pick).toBe('cirsoc');
    expect(codes.filter((c) => c.code === 'cirsoc-201')).toHaveLength(1);
  });

  it('list each concrete code the sheets design to once, by its own name', () => {
    const codes = roleCodes(roleSelectOptions('concrete', null), later('concrete'), null);
    expect(codes.map((c) => [c.name, c.pick, c.selectable])).toEqual([
      ['CIRSOC 201', 'cirsoc', true],
      ['ACI 318', 'aci-aisc', true],
      ['EN 1992-1-1', 'eurocode', true],
      ['BS EN 1992-1-1 + UK NA', 'bs-en1992-1-1', true],
      ['Código Estructural, Anejo 19', 'ce2021-concrete', true],
      ['NTC', 'ntc2018-concrete', true],
      ['TS 500', 'ts500-2000', true],
      ['IS 456', 'is456-2000', true],
      ['ABNT NBR 6118', 'nbr6118-2023', true],
      ['NSR-10 Título C', 'nsr10-c-2010', true],
      ['DS 60 (V. y U.)', 'ds60-2011', true],
      ['E.060 Concreto Armado', 'e060-2009', true],
      ['NTC-Concreto CDMX', 'ntc-concreto-2023', true],
      ['BNBC', 'bnbc2020-concrete', true],
      ['SNI 2847', 'sni2847-2019', true],
      ['TCVN 5574', 'tcvn5574-2018', true],
    ]);
  });

  it('pick the bound edition, or the first one offered when the code is not bound', () => {
    const codes = roleCodes(roleSelectOptions('wind', 'cirsoc102-2025'), later('wind'), 'cirsoc102-2025');
    expect(choiceOf(codes, 'cirsoc102-2025')!.pick).toBe('cirsoc102-2025');
    expect(choiceOf(codes, 'nothing')).toBeUndefined();
    expect(choiceOf(codes, null)).toBeUndefined();
  });

  it('keep the bound one of two options that name the same edition', () => {
    const ids = ['cirsoc101-2025-basis', 'cirsoc101-2025-loads'];
    const twins = ids.map((id) => findOption(id)!);
    for (const bound of ids) {
      const codes = roleCodes(twins.map((option) => ({ option, noModule: false })), [], bound);
      expect(choiceOf(codes, bound)?.pick, bound).toBe(bound);
    }
  });

  it('keep a bound code that is no longer offered, so the selector never reads unbound over a bound role', () => {
    const bound = findOption('masonry')!;
    const codes = roleCodes([{ option: bound, noModule: true }], [], 'masonry');
    expect(choiceOf(codes, 'masonry')!.editions[0]).toMatchObject({ adapterId: 'masonry', disabled: true, noModule: true });
    expect(choiceOf(codes, 'masonry')!.pick).toBe('masonry');
  });
});
