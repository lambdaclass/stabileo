/**
 * The live link with the programs on the engineer's computer, against Stabileo Connect as the app
 * sees it (`fake-connect.ts`) behind `page.routeWebSocket`: pairing, bringing a Revit model,
 * reading it again as a list of changes, and sending a section back.
 *
 * The readers, the diff and the changes are covered in `lib/interop/__tests__`; this checks the
 * dialog, the socket and the model that lands.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test, expect, bootPro } from './fixtures';
import { pressLink } from './interop-links';
import { fakeConnect, type FakeConnect } from './fake-connect';

function portal(beam = 'sec-ipe300') {
  const member = (id: string, start: number[], end: number[], section: string, ey: number[], ez: number[]) => ({
    id, role: 'beam', start, end, ey, ez, rotation: 0, section, material: 'mat-s355',
    releaseStart: [false, false, false, false, false, false], releaseEnd: [false, false, false, false, false, false],
  });
  return {
    schema: 'stabileo.revit', version: 1, revit: '2026', document: { title: 'Portal', path: 'C:\\proj\\portal.rvt' },
    nodes: [],
    members: [
      member('col-a', [0, 0, 0], [0, 0, 4], 'sec-heb200', [0, -1, 0], [1, 0, 0]),
      member('col-b', [6, 0, 0], [6, 0, 4], 'sec-heb200', [0, -1, 0], [1, 0, 0]),
      member('beam', [0, 0, 4], [6, 0, 4], beam, [0, 1, 0], [0, 0, 1]),
    ],
    panels: [],
    sections: [
      { id: 'sec-heb200', family: 'HE', type: 'HEB200' },
      { id: 'sec-ipe300', family: 'IPE', type: 'IPE300' },
      { id: 'sec-ipe360', family: 'IPE', type: 'IPE360' },
    ],
    materials: [{ id: 'mat-s355', name: 'S355', class: 'Steel', e: 210000, nu: 0.3, density: 78.5 }],
    supports: [0, 6].map((x, k) => ({ id: `bc-${k}`, kind: 'point', at: [x, 0, 0], dofs: ['fixed', 'fixed', 'fixed', 'fixed', 'fixed', 'fixed'], springs: [0, 0, 0, 0, 0, 0], orient: 'project' })),
    loadCases: [{ id: 'lc-dead', name: 'DEAD', number: 1, nature: 'Dead', category: 'dead' }],
    loads: [{ id: 'l1', case: 'lc-dead', kind: 'line', host: 'beam', orient: 'project', points: [[0, 0, 4], [6, 0, 4]], forces: [[0, 0, -10], [0, 0, -10]], moments: [[0, 0, 0], [0, 0, 0]] }],
    combinations: [],
  };
}

const SESSION = { id: 'rvt-1', program: 'revit' as const, programVersion: '2026', document: { title: 'Portal', path: 'C:\\proj\\portal.rvt' }, can: { read: true, write: ['sections', 'forces'] } };

test.describe('@smoke live link with Revit through Stabileo Connect', () => {
  test('pairs, brings the model, updates it with only what changed, and sends a section back', async ({ page }) => {
    test.setTimeout(120_000);
    const fake: FakeConnect = fakeConnect({ sessions: [SESSION], snapshots: { 'rvt-1': { format: 'revit', data: portal() } } });
    await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:47821\/stabileo$/, (ws) => {
      ws.onMessage((m) => fake.receive(String(m), (out) => ws.send(out)));
    });
    await bootPro(page);

    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-interop-connect');
    await expect(page.getByTestId('connect-dialog')).toBeVisible();

    await page.getByTestId('connect-code').fill('000000');
    await page.getByTestId('connect-pair-go').click();
    await expect(page.getByTestId('connect-error')).toBeVisible();
    await page.getByTestId('connect-code').fill('123 456');
    await page.getByTestId('connect-pair-go').click();
    await expect(page.getByTestId('connect-session-rvt-1')).toContainText('Portal');
    expect(await page.evaluate(() => localStorage.getItem('stabileo.connect.token'))).toBe('tok-1');

    await page.getByTestId('connect-bring-rvt-1').click();
    await expect(page.getByTestId('connect-counts')).toContainText('3');
    await page.getByTestId('connect-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ nodes: 4, elements: 3, supports: 2, loadCases: 1 });
    expect(await page.evaluate(() => window.__stabileo.sectionNames().sort())).toEqual(['HEB 200', 'IPE 300']);

    fake.setSnapshot('rvt-1', { format: 'revit', data: portal('sec-ipe360') });
    await page.getByTestId('connect-bring-rvt-1').click();
    await expect(page.getByTestId('interop-diff')).toBeVisible();
    await page.getByTestId('interop-diff-all-member').uncheck();
    await expect(page.getByTestId('connect-apply')).toBeDisabled();
    await page.getByTestId('connect-back').click();

    await page.getByTestId('connect-send-rvt-1').click();
    await expect(page.getByTestId('connect-send-count')).toContainText('1');
    await page.getByTestId('connect-send-go').click();
    await expect.poll(() => fake.writes.length).toBe(1);
    expect(fake.writes[0]!.changes).toEqual({
      format: 'revit',
      data: { schema: 'stabileo.revit-changes', version: 1, members: [{ id: 'beam', section: { name: 'IPE 300', catalogue: 'IPE 300' } }] },
    });

    await page.getByTestId('connect-bring-rvt-1').click();
    await page.getByTestId('connect-apply').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.sectionNames())).toContain('IPE 360');
  });

  test('brings a running ETABS model and sends a section back to its frame by label', async ({ page }) => {
    test.setTimeout(120_000);
    const etabs = JSON.parse(readFileSync(join(import.meta.dirname, '../../connect/fixtures/csi-etabs.json'), 'utf8'));
    const session = { id: 'etabs-1', program: 'etabs' as const, programVersion: '21.1.0', document: { title: 'tower.EDB', path: 'C:\\models\\tower.EDB' }, can: { read: true, write: ['sections'] } };
    const fake: FakeConnect = fakeConnect({ sessions: [session], snapshots: { 'etabs-1': { format: 'csi', data: etabs } } });
    await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:47821\/stabileo$/, (ws) => {
      ws.onMessage((m) => fake.receive(String(m), (out) => ws.send(out)));
    });
    await bootPro(page);
    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-interop-connect');
    await page.getByTestId('connect-code').fill('123456');
    await page.getByTestId('connect-pair-go').click();
    await expect(page.getByTestId('connect-session-etabs-1')).toContainText('tower.EDB');

    await page.getByTestId('connect-bring-etabs-1').click();
    await expect(page.getByTestId('connect-counts')).toContainText('plates');
    await page.getByTestId('connect-open').click();
    await expect
      .poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 })
      .toMatchObject({ combinations: 2 });
    expect((await page.evaluate(() => window.__stabileo.modelCensus())).elements).toBeGreaterThan(4);

    const changed = structuredClone(etabs);
    for (const r of changed.tables['FRAME SECTION ASSIGNMENTS']) if (r.Frame === 'B1@Story1') r.AnalSect = 'W1';
    fake.setSnapshot('etabs-1', { format: 'csi', data: changed });
    await page.getByTestId('connect-bring-etabs-1').click();
    await expect(page.getByTestId('interop-diff')).toBeVisible();
    await page.getByTestId('connect-back').click();

    await page.getByTestId('connect-send-etabs-1').click();
    await expect(page.getByTestId('connect-send-count')).toContainText('1');
    await page.getByTestId('connect-send-go').click();
    await expect.poll(() => fake.writes.length).toBe(1);
    const sent = fake.writes[0]!.changes as { format: string; data: { sections: Array<{ frame: string; name: string; shape: string }> } };
    expect(sent.format).toBe('csi');
    expect(sent.data.sections).toEqual([expect.objectContaining({ frame: 'B1@Story1', name: 'B1' })]);
  });

  test('brings a running ETABS model\'s results into the second opinion, or says it has not been analysed', async ({ page }) => {
    test.setTimeout(120_000);
    const etabs = JSON.parse(readFileSync(join(import.meta.dirname, '../../connect/fixtures/csi-etabs.json'), 'utf8'));
    const results = JSON.parse(readFileSync(join(import.meta.dirname, '../../connect/fixtures/csi-results-etabs.json'), 'utf8'));
    const session = { id: 'etabs-1', program: 'etabs' as const, programVersion: '21.1.0', document: { title: 'tower.EDB', path: 'C:\\models\\tower.EDB' }, can: { read: true, write: ['sections'], results: true } };
    const given: Record<string, { format: string; data: unknown } | 'noResults'> = { 'etabs-1': 'noResults' };
    const fake: FakeConnect = fakeConnect({ sessions: [session], snapshots: { 'etabs-1': { format: 'csi', data: etabs } }, results: given });
    await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:47821\/stabileo$/, (ws) => {
      ws.onMessage((m) => fake.receive(String(m), (out) => ws.send(out)));
    });
    await bootPro(page);
    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-interop-connect');
    await page.getByTestId('connect-code').fill('123456');
    await page.getByTestId('connect-pair-go').click();
    await expect(page.getByTestId('connect-results-etabs-1')).toBeDisabled();

    await page.getByTestId('connect-bring-etabs-1').click();
    await page.getByTestId('connect-open').click();
    await expect.poll(() => page.evaluate(() => window.__stabileo.modelCensus()), { timeout: 30_000 }).toMatchObject({ combinations: 2 });

    await page.getByTestId('connect-results-etabs-1').click();
    await expect(page.getByTestId('connect-error')).toContainText('ETABS');
    given['etabs-1'] = { format: 'csi.results', data: results };
    await page.getByTestId('connect-results-etabs-1').click();
    await expect(page.getByTestId('second-opinion-workspace')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByTestId('so-file')).toContainText('tower.EDB');
    await expect(page.getByTestId('so-summary')).toBeVisible();
    await expect(page.getByTestId('so-unmatched')).toHaveCount(0);
    await expect(page.getByTestId('so-card-drifts')).not.toHaveClass(/v-none/);
    await page.getByTestId('so-tab-modes').click();
    await expect(page.getByTestId('so-modes')).toContainText('0.42');
  });

  test('brings IDEA StatiCa\'s checks of the connections back, failing ones first', async ({ page }) => {
    test.setTimeout(120_000);
    const checks = JSON.parse(readFileSync(join(import.meta.dirname, '../../connect/fixtures/idea-checks.json'), 'utf8'));
    const session = { id: 'export', program: 'idea' as const, programVersion: 'API', document: { title: 'Portal.ideaCon', path: checks.file }, can: { read: true, write: ['connections'] } };
    const fake: FakeConnect = fakeConnect({ sessions: [session], snapshots: { export: { format: 'idea', data: checks } } });
    await page.routeWebSocket(/^ws:\/\/127\.0\.0\.1:47821\/stabileo$/, (ws) => {
      ws.onMessage((m) => fake.receive(String(m), (out) => ws.send(out)));
    });
    await bootPro(page);
    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-interop-connect');
    await page.getByTestId('connect-code').fill('123456');
    await page.getByTestId('connect-pair-go').click();
    await page.getByTestId('connect-bring-export').click();
    await expect(page.getByTestId('idea-checks-summary')).toContainText('1');
    await expect(page.getByTestId('idea-checks').locator('li').first()).toHaveAttribute('data-testid', 'idea-check-Node 3');
    await expect(page.getByTestId('idea-check-Node 3')).toContainText('112.4');
  });

  test('says when Stabileo Connect is not running, and how to go on without it', async ({ page }) => {
    for (const port of [47821, 47822, 47823]) await page.routeWebSocket(`ws://127.0.0.1:${port}/stabileo`, (ws) => ws.close());
    await bootPro(page);
    await page.getByTestId('pr-project').click();
    await pressLink(page, 'pp-interop-connect');
    await expect(page.getByTestId('connect-absent')).toBeVisible({ timeout: 15_000 });
    await expect(page.getByTestId('connect-retry')).toBeEnabled();
  });
});
