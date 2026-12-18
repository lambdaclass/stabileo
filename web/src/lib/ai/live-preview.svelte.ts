import type { Fragment } from '../model/edit/fragment';
import { is3DWorkspace } from '../utils/workspace';
import { applyRepeat, parseRepeat } from './capabilities/repeat';
import { MAX_CREATE_MODEL_ENTRIES } from './capabilities/actions';
import { profileByName } from '../data/steel-profiles';

/** Lines and outlines to draw, enough for the ghost: node positions, members by their ends, shells by their corners. */
export interface PreviewGeometry {
  nodes: Array<{ id: number; x: number; y: number; z: number }>;
  elements: Array<{ nodeI: number; nodeJ: number }>;
  shells: number[][];
  /** The same members and panels with their sizes, for a view drawn with sections. */
  solids: PreviewSolid[];
}

/**
 * A member as a prism along a→b: `w` across it horizontally, `h` up (a column's `w` along X and
 * `h` along Y, turned by `angle`°); `hang` puts a beam's top on its line. A panel as a slab of
 * thickness `t` under its outline, or a wall `t` thick standing on its line from `z0` to `z1`.
 */
export type PreviewSolid =
  | { kind: 'member'; a: P; b: P; w: number; h: number; angle?: number; hang?: boolean; profile?: string }
  | { kind: 'slab'; outline: P[]; t: number }
  | { kind: 'wall'; a: [number, number]; b: [number, number]; z0: number; z1: number; t: number };

type P = [number, number, number];
const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const obj = (v: unknown): Record<string, unknown> | null => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null);
const list = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const xy = (v: unknown): [number, number] | null => {
  const a = list(v);
  return num(a[0]) && num(a[1]) ? [a[0], a[1]] : null;
};

class Builder {
  private ids = new Map<string, number>();
  readonly g: PreviewGeometry = { nodes: [], elements: [], shells: [], solids: [] };
  node(p: P): number {
    const key = p.map((v) => Math.round(v * 1000)).join(',');
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.ids.size + 1;
      this.ids.set(key, id);
      this.g.nodes.push({ id, x: p[0], y: p[1], z: p[2] });
    }
    return id;
  }
  line(a: P, b: P, size?: { w: number; h: number; angle?: number; hang?: boolean }) {
    this.g.elements.push({ nodeI: this.node(a), nodeJ: this.node(b) });
    if (size && size.w > 0 && size.h > 0) this.g.solids.push({ kind: 'member', a, b, ...size });
  }
  shell(ps: P[], slab?: number) {
    if (ps.length < 3) return;
    this.g.shells.push(ps.map((p) => this.node(p)));
    if (slab && slab > 0) this.g.solids.push({ kind: 'slab', outline: ps, t: slab });
  }
  wall(a: [number, number], b: [number, number], z0: number, z1: number, t: number) {
    this.shell([[a[0], a[1], z0], [b[0], b[1], z0], [b[0], b[1], z1], [a[0], a[1], z1]]);
    if (t > 0) this.g.solids.push({ kind: 'wall', a, b, z0, z1, t });
  }
}

const rect = (v: unknown, fallback: { b: number; h: number }) => {
  const o = obj(v);
  return { w: num(o?.b) ? o.b : fallback.b, h: num(o?.h) ? o.h : fallback.h };
};

