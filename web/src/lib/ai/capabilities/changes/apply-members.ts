import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import { columnParts } from './columns';
import { MEMBER, NODE } from './fields';
import { type Context, nodeRef, patch, type Read, readFields } from './read-fields';
import { isConcreteShape } from './refs';
import { replaceMembers, type Replaced } from './replace';
import { replaceTruss } from './replace-truss';
import { roofParts } from './roofs';
import { memberRuns } from './runs';
import { joinOver } from './split';
import { pickMembers, pickNodes, type Where } from './select';
import { append, type Data, entries, idOf, nextIn, nodeMap } from './snap';
import { readTaper, stepMembers, type Tapered, taperMembers } from './taper';

/** What only a steel member declares, meaningless once it is of another material. */
const STEEL_ONLY = ['tensionConnection', 'angleCompression', 'steelLoadHeight', 'steelSlenderness', 'coldFormed', 'composite'] as const;
const LISTED = 24;

export const listed = (ids: readonly number[]): string => (ids.length > LISTED ? `${ids.slice(0, LISTED).join(', ')}, … (${ids.length})` : ids.join(', '));

const rowsById = (ctx: Context, key: string) => new Map(entries(ctx.snap, key));

function settle(ctx: Context, row: Data): void {
  if (!ctx.refs.isSteelMaterial(idOf(row.materialId))) for (const k of STEEL_ONLY) delete row[k];
}

const VARYING = ['taper', 'stepped'] as const;

/** How the section changes along the members, taken out of what a change writes: from I to J for one member, along the whole beam or column for several. */
function varying(ctx: Context, read: Read, at: string): ((ids: readonly number[]) => number[]) | null {
  const { taper, stepped } = read.rest, far = read.fields.variableSection as number | undefined;
  delete read.fields.variableSection;
  const given = [taper !== undefined && 'taper', stepped !== undefined && 'stepped', far !== undefined && 'section_j'].filter(Boolean);
  if (given.length > 1) throw new AiActionError(`${at} takes one of ${given.join(', ')}`);
  if (!given.length) return null;
  const material = read.fields.materialId as number | undefined;
  const note = (done: Tapered) => { ctx.tapered.runs += done.runs; ctx.tapered.plates ||= done.plates; return done.members; };
  if (stepped !== undefined) return (ids) => note(stepMembers(ctx, ids, stepped, `${at}.stepped`, material));
  if (taper !== undefined) { const t = readTaper(taper, `${at}.taper`); return (ids) => note(taperMembers(ctx, ids, t, `${at}.taper`, material)); }
  return (ids) => {
    const one = ids.length === 1 ? rowsById(ctx, 'elements').get(ids[0]!)! : undefined;
    return note(taperMembers(ctx, ids, { stations: [{ at: 0, section: {} }, { at: 1, section: { section: far! } }], ...(one ? { from: nodeMap(ctx.snap).get(idOf(one.nodeI))! } : {}) }, `${at}.section_j`, material));
  };
}

export function addNode(ctx: Context, data: Data, at: string): void {
  const { fields } = readFields(ctx, NODE, data, at);
  if (fields.x === undefined || fields.y === undefined || (ctx.space && fields.z === undefined)) throw new AiActionError(`${at} needs x, y${ctx.space ? ' and z' : ''} in metres`);
  const id = nodeRef(ctx, [fields.x, fields.y, fields.z ?? 0], at);
  if (fields.name !== undefined) rowsById(ctx, 'nodes').get(id)!.name = fields.name;
}

export function setNodes(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, NODE, data, at, ['move', 'stretch']);
  const { move } = read.rest, stretch = read.rest.stretch === undefined ? null : stretching(ctx, read.rest.stretch, `${at}.stretch`);
  if (move !== undefined && !(Array.isArray(move) && move.length >= 2 && move.length <= 3 && move.every((v) => typeof v === 'number' && Number.isFinite(v)))) throw new AiActionError(`${at}.move must be [dx, dy${ctx.space ? ', dz' : ''}] in metres`);
  if (ids.length > 1 && read.fields.x !== undefined && read.fields.y !== undefined && (!ctx.space || read.fields.z !== undefined)) throw new AiActionError(`${at} would put ${ids.length} nodes on one point; give one node, only the coordinate they share, or move`);
  const rows = rowsById(ctx, 'nodes');
  for (const id of ids) {
    const row = rows.get(id)!;
    patch(row, read);
    if (move) for (const [k, axis] of (['x', 'y', 'z'] as const).entries()) if (move[k]) row[axis] = Number(row[axis] ?? 0) + Number(move[k]);
    if (stretch) row[stretch.axis] = stretch.at(Number(row[stretch.axis] ?? 0));
  }
}

