import { describe, expect, it } from 'vitest';
import { area, centroid, expandLevels, mergeCollinearWalls, overlappingLevels, pointInPolygon, scaleFromDimensions, scaleFromTwoPoints, straightenWalls } from '../geometry';
import type { DimensionItem, WallItem } from '../types';

const wall = (a: [number, number], b: [number, number], bearing: WallItem['bearing'] = 'unknown'): WallItem => ({ id: `${a}-${b}`, kind: 'wall', a, b, bearing, certainty: 'read', source: 'ai' });
const dim = (a: [number, number], b: [number, number], valueM: number): DimensionItem => ({ id: `${a}`, kind: 'dimension', a, b, valueM, certainty: 'read', source: 'ai' });

describe('plan geometry', () => {
  it('measures polygons', () => {
    const sq: Array<[number, number]> = [[0, 0], [4, 0], [4, 3], [0, 3]];
    expect(area(sq)).toBe(12);
    expect(centroid(sq)).toEqual([2, 1.5]);
    expect(pointInPolygon([1, 1], sq)).toBe(true);
    expect(pointInPolygon([5, 1], sq)).toBe(false);
  });

  it("reads the scale off the drawing's dimensions, and says how far they disagree", () => {
    const s = scaleFromDimensions([dim([0, 0], [600, 0], 6), dim([0, 0], [0, 400], 4), dim([0, 0], [300, 0], 3.3)])!;
    expect(s.metresPerUnit).toBeCloseTo(0.01, 9);
    expect(s.spread).toBeCloseTo(0.1, 9);
    expect(scaleFromDimensions([])).toBeNull();
    expect(scaleFromTwoPoints([0, 0], [500, 0], 5)).toBeCloseTo(0.01, 12);
  });

  it('straightens walls drawn nearly on the axes and leaves a true diagonal alone', () => {
    const [h, d] = straightenWalls([wall([0, 0], [100, 2]), wall([0, 0], [100, 100])]);
    expect(h!.a[1]).toBe(h!.b[1]);
    expect(d!.b).toEqual([100, 100]);
  });

  it('makes one wall of the pieces a door broke, and keeps parallel walls apart', () => {
    const merged = mergeCollinearWalls([wall([0, 0], [300, 0]), wall([300, 0], [500, 0]), wall([0, 20], [500, 20]), wall([600, 0], [700, 0])], 1);
    expect(merged).toHaveLength(3);
    expect(merged[0]!.a).toEqual([0, 0]);
    expect(merged[0]!.b).toEqual([500, 0]);
  });

  it('repeats a typical floor upward and catches one that runs into the floor above', () => {
    const levels = [
      { id: 'pb', name: 'PB', elevationM: 0, heightM: 3, sheetId: 'a', repeats: 1 },
      { id: 'tipo', name: 'Tipo', elevationM: 3, heightM: 3, sheetId: 'b', repeats: 4 },
      { id: 'azotea', name: 'Azotea', elevationM: 15, heightM: 3, sheetId: 'c', repeats: 1 },
    ];
    const all = expandLevels(levels);
    expect(all.map((l) => l.elevationM)).toEqual([0, 3, 6, 9, 12, 15]);
    expect(all[2]!.name).toBe('Tipo 2');
    expect(overlappingLevels(levels)).toEqual([]);
    expect(overlappingLevels([{ ...levels[1]!, repeats: 5 }, levels[2]!])).toEqual(['tipo']);
  });
});
