import type { ArchitectureData, Room } from '../../engine/architecture/architecture';
import { insidePolygon, planDifference, planUnion, polygonArea, type PlanPolygon, type XY } from '../../engine/physical/physical-frame';
import { insideArea, type Building, type BuildingElement } from '../building';
import { asPrism } from '../solids';
import { directionOf } from '../wall-bodies';
import type { Known } from './logic';
import { NONE, type PermitCode, type Subject } from './rules';
import { between, depthFrom, extentOf, frameOf, fromSide, hit, reachOf, sideOf, type LotFrame } from './shapes';
import { COMMON, PERMANENT, type PermitData } from './types';

const is = <T extends number | string | boolean>(value: T, ...at: string[]): Known => ({ value, ...(at.length ? { at } : {}) });
const given = (v: number | string | boolean | undefined, ask: string): Known => (v === undefined ? { missing: [ask] } : { value: v });
const missing = (...list: string[]): Known => ({ missing: list });

/** An edge over the yard shallower than this is no cover, m (Código Urbanístico 6.4.4.1). */
const COVER = 0.1;
const EYE = 0.05;

interface Flat { e: BuildingElement; polygon: PlanPolygon; z0: number; z1: number }
interface Place { e: BuildingElement; room: Room; polygon: PlanPolygon; levelId: string }
type Look = { on: 'open' | 'covered' | 'court'; overhang: number; facing: number } | { on: 'unknown' };
interface Window { uid: string; light: number; air: number; look: Look; short: boolean; way: XY }

const flatsOf = (list: readonly BuildingElement[]): Flat[] => list.flatMap((e) => e.solids.flatMap((s) => { const p = asPrism(s); return p ? [{ e, ...p }] : []; }));
const points = (list: readonly PlanPolygon[]): XY[] => list.flatMap((p) => p.outer);
const least = (v: readonly number[]) => (v.length ? Math.min(...v) : NONE);

