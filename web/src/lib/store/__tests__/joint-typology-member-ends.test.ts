/**
 * What a joint reads of the end of a member that meets it: its section there, whether it is let go
 * there, and whether the support under it holds its moment. Every number is by statics.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import '../index';
import { proposeAndSize, type TypologyDesign } from '../../connection/typology';
import { PROFILE_FAMILIES, profileToSectionFull } from '../../data/steel-profiles';
import { initSolver } from '../../engine/wasm-solver';
import { publishCombinations3D } from '../active-results';
import { historyStore } from '../history.svelte';
import { jointDesignStore } from '../joint-design.svelte';
import { equalizeJointPlates, proposeAllJoints, typologyContext } from '../joint-typology';
import { modelStore } from '../model.svelte';
import { resultsStore } from '../results.svelte';
import { uiStore } from '../ui.svelte';

beforeAll(async () => { await initSolver(); });
beforeEach(() => {
  modelStore.clear(); historyStore.clear(); modelStore.setResultScopes(null); resultsStore.clear();
  for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
  uiStore.analysisMode = 'pro'; uiStore.includeSelfWeight = false;
});
afterEach(() => { uiStore.analysisMode = '3d'; });

const plates = (h: number): number => {
  const b = 0.2, tf = 0.015, tw = 0.008, web = h - 2 * tf;
  return modelStore.addSection({ name: `I ${h * 1000}`, shape: 'I', h, b, tf, tw, a: 2 * b * tf + web * tw, iy: (b * h ** 3 - (b - tw) * web ** 3) / 12, iz: (2 * tf * b ** 3 + web * tw ** 3) / 12, j: 5e-7 } as never);
};
const catalogue = (family: 'IPE' | 'HEB', name: string): number => { const p = PROFILE_FAMILIES[family].find((q) => q.name === name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
const steel = (): number => modelStore.addMaterial({ name: 'S275', e: 200000, nu: 0.3, rho: 78.5, fy: 275, fu: 430 } as never);
function bar(i: number, j: number, section: number, material: number): number {
  const id = modelStore.addElement(i, j, 'frame');
  modelStore.updateElementSection(id, section); modelStore.updateElementMaterial(id, material);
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
const member = (node: number, all: number[], id: number) => typologyContext(node, all)!.members.find((m) => m.id === id)!;
const sized = (node: number, all: number[]): TypologyDesign => { const d = proposeAndSize(typologyContext(node, all)!); if (!d.kind) throw new Error(d.reasonKey); return d; };

describe('the section of a member of variable depth, at the joint it meets', () => {
  /** A 4 m column, 250 mm deep at one end and 600 mm at the other, pushed 20 kN at its head: 80 kN·m at the base. */
  function column(down: boolean) {
    const mid = steel(), small = plates(0.25), deep = plates(0.6), foot = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 4);
    const id = down ? bar(head, foot, small, mid) : bar(foot, head, deep, mid);
    modelStore.updateElement(id, { variableSection: { sectionJ: down ? deep : small } } as never);
    modelStore.addSupport(foot, 'fixed3d');
    modelStore.addNodalLoad3D(head, 20, 0, -50, 0, 0, 0, dead());
    solve();
    return { foot, head, id };
  }
  it('is the one it has there, whichever way it was drawn', () => {
    for (const down of [false, true]) {
      modelStore.clear();
      const { foot, head, id } = column(down);
      expect(member(foot, [id], id).M).toBeCloseTo(80, 6);
      expect([member(foot, [id], id).section!.d, member(head, [id], id).section!.d], down ? 'drawn from its head' : 'drawn from its base').toEqual([600, 250]);
    }
  });
  it('and its base is the same base', () => {
    const [up, down] = [false, true].map((way) => { modelStore.clear(); const c = column(way); return sized(c.foot, [c.id]); });
    expect(down!.params).toEqual(up!.params);
    expect(down!.params.plateN!).toBeGreaterThan(600);
    down!.checks.forEach((c, i) => expect(c.ratio).toBeCloseTo(up!.checks[i]!.ratio, 6));
  });
  it('joints are alike by the sections they have at the node, and not by the one a bar starts with', () => {
    const mid = steel(), a = plates(0.25), b = plates(0.6);
    const [feet, mids, heads] = [0, 2, 4].map((z) => [0, 10].map((x) => modelStore.addNode(x, 0, z))) as [number[], number[], number[]];
    const lower = feet.map((n, i) => bar(n, mids[i]!, a, mid));
    mids.forEach((n, i) => bar(n, heads[i]!, b, mid));
    modelStore.updateElement(lower[0]!, { variableSection: { sectionJ: b } } as never);
    modelStore.addElement(heads[0]!, heads[1]!, 'truss');
    for (const n of feet) modelStore.addSupport(n, 'fixed3d');
    for (const [i, n] of heads.entries()) modelStore.addNodalLoad3D(n, 5, 0, -50, 0, 200 * i, 0, dead());
    solve();
    proposeAllJoints(mids);
    const params = () => mids.map((n) => jointDesignStore.choicesFor(n).typology!.params), before = params();
    expect(before[0]).not.toEqual(before[1]);
    equalizeJointPlates(mids);
    expect(params()).toEqual(before);
  });
});

