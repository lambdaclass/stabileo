/**
 * Joints that showed as verified with a moment nobody designed: the turn a flat model holds in
 * its own spring, a flat frame read lying down, and the joints that carry no moment. Every number
 * is by statics, or is what the solved frame gives its members.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { proposeAndSize, sizeTypology, type Typology, type TypologyDesign } from '../../connection/typology';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { historyStore } from '../history.svelte';
import { jointDesignStore } from '../joint-design.svelte';
import { typologyContext } from '../joint-typology';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';
import { planContext, workDrawings } from '../work-drawings';

beforeAll(async () => { await initSolver(); });
beforeEach(fresh);
afterEach(() => { uiStore.analysisMode = '3d'; });
function fresh() {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
}

const section = (family: 'IPE' | 'HEB', name: string): number => { const p = PROFILE_FAMILIES[family].find((q) => q.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
const steel = (): number => modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 78.5, fy: 275, fu: 430 } as never);
function bar(i: number, j: number, s: number, material: number): number {
  const id = modelStore.addElement(i, j, 'frame');
  modelStore.updateElementSection(id, s); modelStore.updateElementMaterial(id, material);
  return id;
}
const dead = (): number => modelStore.model.loadCases[0]!.id;
function solve(): void {
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  modelStore.addCombination('1.0D', [{ caseId: dead(), factor: 1 }]);
  const all = modelStore.solve3D(false, false, true), combos = modelStore.solveCombinations3D(false, false, true);
  if (!all || typeof all === 'string' || !combos || typeof combos === 'string') throw new Error(`${String(all)} ${String(combos)}`);
  resultsStore.setResults3D(all); publishCombinations3D(combos);
}
const ends = (node: number) => [...modelStore.elements.values()].filter((e) => e.nodeI === node || e.nodeJ === node).map((e) => e.id);
const read = (node: number) => typologyContext(node, ends(node))!;
const proposed = (node: number): TypologyDesign => {
  const r = proposeAndSize(read(node));
  if (!r.kind) throw new Error(r.reasonKey);
  jointDesignStore.set(node, { typology: { kind: r.kind, params: r.params, ...(r.mainId !== undefined ? { mainId: r.mainId } : {}) } });
  return jointDesignStore.designFor(node, ends(node)).typology!;
};
const chosen = (node: number, kind: Typology, main: number): TypologyDesign => sizeTypology(kind, read(node), main);
type Put = (node: number) => void;

describe('the turn held by the spring of a flat model', () => {
  /** A 4 m HEB 200 drawn flat, pushed 9 kN at its head: 36 kN·m at its foot if the foot holds it. */
  function column(put: Put, held = true) {
    const foot = modelStore.addNode(0, 0), head = modelStore.addNode(0, 4), id = bar(foot, head, section('HEB', 'HEB 200'), steel());
    put(foot);
    if (!held) modelStore.addSupport(head, 'rollerY');
    modelStore.addNodalLoad(head, held ? 9 : 0, -50, 0, dead());
    if (!held) modelStore.addDistributedLoad(id, -5, -5, undefined, undefined, dead());
    solve();
    return foot;
  }
  it('is in its base, and the base designed without it stays open', () => {
    for (const put of [(n) => modelStore.addSupport(n, 'spring', { kx: 1e6, ky: 1e6, kz: 1e6 }), (n) => modelStore.addSupport(n, 'pinned', { kz: 1e6 } as never)] as Put[]) {
      fresh();
      const foot = column(put), c = read(foot);
      expect(c.members[0]!.M).toBeCloseTo(36, 6);
      expect(c.support).toBe('fixed');
      expect(proposed(foot).kind).toBe('baseFixed');
      expect(chosen(foot, 'basePinned', c.members[0]!.id)).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.basePinnedMoment', unresolvedMoment: { member: c.members[0]!.id } });
    }
  });
  it('is not that of a spring about an axis the flat model does not turn about', () => {
    const foot = column((n) => modelStore.addSupport(n, 'pinned', { krx: 1e6 } as never), false), c = read(foot);
    expect(c.members[0]!.M).toBeCloseTo(0, 6);
    expect([c.support, proposed(foot).kind, proposed(foot).state]).toEqual(['pinned', 'basePinned', 'designed']);
  });
});

