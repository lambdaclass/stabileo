import { requestAutosave } from '../../store/autosave-service';
import type { Building, BuildingElement } from '../building';
import { currentBuilding } from '../project';
import { drawnOf, inForceSheets } from '../revisions/issue';
import { issuedSheets, type SheetIssue } from '../revisions/issued.svelte';
import type { PlanPolygon } from '../../engine/physical/physical-frame';
import { asPrism } from '../solids';
import type { P2 } from '../wall-bodies';
import { commitWorks, isDate, newId, stamp, today, withPerson, works, type By } from '../works/records';
import { seen, signOf } from '../works/state';
import { storeyDrawing } from '../views';
import { changedAt } from './page-change';
import { drawingOf } from './places';
import { emptyWalk, type DrawingSpot, type Mark, type MarkKind, type MarkNote, type MarkState, type Photo, type Spot, type Walk, type WalkData } from './types';

export const walkData = (): WalkData => works().walk ?? emptyWalk();
export function commitWalk(next: Partial<WalkData>, by?: By): void {
  const d = works();
  commitWorks({ walk: { ...(d.walk ?? emptyWalk()), ...next }, ...(by ? { people: withPerson(d, by) } : {}) });
  void requestAutosave('design');
}

const most = (ns: readonly number[]) => ns.reduce((m, n) => Math.max(m, n), 0);
export const openWalk = (d: WalkData = walkData()): Walk | undefined => d.walks.find((w) => !w.closedAt);
export const marksOf = (walkId: string, d: WalkData = walkData()): Mark[] => d.marks.filter((m) => m.walkId === walkId);

export type MarkProblem = 'by' | 'notFound' | 'reason' | 'text' | 'date' | 'closed';

export function startWalk(by: By): { id: string } | { problem: MarkProblem } {
  const d = walkData(), now = openWalk(d);
  if (now) return { id: now.id };
  if (!by.name.trim()) return { problem: 'by' };
  const walk: Walk = { id: newId('w'), number: most(d.walks.map((w) => w.number)) + 1, ...stamp(by) };
  commitWalk({ walks: [...d.walks, walk] }, by);
  return { id: walk.id };
}
export function editWalk(id: string, patch: Partial<Pick<Walk, 'present' | 'weather' | 'note'>>): MarkProblem | null {
  const d = walkData(), w = d.walks.find((x) => x.id === id);
  if (!w) return 'notFound';
  if (w.closedAt) return 'closed';
  commitWalk({ walks: d.walks.map((x) => (x === w ? { ...w, ...patch } : x)) });
  return null;
}
export const isBlank = (m: Mark): boolean => !m.text.trim() && !m.photos.length && !m.ink;
/** From here on nothing of it is rewritten. A mark with nothing said, drawn or photographed is a slip of the finger and goes. A walk with no marks goes too. */
export function closeWalk(id: string): { kept: number } | { problem: MarkProblem } {
  const d = walkData(), w = d.walks.find((x) => x.id === id);
  if (!w) return { problem: 'notFound' };
  if (w.closedAt) return { problem: 'closed' };
  const marks = d.marks.filter((m) => m.walkId !== id || !isBlank(m)), kept = marks.filter((m) => m.walkId === id).length;
  commitWalk({ marks, walks: kept || w.note?.trim() ? d.walks.map((x) => (x === w ? { ...w, closedAt: new Date().toISOString() } : x)) : d.walks.filter((x) => x !== w) });
  return { kept };
}

