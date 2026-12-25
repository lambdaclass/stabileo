import { axesFromBays, defaultLevelName, gridIssues, newLevelId, type StructuralGrid } from '../../../model/grid';
import { defaultDesignData, type ProjectDesignData } from '../../../model/design-data';
import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';
import { listed } from './apply-members';
import { type Field, GROUP, LINKS, MATERIAL, PROJECT, SPRING_LINK } from './fields';
import { type Context, patch, readFields } from './read-fields';
import { materialsInUse, pickMembers, pickNodes, pickShells, sectionsInUse, type Where } from './select';
import { append, type Data, entries, idOf, nextIn, nodeMap } from './snap';

const settable = new Set(Object.values(MATERIAL as Record<string, Field>).flatMap((f) => ('own' in f || !('as' in f) ? [] : [f.as!])).concat('shotcrete'));

export function addSection(ctx: Context, data: unknown): void { ctx.refs.addSection(data); }

/** A section changed in place: its name or turn alone, or all of it defined again, for every member that has it. */
export function setSections(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  if (data.name !== undefined && ids.length > 1) throw new AiActionError(`${at}.name would be shared by ${ids.length} sections; rename one at a time`);
  const { name, rotation_deg, ...definition } = data;
  if (rotation_deg !== undefined && !Number.isFinite(rotation_deg)) throw new AiActionError(`${at}.rotation_deg must be a number`);
  const redefined = Object.keys(definition).length > 0 ? ctx.refs.defineSection(data) : null;
  ctx.snap.sections = entries(ctx.snap, 'sections').map(([id, row]) => {
    if (!ids.includes(id)) return [id, row];
    const next: Data = redefined ? { ...structuredClone(redefined), id } : { ...row };
    if (redefined && rotation_deg === undefined && row.rotation !== undefined) next.rotation = row.rotation;
    if (typeof name === 'string' && name.trim()) next.name = name.trim();
    if (rotation_deg !== undefined) next.rotation = rotation_deg;
    return [id, next];
  });
}

export function addMaterial(ctx: Context, data: unknown): void {
  if (!isPlainObject(data)) { ctx.refs.addMaterial(data); return; }
  const own = Object.fromEntries(Object.entries(data).filter(([k]) => settable.has(k)));
  const id = ctx.refs.addMaterial(Object.fromEntries(Object.entries(data).filter(([k]) => !settable.has(k))));
  if (Object.keys(own).length) patch(entries(ctx.snap, 'materials').find(([i]) => i === id)![1], readFields(ctx, MATERIAL, own, 'data'));
}

const NUMBERS = ['e', 'nu', 'rho', 'fy', 'fu', 'fc', 'alpha'] as const;
export function setMaterials(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  if (data.name !== undefined && ids.length > 1) throw new AiActionError(`${at}.name would be shared by ${ids.length} materials; rename one at a time`);
  const own = Object.fromEntries(Object.entries(data).filter(([k]) => settable.has(k)));
  const given = Object.fromEntries(Object.entries(data).filter(([k]) => !settable.has(k)));
  const read = readFields(ctx, MATERIAL, own, at);
  const onlyNumbers = given.grade === undefined && given.family === undefined;
  ctx.snap.materials = entries(ctx.snap, 'materials').map(([id, row]) => {
    if (!ids.includes(id)) return [id, row];
    let next: Data = row;
    if (Object.keys(given).some((k) => k !== 'name')) {
      const base = onlyNumbers ? { name: row.name, ...Object.fromEntries(NUMBERS.flatMap((k) => (typeof row[k] === 'number' ? [[k, row[k]]] : []))) } : {};
      next = { ...ctx.refs.defineMaterial({ ...base, ...given }), id };
    } else if (typeof given.name === 'string' && given.name.trim()) next = { ...row, name: given.name.trim() };
    next = { ...next };
    patch(next, read);
    return [id, next];
  });
}

