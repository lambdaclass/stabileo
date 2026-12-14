import { expect, type Page } from '@playwright/test';
import replay from '../../research/stability/ferrari-sigmund-2025/results/stabileo_results.json' with { type: 'json' };

export const canvas = (page: Page) => page.locator('.sfv-canvas canvas');
export async function expectFrame(page: Page, displacement: number[]) {
  await expect.poll(async () => Number(await canvas(page).getAttribute('data-rendered-triangles'))).toBeGreaterThan(0);
  const points = replay.nodes.map((v, i) => v + displacement[i]);
  const xs = points.filter((_, i) => i % 2 === 0);
  const ys = points.filter((_, i) => i % 2 === 1);
  const expected = [Math.min(...xs), Math.min(...ys), 0, Math.max(...xs), Math.max(...ys), 0];
  await expect.poll(async () => {
    const actual: number[] = JSON.parse(await canvas(page).getAttribute('data-geometry-bounds') ?? '[]').flat();
    return actual.length === 6 ? Math.max(...actual.map((v, i) => Math.abs(v - expected[i]))) : Infinity;
  }).toBeLessThan(1e-5);
}
