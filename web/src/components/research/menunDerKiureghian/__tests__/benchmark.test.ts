import { expect, it } from 'vitest';
import { benchmark, components, GAMMAS, projection, responseTerms, RESPONSES, type Run } from '../benchmark';
import { cqc3, criticalAngle, ellipse, percentageRules, projectionPeak, quadratic, responseMatrix, rotatedInput } from '../../spectra/multicomponent';
import replay from '../../../../../../research/benchmarks/menun-der-kiureghian-1998/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/menun-der-kiureghian-1998/reference-results/closed-form.json';

const run = replay as unknown as Run;
const thetas = Array.from({ length: 36 }, (_, k) => k * 5 * Math.PI / 180);
const close = (a: number, b: number, rel: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.abs(b));

it('evaluates Eq. (8) as the independent stdlib reference does, for every response, orientation and ratio', () => {
  for (const response of RESPONSES) {
    const t = responseTerms(run, response);
    const ref = (closedForm.responses as Record<string, { R1sq: number; R2sq: number; R12: number; critical: number; grid: Record<string, number[]> }>)[response];
    close(t.R1sq, ref.R1sq, 1e-10);
    close(t.R2sq, ref.R2sq, 1e-10);
    close(t.R12, ref.R12, 1e-10);
    for (const g of GAMMAS) thetas.forEach((th, k) => close(cqc3(t, th, g), ref.grid[String(g)][k], 1e-10));
    expect(Math.abs(criticalAngle(t) - ref.critical)).toBeLessThan(1e-12);
  }
});

it('matches a rotated input with uncorrelated principal components, and the critical angle maximises it', () => {
  for (const response of RESPONSES) {
    const c = components(run, response);
    const t = responseTerms(run, response);
    for (const th of thetas) close(cqc3(t, th, 0.6), rotatedInput(c, run.omega, benchmark.xi, th, 0.6), 1e-12);
    const best = cqc3(t, criticalAngle(t), 0.6);
    for (const th of thetas) expect(cqc3(t, th, 0.6)).toBeLessThanOrEqual(best * (1 + 1e-12));
    expect(cqc3(t, 0, 0.6)).toBeCloseTo(percentageRules(t, 0.6).srss, 8);
  }
});

it('gives the same response for any orientation when both horizontal components are equally strong', () => {
  const t = responseTerms(run, 'Mz');
  for (const th of thetas) close(cqc3(t, th, 1), cqc3(t, 0, 1), 1e-12);
});

it('bounds the response vector by an ellipse inscribed in the rectangle of individual peaks', () => {
  const vectors = [components(run, 'My'), components(run, 'Mz')];
  for (const th of thetas) {
    const X = responseMatrix(vectors, run.omega, benchmark.xi, th, 0.85);
    const pts = ellipse(X, 360);
    close(Math.max(...pts.map(p => p[0])), Math.sqrt(X[0][0]), 1e-4);
    close(Math.max(...pts.map(p => p[1])), Math.sqrt(X[1][1]), 1e-4);
    for (const a of [0.3, 1.1, 2.0]) {
      const alpha: [number, number] = [Math.cos(a), Math.sin(a)];
      const support = Math.max(...pts.map(p => p[0] * alpha[0] + p[1] * alpha[1]));
      close(support, projectionPeak(X, alpha), 2e-3);
    }
    const matrices = closedForm.envelopeMatrices.pairs['My-Mz'][thetas.indexOf(th)];
    X.flat().forEach((v, i) => close(v, matrices.flat()[i], 1e-10));
  }
  expect(quadratic([1], [1], [1], 0.05)).toBe(1);
});

it('projects the bridge with every member and normalises the mode shape', () => {
  const view = projection(run, 0, 1);
  expect(view.cells.length).toBe(2 * Object.keys(benchmark.solver.elements).length);
  expect(Math.max(...view.values)).toBeCloseTo(1, 12);
});
