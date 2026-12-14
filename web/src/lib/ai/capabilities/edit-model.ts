import { isPlainObject } from './actions';
import { AiActionError } from './limits';
import { type Json, asU64, at } from './snapshot-json';
import { is3DWorkspace } from '../../utils/workspace';
import { applyAddMembers, applyMembersWhere, type AddMember, type MembersWhere } from './edit-select';

export interface EditModelParams {
  add_materials?: unknown[];
  add_sections?: unknown[];
  add_nodes?: unknown[];
  add_elements?: unknown[];
  add_supports?: unknown[];
  add_loads?: unknown[];
  update_nodes?: unknown[];
  update_elements?: unknown[];
  remove_nodes?: number[];
  remove_elements?: number[];
  remove_supports?: number[];
  remove_loads?: number[];
  members_where?: MembersWhere[];
  add_members?: AddMember[];
}

const KEYED = { add_materials: 'materials', add_sections: 'sections', add_nodes: 'nodes', add_elements: 'elements', add_supports: 'supports' } as const;
const NEXT: Record<string, string> = { materials: 'material', sections: 'section', nodes: 'node', elements: 'element', supports: 'support', loads: 'load' };
const NODE_FIELDS = ['x', 'y', 'z'] as const;
const ELEMENT_FIELDS = ['type', 'nodeI', 'nodeJ', 'sectionId', 'materialId'] as const;

const idOf = (entry: unknown): number | undefined => asU64(at(entry, 0));
const loadIdOf = (load: unknown): number | undefined => asU64(at(at(load, 'data'), 'id'));

function list(snap: Json, key: string): unknown[] {
  const v = snap[key];
  if (v === undefined) return (snap[key] = []) as unknown[];
  if (!Array.isArray(v)) throw new AiActionError(`snapshot.${key} must be an array`);
  return v;
}

function entryOf(raw: unknown, what: string): [number, Record<string, unknown>] {
  if (!isPlainObject(raw)) throw new AiActionError(`${what} must be an object with an id`);
  const id = asU64(raw.id);
  if (id === undefined) throw new AiActionError(`${what} needs an integer id`);
  return [id, { ...raw }];
}

function removeIds(snap: Json, key: string, ids: readonly number[], what: string): void {
  if (!ids.length) return;
  const have = list(snap, key);
  const gone = new Set(ids);
  const missing = ids.filter((id) => !have.some((e) => idOf(e) === id));
  if (missing.length) throw new AiActionError(`${what} ${missing.join(', ')} not found`);
  snap[key] = have.filter((e) => !gone.has(idOf(e)!));
}

/**
 * A change to part of a model written member by member: what to add, move, change and remove, the rest
 * left as it is. Removing a node takes its members, supports and loads with it; removing a member, its loads.
 */
export function applyModelEdit(snapshot: Json, p: EditModelParams): Json {
  const snap = JSON.parse(JSON.stringify(snapshot)) as Json;

  const removedNodes = new Set(p.remove_nodes ?? []);
  removeIds(snap, 'nodes', [...removedNodes], 'node');
  const orphanMembers = list(snap, 'elements').filter((e) => removedNodes.has(asU64(at(at(e, 1), 'nodeI'))!) || removedNodes.has(asU64(at(at(e, 1), 'nodeJ'))!)).map((e) => idOf(e)!);
  const removedMembers = new Set([...(p.remove_elements ?? []), ...orphanMembers]);
  removeIds(snap, 'elements', p.remove_elements ?? [], 'element');
  snap.elements = list(snap, 'elements').filter((e) => !removedMembers.has(idOf(e)!));
  removeIds(snap, 'supports', p.remove_supports ?? [], 'support');
  snap.supports = list(snap, 'supports').filter((s) => !removedNodes.has(asU64(at(at(s, 1), 'nodeId'))!));
  const removedLoads = new Set(p.remove_loads ?? []);
  const missingLoads = [...removedLoads].filter((id) => !list(snap, 'loads').some((l) => loadIdOf(l) === id));
  if (missingLoads.length) throw new AiActionError(`load ${missingLoads.join(', ')} not found`);
  snap.loads = list(snap, 'loads').filter((l) => {
    const d = at(l, 'data');
    return !removedLoads.has(loadIdOf(l)!) && !removedMembers.has(asU64(at(d, 'elementId'))!) && !removedNodes.has(asU64(at(d, 'nodeId'))!);
  });

  for (const [param, key] of Object.entries(KEYED) as Array<[keyof typeof KEYED, string]>) {
    const have = list(snap, key);
    const taken = new Set(have.map(idOf));
    for (const raw of p[param] ?? []) {
      const [id, data] = entryOf(raw, `${param} entry`);
      if (taken.has(id)) throw new AiActionError(`${key.slice(0, -1)} ${id} already exists: give a new one an id that is not in the model`);
      taken.add(id);
      have.push([id, data]);
    }
  }
  const loads = list(snap, 'loads');
  const loadIds = new Set(loads.map(loadIdOf));
  let nextLoad = Math.max(0, ...[...loadIds].filter((x): x is number => x !== undefined)) + 1;
  for (const raw of p.add_loads ?? []) {
    if (!isPlainObject(raw) || typeof raw.type !== 'string' || !isPlainObject(raw.data)) throw new AiActionError('add_loads entries must be { type, data }');
    const given = asU64(raw.data.id);
    const id = given !== undefined && !loadIds.has(given) ? given : nextLoad;
    loadIds.add(id);
    nextLoad = Math.max(nextLoad, id) + 1;
    loads.push({ type: raw.type, data: { ...raw.data, id } });
  }

  const patch = (key: string, updates: unknown[] | undefined, fields: readonly string[], what: string) => {
    const have = list(snap, key);
    for (const raw of updates ?? []) {
      const [id, change] = entryOf(raw, `${what} update`);
      const k = have.findIndex((e) => idOf(e) === id);
      if (k < 0) throw new AiActionError(`${what} ${id} not found`);
      const data = { ...(at(have[k], 1) as Record<string, unknown>) };
      for (const f of fields) if (change[f] !== undefined) data[f] = change[f];
      have[k] = [id, data];
    }
  };
  patch('nodes', p.update_nodes, NODE_FIELDS, 'node');
  patch('elements', p.update_elements, ELEMENT_FIELDS, 'element');
  if (p.members_where?.length) applyMembersWhere(snap, p.members_where);
  if (p.add_members?.length) applyAddMembers(snap, p.add_members, is3DWorkspace(String(snap.analysisMode ?? '')));

  const next = isPlainObject(snap.nextId) ? { ...snap.nextId } : {};
  for (const [key, name] of Object.entries(NEXT)) {
    const ids = key === 'loads' ? list(snap, key).map(loadIdOf) : list(snap, key).map(idOf);
    const max = Math.max(0, ...ids.filter((x): x is number => x !== undefined));
    next[name] = Math.max(asU64(next[name]) ?? 0, max + 1);
  }
  snap.nextId = next;
  return snap;
}

