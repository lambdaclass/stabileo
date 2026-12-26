import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../../../store';
import { runGlobalSolve } from '../../../../engine/live-calc';
import { initSolver } from '../../../../engine/wasm-solver';
import { applyChanges } from '../apply';
import { memberRuns } from '../runs';

type Rows = Array<[number, Record<string, any>]>;
interface Snap { nodes: Rows; elements: Rows; sections: Rows; materials: Rows; supports: Rows; loads: Array<{ type: string; data: Record<string, any> }> }
type P = [number, number, number];

beforeAll(async () => { await initSolver(); });

const base = (space: boolean) => ({
  analysisMode: space ? 'pro' : '2d', name: 'x', nodes: [], elements: [], supports: [], loads: [], sections: [],
  materials: [[1, { id: 1, name: 'A36', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }]],
  loadCases: [{ id: 1, type: 'D', name: 'D' }, { id: 2, type: 'L', name: 'L' }, { id: 3, type: 'W', name: 'W' }], combinations: [{ id: 4, name: 'C', factors: [1, 2, 3].map((caseId) => ({ caseId, factor: 1 })) }],
});
const edit = (snap: unknown, ...changes: unknown[]) => { const r = applyChanges(snap as never, changes); return { ...r, snap: r.snapshot as unknown as Snap }; };

/** A Pratt truss of 12 m by 1.5 m on the XZ plane (the plane itself in 2D), its bottom chord at z0. */
function truss(space: boolean, { z0 = 0, supports = true, more = [] as unknown[] } = {}): Snap {
  const pt = (x: number, z: number) => (space ? [x, 0, z0 + z] : [x, z0 + z]);
  const bar = (a: number[], b: number[], section: string, type = 'truss') => ({ from: pt(a[0]!, a[1]!), to: pt(b[0]!, b[1]!), section, type: space ? 'frame' : type });
  const held3d = space ? { type: 'custom3d', dofRestraints: { tx: true, ty: true, tz: true, rx: true, ry: false, rz: false }, dofFrame: 'global' } : { type: 'pinned' };
  const k = [0, 1, 2, 3, 4, 5], data = [
    ...k.flatMap((i) => [bar([2 * i, 0], [2 * i + 2, 0], 'IPE 140', 'frame'), bar([2 * i, 1.5], [2 * i + 2, 1.5], 'IPE 140', 'frame')]),
    ...[...k, 6].map((i) => bar([2 * i, 0], [2 * i, 1.5], 'L 60x60x6')),
    ...k.map((i) => (i < 3 ? bar([2 * i, 1.5], [2 * i + 2, 0], 'L 60x60x6') : bar([2 * i, 0], [2 * i + 2, 1.5], 'L 60x60x6'))),
  ];
  const held = supports ? [
    { do: 'add', what: 'support', data: { node: pt(0, 0), ...held3d } },
    { do: 'add', what: 'support', data: { node: pt(12, 0), ...held3d } },
  ] : [];
  return edit(base(space), { do: 'add', what: 'member', data }, ...held, ...more).snap;
}
const pos = (s: Snap, id: number): P => { const [, n] = s.nodes.find(([k]) => k === id)!; return [n.x, n.y, n.z ?? 0]; };
const near = (s: Snap, p: number[]) => s.nodes.find(([, n]) => Math.hypot(n.x - p[0]!, n.y - p[1]!, (n.z ?? 0) - (p[2] ?? 0)) < 1e-6)![0];
async function reactions(s: Snap, space: boolean): Promise<Map<number, number[]>> {
  uiStore.analysisMode = space ? 'pro' : '2d';
  modelStore.clear();
  resultsStore.clear();
  modelStore.restore(s as never);
  if (!space) uiStore.drawPlane2D = 'xy';
  const r = await runGlobalSolve();
  expect(r, JSON.stringify((r as { error?: unknown }).error ?? '')).toMatchObject({ ok: true });
  if (space) return new Map([...resultsStore.perCase3D].map(([id, c]) => [id, c.reactions.reduce((a, x) => [a[0]! + x.fx, a[1]! + x.fz, a[2]! + x.fz * modelStore.nodes.get(x.nodeId)!.x], [0, 0, 0])]));
  return new Map([...resultsStore.perCase].map(([id, c]) => [id, c.reactions.reduce((a, x) => [a[0]! + x.rx, a[1]! + x.rz, a[2]! + x.rz * modelStore.nodes.get(x.nodeId)!.x], [0, 0, 0])]));
}
const REPLACE = { do: 'replace', what: 'member', where: { part: 'truss' }, data: { section: 'IPE 400' } };

