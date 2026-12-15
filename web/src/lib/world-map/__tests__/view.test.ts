import { describe, expect, it } from 'vitest';
import { VIEW } from '../equal-earth';
import { FULL, MAX_ZOOM, cityRadius, fit, pan, zoomAt, zoomOf } from '../view';

describe('the world map view', () => {
  it('starts on the whole world', () => {
    expect(zoomOf(FULL)).toBe(1);
    expect(fit(FULL)).toEqual(FULL);
  });

  it('zooms around the point under the cursor', () => {
    const v = zoomAt(FULL, 2, 0.75, 0.25);
    expect(zoomOf(v)).toBeCloseTo(2, 9);
    const before = [FULL.x + 0.75 * FULL.w, FULL.y + 0.25 * FULL.h];
    const after = [v.x + 0.75 * v.w, v.y + 0.25 * v.h];
    expect(after[0]).toBeCloseTo(before[0], 9);
    expect(after[1]).toBeCloseTo(before[1], 9);
  });

  it('keeps the map proportions and stays between the whole world and the deepest zoom', () => {
    expect(zoomAt(FULL, 0.5)).toEqual(FULL);
    const deep = zoomAt(FULL, 1000);
    expect(zoomOf(deep)).toBeCloseTo(MAX_ZOOM, 9);
    expect(deep.w / deep.h).toBeCloseTo(VIEW.width / VIEW.height, 9);
  });

  it('pans with the drag and never past the edge of the map', () => {
    const v = zoomAt(FULL, 4);
    const moved = pan(v, -100, 0, 1000);
    expect(moved.x - v.x).toBeCloseTo((100 * v.w) / 1000, 9);
    const far = pan(v, 1e6, 1e6, 1000);
    expect(far.x).toBe(VIEW.x);
    expect(far.y).toBe(VIEW.y);
    expect(pan(FULL, 300, 0, 1000)).toEqual(FULL);
  });
});

describe('city dot size', () => {
  it('grows with the city’s share of the largest one, by area', () => {
    const small = cityRadius(4, 400, 50, 1000, 1);
    const large = cityRadius(400, 400, 50, 1000, 1);
    expect(large).toBeGreaterThan(small);
    expect(cityRadius(400, 400, 50, 1000, 1)).toBeCloseTo(cityRadius(40, 40, 50, 1000, 1), 9);
  });

  it('shrinks when there are many cities or the map is narrow, and grows less than the zoom', () => {
    const base = cityRadius(10, 100, 50, 1000, 1);
    expect(cityRadius(10, 100, 300, 1000, 1)).toBeLessThan(base);
    expect(cityRadius(10, 100, 50, 360, 1)).toBeLessThan(base);
    const zoomed = cityRadius(10, 100, 50, 1000, 4);
    expect(zoomed).toBeGreaterThan(base);
    expect(zoomed).toBeLessThan(2 * base);
  });

  it('stays a few pixels across, never a blot', () => {
    expect(cityRadius(3, 5000, 300, 360, 1)).toBeGreaterThan(0.8);
    expect(cityRadius(5000, 5000, 1, 1600, 1)).toBeLessThan(7);
  });
});
