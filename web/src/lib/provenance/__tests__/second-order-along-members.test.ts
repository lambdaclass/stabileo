import { describe, expect, it } from 'vitest';
import { RESULT_CHANGES } from '../full-registry';
import { modelFeatures } from '../model-features';

const STEEL = { id: 1, name: 'F24', e: 200000, nu: 0.3, rho: 78.5, fy: 240, family: 'steel' };
const CONCRETE = { id: 1, name: 'H25', e: 25000, nu: 0.2, rho: 25, family: 'concrete' };
const features = (o: { order?: 'linear' | 'pdelta'; material?: object; section?: object; steel?: string; composite?: string } = {}) => modelFeatures({
  nodes: [[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }]],
  sections: [[1, o.section ?? { id: 1, name: 'HEB 200', shape: 'H', profileFamily: 'HEB' }]],
  materials: [[1, o.material ?? STEEL]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(o.composite ? { composite: { kind: o.composite } } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
  analysis: { perCombination: o.order ?? 'pdelta' },
  ...(o.steel ? { designData: { steelSheets: { code: o.steel } } } : {}),
} as never);

describe('who is told of the second order along the members', () => {
  it('both changes are registered on the features they depend on', () => {
    const when = (id: string) => RESULT_CHANGES.changes.find((c) => c.id === id)!.when;
    expect(when('steel-own-deflection')).toEqual({ all: ['steelOnItsOwnDeflection'] });
    expect(when('pdelta-moment-along-members')).toEqual({ allOf: [['members'], ['analysis:pdelta', 'combinationsByPDelta']] });
  });
  it('steel and composite columns, whatever the analysis', () => {
    for (const order of ['linear', 'pdelta'] as const) expect(features({ order }).has('steelOnItsOwnDeflection')).toBe(true);
    expect(features({ material: CONCRETE, composite: 'encased' }).has('steelOnItsOwnDeflection')).toBe(true);
    expect(features({ material: CONCRETE }).has('steelOnItsOwnDeflection')).toBe(false);
    for (const code of ['en1993-1-1', 'is800-2007']) expect(features({ steel: code }).has('steelOnItsOwnDeflection')).toBe(false);
    expect(features({ steel: 'en1993-1-1', section: { id: 1, name: 'C 180x70x20x3.2', shape: 'C', profileFamily: 'PKC' } }).has('steelOnItsOwnDeflection')).toBe(true);
    expect(features({ material: CONCRETE, composite: 'beam' }).has('steelOnItsOwnDeflection')).toBe(false);
  });
  it('members of any material whose combinations are solved by P-Delta', () => {
    expect(features({ material: CONCRETE }).has('combinationsByPDelta')).toBe(true);
    expect(features({ order: 'linear' }).has('combinationsByPDelta')).toBe(false);
  });
});
