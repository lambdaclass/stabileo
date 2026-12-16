import { describe, it, expect, beforeEach, vi } from 'vitest';
import { unifiedPlates } from '../../features';
import { recheckStore, createRecheckStore } from '../recheck.svelte';
import { RESULTS_VERSION } from '../../provenance/registry';
import { RESULT_CHANGES, RESULT_CHANGES as CURRENT_RESULT_CHANGES } from '../../provenance/full-registry';
import { resultsStore } from '../results.svelte';
import '../index';
import { STEEL, steelTruss } from './recheck-fixtures';

const KNOWN_LANDINGS = ['10048eec5d40719fe8d256f5477bfe7f91ea734a', '108ae8a2d341b368bc41cba8fc5fa70172cfffb9'];

describe('recheckStore', () => {
  beforeEach(() => recheckStore.reset());

  it.each(['2d', '3d', 'pro'])('known wrong result: #2529 reopening a %s project from the wind release finds the subsequent beam detailing correction', async mode => {
    const released = RESULT_CHANGES.changes.find(c => c.id === 'wind-two-part-moments')!;
    const cutoff = 'beam-cutoff-section-shear';
    recheckStore.noteSolved('linear');
    const stamp = recheckStore.capture()!;
    const reopen = async (resultsVersion: number, assemblies: unknown[]) => {
      recheckStore.reset();
      recheckStore.openProject({ ...(steelTruss() as object), detailing: { assemblies }, solvedWith: { ...stamp, resultsVersion } } as never, mode);
      await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
      return recheckStore.assessment?.changes.map(c => c.id) ?? [];
    };
    const beam = [{ kind: 'beamLine' }];
    expect(await reopen(released.resultsVersion, beam)).toContain(cutoff);
    expect(await reopen(RESULTS_VERSION, beam)).not.toContain(cutoff);
    expect(await reopen(released.resultsVersion, [])).not.toContain(cutoff);
  });

  it('a new project belongs to this build: no notice, nothing stale', async () => {
    expect(recheckStore.noticeOpen).toBe(false);
    expect(recheckStore.stale).toBe(false);
    expect(recheckStore.capture()?.resultsVersion).toBe(RESULTS_VERSION);
  });

  it('an unstamped project opens with the notice; acknowledging leaves it stale until solved', async () => {
    recheckStore.openProject(steelTruss(), 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.noticeOpen).toBe(true);
    expect(recheckStore.stale).toBe(true);
    expect(recheckStore.assessment?.changes.some((c) => c.id === 'cirsoc301-tension-needs-connection')).toBe(true);

    recheckStore.acknowledge();
    expect(recheckStore.noticeOpen).toBe(false);
    expect(recheckStore.stale).toBe(true);

    recheckStore.noteSolved('linear');
    expect(recheckStore.stale).toBe(false);
    const stamp = recheckStore.capture()!;
    expect(stamp.resultsVersion).toBe(RESULTS_VERSION);
    expect(stamp.analyses).toEqual(['linear']);
  });

  describe.each(['checkout', 'shared landing', 'separate landings'] as const)('%s', history => {
    // A stacked pull request numbers the registry from its base branch's first-parent history, not main's.
    const offMain = history === 'checkout' && !!process.env.RETAINED_SPAN_LANDING && !KNOWN_LANDINGS.includes(process.env.RETAINED_SPAN_LANDING);
    it.skipIf(offMain)('keeps telling a project solved in this build that its loads came from an older generator, until they are generated again', async () => {
      const retained = 'gravity-retained-span-midpoint';
      const lastPair = ['gravity-physical-thresholds', 'gravity-resolved-cover'];
      const registry = history === 'checkout' ? RESULT_CHANGES : {
        ...RESULT_CHANGES,
        changes: RESULT_CHANGES.changes.map(c => ({
          ...c,
          resultsVersion: lastPair.includes(c.id) || (c.id === retained && history === 'shared landing')
            ? RESULTS_VERSION
            : c.id === retained ? RESULTS_VERSION - 1 : Math.min(c.resultsVersion, RESULTS_VERSION - 1),
        })),
      };
      const store = history === 'checkout' ? recheckStore : createRecheckStore(async () => {
        const module = await import('../../provenance/applicability');
        return {
          ...module,
          assessProject: (...args: Parameters<typeof module.assessProject>) =>
            module.assessProject(args[0], args[1], args[2], registry, args[4], args[5]),
        };
      });
      const generated = (resultsVersion?: number) => ({
        ...(steelTruss() as object),
        loads: [{ type: 'distributed3d', data: { caseId: 1, generatedBy: 'cirsoc-101' } }],
        designData: { loadBasis: resultsVersion === undefined ? {} : { resultsVersion } },
        solvedWith: { ...store.capture()!, analyses: ['linear'] },
      }) as never;
      store.openProject(generated(), 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.noticeOpen).toBe(true);
      expect(store.assessment?.changes.map((c) => c.id)).toContain('generated-area-loads-headroom');
      store.acknowledge();
      store.noteSolved('linear');
      const solved = { ...(generated() as object), solvedWith: store.capture() };
      store.reset();
      store.openProject(solved as never, 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.noticeOpen).toBe(true);
      const common = [
        'generated-area-loads-headroom', 'snow-panel-geometry', 'concentrated-live-actions', 'gravity-width-mass',
        'gravity-stations-and-exact-coverage', 'gravity-coverage-decisions', 'gravity-exact-ownership',
        'gravity-local-deck-coverage',
      ];
      const sharedIds = [...common, ...lastPair, retained];
      const separateIds = [...common, retained, ...lastPair];
      const sharedLanding = KNOWN_LANDINGS[0];
      const landing = process.env.RETAINED_SPAN_LANDING;
      if (history === 'checkout') expect(KNOWN_LANDINGS).toContain(landing);
      const shared = history === 'shared landing' || (history === 'checkout' && landing === sharedLanding);
      const expectNotices = (afterHeadroom = false) => {
        const expected = (ids: string[]) => afterHeadroom ? ids.slice(1) : ids;
        const notices = store.assessment?.changes.map(c => c.id);
        if (history === 'checkout') {
          const versions = [retained, ...lastPair].map(id => registry.changes.find(c => c.id === id)!.resultsVersion);
          expect(versions).toEqual(shared ? [114, 114, 114] : [130, 133, 133]);
        }
        expect(notices).toEqual(expected(shared ? sharedIds : separateIds));
      };
      expectNotices();
      store.reset();
      store.openProject({ ...solved, designData: { loadBasis: { resultsVersion: RESULTS_VERSION } } } as never, 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.noticeOpen).toBe(false);
      store.reset();
      if (history === 'checkout') {
        store.openProject(generated(131), 'pro');
        await vi.waitFor(() => expect(store.pending).toBe(false));
        expect(store.assessment?.changes.map(c => c.id)).toEqual(shared ? [] : lastPair);
        expect(store.noticeOpen).toBe(!shared);
        store.reset();
      } else {
        store.openProject(generated(RESULTS_VERSION - 1), 'pro');
        await vi.waitFor(() => expect(store.pending).toBe(false));
        expect(store.assessment?.changes.map(c => c.id)).toEqual(history === 'separate landings' ? lastPair : [...lastPair, retained]);
        store.reset();
      }
      const headroom = RESULT_CHANGES.changes.find((c) => c.id === 'generated-area-loads-headroom')!.resultsVersion;
      store.openProject(generated(headroom - 1), 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.assessment?.changes.map((c) => c.id)).toContain('generated-area-loads-headroom');
      store.reset();
      store.openProject(generated(headroom), 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expectNotices(true);
      expect(store.noticeOpen).toBe(true);
      store.reset();
      const { designData: _basis, ...unstamped } = generated() as unknown as Record<string, unknown>;
      store.openProject(unstamped as never, 'pro');
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.assessment?.changes.map((c) => c.id)).toContain('generated-area-loads-headroom');
    });
  });

  it.each(['2d', '3d', 'pro'])('#2144 keeps the exact snow regeneration notices after re-solving in %s', async mode => {
    const snapshot = {
      analysisMode: mode,
      loadCases: [{ id: 1, type: 'S' }],
      loads: [{ type: 'distributed', data: { caseId: 1, generatedBy: 'load-plan' } }],
      designData: { loadBasis: { resultsVersion: 0 } },
      solvedWith: recheckStore.capture(),
    };
    const expected = [
      'snow-combination-provenance', 'snow-combination-validation', 'snow-companion-basis', 'snow-pair-coverage',
      'concentrated-live-actions', 'generated-area-loads-headroom', 'gravity-physical-thresholds', 'gravity-retained-span-midpoint', ...(mode === '2d' ? [] : ['gravity-resolved-cover', 'gravity-retained-bay-headroom', 'gravity-strict-headroom']), 'snow-crossing-profile', 'snow-drift-coverage', 'snow-fallback-runs',
      'snow-flat-frame', 'snow-local-boundaries', 'snow-member-loading', 'snow-orientation-factors', 'snow-panel-geometry', 'snow-quadratic-intensity',
      'snow-ridge-mesh', 'snow-ridge-orientations', 'snow-roof-connectivity',
      'snow-roof-rotation', 'snow-roof-step', 'snow-selected-subsets', 'snow-surface-regions', 'snow-surface-support',
    ].sort();
    recheckStore.openProject(snapshot, mode);
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.assessment?.changes.map(c => c.id).sort()).toEqual(expected);
    recheckStore.acknowledge();
    for (const analysis of ['linear', 'pdelta', 'plastic'] as const) {
      recheckStore.noteSolved(analysis);
      const saved = { ...snapshot, solvedWith: recheckStore.capture() };
      recheckStore.reset();
      recheckStore.openProject(saved, mode);
      await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
      expect(recheckStore.assessment?.changes.map(c => c.id).sort()).toEqual(expected);
      expect(recheckStore.noticeOpen).toBe(true);
    }
    recheckStore.reset();
    recheckStore.openProject({ ...snapshot, designData: { loadBasis: { resultsVersion: RESULTS_VERSION } } }, mode);
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.assessment?.changes.map(c => c.id)).toEqual([]);
    expect(recheckStore.noticeOpen).toBe(false);
  });

  it.each(['2d', '3d', 'pro'])('keeps the exact wind regeneration notices after re-solving in %s', async mode => {
    for (const type of ['W', 'Wa']) {
      const snapshot = { analysisMode: mode, loadCases: [{ id: 1, type }], loads: [{ type: 'distributed', data: { caseId: 1, generatedBy: 'load-plan' } }], designData: { loadBasis: { resultsVersion: 0 } }, solvedWith: recheckStore.capture() };
      const expected = ['generated-area-loads-headroom', 'gravity-physical-thresholds', ...(mode === '2d' ? [] : ['gravity-resolved-cover']), 'gravity-retained-span-midpoint', 'snow-panel-geometry', 'wind-apex-torque', 'wind-band-width-and-shares', 'wind-carriers-and-continuous-width', 'wind-member-pressure-transfer', 'wind-physical-apex', 'wind-physical-pressure-field', 'wind-plan-couple-and-sign-face', 'wind-pressure-at-member-cuts', 'wind-pressure-work-moments', 'wind-triangular-and-sign-minimum', 'wind-triangular-centroid'];
      expected.unshift('concentrated-live-actions');
      expected.push('wind-two-part-moments');
      recheckStore.openProject(snapshot, mode);
      await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
      expect(recheckStore.assessment?.changes.map(c => c.id).sort()).toEqual(expected);
      recheckStore.acknowledge();
      for (const analysis of ['linear', 'pdelta', 'plastic'] as const) {
        recheckStore.noteSolved(analysis);
        const saved = { ...snapshot, solvedWith: recheckStore.capture() };
        recheckStore.reset();
        recheckStore.openProject(saved, mode);
        await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
        expect(recheckStore.assessment?.changes.map(c => c.id).sort()).toEqual(expected);
        expect(recheckStore.noticeOpen).toBe(true);
      }
      recheckStore.reset();
      recheckStore.openProject({ ...snapshot, designData: { loadBasis: { resultsVersion: RESULTS_VERSION } } }, mode);
      await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
      expect(recheckStore.assessment?.changes.map(c => c.id)).toEqual([]);
      expect(recheckStore.noticeOpen).toBe(false);
    }
  });

  it('keeps the notice up when live calc re-solves before it was read', async () => {
    recheckStore.openProject(steelTruss(), 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    recheckStore.noteSolved('linear');
    expect(recheckStore.stale).toBe(false);
    expect(recheckStore.noticeOpen).toBe(true);
  });

  it('carries one identity between tabs: reopening the captured snapshot after acknowledging does not ask again', async () => {
    recheckStore.openProject(steelTruss(), 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    recheckStore.acknowledge();
    const carried = { ...(steelTruss() as object), solvedWith: recheckStore.capture() };
    recheckStore.reset();
    recheckStore.openProject(carried as never, 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.noticeOpen).toBe(false);
    expect(recheckStore.stale).toBe(true);
  });

  it('a project stamped with this version opens silently', async () => {
    recheckStore.noteSolved('modal');
    const snap = { ...(steelTruss() as object), solvedWith: recheckStore.capture() };
    recheckStore.openProject(snap as never, 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.noticeOpen).toBe(false);
    expect(recheckStore.stale).toBe(false);
  });

  it('a malformed stamp reads as none (the conservative reading)', async () => {
    recheckStore.openProject({ ...(steelTruss() as object), solvedWith: { resultsVersion: 'x' } } as never, 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    expect(recheckStore.noticeOpen).toBe(true);
  });
});

describe('what ends the stale state', () => {
  beforeEach(() => recheckStore.reset());

  it('a modal run alone does not: the static results are still the older version\'s', async () => {
    recheckStore.openProject(steelTruss(), 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    recheckStore.noteSolved('modal');
    expect(recheckStore.stale).toBe(true);
    recheckStore.noteSolved('linear');
    expect(recheckStore.stale).toBe(false);
  });

  it('a P-Δ run with no second-order equilibrium does not', async () => {
    recheckStore.openProject(steelTruss(), 'pro');
    await vi.waitFor(() => expect(recheckStore.pending).toBe(false));
    const unconverged = { converged: false, isStable: false, iterations: 50, b2Factor: Infinity, results: { displacements: [], reactions: [], elementForces: [] } };
    resultsStore.setPDeltaWithoutEquilibrium(unconverged as never, true);
    expect(recheckStore.stale).toBe(true);
    expect(recheckStore.capture()?.analyses).toEqual([]);
  });
});

describe('lazy assessment', () => {
  it('uses the latest solve for the newer-build warning despite an old unread notice', async () => {
    const store = createRecheckStore();
    const stamp = store.capture()!;
    store.openProject({
      ...steelTruss() as object,
      solvedWith: { ...stamp, id: 'newer-solve', resultsVersion: RESULTS_VERSION + 1, analyses: ['linear'] },
      pendingRecheckNotice: {
        stamp: { ...stamp, id: 'old-unread-notice', resultsVersion: 0 },
        features: ['steelCirsoc301', 'steelTensionWithoutConnection'],
      },
    }, 'pro');
    expect(store.pending).toBe(true);
    expect(store.solvedWithNewer).toBe(true);
    await vi.waitFor(() => expect(store.pending).toBe(false));
    expect(store.assessment?.newer).toBe(true);
    expect(store.noticeOpen).toBe(true);
    expect(store.solvedWithNewer).toBe(true);
    store.acknowledge();
    expect(store.noticeOpen).toBe(false);
    expect(store.solvedWithNewer).toBe(true);
    store.noteSolved('linear');
    expect(store.solvedWithNewer).toBe(false);
  });

  it('does not load history for current or newer projects', () => {
    const load = vi.fn(() => import('../../provenance/applicability'));
    const store = createRecheckStore(load);
    store.openProject({ solvedWith: store.capture() });
    expect(load).not.toHaveBeenCalled();
    expect(store.noticeOpen).toBe(false);
    store.openProject({ solvedWith: { ...store.capture(), resultsVersion: RESULTS_VERSION + 1 } });
    expect(load).not.toHaveBeenCalled();
    expect(store.solvedWithNewer).toBe(true);
  });

  it('keeps failed loads pending and retries without losing the notice after a solve', async () => {
    const load = vi.fn(() => import('../../provenance/applicability'));
    load.mockRejectedValueOnce(new Error('offline'));
    const store = createRecheckStore(load);
    store.openProject(steelTruss(), 'pro');
    store.acknowledge();
    expect(store.noticeOpen).toBe(true);
    expect(store.stale).toBe(true);
    await vi.waitFor(() => expect(store.loadFailed).toBe(true));
    store.noteSolved('linear');
    await store.retry();
    expect(store.pending).toBe(false);
    expect(store.noticeOpen).toBe(true);
    expect(store.stale).toBe(false);
  });

  it.each(['reset', 'switch'])('ignores a delayed assessment after %s', async action => {
    const module = await import('../../provenance/applicability');
    let finish!: (value: typeof module) => void;
    const store = createRecheckStore(() => new Promise(resolve => { finish = resolve; }));
    const current = store.capture();
    store.openProject(steelTruss(), 'pro');
    if (action === 'reset') store.reset();
    else store.openProject({ solvedWith: current });
    finish(module);
    await Promise.resolve();
    expect(store.pending).toBe(false);
    expect(store.noticeOpen).toBe(false);
    expect(store.assessment?.changes ?? []).toEqual([]);
  });

  it('assesses the opening snapshot even if the caller mutates it while loading', async () => {
    const module = await import('../../provenance/applicability');
    let finish!: (value: typeof module) => void;
    const store = createRecheckStore(() => new Promise(resolve => { finish = resolve; }));
    const snapshot = { ...steelTruss() as object } as { elements: unknown[] };
    store.openProject(snapshot as never, 'pro');
    snapshot.elements = [];
    finish(module);
    await vi.waitFor(() => expect(store.pending).toBe(false));
    expect(store.assessment?.changes.some(c => c.id === 'cirsoc301-tension-needs-connection')).toBe(true);
  });
});

it('preserves original changes after failed download, automatic solve and save/reload in Basic', async () => {
  const store = createRecheckStore(() => Promise.reject(new Error('offline')));
  const old = { ...steelTruss() as object, analysisMode: '2d' };
  store.openProject(old, '2d');
  const original = store.captureNotice();
  expect(original).toBeDefined();
  await vi.waitFor(() => expect(store.loadFailed).toBe(true));
  store.noteSolved('linear');
  store.acknowledge();
  const saved = JSON.stringify({ ...old, solvedWith: store.capture(), pendingRecheckNotice: store.captureNotice() });
  const restored = createRecheckStore();
  restored.openProject(JSON.parse(saved), '2d');
  expect(restored.noticeOpen).toBe(true);
  expect(restored.capture()?.resultsVersion).toBe(RESULTS_VERSION);
  await vi.waitFor(() => expect(restored.pending).toBe(false));
  expect(restored.assessment?.solvedVersion).toBe(0);
  expect(restored.assessment?.changes.map(c => c.id)).toContain('cirsoc301-tension-needs-connection');
  expect(restored.captureNotice()).toEqual(original);
  expect(restored.noticeOpen).toBe(true);
  restored.acknowledge();
  expect(restored.captureNotice()).toBeUndefined();
  expect(restored.noticeOpen).toBe(false);
});


describe('edited projects with older provenance', () => {
  const frame = () => ({
    analysisMode: 'pro',
    materials: [[1, STEEL]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
  }) as import('../../provenance/model-features').FeatureSnapshot;
  const connectorFrame = (): ReturnType<typeof frame> => {
    const connector = { id: 1, nodeI: 1, nodeJ: 2, kShear: 0 };
    return { ...frame(), elements: [], connectors: [[1, connector]], regulations: { roles: { steel: { adapterId: 'eurocode3' } } } };
  };
  const oldStamp = () => {
    const { recorded: _recorded, ...stamp } = createRecheckStore().capture()!;
    return { ...stamp, resultsVersion: 4, analyses: ['linear' as const] };
  };

  it.each(['delayed', 'rejected'] as const)('keeps distinct opening results stale during %s loading', async loading => {
    const module = await import('../../provenance/applicability');
    let finish!: (value: typeof module) => void;
    const store = createRecheckStore(() => loading === 'rejected'
      ? Promise.reject(new Error('offline'))
      : new Promise(resolve => { finish = resolve; }));
    store.openProject({
      ...frame(), solidShells: [[1, {}]], solvedWith: { ...oldStamp(), id: 'opening-solve' },
      pendingRecheckNotice: { stamp: { ...oldStamp(), id: 'unread-notice', resultsVersion: 0 }, features: ['frameMembers'] },
    }, 'pro');
    expect(store.pending).toBe(true);
    expect(store.stale).toBe(true);
    if (loading === 'rejected') {
      await vi.waitFor(() => expect(store.loadFailed).toBe(true));
      expect(store.stale).toBe(true);
    } else {
      finish(module);
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.stale).toBe(true);
    }
    store.noteSolved('linear');
    expect(store.stale).toBe(false);
    expect(store.noticeOpen).toBe(true);
  });

  it('retains new shells after rejected loading, automatic solve and save/reload', async () => {
    const store = createRecheckStore(() => Promise.reject(new Error('offline')));
    const snapshot: import('../../provenance/model-features').FeatureSnapshot = { ...frame(), solidShells: [[1, {}]] };
    const original = { ...oldStamp(), id: 'unread-notice', resultsVersion: 0 };
    store.openProject({
      ...snapshot, solvedWith: { ...oldStamp(), id: 'opening-solve' },
      pendingRecheckNotice: { stamp: original, features: ['steelCirsoc301', 'steelTensionWithoutConnection'] },
    }, 'pro');
    expect(store.captureNotice()?.features).toContain('shells');
    await vi.waitFor(() => expect(store.loadFailed).toBe(true));
    store.noteSolved('linear');
    store.acknowledge(); // A failed load cannot acknowledge unread changes.
    const saved = JSON.stringify({ ...snapshot, solvedWith: store.capture(), pendingRecheckNotice: store.captureNotice() });
    const restored = createRecheckStore();
    restored.openProject(JSON.parse(saved), 'pro');
    expect(restored.stale).toBe(false);
    await vi.waitFor(() => expect(restored.pending).toBe(false));
    expect(restored.assessment?.changes.map(c => c.id)).toEqual(expect.arrayContaining([
      'solid-shell-local-stress-axes', 'cirsoc301-tension-needs-connection',
    ]));
    expect(restored.captureNotice()?.stamp).toEqual(original);
    expect(restored.noticeOpen).toBe(true);
    restored.acknowledge();
    expect(restored.captureNotice()).toBeUndefined();
  });

  it('a saved project without a linear result opens without the linear stability notice', async () => {
    const store = createRecheckStore();
    const stamp = store.capture()!;
    expect(stamp.analyses).toEqual([]);
    store.openProject({ ...frame(), solvedWith: stamp }, 'pro');
    await vi.waitFor(() => expect(store.pending).toBe(false));
    expect(store.assessment?.changes.map(c => c.id) ?? []).toEqual([]);
    expect(store.noticeOpen).toBe(false);
    expect(store.stale).toBe(false);
  });

  it('known wrong result: #1952: opening ordinary linear frames excludes staged path corrections', async () => {
    for (const analysisMode of ['2d', '3d', 'pro']) {
      const store = createRecheckStore();
      store.openProject({ ...frame(), analysisMode, solvedWith: { ...oldStamp(), resultsVersion: 30 } }, analysisMode);
      await vi.waitFor(() => expect(store.pending).toBe(false));
      expect(store.assessment?.changes.map(c => c.id)).not.toContain('staged-history-forces-unavailable');
      expect(store.noticeOpen).toBe(true);
      expect(store.stale).toBe(true);
    }
  });

  describe.each([false, true])('SSI notice registered: %s', (includeSSI) => {
    const RESULT_CHANGES = includeSSI ? CURRENT_RESULT_CHANGES : { ...CURRENT_RESULT_CHANGES, changes: CURRENT_RESULT_CHANGES.changes.filter(c => c.id !== 'ssi-support-reactions') };
  it('#2080 a frame solved before the containment diagnostics opens with exactly that notice and the ones after it', async () => {
    const module = await import('../../provenance/applicability');
    const precedingRegistry = {
      ...RESULT_CHANGES,
      changes: RESULT_CHANGES.changes.filter(c => c.id !== 'kinematic-translation-motion'),
    };
    const store = createRecheckStore(async () => ({
      ...module,
      assessProject: (...args: Parameters<typeof module.assessProject>) =>
        module.assessProject(args[0], args[1], args[2], precedingRegistry, args[4], args[5]),
    }));
    const combined = createRecheckStore();
    const concrete = { id: 1, name: 'H30', e: 25000, nu: STEEL.nu, rho: 25, fy: 30 };
    const snapshot: import('../../provenance/model-features').FeatureSnapshot & { solvedWith: unknown } = {
      ...frame(),
      materials: [[1, concrete], [2, { ...STEEL, id: 2 }]],
      elements: [...frame().elements!, [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 2, sectionId: 1 }]],
      solvedWith: { ...oldStamp(), resultsVersion: 30 },
    };
    store.openProject(snapshot, 'pro');
    combined.openProject(snapshot, 'pro');
    await vi.waitFor(() => expect(store.pending || combined.pending).toBe(false));
    if (includeSSI) {
    expect(combined.assessment?.changes.map(c => c.id).sort()).toEqual([
      ...store.assessment!.changes.map(c => c.id), 'kinematic-translation-motion',
    ].sort());
    } else {
    expect(combined.assessment?.changes.map(c => c.id).sort()).toEqual([
      ...store.assessment!.changes.map(c => c.id), 'kinematic-translation-motion', 'ssi-support-reactions',
    ].sort());
    }
    expect(combined.noticeOpen).toBe(true);
    expect(combined.stale).toBe(true);
    const allChanges = store.assessment?.changes ?? [];
    expect(allChanges?.filter(c => c.id === 'compensated-applied-force-totals')).toHaveLength(1);
    expect(allChanges.filter(c => c.id === 'explore-spatial-inertia')).toHaveLength(1);
    const rcNoticeIds = ['rc-beam-line-check-parity', 'rc-detailing-verification', 'rc-drawn-hoop-verification', 'rc-drawn-joint-and-corner-verification', 'rc-drawn-station-checks', 'rc-final-depth-drawing', 'rc-settled-seat-certification', 'rc-torsion-evidence', 'rc-torsion-shear-containment'];
    const reportNoticeId = 'steel-check-reported-lengths';
    expect(allChanges.filter(change => change.id === reportNoticeId)).toHaveLength(1);
    if (unifiedPlates()) rcNoticeIds.unshift('default-covers-table-20-5-1-3-1');
    const rcNotices = new Set(rcNoticeIds);
    expect(allChanges.filter(c => rcNotices.has(c.id)).map(c => c.id).sort()).toEqual(rcNoticeIds);
    {
      const store = { assessment: { changes: allChanges.filter(c => c.id !== 'compensated-applied-force-totals' && c.id !== 'explore-spatial-inertia' && c.id !== reportNoticeId && !rcNotices.has(c.id)) } };
      const steelReports = store.assessment.changes.filter(c => c.id === 'cirsoc301-report-operands');
      expect(steelReports.map(c => c.id)).toEqual(['cirsoc301-report-operands']);
      store.assessment.changes = store.assessment.changes.filter(c => !steelReports.includes(c));
      const steelSheetNotices = ['steel-held-interaction-and-shapes', 'steel-net-section-rupture', 'steel-slenderness-limits'];
      expect(store.assessment.changes.filter(c => steelSheetNotices.includes(c.id)).map(c => c.id).sort()).toEqual(steelSheetNotices);
      store.assessment.changes = store.assessment.changes.filter(c => !steelSheetNotices.includes(c.id));
    if (includeSSI) {
    expect(store.assessment?.changes.map(c => c.id).sort()).toEqual(['active-combination-completeness', 'adopted-column-interaction', 'adopted-column-tie-spacing', 'beam-adopted-reinforcement', 'beam-chord-deflection', 'beam-line-verification-coverage', 'beam-station-verification', 'beam-stock-cuts', 'cirsoc-axial-torsion-threshold', 'cirsoc-torsion-cage-verification', 'column-actual-bar-spacing', 'column-capacity-ratio-precision', 'column-mixed-splice', 'column-stock-dowel-anchorage', 'column-sway-moment-review', 'column-sway-stability', 'column-tie-zones', 'combined-section-shear-refusal', 'complete-concurrent-demands', 'concurrent-check-demands', 'concurrent-depth-and-load-context', 'concurrent-design-demands', 'concurrent-secondary-slenderness', 'concurrent-torsion-reinforcement', 'continuous-beam-final-cage', 'cracked-deflection-governing-set', 'default-covers-table-20-5-1-3-1', 'design-span-station-coverage', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'fail-closed-ratios', 'fixed-reinforcement-practical-maximum', 'flange-spans-and-behaviour', 'foundation-ground-assumptions', 'frame-row-force-coverage', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-diagram-extrema-design', 'member-recovery-round4', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'plastic-mixed-grade-members', 'provided-torsion-stirrups', 'reduced-stiffness-rank', 'rotated-column-edge-placement', 'safety-containment-diagnostics', 'schedule-actual-offcuts', 'secondary-shear-longitudinal', 'secondary-stirrup-legs', 'section-stress-cut-magnitudes', 'serviceability-depth-limits', 'shared-demand-completeness', 'shared-span-axis-and-torsion-provision', 'sheet-member-coverage', 'signed-service-deflections', 'slab-main-crack-spacing', 'slab-support-direction-depth', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'stair-landing-surface-levels', 'steel-cb-combination', 'steel-diagram-moment-gradient', 'steel-station-coordinates-and-shear', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates', 'torsion-secondary-shear'].filter(id => !rcNotices.has(id)));
    } else {
    expect(store.assessment?.changes.map(c => c.id).sort()).toEqual(['active-combination-completeness', 'adopted-column-interaction', 'adopted-column-tie-spacing', 'beam-adopted-reinforcement', 'beam-chord-deflection', 'beam-line-verification-coverage', 'beam-station-verification', 'beam-stock-cuts', 'cirsoc-axial-torsion-threshold', 'cirsoc-torsion-cage-verification', 'column-actual-bar-spacing', 'column-capacity-ratio-precision', 'column-mixed-splice', 'column-stock-dowel-anchorage', 'column-sway-moment-review', 'column-sway-stability', 'column-tie-zones', 'combined-section-shear-refusal', 'complete-concurrent-demands', 'concurrent-check-demands', 'concurrent-depth-and-load-context', 'concurrent-design-demands', 'concurrent-secondary-slenderness', 'concurrent-torsion-reinforcement', 'continuous-beam-final-cage', 'cracked-deflection-governing-set', 'default-covers-table-20-5-1-3-1', 'design-span-station-coverage', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'fail-closed-ratios', 'fixed-reinforcement-practical-maximum', 'flange-spans-and-behaviour', 'foundation-ground-assumptions', 'frame-row-force-coverage', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-diagram-extrema-design', 'member-recovery-round4', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'plastic-mixed-grade-members', 'provided-torsion-stirrups', 'reduced-stiffness-rank', 'rotated-column-edge-placement', 'safety-containment-diagnostics', 'schedule-actual-offcuts', 'secondary-shear-longitudinal', 'secondary-stirrup-legs', 'section-stress-cut-magnitudes', 'serviceability-depth-limits', 'shared-demand-completeness', 'shared-span-axis-and-torsion-provision', 'sheet-member-coverage', 'signed-service-deflections', 'slab-main-crack-spacing', 'slab-support-direction-depth', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'stair-landing-surface-levels', 'steel-cb-combination', 'steel-diagram-moment-gradient', 'steel-station-coordinates-and-shear', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates', 'torsion-secondary-shear'].filter(id => !rcNotices.has(id)));
    }
    }
    expect(store.noticeOpen).toBe(true);
    expect(store.stale).toBe(true);
  });
  });

  const openingNoticeIds = (registry = RESULT_CHANGES) => [
    'compensated-applied-force-totals', 'modal-repeated-eigenspace-completeness', 'static-modal-runtime-self-checks',
    'safety-containment-diagnostics', 'harmonic-modal-residual-checked',
    'linear-small-displacement-warning', 'harmonic-modal-or-direct-per-frequency',
    'connector-arm-mechanism-3d-refused', 'harmonic-omitted-modes', 'linear-stability-refusals', 'linear-pin-coupling', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-reference-and-initial-shaft-stiffness',
    'reduced-stiffness-rank', 'dynamics-rotary-inertia-advisory-deep-members',
    ...(registry.changes.some(c => c.id === 'ssi-support-reactions') ? ['ssi-support-reactions'] : []),
  ].map(id => registry.changes.find(c => c.id === id)!)
    .sort((a, b) => a.resultsVersion - b.resultsVersion || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map(c => c.id);

  describe.each([false, true])('SSI notice registered: %s', (includeSSI) => {
    const RESULT_CHANGES = includeSSI ? CURRENT_RESULT_CHANGES : { ...CURRENT_RESULT_CHANGES, changes: CURRENT_RESULT_CHANGES.changes.filter(c => c.id !== 'ssi-support-reactions') };
  it.each([false, true])('#1753: connector-only opening notices follow main-first merge order (shared pending version: %s)', async (sharedVersion) => {
    const module = await import('../../provenance/applicability');
    const mergedRegistry = {
      ...RESULT_CHANGES,
      currentResultsVersion: RESULT_CHANGES.currentResultsVersion + 2,
      changes: RESULT_CHANGES.changes.map(c => sharedVersion && c.prs.includes(1940)
        ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion }
        : c.id === 'linear-stability-refusals'
        ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion + 1 }
        : c.id === 'linear-pin-coupling'
          ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion + 2 } : c),
    };
    const store = createRecheckStore(async () => ({
      ...module,
      assessProject: (...args: Parameters<typeof module.assessProject>) =>
        module.assessProject(args[0], args[1], args[2], mergedRegistry, args[4], args[5]),
    }));
    const snapshot = connectorFrame();
    store.openProject({ ...snapshot, solvedWith: oldStamp() }, 'pro');
    await vi.waitFor(() => expect(store.pending).toBe(false));
    const received = store.assessment?.changes.map(c => c.id);
    const expected = openingNoticeIds(mergedRegistry);
    const tail = ['dynamics-rotary-inertia-advisory-deep-members', 'compensated-applied-force-totals', 'reduced-stiffness-rank', 'connector-arm-mechanism-3d-refused', 'harmonic-omitted-modes', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-reference-and-initial-shaft-stiffness']
      .map(id => mergedRegistry.changes.find(c => c.id === id)!)
      .sort((a, b) => a.resultsVersion - b.resultsVersion || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
      .map(c => c.id);
    if (includeSSI) {
      const combinedTail = [...tail, 'ssi-support-reactions']
        .map(id => mergedRegistry.changes.find(c => c.id === id)!)
        .sort((a, b) => a.resultsVersion - b.resultsVersion || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        .map(c => c.id);
      expect(expected.slice(-13)).toEqual([...combinedTail, 'linear-stability-refusals', 'linear-pin-coupling']);
    } else {
    expect(expected.slice(-12)).toEqual([...tail, 'linear-stability-refusals', 'linear-pin-coupling']);
    }
    expect(received, JSON.stringify({ expected, received }, null, 2)).toEqual(expected);
  });
  });

  it('clears an acknowledged linear notice before adding shells, saving and reopening without a solve', async () => {
    const store = createRecheckStore();
    const snapshot = connectorFrame();
    store.openProject({ ...snapshot, solvedWith: oldStamp() }, 'pro');
    await vi.waitFor(() => expect(store.pending).toBe(false));
    expect(store.assessment?.changes.map(c => c.id)).toEqual(openingNoticeIds());
    expect(store.noticeOpen).toBe(true);
    expect(store.stale).toBe(true);
    store.acknowledge();
    expect(store.noticeOpen).toBe(false);
    expect(store.captureNotice()).toBeUndefined();
    expect(store.stale).toBe(true);

    snapshot.solidShells = [[1, {}]];
    const saved = JSON.stringify({ ...snapshot, solvedWith: store.capture(), pendingRecheckNotice: store.captureNotice() });
    const restored = createRecheckStore();
    restored.openProject(JSON.parse(saved), 'pro');
    await vi.waitFor(() => expect(restored.pending).toBe(false));
    expect(restored.assessment?.changes.map(c => c.id)).toEqual(expect.arrayContaining([
      'solid-shell-local-stress-axes', 'safety-containment-diagnostics',
    ]));
    expect(restored.noticeOpen).toBe(true);
    expect(restored.stale).toBe(true);
  });

  it.each([false, true])('assesses new shells independently of a saved notice (unread changes: %s)', async unread => {
    const original = { ...oldStamp(), resultsVersion: unread ? 0 : 4 };
    const store = createRecheckStore();
    store.openProject({
      ...frame(), solidShells: [[1, {}]], solvedWith: oldStamp(),
      pendingRecheckNotice: { stamp: original, features: unread ? ['steelCirsoc301', 'steelTensionWithoutConnection'] : ['frameMembers'] },
    }, 'pro');
    await vi.waitFor(() => expect(store.pending).toBe(false));
    const ids = store.assessment!.changes.map(c => c.id);
    expect(ids).toContain('solid-shell-local-stress-axes');
    if (unread) expect(ids).toContain('cirsoc301-tension-needs-connection');
    expect(new Set(ids).size).toBe(ids.length);
    expect(store.noticeOpen).toBe(true);
    expect(store.stale).toBe(true);
    expect(store.captureNotice()?.features).toContain('shells');
    store.noteSolved('linear');
    expect(store.stale).toBe(false);
    expect(store.noticeOpen).toBe(true);
  });
});

it('known wrong result: #1927 — a restored old plastic frame notice survives lost historical material assignments', async () => {
  const store = createRecheckStore();
  const latest = store.capture()!;
  const stamp = { ...latest, id: 'original-frame', resultsVersion: 1, analyses: ['plastic' as const] };
  store.openProject({ solvedWith: latest, pendingRecheckNotice: { stamp, features: ['plane2D', 'members', 'frameMembers', 'analysis:plastic'] } }, '2d');
  await vi.waitFor(() => expect(store.pending).toBe(false));
  expect(store.assessment?.changes.map(c => c.id)).toContain('plastic-mixed-grade-members');
});

it.each([false, true])('recovers the Education scope from the original guided workspace, later solve=%s', async later => {
  const store = createRecheckStore();
  const latest = store.capture()!;
  const stamp = { ...latest, id: 'original-education', resultsVersion: 1, analyses: ['linear' as const] };
  store.openProject({
    solvedWith: later ? latest : stamp, supports: [[1, { nodeId: 1, type: 'guidedX' }]],
    pendingRecheckNotice: { stamp, features: ['plane2D', 'frameMembers', 'analysis:linear'] },
  }, 'edu');
  await vi.waitFor(() => expect(store.pending).toBe(false));
  expect(store.captureNotice()?.features).toContain('educationProfileOrGuide');
  expect(store.assessment?.changes.map(c => c.id)).toContain('education-profile-and-guides');
});

it('known wrong result: #1927 — unchanged solve identity retains unrecorded material history', async () => {
  const store = createRecheckStore();
  const stamp = { ...store.capture()!, id: 'same', resultsVersion: 1, analyses: ['plastic' as const] };
  store.openProject({ elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]], solvedWith: stamp,
    pendingRecheckNotice: { stamp, features: ['plane2D', 'members', 'frameMembers', 'analysis:plastic'] } }, '2d');
  await vi.waitFor(() => expect(store.pending).toBe(false));
  expect(store.assessment?.changes.map(c => c.id)).toContain('plastic-mixed-grade-members');
});
