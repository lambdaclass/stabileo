import { unifiedPlates } from '../../features';
/**
 * Build a structure on the grid: columns at the intersections, beams along the axes, slabs in the
 * bays, walls between axes. Each element is placed as an engineer thinks of it and becomes both
 * the analysis model (bars and shells, joined at shared nodes) and a declared physical element.
 *
 * Every command is one undo step. Nodes are reused where one already stands, bars where one
 * already joins the same two nodes, so building twice over the same place does not double it.
 * Columns and beams share the layout of the grid's own frame (`frameBetweenAxes`).
 */
import { sheetPlacement } from '../../store/sheet-placement';
import { modelStore } from '../../store/model.svelte';
import { framesLevel } from './draw-on-plan';
import { fillHoles } from '../edit/construct';
import { applyMesh } from '../edit/mesh-apply';
import type { MeshInput, MeshOutput } from '../edit/mesher';
import type { Vec3 } from '../edit/affine';
import { frameBetweenAxes, type FrameBetweenAxes, type Level, type StructuralGrid } from '../grid';
import { fragmentFromMembers } from '../edit/fragment';
import { insertFragment } from '../edit/transformed-copy';
import { IDENTITY } from '../edit/affine';
import { PHYSICAL_GROUP_KIND } from '../physical/types';
import { computeLocalAxes3D, memberRoll } from '../../engine/local-axes-3d';
import { declare, nextName } from './declare';
import { platesFromShells } from '../../store/plates-from-shells';
import { clearPlateMesh } from '../../store/physical-plates';

export interface PlaceResult { created: number; elements: number; shells: number; refused?: string }

const levelsBetween = (g: StructuralGrid, from: string, to: string): Level[] => {
  const a = g.levels.find((l) => l.id === from), b = g.levels.find((l) => l.id === to);
  if (!a || !b) return [];
  const [lo, hi] = a.z <= b.z ? [a.z, b.z] : [b.z, a.z];
  return [...g.levels].filter((l) => l.z >= lo - 1e-9 && l.z <= hi + 1e-9).sort((p, q) => p.z - q.z);
};

const pairKey = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

export interface FramePlaced extends PlaceResult { nodes: number; welded: number; duplicates: number; bars: number[] }

/**
 * Columns and beams between axes (`frameBetweenAxes` lays them out, insertion welds them onto the
 * model's nodes and skips bars already there), each declared a physical element: a column is the
 * stack of bars at one intersection, a beam the run of bars along one axis at one level. Bars
 * that already belong to an element are left in it.
 */
