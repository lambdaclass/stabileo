import { afterEach, describe, expect, it } from 'vitest';
import { render } from 'svelte/server';
import ResultsTable from '../../../components/tables/ResultsTable.svelte';
import { modelStore, resultsStore, uiStore } from '../../store';
import { freezeResult, knownIssueDiagnosticsIn, knownIssueResultDisposition } from '../../engine/known-issues';

const refusal = () => ({ code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' });
const warning = () => ({ code: 'known_issue', severity: 'warning', phase: 'BU-BOUND', value: 741, message: 'ENGINE' });

function result(ux: number, diagnostics: object[] = []) {
  return {
    displacements: [{ nodeId: 1, ux, uy: 0, uz: 0, rx: 0, ry: 0, rz: 0 }],
    reactions: [],
    elementForces: [],
    structuredDiagnostics: diagnostics,
  };
}

function counted(ux: number, diagnostics: object[] = []) {
  const reads = { n: 0 };
  const target = result(ux, diagnostics);
  Object.defineProperty(target, 'findings', { value: Object.freeze([]), enumerable: false });
  const r = new Proxy(target, { get(t, key, receiver) { if (key === 'findings') reads.n++; return Reflect.get(t, key, receiver); } });
  return { r, reads };
}

function readsPerScan() {
  const probe = counted(0);
  knownIssueResultDisposition(probe.r);
  return probe.reads.n;
}

function everyRead() {
  return [
    resultsStore.results3D,
    resultsStore.singleResults3D,
    resultsStore.perCase3D,
    resultsStore.perCombo3D,
    resultsStore.envelope3D,
    resultsStore.fullEnvelope3D,
    resultsStore.hasCombinations3D,
    resultsStore.knownIssues3D,
  ];
}

const shown = () => JSON.stringify([
  resultsStore.results3D,
  resultsStore.singleResults3D,
  [...resultsStore.perCase3D.values()],
  [...resultsStore.perCombo3D.values()],
  resultsStore.envelope3D,
  resultsStore.fullEnvelope3D,
]);

const mode = uiStore.analysisMode;
afterEach(() => { resultsStore.clear3D(); uiStore.analysisMode = mode; });

describe('published 3D results are immutable', () => {
  it('an in-place edit of a published result throws, at any depth', () => {
    const r = result(1, [warning()]);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    expect(() => { (r as { structuredDiagnostics: object[] }).structuredDiagnostics = [refusal()]; }).toThrow(TypeError);
    expect(() => r.structuredDiagnostics.push(refusal())).toThrow(TypeError);
    expect(() => { (r.structuredDiagnostics[0] as { severity: string }).severity = 'error'; }).toThrow(TypeError);
    expect(() => { r.displacements[0]!.ux = 99; }).toThrow(TypeError);
    expect(() => { (r as Record<string, unknown>).diagnostics = [refusal()]; }).toThrow(TypeError);
    expect(r.structuredDiagnostics).toEqual([warning()]);
    expect(resultsStore.knownIssues3D.refused).toBe(false);
  });

  it('an in-place edit of a published combination bundle throws, maps included', () => {
    const single = result(0);
    const c = result(2);
    const k = result(3);
    const env = { maxAbsResults3D: result(4) };
    const perCase = new Map([[1, c]]);
    const perCombo = new Map([[2, k]]);
    resultsStore.setResults3D(single as never);
    resultsStore.setCombinationResults3D(perCase as never, perCombo as never, env as never);
    expect(() => resultsStore.perCase3D.set(5, result(5, [refusal()]) as never)).toThrow(TypeError);
    expect(() => resultsStore.perCombo3D.delete(2)).toThrow(TypeError);
    expect(() => resultsStore.perCombo3D.clear()).toThrow(TypeError);
    expect(() => { c.structuredDiagnostics = [refusal()]; }).toThrow(TypeError);
    expect(() => k.structuredDiagnostics.push(refusal())).toThrow(TypeError);
    expect(() => { env.maxAbsResults3D.structuredDiagnostics = [refusal()]; }).toThrow(TypeError);
    expect(() => { (env as Record<string, unknown>).maxAbsResults3D = result(9, [refusal()]); }).toThrow(TypeError);
    expect(resultsStore.perCase3D.get(1)).toBe(c);
    expect(resultsStore.perCombo3D.get(2)).toBe(k);
    expect(resultsStore.knownIssues3D.refused).toBe(false);
  });

  it('the withheld map cannot be filled in place', () => {
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(new Map([[1, result(1, [refusal()])]]) as never, new Map([[2, result(2)]]) as never, null as never);
    expect(resultsStore.perCase3D.size).toBe(0);
    expect(() => resultsStore.perCase3D.set(1, result(1) as never)).toThrow(TypeError);
    expect(resultsStore.perCase3D.size).toBe(0);
  });

  it('a named envelope shown in place of the active one is frozen too', () => {
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(new Map([[1, result(1)]]) as never, new Map([[2, result(2)]]) as never, { maxAbsResults3D: result(3) } as never);
    const named = { maxAbsResults3D: result(7) };
    resultsStore.viewEnvelope3D(named as never, 'named');
    expect(() => { named.maxAbsResults3D.structuredDiagnostics = [refusal()]; }).toThrow(TypeError);
    expect(resultsStore.fullEnvelope3D).toBe(named);
  });
});

describe('a refused result is withheld on every read path', () => {
  it('a refused static result replacing a clean one is withheld at once, after the clean verdict was cached', () => {
    uiStore.analysisMode = 'pro';
    resultsStore.setResults3D(result(111111) as never);
    everyRead();
    expect(resultsStore.results3D).not.toBeNull();
    resultsStore.setResults3D(result(222222, [refusal()]) as never);
    expect(resultsStore.results3D).toBeNull();
    expect(resultsStore.singleResults3D).toBeNull();
    expect(resultsStore.knownIssues3D.refused).toBe(true);
    expect(resultsStore.diagramType).toBe('none');
    expect(shown()).not.toContain('222222');
    resultsStore.setResults3D(result(333333) as never);
    expect(resultsStore.results3D?.displacements[0]!.ux).toBe(333333);
    expect(resultsStore.knownIssues3D.refused).toBe(false);
  });

  it.each(['case', 'combination', 'envelope'] as const)('a refused %s replacing a clean bundle withholds every combination read', where => {
    const bundle = (bad: boolean) => [
      new Map([[1, result(444441, bad && where === 'case' ? [refusal()] : [])]]),
      new Map([[2, result(444442, bad && where === 'combination' ? [refusal()] : [])]]),
      { maxAbsResults3D: result(444443, bad && where === 'envelope' ? [refusal()] : []) },
    ] as const;
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(...(bundle(false) as unknown as [never, never, never]));
    everyRead();
    expect(resultsStore.envelope3D).not.toBeNull();
    expect(resultsStore.hasCombinations3D).toBe(true);
    resultsStore.setCombinationResults3D(...(bundle(true) as unknown as [never, never, never]));
    for (const view of ['single', 'combo', 'envelope'] as const) {
      resultsStore.activeView = view;
      expect(resultsStore.envelope3D).toBeNull();
      expect(resultsStore.fullEnvelope3D).toBeNull();
      expect(resultsStore.knownIssues3D.refused).toBe(true);
      if (where !== 'envelope') {
        expect(resultsStore.perCombo3D.size).toBe(0);
        expect(resultsStore.hasCombinations3D).toBe(false);
      }
      if (where === 'case') expect(resultsStore.perCase3D.size).toBe(0);
      expect(JSON.stringify(resultsStore.fullEnvelope3D)).not.toContain('444443');
    }
    resultsStore.setCombinationResults3D(...(bundle(false) as unknown as [never, never, never]));
    expect(resultsStore.envelope3D).not.toBeNull();
    expect(resultsStore.perCombo3D.get(2)?.displacements[0]!.ux).toBe(444442);
    expect(resultsStore.knownIssues3D.refused).toBe(false);
  });

  it('the same diagnostics object published again under a new result keeps its refusal', () => {
    const shared = [refusal()];
    resultsStore.setResults3D(result(1, shared) as never);
    expect(resultsStore.results3D).toBeNull();
    resultsStore.setResults3D(result(2, shared) as never);
    expect(resultsStore.results3D).toBeNull();
  });
});

describe('what the cache cannot see is scanned on every read', () => {
  it('a diagnostic list the freeze cannot reach is not cached: an edit to it is seen', () => {
    const list: object[] = [];
    const r = result(1);
    Object.defineProperty(r, 'findings', { value: list, enumerable: false });
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    list.push(refusal());
    expect(resultsStore.results3D).toBeNull();
    expect(resultsStore.knownIssues3D.refused).toBe(true);
  });

  it('a diagnostic accessor is not cached: what it returns next is seen', () => {
    let refuse = false;
    const r = result(1);
    Object.defineProperty(r, 'findings', { enumerable: false, get: () => (refuse ? [refusal()] : []) });
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    refuse = true;
    expect(resultsStore.results3D).toBeNull();
  });

  it('a Map inside a result is locked, and the native mutator that still reaches it is seen', () => {
    const params = new Map<string, unknown>();
    const r = { ...result(1), params };
    resultsStore.setResults3D(r as never);
    expect(() => params.set('x', refusal())).toThrow(TypeError);
    expect(resultsStore.results3D).toBe(r);
    Map.prototype.set.call(params, 'x', refusal());
    expect(resultsStore.results3D).toBeNull();
  });

  it('a diagnostic list with holes is not cached: what fills a hole is seen', () => {
    const holes: object[] = [];
    holes.length = 2;
    const r = result(1, holes);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    Object.defineProperty(Array.prototype, 0, { value: refusal(), configurable: true, writable: true });
    try {
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Array.prototype as unknown as Record<number, unknown>)[0];
    }
  });

  it('a list with a hole and an extra property is not cached: what fills the hole is seen', () => {
    const holes: object[] = [];
    holes.length = 2;
    Object.defineProperty(holes, 'extra', { value: 1, enumerable: false });
    const r = result(1, holes);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    Object.defineProperty(Array.prototype, 0, { value: refusal(), configurable: true, writable: true });
    try {
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Array.prototype as unknown as Record<number, unknown>)[0];
    }
  });

  it('an inherited diagnostic getter is not cached: what it returns next is seen', () => {
    let refuse = false;
    Object.defineProperty(Object.prototype, 'findings', { get: () => (refuse ? [refusal()] : undefined), configurable: true });
    try {
      const r = result(1);
      resultsStore.setResults3D(r as never);
      expect(resultsStore.results3D).toBe(r);
      refuse = true;
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Object.prototype as Record<string, unknown>).findings;
    }
  });

  it('a proxy that later reports a diagnostic it does not own is seen', () => {
    let list: object[] | undefined;
    const r = new Proxy(result(1), { get: (t, key, receiver) => (key === 'findings' ? list : Reflect.get(t, key, receiver)) });
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    expect(resultsStore.results3D).toBe(r);
    list = [refusal()];
    expect(resultsStore.results3D).toBeNull();
    expect(resultsStore.knownIssues3D.refused).toBe(true);
  });

  it('a diagnostic list inherited after the clean verdict was cached is seen', () => {
    const r = result(1);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    Object.defineProperty(Object.prototype, 'findings', { value: [refusal()], configurable: true, writable: true });
    try {
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Object.prototype as Record<string, unknown>).findings;
    }
  });

  it('a combination whose inherited diagnostics change after the bundle was cached is seen', () => {
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(new Map([[1, result(1)]]) as never, new Map([[2, result(2)]]) as never, { maxAbsResults3D: result(3) } as never);
    expect(resultsStore.perCombo3D.size).toBe(1);
    Object.defineProperty(Object.prototype, 'findings', { value: [refusal()], configurable: true, writable: true });
    try {
      expect(resultsStore.perCombo3D.size).toBe(0);
      expect(resultsStore.envelope3D).toBeNull();
    } finally {
      delete (Object.prototype as Record<string, unknown>).findings;
    }
  });

  it('a list with its own iteration method is read by index, cached or not', () => {
    let refuse = false;
    const withForEach = () => {
      const list: object[] = [];
      Object.defineProperty(list, 'forEach', { value: (cb: (d: object) => void) => { if (refuse) cb(refusal()); }, enumerable: false });
      return list;
    };
    const r = result(1, withForEach());
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    refuse = true;
    expect(resultsStore.results3D).toBe(r);
    expect(knownIssueResultDisposition(result(1, withForEach())).refused).toBe(false);
  });

  it('a replaced Array.prototype.forEach changes neither the cached verdict nor a fresh scan', () => {
    const r = result(1);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    const forEach = Array.prototype.forEach;
    Array.prototype.forEach = function (this: unknown[], cb: (v: unknown, i: number, a: unknown[]) => void) { cb(refusal(), 0, this); };
    let cached: unknown, fresh: boolean;
    try {
      cached = resultsStore.results3D;
      fresh = knownIssueResultDisposition({ ...r, structuredDiagnostics: [...r.structuredDiagnostics] }).refused;
    } finally {
      Array.prototype.forEach = forEach;
    }
    expect(cached).toBe(r);
    expect(fresh).toBe(false);
    resultsStore.setResults3D(result(2, [refusal()]) as never);
    expect(resultsStore.results3D).toBeNull();
  });

  it('emptying the diagnostics handed out for a frozen result never clears its refusal', () => {
    const r = freezeResult(result(1, [refusal()]));
    expect(knownIssueResultDisposition(r).refused).toBe(true);
    knownIssueDiagnosticsIn(r).length = 0;
    expect(knownIssueResultDisposition(r).refused).toBe(true);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBeNull();
  });

  it('a stateful inherited getter is never read by the check that decides whether to cache', () => {
    let reads = 0;
    Object.defineProperty(Object.prototype, 'findings', { get: () => (reads++ === 0 ? [refusal()] : undefined), configurable: true });
    try {
      resultsStore.setResults3D(result(1) as never);
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Object.prototype as Record<string, unknown>).findings;
    }
  });

  it('a stateful inherited getter added after caching is never read by the check that reuses the cache', () => {
    const r = result(1);
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBe(r);
    let reads = 0;
    Object.defineProperty(Object.prototype, 'findings', { get: () => (reads++ === 0 ? [refusal()] : undefined), configurable: true });
    try {
      expect(resultsStore.results3D).toBeNull();
    } finally {
      delete (Object.prototype as Record<string, unknown>).findings;
    }
  });

  it('a case added to the published map through the native mutator is scanned', () => {
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(new Map([[1, result(1)]]) as never, new Map([[2, result(2)]]) as never, { maxAbsResults3D: result(3) } as never);
    expect(resultsStore.perCase3D.size).toBe(1);
    Map.prototype.set.call(resultsStore.perCase3D, 9, freezeResult(result(9, [refusal()])));
    expect(resultsStore.perCase3D.size).toBe(0);
    expect(resultsStore.perCombo3D.size).toBe(0);
    expect(resultsStore.envelope3D).toBeNull();
  });

  it('filling one withheld map never shows in the next', () => {
    resultsStore.setResults3D(result(0) as never);
    resultsStore.setCombinationResults3D(new Map([[1, result(1, [refusal()])]]) as never, new Map([[2, result(2)]]) as never, null as never);
    Map.prototype.set.call(resultsStore.perCase3D, 1, result(777777));
    expect(resultsStore.perCase3D.size).toBe(0);
    expect(resultsStore.perCombo3D.size).toBe(0);
  });
});