function gridBuilding(input: Record<string, unknown>): PreviewGeometry {
  const ax = list(input.axes_x).filter(num), ay = list(input.axes_y).filter(num);
  const col = rect(input.column_section, { b: 0.3, h: 0.3 }), beam = rect(input.beam_section, { b: 0.2, h: 0.4 });
  const slabT = num(input.slab_thickness) ? input.slab_thickness : 0.12, wallT = num(input.wall_thickness) ? input.wall_thickness : 0.2;
  const b = new Builder();
  const byName = new Map<string, Record<string, unknown>>();
  const at = (c: unknown): [number, number] | null => {
    const ij = list(c);
    const i = ij[0], j = ij[1];
    return num(i) && num(j) && ax[i] !== undefined && ay[j] !== undefined ? [ax[i]!, ay[j]!] : null;
  };
  let below: number | null = null;
  for (const raw of list(input.levels)) {
    const own = obj(raw);
    if (!own || !num(own.elevation)) continue;
    const like = typeof own.same_as === 'string' ? byName.get(own.same_as) : undefined;
    const l = like ? { ...like, ...own } : own;
    if (typeof own.name === 'string') byName.set(own.name, l);
    const z = own.elevation;
    if (below !== null) {
      for (const c of list(l.columns)) { const p = at(c); if (p) b.line([p[0], p[1], below], [p[0], p[1], z], col); }
      for (const w of list(l.walls)) {
        const r = obj(w), p = at(r?.from), q = at(r?.to);
        if (p && q) b.wall(p, q, below, z, wallT);
      }
    }
    for (const r of list(l.beams)) {
      const o = obj(r), p = at(o?.from), q = at(o?.to);
      if (p && q) b.line([p[0], p[1], z], [q[0], q[1], z], { ...beam, hang: true });
    }
    for (const c of list(l.slabs)) {
      const ij = list(c);
      const i = ij[0], j = ij[1];
      if (!num(i) || !num(j) || ax[i + 1] === undefined || ay[j + 1] === undefined) continue;
      const [x0, x1, y0, y1] = [ax[i]!, ax[i + 1]!, ay[j]!, ay[j + 1]!];
      b.shell([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], slabT);
    }
    below = z;
  }
  return b.g;
}

function planBuilding(input: Record<string, unknown>): PreviewGeometry {
  const z = new Map<string, number>();
  for (const raw of list(input.levels)) { const l = obj(raw); if (l && typeof l.name === 'string' && num(l.elevation)) z.set(l.name, l.elevation); }
  const lv = (v: unknown) => (typeof v === 'string' ? z.get(v) : undefined);
  const onLevels = (o: Record<string, unknown> | null) => (Array.isArray(o?.levels) ? o.levels : [o?.level]).map(lv).filter((v): v is number => v !== undefined);
  const size = (o: Record<string, unknown> | null) => (o && num(o.b) && num(o.h) ? { w: o.b, h: o.h } : undefined);
  const b = new Builder();
  for (const raw of list(input.columns)) {
    const o = obj(raw), p = xy(o?.at), z0 = lv(o?.from), z1 = lv(o?.to), s = size(o);
    if (p && z0 !== undefined && z1 !== undefined) b.line([p[0], p[1], z0], [p[0], p[1], z1], s && { ...s, angle: num(o?.angle) ? o.angle : 0 });
  }
  for (const raw of list(input.walls)) {
    const o = obj(raw), p = xy(o?.from), q = xy(o?.to), z0 = lv(o?.bottom), z1 = lv(o?.top);
    if (p && q && z0 !== undefined && z1 !== undefined) b.wall(p, q, z0, z1, num(o?.thickness) ? o.thickness : 0.2);
  }
  for (const raw of list(input.beams)) {
    const o = obj(raw), p = xy(o?.from), q = xy(o?.to), s = size(o);
    if (p && q) for (const zz of onLevels(o)) b.line([p[0], p[1], zz], [q[0], q[1], zz], s && { ...s, hang: o?.flat !== true });
  }
  for (const raw of list(input.slabs)) {
    const o = obj(raw);
    const pts = list(o?.outline).map(xy).filter((p): p is [number, number] => !!p);
    if (pts.length >= 3) for (const zz of onLevels(o)) b.shell(pts.map(([x, y]) => [x, y, zz]), num(o?.thickness) ? o.thickness : 0.12);
  }
  for (const raw of list(input.stairs)) {
    const o = obj(raw), z0 = lv(o?.bottom), z1 = lv(o?.top);
    const path = list(o?.path).map(xy).filter((p): p is [number, number] => !!p);
    if (z0 === undefined || z1 === undefined || path.length < 2) continue;
    path.slice(1).forEach((q, k) => {
      const p = path[k]!, t0 = k / (path.length - 1), t1 = (k + 1) / (path.length - 1);
      b.line([p[0], p[1], z0 + (z1 - z0) * t0], [q[0], q[1], z0 + (z1 - z0) * t1]);
    });
  }
  return b.g;
}

type Entry = [number, Record<string, unknown>];

/** A member whose section is not in the catalogue still shows, as a thin bar, so the view with sections never drops it. */
const UNKNOWN_SIDE_M = 0.06;

