import { describe, it, expect } from 'vitest';
import { beamRow, type BeamDemand, type BeamEnd, type SectionEnv } from '../beam-row';
import { beamLine } from '../beam-line';
import { memberMinimumRoute, requiredAreas, shortStretches, withMinimum, withMinimumBeside } from '../line-steel';
import { barArea, faceLayout, groupsArea } from '../bars';
import { makeFmt } from '../format';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 420 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });

function beamDemand(w = 30, L = 5, b = 0.25, h = 0.5) {
  const end: BeamEnd = { kind: 'support', half: 0.1 };
  const env = Array.from({ length: 21 }, (_, i) => {
    const x = (i * L) / 20;
    return { x, pos: (w * x * (L - x)) / 2, neg: 0, v: Math.abs(w * (L / 2 - x)), nPos: 0, nNeg: 0, nV: 0 };
  });
  const d: BeamDemand = {
    key: 'beam:1:0', name: 'V1', length: L, b, h,
    start: sec(0, 0, 0), span: sec(L / 2, (w * L * L) / 8, 0), end: sec(L, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: (w * L) / 2 }, nAtV: 0, tu: { value: 0 }, env,
    combos: [{
      combo: 'U', mStart: 0, mSpan: (w * L * L) / 8, mEnd: 0, mPos: (w * L * L) / 8, mNeg: 0, xPos: L / 2, nStart: 0, nSpan: 0, nEnd: 0, v: (w * L) / 2, nV: 0, t: 0,
      stations: env.map((e) => ({ x: e.x, m: e.pos, n: 0, v: w * (L / 2 - e.x), t: 0, shear: true })),
    }],
    supportHalf: { start: 0.1, end: 0.1 }, ends: { start: end, end },
    line: { group: 1, index: 0, spans: 1, startNode: 1, endNode: 2, lineName: 'V1' },
  };
  return d;
}

function simpleBeam() {
  return beamLine([beamRow(beamDemand(), ctx, undefined, fmt)], ctx, undefined, fmt);
}

