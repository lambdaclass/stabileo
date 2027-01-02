import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { publishCombinations3D } from '../../store/active-results';
import { typologyContext } from '../../store/joint-typology';
import { insertFragment } from '../../model/edit/transformed-copy';
import { initSolver } from '../../engine/wasm-solver';
import { rotation, translation, type Affine } from '../../model/edit/affine';
import { FrameBuilder } from '../../pro/library/frame-builder';
import { stageRecipe } from '../../pro/library/install';
import { exampleShed, exampleSteel } from '../examples-steel';
import { add, dot, sub, type Vec3 } from '../solids';
import { steelClashes } from '../steel/clash';
import { contextAt } from '../steel/design';
import { along, wallsOfBar, type Plate } from '../steel/fab';
import { barWeight, cutLength, partsWeight } from '../steel/figures';
import { steelLook, ALL } from '../steel/look';
import { steelCells, steelMesh } from '../steel/mesh';
import { buildSteel } from '../steel/model';
import type { SteelJoint, SteelModel } from '../steel/types';

type P = [number, number, number];
const tr = (k: string) => k;
function put(build: (b: FrameBuilder) => Parameters<FrameBuilder['fragment']>[0], at: Affine = translation([0, 0, 0])): number[] {
  const b = new FrameBuilder(), profiles = build(b), before = new Set(modelStore.elements.keys());
  insertFragment(b.fragment(profiles), [at], { withSupports: true, withLoads: true });
  modelStore.refreshCanonicalSections();
  return [...modelStore.elements.keys()].filter((id) => !before.has(id));
}
const free = { x: false, y: false, z: false, mx: false, my: true, mz: false };
const pinBoth = (id: number) => modelStore.updateElement(id, { releaseI: { ...modelStore.elements.get(id)!.releaseI, ...free }, releaseJ: { ...modelStore.elements.get(id)!.releaseJ, ...free } } as never);
const clear = () => { modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro'; };
const kinds = (m: SteelModel) => { const n: Record<string, number> = {}; for (const j of m.joints) n[j.kind] = (n[j.kind] ?? 0) + 1; return n; };
const solve = () => { const r = modelStore.solveCombinations3D(false, false, true); if (!r || typeof r === 'string') throw new Error(String(r)); publishCombinations3D(r as never); };

/** The plates a bolt goes through: those its line crosses inside their outline, within what it holds together. */
function plies(j: SteelJoint, m: SteelModel, k: number): Array<{ hole: boolean }> {
  const b = j.bolts[k]!, list: Plate[] = [...j.parts.filter((p) => p.kind !== 'grout'), ...[...j.bars, ...(j.on ? [j.on] : [])].flatMap((id) => wallsOfBar(m.bars.get(id)!))], got: Array<{ hole: boolean }> = [];
  for (const p of list) {
    const c = dot(b.n, p.n);
    if (Math.abs(c) < 0.9) continue;
    const s = dot(sub(p.o, b.at), p.n) / c;
    if (Math.abs(s) > b.grip / 2 + 0.002) continue;
    const q = sub(along(b.at, [b.n, s]), p.o), x = dot(q, p.u), y = dot(q, p.v), ring = p.outline;
    let inside = false;
    for (let i = 0, l = ring.length - 1; i < ring.length; l = i++) { const [ax, ay] = ring[i]!, [bx, by] = ring[l]!; if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) inside = !inside; }
    if (inside) got.push({ hole: p.bores.some((o) => Math.hypot(o.at[0] - x, o.at[1] - y) < 0.0015 && o.d >= b.d) });
  }
  return got;
}

beforeEach(clear);

