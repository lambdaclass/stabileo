/**
 * Random space frames (a fixed seed, so every run is the same) with every kind of load the tools
 * take, checked against what must hold whatever the model (answers carry six significant figures,
 * so sums are compared to 1e-5 of the load): statics, the slope of each moment
 * diagram (a central difference over 2 cm, against six-figure answers), a point load on a member against the same load at a node added there, and envelopes
 * that hold every combination.
 */
import { describe, it, expect } from 'vitest';
import { session, STEEL } from './helpers';

function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

const SECTIONS = ['IPE 240', 'IPE 300', 'HEB 160', 'HEB 200', 'IPE 360'];

/** A frame of nx × ny bays and one storey, columns fixed at the base, and its loads in two cases. */
function frame(seed: number) {
  const r = rng(seed);
  const nx = 1 + Math.floor(r() * 2), ny = 1 + Math.floor(r() * 2);
  const bx = 4 + r() * 3, by = 4 + r() * 3, h = 3 + r() * 1.5;
  const nodes: Array<{ id: number; x: number; y: number; z: number }> = [];
  const at = new Map<string, number>();
  for (const z of [0, h]) for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    const id = nodes.length + 1;
    nodes.push({ id, x: i * bx, y: j * by, z });
    at.set(`${i},${j},${z}`, id);
  }
  const elements: Array<{ id: number; type: string; nodeI: number; nodeJ: number; sectionId: number; materialId: number }> = [];
  const add = (a: number, b: number, sectionId: number) => elements.push({ id: elements.length + 1, type: 'frame', nodeI: a, nodeJ: b, sectionId, materialId: 1 });
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) add(at.get(`${i},${j},0`)!, at.get(`${i},${j},${h}`)!, 1);
  const beams: number[] = [];
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= ny; j++) {
    if (i < nx) { add(at.get(`${i},${j},${h}`)!, at.get(`${i + 1},${j},${h}`)!, 2); beams.push(elements.length); }
    if (j < ny) { add(at.get(`${i},${j},${h}`)!, at.get(`${i},${j + 1},${h}`)!, 2); beams.push(elements.length); }
  }
  const length = (id: number) => { const e = elements[id - 1]!, a = nodes[e.nodeI - 1]!, b = nodes[e.nodeJ - 1]!; return Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z); };
  const loads: Array<{ type: string; data: Record<string, number | string> }> = [];
  for (const id of beams) {
    const L = length(id);
    loads.push({ type: 'distributed3d', data: { elementId: id, qZI: -(2 + r() * 10), qZJ: -(2 + r() * 10), frame: 'global', caseId: 1 } });
    if (r() < 0.6) loads.push({ type: 'pointOnElement3d', data: { elementId: id, a: L * (0.15 + r() * 0.7), py: 0, pz: -(5 + r() * 30), frame: 'global', caseId: 1 } });
    if (r() < 0.4) { const a = L * r() * 0.5; loads.push({ type: 'distributed3d', data: { elementId: id, qZI: -(1 + r() * 5), qZJ: -(1 + r() * 5), a, b: a + L * (0.2 + r() * 0.3), frame: 'global', caseId: 2 } }); }
  }
  loads.push({ type: 'nodal3d', data: { nodeId: at.get(`0,0,${h}`)!, fx: 5 + r() * 20, fy: -(r() * 10), caseId: 2 } });
  const sections = [{ id: 1, name: SECTIONS[Math.floor(r() * 2) + 2]! }, { id: 2, name: SECTIONS[Math.floor(r() * 3)]! }];
  return {
    model: {
      nodes, elements, materials: [STEEL], sections,
      supports: nodes.filter((n) => n.z === 0).map((n) => ({ nodeId: n.id, type: 'fixed3d' })),
      load_cases: [{ id: 1, name: 'D', type: 'D' }, { id: 2, name: 'L', type: 'L' }],
      loads,
    },
    beams, length,
  };
}

const appliedForces = (loads: Array<{ type: string; data: Record<string, number | string> }>, caseId: number) => {
  const sum = { fx: 0, fy: 0, fz: 0 };
  for (const l of loads) {
    const d = l.data;
    if (d.caseId !== caseId) continue;
    if (l.type === 'nodal3d') { sum.fx += Number(d.fx ?? 0); sum.fy += Number(d.fy ?? 0); sum.fz += Number(d.fz ?? 0); }
    if (l.type === 'pointOnElement3d') sum.fz += Number(d.pz);
    if (l.type === 'distributed3d') sum.fz += ((Number(d.qZI) + Number(d.qZJ)) / 2) * (d.b !== undefined ? Number(d.b) - Number(d.a ?? 0) : NaN);
  }
  return sum;
};

