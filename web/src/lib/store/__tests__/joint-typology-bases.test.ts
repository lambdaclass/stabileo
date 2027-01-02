/**
 * A base under everything that reaches it: the reaction of the solve, with its signs, in each
 * combination. Every force is by statics; the plate and the anchors are by hand in base-plate.test.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { designTypology, proposeAndSize, sizeTypology, type TypologyContext, type TypologyDesign } from '../../connection/typology';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { historyStore } from '../history.svelte';
import { jointDesignStore } from '../joint-design.svelte';
import { proposeAllJoints, typologyContext } from '../joint-typology';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { planContext, workDrawings } from '../work-drawings';

type Point = [number, number, number];
let mid = 0, heb = 0, ipe = 0;
beforeAll(async () => { await initSolver(); });
beforeEach(fresh);
afterEach(() => { uiStore.analysisMode = '3d'; });
function fresh() {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
  mid = modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 78.5, fy: 275, fu: 430 } as never);
  heb = section('HEB', 'HEB 200'); ipe = section('IPE', 'IPE 300');
}
const section = (family: 'IPE' | 'HEB', name: string): number => { const p = PROFILE_FAMILIES[family].find((q) => q.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
function bar(i: number, j: number, s: number, type: 'frame' | 'truss' = 'frame'): number {
  const id = modelStore.addElement(i, j, type);
  modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, mid);
  return id;
}
const node = (...p: Point) => modelStore.addNode(...p), caseOf = (k: number): number => modelStore.model.loadCases[k]!.id;
const push = (n: number, f: Point, k = 0) => modelStore.addNodalLoad3D(n, ...f, 0, 0, 0, caseOf(k));
function solve(combos: number[][] = [[1]]): void {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  combos.forEach((f, i) => modelStore.addCombination(`C${i}`, f.map((factor, k) => ({ caseId: caseOf(k), factor }))));
  const all = modelStore.solve3D(false, false, true), b = modelStore.solveCombinations3D(false, false, true);
  if (!all || typeof all === 'string' || !b || typeof b === 'string') throw new Error(`${String(all)} ${String(b)}`);
  resultsStore.setResults3D(all); publishCombinations3D(b);
}
const read = (n: number) => typologyContext(n, [...modelStore.elements.values()].filter((e) => e.nodeI === n || e.nodeJ === n).map((e) => e.id))!;
const proposed = (n: number): TypologyDesign => { const r = proposeAndSize(read(n)); if (!r.kind) throw new Error(r.reasonKey); return r; };
const check = (d: TypologyDesign, label: string) => d.checks.find((c) => c.labelKey === `joint.typ.check.${label}`);
const P = { plateT: 25, boltD: 16, boltGrade: 'A325' as const, rows: 2, weldLeg: 6, anchors: 4, anchorD: 24 };
const inY = { dofRestraints: { tx: false, ty: true, tz: false, rx: false, ry: false, rz: false } } as never;

describe('a base with a brace', () => {
  /** HEB 200 columns of 4 m at 4 m, pinned, a beam and a brace at 45° from the first foot; H across its head and 50 kN down. */
  function braced(H: number) {
    const foot = node(0, 0, 0), head = node(0, 0, 4), far = node(4, 0, 4), other = node(4, 0, 0);
    const column = bar(foot, head, heb); bar(other, far, heb); bar(head, far, heb); bar(foot, far, heb, 'truss');
    for (const n of [foot, other]) modelStore.addSupport(n, 'pinned3d');
    for (const n of [head, far]) modelStore.addSupport(n, 'custom3d', undefined, inY);
    push(head, [H, 0, -50]); solve();
    return { foot, column };
  }
  it('takes the reaction and not the column alone', () => {
    // By statics of the whole: 200 kN across at 4 m lift the first foot 200 kN less the 50 it carries.
    const { foot, column } = braced(200), r = resultsStore.results3D!.reactions.find((q) => q.nodeId === foot)!;
    expect(r.fz).toBeCloseTo(-150, 1);
    const d = designTypology('basePinned', read(foot), P, column);
    expect(check(d, 'base.uplift')!.demand).toBeCloseTo(-r.fz / 4, 6);
    expect(check(d, 'base.anchorShear')!.demand).toBeCloseTo(Math.hypot(r.fx, r.fy) / 4, 6);
    expect(Math.hypot(r.fx, r.fy)).toBeGreaterThan(195);
    expect(check(d, 'base.bearing')).toBeUndefined();
    expect(check(d, 'base.interaction')).toBeDefined();
  });
  it('is sized for it and left open: the heads of the anchors and the edges are not read, nor the weld of the brace', () => {
    const { foot } = braced(200), d = proposed(foot);
    expect([d.kind, d.state, d.unresolvedKey]).toEqual(['basePinned', 'unresolved', 'joint.typ.unresolved.baseUplift']);
    expect(Math.max(...d.checks.map((c) => c.ratio))).toBeLessThanOrEqual(1);
    expect(d.params.anchorD! * d.params.anchors!).toBeGreaterThan(80);
    expect(d.assumptions).toContain('joint.typ.assume.baseOthers');
  });
  it('without the push is the base of its column, and designed', () => {
    const { foot, column } = braced(0);
    expect(proposed(foot).state).toBe('designed');
    expect(check(designTypology('basePinned', read(foot), P, column), 'base.bearing')!.demand).toBeCloseTo(50000 / 300 ** 2, 2);
  });
  it('and by NBR 8800 it is lifted too', () => {
    const { foot, column } = braced(200), d = designTypology('basePinned', { ...read(foot), code: 'nbr8800' }, { ...P, plateT: 30 }, column);
    expect(check(d, 'base.anchorTension')!.demand).toBeCloseTo(150 / 4, 1);
  });
});

