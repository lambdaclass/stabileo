/** Every structure, every member and every joint is in balance, with the loads read from their definition and not from what the app sent. */
import { beforeAll, describe, expect, it } from 'vitest';
import { modelStore } from '../../store';
import { inclinePatch } from '../../model/edit/support-incline';
import { initSolver } from '../../engine/wasm-solver';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { FAMILIES, Rng } from '../../engine/__tests__/helpers/random-models-3d';
import { cross, dot, endsOf, loadMembers, nodalPulls, norm, place, pullsOn, scale, solved, structure, unbalanced, type Pull, type V } from './helpers/structures';

beforeAll(async () => { await initSolver(); });

const offsets = (r: Rng) => {
  for (const e of [...modelStore.elements.values()]) if (e.type === 'frame' && r.chance(0.2)) {
    const v = () => ({ x: 0, y: r.uni(-0.25, 0.25), z: r.uni(-0.25, 0.25) });
    modelStore.updateElement(e.id, { offset: { frame: r.pick(['global', 'local'] as const), i: v(), j: v() } } as never);
  }
};
const onNode = (p: Pull): Pull => ({ at: p.at, f: scale(p.f, -1), m: scale(p.m, -1) });
const reactions = (r: AnalysisResults3D) => r.reactions.map((x) => ({ nodeId: x.nodeId, at: place(x.nodeId), f: [x.fx, x.fy, x.fz] as V, m: [x.mx, x.my, x.mz] as V }));

function worst(r: AnalysisResults3D): { whole: number; member: number; joint: number } {
  const members = [...modelStore.elements.values()], forces = new Map(r.elementForces.map((f) => [f.elementId, f]));
  const held = reactions(r), nodal = nodalPulls(), loads = new Map(members.map((e) => [e.id, pullsOn(e)])), ends = new Map(members.map((e) => [e.id, endsOf(e, forces.get(e.id)!)]));
  const all = [...held, ...nodal, ...[...loads.values()].flat()], size = Math.max(...all.map((p) => norm(p.f)), ...[...ends.values()].flatMap((p) => [norm(p.i.f), norm(p.j.f)]));
  // A joint or a member that nothing acts on is in balance: what rounding leaves on it is weighed against the structure.
  const ballast = (at: V): Pull[] => [{ at, f: [size * 1e-3, 0, 0], m: [0, 0, 0] }, { at, f: [-size * 1e-3, 0, 0], m: [0, 0, 0] }, { at, f: [0, 0, 0], m: [size * 1e-3, 0, 0] }, { at, f: [0, 0, 0], m: [-size * 1e-3, 0, 0] }];
  let member = 0, joint = 0;
  for (const e of members) { const p = ends.get(e.id)!; member = Math.max(member, unbalanced([p.i, p.j, ...loads.get(e.id)!, ...ballast(p.i.at)], p.i.at)); }
  for (const n of modelStore.nodes.values()) {
    const at = place(n.id), here = members.flatMap((e) => [...(e.nodeI === n.id ? [onNode(ends.get(e.id)!.i)] : []), ...(e.nodeJ === n.id ? [onNode(ends.get(e.id)!.j)] : [])]);
    joint = Math.max(joint, unbalanced([...here, ...held.filter((x) => x.nodeId === n.id), ...nodal.filter((x) => x.nodeId === n.id), ...ballast(at)], at));
  }
  return { whole: unbalanced(all, [0, 0, 0]), member, joint };
}

describe('in balance', () => {
  for (const family of Object.keys(FAMILIES)) {
    it(`${family}: whole, member by member and joint by joint, under every kind of load`, () => {
      let compared = 0;
      for (let seed = 1; seed <= 14; seed++) {
        structure(family, seed, (r) => { loadMembers(r, { projected: true, thermal: true }); offsets(r); });
        const r = solved();
        if (typeof r === 'string') continue;
        compared++;
        const left = worst(r);
        expect(Math.max(left.whole, left.member, left.joint), `seed ${seed} ${JSON.stringify(left)}`).toBeLessThan(1e-7);
      }
      expect(compared).toBeGreaterThan(9);
    });
  }

  it('a spring pushes back by its stiffness times what it gives, and a roller only along its normal', () => {
    let springs = 0, rollers = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const r = new Rng(seed * 13 + 1), normals = new Map<number, V>();
      structure('spring-frame', seed, (q) => {
        loadMembers(q, { projected: true });
        const [, , ...free] = [...modelStore.supports.values()];
        for (const s of free.slice(0, 2)) {
          const n: V = [r.uni(-0.6, 0.6), r.uni(-0.6, 0.6), 1], unit = scale(n, 1 / norm(n));
          const id = modelStore.addSupport(s.nodeId, 'pinned3d');
          modelStore.updateSupport(id, inclinePatch(modelStore.supports.get(id)!, n) as never);
          normals.set(s.nodeId, unit);
        }
      });
      const answer = solved();
      if (typeof answer === 'string') continue;
      const left = worst(answer), F = Math.max(...answer.reactions.map((x) => norm([x.fx, x.fy, x.fz])));
      expect(Math.max(left.whole, left.member, left.joint), `seed ${seed} ${JSON.stringify(left)}`).toBeLessThan(1e-6);
      for (const s of modelStore.supports.values()) {
        const u = answer.displacements.find((d) => d.nodeId === s.nodeId)!, R = answer.reactions.find((d) => d.nodeId === s.nodeId)!;
        const n = normals.get(s.nodeId);
        if (n) {
          rollers++;
          expect(norm(cross([R.fx, R.fy, R.fz], n)) / F).toBeLessThan(1e-7);
          expect(Math.abs(dot([u.ux, u.uy, u.uz], n)) / Math.max(1e-6, norm([u.ux, u.uy, u.uz]))).toBeLessThan(1e-5);
        } else if (s.type === 'spring3d') {
          springs++;
          const pairs = [[s.kx, u.ux, R.fx], [s.ky, u.uy, R.fy], [s.kz, u.uz, R.fz], [s.krx, u.rx, R.mx], [s.kry, u.ry, R.my], [s.krz, u.rz, R.mz]] as const;
          for (const [k, gives, pushes] of pairs) expect(Math.abs(pushes + (k ?? 0) * gives) / F).toBeLessThan(1e-8);
        }
      }
    }
    expect(springs).toBeGreaterThan(20);
    expect(rollers).toBeGreaterThan(20);
  });
});
