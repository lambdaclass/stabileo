/**
 * The text of a sheet's PDF, real text in every language. Latin goes in the standard Helvetica and
 * the Greek and mathematical signs in the standard Symbol, neither embedded; a letter neither has
 * (Cyrillic, Chinese, Polish «ł») is drawn once with the reader's own system font and embedded as a
 * bitmap glyph that maps back to its character, so it prints, searches and copies like the rest.
 */

/** A letter as a bitmap of one-bit rows, top down: `left` and `top` place it from the pen on the baseline, all in 1/`em` of the text height. */
export interface GlyphBitmap { em: number; advance: number; left: number; top: number; width: number; height: number; rows: Uint8Array }
export type GlyphPainter = (ch: string) => GlyphBitmap | null;

const CP1252: Record<number, number> = { 0x20ac: 0x80, 0x201e: 0x84, 0x2026: 0x85, 0x0160: 0x8a, 0x0152: 0x8c, 0x017d: 0x8e, 0x2018: 0x91, 0x2019: 0x92, 0x201c: 0x93, 0x201d: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x0161: 0x9a, 0x0153: 0x9c, 0x017e: 0x9e, 0x0178: 0x9f };
const SPELLED: Record<string, string> = { 'ℓ': 'l', '∅': 'Ø', '\u202f': '\u00a0', '\u2212': '\u2013', '′': '\'', '″': '"' };
const SYMBOL: Record<string, number> = {
  ...Object.fromEntries([...'αβχδεφγηικλμνοπθρστυωξψζ'].map((c, i) => [c, 'abcdefghiklmnopqrstuwxyz'.charCodeAt(i)])),
  'ϕ': 0x6a, 'Δ': 0x44, 'Φ': 0x46, 'Γ': 0x47, 'Λ': 0x4c, 'Σ': 0x53, 'Ω': 0x57, 'Ψ': 0x59, 'Θ': 0x51, 'Π': 0x50, 'Ξ': 0x58,
  '≤': 0xa3, '≥': 0xb3, '≈': 0xbb, '≠': 0xb9, '√': 0xd6, '→': 0xae, '←': 0xac, '↑': 0xad, '↓': 0xaf, '∞': 0xa5, '∑': 0xe5, '∂': 0xb6,
};
const PER_FONT = 224, FIRST = 32, UNKNOWN = '?';

const byteString = (s: string) => `(${s.replace(/([\\()])/g, '\\$1')})`;
const latin = (ch: string): number | null => {
  const c = ch.codePointAt(0)!;
  return c < 128 || (c >= 160 && c <= 255) ? c : CP1252[c] ?? null;
};
const hex = (n: number, digits: number) => n.toString(16).toUpperCase().padStart(digits, '0');
const utf16 = (ch: string) => Array.from({ length: ch.length }, (_, i) => hex(ch.charCodeAt(i), 4)).join('');

/** A document string (its title): Latin as it is, any other as UTF-16. */
export function pdfDocString(s: string): string {
  return [...s].every((c) => { const k = c.codePointAt(0)!; return k < 128 || (k >= 160 && k <= 255); }) ? byteString(s) : `<FEFF${utf16(s)}>`;
}

/** Paints a letter with the browser's sans-serif; null where there is no canvas. */
export function canvasPainter(em = 96): GlyphPainter {
  type Context = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
  let ctx: Context | null | undefined;
  const size = em * 2;
  return (ch) => {
    if (ctx === undefined) {
      const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(size, size)
        : typeof document !== 'undefined' ? Object.assign(document.createElement('canvas'), { width: size, height: size }) : null;
      ctx = (canvas?.getContext('2d', { willReadFrequently: true }) ?? null) as Context | null;
    }
    if (!ctx) return null;
    const x0 = em / 2, base = em * 1.4;
    ctx.clearRect(0, 0, size, size);
    ctx.font = `${em}px Helvetica, Arial, sans-serif`;
    ctx.fillText(ch, x0, base);
    const advance = ctx.measureText(ch).width, data = ctx.getImageData(0, 0, size, size).data;
    const on = (x: number, y: number) => data[(y * size + x) * 4 + 3]! > 127;
    let l = size, r = -1, t = size, b = -1;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (on(x, y)) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); }
    if (r < 0) return { em, advance, left: 0, top: 0, width: 0, height: 0, rows: new Uint8Array() };
    const width = r - l + 1, height = b - t + 1, stride = Math.ceil(width / 8), rows = new Uint8Array(stride * height);
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) if (on(l + x, t + y)) rows[y * stride + (x >> 3)]! |= 0x80 >> (x & 7);
    return { em, advance, left: l - x0, top: base - t, width, height, rows };
  };
}

