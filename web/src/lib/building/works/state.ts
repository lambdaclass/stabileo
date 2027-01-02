import type { Building, BuildingElement } from '../building';
import { ruleFor } from './project-rule';
import { sampleStatus, type SampleStatus } from './strength';
import type { Day, Issue, Measure, Pour, Progress, RebarCheck, SeenElement, WorksData, WorksRecord } from './types';

export type ElementState = 'pending' | 'released' | 'rejected' | 'started' | 'poured' | 'accepted' | 'low' | 'done';
export const STATES: readonly ElementState[] = ['pending', 'started', 'rejected', 'released', 'poured', 'low', 'accepted', 'done'];

/** The records in force: neither withdrawn nor replaced. */
export function inForce<T extends { id: string; replaces?: string }>(list: readonly T[], withdrawn: WorksData['withdrawn']): T[] {
  const out = new Set(withdrawn.map((w) => w.recordId)), live = list.filter((r) => !out.has(r.id)), replaced = new Set(live.map((r) => r.replaces));
  return live.filter((r) => !replaced.has(r.id));
}

export const isPour = (r: WorksRecord): r is Pour => r.kind === 'pour';
export const isRebar = (r: WorksRecord): r is RebarCheck => r.kind === 'rebar';
export const isProgress = (r: WorksRecord): r is Progress => r.kind === 'progress';
export const isDay = (r: WorksRecord): r is Day => r.kind === 'day';
export const isMeasure = (r: WorksRecord): r is Measure => r.kind === 'measure';
export const isIssue = (r: WorksRecord): r is Issue => r.kind === 'query' || r.kind === 'order' || r.kind === 'request';

const num = (v: number) => (Math.round(v * 1000) / 1000).toString();

const spot = (p: { x: number; y: number }) => `${num(p.x)},${num(p.y)}`;
/**
 * What of an element the site builds: its own shape where it stands, its section and its material.
 * Another sign is another element to build. It reads what the element was drawn by and not its net
 * body, which a column that grows beside it changes too.
 */
export function signOf(e: BuildingElement): string {
  const p = e.piece, head = [e.kind, e.typeName ?? '', e.material ?? ''];
  const heights = e.box ? [num(e.box[2]), num(e.box[5])] : [];
  if (e.line) return [...head, spot(e.line.a), spot(e.line.b), ...[e.line.thickness, e.line.z0, e.line.z1].map(num), ...(e.openings ?? []).map((o) => [o.s0, o.s1, o.z0, o.z1].map(num).join(','))].join('|');
  if (p?.outline) return [...head, num(p.thickness ?? 0), heights[1] ?? '', ...[p.outline.points, ...p.outline.holes].map((r) => r.map(spot).join(' '))].join('|');
  if (p?.way) return [...head, ...[p.way.width, p.way.waist].map(num), ...heights, ...p.way.path.map(spot)].join('|');
  if (p?.nodes) return [...head, p.section ?? '', ...p.nodes.map((q) => q.map(num).join(','))].join('|');
  return [...head, ...(e.box ?? []).map(num), num(e.volume)].join('|');
}
export const seen = (e: BuildingElement): SeenElement => ({ uid: e.uid, kind: e.kind, mark: e.mark, levelId: e.levelId, sign: signOf(e), volume: Math.round(e.volume * 1e4) / 1e4 });

export const concreteToBuild = (e: BuildingElement): boolean => !e.opening && !!e.piece?.concrete;

export interface ElementStatus {
  state: ElementState;
  pours: Pour[]; rebar: RebarCheck[]; progress: Progress[]; issues: Issue[];
  openIssues: number; blocked: boolean;
  samples: Array<{ pour: Pour; sampleId: string; mark: string; status: SampleStatus }>;
  /** The project changed it after it was built or released. */
  changed: 'changed' | 'removed' | null;
}

export const isOpen = (d: WorksData, i: Issue): boolean => !(d.replies[i.id] ?? []).some((r) => r.closes);

export const covers = (r: WorksRecord, uid: string) => r.elements.some((e) => e.uid === uid);

interface Index { of: Map<string, WorksRecord[]>; tests: WorksData['tests'] }
const indexes = new WeakMap<WorksRecord[], { d: WorksData; index: Index }>();
/** The records in force by element. Every edit makes a new list, so the list is the key. */
function indexOf(d: WorksData): Index {
  const had = indexes.get(d.records);
  if (had && had.d.withdrawn === d.withdrawn && had.d.tests === d.tests) return had.index;
  const index: Index = { of: new Map(), tests: inForce(d.tests, []) };
  for (const r of inForce(d.records, d.withdrawn)) for (const u of new Set(r.elements.map((e) => e.uid))) { const l = index.of.get(u); if (l) l.push(r); else index.of.set(u, [r]); }
  indexes.set(d.records, { d, index });
  return index;
}

