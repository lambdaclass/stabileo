/**
 * The cross-section of the beam or slab about to be drawn, to scale, for the typology picker's
 * card: the beam where `beamFitOnSlabs` will put it against a slab of the depth being drawn, the
 * slab with its ribs, cores or deck as `slab-detail.ts` builds it in the solid view. In the card's
 * box of 96 × 60, y down; the dimensions alongside.
 */
import { beamFitOnSlabs } from './edit-physical';
import { hollowCore, type Deck } from './slab-catalogue';
import type { Ribs } from './slab-systems';
import { plainNumber } from '../../utils/units';

export interface SectionDims {
  /** The beam's width and depth, m. */
  b?: number; h?: number;
  /** The slab's thickness (a precast floor's whole depth), m. */
  t: number;
  ribs?: Ribs;
  deck?: Deck;
}

export type SectionItem =
  | { kind: 'rect'; cls: string; x: number; y: number; w: number; h: number }
  | { kind: 'path'; cls: string; d: string }
  | { kind: 'circle'; cls: string; cx: number; cy: number; r: number };

export interface TypologySection { items: SectionItem[]; label: string }

const W = 96, H = 60, PAD = 4, TEXT = 10;
/** How a dimension is written: the number, and its unit. */
export interface DimText { n: (m: number) => string; unit: string }
const CM: DimText = { n: (m) => plainNumber(m * 100, 1), unit: 'cm' };

/** Shapes in metres (x across, z up), fitted into the box. */
class Frame {
  items: SectionItem[] = [];
  private parts: Array<() => void> = [];
  private x0 = Infinity; private x1 = -Infinity; private z0 = Infinity; private z1 = -Infinity;
  private s = 1;
  private grow(x: number, z: number) { this.x0 = Math.min(this.x0, x); this.x1 = Math.max(this.x1, x); this.z0 = Math.min(this.z0, z); this.z1 = Math.max(this.z1, z); }
  X = (x: number) => W / 2 + (x - (this.x0 + this.x1) / 2) * this.s;
  Y = (z: number) => PAD + (H - TEXT - 2 * PAD) / 2 - (z - (this.z0 + this.z1) / 2) * this.s;
  rect(cls: string, x: number, z: number, w: number, h: number) {
    this.grow(x, z); this.grow(x + w, z + h);
    this.parts.push(() => this.items.push({ kind: 'rect', cls, x: this.X(x), y: this.Y(z + h), w: w * this.s, h: h * this.s }));
  }
  poly(cls: string, pts: Array<[number, number]>, closed = true) {
    for (const [x, z] of pts) this.grow(x, z);
    this.parts.push(() => this.items.push({ kind: 'path', cls, d: pts.map(([x, z], i) => `${i ? 'L' : 'M'}${this.X(x).toFixed(2)} ${this.Y(z).toFixed(2)}`).join('') + (closed ? 'Z' : '') }));
  }
  circle(cls: string, x: number, z: number, r: number) {
    this.grow(x - r, z - r); this.grow(x + r, z + r);
    this.parts.push(() => this.items.push({ kind: 'circle', cls, cx: this.X(x), cy: this.Y(z), r: r * this.s }));
  }
  done(): SectionItem[] {
    this.s = Math.min((W - 2 * PAD) / Math.max(this.x1 - this.x0, 1e-6), (H - TEXT - 2 * PAD) / Math.max(this.z1 - this.z0, 1e-6));
    for (const p of this.parts) p();
    return this.items;
  }
}

function beam(ty: string, d: SectionDims, say: DimText): TypologySection | null {
  const t = d.t, b = d.b ?? 0.2;
  const fit = beamFitOnSlabs(ty, d.h ?? 0.5, [{ id: 0, name: '', pts: [], holes: [], z: 0, rise: 0, thickness: t, depth: t, edges: [] }]);
  if (!fit) return null;
  const h = fit.height, z0 = fit.axisZ - h / 2;
  const f = new Frame();
  const span = Math.max(4 * b, 0.9);
  f.rect('ctx', -span / 2, -t, span, t);
  if (ty === 'steel') {
    const tf = Math.max(0.01, h * 0.06), tw = Math.max(0.006, h * 0.04), bf = b;
    f.poly('el', [[-bf / 2, z0], [bf / 2, z0], [bf / 2, z0 + tf], [tw / 2, z0 + tf], [tw / 2, z0 + h - tf], [bf / 2, z0 + h - tf], [bf / 2, z0 + h], [-bf / 2, z0 + h], [-bf / 2, z0 + h - tf], [-tw / 2, z0 + h - tf], [-tw / 2, z0 + tf], [-bf / 2, z0 + tf]]);
    return { items: f.done(), label: `${say.n(bf)} × ${say.n(h)} · t ${say.n(t)} ${say.unit}` };
  }
  f.rect('el', -b / 2, z0, b, h);
  if (ty === 'postTensioned') {
    const n = 12;
    f.poly('ctx-l', Array.from({ length: n + 1 }, (_, i) => { const u = i / n; return [-b * 0.4 + 0.8 * b * u, z0 + h * (0.8 - 0.65 * 4 * u * (1 - u))] as [number, number]; }), false);
  }
  if (ty === 'timber') for (const u of [-0.25, 0, 0.25]) f.poly('ctx-l', [[u * b, z0 + 0.05 * h], [u * b, z0 + 0.95 * h]], false);
  return { items: f.done(), label: `${say.n(b)} × ${say.n(h)} · t ${say.n(t)} ${say.unit}` };
}

