import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { runGlobalSolve } from '../../../engine/live-calc';
import { buildProReportData } from '../../../engine/pro-report-inputs';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../../data/steel-profiles';
import { initSolver } from '../../../engine/wasm-solver';
import { i18n, tp } from '../../../i18n';
import { translatorAt } from '../../../i18n/engine-text';
import { draftBuilding } from '../../../pro/ai-building/draft';
import { parseBuildingSpec } from '../../../pro/ai-building/spec';
import { modelStore, uiStore } from '../../../store';
import { combinationGaps, combinationsHold } from '../../../store/combination-gaps.svelte';
import { memoriaInput } from '../../../store/memoria-inputs';
import { clearSheets } from '../../../store/rc-sheets-view.svelte';
import { setWorkingCountry } from '../../../store/working-country';
import { parseAppCall } from '../../capabilities/app-tool';
import { runReview } from '../../flow/review-run';
import { checksContext } from '../../review-risk';
import { selectionContext } from '../../selection-context';
import { seniorReviewWithSheet } from '../../../review/senior-review';
import { appFollowUp, commandDocs, runApp } from '..';

const host = { draft: false, apply: vi.fn(async () => ({ ok: true })), discard: vi.fn() };
const call = () => parseAppCall({ steps: ['design_concrete'], then: 'say what verifies' }, commandDocs());
const steelCall = (step: string) => parseAppCall({ steps: [step], then: 'say what verifies' }, commandDocs());
const reviewed = async () => (await runReview({ signal: new AbortController().signal, still: () => true, tell: () => {} }))!.items;

async function building(): Promise<void> {
  const columns = [0, 1].flatMap((i) => [[i, 0], [i, 1]]);
  const beams = [...[0, 1].map((j) => ({ from: [0, j], to: [1, j] })), ...[0, 1].map((i) => ({ from: [i, 0], to: [i, 1] }))];
  draftBuilding(parseBuildingSpec({
    axes_x: [0, 5], axes_y: [0, 5],
    levels: [{ name: 'PB', elevation: 0 }, ...[3, 6].map((elevation, k) => ({ name: `P${k + 1}`, elevation, columns, beams, slabs: [[0, 0]] }))],
    column_section: { b: 0.4, h: 0.4 }, beam_section: { b: 0.2, h: 0.5 }, slab_thickness: 0.14, dead_load: 2, live_load: 2,
  }));
}
const removeAll = () => { for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id); };
const solve = async () => expect(await runGlobalSolve({ force: true })).toMatchObject({ ok: true });

