import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../store/index';
import { modelStore } from '../../store/model.svelte';
import { historyStore, type ModelSnapshot } from '../../store/history.svelte';
import { resultsStore } from '../../store/results.svelte';
import { uiStore } from '../../store/ui.svelte';
import { setLocale } from '../../i18n';
import { computeDiagramValueAt } from '../../engine/diagrams';
import { outcomeFromToolCall } from '../capabilities/build-model';
import { toolDefinitions } from '../capabilities/registry';
import { buildSystemPrompt } from '../capabilities/build-model';
import { normalizeSnapshotReleases } from '../build-model';
import { saySelfWeight, selfWeightAssumption, selfWeightTold, takeSelfWeight } from '../draft-self-weight';
import { buildPromptParts } from '../capabilities';
import { runGlobalSolve } from '../../engine/live-calc';
import { checkedLoad, interpretedLoad, solvedLoad } from '../interpreted-load';

/**
 * The members' own weight from the tool to the solve. It is a setting of the project, which the
 * calculation reads; the tool of a new beam says it on, off or not at all, and the weight is
 * ρ·A along the member, once: kN/m³ times m², checked against the section and the material.
 */

type Input = Record<string, unknown>;
const call = (name: string, input: Input) => ({ name, input: { interpretation: 'test', ...input } });

function drafted(name: string, input: Input): { snapshot: Record<string, unknown>; summary: string } {
  uiStore.analysisMode = '2d';
  uiStore.analysisPlane2D = 'xy';
  modelStore.clear();
  historyStore.clear();
  resultsStore.clear();
  const o = outcomeFromToolCall(name, { interpretation: 'test', ...input });
  if (o?.kind !== 'snapshot') throw new Error(`not a model: ${o?.kind}`);
  modelStore.restore(normalizeSnapshotReleases(o.snapshot) as unknown as ModelSnapshot);
  return { snapshot: o.snapshot, summary: o.changeSummary ?? '' };
}

function solved(selfWeight: boolean): { up: number[]; moment: number } {
  const r = modelStore.solve(selfWeight, 'xy');
  if (!r || typeof r === 'string') throw new Error(`not solved: ${r}`);
  const up = [...r.reactions].sort((a, b) => modelStore.nodes.get(a.nodeId)!.x - modelStore.nodes.get(b.nodeId)!.x).map((x) => x.rz);
  let moment = 0;
  for (const ef of r.elementForces) for (let k = 0; k <= 200; k++) moment = Math.max(moment, Math.abs(computeDiagramValueAt('moment', k / 200, ef)));
  return { up, moment };
}

/** kN/m, from the model's own section and material: kN/m³ times m². */
function weightPerMetre(): number {
  const e = [...modelStore.elements.values()][0]!;
  return modelStore.materials.get(e.materialId)!.rho * modelStore.sections.get(e.sectionId)!.a;
}

beforeEach(async () => { uiStore.includeSelfWeight = false; await setLocale('en'); });
afterEach(() => { uiStore.includeSelfWeight = false; });