describe('the combinations of a base', () => {
  /** An HEB 200 of 4 m held at its foot: `dead` kN down in one case and `wind` kN across its head in the other. */
  function post(dead: number, wind: number, combos: number[][]) {
    const foot = node(0, 0, 0), head = node(0, 0, 4), column = bar(foot, head, heb);
    modelStore.addSupport(foot, 'fixed3d');
    push(head, [0, 0, -dead]); push(head, [wind, 0, 0], 1); solve(combos);
    return { foot, column };
  }
  it('each has its own axial force and moment: the lightest can govern', () => {
    const one = (combo: number[]) => { fresh(); const p = post(300, 10, [combo]); return designTypology('baseFixed', read(p.foot), P, p.column); };
    const heavy = one([1.4, 1]), light = one([0.3, 1]);
    expect(check(heavy, 'base.anchorTension')?.demand ?? 0).toBeLessThan(check(light, 'base.anchorTension')!.demand);
    fresh();
    const p = post(300, 10, [[1.4, 1], [0.3, 1]]), both = designTypology('baseFixed', read(p.foot), P, p.column);
    expect(check(both, 'base.anchorTension')!.demand).toBeCloseTo(check(light, 'base.anchorTension')!.demand, 6);
    expect(check(both, 'base.bearing')!.ratio).toBeCloseTo(Math.max(check(heavy, 'base.bearing')!.ratio, check(light, 'base.bearing')!.ratio), 6);
  });
  it('a small uplift is not hidden by a larger compression', () => {
    const p = post(300, 0, [[1.4, 1], [-0.1, 1]]), d = designTypology('basePinned', { ...read(p.foot), support: 'pinned' }, P, p.column);
    expect(check(d, 'base.uplift')!.demand).toBeCloseTo(30 / 4, 6);
    expect(check(d, 'base.bearing')!.demand).toBeCloseTo(420000 / 300 ** 2, 6);
    for (const code of ['cirsoc301', 'nbr8800'] as const) expect(sizeTypology('basePinned', { ...read(p.foot), support: 'pinned', code }, p.column)).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.baseUplift' });
  });
});

describe('a fixed base with a beam', () => {
  it('takes both moments, and is not verified when the beam turns it across the column', () => {
    const at = (along: 'x' | 'y') => {
      fresh();
      const foot = node(0, 0, 0), head = node(0, 0, 4), tip = along === 'x' ? node(2, 0, 0) : node(0, 2, 0), column = bar(foot, head, heb);
      bar(foot, tip, ipe);
      modelStore.addSupport(foot, 'fixed3d'); push(head, [10, 0, -50]); push(tip, [0, 0, -15]); solve();
      return sizeTypology('baseFixed', read(foot), column);
    };
    // 10 kN at 4 m and 15 kN at 2 m turn it the same way about Y: 70 kN·m. Across, the 30 of the beam are about the weak axis.
    const same = at('x'), ctx = read([...modelStore.nodes.keys()][0]!) as TypologyContext;
    expect(Math.abs(ctx.members.reduce((a, m) => a + m.actions![0]!.moment!.y, 0))).toBeCloseTo(70, 6);
    expect(ctx.members.reduce((a, m) => a + m.actions![0]!.force!.z, 0)).toBeCloseTo(65, 6);
    expect(same.unresolvedKey).not.toBe('joint.typ.unresolved.weakAxisMoment');
    expect(at('y')).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.weakAxisMoment' });
  });
});

describe('the sheets of joints with different sections at their ends', () => {
  it('are one for each, with the profile the bar has there', () => {
    const feet = [0, 6].map((x) => node(x, 0, 0)), heads = [0, 6].map((x) => node(x, 0, 4)), deep = section('HEB', 'HEB 300');
    const columns = feet.map((n, i) => bar(n, heads[i]!, heb));
    modelStore.updateElement(columns[1]!, { variableSection: { sectionJ: deep } } as never);
    bar(heads[0]!, heads[1]!, ipe);
    for (const n of feet) modelStore.addSupport(n, 'fixed3d');
    for (const n of heads) push(n, [3, 0, -50]);
    solve(); proposeAllJoints(heads);
    const typology = jointDesignStore.choicesFor(heads[0]!).typology!;
    for (const n of heads) jointDesignStore.set(n, { typology });
    const sheets = workDrawings(null, new Set(['joints']), planContext('en', 'A1')).get('joints')!.map((d) => JSON.stringify(d.primitives));
    expect(sheets.map((s) => [s.includes('HEB 200'), s.includes('HEB 300')]).filter((has) => has.includes(true))).toEqual([[true, false], [false, true]]);
  });
});

