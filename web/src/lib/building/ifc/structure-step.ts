/** Changes to products already written in a STEP file: their name, where they stand, their body, or that they are no longer there. */
export interface ProductEdit { name?: string; placement?: string; shape?: string }

/** The arguments of a STEP entity, split at its own commas. */
export function stepArgs(text: string): string[] {
  const out: string[] = [];
  let depth = 0, quoted = false, from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === "'") quoted = !quoted;
    else if (quoted) continue;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    else if (c === ',' && !depth) { out.push(text.slice(from, i)); from = i + 1; }
  }
  return [...out, text.slice(from)];
}

/**
 * The same file with products renamed, redrawn, or taken out, and with those in `rehoused` out of
 * the storey that held them, for the writer to put them in theirs. A relation that loses all it
 * related goes too: an empty one is not valid. So does what only the old body used.
 */
export function editProducts(step: string, o: { edits: ReadonlyMap<string, ProductEdit>; dropped: ReadonlySet<string>; rehoused: ReadonlySet<string> }): string {
  const loose: string[] = [];
  const lines = step.split('\n').flatMap((line) => {
    const m = /^(#\d+)=(IFC[A-Z0-9]+)\((.*)\);$/.exec(line);
    if (!m) return [line];
    const [, id, type, body] = m as unknown as [string, string, string, string];
    if (o.dropped.has(id)) { loose.push(...refsOf(body)); return []; }
    const edit = o.edits.get(id);
    if (edit) {
      const a = stepArgs(body);
      if (edit.name !== undefined) a[2] = edit.name;
      if (edit.placement) { loose.push(a[5]!); a[5] = edit.placement; }
      if (edit.shape) { loose.push(a[6]!); a[6] = edit.shape; }
      return [`${id}=${type}(${a.join(',')});`];
    }
    if (!type.startsWith('IFCREL')) return [line];
    const out = (x: string) => o.dropped.has(x) || (type === 'IFCRELCONTAINEDINSPATIALSTRUCTURE' && o.rehoused.has(x));
    let lost = false, changed = false;
    const a = stepArgs(body).map((x) => {
      if (o.dropped.has(x)) { lost = true; return x; }
      if (!x.startsWith('(#')) return x;
      const all = x.slice(1, -1).split(','), left = all.filter((y) => !out(y));
      if (left.length === all.length) return x;
      changed = true; if (!left.length) lost = true;
      return `(${left.join(',')})`;
    });
    if (lost) loose.push(...refsOf(body));
    return lost ? [] : [changed ? `${id}=${type}(${a.join(',')});` : line];
  });
  return withoutUnused(lines, loose).join('\n');
}

const refsOf = (body: string): string[] => body.replace(/'(?:[^']|'')*'/g, '').match(/#\d+/g) ?? [];

function withoutUnused(lines: string[], candidates: readonly string[]): string[] {
  const at = new Map<string, number>(), uses = new Map<string, number>();
  lines.forEach((l, i) => { const m = /^(#\d+)=(.*)$/.exec(l); if (!m) return; at.set(m[1]!, i); for (const r of refsOf(m[2]!)) uses.set(r, (uses.get(r) ?? 0) + 1); });
  const gone = new Set<number>(), next = [...candidates];
  while (next.length) {
    const id = next.pop()!, i = at.get(id);
    if (i === undefined || gone.has(i) || (uses.get(id) ?? 0) > 0 || /=IFC(?:MATERIAL|OWNERHISTORY|PERSON|APPLICATION|ORGANIZATION)/.test(lines[i]!)) continue;
    gone.add(i);
    for (const r of refsOf(lines[i]!.slice(id.length + 1))) { uses.set(r, (uses.get(r) ?? 0) - 1); next.push(r); }
  }
  return lines.filter((_, i) => !gone.has(i));
}