describe('what the tool is told of the members\' own weight', () => {
  it.each(['create_beam', 'create_cantilever'])('%s takes it as true or false, and may leave it out', (name) => {
    const p = (toolDefinitions('2d', false).find((t) => t.name === name)!.input_schema.properties as Record<string, { type: string; description: string }>).self_weight!;
    expect(p.type).toBe('boolean');
    expect(p.description).toMatch(/only when the person says which/);
    expect(p.description).toMatch(/on top of the loads \(true\)/);
    expect(p.description).toMatch(/A load plus self-weight is true; a load that already includes it is false/);
  });

  it('the rule tells a load plus the weight from a load that already includes it, in every language it is asked in', () => {
    for (const locale of ['es', 'en', 'pt']) {
      const { system } = buildPromptParts(locale, '2d');
      expect(system).toContain('«10 kN/m plus self-weight» is true: the weight comes on top. «10 kN/m including self-weight» is false: the load already holds it. Either way q is the number they gave.');
      expect(system).toContain('never add it to q');
    }
    expect(buildPromptParts('es', '3d').system).not.toContain('including self-weight');
  });

  it.each([
    ['said on', 'create_beam', { span: 6, q: -10, self_weight: true }, true],
    ['said off', 'create_beam', { span: 6, q: -10, self_weight: false }, false],
    ['not said', 'create_beam', { span: 6, q: -10 }, null],
    ['said on, a cantilever', 'create_cantilever', { length: 3, self_weight: true }, true],
    ['a tool that does not take it', 'create_portal_frame', { width: 6, height: 4 }, null],
    ['a model written member by member', 'create_model', { nodes: [], elements: [] }, null],
    ['a call the app refuses', 'create_beam', { span: 6, self_weight: true, weight: 1 }, null],
  ] as const)('%s', (_what, name, input, told) => {
    expect(selfWeightTold(call(name, input))).toBe(told);
  });

  it('no call, nothing told', () => {
    expect(selfWeightTold(null)).toBeNull();
  });

  it('written as a word or a number it is no call at all: nothing is built on a guess', () => {
    expect(outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, self_weight: 'yes' })).toBeNull();
    expect(outcomeFromToolCall('create_beam', { interpretation: 'test', span: 6, self_weight: 1 })).toBeNull();
  });

  it('the tool says it in the draft, and the model it writes is the same with or without', () => {
    const plain = drafted('create_beam', { span: 6, q: -10 });
    const on = drafted('create_beam', { span: 6, q: -10, self_weight: true });
    const off = drafted('create_beam', { span: 6, q: -10, self_weight: false });
    expect(on.snapshot).toEqual(plain.snapshot);
    expect(off.snapshot).toEqual(plain.snapshot);
    expect(plain.summary).toBe('Beam 6 m, q = -10 kN/m');
    expect(on.summary).toBe('Beam 6 m, q = -10 kN/m, with self-weight');
    expect(off.summary).toBe('Beam 6 m, q = -10 kN/m, without self-weight');
  });

  it('the assistant is told it is the app\'s to work out, in the plane workspace only', () => {
    expect(buildSystemPrompt('en', '2d')).toMatch(/pass self_weight true or false only when the person says which, and never add it to q/);
    expect(buildSystemPrompt('en', '2d')).toMatch(/With any other tool the project keeps its setting: do not say the weight was counted or left out/);
    expect(buildSystemPrompt('en', '3d')).not.toMatch(/self_weight/);
  });
});

describe('what a draft does to the project\'s setting, and what it keeps to give back', () => {
  type Held = { selfWeightBeforeDraft: { on: boolean; caseId: number | null } | null; selfWeightAsDrafted: number | null };

  it('told on in a project that leaves it out: on, and the project as it was is kept', () => {
    const held: Held = { selfWeightBeforeDraft: null, selfWeightAsDrafted: null };
    uiStore.selfWeightCaseId = 3;
    takeSelfWeight(held, true);
    expect(uiStore.includeSelfWeight).toBe(true);
    expect(held.selfWeightBeforeDraft).toEqual({ on: false, caseId: 3 });
    uiStore.selfWeightCaseId = null;
  });

  it('told off in a project that counts it: off, and the project as it was is kept', () => {
    const held: Held = { selfWeightBeforeDraft: null, selfWeightAsDrafted: null };
    uiStore.includeSelfWeight = true;
    takeSelfWeight(held, false);
    expect(uiStore.includeSelfWeight).toBe(false);
    expect(held.selfWeightBeforeDraft).toEqual({ on: true, caseId: null });
  });

  it.each([true, false])('told nothing in a project at %s: nothing changes and nothing is kept', (on) => {
    const held: Held = { selfWeightBeforeDraft: null, selfWeightAsDrafted: null };
    uiStore.includeSelfWeight = on;
    takeSelfWeight(held, null);
    expect(uiStore.includeSelfWeight).toBe(on);
    expect(held.selfWeightBeforeDraft).toBeNull();
  });

  it('a draft that takes the place of another keeps what the project was before the first', () => {
    const held: Held = { selfWeightBeforeDraft: { on: false, caseId: null }, selfWeightAsDrafted: null };
    uiStore.includeSelfWeight = true;
    takeSelfWeight(held, true);
    expect(held.selfWeightBeforeDraft, 'the first draft had turned it on: the project was off').toEqual({ on: false, caseId: null });
    takeSelfWeight(held, false);
    expect(held.selfWeightBeforeDraft).toEqual({ on: false, caseId: null });
    expect(uiStore.includeSelfWeight).toBe(false);
  });
});

