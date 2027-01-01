/** Torsion's longitudinal steel and the skin of a deep web: which bars carry them, and where each side bar runs. */
import { describe, it, expect } from 'vitest';
import { barArea, faceBars, groupsArea } from '../bars';
import { beamSection } from '../drawing';
import { lineSides, type SideRules, type SideSpan } from '../line-sides';
import { developedLength, shapeWeight } from '../shape';
import {
  faceHolds, facesAtLeast, firstAreas, flexuralCage, holdsSkin, lessArea, otherSides, perimeterBars, settled, sideBarsPlaced, sideLevels, sideOffset, sideStress, sidesLabel, torsionOnFace, torsionSteelHeld, webOf, withTorsionShare,
} from '../side-bars';
import type { LineCode } from '../beam-line';
import { EC2_SET } from '../ec2/basis';
import { ec2LineCode } from '../ec2/beam-line';
import { NBR6118_LINE } from '../nbr6118';
import { spanLineCheck } from '../span-line-adoption';
import { TS500_LINE } from '../ts500';
import type { BeamAdopted } from '../types';

const DIAS = [8, 10, 12, 16, 20, 25];
const pick = (ok: (dia: number) => boolean) => DIAS.find(ok) ?? 25;
const web = webOf({ b: 0.3, h: 0.7 }, 0.03, 10);
const perimeter = 2 * (web.w + web.h);
const cage = (over: Partial<BeamAdopted> = {}): BeamAdopted => ({ bottom: [{ count: 4, dia: 20 }], top: [{ count: 2, dia: 16 }], stirrups: { dia: 10, legs: 2, spacing: 0.15 }, ...over });

