import { planDifference, type PlanPolygon, type XY } from '../engine/physical/physical-frame';
import { heightValue } from '../axes/plan-names';
import { layerDef, type LayerDef, type LayerStyle } from '../sheets/layers';
import { bounds, type Primitive } from '../sheets/primitives';
import type { DrawingInput } from '../sheets/compose';
import type { Dimension } from './dimensions';
import { directionOf } from './wall-bodies';
import type { Drawing, Stroke, Tone } from './views';

const ARCH: Record<string, LayerDef> = Object.fromEntries(([['A-CUT', 7, 0.5], ['A-SEEN', 7, 0.18], ['A-STEEL', 7, 0.35], ['A-THIN', 8, 0.13], ['A-OVER', 8, 0.18, true], ['A-SYMBOL', 7, 0.18], ['A-HATCH', 8, 0.09], ['A-AXIS', 1, 0.13, true], ['A-LEVEL', 3, 0.13, true], ['A-DIM', 3, 0.18], ['A-TEXT', 7, 0.18], ['A-SECTION', 1, 0.35, true], ['A-NOTE', 5, 0.25], ['A-CLOUD', 1, 0.5], ['A-ADDED', 5, 0.7], ['A-REMOVED', 1, 0.5, true]] as Array<[string, number, number, boolean?]>).map(([name, color, weight, dashed]) => [name, { name, color, weight, ...(dashed ? { dashed } : {}) }]));
export const paperStyle: LayerStyle = (name) => ARCH[name] ?? layerDef(name);

const STROKE: Record<Stroke, string> = { cut: 'A-CUT', seen: 'A-SEEN', over: 'A-OVER', thin: 'A-THIN', symbol: 'A-SYMBOL', axis: 'A-LEVEL' };
/** How close a cut material's hatch is drawn, mm on paper; none for what is left blank. */
const HATCH: Partial<Record<Tone, number>> = { concrete: 0.9, masonry: 2.2, steel: 0.5 };
const MM = 1000;
/** Font heights, mm. Printed capitals are 0.72 of them: 2.5 mm the texts and 2.2 the dimensions. */
export const LETTERS = { name: 4.2, text: 3.5, dimension: 3.1, axis: 4, section: 4.6 };

/** Lines at 45° over an area, `gap` apart, interrupted by its holes. */
export function hatch(polygons: readonly PlanPolygon[], gap: number): Array<[XY, XY]> {
  const out: Array<[XY, XY]> = [], k = Math.SQRT1_2;
  for (const p of polygons) {
    const rings = [p.outer, ...p.holes].map((r) => r.map(([x, y]): XY => [(x + y) * k, (y - x) * k]));
    const ys = rings[0]!.map((q) => q[1]), from = Math.ceil(Math.min(...ys) / gap), to = Math.floor(Math.max(...ys) / gap);
    for (let i = from; i <= to; i++) {
      const y = i * gap, xs: number[] = [];
      for (const r of rings) r.forEach((a, j) => { const b = r[(j + 1) % r.length]!; if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0])); });
      xs.sort((a, b) => a - b);
      for (let j = 0; j + 1 < xs.length; j += 2) if (xs[j + 1]! - xs[j]! > 1e-6) out.push([[(xs[j]! - y) * k, (xs[j]! + y) * k], [(xs[j + 1]! - y) * k, (xs[j + 1]! + y) * k]]);
    }
  }
  return out;
}

/** A drawing's areas with what the ones in front hide taken out, in place of the painting over each other a screen does. */
export function withoutHidden(areas: Drawing['areas']): Drawing['areas'] {
  const out: Drawing['areas'] = [], front: Array<{ polygon: PlanPolygon; box: readonly [number, number, number, number] }> = [];
  for (const a of [...areas].reverse()) {
    const own = a.polygons.map((polygon) => { const xs = polygon.outer.map((p) => p[0]), ys = polygon.outer.map((p) => p[1]); return { polygon, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] as const }; });
    const left = own.flatMap(({ polygon, box }) => {
      const over = front.filter((f) => f.box[0] < box[2] && f.box[2] > box[0] && f.box[1] < box[3] && f.box[3] > box[1]);
      return over.length ? planDifference([polygon], over.map((f) => f.polygon)) : [polygon];
    });
    if (!left.length) continue;
    out.push({ ...a, polygons: left });
    front.push(...own);
  }
  return out.reverse();
}

