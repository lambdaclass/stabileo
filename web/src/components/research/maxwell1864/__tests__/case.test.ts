import { describe, expect, it } from 'vitest';
import counts from '../../../../../../research/benchmarks/maxwell-1864/reference-results/counts.json';
import { benchmark, count, editorModel, equilibrium, frameOf, FRAMES } from '../case';

const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

describe('Maxwell 1864 case', () => {
  it('counts every frame as the exact rational ranks of the reference script do', () => {
    for (const id of FRAMES) {
      const c = count(frameOf(id));
      const exact = counts[id];
      expect({ joints: c.joints, bars: c.bars, dof: c.dof, rank: c.rank, s: c.s, m: c.m }).toEqual(exact);
      expect(c.dof - c.bars).toBe(c.m - c.s);
    }
  });

  it('returns a self-stress the equilibrium matrix annihilates and a mechanism that stretches no bar', () => {
    const crossed = frameOf('crossed');
    const { selfStress } = count(crossed);
    for (const row of equilibrium(crossed)) expect(Math.abs(dot(row, selfStress!))).toBeLessThan(1e-12);
    const square = frameOf('square');
    const { mechanism } = count(square);
    const peak = Math.max(...mechanism!.map(Math.abs));
    expect(peak).toBeGreaterThan(0);
    for (const [i, j] of square.bars) {
      const [dx, dy] = [square.nodes[j][0] - square.nodes[i][0], square.nodes[j][1] - square.nodes[i][1]];
      const stretch = (mechanism![2 * j] - mechanism![2 * i]) * dx + (mechanism![2 * j + 1] - mechanism![2 * i + 1]) * dy;
      expect(Math.abs(stretch) / peak).toBeLessThan(1e-12);
    }
  });

  it('turns a determinate frame into a mechanism when a bar is removed', () => {
    const before = count(frameOf('braced'));
    const after = count(frameOf('braced', [4]));
    expect([before.s, before.m]).toEqual([0, 0]);
    expect([after.s, after.m]).toEqual([0, 1]);
  });

  it('opens in the editor as a loaded 2D truss without the removed bars', () => {
    const m = editorModel(frameOf('pratt', [0]), 'Frame', 'Load');
    expect(m.m).toBe('2d');
    expect(m.dp).toBe('xy');
    expect(m.e).toHaveLength(benchmark.frames.pratt.bars.length - 1);
    expect(m.e.every((e) => e[1] === 1)).toBe(true);
    expect(m.l[0].data.fy).toBe(-100);
  });
});
