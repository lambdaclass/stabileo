/** Every method of the explained step by step, in any plane axes: the same numbers, each letter the user's, and gravity still down. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { axesStore } from '../axes.svelte';
import { makeFrame, planeSigns, type AxesChoice } from '../frame';
import { planeInputIn } from '../plane-input';
import { stepDocIn, stepTextIn } from '../step-doc-frame';
import { modelStore } from '../../store/model.svelte';
import { initSolver } from '../../engine/wasm-solver';
import { planeModel } from '../../engine/steps/plane-model';
import { solveReference } from '../../engine/steps/reference';
import type { ExplainedMethod, MethodContext } from '../../engine/steps/registry';
import type { Block, StepDoc } from '../../engine/steps/doc';
import { isTxt } from '../../engine/steps/doc';
import { isStepSentence, readsInProjectAxes } from '../../i18n/text-axes';
import { tp } from '../../i18n';

const mods = import.meta.glob<{ methods?: ExplainedMethod[] }>('../../engine/steps/methods/*.ts', { eager: true });
const METHODS = Object.values(mods).flatMap((m) => m.methods ?? []).filter((m) => m.build);
const CANONICAL: AxesChoice = { up: '+Z', right: '+X', hand: 'right' };
const Y_UP: AxesChoice = { up: '+Y', right: '+X', hand: 'right' };
const Z_ACROSS: AxesChoice = { up: '+Y', right: '+Z', hand: 'right' };
const Y_ACROSS: AxesChoice = { up: '+Z', right: '+Y', hand: 'right' };
const X_UP: AxesChoice = { up: '+X', right: '+Z', hand: 'left' };
const DOWN: AxesChoice = { up: '-Y', right: '+X', hand: 'right' };
const LEFT: AxesChoice = { up: '+Z', right: '-X', hand: 'right' };
const BOTH: AxesChoice = { up: '-Y', right: '-Z', hand: 'left' };

/** The sentences that speak of a member's own axes. */
const LOCAL = /^(course\.influence\.doc\.sign\.[MVN]|course\.plastic\.doc\.signs)$/;

beforeAll(async () => { await initSolver(); });
afterEach(() => axesStore.reset());

async function build(m: ExplainedMethod, choice: AxesChoice, selection: MethodContext['selection'], options: Record<string, boolean> = {}): Promise<StepDoc | null> {
  axesStore.reset();
  modelStore.clear();
  await modelStore.loadExample(m.example as never);
  axesStore.choice = choice;
  const f = makeFrame(choice), { sx, sz } = planeSigns(f);
  const input = planeInputIn(modelStore.buildSolverInput(false)!, f);
  const ctx: MethodContext = { input, pm: planeModel(input), ref: solveReference(input), selection, options, params: {}, signs: { x: sx, z: sz }, model: modelStore.model as never };
  return m.applies(ctx).ok ? stepDocIn(m.build!(ctx), f) : null;
}

/** Every text of a document as it is read, with the key of the sentences. */
function said(doc: StepDoc): Array<{ key: string; text: string }> {
  const out: Array<{ key: string; text: string }> = [];
  const walk = (x: unknown, field: string): void => {
    if (typeof x === 'string') { if (field !== 'kind' && field !== 'color' && field !== 'method' && field !== 'type') out.push({ key: '', text: x }); return; }
    if (isTxt(x)) { out.push({ key: x.key, text: tp(x.key, x.params) }); return; }
    if (Array.isArray(x)) x.forEach((v) => walk(v, field));
    else if (x && typeof x === 'object') for (const [k, v] of Object.entries(x)) walk(v, k);
  };
  walk(doc, '');
  return out;
}
const compares = (doc: StepDoc) => {
  const rows: Array<{ label: string; method: number; matrix: number }> = [];
  const walk = (b: Block): void => { if (b.kind === 'compare') rows.push(...b.rows); if (b.kind === 'sub') b.blocks.forEach(walk); };
  doc.steps.forEach((s) => s.blocks.forEach(walk));
  return rows;
};
const lettered = (letter: string) => {
  const l = letter.toLowerCase(), L = letter.toUpperCase();
  return new RegExp(`_\\{?(?:\\\\mathrm\\{[^{}]*\\}|ef,)?[${l}${L}](?![A-Za-z])|(?<!\\p{L})${L}(?!\\p{L})|(?<!\\p{L})[RFu]${l}(?!\\p{L})|[+−-]${l}(?![\\p{L}'′])`, 'u');
};

