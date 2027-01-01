import { cellText, type Listing } from '../../listings/listing';
import type { Primitive } from '../../sheets/primitives';
import { textUnits } from '../../sheets/primitives';

export interface PaperPage { width: number; height: number; primitives: Primitive[] }

/** A4 on its side, mm. Letters print 2.5 mm high: a font's height is near 1.4 times that of its capitals. */
const W = 297, H = 210, EDGE = 14, TEXT = 3.3, LINE = 4.6, PAD = 1.7, TITLE = 5.2, WIDE = 0.53;
const L = 'TB-LINE', T = 'TB-TEXT';

export function foldText(text: string, width: number, height = TEXT): string[] {
  const out: string[] = [], size = (s: string) => textUnits(s) * height * WIDE;
  for (const paragraph of text.split('\n')) {
    let line = '';
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      let w = word;
      while (size(w) > width) { if (line) { out.push(line); line = ''; } let n = w.length; while (n > 1 && size(w.slice(0, n)) > width) n--; out.push(w.slice(0, n)); w = w.slice(n); }
      if (line && size(`${line} ${w}`) > width) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
    }
    out.push(line);
  }
  return out;
}

interface Table { title: string; widths: number[]; align: Array<'left' | 'right'>; head: string[][]; rows: string[][][]; notes: string[] }

/** The columns as wide as their words ask, the widest giving way first until all of them fit the page. */
function laidOut(l: Listing, locale: string): Table {
  const head = l.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label)), cells = l.rows.map((r) => l.columns.map((c) => cellText(r[c.key] ?? null, c, locale)));
  const size = (s: string) => textUnits(s) * TEXT * WIDE + 2 * PAD, word = (s: string) => Math.max(...s.split(/\s+/).map(size));
  const want = head.map((h, j) => Math.max(size(h), ...cells.map((r) => size(r[j]!)))), least = head.map((h, j) => Math.min(60, Math.max(word(h), ...cells.map((r) => word(r[j]!))))), room = W - 2 * EDGE, widths = want.map((x) => Math.min(x, room));
  for (let guard = 0; guard < 4000 && widths.reduce((s, x) => s + x, 0) > room; guard++) {
    let j = -1;
    widths.forEach((x, k) => { if (x > least[k]! + 0.5 && (j < 0 || x - least[k]! > widths[j]! - least[j]!)) j = k; });
    if (j < 0) { const k = room / widths.reduce((s, x) => s + x, 0); widths.forEach((x, i) => { widths[i] = x * k; }); break; }
    widths[j]! -= 1;
  }
  const fold = (r: string[]) => r.map((c, j) => foldText(c, widths[j]! - 2 * PAD));
  return { title: l.title, widths, align: l.columns.map((c) => c.align ?? 'left'), head: fold(head), rows: cells.map(fold), notes: (l.notes ?? []).flatMap((n) => foldText(n, room)) };
}

const heightOf = (r: string[][]) => Math.max(...r.map((c) => c.length)) * LINE + 2 * PAD * 0.8;

/**
 * Listings one after another on A4 pages. A record is one row, as high as its text asks: a rule is
 * drawn between records and nowhere inside one. A table that runs over a page repeats its heading.
 */
export function paperPages(listings: readonly Listing[], locale: string, project: string): PaperPage[] {
  const pages: PaperPage[] = [], top = H - EDGE - 8;
  let y = -Infinity;
  const page = () => pages[pages.length - 1]!.primitives;
  const open = () => { pages.push({ width: W, height: H, primitives: [] }); y = top; if (project) page().push({ kind: 'text', layer: T, at: { x: W - EDGE, y: H - EDGE - 3 }, text: project, height: TEXT, align: 'right' }); };
  for (const l of listings) {
    const t = laidOut(l, locale), total = t.widths.reduce((s, x) => s + x, 0), xs = t.widths.reduce<number[]>((a, w) => [...a, a[a.length - 1]! + w], [EDGE]);
    const rule = (at: number) => page().push({ kind: 'line', layer: L, a: { x: EDGE, y: at }, b: { x: EDGE + total, y: at } });
    const row = (r: string[][]) => {
      const h = heightOf(r);
      r.forEach((c, j) => c.forEach((s, k) => { if (s) page().push({ kind: 'text', layer: T, at: { x: t.align[j] === 'right' ? xs[j + 1]! - PAD : xs[j]! + PAD, y: y - PAD * 0.8 - (k + 1) * LINE + (LINE - TEXT) / 2 + 0.3 }, text: s, height: TEXT, ...(t.align[j] === 'right' ? { align: 'right' as const } : {}) }); }));
      for (const x of xs) page().push({ kind: 'line', layer: L, a: { x, y }, b: { x, y: y - h } });
      y -= h; rule(y);
    };
    const start = (title: string) => { page().push({ kind: 'text', layer: T, at: { x: EDGE, y: y - TITLE }, text: title, height: TITLE }); y -= TITLE + 4; rule(y); row(t.head); };
    const first = TITLE + 4 + heightOf(t.head) + (t.rows[0] ? heightOf(t.rows[0]) : 0);
    if (y - first < EDGE) open(); else y -= 9;
    start(t.title);
    for (const r of t.rows) {
      if (y - heightOf(r) < EDGE) { open(); start(`${t.title} (…)`); }
      // Only a record longer than a whole page goes on to the next.
      for (let rest = r; ; ) {
        const fits = Math.max(1, Math.floor((y - EDGE - 2 * PAD) / LINE)), long = Math.max(...rest.map((c) => c.length));
        if (long <= fits) { row(rest); break; }
        row(rest.map((c) => c.slice(0, fits))); rest = rest.map((c) => c.slice(fits)); open(); start(`${t.title} (…)`);
      }
    }
    if (t.notes.length) y -= 3;
    for (const n of t.notes) { if (y - LINE < EDGE) open(); y -= LINE; if (n) page().push({ kind: 'text', layer: T, at: { x: EDGE, y }, text: n, height: TEXT }); }
  }
  pages.forEach((p, i) => p.primitives.push({ kind: 'text', layer: T, at: { x: W - EDGE, y: EDGE - 6 }, text: `${i + 1} / ${pages.length}`, height: TEXT * 0.85, align: 'right' }));
  return pages;
}