describe('torsion steel round the stirrup', () => {
  it('stands as few bars on each side as its spacing allows and shares the steel by the perimeter each bar takes', () => {
    expect(web.w).toBeCloseTo(0.23, 12);
    expect(web.h).toBeCloseTo(0.63, 12);
    const need = { al: 6, gap: 0.3, dia: 10 }, g = perimeterBars(web, need, null, pick);
    expect(g.perSide).toBe(2);
    expect(g.count).toBe(4);
    const each = 6 * (0.63 / 3) / perimeter;
    expect(barArea(g.dia)).toBeGreaterThanOrEqual(each);
    expect(g.onFace! * 2 + g.count * each).toBeCloseTo(6, 9);
    expect(g.onFace).toBeCloseTo(6 * (web.w + 0.63 / 3) / perimeter, 9);
    expect(g.faceLeast).toBe(2);
    expect(sideStress(g, web)).toBeCloseTo(each / barArea(g.dia), 9);
  });

  it('adds bars before it makes them thicker than 12 mm, no closer than 10 cm', () => {
    const g = perimeterBars(web, { al: 14, gap: 0.3, dia: 10 }, null, pick);
    expect(g.perSide).toBe(4);
    expect(g.dia).toBe(12);
    const much = perimeterBars(web, { al: 60, gap: 0.3, dia: 10 }, null, pick);
    expect(web.h / (much.perSide! + 1)).toBeGreaterThanOrEqual(0.1 - 1e-9);
    expect(much.dia).toBeGreaterThan(12);
  });

  it('may be others with the same torsion on them, never fewer, too thin for their share or closer than 10 cm, the least steel first', () => {
    const al = 12, g = perimeterBars(web, { al, gap: 0.3, dia: 10 }, null, pick), others = otherSides(g, web, DIAS);
    const steel = others.map((x) => x.count * barArea(x.dia));
    expect(others.length).toBeGreaterThan(4);
    expect(steel).toEqual([...steel].sort((p, q) => p - q));
    expect(others.some((x) => x.dia === g.dia && x.perSide === g.perSide)).toBe(false);
    for (const x of others) {
      const each = al * (web.h / (x.perSide! + 1)) / perimeter;
      expect(x.count).toBe(2 * x.perSide!);
      expect(x.perSide!).toBeGreaterThanOrEqual(g.perSide!);
      expect(web.h / (x.perSide! + 1)).toBeGreaterThanOrEqual(0.1);
      expect(barArea(x.dia)).toBeGreaterThanOrEqual(each - 1e-9);
      expect(2 * x.onFace! + x.count * each).toBeCloseTo(al, 9);
      expect(sideStress(x, web)).toBeCloseTo(each / barArea(x.dia), 9);
    }
  });

  it('puts none on the side of a shallow web, where the faces carry it all', () => {
    const shallow = webOf({ b: 0.3, h: 0.3 }, 0.03, 10), g = perimeterBars(shallow, { al: 4, gap: 0.3, dia: 10 }, null, pick);
    expect(g.count).toBe(0);
    expect(g.onFace).toBeCloseTo(2, 12);
    expect(sideStress(g, shallow)).toBe(0);
  });

  it('takes the skin as well, and holds both only with its bars', () => {
    const skin = { perSide: 3, dia: 10, area: 5 }, g = perimeterBars(web, { al: 3, gap: 0.3, dia: 10 }, skin, pick);
    expect(g.perSide).toBe(3);
    expect(g.count * barArea(g.dia)).toBeGreaterThanOrEqual(5);
    expect(holdsSkin({ torsionLong: g }, skin)).toBe(true);
    expect(holdsSkin({ torsionLong: { ...g, count: 4, perSide: 2 } }, skin)).toBe(false);
    expect(holdsSkin({}, skin)).toBe(false);
  });

  it('reads bars adopted before the sides were told apart: two of each half were on the faces with torsion, none without', () => {
    const need = { al: 6, gap: 0.3, dia: 10 };
    expect(sideBarsPlaced(settled(cage({ torsionLong: { count: 8, dia: 12 } }), web, need)).perSide).toBe(2);
    expect(sideBarsPlaced(settled(cage({ torsionLong: { count: 4, dia: 12 } }), web, need)).perSide).toBe(0);
    expect(sideBarsPlaced(settled(cage({ torsionLong: { count: 4, dia: 12 } }), web, null)).perSide).toBe(2);
    expect(torsionOnFace(settled(cage(), web, need).torsionLong)).toBeCloseTo(3, 12);
    const plain = cage();
    expect(settled(plain, web, null)).toBe(plain);
  });

  it('leaves flexure the bars torsion does not take, and asks the faces for both', () => {
    const a = settled(cage(), web, { al: 6, gap: 0.3, dia: 10 }), share = torsionOnFace(a.torsionLong), left = flexuralCage(a);
    expect(groupsArea(left.bottom)).toBeCloseTo(groupsArea(a.bottom) - share, 9);
    expect(groupsArea(left.top)).toBeCloseTo(groupsArea(a.top) - share, 9);
    const req = withTorsionShare({ bottom: 5, top: 0, bySection: [{ section: 'span', sign: 'pos', req: 5 }] }, a);
    expect([req.bottom, req.top, req.bySection[0]!.req]).toEqual([5 + share, share, 5 + share]);
    expect(faceHolds(a, [], 'neg')).toBe(true);
    expect(faceHolds({ ...a, top: [{ count: 2, dia: 12 }] }, [], 'neg')).toBe(false);
  });

  it('adds torsion to what the moment asks, and counts all the face holds towards the minimum', () => {
    const a = settled(cage(), web, { al: 6, gap: 0.3, dia: 10 }), share = torsionOnFace(a.torsionLong);
    const need = (strength: number) => [{ section: 'span' as const, sign: 'pos' as const, req: Math.max(strength, 6), strength }];
    const asked = (strength: number) => withTorsionShare({ bottom: Math.max(strength, 6), top: 0, bySection: need(strength) }, a).bottom;
    expect(share).toBeGreaterThan(1);
    expect(asked(1)).toBe(6);
    expect(asked(6 - share / 2)).toBeCloseTo(6 + share / 2, 12);
    expect(asked(9)).toBeCloseTo(9 + share, 12);
    const holds = (area: number, strength: number) => faceHolds({ ...a, bottom: [{ count: area / barArea(16), dia: 16 }] }, need(strength), 'pos');
    expect([holds(6, 1), holds(5.9, 1), holds(9 + share, 9), holds(9, 9)]).toEqual([true, false, true, false]);
  });

  it('chooses the first bars for both, compression steel too, and leaves two hangers where they hold it', () => {
    const { torsionLong } = settled(cage(), web, { al: 6, gap: 0.3, dia: 10 }), share = torsionOnFace(torsionLong);
    const req = { bottom: 5, top: 0, bySection: [{ section: 'span' as const, sign: 'pos' as const, req: 5, strength: 4 }] }, none = { top: 0, bottom: 0 };
    expect(firstAreas(req, none, { torsionLong }, share + 0.1)).toEqual({ bottom: 4 + share, top: 0 });
    expect(firstAreas(req, none, { torsionLong }, share - 0.1).top).toBeCloseTo(share, 12);
    expect(firstAreas(req, { top: 3, bottom: 8 }, { torsionLong }, 1)).toEqual({ bottom: 8 + share, top: 3 + share });
    expect(firstAreas(req, none, {}, 1)).toEqual({ bottom: 5, top: 0 });
  });

  it('takes the area from the innermost group first', () => {
    const out = lessArea([{ count: 4, dia: 20 }, { count: 2, dia: 16 }], 2 * barArea(16) + barArea(20) / 2);
    expect(out[1]!.count).toBeCloseTo(0, 9);
    expect(out[0]!.count).toBeCloseTo(3.5, 9);
  });

  it('fails a gap round the stirrup wider than allowed, on a side or across a face', () => {
    const need = { al: 2, gap: 0.3, dia: 10 }, a = settled(cage({ torsionLong: { count: 4, dia: 10, perSide: 2 } }), web, need);
    const held = torsionSteelHeld(a, 0.3, 0.03, web, need);
    expect(held.spacing).toBe(true);
    expect(held.gap).toBeCloseTo(0.23, 9);
    expect(torsionSteelHeld(settled(cage({ torsionLong: { count: 2, dia: 10, perSide: 1 } }), web, need), 0.3, 0.03, web, need).spacing).toBe(false);
    const wide = webOf({ b: 0.7, h: 0.4 }, 0.03, 10), two = settled(cage({ torsionLong: { count: 2, dia: 10, perSide: 1 } }), wide, need);
    expect(torsionSteelHeld(two, 0.7, 0.03, wide, need).spacing).toBe(false);
    const more = facesAtLeast(two, (_, count) => [{ count, dia: 16 }]);
    expect(more.top[0]!.count).toBe(4);
    expect(more.bottom[0]!.count).toBe(4);
    expect(torsionSteelHeld(more, 0.7, 0.03, wide, need).spacing).toBe(true);
  });

  it('is written per side, with what the faces hold', () => {
    const fmt = (v: number, d = 2) => v.toFixed(d);
    expect(sidesLabel({ count: 6, dia: 10, perSide: 3, onFace: 1.254 }, fmt)).toBe('2×3 Ø10 · ↑↓ 1.25 cm²');
    expect(sidesLabel({ count: 0, dia: 10, perSide: 0, onFace: 1.254 }, fmt)).toBe('↑↓ 1.25 cm²');
    expect(sidesLabel(undefined, fmt)).toBe('—');
  });
});

