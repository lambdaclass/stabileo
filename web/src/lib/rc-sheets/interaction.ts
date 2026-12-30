import { prepareSection, type PreparedSection } from '../engine/codes/argentina/cirsoc201-section';
import { CIRSOC201_DESIGN_EDITION } from '../engine/codes/argentina/cirsoc201-basis';
import { biaxialExponent, momentAt, sectionResistance, type PlaneSection } from '../engine/design/eurocode/ec2-column';
import { columnBars, type ColumnRow } from './column-row';
import { EC2_SET, matOf, momentCapacity, UK_SET, type Ec2Set, type Layer } from './ec2/basis';
import { roundCapacity } from './round';
import { is456Mat } from './is456/basis';
import * as is456 from './is456/biaxial';
import { nbrMat } from './nbr6118/basis';
import * as nbr6118 from './nbr6118/biaxial';
import { tcvnMat } from './tcvn5574/basis';
import { ts500Mat } from './ts500/basis';
import * as ts500 from './ts500/biaxial';
import { aci08Mat, aci08SetOf, reducedOf } from './aci318-08/basis';
import * as aci08 from './aci318-08/biaxial';
import type { ForceState, Materials, SheetCode } from './types';
import { wallStripBars, wallVerticalBars } from './wall-member';
import type { WallRow } from './wall-row';
import type { PierSection } from './pier-design';
import type { P, SectionState } from './section-state';

export interface PmPoint { m: number; n: number }
export interface MomentPoint { mx: number; my: number }
export interface AxialLimits { max: number; min: number }

/** What a section carries under one code, read by the functions its row is checked with. kN and kN·m, compression positive. */
export interface Capacity {
  limits: AxialLimits;
  /** The design moment at axial force `n` along (mx, my), both in magnitude for a doubly symmetric section; null past its limits. */
  along(n: number, mx: number, my: number): number | null;
  /** Four quadrants: the section is not doubly symmetric and the moments keep their signs. */
  signed?: true;
  /** The section at that strength, where the code's reading gives its neutral axis. */
  state?(n: number, mx: number, my: number): SectionState | null;
  free?(): void;
}

const EC2: Partial<Record<SheetCode, Ec2Set>> = { 'en1992-1-1': EC2_SET, 'bs-en1992-1-1': UK_SET };

/** §22.2.2.1. */
const CRUSHING = 0.003;

function kernelCapacity(s: PreparedSection, signed?: true): Capacity {
  const info = s.info();
  return {
    limits: { max: info.phiPnMax, min: info.phiPntMax },
    along: (n, mx, my) => (n > info.phiPnMax || n < info.phiPntMax ? null : s.momentCapacityAtAxial(n, mx, my)?.phiMn ?? null),
    state(n, mx, my) {
      const at = n > info.phiPnMax || n < info.phiPntMax ? null : s.momentCapacityAtAxial(n, mx, my);
      if (!at || !(at.state.c > 0) || !Number.isFinite(at.state.c)) return null;
      const theta = Math.atan2((mx < 0 ? -1 : 1) * Math.cos(at.fi), (my < 0 ? 1 : -1) * Math.sin(at.fi)), { dt } = s.depths(theta);
      return { theta, c: at.state.c, dt, strain: { edge: CRUSHING, far: CRUSHING * (1 - dt / at.state.c) } };
    },
    free: () => s.free(),
    ...(signed ? { signed } : {}),
  };
}

/** The ray's crossing of a contour given by angle, as `utilisation` reads it. */
function rayOn(points: ReadonlyArray<MomentPoint & { alpha: number }>, mx: number, my: number): number | null {
  if (points.length < 2) return null;
  const alpha = Math.atan2(mx, my), ux = Math.cos(alpha), uy = Math.sin(alpha);
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i]!, q = points[i + 1]!;
    if (alpha < p.alpha - 1e-12 || alpha > q.alpha + 1e-12) continue;
    const dx = q.my - p.my, dy = q.mx - p.mx, den = ux * dy - uy * dx;
    return Math.abs(den) < 1e-12 ? Math.hypot(p.my, p.mx) : (p.my * dy - p.mx * dx) / den;
  }
  const near = alpha <= points[0]!.alpha ? points[0]! : points[points.length - 1]!;
  return Math.hypot(near.mx, near.my);
}

interface Reading { limits: AxialLimits; contour(n: number): Array<MomentPoint & { alpha: number }> }

function readingOf(code: SheetCode, s: ts500.RectSection, mat: Materials): Reading | null {
  if (code === 'ts500-2000') { const t = ts500Mat(mat); return { limits: ts500.axialLimits(s, t), contour: (n) => ts500.contour(s, t, n) }; }
  if (code === 'is456-2000') { const t = is456Mat(mat); return { limits: is456.axialLimits(s, t), contour: (n) => is456.contour(s, t, n) }; }
  if (code === 'nbr6118-2023') { const t = nbrMat(mat); return { limits: nbr6118.axialLimits(s, t), contour: (n) => nbr6118.contour(s, t, n) }; }
  if (code === 'tcvn5574-2018') { const t = tcvnMat(mat, true); return { limits: nbr6118.axialLimits(s, t), contour: (n) => nbr6118.contour(s, t, n) }; }
  const set = aci08SetOf(code);
  if (!set) return null;
  const t = aci08Mat(mat, set);
  return { limits: aci08.axialLimits(s, t), contour: (n) => aci08.contour(s, t, n) };
}

