import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import * as wasm from '../wasm-solver';
import { modelStore, uiStore } from '../../store';
import { PlasticWithheld, memberPlasticMoments, plasticRelease, runPlasticCollapse } from '../../actions/plastic';
import { certifiedCollapse2D } from '../plastic-collapse';
import { fixtureNames2D } from '../../templates/fixture-index';
import { loadCourse } from '../../course/load-course';
import { methodContext } from '../../store/explained-steps.svelte';
import { methodsIn } from '../steps/registry';
import { ADV_FUNCTIONS, unavailable } from '../../advanced/catalog';
import { stepBlockedReason } from '../../advanced/open-step';

const plastic = ADV_FUNCTIONS.find((f) => f.id === 'plastic')!;

beforeAll(async () => { await wasm.initSolver(); await loadCourse(); });
afterEach(() => { vi.restoreAllMocks(); });

async function load(name: string, edit?: () => void): Promise<void> {
  modelStore.clear();
  uiStore.analysisMode = '2d';
  await modelStore.loadExample(name);
  edit?.();
}

const panel = () => unavailable(plastic, { is3D: false, members: modelStore.elements.size, solved: false, plastic: plasticRelease });

function panelRun(): 'released' | 'withheld' | 'refused' {
  try { runPlasticCollapse(); return 'released'; } catch (error) { return error instanceof PlasticWithheld ? 'withheld' : 'refused'; }
}

function bendingCheck() {
  const input = modelStore.buildSolverInput(uiStore.includeSelfWeight)!;
  const mp = memberPlasticMoments(input);
  return certifiedCollapse2D(input, (id) => mp.get(id) ?? Infinity, () => Infinity).kind;
}

const stepsVerdict = (id: string) => methodsIn('plastic').find((m) => m.id === id)!.applies(methodContext()!);

describe('one release check for 2D plastic collapse (#758)', () => {
  it('the Advanced panel releases portal-frame, which the engine certifies, and so do its step links', async () => {
    await load('portal-frame');
    expect(bendingCheck()).toBe('exact');
    expect(panel()).toBeNull();
    expect(panelRun()).toBe('released');
    for (const id of ['plasticKinematic', 'plasticStatic']) {
      expect(stepsVerdict(id)).toEqual({ ok: true });
      expect(stepBlockedReason(id)).toBeNull();
    }
  }, 120_000);

  it('the three-hinge arch is refused by the engine, and every entry point withholds it with #758', async () => {
    await load('three-hinge-arch');
    expect(bendingCheck()).toBe('refused');
    expect(panel()).toBe('plastic');
    expect(panelRun()).toBe('withheld');
    for (const id of ['plasticKinematic', 'plasticStatic']) {
      expect(stepsVerdict(id)).toEqual({ ok: false, reason: { key: 'knownIssue.PL-2D-INVARIANCE' }, issue: 758 });
      expect(stepBlockedReason(id)).toBe('knownIssue.PL-2D-INVARIANCE');
    }
  }, 120_000);

  it('a tied cantilever is withheld by the panel and its step links', async () => {
    await load('cantilever-point', () => modelStore.addConstraint({ type: 'equalDOF', masterNode: 1, slaveNode: 2, dofs: [0] }));
    expect(panel()).toBe('plastic');
    expect(panelRun()).toBe('withheld');
    expect(stepBlockedReason('plasticKinematic')).toBe('knownIssue.PL-2D-INVARIANCE');
  }, 120_000);

  it('a beam with no horizontal restraint is refused as a mechanism by the run and the steps, not withheld with #758', async () => {
    await load('hidden-mechanism');
    expect(plasticRelease()).toBe('unchecked');
    expect(panel()).toBeNull();
    expect(() => runPlasticCollapse()).toThrow(/mechanism/);
    expect(panelRun()).toBe('refused');
    for (const id of ['plasticKinematic', 'plasticStatic']) {
      expect(stepsVerdict(id)).toEqual({ ok: false, reason: { key: 'steps.req.unstable' } });
      expect(stepBlockedReason(id)).toBeNull();
    }
  }, 120_000);

  it('an empty model is withheld from the plastic step links', () => {
    modelStore.clear();
    uiStore.analysisMode = '2d';
    expect(plasticRelease()).toBe('withheld');
    expect(stepBlockedReason('plasticKinematic')).toBe('knownIssue.PL-2D-INVARIANCE');
  });

  it('on every 2D example the panel withholds exactly what the run withholds', async () => {
    const mismatches: string[] = [];
    for (const name of fixtureNames2D()) {
      await load(name);
      const why = panel();
      const run = panelRun();
      const agrees = why === 'plastic' ? run === 'withheld' : run !== 'withheld';
      if (!agrees) mismatches.push(`${name}: panel ${why} run ${run}`);
    }
    expect(mismatches).toEqual([]);
  }, 600_000);

  it('a bracketed (not exact) engine answer withholds in the panel, the run and the steps', async () => {
    await load('portal-frame');
    const real = wasm.plasticLimit2D;
    vi.spyOn(wasm, 'plasticLimit2D').mockImplementation((...args) => {
      const r = real(...args);
      return { ...r, confirmation: { kind: 'bracketed' as const, reason: 'mocked', lower: r.lambda, upper: r.lambdaUpper } };
    });
    expect(bendingCheck()).toBe('inconclusive');
    expect(panel()).toBe('plastic');
    expect(panelRun()).toBe('withheld');
    expect(stepsVerdict('plasticKinematic')).toEqual({ ok: false, reason: { key: 'course.plastic.doc.inconclusive' } });
    expect(stepBlockedReason('plasticKinematic')).toBe('knownIssue.PL-2D-INVARIANCE');
  }, 120_000);

  it('a non-finite certified factor is not released', async () => {
    await load('portal-frame');
    const real = wasm.plasticLimit2D;
    vi.spyOn(wasm, 'plasticLimit2D').mockImplementation((...args) => ({ ...real(...args), lambda: Infinity }));
    expect(bendingCheck()).toBe('inconclusive');
    expect(panel()).toBe('plastic');
    expect(panelRun()).toBe('withheld');
  }, 120_000);

  it('without a release answer the catalog withholds plastic, and only a withheld answer withholds it', () => {
    const state = { is3D: false, members: 3, solved: true };
    expect(unavailable(plastic, state)).toBe('plastic');
    expect(unavailable(plastic, { ...state, plastic: () => 'withheld' })).toBe('plastic');
    expect(unavailable(plastic, { ...state, plastic: () => 'certified' })).toBeNull();
    expect(unavailable(plastic, { ...state, plastic: () => 'unchecked' })).toBeNull();
    expect(unavailable(plastic, { ...state, is3D: true, plastic: () => 'certified' })).toBe('plane');
    expect(unavailable(plastic, { ...state, members: 0, plastic: () => 'certified' })).toBe('model');
  });
});
