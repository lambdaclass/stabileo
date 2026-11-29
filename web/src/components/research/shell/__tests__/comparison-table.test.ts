import { expect, it } from 'vitest';
import { render } from 'svelte/server';
import ComparisonTable from '../ComparisonTable.svelte';
import VerificationSummary from '../VerificationSummary.svelte';
import type { PublishedRow } from '../context';
import ConvergencePlot from '../../shell1985/ConvergencePlot.svelte';

const row = { name: 'measurement', source: 'paper', metric: 'absolute', observed: 0, tolerance: 0, passed: true };
const table = (fields: Partial<PublishedRow>) => render(ComparisonTable, { props: { rows: [{ ...row, ...fields }] } }).body;

it('an incomplete pair cannot certify a scalar or a curve', () => {
  for (const fields of [{ reference: 1 }, { computed: 1 }, { reference: 1, points: 2 }, { points: 0 }]) {
    const body = table(fields);
    expect(body).not.toContain('✓');
    expect(body).not.toMatch(/curve, [02] points/);
  }
  expect(table({ points: 2, samples: [[1, 1], [2, 2]] })).toContain('✓');
  expect(table({ reference: 1, computed: 1 })).toContain('✓');
});

it('an excessive difference has a single failed verdict', () => {
  const body = table({ reference: 1, computed: 2, observed: 1 });
  expect(body).toContain('✗');
  expect(body).toContain('aria-label="outside tolerance"');
});

it('only adjacent finite convergence samples form segments', () => {
  for (const gap of [null, NaN, Infinity]) {
    const points = [1, 2, gap, 3].map((ratio, n) => ({ ratio, n }));
    const body = render(ConvergencePlot, { props: { points, title: 'Mesh', xLabel: 'N', yLabel: 'ratio' } }).body;
    expect(body.match(/<line /g)).toHaveLength(1);
    expect(body.match(/<circle /g)).toHaveLength(3);
  }
});

it('rejects a stale scalar error and displays the measured gap', () => {
  for (const [metric, gap] of [['absolute', '2'], ['relative difference', '100']] as const) {
    const html = table({ metric, reference: 2, computed: 4 });
    expect(html).toContain('✗');
    expect(html.split('</td>')[2]).toContain(gap);
  }
});

it('empty verification has no successful verdict or link', () => {
  const empty = { kind: 'checks' as const, passed: 0, total: 0, href: '#checks' };
  const html = render(VerificationSummary, { props: { reference: empty, published: empty } }).body;
  expect(html).toContain('Unavailable');
  expect(html).not.toContain('✓');
  expect(html).not.toContain('href="#checks"');
});

it('rejects a stale curve maximum and distinguishes inconsistent evidence', () => {
  const fields = { metric: 'absolute difference in Y, largest', points: 2, samples: [[0, 1], [0, 0]], tolerance: 2 };
  expect(table(fields)).toContain('aria-label="Unavailable"');
  expect(table({ ...fields, observed: 1 })).toContain('✓');
  expect(table({ reference: 1, computed: 1, observed: 0.1, tolerance: 0.2 })).toContain('aria-label="Unavailable"');
});

it('rejects scalar fields for curve metrics and unrecognized scalar metrics', () => {
  for (const metric of ['absolute distance outside the error bar, largest', 'absolute difference in Y, largest', 'absolute typographical error', 'relative typo']) {
    expect(table({ metric, reference: 1, computed: 1 })).not.toContain('✓');
  }
  expect(table({ metric: 'absolute difference', reference: 1, computed: 1, samples: [[0, 0]] })).not.toContain('✓');
});

it('requires the samples behind a published curve maximum', () => {
  for (const metric of ['absolute difference in Y, largest', 'absolute distance outside the error bar, largest']) {
    expect(table({ metric, points: 2 })).toContain('aria-label="Unavailable"');
    expect(table({ metric, points: 2 })).not.toContain('✓');
  }
});

it('evaluates both absolute aliases from the supplied sample pairs', () => {
  for (const metric of ['absolute', 'absolute difference']) {
    const fields = { metric, points: 2, samples: [[3, 4], [2, 2]], observed: 1, tolerance: 1 };
    expect(table(fields)).toContain('✓');
    expect(table({ ...fields, observed: 0 })).not.toContain('✓');
  }
});

it('enforces the strict shell accuracy limit on the measured error', () => {
  const metric = 'relative error, |Stabileo − paper| / paper; Stabileo passes below 2%; the paper awards grade A at or below 2% (p. 14)';
  for (const computed of [101, 102, 103]) {
    const html = table({ metric, reference: 100, computed, observed: (computed - 100) / 100, tolerance: 0.02 });
    expect(html).toContain(computed < 102 ? '✓' : 'aria-label="outside tolerance"');
  }
});

it('requires the samples for both absolute curve aliases', () => {
  for (const metric of ['absolute', 'absolute difference']) expect(table({ metric, points: 2 })).not.toContain('✓');
});

it('cannot widen the strict 2% shell metric by editing the row budget', () => {
  const metric = 'relative error, |Stabileo − paper| / paper; Stabileo passes below 2%; the paper awards grade A at or below 2% (p. 14)';
  expect(table({ metric, reference: 100, computed: 103, observed: 0.03, tolerance: 0.04 })).not.toContain('✓');
});

it('names the maximum distance outside the error bar', () => {
  expect(table({ metric: 'absolute distance outside the error bar, largest', points: 2,
    samples: [[1, 1, 3, 1], [2, 1, 3, 3]] })).toContain('outside the error bar');
});

const ENGLISH_COMPARISON = /The paper against Stabileo|curve, \d+ points: largest|Recorded CI result|within tolerance|outside tolerance|\bUnavailable\b/;

it.fails('known wrong result: #2595 every offered locale translates the comparison table', async () => {
  const { setLocale, publicI18n } = await import('../../../../lib/i18n/store.svelte');
  const { LOCALE_NAMES } = await import('../../../../lib/i18n/offered');
  const original = publicI18n.locale;
  const rows: PublishedRow[] = [
    { ...row, metric: 'absolute', points: 2, samples: [[1, 1], [2, 2]] },
    { ...row, name: 'bar', metric: 'absolute distance outside the error bar, largest', points: 1, samples: [[0, 0, 1, 0.5]] },
    { ...row, name: 'gone', reference: 1, computed: 2, observed: 1 },
  ];
  try {
    for (const locale of Object.keys(LOCALE_NAMES).filter(l => l !== 'en')) {
      setLocale(locale);
      const body = render(ComparisonTable, { props: { rows } }).body.replace(/<[^>]*>/g, ' ');
      expect(body, locale).not.toMatch(ENGLISH_COMPARISON);
    }
  } finally {
    setLocale(original);
  }
});
