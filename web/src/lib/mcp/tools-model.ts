/** Building, changing and keeping models: the app's generators, models written member by member, edits through the app's own store, and the session's models. */
import { modelStore } from '../store/model.svelte';
import type { ModelSnapshot } from '../store/history.svelte';
import { isSpaceProtocol, toolDefinitions } from '../ai/capabilities/registry';
import { outcomeFromToolCall } from '../ai/capabilities/build-model';
import { compactSnapshotForAi } from '../ai/build-model';
import { ALL_PROFILES, profileToSectionFull } from '../data/steel-profiles';
import { findProfile } from '../engine/generators/profile-resolve';
import { modelSummary, memberWeightKg, resultsSummary } from './results';
import { built, dropUntouchedDefaults } from './answers';
import { ToolRefusal, type StoredModel, type Workspace } from './workspace';
import { caseIdOf } from './scope';
import { generatorToolset } from './generators';
import { MODEL_ARG, r3, type McpTool } from './tool';

const CREATE_MODEL_RULES = ' Rules: ids sequential from 1 per entity; every node with x, y and z (z up), m. Materials: E in MPa, rho in kN/m³ (steel 78.5), fy in MPa. Sections: give a catalogue name (find_sections) and Stabileo fills its properties; give a, iy, iz (m², m⁴) only for a section the catalogue does not have. Supports: type "fixed3d", "pinned3d", or "custom3d" with dofRestraints {tx, ty, tz, rx, ry, rz} (true holds that direction). Restrain every rigid-body motion. Loads: {"type": "nodal3d", "data": {"nodeId", "fx", "fy", "fz", "mx", "my", "mz", "caseId"}} in kN and kN·m, or {"type": "distributed3d", "data": {"elementId", "qZI", "qZJ", "qYI", "qYJ", "frame": "global", "caseId"}} in kN/m; gravity is negative z. Cases: caseId 1 is dead load (D), 2 live load (L), 3 wind (W), 4 earthquake (E). Quantities may be written with units ("6 m", "12 kN/m").';

/** Catalogue sections take the catalogue's properties: an assistant's own numbers for a named profile are not trusted. */
export function withCatalogueSections(args: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(args.sections)) return args;
  return { ...args, sections: (args.sections as Array<Record<string, unknown>>).map((sec) => {
    const p = typeof sec.name === 'string' ? findProfile(sec.name) : undefined;
    if (p) return { ...sec, name: p.name, ...profileToSectionFull(p) };
    if (typeof sec.a !== 'number' || typeof sec.iz !== 'number' || typeof sec.iy !== 'number') {
      throw new ToolRefusal(`Section "${String(sec.name)}" is not in the catalogue.`, 'Give its a, iy and iz, or use find_sections for one that is.');
    }
    return sec;
  }) };
}

/** Loads given without an id get the next free ones, as the app numbers loads. */
function withLoadIds(args: Record<string, unknown>): Record<string, unknown> {
  if (!Array.isArray(args.loads)) return args;
  const loads = args.loads as Array<{ data?: Record<string, unknown> }>;
  let next = loads.reduce((mx, l) => Math.max(mx, Number.isInteger(l?.data?.id) ? Number(l.data!.id) : 0), 0) + 1;
  return { ...args, loads: loads.map((l) => (l && typeof l === 'object' && l.data && typeof l.data === 'object' && l.data.id === undefined ? { ...l, data: { ...l.data, id: next++ } } : l)) };
}

function snapshotFromCreate(args: Record<string, unknown>): { snapshot: ModelSnapshot; summary: string } {
  const outcome = outcomeFromToolCall('create_model', { ...withLoadIds(withCatalogueSections(args)), analysisMode: '3d' }, undefined, false);
  if (!outcome || outcome.kind !== 'snapshot') throw new ToolRefusal(outcome?.message || 'create_model gave no model');
  if (!isSpaceProtocol(outcome.snapshot.analysisMode)) throw new ToolRefusal('The model must be 3D.', 'Give every node x, y and z.');
  return { snapshot: outcome.snapshot as unknown as ModelSnapshot, summary: outcome.changeSummary ?? outcome.message };
}

