import fc from 'fast-check';
import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import type { SlabDemand } from '../slab-row';
import { CIRSOC_SLAB_PLAN, slabPlan, type PlanColumn } from '../slab-plan';
import { barPositions } from '../slab-corner-integrity';
import { clearBands, clearRun, cutsAlong, shareOut, type Outline } from '../integrity-openings';
import { rulesFor } from '../codes';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, diameters: [6, 8, 10, 12, 16] };
const cirsoc = rulesFor('cirsoc201-2025');
const box = (x0: number, x1: number, y0: number, y1: number): Outline => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const turned = (hole: Outline, deg: number, at: { x: number; y: number }): Outline => hole.map((p) => {
  const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180), u = p.x - at.x, v = p.y - at.y;
  return { x: at.x + c * u - s * v, y: at.y + s * u + c * v };
});
const column: PlanColumn = { x: 6, y: 3, b: 0.4, h: 0.4 };
const corners = [0, 12].flatMap((x) => [0, 6].map((y) => ({ x, y, b: 0.4, h: 0.4 })));
const plan = (openings: Outline[], inner: PlanColumn = column) => {
  const demand: SlabDemand = {
    key: 'P', name: 'P', level: 'N1', lx: 12, ly: 6, h: 0.2, bounds: { x0: 0, x1: 12, y0: 0, y1: 6, z: 3 }, openings: openings.map((o) => o.map((p) => ({ ...p }))),
    m: { bottomX: { value: 12 }, bottomY: { value: 12 }, topX: { value: 0 }, topY: { value: 0 } },
  };
  return slabPlan('N1', [cirsoc.slabRow(demand, ctx, undefined, f)], { level: 'N1', beams: [], columns: [...corners, inner] }, { ...ctx, bent: false, columnInset: 0.05 }, CIRSOC_SLAB_PLAN);
};
const of = (p: ReturnType<typeof plan>, dir: 'x' | 'y') => p.integrity.find((k) => k.dir === dir && Math.abs(k.x - 6) < 1e-9 && Math.abs(k.y - 3) < 1e-9)!;
const added = (p: ReturnType<typeof plan>, dir: 'x' | 'y') => p.packages.filter((k) => k.kind === 'integrity' && k.dir === dir && k.from < 6.2 && k.to > 5.8);
const bare = plan([]);
const lap = bare.anchorage.find((a) => a.dia === of(bare, 'x').dia)!;
const inCore = (v: number, c: number) => v >= c - 0.15 - 1e-9 && v <= c + 0.15 + 1e-9;
/** Whether the segment along `dir` at `v` from `from` to `to` keeps `room` from the hole, by sampling its points. */
const keepsOff = (hole: Outline, dir: 'x' | 'y', v: number, from: number, to: number, room: number) => {
  const gap = (px: number, py: number) => {
    let inside = true, near = Infinity;
    hole.forEach((a, i) => {
      const b = hole[(i + 1) % hole.length]!, ex = b.x - a.x, ey = b.y - a.y, L = Math.hypot(ex, ey);
      if (ex * (py - a.y) - ey * (px - a.x) < 0) inside = false;
      const t = Math.max(0, Math.min(1, ((px - a.x) * ex + (py - a.y) * ey) / (L * L)));
      near = Math.min(near, Math.hypot(px - a.x - t * ex, py - a.y - t * ey));
    });
    return inside ? -near : near;
  };
  for (let i = 0; i <= 400; i++) { const s = from + ((to - from) * i) / 400; if (gap(dir === 'x' ? s : v, dir === 'x' ? v : s) < room - 2e-3) return false; }
  return true;
};

