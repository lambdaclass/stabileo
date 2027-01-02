/**
 * Move, rotate or mirror a set of entities where it is, keeping its connections.
 *
 * The set's nodes move. A member with both ends in the set moves rigidly and its frame, offsets,
 * joints and local loads are carried exactly as a copy's would be. A member with one end in the
 * set and one outside stretches to follow — which is what "keeping connections" means — and keeps
 * its automatic frame. Supports and nodal loads on moved nodes are carried with them.
 *
 * One undo step.
 */

import { modelStore } from '../../store/model.svelte';
import { uiStore } from '../../store/ui.svelte';
import type { Element, Load, NodalLoad3D, DistributedLoad3D, PointLoadOnElement3D, ThermalLoad, PrestressLoad3D, NodeDisplacement3D, SurfaceLoad3D } from '../../store/model.svelte';
import { carryPointLoad, carryThermal, carryPrestress, carrySurface } from '../loads/member-load-carry';
import { applyAxial, applyPoint, applyVector, compose, isReflection, reflection, rotation, type Affine } from './affine';
import { generatedMetadata } from './generated-metadata';
import { carriedJoint, carriedOffset, carriedOrientation, carriedPlace, carriedSeat, carriedSupport, type EditWarning } from './transform-fields';
import { ambiguousRollerTransform, refuseSupportTransform, type SupportTransformRefusal } from './support-transform-refusal';
import { closure, type EntitySet } from './fragment';
import { coincidentNodeGroups, mergeNodesInto } from './cleanup';
import { weldTolerance } from '../weld-tolerance';
import { isLocalPlaneRoller } from '../support-types';
import { carriedPlaneRollerFrameChanged, planeRollerFrameChanged, planeRollerFrames } from './plane-roller-frames';
import { carriedTarget, targetNodes, type DefinitionModel, type FloorLoadDef } from '../loads/floor-definitions';

export interface InPlaceReport {
  refused?: SupportTransformRefusal;
  movedNodes: number;
  /** Moved nodes that landed on a node that stayed, and became it. */
  welded: number;
  rigidMembers: number;
  stretchedMembers: number;
  warnings: Partial<Record<EditWarning, number>>;
}

function planMove(moving: ReadonlySet<number>, T: Affine, tol: number) {
  const positions = new Map(modelStore.nodes);
  for (const id of moving) {
    const n = positions.get(id)!;
    const [x, y, z] = applyPoint(T, [n.x, n.y, n.z ?? 0]);
    positions.set(id, { ...n, x, y, z });
  }

  const welds = new Map<number, number>();
  for (const group of coincidentNodeGroups(tol, positions)) {
    const stays = group.find(id => !moving.has(id));
    if (stays === undefined) continue;
    for (const id of group) if (moving.has(id)) welds.set(id, stays);
  }
  return { positions, welds };
}

function moveChangesPlaneRollerFrame(
  moving: ReadonlySet<number>, T: Affine, { positions, welds }: ReturnType<typeof planMove>,
): boolean {
  const rollers = [...modelStore.supports.values()].filter(isLocalPlaneRoller);
  if (rollers.length === 0) return false;

  const before = planeRollerFrames(modelStore.nodes, modelStore.elements.values());
  const projected = planeRollerFrames(positions, modelStore.elements.values());
  const target = (id: number) => welds.get(id) ?? id;
  const final = welds.size === 0 ? projected : planeRollerFrames(positions, [...modelStore.elements.values()].map(e => ({
    nodeI: target(e.nodeI),
    nodeJ: target(e.nodeJ),
  })));
  return rollers.some(({ nodeId }) => {
    const after = final(target(nodeId));
    if (!moving.has(nodeId)) return planeRollerFrameChanged(before(nodeId), after);
    return planeRollerFrameChanged(projected(nodeId), after) || carriedPlaneRollerFrameChanged(before(nodeId), after, T);
  });
}

