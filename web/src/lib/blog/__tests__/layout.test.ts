import { describe, expect, it } from 'vitest';
import { indexLayout } from '../layout';

const rows = (n: number) => {
  const out: string[][] = [];
  let width = 12;
  for (const s of indexLayout(Array.from({ length: n }, (_, i) => i))) {
    if (width >= 12) { out.push([]); width = 0; }
    out[out.length - 1].push(`${s.variant}/${s.span}`);
    width += s.span;
  }
  return out;
};

describe('indexLayout', () => {
  it('opens with the newest post, then alternates rows of two, three, a list and four', () => {
    expect(rows(14)).toEqual([
      ['featured/12'],
      ['large/6', 'large/6'],
      ['medium/4', 'medium/4', 'medium/4'],
      ['list/6', 'list/6'],
      ['list/6', 'list/6'],
      ['small/3', 'small/3', 'small/3', 'small/3'],
    ]);
  });

  it('fills the width of a last, shorter row', () => {
    for (const n of [2, 3, 5, 7, 9, 12, 16, 21, 30]) {
      expect(rows(n).every((row) => row.reduce((w, cell) => w + Number(cell.split('/')[1]), 0) === 12), `${n} posts`).toBe(true);
    }
    expect(rows(7).at(-1)).toEqual(['list/12']);
  });

  it('gives a two-column tablet no half-empty row', () => {
    for (const n of [5, 7, 13, 21]) {
      let col = 0;
      for (const s of indexLayout(Array.from({ length: n }, (_, i) => i))) col = s.wide ? (expect(col, `${n} posts`).toBe(0), 0) : (col + 1) % 2;
      expect(col, `${n} posts end on a full row`).toBe(0);
    }
  });

  it('places every post once, in order', () => {
    expect(indexLayout(Array.from({ length: 21 }, (_, i) => i)).map((s) => s.item)).toEqual(Array.from({ length: 21 }, (_, i) => i));
    expect(indexLayout([])).toEqual([]);
  });
});
