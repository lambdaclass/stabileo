/**
 * A number written on a figure is the number the answer gives: the engineer reads both, side by
 * side, and they must not disagree. Figures write one decimal for forces and two for millimetres,
 * and bending moments with the app's sign (see the sign convention in member_results).
 */
import { describe, it, expect } from 'vitest';
import { inflateRawSync } from 'node:zlib';
import { session, STEEL, ROLLER_X } from './helpers';

const svgOf = (packed: string) => (packed.startsWith('z:') ? inflateRawSync(Buffer.from(packed.slice(2), 'base64')).toString('utf8') : packed);
const labels = (svg: string, sym: string) => [...svg.matchAll(new RegExp(`>${sym} (-?[\\d.]+) kN`, 'g'))].map((m) => Number(m[1]));
const mm = (svg: string) => [...svg.matchAll(/>(-?[\d.]+) mm</g)].map((m) => Number(m[1]));

const models: Record<string, Record<string, unknown>> = {
  'simply supported beam with a point and a partial load': {
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 6, y: 0, z: 0 }],
    elements: [{ id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 }],
    materials: [STEEL], sections: [{ id: 1, name: 'IPE 300' }],
    supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }],
    load_cases: [{ id: 1, name: 'Q', type: 'D' }],
    loads: [
      { type: 'pointOnElement3d', data: { elementId: 1, a: 2, py: 0, pz: -10, frame: 'global', caseId: 1 } },
      { type: 'distributed3d', data: { elementId: 1, qZI: -4, qZJ: -4, a: 3, frame: 'global', caseId: 1 } },
    ],
  },
  'two-span continuous beam': {
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 5, y: 0, z: 0 }, { id: 3, x: 12, y: 0, z: 0 }],
    elements: [1, 2].map((id) => ({ id, type: 'frame', nodeI: id, nodeJ: id + 1, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'IPE 360' }],
    supports: [{ nodeId: 1, type: 'pinned3d' }, { nodeId: 2, type: 'custom3d', dofRestraints: ROLLER_X }, { nodeId: 3, type: 'custom3d', dofRestraints: ROLLER_X }],
    load_cases: [{ id: 1, name: 'Q', type: 'D' }],
    loads: [1, 2].map((elementId) => ({ type: 'distributed3d', data: { elementId, qZI: -15, qZJ: -15, frame: 'global', caseId: 1 } })),
  },
  'portal frame under gravity and sway': {
    nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }, { id: 4, x: 6, y: 0, z: 0 }],
    elements: [[1, 1, 2], [2, 2, 3], [3, 3, 4]].map(([id, i, j]) => ({ id, type: 'frame', nodeI: i, nodeJ: j, sectionId: 1, materialId: 1 })),
    materials: [STEEL], sections: [{ id: 1, name: 'HEB 200' }],
    supports: [{ nodeId: 1, type: 'fixed3d' }, { nodeId: 4, type: 'fixed3d' }],
    load_cases: [{ id: 1, name: 'Q', type: 'D' }],
    loads: [{ type: 'distributed3d', data: { elementId: 2, qZI: -15, qZJ: -15, frame: 'global', caseId: 1 } }, { type: 'nodal3d', data: { nodeId: 2, fx: 32, caseId: 1 } }],
  },
};

describe('figures and answers say the same numbers', () => {
  for (const [name, model] of Object.entries(models)) {
    it(name, async () => {
      const { call } = session();
      await call('create_model', model);
      const solved = await call('solve', { self_weight: false });
      const c = solved.cases[0];
      const figures = Object.fromEntries(Object.entries(solved.view.scopes[0].figures as Record<string, string>).map(([k, v]) => [k, svgOf(v)]));
      const ids = (model.elements as Array<{ id: number }>).map((e) => e.id);
      const members = (await call('member_results', { members: ids, case: 'Q' })).result.members;
      const peak = (key: string) => Math.max(...members.map((m: { extremes: Record<string, { max: number; min: number }> }) => Math.max(Math.abs(m.extremes[key]!.max), Math.abs(m.extremes[key]!.min))));
      const round1 = (v: number) => Math.round(v * 10) / 10;

      const moments = labels(figures.moment!, 'My').map(Math.abs);
      expect(Math.max(...moments)).toBe(round1(peak('My_kNm')));
      for (const v of moments) expect(members.some((m: { extremes: Record<string, { max: number; min: number }> }) => [m.extremes.My_kNm!.max, m.extremes.My_kNm!.min].some((x) => Math.abs(round1(Math.abs(x)) - v) < 0.051))).toBe(true);

      const axial = labels(figures.axial!, 'N').map(Math.abs);
      if (peak('N_kN') > 0.05) expect(Math.max(...axial)).toBe(round1(peak('N_kN')));

      const largest = Math.max(c.largest_displacement.total_mm, c.largest_displacement_between_nodes?.total_mm ?? 0);
      expect(Math.max(...mm(figures.deformed!))).toBeCloseTo(largest, 2);

      const reactions = (await call('node_results', { supported: true, case: 'Q' })).result.reactions;
      const rz = [...figures.reactions!.matchAll(/Rz = (-?[\d.]+) kN/g)].map((m) => Number(m[1]));
      expect(rz.sort((a, b) => a - b)).toEqual(reactions.map((r: { fz_kN: number }) => round1(r.fz_kN)).filter((v: number) => Math.abs(v) >= 0.05).sort((a: number, b: number) => a - b));
    });
  }
});