describe('random space frames', () => {
  for (const seed of [11, 23, 37, 41, 59, 73]) {
    it(`seed ${seed}: reactions balance every load, Vz is the slope of My, envelopes hold every combination`, async () => {
      const { model, beams, length } = frame(seed);
      for (const l of model.loads) if (l.type === 'distributed3d' && l.data.b === undefined) { l.data.a = 0; l.data.b = length(Number(l.data.elementId)); }
      const { call } = session();
      await call('create_model', model);
      await call('set_combinations', { combinations: [{ name: '1.2D+1.6L', factors: { D: 1.2, L: 1.6 } }, { name: '1.4D', factors: { D: 1.4 } }, { name: 'D+L', factors: { D: 1, L: 1 } }] });
      const s = await call('solve', { self_weight: false });
      for (const c of s.cases) {
        const applied = appliedForces(model.loads, c.id);
        for (const k of ['fx', 'fy', 'fz'] as const) expect(Math.abs(c.reactions_sum_kN[k] + applied[k])).toBeLessThanOrEqual(1e-5 * Math.max(1, Math.abs(applied[k])));
      }
      const probe = beams.slice(0, 3);
      for (const id of probe) {
        const L = length(id);
        const kinks = model.loads.filter((l) => Number(l.data.elementId) === id && l.data.caseId === 1 && l.type === 'pointOnElement3d').map((l) => Number(l.data.a));
        const xs = [0.21, 0.47, 0.83].map((f) => f * L).filter((x) => kinks.every((k) => Math.abs(k - x) > 0.1));
        const h = 0.02;
        const at = (await call('member_results', { members: [id], case: 'D', at_m: xs.flatMap((x) => [x - h, x, x + h]) })).result.members[0].at;
        for (let k = 0; k < xs.length; k++) {
          const slope = (at[3 * k + 2].My_kNm - at[3 * k].My_kNm) / (2 * h);
          const V = at[3 * k + 1].Vz_kN;
          expect(Math.abs(Math.abs(slope) - Math.abs(V))).toBeLessThan(5e-3 + 2e-4 * Math.abs(V));
        }
      }
      const env = await call('member_results', { members: beams.slice(0, 6), envelope: true });
      for (const name of ['1.2D+1.6L', '1.4D', 'D+L']) {
        const per = (await call('member_results', { members: beams.slice(0, 6), combination: name })).result.members;
        for (const m of per) {
          const e = env.members.find((x: { member: number }) => x.member === m.member).extremes;
          for (const key of Object.keys(m.extremes)) {
            expect(e[key].max.value).toBeGreaterThanOrEqual(m.extremes[key].max - 1e-9);
            expect(e[key].min.value).toBeLessThanOrEqual(m.extremes[key].min + 1e-9);
          }
        }
      }
    }, 60_000);
  }

  for (const seed of [5, 17, 29]) {
    it(`seed ${seed}: a point load on a member gives what the same load at a node added there gives`, async () => {
      const r = rng(seed);
      const L = 5 + r() * 4, a = L * (0.2 + r() * 0.6), P = 10 + r() * 40;
      const common = { materials: [STEEL], sections: [{ id: 1, name: SECTIONS[Math.floor(r() * SECTIONS.length)]! }], load_cases: [{ id: 1, name: 'D', type: 'D' }] };
      const fixedEnds = (last: number) => [{ nodeId: 1, type: 'fixed3d' }, { nodeId: last, type: r() < 0.5 ? 'fixed3d' : 'pinned3d' }];
      const supports = fixedEnds(2);
      const one = session();
      await one.call('create_model', { ...common, nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: L, y: 0, z: 0 }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }], supports, loads: [{ type: 'pointOnElement3d', data: { elementId: 1, a, py: 0, pz: -P, frame: 'global', caseId: 1 } }] });
      const two = session();
      await two.call('create_model', { ...common, nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: a, y: 0, z: 0 }, { id: 3, x: L, y: 0, z: 0 }], elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 }], supports: [{ ...supports[0]! }, { ...supports[1]!, nodeId: 3 }], loads: [{ type: 'nodal3d', data: { nodeId: 2, fz: -P, caseId: 1 } }] });
      const A = (await one.call('solve', { self_weight: false })).cases[0];
      const B = (await two.call('solve', { self_weight: false })).cases[0];
      const largest = (c: { largest_displacement: { total_mm: number }; largest_displacement_between_nodes?: { total_mm: number } }) => Math.max(c.largest_displacement.total_mm, c.largest_displacement_between_nodes?.total_mm ?? 0);
      expect(largest(A) / largest(B)).toBeCloseTo(1, 4);
      expect(Math.abs(A.governing_forces.My_kNm.value) / Math.abs(B.governing_forces.My_kNm.value)).toBeCloseTo(1, 5);
      const ra = (await one.call('node_results', { supported: true, case: 'D' })).result.reactions;
      const rb = (await two.call('node_results', { supported: true, case: 'D' })).result.reactions;
      expect(ra.map((x: { fz_kN: number }) => x.fz_kN).sort()).toEqual(rb.map((x: { fz_kN: number }) => x.fz_kN).sort().map((v: number) => expect.closeTo(v, 4)));
    });
  }
});
