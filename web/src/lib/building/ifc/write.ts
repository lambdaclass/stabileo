import type { ArchitectureData, Construction, OpeningType } from '../../engine/architecture/architecture';
import { constructionProps } from '../../engine/architecture/architecture';
import { guid, real, str } from '../../ifc/ifc-writer';
import { roomMeasure, type Building, type BuildingElement } from '../building';
import { cross, dot, ringNormal, solidVolume, sub, unit, type Solid, type Vec3 } from '../solids';
import { editProducts, type ProductEdit } from './structure-step';
import { directionOf, type OpeningBox, type WallLine } from '../wall-bodies';

export const ifcIdOf = (e: { uid: string; wall?: { ifcGuid?: string }; room?: { ifcGuid?: string }; floor?: { ifcGuid?: string }; roof?: { ifcGuid?: string } }): string =>
  e.wall?.ifcGuid ?? e.room?.ifcGuid ?? e.floor?.ifcGuid ?? e.roof?.ifcGuid ?? guid(`b:${e.uid}`);

type Value = { count: number } | { real: number } | { length: number } | { area: number } | { volume: number } | { bool: boolean } | { label: string } | { transmittance: number };

/**
 * The architecture added to a written IFC of the structure, in the same building and storeys:
 * walls with their layers, openings with their doors and windows, rooms, coverings and roofs.
 * The structure's own products take the identity the project keeps for them, so the same column
 * has the same GlobalId in every export whatever was edited in between.
 */
