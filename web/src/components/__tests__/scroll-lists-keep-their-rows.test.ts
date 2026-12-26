import { readdirSync, readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parse } from 'svelte/compiler';

const SRC = join(__dirname, '..', '..');
type Node = Record<string, unknown> & { type?: string };

function* components(dir: string): Generator<string> {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (e.name !== '__tests__') yield* components(join(dir, e.name)); } else if (e.name.endsWith('.svelte')) yield join(dir, e.name);
  }
}

/** The declarations each plain `.class` rule of a component gives, outside media queries. */
function classStyles(css: string): Map<string, string> {
  const out = new Map<string, string>();
  const flat = css.replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  for (const [, selectors, body] of flat.matchAll(/([^{}]+)\{([^{}]*)\}/g)) for (const s of selectors!.split(',')) {
    const name = /^\.([\w-]+)$/.exec(s.trim())?.[1];
    if (name) out.set(name, `${out.get(name) ?? ''};${body}`);
  }
  return out;
}

const classesOf = (n: Node): string[] => ((n.attributes ?? []) as Node[]).filter((a) => a.type === 'Attribute' && a.name === 'class')
  .flatMap((a) => (Array.isArray(a.value) ? a.value as Node[] : [])).filter((v) => v.type === 'Text').flatMap((v) => String(v.data).split(/\s+/)).filter(Boolean);

/** The elements laid out straight inside `n`, through the blocks that draw them. */
function childElements(n: unknown): Node[] {
  if (Array.isArray(n)) return n.flatMap(childElements);
  if (!n || typeof n !== 'object') return [];
  const node = n as Node;
  if (node.type === 'RegularElement') return [node];
  if (node.type === 'Component' || node.type === 'SnippetBlock') return [];
  return ['nodes', 'fragment', 'consequent', 'alternate', 'body', 'fallback', 'pending', 'then', 'catch'].flatMap((k) => childElements(node[k]));
}

function* elements(n: unknown): Generator<Node> {
  if (Array.isArray(n)) { for (const c of n) yield* elements(c); return; }
  if (!n || typeof n !== 'object') return;
  if ((n as Node).type === 'RegularElement') yield n as Node;
  for (const [k, v] of Object.entries(n)) if (k !== 'attributes' && k !== 'expression' && v && typeof v === 'object') yield* elements(v);
}

const scrollsAsColumn = (css: string) => /display\s*:\s*flex/.test(css) && /flex-(direction|flow)\s*:\s*column/.test(css) && /overflow(-y)?\s*:\s*(auto|scroll)/.test(css);
const clips = (css: string) => /overflow(-[xy])?\s*:\s*(hidden|auto|scroll)/.test(css);
const holds = (css: string) => /flex\s*:\s*(none|0 0|1|auto)/.test(css) || /flex-shrink\s*:\s*0/.test(css) || /min-height\s*:/.test(css) || /position\s*:\s*(absolute|fixed)/.test(css);

export function crushable(source: string): string[] {
  const css = classStyles(/<style[^>]*>([\s\S]*?)<\/style>/.exec(source)?.[1] ?? '');
  if (![...css.values()].some(scrollsAsColumn)) return [];
  const found = new Set<string>();
  for (const el of elements(parse(source, { modern: true }).fragment)) {
    const list = classesOf(el).find((c) => scrollsAsColumn(css.get(c) ?? ''));
    if (!list) continue;
    for (const child of childElements(el.fragment)) {
      const own = classesOf(child).map((c) => css.get(c) ?? '').join(';');
      if (clips(own) && !holds(own)) found.add(`.${list} > .${classesOf(child).join('.')}`);
    }
  }
  return [...found];
}

describe('a list that scrolls keeps its rows\' height', () => {
  // A flex child that clips its content has no least height, so a full column squeezes it before it scrolls.
  it('finds a row that would be squeezed, and none once it may not shrink', () => {
    const list = (row: string) => `<div class="l">{#each [1] as i}<button class="r">{i}</button>{/each}</div><style>.l { display: flex; flex-direction: column; overflow-y: auto; } .r { overflow: hidden; ${row} }</style>`;
    expect(crushable(list(''))).toEqual(['.l > .r']);
    expect(crushable(list('flex: none;'))).toEqual([]);
  });

  it('in every component', () => {
    const bad = [...components(SRC)].flatMap((f) => crushable(readFileSync(f, 'utf8')).map((c) => `${relative(SRC, f)}: ${c}`));
    expect(bad).toEqual([]);
  });
});
