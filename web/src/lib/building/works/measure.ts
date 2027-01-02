import type { ArchitectureData } from '../../engine/architecture/architecture';
import { architecture } from '../../store/architecture';
import { modelStore } from '../../store/model.svelte';
import type { Building, BuildingElement } from '../building';
import { currentBuilding } from '../project';
import { takeoff } from '../quantities';
import { commitWorks, isDate, look, newId, nextNumber, stamp, today, withPerson, works, type By, type RecordProblem } from './records';
import { addDays, toBuild } from './schedule';
import { builtOn, concreteToBuild, inForce, isMeasure, statusOf } from './state';
import type { Measure, MeasureLine, MeasureUnit, WorksData } from './types';

export type HoldReason = 'low' | 'blocked' | 'void';
export interface Built { element: BuildingElement; on: string; hold: HoldReason | null }
export interface Period { from: string; to: string; number: number; built: Built[]; before: Map<string, number>; /** Measured before the sheets had their bars, which are owed. */ owed: BuildingElement[] }

/** Concrete is measured by its volume, other structure by its weight, and the trades by their area. */
export function measureOf(e: BuildingElement, weight: (e: BuildingElement) => number): { key: string; kind: string; type: string; unit: MeasureUnit; quantity: number } {
  const unit: MeasureUnit = concreteToBuild(e) ? 'volume' : e.source === 'structure' && !e.piece?.thickness ? 'force' : 'area';
  const type = (unit === 'volume' ? e.material : e.typeName || e.piece?.section) || '—';
  const quantity = unit === 'volume' ? e.volume : unit === 'force' ? weight(e) : e.area ?? (e.piece?.thickness ? e.volume / e.piece.thickness : 0);
  return { key: `${e.kind}|${type}|${unit}`, kind: e.kind, type, unit, quantity };
}
const weigher = (b: Building, a: ArchitectureData) => (e: BuildingElement): number => takeoff({ ...b, elements: [e] }, a, (id) => modelStore.materials.get(id)?.rho)[0]?.weight ?? 0;

const measures = (d: WorksData): Measure[] => inForce(d.records, d.withdrawn).filter(isMeasure).sort((x, y) => x.to.localeCompare(y.to));

function barsOwed(past: readonly Measure[], d: WorksData, b: Building): BuildingElement[] {
  const counted = new Set(past.flatMap((m) => m.bars ?? [])), kg = d.steel?.kg ?? {};
  return [...new Set(past.flatMap((m) => m.elements.map((e) => e.uid)))].filter((u) => !counted.has(u) && kg[u]).flatMap((u) => b.byUid.get(u) ?? []);
}

/** What a period that ends on `to` would measure: all that is built by then and no measure in force has yet, with what gives reason to hold it back. */
export function periodTo(to: string, d: WorksData, b: Building): Period {
  const past = measures(d), last = past[past.length - 1], done = new Set(past.flatMap((m) => m.elements.map((e) => e.uid)));
  const built = toBuild(b).filter((e) => !done.has(e.uid)).flatMap((element): Built[] => {
    const s = statusOf(element.uid, d, b, to), on = builtOn(s);
    if (!on || on > to) return [];
    return [{ element, on, hold: s.state === 'low' ? 'low' : s.blocked ? 'blocked' : s.samples.some((x) => x.status.state === 'void') ? 'void' : null }];
  });
  const first = [...built.map((x) => x.on)].sort()[0], before = new Map<string, number>();
  for (const m of past) for (const l of m.lines) before.set(l.key, (before.get(l.key) ?? 0) + l.now);
  return { from: last ? addDays(last.to, 1) : first ?? to, to, number: nextNumber(['measure'], d), built, before, owed: barsOwed(past, d, b) };
}

/** The sheet's lines: what the project has of each item, what was measured before and what these elements add. */
export function linesOf(chosen: readonly BuildingElement[], before: ReadonlyMap<string, number>, b: Building, a: ArchitectureData = architecture(), owed: readonly BuildingElement[] = []): MeasureLine[] {
  const kg = works().steel?.kg ?? {}, weight = weigher(b, a), lines = new Map<string, MeasureLine>(), mine = new Set(chosen.map((e) => e.uid)), due = new Set([...mine, ...owed.map((e) => e.uid)]);
  for (const e of toBuild(b)) {
    const m = measureOf(e, weight), l = lines.get(m.key) ?? { key: m.key, kind: m.kind, type: m.type, unit: m.unit, total: 0, before: before.get(m.key) ?? 0, now: 0 };
    l.total += m.quantity; if (mine.has(e.uid)) l.now += m.quantity; lines.set(m.key, l);
    const bars = kg[e.uid];
    if (bars) { const key = `bars|${e.kind}|mass`, s = lines.get(key) ?? { key, kind: 'bars', type: e.kind, unit: 'mass' as const, total: 0, before: before.get(key) ?? 0, now: 0 }; s.total += bars; if (due.has(e.uid)) s.now += bars; lines.set(key, s); }
  }
  for (const [key, q] of before) if (!lines.has(key)) { const [kind, type, unit] = key.split('|') as [string, string, MeasureUnit]; lines.set(key, { key, kind, type, unit, total: 0, before: q, now: 0 }); }
  return [...lines.values()].filter((l) => l.total + l.before > 1e-9).sort((x, y) => x.kind.localeCompare(y.kind) || x.type.localeCompare(y.type));
}

export function recordMeasure(o: { to: string; held: ReadonlyMap<string, string>; note?: string }, by: By): { id: string } | { problem: RecordProblem } {
  const d = works(), b = currentBuilding();
  if (!by.name.trim()) return { problem: 'by' };
  if (!isDate(o.to)) return { problem: 'date' };
  if (o.to > today()) return { problem: 'future' };
  const p = periodTo(o.to, d, b);
  if (p.to < p.from) return { problem: 'period' };
  const chosen = p.built.filter((x) => !o.held.has(x.element.uid)).map((x) => x.element), held = p.built.filter((x) => o.held.has(x.element.uid));
  if (held.some((x) => !o.held.get(x.element.uid)!.trim())) return { problem: 'reason' };
  const m: Measure = { id: newId('m'), kind: 'measure', number: p.number, ...stamp(by), date: p.to, from: p.from, to: p.to, elements: look(chosen.map((e) => e.uid)), lines: linesOf(chosen, p.before, b, architecture(), p.owed), ...((l) => (l.length ? { bars: l } : {}))([...chosen, ...p.owed].map((e) => e.uid).filter((u) => d.steel?.kg[u])), held: held.map((x) => ({ uid: x.element.uid, mark: x.element.mark, kind: x.element.kind, reason: o.held.get(x.element.uid)!.trim() })), ...(o.note?.trim() ? { note: o.note.trim() } : {}) };
  commitWorks({ records: [...d.records, m], people: withPerson(d, by) });
  return { id: m.id };
}

/** The concrete elements of a measurement that have no bars kept: their steel would be missing from the sheet. */
export const withoutBars = (chosen: readonly BuildingElement[]): BuildingElement[] => { const kg = works().steel?.kg ?? {}; return chosen.filter((e) => concreteToBuild(e) && !kg[e.uid]); };
