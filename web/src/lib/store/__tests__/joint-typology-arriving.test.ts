/**
 * One detail for every member that arrives at a joint, and a shear tab under the shear and the
 * axial force of its beam together. Every force is by statics and every strength by hand.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { designTypology, proposeAndSize, sizeTypology, type Typology, type TypologyDesign } from '../../connection/typology';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { historyStore } from '../history.svelte';
import { typologyContext } from '../joint-typology';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';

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
  heb = section('HEB', 'HEB 300'); ipe = section('IPE', 'IPE 300');
}
const section = (family: 'IPE' | 'HEB', name: string): number => { const p = PROFILE_FAMILIES[family].find((q) => q.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
function bar(i: number, j: number, s: number): number {
  const id = modelStore.addElement(i, j, 'frame');
  modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, mid);
  return id;
}
const node = (...p: Point) => modelStore.addNode(...p), dead = (): number => modelStore.model.loadCases[0]!.id;
const push = (n: number, ...f: Point) => modelStore.addNodalLoad3D(n, ...f, 0, 0, 0, dead());
const free = { my: true, mz: true, t: false };
function solve(combos: number[] = [1]): void {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  for (const k of combos) modelStore.addCombination(`${k}D`, [{ caseId: dead(), factor: k }]);
  const all = modelStore.solve3D(false, false, true), b = modelStore.solveCombinations3D(false, false, true);
  if (!all || typeof all === 'string' || !b || typeof b === 'string') throw new Error(`${String(all)} ${String(b)}`);
  resultsStore.setResults3D(all); publishCombinations3D(b);
}
const read = (n: number) => typologyContext(n, [...modelStore.elements.values()].filter((e) => e.nodeI === n || e.nodeJ === n).map((e) => e.id))!;
const proposed = (n: number): TypologyDesign => { const r = proposeAndSize(read(n)); if (!r.kind) throw new Error(r.reasonKey); return r; };
const chosen = (n: number, kind: Typology, main: number): TypologyDesign => sizeTypology(kind, read(n), main);
const check = (d: TypologyDesign, label: string) => d.checks.find((c) => c.labelKey === `joint.typ.check.${label}`);
const worst = (d: TypologyDesign) => Math.max(...d.checks.map((c) => c.ratio));
const P = { plateT: 10, boltD: 20, boltGrade: 'A325' as const, rows: 3, weldLeg: 6 };

describe('a column with two rigid beams', () => {
  /** HEB 300, 3 m, with an IPE 300 of 2 m at each side and a load at each tip: 2·q kN·m at each root. */
  function tee(light: number, heavy: number, lightFirst: boolean) {
    const foot = node(0, 0, 0), top = node(0, 0, 3), a = node(-2, 0, 3), b = node(2, 0, 3);
    bar(foot, top, heb);
    const beams = (lightFirst ? [a, b] : [b, a]).map((n) => bar(top, n, ipe));
    modelStore.addSupport(foot, 'fixed3d'); push(a, 0, 0, -light); push(b, 0, 0, -heavy); solve();
    return { top, light: beams[lightFirst ? 0 : 1]!, heavy: beams[lightFirst ? 1 : 0]! };
  }
  it('has one end plate that serves the heavier, whichever was drawn first', () => {
    for (const [light, heavy] of [[10, 20], [10, 40], [5, 60]] as const) {
      const sizes = [true, false].map((first) => {
        fresh();
        const t = tee(light, heavy, first), d = proposed(t.top);
        expect([d.kind, d.state, d.mainId]).toEqual(['endPlate', 'designed', first ? t.light : t.heavy]);
        for (const id of [t.light, t.heavy]) expect(worst(designTypology('endPlate', { ...read(t.top), members: read(t.top).members.filter((m) => m.kind === 'column' || m.id === id) }, d.params, id))).toBeLessThanOrEqual(1 + 1e-9);
        expect(check(d, 'boltTensionShear')!.demand).toBeCloseTo((2 * heavy) / 0.2893 / (2 * d.params.rows), 4);
        return d.params;
      });
      expect(sizes[0]).toEqual(sizes[1]);
    }
  });
  it('and its panel takes their flange forces with their signs', () => {
    // Flange lever arm 300 − 10,7 = 289,3 mm; the column is a cantilever with no shear. Both tips down, 80 and 40 kN·m
    // hold each other and the heavier alone governs; one up and one down turn the panel the same way.
    const down = tee(20, 40, true);
    expect(check(designTypology('endPlate', read(down.top), P, down.light), 'panelZone')!.demand).toBeCloseTo(80 / 0.2893, 3);
    fresh();
    const sway = tee(-20, 40, true);
    expect(check(designTypology('endPlate', read(sway.top), P, sway.light), 'panelZone')!.demand).toBeCloseTo(120 / 0.2893, 3);
  });
  it('whose panel is beyond its web says so, and not that the plates ran out', () => {
    // Both turn it the same way: 240 kN·m and 829,6 kN against 0,9·0,6·275·300·11 = 490 kN in the web.
    const t = tee(-60, 60, true), d = proposed(t.top);
    expect([d.state, d.unresolvedKey, d.checks.filter((c) => c.ratio > 1).length]).toEqual(['exceeded', 'joint.typ.unresolved.panelZone', 1]);
    expect([check(d, 'panelZone')!.demand, check(d, 'panelZone')!.capacity]).toEqual([expect.closeTo(829.6, 1), expect.closeTo(490.05, 1)]);
  });
  it('whose shears differ has one shear tab that serves the larger', () => {
    const foot = node(0, 0, 0), top = node(0, 0, 3), far = [-4, 4].map((x) => node(x, 0, 3));
    bar(foot, top, heb);
    const beams = far.map((n) => bar(top, n, ipe));
    beams.forEach((id, i) => { modelStore.updateElement(id, { releaseI: free, releaseJ: free }); modelStore.addDistributedLoad3D(id, 0, 0, -[10, 60][i]!, -[10, 60][i]!, undefined, undefined, dead()); });
    for (const n of [foot, ...far]) modelStore.addSupport(n, 'fixed3d');
    solve();
    const d = proposed(top);
    expect([d.kind, d.state, d.mainId]).toEqual(['shearTab', 'designed', beams[0]]);
    expect(check(d, 'boltShear')!.demand).toBeCloseTo(120 / d.params.rows, 3);
  });
});

