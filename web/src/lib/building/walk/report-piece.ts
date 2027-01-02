import type { SetSheet } from '../../sheets/sheet-set';
import { issuedSheets } from '../revisions/issued.svelte';
import { placeOfMark, sheetOf } from './place-of';
import { onPlace, planPlace, sheetPlace, type Place } from './places';
import { latest } from './plans';
import type { Mark, PlanVersion, Pt, WalkData } from './types';

const LEAST = 0.42, AIR = 1.7;
/** The part of a page to show round a mark, in widths of the page: all that was drawn round it, and never past the page's edges when it can be helped. */
export function pieceRound(at: Pt, ink: readonly Pt[], ratio: number, shape: number): { x: number; y: number; w: number } {
  const xs = [at.x, ...ink.map((p) => p.x)], ys = [at.y, ...ink.map((p) => p.y)], x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.min(Math.max(1, ratio / shape), Math.max(LEAST, (x1 - x0) * AIR, ((y1 - y0) * AIR) / shape)), put = (mid: number, size: number, all: number) => (size >= all ? (all - size) / 2 : Math.min(all - size, Math.max(0, mid - size / 2)));
  return { x: put((x0 + x1) / 2, w, 1), y: put((y0 + y1) / 2, w * shape, ratio), w };
}

type Tr = (key: string, params?: Record<string, string | number>) => string;
export interface PageOfMark { place: Place; at: Pt; name: string; version?: PlanVersion; sheet?: SetSheet }
/** The copy of its page a mark is shown on: today's when the mark is known to stand there, and if not the one it was put on. */
export function latestOrOwn(m: Mark, d: WalkData, tr: Tr): PageOfMark | null {
  const g = m.spot.page, plan = g?.on === 'plan' ? d.plans.find((p) => p.id === g.id) : undefined;
  if (plan) {
    const own = plan.versions.find((v) => v.id === g!.version), named = (v: PlanVersion) => [plan.number || plan.title, v.label].filter(Boolean).join(' · ');
    for (const v of [latest(plan), own]) { if (!v) continue; const place = planPlace(plan.id, v), on = onPlace(m.spot, place, d.plans); if (on?.held) return { place, at: on.at, name: named(v), version: v }; }
    return null;
  }
  const ref = placeOfMark(m, d);
  for (const at of [ref, g?.on === 'sheet' ? { kind: 'sheet' as const, n: g.id, id: g.version } : null]) {
    const sheet = at && at.kind !== 'plan' ? sheetOf(at, tr) : undefined;
    if (!at || !sheet || at.kind === 'plan') continue;
    const place = sheetPlace(sheet, at.kind === 'sheet' ? at.id : undefined), on = onPlace(m.spot, place, d.plans);
    if (on?.held) return { place, at: on.at, sheet, name: at.kind === 'sheet' ? `${at.n} · ${issuedSheets().issues.find((i) => i.id === at.id)?.code ?? ''}` : '' };
  }
  return null;
}