export function placeFrame(g: StructuralGrid, spec: FrameBetweenAxes, o: {
  columnTypology?: string; beamTypology?: string; fixBase?: boolean;
  /** The columns' section turned about their axis, in degrees (`Element.rollAngle`). */
  columnAngle?: number;
  /**
   * The point of a column's footprint that stays on the intersection, as (x, y) each −1, 0 or 1:
   * (0, 0) the centre, (−1, −1) the corner towards −X and −Y. The column is offset off its nodes
   * (`Element.offset`), so the beams still frame into the intersection.
   */
  columnFixedPoint?: [number, number];
  /**
   * Which side of its axis a beam lies on, −1, 0 or 1 (towards −, centred, towards + of the
   * crossing direction), and a further eccentricity along it, in m.
   */
  beamAlign?: number; beamEccentricity?: number;
  /**
   * The beams on the range's edges with their outer face on the columns' outer face: each moved
   * outward, on its own side, by the column's half less its own (QA of 20-oct); the beams inside
   * the range stay on their axes. Instead of `beamAlign` on the edges.
   */
  beamPerimeterFlush?: boolean;
  /** The beams' top face on the level (the slab's top), their axis half a depth below it: the project's level reference is then the slabs' top (`store/placement.ts`), the slabs hanging below it too. */
  beamTopFlush?: boolean;
} = {}): FramePlaced {
  const out: FramePlaced = { created: 0, elements: 0, shells: 0, nodes: 0, welded: 0, duplicates: 0, bars: [] };
  const layout = frameBetweenAxes(g, spec);
  if (!layout) return { ...out, refused: 'nothing' };
  modelStore.batch(() => {
    const r = insertFragment(fragmentFromMembers(layout.nodes, layout.members), [{ A: IDENTITY, t: [0, 0, 0] }]);
    Object.assign(out, { elements: r.elements.length, nodes: r.nodes.length, welded: r.welded, duplicates: r.duplicates, bars: r.elements });
    const nodeMap = r.maps[0]?.nodes ?? new Map<number, number>(), elMap = r.maps[0]?.elements ?? new Map<number, number>();
    const byPair = new Map<string, number>();
    for (const e of modelStore.elements.values()) byPair.set(pairKey(e.nodeI, e.nodeJ), e.id);
    const held = new Set<number>();
    for (const grp of modelStore.model.groups.values()) if (grp.kind === PHYSICAL_GROUP_KIND) for (const id of grp.members.elements ?? []) held.add(id);
    const levelOf = (z: number) => g.levels.find((l) => Math.abs(l.z - z) < 1e-6)?.id;
    const runs = new Map<string, { kind: 'column' | 'beam'; bars: number[]; z0: number; z1: number; base?: number }>();
    // The range's edges, for the perimeter beams; the beams' offsets wait for every column placed.
    const xs = layout.nodes.map((n) => n.x), ys = layout.nodes.map((n) => n.y);
    const edge = { x0: Math.min(...xs), x1: Math.max(...xs), y0: Math.min(...ys), y1: Math.max(...ys) };
    const beamsToSeat: Array<{ id: number; role: 'beamX' | 'beamY'; at: number; node: number | undefined }> = [];
    layout.members.forEach((m, i) => {
      const id = elMap.get(i + 1) ?? byPair.get(pairKey(nodeMap.get(m.nodeI) ?? -1, nodeMap.get(m.nodeJ) ?? -1));
      if (id === undefined || held.has(id)) return;
      const a = layout.nodes[m.nodeI - 1]!, b = layout.nodes[m.nodeJ - 1]!;
      const key = m.role === 'column' ? `c:${a.x}:${a.y}` : m.role === 'beamX' ? `x:${a.y}:${a.z}` : `y:${a.x}:${a.z}`;
      const run = runs.get(key) ?? { kind: m.role === 'column' ? 'column' as const : 'beam' as const, bars: [], z0: Infinity, z1: -Infinity };
      run.bars.push(id);
      if (elMap.has(i + 1)) {
        if (m.role === 'column' && o.columnAngle) modelStore.updateElement(id, { rollAngle: o.columnAngle });
        if (m.role !== 'column' && (o.beamPerimeterFlush || o.beamTopFlush)) beamsToSeat.push({ id, role: m.role, at: m.role === 'beamX' ? a.y : a.x, node: nodeMap.get(m.nodeI) });
        else {
          const shift = offsetFor(id, m.role, o);
          if (shift) modelStore.updateElement(id, { offset: { frame: 'global', i: shift, j: shift } });
        }
      }
      const lo = Math.min(a.z, b.z);
      if (m.role === 'column' && lo < run.z0) run.base = nodeMap.get(a.z <= b.z ? m.nodeI : m.nodeJ);
      run.z0 = Math.min(run.z0, lo); run.z1 = Math.max(run.z1, a.z, b.z);
      runs.set(key, run);
    });
    for (const b of beamsToSeat) {
      const shift = offsetFor(b.id, b.role, o) ?? { x: 0, y: 0, z: 0 };
      if (o.beamPerimeterFlush) {
        const [lo, hi] = b.role === 'beamX' ? [edge.y0, edge.y1] : [edge.x0, edge.x1];
        const side = Math.abs(b.at - lo) < 1e-6 ? -1 : Math.abs(b.at - hi) < 1e-6 ? 1 : 0;
        const k = b.role === 'beamX' ? 1 : 0;
        const col = b.node === undefined ? undefined : columnAt(b.node);
        const ch = col === undefined ? null : planHalf(col), bh = planHalf(b.id);
        // On an edge: outward by the column's half less the beam's, the eccentricity added.
        const d = side && ch && bh ? side * Math.max(0, ch[k] - bh[k]) + (o.beamEccentricity ?? 0) : null;
        if (d !== null) { if (b.role === 'beamX') { shift.x = 0; shift.y = d; } else { shift.x = d; shift.y = 0; } }
      }
      if (o.beamTopFlush) {
        const h = modelStore.sections.get(modelStore.elements.get(b.id)!.sectionId)?.h;
        if (h) shift.z = -h / 2;
      }
      if (shift.x || shift.y || shift.z) modelStore.updateElement(b.id, { offset: { frame: 'global', i: shift, j: shift } });
    }
    if (o.beamTopFlush) sheetPlacement?.setLevelReference('slabTop');
    const colName = nextName('C'), beamName = nextName('V');
    for (const run of runs.values()) {
      const typology = run.kind === 'column' ? o.columnTypology : o.beamTypology;
      if (run.kind === 'column' && o.fixBase && run.base !== undefined && ![...modelStore.supports.values()].some((s) => s.nodeId === run.base)) {
        modelStore.addSupport(run.base, 'fixed3d');
      }
      const levelFrom = levelOf(run.z0), levelTo = levelOf(run.z1);
      declare(run.kind === 'column' ? colName() : beamName(), { elements: run.bars }, {
        kind: run.kind, provenance: 'declared',
        ...(levelFrom ? { levelFrom } : {}), ...(levelTo ? { levelTo } : {}),
        ...(typology ? { typology } : {}),
      });
      out.created++;
    }
  });
  return out;
}

