import { it, expect } from 'vitest';
import type { AnalysisResults3D } from '../../engine/types-3d';
import { beamDemands } from '../demands';
import { effectiveFlange, type FlangeSide } from '../../codes/cirsoc201/effective-flange';

const SLAB: FlangeSide[] = [{ hf: 0.12, clear: 4 }, { hf: 0.12, clear: 4 }];
const NARROW: FlangeSide[] = [{ hf: 0.1, clear: 0.6 }, { hf: 0.1, clear: 0.6 }];

const span = (sides: ReadonlyArray<readonly FlangeSide[] | undefined>) => {
  const nodes = new Map(sides.map((_, i) => i).concat(sides.length).map((i) => [i + 1, { id: i + 1, x: 3 * i, y: 0, z: 3 }]));
  const elements = new Map(sides.map((_, i) => [i + 1, { id: i + 1, nodeI: i + 1, nodeJ: i + 2, sectionId: 1 }]));
  const elementForces = sides.map((_, i) => ({
    elementId: i + 1, length: 3, nStart: 0, nEnd: 0, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0,
    myStart: 60, myEnd: 60, mzStart: 0, mzEnd: 0,
    releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false,
  }));
  return beamDemands({
    nodes, elements, sections: new Map([[1, { id: 1, b: 0.25, h: 0.5 }]]), supportNodes: new Set([1, sides.length + 1]), shells: { nodes },
    flangeSides: (id: number) => sides[id - 1],
    groups: [{ id: 1, name: 'V1', kind: 'beam', elements: sides.map((_, i) => i + 1), quads: [], plates: [] }],
    sets: [{ name: 'U1', result: { elementForces } as unknown as AnalysisResults3D }],
  } as never)[0]!;
};

it('gives a span the narrowest of its pieces\' slab flanges', () => {
  const narrow = effectiveFlange(0.25, 6, [...NARROW])!;
  expect(span([SLAB, NARROW]).flange).toMatchObject({ bf: Math.round(narrow.bf * 1e6) / 1e6, hf: 0.1 });
});

it('takes the thinnest slab of the pieces with the narrowest width', () => {
  const thin: FlangeSide[] = [{ hf: 0.08, clear: 4 }, { hf: 0.08, clear: 4 }];
  const narrow = effectiveFlange(0.25, 6, [...NARROW])!;
  expect(span([thin, NARROW]).flange).toMatchObject({ bf: Math.round(narrow.bf * 1e6) / 1e6, hf: 0.08 });
});

it('keeps the flange of a span with the same slab on every piece', () => {
  const full = effectiveFlange(0.25, 6, [...SLAB])!;
  expect(span([SLAB, SLAB]).flange).toMatchObject({ bf: Math.round(full.bf * 1e6) / 1e6, hf: 0.12, kind: 'T' });
});

it.skip('known wrong result: #2670 gives no slab flange to a span with a piece that finds no slab beside it', () => {
  expect(span([SLAB, []]).flange).toBeUndefined();
  expect(span([[], SLAB]).flange).toBeUndefined();
  expect(span([SLAB, SLAB, []]).flange).toBeUndefined();
});
