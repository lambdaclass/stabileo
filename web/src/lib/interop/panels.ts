import { generateMesh, MAX_MESH_CELLS, type MeshOutput, type SideSpec } from '../model/edit/mesher';
import { rectGrid, type RectGridInput } from '../model/edit/rect-grid';
import { frameAlong, type GridFrame } from '../model/edit/grid-mesh';
import { axisStations, linesAlong, type AxisLines } from '../model/edit/tartan';
import { mitc4Distorted } from '../model/physical/plate';
import { cross, dot, norm, sub } from './axes';
import { placeId, splitAlong, pieceAt, type FramePiece, type RawLine } from './frame-builder';
import type { ExchangeModel, XLoad, XMember, XNode, XShell, Vec3 } from './exchange';

/** A floor, wall or plate as its program gives it: an outline, openings, a thickness, before Stabileo meshes it. */
export interface XPanel { id: string; outline: Vec3[]; openings?: Vec3[][]; thickness: number; material: string }

export interface PanelMesh { panel: XPanel; points: Vec3[]; cells: number[][] }

/** A uniform pressure on a panel, over the whole of it or the part inside `outline`. */
export interface PanelLoad { case: string; panel: string; frame: 'global' | 'local'; q: number; dir?: Vec3; outline?: Vec3[] }

export const PANEL_TOL = 1e-3;

