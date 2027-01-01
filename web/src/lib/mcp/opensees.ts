/**
 * The model as an OpenSeesPy script that solves it again with another engine and prints how far
 * Stabileo's results are from OpenSees's. It is written from the input Stabileo's engine solves,
 * and only when every part of it can be written exactly.
 *
 * Member loads go as nodal loads on stations along the member: a linear load is three Gauss point
 * loads, which give the exact end forces of a cubic deflected shape. OpenSees's own element loads
 * ignore end releases for point and trapezoidal loads.
 */
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { stabiliseOrphanRotations3D } from '../engine/orphan-rotations-3d';
import { hasNonlinearBehaviour } from '../engine/member-behaviour';
import { modelHasMemberOffsets } from '../engine/member-offsets';
import { modelHasJoints3D } from '../engine/expand-joints-3d';
import { hasSettlement } from '../engine/settlement-case';
import type { AnalysisResults3D, SolverInput3D, SolverLoad3D } from '../engine/types-3d';
import { caseInput } from './case-input';
import { ToolRefusal } from './refusal';
import type { StoredModel } from './workspace';
import { SCRIPT_BODY } from './opensees-script';

type Six = [number, number, number, number, number, number];

const GAUSS: ReadonlyArray<readonly [number, number]> = [[-Math.sqrt(0.6), 5 / 9], [0, 8 / 9], [Math.sqrt(0.6), 5 / 9]];

/** Two loads nearer than this part of the member share a station: a piece shorter still ruins the stiffness matrix's condition. */
const MERGE = 2e-3;

const num = (v: number) => (Math.abs(v) < 1e-300 ? 0 : Number(v.toPrecision(15)));

type Link = { type: 'rigidLink'; masterNode: number; slaveNode: number; dofs?: number[] };
/** The ties of a node to another as one rigid body, as a slab's mesh writes over each column's section. */
const rigidLinks = (): Link[] => ((modelStore.model.constraints ?? []) as unknown as Link[]).filter((c) => c.type === 'rigidLink' && (c.dofs === undefined || c.dofs.length === 6));

function requireWritable(): void {
  const m = modelStore.model;
  const links = rigidLinks();
  const freed = new Set([...m.elements.values()].filter((e) => e.type === 'frame').flatMap((e) => [e.nodeI, e.nodeJ]));
  const why = [
    links.length < (m.constraints?.length ?? 0) || links.some((l) => freed.has(l.slaveNode)) ? 'constraints' : '',
    m.connectors?.size ? 'connector elements' : '',
    hasNonlinearBehaviour(m as never) ? 'members or supports that act one way only, or have a force curve' : '',
    modelHasMemberOffsets(m.elements.values()) ? 'member end offsets' : '',
    modelHasJoints3D(m.elements.values()) || [...m.elements.values()].some((e) => e.semiRigid) ? 'partial or semi-rigid joints' : '',
    [...m.elements.values()].some((e) => e.variableSection) ? 'variable-section members' : '',
    hasSettlement(m.supports.values()) || m.loads.some((l) => l.type === 'displacement3d') ? 'support settlements' : '',
    [...m.supports.values()].some((s) => s.isInclined || s.dofFrame === 'local') ? 'inclined supports' : '',
  ].filter(Boolean);
  if (why.length) throw new ToolRefusal(`This model has ${why.join(', ')}, which the OpenSees script does not write: it would solve another structure.`, 'export_model writes it as "ded", "sap2000", "etabs", "staad", "saf" or "ifc", and says what each cannot carry.');
}

/** A load's points along its member: distance from node I and the local forces there. */
function pointsOf(l: SolverLoad3D, L: number): Array<{ x: number; f: Six }> {
  if (l.type === 'pointOnElement') return [{ x: l.data.a, f: [l.data.px ?? 0, l.data.py, l.data.pz, 0, 0, 0] }];
  if (l.type !== 'distributed') return [];
  const d = l.data, a = d.a ?? 0, b = d.b ?? L, half = (b - a) / 2;
  return GAUSS.map(([g, w]) => {
    const t = (1 + g) / 2;
    const q = (i: number, j: number) => (i + (j - i) * t) * w * half;
    return { x: a + 2 * half * t, f: [q(d.qXI ?? 0, d.qXJ ?? 0), q(d.qYI, d.qYJ), q(d.qZI, d.qZJ), 0, 0, 0] };
  });
}