/**
 * Slabs in the panels the beams close at each level: a grid bay, an L, any outline the beams
 * bound, found as the floor loads find them. A ring of beams inside a panel (a stair well) stays
 * open. Each panel becomes one slab, a physical plate (`physical-plates.ts`) with the mesh size
 * given: meshed now, or waiting for the analysis to mesh it (`meshAtSolve`), which keeps the model
 * light while it is edited. A joist slab is modelled as a one-way slab of the thickness given; the
 * joists' design reads its typology. Panels already holding shells are left.
 */
export function placeSlabs(g: StructuralGrid, o: {
  levels: string[]; thickness: number; materialId: number; meshSize: number; typology?: string;
  /** The plates wait for the analysis to mesh them, rather than being meshed now. */
  meshAtSolve?: boolean;
}): PlaceResult {
  const name = nextName('L');
  let created = 0, shells = 0;
  let refused: string | undefined;
  let conversionRefused = false;
  modelStore.batch(() => {
    for (const lid of o.levels) {
      const l = g.levels.find((x) => x.id === lid);
      if (!l) continue;
      const toConvert: Array<{ quads: number[]; plates: number[] }> = [];
      const onLevel = (id: number) => Math.abs((modelStore.nodes.get(id)?.z ?? 0) - l.z) < 1e-6;
      const beams = [...modelStore.elements.values()].filter((e) => framesLevel(e) && onLevel(e.nodeI) && onLevel(e.nodeJ)).map((e) => e.id);
      const r = fillHoles(beams, o.materialId, o.thickness, o.meshAtSolve ? {} : { density: { mode: 'targetSize', size: o.meshSize } });
      if ('refused' in r) { refused = r.refused; continue; }
      if (r.faces.length === 0 && r.skippedExisting > 0) refused = 'occupied';
      for (const f of r.faces) {
        const panel = !unifiedPlates() && o.meshAtSolve && f.quads.length === 1 && f.plates.length === 0
          ? modelStore.quads.get(f.quads[0]!)?.nodes : undefined;
        declare(name(), f, {
          kind: 'slab', provenance: 'declared', levelFrom: l.id, levelTo: l.id,
          ...(panel ? { meshAtSolve: { size: o.meshSize, meshed: false, panel: [...panel] } } : {}),
          ...(o.typology ? { typology: o.typology } : {}),
        });
        if (__PUBLIC_FEATURES__.proPlatesUnified) {
          toConvert.push(f);
        } else {
          created++;
          shells += f.quads.length + f.plates.length;
        }
      }
      if (toConvert.length) {
        // Each face is its own group by now, so one conversion keeps one plate per face and settles the level's other plates once.
        const keys = toConvert.flatMap((f) => [...f.quads.map(q => `q${q}`), ...f.plates.map(q => `p${q}`)]);
        const made = platesFromShells(keys, { keepMesh: !o.meshAtSolve, size: o.meshSize });
        for (const f of toConvert) shells += f.quads.filter(id => modelStore.quads.has(id)).length + f.plates.filter(id => modelStore.plates.has(id)).length;
        if (made.length < toConvert.length) conversionRefused = true;
        created += made.length;
      }
    }
    if (sheetPlacement?.placementData().reference) sheetPlacement.applyPlacement();
  });
  return { created, elements: 0, shells, ...(conversionRefused ? { refused: 'plateConversion' } : refused && created === 0 ? { refused } : {}) };
}

