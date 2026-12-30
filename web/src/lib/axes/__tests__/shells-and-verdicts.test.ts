/** Shells are in balance and turn with their structure, and what a design sheet says of a member does not depend on where the structure points or on which end is the first. */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { modelStore, resultsStore, uiStore } from '../../store';
import { verificationStore } from '../../store/verification.svelte';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { transformInPlace } from '../../model/edit/transform-in-place';
import { flipMembers } from '../../model/edit/flip-members';
import { buildSheet } from '../../steel-sheets/sheet';
import { profileByName, profileToSectionFull } from '../../data/steel-profiles';
import { Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { add, anyRotation, cross, difference, dot, nodalPulls, norm, place, pullsOn, rotation, scale, unbalanced, type M, type Pull, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });
afterEach(() => { modelStore.clear(); resultsStore.clear(); verificationStore.clear(); });

const answer = (): AnalysisResults3D => { const r = modelStore.solve3D(false, false, true); if (!r || typeof r === 'string') throw new Error(String(r)); return r; };
const everything = () => ({ nodes: [...modelStore.nodes.keys()], elements: [...modelStore.elements.keys()], quads: [...modelStore.quads.keys()] });
const move = (Q: M, t: V) => expect(transformInPlace(everything(), { A: Q.flat() as never, t }).refused).toBeUndefined();

/** A slab on four columns, a wall under one side of it and a sloping panel off the other, with loads of every frame. */
function building(r: Rng): void {
  modelStore.clear();
  uiStore.analysisMode = 'pro';
  const nx = 3, ny = 2, bay = r.uni(1.2, 2), wide = r.uni(1.2, 2), H = r.uni(2.5, 3.5), concrete = modelStore.addMaterial({ name: 'H-25', e: 25000, nu: 0.2, rho: 25 } as never);
  const grid = (row: (i: number, j: number) => V, cols: number, rows: number) => {
    const id = Array.from({ length: cols + 1 }, (_, i) => Array.from({ length: rows + 1 }, (_, j) => {
      const p = row(i, j), known = [...modelStore.nodes.values()].find((n) => norm(add([n.x, n.y, n.z ?? 0], p, -1)) < 1e-9);
      return known?.id ?? modelStore.addNode(...p);
    }));
    const quads: number[] = [];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) quads.push(modelStore.addQuad([id[i]![j]!, id[i + 1]![j]!, id[i + 1]![j + 1]!, id[i]![j + 1]!], concrete, 0.18));
    return { id, quads };
  };
  const slab = grid((i, j) => [i * bay, j * wide, H], nx, ny), wall = grid((i, j) => [i * bay, 0, (H * j) / 2], nx, 2), ramp = grid((i, j) => [nx * bay + i * 1.1, j * wide, H + i * 0.6], 2, ny);
  for (const col of wall.id) modelStore.addSupport(col[0]!, 'fixed3d');
  const column = modelStore.addSection({ name: 'c', a: 0.09, iy: 6.75e-4, iz: 6.75e-4, j: 1.1e-3, b: 0.3, h: 0.3 } as never);
  for (const [x, y] of [[0, ny * wide], [nx * bay, ny * wide]] as const) {
    const foot = modelStore.addNode(x, y, 0), head = [...modelStore.nodes.values()].find((n) => Math.abs(n.x - x) + Math.abs(n.y - y) + Math.abs((n.z ?? 0) - H) < 1e-9)!, e = modelStore.addElement(foot, head.id, 'frame');
    modelStore.updateElement(e, { sectionId: column, materialId: concrete });
    modelStore.addSupport(foot, 'fixed3d');
    modelStore.addDistributedLoad3D(e, r.uni(-4, 4), r.uni(-4, 4), r.uni(-4, 4), r.uni(-4, 4), undefined, undefined, 1);
  }
  for (const q of [...slab.quads, ...wall.quads, ...ramp.quads]) {
    const kind = r.pick(['down', 'local', 'global', 'projected'] as const), p = r.uni(-9, 9);
    if (kind === 'down') modelStore.addSurfaceLoad3D(q, p, 1);
    else if (kind === 'local') modelStore.addSurfaceLoad3D(q, p, 1, { frame: 'local' });
    else { const d: V = [r.uni(-1, 1), r.uni(-1, 1), r.uni(-1, 1)]; modelStore.addSurfaceLoad3D(q, p, 1, { frame: kind, dir: scale(d, 1 / norm(d)) }); }
  }
  modelStore.addNodalLoad3D(slab.id[nx]![ny]!, r.uni(-20, 20), r.uni(-20, 20), r.uni(-20, 20), r.uni(-9, 9), r.uni(-9, 9), r.uni(-9, 9), 1);
}

