import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { analyse, benchmark, KINDS, model, projection, publishedRows, STOREYS, type Modal } from '../benchmark';
import replay from '../../../../../../research/benchmarks/der-kiureghian-1981/results/stabileo_results.json';
import closedForm from '../../../../../../research/benchmarks/der-kiureghian-1981/reference-results/closed-form.json';

const modal = replay.modal as unknown as Modal;
const COMPARISON = new URL('../../../../../../research/benchmarks/der-kiureghian-1981/reference-results/published_comparison.json', import.meta.url);
const close = (a: number, b: number, rel: number) => expect(Math.abs(a - b)).toBeLessThanOrEqual(rel * Math.abs(b));

it('reproduces the independent stdlib reference from the replayed production modes', () => {
  const ours = analyse(modal);
  ours.omega.forEach((w, i) => close(w / (2 * Math.PI), closedForm.frequencies[i], 1e-8));
  ours.gamma.forEach((g, i) => close(g, closedForm.gamma[i], 1e-8));
  close(ours.G0, closedForm.G0, 1e-9);
  ours.spectrum.forEach((s, i) => close(s, closedForm.spectrum[i], 1e-7));
  for (const kind of KINDS) for (let s = 0; s < STOREYS; s++) {
    const theirs = (closedForm.responses as Record<string, Record<string, number>[]>)[kind][s];
    for (const key of ['eq26', 'eq28', 'eq29', 'eq31', 'eq33'] as const) close(ours.responses[kind][s][key], theirs[key], 1e-6);
  }
});

it('shows the close-mode story: CQC above SRSS for translations, below for rotations', () => {
  const ours = analyse(modal);
  for (let s = 0; s < STOREYS; s++) {
    expect(ours.responses.displacement[s].eq31 / ours.responses.displacement[s].eq33).toBeGreaterThan(1.25);
    expect(ours.responses.rotation[s].eq31 / ours.responses.rotation[s].eq33).toBeLessThan(0.55);
  }
});

it('keeps the committed paper comparison equal to what the replay gives', () => {
  const rows = publishedRows(modal);
  if (process.env.DK1981_WRITE_COMPARISON === '1' || !existsSync(COMPARISON)) {
    writeFileSync(COMPARISON, JSON.stringify({ checks: rows }, null, 1) + '\n');
  }
  const committed = JSON.parse(readFileSync(COMPARISON, 'utf8')).checks as typeof rows;
  expect(committed.map(r => r.id)).toEqual(rows.map(r => r.id));
  committed.forEach((r, i) => {
    expect(r.reference).toBe(rows[i].reference);
    close(r.computed, rows[i].computed, 1e-9);
    expect(r.passed).toBe(rows[i].passed);
  });
});

it('moves only the X wall when the eccentricity changes', () => {
  const m = model(0.6);
  expect([...m.nodes.values()].filter(n => n.y === -0.6).map(n => n.id).sort((a, b) => a - b)).toEqual([11, 21, 31, 41, 51, 100]);
  expect(model().nodes.get(11)!.y).toBe(-benchmark.paper.eccentricity);
});

it('projects every wall and floor line and colours the CQC envelope in cm', () => {
  const view = projection(modal, analyse(modal), benchmark.paper.eccentricity);
  expect(view.cells.length).toBe(2 * (15 + 2 * STOREYS));
  expect(Math.max(...view.values)).toBeGreaterThan(7);
});
