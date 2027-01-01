import { describe, it, expect } from 'vitest';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { Serviceable } from '../../deflection';
import { EC2_SET, UK_SET } from '../basis';
import { makeBeamRow } from '../beam-row';
import { sideBarsPlaced } from '../../side-bars';

const f = makeFmt('.');
const ctx = { mat: { fc: 25, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const env = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const beam = (h: number): BeamDemand => {
  const stations = [{ x: 0, m: 0, n: 0, v: 200, t: 0, shear: true }, { x: 4, m: 600, n: 0, v: 200, t: 0, shear: true }, { x: 8, m: 0, n: 0, v: 200, t: 0, shear: true }];
  const combo: BeamComboForces = { combo: 'U', stations, mStart: 0, mSpan: 600, mEnd: 0, mPos: 600, mNeg: 0, nStart: 0, nSpan: 0, nEnd: 0, v: 200, nV: 0, t: 0 };
  const d: BeamDemand & Serviceable = {
    service: { dead: { k: 0, m: 400 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } },
    key: 'beam:1:0', name: 'V1', length: 8, b: 0.4, h,
    start: env(0, 0, 0), span: env(4, 600, 0), end: env(8, 0, 0),
    negAny: { value: 0 }, nNegAny: 0, vu: { value: 200 }, nAtV: 0, tu: { value: 0 }, combos: [combo],
  };
  return d;
};
const labels = (r: { verifications: Array<{ label: string; ok: boolean }> }) => r.verifications.map((v) => [v.label, v.ok] as const);

describe('#2670 EC2 skin reinforcement on the side faces', () => {
  it.each([['EN', EC2_SET], ['BS EN', UK_SET]] as const)('%s: a 1.2 m deep beam carries it and holds', (_n, set) => {
    const r = makeBeamRow(set)(beam(1.2), ctx, undefined, f);
    const placed = sideBarsPlaced(r.adopted);
    expect(placed.perSide).toBeGreaterThan(0);
    expect(labels(r)).toContainEqual(['rcSheets.ec2.v.skin', true]);
    expect(r.status).not.toBe('fail');
  });

  it('fails without the bars', () => {
    const r = makeBeamRow(EC2_SET)(beam(1.2), ctx, undefined, f);
    const { torsionLong: _, ...bare } = r.proposed;
    const without = makeBeamRow(EC2_SET)(beam(1.2), ctx, bare, f);
    expect(labels(without)).toContainEqual(['rcSheets.ec2.v.skin', false]);
    expect(without.status).toBe('fail');
  });

  it.each([['EN', EC2_SET], ['BS EN', UK_SET]] as const)('%s: a 0.6 m deep beam needs none and has no such line', (_n, set) => {
    const r = makeBeamRow(set)(beam(0.6), ctx, undefined, f);
    expect(sideBarsPlaced(r.adopted).perSide).toBe(0);
    expect(labels(r).some(([l]) => l === 'rcSheets.ec2.v.skin')).toBe(false);
  });
});
