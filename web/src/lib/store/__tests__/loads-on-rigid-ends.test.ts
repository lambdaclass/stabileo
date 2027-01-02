import { beforeEach, describe, expect, it } from 'vitest';
import { modelStore } from '../model.svelte';
import '../index';
import { applyLoadPlan } from '../apply-load-plan';
import { addPositionCases } from '../moving-cases';
import { addFloorLoadDef, addLoadZone, syncDefinedLoads } from '../defined-loads';
import { buildLoadPlan } from '../../engine/loads/load-plan';
import { defaultRegulations, type ProjectRegulations } from '../../codes/roles';

const RIGID = { frame: 'local' as const, i: { x: 0.5, y: 0, z: 0 }, j: { x: -0.5, y: 0, z: 0 } };
const HUNG = { frame: 'global' as const, i: { x: 0, y: 0, z: -0.3 }, j: { x: 0, y: 0, z: -0.3 } };

/** A 6 m beam between two fixed columns, with the offsets given. */
function portal(offset?: typeof RIGID | typeof HUNG): number {
  modelStore.clear();
  const [a, b, c, d] = [[0, 0], [0, 3], [6, 3], [6, 0]].map(([x, z]) => modelStore.addNode(x!, 0, z!)) as [number, number, number, number];
  modelStore.addElement(a, b); modelStore.addElement(d, c);
  for (const n of [a, d]) modelStore.addSupport(n, 'fixed3d');
  const beam = modelStore.addElement(b, c);
  if (offset) modelStore.updateElement(beam, { offset } as never);
  return beam;
}
/** The loads of a case about the first column's head: what they push down, and their moment there. */
function statics(caseId: number, beam: number, rigid: number) {
  let F = 0, M = 0;
  for (const { type, data } of modelStore.loads) {
    if (((data as { caseId?: number }).caseId ?? 1) !== caseId) continue;
    const l = data as unknown as Record<string, number>, length = 6 - 2 * rigid;
    if (type === 'nodal3d') { F -= l.fz!; M += -l.fz! * modelStore.nodes.get(l.nodeId!)!.x + l.my!; }
    if (type === 'distributed3d' && l.elementId === beam) { const s0 = l.a ?? 0, s1 = l.b ?? length, q = Math.hypot(l.qYI!, l.qZI!); F += q * (s1 - s0); M += q * (s1 - s0) * (rigid + (s0 + s1) / 2); }
    if (type === 'pointOnElement3d' && l.elementId === beam) { const P = Math.hypot(l.py!, l.pz!); F += P; M += P * (rigid + l.a!); }
  }
  return { F, M };
}
const taken = () => {
  const res = modelStore.solve3D(false, false, true);
  if (!res || typeof res === 'string') throw new Error(String(res));
  return res.reactions.reduce((sum, r) => sum + r.fz, 0);
};
const applied = (reg: ProjectRegulations): ProjectRegulations => Object.fromEntries(Object.entries(reg).map(([k, v]) => [k, v.adapterId ? { ...v, configComplete: true, state: 'applied' } : v])) as ProjectRegulations;

