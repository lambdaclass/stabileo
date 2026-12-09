/**
 * The bill of materials of a joint and what making it costs: the plates of its connections, the
 * angles cut for them, the bolts grouped by size and length, the anchors, the welds with their
 * size, length and the metal they put down, and the holes drilled in the members. The cost adds
 * steel by weight, bolts and anchors by piece, welding by deposited weight, holes by piece and
 * cutting by length, at the rates the engineer sets.
 */
import { piecesOf, type Piece } from './drawing';
import type { FeJointGeometry, FeJointInput, FeSection, Vec3 } from '../../connection/fe/types';

const DENSITY = 7850;
const MM = 1000;

export interface CostRates {
  currency: string;
  /** Per kg of plate and of angle. */
  steel: number;
  /** Per bolt and per anchor set. */
  bolt: number;
  anchor: number;
  /** Per kg of weld metal, fillet and full penetration. */
  fillet: number;
  butt: number;
  /** Per hole drilled, and per metre of outline cut. */
  hole: number;
  cut: number;
}

export const DEFAULT_RATES: CostRates = { currency: 'USD', steel: 2.2, bolt: 1.6, anchor: 7, fillet: 45, butt: 70, hole: 1.2, cut: 3.5 };

export interface BomPlate { id: string; part: string; thickness: number; width: number; height: number; holes: number; perimeter: number; mass: number; steel: string; piece: Piece }
export interface BomAngle { id: string; profile: string; length: number; mass: number; steel: string }
export interface BomBolt { diameter: number; grade: string; length: number; grip: number; count: number; preloaded: boolean }
export interface BomAnchor { diameter: number; embedment: number; length: number; count: number }
export interface BomWeld { part: string; to: string; kind: 'fillet' | 'butt'; throat: number; leg: number; sides: 'one' | 'both'; length: number; deposit: number }
export interface BomDrilling { member: string; holes: number; diameters: number[] }

export interface Bom {
  plates: BomPlate[];
  angles: BomAngle[];
  bolts: BomBolt[];
  anchors: BomAnchor[];
  welds: BomWeld[];
  drilling: BomDrilling[];
  /** Totals: steel added by the connection (plates and angles), weld metal, bolts and anchors by piece. */
  totals: { steel: number; weld: number; bolts: number; anchors: number; holes: number };
}

export interface CostLine { item: 'steel' | 'bolts' | 'anchors' | 'fillet' | 'butt' | 'holes' | 'cut'; quantity: number; unit: 'kg' | 'pc' | 'm'; rate: number; amount: number }
export interface Cost { lines: CostLine[]; total: number; currency: string }

const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

/** A section's area, m². */
export function sectionArea(s: FeSection): number {
  switch (s.shape) {
    case 'i': case 'channel': return 2 * s.b * s.tf + (s.h - 2 * s.tf) * s.tw;
    case 'tee': return s.b * s.tf + (s.h - s.tf) * s.tw;
    case 'angle': return (s.h + s.b - s.t) * s.t;
    case 'box': return 2 * (s.h + s.b - 2 * s.t) * s.t;
    case 'flat': return s.b * s.t;
    case 'pipe': return Math.PI * (s.d - s.t) * s.t;
  }
}

export function sectionLabel(s: FeSection): string {
  const m = (v: number) => Math.round(v * MM * 10) / 10;
  switch (s.shape) {
    case 'angle': return `L ${m(s.h)}×${m(s.b)}×${m(s.t)}`;
    case 'flat': return `PL ${m(s.t)}×${m(s.b)}`;
    case 'tee': return `T ${m(s.h)}×${m(s.b)}`;
    case 'box': return `□ ${m(s.h)}×${m(s.b)}×${m(s.t)}`;
    case 'i': return `I ${m(s.h)}×${m(s.b)}`;
    case 'channel': return `U ${m(s.h)}×${m(s.b)}`;
    case 'pipe': return `Ø ${m(s.d)}×${m(s.t)}`;
  }
}

/** The grade a bolt was given, read back from its yield stress. */
export const gradeOf = (yieldKPa: number) => (yieldKPa >= 800e3 ? 'A490' : yieldKPa >= 600e3 ? 'A325' : 'A307');

/** A bolt's length to order: the grip, a washer under the nut, the nut and two threads past it, to the next 5 mm. */
export function boltLength(grip: number, diameter: number): number {
  const need = grip + 0.004 + 0.9 * diameter + 0.006;
  return Math.ceil((need * MM) / 5) * 5;
}

function perimeter(o: readonly [number, number][]): number {
  let p = 0;
  for (let i = 0; i < o.length; i++) { const [x0, y0] = o[i]!, [x1, y1] = o[(i + 1) % o.length]!; p += Math.hypot(x1 - x0, y1 - y0); }
  return p;
}

const pairOf = (weldId: string): [string, string] => {
  const [a, b] = weldId.split('#')[0]!.split('>') as [string, string?];
  return [a, b ?? ''];
};

