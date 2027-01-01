/**
 * What the sheet could not check for want of project data, counted by member: the end connection a
 * net-section rupture needs, how an angle is loaded, and second-order moments. Each is one thing to
 * declare, not a list of what the code cannot do.
 */
import type { SteelSheet } from './sheet';
import type { EngineMessage } from '../codes/message';
import { STAYS_REASON } from '../engine/steel/flange-bracing';

const JOINT = /refuse\.(endsMissing|endRefused|netSection|noConnection)$/;
const ANGLE = /refuse\.(e5Condition|e6Spacing|e6Connector)$/;
const FIRST_ORDER = /refuse\.firstOrderMoments$/;
/** The Euler load between supports, or a tapered member's station with no profile to read: no datum the project declares makes it readable. */
const UNBOUNDED = /refuse\.(memberDeflection|unreadStation)$/;
const STABILITY = /^(direct\.unstable|nbr88\.stab\.again)$/;
/** A joint refused for what the member is (a cold-formed or drawn section), which no declared joint changes. */
const OUT_OF_SCOPE = /refuse\.(coldFormed|drawn|builtUp|builtUpPart|noShape|shape)$/;

function keys(m: EngineMessage | undefined, out: string[]): void {
  if (!m) return;
  out.push(m.key);
  for (const v of Object.values(m.params ?? {})) if (v && typeof v === 'object' && 'key' in (v as object)) keys(v as EngineMessage, out);
}

type Held = { reasons: readonly EngineMessage[]; rows: ReadonlyArray<{ status: string; derivationMessages?: readonly EngineMessage[] }> };

function heldKeys(m: Held): string[] {
  const ks: string[] = [];
  for (const r of m.reasons) keys(r, ks);
  for (const r of m.rows) if (r.status === 'unsupported' || r.status === 'notVerified') for (const d of r.derivationMessages ?? []) keys(d, ks);
  return ks;
}

/** The stays nobody has designed are all the sheet leaves to confirm of a member. */
export const heldOnStaysAlone = (m: Held): boolean => { const ks = heldKeys(m); return ks.length > 0 && ks.every((k) => k === STAYS_REASON); };

export interface MissingData { joints: number; angles: number; firstOrder: number }

export type PendingKind = 'stability' | 'secondOrder' | 'data' | 'stays' | 'scope' | 'other';

/** Why a member the sheet holds back is not read: a structure without second-order equilibrium, second-order moments to confirm, project data to declare, stays nobody has designed, a member the checks do not cover, or another reason. */
export function pendingKind(m: Held): PendingKind {
  const ks = heldKeys(m);
  if (ks.some((k) => STABILITY.test(k))) return 'stability';
  if (ks.some((k) => OUT_OF_SCOPE.test(k) || UNBOUNDED.test(k))) return 'scope';
  if (ks.some((k) => JOINT.test(k) || ANGLE.test(k))) return 'data';
  if (ks.includes(STAYS_REASON)) return 'stays';
  if (ks.some((k) => FIRST_ORDER.test(k))) return 'secondOrder';
  return 'other';
}

export function missingData(sheet: SteelSheet | null): MissingData {
  const out: MissingData = { joints: 0, angles: 0, firstOrder: 0 };
  for (const g of sheet?.groups ?? []) {
    for (const m of g.members) {
      const ks = heldKeys(m);
      if (ks.some((k) => JOINT.test(k)) && !ks.some((k) => OUT_OF_SCOPE.test(k))) out.joints++;
      if (ks.some((k) => ANGLE.test(k))) out.angles++;
      if (ks.some((k) => FIRST_ORDER.test(k))) out.firstOrder++;
    }
  }
  return out;
}
