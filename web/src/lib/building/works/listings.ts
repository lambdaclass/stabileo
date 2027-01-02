import type { Listing, ListingColumn, ListingValue } from '../../listings/listing';
import { toQ, toVolume, unitQ, volumeUnit } from '../../store/display-units.svelte';
import type { Building } from '../building';
import { figure, massUnit, saySize, sayStress, sayVolume, toMass, volumeFigure } from '../format';
import { toBuild, type Schedule } from './schedule';
import { inForce, isDay, isIssue, isMeasure, isOpen, isPour, isRebar, statusOf } from './state';
import { ruleFor, verdictOf } from './project-rule';
import { testResult } from './strength';
import type { Measure, MeasureUnit, Pour, WorksData, WorksRecord } from './types';
import { isQuiet, pourWatch } from './watch';

type Tr = (key: string, params?: Record<string, string | number>) => string;
export interface Words { tr: Tr; date: (iso: string) => string; today: string; /** How a figure inside a text is written, as it comes on screen. */ figures?: (s: string) => string }

export const LISTINGS = ['summary', 'log', 'schedule', 'days', 'pours', 'tests', 'rebar', 'issues', 'measures', 'elements'] as const;
export type WorksListing = (typeof LISTINGS)[number];

const quantity = (u: MeasureUnit): string => (u === 'mass' ? massUnit() : u === 'volume' ? volumeUnit() : unitQ(u === 'area' ? 'planArea' : 'force'));
export const measured = (v: number, u: MeasureUnit): string => (u === 'mass' ? toMass(v).toFixed(0) : u === 'volume' ? volumeFigure(v) : figure(v, u === 'area' ? 'planArea' : 'force', 2));
export const measureUnit = quantity;
const exact = (v: number, u: MeasureUnit): number => (u === 'mass' ? toMass(v) : u === 'volume' ? toVolume(v) : toQ(v, u === 'area' ? 'planArea' : 'force'));

const col = (key: string, label: string, o: Partial<ListingColumn> = {}): ListingColumn => ({ key, label, ...o });
const right = { align: 'right' as const };
const marks = (r: WorksRecord) => r.elements.map((e) => e.mark).join(', ');

/** Sentences one after another, each with its own full stop. */
const sentences = (...l: Array<string | undefined>): string => l.filter((x): x is string => !!x?.trim()).map((x) => x.trim()).map((x, i, all) => (i < all.length - 1 && !/[.!?…]$/.test(x) ? `${x}.` : x)).join(' ');

function oddities(p: Pour, d: WorksData, tr: Tr): string {
  const w = pourWatch(p, d);
  return isQuiet(w) ? '' : `${tr('works.watch.look')} ${[...(w.volume ? [tr(`works.watch.short.${w.volume.sense}`)] : []), ...(w.noSteel.length ? [tr('works.watch.short.noSteel')] : []), ...(w.lateSteel.length ? [tr('works.watch.short.lateSteel')] : [])].join(', ')}.`;
}

/** What a record says, in a line: the log's own words for it. */
export function gist(r: WorksRecord, d: WorksData, { tr, figures = (s) => s }: Words): string {
  if (isPour(r)) return [`${marks(r)}.`, figures(`${sayVolume(r.deliveries.reduce((s, x) => s + x.volume, 0))}, ${sayStress(r.fc)}.`), oddities(r, d, tr)].filter(Boolean).join(' ');
  if (isRebar(r)) return `${marks(r)}. ${tr(`works.result.${r.result}`)}.`;
  if (isIssue(r)) return sentences(r.title, r.text);
  if (isDay(r)) return sentences(r.work, r.incidents);
  if (isMeasure(r)) return tr('works.measure.gist', { n: r.elements.length, h: r.held.length });
  return `${r.elements.length ? `${marks(r)}. ` : ''}${tr(`works.state.${r.state === 'done' ? 'done' : 'started'}`)}.`;
}

