/**
 * The figures of a joint's report, drawn as vectors: every plate as the slab it is (both faces and
 * its edges), every bolt as its shank and heads, every weld along its seam, the concrete block as
 * its box, all projected orthographically from a view and painted far to near, so a figure prints
 * sharp at any size and reads in black and white. A result figure paints the plates' mesh with a
 * field over their deformed shape, with its scale beside it. Weld diagrams plot the stresses of a
 * seam along its length.
 */
import { colourFor, type ColourMap } from '../../three/colour-maps';
import { boltField, cornerReach, deformationScale, drawnOutline, fieldMap, fieldRange, partRatio, plateFaces, plateField, weldPointField, type JointFeField } from '../../three/joint-fe-meshes';
import { paintOrder } from './painter';
import type { FeCaseResult, FeJointGeometry, FeWeldResult, Vec3 } from '../../connection/fe/types';
import { weldFacesOf, weldSolids } from '../../connection/fe/weld-shape';

export type FigureView = 'iso' | 'front' | 'top' | 'right' | 'x' | 'y' | 'z';

/** Where each view looks from, towards the joint, with Z up; plan is tipped a little so Z stays a valid up. */
export const VIEW_FROM: Record<FigureView, Vec3> = {
  iso: [1, -1.3, 0.75], front: [0, -1, 0], top: [0, -0.018, 1], right: [1, 0, 0],
  x: [1, 0, 0], y: [0, -1, 0], z: [0, -0.018, 1],
};

/** A saved camera of the joint viewer: where it looks from, at what, and how much of the joint it frames. */
export interface Viewpoint { from: Vec3; target?: Vec3; span?: number }

export interface FigureStyle { width: number; height: number; mono?: boolean; labels?: Map<string, string> | null }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a: Vec3, b: Vec3, k = 1): Vec3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: Vec3): Vec3 => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const r2 = (v: number) => Math.round(v * 100) / 100;

/** The camera of a view: screen right, screen up and the direction towards the eye. */
export function cameraOf(from: Vec3): { right: Vec3; up: Vec3; toward: Vec3 } {
  const toward = unit(from);
  let right = cross([0, 0, 1], toward);
  if (Math.hypot(...right) < 1e-9) right = [1, 0, 0];
  right = unit(right);
  return { right, up: cross(toward, right), toward };
}

/** A face to paint; `normal` points out of the solid it closes, and a face looking away from the eye is not painted. */
type Face = { points: Vec3[]; fill: string; stroke: string; width: number; depth: number; part: string; opacity?: number; normal?: Vec3 };
type Mark = { at: Vec3; text: string };

const STEEL = [0xb8c4cf, 0x8fb4d9, 0x5d6b78, 0xe0a030, 0x9aa0a6];
const BUTT = 0xc2702e;
const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;
function shade(colour: number, k: number, mono: boolean): string {
  const r = (colour >> 16) & 255, g = (colour >> 8) & 255, b = colour & 255;
  if (mono) { const l = Math.round((0.3 * r + 0.59 * g + 0.11 * b) * k); return `rgb(${l},${l},${l})`; }
  return `rgb(${Math.round(r * k)},${Math.round(g * k)},${Math.round(b * k)})`;
}
const LIGHT = unit([0.35, -0.55, 0.75]);
const lit = (n: Vec3) => 0.62 + 0.38 * Math.abs(dot(unit(n), LIGHT));

