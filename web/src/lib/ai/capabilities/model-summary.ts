import { asU64, isSnapshot3d } from './snapshot-json';
import { columnParts } from './changes/columns';
import { roofParts } from './changes/roofs';

type Entry = [number, Record<string, unknown>];
const list = (v: unknown): Entry[] => (Array.isArray(v) ? (v as Entry[]).filter((e) => Array.isArray(e) && typeof e[0] === 'number') : []);
const r2 = (v: number) => Math.round(v * 100) / 100;

/** "1-40, 55, 60-62". */
export function idRanges(ids: number[]): string {
  const s = [...new Set(ids)].sort((a, b) => a - b);
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    let j = i;
    while (j + 1 < s.length && s[j + 1] === s[j]! + 1) j++;
    out.push(j > i ? `${s[i]}-${s[j]}` : `${s[i]}`);
    i = j;
  }
  return out.length > 12 ? `${out.slice(0, 12).join(', ')}, …` : out.join(', ');
}

function distinct(values: number[], max: number): string {
  const s = [...new Set(values.map(r2))].sort((a, b) => a - b);
  return s.length > max ? `${s.length} values from ${s[0]} to ${s.at(-1)}` : s.join(', ');
}

export function modelSummary(snapshot: Record<string, unknown>): string {
  const nodes = new Map(list(snapshot.nodes).map(([id, d]) => [id, [Number(d.x ?? 0), Number(d.y ?? 0), Number(d.z ?? 0)] as const]));
  const elements = list(snapshot.elements);
  const sections = new Map(list(snapshot.sections).map(([id, d]) => [id, String(d.name ?? `section ${id}`)]));
  const supports = list(snapshot.supports);
  const loads = Array.isArray(snapshot.loads) ? snapshot.loads : [];
  const pts = [...nodes.values()];
  const range = (k: 0 | 1 | 2) => (pts.length ? `${r2(Math.min(...pts.map((p) => p[k])))}..${r2(Math.max(...pts.map((p) => p[k])))}` : '-');
  const bySection = new Map<number, { ids: number[]; v: number; h: number; i: number; z: number[]; to: Set<number> }>();
  const columnFeet: Array<[number, number]> = [];
  for (const [id, e] of elements) {
    const a = nodes.get(asU64(e.nodeI) ?? -1), b = nodes.get(asU64(e.nodeJ) ?? -1);
    if (!a || !b) continue;
    const sid = asU64(e.sectionId) ?? -1;
    const row = bySection.get(sid) ?? { ids: [], v: 0, h: 0, i: 0, z: [], to: new Set<number>() };
    const L = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) || 1;
    const rise = Math.abs(b[2] - a[2]) / L;
    if (rise > 0.99) { row.v++; const foot = a[2] <= b[2] ? a : b; columnFeet.push([foot[0], foot[1]]); } else if (rise < 0.01) row.h++; else row.i++;
    row.ids.push(id);
    const far = asU64((e.variableSection as { sectionJ?: unknown } | undefined)?.sectionJ);
    if (far !== null && far !== undefined) row.to.add(far);
    row.z.push(a[2], b[2]);
    bySection.set(sid, row);
  }
  const lines = [
    '\n\n## Current model (too large to list: a summary)',
    'Edit it with edit_model, picking with where (by section, part, orientation and a box of coordinates) and giving new members their end coordinates: neither needs ids. Never guess an id.',
    `${nodes.size} nodes, ${elements.length} members, ${supports.length} supports, ${loads.length} loads. Extent: x ${range(0)}, y ${range(1)}, z ${range(2)} m.`,
    `Levels (z with nodes): ${distinct(pts.map((p) => p[2]), 30)}.`,
    `Column lines (feet of vertical members): x ${distinct(columnFeet.map((p) => p[0]), 40)}; y ${distinct(columnFeet.map((p) => p[1]), 40)}.`,
    'Sections:',
    ...[...bySection].sort((a, b) => b[1].ids.length - a[1].ids.length).slice(0, 40).map(([sid, r]) =>
      `- ${sid} ${sections.get(sid) ?? '?'}: ${r.ids.length} members (${r.v} vertical, ${r.h} horizontal, ${r.i} inclined), z ${r2(Math.min(...r.z))}..${r2(Math.max(...r.z))}, ids ${idRanges(r.ids)}${r.to.size ? `; tapered along their length, to ${[...r.to].slice(0, 6).map((k) => sections.get(k) ?? k).join(', ')}` : ''}`),
  ];
  const columns = columnParts(snapshot, isSnapshot3d(snapshot));
  if (columns.all.size) lines.push(`Columns: ${columns.all.size} members, ${columns.latticed ? `with ${columns.latticed} latticed columns, each of two chords and their lacing` : 'none latticed'}; where: {part: "column"} picks them all.`);
  const { trusses, rafters } = roofParts(snapshot, isSnapshot3d(snapshot));
  if (trusses.length) lines.push(`Trusses: ${trusses.length}, of ${trusses.reduce((n, t) => n + t.length, 0)} members; where: {part: "truss"} picks them all.`);
  if (rafters.size) lines.push(`Solid-web rafters: ${rafters.size} sloped members; where: {part: "rafter"} picks them all.`);
  const supportTypes = new Map<string, number>();
  for (const [, s] of supports) supportTypes.set(String(s.type), (supportTypes.get(String(s.type)) ?? 0) + 1);
  if (supportTypes.size) lines.push(`Supports: ${[...supportTypes].map(([t, n]) => `${n} ${t}`).join(', ')}.`);
  return lines.join('\n');
}
