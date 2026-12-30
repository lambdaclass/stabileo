/**
 * Like members sharing one arrangement of bars: columns of a storey, beams of the same spans,
 * panels of a floor and footings under like columns. The members of a set start each with its own
 * arrangement and the two that cost least to join are joined, again and again, while the set stays
 * within the extra admitted. What this proposes is only a trial: `rc-sheets-unify.svelte.ts`
 * designs the whole structure with it and gives back the members that would not verify.
 */
import type { LineAdopted, LineLayout } from './beam-line';
import type { ColumnRow } from './column-row';
import type { FootingAdopted, FootingMesh, FootingRow } from './footing-types';
import type { SlabRow } from './slab-row';
import { verifies, type Adopted, type BarGroup, type ColumnAdopted, type MeshBars, type SlabAdopted, type Stirrups } from './types';

export type UnifyFamily = 'column' | 'line' | 'slab' | 'footing';
export const UNIFY_FAMILIES: readonly UnifyFamily[] = ['column', 'line', 'slab', 'footing'];

export interface UnifyItem {
  key: string; name: string; family: UnifyFamily; level?: string;
  /** The members it may share its bars with carry the same one. */
  set: string;
  own: Adopted;
  /** The bars' weight in it, kg; a footing's concrete counts too, at `CONCRETE_KG`. */
  cost(a: Adopted): number;
}

export interface UnifyType { family: UnifyFamily; set: string; level?: string; adopted: Adopted; items: UnifyItem[] }

export interface UnifyRows { line: readonly LineLayout[]; column: readonly ColumnRow[]; slab: readonly SlabRow[]; footing: readonly FootingRow[] }

/** The steel a cubic metre of concrete is worth when a wider footing is weighed against fewer kinds of footing, kg. */
export const CONCRETE_KG = 100;
export const DEFAULT_UNIFY_EXTRA = 0.1;
export const MAX_UNIFY_EXTRA = 0.5;

const kgPerM = (dia: number): number => (Math.PI * (dia / 1000) ** 2) / 4 * 7850;
const area = (g: BarGroup): number => g.count * g.dia ** 2;
const cm = (x: number): number => Math.round(x * 100);
/** Lengths within 5 cm read as one. */
const near = (x: number): number => Math.round(x * 20);

const moreBars = (a: BarGroup, b: BarGroup): BarGroup => (area(b) > area(a) + 1e-9 || (Math.abs(area(b) - area(a)) <= 1e-9 && b.count > a.count) ? b : a);
const moreMesh = <M extends MeshBars>(a: M, b: M): M => {
  const d = b.dia ** 2 / b.spacing - a.dia ** 2 / a.spacing;
  return d > 1e-9 || (Math.abs(d) <= 1e-9 && b.spacing < a.spacing) ? b : a;
};
const moreStirrups = (a: Stirrups, b: Stirrups): Stirrups => ({ ...a, legs: Math.max(a.legs, b.legs), dia: Math.max(a.dia, b.dia), spacing: Math.min(a.spacing, b.spacing) });

type Inner = NonNullable<ColumnAdopted['inner']>;
function joinInner(a: Inner, b: Inner): Inner {
  const dia = Math.max(a.dia, b.dia), rows = Math.max(a.rows ?? 1, b.rows ?? 1);
  const each = (k: 'nx' | 'ny') => Math.max(0, Math.ceil(Math.max(...[a, b].map((i) => i[k] * (i.rows ?? 1) * i.dia ** 2)) / (rows * dia ** 2) - 1e-9));
  return { nx: each('nx'), ny: each('ny'), dia, ...(a.rows ?? b.rows ? { rows } : {}) };
}

function joinRing(a: ColumnAdopted, b: ColumnAdopted): ColumnAdopted {
  const { count, dia } = moreBars({ count: a.ring!, dia: a.corner }, { count: b.ring!, dia: b.corner });
  return { ...a, ring: count, corner: dia, dx: dia, dy: dia, tieDia: Math.max(a.tieDia, b.tieDia), tieSpacing: Math.min(a.tieSpacing, b.tieSpacing) };
}

