/** The verdicts of the legacy-projects test (#718), and the negative tests that prove they fail. */
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { modelFeatures, type FeatureSnapshot } from '../../provenance/model-features';
import { plasticWireSections } from '../../engine/plastic-moments';
import * as applicability from '../../provenance/applicability';
import refinementEvidence from '../../../../../docs/results-changes/1753-refinement-corpus-evidence.json';
import appliedForceEvidence from '../../../../../docs/results-changes/2223-independent-applied-force-corpus-evidence.json';
import declaredQuantities from 'virtual:result-change-quantities';
import frozenInputs from '../../results-snapshot/frozen-inputs.json';
import { initSolver, solveSSI3D } from '../../engine/wasm-solver';
import type { ResultChange } from '../../provenance/registry';
import { RESULT_CHANGES, RESULT_CHANGES as CURRENT_RESULT_CHANGES } from '../../provenance/full-registry';
import { unscopedChange } from '../../provenance/__tests__/unscoped-change';
import {
  CORPUS_DIR, againstExample, captureExample, currentFixtureBlob, declaresMove, fingerprintDifference, judge, modelFingerprint, migrationMessage, openAndSolve, openExample, openSession,
  readCorpusText, readManifest, readResults, resultFingerprint, savedFixture, unexplainedMessage,
} from '../legacy';
import type { Values } from '../capture-results';
import type { Workspace } from '../legacy';
import { fieldCovered } from '../../../../scripts/results-snapshot/applicability.mjs';
import { modelStore } from '../../store/model.svelte';

const change = (id: string, quantities?: ResultChange['quantities']): ResultChange => unscopedChange(id, 1, { quantities });
const designOnly = change('design-only');
const shellStresses = change('shell-stresses', ['quadStresses.sigmaXx', 'quadStresses.sigmaYy']);
const everything = change('everything', ['*']);
const refusals = change('refusals', ['solve.ok']);

const reference: Values = {
  'model.nodes': 4,
  'solve.ok': true,
  'base.allZero': false,
  'base.diagnosticCodes': 'warning:W1',
  'base.reactions[n1].rx': 5.684341886e-14,
  'base.reactions[n1].rz': 35,
  'base.reactions[n5].rz': 35,
  'base.elementForces[e1].nStart': 35,
  'base.elementForces[e1].mStart': 12,
  'base.quadStresses[e9].sigmaXx': 100,
  'base.quadStresses[e9].mx': 4,
};
const moved = (patch: Values): Values => ({ ...reference, ...patch });

describe('which values a registered change declares it moves', () => {
  it('reads "*", a collection, one field of it, solve.ok, errorCodes and unstableCombinations', () => {
    expect(declaresMove(everything, 'case[2].displacements[n3].uz')).toBe(true);
    expect(declaresMove(everything, 'base.allZero')).toBe(true);
    expect(declaresMove(change('u', ['unstableCombinations']), 'unstableCombinations')).toBe(true);
    expect(declaresMove(change('e', ['errorCodes']), 'combo[2].errorCodes')).toBe(true);
    expect(declaresMove(shellStresses, 'combo[1].quadStresses[e9].sigmaXx')).toBe(true);
    expect(declaresMove(change('c', ['reactions']), 'base.reactions[n1].fz')).toBe(true);
    expect(declaresMove(refusals, 'solve.ok')).toBe(true);
  });
  it.each(['base', 'case[2]', 'combo[1]'])('known wrong result: #718 — %s honors an exact summary quantity only for its declared field', prefix => {
    const quantity = 'resultSummary.secondOrderPhysicalBound';
    const entry = { ...change('physical-bound'), quantities: [quantity] };
    for (const [field, covered] of [[quantity, true], ['resultSummary.secondOrderPhysicalBoundExtra', false],
      ['equilibrium.secondOrderPhysicalBound', false]] as const) {
      const path = `${prefix}.${field}`;
      expect(fieldCovered(entry, path, ['plane2D', 'analysis:linear'])).toBe(covered);
      const verdict = covered ? 'explained' : 'unexplained';
      expect(judge('added', {}, { [path]: 1 }, [entry]).kind).toBe(verdict);
      expect(judge('removed', { [path]: 1 }, {}, [entry]).kind).toBe(verdict);
      expect(judge('changed', { [path]: 1 }, { [path]: 2 }, [entry]).kind).toBe(verdict);
      expect(judge('unchanged', { [path]: 1 }, { [path]: 1 }, [entry]).kind).toBe('same');
    }
  });
  it('NEGATIVE: nothing else', () => {
    expect(declaresMove(shellStresses, 'base.quadStresses[e9].mx')).toBe(false);
    expect(declaresMove(shellStresses, 'base.elementForces[e1].mStart')).toBe(false);
    expect(declaresMove(designOnly, 'base.elementForces[e1].mStart')).toBe(false);
    expect(declaresMove(everything, 'solve.ok')).toBe(false);
    expect(declaresMove(everything, 'base.errorCodes')).toBe(false);
    expect(declaresMove(everything, 'case[1].errorCodes')).toBe(false);
    expect(declaresMove(everything, 'unstableCombinations')).toBe(false);
    expect(declaresMove(change('r', ['reactions']), 'unstableCombinations')).toBe(false);
    expect(declaresMove(everything, 'model.nodes')).toBe(false);
    expect(declaresMove(refusals, 'base.reactions[n1].rz')).toBe(false);
  });
});

