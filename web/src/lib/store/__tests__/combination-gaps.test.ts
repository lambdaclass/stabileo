/**
 * The expected factors are the codes' own, written here by hand: CIRSOC 101-2025 §2.3.2 with the
 * strength-level wind of CIRSOC 102-2025 (1,0 W), IS 456 Table 18, ABNT NBR 8681 (1,4 on both), and
 * NCh 3171 with its service-level wind (1,6 W).
 */
import { STEEL_TABLE } from '../../codes/steel-tables';
import { cythyeStrength } from '../../codes/turkey/cythye-combinations';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { initSolver } from '../../engine/wasm-solver';
import { EngineMessageError } from '../../codes/message';
import { EngineUnavailableError } from '../../engine/engine-unavailable';
import { withOrigin } from '../../codes/families';
import { FAMILY_STACKS } from '../../codes/families/stacks';
import { expandCombinations, modelCombinationCases, presentSymbols } from '../../engine/loads/combination-cases';
import { defaultCombinations } from '../../model/default-loads';
import { i18n } from '../../i18n';
import { historyStore, modelStore, resultsStore, uiStore } from '..';
import { confirmWindByHand, useCodeCombinations } from '../code-combinations';
import { codeStrength, combinationGaps, combinationsHold, heldCsv, heldSheets, heldStatus, heldWords, projectCombinationCode, replaceable, windNote, windNoteText, type CombinationGap } from '../combination-gaps.svelte';
import { addGeneratedCombinations } from '../generated-combinations';
import { stateBasis } from '../basis-input';
import { modelFeatures } from '../../provenance/model-features';
import { regulationsStore } from '../regulations.svelte';
import { setWorkingCountry } from '../working-country';

beforeAll(async () => { await initSolver(); });

const [D, L, W, E] = [1, 2, 3, 4];
const COUNTRIES = ['AR', 'US', 'CL', 'PE', 'CO', 'MX', 'EC', 'BO', 'BR', 'ES', 'GB', 'DE', 'IT', 'TR', 'IN', 'ID', 'VN', 'BD', 'PK'];
function project(country: string, loaded: readonly number[], of: 'concrete' | 'steel' = 'concrete'): number {
  setWorkingCountry(country);
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  const a = modelStore.addNode(0, 0, 0), b = modelStore.addNode(0, 0, 4);
  const bar = modelStore.addElement(a, b); modelStore.addSupport(a, 'fixed3d');
  modelStore.updateElementMaterial(bar, material(of));
  load(b, loaded);
  return b;
}
const material = (of: 'concrete' | 'steel') => modelStore.addMaterial(of === 'steel' ? { name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 } : { name: 'H-25', e: 23500, nu: 0.2, rho: 25, fy: 25, fc: 25 } as never);
function load(node: number, cases: readonly number[]): void {
  for (const c of cases) modelStore.addNodalLoad3D(node, c === W || c === E ? 10 : 0, 0, c === W || c === E ? 0 : -10, 0, 0, 0, c);
}
beforeEach(() => { i18n.locale = 'es'; project('AR', []); });
afterEach(() => { vi.restoreAllMocks(); setWorkingCountry('AR'); uiStore.analysisMode = '3d'; });

const kinds = () => combinationGaps().map((g) => g.kind);
const missing = () => (combinationGaps().find((g) => g.kind === 'missing') as Extract<CombinationGap, { kind: 'missing' }> | undefined)?.names.map((n) => n.replace(/\s+/g, ' ')).sort();
const sets = () => modelStore.combinations.map((c) => c.factors.map((f) => `${f.caseId}:${f.factor}`).join(' '));

