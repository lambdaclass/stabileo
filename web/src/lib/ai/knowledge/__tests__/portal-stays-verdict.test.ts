import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../../../store/index';
import { ensureLocale, setLocale, t } from '../../../i18n';
import { uiStore } from '../../../store';
import { modelStore } from '../../../store/model.svelte';
import { patchOwnDesignData } from '../../../store/design-data';
import { cutSettings, steelSheets } from '../../../store/steel-sheets.svelte';
import { verificationStore } from '../../../store/verification.svelte';
import { initSolver } from '../../../engine/wasm-solver';
import { pendingKind } from '../../../steel-sheets/missing';
import { pieceRuns, readFlange } from '../../../steel-sheets/bracing';
import { steelSheetDocuments } from '../../../steel-sheets/documents';
import { cutPiecesOf, piecesCsv, steelSheetsWorkbook } from '../../../steel-sheets/export';
import { cutList } from '../../../steel-sheets/cut-list';
import { buildSheet } from '../../../steel-sheets/sheet';
import { runGlobalSolve } from '../../../engine/live-calc';
import { steelCoverage, steelSheetItems } from '../../../review/senior-review';
import { passes, runComparison, takeOption, type OptionResult } from '../../../review/compare-run';
import { parseBrief } from '../brief';
import { asCompareSpec, knowledgeFor, rankedDigest, rankResults } from '../alternatives';
import { hasStays, staysSaving } from '../option-facts';
import { staysLines } from '../card-text';
import type { SteelSheetCode } from '../../../steel-sheets/codes';

beforeAll(async () => { await initSolver(); await ensureLocale('en'); setLocale('en'); });
beforeEach(() => { uiStore.analysisMode = 'pro'; modelStore.clear(); });

const BRIEF = { kind: 'shed', span_m: 16, length_m: 12, clear_height_m: 6, spacing_m: 6, live_load: 0.5, dead_load: 0.25, deflection: 300 };
const inCode = (code: SteelSheetCode) => patchOwnDesignData({ steelSheets: { ...(modelStore.model.designData?.steelSheets ?? {}), code } as never });
const rafters = () => [...modelStore.elements.values()].filter((e) => e.bracing?.bottom === 'stays').map((e) => e.id);

async function bothPortals(code: SteelSheetCode, more: Record<string, unknown> = {}) {
  inCode(code);
  const alts = knowledgeFor(parseBrief({ ...BRIEF, ...more })).alternatives.filter((a) => (a.call.input.truss as { kind?: string }).kind === 'rolledPortal');
  expect(alts.map((a) => hasStays(a.spec))).toEqual([false, true]);
  return { alts, results: await runComparison(asCompareSpec(alts, 300), () => {}) };
}

