import { describe, expect, it } from 'vitest';
import { punchingDemands } from '../demands';
import { jointPosition } from '../../engine/detailing/slab-punching';
import { beamRectangle, isRectangle } from '../section-shape';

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

describe('a slab joint at a column that is not a rectangle', () => {
  const at = (section: object) => {
    const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 0, y: 0, z: 3 }], [3, { id: 3, x: 1, y: 0, z: 3 }], [4, { id: 4, x: 1, y: 1, z: 3 }], [5, { id: 5, x: 0, y: 1, z: 3 }]]);
    return punchingDemands({
      nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, ...section }]]),
      supportNodes: new Set([1]), shells: { nodes, quads: new Map([[1, { id: 1, nodes: [2, 3, 4, 5], thickness: 0.2 }]]) },
      groups: [{ id: 1, name: 'C1', kind: 'column', elements: [1], quads: [], plates: [] }], sets: [],
    } as never)[0]!;
  };
  it.each([['round', disc(0.5)], ['T', tee], ['inverted L', { ...tee, shape: 'invL' }], ['L', { ...tee, shape: 'L' }], ['hollow', { shape: 'RHS', b: 0.4, h: 0.4, t: 0.08, a: 0.1024 }]])('has no position for a %s one, whatever the slab round it', (_, section) => {
    const d = at(section), p = jointPosition(d.joint, d.adjoining, 0.08);
    expect(p).toMatchObject({ position: null, pattern: 'columnShape' });
  });
  it.each([['a rectangle', { shape: 'rect', b: 0.5, h: 0.5, a: 0.25 }], ['one of no stated shape', { b: 0.5, h: 0.5 }]])('keeps the position of %s', (_, section) => {
    const d = at(section);
    expect(d.joint).not.toHaveProperty('notRectangular');
    expect(jointPosition(d.joint, d.adjoining, 0.08).position).toBe('corner');
  });
});
