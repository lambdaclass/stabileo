import type { IfcAPI } from 'web-ifc';
import type { ArchFloor, ArchOpening, ArchRoof, ArchWall, Construction, OpeningType, Room } from '../../engine/architecture/architecture';
import { planUnion, polygonArea, type PlanPolygon, type XY } from '../../engine/physical/physical-frame';
import type { Level } from '../../model/grid';
import { cross, dot, length, sub, unit, type Vec3 } from '../solids';
import { directionOf, type P2 } from '../wall-bodies';
import { innerPoint } from '../rooms';
import { roofProblem } from '../roof';

export type UnreadReason = 'bearing' | 'shape' | 'noShape' | 'level' | 'opening';
export interface ReadArchitecture {
  levels: Level[];
  walls: ArchWall[]; rooms: Room[]; floors: ArchFloor[]; roofs: ArchRoof[];
  constructions: Construction[]; openingTypes: OpeningType[];
  separators: Array<{ levelId: string; a: P2; b: P2 }>;
  /** Slabs and stairs whose file keeps what they were drawn by, to be drawn again with it. */
  drawn: { slabs: Array<{ name: string; levelId: string; z: number; thickness: number; points: P2[]; holes: P2[][] }>; stairs: Array<{ name: string; levelId: string; path: P2[]; width: number; waist: number }> };
  /** The GlobalId of what belongs to the architecture, read or not: the partitions, and the parts of a roof. */
  claimed: string[];
  /** What the file has and the building does not take, each with its reason. */
  unread: Array<{ type: string; name: string; reason: UnreadReason }>;
}

type Line = Record<string, { value?: unknown } | Array<{ value?: unknown }> | undefined>;
const text = (v: unknown): string => { const x = (v as { value?: unknown } | null | undefined)?.value; return typeof x === 'string' ? x : typeof x === 'number' ? String(x) : ''; };
const ref = (v: unknown): number | undefined => { const x = (v as { value?: unknown } | null | undefined)?.value; return typeof x === 'number' ? x : undefined; };
const refs = (v: unknown): number[] => (Array.isArray(v) ? v : []).map(ref).filter((x): x is number => x !== undefined);
const number = (v: unknown): number | undefined => { const x = (v as { value?: unknown } | null | undefined)?.value ?? v; const n = typeof x === 'string' ? Number(x) : x; return typeof n === 'number' && Number.isFinite(n) ? n : undefined; };
const r4 = (v: number) => Math.round(v * 1e4) / 1e4;

/** The architecture of an IFC file, as elements the building can edit: whoever wrote it, from its solids as web-ifc builds them. */
export async function readArchitecture(data: ArrayBuffer, opts: { wasmPath?: string } = {}): Promise<ReadArchitecture> {
  const IFC = await import('web-ifc');
  const api: IfcAPI = new IFC.IfcAPI();
  api.SetWasmPath(opts.wasmPath ?? '/');
  await api.Init();
  const m = api.OpenModel(new Uint8Array(data));
  if (!(m >= 0)) throw new Error('IFC');
  try { return read(api, m, IFC as unknown as Record<string, number>); } finally { api.CloseModel(m); }
}

type Triangle = [Vec3, Vec3, Vec3];

