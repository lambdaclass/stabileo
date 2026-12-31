import { confirmWindByHand, useCodeCombinations } from '../../../store/code-combinations';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { FAMILY_STACKS } from '../../../codes/families/stacks';
import { runGlobalSolve } from '../../../engine/live-calc';
import { initSolver } from '../../../engine/wasm-solver';
import { t } from '../../../i18n';
import { historyStore, modelStore, resultsStore, uiStore } from '../../../store';
import { stateBasis } from '../../../store/basis-input';
import { designData } from '../../../store/design-data';
import { fireChecks } from '../../../store/fire';
import { regulationsStore } from '../../../store/regulations.svelte';
import { steelSheets } from '../../../store/steel-sheets.svelte';
import { STEEL_SHEET_CODES } from '../../../steel-sheets/codes';
import { parseAppCall } from '../../capabilities/app-tool';
import { MAX_APP_TURNS, runAppTurn } from '../../app-turn';
import { runReview } from '../../flow/review-run';
import { heldSaid } from '../pro';
import { commandDocs, runApp } from '..';

const written = vi.hoisted(() => ({ files: [] as Array<{ filename: string; sheets: string[] }> }));
vi.mock('../../../export/excel', () => ({ exportToExcel: async (o: { filename: string; extraSheets?: Array<{ name: string }> }) => { written.files.push({ filename: o.filename, sheets: (o.extraSheets ?? []).map((s) => s.name) }); return true; } }));

const host = { draft: false, apply: async () => ({ ok: true }), discard: () => {} };
const run = async (command: string, settings?: unknown) => (await runApp(parseAppCall({ steps: [settings ? { command, settings } : command] }, commandDocs()), host, () => true)).done[0]!;
const brazil = () => { regulationsStore.requestStack(FAMILY_STACKS.brazil); regulationsStore.applyPending('loadRegulation'); };
/** What the app does when the model changes under its results: they are dropped. */
const edited = () => resultsStore.clear();

/** A steel portal under 10 kN/m: two posts and a beam, each one a member. */
async function portal(family: 'brazil' | 'cirsoc' = 'cirsoc') {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); steelSheets.clear();
  if (family === 'brazil') brazil();
  const steel = modelStore.addMaterial({ name: 'F-36', e: 200000, nu: 0.3, rho: 78.5, fy: 355, fu: 500 } as never);
  const light = modelStore.addSection({ name: 'IPE 200', a: 0.00285, iy: 1.943e-5, iz: 1.42e-6, j: 6.98e-8, b: 0.1, h: 0.2, tw: 0.0056, tf: 0.0085, shape: 'I' } as never);
  const heavy = modelStore.addSection({ name: 'IPE 400', a: 0.00845, iy: 2.313e-4, iz: 1.318e-5, j: 5.11e-7, b: 0.18, h: 0.4, tw: 0.0086, tf: 0.0135, shape: 'I' } as never);
  const n = [[0, 0], [0, 3], [5, 3], [5, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!));
  const ids = ([[0, 1], [1, 2], [3, 2]] as const).map(([i, j]) => {
    const e = modelStore.addElement(n[i]!, n[j]!, 'frame');
    modelStore.updateElementMaterial(e, steel); modelStore.updateElementSection(e, light);
    return e;
  });
  modelStore.addSupport(n[0]!, 'fixed3d'); modelStore.addSupport(n[3]!, 'fixed3d');
  modelStore.addDistributedLoad3D(ids[1]!, 0, 0, -10, -10, undefined, undefined, modelStore.loadCases[0]!.id);
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  historyStore.clear();
  return { beam: ids[1]!, light, heavy };
}

type Steel = { code: string; verify: number; fail: number; notVerified: number; members: number; combinations: number; analysis: string; notVerifiedWhy?: string[]; worst: Array<{ member: number; profile: string; ratio: number; governs?: string }> };
const steelOf = async () => { const r = await run('check_steel'); expect(r, JSON.stringify(r)).toMatchObject({ ok: true }); return r.data as Steel; };