describe('combinations that are not the project code’s', () => {
  it('says nothing without loads, nor while the starting ones are what the code asks for them', () => {
    expect(combinationGaps()).toEqual([]);
    project('AR', [D, L]);
    expect(combinationGaps()).toEqual([]);
    project('CL', [D, L]);
    expect(combinationGaps()).toEqual([]);
  });

  it('does not ask for one that lies between the starting ones, where the cases superpose', () => {
    project('AR', [D, L]);
    modelStore.updateLoadCaseType(L, 'Lr');
    expect(combinationGaps(), '1,2 D + 0,5 Lr is 0,31 of 1,2 D + 1,6 Lr and 0,59 of 1,4 D').toEqual([]);
    modelStore.setAnalysis({ perCombination: 'pdelta' });
    expect(missing()).toEqual(['1.2 D + 0.5 Lr']);
    modelStore.setAnalysis({ perCombination: undefined });
    expect(combinationGaps()).toEqual([]);
    const support = [...modelStore.supports.values()][0]!;
    modelStore.updateSupport(support.id, { uplift: true } as never);
    expect(missing(), 'a support that lifts').toEqual(['1.2 D + 0.5 Lr']);
  });

  it.each(COUNTRIES)('in %s, what it leaves unsaid never exceeds the starting ones, whatever each case does', (country) => {
    let seed = 1;
    const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647 * 2 - 1;
    for (const loaded of [[D, L], [D, W], [D, L, W], [D, L, E], [D, L, W, E]]) {
      project(country, loaded);
      const code = projectCombinationCode()!, said = new Set(missing() ?? []);
      const unsaid = codeStrength(code, new Set(loaded))!.filter((c) => !said.has(c.name.replace(/\s+/g, ' ')));
      for (let i = 0; i < 400; i++) {
        const effect = new Map(loaded.map((id) => [id, random()]));
        const under = (c: { factors: ReadonlyArray<{ caseId: number; factor: number }> }) => c.factors.reduce((s, f) => s + f.factor * (effect.get(f.caseId) ?? 0), 0);
        const worst = Math.max(0, ...modelStore.combinations.map(under));
        for (const c of unsaid) expect(under(c), `${loaded} ${c.name}`).toBeLessThanOrEqual(worst + 1e-9);
      }
    }
  });

  it('asks for what goes beyond them, or takes a relieving permanent load at less', () => {
    project('MX', [D, L]);
    expect(missing()).toEqual(['1.3 D + 1.5 L']);
    project('ES', [D, L]);
    expect(missing()).toEqual(['1.0 D + 1.5 L', '1.35 D + 1.5 L']);
    project('PL', [D, L]);
    expect(missing()).toEqual(['1.0 D + 1.5 L', '1.35 D + 1.05 L']);
  });

  it('names what is missing once wind, or an earthquake, is loaded in a project already open', () => {
    const top = project('AR', [D, L]);
    load(top, [W]);
    expect(missing(), '1,2 D + W + L lies between 1,2 D + L + 1,6 W and 1,2 D + L').toEqual(['0.9 D + 1.0 W', '1.2 D + 1.0 W']);
    project('AR', [D, L, E]);
    expect(missing()).toHaveLength(5);
  });

  it('names what another country’s code asks for gravity alone', () => {
    project('IN', [D, L]);
    expect(missing()).toEqual(['1.5 D', '1.5 D + 1.5 L']);
    project('BR', [D, L]);
    expect(missing()).toEqual(['1.4 D + 1.4 L']);
  });

  it.each(COUNTRIES)('in %s, with every action, says what is missing or that there is nothing to compare with', (country) => {
    project(country, [D, L, W, E]);
    expect(kinds()[0]).toMatch(/missing|noCode|unread/);
    expect(combinationsHold()).toBeTruthy();
  });

  it('changes nothing by looking, and is quiet outside PRO', () => {
    project('IN', [D, L, W, E]);
    const before = JSON.stringify(modelStore.snapshot()), version = modelStore.modelVersion;
    expect(kinds()).toContain('missing');
    expect(JSON.stringify(modelStore.snapshot())).toBe(before);
    expect(modelStore.modelVersion).toBe(version);
    uiStore.analysisMode = '3d';
    expect(combinationGaps()).toEqual([]);
  });

  it('leaves alone a project its user combines', () => {
    project('AR', [D, L, W]);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addCombination('Propia', [{ caseId: D, factor: 1.2 }, { caseId: W, factor: 1.6 }]);
    expect(combinationGaps()).toEqual([]);
    expect(useCodeCombinations()).toBe(0);
    expect(modelStore.combinations).toHaveLength(1);
  });
});

