/** A replacement a variant makes in its language's text: whole words or phrases only, in their base-dictionary spelling. */
export type VariantRule = readonly [from: string, to: string];

export const LETTER = '\\p{L}\\p{M}\\p{N}';

export function casings(from: string, to: string): [string, string][] {
  const upperFirst = (s: string) => s.charAt(0).toLocaleUpperCase() + s.slice(1);
  const pairs: [string, string][] = [[from, to], [upperFirst(from), upperFirst(to)]];
  if (from.length > 1) pairs.push([from.toLocaleUpperCase(), to.toLocaleUpperCase()]);
  return pairs;
}

export function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const COMPILED = new WeakMap<readonly VariantRule[], { map: Map<string, string>; pattern: RegExp }>();
function compiled(rules: readonly VariantRule[]) {
  let entry = COMPILED.get(rules);
  if (!entry) {
    const ordered = [...rules].sort((a, b) => b[0].length - a[0].length).flatMap(([f, t]) => casings(f, t));
    entry = { map: new Map(ordered), pattern: new RegExp(`(?<![${LETTER}])(${ordered.map(([f]) => escape(f)).join('|')})(?![${LETTER}])`, 'gu') };
    COMPILED.set(rules, entry);
  }
  return entry;
}

/**
 * Apply the rules to one string, longest phrase first, leaving `{placeholders}`, `inline code`, URLs and
 * anything inside an HTML tag untouched.
 */
export function applyVariantRules(text: string, rules: readonly VariantRule[]): string {
  const { map, pattern } = compiled(rules);
  return text
    .split(/(\{[^}]*\}|`[^`]*`|https?:\/\/\S+|<[^>]+>)/u)
    .map((part, i) => (i % 2 ? part : part.replace(pattern, (m) => map.get(m) ?? m)))
    .join('');
}

/** The entries of `dict` that the rules change, with their changed text. */
export function buildOverlay(dict: Record<string, string>, rules: readonly VariantRule[]): Record<string, string> {
  const overlay: Record<string, string> = {};
  for (const key of Object.keys(dict).sort()) {
    const value = dict[key];
    if (typeof value !== 'string') continue;
    const changed = applyVariantRules(value, rules);
    if (changed !== value) overlay[key] = changed;
  }
  return overlay;
}
