import type { XSection } from '../exchange';
import { Findings, type Finding } from '../report';
import { isInt, readList, statements, type Statement } from './lexer';
import { staadList, staadTableName } from './write';

const fmt = (v: number) => Number(v.toPrecision(6)).toString();

/** A section as a property spec: a STAAD table name when the family's names are certain, else prismatic in metres. */
export function staadSpec(s: XSection): { table: string; spec: string; prismatic: boolean } {
  const t = s.catalogue && !s.composition ? staadTableName(s.catalogue) : null;
  if (t) return { table: t.table, spec: `TABLE ST ${t.name}`, prismatic: false };
  const parts = [`AX ${fmt(s.a)}`, `IX ${fmt(s.j ?? 0)}`, `IY ${fmt(s.iz)}`, `IZ ${fmt(s.iy)}`, ...(s.h ? [`YD ${fmt(s.h)}`] : []), ...(s.b ? [`ZD ${fmt(s.b)}`] : [])];
  return { table: '', spec: `PRIS ${parts.join(' ')}`, prismatic: true };
}

function wrap(list: string, suffix: string, width = 76): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of list.split(' ')) {
    if ((cur + ' ' + w).trim().length > width - 2 && cur) { lines.push(`${cur} -`); cur = ''; }
    cur = cur ? `${cur} ${w}` : w;
  }
  lines.push(`${cur} ${suffix}`.trim());
  return lines;
}

interface Block { header: Statement; items: Statement[]; first: number; last: number; unit: string | null }

/**
 * The `.std` the engineer has, with the members in `sections` (by STAAD member number) given a new
 * property and nothing else touched: their numbers taken out of the property lists that named
 * them, and new lists added after the last property block. A prismatic property is written in
 * metres between a `UNIT METER KN` and the unit that was in force, put back.
 */
export function patchStaadSections(text: string, sections: ReadonlyMap<number, XSection>): { text: string; findings: Finding[] } {
  const f = new Findings();
  const nl = text.includes('\r\n') ? '\r\n' : '\n';
  const lines = text.split(/\r?\n/);
  const sts = statements(text);
  const blocks: Block[] = [];
  let unit: string | null = null;
  for (let k = 0; k < sts.length; k++) {
    const s = sts[k]!;
    if (s.w[0] === 'UNIT') unit = s.raw;
    if (!((s.w[0] === 'MEMBER' || s.w[0] === 'PMEMBER') && s.w[1] === 'PROPERTY')) continue;
    if (s.w[0] === 'PMEMBER') continue;
    const items: Statement[] = [];
    while (k + 1 < sts.length && (isInt(sts[k + 1]!.w[0]) || sts[k + 1]!.w[0] === 'ALL')) items.push(sts[++k]!);
    const endLine = k + 1 < sts.length ? sts[k + 1]!.line - 1 : lines.length;
    let last = endLine;
    while (last > s.line && /^\s*(\*.*)?$/.test(lines[last - 1] ?? '')) last--;
    blocks.push({ header: s, items, first: s.line, last, unit });
  }
  const changed = new Set(sections.keys());
  const replace = new Map<number, string[]>();
  const assigned = new Set<number>();
  for (const b of blocks) {
    let touched = false;
    const out: string[] = [lines[b.first - 1]!];
    for (const it of b.items) {
      const list = readList(it.w, 0);
      const rawWords = it.raw.split(/\s+/);
      const rest = rawWords.slice(rawWords.length - list.rest.length).join(' ');
      if (list.all) {
        if ([...changed].length) f.add('approximated', 'staadPatch.all', undefined, String(it.line), it.raw);
        out.push(it.raw);
        continue;
      }
      for (const id of list.ids) assigned.add(id);
      const keep = list.ids.filter((id) => !changed.has(id));
      if (keep.length !== list.ids.length) touched = true;
      if (keep.length) out.push(...wrap(staadList(keep), rest));
    }
    if (touched) replace.set(b.first, out);
  }
  for (const id of changed) if (!assigned.has(id)) f.add('approximated', 'staadPatch.notAssigned', { member: id });

  const groups = new Map<string, { table: string; prismatic: boolean; spec: string; ids: number[] }>();
  for (const [id, s] of sections) {
    const p = staadSpec(s);
    const key = `${p.table}|${p.spec}`;
    const g = groups.get(key) ?? { ...p, ids: [] };
    g.ids.push(id);
    groups.set(key, g);
  }
  const added: string[] = [];
  const lastBlock = blocks.at(-1);
  const unitThen = lastBlock?.unit ?? null;
  const prismatic = [...groups.values()].filter((g) => g.prismatic);
  if (prismatic.length && !unitThen) f.blocking('staadPatch.unitUnknown');
  for (const table of [...new Set([...groups.values()].filter((g) => !g.prismatic).map((g) => g.table))]) {
    added.push(`MEMBER PROPERTY ${table}`);
    for (const g of groups.values()) if (!g.prismatic && g.table === table) added.push(...wrap(staadList(g.ids), g.spec));
  }
  if (prismatic.length) {
    added.push('UNIT METER KN', 'MEMBER PROPERTY');
    for (const g of prismatic) added.push(...wrap(staadList(g.ids), g.spec));
    if (unitThen) added.push(unitThen);
  }

  const result: string[] = [];
  let skipTo = 0;
  const insertAfter = lastBlock ? lastBlock.last : (sts.find((s) => ['CONSTANTS', 'SUPPORTS', 'LOAD'].includes(s.w[0]!))?.line ?? lines.length + 1) - 1;
  for (let ln = 1; ln <= lines.length; ln++) {
    if (ln < skipTo) continue;
    const block = blocks.find((b) => b.first === ln);
    if (block && replace.has(ln)) { result.push(...replace.get(ln)!); skipTo = block.last + 1; }
    else result.push(lines[ln - 1]!);
    if (ln === insertAfter || (block && replace.has(ln) && block.last === insertAfter)) result.push(...added);
  }
  if (insertAfter === 0) result.unshift(...added);
  return { text: result.join(nl), findings: f.list };
}