describe('bars a face shares with torsion', () => {
  it('are laid out whole where only part of one is left to flexure', () => {
    const whole = faceBars([{ count: 4, dia: 20 }], 0.3, 0.03, 10), part = faceBars([{ count: 3.4, dia: 20 }], 0.3, 0.03, 10);
    expect(part.map((x) => x.depth)).toEqual(whole.map((x) => x.depth));
  });
});

describe('the section', () => {
  it('draws the side bars evenly between the stirrup\'s legs, inside it on both sides', () => {
    const s = beamSection(0.3, 0.7, 0.03, [{ count: 2, dia: 16 }], [{ count: 4, dia: 20 }], { dia: 10, legs: 2, spacing: 0.15 }, undefined, { perSide: 2, dia: 12 });
    const side = s.bars.filter((x) => x.side);
    expect(side).toHaveLength(4);
    expect([...new Set(side.map((x) => +x.y.toFixed(6)))]).toEqual([0.04 + 0.62 / 3, 0.04 + (2 * 0.62) / 3].map((v) => +v.toFixed(6)));
    expect(Math.min(...side.map((x) => x.x))).toBeCloseTo(0.03 + 0.01 + 0.006, 9);
    expect(Math.max(...side.map((x) => x.x))).toBeCloseTo(0.3 - 0.046, 9);
    expect(sideLevels(0.7, 0.03, 10, 2)).toHaveLength(2);
    expect(sideOffset(0.3, 0.03, 10, 12, 1)).toBeCloseTo(sideOffset(0.3, 0.03, 10, 12) - 0.012, 12);
  });
});

const rules = (over: Partial<SideRules> = {}): SideRules => ({
  poor: (_h, y) => y > 0.3, development: (dia, high) => 0.04 * dia * (high ? 1.3 : 1),
  hook: ({ dia, reach }) => ({ need: 0.02 * dia, gives: reach }), least: () => 0, turnedTail: null,
  tail: (dia) => 0.012 * dia, longTail: false, mandrel: (dia) => 0.006 * dia, lap: (dia) => 0.05 * dia, ...over,
});
const span = (over: Partial<SideSpan> = {}): SideSpan => ({
  b: 0.3, h: 0.7, from: 0.2, to: 5.8, cover: 0.03, stirrupDia: 10, bars: { count: 4, dia: 10, perSide: 2, onFace: 1 }, stress: 0.8,
  ends: [{ reach: 0.35, across: 0.25 }, { reach: Infinity, across: 0 }], ...over,
});
const marks = () => { let n = 0; return () => `S${++n}`; };

