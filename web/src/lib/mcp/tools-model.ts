/** Building, changing and keeping models: the app's generators, models written member by member, edits through the app's own store, and the session's models. */
import { modelStore } from '../store/model.svelte';
import { compactSnapshotForAi } from '../ai/build-model';
import { CREATE_MODEL_SCHEMA, snapshotFromSpec } from './create-model';
import { ALL_PROFILES, profileToSectionFull } from '../data/steel-profiles';
import { findProfile } from '../engine/generators/profile-resolve';
import { modelSummary, structureWeightKg, resultsSummary, solvedSections } from './results';
import { built, dropUntouchedDefaults } from './answers';
import { ToolRefusal } from './refusal';
import { memoryReport, type Workspace } from './workspace';
import { checkNewName, defaultCaseId } from './scope';
import { generatorToolset } from './generators';
import { AREA_DIRECTIONS, placeAreaLoad, type AreaDirection } from './area-loads';
import { addMaterialsAndSections, addThermalLoads, divideMembers, editCases, setMemberProperties, springsOf, SHAPE_FIELDS, SPRINGS } from './member-edits';
import { setProjectRules } from './project-rules';
import { COMBINATIONS_SCHEMA, parseCombinations } from './combinations';
import { isDefinedLoad } from '../model/loads/floor-definitions';
import { physicalPlates } from '../store/physical-plates';
import { editPlates, plateRow, settlePlates } from './plates';
import { PLATE_ITEM, PLATE_LOAD_ITEM } from './plate-schema';
import { checked } from './schema-check';
import { setSolveMode } from './solve-mode';
import { MODEL_ARG, sig, type McpTool } from './tool';

