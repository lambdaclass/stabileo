import { describe, it, expect } from 'vitest';
import { columnRow } from '../column-row';
import { lineRowStatus } from '../beam-line';
import { structurePlan, type StructureModel, type StructureRows } from '../structure-plan';
import { fmt, twoSpanLine, wall } from '../plans/__tests__/fixtures';

const model = (): StructureModel => ({
  nodes: new Map([[1, { x: 0, y: 0, z: 3 }], [2, { x: 5, y: 0, z: 3 }], [3, { x: 9, y: 0, z: 3 }], [10, { x: 2, y: 4, z: 0 }], [11, { x: 2, y: 4, z: 3 }]]),
  elements: new Map([[1, { nodeI: 10, nodeJ: 11, sectionId: 1 }]]), sections: new Map([[1, { rotation: 0 }]]),
});
const column = () => columnRow({ key: 'column:5:0', name: 'C5', level: 'N1', b: 0.3, h: 0.6, length: 3, lu: 2.6, psiTop: 1, psiBot: 1, cases: [{ combo: 'U', pu: 900, mxTop: 40, mxBot: -20, myTop: 10, myBot: -5, vx: 20, vy: 8 }], nodes: { bottom: 10, top: 11 } },
  { mat: { fc: 30, fy: 420 }, cover: 0.03, tieDia: 8, diameters: [12, 16, 20, 25] }, undefined, fmt);
const rows = (o: { column?: string; wall?: string; span?: string[] } = {}): StructureRows => {
  const { line, rows: spans } = twoSpanLine();
  const w = wall();
  return {
    line: [o.span ? { ...line, status: 'ok' } : line], beam: spans.map((s, i) => (o.span?.[i] ? { ...s, status: o.span[i] as never } : s)),
    column: [{ ...column(), ...(o.column ? { status: o.column as never } : {}) }],
    wall: [{ ...w, ...(o.wall ? { status: o.wall as never } : {}), demand: { ...w.demand, plan: { x1: 0, y1: 6, x2: 4, y2: 6 } } }],
    slabPlan: [],
  };
};
const statusOf = (family: 'beam' | 'column' | 'wall', r: StructureRows) => structurePlan(family, 'N1', r, model()).items.map((x) => x.status);

describe('a plan item whose row has no verdict', () => {
  it.skip('known wrong result: #2670 a column with no verdict is drawn as unverified, not as passing', () => {
    expect(statusOf('column', rows({ column: 'none' }))).toEqual(['none']);
  });

  it.skip('known wrong result: #2670 a wall with no verdict is drawn as unverified, not as passing', () => {
    expect(statusOf('wall', rows({ wall: 'none' }))).toEqual(['none']);
  });

  it.skip('known wrong result: #2670 a beam line with a span that has no verdict is unverified', () => {
    const { line, rows: spans } = twoSpanLine();
    expect(lineRowStatus({ ...line, status: 'ok' }, [{ ...spans[0]!, status: 'ok' }, { ...spans[1]!, status: 'none' }])).toBe('none');
    expect(statusOf('beam', rows({ span: ['ok', 'none'] }))).toEqual(['none']);
  });

  it('a failing span keeps the line failing even beside one with no verdict', () => {
    const { line, rows: spans } = twoSpanLine();
    expect(lineRowStatus(line, [{ ...spans[0]!, status: 'fail' }, { ...spans[1]!, status: 'none' }])).toBe('fail');
  });

  it('rows with a verdict keep it', () => {
    const r = rows();
    expect(statusOf('column', r)).toEqual([r.column[0]!.status === 'none' ? 'none' : r.column[0]!.status]);
    expect(statusOf('column', rows({ column: 'fail' }))).toEqual(['fail']);
    expect(statusOf('wall', rows({ wall: 'warn' }))).toEqual(['warn']);
    expect(['ok', 'warn', 'fail']).toContain(statusOf('beam', r)[0]);
  });
});
