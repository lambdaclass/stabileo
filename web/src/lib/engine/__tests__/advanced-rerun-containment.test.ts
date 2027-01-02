import { readFileSync } from 'node:fs';
import ts from 'typescript';
import { compile } from 'svelte/compiler';
import { describe, it, expect, vi } from 'vitest';
import { knownIssueResultDisposition } from '../known-issues';
import { pdeltaOnModelNodes } from '../member-offsets';
import { errorText } from '../../utils/error-text';
import { localizeEngineText } from '../../i18n/engine-text';
import { eigenRefusalText } from '../finite-spectrum-warning';
import { timeHistoryRefusal } from '../dynamics/time-history-refusal';

const source = readFileSync(new URL('../../../components/pro/ProAdvancedTab.svelte', import.meta.url), 'utf8');
// Execute the actual component handlers with their reactive bindings represented by this scope.
function handler(name: string, scope: Record<string, any>) {
  const plain = source.indexOf(`  function ${name}(`);
  const start = plain >= 0 ? plain : source.indexOf(`  async function ${name}(`);
  const end = source.indexOf('\n  }', start) + 4;
  const js = ts.transpile(source.slice(start, end), { target: ts.ScriptTarget.ES2022 });
  return new Function('scope', `with (scope) { ${js}; return ${name}; }`)(scope);
}
const diagnostic = { code: 'known_issue', severity: 'error', phase: 'BU-BOUND', value: 741, message: 'ENGINE' };
const refusal = JSON.stringify({ structuredDiagnostics: [diagnostic] });
function setup() {
  const scope: Record<string, any> = {
    advancedResults: {}, modalResult: null, spectralResult: null, bucklingResult: null, pdeltaResult: null,
    modalModelVersion: null, modalAutoNote: null, modalAuto: false,
    published: { modal: null, buckling: null },
    modalElapsed: null, bucklingElapsed: null, pdeltaElapsed: null, pdeltaRefused: null,
    numModes: 2, numBucklingModes: 2, solveError: null, solving: false,
    buildInput: () => ({}), buildDynamicInput: () => ({ input: {}, densities: new Map(), sub: {} }),
    meshedAnalysisInput: () => ({ input: {}, sub: {} }), withLoadSource: (_m: unknown, input: unknown) => input,
    onMembers: (r: unknown) => r, onMemberNodes: (r: unknown) => r, uiStore: { includeSelfWeight: false, axisConvention3D: 'rightHand' },
    sourcedInput: () => ({}), imperfect: (input: any) => input, imperfOn: false, imperfRatio: 0.005, imperfDir: 'X', sourceLabel: () => 'all',
    stamp: vi.fn(), modelStamp: () => '1:1', harmError: null, harmRunning: false, nlCorot: null,
    ranWith: {}, secondOrderSettings: () => 'P-Δ · all',
    loadSources: { buckling: 'all', secondOrder: 'all', pushover: 'all' }, soMethod: 'pdelta', pushPattern: 'loads', pushDir: 'X', pushTargetKind: 'none', pushTarget: 0, nlMaxHinges: 20,
    nlMaxIter: 50, nlTol: 1e-6, nlIncrements: 10, ilResponse: 'moment', ilNodeId: null, ilElementId: null, ilPosition: 0.5,
    modelStore: { modelVersion: 1, model: {}, nodes: new Map() }, pdeltaOnModelNodes, knownIssueResultDisposition, errorText, eigenRefusalText, localizeEngineText,
    amplification: () => ({ b2: 1.2, stable: true }),
    t: (s: string) => s, tp: (_s: string, p: any) => p.error,
    recheckStore: { noteSolved: vi.fn() },
  };
  const store: Record<string, any> = {};
  for (const name of ['Modal', 'Buckling', 'PDelta']) {
    const field = name[0]!.toLowerCase() + name.slice(1) + 'Result3D';
    // PDelta's store field is pdeltaResult3D.
    const key = name === 'PDelta' ? 'pdeltaResult3D' : field;
    store[key] = null;
    store[`set${name}Result3D`] = (r: any) => store[key] = r;
    store[`clear${name}3D`] = () => store[key] = null;
  }
  store.spectralResult3D = null;
  store.clearSpectral3D = () => store.spectralResult3D = null;
  scope.resultsStore = store;
  for (const name of ['forgetPDelta', 'forgetModal', 'forgetBuckling', 'settingsKey']) scope[name] = handler(name, scope);
  scope.runStamp = (a: string) => `${scope.modelStamp()}|${scope.settingsKey(a)}`;
  return scope;
}

