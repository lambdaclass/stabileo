import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { slabDemands } from '../demands';
import { withMissingForces, type CheckLine, type RowStatus } from '../types';

const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 4, y: 0, z: 3 }], [3, { id: 3, x: 4, y: 4, z: 3 }], [4, { id: 4, x: 0, y: 4, z: 3 }]]);
const stress = (id: number, shear: boolean) => ({ elementId: id, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx: 12, my: 8, mxy: 0, ...(shear ? { qx: 30, qy: 20 } : {}) });
const quadSlab = (sets: Array<{ name: string; shear: boolean }>) => ({
  nodes, elements: new Map(), sections: new Map(), supportNodes: new Set([1, 2, 3, 4]),
  shells: { nodes, quads: new Map([[10, { id: 10, nodes: [1, 2, 3, 4], thickness: 0.2 }]]) },
  groups: [{ id: 1, name: 'L1', kind: 'slab', elements: [], quads: [10], plates: [] }],
  sets: sets.map((s) => ({ name: s.name, result: { quadStresses: [stress(10, s.shear)] } as unknown as AnalysisResults3D })),
});
const plateSlab = () => ({
  nodes, elements: new Map(), sections: new Map(), supportNodes: new Set([1, 2, 3, 4]),
  shells: { nodes, plates: new Map([[20, { id: 20, nodes: [1, 2, 3], thickness: 0.2 }], [21, { id: 21, nodes: [1, 3, 4], thickness: 0.2 }]]) },
  groups: [{ id: 1, name: 'L1', kind: 'slab', elements: [], quads: [], plates: [20, 21] }],
  sets: [{ name: 'U1', result: { plateStresses: [stress(20, false), stress(21, false)] } as unknown as AnalysisResults3D }],
});
const row: { verifications: CheckLine[]; status: RowStatus } = { verifications: [], status: 'ok' };

describe('a slab whose shells give no transverse shear', () => {
  it('reads the shear of a quad that gives it, as a complete combination', () => {
    const [d] = slabDemands(quadSlab([{ name: 'U1', shear: true }]) as never, () => 0.2);
    expect(d!.missing).toBeUndefined();
    expect(d!.combos).toHaveLength(1);
    expect(d!.q!.x.value).toBeGreaterThan(0);
    expect(withMissingForces(row, d!.missing, d!.combos!.length).status).toBe('ok');
  });

  it('names a combination whose quad gave no shear missing, and the row is withheld', () => {
    const [d] = slabDemands(quadSlab([{ name: 'U1', shear: true }, { name: 'U2', shear: false }]) as never, () => 0.2);
    expect(d!.missing).toEqual(['U2']);
    expect(d!.combos!.map((c) => c.combo)).toEqual(['U1']);
    const r = withMissingForces(row, d!.missing, d!.combos!.length);
    expect(r.status).toBe('fail');
    expect(r.verifications.find((v) => v.label === 'rcSheets.v.forcesMissing')?.demand).toBe('U2');
  });

  it('withholds a slab of triangles, whose shells carry no transverse shear', () => {
    const [d] = slabDemands(plateSlab() as never, () => 0.2);
    expect(d!.missing).toEqual(['U1']);
    expect(withMissingForces(row, d!.missing, d!.combos!.length).status).toBe('fail');
  });
});
