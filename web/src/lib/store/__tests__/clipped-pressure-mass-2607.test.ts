import { beforeEach, describe, expect, it } from 'vitest';
import { caseMassLoads, withMassSource } from '../../engine/dynamics/mass-source-model';
import { G } from '../../engine/dynamics/requests';
import { buildSolverInput3D } from '../../engine/solver-service';
import type { ShellLoadSpec, Vec3 } from '../../engine/shell-load-integration';
import { tp } from '../../i18n';
import { historyStore, modelStore, uiStore } from '..';
import { dynamicInput } from '../dynamic-input';
import { deserializeProject, serializeProject } from '../file';

const rectangle = (left: number, right: number): Vec3[] =>
  [[left, -1, 0], [right, -1, 0], [right, 5, 0], [left, 5, 0]];

function fixture(spec: ShellLoadSpec, kind: 'quad' | 'plate' = 'quad', wall = false, factor = 1) {
  const corners: Vec3[] = wall ? [[0, 0, 0], [0, 4, 0], [0, 4, 4], [0, 0, 4]]
    : [[0, 0, 0], [4, 0, 0], [4, 4, 0], [0, 4, 0]];
  const nodes = corners.map(p => modelStore.addNode(...p)) as [number, number, number, number];
  for (const node of nodes) modelStore.addSupport(node, 'fixed3d');
  const id = kind === 'plate' ? modelStore.addPlate([nodes[0], nodes[1], nodes[2]], 1, 0.15) : modelStore.addQuad(nodes, 1, 0.15);
  const dead = modelStore.model.loadCases.find(row => row.type === 'D')!;
  modelStore.addSurfaceLoad3D(id, spec.q, dead.id, { ...spec, ...(kind === 'plate' ? { on: kind } : {}) });
  const source = { kind: 'custom' as const, factors: [{ caseId: dead.id, factor }] };
  modelStore.setMassSource(source);
  const factors = [{ caseId: dead.id, name: dead.name, type: dead.type, factor, basis: 'stated' as const }];
  const assembled = () => {
    const model = modelStore.model;
    const input = buildSolverInput3D({ ...model, loads: [] }, false, false)!;
    return withMassSource(model, model.loadCases, source, input);
  };
  return { id, dead, assembled, extracted: () => caseMassLoads(modelStore.model, factors, false) };
}

