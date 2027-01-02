import type { Building } from '../building';
import type { SiteData } from '../../engine/site/phases';
import { addDays, scheduleOf, type PhaseRow } from '../works/schedule';
import { concreteToBuild, inForce, isPour } from '../works/state';
import type { WorksData } from '../works/types';
import { dueOn, givenTo, isLate, isPending, openWalk, stateOf } from './marks';
import { emptyWalk, type Mark, type WalkData } from './types';

/** What of a walk, or of every walk, goes to who has to fix it. An open walk is still being written and waits. */
export function marksToSend(d: WalkData, o: { walkId?: string; to?: string }): Mark[] {
  const open = openWalk(d)?.id;
  return d.marks.filter((m) => m.kind !== 'progress' && m.walkId !== open && (o.walkId ? m.walkId === o.walkId && stateOf(m) !== 'void' : isPending(m)) && (!o.to || givenTo(m) === o.to))
    .sort((a, b) => givenTo(a).localeCompare(givenTo(b)) || (dueOn(a) || '9').localeCompare(dueOn(b) || '9') || a.number - b.number);
}
export const countsOf = (marks: readonly Mark[], on: string) => ({ open: marks.filter((m) => stateOf(m) === 'open').length, late: marks.filter((m) => isLate(m, on)).length, fixed: marks.filter((m) => stateOf(m) === 'fixed').length });

export interface ProgressReport {
  concrete: { now: number; before: number } | null; levels: Array<{ name: string; now: number; before: number }>;
  pours: number; volume: number;
  plan: { done: number; planned: number; expected: string; agreed: string | null } | null;
  phases: PhaseRow[]; next: PhaseRow[]; photos: Mark[];
  marks: { open: number; late: number; fixed: number; closed: number };
}
/** The day here of a moment, and a day as it is. */
export const dayOf = (iso: string): string => { if (iso.length <= 10) return iso; const d = new Date(iso); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-'); };
const AHEAD = 14;
/** The works between two days, both counted, as they stood on the last. */
export function progressBetween(from: string, until: string, d: WorksData, site: SiteData, b: Building): ProgressReport {
  const pours = inForce(d.records, d.withdrawn).filter(isPour), by = (day: string) => new Set(pours.filter((p) => p.date <= day).flatMap((p) => p.elements.map((e) => e.uid)));
  const now = by(until), before = by(addDays(from, -1)), es = b.elements.filter(concreteToBuild), sum = (l: typeof es, of?: Set<string>) => l.reduce((s, e) => s + (!of || of.has(e.uid) ? e.volume : 0), 0);
  const part = (l: typeof es) => { const all = sum(l); return { now: sum(l, now) / all, before: sum(l, before) / all }; };
  const levels = b.levels.flatMap((l) => { const mine = es.filter((e) => e.levelId === l.id); return sum(mine) > 0 ? [{ name: l.name, ...part(mine) }] : []; }).reverse();
  const plan = scheduleOf(site, d, b, until), walk = d.walk ?? emptyWalk(), open = openWalk(walk)?.id, said = walk.marks.filter((m) => m.walkId !== open && dayOf(m.at) <= until);
  const within = (iso: string) => dayOf(iso) >= from && dayOf(iso) <= until, asOf = said.map((m) => ({ ...m, notes: m.notes.filter((n) => dayOf(n.at) <= until) })), asked = asOf.filter((m) => m.kind !== 'progress');
  const rows = plan?.rows ?? [], mine = pours.filter((p) => within(p.date));
  return {
    concrete: sum(es) > 0 ? part(es) : null, levels,
    pours: mine.length, volume: sum(es.filter((e) => now.has(e.uid) && !before.has(e.uid))),
    plan: plan && { done: plan.done, planned: plan.planned, expected: plan.expected, agreed: plan.agreedEnd },
    phases: rows.filter((r) => r.state === 'running' || r.state === 'late' || (r.finished !== null && within(r.finished))),
    next: rows.filter((r) => r.state === 'waiting' && r.phase.start <= addDays(until, AHEAD)),
    photos: asOf.filter((m) => m.kind === 'progress' && stateOf(m) !== 'void' && within(m.at)),
    marks: { ...countsOf(asked, until), closed: asked.filter((m) => stateOf(m) === 'closed' && within(m.notes.findLast((n) => n.state === 'closed')!.at)).length },
  };
}
