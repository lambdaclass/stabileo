import { describe, it, expect, afterEach } from 'vitest';
import type { JSONModel } from '../load-fixture';
import { modelStore } from '../../store';

const material = { id: 7, name: 'H-30', e: 28000, nu: 0.2, rho: 25 };
const node = (id: number, x: number, y: number, z = 0) => ({ id, x, y, z });

const fixture: JSONModel = {
  name: 'shell loads', materials: [material], sections: [], elements: [], supports: [], constraints: [], combinations: [],
  loadCases: [{ id: 1, type: 'D', name: 'Dead' }],
  nodes: [node(11, 0, 0), node(12, 2, 0), node(13, 2, 2), node(14, 0, 2), node(15, 4, 0, 1)],
  quads: [{ id: 40, nodes: [11, 12, 13, 14], materialId: 7, thickness: 0.2 }],
  plates: [{ id: 90, nodes: [12, 15, 13], materialId: 7, thickness: 0.2 }],
  loads: [
    { type: 'surface3d', data: { id: 1, quadId: 40, q: 3, caseId: 1 } },
    { type: 'surface3d', data: { id: 2, quadId: 90, on: 'plate', q: 5, caseId: 1, frame: 'projected', dir: [0, 0, -1], perPlanArea: true } },
  ],
};

afterEach(() => modelStore.clear());

describe('a fixture\'s loads on shells', () => {
  it('land on the shell they name, whatever ids it is given, and keep how they act', async () => {
    await modelStore.loadExample('shell-loads', async () => fixture);
    const quad = [...modelStore.quads.values()][0]!, plate = [...modelStore.plates.values()][0]!;
    const [onQuad, onPlate] = modelStore.loads.map((l) => l.data as unknown as Record<string, unknown>);
    expect(onQuad).toMatchObject({ quadId: quad.id, q: 3 });
    expect(onQuad!.on).toBeUndefined();
    expect(onPlate).toMatchObject({ quadId: plate.id, on: 'plate', q: 5, frame: 'projected', dir: [0, 0, -1], perPlanArea: true });
  });
});
