/**
 * What sizing changed in a joint, connection by connection, as the engineer reads it: the size a
 * lever had and the size it has now, and the check that asked for it.
 */
import type { Connection, Fastening, TrussNodeConnection, WeldSpec } from '../connections';
import type { JointStudy } from '../study';
import { leverKey, leversOfConnection, type Lever } from './levers';
import type { DesignOutcome, DesignReason } from './size';

export type Size =
  | { kind: 'plate'; t: number }
  | { kind: 'bolts'; d: number; grade: string; rows: number }
  | { kind: 'weld'; leg: number }
  | { kind: 'anchors'; n: number; d: number }
  | { kind: 'angle'; name: string }
  | { kind: 'stiffeners'; on: boolean };

const weldOf = (w: WeldSpec | Fastening): Size => ({ kind: 'weld', leg: (w as WeldSpec).leg });

/** The size a lever of `c` stands at. */
export function sizeOf(c: Connection, lever: Lever): Size | null {
  const any = c as unknown as Record<string, unknown>;
  switch (lever.path) {
    case 'plateT': return typeof any.plateT === 'number' ? { kind: 'plate', t: any.plateT } : null;
    case 'anchors': return c.kind === 'basePlate' ? { kind: 'anchors', n: c.anchors, d: c.anchorD } : null;
    case 'angle': return c.kind === 'cleat' || c.kind === 'seat' ? { kind: 'angle', name: c.angle } : null;
    case 'ribs': return c.kind === 'basePlate' && c.ribs ? { kind: 'plate', t: c.ribs.t } : null;
    case 'stiffeners': return c.kind === 'endPlate' || c.kind === 'welded' ? { kind: 'stiffeners', on: c.stiffeners } : null;
    case 'flangeWeld': case 'webWeld': case 'supportWeld': case 'carrierWeld': return any[lever.path] ? weldOf(any[lever.path] as WeldSpec) : null;
    default: {
      const f = lever.path === 'member' ? (c as TrussNodeConnection).members[lever.index ?? 0]?.join : (any[lever.path] as Fastening | undefined);
      if (!f) return null;
      return f.by === 'bolts' ? { kind: 'bolts', d: f.d, grade: f.grade, rows: f.rows } : weldOf(f);
    }
  }
}

export interface NetChange { connection: Connection; lever: Lever; from: Size; to: Size; why: DesignReason | null }

const same = (a: Size, b: Size) => JSON.stringify(a) === JSON.stringify(b);

/** Every size that differs between `before` and what sizing made of it, with the check that first asked for it. */
export function netChanges(before: JointStudy, outcome: DesignOutcome): NetChange[] {
  const out: NetChange[] = [];
  const asked = new Map<string, DesignReason>();
  for (const r of outcome.rounds) for (const c of r.changes) if (c.why && !asked.has(leverKey(c.lever))) asked.set(leverKey(c.lever), c.why);
  for (const after of outcome.study.connections) {
    const was = before.connections.find((c) => c.id === after.id);
    if (!was) continue;
    for (const lever of [...leversOfConnection(after), ...(after.kind === 'endPlate' || after.kind === 'welded' ? [{ connection: after.id, path: 'stiffeners' as const }] : [])]) {
      const from = sizeOf(was, lever), to = sizeOf(after, lever);
      if (from && to && !same(from, to)) out.push({ connection: after, lever, from, to, why: asked.get(leverKey(lever)) ?? null });
    }
  }
  return out;
}