function createModelTool(): McpTool {
  const def = toolDefinitions('3d', false, false).find((d) => d.name === 'create_model')!;
  const schema = structuredClone(def.input_schema) as { properties: Record<string, any>; required?: string[] };
  delete schema.properties.interpretation;
  delete schema.properties.analysisMode;
  schema.required = (schema.required ?? []).filter((r) => r !== 'interpretation' && r !== 'analysisMode');
  const items = schema.properties.sections?.items;
  if (items) schema.properties.sections = { ...schema.properties.sections, items: { ...items, required: ['id', 'name'] } };
  schema.properties.nodes.items.required = ['id', 'x', 'y', 'z'];
  schema.properties.name = { type: 'string', description: 'A name for the model' };
  return {
    name: 'create_model',
    title: 'Write a model member by member',
    description: `A 3D model written out whole: nodes, members, materials, sections, supports and loads. Makes a new model in the session and makes it the current one; for structures generate_structure has, use it instead.${CREATE_MODEL_RULES}`,
    inputSchema: schema as Record<string, unknown>,
    ui: true,
    run: async (args, ws) => {
      const { name, ...rest } = args as Record<string, unknown> & { name?: string };
      const { snapshot, summary } = snapshotFromCreate(rest);
      const m = ws.create(typeof name === 'string' && name ? name : 'Model', { tool: 'create_model', args: rest }, () => {
        modelStore.restore(snapshot);
        if (typeof name === 'string' && name) modelStore.model.name = name;
        dropUntouchedDefaults();
      });
      return built(m, { changed: summary });
    },
  };
}

const num = (v: unknown, what: string): number => {
  const n = typeof v === 'number' ? v : Number.NaN;
  if (!Number.isFinite(n)) throw new ToolRefusal(`${what} must be a number, given ${JSON.stringify(v)}.`);
  return n;
};
const opt = (v: unknown, what: string): number => (v === undefined || v === null ? 0 : num(v, what));
const ids = (v: unknown, what: string): number[] => {
  if (!Array.isArray(v) || v.some((x) => !Number.isInteger(x))) throw new ToolRefusal(`${what} must be a list of ids.`);
  return v as number[];
};

/** A section by its id in the model or a catalogue name, added to the model when it is not there yet. */
function sectionIdFor(v: unknown): number {
  if (typeof v === 'number') {
    if (!modelStore.sections.has(v)) throw new ToolRefusal(`The model has no section ${v}.`);
    return v;
  }
  const p = typeof v === 'string' ? findProfile(v) : undefined;
  if (!p) throw new ToolRefusal(`Section "${String(v)}" is neither a section of the model nor in the catalogue.`, 'find_sections searches the catalogue; get_model lists the model\'s sections.');
  const have = [...modelStore.sections.values()].find((s) => s.name === p.name);
  return have ? have.id : modelStore.addSection({ name: p.name, ...profileToSectionFull(p) } as never);
}

function memberIdsOf(sel: Record<string, unknown>, what: string): number[] {
  if (Array.isArray(sel.members)) {
    const list = ids(sel.members, `${what}: members`);
    const missing = list.filter((id) => !modelStore.elements.has(id));
    if (missing.length) throw new ToolRefusal(`${what}: the model has no member ${missing.slice(0, 10).join(', ')}.`);
    return list;
  }
  if (sel.section !== undefined) {
    const sid = typeof sel.section === 'number' ? sel.section : [...modelStore.sections.values()].find((s) => s.name === sel.section)?.id;
    const list = [...modelStore.elements.values()].filter((e) => e.sectionId === sid).map((e) => e.id);
    if (!list.length) throw new ToolRefusal(`${what}: no member has section ${JSON.stringify(sel.section)}.`);
    return list;
  }
  throw new ToolRefusal(`${what}: give members (ids) or section (id or name).`);
}

const SUPPORT_TYPES = ['fixed3d', 'pinned3d', 'rollerXY', 'rollerXZ', 'rollerYZ', 'custom3d'];
const DOFS = ['tx', 'ty', 'tz', 'rx', 'ry', 'rz'] as const;