describe('a portal sized counting on stays nobody has designed', () => {
  let alts: Awaited<ReturnType<typeof bothPortals>>['alts'], free: OptionResult, stayed: OptionResult;

  it('is lighter and not verified, and its twin without them is what the comparison recommends', async () => {
    const both = await bothPortals('en1993-1-1');
    alts = both.alts;
    [free, stayed] = both.results as [OptionResult, OptionResult];
    expect(stayed.kg).toBeLessThan(0.9 * free.kg);
    expect([free, stayed].map((r) => [r.converged, r.pending > 0, r.unresolved.length])).toEqual([[true, false, 0], [false, true, 0]]);
    expect([passes(free), passes(stayed)]).toEqual([true, false]);
    const ranked = rankResults([free, stayed], 'weight');
    expect(ranked.map((r) => [r.index, r.sound])).toEqual([[0, true], [1, false]]);

    const saving = staysSaving(alts, [free, stayed])!;
    expect([saving.from, saving.to]).toEqual([free.perM2, stayed.perM2]);
    expect(staysSaving(alts, [stayed, free])).toBeNull();
    expect(staysSaving(alts, [free, { ...stayed, unsized: 'withheld' }])).toBeNull();
    const flexible = { ...stayed, deflection: { n: 286, limit: 300 } };
    for (const broken of [flexible, { ...stayed, deflectionUnread: true as const }, { ...stayed, unresolved: ['IPE 200'] }]) {
      expect(staysSaving(alts, [free, broken])).toBeNull();
      expect(staysLines(alts, [free, broken])).toEqual([]);
    }
    expect(staysSaving(alts, [{ ...free, deflection: { n: 286, limit: 300 } }, stayed])).toBeNull();
    expect(rankedDigest(alts, [free, flexible], rankResults([free, flexible], 'weight'), 'weight')).not.toContain('conditional on designing them');
    const [line] = staysLines(alts, [free, stayed]);
    expect(line).toContain(`from ${saving.from.toFixed(1)} to ${saving.to.toFixed(1)} kg/m²`);
    expect(line).toContain('once you design and detail them');
    const digest = rankedDigest(alts, [free, stayed], ranked, 'weight');
    expect(digest).toMatch(/1\. Solid-web portal: .*\n2\. Solid-web portal with stays at the purlins: .*could not verify/);
    expect(digest).toContain('conditional on designing them');
  }, 120_000);

  it('says why on the canvas, and verifies once the engineer states where the flange is held', async () => {
    inCode('en1993-1-1');
    await takeOption(stayed);
    const ids = rafters(), sheet = buildSheet('en1993-1-1'), held = sheet.groups.flatMap((g) => g.members).filter((m) => ids.includes(m.elementId));
    expect(held).toHaveLength(ids.length);
    for (const m of held) expect([m.verdict, pendingKind(m), m.reasons.map((r) => r.key), m.ratio! <= 1]).toEqual(['incomplete', 'stays', ['steelSheet.reason.assumedStays'], true]);
    expect(steelCoverage(sheet)).toMatchObject({ stays: ids.length, pending: ids.length, fail: 0 });
    expect(steelSheetItems(sheet).items.find((i) => i.key === 'steel-stays')).toMatchObject({ status: 'pending', elementIds: expect.arrayContaining(ids) });
    const run = pieceRuns(modelStore.model as never, ids)[0]!;
    expect(readFlange(run, (id) => modelStore.elements.get(id)?.bracing, 'bottom')).toEqual({ kind: 'stays' });

    const spacing = Math.max(...run.lengths);
    steelSheets.setBracing(ids, { bottom: (total: number) => ({ kind: 'points', at: Array.from({ length: Math.round(total / spacing) - 1 }, (_, k) => (k + 1) * spacing) }) });
    const stated = buildSheet('en1993-1-1');
    expect(steelCoverage(stated)).toMatchObject({ stays: 0, pending: 0, fail: 0 });
  }, 60_000);

  it('keeps the assumption when the supports change, and says it in the calculation report', async () => {
    inCode('en1993-1-1');
    await takeOption(stayed);
    const ids = rafters(), kinds = [...modelStore.supports.values()].map((x) => x.type), pinned = kinds[0] === 'pinned3d' ? 'fixed3d' : 'pinned3d';
    for (const id of [...modelStore.supports.keys()]) modelStore.updateSupport(id, { type: pinned });
    expect(rafters()).toEqual(ids);
    expect((await runGlobalSolve()).ok).toBe(true);
    const members = buildSheet('en1993-1-1').groups.flatMap((g) => g.members).filter((m) => ids.includes(m.elementId));
    for (const m of members) expect(m.verdict === 'fail' || m.reasons.some((r) => r.key === 'steelSheet.reason.assumedStays')).toBe(true);
    expect(steelSheetItems(buildSheet('en1993-1-1')).items.some((i) => i.key === 'steel-stays' || i.status === 'fail')).toBe(true);

    await takeOption(stayed);
    expect((await runGlobalSolve()).ok).toBe(true);
    await steelSheets.setCode('en1993-1-1');
    await steelSheets.verify();
    const documents = steelSheetDocuments('en')!;
    for (const id of ids) expect(documents.get(id)!.notes.join(' ')).toContain('stays');
  }, 60_000);

  it('is not verified under IS 800 either, where the twin without stays is what is recommended', async () => {
    const { results } = await bothPortals('is800-2007'), [plain, counting] = results as [OptionResult, OptionResult];
    expect(counting.kg).toBeLessThan(0.9 * plain.kg);
    expect([passes(plain), passes(counting), plain.pending, counting.pending > 0]).toEqual([true, false, 0, true]);
    expect(rankResults([plain, counting], 'weight').map((r) => [r.index, r.sound])).toEqual([[0, true], [1, false]]);
  }, 120_000);

  it('takes the assumption with it in the files the sheet is exported to, and only on the pieces that count on it', async () => {
    inCode('en1993-1-1');
    await takeOption(stayed);
    const { pieces } = buildSheet('en1993-1-1'), said = t('steelSheet.reason.assumedStays'), settings = cutSettings();
    const counting = pieces.filter((p) => p.members.some((m) => rafters().includes(m.elementId)));
    const book = steelSheetsWorkbook(pieces, new Map(), cutList(cutPiecesOf(pieces, t), settings), { ...settings, round: 0 }, t, (v) => v);
    const verdicts = book[1]!.rows.slice(1).map((r) => String(r.at(-1)));
    expect(counting.length).toBeGreaterThan(0);
    expect(verdicts.filter((v) => v === `incomplete. ${said}`)).toHaveLength(counting.length);
    expect(verdicts.filter((v) => v !== `incomplete. ${said}`)).toEqual(expect.arrayContaining(['ok']));
    expect(piecesCsv(pieces, 'column', new Map(), t, (v) => v)).not.toContain(said);

    await takeOption(free);
    expect(piecesCsv(buildSheet('en1993-1-1').pieces, 'beam', new Map(), t, (v) => v)).not.toContain(said);
  }, 60_000);

  it('is held in the design table of CIRSOC 301 too, whatever the analysis, and a member that fails still fails', async () => {
    await takeOption(stayed);
    inCode('cirsoc301-2018');
    const ids = rafters();
    buildSheet('cirsoc301-2018');
    const read = () => {
      const rows = [...verificationStore.steel].filter((v) => ids.includes(v.elementId));
      expect(rows).toHaveLength(ids.length);
      for (const v of rows) expect((v as { engineRecheck?: { certifiedOk: boolean } }).engineRecheck?.certifiedOk).toBe(false);
      return new Set(rows.map((v) => `${v.overallStatus} ${(v.notEvaluated ?? []).some((n) => n.key === 'steelSheet.reason.assumedStays')}`));
    };
    expect(read()).toEqual(new Set(['held true']));

    for (const id of ids) modelStore.addDistributedLoad3D(id, 0, 0, -200, -200, undefined, undefined, modelStore.loadCases[0]!.id);
    expect((await runGlobalSolve()).ok).toBe(true);
    buildSheet('cirsoc301-2018');
    expect(read()).toEqual(new Set(['fail false']));
  }, 60_000);
});
