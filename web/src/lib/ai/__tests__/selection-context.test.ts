import { describe, it, expect, beforeAll, vi } from 'vitest';
import { parseShed } from '../capabilities/parametric';
import { placeGenerated } from '../generated-place';
import { selectionContext, selectionSection } from '../selection-context';
import { buildPromptParts } from '../capabilities/build-model';
import { buildModelContext } from '../client';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { STEEL_SHEET_CODES } from '../../steel-sheets/codes';
import type { SteelSheet } from '../../steel-sheets/sheet';

const checks = vi.hoisted(() => ({ n: 0 }));
vi.mock('../../engine/verification-service', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../engine/verification-service')>();
  return { ...real, checkSteelMember: (...a: Parameters<typeof real.checkSteelMember>) => { checks.n++; return real.checkSteelMember(...a); } };
});

beforeAll(async () => { await initSolver(); });

async function shed() {
  uiStore.analysisMode = 'pro';
  modelStore.clear(); historyStore.clear(); steelSheets.clear();
  const { spec, topology } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
  placeGenerated(spec, '2026-12-08T10:00:00Z');
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  const ids = [...modelStore.elements.keys()].sort((a, b) => a - b);
  return { column: ids[topology.members.findIndex((m) => m.role === 'column')]!, purlin: ids[topology.members.findIndex((m) => m.role === 'purlin')]! };
}

const read = () => { const before = checks.n; const s = selectionContext(); expect(checks.n).toBe(before); return s!; };

