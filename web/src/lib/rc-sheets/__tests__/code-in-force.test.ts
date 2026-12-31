import { describe, expect, it } from 'vitest';
import { regulationsForCountry } from '../../codes/country-defaults';
import { JURISDICTIONS } from '../../codes/jurisdictions';
import { bindRole, unsetBinding, type ProjectRegulations, type RegulationRole } from '../../codes/roles';
import { modelFeatures } from '../../provenance/model-features';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';
import { steelCodeInForce } from '../../steel-sheets/code-in-force';
import { concreteCodeInForce } from '../code-in-force';
import { SHEET_CODE_LIST, SHEET_CODES } from '../types';

const chosen = (role: RegulationRole, id: string, revision = 1) => ({ ...bindRole(role, id), state: 'applied' as const, appliedAtRevision: revision });
const project = (country: string, change: Partial<ProjectRegulations> = {}): ProjectRegulations => ({ ...regulationsForCountry(country), ...change });
const concrete = (roles: ProjectRegulations, d: { own?: string; foreign?: string } = {}) => concreteCodeInForce({ ...d, roles });

const features = (roles: ProjectRegulations, designData = {}) => modelFeatures({
  analysisMode: 'pro',
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 4, y: 0, z: 0 }]],
  materials: [[1, { id: 1, name: 'H30', e: 25000, nu: 0.2, rho: 25, fy: 30 }], [2, { id: 2, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  sections: [[1, { id: 1, name: 'S', a: 0.01, iz: 1e-4, iy: 1e-4, j: 1e-5, b: 0.3, h: 0.3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }], [2, { id: 2, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 2, sectionId: 1 }]],
  regulations: { version: 1, roles }, designData,
} as never, { analysisMode: 'pro' } as never);

describe('the concrete code in force', () => {
  it.each(JURISDICTIONS.map((j) => j.id))('%s: a new project designs to its own concrete code, by its role or by its loads', (id) => {
    const roles = project(id);
    expect(SHEET_CODES[concrete(roles).code].option).toBe(roles.concrete.adapterId);
    expect(features(roles)).not.toContain('concreteCodeAsDeclared');
    expect(features(roles)).not.toContain('steelCodeFromConcrete');
  });

  it.each(SHEET_CODE_LIST)('%s chosen in the regulations is the one the sheets use, whatever the loads', (code) => {
    for (const country of ['AR', 'US', 'EU', 'ES', 'BR']) {
      expect(concrete(project(country, { concrete: chosen('concrete', SHEET_CODES[code].option) }))).toEqual({ code, from: 'role' });
    }
  });

  it('a role nobody chose does not replace the code the loads gave', () => {
    const roles = project('EU', { concrete: chosen('concrete', 'cirsoc', 0) });
    expect(concrete(roles)).toEqual({ code: 'en1992-1-1', from: 'loads', unsettled: 'cirsoc201-2025' });
    expect(features(roles)).not.toContain('concreteCodeAsDeclared');
  });

  it('the code picked on the sheet and the one the project designs to come first', () => {
    const roles = project('AR', { concrete: chosen('concrete', 'nbr6118-2023') });
    expect(concrete(roles, { own: 'is456-2000', foreign: 'ec2' })).toEqual({ code: 'is456-2000', from: 'own' });
    expect(concrete(roles, { foreign: 'ec2' })).toEqual({ code: 'en1992-1-1', from: 'foreign' });
    expect(concrete(roles, { own: 'not a code' })).toEqual({ code: 'nbr6118-2023', from: 'role' });
  });

  it('a project with nothing declared designs to CIRSOC 201', () => {
    expect(concreteCodeInForce({})).toEqual({ code: 'cirsoc201-2025', from: 'default' });
  });

  it.each([['ES', 'ce2021-steel', 'ce2021-concrete'], ['IT', 'ntc2018-steel', 'ntc2018-concrete']] as const)('%s: one material declared names the code of the other', (country, steel, sheet) => {
    const noSteel = project(country, { steel: unsetBinding('steel') }), noConcrete = project(country, { concrete: unsetBinding('concrete') });
    expect(steelCodeInForce({ roles: noSteel })).toEqual({ code: steel, from: 'home' });
    expect(concrete(noConcrete)).toEqual({ code: sheet, from: 'home' });
    expect(features(noSteel)).toContain('steelCodeFromConcrete');
    expect(features(noConcrete)).toContain('concreteCodeAsDeclared');
    const neither = project(country, { steel: unsetBinding('steel'), concrete: unsetBinding('concrete') });
    expect([steelCodeInForce({ roles: neither }).code, concrete(neither).code]).toEqual(['en1993-1-1', 'en1992-1-1']);
  });

  it('a country with load codes keeps the steel code of its loads', () => {
    for (const id of ['AR', 'US', 'BR', 'IN', 'PK', 'BO', 'VN']) {
      const { steel, ...rest } = project(id);
      expect(STEEL_SHEET_CODES[steelCodeInForce({ roles: rest }).code].adapterId).toBe(steel.adapterId);
    }
  });

  it('tells a saved project only where the chosen code and the one of its loads differ', () => {
    const other = project('EU', { concrete: chosen('concrete', 'nbr6118-2023') });
    expect(features(other)).toContain('concreteCodeAsDeclared');
    expect(features(other, { rcSheets: { code: 'nbr6118-2023' } })).not.toContain('concreteCodeAsDeclared');
    expect(features(project('EU', { concrete: chosen('concrete', 'eurocode') }))).not.toContain('concreteCodeAsDeclared');
  });
});