export function transformInPlace(set: EntitySet, T: Affine, opts: { leftHand?: boolean; weldTol?: number } = {}): InPlaceReport {
  const src = closure(set);
  const report: InPlaceReport = { movedNodes: 0, welded: 0, rigidMembers: 0, stretchedMembers: 0, warnings: {} };
  const warn = (w: EditWarning) => { report.warnings[w] = (report.warnings[w] ?? 0) + 1; };
  if (src.nodes.size === 0) return report;
  const supports = [...modelStore.supports.values()].filter(s => src.nodes.has(s.nodeId));
  if (ambiguousRollerTransform(supports, modelStore.elements.values(), [T])) {
    report.refused = refuseSupportTransform('ambiguousRoller');
    return report;
  }

  const tol = opts.weldTol ?? weldTolerance();
  const planePlan = uiStore.is3DWorkspace ? null : planMove(src.nodes, T, tol);
  if (planePlan && moveChangesPlaneRollerFrame(src.nodes, T, planePlan)) {
    report.refused = refuseSupportTransform('changedSupportFrame');
    return report;
  }

  modelStore.batch(() => {
    // Every node is read before any moves: a standing plane model is rewritten
    // in space coordinates first, or the first move would rewrite it under the
    // coordinates already read for the rest.
    modelStore.ensureSpaceCoordinates();
    const { positions, welds } = planePlan ?? planMove(src.nodes, T, tol);
    const before = new Map([...src.nodes].map((id) => [id, { ...modelStore.nodes.get(id)! }]));
    // What each floor-load definition loads, read before anything moves (see below).
    const defined = [...modelStore.model.groups.values()].filter((g) => g.kind === 'floorLoad' && g.data)
      .map((g) => ({ g, nodes: targetNodes(modelStore.model as unknown as DefinitionModel, g.data as unknown as FloorLoadDef, g.members) }));
    // Members wholly inside move rigidly; their frames are read before anything moves.
    const rigid = [...modelStore.elements.values()].filter((e) => src.nodes.has(e.nodeI) && src.nodes.has(e.nodeJ));
    report.stretchedMembers = [...modelStore.elements.values()].filter((e) => src.nodes.has(e.nodeI) !== src.nodes.has(e.nodeJ)).length;

    for (const id of src.nodes) {
      const { x, y, z } = positions.get(id)!;
      modelStore.updateNode(id, x, y, z);
      report.movedNodes++;
    }

    const signs = new Map<number, { sy: 1 | -1; sz: 1 | -1 }>();
    for (const e0 of rigid) {
      const e = JSON.parse(JSON.stringify(e0)) as Element;
      const ni = before.get(e.nodeI)!, nj = before.get(e.nodeJ)!;
      const ni2 = modelStore.nodes.get(e.nodeI)!, nj2 = modelStore.nodes.get(e.nodeJ)!;
      const o = carriedOrientation(T, e, ni, nj, ni2, nj2, modelStore.sections.get(e.sectionId), opts.leftHand ?? false);
      if (!o.exact) warn('asymmetricProfile');
      signs.set(e.id, { sy: o.sy, sz: o.sz });
      const patch: Partial<Element> = { localYx: undefined, localYy: undefined, localYz: undefined, rollAngle: undefined, ...o.fields };
      const jI = carriedJoint(T, e.jointI), jJ = carriedJoint(T, e.jointJ);
      if (jI === null || jJ === null) warn('jointDropped');
      patch.jointI = jI ?? undefined;
      patch.jointJ = jJ ?? undefined;
      patch.offset = carriedOffset(T, e.offset, o.sy, o.sz);
      patch.seat = carriedSeat(T, e.seat);
      patch.place = carriedPlace(T, e.place);
      if (e.arc) {
        const mp = (v: { x: number; y: number; z: number }) => { const q = applyPoint(T, [v.x, v.y, v.z]); return { x: q[0], y: q[1], z: q[2] }; };
        patch.arc = { ...e.arc, id: e.arc.id, spec: { ...e.arc.spec, start: mp(e.arc.spec.start), through: mp(e.arc.spec.through), end: mp(e.arc.spec.end) } };
      }
      modelStore.updateElement(e.id, patch);
      report.rigidMembers++;
    }

    // Shells move rigidly whenever all their nodes move, including node-only selections.
    const rigidQuads = [...modelStore.quads.values()].filter((q) => q.nodes.every((n) => src.nodes.has(n))).map((q) => q.id);
    const rigidPlates = [...modelStore.plates.values()].filter((p) => p.nodes.every((n) => src.nodes.has(n))).map((p) => p.id);

    // Global shell eccentricities are physical vectors, including for rotations without reflection.
    for (const [kind, ids, shells] of [
      ['quad', rigidQuads, modelStore.quads], ['plate', rigidPlates, modelStore.plates],
    ] as const) {
      for (const id of ids) {
        const offset = shells.get(id)?.offset;
        if (offset?.frame !== 'global') continue;
        const v = applyVector(T, [offset.x, offset.y, offset.z]);
        modelStore.setShellOffset(kind, id, { frame: 'global', x: v[0], y: v[1], z: v[2] });
      }
    }

    if (isReflection(T)) {
      for (const id of rigidQuads) {
        const q = modelStore.quads.get(id);
        if (q && q.nodes.every((n) => src.nodes.has(n))) modelStore.updateQuadNodes(id, [q.nodes[0], q.nodes[3], q.nodes[2], q.nodes[1]]);
      }
      for (const id of rigidPlates) {
        const p = modelStore.plates.get(id);
        if (p && p.nodes.every((n) => src.nodes.has(n))) modelStore.updatePlateNodes(id, [p.nodes[0], p.nodes[2], p.nodes[1]]);
      }
    }

    const identity = new Map([...modelStore.elements.keys()].map((id) => [id, id]));
    const planeMemberNodes = uiStore.is3DWorkspace ? null
      : new Set([...modelStore.elements.values()].flatMap(e => [e.nodeI, e.nodeJ]));
    for (const s of [...modelStore.supports.values()]) {
      if (!src.nodes.has(s.nodeId)) continue;
      const c = carriedSupport(T, s, s.nodeId, identity, planeMemberNodes);
      if (c) modelStore.addSupportEntry(c);
      else { modelStore.removeSupport(s.id); warn('supportDropped'); }
    }

    const moved = (l: Load): Load | null => {
      switch (l.type) {
        case 'nodal3d': {
          const n = l.data as NodalLoad3D;
          if (!src.nodes.has(n.nodeId)) return null;
          const F = applyVector(T, [n.fx, n.fy, n.fz]), M = applyAxial(T, [n.mx, n.my, n.mz]);
          return { type: 'nodal3d', data: { ...n, fx: F[0], fy: F[1], fz: F[2], mx: M[0], my: M[1], mz: M[2] } };
        }
        case 'distributed3d': {
          const q = l.data as DistributedLoad3D; const g = signs.get(q.elementId); if (!g) return null;
          // A load on the global axes turns with the structure; a local one keeps its components.
          if (q.frame === 'global' || q.frame === 'projected') {
            const I = applyVector(T, [q.qXI ?? 0, q.qYI, q.qZI]), J = applyVector(T, [q.qXJ ?? 0, q.qYJ, q.qZJ]);
            return { type: 'distributed3d', data: { ...q, qXI: I[0], qYI: I[1], qZI: I[2], qXJ: J[0], qYJ: J[1], qZJ: J[2] } };
          }
          return { type: 'distributed3d', data: { ...q, qYI: g.sy * q.qYI, qYJ: g.sy * q.qYJ, qZI: g.sz * q.qZI, qZJ: g.sz * q.qZJ } };
        }
        case 'pointOnElement3d': {
          const q = l.data as PointLoadOnElement3D; const g = signs.get(q.elementId); if (!g) return null;
          return { type: 'pointOnElement3d', data: carryPointLoad(q, T, g) };
        }
        case 'thermal': {
          const q = l.data as ThermalLoad; const g = signs.get(q.elementId); if (!g) return null;
          return { type: 'thermal', data: carryThermal(q, g) };
        }
        case 'prestress3d': {
          const q = l.data as PrestressLoad3D; const g = signs.get(q.elementId); if (!g) return null;
          return { type: 'prestress3d', data: carryPrestress(q, g.sz) };
        }
        case 'surface3d': {
          // On a shell that moved whole: its direction, variation and region turn with it.
          const q = l.data as SurfaceLoad3D;
          const onPlate = q.on === 'plate';
          if (!(onPlate ? rigidPlates : rigidQuads).includes(q.quadId)) return null;
          return { type: 'surface3d', data: carrySurface(q, T, isReflection(T), onPlate ? 'plate' : 'quad') };
        }
        case 'displacement3d': {
          const q = l.data as NodeDisplacement3D;
          if (!src.nodes.has(q.nodeId)) return null;
          const u = applyVector(T, [q.dx ?? 0, q.dy ?? 0, q.dz ?? 0]), r = applyAxial(T, [q.drx ?? 0, q.dry ?? 0, q.drz ?? 0]);
          const keep = (v: number) => (Math.abs(v) > 1e-15 ? v : undefined);
          return { type: 'displacement3d', data: { ...q, dx: keep(u[0]), dy: keep(u[1]), dz: keep(u[2]), drx: keep(r[0]), dry: keep(r[1]), drz: keep(r[2]) } };
        }
        default: return null;
      }
    };
    const next = modelStore.loads.map((l) => moved(l) ?? l);
    modelStore.replaceLoads(next);

    report.welded = welds.size;
    // Compose before welding changes the recorded node IDs. Partial edits do not move the
    // generator's coordinate frame; only a rigid move of every generated node does.
    for (const g of modelStore.model.groups.values()) {
      const data = generatedMetadata(g);
      if (data && data.nodes.length > 0 && data.nodes.every((n) => src.nodes.has(n.id))) {
        modelStore.setGroupData(g.id, { ...data, transform: compose(T, data.transform) });
      }
    }
    /*
     * A floor-load definition on a level or a box names coordinates, not members: a floor moved
     * as a whole left it pointing at where the floor was, with nothing to load. When everything it
     * loads moves, its level or box moves too (`carriedTarget`); part of it moved is no longer the
     * same floor, and the target stays.
     */
    for (const { g, nodes } of defined) {
      if (nodes.size === 0 || ![...nodes].every((id) => src.nodes.has(id))) continue;
      const def = g.data as unknown as FloorLoadDef;
      const target = carriedTarget(def.target, T);
      if (target) modelStore.setGroupData(g.id, { ...def, target } as unknown as Record<string, unknown>);
    }
    mergeNodesInto(welds);
  });
  return report;
}

