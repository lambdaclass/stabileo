import { planIntersection, planUnion, polygonArea, type PlanPolygon, type XY } from '../../engine/physical/physical-frame';
import type { WallOpening } from '../../model/building/build-on-grid';
import { slabOutlines } from '../../model/building/slab-outlines';
import { setAnyWallOpenings, wallLine } from '../../model/building/wall-systems';
import type { OpeningEntry } from '../../model/special-elements';
import { architecture } from '../../store/architecture';
import { modelStore } from '../../store/model.svelte';
import { physicalGroups } from '../../store/physical';
import { ownPasses } from '../../store/service-passes';
import type { BuildingElement } from '../building';
import { commitStructure, currentBuilding, newId } from '../project';
import { add, dot, sub, unit, type Vec3 } from '../solids';
import { closeHoles, cutSlab } from '../stairs';
import type { P2 } from '../wall-bodies';
import type { Meeting } from './clashes';
import { currentNetwork, network } from './current';
import type { PlacedRun } from './solids';
import { CLEARANCE, extentOf, isRound, OPEN_FROM, type OpenedPass } from './types';

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const from = ({ x, y }: P2, u: number, v: number): P2 => ({ x: r4(x + u), y: r4(y + v) });
const passesOn = (kind: string): Array<{ m: Meeting; e: BuildingElement; r: PlacedRun }> => {
  const now = currentNetwork(), b = currentBuilding();
  return now.meetings.flatMap((m) => { const e = b.byUid.get(m.other), r = now.runs.get(m.run); return m.kind === 'pass' && m.what === kind && e?.source === 'structure' && r ? [{ m, e, r }] : []; });
};
const node = (id: number): Vec3 | null => { const n = modelStore.nodes.get(id); return n ? [n.x, n.y, n.z ?? 0] : null; };

export interface BeamPass { entry: OpeningEntry; /** The meetings it stands for. */ meetings: string[]; /** Whether its beam is one the openings' check is for: rectangular, of concrete. */ checked: boolean }

/** One opening in a bar's web: along it from its first node, and up from its middle. */
interface Cut { id: string; checked: boolean; bar: number; length: number; depth: number; x0: number; x1: number; z0: number; z1: number }

function cutOf(m: Meeting, e: BuildingElement, r: PlacedRun): Cut | null {
  const box = e.box;
  if (!box || !m.opening) return null;
  const nodes = (e.piece?.elements ?? []).flatMap((id) => { const k = modelStore.elements.get(id), a = k && node(k.nodeI), b = k && node(k.nodeJ); return a && b ? [{ id, a, b }] : []; });
  if (!nodes.length) return null;
  const heights = nodes.flatMap((n) => [n.a[2], n.b[2]]), drop = (box[2] + box[5]) / 2 - (Math.min(...heights) + Math.max(...heights)) / 2;
  const placed = nodes.map((n) => { const d = sub(n.b, n.a), length = Math.hypot(...d), t = dot(sub(m.at, n.a), d) / length; return { ...n, d: unit(d), length, t, out: Math.max(0, -t, t - length) }; });
  const on = placed.reduce((p, q) => (q.out < p.out - 1e-6 ? q : p)), flat = unit([on.d[0], on.d[1], 0]), side: Vec3 = [-flat[1], flat[0], 0];
  const u = unit(sub(r.b, r.a)), through = Math.abs(dot(u, side));
  if (through < 1e-3) return null;
  const along = Math.abs(dot(u, flat)) / through, up = Math.abs(u[2]) / through;
  const section = modelStore.sections.get(modelStore.elements.get(on.id)!.sectionId), wide = section?.b ?? m.long * through;
  const lo = m.opening.w * Math.hypot(1, along) + wide * along, ho = m.opening.h * Math.hypot(1, up) + wide * up;
  const mid = on.a[2] + on.d[2] * on.t + drop, off = m.at[2] - mid;
  const checked = !!e.piece?.concrete && !!section?.b && !!section.h && (section.shape === undefined || section.shape === 'rect') && Math.abs(section.a - section.b * section.h) < 1e-6 * section.a + 1e-9;
  return { id: m.id, checked, bar: on.id, length: on.length, depth: section?.h ?? box[5] - box[2], x0: on.t - lo / 2, x1: on.t + lo / 2, z0: off - ho / 2, z1: off + ho / 2 };
}

/**
 * The openings runs ask of the beams. Two nearer than half the beam's depth are one, round both:
 * the stirrups beside an opening take that room.
 */
export function joinCuts(cuts: readonly Cut[]): Array<Cut & { ids: string[] }> {
  const out: Array<Cut & { ids: string[] }> = [];
  for (const c of [...cuts].sort((a, b) => a.bar - b.bar || a.x0 - b.x0)) {
    const last = out[out.length - 1];
    if (last && last.bar === c.bar && c.x0 - last.x1 < c.depth / 2) Object.assign(last, { x1: Math.max(last.x1, c.x1), z0: Math.min(last.z0, c.z0), z1: Math.max(last.z1, c.z1), ids: [...last.ids, c.id] });
    else out.push({ ...c, ids: [c.id] });
  }
  return out;
}