describe('the steel of a model as it is built', () => {
  it.each([['shed', () => exampleShed(tr)], ['building', () => exampleSteel(tr)]])('every meeting of the example %s has its joint, and no two pieces take the same place', async (_, build) => {
    await build();
    const m = buildSteel(), at = new Map<number, number>();
    expect(m.left).toEqual([]);
    for (const b of m.bars.values()) for (const n of b.nodes) at.set(n, (at.get(n) ?? 0) + 1);
    const held = new Set(m.joints.map((j) => j.node));
    expect([...at].filter(([n, k]) => k > 1 && !held.has(n))).toEqual([]);
    expect(steelClashes(m)).toEqual([]);
  });

  it('a bolt goes through two pieces at least, and each of them has its hole', async () => {
    for (const build of [() => exampleShed(tr), () => exampleSteel(tr)]) {
      clear(); await build();
      const m = buildSteel(), wrong: string[] = [];
      for (const j of m.joints) j.bolts.forEach((b, k) => {
        if (b.anchor) return;
        const p = plies(j, m, k);
        if (p.length < 2 || p.some((q) => !q.hole)) wrong.push(`${j.kind} ${j.id} ${k}: ${p.length} ${p.filter((q) => !q.hole).length}`);
      });
      expect(wrong.slice(0, 8)).toEqual([]);
    }
  });

  it('weighs what the bars weigh, but for what is cut and what joins them', async () => {
    await exampleSteel(tr);
    const m = buildSteel(), cut = [...m.bars.values()].reduce((t, b) => t + barWeight(b), 0);
    const axis = [...modelStore.elements.values()].reduce((t, e) => { const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!; return t + Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) * modelStore.sections.get(e.sectionId)!.a * 78.5; }, 0);
    expect(cut).toBeLessThan(axis);
    expect(cut).toBeGreaterThan(axis * 0.93);
    const plates = m.joints.reduce((t, j) => t + partsWeight(j), 0);
    expect(plates).toBeGreaterThan(cut * 0.01);
    expect(plates).toBeLessThan(cut * 0.15);
  });

  it('is the same building wherever it stands and whichever way it looks', () => {
    const shed = (at: Affine) => { clear(); put((b) => {
      for (const y of [0, 6]) { b.support([0, y, 0], 'fixed'); b.support([8, y, 0], 'fixed'); b.member([0, y, 0], [0, y, 5], 'column'); b.member([8, y, 0], [8, y, 5], 'column'); b.run([[0, y, 5], [4, y, 5], [8, y, 5]], 'beam'); }
      b.member([4, 0, 5], [4, 6, 5], 'purlin', true); b.member([0, 0, 5], [0, 6, 5], 'purlin', true); b.member([0, 0, 0], [0, 6, 5], 'bracing', true); b.member([0, 6, 0], [0, 0, 5], 'bracing', true);
      return { column: 'HEB 200', beam: 'IPE 300', purlin: 'IPE 200', bracing: 'L 64x64x6.4' };
    }, at); return buildSteel(); };
    const figures = (m: SteelModel) => ({ kinds: kinds(m), bolts: m.joints.reduce((t, j) => t + j.bolts.length, 0), clashes: steelClashes(m).length, weight: +[...m.bars.values()].reduce((t, b) => t + barWeight(b), 0).toFixed(4), plates: +m.joints.reduce((t, j) => t + partsWeight(j), 0).toFixed(2) });
    const here = figures(shed(translation([0, 0, 0])));
    expect(here.bolts).toBeGreaterThan(20);
    expect(figures(shed(translation([137, -52, 9])))).toEqual(here);
    for (const turn of [30, 90, 200]) expect(figures(shed(rotation([0, 0, 0], [0, 0, 1], turn)))).toEqual(here);
  });
});

describe('who goes on and who stops', () => {
  const corner = (deep: string, pinned: boolean) => { const ids = put((b) => { b.support([0, 0, 0], 'fixed'); b.run([[0, 0, 0], [0, 0, 3], [0, 0, 6]], 'column'); b.member([0, 0, 3], [5, 0, 3], 'beam'); return { column: 'HEB 300', beam: deep }; }); if (pinned) pinBoth(ids[2]!); return ids; };
  it('a rigid beam stops at the flange of the column with an end plate, and the column goes on', () => {
    const ids = corner('IPE 400', false), m = buildSteel(), j = m.joints.find((q) => q.kind === 'endPlate')!, column = m.bars.get(j.on!)!, beam = m.bars.get(j.bars[0]!)!;
    expect(column.elements.sort()).toEqual([ids[0], ids[1]].sort());
    expect(cutLength(column)).toBeGreaterThan(5.9);
    expect(5 - cutLength(beam)).toBeCloseTo(0.15 + j.parts.find((p) => p.kind === 'plate')!.t, 3);
  });
  it('a pinned one is held by its web alone, and stops clear of the flange', () => {
    corner('IPE 400', true);
    const m = buildSteel(), j = m.joints.find((q) => q.node !== null && q.kind === 'finPlate')!, beam = m.bars.get(j.bars[0]!)!, gap = 5 - 0.15 - cutLength(beam);
    expect(gap).toBeGreaterThan(0.005); expect(gap).toBeLessThan(0.03);
    expect(j.bolts.every((b) => Math.abs(b.n[2]) < 1e-9 && Math.abs(b.n[0]) < 1e-9)).toBe(true);
  });
  it('a bar drawn rigid that its web holds is said to be one the calculation took otherwise', () => {
    put((b) => { b.support([0, 0, 0], 'fixed'); b.support([8, 0, 0], 'fixed'); b.run([[0, 0, 0], [4, 0, 0], [8, 0, 0]], 'beam'); b.member([4, 0, 0], [4, 5, 0], 'purlin'); return { beam: 'IPE 400', purlin: 'IPE 300' }; });
    expect(buildSteel().joints.find((j) => j.kind === 'finPlate')?.why).toBe('rigidAsPinned');
  });
  it('a meeting with no detail is open and draws nothing', () => {
    put((b) => { b.support([0, 0, 0], 'fixed'); b.run([[0, 0, 0], [4, 0, 0], [8, 0, 0]], 'beam'); b.member([4, 0, 0], [6.4, 1.2, 0], 'purlin'); return { beam: 'IPE 400', purlin: 'IPE 300' }; });
    const j = buildSteel().joints.find((q) => q.node !== null && q.why === 'skew')!;
    expect(j.state).toBe('open'); expect(j.parts.length + j.bolts.length + j.welds.length).toBe(0);
  });
});