describe('analysis-specific result changes', () => {
  it.each(['generated-member-cuts', 'wind-endpoint-arithmetic'])('known wrong result: #2223 — %s cannot explain unrelated full-length member responses', (id) => {
    for (const analysisMode of ['2d', '3d']) for (const analysis of ['linear', 'pdelta', 'nonlinear']) {
      for (const explicitEndpoints of [false, true]) {
        const snapshot: FeatureSnapshot = {
          analysisMode,
          elements: [[1, { id: 1, nodeI: 1, nodeJ: 2, materialId: 1, type: 'frame' }]],
          loads: [{ type: analysisMode === '2d' ? 'distributed' : 'distributed3d', data: { elementId: 1, ...(explicitEndpoints ? { a: 1, b: 2 } : {}) } }],
        };
        const features = modelFeatures(snapshot);
        const registered = RESULT_CHANGES.changes.find(c => c.id === id)!;
        const entry = { ...registered, quantities: declaredQuantities[id]!.filter((q): q is string => typeof q === 'string') };
        const applicable = applicability.conditionHolds(entry.when ?? {}, features) ? [entry] : [];
        const prefix = analysis === 'linear' ? 'base' : `${analysis}.results`;
        for (const field of ['displacements[n2].uz', 'reactions[n1].mz', 'elementForces[e1].nStart']) {
          const path = `${prefix}.${field}`;
          const covers = id === 'wind-endpoint-arithmetic' && explicitEndpoints;
          expect(fieldCovered(entry, path, [...features]), `${id} ${analysisMode} ${analysis} ${explicitEndpoints} ${field}`).toBe(covers);
          if (analysis === 'linear') for (const family of ['base', 'case[1]', 'combo[1]']) {
            const linearPath = `${family}.${field}`;
            expect(judge('unrelated response', { [linearPath]: 1 }, { [linearPath]: 2 }, applicable).kind).toBe(covers ? 'explained' : 'unexplained');
            expect(judge('unchanged response', { [linearPath]: 1 }, { [linearPath]: 1 }, applicable).kind).toBe('same');
          }
        }
        if (id === 'generated-member-cuts') expect(fieldCovered(entry, 'solve.ok', [...features])).toBe(true);
        if (id === 'wind-endpoint-arithmetic') expect(fieldCovered(entry, 'solve.ok', [...features])).toBe(explicitEndpoints);
      }
    }
  });

  it('#2222 keeps point-load changes unexplained and covers partial-load subdivision corrections', () => {
    const registered = RESULT_CHANGES.changes.find(c => c.id === 'narrow-partial-loads')!;
    const entry = { ...registered, quantities: declaredQuantities[registered.id]!.filter((q): q is string => typeof q === 'string') };
    const summary = RESULT_CHANGES.changes.find(c => c.id === 'independent-applied-force-checks')!;
    const summaryEntry = { ...summary, quantities: declaredQuantities[summary.id]!.filter((q): q is string => typeof q === 'string') };
    for (const analysisMode of ['2d', '3d']) for (const analysis of ['linear', 'pdelta', 'nonlinear']) {
      for (const type of ['pointOnElement', 'pointOnElement3d', 'distributed', 'distributed3d', 'nodal']) {
        const features = [...modelFeatures({ analysisMode, loads: [{ type, data: { a: 1.5, b: 1.5 + 5e-13 } }] }), `analysis:${analysis}`];
        const prefix = analysis === 'linear' ? 'base' : `${analysis}.results`;
        for (const field of ['elementForces[e1].nStart', 'displacements[n2].uz']) {
          expect(fieldCovered(entry, `${prefix}.${field}`, features), `${type}: ${field}`).toBe(type.startsWith('distributed'));
          expect(fieldCovered(summaryEntry, `${prefix}.${field}`, features)).toBe(false);
        }
        expect(fieldCovered(summaryEntry, `${prefix}.equilibrium.appliedForceSum`, features)).toBe(type !== 'nodal');
      }
    }
  });

  it('nonlinear and SSI notices cannot explain linear results', () => {
    for (const id of ['arc-length-reference-norm', 'ssi-support-reactions']) {
      const registered = RESULT_CHANGES.changes.find(c => c.id === id)!;
      const entry = { ...registered, quantities: declaredQuantities[id]!.filter((q): q is string => typeof q === 'string') };
      expect(entry.quantities).toBeDefined();
      const field = id === 'ssi-support-reactions' ? 'reactions[n1].rz' : 'elementForces[e1].nStart';
      const analysis = id === 'ssi-support-reactions' ? 'ssi' : 'nonlinear';
      for (const dimension of ['plane2D', 'space3D']) {
        expect(fieldCovered(entry, `${analysis}.results.${field}`, [dimension, 'members', `analysis:${analysis}`])).toBe(id === 'ssi-support-reactions' || dimension === 'plane2D');
      }
      for (const prefix of ['base', 'case[2]', 'combo[1]']) {
        const path = `${prefix}.${field}`;
        expect(declaresMove(entry, path), `${id}: ${path}`).toBe(false);
        expect(judge(id, reference, moved({ [path]: 99 }), [entry]).kind).toBe('unexplained');
      }
      expect(judge(id, reference, reference, [entry]).kind).toBe('same');
    }
  });

  it('analysis conditions agree with the snapshot gate', () => {
    for (const analysis of ['linear', 'pdelta', 'modal', 'buckling', 'spectral', 'timeHistory', 'plastic', 'nonlinear', 'harmonic', 'ssi']) {
      const entry = { ...change(analysis), quantities: ['reactions'], when: { all: [`analysis:${analysis}`] } };
      const features = ['plane2D', 'space3D', 'members', `analysis:${analysis}`];
      for (const prefix of ['base', 'case[2]', 'combo[1]']) {
        const path = `${prefix}.reactions[n1].rz`;
        expect(declaresMove(entry, path), analysis).toBe(analysis === 'linear');
        expect(declaresMove(entry, path), analysis).toBe(fieldCovered(entry, path, features));
      }
    }
    for (const when of [{ any: ['analysis:nonlinear', 'analysis:ssi'] }, { allOf: [['analysis:nonlinear', 'analysis:ssi']] }]) {
      const scoped = { ...change('advanced-only', ['reactions', 'solve.ok']), when };
      expect(declaresMove(scoped, 'base.reactions[n1].rz')).toBe(false);
      expect(declaresMove(scoped, 'solve.ok')).toBe(false);
    }
    for (const when of [{ any: ['analysis:linear', 'analysis:nonlinear'] }, { allOf: [['analysis:linear', 'analysis:ssi']] }]) {
      expect(declaresMove({ ...change('either', ['reactions']), when }, 'base.reactions[n1].rz')).toBe(true);
    }
  });
});

