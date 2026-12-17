import { beforeEach, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { rowMean, rowsAlong } from '../slab-panel-reading';

beforeEach(() => { modelStore.clear(); });

function grid(nx: number, ny: number, h: number) {
  const id = (i: number, j: number) => `${i},${j}`;
  const nodes = new Map<string, number>();
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) nodes.set(id(i, j), modelStore.addNode(i * h, j * h, 3));
  const quads = [];
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) {
    const q = modelStore.addQuad([nodes.get(id(i, j))!, nodes.get(id(i + 1, j))!, nodes.get(id(i + 1, j + 1))!, nodes.get(id(i, j + 1))!], 1, 0.15);
    quads.push(modelStore.quads.get(q)!);
  }
  return quads;
}

it('across a span at 45°, a row takes the width of quads a strip crosses, not one at a time', () => {
  const quads = grid(12, 8, 0.5);
  const rows = rowsAlong(quads, 45);
  const mean = quads.length / rows.length;
  expect(mean).toBeGreaterThan(3);
  expect(rows.reduce((t, [, ids]) => t + ids.length, 0)).toBe(quads.length);
});

it('along X, a row is the line of quads square to it, as before', () => {
  const quads = grid(12, 8, 0.5);
  expect(rowsAlong(quads, 0)).toHaveLength(12);
});

it('a stress with no twisting moment reads as none, not as a number that is not one', () => {
  const quads = grid(2, 1, 0.5);
  const r = { quadStresses: quads.map((q) => ({ elementId: q.id, mx: 2, my: 1 })) } as never;
  expect(rowMean(r, quads.map((q) => q.id), 0)).toBeCloseTo(2, 9);
});