describe('side bars along a line', () => {
  it('run a development length into the next span and hook where a column is too narrow for it', () => {
    const { sides, short } = lineSides([span()], rules(), marks());
    const s = sides[0]!;
    expect(short).toEqual([]);
    expect(s).toMatchObject({ span: 0, mark: 'S1', perSide: 2, count: 4, dia: 10, torsion: true, hooks: [true, false] });
    expect(s.from).toBeCloseTo(0.2 - 0.35, 9);
    expect(s.to).toBeCloseTo(5.8 + 0.04 * 10 * 1.3, 9);
    expect(s.length).toBeCloseTo(developedLength(s.shape), 12);
    expect(s.weight).toBeCloseTo(shapeWeight(s.shape, 4), 12);
    expect(Math.max(...s.shape.pts.map((p) => p[1]))).toBeGreaterThan(0.1);
  });

  it('say which end cannot develop what torsion asks', () => {
    const { short } = lineSides([span({ ends: [{ reach: 0.1, across: 0.25 }, { reach: Infinity, across: 0 }] })], rules(), marks());
    expect(short).toHaveLength(1);
    expect(short[0]).toMatchObject({ span: 0, end: 0, dia: 10 });
    expect(short[0]!.need).toBeCloseTo(0.8 * 0.2, 9);
    expect(short[0]!.gives).toBeCloseTo(0.1, 9);
  });

  it('of a skin torsion does not count on reach into the support without a hook, and stop at the cover of a free end', () => {
    const { sides, short } = lineSides([span({ stress: 0, bars: { count: 4, dia: 10, perSide: 2 }, ends: [{ reach: 0.35, across: 0.25 }, { reach: -0.03, across: 0, free: true }] })], rules(), marks());
    expect(short).toEqual([]);
    expect(sides[0]).toMatchObject({ torsion: false, hooks: [false, false] });
    expect(sides[0]!.from).toBeCloseTo(0.2 - 0.15, 9);
    expect(sides[0]!.to).toBeCloseTo(5.77, 9);
  });

  it('end straight where torsion asks little of them at the support, and hook where it asks more than fits', () => {
    const at = (asked: [number, number]) => lineSides([span({ asked, ends: [{ reach: 0.35, across: 0.25 }, { reach: 0.35, across: 0.25 }] })], rules(), marks());
    const { sides, short } = at([0, 0.6]), s = sides[0]!, straight = 0.04 * 10 * 1.3;
    expect(short).toEqual([]);
    expect(s.hooks).toEqual([false, false]);
    expect(s.from).toBeCloseTo(0.2 - 0.15, 9);
    expect(s.to).toBeCloseTo(5.8 + straight * 0.6, 9);
    expect(at([1, 1]).sides[0]!.hooks).toEqual([true, true]);
    const tight = (asked: [number, number]) => lineSides([span({ asked, ends: [{ reach: 0.1, across: 0.25 }, { reach: Infinity, across: 0 }] })], rules(), marks()).short;
    expect(tight([1, 1]).map((x) => x.need)).toEqual([expect.closeTo(0.16, 9)]);
    expect(tight([0.5, 1])).toEqual([]);
  });

  it('turn 180° where a 90° tail does not fit across the support, and say so', () => {
    const hold = { reach: 0.22, across: 0.1, behind: 0.05, turned: 0.23, between: 0.12 };
    const asked: Array<{ turned: boolean; reach: number; tail: number }> = [];
    const turning = rules({ turnedTail: () => 0.065, hook: ({ dia, turned, reach, tail }) => { asked.push({ turned, reach, tail }); return { need: 0.02 * dia, gives: reach }; } });
    const { sides, short } = lineSides([span({ stress: 1, ends: [hold, { reach: Infinity, across: 0 }] })], turning, marks()), s = sides[0]!;
    expect(short).toEqual([]);
    expect(asked).toEqual([{ turned: true, reach: 0.23, tail: 0.065 }]);
    expect(s).toMatchObject({ hooks: [true, false], hook180: [true, false] });
    expect(s.from).toBeCloseTo(0.2 - 0.23, 9);
    const [tip, corner, back] = s.shape.pts, rise = 0.06 + 0.01;
    expect(tip![0]).toBeCloseTo(s.from + rise / 2 + 0.065, 9);
    expect(tip![1]).toBeCloseTo(rise, 9);
    expect(corner).toEqual([s.from, expect.closeTo(rise, 9)]);
    expect(back).toEqual([s.from, 0]);
    const none = lineSides([span({ stress: 1, ends: [{ ...hold, between: 0.07 }, { reach: Infinity, across: 0 }] })], turning, marks());
    expect(none.short).toHaveLength(1);
    expect(none.sides[0]!.hooks).toEqual([false, false]);
    expect(none.sides[0]!.shape.pts.every((p) => p[1] === 0)).toBe(true);
  });

  it('keep a hook whole where the code does not shorten it for the stress of its bar', () => {
    const at = (least: SideRules['least']) => lineSides([span({ ends: [{ reach: 0.18, across: 0.25 }, { reach: Infinity, across: 0 }] })], rules({ least }), marks()).short.map((x) => x.need);
    expect(at(() => null)).toEqual([expect.closeTo(0.2, 9)]);
    expect(at(() => 0)).toEqual([]);
    expect(at(() => 0.19)).toEqual([expect.closeTo(0.19, 9)]);
  });

  it('are cut from 12 m stock and lapped where they are longer', () => {
    const s = lineSides([span({ to: 15.8 })], rules(), marks()).sides[0]!;
    expect(s.cuts).toHaveLength(2);
    expect(s.shape.laps).toEqual({ count: 1, length: 0.5 });
    for (const c of s.cuts) expect(developedLength(c)).toBeLessThanOrEqual(12 + 1e-9);
    expect(s.cuts.reduce((t, c) => t + developedLength(c), 0)).toBeCloseTo(s.length, 9);
    expect(s.cuts[0]!.pts.at(-1)![0] - s.cuts[1]!.pts[0]![0]).toBeCloseTo(0.5, 9);
  });

  it('leave out a span with none, and give each of the others its own mark', () => {
    const { sides } = lineSides([span(), span({ bars: { count: 0, dia: 10, perSide: 0, onFace: 2 } }), span()], rules(), marks());
    expect(sides.map((s) => [s.span, s.mark])).toEqual([[0, 'S1'], [2, 'S2']]);
  });
});

