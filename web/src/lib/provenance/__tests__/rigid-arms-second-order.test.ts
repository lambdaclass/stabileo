import { describe, expect, it } from 'vitest';
import { assessProject } from '../applicability';
import { ANALYSIS_KINDS, type FeatureSnapshot } from '../model-features';
import { unknownStamp } from '../solve-stamp';

const column = (o: { offset?: unknown; constraints?: unknown[]; perCombination?: string } = {}) => ({
  analysisMode: 'pro',
  nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }], [3, { x: 0, y: 0, z: 3.5 }], [4, { x: 0.15, y: 0.15, z: 3 }]],
  elements: [[1, { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, materialId: 1, sectionId: 1, ...(o.offset ? { offset: o.offset } : {}) }]],
  supports: [[1, { id: 1, nodeId: 1, type: 'fixed3d' }]], loads: [],
  sections: [[1, { id: 1, name: 'HEB 200', a: 0.00781, iz: 5.696e-5, iy: 2.003e-5, b: 0.2, h: 0.2, shape: 'H', tw: 0.009, tf: 0.015 }]],
  materials: [[1, { id: 1, name: 'S275', e: 210000, nu: 0.3, rho: 78.5, fy: 275 }]],
  ...(o.constraints ? { constraints: o.constraints } : {}),
  ...(o.perCombination ? { analysis: { perCombination: o.perCombination } } : {}),
}) as unknown as FeatureSnapshot;

const told = (snapshot: FeatureSnapshot, run: string[] = ['pdelta']) =>
  assessProject(snapshot, { ...unknownStamp(), resultsVersion: 1, analyses: run, recorded: ANALYSIS_KINDS } as never, 'pro').changes.some((change) => change.id === 'rigid-arms-second-order');

describe('who is told that rigid arms had no second-order effect', () => {
  it('a column with a rigid end along its axis, in its own axes or in global ones', () => {
    expect(told(column({ offset: { frame: 'local', j: { x: -0.5, y: 0, z: 0 } } }))).toBe(true);
    expect(told(column({ offset: { frame: 'global', j: { x: 0, y: 0, z: -0.5 } } }))).toBe(true);
  });
  it('a column set off sideways only where nothing but its load can hold it from twisting', () => {
    const aside = { offset: { frame: 'local', i: { x: 0, y: 0.2, z: 0 }, j: { x: 0, y: 0.2, z: 0 } } };
    expect(told(column(aside))).toBe(true);
    expect(told(column({ offset: { frame: 'global', j: { x: 0.2, y: 0, z: 0 } } }))).toBe(true);
    expect(told(column({ offset: { frame: 'global', i: { x: 0.2, y: 0, z: 0 } } }))).toBe(false);
    const framed = column(aside) as unknown as { elements: unknown[] };
    framed.elements.push([2, { id: 2, type: 'frame', nodeI: 2, nodeJ: 4, materialId: 1, sectionId: 1, offset: { frame: 'global', i: { x: 0, y: 0, z: -0.2 }, j: { x: 0, y: 0, z: -0.2 } } }]);
    expect(told(framed as unknown as FeatureSnapshot)).toBe(false);
  });
  it('a link that holds two separate nodes, and not one between nodes at the same point', () => {
    expect(told(column({ constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 3 }] }))).toBe(true);
    expect(told(column({ constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 2 }] }))).toBe(false);
    expect(told(column({ constraints: [{ type: 'eccentricConnection', masterNode: 2, slaveNode: 3, offsetX: 0, offsetY: 0, offsetZ: 0.5 }] }))).toBe(true);
    expect(told(column({ constraints: [{ type: 'eccentricConnection', masterNode: 2, slaveNode: 3, offsetX: 0, offsetY: 0, offsetZ: 0 }] }))).toBe(false);
  });
  it('not a building whose only links tie the slab around each column', () => {
    const tie = { type: 'rigidLink', masterNode: 2, slaveNode: 4, dofs: [0, 1, 2, 3, 4, 5] };
    const slab = { quads: [[1, { id: 1, nodes: [4, 5, 6, 7] }]] };
    expect(told({ ...column({ constraints: [tie] }), ...slab } as unknown as FeatureSnapshot)).toBe(false);
    expect(told({ ...column({ constraints: [tie, { type: 'rigidLink', masterNode: 2, slaveNode: 3 }] }), ...slab } as unknown as FeatureSnapshot)).toBe(true);
  });
  it('a level link to a bracket or to a support beside the column', () => {
    expect(told(column({ constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 4 }] }))).toBe(true);
    const beside = { ...column({ constraints: [{ type: 'rigidLink', masterNode: 1, slaveNode: 5 }] }), nodes: [[1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 3 }], [5, { x: 0.4, y: 0, z: 0 }]], supports: [[1, { id: 1, nodeId: 5, type: 'pinned3d' }]] };
    expect(told(beside as unknown as FeatureSnapshot)).toBe(true);
  });
  it('a level link that holds a member, unless the slab mesh made it', () => {
    const beside = column({ constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 4 }] }) as unknown as { elements: unknown[] };
    beside.elements.push([2, { id: 2, type: 'frame', nodeI: 4, nodeJ: 3, materialId: 1, sectionId: 1 }]);
    expect(told(beside as unknown as FeatureSnapshot)).toBe(true);
    const saved = { ...beside, footprintLinks: [{ index: 0, masterNode: 2, slaveNode: 4, dofs: [0, 1, 2, 3, 4, 5], owners: [7] }] };
    expect(told(saved as unknown as FeatureSnapshot)).toBe(false);
  });
  it('with P-Delta, buckling, large displacements or combinations solved with P-Delta, and not with a linear run alone', () => {
    const rigid = { offset: { frame: 'local', j: { x: -0.5, y: 0, z: 0 } } };
    expect(told(column(rigid), ['buckling'])).toBe(true);
    expect(told(column({ constraints: [{ type: 'rigidLink', masterNode: 2, slaveNode: 3 }] }), ['nonlinear'])).toBe(true);
    expect(told(column({ ...rigid, perCombination: 'pdelta' }), ['linear'])).toBe(true);
    expect(told(column(rigid), ['linear'])).toBe(false);
    expect(told(column(), ['pdelta'])).toBe(false);
  });
});
