import { describe, it, expect, beforeAll, afterEach, vi } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseShed } from '../capabilities/parametric';
import { parseCompare } from '../capabilities/compare';
import { placeGenerated } from '../generated-place';
import { selectionContext, selectionSection } from '../selection-context';
import { buildPromptParts } from '../capabilities/build-model';
import { buildModelContext } from '../client';
import { modelDigest } from '../model-digest';
import { correctSteelRun, verifySteelRun } from '../steel-run';
import { seniorReview, withSteelSheet } from '../../review/senior-review';
import { runComparison } from '../../review/compare-run';
import { modelStore } from '../../store/model.svelte';
import { historyStore } from '../../store/history.svelte';
import { uiStore } from '../../store';
import '../../store/index';
import { verificationStore } from '../../store/verification.svelte';
import { designRunStore } from '../../store/design-run.svelte';
import { steelSheets } from '../../store/steel-sheets.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { runGlobalSolve } from '../../engine/live-calc';
import { plainDeepCopy } from '../../utils/plain-deep-copy';

const watch = vi.hoisted(() => ({ on: false, calls: [] as string[] }));

function watched<T extends object>(name: string, target: T, only?: readonly string[], except: readonly string[] = []): T {
  return new Proxy(target, {
    get(t, p, r) {
      const v = Reflect.get(t, p, r);
      if (watch.on && typeof p === 'string' && (!only || only.includes(p)) && !except.includes(p)) watch.calls.push(`${name}.${p}`);
      return typeof v === 'function' ? v.bind(t) : v;
    },
  });
}

function wrapped<M extends Record<string, unknown>>(name: string, real: M, keys: readonly string[]): M {
  const out: Record<string, unknown> = { ...real };
  for (const k of keys) {
    const f = real[k] as (...a: unknown[]) => unknown;
    out[k] = (...a: unknown[]) => { if (watch.on) watch.calls.push(`${name}.${k}`); return f(...a); };
  }
  return out as M;
}

vi.mock('../../store/steel-optimise.svelte', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../store/steel-optimise.svelte')>();
  return { ...real, steelOptimise: watched('steelOptimise', real.steelOptimise) };
});
vi.mock('../../engine/steel/profile-optimise', async (importOriginal) => wrapped('profileOptimise', await importOriginal<Record<string, unknown>>(), ['lightestPassing', 'verdictFor', 'seriesVerdicts']));
vi.mock('../../store/design-desk', async (importOriginal) => wrapped('designDesk', await importOriginal<Record<string, unknown>>(), ['designEverything', 'designMembers', 'deskMembers', 'finalReport', 'undesignedMembers']));
vi.mock('../../store/design-resize', async (importOriginal) => wrapped('designResize', await importOriginal<Record<string, unknown>>(), ['designWithResizing', 'plannedGrowth', 'applyGrowth']));
vi.mock('../../pro/design-navigation', async (importOriginal) => wrapped('designNavigation', await importOriginal<Record<string, unknown>>(), ['openDeskAt', 'designTabFor', 'syncDeskWithTab', 'syncTabWithDesk', 'leaveDesign']));
vi.mock('../../store/design-run.svelte', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../store/design-run.svelte')>();
  return { ...real, designRunStore: watched('designRunStore', real.designRunStore, undefined, ['manualOverrides', 'manualProvenanceKnown', 'hydrateManual', 'resetMarks']) };
});
vi.mock('../../store/verification.svelte', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../store/verification.svelte')>();
  return { ...real, verificationStore: watched('verificationStore', real.verificationStore, ['design', 'designMap', 'designSummary', 'concrete', 'concreteMap', 'outcomeFor', 'localStatus', 'steel', 'steelMap']) };
});

const always = () => true;
const OLD = { elementType: 'column', sectionName: 'old', codeId: 'cirsoc', codeName: 'OLD DESIGN MODE', governingCheck: 'old check', utilization: 0.777, status: 'ok', checks: [] };

beforeAll(async () => {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
  await initSolver();
});
afterEach(() => { watch.on = false; watch.calls = []; });

async function shedWithOldDesign() {
  uiStore.analysisMode = 'pro';
  uiStore.designInPro = false;
  modelStore.clear(); historyStore.clear(); steelSheets.clear();
  const { spec } = parseShed({ span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } });
  placeGenerated(spec, '2026-12-08T10:00:00Z');
  expect(await runGlobalSolve()).toMatchObject({ ok: true });
  const ids = [...modelStore.elements.keys()];
  const old = ids.map((elementId) => ({ ...OLD, elementId }));
  verificationStore.setDesignResults(old as never, { total: ids.length, ok: ids.length } as never);
  designRunStore.markManual(ids.slice(0, 3));
  return { ids, old };
}