/** One edit_model call, applied in a fixed order so ids given in one list exist for the next. */
function applyEdits(a: Record<string, any>): string[] {
  const done: string[] = [];
  const caseOf = (v: unknown) => (v === undefined ? (modelStore.model.loadCases[0]?.id ?? 1) : caseIdOf(v));
  const newCases = new Map<string, number>();
  for (const c of a.add_load_cases ?? []) {
    if (typeof c?.name !== 'string' || !c.name) throw new ToolRefusal('add_load_cases: each needs a name.');
    newCases.set(c.name, modelStore.addLoadCase(c.name, (c.type ?? '') as never));
  }
  if (newCases.size) done.push(`${newCases.size} load case(s) added: ${[...newCases].map(([n, id]) => `${id} "${n}"`).join(', ')}`);
  const added: number[] = [];
  for (const n of a.add_nodes ?? []) added.push(modelStore.addNode(num(n.x, 'x'), num(n.y, 'y'), num(n.z, 'z')));
  if (added.length) done.push(`nodes added: ${added.join(', ')}`);
  for (const n of a.move_nodes ?? []) {
    if (!modelStore.nodes.has(n.id)) throw new ToolRefusal(`move_nodes: the model has no node ${n.id}.`);
    const p = modelStore.nodes.get(n.id)!;
    modelStore.updateNode(n.id, n.x === undefined ? p.x : num(n.x, 'x'), n.y === undefined ? p.y : num(n.y, 'y'), n.z === undefined ? (p.z ?? 0) : num(n.z, 'z'));
  }
  if (a.move_nodes?.length) done.push(`${a.move_nodes.length} node(s) moved`);
  const members: number[] = [];
  for (const e of a.add_members ?? []) {
    for (const k of ['node_i', 'node_j'] as const) if (!modelStore.nodes.has(e[k])) throw new ToolRefusal(`add_members: the model has no node ${e[k]}.`);
    if (e.node_i === e.node_j) throw new ToolRefusal('add_members: a member joins two different nodes.');
    const material = e.material ?? [...modelStore.materials.keys()][0];
    if (!modelStore.materials.has(material)) throw new ToolRefusal(`add_members: the model has no material ${material}.`);
    const sectionId = sectionIdFor(e.section);
    const id = modelStore.addElement(e.node_i, e.node_j, e.type === 'truss' ? 'truss' : 'frame');
    modelStore.updateElement(id, { sectionId, materialId: material });
    members.push(id);
  }
  if (members.length) done.push(`members added: ${members.join(', ')}`);
  for (const s of a.set_sections ?? []) {
    const list = s.from_section !== undefined ? memberIdsOf({ section: s.from_section }, 'set_sections') : memberIdsOf({ members: s.members }, 'set_sections');
    const sid = sectionIdFor(s.section);
    for (const id of list) modelStore.updateElement(id, { sectionId: sid });
    done.push(`${list.length} member(s) now ${modelStore.sections.get(sid)!.name}`);
  }
  for (const r of a.set_releases ?? []) {
    const list = memberIdsOf(r, 'set_releases');
    const rel = (v: unknown) => ({ my: v === 'pinned', mz: v === 'pinned', t: false });
    for (const id of list) {
      const e = modelStore.elements.get(id)!;
      modelStore.updateElement(id, { ...(r.start !== undefined ? { releaseI: { ...e.releaseI, ...rel(r.start) } } : {}), ...(r.end !== undefined ? { releaseJ: { ...e.releaseJ, ...rel(r.end) } } : {}) });
    }
    done.push(`${list.length} member(s) with ends ${r.start ?? 'kept'} / ${r.end ?? 'kept'}`);
  }
  for (const b of a.set_behaviour ?? []) {
    const list = memberIdsOf(b, 'set_behaviour');
    if (!['linear', 'tensionOnly', 'compressionOnly'].includes(b.behaviour)) throw new ToolRefusal('set_behaviour: behaviour is linear, tensionOnly or compressionOnly.');
    for (const id of list) modelStore.updateElement(id, { behaviour: b.behaviour === 'linear' ? undefined : b.behaviour });
    done.push(`${list.length} member(s) ${b.behaviour}`);
  }
  const removeMembers = a.remove_members ? ids(a.remove_members, 'remove_members') : [];
  for (const id of removeMembers) { if (!modelStore.elements.has(id)) throw new ToolRefusal(`remove_members: the model has no member ${id}.`); modelStore.removeElement(id); }
  if (removeMembers.length) done.push(`members removed: ${removeMembers.join(', ')}`);
  for (const s of a.set_supports ?? []) {
    if (!modelStore.nodes.has(s.node)) throw new ToolRefusal(`set_supports: the model has no node ${s.node}.`);
    if (!SUPPORT_TYPES.includes(s.type)) throw new ToolRefusal(`set_supports: type is one of ${SUPPORT_TYPES.join(', ')}.`);
    if (s.type === 'custom3d' && !(s.dofRestraints && DOFS.every((k) => typeof s.dofRestraints[k] === 'boolean'))) {
      throw new ToolRefusal('set_supports: a custom3d support needs dofRestraints with tx, ty, tz, rx, ry and rz, each true (held) or false (free).');
    }
    modelStore.addSupport(s.node, s.type, undefined, s.type === 'custom3d' ? { dofRestraints: s.dofRestraints } as never : undefined);
  }
  if (a.set_supports?.length) done.push(`${a.set_supports.length} support(s) set`);
  for (const node of a.remove_supports ?? []) {
    const sup = [...modelStore.supports.values()].find((s) => s.nodeId === node);
    if (!sup) throw new ToolRefusal(`remove_supports: node ${node} has no support.`);
    modelStore.removeSupport(sup.id);
  }
  if (a.remove_supports?.length) done.push(`${a.remove_supports.length} support(s) removed`);
  const caseRef = (v: unknown) => (typeof v === 'string' && newCases.has(v) ? newCases.get(v)! : caseOf(v));
  let loads = 0;
  for (const l of a.add_nodal_loads ?? []) {
    if (!modelStore.nodes.has(l.node)) throw new ToolRefusal(`add_nodal_loads: the model has no node ${l.node}.`);
    modelStore.addNodalLoad3D(l.node, opt(l.fx, 'fx'), opt(l.fy, 'fy'), opt(l.fz, 'fz'), opt(l.mx, 'mx'), opt(l.my, 'my'), opt(l.mz, 'mz'), caseRef(l.case));
    loads++;
  }
  for (const l of a.add_member_loads ?? []) {
    const list = memberIdsOf(l, 'add_member_loads');
    const frame = l.frame === 'local' ? 'local' : 'global';
    const qz = opt(l.qz, 'qz'), qy = opt(l.qy, 'qy');
    const qzj = l.qz_end === undefined ? qz : num(l.qz_end, 'qz_end'), qyj = l.qy_end === undefined ? qy : num(l.qy_end, 'qy_end');
    if (frame === 'global' && opt(l.qx, 'qx') !== 0) throw new ToolRefusal('add_member_loads: a load along global x is not offered; give the member load in the local frame (qx along the member) or as nodal loads.');
    for (const id of list) modelStore.addDistributedLoad3D(id, qy, qyj, qz, qzj, undefined, undefined, caseRef(l.case), { frame, ...(frame === 'local' && l.qx ? { qXI: num(l.qx, 'qx'), qXJ: num(l.qx, 'qx') } : {}) });
    loads += list.length;
  }
  for (const d of a.add_settlements ?? []) {
    const sup = [...modelStore.supports.values()].find((s) => s.nodeId === d.node);
    if (!sup) throw new ToolRefusal(`add_settlements: node ${d.node} has no support; a settlement is imposed on a support.`);
    const data: Record<string, unknown> = { nodeId: d.node, caseId: caseRef(d.case) };
    for (const k of ['dx', 'dy', 'dz', 'drx', 'dry', 'drz']) if (d[k] !== undefined) data[k] = num(d[k], k);
    modelStore.addLoadEntry({ type: 'displacement3d', data } as never);
    loads++;
  }
  if (loads) done.push(`${loads} load(s) added`);
  const removeLoads = a.remove_loads ? ids(a.remove_loads, 'remove_loads') : [];
  if (removeLoads.length) done.push(`${modelStore.removeLoads(removeLoads)} load(s) removed`);
  if (!done.length) throw new ToolRefusal('edit_model was given nothing to change.');
  return done;
}

