import { to2D, type DrawPlane } from '../../geometry/plane-projection';

/** `roller` holds the member up; `slider` only holds it along its axis. */
export type Hold = 'fixed' | 'pinned' | 'roller' | 'slider';

export interface DraftedSupport { id: number; nodeId: number; at: number; hold: Hold }
/** kN/m, upward positive. */
export interface DraftedLine { from: number; to: number; qFrom: number; qTo: number; elementId: number; loadId: number | null; caseId: number }
/** kN, upward positive. */
export interface DraftedPoint { at: number; value: number; nodeId: number | null; elementId: number | null; loadId: number | null; caseId: number }

/** Stations (`at`, `from`, `to`) are metres from the left end. */
export interface DraftedBeam {
  kind: 'beam';
  length: number;
  ends: [left: number, right: number];
  elements: number[];
  supports: DraftedSupport[];
  lines: DraftedLine[];
  points: DraftedPoint[];
  /** Loads that are neither a vertical line load nor a vertical force: horizontal forces, moments, temperature. */
  others: number;
}

/** `other`: members that do not lie on one horizontal line. */
export type Drafted = DraftedBeam | { kind: 'other' };

type Entry = Record<string, unknown>;
const entries = (snapshot: Entry, key: string): Entry[] =>
  (Array.isArray(snapshot[key]) ? snapshot[key] as unknown[] : []).map((e) => (Array.isArray(e) ? e[1] : e) as Entry).filter((e) => !!e && typeof e === 'object');
const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const set = (v: unknown): boolean => v !== undefined && v !== null && v !== 0 && v !== false;

const HOLDS: Record<string, Hold> = { fixed: 'fixed', pinned: 'pinned', rollerX: 'roller', rollerZ: 'slider', rollerY: 'slider' };
const NOT_READ_OF_A_SUPPORT = ['angle', 'kx', 'ky', 'kz', 'dx', 'dz', 'dry', 'dy', 'drz', 'uplift', 'curves', 'plateSpring', 'dofRestraints', 'dofFrame'];
const NOT_READ_OF_A_MODEL = ['plates', 'quads', 'constraints', 'connectors'];

const TINY = 1e-9;

