import { computeLocalAxes3D } from './local-axes-3d';
import type { Constraint3D, SolverElement3D, SolverInput3D, SolverNode3D } from './types-3d';
import type { Element } from '../store/model.svelte';

type V3 = [number, number, number];
type Vec = { x: number; y: number; z: number };
interface Axes { ex: V3; ey: V3; ez: V3 }
interface SeatedEnd { end: 'i' | 'j'; axes: Axes; solverEl: SolverElement3D; element: Element }
interface Seat { joint: number; id: number; arm: Vec; ends: SeatedEnd[] }

/** Closer than this to another, a member runs on along it; farther, it crosses it. */
const RUNS_ON = Math.cos(15 * Math.PI / 180);
const along = (a: V3, b: V3) => Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2]);

function axesOf(input: SolverInput3D, el: SolverElement3D): Axes | null {
  const a = input.nodes.get(el.nodeI), b = input.nodes.get(el.nodeJ);
  if (!a || !b) return null;
  const y = el.localYx !== undefined && el.localYy !== undefined && el.localYz !== undefined ? { x: el.localYx, y: el.localYy, z: el.localYz } : undefined;
  try { return computeLocalAxes3D(a, b, y, el.rollAngle, input.leftHand); } catch { return null; }
}

/** Whether a member end takes moment about its own y and z where it arrives. */
function bends({ end, solverEl, element }: SeatedEnd): { y: boolean; z: boolean } {
  const joint = end === 'i' ? element.jointI : element.jointJ;
  if (element.semiRigid?.[end] || joint?.dof.slice(3).some(Boolean)) return { y: false, z: false };
  return end === 'i' ? { y: !solverEl.releaseMyStart, z: !solverEl.releaseMzStart } : { y: !solverEl.releaseMyEnd, z: !solverEl.releaseMzEnd };
}

/**
 * The seat moves with the joint and rolls with it about the seated member. About its other two
 * axes the member bends over the seat as over a support; where none of its ends there takes that
 * moment the turn is tied too, or nothing would hold it.
 */
function tiesOf({ joint, id, arm, ends }: Seat): Constraint3D[] {
  const { ex, ey, ez } = ends[0]!.axes, takes = ends.map(bends);
  const tied = [ex, ...(takes.some((t) => t.y) ? [] : [ey]), ...(takes.some((t) => t.z) ? [] : [ez])];
  const link = (free: readonly boolean[]): Constraint3D => ({ type: 'eccentricConnection', masterNode: joint, slaveNode: id,
    offsetX: arm.x, offsetY: arm.y, offsetZ: arm.z, releases: [false, false, false, ...free] });
  if (tied.length === 3) return [link([false, false, false])];
  const global = tied.map((a) => a.findIndex((c) => Math.abs(Math.abs(c) - 1) < 1e-12));
  // The seat's terms go last: the engine eliminates the last of the largest, and the joint has to stay free to take its own ties.
  return [link([0, 1, 2].map((k) => !global.includes(k))), ...tied.filter((_, k) => global[k] === -1).map((a): Constraint3D => ({
    type: 'linearMPC',
    terms: [...a.map((c, k) => ({ nodeId: joint, dof: 3 + k, coefficient: -c })), ...a.map((c, k) => ({ nodeId: id, dof: 3 + k, coefficient: c }))]
      .filter((term) => Math.abs(term.coefficient) > 1e-12),
  }))];
}

/** The seats of a solve: one node for each line of seated members over a joint, shared by the ends that meet there. */
export class MemberSeats {
  private readonly seats = new Map<number, Seat[]>();
  private readonly seated: ReadonlySet<number>;
  /** The directions of the members that carry or carry on at each joint, as the model has them. */
  private readonly others = new Map<number, V3[]>();

  constructor(input: SolverInput3D, elements: readonly Element[]) {
    this.seated = new Set(elements.filter((e) => e.seat).map((e) => e.id));
    if (!this.seated.size) return;
    const joints = new Set([...this.seated].flatMap((id) => { const el = input.elements.get(id); return el ? [el.nodeI, el.nodeJ] : []; }));
    // A member cut for the analysis reaches its joint through an arm already drawn.
    const arms = new Map((input.constraints ?? []).flatMap((c) => (c.type === 'eccentricConnection' && !(c.releases ?? []).some(Boolean) ? [[c.slaveNode, c.masterNode] as const] : [])));
    for (const el of input.elements.values()) {
      if (el.type !== 'frame' || this.seated.has(el.id)) continue;
      const at = [el.nodeI, el.nodeJ].map((n) => arms.get(n) ?? n).filter((n) => joints.has(n)), axes = at.length ? axesOf(input, el) : null;
      if (axes) for (const n of at) this.others.set(n, [...(this.others.get(n) ?? []), axes.ex]);
    }
  }

  /** The node a seated end arrives at, added to `input`; null where nothing carries it, or something runs on along it. */
  take(input: SolverInput3D, joint: SolverNode3D, arm: Vec, own: SeatedEnd, nextId: () => number): number | null {
    const others = this.others.get(joint.id) ?? [];
    if (!this.seated.has(own.element.id) || !others.length || others.some((ex) => along(ex, own.axes.ex) > RUNS_ON)) return null;
    const here = this.seats.get(joint.id) ?? [];
    let seat = here.find((s) => Math.hypot(s.arm.x - arm.x, s.arm.y - arm.y, s.arm.z - arm.z) < 1e-6 && along(s.ends[0]!.axes.ex, own.axes.ex) > RUNS_ON);
    if (!seat) {
      seat = { joint: joint.id, id: nextId(), arm, ends: [] };
      this.seats.set(joint.id, [...here, seat]);
      input.nodes.set(seat.id, { id: seat.id, x: joint.x + arm.x, y: joint.y + arm.y, z: joint.z + arm.z });
    }
    seat.ends.push(own);
    return seat.id;
  }

  ties(): Constraint3D[] { return [...this.seats.values()].flat().flatMap(tiesOf); }
}
