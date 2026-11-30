import { describe, it, expect } from 'vitest';
import { makeFmt } from '../format';
import { cirsocSlabDevelopment } from '../slab-row';
import { stairRow, type StairAdopted, type StairDemand } from '../stair-row';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };
const base = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const demandOf = (spec: typeof base): StairDemand => ({ key: 'stair:e1', name: 'E1', source: 'desk', spec, place: null, quads: [], presumed: [] });
const rowOf = (spec: typeof base, a?: Partial<StairAdopted>) => {
  const proposed = stairRow(demandOf(spec), ctx, undefined, fmt, 'cirsoc201-2025');
  return a ? stairRow(demandOf(spec), ctx, { ...proposed.proposed, ...a }, fmt, 'cirsoc201-2025') : proposed;
};
const ldTop = (dia: number, spacing: number) => cirsocSlabDevelopment({ fc: ctx.fc, fy: ctx.fy }, dia, true, base.waist, { cover: ctx.cover, spacing }).ldM;
const seg = (p: [number, number], q: [number, number]) => Math.hypot(q[0] - p[0], q[1] - p[1]);
const topLine = (r: ReturnType<typeof stairRow>) => r.verifications.find((v) => v.label === 'rcSheets.v.stairTop')!;

describe('a monolithic stair\'s top bars reach by their own development length', () => {
  it.skip('known wrong result: #2670 the top bars\' reach takes the top bar\'s development length, not the bottom bar\'s', () => {
    const spec = { ...base, landingBottom: 0, landingTop: 0 };
    const top = { dia: 16, spacing: 0.2 };
    const r = rowOf(spec, { main: { dia: 8, spacing: 0.2 }, top });
    const foot = r.bars.find((b) => b.role === 'topFoot')!;
    const [, start, end] = foot.shape.pts as Array<[number, number]>;
    expect(seg(start!, end!)).toBeCloseTo(r.section.run / 4 + ldTop(16, 0.2), 2);
  });

  it('with the same diameter top and bottom the reach is unchanged', () => {
    const spec = { ...base, landingBottom: 0, landingTop: 0 };
    const r = rowOf(spec, { main: { dia: 12, spacing: 0.15 }, top: { dia: 12, spacing: 0.15 } });
    const [, start, end] = r.bars.find((b) => b.role === 'topFoot')!.shape.pts as Array<[number, number]>;
    expect(seg(start!, end!)).toBeCloseTo(r.section.run / 4 + ldTop(12, 0.15), 2);
  });
});

describe('a monolithic stair\'s head top steel across the last riser', () => {
  const sTopOf = (r: ReturnType<typeof stairRow>) => r.section.landingBottom + r.section.run + r.section.landingTop - (ctx.cover + (r.adopted.top!.dia / 2000));
  const reachOf = (r: ReturnType<typeof stairRow>) => (r.section.landingBottom + r.section.run + r.section.landingTop) / 4 + ldTop(r.adopted.top!.dia, r.adopted.top!.spacing);

  it.skip('known wrong result: #2670 where the reach passes the last riser, the bar crossing up the flight\'s top layer reaches as far', () => {
    const r = rowOf(base);
    const sRiser = base.landingBottom + r.section.run;
    expect(sTopOf(r) - reachOf(r)).toBeLessThan(sRiser);
    const landing = r.bars.find((b) => b.role === 'landing')!;
    expect(Math.min(...landing.shape.pts.map((p) => p[0]))).toBeLessThanOrEqual(sTopOf(r) - reachOf(r) + 1e-3);
  });

  it.skip('known wrong result: #2670 a crossing bar with less steel than the top bars fails the top check', () => {
    const r = rowOf(base, { main: { dia: 8, spacing: 0.2 }, top: { dia: 12, spacing: 0.1 } });
    expect(topLine(r).ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('the proposed bars pass, the crossing bars carrying at least the top steel', () => {
    const r = rowOf(base);
    expect(topLine(r).ok).toBe(true);
    expect(r.status).toBe('ok');
  });

  it('a stair with no head landing has no crossing bar and keeps its top check', () => {
    const r = rowOf({ ...base, landingTop: 0 });
    expect(r.bars.some((b) => b.role === 'landing')).toBe(false);
    expect(topLine(r).ok).toBe(true);
  });
});