describe('advanced reruns retire panel, viewport and report results', () => {
  it('a modal rerun retires spectral results built on the previous modes', () => {
    for (const second of [{ modes: [{ frequency: 3, period: 1 / 3 }] }, refusal]) {
      const scope = setup();
      scope.wasmModal3D = vi.fn().mockReturnValueOnce({ modes: [{ frequency: 2, period: 0.5 }] }).mockReturnValueOnce(second);
      const run = handler('handleModal', scope);
      run();
      scope.resultsStore.spectralResult3D = { baseShearX: 13579 };
      run();
      expect(scope.resultsStore.spectralResult3D).toBeNull();
    }
  });
  it.each(['Modal', 'Buckling'] as const)('%s success then thrown/string refusal cannot retain factors or modes', name => {
    for (const throws of [true, false]) {
      const scope = setup();
      const result = name === 'Modal' ? { modes: [{ frequency: 12345, period: 1 }] } : { factors: [12345] };
      scope[`wasm${name}3D`] = vi.fn().mockReturnValueOnce(result).mockImplementationOnce(() => {
        if (throws) throw refusal;
        return refusal;
      });
      const run = handler(`handle${name}`, scope);
      run();
      const key = name.toLowerCase();
      expect(scope[`${key}Result`]).toEqual(result);
      expect(scope.advancedResults[key]).toBeTruthy();
      run();
      expect(scope[`${key}Result`]).toBeNull();
      expect(scope.resultsStore[`${key}Result3D`]).toBeNull();
      expect(scope.advancedResults[key]).toBeUndefined();
      expect(JSON.stringify(scope.advancedResults)).not.toContain('12345');
      expect(scope.solveError).toContain('#741');
      expect(scope.solveError).not.toContain('structuredDiagnostics');
      expect(scope.solving).toBe(false);
    }
  });
  it('P-Delta with a nested refusal after a clean run keeps only the diagnostic', () => {
    const scope = setup();
    scope.amplification = () => ({ b2: 7.654321, stable: true });
    scope.wasmPDelta3D = vi.fn().mockReturnValueOnce({ converged: true, iterations: 2, results: {} })
      .mockReturnValueOnce({ converged: true, iterations: 2, results: { displacements: [{ ux: 987654 }], structuredDiagnostics: [diagnostic] } });
    const run = handler('handlePDelta', scope);
    run();
    expect(scope.resultsStore.pdeltaResult3D).toBeTruthy();
    expect(scope.advancedResults.pdelta.b2Factor).toBe(7.654321);
    run();
    expect(scope.pdeltaResult).toBeNull();
    expect(scope.resultsStore.pdeltaResult3D).toBeNull();
    expect(scope.advancedResults.pdelta).toBeUndefined();
    expect(JSON.stringify(scope.advancedResults)).not.toMatch(/7\.654321|987654/);
    expect(scope.solveError).toContain('#741');
    expect(scope.solving).toBe(false);
    expect(source).toContain('pdeltaResult && !knownIssueResultDisposition(pdeltaResult).refused');
  });
  it.each(['Modal', 'Buckling'] as const)('%s returned with a refusal after a clean run keeps only the diagnostic', name => {
    const scope = setup();
    const clean = name === 'Modal' ? { modes: [{ frequency: 2, period: 0.5 }], totalMass: 3 } : { factors: [2] };
    const refused = name === 'Modal'
      ? { modes: [{ frequency: 12345, period: 1 }], totalMass: 54321, structuredDiagnostics: [diagnostic] }
      : { factors: [12345], structuredDiagnostics: [diagnostic] };
    scope[`wasm${name}3D`] = vi.fn().mockReturnValueOnce(clean).mockReturnValueOnce(refused);
    const run = handler(`handle${name}`, scope);
    const key = name.toLowerCase();
    run();
    expect(scope[`${key}Result`]).toEqual(clean);
    expect(scope.resultsStore[`${key}Result3D`]).toEqual(clean);
    run();
    expect(scope[`${key}Result`]).toBeNull();
    expect(scope.resultsStore[`${key}Result3D`]).toBeNull();
    expect(scope.advancedResults[key]).toBeUndefined();
    expect(JSON.stringify(scope.advancedResults)).not.toMatch(/12345|54321/);
    expect(scope.solveError).toContain('#741');
    expect(scope.solving).toBe(false);
  });
});