describe('a frame drawn flat and the same one standing', () => {
  /** HEB 200 columns of 3 m, an IPE 300 of 6 m with 30 kN/m, every joint rigid. */
  function portal(flat: boolean) {
    const at = (x: number, z: number) => (flat ? modelStore.addNode(x, z) : modelStore.addNode(x, 0, z)), mid = steel(), heb = section('HEB', 'HEB 200'), ipe = section('IPE', 'IPE 300');
    const feet = [0, 6].map((x) => at(x, 0)), heads = [0, 6].map((x) => at(x, 3)), columns = feet.map((n, i) => bar(n, heads[i]!, heb, mid)), beam = bar(heads[0]!, heads[1]!, ipe, mid);
    for (const n of feet) modelStore.addSupport(n, flat ? 'fixed' : 'fixed3d');
    if (flat) modelStore.addDistributedLoad(beam, -30, -30, undefined, undefined, dead()); else modelStore.addDistributedLoad3D(beam, 0, 0, -30, -30, undefined, undefined, dead());
    solve();
    return { feet, heads, columns, beam };
  }
  it('have the same joints', () => {
    const was = portal(false), upright = [...was.feet, ...was.heads].map((n) => ({ c: read(n), d: proposed(n) }));
    fresh();
    const now = portal(true), flat = [...now.feet, ...now.heads].map((n) => ({ c: read(n), d: proposed(n) }));
    expect(upright.map((j) => j.d.kind)).toEqual(['baseFixed', 'baseFixed', 'endPlate', 'endPlate']);
    flat.forEach((j, k) => {
      const u = upright[k]!;
      expect([j.d.kind, j.d.state, j.d.params, j.c.support]).toEqual([u.d.kind, u.d.state, u.d.params, u.c.support]);
      expect(j.c.members.map((m) => [m.kind, m.M])).toEqual(u.c.members.map((m) => [m.kind, expect.closeTo(m.M, 4)]));
      j.d.checks.forEach((c, i) => expect(c.ratio).toBeCloseTo(u.d.checks[i]!.ratio, 4));
    });
  });
  it('and the same pieces, each where the model has its joint', () => {
    const was = portal(false), upright = [...was.feet, ...was.heads].map((n) => proposed(n).parts);
    fresh();
    const now = portal(true);
    [...now.feet, ...now.heads].forEach((n, k) => {
      const parts = proposed(n).parts, close = (v: { x: number; y: number; z: number }) => ({ x: expect.closeTo(v.x, 6), y: expect.closeTo(v.z, 6), z: expect.closeTo(-v.y, 6) });
      expect(parts.length).toBeGreaterThan(0);
      expect(parts.map((p) => [p.kind, p.center, p.u, p.v])).toEqual(upright[k]!.map((p) => [p.kind, close(p.center), close(p.u), close(p.v)]));
    });
  });
});

describe('the sheets of a frame drawn flat', () => {
  it('show its corner as those of the same frame standing', () => {
    const sheet = (flat: boolean) => {
      fresh();
      const at = (x: number, z: number) => (flat ? modelStore.addNode(x, z) : modelStore.addNode(x, 0, z)), mid = steel(), heb = section('HEB', 'HEB 200'), foot = at(0, 0), head = at(0, 3), far = at(6, 3);
      bar(foot, head, heb, mid);
      const beam = bar(head, far, section('IPE', 'IPE 300'), mid);
      for (const n of [foot, far]) modelStore.addSupport(n, flat ? 'fixed' : 'fixed3d');
      if (flat) modelStore.addDistributedLoad(beam, -15, -15, undefined, undefined, dead()); else modelStore.addDistributedLoad3D(beam, 0, 0, -15, -15, undefined, undefined, dead());
      solve();
      expect(proposed(head)).toMatchObject({ kind: 'endPlate', state: 'designed' });
      return workDrawings(null, new Set(['joints']), planContext('en', 'A1')).get('joints')!.map((d) => [d.title, +d.width.toFixed(3), +d.height.toFixed(3), d.primitives.length]);
    };
    const standing = sheet(false);
    expect(standing.length).toBe(3);
    expect(sheet(true)).toEqual(standing);
  });
});

