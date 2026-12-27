import type { EngineMessage } from '../../../codes/message';
import { AiActionError } from '../limits';
import type { Json } from '../snapshot-json';
import { type Field, nameOf, writable } from './fields';
import type { Refs } from './refs';
import { idsNamed, soilsOf } from './select';
import { type Data, entries, idOf, nodeMap } from './snap';
import { nodeAt, readPoint } from './split';

export interface Context { snap: Json; refs: Refs; space: boolean; leftHand: boolean; /** The beams and columns given a section that changes along them, and whether rolled profiles became plates for it. */ tapered: { runs: number; plates: boolean }; /** The pieces each member added in this edit was cut into, by the id it was given. */ cuts: Map<number, number[]>; /** The adapter of the code the project combines its loads by. */ basis?: string; /** What a crane was given and what it still lacks. */ crane: EngineMessage[] }

/** A node by its id, or by a point: the node there, a member cut there, or a new one. */
export function nodeRef(ctx: Context, v: unknown, at: string): number {
  if (Array.isArray(v)) return nodeAt(ctx.snap, readPoint(v, at), ctx.space);
  const id = idOf(v);
  if (!nodeMap(ctx.snap).has(id)) throw new AiActionError(`${at}: node ${JSON.stringify(v)} is not in the model; give an existing node's id or a point [x, y${ctx.space ? ', z' : ''}] in metres`);
  return id;
}

function named(rows: ReadonlyArray<readonly [number, Data]>, v: unknown, what: string): number {
  const hit = typeof v === 'string' || typeof v === 'number' ? [...idsNamed(rows, v)][0] : undefined;
  if (hit === undefined) throw new AiActionError(`${what} ${JSON.stringify(v)} is not in the model (${rows.map(([id, d]) => `${id} ${d.name}`).join(', ') || 'it has none'}); add it first`);
  return hit;
}

function resolve(ctx: Context, field: Extract<Field, { ref: unknown }>, v: unknown, at: string): unknown {
  switch (field.ref) {
    case 'node':
      if (!field.many) return nodeRef(ctx, v, at);
      if (!Array.isArray(v)) throw new AiActionError(`${at} must be a list of nodes`);
      return v.map((x, k) => nodeRef(ctx, x, `${at}[${k}]`));
    case 'section': return ctx.refs.section(v);
    case 'material': return ctx.refs.material(v);
    case 'load_case': return ctx.refs.loadCase(v);
    case 'member':
      if (!ctx.refs.exists('elements', v)) throw new AiActionError(`${at}: member ${JSON.stringify(v)} is not in the model`);
      return idOf(v);
    case 'group': return named(entries(ctx.snap, 'groups'), v, `${at}: group`);
    case 'soil': return named(soilsOf(ctx.snap), v, `${at}: soil`);
  }
}

export interface Read { fields: Data; cleared: string[]; rest: Data }

/** What a change writes, read by its table: the fields given, those a null clears, and the keys the table does not know. */
export function readFields(ctx: Context, table: Record<string, Field>, data: Data, at: string, extra: readonly string[] = []): Read {
  const byName = new Map(writable(table).map(([key, field]) => [nameOf(key, field), [key, field] as const]));
  const fields: Data = {}, cleared: string[] = [], rest: Data = {};
  for (const [name, v] of Object.entries(data)) {
    if (v === undefined) continue;
    if (extra.includes(name)) { rest[name] = v; continue; }
    const hit = byName.get(name) ?? (Object.hasOwn(table, name) && !('own' in table[name]!) ? [name, table[name]!] as const : undefined);
    if (!hit) {
      const own = Object.hasOwn(table, name) ? table[name]! : undefined;
      if (own && 'own' in own) throw new AiActionError(`${at}.${name} is not written here: ${own.own}`);
      throw new AiActionError(`${at} has no ${name}; it takes ${[...byName.keys(), ...extra].join(', ')}`);
    }
    const [key, field] = hit;
    if (v === null) {
      if (field.required) throw new AiActionError(`${at}.${name} cannot be cleared`);
      cleared.push(key);
    } else fields[key] = 'ref' in field ? resolve(ctx, field, v, `${at}.${name}`) : (field as Extract<Field, { kind: unknown }>).kind.read(v, `${at}.${name}`);
  }
  return { fields, cleared, rest };
}

/** The fields of something new: what it must have is there, and what it may leave out has its value. */
export function complete(table: Record<string, Field>, fields: Data, at: string): Data {
  const missing = writable(table).filter(([key, f]) => f.required && fields[key] === undefined).map(([key, f]) => nameOf(key, f));
  if (missing.length) throw new AiActionError(`${at} needs ${missing.join(', ')}`);
  const lacks = Object.fromEntries(writable(table).flatMap(([key, f]) => ('lacks' in f && f.lacks !== undefined && fields[key] === undefined ? [[key, f.lacks]] : [])));
  return { ...lacks, ...fields };
}

export function patch(row: Data, { fields, cleared }: Read): void {
  Object.assign(row, fields);
  for (const k of cleared) delete row[k];
}
