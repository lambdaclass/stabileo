import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { flangeless, routeOf } from '../typology-routes';
import { sheetsLeftOut } from '../coverage';
import { beamDemands } from '../demands';
import type { FlangeSide } from '../../codes/cirsoc201/effective-flange';

describe('the design a typology takes', () => {
  it('sends masonry, precast, prestressed and composite elements away from the concrete rows', () => {
    expect(routeOf('wall', 'masonry')).toBe('masonry');
    expect(routeOf('wall', 'infill')).toBe('nonStructural');
    expect(routeOf('wall', 'partition')).toBe('nonStructural');
    expect(routeOf('wall', 'basement')).toBe('rc');
    expect(routeOf('slab', 'hollowCore')).toBe('precast');
    expect(routeOf('slab', 'postTensioned')).toBe('prestressed');
    expect(routeOf('beam', 'postTensioned')).toBe('prestressed');
    expect(routeOf('slab', 'composite')).toBe('composite');
    expect(routeOf('column', 'composite')).toBe('composite');
    expect(routeOf('slab', 'joist')).toBe('rc');
    expect(routeOf('beam', undefined)).toBe('rc');
  });

  it('gives a flat beam, one below the slab and the foundation and tie beams no flange', () => {
    for (const t of ['flat', 'below', 'foundation', 'tie', 'strap', 'boundary']) expect(flangeless(t), t).toBe(true);
    for (const t of ['dropped', 'inverted', undefined]) expect(flangeless(t), String(t)).toBe(false);
  });

  it('says why an element the concrete rows do not design is left to its own design, not that its layout failed', () => {
    const base = { looseElements: 0, looseShells: 0, covered: [], code: 'cirsoc201-2025' as const, columns: [], defaultFc: 25 };
    const left = sheetsLeftOut({ ...base, groups: [
      { id: 1, name: 'M1', kind: 'wall', route: 'masonry', elements: 0, shells: 6, memberKeys: ['q1', 'q2', 'q3', 'q4', 'q5', 'q6'] },
      { id: 2, name: 'L1', kind: 'slab', route: 'precast', elements: 0, shells: 4, memberKeys: ['q7', 'q8', 'q9', 'q10'] },
      { id: 3, name: 'V1', kind: 'beam', elements: 2, shells: 0, memberKeys: ['e1', 'e2'] },
    ] });
    expect(left.map((x) => [x.name, x.reason])).toEqual([['M1', 'masonry'], ['L1', 'precast'], ['V1', 'layout']]);
  });
});

describe('a slab\'s ribs on a beam', () => {
  const TEE: FlangeSide[] = [{ hf: 0.05, clear: 4 }, { hf: 0.05, clear: 4 }];
  const demand = (framing: 'rib' | 'beam') => {
    const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 3, y: 0, z: 3 }], [3, { id: 3, x: 6, y: 0, z: 3 }], [4, { id: 4, x: 3, y: 4, z: 3 }]]);
    const ef = (elementId: number, length: number) => ({
      elementId, length, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: 40, myEnd: 40, mzStart: 0, mzEnd: 0,
      releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
    });
    const elements = new Map<number, Record<string, unknown>>([
      [1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }], [2, { id: 2, nodeI: 2, nodeJ: 3, sectionId: 1 }],
      [3, { id: 3, nodeI: 2, nodeJ: 4, sectionId: 2, ...(framing === 'rib' ? { slabRib: 9 } : {}) }],
    ]);
    return beamDemands({
      nodes, elements, sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }], [2, { id: 2, b: 0.12, h: 0.3 }]]),
      supportNodes: new Set([1, 3]), shells: { nodes }, faces: false, flangeSides: () => TEE,
      groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1, 2], quads: [], plates: [] }],
      sets: [{ name: 'U1', result: { elementForces: [ef(1, 3), ef(2, 3), ef(3, 4)] } as unknown as AnalysisResults3D }],
    } as never)[0]!;
  };

  it('bring the slab\'s load spread along the beam: its flange is not cut as under a point load', () => {
    expect(demand('rib').flange?.reduced).toBeUndefined();
    expect(demand('beam').flange?.reduced, 'a beam framing in is a point load').toBe(true);
  });
});
