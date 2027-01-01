/** A name Stabileo gives a load says the axis chosen, whatever way the project came in, and one the user typed stays. */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { modelStore, uiStore } from '../../store';
import type { Load, LoadCase } from '../../store/model.svelte';
import { adoptStoredProject } from '../../store/file';
import { generateShareURL, loadFromURLHash } from '../../utils/url-sharing';
import { applyTemplate, templateFromProject } from '../../store/office-templates';
import { addCompositeCases } from '../../store/generated-combinations';
import { projectSetup } from '../../store/project-setup.svelte';
import { START_KEY } from '../../store/project-start';
import { stageRecipe } from '../../pro/library/install';
import { RECIPE_IDS } from '../../pro/library/recipes';
import { PRO_EXAMPLES } from '../../data/pro-examples';
import { initSolver } from '../../engine/wasm-solver';
import { SOURCES } from './helpers/texts';
import { axesStore } from '../axes.svelte';
import { allChoices, makeFrame, userAxisAlong, type AxesChoice } from '../frame';
import { caseNameIn, caseNameShown, combinationNameIn, combinationNameShown, draftCases, markGeneratedCases } from '../case-names';

const Y_UP: AxesChoice = { up: '+Y', right: '+Z', hand: 'right' };
/** The model's −X, worked out from the choice and not by the app: with Y up and Z to the right, X runs along Z. */
const inYUp = (name: string) => name.replace(/[XY]/g, (l) => ({ X: 'Z', Y: 'X' })[l]!);

const kept = new Map<string, string>();
beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  kept.clear();
  vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => { kept.set(k, v); }, removeItem: (k: string) => { kept.delete(k); } });
  uiStore.analysisMode = 'pro';
  axesStore.reset();
  modelStore.clear({ newProject: true });
});
afterEach(() => { axesStore.reset(); modelStore.clear(); vi.unstubAllGlobals(); });

function sideways(caseId: number): [number, number] {
  let x = 0, y = 0;
  for (const l of modelStore.loads as Load[]) {
    if ((l.data as { caseId?: number }).caseId !== caseId) continue;
    if (l.type === 'nodal3d') { x += l.data.fx; y += l.data.fy; }
    if (l.type === 'distributed3d') {
      const e = modelStore.elements.get(l.data.elementId)!, a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
      const half = Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) / 2;
      expect(l.data.frame).toBe('global');
      x += (l.data.qXI! + l.data.qXJ!) * half; y += (l.data.qYI + l.data.qYJ) * half;
    }
  }
  return [x, y];
}

describe('the library of structures', () => {
  it('names each wind by the axis it pushes along, in all the axes', () => {
    let named = 0;
    for (const id of RECIPE_IDS) {
      stageRecipe(id, true)();
      for (const c of modelStore.model.loadCases) {
        const axis = /(?<=^\S+ )[XY](?= |$)/.exec(c.name)?.[0];
        if (!axis) { expect(c.axisNamed, `${id}: ${c.name}`).toBeUndefined(); continue; }
        named++;
        const [x, y] = sideways(c.id), pushed = axis === 'X' ? x : y, across = axis === 'X' ? y : x;
        expect(Math.abs(across), `${id}: ${c.name}`).toBeLessThanOrEqual(Math.abs(pushed));
        // The suction on the windward quarter of a low vault is the larger one: it draws the roof upwind.
        if (!id.includes('vault')) expect(pushed, `${id}: ${c.name}`).toBeGreaterThanOrEqual(0);
        for (const choice of allChoices()) {
          const f = makeFrame(choice), a = userAxisAlong(f, axis === 'X' ? 0 : 1);
          expect(caseNameIn(f, c).split(' ')[1]).toBe(`${a.sign < 0 ? '−' : ''}${a.name}`);
        }
      }
    }
    expect(named).toBeGreaterThan(10);
  });
});

