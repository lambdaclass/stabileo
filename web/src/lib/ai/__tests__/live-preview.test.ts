import { describe, it, expect } from 'vitest';
import { clearLivePreview, livePreview, previewOf, showLivePreview } from '../live-preview.svelte';

const at = (g: NonNullable<ReturnType<typeof previewOf>>, id: number) => {
  const n = g.nodes.find((k) => k.id === id)!;
  return [n.x, n.y, n.z];
};

describe('the ghost of a tool input written so far', () => {
  it('a grid building: columns between levels, beams on axes, slabs per bay, walls between levels', () => {
    const g = previewOf('create_building', {
      axes_x: [0, 5, 10], axes_y: [0, 4],
      levels: [
        { name: 'PB', elevation: 0 },
        { name: 'P1', elevation: 3, columns: [[0, 0], [2, 1]], beams: [{ from: [0, 0], to: [2, 0] }], slabs: [[0, 0]], walls: [{ from: [0, 1], to: [1, 1] }] },
      ],
    })!;
    const lines = g.elements.map((e) => [at(g, e.nodeI), at(g, e.nodeJ)]);
    expect(lines).toEqual([
      [[0, 0, 0], [0, 0, 3]],
      [[10, 4, 0], [10, 4, 3]],
      [[0, 0, 3], [10, 0, 3]],
    ]);
    expect(g.shells.map((s) => s.map((id) => at(g, id)))).toEqual([
      [[0, 4, 0], [5, 4, 0], [5, 4, 3], [0, 4, 3]],
      [[0, 0, 3], [5, 0, 3], [5, 4, 3], [0, 4, 3]],
    ]);
  });

  it('a half-written grid building draws what is complete and skips the rest', () => {
    const g = previewOf('create_building', {
      axes_x: [0, 5], axes_y: [0, 4],
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0], [1]], beams: [{ from: [0, 0] }] }, { name: 'P2' }],
    })!;
    expect(g.elements).toHaveLength(1);
    expect(g.shells).toHaveLength(0);
  });

  it('a building on the plan: columns, walls, beams, outlined slabs and a stair by its path', () => {
    const g = previewOf('create_building_on_plan', {
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }],
      columns: [{ at: [1, 2], from: 'PB', to: 'P1' }],
      walls: [{ from: [0, 0], to: [4, 0], bottom: 'PB', top: 'P1' }],
      beams: [{ from: [0, 0], to: [4, 0], level: 'P1' }],
      slabs: [{ level: 'P1', outline: [[0, 0], [4, 0], [4, 3]] }, { level: 'P1', at: [2, 2] }],
      stairs: [{ path: [[5, 0], [5, 2], [5, 4]], bottom: 'PB', top: 'P1' }],
    })!;
    expect(g.elements).toHaveLength(4);
    expect(at(g, g.elements[3]!.nodeJ)).toEqual([5, 4, 3]);
    expect(g.shells.map((s) => s.length)).toEqual([4, 3]);
  });

  it('a free 3D model by its nodes and members; a 2D one and generators have no ghost', () => {
    const g = previewOf('create_model', { analysisMode: '3d', nodes: [{ id: 7, x: 0, y: 0, z: 0 }, { id: 9, x: 0, y: 0, z: 3 }], elements: [{ nodeI: 7, nodeJ: 9 }, { nodeI: 7, nodeJ: 11 }] })!;
    expect(g.elements).toEqual([{ nodeI: 7, nodeJ: 9 }]);
    expect(previewOf('create_model', { analysisMode: '2d', nodes: [{ id: 1, x: 0, y: 0 }] })).toBeNull();
    expect(previewOf('create_multi_story_frame_3d', { n_floors: 3 })).toBeNull();
    expect(previewOf('create_building', null)).toBeNull();
  });

  it('a free model carries each member\'s catalogue profile, a thin bar when it has none, and its repeated sectors', () => {
    const g = previewOf('create_model', {
      analysisMode: '3d',
      sections: [{ id: 1, name: 'IPE 300' }, { id: 2, name: 'my plate girder' }],
      nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 0, y: 0, z: 4 }, { id: 3, x: 6, y: 0, z: 4 }],
      elements: [{ nodeI: 1, nodeJ: 2, sectionId: 1 }, { nodeI: 2, nodeJ: 3, sectionId: 2 }],
    })!;
    expect(g.solids).toEqual([
      { kind: 'member', a: [0, 0, 0], b: [0, 0, 4], w: 0.15, h: 0.3, profile: 'IPE 300' },
      { kind: 'member', a: [0, 0, 4], b: [6, 0, 4], w: 0.06, h: 0.06 },
    ]);
    const hex = previewOf('create_model', {
      analysisMode: '3d',
      sections: [{ id: 1, name: 'HEB 200' }],
      nodes: [{ id: 1, x: 0, y: 0, z: 11 }, { id: 2, x: 30, y: 0, z: 8 }],
      elements: [{ nodeI: 1, nodeJ: 2, sectionId: 1 }],
      repeat: [{ copies: 5, rotate_deg: 60 }],
    })!;
    expect(hex.nodes).toHaveLength(7);
    expect(hex.elements).toHaveLength(6);
    expect(hex.solids.every((s) => s.kind === 'member' && s.profile === 'HEB 200')).toBe(true);
    const half = previewOf('create_model', { analysisMode: '3d', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 1, y: 0, z: 0 }], elements: [{ nodeI: 1, nodeJ: 2 }], repeat: [{ copies: 2 }] })!;
    expect(half.elements).toHaveLength(1);
  });

  it('carries the sizes for a view with sections: columns and hanging beams, slabs and walls with their thickness', () => {
    const g = previewOf('create_building', {
      axes_x: [0, 5], axes_y: [0, 4], column_section: { b: 0.4, h: 0.3 }, beam_section: { b: 0.25, h: 0.5 }, slab_thickness: 0.15, wall_thickness: 0.2,
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0]], beams: [{ from: [0, 0], to: [1, 0] }], slabs: [[0, 0]], walls: [{ from: [0, 1], to: [1, 1] }] }],
    })!;
    expect(g.solids).toEqual([
      { kind: 'member', a: [0, 0, 0], b: [0, 0, 3], w: 0.4, h: 0.3 },
      { kind: 'wall', a: [0, 4], b: [5, 4], z0: 0, z1: 3, t: 0.2 },
      { kind: 'member', a: [0, 0, 3], b: [5, 0, 3], w: 0.25, h: 0.5, hang: true },
      { kind: 'slab', outline: [[0, 0, 3], [5, 0, 3], [5, 4, 3], [0, 4, 3]], t: 0.15 },
    ]);
  });

  it('a level written as same_as, and plan beams and slabs on several levels, are drawn on each', () => {
    const grid = previewOf('create_building', {
      axes_x: [0, 5], axes_y: [0, 4],
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3, columns: [[0, 0]] }, { name: 'P2', elevation: 6, same_as: 'P1' }],
    })!;
    expect(grid.elements).toHaveLength(2);
    const plan = previewOf('create_building_on_plan', {
      levels: [{ name: 'PB', elevation: 0 }, { name: 'P1', elevation: 3 }, { name: 'P2', elevation: 6 }],
      beams: [{ levels: ['P1', 'P2'], from: [0, 0], to: [4, 0], b: 0.2, h: 0.4 }],
      slabs: [{ levels: ['P1', 'P2'], outline: [[0, 0], [4, 0], [4, 3]], thickness: 0.12 }],
    })!;
    expect(plan.elements).toHaveLength(2);
    expect(plan.shells).toHaveLength(2);
    expect(plan.solids.map((s) => s.kind)).toEqual(['member', 'member', 'slab', 'slab']);
  });

  it('shows and clears the ghost, bumping the revision the viewport follows', () => {
    const r0 = livePreview.revision;
    showLivePreview({ nodes: [], elements: [], shells: [], solids: [] });
    expect(livePreview.fragment).toBeNull();
    showLivePreview(previewOf('create_model', { analysisMode: '3d', nodes: [{ id: 1, x: 0, y: 0, z: 0 }, { id: 2, x: 1, y: 0, z: 0 }], elements: [{ nodeI: 1, nodeJ: 2 }] }));
    expect(livePreview.fragment?.elements).toHaveLength(1);
    expect(livePreview.revision).toBe(r0 + 1);
    clearLivePreview();
    expect(livePreview.fragment).toBeNull();
    expect(livePreview.revision).toBe(r0 + 2);
  });
});
