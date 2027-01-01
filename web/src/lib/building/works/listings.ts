import { cellText, toPdfPages, type Listing, type ListingColumn, type ListingValue } from '../../listings/listing';
import { toQ, toVolume, unitQ, volumeUnit } from '../../store/display-units.svelte';
import type { Building } from '../building';
import { figure, saySize, sayStress, sayVolume, volumeFigure } from '../format';
import { toBuild, type Schedule } from './schedule';
import { inForce, isDay, isIssue, isMeasure, isOpen, isPour, isProgress, isRebar, statusOf } from './state';
import { limitsFor, testResult } from './strength';
import type { Measure, MeasureUnit, Pour, WorksData, WorksRecord } from './types';
import { isQuiet, pourWatch } from './watch';

type Tr = (key: string, params?: Record<string, string | number>) => string;
export interface Words { tr: Tr; date: (iso: string) => string; today: string }

export const LISTINGS = ['summary', 'log', 'schedule', 'days', 'pours', 'tests', 'rebar', 'issues', 'measures', 'elements'] as const;
export type WorksListing = (typeof LISTINGS)[number];

const quantity = (u: MeasureUnit): string => (u === 'volume' ? volumeUnit() : unitQ(u === 'area' ? 'planArea' : 'force'));
export const measured = (v: number, u: MeasureUnit): string => (u === 'volume' ? volumeFigure(v) : figure(v, u === 'area' ? 'planArea' : 'force', 2));
export const measureUnit = quantity;
const exact = (v: number, u: MeasureUnit): number => (u === 'volume' ? toVolume(v) : toQ(v, u === 'area' ? 'planArea' : 'force'));

const col = (key: string, label: string, o: Partial<ListingColumn> = {}): ListingColumn => ({ key, label, ...o });
const right = { align: 'right' as const };
const marks = (r: WorksRecord) => r.elements.map((e) => e.mark).join(', ');

function oddities(p: Pour, d: WorksData, tr: Tr): string {
  const w = pourWatch(p, d);
  return isQuiet(w) ? '' : `${tr('works.watch.look')} ${[...(w.volume ? [tr(`works.watch.short.${w.volume.sense}`)] : []), ...(w.noSteel.length ? [tr('works.watch.short.noSteel')] : []), ...(w.lateSteel.length ? [tr('works.watch.short.lateSteel')] : [])].join(', ')}.`;
}

/** What a record says, in a line: the log's own words for it. */
export function gist(r: WorksRecord, d: WorksData, { tr }: Words): string {
  if (isPour(r)) return [`${marks(r)}.`, `${sayVolume(r.deliveries.reduce((s, x) => s + x.volume, 0))}, ${sayStress(r.fc)}.`, oddities(r, d, tr)].filter(Boolean).join(' ');
  if (isRebar(r)) return `${marks(r)}. ${tr(`works.result.${r.result}`)}.`;
  if (isIssue(r)) return `${r.title}${r.text ? `. ${r.text}` : ''}`;
  if (isDay(r)) return [r.work, r.incidents].filter(Boolean).join('. ');
  if (isMeasure(r)) return tr('works.measure.gist', { n: r.elements.length, h: r.held.length });
  return `${r.elements.length ? `${marks(r)}. ` : ''}${tr(`works.state.${r.state === 'done' ? 'done' : 'started'}`)}.`;
}

