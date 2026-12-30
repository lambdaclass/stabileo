import { describe, it, expect } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import { columnCapacity, wallCapacity, wallStripCapacity } from '../interaction';
import { compressedSides, interactionOf, stateAt, stripPlot, surfaceOf } from '../interaction-view';
import type { SheetCode, WallAdopted } from '../types';
import { wallInPlane } from '../wall-member';
import type { WallRow } from '../wall-row';
import type { ColumnRow } from '../column-row';

const fmt = makeFmt('.'), mat = { fc: 25, fy: 420 };
const KERNEL: SheetCode[] = ['cirsoc201-2025', 'aci318-19'];
const ALL: SheetCode[] = [...KERNEL, 'en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023'];
const bars: WallAdopted = { curtains: 2, vertical: { diameter: 12, spacing: 0.2 }, horizontal: { diameter: 10, spacing: 0.2 }, boundary: { count: 4, diameter: 20 } };
const LOADS = [{ pu: 900, mu: 1500, muV: 12 }, { pu: 2400, mu: -2600, muV: -20 }, { pu: 300, mu: 400, muV: 0 }];
const wall = (code: SheetCode, a = bars): WallRow => rulesFor(code).wallRow(
  { key: 'wall:1', name: 'M1', length: 3, height: 3, thickness: 0.25, combos: LOADS.map((l, i) => ({ combo: `U${i}`, vu: 60, muH: 3, ...l })) },
  { mat, cover: 0.025, barDia: 12, diameters: [12, 16, 20, 25] }, a, fmt);
const column = (code: SheetCode): ColumnRow => rulesFor(code).columnRow(
  { key: 'column:1:0', name: 'C1', b: 0.4, h: 0.6, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [[700, 90, 40], [1800, 120, -70]].map(([pu, mx, my], i) => ({ combo: `U${i}`, pu: pu!, mxTop: mx!, mxBot: mx!, myTop: my!, myBot: my!, vx: 5, vy: 5 })) },
  { mat, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] }, { corner: 20, nx: 1, dx: 16, ny: 1, dy: 16, tieDia: 8, tieSpacing: 0.15 }, fmt);

describe('the figures of a section say what its check says', () => {
  it.each(KERNEL)('%s: a wall\'s neutral axis is the one its boundary elements are read from', (code) => {
    const r = wall(code), sides = compressedSides(interactionOf(r, code)!);
    const deepest = LOADS.map((l) => wallInPlane({ length: 3, thickness: 0.25, cover: r.cover, ...mat, pu: l.pu, mu: l.mu, r: r.adopted }).c!);
    expect(sides.map((s) => s.side)).toEqual(['left']);
    expect(sides[0]!.state.c).toBeCloseTo(Math.max(...deepest), 4);
    expect(sides[0]!.at).toBe(deepest.indexOf(Math.max(...deepest)));
    expect(Math.abs(sides[0]!.state.theta)).toBeCloseTo(Math.PI, 9);
  });

  it.each(KERNEL)('%s: a metre of wall reads on its own curve the ratio its row gives it out of its plane', (code) => {
    const r = wall(code), source = interactionOf(r, code)!, plot = stripPlot(source)!, c = wallStripCapacity(r, code)!;
    expect(plot.points.map((p) => p.at)).toEqual([0, 1]);
    try {
      for (const p of plot.points) {
        const s = source.strip!.combos[p.at]!.state!;
        expect(s.mx).toBe(Math.abs(LOADS[p.at]!.muV));
        expect(s.mx / c.along(s.n, 1, 0)!).toBeCloseTo(s.ratio, 3);
      }
    } finally { c.free?.(); }
  });

  it('en1992-1-1: the neutral axis of a wall balances its axial force, and no strip is drawn', () => {
    const r = wall('en1992-1-1'), source = interactionOf(r, 'en1992-1-1')!, c = wallCapacity(r, 'en1992-1-1')!;
    const s = c.state!(900, 0, 1)!;
    expect(s.c).toBeGreaterThan(0); expect(s.c).toBeLessThan(3);
    expect(s.strain.far).toBeCloseTo(s.strain.edge * (1 - s.dt / s.c), 12);
    expect(c.state!(2400, 0, 1)!.c).toBeGreaterThan(s.c);
    expect(stripPlot(source)?.line.length ?? 0).toBe(0);
  });

  it.each(ALL)('%s: a column\'s surface passes through its two curves at every level', (code) => {
    const r = column(code), source = interactionOf(r, code)!, s = surfaceOf(source)!, c = columnCapacity(r, code)!;
    try {
      const [tip, ...above] = s.rings;
      expect(tip!.points[0]!.mx).toBeCloseTo(c.along(tip!.n, 1, 0) ?? 0, 4);
      expect((tip!.n - c.limits.min) / (c.limits.max - c.limits.min)).toBeLessThan(1e-5);
      expect(s.rings).toHaveLength(16);
      for (const ring of above) {
        expect(ring.points[0]!.mx).toBeCloseTo(c.along(ring.n, 1, 0)!, 4);
        expect(ring.points[9]!.my).toBeCloseTo(c.along(ring.n, 0, 1)!, 4);
      }
      expect(s.reach.max).toBe(c.limits.max); expect(s.reach.min).toBe(c.limits.min);
    } finally { c.free?.(); }
  });

  it.each(KERNEL)('%s: the state of a column compresses the side its moments press', (code) => {
    const r = column(code), source = interactionOf(r, code)!;
    r.combos.rows.forEach((row, at) => {
      const s = stateAt(source, at)!, q = row.state!;
      expect(Math.sign(Math.sin(s.theta))).toBe(Math.sign(q.mx));
      expect(Math.sign(-Math.cos(s.theta))).toBe(Math.sign(q.my));
      expect(s.strain.edge).toBe(0.003);
      expect(s.dt).toBeGreaterThan(0.3);
    });
  });
});