describe('a load that comes after the code’s combinations', () => {
  const NODE = 2;
  const added = (type: string) => { const id = modelStore.addLoadCase(`Caso ${type}`, type as never); load(NODE, [id]); return id; };
  const settle = () => { for (let i = 0; i < 2 && combinationGaps().some((g) => g.kind === 'wind'); i++) confirmWindByHand(); };
  const taken = (id: number) => modelStore.combinations.filter((c) => c.factors.some((f) => f.caseId === id && f.factor !== 0));

  it.each(COUNTRIES)('in %s, what its code asks with any of the variable actions not acting stays within what the button writes', (country) => {
    let seed = 7;
    const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    for (const of of ['concrete', 'steel'] as const) for (const types of [['L'], ['L', 'W'], ['L', 'E'], ['L', 'W', 'E'], ['L', 'Lr', 'W'], ['L', 'Lr', 'W', 'E']]) {
      project(country, [D], of);
      const ids = types.map((x) => (x === 'Lr' ? added('Lr') : { L, W, E }[x]!));
      load(NODE, ids.filter((id) => id <= E));
      const code = projectCombinationCode()!, cases = modelCombinationCases(modelStore.model).filter((c) => c.id === D || ids.includes(c.id));
      useCodeCombinations();
      const written = modelStore.combinations.map((c) => c.factors);
      const asked = ids.reduce<number[][]>((all, id) => [...all, ...all.map((x) => [...x, id])], [[]]).flatMap((gone) => {
        const acting = cases.filter((c) => !gone.includes(c.id));
        const ci = { present: presentSymbols(acting) }, table = STEEL_TABLE[code.adapterId]?.steel;
        const specs = [
          ...code.strength(ci).combinations,
          ...(of === 'steel' && table ? code.strength(ci, { codeInputs: { [code.adapterId]: { table } } } as never).combinations : []),
          ...(of === 'steel' && country === 'TR' ? cythyeStrength(ci) : []),
        ];
        return expandCombinations(specs, acting, { bothSenses: { E: true } }).map((c) => ({ gone, name: c.name, factors: c.factors }));
      });
      for (let k = 0; k < 200; k++) {
        const size = new Map([[D, 0.2 + random()], ...ids.map((id) => [id, 2 * random() - 1] as const)]);
        const effect = (factors: ReadonlyArray<{ caseId: number; factor: number }>) => factors.reduce((sum, f) => sum + f.factor * (size.get(f.caseId) ?? 0), 0);
        const all = written.map(effect), most = Math.max(0, ...all) + 1e-9, least = Math.min(0, ...all) - 1e-9;
        for (const a of asked) expect(effect(a.factors) <= most && effect(a.factors) >= least, `${of} ${types} without ${a.gone}: ${a.name} = ${effect(a.factors)} outside ${least}…${most}`).toBe(true);
      }
    }
  });

  it.each([
    ['TR', ['0.9 D + 1.6 W', '1.2 D + 1.6 L', '1.2 D + 1.6 W', '1.2 D + 1.6 W + 1.0 L']],
    ['PE', ['0.9 D + 1.3 W', '1.2 D + 1.3 W', '1.2 D + 1.3 W + 1.0 L', '1.2 D + 1.6 L']],
    ['BR', ['1.35 D + 1.5 L', '1.35 D + 1.5 L + 0.84 W']],
  ])('in %s, asks a steel structure standing on the concrete table for the ones of its steel code', (country, steel) => {
    project(country, [D, L, W]);
    useCodeCombinations();
    settle();
    expect(combinationGaps(), 'concrete').toEqual([]);
    const was = modelStore.combinations.map((c) => JSON.stringify(c));
    const steelwork = material('steel');
    for (const e of modelStore.elements.values()) modelStore.updateElementMaterial(e.id, steelwork);
    expect(missing()).toEqual(expect.arrayContaining(steel));
    expect(combinationsHold()).toBeTruthy();
    expect(useCodeCombinations()).toBeGreaterThan(0);
    expect(modelStore.combinations.slice(0, was.length).map((c) => JSON.stringify(c)), 'what was there stays').toEqual(was);
    settle();
    expect(combinationGaps()).toEqual([]);
  });

  it.each(COUNTRIES)('in %s, a new case holds the design until a combination takes it, and the ones there stay', (country) => {
    for (const type of ['D', 'L', 'Lr', 'S', 'R', 'W', 'E', 'F', 'H', 'T', 'A', 'I', 'CR', '', 'XX']) {
      project(country, [D, L]);
      useCodeCombinations();
      expect(combinationGaps(), type).toEqual([]);
      modelStore.addCombination('Propia', [{ caseId: D, factor: 1.1 }]);
      const id = added(type), before = modelStore.combinations.map((c) => JSON.stringify(c)), said = kinds();
      expect(said.filter((k) => k === 'missing' || k === 'uncombined' || k === 'unread'), type).toHaveLength(1);
      expect(combinationsHold(), type).not.toBeNull();
      const written = useCodeCombinations();
      expect(modelStore.combinations.slice(0, before.length).map((c) => JSON.stringify(c)), type).toEqual(before);
      if (!said.includes('missing')) {
        expect(written, type).toBe(0);
        expect(kinds(), type).toEqual(said);
        continue;
      }
      expect(written, type).toBeGreaterThan(0);
      expect(taken(id), type).toHaveLength(written);
      settle();
      expect(combinationGaps(), type).toEqual([]);
    }
  });

  it('names the ones that take it, writes them in one undo step, and says so when the code has no rule for it', () => {
    project('AR', [D, L]);
    useCodeCombinations();
    added('Lr');
    expect(missing()).toEqual(['1.2 D + 1.6 L + 0.5 Lr', '1.2 D + 1.6 Lr', '1.2 D + 1.6 Lr + 1.0 L']);
    const steps = historyStore.getStacks().undo.length;
    useCodeCombinations();
    expect(historyStore.getStacks().undo).toHaveLength(steps + 1);
    added('I');
    expect(combinationGaps()).toEqual([{ kind: 'uncombined', cases: ['Caso I'] }]);
    expect(combinationsHold()).toContain('Caso I');
  });

  it('holds it under combinations of the code the user edited, and keeps the edit', () => {
    project('AR', [D, L]);
    useCodeCombinations();
    for (const c of [...modelStore.combinations]) modelStore.updateCombination(c.id, { factors: c.factors.map((f) => ({ ...f, factor: f.factor * 1.1 })) });
    const edited = sets();
    expect(combinationGaps()).toEqual([]);
    added('Lr');
    expect(kinds()).toEqual(['missing']);
    useCodeCombinations();
    expect(combinationGaps()).toEqual([]);
    expect(sets().slice(0, edited.length)).toEqual(edited);
  });

  it('switches back on the ones that take it when the active list leaves them out', () => {
    project('AR', [D, L, W]);
    useCodeCombinations();
    settle();
    const n = modelStore.combinations.length, windy = new Set(taken(W).map((c) => c.id));
    modelStore.setResultScopes({ active: modelStore.combinations.filter((c) => !windy.has(c.id)).map((c) => c.id) });
    expect(kinds()).toEqual(['missing']);
    expect(useCodeCombinations()).toBe(windy.size);
    expect(modelStore.combinations).toHaveLength(n);
    expect(new Set(modelStore.resultScopes!.active)).toEqual(new Set(modelStore.combinations.map((c) => c.id)));
    expect(combinationGaps()).toEqual([]);
  });

  it('compares again when a case written as one action becomes another', () => {
    project('AR', [D, L]);
    useCodeCombinations();
    modelStore.updateLoadCaseType(L, 'W');
    expect(combinationGaps().filter((g) => g.kind !== 'wind'), '1,6 of it is more than the 1,0 the wind asks').toEqual([]);
    modelStore.updateLoadCaseType(L, 'D');
    expect(missing(), 'two permanent loads: 1,4 of each').toEqual(['1.4 D']);
    useCodeCombinations();
    expect(combinationGaps()).toEqual([]);
    expect(sets()).toContain('1:1.4 2:1.4');
    expect(sets().filter((x) => x.includes('2:1.6'))).toEqual([]);
  });

  it('does not ask for the plain ones where the generator wrote them with its options', () => {
    project('AR', [D, L, W, E]);
    const code = projectCombinationCode()!, cases = modelCombinationCases(modelStore.model);
    for (const options of [{ seismicCompanions: { f1: 0.5, f2: 0.7 } }, { maxLoKNm2: 2 }]) {
      for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
      const specs = code.strength({ present: presentSymbols(cases), ...options }).combinations.map((c) => withOrigin(c, code));
      modelStore.batch(() => { addGeneratedCombinations(expandCombinations(specs, cases, { bothSenses: { W: true, E: true } })); });
      settle();
      expect(combinationGaps(), JSON.stringify(options)).toEqual([]);
    }
  });

  it('asks for the ones it has only with an action that may relieve: gravity without the suction, uplift without the live load', () => {
    project('BR', [D, L, W]);
    const code = projectCombinationCode()!, cases = modelCombinationCases(modelStore.model);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    const specs = code.strength({ present: presentSymbols(cases) }).combinations.map((c) => withOrigin(c, code));
    modelStore.batch(() => { addGeneratedCombinations(expandCombinations(specs, cases, { bothSenses: { E: true } })); });
    settle();
    expect(missing()!.sort()).toEqual(['1.0 D + 1.4 W', '1.4 D', '1.4 D + 1.4 L', '1.4 D + 1.4 W']);
    const before = modelStore.combinations.map((c) => JSON.stringify(c));
    expect(useCodeCombinations()).toBeGreaterThan(0);
    expect(modelStore.combinations.slice(0, before.length).map((c) => JSON.stringify(c))).toEqual(before);
    settle();
    expect(combinationGaps()).toEqual([]);
  });

  it('says nothing of a mass, of a case kept only to build others, nor of a load the user left out of combinations of their own', () => {
    project('AR', [D, L]);
    useCodeCombinations();
    added('M');
    const base = added('S');
    modelStore.updateLoadCaseFields(base, { solve: false } as never);
    expect(combinationGaps()).toEqual([]);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addCombination('Propia', [{ caseId: D, factor: 1.4 }]);
    added('W');
    expect(combinationGaps()).toEqual([]);
    expect(useCodeCombinations()).toBe(0);
  });
});

