/**
 * A project's joints brought to a few sizes: each joint sized alone wants its own bolt diameter
 * and plate thickness, and a shop and an erector want as few as they can have. The sizes kept
 * are chosen among those wanted so that each joint takes the smallest kept size at least its own,
 * at the least added cost; a bolt group made of larger bolts keeps no more rows than it needs to
 * carry what it carried.
 */
import type { Connection, Fastening } from '../connections';
import type { JointStudy } from '../study';
import { withConnection } from './levers';

export interface Need { size: number; weight: number }

/**
 * At most `most` sizes among those needed, the largest always one, such that every need taken
 * up to the smallest chosen size at least it costs the least: Σ weight·cost(size taken).
 */
export function chooseSizes(needs: readonly Need[], most: number, cost: (size: number) => number): number[] {
  const bySize = new Map<number, number>();
  for (const n of needs) bySize.set(n.size, (bySize.get(n.size) ?? 0) + n.weight);
  const sizes = [...bySize.keys()].sort((a, b) => a - b);
  const m = sizes.length;
  if (m <= most) return sizes;
  const weight = sizes.map((s) => bySize.get(s)!);
  const group = (i: number, j: number) => { let w = 0; for (let t = i; t <= j; t++) w += weight[t]!; return w * cost(sizes[j]!); };
  const best: number[][] = Array.from({ length: most + 1 }, () => new Array<number>(m).fill(Infinity));
  const from: number[][] = Array.from({ length: most + 1 }, () => new Array<number>(m).fill(-1));
  for (let j = 0; j < m; j++) best[1]![j] = group(0, j);
  for (let k = 2; k <= most; k++) {
    for (let j = 0; j < m; j++) {
      for (let i = 1; i <= j; i++) {
        const c = best[k - 1]![i - 1]! + group(i, j);
        if (c < best[k]![j]!) { best[k]![j] = c; from[k]![j] = i - 1; }
      }
    }
  }
  let k = 1;
  for (let q = 2; q <= most; q++) if (best[q]![m - 1]! < best[k]![m - 1]!) k = q;
  const chosen: number[] = [];
  for (let j = m - 1; k >= 1 && j >= 0; k--) { chosen.push(sizes[j]!); j = k > 1 ? from[k]![j]! : -1; }
  return chosen.sort((a, b) => a - b);
}

const taken = (chosen: readonly number[], size: number) => chosen.find((s) => s >= size - 1e-9) ?? size;

const FASTENING_KEYS = ['join', 'flanges', 'web', 'supportJoin', 'memberJoin', 'carrierJoin'] as const;

function fastenings(c: Connection): Fastening[] {
  const any = c as unknown as Record<string, unknown>;
  const out = FASTENING_KEYS.map((k) => any[k]).filter((f): f is Fastening => !!f && typeof f === 'object' && 'by' in (f as object));
  if (c.kind === 'trussNode') out.push(...c.members.map((m) => m.join));
  return out;
}

function mapFastenings(c: Connection, map: (f: Fastening) => Fastening): Connection {
  const any = { ...(c as unknown as Record<string, unknown>) };
  for (const k of FASTENING_KEYS) if (any[k] && typeof any[k] === 'object' && 'by' in (any[k] as object)) any[k] = map(any[k] as Fastening);
  if (c.kind === 'trussNode') any.members = c.members.map((m) => ({ ...m, join: map(m.join) }));
  return any as unknown as Connection;
}

/** The bolt diameters and plate thicknesses the studies want, each weighed by how much of it there is. */
export function needsOf(studies: readonly JointStudy[]): { bolts: Need[]; plates: Need[] } {
  const bolts: Need[] = [], plates: Need[] = [];
  for (const s of studies) for (const c of s.connections) {
    for (const f of fastenings(c)) if (f.by === 'bolts') bolts.push({ size: f.d, weight: f.rows });
    const t = (c as unknown as { plateT?: number }).plateT;
    if (typeof t === 'number') plates.push({ size: t, weight: 1 });
  }
  return { bolts, plates };
}

export interface UnifyChange { study: number; connection: number; what: 'bolts' | 'plate'; from: number; to: number }

/**
 * The studies with every bolt diameter and plate thickness taken up to one of `diameters` and
 * `thicknesses`; a group of larger bolts with as many rows as carry what its old ones did, more
 * when it cannot be laid out with fewer. A connection that cannot be laid out at the new size
 * keeps its own, and is reported.
 */
export function unify(studies: readonly JointStudy[], diameters: readonly number[], thicknesses: readonly number[], builds: (s: JointStudy) => boolean): { studies: JointStudy[]; changes: UnifyChange[]; kept: UnifyChange[] } {
  const changes: UnifyChange[] = [], kept: UnifyChange[] = [];
  const out = studies.map((study) => {
    let s = study;
    for (const c of study.connections) {
      const plateT = (c as unknown as { plateT?: number }).plateT;
      const bolted = fastenings(c).filter((f) => f.by === 'bolts') as (Fastening & { by: 'bolts' })[];
      const plate = typeof plateT === 'number' && thicknesses.length ? taken(thicknesses, plateT) : plateT;
      const resized = (f: Fastening): Fastening => {
        if (f.by !== 'bolts' || !diameters.length) return f;
        const d = taken(diameters, f.d);
        return d === f.d ? f : { ...f, d, rows: Math.max(Math.min(f.rows, 2), Math.ceil(f.rows * (f.d / d) ** 2 - 1e-9)) };
      };
      const tries: Connection[] = [];
      const base = { ...c, ...(typeof plate === 'number' ? { plateT: plate } : {}) } as Connection;
      tries.push(mapFastenings(base, resized));
      tries.push(mapFastenings(base, (f) => (f.by === 'bolts' && diameters.length ? { ...f, d: taken(diameters, f.d) } : f)));
      const fit = tries.find((t) => builds(withConnection(s, t)));
      const record = (list: UnifyChange[]) => {
        for (const f of bolted) { const d = diameters.length ? taken(diameters, f.d) : f.d; if (d !== f.d) list.push({ study: study.id, connection: c.id, what: 'bolts', from: f.d, to: d }); }
        if (typeof plateT === 'number' && plate !== plateT) list.push({ study: study.id, connection: c.id, what: 'plate', from: plateT, to: plate! });
      };
      if (fit) { s = withConnection(s, fit); record(changes); } else record(kept);
    }
    return s;
  });
  return { studies: out, changes, kept };
}