beforeAll(async () => { await initSolver(); });
beforeEach(() => { uiStore.analysisMode = 'pro'; written.files.length = 0; });
afterEach(() => { steelSheets.clear(); modelStore.clear(); uiStore.analysisMode = '3d'; });

describe('a reading is of the model as it is now, and says what it stands on', () => {
  it('after a section changes the steel is not read on the solve it had, and once solved again it is read with the new section', async () => {
    const { beam, heavy } = await portal();
    const before = await steelOf();
    const was = before.worst.find((w) => w.member === beam)!;
    expect(was).toMatchObject({ profile: 'IPE 200' });
    expect(was.governs).toBeTruthy();
    modelStore.updateElementSection(beam, heavy); edited();
    expect(steelSheets.outOfDate).toBe(true);
    const unsolved = await run('check_steel');
    expect(unsolved.ok).toBe(false);
    expect(JSON.stringify(unsolved)).not.toContain('IPE 200');
    expect(await run('solve')).toMatchObject({ ok: true });
    const after = await steelOf(), now = after.worst.find((w) => w.member === beam)!;
    expect(now.profile).toBe('IPE 400');
    expect(now.ratio).toBeLessThan(was.ratio);
    expect(now.ratio).toBe(steelSheets.sheet!.groups.flatMap((g) => g.members).find((m) => m.elementId === beam)!.ratio);
  });

  it.each([
    ['a load', (p: { beam: number }) => { modelStore.addDistributedLoad3D(p.beam, 0, 0, -30, -30, undefined, undefined, modelStore.loadCases[0]!.id); }],
    ['a support', () => { const s = [...modelStore.supports.values()][0]!; modelStore.removeSupport(s.id); modelStore.addSupport(s.nodeId, 'pinned3d'); }],
  ])('after %s changes, the reading before it is not given again', async (_what, change) => {
    const p = await portal();
    await steelOf();
    const read = steelSheets.sheet, solve = resultsStore.results3D;
    change(p); edited();
    expect((await run('check_steel')).ok).toBe(false);
    expect(await run('solve')).toMatchObject({ ok: true });
    await steelOf();
    expect(resultsStore.results3D).not.toBe(solve);
    expect(steelSheets.sheet).not.toBe(read);
    expect(steelSheets.outOfDate).toBe(false);
  });

  it('after the steel code changes, the reading names the new one', async () => {
    await portal();
    expect((await steelOf()).code).toBe('cirsoc301-2018');
    expect(await run('use_codes', { steel: 'aisc360-22' })).toMatchObject({ ok: true });
    expect((await steelOf()).code).toBe('aisc360-22');
    historyStore.undo();
    expect(steelSheets.sheet === null || steelSheets.outOfDate || steelSheets.codeChanged || steelSheets.sheet.code === steelSheets.code).toBe(true);
    expect((await steelOf()).code).toBe(steelSheets.code);
  });

  it('the codes of a country bring its annex to the Eurocodes, from another country\'s and from another family', async () => {
    const annex = () => (regulationsStore.roles.basis.settings as { codeInput?: { annex?: string } } | undefined)?.codeInput?.annex;
    await portal();
    regulationsStore.requestStack(FAMILY_STACKS.eurocode); regulationsStore.applyPending('loadRegulation');
    stateBasis({ annex: 'CZ' });
    expect(await run('use_codes', { country: 'ES' })).toMatchObject({ ok: true });
    expect(annex()).toBe('ES');
    regulationsStore.requestStack(FAMILY_STACKS.cirsoc); regulationsStore.applyPending('loadRegulation');
    expect(await run('use_codes', { country: 'IT' })).toMatchObject({ ok: true });
    regulationsStore.applyPending('loadRegulation');
    expect([regulationsStore.roles.basis.adapterId, annex()]).toEqual(['en1990', 'IT']);
    expect(await run('use_codes', { family: 'eurocode' })).toMatchObject({ ok: true });
    expect(annex()).toBe('IT');
  });

  it('members held back are not verified, with why and what the reading stands on', async () => {
    await portal('brazil');
    const read = await steelOf();
    expect(read.code).toBe('nbr8800-2024');
    expect(read.verify + read.fail + read.notVerified).toBe(read.members);
    expect(read.analysis).toBe('first order');
    if (read.notVerified) expect(read.notVerifiedWhy!.join(' ')).toMatch(/second-order|data|scope|left out|another reason/);
    else expect(read.notVerifiedWhy).toBeUndefined();
    const sized = await run('size_steel');
    expect(sized).toMatchObject({ ok: true });
    const ended = (sized.data as { ended: string }).ended;
    expect(ended).not.toMatch(/^ai\./);
    if ((sized.data as Steel).notVerified) expect(ended).not.toBe('no profile fails');
  });

  it('what it says to do for the members held for second order is what lets the sheet read them', async () => {
    await portal('brazil');
    useCodeCombinations(); confirmWindByHand(); edited();
    expect(await run('solve')).toMatchObject({ ok: true });
    const held = await steelOf();
    const why = (held.notVerifiedWhy ?? []).find((w) => w.includes('second-order'));
    expect(why, JSON.stringify(held)).toContain('perCombination to pdelta with edit_model');
    modelStore.setAnalysis({ ...(modelStore.analysis ?? {}), perCombination: 'pdelta' } as never); edited();
    expect(await run('solve')).toMatchObject({ ok: true });
    const read = await steelOf();
    expect(read.analysis).toBe('second order (P-Δ)');
    expect((read.notVerifiedWhy ?? []).filter((w) => w.includes('second-order'))).toEqual([]);
    expect(read.verify + read.fail).toBeGreaterThan(held.verify + held.fail);
  });

  it('the chat, the review and the workbook read one steel sheet, before and after the code changes', async () => {
    await portal();
    for (const code of ['cirsoc301-2018', 'aisc360-22'] as const) {
      if (steelSheets.code !== code) expect(await run('use_codes', { steel: code })).toMatchObject({ ok: true });
      const chat = await steelOf();
      const review = (await runReview({ signal: new AbortController().signal, still: () => true, tell: () => {} }))!;
      const sheet = steelSheets.sheet!, ratios = sheet.groups.flatMap((g) => g.members.map((m) => m.ratio ?? 0));
      expect(sheet.code).toBe(code);
      expect(chat.code).toBe(code);
      expect(chat.worst[0]!.ratio).toBe(Math.max(...ratios));
      expect(review.utilization!.ratio).toBe(Math.max(...sheet.groups.map((g) => g.ratio ?? 0)));
      expect(review.steelSheet).toMatchObject({ code: STEEL_SHEET_CODES[code].name, checked: chat.verify + chat.fail, total: chat.members });
      const before = written.files.length;
      expect(await run('export_sheet', { sheet: 'steel' })).toMatchObject({ ok: true });
      expect(written.files).toHaveLength(before + 1);
      expect(steelSheets.sheet).toBe(sheet);
    }
  });

  it('a reading is told to the assistant even when it asked for nothing after the steps, and a step that only shows is not', async () => {
    await portal();
    const chat = { shown: true, messages: [] as Array<{ text: string }> };
    const said = await runAppTurn(chat as never, parseAppCall({ steps: ['check_steel'] }, commandDocs()), host, 0);
    expect(said).toContain('- check_steel: done {"code":"cirsoc301-2018"');
    expect(said).toContain('tell the person what came out');
    expect(await runAppTurn(chat as never, parseAppCall({ steps: [{ command: 'show_on_canvas', settings: { what: 'grid', on: true } }] }, commandDocs()), host, 0)).toBeNull();
    expect(await runAppTurn(chat as never, parseAppCall({ steps: [{ command: 'set_fire', settings: { rMinutes: 30 } }] }, commandDocs()), host, 0)).toBeNull();
    expect(await runAppTurn(chat as never, parseAppCall({ steps: [{ command: 'check_sheet', settings: { sheet: 'fire' } }] }, commandDocs()), host, 0)).toContain('"sheet":"fire"');
    expect((chat.messages as Array<{ text: string; detail?: string }>).filter((m) => m.detail === t('rcSheets.testingNotice')).map((m) => m.text)).toEqual([expect.stringContaining(t('steelSheet.cmd')), expect.stringContaining(t('otherSheet.cmd'))]);
    expect(await runAppTurn(chat as never, parseAppCall({ steps: ['design_joints'] }, commandDocs()), host, 0)).toContain('- design_joints: done {"joints":');
    expect((chat.messages as Array<{ text: string; detail?: string }>).at(-1)).toMatchObject({ text: expect.stringContaining(t('desk.tab.joint')), detail: t('rcSheets.testingNotice') });
    const last = await runAppTurn(chat as never, parseAppCall({ steps: ['check_steel'], then: 'say it' }, commandDocs()), host, MAX_APP_TURNS - 1);
    expect(last).toContain('This was the last round of steps');
    expect(await runAppTurn(chat as never, parseAppCall({ steps: ['check_steel'], then: 'say it' }, commandDocs()), host, MAX_APP_TURNS)).toBeNull();
  });

  it('a composite spec wrapped in its kind is read as the spec', async () => {
    const { beam } = await portal();
    expect(await run('set_composite', { where: { ids: [beam] }, as: 'beam', with: { beam: { fc: 30, bEff: 1.5, tc: 0.12 } } })).toMatchObject({ ok: true, data: { members: 1 } });
    expect(modelStore.elements.get(beam)).toMatchObject({ composite: { kind: 'beam', fc: 30, bEff: 1.5, tc: 0.12 } });
  });

  it('a reason the sheet gains for holding members back is told by its name, with its count', () => {
    expect(heldSaid({ ok: 3, fail: 1, secondOrder: 2, data: 0, scope: 0, stays: 4, excluded: 0, other: 0, total: 10, pending: 6 })).toEqual([
      expect.stringMatching(/^2 need second-order moments/), '4 are held (stays): steelSheets shows why',
    ]);
  });

  it('fire is read at the ratio of the steel sheet without the steel having been asked for first', async () => {
    const { beam } = await portal();
    expect(steelSheets.sheet).toBeNull();
    expect(await run('set_fire', { rMinutes: 30, exposure: 3 })).toMatchObject({ ok: true });
    const read = await run('check_sheet', { sheet: 'fire' });
    expect(read).toMatchObject({ ok: true });
    expect(steelSheets.sheet).not.toBeNull();
    const steel = fireChecks().filter((c) => c.family === 'steel');
    expect(steel.map((c) => c.elementId)).toContain(beam);
    expect((read.data as { elements: number }).elements).toBe(fireChecks().length);
    expect((read.data as { analysis: string; combinations: number })).toMatchObject({ analysis: 'first order' });
  });

  it('a floor read while the project is left answers nothing and writes nothing on the one that came', async () => {
    await portal('brazil');
    const running = run('check_floor_vibration', { settings: { tc: 0.08 } });
    modelStore.clear();
    expect(await running).toMatchObject({ ok: false });
    expect(designData().steelSheets?.vibration ?? {}).toEqual({});
  });

  it('each sheet downloads as its own workbook, the steel read first when it is not the current one', async () => {
    await portal();
    expect(await run('export_sheet', { sheet: 'steel' })).toMatchObject({ ok: true });
    expect(written.files).toHaveLength(1);
    expect(written.files[0]!.filename).toContain(t('steelSheet.fileName'));
    expect(written.files[0]!.sheets.length).toBeGreaterThan(0);
    expect(await run('export_sheet', { sheet: 'concrete' })).toMatchObject({ ok: false, error: expect.stringContaining('design_concrete') });
    edited();
    expect(await run('export_sheet', { sheet: 'steel' })).toMatchObject({ ok: false, error: t('ai.app.needsResults') });
    expect(written.files).toHaveLength(1);
  });
});