function createModelTool(): McpTool {
  return {
    name: 'create_model',
    title: 'Write a model member by member',
    description: 'A 3D model written out whole: nodes (m, z up), members, materials (E in MPa, unit weight rho in kN/m³), sections (a catalogue name takes the catalogue\'s properties: find_sections; any other needs a, iy, iz in m², m⁴ and j for frame members), supports (fixed3d, pinned3d, rollers, or custom3d with dofRestraints and springs), loads by case and combinations. Sections may also be given by their dimensions (rectangle, circle, pipe, tube). Every reference is checked before anything is placed. Restrain every rigid-body motion. Makes a new model in the session and makes it the current one; for the structures generate_structure has, use it instead. Quantities may be written with units ("6 m", "12 kN/m").',
    inputSchema: CREATE_MODEL_SCHEMA as unknown as Record<string, unknown>,
    ui: true,
    run: async (args, ws) => {
      const name = typeof args.name === 'string' && args.name ? args.name : 'Model';
      const m = ws.create(name, { tool: 'create_model', args }, () => {
        modelStore.restore(snapshotFromSpec({ ...args, name }));
        modelStore.refreshCanonicalSections();
        if (args.plates !== undefined) {
          editPlates(checked({ add: args.plates, add_loads: args.plate_loads ?? [] }, { type: 'object', properties: { add: { type: 'array', items: PLATE_ITEM }, add_loads: { type: 'array', items: PLATE_LOAD_ITEM } } }, 'plates') as Record<string, unknown>, [], defaultCaseId);
          setSolveMode();
          settlePlates();
        } else if (args.plate_loads !== undefined) throw new ToolRefusal('plate_loads needs plates.');
        if (args.load_cases === undefined) dropUntouchedDefaults();
        if (args.combinations !== undefined) for (const c of parseCombinations(args.combinations)) modelStore.addCombination(c.name, c.factors);
      });
      return built(m);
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
/** An id written as text ("3"), as clients that allow one type per argument send it. */
const idText = (v: unknown): number | null => (typeof v === 'string' && /^\s*\d+\s*$/.test(v) ? Number(v) : null);

function sectionIdFor(v: unknown): number {
  const asId = idText(v);
  if (asId !== null && modelStore.sections.has(asId)) return asId;
  if (typeof v === 'number') {
    if (!modelStore.sections.has(v)) throw new ToolRefusal(`The model has no section ${v}.`);
    return v;
  }
  const named = [...modelStore.sections.values()].filter((s) => s.name.trim().toLowerCase() === String(v).trim().toLowerCase());
  if (named.length === 1) return named[0]!.id;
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
    const named = typeof sel.section === 'number' ? [] : [...modelStore.sections.values()].filter((s) => s.name.trim().toLowerCase() === String(sel.section).trim().toLowerCase());
    if (named.length > 1) throw new ToolRefusal(`${what}: ${named.length} sections are called ${JSON.stringify(sel.section)}.`, `Name one by id: ${named.map((s) => s.id).join(', ')}.`);
    const sid = typeof sel.section === 'number' ? sel.section : named[0]?.id ?? idText(sel.section) ?? undefined;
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
  const caseOf = defaultCaseId;
  const newCases = new Map<string, number>();
  for (const c of a.add_load_cases ?? []) {
    const name = checkNewName(c?.name, [...modelStore.model.loadCases.map((x) => x.name), ...newCases.keys()], 'load case');
    newCases.set(name, modelStore.addLoadCase(name, (c.type ?? '') as never));
  }
  if (newCases.size) done.push(`${newCases.size} load case(s) added: ${[...newCases].map(([n, id]) => `${id} "${n}"`).join(', ')}`);
  const caseRef = (v: unknown) => (typeof v === 'string' && newCases.has(v) ? newCases.get(v)! : caseOf(v));
  editCases(a, done, { caseOf: caseRef });
  addMaterialsAndSections(a, done);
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
  const pairOf = (i: number, j: number) => `${Math.min(i, j)}-${Math.max(i, j)}`;
  const joined = new Map(a.add_members?.length ? [...modelStore.elements.values()].map((x) => [pairOf(x.nodeI, x.nodeJ), x.id] as const) : []);
  for (const e of a.add_members ?? []) {
    for (const k of ['node_i', 'node_j'] as const) if (!modelStore.nodes.has(e[k])) throw new ToolRefusal(`add_members: the model has no node ${e[k]}.`);
    if (e.node_i === e.node_j) throw new ToolRefusal('add_members: a member joins two different nodes.');
    const twin = joined.get(pairOf(e.node_i, e.node_j));
    const material = e.material ?? [...modelStore.materials.keys()][0];
    if (!modelStore.materials.has(material)) throw new ToolRefusal(`add_members: the model has no material ${material}.`);
    const sectionId = sectionIdFor(e.section);
    const id = modelStore.addElement(e.node_i, e.node_j, e.type === 'truss' ? 'truss' : 'frame');
    modelStore.updateElement(id, { sectionId, materialId: material });
    members.push(id);
    joined.set(pairOf(e.node_i, e.node_j), id);
    if (twin !== undefined) done.push(`warning: member ${id} joins the same nodes as member ${twin}, so both share the load there; remove one if that was not meant`);
  }
  if (members.length) done.push(`members added: ${members.join(', ')}`);
  if (members.length || a.move_nodes?.length) {
    const flat = [...modelStore.elements.values()].filter((e) => !(modelStore.getElementLength(e.id) > 1e-6)).map((e) => e.id);
    if (flat.length) throw new ToolRefusal(`Member(s) ${flat.slice(0, 10).join(', ')} would have no length: their two nodes would coincide.`);
  }
  divideMembers(a, done, { members: memberIdsOf });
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
  setMemberProperties(a, done, { members: memberIdsOf, caseOf: caseRef });
  const removeMembers = a.remove_members ? ids(a.remove_members, 'remove_members') : [];
  for (const id of removeMembers) { if (!modelStore.elements.has(id)) throw new ToolRefusal(`remove_members: the model has no member ${id}.`); modelStore.removeElement(id); }
  if (removeMembers.length) done.push(`members removed: ${removeMembers.join(', ')}`);
  for (const s of a.set_supports ?? []) {
    if (!modelStore.nodes.has(s.node)) throw new ToolRefusal(`set_supports: the model has no node ${s.node}.`);
    if (!SUPPORT_TYPES.includes(s.type)) throw new ToolRefusal(`set_supports: type is one of ${SUPPORT_TYPES.join(', ')}.`);
    if (s.type === 'custom3d' && !(s.dofRestraints && DOFS.every((k) => typeof s.dofRestraints[k] === 'boolean'))) {
      throw new ToolRefusal('set_supports: a custom3d support needs dofRestraints with tx, ty, tz, rx, ry and rz, each true (held) or false (free).');
    }
    const { springs } = springsOf(s, `set_supports: node ${s.node}`);
    const supportId = modelStore.addSupport(s.node, s.type, springs, s.type === 'custom3d' ? { dofRestraints: s.dofRestraints } as never : undefined);
    if (s.uplift_free) {
      if (s.type === 'custom3d' && !s.dofRestraints.tz) throw new ToolRefusal(`set_supports: node ${s.node}: uplift_free is for a support that holds z rigidly.`);
      modelStore.updateSupport(supportId, { uplift: true });
    }
  }
  if (a.set_supports?.length) done.push(`${a.set_supports.length} support(s) set`);
  for (const node of a.remove_supports ?? []) {
    const sup = [...modelStore.supports.values()].find((s) => s.nodeId === node);
    if (!sup) throw new ToolRefusal(`remove_supports: node ${node} has no support.`);
    modelStore.removeSupport(sup.id);
  }
  if (a.remove_supports?.length) done.push(`${a.remove_supports.length} support(s) removed`);
  let loads = 0;
  for (const l of a.add_nodal_loads ?? []) {
    if (!modelStore.nodes.has(l.node)) throw new ToolRefusal(`add_nodal_loads: the model has no node ${l.node}.`);
    if (!['fx', 'fy', 'fz', 'mx', 'my', 'mz'].some((k) => l[k] !== undefined)) throw new ToolRefusal(`add_nodal_loads: the load on node ${l.node} has no component. Give fx, fy, fz (kN), mx, my or mz (kN·m).`);
    modelStore.addNodalLoad3D(l.node, opt(l.fx, 'fx'), opt(l.fy, 'fy'), opt(l.fz, 'fz'), opt(l.mx, 'mx'), opt(l.my, 'my'), opt(l.mz, 'mz'), caseRef(l.case));
    loads++;
  }
  for (const l of a.add_member_loads ?? []) {
    const list = memberIdsOf(l, 'add_member_loads');
    const frame = (l.frame ?? 'global') as 'global' | 'local' | 'projected';
    const qz = opt(l.qz, 'qz'), qy = opt(l.qy, 'qy'), qx = opt(l.qx, 'qx');
    const qxj = l.qx_end === undefined ? qx : num(l.qx_end, 'qx_end');
    const qzj = l.qz_end === undefined ? qz : num(l.qz_end, 'qz_end'), qyj = l.qy_end === undefined ? qy : num(l.qy_end, 'qy_end');
    if ([l.qz, l.qy, l.qx, l.qz_end, l.qy_end, l.qx_end].every((v) => v === undefined)) throw new ToolRefusal('add_member_loads: the load has no component. Give qx, qy or qz, in kN/m.');
    const from = l.from_m === undefined ? undefined : num(l.from_m, 'from_m');
    const to = l.to_m === undefined ? undefined : num(l.to_m, 'to_m');
    for (const id of list) {
      const L = modelStore.getElementLength(id);
      const a = from ?? 0, b = to ?? L;
      if (a < 0 || b > L + 1e-9 || !(b > a)) throw new ToolRefusal(`add_member_loads: member ${id} is ${L.toPrecision(4)} m long; from_m and to_m must satisfy 0 ≤ from_m < to_m ≤ ${L.toPrecision(4)}.`);
      modelStore.addDistributedLoad3D(id, qy, qyj, qz, qzj, from, to === undefined || Math.abs(to - L) < 1e-12 ? undefined : to, caseRef(l.case), { frame, ...(qx || qxj ? { qXI: qx, qXJ: qxj } : {}) });
    }
    loads += list.length;
  }
  for (const l of a.add_member_point_loads ?? []) {
    const list = memberIdsOf(l, 'add_member_point_loads');
    const frame = l.frame === 'local' ? 'local' : 'global';
    const fx = opt(l.fx, 'fx'), fy = opt(l.fy, 'fy'), fz = opt(l.fz, 'fz');
    if (!fx && !fy && !fz) throw new ToolRefusal('add_member_point_loads: give fx, fy or fz (kN).');
    for (const id of list) {
      const L = modelStore.getElementLength(id);
      const at = l.at_m !== undefined ? num(l.at_m, 'at_m') : l.at_ratio !== undefined ? num(l.at_ratio, 'at_ratio') * L : NaN;
      if (!(at >= 0 && at <= L + 1e-9)) throw new ToolRefusal(`add_member_point_loads: give at_m between 0 and ${L.toPrecision(4)} (member ${id}'s length), or at_ratio between 0 and 1.`);
      modelStore.addPointLoadOnElement3D(id, Math.min(at, L), fy, fz, caseRef(l.case), { ...(fx ? { px: fx } : {}), ...(frame === 'global' ? { frame: 'global' } : {}) });
    }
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
  loads += addThermalLoads(a, { members: memberIdsOf, caseOf: caseRef });
  if (loads) done.push(`${loads} load(s) added`);
  for (const l of a.add_area_loads ?? []) {
    const list = [...(l.members ? memberIdsOf({ members: l.members }, 'add_area_loads') : []), ...((l.sections ?? []) as unknown[]).flatMap((s) => memberIdsOf({ section: s }, 'add_area_loads'))];
    if (!list.length) throw new ToolRefusal('add_area_loads: give members, or the sections whose members carry the surface.');
    if (!(l.q > 0)) throw new ToolRefusal('add_area_loads: q must be above zero; direction says which way it acts ("up" for a suction on a roof).');
    const r = placeAreaLoad(list, { q: l.q, direction: (l.direction ?? 'down') as AreaDirection, normal: l.acts === 'normal', projected: l.acts === 'projected', distribution: l.distribution === 'oneWay' ? 'oneWay' : 'twoWay', span: l.span === 'slope' ? 'slope' : 'level' }, caseRef(l.case));
    done.push(r.text);
  }
  const removeLoads = a.remove_loads ? ids(a.remove_loads, 'remove_loads') : [];
  const written = removeLoads.filter((id) => modelStore.loads.some((l) => l.data.id === id && isDefinedLoad(l)));
  if (written.length) throw new ToolRefusal(`remove_loads: load(s) ${written.slice(0, 10).join(', ')} are a plate's area load as its mesh carries it.`, 'edit_plates with remove_loads takes the plate\'s load off.');
  if (removeLoads.length) done.push(`${modelStore.removeLoads(removeLoads)} load(s) removed`);
  if (!done.length) throw new ToolRefusal('edit_model was given nothing to change.');
  return done;
}

const sel = { members: { type: 'array', items: { type: 'integer' } }, section: { type: 'string' } };
const caseArg = { type: 'string' };

const editModel: McpTool = {
  name: 'edit_model',
  title: 'Change part of a model',
  description: 'Change part of a model, keeping everything else as it is: load cases, nodes, members, materials and sections; end releases, orientation, stiffness factors, tension-only behaviour; supports, springs and supports that can lift; loads per m² on a floor, roof or wall, loads along members, at points and at nodes, temperature and settlements. One call is one revision; undo goes back. Read ids with get_model first. Wherever members are chosen, members lists their ids and section takes every member of one section (id or name). case is a load case by id, name or type, needed when the model has several. Units: m, kN, kN/m, kN·m; z up, gravity negative z. Answers what changed, with the ids of what was added.',
  inputSchema: {
    type: 'object',
    properties: {
      model: MODEL_ARG,
      add_load_cases: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, type: { type: 'string', description: 'D, L, W, E, S, T or empty' } }, required: ['name'] } },
      add_nodes: { type: 'array', items: { type: 'object', properties: { x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['x', 'y', 'z'] } },
      move_nodes: { type: 'array', items: { type: 'object', properties: { id: { type: 'integer' }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['id'] } },
      add_members: { type: 'array', items: { type: 'object', properties: { node_i: { type: 'integer' }, node_j: { type: 'integer' }, type: { type: 'string', enum: ['frame', 'truss'] }, section: { type: 'string', description: 'Section id of the model or catalogue name' }, material: { type: 'integer', description: 'Material id. Default the first' } }, required: ['node_i', 'node_j', 'section'] } },
      set_sections: { type: 'array', items: { type: 'object', properties: { members: sel.members, from_section: { type: 'string', description: 'Or every member that has this section now (id or name)' }, section: { type: 'string', description: 'The new section: id of the model or catalogue name' } }, required: ['section'] } },
      set_releases: { type: 'array', items: { type: 'object', properties: { ...sel, start: { type: 'string', enum: ['pinned', 'fixed'] }, end: { type: 'string', enum: ['pinned', 'fixed'] } } }, description: 'Bending released (pinned) or held (fixed) at a member\'s ends' },
      set_behaviour: { type: 'array', items: { type: 'object', properties: { ...sel, behaviour: { type: 'string', enum: ['linear', 'tensionOnly', 'compressionOnly'] } }, required: ['behaviour'] } },
      remove_members: { type: 'array', items: { type: 'integer' } },
      set_supports: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, type: { type: 'string', enum: SUPPORT_TYPES }, dofRestraints: { type: 'object', description: 'For custom3d: all six, true (held) or false (free or on a spring)', properties: Object.fromEntries(DOFS.map((k) => [k, { type: 'boolean' }])) }, ...Object.fromEntries(SPRINGS.map((k) => [k, { type: 'number', ...(k === 'kx' ? { description: 'Spring, kN/m, for custom3d where the direction is not held' } : k === 'krx' ? { description: 'Rotational spring, kN·m/rad' } : {}) }])), uplift_free: { type: 'boolean', description: 'The support pushes up and never holds down (a footing that can lift)' } }, required: ['node', 'type'] } },
      add_area_loads: {
        type: 'array',
        description: 'A load per m² on a flat floor, roof slope or wall, carried to its members: give the parallel members alone (purlins, joists, girts: half the distance to each neighbour) or every member around and across the surface (panels, two way or one way). The answer gives the area and total force to check against',
        items: { type: 'object', properties: { members: sel.members, sections: { type: 'array', items: { type: 'string' }, description: 'Or every member of these sections (ids or names)' }, q: { type: 'number', description: 'kN/m², above zero' }, direction: { type: 'string', enum: [...AREA_DIRECTIONS], description: 'Default down' }, acts: { type: 'string', enum: ['along', 'projected', 'normal'], description: 'along: q per m² of surface, in direction (dead load, default). projected: q per m² of plan (snow, live load on a slope). normal: square to the surface, toward direction (wind pressure or suction)' }, distribution: { type: 'string', enum: ['twoWay', 'oneWay'], description: 'Over panels. Default twoWay' }, span: { type: 'string', enum: ['level', 'slope'], description: 'oneWay: the span runs level in the surface (along x on a floor) or up its slope (along y on a floor)' }, case: caseArg }, required: ['q'] },
      },
      add_thermal_loads: { type: 'array', items: { type: 'object', properties: { ...sel, dt_c: { type: 'number', description: 'Uniform change, °C' }, dt_gradient_c: { type: 'number', description: 'Bottom face less top face, °C' }, case: caseArg } } },
      add_materials: { type: 'array', items: { type: 'object', properties: { name: { type: 'string' }, e: { type: 'number', description: 'MPa' }, nu: { type: 'number' }, rho: { type: 'number', description: 'Unit weight, kN/m³' }, fy: { type: 'number', description: 'MPa' }, alpha: { type: 'number', description: 'Thermal expansion, 1/°C' } }, required: ['name', 'e'] } },
      add_sections: { type: 'array', description: 'Sections that are not in the catalogue, for set_sections or add_members in the same call by name', items: { type: 'object', properties: { name: { type: 'string' }, ...SHAPE_FIELDS, a: { type: 'number', description: 'm², with iy, iz and j, instead of a shape' }, iy: { type: 'number', description: 'm⁴' }, iz: { type: 'number' }, j: { type: 'number' } } } },
      set_materials: { type: 'array', items: { type: 'object', properties: { ...sel, material: { type: 'string', description: 'Id or name' } }, required: ['material'] } },
      set_orientation: { type: 'array', items: { type: 'object', properties: { ...sel, roll_deg: { type: 'number', description: 'Turn of the section about the member\'s axis; 90 lays an I on its side or turns a column\'s strong axis' } }, required: ['roll_deg'] } },
      set_stiffness: { type: 'array', description: 'Factors on the section\'s properties for the analysis only (cracked concrete: iy 0.35 in beams, 0.7 in columns, as the code asks)', items: { type: 'object', properties: { ...sel, a: { type: 'number' }, iy: { type: 'number' }, iz: { type: 'number' }, j: { type: 'number' } } } },
      divide_members: { type: 'array', description: 'Cut members to have nodes on them; their loads are shared among the pieces', items: { type: 'object', properties: { ...sel, parts: { type: 'integer' }, at_m: { type: 'array', items: { type: 'number' }, description: 'm from node I' } } } },
      clear_loads: { type: 'array', items: { type: 'string' }, description: 'Load cases whose loads are all removed, before the new ones are added' },
      remove_load_cases: { type: 'array', items: { type: 'string' } },
      remove_supports: { type: 'array', items: { type: 'integer' }, description: 'Node ids' },
      add_nodal_loads: { type: 'array', items: { type: 'object', properties: { node: { type: 'integer' }, fx: { type: 'number' }, fy: { type: 'number' }, fz: { type: 'number' }, mx: { type: 'number' }, my: { type: 'number' }, mz: { type: 'number' }, case: caseArg }, required: ['node'] } },
      add_member_loads: { type: 'array', items: { type: 'object', properties: { ...sel, qz: { type: 'number', description: 'kN/m, global z unless frame local (negative is down)' }, qy: { type: 'number' }, qx: { type: 'number', description: 'Global x (wind on a column), or along the member when frame is local' }, qx_end: { type: 'number' }, qz_end: { type: 'number', description: 'At the J end, for a varying load' }, qy_end: { type: 'number' }, from_m: { type: 'number', description: 'Start of a partial load, m from node I. Default 0' }, to_m: { type: 'number', description: 'End of a partial load, m from node I. Default the member\'s length' }, frame: { type: 'string', enum: ['global', 'projected', 'local'], description: 'global (default): per metre of member; projected: global axes, per metre of its projection (snow on a rafter); local: the member\'s axes' }, case: caseArg } } },
      add_member_point_loads: { type: 'array', description: 'A point load on a member, without a node there: the member stays one piece', items: { type: 'object', properties: { ...sel, at_m: { type: 'number', description: 'm from node I' }, at_ratio: { type: 'number', description: 'Or the position as a fraction of the length, 0 to 1' }, fz: { type: 'number', description: 'kN, global z unless frame local (negative is down)' }, fy: { type: 'number' }, fx: { type: 'number', description: 'Global x, or along the member in the local frame' }, frame: { type: 'string', enum: ['global', 'local'], description: 'Default global' }, case: caseArg } } },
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
      combinations: COMBINATIONS_SCHEMA,
    },
    required: ['combinations'],
  },
  annotations: { idempotentHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    const parsed = parseCombinations(args.combinations);
    ws.change(m, 'set_combinations', () => modelStore.batch(() => {
      for (const c of [...modelStore.combinations]) modelStore.removeCombination(c.id);
      for (const c of parsed) modelStore.addCombination(c.name, c.factors);
    }));
    return { data: { model: m.id, revision: m.revision, combinations: modelSummary().combinations } };
  },
};

