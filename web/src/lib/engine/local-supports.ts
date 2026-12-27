import type { Element, Node, Section, Support } from '../store/model.svelte';
import { tp } from '../i18n';
import { SupportMappingError } from './support-dofs-3d';
import { computeLocalAxes3D, memberRoll } from './local-axes-3d';

type Frame = [number, number, number][];
type Structure = { supports: ReadonlyMap<number, Support>; elements: ReadonlyMap<number, Element>; nodes: ReadonlyMap<number, Node>; sections?: ReadonlyMap<number, Section> };

/** The member's local axes in global coordinates, as the solve builds them; null where it has none. */
function frameOf(m: Structure, elementId: number | undefined): Frame | null {
  const e = elementId === undefined ? undefined : m.elements.get(elementId);
  const a = e && m.nodes.get(e.nodeI), b = e && m.nodes.get(e.nodeJ);
  if (!e || !a || !b) return null;
  const y = (e as { localYx?: number; localYy?: number; localYz?: number });
  try {
    const axes = computeLocalAxes3D({ x: a.x, y: a.y, z: a.z ?? 0 } as never, { x: b.x, y: b.y, z: b.z ?? 0 } as never,
      y.localYx !== undefined ? { x: y.localYx, y: y.localYy!, z: y.localYz! } : undefined, memberRoll(e, m.sections));
    return [axes.ex, axes.ey, axes.ez];
  } catch { return null; }
}

/**
 * Whether the solve, reading the flags as global, holds the same directions the person held in the
 * member's axes: the local axes held span exactly the global axes of the same indices, for the
 * translations and for the rotations. True for any frame when a group is all held or all free.
 */
function readAsGiven(flags: readonly boolean[], frame: Frame | null): boolean {
  if (flags.every((f) => f === flags[0])) return true;
  if (!frame) return false;
  return flags.every((held, i) => !held || frame[i]!.every((c, j) => flags[j] || Math.abs(c) < 1e-9));
}

/** Nodes of supports in a member's local axes the solve would read as other supports (#2949). */
export function localSupportsReadGlobal(m: Structure): number[] {
  const out: number[] = [];
  for (const s of m.supports.values()) {
    const r = s.dofRestraints;
    if (!r || (s.dofFrame !== 'local' && s.dofLocalElementId === undefined)) continue;
    const frame = frameOf(m, s.dofLocalElementId);
    if (!readAsGiven([!!r.tx, !!r.ty, !!r.tz], frame) || !readAsGiven([!!r.rx, !!r.ry, !!r.rz], frame)) out.push(s.nodeId);
  }
  return out.sort((a, b) => a - b);
}

/** Refuses, before a solve's input is built, a model whose supports the solve would read as other supports. */
export function requireSupportsReadAsGiven(m: Structure): void {
  const nodes = localSupportsReadGlobal(m);
  if (nodes.length) throw new SupportMappingError(tp('svc.localSupportRefused', { nodes: nodes.join(', ') }));
}
