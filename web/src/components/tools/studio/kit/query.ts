export type Codec<T> = { read: (raw: string) => T | undefined; write: (value: T) => string };
export type Schema<S> = { [K in keyof S]-?: Codec<S[K]> };

const short = (v: number, digits = 6) => String(Number(v.toPrecision(digits)));

export const number = (min: number, max: number): Codec<number> => ({
  read: raw => {
    const v = raw.trim() === '' ? NaN : Number(raw);
    return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
  },
  write: v => short(v),
});

export const whole = (min: number, max: number): Codec<number> => {
  const base = number(min, max);
  return { read: raw => { const v = base.read(raw); return v === undefined ? undefined : Math.round(v); }, write: base.write };
};

export const oneOf = <T extends string>(options: readonly T[]): Codec<T> => ({
  read: raw => options.find(o => o === raw),
  write: v => v,
});

export const flag: Codec<boolean> = { read: raw => raw === '1' ? true : raw === '0' ? false : undefined, write: v => (v ? '1' : '0') };

/** The name of a catalogue section, or nothing for the one the tool picks. */
export const sectionName: Codec<string> = { read: raw => (/^[\w .,/-]{0,40}$/.test(raw) ? raw : undefined), write: v => v };

/** Values separated by `mark`; one that cannot be read, or a count outside the range, discards the list. */
export function listOf<T>(item: Codec<T>, min: number, max: number, mark = ','): Codec<T[]> {
  return {
    read: raw => {
      const parts = raw === '' ? [] : raw.split(mark);
      if (parts.length < min || parts.length > max) return undefined;
      const values = parts.map(item.read);
      return values.every((v): v is T & {} => v !== undefined) ? values : undefined;
    },
    write: values => values.map(item.write).join(mark),
  };
}

export function readQuery<S extends object>(schema: Schema<S>, defaults: S, search: string): S {
  const query = new URLSearchParams(search);
  const state = structuredClone(defaults);
  for (const key of Object.keys(schema) as (keyof S & string)[]) {
    const raw = query.get(key);
    const value = raw === null ? undefined : schema[key].read(raw);
    if (value !== undefined) state[key] = value;
  }
  return state;
}

/** `search` with the state's values that differ from the defaults, and those of `always`; parameters that are not the tool's stay. */
export function writeQuery<S extends object>(schema: Schema<S>, defaults: S, state: S, search: string, always: readonly (keyof S & string)[] = []): string {
  const query = new URLSearchParams(search);
  for (const key of Object.keys(schema) as (keyof S & string)[]) {
    const text = schema[key].write(state[key]);
    if (text === schema[key].write(defaults[key]) && !always.includes(key)) query.delete(key);
    else query.set(key, text);
  }
  const text = query.toString().replaceAll('%2C', ',').replaceAll('%3B', ';').replaceAll('%3A', ':');
  return text ? `?${text}` : '';
}
