/**
 * Every station of a beam is read with every moment and the axial force that acts with it, under
 * every registered code: a lower moment with more tension may be the one the bars do not carry.
 */
import { describe, expect, it } from 'vitest';
import { barArea } from '../bars';
import type { BeamComboForces, BeamDemand } from '../beam-row';
import { rulesFor } from '../codes';
import { beamDemands } from '../demands';
import { makeFmt } from '../format';
import { lesserPairs, withLesser } from '../pulled-through';
import { shiftedRow } from '../ec2/beam-line';
import { SHEET_CODE_LIST, type BeamAdopted, type SheetCode } from '../types';

const fmt = makeFmt('.'), L = 6, b = 0.25, h = 0.55;
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.03, stirrupDia: 8, tieDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const } as never;
const top = [{ count: 2, dia: 10 }], full = [{ count: 4, dia: 16 }], cut = [{ count: 3, dia: 16 }];

type Pair = { m: number; n: number };
/** A span with 4Ø16 below at its middle and 3Ø16 at 4,5 m, where each combination has a pair of its own. */
function demandOf(pairs: readonly Pair[]): BeamDemand {
  const at = (x: number) => ({ x, pos: { value: 0 }, neg: { value: 0 }, nPos: 0, nNeg: 0 });
  const combos = pairs.map(({ m, n }, i): BeamComboForces => ({
    combo: `U${i + 1}`, mStart: m, mSpan: m, mEnd: m, mPos: m, mNeg: 0, xPos: 3, xNeg: 0, nStart: n, nSpan: n, nEnd: n, v: 5, nV: n, t: 0,
    stations: [0, 3, 4.5, 6].map((x) => ({ x, m, n, v: 5, t: 0, shear: true })),
  }));
  const largest = [...pairs].sort((p, q) => q.m - p.m)[0]!;
  return {
    key: 'beam:1:0', name: 'V1', length: L, b, h, start: at(0), span: { ...at(3), pos: { value: largest.m }, nPos: largest.n }, end: at(6), negAny: { value: 0 }, nNegAny: 0,
    vu: { value: 5 }, nAtV: 0, tu: { value: 0 }, combos,
  };
}
const bars: BeamAdopted = {
  bottom: full, top, stirrups: { dia: 8, legs: 2, spacing: 0.1 },
  at: { start: { top, bottom: full }, span: { top, bottom: full }, end: { top, bottom: full } }, stations: [{ x: 4.5, top, bottom: cut }],
};
const strengthOf = (code: SheetCode, n: number, bottom = cut) =>
  rulesFor(code).slabPlan.line.moments(ctx, [{ demand: demandOf([{ m: 1, n }]), tension: bottom, compression: top, sd: 8, sagging: true, nc: n }])[0]!;
const row = (code: SheetCode, pairs: readonly Pair[]) => rulesFor(code).beamRow(demandOf(pairs), ctx, bars, fmt);

describe('the moments the largest one does not cover', () => {
  it('are those with more tension or less compression, each with less than the one before', () => {
    const pairs = [{ m: 54.1, n: -218 }, { m: 49.8, n: -249 }, { m: 51, n: -210 }, { m: 30, n: -249 }, { m: 20, n: -300 }, { m: 10, n: 50 }];
    expect(lesserPairs(pairs, { m: 54.1, n: -218 })).toEqual([{ m: 49.8, n: -249 }, { m: 20, n: -300 }]);
    expect(lesserPairs([{ m: 40, n: 120 }, { m: 39, n: 0 }, { m: 38, n: 60 }], { m: 40, n: 120 })).toEqual([{ m: 39, n: 0 }]);
  });
  it('are none without axial force, and leave the envelope as it was', () => {
    const e = { x: 1, pos: 40, neg: 0, nPos: 0, nNeg: 0 };
    expect(withLesser(e, { pos: [{ m: 40, n: 0 }, { m: 39, n: 0 }], neg: [] })).toBe(e);
  });
});

