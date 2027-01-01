import { beforeEach, describe, expect, it } from 'vitest';
import { historyStore, modelStore, resultsStore, uiStore } from '../../store';
import { assignSelection, generatePhases, phaseScopes, siteData } from '../../store/site.svelte';
import { currentBuilding, startBuilding } from '../project';
import { addOpening, addWall } from '../edit-architecture';
import { addBeam, addColumn, addSlab } from '../edit-structure';
import { commitWorks, recordDay, recordIssue, recordPour, recordProgress, recordTest, reply, today, withdraw, works, type By } from '../works/records';
import { addDays, assignTo, currentSchedule, dropPhase, phaseIdOf, proposePhases, putPhase, scheduleOf, setBaseline } from '../works/schedule';
import { linesOf, periodTo, recordMeasure, withoutBars } from '../works/measure';
import { LISTINGS, gist, inLocale, withContent, worksListing } from '../works/listings';
import { steelByElement } from '../works/steel';
import { paperPages } from '../works/paper';
import { listingsWorkbook } from '../../listings/listing-xlsx';
import { sheetsToPdf } from '../../sheets/to-pdf';
import texts from '../i18n/en';
import type { Measure, Pour } from '../works/types';

const by: By = { name: 'Ana', role: '' };
const ok = <T extends object>(r: T | { problem: string }): T => { if ('problem' in r) throw new Error((r as { problem: string }).problem); return r as T; };
const id = (r: { id: string } | { problem: string }) => ok(r as { id: string }).id;
const uid = (mark: string) => currentBuilding().elements.find((e) => e.mark === mark)!.uid;
const day = (n: number) => addDays(today(), n);
const pour = (uids: string[], date: string, low = false) => {
  const r = id(recordPour({ elements: uids, date, fc: 30, age: 28, deliveries: [{ ticket: '1', volume: 1 }], samples: low ? [{ mark: 'M' }] : [] }, by));
  if (low) id(recordTest({ sampleId: (works().records.find((x) => x.id === r) as Pour).samples[0]!.id, date: today(), size: '150x300', specimens: [{ mark: '1', strength: 20 }, { mark: '2', strength: 20 }] }, by));
  return r;
};
const measure = (o: Parameters<typeof recordMeasure>[0]): Measure => { const m = id(recordMeasure(o, by)); return works().records.find((r) => r.id === m) as Measure; };
const tr = (k: string, p?: Record<string, string | number>) => `${k} ${p?.level ?? ''}`.trim();

beforeEach(() => {
  modelStore.clear(); historyStore.clear(); resultsStore.clear(); uiStore.analysisMode = 'pro';
  modelStore.addMaterial({ name: 'H-30', e: 27000, nu: 0.2, rho: 25, fy: 30, fc: 30 });
  startBuilding({ storeys: 2, height: 3, baseName: 'PB', storeyName: (n) => `P${n}` }, (k) => k);
  const [l0, l1] = currentBuilding().levels;
  addColumn({ x: 0, y: 0 }, l0!.id, 0.3, 0.3); addColumn({ x: 6, y: 0 }, l0!.id, 0.3, 0.3);
  addBeam({ x: 0, y: 0 }, { x: 6, y: 0 }, l1!.id, 0.2, 0.5);
  const w = addWall({ a: { x: 0, y: 4 }, b: { x: 6, y: 4 }, levelId: l0!.id, topLevelId: l1!.id, constructionId: 'bim-w20' });
  addOpening(w, 'bim-d90', 2);
});

