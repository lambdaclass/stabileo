import { describe, it, expect } from 'vitest';
import { steelGroups, steelRole } from '../groups';
import { columnOf, columnRatios } from '../columns';
import { memberOf } from '../checkers';
import type { CheckRow } from '../../design-contract';

const nodes = new Map([
  [1, { x: 0, y: 0, z: 0 }], [2, { x: 0, y: 0, z: 4 }], [3, { x: 6, y: 0, z: 4 }], [4, { x: 6, y: 0, z: 0 }], [5, { x: 3, y: 0, z: 5.5 }],
]);
const el = (id: number, i: number, j: number, sectionId = 1, extra: Record<string, unknown> = {}) =>
  [id, { id, nodeI: i, nodeJ: j, type: 'frame', sectionId, materialId: 1, ...extra }] as const;

describe('the role a steel member plays', () => {
  it('reads a vertical member as a column, a horizontal or sloping one as a beam, and an axial one as a brace', () => {
    expect(steelRole(el(1, 1, 2)[1] as never, nodes)).toBe('column');
    expect(steelRole(el(2, 2, 3)[1] as never, nodes)).toBe('beam');
    expect(steelRole(el(3, 2, 5)[1] as never, nodes)).toBe('beam');
    expect(steelRole(el(4, 1, 3, 1, { type: 'truss' })[1] as never, nodes)).toBe('brace');
    expect(steelRole(el(5, 1, 3, 1, { behaviour: 'tensionOnly' })[1] as never, nodes)).toBe('brace');
  });
});

describe('design groups', () => {
  const elements = new Map([el(1, 1, 2), el(2, 4, 3), el(3, 2, 3), el(4, 1, 3, 2, { type: 'truss' }), el(5, 2, 5, 1)]);

  it('puts members of one section and one role together, columns first', () => {
    const g = steelGroups([1, 2, 3, 4, 5], elements as never, nodes);
    expect(g.map((x) => [x.role, x.elementIds])).toEqual([['column', [1, 2]], ['beam', [3, 5]], ['brace', [4]]]);
  });

  it('a named group is one design group, whatever its members are', () => {
    const g = steelGroups([1, 2, 3, 4, 5], elements as never, nodes, [{ id: 7, name: 'Frame A', members: { elements: [1, 3] } }]);
    const named = g.find((x) => x.name === 'Frame A')!;
    expect(named.elementIds).toEqual([1, 3]);
    expect(g.find((x) => x.elementIds.includes(2))!.name).toBeUndefined();
  });

  it('keeps a material apart even under one section', () => {
    const mixed = new Map<number, Record<string, unknown>>([el(1, 1, 2), [2, { ...el(2, 4, 3)[1], materialId: 2 }]]);
    expect(steelGroups([1, 2], mixed as never, nodes)).toHaveLength(2);
  });
});

const row = (title: string, ratio: number | null, status: CheckRow['status'] = 'ok'): CheckRow => ({ code: 'x', title, inputs: [], ratio, status });

describe('a member read from its rows', () => {
  it('fails on a ratio over one, and the governing row is the largest', () => {
    const m = memberOf(1, [row('Compression', 0.6), row('Axial and flexure', 1.08, 'fail')]);
    expect(m.verdict).toBe('fail');
    expect(m.ratio).toBe(1.08);
    expect(m.governing!.title).toBe('Axial and flexure');
  });

  it('a row not evaluated keeps it from passing, however low the rest', () => {
    expect(memberOf(1, [row('Shear', 0.2), row('Tension', null, 'unsupported')]).verdict).toBe('incomplete');
    expect(memberOf(1, [row('Shear', 0.2)], ['steelSheet.reason.held']).verdict).toBe('incomplete');
    expect(memberOf(1, [row('Shear', 0.2)]).verdict).toBe('ok');
  });

  it('states each reason once, though two ends give the same one', () => {
    expect(memberOf(1, [row('Tension', null, 'unsupported')], ['c301.refuse.endsMissing', 'c301.refuse.endsMissing', 'steelSheet.reason.held']).reasonKeys)
      .toEqual(['c301.refuse.endsMissing', 'steelSheet.reason.held']);
    const m = memberOf(1, [], ['c301.refuse.endsMissing', 'c301.refuse.endsMissing'], [{ key: 'c301.refuse.endsMissing', params: { ends: 'i' } }, { key: 'c301.refuse.endsMissing', params: { ends: 'i' } }, { key: 'c301.refuse.endsMissing', params: { ends: 'j' } }]);
    expect(m.reasons).toEqual([{ key: 'c301.refuse.endsMissing', params: { ends: 'i' } }, { key: 'c301.refuse.endsMissing', params: { ends: 'j' } }]);
  });

  it('no row at all is a member that was not checked', () => {
    expect(memberOf(1, [], ['otherCodes.skip.notSteel']).verdict).toBe('skipped');
  });
});

describe('the sheet columns', () => {
  it('places each check in its column and keeps the worst over the members', () => {
    expect(columnOf({ title: 'Tension slenderness' })).toBe('slenderness');
    expect(columnOf({ title: 'Shear, weak axis' })).toBe('shear');
    const ratios = columnRatios({ members: [memberOf(1, [row('Compression', 0.4), row('Shear', 0.1)]), memberOf(2, [row('Tension', 0.7)])] });
    expect(ratios).toMatchObject({ axial: 0.7, shear: 0.1, flexureStrong: null });
  });
});
