import { ToolRefusal } from './workspace';

interface Schema {
  type?: string;
  properties?: Record<string, Schema>;
  required?: readonly string[];
  items?: Schema;
  enum?: readonly unknown[];
  additionalProperties?: Schema | boolean;
}

type Json = Record<string, unknown>;
const isObject = (v: unknown): v is Json => !!v && typeof v === 'object' && !Array.isArray(v);

function parsed(v: string): unknown {
  const s = v.trim();
  if (!/^[[{]/.test(s)) return v;
  try { return JSON.parse(s); } catch { return v; }
}

/** Lists and objects some clients send as JSON text are read; an optional field given as null counts as not given. */
export function normalised(value: unknown, schema: Schema): unknown {
  const v = typeof value === 'string' && (schema.type === 'array' || schema.type === 'object') ? parsed(value) : value;
  if (schema.type === 'array' && schema.items && Array.isArray(v)) return v.map((x) => normalised(x, schema.items!));
  if (!isObject(v) || !schema.properties) return v;
  const required = new Set(schema.required ?? []);
  return Object.fromEntries(Object.entries(v)
    .filter(([k, x]) => x !== null || required.has(k))
    .map(([k, x]) => [k, Object.hasOwn(schema.properties!, k) ? normalised(x, schema.properties![k]!) : x]));
}

function distance(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

const plain = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');

export function nearest(name: string, known: readonly string[]): string | null {
  const n = plain(name);
  const ranked = known.map((k) => ({ k, d: distance(n, plain(k)) })).sort((a, b) => a.d - b.d);
  const best = ranked[0];
  if (best && best.d <= Math.max(1, Math.floor(n.length / 3))) return best.k;
  return known.find((k) => n.length >= 3 && (plain(k).includes(n) || n.includes(plain(k)) && plain(k).length >= 3)) ?? null;
}

export function refuseUnknown(given: Json, known: readonly string[], where: string): void {
  const unknown = Object.keys(given).filter((k) => !known.includes(k));
  if (!unknown.length) return;
  const said = unknown.map((k) => { const near = nearest(k, known); return near ? `"${k}" (did you mean "${near}"?)` : `"${k}"`; }).join(', ');
  throw new ToolRefusal(`${where}: ${said} ${unknown.length > 1 ? 'are not fields' : 'is not a field'} here and would be ignored, so nothing was done.`, known.length ? `The fields are ${known.join(', ')}.` : undefined);
}

const shown = (v: unknown) => { const s = JSON.stringify(v) ?? String(v); return s.length > 80 ? `${s.slice(0, 80)}…` : s; };
const numeric = (v: string) => (/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?\s*$/i.test(v) ? Number(v) : null);

export function checked(value: unknown, schema: Schema, where: string): unknown {
  switch (schema.type) {
    case 'object': {
      if (!isObject(value)) throw new ToolRefusal(`${where} must be an object, given ${shown(value)}.`);
      if (!schema.properties) {
        if (!isObject(schema.additionalProperties)) return value;
        const each = schema.additionalProperties as Schema;
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, checked(v, each, `${where}.${k}`)]));
      }
      refuseUnknown(value, Object.keys(schema.properties), where);
      for (const k of schema.required ?? []) if (value[k] === undefined || value[k] === null) throw new ToolRefusal(`${where} needs "${k}".`);
      return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined).map(([k, v]) => [k, checked(v, schema.properties![k]!, where === 'The call' ? k : `${where}.${k}`)]));
    }
    case 'array':
      if (!Array.isArray(value)) throw new ToolRefusal(`${where} must be a list, given ${shown(value)}.`);
      return schema.items ? value.map((v, i) => checked(v, schema.items!, `${where}[${i}]`)) : value;
    case 'number':
    case 'integer': {
      const n = typeof value === 'string' ? numeric(value) : value;
      if (typeof n !== 'number' || !Number.isFinite(n)) throw new ToolRefusal(`${where} must be a number, given ${shown(value)}.`);
      if (schema.type === 'integer' && !Number.isInteger(n)) throw new ToolRefusal(`${where} must be a whole number, given ${shown(value)}.`);
      return n;
    }
    case 'boolean':
      if (value === 'true' || value === true) return true;
      if (value === 'false' || value === false) return false;
      throw new ToolRefusal(`${where} must be true or false, given ${shown(value)}.`);
    case 'string': {
      const s = typeof value === 'number' ? String(value) : value;
      if (typeof s !== 'string') throw new ToolRefusal(`${where} must be text, given ${shown(value)}.`);
      if (!schema.enum || schema.enum.includes(s)) return s;
      const same = schema.enum.find((e) => String(e).toLowerCase() === s.trim().toLowerCase());
      if (same !== undefined) return same;
      throw new ToolRefusal(`${where}: "${s}" is not one of ${schema.enum.map(String).filter(Boolean).join(', ')}.`);
    }
    default: return value;
  }
}
