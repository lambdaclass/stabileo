import { unifiedPlates } from '../features';
/**
 * Shells already in a model made physical plates: an example, an older project, an imported file,
 * elements drawn corner by corner, a slab the solve was to mesh. Each panel of shells (touching,
 * in one plane, of one material and thickness, one physical member's or else not across a member)
 * becomes one plate whose
 * outline and holes are the panel's boundary. Its shells stay as its current mesh, so nothing the
 * analysis reads changes until the plate is meshed again; a uniform area load on every shell of a
 * slab becomes the plate's load, which follows any mesh.
 */
import { untrack } from 'svelte';
import { modelStore } from './model.svelte';
import { uiStore } from './ui.svelte';
import { physicalDataOf, type PhysicalData } from '../model/physical';
import { physicalGroups } from './physical';
import { DEFAULT_PLATE_MESH, frameOfLoop, plateGeometry, plateKindOf, type PlateSurface } from '../model/physical/plate';
import type { Vec3 } from '../model/edit/affine';
import { adoptCurrentMeshes, physicalPlates, plateLevels, plateLoadDef, plateNamer, plateOfShell, plateStatus, shellAreaLoads, uniformLoads } from './physical-plates';
import { syncDefinedLoads } from './defined-loads';
import { whatIf } from './whatif.svelte';
import { meshProgress } from './mesh-progress.svelte';
import { applyRecognition, planRecognition } from './physical-recognition';

const TOL = 1e-6;
type Shell = { key: string; kind: 'quad' | 'plate'; id: number; nodes: number[]; materialId: number; thickness: number; n: Vec3; o: Vec3; offset: string };

const pos = (id: number): Vec3 => { const p = modelStore.nodes.get(id)!; return [p.x, p.y, p.z ?? 0]; };
const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec3, b: Vec3): Vec3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: Vec3) => Math.hypot(a[0], a[1], a[2]);

function shellOf(key: string): Shell | null {
  const kind = key[0] === 'q' ? 'quad' : key[0] === 'p' ? 'plate' : null;
  const id = Number(key.slice(1));
  const sh = kind === 'quad' ? modelStore.quads.get(id) : kind === 'plate' ? modelStore.plates.get(id) : undefined;
  if (!kind || !sh || sh.nodes.some((n) => !modelStore.nodes.has(n))) return null;
  const f = frameOfLoop(sh.nodes.map(pos));
  if (!f) return null;
  const offset = (sh as { offset?: PlateSurface['offset'] }).offset;
  return { key, kind, id, nodes: [...sh.nodes], materialId: sh.materialId, thickness: sh.thickness, n: f.n, o: f.o, offset: offset ? JSON.stringify(offset) : '' };
}

const MEMBER_CELL = 2;