function joinColumn(a: ColumnAdopted, b: ColumnAdopted): ColumnAdopted {
  if (a.ring && b.ring) return joinRing(a, b);
  const x = moreBars({ count: a.nx, dia: a.dx }, { count: b.nx, dia: b.dx }), y = moreBars({ count: a.ny, dia: a.dy }, { count: b.ny, dia: b.dy });
  const inner = a.inner && b.inner ? joinInner(a.inner, b.inner) : a.inner ?? b.inner;
  const confined = a.confined || b.confined ? { x: Math.max(a.confined?.x ?? 0, b.confined?.x ?? 0), y: Math.max(a.confined?.y ?? 0, b.confined?.y ?? 0) } : undefined;
  return {
    ...(a.eurocodeBends || b.eurocodeBends ? { eurocodeBends: true as const } : {}),
    corner: Math.max(a.corner, b.corner), nx: x.count, dx: x.dia, ny: y.count, dy: y.dia,
    tieDia: Math.max(a.tieDia, b.tieDia), tieSpacing: Math.min(a.tieSpacing, b.tieSpacing),
    ...(inner ? { inner } : {}), ...(confined ? { confined } : {}),
  };
}

function joinLine(a: LineAdopted, b: LineAdopted): LineAdopted {
  const each = (p: readonly BarGroup[], q: readonly BarGroup[]) => p.map((g, i) => moreBars(g, q[i] ?? g));
  return {
    bottom: moreBars(a.bottom, b.bottom), top: moreBars(a.top, b.top),
    supportTop: each(a.supportTop, b.supportTop), spanBottom: each(a.spanBottom, b.spanBottom),
    ...(a.bent && b.bent ? { bent: each(a.bent, b.bent) } : {}),
    ...(a.stirrups && b.stirrups ? { stirrups: a.stirrups.map((s, i) => moreStirrups(s, b.stirrups![i] ?? s)) } : {}),
  };
}

const joinSlab = (a: SlabAdopted, b: SlabAdopted): SlabAdopted =>
  ({ bottomX: moreMesh(a.bottomX, b.bottomX), bottomY: moreMesh(a.bottomY, b.bottomY), topX: moreMesh(a.topX, b.topX), topY: moreMesh(a.topY, b.topY) });

function joinFooting(a: FootingAdopted, b: FootingAdopted): FootingAdopted {
  const dowels = a.dowels && b.dowels ? moreBars(a.dowels, b.dowels) : a.dowels ?? b.dowels;
  return {
    B: Math.max(a.B, b.B), L: Math.max(a.L, b.L), h: Math.max(a.h, b.h), ex: 0, ey: 0,
    x: moreMesh<FootingMesh>(a.x, b.x), y: moreMesh<FootingMesh>(a.y, b.y), ...(dowels ? { dowels } : {}),
  };
}

/** The arrangement with no less than either in any of its parts. */
export function joinBars(family: UnifyFamily, a: Adopted, b: Adopted): Adopted {
  switch (family) {
    case 'column': return joinColumn(a as ColumnAdopted, b as ColumnAdopted);
    case 'line': return joinLine(a as LineAdopted, b as LineAdopted);
    case 'slab': return joinSlab(a as SlabAdopted, b as SlabAdopted);
    case 'footing': return joinFooting(a as FootingAdopted, b as FootingAdopted);
  }
}

const canonical = (v: unknown): unknown => (Array.isArray(v) ? v.map(canonical)
  : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([p], [q]) => (p < q ? -1 : 1)).map(([k, x]) => [k, canonical(x)])) : v);
/** Two members with the same one have the same bars. */
export const barsKey = (a: Adopted): string => JSON.stringify(canonical(a));

