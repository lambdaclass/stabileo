/**
 * The fixed-end action table and the beam reading against the engine: on a
 * beam fixed at both ends the end moments ARE the fixed-end moments, whichever
 * way the beam was drawn, for every kind of load.
 */
import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { modelStore } from '../../../store/model.svelte';
import * as wasm from '../../wasm-solver';
import { planeModel } from '../plane-model';
import { methods as frameMethods } from '../methods/frames';
import { methods as displacementMethods } from '../methods/displacement';
import { methods as continuousMethods } from '../methods/continuous';
import { methods as trussMethods, internals } from '../methods/trusses';
import { render } from 'svelte/server';
import { solveDetailed } from '../../solver-detailed';
import Step5LoadVector from '../../../../components/dsm/Step5LoadVector.svelte';
import { setLocale } from '../../../i18n/store.svelte';
import { fixedEnd } from '../fem';
import { beamLine } from '../beam-line';
import { solveReference } from '../reference';
import { num } from '../format';
import katex from 'katex';

beforeAll(async () => { await new Promise((r) => setTimeout(r, 0)); expect(wasm.isSolverReady()).toBe(true); });
beforeEach(() => { modelStore.clear(); });

function fixedFixed(reverse: boolean, load: (e: number) => void) {
  const a = modelStore.addNode(0, 0), b = modelStore.addNode(6, 0);
  const e = reverse ? modelStore.addElement(b, a) : modelStore.addElement(a, b);
  modelStore.addSupport(a, 'fixed'); modelStore.addSupport(b, 'fixed');
  load(e);
  const input = modelStore.buildSolverInput(false)!;
  const pm = planeModel(input);
  const m = pm.members.get(e)!;
  const fe = fixedEnd(m, pm.memberLoads, { i: 'I', j: 'J' });
  const ref = solveReference(input)!;
  return { fe, ref: { ...ref.endMoments.get(e)!, ...ref.endShears.get(e)! } };
}

const cases: Array<[string, (e: number) => void]> = [
  ['uniform', (e) => modelStore.addDistributedLoad(e, -10, -10)],
  ['triangular', (e) => modelStore.addDistributedLoad(e, 0, -12)],
  ['trapezoid', (e) => modelStore.addDistributedLoad(e, -4, -10)],
  ['partial', (e) => modelStore.addDistributedLoad(e, -8, -8, undefined, undefined, undefined, 1, 4)],
  ['point', (e) => modelStore.addPointLoadOnElement(e, 2, -15)],
  ['couple', (e) => modelStore.addPointLoadOnElement(e, 2, 0, { my: 20 })],
];

describe('fixed-end actions against the engine', () => {
  for (const [name, load] of cases) {
    for (const reverse of [false, true]) {
      it(`${name}${reverse ? ', drawn right to left' : ''}`, () => {
        const { fe, ref } = fixedFixed(reverse, load);
        expect(fe.Mi).toBeCloseTo(ref.Mi, 6);
        expect(fe.Mj).toBeCloseTo(ref.Mj, 6);
        expect(fe.Vi).toBeCloseTo(ref.Vi, 6);
        expect(fe.Vj).toBeCloseTo(ref.Vj, 6);
      });
    }
  }

  it('writes every formula and substitution as valid KaTeX, digits never glued to a number', () => {
    for (const [, load] of cases) {
      modelStore.clear();
      const { fe } = fixedFixed(false, load);
      for (const tm of fe.terms) {
        for (const tex of [tm.formula.M, tm.formula.V, tm.subst.M, tm.subst.V]) {
          expect(() => katex.renderToString(tex, { throwOnError: true })).not.toThrow();
        }
      }
    }
  });

  it('keeps a coefficient apart from the value it multiplies', () => {
    modelStore.clear();
    const tri = fixedFixed(false, (e) => modelStore.addDistributedLoad(e, 0, -12)).fe.terms[0];
    expect(tri.subst.V).toContain('3\\cdot(12)');
    modelStore.clear();
    const cp = fixedFixed(false, (e) => modelStore.addPointLoadOnElement(e, 2, 0, { my: 20 })).fe.terms[0];
    expect(cp.subst.V).toContain('6\\cdot(20)');
  });

  it('shows wL²/12 for a uniform load', () => {
    const { fe } = fixedFixed(false, (e) => modelStore.addDistributedLoad(e, -10, -10));
    expect(fe.terms[0].formula.M).toContain('\\frac{wL^2}{12}');
    expect(fe.Mi).toBeCloseTo(10 * 36 / 12, 9);
  });
});

