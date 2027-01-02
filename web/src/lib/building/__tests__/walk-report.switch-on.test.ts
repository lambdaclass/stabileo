import fc from 'fast-check';
import { beforeEach, describe, expect, it } from 'vitest';
import { tp } from '../../i18n';
import { historyStore, modelStore, tabManager } from '../../store';
import { siteData } from '../../store/site.svelte';
import { exampleWorks } from '../examples';
import { currentBuilding } from '../project';
import { addDays, currentSchedule } from '../works/schedule';
import { concreteToBuild, inForce, isPour, summaryOf } from '../works/state';
import { today, works } from '../works/records';
import { sheetsToPdf } from '../../sheets/to-pdf';
import { dayOf, marksToSend, progressBetween } from '../walk/report-data';
import { marksPages, progressPages, type MarkPictures, type ReportHead, type ReportWords } from '../walk/report-pages';
import { LEFT, reportStyle, RIGHT, type Picture, type ReportPage } from '../walk/report-paper';
import { pieceRound } from '../walk/report-piece';
import { textUnits } from '../../sheets/primitives';
import type { Mark, MarkNote, MarkState, WalkData } from '../walk/types';

const note = (state?: MarkState, o: Partial<MarkNote> = {}): MarkNote => ({ id: 'n', at: '2027-01-05T12:00:00Z', by: 'R', text: '', ...(state ? { state } : {}), ...o });
const mark = (number: number, o: Partial<Mark> = {}): Mark => ({ id: `k${number}`, number, walkId: 'w1', at: '2027-01-02T12:00:00Z', by: 'A', kind: 'fix', text: `Marca ${number}`, spot: {}, elements: [], photos: [], notes: [], ...o });
const walks = [{ id: 'w1', number: 1, at: '2027-01-02T12:00:00Z', by: 'A', closedAt: '2027-01-02T13:00:00Z' }, { id: 'w2', number: 2, at: '2027-01-09T12:00:00Z', by: 'A' }];
const data = (marks: Mark[]): WalkData => ({ plans: [], walks, marks });
const numbers = (l: readonly Mark[]) => l.map((m) => m.number);

describe('which marks go to the contractor', () => {
  const d = data([mark(1), mark(2, { to: 'Pinturas', due: '2027-01-09' }), mark(3, { to: 'Pinturas', due: '2027-01-04' }), mark(4, { kind: 'progress' }), mark(5, { notes: [note('closed')] }), mark(6, { notes: [note('void')] }), mark(7, { walkId: 'w2' }), mark(8, { notes: [note('fixed')] }), mark(9, { to: 'Pinturas', notes: [note(undefined, { to: 'Yeso' })] })]);
  it('are the pending ones of closed walks, by who and by date', () => expect(numbers(marksToSend(d, {}))).toEqual([1, 8, 3, 2, 9]));
  it('of one walk are all it found, closed ones too, and never the void or the progress', () => expect(numbers(marksToSend(d, { walkId: 'w1' })).sort()).toEqual([1, 2, 3, 5, 8, 9]));
  it('of a walk still open are none', () => expect(marksToSend(d, { walkId: 'w2' })).toEqual([]));
  it('for one of them are those given to them last', () => { expect(numbers(marksToSend(d, { to: 'Pinturas' }))).toEqual([3, 2]); expect(numbers(marksToSend(d, { to: 'Yeso' }))).toEqual([9]); });
});

const words: ReportWords = { tr: (k, p) => `${k}${p ? `(${Object.values(p).join()})` : ''}`, date: (x) => x.slice(0, 10), volume: (v) => `${v}`, where: () => 'Piso 1 · C3' };
const head: ReportHead = { project: 'Casa', number: 4, date: '2027-01-10', by: 'Ana', to: '', note: '' };
const jpeg = (width: number, height: number): Picture => ({ jpeg: Uint8Array.from([255, 216, 0, 128, 200, 255, 217]), width, height });
const texts = (ps: readonly ReportPage[]) => ps.flatMap((p) => p.primitives.flatMap((x) => (x.kind === 'text' ? [x.text] : [])));
const shown = (marks: Mark[], pictures = new Map<string, MarkPictures>()) => marksPages(marks, pictures, head, undefined, { open: 1, late: 0, fixed: 0 }, words);

