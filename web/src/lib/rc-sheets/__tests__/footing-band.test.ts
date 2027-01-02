import fc from 'fast-check';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import * as field from '../../engine/foundation/pressure-field';
import { CIRSOC_FOOTING_ANCHORAGE } from '../codes';
import { bandReading, bandsKept } from '../footing-band';
import { CIRSOC_ONE_WAY } from '../footing-design';
import { proposeGroupBars } from '../footing-group-propose';
import type { FootingContext, FootingDemand, FootingGroup } from '../footing-types';

vi.mock('../../engine/foundation/pressure-field', async (original) => {
  const real = await original<typeof field>();
  return { ...real, stripField: vi.fn(real.stripField) };
});
const solved = vi.mocked(field.stripField);
beforeEach(() => { solved.mockClear(); });

type Args = Parameters<typeof bandReading>;
const column = (x: number, y: number, N: number, w: number) => ({ demand: {} as never, x, y, b: 0.4, h: 0.5, anchor: [0, 0] as [number, number], N, w });
const real = (min: number, max: number) => fc.double({ min, max, noNaN: true });
const columns = fc.array(fc.record({ x: real(-2.6, 2.6), y: real(-1.6, 1.6), N: real(-300, 1500), w: real(-400, 400) }), { minLength: 1, maxLength: 4 })
  .map((cs) => cs.map((c) => column(c.x, c.y, c.N, c.w)));
const band: fc.Arbitrary<Args> = fc.record({ dir: fc.constantFrom('x' as const, 'y' as const), B: real(6, 8), L: real(4, 6), lo: real(-1.9, -0.2), hi: real(0.2, 1.9), cols: columns, d: real(0.1, 0.9), w: real(0, 30), lean: fc.option(real(0, 0.99)) })
  .map((o) => [{ B: o.B, L: o.L }, o.dir, o.lo, o.hi, o.cols, o.d, o.w, o.lean]);

describe('the strips of a base kept while its bars are tried', () => {
  it('read what each strip gives on its own, at every depth and in any order', () => {
    fc.assert(fc.property(fc.array(band, { minLength: 1, maxLength: 5 }), fc.array(real(0.1, 0.9), { minLength: 1, maxLength: 4 }), (bands, depths) => {
      const read = bandsKept();
      for (const d of [...depths, ...depths]) for (const [a, dir, lo, hi, cols, , w, lean] of bands) {
        expect(read(a, dir, lo, hi, cols, d, w, lean)).toStrictEqual(bandReading(a, dir, lo, hi, cols, d, w, lean));
      }
    }), { numRuns: 150 });
  });

  it('follow every one of their loads, columns and edges, changed in place', () => {
    fc.assert(fc.property(band, ([a, dir, lo, hi, cols, d, w, lean]) => {
      const read = bandsKept(), now = { ...a };
      const same = (edges: [number, number], weight: number, tilt: number | null | undefined) =>
        expect(read(now, dir, ...edges, cols, d, weight, tilt)).toStrictEqual(bandReading(now, dir, ...edges, cols, d, weight, tilt));
      same([lo, hi], w!, lean);
      for (const k of ['x', 'y', 'b', 'h', 'N', 'w'] as const) { cols[0]![k] += 0.07; same([lo, hi], w!, lean); }
      (cols as Array<Args[4][number]>).reverse(); same([lo, hi], w!, lean);
      now.B += 0.5; same([lo, hi], w!, lean);
      now.L += 0.5; same([lo, hi], w!, lean);
      same([lo - 0.1, hi], w!, lean);
      same([lo, hi + 0.1], w!, lean);
      same([lo, hi], w! + 5, lean);
      same([lo, hi], w!, lean === null ? 0.5 : null);
    }), { numRuns: 100 });
  });

  it('are in equilibrium: the shear past the face is the soil beyond it', () => {
    const q = 900 / 6, half = 0.2;
    for (const d of [0.3, 0.45, 0.6]) {
      const r = bandsKept()({ B: 6, L: 2 }, 'x', -1, 1, [column(0, 0, 900, 0)], d);
      expect(r.vu).toBeCloseTo(q * (3 - half - d), 6);
      expect(r.mBottom).toBeCloseTo(q * 3 * 1.5 - 450 * (half / 2), 6);
    }
  });

  it('solve each strip once, however many bars a mat tries', () => {
    const ctx: FootingContext = { fc: 25, fy: 420, cover: 0.05, sizing: 'minimum', diameters: [10, 12, 16, 20, 25] };
    const at = (n: number, x: number, y: number, N: number): FootingDemand => ({
      key: `footing:n${n}`, name: `C${n}`, nodeId: n, at: { x, y, z: 0 }, column: { b: 0.4, h: 0.4 },
      service: { combo: 'D + L', N, Mx: 0, My: 0, Vx: 0, Vy: 0 }, lateralLeftOut: 0,
      combos: [1.4, 0.9].map((k) => ({ combo: `U${k}`, N: k * N, Mx: 20 * k, My: -35 * k, Vx: 5, Vy: 3 })), soil: { name: 'S', allowable: 150 },
    });
    const g: FootingGroup = { kind: 'mat', members: [at(1, 0, 0, 700), at(2, 5, 0, 1100), at(3, 0, 4, 900), at(4, 5, 4, 600)], reason: 'overlap' } as FootingGroup;
    const size = { B: 7, L: 6, h: 0.6, ex: 0, ey: 0 }, code = { ...CIRSOC_ONE_WAY, anchorage: CIRSOC_FOOTING_ANCHORAGE };
    const apart = proposeGroupBars(g, ctx, size, code, bandReading), often = solved.mock.calls.length;
    solved.mockClear();
    expect(proposeGroupBars(g, ctx, size, code)).toStrictEqual(apart);
    expect(solved.mock.calls.length * 2).toBeLessThanOrEqual(often);
    expect(solved.mock.calls.length).toBeGreaterThan(0);
  });
});
