import { issuedSheets } from '../revisions/issued.svelte';
import { inForceSheets } from '../revisions/issue';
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