export function worksListing(id: WorksListing, d: WorksData, b: Building, plan: Schedule | null, w: Words): Listing {
  const { tr, date, figures = (s: string) => s } = w, live = inForce(d.records, d.withdrawn), alive = new Set(live.map((r) => r.id)), tests = inForce(d.tests, []);
  const who = (r: { by: string; role?: string }) => (r.role ? `${r.by}, ${r.role}` : r.by);
  const level = (x: string) => b.levels.find((l) => l.id === x)?.name ?? '';
  const out = (columns: ListingColumn[], rows: Array<Record<string, ListingValue>>, notes?: string[]): Listing => ({ id, title: tr(`works.list.${id}`), columns, rows, ...(notes?.length ? { notes } : {}) });
  const pct = (v: number) => Math.round(v * 1000) / 10;
  const num = col('n', tr('works.numberShort')), on = col('date', tr('works.date')), by = col('by', tr('works.signedBy'));
  switch (id) {
    case 'summary': {
      const of = (kinds: readonly WorksRecord['kind'][]) => live.filter((r) => kinds.includes(r.kind)).length;
      const counts: Record<Exclude<WorksListing, 'summary'>, number> = { log: d.records.length, schedule: plan?.rows.length ?? 0, days: of(['day']), pours: of(['pour']), tests: live.filter(isPour).flatMap((p) => p.samples).filter((s) => tests.some((x) => x.sampleId === s.id)).length, rebar: of(['rebar']), issues: of(['query', 'order', 'request']), measures: of(['measure']), elements: toBuild(b).length };
      const rows: Array<Record<string, ListingValue>> = (Object.keys(counts) as Array<keyof typeof counts>).map((x) => ({ what: tr(`works.list.${x}`), value: String(counts[x]) }));
      if (plan) rows.unshift({ what: tr('works.plan.planned'), value: figures(`${pct(plan.planned)} %`) }, { what: tr('works.plan.done'), value: figures(`${pct(plan.done)} %`) }, { what: tr('works.plan.end'), value: date(plan.end) }, { what: tr('works.plan.expected'), value: date(plan.expected) });
      return out([col('what', tr('works.list.summary')), col('value', date(w.today), right)], rows);
    }
    case 'log': {
      const state = (r: WorksRecord) => { const gone = d.withdrawn.find((x) => x.recordId === r.id); return gone ? tr('works.withdrawn', { who: gone.by, d: date(gone.at), why: gone.reason }) : !alive.has(r.id) ? tr('works.replaced') : isIssue(r) ? tr(isOpen(d, r) ? 'works.open' : 'works.closed') : ''; };
      return out([col('order', tr('works.numberShort'), { ...right, digits: 0 }), col('at', tr('works.recordedAt')), on, col('what', tr('works.kind')), col('text', tr('works.detail')), by, col('state', tr('works.state'))],
        [...d.records].sort((x, y) => x.at.localeCompare(y.at)).map((r, i) => ({ order: i + 1, at: date(r.at), date: date('date' in r ? r.date : r.at), what: tr(`works.recordN.${r.kind}`, { n: r.number }), text: sentences(gist(r, d, w), r.note), by: who(r), state: state(r) })), [tr('works.list.logNote')]);
    }
    case 'schedule': return out([col('name', tr('works.plan.phase')), col('start', tr('works.plan.start')), col('end', tr('works.plan.end')), col('days', tr('works.days'), { ...right, digits: 0 }), col('agreed', tr('works.plan.agreedEnd')), col('expected', tr('works.plan.expected')), col('from', tr('works.plan.started')), col('to', tr('works.plan.finished')), col('done', tr('works.plan.done'), { ...right, unit: '%', digits: 1 }), col('state', tr('works.state'))],
      (plan?.rows ?? []).map((r) => ({ name: r.phase.name, start: date(r.phase.start), end: date(r.end), days: r.phase.days, agreed: r.agreed ? date(r.agreed.end) : null, expected: r.finished ? null : date(r.expected), from: r.started ? date(r.started) : null, to: r.finished ? date(r.finished) : null, done: pct(r.done), state: r.state === 'late' ? tr('works.plan.lateBy', { n: r.lateDays }) : r.slip > 0 && r.state !== 'done' ? tr('works.plan.slipsBy', { n: r.slip }) : tr(`works.plan.state.${r.state}`) })), d.baseline ? [tr('works.plan.agreedOn', { d: date(d.baseline.at), who: d.baseline.by })] : []);
    case 'days': return out([on, col('weather', tr('works.weather')), col('crew', tr('works.day.crew')), col('people', tr('works.day.people'), { ...right, digits: 0 }), col('work', tr('works.day.work')), col('incidents', tr('works.day.incidents')), col('lost', tr('works.day.lost'), { ...right, unit: 'h', digits: 1 }), by],
      live.filter(isDay).sort((x, y) => x.date.localeCompare(y.date)).map((r) => ({ date: date(r.date), weather: r.weather ?? '', crew: r.crew.map((c) => `${c.count} ${c.trade}`).join(', '), people: r.crew.reduce((s, c) => s + c.count, 0), work: sentences(r.work, r.equipment), incidents: r.incidents ?? '', lost: r.lostHours ?? null, by: who(r) })));
    case 'pours': return out([num, on, col('elements', tr('works.elements')), col('fc', tr('works.strength'), { ...right, unit: unitQ('stress'), digits: 1 }), col('ticket', tr('works.ticket')), col('volume', tr('works.volume'), { ...right, unit: volumeUnit() }), col('slump', tr('works.slump')), col('temp', tr('works.temperature'), { unit: '°C', ...right, digits: 0 }), col('samples', tr('works.samples')), col('notes', tr('works.note'))],
      live.filter(isPour).sort((x, y) => x.date.localeCompare(y.date) || x.number - y.number).flatMap((p) => (p.deliveries.length ? p.deliveries : [null]).map((x, i) => ({ n: String(p.number), date: date(p.date), elements: marks(p), fc: toQ(p.fc, 'stress'), ticket: x?.ticket ?? '', volume: x ? toVolume(x.volume) : null, slump: x?.slump !== undefined ? saySize(x.slump) : '', temp: x?.temperature ?? null, samples: p.samples.filter((s) => (x ? s.deliveryId === x.id || (!s.deliveryId && i === 0) : true)).map((s) => s.mark).join(', '), notes: i ? '' : [oddities(p, d, tr), p.note].filter(Boolean).join(' ') }))));
    case 'tests': return out([col('mark', tr('works.sample')), col('pour', tr('works.pour')), col('date', tr('works.brokenOn')), col('age', tr('works.days'), { ...right, digits: 0 }), col('specimens', tr('works.specimens')), col('mean', tr('works.result'), { ...right, unit: unitQ('stress'), digits: 1 }), col('least', tr('works.leastEach'), { ...right, unit: unitQ('stress'), digits: 1 }), col('state', tr('works.state'))],
      live.filter(isPour).flatMap((p) => p.samples.flatMap((s) => tests.filter((x) => x.sampleId === s.id).map((x) => { const rule = ruleFor(d), r = testResult(x, p.date, rule), least = rule.limits(p.fc)?.each ?? null; return { mark: s.mark, pour: String(p.number), date: date(x.date), age: r.ageDays, specimens: figures(x.specimens.map((v) => figure(v.strength, 'stress', 1)).join(' · ')), mean: toQ(r.mean, 'stress'), least: least === null ? null : toQ(least, 'stress'), state: tr(`works.test.${verdictOf(r, p, rule)}`) }; }))));
    case 'rebar': return out([num, on, col('elements', tr('works.elements')), col('result', tr('works.result')), col('wrong', tr('works.whatIsWrong')), by], live.filter(isRebar).map((r) => ({ n: String(r.number), date: date(r.date), elements: marks(r), result: tr(`works.result.${r.result}`), wrong: Object.entries(r.items).filter(([, x]) => x?.result === 'bad').map(([k, x]) => `${tr(`works.rebar.${k}`)}${x!.note ? `: ${x!.note}` : ''}`).join('. '), by: who(r) })));
    case 'issues': return out([col('what', tr('works.kind')), on, col('text', tr('works.detail')), col('elements', tr('works.elements')), col('due', tr('works.due')), col('answers', tr('works.reply')), col('state', tr('works.state'))], live.filter(isIssue).map((r) => ({ what: tr(`works.recordN.${r.kind}`, { n: r.number }), date: date(r.at), text: gist(r, d, w), elements: marks(r), due: r.due ? date(r.due) : '', answers: (d.replies[r.id] ?? []).filter((x) => x.text).map((x) => `${x.by}: ${x.text}`).join(' / '), state: tr(isOpen(d, r) ? 'works.open' : 'works.closed') })));
    case 'measures': return out([num, col('from', tr('works.measure.from')), col('to', tr('works.measure.to')), ...itemColumns(tr)], live.filter(isMeasure).sort((x, y) => x.to.localeCompare(y.to)).flatMap((m) => m.lines.filter((l) => l.now > 1e-9).map((l) => ({ n: String(m.number), from: date(m.from), to: date(m.to), ...itemRow(l, tr) }))));
    case 'elements': return out([col('kind', tr('bim.kindLabel')), col('mark', tr('bim.mark')), col('level', tr('bim.level')), col('state', tr('works.state')), on, col('samples', tr('works.samples')), col('changed', tr('works.board.changed'))], toBuild(b).map((e) => { const s = statusOf(e.uid, d, b, w.today); return { kind: tr(`bim.kind.${e.kind}`), mark: e.mark, level: level(e.levelId), state: tr(`works.state.${s.state}`), date: s.pours.at(-1) ? date(s.pours.at(-1)!.date) : s.progress.at(-1) ? date(s.progress.at(-1)!.date) : '', samples: s.samples.map((x) => x.mark).join(', '), changed: s.changed ? tr(`works.change.${s.changed}`) : '' }; }));
  }
}

