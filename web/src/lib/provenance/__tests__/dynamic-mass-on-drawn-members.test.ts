import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import { ANALYSIS_KINDS, type FeatureSnapshot } from '../model-features';
import { unknownStamp } from '../solve-stamp';

const beam = (more: object, mode = 'pro') => ({
  analysisMode: mode,
  nodes: [[1, { x: 0, y: 0, z: 3 }], [2, { x: 4, y: 0, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: 'HEB 200', a: 0.00781, iz: 5.696e-5, iy: 2.003e-5, b: 0.2, h: 0.2, shape: 'H', tw: 0.009, tf: 0.015 }]],
  materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  ...more,
}) as unknown as FeatureSnapshot;
const share = (nodeId: number, carrier?: number) => ({ loads: [{ type: 'nodal3d', data: { id: 1, nodeId, fx: 0, fy: 0, fz: -40, mx: 0, my: 0, mz: 0, ...(carrier ? { carrier } : {}) } }] });
const weight = (on: string, region: object) => ({ massSource: { kind: 'custom', factors: [], weights: [{ on, w: 5, region }] } });
const told = (snapshot: FeatureSnapshot, run: string[], mode = 'pro') =>
  assessProject(snapshot, { ...unknownStamp(), resultsVersion: 1, analyses: run, recorded: ANALYSIS_KINDS } as never, mode as never).changes.some((c) => c.id === 'dynamic-mass-on-drawn-members');

describe('who is told that the dynamic analyses read two masses on the pieces of the members', () => {
  it.each(['modal', 'spectral', 'timeHistory', 'harmonic'])('a weight on the members of a region, and a floor load at the second node, that ran %s', (run) => {
    expect(told(beam(weight('members', { kind: 'box', z: [3, 3] })), [run])).toBe(true);
    expect(told(beam(share(2, 1)), [run])).toBe(true);
  });
  it('not a weight on the whole model, a group or a zone, which could not be run, or a floor, nor a load at the first node or of no beam', () => {
    for (const more of [weight('members', { kind: 'all' }), weight('members', { kind: 'group', groupId: 1 }), weight('members', { kind: 'zone', zoneId: 1 }), weight('floor', { kind: 'box', z: [3, 3] }), share(1, 1), share(2)]) {
      expect(told(beam(more), ['modal'])).toBe(false);
    }
  });
  it('not a run that reads no mass, nor Basic', () => {
    expect(told(beam(share(2, 1)), ['linear', 'pdelta', 'buckling'])).toBe(false);
    expect(told(beam(share(2, 1), '3d'), ['modal'], '3d')).toBe(false);
  });
});