function read(api: IfcAPI, m: number, T: Record<string, number>): ReadArchitecture {
  const ids = (...types: string[]): number[] => types.flatMap((t) => { const v = api.GetLineIDsWithType(m, T[t]!); return Array.from({ length: v.size() }, (_, i) => v.get(i)); });
  const line = (id: number) => api.GetLine(m, id) as Line;
  const scale = lengthScale(ids('IFCSIUNIT').map(line), ids('IFCCONVERSIONBASEDUNIT').map(line), line, ids('IFCUNITASSIGNMENT').map(line)[0]);
  const shape = (id: number): Triangle[] => {
    const out: Triangle[] = [];
    let mesh;
    try { mesh = api.GetFlatMesh(m, id); } catch { return out; }
    for (let i = 0; i < mesh.geometries.size(); i++) {
      const pg = mesh.geometries.get(i), g = api.GetGeometry(m, pg.geometryExpressID), f = pg.flatTransformation;
      const v = api.GetVertexArray(g.GetVertexData(), g.GetVertexDataSize()), ix = api.GetIndexArray(g.GetIndexData(), g.GetIndexDataSize());
      const at = (k: number): Vec3 => {
        const x = v[k * 6]!, y = v[k * 6 + 1]!, z = v[k * 6 + 2]!;
        return [f[0]! * x + f[4]! * y + f[8]! * z + f[12]!, -(f[2]! * x + f[6]! * y + f[10]! * z + f[14]!), f[1]! * x + f[5]! * y + f[9]! * z + f[13]!];
      };
      for (let k = 0; k < ix.length; k += 3) out.push([at(ix[k]!), at(ix[k + 1]!), at(ix[k + 2]!)]);
      g.delete();
    }
    return out;
  };

  const levels: Level[] = ids('IFCBUILDINGSTOREY').map((id) => { const l = line(id); return { id: `ifc-${id}`, name: text(l.Name) || text(l.LongName), z: r4((number(l.Elevation) ?? 0) * scale) }; }).sort((a, b) => a.z - b.z);
  const levelOf = new Map<number, string>();
  const place = (els: number[], storey: number | undefined) => { if (storey !== undefined && levels.some((l) => l.id === `ifc-${storey}`)) for (const e of els) levelOf.set(e, `ifc-${storey}`); };
  for (const l of ids('IFCRELCONTAINEDINSPATIALSTRUCTURE').map(line)) place(refs(l.RelatedElements), ref(l.RelatingStructure));
  const parts = new Map<number, number[]>();
  for (const l of ids('IFCRELAGGREGATES').map(line)) { const whole = ref(l.RelatingObject); if (whole !== undefined) { parts.set(whole, [...(parts.get(whole) ?? []), ...refs(l.RelatedObjects)]); place(refs(l.RelatedObjects), whole); } }
  const under = (z: number): Level | undefined => { let out = levels[0]; for (const l of levels) if (l.z <= z + 0.3) out = l; return out; };
  const levelFor = (id: number, z: number): Level | undefined => levels.find((l) => l.id === levelOf.get(id)) ?? under(z);

  const props = new Map<number, Map<string, unknown>>();
  for (const l of ids('IFCRELDEFINESBYPROPERTIES').map(line)) {
    const set = ref(l.RelatingPropertyDefinition);
    if (set === undefined) continue;
    const values = refs(line(set).HasProperties).map(line).filter((p) => p.NominalValue).map((p) => [text(p.Name), (p.NominalValue as { value?: unknown }).value] as const);
    for (const e of refs(l.RelatedObjects)) { const had = props.get(e) ?? new Map<string, unknown>(); for (const [k, v] of values) had.set(k, v); props.set(e, had); }
  }
  const truth = (v: unknown): boolean | undefined => (v === true || v === 'T' || v === 1 ? true : v === false || v === 'F' || v === 0 ? false : undefined);

  const typeOf = new Map<number, number>();
  for (const l of ids('IFCRELDEFINESBYTYPE').map(line)) { const t = ref(l.RelatingType); if (t !== undefined) for (const e of refs(l.RelatedObjects)) typeOf.set(e, t); }
  const materialOf = new Map<number, number>();
  for (const l of ids('IFCRELASSOCIATESMATERIAL').map(line)) { const x = ref(l.RelatingMaterial); if (x !== undefined) for (const e of refs(l.RelatedObjects)) materialOf.set(e, x); }
  const stated = new Map<number, { lambda?: number; density?: number }>();
  for (const l of ids('IFCMATERIALPROPERTIES').map(line)) {
    const mat = ref(l.Material);
    if (mat === undefined) continue;
    for (const p of refs(l.Properties).map(line)) {
      const v = number(p.NominalValue), had = stated.get(mat) ?? {};
      if (v !== undefined && text(p.Name) === 'MassDensity') stated.set(mat, { ...had, density: v });
      if (v !== undefined && text(p.Name) === 'ThermalConductivity') stated.set(mat, { ...had, lambda: v });
    }
  }

  const constructions = new Map<string, Construction>();
  const construction = (el: number, kind: Construction['kind'], thickness: number, fallback: string): string => {
    let id = materialOf.get(el) ?? materialOf.get(typeOf.get(el) ?? -1), l = id === undefined ? undefined : line(id);
    if (l && ref(l.ForLayerSet) !== undefined) l = line(id = ref(l.ForLayerSet)!);
    const layers = l && Array.isArray(l.MaterialLayers) ? refs(l.MaterialLayers).map(line).map((k) => {
      const mat = ref(k.Material), s = mat === undefined ? {} : stated.get(mat) ?? {};
      return { name: (mat === undefined ? '' : text(line(mat).Name)) || text(k.Name) || fallback, thickness: r4((number(k.LayerThickness) ?? 0) * scale), lambda: s.lambda ?? 0, density: s.density ?? 0 };
    }) : [];
    const sum = layers.reduce((s, k) => s + k.thickness, 0), fits = layers.length > 0 && Math.abs(sum - thickness) < 0.002;
    const own = fits ? layers : [{ name: (l && text(l.Name)) || fallback, thickness: r4(thickness), lambda: 0, density: 0 }];
    const type = typeOf.get(el), name = (fits && (text(l!.LayerSetName) || (type !== undefined && text(line(type).Name)))) || (type !== undefined && text(line(type).Name)) || own[0]!.name;
    const key = `${kind}|${name}|${JSON.stringify(own)}`;
    if (!constructions.has(key)) constructions.set(key, { id: `ifc-c${constructions.size + 1}`, name, kind, layers: own, rsi: kind === 'wall' ? 0.13 : 0.1, rse: 0.04 });
    return constructions.get(key)!.id;
  };

  const unread: ReadArchitecture['unread'] = [], claimed: string[] = [];
  const skip = (id: number, type: string, reason: UnreadReason) => unread.push({ type, name: text(line(id).Name), reason });

  const voids = new Map<number, number[]>(), fills = new Map<number, number>();
  for (const l of ids('IFCRELVOIDSELEMENT').map(line)) { const e = ref(l.RelatingBuildingElement), o = ref(l.RelatedOpeningElement); if (e !== undefined && o !== undefined) voids.set(e, [...(voids.get(e) ?? []), o]); }
  for (const l of ids('IFCRELFILLSELEMENT').map(line)) { const o = ref(l.RelatingOpeningElement), e = ref(l.RelatedBuildingElement); if (e !== undefined && o !== undefined) fills.set(o, e); }

  const openingTypes = new Map<string, OpeningType>();
  const openingType = (fill: number | undefined, kind: 'door' | 'window', width: number, height: number, sill: number): string => {
    const t = fill === undefined ? undefined : typeOf.get(fill), l = t === undefined ? undefined : line(t);
    const how = `${text(l?.OperationType)}${text(l?.PartitioningType)}${fill === undefined ? '' : text(line(fill).OperationType) + text(line(fill).PartitioningType)}`;
    const name = (l && text(l.Name)) || (fill !== undefined && text(line(fill).ObjectType)) || `${kind === 'door' ? 'P' : 'V'}${Math.round(width * 100)}x${Math.round(height * 100)}`;
    const key = `${kind}|${name}|${r4(width)}|${r4(height)}`;
    if (!openingTypes.has(key)) openingTypes.set(key, { id: `ifc-o${openingTypes.size + 1}`, name, kind, width: r4(width), height: r4(height), sill: r4(Math.max(0, sill)), leaves: /DOUBLE/.test(how) ? 2 : 1, operation: /SLIDING/.test(how) ? 'sliding' : /FIXED/.test(how) ? 'fixed' : 'swing' });
    return openingTypes.get(key)!.id;
  };

  const found: Array<{ wall: ArchWall; thickness: number; exact: boolean; openings: number[] }> = [];
  for (const id of ids('IFCWALL', 'IFCWALLSTANDARDCASE')) {
    const l = line(id), p = props.get(id);
    if (truth(p?.get('LoadBearing')) === true) { skip(id, 'IfcWall', 'bearing'); continue; }
    claimed.push(text(line(id).GlobalId));
    const tri = [...shape(id), ...(parts.get(id) ?? []).flatMap(shape)];
    if (!tri.length) { skip(id, 'IfcWall', 'noShape'); continue; }
    const pts = tri.flat(), frame = placementX(line, ref(l.ObjectPlacement));
    const u = bestAxis(pts, frame), n: P2 = { x: -u.y, y: u.x };
    const s = pts.map((q) => q[0] * u.x + q[1] * u.y), k = pts.map((q) => q[0] * n.x + q[1] * n.y), z = pts.map((q) => q[2]);
    const sloping = tri.filter((q) => { const c = cross(sub(q[1], q[0]), sub(q[2], q[0])); return length(c) > 1e-6 && unit(c)[2] > 0.02 && unit(c)[2] < 0.9999; }).flat().map((q) => q[2]);
    const [s0, s1, k0, k1, z0, z1] = [Math.min(...s), Math.max(...s), Math.min(...k), Math.max(...k), Math.min(...z), Math.min(Math.max(...z), ...sloping)];
    const thickness = k1 - k0, holes = (voids.get(id) ?? []);
    if (thickness > 1.5 || s1 - s0 < 0.02 || !isStraight(tri, n, k0, k1)) { skip(id, 'IfcWall', 'shape'); continue; }
    const level = levelFor(id, z0);
    if (!level) { skip(id, 'IfcWall', 'level'); continue; }
    const mid = (k0 + k1) / 2, at = (v: number): P2 => ({ x: r4(u.x * v + n.x * mid), y: r4(u.y * v + n.y * mid) });
    const axis = axisEnds(line, l, scale, frame);
    const ends = axis && [axis[0], axis[1]].map((q) => q.x * u.x + q.y * u.y).sort((a, b) => a - b);
    const exact = !!ends && ends[0]! >= s0 - thickness && ends[1]! <= s1 + thickness;
    const top = levels.find((x) => Math.abs(x.z - z1) < 0.02 && x.z > level.z + 0.02);
    const wall: ArchWall = {
      id: '', name: text(l.Name), levelId: level.id, z: level.z, a: at(exact ? ends![0]! : s0), b: at(exact ? ends![1]! : s1), height: r4(z1 - z0), constructionId: construction(id, 'wall', thickness, text(l.ObjectType) || text(l.Name)),
      ...(Math.abs(z0 - level.z) > 0.001 ? { baseOffset: r4(z0 - level.z) } : {}), ...(top ? { topLevelId: top.id } : {}), ...(truth(p?.get('IsExternal')) ? { exterior: true } : sloping.length ? { toRoof: true } : {}), ifcGuid: text(l.GlobalId),
    };
    found.push({ wall, thickness, exact, openings: holes });
  }
  const loose = found.filter((f) => !f.exact);
  for (const f of loose) closeCorners(f, found);
  for (const f of found) {
    const w = f.wall, { u } = directionOf(w), z0 = w.z + (w.baseOffset ?? 0), openings: ArchOpening[] = [];
    for (const o of f.openings) {
      const pts = shape(o).flat(), fill = fills.get(o), fl = fill === undefined ? undefined : line(fill), kindOf = fill === undefined ? undefined : api.GetLineType(m, fill);
      if (!pts.length) { skip(o, 'IfcOpeningElement', 'noShape'); continue; }
      const s = pts.map((q) => (q[0] - w.a.x) * u.x + (q[1] - w.a.y) * u.y), z = pts.map((q) => q[2]);
      const s0 = Math.min(...s), s1 = Math.max(...s), low = Math.max(Math.min(...z), z0), high = Math.min(Math.max(...z), z0 + w.height), L = directionOf(w).length;
      if (s1 - s0 < 0.05 || high - low < 0.05 || s0 < -1e-3 || s1 > L + 1e-3) { skip(o, 'IfcOpeningElement', 'opening'); continue; }
      const sill = low - z0, kind = kindOf === T.IFCWINDOW ? 'window' : kindOf === T.IFCDOOR || sill < 0.05 ? 'door' : 'window';
      const typeId = openingType(fill, kind, s1 - s0, high - low, sill), type = [...openingTypes.values()].find((t) => t.id === typeId)!;
      openings.push({ id: '', typeId, at: r4((s0 + s1) / 2), ...(Math.abs(type.sill - sill) > 0.002 ? { sill: r4(sill) } : {}), ...(fl && text(fl.Name) ? { mark: text(fl.Name) } : {}) });
    }
    if (openings.length) w.openings = openings;
  }

  const rooms: Room[] = [];
  for (const id of ids('IFCSPACE')) {
    const l = line(id), foot = footprint(shape(id));
    if (!foot) { skip(id, 'IfcSpace', 'noShape'); continue; }
    const level = levelFor(id, foot.z0);
    if (!level) { skip(id, 'IfcSpace', 'level'); continue; }
    const p = props.get(id), finishes = { floor: p?.get('FloorCovering'), walls: p?.get('WallCovering'), ceiling: p?.get('CeilingCovering') };
    const named = Object.fromEntries(Object.entries(finishes).filter((x): x is [string, string] => typeof x[1] === 'string'));
    const use = p?.get('OccupancyType');
    rooms.push({ id: '', name: text(l.LongName) || text(l.Name), ...(text(l.Name) && text(l.LongName) ? { number: text(l.Name) } : {}), levelId: level.id, z: level.z, outline: foot.outline, ...(foot.holes.length ? { holes: foot.holes } : {}), height: r4(foot.z1 - foot.z0), seed: innerPoint(foot.polygon), ...(typeof use === 'string' ? { use } : {}), ...(Object.keys(named).length ? { finishes: named } : {}), ifcGuid: text(l.GlobalId) });
  }

  const floors: ArchFloor[] = [];
  for (const id of ids('IFCCOVERING')) {
    const l = line(id), kind = text(l.PredefinedType);
    if (kind !== 'FLOORING' && kind !== 'CEILING') continue;
    const foot = footprint(shape(id)), level = foot && levelFor(id, foot.z0);
    if (!foot || !level) { skip(id, 'IfcCovering', foot ? 'level' : 'noShape'); continue; }
    const role = kind === 'CEILING' ? 'ceiling' as const : 'floor' as const;
    floors.push({ id: '', name: text(l.Name), role, levelId: level.id, z: level.z, outline: foot.outline, ...(foot.holes.length ? { holes: foot.holes } : {}), constructionId: construction(id, 'floor', foot.z1 - foot.z0, text(l.ObjectType) || text(l.Name)), offset: r4((role === 'floor' ? foot.z1 : foot.z0) - level.z), ifcGuid: text(l.GlobalId) });
  }

  const roofs: ArchRoof[] = [];
  for (const id of ids('IFCROOF')) {
    const l = line(id), pieces = parts.get(id) ?? [];
    claimed.push(...[id, ...pieces].map((x) => text(line(x).GlobalId)));
    const got = roofOf((pieces.length ? pieces : [id]).map(shape).filter((t) => t.length));
    if (!got) { skip(id, 'IfcRoof', 'shape'); continue; }
    const level = levelFor(id, got.z);
    if (!level) { skip(id, 'IfcRoof', 'level'); continue; }
    roofs.push({ id: '', name: text(l.Name), levelId: level.id, z: level.z, outline: got.outline, slopes: got.slopes, offset: r4(got.z - level.z), constructionId: construction(pieces[0] ?? id, 'roof', got.thickness, text(l.ObjectType) || text(l.Name)), ifcGuid: text(l.GlobalId) });
  }
  const curves = (id: number, kind: 'Axis' | 'FootPrint'): P2[][] => {
    const l = line(id), shapeOf = ref(l.Representation);
    if (shapeOf === undefined) return [];
    const f = placementX(line, ref(l.ObjectPlacement));
    if (!f) return [];
    const world = (p: P2): P2 => ({ x: r4((f.o.x + f.x.x * p.x - f.x.y * p.y) * scale), y: r4((f.o.y + f.x.y * p.x + f.x.x * p.y) * scale) });
    return refs(line(shapeOf).Representations).map(line).filter((r) => text(r.RepresentationIdentifier) === kind).flatMap((r) => refs(r.Items).map(line)).map((c) => refs(c.Points).map((q) => { const v = (line(q).Coordinates as Array<{ value?: unknown }> | undefined ?? []).map(number); return world({ x: v[0] ?? 0, y: v[1] ?? 0 }); })).filter((c) => c.length > 1);
  };
  const separators = ids('IFCVIRTUALELEMENT').flatMap((id) => curves(id, 'Axis').flatMap(([a, b]) => { const levelId = levelOf.get(id); return a && b && levelId ? [{ levelId, a, b }] : []; }));
  const drawn: ReadArchitecture['drawn'] = { slabs: [], stairs: [] };
  for (const id of ids('IFCSLAB')) {
    const guid = text(line(id).GlobalId), rings = claimed.includes(guid) ? [] : curves(id, 'FootPrint').map((r) => r.slice(0, -1));
    if (!rings.length) continue;
    const z = shape(id).flat().map((p) => p[2]), top = Math.max(...z), level = levels.find((l) => Math.abs(l.z - top) < 2e-3);
    if (!level) continue;
    drawn.slabs.push({ name: text(line(id).Name), levelId: level.id, z: level.z, thickness: r4(top - Math.min(...z)), points: rings[0]!, holes: rings.slice(1) }); claimed.push(guid);
  }
  for (const id of ids('IFCSTAIRFLIGHT')) {
    const path = curves(id, 'Axis')[0], p = props.get(id), width = number(p?.get('Width')), waist = number(p?.get('WaistThickness')), level = path && levelFor(id, Math.min(...shape(id).flat().map((q) => q[2])));
    if (!path || !width || !waist || !level) continue;
    drawn.stairs.push({ name: text(line(id).Name), levelId: level.id, path, width: r4(width * scale), waist: r4(waist * scale) }); claimed.push(text(line(id).GlobalId));
  }
  return { levels, walls: found.map((f) => f.wall), rooms, floors, roofs, constructions: [...constructions.values()], openingTypes: [...openingTypes.values()], separators, drawn, claimed, unread };
}