const PARTS = ['nodes', 'members', 'supports', 'loads', 'materials', 'sections', 'plates'] as const;
const PAGE = 200;

const getModel: McpTool = {
  name: 'get_model',
  title: 'Read a model',
  description: `A model of the session: counts, extent, materials, sections, load cases, combinations and weight. To read the model itself, ask for one part (nodes, members, supports, loads, materials, sections, plates) a page of ${PAGE} at a time with offset; ids, coordinates, connectivity and sections as edit_model takes them. Sections give both the catalogue's table values and the properties the engine solves with (from the drawn shape; they differ from the table in the fourth figure).`,
  inputSchema: { type: 'object', properties: { model: MODEL_ARG, part: { type: 'string', enum: [...PARTS] }, offset: { type: 'integer', description: 'First entry of the page. Default 0' }, limit: { type: 'integer', description: `Entries, at most ${PAGE}` } } },
  ui: true,
  annotations: { readOnlyHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    if (args.part === undefined) return built(m);
    if (!(PARTS as readonly string[]).includes(String(args.part))) throw new ToolRefusal(`part is one of ${PARTS.join(', ')}.`);
    const snap = compactSnapshotForAi(modelStore.snapshot() as unknown as Record<string, unknown>) as Record<string, unknown>;
    const key = args.part === 'members' ? 'elements' : String(args.part);
    let all = (snap[key] as unknown[] | undefined) ?? [];
    if (key === 'plates') all = physicalPlates().map(plateRow);
    if (key === 'loads') all = all.filter((l) => (l as { data?: { fromDef?: unknown } }).data?.fromDef === undefined);
    if (key === 'sections') {
      const solved = solvedSections();
      all = [...modelStore.sections.values()].map((s) => ({ id: s.id, name: s.name, table: { a: s.a, iy: s.iy, iz: s.iz, ...(s.j !== undefined ? { j: s.j } : {}) }, as_solved: solved.get(s.id) }));
    }
    const offset = Math.max(0, Math.floor(Number(args.offset ?? 0)));
    const limit = Math.min(PAGE, Math.max(1, Math.floor(Number(args.limit ?? PAGE))));
    const page = all.slice(offset, offset + limit);
    return { data: { model: m.id, revision: m.revision, part: args.part, total: all.length, offset, entries: page, ...(offset + limit < all.length ? { next_offset: offset + limit } : {}) } };
  },
};