/** Sections and materials something is made of stay: taking them away would leave it without one. */
export function removeUnused(ctx: Context, key: 'sections' | 'materials', ids: readonly number[], at: string): void {
  const used = (key === 'sections' ? sectionsInUse : materialsInUse)(ctx.snap), busy = ids.filter((id) => used.has(id));
  if (busy.length) throw new AiActionError(`${at}: ${key} ${listed(busy)} are in use; give what uses them another one first, in an earlier change`);
  ctx.snap[key] = entries(ctx.snap, key).filter(([id]) => !ids.includes(id));
}

const groupMembers = (ctx: Context, where: Where): Data => {
  const elements = pickMembers(ctx.snap, where, ctx.space);
  const shells = where.section !== undefined || where.part !== undefined ? [] : pickShells(ctx.snap, where);
  const nodes = where.nodes ? pickNodes(ctx.snap, { ids: where.nodes }) : [];
  const of = (key: string) => shells.filter((s) => s.key === key).map((s) => s.id);
  return Object.fromEntries(Object.entries({ nodes, elements, quads: of('quads'), plates: of('plates') }).filter(([, v]) => v.length));
};
export function addGroup(ctx: Context, where: Where | null, data: Data, at: string): void {
  if (!where) throw new AiActionError(`${at} needs where: what the group holds`);
  const { fields } = readFields(ctx, GROUP, data, at);
  if (!fields.name) throw new AiActionError(`${at} needs name`);
  const members = groupMembers(ctx, where), id = nextIn(ctx.snap, 'groups');
  if (!Object.keys(members).length) throw new AiActionError(`${at}: where matches nothing to group`);
  append(ctx.snap, 'groups', [id, { id, kind: 'selection', ...fields, origin: 'user', members }]);
}
export function setGroups(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, GROUP, data, at);
  for (const [id, row] of entries(ctx.snap, 'groups')) if (ids.includes(id)) patch(row, read);
}

const nodesOf = (link: Data): number[] => [link.masterNode, link.slaveNode, link.nodeI, link.nodeJ, ...((link.slaveNodes as unknown[]) ?? []), ...((link.terms as Data[]) ?? []).map((t) => t.nodeId)].filter((n) => n !== undefined).map(idOf);
function checkNodes(ctx: Context, link: Data, at: string): void {
  const have = nodeMap(ctx.snap), named = nodesOf(link), missing = named.filter((n) => !have.has(n));
  if (missing.length) throw new AiActionError(`${at}: nodes ${listed(missing)} are not in the model`);
  if (new Set(named).size !== named.length && link.type !== 'linearMPC') throw new AiActionError(`${at} joins a node to itself`);
}
export function addLink(ctx: Context, data: Data, at: string): void {
  const kind = LINKS[data.type as keyof typeof LINKS];
  if (!kind || !Object.hasOwn(LINKS, String(data.type))) throw new AiActionError(`${at}.type must be one of ${Object.keys(LINKS).join(', ')}`);
  const link = kind.read(data, at);
  checkNodes(ctx, link, at);
  if (link.type === 'rigidLink' && link.dofs === undefined) link.dofs = [0, 1, 2, 3, 4, 5];
  ctx.snap.constraints = [...((ctx.snap.constraints as Data[] | undefined) ?? []), link];
}
export function addSpringLink(ctx: Context, data: Data, at: string): void {
  const link = SPRING_LINK.read(data, at);
  checkNodes(ctx, link, at);
  const id = nextIn(ctx.snap, 'connectors');
  append(ctx.snap, 'connectors', [id, { ...link, id }]);
}
const linkHeld = (w: Where, link: Data): boolean => (!w.type || link.type === w.type) && (!w.nodes || nodesOf(link).some((n) => w.nodes!.includes(n)));
export function pickLinks(ctx: Context, w: Where): Data[] {
  return ((ctx.snap.constraints as Data[] | undefined) ?? []).filter((k, i) => linkHeld(w, k) && (!w.ids || w.ids.includes(i + 1)));
}
export function removeLinks(ctx: Context, gone: readonly Data[]): void {
  ctx.snap.constraints = ((ctx.snap.constraints as Data[] | undefined) ?? []).filter((k) => !gone.includes(k));
}
export function pickSpringLinks(ctx: Context, w: Where): number[] {
  return entries(ctx.snap, 'connectors').filter(([id, k]) => linkHeld(w, k) && (!w.ids || w.ids.includes(id))).map(([id]) => id);
}
export function setSpringLinks(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  for (const row of entries(ctx.snap, 'connectors')) if (ids.includes(row[0])) { const { id: _id, ...now } = row[1]; row[1] = { ...SPRING_LINK.read({ ...now, ...data }, at), id: row[0] }; checkNodes(ctx, row[1], at); }
}