const SI: Record<string, number> = { KILO: 1e3, HECTO: 1e2, DECA: 10, DECI: 0.1, CENTI: 0.01, MILLI: 1e-3, MICRO: 1e-6 };
function lengthScale(si: Line[], converted: Line[], line: (id: number) => Line, assignment: Line | undefined): number {
  const assigned = refs(assignment?.Units).map(line);
  const list = assigned.length ? assigned : [...si, ...converted];
  const metre = (l: Line) => SI[text(l.Prefix)] ?? 1;
  const unitLine = list.find((l) => text(l.UnitType) === 'LENGTHUNIT');
  if (!unitLine) return 1;
  const factor = ref(unitLine.ConversionFactor);
  if (factor === undefined) return metre(unitLine);
  const f = line(factor), base = ref(f.UnitComponent);
  return (number(f.ValueComponent) ?? 1) * (base === undefined ? 1 : metre(line(base)));
}

type Frame = { o: P2; x: P2 };
function placementX(line: (id: number) => Line, id: number | undefined): Frame | null {
  const chain: Line[] = [];
  for (let at = id, guard = 0; at !== undefined && guard < 64; guard++) { const l = line(at), rel = ref(l.RelativePlacement); if (rel !== undefined) chain.push(line(rel)); at = ref(l.PlacementRelTo); }
  if (!chain.length) return null;
  const vec = (v: unknown, k: 'Coordinates' | 'DirectionRatios'): Vec3 | null => { const at = ref(v), raw = at === undefined ? null : line(at)[k]; return Array.isArray(raw) ? [0, 1, 2].map((i) => number(raw[i]) ?? 0) as Vec3 : null; };
  let o: Vec3 = [0, 0, 0], x: Vec3 = [1, 0, 0];
  for (const a of chain) {
    const loc = vec(a.Location, 'Coordinates') ?? [0, 0, 0], az = unit(vec(a.Axis, 'DirectionRatios') ?? [0, 0, 1]), rx = vec(a.RefDirection, 'DirectionRatios') ?? [1, 0, 0];
    const d = dot(rx, az), ax = unit([rx[0] - d * az[0], rx[1] - d * az[1], rx[2] - d * az[2]]), ay = cross(az, ax);
    const turn = (p: Vec3): Vec3 => [0, 1, 2].map((i) => ax[i]! * p[0] + ay[i]! * p[1] + az[i]! * p[2]) as Vec3;
    x = turn(x);
    const t = turn(o);
    o = [loc[0] + t[0], loc[1] + t[1], loc[2] + t[2]];
  }
  const L = Math.hypot(x[0], x[1]);
  return L > 0.99 ? { o: { x: o[0], y: o[1] }, x: { x: x[0] / L, y: x[1] / L } } : null;
}

