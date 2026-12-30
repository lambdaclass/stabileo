import { describe, expect, it } from 'vitest';
import { stripSection, type StripRow } from '../strip-section';
import type { SlabPackage, PlanSupport } from '../slab-plan';

const cell = (x0: number, y0: number, m: number[]) => ({ box: { x0, x1: x0 + 1, y0, y1: y0 + 1 }, m });
const panel = (key: string, x0: number, m: (x: number, y: number) => number[], phi = { bottomX: 20, topX: 10 }): StripRow => ({
  key, name: key, h: 0.15,
  faces: Object.fromEntries(['bottomX', 'bottomY', 'topX', 'topY'].map((f) => [f, { mu: 0, phiMn: phi[f as 'bottomX'] ?? 15 }])),
  demand: { bounds: { x0, x1: x0 + 3, y0: 0, y1: 2, z: 3 }, faceField: [0, 1].flatMap((y) => [0, 1, 2].map((i) => cell(x0 + i, y, m(i, y)))) },
}) as unknown as StripRow;

const left = panel('A', 0, (i, y) => (y === 0 ? [[2, 0, 0, 0], [6, 0, 0, 0], [1, 0, 9, 0]][i]! : [3, 1, 0, 0]));
const right = panel('B', 3, (i, y) => (y === 0 ? [[0, 0, 12, 0], [5, 0, 0, 0], [2, 0, 0, 0]][i]! : [0, 7, 0, 0]));
const support = (at: number, kind: PlanSupport['kind'], from = 0, to = 2): PlanSupport => ({ id: `${at}`, dir: 'x', at, from, to, kind, half: 0.1 });
const bar = (over: Partial<SlabPackage>): SlabPackage => ({ id: 'p', dir: 'x', layer: 'top', kind: 'support', from: 2, to: 4, band: { from: 0, to: 2 }, ...over }) as SlabPackage;

describe('a slab strip as a continuous beam', () => {
  it('follows the panels end to end with their own moments, the peak where its element is and its ratio over that panel\'s mesh', () => {
    const s = stripSection([right, left], undefined, 'x', 0.5)!;
    expect(s.spans.map((p) => p.key)).toEqual(['A', 'B']);
    expect([s.from, s.to]).toEqual([0, 6]);
    expect(s.spans[0]!.bottom).toEqual([{ from: 0, to: 1, mu: 2 }, { from: 1, to: 2, mu: 6 }, { from: 2, to: 3, mu: 1 }]);
    expect(s.spans[1]!.top.map((q) => [q.from, q.mu])).toEqual([[3, 12], [4, 0], [5, 0]]);
    expect(s.spans[1]!.peak.top).toEqual({ x: 3.5, mu: 12, ratio: 1.2 });
    expect(s.mMax).toBe(12);
    expect(s.ratio).toBe(1.2);
  });

  it('reads only the strip it is cut through', () => {
    const s = stripSection([left, right], undefined, 'x', 1.5)!;
    expect(s.spans[0]!.bottom.every((q) => q.mu === 3)).toBe(true);
    expect(s.spans[1]!.peak.bottom).toBeNull();
    expect(s.mMax).toBe(3);
  });

  it('across the other way takes the panels the cut crosses and no other', () => {
    const s = stripSection([left, right], undefined, 'y', 4.5)!;
    expect(s.spans.map((p) => p.key)).toEqual(['B']);
    expect([s.from, s.to]).toEqual([0, 2]);
    expect(stripSection([left, right], undefined, 'y', 9)).toBeNull();
  });

  it('a cut on the line two panels share belongs to one of them', () => {
    expect(stripSection([left, right], undefined, 'y', 3)!.spans.map((p) => p.key)).toEqual(['B']);
  });

  it('stands on the supports the cut crosses, once each, and shows the bars whose band it passes through', () => {
    const plan = {
      columns: [],
      supports: [support(3, 'beam'), support(3.01, 'beam'), support(0, 'wall'), support(6, 'free'), support(4, 'columns', 1.2, 2), { ...support(1, 'beam'), dir: 'y' as const }],
      packages: [bar({ id: 'in' }), bar({ id: 'out', band: { from: 1, to: 2 } }), bar({ id: 'corner', kind: 'corner' }), bar({ id: 'y', dir: 'y' })],
    };
    const s = stripSection([left, right], plan, 'x', 0.5)!;
    expect(s.supports.map((q) => [q.at, q.kind])).toEqual([[0, 'wall'], [3, 'beam']]);
    expect(s.bars.map((b) => b.id)).toEqual(['in']);
  });
});