describe('what the draft says of it before it is applied', () => {
  it('the row is written on the draft with what its tool was told, after the rows it already had', () => {
    const draft: { assumptions?: Array<{ key: string }>; selfWeight?: boolean | null } = { assumptions: [{ key: 'supports' }] as never };
    uiStore.includeSelfWeight = true;
    saySelfWeight(draft as never, true);
    expect(draft.selfWeight).toBe(true);
    expect(draft.assumptions!.map((a) => a.key)).toEqual(['supports', 'selfWeight']);
    const bare: { assumptions?: Array<{ key: string; value?: string }>; selfWeight?: boolean | null } = {};
    uiStore.includeSelfWeight = false;
    saySelfWeight(bare as never, null);
    expect(bare.selfWeight).toBeNull();
    expect(bare.assumptions![0]!.value).toBe('left out of the calculation, as the project was set');
  });

  it.each([
    [true, true, 'counted in the calculation', 'assistant'],
    [false, false, 'left out of the calculation', 'assistant'],
    [null, true, 'counted in the calculation, as the project was set', 'app'],
    [null, false, 'left out of the calculation, as the project was set', 'app'],
    [true, false, 'left out of the calculation, as the project was set', 'app'],
    [false, true, 'counted in the calculation, as the project was set', 'app'],
  ] as const)('told %s with the project at %s: %s', (told, on, value, source) => {
    expect(selfWeightAssumption(told, on)).toEqual({ key: 'selfWeight', label: 'Self-weight', value, source });
  });

  it('in Spanish', async () => {
    await setLocale('es');
    expect(selfWeightAssumption(true, true).value).toBe('incluido en el cálculo');
    expect(selfWeightAssumption(null, false).value).toBe('no incluido en el cálculo, como estaba el proyecto');
  });
});

describe('the weight the engine adds, against ρ·A·L by hand', () => {
  it('an IPE 300 of steel weighs 78.5 kN/m³ × 53.8 cm² = 0.4224 kN/m', () => {
    drafted('create_beam', { span: 6 });
    expect(weightPerMetre()).toBeCloseTo(0.4224, 3);
  });

  it('a 6 m beam with 10 kN/m: off, 30 kN at each support and 45 kN·m; on, half its 2.53 kN more at each and (10 + w)·6²/8', () => {
    drafted('create_beam', { span: 6, q: -10 });
    const w = weightPerMetre();
    const off = solved(false), on = solved(true);
    expect(off.up[0]).toBeCloseTo(30, 6);
    expect(off.up[1]).toBeCloseTo(30, 6);
    expect(off.moment).toBeCloseTo(45, 6);
    expect(on.up[0]).toBeCloseTo(30 + w * 3, 6);
    expect(on.up[1]).toBeCloseTo(30 + w * 3, 6);
    expect(on.moment).toBeCloseTo((10 + w) * 36 / 8, 6);
    expect(w * 6).toBeCloseTo(2.534, 2);
  });

  it('a 3 m cantilever with nothing else: its reaction is its weight and the root moment w·3²/2', () => {
    drafted('create_cantilever', { length: 3 });
    const w = weightPerMetre();
    const r = modelStore.solve(true, 'xy')!;
    if (typeof r === 'string') throw new Error(r);
    expect(r.reactions[0]!.rz).toBeCloseTo(w * 3, 6);
    expect(Math.abs(r.reactions[0]!.my)).toBeCloseTo(w * 9 / 2, 6);
  });

  it('it is counted once: a rule left in the model by PRO does not add to the project\'s switch', () => {
    drafted('create_beam', { span: 6, q: -10 });
    const w = weightPerMetre();
    modelStore.setAnalysis({ selfWeight: [{ caseId: 1, direction: 'Z', factor: -1 }] });
    const on = solved(true), off = solved(false);
    expect(on.up[0]! + on.up[1]!).toBeCloseTo(60 + w * 6, 6);
    expect(off.up[0]! + off.up[1]!).toBeCloseTo(60, 6);
  });

  it('solving twice adds nothing', () => {
    drafted('create_beam', { span: 6, q: -10 });
    const first = solved(true), again = solved(true);
    expect(again).toEqual(first);
  });
});

