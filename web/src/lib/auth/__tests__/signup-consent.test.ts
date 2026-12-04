import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const source = (path: string) => readFileSync(new URL(`../../../components/${path}`, import.meta.url), 'utf8');

it.each(['account/AuthDialog.svelte', 'register/RegisterPage.svelte'])(
  'known wrong result: #765 T31 — signup never silently opts into research (%s: a visible box that starts unticked, and only what the user ticks is sent)',
  (path) => {
    const text = source(path);
    expect(text).toMatch(/let allowResearch = \$state\(false\)/);
    expect(text).not.toMatch(/allowResearch = true/);
    expect(text).toMatch(/bind:checked=\{allowResearch\}/);
    expect(text).toMatch(/model_research: allowResearch/);
    expect(text).not.toMatch(/model_research:\s*(true|false)/);
  },
);
