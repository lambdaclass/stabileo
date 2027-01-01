/** What the fatigue check of the steel sheets needs besides the model: the cycles, the load cases that repeat, and the detail of Table H.1 each member has. */
import { FATIGUE_DETAILS, type CrossWeld, type FatigueDetail } from '../engine/codes/brazil/nbr8800/fatigue';

export interface MemberFatigue {
  detail: string;
  /** Net over gross area at the bolts or the pin. */
  net?: number;
  weld?: CrossWeld;
}

export interface FatigueSettings {
  cycles?: number;
  cases?: number[];
  /** The repeating cases never act together, as the positions of one crane. */
  exclusive?: boolean;
  members?: Record<string, MemberFatigue>;
}

export const detailId = (d: FatigueDetail): string => (d.choice ? `${d.case} ${d.choice}` : d.case);
/** Those read from the stresses of a member; the throat of a weld, studs and bolts have their own. */
export const MEMBER_DETAILS = FATIGUE_DETAILS.filter((d) => d.category !== 'F' && d.category !== 'G');
const BY_ID = new Map(MEMBER_DETAILS.map((d) => [detailId(d), d]));
export const memberDetail = (id: string): FatigueDetail | undefined => BY_ID.get(id);
export const onNetArea = (d: FatigueDetail): boolean => ['1.5', '2.2', '2.3', '2.4'].includes(d.case);
export const crossWelded = (d: FatigueDetail): boolean => d.category === "C'" || d.category === "C''";

const within = (v: unknown, min: number, max: number): v is number => typeof v === 'number' && v >= min && v <= max;

function memberOf(raw: unknown): MemberFatigue | undefined {
  const v = (raw ?? {}) as { detail?: unknown; net?: unknown; weld?: { tp?: unknown; w?: unknown; root?: unknown } };
  if (typeof v.detail !== 'string' || !BY_ID.has(v.detail)) return undefined;
  const w = v.weld, weld = w && within(w.tp, 1, 200) && within(w.w, 0, 100) ? { tp: w.tp, w: w.w, ...(within(w.root, 0, w.tp) ? { root: w.root } : {}) } : undefined;
  return { detail: v.detail, ...(within(v.net, 0.1, 1) ? { net: v.net } : {}), ...(weld ? { weld } : {}) };
}

export function fatigueOf(raw: unknown): FatigueSettings | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Record<string, unknown>;
  const cases = Array.isArray(r.cases) ? [...new Set(r.cases.filter((c): c is number => Number.isInteger(c)))] : [];
  const members = Object.entries((r.members ?? {}) as object).flatMap(([id, v]) => { const m = memberOf(v); return m && /^\d+$/.test(id) ? [[id, m] as const] : []; });
  const out: FatigueSettings = {
    ...(within(r.cycles, 1, 1e10) ? { cycles: r.cycles } : {}), ...(cases.length ? { cases } : {}),
    ...(typeof r.exclusive === 'boolean' ? { exclusive: r.exclusive } : {}), ...(members.length ? { members: Object.fromEntries(members) } : {}),
  };
  return Object.keys(out).length ? out : undefined;
}