/** How many of each kind the edit adds, changes and removes, for the line under the AI's answer. */
export function modelEditCounts(p: EditModelParams): { added: number; changed: number; removed: number } {
  const n = (v?: unknown[]) => v?.length ?? 0;
  return {
    added: n(p.add_nodes) + n(p.add_elements) + n(p.add_supports) + n(p.add_loads) + n(p.add_sections) + n(p.add_materials) + n(p.add_members),
    changed: n(p.update_nodes) + n(p.update_elements) + n(p.members_where),
    removed: n(p.remove_nodes) + n(p.remove_elements) + n(p.remove_supports) + n(p.remove_loads),
  };
}

/** The tool's input, in the same shapes create_model takes. */
export function editModelSchema(createModel: Record<string, unknown>, interpretation: Record<string, unknown>): Record<string, unknown> {
  const props = (createModel.properties ?? {}) as Record<string, { items?: unknown }>;
  const ids = { type: 'array', items: { type: 'integer' } };
  return {
    type: 'object',
    properties: {
      add_materials: props.materials,
      add_sections: props.sections,
      add_nodes: { ...props.nodes, description: 'New nodes, with ids not in the model' },
      add_elements: { ...props.elements, description: 'New members, with ids not in the model; their nodes may be new or existing' },
      add_supports: props.supports,
      add_loads: props.loads,
      update_nodes: { type: 'array', description: 'Nodes to move: id and the coordinates that change', items: { type: 'object', properties: { id: { type: 'integer' }, x: { type: 'number' }, y: { type: 'number' }, z: { type: 'number' } }, required: ['id'] } },
      update_elements: { type: 'array', description: 'Members to change: id and the fields that change', items: { type: 'object', properties: { id: { type: 'integer' }, type: { type: 'string', enum: ['frame', 'truss'] }, nodeI: { type: 'integer' }, nodeJ: { type: 'integer' }, sectionId: { type: 'integer' }, materialId: { type: 'integer' } }, required: ['id'] } },
      remove_nodes: { ...ids, description: 'Nodes to remove, with their members, supports and loads' },
      remove_elements: { ...ids, description: 'Members to remove, with their loads' },
      remove_supports: ids,
      remove_loads: { ...ids, description: 'Load ids (data.id)' },
      members_where: {
        type: 'array',
        description: 'Change or remove members chosen by what they are, without ids: the way to edit a model too large to list. Each entry picks the members its where matches (every criterion given must hold; a box criterion holds for both ends) and gives them a section, a type, or removes them',
        items: {
          type: 'object',
          properties: {
            where: {
              type: 'object',
              properties: {
                ids: { type: 'array', items: { type: 'integer' } },
                section: { type: 'string', description: 'A section name in the model, or its id' },
                orientation: { type: 'string', enum: ['vertical', 'horizontal', 'inclined'] },
                type: { type: 'string', enum: ['frame', 'truss'] },
                x: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2, description: '[min, max], m' },
                y: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
                z: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 2 },
              },
            },
            section: { type: 'string', description: 'New section: a catalogue name (added if the model lacks it), or the id of a section in the model' },
            type: { type: 'string', enum: ['frame', 'truss'] },
            remove: { type: 'boolean' },
          },
          required: ['where'],
        },
      },
      add_members: {
        type: 'array',
        description: 'New members given by their end points, without ids. An end within 5 cm of a node is that node; an end on an existing member cuts it there, so the new member is joined to it; otherwise a node is added. Use it rather than add_nodes and add_elements whenever the ends are on the structure',
        items: {
          type: 'object',
          properties: {
            from: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 3, description: '[x, y, z], m' },
            to: { type: 'array', items: { type: 'number' }, minItems: 2, maxItems: 3 },
            section: { type: 'string', description: 'A catalogue name, or the id of a section in the model' },
            type: { type: 'string', enum: ['frame', 'truss'] },
          },
          required: ['from', 'to', 'section'],
        },
      },
      interpretation,
    },
    required: ['interpretation'],
  };
}
