import { describe, it, expect } from 'vitest';
import pratt from '../fixtures/pratt-truss.json';
import howe from '../fixtures/howe-truss.json';
import { modelStore } from '../../store';
import { loadFixture } from '../load-fixture';

type Fixture = { nodes: Array<{ id: number; x: number; y: number }>; elements: Array<{ nodeI: number; nodeJ: number }> };

/** Each diagonal's slope read toward midspan: −1 when it descends toward the centre, +1 when it rises. */
function diagonalsTowardMidspan(f: Fixture): number[] {
  const at = new Map(f.nodes.map((n) => [n.id, n]));
  const xs = f.nodes.map((n) => n.x);
  const mid = (Math.min(...xs) + Math.max(...xs)) / 2;
  return f.elements.flatMap(({ nodeI, nodeJ }) => {
    const a = at.get(nodeI)!, b = at.get(nodeJ)!;
    if (a.x === b.x || a.y === b.y) return [];
    const [outer, inner] = Math.abs(a.x - mid) > Math.abs(b.x - mid) ? [a, b] : [b, a];
    return [Math.sign(inner.y - outer.y)];
  });
}

describe('the bundled Pratt and Howe trusses are what their names say', () => {
  it('Pratt: every diagonal descends toward midspan, so under gravity the diagonals pull', () => {
    const s = diagonalsTowardMidspan(pratt as Fixture);
    expect(s.length).toBe(4);
    expect(s.every((d) => d === -1)).toBe(true);
  });

  it('Howe: every diagonal rises toward midspan, the mirror of Pratt, on the same chords and posts', () => {
    const s = diagonalsTowardMidspan(howe as Fixture);
    expect(s.length).toBe(4);
    expect(s.every((d) => d === 1)).toBe(true);
    expect((howe as Fixture).nodes).toEqual((pratt as Fixture).nodes);
    const at = new Map((pratt as Fixture).nodes.map((n) => [n.id, n]));
    const chordsAndPosts = (f: Fixture) => f.elements
      .filter(({ nodeI, nodeJ }) => at.get(nodeI)!.x === at.get(nodeJ)!.x || at.get(nodeI)!.y === at.get(nodeJ)!.y)
      .map(({ nodeI, nodeJ }) => [Math.min(nodeI, nodeJ), Math.max(nodeI, nodeJ)].join('-'))
      .sort();
    expect(chordsAndPosts(howe as Fixture)).toEqual(chordsAndPosts(pratt as Fixture));
    expect(chordsAndPosts(pratt as Fixture).length).toBe((pratt as Fixture).elements.length - 4);
  });

  it('solved under their panel loads, Pratt diagonals are in tension and Howe diagonals in compression', () => {
    const diagonalForces = (f: unknown) => {
      modelStore.clear();
      loadFixture(f as never, modelStore.fixtureApi() as never);
      const out = modelStore.solve();
      if (typeof out === 'string' || !out) throw new Error('the truss must solve');
      return out.elementForces.filter((e) => e.elementId >= 14).map((e) => e.nStart);
    };
    const p = diagonalForces(pratt), h = diagonalForces(howe);
    modelStore.clear();
    expect(p).toHaveLength(4);
    expect(h).toHaveLength(4);
    expect(p.every((n) => n > 0)).toBe(true);
    expect(h.every((n) => n < 0)).toBe(true);
  });
});