/** The centre of a set of nodes. */
function centreOf(nodeIds: Iterable<number>): [number, number, number] | null {
  let n = 0; const c: [number, number, number] = [0, 0, 0];
  for (const id of nodeIds) { const p = modelStore.nodes.get(id); if (!p) continue; c[0] += p.x; c[1] += p.y; c[2] += p.z ?? 0; n++; }
  return n ? [c[0] / n, c[1] / n, c[2] / n] : null;
}

/**
 * Mirror the selected nodes, and every member wholly among them, in place — about the plane
 * through their centre normal to global X or Y. What the context menu's "mirror" does.
 */
export function mirrorSelectionInPlace(nodeIds: Iterable<number>, axis: 'x' | 'y', opts: { leftHand?: boolean } = {}): InPlaceReport | null {
  const ids = [...nodeIds];
  const c = centreOf(ids);
  if (!c) return null;
  return transformInPlace({ nodes: ids, elements: [] }, reflection(c, axis === 'x' ? [1, 0, 0] : [0, 1, 0]), opts);
}

/** Rotate the selected nodes about the vertical axis through their centre, in place. */
export function rotateSelectionInPlace(nodeIds: Iterable<number>, deg: number, opts: { leftHand?: boolean } = {}): InPlaceReport | null {
  const ids = [...nodeIds];
  const c = centreOf(ids);
  if (!c) return null;
  return transformInPlace({ nodes: ids, elements: [] }, rotation(c, [0, 0, 1], deg), opts);
}
