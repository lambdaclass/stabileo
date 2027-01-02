import { describe, expect, it } from 'vitest';
import { seatOffsets, type SeatMember, type SeatModel } from '../member-seat';
import { resolveSectionState } from '../../section/state';
import type { Section } from '../../store/model.svelte';

const rect = (id: number, name: string, b: number, h: number): Section => {
  const s = { id, name, a: b * h, iy: b * h ** 3 / 12, iz: h * b ** 3 / 12, j: h * b ** 3 / 4, b, h, shape: 'rect' } as Section;
  return { ...s, canonical: resolveSectionState(s) };
};
const RAFTER = rect(1, 'rafter', 0.15, 0.3), PURLIN = rect(2, 'purlin', 0.08, 0.2), DEEP = rect(3, 'deep rafter', 0.15, 0.5), TALL = rect(4, 'tall purlin', 0.08, 0.5);
const UP = { toward: [0, 0, 1] as [number, number, number] };

const model = (nodes: Record<number, [number, number, number]>, elements: Array<Partial<SeatMember> & { id: number; nodeI: number; nodeJ: number; sectionId: number }>): SeatModel => ({
  nodes: new Map(Object.entries(nodes).map(([id, [x, y, z]]) => [+id, { x, y, z }])),
  elements: new Map(elements.map((e) => [e.id, { type: 'frame', ...e } as SeatMember])),
  sections: new Map([[1, RAFTER], [2, PURLIN], [3, DEEP], [4, TALL]]),
});
const at = (m: SeatModel, id: number, end: 'i' | 'j' = 'i') => { const v = seatOffsets(m).get(id)![end]!; return [v.x, v.y, v.z]; };
const near = (got: number[], want: number[]) => want.forEach((w, k) => expect(got[k], `component ${k}`).toBeCloseTo(w, 10));