describe('a project saved before its axes could be chosen', () => {
  const GENERATED = 'Wind +X, case 1', TYPED = 'Crane by axis X';
  function earlier() {
    const wind = modelStore.addLoadCase(GENERATED, 'W'), typed = modelStore.addLoadCase(TYPED, 'L');
    const crane = modelStore.addLoadCase('Crane on the frame at y = 6 m', 'L', { alternatives: 'crane' });
    const n = modelStore.addNode(0, 0, 3);
    modelStore.addNodalLoad3D(n, 1, 0, 0, 0, 0, 0, wind);
    (modelStore.loads.at(-1)!.data as { generatedBy?: string }).generatedBy = 'loadPlan';
    for (const c of modelStore.model.loadCases) expect(c.axisNamed).toBeUndefined();
    mine = [wind, typed, crane];
  }
  let mine: number[] = [];
  const names = () => mine.map((id) => caseNameShown(modelStore.model.loadCases.find((c) => c.id === id)!));
  const READ = [inYUp(GENERATED), TYPED, 'Crane on the frame at x = 6 m'];
  const preferYUp = () => kept.set(START_KEY, JSON.stringify({ units: { system: 'SI' }, axes: Y_UP }));

  it('as a file reads right in the axes the person starts with', () => {
    earlier();
    const snapshot = modelStore.snapshot();
    preferYUp();
    adoptStoredProject(snapshot, 'old', 'pro');
    expect(axesStore.choice).toEqual(Y_UP);
    expect(names()).toEqual(READ);
  });

  it('as a file that states its units and no axes stays in the default ones, and is marked with the first change', () => {
    earlier();
    const snapshot = modelStore.snapshot();
    preferYUp();
    adoptStoredProject(snapshot, 'old', 'pro', { units: { system: 'SI' } });
    expect(axesStore.frame.identity).toBe(true);
    expect(names()).toEqual([GENERATED, TYPED, 'Crane on the frame at y = 6 m']);
    markGeneratedCases();
    axesStore.choice = Y_UP;
    expect(names()).toEqual(READ);
  });

  it('as a file in other axes, a name typed in them is not taken for the app\'s', () => {
    earlier();
    adoptStoredProject(modelStore.snapshot(), 'typed in these axes', 'pro', { units: { system: 'SI' }, axes: Y_UP });
    markGeneratedCases();
    expect(names()).toEqual([GENERATED, TYPED, 'Crane on the frame at y = 6 m']);
  });

  it.each(['pro', '3d'] as const)('as a link of %s, which carries the marks and the axes', (mode) => {
    uiStore.analysisMode = mode;
    earlier();
    markGeneratedCases();
    axesStore.choice = Y_UP;
    vi.stubGlobal('location', { hash: '', origin: 'https://stabileo.com', pathname: '/demo' });
    vi.stubGlobal('history', { replaceState: () => {} });
    vi.stubGlobal('window', { dispatchEvent: () => true });
    const link = generateShareURL()!.url;
    vi.stubGlobal('location', { hash: link.slice(link.indexOf('#')), origin: 'https://stabileo.com', pathname: '/demo' });
    axesStore.reset();
    modelStore.clear({ newProject: true });
    expect(loadFromURLHash()).toBe('data');
    expect(axesStore.choice).toEqual(Y_UP);
    expect(names()).toEqual(READ);
  });
});

describe('an office template', () => {
  it('brings its marks, and the axes it starts with name what the project already had', () => {
    modelStore.addLoadCase('Wind +Y', 'W', { axisNamed: true });
    modelStore.addLoadCase('Bay X', 'L');
    const template = { ...templateFromProject('office'), start: { axes: Y_UP } };
    modelStore.clear({ newProject: true });
    const notional = modelStore.addLoadCase('Notional +X', 'N');
    modelStore.updateLoadCaseFields(notional, { notional: { sourceCaseId: 1, ratio: 0.002, dir: '+X' } });
    applyTemplate(template);
    expect(projectSetup.axes).toEqual(Y_UP);
    const shown = modelStore.model.loadCases.map(caseNameShown);
    expect(shown).toEqual(expect.arrayContaining(['Wind +X', 'Bay X', 'Notional +Z']));
  });
});

describe('a draft of the assistant', () => {
  const row = (id: number, name: string, more: Partial<LoadCase> = {}) => ({ id, name, type: 'W', ...more }) as LoadCase;
  it('names its cases in the model\'s axes; what it did not rename stays as it was', () => {
    const before = { loadCases: [row(1, 'Wind +X', { axisNamed: true }), row(2, 'Crane axis X'), row(3, 'Bay Y')] };
    const draft = { loadCases: [row(1, 'Wind +X', { axisNamed: true }), row(2, 'Crane axis X'), row(3, 'Wind −Y'), row(4, 'Quake X'), row(5, 'Dead', { axisNamed: true })] };
    expect(draftCases(draft, before).loadCases.map((c) => !!c.axisNamed)).toEqual([true, false, true, true, false]);
    expect(draftCases(draft, null).loadCases.map((c) => !!c.axisNamed)).toEqual([true, true, true, true, false]);
    expect(draftCases({ nodes: [] } as { loadCases?: LoadCase[] }, before)).toEqual({ nodes: [] });
  });
});

