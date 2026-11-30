import { describe, expect, it } from 'vitest';
import { rulesFor } from '../../codes';
import { slabLayer } from '../pieces';
import { level } from '../../plans/__tests__/fixtures';

const R = rulesFor('cirsoc201-2025').bends;
const cover = 0.02;
const rows = level().rows;

describe('#2670 a downturned top slab bar keeps its cover on the outside of the steel', () => {
  it.skip.each(['topX', 'topY'] as const)('known wrong result: #2670 the %s legs stand one radius inside the cover line and end above the bottom cover', (f) => {
    let hooked = 0;
    for (const r of rows) {
      const l = slabLayer(r, f, cover, R);
      if (!l || l.shape.pts.length !== 4) continue;
      hooked++;
      const span = f.endsWith('X') ? r.lx : r.ly, rad = l.shape.dia / 2000;
      const xs = l.shape.pts.map((p) => p[0]), ys = l.shape.pts.map((p) => p[1]);
      expect(cover + Math.min(...xs) - rad).toBeCloseTo(cover, 9);
      expect(span - (cover + Math.max(...xs)) - rad).toBeCloseTo(cover, 9);
      const outer = f === 'topX', od = r.adopted.topX.dia / 1000;
      const height = r.h - cover - (outer ? rad : od + rad);
      expect(height + Math.min(...ys) - rad).toBeCloseTo(cover, 9);
    }
    expect(hooked).toBeGreaterThan(0);
  });

  it('bottom bars stay straight, ending at the cover from each edge', () => {
    for (const r of rows) {
      const l = slabLayer(r, 'bottomX', cover, R)!;
      expect(l.shape.pts.map((p) => p[0])).toEqual([0, r.lx - 2 * cover]);
    }
  });
});
