import { describe, it, expect, beforeEach } from 'vitest';
import { modelStore, uiStore, historyStore } from '../../store';
import { meshedCenterlineInput, meshedDynamicInput } from '../../store/dynamic-input';
import { onMembers, onMemberNodes } from '../eigen-mesh';
import { solveModal3D, solveBuckling3D } from '../wasm-solver';
import { eigenDivisionsOf, EIGEN_DIVISIONS_RECOMMENDED } from '../analysis-settings';
import { requireStructureInput } from '../model-input-numbers';
import { subdivideForAnalysis } from '../../model/edit/analysis-subdivision';

type Modes = { modes: Array<{ frequency?: number; loadFactor?: number; displacements: Array<{ nodeId: number }> }> };

const proModal = () => { const d = meshedDynamicInput(); return onMembers(solveModal3D(d.input, d.densities, 6), d.sub) as unknown as Modes; };
const proBuckling = () => { const m = meshedCenterlineInput(); return onMembers(solveBuckling3D(m.input, 4), m.sub) as unknown as Modes; };
const freqs = (r: Modes) => r.modes.map((m) => m.frequency!);
const factors = (r: Modes) => r.modes.map((m) => m.loadFactor!);
const same = (got: number[], want: number[], rel: number) => want.forEach((w, i) => expect(Math.abs(got[i]! / w - 1), `mode ${i + 1}: ${got[i]} against ${w}`).toBeLessThan(rel));

describe('PRO eigen analyses on the elements per member the project states', () => {
  beforeEach(async () => {
    historyStore.clear();
    uiStore.analysisMode = 'pro';
    await modelStore.loadExample('3d-portal-frame');
  });

  it('absent, the setting is the recommended 4; a project states 1, 2, 4 or 8 and nothing else', () => {
    expect(eigenDivisionsOf(modelStore.analysis)).toBe(EIGEN_DIVISIONS_RECOMMENDED);
    expect(EIGEN_DIVISIONS_RECOMMENDED).toBe(4);
    const model = (analysis: object) => ({ nodes: [], elements: [], supports: [], materials: [], sections: [], analysis });
    for (const n of [1, 2, 4, 8]) expect(() => requireStructureInput(model({ eigenDivisions: n }) as never)).not.toThrow();
    for (const n of [0, 3, 16, '4']) expect(() => requireStructureInput(model({ eigenDivisions: n }) as never)).toThrow(/analysis\.eigenDivisions/);
  });

  it('cutting each member into n solves the same model as subdividing it by hand, and 1 leaves it whole', () => {
    const pieces = { modal: freqs(proModal()), buckling: factors(proBuckling()) };
    modelStore.setAnalysis({ eigenDivisions: 1 });
    const whole = { modal: freqs(proModal()), buckling: factors(proBuckling()) };
    expect(whole.modal[2]! / pieces.modal[2]! - 1, 'one element per member overestimates the third frequency').toBeGreaterThan(0.05);
    expect(whole.buckling[2]! / pieces.buckling[2]! - 1, 'one element per member overestimates the third buckling factor').toBeGreaterThan(0.05);
    for (const id of [...modelStore.elements.keys()]) expect(modelStore.subdivideElement(id, 4)).toBe(true);
    same(freqs(proModal()), pieces.modal, 1e-6);
    same(factors(proBuckling()), pieces.buckling, 1e-6);
  });

  it('modes come back on the model\'s own nodes, every mode, whatever the divisions', () => {
    const nodes = [...modelStore.nodes.keys()].sort((a, b) => a - b);
    for (const n of [1, 2, 8] as const) {
      modelStore.setAnalysis({ eigenDivisions: n });
      for (const m of [...proModal().modes, ...proBuckling().modes]) expect([...new Set(m.displacements.map((d) => d.nodeId))].sort((a, b) => a - b)).toEqual(nodes);
    }
  });

  it('a change of divisions is one undo step and retires the results on hand', () => {
    const v = modelStore.modelVersion;
    modelStore.setAnalysis({ eigenDivisions: 2 });
    expect(modelStore.modelVersion).toBeGreaterThan(v);
    expect(eigenDivisionsOf(modelStore.analysis)).toBe(2);
    historyStore.undo();
    expect(eigenDivisionsOf(modelStore.analysis)).toBe(EIGEN_DIVISIONS_RECOMMENDED);
  });
});

describe('the pieces of an analysis keep what refers to their member', () => {
  it('a group holds its members\' pieces, and the nodes along a member whose ends it holds', () => {
    const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 4, y: 0, z: 0 }], [3, { id: 3, x: 4, y: 0, z: 3 }]]);
    const elements = new Map([
      [1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1 }],
      [2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, materialId: 1, sectionId: 1 }],
    ]);
    const groups = new Map([
      [7, { id: 7, members: { elements: [1] } }],
      [8, { id: 8, members: { nodes: [2, 3] } }],
    ]);
    const sub = subdivideForAnalysis({ nodes, elements, supports: new Map(), loads: [], materials: new Map(), sections: new Map(), groups } as never, 4);
    expect(sub.model.groups!.get(7)!.members.elements).toEqual(sub.segments.get(1));
    expect(sub.model.groups!.get(8)!.members.nodes).toEqual([2, 3, ...sub.inner.get(2)!]);
    expect(sub.segments.get(1)).toHaveLength(4);
  });

  it('a dynamic result lists the model\'s nodes only', () => {
    const sub = { model: {} as never, segments: new Map([[1, [1, 5]]]), inner: new Map([[1, [9]]]) };
    const r = { nSteps: 2, nodeHistories: [{ nodeId: 1 }, { nodeId: 9 }, { nodeId: 2 }], peakDisplacements: [{ nodeId: 9, ux: 1 }, { nodeId: 2, ux: 0.5 }], timeSteps: [0, 1] };
    const out = onMemberNodes(r, sub);
    expect(out.nodeHistories.map((h) => h.nodeId)).toEqual([1, 2]);
    expect(out.peakDisplacements.map((h) => h.nodeId)).toEqual([2]);
    expect(out.timeSteps).toEqual([0, 1]);
  });
});
