/**
 * The shop drawing of each piece a joint is made of, as the sheets draw (`sheets/primitives.ts`,
 * model millimetres): the piece laid flat with its longest edge across, its outline, every hole
 * with its centre lines, chains of dimensions to the holes along both sides and the overall sizes,
 * the corners of an outline that is not a rectangle in a table, and a title with the plate, its
 * thickness, size, steel and mass. The same primitives are the figure in the report and the DXF
 * of the piece, with real layers and every dimension a DIMENSION entity.
 *
 * A piece is a plate of a connection (gusset, end plate, base plate) or a leg of an angle cut for
 * one; the walls of a member that the joint drills are drawn too, measured from the node, so the
 * member can be prepared.
 */
import type { P, Primitive } from '../../sheets/primitives';
import { sheetToDxf } from '../../sheets/to-dxf';
import { sheetToSvg } from '../../sheets/to-svg';
import { bounds, place } from '../../sheets/primitives';
import type { LayerDef } from '../../sheets/layers';
import type { FeJointGeometry, FeJointInput, FePlateGeometry, Vec3 } from '../../connection/fe/types';

const DENSITY = 7850;
const MM = 1000;

export const PIECE_LAYERS: Record<string, LayerDef> = {
  'J-OUTLINE': { name: 'J-OUTLINE', color: 7, weight: 0.35 },
  'J-HOLE': { name: 'J-HOLE', color: 1, weight: 0.25 },
  'J-CENTRE': { name: 'J-CENTRE', color: 8, weight: 0.13, dashed: true },
  'J-DIM': { name: 'J-DIM', color: 3, weight: 0.18 },
  'J-TEXT': { name: 'J-TEXT', color: 7, weight: 0.18 },
};
const layerOf = (name: string): LayerDef => PIECE_LAYERS[name] ?? { name, color: 7, weight: 0.25 };

export interface PieceHole { x: number; y: number; diameter: number; bolt: string }

/** A piece flat on the drawing, in millimetres from the lower left corner of its extent. */
export interface Piece {
  id: string;
  /** The part it belongs to: a connection's plate, an angle, or a member drilled. */
  part: string;
  kind: 'plate' | 'angleLeg' | 'memberWall';
  thickness: number;
  outline: [number, number][];
  holes: PieceHole[];
  width: number;
  height: number;
  /** Whether its outline is the rectangle of its extent. */
  rectangular: boolean;
  mass: number;
  steel: string;
  /** For a member's wall: the node's place along the drawing, mm, so the holes can be set out from it. */
  node?: number;
}

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const round = (v: number, step = 0.5) => Math.round(v / step) * step;

function polygonArea(o: readonly [number, number][]): number {
  let a = 0;
  for (let i = 0; i < o.length; i++) { const [x0, y0] = o[i]!, [x1, y1] = o[(i + 1) % o.length]!; a += x0 * y1 - x1 * y0; }
  return Math.abs(a) / 2;
}

/** Where the axis of a bolt crosses a plate, in the plate's own (u, v), or null when it runs along it. */
function crossing(p: FePlateGeometry, head: Vec3, end: Vec3): [number, number] | null {
  const n = cross(p.u, p.v), axis = sub(end, head);
  const across = dot(axis, n);
  if (Math.abs(across) < 1e-9 * Math.hypot(...axis)) return null;
  const s = dot(sub(p.origin, head), n) / across;
  const at = sub([head[0] + axis[0] * s, head[1] + axis[1] * s, head[2] + axis[2] * s], p.origin);
  return [dot(at, p.u), dot(at, p.v)];
}