describe('judge', () => {
  it('takes round-off in a component statics makes zero as the same result', () => {
    expect(judge('noise', reference, moved({ 'base.reactions[n1].rx': 7.105427358e-14 }), []).kind).toBe('same');
  });

  it('NEGATIVE: a real change in that component with no registered change fails', () => {
    const v = judge('real', reference, moved({ 'base.reactions[n1].rx': 0.01 }), []);
    expect(v.kind).toBe('unexplained');
    expect(v.report).toContain('base.reactions[n1].rx');
  });

  it('NEGATIVE: a wrong member force fails although unrelated registered changes apply', () => {
    const v = judge('wrong force', reference, moved({ 'base.elementForces[e1].mStart': 12.6 }), [designOnly, shellStresses]);
    expect(v.kind).toBe('unexplained');
    expect(v.report).toContain('base.elementForces[e1].mStart: 12 → 12.6');
    expect(v.applicable).toEqual(['design-only (results v1)', 'shell-stresses (results v1)']);
    expect(unexplainedMessage(v, 'v0.2.0')).toContain('none declares in its "quantities" that it moves them');
  });

  it('explains only the values the applicable entries declare, and reports the rest', () => {
    const ok = judge('stress', reference, moved({ 'base.quadStresses[e9].sigmaXx': 140 }), [designOnly, shellStresses]);
    expect(ok).toMatchObject({ kind: 'explained', explainedBy: ['shell-stresses (results v1)'] });
    const v = judge('stress and moment', reference, moved({ 'base.quadStresses[e9].sigmaXx': 140, 'base.quadStresses[e9].mx': 5 }), [shellStresses]);
    expect(v.kind).toBe('unexplained');
    expect(v.report).toContain('base.quadStresses[e9].mx');
    expect(v.report).not.toContain('sigmaXx');
  });

  it('NEGATIVE: a value no longer produced fails unless declared', () => {
    const { ['base.elementForces[e1].nStart']: _, ...without } = reference;
    expect(judge('removed', reference, without, [shellStresses]).kind).toBe('unexplained');
    expect(judge('removed', reference, without, [everything]).kind).toBe('explained');
  });

  it('NEGATIVE: a model count is not explained by a change to the numbers', () => {
    expect(judge('count', reference, moved({ 'model.nodes': 3 }), [everything]).kind).toBe('unexplained');
  });

  describe('a solve that now refuses, as capture records it (no result values)', () => {
    const refused: Values = { 'model.nodes': 4, 'solve.ok': false, 'solve.refusal': 'unstable' };
    it('NEGATIVE: is one refusal, unexplained by "*" or by a change to the numbers', () => {
      for (const changes of [[], [everything], [shellStresses, change('r', ['reactions', 'elementForces'])]]) {
        const v = judge('refuses', reference, refused, changes);
        expect(v).toMatchObject({ kind: 'unexplained', solve: 'now refuses' });
        expect(v.report).toContain('solve.ok: true → false');
        expect(v.report).toContain('the solve now refuses ("unstable")');
        expect(v.report).not.toContain('no longer produced');
      }
    });
    it('is explained by an entry that declares solve.ok, without listing every value it no longer gives', () => {
      const v = judge('refuses', reference, refused, [refusals]);
      expect(v).toMatchObject({ kind: 'explained', solve: 'now refuses', explainedBy: ['refusals (results v1)'] });
      expect(v.report).not.toContain('reactions');
    });
    it('NEGATIVE: a declared refusal does not excuse a model count', () => {
      expect(judge('refuses', reference, { ...refused, 'model.nodes': 3 }, [refusals]).kind).toBe('unexplained');
    });
    it('a solve that refused then and solves now is the same kind of verdict', () => {
      expect(judge('solves', refused, reference, [everything])).toMatchObject({ kind: 'unexplained', solve: 'now solves' });
      expect(judge('solves', refused, reference, [refusals])).toMatchObject({ kind: 'explained', solve: 'now solves' });
    });
  });

  describe('NEGATIVE: a value produced now and not then is a difference', () => {
    it('a combination that becomes unstable, unexplained by "*"', () => {
      for (const changes of [[], [everything]]) {
        const v = judge('unstable', reference, moved({ unstableCombinations: '3' }), changes);
        expect(v.kind).toBe('unexplained');
        expect(v.report).toContain('unstableCombinations: newly produced, "3"');
      }
      expect(judge('unstable', reference, moved({ unstableCombinations: '3' }), [change('u', ['unstableCombinations'])]).kind).toBe('explained');
    });
    it('a new result set with an error, unexplained by "*"', () => {
      const v = judge('new set', reference, moved({ 'case[2].diagnosticCodes': 'error:E9', 'case[2].reactions[n1].rz': 1 }), [everything]);
      expect(v.kind).toBe('unexplained');
      expect(v.report).toContain('case[2].errorCodes: newly produced, "error:E9"');
      expect(v.report).not.toContain('case[2].reactions');
    });
    it('a new numeric quantity, unless an applicable entry declares it', () => {
      const added = moved({ 'base.reactions[n1].mz': 7 });
      expect(judge('new value', reference, added, []).kind).toBe('unexplained');
      expect(judge('new value', reference, added, [shellStresses]).kind).toBe('unexplained');
      expect(judge('new value', reference, added, [change('r', ['reactions'])]).kind).toBe('explained');
    });
  });

  it('NEGATIVE: "*" does not excuse a new error diagnostic', () => {
    const v = judge('error', reference, moved({ 'base.diagnosticCodes': 'error:E1 warning:W1' }), [everything]);
    expect(v.kind).toBe('unexplained');
    expect(v.report).toContain('base.errorCodes: "" → "error:E1"');
    expect(judge('error', reference, moved({ 'base.diagnosticCodes': 'error:E1 warning:W1' }), [change('e', ['errorCodes'])]).kind).toBe('explained');
  });

  it('a numerical correction explains only its recorded before and after responses', () => {
    const corrected = moved({ 'base.reactions[n1].rz': 35.5 });
    const scoped = change('recorded-correction', [{
      quantity: 'reactions.rz', before: resultFingerprint(reference), after: resultFingerprint(corrected),
    }]);
    expect(judge('recorded correction', reference, corrected, [scoped]).kind).toBe('explained');
    expect(declaresMove(scoped, 'base.reactions[n1].rz')).toBe(false);
    for (const path of ['base.reactions[n1].rz', 'base.elementForces[e1].nStart', 'base.displacements[n1].uz']) {
      expect(judge('new error', reference, { ...corrected, [path]: 99 }, [scoped]).kind).toBe('unexplained');
      expect(judge('fabricated history', { ...reference, [path]: 99 }, corrected, [scoped]).kind).toBe('unexplained');
    }
    expect(judge('another response', moved({ 'base.reactions[n1].rz': 350 }), moved({ 'base.reactions[n1].rz': 355 }), [scoped]).kind).toBe('unexplained');
  });

  it('non-finite results cannot share numerical evidence with JSON null', () => {
    const missing = moved({ 'base.reactions[n1].rz': null });
    const scope = change('null-response', [{
      quantity: 'reactions.rz', before: resultFingerprint(reference), after: resultFingerprint(missing),
    }]);
    for (const value of [NaN, Infinity, -Infinity]) {
      const invalid = moved({ 'base.reactions[n1].rz': value });
      const after = resultFingerprint(invalid);
      expect(after).not.toBe(resultFingerprint(missing));
      expect(declaresMove(scope, 'base.reactions[n1].rz', { before: resultFingerprint(reference), after })).toBe(false);
    }
  });

  it('notes a refusal message present on one side only', () => {
    const v = judge('message', { 'solve.ok': false, 'solve.refusal': 'unstable' }, { 'solve.ok': false }, []);
    expect(v.notes).toEqual(['solve.refusal: "unstable" → null']);
  });
});