it('phone and tablet controls have unconditional 44px targets and at least 12px text', () => {
  expect(() => compile(source, { filename: 'ProAdvancedTab.svelte', generate: 'server' })).not.toThrow();
  expect(source).toContain('@media (max-width: 810px)');
  expect(source).toMatch(/button, input, select, summary, \.adv-check \{ min-height: 44px; min-width: 44px;/);
  for (const match of source.matchAll(/font-size:\s*([\d.]+)rem/g)) expect(Number(match[1])).toBeGreaterThanOrEqual(0.75);
  expect(source).toContain('.adv-label, .adv-run-btn, .adv-chip { white-space: normal; }');
});

it('moving-load catch renders the localized refusal rather than its JSON', () => {
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  expect(() => compile(moving, { filename: 'ProMovingLoadsPanel.svelte', generate: 'server' })).not.toThrow();
  const expression = moving.match(/error = e instanceof DOMException[^;]+;/)![0];
  const runCatch = new Function('e', 'errorText', 'localizeEngineText', 't', `let error; ${expression}; return error;`);
  const render = (error: unknown) => runCatch(error, errorText, localizeEngineText, (key: string) => key);
  for (const error of [new Error(refusal), refusal]) {
    const message = render(error);
    expect(message).toContain('#741');
    expect(message).not.toMatch(/ENGINE|structuredDiagnostics/);
  }
  expect(render(new DOMException('interrupted', 'AbortError'))).toBe('train.analysisCancelled');
  expect(render(new Error('Connection lost'))).toBe('Connection lost');
});

it('time-history success then refusal clears chart, peaks and selected node', () => {
  const th = readFileSync(new URL('../../../components/pro/dynamics/TimeHistoryPanel.svelte', import.meta.url), 'utf8');
  const start = th.indexOf('  function run() {'), end = th.indexOf('\n  }', start) + 4;
  const scope: Record<string, any> = {
    timeHistoryView: { result: null as any, set(r: any) { this.result = r; }, clear() { this.result = null; } },
    nodeId: null, running: false, onError: vi.fn(), save: vi.fn(), spec: { ground: { x: {}, y: {}, z: {} } },
    buildDynamicInput: () => ({}), timeHistoryInput: () => ({}), spectrumSa: null, component: 'ux', onMemberNodes: (r: unknown) => r,
    modelStore: { modelVersion: 1 }, peakNode: () => 12345, errorText, timeHistoryRefusal, localizeEngineText, te: (m: unknown) => String(m), t: (s: string) => s,
    solveTimeHistory3D: vi.fn().mockReturnValueOnce({ peakDisplacements: [12345] }).mockImplementationOnce(() => { throw refusal; }),
  };
  const run = new Function('scope', `with(scope) { ${ts.transpile(th.slice(start, end))}; return run; }`)(scope);
  run(); expect(scope.timeHistoryView.result).toBeTruthy();
  run(); expect(scope.timeHistoryView.result).toBeNull(); expect(scope.nodeId).toBeNull();
  expect(scope.onError.mock.calls.at(-1)[0]).toContain('#741');
});

it.each([
  'pro/dynamics/TimeHistoryPanel.svelte', 'pro/ProForcesReport.svelte',
  'pro/ProResultTableModes.svelte', 'toolbar/ToolbarAdvanced.svelte',
])('updated consumer %s compiles', path => {
  const s = readFileSync(new URL(`../../../components/${path}`, import.meta.url), 'utf8');
  expect(() => compile(s, { filename: path, generate: 'server' })).not.toThrow();
});

it('handleHarmonic success then a thrown refusal leaves no previous numbers', async () => {
  for (const failure of [new Error(refusal), refusal]) {
    const scope = setup();
    Object.assign(scope, {
      harmNPoints: 2, harmFMin: 1, harmFMax: 2, harmNodeId: 1, harmDamping: 0.05, harmDir: 'X', harmonicElapsed: null,
      densityRecord: () => ({}), defaultFreeNode: () => 1, performance: { now: () => 0 }, harmResult: null,
    });
    scope.solveHarmonic3DAsync = vi.fn().mockResolvedValueOnce({ peakAmplitude: 12345 }).mockRejectedValueOnce(failure);
    const run = handler('handleHarmonic', scope);
    await run();
    expect(JSON.stringify(scope.harmResult)).toContain('12345');
    expect(scope.advancedResults.harmonic.peakAmplitude).toBe(12345);
    await run();
    expect(scope.harmResult).toBeNull();
    expect(scope.advancedResults.harmonic, 'the report does not keep the earlier sweep').toBeUndefined();
    expect(scope.harmError).toContain('#741');
    expect(scope.harmError).not.toContain('structuredDiagnostics');
    expect(scope.harmRunning).toBe(false);
    expect(scope.solveError, 'another analysis on screen is not handed the error').toBeNull();
  }
});

it('a harmonic sweep that finishes after the model changed is not shown', async () => {
  const scope = setup();
  let version = 1;
  Object.assign(scope, {
    harmNPoints: 2, harmFMin: 1, harmFMax: 2, harmNodeId: 1, harmDamping: 0.05, harmDir: 'X', harmonicElapsed: null,
    densityRecord: () => ({}), defaultFreeNode: () => 1, performance: { now: () => 0 }, harmResult: null,
    modelStamp: () => `1:${version}`,
    solveHarmonic3DAsync: vi.fn(async () => { version = 2; return { peakAmplitude: 12345 }; }),
  });
  await handler('handleHarmonic', scope)();
  expect(scope.harmResult).toBeNull();
  expect(scope.advancedResults.harmonic).toBeUndefined();
  expect(scope.harmError).toBe('proAnalysis.discardedStale');
  expect(scope.harmRunning).toBe(false);
});

it('a harmonic sweep whose settings change while it runs is discarded, not shown under the new ones', async () => {
  for (const change of [
    (s: Record<string, any>) => { s.harmDir = 'Y'; },
    (s: Record<string, any>) => { s.harmDamping = 0.2; },
    (s: Record<string, any>) => { s.harmNodeId = 2; },
    (s: Record<string, any>) => { s.harmFMax = 30; },
    (s: Record<string, any>) => { s.harmNPoints = 50; },
  ]) {
    const scope = setup();
    Object.assign(scope, {
      harmNPoints: 2, harmFMin: 1, harmFMax: 2, harmNodeId: 1, harmDamping: 0.05, harmDir: 'X', harmonicElapsed: null,
      densityRecord: () => ({}), defaultFreeNode: () => 1, performance: { now: () => 0 }, harmResult: null,
    });
    scope.solveHarmonic3DAsync = vi.fn(async (config: any) => { change(scope); return { peakAmplitude: 1, dir: config.responseDof }; });
    await handler('handleHarmonic', scope)();
    expect(scope.harmResult).toBeNull();
    expect(scope.advancedResults.harmonic).toBeUndefined();
    expect(scope.harmError).toBe('proAnalysis.discardedStale');
    expect(scope.stamp).not.toHaveBeenCalled();
  }
});

it('a harmonic sweep run with unchanged settings is published with them', async () => {
  const scope = setup();
  Object.assign(scope, {
    harmNPoints: 2, harmFMin: 1, harmFMax: 2, harmNodeId: 1, harmDamping: 0.05, harmDir: 'X', harmonicElapsed: null,
    densityRecord: () => ({}), defaultFreeNode: () => 1, performance: { now: () => 0 }, harmResult: null,
  });
  scope.solveHarmonic3DAsync = vi.fn(async () => ({ peakAmplitude: 1 }));
  await handler('handleHarmonic', scope)();
  expect(scope.advancedResults.harmonic).toMatchObject({ direction: 'X', damping: 0.05, node: 1 });
  expect(scope.stamp).toHaveBeenCalledWith('harmonic');
});

it('the run stamp of each stability analysis changes with the settings it ran with', () => {
  const scope = setup();
  const key = (a: string) => scope.settingsKey(a);
  const before = { buckling: key('buckling'), secondOrder: key('secondOrder'), pushover: key('pushover') };
  scope.loadSources = { ...scope.loadSources, buckling: 'combo:1' };
  expect(key('buckling')).not.toBe(before.buckling);
  expect(key('secondOrder'), 'each analysis has its own loads').toBe(before.secondOrder);
  for (const edit of [{ soMethod: 'corotational' }, { imperfOn: true }]) {
    const s = setup(); const was = s.settingsKey('secondOrder');
    Object.assign(s, edit);
    expect(s.settingsKey('secondOrder'), JSON.stringify(edit)).not.toBe(was);
  }
  const s = setup(); s.imperfOn = true; const was = s.settingsKey('secondOrder');
  s.imperfDir = 'Y';
  expect(s.settingsKey('secondOrder')).not.toBe(was);
  const p = setup(); p.pushPattern = 'uniform'; const px = p.settingsKey('pushover');
  p.pushDir = 'Y';
  expect(p.settingsKey('pushover')).not.toBe(px);
});

it('the pushover run stamp changes with its target kind and value', () => {
  const s = setup();
  const none = s.settingsKey('pushover');
  s.pushTargetKind = 'shear';
  const shear = s.settingsKey('pushover');
  expect(shear, 'target kind').not.toBe(none);
  s.pushTarget = 250;
  const shear250 = s.settingsKey('pushover');
  expect(shear250, 'target value').not.toBe(shear);
  s.pushTargetKind = 'displacement';
  expect(s.settingsKey('pushover'), 'same value, other kind').not.toBe(shear250);
});

it('a moving-load envelope returned with a refusal shows the refusal and no envelope values', async () => {
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  const start = moving.indexOf('    try {\n      const swept = await sweepTrains3D(');
  const end = moving.indexOf('\n    } finally {', start);
  const body = ts.transpile(`async function sweep() {${moving.slice(start, end)}\n    } finally {}}`, { target: ts.ScriptTarget.ES2022 });
  const scope: Record<string, any> = {
    result: null, error: null, notes: [], resultProvenance: null, progress: null, controller: { signal: null },
    input: { base: {}, path: [], trains: [], step: 1, path2: null }, provenance: () => 'p', at: 'm:1', modelAt: () => 'm:1', resultAt: null, asked: 't', sweepAsked: () => 't',
    knownIssueResultDisposition, errorText, t: (s: string) => s,
    sweepTrains3D: async () => ({ positions: 4, path: [], elements: new Map([[1, { mz: { max: { value: 12345 } } }]]), structuredDiagnostics: [diagnostic] }),
  };
  await new Function('scope', `with (scope) { ${body}; return sweep; }`)(scope)();
  expect(scope.result).toBeNull();
  expect(scope.resultProvenance).toBeNull();
  expect(scope.error).toContain('#741');
  expect(scope.notes.join()).not.toContain('#741');
});

it('a load-train envelope that finishes after the model changed is discarded', async () => {
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  const start = moving.indexOf('    const at = modelAt();');
  const end = moving.indexOf('\n    } finally {', start);
  const body = ts.transpile(`async function sweep() {${moving.slice(start, end)}\n    } finally {}}`, { target: ts.ScriptTarget.ES2022 });
  let version = 1;
  const scope: Record<string, any> = {
    result: null, error: null, notes: [], resultProvenance: null, progress: null, controller: { signal: null }, resultAt: null,
    input: { base: {}, path: [], trains: [], step: 1, path2: null }, provenance: () => 'p', modelAt: () => `1:${version}`, sweepAsked: () => 't',
    knownIssueResultDisposition, errorText, t: (s: string) => s,
    sweepTrains3D: async () => { version = 2; return { positions: 4, path: [], elements: new Map([[1, { mz: { max: { value: 12345 } } }]]) }; },
  };
  await new Function('scope', `with (scope) { ${body}; return sweep; }`)(scope)();
  expect(scope.result).toBeNull();
  expect(scope.error).toBe('proAnalysis.discardedStale');
  version = 1;
  scope.sweepTrains3D = async () => ({ positions: 4, path: [], elements: new Map() });
  scope.error = null;
  await new Function('scope', `with (scope) { ${body}; return sweep; }`)(scope)();
  expect(scope.result?.positions).toBe(4);
  expect(scope.resultAt).toBe('1:1');
});

function movingSweep(scope: Record<string, any>) {
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  const start = moving.indexOf('    const at = modelAt();');
  const end = moving.indexOf('\n    } finally {', start);
  const body = ts.transpile(`async function sweep() {${moving.slice(start, end)}\n    } finally {}}`, { target: ts.ScriptTarget.ES2022 });
  return new Function('scope', `with (scope) { ${body}; return sweep; }`)(scope);
}
function movingScope(extra: Record<string, any>) {
  return {
    result: null, error: null, notes: [], resultProvenance: null, progress: null, controller: { signal: null }, resultAt: null,
    input: { base: {}, path: [], trains: [], step: 1, path2: null }, provenance: () => 'p', modelAt: () => '1:1',
    knownIssueResultDisposition, errorText, t: (s: string) => s, ...extra,
  } as Record<string, any>;
}

it('a load-train envelope is discarded when the train or the second path changes during the sweep, and kept when only the selection does', async () => {
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  const asked = moving.match(/  const sweepAsked = [^\n]+/)![0];
  for (const change of ['train', 'path2', 'selection'] as const) {
    const scope = movingScope({ train: 'HS20', spacingStep: 1, pathIds: [1, 2], path2Ids: [], step: 0.5, gauge: 1.8 });
    scope.vehicle = () => scope.train;
    scope.sweepAsked = new Function('scope', `with (scope) { ${ts.transpile(asked, { target: ts.ScriptTarget.ES2022 })}; return sweepAsked; }`)(scope);
    scope.sweepTrains3D = async () => {
      if (change === 'train') scope.train = 'HL93';
      else if (change === 'path2') scope.path2Ids = [9];
      else scope.pathIds = [7];
      return { positions: 4, path: [], elements: new Map() };
    };
    await movingSweep(scope)();
    if (change !== 'selection') {
      expect(scope.result, change).toBeNull();
      expect(scope.error, change).toBe('proAnalysis.discardedStale');
    } else {
      expect(scope.result?.positions, 'the sweep runs the path selected when it started').toBe(4);
      expect(scope.error).toBeNull();
    }
  }
});

it('a model edit retires a completed sweep\'s refusal with its envelope', async () => {
  let version = 1;
  const moving = readFileSync(new URL('../../../components/pro/ProMovingLoadsPanel.svelte', import.meta.url), 'utf8');
  const scope = movingScope({
    modelAt: () => `1:${version}`, sweepAsked: () => 't',
    sweepTrains3D: async () => ({ positions: 4, path: [], elements: new Map([[1, {}]]), structuredDiagnostics: [diagnostic] }),
  });
  await movingSweep(scope)();
  expect(scope.result).toBeNull();
  expect(scope.error).toContain('#741');
  const start = moving.indexOf('  function retireStale(');
  const end = moving.indexOf('\n  }', start) + 4;
  const retire = new Function('scope', `with (scope) { ${ts.transpile(moving.slice(start, end), { target: ts.ScriptTarget.ES2022 })}; return retireStale; }`)(scope);
  retire('1:1');
  expect(scope.error, 'the same model keeps its refusal').toContain('#741');
  version = 2;
  retire('1:2');
  expect(scope.error).toBeNull();
  expect(scope.result).toBeNull();
});

it('records a harmonic run in the stamp only when its result is not refused', async () => {
  for (const [result, recorded] of [[{ peakAmplitude: 0.01, responsePoints: [] }, true], [{ structuredDiagnostics: [diagnostic] }, false]] as const) {
    const scope = setup();
    Object.assign(scope, {
      densityRecord: () => ({}), defaultFreeNode: () => 1, harmNodeId: null, harmFMin: 1, harmFMax: 2, harmNPoints: 2,
      harmDamping: 0.05, harmDir: 'X', harmResult: null, harmonicElapsed: null,
      solveHarmonic3DAsync: async () => result,
    });
    await handler('handleHarmonic', scope)();
    expect(scope.harmError).toBeNull();
    expect(scope.recheckStore.noteSolved.mock.calls).toEqual(recorded ? [['harmonic']] : []);
  }
});

describe('retiring a result on a model change', () => {
  it('forgets the run but leaves the mass breakdown to the store, which ties it to the model', async () => {
    const { analysisGroup } = await import('../../store/pro-analyses.svelte');
    for (const a of ['modal', 'timeHistory', 'harmonic', 'buckling', 'pushover', 'staged'] as const) {
      const scope = setup();
      const report = { totalT: 12, selfWeightT: 10, pointT: 2, excludedNodalKN: 0 };
      Object.assign(scope, {
        stamps: { [a]: '1:1' }, analysisGroup, proAnalyses: { massReport: report },
        REPORT_KEY: { pushover: 'pushover', harmonic: 'harmonic' },
        nlResult: null, harmResult: null, ilResult: null, stagedResult: {},
      });
      handler('forget', scope)(a);
      expect(scope.stamps).toEqual({});
      expect(scope.proAnalyses.massReport, a).toBe(report);
      expect(scope.stagedResult, a).toEqual(a === 'staged' ? null : {});
    }
  });
});