describe('silence is never read as a check', () => {
  it('says so when the project binds no code of actions, or one with no combinations', () => {
    project('AR', [D, L]);
    vi.spyOn(regulationsStore, 'usable').mockReturnValue(false);
    expect(projectCombinationCode()).toBeNull();
    expect(kinds()).toEqual(['noCode']);
    expect(combinationsHold()).toMatch(/No hay combinaciones de .+ con las que comparar/);
    expect(useCodeCombinations()).toBe(0);
  });

  it('says so when the code cannot generate them', () => {
    project('IN', [D, L]);
    vi.spyOn(projectCombinationCode()!, 'strength').mockImplementation(() => { throw new EngineMessageError({ key: 'x' } as never); });
    expect(kinds()).toEqual(['unread']);
    const before = sets();
    expect(useCodeCombinations()).toBe(0);
    expect(sets()).toEqual(before);
  });

  it('says so after a change of code, until the combinations are the new one’s', () => {
    project('AR', [D, L]);
    regulationsStore.requestStack(FAMILY_STACKS.india);
    regulationsStore.applyPending('loadRegulation');
    expect(missing()).toEqual(['1.5 D', '1.5 D + 1.5 L']);
    useCodeCombinations();
    expect(combinationGaps()).toEqual([]);
  });
});