/** What the surface loads push on each shell, from their definition; every shell here is a flat parallelogram. */
function pushes(): Pull[] {
  return modelStore.loads.flatMap((l): Pull[] => {
    if (l.type !== 'surface3d') return [];
    const d = l.data, at = modelStore.quads.get(d.quadId)!.nodes.map(place), across = cross(add(at[2]!, at[0]!, -1), add(at[3]!, at[1]!, -1)), area = norm(across) / 2, normal = scale(across, 0.5 / area);
    const middle = scale(at.reduce((s, p) => add(s, p), [0, 0, 0] as V), 1 / 4), dir: V = d.frame === 'local' ? normal : d.frame ? d.dir! : [0, 0, -1];
    return [{ at: middle, f: scale(dir, d.q * area * (d.frame === 'projected' ? Math.abs(dot(normal, dir)) : 1)), m: [0, 0, 0] }];
  });
}

describe('a structure with shells', () => {
  it('holds up what is put on it: reactions against loads read from their definition', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const q = new Rng(seed * 37 + 1);
      building(q);
      if (seed % 2) move(anyRotation(q), [3, -2, 1]);
      const r = answer(), held = r.reactions.map((x) => ({ at: place(x.nodeId), f: [x.fx, x.fy, x.fz] as V, m: [x.mx, x.my, x.mz] as V }));
      expect(unbalanced([...held, ...nodalPulls(), ...pushes(), ...[...modelStore.elements.values()].flatMap(pullsOn)], [0, 0, 0]), `seed ${seed}`).toBeLessThan(1e-7);
    }
  });

  it('turned any way answers the same, its forces in the members and in the shells included', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const q = new Rng(seed * 53 + 9), Q = anyRotation(q);
      building(q);
      // A load told as «down» stays down when the structure turns: told by its direction it goes along.
      modelStore.replaceLoads(modelStore.loads.map((l) => (l.type === 'surface3d' && !l.data.frame ? { ...l, data: { ...l.data, frame: 'global', dir: [0, 0, -1] } } : l)) as never);
      const before = answer();
      move(Q, [q.uni(-5, 5), q.uni(-5, 5), q.uni(-5, 5)]);
      const after = answer();
      expect(difference(before, after, { Q }), `seed ${seed}`).toBeLessThan(1e-7);
      const own = new Map(after.quadStresses!.map((s) => [s.elementId, s])), size = Math.max(...before.quadStresses!.map((s) => s.vonMises)), bent = Math.max(...before.quadStresses!.map((s) => Math.abs(s.mx) + Math.abs(s.my)));
      expect(before.quadStresses!.length).toBe(modelStore.quads.size);
      for (const s of before.quadStresses!) {
        const o = own.get(s.elementId)!;
        expect(Math.abs(o.vonMises - s.vonMises) / size, `seed ${seed} shell ${s.elementId}`).toBeLessThan(1e-7);
        expect(Math.abs(o.mx + o.my - s.mx - s.my) / bent, `seed ${seed} shell ${s.elementId}`).toBeLessThan(1e-7);
        expect(Math.abs(o.mx * o.my - o.mxy ** 2 - (s.mx * s.my - s.mxy ** 2)) / bent ** 2, `seed ${seed} shell ${s.elementId}`).toBeLessThan(1e-7);
      }
    }
  });
});

const CODES = ['aisc360-22', 'en1993-1-1', 'cirsoc301-2018', 'nbr8800-2024', 'is800-2007'] as const;