/** The members by the cells of a grid their extent reaches, so a point's candidates are its cell's. */
function memberGrid(members: Array<[Vec3, Vec3]>): (p: Vec3) => Array<[Vec3, Vec3]> {
  const cells = new Map<string, Array<[Vec3, Vec3]>>();
  const long: Array<[Vec3, Vec3]> = [];
  const cell = (v: number) => Math.floor(v / MEMBER_CELL);
  for (const m of members) {
    const [p, q] = m;
    const lo = [0, 1, 2].map((k) => cell(Math.min(p[k]!, q[k]!) - 1e-3)), hi = [0, 1, 2].map((k) => cell(Math.max(p[k]!, q[k]!) + 1e-3));
    if ((hi[0]! - lo[0]! + 1) * (hi[1]! - lo[1]! + 1) * (hi[2]! - lo[2]! + 1) > 512) { long.push(m); continue; }
    for (let i = lo[0]!; i <= hi[0]!; i++) for (let j = lo[1]!; j <= hi[1]!; j++) for (let k = lo[2]!; k <= hi[2]!; k++) {
      const key = `${i},${j},${k}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(m);
    }
  }
  return (p) => { const here = cells.get(`${cell(p[0])},${cell(p[1])},${cell(p[2])}`) ?? []; return long.length ? [...here, ...long] : here; };
}

/** Whether the segment a–b lies along a member, which a panel does not cross. */
function onMember(a: Vec3, b: Vec3, near: (p: Vec3) => Array<[Vec3, Vec3]>): boolean {
  const m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  const ab = sub(b, a);
  return near(m).some(([p, q]) => {
    const pq = sub(q, p), L2 = dot(pq, pq);
    if (L2 < 1e-18 || len(cross(pq, ab)) > 1e-6 * Math.sqrt(L2) * len(ab)) return false;
    const t = dot(sub(m, p), pq) / L2;
    return t > -TOL && t < 1 + TOL && len(sub(m, [p[0] + pq[0] * t, p[1] + pq[1] * t, p[2] + pq[2] * t])) < 1e-6;
  });
}

type Surface = { n: Vec3; o: Vec3; u: Vec3; v: Vec3; poly: Array<[number, number]>; lo: Vec3; hi: Vec3 };

function surfaceIndex(): (p: Vec3) => Surface[] {
  const CELL = 2;
  const cells = new Map<string, Surface[]>();
  const shells = [...modelStore.quads.values(), ...modelStore.plates.values()];
  for (const sh of shells) {
    if (sh.nodes.some((n) => !modelStore.nodes.has(n))) continue;
    const pts = sh.nodes.map(pos);
    const f = frameOfLoop(pts);
    if (!f) continue;
    const lo = [0, 1, 2].map((i) => Math.min(...pts.map((p) => p[i]!)) - 1e-3) as Vec3, hi = [0, 1, 2].map((i) => Math.max(...pts.map((p) => p[i]!)) + 1e-3) as Vec3;
    const surf: Surface = { ...f, poly: pts.map((p) => { const d = sub(p, f.o); return [dot(d, f.u), dot(d, f.v)] as [number, number]; }), lo, hi };
    for (let i = Math.floor(lo[0] / CELL); i <= Math.floor(hi[0] / CELL); i++) for (let j = Math.floor(lo[1] / CELL); j <= Math.floor(hi[1] / CELL); j++) for (let k = Math.floor(lo[2] / CELL); k <= Math.floor(hi[2] / CELL); k++) {
      const key = `${i},${j},${k}`;
      (cells.get(key) ?? cells.set(key, []).get(key)!).push(surf);
    }
  }
  return (p) => cells.get(`${Math.floor(p[0] / CELL)},${Math.floor(p[1] / CELL)},${Math.floor(p[2] / CELL)}`) ?? [];
}

function onSurface(s: Surface, p: Vec3): boolean {
  const d = sub(p, s.o);
  if (Math.abs(dot(d, s.n)) > 1e-4) return false;
  const x = dot(d, s.u), y = dot(d, s.v);
  let inside = false;
  for (let i = 0, j = s.poly.length - 1; i < s.poly.length; j = i++) {
    const [xi, yi] = s.poly[i]!, [xj, yj] = s.poly[j]!;
    const ex = xi - xj, ey = yi - yj, L = Math.hypot(ex, ey);
    if (L > 0 && Math.abs((x - xj) * ey - (y - yj) * ex) / L < 1e-6 && (x - xj) * ex + (y - yj) * ey >= -1e-9 && (x - xj) * ex + (y - yj) * ey <= L * L + 1e-9) return true;
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function crossedBy(a: Vec3, b: Vec3, n: Vec3, surfaces: (p: Vec3) => Surface[]): boolean {
  const m: Vec3 = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
  return surfaces(m).some((s) => Math.abs(dot(s.n, n)) < 1 - 1e-6 && onSurface(s, m));
}

/** The panels of shells that make one plate each. */
export function shellPanels(keys: readonly string[]): Shell[][] {
  const shells = keys.map(shellOf).filter((s): s is Shell => !!s && plateOfShell(s.key) === null);
  let members: ((p: Vec3) => Array<[Vec3, Vec3]>) | undefined;
  const near = (p: Vec3) => (members ??= memberGrid([...modelStore.elements.values()].filter((e) => modelStore.nodes.has(e.nodeI) && modelStore.nodes.has(e.nodeJ)).map((e) => [pos(e.nodeI), pos(e.nodeJ)])))(p);
  const groupOf = new Map<string, number>();
  for (const g of modelStore.model.groups.values()) {
    if (!physicalDataOf(g)) continue;
    for (const q of g.members.quads ?? []) groupOf.set(`q${q}`, g.id);
    for (const p of g.members.plates ?? []) groupOf.set(`p${p}`, g.id);
  }
  const parent = shells.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)));
  const edges = new Map<string, number[]>();
  let surfaces: ((p: Vec3) => Surface[]) | undefined;
  shells.forEach((s, i) => s.nodes.forEach((a, k) => {
    const b = s.nodes[(k + 1) % s.nodes.length]!;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    (edges.get(key) ?? edges.set(key, []).get(key)!).push(i);
  }));
  for (const [key, list] of edges) {
    if (list.length !== 2) continue;
    const [i, j] = list as [number, number], s = shells[i]!, t = shells[j]!;
    const [a, b] = key.split('-').map(Number) as [number, number];
    // Same side up: a panel's loops follow its shells' directed sides, and its loads their normals.
    const coplanar = dot(s.n, t.n) > 1 - 1e-6 && Math.abs(dot(sub(t.o, s.o), s.n)) < 1e-4;
    const gs = groupOf.get(s.key), gt = groupOf.get(t.key);
    // A plate has one offset, given to every mesh it gets: shells set apart by theirs stay apart.
    const same = s.materialId === t.materialId && Math.abs(s.thickness - t.thickness) < 1e-9 && s.offset === t.offset && gs === gt;
    if (!coplanar || !same) continue;
    if (gs === undefined && (onMember(pos(a), pos(b), near) || crossedBy(pos(a), pos(b), s.n, surfaces ??= surfaceIndex()))) continue;
    parent[find(i)] = find(j);
  }
  const sets = new Map<number, Shell[]>();
  shells.forEach((s, i) => (sets.get(find(i)) ?? sets.set(find(i), []).get(find(i))!).push(s));
  return [...sets.values()];
}

/** The boundary of a panel as loops of nodes, the outline first, each without its straight-through nodes. */
export function panelLoops(panel: readonly Shell[]): number[][] | null {
  const count = new Map<string, number>();
  const dir = new Map<string, [number, number]>();
  for (const s of panel) s.nodes.forEach((a, k) => {
    const b = s.nodes[(k + 1) % s.nodes.length]!;
    const key = a < b ? `${a}-${b}` : `${b}-${a}`;
    count.set(key, (count.get(key) ?? 0) + 1);
    dir.set(key, [a, b]);
  });
  const next = new Map<number, number[]>();
  for (const [key, c] of count) if (c === 1) { const [a, b] = dir.get(key)!; (next.get(a) ?? next.set(a, []).get(a)!).push(b); }
  const loops: number[][] = [];
  const used = new Set<string>();
  for (const [start, outs] of next) for (const first of outs) {
    if (used.has(`${start}>${first}`)) continue;
    const loop = [start];
    let cur = first;
    used.add(`${start}>${first}`);
    for (let guard = 0; cur !== start && guard < 100000; guard++) {
      loop.push(cur);
      const options = (next.get(cur) ?? []).filter((x) => !used.has(`${cur}>${x}`));
      if (!options.length) return null;
      const nx = options[0]!;
      used.add(`${cur}>${nx}`);
      cur = nx;
    }
    if (cur !== start) return null;
    loops.push(loop);
  }
  if (!loops.length) return null;
  const n = panel[0]!.n;
  const area = (l: number[]) => { let s: Vec3 = [0, 0, 0]; for (let i = 0; i < l.length; i++) { const c = cross(pos(l[i]!), pos(l[(i + 1) % l.length]!)); s = [s[0] + c[0], s[1] + c[1], s[2] + c[2]]; } return Math.abs(dot(s, n)) / 2; };
  const corners = (l: number[]) => l.filter((id, i) => {
    const a = pos(l[(i + l.length - 1) % l.length]!), p = pos(id), b = pos(l[(i + 1) % l.length]!);
    const u = sub(p, a), v = sub(b, p);
    return len(cross(u, v)) > 1e-6 * len(u) * len(v) || dot(u, v) < 0;
  });
  return loops.sort((p, q) => area(q) - area(p)).map(corners).filter((l) => l.length >= 3);
}

/**
 * Make each panel of the shells given a physical plate, keeping its shells as its mesh (`keepMesh`,
 * the default) or taking them out so the plate waits for its own (a slab the solve was to mesh).
 * `inferred` plates are read off the model, not declared, so recognising the physical elements
 * may still take them over.
 * A panel whose shells are one physical member's (a slab or wall recognised or placed) becomes that
 * member's plate, with its kind, levels and typology; others become new plates. One undo step.
 */
export function platesFromShells(keys: readonly string[], opts: { keepMesh?: boolean; size?: number; inferred?: boolean } = {}): number[] {
  if (!unifiedPlates()) return [];
  const out: number[] = [];
  const current = physicalPlates().filter((p) => plateStatus(p.id) === 'current').map((p) => p.id);
  modelStore.batch(() => {
    const lowest = (panel: Shell[]) => Math.min(...panel.flatMap((s) => s.nodes.map((n) => pos(n)[2])));
    const panels = shellPanels(keys).map((panel) => ({ panel, z: lowest(panel), id: Math.min(...panel.map((s) => s.id)) }))
      .sort((a, b) => a.z - b.z || a.id - b.id).map((x) => x.panel);
    if (!panels.length) return;
    const areaLoads = shellAreaLoads();
    const hostOf = new Map<string, number>();
    for (const g of modelStore.model.groups.values()) {
      if (!physicalDataOf(g)) continue;
      for (const q of g.members.quads ?? []) hostOf.set(`q${q}`, g.id);
      for (const p of g.members.plates ?? []) hostOf.set(`p${p}`, g.id);
    }
    const nameOf = plateNamer();
    const retained: number[] = [];
    const gone: number[] = [];
    const loadDefs: Array<{ plate: number; caseId: number; q: number }> = [];
    for (const panel of panels) {
      const loops = panelLoops(panel);
      if (!loops) continue;
      const [outer, ...holes] = loops as [number[], ...number[][]];
      const edge = panel.flatMap((s) => s.nodes.map((a, k) => len(sub(pos(s.nodes[(k + 1) % s.nodes.length]!), pos(a)))));
      const mean = Math.max(0.05, Math.round((edge.reduce((a, b) => a + b, 0) / edge.length) / 0.05) * 0.05);
      // A panel of a few shells (one for a whole bay) is no mesh to keep the size of; a real mesh keeps its own.
      const size = opts.size ?? (mean > 1 && panel.length <= 4 ? DEFAULT_PLATE_MESH.size : mean);
      const shells = panel.map((x) => (x.kind === 'quad' ? modelStore.quads.get(x.id) : modelStore.plates.get(x.id)) as { curved?: boolean; offset?: PlateSurface['offset'] } | undefined);
      const curved = panel.every((x, k) => x.kind === 'quad' && !!shells[k]?.curved);
      const offset = shells[0]?.offset && shells.every((x) => JSON.stringify(x?.offset) === JSON.stringify(shells[0]!.offset)) ? shells[0]!.offset : undefined;
      const hostSides = (() => { const h = hostOf.get(panel[0]!.key); const g = h !== undefined ? modelStore.model.groups.get(h) : undefined; return g ? (physicalDataOf(g) as { surface?: PlateSurface } | null)?.surface?.edgeSupports : undefined; })();
      const edgeSupports = hostSides ?? [];
      const surface: PlateSurface = { loops: loops.map((l) => l.length), materialId: panel[0]!.materialId, thickness: panel[0]!.thickness, mesh: { ...DEFAULT_PLATE_MESH, size }, edgeSupports, ...(curved ? { curved } : {}), ...(offset ? { offset } : {}) };
      const boundary = [...outer, ...holes.flat()];
      const geo = plateGeometry({ nodes: modelStore.nodes, elements: modelStore.elements }, { id: 0, members: { nodes: boundary }, data: { surface } });
      if (!geo) continue;
      const hostId = hostOf.get(panel[0]!.key);
      const host = hostId !== undefined && panel.every((s) => hostOf.get(s.key) === hostId) ? modelStore.model.groups.get(hostId) : undefined;
      const own = host ? physicalDataOf(host) : null;
      const { meshAtSolve: _m, ...kept } = (own ?? {}) as PhysicalData;
      const kind = own?.kind ?? plateKindOf(geo);
      const keys = panel.map(shell => shell.key);
      const transferable = opts.keepMesh === false && kind === 'slab' ? uniformLoads(keys, areaLoads) : { gone: [], cases: [] };
      const keepMesh = opts.keepMesh !== false || shellLoadCount(keys) !== transferable.gone.length;
      const inLoops = new Set(boundary);
      const owned = keepMesh ? [...new Set(panel.flatMap(s => s.nodes))].filter(n => !inLoops.has(n)) : [];
      const members = { nodes: [...boundary, ...owned], quads: keepMesh ? panel.filter(s => s.kind === 'quad').map(s => s.id) : [], plates: keepMesh ? panel.filter(s => s.kind === 'plate').map(s => s.id) : [] };
      const physical = { ...(own ? kept : { kind, provenance: opts.inferred ? 'inferred' as const : 'declared' as const, ...plateLevels(members.nodes) }), surface };
      let id: number;
      if (host && own && (host.members.quads?.length ?? 0) + (host.members.plates?.length ?? 0) === panel.length) {
        id = host.id;
        modelStore.setGroupMembers(id, { ...host.members, ...members });
        modelStore.setGroupData(id, physical as unknown as Record<string, unknown>);
      } else {
        if (host) {
          const qs = new Set(members.quads), ps = new Set(members.plates);
          modelStore.setGroupMembers(host.id, { ...host.members, quads: (host.members.quads ?? []).filter((q) => !qs.has(q)), plates: (host.members.plates ?? []).filter((q) => !ps.has(q)) });
        }
        id = modelStore.addGroup(nameOf(physical.kind), 'physicalMember', members, { data: physical as unknown as Record<string, unknown> });
      }
      if (physical.kind === 'slab' && !keepMesh) {
        gone.push(...transferable.gone);
        for (const c of transferable.cases) loadDefs.push({ plate: id, caseId: c.caseId, q: c.q });
      }
      if (keepMesh) retained.push(id);
      else {
        for (const s of panel) {
          for (const l of [...modelStore.loads]) if (l.type === 'surface3d' || l.type === 'thermalQuad3d') {
            const d = l.data as { quadId: number; on?: string; id: number };
            if (d.quadId === s.id && (d.on === 'plate') === (s.kind === 'plate')) modelStore.removeLoad(d.id);
          }
          if (s.kind === 'quad') modelStore.removeQuad(s.id); else modelStore.removePlate(s.id);
        }
      }
      out.push(id);
    }
    if (gone.length) modelStore.removeLoads(gone);
    if (loadDefs.length) {
      for (const d of loadDefs) modelStore.addGroup(`${modelStore.model.groups.get(d.plate)!.name} · q`, 'floorLoad', {}, { data: plateLoadDef(d.plate, d.caseId, d.q) as unknown as Record<string, unknown> });
      syncDefinedLoads();
    }
    // A plate's signature reads the nodes every plate's mesh owns, so each conversion can put the others out of date: settled once all are in.
    adoptCurrentMeshes(retained, { original: opts.size === undefined });
    adoptCurrentMeshes(current.filter((id) => plateStatus(id) === 'stale'));
  });
  return out;
}

/** Every shell of the model that no plate holds. */
export function looseShells(): string[] {
  const held = new Set(physicalPlates().flatMap((p) => [...(p.group.members.quads ?? []).map((q) => `q${q}`), ...(p.group.members.plates ?? []).map((q) => `p${q}`)]));
  return [...[...modelStore.quads.keys()].map((q) => `q${q}`), ...[...modelStore.plates.keys()].map((p) => `p${p}`)].filter((k) => !held.has(k));
}

function shellLoadCount(keys: readonly string[]): number {
  const on = new Set(keys);
  return modelStore.loads.filter((l) => {
    if (l.type !== 'surface3d' && l.type !== 'thermalQuad3d') return false;
    const d = l.data as { quadId: number; on?: string };
    return on.has(`${d.on === 'plate' ? 'p' : 'q'}${d.quadId}`);
  }).length;
}

const slabsWaitingForSolveMesh = () => [...modelStore.model.groups.values()].some((g) => (physicalDataOf(g) as { meshAtSolve?: unknown } | null)?.meshAtSolve);

/**
 * Slabs placed to be meshed by the solve, as projects before plates kept them (`meshAtSolve`): each
 * made the plate it is, waiting for its mesh or with the one the solve gave it. Returns how many.
 */
export function platesFromMeshAtSolve(): number {
  if (!unifiedPlates()) return 0;
  let n = 0;
  if (!slabsWaitingForSolveMesh()) return n;
  modelStore.batch(() => {
    for (const g of [...modelStore.model.groups.values()]) {
      const d = physicalDataOf(g) as (PhysicalData & { meshAtSolve?: { size: number; meshed: boolean } }) | null;
      if (!d?.meshAtSolve) continue;
      const keys = [...(g.members.quads ?? []).map((q) => `q${q}`), ...(g.members.plates ?? []).map((p) => `p${p}`)];
      // A load the plate cannot take over (varying, partial, thermal) keeps the slab's own shells, so it is not lost.
      const keepMesh = d.meshAtSolve.meshed;
      if (platesFromShells(keys, { keepMesh, size: d.meshAtSolve.size }).length) n++;
      else { const { meshAtSolve: _m, ...rest } = d; modelStore.setGroupData(g.id, rest as unknown as Record<string, unknown>); }
    }
  });
  return n;
}

/**
 * In PRO every shell is in a plate, however it came in (drawn, placed, loaded, imported): those no
 * plate holds are made plates with their shells as their mesh, so nothing in the analysis moves.
 * Projects that kept slabs waiting for the solve are brought in too.
 * Part of no undo step.
 */
export function ensurePlates(): number {
  // Explore restores the model exactly as it was when it closes: nothing is read into it meanwhile.
  // Basic 3D has no plates: there a slab waiting for its mesh stays one, and the solve meshes it (`deferred-slabs.ts`).
  if (!unifiedPlates() || whatIf.active || uiStore.analysisMode !== 'pro') return 0;
  let n = 0;
  if (slabsWaitingForSolveMesh()) modelStore.withoutUndo(() => { n = platesFromMeshAtSolve(); });
  const loose = looseShells();
  if (loose.length) modelStore.withoutUndo(() => { n += platesFromShells(loose, { inferred: true }).length; });
  return n;
}

/**
 * In PRO the physical model is read off the analytical one as it changes: every shell in a plate,
 * and the bars read as columns, beams and braces, keeping the ids and names they had. What a
 * person declared is left alone, and a reading that would move a design decision stored for an
 * element (`RecognitionConflict`) waits for that person in the Elements panel. Part of no undo step.
 */
export function ensurePhysicalModel(): number {
  if (!unifiedPlates()) return 0;
  const n = ensurePlates();
  readPhysicalMembers();
  return n;
}

export function physicalModelNow(): void {
  if (unifiedPlates()) ensurePhysicalModel();
  else readPhysicalMembers();
}

function readPhysicalMembers(): void {
  if (uiStore.analysisMode !== 'pro' || whatIf.active) return;
  const plan = planRecognition();
  if (plan.changes) modelStore.withoutUndo(() => { applyRecognition(plan); });
}

export function physicalModelReadable(): boolean {
  return physicalGroups().length > 0 || (uiStore.analysisMode === 'pro' && !whatIf.active && planRecognition().proposals.length > 0);
}

export function ensurePhysicalModelEffect(): void {
  void modelStore.modelVersion;
  void modelStore.loadEpoch;
  if (meshProgress.now) return;
  untrack(ensurePhysicalModel);
}

/** A plate's size below its cells' sides reads them as coarse, and an analysis would remesh them and lose their loads. */
export function platesForPlacedShells(quads: readonly number[], plates: readonly number[]): number[] {
  if (!unifiedPlates() || uiStore.analysisMode !== 'pro') return [];
  const keys = [...quads.map((q) => `q${q}`), ...plates.map((p) => `p${p}`)];
  if (!keys.length) return [];
  let longest = 0;
  for (const k of keys) {
    const s = k[0] === 'q' ? modelStore.quads.get(Number(k.slice(1))) : modelStore.plates.get(Number(k.slice(1)));
    if (!s) continue;
    s.nodes.forEach((a, i) => { longest = Math.max(longest, len(sub(pos(s.nodes[(i + 1) % s.nodes.length]!), pos(a)))); });
  }
  const on = new Set(keys);
  modelStore.withoutUndo(() => modelStore.batch(() => {
    for (const p of physicalPlates()) {
      const held = [...(p.group.members.quads ?? []).map((q) => `q${q}`), ...(p.group.members.plates ?? []).map((q) => `p${q}`)];
      if (p.physical.provenance === 'inferred' && held.some((k) => on.has(k))) modelStore.removeGroup(p.id);
    }
  }));
  let out: number[] = [];
  modelStore.withoutUndo(() => { out = platesFromShells(keys, { size: Math.ceil(longest * 100) / 100 }); });
  return out;
}
