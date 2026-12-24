import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { EXAMPLES_2D, EXAMPLES_3D } from '../basic-examples';
import { PRO_EXAMPLES, publishedBuildingExamples, unifiedBuildingExamples } from '../../data/pro-examples';
import { is2DFixture } from '../../templates/fixture-index';
import { PUBLISHED_CODE_FILES } from '../../templates/examples';
import { buildPreview, type ExamplePreview } from '../preview-geometry';
import { recipeSource, sourceOf } from './preview-source';
import { LANDING_LIBRARY } from '../../../components/landing/landing-library';

const FILE = fileURLToPath(new URL('../previews.generated.json', import.meta.url));
const LANDING_FILE = fileURLToPath(new URL('../landing-previews.generated.json', import.meta.url));
const UNIFIED_FILE = fileURLToPath(new URL('../previews.unified.generated.json', import.meta.url));

/*
 * The published gallery, the same in every profile: the generated buildings that replace some of
 * its cards under unified plates draw from `previews.unified.generated.json` instead.
 */
async function computeAll(): Promise<Record<string, ExamplePreview>> {
  const out: Record<string, ExamplePreview> = {};
  const basic = [...EXAMPLES_2D, ...EXAMPLES_3D].map((e) => ({ id: e.id, code: false }));
  const generated = new Set(unifiedBuildingExamples().map((e) => e.id));
  const published = new Set(publishedBuildingExamples.map((e) => e.id));
  const pro = [...publishedBuildingExamples, ...PRO_EXAMPLES.filter((e) => e.source !== 'recipe' && !generated.has(e.id) && !published.has(e.id))]
    .map((e) => ({ id: e.id, code: e.source === 'code', text: e.codeFile ?? PUBLISHED_CODE_FILES[e.id as keyof typeof PUBLISHED_CODE_FILES] }));
  for (const { id, code, text } of [...basic.map((b) => ({ ...b, text: undefined })), ...pro]) {
    if (out[id]) continue;
    out[id] = buildPreview(await sourceOf(id, code, text), !code && is2DFixture(id));
  }
  return out;
}

describe('example previews', () => {
  it('cover every example in the gallery and match the models', async () => {
    const computed = await computeAll();
    if (process.env.UPDATE_EXAMPLE_PREVIEWS === '1') {
      writeFileSync(FILE, JSON.stringify(computed) + '\n');
    }
    const stored = JSON.parse(readFileSync(FILE, 'utf8'));
    expect(stored, 'run UPDATE_EXAMPLE_PREVIEWS=1 npx vitest run --project unit src/lib/examples').toEqual(computed);
    for (const [id, p] of Object.entries(computed)) expect(p.c.length + p.b.length + p.d.length + p.s.length + (p.z?.join("").length ?? 0), `${id} draws something`).toBeGreaterThan(0);
    // Every profile draws the unified buildings (`previews.svelte.ts`): the landing shows what the gallery shows.
    const unified = JSON.parse(readFileSync(UNIFIED_FILE, 'utf8')) as Record<string, ExamplePreview>;
    const landing = Object.fromEntries(LANDING_LIBRARY.map(({ id }) => [id, unified[id] ?? computed[id] ?? buildPreview(recipeSource(id), false)]));
    for (const { id } of LANDING_LIBRARY) expect(landing[id], `the landing's ${id} has a preview`).toBeDefined();
    if (process.env.UPDATE_EXAMPLE_PREVIEWS === '1') writeFileSync(LANDING_FILE, JSON.stringify(landing) + '\n');
    expect(JSON.parse(readFileSync(LANDING_FILE, 'utf8'))).toEqual(landing);
  }, 120_000);
});
