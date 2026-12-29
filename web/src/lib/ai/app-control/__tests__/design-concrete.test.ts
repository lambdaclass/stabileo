import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { t } from '../../../i18n';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../pro/ai-building/spec';
import { modelStore, resultsStore, uiStore } from '../../../store';
import { designFingerprint } from '../../../store/design-fingerprint';
import { clearSheets, sheetsRun } from '../../../store/rc-sheets-view.svelte';
import { parseAppCall } from '../../capabilities/app-tool';
import { appFollowUp, commandDocs, runApp } from '..';

const host = { draft: false, apply: vi.fn(async () => ({ ok: true })), discard: vi.fn() };
const call = () => parseAppCall({ steps: ['design_concrete'], then: 'say what fails' }, commandDocs());
const design = async (still = () => true) => (await runApp(call(), host, still)).done[0]!;

function building(column: number, liveLoad: number): void {
  const columns = [0, 1].flatMap((i) => [[i, 0], [i, 1]]);
  const beams = [...[0, 1].map((j) => ({ from: [0, j], to: [1, j] })), ...[0, 1].map((i) => ({ from: [i, 0], to: [i, 1] }))];
  draftBuilding(parseBuildingSpec({
    axes_x: [0, 5], axes_y: [0, 5],
    levels: [{ name: 'PB', elevation: 0 }, ...[3, 6].map((elevation, k) => ({ name: `P${k + 1}`, elevation, columns, beams, slabs: [[0, 0]] }))],
    column_section: { b: column, h: column }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 2, live_load: liveLoad,
  }));
}

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); uiStore.designInPro = false; });
afterEach(() => { clearSheets(); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('the assistant designs concrete in the concrete sheets', () => {
  it('solves what is not solved, designs every element, and leaves the rows in the sheets and the Design stage off', async () => {
    building(0.4, 2);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const onlySolved = designFingerprint();
    modelStore.clear();
    building(0.4, 2);
    expect(resultsStore.results3D).toBeNull();
    const done = await design();
    expect(done).toMatchObject({ command: 'design_concrete', label: t('rcSheets.design'), ok: true });
    const rows = sheetsRun.rows!, d = done.data as { elements: number; verify: number; fail: number; notVerified: number; worst: Array<{ ratio: number }>; notice: string };
    expect(d.elements).toBe(rows.line.length + rows.column.length + rows.wall.length + rows.slab.length + rows.punching.length + rows.footing.length + rows.stair.length);
    expect(d.verify + d.fail + d.notVerified).toBe(d.elements);
    expect(d.verify).toBeGreaterThan(0);
    expect(d.worst.map((w) => w.ratio)).toEqual([...d.worst.map((w) => w.ratio)].sort((a, b) => b - a));
    expect(d.notice).toBe(t('rcSheets.testingNotice'));
    expect(designFingerprint()).toBe(onlySolved);
    expect(uiStore.designInPro).toBe(false);
  }, 60_000);

  it('says what no bars make verify, with the size that would', async () => {
    building(0.2, 12);
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const done = await design();
    const d = done.data as { fail: number; findings: string[]; worst: Array<{ ratio: number }> };
    expect(d.fail).toBeGreaterThan(0);
    expect(d.worst[0]!.ratio).toBeGreaterThan(1);
    expect(d.findings.some((f) => /\d+ × \d+/.test(f))).toBe(true);
    expect(appFollowUp(call(), { done: [done], stays: false })).toContain(`"fail":${d.fail}`);
  }, 60_000);

  it('has nothing to design where there is no concrete, and does not solve for it', async () => {
    expect(await modelStore.loadExample('3d-portal-frame')).toBe(true);
    expect(await design()).toMatchObject({ ok: false, error: t('ai.app.nothingThere') });
    expect(resultsStore.results3D).toBeNull();
  });

  it('gives no result of a project that was left on the way', async () => {
    building(0.4, 2);
    const running = design();
    await vi.waitFor(() => expect(resultsStore.results3D).not.toBeNull(), { timeout: 30_000 });
    modelStore.clear();
    expect(await running).toMatchObject({ ok: false, error: t('review.unread.concrete') });
  }, 60_000);
});
