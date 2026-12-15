import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import { allDictFor } from '../locales/all';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';

const locales = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh', 'nl'] as const;
const registry = readRegistry().changes;
it.each(locales)('known wrong result: #2595 — %s identifies the independent check on an individual result', locale => {
  const badge = allDictFor(locale)['certificate.e2eCertified'].split(/[:：]/)[0].trim();
  expect(findStandingPage('/reliability')!.i18n[locale]!.blocks.some(block => JSON.stringify(block).includes(badge))).toBe(true);
});
it.each(locales)('known wrong result: #2595 — %s ties the 0.6.1 station-data recheck to its version 80 row', locale => {
  const blocks = findPost('stabileo-0-6-1')!.i18n[locale]!.blocks;
  expect(blocks.some(b => b.k === 'table' && b.rows.some(row =>
    row[0] === '80' && row[1].includes('SA-2026-071') && row[1].includes('0.6.2')))).toBe(true);
});
it.each(locales)('known wrong result: #2595 — %s defines the cable strain used in the comparison with EA', locale => {
  expect(findPost('safety-advisories')!.i18n[locale]!.blocks.some(b =>
    b.k === 'p' && b.t.includes('ε = (Lch − L₀)/L₀') && b.t.includes('EA'))).toBe(true);
});
it.each(locales)('known wrong result: #2595 — %s identifies tensile force in both closed-contact rechecks', locale => {
  for (const id of ['staged-cable-refusal-and-contact-tolerance', 'contact-and-staged-final-validity']) {
    const notice = registry.find(item => item.id === id)!;
    expect(notice.explanation[locale]).toMatch(/tensile|tracci[oó]n|tração|Zuganteil|traction|çekme|húzó|trazione|trek|拉力/i);
  }
});

it.each(locales)('known wrong result: #2595 — %s retains the heavy-cable self-weight recheck in the release limitations', locale => {
  const suffix = locale === 'en' ? '' : '.' + locale;
  const release = readFileSync(new URL(`../../../../../docs/releases/v0.4.0${suffix}.md`, import.meta.url), 'utf8');
  const limitation = release.split('\n').find(line => line.startsWith('- ') && line.includes('[0.3.0]'));
  expect(limitation).toMatch(/self-weight|peso (?:proprio|propio|próprio)|Eigengewicht|poids propre|kendi ağırlığ|önsúly|eigen gewicht|自重/i);
});

it.each(locales)('known wrong result: #2595 — %s ties the quarter-turn to the orientation of the benchmark arch', locale => {
  const blocks = findPost('safety-advisories')!.i18n[locale]!.blocks;
  const paragraph = blocks.find(b => b.k === 'p' && b.t.includes('90°') && b.t.includes('Iy') && b.t.includes('Iz'));
  expect(paragraph?.k === 'p' && paragraph.t.split('90°')[0]).toContain('Y–Z');
});

it.each(locales)('known wrong result: #2595 — %s identifies the execution mode in the CIRSOC calculation privacy statement', locale => {
  const blocks = findStandingPage('/cirsoc')!.i18n[locale]!.blocks;
  const text = blocks.flatMap(b => b.k === 'ul' ? b.items : []).find(item => item.includes('AGPL-3.0'));
  expect(text).toMatch(/when .*browser|cuando .*navegador|quando .*navegador|Berechnung im Browser|lorsque .*navigateur|tarayıcıda çalıştırdığınızda|Böngészőben indított|quando .*browser|在浏览器中运行分析时|wanneer .*browser/i);
});

it('known wrong result: #2595 — Italian release and recheck notices name the physical quantities', () => {
  const release = readFileSync(new URL('../../../../../docs/releases/v0.6.0.it.md', import.meta.url), 'utf8');
  expect(release).toContain('spazio immagine della matrice di massa');
  const change = (id: string) => registry.find(item => item.id === id)!;
  expect(change('cancelling-generated-load-terms').explanation.it).toContain('componenti assiale e trasversale');
  expect(change('cirsoc201-column-design-axes').explanation.it).toMatch(/ogni momento.*corrispondente/i);
  expect(change('spectral-cqc-and-participation').title.it).toContain('massa accoppiata ai vincoli');
});

it.each(locales)('known wrong result: #2595 — %s release and recheck agree on contact rejection and the mass-matrix subspace', locale => {
  const suffix = locale === 'en' ? '' : '.' + locale;
  const release = readFileSync(new URL(`../../../../../docs/releases/v0.6.0${suffix}.md`, import.meta.url), 'utf8');
  const blocks = findPost('stabileo-0-6-0')!.i18n[locale]!.blocks;
  const rows = blocks.flatMap(block => block.k === 'table' ? block.rows : []);
  for (const [id, subject] of [
    ['contact-and-cable-validity', /reject|rechaz|recus|lehnt .* ab|refus|redd|elutasít|rifiut|weiger|拒绝/i],
    ['modal-physical-mass-range', /mass matrix|matriz de masa|matriz de massa|Massenmatrix|matrice de masse|kütle matrisi|tömegmátrix|matrice di massa|massamatrix|质量矩阵/i],
  ] as const) {
    const title = registry.find(change => change.id === id)!.title[locale];
    if (!title) throw new Error(`Missing ${locale} title for ${id}`);
    expect(title).toMatch(subject);
    expect(rows.some(row => row.includes(title))).toBe(true);
    expect(release).toContain('[' + title + ']');
  }
});
