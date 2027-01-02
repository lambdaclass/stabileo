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
import { modelJoints, proposeAllJoints, steelJoints, typologyContext } from '../joint-typology';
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
  it('is designed for it, and says what concrete it counts on and that the weld of the brace is not', () => {
    const { foot } = braced(100), d = proposed(foot);
    expect([d.kind, d.state, d.unresolvedKey]).toEqual(['basePinned', 'designed', undefined]);
    expect(Math.max(...d.checks.map((c) => c.ratio))).toBeLessThanOrEqual(1);
    for (const k of ['uplift', 'breakout', 'pullout', 'anchorSteelShear', 'breakoutShear']) expect(check(d, `base.${k}`), k).toBeDefined();
    expect(d.assumptions).toEqual(expect.arrayContaining(['joint.typ.assume.anchorage', 'joint.typ.assume.anchorNut', 'joint.typ.assume.baseOthers']));
    expect(d.assumptionValues).toMatchObject({ embed: d.params.anchorEmbed, edge: 1.5 * d.params.anchorEmbed! });
  });
  it('does not pass with more shear than that concrete takes towards its edge', () => {
    const d = proposed(braced(200).foot);
    expect([d.state, d.unresolvedKey]).toEqual(['exceeded', 'joint.typ.unresolved.baseEdge']);
    expect(check(d, 'base.breakoutShear')!.ratio).toBeGreaterThan(1);
  });
  it('without the push is the base of its column, and designed', () => {
    const { foot, column } = braced(0);
    expect(proposed(foot).state).toBe('designed');
    expect(check(designTypology('basePinned', read(foot), P, column), 'base.bearing')!.demand).toBeCloseTo(50000 / (370 * 300), 2);
  });
  it('and by NBR 8800 it is lifted too', () => {
    const { foot, column } = braced(200), d = designTypology('basePinned', { ...read(foot), code: 'nbr8800' }, { ...P, plateT: 30 }, column);
    expect(check(d, 'base.anchorTension')!.demand).toBeCloseTo(150 / 4, 1);
  });
});

describe('a base turned about the vertical', () => {
  /** An HEB 200 of 4 m held at its foot, 10 kN across its head and `twist` kN·m about its axis, `roll` degrees from X. */
  const twisted = (twist: number, roll = 0, anchors = 4) => {
    fresh();
    const foot = node(0, 0, 0), head = node(0, 0, 4), column = bar(foot, head, heb);
    modelStore.updateElement(column, { rollAngle: roll } as never);
    modelStore.addSupport(foot, 'fixed3d'); modelStore.addNodalLoad3D(head, 10, 0, -50, 0, 0, twist, caseOf(0)); solve();
    return designTypology('baseFixed', read(foot), { ...P, anchors }, column);
  };
  it('adds the turn to the shear of the anchor it shears most, and to every check of the group', () => {
    const plain = twisted(0), d = twisted(6), pr = d.params, a = (pr.plateN! / 2 - 50) / 1000, b = (pr.plateB! / 2 - 50) / 1000;
    const each = 10 / 4 + 6 / (4 * Math.hypot(a, b));
    expect(check(plain, 'base.anchorShear')!.demand).toBeCloseTo(2.5, 6);
    for (const k of ['anchorShear', 'anchorSteelShear']) expect(check(d, `base.${k}`)!.demand).toBeCloseTo(each, 6);
    for (const k of ['breakoutShear', 'pryout']) expect(check(d, `base.${k}`)!.demand).toBeCloseTo(4 * each, 6);
    // Six in two lines of three: the corners at √(a² + b²) and the middle ones at a.
    const six = twisted(6, 0, 6), q = six.params, A = (q.plateN! / 2 - 50) / 1000, B = (q.plateB! / 2 - 50) / 1000, r = Math.hypot(A, B);
    expect(check(six, 'base.anchorShear')!.demand).toBeCloseTo(10 / 6 + (6 * r) / (4 * r * r + 2 * A * A), 6);
  });
  it('is drawn as its column is turned, with its anchors where they are checked', () => {
    for (const anchors of [4, 6, 8]) for (const roll of [0, 30, 90]) {
      const d = twisted(0, roll, anchors), plate = d.parts.find((q) => q.kind === 'plate')!, placed = d.parts.filter((q) => q.kind === 'anchor'), depth = read([...modelStore.nodes.keys()][0]!).members[0]!.depth!;
      expect(Math.abs(plate.u.x * depth.x + plate.u.y * depth.y)).toBeCloseTo(1, 9);
      const f = d.params.plateN! / 2000 - 0.05, along = placed.map((q) => q.center.x * plate.u.x + q.center.y * plate.u.y);
      expect([along.filter((x) => Math.abs(x - f) < 1e-9).length, along.filter((x) => Math.abs(x + f) < 1e-9).length]).toEqual([anchors / 2, anchors / 2]);
    }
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
    expect(check(d, 'base.bearing')!.demand).toBeCloseTo(420000 / (370 * 300), 6);
    for (const code of ['cirsoc301', 'nbr8800'] as const) expect(sizeTypology('basePinned', { ...read(p.foot), support: 'pinned', code }, p.column)).toMatchObject({ state: 'designed' });
  });
});