/** A length of the model made longer or shorter: what is inside it keeps its proportions, and what is beyond moves with its end. */
function stretching(ctx: Context, given: unknown, at: string): { axis: 'x' | 'y' | 'z'; at(v: number): number } {
  const o = asData(given, at), axes = ctx.space ? ['x', 'y', 'z'] : ['x', 'y'];
  const pair = (v: unknown): v is [number, number] => Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === 'number' && Number.isFinite(n)) && v[1] > v[0];
  if (!axes.includes(o.axis as string) || !pair(o.from) || !pair(o.to)) throw new AiActionError(`${at} must be {axis: ${axes.map((a) => `"${a}"`).join(' | ')}, from: [a, b], to: [c, d]} in metres, with a < b and c < d`);
  const [a, b] = o.from, [c, d] = o.to;
  return { axis: o.axis as 'x', at: (v) => (v <= a ? v + c - a : v >= b ? v + d - b : c + ((v - a) * (d - c)) / (b - a)) };
}

export function addMember(ctx: Context, data: Data, at: string): void {
  const { from, to, ...given } = data;
  const ends = { node_i: given.node_i ?? from, node_j: given.node_j ?? to };
  if (ends.node_i === undefined || ends.node_j === undefined) throw new AiActionError(`${at} needs from and to: two points in metres, or two node ids`);
  if (given.section === undefined) throw new AiActionError(`${at} needs a section`);
  const read = readFields(ctx, MEMBER, { ...given, ...ends }, at, VARYING), { fields } = read, vary = varying(ctx, read, at);
  if (fields.nodeI === fields.nodeJ) throw new AiActionError(`${at} starts and ends at the same node`);
  const twin = entries(ctx.snap, 'elements').find(([, e]) => (e.nodeI === fields.nodeI && e.nodeJ === fields.nodeJ) || (e.nodeI === fields.nodeJ && e.nodeJ === fields.nodeI));
  if (twin) throw new AiActionError(`${at}: member ${twin[0]} already joins nodes ${fields.nodeI} and ${fields.nodeJ}; change it with do: "set"`);
  const id = nextIn(ctx.snap, 'elements');
  const materialId = fields.materialId ?? ctx.refs.materialFor(idOf(fields.sectionId), undefined);
  append(ctx.snap, 'elements', [id, { id, type: 'frame', ...fields, materialId }]);
  const pieces = fields.type === 'truss' || fields.behaviour !== undefined ? [id] : joinOver(ctx.snap, id);
  const made = vary ? vary(pieces) : pieces;
  if (made.length > 1) ctx.cuts.set(id, made);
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
  const read = readFields(ctx, MEMBER, data, at, VARYING), vary = varying(ctx, read, at);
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
    if (read.fields.sectionId !== undefined && !vary) delete row.variableSection;
  }
  if (!vary) return;
  const made = vary(ids), now = rowsById(ctx, 'elements');
  wholeColumns(ctx, ids, rowsById(ctx, 'sections').get(idOf(now.get(ids[0]!)!.sectionId))!, at);
  for (const id of made) settle(ctx, now.get(id)!);
}

export function removeMembers(ctx: Context, ids: readonly number[]): void {
  const gone = new Set(ids);
  ctx.snap.elements = entries(ctx.snap, 'elements').filter(([id]) => !gone.has(id));
}

/** The section a replacement starts from: the one given, or the first of those that change along it. */
function firstSection(ctx: Context, read: Read, at: string): number {
  if (read.fields.sectionId !== undefined) return idOf(read.fields.sectionId);
  const { taper, stepped } = read.rest, one = Array.isArray(stepped) ? stepped[0] : (taper as { stations?: Data[] } | undefined)?.stations?.[0];
  const { at: _at, section, ...def } = isPlainObject(one) && taper !== undefined ? (one as Data) : { at: 0, section: one };
  if (section === undefined && !['profile', 'shape', 'parts'].some((k) => k in def)) throw new AiActionError(`${at} needs the section of the member that takes their place${taper !== undefined ? ': give section too, the profile or plates whose dimensions the stations change' : ''}`);
  return ctx.refs.section(section ?? def);
}

