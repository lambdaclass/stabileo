import { describe, expect, it } from 'vitest';
import { modelFeatures } from '../model-features';
import { regulationsForCountry } from '../../codes/country-defaults';
import { unsetBinding } from '../../codes/roles';

const snapshot = (country: string, o: { analysis?: string; steel?: boolean; code?: string; foreign?: string } = {}) => {
  const roles = regulationsForCountry(country);
  return {
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 4 }]], sections: [[1, { id: 1, name: 'HEA 200', shape: 'I' }]],
    materials: [[1, { id: 1, name: 'S355', e: 210000, nu: 0.3, rho: 78.5, fy: 355, family: 'steel' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    ...(o.analysis ? { analysis: { perCombination: o.analysis } } : {}),
    regulations: { version: 1, roles: o.steel === false ? { ...roles, steel: unsetBinding('steel') } : roles },
    designData: { ...(o.code ? { steelSheets: { code: o.code } } : {}), ...(o.foreign ? { foreignCodes: { steel: o.foreign } } : {}) },
  } as never;
};
const told = (...a: Parameters<typeof snapshot>) => modelFeatures(snapshot(...a)).has('swaySteelOnLinearAnalysis');

describe('who is told that first-order steel is held', () => {
  it('a linear project whose steel is read by the EN 1993-1-1 checker, bound, chosen or by its loads', () => {
    expect(['DE', 'GB', 'IN', 'ES', 'IT'].map((c) => told(c))).toEqual([true, true, true, true, true]);
    expect([told('GB', { steel: false }), told('IN', { steel: false }), told('AR', { code: 'ntc2018-steel' }), told('AR', { foreign: 'ec3' })]).toEqual([true, true, true, true]);
  });
  it('nobody else: a P-Delta project, or the codes that already held it', () => {
    expect([told('DE', { analysis: 'pdelta' }), told('IN', { analysis: 'pdelta' })]).toEqual([false, false]);
    expect(['AR', 'US', 'BR', 'MX', 'CO'].map((c) => told(c))).toEqual([false, false, false, false, false]);
    expect(told('DE', { code: 'aisc360-22' })).toBe(false);
  });
});
