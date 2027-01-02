import type { ArchFloor, ArchitectureData, ArchOpening, ArchRoof, ArchWall, Construction, OpeningType, Room } from '../engine/architecture/architecture';
import { constructionProps } from '../engine/architecture/architecture';
import { planDifference, planIntersection, polygonArea, type PlanPolygon, type PrismLayer, type XY } from '../engine/physical/physical-frame';
import type { Level } from '../model/grid';
import { asPrism, boundsOf, prismsOf, volumeOf, withoutPrisms, type Solid, type Vec3 } from './solids';
import { directionOf, openingBox, wallFootprints, wallLayers, wallLineOf, type OpeningBox, type P2, type WallLine } from './wall-bodies';
import { roofMeasure, roofProfile, roofSolids } from './roof';
import { findRooms, roomAt, separatorStrip, type FoundRoom } from './rooms';
import type { Box, ElementKind, RegisterEntry } from './register';
import { reconcile } from './register';
import type { StructurePiece } from './structure';

export const UNSTATED_THICKNESS = 0.15;

/** An element of the building, whatever holds it. Solids are as built: net of openings and of the structure. */
export interface BuildingElement {
  uid: string;
  source: 'structure' | 'architecture';
  ref: string;
  kind: ElementKind;
  mark: string;
  levelId: string;
  topLevelId?: string;
  solids: Solid[];
  /** A wall's body before its openings are cut, which IFC states apart from them. */
  uncut?: Solid[];
  volume: number;
  box: Box | null;
  typeName?: string;
  material?: string;
  piece?: StructurePiece;
  wall?: ArchWall; line?: WallLine; footprint?: PlanPolygon[]; openings?: OpeningBox[];
  room?: Room; space?: FoundRoom | null;
  floor?: ArchFloor; roof?: ArchRoof;
  host?: string; opening?: OpeningBox;
  /** Which side of the wall a door opens to and which end it hangs from. */
  swing?: { side: 1 | -1; hand: 1 | -1 };
  /** Areas that the trade is measured by, m². */
  area?: number; grossArea?: number;
}

export interface Building { levels: Level[]; elements: BuildingElement[]; byUid: Map<string, BuildingElement>; register: RegisterEntry[] }

const boxOf = (solids: readonly Solid[]): Box | null => { const b = boundsOf(solids); return b ? [...b.min, ...b.max] as Box : null; };
const poly = (outline: readonly P2[], holes: ReadonlyArray<readonly P2[]> = []): PlanPolygon => {
  const ring = (r: readonly P2[], turn: 1 | -1): XY[] => {
    const q = r.map((p) => [p.x, p.y] as XY), s = q.reduce((t, p, i) => { const n = q[(i + 1) % q.length]!; return t + p[0] * n[1] - n[0] * p[1]; }, 0);
    return s * turn < 0 ? q.reverse() : q;
  };
  return { outer: ring(outline, 1), holes: holes.map((h) => ring(h, -1)) };
};
export const planPolygon = poly;

const thicknessOf = (id: string, list: readonly Construction[]): number => {
  const c = list.find((x) => x.id === id), t = c ? constructionProps(c).thickness : 0;
  return t > 0 ? t : UNSTATED_THICKNESS;
};

export const wallLines = (a: ArchitectureData, levels: readonly Level[]): WallLine[] => a.walls.map((w) => wallLineOf(w, thicknessOf(w.constructionId, a.constructions), levels));

/** The middle of a wall all along its line, which goes on into the wall it meets: rounding can leave two footprints of a turned building a hair apart. */
function coreOf(w: WallLine): PlanPolygon {
  const { n } = directionOf(w), t = w.thickness / 4, at = (p: P2, k: number): XY => [p.x + n.x * k, p.y + n.y * k];
  return { outer: [at(w.a, -t), at(w.b, -t), at(w.b, t), at(w.a, t)], holes: [] };
}

/** What encloses rooms on a level: the walls of both kinds, the columns and the separators standing on it. */
export function roomObstacles(a: ArchitectureData, levels: readonly Level[], pieces: readonly StructurePiece[], levelId: string): PlanPolygon[] {
  const z = (levels.find((l) => l.id === levelId)?.z ?? 0) + 0.5;
  const lines = [...wallLines(a, levels), ...pieces.filter((p) => p.wall).map((p) => p.wall!)].filter((w) => w.z0 <= z && w.z1 >= z);
  const out = [...[...wallFootprints(lines).values()].flat(), ...lines.map(coreOf)];
  for (const p of pieces) if (p.kind === 'column') for (const s of p.solids) { const q = asPrism(s); if (q && q.z0 <= z && q.z1 >= z) out.push(q.polygon); }
  for (const s of a.separators ?? []) if (s.levelId === levelId) out.push(separatorStrip(s.a, s.b));
  return out;
}

