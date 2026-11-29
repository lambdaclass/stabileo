import { expect, it } from 'vitest';
import { findPost } from '../../blog';
import { allDictFor } from '../locales/all';

it.each([
  ["it", "learn-structural-analysis-step-by-step", "cinese e olandese"],
  ["it", "safety-advisories", "1,2D + 1,6W, dopo una modifica"],
  ["it", "safety-advisories", "0,9 D + 1,6 H e 1,2 D + 1,6 H"],
  ["it", "research-tools-and-checking-our-tests", "1,83 kN"],
  ["nl", "research-tools-and-checking-our-tests", "convergentie van de tweede orde"],
  ["nl", "safety-advisories", "in 0.5.0 ingedamd"],
  ["nl", "learn-structural-analysis-step-by-step", "\"Tweede orde en knik\",\"4\",\"P-Δ met φ-functies; P-Δ met een geometrische matrix (consistent of koordematrix P/L)"],
  ["nl", "end-to-end-certificates", "de regel “End-to-end gecontroleerd”"],
  ["nl", "stabileo-0-6-0", "ook als hernummeren, rotatie en eenhedenconversie dezelfde respons geven"],
  ["nl", "stabileo-0-6-1", "ook als hernummeren, rotatie en eenhedenconversie dezelfde respons geven"],
  ["nl", "stabileo-0-6-1", "Vergelijk de berekende ontwerpsnedekrachten en -momenten"],
] as const)('known wrong result: #2613 — %s article %s includes %s', (locale, slug, expected) => {
  expect(JSON.stringify(findPost(slug)?.i18n[locale]?.blocks)).toContain(expected);
});

it.each(['end-to-end-certificates', 'how-stabileo-checks-its-results'])(
  'known wrong result: #2613 — %s identifies both bounds shown in the certificate figure', slug => {
    const figure = findPost(slug)?.i18n.nl?.blocks.find(block => block.k === 'img' && block.base === 'blog/certificate');
    expect(figure?.k).toBe('img');
    const nl = allDictFor('nl');
    const alt = figure?.k === 'img' ? figure.alt : '';
    expect(alt).toContain(nl['resultChecks.title']);
    for (const key of ['certificate.certifiedAbs', 'certificate.e2eCertified']) expect(nl[key]).toContain('{abs}');
    expect(alt).toContain(nl['certificate.certifiedAbs'].replace('{abs}', '3,41e-16'));
    expect(alt).toContain(nl['certificate.e2eCertified'].replace('{abs}', '3,68e-15'));
  },
);

it.each([
  ['it', 'stabileo-0-3-0', 'SA-2026-005', 2, ['-56,67', '-41,67']],
  ['it', 'stabileo-0-3-0', 'SA-2026-014', 2, ['176,47', '424,3']],
  ['it', 'stabileo-0-3-0', 'SA-2026-015', 2, ['5,18', '4,34']],
  ['it', 'stabileo-0-3-0', 'SA-2026-013', 2, ['35,0', '0']],
  ['nl', 'the-determinism-boundary', 'Initieel', 3, ['80,8', '73,3', '1,10']],
  ['nl', 'the-determinism-boundary', 'Intact', 2, ['54,2', '125,3', '0,43']],
  ['nl', 'torsion-bredt-saint-venant', 'τ [MPa]', 1, ['11,08', '315,79']],
  ['nl', 'verificacion-flexion-cirsoc-201', 'H-20', 1, ['2,6620', '3,3333']],
] as const)('known wrong result: #2613 — %s results in %s match their %s row', (locale, slug, label, column, values) => {
  const blocks = findPost(slug)!.i18n[locale]!.blocks;
  const rows = blocks.flatMap(block => block.k === 'table' ? block.rows : []).filter(row => row[0] === label);
  expect(rows).toHaveLength(1);
  expect(rows[0].slice(column, column + values.length)).toEqual(values);
  if (slug === 'the-determinism-boundary') {
    expect(blocks.some(block => block.k === 'img' && block.caption?.includes('80,8 kN·m'))).toBe(true);
  }
  if (slug === 'verificacion-flexion-cirsoc-201') {
    expect(blocks.some(block => block.k === 'p' && block.t.includes('φ = 0,90'))).toBe(true);
  }
});