describe('no combination for strength', () => {
  const removeAll = () => { for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id); };

  it('says the design takes every load at factor 1, and writes the code’s when asked', () => {
    project('AR', [D, L]);
    removeAll();
    expect(combinationGaps()).toEqual([{ kind: 'none', code: projectCombinationCode()!.title }]);
    expect(combinationsHold()).toContain('con factor 1');
    expect(useCodeCombinations()).toBe(11);
    expect(combinationGaps()).toEqual([]);
  });

  it('counts neither service nor SRSS combinations as one', () => {
    project('AR', [D, L]);
    removeAll();
    modelStore.addCombination('D + L', [{ caseId: D, factor: 1 }, { caseId: L, factor: 1 }], { code: 'cirsoc101-2025-basis', rule: 'x', purpose: 'service' } as never);
    expect(kinds()).toEqual(['none']);
    const own = modelStore.addCombination('Servicio propia', [{ caseId: D, factor: 1 }]);
    expect(combinationGaps()).toEqual([]);
    modelStore.setResultScopes({ envelopes: [{ id: 1, name: 'SLS', purpose: 'service', comboIds: [own] }] });
    expect(kinds()).toEqual(['none']);
    expect(useCodeCombinations()).toBe(11);
    expect(modelStore.combinations.map((c) => c.name)).toEqual(expect.arrayContaining(['D + L', 'Servicio propia']));
  });

  it('says they are switched off when the active list leaves them out', () => {
    project('AR', [D, L]);
    modelStore.setResultScopes({ active: [] });
    expect(kinds()).toEqual(['off']);
    modelStore.setResultScopes({ active: [1, 2] });
    expect(combinationGaps()).toEqual([]);
  });
});

