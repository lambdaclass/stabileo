import { describe, expect, it } from 'vitest';
import { punchingDemands } from '../demands';
import { beamRectangle, footprintScale, isRectangle } from '../section-shape';

const disc = (D: number) => ({ shape: 'CHS', b: D, h: D, a: Math.PI * D * D / 4 });
const tee = { shape: 'T', b: 0.8, h: 0.6, tw: 0.25, tf: 0.12, a: 0.8 * 0.12 + 0.25 * 0.48 };

describe('which sections the sheets read as a rectangle', () => {
  it.each([
    ['a rectangle', { shape: 'rect', b: 0.3, h: 0.5, a: 0.15 }, true],
    ['one of no stated shape', { b: 0.3, h: 0.5 }, true],
    ['a generic one that fills its box', { shape: 'generic', b: 0.3, h: 0.5, a: 0.15 }, true],
    ['a generic one that does not', { shape: 'generic', b: 0.3, h: 0.5, a: 0.11 }, false],
    ['a round one', disc(0.5), false],
    ['a round one from another program', { ...disc(0.5), shape: 'circle' }, false],
    ['a tube', { ...disc(0.5), t: 0.06, a: 0.083 }, false],
    ['a box', { shape: 'RHS', b: 0.4, h: 0.6, t: 0.08, a: 0.1344 }, false],
    ['an L', { shape: 'L', b: 0.6, h: 0.6, tw: 0.2, tf: 0.2, a: 0.2 }, false],
    ['none', undefined, false],
  ])('%s', (_, s, yes) => expect(isRectangle(s)).toBe(yes));

  it('designs a T and an inverted L beam with their web', () => {
    expect(beamRectangle(tee)).toEqual({ b: 0.25, h: 0.6 });
    expect(beamRectangle({ ...tee, shape: 'invL' })).toEqual({ b: 0.25, h: 0.6 });
    for (const shape of ['I', 'RHS', 'CHS', 'L', 'U', 'C', 'Z', 'circle']) expect(beamRectangle({ ...tee, shape }), shape).toBeNull();
  });
});

describe('what a column stands on', () => {
  it('keeps a rectangle and a rolled profile as they are', () => {
    expect(footprintScale({ shape: 'rect', b: 0.3, h: 0.7 })).toBe(1);
    expect(footprintScale({ shape: 'H', b: 0.3, h: 0.3, tw: 0.01, tf: 0.02 })).toBe(1);
    expect(footprintScale(undefined)).toBe(1);
  });
  it.each([0.3, 0.5, 1.2])('gives a round column of %s m a square of its own girth, inside its equal-area square', (D) => {
    const side = D * footprintScale(disc(D));
    expect(4 * side).toBeCloseTo(Math.PI * D, 12);
    expect(side).toBeLessThan(D * Math.sqrt(Math.PI) / 2);
  });
  it.each(['T', 'L', 'invL'])('gives a %s the girth of a string round it, between its longest diagonal twice and its box', (shape) => {
    const s = { ...tee, shape }, k = footprintScale(s), g = 2 * k * (s.b + s.h);
    expect(k).toBeLessThan(1);
    expect(g).toBeGreaterThan(2 * Math.hypot(s.b - (shape === 'T' ? (s.b - s.tw) / 2 : 0), s.h));
    expect(g).toBeLessThan(2 * (s.b + s.h));
  });
  it('tends to the box as the notch of an L closes', () => {
    expect(footprintScale({ shape: 'L', b: 0.6, h: 0.6, tw: 0.5999, tf: 0.5999 })).toBeCloseTo(1, 3);
  });
});

describe('a slab punched by a round column', () => {
  const at = (section: object) => {
    const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 1, y: 0, z: 3 }], [4, { id: 4, x: 1, y: 1, z: 3 }], [5, { id: 5, x: 0, y: 1, z: 3 }]]);
    return punchingDemands({
      nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, ...section }]]),
      supportNodes: new Set([1]), shells: { nodes, quads: new Map([[1, { id: 1, nodes: [2, 3, 4, 5], thickness: 0.2 }]]) },
      groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }], sets: [],
    } as never)[0]!.joint;
  };
  it('reads the square of its girth', () => {
    expect(at(disc(0.5)).b).toBeCloseTo(Math.PI / 8, 12);
    expect(at({ shape: 'rect', b: 0.5, h: 0.5 }).b).toBe(0.5);
  });
});