describe.each(SHEET_CODE_LIST)('a span whose bars are cut before its end, under %s', (code) => {
  const low = -100, high = -200;
  const pulledMore = (share: number): Pair[] => [{ m: 0.94 * strengthOf(code, low), n: low }, { m: share * strengthOf(code, high), n: high }];

  it('fails by the lower moment with more tension, and passes just under its strength', () => {
    const over = pulledMore(1.03), under = pulledMore(0.97);
    expect(over[1]!.m).toBeLessThan(over[0]!.m);
    const fails = row(code, over), holds = row(code, under);
    expect(fails.combos.rows.map((r) => r.ok)).toEqual([true, false]);
    expect(fails.combos.rows[1]!.ratio).toBeCloseTo(1.03, 2);
    expect(fails.status).toBe('fail');
    expect(holds.combos.rows.map((r) => r.ok)).toEqual([true, true]);
    expect(holds.verifications.find((v) => v.label === 'rcSheets.v.everyCombo')!.ok).toBe(true);
  });

  it('reads a compressed section with the strength compression gives it', () => {
    const n = 150, pressed = strengthOf(code, 0) * 1.05;
    expect(row(code, [{ m: pressed, n }]).combos.rows[0]!.ok).toBe(true);
    expect(row(code, [{ m: pressed * 1.6, n }]).combos.rows[0]!.ok).toBe(false);
  });
});

/** Two simple spans under two combinations: the second bends less and pulls more. */
function rowsOf(code: SheetCode, sets: ReadonlyArray<{ load: number; pull: number }>) {
  const nodes = new Map([0, 1].map((i) => [i + 1, { id: i + 1, x: i * L, y: 0, z: 3 }]));
  const forces = ({ load, pull }: { load: number; pull: number }) => [{
    elementId: 1, length: L, nStart: pull, nEnd: pull, myStart: 0, myEnd: 0, mzStart: 0, mzEnd: 0, mxStart: 0, mxEnd: 0, vyStart: 0, vyEnd: 0, vzStart: load * L / 2, vzEnd: -load * L / 2,
    hingeStart: false, hingeEnd: false, qYI: 0, qYJ: 0, qZI: -load, qZJ: -load, distributedLoadsY: [], distributedLoadsZ: [], pointLoadsY: [], pointLoadsZ: [],
  }];
  const demands = beamDemands({
    nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), supportNodes: new Set([1, 2]), shells: { nodes }, sections: new Map([[1, { id: 1, shape: 'rect', b, h }]]),
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: [1], quads: [], plates: [] }], sets: sets.map((s, i) => ({ name: `U${i + 1}`, result: { elementForces: forces(s) } })),
  } as unknown as Parameters<typeof beamDemands>[0]);
  return demands.map((d) => rulesFor(code).beamRow(d, ctx, undefined, fmt));
}

