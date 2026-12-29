import { defaultDesignData } from '../../../model/design-data';
import { newFooting } from '../../../model/footing';
import { emptyGeotechnical, newSoilProfile } from '../../../model/geotechnical';
import { AiActionError } from '../limits';
import { FOOTING, SOIL } from './fields';
import { complete, type Context, patch, type Read, readFields } from './read-fields';
import { idsNamed, pickNodes, soilsOf, type Where } from './select';
import { append, type Data, entries, idOf, nextIn, nextRow, nodeMap } from './snap';

export function pickFootings(ctx: Context, w: Where): number[] {
  const rows = entries(ctx.snap, 'footings'), named = w.name === undefined ? null : idsNamed(rows, w.name);
  const nodes = w.nodes || w.x || w.y || w.z ? new Set(pickNodes(ctx.snap, { ...w, ids: w.nodes, name: undefined })) : null;
  return rows.filter(([id, d]) => (!w.ids || w.ids.includes(id)) && (!named || named.has(id)) && (w.type === undefined || d.kind === w.type) && (!nodes || nodes.has(idOf(d.nodeId)))).map(([id]) => id);
}

/** A footing on the node named, or one on each node where picks. Its size is the assistant's to give: a new one has none. */
export function addFootings(ctx: Context, where: Where | null, data: Data, at: string): void {
  const { nodeId, ...fields } = readFields(ctx, FOOTING, data, at).fields;
  complete(FOOTING, { nodeId, ...fields }, at);
  const nodes = nodeId !== undefined ? [nodeId as number] : where ? pickNodes(ctx.snap, where) : [];
  if (!nodes.length) throw new AiActionError(`${at} needs node, or where to pick the nodes the footings go under`);
  const held = entries(ctx.snap, 'footings').filter(([, f]) => [f.nodeId, ...((f.supportedNodeIds as number[] | undefined) ?? [])].some((n) => nodes.includes(idOf(n))));
  if (held.length) throw new AiActionError(`${at}: ${held.map(([id, f]) => `node ${idOf(f.nodeId)} already has footing ${id}`).slice(0, 10).join(', ')}; change those with set, remove them first, or name only the nodes without one`);
  const elevation = nodeMap(ctx.snap), geo = ctx.snap.geotechnical as { defaultProfileId?: number | null } | undefined;
  const cover = (ctx.snap.designData as { covers?: { footing?: number } } | undefined)?.covers?.footing ?? defaultDesignData().covers.footing;
  for (const node of nodes) {
    const id = nextIn(ctx.snap, 'footings');
    append(ctx.snap, 'footings', [id, { ...newFooting(id, node, `Z${id}`, { cover, foundingElevation: elevation.get(node)![2], soilProfileId: geo?.defaultProfileId ?? null }), ...structuredClone(fields) }]);
  }
}

export function setFootings(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = readFields(ctx, FOOTING, data, at);
  for (const [id, row] of entries(ctx.snap, 'footings')) if (ids.includes(id)) { patch(row, read); row.revision = Number(row.revision ?? 0) + 1; }
}

/** The ground's numbers as the app keeps them: a pressure is stated or it is not, and one given without its study is an assumption. */
function soilRead(ctx: Context, data: Data, at: string): Read {
  const read = readFields(ctx, SOIL, data, at), bearing = read.fields.bearing as Data | undefined;
  if (bearing) read.fields.bearing = { kind: 'allowablePressure', ...bearing };
  return read;
}
const writeSoils = (ctx: Context, profiles: Data[]) => {
  const geo = (ctx.snap.geotechnical as Data | undefined) ?? { ...emptyGeotechnical() };
  const kept = profiles.some((p) => p.id === geo.defaultProfileId) ? geo.defaultProfileId : (profiles[0]?.id ?? null);
  ctx.snap.geotechnical = { ...geo, profiles, defaultProfileId: kept };
};

export function addSoil(ctx: Context, data: Data, at: string): void {
  const have = soilsOf(ctx.snap), id = nextRow(ctx.snap, 'soils', have.map(([i]) => i)), fields = complete(SOIL, soilRead(ctx, data, at).fields, at);
  const made: Data = { ...newSoilProfile(id, String(fields.name)), ...fields };
  if (fields.bearing && !fields.provenance) made.provenance = { source: 'assumed', reference: '' };
  writeSoils(ctx, [...have.map(([, p]) => p), made]);
}

export function setSoils(ctx: Context, ids: readonly number[], data: Data, at: string): void {
  const read = soilRead(ctx, data, at), blank = newSoilProfile(0, '') as unknown as Data;
  for (const [id, row] of soilsOf(ctx.snap)) if (ids.includes(id)) { Object.assign(row, read.fields); for (const k of read.cleared) row[k] = blank[k]; }
}

export function removeSoils(ctx: Context, ids: readonly number[]): void {
  writeSoils(ctx, soilsOf(ctx.snap).filter(([id]) => !ids.includes(id)).map(([, p]) => p));
  for (const [, f] of entries(ctx.snap, 'footings')) if (ids.includes(idOf(f.soilProfileId))) { f.soilProfileId = null; f.revision = Number(f.revision ?? 0) + 1; }
}