/** The faces of a plate as a slab: its two faces and one side per edge of its outline. */
function slab(p: FeJointGeometry['plates'][number], colour: number, mono: boolean): Omit<Face, 'depth'>[] {
  const n = unit(cross(p.u, p.v)), h = p.thickness / 2;
  const outline = drawnOutline(p);
  const at = (x: number, y: number, s: number): Vec3 => add(add(add(p.origin, p.u, x), p.v, y), n, s * h);
  const top = outline.map(([x, y]) => at(x, y, 1)), bottom = outline.map(([x, y]) => at(x, y, -1));
  const stroke = mono ? '#222' : '#1d2731';
  const turning = Math.sign(outline.reduce((sum, [x, y], i) => { const [x1, y1] = outline[(i + 1) % outline.length]!; return sum + x * y1 - x1 * y; }, 0)) || 1;
  const out: Omit<Face, 'depth'>[] = [
    { points: top, fill: shade(colour, lit(n), mono), stroke, width: 0.6, part: p.id, normal: n },
    { points: bottom, fill: shade(colour, lit(n), mono), stroke, width: 0.6, part: p.id, normal: [-n[0], -n[1], -n[2]] },
  ];
  for (let i = 0; i < outline.length; i++) {
    const j = (i + 1) % outline.length;
    const side = [top[i]!, top[j]!, bottom[j]!, bottom[i]!];
    const outward = unit(cross(sub(side[1]!, side[0]!), n)).map((v) => v * turning) as Vec3;
    out.push({ points: side, fill: shade(colour, lit(outward) * 0.92, mono), stroke, width: 0.4, part: p.id, normal: outward });
  }
  return out;
}

/** A bolt as a prism along its axis with a hexagon at each head. */
function boltFaces(b: FeJointGeometry['bolts'][number], mono: boolean): Omit<Face, 'depth'>[] {
  const axis = unit(sub(b.end, b.head));
  const ref: Vec3 = Math.abs(axis[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const e1 = unit(cross(axis, ref)), e2 = cross(axis, e1);
  const ring = (c: Vec3, r: number, sides: number) => Array.from({ length: sides }, (_, k) => {
    const a = (2 * Math.PI * k) / sides;
    return add(add(c, e1, r * Math.cos(a)), e2, r * Math.sin(a));
  });
  const colour = STEEL[2]!, stroke = mono ? '#111' : '#1d2731';
  const out: Omit<Face, 'depth'>[] = [];
  const cap = Math.max(0.6 * b.diameter, 0.004);
  const heads: [Vec3, Vec3][] = [[add(b.head, axis, -cap), b.head]];
  if (!b.anchored) heads.push([b.end, add(b.end, axis, cap)]);
  for (const [a, z] of heads) {
    const lo = ring(a, b.headDiameter / 2, 6), hi = ring(z, b.headDiameter / 2, 6);
    out.push({ points: lo, fill: shade(colour, lit(axis), mono), stroke, width: 0.5, part: b.id, normal: [-axis[0], -axis[1], -axis[2]] }, { points: hi, fill: shade(colour, lit(axis), mono), stroke, width: 0.5, part: b.id, normal: axis });
    for (let k = 0; k < 6; k++) {
      const side = [lo[k]!, lo[(k + 1) % 6]!, hi[(k + 1) % 6]!, hi[k]!], outward = sub(add(lo[k]!, lo[(k + 1) % 6]!), add(a, a));
      out.push({ points: side, fill: shade(colour, lit(outward), mono), stroke, width: 0.3, part: b.id, normal: outward });
    }
  }
  const lo = ring(b.head, b.diameter / 2, 8), hi = ring(b.end, b.diameter / 2, 8);
  for (let k = 0; k < 8; k++) {
    const outward = sub(add(lo[k]!, lo[(k + 1) % 8]!), add(b.head, b.head));
    out.push({ points: [lo[k]!, lo[(k + 1) % 8]!, hi[(k + 1) % 8]!, hi[k]!], fill: shade(colour, lit(outward), mono), stroke: 'none', width: 0, part: b.id, normal: outward });
  }
  return out;
}

/** The welds as the beads and collars they are laid as, each face lit by its own slope. */
function weldFaces(geometry: FeJointGeometry, mono: boolean, fill?: (id: string) => string | undefined): Omit<Face, 'depth'>[] {
  const stroke = mono ? '#222' : '#1d2731', out: Omit<Face, 'depth'>[] = [];
  for (const solid of weldSolids(geometry)) {
    const colour = solid.kind === 'butt' ? BUTT : STEEL[3]!;
    const all = solid.sections.flat(), middle = all.reduce<Vec3>((m, p) => add(m, p, 1 / all.length), [0, 0, 0]);
    for (const points of weldFacesOf(solid)) {
      const raw = cross(sub(points[1]!, points[0]!), sub(points[2]!, points[0]!));
      const centre = points.reduce<Vec3>((m, p) => add(m, p, 1 / points.length), [0, 0, 0]);
      const n = dot(raw, sub(centre, middle)) < 0 ? ([-raw[0], -raw[1], -raw[2]] as Vec3) : raw;
      out.push({ points, fill: fill?.(solid.id) ?? shade(colour, lit(n), mono), stroke, width: 0.25, part: solid.id, normal: n });
    }
  }
  return out;
}

function blockFaces(b: NonNullable<FeJointGeometry['block']>, mono: boolean): Omit<Face, 'depth'>[] {
  const [a1, a2, a3] = b.axes, [l, w, d] = b.size;
  const corner = (i: number, j: number, k: number) => add(add(add(b.origin, a1, (i - 0.5) * l), a2, (j - 0.5) * w), a3, -k * d);
  const faces: [number, number, number][][] = [
    [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]],
    [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1]],
    [[0, 0, 0], [0, 1, 0], [0, 1, 1], [0, 0, 1]], [[1, 0, 0], [1, 1, 0], [1, 1, 1], [1, 0, 1]],
  ];
  const middle = add(b.origin, a3, -d / 2);
  return faces.map((f) => {
    const points = f.map(([i, j, k]) => corner(i, j, k));
    const normal = sub(points.reduce<Vec3>((m, p) => add(m, p, 1 / points.length), [0, 0, 0]), middle);
    return { points, fill: mono ? '#cfcfcf' : '#c9c3b8', stroke: mono ? '#444' : '#6b655c', width: 0.5, part: 'block', opacity: 0.55, normal };
  });
}