function rectCapacity(code: SheetCode, section: ts500.RectSection, mat: Materials): Capacity | null {
  const read = readingOf(code, section, mat);
  if (!read) return null;
  const at = new Map<number, ReturnType<Reading['contour']>>();
  return {
    limits: read.limits,
    along(n, mx, my) {
      if (n > read.limits.max || n < read.limits.min) return null;
      let points = at.get(n);
      if (!points) at.set(n, (points = read.contour(n)));
      return rayOn(points, Math.abs(mx), Math.abs(my));
    },
  };
}

/** EN 1992-1-1 5.8.9: each plane on its own where one relative eccentricity is at most a fifth of the other, Eq. 5.39 otherwise. */
function ec2ColumnCapacity(row: ColumnRow, mat: Materials, set: Ec2Set): Capacity {
  const m = matOf(mat.fc, mat.fy, set.p), bars = columnBars(row, row.adopted, row);
  const steel = bars.reduce((s, b) => s + b.area, 0);
  const plane = (b: number, h: number, at: 'x' | 'y'): PlaneSection => ({ b, h, d2: row.cover, as: steel, bars: bars.map((p) => ({ at: p[at], as: p.area })) });
  const about = { x: plane(row.b, row.h, 'y'), y: plane(row.h, row.b, 'x') };
  const ends = (['x', 'y'] as const).map((k) => ({ max: sectionResistance(1e3 * about[k].h, about[k], m, set.p.es).n, min: sectionResistance(1e-6 * about[k].h, about[k], m, set.p.es).n }));
  const slendernessAlike = Math.max(row.b / row.h, row.h / row.b) <= 2;
  const squash = (row.b * row.h * m.fcd + steel * m.fyd) * 1000;
  return {
    limits: { max: Math.min(...ends.map((e) => e.max)), min: Math.max(...ends.map((e) => e.min)) },
    along(n, mx, my) {
      const rx = momentAt(n, about.x, m, set.p.es), ry = momentAt(n, about.y, m, set.p.es);
      if (rx === null || ry === null) return null;
      const size = Math.hypot(mx, my);
      if (size < 1e-12) return Math.min(rx, ry);
      const c = Math.abs(mx) / size, s = Math.abs(my) / size;
      const ex = c / row.h, ey = s / row.b;
      const apart = slendernessAlike && (Math.min(ex, ey) <= 1e-12 || Math.min(ex, ey) / Math.max(ex, ey) <= 0.2);
      if (apart) return Math.min(c > 1e-12 ? rx / c : Infinity, s > 1e-12 ? ry / s : Infinity);
      const a = biaxialExponent(n / squash);
      return rx > 0 && ry > 0 ? ((c / rx) ** a + (s / ry) ** a) ** (-1 / a) : 0;
    },
  };
}

export function columnCapacity(row: ColumnRow, code: SheetCode): Capacity | null {
  if (!row.mat || row.pier) return null;
  if (row.demand.round) {
    const cap = roundCapacity(row, row.mat, code);
    return { limits: { max: cap.max, min: cap.min }, along: (n) => (n > cap.max || n < cap.min ? null : cap.momentAt(n)) };
  }
  const set = EC2[code];
  if (set) return ec2ColumnCapacity(row, row.mat, set);
  const bars = columnBars(row, row.adopted, row);
  return rectCapacity(code, { b: row.b, h: row.h, bars }, row.mat) ?? kernelCapacity(prepareSection({ kind: 'rect', b: row.b, h: row.h }, bars, { ...row.mat, edition: CIRSOC201_DESIGN_EDITION }));
}

/** A wall in its own plane: the moment is about the axis across its thickness, so it is `my` of a length × thickness section. */
export function wallCapacity(row: WallRow, code: SheetCode): Capacity | null {
  if (!row.mat || row.pier) return null;
  const bars = wallVerticalBars(row.length, row.thickness, row.cover, row.adopted);
  const set = EC2[code];
  if (set) {
    const m = matOf(row.mat.fc, row.mat.fy, set.p), shape = { b: row.thickness, h: row.length };
    const layers: Layer[] = bars.map((b) => ({ y: row.length / 2 - b.x, area: b.area }));
    const plane: PlaneSection = { ...shape, d2: row.cover, as: bars.reduce((s, b) => s + b.area, 0), bars: bars.map((b) => ({ at: b.x, as: b.area })) };
    return {
      limits: { max: sectionResistance(1e3 * shape.h, plane, m, set.p.es).n, min: sectionResistance(1e-6 * shape.h, plane, m, set.p.es).n },
      along: (n) => momentCapacity(n, shape, layers, m)?.mrd ?? null,
      state(n, _mx, my) {
        const at = momentCapacity(n, shape, layers, m);
        if (!at || !(at.x > 0) || at.x >= shape.h) return null;
        const dt = Math.max(...layers.map((l) => l.y));
        return { theta: my < 0 ? 0 : Math.PI, c: at.x, dt, strain: { edge: m.ecu3, far: m.ecu3 * (1 - dt / at.x) } };
      },
    };
  }
  const old = aci08SetOf(code), h = old ? reducedOf(aci08Mat(row.mat, old), row.thickness) : row.thickness;
  return rectCapacity(code, { b: row.length, h, bars }, row.mat) ?? kernelCapacity(prepareSection({ kind: 'rect', b: row.length, h: row.thickness }, bars, { ...row.mat, edition: CIRSOC201_DESIGN_EDITION }));
}