export interface PaperOptions {
  key: string; title: string; group: string; scale: number;
  dimensions?: readonly Dimension[]; axes?: ReadonlyArray<{ name: string; axis: 'x' | 'y'; at: number }>; sections?: ReadonlyArray<{ name: string; a: { x: number; y: number }; b: { x: number; y: number } }>;
  /** Areas painted over each other, as a section or a façade has them. */ layered?: boolean;
  /** Notes written by hand, m of the drawing. */ notes?: ReadonlyArray<{ x: number; y: number; text: string }>;
  /** A dimension's figure, when its unit is said once for the whole drawing. */ figure?: (v: number) => string;
  length: (v: number) => string; area: (v: number) => string;
}

/** A drawing of the building as a sheet takes it: millimetres of the building, on the layers of an architect's drawing. */
export function toPaper(d: Drawing, o: PaperOptions): DrawingInput {
  const out: Primitive[] = [], mm = (p: XY | { x: number; y: number }) => (Array.isArray(p) ? { x: p[0] * MM, y: p[1] * MM } : { x: p.x * MM, y: p.y * MM }), onPaper = (v: number) => (v * o.scale) / MM;
  const ring = (layer: string, r: readonly XY[]) => out.push({ kind: 'polyline', layer, points: r.map(mm), closed: true });
  const text = (at: XY, s: string, height: number, align: 'left' | 'center' = 'center', layer = 'A-TEXT') => out.push({ kind: 'text', layer, at: mm(at), text: s, height, align });
  const areas = o.layered ? withoutHidden(d.areas) : d.areas;
  for (const a of areas) {
    const gap = HATCH[a.tone];
    if (a.outlined === 'seen') for (const p of a.polygons) for (const r of [p.outer, ...p.holes]) ring('A-SEEN', r);
    else if (gap) for (const [p, q] of hatch(a.polygons, onPaper(gap))) out.push({ kind: 'line', layer: 'A-HATCH', a: mm(p), b: mm(q) });
  }
  for (const l of d.lines) {
    const layer = STROKE[l.stroke];
    if (l.points.length === 2) out.push({ kind: 'line', layer, a: mm(l.points[0]!), b: mm(l.points[1]!) });
    else out.push({ kind: 'polyline', layer, points: l.points.map(mm), ...(l.closed ? { closed: true } : {}) });
  }
  for (const a of d.arcs) out.push({ kind: 'arc', layer: STROKE[a.stroke], c: mm(a.c), r: a.r * MM, start: (a.from * 180) / Math.PI, end: (a.to * 180) / Math.PI });
  for (const l of d.labels) {
    if (l.kind === 'level') text(l.at, `${l.text}  ${o.length(heightValue(l.area ?? 0))}`, LETTERS.text, 'left');
    else { text(l.at, l.text, l.kind === 'room' ? LETTERS.name : LETTERS.text); if (l.kind === 'room' && l.area !== undefined) text([l.at[0], l.at[1] - onPaper(5)], o.area(l.area), LETTERS.text); }
  }
  for (const x of o.dimensions ?? []) {
    if (x.loose) continue;
    const p = x.offset >= 0 ? x : { ...x, a: x.b, b: x.a };
    out.push({ kind: 'dimension', layer: 'A-DIM', a: mm(p.a), b: mm(p.b), offset: (Math.abs(x.offset) * MM) / o.scale, text: (o.figure ?? o.length)(Math.hypot(x.b.x - x.a.x, x.b.y - x.a.y)), height: LETTERS.dimension });
  }
  const box = bounds(out.filter((p) => p.kind !== 'dimension' && p.kind !== 'text'), o.scale);
  const far = Math.max(0, ...(o.dimensions ?? []).filter((x) => !x.loose).map((x) => Math.abs(x.offset) * MM)) + 4 * o.scale;
  for (const a of o.axes ?? []) {
    const r = 4 * o.scale, at = a.at * MM, edge = a.axis === 'x' ? box.y1 : box.x0, head = a.axis === 'x' ? edge + far + r : edge - far - r;
    if (a.axis === 'x') out.push({ kind: 'line', layer: 'A-AXIS', a: { x: at, y: box.y0 - 2 * o.scale }, b: { x: at, y: head - r } }); else out.push({ kind: 'line', layer: 'A-AXIS', a: { x: box.x1 + 2 * o.scale, y: at }, b: { x: head + r, y: at } });
    const c = a.axis === 'x' ? { x: at, y: head } : { x: head, y: at };
    out.push({ kind: 'circle', layer: 'A-AXIS', c, r }, { kind: 'text', layer: 'A-TEXT', at: { x: c.x, y: c.y - 1.2 * o.scale }, text: a.name, height: LETTERS.axis, align: 'center' });
  }
  for (const s of o.sections ?? []) {
    const { u, n } = directionOf(s), k = (3.5 * o.scale) / MM, out0 = far + 4.5 * o.scale;
    for (const [end, way] of [[s.a, -1], [s.b, 1]] as const) {
      // The mark stands outside the dimensions, wherever the line was drawn to.
      let q = end;
      for (let i = 0; i < 400 && q.x * MM > box.x0 - out0 && q.x * MM < box.x1 + out0 && q.y * MM > box.y0 - out0 && q.y * MM < box.y1 + out0; i++) q = { x: q.x + way * u.x * k * 0.2, y: q.y + way * u.y * k * 0.2 };
      const tip = { x: q.x + n.x * k, y: q.y + n.y * k };
      out.push({ kind: 'line', layer: 'A-SECTION', a: mm(q), b: mm({ x: q.x - way * u.x * k * 1.2, y: q.y - way * u.y * k * 1.2 }) }, { kind: 'line', layer: 'A-SECTION', a: mm(q), b: mm(tip) });
      out.push({ kind: 'text', layer: 'A-TEXT', at: mm({ x: q.x + way * u.x * k * 0.7, y: q.y + way * u.y * k * 0.7 - (1.5 * o.scale) / MM }), text: s.name, height: LETTERS.section, align: 'center' });
    }
  }
  out.push(...notesDrawn(o.notes ?? [], o.scale));
  const all = sized(out, o.scale);
  return { key: o.key, title: o.title, group: o.group, scale: o.scale, primitives: out, width: all.x1 - all.x0, height: all.y1 - all.y0, origin: { x: all.x0, y: all.y0 } };
}

