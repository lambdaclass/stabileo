/**
 * SAP2000's text file (`.s2k`, `.$2k`): tables of rows of `Key=Value` pairs, a row going on over
 * lines that end in ` _`. The ETABS reader and Stabileo Connect produce the same tables, so one
 * assembler (`assemble.ts`) reads all three.
 */

export type CsiRow = Record<string, string>;
export type CsiTables = Map<string, CsiRow[]>;

/** The rows of `name`, any case, or none. */
export function rows(t: CsiTables, name: string): CsiRow[] {
  return t.get(name.toUpperCase()) ?? [];
}

/** One row's pairs: `Key=Value`, `Key="Value with spaces"`, a doubled quote standing for one. */
export function parsePairs(line: string): CsiRow {
  const out: CsiRow = {};
  let k = 0;
  const n = line.length;
  while (k < n) {
    while (k < n && /\s/.test(line[k]!)) k++;
    const start = k;
    while (k < n && line[k] !== '=' && !/\s/.test(line[k]!)) k++;
    const key = line.slice(start, k);
    if (line[k] !== '=') { if (!key) k++; continue; }
    k++;
    let value = '';
    if (line[k] === '"') {
      k++;
      while (k < n) {
        if (line[k] === '"') {
          if (line[k + 1] === '"') { value += '"'; k += 2; continue; }
          k++;
          break;
        }
        value += line[k++];
      }
    } else {
      const v0 = k;
      while (k < n && !/\s/.test(line[k]!)) k++;
      value = line.slice(v0, k);
    }
    if (key && !(key in out)) out[key] = value;
  }
  return out;
}

export function parseS2k(text: string): CsiTables {
  const tables: CsiTables = new Map();
  let current: CsiRow[] | null = null;
  let pending = '';
  const lines = text.replace(/^\uFEFF/, '').split(/\r\n|\r|\n/);
  for (const raw of lines) {
    const line = pending ? `${pending} ${raw.trim()}` : raw;
    pending = '';
    if (/\s_\s*$/.test(line)) { pending = line.replace(/\s_\s*$/, ''); continue; }
    const t = line.trim();
    if (!t) continue;
    const head = t.match(/^TABLE:\s*"([^"]*)"/i);
    if (head) {
      const name = head[1]!.trim().toUpperCase();
      current = tables.get(name) ?? [];
      tables.set(name, current);
      continue;
    }
    if (/^END TABLE DATA/i.test(t)) { current = null; continue; }
    if (!current || !t.includes('=')) continue;
    const row = parsePairs(t);
    if (Object.keys(row).length) current.push(row);
  }
  return tables;
}

const needsQuotes = (v: string) => v === '' || /[\s"=]/.test(v);

/** A row as the file writes it, quoted where SAP2000 quotes, wrapped with ` _` past `width`. */
export function formatRow(row: CsiRow, width = 230): string[] {
  const parts = Object.entries(row).map(([k, v]) => `${k}=${needsQuotes(v) ? `"${v.replace(/"/g, '""')}"` : v}`);
  const lines: string[] = [];
  let cur = '';
  for (const p of parts) {
    if (cur && cur.length + p.length + 3 > width) { lines.push(`   ${cur} _`); cur = p; } else cur = cur ? `${cur}   ${p}` : p;
  }
  lines.push(`   ${cur}`);
  return lines;
}

export function formatS2k(tables: ReadonlyArray<[string, CsiRow[]]>, header: string): string {
  const out = [header, ' '];
  for (const [name, rs] of tables) {
    if (!rs.length) continue;
    out.push(`TABLE:  "${name}"`);
    for (const r of rs) out.push(...formatRow(r));
    out.push(' ');
  }
  out.push('END TABLE DATA', '');
  return out.join('\r\n');
}