const within = (p: readonly [number, number], ring: ReadonlyArray<readonly [number, number]>): boolean => {
  let on = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i]!, b = ring[j]!; if (a[1] > p[1] !== b[1] > p[1] && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) on = !on; }
  return on;
};
const inOpening = (p: P2, e: BuildingElement): boolean => {
  const { a, b, thickness } = e.line!, l = Math.hypot(b.x - a.x, b.y - a.y), u = { x: (b.x - a.x) / l, y: (b.y - a.y) / l };
  const s = (p.x - a.x) * u.x + (p.y - a.y) * u.y, k = (p.y - a.y) * u.x - (p.x - a.x) * u.y;
  return s >= e.opening!.s0 && s <= e.opening!.s1 && Math.abs(k) <= thickness / 2;
};
const LYING: ReadonlySet<string> = new Set(['slab', 'floor', 'ceiling', 'roof']);
export function under(d: DrawingSpot | null, b: Building = currentBuilding()): { level?: string; room?: string; elements: BuildingElement[] } {
  if (!d?.key.startsWith('plan:')) return { elements: [] };
  const level = d.key.slice(5);
  if (!b.levels.some((l) => l.id === level)) return { elements: [] };
  const over = (q: PlanPolygon) => within([d.x, d.y], q.outer) && !q.holes.some((h) => within([d.x, d.y], h));
  const hit = storeyDrawing(b, level).areas.filter((a) => a.polygons.some(over)).map((a) => b.byUid.get(a.uid)).filter((e): e is BuildingElement => !!e);
  const gap = b.elements.find((e) => e.levelId === level && e.opening && e.line && inOpening(d, e));
  const room = b.elements.find((e) => e.kind === 'room' && e.levelId === level && e.solids.some((x) => { const plan = asPrism(x)?.polygon; return !!plan && over(plan); })), things = [...new Set(hit)].reverse().filter((e) => e.kind !== 'room' && !e.opening), upright = things.filter((e) => !LYING.has(e.kind));
  return { level, ...(room ? { room: [room.mark, room.typeName].filter(Boolean).join(' ') } : {}), elements: gap ? [gap, ...upright] : upright.length ? upright : things };
}

/** A mark is kept the moment it is put; what it says is added to it. */
export function putMark(spot: Spot, by: By, o: { kind?: MarkKind; ink?: Mark['ink'] } = {}): { id: string } | { problem: MarkProblem } {
  const w = openWalk();
  if (!w) return { problem: 'notFound' };
  const d = walkData(), last = marksOf(w.id, d).at(-1), at = under(drawingOf(spot, d.plans));
  const mark: Mark = {
    id: newId('k'), number: most(d.marks.map((m) => m.number)) + 1, walkId: w.id, ...stamp(by.name.trim() ? by : { name: w.by, role: w.role ?? '' }), kind: o.kind ?? last?.kind ?? 'fix', text: '',
    ...(last?.to ? { to: last.to } : {}), ...(last?.due ? { due: last.due } : {}), spot, ...(o.ink ? { ink: o.ink } : {}), ...(at.level ? { level: at.level } : {}), ...(at.room ? { room: at.room } : {}),
    elements: at.elements.map(seen), photos: [], notes: [],
  };
  commitWalk({ marks: [...d.marks, mark] });
  return { id: mark.id };
}

export type MarkPatch = Partial<Pick<Mark, 'kind' | 'text' | 'to' | 'due' | 'blocks' | 'photos' | 'elements'>>;
const writing = (id: string, d: WalkData): Mark | MarkProblem => { const m = d.marks.find((x) => x.id === id); return !m ? 'notFound' : openWalk(d)?.id === m.walkId ? m : 'closed'; };
export function editMark(id: string, patch: MarkPatch): MarkProblem | null {
  const d = walkData(), m = writing(id, d);
  if (typeof m === 'string') return m;
  if (patch.due && !isDate(patch.due)) return 'date';
  const next = { ...m, ...patch };
  for (const k of ['to', 'due', 'blocks'] as const) if (!next[k]) delete next[k];
  commitWalk({ marks: d.marks.map((x) => (x === m ? next : x)) });
  return null;
}
export function tieMark(id: string, e: BuildingElement): MarkProblem | null {
  const m = walkData().marks.find((x) => x.id === id);
  return m ? editMark(id, { elements: m.elements.some((x) => x.uid === e.uid) ? m.elements.filter((x) => x.uid !== e.uid) : [...m.elements, seen(e)] }) : 'notFound';
}
/** A photograph joins the mark it was taken for, wherever that mark is by then. */
export function addPhotos(id: string, photos: readonly Photo[]): MarkProblem | null {
  const m = walkData().marks.find((x) => x.id === id);
  return m ? editMark(id, { photos: [...m.photos, ...photos.filter((p) => !m.photos.some((q) => q.id === p.id))] }) : 'notFound';
}
export function dropMark(id: string): MarkProblem | null {
  const d = walkData(), m = writing(id, d);
  if (typeof m === 'string') return m;
  commitWalk({ marks: d.marks.filter((x) => x !== m) });
  return null;
}

