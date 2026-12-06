import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import picomatch from 'picomatch';
import { describe, expect, it } from 'vitest';
import { GENERATED_OUTPUT } from '../../config/generated-output.mjs';

const ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const APP_INPUTS = new Set(['src/lib/wasm', 'public/research-wasm']);
const ignored = picomatch(GENERATED_OUTPUT, { dot: true });

const generatedDirs = readFileSync(`${ROOT}.gitignore`, 'utf8')
  .split('\n')
  .map((line) => line.trim())
  .filter((line) => line.startsWith('web/') && line.endsWith('/'))
  .map((line) => line.slice('web/'.length, -1))
  .filter((dir) => !APP_INPUTS.has(dir));

describe('the dev server watcher', () => {
  it('ignores every generated folder git ignores, so a build or an e2e run does not reload an open page', () => {
    expect(generatedDirs.length).toBeGreaterThan(5);
    for (const dir of generatedDirs) expect(ignored(`${ROOT}web/${dir}/es/coverage/index.html`), dir).toBe(true);
  });

  it('keeps watching the sources and the app inputs git ignores', () => {
    for (const path of ['src/lib/coverage/census.ts', 'src/components/blog/CoveragePanel.svelte', 'index.html', ...[...APP_INPUTS].map((d) => `${d}/x.js`)]) {
      expect(ignored(`${ROOT}web/${path}`), path).toBe(false);
    }
  });
});