/** Half the plan extent of a bar's section along global X and Y, from its own local axes. */
export function planHalf(id: number): [number, number] | null {
  const e = modelStore.elements.get(id);
  const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
  const sec = e && modelStore.sections.get(e.sectionId);
  if (!e || !a || !b || !sec?.b || !sec.h) return null;
  const ly = e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined;
  const ax = computeLocalAxes3D({ id: a.id, x: a.x, y: a.y, z: a.z ?? 0 }, { id: b.id, x: b.x, y: b.y, z: b.z ?? 0 }, ly, memberRoll(e, modelStore.sections));
  // The profile's width b runs along local y and its depth h along local z.
  const half = (k: 0 | 1) => (Math.abs(ax.ey[k]) * sec.b! + Math.abs(ax.ez[k]) * sec.h!) / 2;
  return [half(0), half(1)];
}

/** The column standing at or arriving at a node, where there is one. */
function columnAt(node: number): number | undefined {
  for (const e of modelStore.elements.values()) {
    if (e.nodeI !== node && e.nodeJ !== node) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (a && b && Math.hypot(b.x - a.x, b.y - a.y) < 1e-6 && Math.abs((b.z ?? 0) - (a.z ?? 0)) > 1e-6) return e.id;
  }
  return undefined;
}

function offsetFor(id: number, role: 'column' | 'beamX' | 'beamY', o: { columnFixedPoint?: [number, number]; beamAlign?: number; beamEccentricity?: number }) {
  if (role === 'column') {
    const [fx, fy] = o.columnFixedPoint ?? [0, 0];
    if (!fx && !fy) return null;
    const h = planHalf(id);
    return h ? { x: -fx * h[0], y: -fy * h[1], z: 0 } : null;
  }
  const side = o.beamAlign ?? 0, ecc = o.beamEccentricity ?? 0;
  if (!side && !ecc) return null;
  const h = planHalf(id);
  // A beam along X shifts along Y, and the other way round.
  const d = side * (h ? (role === 'beamX' ? h[1] : h[0]) : 0) + ecc;
  return role === 'beamX' ? { x: 0, y: d, z: 0 } : { x: d, y: 0, z: 0 };
}

/** A door or window in a wall: from its start along it, and from the storey's floor up, in m. */
export interface WallOpening { offset: number; width: number; sill: number; height: number }

