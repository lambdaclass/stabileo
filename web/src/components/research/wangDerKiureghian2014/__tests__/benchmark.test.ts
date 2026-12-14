import { expect, it } from 'vitest';
import { basis, COUNTS, msrsPeaks, projection, REFERENCE_MODES, type Replay } from '../benchmark';
import replayData from '../../../../../../research/benchmarks/wang-der-kiureghian-2014/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/wang-der-kiureghian-2014/reference-results/closed-form.json';

const replay = replayData as unknown as Replay;
type Entry = { omega: number[]; peaks: number[] };
const ref = closedForm as unknown as Record<'flexible' | 'stiff', { ldr: Record<string, Entry>; modes: Record<string, Entry> }>;

it('builds the same Ritz vectors and MSRS peaks as the stdlib reference', () => {
  for (const beam of ['flexible', 'stiff'] as const) {
    for (const n of COUNTS) {
      const b = basis(replay, beam, 'ldr', n);
      b.omega.forEach((w, i) => expect(Math.abs(w - ref[beam].ldr[String(n)].omega[i]) / w).toBeLessThan(1e-9));
      msrsPeaks(replay, beam, b).forEach((p, q) => expect(Math.abs(p - ref[beam].ldr[String(n)].peaks[q]) / p).toBeLessThan(1e-7));
    }
    const m = basis(replay, beam, 'modes', REFERENCE_MODES);
    msrsPeaks(replay, beam, m).forEach((p, q) => expect(Math.abs(p - ref[beam].modes[String(REFERENCE_MODES)].peaks[q]) / p).toBeLessThan(1e-7));
  }
}, 120000);

it('makes the Ritz vectors mass-orthonormal, and their frequencies bound the modal ones from above', () => {
  const b = basis(replay, 'flexible', 'ldr', 6);
  const dot = (x: number[], y: number[]) => x.reduce((s, v, i) => s + v * y[i] * replay.mass[i], 0);
  b.vectors.forEach((u, i) => b.vectors.forEach((v, j) => expect(Math.abs(dot(u, v) - (i === j ? 1 : 0))).toBeLessThan(1e-9)));
  b.omega.forEach((w, i) => expect(w).toBeGreaterThanOrEqual(replay.flexible.omega[i] * (1 - 1e-12)));
  expect(projection(replay, b.vectors[0], 1).cells.length).toBe(80);
});

it('converges faster with six and nine Ritz vectors than with as many modes for the shears', () => {
  for (const beam of ['flexible', 'stiff'] as const) for (const n of [6, 9]) {
    const exact = ref[beam].modes[String(REFERENCE_MODES)].peaks;
    for (const q of [3, 4]) {
      const ldr = Math.abs(ref[beam].ldr[String(n)].peaks[q] / exact[q] - 1);
      const modal = Math.abs(ref[beam].modes[String(n)].peaks[q] / exact[q] - 1);
      expect(ldr).toBeLessThan(modal);
    }
  }
});
