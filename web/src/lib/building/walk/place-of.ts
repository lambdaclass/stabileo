import { issuedSheets } from '../revisions/issued.svelte';
import { buildingSheets } from '../sheets';
import { inForceSheets, issuedSheet } from '../revisions/issue';
import type { SetSheet } from '../../sheets/sheet-set';
import type { PlaceRef } from '../works/ui.svelte';
import { drawingOf } from './places';
import type { Mark, WalkData } from './types';

/** The page to see a mark on: today's copy of the one it was put on. */
export function placeOfMark(m: Mark, d: WalkData): PlaceRef | null {
  const g = m.spot.page;
  if (g?.on === 'plan' && d.plans.some((p) => p.id === g.id)) return { kind: 'plan', id: g.id };
  if (g?.on === 'sheet') {
    const now = inForceSheets().get(g.id)?.issue ?? issuedSheets().issues.find((i) => i.id === g.version);
    if (now) return { kind: 'sheet', n: g.id, id: now.id };
  }
  const key = drawingOf(m.spot, d.plans)?.key ?? '';
  return key.startsWith('plan:') ? { kind: 'level', id: key.slice(5) } : null;
}

type Tr = (key: string, params?: Record<string, string | number>) => string;
/** The sheet a place shows when it is one of the building's own: a copy as it was issued, or the level as it is now. */
export function sheetOf(at: PlaceRef, tr: Tr): SetSheet | undefined {
  if (at.kind === 'level') return buildingSheets({ items: [`plan:${at.id}`], format: 'A3', scale: 0, dimensions: true }, tr).find((s) => s.views?.length);
  if (at.kind !== 'sheet') return undefined;
  const copies = issuedSheets().issues.filter((i) => i.sheets.some((s) => s.number === at.n)), issue = copies.find((i) => i.id === at.id) ?? copies.at(-1);
  return issue && issuedSheet(issue, issue.sheets.find((s) => s.number === at.n)!, tr);
}
