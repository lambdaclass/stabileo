import { phaseEnd, phasesByLevel, type Phase, type SiteData, type SiteMember } from '../../engine/site/phases';
import { levels } from '../../store/architecture';
import { patchOwnDesignData } from '../../store/design-data';
import { modelStore } from '../../store/model.svelte';
import { siteData, siteMembers } from '../../store/site.svelte';
import type { Building, BuildingElement } from '../building';
import { commitArchitecture, currentBuilding } from '../project';
import { commitWorks, isDate, newId, today, withPerson, works, type By, type RecordProblem } from './records';
import { builtOn, inForce, isProgress, startedOn, statusOf } from './state';
import { daysBetween } from './strength';
import type { Progress, WorksData } from './types';

export const addDays = (iso: string, n: number): string => new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** What the site builds: everything but the rooms, and the doors and windows, which go with their wall. */
export const toBuild = (b: Building): BuildingElement[] => b.elements.filter((e) => e.kind !== 'room' && !e.opening);

/**
 * The phases are PRO's own (`engine/site/phases.ts`), so the two never say different things. There an
 * element of the structure goes by the model's keys; one of the architecture goes here by `b:<identity>`,
 * which PRO passes over.
 */
const ownKey = (uid: string) => `b:${uid}`;
const modelKeys = (e: BuildingElement): string[] => (e.piece ? [e.piece.ref.split('@')[0]!, ...e.piece.elements.map((i) => `e${i}`), ...e.piece.shells] : []);

export function phaseIdOf(e: BuildingElement, assign: SiteData['assign']): string | undefined {
  for (const k of [ownKey(e.uid), ...modelKeys(e)]) if (assign[k]) return assign[k];
  return undefined;
}

/** The keys that put an element in a phase, as PRO reads them. */
function keysFor(e: BuildingElement, members: ReadonlySet<string>): string[] {
  const all = modelKeys(e), whole = all.find((k) => members.has(k) && /^[gf]/.test(k));
  const keys = whole ? [whole] : all.filter((k) => members.has(k));
  return keys.length ? keys : [ownKey(e.uid)];
}

const commit = (next: Partial<SiteData>) => modelStore.batchViews(() => patchOwnDesignData({ site: { ...siteData(), ...next } }));

/** Puts elements in a phase, or in none; an element is in one at most. */
export function assignTo(uids: readonly string[], phaseId: string | null): void {
  const b = currentBuilding(), members = new Set(siteMembers().map((m) => m.key)), assign = { ...siteData().assign };
  for (const u of uids) {
    const e = b.byUid.get(u);
    if (!e) continue;
    for (const k of [ownKey(u), ...modelKeys(e)]) delete assign[k];
    if (phaseId) for (const k of keysFor(e, members)) assign[k] = phaseId;
  }
  modelStore.batchViews(() => { commitArchitecture({}); commit({ assign }); });
}

/** What PRO phases, and with it the elements of the structure it has no key for yet, as a slab before it is meshed. */
function membersToPhase(b: Building): SiteMember[] {
  const members = siteMembers(), keys = new Set(members.map((m) => m.key)), z = (id: string | undefined, or: number) => b.levels.find((l) => l.id === id)?.z ?? or;
  return [...members, ...b.elements.filter((e) => e.source === 'structure' && !e.opening && e.box && !modelKeys(e).some((k) => keys.has(k))).map((e): SiteMember => {
    const kind = e.kind === 'footing' ? 'foundation' : ['column', 'wall', 'brace'].includes(e.kind) ? 'vertical' : 'horizontal';
    return { key: ownKey(e.uid), kind, zBottom: z(e.levelId, e.box![2]), zTop: kind === 'vertical' ? z(e.topLevelId, e.box![5]) : z(e.levelId, e.box![5]) };
  })];
}

type Tr = (key: string, params?: Record<string, string | number>) => string;

