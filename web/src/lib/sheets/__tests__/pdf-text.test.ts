import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { captioned, type DrawingInput } from '../compose';
import { PdfText, pdfDocString, type GlyphBitmap } from '../pdf-text';
import { textUnits } from '../primitives';
import { sheetsToPdf } from '../to-pdf';

const square = (): GlyphBitmap => ({ em: 10, advance: 6, left: 1, top: 7, width: 3, height: 2, rows: new Uint8Array([0b10100000, 0b01000000]) });
const pdf = (texts: string[], paint: (c: string) => GlyphBitmap | null = square, title = '') =>
  String.fromCharCode(...sheetsToPdf([{ width: 100, height: 100, primitives: texts.map((text, i) => ({ kind: 'text' as const, layer: 'TB-TEXT', at: { x: 50, y: 90 - 5 * i }, text, height: 2, align: 'center' as const })) }], title, undefined, paint));

describe('the text of a sheet\'s PDF', () => {
  it('writes Greek and mathematical signs with the standard Symbol font, not as «?»', () => {
    const s = pdf(['σ ≥ 0,2·f\'c'], () => null);
    expect(s).toContain('/F2 5.669 Tf (s) Tj /F1 5.669 Tf ( ) Tj /F2 5.669 Tf (\xb3) Tj');
    expect(s).toContain('/BaseFont /Symbol');
    expect(s).not.toMatch(/\(\?\) Tj/);
  });

  it('keeps Latin text whole in one run', () => {
    expect(pdf(['Índice de láminas – Ø12'])).toContain('(\xcdndice de l\xe1minas \x96 \xd812) Tj');
  });

  it('embeds each letter it lacks once, mapped back to its character', () => {
    const painted: string[] = [];
    const s = pdf(['Лист 梁', 'Лл 梁'], (c) => { painted.push(c); return square(); });
    expect(painted.join('')).toBe('Лист梁л');
    expect(s.match(/\/Subtype \/Type3/g)).toHaveLength(1);
    expect(s.match(/BI \/IM true/g)).toHaveLength(6);
    expect(s).toContain('<20> <041B>');
    expect(s).toContain('<24> <6881>');
    expect(s).toContain('/W 3 /H 2 /BPC 1 /D [1 0] /F /AHx ID\nA040>');
    expect(s).toContain('600 0 100 500 400 700 d1');
  });

  it('starts another font past what one can code', () => {
    const s = pdf([String.fromCodePoint(...Array.from({ length: 300 }, (_, i) => 0x4e00 + i))]);
    expect(s.match(/\/Subtype \/Type3/g)).toHaveLength(2);
    expect(s).toContain('/LastChar 107');
  });

  it('says «?» for a letter nothing can draw', () => expect(pdf(['梁'], () => null)).toContain('(?) Tj'));

  it('titles the document in any language', () => {
    expect(pdfDocString('Edificio (A)')).toBe('(Edificio \\(A\\))');
    expect(pdfDocString('梁')).toBe('<FEFF6881>');
  });

  it('is a well-formed file whatever is written: every offset and stream length true', () => {
    fc.assert(fc.property(fc.array(fc.string({ unit: 'binary', maxLength: 12 }), { maxLength: 6 }), (texts) => {
      const s = pdf(texts, square, texts[0] ?? '');
      const start = Number(/startxref\n(\d+)/.exec(s)![1]), table = s.slice(start).split('\n');
      const n = Number(table[1]!.split(' ')[1]);
      for (let i = 1; i < n; i++) expect(s.startsWith(`${i} 0 obj\n`, Number(table[2 + i]!.slice(0, 10)))).toBe(true);
      for (const m of s.matchAll(/<< \/Length (\d+) >>\nstream\n/g)) expect(s.startsWith('\nendstream', m.index + m[0].length + Number(m[1]))).toBe(true);
    }), { numRuns: 60 });
  });

  it('centres a text on the width it takes', () => {
    expect(new PdfText(square).show('ab梁', '1').width).toBeCloseTo(1.6, 9);
  });
});

describe('a caption with no spaces', () => {
  it('breaks between Chinese characters, none lost', () => {
    const title = '一层柱配筋图与钢筋表说明'.repeat(12), d: DrawingInput = { key: 'a', title, primitives: [], width: 60, height: 40, origin: { x: 0, y: 0 }, paper: true };
    const c = captioned(d, 1);
    expect(c.lines.length).toBeGreaterThan(1);
    expect(c.lines.join('')).toBe(title);
    for (const l of c.lines) expect(textUnits(l) * 3 * 0.55).toBeLessThanOrEqual(120);
  });
});