export function newellNormal(pts: readonly Vec3[]): Vec3 {
  let nx = 0, ny = 0, nz = 0;
  for (let k = 0; k < pts.length; k++) {
    const a = pts[k]!, b = pts[(k + 1) % pts.length]!;
    nx += (a[1] - b[1]) * (a[2] + b[2]);
    ny += (a[2] - b[2]) * (a[0] + b[0]);
    nz += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return [nx / 2, ny / 2, nz / 2];
}

export const polygonArea = (pts: readonly Vec3[]) => norm(newellNormal(pts));

/**
 * The element size a panel would be meshed at alone: about 64 elements on it, between 0.5 and 2 m.
 * Panels meshed together take the median of theirs, so they share one set of lines.
 */
export function panelSize(p: XPanel): number {
  const a = polygonArea(p.outline) - (p.openings ?? []).reduce((s, o) => s + polygonArea(o), 0);
  return Math.min(2, Math.max(0.5, Math.sqrt(Math.max(a, 0) / 64)));
}

const onSegment = (p: Vec3, a: Vec3, b: Vec3): boolean => {
  const d = sub(b, a), len = norm(d);
  if (len <= PANEL_TOL) return norm(sub(p, a)) <= PANEL_TOL;
  const t = dot(sub(p, a), d) / len;
  if (t < -PANEL_TOL || t > len + PANEL_TOL) return false;
  return norm(sub(sub(p, a), [d[0] * t / len, d[1] * t / len, d[2] * t / len])) <= PANEL_TOL;
};

/** Whether the points the panel shares with the frame hold it: three of them not in one line. */
function holds(shared: readonly Vec3[]): boolean {
  if (shared.length < 3) return false;
  const a = shared[0]!;
  const b = shared.find((p) => norm(sub(p, a)) > 10 * PANEL_TOL);
  if (!b) return false;
  return shared.some((c) => norm(cross(sub(b, a), sub(c, a))) > 10 * PANEL_TOL * norm(sub(b, a)));
}

export interface MeshedPanels {
  meshes: PanelMesh[];
  /** Panels the mesher could not mesh: out of one plane, folded, or past its caps. */
  refused: string[];
  /** Panels that touch the frame at fewer than three points out of a line: they would float. */
  loose: string[];
}

/**
 * Each panel meshed by Stabileo's own meshers, as its plates are: a grid of rectangles on lines
 * shared by all the panels where its sides run along two directions (openings included), else the
 * general mesher, in triangles where its quadrilaterals would be distorted (the solver withholds
 * results on any distorted one); the lines in its plane followed as mesh
 * edges (a beam on the slab's edge or across it shares the slab's nodes) and the given points in
 * it kept as mesh vertices (a column under the slab). A panel the frame, or a panel already
 * meshed, does not hold at three points out of a line is left out rather than left floating;
 * a meshed panel's points are stations for the panels meshed after it, so a slab on a wall
 * shares the wall's nodes along their edge.
 */
export function meshPanels(panels: readonly XPanel[], lines: readonly RawLine[], anchors: readonly Vec3[], size?: (p: XPanel) => number): MeshedPanels {
  const out: MeshedPanels = { meshes: [], refused: [], loose: [] };
  const sizes = panels.map((p) => (size ? size(p) : panelSize(p))).sort((a, b) => a - b);
  const h = sizes.length ? sizes[Math.floor(sizes.length / 2)]! : 1;
  const grid = globalLines(panels, lines, anchors, h);
  let pending = [...panels];
  for (let progress = true; progress && pending.length;) {
    progress = false;
    const next: XPanel[] = [];
    for (const panel of pending) {
      const neighbours = out.meshes.flatMap((m) => m.points);
      const r = meshOne(panel, lines, [...anchors, ...neighbours], neighbours, h, grid);
      if (r === 'refused') { out.refused.push(panel.id); continue; }
      if (r === 'loose') { next.push(panel); continue; }
      out.meshes.push(r);
      progress = true;
    }
    pending = next;
  }
  out.loose.push(...pending.map((p) => p.id));
  for (let dropped = true; dropped;) {
    dropped = false;
    const bad = hangingAt(out.meshes);
    if (bad >= 0) { out.refused.push(out.meshes[bad]!.panel.id); out.meshes.splice(bad, 1); dropped = true; }
    for (let k = 0; k < out.meshes.length; k++) {
      const m = out.meshes[k]!;
      const held = [...anchors, ...out.meshes.filter((_, q) => q !== k).flatMap((q) => q.points)];
      if (!holds(m.points.filter((p) => held.some((a) => norm(sub(a, p)) <= PANEL_TOL) || lines.some((l) => onSegment(p, l.start, l.end))))) {
        out.loose.push(m.panel.id); out.meshes.splice(k, 1); dropped = true; break;
      }
    }
  }
  return out;
}

/** The edges of a mesh that only one cell has: its outline and the edges of its openings. */
function boundaryEdges(m: PanelMesh): Array<[Vec3, Vec3]> {
  const count = new Map<string, [number, number, number]>();
  for (const c of m.cells) for (let k = 0; k < c.length; k++) {
    const a = c[k]!, b = c[(k + 1) % c.length]!;
    const key = a < b ? `${a},${b}` : `${b},${a}`;
    const e = count.get(key);
    count.set(key, e ? [e[0], e[1], e[2] + 1] : [a, b, 1]);
  }
  return [...count.values()].filter((e) => e[2] === 1).map((e) => [m.points[e[0]]!, m.points[e[1]]!]);
}

/** The index of a mesh with a node in the middle of another mesh's edge, the later of the two, or −1: a junction the solver refuses. */
function hangingAt(meshes: readonly PanelMesh[]): number {
  const edges = meshes.map(boundaryEdges);
  const box = (pts: readonly Vec3[]) => [0, 1, 2].map((k) => [Math.min(...pts.map((p) => p[k]!)) - PANEL_TOL, Math.max(...pts.map((p) => p[k]!)) + PANEL_TOL] as const);
  const boxes = meshes.map((m) => box(m.points));
  for (let y = 1; y < meshes.length; y++) for (let x = 0; x < y; x++) {
    if (!boxes[x]!.every(([lo, hi], k) => boxes[y]![k]![0] <= hi && boxes[y]![k]![1] >= lo)) continue;
    for (const [pa, pb] of [[x, y], [y, x]] as const) {
      const points = edges[pb]!.flat();
      for (const [a, b] of edges[pa]!) {
        for (const p of points) {
          if (norm(sub(p, a)) <= PANEL_TOL || norm(sub(p, b)) <= PANEL_TOL) continue;
          if (onSegment(p, a, b)) return y;
        }
      }
    }
  }
  return -1;
}

type PanelConstraints = {
  frame: GridFrame | null;
  lines?: RectGridInput['lines'];
  fixedPoints?: Vec3[];
  fixedSegments?: Array<[Vec3, Vec3]>;
  maxCells?: number;
};

/** Mesh one face, independently of how the reader establishes its supports.
 * Readers supply their own grid stations. Only prepare the more expensive
 * constraints if the grid fails. Without a fallback, require that exact grid. */
export function meshPanel(
  panel: XPanel, size: number, constraints: PanelConstraints,
  prepareFallback?: () => { sides?: SideSpec[]; fixedPoints?: Vec3[] } | null,
): MeshOutput | null {
  const { frame, lines, fixedPoints, fixedSegments, maxCells = MAX_MESH_CELLS } = constraints;
  const holes = (panel.openings ?? []).filter(o => o.length >= 3);
  const distorted = (m: MeshOutput) => m.cells.some(c => c.length === 4 && mitc4Distorted(c.map(i => m.points[i]!)));
  try {
    let mesh = frame && rectGrid({
      frame, outer: panel.outline, holes, a: size, b: size, element: 'quad',
      maxCells, fixedPoints, fixedSegments, lines,
    });
    if (!mesh) {
      const extra = prepareFallback?.();
      if (!extra) return null;
      const input = {
        outer: { kind: 'polygon' as const, points: panel.outline },
        holes: holes.map(points => ({ kind: 'polygon' as const, points })),
        size, fixedPoints, fixedSegments, ...extra,
      };
      mesh = generateMesh({ ...input, element: 'quad' });
      if (mesh && distorted(mesh)) mesh = generateMesh({ ...input, element: 'tri' });
    }
    if (!mesh || !mesh.cells.length || mesh.cells.length > maxCells || distorted(mesh)) return null;
    return mesh;
  } catch {
    return null;
  }
}

function meshOne(panel: XPanel, lines: readonly RawLine[], anchors: readonly Vec3[], neighbours: readonly Vec3[], h: number, grid: AxisLines): PanelMesh | 'refused' | 'loose' {
  const lo = [0, 1, 2].map((k) => Math.min(...panel.outline.map((p) => p[k]!)) - PANEL_TOL);
  const hi = [0, 1, 2].map((k) => Math.max(...panel.outline.map((p) => p[k]!)) + PANEL_TOL);
  const near = (p: Vec3) => p.every((c, k) => c >= lo[k]! && c <= hi[k]!);
  const segs = lines.filter((l) => [0, 1, 2].every((k) => Math.max(l.start[k]!, l.end[k]!) >= lo[k]! && Math.min(l.start[k]!, l.end[k]!) <= hi[k]!));
  const pts = anchors.filter(near);
  const fixedPoints = [...pts, ...segs.flatMap((l) => [l.start, l.end])];
  const fixedSegments = segs.map((l) => [l.start, l.end] as [Vec3, Vec3]);
  const frame = panelFrame(panel);
  const mesh = meshPanel(panel, h, {
    frame, fixedPoints, fixedSegments,
    lines: frame ? { u: linesAlong(grid, frame.o, frame.u), v: linesAlong(grid, frame.o, frame.v) } : undefined,
  }, () => {
    const near2 = neighbours.filter(near);
    return { sides: panel.outline.map((a, k) => sideStations(a, panel.outline[(k + 1) % panel.outline.length]!, near2, h)) };
  });
  if (!mesh) return 'refused';
  const shared = mesh.points.filter((p) => pts.some((a) => norm(sub(a, p)) <= PANEL_TOL) || segs.some((l) => onSegment(p, l.start, l.end)));
  if (!holds(shared)) return 'loose';
  return { panel, points: mesh.points, cells: mesh.cells };
}

/** The panel's plane with its u along global X where X lies in it, else along Y: the axes the global lines run along. */
function panelFrame(panel: XPanel): GridFrame | null {
  const n0 = newellNormal(panel.outline), len = norm(n0);
  if (len < 1e-12) return null;
  const n: Vec3 = [n0[0] / len, n0[1] / len, n0[2] / len];
  const o = panel.outline[0]!;
  const any = Math.abs(n[0]) < 0.9 ? [1, 0, 0] as Vec3 : [0, 1, 0] as Vec3;
  const u0 = cross(any, n), ul = norm(u0);
  const u: Vec3 = [u0[0] / ul, u0[1] / ul, u0[2] / ul];
  return frameAlong({ o, u, v: cross(n, u), n }, [1, 0, 0]);
}

/**
 * One set of lines along each global axis for every panel meshed together (`model/edit/tartan.ts`,
 * as Stabileo's own plates mesh): each panel's corners, the points and members on it, filled at
 * no more than `h`. A panel whose side runs along an axis takes that axis's lines, so a wall and a
 * slab meet on the same nodes by construction.
 */
function globalLines(panels: readonly XPanel[], lines: readonly RawLine[], anchors: readonly Vec3[], h: number): AxisLines {
  const forced: [number[], number[], number[]] = [[], [], []];
  for (const p of panels) {
    const n = newellNormal(p.outline), len = norm(n) || 1;
    const inPlane = (q: Vec3) => inPlaneOf([q], p);
    const pts = [...p.outline, ...(p.openings ?? []).flat(), ...anchors.filter(inPlane), ...lines.flatMap((l) => (inPlane(l.start) && inPlane(l.end) ? [l.start, l.end] : []))];
    for (const k of [0, 1, 2] as const) if (Math.abs(n[k] / len) < 1e-6) for (const q of pts) forced[k].push(q[k]);
  }
  return forced.map((v) => (v.length ? axisStations(v, h) : [])) as unknown as AxisLines;
}

/**
 * Where a side's points go so it meets a mesh already along it node for node: that mesh's points
 * over the stretch it covers, equal steps of about `h` over the rest. An empty spec, the
 * mesher's own spacing, when no meshed panel lies along the side.
 */
function sideStations(a: Vec3, b: Vec3, neighbours: readonly Vec3[], h: number): SideSpec {
  const d = sub(b, a), L = norm(d);
  if (L <= PANEL_TOL) return {};
  const ts = neighbours.filter((p) => onSegment(p, a, b)).map((p) => dot(sub(p, a), d) / (L * L));
  const inner = ts.filter((t) => t * L > PANEL_TOL && (1 - t) * L > PANEL_TOL);
  if (!inner.length) return {};
  const lo = ts.some((t) => t * L <= PANEL_TOL) ? 0 : Math.min(...inner), hi = ts.some((t) => (1 - t) * L <= PANEL_TOL) ? 1 : Math.max(...inner);
  const fill = (from: number, to: number) => {
    const n = Math.max(1, Math.round(((to - from) * L) / h));
    return Array.from({ length: n - 1 }, (_, k) => from + ((to - from) * (k + 1)) / n);
  };
  const all = [...fill(0, lo), ...(lo > 0 ? [lo] : []), ...inner, ...(hi < 1 ? [hi] : []), ...fill(hi, 1)].sort((p, q) => p - q);
  const stations = all.filter((t, k) => t > 1e-9 && t < 1 - 1e-9 && (k === 0 || t - all[k - 1]! > 1e-9));
  return stations.length ? { stations } : {};
}

/** The shells of the meshes, their corners the nodes `nodeAt` finds; a cell that collapses is dropped. */
export function panelShells(meshes: readonly PanelMesh[], nodeAt: (p: Vec3) => string | undefined): Map<string, XShell[]> {
  const out = new Map<string, XShell[]>();
  for (const m of meshes) {
    const list: XShell[] = [];
    m.cells.forEach((cell) => {
      const nodes = cell.map((i) => nodeAt(m.points[i]!));
      if (nodes.some((n) => !n) || new Set(nodes).size !== nodes.length || nodes.length < 3 || nodes.length > 4) return;
      list.push({ id: `${m.panel.id}#${list.length + 1}`, nodes: nodes as string[], material: m.panel.material, thickness: m.panel.thickness });
    });
    if (list.length) out.set(m.panel.id, list);
  }
  return out;
}

/** Whether a point lies inside a polygon, in the plane of the polygon (both projected on its normal). */
export function insidePolygon(p: Vec3, poly: readonly Vec3[]): boolean {
  const n = newellNormal(poly);
  const ax = Math.abs(n[0]) >= Math.abs(n[1]) && Math.abs(n[0]) >= Math.abs(n[2]) ? 0 : Math.abs(n[1]) >= Math.abs(n[2]) ? 1 : 2;
  const [u, v] = ax === 0 ? [1, 2] : ax === 1 ? [0, 2] : [0, 1];
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!, b = poly[j]!;
    if ((a[v]! > p[v]!) !== (b[v]! > p[v]!) && p[u]! < ((b[u]! - a[u]!) * (p[v]! - a[v]!)) / (b[v]! - a[v]!) + a[u]!) inside = !inside;
  }
  return inside;
}

