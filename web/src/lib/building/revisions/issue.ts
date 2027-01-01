import { architecture } from '../../store/architecture';
import { requestAutosave } from '../../store/autosave-service';
import type { Primitive } from '../../sheets/primitives';
import type { SetSheet, SheetRevision } from '../../sheets/sheet-set';
import { currentBuilding, commitArchitecture } from '../project';
import { sameRegister } from '../register';
import { buildingSheets, sheetDrawings, sheetItems, type SheetChoice } from '../sheets';
import { isDate, newId, type By } from '../works/records';
import { boxOf, cloudOf, deltaOf, diffDrawings, type Box, type DrawnPiece } from './drawing-diff';
import { diffElements, looksOf, type ElementChange, type IssuedElement } from './element-diff';
import { bodyOf, issuedSheets, packed, putIssued, sealed, type IssuedSheet, type IssuedSheets, type SheetIssue } from './issued.svelte';

type Tr = (key: string, params?: Record<string, string | number>) => string;
/** The first page of a set, which lists the rest. */
export const INDEX = 'index';

/** A sheet taken apart: its frame and each of its drawings, which a revision is told by. */
export interface DrawnSheet { key: string; number: string; title: string; format: SetSheet['format']; width: number; height: number; frame: Primitive[]; drawings: Array<{ key: string; title: string; x: number; y: number; piece: DrawnPiece; boxes?: Box[] }> }

const moved = (ps: readonly Primitive[], dx: number, dy: number): Primitive[] => ps.map((p): Primitive => {
  const f = (q: { x: number; y: number }) => ({ x: q.x + dx, y: q.y + dy });
  switch (p.kind) {
    case 'line': case 'dimension': return { ...p, a: f(p.a), b: f(p.b) };
    case 'polyline': return { ...p, points: p.points.map(f) };
    case 'circle': case 'arc': return { ...p, c: f(p.c) };
    case 'text': return { ...p, at: f(p.at) };
  }
});

export function takenApart(s: SetSheet): DrawnSheet {
  const head = { number: s.number, title: s.title, format: s.format, width: s.width, height: s.height };
  if (!s.placed?.length) return { ...head, key: INDEX, frame: s.primitives, drawings: [] };
  const block = s.blockCount ?? 0;
  return {
    ...head, key: s.placed[0]!.key, frame: s.primitives.slice(0, block),
    drawings: s.placed.map((p) => {
      const v = s.views?.find((x) => x.key === p.key);
      return { key: p.key, title: p.title, x: p.x, y: p.y, piece: { paper: !!p.paper, scale: p.paper ? 1 : p.scale, at: v ? { x: v.at.x - p.x, y: v.at.y - p.y } : { x: 0, y: 0 }, from: v?.from ?? { x: 0, y: 0 }, w: p.w, h: p.h, primitives: moved(s.primitives.slice(block + p.from, block + p.to), -p.x, -p.y) } };
    }),
  };
}

/** A sheet put together again, with what is drawn over each of its drawings. */
export function putTogether(s: DrawnSheet, over: (d: DrawnSheet['drawings'][number]) => Primitive[] = () => [], onFrame: Primitive[] = []): SetSheet {
  const primitives = [...s.frame], views: NonNullable<SetSheet['views']> = [], after: Primitive[] = [];
  for (const d of s.drawings) {
    const from = primitives.length, { piece: p } = d;
    primitives.push(...moved(p.primitives, d.x, d.y));
    if (!p.paper) views.push({ key: d.key, scale: p.scale, body: [from, primitives.length - 1], at: { x: p.at.x + d.x, y: p.at.y + d.y }, from: p.from, box: { x: d.x, y: d.y + p.at.y, w: p.w, h: p.h - p.at.y } });
    after.push(...moved(over(d), d.x, d.y));
  }
  return { number: s.number, title: s.title, format: s.format, width: s.width, height: s.height, primitives: [...primitives, ...after, ...onFrame], drawings: s.drawings.map((d) => d.key), blockCount: s.frame.length, ...(views.length ? { views } : {}) };
}

export const drawnOf = (s: IssuedSheet): DrawnSheet => ({ key: s.key, number: s.number, title: s.title, format: s.format, width: s.width, height: s.height, frame: bodyOf<Primitive[]>(s.frame), drawings: s.drawings.map((d) => ({ key: d.key, title: d.title, x: d.x, y: d.y, piece: bodyOf<DrawnPiece>(d.body), ...(d.boxes ? { boxes: d.boxes } : {}) })) });

