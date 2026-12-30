import { describe, it, expect } from 'vitest';
import { masonryPlan } from '../plan';
import type { MasonryWall } from '../walls';

const wall = (key: string, x1: number, y1: number, x2: number, y2: number, columns: number[] = []): MasonryWall => ({
  key, groupId: 1, name: key, z: 0, h: 3, t: 0.2, axis: Math.hypot(x2 - x1, y2 - y1), L: 4, plan: { x1, y1, x2, y2 }, direction: 'x', storey: 1, openings: 0,
  columns: columns.map((s, i) => ({ elementId: i, s, b: 0.2, h: 0.3, low: 'i' as const })),
});

describe('the walls of a storey in plan', () => {
  it('draws each wall to scale, where it stands, y up', () => {
    const p = masonryPlan([wall('A', 0, 0, 8, 0), wall('B', 8, 0, 8, 4)], 340, 300)!, [a, b] = p.walls;
    const span = (ps: Array<[number, number]>, i: 0 | 1) => Math.max(...ps.map((q) => q[i])) - Math.min(...ps.map((q) => q[i]));
    expect(span(a!.outline, 0) / p.scale).toBeCloseTo(8, 6); expect(span(a!.outline, 1) / p.scale).toBeCloseTo(0.2, 6);
    expect(span(b!.outline, 1) / p.scale).toBeCloseTo(4, 6);
    expect(Math.min(...b!.outline.map((q) => q[1]))).toBeLessThan(Math.min(...a!.outline.map((q) => q[1])));
    for (const w of p.walls) for (const [x, y] of w.outline) { expect(x).toBeGreaterThan(0); expect(x).toBeLessThan(p.width); expect(y).toBeGreaterThan(0); expect(y).toBeLessThan(p.height); }
  });
  it('puts the tie columns along the wall and turns the name of one that runs up', () => {
    const p = masonryPlan([wall('B', 0, 0, 0, 4, [0, 4])], 340, 300)!, w = p.walls[0]!;
    const mid = (ps: Array<[number, number]>) => ps.reduce((s, q) => s + q[1], 0) / ps.length;
    expect(Math.abs(mid(w.ties[0]!) - mid(w.ties[1]!)) / p.scale).toBeCloseTo(4, 6);
    expect(w.label.angle).toBe(-90);
  });
  it('names a wall between two of its tie columns, off its face, without its storey', () => {
    const p = masonryPlan([{ ...wall('A', 0, 0, 9, 0, [0, 4, 9]), name: 'Muro 1 · piso 1' }], 340, 300)!, w = p.walls[0]!;
    expect(w.name).toBe('Muro 1');
    expect((w.label.x - w.outline[0]![0]) / p.scale).toBeCloseTo(6.5, 6);
    expect(w.label.y).toBeLessThan(Math.min(...w.outline.map((q) => q[1])) - 5);
  });
  it('is nothing with no walls', () => { expect(masonryPlan([], 340, 300)).toBeNull(); });
});
