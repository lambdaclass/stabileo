/**
 * Anchors in the concrete by hand, CIRSOC 201-2025 Chapter 17: two lines of two Ø20 F-24 (Fu 370)
 * 300 mm apart both ways, in H-25.
 *
 *   Ase = π/4·(20 − 0,9743·2,5)² = 242,3 mm²: 0,75·242,3·370 = 67,24 kN; 0,65·0,8·0,6·242,3·370 = 27,97 kN.
 *   Head: nut of 30 mm, 0,866·900 − 314,2 = 465,3 mm²: 0,7·8·465,3·25 = 65,14 kN; a 60 mm plate,
 *   3600 − 314,2 = 3285,8 mm²: 460,0 kN.
 *   Breakout with hef 300: the four at 150 mm from every edge, h' = max(150/1,5; 300/3) = 100, area
 *   600² = 4·(9·100²): 0,7·4·10·5·100^1,5 = 140,0 kN. At 400 mm, h' = 266,7: 288,2 kN. One line at
 *   300 mm, the far edge at 600: h' = 200, 900·600/360000 = 1,5: 148,5 kN.
 *   Side face with hef 600 at 150 mm: 13·150·√465,3·5 = 210,3 kN; at the corner, 0,7·210,3/2 = 73,6.
 *   Shear at 150 mm, 400 mm of concrete: 600·225/101250 = 1,333, ψed = 0,9, 0,6·8^0,2·√20 > 3,7:
 *   28,5 kN for the front line, which has half the shear. The back one, at 450: c'a1 = 400/1,5 =
 *   266,7, 0,75, 0,8125: 34,4 kN for the whole.
 */
import { describe, expect, it } from 'vitest';
import { breakoutShear, breakoutTension, headArea, headPlateThickness, nutFlats, pryout, pullout, sideFace, steelShear, steelTension, stressArea, type AnchorGroup } from '../anchor-concrete';

const g: AnchorGroup = { fc: 25, perLine: 2, width: 300, gap: 300, diameter: 20, Fu: 370, Fy: 240, hef: 300 };