describe('against real corpus files', () => {
  beforeAll(async () => { await initSolver(); });

  it('NEGATIVE: v0.2.0 truss with a wrong member force fails with the linear re-check notice', async () => {
    const opened = await openAndSolve(readCorpusText('v0.2.0/truss.ded'));
    expect(opened.changes.length).toBeGreaterThan(20);
    const then = readResults('v0.2.0/truss.results.json');
    const unchanged = judge('truss', then, opened.values, opened.changes);
    expect(unchanged.kind, unchanged.report + '\n' + opened.values['base.diagnosticCodes']).toBe('same');
    const wrong = { ...then, 'base.elementForces[e1].nStart': (then['base.elementForces[e1].nStart'] as number) * 1.01 };
    expect(opened.changes.map((c) => c.id)).toContain('linear-stability-refusals');
    expect(opened.changes.map((c) => c.id)).toEqual(expect.arrayContaining(['nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium']));
    const v = judge('truss, wrong force', wrong, opened.values, opened.changes);
    expect(v.kind).toBe('unexplained');
    expect(v.report).toContain('base.elementForces[e1].nStart');
  }, 120_000);

  it('the legacy deep-beam shell has SSI support reactions even without soil springs', async () => {
    const opened = await openAndSolve(readCorpusText('v0.4.0/deep-beam-shell.ded'));
    expect(opened.changes.map(c => c.id)).toContain('ssi-support-reactions');
    const solver = modelStore.buildSolverInput3D(true);
    expect(solver).not.toBeNull();
    const control = frozenInputs.find(c => c.analysis === 'solve_ssi_3d')!;
    const response = solveSSI3D({ ...control.input[0], solver });
    expect(response.converged).toBe(true);
    expect(response.results.reactions.length).toBeGreaterThan(0);
    expect(response.results.reactions.some((r: Record<string, unknown>) =>
      Object.entries(r).some(([key, value]) => key !== 'nodeId' && typeof value === 'number' && value !== 0))).toBe(true);
  });

  describe.each([false, true])('SSI notice registered: %s', (includeSSI) => {
    const RESULT_CHANGES = includeSSI ? CURRENT_RESULT_CHANGES : { ...CURRENT_RESULT_CHANGES, changes: CURRENT_RESULT_CHANGES.changes.filter(c => c.id !== 'ssi-support-reactions') };
  for (const [mainFirst, sharedVersion] of [[false, false], [true, false], [true, true]]) {
    it(`NEGATIVE: v0.4.0 deep-beam-shell: with the linear re-check notice, only stresses are explained (${mainFirst ? 'main-first order' : 'checkout order'}${sharedVersion ? ', shared pending version' : ''})`, async () => {
      const registry = mainFirst ? {
        ...RESULT_CHANGES,
        currentResultsVersion: RESULT_CHANGES.currentResultsVersion + 2,
        changes: RESULT_CHANGES.changes.map(c => sharedVersion && c.prs.includes(1940)
          ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion }
          : c.id === 'linear-stability-refusals'
          ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion + 1 }
          : c.id === 'linear-pin-coupling'
            ? { ...c, resultsVersion: RESULT_CHANGES.currentResultsVersion + 2 } : c),
      } : RESULT_CHANGES;
      const orderedIds = (ids: string[]) => ids.map(id => registry.changes.find(c => c.id === id)!)
        .sort((a, b) => a.resultsVersion - b.resultsVersion || a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
        .map(c => c.id);
      const assess = applicability.assessProject;
      const mocked = vi.spyOn(applicability, 'assessProject').mockImplementation((snapshot, stamp, mode, _registry, features, loadsVersion) =>
        assess(snapshot, stamp, mode, registry, features, loadsVersion));
      try {
        const entry = readManifest('v0.4.0').examples.find((e) => e.example === 'deep-beam-shell')!;
        const opened = await openAndSolve(readCorpusText(`v0.4.0/${entry.file}`));
        const plateWithdrawals = ['plates-coarse-as-modelled-meshed-withdrawn', 'plates-conforming-batch-mesh-withdrawn'];
        expect(opened.changes.map((c) => c.id)).toEqual(orderedIds([
          'solid-shell-local-stress-axes', 'modal-repeated-eigenspace-completeness', 'static-modal-runtime-self-checks',
          'shell-envelope-per-component', 'modal-mechanism-refused', 'shell-figures-paint-the-screen-field', 'safety-containment-diagnostics',
          'harmonic-modal-residual-checked', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-reference-and-initial-shaft-stiffness',
          'soft-rotation-not-orphan', 'linear-small-displacement-warning', 'harmonic-modal-or-direct-per-frequency', 'combined-shell-stresses', 'linear-stability-refusals', 'harmonic-omitted-modes', 'linear-pin-coupling',
          'time-history-reaction-availability', 'time-history-withheld-reaction-estimates', 'independent-applied-force-checks', 'compensated-applied-force-totals',
          ...plateWithdrawals, 'dynamics-rotary-inertia-advisory-deep-members',
          'reduced-stiffness-rank',
          'incomplete-all-loads-batch',
          'rayleigh-anchor-unresolved-refused',
          'shell-face-stresses',
          ...(includeSSI ? ['ssi-support-reactions'] : []),
        ]));
        function checkHistoricalMergeOrder(opened: { changes: ResultChange[] }) {
        opened = { changes: opened.changes.filter(c => c.id !== 'rayleigh-anchor-unresolved-refused' && c.id !== 'shell-face-stresses') };
        if (includeSSI) {
        if (mainFirst) expect(opened.changes.slice(-17).map(c => c.id)).toEqual(orderedIds(['dynamics-rotary-inertia-advisory-deep-members', 'compensated-applied-force-totals', 'independent-applied-force-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates', 'harmonic-omitted-modes', 'ssi-support-reactions', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-reference-and-initial-shaft-stiffness', 'linear-stability-refusals', 'linear-pin-coupling', 'reduced-stiffness-rank', ...plateWithdrawals]));
        } else {
        if (mainFirst) expect(opened.changes.slice(-16).map(c => c.id)).toEqual(orderedIds(['dynamics-rotary-inertia-advisory-deep-members', 'compensated-applied-force-totals', 'independent-applied-force-checks', 'time-history-reaction-availability', 'time-history-withheld-reaction-estimates', 'harmonic-omitted-modes', 'nonlinear-equilibrium-arithmetic', 'nonlinear-physical-convergence', 'nonlinear-supported-and-soil-equilibrium', 'nonlinear-continuation-and-curve-reactions', 'nonlinear-reference-and-initial-shaft-stiffness', 'linear-stability-refusals', 'linear-pin-coupling', 'reduced-stiffness-rank', ...plateWithdrawals]));
        }
        }
        checkHistoricalMergeOrder({ changes: opened.changes.filter(c => c.id !== 'incomplete-all-loads-batch') });
        const then = readResults(`v0.4.0/${entry.results}`);
        const stress = Object.keys(then).find((k) => /^base\.quadStresses\[[^\]]+\]\.sigmaXx$/.test(k))!;
        const disp = Object.keys(then).find((k) => /^base\.displacements\[[^\]]+\]\.uz$/.test(k) && then[k] !== 0)!;
        const scaled = (k: string) => ({ ...then, [k]: (then[k] as number) * 1.05 });
        expect(judge('stress', scaled(stress), opened.values, opened.changes).kind).toBe('explained');
        const v = judge('displacement', scaled(disp), opened.values, opened.changes);
        expect(v.kind).toBe('unexplained');
        expect(v.report).toContain(disp);
      } finally {
        mocked.mockRestore();
      }
    }, 120_000);
  }
  });

  it('the numerical evidence fingerprints the unchanged historical corpus files', () => {
    for (const entry of refinementEvidence.cases) {
      for (const source of entry.sources) {
        expect(resultFingerprint(readResults(source)), source).toBe(entry.before);
      }
    }
  });

  it('the recorded bridge correction does not explain another value change in the same project', async () => {
    const opened = await openAndSolve(readCorpusText('v0.4.0/cable-stayed-bridge.ded'));
    const entry = readManifest('v0.4.0').examples.find((e) => e.example === 'cable-stayed-bridge')!;
    const then = readResults(`v0.4.0/${entry.results}`);
    expect(resultFingerprint(opened.values)).toBe(appliedForceEvidence.mainFingerprint);
    const uncompensatedValues = { ...opened.values };
    for (const delta of appliedForceEvidence.changes) {
      expect(opened.values[delta.path]).toBe(delta.before);
      uncompensatedValues[delta.path] = delta.after;
    }
    expect(resultFingerprint(uncompensatedValues)).toBe(appliedForceEvidence.afterFingerprint);
    const baseline = judge('recorded bridge', then, opened.values, opened.changes);
    expect(baseline.kind, baseline.report).toBe('explained');
    expect(baseline.explainedBy).toEqual([`linear-stability-refusals (results v${RESULT_CHANGES.changes.find(c => c.id === 'linear-stability-refusals')!.resultsVersion})`]);
    for (const field of ['displacements.rz', 'displacements.uz', 'reactions.mz', 'elementForces.nStart']) {
      const [collection, component] = field.split('.');
      const path = Object.keys(then).find((k) => k.startsWith(`base.${collection}[`) && k.endsWith(`.${component}`) && typeof then[k] === 'number' && then[k] !== 0 && typeof opened.values[k] === 'number' && opened.values[k] !== 0)!;
      expect(path, field).toBeDefined();
      const fabricatedHistory = { ...then, [path]: (then[path] as number) * 1.05 };
      const fabricatedCurrent = { ...opened.values, [path]: (opened.values[path] as number) * 1.05 };
      expect(judge('fabricated bridge history', fabricatedHistory, opened.values, opened.changes).kind, path).toBe('unexplained');
      expect(judge('fabricated bridge current', then, fabricatedCurrent, opened.changes).kind, path).toBe('unexplained');
    }
  }, 120_000);

  it('NEGATIVE: a migration that drops a load differs from today\'s example, and no registered change can excuse it', async () => {
    const m = readManifest('v0.2.0');
    const entry = m.examples.find((e) => e.example === 'truss')!;
    const now = await captureExample('truss', entry.workspace);
    const broken = await openAndSolve(readCorpusText(`v0.2.0/${entry.file}`), {
      beforeOpen: (f) => { const s = f.snapshot as { loads: unknown[] }; s.loads = s.loads.slice(1); },
    });
    expect(broken.changes.length).toBeGreaterThan(0);
    const v = judge('truss against today\'s truss', now, broken.values, []);
    expect(v.kind).toBe('unexplained');
    expect(migrationMessage(v, 'v0.2.0')).toContain('no registered result change explains it');
  }, 120_000);

  describe('a large example, opened but not solved, is compared with its example as a model', () => {
    type Snapshot = {
      nodes: Array<[number, { x: number }]>;
      loads: Array<{ type: string; data: Record<string, number> }>;
      elements: Array<[number, { sectionId: number; releaseI?: Record<string, boolean> }]>;
      supports: Array<[number, { type: string }]>;
    };
    const tower = readManifest('v0.2.0').examples.find((e) => e.example === 'torre-irregular-con-retiros')!;
    const open = (edit?: (s: Snapshot) => void) => openAndSolve(readCorpusText(`v0.2.0/${tower.file}`), {
      solve: false, beforeOpen: edit && ((f) => edit(f.snapshot as Snapshot)),
    });

    it('the tower as saved is the same model', async () => {
      expect(tower.results).toBeNull();
      expect(tower.model.elements).toBeGreaterThan(1000);
      const opened = await open();
      expect(Object.keys(opened.fingerprint).filter((k) => k.startsWith('loads[')).length).toBeGreaterThan(8);
      expect(await againstExample('tower', 'v0.2.0', tower, opened, false)).toMatchObject({ failure: null });
    }, 120_000);

    it('NEGATIVE: a migration that drops one of its 1696 loads fails', async () => {
      const opened = await open((s) => { s.loads.pop(); });
      const { failure } = await againstExample('tower', 'v0.2.0', tower, opened, false);
      expect(failure).toContain('loads[3].nodal3d.count: 20 → 19');
      expect(failure).toContain('Fix the migration');
    }, 120_000);

    it('NEGATIVE: one load 1 % larger fails', async () => {
      const opened = await open((s) => { const d = s.loads[0].data; d.qZI *= 1.01; d.qZJ *= 1.01; });
      const { failure } = await againstExample('tower', 'v0.2.0', tower, opened, false);
      expect(failure).toContain('loads[1].distributed3d.qZI');
      expect(failure).toContain('loads[1].distributed3d.qZJ');
    }, 120_000);

    it('NEGATIVE: a member given another section fails', async () => {
      const opened = await open((s) => { const e = s.elements[0][1]; e.sectionId = e.sectionId === 2 ? 3 : 2; });
      expect((await againstExample('tower', 'v0.2.0', tower, opened, false)).failure).toContain('element[1].section');
    }, 120_000);

    it('NEGATIVE: a node moved 1 cm fails', async () => {
      const opened = await open((s) => { s.nodes[0][1].x += 0.01; });
      expect((await againstExample('tower', 'v0.2.0', tower, opened, false)).failure).toMatch(/node\[\d+\]\.x/);
    }, 120_000);

    it('NEGATIVE: a hinge added at a member end fails', async () => {
      const opened = await open((s) => { const e = s.elements[0][1]; e.releaseI = { ...(e.releaseI ?? {}), my: !e.releaseI?.my }; });
      expect((await againstExample('tower', 'v0.2.0', tower, opened, false)).failure).toContain('element[1].releaseI');
    }, 120_000);

    it('NEGATIVE: a load moved onto another member, every total unchanged, fails', async () => {
      const opened = await open((s) => {
        const a = s.loads.find((l) => l.type === 'distributed3d')!;
        const loaded = new Set(s.loads.filter((l) => l.type === a.type && l.data.caseId === a.data.caseId).map((l) => l.data.elementId));
        a.data.elementId = s.elements.map(([id]) => id).find((id) => !loaded.has(id))!;
      });
      const { failure } = await againstExample('tower', 'v0.2.0', tower, opened, false);
      expect(failure).toMatch(/loads\[\d+\]\.distributed3d\[elementId=\d+\]/);
      expect(failure).not.toMatch(/loads\[\d+\]\.distributed3d\.(count|qZI):/);
    }, 120_000);

    it('NEGATIVE: two members\' loads swapped (+q and −q totals unchanged) fails', async () => {
      const opened = await open((s) => {
        const loads = s.loads.filter((l) => l.type === 'distributed3d' && l.data.caseId === s.loads[0].data.caseId);
        const b = loads.find((l) => l.data.elementId !== loads[0].data.elementId && l.data.qZI !== loads[0].data.qZI)!;
        [loads[0].data.elementId, b.data.elementId] = [b.data.elementId, loads[0].data.elementId];
      });
      expect((await againstExample('tower', 'v0.2.0', tower, opened, false)).failure).toMatch(/distributed3d\[elementId=\d+\]\.loads/);
    }, 120_000);

    it('NEGATIVE: two loads on one member trading their end values, every count and sum unchanged, fails', async () => {
      await open();
      const fingerprintWith = (ends: Array<[number, number]>) => {
        const base = modelStore.loads.filter((l) => (l.data as { id: number }).id < 1_000_000);
        (modelStore.loads as typeof modelStore.loads[number][]).splice(0, modelStore.loads.length, ...base, ...ends.map(([qZI, qZJ], i) => ({
          type: 'distributed3d', data: { id: 1_000_000 + i, elementId: 1, qYI: 0, qYJ: 0, qZI, qZJ, caseId: 1 },
        }) as never));
        return modelFingerprint();
      };
      const reference = fingerprintWith([[-5, -5], [-10, -10]]);
      const migrated = fingerprintWith([[-5, -10], [-10, -5]]);
      expect(migrated['loads[1].distributed3d.qZI']).toBe(reference['loads[1].distributed3d.qZI']);
      expect(fingerprintDifference('swap', reference, migrated)).toMatch(/distributed3d\[elementId=1\]\.loads/);
      expect(fingerprintDifference('same', reference, fingerprintWith([[-10, -10], [-5, -5]]))).toBeNull();
    }, 120_000);

    it('NEGATIVE: a support released from fixed to pinned fails', async () => {
      const opened = await open((s) => { s.supports[0][1].type = 'pinned3d'; });
      expect((await againstExample('tower', 'v0.2.0', tower, opened, false)).failure).toContain('support[1].type');
    }, 120_000);
  });

  describe('an example edited since the release is compared with the fixture that release saved', () => {
    const arch = readManifest('v0.2.0').examples.find((e) => e.example === 'hinged-arch-3d')!;

    it('its recorded fixture is that release\'s, and the file is the same model and results', async () => {
      expect(arch.fixtureBlob).not.toBe(currentFixtureBlob('hinged-arch-3d'));
      expect(savedFixture('hinged-arch-3d', arch.fixtureBlob).edited).toBe(true);
      const opened = await openAndSolve(readCorpusText(`v0.2.0/${arch.file}`));
      expect(await againstExample('hinged-arch', 'v0.2.0', arch, opened, true)).toMatchObject({ failure: null, verdict: { kind: 'same' } });
    }, 120_000);

    it('NEGATIVE: against today\'s edited example it differs, so the comparison is not vacuous', async () => {
      const current = await openExample(arch.example, arch.workspace, { solve: true });
      const { failure } = await againstExample('hinged-arch with current loads', 'v0.2.0', arch, current, true);
      expect(failure).toContain('loads[1].distributed3d.qZI');
    }, 120_000);

    describe('an example whose combinations were since rebuilt for its cases (3d-nave-industrial)', () => {
      const shed = readManifest('v0.4.0').examples.find((e) => e.example === '3d-nave-industrial')!;

      it('is compared with its combinations as v0.4.0 loaded them, and is the same model and results', async () => {
        expect(savedFixture('3d-nave-industrial', shed.fixtureBlob).edited).toBe(true);
        const opened = await openAndSolve(readCorpusText(`v0.4.0/${shed.file}`));
        expect(await againstExample('shed', 'v0.4.0', shed, opened, true)).toMatchObject({ failure: null, verdict: { kind: 'same' } });
      }, 120_000);

      it('NEGATIVE: loaded by today\'s loader, its rebuilt combinations differ from the file\'s', async () => {
        const opened = await openAndSolve(readCorpusText(`v0.4.0/${shed.file}`));
        const current = await openExample(shed.example, shed.workspace, { solve: false, fixture: savedFixture(shed.example, shed.fixtureBlob).fixture });
        const failure = fingerprintDifference('shed with current combinations', current.fingerprint, opened.fingerprint);
        expect(failure).toContain('combination[1].factors: "1:1.4" → "1:1.2 2:1.6"');
      }, 120_000);
    });

    it('NEGATIVE: a fixture edit with no recorded fixture fails', () => {
      expect(() => savedFixture('hinged-arch-3d', '0'.repeat(40))).toThrow(/does not record it/);
    });
  });

  describe('a session file\'s tabs are compared with their examples', () => {
    const m = readManifest('v0.4.0');
    const entry = (i: number) => {
      const tab = m.session.tabs![i];
      return { ...m.examples.find((e) => e.example === tab.id)!, workspace: tab.workspace };
    };
    type Session = { tabs: Array<{ modelSnapshot: { loads: unknown[] } }> };

    it('every tab of the v0.4.0 session is its example, model and results', async () => {
      const { tabs } = await openSession(readCorpusText(`v0.4.0/${m.session.file}`));
      expect(tabs).toHaveLength(3);
      for (const [i, tab] of tabs.entries()) {
        expect(await againstExample(`tab ${i + 1}`, 'v0.4.0', entry(i), tab, true)).toMatchObject({ failure: null, verdict: { kind: 'same' } });
      }
    }, 120_000);

    it('NEGATIVE: a migration that drops a load in a session tab fails, with no registered change to excuse it', async () => {
      const { tabs } = await openSession(readCorpusText(`v0.4.0/${m.session.file}`), {
        beforeOpen: (f) => { const t = (f as Session).tabs[1].modelSnapshot; t.loads = t.loads.slice(1); },
      });
      const { failure } = await againstExample('tab 2', 'v0.4.0', entry(1), tabs[1], true);
      expect(failure).toContain('loads[1].distributed3d.count: 2 → 1');
      expect(failure).toContain('loads[1].distributed3d.qZI: -20 → -10');
      const results = judge('tab 2 against today', await captureExample('3d-portal-frame', '3d'), tabs[1].values, []);
      expect(results.kind).toBe('unexplained');
    }, 120_000);
  });
});


