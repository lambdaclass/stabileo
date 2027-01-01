/** `set_project_rules`: what the project states beyond its members and loads, read by PRO's solve. Rigid diaphragms and self-weight are here; mass and spectra in `seismic-input.ts`. */
import { modelStore } from '../store/model.svelte';
import type { SelfWeightLoad } from '../engine/analysis-settings';
import type { DiaphragmConstraint } from '../engine/types-3d';
import { ToolRefusal } from './refusal';
import { built } from './answers';
import { defaultCaseId } from './scope';
import { editSeismicInput, SEISMIC_SCHEMA } from './seismic-input';
import { MODEL_ARG, type McpTool } from './tool';

const TOL = 1e-3;

const SCHEMA = {
  self_weight: {
    type: 'array',
    description: 'Which cases carry the members\' weight. Replaces the rules the model had; [] is none. Default: the first dead-load case, at 1',
    items: { type: 'object', properties: { case: { type: 'string', description: 'Id, name or type' }, factor: { type: 'number', description: 'Default 1; 1.05 adds 5 % for connections' }, direction: { type: 'string', enum: ['down', '+X', '-X', '+Y', '-Y'], description: 'Default down' }, members: { type: 'array', items: { type: 'integer' }, description: 'Default all' } }, required: ['case'] },
  },
  add_diaphragms: {
    type: 'array',
    description: 'A floor rigid in plan: its nodes move together in x, y and the rotation about z. For a concrete slab, not a metal deck or a braced roof; the beams of the level then carry no axial force',
    items: { type: 'object', properties: { z: { type: 'number', description: 'Level, m: every node on it' }, nodes: { type: 'array', items: { type: 'integer' }, description: 'Or these nodes, all at one level' } } },
  },
  remove_diaphragms: { type: 'array', items: { type: 'number' }, description: 'Levels (m) whose rigid diaphragms are removed' },
} as const;

const DIRECTIONS: Record<string, { direction: 'X' | 'Y' | 'Z'; sign: number }> = {
  down: { direction: 'Z', sign: -1 }, '+X': { direction: 'X', sign: 1 }, '-X': { direction: 'X', sign: -1 }, '+Y': { direction: 'Y', sign: 1 }, '-Y': { direction: 'Y', sign: -1 },
};

const levelOf = (node: number): number => modelStore.nodes.get(node)?.z ?? 0;
const isDiaphragm = (c: { type: string }): c is DiaphragmConstraint => c.type === 'diaphragm';

function setSelfWeight(rules: Array<Record<string, any>>, caseOf: (v: unknown) => number): string {
  const stated: SelfWeightLoad[] = rules.map((r) => {
    const factor = r.factor === undefined ? 1 : r.factor;
    if (!(typeof factor === 'number' && Number.isFinite(factor) && factor > 0)) throw new ToolRefusal('self_weight: factor must be above zero; direction says which way it acts.');
    const d = DIRECTIONS[r.direction ?? 'down'];
    if (!d) throw new ToolRefusal(`self_weight: direction is one of ${Object.keys(DIRECTIONS).join(', ')}.`);
    const missing = ((r.members ?? []) as number[]).filter((id) => !modelStore.elements.has(id));
    if (missing.length) throw new ToolRefusal(`self_weight: the model has no member ${missing.slice(0, 10).join(', ')}.`);
    if (r.members && !r.members.length) throw new ToolRefusal('self_weight: members is empty; leave it out for all of them.');
    return { caseId: caseOf(r.case), direction: d.direction, factor: d.sign * factor, ...(r.members ? { elements: [...new Set(r.members as number[])] } : {}) };
  });
  stated.forEach((a, i) => stated.slice(i + 1).forEach((b) => {
    if (a.caseId !== b.caseId || a.direction !== b.direction) return;
    if (!a.elements || !b.elements || a.elements.some((e) => b.elements!.includes(e))) throw new ToolRefusal(`self_weight: two rules put the weight of the same members in case ${a.caseId}, in the same direction: it would count twice.`);
  }));
  modelStore.adoptAnalysis({ selfWeight: stated });
  return stated.length ? `self-weight stated in case(s) ${[...new Set(stated.map((r) => r.caseId))].join(', ')}` : 'self-weight off';
}

