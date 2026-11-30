import { describe, it, expect } from 'vitest';
import { barArea } from '../bars';
import { makeFmt } from '../format';
import { stairRow, type StairAdopted, type StairDemand } from '../stair-row';

const fmt = makeFmt('.');
const ctx = { fc: 25, fy: 420, cover: 0.025, diameters: [8, 10, 12, 16] };
const spec = { riser: 0.175, tread: 0.28, steps: 10, waist: 0.18, width: 1.2, landingBottom: 0.6, landingTop: 0.6, ends: 'monolithic' as const, finishes: 1, live: 5 };
const demand: StairDemand = { key: 'stair:e1', name: 'E1', source: 'desk', spec, place: null, quads: [], presumed: [] };
const proposed = stairRow(demand, ctx, undefined, fmt, 'cirsoc201-2025');
const withBars = (a: Partial<StairAdopted>) => stairRow(demand, ctx, { ...proposed.proposed, ...a }, fmt, 'cirsoc201-2025');
const line = (r: ReturnType<typeof stairRow>, label: string) => r.verifications.find((v) => v.label === label)!;
const phiMnText = (capacity: string | undefined) => Number(/φMn = ([\d.]+)/.exec(capacity ?? '')![1]);

const yieldingPhiMn = (dia: number, spacing: number, d: number) => {
  const as = (barArea(dia) * 1e-4) / spacing, a = (as * ctx.fy) / (0.85 * ctx.fc);
  return 0.9 * as * ctx.fy * (d - a / 2) * 1000;
};

describe('a stair section checked with the strain its steel reaches', () => {
  it.skip('known wrong result: #2670 fails main bars so heavy the steel does not yield, and credits less than the yielding formula', () => {
    const d = 0.18 - 0.025 - 0.0125;
    const as = (Math.PI * 0.025 ** 2) / 4 / 0.1, c = (as * ctx.fy) / (0.85 * ctx.fc) / 0.85;
    expect((0.003 * (d - c)) / c).toBeLessThan(ctx.fy / 200000);
    const r = withBars({ main: { dia: 25, spacing: 0.1 } });
    const flex = line(r, 'rcSheets.v.stairFlexure');
    expect(flex.ok).toBe(false);
    expect(r.status).toBe('fail');
    expect(phiMnText(flex.capacity)).toBeLessThan(yieldingPhiMn(25, 0.1, d) - 1);
  });

  it.skip('known wrong result: #2670 fails top bars so heavy the steel does not yield', () => {
    const r = withBars({ top: { dia: 25, spacing: 0.075 } });
    expect(line(r, 'rcSheets.v.stairTop').ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('credits the proposed bars, which yield, with the yielding formula', () => {
    expect(proposed.status).toBe('ok');
    const m = proposed.proposed.main, d = 0.18 - 0.025 - m.dia / 2000;
    expect(Math.abs(phiMnText(line(proposed, 'rcSheets.v.stairFlexure').capacity) - yieldingPhiMn(m.dia, m.spacing, d))).toBeLessThanOrEqual(0.05 + 1e-9);
  });
});

describe('a monolithic stair top face held to the least steel and the widest spacing', () => {
  it.skip('known wrong result: #2670 fails top bars wider apart than 3h and 30 cm', () => {
    const r = withBars({ top: { dia: 10, spacing: 0.35 } });
    expect(line(r, 'rcSheets.v.stairTop').ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it.skip('known wrong result: #2670 fails top bars below 0.0018·h even when they carry the moment', () => {
    const r = withBars({ top: { dia: 6, spacing: 0.1 } });
    expect((Math.PI * 0.006 ** 2) / 4 / 0.1).toBeLessThan(0.0018 * 0.18);
    expect(line(r, 'rcSheets.v.stairTop').ok).toBe(false);
    expect(r.status).toBe('fail');
  });

  it('passes top bars at the limit spacing with the least steel', () => {
    const r = withBars({ top: { dia: 10, spacing: 0.2 } });
    expect(line(r, 'rcSheets.v.stairTop').ok).toBe(true);
    expect(r.status).toBe('ok');
  });

  it('passes top bars at exactly 30 cm when they carry the moment and the least steel', () => {
    const r = withBars({ top: { dia: 12, spacing: 0.3 } });
    expect((Math.PI * 0.012 ** 2) / 4 / 0.3).toBeGreaterThanOrEqual(0.0018 * 0.18);
    expect(line(r, 'rcSheets.v.stairTop').ok).toBe(true);
  });
});