describe('a gusset with two braces', () => {
  it('is checked for each with its own section', () => {
    const thin = modelStore.addSection({ name: 'L 80x4', shape: 'L', h: 0.08, b: 0.08, t: 0.004, a: 0.000624, iy: 4e-7, iz: 4e-7, j: 3e-9 } as never);
    const feet = [-3, 3].map((x) => node(x, 0, 0)), top = node(0, 0, 3), [a, b] = feet.map((n) => modelStore.addElement(n, top, 'truss'));
    for (const [id, s] of [[a!, heb], [b!, thin]] as const) { modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, mid); }
    for (const n of feet) modelStore.addSupport(n, 'pinned3d');
    modelStore.addSupport(top, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: false, rx: true, ry: true, rz: true } } as never);
    push(top, 0, 0, -100); solve();
    const one = (id: number) => designTypology('gusset', { ...read(top), members: read(top).members.filter((m) => m.id === id) }, P, id);
    expect(check(one(b!), 'bearing')!.capacity).toBeLessThan(0.5 * check(one(a!), 'bearing')!.capacity);
    expect(check(designTypology('gusset', read(top), P, a), 'bearing')!.capacity).toBeCloseTo(check(one(b!), 'bearing')!.capacity, 6);
  });
});

describe('a shear tab whose beam also pulls', () => {
  /** An IPE 300 of 4 m let go at an HEB 300, 20 kN/m on it and `pull` kN along it: 40 kN of shear. Along X it meets the column's flange, along Y its web. */
  function pulled(pull: number, along: 'x' | 'y' = 'x', combos?: number[]) {
    const foot = node(0, 0, 0), top = node(0, 0, 3), far = along === 'x' ? node(4, 0, 3) : node(0, 4, 3);
    bar(foot, top, heb);
    const beam = bar(top, far, ipe);
    modelStore.updateElement(beam, { releaseI: free });
    modelStore.addSupport(foot, 'fixed3d');
    modelStore.addSupport(far, 'custom3d', undefined, { dofRestraints: { tx: along !== 'x', ty: along !== 'y', tz: true, rx: true, ry: true, rz: true } } as never);
    modelStore.addDistributedLoad3D(beam, 0, 0, -20, -20, undefined, undefined, dead());
    push(far, along === 'x' ? pull : 0, along === 'y' ? pull : 0, 0); solve(combos);
    const m = read(top).members.find((x) => x.id === beam)!;
    return { top, beam, V: m.V, N: m.N };
  }
  it('has every check on the two together', () => {
    const t = pulled(90), d = designTypology('shearTab', read(t.top), P, t.beam), F = Math.hypot(t.V, 90);
    expect(t.N).toBeCloseTo(90, 6);
    expect(check(d, 'boltShear')!.demand).toBeCloseTo(F / 3, 6);
    expect(check(d, 'plateShear')!.demand).toBeCloseTo(F, 6);
    expect(check(d, 'weld')!.demand).toBeCloseTo(F, 6);
    // Web 7,1 mm, Fu 430, holes 22, edges at 35 mm. Along the resultant the end bolt has 35/max(cos, sin) − 11 and the
    // others min(60 − 22, 35/sin − 11); 1,2·Lc·t·Fu each, below 2,4·20·7,1·430 = 146,5 kN.
    const sin = 90 / F, cos = t.V / F, rn = (lc: number) => 1.2 * lc * 7.1 * 0.43;
    expect(check(d, 'bearing')!.capacity).toBeCloseTo((0.75 * (rn(35 / Math.max(sin, cos) - 11) + 2 * rn(Math.min(38, 35 / sin - 11)))) / 3, 3);
  });
  it('and a pull tears the line of bolts out of the web', () => {
    // Two lines of 35 mm and the 120 mm between them, less their holes: 0,6·430·(70 − 22)·7,1 = 87,9 kN and the cap
    // 0,6·275·70·7,1 = 82,0 kN; 430·(120 − 44)·7,1 = 232,0 kN; 0,75·314,0 = 235,5 kN. The plate, 10 mm of F-24 or A36, holds more.
    const t = pulled(150), d = designTypology('shearTab', read(t.top), P, t.beam), c = check(d, 'blockShear')!;
    const still = designTypology('shearTab', { ...read(t.top), members: read(t.top).members.map((m) => ({ ...m, actions: [{ N: 0, V: t.V, M: { x: 0, y: 0, z: 0 } }] })) }, P, t.beam);
    expect(c.ratio).toBeCloseTo(check(still, 'blockShear')!.ratio + 150 / 235.5, 3);
  });
  it('is sized for it, or says it does not fit', () => {
    const none = proposed(pulled(0).top);
    fresh(); const some = proposed(pulled(150).top);
    fresh(); const much = proposed(pulled(900).top);
    expect([none.state, some.state, much.state]).toEqual(['designed', 'designed', 'exceeded']);
    expect(some.params).not.toEqual(none.params);
  });
  it('takes both from one combination, never the largest of each', () => {
    const t = pulled(90, 'x', [1, 0.5]), d = designTypology('shearTab', read(t.top), P, t.beam);
    expect(read(t.top).members[0]!.actions!.length).toBe(2);
    expect(check(d, 'boltShear')!.demand).toBeCloseTo(Math.hypot(t.V, 90) / 3, 6);
  });
  it('folds the web it is welded to, and not a flange with its web behind', () => {
    // HEB 300: H = 300 − 2·19 = 262 mm, tw 11; m = 275·11²/4 = 8,319 kN. Tab 2·60 + 2·35 = 190 mm.
    const t = pulled(60, 'y'), c = check(designTypology('shearTab', read(t.top), P, t.beam), 'supportWeb')!, m = (275 * 121) / 4000;
    const folds = Array.from({ length: 4000 }, (_, i) => (i + 1) / 10).map((b) => 2 * (m * (190 + 2 * b)) / 131 + 2 * (2 * m * 262) / b);
    expect(c.demand).toBeCloseTo(60, 6);
    expect(c.capacity).toBeCloseTo(0.9 * Math.min(...folds), 2);
    // By hand 4·8,319·(190/262 + 2·√2) = 118,2 kN, and 0,9 of it 106,4: 100 kN holds and 112 does not.
    expect(c.capacity).toBeCloseTo(106.4, 1);
    for (const [pull, holds] of [[100, true], [112, false]] as const) { fresh(); const k = pulled(pull, 'y'); expect(check(designTypology('shearTab', read(k.top), P, k.beam), 'supportWeb')!.ratio <= 1, `${pull} kN`).toBe(holds); }
    fresh();
    const x = pulled(60, 'x');
    expect(check(designTypology('shearTab', read(x.top), P, x.beam), 'supportWeb')).toBeUndefined();
  });
  it('folds the web of a girder only with what the beam in front does not hold', () => {
    /** Two IPE 300 let go at an HEB 300 girder, pulled 50 and `other` kN. */
    const cross = (other: number) => {
      fresh();
      const [a, mids, b, left, right] = ([[0, -2, 3], [0, 0, 3], [0, 2, 3], [-4, 0, 3], [4, 0, 3]] as Point[]).map((p) => node(...p)) as [number, number, number, number, number];
      bar(a, mids, heb); bar(mids, b, heb);
      const beam = bar(mids, right, ipe), front = bar(mids, left, ipe);
      for (const id of [beam, front]) { modelStore.updateElement(id, { releaseI: free }); modelStore.addDistributedLoad3D(id, 0, 0, -20, -20, undefined, undefined, dead()); }
      for (const n of [a, b]) modelStore.addSupport(n, 'fixed3d');
      for (const n of [left, right]) modelStore.addSupport(n, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: true, rz: true } } as never);
      push(right, 50, 0, 0); push(left, -other, 0, 0); solve();
      return check(designTypology('shearTab', read(mids), P, beam), 'supportWeb');
    };
    // m = 8,319 kN, H = 262, g = (262 − 190)/2 = 36 mm: least of 4m(H/b + b/g).
    const m = (275 * 121) / 4000, least = Math.min(...Array.from({ length: 4000 }, (_, i) => (i + 1) / 10).map((b) => 4 * m * (262 / b + b / 36)));
    const alone = cross(0)!;
    expect(alone.demand).toBeCloseTo(50, 6);
    // By hand 8·8,319·√(2·262/72) = 179,5 kN, and 0,9 of it 161,6.
    expect(alone.capacity).toBeCloseTo(0.9 * least, 2);
    expect(alone.capacity).toBeCloseTo(161.6, 1);
    expect(cross(30)!.demand).toBeCloseTo(20, 6);
    expect(cross(50)).toBeUndefined();
  });
});

