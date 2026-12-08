import { expect, it } from 'vitest';
import { analyse, benchmark, COUNTS, pfa, profile, projection, stationNode, type Modal } from '../benchmark';
import replay from '../../../../../../research/benchmarks/pozzi-der-kiureghian-2015/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/pozzi-der-kiureghian-2015/reference-results/closed-form.json';

const modal = replay.modal as unknown as Modal;
const analysis = analyse(modal);
const close = (a: number, b: number, rel: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.max(Math.abs(b), 1e-12));

it('builds the same compatible PSD, correlations and peak floor accelerations as the stdlib reference', () => {
  analysis.corr.rhoG.forEach((v, i) => close(v, closedForm.rhoG[i], 1e-9));
  analysis.corr.rho.forEach((row, i) => row.forEach((v, j) => expect(Math.abs(v - closedForm.rho[i][j])).toBeLessThan(1e-9)));
  for (const [fraction, station] of Object.entries(closedForm.stations)) {
    expect(stationNode(Number(fraction))).toBe(station.node);
    for (const rule of ['cqcRigid', 'cqc', 'srssRigid', 'srss'] as const) COUNTS.forEach((n, k) => close(pfa(analysis, station.node, n, rule), station[rule][k], 1e-9));
  }
});

it('gives the ground acceleration at the base with the rigid contribution and zero without it, whatever the number of modes', () => {
  for (const n of COUNTS) {
    expect(pfa(analysis, 1, n, 'cqcRigid')).toBeCloseTo(benchmark.spectrum.pga, 12);
    expect(pfa(analysis, 1, n, 'cqc')).toBe(0);
  }
});

it('converges with three modes when the rigid contribution is kept, and not without it near the base', () => {
  const low = stationNode(0.05);
  const three = pfa(analysis, low, 3, 'cqcRigid');
  expect(Math.abs(three - pfa(analysis, low, 50, 'cqcRigid')) / three).toBeLessThan(0.01);
  expect(pfa(analysis, low, 3, 'cqc')).toBeLessThan(0.1 * three);
  expect(pfa(analysis, low, 50, 'srssRigid')).toBeLessThan(0.5 * pfa(analysis, low, 1, 'srssRigid'));
  expect(analysis.corr.rhoG[49]).toBeGreaterThan(0.999);
});

it('draws a profile and a viewer projection of every element', () => {
  expect(profile(analysis, 3, 'cqcRigid').length).toBe(41);
  expect(projection(modal, analysis, 0, 3, 'cqcRigid', 1).cells.length).toBe(2 * Object.keys(benchmark.solver.elements).length);
});