export function worksListing(id: WorksListing, d: WorksData, b: Building, plan: Schedule | null, w: Words): Listing {
  const { tr, date } = w, live = inForce(d.records, d.withdrawn), alive = new Set(live.map((r) => r.id)), tests = inForce(d.tests, []);
  const who = (r: { by: string; role?: string }) => (r.role ? `${r.by}, ${r.role}` : r.by);
  const level = (x: string) => b.levels.find((l) => l.id === x)?.name ?? '';
  const out = (columns: ListingColumn[], rows: Array<Record<string, ListingValue>>, notes?: string[]): Listing => ({ id, title: tr(`works.list.${id}`), columns, rows, ...(notes?.length ? { notes } : {}) });
  const pct = (v: number) => Math.round(v * 1000) / 10;
  const num = col('n', tr('works.numberShort')), on = col('date', tr('works.date')), by = col('by', tr('works.signedBy'));
  switch (id) {
    case 'summary': {
      const rows: Array<Record<string, ListingValue>> = LISTINGS.filter((x) => x !== 'summary').map((x) => ({ what: tr(`works.list.${x}`), value: String(worksListing(x, d, b, plan, w).rows.length) }));
      if (plan) rows.unshift({ what: tr('works.plan.planned'), value: `${pct(plan.planned)} %` }, { what: tr('works.plan.done'), value: `${pct(plan.done)} %` }, { what: tr('works.plan.end'), value: date(plan.end) }, { what: tr('works.plan.expected'), value: date(plan.expected) });
      return out([col('what', tr('works.list.summary')), col('value', date(w.today), right)], rows);
    }
    case 'log': {
      const state = (r: WorksRecord) => { const gone = d.withdrawn.find((x) => x.recordId === r.id); return gone ? tr('works.withdrawn', { who: gone.by, d: date(gone.at), why: gone.reason }) : !alive.has(r.id) ? tr('works.replaced') : isIssue(r) ? tr(isOpen(d, r) ? 'works.open' : 'works.closed') : ''; };
      return out([col('order', tr('works.numberShort'), { ...right, digits: 0 }), col('at', tr('works.recordedAt')), on, col('what', tr('works.kind')), col('text', tr('works.detail')), by, col('state', tr('works.state'))],
        [...d.records].sort((x, y) => x.at.localeCompare(y.at)).map((r, i) => ({ order: i + 1, at: date(r.at), date: date('date' in r ? r.date : r.at), what: tr(`works.recordN.${r.kind}`, { n: r.number }), text: [gist(r, d, w), r.note].filter(Boolean).join(' '), by: who(r), state: state(r) })), [tr('works.list.logNote')]);
    }
    case 'schedule': return out([col('name', tr('works.plan.phase')), col('start', tr('works.plan.start')), col('end', tr('works.plan.end')), col('days', tr('works.days'), { ...right, digits: 0 }), col('agreed', tr('works.plan.agreedEnd')), col('from', tr('works.plan.started')), col('to', tr('works.plan.finished')), col('done', tr('works.plan.done'), { ...right, unit: '%', digits: 1 }), col('state', tr('works.state'))],
      (plan?.rows ?? []).map((r) => ({ name: r.phase.name, start: date(r.phase.start), end: date(r.end), days: r.phase.days, agreed: r.agreed ? date(r.agreed.end) : null, from: r.started ? date(r.started) : null, to: r.finished ? date(r.finished) : null, done: pct(r.done), state: r.state === 'late' ? tr('works.plan.lateBy', { n: r.lateDays }) : tr(`works.plan.state.${r.state}`) })), d.baseline ? [tr('works.plan.agreedOn', { d: date(d.baseline.at), who: d.baseline.by })] : []);
    case 'days': return out([on, col('weather', tr('works.weather')), col('crew', tr('works.day.crew')), col('people', tr('works.day.people'), { ...right, digits: 0 }), col('work', tr('works.day.work')), col('incidents', tr('works.day.incidents')), col('lost', tr('works.day.lost'), { ...right, unit: 'h', digits: 1 }), by],
      live.filter(isDay).sort((x, y) => x.date.localeCompare(y.date)).map((r) => ({ date: date(r.date), weather: r.weather ?? '', crew: r.crew.map((c) => `${c.count} ${c.trade}`).join(', '), people: r.crew.reduce((s, c) => s + c.count, 0), work: [r.work, r.equipment].filter(Boolean).join('. '), incidents: r.incidents ?? '', lost: r.lostHours ?? null, by: who(r) })));
    case 'pours': return out([num, on, col('elements', tr('works.elements')), col('fc', tr('works.strength'), { ...right, unit: unitQ('stress'), digits: 1 }), col('ticket', tr('works.ticket')), col('volume', tr('works.volume'), { ...right, unit: volumeUnit() }), col('slump', tr('works.slump')), col('temp', tr('works.temperature'), { unit: '°C', ...right, digits: 0 }), col('samples', tr('works.samples')), col('notes', tr('works.note'))],
      live.filter(isPour).sort((x, y) => x.date.localeCompare(y.date) || x.number - y.number).flatMap((p) => (p.deliveries.length ? p.deliveries : [null]).map((x, i) => ({ n: String(p.number), date: date(p.date), elements: marks(p), fc: toQ(p.fc, 'stress'), ticket: x?.ticket ?? '', volume: x ? toVolume(x.volume) : null, slump: x?.slump !== undefined ? saySize(x.slump) : '', temp: x?.temperature ?? null, samples: p.samples.filter((s) => (x ? s.deliveryId === x.id || (!s.deliveryId && i === 0) : true)).map((s) => s.mark).join(', '), notes: i ? '' : [oddities(p, d, tr), p.note].filter(Boolean).join(' ') }))));
    case 'tests': return out([col('mark', tr('works.sample')), col('pour', tr('works.pour')), col('date', tr('works.brokenOn')), col('age', tr('works.days'), { ...right, digits: 0 }), col('specimens', tr('works.specimens')), col('mean', tr('works.result'), { ...right, unit: unitQ('stress'), digits: 1 }), col('least', tr('works.leastEach'), { ...right, unit: unitQ('stress'), digits: 1 }), col('state', tr('works.state'))],
      live.filter(isPour).flatMap((p) => p.samples.flatMap((s) => tests.filter((x) => x.sampleId === s.id).map((x) => { const r = testResult(x, p.date), least = limitsFor(p.fc, d.criterion).each; return { mark: s.mark, pour: String(p.number), date: date(x.date), age: r.ageDays, specimens: x.specimens.map((v) => figure(v.strength, 'stress', 1)).join(' · '), mean: toQ(r.mean, 'stress'), least: toQ(least, 'stress'), state: tr(`works.test.${r.state !== 'valid' ? r.state : r.ageDays < p.age ? 'early' : r.mean < least ? 'low' : 'ok'}`) }; }))));
    case 'rebar': return out([num, on, col('elements', tr('works.elements')), col('result', tr('works.result')), col('wrong', tr('works.whatIsWrong')), by], live.filter(isRebar).map((r) => ({ n: String(r.number), date: date(r.date), elements: marks(r), result: tr(`works.result.${r.result}`), wrong: Object.entries(r.items).filter(([, x]) => x?.result === 'bad').map(([k, x]) => `${tr(`works.rebar.${k}`)}${x!.note ? `: ${x!.note}` : ''}`).join('. '), by: who(r) })));
    case 'issues': return out([col('what', tr('works.kind')), on, col('text', tr('works.detail')), col('elements', tr('works.elements')), col('due', tr('works.due')), col('answers', tr('works.reply')), col('state', tr('works.state'))], live.filter(isIssue).map((r) => ({ what: tr(`works.recordN.${r.kind}`, { n: r.number }), date: date(r.at), text: gist(r, d, w), elements: marks(r), due: r.due ? date(r.due) : '', answers: (d.replies[r.id] ?? []).filter((x) => x.text).map((x) => `${x.by}: ${x.text}`).join(' / '), state: tr(isOpen(d, r) ? 'works.open' : 'works.closed') })));
    case 'measures': return out([num, col('from', tr('works.measure.from')), col('to', tr('works.measure.to')), ...itemColumns(tr)], live.filter(isMeasure).sort((x, y) => x.to.localeCompare(y.to)).flatMap((m) => m.lines.filter((l) => l.now > 1e-9).map((l) => ({ n: String(m.number), from: date(m.from), to: date(m.to), ...itemRow(l, tr) }))));
    case 'elements': return out([col('kind', tr('bim.kindLabel')), col('mark', tr('bim.mark')), col('level', tr('bim.level')), col('state', tr('works.state')), on, col('samples', tr('works.samples')), col('changed', tr('works.board.changed'))], toBuild(b).map((e) => { const s = statusOf(e.uid, d, b, w.today); return { kind: tr(`bim.kind.${e.kind}`), mark: e.mark, level: level(e.levelId), state: tr(`works.state.${s.state}`), date: s.pours.at(-1) ? date(s.pours.at(-1)!.date) : s.progress.at(-1) ? date(s.progress.at(-1)!.date) : '', samples: s.samples.map((x) => x.mark).join(', '), changed: s.changed ? tr(`works.change.${s.changed}`) : '' }; }));
  }
}

