import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import { columnParts } from './columns';
import { MEMBER, NODE } from './fields';
import { type Context, nodeRef, patch, readFields } from './read-fields';
import { isConcreteShape } from './refs';
import { replaceMembers, type Replaced } from './replace';
import { pickMembers, pickNodes, type Where } from './select';
import { append, type Data, entries, idOf, nextIn } from './snap';

/** What only a steel member declares, meaningless once it is of another material. */
const STEEL_ONLY = ['tensionConnection', 'angleCompression', 'steelLoadHeight', 'steelSlenderness', 'coldFormed', 'composite'] as const;
const LISTED = 24;

export const listed = (ids: readonly number[]): string => (ids.length > LISTED ? `${ids.slice(0, LISTED).join(', ')}, … (${ids.length})` : ids.join(', '));

const rowsById = (ctx: Context, key: string) => new Map(entries(ctx.snap, key));

function settle(ctx: Context, row: Data): void {
  if (!ctx.refs.isSteelMaterial(idOf(row.materialId))) for (const k of STEEL_ONLY) delete row[k];
}

const farSection = (fields: Data): void => {
  if (typeof fields.variableSection === 'number') fields.variableSection = { sectionJ: fields.variableSection };
};

export function addNode(ctx: Context, data: Data, at: string): void {
  const { fields } = readFields(ctx, NODE, data, at);
  if (fields.x === undefined || fields.y === undefined || (ctx.space && fields.z === undefined)) throw new AiActionError(`${at} needs x, y${ctx.space ? ' and z' : ''} in metres`);
  const id = nodeRef(ctx, [fields.x, fields.y, fields.z ?? 0], at);
  if (fields.name !== undefined) rowsById(ctx, 'nodes').get(id)!.name = fields.name;
}

export function setNodes(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, NODE, data, at, ['move']);
  const { move } = read.rest;
  if (move !== undefined && !(Array.isArray(move) && move.length >= 2 && move.length <= 3 && move.every((v) => typeof v === 'number' && Number.isFinite(v)))) throw new AiActionError(`${at}.move must be [dx, dy${ctx.space ? ', dz' : ''}] in metres`);
  if (ids.length > 1 && read.fields.x !== undefined && read.fields.y !== undefined && (!ctx.space || read.fields.z !== undefined)) throw new AiActionError(`${at} would put ${ids.length} nodes on one point; give one node, only the coordinate they share, or move`);
  const rows = rowsById(ctx, 'nodes');
  for (const id of ids) {
    const row = rows.get(id)!;
    patch(row, read);
    if (move) for (const [k, axis] of (['x', 'y', 'z'] as const).entries()) if (move[k]) row[axis] = Number(row[axis] ?? 0) + Number(move[k]);
  }
}

export function addMember(ctx: Context, data: Data, at: string): void {
  const { from, to, ...given } = data;
  const ends = { node_i: given.node_i ?? from, node_j: given.node_j ?? to };
  if (ends.node_i === undefined || ends.node_j === undefined) throw new AiActionError(`${at} needs from and to: two points in metres, or two node ids`);
  if (given.section === undefined) throw new AiActionError(`${at} needs a section`);
  const { fields } = readFields(ctx, MEMBER, { ...given, ...ends }, at);
  farSection(fields);
  if (fields.nodeI === fields.nodeJ) throw new AiActionError(`${at} starts and ends at the same node`);
  const twin = entries(ctx.snap, 'elements').find(([, e]) => (e.nodeI === fields.nodeI && e.nodeJ === fields.nodeJ) || (e.nodeI === fields.nodeJ && e.nodeJ === fields.nodeI));
  if (twin) throw new AiActionError(`${at}: member ${twin[0]} already joins nodes ${fields.nodeI} and ${fields.nodeJ}; change it with do: "set"`);
  const id = nextIn(ctx.snap, 'elements');
  const materialId = fields.materialId ?? ctx.refs.materialFor(idOf(fields.sectionId), undefined);
  append(ctx.snap, 'elements', [id, { id, type: 'frame', ...fields, materialId }]);
}