describe('the schedule', () => {
  it('is the same phases PRO has, with the architecture after the structure, and every element in one', () => {
    const phases = proposePhases('2026-03-02', 10, tr), site = siteData(), b = currentBuilding();
    expect(phases.map((p) => [p.name, p.start])).toEqual([['site.phase.verticals P1', '2026-03-02'], ['site.phase.horizontals P1', '2026-03-12'], ['works.phase.walls PB', '2026-03-22']]);
    const at = (m: string) => phases.find((p) => p.id === phaseIdOf(b.elements.find((e) => e.mark === m)!, site.assign))?.name;
    expect([at('C1'), at('C2'), at('V1'), at('MA1')]).toEqual(['site.phase.verticals P1', 'site.phase.verticals P1', 'site.phase.horizontals P1', 'works.phase.walls PB']);
    expect(phaseScopes().map((s) => s.elements.size)).toEqual([2, 1, 0]);
    expect(currentSchedule()!.loose).toEqual([]);
  });
  it('an element put in a phase here is there in PRO, and the other way round', () => {
    proposePhases('2026-03-02', 10, tr);
    const [first, second] = siteData().phases, c = currentBuilding().byUid.get(uid('C1'))!;
    assignTo([c.uid], second!.id);
    expect(phaseScopes().find((s) => s.phase.id === second!.id)!.elements).toEqual(new Set([c.piece!.elements[0], currentBuilding().byUid.get(uid('V1'))!.piece!.elements[0]]));
    for (const e of c.piece!.elements) uiStore.selectElement(e); expect(assignSelection(first!.id)).toBe(1); uiStore.clearSelection();
    expect(phaseIdOf(c, siteData().assign)).toBe(first!.id);
    assignTo([c.uid, uid('MA1')], null);
    expect(new Set(currentSchedule()!.loose)).toEqual(new Set([c.uid, uid('MA1')]));
    generatePhases('2026-05-01', 5, tr as never);
    expect(currentSchedule()!.loose).toEqual([uid('MA1')]);
  });
  it('every phase weighs its days, and its progress is the volume built of it', () => {
    proposePhases(day(-20), 10, tr);
    const s0 = currentSchedule()!;
    expect(s0.planned).toBeCloseTo(2 / 3, 9); expect(s0.done).toBe(0);
    pour([uid('C1')], day(-12));
    let s = currentSchedule()!;
    expect(s.rows[0]).toMatchObject({ built: 1, done: expect.closeTo(0.5, 6), started: day(-12), finished: null, state: 'late', lateDays: 10, end: day(-10), expected: day(5), slip: 15 });
    expect(s.done).toBeCloseTo(1 / 6, 6);
    expect(s.rows.slice(1).map((r) => [r.expected, r.slip])).toEqual([[day(15), 15], [day(25), 15]]);
    expect(s.expected).toBe(day(25));
    pour([uid('C2')], day(-9)); pour([uid('V1')], day(-1));
    s = currentSchedule()!;
    expect(s.rows.map((r) => [r.state, r.finished])).toEqual([['done', day(-9)], ['done', day(-1)], ['waiting', null]]);
    expect(s.done).toBeCloseTo(2 / 3, 9); expect(s.expected).toBe(day(10));
    const on = (date: string) => s.curve.find((p) => p.date === date)!;
    expect(on(day(-10)).done).toBeCloseTo(1 / 6, 6); expect(on(day(0)).done).toBeCloseTo(2 / 3, 9); expect(on(day(5))).toEqual({ date: day(5), planned: expect.closeTo(5 / 6, 9), done: null });
    for (const k of ['planned', 'done'] as const) s.curve.reduce((a, p) => { if (p[k] !== null) expect(p[k]!).toBeGreaterThanOrEqual(a - 1e-12); return p[k] ?? a; }, 0);
    expect(s.curve.at(-1)!.planned).toBe(1);
  });
  it('a delay goes on to the phases that wait for it, takes up the slack there is, and not to one already begun', () => {
    const at = (name: string, start: number, days: number) => id(putPhase({ name, start: day(start), days }));
    at('A', -20, 10); const b = at('B', -10, 5), c = at('C', 4, 5), e = at('E', -12, 20);
    const row = (p: string) => currentSchedule()!.rows.find((r) => r.phase.id === p)!;
    expect([row(b).expected, row(c).expected, row(c).slip]).toEqual([day(15), day(20), 11]);
    expect([row(e).expected, row(e).slip]).toEqual([day(20), 12]);
    id(recordProgress({ elements: [], date: day(-3), state: 'started', phaseId: b }, by));
    expect([row(b).expected, row(c).expected]).toEqual([day(5), day(15)]);
    expect(currentSchedule()!.expected).toBe(day(20));
  });
  it('a phase the model has nothing of is marked by itself, and a withdrawn mark no longer counts', () => {
    const p = id(putPhase({ name: 'Obrador', start: day(-5), days: 4 }));
    expect(currentSchedule()!.rows[0]).toMatchObject({ state: 'late', lateDays: 5, uids: [] });
    const r = id(recordProgress({ elements: [], date: day(-1), state: 'done', phaseId: p }, by));
    expect(currentSchedule()!.rows[0]).toMatchObject({ state: 'done', finished: day(-1), done: 1 });
    expect(withdraw(r, 'no era', by)).toBeNull();
    expect(currentSchedule()!.rows[0]!.state).toBe('late');
    expect(recordProgress({ elements: [], date: day(-1), state: 'done', phaseId: 'nada' }, by)).toEqual({ problem: 'notFound' });
    expect(recordProgress({ elements: [], date: day(-1), state: 'done' }, by)).toEqual({ problem: 'elements' });
  });
  it('the agreed plan stays when a phase moves, with those after it or alone', () => {
    proposePhases('2026-03-02', 10, tr);
    expect(setBaseline({ name: ' ', role: '' })).toBe('by'); expect(setBaseline(by)).toBeNull();
    const [a, , c] = siteData().phases;
    id(putPhase({ ...a!, days: 17 }, true));
    expect(siteData().phases.map((p) => p.start)).toEqual(['2026-03-02', '2026-03-19', '2026-03-29']);
    const s = scheduleOf(siteData(), works(), currentBuilding(), '2026-03-12')!;
    expect(s.rows[1]).toMatchObject({ agreed: { start: '2026-03-12', end: '2026-03-22' }, end: '2026-03-29' });
    expect(s.planned).toBeCloseTo(1 / 3, 9);
    id(putPhase({ ...c!, name: 'Mampostería', start: '2026-06-01' }));
    expect(siteData().phases.map((p) => p.start)).toEqual(['2026-03-02', '2026-03-19', '2026-06-01']);
    expect([putPhase({ name: '', start: '2026-01-01', days: 1 }), putPhase({ name: 'x', start: '2026-02-30x', days: 1 }), putPhase({ name: 'x', start: '2026-01-01', days: 0 })]).toEqual([{ problem: 'text' }, { problem: 'date' }, { problem: 'days' }]);
    dropPhase(c!.id);
    expect(currentSchedule()!.loose).toEqual([uid('MA1')]);
  });
  it('is one step to undo and keeps the calculation', () => {
    const was = modelStore.modelVersion;
    proposePhases('2026-03-02', 10, tr); expect(siteData().phases).toHaveLength(3);
    expect(modelStore.modelVersion).toBe(was);
    historyStore.undo(); expect(siteData().phases).toHaveLength(0);
  });
});

