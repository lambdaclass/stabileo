import { expect, it } from 'vitest';
import { findPost } from '../../blog';
import { findStandingPage } from '../../blog/pages';
import { allDictFor } from '../locales/all';
import { readRegistry } from '../../../../scripts/result-changes/registry.mjs';

const locales = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'it', 'zh'] as const;
const registry = readRegistry().changes;
it.skip.each(locales)('known wrong result: #2595 — %s identifies the independent check on an individual result', locale => {
  const badge = allDictFor(locale)['certificate.e2eCertified'].split(/[:：]/)[0].trim();
  expect(findStandingPage('/reliability')!.i18n[locale]!.blocks.some(block => JSON.stringify(block).includes(badge))).toBe(true);
});
it.skip.each(locales)('known wrong result: #2595 — %s ties the 0.6.1 station-data recheck to its version 80 row', locale => {
  const blocks = findPost('stabileo-0-6-1')!.i18n[locale]!.blocks;
  expect(blocks.some(b => b.k === 'table' && b.rows.some(row =>
    row[0] === '80' && row[1].includes('SA-2026-071') && row[1].includes('0.6.2')))).toBe(true);
});
it.skip.each(locales)('known wrong result: #2595 — %s defines the cable strain used in the comparison with EA', locale => {
  expect(findPost('safety-advisories')!.i18n[locale]!.blocks.some(b =>
    b.k === 'p' && b.t.includes('ε = (Lch − L₀)/L₀') && b.t.includes('EA'))).toBe(true);
});
it.skip.each(locales)('known wrong result: #2595 — %s identifies tensile force in both closed-contact rechecks', locale => {
  for (const id of ['staged-cable-refusal-and-contact-tolerance', 'contact-and-staged-final-validity']) {
    const notice = registry.find(item => item.id === id)!;
    expect(notice.explanation[locale]).toMatch(/tensile|tracci[oó]n|tração|Zuganteil|traction|çekme|húzó|trazione|拉力/i);
  }
});