const itemColumns = (tr: Tr): ListingColumn[] => [col('item', tr('works.measure.item')), col('type', tr('bim.type')), col('unit', tr('works.measure.unit')), col('total', tr('works.measure.total'), right), col('before', tr('works.measure.before'), right), col('now', tr('works.measure.now'), right), col('sum', tr('works.measure.sum'), right), col('part', '%', { ...right, digits: 1 })];
const itemRow = (l: Measure['lines'][number], tr: Tr): Record<string, ListingValue> => ({ item: tr(`bim.kind.${l.kind}`), type: l.type, unit: quantity(l.unit), total: exact(l.total, l.unit), before: exact(l.before, l.unit), now: exact(l.now, l.unit), sum: exact(l.before + l.now, l.unit), part: l.total > 1e-9 ? Math.round(((l.before + l.now) / l.total) * 1000) / 10 : null });

/** One period's sheet to be signed. */
export function measureListing(m: Measure, { tr, date }: Words): Listing {
  const line = '______________________________';
  return { id: `measure-${m.number}`, title: tr('works.measure.title', { n: m.number, a: date(m.from), b: date(m.to) }), columns: itemColumns(tr), rows: m.lines.map((l) => itemRow(l, tr)), notes: [
    `${tr('works.elements')}: ${marks(m) || '—'}`, ...m.held.map((h) => `${tr('works.measure.held')}: ${h.mark}. ${h.reason}`), ...(m.note ? [m.note] : []), tr('works.recordedBy', { who: m.role ? `${m.by}, ${m.role}` : m.by }), '', `${tr('works.signDirector')} ${line}     ${tr('works.signBuilder')} ${line}`,
  ] };
}

