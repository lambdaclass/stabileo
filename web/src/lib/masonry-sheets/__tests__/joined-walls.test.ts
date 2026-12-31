import { describe, expect, it } from 'vitest';
import { joinedInLine } from '../walls';

type Input = Parameters<typeof joinedInLine>;

/** Walls of one shell each, in plan from a to b, between two elevations. */
function model(walls: Array<{ a: [number, number]; b: [number, number]; t?: number; z?: [number, number]; openings?: Array<{ offset: number; width: number; sill: number; height: number }> }>) {
  const nodes = new Map<number, { id: number; x: number; y: number; z: number }>(), quads = new Map<number, unknown>();
  const node = (x: number, y: number, z: number) => {
    for (const n of nodes.values()) if (n.x === x && n.y === y && n.z === z) return n.id;
    nodes.set(nodes.size + 1, { id: nodes.size + 1, x, y, z });
    return nodes.size;
  };
  const groups = walls.map(({ a, b, t = 0.18, z = [0, 2.7], openings }, i) => {
    quads.set(i + 1, { id: i + 1, materialId: 1, thickness: t, nodes: [node(...a, z[0]), node(...b, z[0]), node(...b, z[1]), node(...a, z[1])] });
    return { id: i + 1, name: `W${i + 1}`, kind: 'wall', elements: [], quads: [i + 1], plates: [], ...(openings ? { openings } : {}) };
  });
  return joinedInLine(groups as unknown as Input[0], { nodes, quads, plates: new Map() } as unknown as Input[1]).map((g) => [g.name, g.quads]);
}

describe('the pieces of one straight wall', () => {
  it('are one wall, under the first one\'s name, however many and in any order', () => {
    expect(model([{ a: [0, 0], b: [4.5, 0] }, { a: [9, 0], b: [4.5, 0] }, { a: [9, 0], b: [12, 0] }])).toEqual([['W1', [1, 2, 3]]]);
    expect(model([{ a: [0, 0], b: [3, 0] }, { a: [6, 0], b: [9, 0] }, { a: [3, 0], b: [6, 0] }])).toEqual([['W1', [1, 2, 3]]]);
    expect(model([{ a: [0, 0], b: [3, 4] }, { a: [3, 4], b: [6, 8] }])).toEqual([['W1', [1, 2]]]);
  });

  it('are apart from the wall that crosses them, a corner, another thickness or storey, and a wall that does not touch', () => {
    expect(model([{ a: [0, 0], b: [4, 0] }, { a: [4, 0], b: [8, 0] }, { a: [4, 0], b: [4, 5] }])).toEqual([['W1', [1, 2]], ['W3', [3]]]);
    for (const other of [{ a: [4, 0], b: [4, 3] }, { a: [4, 0], b: [8, 0], t: 0.13 }, { a: [4, 0], b: [8, 0], z: [2.7, 5.4] }, { a: [4.2, 0], b: [8, 0] }, { a: [4, 0], b: [8, 1] }] as const) {
      expect(model([{ a: [0, 0], b: [4, 0] }, other as never])).toHaveLength(2);
    }
  });

  it('keep the openings the whole wall declares, once; pieces with openings of their own stay apart', () => {
    const door = { offset: 1, width: 0.9, sill: 0, height: 2 };
    expect(model([{ a: [0, 0], b: [4, 0], openings: [door] }, { a: [4, 0], b: [8, 0], openings: [door] }])).toEqual([['W1', [1, 2]]]);
    expect(model([{ a: [0, 0], b: [4, 0], openings: [door] }, { a: [4, 0], b: [8, 0] }])).toHaveLength(2);
  });
});
