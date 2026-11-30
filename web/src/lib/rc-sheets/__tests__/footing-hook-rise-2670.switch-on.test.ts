import { describe, it, expect } from 'vitest';
import { layerAnchorage } from '../footing-mesh';
import { CIRSOC_FOOTING_ANCHORAGE as an } from '../codes';
import { standardHook } from '../../codes/cirsoc201/bar-geometry';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { groupDemand } from '../footing-choice';
import type { FootingContext, FootingDemand, FootingGroup } from '../footing-types';

const fmt = makeFmt('.');
const footingRow = rulesFor('cirsoc201-2025').footingRow;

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

  it('fails where the hook\'s bend and leg rise through the top cover', () => {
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

describe('a strip\'s hooked bottom bars', () => {
  const ctx: FootingContext = { fc: 25, fy: 420, cover, sizing: 'minimum', diameters: [16] };
  const column = (n: number, x: number): FootingDemand => ({
    key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y: 0, z: 0 }, column: { b: 0.4, h: 0.4, storey: 3 },
    service: { combo: 'D + L', N: 300, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
    combos: [{ combo: 'U', N: 420, Mx: 0, My: 0, Vx: 0, Vy: 0 }], soil: { name: 'S', allowable: 150 },
  });
  const strip: FootingGroup = { kind: 'strip', members: [column(1, 0), column(2, 2), column(3, 4)], axis: 'x', reason: 'overlap' };
  const proposed = footingRow(groupDemand(strip), ctx, undefined, fmt)!;
  const at = (h: number) => footingRow(groupDemand(strip), ctx, { ...proposed.adopted, h, x: { ...proposed.adopted.x, dia }, y: { ...proposed.adopted.y, dia } }, fmt)!;
  const anchor = (h: number) => at(h).verifications.find((v) => v.label === 'rcSheets.v.footGroupAnchor')!;

  it('fail their anchorage where the hook rises through the top cover', () => {
    expect(anchor(deepest - 0.001).ok).toBe(false);
  });

  it('keep the anchorage verdict of the hook length where the hook stays under the top cover', () => {
    const r = at(deepest + 0.01);
    const line = anchor(deepest + 0.01);
    expect(r.group!.anchorage.ld).toBeCloseTo(ldh, 9);
    expect(line.ok).toBe(r.group!.anchorage.ld <= r.group!.anchorage.available + 1e-9);
  });
});
