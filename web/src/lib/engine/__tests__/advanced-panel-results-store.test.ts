/**
 * The analyses of the Advanced panel keep their results to themselves.
 *
 * `resultsStore.setResults3D` replaces the project's results: it clears every solved case,
 * combination, envelope and governing set and bumps the solve generation, so an analysis that
 * called it wiped the combinations, the report printed it as the analysis results and design
 * went stale. Imperfections, staged construction and creep did. P-Δ publishes to its own slot.
 *
 * A source-level guard: the handlers live in a Svelte component, and what matters is that none
 * of them writes to the results store at all.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const read = (file: string) => readFileSync(fileURLToPath(new URL(`../../../components/pro/${file}`, import.meta.url)), 'utf8');
const source = read('ProAdvancedTab.svelte');
const stripped = (s: string) => s.replace(/<!--[\s\S]*?-->/g, '').replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
const PROJECT_WIDE = ['setResults3D', 'clear3D', 'setCombinationResults3D', 'setResults', 'setCombinationResults', 'clear', 'setConstraintForces', 'clearDiagnostics'];
const projectWide = new RegExp(`resultsStore\\s*\\.\\s*(${PROJECT_WIDE.join('|')})\\s*\\(`);

/** The body of `function name()`, comments stripped so the explanatory notes do not match. */
function body(name: string): string {
  const start = source.indexOf(`function ${name}(`);
  expect(start, `${name} not found`).toBeGreaterThanOrEqual(0);
  let depth = 0;
  let i = source.indexOf('{', start);
  const open = i;
  for (; i < source.length; i++) {
    if (source[i] === '{') depth++;
    else if (source[i] === '}' && --depth === 0) break;
  }
  return source.slice(open, i + 1).replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
}

describe('Advanced panel analyses that leave the project results alone', () => {
  for (const name of ['imperfect', 'handleCorotational', 'handlePushover', 'handleHarmonic', 'handleInfluenceLine3D', 'handleBuckling', 'handleModal']) {
    it(`${name} does not replace the project's results`, () => {
      expect(body(name)).not.toMatch(/resultsStore\s*\.\s*setResults3D/);
    });
  }
  for (const file of ['ProAdvancedTab.svelte', 'ProStagedPanel.svelte']) {
    it(`${file} neither clears nor replaces the project's results anywhere`, () => {
      expect(stripped(read(file))).not.toMatch(projectWide);
    });
  }
  it('the guard catches every project-wide clear and replacement', () => {
    for (const m of PROJECT_WIDE) expect(`resultsStore.${m}()`).toMatch(projectWide);
    expect('resultsStore.clearModal3D()').not.toMatch(projectWide);
    expect('resultsStore.clearPDelta3D()').not.toMatch(projectWide);
  });
  it('P-Δ publishes only to its own slot', () => {
    const b = body('handlePDelta');
    expect(b).not.toMatch(/resultsStore\s*\.\s*setResults3D/);
    expect(b).toMatch(/resultsStore\.setPDeltaResult3D\(/);
  });
});
