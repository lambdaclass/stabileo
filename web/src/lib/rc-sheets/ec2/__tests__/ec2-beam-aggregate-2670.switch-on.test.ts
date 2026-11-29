import { describe, it, expect, afterEach } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import { setBeamAggregate } from '../../bars';
import { DEFAULT_AGGREGATE_MM, type BeamAdopted } from '../../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.025, stirrupDia: 6, diameters: [6, 10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: 0, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const demand: BeamDemand = {
  key: 'beam:1:0', name: 'V1', length: 5, b: 0.3, h: 0.5,
  start: sec(0, 0), span: sec(2.5, 80), end: sec(5, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 50 }, nAtV: 0, tu: { value: 0 }, combos: [],
};
const cage: BeamAdopted = { bottom: [{ count: 3, dia: 16 }], top: [{ count: 2, dia: 12 }], stirrups: { dia: 6, legs: 2, spacing: 0.2 } };
const aggregateStep = () => rulesFor('en1992-1-1').beamRow(demand, ctx, cage, fmt).steps.flatMap((g) => g.steps).find((s) => s.label === 'rcSheets.ec2.s.aggregate')!;

afterEach(() => setBeamAggregate(DEFAULT_AGGREGATE_MM));

describe('EC2 beam report states the aggregate the bar spacing used', () => {
  it.skip('known wrong result: #2670 prints the project aggregate', () => {
    setBeamAggregate(32);
    expect(aggregateStep().formula).toContain('dg = 32 mm');
  });

  it.skip('known wrong result: #2670 prints the default when the project states none', () => {
    expect(aggregateStep().formula).toContain(`dg = ${DEFAULT_AGGREGATE_MM} mm`);
  });
});
