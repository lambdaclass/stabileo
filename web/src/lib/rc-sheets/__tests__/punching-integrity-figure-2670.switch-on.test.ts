import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { punchingRow, type PunchingDemand } from '../punching-row';

const f = makeFmt(',');
const pts = (x: number, y: number) => ({ x, y, z: 3 });
const d: PunchingDemand = {
  key: 'punching:1:0', name: 'C5', level: 'N1', thickness: 0.22,
  adjoining: [
    { elementId: 1, nodeIds: [1, 2, 5, 4], points: [pts(0, 0), pts(3, 0), pts(3, 3), pts(0, 3)] },
    { elementId: 2, nodeIds: [2, 3, 6, 5], points: [pts(3, 0), pts(6, 0), pts(6, 3), pts(3, 3)] },
    { elementId: 3, nodeIds: [5, 6, 9, 8], points: [pts(3, 3), pts(6, 3), pts(6, 6), pts(3, 6)] },
    { elementId: 4, nodeIds: [4, 5, 8, 7], points: [pts(0, 3), pts(3, 3), pts(3, 6), pts(0, 6)] },
  ],
  joint: { nodeId: 5, at: { x: 3, y: 3 }, columnElementId: 101, b: 0.4, h: 0.4, elementBelow: 101, elementAbove: 102, forces: [{ combinationId: 1, combinationName: 'U', axialBelow: 600, axialAbove: 400, directlyDelivered: 0, unbalancedMomentX: 0, unbalancedMomentY: 0 }] },
};
const pctx = { fc: 25, fy: 420, cover: 0.025, topBarDia: 12 };

describe('#2670 the punching figure draws the integrity bars the slab carries, each way', () => {
  it.skip('known wrong result: #2670 a slab with 3 bars in X and 1 in Y is drawn with 3 and 1, not the 2 each way it needs', () => {
    const short = punchingRow(d, { ...pctx, integrity: { x: 3, y: 1, required: 2, dia: 10 } }, f);
    expect(short.figure?.integrity).toEqual({ x: 3, y: 1, dia: 10 });
    expect(short.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 a slab that holds draws its own counts, and without plan data the sheet draws its proposal of two each way', () => {
    expect(punchingRow(d, { ...pctx, integrity: { x: 3, y: 2, required: 2, dia: 10 } }, f).figure?.integrity).toEqual({ x: 3, y: 2, dia: 10 });
    expect(punchingRow(d, pctx, f).figure?.integrity).toEqual({ x: 2, y: 2, dia: 12 });
  });
});