describe('the load told and the weight, kept apart when the model is applied', () => {
  it('the comparison leaves the weight out, and says what the calculation on screen adds for it', async () => {
    drafted('create_beam', { span: 6, q: -10, self_weight: true });
    const w = weightPerMetre();
    uiStore.includeSelfWeight = true;
    expect((await runGlobalSolve()).ok).toBe(true);
    const alone = solvedLoad()!;
    expect(alone.up).toBeCloseTo(60, 6);
    expect(alone.ownWeight).toBeCloseTo(w * 6, 6);
    expect(checkedLoad(interpretedLoad(call('create_beam', { span: 6, q: -10, self_weight: true })), alone)).toEqual({
      agrees: true,
      text: "Interpreted load: 60 kN downward. The reactions solved carry it. The calculation also counts the members' own weight, 2.53 kN, which no tool is told and this comparison leaves out.",
    });
  });

  it('with the weight left out of the calculation nothing is added to the line, whatever is on screen', async () => {
    drafted('create_beam', { span: 6, q: -10, self_weight: false });
    expect((await runGlobalSolve()).ok).toBe(true);
    expect(solvedLoad()!.ownWeight).toBeUndefined();
    expect(checkedLoad(interpretedLoad(call('create_beam', { span: 6, q: -10, self_weight: false })), solvedLoad())?.text).toBe('Interpreted load: 60 kN downward. The reactions solved carry it.');
  });

  it('with the weight counted and nothing solved on screen yet, nothing is said of it', () => {
    drafted('create_beam', { span: 6, q: -10 });
    uiStore.includeSelfWeight = true;
    expect(solvedLoad()!.ownWeight).toBeUndefined();
  });

  it('a model that carries another load says so, and the weight apart all the same', () => {
    drafted('create_beam', { span: 6, q: -10 });
    const text = checkedLoad(interpretedLoad(call('create_beam', { span: 6, q: -20 })), { ...solvedLoad()!, ownWeight: 2.53 })!.text;
    expect(text).toBe("The reactions solved are not the interpreted load: vertically the reactions carry 60 kN downward and the interpreted load is 120 kN downward. Check the loads and the supports before using these results. The calculation also counts the members' own weight, 2.53 kN, which no tool is told and this comparison leaves out.");
  });

  it('the tool being told of the weight does not change the load it was told', () => {
    expect(interpretedLoad(call('create_beam', { span: 6, q: -10, self_weight: true }))).toEqual({ down: 60, across: 0, rootMoment: null });
  });

  it('in Spanish', async () => {
    drafted('create_beam', { span: 6, q: -10 });
    await setLocale('es');
    expect(checkedLoad(interpretedLoad(call('create_beam', { span: 6, q: -10 })), { ...solvedLoad()!, ownWeight: 2.5344 })!.text).toBe('Carga interpretada: 60 kN hacia abajo. Las reacciones calculadas la equilibran. El cálculo cuenta además el peso propio de las barras, 2,53 kN, que la herramienta no recibe y queda fuera de esta comparación.');
  });
});
