/**
 * A bar works along its anchorage length by the share of it behind the section (EN 1992-1-1
 * 9.2.1.3(3)), so a face of 1,39 bars holds 1,39 bars of steel and never the next whole one.
 */
import { describe, expect, it } from 'vitest';
import { barArea } from '../bars';
import { faceLayers } from '../ec2/beam-section';

const layers = (groups: Array<{ count: number; dia: number }>) => faceLayers(groups, 0.25, 0.03, 8);
const area = (groups: Array<{ count: number; dia: number }>) => layers(groups).reduce((s, l) => s + l.area * 1e4, 0);

describe('bars of a face that work in part', () => {
  it.each([
    [[{ count: 1.39, dia: 16 }], 1.39 * barArea(16)],
    [[{ count: 2, dia: 16 }, { count: 1.24, dia: 16 }], 3.24 * barArea(16)],
    [[{ count: 2, dia: 20 }, { count: 0.3, dia: 12 }], 2 * barArea(20) + 0.3 * barArea(12)],
    [[{ count: 0.4, dia: 16 }], 0.4 * barArea(16)],
  ])('%j hold their own area', (groups, expected) => expect(area(groups)).toBeCloseTo(expected, 9));

  it('stand at the depth of the bars they are, 30 + 8 + 8 mm in one row', () => {
    expect(layers([{ count: 2, dia: 16 }, { count: 1.24, dia: 16 }]).map((l) => l.depth)).toEqual([expect.closeTo(0.046, 9)]);
  });

  /* 20 cm wide: three bars to a row, 48 and 91 mm from the face, the thickest first. Ø16 = 2,011 cm², Ø20 = 3,142 cm². */
  it('each work by their own share: half a Ø20 in the outer row takes nothing from the Ø16 of the inner one', () => {
    const rows = faceLayers([{ count: 2, dia: 16 }, { count: 0.5, dia: 20 }, { count: 2, dia: 16 }], 0.2, 0.03, 8);
    expect(rows.map((l) => l.depth)).toEqual([expect.closeTo(0.048, 9), expect.closeTo(0.091, 9)]);
    expect(rows.map((l) => l.area * 1e4)).toEqual([expect.closeTo(2 * 2.011 + 1.571, 3), expect.closeTo(2 * 2.011, 3)]);
  });

  it('stand outermost, among those of a size, where they are anchored least', () => {
    const rows = faceLayers([{ count: 2, dia: 16 }, { count: 2, dia: 16 }, { count: 0.5, dia: 16 }], 0.2, 0.03, 8);
    expect(rows.map((l) => l.area * 1e4)).toEqual([expect.closeTo(2.5 * 2.011, 3), expect.closeTo(2 * 2.011, 3)]);
  });

  it('are the whole bars where every bar is anchored', () => {
    expect(area([{ count: 4, dia: 16 }])).toBeCloseTo(4 * barArea(16), 9);
  });
});