describe('a combination', () => {
  it('keeps its number and its wording, and only its axes change', () => {
    const d = modelStore.addLoadCase('Dead', 'D'), w = modelStore.addLoadCase('Wind +X', 'W', { axisNamed: true }), v = modelStore.addLoadCase('Wind −Y', 'W', { axisNamed: true });
    modelStore.addLoadCase('Wind +X, case 2', 'W', { axisNamed: true });
    const typed = modelStore.addLoadCase('Bay X', 'L');
    const of = (name: string, ids: number[], more = {}) => ({ name, origin: { purpose: 'strength' }, factors: ids.map((caseId) => ({ caseId, factor: 1 })), ...more });
    axesStore.choice = Y_UP;
    expect(combinationNameShown(of('U12: 1.2 D + 1.0 W (Wind +X)', [d, w]))).toBe('U12: 1.2 D + 1.0 W (Wind +Z)');
    expect(combinationNameShown(of('U3: Wind +X & Wind −Y, Bay X', [w, v, typed]))).toBe('U3: Wind +Z & Wind −X, Bay X');
    expect(combinationNameShown(of('6.10a: 1.35 G', [d]))).toBe('6.10a: 1.35 G');
    expect(combinationNameShown(of('U1: Wind +X', [w], { nameTyped: true }))).toBe('U1: Wind +X');
    expect(combinationNameShown(of('1.0 W (Wind north X)', [d, w]))).toBe('1.0 D (Dead) + 1.0 W (Wind +Z)');
  });

  it('solved as a case goes by the names of its parts', () => {
    const w = modelStore.addLoadCase('Wind +X', 'W', { axisNamed: true }), typed = modelStore.addLoadCase('Bay X', 'L');
    const [id] = addCompositeCases([{ name: '1.6 Bay X + 1.0 Wind +X', factors: [{ caseId: w, factor: 1 }, { caseId: typed, factor: 1.6 }], origin: { purpose: 'strength' } } as never], () => 'U1: ');
    const made = modelStore.model.loadCases.find((c) => c.id === id)!, combo = modelStore.model.combinations.at(-1)!;
    axesStore.choice = Y_UP;
    expect(caseNameShown(made)).toBe('U1: 1.6 Bay X + 1.0 Wind +Z');
    expect(combinationNameShown(combo)).toBe('U1: 1.6 Bay X + 1.0 Wind +Z');
  });

  it('is told from the others in all the axes, and turns back into the one kept', async () => {
    await PRO_EXAMPLES.find((e) => e.id === 'pro-rc-house')!.load();
    const { loadCases, combinations } = modelStore.model, back = (f: ReturnType<typeof makeFrame>) => (_: string, sign: string, l: string) => {
      const k = [0, 1, 2].find((i) => userAxisAlong(f, i).name === l)!;
      return `${(sign === '+') === (userAxisAlong(f, k).sign > 0) ? '+' : '−'}${'XYZ'[k]}`;
    };
    expect(combinations.length).toBeGreaterThan(50);
    const distinct = new Set(combinations.map((c) => c.name)).size;
    for (const choice of allChoices()) {
      const f = makeFrame(choice), shown = combinations.map((c) => combinationNameIn(f, c, loadCases));
      expect(new Set(shown).size).toBe(distinct);
      expect(shown.map((n) => n.replace(/([+−])([XYZ])(?!\p{L})/gu, back(f)))).toEqual(combinations.map((c) => c.name));
    }
  });
});

describe('no component prints a kept name', () => {
  it('of a case or a combination it lists, nor hands them on to be named', () => {
    const LIST = /\{#each\s+([^}]*?(?:[lL]oadCases|[cC]ombinations|\bcases|\bcombos)\b[^}]*?)\s+as\s+(\w+)/g;
    const raw: string[] = [];
    for (const [file, src] of SOURCES) {
      if (!file.endsWith('.svelte') || /research|admin|\/edu\//.test(file)) continue;
      for (const m of src.matchAll(LIST)) {
        if (/named(Cases|Combinations)\(/.test(m[1]!)) continue;
        const rest = src.slice(m.index!), end = rest.search(/\{\/each\}(?![\s\S]*?\{\/each\}[\s\S]{0,40}$)/), body = rest.slice(0, end < 0 ? undefined : end);
        if (new RegExp(`(?:[>}]|\\s)\\{${m[2]}\\??\\.name\\b`).test(body)) raw.push(`${file}: ${m[0]}`);
      }
      for (const call of src.matchAll(/\b(?:combinationDefinition|resolveMassFactors)\([^\n]*/g)) if (!call[0].includes('namedCases(')) raw.push(`${file}: ${call[0]}`);
    }
    expect(raw).toEqual([]);
  });
});