describe('the daily report', () => {
  const draft = (o = {}) => ({ date: day(-1), crew: [{ trade: 'Oficial', count: 4 }, { trade: '', count: 0 }], work: 'Encofrado', ...o });
  it('has one in force a day; a correction replaces it with its number', () => {
    const a = id(recordDay(draft(), by));
    expect(works().records[0]).toMatchObject({ number: 1, crew: [{ trade: 'Oficial', count: 4 }], elements: [] });
    expect(recordDay(draft(), by)).toEqual({ problem: 'dayTaken' });
    const b = id(recordDay(draft({ work: 'Encofrado y armado' }), by, a));
    expect(works().records.find((r) => r.id === b)).toMatchObject({ number: 1, replaces: a });
    expect(id(recordDay(draft({ date: day(-2) }), by))).toBeTruthy();
  });
  it('refuses a day to come, a trade with no people and an empty report', () => {
    expect([recordDay(draft({ date: day(1) }), by), recordDay(draft({ crew: [{ trade: 'Ayudante', count: 0 }] }), by), recordDay(draft({ work: ' ' }), by), recordDay(draft(), { name: '', role: '' })]).toEqual(['future', 'crew', 'text', 'by'].map((problem) => ({ problem })));
  });
});

describe('the measure of a period', () => {
  it('takes what was built by its end and nobody measured, once, and the sums close with the project', () => {
    pour([uid('C1')], day(-20)); pour([uid('V1')], day(-5)); id(recordProgress({ elements: [uid('MA1')], date: day(-3), state: 'done' }, by));
    const first = id(recordMeasure({ to: day(-10), held: new Map() }, by)), m1 = works().records.find((r) => r.id === first) as Measure;
    expect(m1).toMatchObject({ number: 1, from: day(-20), to: day(-10) });
    expect(m1.elements.map((e) => e.mark)).toEqual(['C1']);
    const line = (m: Measure, kind: string) => m.lines.find((l) => l.kind === kind)!;
    const column = currentBuilding().byUid.get(uid('C1'))!.volume;
    expect(line(m1, 'column')).toMatchObject({ type: 'H-30', unit: 'volume', total: expect.closeTo(2 * column, 9), before: 0, now: expect.closeTo(column, 9) });
    const second = id(recordMeasure({ to: day(-1), held: new Map() }, by)), m2 = works().records.find((r) => r.id === second) as Measure;
    expect(m2).toMatchObject({ number: 2, from: day(-9) });
    expect(m2.elements.map((e) => e.mark).sort()).toEqual(['MA1', 'V1']);
    expect(line(m2, 'column')).toMatchObject({ before: expect.closeTo(column, 9), now: 0 });
    const wall = currentBuilding().byUid.get(uid('MA1'))!;
    expect(line(m2, 'wall')).toMatchObject({ unit: 'area', now: expect.closeTo(6 * 3 - 0.9 * 2.05, 2), total: wall.area });
    pour([uid('C2')], day(0));
    const m3 = measure({ to: today(), held: new Map() });
    for (const l of m3.lines) expect(l.before + l.now).toBeCloseTo(l.total, 9);
  });
  it('proposes to hold back what has a low strength or an open stop, which the next one takes once it is solved', () => {
    pour([uid('C1')], day(-30), true); pour([uid('C2')], day(-30));
    const q = id(recordIssue({ kind: 'order', title: 'Parar', text: '', elements: [uid('C2')], blocks: true }, by));
    const p = periodTo(day(-1), works(), currentBuilding());
    expect(new Map(p.built.map((x) => [x.element.mark, x.hold]))).toEqual(new Map([['C1', 'low'], ['C2', 'blocked']]));
    const held = new Map(p.built.map((x) => [x.element.uid, x.hold as string]));
    expect(recordMeasure({ to: day(-1), held: new Map([[uid('C1'), ' ']]) }, by)).toEqual({ problem: 'reason' });
    const m = measure({ to: day(-1), held });
    expect([m.elements.length, m.held.length, m.lines.reduce((s, l) => s + l.now, 0)]).toEqual([0, 2, 0]);
    expect(reply(q, 'Resuelto', by, true)).toBeNull();
    expect(new Map(periodTo(today(), works(), currentBuilding()).built.map((x) => [x.element.mark, x.hold]))).toEqual(new Map([['C1', 'low'], ['C2', null]]));
  });
  it('stays as signed when the project changes, and only the last one can be withdrawn', () => {
    pour([uid('C1')], day(-20));
    const a = id(recordMeasure({ to: day(-10), held: new Map() }, by)), lines = (works().records.find((r) => r.id === a) as Measure).lines;
    const b = id(recordMeasure({ to: day(-5), held: new Map() }, by));
    expect(withdraw(a, 'error', by)).toBe('later'); expect(withdraw(b, 'error', by)).toBeNull(); 
    modelStore.batch(() => { modelStore.removeElement(currentBuilding().byUid.get(uid('C1'))!.piece!.elements[0]!); });
    expect((works().records.find((r) => r.id === a) as Measure).lines).toEqual(lines);
    const after = linesOf([], periodTo(today(), works(), currentBuilding()).before, currentBuilding());
    expect(after.find((l) => l.kind === 'column')).toMatchObject({ before: lines.find((l) => l.kind === 'column')!.now });
    expect(recordMeasure({ to: day(-12), held: new Map() }, by)).toEqual({ problem: 'period' });
  });
  it('steel goes by its weight', () => {
    modelStore.clear();
    const steel = modelStore.addMaterial({ name: 'F-24', e: 200000, nu: 0.3, rho: 78.5, fy: 240 }), section = modelStore.addSection({ name: 'IPN 200', a: 0.00334, iz: 2.14e-5, h: 0.2, b: 0.09, shape: 'I', tw: 0.0075, tf: 0.0113 } as never);
    const n = [0, 5].map((x) => modelStore.addNode(x, 0, 3)), e = modelStore.addElement(n[0]!, n[1]!); modelStore.updateElement(e, { materialId: steel, sectionId: section } as never);
    startBuilding({ storeys: 1, height: 3, baseName: 'PB', storeyName: (k) => `P${k}` }, (k) => k);
    const beam = currentBuilding().elements.find((x) => x.source === 'structure')!, [l] = linesOf([beam], new Map(), currentBuilding());
    expect(l).toMatchObject({ unit: 'force', now: expect.closeTo(beam.volume * 78.5, 6) });
    expect(l!.now).toBeGreaterThan(1); expect(l!.now).toBeLessThan(1.6);
  });
});

