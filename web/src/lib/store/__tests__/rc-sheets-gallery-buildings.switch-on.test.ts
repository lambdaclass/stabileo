/**
 * The gallery's building with a lift and a stair, read by the reinforcement sheets: each flight of
 * its U stair a stair of the sheets with its landings and the nine risers it declares, designed and
 * verified, its bars inside its concrete in 3D, and the walls of its lift shaft and stairwell walls of
 * the sheets, storey by storey.
 */
import { describe, it, expect, beforeAll } from 'vitest';
import * as wasmSolver from '../../engine/wasm-solver';
import { buildSheetRows, type SheetRows } from '../rc-sheets.svelte';
import { bentPoints, local, solvedExample } from './rc-rebar-3d-fixture';
import { sheetBars3d, sheetGhosts3d } from '../rc-rebar-3d.svelte';
import { t } from '../../i18n';

describe('the building between party walls in the sheets', () => {
  let rows: SheetRows;
  beforeAll(async () => {
    await wasmSolver.initSolver();
    await solvedExample('pro-rc-party-wall');
    rows = buildSheetRows();
  }, 900_000);

  it('has its twelve flights as stairs of the risers they declare, each between its landings and verified, and its core walls', () => {
    const stairs = rows.stair;
    expect(stairs).toHaveLength(12);
    for (const s of stairs) {
      expect(s.demand.source).toBe('model');
      expect(s.demand.presumed).not.toContain('rcSheets.stair.presumedRiser');
      expect([s.demand.spec.steps, s.demand.spec.tread, s.demand.spec.width]).toEqual([9, expect.closeTo(0.33, 9), expect.closeTo(1.05, 9)]);
      expect(s.demand.spec.landingTop, `${s.demand.name}: the landing it arrives on`).toBeGreaterThan(1);
      expect(s.status, s.demand.name).toBe('ok');
    }
    // 1,5 m a flight in the ground floor's 3 m, 1,4 m above.
    expect(stairs.map((s) => s.demand.spec.riser.toFixed(4)).sort()).toEqual([...Array(10).fill('0.1556'), '0.1667', '0.1667']);
    expect(stairs.filter((s) => s.demand.spec.landingBottom > 1).length, 'every flight but the first leaves a landing').toBe(11);
    expect(new Set(stairs.map((s) => s.level)).size).toBe(6);
    expect(rows.wall.length).toBeGreaterThanOrEqual(5 * 7);
    expect(rows.slab.filter((r) => r.name.startsWith(t('exData.plate.flight').replace('{k}', '').trim())).map((r) => r.name), 'a flight is a stair of the sheets, never also a slab panel barred level').toEqual([]);
    expect(rows.slab.filter((r) => r.name.startsWith(t('exData.plate.landing')) || r.name.startsWith(t('exData.plate.floorLanding'))).length).toBe(12);
    const bars = sheetBars3d(rows).filter((b) => b.family === 'stair'), ghosts = sheetGhosts3d(rows).filter((g) => g.family === 'stair');
    expect(new Set(bars.map((b) => b.element)).size).toBe(12);
    const out = bars.flatMap((b) => bentPoints(b).flatMap((p) => {
      const d = Math.min(...ghosts.filter((g) => g.element === b.element).map((g) => { const q = local(g.frame, p); return Math.max(0, ...[0, 1, 2].map((i) => Math.max(g.from[i]! - q[i]!, q[i]! - g.to[i]!))); }));
      return d > 1e-3 ? [`${b.element} ${b.kind} ${d.toFixed(3)} m out`] : [];
    }));
    expect(out.slice(0, 5), 'every stair bar inside its stair\'s concrete').toEqual([]);
  });

  it('draws every bar inside the concrete, its columns flush with the slabs\' edges and its lift wall on the party line', () => {
    const ghosts = sheetGhosts3d(rows), bars = sheetBars3d(rows);
    const outBy = (g: (typeof ghosts)[number], p: readonly [number, number, number], under = 0) => {
      const q = local(g.frame, [...p]);
      return Math.max(...[0, 1, 2].map((i) => Math.max(g.from[i]! - (i === 2 ? under : 0) - q[i]!, q[i]! - g.to[i]!)));
    };
    const slab = Math.max(...rows.slab.map((r) => r.h)), walls = ghosts.filter((g) => g.family === 'wall');
    const out = new Map<string, number>();
    let points = 0, last = ghosts[0]!;
    /** The points of a bar lie in the same concrete, so the last one that held a point is asked first. */
    const held = (p: Parameters<typeof outBy>[1]): boolean => {
      if (outBy(last, p) <= 5e-3) return true;
      const g = ghosts.find((x) => outBy(x, p) <= 5e-3);
      if (g) last = g;
      return !!g;
    };
    for (const b of bars) for (const p of bentPoints(b)) {
      points++;
      if (held(p)) continue;
      // The floor under a wall that stands on its edge is the joint of the two.
      if (b.family === 'slab' && walls.some((g) => outBy(g, p, slab) <= 5e-3)) continue;
      out.set(`${b.element} ${b.kind}`, (out.get(`${b.element} ${b.kind}`) ?? 0) + 1);
    }
    expect(points).toBeGreaterThan(50_000);
    expect([...out]).toEqual([]);
    const plan = (r: { demand: { bounds?: { x0: number; x1: number; y0: number; y1: number } } }) => r.demand.bounds!;
    const x0 = Math.min(...rows.slab.map((r) => plan(r).x0)), x1 = Math.max(...rows.slab.map((r) => plan(r).x1));
    const columns = ghosts.filter((g) => g.family === 'column').map((g) => {
      const half = [0, 1].map((i) => (Math.abs(g.frame.x[i]!) * (g.to[0] - g.from[0]) + Math.abs(g.frame.y[i]!) * (g.to[1] - g.from[1])) / 2);
      return [g.frame.o[0] - half[0]!, g.frame.o[0] + half[0]!] as const;
    });
    expect(columns.length).toBeGreaterThan(0);
    for (const [a, b] of columns) { expect(a).toBeGreaterThanOrEqual(x0 - 1e-6); expect(b).toBeLessThanOrEqual(x1 + 1e-6); }
    expect(columns.some(([a]) => Math.abs(a - x0) < 1e-6)).toBe(true);
    const lift = rows.wall.filter((w) => Math.abs(w.demand.plan!.x1 - w.demand.plan!.x2) < 1e-6 && w.demand.plan!.x1 < x0 + 0.2);
    expect(lift.length).toBeGreaterThan(6);
    expect(new Set(lift.map((w) => (w.demand.plan!.x1 - w.thickness / 2 - x0).toFixed(6)))).toEqual(new Set(['0.000000']));
  });
});
