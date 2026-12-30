/**
 * Reverse a member: J becomes I, and its local x points the other way.
 *
 * The structure must not change, only how the member is described. So
 * everything recorded against an end or a local axis goes with it:
 *
 * - The end records swap: releases, 3D joints, member offsets, and a variable
 *   member's two sections (the deep end stays where it was).
 * - Positions measured from I are measured from the new I: a → L − a, and a
 *   partial load's [a, b] → [L − b, L − a] with its end values swapped.
 * - A plane member's local loads are given in its drawn axes, and its drawn
 *   z does not depend on the sense of x (up, or +X when vertical): a local
 *   transverse load and a temperature gradient keep their sign. What turns
 *   over is x: a local axial force changes sign, and a local load at an
 *   angle from z toward x takes the opposite angle. A load given in global
 *   axes is the same load.
 * - A space member's local z is "up" made perpendicular to x, which does not
 *   depend on the sense of x; its y = z × x turns over. So a local qY/Py
 *   changes sign and qZ/Pz does not, and a roll angle about x changes sign.
 *   (With an explicit local-y reference it is the other way round: y is kept
 *   and z turns over.)
 *
 * Checked by solving before and after: same reactions, same displacements.
 */
import type { Element, Load } from './model.svelte';
import { reverseDistributedLoad, reversePointLoad, carryThermal, carryPrestress } from '../model/loads/member-load-carry';
import { hasExplicitLocalY } from '../model/element-3d-metadata';
import { memberLoadGeometry } from '../model/edit/member-split';
import type { SteelBracing } from '../engine/steel/flange-bracing';
import type { ModelData } from '../engine/solver-service';

/** Where a member's flanges are held, measured from its other end. */
export function reverseBracing(held: SteelBracing, L: number): SteelBracing {
  const turn = (h: SteelBracing['top']) => (Array.isArray(h) ? h.map((x) => Math.round((L - x) * 1e9) / 1e9).sort((a, b) => a - b) : h);
  return { ...held, ...(held.top !== undefined ? { top: turn(held.top) } : {}), ...(held.bottom !== undefined ? { bottom: turn(held.bottom) } : {}) };
}

interface ReversibleModel {
  nodes: Map<number, { x: number; y: number; z?: number }>;
  elements: Map<number, Element>;
  sections: Map<number, { rotation?: number }>;
  loads: readonly Load[];
}