export function bomOf(geometry: FeJointGeometry, input: FeJointInput, steelName: (id: string) => string, origin: Vec3): Bom {
  const pieces = piecesOf(geometry, input, steelName, origin);
  const plates: BomPlate[] = pieces.filter((p) => p.kind === 'plate').map((p) => ({
    id: p.id, part: p.part, thickness: p.thickness, width: p.width, height: p.height, holes: p.holes.length, perimeter: perimeter(p.outline) / MM, mass: p.mass, steel: p.steel, piece: p,
  }));
  const angles: BomAngle[] = input.members.filter((m) => !/^m\d+$/.test(m.id)).map((m) => ({
    id: m.id, profile: sectionLabel(m.section), length: Math.round(m.length * MM), mass: sectionArea(m.section) * m.length * DENSITY, steel: steelName(m.steel),
  }));

  const boltGroups = new Map<string, BomBolt>();
  const anchorGroups = new Map<string, BomAnchor>();
  for (const g of geometry.bolts) {
    const spec = input.bolts?.find((b) => b.id === g.id);
    const d = Math.round((spec?.diameter ?? g.diameter) * MM);
    if (g.anchored || spec?.anchored) {
      const embedment = Math.round((spec?.anchored ?? 0) * MM), length = Math.round(len(sub(g.end, g.head)) * MM) + embedment;
      const key = `${d}|${embedment}|${length}`;
      const at = anchorGroups.get(key) ?? { diameter: d, embedment, length, count: 0 };
      at.count++;
      anchorGroups.set(key, at);
      continue;
    }
    const grip = len(sub(g.end, g.head));
    const grade = spec ? gradeOf(spec.yieldStress) : 'A325';
    const length = boltLength(grip, g.diameter);
    const preloaded = !!spec?.preload;
    const key = `${d}|${grade}|${length}|${preloaded}`;
    const at = boltGroups.get(key) ?? { diameter: d, grade, length, grip: Math.round(grip * MM), count: 0, preloaded };
    at.count++;
    boltGroups.set(key, at);
  }

  const overrides = input.weldOverrides ?? [];
  const partOf = (plate: string) => plate.split('/')[0]!;
  const kindOf = (a: string, b: string): 'fillet' | 'butt' => {
    const o = overrides.find((x) => (x.part === a || x.part === partOf(a)) && (x.to === b || x.to === partOf(b)))
      ?? overrides.find((x) => (x.part === b || x.part === partOf(b)) && (x.to === a || x.to === partOf(a)));
    return o?.kind === 'butt' ? 'butt' : 'fillet';
  };
  const weldGroups = new Map<string, BomWeld>();
  for (const w of geometry.welds) {
    const [a, b] = pairOf(w.id);
    const kind = kindOf(w.plate ?? a, w.to ?? b);
    const key = `${w.plate}|${w.to}|${kind}|${w.throat.toFixed(5)}|${w.sides}`;
    const length = len(sub(w.until, w.from));
    const leg = w.throat * Math.SQRT2;
    const at = weldGroups.get(key) ?? { part: w.plate, to: w.to, kind, throat: Math.round(w.throat * MM * 10) / 10, leg: Math.round(leg * MM * 10) / 10, sides: w.sides, length: 0, deposit: 0 };
    const runs = w.sides === 'both' ? 2 : 1;
    const area = kind === 'butt' ? w.throat * w.throat * 0.6 : (leg * leg) / 2;
    at.length += length * runs;
    at.deposit += area * length * runs * DENSITY;
    weldGroups.set(key, at);
  }
  const welds = [...weldGroups.values()].map((w) => ({ ...w, length: Math.round(w.length * MM) }));

  const drillingBy = new Map<string, BomDrilling>();
  for (const p of pieces.filter((x) => x.kind === 'memberWall')) {
    const at = drillingBy.get(p.part) ?? { member: p.part, holes: 0, diameters: [] };
    at.holes += p.holes.length;
    for (const h of p.holes) if (!at.diameters.includes(h.diameter)) at.diameters.push(h.diameter);
    drillingBy.set(p.part, at);
  }

  const bolts = [...boltGroups.values()].sort((a, b) => a.diameter - b.diameter || a.length - b.length);
  const anchors = [...anchorGroups.values()];
  const drilling = [...drillingBy.values()];
  return {
    plates, angles, bolts, anchors, welds, drilling,
    totals: {
      steel: plates.reduce((s, p) => s + p.mass, 0) + angles.reduce((s, a) => s + a.mass, 0),
      weld: welds.reduce((s, w) => s + w.deposit, 0),
      bolts: bolts.reduce((s, b) => s + b.count, 0),
      anchors: anchors.reduce((s, a) => s + a.count, 0),
      holes: plates.reduce((s, p) => s + p.holes, 0) + pieces.filter((p) => p.kind === 'angleLeg').reduce((s, p) => s + p.holes.length, 0) + drilling.reduce((s, d) => s + d.holes, 0),
    },
  };
}

/** What making the joint costs at `rates`: one line per item with its quantity, rate and amount. */
export function costOf(bom: Bom, rates: CostRates): Cost {
  const fillet = bom.welds.filter((w) => w.kind === 'fillet').reduce((s, w) => s + w.deposit, 0);
  const butt = bom.welds.filter((w) => w.kind === 'butt').reduce((s, w) => s + w.deposit, 0);
  const cut = bom.plates.reduce((s, p) => s + p.perimeter, 0);
  const lines: CostLine[] = [
    { item: 'steel', quantity: bom.totals.steel, unit: 'kg', rate: rates.steel, amount: 0 },
    { item: 'bolts', quantity: bom.totals.bolts, unit: 'pc', rate: rates.bolt, amount: 0 },
    { item: 'anchors', quantity: bom.totals.anchors, unit: 'pc', rate: rates.anchor, amount: 0 },
    { item: 'fillet', quantity: fillet, unit: 'kg', rate: rates.fillet, amount: 0 },
    { item: 'butt', quantity: butt, unit: 'kg', rate: rates.butt, amount: 0 },
    { item: 'holes', quantity: bom.totals.holes, unit: 'pc', rate: rates.hole, amount: 0 },
    { item: 'cut', quantity: cut, unit: 'm', rate: rates.cut, amount: 0 },
  ];
  for (const l of lines) l.amount = l.quantity * l.rate;
  const kept = lines.filter((l) => l.quantity > 1e-9);
  return { lines: kept, total: kept.reduce((s, l) => s + l.amount, 0), currency: rates.currency };
}
