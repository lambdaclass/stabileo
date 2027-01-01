import { describe, expect, it } from 'vitest';
import DxfParser from 'dxf-parser';
import { DEFAULT_PLAN_SCALES, planDrawings, planFiles, planSheets } from '../sheets';
import { columnStack, fmt, level, tr, twoSpanLine, wall } from './fixtures';
import { formatGeometry } from '../../../sheets/formats';
import { rcSheetsWorkbook } from '../../workbook';
import { scheduleOf } from '../../schedule/schedule';
import { scheduleCsv } from '../../schedule/exports';
import { SCHEDULE_VIEWS } from '../../schedule/views';
import { sheetsMemoriaElements } from '../../../rc-sheets-readers/memoria';

const NOTICE = 'rcSheets.testingNotice';
const latin1 = (b: Uint8Array) => Array.from(b, (c) => String.fromCharCode(c)).join('');
const { line, rows } = twoSpanLine();
const pr = { line: [line], beam: rows, column: columnStack(), slab: level().rows, slabPlan: [level().plan], wall: [wall()] };
const project = { name: 'Edificio', author: 'B. P.', licence: '1234', date: '2026-11-30', client: 'Acme', jobNumber: 'EX-77', site: 'Calle 9', revision: { code: 'C2', date: '2026-11-29' } };

function sheets() {
  const o = { format: 'A3' as const, scales: DEFAULT_PLAN_SCALES, code: 'cirsoc201-2025' as const, endZones: false, slabCover: 0.02, fmt, tr };
  const { drawings, levels } = planDrawings(pr, { families: ['beam', 'vertical', 'slab'], levels: null }, o);
  return planSheets(drawings, levels, 'A3', project, tr);
}

describe('every exported reinforcement sheet says the module is in testing', () => {
  const set = sheets();

  it('each drawing sheet prints the notice on its title block, between the block and the drawings', () => {
    expect(set.length).toBeGreaterThan(1);
    for (const s of set) {
      const g = formatGeometry(s.format);
      const notice = s.primitives.filter((p) => p.kind === 'text' && p.text === NOTICE);
      expect(notice, s.number).toHaveLength(1);
      const at = (notice[0] as { at: { x: number; y: number }; layer: string }).at;
      expect((notice[0] as { layer: string }).layer).toBe('SHEET-TITLE');
      expect(at.y).toBeGreaterThan(g.titleBlock.y1);
      expect(at.y).toBeLessThan(g.drawable.y0);
    }
  });

  it('each sheet\'s title block names the job, its number, client, site and current revision', () => {
    for (const s of set) {
      const said = s.primitives.flatMap((p) => (p.kind === 'text' ? [p.text] : [])).join('\n');
      for (const x of ['Edificio', 'EX-77', 'Acme', 'Calle 9', 'C2']) expect(said, `${s.number}: ${x}`).toContain(x);
      expect(s.revision?.code).toBe('C2');
    }
  });

  it('each DXF file and the PDF carry the notice', () => {
    const files = planFiles(set, { dxf: true, pdf: true }, 'E', 'Edificio');
    const dxfs = files.filter((f) => f.name.endsWith('.dxf'));
    expect(dxfs).toHaveLength(set.length);
    for (const f of dxfs) {
      const dxf = new DxfParser().parseSync(latin1(f.data)) as unknown as { entities: Array<{ text?: string }> };
      expect(dxf.entities.filter((e) => e.text === NOTICE), f.name).toHaveLength(1);
    }
    const pdf = latin1(files.find((f) => f.name.endsWith('.pdf'))!.data);
    expect(pdf.split(NOTICE).length - 1).toBe(set.length);
  });

  it('every workbook sheet has the notice in its first row', () => {
    const els = [{ key: 'C1', name: 'C1', family: 'column' as const, level: 'N1', pieces: [{ kind: 'column' as const, count: 4, shape: { pts: [[0, 0], [3, 0]] as Array<[number, number]>, mandrel: 0.1, dia: 16 } }] }];
    const book = rcSheetsWorkbook({ ...pr, code: 'CIRSOC 201-2025' }, tr, scheduleOf(els, { code: 'cirsoc201-2025' }));
    expect(book.length).toBeGreaterThan(5);
    for (const s of book) {
      expect(s.rows[0], s.name).toContain(NOTICE);
      expect(s.rows.slice(1).flat(), s.name).not.toContain(NOTICE);
    }
    expect(book.find((s) => s.name === 'rcSheets.family.beam')!.rows[0]).toEqual(['rcSheets.code: CIRSOC 201-2025', NOTICE]);
  });

  it('the bending schedule CSV opens with the notice in every view', () => {
    const s = scheduleOf([{ key: 'C1', name: 'C1', family: 'column', level: 'N1', pieces: [{ kind: 'column', count: 4, shape: { pts: [[0, 0], [3, 0]], mandrel: 0.1, dia: 16 } }] }], { code: 'cirsoc201-2025' });
    for (const view of SCHEDULE_VIEWS) expect(scheduleCsv(s, tr, view).split('\n')[0]).toBe(NOTICE);
  });

  it('each reinforcement-sheet element of the calculation report heads its notes with the notice', () => {
    const els = sheetsMemoriaElements({ ...pr, punching: [] }, 'cirsoc201-2025', tr, (v) => v.toFixed(2));
    expect(els.length).toBeGreaterThan(3);
    for (const e of els) expect(e.notes[0], e.name).toBe(NOTICE);
  });
});
