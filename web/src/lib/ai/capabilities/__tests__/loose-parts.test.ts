import { describe, expect, it } from 'vitest';
import { outcomeFromToolCall } from '../build-model';
import { AiActionError } from '../limits';
import { floatingSnapshotNodes } from '../validate-snapshot';

const MAT = [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }];
const SEC = [{ id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6 }];
const portal = {
  analysisMode: '3d',
  nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 6 }, { id: 3, x: 8, y: 0, z: 6 }, { id: 4, x: 8, y: 0, z: 0 }],
  elements: [
    { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 },
    { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 },
    { id: 3, type: 'frame', nodeI: 3, nodeJ: 4, sectionId: 1, materialId: 1 },
  ],
  materials: MAT, sections: SEC,
  supports: [{ id: 1, nodeId: 1, type: 'fixed3d' }, { id: 2, nodeId: 4, type: 'fixed3d' }],
  interpretation: 'A portal',
};

describe('a part the AI leaves joined to nothing supported', () => {
  it('is refused in a new model, with its nodes named', () => {
    const loose = {
      ...portal,
      nodes: [...portal.nodes, { id: 5, x: 0.5, y: 0, z: 4.5 }, { id: 6, x: 0.5, y: 6, z: 4.5 }],
      elements: [...portal.elements, { id: 4, type: 'frame', nodeI: 5, nodeJ: 6, sectionId: 1, materialId: 1 }],
    };
    expect(() => outcomeFromToolCall('create_model', loose)).toThrow(AiActionError);
    expect(() => outcomeFromToolCall('create_model', loose)).toThrow(/nodes 5, 6 are joined to no support/);
    expect(outcomeFromToolCall('create_model', portal)?.kind).toBe('snapshot');
  });

  it('is refused in an edit, but a part already loose before it is not the AI\'s', () => {
    const current = (outcomeFromToolCall('create_model', portal) as { snapshot: Record<string, unknown> }).snapshot;
    const runway = { add_nodes: [{ id: 5, x: 0.5, y: 0, z: 4.5 }, { id: 6, x: 0.5, y: 6, z: 4.5 }], add_elements: [{ id: 4, type: 'frame', nodeI: 5, nodeJ: 6, sectionId: 1, materialId: 1 }], interpretation: 'runway' };
    expect(() => outcomeFromToolCall('edit_model', runway, current)).toThrow(/nodes 5, 6/);
    const seated = { add_nodes: [{ id: 5, x: 0, y: 6, z: 6 }], add_elements: [{ id: 4, type: 'frame', nodeI: 2, nodeJ: 5, sectionId: 1, materialId: 1 }], interpretation: 'tie' };
    expect(outcomeFromToolCall('edit_model', seated, current)?.kind).toBe('snapshot');
    const already = { ...current, nodes: [...(current.nodes as unknown[]), [9, { id: 9, x: 3, y: 3, z: 3 }], [10, { id: 10, x: 4, y: 3, z: 3 }]], elements: [...(current.elements as unknown[]), [9, { id: 9, type: 'frame', nodeI: 9, nodeJ: 10, sectionId: 1, materialId: 1 }]] };
    const brace = { add_elements: [{ id: 10, type: 'truss', nodeI: 1, nodeJ: 3, sectionId: 1, materialId: 1 }], interpretation: 'brace' };
    expect(outcomeFromToolCall('edit_model', brace, already)?.kind).toBe('snapshot');
  });

  it('counts springs and constraints as what holds a part', () => {
    const snap = { elements: [[1, { nodeI: 1, nodeJ: 2 }], [2, { nodeI: 3, nodeJ: 4 }]], supports: [[1, { nodeId: 1, type: 'fixed3d' }]], constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 3 }] };
    expect([...floatingSnapshotNodes(snap)]).toEqual([]);
    expect([...floatingSnapshotNodes({ ...snap, constraints: [] })].sort()).toEqual([3, 4]);
  });
});
