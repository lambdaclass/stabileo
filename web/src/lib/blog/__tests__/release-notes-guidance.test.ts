import { readFileSync } from 'node:fs';
import { expect, it, vi } from 'vitest';
import { findPost } from '..';

const locales = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'it', 'zh', 'nl', 'ru', 'id', 'ja', 'vi', 'ko', 'pl'] as const;

const readerInstruction = /\*\* [Vv]erifica in modo indipendente le sollecitazioni dinamiche prima di usarle\. Estendi la verifica a ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati/;

it.each([0, 1, 2, 3, 4])('known wrong result: #2595 — Italian 0.6.%i requires independent verification before use', patch => {
  const text = readFileSync(new URL(`../../../../../docs/releases/v0.6.${patch}.it.md`, import.meta.url), 'utf8');
  const limitation = text.split('\n').find(line => line.startsWith('- **') && line.includes('SA-2026-056'));
  expect(limitation).toMatch(/spostamenti, sollecitazioni delle aste e reazioni degli appoggi/i);
  expect(limitation).toMatch(readerInstruction);
});

it('known wrong result: #2595 — Stabileo performing the independent check is not a reader instruction', () => {
  const line = '**SA-2026-056:** verifica in modo indipendente le sollecitazioni dinamiche prima di usarle. Estendi la verifica a ogni risposta dinamica utilizzata nei modelli misti telaio–guscio vincolati interessati';
  expect(line).toMatch(readerInstruction);
  expect(line.replace('verifica in modo', 'Stabileo verifica in modo')).not.toMatch(readerInstruction);
});


it('rejects a reader instruction limited to the dynamic forces', () => {
  const line = '** Verifica in modo indipendente le sollecitazioni dinamiche prima di usarle.';
  expect(line).not.toMatch(readerInstruction);
});

it.each(locales)('known wrong result: #2613 — %s directs seismic regeneration to a corrected build', locale => {
  const post = findPost('safety-advisories')!.i18n[locale]!;
  const row = post.blocks.flatMap(block => block.k === 'table' ? block.rows : []).find(row => row[0] === 'SA-2026-086')!;
  expect(row[1]).toContain('#2316');
});

it.each(['', '0'])('keeps main release-note languages public with research=%j', async (research) => {
  vi.stubGlobal('__PUBLIC_FEATURES__', { ...__PUBLIC_FEATURES__, research: research === '1' });
  vi.resetModules();
  try {
    const { PUBLIC_LOCALES: defaults } = await import('../../i18n/offered');
    for (const locale of ['en', 'es', 'pt', 'de', 'fr', 'tr'] as const) expect(defaults).toContain(locale);
  } finally {
    vi.unstubAllGlobals();
    vi.resetModules();
  }
});

