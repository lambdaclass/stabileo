export type Scalar = number | string | boolean;

/** What is known of a measure: its value and where it was read, the data it waits for, or why a person settles it. */
export type Known<T = Scalar> = { value: T; at?: string[] } | { missing: string[] } | { person: string };
export type Facts = Readonly<Record<string, Known>>;

type Op = '+' | '-' | '*' | '/' | 'min' | 'max' | 'ceil';
/** A number, the name of a measure, a table read by a measure, or a sum over those. Plain data, so that a code can be read by anything. */
export type Num = number | string | readonly [Op, ...Num[]] | { by: string; table: Readonly<Record<string, number>> } | { if: Test; then: Num; else: Num };
export type Test = readonly ['is', string, ...Scalar[]] | readonly ['<' | '<=' | '>' | '>=', Num, Num] | readonly ['and' | 'or', ...Test[]] | readonly ['not', Test];

/** What a drawn dimension may differ from the one meant, m: a room separator takes 1 mm from each side. */
export const DRAWN = 0.002;

const known = <T,>(k: Known<T>): k is { value: T; at?: string[] } => 'value' in k;
export const isKnown = known;

/** Of several things not known, what is missing is asked for before a person is. */
export function unknownOf(list: ReadonlyArray<Known<unknown>>): { missing: string[] } | { person: string } | null {
  const missing = [...new Set(list.flatMap((k) => ('missing' in k ? k.missing : [])))];
  if (missing.length) return { missing };
  const person = list.find((k): k is { person: string } => 'person' in k);
  return person ? { person: person.person } : null;
}

const read = (facts: Facts, name: string): Known => facts[name] ?? { missing: [name] };

const SUMS: Record<Op, (v: number[]) => number> = {
  '+': (v) => v.reduce((a, b) => a + b, 0), '-': (v) => v.slice(1).reduce((a, b) => a - b, v[0]!), '*': (v) => v.reduce((a, b) => a * b, 1), '/': (v) => v.slice(1).reduce((a, b) => a / b, v[0]!),
  min: (v) => Math.min(...v), max: (v) => Math.max(...v), ceil: (v) => Math.ceil(v[0]! - 1e-9),
};

export function numberOf(n: Num, facts: Facts): Known<number> {
  if (typeof n === 'number') return { value: n };
  if (typeof n === 'string') {
    const k = read(facts, n);
    if (!known(k)) return k;
    if (typeof k.value !== 'number') throw new Error(`${n} is not a number`);
    return k as { value: number; at?: string[] };
  }
  if ('by' in n) {
    const k = read(facts, n.by);
    if (!known(k)) return k;
    const value = n.table[String(k.value)];
    return value === undefined ? { person: `table:${n.by}` } : { value };
  }
  if ('if' in n) {
    const t = truthOf(n.if, facts);
    return known(t) ? numberOf(t.value ? n.then : n.else, facts) : t;
  }
  const [op, ...rest] = n, parts = rest.map((x) => numberOf(x, facts)), at = parts.flatMap((p) => (known(p) ? p.at ?? [] : []));
  return unknownOf(parts) ?? { value: SUMS[op](parts.map((p) => (p as { value: number }).value)), ...(at.length ? { at } : {}) };
}

export function truthOf(t: Test, facts: Facts): Known<boolean> {
  switch (t[0]) {
    case 'is': { const k = read(facts, t[1]); return known(k) ? { value: (t.slice(2) as Scalar[]).includes(k.value) } : k; }
    case 'not': { const k = truthOf(t[1], facts); return known(k) ? { value: !k.value } : k; }
    case 'and': case 'or': {
      const parts = (t.slice(1) as Test[]).map((x) => truthOf(x, facts)), settles = t[0] === 'or';
      return parts.some((p) => known(p) && p.value === settles) ? { value: settles } : unknownOf(parts) ?? { value: !settles };
    }
    default: {
      const a = numberOf(t[1], facts), b = numberOf(t[2], facts), u = unknownOf([a, b]);
      if (u) return u;
      const d = (a as { value: number }).value - (b as { value: number }).value;
      return { value: t[0] === '<' ? d < -DRAWN : t[0] === '<=' ? d <= DRAWN : t[0] === '>' ? d > DRAWN : d >= -DRAWN };
    }
  }
}