export class PdfText {
  private readonly painted = new Map<string, { code: number; glyph: GlyphBitmap } | null>();
  private readonly drawn: Array<{ ch: string; glyph: GlyphBitmap }> = [];

  constructor(private readonly paint: GlyphPainter = canvasPainter()) {}

  private glyph(ch: string) {
    let g = this.painted.get(ch);
    if (g === undefined) {
      const glyph = this.paint(ch);
      g = glyph ? { code: this.drawn.length, glyph } : null;
      if (glyph) this.drawn.push({ ch, glyph });
      this.painted.set(ch, g);
    }
    return g;
  }

  /** The operators that show `s`, `size` points high, from the text matrix already set, and its width in text heights. */
  show(s: string, size: string): { ops: string; width: number } {
    const runs: Array<{ font: string; bytes: string }> = [];
    let width = 0;
    const put = (font: string, code: number) => {
      const last = runs[runs.length - 1];
      if (last?.font === font) last.bytes += String.fromCharCode(code);
      else runs.push({ font, bytes: String.fromCharCode(code) });
    };
    for (const raw of s.normalize('NFC')) {
      const ch = SPELLED[raw] ?? raw, code = latin(ch);
      if (code !== null) { put('F1', code); width += 0.5; continue; }
      if (SYMBOL[ch] !== undefined) { put('F2', SYMBOL[ch]!); width += 0.55; continue; }
      const g = this.glyph(ch);
      if (!g) { put('F1', UNKNOWN.charCodeAt(0)); width += 0.5; continue; }
      put(`G${Math.floor(g.code / PER_FONT)}`, FIRST + (g.code % PER_FONT));
      width += g.glyph.advance / g.glyph.em;
    }
    return { ops: runs.map((r) => `/${r.font} ${size} Tf ${byteString(r.bytes)} Tj`).join(' '), width };
  }

  /** The font dictionary for the pages, its objects written with `add`. */
  fonts(add: (object: string) => number): string {
    const stream = (body: string) => add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
    const refs = [
      `/F1 ${add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')} 0 R`,
      `/F2 ${add('<< /Type /Font /Subtype /Type1 /BaseFont /Symbol >>')} 0 R`,
    ];
    for (let k = 0; k * PER_FONT < this.drawn.length; k++) {
      const chars = this.drawn.slice(k * PER_FONT, (k + 1) * PER_FONT), n = (v: number) => (Math.round(v * 100) / 100).toString();
      const procs = chars.map(({ glyph: g }, i) => {
        const u = 1000 / g.em, x = g.left * u, y = (g.top - g.height) * u, w = g.width * u, h = g.height * u;
        const image = g.width ? `\nq ${n(w)} 0 0 ${n(h)} ${n(x)} ${n(y)} cm\nBI /IM true /W ${g.width} /H ${g.height} /BPC 1 /D [1 0] /F /AHx ID\n${[...g.rows].map((b) => hex(b, 2)).join('')}>\nEI Q` : '';
        return `/g${i} ${stream(`${n(g.advance * u)} 0 ${n(x)} ${n(y)} ${n(x + w)} ${n(y + h)} d1${image}`)} 0 R`;
      });
      const maps: string[] = [];
      for (let i = 0; i < chars.length; i += 100) {
        const part = chars.slice(i, i + 100);
        maps.push(`${part.length} beginbfchar\n${part.map((c, j) => `<${hex(FIRST + i + j, 2)}> <${utf16(c.ch)}>`).join('\n')}\nendbfchar`);
      }
      const unicode = stream(`/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CMapName /Stabileo${k} def\n/CMapType 2 def\n1 begincodespacerange\n<00> <FF>\nendcodespacerange\n${maps.join('\n')}\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend`);
      const last = FIRST + chars.length - 1;
      refs.push(`/G${k} ${add(`<< /Type /Font /Subtype /Type3 /FontBBox [0 0 0 0] /FontMatrix [0.001 0 0 0.001 0 0] /Resources << >> /CharProcs << ${procs.join(' ')} >> /Encoding << /Type /Encoding /Differences [${FIRST} ${chars.map((_, i) => `/g${i}`).join(' ')}] >> /FirstChar ${FIRST} /LastChar ${last} /Widths [${chars.map(({ glyph: g }) => n((g.advance / g.em) * 1000)).join(' ')}] /ToUnicode ${unicode} 0 R >>`)} 0 R`);
    }
    return `<< ${refs.join(' ')} >>`;
  }
}