export interface Copy { issue: SheetIssue; sheet: IssuedSheet }
/** Each number with the copy of it that holds today. */
export function inForceSheets(d: IssuedSheets = issuedSheets()): Map<string, Copy> {
  const out = new Map<string, Copy>();
  for (const issue of d.issues) {
    if (issue.withdrawn) continue;
    for (const sheet of issue.sheets) out.set(sheet.number, { issue, sheet });
    for (const n of issue.retired ?? []) out.delete(n);
  }
  return out;
}

export type CopyState = { state: 'inForce' } | { state: 'replaced'; by: SheetIssue } | { state: 'retired'; by: SheetIssue } | { state: 'withdrawn'; issue: SheetIssue; now?: Copy } | { state: 'unknown' };
/** What became of a copy, by what its title block says: a sheet's number and its revision. */
export function stateOfCopy(number: string, code: string, d: IssuedSheets = issuedSheets()): CopyState {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const i = d.issues.findIndex((x) => same(x.code, code) && x.sheets.some((s) => same(s.number, number)));
  if (i < 0) return { state: 'unknown' };
  const mine = d.issues[i]!, held = mine.sheets.find((s) => same(s.number, number))!.number, now = inForceSheets(d).get(held);
  if (mine.withdrawn) return { state: 'withdrawn', issue: mine, ...(now ? { now } : {}) };
  if (now?.issue === mine) return { state: 'inForce' };
  if (now) return { state: 'replaced', by: now.issue };
  return { state: 'retired', by: d.issues.slice(i + 1).find((x) => !x.withdrawn && x.retired?.includes(held))! };
}

/** The next letter over the highest there is; a code of another kind asks for its next number. */
export function nextCode(d: IssuedSheets = issuedSheets()): string {
  const last = d.issues.at(-1)?.code.trim();
  if (!last) return 'A';
  if (/^[A-Z]+$/.test(last)) {
    const n = [...last].reduce((s, c) => s * 26 + c.charCodeAt(0) - 64, 0) + 1;
    let out = '';
    for (let k = n; k > 0; k = Math.floor((k - 1) / 26)) out = String.fromCharCode(65 + ((k - 1) % 26)) + out;
    return out;
  }
  const m = /^(.*?)(\d+)$/.exec(last);
  return m ? `${m[1]}${String(Number(m[2]) + 1).padStart(m[2]!.length, '0')}` : '';
}

const revisionOf = (i: SheetIssue): SheetRevision => ({ code: i.code, date: i.date, note: i.reason });
/** Numbers by what each sheet is of: one that holds a drawing already issued keeps its number, and a new one never takes one that was ever used. */
function numbering(d: IssuedSheets): (drawings: readonly string[], place: number) => string {
  const kept = new Map<string, string>(), used = new Set<string>(), given = new Map<string, string>();
  for (const i of d.issues) for (const s of i.sheets) { used.add(s.number); for (const q of s.drawings) kept.set(q.key, s.number); }
  let next = Math.max(1, ...[...used].map((n) => Number(/(\d+)$/.exec(n)?.[1] ?? 0)));
  return (keys, place) => {
    const id = keys.join(), had = given.get(id);
    if (had) return had;
    const taken = new Set(given.values()), own = keys.map((k) => kept.get(k)).find((n) => n && !taken.has(n)), n = own ?? `A-${String(used.size ? ++next : place + 1).padStart(2, '0')}`;
    given.set(id, n);
    return n;
  };
}

export type LiveState = 'new' | 'changed' | 'same';
export interface LiveSheet { sheet: SetSheet; drawn: DrawnSheet; state: LiveState; was?: Copy }
const bodyKeys = (s: DrawnSheet) => s.drawings.map((d) => `${d.key}:${sealed(d.piece).key}`).sort().join();

/** The set as the building is today, each sheet against its copy in force. What was never issued, or changed since, says so in its title block. */
export function liveSheets(c: SheetChoice, tr: Tr): LiveSheet[] {
  const d = issuedSheets();
  if (!d.issues.length) return c.items.length ? buildingSheets(c, tr).map((sheet) => ({ sheet, drawn: takenApart(sheet), state: 'new' })) : [];
  if (!c.items.length) return [];
  const force = inForceSheets(d), drawings = sheetDrawings(c, tr), numberOf = numbering(d);
  const revisions = Object.fromEntries([...force].map(([n, x]) => [n, revisionOf(x.issue)]));
  const first = buildingSheets(c, tr, { drawings, numberOf, revisions }).map(takenApart);
  const state = new Map(first.filter((s) => s.key !== INDEX).map((s) => { const was = force.get(s.number); return [s.number, { was, state: !was ? 'new' : was.sheet.drawings.map((x) => `${x.key}:${x.body}`).sort().join() === bodyKeys(s) ? 'same' : 'changed' } as const]; }));
  for (const [n, s] of state) if (s.state !== 'same') revisions[n] = { code: tr('bim.rev.draft'), ...(s.was ? { note: tr('bim.rev.since', { c: s.was.issue.code }) } : {}) };
  const open = [...state.values()].some((s) => s.state !== 'same');
  return buildingSheets(c, tr, { drawings, numberOf, revisions }).map((sheet): LiveSheet => {
    const drawn = takenApart(sheet), s = state.get(sheet.number), was = s?.was ?? (drawn.key === INDEX ? force.get(sheet.number) : undefined);
    return { sheet, drawn, state: s?.state ?? (open || !was ? 'changed' : 'same'), ...(was ? { was } : {}) };
  });
}