/** Each panel load as the same pressure on the panel's shells, or those whose centre is inside its outline. */
export function panelPressures(loads: readonly PanelLoad[], shells: ReadonlyMap<string, XShell[]>, at: (node: string) => Vec3): XLoad[] {
  const out: XLoad[] = [];
  for (const l of loads) {
    for (const s of shells.get(l.panel) ?? []) {
      if (l.outline) {
        const pts = s.nodes.map(at);
        const c: Vec3 = [0, 1, 2].map((k) => pts.reduce((acc, p) => acc + p[k]!, 0) / pts.length) as Vec3;
        if (!insidePolygon(c, l.outline)) continue;
      }
      out.push({ kind: 'shellPressure', case: l.case, shell: s.id, frame: l.frame, q: l.q, ...(l.dir ? { dir: l.dir } : {}) });
    }
  }
  return out;
}

/**
 * The model's members cut at the given nodes where they lie strictly inside them, each piece
 * `id#k` from its start: its loads, the releases and offsets at its ends, and self-weight
 * lists follow the pieces.
 */
export function splitMembersAt(x: ExchangeModel, nodes: readonly XNode[]): void {
  if (!nodes.length) return;
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const cell = 1;
  const grid = new Map<string, XNode[]>();
  for (const n of nodes) {
    const k = [n.x, n.y, n.z].map((c) => Math.floor(c / cell)).join(',');
    grid.set(k, [...(grid.get(k) ?? []), n]);
  }
  const pieces = new Map<string, FramePiece[]>();
  const members: XMember[] = [];
  for (const m of x.members) {
    const a = at.get(m.i)!, b = at.get(m.j)!;
    const d = sub(b, a), len = norm(d);
    const u: Vec3 = [d[0] / len, d[1] / len, d[2] / len];
    const lo = [0, 1, 2].map((k) => Math.floor((Math.min(a[k]!, b[k]!) - PANEL_TOL) / cell));
    const hi = [0, 1, 2].map((k) => Math.floor((Math.max(a[k]!, b[k]!) + PANEL_TOL) / cell));
    const cells = (hi[0]! - lo[0]! + 1) * (hi[1]! - lo[1]! + 1) * (hi[2]! - lo[2]! + 1);
    const candidates: XNode[] = [];
    if (cells <= 4096) { for (let i = lo[0]!; i <= hi[0]!; i++) for (let j = lo[1]!; j <= hi[1]!; j++) for (let k = lo[2]!; k <= hi[2]!; k++) candidates.push(...(grid.get(`${i},${j},${k}`) ?? [])); }
    else candidates.push(...nodes);
    const cuts = candidates.flatMap((n) => {
      const w = sub([n.x, n.y, n.z], a);
      const t = dot(w, u);
      if (t <= PANEL_TOL || t >= len - PANEL_TOL || n.id === m.i || n.id === m.j) return [];
      return norm(sub(w, [u[0] * t, u[1] * t, u[2] * t])) <= PANEL_TOL ? [{ n: n.id, t }] : [];
    }).sort((p, q) => p.t - q.t);
    if (!cuts.length) { members.push(m); continue; }
    const stops = [{ n: m.i, t: 0 }, ...cuts.filter((c, k) => k === 0 || c.t - cuts[k - 1]!.t > PANEL_TOL), { n: m.j, t: len }];
    const list: FramePiece[] = stops.slice(1).map((s, k) => ({ id: `${m.id}#${k + 1}`, i: stops[k]!.n, j: s.n, from: stops[k]!.t, to: s.t }));
    pieces.set(m.id, list);
    list.forEach((p, k) => {
      const { releaseI, releaseJ, offset, ...rest } = m;
      const off = offset && ((k === 0 && offset.i) || (k === list.length - 1 && offset.j))
        ? { frame: offset.frame, ...(k === 0 && offset.i ? { i: offset.i } : {}), ...(k === list.length - 1 && offset.j ? { j: offset.j } : {}) } : undefined;
      members.push({ ...rest, id: p.id, i: p.i, j: p.j, ...(k === 0 && releaseI ? { releaseI } : {}), ...(k === list.length - 1 && releaseJ ? { releaseJ } : {}), ...(off ? { offset: off } : {}) });
    });
  }
  if (!pieces.size) return;
  x.members = members;
  const lengthOf = (id: string) => { const l = pieces.get(id); return l ? l[l.length - 1]!.to : undefined; };
  x.loads = x.loads.flatMap((l): XLoad[] => {
    if (l.kind === 'memberLine' && pieces.has(l.member)) {
      const len = lengthOf(l.member)!;
      return splitAlong(pieces.get(l.member)!, l.a ?? 0, l.b ?? len, l.q1, l.q2).map((s) => {
        const whole = s.a < 1e-9 && Math.abs(s.b - (s.piece.to - s.piece.from)) < 1e-9;
        return { ...l, member: s.piece.id, q1: s.q1, q2: s.q2, ...(whole ? { a: undefined, b: undefined } : { a: s.a, b: s.b }) };
      }).map((q) => Object.fromEntries(Object.entries(q).filter(([, v]) => v !== undefined)) as XLoad);
    }
    if (l.kind === 'memberPoint' && pieces.has(l.member)) {
      const hit = pieceAt(pieces.get(l.member)!, l.a)!;
      return [{ ...l, member: hit.piece.id, a: hit.a }];
    }
    if (l.kind === 'memberTemperature' && pieces.has(l.member)) return pieces.get(l.member)!.map((p) => ({ ...l, member: p.id }));
    return [l];
  });
  for (const c of x.loadCases) {
    if (c.selfWeight?.members) c.selfWeight = { ...c.selfWeight, members: c.selfWeight.members.flatMap((id) => pieces.get(id)?.map((p) => p.id) ?? [id]) };
  }
}