/** Everything the records say about one element, as of a day. */
export function statusOf(uid: string, d: WorksData, b: Building, today: string): ElementStatus {
  const index = indexOf(d), rule = ruleFor(d), live = index.of.get(uid) ?? [], { tests } = index;
  const byDate = <T extends { date: string; number: number }>(l: T[]) => l.sort((x, y) => x.date.localeCompare(y.date) || x.number - y.number);
  const pours = byDate(live.filter(isPour)), rebar = byDate(live.filter(isRebar)), progress = byDate(live.filter(isProgress)), issues = live.filter(isIssue);
  const samples = pours.flatMap((p) => p.samples.filter((s) => !s.elements || s.elements.includes(uid)).map((s) => ({ pour: p, sampleId: s.id, mark: s.mark, status: sampleStatus(p, s.id, tests, rule, today) })));
  const open = issues.filter((i) => isOpen(d, i)), last = rebar[rebar.length - 1], step = progress[progress.length - 1];
  let state: ElementState = 'pending';
  if (pours.length) state = samples.some((s) => s.status.state === 'low') ? 'low' : samples.length && samples.every((s) => s.status.state === 'ok') ? 'accepted' : 'poured';
  else if (last) state = last.result === 'released' ? 'released' : 'rejected';
  else if (step) state = step.state === 'done' ? 'done' : 'started';
  return { state, pours, rebar, progress, issues, openIssues: open.length, blocked: open.some((i) => i.blocks), samples, changed: changeOf(uid, [...pours, ...(last?.result === 'released' && !pours.length ? [last] : []), ...(step?.state === 'done' ? [step] : [])], d, b) };
}

/** The day an element was built: that of its last pour, or the one it was marked done. */
export function builtOn(s: Pick<ElementStatus, 'pours' | 'progress'>): string | null {
  const last = s.progress[s.progress.length - 1];
  return s.pours[s.pours.length - 1]?.date ?? (last?.state === 'done' ? last.date : null);
}
export const startedOn = (s: Pick<ElementStatus, 'pours' | 'progress' | 'rebar'>): string | null => [...s.pours, ...s.progress, ...s.rebar].map((r) => r.date).sort()[0] ?? null;

function changeOf(uid: string, built: readonly WorksRecord[], d: WorksData, b: Building): ElementStatus['changed'] {
  if (!built.length) return null;
  const now = b.byUid.get(uid);
  if (!now) return 'removed';
  const was = built[built.length - 1]!.elements.find((e) => e.uid === uid)!.sign, sign = signOf(now);
  return sign === was || d.settled?.[uid]?.sign === sign ? null : 'changed';
}

export interface WorksSummary {
  /** m³ of concrete of the structure, and of it what is poured. */
  concrete: number; poured: number; counts: Record<ElementState, number>; elements: number;
  delivered: number;
  toBreak: Array<{ pour: Pour; mark: string; sampleId: string; status: SampleStatus }>;
  openIssues: Issue[]; changed: Array<{ uid: string; mark: string; kind: string; change: 'changed' | 'removed' }>;
}

export function summaryOf(d: WorksData, b: Building, today: string): WorksSummary {
  const out: WorksSummary = { concrete: 0, poured: 0, counts: Object.fromEntries(STATES.map((s) => [s, 0])) as WorksSummary['counts'], elements: 0, delivered: 0, toBreak: [], openIssues: [], changed: [] };
  const live = inForce(d.records, d.withdrawn), tests = inForce(d.tests, []), rule = ruleFor(d);
  for (const e of b.elements) {
    if (e.kind === 'room' || e.opening) continue;
    const s = statusOf(e.uid, d, b, today);
    out.elements++; out.counts[s.state]++;
    if (concreteToBuild(e)) { out.concrete += e.volume; if (s.pours.length) out.poured += e.volume; }
    if (s.changed) out.changed.push({ uid: e.uid, mark: e.mark, kind: e.kind, change: s.changed });
  }
  const gone = new Map(live.filter((r) => isPour(r) || (isProgress(r) && r.state === 'done')).flatMap((r) => r.elements).filter((e) => !b.byUid.has(e.uid)).map((e) => [e.uid, e]));
  for (const e of gone.values()) out.changed.push({ uid: e.uid, mark: e.mark, kind: e.kind, change: 'removed' });
  for (const p of live.filter(isPour)) {
    out.delivered += p.deliveries.reduce((s, x) => s + x.volume, 0);
    for (const s of p.samples) { const status = sampleStatus(p, s.id, tests, rule, today); if (!status.result || status.state === 'void') out.toBreak.push({ pour: p, mark: s.mark, sampleId: s.id, status }); }
  }
  out.toBreak.sort((x, y) => x.status.dueDate.localeCompare(y.status.dueDate));
  out.openIssues = live.filter(isIssue).filter((i) => isOpen(d, i)).sort((x, y) => (x.due ?? '9').localeCompare(y.due ?? '9') || x.number - y.number);
  return out;
}

/** What a pour's record still lacks of what CIRSOC 200-2024, 1.3.5 asks the site's director to keep. */
export type RecordItem = 'tickets' | 'sector' | 'fresh' | 'temperature' | 'samples' | 'represents' | 'results' | 'steel';
export function recordState(p: Pour, d: WorksData): Record<RecordItem, boolean> {
  const tests = inForce(d.tests, []), rebar = inForce(d.records, d.withdrawn).filter(isRebar);
  return {
    tickets: p.deliveries.length > 0 && p.deliveries.every((x) => x.ticket.trim() !== '' && x.volume > 0),
    sector: p.elements.length > 0,
    fresh: p.deliveries.some((x) => x.slump !== undefined),
    temperature: p.deliveries.some((x) => x.temperature !== undefined) && p.deliveries.every((x) => x.slump === undefined || x.temperature !== undefined),
    samples: p.samples.length > 0,
    represents: p.samples.length > 0 && p.samples.every((s) => !s.elements || s.elements.length > 0),
    results: p.samples.length > 0 && p.samples.every((s) => tests.some((t) => t.sampleId === s.id && t.specimens.length > 0)),
    steel: p.elements.every((e) => rebar.some((r) => r.result === 'released' && covers(r, e.uid) && r.date <= p.date)),
  };
}
