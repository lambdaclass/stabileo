import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import catalog from '../../../../../research/papers.json';
import { VERIFICATION_FIGURES as F } from '../verification-figures';

const advisories = readFileSync(join(import.meta.dirname, '../../../../../docs/advisories/README.md'), 'utf8')
  .split('\n')
  .filter((l) => /^\| \[SA-\d{4}-\d+\]/.test(l));

describe('the figures the landing quotes for its verification', () => {
  it('count the papers reproduced with the engine as the research catalogue does', () => {
    const status = (s: string) => catalog.papers.filter((p) => p.status === s).length;
    expect(F.papersValidated).toBe(status('numerically-validated'));
    expect(F.papersComparedToFigures).toBe(status('published-figures-compared'));
  });

  it('count the published safety advisories and the ones still open as the advisory index does', () => {
    expect(F.advisories).toBe(new Set(advisories.map((l) => l.match(/SA-\d{4}-\d+/)![0])).size);
    expect(F.advisoriesOpen).toBe(advisories.filter((l) => /\bunfixed\b|\bnot fixed\b/i.test(l)).length);
  });
});
