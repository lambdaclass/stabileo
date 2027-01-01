/**
 * A beam pulled through its whole section needs bars on the face bending relieves, whatever the
 * code. Expected by hand, 25×55 cm, cover 3 cm, Ø8 stirrups: (200·0,229 − 5) / 0,461 = 88,5 kN
 * above with 200 kN and 5 kN·m, and half the force on each face without moment, at the code's design stress.
 */
import { describe, expect, it } from 'vitest';
import type { BeamDemand } from '../beam-row';
import { rulesFor } from '../codes';
import { groupsArea } from '../bars';
import { makeFmt } from '../format';
import { relievedFaceRatio, relievedFaces } from '../pulled-through';
import { SHEET_CODE_LIST, type BarGroup, type BeamAdopted, type SheetCode } from '../types';

const fmt = makeFmt('.');
const PARTIAL: readonly SheetCode[] = ['en1992-1-1', 'bs-en1992-1-1', 'ts500-2000', 'is456-2000', 'nbr6118-2023', 'ce2021-concrete', 'ntc2018-concrete'];
const stressOf = (code: SheetCode) => (PARTIAL.includes(code) ? 420 / 1.15 : 0.9 * 420);
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };

/** The same force and moment all along, its axial force told beside the face that bends, as a solved model gives it. */
function demandOf(n: number, m: number): BeamDemand {
  const xs = [0, 1.5, 3, 4.5, 6], pos = Math.max(0, m), neg = Math.max(0, -m);
  const at = (x: number) => ({ x, pos: { value: pos }, neg: { value: neg }, nPos: m >= 0 ? n : 0, nNeg: m > 0 ? 0 : n });
  return {
    key: 'beam:1:0', name: 'V1', length: 6, b: 0.25, h: 0.55, start: at(0), span: at(3), end: at(6), negAny: { value: neg }, nNegAny: neg > 0 ? n : 0,
    vu: { value: 10 }, nAtV: n, tu: { value: 0 }, env: xs.map((x) => ({ x, pos, neg, v: 10, t: 0, nPos: at(x).nPos, nNeg: at(x).nNeg })),
    combos: [{ combo: 'U1', mStart: m, mSpan: m, mEnd: m, mPos: pos, mNeg: neg, nStart: n, nSpan: n, nEnd: n, v: 10, nV: n, t: 0, stations: xs.map((x) => ({ x, m, v: 10, n, t: 0, shear: true })) }],
  } as never as BeamDemand;
}
const bars = (bottom: BarGroup, top: BarGroup): BeamAdopted => ({ bottom: [bottom], top: [top], stirrups: { dia: 8, legs: 2, spacing: 0.1 } });
const row = (code: SheetCode, n: number, m: number, a?: BeamAdopted) => rulesFor(code).beamRow(demandOf(n, m), ctx as never, a as never, fmt);
const combo = (r: ReturnType<typeof row>) => r.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!;
const thick = { count: 4, dia: 16 }, thin = { count: 2, dia: 10 };

describe('the lever rule about the bars of the other face', () => {
  const web = { b: 0.25, h: 0.55, cover: 0.03, stirrupDia: 8 }, held = groupsArea([thin]) * 37.8;
  it('asks (200·0,229 − 5) / 0,461 kN of two Ø10', () => {
    expect(relievedFaceRatio(-200, 5, web, [thick], [thin], 378)).toBeCloseTo(88.5 / held, 2);
  });
  it('asks nothing once the moment alone unloads the face, in compression or without axial force', () => {
    for (const [n, m] of [[-200, 200 * 0.229 + 0.1], [50, 0], [0, 30]] as const) expect(relievedFaceRatio(n, m, web, [thick], [thin], 378)).toBe(0);
  });
  it('cannot hold without bars, and keeps the worst of several sections', () => {
    expect(relievedFaceRatio(-200, 5, web, [thick], [], 378)).toBe(Infinity);
    const at = (m: number) => ({ m, n: -200, bars: { bottom: [thick], top: [thin] } });
    const worst = relievedFaces([at(40), at(5), at(20)], web, 378);
    expect(worst.top).toBe(relievedFaceRatio(-200, 5, web, [thick], [thin], 378));
    expect(worst.bottom).toBe(0);
  });
});

describe.each(SHEET_CODE_LIST)('a beam pulled through its section under %s', (code) => {
  const thinHolds = groupsArea([thin]) * stressOf(code) / 10;

  it.each([['above', 5, bars(thick, thin)], ['below', -5, bars(thin, thick)]] as const)('fails two Ø10 %s, short for the force bending leaves there', (_, m, a) => {
    const c = combo(row(code, -200, m, a));
    expect(c.ok).toBe(false);
    expect(c.ratio).toBeCloseTo(88.5 / thinHolds, 1);
  });

  it('fails the thin face without moment, whichever it is', () => {
    expect(combo(row(code, -200, 0, bars(thick, thin))).ok).toBe(false);
    expect(combo(row(code, -200, 0, bars(thin, thick))).ok).toBe(false);
  });

  it('passes the same bars once the moment alone unloads that face', () => {
    expect(combo(row(code, -150, 30, bars(thick, thin))).ok).toBe(true);
  });

  it('proposes bars that hold both faces', () => {
    for (const [n, m] of [[-200, 5], [-200, -5], [-220, 25]] as const) {
      const r = row(code, n, m), holds = (g: readonly BarGroup[]) => groupsArea(g) * stressOf(code) / 10;
      expect(r.verifications.filter((v) => !v.ok && !v.label.endsWith('NoService')).map((v) => v.label), `${n} kN, ${m} kN·m`).toEqual([]);
      const least = (-n * 0.229 - Math.abs(m)) / 0.461;
      expect(holds(m >= 0 ? r.adopted.top : r.adopted.bottom)).toBeGreaterThan(0.97 * least);
    }
  });
});