it('known wrong result: #1927 — a plain education beam cannot explain a changed support reaction', () => {
  const registered = RESULT_CHANGES.changes.find(c => c.id === 'education-profile-and-guides')!;
  const entry = { ...registered, quantities: declaredQuantities[registered.id]!.filter((q): q is string => typeof q === 'string') };
  const features = modelFeatures({ analysisMode: 'edu', supports: [[1, { nodeId: 1, type: 'pinned' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }]],
    sections: [[1, { id: 1, name: 'IPN 300' }]] });
  const applicable = applicability.conditionHolds(entry.when ?? {}, features) ? [entry] : [];
  expect(judge('plain education beam', { 'base.reactions[n1].rz': 1 }, { 'base.reactions[n1].rz': 2 }, applicable).kind).toBe('unexplained');
});

it.each(['plastic-missing-member-material', 'plastic-mixed-grade-members'])(
  'known wrong result: #1927 — equal fully specified member strengths cannot explain a collapse factor through %s', id => {
    const features = modelFeatures({ analysisMode: 'pro',
      elements: [1, 2].map(i => [i, { id: i, type: 'frame', nodeI: i, nodeJ: i + 1, sectionId: 1, materialId: i }]),
      materials: [1, 2].map(i => [i, { id: i, fy: 235 }]),
    }, { analysesRun: ['plastic'] });
    const registered = RESULT_CHANGES.changes.find(c => c.id === id)!;
    const entry = { ...registered, quantities: declaredQuantities[id]!.filter((q): q is string => typeof q === 'string') };
    const applicable = applicability.conditionHolds(entry.when ?? {}, features) ? [entry] : [];
    expect(judge('fully specified frame', { 'plastic.collapseFactor': 1 }, { 'plastic.collapseFactor': 2 }, applicable).kind).toBe('unexplained');
    expect(applicable).toHaveLength(0);
  },
);