describe.each([['in space', true], ['in the plane', false]] as const)('a truss on its own supports, %s', (_n, space) => {
  const p = (x: number, z: number) => (space ? [x, 0, z] : [x, z]);

  it('is one beam on those supports, with every load of its chords and its nodes', async () => {
    const s = truss(space), members = new Map(s.elements), bottom = [...members].filter(([, e]) => pos(s, e.nodeI)[space ? 2 : 1] === 0 && pos(s, e.nodeJ)[space ? 2 : 1] === 0).map(([id]) => id);
    const top = [...members].filter(([, e]) => pos(s, e.nodeI)[space ? 2 : 1] === 1.5 && pos(s, e.nodeJ)[space ? 2 : 1] === 1.5).map(([id]) => id);
    const down = space ? { type: 'distributed3d', qZI: -4, qZJ: -4, frame: 'global' } : { type: 'distributed', qI: -4, qJ: -4, isGlobal: true };
    const ceiling = space ? { type: 'distributed3d', qZI: -1, qZJ: -3, frame: 'global' } : { type: 'distributed', qI: -1, qJ: -3, isGlobal: true };
    const hung = space ? { type: 'pointOnElement3d', a: 0.7, pz: -5, frame: 'global' } : { type: 'pointOnElement', a: 0.7, p: -5, isGlobal: true };
    const { type: t1, ...d1 } = down, { type: t2, ...d2 } = ceiling, { type: t3, ...d3 } = hung;
    const loaded = edit(s,
      { do: 'add', what: 'load', data: { type: t1, case: 1, ...d1, member: top[1] } },
      { do: 'add', what: 'load', data: { type: t2, case: 2, ...d2, member: bottom[2] } },
      { do: 'add', what: 'load', data: { type: t3, case: 2, ...d3, member: bottom[4] } },
      { do: 'add', what: 'load', data: { type: space ? 'nodal3d' : 'nodal', case: 3, node: near(s, p(4, 0)), fx: 3, fz: -7 } }).snap;
    const before = await reactions(loaded, space), { snap, notes } = edit(loaded, REPLACE), after = await reactions(snap, space);
    expect(notes.lostLoads).toBe(0);
    expect(snap.elements.length).toBe(6);
    expect(memberRuns(snap as never, snap.elements.map(([id]) => id), space).map((r) => r.length)).toEqual([12]);
    expect(snap.supports.map(([, x]) => pos(snap, x.nodeId).map((v) => +v.toFixed(6)))).toEqual([p(0, 1.5), p(12, 1.5)].map((q) => (space ? q : [...q, 0])));
    expect([...before.keys()].sort()).toEqual([1, 2, 3]);
    for (const id of [2, 3]) after.get(id)!.forEach((v, k) => expect(v, `case ${id}, ${['horizontal', 'vertical', 'moment'][k]}`).toBeCloseTo(before.get(id)![k]!, 3));
  });

  it('of variable depth, deep at midspan', () => {
    const { snap, notes } = edit(truss(space), { do: 'replace', what: 'member', where: { part: 'truss' }, data: { taper: { stations: [{ at: 0, section: { shape: 'I', h: 0.35, b: 0.2, tw: 0.006, tf: 0.012 } }, { at: 0.5, h: 0.7 }, { at: 1, h: 0.35 }] } } });
    expect(notes.tapered).toBe(1);
    const depth = new Map<number, number>(), h = (id: number) => snap.sections.find(([k]) => k === id)![1].h;
    for (const [, e] of snap.elements) { depth.set(pos(snap, e.nodeI)[0], h(e.sectionId)); depth.set(pos(snap, e.nodeJ)[0], h(e.variableSection.sectionJ)); }
    for (const [x, d] of depth) expect(d, `at ${x} m`).toBeCloseTo(0.35 + (0.35 * (6 - Math.abs(x - 6))) / 6, 3);
  });

  it('of which only the chords are picked, keeps its web and gets new chords joined to it', () => {
    const s = truss(space);
    const r = edit(s, { ...REPLACE, where: { section: 'IPE 140' } }).snap;
expect(r.elements.length).toBe(s.elements.length);
    expect(r.nodes.length).toBe(s.nodes.length);
    expect(r.elements.filter(([, e]) => r.sections.find(([k]) => k === e.sectionId)![1].name === 'IPE 400').length).toBe(12);
  });
});

