/**
 * What a stair put as loads actually puts on the structure, end by end and case by case, read from
 * the model as it is: the line loads that carry its mark (`generatedBy`, which survives every cut and
 * merge of the beams they lie on) and the definitions on the strips of slab it was given. What
 * placing it recorded (`ends`) says where its reaction should go; only the loads there show it does.
 * No store: the engine's diagnostics read it too.
 */

type P3 = { x: number; y: number; z?: number };

/** What a stair as loads keeps of its loads (`StoredCirculation.asLoads`). */
export interface AsLoadsRecord {
  loads: number[];
  live: number;
  waist: number;
  /** The material its weight was taken from. */
  materialId?: number;
  ends?: ReadonlyArray<{ on: string; covered?: number }>;
  zones?: number[];
  defs?: number[];
  /** The mark of every line load it put, `${tag}:${end}` (0 the foot, 1 the head). */
  tag?: string;
  /** Each end's reaction across its width, kN: [dead, live]. */
  expected?: [[number, number], [number, number]];
  /** The dead and the live case they were put on. */
  cases?: [number, number];
  /** The strip of slab that takes an end, and the definitions that load it. */
  strips?: Array<{ end: 0 | 1; zone: number; defs: number[] }>;
}

export interface TransferModel {
  loads: ReadonlyArray<{ type: string; data: unknown }>;
  elements: ReadonlyMap<number, { nodeI: number; nodeJ: number }>;
  nodes: ReadonlyMap<number, P3>;
  groups: ReadonlyMap<number, { kind?: string; members: { nodes?: readonly number[] }; data?: unknown }>;
}

export interface EndTransfer {
  end: 0 | 1;
  /** What should reach the structure, kN, [dead, live]: the reaction, or the share of it beams take where the rest goes into the ground or on nothing. */
  expected: [number, number];
  actual: [number, number];
  /** actual / expected, the least of the cases (more than 1 when loaded twice); where none is expected, 1 with no load and 1 plus the load over the end's whole reaction with one. */
  share: number;
}

export const endMark = (tag: string, end: 0 | 1) => `${tag}:${end}`;

function lineForce(d: { qZI?: number; qZJ?: number; a?: number; b?: number; elementId?: number }, m: TransferModel): number {
  const e = d.elementId !== undefined ? m.elements.get(d.elementId) : undefined;
  const p = e ? m.nodes.get(e.nodeI) : undefined, q = e ? m.nodes.get(e.nodeJ) : undefined;
  const L = p && q ? Math.hypot(q.x - p.x, q.y - p.y, (q.z ?? 0) - (p.z ?? 0)) : 0;
  const a = d.a ?? 0, b = d.b ?? L;
  return -((d.qZI ?? 0) + (d.qZJ ?? d.qZI ?? 0)) / 2 * (b - a);
}

function zoneArea(zone: number, m: TransferModel): number {
  const pts = (m.groups.get(zone)?.members.nodes ?? []).map((n) => m.nodes.get(n)).filter((p): p is P3 => !!p);
  if (pts.length < 3) return 0;
  return Math.abs(pts.reduce((s, a, i) => { const b = pts[(i + 1) % pts.length]!; return s + a.x * b.y - b.x * a.y; }, 0)) / 2;
}

/**
 * What each end of a stair as loads puts on the structure against what it should; null for a stair
 * of an older project that recorded neither its loads' mark nor its reactions (`legacyTransferGaps`).
 */
export function endTransfers(rec: AsLoadsRecord, m: TransferModel): EndTransfer[] | null {
  if (!rec.tag || !rec.expected || !rec.cases) return null;
  const [dead, live] = rec.cases;
  const out: EndTransfer[] = [];
  for (const end of [0, 1] as const) {
    const e = rec.ends?.[end];
    // With no live case of its own the live load went on the dead case: they are read together.
    const full = dead === live ? [rec.expected[end][0] + rec.expected[end][1], 0] : rec.expected[end];
    const share = e?.on === 'slab' || e?.on === 'beam' ? 1 : e?.covered ?? 0;
    const expected: [number, number] = [full[0]! * share, full[1]! * share];
    const actual: [number, number] = [0, 0];
    const mark = endMark(rec.tag, end);
    for (const l of m.loads) {
      const d = l.data as { generatedBy?: string; caseId?: number };
      if (l.type !== 'distributed3d' || d.generatedBy !== mark) continue;
      const f = lineForce(l.data as never, m);
      if (d.caseId === dead) actual[0] += f; else if (d.caseId === live) actual[1] += f;
    }
    for (const s of rec.strips ?? []) {
      if (s.end !== end) continue;
      const area = zoneArea(s.zone, m);
      for (const id of s.defs) {
        const def = m.groups.get(id);
        const d = def?.kind === 'floorLoad' ? (def.data as { caseId?: number; q?: number; target?: { zoneId?: number } } | undefined) : undefined;
        if (!d || d.target?.zoneId !== s.zone) continue;
        if (d.caseId === dead) actual[0] += (d.q ?? 0) * area; else if (d.caseId === live) actual[1] += (d.q ?? 0) * area;
      }
    }
    const ratios = [0, 1].flatMap((c) => (expected[c]! > 1e-9 ? [actual[c]! / expected[c]!] : actual[c]! > 1e-9 ? [1 + actual[c]! / (full[0]! + full[1]! || actual[c]!)] : []));
    const low = ratios.length ? Math.min(...ratios) : 1, high = ratios.length ? Math.max(...ratios) : 1;
    out.push({ end, expected, actual, share: high > 1 + 1e-6 ? high : low });
  }
  return out;
}

/** Whether an end puts what it should on the structure, to a millionth. */
export const transferHolds = (t: EndTransfer) => Math.abs(t.share - 1) <= 1e-6;