interface Frame { toScreen: (p: Vec3) => [number, number]; depth: (p: Vec3) => number; toward: Vec3; scale: number }

/** Fit the points into the figure with a margin, as seen from `from`; a viewpoint's span and target frame it instead. */
function frameOf(points: Vec3[], from: Vec3, style: FigureStyle, view?: Viewpoint, margin = 0.08): Frame {
  const { right, up, toward } = cameraOf(from);
  const xs = points.map((p) => dot(p, right)), ys = points.map((p) => dot(p, up));
  let x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  if (view?.target && view.span) {
    const cx = dot(view.target, right), cy = dot(view.target, up);
    x0 = cx - view.span / 2; x1 = cx + view.span / 2; y0 = cy - view.span / 2; y1 = cy + view.span / 2;
  }
  const w = style.width * (1 - 2 * margin), h = style.height * (1 - 2 * margin);
  const scale = Math.min(w / Math.max(x1 - x0, 1e-6), h / Math.max(y1 - y0, 1e-6));
  const ox = style.width / 2 - ((x0 + x1) / 2) * scale, oy = style.height / 2 + ((y0 + y1) / 2) * scale;
  return { toScreen: (p) => [ox + dot(p, right) * scale, oy - dot(p, up) * scale], depth: (p) => dot(p, toward), toward, scale };
}

