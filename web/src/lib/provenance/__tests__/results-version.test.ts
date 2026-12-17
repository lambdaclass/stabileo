import { RESULT_CHANGES, RESULT_CHANGES as CURRENT_RESULT_CHANGES } from '../full-registry';
import { assert, describe, it, expect } from 'vitest';
import { assessProject, assessProject as assessWithRegistry } from '../applicability';
import { ANALYSIS_KINDS, type FeatureSnapshot } from '../model-features';
import { unknownStamp, type SolveStamp } from '../solve-stamp';

/**
 * The entries of each results version on main, as it shipped. Every merge to main is deployed
 * (`deploy-gh-pages.yml`) and stamps what it solves with `currentResultsVersion`, so a version on
 * main is released: an entry added to it later is never shown to a project that build solved.
 *
 * These are the frozen versions of `result-changes/numbered.json`. A change added since is a file
 * of its own, numbered by main's merge order (`result-changes/README.md`), and is not listed here.
 */
const RELEASED: Record<number, string[]> = {
  // #328 (2026-10-21), the first build that stamps its solves.
  1: [
    'spectral-cqc-and-participation', 'torsional-buckling-3d', 'mirrored-moments-2d-in-3d', 'inclined-member-loads',
    'springs-on-fixed-supports', 'shb8-thickness-locking', 'diaphragm-rigid-rotation', 'dead-load-default-2.52',
    'cirsoc301-tension-needs-connection', 'cirsoc301-ltb-top-flange', 'cirsoc301-biaxial-h11b', 'cirsoc301-member-checks',
    'steel-ratio-above-one-fails', 'ec3-aisc-ltb-and-slender', 'weld-groups-end-loaded', 'cirsoc201-strain-compatibility',
    'aci318-strain-and-axial', 'footing-shear-lambda-s', 'constraints-on-supported-slaves', 'constraints-at-inclined-supports',
    'multiple-supports-one-node', 'inclined-supports-every-analysis', 'buckling-2d-linear-stiffness',
    'buckling-axial-from-elongation', 'ground-motion-coupled-mass', 'modal-massless-and-pivot', 'connectors-shear-and-dofs',
    'plastic-collapse-corrected', 'nonlinear-solvers-as-given', 'solid-shell-and-mitc4-warping',
    'shell-rigid-motions-and-signs', 'shell-edge-load-sign', 'certificate-solver-fixes', 'cirsoc-combinations-and-loads',
    'section-properties-asymmetric', 'feature-matrix-refusals', 'aisi-cold-formed',
  ],
  // The fixes merged with 0.3.0 (#530) after version 1 was deployed, and the first entries added
  // under the bump rule after it (#581, #593), which took version 2 on main before this branch.
  2: [
    'curved-shell-moments-and-thermal', 'arc-member-local-axes', 'plastic-3d-element-order', 'cable-tension-chord-law',
    'soil-curves-references', 'frame-thermal-alpha-depth', 'free-roof-wind-minimum', 'earth-pressure-dead-load-resisting',
  ],
  // D4-01: RC columns checked for both signs of the moment (SA-2026-023); W2-01: footings and
  // joints not designed for the unfactored loads (SA-2026-024). Merged together (#590, #588).
  3: ['column-capacity-both-signs', 'design-on-unfactored-results'],
  // The design chain: #460 and #461 reached main on 2026-10-25 without entries (their builds
  // stamped 3), and #462–#475 entered with the design switch (#624) in one merge. Written up in
  // docs/results-changes/2026-10-design-chain.md.
  4: [
    'dynamic-analyses-refuse-eccentricities', 'cirsoc301-refused-limit-state-holds',
    'cirsoc301-undeclared-fabrication-and-load-height', 'cirsoc301-concurrent-forces-and-lengths',
    'cold-formed-not-checked-by-cirsoc301', 'other-materials-not-checked-as-steel',
    'rc-beams-lateral-role-shear-minimum-torsion', 'rc-flanged-beams-designed-about-depth',
    'strip-footings-under-walls-whole-strip',
  ],
  5: ['solid-shell-local-stress-axes'],
  6: ['buckling-certificate-rejects-outside-factor'],
  7: ['cirsoc201-column-design-axes'],
  8: ['ec2-flexure-strain-compatibility'],
  9: ['modal-repeated-eigenspace-completeness'],
  10: ['static-modal-runtime-self-checks'],
  11: ['shell-envelope-per-component'],
  12: ['cirsoc301-q-nonpositive-refused'],
  13: ['time-history-massless-start', 'modal-mechanism-refused'],
  14: [
    'basic-plastic-closes-unloading-hinges', 'basic-second-order-split-members',
    'basic-influence-line-moment-sign',
  ],
  15: [
    'basic-plastic-unloading-hinges-withdrawn', 'basic-second-order-split-members-withdrawn',
    'basic-influence-line-moment-sign-withdrawn',
  ],
  16: ['aluminium-weak-axis-shear'],
  17: ['joint-weak-axis-moment'],
  18: ['rc-other-codes-torsion-unchecked'],
  19: ['rc-column-least-compression'],
  20: ['generated-area-loads-headroom'],
  21: ['shell-figures-paint-the-screen-field'],
  22: ['hidden-mechanism-2d-refused'],
  23: ['buckling-2d-varying-axial-force'],
  24: ['corotational-3d-rotations'],
  25: ['constraint-cut-plane'],
  26: ['governing-envelope-true-peak'],
  27: ['basic-influence-line-moment-sign-returns'],
  28: ['basic-second-order-split-members-returns'],
  29: ['basic-plastic-closes-unloading-hinges-returns'],
  30: ['connector-mechanism-2d-refused'],
  32: ['harmonic-modal-residual-checked'],
  39: ['plastic-3d-member-without-capacity-refused'],
  38: ['example-cantilever-small-rotations'],
  37: ['example-torsion-beam-closed-section'],
  36: ['linear-small-displacement-warning'],
  33: ['soft-rotation-not-orphan'],
  31: ['safety-containment-diagnostics'],
  34: ['fail-closed-ratios'],
  35: ['buckling-3d-varying-axial-force'],
};

