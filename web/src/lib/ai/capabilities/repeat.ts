import { AiActionError } from './limits';
import { isPlainObject } from './actions';

export const MAX_REPEAT_STEPS = 4;
export const MAX_REPEAT_COPIES = 359;
const MERGE_TOL_M = 1e-3;

export interface RepeatStep {
  copies: number;
  rotateDeg: number;
  center: [number, number];
  translate: [number, number, number];
}

export const REPEAT_SCHEMA: Record<string, unknown> = {
  type: 'array',
  maxItems: MAX_REPEAT_STEPS,
  description: 'Optional, for a structure with symmetry or repetition: write one sector, bay or module once and let the app copy it. Each step copies everything written so far (and what earlier steps made), copies times, the k-th copy turned k × rotate_deg about the vertical axis through center and shifted k × translate. Nodes that land on existing nodes are merged, and members, supports and loads that would repeat are dropped, so a sector may include both of its edges. Members, supports and loads are copied with their nodes. Use it whenever the structure repeats: a radial roof of n equal sectors is one sector with copies n − 1 and rotate_deg 360 / n; a long building is one bay with translate. It keeps the answer short, which a large model needs',
  items: {
    type: 'object',
    properties: {
      copies: { type: 'integer', minimum: 1, maximum: MAX_REPEAT_COPIES, description: 'How many copies to add (the original is not counted)' },
      rotate_deg: { type: 'number', description: '3D only: degrees each copy turns about the vertical (Z) axis through center, counterclockwise seen from above' },
      center: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[x, y] of the vertical axis rotate_deg turns about; default [0, 0]' },
      translate: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 3, description: 'Shift of each copy, metres: [dx, dy] in 2D (y up), [dx, dy, dz] in 3D' },
    },
    required: ['copies'],
  },
};

const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function pairOf(v: unknown, name: string, len: 2 | 3): number[] | undefined {
  if (v === undefined) return undefined;
  if (!Array.isArray(v) || v.length < 2 || v.length > len || v.some((x) => num(x) === undefined)) {
    throw new AiActionError(`repeat: ${name} must be ${len === 2 ? '[x, y]' : '[dx, dy] or [dx, dy, dz]'} in metres`);
  }
  return v as number[];
}

export function parseRepeat(raw: unknown, space: boolean): RepeatStep[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new AiActionError('repeat must be an array of steps');
  if (raw.length > MAX_REPEAT_STEPS) throw new AiActionError(`repeat: at most ${MAX_REPEAT_STEPS} steps`);
  return raw.map((step) => {
    if (!isPlainObject(step)) throw new AiActionError('repeat: each step is an object {copies, rotate_deg?, center?, translate?}');
    const copies = step.copies;
    if (typeof copies !== 'number' || !Number.isInteger(copies) || copies < 1 || copies > MAX_REPEAT_COPIES) {
      throw new AiActionError(`repeat: copies must be a whole number from 1 to ${MAX_REPEAT_COPIES}`);
    }
    const rotateDeg = step.rotate_deg === undefined ? 0 : num(step.rotate_deg);
    if (rotateDeg === undefined) throw new AiActionError('repeat: rotate_deg must be a number');
    if (rotateDeg !== 0 && !space) throw new AiActionError('repeat: rotate_deg turns about the vertical axis, so it is for 3D models only; in 2D use translate');
    const center = pairOf(step.center, 'center', 2) ?? [0, 0];
    const t = pairOf(step.translate, 'translate', 3) ?? [0, 0, 0];
    const translate: [number, number, number] = [t[0], t[1], t[2] ?? 0];
    if (rotateDeg === 0 && translate.every((d) => d === 0)) throw new AiActionError('repeat: a step needs rotate_deg or translate, or every copy lands on the original');
    return { copies, rotateDeg, center: [center[0], center[1]], translate };
  });
}

type Entry = [number, Record<string, unknown>];

export interface RepeatModel {
  nodes: Entry[];
  elements: Entry[];
  supports: Entry[];
  loads: unknown[];
}

const nextIdOf = (entries: Entry[]): number => entries.reduce((m, [id]) => Math.max(m, id), 0) + 1;

const NODE_LOADS = new Set(['nodal', 'nodal3d', 'displacement3d']);

function rotateVector(data: Record<string, unknown>, a: string, b: string, cos: number, sin: number): void {
  const x = num(data[a]);
  const y = num(data[b]);
  if (x === undefined && y === undefined) return;
  const vx = x ?? 0;
  const vy = y ?? 0;
  data[a] = vx * cos - vy * sin;
  data[b] = vx * sin + vy * cos;
}