const ROUND = 1000;
const sightings = (pieces: readonly StructurePiece[]) => pieces.map((p) => ({ ref: p.ref, kind: p.kind, mark: p.mark, box: boxOf(p.solids) ?? [0, 0, 0, 0, 0, 0] as Box }));

interface Cutter { polygon: PlanPolygon; z0: number; z1: number; box: [number, number, number, number] }
const cutterBox = (p: PlanPolygon): [number, number, number, number] => [Math.min(...p.outer.map((q) => q[0])), Math.min(...p.outer.map((q) => q[1])), Math.max(...p.outer.map((q) => q[0])), Math.max(...p.outer.map((q) => q[1]))];

/** The structure's prisms, which the architecture is built around. */
function cutters(pieces: readonly StructurePiece[]): Cutter[] {
  const out: Cutter[] = [];
  for (const p of pieces) if (p.kind !== 'footing') for (const s of p.solids) { const q = asPrism(s); if (q) out.push({ ...q, box: cutterBox(q.polygon) }); }
  return out;
}
function aroundStructure(layers: PrismLayer[], list: readonly Cutter[]): PrismLayer[] {
  if (!layers.length) return layers;
  const boxes = layers.flatMap((l) => l.polygons.map(cutterBox));
  const near = list.filter((c) => boxes.some((b) => b[0] < c.box[2] && c.box[0] < b[2] && b[1] < c.box[3] && c.box[1] < b[3]));
  return near.length ? withoutPrisms(layers, near, planDifference) : layers;
}

/** An end drawn to the axis of a wall of the structure runs on to its far face, so that taking the structure out leaves the corner closed. */
function throughBearing(l: WallLine, bearing: readonly WallLine[]): WallLine {
  const { u, length } = directionOf(l);
  if (length < 1e-6) return l;
  const reach = (p: P2): number => {
    for (const b of bearing) {
      if (b.z1 <= l.z0 + 1e-6 || b.z0 >= l.z1 - 1e-6) continue;
      const d = directionOf(b), s = (p.x - b.a.x) * d.u.x + (p.y - b.a.y) * d.u.y, off = (p.x - b.a.x) * d.n.x + (p.y - b.a.y) * d.n.y;
      if (Math.abs(off) < 0.01 && s > -0.01 && s < d.length + 0.01 && Math.abs(u.x * d.n.x + u.y * d.n.y) > 0.99) return b.thickness / 2;
    }
    return 0;
  };
  const ra = reach(l.a), rb = reach(l.b);
  return ra || rb ? { ...l, a: { x: l.a.x - u.x * ra, y: l.a.y - u.y * ra }, b: { x: l.b.x + u.x * rb, y: l.b.y + u.y * rb } } : l;
}

/** How far over a wall's top a roof's eaves may be and still rest on it, m. */
const ROOF_REACH = 0.6;

/** The wall carried up to the underside of the roof over it, across its thickness. */
function upToRoof(w: WallLine, roofs: readonly ArchRoof[], levels: readonly Level[]): Solid[] {
  const { u, n, length } = directionOf(w), out: Solid[] = [];
  for (const r of roofs) {
    const z = (levels.find((l) => l.id === r.levelId)?.z ?? r.z) + r.offset;
    if (Math.abs(z - w.z1) > ROOF_REACH) continue;
    const profile = roofProfile(r.outline, r.slopes, w.a, w.b);
    if (!profile || length < 1e-6) continue;
    const top = profile.map((p) => ({ s: p.s, z: Math.max(w.z1, z + p.h) }));
    if (Math.max(...top.map((p) => p.z)) - w.z1 < 1e-6) continue;
    const at = (s: number, h: number): Vec3 => [w.a.x + u.x * s - (n.x * w.thickness) / 2, w.a.y + u.y * s - (n.y * w.thickness) / 2, h];
    const ring = [at(top[0]!.s, w.z1), at(top[top.length - 1]!.s, w.z1), ...[...top].reverse().map((p) => at(p.s, p.z))];
    const base = ring.filter((p, i) => { const q = ring[(i + 1) % ring.length]!; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1e-6; });
    if (base.length >= 3) out.push({ base, holes: [], extrude: [n.x * w.thickness, n.y * w.thickness, 0] });
  }
  return out;
}