const columnKg = (r: ColumnRow) => (x: Adopted): number => {
  const a = x as ColumnAdopted, i = a.inner;
  if (a.ring) return a.ring * kgPerM(a.corner) * r.length + kgPerM(a.tieDia) * Math.PI * (r.b - 2 * r.cover) * (r.length / a.tieSpacing);
  const main = 4 * kgPerM(a.corner) + 2 * a.nx * kgPerM(a.dx) + 2 * a.ny * kgPerM(a.dy) + (i ? 2 * (i.nx + i.ny) * (i.rows ?? 1) * kgPerM(i.dia) : 0);
  return main * r.length + kgPerM(a.tieDia) * 2 * (r.b + r.h) * (r.length / a.tieSpacing);
};
const lineKg = (r: LineLayout) => (x: Adopted): number => {
  const a = x as LineAdopted, w = (g: BarGroup) => g.count * kgPerM(g.dia);
  const span = (i: number) => (r.spans[i] ? r.spans[i]!.x1 - r.spans[i]!.x0 : 0);
  return (w(a.bottom) + w(a.top)) * r.length
    + a.supportTop.reduce((s, g, i) => s + w(g) * 0.3 * (span(i - 1) + span(i)), 0)
    + a.spanBottom.reduce((s, g, i) => s + w(g) * 0.7 * span(i), 0)
    + (a.bent ?? []).reduce((s, g, i) => s + w(g) * 1.2 * span(i), 0)
    + (a.stirrups ?? []).reduce((s, e, i) => s + kgPerM(e.dia) * (e.legs * (r.spans[i]?.h ?? 0) + 2 * (r.spans[i]?.b ?? 0)) * (span(i) / e.spacing), 0);
};
const slabKg = (r: SlabRow) => (x: Adopted): number => {
  const a = x as SlabAdopted;
  return [a.bottomX, a.bottomY, a.topX, a.topY].reduce((s, m) => s + kgPerM(m.dia) / m.spacing, 0) * r.lx * r.ly;
};
const footingKg = (x: Adopted): number => {
  const a = x as FootingAdopted;
  return a.B * a.L * (kgPerM(a.x.dia) / a.x.spacing + kgPerM(a.y.dia) / a.y.spacing) + a.B * a.L * a.h * CONCRETE_KG + (a.dowels ? a.dowels.count * kgPerM(a.dowels.dia) : 0);
};

/** A footing of its own, centred under its column: the kind that can be cast like another. */
const alone = (r: FootingRow): boolean => {
  const { B, L, h, ex, ey, x, y, dowels, ...rest } = r.adopted;
  return ex === 0 && ey === 0 && !r.demand.pier && !r.uncovered && !r.edge && !r.combined && !x.bands && !y.bands && Object.values(rest).every((v) => v === undefined);
};

/** The members that can share their bars: designed, verified (unless `any`), and not set by hand. */
export function unifyItems(rows: UnifyRows, edited: ReadonlySet<string>, families: readonly UnifyFamily[] = UNIFY_FAMILIES, any = false): UnifyItem[] {
  const free = (r: { key: string; status: LineLayout['status'] }) => (any || verifies(r.status)) && !edited.has(r.key);
  const at = (level: string | undefined) => (level !== undefined ? { level } : {});
  const out: UnifyItem[] = [];
  if (families.includes('column')) for (const r of rows.column) {
    if (free(r) && !r.pier) out.push({ key: r.key, name: r.name, family: 'column', ...at(r.level), set: `column|${r.level ?? ''}|${r.demand.round ? `⌀${cm(r.b)}${r.adopted.spiral ? 'S' : ''}` : `${cm(r.b)}x${cm(r.h)}`}|${near(r.length)}`, own: r.adopted, cost: columnKg(r) });
  }
  if (families.includes('line')) for (const r of rows.line) {
    if (!free(r) || r.adopted.cuts) continue;
    const spans = r.spans.map((s) => `${cm(s.b)}x${cm(s.h)}:${near(s.x1 - s.x0)}`).join(',');
    out.push({ key: r.key, name: r.name, family: 'line', ...at(r.level), set: `line|${spans}|${r.adopted.bent ? 'bent' : ''}|${r.adopted.stirrups ? '' : 'plain'}`, own: r.adopted, cost: lineKg(r) });
  }
  if (families.includes('slab')) for (const r of rows.slab) {
    if (free(r) && !r.ribs?.length) out.push({ key: r.key, name: r.name, family: 'slab', ...at(r.level), set: `slab|${r.level ?? ''}|${cm(r.h)}`, own: r.adopted, cost: slabKg(r) });
  }
  if (families.includes('footing')) for (const r of rows.footing) {
    if (free(r) && alone(r)) out.push({ key: r.key, name: r.name, family: 'footing', ...at(r.level), set: `footing|${cm(r.demand.column?.b ?? 0)}x${cm(r.demand.column?.h ?? 0)}`, own: r.adopted, cost: footingKg });
  }
  return out;
}

