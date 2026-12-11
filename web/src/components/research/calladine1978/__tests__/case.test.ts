import { describe, expect, it } from 'vitest';
import closed from '../../../../../../research/benchmarks/calladine-1978/reference-results/closed-form.json';
import validation from '../../../../../../research/benchmarks/calladine-1978/VALIDATION.json';
import { closedFormSelfStress, count, editorModel, equilibrium, EQUILIBRIUM, precomputed, prism } from '../case';

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

describe('Calladine 1978 case', () => {
  it('meets Maxwell’s count at every twist and loses one rank only at 150 degrees, as the native test found', () => {
    for (const twist of [120, 140, 149, 149.5, EQUILIBRIUM, 150.5, 151, 160, 180]) {
      const c = count(prism(twist));
      expect(c.dof - c.bars).toBe(c.m - c.s);
      expect([c.s, c.m]).toEqual(twist === EQUILIBRIUM ? [1, 1] : [0, 0]);
    }
    for (const row of validation.observations.counts) expect(count(prism(row.twist)).rank).toBe(row.rank);
  });

  it('finds the closed-form self-stress of the reference script, which the equilibrium matrix annihilates', () => {
    const { selfStress } = count(prism(EQUILIBRIUM));
    selfStress!.forEach((v, k) => expect(v).toBeCloseTo(closed.selfStress[k], 10));
    closedFormSelfStress().forEach((v, k) => expect(v).toBeCloseTo(closed.selfStress[k], 14));
    for (const row of equilibrium(prism(EQUILIBRIUM))) expect(Math.abs(dot(row, selfStress!))).toBeLessThan(1e-12);
  });

  it('returns a mechanism that stretches no bar', () => {
    const p = prism(EQUILIBRIUM);
    const q = count(p).mechanism!;
    const peak = Math.max(...q.map(Math.abs));
    for (const [i, j] of p.bars) {
      const d = [0, 1, 2].map((c) => p.nodes[j][c] - p.nodes[i][c]);
      const stretch = d.reduce((s, dc, c) => s + dc * (q[3 * j + c] - q[3 * i + c]), 0);
      expect(Math.abs(stretch) / peak).toBeLessThan(1e-12);
    }
  });

  it('ships the twist sweep with a displacement growing towards 150 degrees from both sides', () => {
    const sweep = precomputed.sweep;
    const below = sweep.filter((s) => s.twist < EQUILIBRIUM);
    const above = sweep.filter((s) => s.twist > EQUILIBRIUM);
    for (let i = 1; i < below.length; i++) expect(below[i].displacement).toBeGreaterThan(below[i - 1].displacement);
    for (let i = 1; i < above.length; i++) expect(above[i].displacement).toBeLessThan(above[i - 1].displacement);
  });

  it('opens in the 3D editor as a loaded truss pinned along the bottom triangle', () => {
    const m = editorModel(prism(140), 'Prism', 'Torque');
    expect(m.m).toBe('3d');
    expect(m.e).toHaveLength(12);
    expect(m.e.every((e) => e[1] === 1)).toBe(true);
    expect(m.s.map((s) => s[2])).toEqual(['pinned', 'pinned', 'pinned']);
    expect(m.l).toHaveLength(3);
    const moment = m.l.reduce((s, l, k) => {
      const [x, y] = prism(140).nodes[3 + k];
      return s + x * l.data.fy - y * l.data.fx;
    }, 0);
    expect(moment).toBeCloseTo(3, 12);
  });
});