function addDiaphragm(d: Record<string, any>): string {
  if ((d.z === undefined) === (d.nodes === undefined)) throw new ToolRefusal('add_diaphragms: give z (a level) or nodes, one of the two.');
  const missing = ((d.nodes ?? []) as number[]).filter((id) => !modelStore.nodes.has(id));
  if (missing.length) throw new ToolRefusal(`add_diaphragms: the model has no node ${missing.slice(0, 10).join(', ')}.`);
  const nodes: number[] = d.nodes ? [...new Set(d.nodes as number[])] : [...modelStore.nodes.values()].filter((n) => Math.abs((n.z ?? 0) - d.z) <= TOL).map((n) => n.id);
  if (nodes.length < 2) throw new ToolRefusal(`add_diaphragms: ${d.nodes ? 'a diaphragm joins at least two nodes' : `fewer than two nodes are at z = ${d.z} m`}.`, `The levels are ${[...new Set([...modelStore.nodes.values()].map((n) => Number((n.z ?? 0).toFixed(3))))].sort((a, b) => a - b).slice(0, 40).join(', ')} m.`);
  const z = levelOf(nodes[0]!);
  if (nodes.some((n) => Math.abs(levelOf(n) - z) > TOL)) throw new ToolRefusal('add_diaphragms: the nodes are not all at one level: a rigid diaphragm here is horizontal.');
  const taken = new Set((modelStore.constraints as ReadonlyArray<{ type: string }>).filter(isDiaphragm).flatMap((c) => [c.masterNode, ...c.slaveNodes]));
  const twice = nodes.filter((n) => taken.has(n));
  if (twice.length) throw new ToolRefusal(`add_diaphragms: node(s) ${twice.slice(0, 10).join(', ')} are already in a diaphragm.`, 'remove_diaphragms takes off the ones of a level.');
  const held = nodes.filter((n) => [...modelStore.supports.values()].some((s) => s.nodeId === n));
  if (held.length) throw new ToolRefusal(`add_diaphragms: node(s) ${held.slice(0, 10).join(', ')} have a support, which would hold the whole floor.`, 'Give the nodes of the floor without them.');
  const at = nodes.map((id) => modelStore.nodes.get(id)!);
  const cx = at.reduce((s, n) => s + n.x, 0) / at.length, cy = at.reduce((s, n) => s + n.y, 0) / at.length;
  const master = at.reduce((a, b) => (Math.hypot(b.x - cx, b.y - cy) < Math.hypot(a.x - cx, a.y - cy) - 1e-9 ? b : a)).id;
  modelStore.addConstraint({ type: 'diaphragm', masterNode: master, slaveNodes: nodes.filter((n) => n !== master), plane: 'XY' });
  return `rigid diaphragm at z = ${Number(z.toFixed(3))} m: ${nodes.length} nodes`;
}

function removeDiaphragms(z: number): string {
  const at = (modelStore.constraints as ReadonlyArray<{ type: string }>).map((c, i) => ({ c, i })).filter(({ c }) => isDiaphragm(c) && Math.abs(levelOf(c.masterNode) - z) <= TOL).map(({ i }) => i);
  if (!at.length) throw new ToolRefusal(`remove_diaphragms: no rigid diaphragm is at z = ${z} m.`);
  for (const i of at.reverse()) modelStore.removeConstraint(i);
  return `${at.length} rigid diaphragm(s) removed at z = ${z} m`;
}

function editRules(a: Record<string, any>, done: string[], caseOf: (v: unknown) => number): void {
  for (const z of a.remove_diaphragms ?? []) done.push(removeDiaphragms(z));
  for (const d of a.add_diaphragms ?? []) done.push(addDiaphragm(d));
  if (a.self_weight !== undefined) done.push(setSelfWeight(a.self_weight, caseOf));
}

/** The constraints, connectors and stated self-weight of the loaded model, for its summary; empty when it has none. */
export function projectRulesSummary(): Record<string, unknown> {
  const constraints = modelStore.constraints as ReadonlyArray<{ type: string }>;
  const floors = constraints.filter(isDiaphragm).map((c) => ({ z_m: Number(levelOf(c.masterNode).toFixed(3)), nodes: c.slaveNodes.length + 1 }));
  const others: Record<string, number> = {};
  for (const c of constraints) if (!isDiaphragm(c)) others[c.type] = (others[c.type] ?? 0) + 1;
  const stated = modelStore.model.analysis?.selfWeight;
  return {
    ...(floors.length ? { rigid_diaphragms: floors.slice(0, 60), ...(floors.length > 60 ? { rigid_diaphragms_total: floors.length } : {}) } : {}),
    ...(Object.keys(others).length ? { other_constraints: others } : {}),
    ...(modelStore.model.connectors?.size ? { connectors: modelStore.model.connectors.size } : {}),
    ...(stated ? { self_weight_rules: stated.map(ruleText) } : {}),
  };
}

export function ruleText(r: SelfWeightLoad): string {
  const reach = r.elements ? `${r.elements.length} member(s)` : r.groupId !== undefined ? `group ${r.groupId}` : r.exceptGroupId !== undefined ? `all but group ${r.exceptGroupId}` : 'the whole structure';
  const way = r.direction === 'Z' ? (r.factor < 0 ? 'down' : 'up') : `${r.factor < 0 ? '-' : '+'}${r.direction}`;
  return `case ${r.caseId}: ${Number(Math.abs(r.factor).toPrecision(6))} × weight of ${reach}, ${way}`;
}

export const setProjectRules: McpTool = {
  name: 'set_project_rules',
  title: 'Rigid floors, self-weight, mass and spectra',
  description: 'What the structure is taken to be beyond its members and loads: floors rigid in plan, which cases carry the self-weight, what counts as mass, and response-spectrum cases on a design spectrum you give. Each is an engineering decision: state what you set and why. undo takes the call back.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, ...SCHEMA, ...SEISMIC_SCHEMA } },
  ui: true,
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const changed: string[] = [];
    ws.change(m, 'set_project_rules', () => modelStore.batch(() => {
      editRules(args, changed, defaultCaseId);
      editSeismicInput(args, changed, defaultCaseId);
      if (!changed.length) throw new ToolRefusal('set_project_rules was given nothing to change.');
    }));
    return built(m, { changed });
  },
};