const sel = { members: { type: 'array', items: { type: 'integer' }, description: 'Member ids' }, section: { type: ['integer', 'string'], description: 'Or every member of this section (id or name)' } };
const caseArg = { type: ['integer', 'string'], description: 'Load case by id, name or type. Default the first case' };

const editModel: McpTool = {
  name: 'edit_model',
  title: 'Change part of a model',
  description: 'Change part of a model, keeping everything else as it is: add load cases, nodes and members, move nodes, set sections, end releases or tension-only behaviour, set or remove supports, add nodal loads, member loads and support settlements, remove members and loads. One call is one revision; undo goes back. Read ids with get_model first. Units: m, kN, kN/m, kN·m; z up, gravity negative z. Answers what changed, with the ids of what was added.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      add_load_cases: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, type: { type: 'string', description: 'D, L, W, E, S, T or empty' } }, required: ['name'] } },
      add_nodes: { type: 'array', items: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['x', 'y', 'z'] } },
      move_nodes: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['id'] } },
      add_members: { type: 'array', items: { type: 'object', properties: { node_i: { type: 'integer' }, node_j: { type: 'integer' }, type: { type: 'string', enum: ['frame', 'truss'] }, section: { type: ['integer', 'string'], description: 'Section id of the model or catalogue name' }, material: { type: 'integer', description: 'Material id. Default the first' } }, required: ['node_i', 'node_j', 'section'] } },
      set_sections: { type: 'array', items: { type: 'object', properties: { members: sel.members, from_section: { type: ['integer', 'string'], description: 'Or every member that has this section now (id or name)' }, section: { type: ['integer', 'string'], description: 'The new section: id of the model or catalogue name' } }, required: ['section'] } },
      set_releases: { type: 'array', items: { type: 'object', properties: { ...sel, start: { type: 'string', enum: ['pinned', 'fixed'] }, end: { type: 'string', enum: ['pinned', 'fixed'] } } }, description: 'Bending released (pinned) or held (fixed) at a member\'s ends' },
      set_behaviour: { type: 'array', items: { type: 'object', properties: { ...sel, behaviour: { type: 'string', enum: ['linear', 'tensionOnly', 'compressionOnly'] } }, required: ['behaviour'] } },
      remove_members: { type: 'array', items: { type: 'integer' } },
      set_supports: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, type: { type: 'string', enum: SUPPORT_TYPES }, dofRestraints: { type: 'object', properties: Object.fromEntries(DOFS.map((k) => [k, { type: 'boolean' }])) } }, required: ['node', 'type'] } },
      remove_supports: { type: 'array', items: { type: 'integer' }, description: 'Node ids' },
      add_nodal_loads: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, fx: { type: 'number' }, fy: { type: 'number' }, fz: { type: 'number' }, mx: { type: 'number' }, my: { type: 'number' }, mz: { type: 'number' }, case: caseArg }, required: ['node'] } },
      add_member_loads: { type: 'array', items: { type: 'object', properties: { ...sel, qz: { type: 'number', description: 'kN/m, global z unless frame local (negative is down)' }, qy: { type: 'number' }, qx: { type: 'number', description: 'Along the member, local frame only' }, qz_end: { type: 'number', description: 'At the J end, for a varying load' }, qy_end: { type: 'number' }, frame: { type: 'string', enum: ['global', 'local'], description: 'Default global' }, case: caseArg } } },
      add_settlements: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, dx: { type: 'number' }, dy: { type: 'number' }, dz: { type: 'number', description: 'm, negative is down' }, drx: { type: 'number' }, dry: { type: 'number' }, drz: { type: 'number' }, case: caseArg }, required: ['node'] } },
      remove_loads: { type: 'array', items: { type: 'integer' }, description: 'Load ids (get_model with part "loads")' },
    },
  },
  ui: true,
  run: async (args, ws) => {
    const m = ws.use(args.model);
    let changed: string[] = [];
    ws.change(m, 'edit_model', () => modelStore.batch(() => { changed = applyEdits(args as Record<string, any>); }));
    return built(m, { changed });
  },
};