describe('integrity bars at a column with an opening beside it', () => {
  it('without openings the two bars each way are the slab\'s own or two added, as they were', () => {
    for (const d of ['x', 'y'] as const) { expect(of(bare, d).bars).toBeGreaterThanOrEqual(2); expect(of(bare, d).cut).toBeUndefined(); }
  });

  it('a bar an opening cuts before a lap past the core is not one of them', () => {
    const p = plan([box(6.3, 6.9, 2.5, 3.5)]), x = of(p, 'x'), y = of(p, 'y');
    expect(x.cut).toBeGreaterThan(0);
    expect(y.cut).toBeUndefined();
    expect(y.bars).toBe(of(bare, 'y').bars);
  });

  it('an opening past the lap changes nothing, and one a centimetre inside it cuts the bars', () => {
    const end = 6.15 + lap.lap;
    const beyond = of(plan([box(end + 0.01, end + 0.6, 2.5, 3.5)]), 'x'), within = of(plan([box(end - 0.05, end + 0.6, 2.5, 3.5)]), 'x');
    expect(beyond).toEqual(of(bare, 'x'));
    expect(within.cut).toBeGreaterThan(0);
  });

  it('an opening over half the core leaves the other half: the bars go there, clear of it and with their cover', () => {
    const hole = box(6.3, 7.2, 3.02, 3.6), p = plan([hole]), x = of(p, 'x');
    expect(x.bars).toBeGreaterThanOrEqual(2);
    expect(p.checks.filter((c) => c.kind === 'integrity').every((c) => c.ok)).toBe(true);
    const bars = added(p, 'x');
    for (const pk of bars) for (const v of barPositions(pk)) {
      expect(inCore(v, 3)).toBe(true);
      expect(keepsOff(hole, 'x', v, pk.from, pk.to, 0.025 + pk.bars.dia / 2000)).toBe(true);
    }
  });

  it('openings on both sides leave no room for the bars: the column does not verify, and it says how many were cut', () => {
    const p = plan([box(6.3, 6.9, 2.5, 3.5), box(5.1, 5.7, 2.5, 3.5)]), x = of(p, 'x');
    expect(x.bars).toBe(0);
    expect(x.cut).toBeGreaterThan(0);
    const c = p.checks.find((k) => k.kind === 'integrity' && k.dir === 'x' && k.where === '(6.00; 3.00)')!;
    expect([c.ok, c.cut]).toEqual([false, x.cut]);
    expect(p.ok).toBe(false);
  });

  it('with the slab ending at the opening on one side the bars are hooked there if the column gives them their hooked length', () => {
    const wide = { x: 6, y: 3, b: 0.6, h: 0.4 }, hole = box(6.35, 7, 2.5, 3.5), p = plan([hole], wide), x = of(p, 'x');
    const hooked = added(p, 'x');
    expect(x.bars).toBe(2);
    expect(hooked).toHaveLength(1);
    expect(hooked[0]!.to).toBeCloseTo(6.35 - 0.025, 9);
    expect(hooked[0]!.to - 5.7).toBeGreaterThanOrEqual(lap.ldh - 1e-9);
    const pts = hooked[0]!.shape.pts;
    expect(pts.at(-1)![1]).toBeGreaterThan(pts.at(-2)![1]);
    const slim = { x: 6, y: 3, b: 0.14, h: 0.4 }, short = plan([box(6.08, 7, 2.5, 3.5)], slim);
    expect(6.08 - 0.025 - 5.93).toBeLessThan(lap.ldh);
    expect(of(short, 'x').bars).toBe(0);
    expect(short.ok).toBe(false);
  });

  it('a turned opening cuts the bars its corner reaches and no others', () => {
    const at = { x: 6.75, y: 3.35 }, hole = turned(box(6.45, 7.05, 3.05, 3.65), 45, at), p = plan([hole]);
    const reach = Math.min(...hole.map((q) => q.y));
    expect(reach).toBeLessThan(3);
    expect(cutsAlong([hole], 'x', reach - 0.02, 0.006)).toEqual([]);
    expect(cutsAlong([hole], 'x', reach + 0.02, 0.006)).toHaveLength(1);
    expect(of(p, 'x').bars).toBeGreaterThanOrEqual(2);
  });

  it('whatever the opening, every bar counted runs its lap each way with none of it in the opening', () => {
    fc.assert(fc.property(fc.double({ min: -1.2, max: 1.2, noNaN: true }), fc.double({ min: -1.2, max: 1.2, noNaN: true }), fc.double({ min: 0.1, max: 0.9, noNaN: true }), fc.double({ min: 0.1, max: 0.9, noNaN: true }), fc.double({ min: 0, max: 90, noNaN: true }), (dx, dy, w, l, deg) => {
      const at = { x: 6 + dx, y: 3 + dy }, hole = turned(box(at.x - w / 2, at.x + w / 2, at.y - l / 2, at.y + l / 2), deg, at);
      const p = plan([hole]);
      for (const d of ['x', 'y'] as const) {
        const c = d === 'x' ? 6 : 3, o = d === 'x' ? 3 : 6, k = of(p, d), run = p.anchorage.find((a) => a.dia === k.dia)!;
        const whole = p.packages.filter((pk) => pk.dir === d && pk.layer === 'bottom').flatMap((pk) => barPositions(pk).filter((v) => inCore(v, o)).map((v) => ({ pk, v })))
          .filter(({ pk, v }) => pk.from <= c - 0.15 + 1e-6 && pk.to >= c + 0.15 - 1e-6
            && keepsOff(hole, d, v, Math.min(c - 0.2, Math.max(c - 0.15 - run.ld, pk.from)), c - 0.2, pk.bars.dia / 2000)
            && keepsOff(hole, d, v, c + 0.2, Math.max(c + 0.2, Math.min(c + 0.15 + run.ld, pk.to)), pk.bars.dia / 2000));
        if (k.bars >= k.required) expect(whole.length).toBeGreaterThanOrEqual(k.required);
      }
    }), { numRuns: 60, seed: 20270102 });
  });
});

