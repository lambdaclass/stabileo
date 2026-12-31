import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamComboForces, BeamDemand, SectionEnv } from '../../beam-row';
import type { Serviceable } from '../../deflection';
import { ec2CreepCoefficient } from '../../../engine/design/eurocode/ec2-params';
import { DEFAULT_SUSTAINED } from '../../deflection';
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
const AsTop = 4 * barArea(20) * 1e-4;
const dTop = 0.6 - faceLayout(cage.top, 0.3, 0.03, 8).centroidFromFace;
function crackedStress(ms: number, as = As, d = dBottom): number {
  const ae = m.es / (m.ecm / (1 + ec2CreepCoefficient(30, 200)));
  const rho = as / (0.3 * d);
  const x = ae * rho * d * (Math.sqrt(1 + 2 / (ae * rho)) - 1);
  return ms / (as * (d - x / 3)) / 1000;
}
const faceSigma = (d: BeamDemand, face: 'rcSheets.g.flexTop' | 'rcSheets.g.flexBottom') => Number(/^([\d.]+) MPa$/.exec(row(d).steps.find((g) => g.title === 'rcSheets.ec2.g.crack')?.steps.find((x) => x.label === face)?.value ?? '')?.[1]);
const along = (dead: number[], live: number[]): Serviceable => ({ service: { dead: { k: 0, m: Math.max(...dead) }, live: { k: 0, m: Math.max(...live) }, roof: { k: 0, m: 0 }, along: { dead, live, roof: dead.map(() => 0) }, names: { dead: 'D', live: 'L', roof: 'Lr' } } });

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

  it('reads the hogging face of a continuous span from its quasi-permanent moment over the supports (EN 1992-1-1 7.3.3)', () => {
    const d = demand(250, 300, along([-140, 90, -120], [-60, 40, -80]));
    const hog = Math.max(140 + DEFAULT_SUSTAINED * 60, 120 + DEFAULT_SUSTAINED * 80);
    const sag = 90 + DEFAULT_SUSTAINED * 40;
    expect(line(d, 'rcSheets.ec2.v.crackNoService')).toBeUndefined();
    expect(crackedStress(hog, AsTop, dTop)).toBeGreaterThan(0);
    expect(faceSigma(d, 'rcSheets.g.flexTop')).toBeCloseTo(crackedStress(hog, AsTop, dTop), 0);
    expect(faceSigma(d, 'rcSheets.g.flexBottom')).toBeCloseTo(crackedStress(sag), 0);
    expect(line(d, 'rcSheets.ec2.v.crack')?.ok).toBe(true);
  });

  it('reads the largest hogging of every service alternative', () => {
    const a = along([-140, 90, -120], [-60, 40, -80]).service!, b = along([-200, 90, -120], [-60, 40, -80]).service!;
    const d = demand(250, 300, { service: { ...a, alternatives: [a, b] } });
    expect(faceSigma(d, 'rcSheets.g.flexTop')).toBeCloseTo(crackedStress(200 + DEFAULT_SUSTAINED * 60, AsTop, dTop), 0);
  });

  it('still refuses the hogging face when one alternative carries no moments along the span', () => {
    const a = along([-140, 90, -120], [-60, 40, -80]).service!, b = service(150).service!;
    const d = demand(250, 300, { service: { ...a, alternatives: [a, b] } });
    expect(line(d, 'rcSheets.ec2.v.crackNoService')?.ok).toBe(false);
  });

  it('refuses both faces, not σs = 0, where the roof cases left the service state unsolved', () => {
    const unsolved: Serviceable = { service: { dead: { k: 0, m: 0 }, live: { k: 0, m: 0 }, roof: { k: 0, m: 0 }, names: { dead: '', live: '', roof: 'Lr' }, unsolved: true } };
    for (const d of [demand(400, 0, unsolved), demand(250, 300, unsolved)]) {
      expect(line(d, 'rcSheets.ec2.v.crackNoService')?.ok).toBe(false);
      expect(Number.isNaN(faceSigma(d, 'rcSheets.g.flexBottom'))).toBe(true);
      expect(row(d).status).toBe('fail');
    }
    expect(Number.isNaN(faceSigma(demand(250, 300, unsolved), 'rcSheets.g.flexTop'))).toBe(true);
  });
});


describe('EC2 crack control reads each face at its own quasi-permanent peak', () => {
  it('reads the sagging face at the sustained peak, not at the station where the total moment peaks', () => {
    const dead = [-50, 30, 135, -50], live = [-20, 200, 0, -20];
    const total = dead.map((m, i) => m + live[i]!), sustained = dead.map((m, i) => m + DEFAULT_SUSTAINED * live[i]!);
    expect(total.indexOf(Math.max(...total))).toBe(1);
    expect(sustained.indexOf(Math.max(...sustained))).toBe(2);
    const sv: Serviceable = { service: { dead: { k: 0, m: dead[1]! }, live: { k: 0, m: live[1]! }, roof: { k: 0, m: 0 }, along: { dead, live, roof: dead.map(() => 0) }, names: { dead: 'D', live: 'L', roof: 'Lr' } } };
    const d = demand(250, 300, sv);
    expect(faceSigma(d, 'rcSheets.g.flexBottom')).toBeCloseTo(crackedStress(135), 0);
    expect(crackedStress(135) - crackedStress(30 + DEFAULT_SUSTAINED * 200)).toBeGreaterThan(10);
  });

  it('reads both faces of a solved sustained service combination from the sustained moments, not the total ones', () => {
    const sustained = [-130, 80, -110], total = [-200, 120, -150];
    const sv: Serviceable = { service: {
      dead: { k: 0, m: 60 }, live: { k: 0, m: 80 }, roof: { k: 0, m: 120 },
      states: { sustained: { k: 0, m: 80 }, total: { k: 0, m: 120 } },
      along: { dead: [-100, 60, -100], live: sustained, roof: total }, names: { dead: 'D', live: 'QP', roof: 'C' },
    } };
    const d = demand(250, 300, sv);
    expect(line(d, 'rcSheets.ec2.v.crackNoService')).toBeUndefined();
    expect(faceSigma(d, 'rcSheets.g.flexTop')).toBeCloseTo(crackedStress(130, AsTop, dTop), 0);
    expect(crackedStress(200, AsTop, dTop) - crackedStress(130, AsTop, dTop)).toBeGreaterThan(10);
    expect(faceSigma(d, 'rcSheets.g.flexBottom')).toBeCloseTo(crackedStress(80), 0);
  });
});
