import { computeInfluenceLine } from '../influence-service';
import { solveMovingLoads, solveMovingLoadsAsync } from '../moving-loads';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { unifiedPlates } from '../../features';
import { render } from 'svelte/server';
import { createRawSnippet } from 'svelte';
import { modelStore, resultsStore, uiStore } from '../../store';
import { timeHistoryView } from '../../store/time-history-view.svelte';
import { solveNow } from '../../actions/solve';
import { PlasticWithheld, runPlasticCollapse } from '../../actions/plastic';
import { lastSolveFailure } from '../live-calc';
import { validateAndSolve3D, validateAndSolve3DAsync } from '../solver-service';
import * as wasm from '../wasm-solver';
import * as pool from '../solver-pool';
import * as certifyTags from '../certify-tags';
import { refusalDiagnostic } from '../containment-error';
import { i18n, setLocale, tp } from '../../i18n';
import { ensureLocale, tAt } from '../../i18n/store.svelte';
import ContainmentBanner from '../../../components/ContainmentBanner.svelte';
import { OFFERED_LOCALES } from '../../i18n/offered';

const refusal = JSON.stringify({ structuredDiagnostics: [{
  code: 'known_issue', severity: 'error', phase: 'SH-MITC4-DISTORTION', value: 798, message: 'ENGINE',
}] });

const initialLocale = i18n.locale;

afterEach(() => {
  setLocale(initialLocale);
  vi.restoreAllMocks();
  timeHistoryView.clear();
  resultsStore.clear();
  uiStore.analysisMode = '2d';
});

async function model() {
  modelStore.clear();
  await modelStore.loadExample('3d-portal-frame');
  uiStore.analysisMode = 'pro';
  vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
}