/** A horizontal component. The unknowns X_j, an amplitude X and a member's own x are not axes. */
const ACROSS = /(?<![A-Za-z])(?:[RuFP]|\\Delta u|\\Gamma)(?:\^\{[^{}]*\})?_\{?(?:\\mathrm\{[^{}]*\})?[xX](?![A-Za-z])|x_\{\\mathrm/;

const NONE = { members: [], nodes: [] };
const cases: Array<[string, ExplainedMethod, () => MethodContext['selection']]> = METHODS.flatMap((m) => [
  [m.id, m, () => NONE] as [string, ExplainedMethod, () => MethodContext['selection']],
  ...(m.id === 'influenceLine' ? [[`${m.id} of a reaction`, m, () => ({ members: [], nodes: [modelStore.supports.values().next().value!.nodeId] })] as [string, ExplainedMethod, () => MethodContext['selection']]] : []),
]);

async function built(m: ExplainedMethod, c: AxesChoice, sel: () => MethodContext['selection']) {
  modelStore.clear();
  await modelStore.loadExample(m.example as never);
  return build(m, c, sel());
}

describe('the explained methods in any plane axes', () => {
  it('covers the catalog', () => expect(METHODS.length).toBeGreaterThan(15));

  it.each(cases)('%s names no axis the user does not have there', async (_id, m, sel) => {
    const plain = await built(m, CANONICAL, sel);
    expect(plain, `${m.id} does not apply to its own example`).not.toBeNull();
    const z = said((await built(m, Y_UP, sel))!).filter((s) => !LOCAL.test(s.key) && lettered('z').test(s.text));
    expect(z.map((s) => `${s.key} ${s.text}`)).toEqual([]);
    for (const c of [Z_ACROSS, Y_ACROSS]) {
      const x = said((await built(m, c, sel))!).filter((s) => (isStepSentence(s.key) ? lettered('x') : ACROSS).test(s.text));
      expect(x.map((s) => `${s.key} ${s.text}`), JSON.stringify(c)).toEqual([]);
    }
  }, 60_000);

  it.each(cases)('%s reads as the plain document with its letters changed', async (_id, m, sel) => {
    const digits = (d: StepDoc) => said(d).map((s) => s.text.replace(/[A-Za-z]/g, (l) => ('xyz'.includes(l.toLowerCase()) ? '·' : l)));
    const plain = digits((await built(m, CANONICAL, sel))!);
    for (const c of [Y_UP, Z_ACROSS, Y_ACROSS, X_UP]) expect(digits((await built(m, c, sel))!)).toEqual(plain);
  }, 60_000);

  it.each(cases)('%s agrees with the matrix solve with an axis reversed', async (_id, m, sel) => {
    for (const c of [DOWN, LEFT, BOTH]) {
      const rows = compares((await built(m, c, sel))!), top = Math.max(1e-9, ...rows.map((r) => Math.abs(r.matrix)));
      for (const r of rows) expect(Math.abs(r.method - r.matrix) / top, `${JSON.stringify(c)} ${r.label}`).toBeLessThan(0.02);
    }
  }, 60_000);

  it('the unit load of an influence line falls whichever way the vertical axis points', async () => {
    const line = METHODS.find((m) => m.id === 'influenceLine')!;
    const peak = async (c: AxesChoice, sel: () => MethodContext['selection']) => compares((await built(line, c, sel))!).map((r) => [Math.round(r.method * 1e6) / 1e6 + 0, Math.round(r.matrix * 1e6) / 1e6 + 0]);
    const support = () => ({ members: [], nodes: [modelStore.supports.values().next().value!.nodeId] });
    const moment = await peak(CANONICAL, () => NONE), reaction = await peak(CANONICAL, support);
    expect(moment.some(([v]) => v! > 0)).toBe(true);
    expect(await peak(Y_UP, () => NONE)).toEqual(moment);
    const flipped = await peak(DOWN, support);
    expect(flipped.flat().map(Math.abs).sort()).toEqual(reaction.flat().map(Math.abs).sort());
    expect(Math.max(...reaction.flat())).toBeGreaterThan(-Math.min(...reaction.flat()));
    expect(-Math.min(...flipped.flat())).toBeGreaterThan(Math.max(...flipped.flat()));
  }, 60_000);

  it('converts a sentence once, by its key, and leaves the joints their names', () => {
    const f = makeFrame({ up: '+X', right: '+Z', hand: 'left' });
    expect(stepTextIn(f, 'R_x toward +x, R_z up: ΣFx = 0, a force (F_X, F_Z) at (x, z), (x − x₀)·F_Z − (z − z_O)·F_X'))
      .toBe('R_z toward +z, R_x up: ΣFz = 0, a force (F_Z, F_X) at (z, x), (z − z₀)·F_X − (x − x_O)·F_Z');
    expect(stepTextIn(f, 'Obciążenie z góry, A(z) csomópont, local −y, Fx′')).toBe('Obciążenie z góry, A(z) csomópont, local −y, Fx′'.replace('Fx', 'Fz'));
    axesStore.choice = { up: '+X', right: '+Z', hand: 'left' };
    expect(tp('steps.deformation.dir.x', { n: 'X' })).toContain(' X ');
    expect(readsInProjectAxes('steps.deformation.dir.x')).toBe(false);
  });
});