describe('the cached verdict is never stale', () => {
  it('replacing results gives a new object and a new scan', () => {
    const a = counted(1);
    resultsStore.setResults3D(a.r as never);
    expect(resultsStore.results3D).toBe(a.r);
    const afterA = a.reads.n;
    const b = counted(1, [refusal()]);
    resultsStore.setResults3D(b.r as never);
    expect(b.r).not.toBe(a.r);
    expect(resultsStore.results3D).toBeNull();
    expect(b.reads.n).toBeGreaterThan(0);
    expect(a.reads.n).toBe(afterA);
    const c = counted(1);
    resultsStore.setResults3D(c.r as never);
    expect(resultsStore.results3D).toBe(c.r);
    expect(c.reads.n).toBeGreaterThan(0);
  });

  it('an unpublished result is scanned on every read: only frozen results keep a verdict', () => {
    const loose = counted(1);
    for (let i = 0; i < 5; i++) knownIssueResultDisposition(loose.r);
    expect(loose.reads.n).toBe(5 * readsPerScan());
    const frozen = counted(1);
    freezeResult(frozen.r);
    const atFreeze = frozen.reads.n;
    for (let i = 0; i < 5; i++) knownIssueResultDisposition(frozen.r);
    expect(frozen.reads.n - atFreeze).toBe(readsPerScan());
  });

  it('a result that becomes refused in place before it is frozen is refused', () => {
    const r = result(1);
    expect(knownIssueResultDisposition(r).refused).toBe(false);
    r.structuredDiagnostics.push(refusal());
    resultsStore.setResults3D(r as never);
    expect(resultsStore.results3D).toBeNull();
  });
});