function loadKey(load: unknown): string {
  if (!isPlainObject(load) || !isPlainObject(load.data)) return '';
  const values = Object.entries(load.data)
    .filter(([k]) => k !== 'id')
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}=${typeof v === 'number' ? Math.round(v * 1e6) / 1e6 : JSON.stringify(v)}`);
  return `${String(load.type)}|${values.join(',')}`;
}

/** A copied load identical to one already on its node or member is dropped, or a sector written with both edges would load the shared edge twice. */
export function applyRepeat(model: RepeatModel, steps: RepeatStep[], space: boolean, maxEntries: number): RepeatModel {
  let { nodes, elements, supports, loads } = model;
  for (const step of steps) {
    const ns = [...nodes];
    const es = [...elements];
    const ss = [...supports];
    const ls = [...loads];
    const key = (x: number, y: number, z: number) => `${Math.round(x / MERGE_TOL_M)}|${Math.round(y / MERGE_TOL_M)}|${Math.round(z / MERGE_TOL_M)}`;
    const at = new Map<string, number>();
    const coords = (d: Record<string, unknown>): [number, number, number] => [num(d.x) ?? 0, num(d.y) ?? 0, num(d.z) ?? 0];
    for (const [id, d] of ns) at.set(key(...coords(d)), id);
    const memberKey = (i: number, j: number) => (i < j ? `${i}-${j}` : `${j}-${i}`);
    const members = new Map(es.map(([id, d]) => [memberKey(Number(d.nodeI), Number(d.nodeJ)), id]));
    const loaded = new Set(ls.map(loadKey));
    const supported = new Set(ss.map(([, d]) => Number(d.nodeId)));
    let nextNode = nextIdOf(ns);
    let nextElement = nextIdOf(es);
    let nextSupport = nextIdOf(ss);
    let nextLoad = ls.reduce<number>((m, l) => Math.max(m, num(isPlainObject(l) && isPlainObject(l.data) ? l.data.id : undefined) ?? 0), 0) + 1;

    for (let k = 1; k <= step.copies; k++) {
      const angle = (step.rotateDeg * k * Math.PI) / 180;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      const [cx, cy] = step.center;
      const [dx, dy, dz] = step.translate.map((d) => d * k);
      const nodeMap = new Map<number, number>();
      for (const [id, d] of nodes) {
        const [x, y, z] = coords(d);
        const nx = cx + (x - cx) * cos - (y - cy) * sin + dx;
        const ny = cy + (x - cx) * sin + (y - cy) * cos + dy;
        const nz = z + dz;
        const k2 = key(nx, ny, nz);
        const existing = at.get(k2);
        if (existing !== undefined) { nodeMap.set(id, existing); continue; }
        const copy = { ...d, id: nextNode, x: nx, y: ny, ...(space || d.z !== undefined ? { z: nz } : {}) };
        ns.push([nextNode, copy]);
        at.set(k2, nextNode);
        nodeMap.set(id, nextNode);
        nextNode++;
      }
      const elementMap = new Map<number, number>();
      for (const [id, d] of elements) {
        const i = nodeMap.get(Number(d.nodeI));
        const j = nodeMap.get(Number(d.nodeJ));
        if (i === undefined || j === undefined || i === j) continue;
        const mk = memberKey(i, j);
        const existing = members.get(mk);
        if (existing !== undefined) { elementMap.set(id, existing); continue; }
        members.set(mk, nextElement);
        es.push([nextElement, { ...d, id: nextElement, nodeI: i, nodeJ: j }]);
        elementMap.set(id, nextElement);
        nextElement++;
      }
      for (const [, d] of supports) {
        const n = nodeMap.get(Number(d.nodeId));
        if (n === undefined || supported.has(n)) continue;
        supported.add(n);
        ss.push([nextSupport, { ...d, id: nextSupport, nodeId: n }]);
        nextSupport++;
      }
      for (const load of loads) {
        if (!isPlainObject(load) || !isPlainObject(load.data) || typeof load.type !== 'string') continue;
        const data: Record<string, unknown> = { ...load.data, id: nextLoad };
        if (NODE_LOADS.has(load.type)) {
          const n = nodeMap.get(Number(load.data.nodeId));
          if (n === undefined) continue;
          data.nodeId = n;
          if (space && angle !== 0) {
            rotateVector(data, 'fx', 'fy', cos, sin);
            rotateVector(data, 'mx', 'my', cos, sin);
            rotateVector(data, 'ux', 'uy', cos, sin);
            rotateVector(data, 'rx', 'ry', cos, sin);
          }
        } else {
          const e = elementMap.get(Number(load.data.elementId));
          if (e === undefined) continue;
          data.elementId = e;
        }
        const copy = { ...load, data };
        const lk = loadKey(copy);
        if (loaded.has(lk)) continue;
        loaded.add(lk);
        ls.push(copy);
        nextLoad++;
      }
    }
    if (ns.length > maxEntries || es.length > maxEntries) {
      throw new AiActionError(`repeat makes ${ns.length} nodes and ${es.length} members, over the ${maxEntries} the app takes; use fewer copies or a coarser sector`);
    }
    nodes = ns;
    elements = es;
    supports = ss;
    loads = ls;
  }
  return { nodes, elements, supports, loads };
}
