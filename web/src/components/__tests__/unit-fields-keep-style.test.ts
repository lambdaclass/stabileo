// @vitest-environment node
/** A component's own `.row input` does not reach the field inside `UnitInput` or `QuantityInput`: only `.row :global(input)` does. */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { parse } from 'svelte/compiler';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIELDS: Record<string, string> = { UnitInput: 'number', QuantityInput: 'text' };
type Node = { type: string; name?: string; [key: string]: unknown };
type Field = { type: string; classes: Set<string>; around: Array<{ tag: string; classes: Set<string> }> };

const attributes = (n: Node) => (n.attributes as Node[] | undefined) ?? [];
const words = (n: Node, ...names: string[]) => new Set(attributes(n).flatMap((a) => {
  if (a.type === 'ClassDirective') return [a.name!];
  if (a.type !== 'Attribute' || !names.includes(a.name!) || !Array.isArray(a.value)) return [];
  return (a.value as Node[]).flatMap((v) => (v.type === 'Text' ? String(v.data).split(/\s+/).filter(Boolean) : []));
}));

function fieldsOf(node: unknown, around: Field['around'], out: Field[]): Field[] {
  if (Array.isArray(node)) { for (const n of node) fieldsOf(n, around, out); return out; }
  if (!node || typeof node !== 'object') return out;
  const n = node as Node;
  if (n.type === 'Component' && n.name! in FIELDS) out.push({ type: FIELDS[n.name!]!, classes: words(n, 'inputClass', 'cls'), around });
  const inner = n.type === 'RegularElement' ? [...around, { tag: n.name!, classes: words(n, 'class') }] : around;
  for (const [key, value] of Object.entries(n)) if (value && typeof value === 'object' && key !== 'metadata') fieldsOf(value, inner, out);
  return out;
}

const compound = (s: string) => ({
  tag: /^[a-z][\w-]*/.exec(s)?.[0], classes: [...s.matchAll(/\.([\w-]+)/g)].map((m) => m[1]!),
  type: /\[type=['"]?(\w+)['"]?\]/.exec(s)?.[1], state: /:(?!not\()/.test(s),
});

/** The selectors of a component's style that name one of its fields and do not reach it. */
export function missed(source: string): string[] {
  const ast = parse(source, { modern: true }) as unknown as { fragment: Node; css: { content: { styles: string } } | null };
  const fields = fieldsOf(ast.fragment, [], []);
  if (!fields.length || !ast.css) return [];
  const css = ast.css.content.styles.replace(/\/\*[\s\S]*?\*\//g, ''), out = new Set<string>();
  const selectors = [...css.matchAll(/([^{}]+)\{/g)].flatMap((m) => m[1]!.split(',').map((s) => s.trim())).filter((s) => s && !s.startsWith('@'));
  const reached = selectors.filter((s) => s.includes(':global('));
  for (const s of selectors) {
    if (s.includes(':global(')) continue;
    const parts = s.split(/[\s>+~]+/).map(compound), last = parts.pop()!;
    if (last.state || (last.tag !== 'input' && !last.classes.length) || (last.tag && last.tag !== 'input')) continue;
    for (const f of fields) {
      if (last.type && last.type !== f.type) continue;
      if (!last.classes.every((c) => f.classes.has(c))) continue;
      let k = 0;
      for (const a of f.around) if (k < parts.length && (!parts[k]!.tag || parts[k]!.tag === a.tag) && parts[k]!.classes.every((c) => a.classes.has(c))) k++;
      if (k < parts.length) continue;
      const near = f.around.flatMap((a) => [...a.classes]);
      if (reached.some((g) => { const [before, inner] = g.split(':global('); const c = compound(inner!.split(/[\s>+~]+/).pop()!.replace(/\)$/, '')); return c.classes.every((x) => f.classes.has(x)) && (c.classes.length > 0 || c.tag === 'input') && [...before!.matchAll(/\.([\w-]+)/g)].every((x) => near.includes(x[1]!)); })) continue;
      out.add(s);
    }
  }
  return [...out];
}

function components(dir: string): string[] {
  return readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? components(join(dir, e.name)) : e.name.endsWith('.svelte') ? [join(dir, e.name)] : []));
}

describe('the style of a field that reads in the project\'s units', () => {
  it('finds a rule that stops at the component, and not one that goes through', () => {
    const with_ = (rule: string) => `<div class="row"><UnitInput value={1} qty="force" /></div><style>${rule}</style>`;
    expect(missed(with_('.row input { width: 60px; }'))).toEqual(['.row input']);
    expect(missed(with_('.row :global(input) { width: 60px; }'))).toEqual([]);
    expect(missed(with_('.other input { width: 60px; }'))).toEqual([]);
    expect(missed(with_(".row input[type='checkbox'] { margin: 0; }"))).toEqual([]);
  });

  it('reaches it in every component', () => {
    const found = components('.').flatMap((file) => missed(readFileSync(join(ROOT, file), 'utf8')).map((s) => `${file}: ${s}`));
    expect(found).toEqual([]);
  });
});