describe('a span\'s own bars against its line\'s', () => {
  const own = (torsionLong?: BeamAdopted['torsionLong']) => cage({ torsionLong });
  it('differ when their side bars do, and not by how the faces\' share is written', () => {
    expect(spanLineCheck(own({ count: 4, dia: 10, perSide: 2, onFace: 1.2 }), own({ count: 4, dia: 10, perSide: 2, onFace: 1.3 }))).toBeNull();
    expect(spanLineCheck(own({ count: 6, dia: 10, perSide: 3 }), own({ count: 4, dia: 10, perSide: 2 }))).not.toBeNull();
    expect(spanLineCheck(own({ count: 4, dia: 12, perSide: 2 }), own({ count: 4, dia: 10, perSide: 2 }))).not.toBeNull();
    expect(spanLineCheck(own({ count: 0, dia: 10, perSide: 0, onFace: 2 }), own())).toBeNull();
  });
});

describe('the bond of a bar by its height in the member', () => {
  const poor = (code: LineCode, h: number, ys: number[]) => ys.map((y) => code.poorAt!(h, y));
  it('EN 1992-1-1, Figure 8.2: poor over 250 mm, and in a member over 600 mm only in its top 300 mm', () => {
    const code = ec2LineCode(EC2_SET);
    expect(poor(code, 0.5, [0.2, 0.25, 0.26, 0.45])).toEqual([false, false, true, true]);
    expect(poor(code, 0.9, [0.3, 0.6, 0.61, 0.85])).toEqual([false, false, true, true]);
  });
  it('NBR 6118, 9.3.2.1: poor over 300 mm, and from 600 mm deep only in its top 300 mm', () => {
    expect(poor(NBR6118_LINE, 0.5, [0.2, 0.3, 0.31, 0.45])).toEqual([false, false, true, true]);
    expect(poor(NBR6118_LINE, 0.9, [0.4, 0.6, 0.61, 0.85])).toEqual([false, false, true, true]);
  });
  it('TS 500, 9.1.2: poor in the upper half and within 300 mm of the top', () => {
    expect(poor(TS500_LINE, 0.5, [0.2, 0.25, 0.26, 0.45])).toEqual([false, false, true, true]);
    expect(poor(TS500_LINE, 0.9, [0.4, 0.6, 0.61, 0.85])).toEqual([false, false, true, true]);
  });
});