describe('scans per open', () => {
  it('a results bundle is scanned at most once per published object, however many reads an open makes', () => {
    const single = counted(1);
    const cases = [counted(2), counted(3)];
    const combos = [counted(4), counted(5), counted(6)];
    const env = counted(7);
    resultsStore.setResults3D(single.r as never);
    resultsStore.setCombinationResults3D(
      new Map(cases.map((c, i) => [i + 1, c.r])) as never,
      new Map(combos.map((c, i) => [i + 10, c.r])) as never,
      { maxAbsResults3D: env.r } as never,
    );
    const all = [single, ...cases, ...combos, env];
    const atPublish = all.map((x) => x.reads.n);
    for (let member = 0; member < 2000; member++) everyRead();
    for (const view of ['combo', 'envelope', 'single'] as const) resultsStore.activeView = view;
    const scans = all.map((x, i) => x.reads.n - atPublish[i]!);
    expect(Math.max(...scans)).toBeLessThanOrEqual(readsPerScan());
    expect(resultsStore.results3D).toBe(single.r);
    expect(resultsStore.perCombo3D.size).toBe(3);
  });
});

it.each(['2d', '3d'] as const)('selects an independent solved combination when another combination is refused in %s', mode => {
  resultsStore.clear();
  resultsStore.clear3D();
  const cases = new Map();
  const combos = new Map([[1, result(1, [refusal()])], [2, result(2)]]);
  if (mode === '3d') resultsStore.setCombinationResults3D(cases, combos as never, null);
  else resultsStore.setCombinationResults(cases, combos as never, null);
  const shown = mode === '3d' ? resultsStore.results3D : resultsStore.results;
  expect(shown?.displacements[0].ux).toBe(2);
  expect(resultsStore.activeComboId).toBe(2);
});

