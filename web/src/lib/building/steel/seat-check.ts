import { typologyContext } from '../../store/joint-typology';
import { jointCode } from '../../store/steel-demand-basis';
import { modelStore } from '../../store/model.svelte';
import type { TypologyCheck } from '../../connection/typology';
import type { Vec3 } from '../solids';
import type { FabBar } from './fab';
import { holds, seatLoads, sizeSeat, type SeatLoad } from './seat-design';
import type { JointState } from './types';

export const SEAT_BOLTS = 'A307' as const;
const IDLE: SeatLoad = { up: 0, slope: 0, along: 0, turn: 0, twist: 0 };

/** Where the cleat of a seat goes, m: across the host's flange over `width`, `reach` from its weld to the axis of the bar, in a web with `room` for its bolts. */
export interface CleatPlace { node: number; host: FabBar; tf: number; width: number; reach: number; room: number; /** From the bolts to the end of the bar, null where it runs on. */ end: number | null; up: Vec3; side: Vec3; /** From the node to the axis of the bar. */ arm: Vec3 }
/** What it is made of, m, and how it does. */
export interface Cleat { d: number; t: number; leg: number; pitch: number; state: JointState; ratio?: number; reason?: string; checks?: TypologyCheck[] }

const around = (b: FabBar, node: number) => b.elements.filter((_, i) => b.nodes[i] === node || b.nodes[i + 1] === node);
const strength = (materialId: number) => { const m = modelStore.materials.get(materialId); return { Fy: m?.fy ?? 240, Fu: m?.fu ?? 370 }; };
const endsNear = (h: FabBar, node: number, within: number) => { const at = h.at[h.nodes.indexOf(node)]; return at !== undefined && Math.min(at, h.length - at) < within; };

/** The lightest cleat that holds what the bar passes to it in every combination; without results, the lightest there is. */
export function cleatOf(b: FabBar, p: CleatPlace): Cleat {
  const ctx = typologyContext(p.node, around(b, p.node)), read = ctx && seatLoads(ctx.members, { up: p.up, side: p.side, along: b.x, arm: p.arm });
  const { input, design } = sizeSeat({
    code: jointCode(), grade: SEAT_BOLTS, room: p.room * 1000, web: { t: b.profile.tw * 1000, ...strength(b.materialId), end: p.end === null ? null : p.end * 1000 },
    cleat: { b: p.width * 1000, t: 0, reach: p.reach * 1000 }, host: { tf: p.tf * 1000, Fy: strength(p.host.materialId).Fy, nearEnd: endsNear(p.host, p.node, 10 * p.tf) }, loads: read?.loads ?? [IDLE], spin: read?.spin ?? 0,
  });
  const size = { d: input.bolts.d / 1000, t: input.cleat.t / 1000, leg: input.leg / 1000, pitch: input.bolts.pitch / 1000 };
  if (!read) return { ...size, state: 'unread' };
  const made = { ...size, checks: design.checks }, ratio = Math.max(...design.checks.filter((c) => c.unit !== 'mm').map((c) => c.ratio));
  if (!holds(design)) return { ...made, state: 'over', ratio };
  return design.unread.length ? { ...made, state: 'unresolved', reason: `bim.steel.seat.${design.unread[0]}` } : { ...made, state: 'holds', ratio };
}