/**
 * One storey of a wall with openings, meshed as a grid of rectangles: lines at every opening's
 * edges, at the nodes already on its outline, and between them no wider than `size`. The cells
 * inside an opening are left out. A free mesh round a door gave skewed quadrilaterals, whose
 * results the analysis withholds (#798).
 */
export function wallGridMesh(pt: (s: number, z: number) => Vec3, length: number, z0: number, z1: number, openings: readonly WallOpening[], size: number): MeshOutput {
  const a = pt(0, z0), b = pt(length, z0);
  const u: Vec3 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, 0];
  const onLine = new Set<number>(), onEnds = new Set<number>();
  for (const { s, z } of nodesInWall(a, u, length, z0, z1)) {
    const top = Math.abs(z - z0) < 1e-6 || Math.abs(z - z1) < 1e-6, end = Math.abs(s) < 1e-6 || Math.abs(s - length) < 1e-6;
    // A node inside the wall (a landing's edge resting on it) is met by a line each way.
    if (top || !end) onLine.add(Math.round(s * 1e6) / 1e6);
    if (end || !top) onEnds.add(Math.round(z * 1e6) / 1e6);
  }
  const stations = (lo: number, hi: number, fixed: Iterable<number>): number[] => {
    const keys = [lo];
    for (const x of [...fixed].filter((v) => v > lo + 1e-4 && v < hi - 1e-4).sort((p, q) => p - q)) if (x - keys[keys.length - 1]! > 1e-4) keys.push(x);
    keys.push(hi);
    const out: number[] = [keys[0]!];
    for (let i = 1; i < keys.length; i++) {
      const from = keys[i - 1]!, to = keys[i]!, n = Math.max(1, Math.ceil((to - from) / size - 1e-9));
      for (let k = 1; k <= n; k++) out.push(from + ((to - from) * k) / n);
    }
    return out;
  };
  const ss = stations(0, length, [...openings.flatMap((o) => [o.offset, o.offset + o.width]), ...onLine]);
  const zs = stations(z0, z1, [...openings.flatMap((o) => [z0 + o.sill, z0 + o.sill + o.height]), ...onEnds]);
  const inOpening = (s: number, z: number) => openings.some((o) => s > o.offset && s < o.offset + o.width && z > z0 + o.sill && z < z0 + o.sill + o.height);
  const index = new Map<string, number>();
  const points: Vec3[] = [];
  const at = (i: number, j: number) => {
    const k = `${i},${j}`;
    let id = index.get(k);
    if (id === undefined) { id = points.length; points.push(pt(ss[i]!, zs[j]!)); index.set(k, id); }
    return id;
  };
  const cells: number[][] = [];
  const used = new Set<string>();
  for (let i = 0; i + 1 < ss.length; i++) for (let j = 0; j + 1 < zs.length; j++) {
    if (inOpening((ss[i]! + ss[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2)) continue;
    cells.push([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)]);
    for (const k of [`${i},${j}`, `${i + 1},${j}`, `${i + 1},${j + 1}`, `${i},${j + 1}`]) used.add(k);
  }
  // A point is on the boundary where a cell around it is missing or it is on the outline.
  const boundary = new Set<number>();
  for (const [k, id] of index) {
    const [i, j] = k.split(',').map(Number) as [number, number];
    const around = [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]].filter(([p, q]) => p! >= 0 && q! >= 0 && p! + 1 < ss.length && q! + 1 < zs.length);
    if (around.length < 4 || around.some(([p, q]) => inOpening((ss[p!]! + ss[p! + 1]!) / 2, (zs[q!]! + zs[q! + 1]!) / 2))) boundary.add(id);
  }
  return { points, cells, structured: true, boundary, plane: { o: a, u, v: [0, 0, 1] } };
}