let beams: { now: ReturnType<typeof currentNetwork>; version: number; value: BeamPass[] } | null = null;
export function beamPasses(): BeamPass[] {
  const now = currentNetwork(), version = modelStore.modelVersion;
  if (beams?.now !== now || beams.version !== version) {
    const cuts = passesOn('beam').flatMap(({ m, e, r }) => cutOf(m, e, r) ?? []);
    beams = { now, version, value: joinCuts(cuts).map((c) => ({
      entry: { id: `pass:${c.ids[0]}`, elementId: c.bar, x: r4(Math.max(0, Math.min(c.length, (c.x0 + c.x1) / 2))), lo: r4(c.x1 - c.x0), ho: r4(c.z1 - c.z0), offset: r4((c.z0 + c.z1) / 2) }, meetings: c.ids, checked: c.checked,
    })) };
  }
  return beams.value;
}

const ring = (c: P2, w: number, h: number, round: boolean): P2[] => round
  ? Array.from({ length: 24 }, (_, i) => from(c, (w / 2) * Math.cos((i * Math.PI) / 12), (w / 2) * Math.sin((i * Math.PI) / 12)))
  : [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => from(c, (i! * w) / 2, (j! * h) / 2));

/** What a run takes of a slab in plan, with what is left free round it; a run that leans takes its way across too. */
function outlineOf(r: PlacedRun, at: Vec3, depth: number, clear: number): P2[] {
  const u = unit(sub(r.b, r.a)), { w, h } = extentOf(r.size, (r.system.insulation ?? 0) + clear), lean = (k: number) => Math.abs(u[k]! / u[2]) * depth, dx = lean(0), dy = lean(1);
  return ring({ x: at[0], y: at[1] }, w + dx, h + dy, isRound(r.size) && dx + dy < 1e-3);
}

export interface SlabPass { meeting: string; run: string; uid: string; slabId: number; z: number; outline: P2[]; size: number; solid: boolean }
const clearOf = () => network().clearance ?? CLEARANCE;
export function slabPasses(): SlabPass[] {
  const found = passesOn('slab');
  if (!found.length) return [];
  const slabs = new Map(slabOutlines().map((o) => [o.id, o]));
  return found.flatMap(({ m, e, r }) => {
    const o = slabs.get(e.piece?.groupId ?? -1);
    if (!o) return [];
    const outline = outlineOf(r, m.at, o.depth, clearOf()), x = outline.map((p) => p.x), y = outline.map((p) => p.y);
    return [{ meeting: m.id, run: m.run, uid: m.other, slabId: o.id, z: o.z, outline, size: Math.max(Math.max(...x) - Math.min(...x), Math.max(...y) - Math.min(...y)), solid: o.rise === 0 && (!o.typology || o.typology === 'solid') }];
  });
}

export interface WallPass { meeting: string; run: string; uid: string; groupId: number; opening: WallOpening; size: number }
export function wallPasses(): WallPass[] {
  return passesOn('wall').flatMap(({ m, e, r }) => {
    const groupId = e.piece?.groupId, line = groupId === undefined ? null : wallLine(groupId);
    if (!line || groupId === undefined || !m.opening) return [];
    const along = unit([line.b.x - line.a.x, line.b.y - line.a.y, 0]), side: Vec3 = [-along[1], along[0], 0], u = unit(sub(r.b, r.a)), through = Math.abs(dot(u, side));
    if (through < 1e-3) return [];
    const skew = Math.abs(dot(u, along)) / through, up = Math.abs(u[2]) / through, wide = line.thickness;
    const width = r4(m.opening.w * Math.hypot(1, skew) + wide * skew), height = r4(m.opening.h * Math.hypot(1, up) + wide * up);
    const middle = dot(sub(m.at, [line.a.x, line.a.y, 0]), along), up0 = m.at[2] - line.z0;
    return [{ meeting: m.id, run: m.run, uid: m.other, groupId, size: Math.max(width, height), opening: { offset: r4(middle - width / 2), width, sill: r4(up0 - height / 2), height } }];
  });
}

const openFrom = () => network().openFrom ?? OPEN_FROM;
export const toOpen = (): { slabs: SlabPass[]; walls: WallPass[] } => ({ slabs: slabPasses().filter((p) => p.solid && p.size >= openFrom() - 1e-9), walls: wallPasses().filter((p) => p.size >= openFrom() - 1e-9) });

const poly = (o: readonly P2[]): PlanPolygon => ({ outer: o.map((p): XY => [p.x, p.y]), holes: [] });
const area = (ps: readonly PlanPolygon[]) => ps.reduce((s, p) => s + polygonArea(p), 0);

