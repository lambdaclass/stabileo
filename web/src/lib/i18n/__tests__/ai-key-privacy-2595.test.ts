import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { allDictFor } from '../locales/all';

const LOCALES = ['en', 'es', 'pt', 'de', 'fr', 'tr', 'hu', 'zh', 'it'] as const;

it('the browser keeps the AI key in localStorage', () => {
  const keys = readFileSync(new URL('../../ai/keys.svelte.ts', import.meta.url), 'utf8');
  expect(keys).toContain('localStorage');
  expect(keys).not.toContain('sessionStorage');
});

it.each(LOCALES)('known wrong result: #2595 — %s AI key copy matches the browser-only request path', (locale) => {
  const dict = allDictFor(locale);
  const aiCopy = Object.entries(dict).filter(([key]) => key.startsWith('ai.'));
  expect(aiCopy.filter(([, value]) => /sessionStorage/.test(value)).map(([key]) => key)).toEqual([]);
  expect(dict['ai.key.privacy']).toContain('{host}');
});