describe('the steel area along a line', () => {
  it('asks at mid-span what the rectangular stress block asks of Mu, by hand', () => {
    const line = simpleBeam();
    const mid = line.steel!.reduce((a, s) => (Math.abs(s.x - 2.5) < Math.abs(a.x - 2.5) ? s : a));
    const run = line.bars.find((x) => x.face === 'bottom' && x.kind === 'continuous')!;
    const bottomAtMid = line.bars.filter((x) => x.face === 'bottom' && x.from <= 2.5 && x.to >= 2.5).map((x) => x.bars);
    const d = 0.5 - faceLayout(bottomAtMid, 0.25, 0.025, 8).centroidFromFace;
    const mu = (30 * 25) / 8, fc = 25, fy = 420, b = 0.25;
    const k = (mu / 1000) / (0.9 * 0.85 * fc * b * d * d);
    const hand = ((0.85 * fc * b * d) / fy) * (1 - Math.sqrt(1 - 2 * k)) * 1e4;
    expect(mid.bottom.strength).toBeGreaterThan(0.97 * hand);
    expect(mid.bottom.strength).toBeLessThan(1.03 * hand);
    expect(mid.bottom.provided).toBeCloseTo(groupsArea(bottomAtMid), 6);
    expect(mid.bottom.provided).toBeGreaterThanOrEqual(mid.bottom.strength);
    expect(run.bars.count).toBeGreaterThanOrEqual(2);
    expect(mid.top.strength).toBe(0);
    expect(mid.top.withMin).toBe(0);
  });

  it('uses one ordinary or surplus requirement for every tension section', () => {
    expect(withMinimum(2, 3, memberMinimumRoute([true, true]))).toBeCloseTo(8 / 3, 9);
    expect(withMinimum(2, 2.4, memberMinimumRoute([true, false]))).toBeCloseTo(2.4, 9);
    expect(withMinimum(4, 3, memberMinimumRoute([false, true]))).toBe(4);
    expect(withMinimum(0, 3, memberMinimumRoute([]))).toBe(0);
  });

  it('counts torsion\'s bars towards the ordinary minimum, and not towards the third more than the moment asks', () => {
    expect(withMinimumBeside(1, 1.5, 3, 'ordinary')).toBe(3);
    expect(withMinimumBeside(2, 1.5, 3, 'ordinary')).toBe(3.5);
    expect(withMinimumBeside(0, 1.5, 3, 'ordinary')).toBe(1.5);
    expect(withMinimumBeside(1.5, 1, 3, 'surplus')).toBeCloseTo(3, 12);
    expect(withMinimumBeside(2, 0, 3, 'ordinary')).toBe(withMinimum(2, 3, 'ordinary'));
  });

  it('known wrong result: #2670 every tension station retains the beam minimum if one lacks the one-third surplus', () => {
    const line = simpleBeam();
    const stations = line.steel!.filter(s => s.bottom.strength > 0);
    expect(stations.some(s => s.bottom.provided < (4 / 3) * s.bottom.strength)).toBe(true);
    const station = stations.reduce((a, b) => a.bottom.strength < b.bottom.strength ? a : b), low = station.bottom;
    const active = line.bars.filter(b => b.face === 'bottom' && b.from <= station.x && b.to >= station.x);
    expect(active).toHaveLength(1);
    const ordinary = (1.4 / ctx.mat.fy) * 25 * (50 - 2.5 - 0.8 - active[0]!.bars.dia / 20);
    expect(low.strength).toBeLessThan(ordinary * 0.75);
    expect(low.withMin).toBeCloseTo(ordinary, 6);
  });

  it('carries the ordinary requirement into a lightly loaded neighbouring span', () => {
    const demands = [beamDemand(), beamDemand(1)];
    const rows = demands.map((d, index) => beamRow({
      ...d, key: `beam:1:${index}`, line: { ...d.line!, index, spans: 2, startNode: index + 1, endNode: index + 2 },
    }, ctx, undefined, fmt));
    const line = beamLine(rows, ctx, undefined, fmt);
    const first = line.steel!.filter(s => s.x < 5);
    expect(first.some(s => s.bottom.provided < (4 / 3) * s.bottom.strength)).toBe(true);
    const mid = line.steel!.find(s => s.x === 7.5)!;
    const active = line.bars.filter(b => b.face === 'bottom' && b.from <= mid.x && b.to >= mid.x);
    const d = 0.5 - faceLayout(active.map(b => b.bars), 0.25, 0.025, 8).centroidFromFace;
    const ordinary = 1.4 / ctx.mat.fy * 25 * (100 * d);
    expect(mid.bottom.strength * (4 / 3)).toBeLessThan(ordinary);
    expect(mid.bottom.withMin).toBeCloseTo(ordinary, 6);
  });

  it('a verified line is asked nowhere more than it has, and the supports of a simple beam nothing', () => {
    const line = simpleBeam();
    expect(line.status).not.toBe('fail');
    expect(shortStretches(line.steel!, 'bottom', 'strength')).toEqual([]);
    expect(shortStretches(line.steel!, 'top', 'strength')).toEqual([]);
    expect(line.steel![0]!.bottom.strength).toBe(0);
  });

  it('solves each moment within a fraction of a percent, and says when no multiple of the bars reaches it', () => {
    const cap = (asks: ReadonlyArray<{ i: number; tension: Array<{ count: number; dia: number }> }>) => asks.map(({ tension }) => 100 * Math.sqrt(groupsArea(tension)));
    const [a, b, none] = requiredAreas([{ mu: 100, tension: [{ count: 2, dia: 16 }], dia: 16 }, { mu: 50, tension: [], dia: 12 }, { mu: 0, tension: [], dia: 12 }], cap);
    expect(a).toBeCloseTo(1, 2);
    expect(b).toBeCloseTo(0.25, 2);
    expect(none).toBe(0);
    const [far] = requiredAreas([{ mu: 1e6, tension: [{ count: 1, dia: 10 }], dia: 10 }], cap);
    expect(far).toBe(Infinity);
    expect(barArea(16)).toBeGreaterThan(0);
  });
});