/** A metre of a wall bent out of its plane, about the axis along its length. */
export function wallStripCapacity(row: WallRow, code: SheetCode): Capacity | null {
  if (!row.mat || EC2[code] || code === 'ts500-2000' || code === 'is456-2000' || code === 'nbr6118-2023' || code === 'tcvn5574-2018') return null;
  const bars = wallStripBars(row.thickness, row.cover, row.adopted), old = aci08SetOf(code);
  if (old) return rectCapacity(code, { b: 1, h: reducedOf(aci08Mat(row.mat, old), row.thickness), bars }, row.mat);
  return kernelCapacity(prepareSection({ kind: 'rect', b: 1, h: row.thickness }, bars, { ...row.mat, edition: CIRSOC201_DESIGN_EDITION }));
}

/** A section as its figures draw it, m from its centroid. */
export interface SectionShape { outer: P[]; bars: Array<P & { area: number }> }
const rectOf = (b: number, h: number): P[] => [{ x: -b / 2, y: -h / 2 }, { x: b / 2, y: -h / 2 }, { x: b / 2, y: h / 2 }, { x: -b / 2, y: h / 2 }];

const discOf = (D: number, sides = 48): P[] => Array.from({ length: sides }, (_, i) => ({ x: (D / 2) * Math.cos((2 * Math.PI * i) / sides), y: (D / 2) * Math.sin((2 * Math.PI * i) / sides) }));
export const columnShape = (row: ColumnRow): SectionShape => ({ outer: row.demand.round ? discOf(row.b) : rectOf(row.b, row.h), bars: columnBars(row, row.adopted, row) });
export const wallShape = (row: WallRow): SectionShape => ({ outer: rectOf(row.length, row.thickness), bars: wallVerticalBars(row.length, row.thickness, row.cover, row.adopted) });
export const pierShape = (s: PierSection): SectionShape => ({ outer: s.outline.outer, bars: [...s.bars] });

export const pierCapacity = (s: PierSection): Capacity =>
  kernelCapacity(prepareSection(s.outline, s.bars, { ...s.mat, edition: CIRSOC201_DESIGN_EDITION }), true);

const CURVE_STEPS = 48;

/** The design curve in one direction of bending, from pure tension to the axial cap. */
export function axialCurve(c: Capacity, mx: number, my: number, steps = CURVE_STEPS): PmPoint[] {
  const { max, min } = c.limits, inset = (max - min) * 1e-6, out: PmPoint[] = [{ m: 0, n: min }];
  for (let i = 0; i <= steps; i++) {
    const n = Math.min(max - inset, Math.max(min + inset, min + ((max - min) * i) / steps));
    const m = c.along(n, mx, my);
    if (m !== null && Number.isFinite(m)) out.push({ m: Math.max(0, m), n });
  }
  out.push({ m: 0, n: max });
  return out;
}

/** The moments the section carries together at axial force `n`: the first quadrant, or all four where the signs matter. */
export function momentContour(c: Capacity, n: number, steps = c.signed ? 72 : 36): MomentPoint[] {
  const sweep = c.signed ? 2 * Math.PI : Math.PI / 2, out: MomentPoint[] = [];
  const reach = (mx: number, my: number) => { const m = c.along(n, mx, my); return m !== null && Number.isFinite(m) && m > 1e-9 ? m : 1; };
  const rx = reach(1, 0), ry = reach(0, 1);
  for (let i = 0; i <= steps; i++) {
    const a = (sweep * i) / steps, dx = rx * Math.cos(a), dy = ry * Math.sin(a), size = Math.hypot(dx, dy), ux = dx / size, uy = dy / size;
    const m = c.along(n, Math.abs(ux) < 1e-9 ? 0 : ux, Math.abs(uy) < 1e-9 ? 0 : uy);
    if (m !== null && Number.isFinite(m)) out.push({ mx: m * ux, my: m * uy });
  }
  return out;
}

/** The combination to show first: the one that uses the section most. */
export function worstState(states: ReadonlyArray<ForceState | undefined>): number {
  let at = -1;
  states.forEach((s, i) => { if (s && (at < 0 || s.ratio > states[at]!.ratio)) at = i; });
  return at;
}