describe('anchors in the concrete', () => {
  it('have the steel of their thread', () => {
    expect(stressArea(20)).toBeCloseTo(242.3, 1);
    expect([steelTension(g), steelShear(g)]).toEqual([expect.closeTo(67.24, 2), expect.closeTo(27.97, 2)]);
    expect(steelTension({ ...g, Fu: 500 })).toBeCloseTo((0.75 * 242.2976 * 1.9 * 240) / 1000, 2);
    expect(steelTension({ ...g, Fu: 1000, Fy: 900 })).toBeCloseTo((0.75 * 242.2976 * 860) / 1000, 2);
  });
  it('bear on the concrete with the nut, or with a plate under it', () => {
    expect([12, 16, 20, 24, 30, 36].map(nutFlats)).toEqual([18, 24, 30, 36, 46, 55]);
    expect([headArea(20), headArea(20, 60), headArea(20, 25)]).toEqual([expect.closeTo(465.3, 1), expect.closeTo(3285.8, 1), expect.closeTo(465.3, 1)]);
    expect([pullout(g), pullout({ ...g, headPlate: 60 })]).toEqual([expect.closeTo(65.14, 2), expect.closeTo(460.02, 1)]);
    expect([headPlateThickness(20, 40), headPlateThickness(20, 80)]).toEqual([10, 25]);
  });
  it('break the concrete out within its edges', () => {
    expect(breakoutTension({ ...g, edge: 150 }, 2)).toBeCloseTo(140, 6);
    expect(breakoutTension({ ...g, edge: 400 }, 2)).toBeCloseTo(288.16, 1);
    expect(breakoutTension({ ...g, edge: 300 }, 1)).toBeCloseTo(148.49, 1);
    expect(breakoutTension({ ...g, edge: 450 }, 2)).toBeCloseTo(breakoutTension(g, 2), 9);
    expect(pryout({ ...g, edge: 150 })).toBeCloseTo(280, 6);
  });
  it('count no concrete between anchors more than 3·hef apart', () => {
    // hef 250, three in 385 mm, the lines 796 mm apart and 136 mm from the edge: near on three sides, h' = hef
    // since 796/3 > 250. (385 + 272)·(750 + 272)/562500 = 1,1937, ψed = 0,7 + 0,3·136/375 = 0,8088.
    const wide: AnchorGroup = { ...g, fc: 40, perLine: 3, width: 385, gap: 796, hef: 250, edge: 136 };
    expect(breakoutTension(wide, 2)).toBeCloseTo((0.7 * 1.19371 * 0.8088 * 10 * Math.sqrt(40) * 250 ** 1.5) / 1000, 1);
    // Far from the edges, two lines beyond reach of each other are twice one; so are two anchors of a line.
    expect(breakoutTension({ ...g, gap: 2000 }, 2)).toBeCloseTo(2 * breakoutTension({ ...g, gap: 2000 }, 1), 9);
    expect(breakoutTension({ ...g, width: 2000 }, 1)).toBeCloseTo(2 * breakoutTension({ ...g, perLine: 1, width: 0 }, 1), 9);
    // Nor in shear beyond 3·ca1: 100 mm from the edge, (300 + 200)·150/45000 = 1,667, ψed 0,9:
    // 0,7·1,667·0,9·3,7·5·100^1,5 = 19,43 kN for the front line, which has half the shear.
    for (const width of [800, 1200]) expect(breakoutShear({ ...g, width, gap: 2000, edge: 100 })).toBeCloseTo(38.85, 2);
  });
  it('take no more than 70 MPa of concrete, in every mode', () => {
    const modes = (fc: number) => { const a = { ...g, fc, hef: 600, edge: 150 }; return [breakoutTension(a, 2), pullout(a), sideFace(a)!, breakoutShear(a)!, pryout(a)]; };
    modes(90).forEach((x, i) => expect(x).toBeCloseTo(modes(70)[i]!, 9));
    modes(70).forEach((x, i) => expect(x).toBeGreaterThan(modes(60)[i]!));
  });
  it('burst the side face only when deep for their edge', () => {
    expect(sideFace({ ...g, hef: 600, edge: 150 })).toBeCloseTo(73.61, 2);
    expect(sideFace({ ...g, hef: 375, edge: 150 })).toBeNull();
    expect(sideFace(g)).toBeNull();
    // Three in the line: (1 + 300/900)/3 = 0,444 of one each, less than the half of the corner.
    expect(sideFace({ ...g, hef: 600, edge: 150, perLine: 3 })).toBeCloseTo((0.7 * 210.307 * (1 + 300 / 900)) / 3, 2);
  });
  it('break the edge out under shear: the front line for its half, the back one for the whole', () => {
    expect(breakoutShear({ ...g, edge: 150 })).toBeCloseTo(34.36, 2);
    // At 450 mm, farther than the lines are apart, the front one takes it all: c'a1 = 450/1,5 = 300,
    // 1200·400/405000 = 1,185, ψh = √(450/400): 0,7·1,185·1,061·3,7·5·300^1,5 = 84,6 kN.
    expect(breakoutShear({ ...g, edge: 450 })).toBeCloseTo(84.58, 1);
    expect(breakoutShear(g)).toBeNull();
  });
  it('never lose strength with more concrete, more head, more steel or a better concrete', () => {
    const all = (a: AnchorGroup) => [breakoutTension(a, 1), breakoutTension(a, 2), pullout(a), pryout(a), steelTension(a), steelShear(a), sideFace(a) ?? Infinity];
    const no = (less: AnchorGroup, more: AnchorGroup) => all(less).forEach((x, i) => expect(all(more)[i]!).toBeGreaterThanOrEqual(x * (1 - 1e-9)));
    for (const perLine of [2, 3, 4]) for (const hef of [200, 300, 450, 600]) for (const edge of [75, 120, 200, 300, 450, 900]) {
      const a: AnchorGroup = { ...g, perLine, hef, edge };
      no(a, { ...a, edge: edge + 25 });
      no(a, { ...a, fc: 30 });
      no(a, { ...a, headPlate: 70 });
      expect(breakoutTension(a, 2)).toBeLessThanOrEqual(breakoutTension({ ...a, edge: undefined }, 2) + 1e-9);
    }
  });
});