describe('a beam let go at its end', () => {
  /** A 6 m beam with 10 kN/m between two columns held at their feet: 30 kN at each end, and no moment where it is let go. */
  function portal(release: { I?: boolean; J?: boolean }) {
    const mid = steel(), ipe = catalogue('IPE', 'IPE 300'), heb = catalogue('HEB', 'HEB 200'), feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0)), heads = [0, 6].map((x) => modelStore.addNode(x, 0, 3));
    const columns = feet.map((n, i) => bar(n, heads[i]!, heb, mid)), beam = bar(heads[0]!, heads[1]!, ipe, mid), free = { my: true, mz: false, t: false };
    modelStore.updateElement(beam, { ...(release.I ? { releaseI: free } : {}), ...(release.J ? { releaseJ: free } : {}) });
    for (const n of feet) modelStore.addSupport(n, 'fixed3d');
    modelStore.addDistributedLoad3D(beam, 0, 0, -10, -10, undefined, undefined, dead());
    solve();
    return { heads, columns, beam };
  }
  it('is joined by its web, and a beam that is not, by an end plate', () => {
    const p = portal({ I: true, J: true });
    for (const k of [0, 1]) {
      const m = member(p.heads[k]!, [p.columns[k]!, p.beam], p.beam);
      expect([m.released, Math.abs(m.M) < 1e-9]).toEqual([true, true]);
      expect(m.V).toBeCloseTo(30, 6);
      expect(sized(p.heads[k]!, [p.columns[k]!, p.beam]).kind).toBe('shearTab');
    }
    modelStore.clear();
    const r = portal({});
    for (const k of [0, 1]) { expect(member(r.heads[k]!, [r.columns[k]!, r.beam], r.beam).M).toBeGreaterThan(5); expect(sized(r.heads[k]!, [r.columns[k]!, r.beam]).kind).toBe('endPlate'); }
  });
  it('each end answers for itself', () => {
    for (const [release, kinds] of [[{ I: true }, ['shearTab', 'endPlate']], [{ J: true }, ['endPlate', 'shearTab']]] as const) {
      modelStore.clear();
      const p = portal(release);
      expect([0, 1].map((k) => sized(p.heads[k]!, [p.columns[k]!, p.beam]).kind)).toEqual(kinds);
    }
  });
  it('a release about the weak axis or in torsion leaves it a rigid joint in its plane', () => {
    const p = portal({});
    modelStore.updateElement(p.beam, { releaseI: { my: false, mz: true, t: false } });
    modelStore.solve3D(false, false, true);
    expect(member(p.heads[0]!, [p.columns[0]!, p.beam], p.beam).released).toBe(false);
  });
});