describe('wind typed by hand', () => {
  it('asks for its level only under combinations that take it as already factored', () => {
    project('AR', [D, L, W]);
    expect(kinds(), 'the starting ones multiply it by 1,6').toEqual(['missing']);
    useCodeCombinations();
    expect(combinationGaps()).toMatchObject([{ kind: 'wind', factor: 1 }]);
    expect(combinationsHold()).toContain('1,0');
    expect(windNote()).toBeNull();
  });

  const TAKES_IT_FACTORED = ['AR', 'US', 'EC', 'BO', 'ID', 'PK'];
  const FACTOR: Record<string, number> = { CL: 1.6, PE: 1.25, CO: 1.6, MX: 1.1, BR: 1.4, ES: 1.5, GB: 1.5, DE: 1.5, IT: 1.5, TR: 1.3, IN: 1.5, VN: 2.1, BD: 1.6 };
  it.each(COUNTRIES)('in %s, with the code’s combinations, holds the design only if they take it at 1,0', (country) => {
    project(country, [D, L, W]);
    useCodeCombinations();
    if (TAKES_IT_FACTORED.includes(country)) {
      expect(combinationGaps()).toMatchObject([{ kind: 'wind', factor: 1 }]);
      return;
    }
    expect(combinationGaps()).toEqual([]);
    expect(combinationsHold()).toBeNull();
    expect(windNote()).toMatchObject({ factor: FACTOR[country] });
    expect(windNoteText(windNote()!)).toContain(FACTOR[country]!.toLocaleString('es'));
    confirmWindByHand();
    expect(windNote()).toBeNull();
  });

  it('a confirmation lasts while the factor and the code do, travels with the project, and is undone', () => {
    project('AR', [D, L, W]);
    useCodeCombinations();
    confirmWindByHand();
    expect(combinationGaps()).toEqual([]);
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot()));
    modelStore.clear();
    modelStore.restore(saved);
    expect(combinationGaps(), 'reopened').toEqual([]);
    historyStore.clear();
    regulationsStore.requestStack(FAMILY_STACKS.us);
    regulationsStore.applyPending('loadRegulation');
    useCodeCombinations();
    expect(kinds(), 'another code').toEqual(['wind']);
    confirmWindByHand();
    expect(combinationGaps()).toEqual([]);
    historyStore.undo();
    expect(kinds(), 'undone').toEqual(['wind']);
  });

  it('does not ask for wind the program worked out, nor under a combination of the user’s', () => {
    project('AR', [D, L]);
    modelStore.addNodalLoad3D(2, 10, 0, 0, 0, 0, 0, W);
    const wind = modelStore.loads.at(-1)!;
    (wind.data as { generatedBy?: string }).generatedBy = 'plan:wind';
    useCodeCombinations();
    expect(kinds()).not.toContain('wind');
    project('AR', [D, W]);
    for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
    modelStore.addCombination('Propia', [{ caseId: D, factor: 1.2 }, { caseId: W, factor: 1.6 }]);
    expect(combinationGaps()).toEqual([]);
  });
});

describe('a project already saved', () => {
  it('opens with the combinations it was saved with, and says what they are short of', () => {
    project('IN', [D, L, W]);
    const saved = JSON.parse(JSON.stringify(modelStore.snapshot()));
    modelStore.clear();
    modelStore.restore(saved);
    expect(modelStore.combinations.map((c) => c.name)).toEqual(defaultCombinations().map((c) => c.name));
    expect(JSON.parse(JSON.stringify(modelStore.snapshot().combinations))).toEqual(saved.combinations);
    expect(kinds()).toEqual(['missing']);
  });

  it('undoing a change of code brings back the other code’s loads and combinations, and the notice says so', () => {
    project('AR', [D, L]);
    useCodeCombinations();
    regulationsStore.requestStack(FAMILY_STACKS.india);
    regulationsStore.applyPending('loadRegulation');
    useCodeCombinations();
    expect(combinationGaps()).toEqual([]);
    historyStore.undo();
    expect(modelStore.combinations.every((c) => c.origin?.code === 'cirsoc101-2025-basis')).toBe(true);
    expect(projectCombinationCode()!.adapterId).toBe('is456-basis');
    expect(kinds()).toEqual(['missing']);
  });

  it('undo gives back what the button replaced, and the notice with it', () => {
    project('AR', [D, L, W]);
    const before = sets();
    useCodeCombinations();
    historyStore.undo();
    expect(sets()).toEqual(before);
    expect(kinds()).toContain('missing');
  });
});

