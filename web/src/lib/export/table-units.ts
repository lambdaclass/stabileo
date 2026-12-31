/**
 * A table built in SI, in the units the project is read in: every column whose heading ends in a
 * unit, «ux [m]» or «N (kN)», and every row that names its unit in a cell. The numbers and the
 * unit change together, from the same entry, so no table says one and holds the other. In SI a
 * table goes out exactly as it was built.
 *
 * Pure: `store/display-units.svelte.ts` gives the system.
 */
import type { UnitSystem } from '../utils/units';
import { columnUnit, type ColumnOf, type ColumnUnit } from '../utils/column-units';
import { isStreamed, type WorkbookPart, type WorkbookRow } from './workbook-cells';

const HEADED = /^(.*?)\s*([[(])([^()[\]]+)([\])])$/;

/** The columns of a header row that change, and the header as it then reads. */
function columnsOf(header: WorkbookRow, us: UnitSystem, of: ColumnOf): { header: WorkbookRow; at: Map<number, ColumnUnit> } {
  const at = new Map<number, ColumnUnit>();
  const out = header.map((h, i) => {
    const m = typeof h === 'string' ? HEADED.exec(h) : null;
    if (!m) return h;
    const station = m[1] === 'x' || m[1] === 'L' || m[1] === 'length';
    const own = columnUnit(m[3]!, m[1]!, us, station ? {} : of);
    if (!own) return h;
    at.set(i, own);
    return `${m[1]} ${m[2]}${own.unit}${m[4]}`;
  });
  return { header: out, at };
}

/** The project workbook's sheets whose rows name their own unit, and the columns it is the unit of. */
const BY_ROW: Record<string, readonly string[]> = { Maxima: ['value'], Envelope: ['max', 'min'], Statics: ['applied', 'reactions', 'residual'], LoadData: ['value'] };
const SHELL_SHEET = /^Shell/;
/** Sizes of a plate's aggregate and spacing: millimetres whatever the project reads in, as its material states them. */
const KEEPS_MM = 'Materials';

/** One sheet of the project workbook in `us`, its rows still produced as they are written. */
export function partInUnits(p: WorkbookPart, us: UnitSystem): WorkbookPart {
  if (us === 'SI') return p;
  const of = { shell: SHELL_SHEET.test(p.name), displacement: p.name === 'Displacements' || p.name === 'Deflections' };
  let known: ReturnType<typeof columnsOf> & { row: ((r: WorkbookRow) => WorkbookRow) } | null = null;
  const plan = (header: WorkbookRow) => {
    if (known) return known;
    const c = columnsOf(header, us, of);
    if (p.name === KEEPS_MM) header.forEach((h, i) => { if (typeof h === 'string' && h.endsWith('[mm]')) { c.at.delete(i); c.header[i] = h; } });
    const unitAt = header.indexOf('unit'), valued = (BY_ROW[p.name] ?? []).map((k) => header.indexOf(k)), tableAt = header.indexOf('table'), keyAt = Math.max(header.indexOf('component'), header.indexOf('field'));
    const row = (r: WorkbookRow): WorkbookRow => {
      const out = [...r];
      for (const [i, u] of c.at) if (typeof out[i] === 'number') out[i] = u.to(out[i] as number);
      if (unitAt >= 0 && valued.length) {
        const kind = tableAt >= 0 ? String(r[tableAt]) : '';
        const u = columnUnit(String(r[unitAt]), String(r[keyAt] ?? ''), us, { shell: kind === 'shells' || kind === 'plate' || kind === 'quad', displacement: kind === 'displacements' });
        if (u) { out[unitAt] = u.unit; for (const i of valued) if (typeof out[i] === 'number') out[i] = u.to(out[i] as number); }
      }
      return out;
    };
    return (known = { ...c, row });
  };
  if (!isStreamed(p)) {
    const [header, ...rows] = p.rows;
    if (!header) return p;
    const c = plan(header);
    return { name: p.name, rows: [c.header, ...rows.map(c.row)] };
  }
  return { name: p.name, columns: p.columns, count: p.count, get header() { return plan(p.header).header; }, *body() { const c = plan(p.header); for (const r of p.body()) yield c.row(r); } };
}

/** Ten figures: past every decimal a report's table was rounded to, and short of what a conversion leaves behind them. */
const tidy = (v: number) => Number(v.toPrecision(10));

/**
 * A report's table in `us`: its columns headed «(unit)» from the header row down, and the rows
 * that read a name, a figure and its unit.
 */
export function rowsInUnits(rows: WorkbookRow[], us: UnitSystem, of: ColumnOf = {}): WorkbookRow[] {
  if (us === 'SI') return rows;
  let at = new Map<number, ColumnUnit>();
  return rows.map((r) => {
    // A row with a figure is data, whatever its name ends in: a material can be called «H-30 (MPa)».
    const c = r.some((v) => typeof v === 'number') ? null : columnsOf(r, us, of);
    if (c?.at.size) { at = c.at; return c.header; }
    const u = r.length === 3 && typeof r[2] === 'string' ? columnUnit(r[2], '', us) : null;
    if (u) {
      const v = Number(r[1]), decimals = String(r[1]).split('.')[1]?.length ?? 0;
      return Number.isFinite(v) ? [r[0]!, typeof r[1] === 'string' ? u.to(v).toFixed(decimals + u.more) : tidy(u.to(v)), u.unit] : r;
    }
    return r.map((v, i) => (typeof v === 'number' && at.has(i) ? tidy(at.get(i)!.to(v)) : v));
  });
}