function freeModel(input: Record<string, unknown>): PreviewGeometry {
  const names = new Map<number, string>();
  for (const raw of list(input.sections)) {
    const s = obj(raw);
    if (s && num(s.id) && typeof s.name === 'string') names.set(s.id, s.name);
  }
  let nodes: Entry[] = [];
  for (const raw of list(input.nodes)) {
    const n = obj(raw);
    if (n && num(n.id) && num(n.x) && num(n.y)) nodes.push([n.id, { x: n.x, y: n.y, z: num(n.z) ? n.z : 0 }]);
  }
  const ids = new Set(nodes.map(([id]) => id));
  let elements: Entry[] = [];
  for (const raw of list(input.elements)) {
    const e = obj(raw);
    if (e && num(e.nodeI) && num(e.nodeJ) && ids.has(e.nodeI) && ids.has(e.nodeJ)) {
      elements.push([elements.length + 1, { nodeI: e.nodeI, nodeJ: e.nodeJ, sectionId: e.sectionId }]);
    }
  }
  if (input.repeat !== undefined) {
    try {
      ({ nodes, elements } = applyRepeat({ nodes, elements, supports: [], loads: [] }, parseRepeat(input.repeat, true), true, MAX_CREATE_MODEL_ENTRIES));
    } catch { /* a repeat still being written draws the sector alone */ }
  }
  const at = new Map(nodes.map(([id, d]) => [id, [Number(d.x), Number(d.y), Number(d.z ?? 0)] as P]));
  const g: PreviewGeometry = {
    nodes: nodes.map(([id, d]) => ({ id, x: Number(d.x), y: Number(d.y), z: Number(d.z ?? 0) })),
    elements: [],
    shells: [],
    solids: [],
  };
  for (const [, e] of elements) {
    const nodeI = Number(e.nodeI), nodeJ = Number(e.nodeJ);
    g.elements.push({ nodeI, nodeJ });
    const name = num(e.sectionId) ? names.get(e.sectionId) : undefined;
    const size = name ? profileSize(name) : undefined;
    const a = at.get(nodeI), b = at.get(nodeJ);
    if (!a || !b) continue;
    g.solids.push(size ? { kind: 'member', a, b, w: size.b, h: size.h, profile: size.name } : { kind: 'member', a, b, w: UNKNOWN_SIDE_M, h: UNKNOWN_SIDE_M });
  }
  return g;
}

function profileSize(name: string): { name: string; h: number; b: number } | undefined {
  const p = profileByName(name.trim());
  return p && p.h > 0 && p.b > 0 ? { name: p.name, h: p.h * 1e-3, b: p.b * 1e-3 } : undefined;
}

/** What a tool input written so far already places, or null for a tool with nothing to draw before it is complete. */
export function previewOf(tool: string | undefined, input: unknown): PreviewGeometry | null {
  const o = obj(input);
  if (!o) return null;
  if (tool === 'create_building') return gridBuilding(o);
  if (tool === 'create_building_on_plan') return planBuilding(o);
  if (tool === 'create_model' && (is3DWorkspace(String(o.analysisMode ?? o.analysis_mode ?? '')) || list(o.nodes).some((n) => num(obj(n)?.z)))) return freeModel(o);
  return null;
}

let fragment = $state<Fragment | null>(null);
let solids = $state<PreviewSolid[]>([]);
let revision = $state(0);

export const livePreview = {
  get fragment() { return fragment; },
  get solids() { return solids; },
  get revision() { return revision; },
};

export function showLivePreview(g: PreviewGeometry | null): void {
  if (!g || g.nodes.length === 0) return;
  let id = 0;
  fragment = {
    nodes: g.nodes,
    elements: g.elements.map((e) => ({ id: ++id, ...e })) as unknown as Fragment['elements'],
    quads: g.shells.map((nodes) => ({ id: ++id, nodes })) as unknown as Fragment['quads'],
    plates: [], supports: [], loads: [], groups: [], materials: [], sections: [], loadCases: [],
  };
  solids = g.solids;
  revision++;
}

export function clearLivePreview(): void {
  if (fragment === null) return;
  fragment = null;
  solids = [];
  revision++;
}
