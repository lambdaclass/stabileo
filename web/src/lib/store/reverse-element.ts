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
 * - A space member keeps its local z and turns its y over, or the other way round on a channel, so
 *   that the section stays as it was (`turnedSigns`). Local loads change sign with their axis, a
 *   roll angle about x changes sign, and each flange keeps its holds, measured from the other end.
 *
 * Checked by solving before and after: same reactions, same displacements.
 */
import type { Element, Load, Section } from './model.svelte';
import { reverseDistributedLoad, reversePointLoad, carryThermal, carryPrestress } from '../model/loads/member-load-carry';
import { hasExplicitLocalY } from '../model/element-3d-metadata';
import { memberLoadGeometry } from '../model/edit/member-split';
import { turnedSigns } from '../model/edit/transform-fields';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { carriedBracing, type SteelBracing } from '../engine/steel/flange-bracing';
import type { ModelData } from '../engine/solver-service';

type Sections = ReadonlyMap<number, Pick<Section, 'shape' | 'rotation'>>;

/** Where a member's flanges are held, measured from its other end. */
function reversedBracing(el: Element, ni: Point, nj: Point, sections: Sections, fields: Partial<Element>, sz: 1 | -1): SteelBracing {
  const L = Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0));
  const { top, bottom, ...rest } = carriedBracing(el.bracing!, [el, ni, nj, sections], [{ ...el, ...fields, sectionId: el.variableSection?.sectionJ ?? el.sectionId }, nj, ni, sections], sz);
  const turn = (h: SteelBracing['top']) => (Array.isArray(h) ? h.map((x) => Math.round((L - x) * 1e9) / 1e9).sort((a, b) => a - b) : h);
  return { ...rest, ...(top !== undefined ? { top: turn(top) } : {}), ...(bottom !== undefined ? { bottom: turn(bottom) } : {}) };
}

/** The local axes of a member told from its other end: the fields that state them, its bracing with them, and the sign each axis takes. */
export function reversedAxes(el: Element, ni: Point, nj: Point, sections: Sections): { fields: Partial<Element>; sy: 1 | -1; sz: 1 | -1 } {
  const { sy, sz } = turnedSigns(sections.get(el.sectionId));
  const rotation = (id: number) => sections.get(id)?.rotation ?? 0, first = rotation(el.sectionId), last = rotation(el.variableSection?.sectionJ ?? el.sectionId);
  const roll = -(el.rollAngle ?? 0) - first - last;
  const fields: Partial<Element> = el.rollAngle !== undefined || first !== 0 || last !== 0 ? { rollAngle: roll + 0 } : {};
  const stated = hasExplicitLocalY(el);
  const told = (f: Partial<Element>) => ({ fields: el.bracing ? { ...f, bracing: reversedBracing(el, ni, nj, sections, f, sz) } : f, sy, sz });
  if (!stated && sz === 1) return told(fields);
  const P = (id: number, n: Point) => ({ id, x: n.x, y: n.y, z: n.z ?? 0 });
  const y = stated ? [el.localYx!, el.localYy!, el.localYz!] : computeLocalAxes3D(P(el.nodeI, ni), P(el.nodeJ, nj)).ey;
  return told({ ...fields, localYx: sy * y[0]! + 0, localYy: sy * y[1]! + 0, localYz: sy * y[2]! + 0 });
}

type Point = { x: number; y: number; z?: number };

interface ReversibleModel {
  nodes: Map<number, Point>;
  elements: Map<number, Element>;
  sections: Map<number, Pick<Section, 'shape' | 'rotation'>>;
  loads: readonly Load[];
}

export function reverseElementInModel(model: ReversibleModel, id: number, is3D = false): boolean {
  const el = model.elements.get(id);
  if (!el) return false;
  const ni = model.nodes.get(el.nodeI), nj = model.nodes.get(el.nodeJ);
  if (!ni || !nj) return false;
  const L = Math.hypot(nj.x - ni.x, nj.y - ni.y, (nj.z ?? 0) - (ni.z ?? 0));
  const loadedL = is3D && el.offset ? memberLoadGeometry(model as unknown as ModelData).length(el) : L;
  const { fields, sy, sz } = reversedAxes(el, ni, nj, is3D ? model.sections : new Map());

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
  Object.assign(next, fields);
  if (el.offset) {
    const turn = (v?: { x: number; y: number; z: number }) => {
      if (!v) return undefined;
      if (el.offset!.frame !== 'local') return { ...v };
      return { x: -v.x, y: sy * v.y, z: sz * v.z };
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
        return { type: 'distributed3d', data: reverseDistributedLoad(l.data, loadedL, { sy, sz }) };
      case 'pointOnElement3d': {
        return { type: 'pointOnElement3d', data: reversePointLoad(l.data, loadedL, { sy, sz }) };
      }
      case 'thermal':
        // An explicit Y reference keeps Y and reverses Z, an automatic one the other way round.
        // Each temperature difference follows its faces; uniform heating stays put.
        if (!is3D) return l;
        return { type: 'thermal', data: carryThermal(l.data, { sy, sz }) };
      case 'prestress3d':
        return { type: 'prestress3d', data: carryPrestress(l.data, sz, true) };
      default:
        return l;
    }
  });
  return true;
}
