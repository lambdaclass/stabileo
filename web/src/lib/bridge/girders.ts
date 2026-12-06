/**
 * Girder and deck cross-sections: outlines in metres (x across, y up from the soffit) and the
 * properties the analysis and the checks read from them.
 *
 * The AASHTO I-beams are drawn from the dimensioned sheets (NCDOT Structure Design Manual figures
 * 6-66 and 6-67); their area, centroid and inertia match the PCI Bridge Design Manual tables.
 */

export type Pt = [number, number];

export interface IDims {
  h: number;
  /** Top flange width and its thickness at the tip. */
  bt: number; tt: number;
  bw: number;
  bb: number; tb: number;
  /** The top fillets from the flange's underside toward the web, each [across, down]. */
  topTaper: Array<[number, number]>;
  /** The bottom fillet from the flange up to the web, [across, up]. */
  bottomTaper: [number, number];
}

export interface BoxDims {
  h: number;
  /** Top slab width, the deck. */
  top: number;
  bottom: number;
  tTop: number; tBottom: number; tWeb: number;
  /** Thickness of the top slab at the tips of the cantilevers. */
  tTip: number;
}

const IN = 0.0254;
const inch = (d: Omit<IDims, 'topTaper' | 'bottomTaper'> & { topTaper: Array<[number, number]>; bottomTaper: [number, number] }): IDims => ({
  h: d.h * IN, bt: d.bt * IN, tt: d.tt * IN, bw: d.bw * IN, bb: d.bb * IN, tb: d.tb * IN,
  topTaper: d.topTaper.map(([a, b]) => [a * IN, b * IN]), bottomTaper: [d.bottomTaper[0] * IN, d.bottomTaper[1] * IN],
});

export const GIRDER_CATALOG: Readonly<Record<string, IDims>> = Object.freeze({
  'AASHTO II': inch({ h: 36, bt: 12, tt: 6, bw: 6, bb: 18, tb: 6, topTaper: [[3, 3]], bottomTaper: [6, 6] }),
  'AASHTO III': inch({ h: 45, bt: 16, tt: 7, bw: 7, bb: 22, tb: 7, topTaper: [[4.5, 4.5]], bottomTaper: [7.5, 7.5] }),
  'AASHTO IV': inch({ h: 54, bt: 20, tt: 8, bw: 8, bb: 26, tb: 8, topTaper: [[6, 6]], bottomTaper: [9, 9] }),
  'AASHTO V': inch({ h: 63, bt: 42, tt: 5, bw: 8, bb: 28, tb: 8, topTaper: [[13, 3], [4, 4]], bottomTaper: [10, 10] }),
  'AASHTO VI': inch({ h: 72, bt: 42, tt: 5, bw: 8, bb: 28, tb: 8, topTaper: [[13, 3], [4, 4]], bottomTaper: [10, 10] }),
});

export const DEFAULT_CUSTOM_I: IDims = { h: 1.4, bt: 0.6, tt: 0.15, bw: 0.18, bb: 0.6, tb: 0.2, topTaper: [[0.21, 0.08]], bottomTaper: [0.21, 0.15] };

/** The outline of an I, counter-clockwise from the bottom left corner. */
export function iOutline(d: IDims): Pt[] {
  const right: Pt[] = [[d.bb / 2, 0], [d.bb / 2, d.tb], [d.bw / 2, d.tb + d.bottomTaper[1]]];
  let x = d.bt / 2, y = d.h - d.tt;
  const fromTip: Pt[] = [[x, y]];
  for (const [dx, dy] of d.topTaper) { x -= dx; y -= dy; fromTip.push([x, y]); }
  const up = fromTip.reverse();
  if (Math.abs(up[0]![0] - d.bw / 2) > 1e-9) up.unshift([d.bw / 2, up[0]![1]]);
  right.push(...up, [d.bt / 2, d.h]);
  const left = right.map(([px, py]): Pt => [-px, py]).reverse();
  return [...right, ...left];
}

