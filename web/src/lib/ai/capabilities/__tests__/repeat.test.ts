import { describe, expect, it } from 'vitest';
import { applyRepeat, parseRepeat } from '../repeat';
import { outcomeFromToolCall } from '../build-model';

const R = 30;
const H = 8;
const RISE = 3;
const corner = (k: number) => [R * Math.cos((k * Math.PI) / 3), R * Math.sin((k * Math.PI) / 3)];

function hexSector(withBothEdges: boolean) {
  const [x0, y0] = corner(0);
  const [x1, y1] = corner(1);
  const nodes = [
    { id: 1, x: 0, y: 0, z: H + RISE },
    { id: 2, x: x0, y: y0, z: H },
    { id: 3, x: x0, y: y0, z: 0 },
    { id: 4, x: x1, y: y1, z: H },
    { id: 5, x: x1, y: y1, z: 0 },
  ];
  const elements = [
    { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 },
    { id: 2, type: 'frame', nodeI: 3, nodeJ: 2, sectionId: 1, materialId: 1 },
    { id: 3, type: 'frame', nodeI: 2, nodeJ: 4, sectionId: 1, materialId: 1 },
    ...(withBothEdges ? [
      { id: 4, type: 'frame', nodeI: 1, nodeJ: 4, sectionId: 1, materialId: 1 },
      { id: 5, type: 'frame', nodeI: 5, nodeJ: 4, sectionId: 1, materialId: 1 },
    ] : []),
  ];
  const supports = [
    { id: 1, nodeId: 3, type: 'fixed3d' },
    ...(withBothEdges ? [{ id: 2, nodeId: 5, type: 'fixed3d' }] : []),
  ];
  const loads = [
    { type: 'nodal3d', data: { id: 1, nodeId: 1, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0 } },
    { type: 'nodal3d', data: { id: 2, nodeId: 2, fx: 5, fy: 0, fz: -2, mx: 0, my: 0, mz: 0 } },
    { type: 'distributed3d', data: { id: 3, elementId: 1, qYI: 0, qYJ: 0, qZI: -1, qZJ: -1 } },
  ];
  return { nodes, elements, supports, loads };
}

const tuples = (xs: Array<{ id: number } & Record<string, unknown>>) => xs.map((x) => [x.id, x] as [number, Record<string, unknown>]);

describe('create_model repeat', () => {
  it('turns one sector of a hexagonal roof into the whole roof, sharing the edges', () => {
    for (const both of [true, false]) {
      const s = hexSector(both);
      const out = applyRepeat(
        { nodes: tuples(s.nodes), elements: tuples(s.elements), supports: tuples(s.supports), loads: s.loads },
        parseRepeat([{ copies: 5, rotate_deg: 60 }], true), true, 20_000,
      );
      expect(out.nodes).toHaveLength(13);
      expect(out.elements).toHaveLength(18);
      expect(out.supports).toHaveLength(6);
      const nodal = out.loads.filter((l) => (l as { type: string }).type === 'nodal3d');
      expect(nodal.filter((l) => (l as { data: { fz: number } }).data.fz === -10)).toHaveLength(1);
      expect(nodal.filter((l) => (l as { data: { fz: number } }).data.fz === -2)).toHaveLength(6);
      expect(out.loads.filter((l) => (l as { type: string }).type === 'distributed3d')).toHaveLength(6);
      const ids = out.nodes.map(([id]) => id);
      expect(new Set(ids).size).toBe(ids.length);
    }
  });

  it('turns horizontal nodal forces with the copy and keeps member ends on real nodes', () => {
    const s = hexSector(false);
    const out = applyRepeat(
      { nodes: tuples(s.nodes), elements: tuples(s.elements), supports: tuples(s.supports), loads: s.loads },
      parseRepeat([{ copies: 1, rotate_deg: 90 }], true), true, 20_000,
    );
    const pushed = out.loads.map((l) => (l as { data: Record<string, number> }).data).filter((d) => d.fz === -2);
    expect(pushed).toHaveLength(2);
    expect(pushed[1].fx).toBeCloseTo(0, 9);
    expect(pushed[1].fy).toBeCloseTo(5, 9);
    const ids = new Set(out.nodes.map(([id]) => id));
    for (const [, e] of out.elements) expect(ids.has(Number(e.nodeI)) && ids.has(Number(e.nodeJ))).toBe(true);
  });

  it('shifts a 2D bay along x and merges the shared column', () => {
    const nodes = [{ id: 1, x: 0, y: 0 }, { id: 2, x: 0, y: 4 }, { id: 3, x: 6, y: 4 }, { id: 4, x: 6, y: 0 }];
    const elements = [
      { id: 1, type: 'frame', nodeI: 1, nodeJ: 2, sectionId: 1, materialId: 1 },
      { id: 2, type: 'frame', nodeI: 2, nodeJ: 3, sectionId: 1, materialId: 1 },
      { id: 3, type: 'frame', nodeI: 4, nodeJ: 3, sectionId: 1, materialId: 1 },
    ];
    const out = applyRepeat(
      { nodes: tuples(nodes), elements: tuples(elements), supports: tuples([{ id: 1, nodeId: 1, type: 'fixed' }, { id: 2, nodeId: 4, type: 'fixed' }]), loads: [] },
      parseRepeat([{ copies: 3, translate: [6, 0] }], false), false, 20_000,
    );
    expect(out.nodes).toHaveLength(10);
    expect(out.elements).toHaveLength(9);
    expect(out.supports).toHaveLength(5);
    expect(out.nodes.every(([, d]) => d.z === undefined)).toBe(true);
  });

  it('refuses a turn in 2D, an empty step and a model past the limit', () => {
    expect(() => parseRepeat([{ copies: 2, rotate_deg: 90 }], false)).toThrow('3D models only');
    expect(() => parseRepeat([{ copies: 2 }], true)).toThrow('needs rotate_deg or translate');
    expect(() => parseRepeat([{ copies: 0, translate: [1, 0] }], true)).toThrow('copies');
    expect(() => parseRepeat([{ copies: 1, translate: [1] }], true)).toThrow('translate');
    const s = hexSector(true);
    expect(() => applyRepeat(
      { nodes: tuples(s.nodes), elements: tuples(s.elements), supports: tuples(s.supports), loads: [] },
      parseRepeat([{ copies: 300, translate: [100, 0, 0] }], true), true, 1000,
    )).toThrow('over the 1000');
  });

  it('builds the whole hexagonal shed from one sector through the tool call', () => {
    const s = hexSector(true);
    const outcome = outcomeFromToolCall('create_model', {
      analysisMode: '3d',
      ...s,
      materials: [{ id: 1, name: 'Steel', e: 200000, nu: 0.3, rho: 78.5, fy: 250 }],
      sections: [{ id: 1, name: 'IPE 300', a: 0.00538, iy: 8.356e-5, iz: 6.04e-6 }],
      repeat: [{ copies: 5, rotate_deg: 60 }],
      interpretation: 'Hexagonal shed',
    });
    expect(outcome?.kind).toBe('snapshot');
    const snap = (outcome as { snapshot: Record<string, unknown[]> }).snapshot;
    expect(snap.nodes).toHaveLength(13);
    expect(snap.elements).toHaveLength(18);
    expect(snap.supports).toHaveLength(6);
    expect((snap as unknown as { nextId: { node: number; element: number } }).nextId).toMatchObject({ node: 14, element: 19 });
    expect((outcome as { changeSummary: string }).changeSummary).toContain('13');
  });
});
