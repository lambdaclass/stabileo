import type { Element, Node, Section } from '../store/model.svelte';
import type { DrawPlane } from './plane-projection';
import { computeLocalAxes3D, memberRoll } from '../engine/local-axes-3d';
import { effectiveBendingInertia, spaceBendingInertias } from '../engine/solver-service';
import { solverProperties } from '../section/state';

const NORMAL: Record<DrawPlane, [number, number, number]> = { xy: [0, 0, 1], xz: [0, 1, 0], yz: [1, 0, 0] };

const QUARTER_TURN_SHAPES = new Set([undefined, 'I', 'H', 'RHS', 'CHS', 'rect']);

/** Whether a quarter turn leaves the section's outline as it was, so only its inertias decide. */
function quarterTurnInvariant(s: Section): boolean {
  if (s.shape === 'CHS') return true;
  if (s.b === undefined || s.h === undefined) return s.shape === undefined || s.shape === 'generic';
  return (s.shape === undefined || s.shape === 'rect' || s.shape === 'RHS') && Math.abs(s.b - s.h) <= 1e-9 * Math.max(s.b, s.h);
}

function turnsSafely(s: Section): boolean {
  return QUARTER_TURN_SHAPES.has(s.shape) && !s.polygon && !s.drawn && !s.composition;
}

const DOUBLY_SYMMETRIC_SHAPES = new Set([undefined, 'generic', 'I', 'H', 'RHS', 'CHS', 'rect']);

/** Whether a half turn about the member leaves the section's outline as it was. */
function halfTurnInvariant(s: Section): boolean {
  return DOUBLY_SYMMETRIC_SHAPES.has(s.shape) && !s.polygon && !s.drawn && !s.composition && !s.built;
}

/** The plane model's local y of a member running along `ex`, back in space coordinates. */
function planeLocalY(plane: DrawPlane, ex: readonly number[]): [number, number, number] {
  switch (plane) {
    case 'xz': return [-ex[2], 0, ex[0]];
    case 'yz': return [0, -ex[2], ex[1]];
    default: return [-ex[1], ex[0], 0];
  }
}

export interface PlaneBending {
  /** Members whose plane bending the plane solver cannot represent: they couple in-plane and out-of-plane bending, or would need a section turned that is not doubly symmetric. */
  offAxis: number[];
  /**
   * For each of `offAxis`, the inertia each of its sections bends with in the plane while the
   * space model's other direction is held: what a plane model of the cut can stand in for it with.
   */
  inPlane: Map<number, Map<number, number>>;
  /** The sections of each member that the plane model must turn to `rotation` (0 or 90) for it to bend with its space inertia. */
  turns: Map<number, { rotation: 0 | 90; sections: number[] }>;
}

/**
 * How each frame member of a plane model cut on `plane` bends in that plane in the space model,
 * against the inertia the plane solver reads from its section's rotation (#1238).
 */
export function planeBending(
  plane: DrawPlane,
  memberIds: Iterable<number>,
  elements: ReadonlyMap<number, Element>,
  nodes: ReadonlyMap<number, Node>,
  sections: ReadonlyMap<number, Section>,
): PlaneBending {
  const n = NORMAL[plane];
  const offAxis: number[] = [];
  const inPlane = new Map<number, Map<number, number>>();
  const turns = new Map<number, { rotation: 0 | 90; sections: number[] }>();
  for (const id of memberIds) {
    const e = elements.get(id);
    if (!e || e.type !== 'frame') continue;
    const a = nodes.get(e.nodeI), b = nodes.get(e.nodeJ);
    if (!a || !b) continue;
    const localY = e.localYx !== undefined && e.localYy !== undefined && e.localYz !== undefined
      ? { x: e.localYx, y: e.localYy, z: e.localYz } : undefined;
    const ends = [{ id: a.id, x: a.x, y: a.y, z: a.z ?? 0 }, { id: b.id, x: b.x, y: b.y, z: b.z ?? 0 }] as const;
    let axes, unturned;
    try {
      axes = computeLocalAxes3D(ends[0], ends[1], localY, memberRoll(e, sections));
      unturned = computeLocalAxes3D(ends[0], ends[1], localY, e.rollAngle ?? 0);
    } catch { continue; }
    const y2 = planeLocalY(plane, axes.ex);
    const y2Len = Math.hypot(y2[0], y2[1], y2[2]);
    const sameUp = y2Len > 1e-9 && (unturned.ez[0] * y2[0] + unturned.ez[1] * y2[1] + unturned.ez[2] * y2[2]) / y2Len > 1 - 1e-9;
    const along = n[0] * axes.ex[0] + n[1] * axes.ex[1] + n[2] * axes.ex[2];
    const p = [n[0] - along * axes.ex[0], n[1] - along * axes.ex[1], n[2] - along * axes.ex[2]];
    const len = Math.hypot(p[0], p[1], p[2]);
    if (len < 1e-9) continue;
    const cy = (p[0] * axes.ey[0] + p[1] * axes.ey[1] + p[2] * axes.ey[2]) / len;
    const cz = (p[0] * axes.ez[0] + p[1] * axes.ez[1] + p[2] * axes.ez[2]) / len;
    const rotation: 0 | 90 = cz * cz > cy * cy ? 90 : 0;
    const skew = Math.min(cy * cy, cz * cz) > 1e-12;
    const sectionIds = [e.sectionId, ...(e.variableSection ? [e.variableSection.sectionJ] : [])];
    let off = false;
    const turned: number[] = [];
    const held = new Map<number, number>();
    for (const sid of sectionIds) {
      const s = sections.get(sid);
      if (!s) continue;
      const props = solverProperties(s);
      const { iy, iz } = spaceBendingInertias(s, props);
      const heldInertia = iy * cy * cy + iz * cz * cz;
      held.set(sid, heldInertia);
      if (skew && s.shape !== 'CHS') { off = true; continue; }
      if (!sameUp && !halfTurnInvariant(s)) { off = true; continue; }
      const across = iy * cz * cz + iz * cy * cy;
      const free = across > 0 ? (iy * iz) / across : heldInertia;
      const differs = (value: number, flat: number) => Math.abs(value - flat) > 1e-6 * Math.abs(flat);
      const flat = effectiveBendingInertia(s, props);
      if (!differs(heldInertia, flat) && !differs(free, flat)) {
        const outlineTurns = ((Math.round((s.rotation ?? 0) / 90) % 2) + 2) % 2 !== rotation / 90 && !quarterTurnInvariant(s);
        if (outlineTurns) {
          if (turnsSafely(s)) turned.push(sid);
          else off = true;
        }
        continue;
      }
      const planeFlat = effectiveBendingInertia({ ...s, rotation }, props);
      if (differs(heldInertia, planeFlat) || differs(free, planeFlat) || !turnsSafely(s)) off = true;
      else turned.push(sid);
    }
    if (off) { offAxis.push(id); inPlane.set(id, held); }
    else if (turned.length > 0) turns.set(id, { rotation, sections: turned });
  }
  return { offAxis: offAxis.sort((x, y) => x - y), inPlane, turns };
}

/** The members of `planeBending` that a plane model of the cut cannot bend as the space model does. */
export function membersBentOffAxis(
  plane: DrawPlane,
  memberIds: Iterable<number>,
  elements: ReadonlyMap<number, Element>,
  nodes: ReadonlyMap<number, Node>,
  sections: ReadonlyMap<number, Section>,
): number[] {
  return planeBending(plane, memberIds, elements, nodes, sections).offAxis;
}
