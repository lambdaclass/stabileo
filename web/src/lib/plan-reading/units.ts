import type { PlanItem, PlanSheet } from './types';

export const PLAN_UNITS = ['m', 'cm', 'mm', 'ft', 'in'] as const;
export type PlanUnit = (typeof PLAN_UNITS)[number];

/** Metres in one unit of a drawing. */
export const UNIT_M: Readonly<Record<PlanUnit, number>> = { m: 1, cm: 0.01, mm: 0.001, ft: 0.3048, in: 0.0254 };

/** A door leaf, the radius of its swing: wide enough for every country's doors, narrow enough that no two units fit one drawing. */
const DOOR_M = [0.6, 1.25] as const;
const MIN_DOORS = 3;

/**
 * The unit a drawing's door swings say it is drawn in: the median radius of its quarter arcs is a
 * door's width, which lands in the door range in one unit only. Null with too few swings to tell.
 */
export function unitFromDoors(radii: readonly number[]): PlanUnit | null {
  const r = radii.filter((v) => v > 0 && Number.isFinite(v)).sort((a, b) => a - b);
  if (r.length < MIN_DOORS) return null;
  const med = r[Math.floor(r.length / 2)]!;
  const fits = PLAN_UNITS.filter((u) => med * UNIT_M[u] >= DOOR_M[0] && med * UNIT_M[u] <= DOOR_M[1]);
  return fits.length === 1 ? fits[0]! : null;
}

const pt = (p: readonly [number, number], f: number): [number, number] => [p[0] * f, p[1] * f];

function rescaleItem(i: PlanItem, f: number): PlanItem {
  if ('outline' in i) return { ...i, outline: i.outline.map((p) => pt(p, f)) };
  if (i.kind === 'column') return { ...i, at: pt(i.at, f), ...(i.bM ? { bM: i.bM * f } : {}), ...(i.hM ? { hM: i.hM * f } : {}) };
  if (i.kind === 'wall') return { ...i, a: pt(i.a, f), b: pt(i.b, f), ...(i.thicknessM ? { thicknessM: i.thicknessM * f } : {}) };
  return { ...i, a: pt(i.a, f), b: pt(i.b, f) } as PlanItem;
}

/**
 * A drawing read again in another unit: everything it holds, kept in metres, multiplied by the
 * ratio of the two units; a dimension keeps the value written on it.
 */
export function inUnit(sheet: PlanSheet, unit: PlanUnit): PlanSheet {
  const from = sheet.scale.unit ?? 'm';
  if (from === unit) return sheet;
  const f = UNIT_M[unit] / UNIT_M[from];
  const { suggestedUnit: _, ...scale } = sheet.scale;
  return {
    ...sheet,
    scale: { ...scale, unit },
    items: sheet.items.map((i) => rescaleItem(i, f)),
    source: { ...sheet.source, ...(sheet.source.lines ? { lines: sheet.source.lines.map((v) => v * f) } : {}) },
    flags: sheet.flags.map((fl) => (fl.text.startsWith('planRead.flag.unitSuggest') ? { ...fl, resolved: true } : fl)),
  };
}
