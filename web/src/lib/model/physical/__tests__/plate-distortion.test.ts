import { describe, it, expect } from 'vitest';
import { mitc4Distorted } from '../plate';

describe('a four-node shell the engine withholds as distorted (#798)', () => {
  it('passes a rectangle and a parallelogram near square, and takes a corner 10° off or a tapered cell', () => {
    expect(mitc4Distorted([[0, 0, 0], [1, 0, 0], [1, 0.5, 0], [0, 0.5, 0]])).toBe(false);
    expect(mitc4Distorted([[0, 0, 0], [1, 0, 0], [1.05, 0.5, 0], [0.05, 0.5, 0]])).toBe(false);
    expect(mitc4Distorted([[0, 0, 0], [1, 0, 0], [1.2, 0.5, 0], [0.2, 0.5, 0]]), 'a 22° shear').toBe(true);
    // The slab strip the residential building's mesh made: 0.15 wide at one end, 0.21 at the other.
    expect(mitc4Distorted([[16.10, 24.66, 2.8], [16.16, 25.14, 2.8], [15.95, 25.14, 2.8], [15.95, 24.66, 2.8]])).toBe(true);
  });
});
