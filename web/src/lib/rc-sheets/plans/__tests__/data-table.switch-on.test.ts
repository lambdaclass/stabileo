import { describe, expect, it } from 'vitest';
import { dataTable, greatestLengths, LENGTH_KINDS, type DataRows } from '../data-table';
import { planDrawings, type PlanRows } from '../sheets';
import { bounds } from '../../../sheets/primitives';
import { columnStack, fmt, tr, twoSpanLine, wall } from './fixtures';

const { line, rows: beams } = twoSpanLine();
const column = columnStack(), w = wall();
const data = { fy: 420, concreteOf: (key: string) => (key.startsWith('column') ? 35 : 30) };
const rows: DataRows = { line: [line], column, wall: [w], slab: [], footing: [], stair: [] };
const plan: PlanRows = { line: [line], beam: beams, column, slab: [], slabPlan: [], wall: [w], levels: ['N0', 'N1'] };
const o = { format: 'A3' as const, scales: { elevation: 20, plan: 50 }, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr, data };
const texts = (d: { primitives: readonly { kind: string }[] }) => d.primitives.flatMap((p) => (p.kind === 'text' ? [(p as unknown as { text: string }).text] : []));

describe('the materials, covers and anchorage of a set of drawings', () => {
  it('never gives a diameter less than any element drawn needs', () => {
    const got = greatestLengths(rows);
    for (const a of line.anchorage) {
      const v = got.get(a.dia)!;
      expect([v.ld, v.ldTop, v.ldh, v.beamLap]).toEqual([a.ld, a.ldTop, a.ldh, a.lap]);
    }
    for (const v of w.vLaps ?? []) expect(got.get(v.dia)!.wallLap).toBeGreaterThanOrEqual(v.lap);
    const longer = { ...line, anchorage: line.anchorage.map((a) => ({ ...a, ld: a.ld * 1.4, lap: a.lap * 0.5 })) };
    const both = greatestLengths({ ...rows, line: [line, longer] });
    for (const a of line.anchorage) {
      expect(both.get(a.dia)!.ld).toBeCloseTo(a.ld * 1.4, 12);
      expect(both.get(a.dia)!.beamLap).toBe(a.lap);
    }
    expect([...both.keys()]).toEqual([...both.keys()].sort((p, q) => p - q));
  });

  it('writes lengths in whole centimetres, rounded up', () => {
    const t = texts(dataTable({ ...rows, column: [], wall: [], line: [{ ...line, anchorage: [{ dia: 16, ld: 0.601, ldTop: 0.78, ldh: 0.25, lap: 0.7801 }] }] }, data, 'cirsoc201-2025', 0.02, tr)!);
    expect(t).toEqual(expect.arrayContaining(['61', '78', '25', '79']));
    expect(t).not.toContain('60');
  });

  it('gives each kind of element drawn its own concrete and cover, and leaves out those not drawn', () => {
    const t = texts(dataTable(rows, data, 'cirsoc201-2025', 0.02, tr)!);
    expect(t).toEqual(expect.arrayContaining(['Plan.notes.el.beam', '30', 'Plan.notes.el.column', '35', '25', 'Plan.notes.el.wall']));
    expect(t).not.toContain('Plan.notes.el.footing');
    expect(t.join(' ')).toContain('CIRSOC 201-2025');
    expect(dataTable({ line: [], column: [], wall: [], slab: [], footing: [], stair: [] }, data, 'cirsoc201-2025', 0.02, tr)).toBeNull();
  });

  it('stays inside its own box, header lines included', () => {
    const d = dataTable(rows, data, 'cirsoc201-2025', 0.02, (k) => (LENGTH_KINDS.some((x) => k.endsWith(`.${x}`)) ? 'a rather long heading of several words' : k))!;
    const b = bounds(d.primitives);
    expect(b.x0).toBeGreaterThanOrEqual(-1e-6);
    expect(b.y0).toBeGreaterThanOrEqual(-1e-6);
    expect(b.y1).toBeLessThanOrEqual(d.height + 3);
  });

  it('opens the set of whole families, and is not drawn for one element alone', () => {
    expect(planDrawings(plan, { families: ['beam', 'vertical'], levels: null }, o).drawings[0]!.key).toBe('rc-data');
    expect(planDrawings(plan, { families: [], levels: null, element: line.key }, o).drawings.some((d) => d.key === 'rc-data')).toBe(false);
    const onlyColumns = texts(planDrawings(plan, { families: ['vertical'], levels: null }, o).drawings[0]!);
    expect(onlyColumns).not.toContain('Plan.notes.el.beam');
  });
});