/**
 * Panels meshed into a model already built (SAP2000, ETABS): the mesh's nodes welded to the
 * model's, members cut where mesh nodes fall inside them, the shells and their pressures added.
 * Returns the panels that were not meshed, for the caller to bring in another way.
 */
export function meshIntoModel(x: ExchangeModel, panels: readonly XPanel[], loads: readonly PanelLoad[]): { refused: string[]; loose: string[]; meshed: Map<string, XShell[]> } {
  const at = new Map(x.nodes.map((n) => [n.id, [n.x, n.y, n.z] as Vec3]));
  const lines: RawLine[] = x.members.map((m) => ({ id: m.id, start: at.get(m.i)!, end: at.get(m.j)! }));
  const anchors = [...new Set([...x.members.flatMap((m) => [m.i, m.j]), ...x.supports.map((s) => s.node), ...x.shells.flatMap((s) => s.nodes)])].map((id) => at.get(id)!).filter(Boolean);
  const r = meshPanels(panels, lines, anchors);
  const cell = 4 * PANEL_TOL;
  const buckets = new Map<string, XNode[]>();
  const put = (n: XNode) => { const k = [n.x, n.y, n.z].map((c) => Math.floor(c / cell)).join(','); buckets.set(k, [...(buckets.get(k) ?? []), n]); };
  for (const n of x.nodes) put(n);
  const ids = new Set(x.nodes.map((n) => n.id));
  const fresh: XNode[] = [];
  const nodeAt = (p: Vec3): string => {
    const [cx, cy, cz] = p.map((c) => Math.floor(c / cell));
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
      for (const n of buckets.get(`${cx! + dx},${cy! + dy},${cz! + dz}`) ?? []) if (Math.hypot(n.x - p[0], n.y - p[1], n.z - p[2]) <= PANEL_TOL) return n.id;
    }
    let id = placeId(p);
    while (ids.has(id)) id = `${id}'`;
    ids.add(id);
    const n: XNode = { id, x: p[0], y: p[1], z: p[2] };
    x.nodes.push(n); put(n); fresh.push(n); at.set(id, p);
    return id;
  };
  const shells = panelShells(r.meshes, nodeAt);
  splitMembersAt(x, fresh);
  for (const list of shells.values()) x.shells.push(...list);
  x.loads.push(...panelPressures(loads.filter((l) => shells.has(l.panel)), shells, (n) => at.get(n)!));
  return { refused: r.refused, loose: r.loose, meshed: shells };
}

