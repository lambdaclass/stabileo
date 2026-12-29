import { describe, expect, it } from 'vitest';
import type { CheckRow } from '../../../design-contract';
import { leastAngleRadius } from '../aisc-slenderness';
import { bnbcClause, bnbcSteelRows } from '../bnbc-steel';

const row = (clause: string, kind: string, ratio: number): CheckRow => ({
  code: 'aisc-360', edition: '2022', clause, title: kind, titleKey: `steelSheet.check.${kind}`, inputs: [], demand: 10, capacity: 20, unit: 'kN', ratio, status: 'ok',
});
const IPE200 = { Fy: 250, Fu: 400, E: 200000, A: 28.5e-4, Iz: 1943e-8, Iy: 142e-8, h: 0.2, b: 0.1, tw: 0.0056, tf: 0.0085, L: 4, Lb: 4 };
const with_ = (over: object) => ({ ...IPE200, ...over }) as never;
const ry = Math.sqrt(142e-8 / 28.5e-4);

describe('BNBC 2020, Part VI chapter 10, over AISC 360-05', () => {
  it('numbers the sections as the gazette does', () => {
    expect(['D2', 'E3', 'F6', 'G2.1(a)', 'G2.2', 'G3', 'G4', 'G5', 'G6', 'H1-1a', 'H1-1b', 'H2-1', undefined].map(bnbcClause))
      .toEqual(['10.4.2', '10.5.3', '10.6.6', '10.7.2.1(a)', '10.7.3', '10.7.4', '10.7.5', '10.7.6', '10.7.7', '10.8.1 (6.10.147a)', '10.8.1 (6.10.147b)', '10.8.2-1', '']);
  });

  it('bounds KL/r at 150 in compression and 300 in tension, each after its own check', () => {
    const rows = bnbcSteelRows([row('D2', 'tension', 0.1), row('E3', 'compression', 0.1), row('F2', 'flexureStrong', 0.2)], { inputs: [with_({})] });
    expect(rows.map((r) => [r.code, r.clause, r.status])).toEqual([['bnbc', '10.4.2', 'ok'], ['bnbc', '10.4.1', 'ok'], ['bnbc', '10.5.3', 'ok'], ['bnbc', '10.5.2', 'fail'], ['bnbc', '10.6.2', 'ok']]);
    expect(rows[1]!.ratio!).toBeCloseTo(4 / ry / 300, 9);
    expect(rows[3]!.ratio!).toBeCloseTo(4 / ry / 150, 9);
  });

  it('asks nothing of a rod, nor of a member without axial force', () => {
    expect(bnbcSteelRows([row('D2', 'tension', 0.1)], { inputs: [with_({ shape: 'rod', L: 40 })] })).toHaveLength(1);
    expect(bnbcSteelRows([row('F2', 'flexureStrong', 0.1)], { inputs: [with_({ L: 40 })] })).toHaveLength(1);
  });

  it('reads a single angle on its least radius: L 100×100×10 has rv = 19.5 mm', () => {
    const angle = { legLong: 0.1, legShort: 0.1, t: 0.01 };
    expect(leastAngleRadius(angle) * 1000).toBeCloseTo(19.5, 0);
    const [, limit] = bnbcSteelRows([row('D2', 'tension', 0.1)], { inputs: [with_({ shape: 'L', angle, L: 6 })] });
    expect(limit).toMatchObject({ clause: '10.4.1', status: 'fail' });
    expect(limit!.demand!).toBeCloseTo(6 / leastAngleRadius(angle), 9);
    expect(bnbcSteelRows([row('D2', 'tension', 0.1)], { inputs: [with_({ shape: 'L' })] })).toHaveLength(1);
  });

  it('the least radius of an unequal angle is under both of its geometric ones: L 150×75×10 has rv ≈ 16 mm', () => {
    expect(leastAngleRadius({ legLong: 0.15, legShort: 0.075, t: 0.01 }) * 1000).toBeCloseTo(16.1, 0);
  });

  it('holds what 360-22 rewrote, and the interaction with it', () => {
    const rows = bnbcSteelRows([row('E7', 'compression', 0.4), row('H1-1a', 'interaction', 0.8)], { inputs: [] });
    expect(rows.map((r) => [r.clause, r.status])).toEqual([['10.5.7', 'unsupported'], ['10.8.1 (6.10.147a)', 'unsupported']]);
    expect(rows[0]!.derivationMessages).toEqual([{ key: 'steelSheet.bnbc.held', params: { clause: '10.5.7', aisc: 'E7' } }]);
  });
});