const costOf = (items: readonly UnifyItem[], a: Adopted): number => items.reduce((s, it) => s + it.cost(a), 0);

/** The members of one set by the arrangement they take, while the whole costs no more than `extra` over each at its own. */
export function joinSet(items: readonly UnifyItem[], extra: number): UnifyType[] {
  const kinds = new Map<string, UnifyItem[]>();
  for (const it of items) { const k = barsKey(it.own); kinds.set(k, [...(kinds.get(k) ?? []), it]); }
  let types = [...kinds.values()].map((own) => ({ adopted: own[0]!.own, items: own, cost: costOf(own, own[0]!.own) }));
  const most = types.reduce((s, x) => s + x.cost, 0) * (1 + Math.min(MAX_UNIFY_EXTRA, Math.max(0, extra)));
  let total = types.reduce((s, x) => s + x.cost, 0);
  while (types.length > 1) {
    let best: { i: number; j: number; adopted: Adopted; items: UnifyItem[]; cost: number; more: number } | null = null;
    for (let i = 0; i < types.length; i++) for (let j = i + 1; j < types.length; j++) {
      const p = types[i]!, q = types[j]!;
      const adopted = joinBars(p.items[0]!.family, p.adopted, q.adopted), both = [...p.items, ...q.items], cost = costOf(both, adopted), more = cost - p.cost - q.cost;
      if (!best || more < best.more - 1e-9) best = { i, j, adopted, items: both, cost, more };
    }
    if (!best || total + best.more > most + 1e-9) break;
    const { i, j, adopted, items: both, cost, more } = best;
    types = [...types.filter((_, k) => k !== i && k !== j), { adopted, items: both, cost }];
    total += more;
  }
  const { family, set, level } = items[0]!;
  return types.map((x) => ({ family, set, ...(level !== undefined && x.items.every((it) => it.level === level) ? { level } : {}), adopted: x.adopted, items: x.items }));
}

/** Every member by the arrangement it would take, the members alone in theirs included. */
export function unifyTypes(items: readonly UnifyItem[], extra: number): UnifyType[] {
  const sets = new Map<string, UnifyItem[]>();
  for (const it of items) sets.set(it.set, [...(sets.get(it.set) ?? []), it]);
  return [...sets.values()].flatMap((own) => joinSet(own, extra));
}

/** The members whose bars a type changes. */
export const changedItems = (types: readonly UnifyType[]): UnifyItem[] =>
  types.flatMap((x) => { const k = barsKey(x.adopted); return x.items.filter((it) => barsKey(it.own) !== k); });

/** The members like the one at `key` whose bars are others, those set by hand left out: the ones it can give its own to. */
export function likeOthers(rows: UnifyRows, key: string, edited: ReadonlySet<string>): { own: Adopted; others: UnifyItem[] } | null {
  const items = unifyItems(rows, new Set([...edited].filter((k) => k !== key)), UNIFY_FAMILIES, true);
  const from = items.find((it) => it.key === key);
  if (!from) return null;
  const mine = barsKey(from.own);
  return { own: from.own, others: items.filter((it) => it.set === from.set && it.level === from.level && it.key !== key && barsKey(it.own) !== mine) };
}

/** How many arrangements the members have, each set's counted apart. */
export const kindsOf = (items: ReadonlyArray<{ set: string; adopted: Adopted }>): number => new Set(items.map((x) => `${x.set}|${barsKey(x.adopted)}`)).size;