it.each(['2d', '3d'] as const)('displays an independently computed envelope after the supplied combinations refuse in %s', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  const source = result(17);
  const refused = new Map([[1, result(41, [refusal()])]]);
  if (mode === '3d') {
    const env = computeEnvelope3D([source as never])!;
    expect(env.maxAbsResults3D.displacements[0].ux).toBe(17);
    resultsStore.setCombinationResults3D(new Map(), refused as never, env);
    expect(resultsStore.envelope3D).toBeNull();
    resultsStore.setCombinationResults3D(new Map([[2, source as never]]), refused as never, env);
  } else {
    const plane = { reactions: [], elementForces: [], displacements: [{ nodeId: 1, ux: 17, uz: 0, ry: 0 }] };
    const env = computeEnvelope([plane])!;
    expect(env.maxAbsResults.displacements[0].ux).toBe(17);
    resultsStore.setCombinationResults(new Map(), refused as never, env);
    expect(resultsStore.envelope).toBeNull();
    resultsStore.setCombinationResults(new Map([[2, plane]]), refused as never, env);
  }
  expect(resultsStore.activeCaseId).toBe(2);
  resultsStore.activeView = 'envelope';
  expect(resultsStore.activeView).toBe('envelope');
  expect((mode === '3d' ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux).toBe(17);
});

it.each(['2d', '3d'] as const)('a refused case hides only the displayed combinations which use it in %s', mode => {
  modelStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = mode === '3d' ? 'pro' : '2d';
  const unusable = modelStore.addLoadCase('refused', 'L');
  const independent = modelStore.addLoadCase('independent', 'D');
  const bad = modelStore.addCombination('refused source', [{ caseId: unusable, factor: 1 }]);
  const good = modelStore.addCombination('other source', [{ caseId: independent, factor: 1 }, { caseId: unusable, factor: 0 }]);
  const cases = new Map([[unusable, result(41, [refusal()])]]);
  const combos = new Map([[bad, result(7)], [good, result(23)]]);
  if (mode === '3d') resultsStore.setCombinationResults3D(cases as never, combos as never, null);
  else resultsStore.setCombinationResults(cases as never, combos as never, null);
  const displayed = () => mode === '3d' ? resultsStore.results3D : resultsStore.results;
  expect(displayed()?.displacements[0].ux).toBe(23);
  const table = render(ResultsTable).body;
  expect(table).toContain('role="alert"');
  expect(table).toContain('23000.0000');
  expect(resultsStore.activeComboId).toBe(good);
  expect((mode === '3d' ? resultsStore.perCombo3D : resultsStore.perCombo).size).toBe(0);
  resultsStore.activeComboId = bad;
  expect(displayed()).toBeNull();
  resultsStore.activeComboId = good;
  expect(displayed()?.displacements[0].ux).toBe(23);
});

it.each(['2d', '3d'] as const)('keeps the simple-load diagram and preselects the first usable combination in %s', mode => {
  modelStore.clear();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  const cases = new Map([[1, result(3, [refusal()])], [2, result(5)]]);
  const bad = modelStore.addCombination('blocked', [{ caseId: 1, factor: 1 }]);
  const good = modelStore.addCombination('usable', [{ caseId: 2, factor: 1 }]);
  const combos = new Map([[bad, result(11)], [good, result(13)]]);
  if (mode === '3d') {
    resultsStore.setResults3D(result(7) as never);
    resultsStore.diagramType = 'axial';
    resultsStore.setCombinationResults3D(cases as never, combos as never, null);
  } else {
    resultsStore.setResults(result(7) as never);
    resultsStore.diagramType = 'axial';
    resultsStore.setCombinationResults(cases as never, combos as never, null);
  }
  expect(resultsStore.screen.diagram).toBe('axial');
  const shown = () => (mode === '3d' ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux;
  expect(shown()).toBe(7);
  expect.soft(resultsStore.diagramType).toBe('axial');
  resultsStore.activeView = 'combo';
  expect.soft(resultsStore.activeComboId).toBe(good);
  expect(shown()).toBe(13);
});

it('withholds a refused named envelope until the base is explicitly selected', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear3D();
  const base = computeEnvelope3D([result(3) as never])!;
  const good = result(7);
  const bad = result(11, [refusal()]);
  const named = computeEnvelope3D([good as never])!;
  const refused = { ...named, maxAbsResults3D: bad as never };
  resultsStore.setCombinationResults3D(new Map(), new Map([[1, good], [2, bad]]) as never, base);
  resultsStore.activeView = 'envelope';
  for (const [selection, expected, name] of [[named, 7, 'Selected'], [refused, undefined, 'Selected'],
    [structuredClone(named), undefined, 'Selected']] as const) {
    resultsStore.viewEnvelope3D(selection, 'Selected');
    expect.soft(resultsStore.results3D?.displacements[0].ux).toBe(expected);
    expect.soft(resultsStore.fullEnvelope3D?.maxAbsResults3D.displacements[0].ux).toBe(expected);
    expect.soft(resultsStore.viewedEnvelopeName).toBe(name);
  }
});