describe('loads worked out between nodes, on a beam with rigid ends', () => {
  beforeEach(() => modelStore.clear());

  it('an axle stands where the path puts it, and one over the rigid end reaches the column\'s head', () => {
    for (const [offset, rigid] of [[RIGID, 0.5], [HUNG, 0], [undefined, 0]] as const) {
      const beam = portal(offset);
      expect(addPositionCases('axle', [{ name: 'axle', axles: [{ offset: 0, weight: 100 }] }], [beam], [], 0.25)).toMatchObject({ cases: 25 });
      const cases = modelStore.model.loadCases.filter((c) => c.alternatives?.startsWith('move:'));
      cases.forEach((c, k) => {
        const { F, M } = statics(c.id, beam, rigid);
        expect(F).toBeCloseTo(100, 9);
        expect(M, `${rigid} at ${0.25 * k} m`).toBeCloseTo(100 * 0.25 * k, 6);
      });
    }
  });

  it('a vehicle runs along beams in line set off from their nodes, and every load it leaves is on something of the model', () => {
    const along = (offset?: typeof RIGID | typeof HUNG) => {
      modelStore.clear();
      const heads = [0, 6, 12].map((x) => { const foot = modelStore.addNode(x, 0, 0), head = modelStore.addNode(x, 0, 3); modelStore.addElement(foot, head); modelStore.addSupport(foot, 'fixed3d'); return head; });
      const beams = [0, 1].map((k) => modelStore.addElement(heads[k]!, heads[k + 1]!));
      if (offset) for (const e of beams) modelStore.updateElement(e, { offset } as never);
      const made = addPositionCases('truck', [{ name: 'truck', axles: [{ offset: 0, weight: 60 }, { offset: 2, weight: 40 }] }], beams, [], 1);
      return modelStore.model.loadCases.filter((c) => c.alternatives?.startsWith('move:')).map((c) => {
        let F = 0, M = 0;
        for (const { type, data } of modelStore.loads) {
          const l = data as unknown as Record<string, number>;
          if (l.caseId !== c.id) continue;
          if (type === 'nodal3d') { const n = modelStore.nodes.get(l.nodeId!); expect(n, `node ${l.nodeId}`).toBeDefined(); F -= l.fz!; M += -l.fz! * n!.x + l.my!; continue; }
          const k = beams.indexOf(l.elementId!), P = Math.hypot(l.py!, l.pz!);
          F += P; M += P * (6 * k + (offset === RIGID ? 0.5 : 0) + l.a!);
        }
        return [made, F, M] as const;
      });
    };
    const plain = along();
    expect(plain.length).toBeGreaterThan(20);
    for (const offset of [RIGID, HUNG]) {
      const set = along(offset);
      expect(set.length).toBe(plain.length);
      set.forEach(([, F, M], k) => { expect(F).toBeCloseTo(plain[k]![1], 9); expect(M, `position ${k}`).toBeCloseTo(plain[k]![2], 6); });
    }
  });

  it('a code\'s live load over the whole beam keeps its total and its place, each load with its own number', () => {
    const plan = () => buildLoadPlan({
      regulations: applied(defaultRegulations()),
      model: { nodes: modelStore.nodes as never, elements: modelStore.elements as never, sections: modelStore.model.sections as never, materials: modelStore.model.materials as never, loadCases: modelStore.model.loadCases, quads: modelStore.model.quads as never, supports: modelStore.supports },
      dead: [{ labelKey: 'a', q: 1.5 }], occupancyKey: 'vivienda', tributaryWidth: 3, reductionElementKind: 'interiorBeam', floorsSupported: 1, applyLiveReduction: false, generateCombinations: true,
    });
    const of = (offset?: typeof RIGID, rigid = 0) => {
      const beam = portal(offset);
      applyLoadPlan(plan(), { nameOf: (key) => key, clearExisting: false, bothSenses: false });
      const live = modelStore.model.loadCases.find((c) => c.type === 'L')!.id;
      expect(new Set(modelStore.loads.map((l) => l.data.id)).size).toBe(modelStore.loads.length);
      return statics(live, beam, rigid);
    };
    const plain = of(), ended = of(RIGID, 0.5);
    expect(plain.F).toBeGreaterThan(10);
    expect(ended.F).toBeCloseTo(plain.F, 6);
    expect(ended.M).toBeCloseTo(plain.M, 6);
  });

  it('an area load carried to the beams solves, and the supports take all of it', () => {
    modelStore.clear();
    const at = [[0, 0], [6, 0], [6, 4], [0, 4]].map(([x, y]) => [modelStore.addNode(x!, y!, 0), modelStore.addNode(x!, y!, 3)] as const);
    for (const [foot, head] of at) { modelStore.addElement(foot, head); modelStore.addSupport(foot, 'fixed3d'); }
    at.forEach(([, head], i) => { const beam = modelStore.addElement(head, at[(i + 1) % 4]![1]); modelStore.updateElement(beam, { offset: RIGID } as never); });
    const caseId = modelStore.addLoadCase('L', 'L'), zone = addLoadZone('floor', at.map(([, head]) => head));
    addFloorLoadDef('L', { caseId, q: 5, target: { by: 'zone', zoneId: zone }, distribution: 'twoWay' });
    syncDefinedLoads();
    expect(taken()).toBeCloseTo(5 * 6 * 4, 2);
  });
});