describe('a purlin on its portal', () => {
  const roof = () => put((b) => { for (const y of [0, 5]) { b.support([0, y, 0], 'fixed'); b.support([6, y, 0], 'fixed'); b.run([[0, y, 0], [3, y, 0], [6, y, 0]], 'beam'); } b.member([3, 0, 0], [3, 5, 0], 'purlin'); return { beam: 'IPE 300', purlin: 'Pentaka C 200x80x30x2' }; });
  const lift = (m: SteelModel) => { const j = m.joints.filter((q) => q.kind === 'seat'); return { j, b: m.bars.get(j[0]!.bars[0]!)! }; };
  it('is drawn over it and left open while the model does not say so', () => {
    roof();
    const { j, b } = lift(buildSteel());
    expect(j.length).toBe(2);
    expect(j.every((q) => q.state === 'open' && q.why === 'sideNotStated')).toBe(true);
    expect(b.move[2]).toBeCloseTo(0.15 + 0.1, 3);
  });
  it('goes to the side it is told, and follows the depth of what carries it', () => {
    const ids = roof(), purlin = ids[4]!;
    Object.assign(modelStore.elements.get(purlin)!, { seat: { toward: [0, 0, -1] } });
    const under = lift(buildSteel());
    expect(under.b.move[2]).toBeCloseTo(-0.25, 3);
    expect(under.j.some((q) => q.why === 'sideNotStated')).toBe(false);
  });
});

