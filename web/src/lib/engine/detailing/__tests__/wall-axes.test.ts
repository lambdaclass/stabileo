import { describe, it, expect } from 'vitest';
import { stressAlongWall } from '../wall-axes';

const c = [{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }, { x: 2, y: 0, z: 1 }, { x: 0, y: 0, z: 1 }], n = { x: 0, y: -1 };
const s = { elementId: 1, sigmaXx: 1, sigmaYy: 2, tauXy: 3, mx: 4, my: 5, mxy: 6, sets: [{ mx: 7, my: 8, mxy: 9 }] };

describe('a wall shell\'s stresses in the wall\'s axes', () => {
  it('are its own when it is numbered from the foot along the wall', () => { expect(stressAlongWall(s, c, n)).toBe(s); });
  it('change places when it is numbered up the wall first', () => {
    expect(stressAlongWall(s, [c[1]!, c[2]!, c[3]!, c[0]!], n)).toEqual({ elementId: 1, sigmaXx: 2, sigmaYy: 1, tauXy: -3, mx: 5, my: 4, mxy: -6, sets: [{ mx: 8, my: 7, mxy: -9 }] });
  });
  it('keep the vertical stress and turn the shear seen from the other face', () => {
    const back = stressAlongWall(s, c, { x: 0, y: 1 });
    expect([back.sigmaXx, back.sigmaYy, back.tauXy]).toEqual([1, 2, -3]);
  });
});
