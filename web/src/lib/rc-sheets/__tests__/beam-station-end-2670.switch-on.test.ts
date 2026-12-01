import { describe, it, expect } from 'vitest';
import { beamDemands } from '../demands';

const L = 5.12346;
const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: L, y: 0, z: 3 }]]);
const ef = { elementId: 1, length: L, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 30, vzEnd: 30, mxStart: 0, mxEnd: 0, myStart: -40, myEnd: 40, mzStart: 0, mzEnd: 0, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false };
const input = (faceJ: number) => ({
  nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: 0.2, h: 0.4 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
  groups: [{ id: 1, name: 'T1', kind: 'beam', elements: [1], quads: [], plates: [] }],
  sets: [{ name: 'U1', result: { elementForces: [ef] } }],
  faces: true, faceOffset: (_id: number, end: 'i' | 'j') => (end === 'j' ? faceJ : 0),
});

describe('#2670 a beam station within rounding of the span end', () => {
  it.skip.each([5e-6, 9e-6])('known wrong result: #2670: a support face %s m inside the end of a 5.12346 m span is read, not past the span', (faceJ) => {
    const d = beamDemands(input(faceJ) as never)[0]!;
    expect(d.env!.every((s) => s.x >= 0 && s.x <= L)).toBe(true);
    expect(d.env!.some((s) => s.x === L - faceJ)).toBe(true);
    expect(d.env!.some((s) => s.x === L)).toBe(true);
  });

  it('a face 1 mm inside the end keeps its station exactly (negative)', () => {
    const d = beamDemands(input(1e-3) as never)[0]!;
    expect(d.env!.some((s) => Math.abs(s.x - (L - 1e-3)) < 5e-5)).toBe(true);
    expect(d.env!.every((s) => s.x >= 0 && s.x <= L)).toBe(true);
  });
});
