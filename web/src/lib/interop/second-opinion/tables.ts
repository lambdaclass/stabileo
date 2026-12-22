import { parseCurrUnits, type CsiUnits } from '../csi/units';
import { parseS2k } from '../csi/tables';

/**
 * A results table as SAP2000 and ETABS export it, whichever the way: its rows keyed by column
 * (`key`), and the unit each column is in, when the export says.
 */
export interface ResultTable {
  name: string;
  rows: Array<Record<string, string>>;
  units: Record<string, string>;
}

export interface ResultTables {
  tables: Map<string, ResultTable>;
  /** The units the whole file is in, when it says (`PROGRAM CONTROL`). */
  units: CsiUnits | null;
}

/**
 * A column's name as every export spells it: `OutputCase`, `Output Case` and ETABS's
 * `Load Case/Combo` are one column; so are `Unique Name` and `UniqueName`.
 */
export function key(header: string): string {
  const k = header.toLowerCase().replace(/[^a-z0-9]/g, '');
  return ALIAS[k] ?? k;
}

const ALIAS: Record<string, string> = {
  loadcasecombo: 'outputcase', loadcase: 'outputcase', case: 'outputcase', combo: 'outputcase', outputcasecombo: 'outputcase',
  stepnumber: 'stepnum', mode: 'stepnum',
};

/** The table's name with SAP2000's `, Part 2 of 3` taken off, upper case. */
export function tableName(raw: string): string {
  return raw.replace(/^TABLE:\s*/i, '').replace(/^"|"$/g, '').replace(/,\s*part\s+\d+\s+of\s+\d+\s*$/i, '').trim().toUpperCase();
}

function put(out: Map<string, ResultTable>, name: string, rows: ResultTable['rows'], units: ResultTable['units']): void {
  const prev = out.get(name);
  if (!prev) { out.set(name, { name, rows, units }); return; }
  const keys = (r: Record<string, string>) => Object.keys(r);
  const shared = rows.length === prev.rows.length && rows.length > 0 ? keys(rows[0]!).filter((k) => k in prev.rows[0]!) : [];
  const continues = shared.length > 0 && shared.length < keys(rows[0]!).length && rows.every((r, k) => shared.every((c) => r[c] === prev.rows[k]![c]));
  if (continues) rows.forEach((r, k) => Object.assign(prev.rows[k]!, r));
  else prev.rows.push(...rows);
  Object.assign(prev.units, units);
}

/** Tables exported as a SAP2000 text file: `TABLE:  "JOINT DISPLACEMENTS"` and rows of `Key=Value`. */
export function tablesFromS2k(text: string): ResultTables {
  const raw = parseS2k(text);
  const tables = new Map<string, ResultTable>();
  let units: CsiUnits | null = null;
  for (const [name, rows] of raw) {
    if (name === 'PROGRAM CONTROL') { units = parseCurrUnits(rows[0]?.CurrUnits ?? '') ?? null; continue; }
    put(tables, tableName(name), rows.map((r) => Object.fromEntries(Object.entries(r).map(([k, v]) => [key(k), v]))), {});
  }
  return { tables, units };
}

/**
 * Tables as SAP2000 prints them to text: a `Table:` line, a line of column names, one of units,
 * then the rows, every value right-aligned under its column's name. A wide table comes in parts
 * that repeat the key columns; the parts are joined row by row.
 */
export function tablesFromPrinted(text: string): ResultTables {
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  const tables = new Map<string, ResultTable>();
  let k = 0;
  while (k < lines.length) {
    const head = lines[k]!.match(/^\s*Table:\s*(.+?)\s*$/i);
    k++;
    if (!head) continue;
    while (k < lines.length && !lines[k]!.trim()) k++;
    const header = lines[k++] ?? '';
    const cols = spans(header);
    if (!cols.length) continue;
    const unitLine = lines[k] ?? '';
    const units: Record<string, string> = {};
    const unitTokens = spans(unitLine);
    const looksLikeUnits = unitTokens.every((t) => !/^-?\d/.test(t.text));
    if (looksLikeUnits) {
      for (const t of unitTokens) { const c = columnOf(cols, t); if (c) units[key(c.text)] = t.text; }
      k++;
    }
    const rows: ResultTable['rows'] = [];
    while (k < lines.length && !lines[k]!.trim()) k++;
    while (k < lines.length && lines[k]!.trim() && !/^\s*Table:/i.test(lines[k]!)) {
      const row: Record<string, string> = {};
      for (const t of spans(lines[k]!)) { const c = columnOf(cols, t); if (c) row[key(c.text)] = row[key(c.text)] ? `${row[key(c.text)]} ${t.text}` : t.text; }
      rows.push(row);
      k++;
    }
    put(tables, tableName(head[1]!), rows, units);
  }
  return { tables, units: null };
}