/** A steel portal with a ridge beam across, loaded both ways. */
function portal(): number[] {
  modelStore.clear(); uiStore.analysisMode = 'pro';
  const steel = modelStore.addMaterial({ name: 'S', e: 200000, nu: 0.3, rho: 78.5, fy: 250, fu: 400 } as never);
  const profile = (name: string) => { const p = profileByName(name)!; return modelStore.addSection({ name: p.name, profileFamily: p.family, ...profileToSectionFull(p) } as never); };
  const column = profile('HEB 200'), beam = profile('IPE 300'), n = ([[0, 0, 0], [0, 0, 4], [6, 0, 5], [12, 0, 4], [12, 0, 0], [6, 5, 5], [6, 5, 0]] as V[]).map((p) => modelStore.addNode(...p));
  const bar = (i: number, j: number, s: number) => { const e = modelStore.addElement(n[i]!, n[j]!, 'frame'); modelStore.updateElement(e, { materialId: steel, sectionId: s }); return e; };
  const ids = [bar(0, 1, column), bar(1, 2, beam), bar(2, 3, beam), bar(4, 3, column), bar(2, 5, beam), bar(6, 5, column)];
  for (const i of [0, 4, 6]) modelStore.addSupport(n[i]!, 'fixed3d');
  for (const e of [ids[1]!, ids[2]!, ids[4]!]) modelStore.addDistributedLoad3D(e, 0, 0, -14, -9, undefined, undefined, 1, { frame: 'global' });
  modelStore.addNodalLoad3D(n[1]!, 12, 5, 0, 0, 0, 0, 1);
  modelStore.updateElement(ids[1]!, { bracing: { top: [1.5, 3.5] }, unbracedLength: 3 } as never);
  return ids;
}

type Row = readonly [member: number, title: string | undefined, status: string, ratio: unknown];
function verdicts(code: (typeof CODES)[number]): Row[] {
  resultsStore.clear(); verificationStore.clear();
  const r = modelStore.solveCombinations3D(false, false, true);
  if (!r || typeof r === 'string') throw new Error(String(r));
  resultsStore.setCombinationResults3D(r.perCase, r.perCombo, r.envelope);
  return buildSheet(code).pieces.flatMap((x) => x.members).flatMap((m) => m.rows.map((x) => [m.elementId, x.titleKey, x.status, x.ratio] as const)).sort((a, b) => a[0] - b[0]);
}
function same(got: Row[], want: Row[], what: string): void {
  const key = (r: Row) => `${r[0]} ${r[1]} ${r[2]}`, byKey = (rows: Row[]) => [...rows].sort((a, b) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : Number(a[3] ?? 0) - Number(b[3] ?? 0)));
  const [mine, theirs] = [byKey(got), byKey(want)];
  expect(mine.map(key), what).toEqual(theirs.map(key));
  mine.forEach((r, i) => { const w = theirs[i]![3]; if (typeof w === 'number') expect(Math.abs((r[3] as number) - w), `${what}: ${key(r)} ${String(r[3])} for ${w}`).toBeLessThan(1e-7 * Math.max(1, Math.abs(w))); });
}

describe.each(CODES)('the sheet of %s', (code) => {
  it('says the same of a portal turned about the vertical and moved', () => {
    portal();
    const want = verdicts(code);
    expect(want.filter((r) => typeof r[3] === 'number' && r[3] > 0.01).length).toBeGreaterThan(10);
    for (const turn of [Math.PI / 2, 0.7, 2.9, 4.4]) { portal(); move(rotation([0, 0, 1], turn), [7, -3, 0]); same(verdicts(code), want, `turned ${turn}`); }
  });

  it('gives a beam the same capacity whichever way it lies, its moment diagram read in every one', () => {
    const r = new Rng(3), seen = new Set<string>();
    for (let k = 0; k < 40; k++) {
      portal();
      const t = r.uni(0, 2 * Math.PI), at: V = [r.uni(0, 20), r.uni(0, 20), 9], n = [at, add(at, [6.7 * Math.cos(t), 6.7 * Math.sin(t), 0])].map((p) => modelStore.addNode(...p));
      const e = modelStore.addElement(n[0]!, n[1]!, 'frame'), like = modelStore.elements.get(2)!;
      modelStore.updateElement(e, { materialId: like.materialId, sectionId: like.sectionId });
      for (const x of n) modelStore.addSupport(x, 'fixed3d');
      modelStore.addDistributedLoad3D(e, 0, 0, -6, -6, undefined, undefined, 1);
      seen.add(verdicts(code).filter((x) => x[0] === e && typeof x[3] === 'number').map((x) => `${x[1]} ${(x[3] as number).toFixed(6)}`).join('; '));
    }
    expect([...seen]).toHaveLength(1);
  });

  it('says the same of members told from the other end', () => {
    const ids = portal(), want = verdicts(code);
    for (const some of [ids, [ids[1]!], [ids[0]!, ids[4]!]]) {
      portal(); flipMembers(some); same(verdicts(code), want, `reversed in PRO ${some.join()}`);
      portal(); for (const id of some) modelStore.reverseElement(id); same(verdicts(code), want, `reversed in Basic ${some.join()}`);
    }
  });
});