describe('Eurocode combinations written before the project named its national annex', () => {
  const annex = () => (combinationGaps().find((g) => g.kind === 'missing') as Extract<CombinationGap, { kind: 'missing' }> | undefined)?.annex;
  const reduced = () => modelStore.combinations.filter((c) => c.factors.some((f) => f.caseId === D && Math.abs(f.factor - 1.1475) < 1e-9));
  /** What the generator wrote for every country until 30 December 2026: 6.10a and 6.10b with ξ = 0.85, kept from a project saved then. */
  function saved(loaded: readonly number[] = [D, L]): void {
    project('PL', loaded);
    useCodeCombinations();
    const { settings: _, ...basis } = regulationsStore.roles.basis;
    modelStore.model.regulations = { ...modelStore.model.regulations!, roles: { ...regulationsStore.roles, basis: { ...basis, settings: {} } } };
    expect(reduced().length).toBeGreaterThan(0);
  }

  it('naming no country, it holds the design and asks for 6.10, which one step adds beside the ones there', () => {
    saved();
    const before = sets();
    expect([kinds(), missing(), annex()]).toEqual([['missing'], ['1.35 D + 1.5 L'], null]);
    expect(combinationsHold()).toContain('6.10');
    expect(heldStatus('ok')).toBe('held');
    expect(useCodeCombinations(), 'with the wind of its cases too, not loaded yet').toBe(4);
    expect(sets()).toEqual([...before, `${D}:1.35 ${L}:1.5`, `${D}:1.35 ${L}:1.5 ${W}:0.9`, `${D}:1.35 ${W}:1.5`, `${D}:1.35 ${W}:1.5 ${L}:1.05`]);
    expect(modelStore.combinations.slice(-4).map((c) => [c.origin!.code, c.origin!.rule])).toEqual(['L-1', 'L-2', 'W-1', 'W-2'].map((x) => ['en1990', `6.10-${x}`]));
    expect(combinationGaps()).toEqual([]);
  });

  it('says nothing once the project names a country that combines so, and asks what another one takes', () => {
    saved();
    stateBasis({ annex: 'PL' });
    expect(combinationGaps()).toEqual([]);
    stateBasis({ annex: 'SE' });
    expect([missing(), annex()]).toEqual([['1.202 D + 1.5 L'], 'SE']);
    stateBasis({ annex: 'DE' });
    expect([missing(), annex()]).toEqual([['1.35 D + 1.5 L'], 'DE']);
    expect(combinationsHold()).toContain('Alemania');
    stateBasis({ annex: 'PT' });
    expect([missing(), annex()]).toEqual([['1.35 D + 1.5 L'], 'PT']);
    expect(modelStore.combinations.length).toBeGreaterThan(0);
  });

  it('keeps the ψ and the wind case each one was written with', () => {
    saved([D, L, W]);
    const asked = missing()!;
    expect(asked).toContain('1.35 D + 1.5 W + 1.05 L');
    expect(useCodeCombinations()).toBe(asked.length);
    expect(combinationGaps()).toEqual([]);
  });

  it('asks for the relieving 0.9 of the Dutch annex', () => {
    saved([D, W]);
    stateBasis({ annex: 'NL' });
    expect(missing()).toContain('0.9 D + 1.5 W');
  });

  it.each(['DE', null])('takes the relieving 0.9 of the Dutch annex back to 1 when the project is of %s', (country) => {
    project('NL', [D, L, W]);
    useCodeCombinations();
    modelStore.model.analysis = { ...modelStore.analysis, perCombination: 'pdelta' } as typeof modelStore.analysis;
    expect(sets()).toContain(`${D}:0.9 ${W}:1.5`);
    expect(combinationGaps()).toEqual([]);
    stateBasis({ annex: country ?? undefined });
    expect(missing()).toEqual(expect.arrayContaining(['1.0 D + 1.5 W', '1.35 D + 1.5 W + 1.05 L']));
    useCodeCombinations();
    expect(sets()).toEqual(expect.arrayContaining([`${D}:1 ${W}:1.5`, `${D}:0.9 ${W}:1.5`]));
    expect(combinationGaps()).toEqual([]);
  });

  it('writes each one once where the whole set of the code is asked too', () => {
    saved();
    const first = modelStore.combinations[0]!;
    modelStore.model.combinations = [...modelStore.combinations, { ...first, id: 900, name: '1.2 D + 1.6 L', factors: [{ caseId: D, factor: 1.2 }, { caseId: L, factor: 1.6 }], origin: { ...first.origin!, code: 'asce7-22' } }];
    expect(replaceable(projectCombinationCode()!)).toEqual(new Set([900]));
    useCodeCombinations();
    const written = sets();
    expect(written).toContain(`${D}:1.35 ${L}:1.5`);
    expect(new Set(written).size).toBe(written.length);
  });

  it('still asks for one only renamed, whose factors are the code\'s, and keeps the name given to it', () => {
    saved();
    for (const c of reduced()) modelStore.updateCombination(c.id, { name: 'La mía' });
    expect(missing()).toEqual(['La mía · 6.10-L-1']);
    useCodeCombinations();
    expect(modelStore.combinations.map((c) => c.name)).toEqual(expect.arrayContaining(['La mía', 'La mía · 6.10-L-1']));
  });

  it.each([7, undefined, null])('a file whose combinations state %s for their rule opens and is asked the same', (rule) => {
    saved();
    modelStore.model.combinations = modelStore.combinations.map((c) => ({ ...c, origin: { ...c.origin!, rule } })) as never;
    expect(missing()).toEqual(['1.35 D + 1.5 L']);
    expect(() => modelFeatures(modelStore.snapshot() as never)).not.toThrow();
  });

  it('leaves the ones the user edited, and a project under P-Delta is asked one by one', () => {
    saved();
    for (const c of reduced()) modelStore.updateCombination(c.id, { factors: c.factors.map((f) => ({ ...f, factor: f.factor * 1.01 })) });
    expect(combinationGaps()).toEqual([]);
    saved();
    modelStore.model.analysis = { ...modelStore.analysis, perCombination: 'pdelta' } as typeof modelStore.analysis;
    expect(missing()).toContain('1.35 D + 1.5 L');
    useCodeCombinations();
    expect(combinationGaps()).toEqual([]);
  });

  it.each(['DE', 'ES', 'IT', 'FR', 'PL', 'NL', 'SE', 'DK', 'PT'])('a new project in %s has all its annex asks from the start', (country) => {
    project(country, [D, L, W]);
    useCodeCombinations();
    expect(regulationsStore.roles.basis.settings).toEqual({ codeInput: { annex: country } });
    expect(combinationGaps()).toEqual([]);
  });
});

