import { describe, it, expect } from 'vitest';
import fc from 'fast-check';
import type { LineAdopted, LineBar, LineLayout } from '../beam-line';
import { CUT_STEP, cutHandles, faceUse, groupOfTarget, hasOwnCuts, isTargeted, snapCut, stretchOf, targetOf, withBars, withCut, withoutCuts, withStirrups, type LineTarget } from '../line-edit';

const adopted: LineAdopted = {
  bottom: { count: 2, dia: 12 }, top: { count: 2, dia: 12 },
  supportTop: [{ count: 1, dia: 16 }, { count: 2, dia: 16 }, { count: 1, dia: 16 }], spanBottom: [{ count: 1, dia: 16 }, { count: 2, dia: 20 }],
  stirrups: [{ legs: 2, dia: 8, spacing: 0.15 }, { legs: 2, dia: 8, spacing: 0.2 }],
};
const bar = (mark: string, kind: LineBar['kind'], face: LineBar['face'], from: number, to: number, at?: number[]) => ({ mark, kind, face, from, to, at, hooks: [false, false], bars: { count: 1, dia: 16 } }) as unknown as LineBar;
const line = (bars: LineBar[] = [
  bar('A', 'continuous', 'bottom', -0.2, 11.2), bar('B', 'continuous', 'top', -0.2, 11.2),
  bar('C', 'support', 'top', -0.2, 1.5, [0]), bar('D', 'support', 'top', 3.4, 6.8, [1]), bar('E', 'support', 'top', 9.6, 11.2, [2]),
  bar('F', 'span', 'bottom', 0.8, 4.1, [0]), bar('G', 'span', 'bottom', 5.9, 10, [1]),
]) => ({ adopted, bars, spans: [{ name: 'V1-1', x0: 0, x1: 5, b: 0.2, h: 0.5 }, { name: 'V1-2', x0: 5, x1: 11, b: 0.2, h: 0.5 }], envelope: [] }) as unknown as LineLayout;
const handle = (id: string, l = line()) => cutHandles(l).find((h) => h.id === id)!;

describe('the bar ends that can be moved', () => {
  it('are the inner ends of the extra bars, never one hooked at an end of the line nor a continuous bar', () => {
    expect(cutHandles(line()).map((h) => [h.id, h.mark, h.x])).toEqual([
      ['support:0:1', 'C', 1.5], ['support:1:0', 'D', 3.4], ['support:1:1', 'D', 6.8], ['support:2:0', 'E', 9.6],
      ['span:0:0', 'F', 0.8], ['span:0:1', 'F', 4.1], ['span:1:0', 'G', 5.9], ['span:1:1', 'G', 10],
    ]);
  });

  it('are two for one bar run over several supports, and once where two bars share the end', () => {
    const l = line([bar('C', 'support', 'top', -0.2, 6.8, [0, 1]), bar('D', 'support', 'top', 3.4, 6.8, [1])]);
    expect(cutHandles(l).map((h) => [h.id, h.mark])).toEqual([['support:1:1', 'C'], ['support:1:0', 'D']]);
  });

  it('of a span\'s bars never pass the section of its largest moment, which the layout always covers', () => {
    const l = line([{ ...bar('F', 'span', 'bottom', 0.8, 4.1, [0]), peak: 2.63 } as LineBar]);
    const [from, to] = [handle('span:0:0', l), handle('span:0:1', l)];
    expect([from.lo, from.hi, to.lo, to.hi]).toEqual([0, 2.63, 2.63, 5]);
    expect(snapCut(l, from, 4)).toBe(2.63);
    expect(snapCut(l, to, 1)).toBe(2.63);
  });

  it('stay within a span too short for the least reach', () => {
    const l = line([bar('D', 'support', 'top', 4.9, 5.03, [1])]);
    (l as { spans: unknown }).spans = [{ name: 'V1-1', x0: 0, x1: 5, b: 0.2, h: 0.5 }, { name: 'V1-2', x0: 5, x1: 5.03, b: 0.2, h: 0.5 }];
    for (const h of cutHandles(l)) {
      expect(h.lo, h.id).toBeLessThanOrEqual(h.hi);
      expect(snapCut(l, h, 5.02), h.id).toBeLessThanOrEqual(5.03);
    }
  });

  it('land on a step from their axis and never leave their span', () => {
    fc.assert(fc.property(fc.constantFrom(...cutHandles(line())), fc.double({ min: -5, max: 20, noNaN: true }), (h, x) => {
      const to = snapCut(line(), h, x);
      expect(to).toBeGreaterThanOrEqual(h.lo); expect(to).toBeLessThanOrEqual(h.hi);
      if (x >= h.lo && x <= h.hi) expect(Math.abs(to - x)).toBeLessThanOrEqual(CUT_STEP / 2 + 1e-9);
      expect(snapCut(line(), h, to)).toBeCloseTo(to, 9);
    }));
  });
});

