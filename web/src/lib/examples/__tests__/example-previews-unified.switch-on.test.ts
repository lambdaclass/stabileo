import { describe, it, expect } from 'vitest';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { unifiedBuildingExamples } from '../../data/pro-examples';
import { buildPreview, type ExamplePreview } from '../preview-geometry';
import { sourceOf } from './preview-source';

const FILE = fileURLToPath(new URL('../previews.unified.generated.json', import.meta.url));

describe('previews of the generated buildings', () => {
  it('cover every generated card and match its model', async () => {
    const computed: Record<string, ExamplePreview> = {};
    for (const ex of unifiedBuildingExamples().filter((e) => e.codeFile)) {
      computed[ex.id] = buildPreview(await sourceOf(ex.id, true, ex.codeFile), false, 1000);
    }
    expect(Object.keys(computed).length).toBeGreaterThan(4);
    if (process.env.UPDATE_EXAMPLE_PREVIEWS === '1') writeFileSync(FILE, JSON.stringify(computed) + '\n');
    expect(JSON.parse(readFileSync(FILE, 'utf8')), 'run UPDATE_EXAMPLE_PREVIEWS=1 npx vitest run --project unit src/lib/examples').toEqual(computed);
    for (const [id, p] of Object.entries(computed)) expect(p.c.length + p.b.length + p.d.length + p.s.length + (p.z?.join('').length ?? 0), `${id} draws something`).toBeGreaterThan(0);
  }, 120_000);
});