/** The model's nodes in a wall's plane, between its ends, floor and top: where along it and how high. */
function nodesInWall(a: Vec3, u: Vec3, length: number, z0: number, z1: number): Array<{ s: number; z: number; id: number }> {
  const out: Array<{ s: number; z: number; id: number }> = [];
  for (const n of modelStore.nodes.values()) {
    const d: Vec3 = [n.x - a[0], n.y - a[1], (n.z ?? 0) - z0];
    const s = d[0] * u[0] + d[1] * u[1];
    if (Math.abs(d[0] * u[1] - d[1] * u[0]) > 1e-4 || s < -1e-6 || s > length + 1e-6 || d[2] < -1e-6 || d[2] > z1 - z0 + 1e-6) continue;
    out.push({ s, z: n.z ?? 0, id: n.id });
  }
  return out;
}

/** Whether a member ends at node `id` coming from off the wall's line: a beam joined to the wall there keeps its node when the wall is meshed again. */
function framesInto(id: number, u: Vec3): boolean {
  const n = modelStore.nodes.get(id);
  if (!n) return false;
  for (const e of modelStore.elements.values()) {
    if (e.nodeI !== id && e.nodeJ !== id) continue;
    const o = modelStore.nodes.get(e.nodeI === id ? e.nodeJ : e.nodeI);
    if (!o) continue;
    const d: Vec3 = [o.x - n.x, o.y - n.y, (o.z ?? 0) - (n.z ?? 0)];
    const L = Math.hypot(d[0], d[1], d[2]);
    if (L > 1e-9 && Math.abs(d[0] * u[1] - d[1] * u[0]) > 1e-4) return true;
  }
  return false;
}

/** Whether an upright shell (a wall's) has node `id`. */
function onUprightShell(id: number): boolean {
  for (const q of modelStore.quads.values()) {
    if (!q.nodes.includes(id)) continue;
    const zs = q.nodes.map((n) => modelStore.nodes.get(n)?.z ?? 0);
    if (Math.max(...zs) - Math.min(...zs) > 1e-4 && q.nodes.some((n) => { const p = modelStore.nodes.get(n), o = modelStore.nodes.get(id); return !!p && !!o && Math.hypot(p.x - o.x, p.y - o.y) < 1e-6 && Math.abs((p.z ?? 0) - (o.z ?? 0)) > 1e-4; })) return true;
  }
  return false;
}

/** Mesh one storey of a wall with its openings onto the model, as `meshPanel` does a panel. */
export function meshWall(pt: (s: number, z: number) => Vec3, length: number, z0: number, z1: number, openings: readonly WallOpening[], o: { size: number; materialId: number; thickness: number; grid?: boolean }): Shells | { refused: string } {
  const { outline, holes } = wallOutline(pt, length, z0, z1, openings);
  const a = pt(0, z0), b = pt(length, z0);
  const u: Vec3 = [(b[0] - a[0]) / length, (b[1] - a[1]) / length, 0];
  // A node inside it, or on an end between floor and top where another wall meets it at a corner: the grid meets it.
  const found = nodesInWall(a, u, length, z0, z1);
  const inside = found.some(({ s, z }) => s > 1e-6 && s < length - 1e-6 && z > z0 + 1e-6 && z < z1 - 1e-6)
    || found.some(({ s, z, id }) => (s <= 1e-6 || s >= length - 1e-6) && z > z0 + 1e-6 && z < z1 - 1e-6 && onUprightShell(id))
    || found.some(({ s, id }) => s > 1e-6 && s < length - 1e-6 && framesInto(id, u));
  if (!openings.length && !inside && !o.grid) return meshPanel(outline, holes, o);
  const input: MeshInput = { outer: { kind: 'polygon', points: outline }, holes: holes.map((h) => ({ kind: 'polygon' as const, points: h })), size: o.size, element: 'quad' };
  const r = applyMesh(input, { materialId: o.materialId, thickness: o.thickness, splitBeams: true }, wallGridMesh(pt, length, z0, z1, openings, o.size));
  if (!r) return { refused: 'cannotMesh' };
  if (r.occupied) return { refused: 'occupied' };
  return { quads: r.quads, plates: r.plates };
}