describe('the pages for the contractor', () => {
  it('say of each mark what, where, for whom, by when and what was answered', () => {
    const t = texts(shown([mark(7, { text: 'Fisura', to: 'Pinturas', due: '2027-01-09', blocks: true, notes: [note(undefined, { text: 'Se pica el lunes' })] })])).join('\n');
    for (const s of ['7', 'Fisura', 'Piso 1 · C3', 'works.mark.to: Pinturas', 'works.due: 2027-01-09', 'works.blocks', 'R: Se pica el lunes', 'works.report.received']) expect(t).toContain(s);
  });
  it('a date already gone is in red, and once fixed it is not asked for', () => {
    const due = (m: Mark) => shown([m]).flatMap((p) => p.primitives).find((x) => x.kind === 'text' && x.text.startsWith('works.due'));
    expect(due(mark(1, { due: '2027-01-09' }))).toMatchObject({ layer: 'red' }); expect(due(mark(1, { due: '2027-01-10' }))).toMatchObject({ layer: 'ink' }); expect(due(mark(1, { due: '2027-01-09', notes: [note('fixed')] }))).toBeUndefined();
  });
  it('hold everything inside the paper, whatever is written and photographed, and lose no photograph', () => {
    const word = fc.string({ unit: fc.constantFrom('a', 'M', 'ñ', ' ', '漢', '.'), maxLength: 260 }), pic = fc.record({ w: fc.integer({ min: 200, max: 1100 }), h: fc.integer({ min: 200, max: 1100 }) }).map(({ w, h }) => jpeg(w, h));
    fc.assert(fc.property(fc.array(fc.record({ text: word, page: fc.option(pic, { nil: null }), photos: fc.array(pic, { maxLength: 7 }), notes: fc.array(word, { maxLength: 3 }) }), { minLength: 1, maxLength: 9 }), (ms) => {
      const marks = ms.map((m, i) => mark(i + 1, { text: m.text, notes: m.notes.map((text) => note(undefined, { text })) })), pages = shown(marks, new Map(ms.map((m, i) => [`k${i + 1}`, { page: m.page, pageName: 'E-03 · B', photos: m.photos }])));
      expect(pages.flatMap((p) => p.images)).toHaveLength(ms.reduce((s, m) => s + m.photos.length + (m.page ? 1 : 0), 0));
      for (const p of pages) {
        for (const i of p.images) { expect(i.x).toBeGreaterThanOrEqual(LEFT - 1e-6); expect(i.x + i.w).toBeLessThanOrEqual(RIGHT + 1e-6); expect(i.y).toBeGreaterThan(11); expect(i.y + i.h).toBeLessThanOrEqual(p.height - 14); expect(i.w / i.h).toBeCloseTo(i.width / i.height, 6); }
        for (const a of p.images) for (const b of p.images) if (a !== b) expect(a.x + a.w <= b.x + 1e-6 || b.x + b.w <= a.x + 1e-6 || a.y + a.h <= b.y + 1e-6 || b.y + b.h <= a.y + 1e-6).toBe(true);
        for (const x of p.primitives) if (x.kind === 'text') { expect(x.at.y).toBeGreaterThan(8); expect(x.at.y).toBeLessThan(p.height - 8); if (x.align === undefined) expect(x.at.x + textUnits(x.text) * x.height * 0.53).toBeLessThanOrEqual(RIGHT + 0.5); }
      }
    }), { numRuns: 60 });
  });
});

describe('the piece of a drawing round a mark', () => {
  it('has the mark and all that was drawn round it, and stays on the page', () => {
    const u = fc.double({ min: 0, max: 1, noNaN: true });
    fc.assert(fc.property(u, u, fc.array(fc.tuple(u, u), { maxLength: 6 }), fc.double({ min: 0.4, max: 1.6, noNaN: true }), (x, y, ink, ratio) => {
      const at = { x, y: y * ratio }, all = [at, ...ink.map(([a, b]) => ({ x: a, y: b * ratio }))], p = pieceRound(at, all.slice(1), ratio, 0.75), h = p.w * 0.75;
      for (const q of all) { expect(q.x).toBeGreaterThanOrEqual(p.x - 1e-9); expect(q.x).toBeLessThanOrEqual(p.x + p.w + 1e-9); expect(q.y).toBeGreaterThanOrEqual(p.y - 1e-9); expect(q.y).toBeLessThanOrEqual(p.y + h + 1e-9); }
      if (p.w <= 1) { expect(p.x).toBeGreaterThanOrEqual(-1e-9); expect(p.x + p.w).toBeLessThanOrEqual(1 + 1e-9); }
    }));
  });
});