describe('production containment', () => {
  it.each(OFFERED_LOCALES)('solveNow exposes a localized refusal in %s', async (locale) => {
    await model();
    await ensureLocale(locale);
    setLocale(locale);
    const expected = tAt('knownIssue.SH-MITC4-DISTORTION', locale);
    if (locale !== 'en') expect(expected).not.toBe(tAt('knownIssue.SH-MITC4-DISTORTION', 'en'));
    vi.spyOn(pool, 'solve3DInWorker').mockRejectedValue(new Error(refusal));
    const toast = vi.spyOn(uiStore, 'toast');
    const outcome = await solveNow();
    expect(outcome.ok).toBe(false);
    expect(lastSolveFailure()).toContain('#798');
    expect(lastSolveFailure()).toContain(expected);
    expect(lastSolveFailure()).not.toContain('structuredDiagnostics');
    expect(lastSolveFailure()).not.toContain('ENGINE');
    expect(toast.mock.calls.some(([message]) => message.includes('#798'))).toBe(true);
    expect(toast.mock.calls.every(([message]) => !message.includes('structuredDiagnostics'))).toBe(true);
    expect(resultsStore.results3D).toBeNull();
  });

  it('both synchronous and unavailable-worker fallback paths format refusals', async () => {
    await model();
    vi.spyOn(wasm, 'solve3D').mockImplementation(() => { throw new Error(refusal); });
    vi.spyOn(pool, 'solve3DInWorker').mockRejectedValue(new pool.PoolUnavailableError('no worker'));
    const sync = validateAndSolve3D(modelStore.model);
    const fallback = await validateAndSolve3DAsync(modelStore.model);
    for (const result of [sync, fallback]) {
      expect(result).toContain('#798');
      expect(result).not.toContain('structuredDiagnostics');
    }
  });

  it('keeps time-history warnings next to the displayed response independently of the panel', () => {
    timeHistoryView.set({
      structuredDiagnostics: [{ code: 'known_issue', severity: 'warning', phase: 'NL-DYNAMIC-GAPS', value: 370, message: 'ENGINE' }],
      timeSteps: [0, 0.1], nodeHistories: [], peakDisplacements: [], peakReactions: [], nSteps: 1, method: 'newmark',
    }, modelStore.modelVersion);
    timeHistoryView.setShown(true);
    const html = render(ContainmentBanner, { props: {
      disposition: resultsStore.knownIssues3D,
      children: createRawSnippet(() => ({ render: () => '<span>Response 123.45</span>' })),
    } }).body;
    expect(resultsStore.knownIssues3D.messages.join(' ')).toContain('#370');
    expect(resultsStore.knownIssues.messages.join(' ')).not.toContain('#370');
    expect(html).toContain('#370');
    expect(html).toContain('role="alert"');
    expect(html).toContain('Response 123.45');
    timeHistoryView.clear();
    expect(resultsStore.knownIssues3D.messages).toEqual([]);
  });

  it('a refused time history is withheld even while hidden, and only from the 3D workspace', () => {
    timeHistoryView.set({
      structuredDiagnostics: [{ code: 'known_issue', severity: 'error', phase: 'SH-MITC4-DISTORTION', value: 798, message: 'ENGINE' }],
      timeSteps: [0, 0.1], nodeHistories: [{ nodeId: 1, ux: [0, 9.87], uy: [0, 0], uz: [0, 0], rx: [0, 0], ry: [0, 0], rz: [0, 0] }],
      peakDisplacements: [], peakReactions: [], nSteps: 1, method: 'newmark',
    }, modelStore.modelVersion);
    expect(timeHistoryView.shown).toBe(false);
    expect(timeHistoryView.result).toBeNull();
    expect(timeHistoryView.frame()).toBeNull();
    expect(timeHistoryView.historyOf(1)).toBeUndefined();
    expect(timeHistoryView.peak).toBe(0);
    expect(timeHistoryView.storedDiagnostics).toEqual({ structuredDiagnostics: [expect.objectContaining({ phase: 'SH-MITC4-DISTORTION' })] });
    expect(JSON.stringify(Object.getOwnPropertyNames(timeHistoryView).map(k => { try { return (timeHistoryView as never)[k]; } catch { return null; } }))).not.toContain('9.87');
    expect(resultsStore.knownIssues3D.refused).toBe(true);
    expect(resultsStore.knownIssues.refused).toBe(false);
    timeHistoryView.clear();
    expect(resultsStore.knownIssues3D.refused).toBe(false);
  });

  async function tiedPlasticRefusal(example: string, masterNode: number, slaveNode: number) {
    modelStore.clear();
    uiStore.analysisMode = '2d';
    await modelStore.loadExample(example);
    modelStore.addConstraint({ type: 'equalDOF', masterNode, slaveNode, dofs: [0] });
    resultsStore.clear();
    const tag = vi.spyOn(certifyTags, 'tagCertifyJob');
    const certify = vi.spyOn(wasm, 'callCertify');
    const run = vi.fn(runPlasticCollapse);
    expect(run).toThrow();
    expect(resultsStore.plasticResult).toBeNull();
    expect(resultsStore.hasAnyResults).toBe(false);
    expect(resultsStore.knownIssues.refused).toBe(false);
    expect(tag).not.toHaveBeenCalledWith(expect.anything(), expect.objectContaining({ name: 'certify_plastic_2d' }));
    expect(certify).not.toHaveBeenCalled();
    return run.mock.results[0].value;
  }

  it.each(OFFERED_LOCALES)('Basic plastic reports the released portal stiffness refusal in %s before checking the limit', async locale => {
    await ensureLocale(locale);
    setLocale(locale);
    const rank = vi.spyOn(wasm, 'analyzeKinematics');
    const limit = vi.spyOn(wasm, 'plasticLimit2D');
    const error = await tiedPlasticRefusal('portal-frame', 2, 3);
    expect(rank.mock.results[0].value.isSolvable).toBe(true);
    const released = rank.mock.results.at(-1)!.value;
    expect(released).toMatchObject({ classification: 'indeterminate', isSolvable: false });
    const diagnostic = refusalDiagnostic(released.diagnosis, 'reduced_stiffness_rank');
    const nodes = diagnostic?.message.match(/at nodes (\[[\d, ]+\]): constraint reduction cancels stiffness contributions/)?.[1];
    expect(nodes).toBeDefined();
    const where = tp('svc.engine.constraintStiffnessNodes', { nodes: nodes! });
    expect(error).toEqual(new Error(tp('svc.engine.constraintStiffnessRank', { where })));
    expect(limit).not.toHaveBeenCalled();
  });

  it('Basic plastic reports #758 when the tied cantilever reaches the limit check without a certificate', async () => {
    const limit = vi.spyOn(wasm, 'plasticLimit2D');
    const error = await tiedPlasticRefusal('cantilever-point', 1, 2);
    expect(limit).toHaveBeenCalledOnce();
    expect(error).toBeInstanceOf(PlasticWithheld);
    expect(error).toHaveProperty('message', expect.stringMatching(/#758/));
  });
});

const warning = { code: 'known_issue', severity: 'warning', phase: 'NUM-INVARIANCE', value: 762, message: 'ENGINE' } as const;

function banner() {
  return render(ContainmentBanner, { props: {
    disposition: resultsStore.knownIssues,
    children: createRawSnippet(() => ({ render: () => '<span>Response</span>' })),
  } }).body;
}

it.each(['vertical', 'horizontal'] as const)('influence %s service preserves sweep warnings through the banner', async direction => {
  modelStore.clear();
  await modelStore.loadExample('cantilever-point');
  vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
  const points = [{ x: 0, y: 0, elementId: 1, t: 0, value: 2 }];
  vi.spyOn(wasm, 'computeInfluenceLineWasm').mockReturnValue({ points, structuredDiagnostics: [warning] } as never);
  let count = 0;
  vi.spyOn(wasm, 'solve').mockImplementation(() => ({
    displacements: [], reactions: [], elementForces: [],
    structuredDiagnostics: ++count > 1 ? [warning] : [],
  }) as never);
  const result = computeInfluenceLine(modelStore.model, 'Rz', 1, undefined, 0.5, 2, direction);
  expect(typeof result).not.toBe('string');
  if (typeof result === 'string') throw new Error(result);
  expect(result.structuredDiagnostics).toContainEqual(warning);
  resultsStore.setInfluenceLine(result);
  expect(banner()).toContain('#762');
});

it.each([false, true])('moving service retains warnings beyond position zero (async=%s)', async asynchronous => {
  modelStore.clear();
  await modelStore.loadExample('cantilever-point');
  vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
  let count = 0;
  vi.spyOn(wasm, 'prepareLoadSession2D').mockReturnValue({
    solve: () => ({
      displacements: [], reactions: [], elementForces: [],
      structuredDiagnostics: ++count > 1 ? [warning] : [],
    }),
    free: () => {},
  } as never);
  const input = modelStore.buildSolverInput(false)!;
  const config = { train: { name: 'unit', axles: [{ offset: 0, weight: 1 }] }, step: 1 };
  const result = asynchronous ? await solveMovingLoadsAsync(input, config) : solveMovingLoads(input, config);
  if (typeof result === 'string') throw new Error(result);
  expect(result.positions[0].results.structuredDiagnostics).toEqual([]);
  expect(result.structuredDiagnostics).toContainEqual(warning);
  resultsStore.setMovingLoadEnvelope(result);
  expect(banner()).toContain('#762');
});

it.each([false, true])('2D moving loads abort a mixed sweep on a returned refusal (async=%s)', async asynchronous => {
  modelStore.clear();
  await modelStore.loadExample('cantilever-point');
  vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
  let count = 0;
  vi.spyOn(wasm, 'prepareLoadSession2D').mockReturnValue({
    solve: () => ({
      displacements: [], reactions: [], elementForces: [],
      ...(++count === 2 ? JSON.parse(refusal) : { structuredDiagnostics: [warning] }),
    }),
    free: () => {},
  } as never);
  const input = modelStore.buildSolverInput(false)!;
  const config = { train: { name: 'unit', axles: [{ offset: 0, weight: 1 }] }, step: 1 };
  const result = asynchronous ? await solveMovingLoadsAsync(input, config) : solveMovingLoads(input, config);
  expect(count).toBeGreaterThanOrEqual(2);
  expect(typeof result).toBe('string');
  expect(result).toContain('#798');
  expect(result).not.toContain('structuredDiagnostics');
});

it.each(['vertical', 'horizontal'] as const)('influence %s service withholds the line on a returned refusal', async direction => {
  modelStore.clear();
  await modelStore.loadExample('cantilever-point');
  vi.spyOn(wasm, 'isWasmReady').mockReturnValue(true);
  const points = [{ x: 0, y: 0, elementId: 1, t: 0, value: 2 }];
  const refused = JSON.parse(refusal).structuredDiagnostics;
  vi.spyOn(wasm, 'computeInfluenceLineWasm').mockReturnValue({ points, structuredDiagnostics: direction === 'vertical' ? refused : [] } as never);
  vi.spyOn(wasm, 'solve').mockImplementation(() => ({
    displacements: [], reactions: [], elementForces: [],
    structuredDiagnostics: direction === 'horizontal' ? refused : [],
  }) as never);
  const result = computeInfluenceLine(modelStore.model, 'Rz', 1, undefined, 0.5, 2, direction);
  expect(typeof result).toBe('string');
  expect(result).toContain('#798');
  expect(result).not.toContain('structuredDiagnostics');
});

it.each(['throw', 'result'])('3D moving loads abort a mixed sweep on a %s refusal', async mode => {
  const { sweepMovingLoad3D, buildPath3D, movingLoadBase3D } = await import('../moving-loads-3d');
  await model();
  const base = movingLoadBase3D(modelStore.model)!;
  const path = buildPath3D(base, [base.elements.keys().next().value!])!;
  let count = 0;
  const free = vi.fn();
  vi.spyOn(wasm, 'prepareLoadSession3D').mockReturnValue({
    solve: () => {
      if (++count === 2) {
        if (mode === 'throw') throw new Error(refusal);
        return { displacements: [], reactions: [], elementForces: [], ...JSON.parse(refusal) };
      }
      return { displacements: [], reactions: [], elementForces: [], structuredDiagnostics: [warning] };
    }, free,
  } as never);
  await expect(sweepMovingLoad3D(base, path, { name: 'unit', axles: [{ offset: 0, weight: 1 }] }, { step: 1 })).rejects.toThrow('SH-MITC4-DISTORTION');
  expect(count).toBe(2);
  expect(free).toHaveBeenCalledOnce();
});

it('3D moving loads retain warnings from later positions', async () => {
  const { sweepMovingLoad3D, buildPath3D, movingLoadBase3D } = await import('../moving-loads-3d');
  await model();
  const base = movingLoadBase3D(modelStore.model)!;
  const path = buildPath3D(base, [base.elements.keys().next().value!])!;
  let count = 0;
  vi.spyOn(wasm, 'prepareLoadSession3D').mockReturnValue({
    solve: () => ({ displacements: [], reactions: [], elementForces: [], structuredDiagnostics: ++count > 1 ? [warning] : [] }),
    free: vi.fn(),
  } as never);
  const result = await sweepMovingLoad3D(base, path, { name: 'unit', axles: [{ offset: 0, weight: 1 }] }, { step: 1 });
  expect(result.positions).toBeGreaterThan(1);
  expect(result.structuredDiagnostics).toEqual([warning]);
});

it('3D moving loads keep each distinct warning under one code and phase', async () => {
  const { sweepMovingLoad3D, buildPath3D, movingLoadBase3D } = await import('../moving-loads-3d');
  await model();
  const base = movingLoadBase3D(modelStore.model)!;
  const path = buildPath3D(base, [base.elements.keys().next().value!])!;
  const at = (n: number) => ({ ...warning, message: `modes ${n}`, elementIds: [n] });
  let count = 0;
  vi.spyOn(wasm, 'prepareLoadSession3D').mockReturnValue({
    solve: () => { count++; return { displacements: [], reactions: [], elementForces: [], structuredDiagnostics: [at(count > 2 ? 2 : count)] }; },
    free: vi.fn(),
  } as never);
  const result = await sweepMovingLoad3D(base, path, { name: 'unit', axles: [{ offset: 0, weight: 1 }] }, { step: 1 });
  expect(count).toBeGreaterThan(2);
  expect(result.structuredDiagnostics).toEqual([at(1), at(2)]);
});

it.each(['warning', 'error'])('influence result UI contains %s ordinates', async severity => {
  const { default: KnownIssueResult } = await import('../../../components/KnownIssueResult.svelte');
  const result = { points: [{ value: 123.45 }], structuredDiagnostics: [{ ...warning, severity }] };
  const html = render(KnownIssueResult, { props: {
    result, children: createRawSnippet(() => ({ render: () => '<span>123.45</span>' })),
  } }).body;
  expect(html).toContain('#762');
  expect(html).toContain('role="alert"');
  expect(html.includes('123.45')).toBe(severity === 'warning');
});


it('shows warnings from a combination even when its reference case is unlisted', () => {
  uiStore.analysisMode = 'pro';
  const clean = { displacements: [], reactions: [], elementForces: [] };
  resultsStore.setResults3D(clean);
  resultsStore.setCombinationResults3D(new Map(), new Map([[1, { ...clean, structuredDiagnostics: [warning] }]]), null as never);
  expect(resultsStore.results3D?.structuredDiagnostics).toBeUndefined();
  expect(resultsStore.knownIssues3D.messages.join(' ')).toContain('#762');
});

it('a refused result leaves the modelling surface mounted and hides its numeric overlays', async () => {
  await model();
  const result = { displacements: [], reactions: [], elementForces: [], structuredDiagnostics: JSON.parse(refusal).structuredDiagnostics };
  resultsStore.setResults3D(result as never);
  const html = render(ContainmentBanner, { props: {
    preserveModel: true, disposition: resultsStore.knownIssues3D,
    children: createRawSnippet(() => ({ render: () => '<canvas data-model-view></canvas>' })),
  } }).body;
  expect(html).toContain('data-model-view');
  expect(html).toContain('#798');
  expect(resultsStore.results3D).toBeNull();
  expect(resultsStore.diagramType).toBe('none');
});

it('a clean single solve cannot mask a refused combination in the results table', async () => {
  await model();
  const { default: ResultsTable } = await import('../../../components/tables/ResultsTable.svelte');
  const clean = { displacements: [], reactions: [], elementForces: [], structuredDiagnostics: [] };
  const refused = { ...clean, structuredDiagnostics: JSON.parse(refusal).structuredDiagnostics,
    displacements: [{ nodeId: 1, ux: 987654, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 }] };
  resultsStore.setResults3D(clean as never);
  resultsStore.setCombinationResults3D(new Map([[1, clean]]) as never, new Map([[2, refused]]) as never, {} as never);
  resultsStore.activeComboId = 2;
  resultsStore.activeView = 'combo';
  const html = render(ResultsTable).body;
  expect(html).toContain('#798');
  expect(html).not.toContain('987654');
  expect(resultsStore.knownIssues3D.refused).toBe(true);
});

it.skipIf(unifiedPlates()).each(['2d', '3d'] as const)('known wrong result: #1928 the first published %s table tab shows the complete warning beside the permitted result', async mode => {
  uiStore.analysisMode = mode;
  const { default: ResultsTable } = await import('../../../components/tables/ResultsTable.svelte');
  const row = { nodeId: 1, ux: 0.12345, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 };
  const publish = (severity?: 'warning' | 'error') => {
    const result = { displacements: [row], reactions: [], elementForces: [], structuredDiagnostics: severity ? [{ ...warning, severity }] : [] };
    if (mode === '2d') resultsStore.setResults(result as never);
    else resultsStore.setResults3D(result as never);
    return render(ResultsTable).body;
  };
  const cautioned = publish('warning');
  const disposition = mode === '2d' ? resultsStore.knownIssues : resultsStore.knownIssues3D;
  expect(disposition.messages).toHaveLength(1);
  expect(cautioned).toContain(disposition.messages[0]);
  expect(cautioned).toContain('role="alert"');
  expect(cautioned).toContain('123.4500');
  expect(publish('error')).not.toContain('123.4500');
  const clean = publish();
  expect(clean).toContain('123.4500');
  expect(clean).not.toContain('role="alert"');
});
