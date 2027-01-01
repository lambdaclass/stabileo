/**
 * Why a structure cannot be solved, as something to act on: every movement nothing holds, and a
 * set of restraints that holds them, tried on the same rank analysis before it is offered.
 */
import { modelStore } from '../store/model.svelte';
import { analyzeKinematics3D } from '../engine/kinematic-3d';
import { restabilised3D } from '../engine/orphan-rotations-3d';
import type { SolverInput3D, SolverSupport3D } from '../engine/types-3d';

const DOFS = ['ux', 'uy', 'uz', 'rx', 'ry', 'rz'] as const;
type Free = (typeof DOFS)[number];
const HOLDS: Record<Free, 'rx' | 'ry' | 'rz' | 'rrx' | 'rry' | 'rrz'> = { ux: 'rx', uy: 'ry', uz: 'rz', rx: 'rrx', ry: 'rry', rz: 'rrz' };
const SPRING: Record<Free, 'kx' | 'ky' | 'kz' | 'krx' | 'kry' | 'krz'> = { ux: 'kx', uy: 'ky', uz: 'kz', rx: 'krx', ry: 'kry', rz: 'krz' };
const RESTRAINT: Record<Free, string> = { ux: 'tx', uy: 'ty', uz: 'tz', rx: 'rx', ry: 'ry', rz: 'rz' };

const SPRINGS = Object.values(SPRING);

const MAX_TRIES = 30, MAX_LISTED = 40;

export interface Mechanism {
  independent_movements: number;
  /** Nodes that move and how, with nothing to hold them. */
  free: Array<{ node: number; movements: string[] }>;
  more_nodes?: number;
  /** Groups of nodes joined to one another and to no support. */
  loose_parts?: number[][];
  /** What edit_model would take to hold every movement; absent when no set was found. */
  one_way_to_hold_them?: { set_supports: Array<{ node: number; type: 'custom3d'; dofRestraints: Record<string, boolean> }> };
  reading: string;
}

const READING = 'Movements nothing holds: a real structure has something there that the model lacks (a member, a fixed joint, a restraint). one_way_to_hold_them is edit_model\'s set_supports, tried on the same rank analysis; it is not a design. After solving, a reaction other than zero at those restraints means the loads need them, and the structure has to provide it.';

function restrained(input: SolverInput3D, node: number, dofs: readonly Free[]): SolverInput3D | null {
  const key = [...input.supports].find(([, s]) => s.nodeId === node)?.[0];
  const was: SolverSupport3D = (key !== undefined ? input.supports.get(key) : undefined) ?? { nodeId: node, rx: false, ry: false, rz: false, rrx: false, rry: false, rrz: false };
  if (was.isInclined || dofs.every((d) => was[HOLDS[d]])) return null;
  const supports = new Map(input.supports);
  supports.set(key ?? (Math.max(0, ...[...input.supports.keys()].map(Number).filter(Number.isFinite)) + 1) as never, { ...was, ...Object.fromEntries(dofs.flatMap((d) => [[HOLDS[d], true], [SPRING[d], undefined]])) });
  return restabilised3D({ ...input, supports });
}

/** The model's mechanism, or null when it has none or the rank analysis cannot say. */
export function mechanismOfModel(): Mechanism | null {
  let input: SolverInput3D | null;
  try { input = modelStore.buildSolverInput3D(false, false, { expandMemberOffsets: false, uncut: true }); } catch { return null; }
  if (!input) return null;
  const first = analyzeKinematics3D(input);
  if (first.rankAnalysis !== 'available' || !first.mechanismModes) return null;
  if (first.floatingParts?.length) {
    return { independent_movements: first.mechanismModes, free: [], loose_parts: first.floatingParts.slice(0, 10).map((p) => p.slice(0, MAX_LISTED)), reading: 'These nodes are joined to one another but to no support: connect them to the rest of the structure or support them.' };
  }
  const byNode = new Map<number, string[]>();
  for (const { nodeId, dof } of first.unconstrainedDofs) byNode.set(nodeId, [...(byNode.get(nodeId) ?? []), dof]);
  const all = [...byNode].sort((a, b) => a[0] - b[0]);
  const free = all.slice(0, MAX_LISTED).map(([node, movements]) => ({ node, movements }));

  const held = new Set<number>();
  const own = [...modelStore.supports.values()];
  const supported = new Set(own.map((s) => s.nodeId));
  const springs = new Set(own.filter((s) => s.isInclined || s.curves || SPRINGS.some((k) => s[k])).map((s) => s.nodeId));
  let now = first, tries = 0;
  while (now.mechanismModes > 0 && tries++ < MAX_TRIES) {
    const rank = (d: { nodeId: number; dof: string }) => (supported.has(d.nodeId) ? 0 : 10) + (d.dof.startsWith('u') ? 0 : 1);
    const options = [...now.unconstrainedDofs].filter((d) => (DOFS as readonly string[]).includes(d.dof) && !springs.has(d.nodeId)).sort((a, b) => rank(a) - rank(b) || a.nodeId - b.nodeId);
    let moved = false;
    const singles = options.slice(0, 6).map((d) => ({ nodeId: d.nodeId, dofs: [d.dof as Free] }));
    // A pinned end about an axis that is not a global one frees two rotations that hold only together.
    const together = [...new Set(options.filter((d) => d.dof.startsWith('r')).map((d) => d.nodeId))].slice(0, 4).map((nodeId) => ({ nodeId, dofs: ['rx', 'ry', 'rz'] as Free[] }));
    for (const o of [...singles, ...together]) {
      const next = restrained(input, o.nodeId, o.dofs);
      if (!next) continue;
      const after = analyzeKinematics3D(next);
      if (after.rankAnalysis !== 'available' || after.mechanismModes >= now.mechanismModes) continue;
      held.add(o.nodeId);
      input = next; now = after; moved = true;
      break;
    }
    if (!moved) break;
  }
  const solved = input;
  const set_supports = now.mechanismModes === 0
    ? [...held].map((node) => {
      const s = [...solved.supports.values()].find((q) => q.nodeId === node)!;
      return { node, type: 'custom3d' as const, dofRestraints: Object.fromEntries(DOFS.map((d) => [RESTRAINT[d], !!s[HOLDS[d]]])) };
    })
    : [];
  return {
    independent_movements: first.mechanismModes, free, ...(all.length > free.length ? { more_nodes: all.length - free.length } : {}),
    ...(set_supports.length ? { one_way_to_hold_them: { set_supports } } : {}),
    reading: READING,
  };
}

/** The same as a sentence, for the refusal of a solve. */
export function mechanismHint(m: Mechanism | null): string | null {
  if (!m) return null;
  if (m.loose_parts) return `Nodes ${m.loose_parts[0]!.slice(0, 12).join(', ')} are joined to no support: connect or support them.`;
  const moves = m.free.slice(0, 12).map((f) => `node ${f.node}: ${f.movements.join(', ')}`).join('; ');
  const fix = m.one_way_to_hold_them ? ` edit_model would make it stable with set_supports ${JSON.stringify(m.one_way_to_hold_them.set_supports)}: decide with the engineer whether the real structure holds those movements; after solving, a reaction other than zero there means the loads need them.` : '';
  return `${m.independent_movements} movement(s) nothing holds (${moves}${m.free.length > 12 ? '; …' : ''}).${fix} check_model lists them all.`;
}