function axisEnds(line: (id: number) => Line, el: Line, scale: number, frame: Frame | null): [P2, P2] | null {
  const shape = ref(el.Representation);
  if (shape === undefined || !frame) return null;
  const rep = refs(line(shape).Representations).map(line).find((r) => text(r.RepresentationIdentifier) === 'Axis');
  const item = rep && refs(rep.Items).map(line)[0];
  if (!item || !Array.isArray(item.Points)) return null;
  const pts = refs(item.Points).map(line).map((p) => p.Coordinates).filter(Array.isArray) as unknown[][];
  if (pts.length < 2) return null;
  const at = (c: unknown[]): P2 => { const px = number(c[0]) ?? 0, py = number(c[1]) ?? 0; return { x: (frame.o.x + frame.x.x * px - frame.x.y * py) * scale, y: (frame.o.y + frame.x.y * px + frame.x.x * py) * scale }; };
  return [at(pts[0]!), at(pts[pts.length - 1]!)];
}

const spread = (pts: readonly Vec3[], d: P2) => { let lo = Infinity, hi = -Infinity; for (const p of pts) { const v = p[0] * d.x + p[1] * d.y; if (v < lo) lo = v; if (v > hi) hi = v; } return hi - lo; };

/** The wall's own direction: its placement's axis, or the side of the tightest box around it. */
function bestAxis(pts: readonly Vec3[], frame: Frame | null): P2 {
  const tries: P2[] = frame ? [frame.x] : [];
  for (let i = 0; i + 2 < pts.length; i += 3) for (const [p, q] of [[pts[i]!, pts[i + 1]!], [pts[i + 1]!, pts[i + 2]!]] as const) { const L = Math.hypot(q[0] - p[0], q[1] - p[1]); if (L > 0.05 && tries.length < 400) tries.push({ x: (q[0] - p[0]) / L, y: (q[1] - p[1]) / L }); }
  let best: { d: P2; k: number } = { d: { x: 1, y: 0 }, k: Infinity };
  for (const d of tries) { const n = { x: -d.y, y: d.x }, along = spread(pts, d), across = spread(pts, n), k = along * across; if (k < best.k - 1e-6) best = { d: along >= across ? d : n, k }; }
  return best.d.x < -1e-9 || (Math.abs(best.d.x) <= 1e-9 && best.d.y < 0) ? { x: -best.d.x, y: -best.d.y } : best.d;
}