it('restores the checked base diagram after leaving a refused named envelope', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear3D();
  uiStore.analysisMode = '3d';
  const base = computeEnvelope3D([result(5) as never])!;
  resultsStore.setCombinationResults3D(new Map(), new Map(), base);
  resultsStore.viewEnvelope3D({ ...base, maxAbsResults3D: result(9, [refusal()]) as never }, 'Refused');
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  expect(resultsStore.viewedEnvelopeName).toBe('Refused');
  expect(resultsStore.results3D).toBeNull();
  expect(resultsStore.fullEnvelope3D).toBeNull();
  expect(resultsStore.screen.diagram).toBe('none');
  expect(resultsStore.knownIssues3D.refused).toBe(true);
  resultsStore.viewEnvelope3D(null);
  expect(resultsStore.viewedEnvelopeName).toBeNull();
  expect(resultsStore.results3D?.displacements[0].ux).toBe(5);
  expect(resultsStore.diagramType).toBe('axial');
  expect(resultsStore.screen.diagram).toBe('axial');
  expect(resultsStore.knownIssues3D.refused).toBe(false);
});

it.each(['2d', '3d'] as const)('retires an envelope when its independent contributor subsequently refuses in %s', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  const source = result(11);
  if (mode === '3d') {
    const base = computeEnvelope3D([result(5) as never])!;
    const named = computeEnvelope3D([source as never])!;
    resultsStore.setCombinationResults3D(new Map(), new Map(), base);
    resultsStore.viewEnvelope3D(named, 'Selected');
    resultsStore.activeView = 'envelope';
    expect(resultsStore.results3D?.displacements[0].ux).toBe(11);
    source.structuredDiagnostics.push(refusal());
    expect.soft(resultsStore.viewedEnvelopeName).toBe('Selected');
    expect.soft(resultsStore.fullEnvelope3D).toBeNull();
    expect(resultsStore.results3D).toBeNull();
    expect(resultsStore.envelope3D).toBe(base);
    expect(resultsStore.knownIssues3D.refused).toBe(true);
  } else {
    const plane = { ...source, displacements: [{ nodeId: 1, ux: 11, uz: 0, ry: 0 }] };
    const base = computeEnvelope([plane as never])!;
    resultsStore.setCombinationResults(new Map(), new Map(), base);
    resultsStore.activeView = 'envelope';
    expect(resultsStore.results?.displacements[0].ux).toBe(11);
    source.structuredDiagnostics.push(refusal());
    expect.soft(resultsStore.fullEnvelope).toBeNull();
    expect(resultsStore.results).toBeNull();
    expect(resultsStore.knownIssues.refused).toBe(true);
  }
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 keeps a missing requested case unavailable in %s', mode => {
  resultsStore.clear();
  uiStore.analysisMode = mode;
  const cases = new Map([[1, result(2)], [2, result(3, [refusal()])]]);
  if (mode === '3d') {
    resultsStore.setResults3D(result(7) as never);
    resultsStore.setCombinationResults3D(cases as never, new Map(), null);
  } else {
    resultsStore.setResults(result(7) as never);
    resultsStore.setCombinationResults(cases as never, new Map(), null);
  }
  const shown = () => mode === '3d' ? resultsStore.results3D : resultsStore.results;
  resultsStore.activeCaseId = 2;
  expect(shown()).toBeNull();
  resultsStore.activeCaseId = 9999;
  expect(resultsStore.activeCaseId).toBe(9999);
  expect(shown()).toBeNull();
  resultsStore.activeCaseId = null;
  expect(shown()?.displacements[0].ux).toBe(7);
  resultsStore.activeCaseId = 1;
  expect(shown()?.displacements[0].ux).toBe(2);
});

it.each(['2d', '3d'] as const)('withholds the implicit settlement contributor in %s', async mode => {
  const { SETTLEMENT_CASE_ID } = await import('../../engine/settlement-case');
  modelStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = mode;
  const id = modelStore.addCombination('D', [{ caseId: 1, factor: 1 }]);
  for (const diagnostics of [[], [refusal()]]) {
    const cases = new Map([[1, result(2)], [SETTLEMENT_CASE_ID, result(3, diagnostics)]]);
    const combos = new Map([[id, result(5)]]);
    if (mode === '3d') resultsStore.setCombinationResults3D(cases as never, combos as never, null);
    else resultsStore.setCombinationResults(cases as never, combos as never, null);
    resultsStore.activeComboId = id;
    resultsStore.activeView = 'combo';
    const shown = mode === '3d' ? resultsStore.results3D : resultsStore.results;
    expect(shown?.displacements[0].ux ?? null).toBe(diagnostics.length ? null : 5);
  }
});