/** The usual sequence: the structure level by level as PRO proposes it, then the walls, the floors and the roofs. It replaces the phases there were. */
export function proposePhases(start: string, days: number, tr: Tr): Phase[] {
  const b = currentBuilding(), r = phasesByLevel(levels(), membersToPhase(b), start, days), assign: SiteData['assign'] = { ...r.assign };
  const phases: Phase[] = r.phases.map(({ nameKey, params, ...p }) => ({ ...p, name: tr(nameKey, params) }));
  const from = phases.length ? phaseEnd(phases[phases.length - 1]!) : start, added: Phase[] = [];
  const put = (name: string, list: readonly BuildingElement[]) => {
    if (!list.length) return;
    const p: Phase = { id: `pa${added.length + 1}`, name, start: addDays(from, added.length * days), days };
    added.push(p); for (const e of list) assign[ownKey(e.uid)] = p.id;
  };
  const own = b.elements.filter((e) => e.source === 'architecture' && !e.opening);
  for (const l of b.levels) put(tr('works.phase.walls', { level: l.name }), own.filter((e) => e.kind === 'wall' && e.levelId === l.id));
  put(tr('works.phase.roof'), own.filter((e) => e.kind === 'roof'));
  for (const l of b.levels) put(tr('works.phase.floors', { level: l.name }), own.filter((e) => (e.kind === 'floor' || e.kind === 'ceiling') && e.levelId === l.id));
  modelStore.batchViews(() => { commitArchitecture({}); commit({ phases: [...phases, ...added], assign }); });
  return [...phases, ...added];
}

export type PhaseProblem = 'text' | 'date' | 'days';
export function phaseProblem(p: Omit<Phase, 'id'>): PhaseProblem | null {
  if (!p.name.trim()) return 'text';
  if (!isDate(p.start)) return 'date';
  return Number.isInteger(p.days) && p.days >= 1 && p.days <= 3650 ? null : 'days';
}
/** Saves a phase, new when it has no `id`. With `follow`, those that start at its end or later move as much as its end does. */
export function putPhase(p: Omit<Phase, 'id'> & { id?: string }, follow = false): { id: string } | { problem: PhaseProblem } {
  const problem = phaseProblem(p), s = siteData(), was = s.phases.find((x) => x.id === p.id);
  if (problem) return { problem };
  const next: Phase = { ...was, id: was?.id ?? newId('e'), name: p.name.trim(), start: p.start, days: p.days };
  const moved = was && follow ? daysBetween(phaseEnd(was), phaseEnd(next)) : 0;
  commit({ phases: was ? s.phases.map((x) => (x.id === next.id ? next : moved && x.start >= phaseEnd(was) ? { ...x, start: addDays(x.start, moved) } : x)) : [...s.phases, next] });
  return { id: next.id };
}
export function dropPhase(id: string): void {
  const s = siteData();
  commit({ phases: s.phases.filter((x) => x.id !== id), assign: Object.fromEntries(Object.entries(s.assign).filter(([, v]) => v !== id)) });
}

/** Keeps the phases as agreed, to compare with from now on. */
export function setBaseline(by: By): RecordProblem | null {
  if (!by.name.trim()) return 'by';
  commitWorks({ baseline: { at: new Date().toISOString(), by: by.name.trim(), phases: siteData().phases.map((p) => ({ ...p })) }, people: withPerson(works(), by) });
  return null;
}

export type PhaseState = 'waiting' | 'running' | 'done' | 'late';
export interface PhaseRow {
  phase: Phase; end: string; agreed?: { start: string; end: string };
  uids: string[]; built: number; /** 0 to 1: of its volume, or of its elements when one of them has none. */ done: number;
  started: string | null; finished: string | null; state: PhaseState;
  /** Days past its start not begun, or past its end not finished. */ lateDays: number;
  /** When it would end at its planned pace from today, after the ones it follows in the plan. */ expected: string; /** Days its end moves because of them or of itself. */ slip: number;
}
export interface Schedule {
  rows: PhaseRow[]; loose: string[]; start: string; end: string; expected: string; agreedEnd: string | null;
  planned: number; done: number;
  curve: Array<{ date: string; planned: number; done: number | null }>;
}

const share = (p: Phase, date: string): number => Math.min(1, Math.max(0, daysBetween(p.start, date) / p.days));
const later = (a: string, b: string) => (a > b ? a : b);
const MAX_POINTS = 80;

