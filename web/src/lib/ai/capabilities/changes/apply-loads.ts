import { AiActionError } from '../limits';
import { hostMembers, hostNodes } from './apply-members';
import { COMBINATION, type Field, LOAD_CASE, LOADS, type LoadType, SHELL, SUPPORT, supportTypesOf } from './fields';
import { complete, type Context, patch, type Read, readFields } from './read-fields';
import { casesOf, combosOf, pickShells, type ShellRef, type Where } from './select';
import { append, type Data, entries, idOf, type LoadEntry, minus, nextIn, nextLoad, nextRow, nextShell, nodeMap, size } from './snap';

const PLANE_LOADS = ['nodal', 'distributed', 'pointOnElement', 'thermal'] as const satisfies readonly LoadType[];
const SPACE_LOADS = ['nodal3d', 'distributed3d', 'pointOnElement3d', 'surface3d', 'thermalQuad3d', 'prestress3d', 'displacement3d', 'thermal'] as const satisfies readonly LoadType[];
export const loadTypesOf = (space: boolean): readonly LoadType[] => (space ? SPACE_LOADS : PLANE_LOADS);
const SHELL_LOADS: readonly string[] = ['surface3d', 'thermalQuad3d'];
const NODE_LOADS: readonly string[] = ['nodal', 'nodal3d', 'displacement3d'];

const checkSupportType = (ctx: Context, type: unknown, at: string) => {
  if (type !== undefined && !supportTypesOf(ctx.space).includes(type as string)) throw new AiActionError(`${at}.type must be one of ${supportTypesOf(ctx.space).join(', ')} in this model`);
};

export function addSupports(ctx: Context, where: Where | null, data: Data, at: string): void {
  const { node, ...given } = data;
  const nodes = hostNodes(ctx, where, node, at);
  if (!nodes.length) throw new AiActionError(`${at}: where matches no node`);
  const { fields } = readFields(ctx, SUPPORT, given, at);
  checkSupportType(ctx, fields.type, at);
  const whole = complete(SUPPORT, { ...fields, nodeId: 0 }, at);
  const taken = new Set(nodes);
  ctx.snap.supports = entries(ctx.snap, 'supports').filter(([, s]) => !taken.has(idOf(s.nodeId)));
  let id = Math.max(nextIn(ctx.snap, 'supports'), Number((ctx.snap.nextId as Data | undefined)?.support ?? 1));
  for (const nodeId of nodes) append(ctx.snap, 'supports', [id, { ...structuredClone(whole), id: id++, nodeId }]);
}

export function setSupports(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, SUPPORT, data, at), picked = new Set(ids);
  checkSupportType(ctx, read.fields.type, at);
  for (const [id, row] of entries(ctx.snap, 'supports')) {
    if (!picked.has(id)) continue;
    if (read.fields.type !== undefined && read.fields.type !== row.type) for (const k of Object.keys(row)) if (k !== 'id' && k !== 'nodeId') delete row[k];
    patch(row, structuredClone(read));
  }
}

function lengths(ctx: Context): Map<number, number> {
  const nodes = nodeMap(ctx.snap);
  return new Map(entries(ctx.snap, 'elements').map(([id, e]) => [id, size(minus(nodes.get(idOf(e.nodeJ)) ?? [0, 0, 0], nodes.get(idOf(e.nodeI)) ?? [0, 0, 0]))]));
}
const POSITIONS = ['a', 'b'] as const;
function checkOnMember(data: Data, L: number | undefined, at: string): void {
  if (L === undefined) return;
  for (const k of POSITIONS) if (data[k] !== undefined && (Number(data[k]) < -1e-6 || Number(data[k]) > L + 1e-6)) throw new AiActionError(`${at}.${k} = ${data[k]} m is off member ${data.elementId}, ${L.toFixed(3)} m long`);
  if (data.a !== undefined && data.b !== undefined && Number(data.a) >= Number(data.b)) throw new AiActionError(`${at}: a must be before b`);
}

/** A load with the same value all along its member. */
const evenAlong = (type: LoadType, load: Data) => type === 'thermal'
  || (type.startsWith('distributed') && load.a === undefined && load.b === undefined && ['q', 'qX', 'qY', 'qZ'].every((k) => (load[`${k}I`] ?? 0) === (load[`${k}J`] ?? 0)));

