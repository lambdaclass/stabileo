import { expect, it } from 'vitest';
import { eq22, eq23, eq24, eq25, faultH, GAMMAS, NUS, RESPONSES, responseTerms, srssTerms, type Run } from '../benchmark';
import { cqc3, criticalAngle } from '../../spectra/multicomponent';
import replay from '../../../../../../research/benchmarks/menun-der-kiureghian-1998/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/smeby-der-kiureghian-1985/reference-results/closed-form.json';

const run = replay as unknown as Run;
type Entry = { curve: number[]; zero: number; atCritical: number; wilsonButton: number; atWilsonButton: number; uniform: number; fault: number[]; srssError: number };
const ref = closedForm as unknown as { responses: Record<string, { critical: number; byGamma: Record<string, Entry> }> };
const close = (a: number, b: number, tol = 1e-9) => expect(Math.abs(a - b) / Math.max(Math.abs(b), 1e-12)).toBeLessThan(tol);

it('matches the stdlib reference for every response, γ and fault orientation', () => {
  for (const response of RESPONSES) {
    const t = responseTerms(run, response);
    const r = ref.responses[response];
    close(eq23(t), r.critical);
    for (const gamma of GAMMAS) {
      const e = r.byGamma[String(gamma)];
      e.curve.forEach((v, k) => close(eq22(t, (2 * k * Math.PI) / 180, gamma), v));
      close(eq22(t, eq23(t), gamma), e.atCritical);
      close(eq24(t, gamma), e.wilsonButton);
      close(eq22(t, eq24(t, gamma), gamma), e.atWilsonButton);
      close(eq25(t, gamma, 0.5, 0), e.uniform);
      NUS.forEach((nu, k) => close(eq25(t, gamma, ...faultH((nu * Math.PI) / 180)), e.fault[k]));
      close(eq22(srssTerms(run, response), 0, gamma) / eq22(t, 0, gamma) - 1, e.srssError, 1e-7);
    }
  }
});

it('is CQC3 of the 1998 page with the angle measured the other way', () => {
  for (const response of RESPONSES) {
    const t = responseTerms(run, response);
    for (const gamma of GAMMAS) for (let k = 0; k < 18; k++) close(eq22(t, (k * Math.PI) / 18, gamma), cqc3(t, (-k * Math.PI) / 18, gamma), 1e-12);
    close(eq22(t, eq23(t), 0), cqc3(t, criticalAngle(t), 0), 1e-12);
  }
});

it('keeps the critical angle for every γ, while Eq. (24) moves with γ and loses response', () => {
  const t = responseTerms(run, 'N');
  for (const gamma of [0.25, 0.5, 0.87]) {
    const grid = Math.max(...Array.from({ length: 3600 }, (_, k) => eq22(t, (k * Math.PI) / 3600, gamma)));
    expect(eq22(t, eq23(t), gamma)).toBeGreaterThanOrEqual(grid * (1 - 1e-9));
    expect(eq22(t, eq24(t, gamma), gamma)).toBeLessThan(eq22(t, eq23(t), gamma));
  }
  expect(faultH(0)[0]).toBeCloseTo(1 - 0.2 * (Math.atan(3.5) + Math.atan(1.5)), 12);
  expect(eq25(t, 1, 0.3, 0.2)).toBeCloseTo(eq22(t, 0.7, 1), 9);
});

it('gives a finite critical angle for a response that is the same along every axis', () => {
  const t = { R1sq: 4, R2sq: 4, R12: 0 };
  for (const gamma of [0.25, 0.5, 0.87, 1]) {
    expect(Number.isFinite(eq23(t))).toBe(true);
    expect(Number.isFinite(eq24(t, gamma))).toBe(true);
    expect(eq22(t, eq24(t, gamma), gamma)).toBeCloseTo(eq22(t, 0, gamma), 12);
  }
});