/** What the building measures against a code: its lot, storeys, rooms, dwellings, doors and stairs, each with what could not be read. */
export function subjectsOf(b: Building, a: ArchitectureData, code: PermitCode): Subject[] {
  const permit: PermitData = a.permit ?? { code: code.id }, lot = permit.lot, frame = lot ? frameOf(lot.outline, lot.front) : null, datum = lot?.datum ?? 0;
  const levels = [...b.levels].sort((p, q) => p.z - q.z), out: Subject[] = [];
  const places: Place[] = b.elements.filter((e) => e.room && e.space !== null).flatMap((e) => { const p = e.solids.map(asPrism).find((x) => !!x); return p ? [{ e, room: e.room!, polygon: p.polygon, levelId: e.levelId }] : []; });
  const overhead = flatsOf(b.elements.filter((e) => e.kind === 'slab' || e.kind === 'roof' || e.kind === 'ceiling')), slabs = overhead.filter((f) => f.e.kind === 'slab'), beams = flatsOf(b.elements.filter((e) => e.kind === 'beam'));
  const sloped = b.elements.filter((e) => e.kind === 'roof' && e.box && e.solids.some((s) => !asPrism(s)));
  const closed = (p: Place) => p.room.purpose !== 'court' && p.room.purpose !== 'open';
  const dwellingOf = (p: Place): string | null => (COMMON.has(p.room.purpose ?? '') ? null : permit.oneDwelling ? 'all' : p.room.dwelling ? `${p.levelId}/${p.room.dwelling}` : null);
  const nameOf = (p: Place) => [p.room.number, p.room.name].filter(Boolean).join(' ');

  const masses = new Map(levels.map((l) => {
    const walls = flatsOf(b.elements.filter((e) => e.levelId === l.id && (e.kind === 'wall' || e.kind === 'column')));
    return [l.id, { walls, mass: planUnion([...walls.map((f) => f.polygon), ...places.filter((p) => p.levelId === l.id && closed(p)).map((p) => p.polygon)]) }] as const;
  }));
  const occupied = levels.filter((l) => places.some((p) => p.levelId === l.id && closed(p)));
  const under = (l: { z: number }) => l.z < datum - 0.5, ground = occupied.find((l) => !under(l));

  /** The clear height of a room: from its finished floor to the lowest thing over it that is no beam. */
  const heights = (p: Place) => {
    const z = levels.find((l) => l.id === p.levelId)!.z, size = polygonArea(p.polygon);
    const floor = Math.max(z, ...b.elements.filter((e) => e.kind === 'floor' && e.levelId === p.levelId && e.box).filter((e) => flatsOf([e]).some((f) => insideArea(f.polygon, p.polygon) > size / 2)).map((e) => e.box![5]));
    const over = (f: Flat, share: number) => f.z0 > floor + 1 && insideArea(f.polygon, p.polygon) > share;
    const lids = overhead.filter((f) => over(f, size * 0.01)).map((f) => f.z0), low = least(lids), next = levels.find((l) => l.z > z + 1)?.z ?? Infinity;
    const near = lids.filter((h) => h <= Math.max(next, low) + EYE), covered = overhead.filter((f) => near.includes(f.z0)).reduce((s, f) => s + insideArea(f.polygon, p.polygon), 0);
    const pitched = sloped.some((e) => e.box![2] < (low === NONE ? Infinity : low) && e.box![5] > floor + 1 && insidePolygon(extentOf(p.polygon).centre, { outer: [[e.box![0], e.box![1]], [e.box![3], e.box![1]], [e.box![3], e.box![4]], [e.box![0], e.box![4]]], holes: [] }));
    const height: Known = pitched ? { person: 'slopedCeiling' } : low === NONE || covered < size * 0.9 ? missing('ceiling') : is(low - floor);
    const ribs = beams.filter((f) => f.z0 < (low === NONE ? Infinity : low) && over(f, 0.02)).map((f) => f.z0 - floor);
    return { height, underBeams: is(Math.min(least(ribs), low === NONE ? NONE : low - floor)), uneven: Math.max(...near, -Infinity) > low + 0.01, floor };
  };

  const looksOf = (p: Place, e: BuildingElement, side: 1 | -1): Look => {
    const w = e.line!, o = e.opening!, { u, n } = directionOf(w), d: XY = [n.x * side, n.y * side], s = (o.s0 + o.s1) / 2, from: XY = [w.a.x + u.x * s + d[0] * (w.thickness / 2 + 0.005), w.a.y + u.y * s + d[1] * (w.thickness / 2 + 0.005)];
    const at = (t: number): XY => [from[0] + d[0] * t, from[1] + d[1] * t], covers = (t: number) => overhead.some((f) => f.z0 > o.z1 - EYE && insidePolygon(at(t), f.polygon));
    const court = places.find((q) => q.levelId === p.levelId && q.room.purpose === 'court' && insidePolygon(at(0.05), q.polygon)), level = masses.get(p.levelId)!, facing = reachOf(at(0.01), d, level.mass);
    let overhang = 0;
    while (overhang < 12 && covers(overhang + 0.025)) overhang += 0.05;
    const stated = permit.looks?.[o.id];
    if (court || stated === 'court') return overhang >= COVER ? { on: 'unknown' } : { on: 'court', overhang: 0, facing };
    const urban = (): Look => ({ on: overhang >= COVER ? 'covered' : 'open', overhang: overhang >= COVER ? overhang : 0, facing: NONE });
    if (stated === 'urban') return urban();
    if (!frame) return { on: 'unknown' };
    const inwards = d[0] * frame.n.x + d[1] * frame.n.y, depth = depthFrom(frame, from), out = inwards < -1e-6 ? depth / -inwards : inwards > 1e-6 ? (frame.depth - depth) / inwards : Infinity;
    const aside = Math.min(...frame.sides.map(([p0, p1]) => hit(from, d, p0, p1) ?? Infinity));
    return out < facing && out < aside ? urban() : { on: 'unknown' };
  };

  const openings = b.elements.filter((e) => e.opening && e.line), sides = [1, -1] as const;
  const insideOf = (e: BuildingElement, side: 1 | -1): Place | undefined => {
    const w = e.line!, o = e.opening!, { u, n } = directionOf(w), s = (o.s0 + o.s1) / 2, r = (w.thickness / 2 + 0.05) * side, q: XY = [w.a.x + u.x * s + n.x * r, w.a.y + u.y * s + n.y * r];
    return places.find((p) => p.levelId === e.levelId && insidePolygon(q, p.polygon));
  };
  const windows = new Map<string, Window[]>(), doors = new Map<string, number[]>();
  for (const e of openings) {
    const o = e.opening!, type = a.openingTypes?.find((t) => t.id === o.typeId), rooms = sides.map((s) => insideOf(e, s));
    if (e.kind === 'window') sides.forEach((s, i) => {
      const p = rooms[i], other = rooms[1 - i];
      if (!p || !closed(p) || (other && closed(other))) return;
      const { u, n } = directionOf(e.line!), x = extentOf(p.polygon), light = (o.s1 - o.s0) * (o.z1 - o.z0), mid = (o.s0 + o.s1) / 2, c = (e.line!.a.x + u.x * mid - x.centre[0]) * x.along[0] + (e.line!.a.y + u.y * mid - x.centre[1]) * x.along[1];
      const across = Math.abs(u.x * x.along[0] + u.y * x.along[1]) < 0.5;
      const opens = type?.operation === 'fixed' ? 0 : type?.operation === 'sliding' ? 0.5 : 1;
      windows.set(p.e.uid, [...(windows.get(p.e.uid) ?? []), { uid: e.uid, light, air: light * opens, look: looksOf(p, e, -s as 1 | -1), short: across || Math.abs(c) > x.long / 6, way: [n.x * s, n.y * s] }]);
    });
    if (e.kind === 'door') {
      const inside = rooms.filter((p): p is Place => !!p), loss = permit.doorLoss;
      for (const p of inside) doors.set(p.e.uid, [...(doors.get(p.e.uid) ?? []), o.s1 - o.s0]);
      if (inside.some(closed)) out.push({ kind: 'door', id: e.uid, name: e.mark, levelId: e.levelId, uids: [e.uid], facts: { hole: is(o.s1 - o.s0), clearWidth: loss?.width === undefined ? missing('doorLoss') : is(o.s1 - o.s0 - loss.width), clearHeight: loss?.height === undefined ? missing('doorLoss') : is(o.z1 - o.z0 - loss.height) } });
    }
  }

  const homes = new Map<string, Place[]>();
  for (const p of places) { const k = dwellingOf(p); if (k) homes.set(k, [...(homes.get(k) ?? []), p]); }
  const klass = (p: Place): Known => { const c = code.classes[p.room.purpose ?? '']; return !p.room.purpose ? missing('purpose') : c === 'chosen' ? is(p.room.roomClass ?? '1') : c ? is(c) : { person: 'otherUse' }; };
  const unsorted = places.filter((p) => !p.room.purpose || (!COMMON.has(p.room.purpose) && !dwellingOf(p)));
  const asks = [...new Set(unsorted.map((p) => (p.room.purpose ? 'dwelling' : 'purpose')))];
  const minimal = new Map([...homes].map(([k, list]) => [k, list.filter((p) => PERMANENT.has(p.room.purpose ?? '')).reduce((s, p) => s + polygonArea(p.polygon), 0) <= 25.5 + 0.005]));

  const over = ground ? occupied.filter((l) => l.z > ground.z + 1).length : 0;
  out.unshift({
    kind: 'project', id: 'project', name: '', uids: [], facts: {
      lotWidth: frame ? is(frame.width) : missing('lot'), lotDepth: frame ? is(frame.depth) : missing('lot'),
      unit: given(lot?.unit, 'unit'), street: given(lot?.street, 'street'), blockDepth: given(lot?.blockDepth, 'blockDepth'), blockSpecial: given(lot?.blockSpecial, 'blockSpecial'), corner: given(lot?.corner, 'corner'), nearCorner: given(lot?.nearCorner, 'nearCorner'),
      innerGiven: is(lot?.inner !== undefined), innerAct: given(lot?.inner, 'innerAct'), basementGiven: is(lot?.basement !== undefined), basementAct: given(lot?.basement, 'basementAct'),
      dwellings: asks.length ? missing(...asks) : is(homes.size), minimalDwellings: asks.length ? missing(...asks) : is([...minimal.values()].filter(Boolean).length), storeysOver: is(over),
    },
  });

  for (const l of occupied) {
    const { mass } = masses.get(l.id)!, here = places.filter((p) => p.levelId === l.id && closed(p)), next = levels.find((x) => x.z > l.z + 1), pts = points(mass);
    const lids = next ? overhead.filter((f) => f.e.kind !== 'ceiling' && Math.abs(f.z1 - next.z) < 0.6 && mass.some((m) => insideArea(f.polygon, m) > 0.01)).map((f) => f.z1) : [], tops = [...lids, ...sloped.filter((e) => e.levelId === (next ?? l).id).map((e) => e.box![5]), ...(lids.length ? [] : masses.get(l.id)!.walls.map((f) => f.z1))];
    const uids = here.map((p) => p.e.uid), gap = (i: 0 | 1): Known => (frame ? is(Math.min(...pts.map((p) => fromSide(frame.sides[i], p)))) : missing('lot')), far = (pick: (v: number[]) => number): Known => (frame ? is(pick(pts.map((p) => depthFrom(frame, p)))) : missing('lot'));
    if (under(l)) { out.push({ kind: 'basement', id: l.id, name: l.name, levelId: l.id, uids, facts: { rear: far((v) => Math.max(...v)), parking: here.every((p) => p.room.purpose) ? is(here.some((p) => p.room.purpose === 'parking')) : missing('purpose') } }); continue; }
    const serves = here.every((p) => p.room.purpose) ? is(here.every((p) => ['plant', 'stair', 'lift'].includes(p.room.purpose!))) : here.some((p) => p.room.purpose && !['plant', 'stair', 'lift'].includes(p.room.purpose)) ? is(false) : missing('purpose');
    const free = here.filter((p) => !['plant', 'stair', 'lift'].includes(p.room.purpose ?? '')).map((p) => heights(p).height), known = free.flatMap((h) => ('value' in h ? [h.value as number] : []));
    out.push({
      kind: 'storey', id: l.id, name: l.name, levelId: l.id, uids, facts: {
        top: tops.length ? is(Math.max(...tops) - datum) : missing('ceiling'), base: is(l.z - datum), ground: is(l === ground), serves,
        front: far((v) => Math.min(...v)), rear: far((v) => Math.max(...v)), left: gap(0), right: gap(1),
        freeHeight: known.length === free.length && free.length ? is(Math.min(...known)) : free.find((h) => !('value' in h)) ?? missing('ceiling'), storeyHeight: next ? is(next.z - l.z) : missing('ceiling'),
      },
    });
  }

  if (frame) for (const l of levels) {
    const below = levels.filter((x) => x.z < l.z - 1).at(-1), mass = masses.get(l.id)!.mass, floor = slabs.filter((f) => f.e.levelId === l.id && f.z1 > datum + 1);
    if (!floor.length || !below) continue;
    const loose = planDifference(planUnion(floor.map((f) => f.polygon)), mass), uids = floor.map((f) => f.e.uid), innermost = Math.max(...points(mass).map((p) => depthFrom(frame, p)), -Infinity);
    for (const p of between(frame, loose, -50, -0.02)) out.push(balcony(frame, p, 'street', l.id, l.name, uids, -Math.min(...p.outer.map((q) => depthFrom(frame, q)))));
    for (const p of Number.isFinite(innermost) ? between(frame, loose, innermost, frame.depth + 50) : []) out.push(balcony(frame, p, 'rear', l.id, l.name, uids, Math.max(...p.outer.map((q) => depthFrom(frame, q)))));
  }

  for (const p of places) {
    const r = p.room, x = extentOf(p.polygon), uids = [p.e.uid], base = { kind: 'room' as const, id: p.e.uid, name: nameOf(p), levelId: p.levelId, uids };
    if (r.purpose === 'court') {
      const top = levels.find((l) => l.id === p.levelId)!.z + 1, net = planDifference([p.polygon], overhead.filter((f) => f.z0 > top).map((f) => f.polygon)).sort((m, n) => polygonArea(n) - polygonArea(m))[0];
      out.push({ ...base, kind: 'court', facts: { area: is(net ? polygonArea(net) : 0), side: is(net ? sideOf(net) : 0) } });
      continue;
    }
    const h = closed(p) ? heights(p) : null, mine = windows.get(p.e.uid) ?? [], settled = mine.every((w) => w.look.on !== 'unknown'), z = levels.find((l) => l.id === p.levelId)!.z;
    const sum = (on: string[], of: 'light' | 'air'): Known => (settled ? { value: mine.filter((w) => on.includes(w.look.on)).reduce((s, w) => s + w[of], 0), at: mine.map((w) => w.uid) } : missing('looks')), k = dwellingOf(p), known = mine.flatMap((w) => (w.look.on === 'unknown' ? [] : [w.look]));
    const loss = permit.doorLoss?.width, gaps = doors.get(p.e.uid) ?? [];
    out.push({
      ...base, ...(settled ? {} : { unseen: mine.filter((w) => w.look.on === 'unknown').map((w) => w.uid) }), facts: {
        purpose: given(r.purpose, 'purpose'), class: klass(p), area: is(polygonArea(p.polygon)), side: is(sideOf(p.polygon)), width: x.whole ? is(x.short) : { person: 'irregularRoom' }, ratio: is(x.long / x.short), base: is(z - datum),
        ...(h ? { height: h.height, underBeams: h.underBeams, uneven: is(h.uneven) } : {}),
        litOpen: sum(['open'], 'light'), litCovered: sum(['covered'], 'light'), litCourt: sum(['court'], 'light'), airOpen: sum(['open', 'covered'], 'air'), airCourt: sum(['court'], 'air'),
        overhang: settled ? is(Math.max(0, ...known.map((l) => l.overhang))) : missing('looks'), facing: settled ? is(least(known.map((l) => l.facing))) : missing('looks'),
        litFromShortSide: is(mine.some((w) => w.short)), cross: is(mine.some((w) => mine.some((v) => w.way[0] * v.way[0] + w.way[1] * v.way[1] < 0.87))),
        minimal: k ? is(minimal.get(k)!) : COMMON.has(r.purpose ?? '') ? is(false) : missing(r.purpose ? 'dwelling' : 'purpose'),
        persons: asks.length ? missing(...asks) : is(2 * places.filter((q) => q.levelId === p.levelId && PERMANENT.has(q.room.purpose ?? '')).length),
        doorsClear: loss === undefined ? missing('doorLoss') : is(least(gaps) - loss),
      },
    });
  }

  for (const [key, list] of homes) {
    const of = (...purposes: string[]) => list.filter((p) => purposes.includes(p.room.purpose ?? '')), stay = list.filter((p) => PERMANENT.has(p.room.purpose ?? '')), inClass = (c: string) => stay.filter((p) => (p.room.roomClass ?? '1') === c);
    const lacks = list.some((p) => !p.room.purpose), when = (k: Known): Known => (lacks ? missing('purpose') : k), smallest = (of: Place[], read: (p: PlanPolygon) => number): Known => { const all = of.map((p) => ({ v: read(p.polygon), uid: p.e.uid })).sort((m, n) => m.v - n.v)[0]; return when(all ? is(all.v, all.uid) : is(NONE)); };
    const biggest = (found: Place[]) => found.map((p) => ({ uid: p.e.uid, area: polygonArea(p.polygon), side: sideOf(p.polygon) })).sort((m, n) => n.area - m.area)[0], open = biggest(of('open')), kept = biggest(of('storage')), total = (found: Place[]) => found.reduce((s, p) => s + polygonArea(p.polygon), 0);
    const first = inClass('1'), third = inClass('3');
    out.push({
      kind: 'dwelling', id: key, name: key === 'all' ? '' : list[0]!.room.dwelling!, ...(key === 'all' ? {} : { levelId: list[0]!.levelId }), uids: list.map((p) => p.e.uid), facts: {
        firstRooms: when(is(first.length)), thirdRooms: when(is(third.length)), kitchens: when(is(of('kitchen', 'cooking').length)), baths: when(is(of('bath').length)), permanent: when(is(total(stay))), minimal: when(is(minimal.get(key)!)),
        firstSide: smallest(first, sideOf), firstArea: smallest(first, polygonArea), thirdSide: smallest(third, sideOf), thirdArea: smallest(third, polygonArea),
        openArea: when(is(open?.area ?? 0)), openSide: when(is(open?.side ?? 0)), storageArea: kept ? is(kept.area, kept.uid) : missing('storage'), storageSide: kept ? is(kept.side, kept.uid) : missing('storage'),
      },
    });
  }

  for (const e of b.elements) {
    if (e.kind !== 'stair' || !e.piece?.way || !e.piece.flights?.some((f) => f.risers > 1)) continue;
    const flights = e.piece.flights.filter((f) => f.risers > 1), rise = flights.map((f) => f.rise / f.risers), tread = flights.map((f) => f.run / (f.risers - 1)), path = e.piece.way.path;
    const mids = path.slice(1).map((q, i): XY => [(q.x + path[i]!.x) / 2, (q.y + path[i]!.y) / 2]), room = places.find((p) => p.levelId === e.levelId && mids.some((m) => insidePolygon(m, p.polygon)));
    const within: Known = permit.oneDwelling ? is('dwelling') : room && COMMON.has(room.room.purpose ?? '') ? is('building') : room && dwellingOf(room) ? is('dwelling') : missing(room ? (room.room.purpose ? 'dwelling' : 'purpose') : 'stairRoom');
    out.push({ kind: 'stair', id: e.uid, name: e.mark, levelId: e.levelId, uids: [e.uid], facts: { width: is(e.piece.way.width), within, riserHigh: is(Math.max(...rise)), riserLow: is(Math.min(...rise)), treadLong: is(Math.max(...tread)), treadShort: is(Math.min(...tread)), flightRisers: is(Math.max(...flights.map((f) => f.risers))) } });
  }
  return out;
}

function balcony(f: LotFrame, p: PlanPolygon, faces: 'street' | 'rear', levelId: string, name: string, uids: string[], reach: number): Subject {
  const side = Math.min(...p.outer.flatMap((q) => f.sides.map((s) => fromSide(s, q))));
  return { kind: 'balcony', id: `${levelId}/${faces}/${p.outer[0]!.map((v) => v.toFixed(2)).join(',')}`, name, levelId, uids, facts: { faces: is(faces), reach: is(reach), toBack: is(f.depth - reach), toSide: is(side) } };
}