/** One section for the pieces of a latticed column is not what is meant by changing the column. */
function wholeColumns(ctx: Context, ids: readonly number[], section: Data, at: string): void {
  const { chords, lacing } = columnParts(ctx.snap, ctx.space);
  const onChords = ids.some((id) => chords.has(id)), onLacing = ids.some((id) => lacing.has(id));
  if (onChords && onLacing) throw new AiActionError(`${at}: this would give one section to the chords and the lacing of latticed columns; ${ONE_BAR}, or change the chords (where: {part: "column", orientation: "vertical"}) and the lacing apart`);
  if (isConcreteShape(section) && (onChords || onLacing)) throw new AiActionError(`${at}: these are pieces of latticed columns, and a concrete column takes the place of the whole of each; ${ONE_BAR}`);
}
const ONE_BAR = 'to put a single member in the place of each use {"do": "replace", "what": "member", "where": {"part": "column"}, "data": {"section": …}}';

export function setMembers(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, MEMBER, data, at);
  farSection(read.fields);
  if (ids.length > 1 && (read.fields.nodeI !== undefined || read.fields.nodeJ !== undefined)) throw new AiActionError(`${at}: the end nodes are changed one member at a time`);
  const section = read.fields.sectionId === undefined ? undefined : entries(ctx.snap, 'sections').find(([id]) => id === read.fields.sectionId)?.[1];
  if (section) wholeColumns(ctx, ids, section, at);
  const rows = rowsById(ctx, 'elements');
  for (const id of ids) {
    const row = rows.get(id)!, was = row.materialId;
    patch(row, read);
    if (read.fields.sectionId !== undefined && read.fields.materialId === undefined) row.materialId = ctx.refs.materialFor(idOf(row.sectionId), idOf(was));
    if (row.materialId !== was) settle(ctx, row);
    if (read.fields.sectionId !== undefined && isConcreteShape(section)) row.type = 'frame';
  }
}

export function removeMembers(ctx: Context, ids: readonly number[]): void {
  const gone = new Set(ids);
  ctx.snap.elements = entries(ctx.snap, 'elements').filter(([id]) => !gone.has(id));
}

export function replaceMembersBy(ctx: Context, ids: readonly number[], data: Data, at: string): Replaced {
  const read = readFields(ctx, MEMBER, data, at);
  const sectionId = read.fields.sectionId;
  if (sectionId === undefined) throw new AiActionError(`${at} needs the section of the member that takes their place`);
  const { sectionId: _s, materialId, ...others } = read.fields;
  if (others.nodeI !== undefined || others.nodeJ !== undefined) throw new AiActionError(`${at}: the member goes where the ones it replaces were; it takes no end nodes`);
  const first = entries(ctx.snap, 'elements').find(([id]) => id === ids[0])![1];
  const done = replaceMembers(ctx.snap, ids, { sectionId: idOf(sectionId), materialId: idOf(materialId ?? ctx.refs.materialFor(idOf(sectionId), idOf(first.materialId))) }, ctx);
  farSection(others);
  const rows = rowsById(ctx, 'elements');
  for (const id of done.made) Object.assign(rows.get(id)!, others);
  return done;
}

export const removeNodes = (ctx: Context, ids: readonly number[]): void => {
  const gone = new Set(ids);
  ctx.snap.nodes = entries(ctx.snap, 'nodes').filter(([id]) => !gone.has(id));
};

/** What a change acts on: the ones where picks, or the one its data names. */
export function hostNodes(ctx: Context, where: Where | null, named: unknown, at: string): number[] {
  if (named !== undefined) return [nodeRef(ctx, named, `${at}.node`)];
  if (!where) throw new AiActionError(`${at} needs where, or data.node`);
  return pickNodes(ctx.snap, where);
}
export function hostMembers(ctx: Context, where: Where | null, named: unknown, at: string): number[] {
  if (named !== undefined) {
    if (!ctx.refs.exists('elements', named)) throw new AiActionError(`${at}.member: member ${JSON.stringify(named)} is not in the model`);
    return [idOf(named)];
  }
  if (!where) throw new AiActionError(`${at} needs where, or data.member`);
  return pickMembers(ctx.snap, where, ctx.space);
}
export const asData = (v: unknown, at: string): Data => {
  if (!isPlainObject(v)) throw new AiActionError(`${at} must be an object`);
  return v;
};
