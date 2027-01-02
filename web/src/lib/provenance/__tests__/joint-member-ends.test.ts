import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

const hold = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
const told = (o: { element?: object; support?: object; joints?: boolean; kind?: string; flat?: boolean; beam?: boolean }, id = 'joint-member-ends') => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, o.flat ? { x: 0, y: 4, z: 0 } : { x: 0, y: 0, z: 4 }], ...(o.beam ? [[3, { x: 4, y: 0, z: 0 }]] : [])],
  elements: [1, ...(o.beam ? [2] : [])].map((id) => [id, { id, type: 'frame', nodeI: 1, nodeJ: id + 1, materialId: 1, sectionId: 1, ...o.element }]),
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d', ...o.support }]], loads: [],
  sections: [1, 2].map((id) => [id, { id, name: `I ${id}`, a: 0.01, iz: 0.00002, iy: 0.0002, b: 0.2, h: 0.2 * id, tf: 0.015, tw: 0.008, shape: 'I' }]),
  materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  ...(o.joints === false ? {} : { jointDesigns: { version: 1, joints: [{ nodeId: 1, choices: { typology: { kind: o.kind ?? 'baseFixed', params: {} } } }] } }),
} as unknown as FeatureSnapshot, null, 'pro').changes.some((change) => change.id === id);

describe('who is told that joints were read at the wrong end', () => {
  it('a project with joints of its own, and a taper, a release or a support stated by its restraints or a spring', () => {
    expect(told({ element: { variableSection: { sectionJ: 2 } } })).toBe(true);
    expect(told({ element: { releaseJ: { my: true, mz: false, t: false } } })).toBe(true);
    expect(told({ support: { type: 'custom3d', dofRestraints: hold } })).toBe(true);
    expect(told({ support: { type: 'spring3d', krx: 100 } })).toBe(true);
    expect(told({ support: { type: 'pinned' } })).toBe(true);
  });
  it('one with a shear tab or a pinned base, and a plane frame opened in PRO', () => {
    expect(told({ kind: 'shearTab' })).toBe(true);
    expect(told({ kind: 'basePinned' })).toBe(true);
    expect(told({ flat: true, support: { type: 'fixed' } })).toBe(true);
  });
  it('one whose end plate, knee or gusset joins more than one member, and not one with a splice', () => {
    for (const kind of ['endPlate', 'knee', 'apex', 'gusset']) expect(told({ kind, beam: true }), kind).toBe(true);
    expect(told({ kind: 'splice', beam: true })).toBe(false);
  });
  it('not one of plain members on fixed supports, nor one without joints', () => {
    expect(told({})).toBe(false);
    expect(told({ support: { type: 'pinned3d' } })).toBe(false);
    expect(told({ kind: 'endPlate' })).toBe(false);
    expect(told({ joints: false, element: { variableSection: { sectionJ: 2 } } })).toBe(false);
  });
});

describe('who is told that a base takes the whole reaction', () => {
  const base = (o: Parameters<typeof told>[0]) => told(o, 'joint-base-reaction');
  it('a project with a base of its own, or with joints at the ends of a taper', () => {
    for (const kind of ['basePinned', 'baseFixed']) expect(base({ kind, beam: true }), kind).toBe(true);
    expect(base({ kind: 'endPlate', element: { variableSection: { sectionJ: 2 } } })).toBe(true);
  });
  it('not one whose joints are others, nor one without joints', () => {
    expect(base({ kind: 'endPlate', beam: true })).toBe(false);
    expect(base({ joints: false, element: { variableSection: { sectionJ: 2 } } })).toBe(false);
  });
});

describe('who is told that the anchors of a base changed', () => {
  it('a project with a base of its own, and no other', () => {
    for (const kind of ['basePinned', 'baseFixed']) expect(told({ kind, beam: true }, 'joint-base-anchors'), kind).toBe(true);
    expect(told({ kind: 'endPlate', element: { variableSection: { sectionJ: 2 } } }, 'joint-base-anchors')).toBe(false);
    expect(told({ joints: false }, 'joint-base-anchors')).toBe(false);
  });
});
