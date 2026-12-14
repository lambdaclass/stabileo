/** Edits of a plan reading, each a pure function from one reading to the next. */
import { scaleFromDimensions, scaleFromTwoPoints } from './geometry';
import type { PlanItem, PlanLevel, PlanReading, PlanSheet, Pt } from './types';

let counter = 0;
/** A fresh id; unique within a session and readable in a file. */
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

/** Items gone, and the flags about them closed: nothing is left to answer about what is not there. */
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

/** The scale by two points and their distance; a scale taken from the dimensions keeps their spread. */
export function calibrate(r: PlanReading, sheetId: string, a: Pt, b: Pt, distanceM: number): PlanReading {
  const k = scaleFromTwoPoints(a, b, distanceM);
  if (k === null) return r;
  return onSheet(r, sheetId, (s) => {
    const dims = s.items.filter((i) => i.kind === 'dimension');
    const check = scaleFromDimensions(dims);
    const spread = check ? Math.abs(check.metresPerUnit / k - 1) : undefined;
    return { ...s, scale: { metresPerUnit: k, by: 'twoPoints', points: [a, b], distanceM, ...(spread !== undefined ? { spread } : {}) } };
  });
}

export function setLevels(r: PlanReading, levels: PlanLevel[]): PlanReading {
  return { ...r, levels };
}

export function setSheet(r: PlanReading, sheetId: string, change: Partial<Pick<PlanSheet, 'name' | 'role'>>): PlanReading {
  return onSheet(r, sheetId, (s) => ({ ...s, ...change }));
}

/** What still keeps the reading from being confirmed, as i18n keys with their sheet. */
export function blockers(r: PlanReading): Array<{ key: string; sheetId?: string }> {
  const out: Array<{ key: string; sheetId?: string }> = [];
  const plans = r.sheets.filter((s) => s.role === 'plan');
  if (!plans.length) out.push({ key: 'planRead.block.noPlan' });
  for (const s of plans) if (s.scale.metresPerUnit === null) out.push({ key: 'planRead.block.noScale', sheetId: s.id });
  if (!r.levels.length) out.push({ key: 'planRead.block.noLevels' });
  for (const l of r.levels) if (!l.sheetId || !r.sheets.some((s) => s.id === l.sheetId)) out.push({ key: 'planRead.block.levelWithoutSheet' });
  return out;
}

export function confirm(r: PlanReading, atIso: string): PlanReading {
  return { ...r, stage: 'confirmed', confirmedAt: atIso };
}

/** Back to review after a confirmation: the structure built on it stays until it is built again. */
export function reopen(r: PlanReading): PlanReading {
  const { confirmedAt: _, ...rest } = r;
  return { ...rest, stage: 'review' };
}
