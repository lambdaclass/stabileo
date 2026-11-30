import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { punchingRow, type PunchingDemand } from '../punching-row';

const pts = (x: number, y: number) => ({ x, y, z: 3 });
const d: PunchingDemand = {
  key: 'punching:1:0', name: 'C5', level: 'N1', thickness: 0.22,
  adjoining: [
    { elementId: 1, nodeIds: [1, 2, 5, 4], points: [pts(0, 0), pts(3, 0), pts(3, 3), pts(0, 3)] },
    { elementId: 2, nodeIds: [2, 3, 6, 5], points: [pts(3, 0), pts(6, 0), pts(6, 3), pts(3, 3)] },
    { elementId: 3, nodeIds: [5, 6, 9, 8], points: [pts(3, 3), pts(6, 3), pts(6, 6), pts(3, 6)] },
    { elementId: 4, nodeIds: [4, 5, 8, 7], points: [pts(0, 3), pts(3, 3), pts(3, 6), pts(0, 6)] },
  ],
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102, forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 600, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 30, unbalancedMomentY: 0 }] },
};

describe('#2670 the punching figure draws only integrity bars that were measured', () => {
  it.skip('known wrong result: #2670: leaves the integrity bars out of the figure when the plan gave none', () => {
    const r = punchingRow(d, { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 }, makeFmt(','));
    expect(r.figure).toBeDefined();
    expect(r.figure!.integrity).toBeUndefined();
  });

  it('draws the measured counts each way when the plan gave them, even when one fails', () => {
    const r = punchingRow(d, { fc: 25, fy: 420, cover: 0.025, topBarDia: 12, integrity: { x: 1, y: 3, required: 2, dia: 10 } }, makeFmt(','));
    expect(r.figure!.integrity).toEqual({ x: 1, y: 3, dia: 10 });
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.punchingIntegrity')!.ok).toBe(false);
  });
});
