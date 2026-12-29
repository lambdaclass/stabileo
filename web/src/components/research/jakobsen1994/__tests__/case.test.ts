import { describe, expect, it } from 'vitest';
import published from '../../../../../../research/case-studies/jakobsen-1994/reference-results/published_comparison.json';
import { benchmark, editorModel, gridRow, hand, holds, mesh, MESHES, pressureAt, pressureForces, REPLAY_MESHES, replay, replayRun, SECTION, SKEWS, solve, wire } from '../case';

describe('Sleipner A tricell wall (NAFEMS NBC06 model, Jakobsen and Rosendahl 1994)', () => {
  it('refines and skews the basic mesh as the native test does', () => {
    for (const n of MESHES) {
      const m = mesh(n, 0);
      expect(m.triangles.length / 3).toBe(10 * n * n);
      expect(new Set(m.triangles).size).toBe(m.xy.length / 2);
    }
    for (const f of replay.replay) expect(f.tau).toHaveLength(10 * f.n * f.n);
    for (const n of MESHES) for (const skew of SKEWS) {
      const uses = new Map<string, number>();
      for (const { q } of mesh(n, skew).subs) q.forEach((v, k) => { const w = q[(k + 1) % 4]; const key = `${Math.min(v, w)}:${Math.max(v, w)}`; uses.set(key, (uses.get(key) ?? 0) + 1); });
      expect([...uses.values()].filter((c) => c === 1)).toHaveLength(10 * n);
    }
    const skewed = mesh(1, 30);
    const bottom = Array.from({ length: skewed.xy.length / 2 }, (_, k) => skewed.xy[2 * k]).filter((_, k) => skewed.xy[2 * k + 1] === SECTION.bottom);
    expect(bottom).toContainEqual(SECTION.x + SECTION.thickness * Math.tan(Math.PI / 6));
  });

  it('loads the two tricell faces and holds the three symmetry lines', () => {
    const m = mesh(4, -15);
    const f = pressureForces(m, 1).reduce((s, v) => [s[0] + v[0], s[1] + v[1]], [0, 0]);
    const chamfer = Math.hypot(0.13783, 0.23871);
    expect(f[0]).toBeCloseTo(-chamfer * Math.cos(Math.PI / 6), 4);
    expect(f[1]).toBeCloseTo(-SECTION.halfSpan - chamfer * Math.sin(Math.PI / 6), 4);
    const kinds = holds(m).map((h) => h.kind);
    expect(kinds.filter((k) => k === 'fixed')).toHaveLength(1);
    expect(kinds.filter((k) => k === 'mid')).toHaveLength(5);
    expect(kinds.filter((k) => k === 'normal')).toHaveLength(wire(m).constraints.length);
    expect(wire(m).constraints).toHaveLength(4 * 3 + 4);
  });

  it('solves in the browser engine what the native test solved', async () => {
    for (const [n, skew] of [[1, 0], [4, -30], [8, 30], [16, 0]] as const) {
      const { run } = await solve(n, skew);
      const native = gridRow(skew).find((r) => r.n === n)!;
      expect(Math.abs(run.first - native.first)).toBeLessThan(2e-6);
      expect(Math.abs(run.firstX - native.firstX)).toBeLessThan(2e-6);
      expect(Math.abs(run.axial - native.axial)).toBeLessThan(2e-6);
      expect(Math.abs(run.moment - native.moment)).toBeLessThan(2e-6);
      expect(Math.abs(run.eta! - native.eta!)).toBeLessThan(2e-6);
      if (skew === 0 && REPLAY_MESHES.includes(n)) {
        const frame = replayRun(n);
        run.tau.forEach((v, k) => expect(Math.abs(v - frame.tau[k])).toBeLessThan(1e-4));
        run.local.forEach((v, k) => expect(Math.abs((v ?? 0) - (frame.local[k] ?? 0))).toBeLessThan(0.06));
      }
    }
  });

  it('reads half the wall-end shear on the basic mesh and the published values from the native grid', () => {
    const basic = gridRow(0)[0];
    expect(basic.first / hand.wallEndShear).toBeCloseTo(0.5, 4);
    const fine = gridRow(0).at(-1)!;
    expect(fine.axial).toBeCloseTo(published.checks.find((c) => c.id === 'axial-32')!.computed, 6);
    expect(fine.moment).toBeCloseTo(published.checks.find((c) => c.id === 'moment-32')!.computed, 6);
    expect(SKEWS).toEqual(replay.grid.map((g) => g.skewDeg));
    expect(pressureAt(benchmark.water.failureHeadM)).toBeCloseTo(hand.headPressureKPa['65'], 6);
  });

  it('exports the mesh to Professional with its constraints and the pressure of the head', () => {
    const m = editorModel({ n: 2, skew: 10, head: 65 }, { model: 'm', load: 'Water', material: 'Concrete' });
    expect(m.m).toBe('pro');
    expect(m.sw.analyses).toEqual([]);
    expect(m.pl).toHaveLength(40);
    expect(m.cn).toHaveLength(2 * 3 + 2);
    expect(m.l.every((l) => l.data.caseId === 1)).toBe(true);
    const fy = m.l.reduce((s, l) => s + l.data.fy, 0);
    expect(fy).toBeCloseTo(-pressureAt(65) * (SECTION.halfSpan + benchmark.points['3'][0] - benchmark.points['7'][0]), 6);
  });
});