/** The piece of a plate of the joint, turned so its longest edge lies across the drawing. */
export function pieceOf(plate: FePlateGeometry, geometry: FeJointGeometry, input: Pick<FeJointInput, 'bolts' | 'plates' | 'members'>, steelName: (id: string) => string, kind: Piece['kind'], node?: Vec3): Piece {
  let longest = 0, angle = 0;
  for (let i = 0; i < plate.outline.length; i++) {
    const [x0, y0] = plate.outline[i]!, [x1, y1] = plate.outline[(i + 1) % plate.outline.length]!;
    const l = Math.hypot(x1 - x0, y1 - y0);
    if (l > longest + 1e-9) { longest = l; angle = Math.atan2(y1 - y0, x1 - x0); }
  }
  const c = Math.cos(-angle), s = Math.sin(-angle);
  const turn = ([x, y]: [number, number]): [number, number] => [x * c - y * s, x * s + y * c];
  const turned = plate.outline.map(turn);
  const holesAt = geometry.bolts.flatMap((b) => {
    if (!b.plates.includes(plate.id)) return [];
    const at = crossing(plate, b.head, b.end);
    const spec = input.bolts?.find((x) => x.id === b.id);
    return at ? [{ at: turn(at), diameter: (spec?.holeDiameter ?? b.diameter + 0.002) * MM, bolt: b.id }] : [];
  });
  const xs = turned.map((p) => p[0]), ys = turned.map((p) => p[1]);
  const x0 = Math.min(...xs), y0 = Math.min(...ys);
  const outline = turned.map(([x, y]) => [round((x - x0) * MM, 0.1), round((y - y0) * MM, 0.1)] as [number, number]);
  const holes = holesAt.map((h) => ({ x: round((h.at[0] - x0) * MM, 0.1), y: round((h.at[1] - y0) * MM, 0.1), diameter: round(h.diameter, 0.1), bolt: h.bolt }));
  const width = round((Math.max(...xs) - x0) * MM, 0.1), height = round((Math.max(...ys) - y0) * MM, 0.1);
  const area = polygonArea(outline) - holes.reduce((a, h) => a + (Math.PI * h.diameter * h.diameter) / 4, 0);
  const rectangular = Math.abs(polygonArea(outline) - width * height) < 1e-3 * width * height + 1;
  const steelId = input.plates?.find((p) => p.id === plate.id)?.steel ?? input.members.find((m) => m.id === plate.part)?.steel ?? '';
  const piece: Piece = { id: plate.id, part: plate.part, kind, thickness: round(plate.thickness * MM, 0.1), outline, holes, width, height, rectangular, mass: (area * 1e-6) * plate.thickness * DENSITY, steel: steelName(steelId) };
  if (node) {
    const n = cross(plate.u, plate.v);
    const local = crossing(plate, node, [node[0] + n[0], node[1] + n[1], node[2] + n[2]]);
    if (local) piece.node = round((turn(local)[0] - x0) * MM, 0.1);
  }
  return piece;
}

/** The pieces a joint is made of: each plate of its connections, each leg of the angles cut for them, and each member wall it drills. */
export function piecesOf(geometry: FeJointGeometry, input: Pick<FeJointInput, 'bolts' | 'plates' | 'members'>, steelName: (id: string) => string, origin: Vec3): Piece[] {
  const own = new Set((input.plates ?? []).map((p) => p.id));
  const memberPart = (part: string) => /^m\d+$/.test(part);
  const drilled = new Set(geometry.bolts.flatMap((b) => b.plates));
  const out: Piece[] = [];
  for (const p of geometry.plates) {
    if (own.has(p.id)) out.push(pieceOf(p, geometry, input, steelName, 'plate'));
    else if (!memberPart(p.part)) out.push(pieceOf(p, geometry, input, steelName, 'angleLeg'));
    else if (drilled.has(p.id)) out.push(pieceOf(p, geometry, input, steelName, 'memberWall', origin));
  }
  return out;
}

/** Positions along one side, with the two ends, sorted and with those within half a millimetre merged. */
function chain(values: number[], from: number, until: number): number[] {
  const sorted = [from, ...values, until].sort((a, b) => a - b);
  return sorted.filter((v, i) => i === 0 || v - sorted[i - 1]! > 0.5);
}

export interface PieceLabels { title: string; holes: (count: number, diameter: number) => string; corners: string; node: string }

