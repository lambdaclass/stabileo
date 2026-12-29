import { describe, expect, it } from 'vitest';
import hand from '../../../../../../research/case-studies/marshall-1982/reference-results/hand-statics.json';
import {
  analyse, benchmark, capacity, codeUltimate, CONNECTIONS, editorModel, elementsOf, geometry, governing, KIP, largestFourth, mix,
  peopleAtCapacity, replay, replayAnalysis, solve, wire,
} from '../case';

const close = (a: number[], b: number[], tol: number) => a.forEach((v, i) => expect(Math.abs(v - b[i])).toBeLessThan(tol));

describe('Hyatt Regency walkways (Marshall et al. 1982)', () => {
  it('builds the native test’s frame: one lower rod set per detail, hinges only when pinned', () => {
    const built = wire('asBuilt', 'pinned', mix({ scenario: 'night', people: 0 }));
    const elements = Object.values(built.elements);
    expect(elements).toHaveLength(benchmark.elements.length - 6);
    expect(elements.filter((e) => e.type === 'truss')).toHaveLength(28);
    expect(elements.filter((e) => e.releaseMyStart)).toHaveLength(benchmark.joints.start.length);
    expect(Object.values(wire('original', 'continuous', [['deadMeasured', 1]]).elements).some((e) => e.releaseMyStart || e.releaseMyEnd)).toBe(false);
    expect(elementsOf('original').some((e) => e[1] === 'lowerRodAsBuilt')).toBe(false);
    const applied = built.loads.reduce((s, l) => s - l.data.fz, 0);
    expect(applied).toBeCloseTo(hand.deadMeasured.total + hand.liveNight.total, 9);
  });

  it('solves in the browser engine what the native test solved, for both details', async () => {
    for (const d of ['asBuilt', 'original'] as const) {
      for (const name of ['deadMeasured', 'liveNight'] as const) {
        const run = await solve(d, 'pinned', [[name, 1]]);
        close(run.connections, replay[d][name].connections, 1e-5);
        close(run.forces, replay[d][name].forces, 1e-5);
        close(run.uz, replay[d][name].uz, 1e-6);
      }
    }
  });

  it('agrees with the hand statics: as built the fourth floor connection carries both walkways', async () => {
    const r = await analyse({ joints: 'pinned', scenario: 'design', people: 0 });
    for (const d of ['asBuilt', 'original'] as const) {
      const expected = CONNECTIONS.map((id) => (hand.deadNominal[d] as Record<string, number>)[id] + (hand.liveDesign[d] as Record<string, number>)[id]);
      close(r[d].shown.connections, expected, 1e-3 * Math.max(...expected));
    }
    expect(largestFourth(r.asBuilt.shown.connections).force / KIP).toBeCloseTo(40.675, 2);
    expect(largestFourth(r.original.shown.connections).force / KIP).toBeCloseTo(20.375, 2);
    expect(codeUltimate(r.asBuilt.design) / KIP).toBeCloseTo(1.67 * 40.675, 1);
  });

  it('reads the report’s capacities: double rod as built, 2.0 kips more for a single rod, 20.5 kips on the second floor', () => {
    expect(capacity('asBuilt', '9UE') / KIP).toBeCloseTo(18.2, 9);
    expect(capacity('original', '9UE') / KIP).toBeCloseTo(20.2, 9);
    expect(capacity('asBuilt', '8LE') / KIP).toBeCloseTo(20.5, 9);
  });

  it('finds the night of the collapse past the measured capacity as built and well inside it with continuous rods', () => {
    const night = replayAnalysis();
    const asBuilt = governing('asBuilt', night.asBuilt.shown.connections);
    const original = governing('original', night.original.shown.connections);
    expect(asBuilt.ratio).toBeGreaterThan(1);
    expect(original.ratio).toBeLessThan(0.6);
    const few = peopleAtCapacity('asBuilt', night.asBuilt.dead, night.asBuilt.crowd);
    const many = peopleAtCapacity('original', night.original.dead, night.original.crowd);
    expect(few.people).toBeLessThan(benchmark.report.people);
    expect(many.people).toBeGreaterThan(900);
    expect(few.id).toBe('9UE');
  });

  it('names the most overloaded connection when the dead load alone already exceeds two capacities', () => {
    const crowd = CONNECTIONS.map(() => 1);
    const dead = CONNECTIONS.map((id, i) => capacity('asBuilt', id) - (i === 1 ? -5 : i === 4 ? -2 : 50));
    expect(peopleAtCapacity('asBuilt', dead, crowd)).toEqual({ people: 0, id: CONNECTIONS[1] });
    expect(peopleAtCapacity('asBuilt', dead, CONNECTIONS.map(() => 0)).people).toBe(Infinity);
  });

  it('draws every element of the detail with its node depth, and the replay starts from the dead load', () => {
    const g = geometry('asBuilt');
    expect(g.cells.length / 2).toBe(elementsOf('asBuilt').length);
    expect(g.depth).toHaveLength(benchmark.nodes.length);
    const empty = replayAnalysis(0);
    close(empty.asBuilt.shown.connections, replay.asBuilt.deadMeasured.connections, 1e-12);
  });

  it('opens in the editor as the walkways with their two load cases', () => {
    const m = editorModel('asBuilt', { joints: 'pinned', scenario: 'crowd', people: 200 }, { model: 'W', dead: 'D', live: 'L', sections: {} });
    expect(m.m).toBe('3d');
    expect(m.n).toHaveLength(benchmark.nodes.length);
    expect(m.e).toHaveLength(elementsOf('asBuilt').length);
    expect(m.e.filter((e) => e[1] === 1)).toHaveLength(28);
    expect(m.e.filter((e) => e.length === 7)).toHaveLength(benchmark.joints.start.length + benchmark.joints.end.length);
    const loads = m.l as { data: { caseId: number; fz: number } }[];
    const live = loads.filter((l) => l.data.caseId === 2).reduce((sum, l) => sum - l.data.fz, 0);
    expect(live).toBeCloseTo(2 * hand.crowd100.total, 6);
  });
});
