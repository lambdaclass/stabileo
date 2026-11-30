import { describe, expect, it } from 'vitest';
import * as sheets from '../wall-design';
import * as detailing from '../../engine/detailing/wall-design';

describe('known wrong result: #2670 a second wall P-M check without the 0.80·Po cap', () => {
  it.skip('leaves in-plane P-M to the strain-compatibility check alone', () => {
    expect('checkWallAxialFlexure' in sheets).toBe(false);
    expect('checkWallAxialFlexure' in detailing).toBe(false);
  });
});