const setCombinations: McpTool = {
  name: 'set_combinations',
  title: 'Set load combinations',
  description: 'Replace the model\'s load combinations with the ones given, each a name and a factor per load case. Cases are named by id, name or type (D, L…). Stabileo makes no combinations by itself in this version: give the factors your code asks for, e.g. {"name": "1.2D + 1.6L", "factors": {"D": 1.2, "L": 1.6}}.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      combinations: { type: 'array', maxItems: 100, items: { type: 'object', properties: { name: { type: 'string' }, factors: { type: 'object', additionalProperties: { type: 'number' } } }, required: ['name', 'factors'] } },
    },
    required: ['combinations'],
  },
  annotations: { idempotentHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const list = (args.combinations as Array<{ name: string; factors: Record<string, number> }> | undefined) ?? [];
    if (!list.length) throw new ToolRefusal('No combination was given.');
    if (list.length > 100) throw new ToolRefusal('At most 100 combinations.');
    const parsed = list.map((c) => ({ name: String(c.name), factors: Object.entries(c.factors ?? {}).map(([k, f]) => ({ caseId: caseIdOf(k), factor: Number(f) })) }));
    for (const c of parsed) {
      if (!c.factors.length) throw new ToolRefusal(`Combination "${c.name}" has no factors.`);
      if (c.factors.some((f) => !Number.isFinite(f.factor))) throw new ToolRefusal(`Combination "${c.name}" has a factor that is not a number.`);
      if (new Set(c.factors.map((f) => f.caseId)).size !== c.factors.length) throw new ToolRefusal(`Combination "${c.name}" names a case twice.`);
    }
    if (new Set(parsed.map((c) => c.name)).size !== parsed.length) throw new ToolRefusal('Two combinations have the same name.');
    ws.change(m, 'set_combinations', () => modelStore.batch(() => {
      for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
      for (const c of parsed) modelStore.addCombination(c.name, c.factors);
    }));
    return { data: { model: m.id, revision: m.revision, combinations: modelSummary().combinations } };
  },
};