describe('the file', () => {
  it('carries each picture whole, and where its objects are is where it says', () => {
    const bytes = sheetsToPdf(shown([mark(1), mark(2)], new Map([['k1', { page: jpeg(800, 600), pageName: 'E', photos: [jpeg(600, 800)] }], ['k2', { page: null, pageName: '', photos: [jpeg(500, 500)] }]])), 'x', reportStyle), s = Array.from(bytes, (b) => String.fromCharCode(b)).join('');
    expect(s.match(/\/Subtype \/Image/g)).toHaveLength(3); expect(s.split(String.fromCharCode(255, 216, 0, 128, 200, 255, 217))).toHaveLength(4);
    const offsets = [...s.slice(s.lastIndexOf('xref\n0')).matchAll(/^(\d{10}) 00000 n/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(s.startsWith(`${i + 1} 0 obj`, o)).toBe(true));
  });
  it('without pictures is the one it was', () => expect(sheetsToPdf([{ width: 10, height: 10, primitives: [] }], 't')).toEqual(sheetsToPdf([{ width: 10, height: 10, primitives: [], images: [] }], 't')));
});

it('a moment belongs to the day it is here', () => { const late = new Date(2027, 0, 3, 23, 30); expect(dayOf(late.toISOString())).toBe('2027-01-03'); expect(dayOf('2027-01-03')).toBe('2027-01-03'); });

describe('the progress between two days', () => {
  beforeEach(() => { tabManager.createTab(); modelStore.clear(); historyStore.clear(); exampleWorks(tp); });
  const between = (from: string, until: string, walk?: WalkData) => progressBetween(from, until, { ...works(), ...(walk ? { walk } : {}) }, siteData(), currentBuilding());
  const at = (day: string) => `${day}T12:00:00`;
  it('as of today is what the board and the schedule say', () => {
    const r = between('2000-01-01', today()), s = summaryOf(works(), currentBuilding(), today());
    expect(r.concrete!.now).toBeCloseTo(s.poured / s.concrete, 9); expect(r.concrete!.before).toBe(0); expect(r.volume).toBeCloseTo(s.poured, 9);
    expect(r.plan).toMatchObject({ done: currentSchedule()!.done, planned: currentSchedule()!.planned, expected: currentSchedule()!.expected });
  });
  it('in two halves adds up to the whole, and a day is counted once', () => {
    const days = inForce(works().records, works().withdrawn).filter(isPour).map((p) => p.date).sort(), cut = days[Math.floor(days.length / 2)]!, all = between(days[0]!, today()), a = between(days[0]!, cut), b = between(addDays(cut, 1), today());
    expect(a.pours).toBeGreaterThan(0); expect(b.pours).toBeGreaterThan(0); expect(a.pours + b.pours).toBe(all.pours); expect(a.volume + b.volume).toBeCloseTo(all.volume, 9);
    expect(b.concrete!.before).toBeCloseTo(a.concrete!.now, 9);
    const total = currentBuilding().elements.filter(concreteToBuild).reduce((s, e) => s + e.volume, 0); expect((b.concrete!.now - b.concrete!.before) * total).toBeCloseTo(b.volume, 9);
  });
  it('a past period does not know what came after it', () => {
    const d = { plans: [], walks, marks: [mark(1, { at: at('2026-12-10'), due: '2026-12-12', notes: [note('closed', { at: at('2026-12-20') })] }), mark(2, { at: at('2026-12-21') }), mark(3, { kind: 'progress' as const, at: at('2026-12-15') }), mark(4, { kind: 'progress' as const, at: at('2026-12-16'), walkId: 'w2' })] };
    expect(between('2026-12-08', '2026-12-15', d)).toMatchObject({ marks: { open: 1, late: 1, fixed: 0, closed: 0 } }); expect(numbers(between('2026-12-08', '2026-12-15', d).photos)).toEqual([3]);
    expect(between('2026-12-16', '2026-12-31', d)).toMatchObject({ marks: { open: 1, late: 0, fixed: 0, closed: 1 }, photos: [] });
  });
  it('tells the client how many marks there are and nothing of what they say', () => {
    const d = { plans: [], walks, marks: [mark(1, { text: 'Armadura al aire', to: 'Pérez', at: at(today()) }), mark(2, { kind: 'progress' as const, text: 'Losa terminada', at: at(today()) })] }, r = between(addDays(today(), -7), today(), d);
    const pages = (withMarks: boolean) => texts(progressPages(r, new Map([['k2', { page: null, pageName: '', photos: [jpeg(400, 300)] }]]), head, { from: addDays(today(), -7), until: today() }, withMarks, words)).join('\n');
    expect(pages(true)).toContain('Losa terminada'); expect(pages(true)).toContain('works.report.counts(1,0,0)'); expect(pages(true)).not.toContain('Armadura'); expect(pages(true)).not.toContain('Pérez'); expect(pages(false)).not.toContain('works.report.counts');
  });
});
