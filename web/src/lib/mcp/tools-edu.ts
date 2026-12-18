/**
 * The direct stiffness method step by step on a small model, with the app's pedagogical solver
 * (the one Stabileo's EDU mode teaches with): plane frames and trusses in the XZ plane as 2D
 * (three degrees of freedom per node), anything else in 3D (six).
 */
import { modelStore } from '../store/model.svelte';
import { buildSolverInput3D } from '../engine/solver-service';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { solveDetailed, type DSMStepData } from '../engine/solver-detailed';
import { solveDetailed3D } from '../engine/solver-detailed-3d';
import type { SolverInput, SupportType } from '../engine/types';
import type { SolverInput3D } from '../engine/types-3d';
import { ToolRefusal } from './workspace';
import { scopeOf } from './scope';
import { selfWeightPlan } from './answers';
import { requireLoadedAnalysable } from './fidelity';
import { MODEL_ARG, type McpTool } from './tool';

const sig = (v: number) => (Math.abs(v) < 1e-9 ? 0 : Number(v.toPrecision(5)));
const mat = (m: number[][]) => m.map((row) => row.map(sig));
const vec = (v: number[]) => v.map(sig);

function caseInput(caseId: number, selfWeight: boolean): SolverInput3D {
  const loads = modelStore.loads.filter((l) => ((l.data as { caseId?: number }).caseId ?? 1) === caseId);
  const weighted = selfWeight && selfWeightPlan(true).cases.includes(caseId);
  const input = buildSolverInput3D({ ...(modelStore.model as object), loads } as never, weighted, false, { expandMemberOffsets: false });
  if (!input) throw new ToolRefusal('The model has nothing to solve.');
  return input;
}

/** The 3D input of a model in the XZ plane as the 2D input the plane solver takes, or why it cannot be. */
function planar(input: SolverInput3D): SolverInput | string {
  const nodes = [...input.nodes.values()];
  if (nodes.some((n) => Math.abs(n.y) > 1e-9)) return 'not every node is at y = 0';
  const out: SolverInput = { nodes: new Map(), materials: new Map(), sections: new Map(), elements: new Map(), supports: new Map(), loads: [] };
  for (const n of nodes) out.nodes.set(n.id, { id: n.id, x: n.x, z: n.z });
  for (const m of input.materials.values()) out.materials.set(m.id, { id: m.id, e: m.e, nu: m.nu });
  for (const s of input.sections.values()) out.sections.set(s.id, { id: s.id, a: s.a, iz: s.iy });
  const sign = new Map<number, number>();
  for (const e of input.elements.values()) {
    const ni = input.nodes.get(e.nodeI)!, nj = input.nodes.get(e.nodeJ)!;
    const axes = computeLocalAxes3D(ni, nj, undefined, undefined, false);
    const given = computeLocalAxes3D(ni, nj, e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined, e.rollAngle, false);
    if (given.ez.some((v, i) => Math.abs(v - axes.ez[i]!) > 1e-9)) return `member ${e.id} is rolled about its axis`;
    const L = axes.L, perp = [-(nj.z - ni.z) / L, (nj.x - ni.x) / L];
    sign.set(e.id, Math.sign(perp[0]! * axes.ez[0] + perp[1]! * axes.ez[2]) || 1);
    out.elements.set(e.id, { id: e.id, type: e.type === 'frame' ? 'frame' : 'truss', nodeI: e.nodeI, nodeJ: e.nodeJ, materialId: e.materialId, sectionId: e.sectionId, hingeStart: e.releaseMyStart, hingeEnd: e.releaseMyEnd });
  }
  for (const s of input.supports.values()) {
    const key = `${+s.rx}${+s.rz}${+s.rry}`;
    const type: SupportType | undefined = ({ '111': 'fixed', '110': 'pinned', '010': 'rollerX', '100': 'rollerZ', '011': 'guidedX' } as Record<string, SupportType>)[key];
    if (!type) return `the support at node ${s.nodeId} holds a combination the plane solver has no name for`;
    if (s.kx || s.ky || s.kz) return `the support at node ${s.nodeId} has springs`;
    out.supports.set(s.nodeId, { id: s.nodeId, nodeId: s.nodeId, type });
  }
  for (const l of input.loads) {
    if (l.type === 'nodal') {
      if (Math.abs(l.data.fy) > 1e-12 || Math.abs(l.data.mx) > 1e-12 || Math.abs(l.data.mz) > 1e-12) return 'a load acts out of the XZ plane';
      out.loads.push({ type: 'nodal', data: { nodeId: l.data.nodeId, fx: l.data.fx, fz: l.data.fz, my: l.data.my } });
    } else if (l.type === 'distributed') {
      if (Math.abs(l.data.qYI) > 1e-12 || Math.abs(l.data.qYJ) > 1e-12) return 'a member load acts out of the XZ plane';
      const k = sign.get(l.data.elementId) ?? 1;
      out.loads.push({ type: 'distributed', data: { elementId: l.data.elementId, qI: k * l.data.qZI, qJ: k * l.data.qZJ, ...(l.data.a !== undefined ? { a: l.data.a } : {}), ...(l.data.b !== undefined ? { b: l.data.b } : {}) } });
      if ((l.data.qXI ?? 0) || (l.data.qXJ ?? 0)) out.loads.push({ type: 'axialDistributed', data: { elementId: l.data.elementId, qI: l.data.qXI ?? 0, qJ: l.data.qXJ ?? 0, ...(l.data.a !== undefined ? { a: l.data.a } : {}), ...(l.data.b !== undefined ? { b: l.data.b } : {}) } } as never);
    } else if (l.type === 'pointOnElement') {
      if (Math.abs(l.data.py) > 1e-12) return 'a point load acts out of the XZ plane';
      out.loads.push({ type: 'pointOnElement', data: { elementId: l.data.elementId, a: l.data.a, p: (sign.get(l.data.elementId) ?? 1) * l.data.pz, ...(l.data.px ? { px: l.data.px } : {}) } });
    } else return 'a thermal load is not explained here';
  }
  return out;
}