beforeAll(async () => { await initSolver(); });
beforeEach(() => { i18n.locale = 'es'; setWorkingCountry('AR'); uiStore.analysisMode = 'pro'; modelStore.clear(); });
afterEach(() => { clearSheets(); setWorkingCountry('AR'); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('a building that would verify, with nothing factored', { timeout: 120_000 }, () => {
  it('is told to the assistant and to the reader as not confirmed, never as verified', async () => {
    await building();
    removeAll();
    await solve();
    const report = await runApp(call(), host, () => true), d = report.done[0]!.data as Record<string, unknown> & { worst?: Array<{ status: string }> };
    expect(report.done[0]!.ok).toBe(true);
    expect(d.verify).toBe(0);
    expect(d.provisional).toBeGreaterThan(0);
    expect(d.notConfirmed).toContain(combinationsHold()!);
    expect((d.worst ?? []).map((w) => w.status)).not.toContain('ok');
    expect(d.notice).toBeTruthy();
    expect(appFollowUp(call(), report)).toContain('nothing in this model can be said to verify');

    const items = await reviewed();
    expect(items.find((i) => i.key === 'combinations-none')).toMatchObject({ status: 'pending' });
    expect(items.filter((i) => /^(steel|concrete|sheet-.+)-ok$/.test(i.key)).map((i) => i.status)).toEqual(['pending']);
    expect(checksContext(items)).toContain('never state that the structure is verified');

    const input = memoriaInput(tp as never, 'es');
    expect(input.actions.unproven).toBe(combinationsHold());
    const read = input.elements.filter((e) => e.rows.length);
    expect(read.every((e) => e.heldBy?.includes(tp('verdict.hold.combinations')))).toBe(true);
    expect(buildProReportData({ t: translatorAt('es'), config: {} as never })!.combinationsUnproven).toBe(combinationsHold());
  });

  it('says it verifies once the code’s combinations are in and it does', async () => {
    await building();
    await solve();
    expect(combinationGaps()).toEqual([]);
    const d = (await runApp(call(), host, () => true)).done[0]!.data!;
    expect(d.verify).toBeGreaterThan(0);
    expect(d.notConfirmed).toBeUndefined();
    expect((await reviewed()).filter((i) => i.key.startsWith('combinations-'))).toEqual([]);
    expect(memoriaInput(tp as never, 'es').actions.unproven).toBeUndefined();
  });

  it('a case added afterwards that the code has no combination for is said once, and nothing verifies', async () => {
    await building();
    const id = modelStore.addLoadCase('Impacto', 'I'), beam = [...modelStore.elements.keys()].at(-1)!;
    modelStore.addDistributedLoad3D(beam, 0, 0, -5, -5, undefined, undefined, id);
    await solve();
    const items = await reviewed();
    expect(items.filter((i) => i.title.includes('Impacto')).map((i) => [i.key, i.status])).toEqual([['combinations-uncombined', 'pending']]);
    expect(items.filter((i) => i.key.endsWith('-ok') && i.status === 'ok')).toEqual([]);
    expect((await runApp(call(), host, () => true)).done[0]!.data).toMatchObject({ verify: 0, notConfirmed: expect.stringContaining('Impacto') });
  });

  it('where the project’s code asks for more than the starting combinations give', async () => {
    setWorkingCountry('IN');
    modelStore.clear();
    await building();
    await solve();
    const items = await reviewed();
    expect(items.find((i) => i.key === 'combinations-missing')?.title).toContain('1.5 D + 1.5 L');
    expect(items.find((i) => i.key === 'concrete-ok')?.status ?? 'pending').toBe('pending');
    expect((await runApp(call(), host, () => true)).done[0]!.data!.verify).toBe(0);
  });

  it('steel checked, sized or made lighter under every load at factor 1 is not said to verify either', async () => {
    const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235, fu: 360 } as never);
    const section = modelStore.addSection({ name: 'IPE 300', profileFamily: 'IPE', ...profileToSectionFull(PROFILE_FAMILIES.IPE.find((p) => p.name === 'IPE 300')!) } as never);
    const at = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
    for (const [i, j] of [[0, 1], [1, 2], [3, 2]] as const) {
      const id = modelStore.addElement(at[i]!, at[j]!, 'frame');
      modelStore.updateElementMaterial(id, steel); modelStore.updateElementSection(id, section);
      if (i === 1) modelStore.addDistributedLoad3D(id, 0, 0, -3, -3, undefined, undefined, 1);
    }
    for (const i of [0, 3]) modelStore.addSupport(at[i]!, 'fixed3d');
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    await solve();
    expect((await runApp(steelCall('check_steel'), host, () => true)).done[0]!.data!.verify).toBeGreaterThan(0);
    uiStore.setSelection(new Set(), new Set([2]));
    expect(selectionContext()!.members[0]!.steel).toMatchObject({ state: 'checked', verdict: 'ok' });
    removeAll();
    await solve();
    for (const step of ['check_steel', 'size_steel', 'lighten_steel']) {
      const done = (await runApp(steelCall(step), host, () => true)).done[0]!, d = done.data as { verify?: number; notConfirmed?: string; worst?: Array<{ status: string }> };
      expect(done.ok, step).toBe(true);
      expect(d.verify ?? 0, step).toBe(0);
      expect(d.notConfirmed, step).toContain(combinationsHold()!);
      expect((d.worst ?? []).map((w) => w.status), step).not.toContain('ok');
      expect(selectionContext()!.members[0]!.steel, step).toMatchObject({ state: 'pending' });
    }
    uiStore.setSelection(new Set(), new Set());
    expect((await seniorReviewWithSheet()).items.filter((i) => i.key.endsWith('-ok') && i.status === 'ok')).toEqual([]);
    expect((await reviewed()).find((i) => i.key === 'steel-ok')?.status ?? 'pending').toBe('pending');
  });
});