describe('moving a bar end', () => {
  it('writes the reach from the support, or the place in the span, and nothing else', () => {
    expect(withCut(line(), handle('support:1:1'), 7).cuts).toEqual({ top: [null, { after: 2 }, null] });
    expect(withCut(line(), handle('support:1:0'), 3).cuts).toEqual({ top: [null, { before: 2 }, null] });
    expect(withCut(line(), handle('span:1:0'), 6).cuts).toEqual({ bottom: [null, { from: 1 }] });
    const { cuts: _cuts, ...rest } = withCut(line(), handle('span:1:1'), 9);
    expect(rest).toEqual(adopted);
    expect(adopted.cuts).toBeUndefined();
  });

  it('keeps the other ends already moved, and gives them back one target at a time', () => {
    let a = adopted;
    for (const [id, x] of [['support:1:1', 7], ['support:1:0', 3], ['support:0:1', 2], ['span:0:0', 1]] as const) a = withCut({ ...line(), adopted: a }, handle(id), x);
    expect(a.cuts).toEqual({ top: [{ after: 2 }, { before: 2, after: 2 }, null], bottom: [{ from: 1 }, null] });
    const one: LineTarget = { kind: 'support', at: [1] };
    expect(hasOwnCuts(a, one)).toBe(true);
    a = withoutCuts(a, one);
    expect(hasOwnCuts(a, one)).toBe(false);
    expect(a.cuts).toEqual({ top: [{ after: 2 }, null, null], bottom: [{ from: 1 }, null] });
    a = withoutCuts(withoutCuts(a, { kind: 'support', at: [0] }), { kind: 'span', at: [0] });
    expect(a).toEqual(adopted);
  });
});

describe('the bars a drawn bar stands for', () => {
  it('are the group it was laid out from', () => {
    const l = line();
    const groups = l.bars.map((b) => groupOfTarget(adopted, targetOf(b)));
    expect(groups).toEqual([adopted.bottom, adopted.top, ...adopted.supportTop, ...adopted.spanBottom]);
    for (const b of l.bars) expect(l.bars.filter((o) => isTargeted(o, targetOf(b)))).toEqual([b]);
  });

  it('change in that group alone, or in every support one bar runs over', () => {
    expect(withBars(adopted, { kind: 'support', at: [1] }, { count: 4 }).supportTop.map((g) => g.count)).toEqual([1, 4, 1]);
    expect(withBars(adopted, { kind: 'support', at: [0, 1] }, { dia: 20 }).supportTop.map((g) => g.dia)).toEqual([20, 20, 16]);
    expect(withBars(adopted, { kind: 'continuous', face: 'top' }, { dia: 16 })).toEqual({ ...adopted, top: { count: 2, dia: 16 } });
    expect(withStirrups(adopted, 1, { spacing: 0.1 }).stirrups).toEqual([adopted.stirrups![0], { legs: 2, dia: 8, spacing: 0.1 }]);
    expect(withBars(adopted, { kind: 'bent', at: [0] }, { count: 3 })).toEqual(adopted);
  });

  it('of a span the line no longer has are read on its last one', () => {
    expect(stretchOf(line(), { kind: 'stirrups', span: 4 })).toEqual([5, 11]);
    expect(stretchOf(line(), { kind: 'span', at: [4] })).toEqual([5, 11]);
    expect(stretchOf(line(), { kind: 'support', at: [6] })).toEqual([8, 11]);
  });

  it('are read over the spans they answer for', () => {
    const l = line();
    expect(stretchOf(l, { kind: 'support', at: [0] })).toEqual([0, 2.5]);
    expect(stretchOf(l, { kind: 'support', at: [1] })).toEqual([2.5, 8]);
    expect(stretchOf(l, { kind: 'support', at: [2] })).toEqual([8, 11]);
    expect(stretchOf(l, { kind: 'span', at: [1] })).toEqual([5, 11]);
    const env = { envelope: [{ x: 0, pos: 0, neg: 50, phiPos: 40, phiNeg: 100 }, { x: 2, pos: 30, neg: 0, phiPos: 40, phiNeg: 40 }, { x: 6, pos: 5, neg: 10, phiPos: 40, phiNeg: 0 }] };
    expect(faceUse(env, 'top', 0, 5)).toEqual({ ratio: 0.5, x: 0 });
    expect(faceUse(env, 'bottom', 0, 11)).toEqual({ ratio: 0.75, x: 2 });
    expect(faceUse(env, 'top', 0, 11)).toEqual({ ratio: Infinity, x: 6 });
    expect(faceUse(env, 'top', 7, 9)).toBeNull();
  });
});
