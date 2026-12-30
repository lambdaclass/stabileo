import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import '../../../store/index';
import { uiStore } from '../../../store';
import { initSolver } from '../../../engine/wasm-solver';
import { runGlobalSolve } from '../../../engine/live-calc';
import { modelStore } from '../../../store/model.svelte';
import { resultsStore } from '../../../store/results.svelte';
import { designFingerprint } from '../../../store/design-fingerprint';
import { clearSheets, sheetsRun } from '../../../store/rc-sheets-view.svelte';
import { steelSheets } from '../../../store/steel-sheets.svelte';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../pro/ai-building/spec';
import { parseShed } from '../../capabilities/parametric';
import { placeGenerated } from '../../generated-place';
import { reviewFindings, type SeniorReview } from '../../../review/senior-review';
import { reviewFacts, UNREAD } from '../next-step';
import { runReview, type ReviewNow } from '../review-run';

beforeAll(async () => { await initSolver(); });
afterEach(() => { clearSheets(); steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '2d'; });

async function building(column: number, liveLoad = 3) {
  uiStore.analysisMode = 'pro';
  modelStore.clear();
  const columns = [0, 1, 2].flatMap((i) => [[i, 0], [i, 1]]);
  const beams = [...[0, 1].map((j) => ({ from: [0, j], to: [2, j] })), ...[0, 1, 2].map((i) => ({ from: [i, 0], to: [i, 1] }))];
  draftBuilding(parseBuildingSpec({
    axes_x: [0, 5, 10], axes_y: [0, 5],
    levels: [{ name: 'PB', elevation: 0 }, ...[3, 6, 9].map((elevation, k) => ({ name: `P${k + 1}`, elevation, columns, beams, slabs: [[0, 0], [1, 0]] }))],
    column_section: { b: column, h: column }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 2, live_load: liveLoad,
  }));
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
}
async function review(o: Partial<Parameters<typeof runReview>[0]> = {}): Promise<{ r: SeniorReview | null; seen: ReviewNow[]; soFar: SeniorReview[] }> {
  const seen: ReviewNow[] = [], soFar: SeniorReview[] = [];
  const r = await runReview({ signal: new AbortController().signal, still: () => true, tell: (n) => seen.push(n), soFar: (x) => soFar.push(x), ...o });
  return { r, seen, soFar };
}

describe('the review the app does by itself', () => {
  it('reads a concrete building with its sheets: what no bars make verify, with the sizes that do and the members it is about', async () => {
    await building(0.2, 6);
    const before = designFingerprint();
    const { r, seen } = await review();
    const failing = r!.items.filter((i) => i.key.startsWith('concrete-fails'));
    expect(failing.length).toBeGreaterThan(0);
    const columns = failing.find((i) => i.elementIds?.some((id) => { const e = modelStore.elements.get(id)!; return modelStore.nodes.get(e.nodeI)!.x === modelStore.nodes.get(e.nodeJ)!.x && modelStore.nodes.get(e.nodeI)!.y === modelStore.nodes.get(e.nodeJ)!.y; }))!;
    expect(columns.detail).toMatch(/\d+ × \d+/);
    expect([...new Set(seen.map((n) => n.stage))].filter((x) => x !== 'sizes')).toEqual(['checks', 'steel', 'concrete']);
    expect(designFingerprint()).toBe(before);
    expect(resultsStore.results3D).not.toBeNull();
    const facts = reviewFacts(r!);
    expect(facts).toMatchObject({ steelFails: false, partial: false });
    expect(facts.toFix).toBeGreaterThanOrEqual(failing.length);
    expect(reviewFindings(r!).some((l) => /\[members \d+/.test(l) && /\d+ × \d+/.test(l))).toBe(true);
  }, 60_000);

  it('the size it gives does verify once the member takes it', async () => {
    await building(0.2, 6);
    const { r } = await review();
    const failing = r!.items.filter((i) => i.key.startsWith('concrete-fails') && i.elementIds?.length);
    modelStore.batch(() => {
      for (const i of failing) {
        const [b, h] = /(\d+) × (\d+)/.exec(i.detail!)!.slice(1).map((x) => Number(x) / 100) as [number, number];
        const id = modelStore.addSection({ name: `${b}x${h}`, shape: 'rect', b, h, a: b * h, iy: (b * h ** 3) / 12, iz: (h * b ** 3) / 12, j: 0.0005 } as never);
        for (const e of i.elementIds!) modelStore.updateElementSection(e, id);
      }
    });
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const again = (await review()).r!;
    const weight = (x: SeniorReview) => x.items.filter((i) => i.key.startsWith('concrete-fails')).flatMap((i) => i.elementIds ?? []).length;
    expect(weight(again)).toBeLessThan(weight(r!));
  }, 90_000);

  it('uses the rows already designed on these results, and designs them again once the model is solved with a change', async () => {
    await building(0.4);
    await review();
    const rows = sheetsRun.rows;
    expect(rows).not.toBeNull();
    const { r } = await review();
    expect(sheetsRun.rows).toBe(rows);
    expect(r!.items.some((i) => i.key === 'concrete-ok')).toBe(true);
    await building(0.45);
    await review();
    expect(sheetsRun.rows).not.toBe(rows);
  }, 90_000);

  it('cut on its way, keeps what it read and says what it left', async () => {
    await building(0.4);
    const cut = new AbortController();
    const { r } = await review({ signal: cut.signal, tell: (n) => { if (n.stage === 'concrete') cut.abort(); } });
    expect(r!.items.some((i) => i.key === UNREAD.concrete && i.status === 'pending')).toBe(true);
    expect(r!.items.some((i) => i.key === UNREAD.sheets)).toBe(false);
    expect(r!.items.some((i) => i.key.startsWith('sanity-') || i.key === 'lateral')).toBe(true);
    expect(reviewFacts(r!).partial).toBe(true);
    expect((await review()).r!.items.some((i) => i.key === UNREAD.concrete)).toBe(false);
  }, 60_000);

  it('gives nothing to a chat or a model that is gone', async () => {
    await building(0.4);
    let live = true;
    const { r } = await review({ still: () => live, tell: (n) => { if (n.stage === 'steel') live = false; } });
    expect(r).toBeNull();
  }, 60_000);

  it('reads every profile of a shed with the steel sheet, and nothing of concrete where there is none', async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear();
    const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
    placeGenerated(spec, '2026-12-08T10:00:00Z');
    expect(await runGlobalSolve()).toMatchObject({ ok: true });
    const { r, seen, soFar } = await review();
    expect(r!.steelChecked).toBe(true);
    expect(r!.steelSheet!.checked).toBeGreaterThan(0);
    expect(soFar[0]!.steelChecked).toBeUndefined();
    expect(seen.some((n) => n.stage === 'concrete')).toBe(false);
    const sheet = steelSheets.sheet!;
    const given = await review({ sheet });
    expect(given.seen.some((n) => n.stage === 'steel')).toBe(false);
    expect(given.r!.steelSheet).toEqual(r!.steelSheet);
  }, 60_000);

  it('in Basic keeps to the general checks, which need no code', async () => {
    await building(0.4);
    uiStore.analysisMode = '3d';
    const { r, seen } = await review();
    expect(seen.map((n) => n.stage)).toEqual(['checks']);
    expect(r!.items.some((i) => i.key.startsWith('concrete-') || i.key.startsWith('steel-'))).toBe(false);
  }, 60_000);
});