function supportRows(input: SolverInput3D, framed: boolean): Array<[number, number[], number[]]> {
  const rows = new Map([...input.supports.values()].map((s) => [s.nodeId, [s.nodeId, [s.rx, s.ry, s.rz, s.rrx, s.rry, s.rrz].map(Number), [s.kx, s.ky, s.kz, s.krx, s.kry, s.krz].map((k) => num(k ?? 0))] as [number, number[], number[]]]));
  if (framed) return [...rows.values()];
  return [...input.nodes.keys()].map((id) => {
    const [, held, springs] = rows.get(id) ?? [id, [0, 0, 0], [0, 0, 0]];
    return [id, [...held.slice(0, 3), 1, 1, 1], [...springs.slice(0, 3), 0, 0, 0]];
  });
}

function flat(r: AnalysisResults3D) {
  return {
    displacements: Object.fromEntries(r.displacements.map((d) => [d.nodeId, [d.ux, d.uy, d.uz, d.rx, d.ry, d.rz].map(num)])),
    reactions: Object.fromEntries(r.reactions.map((q) => [q.nodeId, [q.fx, q.fy, q.fz, q.mx, q.my, q.mz].map(num)])),
  };
}

export function openSeesScript(m: StoredModel): { script: string; compared: { cases: number; combinations: number }; notes: string[] } {
  requireWritable();
  const base = caseInput(null, false);
  stabiliseOrphanRotations3D(base);
  const shells = [...(base.quads?.values() ?? []), ...(base.plates?.values() ?? [])].map((s) => {
    const mat = base.materials.get(s.materialId)!;
    return [[...s.nodes], num(mat.e * 1000), mat.nu, num(s.thickness)] as const;
  });
  const framed = [...base.elements.values()].some((e) => e.type === 'frame') || shells.length > 0;
  const notes: string[] = [];
  if (shells.length) notes.push('The plates are solved there with OpenSees\'s own shell elements on the same mesh, which are not Stabileo\'s: the two approach the same answer as the mesh is refined, so the script allows them 2 % where members alone must agree to 0.01 %.');

  const members = new Map([...base.elements.values()].map((e) => {
    const ni = base.nodes.get(e.nodeI)!, nj = base.nodes.get(e.nodeJ)!;
    const sec = base.sections.get(e.sectionId)!, mat = base.materials.get(e.materialId)!;
    const axes = computeLocalAxes3D(ni, nj, e.localYx !== undefined ? { x: e.localYx, y: e.localYy ?? 0, z: e.localYz ?? 0 } : undefined, e.rollAngle, false);
    const E = mat.e * 1000;
    return [e.id, { e, axes, E, G: E / (2 * (1 + mat.nu)), sec, stations: [] as number[] }];
  }));

  const cases: Record<string, { name: string; nodal: Array<[number, Six]>; member: Array<[number, number, Six]> }> = {};
  /** The station a point load goes to: its own, or one already there nearer than a piece of beam worth solving, moved with its couple. */
  const place = (id: number, x: number, f: Six): [number, number, Six] => {
    const { stations, axes } = members.get(id)!;
    const near = [[-1, 0], [-2, axes.L], ...stations.map((s, k) => [k, s])].reduce((a, b) => (Math.abs(b[1]! - x) < Math.abs(a[1]! - x) ? b : a)) as [number, number];
    if (Math.abs(near[1] - x) > MERGE * axes.L) return [id, stations.push(x) - 1, f.map(num) as Six];
    const d = x - near[1];
    return [id, near[0], [f[0], f[1], f[2], f[3], f[4] - d * f[2], f[5] + d * f[1]].map(num) as Six];
  };
  for (const c of modelStore.model.loadCases) {
    if (!resultsStore.perCase3D.has(c.id)) continue;
    const entry = (cases[c.id] = { name: c.name, nodal: [], member: [] } as (typeof cases)[string]);
    for (const l of caseInput(c.id, m.selfWeight).loads) {
      if (l.type === 'nodal') { entry.nodal.push([l.data.nodeId, [l.data.fx, l.data.fy, l.data.fz, l.data.mx, l.data.my, l.data.mz].map(num) as Six]); continue; }
      const { axes, E, sec } = members.get(l.data.elementId)!;
      if (l.type === 'thermal') {
        const d = l.data, alpha = d.alpha ?? 12e-6;
        const hy = d.depthY ?? Math.sqrt((12 * sec.iz) / sec.a), hz = d.depthZ ?? Math.sqrt((12 * sec.iy) / sec.a);
        const n = E * sec.a * alpha * d.dtUniform, my = (E * sec.iy * alpha * d.dtGradientZ) / hz, mz = (E * sec.iz * alpha * d.dtGradientY) / hy;
        entry.member.push([d.elementId, -1, [-n, 0, 0, 0, -my, -mz].map(num) as Six], [d.elementId, -2, [n, 0, 0, 0, my, mz].map(num) as Six]);
        continue;
      }
      for (const p of pointsOf(l, axes.L)) entry.member.push(place(l.data.elementId, p.x, p.f));
    }
  }

  const linear = modelStore.model.analysis?.perCombination !== 'pdelta';
  if (!linear && modelStore.combinations.length) notes.push('The combinations are solved with P-Delta here; the script compares the load cases only.');
  const combinations = linear
    ? modelStore.combinations.filter((c) => resultsStore.perCombo3D.has(c.id)).map((c) => ({ id: c.id, name: c.name, factors: c.factors.filter((f) => cases[f.caseId]).map((f) => [f.caseId, f.factor]) }))
    : [];

  const row = (key: number, v: unknown) => `    ${key}: ${JSON.stringify(v)},`;
  const table = (name: string, note: string, rows: string[]) => `# ${note}\n${name} = {\n${rows.join('\n')}\n}\n`;
  const data = [
    table('NODES', 'node: x, y, z (m), z up', [...base.nodes.values()].map((n) => row(n.id, [n.x, n.y, n.z].map(num)))),
    table('MEMBERS', 'member: kind, node I, node J, [E, G (kPa), A (m2), J, Iy, Iz (m4), shear area with Iy, with Iz (m2; 0: rigid in shear)], local x, y, z, releases [T, My, Mz] at I and J, load stations (m from I)',
      [...members].map(([id, { e, axes, E, G, sec, stations }]) => row(id, [e.type === 'frame' ? 'frame' : 'truss', e.nodeI, e.nodeJ, [E, G, sec.a, sec.j, sec.iy, sec.iz, sec.asY ?? 0, sec.asZ ?? 0].map(num), axes.ex.map(num), axes.ey.map(num), axes.ez.map(num), [e.releaseTStart, e.releaseMyStart, e.releaseMzStart].map(Number), [e.releaseTEnd, e.releaseMyEnd, e.releaseMzEnd].map(Number), stations.map(num)]))),
    table('SHELLS', 'corner nodes, E (kPa), Poisson ratio, thickness (m)', shells.map((s, k) => row(k + 1, s))),
    `# node, and the node it moves with as one rigid body\nRIGID_LINKS = ${JSON.stringify(rigidLinks().map((l) => [l.slaveNode, l.masterNode]))}\n`,
    table('SUPPORTS', `node: held [ux, uy, uz, rx, ry, rz], springs (kN/m, kN m/rad)${framed ? '' : '; a truss turns no node, so every rotation is held'}`, supportRows(base, framed).map(([node, held, springs]) => row(node, [held, springs]))),
    table('CASES', 'load case: name, nodal loads [node, [Fx, Fy, Fz, Mx, My, Mz]] in global axes, member loads [member, station (-1: node I, -2: node J), the same six in local axes] (kN, kN m)', Object.entries(cases).map(([id, c]) => row(Number(id), [c.name, c.nodal, c.member]))),
    table('COMBINATIONS', 'combination: name, [[case, factor], ...]', combinations.map((c) => row(c.id, [c.name, c.factors]))),
    table('STABILEO_CASES', "Stabileo's results: displacements (m, rad) and reactions (kN, kN m) by node", Object.keys(cases).map((id) => row(Number(id), flat(resultsStore.perCase3D.get(Number(id)) as AnalysisResults3D)))),
    table('STABILEO_COMBINATIONS', 'and of the combinations', combinations.map((c) => row(c.id, flat(resultsStore.perCombo3D.get(c.id) as AnalysisResults3D)))),
  ];
  return { script: `${SCRIPT_BODY.head}\n${data.join('\n')}${SCRIPT_BODY.code}`, compared: { cases: Object.keys(cases).length, combinations: combinations.length }, notes };
}