const PARTS = ['nodes', 'members', 'supports', 'loads', 'materials', 'sections'] as const;
const PAGE = 200;

const getModel: McpTool = {
  name: 'get_model',
  title: 'Read a model',
  description: `A model of the session: counts, extent, materials, sections, load cases, combinations and weight. To read the model itself, ask for one part (nodes, members, supports, loads, materials, sections) a page of ${PAGE} at a time with offset; ids, coordinates, connectivity and sections as edit_model takes them.`,
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, part: { type: 'string', enum: [...PARTS] }, offset: { type: 'integer', description: 'First entry of the page. Default 0' }, limit: { type: 'integer', description: `Entries, at most ${PAGE}` } } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    if (args.part === undefined) return built(m);
    if (!(PARTS as readonly string[]).includes(String(args.part))) throw new ToolRefusal(`part is one of ${PARTS.join(', ')}.`);
    const snap = compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>) as Record<string, unknown>;
    const key = args.part === 'members' ? 'elements' : String(args.part);
    const all = (snap[key] as unknown[] | undefined) ?? [];
    const offset = Math.max(0, Math.floor(Number(args.offset ?? 0)));
    const limit = Math.min(PAGE, Math.max(1, Math.floor(Number(args.limit ?? PAGE))));
    const page = all.slice(offset, offset + limit);
    return { data: { model: m.id, revision: m.revision, part: args.part, total: all.length, offset, entries: page, ...(offset + limit < all.length ? { next_offset: offset + limit } : {}) } };
  },
};

const listModels: McpTool = {
  name: 'list_models',
  title: 'List the session\'s models',
  description: 'The models of this session, with their ids, and which is current. Tools act on the current model unless given another\'s id.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true },
  run: async (_args, ws) => ({ data: { models: ws.list() } }),
};

const selectModel: McpTool = {
  name: 'select_model',
  title: 'Make a model current',
  description: 'Make a model of the session the current one.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG }, required: ['model'] },
  ui: true,
  run: async (args, ws) => built(ws.use(args.model)),
};

const copyModel: McpTool = {
  name: 'copy_model',
  title: 'Copy a model',
  description: 'A copy of a model, made current, to try a change while keeping the original for compare_models.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, name: { type: 'string' } } },
  ui: true,
  run: async (args, ws) => {
    const c = ws.copy(ws.use(args.model), typeof args.name === 'string' ? args.name : undefined);
    return built(ws.use(c.id), { copied_from: (c.origin.args as { from: string }).from });
  },
};

const deleteModel: McpTool = {
  name: 'delete_model',
  title: 'Delete a model',
  description: 'Remove a model from the session.',
  inputSchema: { type: 'object', properties: { model: { type: 'string' } }, required: ['model'] },
  annotations: { destructiveHint: true },
  run: async (args, ws) => {
    ws.remove(String(args.model));
    return { data: { deleted: args.model, models: ws.list() } };
  },
};