describe.each(SHEET_CODE_LIST)('a line under two combinations, the lighter one with more tension, under %s', (code) => {
  const sets = [{ load: 30, pull: 10 }, { load: 29.5, pull: 110 }];

  it('is proposed with bars that carry both', () => {
    const rows = rowsOf(code, sets), line = rulesFor(code).beamLine(rows, ctx, undefined, fmt);
    expect(line.verifications.find((v) => v.label === 'rcSheets.v.lineEnvelope')!.ok).toBe(true);
    const read = rows.map((r, k) => rulesFor(code).beamRow(r.demand, ctx, line.spanAdopted[k]!, fmt));
    expect(read.flatMap((r) => r.combos.rows.filter((x) => !x.ok).map((x) => `${x.combo} ${x.ratio}`))).toEqual([]);
  });

  it('is short with bars that carry the heavier one alone, and says so', () => {
    const given = { bottom: { count: 4, dia: 16 }, top: top[0]!, spanBottom: [{ count: 0, dia: 16 }], supportTop: [{ count: 0, dia: 10 }, { count: 0, dia: 10 }] };
    const load = 0.96 * strengthOf(code, -10, full) * 8 / (L * L);
    const rows = rowsOf(code, [{ load, pull: 10 }, { load: 0.98 * load, pull: 110 }]), line = rulesFor(code).beamLine(rows, ctx, given, fmt);
    const heavier = rulesFor(code).beamLine(rowsOf(code, [{ load, pull: 10 }]), ctx, given, fmt);
    const held = (l: typeof line) => l.envelope.filter((e) => Math.abs(e.x - L / 2) < 0.5).every((e) => e.pos <= e.phiPos + 1e-6);
    const read = rows.map((r, k) => rulesFor(code).beamRow(r.demand, ctx, line.spanAdopted[k]!, fmt));
    expect(held(heavier)).toBe(true);
    expect(held(line) && read.every((r) => r.combos.rows.every((x) => x.ok))).toBe(false);
  });

  it('draws the largest moments where the bars carry every other', () => {
    const rows = rowsOf(code, sets), line = rulesFor(code).beamLine(rows, ctx, undefined, fmt);
    expect(Math.max(...line.envelope.map((e) => e.pos))).toBeCloseTo(30 * L * L / 8, 6);
    expect(line.envelope.every((e) => e.pos <= e.phiPos + 1e-6)).toBe(true);
  });
});

describe('beam V2-3 of the four-storey example under NSR-10', () => {
  /**
   * 25×55 cm, f'c 25 MPa, fy 420 MPa, 3Ø16 below and 2Ø10 above, cover 30 mm and Ø8 stirrups, at 3 m.
   * C.10.2 and C.9.3.2.1 by hand, per pair: φ = 0,90, every bar yields in tension and the block takes
   * what is left, C = As·fy + A's·fy − N/φ, a = C/(0,85·f'c·b), and about mid-depth
   * Mn = C·(h − a)/2 + As·fy·(h/2 − 46) − A's·fy·(h/2 − 43): 57,0 kN·m with 218 kN, 48,8 with 249.
   */
  const byHand = (pull: number) => {
    const As = 3 * barArea(16) * 100, At = 2 * barArea(10) * 100, C = (As + At) * 420 - (pull / 0.9) * 1000, a = C / (0.85 * 25 * 250);
    return 0.9 * (C * (550 - a) / 2 + As * 420 * (275 - 46) - At * 420 * (275 - 43)) / 1e6;
  };
  const read = (pairs: readonly Pair[]) => rulesFor('nsr10-c-2010').beamRow(demandOf(pairs), ctx, bars, fmt).combos.rows;

  it('carries 54,1 kN·m with 218 kN and not 49,8 kN·m with 249 kN', () => {
    expect(byHand(218)).toBeGreaterThan(54.1);
    expect(byHand(249)).toBeLessThan(49.8);
    const [first, second] = read([{ m: 54.1, n: -218 }, { m: 49.8, n: -249 }]);
    expect([first!.ok, second!.ok]).toEqual([true, false]);
    expect(first!.ratio).toBeCloseTo(54.1 / byHand(218), 2);
    expect(second!.ratio).toBeCloseTo(49.8 / byHand(249), 2);
  });
});

describe('the envelope shifted for shear under the Eurocode', () => {
  it('carries the lesser moments of the stations it is shifted from', () => {
    const env = [0, 1, 2, 3].map((x) => ({ x, pos: 10 * x, neg: 0, v: 5, nPos: -50, nNeg: 0, ...(x === 2 ? { lesser: { pos: [{ m: 18, n: -90 }], neg: [] } } : {}) }));
    const shifted = shiftedRow({ demand: { env } } as never, 1).demand.env!;
    expect(shifted.map((e) => e.pos)).toEqual([10, 20, 30, 30]);
    expect(shifted.map((e) => e.lesser?.pos ?? [])).toEqual([[], [{ m: 18, n: -90 }], [{ m: 18, n: -90 }], [{ m: 18, n: -90 }]]);
  });
});