it.each(['2d', '3d', 'batch', 'fused'] as const)('uses the settlement dependency of the assembled %s combination', async entry => {
  const { SETTLEMENT_CASE_ID } = await import('../../engine/settlement-case');
  const { initSolver, combineResults, combineResults3D, combineResultsBatch3D, combineResultsEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  modelStore.clear();
  resultsStore.clear();
  uiStore.analysisMode = entry === '2d' ? '2d' : '3d';
  const factors = [{ caseId: 1, factor: 1 }];
  const id = modelStore.addCombination('D', factors);
  const displacement = (ux: number) => entry === '2d'
    ? { ...result(ux), displacements: [{ nodeId: 1, ux, uz: 0, ry: 0 }] }
    : result(ux);
  const cases = new Map([[1, displacement(2)], [SETTLEMENT_CASE_ID, displacement(3)]]);
  const assemble = (f: typeof factors) => {
    if (entry === '2d') return combineResults(f, cases as never);
    if (entry === '3d') return combineResults3D(f, cases as never, new Map());
    if (entry === 'batch') return combineResultsBatch3D([f], cases as never, new Map())[0];
    return combineResultsEnvelope3D([f], cases as never, new Map()).combinations[0];
  };
  const combinations = [0, 1].map(factor => assemble([...factors, { caseId: SETTLEMENT_CASE_ID, factor }]));
  const published = new Map(cases).set(SETTLEMENT_CASE_ID, result(3, [refusal()]));
  for (const [factor, combination] of combinations.entries()) {
    expect(combination?.displacements[0].ux).toBe(2 + factor * 3);
    const combos = new Map([[id, combination!]]);
    if (entry === '2d') resultsStore.setCombinationResults(published as never, combos as never, null);
    else resultsStore.setCombinationResults3D(published as never, combos as never, null);
    resultsStore.activeComboId = id;
    resultsStore.activeView = 'combo';
    const shown = entry === '2d' ? resultsStore.results : resultsStore.results3D;
    expect(shown?.displacements[0].ux ?? null).toBe(factor === 0 ? 2 : null);
  }
});

it.each(['2d','3d'] as const)('known wrong result: #2491 a refused base permits switching the table and diagram to a healthy case in %s', mode => {
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  uiStore.loadCasesEnabled = true;
  const base = result(3, [refusal()]);
  const cases = new Map([[1, result(17)]]);
  if (mode === '2d') {
    resultsStore.setResults(base as never);
    resultsStore.setCombinationResults(cases as never, new Map(), null);
  } else {
    resultsStore.setResults3D(base as never);
    resultsStore.setCombinationResults3D(cases as never, new Map(), null);
  }
  resultsStore.diagramType = 'axial';
  for (const id of [null, 1, null]) {
    resultsStore.activeCaseId = id;
    const html = render(ResultsTable).body;
    expect.soft(html).toContain('role="alert"');
    expect.soft(html).toContain('id="results-case"');
    expect.soft(resultsStore.screen.diagram).toBe(id ? 'axial' : 'none');
    expect.soft(html.includes('<table')).toBe(!!id);
  }
});

it.each(['2d','3d'] as const)('known wrong result: #2491 a held envelope retires if a source later refuses in %s', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  const source = result(7);
  if (mode === '3d') resultsStore.setCombinationResults3D(new Map(), new Map(), computeEnvelope3D([source as never]));
  else resultsStore.setCombinationResults(new Map(), new Map(), computeEnvelope([{ ...source, displacements: [{ nodeId: 1, ux: 7, uz: 0, ry: 0 }] } as never]));
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  resultsStore.clear({ keepScreen: true });
  expect(resultsStore.screen.held).toBe(true);
  source.structuredDiagnostics.push(refusal());
  expect(resultsStore.screen.held).toBe(false);
  expect(resultsStore.screen.results ?? resultsStore.screen.results3D).toBeNull();
});

it.each([true, false])('known wrong result: #2491 restores the named envelope after editing with contributor available=%s', async available => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  uiStore.analysisMode = '3d';
  const publish = (value: number, include: boolean) => {
    const chosen = result(value) as never, other = result(value * 3) as never;
    const combos = new Map([[2, other]]);
    if (include) combos.set(1, chosen);
    resultsStore.setCombinationResults3D(new Map(), combos, computeEnvelope3D([...combos.values()]));
    return computeEnvelope3D([chosen])!;
  };
  resultsStore.viewEnvelope3D(publish(4, true), 'Working', { id: 8, comboIds: [1] });
  resultsStore.activeView = 'envelope';
  expect(resultsStore.results3D?.displacements[0].ux).toBe(4);
  resultsStore.clear();
  publish(7, available);
  resultsStore.restoreView(true);
  expect.soft(resultsStore.viewedEnvelopeName).toBe('Working');
  expect(resultsStore.results3D?.displacements[0].ux).toBe(available ? 7 : undefined);
});