/** Null when the model holds anything this does not read (a hinge, a spring, a load at an angle, a plate): nothing is then said of it. */
export function readDrafted(snapshot: Record<string, unknown>, plane: DrawPlane): Drafted | null {
  if (NOT_READ_OF_A_MODEL.some((key) => entries(snapshot, key).length)) return null;
  const nodes = new Map<number, { u: number; v: number }>();
  for (const n of entries(snapshot, 'nodes')) {
    const p = to2D(plane, num(n.x), num(n.y), typeof n.z === 'number' ? n.z : 0);
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return null;
    nodes.set(num(n.id), { u: p.x, v: p.y });
  }
  const members = entries(snapshot, 'elements');
  if (!members.length) return null;
  const used = new Set<number>();
  for (const e of members) {
    const released = [e.releaseI, e.releaseJ].some((r) => !!r && typeof r === 'object' && (set((r as Entry).my) || set((r as Entry).mz) || set((r as Entry).slide)));
    if (e.type !== 'frame' || released || set(e.behaviour) || set(e.jointI) || set(e.jointJ)) return null;
    if (!nodes.has(num(e.nodeI)) || !nodes.has(num(e.nodeJ))) return null;
    used.add(num(e.nodeI)).add(num(e.nodeJ));
  }
  if (used.size !== nodes.size) return null;

  const us = [...nodes.values()].map((n) => n.u), vs = [...nodes.values()].map((n) => n.v);
  const left = Math.min(...us), length = Math.max(...us) - left;
  if (!(length > TINY)) return { kind: 'other' };
  const level = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * length;
  if (!vs.every((v) => level(v, vs[0]!))) return { kind: 'other' };
  const station = (nodeId: number) => nodes.get(nodeId)!.u - left;

  const spans = members.map((e) => ({ id: num(e.id), i: station(num(e.nodeI)), j: station(num(e.nodeJ)) }))
    .map((e) => ({ ...e, from: Math.min(e.i, e.j), to: Math.max(e.i, e.j) }))
    .sort((a, b) => a.from - b.from);
  let reached = 0;
  for (const span of spans) {
    if (!level(span.from, reached) || !(span.to - span.from > TINY)) return null;
    reached = span.to;
  }
  if (!level(reached, length)) return null;
  const spanOf = new Map(spans.map((s) => [s.id, s]));
  const nodeAt = (at: number) => [...nodes.keys()].find((id) => level(station(id), at))!;

  const supports: DraftedSupport[] = [];
  for (const s of entries(snapshot, 'supports')) {
    const hold = HOLDS[String(s.type)];
    if (!hold || !nodes.has(num(s.nodeId)) || s.isGlobal === false || NOT_READ_OF_A_SUPPORT.some((key) => set(s[key]))) return null;
    supports.push({ id: num(s.id), nodeId: num(s.nodeId), at: station(num(s.nodeId)), hold });
  }
  supports.sort((a, b) => a.at - b.at);

  const lines: DraftedLine[] = [], points: DraftedPoint[] = [];
  let others = 0;
  const loads = Array.isArray(snapshot.loads) ? snapshot.loads as Array<{ type?: unknown; data?: Entry }> : [];
  for (const load of loads) {
    const d = load?.data;
    if (!d || typeof d !== 'object') return null;
    const loadId = Number.isFinite(num(d.id)) ? num(d.id) : null, caseId = num(d.caseId ?? 1);
    if (load.type === 'nodal') {
      if (!nodes.has(num(d.nodeId))) return null;
      const fz = num(d.fz ?? 0);
      if (!Number.isFinite(fz)) return null;
      if (set(d.fx) || set(d.my) || set(d.mz)) others++;
      if (Math.abs(fz) > TINY) points.push({ at: station(num(d.nodeId)), value: fz, nodeId: num(d.nodeId), elementId: null, loadId, caseId });
    } else if (load.type === 'distributed') {
      const span = spanOf.get(num(d.elementId));
      const qI = num(d.qI), qJ = num(d.qJ);
      if (!span || !Number.isFinite(qI) || !Number.isFinite(qJ) || set(d.angle) || set(d.isGlobal)) return null;
      const reach = span.to - span.from;
      const a = d.a === undefined ? 0 : num(d.a), b = d.b === undefined ? reach : num(d.b);
      if (!(a >= -TINY) || !(b <= reach + 1e-6 * length) || !(b - a > TINY)) return null;
      if (Math.abs(qI) <= TINY && Math.abs(qJ) <= TINY) continue;
      const forward = span.j > span.i;
      const at = (x: number) => (forward ? span.i + x : span.i - x);
      lines.push(forward
        ? { from: at(a), to: at(b), qFrom: qI, qTo: qJ, elementId: span.id, loadId, caseId }
        : { from: at(b), to: at(a), qFrom: qJ, qTo: qI, elementId: span.id, loadId, caseId });
    } else if (load.type === 'pointOnElement') {
      const span = spanOf.get(num(d.elementId));
      const a = num(d.a), p = num(d.p);
      if (!span || !Number.isFinite(a) || !Number.isFinite(p) || set(d.angle) || set(d.isGlobal) || a < -TINY || a > span.to - span.from + 1e-6 * length) return null;
      if (set(d.px) || set(d.my) || set(d.mz)) others++;
      if (Math.abs(p) > TINY) points.push({ at: span.j > span.i ? span.i + a : span.i - a, value: p, nodeId: null, elementId: span.id, loadId, caseId });
    } else if (load.type === 'thermal') {
      others++;
    } else {
      return null;
    }
  }

  return { kind: 'beam', length, ends: [nodeAt(0), nodeAt(length)], elements: spans.map((s) => s.id), supports, lines, points, others };
}