describe('the bars of a measurement', () => {
  const taken = (kg: Record<string, number>) => commitWorks({ steel: { from: 'x', at: '', code: 'CIRSOC 201-2025', kg } });
  const bars = (m: Measure) => Object.fromEntries(m.lines.filter((l) => l.kind === 'bars').map((l) => [l.type, [l.total, l.before, l.now]]));
  it('each goes to the element its schedule names: a column by its storey, and what has no element is told', () => {
    const [l0, l1, l2] = currentBuilding().levels; addColumn({ x: 0, y: 0 }, l1!.id, 0.3, 0.3);
    const b = currentBuilding(), el = (mark: string) => b.elements.find((e) => e.mark === mark)!, group = (mark: string) => el(mark).piece!.groupId!;
    const marked = [{ key: `column:${group('C1')}:0`, name: 'C1', level: l0!.name }, { key: `line:${group('V1')}`, name: 'V1', level: l1!.name }];
    const r = steelByElement({ marked, rows: [{ elements: [marked[0]!.key, marked[1]!.key], kg: 30 }, { elements: [marked[1]!.key], kg: 12 }, { elements: ['footing:999'], kg: 7 }] }, b);
    expect(r).toEqual({ byUid: { [el('C1').uid]: expect.closeTo(15, 9), [el('V1').uid]: expect.closeTo(27, 9) }, other: 7 }); expect(l2).toBeTruthy();
  });
  it('the bars of a floor go to its slabs by their concrete', () => {
    const l1 = currentBuilding().levels[1]!;
    for (const [x0, x1] of [[0, 2], [2, 6]] as const) addSlab([{ x: x0, y: 0 }, { x: x1, y: 0 }, { x: x1, y: 4 }, { x: x0, y: 4 }], l1.id, 0.15);
    const b = currentBuilding(), slabs = b.elements.filter((e) => e.kind === 'slab'), r = steelByElement({ marked: [{ key: `slabplan:${l1.name}`, name: l1.name, level: l1.name }], rows: [{ elements: [`slabplan:${l1.name}`], kg: 300 }] }, b);
    for (const e of slabs) expect(r.byUid[e.uid]! / e.volume).toBeCloseTo(300 / slabs.reduce((s, x) => s + x.volume, 0), 9);
    expect(r.other).toBe(0); expect(Object.values(r.byUid).reduce((s, x) => s + x, 0)).toBeCloseTo(300, 9);
  });
  it('are measured once with their element, and those owed by an earlier measurement go in the next', () => {
    pour([uid('C1')], day(-20)); expect(bars(measure({ to: day(-15), held: new Map() }))).toEqual({});
    taken({ [uid('C1')]: 40, [uid('C2')]: 42, [uid('V1')]: 90 }); pour([uid('V1')], day(-10));
    expect(periodTo(day(-5), works(), currentBuilding()).owed.map((e) => e.mark)).toEqual(['C1']);
    const second = measure({ to: day(-5), held: new Map() });
    expect(bars(second)).toEqual({ column: [82, 0, 40], beam: [90, 0, 90] }); expect(second.bars!.sort()).toEqual([uid('C1'), uid('V1')].sort());
    pour([uid('C2')], day(-1)); const third = measure({ to: today(), held: new Map() });
    expect(bars(third)).toEqual({ column: [82, 40, 42], beam: [90, 90, 0] });
    for (const l of third.lines.filter((x) => x.kind === 'bars')) expect(l.before + l.now).toBe(l.total);
  });
  it('says which concrete goes without them', () => {
    taken({ [uid('C1')]: 40 });
    expect(withoutBars(currentBuilding().elements.filter((e) => e.piece)).map((e) => e.mark).sort()).toEqual(['C2', 'V1']);
  });
});