it('known wrong result: #2491 switching from a refused named envelope shows a healthy case diagram', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  uiStore.analysisMode = '3d';
  const good = result(7) as never;
  const base = computeEnvelope3D([good])!;
  resultsStore.setCombinationResults3D(new Map([[1, good]]), new Map(), base);
  resultsStore.viewEnvelope3D({ ...base, maxAbsResults3D: result(9, [refusal()]) as never }, 'Refused');
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  expect(resultsStore.results3D).toBeNull();
  resultsStore.activeCaseId = 1;
  expect(resultsStore.results3D?.displacements[0].ux).toBe(7);
  expect(resultsStore.screen.diagram).toBe('axial');
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 canceled wind cannot withhold dead load in %s', mode => {
  uiStore.analysisMode = mode;
  const id = modelStore.addCombination('D + W - W', [{ caseId: 1, factor: 1 }, { caseId: 2, factor: 1 }, { caseId: 2, factor: -1 }]);
  const publish = mode === '2d' ? resultsStore.setCombinationResults : resultsStore.setCombinationResults3D;
  const dead = result(3) as never, wind = result(5, [refusal()]) as never;
  publish.call(resultsStore, new Map([[1, dead], [2, wind]]), new Map([[id, dead]]), null);
  resultsStore.activeComboId = id;
  resultsStore.activeView = 'combo';
  expect((mode === '2d' ? resultsStore.results : resultsStore.results3D)?.displacements[0].ux).toBe(3);
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 preserves missing combination and reactions-only view across a solve in %s', mode => {
  resultsStore.clear();
  uiStore.analysisMode = mode;
  const space = mode === '3d';
  const publish = (id: number) => {
    const base = result(5) as never;
    const combos = new Map([[id, result(id) as never]]);
    if (space) {
      resultsStore.setResults3D(base);
      resultsStore.setCombinationResults3D(new Map(), combos, null);
    } else {
      resultsStore.setResults(base);
      resultsStore.setCombinationResults(new Map(), combos, null);
    }
  };
  publish(7);
  resultsStore.activeComboId = 7;
  resultsStore.activeView = 'combo';
  resultsStore.diagramType = space ? 'momentY' : 'moment';
  resultsStore.diagramType = 'none';
  resultsStore.showReactions = true;
  for (const id of [7, 8, 7]) {
    resultsStore.clear();
    publish(id);
    resultsStore.restoreView(space);
    expect.soft(resultsStore.diagramType).toBe('none');
    expect.soft(resultsStore.activeView).toBe('combo');
    expect.soft(resultsStore.activeComboId).toBe(7);
    expect.soft((space ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux).toBe(id === 7 ? 7 : undefined);
    if (id === 7) expect.soft(resultsStore.showReactions).toBe(true);
  }
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 restores refused all-loads and isolates envelope refusal in %s', mode => {
  resultsStore.clear();
  resultsStore.forgetView();
  uiStore.analysisMode = mode;
  const space = mode === '3d';
  const base = space ? resultsStore.setResults3D : resultsStore.setResults;
  const publish = space ? resultsStore.setCombinationResults3D : resultsStore.setCombinationResults;
  const selected = () => space ? resultsStore.results3D : resultsStore.results;
  const good = result(3) as never, bad = result(9, [refusal()]) as never;
  base.call(resultsStore, good);
  resultsStore.clear();
  base.call(resultsStore, bad);
  publish.call(resultsStore, new Map([[1, good]]), new Map(), null);
  resultsStore.restoreView(space);
  expect.soft(resultsStore.activeCaseId).toBeNull();
  expect.soft(selected()).toBeNull();
  base.call(resultsStore, good);
  publish.call(resultsStore, new Map([[1, good]]), new Map(), { [space ? 'maxAbsResults3D' : 'maxAbsResults']: bad } as never);
  resultsStore.activeCaseId = 1;
  resultsStore.diagramType = 'axial';
  expect(selected()?.displacements[0].ux).toBe(3);
  expect(resultsStore.screen.diagram).toBe('axial');
});

it('known wrong result: #2491 an unnamed contributor list cannot restore a different envelope', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  uiStore.analysisMode = '3d';
  const publish = (peak: number) => {
    const source = result(peak) as never;
    resultsStore.setCombinationResults3D(new Map(), new Map([[1, source]]), computeEnvelope3D([source]));
  };
  publish(12);
  resultsStore.viewEnvelope3D(computeEnvelope3D([result(4) as never]), 'Subset');
  resultsStore.activeView = 'envelope';
  expect(resultsStore.results3D?.displacements[0].ux).toBe(4);
  resultsStore.clear();
  publish(21);
  resultsStore.restoreView(true);
  expect.soft(resultsStore.viewedEnvelopeName).toBe('Subset');
  expect(resultsStore.results3D).toBeNull();
  resultsStore.viewEnvelope3D(null);
  expect(resultsStore.results3D?.displacements[0].ux).toBe(21);
});

it.each(['2d', '3d'] as const)('known wrong result: #2491 a healthy %s case only displays with available comparison data', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  uiStore.analysisMode = mode;
  const good = result(3) as never, contributor = result(11);
  const refused = result(17, [refusal()]) as never;
  const compare = mode === '2d' ? resultsStore.setOverlay : resultsStore.setOverlay3D;
  if (mode === '3d') {
    resultsStore.setCombinationResults3D(new Map([[1, good]]), new Map(), computeEnvelope3D([contributor as never]));
  } else {
    const plane = { ...contributor, displacements: [{ nodeId: 1, ux: 11, uz: 0, ry: 0 }] };
    resultsStore.setCombinationResults(new Map([[1, good]]), new Map(), computeEnvelope([plane as never]));
  }
  resultsStore.activeCaseId = 1;
  resultsStore.diagramType = 'axial';
  contributor.structuredDiagnostics.push(refusal());
  compare.call(resultsStore, good, 'Comparison');
  expect(resultsStore.screen.diagram).toBe('axial');
  compare.call(resultsStore, refused, 'Comparison');
  expect(resultsStore.screen.diagram).toBe('none');
  compare.call(resultsStore, null);
  expect(resultsStore.screen.diagram).toBe('axial');
});

it.each(['2d', '3d'] as const)('review #2491 rejects a first envelope publication with a replaced contributor in %s', async mode => {
  const { computeEnvelope, computeEnvelope3D, initSolver } = await import('../../engine/wasm-solver');
  await initSolver();
  const a = result(2), b = result(7), changed = result(11);
  const full = new Map([[1, a], [2, b]]), partial = new Map([[1, a], [2, changed]]);
  uiStore.analysisMode = mode;
  if (mode === '3d') {
    const env = computeEnvelope3D([a, b] as never)!;
    resultsStore.setCombinationResults3D(new Map(), partial as never, env);
    expect(resultsStore.envelope3D).toBeNull();
    resultsStore.setCombinationResults3D(new Map(), full as never, env);
    expect(resultsStore.envelope3D?.maxAbsResults3D.displacements[0].ux).toBe(7);
  } else {
    const plane = (ux: number) => ({ displacements: [{ nodeId: 1, ux, uz: 0, ry: 0 }], reactions: [], elementForces: [] });
    const first = plane(2), second = plane(7);
    const env = computeEnvelope([first, second])!;
    resultsStore.setCombinationResults(new Map(), new Map([[1, first], [2, plane(11)]]), env);
    expect(resultsStore.envelope).toBeNull();
    resultsStore.setCombinationResults(new Map(), new Map([[1, first], [2, second]]), env);
    expect(resultsStore.envelope?.maxAbsResults.displacements[0].ux).toBe(7);
  }
});

