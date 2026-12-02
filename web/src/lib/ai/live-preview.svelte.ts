import type { Fragment } from '../model/edit/fragment';

/** Lines and outlines to draw, enough for the ghost: node positions, members by their ends, shells by their corners. */
export interface PreviewGeometry {
  nodes: Array<{ id: number; x: number; y: number; z: number }>;
  elements: Array<{ nodeI: number; nodeJ: number }>;
  shells: number[][];
}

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
  readonly g: PreviewGeometry = { nodes: [], elements: [], shells: [] };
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
  line(a: P, b: P) { this.g.elements.push({ nodeI: this.node(a), nodeJ: this.node(b) }); }
  shell(ps: P[]) { if (ps.length >= 3) this.g.shells.push(ps.map((p) => this.node(p))); }
}

function gridBuilding(input: Record<string, unknown>): PreviewGeometry {
  const ax = list(input.axes_x).filter(num), ay = list(input.axes_y).filter(num);
  const b = new Builder();
  const at = (c: unknown): [number, number] | null => {
    const ij = list(c);
    const i = ij[0], j = ij[1];
    return num(i) && num(j) && ax[i] !== undefined && ay[j] !== undefined ? [ax[i]!, ay[j]!] : null;
  };
  let below: number | null = null;
  for (const raw of list(input.levels)) {
    const l = obj(raw);
    if (!l || !num(l.elevation)) continue;
    const z = l.elevation;
    if (below !== null) {
      for (const c of list(l.columns)) { const p = at(c); if (p) b.line([p[0], p[1], below], [p[0], p[1], z]); }
      for (const w of list(l.walls)) {
        const r = obj(w), p = at(r?.from), q = at(r?.to);
        if (p && q) b.shell([[p[0], p[1], below], [q[0], q[1], below], [q[0], q[1], z], [p[0], p[1], z]]);
      }
    }
    for (const r of list(l.beams)) {
      const o = obj(r), p = at(o?.from), q = at(o?.to);
      if (p && q) b.line([p[0], p[1], z], [q[0], q[1], z]);
    }
    for (const c of list(l.slabs)) {
      const ij = list(c);
      const i = ij[0], j = ij[1];
      if (!num(i) || !num(j) || ax[i + 1] === undefined || ay[j + 1] === undefined) continue;
      const [x0, x1, y0, y1] = [ax[i]!, ax[i + 1]!, ay[j]!, ay[j + 1]!];
      b.shell([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]]);
    }
    below = z;
  }
  return b.g;
}

function planBuilding(input: Record<string, unknown>): PreviewGeometry {
  const z = new Map<string, number>();
  for (const raw of list(input.levels)) { const l = obj(raw); if (l && typeof l.name === 'string' && num(l.elevation)) z.set(l.name, l.elevation); }
  const lv = (v: unknown) => (typeof v === 'string' ? z.get(v) : undefined);
  const b = new Builder();
  for (const raw of list(input.columns)) {
    const o = obj(raw), p = xy(o?.at), z0 = lv(o?.from), z1 = lv(o?.to);
    if (p && z0 !== undefined && z1 !== undefined) b.line([p[0], p[1], z0], [p[0], p[1], z1]);
  }
  for (const raw of list(input.walls)) {
    const o = obj(raw), p = xy(o?.from), q = xy(o?.to), z0 = lv(o?.bottom), z1 = lv(o?.top);
    if (p && q && z0 !== undefined && z1 !== undefined) b.shell([[p[0], p[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [p[0], p[1], z1]]);
  }
  for (const raw of list(input.beams)) {
    const o = obj(raw), p = xy(o?.from), q = xy(o?.to), zz = lv(o?.level);
    if (p && q && zz !== undefined) b.line([p[0], p[1], zz], [q[0], q[1], zz]);
  }
  for (const raw of list(input.slabs)) {
    const o = obj(raw), zz = lv(o?.level);
    const pts = list(o?.outline).map(xy).filter((p): p is [number, number] => !!p);
    if (zz !== undefined && pts.length >= 3) b.shell(pts.map(([x, y]) => [x, y, zz]));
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

function freeModel(input: Record<string, unknown>): PreviewGeometry {
  const g: PreviewGeometry = { nodes: [], elements: [], shells: [] };
  const ids = new Set<number>();
  for (const raw of list(input.nodes)) {
    const n = obj(raw);
    if (n && num(n.id) && num(n.x) && num(n.y)) { g.nodes.push({ id: n.id, x: n.x, y: n.y, z: num(n.z) ? n.z : 0 }); ids.add(n.id); }
  }
  for (const raw of list(input.elements)) {
    const e = obj(raw);
    if (e && num(e.nodeI) && num(e.nodeJ) && ids.has(e.nodeI) && ids.has(e.nodeJ)) g.elements.push({ nodeI: e.nodeI, nodeJ: e.nodeJ });
  }
  return g;
}

/** What a tool input written so far already places, or null for a tool with nothing to draw before it is complete. */
export function previewOf(tool: string | undefined, input: unknown): PreviewGeometry | null {
  const o = obj(input);
  if (!o) return null;
  if (tool === 'create_building') return gridBuilding(o);
  if (tool === 'create_building_on_plan') return planBuilding(o);
  if (tool === 'create_model' && (o.analysisMode === '3d' || o.analysis_mode === '3d' || list(o.nodes).some((n) => num(obj(n)?.z)))) return freeModel(o);
  return null;
}

let fragment = $state<Fragment | null>(null);
let revision = $state(0);

export const livePreview = {
  get fragment() { return fragment; },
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
  revision++;
}

export function clearLivePreview(): void {
  if (fragment === null) return;
  fragment = null;
  revision++;
}