describe('what the AI reads of the selection', () => {
  it('each selected member as it is and as it works, in the request\'s context', { timeout: 120_000 }, async () => {
    const { column, purlin } = await shed();
    uiStore.setSelection(new Set(), new Set());
    expect(selectionContext()).toBeNull();
    uiStore.setSelection(new Set(), new Set([column, purlin]));
    const s = read();
    expect(s.members.map((m) => m.id).sort((a, b) => a - b)).toEqual([column, purlin].sort((a, b) => a - b));
    const col = s.members.find((m) => m.id === column)!;
    expect(col.length).toBeCloseTo(6, 6);
    expect(col.forces!.nMin).toBeLessThan(0);
    const text = selectionSection(s);
    expect(text).toContain(`member ${column}:`);
    const { system, context } = buildPromptParts('es', '3d', { ...buildModelContext(modelStore as never), selection: s });
    expect(context).toContain('SELECTED');
    expect(system).not.toContain('SELECTED');
  });

  it('a steel member with no current steel sheet is not verified: no ratio, no code named, the sheet\'s action offered', { timeout: 120_000 }, async () => {
    const { column } = await shed();
    uiStore.setSelection(new Set(), new Set([column]));
    const s = read();
    expect(s.members[0]!.steel).toEqual({ state: 'unchecked', outOfDate: false });
    const text = selectionSection(s);
    expect(text).not.toMatch(/ratio\s*\d/);
    expect(text).not.toContain('CIRSOC 301');
    expect(text).toContain('not verified with the steel sheet');
    expect(text).toContain('Check profiles with the steel sheet');
    const { context } = buildPromptParts('es', '3d', { ...buildModelContext(modelStore as never), selection: s });
    expect(context).not.toMatch(/ratio \d/);
  });

  it('a member on the current sheet is read as the sheet read it, in the sheet\'s code; an edit since makes it unverified again', { timeout: 180_000 }, async () => {
    const { column } = await shed();
    await steelSheets.verify();
    const sheet = steelSheets.sheet!;
    const read1 = sheet.groups.flatMap((g) => g.members);
    const member = read1.find((m) => (m.verdict === 'ok' || m.verdict === 'fail') && m.ratio !== null)!;
    const held = read1.find((m) => m.elementId === column)!;
    uiStore.setSelection(new Set(), new Set([member.elementId, column]));
    const s = read();
    expect(s.members.find((m) => m.id === member.elementId)!.steel).toMatchObject({ state: 'checked', code: 'cirsoc301-2018', verdict: member.verdict, ratio: Math.round(member.ratio! * 1000) / 1000 });
    expect(selectionSection(s)).toContain(`steel sheet, ${STEEL_SHEET_CODES['cirsoc301-2018'].name}: ratio ${Math.round(member.ratio! * 1000) / 1000}`);
    if (held.verdict !== 'ok' && held.verdict !== 'fail') expect(s.members.find((m) => m.id === column)!.steel).toMatchObject({ state: 'pending', code: 'cirsoc301-2018' });

    await steelSheets.setCode('en1993-1-1');
    const ec = steelSheets.sheet!.groups.flatMap((g) => g.members).find((m) => m.elementId === member.elementId)!;
    const t = selectionSection(read());
    expect(t).toContain(STEEL_SHEET_CODES['en1993-1-1'].name);
    expect(t).not.toContain('CIRSOC 301');
    if (ec.ratio !== null && (ec.verdict === 'ok' || ec.verdict === 'fail')) expect(t).toContain(`ratio ${Math.round(ec.ratio * 1000) / 1000}`);

    const n0 = modelStore.nodes.get([...modelStore.nodes.keys()][0]!)!;
    modelStore.updateNode(n0.id, n0.x + 0.01, n0.y, n0.z);
    expect(steelSheets.outOfDate).toBe(true);
    const stale = read();
    expect(stale.members.find((m) => m.id === member.elementId)!.steel).toEqual({ state: 'unchecked', outOfDate: true });
    expect(selectionSection(stale)).toContain('out of date');
  });

  it('a member the sheet holds back is pending with its reason; one it leaves out says so; neither gets a ratio', { timeout: 120_000 }, async () => {
    const { column, purlin } = await shed();
    const fake: SteelSheet = {
      code: 'cirsoc301-2018', pieces: [], counts: { ok: 0, fail: 0, incomplete: 1, skipped: 0 },
      groups: [{ key: 'g1', sectionId: 1, elementIds: [column], members: [{ elementId: column, rows: [], ratio: 0.42, verdict: 'incomplete', reasonKeys: ['c301.refuse.endsMissing'], reasons: [{ key: 'c301.refuse.endsMissing' }] }], ratio: 0.42, verdict: 'incomplete' } as never],
    };
    uiStore.setSelection(new Set(), new Set([column, purlin]));
    const s = selectionContext({ sheet: fake, outOfDate: false })!;
    expect(s.members.find((m) => m.id === column)!.steel).toEqual({ state: 'pending', code: 'cirsoc301-2018', reason: 'data' });
    expect(s.members.find((m) => m.id === purlin)!.steel).toEqual({ state: 'unchecked', outOfDate: false });
    const text = selectionSection(s);
    expect(text).not.toContain('0.42');
    expect(text).toContain('pending: project data to declare');
  });

  it('a reinforced-concrete member is not verified here: its design is the RC sheet\'s, and no ratio is given', { timeout: 60_000 }, async () => {
    uiStore.analysisMode = 'pro';
    modelStore.clear(); historyStore.clear(); steelSheets.clear();
    const mid = modelStore.addMaterial({ name: 'H-25', e: 30000, nu: 0.2, rho: 25, fy: 25 } as never);
    const sid = modelStore.addSection({ name: 'V 20x50', a: 0.1, iz: 0.0021, iy: 0.00033, j: 0.0011, b: 0.2, h: 0.5, shape: 'rect' } as never);
    const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(5, 0, 0);
    const id = modelStore.addElement(a, b, 'frame');
    modelStore.updateElementSection(id, sid); modelStore.updateElementMaterial(id, mid);
    uiStore.setSelection(new Set(), new Set([id]));
    const s = read();
    expect(s.members[0]!.steel).toBeUndefined();
    expect(s.members[0]!.concrete).toBe(true);
    const text = selectionSection(s);
    expect(text).toContain('reinforced concrete: its design is done in the RC sheet');
    expect(text).not.toMatch(/ratio\s*\d/);
  });
});
