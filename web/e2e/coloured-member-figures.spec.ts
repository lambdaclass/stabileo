import { test, expect } from './fixtures';
import { readFileSync } from 'node:fs';

const CONTENTS = ['model', 'reactions', 'despiece', 'moment', 'shear', 'axial', 'deformed', 'axialColor', 'colorMap'];

for (const space of [false, true]) test(`@smoke member colour and colour map export with their values and key, in ${space ? '3D' : '2D'}`, async ({ page }) => {
  await page.goto('/app/basic?e2e=1');
  await page.waitForFunction(() => !!window.__stabileoActions);
  await page.evaluate(async (id) => {
    await window.__stabileoActions.loadExample(id);
    await window.__stabileoActions.solve();
  }, space ? '3d-portal-frame' : 'portal-frame');
  for (const content of ['axialColor', 'colorMap']) {
    const button = page.getByTestId('export-drawings');
    if (!(await button.isVisible())) await page.getByTestId('hdr-project').click();
    await button.click();
    await page.getByTestId('view-export-format-svg').click();
    const section = page.getByTestId('view-export-content');
    if (!(await section.getByTestId('view-export-model').isVisible())) await section.locator('summary').click();
    for (const c of CONTENTS) await page.getByTestId(`view-export-${c}`).setChecked(c === content);
    const [file] = await Promise.all([page.waitForEvent('download'), page.getByTestId('view-export-download').click()]);
    const svg = readFileSync((await file.path())!, 'utf8');
    if (content === 'axialColor') {
      expect(svg).toContain('Tension (+)');
      expect(svg).toMatch(/>-\d+\.\d kN</);
    } else {
      expect(svg).toMatch(/>\d+(\.\d+)? (kN·m|kN)</);
      expect(svg).toContain('rgb(255,0,0)');
    }
  }
});
