import { describe, expect, it } from 'vitest';
import { modelFeatures } from '../model-features';
import { regulationsForCountry } from '../../codes/country-defaults';
import { unsetBinding } from '../../codes/roles';

const snapshot = (country: string, o: { steel?: boolean; code?: string; foreign?: string; fy?: number; only?: string[] } = {}) => {
  const all = regulationsForCountry(country);
  const roles = o.only ? Object.fromEntries(Object.entries(all).map(([role, b]) => [role, o.only!.includes(role) ? b : unsetBinding(role as never)])) as typeof all : all;
  return {
    nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 5, y: 0, z: 0 }]], sections: [[1, { id: 1, name: 'IPE 300', shape: 'I' }]],
    materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: o.fy ?? 250, family: 'steel' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    regulations: { version: 1, roles: o.steel ? roles : { ...roles, steel: unsetBinding('steel') } },
    designData: { ...(o.code ? { steelSheets: { code: o.code } } : {}), ...(o.foreign ? { foreignCodes: { steel: o.foreign } } : {}) },
  } as never;
};
const told = (...a: Parameters<typeof snapshot>) => modelFeatures(snapshot(...a)).has('steelCodeFromLoads');

describe('who is told that the steel code of the loads changed', () => {
  it('a project with the loads of Pakistan, Bolivia or Vietnam and no steel code', () => {
    expect(['PK', 'BO', 'VN'].map((c) => told(c))).toEqual([true, true, true]);
  });
  it('one that binds only part of its load codes, or carries a steel code nobody reads', () => {
    expect(['PK', 'BO', 'VN'].map((c) => told(c, { only: ['loads'] }))).toEqual([true, true, true]);
    expect(told('PK', { foreign: 'an-older-code' })).toBe(true);
    expect(told('PK', { code: 'an-older-code' })).toBe(true);
    expect(told('PK', { only: [] })).toBe(false);
  });
  it('nobody else: another country, or a steel code of its own', () => {
    expect(['AR', 'US', 'IN', 'BR', 'GB', 'ID'].map((c) => told(c))).toEqual([false, false, false, false, false, false]);
    expect(told('PK', { steel: true })).toBe(false);
    expect(told('VN', { code: 'en1993-1-1' })).toBe(false);
    expect(told('BO', { foreign: 'aisc360' })).toBe(false);
  });
});
