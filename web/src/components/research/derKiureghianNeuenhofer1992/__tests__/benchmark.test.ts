import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { analyse, benchmark, BEAMS, CASES, input, printedUnit, publishedRows, type BeamName, type CaseId, type Structure } from '../benchmark';
import { correlations, peaks, type Correlations } from '../../spectra/msrs';
import replay from '../../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/reference-results/closed-form.json';

const COMPARISON = new URL('../../../../../../research/benchmarks/der-kiureghian-neuenhofer-1992/reference-results/published_comparison.json', import.meta.url);
const structures = Object.fromEntries(BEAMS.map(b => [b, replay[b] as Structure])) as Record<BeamName, Structure>;
const flat = (x: unknown): number[] => Array.isArray(x) ? x.flatMap(flat) : [x as number];
const analyses = Object.fromEntries(BEAMS.map(beam => [beam, Object.fromEntries(CASES.map(id =>
  [id, correlations(structures[beam].omega, (benchmark.input.cases as Record<string, object>)[id], input)]))])) as Record<BeamName, Record<CaseId, Correlations>>;

it('replays production frequencies, Table III and Table IV that match the stdlib finite-element reference', () => {
  for (const beam of BEAMS) for (const key of ['omega', 'a', 'b'] as const) {
    const ours = flat(structures[beam][key]);
    const theirs = flat(benchmark.reference[beam][key]);
    const scale = benchmark.reference[beam].scale;
    ours.forEach((v, i) => expect(Math.abs(v - theirs[i])).toBeLessThanOrEqual(1e-8 * Math.max(Math.abs(theirs[i]), 1e-3 * scale)));
  }
});

it('computes every correlation coefficient and peak as the independent Python reference does', () => {
  for (const beam of BEAMS) for (const id of CASES) {
    const ref = (closedForm as unknown as Record<BeamName, Record<CaseId, Correlations & { peaks: { total: number; ss: number; sd: number; dd: number }[] }>>)[beam][id];
    for (const key of ['uu', 'us', 'ss'] as const) {
      const ours = flat(analyses[beam][id][key]);
      flat(ref[key]).forEach((v, i) => expect(Math.abs(ours[i] - v), `${beam} ${id} ${key} ${i}`).toBeLessThan(1e-7));
    }
    const s = structures[beam];
    peaks(s.a, s.b, s.omega, analyses[beam][id], input, 1).forEach((p, q) => {
      expect(Math.abs(p.total - ref.peaks[q].total) / ref.peaks[q].total).toBeLessThan(1e-7);
      expect(Math.abs(p.sd - ref.peaks[q].sd)).toBeLessThan(1e-7);
    });
  }
});

it('reproduces Table VIII with the cross-term sign of Table VI, and gives larger deflections with the sign of Eqs. (15) and (21)', () => {
  const tabulated = analyse(structures.flexible, '1');
  expect(tabulated.peaks[0].total).toBeCloseTo(7.84, 1);
  const s = structures.flexible;
  const eq15 = peaks(s.a, s.b, s.omega, tabulated.corr, input, 1);
  expect(eq15[0].total).toBeGreaterThan(8.4);
  expect(eq15[0].sd).toBeGreaterThan(0);
  expect(tabulated.peaks[0].sd).toBeLessThan(0);
});

it('reads the last printed digit of each table entry', () => {
  expect(printedUnit('13.76')).toBe(0.01);
  expect(printedUnit('-30.0')).toBe(0.1);
  expect(printedUnit('108')).toBe(1);
  expect(printedUnit('-4000')).toBe(10);
  expect(printedUnit('1400')).toBe(10);
  expect(printedUnit('0')).toBe(1);
});

it('keeps the committed paper comparison equal to what the replay gives', () => {
  const rows = publishedRows(structures, analyses);
  if (process.env.MSRS1992_WRITE_COMPARISON === '1' || !existsSync(COMPARISON)) writeFileSync(COMPARISON, JSON.stringify({ checks: rows }, null, 1) + '\n');
  const committed = JSON.parse(readFileSync(COMPARISON, 'utf8')).checks as typeof rows;
  expect(committed.map(r => r.id)).toEqual(rows.map(r => r.id));
  committed.forEach((r, i) => {
    expect(r.reference).toBe(rows[i].reference);
    expect(Math.abs(r.computed - rows[i].computed)).toBeLessThanOrEqual(1e-9 * Math.max(1, Math.abs(r.computed)));
    expect(r.passed).toBe(rows[i].passed);
  });
}, 120000);