function slab(ty: string, d: SectionDims, say: DimText): TypologySection | null {
  const t = d.t, f = new Frame();
  if (ty === 'joist' || ty === 'waffle') {
    const r = d.ribs;
    if (!r || r.spacing <= 0) return null;
    const span = 2 * r.spacing;
    f.rect('el', 0, -r.c, span, r.c);
    for (let k = 0; k < 2; k++) {
      const c = r.spacing * (k + 0.5);
      if (ty === 'joist') f.rect('ctx', c + r.rib / 2, -r.h, r.spacing - r.rib, r.h - r.c);
      f.rect('el', c - r.rib / 2, -r.h, r.rib, r.h - r.c);
    }
    if (ty === 'joist') f.rect('ctx', 0, -r.h, r.spacing / 2 - r.rib / 2, r.h - r.c);
    return { items: f.done(), label: `h ${say.n(r.h)} · ${say.n(r.c)} · ${say.n(r.spacing)} · ${say.n(r.rib)} ${say.unit}` };
  }
  if (ty === 'hollowCore') {
    const hc = hollowCore(t), w = hc.width, pitch = w / hc.cores;
    f.rect('el', 0, -t, w, t);
    for (let k = 0; k < hc.cores; k++) f.circle('ctx', pitch * (k + 0.5), -t / 2, Math.min(hc.diameter, pitch * 0.8) / 2);
    return { items: f.done(), label: `h ${say.n(t)} · ${hc.cores} Ø${say.n(hc.diameter)} ${say.unit}` };
  }
  if (ty === 'composite') {
    const dk = d.deck;
    if (!dk) return null;
    const n = 3, base = -t, top = base + dk.height;
    const sheet: Array<[number, number]> = [];
    for (let k = 0; k < n; k++) {
      const c = dk.pitch * (k + 0.5);
      sheet.push([c - dk.top / 2, top], [c - dk.bottom / 2, base], [c + dk.bottom / 2, base], [c + dk.top / 2, top]);
    }
    const span = n * dk.pitch;
    f.poly('el', [[0, top], ...sheet, [span, top], [span, 0], [0, 0]]);
    f.poly('stl', [[0, top], ...sheet, [span, top]], false);
    return { items: f.done(), label: `h ${say.n(t)} · ${say.n(dk.height)} ${say.unit}` };
  }
  if (ty === 'solid' || ty === 'postTensioned' || ty === 'onGrade') {
    const span = Math.max(1, 6 * t);
    f.rect('el', 0, -t, span, t);
    if (ty === 'postTensioned') f.poly('ctx-l', Array.from({ length: 13 }, (_, i) => { const u = i / 12; return [span * u, -t * (0.2 + 0.6 * 4 * u * (1 - u))] as [number, number]; }), false);
    if (ty === 'onGrade') {
      f.poly('gnd', [[0, -t], [span, -t]], false);
      for (let k = 0; k < 6; k++) { const x = span * (k + 0.5) / 6; f.poly('gnd', [[x, -t], [x - t * 0.5, -t * 1.6]], false); }
    }
    return { items: f.done(), label: `t ${say.n(t)} ${say.unit}` };
  }
  return null;
}

/** The section of the typology about to be drawn, or null for one with nothing to draw to scale. */
export function typologySection(kind: string, ty: string, d: SectionDims, say: DimText = CM): TypologySection | null {
  if (!(d.t > 0)) return null;
  if (kind === 'beam') return beam(ty, d, say);
  if (kind === 'slab') return slab(ty, d, say);
  return null;
}
