import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const COMPONENTS = join(__dirname, '../..');

it('the related links set their own width whichever stylesheet loads first', () => {
  const related = readFileSync(join(COMPONENTS, 'research/RelatedLinks.svelte'), 'utf8');
  const landing = readFileSync(join(COMPONENTS, 'landing/landing.css'), 'utf8');
  expect(related).toContain('<nav class="wrap rs-related"');
  expect(landing).toMatch(/^\.landing \.wrap \{\n\s*max-width: var\(--lp-max\);/m);
  const rule = /^\s*([^\n{]*rs-related[^\n{]*)\{[^}]*max-width: 96rem;/m.exec(related);
  expect(rule?.[1].trim()).toBe('nav.rs-related');
});
