import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { FREQUENCIES, projection, publishedRows, RATIOS, spectrum, tunedPair } from '../benchmark';
import replay from '../../../../../../research/benchmarks/igusa-der-kiureghian-1985/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/igusa-der-kiureghian-1985/reference-results/closed-form.json';

const modal = replay.modal as unknown as Parameters<typeof publishedRows>[0];
const COMPARISON = new URL('../../../../../../research/benchmarks/igusa-der-kiureghian-1985/reference-results/published_comparison.json', import.meta.url);

it('computes the floor spectra and the tuned pairs as the stdlib reference does', () => {
  FREQUENCIES.forEach((f, i) => expect(Math.abs(f - closedForm.frequenciesHz[i])).toBeLessThan(1e-12));
  for (const input of ['wideBand', 'narrowBand'] as const) for (const ratio of RATIOS) {
    const ours = spectrum(ratio, input);
    (closedForm.spectra[input] as Record<string, number[]>)[String(ratio)].forEach((v, i) => expect(Math.abs(ours[i] - v) / v).toBeLessThan(1e-9));
  }
  for (const [ratio, ref] of Object.entries(closedForm.pairs)) {
    const ours = tunedPair(Number(ratio));
    ref.exact.forEach(([w, z], i) => { expect(Math.abs(ours.exact[i].omega - w) / w).toBeLessThan(1e-10); expect(Math.abs(ours.exact[i].zeta - z)).toBeLessThan(1e-10); });
  }
});

it('reduces the tuned peak as the oscillator mass grows, and the light oscillator agrees with the cascaded spectrum', () => {
  const peaks = RATIOS.map(r => Math.max(...spectrum(r, 'wideBand')));
  for (let i = 1; i < peaks.length; i++) expect(peaks[i]).toBeLessThan(peaks[i - 1]);
  const light = spectrum(1e-7, 'wideBand', [1.2, 7]);
  const cascaded = spectrum(0, 'wideBand', [1.2, 7]);
  light.forEach((v, i) => expect(Math.abs(v - cascaded[i]) / cascaded[i]).toBeLessThan(1e-3));
});

it('reproduces the exact tuned pair with the perturbation formulas for a light, slightly detuned oscillator', () => {
  for (const detuning of [0.97, 0.99, 1.01, 1.03]) {
    const { perturbation, exact } = tunedPair(0.0002, detuning);
    perturbation.forEach((p, i) => {
      expect(Math.abs(p.omega - exact[i].omega) / exact[i].omega).toBeLessThan(1e-3);
      expect(Math.abs(p.zeta - exact[i].zeta)).toBeLessThan(2e-3);
    });
  }
});

it('keeps the committed Table III comparison equal to what the replay gives', () => {
  const rows = publishedRows(modal);
  if (process.env.IGUSA1985_WRITE_COMPARISON === '1' || !existsSync(COMPARISON)) writeFileSync(COMPARISON, JSON.stringify({ checks: rows }, null, 1) + '\n');
  const committed = JSON.parse(readFileSync(COMPARISON, 'utf8')).checks as typeof rows;
  expect(committed.map(r => r.id)).toEqual(rows.map(r => r.id));
  committed.forEach((r, i) => { expect(Math.abs(r.computed - rows[i].computed)).toBeLessThan(1e-9); expect(r.passed).toBe(rows[i].passed); });
  expect(projection(modal, 0, 1).cells.length % 2).toBe(0);
});
