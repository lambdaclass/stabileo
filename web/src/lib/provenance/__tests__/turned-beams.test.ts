import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import type { FeatureSnapshot } from '../model-features';

interface Told { element?: object; section?: object; steel?: boolean; standing?: boolean; load?: object }
const told = (o: Told) => assessProject({
  analysisMode: 'pro',
  nodes: [[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: o.standing ? 0 : 5, y: 0, z: o.standing ? 6 : 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...o.element }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: 'S', a: 0.125, iz: 0.00065, iy: 0.0026, b: 0.25, h: 0.5, shape: 'rect', ...o.section }]],
  materials: [[1, o.steel ? { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } : { id: 1, name: 'H-30', e: 30000, nu: 0.2, rho: 25, fc: 30, fy: 30 }]],
} as unknown as FeatureSnapshot, null, 'pro').changes.map((change) => change.id);

const faces = (o: Told) => told(o).includes('beams-with-their-section-turned');
const y = (localYx: number, localYy: number, localYz: number) => ({ localYx, localYy, localYz });

describe('who is told that the top of a turned beam was taken for its underside', () => {
  it.each([90, 180, 270, -90])('a concrete beam rolled %d°, by itself or in its section', (rollAngle) => {
    expect(faces({ element: { rollAngle } })).toBe(true);
    expect(faces({ section: { rotation: rollAngle } })).toBe(true);
  });
  it('one whose stated local y turns it over, as reversing it in PRO did', () => {
    expect(faces({ element: y(0, -1, 0) })).toBe(true);
    expect(faces({ element: { ...y(0, 1, 0), nodeI: 2, nodeJ: 1, rollAngle: 0 } })).toBe(true);
  });
  it('a steel beam upside down with a flange held', () => {
    expect(faces({ steel: true, element: { rollAngle: 180, bracing: { top: [2.5] } } })).toBe(true);
    expect(faces({ steel: true, element: { rollAngle: 180, bracing: { top: 'continuous' } } })).toBe(true);
    expect(faces({ steel: true, element: { rollAngle: 180 } })).toBe(false);
    expect(faces({ steel: true, element: { bracing: { top: [2.5] } } })).toBe(false);
  });
  it('not a beam as drawn, one whose axes are stated where they already are, or a column', () => {
    expect(faces({})).toBe(false);
    expect(faces({ element: y(0, 1, 0) })).toBe(false);
    expect(faces({ element: { rollAngle: 360 } })).toBe(false);
    expect(faces({ standing: true, element: { rollAngle: 90 } })).toBe(false);
  });
});

describe('who is told that reversing a member in PRO changed it', () => {
  const reversed = (o: Told) => told({ ...o, element: { ...y(0, 1, 0), nodeI: 2, nodeJ: 1, rollAngle: 0, ...o.element } }).includes('members-told-from-their-other-end');
  it('one with its section turned, a tee, a held flange or ends off its nodes', () => {
    expect(reversed({ section: { rotation: 20 } })).toBe(true);
    expect(reversed({ section: { shape: 'T' } })).toBe(true);
    expect(reversed({ steel: true, element: { bracing: { top: [1] } } })).toBe(true);
    expect(reversed({ element: { offset: { frame: 'global', i: { x: 0.3, y: 0, z: 0 } } } })).toBe(true);
  });
  it('not a plain one, nor one never reversed', () => {
    expect(reversed({})).toBe(false);
    expect(told({ section: { rotation: 20 } })).not.toContain('members-told-from-their-other-end');
  });
});