/** A single-cell box with its deck cantilevers: the outer outline and the cell. */
export function boxOutline(d: BoxDims): { outer: Pt[]; hole: Pt[] } {
  const webTop = d.bottom / 2 + d.tWeb * 0.5;
  const outer: Pt[] = [
    [-d.bottom / 2, 0], [d.bottom / 2, 0], [webTop, d.h - d.tTop],
    [d.top / 2, d.h - d.tTip], [d.top / 2, d.h], [-d.top / 2, d.h], [-d.top / 2, d.h - d.tTip], [-webTop, d.h - d.tTop],
  ];
  const ib = d.bottom / 2 - d.tWeb, it = webTop - d.tWeb;
  const hole: Pt[] = [[-ib, d.tBottom], [ib, d.tBottom], [it, d.h - d.tTop], [-it, d.h - d.tTop]];
  return { outer, hole };
}

export const rectOutline = (b: number, h: number): Pt[] => [[-b / 2, 0], [b / 2, 0], [b / 2, h], [-b / 2, h]];

export interface SectionProps {
  a: number;
  /** Centroid height above the soffit. */
  yb: number;
  /** Depth above the centroid. */
  yt: number;
  /** About the horizontal centroidal axis (strong for a girder). */
  ix: number;
  /** About the vertical axis. */
  iy: number;
  j: number;
  h: number;
  /** The narrowest web, for shear. */
  bw: number;
}

function polyIntegrals(p: Pt[]) {
  let a = 0, sx = 0, sy = 0, ixx = 0, iyy = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i]!, [x1, y1] = p[(i + 1) % p.length]!;
    const c = x0 * y1 - x1 * y0;
    a += c / 2;
    sx += ((x0 + x1) * c) / 6;
    sy += ((y0 + y1) * c) / 6;
    ixx += ((y0 * y0 + y0 * y1 + y1 * y1) * c) / 12;
    iyy += ((x0 * x0 + x0 * x1 + x1 * x1) * c) / 12;
  }
  return { a, sx, sy, ixx, iyy };
}

/** Area, centroid and inertias of an outline less its holes; J as given. */
export function propsOf(outer: Pt[], holes: Pt[][], j: number, bw: number): SectionProps {
  let a = 0, sx = 0, sy = 0, ixx = 0, iyy = 0;
  [outer, ...holes].forEach((p, k) => {
    const q = polyIntegrals(p), s = (k === 0 ? 1 : -1) * Math.sign(q.a);
    a += s * q.a; sx += s * q.sx; sy += s * q.sy; ixx += s * q.ixx; iyy += s * q.iyy;
  });
  const yb = sy / a, xc = sx / a;
  const h = Math.max(...outer.map((q) => q[1])) - Math.min(...outer.map((q) => q[1]));
  return { a, yb, yt: h - yb, ix: ixx - a * yb * yb, iy: iyy - a * xc * xc, j, h, bw };
}

/** The first moment of the outline's area above the height `y` about it, m³ (the S of EN 1992-1-1 (6.4) at the centroid). */
export function firstMomentAbove(outline: Pt[], y: number): number {
  const out: Pt[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!;
    const ina = a[1] >= y, inb = b[1] >= y;
    if (ina) out.push(a);
    if (ina !== inb) { const u = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + u * (b[0] - a[0]), y]); }
  }
  if (out.length < 3) return 0;
  const q = polyIntegrals(out);
  const area = Math.abs(q.a), cy = q.sy / q.a;
  return area * (cy - y);
}

function below(outline: Pt[], y: number): { area: number; cy: number } {
  const out: Pt[] = [];
  for (let i = 0; i < outline.length; i++) {
    const a = outline[i]!, b = outline[(i + 1) % outline.length]!;
    const ina = a[1] <= y, inb = b[1] <= y;
    if (ina) out.push(a);
    if (ina !== inb) { const u = (y - a[1]) / (b[1] - a[1]); out.push([a[0] + u * (b[0] - a[0]), y]); }
  }
  if (out.length < 3) return { area: 0, cy: 0 };
  const q = polyIntegrals(out);
  return { area: Math.abs(q.a), cy: q.sy / q.a };
}