const listModels: McpTool = {
  name: 'list_models',
  title: 'List the session\'s models',
  description: 'The models of this session, with their ids, and which is current, and the memory the server holds, each part measured apart (the snapshots the session budget limits, the JavaScript heap, the engine\'s memory with Node\'s external buffers, the resident size). Tools act on the current model unless given another\'s id.',
  inputSchema: { type: 'object', properties: {} },
  annotations: { readOnlyHint: true },
  run: async (_args, ws) => ({ data: { models: ws.list(), memory: memoryReport(ws) } }),
};

const selectModel: McpTool = {
  name: 'select_model',
  title: 'Make a model current',
  description: 'Make a model of the session the current one: the one tools act on when given no model id. Naming a model in any other call leaves the current one as it is.',
  inputSchema: { type: 'object', properties: { model: MODEL_ARG }, required: ['model'] },
  ui: true,
  annotations: { idempotentHint: true },
  run: async (args, ws) => {
    const m = ws.use(args.model);
    ws.current = m.id;
    return built(m);
  },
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
  description: 'Remove a model from the session, with its history. Files written from it stay.',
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
  const kg = structureWeightKg();
  await ws.solved(m);
  return { m, summary, kg, results: resultsSummary() };
}

function compareResults(a: Summary, b: Summary) {
  const rows: unknown[] = [];
  const pair = (kind: 'cases' | 'combinations') => {
    for (const ra of a[kind]) {
      const key = ra.name.trim().toLowerCase();
      const ma = a[kind].filter((x) => x.name.trim().toLowerCase() === key), mb = b[kind].filter((x) => x.name.trim().toLowerCase() === key);
      if (ma.length > 1 || mb.length > 1) { rows.push({ [kind === 'cases' ? 'case' : 'combination']: ra.name, not_compared: 'more than one has this name in a model, so which matches which is not known' }); continue; }
      const rb = mb[0];
      if (!rb) continue;
      const largest = (x: typeof ra) => Math.max(x.largest_displacement?.total_mm ?? 0, (x as { largest_displacement_between_nodes?: { total_mm: number } }).largest_displacement_between_nodes?.total_mm ?? 0);
      const da = largest(ra), db = largest(rb);
      rows.push({
        [kind === 'cases' ? 'case' : 'combination']: ra.name, largest_displacement_mm: [da, db], change_pct: da ? sig(((db - da) / da) * 100) : null,
        vertical_reaction_kN: [ra.reactions_sum_kN.fz, rb.reactions_sum_kN.fz], verification: [ra.verification.status, rb.verification.status], valid: [ra.valid, rb.valid],
        ...(!ra.valid || !rb.valid ? { warning: 'One side is not an equilibrium of its model (no convergence): this row is not a comparison of solutions.' } : {}),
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
  description: 'Two models side by side: members, sections, weight, and for each case and combination of the same name the largest displacement (at a node or between nodes along a member), the vertical reaction and whether each result is certified. Both are solved if they were not.',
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
        weight_change_pct: A.kg ? sig(((B.kg - A.kg) / A.kg) * 100) : null,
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
  return [...generatorToolset(), createModelTool(), editModel, setProjectRules, setCombinations, getModel, listModels, selectModel, copyModel, deleteModel, undo, compareModels, findSections];
}
