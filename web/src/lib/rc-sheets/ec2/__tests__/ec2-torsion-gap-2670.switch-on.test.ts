import { describe, it, expect } from 'vitest';
import { rulesFor } from '../../codes';
import type { BeamDemand, SectionEnv } from '../../beam-row';
import { makeFmt } from '../../format';
import type { BeamAdopted } from '../../types';

const fmt = makeFmt('.');
const ctx = { mat: { fc: 30, fy: 500 }, cover: 0.025, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const sec = (x: number, pos: number, neg: number): SectionEnv => ({ x, pos: { value: pos, source: { combo: 'U', x } }, neg: { value: neg, source: { combo: 'U', x } }, nPos: 0, nNeg: 0 });
const demand: BeamDemand = {
  key: 'beam:1:0', name: 'V1', length: 4, b: 0.2, h: 0.45,
  start: sec(0, 0, 20), span: sec(2, 15, 0), end: sec(4, 0, 20),
  negAny: { value: 20 }, nNegAny: 0, vu: { value: 30 }, nAtV: 0, tu: { value: 6 }, combos: [],
};
const cage = (count: number): BeamAdopted => ({ bottom: [{ count: 2, dia: 12 }], top: [{ count: 2, dia: 12 }], stirrups: { dia: 8, legs: 2, spacing: 0.1 }, torsionLong: { count, dia: 12 } });
const row = rulesFor('en1992-1-1').beamRow;
const line = (count: number) => row(demand, ctx, cage(count), fmt).verifications.find((v) => v.label === 'rcSheets.v.alSpacing');

describe('EC2 torsion bars are spaced by their largest gap on the hoop (9.2.3(4))', () => {
  const width = 0.2 - 2 * 0.025 - 0.008, height = 0.45 - 2 * 0.025 - 0.008;

  it.skip('known wrong result: #2670 fails four corner bars whose sides leave a gap over 350 mm, though their average is under it', () => {
    expect(2 * (width + height) / 4).toBeLessThan(0.35);
    expect(height).toBeGreaterThan(0.35);
    const l = line(4)!;
    expect(l.ok).toBe(false);
    expect(l.demand).toBe(`${fmt(height * 100, 1)} cm`);
  });

  it.skip('known wrong result: #2670 passes six bars, one more on each long side, with the gap that leaves', () => {
    const l = line(6)!;
    expect(l.ok).toBe(true);
    expect(l.demand).toBe(`${fmt(Math.max(width, height / 2) * 100, 1)} cm`);
  });
});