describe('one joint for the drawing and for the check', () => {
  it('reads a node as PRO does', async () => {
    await exampleSteel(tr); solve();
    expect(buildSteel().joints.some((j) => j.state === 'unread')).toBe(false);
    let n = 0;
    for (const node of modelStore.nodes.keys()) {
      const ids = [...modelStore.elements.values()].filter((e) => e.nodeI === node || e.nodeJ === node).map((e) => e.id), pro = typologyContext(node, ids);
      if (!pro) continue;
      n++;
      const plain = (c: ReturnType<typeof contextAt>) => ({ ...c, members: c.members.map(({ released: _, ...q }) => q) });
      expect(plain(contextAt(node, ids))).toEqual(plain(pro));
    }
    expect(n).toBeGreaterThan(40);
  });
  it('has no state of its own until it is calculated, and then says how far each one goes or why it does not say', async () => {
    await exampleSteel(tr);
    expect(buildSteel().joints.some((j) => j.state === 'holds' || j.state === 'over')).toBe(false);
    solve();
    const m = buildSteel(), plates = m.joints.filter((j) => j.kind === 'endPlate' || j.kind === 'base' || j.kind === 'finPlate' || j.kind === 'knee');
    expect(plates.filter((j) => j.state === 'holds').length).toBeGreaterThan(190);
    for (const j of plates) {
      if (j.state === 'unresolved') expect([j.reason !== undefined || j.why !== undefined, j.ratio]).toEqual([true, undefined]);
      else { expect(j.state).toBe(j.ratio! <= 1 ? 'holds' : 'over'); expect(j.ratio!).toBeGreaterThan(0.02); expect(j.ratio === 1).toBe(false); }
    }
    expect(steelClashes(m)).toEqual([]);
  });
  it.each([['shed', exampleShed], ['building', exampleSteel]])('the calculated %s has no two pieces in the same place, and no plate thicker than a bigger bolt would leave it', async (which, open) => {
    await open(tr); solve();
    const m = buildSteel();
    expect(steelClashes(m)).toEqual([]);
    expect([...new Set(m.joints.filter((j) => j.state !== 'holds').map((j) => `${j.kind} ${j.state}`))].sort()).toEqual(which === 'shed' ? ['base unresolved'] : []);
    expect(new Set(m.joints.filter((j) => j.kind === 'base' && j.state !== 'holds').map((j) => j.reason))).toEqual(new Set(which === 'shed' ? ['joint.typ.unresolved.baseUplift'] : []));
    expect(Math.max(...m.joints.flatMap((j) => j.parts.filter((p) => p.kind !== 'grout').map((p) => p.t)))).toBeLessThan(0.0351);
  });
  it('two braces that cross are checked in tension at the hole of their bolt', async () => {
    await exampleSteel(tr);
    expect([...new Set(buildSteel().joints.filter((j) => j.kind === 'crossing').map((j) => j.state))]).toEqual(['unread']);
    solve();
    const m = buildSteel(), made = m.joints.filter((j) => j.kind === 'crossing'), per = [...resultsStore.perCombo3D.values()];
    expect(made.length).toBe(8);
    for (const j of made) {
      const used = j.bars.flatMap((id) => m.bars.get(id)!.elements).map((id) => {
        const e = modelStore.elements.get(id)!, q = modelStore.sections.get(e.sectionId)!, { fy, fu } = modelStore.materials.get(e.materialId)!, A = q.a! * 1e6;
        const N = Math.max(...per.map((r) => Math.abs(r.elementForces.find((f) => f.elementId === id)!.nStart)));
        return (N * 1000) / Math.min(0.9 * fy! * A, 0.75 * (fu ?? 370) * (A - 18 * q.t! * 1000));
      });
      expect(j.ratio).toBeCloseTo(Math.max(...used), 3);
      expect(j.state).toBe('holds');
      for (const id of j.bars) { const b = m.bars.get(id)!, [bolt] = j.bolts, hole = b.bores.find((h) => Math.hypot(...sub(h.at, bolt!.at)) < 0.05)!, d = sub(hole.at, b.a); expect([dot(d, b.y) - b.profile.y0, dot(d, b.z) - b.profile.z0].some((v, i) => Math.abs(v - [b.profile.y1 - b.profile.y0, b.profile.z1 - b.profile.z0][i]! / 2) < 1e-4)).toBe(true); }
    }
  });
  it('a moment across a bar is answered by the joint it goes through, and by the plate of a brace only where there is no other', async () => {
    await initSolver();
    const nodeAt = (q: P) => [...modelStore.nodes.values()].find((n) => Math.hypot(...sub([n.x, n.y, n.z ?? 0], q)) < 1e-6)!.id;
    const states = (q: P) => Object.fromEntries(buildSteel().joints.filter((j) => j.node === nodeAt(q)).map((j) => [j.kind, j.reason === 'joint.typ.unresolved.weakAxisMoment' ? 'across' : j.state]));
    const run = (loaded: P, mz: number) => {
      for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
      const d = modelStore.model.loadCases[0]!.id;
      modelStore.addNodalLoad3D(nodeAt(loaded), 0, 0, -20, 0, 0, mz, d);
      modelStore.addCombination('1.0D', [{ caseId: d, factor: 1 }]);
      solve();
    };
    const sizes = { column: 'HEB 200', beam: 'IPE 300', bracing: 'L 76x76x6.4' };
    put((b) => { for (const x of [0, 6]) { b.support([x, 0, 0], 'fixed'); b.member([x, 0, 0], [x, 0, 4], 'column'); } b.support([0, 4, 0], 'fixed'); b.member([0, 0, 4], [3, 0, 4], 'beam'); b.member([3, 0, 4], [6, 0, 4], 'beam'); b.member([0, 0, 4], [0, 4, 0], 'bracing', true); return sizes; });
    run([0, 0, 4], 8);
    expect(states([0, 0, 4])).toEqual({ knee: 'across', gusset: 'holds' });
    clear();
    put((b) => { b.support([0, 0, 0], 'fixed'); b.support([0, 0, 3], 'fixed'); b.member([0, 0, 0], [3, 0, 0], 'beam'); b.member([3, 0, 0], [0, 0, 3], 'bracing', true); return sizes; });
    run([3, 0, 0], 8);
    expect(states([3, 0, 0])).toEqual({ gusset: 'across' });
  });
  it('no loads on the combinations is no verification', async () => {
    await exampleSteel(tr);
    modelStore.adoptAnalysis({ selfWeight: [] });
    for (const l of [...modelStore.loads]) modelStore.removeLoad((l.data as { id: number }).id);
    solve();
    expect(buildSteel().joints.some((j) => j.state === 'holds')).toBe(false);
  });
  it('a bar let go across its web is still a rigid joint in its plane', async () => {
    await exampleSteel(tr);
    const before = buildSteel().joints.map((j) => j.kind).sort(), one = [...modelStore.elements.values()].find((e) => !e.releaseI?.my && !e.releaseI?.mz && e.type === 'frame')!;
    modelStore.updateElement(one.id, { releaseI: { my: false, mz: true, t: false } });
    expect(buildSteel().joints.map((j) => j.kind).sort()).toEqual(before);
  });
  it('a tapered bar is joined with the depth it has where it meets', async () => {
    await exampleShed(tr);
    const m = buildSteel(), knee = m.joints.find((j) => j.kind === 'knee')!, apex = m.joints.find((j) => j.kind === 'apex')!, high = (j: SteelJoint) => { const ys = j.parts[0]!.outline.map((q) => q[1]); return Math.max(...ys) - Math.min(...ys); };
    expect(high(knee)).toBeGreaterThan(0.79);
    expect(high(apex)).toBeLessThan(0.6);
  });
});