function render(faces: Omit<Face, 'depth'>[], marks: Mark[], frame: Frame, style: FigureStyle, extra = ''): string {
  const body = paintOrder(faces, frame.toward, frame.toScreen).map((k) => faces[k]!).map((f) => {
    const pts = f.points.map((p) => frame.toScreen(p).map(r2).join(',')).join(' ');
    return `<polygon points="${pts}" fill="${f.fill}" stroke="${f.stroke}" stroke-width="${f.width}"${f.opacity !== undefined ? ` fill-opacity="${f.opacity}"` : ''} stroke-linejoin="round"/>`;
  }).join('');
  const text = marks.map((m) => {
    const [x, y] = frame.toScreen(m.at);
    return `<text x="${r2(x)}" y="${r2(y)}" font-size="11" font-family="Helvetica, Arial, sans-serif" text-anchor="middle" fill="#111" stroke="#fff" stroke-width="3" paint-order="stroke">${esc(m.text)}</text>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${style.width} ${style.height}" width="${style.width}" height="${style.height}"><rect width="100%" height="100%" fill="#fff"/>${body}${text}${extra}</svg>`;
}

const isMember = (part: string) => /^m\d+$/.test(part);
const memberOf = (plate: string) => plate.split('/')[0]!;

/** Where to write each member's name: a little past the cut end of its stub. */
function endMarks(geometry: FeJointGeometry, labels: Map<string, string> | null | undefined): Mark[] {
  if (!labels) return [];
  return geometry.ends.map((e) => ({ at: e.point, text: labels.get(e.member) ?? e.member }));
}

/** The joint as it is built: members, plates, bolts, welds and the concrete block, from `from`. */
export function modelFigure(geometry: FeJointGeometry, from: Vec3, style: FigureStyle, view?: Viewpoint): string {
  const mono = !!style.mono;
  const faces: Omit<Face, 'depth'>[] = [];
  for (const p of geometry.plates) faces.push(...slab(p, isMember(memberOf(p.part)) ? STEEL[0]! : STEEL[1]!, mono));
  for (const b of geometry.bolts) faces.push(...boltFaces(b, mono));
  faces.push(...weldFaces(geometry, mono));
  if (geometry.block) faces.push(...blockFaces(geometry.block, mono));
  const frame = frameOf(faces.flatMap((f) => f.points), from, style, view);
  return render(faces, endMarks(geometry, style.labels), frame, style);
}

/** A scale bar for a field: the colours from its least to its largest value, with both written and the unit. */
function legend(style: FigureStyle, range: { min: number; max: number }, unit: string, title: string, mono: boolean, map: ColourMap = 'shell'): string {
  const x = style.width - 46, y = 28, h = Math.min(220, style.height - 70), steps = 24;
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(2));
  const bands = Array.from({ length: steps }, (_, k) => {
    const t = 1 - (k + 0.5) / steps, v = range.min + t * (range.max - range.min);
    const fill = mono ? shade(0xffffff, 0.25 + 0.7 * (1 - t), true) : hex(colourFor(map, v, range.min, range.max));
    return `<rect x="${x}" y="${r2(y + (k * h) / steps)}" width="14" height="${r2(h / steps + 0.5)}" fill="${fill}"/>`;
  }).join('');
  const label = (v: number, at: number) => `<text x="${x - 4}" y="${r2(at + 4)}" font-size="10" text-anchor="end" font-family="Helvetica, Arial, sans-serif">${fmt(v)}</text>`;
  return `<g>${bands}<rect x="${x}" y="${y}" width="14" height="${h}" fill="none" stroke="#333" stroke-width="0.6"/>${label(range.max, y)}${label((range.min + range.max) / 2, y + h / 2)}${label(range.min, y + h)}<text x="${x + 7}" y="${y - 10}" font-size="10" text-anchor="middle" font-family="Helvetica, Arial, sans-serif">${esc(title)}${unit ? ` [${esc(unit)}]` : ''}</text></g>`;
}

export interface ResultFigureOptions {
  field: JointFeField | 'status';
  /** Draw the plates where the analysis left them, at the scale that shows the largest move as a twentieth of the joint. */
  deformed?: boolean;
  mesh?: boolean;
  strainLimit?: number;
  title?: string;
  /** The legend's unit in place of the field's own: none for a mode shape, which has no size. */
  unit?: string;
}

/**
 * A result over the joint: each plate's mesh painted with a field (or by whether its part holds,
 * for `status`), the bolts and welds coloured by their worst ratio, from `from`.
 */
export function resultFigure(geometry: FeJointGeometry, result: FeCaseResult, from: Vec3, style: FigureStyle, options: ResultFigureOptions, view?: Viewpoint): string {
  const mono = !!style.mono;
  const a = result.analysis;
  const strainLimit = options.strainLimit ?? 0.05;
  const scale = options.deformed ? deformationScale(a) : 0;
  const status = options.field === 'status';
  const { toward } = cameraOf(from);
  const range = status ? { min: 0, max: 1 } : fieldRange(a, options.field as JointFeField, strainLimit, geometry);
  const ok = mono ? '#d9d9d9' : '#7cc47f', near = mono ? '#a6a6a6' : '#e8c547', bad = mono ? '#555' : '#d9534f';
  const statusFill = (ratio: number) => (ratio > 1 + 1e-9 ? bad : ratio >= 0.95 ? near : ok);
  const stroke = options.mesh ? (mono ? '#666' : 'rgba(29,39,49,0.35)') : 'none';
  const faces: Omit<Face, 'depth'>[] = [];
  const plates = new Map(geometry.plates.map((g) => [g.id, g]));
  const edgeStroke = mono ? '#333' : '#1d2731';
  const grey = (t: number) => { const l = Math.round(255 * (0.25 + 0.7 * (1 - t))); return (l << 16) | (l << 8) | l; };
  const map = status ? 'shell' : fieldMap(options.field as JointFeField);
  const colourOf = (v: number) => (mono ? grey((v - range.min) / Math.max(range.max - range.min, 1e-12)) : colourFor(map, v, range.min, range.max));
  const inside = (x: number, y: number, ring: readonly [number, number][]) => {
    let c = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const [xi, yi] = ring[i]!, [xj, yj] = ring[j]!;
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  };
  const nearRing = (x: number, y: number, ring: readonly [number, number][]) => Math.min(...ring.map(([x0, y0], k) => {
    const [x1, y1] = ring[(k + 1) % ring.length]!, dx = x1 - x0, dy = y1 - y0;
    const t = Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / Math.max(dx * dx + dy * dy, 1e-18)));
    return Math.hypot(x - x0 - t * dx, y - y0 - t * dy);
  }));
  const against = (own: string, m: Vec3) => geometry.plates.some((o) => {
    if (o.id === own) return false;
    const n = unit(cross(o.u, o.v)), d = sub(m, o.origin);
    const x = dot(d, o.u), y = dot(d, o.v);
    return Math.abs(dot(d, n)) < o.thickness + 1e-3 && (inside(x, y, o.outline) || nearRing(x, y, o.outline) < o.thickness + 1e-3);
  });
  for (const p of a.plates) {
    const shown = plates.get(p.id), sides = !status && options.field === 'principalStress' ? plateFaces(p) : null;
    const facing = shown ? dot(unit(cross(shown.u, shown.v)), toward) >= 0 : true;
    const values = status ? null : sides ? sides[facing ? 1 : 0] : plateField(p, options.field as JointFeField, strainLimit);
    const partColour = status ? parseInt(statusFill(partRatio(result, p.id)).slice(1), 16) : 0;
    const g = plates.get(p.id), h = (g?.thickness ?? 0) / 2, reach = cornerReach(g);
    const at = (i: number): Vec3 => add(add(p.nodes[i]!, reach(p.nodes[i]!)), p.displacement[i]!, scale);
    const rims = g ? [g.outline, ...g.openings] : [];
    const onRim = (i: number) => {
      if (!g) return false;
      const d = sub(p.nodes[i]!, g.origin), x = dot(d, g.u), y = dot(d, g.v);
      return rims.some((ring) => nearRing(x, y, ring) < 1e-4);
    };
    const edges = new Map<string, number>();
    for (const q of p.quads) for (let k = 0; k < 4; k++) {
      const a0 = q[k]!, b0 = q[(k + 1) % 4]!, key = a0 < b0 ? `${a0}-${b0}` : `${b0}-${a0}`;
      edges.set(key, (edges.get(key) ?? 0) + 1);
    }
    for (const q of p.quads) {
      const pts = q.map(at) as [Vec3, Vec3, Vec3, Vec3];
      const n = unit(cross(sub(pts[2], pts[0]), sub(pts[3], pts[1])));
      const colour = status ? partColour : colourOf((values![q[0]]! + values![q[1]]! + values![q[2]]! + values![q[3]]!) / 4);
      const k = 0.8 + 0.2 * Math.abs(dot(n, LIGHT));
      const fill = shade(colour, k, false);
      faces.push({ points: pts, fill, stroke: options.mesh ? stroke : fill, width: options.mesh ? 0.25 : 0.6, part: p.id });
      if (h <= 0) continue;
      for (let e = 0; e < 4; e++) {
        const i = q[e]!, j = q[(e + 1) % 4]!;
        if (edges.get(i < j ? `${i}-${j}` : `${j}-${i}`) !== 1 || !onRim(i) || !onRim(j) || against(p.id, add(p.nodes[i]!, sub(p.nodes[j]!, p.nodes[i]!), 0.5))) continue;
        const edgeColour = status ? partColour : colourOf((values![i]! + values![j]!) / 2);
        const A = pts[e]!, B = pts[(e + 1) % 4]!;
        const side = shade(edgeColour, 0.62, false);
        faces.push({ points: [add(A, n, h), add(B, n, h), add(B, n, -h), add(A, n, -h)], fill: side, stroke: side, width: 0.6, part: p.id });
        for (const s of [h, -h]) faces.push({ points: [add(A, n, s), add(B, n, s)], fill: 'none', stroke: edgeStroke, width: 0.5, part: p.id });
      }
    }
  }
  const field = options.field as JointFeField;
  const bolts = new Map(a.bolts.map((b) => [b.id, b]));
  const welds = new Map(a.welds.map((w) => [w.id, w]));
  const tinted = (v: number | null) => (v === null ? undefined : shade(colourOf(v), 1, mono));
  for (const b of geometry.bolts) {
    const own = bolts.get(b.id), value = status || !own ? null : boltField(own, b, field, partRatio(result, b.id));
    const fill = status ? statusFill(partRatio(result, b.id)) : tinted(value);
    for (const f of boltFaces(b, mono)) faces.push(fill ? { ...f, fill } : f);
  }
  const weldValue = (id: string) => { const w = welds.get(id); const vs = (w?.points ?? []).map((p) => weldPointField(p, field)).filter((v): v is number => v !== null); return vs.length ? Math.max(...vs) : null; };
  faces.push(...weldFaces(geometry, mono, status ? (id) => statusFill(partRatio(result, id)) : (id) => tinted(weldValue(id))));
  if (geometry.block) faces.push(...blockFaces(geometry.block, mono));
  const frame = frameOf(faces.flatMap((f) => f.points), from, { ...style, width: style.width - 60 }, view);
  const key = status ? statusKey(style, ok, near, bad) : legend(style, range, options.unit ?? unitOf(options.field as JointFeField), options.title ?? '', mono, map);
  return render(faces, endMarks(geometry, style.labels), frame, style, key);
}