const undo: McpTool = {
  name: 'undo',
  title: 'Undo the last change',
  description: 'Undo the last change to a model (edit_model, set_combinations).',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG } },
  ui: true,
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const undone = ws.undo(m);
    return built(m, { undone });
  },
};

type Summary = ReturnType<typeof resultsSummary>;

async function solvedSummaryOf(ws: Workspace, id: string) {
  const m = ws.use(id);
  const summary = modelSummary();
  const kg = memberWeightKg();
  await ws.solved(m);
  return { m, summary, kg, results: resultsSummary() };
}

function compareResults(a: Summary, b: Summary) {
  const rows: unknown[] = [];
  const pair = (kind: 'cases' | 'combinations') => {
    for (const ra of a[kind]) {
      const rb = b[kind].find((x) => x.name === ra.name);
      if (!rb) continue;
      const da = ra.largest_displacement?.total_mm ?? 0, db = rb.largest_displacement?.total_mm ?? 0;
      rows.push({
        [kind === 'cases' ? 'case' : 'combination']: ra.name, largest_displacement_mm: [da, db], change_pct: da ? r3(((db - da) / da) * 100) : null,
        vertical_reaction_kN: [ra.reactions_sum_kN.fz, rb.reactions_sum_kN.fz], verification: [ra.verification.status, rb.verification.status],
      });
    }
  };
  pair('combinations');
  pair('cases');
  return rows;
}

const compareModels: McpTool = {
  name: 'compare_models',
  title: 'Compare two models',
  description: 'Two models side by side: members, sections, weight, and for each case and combination of the same name the largest displacement, the vertical reaction and whether each result is certified. Both are solved if they were not.',
  inputSchema: { type: 'object', properties: { a: { type: 'string', description: 'Model id' }, b: { type: 'string', description: 'Model id' } }, required: ['a', 'b'] },
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const A = await solvedSummaryOf(ws, String(args.a));
    const B = await solvedSummaryOf(ws, String(args.b));
    const names = (s: typeof A.summary) => new Set(s.sections.map((x) => x.name));
    const na = names(A.summary), nb = names(B.summary);
    const rows = compareResults(A.results, B.results);
    return {
      data: {
        a: { model: A.m.id, name: A.m.name, revision: A.m.revision, members: A.summary.members, weight_kg: Math.round(A.kg) },
        b: { model: B.m.id, name: B.m.name, revision: B.m.revision, members: B.summary.members, weight_kg: Math.round(B.kg) },
        weight_change_pct: A.kg ? r3(((B.kg - A.kg) / A.kg) * 100) : null,
        sections_only_in_a: [...na].filter((x) => !nb.has(x)),
        sections_only_in_b: [...nb].filter((x) => !na.has(x)),
        results: rows,
        ...(rows.length ? {} : { note: 'The two models share no case or combination name, so their results are not paired.' }),
      },
    };
  },
};

const findSections: McpTool = {
  name: 'find_sections',
  title: 'Search the section catalogue',
  description: 'Search the steel section catalogue (IPE, HEA, HEB, UPN, angles, tubes, round bars…) by name or family. Answers area (cm²), inertias (cm⁴), depth and width (mm) and weight (kg/m).',
  inputSchema: { type: 'object', properties: { query: { type: 'string', description: 'A name or part of one: "IPE 3", "HEB", "L 50"' }, limit: { type: 'integer', description: 'At most 50. Default 20' } }, required: ['query'] },
  annotations: { readOnlyHint: true },
  run: async (args) => {
    const q = String(args.query ?? '').trim().toLowerCase().replace(/\s+/g, ' ');
    if (!q) throw new ToolRefusal('Give a name or a family to search for.');
    const limit = Math.min(50, Math.max(1, Number(args.limit ?? 20)));
    const all = ALL_PROFILES.filter((p) => p.name.toLowerCase().includes(q) || p.family.toLowerCase() === q);
    return { data: { sections: all.slice(0, limit).map((p) => ({ name: p.name, family: p.family, h_mm: p.h, b_mm: p.b, A_cm2: p.a, Iy_cm4: p.iy, Iz_cm4: p.iz, kg_m: p.weight })), found: all.length } };
  },
};

export function modelToolset(): McpTool[] {
  return [...generatorToolset(), createModelTool(), editModel, setCombinations, getModel, listModels, selectModel, copyModel, deleteModel, undo, compareModels, findSections];
}