/** The mesh points of every meshed panel, as points a frame must have nodes at. */
export function meshPoints(meshes: readonly PanelMesh[], pointId = placeId): Array<{ id: string; at: Vec3 }> {
  const seen = new Map<string, Vec3>();
  for (const m of meshes) for (const p of m.points) seen.set(pointId(p), p);
  return [...seen].map(([id, at]) => ({ id, at }));
}

/** Whether every point of `outline` lies in the plane of `panel`. */
export function inPlaneOf(outline: readonly Vec3[], panel: XPanel): boolean {
  const n = newellNormal(panel.outline), len = norm(n);
  if (len < 1e-12) return false;
  const u: Vec3 = [n[0] / len, n[1] / len, n[2] / len];
  const o = panel.outline[0]!;
  return outline.every((p) => Math.abs(dot(sub(p, o), u)) <= 10 * PANEL_TOL);
}

/**
 * An area load as pressure on the shells of the meshed panel it lies on (its outline in the
 * panel's plane, over the panel), on the shells whose centre it covers: none in an opening;
 * null when it lies on none, so the caller carries it to the members instead.
 */
export function areaLoadOnPanels(c: string, outline: readonly Vec3[], force: Vec3, meshes: readonly PanelMesh[], shells: ReadonlyMap<string, XShell[]>, at: (node: string) => Vec3): XLoad[] | null {
  const q = norm(force);
  if (q < 1e-12 || outline.length < 3) return null;
  const centre: Vec3 = [0, 1, 2].map((k) => outline.reduce((s, p) => s + p[k]!, 0) / outline.length) as Vec3;
  for (const m of meshes) {
    if (!shells.has(m.panel.id) || !inPlaneOf(outline, m.panel)) continue;
    if (!insidePolygon(centre, m.panel.outline) && !outline.some((p) => insidePolygon(p, m.panel.outline))) continue;
    const out = panelPressures([{ case: c, panel: m.panel.id, frame: 'global', q, dir: [force[0] / q, force[1] / q, force[2] / q], outline: [...outline] }], shells, at);
    if (out.length) return out;
  }
  return null;
}