describe('with PRO\'s Design off, the AI reaches design only through the steel sheet', () => {
  it('selection, review, digest, the sheet\'s check and correction, and a comparison call nothing of the Design mode and read none of its verdicts; its results stand until a solve retires them, its hand-edit marks, data and setting stay', { timeout: 900_000 }, async () => {
    const { ids, old } = await shedWithOldDesign();
    const stored = localStorage.getItem('stabileo-design-in-pro');
    expect(stored).toBe('0');
    const forSession = vi.spyOn(uiStore, 'designForSession');
    const designData = () => JSON.stringify(plainDeepCopy(modelStore.model.designData ?? null));
    const dataBefore = designData();
    const said: string[] = [];
    watch.on = true;

    uiStore.setSelection(new Set(), new Set(ids.slice(0, 6)));
    const sel = selectionContext()!;
    said.push(selectionSection(sel), buildPromptParts('es', '3d', { ...buildModelContext(modelStore as never), selection: sel }).context);
    const review = await seniorReview({ startingProfiles: true });
    said.push(modelDigest(review), JSON.stringify(review));
    expect(designData()).toBe(dataBefore);

    const checked = await verifySteelRun(steelSheets, always);
    expect(checked.kind).toBe('done');
    const withSheet = withSteelSheet(review, (checked as { value: import('../../steel-sheets/sheet').SteelSheet }).value);
    said.push(modelDigest(withSheet), JSON.stringify(withSheet), selectionSection(selectionContext()!));
    expect(designData()).toBe(dataBefore);
    watch.on = false;
    expect(verificationStore.design).toEqual(old);
    watch.on = true;

    const undo = historyStore.undoCount;
    const corrected = await correctSteelRun(steelSheets, always);
    expect(['done', 'cancelled']).toContain(corrected.kind);
    if (corrected.kind === 'done' && corrected.value.changes.length) {
      expect(historyStore.undoCount).toBe(undo + 1);
      historyStore.undo();
    }

    const rows = await runComparison(parseCompare({ base: { span_m: 12, bay_m: 5, frames: 3, clear_height_m: 6, columns: { kind: 'solid' }, truss: { kind: 'trapezoidal', web: 'pratt', rise_m: 1.2 } }, options: [{ label: 'Pratt', changes: {} }, { label: 'Warren', changes: { truss: { web: 'warren' } } }] }), () => {});
    said.push(JSON.stringify(rows.map(({ snapshot: _, ...r }) => r)));
    expect(designData()).toBe(dataBefore);

    watch.on = false;
    expect(watch.calls).toEqual([]);
    expect(forSession).not.toHaveBeenCalled();
    expect(uiStore.designInPro).toBe(false);
    expect(localStorage.getItem('stabileo-design-in-pro')).toBe(stored);
    expect([...designRunStore.manualOverrides].sort((a, b) => a - b)).toEqual(ids.slice(0, 3).sort((a, b) => a - b));
    for (const s of said) {
      expect(s).not.toContain('0.777');
      expect(s).not.toContain('OLD DESIGN MODE');
    }
  });

  it('the request for a selected member never carries a ratio the steel sheet did not read', { timeout: 120_000 }, async () => {
    const { ids } = await shedWithOldDesign();
    uiStore.setSelection(new Set(), new Set(ids.slice(0, 12)));
    const { context } = buildPromptParts('es', '3d', { ...buildModelContext(modelStore as never), selection: selectionContext()!, resultsDigest: modelDigest(await seniorReview()) });
    expect(context).not.toMatch(/ratio \d/);
    expect(context).not.toContain('code-check ratio');
    expect(context).not.toContain('CIRSOC 301');
    expect(context).toContain('not verified with the steel sheet');
  });
});

describe('what the AI panel can reach', () => {
  const here = dirname(fileURLToPath(import.meta.url));
  function reach(entry: string): Set<string> {
    const seen = new Set<string>();
    const stack = [entry];
    while (stack.length) {
      const f = stack.pop()!;
      if (seen.has(f)) continue;
      seen.add(f);
      const src = readFileSync(f, 'utf8');
      const specs = [...src.matchAll(/(?:^|\n)\s*(?:import|export)\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/g), ...src.matchAll(/import\(\s*['"]([^'"]+)['"]\s*\)/g)].map((m) => m[1]!);
      for (const spec of specs) {
        if (!spec.startsWith('.')) continue;
        const base = resolve(dirname(f), spec);
        const hit = [base, `${base}.ts`, `${base}/index.ts`].find((c) => existsSync(c) && /\.(ts|svelte)$/.test(c));
        if (hit) stack.push(hit);
      }
    }
    return seen;
  }

  it('reaches no sizing of its own: neither the passes, the pool\'s group jobs nor the Design mode\'s desk and resize', () => {
    const files = [...reach(resolve(here, '../../../components/AiDrawer.svelte'))].map((f) => f.slice(f.indexOf('src/')));
    expect(files.length).toBeGreaterThan(100);
    expect(files.filter((f) => /review\/(auto-size|group-jobs)\.ts$|steel\/steel-search-job\.ts$|store\/design-(desk|resize)\.ts$/.test(f))).toEqual([]);
  });
});