/** The phases against the records as of a day. Every phase weighs its days. */
export function scheduleOf(site: SiteData, d: WorksData, b: Building, now: string): Schedule | null {
  if (!site.phases.length) return null;
  const all = toBuild(b), at = new Map<string, BuildingElement[]>(), loose: string[] = [];
  for (const e of all) { const id = phaseIdOf(e, site.assign); if (id && site.phases.some((p) => p.id === id)) at.set(id, [...(at.get(id) ?? []), e]); else loose.push(e.uid); }
  const whole = inForce(d.records, d.withdrawn).filter(isProgress).filter((r) => r.phaseId);
  const dated = new Map<string, Array<{ date: string; part: number }>>();
  const rows = site.phases.map((phase): PhaseRow => {
    const es = at.get(phase.id) ?? [], end = phaseEnd(phase), agreed = d.baseline?.phases.find((p) => p.id === phase.id);
    const byVolume = es.length > 0 && es.every((e) => e.volume > 1e-9), total = byVolume ? es.reduce((s, e) => s + e.volume, 0) : es.length;
    const status = es.map((e) => statusOf(e.uid, d, b, now)), parts: Array<{ date: string; part: number }> = [], begun: string[] = [];
    es.forEach((e, i) => { const on = builtOn(status[i]!), from = startedOn(status[i]!); if (on && on <= now) parts.push({ date: on, part: (byVolume ? e.volume : 1) / total }); if (from && from <= now) begun.push(from); });
    const own: Progress[] = es.length ? [] : whole.filter((r) => r.phaseId === phase.id && r.date <= now).sort((x, y) => x.date.localeCompare(y.date));
    for (const r of own) begun.push(r.date);
    if (own[own.length - 1]?.state === 'done') parts.push({ date: own[own.length - 1]!.date, part: 1 });
    dated.set(phase.id, parts);
    const complete = es.length ? parts.length === es.length : parts.length > 0, done = complete ? 1 : parts.reduce((s, x) => s + x.part, 0);
    const started = begun.sort()[0] ?? null, finished = complete ? parts.map((x) => x.date).sort().at(-1)! : null;
    const lateDays = complete ? 0 : Math.max(0, daysBetween(end, now), started ? 0 : daysBetween(phase.start, now));
    return { phase, end, ...(agreed ? { agreed: { start: agreed.start, end: phaseEnd(agreed) } } : {}), uids: es.map((e) => e.uid), built: parts.length, done, started, finished, state: complete ? 'done' : lateDays > 0 ? 'late' : started ? 'running' : 'waiting', lateDays, expected: complete ? finished! : end, slip: 0 };
  }).sort((x, y) => x.phase.start.localeCompare(y.phase.start) || x.end.localeCompare(y.end));
  // In the order of the plan, a phase that starts once another ends waits for it, unless it has begun already.
  for (const r of rows) {
    if (r.state === 'done') continue;
    const before = r.started ? [] : rows.filter((x) => x !== r && x.state !== 'done' && x.end <= r.phase.start), from = [now, r.phase.start, ...before.map((x) => x.expected)].sort().at(-1)!;
    r.expected = later(r.end, addDays(from, Math.ceil((1 - r.done) * r.phase.days - 1e-9)));
    r.slip = daysBetween(r.end, r.expected);
  }
  const plan = d.baseline?.phases.length ? d.baseline.phases : site.phases, weight = (ps: readonly Phase[]) => ps.reduce((s, p) => s + p.days, 0);
  const plannedAt = (date: string) => plan.reduce((s, p) => s + p.days * share(p, date), 0) / weight(plan);
  const doneAt = (date: string) => rows.reduce((s, r) => s + r.phase.days * Math.min(1, dated.get(r.phase.id)!.filter((x) => x.date <= date).reduce((t, x) => t + x.part, 0)), 0) / weight(site.phases);
  const first = [...plan.map((p) => p.start), ...site.phases.map((p) => p.start), ...rows.flatMap((r) => (r.started ? [r.started] : []))].sort()[0]!;
  const end = rows.map((r) => r.end).sort().at(-1)!;
  const last = [end, ...plan.map(phaseEnd), ...(now >= first ? [now] : [])].sort().at(-1)!, span = daysBetween(first, last), step = Math.max(1, Math.ceil(span / MAX_POINTS));
  const dates = new Set<string>([first, last, ...(now >= first ? [now] : [])]);
  for (let i = 0; i < span; i += step) dates.add(addDays(first, i));
  return {
    rows, loose, start: first, end, agreedEnd: d.baseline?.phases.map(phaseEnd).sort().at(-1) ?? null, expected: rows.every((r) => r.state === 'done') ? rows.map((r) => r.finished!).sort().at(-1)! : later(end, rows.filter((r) => r.state !== 'done').map((r) => r.expected).sort().at(-1)!), planned: plannedAt(now), done: doneAt(now),
    curve: [...dates].sort().map((date) => ({ date, planned: plannedAt(date), done: date <= now ? doneAt(date) : null })),
  };
}
export const currentSchedule = (): Schedule | null => scheduleOf(siteData(), works(), currentBuilding(), today());