function fillingElement(host: string, mark: string, levelId: string, w: WallLine, box: OpeningBox, type: OpeningType | undefined, source: BuildingElement['source'], o?: ArchOpening): BuildingElement {
  const { u, n } = directionOf(w), t = Math.min(0.05, w.thickness), at = (s: number, k: number): XY => [w.a.x + u.x * s + n.x * k, w.a.y + u.y * s + n.y * k];
  const solids = prismsOf([{ z0: box.z0, z1: box.z1, polygons: [{ outer: [at(box.s0, -t / 2), at(box.s1, -t / 2), at(box.s1, t / 2), at(box.s0, t / 2)], holes: [] }] }]);
  const area = (box.s1 - box.s0) * (box.z1 - box.z0);
  return { uid: box.id, source, ref: `${host}/${box.id}`, kind: type?.kind ?? box.kind, mark, levelId, solids, volume: 0, box: boxOf(solids), ...(type ? { typeName: type.name } : {}), host, opening: box, line: w, area, swing: { side: o?.flipSide ? -1 : 1, hand: o?.flipHand ? -1 : 1 } };
}

/** The whole building read from its two sources: the calculation model's pieces and the project's architecture. */
export function assembleBuilding(a: ArchitectureData, levels: readonly Level[], pieces: readonly StructurePiece[]): Building {
  const elements: BuildingElement[] = [];
  const register = reconcile(a.register ?? [], sightings(pieces));
  const uidOf = new Map(register.filter((e) => !e.gone).map((e) => [e.ref, e.uid]));
  const types = a.openingTypes ?? [], construction = (id: string) => a.constructions.find((c) => c.id === id);
  const typeOf = (id: string) => types.find((t) => t.id === id);
  for (const p of pieces) {
    const uid = uidOf.get(p.ref)!;
    const hosted = a.hosted?.[uid] ?? [];
    const openings = (p.openings ?? []).map((b) => {
      const o = p.wall && hosted.find((h) => Math.abs(h.at - (b.s0 + b.s1) / 2) < 0.05);
      return o ? { ...b, id: o.id, typeId: o.typeId, kind: typeOf(o.typeId)?.kind ?? b.kind } : b;
    });
    elements.push({
      uid, source: 'structure', ref: p.ref, kind: p.kind, mark: p.mark, levelId: p.levelId, ...(p.topLevelId ? { topLevelId: p.topLevelId } : {}),
      solids: p.solids, volume: volumeOf(p.solids), box: boxOf(p.solids), ...(p.section ? { typeName: p.section } : p.thickness ? { typeName: `${Math.round(p.thickness * ROUND) / 10} cm` } : {}),
      ...(p.material ? { material: p.material } : {}), piece: { ...p, openings }, ...(p.wall ? { line: p.wall, openings } : {}),
    });
    if (p.wall) for (const b of openings) { const o = hosted.find((h) => h.id === b.id); elements.push(fillingElement(uid, o?.mark ?? typeOf(b.typeId)?.name ?? '', p.levelId, p.wall, b, typeOf(b.typeId), 'structure', o)); }
  }

  const structure = cutters(pieces), roofs = a.roofs ?? [];
  const lines = new Map(wallLines(a, levels).map((l) => [l.id, l]));
  const bearing = pieces.filter((p) => p.wall).map((p) => p.wall!);
  const footprints = wallFootprints([...lines.values()].map((l) => throughBearing(l, bearing)));
  for (const w of a.walls) {
    const line = lines.get(w.id)!, footprint = footprints.get(w.id);
    if (!footprint) continue;
    const boxes = (w.openings ?? []).map((o) => openingBox(line, o, types)).filter((b): b is OpeningBox => !!b);
    const gable = w.toRoof ?? w.exterior ? upToRoof(line, roofs, levels) : [];
    const solids = [...prismsOf(aroundStructure(wallLayers(line, footprint, boxes), structure)), ...gable];
    const uncut = boxes.length ? [...prismsOf(aroundStructure(wallLayers(line, footprint, []), structure)), ...gable] : solids;
    const volume = volumeOf(solids), c = construction(w.constructionId);
    elements.push({
      uid: w.id, source: 'architecture', ref: w.id, kind: 'wall', mark: w.name, levelId: w.levelId, ...(w.topLevelId ? { topLevelId: w.topLevelId } : {}),
      solids, uncut, volume, box: boxOf(solids), typeName: c?.name ?? '', ...(c?.layers.length === 1 ? { material: c.layers[0]!.name } : {}),
      wall: w, line, footprint, openings: boxes, area: volume / line.thickness, grossArea: directionOf(line).length * (line.z1 - line.z0),
    });
    for (const b of boxes) { const o = (w.openings ?? []).find((x) => x.id === b.id); elements.push(fillingElement(w.id, o?.mark ?? typeOf(b.typeId)?.name ?? '', w.levelId, line, b, typeOf(b.typeId), 'architecture', o)); }
  }

  for (const f of a.floors ?? []) {
    const t = thicknessOf(f.constructionId, a.constructions), z = (levels.find((l) => l.id === f.levelId)?.z ?? f.z) + f.offset;
    const [z0, z1] = f.role === 'floor' ? [z - t, z] : [z, z + t];
    const plan = poly(f.outline, f.holes), columns = structure.filter((c) => c.z0 < z1 && c.z1 > z0 + 0.5);
    const polygons = columns.length ? planDifference([plan], columns.map((c) => c.polygon)) : [plan];
    const solids = prismsOf([{ z0, z1, polygons }]);
    elements.push({ uid: f.id, source: 'architecture', ref: f.id, kind: f.role, mark: f.name, levelId: f.levelId, solids, volume: volumeOf(solids), box: boxOf(solids), typeName: construction(f.constructionId)?.name ?? '', floor: f, area: polygons.reduce((s, p) => s + polygonArea(p), 0) });
  }
  for (const r of roofs) {
    const z = (levels.find((l) => l.id === r.levelId)?.z ?? r.z) + r.offset;
    const solids = roofSolids(r.outline, r.slopes, z, thicknessOf(r.constructionId, a.constructions));
    elements.push({ uid: r.id, source: 'architecture', ref: r.id, kind: 'roof', mark: r.name, levelId: r.levelId, solids, volume: volumeOf(solids), box: boxOf(solids), typeName: construction(r.constructionId)?.name ?? '', roof: r, area: roofMeasure(r.outline, r.slopes).surface });
  }

  const spaces = new Map<string, FoundRoom[]>();
  const spacesOf = (levelId: string) => {
    if (!spaces.has(levelId)) spaces.set(levelId, findRooms(roomObstacles(a, levels, pieces, levelId)));
    return spaces.get(levelId)!;
  };
  for (const r of a.rooms) {
    const space = r.seed ? roomAt(spacesOf(r.levelId), r.seed) ?? null : null;
    const polygon = space?.polygon ?? poly(r.outline, r.holes), z = levels.find((l) => l.id === r.levelId)?.z ?? r.z;
    const solids = prismsOf([{ z0: z, z1: z + r.height, polygons: [polygon] }]);
    elements.push({ uid: r.id, source: 'architecture', ref: r.id, kind: 'room', mark: r.number ?? '', levelId: r.levelId, solids, volume: volumeOf(solids), box: boxOf(solids), typeName: r.name, room: r, space: r.seed ? space : undefined, area: polygonArea(polygon) });
  }
  return { levels: [...levels], elements, byUid: new Map(elements.map((e) => [e.uid, e])), register };
}

/** The wall faces, floor and perimeter of a room, for its finishes. */
export function roomMeasure(e: BuildingElement): { area: number; perimeter: number; walls: number; volume: number } {
  const r = e.room!, plan = e.solids.map(asPrism).filter((p): p is NonNullable<typeof p> => !!p);
  const ring = (q: readonly XY[]) => q.reduce((s, p, i) => { const n = q[(i + 1) % q.length]!; return s + Math.hypot(n[0] - p[0], n[1] - p[1]); }, 0);
  const perimeter = plan.reduce((s, p) => s + ring(p.polygon.outer) + p.polygon.holes.reduce((t, h) => t + ring(h), 0), 0);
  return { area: e.area ?? 0, perimeter, walls: perimeter * r.height, volume: e.volume };
}

export const insideArea = (outer: PlanPolygon, inner: PlanPolygon): number => planIntersection([outer], [inner]).reduce((s, p) => s + polygonArea(p), 0);
