import { describe, it, expect } from 'vitest';
import { stairDemands, type StairShell } from '../stair-demands';

type Q = { x0: number; x1: number; y0: number; y1: number; z: number };
function model(foot: Q[], head: Q[] = [{ x0: 3.52, x1: 4.5, y0: 0, y1: 1.2, z: 1.75 }]) {
  const nodes = new Map<number, { x: number; y: number; z?: number }>();
  const quads = new Map<number, StairShell>();
  const ids = new Map<string, number>();
  const node = (x: number, y: number, z: number) => {
    const k = `${x}|${y}|${z}`;
    if (!ids.has(k)) { ids.set(k, ids.size + 1); nodes.set(ids.size, { x, y, z }); }
    return ids.get(k)!;
  };
  let qid = 0;
  const quad = (q: Q) => { const id = ++qid; quads.set(id, { id, nodes: [node(q.x0, q.y0, q.z), node(q.x1, q.y0, q.z), node(q.x1, q.y1, q.z), node(q.x0, q.y1, q.z)], thickness: 0.18 }); };
  const [b0, b1, c0, c1] = [node(1, 0, 0), node(1, 1.2, 0), node(3.52, 0, 1.75), node(3.52, 1.2, 1.75)];
  quads.set(100, { id: 100, nodes: [b0, c0, c1, b1], thickness: 0.18 });
  for (const q of [...foot, ...head]) quad(q);
  const [s] = stairDemands({ nodes, quads, entries: [], live: 5 });
  return s!;
}

describe("a stair's landings read from the shells joined to its flight", () => {
  it.skip('known wrong result: #2670 reads a foot landing wider than the flight, its length along the run', () => {
    expect(model([{ x0: 0, x1: 1, y0: -0.5, y1: 1.7, z: 0 }]).spec.landingBottom).toBeCloseTo(1, 9);
  });

  it.skip('known wrong result: #2670 reads a head landing wider than the flight', () => {
    expect(model([{ x0: 0, x1: 1, y0: 0, y1: 1.2, z: 0 }], [{ x0: 3.52, x1: 4.5, y0: -0.3, y1: 2, z: 1.75 }]).spec.landingTop).toBeCloseTo(0.98, 9);
  });

  it.skip('known wrong result: #2670 stops a landing at a gap: a shell past it is not part of the landing', () => {
    expect(model([{ x0: 0.5, x1: 1, y0: 0, y1: 1.2, z: 0 }, { x0: -1.5, x1: -0.5, y0: 0, y1: 1.2, z: 0 }]).spec.landingBottom).toBeCloseTo(0.5, 9);
  });

  it('reads a landing made of two shells that touch, to its far end', () => {
    expect(model([{ x0: 0.5, x1: 1, y0: 0, y1: 1.2, z: 0 }, { x0: -0.5, x1: 0.5, y0: 0, y1: 1.2, z: 0 }]).spec.landingBottom).toBeCloseTo(1.5, 9);
  });

  it('reads a landing as wide as the flight', () => {
    expect(model([{ x0: 0, x1: 1, y0: 0, y1: 1.2, z: 0 }]).spec.landingBottom).toBeCloseTo(1, 9);
  });

  it('reads no landing beside the flight, off its width', () => {
    expect(model([{ x0: 0, x1: 1, y0: 1.5, y1: 2.5, z: 0 }]).spec.landingBottom).toBeCloseTo(0, 9);
  });
});