export function addLoads(ctx: Context, where: Where | null, data: Data, at: string): void {
  const { type, node, member, shell, ...given } = data;
  const types = loadTypesOf(ctx.space);
  if (!types.includes(type as LoadType)) throw new AiActionError(`${at}.type must be one of ${types.join(', ')} in this model`);
  const kind = type as LoadType, table: Record<string, Field> = LOADS[kind];
  const { fields } = readFields(ctx, table, given, at);
  const host = NODE_LOADS.includes(kind) ? 'nodeId' : SHELL_LOADS.includes(kind) ? 'quadId' : 'elementId';
  const whole = complete(table, { ...fields, caseId: fields.caseId ?? ctx.refs.firstCase() }, at);
  const on = host === 'nodeId' ? hostNodes(ctx, where, node, at).map((id) => ({ nodeId: id }))
    : host === 'elementId' ? hostMembers(ctx, where, member, at, evenAlong(kind, whole)).map((id) => ({ elementId: id }))
      : pickShells(ctx.snap, shell !== undefined ? { ids: [idOf(shell)] } : where ?? {}).map((s) => ({ quadId: s.id, ...(s.key === 'plates' ? { on: 'plate' } : {}) }));
  if (!on.length) throw new AiActionError(`${at}: where matches no ${host === 'nodeId' ? 'node' : host === 'elementId' ? 'member' : 'shell'} to load`);
  const long = host === 'elementId' ? lengths(ctx) : null;
  let id = nextLoad(ctx.snap);
  for (const h of on) {
    const row = { ...structuredClone(whole), ...h } as Data;
    checkOnMember(row, long?.get(idOf(row.elementId)), at);
    append(ctx.snap, 'loads', { type: kind, data: { ...row, id: id++ } });
  }
}

export function setLoads(ctx: Context, picked: readonly LoadEntry[], data: Data, at: string): void {
  const long = lengths(ctx), read = new Map<string, Read>();
  for (const load of picked) {
    const table: Record<string, Field> = LOADS[load.type as LoadType];
    if (!read.has(load.type)) read.set(load.type, readFields(ctx, table, data, at));
    patch(load.data, structuredClone(read.get(load.type)!));
    // A load the generator wrote is rewritten by it; one changed here is the person's from now on.
    delete load.data.generatedBy;
    checkOnMember(load.data, long.get(idOf(load.data.elementId)), at);
  }
}

type Rows = 'loadCases' | 'combinations';
const TABLE: Readonly<Record<Rows, Record<string, Field>>> = { loadCases: LOAD_CASE, combinations: COMBINATION };
const rowsOf = (ctx: Context, key: Rows) => (key === 'loadCases' ? casesOf : combosOf)(ctx.snap);

function readRow(ctx: Context, key: Rows, data: Data, at: string): Read {
  const read = readFields(ctx, TABLE[key], data, at);
  for (const k of ['factors', 'includes']) if (read.fields[k] !== undefined) read.fields[k] = ctx.refs.factors(read.fields[k]);
  return read;
}
function refuseTwin(ctx: Context, key: Rows, name: unknown, self: number | undefined, at: string): void {
  const twin = rowsOf(ctx, key).find(([id, r]) => id !== self && r.name === name);
  if (twin) throw new AiActionError(`${at}: ${JSON.stringify(name)} is already ${key === 'loadCases' ? 'load case' : 'combination'} ${twin[0]}`);
}

export function addRow(ctx: Context, key: Rows, data: Data, at: string): void {
  const { fields } = readRow(ctx, key, data, at);
  const whole = complete(TABLE[key], fields, at);
  refuseTwin(ctx, key, whole.name, undefined, at);
  const id = nextRow(ctx.snap, key, rowsOf(ctx, key).map(([i]) => i));
  ctx.snap[key] = [...((ctx.snap[key] as unknown[]) ?? []), { ...whole, id }];
}
export function setRows(ctx: Context, key: Rows, ids: readonly number[], data: Data, at: string): void {
  const read = readRow(ctx, key, data, at);
  if (read.fields.name !== undefined) {
    if (ids.length > 1) throw new AiActionError(`${at}.name would be shared by ${ids.length}; rename one at a time`);
    refuseTwin(ctx, key, read.fields.name, ids[0], at);
  }
  for (const [id, row] of rowsOf(ctx, key)) if (ids.includes(id)) patch(row, structuredClone(read));
}
export function removeRows(ctx: Context, key: Rows, ids: readonly number[], at: string): void {
  if (key === 'loadCases' && ids.length >= casesOf(ctx.snap).length) throw new AiActionError(`${at}: a model keeps at least one load case`);
  ctx.snap[key] = rowsOf(ctx, key).filter(([id]) => !ids.includes(id)).map(([, r]) => r);
}

export function addShell(ctx: Context, data: Data, at: string): void {
  if (!ctx.space) throw new AiActionError(`${at}: plates and walls are for 3D models; this one is plane`);
  const { fields } = readFields(ctx, SHELL, data, at);
  const nodes = fields.nodes as number[] | undefined;
  if (!nodes || (nodes.length !== 3 && nodes.length !== 4) || new Set(nodes).size !== nodes.length) throw new AiActionError(`${at}.nodes must be 3 or 4 different nodes, in order around the shell`);
  const whole = complete(SHELL, { ...fields, materialId: fields.materialId ?? ctx.refs.concrete() }, at);
  const id = nextShell(ctx.snap);
  append(ctx.snap, nodes.length === 3 ? 'plates' : 'quads', [id, { ...whole, id }]);
}
export function setShells(ctx: Context, picked: readonly ShellRef[], data: Data, at: string): void {
  const read = readFields(ctx, SHELL, data, at);
  if (read.fields.nodes !== undefined) throw new AiActionError(`${at}: a shell keeps its nodes; remove it and add another`);
  for (const { key, id } of picked) patch(entries(ctx.snap, key).find(([i]) => i === id)![1], structuredClone(read));
}