/** Whether a run still goes through an opening that was made for one, all of it. */
function inUse(o: OpenedPass): boolean {
  const now = currentNetwork(), e = currentBuilding().byUid.get(o.other), box = e?.box;
  if (!box) return false;
  return now.placed.runs.some((r) => {
    if (o.outline) {
      const z = (box[2] + box[5]) / 2, [lo, hi] = r.a[2] < r.b[2] ? [r.a, r.b] : [r.b, r.a];
      if (!(lo[2] < box[2] + 1e-6 && hi[2] > box[5] - 1e-6)) return false;
      const k = (z - lo[2]) / (hi[2] - lo[2]), own = poly(outlineOf(r, add(lo, sub(hi, lo).map((v) => v * k) as Vec3), box[5] - box[2], 0));
      return area(planIntersection([own], [poly(o.outline)])) > area([own]) * 0.999;
    }
    const line = wallLine(e!.piece?.groupId ?? -1), q = o.opening;
    if (!line || !q) return false;
    const along = unit([line.b.x - line.a.x, line.b.y - line.a.y, 0]), side: Vec3 = [-along[1], along[0], 0], from: Vec3 = [line.a.x, line.a.y, line.z0], a = sub(r.a, from), b = sub(r.b, from), da = dot(a, side), db = dot(b, side);
    if (da * db >= 0 || Math.min(Math.abs(da), Math.abs(db)) < line.thickness / 2 - 1e-6) return false;
    const at = add(a, sub(b, a).map((v) => (v * da) / (da - db)) as Vec3), { w, h } = extentOf(r.size, r.system.insulation ?? 0), x = dot(at, along);
    return x - w / 2 > q.offset - 1e-3 && x + w / 2 < q.offset + q.width + 1e-3 && at[2] - h / 2 > q.sill - 1e-3 && at[2] + h / 2 < q.sill + q.height + 1e-3;
  });
}
export const leftOver = (): OpenedPass[] => (network().opened ?? []).filter((o) => !inUse(o));

const sameOpening = (a: WallOpening, b: WallOpening) => (['offset', 'width', 'sill', 'height'] as const).every((k) => Math.abs(a[k] - b[k]) < 2e-3);
const openingsOf = (groupId: number): WallOpening[] => (physicalGroups().find((g) => g.id === groupId)?.physical.openings ?? []).map((o) => ({ ...o }));

/** Opens the slabs and walls where a pass is large enough to count, and closes what no run uses any more. One undo step; those the mesh would not take are told. */
export function bringPassesUpToDate(): { opened: number; closed: number; refused: string[] } {
  let opened = 0, closed = 0; const refused: string[] = [];
  const gone = leftOver(), due = toOpen(), b = currentBuilding();
  if (!gone.length && !due.slabs.length && !due.walls.length) return { opened, closed, refused };
  commitStructure(() => {
    const made: OpenedPass[] = [];
    for (const o of gone) {
      const id = b.byUid.get(o.other)?.piece?.groupId;
      if (id === undefined) continue;
      if (o.outline) closed += closeHoles(id, [o.outline]);
      else if (o.opening) { const kept = openingsOf(id).filter((q) => !sameOpening(q, o.opening!)); if (typeof setAnyWallOpenings(id, kept) === 'number') closed++; }
    }
    for (const slabId of new Set(due.slabs.map((p) => p.slabId))) {
      const mine = due.slabs.filter((p) => p.slabId === slabId);
      for (const hole of mine.length > 1 ? planUnion(mine.map((p) => poly(p.outline))) : [poly(mine[0]!.outline)]) {
        const outline = hole.outer.map(([x, y]) => ({ x, y })), within = mine.filter((p) => area(planIntersection([poly(p.outline)], [hole])) > 1e-6);
        if (cutSlab(slabId, [outline])) { opened += within.length; made.push({ id: newId('op'), other: within[0]!.uid, outline }); } else refused.push(...within.map((p) => p.meeting));
      }
    }
    for (const p of due.walls) {
      const r = setAnyWallOpenings(p.groupId, [...openingsOf(p.groupId), p.opening]);
      if (typeof r === 'number') { opened++; made.push({ id: newId('op'), other: p.uid, opening: p.opening }); } else refused.push(p.meeting);
    }
    return made;
  }, (made, before) => {
    const net = before.network ?? architecture().network!, drop = new Set(gone.map((o) => o.id)), kept = [...(net.opened ?? []).filter((o) => !drop.has(o.id)), ...made], { opened: _was, ...rest } = net;
    return { network: kept.length ? { ...rest, opened: kept } : rest };
  });
  return { opened, closed, refused };
}

export const ownThePasses = (): void => ownPasses({
  beams: () => (network().runs.length ? beamPasses().filter((p) => p.checked).map((p) => p.entry) : []),
  slabs: (z) => (network().runs.length ? slabPasses().filter((p) => Math.abs(p.z - z) < 1e-3).map((p) => p.outline) : []),
});