/** The drawing of a piece, in millimetres of the piece. */
export function pieceDrawing(piece: Piece, labels: PieceLabels): Primitive[] {
  const out: Primitive[] = [];
  const pt = (x: number, y: number): P => ({ x, y });
  out.push({ kind: 'polyline', layer: 'J-OUTLINE', points: piece.outline.map(([x, y]) => pt(x, y)), closed: true });
  const span = Math.max(piece.width, piece.height);
  const text = Math.max(2.5, span / 45);
  for (const h of piece.holes) {
    out.push({ kind: 'circle', layer: 'J-HOLE', c: pt(h.x, h.y), r: h.diameter / 2 });
    const e = h.diameter * 0.9;
    out.push({ kind: 'line', layer: 'J-CENTRE', a: pt(h.x - e, h.y), b: pt(h.x + e, h.y) }, { kind: 'line', layer: 'J-CENTRE', a: pt(h.x, h.y - e), b: pt(h.x, h.y + e) });
  }
  const gap = Math.max(8, span / 14);
  const xs = chain(piece.holes.map((h) => h.x), 0, piece.width), ys = chain(piece.holes.map((h) => h.y), 0, piece.height);
  const step = (list: number[], line: (a: number, b: number) => Extract<Primitive, { kind: 'dimension' }>) => {
    for (let i = 0; i + 1 < list.length; i++) out.push(line(list[i]!, list[i + 1]!));
  };
  if (xs.length > 2) step(xs, (a, b) => ({ kind: 'dimension', layer: 'J-DIM', a: pt(b, 0), b: pt(a, 0), offset: gap, text: fmt(b - a), height: text }));
  out.push({ kind: 'dimension', layer: 'J-DIM', a: pt(piece.width, 0), b: pt(0, 0), offset: gap * (xs.length > 2 ? 2 : 1), text: fmt(piece.width), height: text });
  if (ys.length > 2) step(ys, (a, b) => ({ kind: 'dimension', layer: 'J-DIM', a: pt(0, a), b: pt(0, b), offset: gap, text: fmt(b - a), height: text }));
  out.push({ kind: 'dimension', layer: 'J-DIM', a: pt(0, 0), b: pt(0, piece.height), offset: gap * (ys.length > 2 ? 2 : 1), text: fmt(piece.height), height: text });
  if (piece.node !== undefined) {
    out.push({ kind: 'line', layer: 'J-CENTRE', a: pt(piece.node, -gap * 0.5), b: pt(piece.node, piece.height + gap * 0.5) });
    out.push({ kind: 'text', layer: 'J-TEXT', at: pt(piece.node, piece.height + gap * 0.6), text: labels.node, height: text, align: 'center' });
  }
  const groups = new Map<number, number>();
  for (const h of piece.holes) groups.set(h.diameter, (groups.get(h.diameter) ?? 0) + 1);
  let line = 0;
  const under = -gap * 3 - text;
  out.push({ kind: 'text', layer: 'J-TEXT', at: pt(0, under), text: labels.title, height: text * 1.15 });
  for (const [d, count] of groups) out.push({ kind: 'text', layer: 'J-TEXT', at: pt(0, under - (++line) * text * 1.6), text: labels.holes(count, d), height: text });
  if (!piece.rectangular) {
    out.push({ kind: 'text', layer: 'J-TEXT', at: pt(0, under - (++line) * text * 1.6), text: labels.corners, height: text });
    piece.outline.forEach(([x, y], k) => {
      out.push({ kind: 'text', layer: 'J-TEXT', at: pt(x + text * 0.4, y + text * 0.4), text: String(k + 1), height: text * 0.8 });
      out.push({ kind: 'text', layer: 'J-TEXT', at: pt(0, under - (++line) * text * 1.4), text: `${k + 1}: (${fmt(x)}, ${fmt(y)})`, height: text * 0.85 });
    });
  }
  return out;
}

const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 0.05 ? String(Math.round(v)) : v.toFixed(1));

/** The drawing as an SVG figure of `width` paper millimetres. */
export function pieceSvg(primitives: Primitive[], width = 160): string {
  const b = bounds(primitives);
  const margin = 4, spanX = b.x1 - b.x0 || 1, spanY = b.y1 - b.y0 || 1;
  const scale = spanX / (width - 2 * margin);
  const height = spanY / scale + 2 * margin;
  const text = (h: number | undefined) => Math.max(1.8, (h ?? 2.5) / scale);
  const placed = place(primitives, scale, { x: margin, y: margin }, { x: b.x0, y: b.y0 }).map((p) => (p.kind === 'text' ? { ...p, height: text(p.height) } : p.kind === 'dimension' ? { ...p, height: text(p.height), offset: p.offset / scale } : p));
  return sheetToSvg(width, height, placed, layerOf);
}

/** The pieces' drawings as one DXF at full size, in millimetres, laid side by side. */
export function piecesDxf(drawings: Primitive[][]): string {
  let x = 0;
  const all: Primitive[] = [];
  for (const d of drawings) {
    const b = bounds(d);
    all.push(...place(d, 1, { x, y: 0 }, { x: b.x0, y: 0 }));
    x += b.x1 - b.x0 + 60;
  }
  return sheetToDxf(all, layerOf);
}