export function replaceMembersBy(ctx: Context, ids: readonly number[], data: Data, at: string): Replaced & { ties: number } {
  const read = readFields(ctx, MEMBER, data, at, VARYING), sectionId = firstSection(ctx, read, at), vary = varying(ctx, read, at);
  const { sectionId: _s, materialId, ...others } = read.fields;
  if (others.nodeI !== undefined || others.nodeJ !== undefined) throw new AiActionError(`${at}: the member goes where the ones it replaces were; it takes no end nodes`);
  const picked = new Set(ids), was = rowsById(ctx, 'elements');
  const beam = (of: number) => ({ sectionId, materialId: idOf(materialId ?? ctx.refs.materialFor(sectionId, idOf(was.get(of)!.materialId))) });
  const done = { made: [] as number[], lostLoads: 0, fixedBases: 0, movedNodes: 0, ties: 0 };
  for (const truss of roofParts(ctx.snap, ctx.space).trusses) {
    if (!truss.every((id) => picked.has(id))) continue;
    for (const id of truss) picked.delete(id);
    done.made.push(...replaceTruss(ctx.snap, truss, beam(truss[0]!), ctx, done));
  }
  const alive = rowsById(ctx, 'elements'), rest = [...picked].filter((id) => alive.has(id));
  if (rest.length) {
    const one = replaceMembers(ctx.snap, rest, beam(rest[0]!), ctx);
    done.made.push(...one.made);
    for (const k of ['lostLoads', 'fixedBases', 'movedNodes'] as const) done[k] += one[k];
  }
  const rows = rowsById(ctx, 'elements');
  for (const id of done.made) Object.assign(rows.get(id)!, others);
  if (vary) done.made = vary(done.made);
  if (done.ties || roofed(done.made, was)) holdFlanges(ctx, done.made);
  return done;
}
const roofed = (made: readonly number[], was: ReadonlyMap<number, Data>) => made.some((id) => was.has(id));

/** A roof beam in pieces: the purlins hold the flange they land on, and nothing holds the other, nor the beam in its own plane, between its ends. */
function holdFlanges(ctx: Context, ids: readonly number[]): void {
  const rows = rowsById(ctx, 'elements');
  for (const run of memberRuns(ctx.snap, ids, ctx.space)) {
    if (run.members.length < 2) continue;
    for (const m of run.members) { const row = rows.get(m.id)!; if (ctx.refs.isSteelMaterial(idOf(row.materialId)) && row.bracing === undefined) row.bracing = { bottom: [], Lx: run.length }; }
  }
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
/** The members a load goes on; `even` for one that is the same on each piece of a member as on the whole of it. */
export function hostMembers(ctx: Context, where: Where | null, named: unknown, at: string, even: boolean): number[] {
  const whole = (ids: readonly number[]) => ids.flatMap((id) => ctx.cuts.get(id) ?? [id]);
  const cut = (named !== undefined ? [idOf(named)] : where?.ids ?? []).find((id) => ctx.cuts.has(id));
  if (cut !== undefined && !even) throw new AiActionError(`${at}: member ${cut}, added in this edit, was cut at the nodes it passes over and where its section changes, into ${listed(ctx.cuts.get(cut)!)}; pick its pieces by where they are (x, y, z)`);
  if (named !== undefined) {
    if (!ctx.refs.exists('elements', named)) throw new AiActionError(`${at}.member: member ${JSON.stringify(named)} is not in the model`);
    return whole([idOf(named)]);
  }
  if (!where) throw new AiActionError(`${at} needs where, or data.member`);
  return pickMembers(ctx.snap, where.ids ? { ...where, ids: whole(where.ids) } : where, ctx.space);
}
export const asData = (v: unknown, at: string): Data => {
  if (!isPlainObject(v)) throw new AiActionError(`${at} must be an object`);
  return v;
};
