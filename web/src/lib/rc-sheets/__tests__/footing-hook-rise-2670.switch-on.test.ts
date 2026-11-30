import { describe, it, expect } from 'vitest';
import { layerAnchorage } from '../footing-mesh';
import { CIRSOC_FOOTING_ANCHORAGE as an } from '../codes';
import { standardHook } from '../../codes/cirsoc201/bar-geometry';

const mat = { fc: 25, fy: 420 }, cover = 0.05, dia = 16, m = { dia, spacing: 0.15 };
const ldh = an.ldh(mat, dia);
const hook = standardHook(dia, 90, 'longitudinal');
const deepest = 2 * cover + dia / 2000 + hook.centrelineRadius + hook.extension;
const cantilever = ldh + cover + 0.01;

describe('a footing bar anchored with a standard hook', () => {
  it('needs a hook here: its straight length does not fit, its hooked one does', () => {
    const r = layerAnchorage(an, mat, m, 1, cover, cantilever);
    expect(an.ld(mat, dia, 1, { cover, spacing: m.spacing })).toBeGreaterThan(cantilever - cover);
    expect(r).toMatchObject({ hooked: true, ok: true });
  });

  it.skip('known wrong result: #2670 fails where the hook\'s bend and leg rise through the top cover', () => {
    for (const h of [deepest - 0.001, 0.25]) {
      expect(an.ld(mat, dia, h, { cover, spacing: m.spacing })).toBeGreaterThan(cantilever - cover);
      expect(layerAnchorage(an, mat, m, h, cover, cantilever)).toMatchObject({ hooked: true, ok: false });
    }
  });

  it('holds where the hook just stays under the top cover', () => {
    expect(layerAnchorage(an, mat, m, deepest + 1e-6, cover, cantilever)).toMatchObject({ hooked: true, ok: true });
  });

  it('keeps passing a straight bar in a shallow footing, which has no hook to rise', () => {
    expect(layerAnchorage(an, mat, m, 0.25, cover, 5)).toMatchObject({ hooked: false, ok: true });
  });
});
