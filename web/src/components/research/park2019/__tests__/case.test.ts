import { describe, expect, it } from 'vitest';
import hand from '../../../../../../research/case-studies/park-2019/reference-results/hand-statics.json';
import validation from '../../../../../../research/case-studies/park-2019/VALIDATION.json';
import published from '../../../../../../research/case-studies/park-2019/reference-results/published_comparison.json';
import { analyse, benchmark, editorModel, geometry, hiddenCell, loading, memberValues, replay, replayAnalysis, replayRun, solve, summarise, wire } from '../case';

const largest = (a: number[]) => Math.max(...a.map(Math.abs));

describe('Citicorp Center, face wind and corner wind (Park, Duthinh, Simiu and Yeo 2019)', () => {
  it('builds the native test’s model: fixed legs and core, a diaphragm per floor, the wind profile at the floors’ centres', () => {
    const input = wire(0, 1);
    expect(Object.keys(input.nodes)).toHaveLength(benchmark.nodes.length);
    expect(Object.keys(input.elements)).toHaveLength(benchmark.elements.length);
    expect(Object.values(input.supports)).toHaveLength(5);
    expect(input.constraints).toHaveLength(benchmark.geometry.levels - benchmark.geometry.baseLevel + 1);
    const moment = input.loads.reduce((s, l) => s + l.data.fy * input.nodes[l.data.nodeId].z, 0);
    expect(moment / 1e6).toBeCloseTo(1, 12);
    expect(input.loads.reduce((s, l) => s + l.data.fy, 0)).toBeCloseTo(hand.baseShear, 6);
    expect(Object.values(input.elements).filter((e) => e.type === 'truss').length).toBe(benchmark.elements.filter((e) => ['chevron', 'transfer', 'core'].includes(e[1] as string)).length);
  });

  it('solves in the browser engine what the native test solved for the replay', async () => {
    for (const [name, deg] of [['north', 0], ['east', 90]] as const) {
      const run = await solve(deg, 1);
      const scale = largest(run.axial);
      run.axial.forEach((n, k) => expect(Math.abs(n - replay[name].axial[k]) / scale).toBeLessThan(1e-5));
      const uScale = largest(run.u);
      run.u.forEach((u, k) => expect(Math.abs(u - replay[name].u[k]) / uScale).toBeLessThan(1e-5));
    }
  });

  it('turns the same moment from face to corner: legs to cos 45°, chevrons up by a third, as the native observations say', async () => {
    const a = await analyse({ load: 'same', deg: 45 });
    const face = a.sweep[0].summary;
    const corner = a.sweep[a.sweep.length - 1].summary;
    expect(corner.leg.force / face.leg.force).toBeCloseTo(Math.SQRT1_2, 9);
    expect(corner.chevron.force / face.chevron.force).toBeCloseTo(validation.observations.sameMoment.chevronCornerOverFace, 3);
    expect(a.corner.leg.force / a.face.leg.force).toBeCloseTo(published.checks[0].computed, 8);
    expect(summarise(a.shown).chevron.force).toBeCloseTo(corner.chevron.force, 6);
  });

  it('replays any direction as the sum of the north and east runs, and matches the live sweep', async () => {
    const r = replayAnalysis({ load: 'measured', deg: 45 });
    expect(r.corner.leg.force / r.face.leg.force).toBeCloseTo(published.checks[0].computed, 4);
    const { forceDeg, moment } = loading({ load: 'measured', deg: 45 });
    expect(forceDeg).toBe(benchmark.wind.measured.corner.forceDeg);
    expect(summarise(replayRun(forceDeg, moment)).leg.label).toBe('E');
    expect(loading({ load: 'measured', deg: 10 }).forceDeg).toBe(benchmark.wind.measured.face.forceDeg);
  });

  it('colours only the chosen members and hides floor beams away from the braced floors', () => {
    const run = replayRun(45, benchmark.wind.sameMomentGNm);
    const bracing = memberValues(run, 'bracing');
    benchmark.elements.forEach((e, k) => { if (!['chevron', 'transfer'].includes(e[1] as string)) expect(bracing[k]).toBe(0); });
    expect(largest(bracing)).toBeGreaterThan(20);
    expect(geometry.cells.length).toBe(2 * benchmark.elements.length);
    const beams = benchmark.elements.filter((e) => e[1] === 'beam').length;
    const hidden = benchmark.elements.filter((_, k) => hiddenCell(k)).length;
    expect(hidden).toBe(beams - 16 * (2 * benchmark.geometry.stacks + 1));
  });

  it('exports the tower to Professional with its diaphragms and one wind case', () => {
    const m = editorModel({ load: 'same', deg: 30 }, { model: 'm', load: 'Wind', material: 'Steel', sections: {} });
    expect(m.m).toBe('pro');
    expect(m.sw.analyses).toEqual([]);
    expect(m.e).toHaveLength(benchmark.elements.length);
    expect(m.cn).toHaveLength(49);
    expect(m.l.every((l) => l.data.caseId === 1)).toBe(true);
    expect(m.s.every((s) => s[2] === 'fixed3d')).toBe(true);
  });
});
