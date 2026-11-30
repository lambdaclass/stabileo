import { describe, expect, it } from 'vitest';
import * as sheets from '../wall-design';
import * as detailing from '../../engine/detailing/wall-design';

describe('#2670 one wall P-M check, by strain compatibility with the 0.80·Po cap', () => {
  it('leaves in-plane P-M to the strain-compatibility check alone', () => {
    expect('checkWallAxialFlexure' in sheets).toBe(false);
    expect('checkWallAxialFlexure' in detailing).toBe(false);
  });
});