describe('a joint that carries no moment', () => {
  /** A 2 m IPE 300 with 30 kN at its tip, rigid on the middle of an HEB 300 girder: 60 kN·m at its root. */
  function cantilever(onGirder: boolean, load: [number, number, number]) {
    const mid = steel(), heb = section('HEB', 'HEB 300'), ends = (onGirder ? [[0, -2, 3], [0, 2, 3]] : [[0, 0, 0], [0, 0, 6]]).map((p) => modelStore.addNode(p[0]!, p[1]!, p[2]!));
    const node = modelStore.addNode(0, 0, 3), tip = modelStore.addNode(2, 0, 3);
    bar(ends[0]!, node, heb, mid); bar(node, ends[1]!, heb, mid);
    const beam = bar(node, tip, section('IPE', 'IPE 300'), mid);
    for (const n of ends) modelStore.addSupport(n, 'fixed3d');
    modelStore.addNodalLoad3D(tip, ...load, 0, 0, 0, dead());
    solve();
    return { node, beam };
  }
  it('is never verified with one, and says which', () => {
    for (const onGirder of [true, false]) {
      fresh();
      const c = cantilever(onGirder, [0, 0, -30]), d = chosen(c.node, 'shearTab', c.beam);
      expect(d).toMatchObject({ state: 'unresolved', unresolvedKey: `joint.typ.unresolved.shearTabMoment${onGirder ? 'NoColumn' : ''}`, unresolvedMoment: { member: c.beam, value: expect.closeTo(60, 6) } });
      expect([proposed(c.node).kind, proposed(c.node).state === 'unresolved']).toEqual(onGirder ? ['shearTab', true] : ['endPlate', false]);
    }
  });
  it('nor with one about the weak axis', () => {
    const c = cantilever(false, [0, 0.004, 0]), d = chosen(c.node, 'shearTab', c.beam);
    expect(read(c.node).members.find((m) => m.id === c.beam)!.Mw).toBeCloseTo(0.008, 8);
    expect(d).toMatchObject({ state: 'unresolved', unresolvedKey: 'joint.typ.unresolved.weakAxisMoment' });
  });
  it('a girder passing under it keeps its own moment, and a beam let go is joined by its web', () => {
    const mid = steel(), heb = section('HEB', 'HEB 300'), [a, node, b, far] = [[0, -3, 3], [0, 0, 3], [0, 3, 3], [6, 0, 3]].map((p) => modelStore.addNode(p[0]!, p[1]!, p[2]!)) as [number, number, number, number];
    bar(a, node, heb, mid); bar(node, b, heb, mid);
    const beam = bar(node, far, section('IPE', 'IPE 300'), mid), free = { my: true, mz: true, t: false };
    modelStore.updateElement(beam, { releaseI: free, releaseJ: free });
    for (const n of [a, b, far]) modelStore.addSupport(n, 'fixed3d');
    modelStore.addDistributedLoad3D(beam, 0, 0, -10, -10, undefined, undefined, dead());
    solve();
    expect(Math.max(...read(node).members.filter((m) => m.id !== beam).map((m) => m.M))).toBeGreaterThan(10);
    expect([proposed(node).kind, proposed(node).state, proposed(node).mainId]).toEqual(['shearTab', 'designed', beam]);
  });
  it('a beam let go beside a rigid one does not hide it', () => {
    const mid = steel(), heb = section('HEB', 'HEB 300'), ipe = section('IPE', 'IPE 300'), foot = modelStore.addNode(0, 0, 0), node = modelStore.addNode(0, 0, 3), far = modelStore.addNode(-4, 0, 3), tip = modelStore.addNode(2, 0, 3), free = { my: true, mz: true, t: false };
    bar(foot, node, heb, mid);
    const loose = bar(node, far, ipe, mid), rigid = bar(node, tip, ipe, mid);
    modelStore.updateElement(loose, { releaseI: free });
    modelStore.addSupport(foot, 'fixed3d'); modelStore.addSupport(far, 'fixed3d');
    modelStore.addNodalLoad3D(tip, 0, 0, -20, 0, 0, 0, dead());
    solve();
    expect(chosen(node, 'shearTab', loose)).toMatchObject({ state: 'unresolved', unresolvedMoment: { member: rigid, value: expect.closeTo(40, 6) } });
    expect([proposed(node).kind, proposed(node).mainId]).toEqual(['endPlate', rigid]);
  });
  it('a base turned about the weak axis of its column is a fixed one, and never a verified pinned one', () => {
    const foot = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 4), id = bar(foot, head, section('HEB', 'HEB 200'), steel());
    modelStore.addSupport(foot, 'fixed3d');
    modelStore.addNodalLoad3D(head, 0, 9, -50, 0, 0, 0, dead());
    solve();
    const m = read(foot).members[0]!;
    expect([m.M, m.Mw].map((v) => +v!.toFixed(6)).sort((a, b) => a - b)).toEqual([0, 36]);
    expect(chosen(foot, 'basePinned', id).state).toBe('unresolved');
    expect(proposed(foot)).toMatchObject({ kind: 'baseFixed', state: 'designed' });
  });
});