describe('the strip an opening takes and the room it leaves', () => {
  it('a strip that only touches the opening\'s side is clear of it', () => {
    expect(cutsAlong([box(1, 2, 0, 1)], 'x', 1.1, 0.1)).toEqual([]);
    expect(cutsAlong([box(1, 2, 0, 1)], 'x', 1.0999, 0.1)).toEqual([[1, 2]]);
  });

  it('an opening wider than the strip cuts it from side to side, and a corner only as far as it reaches', () => {
    expect(cutsAlong([box(1, 2, -5, 5)], 'x', 0, 0.01)).toEqual([[1, 2]]);
    const [cut] = cutsAlong([[{ x: 1, y: 0.1 }, { x: 2, y: 1.1 }, { x: 0, y: 1.1 }]], 'x', 0, 0.2);
    expect(cut![0]).toBeCloseTo(0.9, 6);
    expect(cut![1]).toBeCloseTo(1.1, 6);
  });

  it('a run stops at the nearest opening each side, and at the column\'s face when the opening is against it', () => {
    const at = { from: 5.8, to: 6.2 };
    expect(clearRun([box(6.5, 7, 0, 6), box(6.9, 8, 0, 6), box(4, 5, 0, 6)], 'x', 3, 0.01, at)).toEqual({ from: 5, to: 6.5 });
    expect(clearRun([box(6.1, 7, 0, 6)], 'x', 3, 0.01, at)).toEqual({ from: -Infinity, to: 6.2 });
  });

  it('bars are shared over what is clear, the widest stretch first, and none where they do not fit', () => {
    const bands = clearBands([0, 1], (v) => v < 0.3 || v > 0.9);
    expect(bands).toHaveLength(2);
    expect(shareOut(bands, 2, 0.1)).toEqual([{ band: bands[0], count: 2 }]);
    expect(shareOut([[0, 0.01], [0.5, 0.505]], 2, 0.05)!.map((b) => b.count)).toEqual([1, 1]);
    expect(shareOut([[0, 0.01]], 2, 0.05)).toBeNull();
    expect(shareOut([], 2, 0.05)).toBeNull();
  });
});
