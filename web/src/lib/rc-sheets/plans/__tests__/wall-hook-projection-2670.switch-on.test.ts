import { describe, it, expect } from 'vitest';
import type { Primitive } from '../../../sheets/primitives';
import { wallPlans } from '../wall-detail';
import { wallDetail } from '../../wall-detail';
import { wallHookTurn, wallHorizontalShapes } from '../../schedule/pieces';
import { rulesFor } from '../../codes';
import { ctx, wall } from './fixtures';
import type { WallRow } from '../../wall-row';

const code = 'cirsoc201-2025' as const;
const pointsOf = (p: Primitive) => (p.kind === 'polyline' ? p.points : p.kind === 'line' ? [p.a, p.b] : []);
const hor = (ps: readonly Primitive[]) => ps.filter((p) => /ST-ARM-HOR/.test(p.layer));

describe('#2670 a one-curtain wall\'s hooked horizontals', () => {
  const base = wall();
  const r: WallRow = { ...base, adopted: { ...base.adopted, curtains: 1 } };
  const d = wallDetail(r, code);
  const shape = wallHorizontalShapes(r, d, rulesFor(code).bends).horizontal;
  const [elevation, section] = wallPlans(r, [r], { ...ctx(20), code, group: 'M' });

  it('is a hooked wall whose hooks are bent in the wall\'s plane', () => {
    expect(d.ends.kind).toBe('hook');
    expect(shape.pts.some((q) => Math.abs(q[1]) > 1e-6)).toBe(true);
  });

  it('in section, every horizontal stays on its curtain from cover to cover: the hooks are seen end on', () => {
    const ys = d.horizontals.y.map((y) => y * 1000);
    const pts = hor(section!.primitives).flatMap(pointsOf);
    expect(pts.length).toBeGreaterThan(0);
    for (const q of pts) expect(ys.some((y) => Math.abs(q.y - y) < 1e-6), `(${q.x}, ${q.y})`).toBe(true);
  });

  it('in elevation, each level draws the scheduled shape with its hooks', () => {
    const lines = hor(elevation!.primitives).filter((p) => p.kind === 'polyline');
    const cov = r.cover * 1000;
    const levels = new Set(lines.map((p) => p.kind === 'polyline' ? Math.round(p.points[1]!.y * 1000) : 0));
    expect(levels.size).toBeGreaterThan(1);
    for (const p of lines) {
      if (p.kind !== 'polyline') continue;
      const y0 = p.points[1]!.y - shape.pts[1]![1] * 1000;
      const turn = wallHookTurn(r, undefined, shape, y0 / 1000);
      expect(p.points.map((q) => [q.x, q.y - y0])).toEqual(shape.pts.map(([u, w]) => [expect.closeTo(cov + u * 1000, 6), expect.closeTo(turn * w * 1000, 6)]));
      for (const q of p.points) { expect(q.y).toBeGreaterThanOrEqual(-1e-6); expect(q.y).toBeLessThanOrEqual(r.height * 1000 + 1e-6); }
    }
  });
});
