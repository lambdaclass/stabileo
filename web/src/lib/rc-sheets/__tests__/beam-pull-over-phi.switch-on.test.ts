import { describe, expect, it } from 'vitest';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { BeamAdopted, SheetCode } from '../types';

const area = (n: number, dia: number) => n * Math.PI * dia ** 2 / 4;
const CODES = ['cirsoc201-2025', 'aci318-19'] as const satisfies readonly SheetCode[];

/** φMn about mid-depth of a section in tension, φPn = Pu with φ = 0.90, the bars of the far face left out where they are pulled too. */
function byHand(o: { b: number; h: number; fc: number; bottom: readonly [number, number]; top: readonly [number, number]; pull: number }): number {
  const face = (dia: number) => 30 + 8 + dia / 2;
  const d = o.h - face(o.bottom[1]), dt = face(o.top[1]), beta = 0.85 - 0.05 * (o.fc - 28) / 7;
  const at = (c: number) => {
    const block = 0.85 * o.fc * o.b * beta * c;
    const near = area(...o.top) * Math.max(0, Math.min(420, 600 * (c - dt) / c) - 0.85 * o.fc);
    const far = -area(...o.bottom) * Math.min(420, 600 * (d - c) / c);
    return { n: block + near + far, m: block * (o.h / 2 - beta * c / 2) + near * (o.h / 2 - dt) + far * (o.h / 2 - d) };
  };
  let lo = 1, hi = o.h;
  for (let i = 0; i < 100; i++) { const c = (lo + hi) / 2; if (at(c).n < -o.pull * 1e3 / 0.9) lo = c; else hi = c; }
  return 0.9 * at((lo + hi) / 2).m / 1e6;
}

function sheet(code: SheetCode, o: { m: number; pull: number; adopted?: BeamAdopted }) {
  const sec = (x: number, pos: number, neg: number) => ({ x, pos: { value: pos }, neg: { value: neg }, nPos: -o.pull, nNeg: -o.pull });
  const demand = {
    key: 'beam:1:0', name: 'V1', length: 6, b: 0.3, h: 0.5, start: sec(0, 0, 10), span: sec(3, o.m, 0), end: sec(6, 0, 10), negAny: { value: 10 }, nNegAny: -o.pull, vu: { value: 30 }, nAtV: -o.pull, tu: { value: 0 },
    combos: [{ combo: 'U', mStart: -10, mSpan: o.m, mEnd: -10, mPos: o.m, mNeg: 10, xPos: 3, xNeg: 0, nStart: -o.pull, nSpan: -o.pull, nEnd: -o.pull, v: 30, nV: -o.pull, t: 0 }],
  };
  const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' };
  return rulesFor(code).beamRow(demand as never, ctx as never, o.adopted as never, makeFmt('.'));
}
const bars = (bottom: readonly [number, number], top: readonly [number, number]): BeamAdopted =>
  ({ bottom: [{ count: bottom[0], dia: bottom[1] }], top: [{ count: top[0], dia: top[1] }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } });
const strength = (code: SheetCode, m: number, pull: number, a: BeamAdopted) =>
  sheet(code, { m, pull, adopted: a }).flexure.find((f) => f.section === 'span' && f.sign === 'pos')!;

describe.each(CODES)('a beam pulled along its axis under %s', (code) => {
  it.each([[48, 12], [143, 12], [238, 12], [380, 12], [300, 20]] as const)('takes the moment left by Pu/φ: %i kN with 2Ø%i above', (pull, dia) => {
    const bottom = [4, 20] as const, top = [2, dia] as const;
    const hand = byHand({ b: 300, h: 500, fc: 30, bottom, top, pull });
    expect(strength(code, 60, pull, bars(bottom, top)).phiMn / hand).toBeCloseTo(1, 3);
  });
  it('fails a moment between that and the one Pn = Pu leaves', () => {
    const a = bars([4, 20], [2, 12]);
    expect(strength(code, 148, 238, a).ok).toBe(true);
    expect(strength(code, 154, 238, a).ok).toBe(false);
  });
  it('proposes bars that reach the moment by hand', () => {
    for (const [m, pull] of [[120, 150], [154, 238], [90, 380]] as const) {
      const r = sheet(code, { m, pull }), [group, ...more] = r.adopted.bottom, held = r.adopted.top[0]!;
      expect(r.status, `${m} kN·m, ${pull} kN`).toBe('ok');
      expect(more, 'one row of one diameter').toEqual([]);
      expect(byHand({ b: 300, h: 500, fc: 30, bottom: [group!.count, group!.dia], top: [held.count, held.dia], pull })).toBeGreaterThanOrEqual(m - 0.1);
    }
  });
});