describe('beams opposed at a joint that carries no moment', () => {
  /** A beam along X let go at the crossing of two halves along Y, the second of `other`; the first half let go or not. */
  function crossing(other: number, released: boolean) {
    const [a, c, b, far] = ([[0, -2, 3], [0, 0, 3], [0, 2, 3], [4, 0, 3]] as Point[]).map((p) => node(...p)) as [number, number, number, number];
    const first = bar(a, c, ipe), second = bar(c, b, other), beam = bar(c, far, ipe);
    modelStore.updateElement(beam, { releaseI: free, releaseJ: free });
    if (released) modelStore.updateElement(first, { releaseJ: free });
    for (const n of [a, b, far]) modelStore.addSupport(n, 'fixed3d');
    push(c, 0, 0, -20); solve();
    return { c, beam, first, second };
  }
  it('pass under it only as one beam: of one section, and released at neither side', () => {
    const through = crossing(ipe, false);
    expect(read(through.c).members.find((m) => m.id === through.first)!.M).toBeGreaterThan(1);
    expect(chosen(through.c, 'shearTab', through.beam).state).toBe('designed');
    fresh();
    const two = crossing(heb, false), d = chosen(two.c, 'shearTab', two.beam);
    expect(d).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.shearTabMomentNoColumn' });
    expect([two.first, two.second]).toContain(d.unresolvedMoment!.member);
  });
  it('and one line alone passes: the moment of the other is not carried', () => {
    const c = node(0, 0, 3), ends = ([[2, 0, 3], [-2, 0, 3], [0, 2, 3], [0, -2, 3], [2, 2, 3]] as Point[]).map((p) => node(...p)), bars = ends.map((n) => bar(c, n, ipe));
    modelStore.updateElement(bars[4]!, { releaseI: free });
    for (const n of ends) modelStore.addSupport(n, 'fixed3d');
    push(c, 0, 0, -20); solve();
    expect(chosen(c, 'shearTab', bars[4]!)).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.shearTabMomentNoColumn' });
  });
});

