import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const source = (path: string) => readFileSync(new URL(`../../../components/${path}`, import.meta.url), 'utf8');

it.each(['account/AuthDialog.svelte', 'register/RegisterPage.svelte'])(
  '%s asks about research use with a box that starts ticked and sends what the user leaves in it',
  (path) => {
    const text = source(path);
    expect(text).toMatch(/let allowResearch = \$state\(true\)/);
    expect(text).toMatch(/bind:checked=\{allowResearch\}/);
    expect(text).toMatch(/model_research: allowResearch/);
    expect(text).not.toMatch(/model_research:\s*(true|false)/);
  },
);
