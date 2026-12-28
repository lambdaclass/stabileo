/**
 * Records the workbook's models by following its steps: `npx tsx scripts/learn/record-models.ts
 * [lesson…]` with the dev server running on STABILEO_URL (VITE_E2E=1).
 */
import { writeFile } from 'node:fs/promises';
import { chromium } from '@playwright/test';
import { LESSONS, follow, type LessonId } from '../../e2e/learn/lessons';

const URL_BASE = process.env.STABILEO_URL ?? 'http://127.0.0.1:4000';
const TITLES: Record<LessonId, string> = {
  'simple-beam': 'Exercise 1: simply supported beam', 'continuous-beam': 'Exercise 2: continuous beam',
  truss: 'Exercise 3: truss', 'portal-frame': 'Exercise 4: portal frame',
  'settlement-temperature': 'Exercise 5: settlement and temperature', 'influence-lines': 'Exercise 6: influence lines',
  'space-frame': 'Exercise 7: 3D cantilever', vibration: 'Exercise 8: natural frequency',
  'steel-shed': 'Exercise 9: steel shed', 'concrete-building': 'Exercise 10: concrete building',
};

const wanted = process.argv.slice(2) as LessonId[];
const browser = await chromium.launch();
await Promise.all((wanted.length ? wanted : Object.keys(LESSONS) as LessonId[]).map(async (id) => {
  const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: URL_BASE })).newPage();
  await follow(page, id);
  const code = await page.evaluate(async (name) => {
    const [format, model] = await Promise.all(['/src/lib/model/code/format.ts', '/src/lib/store/model.svelte.ts'].map((m) => import(/* @vite-ignore */ m)));
    return format.modelToCode({ ...model.modelStore.snapshot(), name }) as string;
  }, TITLES[id]);
  await writeFile(new URL(`../../src/lib/learn/models/${id}.stabileo.txt`, import.meta.url), code);
  console.log(`${id}: ${code.length} characters`);
}));
await browser.close();