/** Numbers in force that nothing is drawn on any more: each of their drawings left the building or went to another sheet. */
export function goneSheets(live: readonly LiveSheet[], tr: Tr): string[] {
  const has = new Set<string>(sheetItems(tr).map((i) => i.id)), now = new Set(live.map((l) => l.sheet.number)), drawn = new Set(live.flatMap((l) => l.drawn.drawings.map((d) => d.key)));
  return [...inForceSheets()].filter(([n, x]) => x.sheet.key !== INDEX && !now.has(n) && x.sheet.drawings.every((d) => !has.has(d.key) || drawn.has(d.key))).map(([n]) => n);
}

export type IssueProblem = 'by' | 'code' | 'taken' | 'reason' | 'date' | 'nothing';
export interface IssueDraft { code: string; date: string; reason: string; /** The sheets that go out; the index goes with them. */ numbers: readonly string[] }

export function issueProblem(x: IssueDraft, by: By, gone: readonly string[]): IssueProblem | null {
  if (!x.code.trim()) return 'code';
  if (issuedSheets().issues.some((i) => i.code.trim().toLowerCase() === x.code.trim().toLowerCase())) return 'taken';
  if (!isDate(x.date)) return 'date';
  if (!x.reason.trim()) return 'reason';
  if (!by.name.trim()) return 'by';
  return x.numbers.length || gone.length ? null : 'nothing';
}

const WHOLE = 1.5;
/** Issues a revision: what is drawn today is kept as it is, with its clouds against the copy each sheet replaces. It is not a step to undo. */
export function issueRevision(x: IssueDraft, by: By, c: SheetChoice, tr: Tr): { id: string } | { problem: IssueProblem } {
  const gone = goneSheets(liveSheets(c, tr), tr), problem = issueProblem(x, by, gone);
  if (problem) return { problem };
  if (!sameRegister(architecture().register ?? [], currentBuilding().register)) commitArchitecture({});
  const d = issuedSheets(), force = inForceSheets(d), b = currentBuilding(), a = architecture(), bodies = { ...d.bodies }, revision = { code: x.code.trim(), date: x.date, note: x.reason.trim() };
  const keep = (value: unknown): string => { const s = sealed(value); bodies[s.key] ??= packed(s.text); return s.key; };
  const chosen = new Set(x.numbers), numberOf = numbering(d), drawings = sheetDrawings(c, tr);
  const revisions: Record<string, SheetRevision> = Object.fromEntries([...force].map(([n, f]) => [n, revisionOf(f.issue)]));
  const index = buildingSheets(c, tr, { drawings: [], revisions })[0]!.number;
  for (const n of [...chosen, index]) revisions[n] = revision;
  const was = new Map([...force.values()].flatMap((f) => f.sheet.drawings.map((q) => [q.key, q] as const)));
  const sheets = buildingSheets(c, tr, { drawings, numberOf, revisions }).filter((s) => s.number === index || chosen.has(s.number)).map((s): IssuedSheet => {
    const drawn = takenApart(s);
    return {
      key: drawn.key, number: s.number, title: s.title, format: s.format, width: s.width, height: s.height, frame: keep(drawn.frame),
      drawings: drawn.drawings.map((q) => {
        const old = was.get(q.key), body = keep(q.piece);
        const boxes = old ? (old.body === body ? [] : diffDrawings(bodyOf<DrawnPiece>(old.body, d.bodies), q.piece).boxes) : force.has(s.number) ? [{ x0: -WHOLE, y0: -WHOLE, x1: q.piece.w + WHOLE, y1: q.piece.h + WHOLE }] : [];
        return { key: q.key, title: q.title, x: q.x, y: q.y, body, ...(boxes.length ? { boxes } : {}) };
      }),
    };
  });
  const issue: SheetIssue = { id: newId('r'), code: revision.code, date: x.date, reason: revision.note, by: by.name.trim(), ...(by.role.trim() ? { role: by.role.trim() } : {}), at: new Date().toISOString(), sheets, looks: keep(looksOf(b, a.constructions, a.sections ?? [])), ...(gone.length ? { retired: gone } : {}) };
  putIssued({ version: 1, issues: [...d.issues, issue], bodies });
  void requestAutosave('design');
  return { id: issue.id };
}

