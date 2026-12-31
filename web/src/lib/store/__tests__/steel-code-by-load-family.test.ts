/** With no steel code bound, the steel sheet reads the code its load codes go with, the one a new project of that country binds; CIRSOC 301 only for Argentina's. */
import { afterEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import { steelSheetCode } from '../steel-sheet-code';
import { regulationsForCountry } from '../../codes/country-defaults';
import { FAMILY_STACKS, LOAD_FAMILY_CHOICES } from '../../codes/families/stacks';
import { JURISDICTIONS } from '../../codes/jurisdictions';
import { REGULATIONS_SCHEMA_VERSION, unsetBinding, type ProjectRegulations } from '../../codes/roles';

afterEach(() => modelStore.clear());
const inProject = (roles: ProjectRegulations) => { modelStore.clear(); modelStore.model.regulations = { version: REGULATIONS_SCHEMA_VERSION, roles } as never; return steelSheetCode(); };

describe('the steel code of a project that binds none', () => {
  it.each(LOAD_FAMILY_CHOICES.map((f) => [f, JURISDICTIONS.find((j) => j.loadFamily === f)!.id] as const))('%s loads: the same as in a new project (%s)', (family, country) => {
    const fresh = regulationsForCountry(country);
    expect(fresh.basis.adapterId).toBe(FAMILY_STACKS[family].basis);
    expect(inProject({ ...fresh, steel: unsetBinding('steel') })).toBe(inProject(fresh));
  });

  it.each([['PK', 'aisc360-22'], ['BO', 'aisc360-22'], ['VN', 'en1993-1-1'], ['AR', 'cirsoc301-2018']] as const)('%s: %s', (country, code) => {
    expect(inProject({ ...regulationsForCountry(country), steel: unsetBinding('steel') })).toBe(code);
  });
});