describe('results versions', () => {
  it('keeps the entries each released version shipped with', () => {
    const byVersion: Record<number, string[]> = {};
    const frozen = Math.max(...Object.keys(RELEASED).map(Number));
    for (const c of RESULT_CHANGES.changes) if (c.resultsVersion <= frozen) (byVersion[c.resultsVersion] ??= []).push(c.id);
    const sorted = (r: Record<number, string[]>) => Object.fromEntries(Object.entries(r).map(([v, ids]) => [v, [...ids].sort()]));
    expect(sorted(byVersion)).toEqual(sorted(RELEASED));
    expect(RESULT_CHANGES.currentResultsVersion).toBeGreaterThanOrEqual(frozen);
  });

  describe.each([false, true])('SSI notice registered: %s', (includeSSI) => {
    const RESULT_CHANGES = includeSSI ? CURRENT_RESULT_CHANGES : { ...CURRENT_RESULT_CHANGES, changes: CURRENT_RESULT_CHANGES.changes.filter(c => c.id !== 'ssi-support-reactions') };
    const assessProject = (...args: Parameters<typeof assessWithRegistry>) =>
      assessWithRegistry(args[0], args[1], args[2], args[3] ?? RESULT_CHANGES, args[4], args[5]);
  it('tells a modal frame about modal completeness up to version 8, self-checks up to 9, the mechanism refusal up to 12, the 3D co-rotational rotations up to 23 and the containment diagnostics up to 29, until it is re-solved', () => {
    const frame: FeatureSnapshot = {
      analysisMode: 'pro',
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    };
    const stamp: SolveStamp = { ...unknownStamp(), analyses: ['modal'] };
    const stagedIds = ['kinematic-translation-motion', 'modal-massive-translation'];
    stagedIds.push('reduced-stiffness-rank');
    stagedIds.push('rayleigh-anchor-unresolved-refused');
    const precedingRegistry = {
      ...RESULT_CHANGES,
      changes: RESULT_CHANGES.changes.filter(c => !stagedIds.includes(c.id)),
    };
    const exploreId = 'explore-spatial-inertia';
    const explore = precedingRegistry.changes.find(change => change.id === exploreId);
    assert.isDefined(explore, exploreId);
    const historicalRegistry = { ...precedingRegistry, changes: precedingRegistry.changes.filter(change => change.id !== exploreId) };
    const ids = (resultsVersion: number) => {
      const saved = { ...stamp, resultsVersion };
      const preceding = assessProject(frame, saved, 'pro', precedingRegistry).changes.map(c => c.id).sort();
      const combined = assessProject(frame, saved, 'pro').changes.map(c => c.id).sort();
      const staged = resultsVersion === RESULT_CHANGES.currentResultsVersion ? [] : stagedIds;
      expect(combined).toEqual([...preceding, ...staged].sort());
      const historical = assessProject(frame, saved, 'pro', historicalRegistry).changes.map(c => c.id).sort();
      const exploreNotices = resultsVersion < explore.resultsVersion ? [exploreId] : [];
      expect(preceding).toEqual([...historical, ...exploreNotices].sort());
      return historical;
    };
    if (includeSSI) {
    for (const version of [4, 5, 6, 7, 8]) {
      expect(ids(version)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'modal-repeated-eigenspace-completeness', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'static-modal-runtime-self-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    }
    expect(ids(9)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'static-modal-runtime-self-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    for (const version of [10, 11, 12]) expect(ids(version)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    expect(ids(13)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    expect(ids(26)).toEqual(['combined-section-shear-refusal', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'ssi-support-reactions', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    } else {
    for (const version of [4, 5, 6, 7, 8]) {
      expect(ids(version)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'modal-repeated-eigenspace-completeness', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'static-modal-runtime-self-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    }
    expect(ids(9)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'static-modal-runtime-self-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    for (const version of [10, 11, 12]) expect(ids(version)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'modal-mechanism-refused', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    expect(ids(13)).toEqual(['combined-section-shear-refusal', 'corotational-3d-rotations', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    expect(ids(26)).toEqual(['combined-section-shear-refusal', 'dynamics-rotary-inertia-advisory-deep-members', 'eigen-analyses-on-cut-members', 'harmonic-modal-or-direct-per-frequency', 'harmonic-modal-residual-checked', 'harmonic-omitted-modes', 'invalid-dynamic-material-density', 'linear-pin-coupling', 'linear-second-order-warning', 'linear-small-displacement-warning', 'linear-span-rotation-warning', 'linear-stability-refusals', 'material-nonlinear-3d-orphan-dofs', 'member-recovery-round4', 'modal-basis-entrywise-rounding', 'near-vertical-axis-warning-z-up', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium', 'plastic-3d-member-without-capacity-refused', 'safety-containment-diagnostics', 'section-stress-cut-magnitudes', 'soft-rotation-not-orphan', 'span-check-shear-thermal', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates']);
    }
    expect(ids(23)).toEqual(ids(13));
    expect(ids(24)).toEqual(ids(26));
    expect(ids(RESULT_CHANGES.currentResultsVersion)).toEqual([]);
  });
  });

  it('#370 includes a material nonlinear solve without any dynamic analysis', () => {
    const change = RESULT_CHANGES.changes.find(c => c.id === 'dynamics-rotary-inertia-advisory-deep-members')!;
    const frame: FeatureSnapshot = { elements: [[1, { id: 1, type: 'frame', materialId: 1, nodeI: 1, nodeJ: 2 }]] };
    const notices = (analysis: 'nonlinear' | 'linear') => assessProject(frame, {
      resultsVersion: change.resultsVersion - 1, recorded: [...ANALYSIS_KINDS], analyses: [analysis],
    } as SolveStamp, 'pro').changes.map(c => c.id);
    expect(notices('nonlinear')).toContain(change.id);
    expect(notices('linear')).not.toContain(change.id);
  });

  it.each([
    ['3d', 'frame', true], ['pro', 'frame', true], ['2d', 'frame', false], ['3d', 'truss', false],
  ] as const)('scopes the Explore inertia notice at its release boundary for a %s %s', (mode, type, applies) => {
    const id = 'explore-spatial-inertia';
    const entry = RESULT_CHANGES.changes.find(change => change.id === id);
    assert.isDefined(entry, id);
    const snapshot: FeatureSnapshot = {
      analysisMode: mode,
      elements: [[1, { id: 1, type, nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
    };
    const notices = (resultsVersion: number) => assessProject(snapshot, { ...unknownStamp(), resultsVersion, analyses: ['modal'] }, mode, RESULT_CHANGES)
      .changes.map(change => change.id).filter(notice => notice === id);
    expect(notices(entry.resultsVersion - 1)).toEqual(applies ? [id] : []);
    expect(notices(entry.resultsVersion)).toEqual([]);
  });

  it('#761 distinguishes unknown nonlinear history from complete linear and modal histories', () => {
    const nonlinearIds = ['nonlinear-continuation-and-curve-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-reference-and-initial-shaft-stiffness', 'nonlinear-supported-and-soil-equilibrium'];
    const before = Math.min(...nonlinearIds.map(id => RESULT_CHANGES.changes.find(c => c.id === id)!.resultsVersion)) - 1;
    for (const analysisMode of ['2d', 'pro']) {
      const frame: FeatureSnapshot = {
        analysisMode,
        elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }]],
      };
      for (const analysis of ['linear', 'modal'] as const) {
        const stamp = { resultsVersion: before, analyses: [analysis] } as unknown as SolveStamp;
        const ids = (saved: SolveStamp) => assessProject(frame, saved, analysisMode).changes
          .map(c => c.id).filter(id => nonlinearIds.includes(id)).sort();
        expect(ids(stamp)).toEqual(nonlinearIds);
        expect(ids({ ...stamp, recorded: [...ANALYSIS_KINDS] })).toEqual([]);
        expect(ids({ ...stamp, resultsVersion: RESULT_CHANGES.currentResultsVersion })).toEqual([]);
      }
    }
  });

  it('tells a project solved with version 1 about the changes added after it shipped', () => {
    // A 3D steel frame, solved by a build that stamped version 1 after a linear and a plastic run.
    const frame: FeatureSnapshot = {
      analysisMode: 'pro',
      materials: [[1, { id: 1, name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 235 }]] as never,
      elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, releaseI: {}, releaseJ: {} }]] as never,
      supports: [[1, { nodeId: 1, type: 'fixed3d' }]] as never,
      loads: [],
      loadCases: [{ id: 1, type: 'D' }],
    };
    const v1 = { resultsVersion: 1, analyses: ['linear', 'plastic'] } as unknown as SolveStamp;
    const a = assessProject(frame, v1, 'pro');
    expect(a.older).toBe(true);
    const ids = a.changes.map((c) => c.id);
    for (const id of ['plastic-3d-element-order', 'cable-tension-chord-law', 'soil-curves-references']) {
      expect(ids, id).toContain(id);
    }
    // Nothing from version 1 again.
    expect(ids.filter((id) => RELEASED[1].includes(id))).toEqual([]);
  });
});

for (const mode of ['2d', '3d', 'pro']) it(`retains the exact generated snow notices after a current solve in ${mode}`, () => {
  const snapshot: FeatureSnapshot = { loadCases: [{ id: 1, type: 'S' }], loads: [{ type: 'distributed', data: { caseId: 1, generatedBy: 'load-plan' } }] };
  const expected = [
    'snow-combination-provenance', 'snow-combination-validation', 'snow-companion-basis', 'snow-pair-coverage',
    'concentrated-live-actions', 'generated-area-loads-headroom', 'gravity-physical-thresholds', 'gravity-retained-span-midpoint', ...(mode === '2d' ? [] : ['gravity-resolved-cover', 'gravity-retained-bay-headroom', 'gravity-strict-headroom']), 'snow-crossing-profile', 'snow-drift-coverage', 'snow-fallback-runs',
    'snow-flat-frame', 'snow-local-boundaries', 'snow-member-loading', 'snow-orientation-factors', 'snow-panel-geometry', 'snow-quadratic-intensity', 'snow-ridge-mesh',
    'snow-ridge-orientations', 'snow-roof-connectivity', 'snow-roof-rotation', 'snow-roof-step', 'snow-selected-subsets',
    'snow-surface-regions', 'snow-surface-support',
  ].sort();
  for (const analysis of ['linear', 'pdelta', 'plastic']) {
    const stamp = { resultsVersion: RESULT_CHANGES.currentResultsVersion, recorded: [analysis] } as SolveStamp;
    expect(assessProject(snapshot, stamp, mode, RESULT_CHANGES, undefined, 0).changes.map(c => c.id).sort()).toEqual(expected);
  }
});

it('known wrong result: #2539 — review distinguishes a bare node from a nonlinear spring or member', () => {
  const change = RESULT_CHANGES.changes.find(c => c.id === 'dynamics-rotary-inertia-advisory-deep-members')!;
  const affected = (snapshot: FeatureSnapshot) => assessProject(snapshot, {
    resultsVersion: change.resultsVersion - 1, recorded: [...ANALYSIS_KINDS], analyses: ['nonlinear'],
  } as SolveStamp, 'pro').changes.some(c => c.id === change.id);
  expect.soft(affected({ elements: [], supports: [[1, { nodeId: 1, type: 'fixed' }]] })).toBe(false);
  expect(affected({ elements: [], supports: [[1, { nodeId: 1, type: 'spring', kx: 1 }]] })).toBe(true);
  expect(affected({ elements: [[1, { id: 1, type: 'truss', materialId: 1, nodeI: 1, nodeJ: 2 }]] })).toBe(true);
  for (const field of ['quad9s', 'curvedShells'] as const) {
    expect.soft(affected({ elements: [], [field]: [[1, { id: 1, materialId: 1 }]] }), field).toBe(true);
  }
});