export function reverseElementInModel(model: ReversibleModel, id: number, is3D = false): boolean {
  const el = model.elements.get(id);
  if (!el) return false;
  const ni = model.nodes.get(el.nodeI), nj = model.nodes.get(el.nodeJ);
  if (!ni || !nj) return false;
  const L = Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0));
  const loadedL = is3D && el.offset ? memberLoadGeometry(model as unknown as ModelData).length(el) : L;
  const explicitY = hasExplicitLocalY(el);

  const next: Element = {
    ...el,
    nodeI: el.nodeJ,
    nodeJ: el.nodeI,
    releaseI: { ...el.releaseJ },
    releaseJ: { ...el.releaseI },
    ...(el.variableSection ? { sectionId: el.variableSection.sectionJ, variableSection: { ...el.variableSection, sectionJ: el.sectionId } } : {}),
  };
  if (el.jointI || el.jointJ) {
    if (el.jointJ) next.jointI = { dof: [...el.jointJ.dof] as typeof el.jointJ.dof }; else delete next.jointI;
    if (el.jointI) next.jointJ = { dof: [...el.jointI.dof] as typeof el.jointI.dof }; else delete next.jointJ;
  }
  // A semi-rigid spring belongs to its end and swaps with it, as releases and joints do.
  if (el.semiRigid) {
    const sr = el.semiRigid;
    const next2 = { ...(sr.j ? { i: JSON.parse(JSON.stringify(sr.j)) } : {}), ...(sr.i ? { j: JSON.parse(JSON.stringify(sr.i)) } : {}) };
    if (next2.i || next2.j) next.semiRigid = next2; else delete next.semiRigid;
  }
  // The tension connection is recorded per end, so it swaps with them.
  if (el.tensionConnection) {
    const tc = el.tensionConnection;
    next.tensionConnection = { ...(tc.j ? { i: tc.j } : {}), ...(tc.i ? { j: tc.i } : {}) };
  }
  if (el.bracing) next.bracing = reverseBracing(el.bracing, L);
  // The solver rotates by rollAngle + section.rotation. Compensate on this
  // member so reversing it does not rotate every member sharing the section.
  const sectionRotation = is3D ? (model.sections.get(el.sectionId)?.rotation ?? 0) : 0;
  const nextRotation = is3D ? (model.sections.get(next.sectionId)?.rotation ?? 0) : 0;
  if (el.rollAngle !== undefined || sectionRotation !== 0 || nextRotation !== 0) {
    next.rollAngle = -(el.rollAngle ?? 0) - sectionRotation - nextRotation;
  }
  if (el.offset) {
    const turn = (v?: { x: number; y: number; z: number }) => {
      if (!v) return undefined;
      if (el.offset!.frame !== 'local') return { ...v };
      return explicitY ? { x: -v.x, y: v.y, z: -v.z } : { x: -v.x, y: -v.y, z: v.z };
    };
    next.offset = {
      frame: el.offset.frame,
      ...(el.offset.j ? { i: turn(el.offset.j) } : {}),
      ...(el.offset.i ? { j: turn(el.offset.i) } : {}),
    };
  }
  model.elements.set(id, next);

  const span = (a: number | undefined, b: number | undefined) => {
    const out: { a?: number; b?: number } = {};
    if (a !== undefined || b !== undefined) {
      const na = loadedL - (b ?? loadedL), nb = loadedL - (a ?? 0);
      if (na > 1e-12) out.a = na;
      if (b !== undefined || a !== undefined) out.b = nb;
    }
    return out;
  };

  model.loads = model.loads.map((l): Load => {
    const d = l.data as { elementId?: number };
    if (d.elementId !== id) return l;
    switch (l.type) {
      case 'distributed': {
        const q = l.data;
        const { a: _a, b: _b, angle: _g, ...rest } = q;
        const angle = !q.isGlobal && q.angle ? -q.angle : q.angle;
        return { type: 'distributed', data: { ...rest, ...(angle ? { angle } : {}), qI: q.qJ, qJ: q.qI, ...span(q.a, q.b) } };
      }
      case 'pointOnElement': {
        const p = l.data;
        const angle = !p.isGlobal && p.angle ? -p.angle : p.angle;
        return {
          type: 'pointOnElement',
          data: { ...p, a: loadedL - p.a, ...(angle !== undefined ? { angle } : {}), ...(p.px !== undefined ? { px: -p.px } : {}) },
        };
      }
      case 'distributed3d':
        return { type: 'distributed3d', data: reverseDistributedLoad(l.data, loadedL, explicitY ? { sy: 1, sz: -1 } : { sy: -1, sz: 1 }) };
      case 'pointOnElement3d': {
        const sy = explicitY ? 1 : -1, sz = explicitY ? -1 : 1;
        return { type: 'pointOnElement3d', data: reversePointLoad(l.data, loadedL, { sy, sz }) };
      }
      case 'thermal':
        // An explicit Y reference keeps Y and reverses Z, an automatic one the other way round.
        // Each temperature difference follows its faces; uniform heating stays put.
        if (!is3D) return l;
        return { type: 'thermal', data: carryThermal(l.data, explicitY ? { sy: 1, sz: -1 } : { sy: -1, sz: 1 }) };
      case 'prestress3d':
        return { type: 'prestress3d', data: carryPrestress(l.data, explicitY ? -1 : 1, true) };
      default:
        return l;
    }
  });
  return true;
}
