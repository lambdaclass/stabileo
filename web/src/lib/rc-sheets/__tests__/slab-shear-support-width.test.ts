/**
 * A slab's one-way shear is read from the face of the beam or wall it rests on (§22.5, §7.4.3.2):
 * the shells within that support's width carry the support's own shear through them, and the
 * slab is not charged with it.
 */
import { describe, it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { slabDemands } from '../demands';

const YS = [0, 2, 4];
const Z = 3;

function slab(edge: 'beam' | 'wall', strip: number) {
  const xs = [0, strip, 2, 4 - strip, 4];
  const nodes = new Map<number, { id: number; x: number; y: number; z: number }>();
  const id = (i: number, j: number) => 1 + i + j * xs.length;
  xs.forEach((x, i) => YS.forEach((y, j) => nodes.set(id(i, j), { id: id(i, j), x, y, z: Z })));
  const quads = new Map<number, { id: number; nodes: number[]; thickness: number }>();
  const stresses: Array<Record<string, number>> = [];
  let q = 100;
  for (let i = 0; i < xs.length - 1; i++) for (let j = 0; j < YS.length - 1; j++) {
    quads.set(q, { id: q, nodes: [id(i, j), id(i + 1, j), id(i + 1, j + 1), id(i, j + 1)], thickness: 0.15 });
    const edgeStrip = i === 0 || i === xs.length - 2;
    stresses.push({ elementId: q, sigmaXx: 0, sigmaYy: 0, tauXy: 0, mx: 1, my: 1, mxy: 0, qx: 0, qy: edgeStrip ? 100 : 10 });
    q++;
  }
  const slabQuads = [...quads.keys()];
  const elements = new Map<number, { id: number; nodeI: number; nodeJ: number; sectionId: number; type: string }>();
  let e = 1;
  const beam = (a: number, b: number) => elements.set(e, { id: e++, nodeI: a, nodeJ: b, sectionId: 1, type: 'frame' });
  for (let i = 0; i < xs.length - 1; i++) { beam(id(i, 0), id(i + 1, 0)); beam(id(i, YS.length - 1), id(i + 1, YS.length - 1)); }
  for (let j = 0; j < YS.length - 1; j++) {
    if (edge === 'beam') beam(id(0, j), id(0, j + 1));
    beam(id(xs.length - 1, j), id(xs.length - 1, j + 1));
  }
  if (edge === 'wall') {
    YS.forEach((y, j) => nodes.set(1000 + j, { id: 1000 + j, x: 0, y, z: 0 }));
    for (let j = 0; j < YS.length - 1; j++) quads.set(900 + j, { id: 900 + j, nodes: [1000 + j, 1000 + j + 1, id(0, j + 1), id(0, j)], thickness: 0.2 });
  }
  return {
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.2, h: 0.5 }]]), supportNodes: new Set<number>(),
    shells: { nodes, quads },
    groups: [{ id: 1, name: 'L1', kind: 'slab', elements: [], quads: slabQuads, plates: [] }],
    sets: [{ name: 'U1', result: { quadStresses: stresses } as unknown as AnalysisResults3D }],
  };
}

describe('the one-way shear of a slab on beams and walls', () => {
  it('leaves out the shells within an edge beam\'s width', () => {
    const [d] = slabDemands(slab('beam', 0.08) as never, () => 0.15);
    expect(d!.q!.y.value).toBeCloseTo(10, 6);
  });

  it('reads a strip wider than the beam as the slab it is, over the 2 m design strip of its 4 m span', () => {
    const [d] = slabDemands(slab('beam', 0.3) as never, () => 0.15);
    expect(d!.q!.y.value).toBeCloseTo((100 * 0.3 + 10 * 1.7) / 2, 6);
  });

  it('leaves out the shells within the width of the wall the slab rests on', () => {
    const [d] = slabDemands(slab('wall', 0.08) as never, () => 0.15);
    expect(d!.q!.y.value).toBeCloseTo(10, 6);
  });
});

describe('one-way shear over a design strip', () => {
  it('averages a cut over a window a design strip wide, and keeps its worst window', async () => {
    const { stripShear } = await import('../demands');
    const cut = [{ at: 0.05, w: 0.1, q: 100 }, { at: 0.55, w: 0.9, q: 10 }, { at: 1.5, w: 1, q: 10 }, { at: 2.5, w: 1, q: 10 }];
    expect(stripShear(cut, 1)).toBeCloseTo((100 * 0.1 + 10 * 0.9) / 1, 9);
    expect(stripShear(cut.map((c) => ({ ...c, q: 25 })), 1)).toBeCloseTo(25, 9);
    expect(stripShear([...cut].reverse().map((c) => ({ ...c, at: 3 - c.at })), 1)).toBeCloseTo((100 * 0.1 + 10 * 0.9) / 1, 9);
  });

  it('reads a cut narrower than the strip as its whole width', async () => {
    const { stripShear } = await import('../demands');
    expect(stripShear([{ at: 0.05, w: 0.1, q: 100 }, { at: 0.6, w: 1, q: 10 }], 2)).toBeCloseTo((100 * 0.1 + 10) / 1.1, 9);
  });
});