const LINE = 150, GAP = 2.5, LEAST = 14;
function foldText(text: string, width: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/)) {
    let w = word;
    while (w.length > width) { if (line) { out.push(line); line = ''; } out.push(w.slice(0, width)); w = w.slice(width); }
    if (line && line.length + 1 + w.length > width) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  return [...out, line];
}

/** The listing with what does not fit its column carried to rows under it, so that an A4 page holds every word. */
export function folded(l: Listing, locale: string): Listing {
  const text = l.rows.map((r) => l.columns.map((c) => cellText(r[c.key] ?? null, c, locale)));
  const head = l.columns.map((c) => (c.unit ? `${c.label} (${c.unit})` : c.label).length), want = l.columns.map((_, j) => Math.max(head[j]!, ...text.map((r) => r[j]!.length)));
  const room = LINE - GAP * l.columns.length, width = [...want];
  for (let guard = 0; guard < 400 && width.reduce((s, x) => s + x, 0) > room; guard++) {
    const j = width.reduce((best, x, k) => (x - Math.max(head[k]!, LEAST) > width[best]! - Math.max(head[best]!, LEAST) ? k : best), 0);
    if (width[j]! <= Math.max(head[j]!, LEAST)) break;
    width[j]!--;
  }
  const rows = text.flatMap((r) => { const cells = r.map((c, j) => foldText(c, width[j]!)), high = Math.max(...cells.map((c) => c.length)); return Array.from({ length: high }, (_, i) => Object.fromEntries(l.columns.map((c, j) => [c.key, cells[j]![i] ?? '']))); });
  return { ...l, columns: l.columns.map(({ digits: _, ...c }) => c), rows, ...(l.notes ? { notes: l.notes.flatMap((n) => foldText(n, 165)) } : {}) };
}
type Page = ReturnType<typeof toPdfPages>[number];
const PER_PAGE = 26, NOTES_LEFT = 3, NOTE_LINES = 36;
function pagesOf(l: Listing, locale: string, project: string): Page[] {
  const f = folded(l, locale), notes = f.notes ?? [], last = f.rows.length % PER_PAGE || (f.rows.length ? PER_PAGE : 0);
  if (notes.length <= NOTES_LEFT + Math.floor(((PER_PAGE - last) * 6) / 4.5)) return toPdfPages(f, locale, project);
  const { notes: _, ...table } = f, pages = toPdfPages(table, locale, project), { width, height } = pages[0]!;
  for (let i = 0; i < notes.length; i += NOTE_LINES) pages.push({ width, height, primitives: [{ kind: 'text', layer: 'TB-TEXT', at: { x: 12, y: height - 18 }, text: l.title, height: 4.5 }, ...notes.slice(i, i + NOTE_LINES).map((text, k) => ({ kind: 'text' as const, layer: 'TB-TEXT' as const, at: { x: 12, y: height - 30 - k * 4.5 }, text, height: 2.2 }))] });
  return pages;
}
export const pdfPages = (ls: readonly Listing[], locale: string, project: string): Page[] => ls.flatMap((l) => pagesOf(l, locale, project));