it('distinguishes an absent yield record from a supplied plastic moment on the same member', () => {
  const wire = { solver: { elements: { 1: { type: 'frame', sectionId: 1, materialId: 2 } } },
    sections: { 1: {} }, materials: { 1: { fy: 235 } } };
  expect(modelFeatures({}, { plasticInput: wire })).toContain('missingDerivedPlasticMaterial');
  expect(modelFeatures({}, { plasticInput: { ...wire, mpOverrides: { 1: [10, 20] } } })).not.toContain('missingDerivedPlasticMaterial');
  expect(modelFeatures({}, { plasticInput: { ...wire, materials: { 2: { fy: 235 } } } })).not.toContain('missingDerivedPlasticMaterial');
});

it('looks up a supplied plastic moment by the wire section the member is solved with, not by its element id', () => {
  const moment = (sectionId: number, materialId: number, mp: number) => ({ sectionId, materialId, memberIds: [], name: `S${sectionId}`,
    mp, zp: 1, fy: 235, source: 'geometry' as const, fyAssumed: false });
  const elements = new Map([7, 8].map((id, i) => [id, { id, type: 'frame', sectionId: 3, materialId: 4 + i }]));
  const wired = plasticWireSections({ elements, sections: new Map([[3, { id: 3, a: 0.01, iz: 1e-4 }]]) },
    [moment(3, 4, 10), moment(3, 5, 20)], m => m.mp);
  expect([...wired.elements.values()].map(e => [e.id, e.sectionId])).toEqual([[7, 3], [8, 4]]);
  expect(wired.mpOverrides).toEqual({ 3: 10, 4: 20 });
  const plasticInput = { solver: { elements: Object.fromEntries([...wired.elements].map(([id, e]) => [id, e])) },
    sections: wired.sections, materials: {}, mpOverrides: wired.mpOverrides };
  expect(modelFeatures({}, { plasticInput })).not.toContain('missingDerivedPlasticMaterial');
  for (const dropped of ['3', '4']) {
    const mpOverrides = Object.fromEntries(Object.entries(wired.mpOverrides).filter(([id]) => id !== dropped));
    expect(modelFeatures({}, { plasticInput: { ...plasticInput, mpOverrides } }), dropped).toContain('missingDerivedPlasticMaterial');
  }
});