function steps(d: DSMStepData, plane: boolean, full: boolean) {
  const big = d.K.length > 24;
  return {
    method: plane ? 'Plane frame: three degrees of freedom per node (u along x, w along z, θ about y); trusses two' : 'Space frame: six degrees of freedom per node (ux, uy, uz, θx, θy, θz)',
    units: 'kN, m, rad; E in kN/m²',
    step1_dof_numbering: { free: d.dofNumbering.nFree, total: d.dofNumbering.nTotal, per_node: d.dofNumbering.dofsPerNode, dofs: d.dofNumbering.dofs.map((x) => ({ node: x.nodeId, label: x.label, index: x.globalIndex, free: x.isFree })) },
    step2_3_elements: d.elements.map((e) => ({
      member: e.elementId, type: e.type, L: sig(e.length), angle_deg: sig((e.angle * 180) / Math.PI), E: sig(e.E), A: sig(e.A), I: sig(e.Iz),
      dofs: e.dofLabels, ...(full || !big ? { k_local: mat(e.kLocal), T: mat(e.T), k_global: mat(e.kGlobal) } : {}),
    })),
    step4_global_K: full || !big ? { labels: d.dofLabels, K: mat(d.K) } : `K is ${d.K.length}×${d.K.length}: ask with full true to see it`,
    step5_load_vector: { F: vec(d.F), sources: d.loadContributions.slice(0, 60).map((c) => ({ dof: c.dofLabel, from: c.source, value: sig(c.value) })) },
    step6_partition: { free_labels: d.dofNumbering.dofs.filter((x) => x.isFree).map((x) => x.label), Kff: full || d.Kff.length <= 24 ? mat(d.Kff) : `${d.Kff.length}×${d.Kff.length}`, Ff: vec(d.FfMod) },
    step7_solution_u_free: d.dofNumbering.dofs.filter((x) => x.isFree).map((x, k) => ({ dof: x.label, value: sig(d.uFree[k] ?? 0) })),
    step8_reactions: d.dofNumbering.dofs.filter((x) => !x.isFree).map((x, k) => ({ dof: x.label, value: sig(d.reactionsRaw[k] ?? 0) })),
    step9_member_end_forces: d.elementForces.map((f) => ({ member: f.elementId, u_local: vec(f.uLocal), k_u: vec(f.fLocalRaw), fixed_end_forces: vec(f.fixedEndForces), end_forces: vec(f.fLocalFinal) })),
    ...(d.nullModes.length ? { note: `Degrees of freedom left at zero (no stiffness, no load): ${d.nullModes.join(', ')}` } : {}),
  };
}

const explain: McpTool = {
  name: 'explain_stiffness_method',
  title: 'The stiffness method, step by step',
  description: 'The direct stiffness method on a small model, step by step, with every matrix: numbering of the degrees of freedom, each member\'s local stiffness, rotation and global stiffness, assembly of K, the load vector with where each term comes from, partition by supports, solution, reactions and member end forces. A model in the XZ plane is explained as a plane frame (3 degrees of freedom per node), any other as a space frame. For teaching and for checking a hand calculation. At most 10 nodes.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, case: { type: ['integer', 'string'], description: 'Load case, by id, name or type; needed when more than one case carries loads' }, self_weight: { type: 'boolean', description: 'Default false, to keep the numbers readable' }, full: { type: 'boolean', description: 'Every matrix even when large' } } },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    requireLoadedAnalysable(m);
    if (modelStore.nodes.size > 10) throw new ToolRefusal(`The model has ${modelStore.nodes.size} nodes; the step by step is for at most 10.`, 'Build a smaller one with create_model (y = 0 for a plane frame).');
    if (args.combination !== undefined) throw new ToolRefusal('The step by step is for one load case.');
    const caseId = scopeOf({ case: args.case }, args.self_weight === true).id;
    const input = caseInput(caseId, args.self_weight === true);
    const plane = planar(input);
    const full = args.full === true;
    if (typeof plane !== 'string') return { data: { model: m.id, case: caseId, ...steps(solveDetailed(plane), true, full) } };
    return { data: { model: m.id, case: caseId, why_3d: plane, ...steps(solveDetailed3D(input), false, full) } };
  },
};

export function eduToolset(): McpTool[] {
  return [explain];
}
