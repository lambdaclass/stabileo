import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const ID = 'member-stress-on-section-outline';
const IPE = { shape: 'I', b: 0.1, h: 0.2 };

function beam(section: object, type = 'frame', mode = 'pro'): string[] {
  const snapshot = {
    analysisMode: mode,
    nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 6, y: 0, z: 0 }]],
    elements: [[1, { id: 1, type, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]],
    materials: [[1, { id: 1, name: 'S235', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }]],
    sections: [[1, { id: 1, name: 'S', a: 0.01, iy: 1e-4, iz: 1e-4, ...section }], [2, { id: 2, name: 'unused', a: 0.01, iz: 1e-4, shape: 'L' }]],
    loads: [],
  } as unknown as FeatureSnapshot;
  return assessProject(snapshot, null, mode as 'pro').changes.map((change) => change.id);
}

describe('who is told that member stresses are read on the outline of the section', () => {
  it.each([
    ['a turned section', { ...IPE, rotation: 90 }],
    ['an angle', { shape: 'L' }],
    ['a pair of angles', { composition: { profileName: 'L 102x102x12.7', arrangement: 'doubleBack', gapMm: 10 } }],
    ['a drawn section', { drawn: { version: 1, refMaterialId: 1, parts: [{ id: 1 }] } }],
  ])('a frame member with %s, in PRO, in 3D and in 2D', (_what, section) => {
    for (const mode of ['pro', '3d', '2d']) expect(beam(section, 'frame', mode)).toContain(ID);
  });

  it.each([
    ['an upright I', IPE],
    ['one turned half a turn', { ...IPE, rotation: 180 }],
    ['a single catalogue profile that is symmetric', { ...IPE, composition: { profileName: 'IPE 200', arrangement: 'single', gapMm: 0 } }],
  ])('not a frame member with %s', (_what, section) => expect(beam(section)).not.toContain(ID));

  it('not a truss bar, which only takes axial force', () => expect(beam({ shape: 'L' }, 'truss')).not.toContain(ID));
});