const itemColumns = (tr: Tr): ListingColumn[] => [col('item', tr('works.measure.item')), col('type', tr('bim.type')), col('unit', tr('works.measure.unit')), col('total', tr('works.measure.total'), right), col('before', tr('works.measure.before'), right), col('now', tr('works.measure.now'), right), col('sum', tr('works.measure.sum'), right), col('part', '%', { ...right, digits: 1 })];
export const itemName = (l: Pick<Measure['lines'][number], 'kind' | 'type'>, tr: Tr): [string, string] => (l.kind === 'bars' ? [tr('works.measure.bars'), tr(`bim.kind.${l.type}`)] : [tr(`bim.kind.${l.kind}`), l.type]);
const itemRow = (l: Measure['lines'][number], tr: Tr): Record<string, ListingValue> => ({ item: itemName(l, tr)[0], type: itemName(l, tr)[1], unit: quantity(l.unit), total: exact(l.total, l.unit), before: exact(l.before, l.unit), now: exact(l.now, l.unit), sum: exact(l.before + l.now, l.unit), part: l.total > 1e-9 ? Math.round(((l.before + l.now) / l.total) * 1000) / 10 : null });

/** One period's sheet to be signed. */
export function measureListing(m: Measure, { tr, date }: Words): Listing {
  const line = '______________________________';
  return { id: `measure-${m.number}`, title: tr('works.measure.title', { n: m.number, a: date(m.from), b: date(m.to) }), columns: itemColumns(tr), rows: m.lines.map((l) => itemRow(l, tr)), notes: [
    `${tr('works.elements')}: ${marks(m) || '—'}`, ...m.held.map((h) => `${tr('works.measure.held')}: ${h.mark}. ${h.reason}`), ...(m.note ? [m.note] : []), tr('works.recordedBy', { who: m.role ? `${m.by}, ${m.role}` : m.by }), '', `${tr('works.signDirector')} ${line}     ${tr('works.signBuilder')} ${line}`,
  ] };
}

/** Figures written inside a sentence take the decimal sign the language writes in a table. */
export const inLocale = (locale: string): ((s: string) => string) => ((1.5).toLocaleString(locale).includes(',') ? (s) => s.replace(/(\d)\.(\d)/g, '$1,$2') : (s) => s);

/** The listings a document carries: what has nothing to say is counted in the summary and takes no table. */
export const withContent = (ls: readonly Listing[]): Listing[] => ls.filter((l) => l.rows.length > 0);