describe('read once for the same project', () => {
  const reads = () => vi.spyOn(projectCombinationCode()!, 'strength');

  it('compares once however many ask', () => {
    project('IN', [D, L]);
    const strength = reads();
    combinationGaps();
    const once = strength.mock.calls.length;
    expect(once).toBeGreaterThan(0);
    for (let i = 0; i < 50; i++) { combinationGaps(); combinationsHold(); heldStatus('ok'); heldWords((key) => key); }
    expect(strength).toHaveBeenCalledTimes(once);
  });

  it('never answers from before an edit, alone or halfway through a batch', () => {
    project('IN', [D, L]);
    expect(missing()).toEqual(['1.5 D', '1.5 D + 1.5 L']);
    modelStore.updateCombination(modelStore.combinations[1]!.id, { factors: [{ caseId: D, factor: 1.5 }] });
    expect(missing()).toEqual(['1.5 D + 1.5 L']);
    const first = modelStore.combinations[0]!.id, asked = [{ caseId: D, factor: 1.5 }, { caseId: L, factor: 1.5 }];
    const was = modelStore.combinations[0]!.factors.map((f) => ({ ...f }));
    modelStore.updateCombination(first, { factors: asked });
    expect(combinationGaps(), 'the factors').toEqual([]);
    modelStore.batch(() => {
      modelStore.updateCombination(first, { factors: was });
      expect(kinds(), 'in a batch').toEqual(['missing']);
      modelStore.updateCombination(first, { factors: asked });
      expect(combinationGaps(), 'and back').toEqual([]);
      load(2, [W]);
      expect(kinds(), 'a load').toEqual(['missing']);
    });
    expect(kinds()).toEqual(['missing']);
    modelStore.bulkMutate(() => { load(2, [E]); combinationGaps(); modelStore.removeLoadCase(W); });
    expect(missing()!.join(), 'a case out').not.toContain('W');
    expect(missing()!.join()).toContain('E');
    modelStore.updateLoadCaseType(E, 'L');
    expect(missing()?.join() ?? '', 'the kind of a case').not.toContain('E');
  });

  it('asks again after the engine failed, and not after the code refused', () => {
    project('IN', [D, L]);
    const strength = reads().mockImplementation(() => { throw new EngineMessageError({ key: 'x' } as never); });
    combinationGaps(); combinationGaps();
    expect(strength).toHaveBeenCalledTimes(1);
    project('IN', [D, L]);
    strength.mockReset().mockImplementation(() => { throw new EngineUnavailableError('the combinations'); });
    expect(kinds()).toEqual(['unread']);
    strength.mockRestore();
    expect(kinds()).toEqual(['missing']);
  });
});

describe('what a sheet, a file or a report says meanwhile', () => {
  const tr = (key: string) => key;

  it('replaces every word that says an element verifies, and keeps the ones that say it fails', () => {
    project('IN', [D, L]);
    const say = heldWords(tr);
    for (const key of ['rcSheets.status.ok', 'rcSheets.status.warn', 'steelSheet.verdict.ok', 'steelSheet.verdict.provisional', 'mat.state.ok', 'mat.state.near']) expect(say(key)).toBe('rcSheets.status.held');
    expect(say('rcSheets.status.fail')).toBe('rcSheets.status.fail');
    expect(say('rcSheets.testingNotice')).toBe(`rcSheets.testingNotice. ${combinationsHold()}`);
    expect(['ok', 'warn', 'fail', 'notDesigned'].map(heldStatus)).toEqual(['held', 'held', 'fail', 'notDesigned']);
    expect(heldSheets([{ name: 'x', rows: [['Barra'], ['V1']] } as never])[0]!.rows).toEqual([['Barra', combinationsHold()], ['V1']]);
    expect(heldCsv('a,b').split('\n')).toEqual([`"${combinationsHold()!.replaceAll('"', '""')}"`, 'a,b']);
  });

  it('changes nothing where nothing is held', () => {
    project('AR', [D, L]);
    expect(heldWords(tr)).toBe(tr);
    expect(heldStatus('ok')).toBe('ok');
    expect(heldCsv('a,b')).toBe('a,b');
  });
});
