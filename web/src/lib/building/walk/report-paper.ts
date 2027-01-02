import type { LayerStyle } from '../../sheets/layers';
import type { Primitive } from '../../sheets/primitives';
import type { PdfImage } from '../../sheets/to-pdf';
import { foldText } from '../works/paper';

/** A picture ready for the page. */
export interface Picture { jpeg: Uint8Array; width: number; height: number }
export interface ReportPage { width: number; height: number; primitives: Primitive[]; images: PdfImage[] }

const INK: Record<string, [number, number]> = { ink: [7, 0.2], soft: [8, 0.15], red: [1, 0.35], green: [3, 0.35], amber: [30, 0.35], blue: [140, 0.35] };
export const reportStyle: LayerStyle = (name) => ({ name, color: INK[name]?.[0] ?? 7, weight: INK[name]?.[1] ?? 0.2 });
export type Ink = 'ink' | 'soft' | 'red' | 'green' | 'amber' | 'blue';

const W = 210, H = 297, EDGE = 15, FOOT = 16, LEAD = 1.38;
export const ROOM = W - 2 * EDGE;
const SIZE = { title: 7.4, head: 4.9, text: 3.5, small: 3 };
type Size = keyof typeof SIZE;

/** A4 pages filled from the top. What is laid as one block is not cut by the end of a page. */
export class ReportPaper {
  readonly pages: ReportPage[] = [];
  private y = 0;
  constructor(private readonly foot: string) { this.turn(); }
  private get page(): ReportPage { return this.pages[this.pages.length - 1]!; }
  private turn(): void { this.pages.push({ width: W, height: H, primitives: [], images: [] }); this.y = H - EDGE; }
  /** Starts another page when a block this high does not fit in what is left of this one. */
  keep(height: number): void { if (this.y - height < FOOT && this.y < H - EDGE) this.turn(); }
  gap(mm: number): void { this.y -= mm; }
  get at(): number { return this.y; }
  private line(x: number, y: number, s: string, size: Size, ink: Ink, align: 'left' | 'right' = 'left'): void { if (s) this.page.primitives.push({ kind: 'text', layer: ink, at: { x, y }, text: s, height: SIZE[size], ...(align === 'right' ? { align } : {}) }); }
  height(s: string, size: Size = 'text', width = ROOM): number { return foldText(s, width, SIZE[size]).length * SIZE[size] * LEAD; }
  /** Writes at a place without moving down; answers the height used. */
  write(x: number, top: number, s: string, o: { size?: Size; ink?: Ink; width?: number; align?: 'left' | 'right' } = {}): number {
    const size = o.size ?? 'text', step = SIZE[size] * LEAD, lines = o.align === 'right' ? [s] : foldText(s, o.width ?? ROOM, SIZE[size]);
    lines.forEach((l, i) => this.line(x, top - (i + 1) * step + step * 0.3, l, size, o.ink ?? 'ink', o.align));
    return lines.length * step;
  }
  text(s: string, o: { size?: Size; ink?: Ink } = {}): void {
    const size = o.size ?? 'text', step = SIZE[size] * LEAD;
    for (const l of foldText(s, ROOM, SIZE[size])) { this.keep(step); this.line(EDGE, this.y - step + step * 0.3, l, size, o.ink ?? 'ink'); this.y -= step; }
  }
  head(s: string, next = 20): void { this.keep(next + 12); this.gap(5); this.text(s, { size: 'head' }); this.gap(1); }
  rule(ink: Ink = 'soft'): void { this.page.primitives.push({ kind: 'line', layer: ink, a: { x: EDGE, y: this.y }, b: { x: W - EDGE, y: this.y } }); }
  facts(rows: ReadonlyArray<readonly [string, string]>): void {
    const shown = rows.filter(([, v]) => v), half = ROOM / 2 - 3;
    for (let i = 0; i < shown.length; i += 2) {
      const pair = shown.slice(i, i + 2), high = Math.max(...pair.flatMap(([k, v]) => [this.height(k, 'text', 29), this.height(v, 'text', half - 30)]));
      this.keep(high);
      pair.forEach(([k, v], j) => { const x = EDGE + j * (half + 6); this.write(x, this.y, k, { ink: 'soft', width: 29 }); this.write(x + 30, this.y, v, { width: half - 30 }); });
      this.y -= high + 0.6;
    }
  }
  disc(x: number, y: number, n: string, ink: Ink): void { this.page.primitives.push({ kind: 'circle', layer: ink, c: { x, y }, r: 3.7 }, { kind: 'text', layer: ink, at: { x, y: y - 1.15 }, text: n, height: 3.3, align: 'center' }); }
  /** A picture whole inside a box, against its upper left. Answers the height it takes. */
  picture(p: Picture, x: number, top: number, w: number, h: number, framed = false): number {
    const k = Math.min(w / p.width, h / p.height), pw = p.width * k, ph = p.height * k;
    this.page.images.push({ jpeg: p.jpeg, width: p.width, height: p.height, x, y: top - ph, w: pw, h: ph });
    if (framed) this.page.primitives.push({ kind: 'polyline', layer: 'soft', points: [{ x, y: top - ph }, { x: x + pw, y: top - ph }, { x: x + pw, y: top }, { x, y: top }], closed: true });
    return ph;
  }
  bar(x: number, top: number, w: number, part: number, was = 0): void {
    const h = 3.4, box = (a: number, b: number) => [{ x: x + w * a, y: top - h }, { x: x + w * b, y: top - h }, { x: x + w * b, y: top }, { x: x + w * a, y: top }], to = Math.min(1, Math.max(0, part)), from = Math.min(to, Math.max(0, was));
    if (to > 0) this.page.primitives.push({ kind: 'polyline', layer: 'green', points: box(0, to), closed: true, fill: true });
    if (from > 0 && to > from) this.page.primitives.push({ kind: 'line', layer: 'ink', a: { x: x + w * from, y: top + 0.9 }, b: { x: x + w * from, y: top - h - 0.9 } });
    this.page.primitives.push({ kind: 'polyline', layer: 'soft', points: box(0, 1), closed: true });
  }
  down(mm: number): void { this.y -= mm; }
  done(pageOf: (n: number, of: number) => string): ReportPage[] {
    this.pages.forEach((p, i) => p.primitives.push({ kind: 'text', layer: 'soft', at: { x: EDGE, y: 9 }, text: foldText(this.foot, ROOM - 30, SIZE.small)[0]!, height: SIZE.small }, { kind: 'text', layer: 'soft', at: { x: W - EDGE, y: 9 }, text: pageOf(i + 1, this.pages.length), height: SIZE.small, align: 'right' }));
    return this.pages;
  }
}
export const LEFT = EDGE, RIGHT = W - EDGE;
