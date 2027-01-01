import { modelStore } from './model.svelte';
import { actedNodes } from './acted-nodes';
import { concreteFc } from '../model/design-data';
import type { EdgeBeam } from '../engine/detailing/slab-free-edge';
import { computeLocalAxes3D, memberRoll, statedLocalY } from '../engine/local-axes-3d';
import { memberOffsetAt } from '../engine/member-offsets';
import { planAxes, planSection, type PlanSection } from '../engine/section-in-plan';
import type { ElementForces3D } from '../engine/types-3d';

/** A member by the end of it that meets a joint. */
export interface MemberEnd { elementId: number; end: 'start' | 'end' }

/** The nodes where something other than a member or a level shell can take a vertical force or a moment. */
export function nodesHeldOtherwise(): Set<number> {
  const out = actedNodes();
  for (const s of modelStore.model.supports.values()) out.add(s.nodeId);
  for (const shells of [modelStore.model.quads, modelStore.model.plates]) {
    for (const sh of shells.values()) {
      const z = sh.nodes.map((n) => modelStore.model.nodes.get(n)?.z ?? 0);
      if (Math.max(...z) - Math.min(...z) > 1e-3) for (const n of sh.nodes) out.add(n);
    }
  }
  return out;
}

/** The concrete beams that reach a joint: the way each leaves it and its width. */
export function concreteBeamsAt(nodeId: number, framing: readonly MemberEnd[]): EdgeBeam[] {
  return framing.flatMap(({ elementId, end }) => {
    const el = modelStore.model.elements.get(elementId)!, width = modelStore.model.sections.get(el.sectionId)?.b;
    const here = modelStore.model.nodes.get(nodeId)!, there = modelStore.model.nodes.get(end === 'start' ? el.nodeJ : el.nodeI)!;
    const L = Math.hypot(there.x - here.x, there.y - here.y, (there.z ?? 0) - (here.z ?? 0));
    if (!width || !(L > 0) || concreteFc(modelStore.model.materials.get(el.materialId)) === undefined) return [];
    const off = memberOffsetAt(el, nodeId, modelStore.model.nodes, modelStore.model.sections);
    return [{ way: [(there.x - here.x) / L, (there.y - here.y) / L], at: { x: here.x + off.x, y: here.y + off.y }, width }];
  });
}

/** The section of the column a slab bears on as the plan shows it, how far it stands from its node, and whether every column of the joint stands there. */
export function columnInPlan(nodeId: number, columns: readonly MemberEnd[], bearing: MemberEnd & { b: number; h: number }): { plan: PlanSection; off: { x: number; y: number }; aligned: boolean } {
  const { elements, nodes, sections } = modelStore.model;
  const el = elements.get(bearing.elementId)!;
  const plan = planSection(planAxes(el, nodes.get(el.nodeI)!, nodes.get(el.nodeJ)!, sections), bearing.b, bearing.h);
  const at = (c: MemberEnd) => memberOffsetAt(elements.get(c.elementId)!, nodeId, nodes, sections);
  const off = at(bearing);
  return { plan, off, aligned: columns.every((c) => { const o = at(c); return Math.hypot(o.x - off.x, o.y - off.y) < 1e-3; }) };
}

/** Step in the column end moments across the joint, kN·m, about the supporting column's axes in plan. */
export function momentStep(
  legsHere: readonly MemberEnd[], forces: ReadonlyMap<number, ElementForces3D>, plan: PlanSection,
): { x: number; y: number } {
  let mx = 0;
  let my = 0;
  for (const leg of legsHere) {
    const f = forces.get(leg.elementId);
    const el = modelStore.model.elements.get(leg.elementId);
    if (!f || !el) continue;
    const ni = modelStore.model.nodes.get(el.nodeI);
    const nj = modelStore.model.nodes.get(el.nodeJ);
    if (!ni || !nj) continue;
    // Moment the ELEMENT exerts on the JOINT: the I-end fields are NOT inverted
    // (m_start = f_i), the J-end fields ARE (m_end = −f_j), so element→joint is
    // −reported at I and +reported at J. The local components must then be
    // projected to global with the element's OWN frame — a column modelled
    // top→base has ey flipped relative to the same column modelled base→top,
    // so reading local my/mz without projecting gives the moment of a
    // different building depending on how each member was drawn.
    const axes = computeLocalAxes3D(
      { id: ni.id, x: ni.x, y: ni.y, z: ni.z ?? 0 },
      { id: nj.id, x: nj.x, y: nj.y, z: nj.z ?? 0 },
      statedLocalY(el), memberRoll(el, modelStore.model.sections),
    );
    const [mmx, mmy, mmz] = leg.end === 'start'
      ? [-f.mxStart, -f.myStart, -f.mzStart]
      : [f.mxEnd, f.myEnd, f.mzEnd];
    // M = mmx·ex + mmy·ey + mmz·ez — keep the two horizontal (joint-transfer)
    // components. For a vertical column ex is vertical and drops out here.
    mx += mmx * axes.ex[0] + mmy * axes.ey[0] + mmz * axes.ez[0];
    my += mmx * axes.ex[1] + mmy * axes.ey[1] + mmz * axes.ez[1];
  }
  return { x: mx * plan.x[0] + my * plan.x[1], y: mx * plan.y[0] + my * plan.y[1] };
}
