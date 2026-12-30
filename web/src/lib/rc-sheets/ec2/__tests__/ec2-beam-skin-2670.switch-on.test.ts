import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';
import { EC2_SET, GAMMA_G, matOf } from '../basis';
import { skinBars } from '../beam-checks';
import { meshArea } from '../../bars';

const fmt = makeFmt('.');
const sec = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const demand = (b: number, h: number): BeamDemand => ({
  key: 'beam:1:0', name: 'V1', length: 8, b, h,
  start: sec(0, 0), span: sec(4, 400), end: sec(8, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 200 }, nAtV: 0, tu: { value: 0 }, combos: [],
});
const cage: BeamAdopted = { bottom: [{ count: 6, dia: 20 }], top: [{ count: 2, dia: 12 }], stirrups: { dia: 8, legs: 2, spacing: 0.2 } };
const ctx = (diameters: number[]) => ({ mat: { fc: 30, fy: 500 }, cover: 0.03, stirrupDia: 8, diameters, torsion: 'equilibrium' as const });
const skinLine = (b: number, h: number, diameters: number[], adopted: BeamAdopted | undefined = cage) => rulesFor('en1992-1-1').beamRow(demand(b, h), ctx(diameters), adopted, fmt).verifications.find((v) => v.label === 'rcSheets.ec2.v.skin');
const proposed = (b: number, h: number, diameters: number[]) => rulesFor('en1992-1-1').beamRow(demand(b, h), ctx(diameters), undefined, fmt);
const m = matOf(30, 500, EC2_SET.p);

describe('EC2 skin reinforcement is checked against its area and spacing', () => {
  it('fails a mesh that cannot give the area per face', () => {
    const skin = skinBars(1.2, 2, m.fyd / GAMMA_G, m, [6])!;
    expect(meshArea(skin.mesh)).toBeLessThan(skin.area / 2 / (2 / 2));
    expect(skinLine(1.2, 2, [6])?.ok).toBe(false);
  });

  it('passes the bars proposed on the sides, and fails a cage without them', () => {
    const skin = skinBars(0.3, 1.1, m.fyd / GAMMA_G, m, [6, 8, 10, 12, 16])!;
    expect(meshArea(skin.mesh)).toBeGreaterThanOrEqual(skin.area / 2 / (1.1 / 2));
    expect(skin.mesh.spacing).toBeLessThanOrEqual(skin.sMax);
    expect(skinLine(0.3, 1.1, [6, 8, 10, 12, 16])?.ok).toBe(false);
    expect(proposed(0.3, 1.1, [6, 8, 10, 12, 16]).verifications.find((v) => v.label === 'rcSheets.ec2.v.skin')?.ok).toBe(true);
  });

  it('asks for none below 1 m', () => {
    expect(skinLine(0.3, 0.95, [6, 8, 10, 12, 16])).toBeUndefined();
  });
});