export type NoteDraft = Partial<Pick<MarkNote, 'text' | 'state' | 'to' | 'due' | 'photos'>>;
/** Adds to a mark of a closed walk. Who it was given to says it is fixed; closing it is for who marked it or the site's direction. */
export function noteMark(id: string, n: NoteDraft, by: By): MarkProblem | null {
  const d = walkData(), m = d.marks.find((x) => x.id === id), text = n.text?.trim() ?? '';
  if (!m) return 'notFound';
  if (!by.name.trim()) return 'by';
  if (n.due && !isDate(n.due)) return 'date';
  if (n.state === 'void' && !text) return 'reason';
  if (!text && !n.state && !n.photos?.length && n.to === undefined && n.due === undefined) return 'text';
  const note: MarkNote = { id: newId('n'), ...stamp(by), text, ...(n.state ? { state: n.state } : {}), ...(n.to !== undefined ? { to: n.to.trim() } : {}), ...(n.due !== undefined ? { due: n.due } : {}), ...(n.photos?.length ? { photos: [...n.photos] } : {}) };
  commitWalk({ marks: d.marks.map((x) => (x === m ? { ...m, notes: [...m.notes, note] } : x)) }, by);
  return null;
}

export const stateOf = (m: Mark): MarkState => [...m.notes].reverse().find((n) => n.state)?.state ?? 'open';
export const givenTo = (m: Mark): string => [...m.notes].reverse().find((n) => n.to !== undefined)?.to ?? m.to ?? '';
export const dueOn = (m: Mark): string => [...m.notes].reverse().find((n) => n.due !== undefined)?.due ?? m.due ?? '';
export const isPending = (m: Mark): boolean => { const s = stateOf(m); return m.kind !== 'progress' && (s === 'open' || s === 'fixed'); };
export const isLate = (m: Mark, on: string = today()): boolean => stateOf(m) === 'open' && m.kind !== 'progress' && !!dueOn(m) && dueOn(m) < on;
export const photosOf = (m: Mark): Photo[] => [...m.photos, ...m.notes.flatMap((n) => n.photos ?? [])];

/** Whether an issued sheet changed round the mark after it was put, by the clouds its revisions went out with. */
function sheetMoved(m: Mark, since: string): SheetIssue | undefined {
  const d = m.spot.drawing;
  if (!d) return undefined;
  const holds = inForceSheets();
  return issuedSheets().issues.find((i) => i.at > since && !i.withdrawn && i.sheets.some((s) => holds.get(s.number)?.issue === i && s.drawings.some((q) => q.key === d.key && (q.boxes ?? []).some((box) => {
    const piece = pieceAt(s, q.key, d);
    return piece && piece.x >= box.x0 - 5 && piece.x <= box.x1 + 5 && piece.y >= box.y0 - 5 && piece.y <= box.y1 + 5;
  }))));
}
function pieceAt(s: SheetIssue['sheets'][number], key: string, d: DrawingSpot) {
  const p = drawnOf(s).drawings.find((x) => x.key === key)?.piece;
  return p && !p.paper ? { x: p.at.x + (d.x * 1000 - p.from.x) / p.scale, y: p.at.y + (d.y * 1000 - p.from.y) / p.scale } : null;
}

export type Look = { why: 'element' | 'removed'; mark: string } | { why: 'sheet'; code: string } | { why: 'plan'; label: string };
/** Why a pending mark asks to be looked at again: the drawing or the element under it changed after the last thing said of it. */
export function lookAgain(m: Mark, d: WalkData = walkData(), b: Building = currentBuilding()): Look | null {
  if (!isPending(m)) return null;
  const since = m.notes.at(-1)?.at ?? m.at, g = m.spot.page;
  for (const e of m.elements) { const now = b.byUid.get(e.uid); if (!now) return { why: 'removed', mark: e.mark }; if (signOf(now) !== e.sign) return { why: 'element', mark: e.mark }; }
  if (g?.on === 'plan') {
    const plan = d.plans.find((p) => p.id === g.id), at = plan?.versions.findIndex((v) => v.id === g.version) ?? -1;
    const v = plan?.versions.slice(at + 1).reverse().find((x) => x.at > since && x.changed !== undefined && changedAt(x.changed, g.x, g.y));
    return v ? { why: 'plan', label: v.label } : null;
  }
  const issue = sheetMoved(m, since);
  return issue ? { why: 'sheet', code: issue.code } : null;
}
