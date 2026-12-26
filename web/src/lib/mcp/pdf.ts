/**
 * A small PDF writer: A4 pages, the standard Helvetica fonts in WinAnsi (Spanish and Portuguese
 * accents, ², ³, ·, ×), text, lines, filled rectangles and colours. Enough for a calculation memo
 * with vector figures and no dependency.
 */
const W = 595.28, H = 841.89;

/** Helvetica advance widths (1/1000 em) for 32…126; others take 556. */
const HELV = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
const HELVB = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584];

const WINANSI: Record<string, number> = { '€': 0x80, '‚': 0x82, '„': 0x84, '…': 0x85, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '™': 0x99 };
const REPLACE: Record<string, string> = { 'ν': 'nu', 'ρ': 'rho', 'μ': 'mu', 'ε': 'e', 'θ': 'theta', 'λ': 'lambda', 'δ': 'd', 'Δ': 'D', '≤': '<=', '≥': '>=', '√': 'sqrt', '⁴': '4', '→': '->', '≈': '~', 'φ': 'phi', 'σ': 'sigma', 'ω': 'w', '−': '-' };

function encode(text: string): number[] {
  const out: number[] = [];
  for (const ch of text) {
    if (REPLACE[ch]) { for (const c of REPLACE[ch]!) out.push(c.charCodeAt(0)); continue; }
    const code = ch.charCodeAt(0);
    if (WINANSI[ch] !== undefined) out.push(WINANSI[ch]!);
    else if (code < 256) out.push(code);
    else out.push(63);
  }
  return out;
}

const esc = (bytes: number[]) => bytes.map((b) => (b === 40 || b === 41 || b === 92 ? `\\${String.fromCharCode(b)}` : b < 32 || b > 126 ? `\\${b.toString(8).padStart(3, '0')}` : String.fromCharCode(b))).join('');
const n = (v: number) => (Math.round(v * 100) / 100).toString();

export type Rgb = [number, number, number];

export class Pdf {
  private pages: string[][] = [];
  private ops: string[] = [];
  y = 0;
  readonly margin = 50;
  readonly width = W - 100;

  constructor() { this.page(); }

  page(): void {
    this.ops = [];
    this.pages.push(this.ops);
    this.y = H - this.margin;
  }

  /** A new page when `h` more points would not fit. */
  need(h: number): void { if (this.y - h < this.margin + 20) this.page(); }

  textWidth(t: string, size: number, bold = false): number {
    const table = bold ? HELVB : HELV;
    return encode(t).reduce((s, c) => s + (c >= 32 && c <= 126 ? table[c - 32]! : 556), 0) * size / 1000;
  }

  text(t: string, x: number, y: number, size = 10, o: { bold?: boolean; color?: Rgb } = {}): void {
    const c = o.color ?? [0.1, 0.1, 0.12];
    this.ops.push(`BT /${o.bold ? 'F2' : 'F1'} ${n(size)} Tf ${c.map(n).join(' ')} rg ${n(x)} ${n(y)} Td (${esc(encode(t))}) Tj ET`);
  }

  /** Text at a point, turned `angle` radians counter-clockwise about it. */
  textAt(t: string, x: number, y: number, size: number, o: { bold?: boolean; color?: Rgb; angle?: number } = {}): void {
    const c = o.color ?? [0.1, 0.1, 0.12];
    const a = o.angle ?? 0;
    const k = (v: number) => v.toFixed(4);
    const m = a ? `${k(Math.cos(a))} ${k(Math.sin(a))} ${k(-Math.sin(a))} ${k(Math.cos(a))} ${n(x)} ${n(y)} Tm` : `${n(x)} ${n(y)} Td`;
    this.ops.push(`BT /${o.bold ? 'F2' : 'F1'} ${n(size)} Tf ${c.map(n).join(' ')} rg ${m} (${esc(encode(t))}) Tj ET`);
  }

  /** Drawing operators as they are: paths in page points. */
  raw(op: string): void { this.ops.push(op); }