const UNITS: Partial<Record<JointFeField, string>> = { stress: 'MPa', plasticStrain: '%', displacement: 'mm', contactPressure: 'MPa' };
const unitOf = (f: JointFeField) => UNITS[f] ?? '';

function statusKey(style: FigureStyle, ok: string, near: string, bad: string): string {
  const x = style.width - 110, rows: [string, string][] = [[ok, 'η < 0.95'], [near, '0.95 ≤ η ≤ 1'], [bad, 'η > 1']];
  return `<g font-family="Helvetica, Arial, sans-serif" font-size="10">${rows.map(([c, t], k) => `<rect x="${x}" y="${20 + k * 16}" width="12" height="12" fill="${c}" stroke="#333" stroke-width="0.5"/><text x="${x + 18}" y="${30 + k * 16}">${esc(t)}</text>`).join('')}</g>`;
}

/**
 * The stresses of a weld along its seam: σ⊥, τ⊥ and τ∥ at each point, and the equivalent stress
 * against the weld's strength, in MPa.
 */
export function weldDiagram(weld: FeWeldResult, strength: number, style: FigureStyle, names: { perpendicular: string; shearAcross: string; shearAlong: string; equivalent: string; strength: string; along: string }): string {
  const mono = !!style.mono;
  const pts = weld.points;
  if (pts.length === 0) return '';
  const at: number[] = [];
  let run = 0;
  for (let i = 0; i < pts.length; i++) { if (i > 0) run += Math.hypot(...sub(pts[i]!.position, pts[i - 1]!.position)); at.push(run); }
  const k = 1e-3;
  const series = [
    { name: names.perpendicular, values: pts.map((p) => p.stress[0] * k), colour: mono ? '#000' : '#2b6cb0', dash: '' },
    { name: names.shearAcross, values: pts.map((p) => p.stress[1] * k), colour: mono ? '#000' : '#2f855a', dash: '4 3' },
    { name: names.shearAlong, values: pts.map((p) => p.stress[2] * k), colour: mono ? '#000' : '#b7791f', dash: '1 3' },
    { name: names.equivalent, values: pts.map((p) => p.equivalentStress * k), colour: mono ? '#000' : '#c53030', dash: '' },
  ];
  const all = [...series.flatMap((s) => s.values), strength * k, 0];
  const lo = Math.min(...all), hi = Math.max(...all);
  const L = Math.max(run, 1e-6), W = style.width, H = style.height, x0 = 48, x1 = W - 12, y0 = 14, y1 = H - 46;
  const X = (s: number) => x0 + (s / L) * (x1 - x0), Y = (v: number) => y1 - ((v - lo) / Math.max(hi - lo, 1e-9)) * (y1 - y0);
  const fmt = (v: number) => (Math.abs(v) >= 100 ? v.toFixed(0) : v.toFixed(1));
  const lines = series.map((s) => `<polyline fill="none" stroke="${s.colour}" stroke-width="${s.name === names.equivalent ? 1.8 : 1.2}"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''} points="${s.values.map((v, i) => `${r2(X(at[i]!))},${r2(Y(v))}`).join(' ')}"/>`).join('');
  const limit = `<line x1="${x0}" x2="${x1}" y1="${r2(Y(strength * k))}" y2="${r2(Y(strength * k))}" stroke="${mono ? '#000' : '#c53030'}" stroke-width="0.8" stroke-dasharray="6 3"/>`;
  const axes = `<line x1="${x0}" x2="${x1}" y1="${r2(Y(0))}" y2="${r2(Y(0))}" stroke="#888" stroke-width="0.5"/><line x1="${x0}" x2="${x0}" y1="${y0}" y2="${y1}" stroke="#333" stroke-width="0.6"/>`;
  const ticks = [lo, (lo + hi) / 2, hi].map((v) => `<text x="${x0 - 4}" y="${r2(Y(v) + 3)}" font-size="9" text-anchor="end">${fmt(v)}</text>`).join('')
    + `<text x="${x0}" y="${y1 + 12}" font-size="9">0</text><text x="${x1}" y="${y1 + 12}" font-size="9" text-anchor="end">${fmt(L * 1000)} mm</text><text x="${(x0 + x1) / 2}" y="${y1 + 12}" font-size="9" text-anchor="middle">${esc(names.along)}</text>`;
  let at0 = x0;
  const key = [...series.map((s) => ({ name: s.name, colour: s.colour, dash: s.dash })), { name: names.strength, colour: mono ? '#000' : '#c53030', dash: '6 3' }]
    .map((s) => {
      const x = at0;
      at0 += 26 + s.name.length * 5.2;
      return `<line x1="${r2(x)}" x2="${r2(x + 16)}" y1="${H - 12}" y2="${H - 12}" stroke="${s.colour}" stroke-width="1.4"${s.dash ? ` stroke-dasharray="${s.dash}"` : ''}/><text x="${r2(x + 20)}" y="${H - 9}" font-size="9">${esc(s.name)}</text>`;
    }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" font-family="Helvetica, Arial, sans-serif"><rect width="100%" height="100%" fill="#fff"/>${axes}${limit}${lines}${ticks}${key}<text x="8" y="${(y0 + y1) / 2}" font-size="9" transform="rotate(-90 8 ${(y0 + y1) / 2})" text-anchor="middle">MPa</text></svg>`;
}