type Span = { text: string; start: number; end: number };

function spans(line: string): Span[] {
  const out: Span[] = [];
  for (const m of line.matchAll(/\S+/g)) out.push({ text: m[0], start: m.index!, end: m.index! + m[0].length });
  return out;
}

/** The column a value sits under: the first whose name ends at or after the value's end. */
function columnOf(cols: Span[], t: Span): Span | undefined {
  return cols.find((c) => c.end >= t.end && (cols.indexOf(c) === 0 || cols[cols.indexOf(c) - 1]!.end < t.end));
}

/**
 * Tables exported to a spreadsheet, a sheet each: a `TABLE:  Story Drifts` row (the sheet's own
 * name is cut to 31 characters), the column names, the units, then the rows. A sheet without the
 * title row is read as named by the sheet, its first row the column names.
 */
export function tablesFromSheets(sheets: ReadonlyArray<{ name: string; rows: unknown[][] }>): ResultTables {
  const tables = new Map<string, ResultTable>();
  const cell = (v: unknown) => (v === null || v === undefined ? '' : typeof v === 'number' ? String(v) : String(v).trim());
  for (const s of sheets) {
    const at = s.rows.findIndex((r) => r.some((v) => /^TABLE:/i.test(cell(v))));
    const title = at >= 0 ? cell(s.rows[at]!.find((v) => /^TABLE:/i.test(cell(v)))) : s.name;
    let k = at >= 0 ? at + 1 : 0;
    const header = (s.rows[k++] ?? []).map(cell);
    if (!header.some(Boolean)) continue;
    const units: Record<string, string> = {};
    const next = (s.rows[k] ?? []).map(cell);
    if (next.every((v) => !v || !/^-?[\d.]/.test(v)) && next.some(Boolean) && !next.every((v, c) => !v || !header[c])) {
      next.forEach((u, c) => { if (u && header[c]) units[key(header[c]!)] = u; });
      k++;
    } else if (!next.some(Boolean)) k++;
    const rows: ResultTable['rows'] = [];
    for (; k < s.rows.length; k++) {
      const r = s.rows[k]!.map(cell);
      if (!r.some(Boolean)) break;
      const row: Record<string, string> = {};
      header.forEach((h, c) => { if (h && r[c] !== undefined && r[c] !== '') row[key(h)] = r[c]!; });
      rows.push(row);
    }
    put(tables, tableName(title), rows, units);
  }
  return { tables, units: null };
}

/** The results Stabileo Connect reads from a running SAP2000 or ETABS: the program's result tables, in `units`; null when the data is not that. */
export function tablesFromSnapshot(data: unknown): ResultTables | null {
  const s = data as { schema?: unknown; units?: unknown; tables?: unknown };
  if (!s || typeof s !== 'object' || s.schema !== 'stabileo.csi.results' || !s.tables || typeof s.tables !== 'object' || Array.isArray(s.tables)) return null;
  const tables = new Map<string, ResultTable>();
  for (const [name, rows] of Object.entries(s.tables as Record<string, unknown>)) {
    if (!Array.isArray(rows)) continue;
    const clean = rows.filter((r): r is Record<string, unknown> => !!r && typeof r === 'object' && !Array.isArray(r))
      .map((r) => Object.fromEntries(Object.entries(r).filter(([, v]) => typeof v === 'string' || typeof v === 'number').map(([k, v]) => [key(k), String(v)])));
    put(tables, tableName(name), clean, {});
  }
  return { tables, units: typeof s.units === 'string' ? parseCurrUnits(s.units) : null };
}

/** Whichever way the text was exported. */
export function tablesFromText(text: string): ResultTables {
  if (/^\s*TABLE:\s*"/im.test(text)) return tablesFromS2k(text);
  return tablesFromPrinted(text);
}