describe('the listings', () => {
  const en = (k: string, p?: Record<string, string | number>) => Object.entries(p ?? {}).reduce((s, [a, v]) => s.replaceAll(`{${a}}`, String(v)), (texts as Record<string, string>)[k] ?? k);
  const words = { tr: en, date: (x: string) => x.slice(0, 10), get today() { return today(); } };
  const all = () => LISTINGS.map((l) => worksListing(l, works(), currentBuilding(), currentSchedule(), words));

  it('the log has every record once, in the order they were made, the withdrawn and the corrected ones too', () => {
    const a = pour([uid('C1')], day(-20)), b = id(recordDay({ date: day(-2), crew: [], work: 'Uno' }, by)); id(recordDay({ date: day(-2), crew: [], work: 'Dos' }, by, b));
    withdraw(a, 'otro elemento', by);
    const log = worksListing('log', works(), currentBuilding(), null, words);
    expect(log.rows.map((r) => [r.order, r.what, r.state])).toEqual([[1, 'Pour 1', expect.stringContaining('otro elemento')], [2, 'Daily report 1', 'Corrected by another record'], [3, 'Daily report 1', '']]);
  });
  it('the workbook has one sheet each with the numbers as numbers, and the PDF keeps every word', async () => {
    proposePhases(day(-20), 10, tr); pour([uid('C1')], day(-12), true); pour([uid('V1')], day(-5)); measure({ to: day(-1), held: new Map() });
    const long = 'Encofrado de las columnas del eje uno al tres, armado de la viga principal y limpieza general del obrador antes de la tormenta'; id(recordDay({ date: day(-2), crew: [{ trade: 'Oficial', count: 3 }], work: long, incidents: 'Se suspendió la tarea por lluvia a partir de las catorce horas' }, by));
    const X = await import('xlsx'), wb = X.read(listingsWorkbook(X, all(), 'es'), { type: 'array' });
    expect(wb.SheetNames).toHaveLength(LISTINGS.length);
    const sheet = X.utils.sheet_to_json<Record<string, unknown>>(wb.Sheets['Measurements']!);
    expect(sheet.every((r) => typeof r['This period'] === 'number')).toBe(true);
    const pages = paperPages(all(), 'es', 'Casa'), printed = pages.flatMap((p) => p.primitives.flatMap((q) => (q.kind === 'text' ? [q.text] : []))).join(' ');
    for (const word of `${long} a partir de las catorce horas`.split(' ')) expect(printed).toContain(word);
    for (const p of pages) for (const q of p.primitives) if (q.kind === 'text') { expect(q.at.y).toBeGreaterThan(4); expect(q.at.y).toBeLessThan(206); expect(q.at.x).toBeLessThanOrEqual(284); expect(q.height).toBeGreaterThan(2.7); }
    expect(new TextDecoder('latin1').decode(sheetsToPdf(pages, 'x').slice(0, 5))).toBe('%PDF-');
  });
  it('a long record is one row: one rule under it however many lines it takes, and nothing of it is lost over pages', () => {
    const words = Array.from({ length: 900 }, (_, i) => `palabra${i}`), one = (text: string) => ({ id: 'x', title: 'T', columns: [{ key: 'n', label: 'N' }, { key: 'a', label: 'Detalle' }], rows: [{ n: '1', a: text }, { n: '2', a: 'corto' }] });
    const rules = (ps: ReturnType<typeof paperPages>) => ps.flatMap((p) => p.primitives).filter((q) => q.kind === 'line' && Math.abs(q.a.y - q.b.y) < 1e-9).length;
    expect(rules(paperPages([one('corto')], 'es', ''))).toBe(rules(paperPages([one(words.slice(0, 120).join(' '))], 'es', '')));
    const pages = paperPages([one(words.join(' '))], 'es', ''), text = pages.flatMap((p) => p.primitives).flatMap((q) => (q.kind === 'text' ? q.text.split(' ') : []));
    for (const w of words) expect(text.filter((x) => x === w)).toHaveLength(1);
    expect(pages.length).toBeGreaterThan(1);
  });
  it('the summary counts records and not the rows of their tables, and what is empty takes no page', () => {
    proposePhases(day(-20), 10, tr); pour([uid('C1')], day(-12)); pour([uid('V1')], day(-12)); measure({ to: day(-1), held: new Map() });
    const count = (k: string) => all()[0]!.rows.find((r) => r.what === en(`works.list.${k}`))!.value;
    expect([count('measures'), count('pours'), count('days'), count('log'), count('rebar')]).toEqual(['1', '2', '0', '3', '0']);
    expect(worksListing('measures', works(), currentBuilding(), null, words).rows.length).toBeGreaterThan(1);
    expect(withContent(all()).map((l) => l.id)).toEqual(['summary', 'log', 'schedule', 'pours', 'measures', 'elements']);
  });
  it('a document has one decimal sign, and a ticket keeps its own', () => {
    const c = id(recordPour({ elements: [uid('C1')], date: day(-2), fc: 30, age: 28, deliveries: [{ ticket: '0004-11.5', volume: 7.25 }], samples: [] }, by)), r = works().records.find((x) => x.id === c)!;
    const es = { ...words, figures: inLocale('es') };
    expect(gist(r, works(), es)).toContain('7,25 m³, 30,0 MPa'); expect(gist(r, works(), words)).toContain('7.25 m³, 30.0 MPa');
    expect(worksListing('pours', works(), currentBuilding(), null, es).rows[0]).toMatchObject({ ticket: '0004-11.5' });
  });
  it('an empty site still gives every listing', () => { expect(all().map((l) => l.columns.length > 0 && l.title !== `works.list.${l.id}`)).toEqual(LISTINGS.map(() => true)); });
});