/** Withdraws a revision issued by mistake. It stays in the list, with who did it and why, and what it replaced holds again. */
export function withdrawIssue(id: string, reason: string, by: By): IssueProblem | null {
  const d = issuedSheets();
  if (!by.name.trim()) return 'by';
  if (!reason.trim() || !d.issues.some((i) => i.id === id && !i.withdrawn)) return 'reason';
  putIssued({ ...d, issues: d.issues.map((i) => (i.id === id ? { ...i, withdrawn: { at: new Date().toISOString(), by: by.name.trim(), reason: reason.trim() } } : i)) });
  void requestAutosave('design');
  return null;
}

/** An issued copy as it went out, with its clouds, and over it what has become of it. */
export function issuedSheet(issue: SheetIssue, s: IssuedSheet, tr: Tr, clouds = true): SetSheet {
  const st = stateOfCopy(s.number, issue.code), stamp = st.state === 'inForce' || st.state === 'unknown' ? '' : st.state === 'replaced' ? tr('bim.rev.replacedBy', { c: st.by.code }) : st.state === 'retired' ? tr('bim.rev.retiredBy', { c: st.by.code }) : tr('bim.rev.withdrawn');
  return putTogether(drawnOf(s), (d) => (clouds ? (d.boxes ?? []).flatMap((b) => [...cloudOf(b, 'A-CLOUD'), ...deltaOf(b, issue.code, 'A-CLOUD')]) : []), stamp ? [{ kind: 'text', layer: 'A-CLOUD', at: { x: s.width / 2, y: s.height - 22 }, text: stamp.toUpperCase(), height: 9, align: 'center' }] : []);
}

/** One side of a comparison: the building today, or the project as a revision left it. */
export interface Side { sheets: Map<string, DrawnSheet>; looks: IssuedElement[] }
export const sideOfToday = (live: readonly LiveSheet[]): Side => ({ sheets: new Map(live.map((l) => [l.drawn.number, l.drawn])), looks: looksOf(currentBuilding(), architecture().constructions, architecture().sections ?? []) });
export function sideOfIssue(id: string): Side {
  const d = issuedSheets(), at = d.issues.findIndex((i) => i.id === id), until = d.issues.slice(0, at + 1).filter((i) => !i.withdrawn || i.id === id);
  return { sheets: new Map([...inForceSheets({ ...d, issues: until.map(({ withdrawn: _w, ...i }) => i) })].map(([n, x]) => [n, drawnOf(x.sheet)])), looks: bodyOf<IssuedElement[]>(d.issues[at]!.looks) };
}

export const changesBetween = (before: Side, after: Side): ElementChange[] => diffElements(before.looks, after.looks);

function besides(removed: readonly Primitive[], over: readonly Primitive[]): Primitive[] {
  const said = over.filter((p) => p.kind === 'text').map(boxOf), clash = removed.some((p) => { if (p.kind !== 'text') return false; const a = boxOf(p); return said.some((b) => a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0); });
  if (!clash) return [...removed];
  const down = 2.9 * Math.max(...removed.map((p) => (p.kind === 'text' ? p.height : 0)));
  return removed.map((p) => (p.kind === 'text' ? { ...p, at: { x: p.at.x, y: p.at.y - down } } : p));
}

export interface ComparedSheet { sheet: SetSheet; state: 'new' | 'changed' | 'same'; places: number }
/** A sheet of the newer side with what it lost dashed, what it gained in heavier lines and a cloud round each place. */
export function comparedSheet(before: Side, after: DrawnSheet): ComparedSheet {
  const was = new Map([...before.sheets.values()].flatMap((s) => s.drawings.map((d) => [d.key, d] as const)));
  let places = 0, fresh = 0;
  const sheet = putTogether(after, (d) => {
    const old = was.get(d.key);
    if (!old) { fresh++; return []; }
    const x = diffDrawings(old.piece, d.piece);
    places += x.boxes.length;
    const as = (ps: readonly Primitive[], layer: string) => ps.map((p) => ({ ...p, layer }));
    return [...as(besides(x.removed, d.piece.primitives), 'A-REMOVED'), ...as(x.added, 'A-ADDED'), ...x.boxes.flatMap((b) => cloudOf(b, 'A-CLOUD'))];
  });
  return { sheet, places, state: after.drawings.length && fresh === after.drawings.length ? 'new' : places || fresh ? 'changed' : 'same' };
}
