import { describe, it, expect, vi } from 'vitest';
import type { MemoriaElement } from '../../report/memoria/types';

vi.mock('../rc-sheets-reinforcement', () => ({ sheetsForDocuments: () => ({ beam: [{ key: 'beam:1:0', name: 'V1' }], column: [], slab: [], wall: [] }) }));
vi.mock('../rc-sheets-ifc', () => ({ sheetRowElements: () => new Map([['beam:1:0', [7, 8]]]), sheetsIfcBars: () => [], columnFixedPoints: () => [] }));
vi.mock('../rc-sheets-schedule', () => ({ rowsCode: () => 'cirsoc201-2025', sheetsSchedule: () => ({ byDiameter: [], total: { kg: 0 } }) }));
vi.mock('../../rc-sheets-readers/memoria', () => ({ rowBars: () => [], sheetsMemoriaElements: () => [] }));

const { sheetDocuments } = await import('../active-rc-sheets-documents');

type S = { fail: boolean; open: boolean; heldBy: string[] };
const sheetEl = { id: 'rc-beam:1:0', name: 'V1' } as unknown as MemoriaElement;

describe('#2670 the IFC design state of a member the reinforcement sheet also covers', () => {
  it.skip('known wrong result: #2670: a member whose own check passes but whose sheet fails is exported as failing', () => {
    const state = new Map<number, S>([[7, { fail: false, open: false, heldBy: [] }]]);
    sheetDocuments.ifc([sheetEl], state, () => ({ fail: true, open: false, heldBy: [] }));
    expect(state.get(7)!.fail).toBe(true);
    expect(state.get(8)!.fail).toBe(true);
  });

  it.skip('known wrong result: #2670: a member whose sheet is not fully verified is not exported as satisfying', () => {
    const state = new Map<number, S>([[7, { fail: false, open: false, heldBy: [] }]]);
    sheetDocuments.ifc([sheetEl], state, () => ({ fail: false, open: true, heldBy: [] }));
    expect([state.get(7)!.fail, state.get(7)!.open]).toEqual([false, true]);
  });

  it('a member that fails its own check keeps failing when its sheet passes (negative)', () => {
    const state = new Map<number, S>([[7, { fail: true, open: false, heldBy: [] }]]);
    sheetDocuments.ifc([sheetEl], state, () => ({ fail: false, open: false, heldBy: [] }));
    expect(state.get(7)!.fail).toBe(true);
  });

  it('a member both pass stays satisfying (negative)', () => {
    const state = new Map<number, S>([[7, { fail: false, open: false, heldBy: [] }]]);
    sheetDocuments.ifc([sheetEl], state, () => ({ fail: false, open: false, heldBy: [] }));
    expect([state.get(7)!.fail, state.get(7)!.open]).toEqual([false, false]);
  });
});