/** Whether the openings fit inside a wall `length` long and `height` high, none overlapping another. */
export function openingsFit(openings: readonly WallOpening[], length: number, height: number): boolean {
  const fits = openings.every((w) => w.offset > 1e-6 && w.width > 0 && w.offset + w.width < length - 1e-6 && w.sill >= 0 && w.height > 0 && w.sill + w.height < height - 1e-6);
  const overlap = openings.some((w, i) => openings.some((v, j) => j > i && w.offset < v.offset + v.width && v.offset < w.offset + w.width));
  return fits && !overlap;
}

/**
 * A storey of a wall as a panel to mesh: `pt(s, z)` is the point `s` along the wall at height `z`. A
 * door reaches the floor, so it is a notch in the outline; a window is a hole inside it.
 */
export function wallOutline(pt: (s: number, z: number) => Vec3, length: number, z0: number, z1: number, openings: readonly WallOpening[]): { outline: Vec3[]; holes: Vec3[][] } {
  const doors = openings.filter((w) => w.sill <= 1e-6).sort((x, y) => x.offset - y.offset);
  const bottom: Vec3[] = [pt(0, z0), ...doors.flatMap((w) => [pt(w.offset, z0), pt(w.offset, z0 + w.height), pt(w.offset + w.width, z0 + w.height), pt(w.offset + w.width, z0)]), pt(length, z0)];
  const holes = openings.filter((w) => w.sill > 1e-6).map((w) => {
    const b = z0 + w.sill, t = b + w.height;
    return [pt(w.offset, b), pt(w.offset + w.width, b), pt(w.offset + w.width, t), pt(w.offset, t)];
  });
  return { outline: [...bottom, pt(length, z1), pt(0, z1)], holes };
}

type Shells = { quads: number[]; plates: number[] };

/**
 * Mesh a planar panel through the given corners, with holes, onto the model: welded to the nodes
 * already there, the members along its edges cut at its edge nodes. A panel already holding
 * shells in its plane is refused, not meshed twice.
 */
export function meshPanel(corners: Vec3[], holes: Vec3[][], o: { size: number; materialId: number; thickness: number }): Shells | { refused: string } {
  const input: MeshInput = { outer: { kind: 'polygon', points: corners }, holes: holes.map((h) => ({ kind: 'polygon' as const, points: h })), size: o.size, element: 'quad' };
  const r = applyMesh(input, { materialId: o.materialId, thickness: o.thickness, splitBeams: true });
  if (!r) return { refused: 'cannotMesh' };
  if (r.occupied) return { refused: 'occupied' };
  return { quads: r.quads, plates: r.plates };
}

/**
 * A wall along one grid axis, between two crossing axes, from one level to another, one per
 * storey. Openings, if any, repeat on every storey; one that does not fit inside the storey's
 * panel refuses the wall.
 */