describe('the beam, read left to right', () => {
  it('spans between supports, an overhang past the last one, loads downward positive', () => {
    const n = [0, 4, 7, 10, 12].map((x) => modelStore.addNode(x, 0));
    const e1 = modelStore.addElement(n[0], n[1]);
    const e2 = modelStore.addElement(n[2], n[1]); // drawn right to left
    const e3 = modelStore.addElement(n[2], n[3]);
    const e4 = modelStore.addElement(n[3], n[4]);
    modelStore.addSupport(n[0], 'pinned'); modelStore.addSupport(n[1], 'rollerX'); modelStore.addSupport(n[3], 'rollerX');
    modelStore.addDistributedLoad(e1, -5, -5);
    modelStore.addDistributedLoad(e2, -6, -6);
    modelStore.addNodalLoad(n[2], 0, -20, 0);
    modelStore.addNodalLoad(n[4], 0, -3, 0);
    void e3; void e4;
    const r = beamLine(planeModel(modelStore.buildSolverInput(false)!));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const b = r.beam;
    expect(b.spans.map((s) => s.L)).toEqual([4, 6]);
    expect(b.spans[1].inner.map((x) => x.x)).toEqual([3]);
    expect(b.overhangs).toHaveLength(1);
    expect(b.overhangs[0].side).toBe('right');
    expect(b.overhangs[0].L).toBe(2);
    // Span 2: the flipped member's load is downward 6 over [0, 3], the node load 20 at 3.
    const s2 = b.spans[1].loads;
    expect(s2).toContainEqual({ kind: 'dist', a: 0, b: 3, wa: 6, wb: 6 });
    expect(s2).toContainEqual({ kind: 'point', a: 3, P: 20 });
    expect(b.overhangs[0].loads).toContainEqual({ kind: 'point', a: 2, P: 3 });
  });

  it('refuses what is not a straight beam, and says why', () => {
    const a = modelStore.addNode(0, 0), b = modelStore.addNode(4, 0), c = modelStore.addNode(4, 3);
    modelStore.addElement(a, b); modelStore.addElement(b, c);
    modelStore.addSupport(a, 'fixed');
    const r = beamLine(planeModel(modelStore.buildSolverInput(false)!));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason.reason.key).toBe('steps.req.beam.horizontal');
  });
});

describe('number format', () => {
  it('four significant figures, powers of ten for the very large and small', () => {
    expect(num(37.5)).toBe('37.5');
    expect(num(8888.888)).toBe('8889');
    expect(num(-0.0011773)).toBe('-0.001177');
    expect(num(2e8)).toBe('2 \\cdot 10^{8}');
    expect(num(0.0001)).toBe('10^{-4}');
  });
});

