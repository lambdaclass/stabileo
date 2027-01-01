import { modelStore } from '../../store/model.svelte';
import { siteData } from '../../store/site.svelte';
import { patchOwnDesignData } from '../../store/design-data';
import { architecture } from '../../store/architecture';
import { commitArchitecture, currentBuilding } from '../project';
import { sameRegister } from '../register';
import { inForce, isPour, seen, signOf } from './state';
import { daysBetween } from './strength';
import { emptyWorks, type Day, type Delivery, type Issue, type Person, type Pour, type Progress, type RebarCheck, type Reply, type Sample, type Specimen, type StrengthCriterion, type StrengthTest, type WorksData, type WorksRecord } from './types';

export const works = (): WorksData => siteData().works ?? emptyWorks();

/** One undo step that keeps the solve. The identities of the elements are kept with the first record that names them. */
export function commitWorks(next: Partial<WorksData>): void {
  const register = currentBuilding().register;
  modelStore.batchViews(() => {
    if (!sameRegister(architecture().register ?? [], register)) commitArchitecture({});
    patchOwnDesignData({ site: { ...siteData(), works: { ...works(), ...next } } });
  });
}

let seq = 0;
export const newId = (prefix: string): string => `${prefix}-${Date.now().toString(36)}${(++seq).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
export const nextNumber = (kinds: readonly WorksRecord['kind'][], d: WorksData): number => 1 + Math.max(0, ...d.records.filter((r) => kinds.includes(r.kind)).map((r) => r.number));

export interface By { name: string; role: string }
export type RecordProblem = 'by' | 'elements' | 'date' | 'future' | 'fc' | 'volume' | 'ticket' | 'text' | 'order' | 'strength' | 'notFound' | 'reason' | 'dayTaken' | 'crew' | 'period' | 'later';

export const stamp = (by: By) => ({ at: new Date().toISOString(), by: by.name.trim(), ...(by.role.trim() ? { role: by.role.trim() } : {}) });
export const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
/** A date as people of the language on screen write it. */
export const dateSaid = (iso: string, locale: string): string => new Date(iso.length > 10 ? iso : `${iso}T12:00:00`).toLocaleDateString(locale, { day: '2-digit', month: '2-digit', year: 'numeric' });
export const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

function common(by: By, uids: readonly string[], date?: string): RecordProblem | null {
  if (!by.name.trim()) return 'by';
  if (!uids.length || uids.some((u) => !currentBuilding().byUid.has(u))) return 'elements';
  if (date !== undefined && !isDate(date)) return 'date';
  if (date !== undefined && date > today()) return 'future';
  return null;
}
export const look = (uids: readonly string[]) => uids.map((u) => seen(currentBuilding().byUid.get(u)!));
export const withPerson = (d: WorksData, by: By): Person[] => (d.people.some((p) => p.name === by.name.trim() && p.role === by.role.trim()) ? d.people : [...d.people, { name: by.name.trim(), role: by.role.trim() }]);

export interface PourDraft {
  elements: string[]; date: string; sector?: string; fc: number; age: number; supplier?: string; weather?: string; note?: string;
  deliveries: Array<Omit<Delivery, 'id'> & { id?: string }>; samples: Array<Omit<Sample, 'id' | 'deliveryId'> & { id?: string; delivery?: number }>;
}

export function pourProblem(p: PourDraft, by: By): RecordProblem | null {
  const c = common(by, p.elements, p.date);
  if (c) return c;
  if (!(p.fc > 0 && p.fc < 200) || !(p.age > 0)) return 'fc';
  if (p.deliveries.some((d) => !(d.volume > 0))) return 'volume';
  return p.deliveries.some((d) => !d.ticket.trim()) ? 'ticket' : null;
}

/** Records a pour; with `replaces`, the corrected version of an earlier one, whose samples keep their results. */
export function recordPour(p: PourDraft, by: By, replaces?: string): { id: string } | { problem: RecordProblem } {
  const problem = pourProblem(p, by), d = works(), was = replaces ? d.records.find((r): r is Pour => r.id === replaces && isPour(r)) : undefined;
  if (problem) return { problem };
  if (replaces && !was) return { problem: 'notFound' };
  const clean = (s: string | undefined) => s?.trim() || undefined;
  const deliveries = p.deliveries.map((x): Delivery => ({ id: x.id ?? newId('d'), ticket: x.ticket.trim(), volume: x.volume, ...(clean(x.time) ? { time: clean(x.time)! } : {}), ...(x.slump !== undefined ? { slump: x.slump } : {}), ...(x.temperature !== undefined ? { temperature: x.temperature } : {}), ...(x.waterAdded ? { waterAdded: x.waterAdded } : {}) }));
  const samples = p.samples.map((s, i): Sample => ({ id: s.id ?? newId('s'), mark: s.mark.trim() || String(i + 1), ...(s.delivery !== undefined && deliveries[s.delivery] ? { deliveryId: deliveries[s.delivery]!.id } : {}), ...(s.elements?.length ? { elements: s.elements.filter((e) => p.elements.includes(e)) } : {}) }));
  const pour: Pour = { id: newId('h'), kind: 'pour', number: was?.number ?? nextNumber(['pour'], d), ...stamp(by), ...(was ? { replaces: was.id } : {}), date: p.date, elements: look(p.elements), fc: p.fc, age: p.age, deliveries, samples, ...(clean(p.sector) ? { sector: clean(p.sector)! } : {}), ...(clean(p.supplier) ? { supplier: clean(p.supplier)! } : {}), ...(clean(p.weather) ? { weather: clean(p.weather)! } : {}), ...(clean(p.note) ? { note: clean(p.note)! } : {}) };
  commitWorks({ records: [...d.records, pour], people: withPerson(d, by) });
  return { id: pour.id };
}

export function recordTest(t: { sampleId: string; date: string; size: StrengthTest['size']; specimens: Specimen[]; report?: string }, by: By, replaces?: string): { id: string } | { problem: RecordProblem } {
  const d = works(), pour = inForce(d.records, d.withdrawn).find((r): r is Pour => isPour(r) && r.samples.some((s) => s.id === t.sampleId));
  if (!by.name.trim()) return { problem: 'by' };
  if (!pour) return { problem: 'notFound' };
  if (!isDate(t.date)) return { problem: 'date' };
  if (t.date > today()) return { problem: 'future' };
  if (daysBetween(pour.date, t.date) < 1) return { problem: 'order' };
  const specimens = t.specimens.filter((s) => s.strength > 0);
  if (!specimens.length || specimens.some((s) => s.strength > 250)) return { problem: 'strength' };
  const test: StrengthTest = { id: newId('t'), sampleId: t.sampleId, date: t.date, size: t.size, specimens, ...(t.report?.trim() ? { report: t.report.trim() } : {}), at: new Date().toISOString(), by: by.name.trim(), ...(replaces ? { replaces } : {}) };
  commitWorks({ tests: [...d.tests, test], people: withPerson(d, by) });
  return { id: test.id };
}

export function recordRebar(r: { elements: string[]; date: string; items: RebarCheck['items']; result: RebarCheck['result']; note?: string }, by: By): { id: string } | { problem: RecordProblem } {
  const problem = common(by, r.elements, r.date), d = works();
  if (problem) return { problem };
  if (r.result === 'released' && Object.values(r.items).some((i) => i?.result === 'bad')) return { problem: 'order' };
  if (r.result === 'rejected' && !r.note?.trim() && !Object.values(r.items).some((i) => i?.result === 'bad')) return { problem: 'reason' };
  const check: RebarCheck = { id: newId('a'), kind: 'rebar', number: nextNumber(['rebar'], d), ...stamp(by), date: r.date, elements: look(r.elements), items: r.items, result: r.result, ...(r.note?.trim() ? { note: r.note.trim() } : {}) };
  commitWorks({ records: [...d.records, check], people: withPerson(d, by) });
  return { id: check.id };
}

export function recordIssue(i: { kind: Issue['kind']; title: string; text: string; to?: string; due?: string; elements: string[]; blocks?: boolean }, by: By): { id: string } | { problem: RecordProblem } {
  const d = works();
  if (!by.name.trim()) return { problem: 'by' };
  if (!i.title.trim()) return { problem: 'text' };
  if (i.due && !isDate(i.due)) return { problem: 'date' };
  if (i.elements.some((u) => !currentBuilding().byUid.has(u))) return { problem: 'elements' };
  const issue: Issue = { id: newId('c'), kind: i.kind, number: nextNumber([i.kind], d), ...stamp(by), title: i.title.trim(), text: i.text.trim(), elements: look(i.elements), ...(i.to?.trim() ? { to: i.to.trim() } : {}), ...(i.due ? { due: i.due } : {}), ...(i.blocks ? { blocks: true } : {}) };
  commitWorks({ records: [...d.records, issue], people: withPerson(d, by) });
  return { id: issue.id };
}

export function reply(issueId: string, text: string, by: By, closes: boolean): RecordProblem | null {
  const d = works();
  if (!by.name.trim()) return 'by';
  if (!text.trim() && !closes) return 'text';
  if (!d.records.some((r) => r.id === issueId)) return 'notFound';
  const r: Reply = { id: newId('r'), at: new Date().toISOString(), by: by.name.trim(), text: text.trim(), ...(closes ? { closes: true } : {}) };
  commitWorks({ replies: { ...d.replies, [issueId]: [...(d.replies[issueId] ?? []), r] }, people: withPerson(d, by) });
  return null;
}

export function recordProgress(p: { elements: string[]; date: string; state: Progress['state']; note?: string; phaseId?: string }, by: By): { id: string } | { problem: RecordProblem } {
  const whole = p.phaseId !== undefined && !p.elements.length, problem = common(by, p.elements, p.date), d = works();
  if (problem && !(whole && problem === 'elements')) return { problem };
  if (whole && (!siteData().phases.some((x) => x.id === p.phaseId) || !isDate(p.date) || p.date > today())) return { problem: isDate(p.date) ? (p.date > today() ? 'future' : 'notFound') : 'date' };
  const r: Progress = { id: newId('v'), kind: 'progress', number: nextNumber(['progress'], d), ...stamp(by), date: p.date, elements: look(p.elements), state: p.state, ...(p.phaseId ? { phaseId: p.phaseId } : {}), ...(p.note?.trim() ? { note: p.note.trim() } : {}) };
  commitWorks({ records: [...d.records, r], people: withPerson(d, by) });
  return { id: r.id };
}

export interface DayDraft { date: string; weather?: string; crew: Day['crew']; equipment?: string; work: string; incidents?: string; lostHours?: number; note?: string }
/** The report of a day; another one of the same date has to name the one it corrects. */
export function recordDay(p: DayDraft, by: By, replaces?: string): { id: string } | { problem: RecordProblem } {
  const d = works(), was = replaces ? d.records.find((r): r is Day => r.id === replaces && r.kind === 'day') : undefined;
  if (!by.name.trim()) return { problem: 'by' };
  if (!isDate(p.date)) return { problem: 'date' };
  if (p.date > today()) return { problem: 'future' };
  if (replaces && !was) return { problem: 'notFound' };
  if (inForce(d.records, d.withdrawn).some((r) => r.kind === 'day' && r.date === p.date && r.id !== replaces)) return { problem: 'dayTaken' };
  const crew = p.crew.filter((c) => c.trade.trim() || c.count).map((c) => ({ trade: c.trade.trim(), count: c.count }));
  if (crew.some((c) => !c.trade || !Number.isInteger(c.count) || c.count < 1)) return { problem: 'crew' };
  if (!p.work.trim() && !p.incidents?.trim()) return { problem: 'text' };
  const clean = (k: 'weather' | 'equipment' | 'incidents' | 'note') => (p[k]?.trim() ? { [k]: p[k]!.trim() } : {});
  const day: Day = { id: newId('p'), kind: 'day', number: was?.number ?? nextNumber(['day'], d), ...stamp(by), ...(was ? { replaces: was.id } : {}), date: p.date, elements: [], crew, work: p.work.trim(), ...clean('weather'), ...clean('equipment'), ...clean('incidents'), ...clean('note'), ...(p.lostHours && p.lostHours > 0 && p.lostHours <= 24 ? { lostHours: p.lostHours } : {}) };
  commitWorks({ records: [...d.records, day], people: withPerson(d, by) });
  return { id: day.id };
}

/** Takes a record out of force, with its reason; it stays in the list. */
export function withdraw(recordId: string, reason: string, by: By): RecordProblem | null {
  const d = works();
  if (!by.name.trim()) return 'by';
  if (!reason.trim()) return 'reason';
  const live = inForce(d.records, d.withdrawn), it = live.find((r) => r.id === recordId);
  if (!it) return 'notFound';
  if (it.kind === 'measure' && live.some((r) => r.kind === 'measure' && r.from > it.to)) return 'later';
  commitWorks({ withdrawn: [...d.withdrawn, { recordId, at: new Date().toISOString(), by: by.name.trim(), reason: reason.trim() }] });
  return null;
}

/** Notes that the change the project made to an element already built was seen: what is built stands for the project as it is now. */
export function settleChange(uid: string, by: By, note?: string): RecordProblem | null {
  const e = currentBuilding().byUid.get(uid), d = works();
  if (!by.name.trim()) return 'by';
  if (!e) return 'notFound';
  commitWorks({ settled: { ...(d.settled ?? {}), [uid]: { sign: signOf(e), at: new Date().toISOString(), by: by.name.trim(), ...(note?.trim() ? { note: note.trim() } : {}) } } });
  return null;
}

export const setCriterion = (criterion: StrengthCriterion): void => commitWorks({ criterion });
