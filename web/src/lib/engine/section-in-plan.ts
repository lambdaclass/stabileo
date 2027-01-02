import { computeLocalAxes3D, memberRoll } from './local-axes-3d';

type V2 = [number, number];
type Pt = { x: number; y: number; z?: number };
export type TurnedMember = { sectionId?: number; rollAngle?: number; localYx?: number; localYy?: number; localYz?: number };

/** Where an upright member's section lies in plan: the directions its width b (local y) and its depth h (local z) run along. With no roll, h runs along global X. */
export interface PlanAxes { b: V2; h: V2 }

export function planAxes(e: TurnedMember, a: Pt, b: Pt, sections?: ReadonlyMap<number, { rotation?: number }>): PlanAxes {
  const ref = e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined;
  const ax = computeLocalAxes3D({ id: 0, x: a.x, y: a.y, z: a.z ?? 0 }, { id: 1, x: b.x, y: b.y, z: b.z ?? 0 }, ref, memberRoll(e, sections));
  return { b: [ax.ey[0], ax.ey[1]], h: [ax.ez[0], ax.ez[1]] };
}

/** How far a section b × h reaches along global X and Y, m. */
export function planExtent(ax: PlanAxes, b: number, h: number): V2 {
  return [Math.abs(ax.b[0]) * b + Math.abs(ax.h[0]) * h, Math.abs(ax.b[1]) * b + Math.abs(ax.h[1]) * h];
}

/** The turn of the section's depth h from global X, degrees counter-clockwise: of its two senses, the one nearer the member's roll. */
export function planTurn(e: TurnedMember, a: Pt, b: Pt, sections?: ReadonlyMap<number, { rotation?: number }>): number {
  const { h } = planAxes(e, a, b, sections), roll = memberRoll(e, sections);
  const turn = (Math.atan2(h[1], h[0]) * 180) / Math.PI;
  const near = turn + 180 * Math.round((roll - turn) / 180);
  return Math.round(near * 1e9) / 1e9 + 0;
}

/** An upright member's section in plan with its axes named for X and Y: `x` the one nearest X, heading its way, `y` square to it, and the section's sides along them. */
export interface PlanSection { x: V2; y: V2; b: number; h: number; turn: number }

export function planSection(ax: PlanAxes, b: number, h: number): PlanSection {
  const depthFirst = Math.abs(ax.h[0]) >= Math.abs(ax.b[0]) - 1e-9, u = depthFirst ? ax.h : ax.b, l = Math.hypot(u[0], u[1]) * (u[0] < 0 ? -1 : 1);
  const x: V2 = [u[0] / l + 0, u[1] / l + 0], turn = (Math.atan2(x[1], x[0]) * 180) / Math.PI;
  return { x, y: [-x[1] + 0, x[0]], ...(depthFirst ? { b: h, h: b } : { b, h }), turn: Math.abs(turn) < 1e-6 ? 0 : turn };
}
