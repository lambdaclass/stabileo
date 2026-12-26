import { isPlainObject } from '../actions';
import { AiActionError } from '../limits';

/** What a field takes: how the assistant is told of it, and how what it sends is read. */
export interface Kind<T = unknown> { doc: string; read(v: unknown, at: string): T }

const bad = (at: string, doc: string, v: unknown): never => {
  throw new AiActionError(`${at} must be ${doc}, not ${JSON.stringify(v)?.slice(0, 80)}`);
};

export function num(doc = 'a number', limits: { min?: number; above?: number; max?: number } = {}): Kind<number> {
  return {
    doc,
    read(v, at) {
      if (typeof v !== 'number' || !Number.isFinite(v)) return bad(at, `a number (${doc})`, v);
      if ((limits.min !== undefined && v < limits.min) || (limits.above !== undefined && v <= limits.above) || (limits.max !== undefined && v > limits.max)) {
        const says = [limits.min !== undefined ? `at least ${limits.min}` : '', limits.above !== undefined ? `above ${limits.above}` : '', limits.max !== undefined ? `at most ${limits.max}` : ''].filter(Boolean).join(' and ');
        return bad(at, `${says} (${doc})`, v);
      }
      return v;
    },
  };
}

export const int = (doc = 'a whole number', min = 0, max = Infinity): Kind<number> => ({
  doc, read: (v, at) => (typeof v === 'number' && Number.isInteger(v) && v >= min && v <= max ? v : bad(at, `a whole number from ${min}${max < Infinity ? ` to ${max}` : ''}`, v)),
});
export const bool = (doc = 'true or false'): Kind<boolean> => ({ doc, read: (v, at) => (typeof v === 'boolean' ? v : bad(at, 'true or false', v)) });
export const text = (doc = 'text', max = 200): Kind<string> => ({
  doc, read: (v, at) => (typeof v === 'string' && v.trim() && v.length <= max ? v.trim() : bad(at, `text of up to ${max} characters`, v)),
});
export const oneOf = <T extends string | number>(...values: readonly T[]): Kind<T> => ({
  doc: values.join('|'), read: (v, at) => ((values as readonly unknown[]).includes(v) ? v as T : bad(at, `one of ${values.join(', ')}`, v)),
});
export const list = <T>(of: Kind<T>, length: { exact?: number; min?: number; max?: number } = {}): Kind<T[]> => ({
  doc: `[${of.doc}]${length.exact ? ` × ${length.exact}` : ''}`,
  read(v, at) {
    if (!Array.isArray(v) || (length.exact !== undefined && v.length !== length.exact) || v.length < (length.min ?? 0) || v.length > (length.max ?? 10_000)) {
      return bad(at, `a list${length.exact ? ` of ${length.exact}` : length.min ? ` of at least ${length.min}` : ''}: ${of.doc}`, v);
    }
    return v.map((x, k) => of.read(x, `${at}[${k}]`));
  },
});
export const anyOf = (...kinds: readonly Kind[]): Kind => ({
  doc: kinds.map((k) => k.doc).join(' or '),
  read(v, at) {
    for (const k of kinds) { try { return k.read(v, at); } catch (e) { if (!(e instanceof AiActionError)) throw e; } }
    return bad(at, kinds.map((k) => k.doc).join(' or '), v);
  },
});

type Shape = Readonly<Record<string, Kind>>;
export function object(shape: Shape, required: readonly string[] = [], defaults: Record<string, unknown> = {}): Kind<Record<string, unknown>> {
  const names = Object.keys(shape);
  return {
    doc: `{${names.map((n) => `${n}${required.includes(n) ? '' : '?'}: ${shape[n]!.doc}`).join(', ')}}`,
    read(v, at) {
      if (!isPlainObject(v)) return bad(at, `an object with ${names.join(', ')}`, v);
      const unknown = Object.keys(v).filter((k) => !Object.hasOwn(shape, k));
      if (unknown.length) throw new AiActionError(`${at} has no ${unknown.join(', ')}; it takes ${names.join(', ')}`);
      const missing = required.filter((k) => v[k] === undefined);
      if (missing.length) throw new AiActionError(`${at} needs ${missing.join(', ')}`);
      const out: Record<string, unknown> = { ...defaults };
      for (const n of names) if (v[n] !== undefined && v[n] !== null) out[n] = shape[n]!.read(v[n], `${at}.${n}`);
      return out;
    },
  };
}