it('A non-default section cannot excuse a doubled pin reaction', () => {
  const change = RESULT_CHANGES.changes.find(c => c.id === 'education-profile-and-guides')!;
  const features = modelFeatures({ analysisMode: 'edu',
    nodes: [[1, { x: 0, y: 0 }], [2, { x: 4, y: 0 }]],
    supports: [[1, { nodeId: 1, type: 'pinned' }], [2, { nodeId: 2, type: 'rollerX' }]],
    elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }]],
    sections: [[1, { id: 1, name: 'IPE 300' }]],
    loads: [{ type: 'pointOnElement', data: { elementId: 1, a: 2, p: -20 } }],
  });
  expect(applicability.conditionHolds(change.when ?? {}, features)).toBe(true);
  const quantities = declaredQuantities[change.id]!.filter((q): q is string => typeof q === 'string');
  const result = judge('midspan point load', { 'base.reactions[n1].rz': 10 }, { 'base.reactions[n1].rz': 20 }, [{ ...change, quantities }]);
  expect(result.kind).toBe('unexplained');
});

it('known wrong result: #2491 preserves the explicit strength and unit weight of an unrecorded fixture with the release seed identity', async () => {
  const earlier = readManifest('v0.2.0');
  const other = readManifest('v0.4.0').examples.find(e => !earlier.examples.some(old => old.example === e.example && old.fixtureBlob === e.fixtureBlob))!;
  expect(await savedFixture(other.example, other.fixtureBlob, 'v0.4.0').fixture()).toBeDefined();
  expect(() => savedFixture(other.example, other.fixtureBlob, 'v0.2.0')).toThrow(/manifest/);
  const { createHash } = await import('node:crypto');
  const { mkdtempSync, writeFileSync, rmSync } = await import('node:fs');
  const { basename, join } = await import('node:path');
  const folder = mkdtempSync(join(import.meta.dirname, '../../templates/fixtures/test-replay-'));
  const material = { id: 1, name: 'Acero A36', e: 200000, nu: 0.3, rho: 76, fy: 310, alpha: -5e-6 };
  const bytes = Buffer.from(JSON.stringify({ name: basename(folder), materials: [material] }));
  const id = basename(folder) + '/unrecorded';
  const blob = createHash('sha1').update('blob ' + bytes.length + '\x00').update(bytes).digest('hex');
  try {
    writeFileSync(join(folder, 'unrecorded.json'), bytes);
    expect(() => savedFixture(id, blob, 'v0.2.0')).toThrow(/manifest/);
    const replay = await savedFixture(id, blob).fixture();
    expect(replay).toEqual({ name: basename(folder), materials: [material] });
    const recorded = readManifest('v0.2.0').examples[0]!;
    expect(recorded.fixtureBlob).not.toBe(blob);
    const path = new URL('fixtures/' + recorded.example + '@' + blob + '.json', CORPUS_DIR);
    writeFileSync(path, bytes, { flag: 'wx' });
    try {
      expect(() => savedFixture(recorded.example, blob, 'v0.2.0')).toThrow(/manifest/);
      expect(await savedFixture(recorded.example, blob).fixture()).toEqual({ name: basename(folder), materials: [material] });
    } finally {
      rmSync(path);
    }
  } finally {
    rmSync(folder, { recursive: true });
  }
});

