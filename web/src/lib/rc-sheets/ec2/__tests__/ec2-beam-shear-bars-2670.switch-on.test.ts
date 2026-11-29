import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { BarGroup, BeamAdopted } from '../../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.025, stirrupDia: 6, diameters: [6, 10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const demand: BeamDemand = {
  key: 'beam:1:0', name: 'V1', length: 5, b: 0.6, h: 0.45,
  start: sec(0, 0, 0), span: sec(2.5, 120, 0), end: sec(5, 0, 0),
  negAny: { value: 0 }, nNegAny: 0, vu: { value: 60 }, nAtV: 0, tu: { value: 0 }, combos: [],
};
const top: BarGroup[] = [{ count: 2, dia: 12 }];
const cage = (bottom: BarGroup[], at?: BeamAdopted['at']): BeamAdopted => ({ bottom, top, stirrups: { dia: 6, legs: 2, spacing: 0.3 }, ...(at ? { at } : {}) });
const capacity = (a: BeamAdopted) => rulesFor('en1992-1-1').beamRow(demand, ctx, a, fmt).verifications.find((v) => v.label === 'rcSheets.v.shear')!.capacity;

describe('EC2 beam shear reads the bars at each section', () => {
  it.skip('known wrong result: #2670 takes VRd,c from the section with the least tension steel when a section is curtailed', () => {
    const curtailed = cage([{ count: 8, dia: 20 }], { start: { top, bottom: [{ count: 4, dia: 20 }] } });
    expect(capacity(curtailed)).toBe(capacity(cage([{ count: 4, dia: 20 }])));
    expect(capacity(curtailed)).not.toBe(capacity(cage([{ count: 8, dia: 20 }])));
  });
});
