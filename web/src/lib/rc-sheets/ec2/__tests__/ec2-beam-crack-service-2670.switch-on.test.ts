import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { Serviceable } from '../../deflection';
import { DEFAULT_CREEP } from '../../deflection';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';
import { barArea, faceLayout } from '../../bars';
import { EC2_SET, matOf } from '../basis';

const fmt = makeFmt('.');
const sec = (x: number, pos: number, neg = 0): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const service = (ms: number): Serviceable => ({ service: { dead: { k: 0, m: ms }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: 'D', live: 'L', roof: 'Lr' } } });
const combo = (pos: number, neg: number): BeamComboForces => ({ combo: 'U', mStart: -neg, mSpan: pos, mEnd: -neg, mPos: pos, mNeg: neg, nStart: 0, nSpan: 0, nEnd: 0, v: 100, nV: 0, t: 0 });
const demand = (pos: number, neg: number, sv: Serviceable): BeamDemand & Serviceable => ({
  key: 'beam:1:0', name: 'V1', length: 8, b: 0.3, h: 0.6,
  start: sec(0, 0, neg), span: sec(4, pos), end: sec(8, 0, neg),
  negAny: { value: neg }, nNegAny: 0, vu: { value: 100 }, nAtV: 0, tu: { value: 0 }, combos: [combo(pos, neg)], ...sv,
});
const cage: BeamAdopted = { bottom: [{ count: 6, dia: 20 }], top: [{ count: 4, dia: 20 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } };
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const row = (d: BeamDemand) => rulesFor('en1992-1-1').beamRow(d, ctx, cage, fmt);
const line = (d: BeamDemand, label: string) => row(d).verifications.find((v) => v.label === label);
const sigmaOf = (d: BeamDemand) => Number(/σs = ([\d.]+) MPa/.exec(line(d, 'rcSheets.ec2.v.crack')?.demand ?? '')?.[1]);

const m = matOf(30, 500, EC2_SET.p);
const As = 6 * barArea(20) * 1e-4;
const dBottom = 0.6 - faceLayout(cage.bottom, 0.3, 0.03, 8).centroidFromFace;
function crackedStress(ms: number): number {
  const ae = m.es / (m.ecm / (1 + DEFAULT_CREEP));
  const rho = As / (0.3 * dBottom);
  const x = ae * rho * dBottom * (Math.sqrt(1 + 2 / (ae * rho)) - 1);
  return ms / (As * (dBottom - x / 3)) / 1000;
}

describe('EC2 crack control reads σs from the service moment', () => {
  it('reads the service moment when the service combination is as large as the ULS one', () => {
    const s = sigmaOf(demand(400, 0, service(400)));
    expect(s).toBeGreaterThan(400 / (As * dBottom) / 1000);
    expect(s).toBeCloseTo(crackedStress(400), 0);
  });

  it('reads a smaller service moment at its own stress', () => {
    const d = demand(380, 0, service(150));
    expect(sigmaOf(d)).toBeCloseTo(crackedStress(150), 0);
    expect(line(d, 'rcSheets.ec2.v.crackNoService')).toBeUndefined();
    expect(line(d, 'rcSheets.ec2.v.crack')?.ok).toBe(true);
    expect(row(d).status).toBe('ok');
  });

  it('refuses crack control without a service combination', () => {
    const d = demand(400, 0, {});
    expect(line(d, 'rcSheets.ec2.v.crackNoService')?.ok).toBe(false);
    expect(row(d).status).toBe('fail');
  });

  it('refuses crack control where the service state is switched off', () => {
    expect(line(demand(400, 0, { ...service(150), serviceOff: true }), 'rcSheets.ec2.v.crackNoService')?.ok).toBe(false);
  });

  it('refuses the hogging face, which has no stored service moment at the supports', () => {
    const d = demand(250, 300, service(150));
    expect(line(d, 'rcSheets.ec2.v.crackNoService')?.ok).toBe(false);
    expect(row(d).status).toBe('fail');
  });

  it('reads the root moment of a cantilever on its top face', () => {
    const d: BeamDemand & Serviceable = { ...demand(0, 300, service(150)), start: sec(0, 0, 300), end: sec(8, 0, 0), ends: { start: { kind: 'column', half: 0.2 }, end: { kind: 'free', half: 0 } } };
    expect(line(d, 'rcSheets.ec2.v.crackNoService')).toBeUndefined();
    expect(line(d, 'rcSheets.ec2.v.crack')?.ok).toBe(true);
  });
});