/**
 * The compression block of a girder bent with its soffit in compression: the depth from the soffit
 * whose area under it is `area` (m²), through the bottom flange, its tapers and the web as the
 * outline has them, and the height of that area's centroid, m. Null past the whole outline.
 */
export function soffitBlock(outline: Pt[], area: number): { depth: number; centroid: number } | null {
  const top = Math.max(...outline.map((p) => p[1]));
  if (area > below(outline, top).area) return null;
  let lo = 0, hi = top;
  for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; if (below(outline, mid).area < area) lo = mid; else hi = mid; }
  return { depth: hi, centroid: below(outline, hi).cy };
}

/** The outline's perimeter, m. */
export function perimeter(outline: Pt[]): number {
  return outline.reduce((n, p, i) => { const q = outline[(i + 1) % outline.length]!; return n + Math.hypot(q[0] - p[0], q[1] - p[1]); }, 0);
}

/** Saint-Venant J of an I as its thin rectangles, flanges taking their tapers' mean thickness. */
export function iTorsion(d: IDims): number {
  const top = d.tt + d.topTaper.reduce((n, [, dy]) => n + dy, 0) / 2;
  const bot = d.tb + d.bottomTaper[1] / 2;
  const web = d.h - top - bot;
  const r = (b: number, t: number) => (b * t ** 3) / 3 * (1 - 0.63 * (t / b) * (1 - t ** 4 / (12 * b ** 4)));
  return r(d.bt, top) + r(d.bb, bot) + r(Math.max(web, d.bw), d.bw);
}

/** J of a single-cell box by Bredt, on the mid-line of its walls. */
export function boxTorsion(d: BoxDims): number {
  const hm = d.h - d.tTop / 2 - d.tBottom / 2;
  const bt = d.bottom + d.tWeb, bb = d.bottom - d.tWeb;
  const area = ((bt + bb) / 2) * hm;
  const web = Math.hypot((bt - bb) / 2, hm);
  return (4 * area * area) / (bt / d.tTop + bb / d.tBottom + (2 * web) / d.tWeb);
}

export function iProps(d: IDims): SectionProps {
  return propsOf(iOutline(d), [], iTorsion(d), d.bw);
}

export function boxProps(d: BoxDims): SectionProps {
  const { outer, hole } = boxOutline(d);
  return propsOf(outer, [hole], boxTorsion(d), 2 * d.tWeb);
}

export function rectProps(b: number, h: number): SectionProps {
  const a = Math.max(b, h), c = Math.min(b, h);
  const j = a * c ** 3 * (1 / 3 - 0.21 * (c / a) * (1 - c ** 4 / (12 * a ** 4)));
  return { a: b * h, yb: h / 2, yt: h / 2, ix: (b * h ** 3) / 12, iy: (h * b ** 3) / 12, j, h, bw: b };
}

/** Where the strands can sit in an I: rows every 50 mm from 50 mm above the soffit, as many per row as fit at 50 mm in the bottom flange. */
export function strandSlots(d: IDims, spacing = 0.05): Array<{ y: number; max: number }> {
  const rows: Array<{ y: number; max: number }> = [];
  for (let y = spacing; y < d.tb + d.bottomTaper[1] + 1e-9; y += spacing) {
    const width = y <= d.tb ? d.bb : d.bb - ((y - d.tb) / d.bottomTaper[1]) * (d.bb - d.bw);
    const max = Math.floor((width - 2 * spacing) / spacing) + 1;
    if (max >= 1) rows.push({ y: Math.round(y * 1000) / 1000, max });
  }
  return rows;
}