describe('the sheets of a base', () => {
  it('say how deep its anchors go and the concrete it was checked with, as the joint has them', () => {
    const foot = node(0, 0, 0), head = node(0, 0, 4), far = node(4, 0, 4), other = node(4, 0, 0);
    bar(foot, head, heb); bar(other, far, heb); bar(head, far, heb); bar(foot, far, heb, 'truss');
    for (const n of [foot, other]) modelStore.addSupport(n, 'pinned3d');
    for (const n of [head, far]) modelStore.addSupport(n, 'custom3d', undefined, inY);
    push(head, [60, 0, -50]); solve();
    const written = () => [...workDrawings(null, new Set(['anchors', 'joints']), planContext('en', 'A1')).values()].flat().flatMap((d) => d.primitives).flatMap((q) => (q.kind === 'text' ? [q.text] : []));
    proposeAllJoints([foot]);
    expect(written().filter((w) => w.startsWith('4 Ø20') || w.startsWith('≥'))).toEqual(['4 Ø20 × 300', '≥ 450 / ≥ 400', '4 Ø20 × 300', '≥ 450 / ≥ 400']);
    expect([...workDrawings(null, new Set(['anchors']), planContext('en', 'A1')).values()].flat().map((d) => d.title)).toContain('Base plates · Seismic, anchors: not checked');
    expect(written()).toContain('not checked');
    const t = jointDesignStore.choicesFor(foot).typology!;
    jointDesignStore.set(foot, { typology: { ...t, params: { ...t.params, anchorEdge: 250, anchorHead: 60 } } });
    expect(written().filter((w) => w.startsWith('4 Ø20') || w.startsWith('≥'))).toEqual(['4 Ø20 × 300 + 60×60×15', '≥ 250 / ≥ 400', '4 Ø20 × 300 + 60×60×15', '≥ 250 / ≥ 400']);
  });
});

describe('a fixed base with a beam', () => {
  it('takes both moments, whichever way the beam turns it', () => {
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
    expect(same.assumptions).not.toContain('joint.typ.assume.baseTwoAxes');
    const across = at('y'), pull = check(across, 'base.anchorTension')!;
    expect(across).toMatchObject({ state: 'designed', assumptions: expect.arrayContaining(['joint.typ.assume.baseTwoAxes', 'joint.typ.assume.baseOthers']) });
    // The 30 kN·m alone, over the distance between the outer anchors across the plate, is what two of them take at least.
    expect(pull.demand).toBeGreaterThan(30 / ((across.params.plateB! - 100) / 1000) / 2 - 65 / 4);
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
  it('is left open with its own reason, whichever way it is loaded', () => {
    for (const down of [100, -100]) expect(hung(-1, down)).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.baseHanging', checks: [], parts: [] });
    expect(check(hung(1, 100), 'base.bearing')).toBeDefined();
    expect(check(hung(1, -100), 'base.uplift')!.demand).toBeCloseTo(100 / 4, 6);
  });
  it('without results has a weld that carries nothing, not one of minus infinity', () => {
    const held = node(0, 0, 0), column = bar(held, node(0, 0, 4), heb);
    modelStore.addSupport(held, 'fixed3d'); push(held, [0, 0, -1]); solve();
    const ctx = read(held), weld = (actions: unknown) => check(designTypology('basePinned', { ...ctx, members: ctx.members.map((m) => ({ ...m, N: 30, V: 40, actions: actions as never })) }, P, column), 'weld')!;
    expect(weld([]).demand).toBeCloseTo(50, 9);
    expect(weld([])).toEqual(weld(undefined));
  });
});

describe('which supported nodes are joints', () => {
  const at = (...ids: number[]) => ids.map((n) => steelJoints().some((j) => j.nodeId === n));
  it('the foot of a column that stands alone on its support is one, with its base', () => {
    const foot = node(0, 0, 0), head = node(0, 0, 4), low = node(6, 0, 4), top = node(6, 0, 8), end = node(10, 0, 4);
    bar(foot, head, heb); bar(head, low, ipe); bar(low, top, heb); bar(low, end, ipe);
    for (const n of [foot, top, end]) modelStore.addSupport(n, 'fixed3d');
    push(head, [5, 0, -50]); solve();
    expect(at(foot, head, low, top, end)).toEqual([true, true, true, false, false]);
    expect(proposeAllJoints([foot]).proposed).toBe(1);
    expect(workDrawings(null, new Set(['anchors']), planContext('en', 'A1')).get('anchors')).toHaveLength(2);
  });
  it('a pile that runs on through the springs of the ground is none, until something changes there', () => {
    const build = (change: (upper: number, n: number) => void) => {
      fresh();
      const tip = node(0, 0, -8), mid = node(0, 0, -4), top = node(0, 0, 0), lower = bar(tip, mid, heb), upper = bar(mid, top, heb);
      modelStore.addSupport(tip, 'fixed3d'); modelStore.addSupport(mid, 'spring3d', { kx: 1000, ky: 1000, kz: 0 } as never);
      change(upper, mid); push(top, [5, 0, -50]); solve();
      return { mid, tip, lower, upper };
    };
    const through = build(() => {});
    expect(at(through.mid, through.tip)).toEqual([false, false]);
    const other = build((upper) => modelStore.updateElementSection(upper, section('HEB', 'HEB 300')));
    expect(at(other.mid, other.tip)).toEqual([true, true]);
    expect(modelJoints().length).toBe(2);
  });
  it('a beam that reaches a column running on through its support is joined to the column, not to a base', () => {
    const tip = node(0, 0, -4), mid = node(0, 0, 0), top = node(0, 0, 4), far = node(4, 0, 0), heb2 = [bar(tip, mid, heb), bar(mid, top, heb)], beam = bar(mid, far, ipe);
    modelStore.addSupport(tip, 'fixed3d'); modelStore.addSupport(mid, 'pinned3d'); push(far, [0, 0, -10]); solve();
    expect(proposed(mid)).toMatchObject({ kind: 'endPlate', mainId: beam });
    expect(heb2).toHaveLength(2);
  });
});