describe('a member that rests on the ones it crosses', () => {
  const flat = { 1: [-3, 0, 5], 2: [0, 0, 5], 3: [3, 0, 5], 4: [0, 6, 5], 5: [-3, 6, 5], 6: [3, 6, 5] } as Record<number, [number, number, number]>;
  const beams = [{ id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }, { id: 2, nodeI: 2, nodeJ: 3, sectionId: 1 }, { id: 3, nodeI: 5, nodeJ: 4, sectionId: 1 }, { id: 4, nodeI: 4, nodeJ: 6, sectionId: 1 }];

  it('goes half of each depth over them, or under them', () => {
    near(at(model(flat, [...beams, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: UP }]), 9), [0, 0, 0.25]);
    near(at(model(flat, [...beams, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: { toward: [0, 0, -2] } }]), 9, 'j'), [0, 0, -0.25]);
  });

  it('follows the section of each: a deeper beam lifts that end', () => {
    const deeper = beams.map((b) => (b.id > 2 ? { ...b, sectionId: 3 } : b));
    const m = model(flat, [...deeper, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: UP }]);
    near(at(m, 9, 'i'), [0, 0, 0.25]);
    near(at(m, 9, 'j'), [0, 0, 0.35]);
  });

  it('rests on a beam of variable section at the depth it has there', () => {
    const tapered = beams.map((b) => ({ ...b, ...(b.id === 1 ? { variableSection: { sectionJ: 3 } } : {}) }));
    near(at(model(flat, [...tapered, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: UP }]), 9), [0, 0, 0.35]);
  });

  it('rests on a beam where that beam really is, its own offset included', () => {
    const hung = beams.map((b) => (b.id > 2 ? { ...b, offset: { frame: 'global' as const, i: { x: 0, y: 0.05, z: -0.15 }, j: { x: 0, y: 0.05, z: -0.15 } } } : b));
    const m = model(flat, [...hung, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: UP }]);
    near(at(m, 9, 'i'), [0, 0, 0.25]);
    near(at(m, 9, 'j'), [0, 0, 0.1]);
  });

  it('a seated member that gets deeper along its length stands at the depth it has at each end', () => {
    const m = model(flat, [...beams, { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, variableSection: { sectionJ: 4 }, seat: UP }]);
    near(at(m, 9, 'i'), [0, 0, 0.25]);
    near(at(m, 9, 'j'), [0, 0, 0.4]);
  });

  const slope = 20 * Math.PI / 180, [s, c] = [Math.sin(slope), Math.cos(slope)];
  const roof = { 1: [0, 0, 4], 2: [5 * c, 0, 4 + 5 * s], 3: [10 * c, 0, 4], 4: [0, 6, 4], 5: [5 * c, 6, 4 + 5 * s], 6: [10 * c, 6, 4], 7: [2 * c, 0, 4 + 2 * s], 8: [2 * c, 6, 4 + 2 * s] } as Record<number, [number, number, number]>;
  const rafters = [
    { id: 1, nodeI: 1, nodeJ: 7, sectionId: 1 }, { id: 2, nodeI: 7, nodeJ: 2, sectionId: 1 }, { id: 3, nodeI: 2, nodeJ: 3, sectionId: 1 },
    { id: 4, nodeI: 4, nodeJ: 8, sectionId: 1 }, { id: 5, nodeI: 8, nodeJ: 5, sectionId: 1 }, { id: 6, nodeI: 5, nodeJ: 6, sectionId: 1 },
  ];

  it('square to the slope when it is turned with the roof, and on its corner when it is not', () => {
    for (const roll of [-20, 20]) {
      const o = at(model(roof, [...rafters, { id: 9, nodeI: 7, nodeJ: 8, sectionId: 2, seat: UP, rollAngle: roll }]), 9);
      expect(o[1]).toBeCloseTo(0, 10);
      const along = -o[0]! * s + o[2]! * c, across = o[0]! * c + o[2]! * s;
      expect(across).toBeCloseTo(0, 10);
      const turned = roll === -20 ? 0 : 40 * Math.PI / 180;
      expect(along).toBeCloseTo(0.15 + 0.1 * Math.cos(turned) + 0.04 * Math.sin(turned), 10);
    }
  });

  it('at the ridge clears both slopes', () => {
    near(at(model(roof, [...rafters, { id: 9, nodeI: 2, nodeJ: 5, sectionId: 2, seat: UP }]), 9), [0, 0, (0.15 + 0.1 * c + 0.04 * s) / c]);
  });

  it('runs straight past the nodes where nothing carries it, in the span and beyond the last beam', () => {
    const nodes = { ...flat, 7: [0, 2, 5], 8: [0, 8, 5] } as Record<number, [number, number, number]>;
    const m = model(nodes, [...beams.map((b) => (b.id > 2 ? { ...b, sectionId: 3 } : b)),
      { id: 9, nodeI: 2, nodeJ: 7, sectionId: 2, seat: UP }, { id: 10, nodeI: 4, nodeJ: 7, sectionId: 2, seat: UP }, { id: 11, nodeI: 4, nodeJ: 8, sectionId: 2, seat: UP }]);
    near(at(m, 9, 'j'), [0, 0, 0.25 + 0.1 / 3]);
    near(at(m, 10, 'j'), [0, 0, 0.25 + 0.1 / 3]);
    near(at(m, 11, 'j'), [0, 0, 0.35]);
  });

  it('has no seat on a column, on a bar of a truss, on another seated member or where a section has no size', () => {
    const column = { ...flat, 7: [0, 0, 0] } as Record<number, [number, number, number]>;
    const purlin = { id: 9, nodeI: 2, nodeJ: 4, sectionId: 2, seat: UP };
    const none = (elements: Parameters<typeof model>[1], m = model(column, elements)) => expect(seatOffsets(m).get(9)).toBeNull();
    none([{ id: 1, nodeI: 7, nodeJ: 2, sectionId: 1 }, purlin]);
    none([{ id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, type: 'truss' }, purlin]);
    none([{ id: 1, nodeI: 1, nodeJ: 2, sectionId: 1, seat: UP }, purlin]);
    const unknown = model(flat, [...beams, purlin]);
    (unknown.sections as Map<number, Section>).set(1, { id: 1, name: 'given by values', a: RAFTER.a, iy: RAFTER.iy, iz: RAFTER.iz } as Section);
    none([], unknown);
  });
});
