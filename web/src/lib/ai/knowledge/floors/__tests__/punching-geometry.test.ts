import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import type { XY } from '../../../../pro/ai-building/plan-spec';
import { parseFloorBrief } from '../brief';
import { floorOptions, type FloorOption } from '../options';

/*
 * The shear about every column of a floor with no beams, worked out again from the building as it is
 * drawn: the control perimeter traced point by point and cut by the outline of the slab.
 */
type Poly = XY[];
const area = (p: Poly) => Math.abs(p.reduce((t, a, i) => { const b = p[(i + 1) % p.length]!; return t + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

/** Around a square of `side`, at `off` from its faces, with the corners round or square. */
function around([cx, cy]: XY, side: number, off: number, round: boolean): Poly {
  const h = side / 2, N = 64, out: Poly = [];
  for (let q = 0; q < 4; q++) {
    const [ux, uy] = [Math.cos((q * Math.PI) / 2), Math.sin((q * Math.PI) / 2)], at = (a: number, b: number): XY => [cx + a * ux - b * uy, cy + a * uy + b * ux];
    for (let k = 0; k < N; k++) out.push(at(h + off, -h + (side * k) / N));
    for (let k = 0; k < N; k++) {
      const a = (k / N) * (Math.PI / 2);
      if (round) out.push(at(h + off * Math.cos(a), h + off * Math.sin(a)));
      else out.push(k < N / 2 ? at(h + off, h + (2 * off * k) / N) : at(h + off * (2 - (2 * k) / N), h + off));
    }
  }
  return out.filter((p, i) => { const b = out[(i + 1) % out.length]!; return Math.hypot(p[0] - b[0], p[1] - b[1]) > 1e-12; });
}

/** What of a closed line and of the area in it falls on a rectangle. */
function within(p: Poly, [x0, y0, x1, y1]: [number, number, number, number]): { length: number; area: number } {
  const on = (x: number, y: number) => x > x0 - 1e-9 && x < x1 + 1e-9 && y > y0 - 1e-9 && y < y1 + 1e-9;
  let length = 0;
  p.forEach((a, i) => { const b = p[(i + 1) % p.length]!; if (on((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)) length += Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const cut = (poly: Poly, k: 0 | 1, lim: number, keep: 1 | -1): Poly => poly.flatMap((a, i) => {
    const b = poly[(i + 1) % poly.length]!, da = keep * (a[k] - lim), db = keep * (b[k] - lim), t = da / (da - db);
    const cross: Poly = da * db < 0 ? [[a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])]] : [];
    return [...(da >= 0 ? [a] : []), ...cross];
  });
  return { length, area: area(cut(cut(cut(cut(p, 0, x0, 1), 0, x1, -1), 1, y0, 1), 1, y1, -1)) };
}

const BARS = 0.035, FC = 25;

function worst(o: FloorOption, live: number, dead: number, code: 'aci' | 'en'): number {
  const top = o.spec.levels.at(-1)!.name, outline = o.spec.slabs.find((s) => s.level === top)!.outline!;
  const box: [number, number, number, number] = [Math.min(...outline.map((p) => p[0])), Math.min(...outline.map((p) => p[1])), Math.max(...outline.map((p) => p[0])), Math.max(...outline.map((p) => p[1]))];
  const lines = (k: 0 | 1) => [...new Set(o.spec.columns.map((c) => c.at[k]))].sort((a, b) => a - b);
  const share = (v: number, l: number[]) => { const i = l.indexOf(v); return ((l[i + 1] ?? v) - (l[i - 1] ?? v)) / 2; };
  const gx = lines(0), gy = lines(1), d = o.slabM - BARS;
  return Math.max(...o.spec.columns.map((c) => {
    expect(c.b).toBe(c.h);
    const free = Number(c.at[0] === gx[0] || c.at[0] === gx.at(-1)) + Number(c.at[1] === gy[0] || c.at[1] === gy.at(-1));
    const u = within(around(c.at, c.b, code === 'aci' ? d / 2 : 2 * d, code === 'en'), box), A = share(c.at[0], gx) * share(c.at[1], gy), beta = [1.15, 1.4, 1.5][free]!;
    if (code === 'en') {
      const k = Math.min(2, 1 + Math.sqrt(200 / (d * 1000))), vRdc = Math.max(0.12 * k * (100 * 0.005 * FC) ** (1 / 3), 0.035 * k ** 1.5 * Math.sqrt(FC));
      const V = beta * (1.35 * dead + 1.5 * live) * (A - u.area), face = within(around(c.at, c.b, 0, false), box).length;
      expect(V / (Math.min(face, [Infinity, c.b + 3 * d, 3 * d][free]!) * d * 1000), 'at the face, EN 1992-1-1 6.4.5(3)').toBeLessThan(0.4 * 0.6 * (1 - FC / 250) * (FC / 1.5));
      return V / (u.length * d * 1000) / vRdc;
    }
    const size = Math.min(1, Math.sqrt(2 / (1 + 0.004 * d * 1000)));
    const vc = Math.min(0.33, 0.17 * (1 + 2 / 1), 0.083 * (2 + ([40, 30, 20][free]! * d) / u.length)) * size * Math.sqrt(FC);
    return (beta * (1.2 * dead + 1.6 * live) * (A - u.area)) / (0.75 * vc * 1000 * u.length * d);
  }));
}

describe('the shear about the columns of the building that is drawn', () => {
  it('traces the perimeters it is checked with', () => {
    const all: [number, number, number, number] = [-9, -9, 9, 9], r = 0.3;
    expect(within(around([0, 0], 0.4, r, false), all)).toEqual({ length: expect.closeTo(4 * 1, 9), area: expect.closeTo(1, 9) });
    expect(within(around([0, 0], 0.4, r, true), all).length).toBeCloseTo(1.6 + 2 * Math.PI * r, 3);
    expect(within(around([0, 0], 0.4, r, true), all).area).toBeCloseTo(0.16 + 1.6 * r + Math.PI * r * r, 3);
    expect(within(around([0, 0], 0.4, r, false), [0, 0, 9, 9])).toEqual({ length: expect.closeTo(1, 9), area: expect.closeTo(0.25, 9) });
  });

  it.each([['aci-318-19', 'aci'], ['cirsoc-201-2025', 'aci'], ['en-1992-1-1', 'en']] as const)('%s: no floor with no beams is proposed that its columns would punch through', { timeout: 60_000 }, (code, family) => {
    let seen = 0, outer = 0;
    const list = fc.array(fc.integer({ min: 40, max: 90 }).map((v) => v / 10), { minLength: 1, maxLength: 4 });
    fc.assert(fc.property(list, list, fc.integer({ min: 1, max: 8 }), fc.integer({ min: 0, max: 16 }), fc.constantFrom(2.6, 3, 4, 6, 8), (spans_x, spans_y, storeys, live, storey_height_m) => {
      const b = parseFloorBrief({ spans_x, spans_y, storeys, storey_height_m, dead_load: 1.5, live_load: live / 2 });
      for (const o of floorOptions(b, code).options) {
        if (o.beams) continue;
        seen++;
        if (o.columnsM.corner > 0.25) outer++;
        const columns = (25 * storey_height_m * o.spec.columns.reduce((n, c) => n + c.b * c.h, 0)) / (spans_x.reduce((n, v) => n + v, 0) * spans_y.reduce((n, v) => n + v, 0));
        const mine = worst(o, b.liveKnM2, o.ownKnM2 - columns + b.deadKnM2, family);
        expect(mine, `${o.id} ${JSON.stringify(b)}`).toBeLessThanOrEqual(1.002);
        expect(mine).toBeCloseTo(o.punching!, 1);
      }
    }), { seed: 20270101, numRuns: 400 });
    expect(seen).toBeGreaterThan(60);
    expect(outer).toBeGreaterThan(20);
  });
});
