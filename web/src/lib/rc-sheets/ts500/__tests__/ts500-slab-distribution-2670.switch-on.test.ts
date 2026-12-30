import { describe, it, expect } from 'vitest';
import type { SlabDemand } from '../../slab-row';
import { meshArea } from '../../bars';
import { makeFmt } from '../../format';
import { ts500Rules } from '..';
import type { SlabEdge } from '../../deflection';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.02, diameters: [8, 10, 12] };
const slab = (bottomX: number, topX: number, topY = 0): SlabDemand => ({ key: 's', name: 'S', lx: 2, ly: 6, h: 0.12, m: { bottomX: { value: bottomX }, bottomY: { value: 0 }, topX: { value: topX }, topY: { value: topY } } });
const minLine = (r: ReturnType<typeof ts500Rules.slabRow>, face: string) => r.verifications.find((v) => v.label === `rcSheets.v.slabMin.${face}`);

describe('TS 500 one-way slab distribution steel from the provided main steel', () => {
  it('heavier adopted main bars raise the distribution requirement to a fifth of them', () => {
    const proposed = ts500Rules.slabRow(slab(9, 0), ctx, undefined, f).adopted;
    const heavy = { ...proposed, bottomX: { dia: 12, spacing: 0.1 } };
    expect(meshArea(heavy.bottomX)).toBeGreaterThan(2 * meshArea(proposed.bottomX));
    const r = ts500Rules.slabRow(slab(9, 0), ctx, heavy, f);
    expect(minLine(r, 'bottomY')!.demand).toBe(`${f(0.2 * meshArea(heavy.bottomX))} cm²/m`);
  });

  it('a hogging main top face with no transverse moment gets top distribution steel', () => {
    const r = ts500Rules.slabRow(slab(9, 12), ctx, undefined, f);
    expect(meshArea(r.adopted.topX)).toBeGreaterThan(0);
    const line = minLine(r, 'topY')!;
    expect(line).toBeDefined();
    expect(meshArea(r.adopted.topY)).toBeGreaterThanOrEqual(0.2 * meshArea(r.adopted.topX) - 1e-6);
    expect(line.ok).toBe(true);
  });

  it('the proposed bars pass their own distribution checks', () => {
    const r = ts500Rules.slabRow(slab(9, 12), ctx, undefined, f);
    expect(r.verifications.filter((v) => !v.ok).map((v) => v.label)).toEqual([]);
  });

  it('a slab with no top moment and no beam over its short sides asks no top steel across', () => {
    const edge = (kind: SlabEdge['kind']): SlabEdge => ({ continuous: false, kind, alpha: 0, half: 0 });
    const r = ts500Rules.slabRow({ ...slab(9, 0), edges: { x0: edge('beam'), x1: edge('beam'), y0: edge('free'), y1: edge('free') } }, ctx, undefined, f);
    expect(meshArea(r.adopted.topX)).toBe(0);
    expect(minLine(r, 'topY')).toBeUndefined();
  });
});
