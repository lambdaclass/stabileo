import { describe, it, expect, vi } from 'vitest';
import type { MemoriaElement } from '../../report/memoria/types';

const state = vi.hoisted(() => ({ failing: [] as string[], adopted: [] as string[] }));
vi.mock('../rc-sheets-reinforcement', async () => {
  const { columnStack, level } = await import('../../rc-sheets/plans/__tests__/fixtures');
  return {
    sheetsForDocuments: () => {
      const { plan, rows } = level();
      const slab = rows.map((r) => ({ ...r, status: state.failing.includes(r.key) ? 'fail' as const : 'ok' as const, isAdopted: state.adopted.includes(r.key) }));
      return { beam: [], line: [], column: columnStack(), slab, slabPlan: [plan], wall: [], punching: [], footing: [], stair: [], code: 'CIRSOC 201-2025', basis: 'combinations', combos: 1 };
    },
  };
});
vi.mock('../rc-sheets-ifc', () => ({ sheetRowElements: () => new Map(), sheetsIfcBars: () => [], columnFixedPoints: () => [] }));
vi.mock('../rc-sheets-schedule', () => ({ rowsCode: () => 'cirsoc201-2025', sheetsSchedule: () => ({ byDiameter: [], total: { kg: 0 } }) }));

const { sheetDocuments } = await import('../active-rc-sheets-documents');

const els = ['L1', 'L2'].map((k) => ({ id: `rc-${k}`, name: k }) as unknown as MemoriaElement);
const props = (name: string) => sheetDocuments.ifc(els, new Map(), () => ({ fail: false, open: false }))!.surfaceProps('slab', name);

describe('#2670 the IFC Reinforcement text of a slab panel', () => {
  it('names no bars for a panel whose bars are not built, and names the bars its neighbour loses', () => {
    state.failing = ['L1']; state.adopted = [];
    expect(props('L1').Reinforcement).toBe('N1: not verified, not built');
    expect(props('L2').Reinforcement).toMatch(/^N1: .+ \(incomplete: shares bars with L1, which do not verify; those bars are left out\)$/);
  });

  it('keeps the bars of every verified panel and of a failing hand-set panel (negative)', () => {
    state.failing = []; state.adopted = [];
    const full = props('L1').Reinforcement as string;
    expect(full).not.toMatch(/not verified|incomplete/);
    expect(full.length).toBeGreaterThan(4);
    state.failing = ['L1']; state.adopted = ['L1'];
    expect(props('L1').Reinforcement).toBe(full);
    expect(props('L2').Reinforcement).not.toMatch(/incomplete/);
  });
});