/** Notes written by hand, each with its line to where it points. */
export const notesDrawn = (notes: ReadonlyArray<{ x: number; y: number; text: string }>, scale: number): Primitive[] => notes.flatMap((n): Primitive[] => {
  const x = n.x * MM, y = n.y * MM, turn = { x: x + 6 * scale, y: y + 8 * scale };
  return [
    { kind: 'polyline', layer: 'A-NOTE', points: [{ x, y }, turn, { x: turn.x + 3 * scale, y: turn.y }] }, { kind: 'circle', layer: 'A-NOTE', c: { x, y }, r: 0.6 * scale, fill: true },
    ...n.text.split('\n').map((line, i): Primitive => ({ kind: 'text', layer: 'A-NOTE', at: { x: turn.x + 4 * scale, y: turn.y - (1.2 + i * LETTERS.text * 1.4) * scale }, text: line, height: LETTERS.text, align: 'left' })),
  ];
});
/** The room a drawing takes with its texts and its dimensions, whose heights and offsets are of the paper. */
function sized(ps: readonly Primitive[], scale: number) {
  const b = bounds(ps.map((p): Primitive => (p.kind === 'dimension' ? { ...p, offset: p.offset * scale } : p.kind === 'text' && p.align === 'center' ? { ...p, at: { x: p.at.x - p.text.length * p.height * 0.3 * scale, y: p.at.y } } : p)), scale), edge = 3 * scale;
  return { x0: b.x0 - edge, y0: b.y0 - edge, x1: b.x1 + edge, y1: b.y1 + edge };
}
