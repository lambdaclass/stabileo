import { describe, it, expect } from 'vitest';
import type { Load } from '../../../store/model.svelte';
import { groupRows, loadRow, sortRows } from '../load-list';

const loads = [
  { type: 'nodal3d', data: { id: 1, nodeId: 4, fx: 0, fy: 0, fz: -10, mx: 0, my: 0, mz: 0, caseId: 2 } },
  { type: 'distributed3d', data: { id: 2, elementId: 7, qYI: 0, qYJ: 0, qZI: -5, qZJ: -8, caseId: 1 } },
  { type: 'pointOnElement3d', data: { id: 3, elementId: 3, a: 1.5, py: 0, pz: -20, caseId: 1 } },
  { type: 'surface3d', data: { id: 4, quadId: 9, q: 3, caseId: 2, fromDef: 1 } },
] as unknown as Load[];
const rows = loads.map(loadRow);
const caseOrder = (id: number) => id;

describe('the load list', () => {
  it('reads each load as its kind, its target and the components that are not zero', () => {
    expect(rows.map((r) => [r.kind, r.target.kind, r.target.id])).toEqual([['nodal', 'node', 4], ['distributed', 'member', 7], ['point', 'member', 3], ['surface', 'shell', 9]]);
    expect(rows[1]!.parts).toEqual([{ label: 'qz', value: -5, to: -8, quantity: 'distributedLoad' }]);
    expect(rows[2]!.at).toEqual({ a: 1.5 });
    expect(rows.map((r) => r.magnitude)).toEqual([10, 8, 20, 3]);
    expect(rows[3]!.defined).toBe(true);
  });

  it('sorts by case, kind, target or value, either way, ties by id', () => {
    expect(sortRows(rows, 'case', false, caseOrder).map((r) => r.id)).toEqual([2, 3, 1, 4]);
    expect(sortRows(rows, 'value', true, caseOrder).map((r) => r.id)).toEqual([3, 1, 2, 4]);
    expect(sortRows(rows, 'target', false, caseOrder).map((r) => r.id)).toEqual([1, 3, 2, 4]);
  });

  it('groups by case or kind, in that order', () => {
    expect(groupRows(rows, 'case', caseOrder).map((g) => [g.key, g.rows.map((r) => r.id)])).toEqual([['1', [2, 3]], ['2', [1, 4]]]);
    expect(groupRows(rows, 'kind', caseOrder).map((g) => g.key)).toEqual(['nodal', 'distributed', 'point', 'surface']);
    expect(groupRows(rows, 'none', caseOrder)).toHaveLength(1);
  });
});