it('known wrong result: #2491 retains a signed plane envelope when only a sibling combination is unsigned', async () => {
  const { computeEnvelope } = await import('../../engine/wasm-solver');
  const signed = modelStore.addCombination('Signed', [{ caseId: 1, factor: 1 }]);
  const unsigned = modelStore.addCombination('Unsigned', [{ caseId: 1, factor: 2 }]);
  modelStore.updateCombination(unsigned, { method: 'abs' });
  const a = { displacements: [{ nodeId: 1, ux: 3, uz: 0, ry: 0 }], elementForces: [], reactions: [] };
  const b = { ...a, displacements: [{ ...a.displacements[0]!, ux: 6 }] };
  try {
    const sets = new Map([[signed, a], [unsigned, b]]);
    for (const inputs of [[a], [a,b]]) {
      resultsStore.setCombinationResults(new Map(), sets, computeEnvelope(inputs));
      resultsStore.activeView = 'envelope';
      if (inputs.length === 1) expect(resultsStore.screen.results?.displacements[0]?.ux).toBe(3);
      else expect(resultsStore.screen.results).toBeNull();
    }
  } finally { modelStore.removeCombination(signed); modelStore.removeCombination(unsigned); }
});

it('known wrong result: #2491 a held 3d envelope cleared in 2d is judged by its own sources, not by a refused plane case', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  const plane = { displacements: [{ nodeId: 1, ux: 1, uz: 0, ry: 0 }], reactions: [], elementForces: [], structuredDiagnostics: [refusal()] };
  resultsStore.setCombinationResults(new Map([[1, plane]]) as never, new Map(), null);
  uiStore.analysisMode = '3d';
  const source = result(7);
  resultsStore.setCombinationResults3D(new Map(), new Map([[1, source as never]]), computeEnvelope3D([source as never]));
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  expect(resultsStore.screen.results3D?.displacements[0].ux).toBe(7);
  uiStore.analysisMode = '2d';
  resultsStore.clear({ keepScreen: true });
  uiStore.analysisMode = '3d';
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.results3D?.displacements[0].ux).toBe(7);
});

it('a held 3d envelope over healthy sources stays held after an edit in 2d', async () => {
  const { initSolver, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = '3d';
  const source = result(7);
  resultsStore.setCombinationResults3D(new Map(), new Map([[1, source as never]]), computeEnvelope3D([source as never]));
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'axial';
  uiStore.analysisMode = '2d';
  resultsStore.clear({ keepScreen: true });
  uiStore.analysisMode = '3d';
  expect(resultsStore.screen.held).toBe(true);
  expect(resultsStore.screen.results3D?.displacements[0].ux).toBe(7);
});

it.fails.each(['2d', '3d'] as const)('known wrong result: #2491 an envelope view restored onto a solve without an envelope leaves the case results on screen in %s', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  const plane = (ux: number) => ({ displacements: [{ nodeId: 1, ux, uz: 0, ry: 0 }], reactions: [], elementForces: [] });
  if (mode === '3d') {
    const a = result(2), b = result(7);
    resultsStore.setCombinationResults3D(new Map([[1, a as never]]), new Map([[2, b as never]]), computeEnvelope3D([b as never]));
  } else {
    const a = plane(2), b = plane(7);
    resultsStore.setCombinationResults(new Map([[1, a]]) as never, new Map([[2, b]]) as never, computeEnvelope([b]));
  }
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'deformed';
  expect((mode === '3d' ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux).toBe(7);
  resultsStore.clear();
  resultsStore.clear3D();
  if (mode === '3d') resultsStore.setCombinationResults3D(new Map([[1, result(3) as never]]), new Map(), null);
  else resultsStore.setCombinationResults(new Map([[1, plane(3)]]) as never, new Map(), null);
  resultsStore.restoreView(mode === '3d');
  expect(resultsStore.activeView).not.toBe('envelope');
  expect((mode === '3d' ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux).toBe(3);
});

it.each(['2d', '3d'] as const)('an envelope view restored onto a solve with an envelope shows the new envelope in %s', async mode => {
  const { initSolver, computeEnvelope, computeEnvelope3D } = await import('../../engine/wasm-solver');
  await initSolver();
  resultsStore.clear();
  resultsStore.clear3D();
  uiStore.analysisMode = mode;
  const plane = (ux: number) => ({ displacements: [{ nodeId: 1, ux, uz: 0, ry: 0 }], reactions: [], elementForces: [] });
  const publish = (ux: number) => {
    if (mode === '3d') { const b = result(ux); resultsStore.setCombinationResults3D(new Map([[1, result(1) as never]]), new Map([[2, b as never]]), computeEnvelope3D([b as never])); }
    else { const b = plane(ux); resultsStore.setCombinationResults(new Map([[1, plane(1)]]) as never, new Map([[2, b]]) as never, computeEnvelope([b])); }
  };
  publish(7);
  resultsStore.activeView = 'envelope';
  resultsStore.diagramType = 'deformed';
  resultsStore.clear();
  resultsStore.clear3D();
  publish(9);
  resultsStore.restoreView(mode === '3d');
  expect(resultsStore.activeView).toBe('envelope');
  expect((mode === '3d' ? resultsStore.results3D : resultsStore.results)?.displacements[0].ux).toBe(9);
});