it.each(['custom-thermal-family', 'signed-thermal-expansion', 'invalid-thermal-coefficient'])('known wrong result: #2491 %s cannot explain a dead-load reaction in a thermally loaded project', id => {
  const entry = { ...RESULT_CHANGES.changes.find(c => c.id === id)!, quantities: declaredQuantities[id] };
  const before = { 'solve.ok': true, 'case[1].reactions[n1].rz': 10, 'case[2].reactions[n1].rz': 5 };
  const after = { ...before, 'case[1].reactions[n1].rz': 3 };
  expect(judge('Dead and temperature', before, after, [entry]).kind).toBe('unexplained');
  expect(fieldCovered({ ...entry, quantities: entry.quantities.filter((q): q is string => typeof q === 'string') },
    'case[1].reactions[n1].rz', ['analysis:linear', ...entry.when!.any!])).toBe(false);
});

it('limits a signed coefficient change to the heated physical case and its nonzero combination', () => {
  const id = 'signed-thermal-expansion';
  const resultScopes = new Set<string>();
  const snapshot = {
    materials: [[1, { id: 1, e: 200000, alpha: -5e-6 }]],
    elements: [[1, { id: 1, materialId: 1, nodeI: 1, nodeJ: 2 }]],
    loadCases: [{ id: 1, name: 'Dead' }, { id: 2, name: 'Temperature' }],
    loads: [{ type: 'thermal', data: { elementId: 1, caseId: 2, dtUniform: 20 } }],
    combinations: [{ id: 3, factors: [{ caseId: 2, factor: 1 }] }, { id: 4, factors: [{ caseId: 2, factor: 0 }] }],
  } as FeatureSnapshot;
  const features = [...modelFeatures(snapshot, { resultScopes }), ...resultScopes];
  const entry = { ...RESULT_CHANGES.changes.find(c => c.id === id)!, quantities: declaredQuantities[id], resultScopes: [...resultScopes] };
  for (const [scope, covered] of [['case[1]', false], ['case[2]', true], ['combo[3]', true], ['combo[4]', false], ['base', true]] as const) {
    const path = scope + '.reactions[n1].rz';
    expect(judge(scope, { [path]: 4 }, { [path]: 9 }, [entry]).kind).toBe(covered ? 'explained' : 'unexplained');
    expect(judge(scope, { [path]: 4 }, { [path]: false }, [entry]).kind).toBe('unexplained');
    expect(judge(scope, { [path]: 4 }, {}, [entry]).kind).toBe('unexplained');
    expect(fieldCovered({ ...entry, quantities: entry.quantities.filter((q): q is string => typeof q === 'string') }, path, features)).toBe(covered);
  }
});

it('accepts only the thermal default warning and reaction sum in the heated scope', () => {
  const id = 'custom-thermal-family';
  const entry = { ...RESULT_CHANGES.changes.find(c => c.id === id)!, quantities: declaredQuantities[id].filter((q): q is string => typeof q === 'string') };
  const features = ['plane2D', 'analysis:linear', 'assumedThermalFamily', 'assumedThermalFamily:case[2]'];
  const before = 'warning:known_issue';
  const after = before + ' warning:thermal_default_assumed';
  expect(fieldCovered(entry, 'case[2].diagnosticCodes', features, { before, after })).toBe(true);
  expect(fieldCovered(entry, 'case[1].diagnosticCodes', features, { before, after })).toBe(false);
  expect(fieldCovered(entry, 'case[2].diagnosticCodes', features, { before, after: 'warning:thermal_default_assumed' })).toBe(false);
  expect(fieldCovered(entry, 'case[2].equilibrium.reactionForceSum[2]', features)).toBe(true);
  expect(fieldCovered(entry, 'case[2].equilibrium.residualOk', features)).toBe(false);
});

it.each(['v0.2.0', 'v0.3.0', 'v0.4.0'])('#2491 opens the %s replay with the release default material in the slot the fixture shares with it', async release => {
  const { default: defaults } = await import('../release-defaults.json');
  const seed = defaults[release as keyof typeof defaults].material;
  const entry = readManifest(release).examples.find(e => e.example === '3d-nave-industrial')!;
  const { readFileSync } = await import('node:fs');
  const saved = JSON.parse(readFileSync(new URL('fixtures/3d-nave-industrial@' + entry.fixtureBlob + '.json', CORPUS_DIR), 'utf8')) as { materials: Array<Record<string, unknown>> };
  const differing = Object.keys(saved.materials[0]!).filter(key => (saved.materials[0] as Record<string, unknown>)[key] !== (seed as Record<string, unknown>)[key]);
  expect(differing.length).toBeGreaterThan(0);
  await openExample('3d-nave-industrial', entry.workspace as Workspace, { solve: false, release, fixtureBlob: entry.fixtureBlob });
  expect(modelStore.materials.get(seed.id)).toEqual(seed);
});

it.each(['v0.2.0', 'v0.3.0', 'v0.4.0'])('replays the %s default material where the release kept it and every other saved material as saved', async release => {
  const { default: defaults } = await import('../release-defaults.json');
  const seed = defaults[release as keyof typeof defaults].material;
  const entry = readManifest(release).examples.find(e => e.example === '3d-nave-industrial')!;
  const { readFileSync } = await import('node:fs');
  const saved = JSON.parse(readFileSync(new URL('fixtures/3d-nave-industrial@' + entry.fixtureBlob + '.json', CORPUS_DIR), 'utf8')) as { materials: Array<Record<string, unknown>> };
  const [first, ...rest] = saved.materials;
  expect(first).toMatchObject({ id: seed.id, name: seed.name, e: seed.e });
  expect(first).not.toEqual(seed);
  expect(rest.length).toBeGreaterThan(0);
  const replay = await savedFixture('3d-nave-industrial', entry.fixtureBlob, release).fixture() as typeof saved;
  expect(replay.materials).toEqual([seed, ...rest]);
});
