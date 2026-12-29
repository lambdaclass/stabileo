import { alignReading, alignmentUnchecked } from './align';
import { scaleFromDimensions, scaleFromTwoPoints } from './geometry';
import { inUnit, type PlanUnit } from './units';
import type { PlanItem, PlanLevel, PlanReading, PlanSheet, Pt, SheetAlign } from './types';

let counter = 0;
export const newId = (prefix: string): string => `${prefix}${Date.now().toString(36)}${(counter++).toString(36)}`;

const onSheet = (r: PlanReading, sheetId: string, fn: (s: PlanSheet) => PlanSheet): PlanReading => ({
  ...r, sheets: r.sheets.map((s) => (s.id === sheetId ? fn(s) : s)),
});

export function updateItem(r: PlanReading, sheetId: string, id: string, change: Partial<PlanItem>): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, items: s.items.map((i) => (i.id === id ? ({ ...i, ...change, source: 'user' } as PlanItem) : i)) }));
}

export function addItem(r: PlanReading, sheetId: string, item: PlanItem): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, items: [...s.items, item] }));
}

export function deleteItems(r: PlanReading, sheetId: string, ids: readonly string[]): PlanReading {
  const gone = new Set(ids);
  return onSheet(r, sheetId, (s) => ({
    ...s,
    items: s.items.filter((i) => !gone.has(i.id)),
    flags: s.flags.map((f) => (f.itemIds.length && f.itemIds.every((x) => gone.has(x)) ? { ...f, resolved: true } : f)),
  }));
}

export function moveVertex(r: PlanReading, sheetId: string, id: string, index: number, to: Pt): PlanReading {
  return onSheet(r, sheetId, (s) => ({
    ...s,
    items: s.items.map((i) => {
      if (i.id !== id) return i;
      if ('outline' in i) return { ...i, outline: i.outline.map((p, k) => (k === index ? to : p)), source: 'user' };
      if ('a' in i) return { ...i, ...(index === 0 ? { a: to } : { b: to }), source: 'user' };
      if (i.kind === 'column') return { ...i, at: to, source: 'user' };
      return i;
    }),
  }));
}

export function resolveFlag(r: PlanReading, sheetId: string, flagId: string): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, flags: s.flags.map((f) => (f.id === flagId ? { ...f, resolved: true } : f)) }));
}

export function calibrate(r: PlanReading, sheetId: string, a: Pt, b: Pt, distanceM: number): PlanReading {
  const k = scaleFromTwoPoints(a, b, distanceM);
  if (k === null) return r;
  return alignReading(onSheet(r, sheetId, (s) => {
    const dims = s.items.filter((i) => i.kind === 'dimension');
    const check = scaleFromDimensions(dims);
    const spread = check ? Math.abs(check.metresPerUnit / k - 1) : undefined;
    return { ...s, scale: { metresPerUnit: k, by: 'twoPoints', points: [a, b], distanceM, ...(spread !== undefined ? { spread } : {}) } };
  }), { only: sheetId });
}

export function setLevels(r: PlanReading, levels: PlanLevel[]): PlanReading {
  return alignReading({ ...r, levels });
}

/** The drawing's own layers to leave off screen. */
export function setHiddenLayers(r: PlanReading, sheetId: string, hidden: string[]): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, source: { ...s.source, hiddenLayers: hidden } }));
}

/** A drawing read in the unit the engineer says it is drawn in, and placed again. */
export function setUnit(r: PlanReading, sheetId: string, unit: PlanUnit): PlanReading {
  return alignReading(onSheet(r, sheetId, (s) => inUnit(s, unit)), { only: sheetId });
}

/** The engineer's own placement of a sheet over the reference: kept as theirs from then on. */
export function placeSheet(r: PlanReading, sheetId: string, place: Pick<SheetAlign, 'dx' | 'dy' | 'quarter'>): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, align: { ...place, by: 'user', score: s.align?.score ?? 0, sure: true, checked: true } }));
}

/** The placement found, looked at and kept as it is. */
export function keepPlacement(r: PlanReading, sheetId: string): PlanReading {
  return onSheet(r, sheetId, (s) => (s.align ? { ...s, align: { ...s.align, checked: true } } : s));
}

/** The placement looked for again: of one sheet, or of every one the engineer did not place. */
export function placeAgain(r: PlanReading, sheetId?: string): PlanReading {
  return sheetId ? alignReading(r, { only: sheetId }) : alignReading(r, { all: true });
}

/** A sheet that stops being a plan (a section, a site plan) takes its levels with it: no floor is read off it. */
export function setSheet(r: PlanReading, sheetId: string, change: Partial<Pick<PlanSheet, 'name' | 'role'>>): PlanReading {
  const next = onSheet(r, sheetId, (s) => ({ ...s, ...change }));
  const floorless = change.role !== undefined && change.role !== 'plan' && change.role !== 'structure';
  return floorless ? { ...next, levels: next.levels.filter((l) => l.sheetId !== sheetId) } : next;
}

export function blockers(r: PlanReading): Array<{ key: string; sheetId?: string }> {
  const out: Array<{ key: string; sheetId?: string }> = [];
  const used = new Set(r.levels.map((l) => l.sheetId));
  if (!r.sheets.some((s) => s.role === 'plan' || used.has(s.id))) out.push({ key: 'planRead.block.noPlan' });
  for (const s of r.sheets) if ((s.role === 'plan' || used.has(s.id)) && s.scale.metresPerUnit === null) out.push({ key: 'planRead.block.noScale', sheetId: s.id });
  if (!r.levels.length) out.push({ key: 'planRead.block.noLevels' });
  for (const l of r.levels) if (!l.sheetId || !r.sheets.some((s) => s.id === l.sheetId)) out.push({ key: 'planRead.block.levelWithoutSheet' });
  for (const s of alignmentUnchecked(r)) out.push({ key: 'planRead.block.alignCheck', sheetId: s.id });
  // A file of the batch that could not be read leaves the reading partial until the engineer settles its flag.
  for (const s of r.sheets) if (s.flags.some((f) => !f.resolved && f.text.startsWith('planRead.flag.unreadable'))) out.push({ key: 'planRead.block.unreadable', sheetId: s.id });
  return out;
}

export function confirm(r: PlanReading, atIso: string): PlanReading {
  return { ...r, stage: 'confirmed', confirmedAt: atIso };
}

export function reopen(r: PlanReading): PlanReading {
  const { confirmedAt: _, ...rest } = r;
  return { ...rest, stage: 'review' };
}
