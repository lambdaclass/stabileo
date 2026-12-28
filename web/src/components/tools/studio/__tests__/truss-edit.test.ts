import { describe, expect, it } from 'vitest';
import { addBar, addNode, moveNode, removeBar, removeNode } from '../truss/edit';
import { stretches } from '../kit/draw';
import { shapeGeometry, type Geometry } from '../truss/shapes';
import { MAX_BARS, MAX_NODES } from '../truss/state';

const pratt = () => shapeGeometry('pratt', 12, 1.5, 6);
const sound = (g: Geometry) => {
  for (const b of g.bars) expect(b.a !== b.b && b.a < g.nodes.length && b.b < g.nodes.length).toBe(true);
  for (const s of g.supports) expect(s.node).toBeLessThan(g.nodes.length);
  const held = new Set([...g.bars.flatMap(b => [b.a, b.b]), ...g.supports.map(s => s.node)]);
  expect(held.size).toBe(g.nodes.length);
};
const ends = (g: Geometry) => g.bars.map(b => [g.nodes[b.a], g.nodes[b.b]].map(n => `${n.x},${n.z}`).sort().join(' '));

describe('drawing a truss by hand', () => {
  it('a joint moves with its mirror image, and alone when symmetry is off', () => {
    const g = pratt(), node = g.nodes.findIndex(n => n.chord === 'top' && n.x === 2), twin = g.nodes.findIndex(n => n.chord === 'top' && n.x === 10);
    const both = moveNode(g, node, { x: 2.52, z: 2.48 }, 12, true, 0.1);
    expect(both.nodes[node]).toMatchObject({ x: 2.5, z: 2.5 });
    expect(both.nodes[twin]).toMatchObject({ x: 9.5, z: 2.5 });
    const one = moveNode(g, node, { x: 2.52, z: 2.48 }, 12, false, 0.1);
    expect(one.nodes[twin]).toEqual(g.nodes[twin]);
    expect(one.nodes[node]).toMatchObject({ x: 2.5, z: 2.5 });
  });

  it('the joint at the crown stays at midspan while there is symmetry', () => {
    const g = shapeGeometry('gable', 12, 2, 6), crown = g.nodes.findIndex(n => n.chord === 'top' && n.x === 6);
    expect(moveNode(g, crown, { x: 7, z: 3 }, 12, true, 0.1).nodes[crown]).toMatchObject({ x: 6, z: 3 });
    expect(moveNode(g, crown, { x: 7, z: 3 }, 12, false, 0.1).nodes[crown].x).not.toBe(6);
  });

  it('catches the height of the other joints when it passes near', () => {
    const g = pratt(), node = g.nodes.findIndex(n => n.chord === 'top' && n.x === 2);
    expect(moveNode(g, node, { x: 2, z: 1.55 }, 12, false, 0.1).nodes[node].z).toBe(1.5);
  });

  it('joins two joints once, in the group of the chord they share', () => {
    const g = pratt(), at = (x: number, chord: string) => g.nodes.findIndex(n => n.x === x && n.chord === chord);
    const more = addBar(g, at(2, 'top'), at(6, 'top'));
    expect(more.bars.at(-1)).toMatchObject({ group: 'top' });
    expect(addBar(more, at(6, 'top'), at(2, 'top'))).toBe(more);
    expect(addBar(g, 3, 3)).toBe(g);
    expect(addBar(g, at(2, 'top'), at(2, 'bottom')).bars.length).toBe(g.bars.length);
  });

  it('a new joint comes with its bar, on the nearer chord', () => {
    const g = pratt(), high = addNode(g, 0, { x: 3.04, z: 1.96 }, 0.1), low = addNode(g, 0, { x: 3, z: -0.5 }, 0.1);
    expect(high.nodes.at(-1)).toEqual({ x: 3, z: 2, chord: 'top' });
    expect(high.bars.at(-1)).toMatchObject({ a: 0, b: g.nodes.length });
    expect(low.nodes.at(-1)!.chord).toBe('bottom');
  });

  it('what is taken out leaves every other bar where it was, no loose joint, and the supports', () => {
    const g = pratt();
    g.bars.forEach((_, k) => {
      const less = removeBar(g, k);
      sound(less);
      expect(ends(less)).toEqual(ends(g).filter((_, j) => j !== k));
    });
    g.nodes.forEach((_, k) => {
      const less = removeNode(g, k);
      sound(less);
      expect(ends(less)).toEqual(ends(g).filter((_, j) => g.supports.some(s => s.node === k) || (g.bars[j].a !== k && g.bars[j].b !== k)));
      expect(less.supports).toHaveLength(g.supports.length);
    });
  });

  it('stops at the largest truss a link can hold', () => {
    let g = pratt();
    for (let k = 0; k < 200; k++) g = addNode(g, 0, { x: k / 10, z: 3 }, 0.1);
    expect(g.nodes).toHaveLength(MAX_NODES);
    for (let a = 0; a < 20; a++) for (let b = a + 1; b < 40; b++) g = addBar(g, a, b);
    expect(g.bars).toHaveLength(MAX_BARS);
  });
});

describe('a line drawn only where it holds', () => {
  it('breaks where a point is left out instead of joining across it', () => {
    expect(stretches([1, 2, 9, 3, 9, 9, 4, 5], v => v < 5.5)).toEqual([[1, 2], [3], [4, 5]]);
    expect(stretches([9, 9], v => v < 5)).toEqual([]);
  });
});