describe('the search for clashes', () => {
  const two = (z: number) => put((b) => { b.support([0, 0, 0], 'fixed'); b.support([3, -3, z], 'fixed'); b.member([0, 0, 0], [6, 0, 0], 'beam'); b.member([3, -3, z], [3, 3, z], 'purlin'); return { beam: 'IPE 300', purlin: 'IPE 200' }; });
  it.each([[0.2, 0.05], [0.24, 0.01]])('finds two beams %s m apart, %s m one in the other', (z, over) => {
    two(z);
    const c = steelClashes(buildSteel());
    expect(c.length).toBe(1);
    expect(c[0]!.depth).toBeLessThanOrEqual(over + 1e-9); expect(c[0]!.depth).toBeGreaterThan(over * 0.8);
    expect(Math.hypot(...sub(c[0]!.at, [3, 0, 0.15] as Vec3))).toBeLessThan(0.15);
  });
  it('lets by what touches and what is apart', () => { two(0.25); expect(steelClashes(buildSteel())).toEqual([]); clear(); two(0.5); expect(steelClashes(buildSteel())).toEqual([]); });
});

describe('what a whole structure costs to draw', () => {
  it('stays within what a phone draws, for a building of three thousand bars', () => {
    put((b) => {
      const xs = Array.from({ length: 11 }, (_, i) => i * 6), ys = Array.from({ length: 7 }, (_, i) => i * 6), zs = Array.from({ length: 13 }, (_, i) => i * 3.5);
      for (const x of xs) for (const y of ys) { b.support([x, y, 0], 'fixed'); b.run(zs.map((z): P => [x, y, z]), 'column'); }
      for (const z of zs.slice(1)) { for (const y of ys) for (let i = 1; i < xs.length; i++) b.member([xs[i - 1]!, y, z], [xs[i]!, y, z], 'beam'); for (const x of xs) for (let i = 1; i < ys.length; i++) b.member([x, ys[i - 1]!, z], [x, ys[i]!, z], 'purlin'); }
      return { column: 'HEB 300', beam: 'IPE 360', purlin: 'IPE 300' };
    });
    expect(modelStore.elements.size).toBeGreaterThan(2400);
    const m = buildSteel(), mesh = steelMesh(m, steelLook({ colours: 'part', picked: '', laid: new Set() } as never)), cells = steelCells(m, ALL as never), bytes = mesh.position.byteLength + mesh.normal.byteLength + mesh.colour.byteLength + mesh.edges.byteLength + cells.reduce((t, c) => t + c.hex.byteLength + c.shank.byteLength + c.welds.byteLength + c.weldNormals.byteLength, 0), bolts = m.joints.reduce((t, j) => t + j.bolts.length, 0);
    expect(bolts).toBeGreaterThan(12000);
    expect(mesh.position.length / 9).toBeLessThan(900_000);
    expect(bytes / 1e6).toBeLessThan(160);
    expect(2 + cells.length * 3).toBeLessThan(500);
  });
  it('no piece is drawn with a number that is none', () => {
    for (const id of ['pro-conveyor-gallery', 'pro-sawtooth-shed', 'pro-shed-cold-formed']) {
      clear(); stageRecipe(id, false)();
      const m = buildSteel(), mesh = steelMesh(m, steelLook({ colours: 'state', picked: '', laid: new Set() } as never));
      expect(mesh.position.every(Number.isFinite)).toBe(true); expect(mesh.normal.every(Number.isFinite)).toBe(true);
      expect(m.joints.flatMap((j) => j.bolts).every((b) => add(b.at, b.n).every(Number.isFinite))).toBe(true);
    }
  });
});