export function withArchitecture(step: string, b: Building, a: ArchitectureData, spansOf: (elementId: number) => string | undefined = () => undefined): string {
  const context = /^(#\d+)=IFCGEOMETRICREPRESENTATIONSUBCONTEXT\('Body'/m.exec(step)?.[1];
  const placement = /^#\d+=IFCBUILDING\('[^']*',\$,'(?:[^']|'')*',\$,\$,(#\d+),/m.exec(step)?.[1];
  const building = /^(#\d+)=IFCBUILDING\(/m.exec(step)?.[1];
  const storeys = [...step.matchAll(/^(#\d+)=IFCBUILDINGSTOREY\(.*,(-?[\d.E-]+)\);$/gm)].map((m) => ({ id: m[1]!, z: Number(m[2]) }));
  if (!context || !placement || !building || !storeys.length) return step;

  let next = 0;
  for (const m of step.matchAll(/^#(\d+)=/gm)) next = Math.max(next, Number(m[1]));
  const lines: string[] = [], memo = new Map<string, string>();
  const put = (e: string) => { lines.push(`#${++next}=${e};`); return `#${next}`; };
  const once = (e: string) => { let id = memo.get(e); if (!id) { id = put(e); memo.set(e, id); } return id; };
  const point = (p: Vec3) => put(`IFCCARTESIANPOINT((${p.map(real).join(',')}))`);
  const dir = (d: Vec3) => once(`IFCDIRECTION((${d.map(real).join(',')}))`);
  const axes = (o: Vec3, z: Vec3, x: Vec3) => put(`IFCAXIS2PLACEMENT3D(${point(o)},${dir(z)},${dir(x)})`);
  const Z: Vec3 = [0, 0, 1], X: Vec3 = [1, 0, 0];
  const place = (o: Vec3, x: Vec3 = X, to = placement) => put(`IFCLOCALPLACEMENT(${to},${axes(o, Z, x)})`);

  const extrusion = (s: Solid, o: Vec3, x: Vec3): string => {
    const y = cross(Z, x), local = (v: Vec3): Vec3 => [dot(v, x), dot(v, y), v[2]];
    let n = unit(ringNormal(s.base));
    if (dot(n, s.extrude) < 0) n = [-n[0], -n[1], -n[2]];
    const px = unit(sub(s.base[1]!, s.base[0]!)), py = cross(n, px), depth = Math.hypot(...s.extrude), e = unit(s.extrude);
    const ring = (r: readonly Vec3[]) => { const q = r.map((p) => { const d = sub(p, s.base[0]!); return put(`IFCCARTESIANPOINT((${real(dot(d, px))},${real(dot(d, py))}))`); }); return put(`IFCPOLYLINE((${[...q, q[0]].join(',')}))`); };
    const profile = s.holes.length ? put(`IFCARBITRARYPROFILEDEFWITHVOIDS(.AREA.,$,${ring(s.base)},(${s.holes.map(ring).join(',')}))`) : put(`IFCARBITRARYCLOSEDPROFILEDEF(.AREA.,$,${ring(s.base)})`);
    return put(`IFCEXTRUDEDAREASOLID(${profile},${axes(local(sub(s.base[0]!, o)), local(n), local(px))},${dir([dot(e, px), dot(e, py), dot(e, n)])},${real(depth)})`);
  };
  const model = /^(#\d+)=IFCGEOMETRICREPRESENTATIONCONTEXT\(\$,'Model'/m.exec(step)?.[1];
  const axisOf = (length: number): string => {
    const graph = once(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('Axis','Model',*,*,*,*,${model},$,.GRAPH_VIEW.,$)`);
    return put(`IFCSHAPEREPRESENTATION(${graph},'Axis','Curve2D',(${put(`IFCPOLYLINE((${once('IFCCARTESIANPOINT((0.,0.))')},${put(`IFCCARTESIANPOINT((${real(length)},0.))`)}))`)}))`);
  };
  /** What an element was drawn by, in plan: the axis of a stair or the footprint of a slab, as IFC keeps them beside the body. */
  const drawnBy = (kind: 'Axis' | 'FootPrint', rings: ReadonlyArray<ReadonlyArray<{ x: number; y: number }>>): string => {
    const view = once(`IFCGEOMETRICREPRESENTATIONSUBCONTEXT('${kind}','Model',*,*,*,*,${model},$,${kind === 'Axis' ? '.GRAPH_VIEW.' : '.PLAN_VIEW.'},$)`);
    return put(`IFCSHAPEREPRESENTATION(${view},'${kind}','Curve2D',(${rings.map((r) => put(`IFCPOLYLINE((${(kind === 'Axis' ? r : [...r, r[0]!]).map((p) => put(`IFCCARTESIANPOINT((${real(p.x)},${real(p.y)}))`)).join(',')}))`)).join(',')}))`);
  };
  const body = (solids: readonly Solid[], o: Vec3, x: Vec3 = X, axis?: number, drawn: readonly string[] = []): string => {
    const items = solids.filter((s) => solidVolume(s) > 1e-9).map((s) => extrusion(s, o, x));
    const shapes = [...drawn, ...(axis && model ? [axisOf(axis)] : []), ...(items.length ? [put(`IFCSHAPEREPRESENTATION(${context},'Body','SweptSolid',(${items.join(',')}))`)] : [])];
    return shapes.length ? put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${shapes.join(',')}))`) : '$';
  };

  const faces = (s: Solid): Vec3[][] => {
    const top = s.base.map((p): Vec3 => [p[0] + s.extrude[0], p[1] + s.extrude[1], p[2] + s.extrude[2]]), out = dot(ringNormal(s.base), s.extrude) < 0;
    const all = [out ? [...s.base] : [...s.base].reverse(), out ? [...top].reverse() : top, ...s.base.map((p, i) => { const j = (i + 1) % s.base.length, f: Vec3[] = [p, s.base[j]!, top[j]!, top[i]!]; return out ? f.reverse() : f; })];
    return all;
  };
  /** A body by its faces, which is how the readers that rebuild a stair look for its flights. */
  const faceted = (solids: readonly Solid[], drawn: readonly string[] = []): string => {
    const items = solids.filter((s) => solidVolume(s) > 1e-9).map((s) => put(`IFCFACETEDBREP(${put(`IFCCLOSEDSHELL((${faces(s).map((f) => put(`IFCFACE((${put(`IFCFACEOUTERBOUND(${put(`IFCPOLYLOOP((${f.map(point).join(',')}))`)},.T.)`)}))`)).join(',')}))`)})`));
    return items.length ? put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${[...drawn, ''].join(',')}${put(`IFCSHAPEREPRESENTATION(${context},'Body','Brep',(${items.join(',')}))`)}))`) : '$';
  };

  const unitOf = (): string => {
    const w = once('IFCSIUNIT(*,.POWERUNIT.,$,.WATT.)'), m = once('IFCSIUNIT(*,.LENGTHUNIT.,$,.METRE.)'), k = once('IFCSIUNIT(*,.THERMODYNAMICTEMPERATUREUNIT.,$,.KELVIN.)');
    return once(`IFCDERIVEDUNIT((${once(`IFCDERIVEDUNITELEMENT(${w},1)`)},${once(`IFCDERIVEDUNITELEMENT(${m},-2)`)},${once(`IFCDERIVEDUNITELEMENT(${k},-1)`)}),.THERMALTRANSMITTANCEUNIT.,$)`);
  };
  const typed = (v: Value): string =>
    'count' in v ? `IFCCOUNTMEASURE(${v.count}),$` : 'bool' in v ? `IFCBOOLEAN(${v.bool ? '.T.' : '.F.'}),$` : 'label' in v ? `IFCLABEL(${str(v.label)}),$` : 'transmittance' in v ? `IFCTHERMALTRANSMITTANCEMEASURE(${real(v.transmittance)}),${unitOf()}`
      : 'length' in v ? `IFCPOSITIVELENGTHMEASURE(${real(v.length)}),$` : 'area' in v ? `IFCAREAMEASURE(${real(v.area)}),$` : 'volume' in v ? `IFCVOLUMEMEASURE(${real(v.volume)}),$` : `IFCREAL(${real(v.real)}),$`;
  const defines = (el: string, key: string, set: string) => put(`IFCRELDEFINESBYPROPERTIES(${str(guid(`rp:${key}`))},$,$,$,(${el}),${set})`);
  const pset = (el: string, name: string, key: string, values: Record<string, Value | undefined>) => {
    const ps = Object.entries(values).filter((x): x is [string, Value] => x[1] !== undefined).map(([k, v]) => put(`IFCPROPERTYSINGLEVALUE(${str(k)},$,${typed(v)})`));
    if (ps.length) defines(el, `${name}:${key}`, put(`IFCPROPERTYSET(${str(guid(`ps:${name}:${key}`))},$,${str(name)},$,(${ps.join(',')}))`));
  };
  const quantities = (el: string, name: string, key: string, values: Record<string, ['LENGTH' | 'AREA' | 'VOLUME', number]>) => {
    const qs = Object.entries(values).map(([k, [kind, v]]) => put(`IFCQUANTITY${kind}(${str(k)},$,$,${real(v)},$)`));
    defines(el, `${name}:${key}`, put(`IFCELEMENTQUANTITY(${str(guid(`qs:${name}:${key}`))},$,${str(name)},$,$,(${qs.join(',')}))`));
  };

  const storeyOf = (levelId: string) => {
    const z = b.levels.find((l) => l.id === levelId)?.z ?? 0;
    return storeys.reduce((best, s, i) => (Math.abs(s.z - z) < Math.abs(storeys[best]!.z - z) ? i : best), 0);
  };
  const contained = storeys.map((): string[] => []), spaces = storeys.map((): string[] => []);
  const byType = new Map<string, string[]>(), byConstruction = new Map<string, string[]>();
  const group = (m: Map<string, string[]>, k: string, el: string) => m.set(k, [...(m.get(k) ?? []), el]);

  const products = new Map<string, string>();
  for (const m of step.matchAll(/^(#\d+)=IFC(?:WALL|COLUMN|BEAM|MEMBER|SLAB|FOOTING)\('([^']{22})'/gm)) products.set(m[2]!, m[1]!);
  const renamed = new Map<string, string>(), structural = new Map<string, string>();
  const edits = new Map<string, ProductEdit>(), dropped = new Set<string>(), matched = new Set<string>();
  for (const e of b.elements) {
    if (e.source !== 'structure' || !e.piece) continue;
    const ids = [...new Set(e.piece.ifcIds.map((id) => { const span = id.startsWith('m:') ? spansOf(Number(id.slice(2))) : undefined; return guid(span ? `m:${span}` : id); }))].filter((g) => products.has(g));
    ids.forEach((g, i) => { matched.add(products.get(g)!); renamed.set(g, i ? guid(`b:${e.uid}:${i}`) : ifcIdOf(e)); });
    if (!ids[0]) continue;
    const el = products.get(ids[0])!, whole = e.kind === 'slab' || ids.length > 1;
    structural.set(e.uid, el);
    edits.set(el, { name: str(e.mark), ...(whole && e.solids.length ? { placement: place([0, 0, 0]), shape: body(e.solids, [0, 0, 0], X, undefined, model && e.piece.outline ? [drawnBy('FootPrint', [e.piece.outline.points, ...e.piece.outline.holes])] : []) } : {}) });
    for (const g of ids.slice(1)) dropped.add(products.get(g)!);
    contained[storeyOf(e.levelId)]!.push(el);
    const set = ({ column: 'Column', beam: 'Beam', slab: 'Slab', brace: 'Member', wall: 'Wall', footing: 'Footing' } as Partial<Record<BuildingElement['kind'], string>>)[e.kind];
    if (set && e.volume > 0) quantities(el, `Qto_${set}BaseQuantities`, e.uid, { NetVolume: ['VOLUME', e.volume] });
  }

  // The plates of a stair have no shape of one: the structure's file carries each as a standing wall.
  const stairs = b.elements.filter((e) => e.source === 'structure' && e.piece?.flights);
  if (stairs.length) for (const m of step.matchAll(/^(#\d+)=IFC(?:WALL|SLAB)\('[^']{22}'.*'(?:wall-T|slab-L)\d+',\.[A-Z]+\.\);$/gm)) if (!matched.has(m[1]!)) dropped.add(m[1]!);
  for (const e of stairs) {
    const o: Vec3 = [0, 0, 0], where = place(o), flights = e.piece!.flights!, ramp = e.kind === 'ramp', n = flights.reduce((s, f) => s + f.risers, 0), first = flights.find((f) => f.risers > 0);
    const kind = ramp ? (flights.length === 1 ? '.STRAIGHT_RUN_RAMP.' : '.NOTDEFINED.') : flights.length === 1 ? '.STRAIGHT_RUN_STAIR.' : '.NOTDEFINED.';
    const el = put(`${ramp ? 'IFCRAMP' : 'IFCSTAIR'}(${str(ifcIdOf(e))},$,${str(e.mark)},$,$,${where},$,${str(e.uid)},${kind})`);
    const at = `${str(guid(`sf:${e.uid}`))},$,${str(e.mark)},$,$,${place(o, X, where)},${faceted(e.solids, model && e.piece!.way ? [drawnBy('Axis', [e.piece!.way.path])] : [])},$`;
    const run = put(ramp ? `IFCRAMPFLIGHT(${at},.NOTDEFINED.)` : `IFCSTAIRFLIGHT(${at},${n || '$'},${n ? n - flights.filter((f) => f.risers > 0).length : '$'},${first ? real(first.rise / first.risers) : '$'},${first ? real(first.run / first.risers) : '$'},.NOTDEFINED.)`);
    put(`IFCRELAGGREGATES(${str(guid(`ra:${e.uid}`))},$,$,$,${el},(${run}))`);
    contained[storeyOf(e.levelId)]!.push(el);
    if (e.volume > 0) quantities(run, ramp ? 'Qto_RampFlightBaseQuantities' : 'Qto_StairFlightBaseQuantities', e.uid, { NetVolume: ['VOLUME', e.volume] });
    if (first) pset(run, 'Pset_StairFlightCommon', e.uid, { NumberOfRiser: { count: n }, RiserHeight: { length: first.rise / first.risers }, TreadLength: { length: first.run / first.risers }, ...(e.piece!.way ? { WaistThickness: { length: e.piece!.way.waist } } : {}) });
    if (e.piece!.way) pset(run, 'Stabileo_Stair', e.uid, { Width: { length: e.piece!.way.width } });
    const made = e.piece!.material && new RegExp(`^(#\\d+)=IFCMATERIAL\\(${str(e.piece!.material).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`, 'm').exec(step)?.[1];
    if (made) put(`IFCRELASSOCIATESMATERIAL(${str(guid(`mt:${e.uid}`))},$,$,$,(${run}),${made})`);
  }

  const cut = (host: string, w: WallLine, box: OpeningBox, filling: BuildingElement, type: OpeningType | undefined) => {
    const { u, n } = directionOf(w), x: Vec3 = [u.x, u.y, 0], width = box.s1 - box.s0, height = box.z1 - box.z0, deep = w.thickness + 0.1;
    const o: Vec3 = [w.a.x + u.x * box.s0, w.a.y + u.y * box.s0, box.z0];
    const corner = (s: number, k: number): Vec3 => [o[0] + u.x * s + n.x * k, o[1] + u.y * s + n.y * k, o[2]];
    const hole: Solid = { base: [corner(0, -deep / 2), corner(width, -deep / 2), corner(width, deep / 2), corner(0, deep / 2)], holes: [], extrude: [0, 0, height] };
    const opening = put(`IFCOPENINGELEMENT(${str(guid(`o:${box.id}`))},$,${str(filling.mark || 'Opening')},$,$,${place(o, x)},${body([hole], o, x)},$,.OPENING.)`);
    put(`IFCRELVOIDSELEMENT(${str(guid(`v:${box.id}`))},$,$,$,${host},${opening})`);
    if (!type) return;
    const at = place(o, x), shape = body(filling.solids, o, x), tail = `${real(height)},${real(width)}`, name = str(filling.mark), id = str(ifcIdOf(filling));
    const el = type.kind === 'door'
      ? put(`IFCDOOR(${id},$,${name},$,${str(type.name)},${at},${shape},${str(filling.uid)},${tail},.DOOR.,${doorOperation(type)},$)`)
      : put(`IFCWINDOW(${id},$,${name},$,${str(type.name)},${at},${shape},${str(filling.uid)},${tail},.WINDOW.,${type.leaves === 2 ? '.DOUBLE_PANEL_VERTICAL.' : '.SINGLE_PANEL.'},$)`);
    put(`IFCRELFILLSELEMENT(${str(guid(`fi:${box.id}`))},$,$,$,${opening},${el})`);
    contained[storeyOf(filling.levelId)]!.push(el);
    group(byType, type.id, el);
    pset(el, type.kind === 'door' ? 'Pset_DoorCommon' : 'Pset_WindowCommon', filling.uid, { Reference: { label: type.name } });
  };
  const openingsOf = (e: BuildingElement, host: string) => {
    for (const box of e.openings ?? []) { const f = b.byUid.get(box.id); if (f) cut(host, e.line!, box, f, (a.openingTypes ?? []).find((t) => t.id === box.typeId)); }
  };

  for (const e of b.elements) {
    const id = str(ifcIdOf(e)), name = str(e.mark), type = str(e.typeName ?? ''), tag = str(e.uid), at = storeyOf(e.levelId);
    if (e.source === 'structure') {
      const host = e.kind === 'wall' ? structural.get(e.uid) : undefined;
      if (host) { pset(host, 'Pset_WallCommon', e.uid, { Reference: { label: e.typeName ?? '' }, LoadBearing: { bool: true } }); openingsOf(e, host); }
      continue;
    }
    if (e.kind === 'wall' && e.line && e.wall) {
      const { u, length } = directionOf(e.line), o: Vec3 = [e.line.a.x, e.line.a.y, e.line.z0], x: Vec3 = [u.x, u.y, 0], c = a.constructions.find((k) => k.id === e.wall!.constructionId), p = c && constructionProps(c);
      const el = put(`IFCWALL(${id},$,${name},$,${type},${place(o, x)},${body(e.uncut ?? e.solids, o, x, length)},${tag},${e.wall.exterior ? '.SOLIDWALL.' : '.PARTITIONING.'})`);
      contained[at]!.push(el);
      if (c) group(byConstruction, c.id, el);
      pset(el, 'Pset_WallCommon', e.uid, { Reference: { label: e.typeName ?? '' }, IsExternal: { bool: !!e.wall.exterior }, LoadBearing: { bool: false }, ...(c && p && c.layers.every((l) => l.lambda > 0) ? { ThermalTransmittance: { transmittance: p.u } } : {}) });
      quantities(el, 'Qto_WallBaseQuantities', e.uid, { Length: ['LENGTH', length], Width: ['LENGTH', e.line.thickness], Height: ['LENGTH', e.line.z1 - e.line.z0], GrossSideArea: ['AREA', e.grossArea ?? 0], NetSideArea: ['AREA', e.area ?? 0], NetVolume: ['VOLUME', e.volume] });
      openingsOf(e, el);
    } else if (e.floor) {
      const o: Vec3 = [0, 0, 0];
      const el = put(`IFCCOVERING(${id},$,${name},$,${type},${place(o)},${body(e.solids, o)},${tag},${e.kind === 'ceiling' ? '.CEILING.' : '.FLOORING.'})`);
      contained[at]!.push(el);
      group(byConstruction, e.floor.constructionId, el);
      quantities(el, 'Qto_CoveringBaseQuantities', e.uid, { NetArea: ['AREA', e.area ?? 0] });
    } else if (e.roof) {
      const o: Vec3 = [0, 0, 0], where = place(o);
      const el = put(`IFCROOF(${id},$,${name},$,${type},${where},$,${tag},${roofShape(e.roof.slopes)})`);
      const parts = e.solids.map((s, i) => put(`IFCSLAB(${str(guid(`rs:${e.uid}:${i}`))},$,${str(`${e.mark}-${i + 1}`)},$,${type},${place(o, X, where)},${body([s], o)},$,.ROOF.)`));
      put(`IFCRELAGGREGATES(${str(guid(`ra:${e.uid}`))},$,$,$,${el},(${parts.join(',')}))`);
      contained[at]!.push(el);
      for (const p of parts) group(byConstruction, e.roof.constructionId, p);
      quantities(el, 'Qto_RoofBaseQuantities', e.uid, { GrossArea: ['AREA', e.area ?? 0], ProjectedArea: ['AREA', e.solids.reduce((s, q) => s + Math.abs(ringNormal(q.base)[2]) / 2, 0)] });
    } else if (e.room) {
      const o: Vec3 = [0, 0, 0], m = roomMeasure(e);
      const el = put(`IFCSPACE(${id},$,${str(e.room.number ?? e.room.name)},$,$,${place(o)},${body(e.solids, o)},${str(e.room.name)},.ELEMENT.,.SPACE.,$)`);
      spaces[at]!.push(el);
      pset(el, 'Pset_SpaceCommon', e.uid, { Reference: { label: e.room.number ?? e.room.name }, ...(e.room.use ? { OccupancyType: { label: e.room.use } } : {}) });
      pset(el, 'Pset_SpaceCoveringRequirements', e.uid, { ...(e.room.finishes?.floor ? { FloorCovering: { label: e.room.finishes.floor } } : {}), ...(e.room.finishes?.walls ? { WallCovering: { label: e.room.finishes.walls } } : {}), ...(e.room.finishes?.ceiling ? { CeilingCovering: { label: e.room.finishes.ceiling } } : {}) });
      quantities(el, 'Qto_SpaceBaseQuantities', e.uid, { Height: ['LENGTH', e.room.height], NetPerimeter: ['LENGTH', m.perimeter], NetFloorArea: ['AREA', m.area], NetWallArea: ['AREA', m.walls], NetVolume: ['VOLUME', m.volume] });
    }
  }

  for (const s of a.separators ?? []) if (model) {
    const el = put(`IFCVIRTUALELEMENT(${str(guid(`se:${s.id}`))},$,$,$,$,${place([0, 0, b.levels.find((l) => l.id === s.levelId)?.z ?? 0])},${put(`IFCPRODUCTDEFINITIONSHAPE($,$,(${drawnBy('Axis', [[s.a, s.b]])}))`)},${str(s.id)})`);
    contained[storeyOf(s.levelId)]!.push(el);
  }

  const material = (l: Construction['layers'][number]): string => {
    const key = `${l.name}|${l.lambda}|${l.density}`, had = memo.get(key);
    if (had) return had;
    const id = put(`IFCMATERIAL(${str(l.name)},$,$)`);
    memo.set(key, id);
    const states = (set: string, prop: string, value: string) => put(`IFCMATERIALPROPERTIES(${str(set)},$,(${put(`IFCPROPERTYSINGLEVALUE(${str(prop)},$,${value},$)`)}),${id})`);
    if (l.density > 0) states('Pset_MaterialCommon', 'MassDensity', `IFCMASSDENSITYMEASURE(${real(l.density)})`);
    if (l.lambda > 0) states('Pset_MaterialThermal', 'ThermalConductivity', `IFCTHERMALCONDUCTIVITYMEASURE(${real(l.lambda)})`);
    return id;
  };
  const layerSet = (c: Construction) => once(`IFCMATERIALLAYERSET((${c.layers.filter((l) => l.thickness > 0).map((l) => put(`IFCMATERIALLAYER(${material(l)},${real(l.thickness)},$,${str(l.name)},$,$,$)`)).join(',')}),${str(c.name)},$)`);
  for (const [id, els] of byConstruction) {
    const c = a.constructions.find((k) => k.id === id);
    if (c?.layers.some((l) => l.thickness > 0)) put(`IFCRELASSOCIATESMATERIAL(${str(guid(`mt:${id}`))},$,$,$,(${els.join(',')}),${layerSet(c)})`);
    if (!c) continue;
    const t = c.kind === 'wall' ? put(`IFCWALLTYPE(${str(guid(`ty:${id}`))},$,${str(c.name)},$,$,$,$,$,$,.STANDARD.)`) : null;
    if (t) put(`IFCRELDEFINESBYTYPE(${str(guid(`rt:${id}`))},$,$,$,(${els.join(',')}),${t})`);
  }
  for (const [id, els] of byType) {
    const t = (a.openingTypes ?? []).find((k) => k.id === id)!;
    const type = t.kind === 'door'
      ? put(`IFCDOORTYPE(${str(guid(`ty:${id}`))},$,${str(t.name)},$,$,$,$,$,$,.DOOR.,${doorOperation(t)},$,$)`)
      : put(`IFCWINDOWTYPE(${str(guid(`ty:${id}`))},$,${str(t.name)},$,$,$,$,$,$,.WINDOW.,${t.leaves === 2 ? '.DOUBLE_PANEL_VERTICAL.' : '.SINGLE_PANEL.'},$,$)`);
    put(`IFCRELDEFINESBYTYPE(${str(guid(`rt:${id}`))},$,$,$,(${els.join(',')}),${type})`);
  }
  contained.forEach((els, i) => { if (els.length) put(`IFCRELCONTAINEDINSPATIALSTRUCTURE(${str(guid(`ca:${i}`))},$,$,$,(${els.join(',')}),${storeys[i]!.id})`); });
  spaces.forEach((els, i) => { if (els.length) put(`IFCRELAGGREGATES(${str(guid(`sp:${i}`))},$,$,$,${storeys[i]!.id},(${els.join(',')}))`); });

  const end = step.lastIndexOf('ENDSEC;');
  const own = editProducts(step.slice(0, end), { edits, dropped, rehoused: new Set(structural.values()) }).replace(/^(#\d+=IFC[A-Z]+\(')([^']{22})'/gm, (all, head: string, id: string) => (renamed.has(id) ? `${head}${renamed.get(id)}'` : all));
  return `${own}${lines.join('\n')}${lines.length ? '\n' : ''}${step.slice(end)}`;
}

function doorOperation(t: OpeningType): string {
  if (t.operation === 'sliding') return t.leaves === 2 ? '.DOUBLE_DOOR_SLIDING.' : '.SLIDING_TO_LEFT.';
  if (t.operation === 'fixed') return '.NOTDEFINED.';
  return t.leaves === 2 ? '.DOUBLE_DOOR_SINGLE_SWING.' : '.SINGLE_SWING_LEFT.';
}

function roofShape(slopes: readonly number[]): string {
  const n = slopes.filter((s) => s > 0).length;
  return n === 0 ? '.FLAT_ROOF.' : n === 1 ? '.SHED_ROOF.' : n === 2 ? '.GABLE_ROOF.' : n === slopes.length ? '.HIP_ROOF.' : '.FREEFORM.';
}