/** Whether the solid's long faces lie on its two sides: a curved or stepped wall is not straight. */
function isStraight(tri: readonly Triangle[], n: P2, k0: number, k1: number): boolean {
  let side = 0, other = 0;
  for (const t of tri) {
    const c = cross(sub(t[1], t[0]), sub(t[2], t[0])), area = length(c) / 2;
    if (area < 1e-9) continue;
    const q = unit(c);
    if (Math.abs(q[0] * n.x + q[1] * n.y) < 0.7) continue;
    const k = t.map((p) => p[0] * n.x + p[1] * n.y);
    if (k.every((v) => Math.min(Math.abs(v - k0), Math.abs(v - k1)) < 0.005)) side += area; else other += area;
  }
  return side > 0 && other < 0.05 * side;
}

/** A wall read from its solid alone reaches the far corner: its end goes back to where the centre lines meet. */
function closeCorners(f: { wall: ArchWall; thickness: number }, all: ReadonlyArray<{ wall: ArchWall; thickness: number }>): void {
  const w = f.wall, { u } = directionOf(w);
  for (const end of ['a', 'b'] as const) for (const o of all) {
    if (o.wall === w || o.wall.levelId !== w.levelId) continue;
    const v = directionOf(o.wall), k = u.x * v.u.y - u.y * v.u.x;
    if (Math.abs(k) < 0.17) continue;
    const d = { x: o.wall.a.x - w[end].x, y: o.wall.a.y - w[end].y }, t = (d.x * v.u.y - d.y * v.u.x) / k, x = { x: w[end].x + u.x * t, y: w[end].y + u.y * t };
    const s = (x.x - o.wall.a.x) * v.u.x + (x.y - o.wall.a.y) * v.u.y;
    if (Math.abs(t) <= o.thickness / 2 / Math.abs(k) + f.thickness && s > -o.thickness - f.thickness && s < v.length + o.thickness + f.thickness) { w[end] = { x: r4(x.x), y: r4(x.y) }; break; }
  }
}