describe('a base with two columns', () => {
  it('is not a verified pinned one while the second brings a moment', () => {
    // The first is let go at the foot; the second hangs 3 m with 10 kN at its end, held by a rigid beam.
    const foot = node(0, 0, 0), low = node(0, 0, -3), up = node(0, 0, 3), far = node(4, 0, 0);
    const first = bar(foot, up, heb), second = bar(foot, low, heb);
    bar(foot, far, ipe);
    modelStore.updateElement(first, { releaseI: free });
    for (const n of [up, far]) modelStore.addSupport(n, 'fixed3d');
    modelStore.addSupport(foot, 'pinned3d');
    push(low, 10, 0, 0); solve();
    expect(read(foot).members.map((m) => +m.M.toFixed(6))).toEqual([0, 30, 30]);
    expect(chosen(foot, 'basePinned', first)).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.basePinnedMoment', unresolvedMoment: { member: second, value: expect.closeTo(30, 5) } });
  });
});

describe('a member that states a section at its far end and is solved with one', () => {
  it('is joined at both with the section it is solved with', () => {
    const a = node(0, 0, 0), b = node(4, 0, 0), id = modelStore.addElement(a, b, 'truss');
    modelStore.updateElementSection(id, ipe); modelStore.updateElementMaterial(id, mid);
    modelStore.updateElement(id, { variableSection: { sectionJ: heb } } as never);
    modelStore.addSupport(a, 'fixed3d'); modelStore.addSupport(b, 'custom3d', undefined, { dofRestraints: { tx: false, ty: true, tz: true, rx: true, ry: true, rz: true } } as never);
    push(b, 10, 0, 0); solve();
    expect([a, b].map((n) => read(n).members[0]!.section!.name)).toEqual(['IPE 300', 'IPE 300']);
  });
});
