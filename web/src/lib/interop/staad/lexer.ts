export interface Statement {
  /** Upper-cased words of the statement. */
  w: string[];
  /** The statement as written, case kept, for titles and for the report. */
  raw: string;
  line: number;
}

const MARKER = /^(<!|!>|<#|#>)/;

/** Upper-cased words; a quoted name ('IPE 400') is one word, without its quotes. */
export const wordsOf = (raw: string): string[] => (raw.toUpperCase().match(/'[^']*'(?=\s|$)|\S+/g) ?? []).map((t) => (/^'[^']*'$/.test(t) ? t.slice(1, -1).trim() : t));

/**
 * The input as statements: comments dropped, a line ending in a hyphen joined to the next, and
 * every line split at its semicolons. The line number is the one the statement starts on.
 */
export function statements(text: string): Statement[] {
  const out: Statement[] = [];
  const lines = text.split(/\r?\n/);
  let pending = '';
  let pendingLine = 0;
  for (let k = 0; k < lines.length; k++) {
    let body = lines[k]!.replace(/\t/g, ' ').trim();
    if (!pending && (body.startsWith('*') || MARKER.test(body))) continue;
    if (MARKER.test(body)) body = '';
    if (body.startsWith('*')) body = '';
    if (!pending) pendingLine = k + 1;
    if (/(^|\s)-$/.test(body)) {
      pending += ` ${body.slice(0, -1)}`;
      continue;
    }
    const full = `${pending} ${body}`.trim();
    pending = '';
    if (!full) continue;
    for (const part of full.split(';')) {
      const raw = part.trim();
      if (raw) out.push({ w: wordsOf(raw), raw, line: pendingLine });
    }
  }
  if (pending.trim()) out.push({ w: wordsOf(pending.trim()), raw: pending.trim(), line: pendingLine });
  return out;
}

export const isInt = (s: string | undefined) => s !== undefined && /^[+-]?\d+$/.test(s);
export const isNum = (s: string | undefined) => s !== undefined && /^[+-]?(\d+\.?\d*|\.\d+)(E[+-]?\d+)?$/i.test(s);

/**
 * A STAAD list from the start of `w`: numbers, `a TO b`, `a TO b BY c`, and `ALL`. Stops at the
 * first word that is none of those; `rest` is what follows it. `all` is returned for `ALL` so the
 * caller resolves it against whatever kind of item the list is of.
 */
export function readList(w: string[], from = 0): { ids: number[]; all: boolean; rest: string[] } {
  const ids: number[] = [];
  let k = from;
  let all = false;
  while (k < w.length) {
    const t = w[k]!;
    if (t === 'ALL') { all = true; k++; break; }
    if (t === 'TO' && ids.length && isInt(w[k + 1])) {
      const a = ids.at(-1)!, b = Number(w[k + 1]);
      let by = 1;
      k += 2;
      if (w[k] === 'BY' && isInt(w[k + 1])) { by = Math.abs(Number(w[k + 1])) || 1; k += 2; }
      for (let v = a + by; v <= b; v += by) ids.push(v);
      continue;
    }
    if (isInt(t)) { ids.push(Number(t)); k++; continue; }
    break;
  }
  return { ids, all, rest: w.slice(k) };
}

export const LENGTH: Record<string, number> = {
  INCH: 0.0254, INCHES: 0.0254, IN: 0.0254, FEET: 0.3048, FOOT: 0.3048, FT: 0.3048,
  CM: 0.01, CMS: 0.01, METER: 1, METERS: 1, METRE: 1, MET: 1, M: 1, MMS: 0.001, MM: 0.001, DME: 0.1, KM: 1000,
};
export const FORCE: Record<string, number> = {
  KIP: 4.4482216, KIPS: 4.4482216, POUND: 0.0044482216, POUNDS: 0.0044482216, LB: 0.0044482216, LBS: 0.0044482216,
  KG: 0.00980665, KGS: 0.00980665, MTON: 9.80665, MTONS: 9.80665, NEWTON: 0.001, NEWTONS: 0.001, N: 0.001, NEW: 0.001,
  KN: 1, KNS: 1, KNEWTON: 1, MN: 1000, MNS: 1000, DN: 0.01, DNS: 0.01,
};

export const IMPERIAL_LENGTH = new Set(['INCH', 'INCHES', 'IN', 'FEET', 'FOOT', 'FT']);