describe('regional pressure as shell mass #2607', () => {
  beforeEach(() => { modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro'; });

  it.each([0, 2])('#2607 half-shell starting at x=%s retains its static centroid and blocks uniform mass', async left => {
    const { id, dead, assembled, extracted } = fixture({ q: 1, region: { normal: [0, 0, 1], points: rectangle(left, left + 2) } });
    const saved = serializeProject();
    modelStore.clear();
    expect(deserializeProject(saved)).toBe(true);
    const check = (reactions: { nodeId: number; fz: number }[]) => {
      const weight = reactions.reduce((sum, row) => sum + row.fz, 0);
      const moment = reactions.reduce((sum, row) => sum + row.fz * modelStore.nodes.get(row.nodeId)!.x, 0);
      expect(weight).toBeCloseTo(2 * 4, 10);
      expect(moment / weight).toBeCloseTo(left + 1, 10);
    };
    for (const solved of [modelStore.solve3D(false, false, true), await modelStore.solve3DAsync(false, false, true)]) {
      if (!solved || typeof solved === 'string') throw new Error(String(solved));
      check(solved.reactions);
    }
    const combo = modelStore.addCombination('Mass centroid', [{ caseId: dead.id, factor: 1 }]);
    for (const perCombination of ['linear', 'pdelta'] as const) {
      modelStore.setAnalysis({ perCombination });
      for (const bundle of [modelStore.solveCombinations3D(false, false, true), await modelStore.solveCombinations3DParallel(false, false, true)]) {
        if (!bundle || typeof bundle === 'string') throw new Error(String(bundle));
        check(bundle.perCombo.get(combo)!.reactions);
      }
    }
    const refusal = (label: string) => tp('svc.clippedPressureMass', { case: label, id });
    const label = '#' + dead.id + ' (' + dead.name + ')';
    expect.soft(extracted).toThrow(refusal(label));
    expect.soft(assembled).toThrow(refusal(label));
    expect(() => dynamicInput('massOnly')).toThrow(refusal('#' + dead.id));
    expect(dynamicInput).toThrow(refusal('#' + dead.id));
  });

  it('preserves a reference pressure region when its composite case supplies the mass', () => {
    const { id, dead } = fixture({ q: 1, region: { normal: [0, 0, 1], points: rectangle(0, 2) } });
    const combo = modelStore.addLoadCase('Composite mass', 'D');
    expect(modelStore.updateLoadCaseFields(dead.id, { reference: true })).toBe(true);
    expect(modelStore.updateLoadCaseFields(combo, { includes: [{ caseId: dead.id, factor: 2 }] })).toBe(true);
    modelStore.setMassSource({ kind: 'custom', factors: [{ caseId: combo, factor: 1 }] });
    expect(() => dynamicInput('massOnly')).toThrow(tp('svc.clippedPressureMass', { case: '#' + combo, id }));
  });

  it.each(['plate', 'quad'] as const)('#2607 refuses a pressure with an opening on a %s', kind => {
    const { id, dead, assembled } = fixture({ q: 1, region: { normal: [0, 0, 1], points: rectangle(-1, 5), holes: [rectangle(2, 3)] } }, kind);
    expect(assembled).toThrow(tp('svc.clippedPressureMass', { case: '#' + dead.id + ' (' + dead.name + ')', id }));
  });

  it.each(['global', 'local', 'projected'] as const)('#2607 horizontal %s wall pressure contributes zero mass', frame => {
    const { assembled, dead } = fixture({ q: 1, frame, dir: [1, 0, 0], region: { normal: [0, 0, 1], points: rectangle(-1, 1) } }, 'quad', true);
    expect(assembled().report.addedT.get(dead.id)).toBe(0);
    expect(dynamicInput('massOnly').report.addedT.get(dead.id)).toBe(0);
    expect(() => dynamicInput('excitation')).toThrow(tp('svc.accountingSurfaceProjection', {
      case: '#' + dead.id + ' (' + dead.name + ')', id: 1,
    }));
  });

  it('refuses a clipped sign-changing pressure even when its resultant vanishes', () => {
    const { id, dead, assembled } = fixture({
      q: 0, vary: { dir: [1, 0, 0], c1: 0, q1: -1, c2: 2, q2: 1 },
      region: { normal: [0, 0, 1], points: rectangle(0, 2) },
    });
    expect(assembled).toThrow(tp('svc.clippedPressureMass', { case: '#' + dead.id + ' (' + dead.name + ')', id }));
  });

  it('weighs a fully enclosed shell in a concave oblique region', () => {
    const region = { normal: [1, 0, 1] as Vec3,
      points: [[1, -1, 2], [7, -1, 2], [7, 2, 2], [8, 2, 2], [8, 5, 2], [1, 5, 2]] as Vec3[] };
    const { assembled, dead } = fixture({ q: 1, region });
    expect(assembled().report.addedT.get(dead.id)).toBeCloseTo(16 / G, 10);
  });

  it.each([
    { left: -1, right: 5, factor: 0.5, area: 16 },
    { left: 4, right: 6, factor: 1, area: 0 },
    { left: 5, right: 6, factor: 1, area: 0 },
    { left: 0, right: 2, factor: 0, area: 0 },
  ])('weighs region [$left,$right] with participation $factor', ({ left, right, factor, area }) => {
    const { assembled, dead } = fixture({ q: 1, region: { normal: [0, 0, 1], points: rectangle(left, right) } }, 'quad', false, factor);
    expect(assembled().report.addedT.get(dead.id) ?? 0).toBeCloseTo(area * factor / G, 10);
  });
});

it.each(['local', 'projected'] as const)(
  '#2607 a rounded zero normal component cannot certify zero regional mass (%s)', frame => {
    modelStore.clear(); historyStore.clear(); uiStore.analysisMode = 'pro';
    const d = 2 ** -27;
    const nodes = [modelStore.addNode(0, 0, 0), modelStore.addNode(1 + d, 1, 0), modelStore.addNode(1, 1 - d, 1)] as [number, number, number];
    for (const id of nodes) modelStore.addSupport(id, 'fixed3d');
    const id = modelStore.addPlate(nodes, 1, 0.15);
    const dead = modelStore.model.loadCases.find(c => c.type === 'D')!;
    modelStore.addSurfaceLoad3D(id, 1 / (d * d), dead.id, { on: 'plate', frame, dir: [0, 0, -1],
      region: { normal: [1, 0, 0], points: [[0, -1, -1], [0, 2, -1], [0, 2, 2], [0, -1, 2]] } });
    const factors = [{ caseId: dead.id, name: dead.name, type: dead.type, factor: 1, basis: 'stated' as const }];
    const model = modelStore.model;
    const input = buildSolverInput3D({ ...model, loads: [] }, false, false)!;
    const refusal = tp('svc.clippedPressureMass', { case: '#' + dead.id + ' (' + dead.name + ')', id });
    expect.soft(() => caseMassLoads(model, factors, false)).toThrow(refusal);
    expect(() => withMassSource(model, model.loadCases, { kind: 'custom', factors }, input)).toThrow(refusal);
  },
);
