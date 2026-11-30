import { describe, expect, it } from 'vitest';
import { makeFmt } from '../format';
import { stairRow, type StairDemand } from '../stair-row';
import { developedLength } from '../shape';
import { stairBars3d } from '../rebar-3d-stairs';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const row = (over: Partial<StairDemand['spec']> = {}, place: StairDemand['place'] = null) => stairRow({ key: 'stair:e1', name: 'E1', source: 'desk', spec: { ...spec, ...over }, place, quads: [], presumed: [] }, ctx, undefined, fmt, 'cirsoc201-2025');

const gaps = (rows: ReadonlyArray<[number, number]>) => rows.slice(1).map((p, i) => Math.hypot(p[0] - rows[i]![0], p[1] - rows[i]![1]));

describe('#2670 a stair\'s bars are never further apart than their adopted spacing', () => {
  it.skip.each([1.2, 1.25, 1.0, 0.9])('known wrong result: #2670 across a %s m flight the main and top bars span the width at no more than their spacing', (width) => {
    const r = row({ width });
    for (const b of r.bars.filter((x) => !x.rows)) {
      const span = width - 2 * ctx.cover - b.dia / 1000;
      expect(b.count, `${b.role}`).toBe(Math.ceil(span / b.spacing - 1e-9) + 1);
      expect(span / (b.count - 1)).toBeLessThanOrEqual(b.spacing + 1e-9);
      expect(span / (b.count - 2)).toBeGreaterThan(b.spacing);
    }
  });

  it.skip.each([0.4, 0.55, 0.7])('known wrong result: #2670 distribution rows along one run, bottom landing %s m, sit at no more than the distribution spacing', (landingBottom) => {
    const b = row({ landingTop: 0, landingBottom }).bars.find((x) => x.role === 'dist')!;
    const g = gaps(b.rows!);
    expect(g.length).toBeGreaterThan(4);
    for (const x of g) expect(x).toBeLessThanOrEqual(b.spacing + 1.5e-3);
    expect(Math.max(...g)).toBeGreaterThan(b.spacing / 2);
  });

  it.skip('known wrong result: #2670 every bar\'s length is its developed length on the mandrel, the length the schedule cuts', () => {
    const r = row();
    for (const b of r.bars.filter((x) => x.shape.pts.length > 2)) expect(b.length, b.role).toBeCloseTo(developedLength(b.shape), 3);
  });

  it.each([1.2, 1.25, 0.9])('in 3D a %s m flight stands each bar along the run inside its width, no further apart than the spacing', (width) => {
    const r = row({ width }, { x: 2, y: 5, z: 3, dir: { x: 0, y: 1 } });
    const bars = stairBars3d(r, ctx.cover);
    for (const b of r.bars.filter((x) => !x.rows)) {
      const xs = bars.filter((q) => q.mark === b.mark).map((q) => q.segments[0]![0]![0] - 2).sort((p, q) => p - q);
      expect(xs, b.role).toHaveLength(b.count);
      expect(xs[0]! - b.dia / 2000).toBeGreaterThanOrEqual(-width / 2 + ctx.cover - 1e-9);
      expect(xs.at(-1)! + b.dia / 2000).toBeLessThanOrEqual(width / 2 - ctx.cover + 1e-9);
      for (const g of gaps(xs.map((x) => [x, 0] as [number, number]))) expect(g).toBeLessThanOrEqual(b.spacing + 1e-9);
    }
  });
});