export function placeWall(g: StructuralGrid, o: {
  axis: string; from: string; to: string; levelFrom: string; levelTo: string;
  thickness: number; materialId: number; meshSize: number; typology?: string; openings?: WallOpening[];
  /** The plates wait for the analysis to mesh them, as slabs do, rather than keeping the mesh made to place them. */
  meshAtSolve?: boolean;
}): PlaceResult {
  const a = g.axes.find((x) => x.id === o.axis);
  const p = g.axes.find((x) => x.id === o.from), q = g.axes.find((x) => x.id === o.to);
  const lv = levelsBetween(g, o.levelFrom, o.levelTo);
  if (!a || !p || !q || p.axis === a.axis || q.axis === a.axis || lv.length < 2) return { created: 0, elements: 0, shells: 0, refused: 'axes' };
  const pt = (s: number, z: number): Vec3 => (a.axis === 'x' ? [a.at, s, z] : [s, a.at, z]);
  const s0 = Math.min(p.at, q.at), length = Math.abs(q.at - p.at);
  const openings = o.openings ?? [];
  for (let k = 0; k + 1 < lv.length; k++) if (!openingsFit(openings, length, lv[k + 1]!.z - lv[k]!.z)) return { created: 0, elements: 0, shells: 0, refused: 'opening' };
  const name = nextName('M');
  let created = 0, shells = 0;
  let refused: string | undefined;
  modelStore.batch(() => {
    for (let k = 0; k + 1 < lv.length; k++) {
      const z0 = lv[k]!.z, z1 = lv[k + 1]!.z;
      const r = meshWall((s, z) => pt(s0 + s, z), length, z0, z1, openings, { size: o.meshSize, materialId: o.materialId, thickness: o.thickness });
      if ('refused' in r) { refused = r.refused; continue; }
      created++; shells += r.quads.length + r.plates.length;
      declare(name(), r, {
        kind: 'wall', provenance: 'declared', levelFrom: lv[k]!.id, levelTo: lv[k + 1]!.id, meshSize: o.meshSize,
        ...(o.typology ? { typology: o.typology } : {}),
        ...(openings.length ? { openings: openings.map((w) => ({ offset: w.offset, width: w.width, sill: w.sill, height: w.height })) } : {}),
      });
      if (__PUBLIC_FEATURES__.proPlatesUnified) {
        const made = platesFromShells([...r.quads.map((q) => `q${q}`), ...r.plates.map((q) => `p${q}`)], { size: o.meshSize });
        if (made.length && o.meshAtSolve && !clearPlateMesh(made).refused) shells -= r.quads.length + r.plates.length;
      }

    }
  });
  return { created, elements: 0, shells, ...(refused ? { refused } : {}) };
}

/**
 * A ramp: a slab across one bay of the grid that rises from one level at one end to another at
 * the other, along X or along Y. Meshed onto the model like a slab, cutting the beams at its two
 * ends; declared a slab of typology ramp.
 */
export function placeRamp(g: StructuralGrid, o: {
  x: [string, string]; y: [string, string]; levelLow: string; levelHigh: string; rises: 'x' | 'y';
  thickness: number; materialId: number; meshSize: number;
}): PlaceResult {
  const ax = (id: string) => g.axes.find((a) => a.id === id);
  const [x0, x1, y0, y1] = [ax(o.x[0]), ax(o.x[1]), ax(o.y[0]), ax(o.y[1])];
  const lo = g.levels.find((l) => l.id === o.levelLow), hi = g.levels.find((l) => l.id === o.levelHigh);
  if (!x0 || !x1 || !y0 || !y1 || !lo || !hi || x0.at === x1.at || y0.at === y1.at || lo.z === hi.z) return { created: 0, elements: 0, shells: 0, refused: 'ramp' };
  const [xa, xb] = [Math.min(x0.at, x1.at), Math.max(x0.at, x1.at)], [ya, yb] = [Math.min(y0.at, y1.at), Math.max(y0.at, y1.at)];
  const z = (x: number, y: number) => (o.rises === 'x' ? (x === xa ? lo.z : hi.z) : (y === ya ? lo.z : hi.z));
  const corners: Vec3[] = [[xa, ya, z(xa, ya)], [xb, ya, z(xb, ya)], [xb, yb, z(xb, yb)], [xa, yb, z(xa, yb)]];
  let out: PlaceResult = { created: 0, elements: 0, shells: 0 };
  modelStore.batch(() => {
    const r = meshPanel(corners, [], { size: o.meshSize, materialId: o.materialId, thickness: o.thickness });
    if ('refused' in r) { out = { ...out, refused: r.refused }; return; }
    declare(nextName('L')(), r, {
      kind: 'slab', provenance: 'declared', typology: 'ramp',
      levelFrom: lo.z < hi.z ? lo.id : hi.id, levelTo: lo.z < hi.z ? hi.id : lo.id,
    });
    out = { created: 1, elements: 0, shells: r.quads.length + r.plates.length };
  });
  return out;
}

