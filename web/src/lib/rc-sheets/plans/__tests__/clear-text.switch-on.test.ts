/** What a wall, a column and a bent bar write about themselves stands clear of what they draw. */
import { describe, expect, it } from 'vitest';
import type { Primitive } from '../../../sheets/primitives';
import { dimensionGeometry, place } from '../../../sheets/primitives';
import { shapeFigure } from '../../../sheets/plans/bending-schedule';
import { columnElevationPrimitives, columnPlans } from '../column-elevation';
import { wallElevationPrimitives } from '../wall-detail';
import { columnStack, ctx, wall } from './fixtures';

type Of<K extends Primitive['kind']> = Extract<Primitive, { kind: K }>;
const of = <K extends Primitive['kind']>(ps: readonly Primitive[], kind: K) => ps.filter((p): p is Of<K> => p.kind === kind);
const o = { ...ctx(20), code: 'cirsoc201-2025' as const, group: 'V', endZones: false };

describe('a wall\'s elevation', () => {
  const row = wall();
  const xs = (ps: Primitive[]) => ps.flatMap((p) => (p.kind === 'line' ? [p.a.x, p.b.x] : p.kind === 'polyline' ? p.points.map((q) => q.x) : []));

  it('is dimensioned in height left of everything drawn, a column standing past its end included', () => {
    const half = 0.2, outline = [{ x: -half, y: -0.1 }, { x: half, y: -0.1 }, { x: half, y: 0.3 }, { x: -half, y: 0.3 }];
    const bars = [-0.16, 0.16].map((x) => ({ x, y: -0.06, dia: 16 }));
    const pier = { ...row, pier: { name: 'M1 + C1', ratio: 0.5, columns: [{ name: 'C1', outline, bars, label: '8Ø16', tieDia: 6, tieSpacing: 0.2 }] } } as unknown as typeof row;
    for (const r of [row, pier]) {
      const ps = place(wallElevationPrimitives(r, o, [r]), o.scale, { x: 0, y: 0 });
      const height = of(ps, 'dimension').find((d) => d.a.x === d.b.x && Math.abs(d.b.y - d.a.y - r.height * 50) < 0.1)!;
      expect(dimensionGeometry(height).line[0].x).toBeLessThan(Math.min(...xs(ps)) - 4);
    }
  });
});

describe('a column\'s elevation and section', () => {
  const rows = columnStack();

  it('writes every note beside the joints, not over them', () => {
    for (const r of rows) {
      const ps = columnElevationPrimitives(r, o, rows), edge = Math.max(...of(ps, 'polyline').flatMap((p) => p.points.map((q) => q.x)));
      const texts = of(ps, 'text');
      expect(texts.length).toBeGreaterThan(0);
      for (const t of texts) expect(t.at.x).toBeGreaterThan(edge);
    }
  });

  it('writes the hoop\'s name over the figure of its width, not on it', () => {
    const sec = place(columnPlans(rows[1]!, rows, o).find((d) => d.key.endsWith(':sec'))!.primitives, o.scale, { x: 0, y: 0 });
    const name = of(sec, 'text').find((t) => / Ø\d+ [\d.]+×[\d.]+$/.test(t.text))!;
    const top = Math.max(...of(sec, 'dimension').filter((d) => d.a.y === d.b.y).map((d) => dimensionGeometry(d).textAt.y));
    expect(name.at.y).toBeGreaterThanOrEqual(top + 2.5);
  });
});

describe('a bent bar\'s sketch', () => {
  const leg = (a: number[], b: number[]) => ({ lengthM: Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!), at: { x: (a[0]! + b[0]!) / 2, y: (a[1]! + b[1]!) / 2 }, horizontal: Math.abs(b[0]! - a[0]!) >= Math.abs(b[1]! - a[1]!) });
  const figure = (pts: number[][]) => {
    const xs = pts.map((p) => p[0]!), ys = pts.map((p) => p[1]!);
    return of(shapeFigure(pts.map(([x, y]) => ({ x: x!, y: y! })), pts.slice(1).map((p, i) => leg(pts[i]!, p)), { min: { x: Math.min(...xs), y: Math.min(...ys) }, max: { x: Math.max(...xs), y: Math.max(...ys) } }), 'text');
  };

  it('of a hoop has each side\'s length outside that side and its hooks\' inside', () => {
    const [hook, top, right, bottom, left, tail] = figure([[0.08, 0.28], [0, 0.36], [0.36, 0.36], [0.36, 0], [0, 0], [0, 0.36], [0.08, 0.28]]);
    expect(top!.at.y).toBeGreaterThan(30);
    expect(bottom!.at.y + 6).toBeLessThan(0);
    expect(right!.at.x).toBeGreaterThan(30); expect(right!.align).toBe('left');
    expect(left!.at.x).toBeLessThan(0); expect(left!.align).toBe('right');
    for (const h of [hook, tail]) { expect(h!.at.x).toBeGreaterThan(0); expect(h!.at.y).toBeLessThan(30); expect(h!.at.y).toBeGreaterThan(0); }
  });
});