  /** Lines of text wrapped to `width`, moving down. */
  paragraph(t: string, size = 10, o: { bold?: boolean; color?: Rgb; indent?: number; gap?: number } = {}): void {
    const x = this.margin + (o.indent ?? 0), w = this.width - (o.indent ?? 0);
    for (const para of t.split('\n')) {
      let line = '';
      for (const word of para.split(/\s+/)) {
        const next = line ? `${line} ${word}` : word;
        if (this.textWidth(next, size, o.bold) > w && line) {
          this.need(size * 1.4); this.text(line, x, this.y - size, size, o); this.y -= size * 1.4; line = word;
        } else line = next;
      }
      if (line) { this.need(size * 1.4); this.text(line, x, this.y - size, size, o); this.y -= size * 1.4; }
    }
    this.y -= o.gap ?? 4;
  }

  heading(t: string, size = 14): void {
    this.need(size * 3);
    this.y -= size * 0.6;
    this.text(t, this.margin, this.y - size, size, { bold: true, color: [0.75, 0.22, 0.1] });
    this.y -= size * 1.5;
  }

  line(x1: number, y1: number, x2: number, y2: number, o: { color?: Rgb; width?: number; dash?: boolean } = {}): void {
    const c = o.color ?? [0.3, 0.3, 0.32];
    this.ops.push(`${c.map(n).join(' ')} RG ${n(o.width ?? 0.6)} w ${o.dash ? '[3 2] 0 d' : '[] 0 d'} ${n(x1)} ${n(y1)} m ${n(x2)} ${n(y2)} l S`);
  }

  rect(x: number, y: number, w: number, h: number, fill: Rgb): void {
    this.ops.push(`${fill.map(n).join(' ')} rg ${n(x)} ${n(y)} ${n(w)} ${n(h)} re f`);
  }

  /** A table: header row and rows, columns sized by `widths` (fractions of the text width). */
  table(header: string[], rows: string[][], widths: number[], size = 8.5): void {
    const total = widths.reduce((a, b) => a + b, 0);
    const xs = widths.reduce<number[]>((acc, w, i) => [...acc, (acc[i] ?? this.margin) + (w / total) * this.width], [this.margin]);
    const rowH = size * 1.7;
    const draw = (cells: string[], bold: boolean, shade: boolean) => {
      this.need(rowH);
      if (shade) this.rect(this.margin, this.y - rowH, this.width, rowH, bold ? [0.93, 0.91, 0.89] : [0.975, 0.975, 0.975]);
      cells.forEach((c, i) => {
        const room = xs[i + 1]! - xs[i]! - 6;
        let t = c;
        while (t.length > 1 && this.textWidth(t, size, bold) > room) t = `${t.slice(0, -2)}…`;
        this.text(t, xs[i]! + 3, this.y - rowH + size * 0.55, size, { bold });
      });
      this.y -= rowH;
    };
    draw(header, true, true);
    rows.forEach((r, k) => draw(r, false, k % 2 === 1));
    this.y -= 6;
  }

  bytes(): Uint8Array {
    const objects: string[] = [];
    const add = (body: string) => { objects.push(body); return objects.length; };
    const catalog = add('');
    const pagesId = add('');
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids: number[] = [];
    this.pages.forEach((ops, i) => {
      const footer = `BT /F1 7.5 Tf 0.45 0.45 0.48 rg ${n(this.margin)} 28 Td (${esc(encode(`Stabileo · https://stabileo.com · page ${i + 1} of ${this.pages.length}`))}) Tj ET`;
      const content = [...ops, footer].join('\n');
      const stream = add(`<< /Length ${encode(content).length} >>\nstream\n${content}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n(W)} ${n(H)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${stream} 0 R >>`));
    });
    objects[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objects[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const chunks: number[][] = [];
    let offset = 0;
    const push = (s: string) => { const b = encode(s); chunks.push(b); offset += b.length; };
    push('%PDF-1.4\n%âãÏÓ\n');
    const offsets: number[] = [];
    objects.forEach((body, i) => { offsets.push(offset); push(`${i + 1} 0 obj\n${body}\nendobj\n`); });
    const xref = offset;
    push(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    push(`trailer\n<< /Size ${objects.length + 1} /Root ${catalog} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    const out = new Uint8Array(offset);
    let p = 0;
    for (const c of chunks) { out.set(c, p); p += c.length; }
    return out;
  }
}

export const PAGE = { W, H };
