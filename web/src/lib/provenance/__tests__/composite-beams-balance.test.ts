import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';
import { unknownStamp } from '../solve-stamp';

const member = (composite?: object, steel = 'aisc360-22') => ({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 3 }], [2, { x: 6, y: 0, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(composite ? { composite } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6, b: 0.15, h: 0.3, shape: 'I', tw: 0.0071, tf: 0.0107 }]],
  materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
  regulations: { roles: { steel: { adapterId: steel } } },
}) as unknown as FeatureSnapshot;

const told = (snapshot: FeatureSnapshot) =>
  assessProject(snapshot, { ...unknownStamp(), resultsVersion: 1 } as never, 'pro').changes.some((change) => change.id === 'composite-beams-balance');

describe('who is told that composite beams were given too much moment', () => {
  const beam = { kind: 'beam', fc: 25, bEff: 1.5, tc: 0.08, studs: { count: 12, d: 0.019, fu: 415 } }, column = { kind: 'encased', fc: 25, b: 0.4, h: 0.5 };
  it('a composite beam, by any code', () => {
    expect(told(member(beam))).toBe(true);
    expect(told(member(beam, 'nbr8800-2024'))).toBe(true);
  });
  it('a composite column only by NBR 8800, whose concrete modulus changes', () => {
    expect(told(member(column, 'nbr8800-2024'))).toBe(true);
    expect(told(member(column))).toBe(false);
  });
  it('not a steel beam', () => {
    expect(told(member())).toBe(false);
    expect(told(member(undefined, 'nbr8800-2024'))).toBe(false);
  });
});