describe('a frame drawn flat, which is solved standing', () => {
  it('reads its hinges and its bases as they are solved', () => {
    const mid = steel(), ipe = catalogue('IPE', 'IPE 300'), heb = catalogue('HEB', 'HEB 200'), feet = [0, 6].map((x) => modelStore.addNode(x, 0)), heads = [0, 6].map((x) => modelStore.addNode(x, 3));
    const columns = feet.map((n, i) => bar(n, heads[i]!, heb, mid)), beam = bar(heads[0]!, heads[1]!, ipe, mid);
    modelStore.updateElement(beam, { releaseI: { my: false, mz: true, t: false } });
    modelStore.addSupport(feet[0]!, 'fixed'); modelStore.addSupport(feet[1]!, 'pinned');
    modelStore.addDistributedLoad(beam, -10, -10, undefined, undefined, dead());
    solve();
    expect([0, 1].map((k) => { const m = member(heads[k]!, [columns[k]!, beam], beam); return [m.released, Math.abs(m.M) > 1]; })).toEqual([[true, false], [false, true]]);
    expect(feet.map((n, k) => typologyContext(n, [columns[k]!])!.support)).toEqual(['fixed', 'pinned']);
  });
});

describe('the moment a support holds', () => {
  /** A 4 m column pushed 20 kN at its head: 80 kN·m at its foot wherever the support holds the turn about Y. */
  function onSupport(put: (foot: number) => void) {
    const id0 = modelStore.addNode(0, 0, 0), head = modelStore.addNode(0, 0, 4), id = bar(id0, head, catalogue('HEB', 'HEB 200'), steel());
    put(id0);
    modelStore.addNodalLoad3D(head, 20, 0, -50, 0, 0, 0, dead());
    solve();
    return { foot: id0, id };
  }
  const hold = { tx: true, ty: true, tz: true, rx: true, ry: true, rz: true };
  it('is in the base of a support stated by its restraints, as in that of a fixed one', () => {
    const f = onSupport((n) => { modelStore.addSupport(n, 'fixed3d'); }), fixed = sized(f.foot, [f.id]);
    expect(fixed.kind).toBe('baseFixed');
    modelStore.clear();
    const c = onSupport((n) => { modelStore.addSupport(n, 'custom3d', undefined, { dofRestraints: hold } as never); }), custom = sized(c.foot, [c.id]);
    expect(member(c.foot, [c.id], c.id).M).toBeCloseTo(80, 6);
    expect([custom.kind, custom.params]).toEqual(['baseFixed', fixed.params]);
  });
  it('is in the base of a plane pin placed in space, which is solved without turning about the level axes', () => {
    const mid = steel(), heb = catalogue('HEB', 'HEB 200'), feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0)), heads = [0, 6].map((x) => modelStore.addNode(x, 0, 4));
    const columns = feet.map((n, i) => bar(n, heads[i]!, heb, mid)); modelStore.addElement(heads[0]!, heads[1]!, 'truss');
    modelStore.addSupport(feet[0]!, 'pinned'); modelStore.addSupport(feet[1]!, 'fixed3d');
    bar(heads[0]!, modelStore.addNode(0, 4, 4), heb, mid); modelStore.addSupport(modelStore.addNode(0, 4, 0), 'fixed3d'); bar(6, 5, heb, mid);
    modelStore.addNodalLoad3D(heads[0]!, 20, 0, -50, 0, 0, 0, dead());
    solve();
    const base = typologyContext(feet[0]!, [columns[0]!])!;
    expect(base.members[0]!.M).toBeGreaterThan(5);
    expect(base.support).toBe('fixed');
  });
  it('a support that lets it turn is a pinned base', () => {
    const mid = steel(), heb = catalogue('HEB', 'HEB 200'), feet = [0, 6].map((x) => modelStore.addNode(x, 0, 0)), heads = [0, 6].map((x) => modelStore.addNode(x, 0, 3));
    const columns = feet.map((n, i) => bar(n, heads[i]!, heb, mid)); bar(heads[0]!, heads[1]!, heb, mid);
    modelStore.addSupport(feet[0]!, 'pinned3d');
    modelStore.addSupport(feet[1]!, 'custom3d', undefined, { dofRestraints: { ...hold, ry: false } } as never);
    modelStore.addNodalLoad3D(heads[0]!, 10, 0, -50, 0, 0, 0, dead());
    solve();
    expect(typologyContext(feet[0]!, [columns[0]!])!.support).toBe('pinned');
    expect(member(feet[1]!, [columns[1]!], columns[1]!).M).toBeCloseTo(0, 6);
  });
});