function gridOf(raw: Data, at: string): StructuralGrid {
  const { x, y, levels } = raw as { x?: number[]; y?: number[]; levels?: Array<{ name?: string; z: number }> };
  const steps = (v: number[] | undefined) => (v ?? []).slice(1).map((p, k) => p - v![k]!);
  if ([...steps(x), ...steps(y)].some((s) => s <= 0)) throw new AiActionError(`${at}: the axes are given by their coordinates, in increasing order`);
  const grid: StructuralGrid = {
    axes: [...(x ? axesFromBays(steps(x), 'x', x[0]!, 'letters', 'A') : []), ...(y ? axesFromBays(steps(y), 'y', y[0]!, 'numbers', '1') : [])],
    levels: (levels ?? []).map((l, k) => ({ id: newLevelId(), name: l.name ?? defaultLevelName(k), z: l.z })),
  };
  const wrong = gridIssues(grid);
  if (wrong.length) throw new AiActionError(`${at}: ${wrong.join('; ')}`);
  return grid;
}

export function setProject(ctx: Context, data: Data, at: string): void {
  const { fields, cleared } = readFields(ctx, PROJECT, data, at);
  for (const k of cleared) delete ctx.snap[k];
  const { deflectionLimits, massSource, analysis, grid, projectInfo, designData, notes, resultScopes, ...plain } = fields;
  Object.assign(ctx.snap, plain);
  if (deflectionLimits) ctx.snap.deflectionLimits = { rules: (deflectionLimits as Data[]).map((r, k) => ({ ...r, id: k + 1 })) };
  if (massSource) ctx.snap.massSource = { kind: 'custom', factors: ctx.refs.factors(massSource) };
  if (projectInfo) ctx.snap.projectInfo = { ...(ctx.snap.projectInfo as Data | undefined), ...(projectInfo as Data) };
  if (designData) {
    const was = { ...defaultDesignData(), ...(ctx.snap.designData as Partial<ProjectDesignData> | undefined) }, { covers, ...rest } = designData as Data;
    ctx.snap.designData = { ...was, ...rest, covers: { ...was.covers, ...(covers as Data | undefined) } };
  }
  if (notes) ctx.snap.notes = (notes as Array<{ at: number[]; text: string }>).map((n, k) => ({ id: k + 1, at: { x: n.at[0], y: n.at[1], z: n.at[2] }, text: n.text }));
  if (resultScopes) {
    const envelopes = (resultScopes as Array<{ name: string; combinations: unknown[] }>).map((e, k) => ({ id: k + 1, name: e.name, purpose: 'other', comboIds: e.combinations.map((c) => ctx.refs.combination(c)) }));
    ctx.snap.resultScopes = { ...(ctx.snap.resultScopes as Data | undefined), envelopes };
  }
  if (grid) ctx.snap.grid = gridOf(grid as Data, `${at}.grid`);
  if (analysis) {
    const { selfWeight, ...rest } = analysis as { selfWeight?: Array<Data & { case: unknown }> };
    ctx.snap.analysis = { ...(ctx.snap.analysis as Data | undefined), ...rest, ...(selfWeight ? { selfWeight: selfWeight.map(({ case: c, ...r }) => ({ ...r, caseId: ctx.refs.loadCase(c) })) } : {}) };
  }
}