const signed = (r: readonly XY[]) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]!; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
const grid = (p: Vec3): XY => [Math.round(p[0] * 1e5) / 1e5, Math.round(p[1] * 1e5) / 1e5];

function outlineOf(tri: readonly Triangle[]): PlanPolygon | null {
  const flat = tri.map((t): XY[] => t.map(grid)).filter((t) => Math.abs(signed(t)) > 1e-8).map((t): PlanPolygon => ({ outer: signed(t) > 0 ? t : [...t].reverse(), holes: [] }));
  const u = flat.length ? planUnion(flat) : [];
  const best = u.sort((a, b) => polygonArea(b) - polygonArea(a))[0];
  return best ? { outer: straightened(best.outer), holes: best.holes.filter((h) => Math.abs(signed(h)) > 1e-4).map(straightened) } : null;
}
function straightened(r: readonly XY[]): XY[] {
  const out = r.filter((p, i) => { const a = r[(i + r.length - 1) % r.length]!, b = r[(i + 1) % r.length]!; return Math.abs((p[0] - a[0]) * (b[1] - a[1]) - (p[1] - a[1]) * (b[0] - a[0])) > 1e-5 * Math.max(0.1, Math.hypot(b[0] - a[0], b[1] - a[1])); });
  return out.length >= 3 ? out : [...r];
}