describe('what hangs from a truss that becomes one beam', () => {
  it('a beam on its bottom chord stops the change, with what to do about it', () => {
    const s = truss(true, { more: [{ do: 'add', what: 'member', data: [{ from: [6, 0, 0], to: [6, 4, 0], section: 'IPE 200' }, ...[2, 6, 10].map((x) => ({ from: [x, 0, 1.5], to: [x, 4, 1.5], section: 'IPE 120' }))] }] });
    expect(() => edit(s, REPLACE)).toThrow(/member \d+ hangs from the truss at node \d+.*in the same edit/);
  });

  it('a tie and a cross go with the chord they held, and the answer says how many', () => {
    const s = truss(true, { more: [{ do: 'add', what: 'member', data: [{ from: [6, 0, 0], to: [6, 4, 0], section: 'L 50x50x5', type: 'truss' }, { from: [4, 0, 0], to: [6, 4, 0], section: 'L 50x50x5', type: 'truss' }] }] });
    const { snap, notes } = edit(s, REPLACE);
    expect(notes.ties).toBe(2);
    expect(snap.elements.length).toBe(6);
    const used = new Set(snap.elements.flatMap(([, e]) => [e.nodeI, e.nodeJ]));
    expect(snap.nodes.every(([id]) => used.has(id))).toBe(true);
  });

  it('a floor on the bottom chord keeps its beams: the solid-web beam takes that chord\'s place', () => {
    const s = truss(true, { more: [{ do: 'add', what: 'member', data: [2, 4, 6, 8, 10].map((x) => ({ from: [x, 0, 0], to: [x, 4, 0], section: 'IPE 200' })) }] });
    const { snap } = edit(s, REPLACE), beams = snap.elements.filter(([, e]) => snap.sections.find(([k]) => k === e.sectionId)![1].name === 'IPE 400');
    expect(beams.length).toBe(6);
    for (const [, e] of beams) expect([pos(snap, e.nodeI)[2], pos(snap, e.nodeJ)[2]]).toEqual([0, 0]);
    expect(snap.supports.map(([, x]) => pos(snap, x.nodeId))).toEqual([[0, 0, 0], [12, 0, 0]]);
  });

  it('columns under it reach the beam with their own section, one continuous member to the eye of the check', () => {
    const s = truss(true, { z0: 6, supports: false, more: [
      { do: 'add', what: 'member', data: [0, 12].map((x) => ({ from: [x, 0, 0], to: [x, 0, 6], section: 'HEB 240' })) },
      { do: 'add', what: 'support', where: { z: [0, 0] }, data: { type: 'fixed3d' } }] });
    const { snap } = edit(s, REPLACE), columns = snap.elements.filter(([, e]) => pos(snap, e.nodeI)[0] === pos(snap, e.nodeJ)[0]);
    expect(columns.length).toBe(4);
    expect(new Set(columns.map(([, e]) => snap.sections.find(([k]) => k === e.sectionId)![1].name))).toEqual(new Set(['HEB 240']));
    expect(columns.every(([, e]) => e.type === 'frame')).toBe(true);
    expect(memberRuns(snap as never, columns.map(([id]) => id), true).map((r) => r.length)).toEqual([7.5, 7.5]);
  });
});