describe('known wrong result: #2595 — small member actions retain their physical load shape', () => {
  it.each([false, true])('balances the couple of two opposed ramps, inextensible %s', inextensible => {
    const base = modelStore.addNode(0, 0), mid = modelStore.addNode(4, 0), tip = modelStore.addNode(8, 0);
    modelStore.addSupport(base, 'fixed');
    modelStore.addDistributedLoad(modelStore.addElement(base, mid, 'frame'), 0, 5e-10);
    modelStore.addDistributedLoad(modelStore.addElement(mid, tip, 'frame'), 0, -5e-10);
    const input = modelStore.buildSolverInput(false)!;
    const pm = planeModel(input), ref = solveReference(input)!;
    const ctx = { input, pm, ref, selection: { members: [], nodes: [] }, options: { inextensible } };
    const method = trussMethods.find(m => m.id === 'compatibility')!;
    expect(method.applies(ctx)).toEqual({ ok: true });
    const reaction = internals.compatSolve(pm, inextensible)!.reactions.get(base)!;
    const couple = 4 * (4 * 5e-10 / 2);
    expect(reaction.my / couple).toBeCloseTo(1, 12);
    expect(reaction.rz).toBeCloseTo(0, 20);
    expect(JSON.stringify(method.build!(ctx))).toContain('steps.trusses.compat.residualOk');
  });

  it.each([0, 0.99e-9, 1e-9, 1.01e-9])('preserves a ramp with peak %s', peak => {
    const { fe } = fixedFixed(false, e => modelStore.addDistributedLoad(e, 0, -peak));
    expect(fe.resultant).toBe(6 * peak / 2);
    if (peak) expect(fe.Mi / (peak * 6 ** 2 / 30)).toBeCloseTo(1, 12);
  });

  it.each([0, 0.99e-9, 1e-9, 1.01e-9])('integrates from the supplied start %s', start => {
    const { fe } = fixedFixed(false, e => modelStore.addDistributedLoad(e, -1, -1, undefined, false, undefined, start, 6));
    expect(fe.resultant).toBe(6 - start);
    expect(fe.terms[0].kind).toBe(start ? 'partial' : 'uniform');
  });

  it.each([0, 0.99e-12, 1e-12, 1.01e-12])('retains a point force and a point couple of size %s', size => {
    const { fe } = fixedFixed(false, e => modelStore.addPointLoadOnElement(e, 2, -size, { my: size }));
    expect(fe.resultant).toBe(size);
    expect(fe.terms.map(t => t.kind)).toEqual(size ? ['point', 'couple'] : []);
  });

  it.each([
    ['crossBeams', 'continuous-beam-unequal'], ['crossSway', 'portal-frame'],
    ['crossNoSway', 'portal-frame-braced'], ['slopeDeflection', 'portal-frame'],
    ['displacement', 'portal-frame'], ['compatibility', 'portal-frame'], ['DSM', 'portal-frame'],
  ])('%s shows the supplied triangular action in its fixed-end calculation', async (id, example) => {
    await modelStore.loadExample(example);
    const input = modelStore.buildSolverInput(false)!;
    const member = [...input.elements.values()][0];
    input.loads = [{ type: 'distributed', data: { elementId: member.id, qI: 0, qJ: -5e-10 } }];
    const ctx = { input, pm: planeModel(input), ref: solveReference(input), selection: { members: [], nodes: [] } };
    const method = registeredMethod(id);
    if (method) expect(method.applies(ctx)).toEqual({ ok: true });
    if (method) {
      expect(JSON.stringify(method.build!(ctx).steps)).toContain('steps.fem.triangularUp');
    } else {
      modelStore.addDistributedLoad(member.id, 0, -5e-10);
      setLocale('en');
      const data = solveDetailed(modelStore.buildSolverInput(false)!);
      expect(render(Step5LoadVector, { props: { data } }).body).toContain('Triangular load growing to');
    }
  });
});

function registeredMethod(id: string) {
  if (id === 'DSM') return undefined;
  const method = [...frameMethods, ...displacementMethods, ...continuousMethods, ...trussMethods].find(m => m.id === id);
  if (!method) throw new Error(`Unknown teaching method ${id}`);
  return method;
}

it('known wrong result: #2595 — only DSM may bypass the registered teaching methods', () => {
  expect(() => registeredMethod('missing-method')).toThrow();
  expect(registeredMethod('DSM')).toBeUndefined();
});

it.each([-(2 ** -40), 2 ** -40, 2 ** -39])('known wrong result: #2595 — couple-only fixed ends have signed actions for %s', moment => {
  const { fe } = fixedFixed(false, e => modelStore.addPointLoadOnElement(e, 3, 0, { my: moment }));
  expect(fe.terms).toHaveLength(1);
  const term = fe.terms[0];
  for (const actions of [term, fe]) {
    expect(actions.Mi).toBe(moment / 4);
    expect(actions.Mj).toBe(moment / 4);
    expect(actions.Vi).toBe(moment / 4);
    expect(actions.Vj).toBe(-moment / 4);
  }
});