describe('what the members bring to a joint', () => {
  it('adds up to the reaction, whichever way they were drawn and turned, on the node or off it', () => {
    for (const aside of [false, true]) for (const reversed of [false, true]) for (const tip of [[2, 0, 0], [0, 2, 0], [0, 0, 2], [1, 1, 1]] as Point[]) for (const rollAngle of [0, 30]) {
      fresh();
      const a = node(0, 0, 0), b = node(...tip), id = reversed ? bar(b, a, ipe) : bar(a, b, ipe);
      modelStore.updateElement(id, { rollAngle, ...(aside ? { offset: { frame: 'global', i: { x: 0.1, y: -0.2, z: 0.3 }, j: { x: 0.1, y: -0.2, z: 0.3 } } } : {}) } as never);
      modelStore.addSupport(a, 'fixed3d'); modelStore.addNodalLoad3D(b, 3, 5, -7, 1, 2, 4, caseOf(0)); solve();
      const r = resultsStore.results3D!.reactions[0]!, x = read(a).members[0]!.actions![0]!;
      [x.force!.x, x.force!.y, x.force!.z, x.moment!.x, x.moment!.y, x.moment!.z].forEach((got, i) => expect(got).toBeCloseTo([r.fx, r.fy, r.fz, r.mx, r.my, r.mz][i]!, 6));
    }
  });
});

describe('the points a bar is solved between', () => {
  it('give the axes of its forces, with a different offset at each end', () => {
    for (const frame of ['global', 'local'] as const) for (const reversed of [false, true]) for (const rollAngle of [0, 30]) {
      fresh();
      const a = node(0, 0, 0), b = node(0, 0, 3), id = reversed ? bar(b, a, heb) : bar(a, b, heb);
      const near = frame === 'global' ? { x: 0.3, y: 0, z: 0 } : { x: 0, y: 0.3, z: 0 }, away = frame === 'global' ? { x: 0, y: -0.4, z: 0 } : { x: 0, y: 0, z: -0.4 };
      modelStore.updateElement(id, { rollAngle, offset: { frame, ...(reversed ? { i: away, j: near } : { i: near, j: away }) } } as never);
      modelStore.addSupport(a, 'fixed3d'); modelStore.addNodalLoad3D(b, 3, 5, -70, 1, 2, 4, caseOf(0)); solve();
      const r = resultsStore.results3D!.reactions[0]!, x = read(a).members[0]!.actions![0]!;
      [x.force!.x, x.force!.y, x.force!.z, x.moment!.x, x.moment!.y, x.moment!.z].forEach((got, i) => expect(got).toBeCloseTo([r.fx, r.fy, r.fz, r.mx, r.my, r.mz][i]!, 6));
    }
  });
});

describe('a column that hangs from its support', () => {
  /** An HEB 200 of 4 m, standing on its support or hanging from it, with `down` kN at the free end. */
  const hung = (way: 1 | -1, down: number) => {
    fresh();
    const held = node(0, 0, 0), free = node(0, 0, 4 * way), column = bar(held, free, heb);
    modelStore.addSupport(held, 'fixed3d'); push(free, [0, 0, -down]); solve();
    return designTypology('basePinned', { ...read(held), support: 'pinned' }, P, column);
  };
  it('pulls the plate off where a standing one presses it, and the other way', () => {
    for (const [way, down] of [[1, -100], [-1, 100]] as const) {
      expect(check(hung(way, down), 'base.uplift')!.demand).toBeCloseTo(100 / 4, 6);
      expect(check(hung(way, down), 'base.bearing')).toBeUndefined();
    }
    for (const [way, down] of [[1, 100], [-1, -100]] as const) {
      expect(check(hung(way, down), 'base.bearing')!.demand).toBeCloseTo(100000 / 300 ** 2, 6);
      expect(check(hung(way, down), 'base.uplift')).toBeUndefined();
    }
  });
  it('without results has a weld that carries nothing, not one of minus infinity', () => {
    const held = node(0, 0, 0), column = bar(held, node(0, 0, 4), heb);
    modelStore.addSupport(held, 'fixed3d'); push(held, [0, 0, -1]); solve();
    const ctx = read(held), weld = (actions: unknown) => check(designTypology('basePinned', { ...ctx, members: ctx.members.map((m) => ({ ...m, N: 30, V: 40, actions: actions as never })) }, P, column), 'weld')!;
    expect(weld([]).demand).toBeCloseTo(50, 9);
    expect(weld([])).toEqual(weld(undefined));
  });
});