interface Footprint { polygon: PlanPolygon; outline: P2[]; holes: P2[][]; z0: number; z1: number }
function footprint(tri: readonly Triangle[]): Footprint | null {
  if (!tri.length) return null;
  const z = tri.flat().map((p) => p[2]), z0 = Math.min(...z), z1 = Math.max(...z);
  const polygon = outlineOf(tri.filter((t) => t.every((p) => p[2] - z0 < 0.002)));
  const pts = (r: readonly XY[]): P2[] => r.map(([x, y]) => ({ x: r4(x), y: r4(y) }));
  return polygon && polygonArea(polygon) > 0.01 ? { polygon, outline: pts(polygon.outer), holes: polygon.holes.map(pts), z0, z1 } : null;
}

/** A roof's outline and the slope rising from each side, when its planes are those of a roof the building can draw. */
function roofOf(pieces: readonly Triangle[][]): { outline: P2[]; slopes: number[]; z: number; thickness: number } | null {
  const all = pieces.flat(), down = all.filter((t) => unit(cross(sub(t[1], t[0]), sub(t[2], t[0])))[2] < -0.1);
  const plan = outlineOf(down);
  if (!plan || plan.holes.length) return null;
  const outline = plan.outer.map(([x, y]) => ({ x: r4(x), y: r4(y) })), z = Math.min(...down.flat().map((p) => p[2]));
  const slopes = outline.map(() => 0);
  let thickness = 0;
  for (const piece of pieces) {
    const face = piece.find((t) => { const c = cross(sub(t[1], t[0]), sub(t[2], t[0])); return length(c) > 1e-6 && unit(c)[2] < -0.1; });
    if (!face) return null;
    const n = unit(cross(sub(face[1], face[0]), sub(face[2], face[0]))), up = unit([-n[0], -n[1], -n[2]]), angle = (Math.acos(Math.min(1, up[2])) * 180) / Math.PI;
    const tops = piece.flat().map((p) => dot(sub(p, face[0]), up));
    thickness = Math.max(thickness, ...tops);
    if (angle < 0.05) continue;
    const rises = unit([-up[0], -up[1], 0]), zs = piece.flat().filter((p) => Math.abs(dot(sub(p, face[0]), up)) < 1e-3);
    const low = zs.filter((p) => Math.abs(p[2] - z) < 0.003);
    const side = outline.findIndex((a, i) => {
      const { u, n: across } = directionOf({ a, b: outline[(i + 1) % outline.length]! });
      return Math.abs(across.x * rises[0] + across.y * rises[1] - 1) < 1e-3 && low.some((p) => Math.abs((p[0] - a.x) * across.x + (p[1] - a.y) * across.y) < 0.01) && Math.abs(u.x * rises[0] + u.y * rises[1]) < 0.05;
    });
    if (side < 0) return null;
    slopes[side] = Math.round(angle * 100) / 100;
  }
  return roofProblem(outline, slopes) ? null : { outline, slopes, z, thickness };
}

