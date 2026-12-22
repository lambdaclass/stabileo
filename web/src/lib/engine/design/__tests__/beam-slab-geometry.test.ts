import { expect, it } from 'vitest';
import { beamFlangeSides, beamSlabGeometry, beamSlabsBeside } from '../beam-flange';

function model() {
  const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 0 }], [2, { id: 2, x: 4, y: 0, z: 0 }]]);
  const elements = new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]);
  const sections = new Map([[1, { b: 0.25, h: 0.5 }]]);
  function panel(z: number, thickness: number) {
    const id = nodes.size + 1;
    const corners = [[0, 0], [4, 0], [4, 3], [0, 3]] as const;
    corners.forEach(([x, y], i) => nodes.set(id + i, { id: id + i, x, y, z }));
    return { id, nodes: corners.map((_, i) => id + i), thickness };
  }
  return { nodes, elements, sections, panel };
}

it('checks every corner at the level tolerance and sees a moved corner on the next call', () => {
  const m = model();
  const q = m.panel(0.001, 0.12);
  const other = m.panel(3, 0.08);
  const input = { ...m, quads: new Map([[q.id, q], [other.id, other]]) };
  expect(beamSlabGeometry(input).slabs.get(1)).toEqual([{ side: 1, hf: 0.12, top: 0 }]);
  m.nodes.get(q.nodes[3]!)!.z += 1e-9;
  const { flanges, slabs } = beamSlabGeometry(input);
  expect(flanges.size).toBe(0);
  expect(slabs.size).toBe(0);
});

it('keeps mesh order for ties across nearby levels and checks every insertion on the same side', () => {
  const m = model();
  const thick = m.panel(0.001, 0.18);
  const thin = m.panel(-0.001, 0.12);
  const placed = { ...m.panel(0.001, 0.12), offset: { frame: 'global' as const, x: 0, y: 0, z: 0.2 } };
  const quads = new Map([thick, thin, placed].map((q) => [q.id, q]));
  const { flanges, slabs } = beamSlabGeometry({ ...m, quads });
  expect(flanges.get(1)).toEqual({ bw: 0.25, planLength: 4, sides: [{ hf: 0.12, clear: 2.875 }], datum: 'insertion' });
  expect(slabs.get(1)).toEqual([{ side: 1, hf: 0.12, top: 0 }]);
});

it('draws a crossing on both sides but leaves the flange unknown, and omits partial coverage', () => {
  const m = model();
  const q = m.panel(0, 0.12);
  const input = { ...m, quads: new Map([[q.id, q]]) };
  m.elements.set(2, { id: 2, nodeI: q.nodes[2]!, nodeJ: q.nodes[0]!, sectionId: 1 });
  m.nodes.get(2)!.x = 5;
  const { flanges, slabs } = beamSlabGeometry(input);
  expect([...flanges]).toEqual([[1, 'unknown'], [2, 'unknown']]);
  expect([...slabs]).toEqual([[2, [{ side: 1, hf: 0.12, top: 0 }, { side: -1, hf: 0.12, top: 0 }]]]);
});

it('preserves the independent section requirements for design and drawing', () => {
  const m = model();
  const q = m.panel(0, 0.12);
  m.elements.set(2, { id: 2, nodeI: 2, nodeJ: 1, sectionId: 2 });
  const sections = new Map<number, { b?: number; h?: number }>([[1, { b: 0.25 }], [2, { h: 0.5 }]]);
  const input = { ...m, sections, quads: new Map([[q.id, q]]) };
  const { flanges, slabs } = beamSlabGeometry(input);
  expect([...flanges.keys()]).toEqual([1]);
  expect([...slabs]).toEqual([[2, [{ side: -1, hf: 0.12, top: 0 }]]]);
  expect(flanges).toStrictEqual(beamFlangeSides(input));
  expect(slabs).toStrictEqual(beamSlabsBeside(input));
});

it('selects the nearest parallel web only if both ends are on the slab level and it is not a rib', () => {
  const m = model();
  const q = m.panel(0, 0.12);
  const web = (id: number, y: number, endZ: number) => {
    const nodeI = m.nodes.size + 1, nodeJ = nodeI + 1;
    m.nodes.set(nodeI, { id: nodeI, x: 0, y, z: 0 });
    m.nodes.set(nodeJ, { id: nodeJ, x: 4, y, z: endZ });
    return { id, nodeI, nodeJ, sectionId: 1 };
  };
  const rib = { ...web(2, 0.5, 0), slabRib: 1 };
  m.elements.set(2, rib);
  m.elements.set(3, web(3, 1, 0.0010001));
  m.elements.set(4, web(4, 2, 0.001));
  const input = { ...m, quads: new Map([[q.id, q]]) };
  expect(beamSlabGeometry(input).flanges.get(1)).toMatchObject({ sides: [{ hf: 0.12, clear: 1.75 }] });
});
