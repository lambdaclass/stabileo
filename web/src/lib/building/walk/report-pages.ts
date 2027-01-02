import { dueOn, givenTo, isLate, stateOf } from './marks';
import type { ProgressReport } from './report-data';
import { LEFT, ReportPaper, RIGHT, ROOM, type Ink, type Picture, type ReportPage } from './report-paper';
import type { Mark, MarkState, Walk } from './types';

export interface ReportWords { tr: (key: string, p?: Record<string, string | number>) => string; date: (iso: string) => string; volume: (m3: number) => string; where: (m: Mark) => string }
export interface ReportHead { project: string; number: number; date: string; by: string; to: string; note: string }
export interface MarkPictures { page: Picture | null; /** Which drawing and version the piece is of. */ pageName: string; photos: Picture[] }

const TINT: Record<MarkState, Ink> = { open: 'red', fixed: 'blue', closed: 'green', void: 'soft' };
const pct = (v: number) => (v > 0 && v < 0.1 ? (v * 100).toFixed(1) : String(Math.floor(v * 100 + 1e-9)));

function opened(title: string, h: ReportHead, facts: Array<readonly [string, string]>, w: ReportWords): ReportPaper {
  const p = new ReportPaper([h.project, `${title} ${h.number}`].filter(Boolean).join(' · '));
  p.write(RIGHT, p.at, w.tr('works.report.n', { n: h.number }), { ink: 'soft', align: 'right' });
  p.text(title, { size: 'title' });
  if (h.project) p.text(h.project, { size: 'head', ink: 'soft' });
  p.gap(3); p.rule('ink'); p.gap(3);
  p.facts([[w.tr('works.date'), w.date(h.date)], [w.tr('works.signedBy'), h.by], [w.tr('works.mark.to'), h.to], ...facts]);
  if (h.note.trim()) { p.gap(3); p.text(h.note.trim()); }
  return p;
}

const SHOTS = 4, SMALL = { w: (ROOM - 9) / SHOTS, h: 34 }, BIG = { w: 57, h: 43 };
/** Each mark with its words, the piece of the drawing it is on and its photographs, for whoever has to fix it. */
export function marksPages(marks: readonly Mark[], pictures: ReadonlyMap<string, MarkPictures>, h: ReportHead, walk: Walk | undefined, counts: { open: number; late: number; fixed: number }, w: ReportWords): ReportPage[] {
  const p = opened(w.tr('works.report.marks'), h, walk ? [[w.tr('works.walk.n', { n: walk.number }), w.date(walk.at)], [w.tr('works.walk.present'), walk.present ?? ''], [w.tr('works.weather'), walk.weather ?? '']] : [], w);
  if (walk?.note?.trim()) { p.gap(2); p.text(walk.note.trim()); }
  p.gap(3); p.text(w.tr('works.report.counts', { a: counts.open, b: counts.late, c: counts.fixed })); p.gap(2);
  for (const m of marks) {
    const state = stateOf(m), got = pictures.get(m.id), first = got?.photos[0], rest = got?.photos.slice(1) ?? [], cols = (got?.page ? 1 : 0) + (first ? 1 : 0), width = ROOM - 11 - cols * (BIG.w + 3);
    const lines: Array<[string, 'text' | 'small', Ink]> = [
      [m.text.trim() || w.tr(`works.markKind.${m.kind}`), 'text', 'ink'],
      [`${w.tr(`works.markKind.${m.kind}`)} · ${w.tr(`works.markState.${state}`)}`, 'small', TINT[state]],
      [w.where(m), 'small', 'soft'],
      [givenTo(m) && `${w.tr('works.mark.to')}: ${givenTo(m)}`, 'small', 'ink'],
      [dueOn(m) && state === 'open' ? `${w.tr('works.due')}: ${w.date(dueOn(m))}` : '', 'small', isLate(m, h.date) ? 'red' : 'ink'],
      [m.blocks && state === 'open' ? w.tr('works.blocks') : '', 'small', 'red'],
      ...m.notes.filter((n) => n.text.trim()).map((n): [string, 'small', Ink] => [`${w.date(n.at)}, ${n.by}: ${n.text.trim()}`, 'small', 'soft']),
    ];
    const words = lines.filter(([s]) => s), tall = words.reduce((s, [t, size]) => s + p.height(t, size, width), 0), caption = got?.page && got.pageName ? 4.4 : 0;
    const top = Math.max(tall, 9, got?.page ? BIG.h + caption : 0, first ? BIG.h : 0), rows = Math.ceil(rest.length / SHOTS);
    p.keep(Math.min(250, 7 + top + (rows ? SMALL.h + 3 : 0)));
    p.rule(); p.gap(4);
    const y = p.at;
    p.disc(LEFT + 4, y - 4, String(m.number), TINT[state]);
    let used = 0;
    for (const [t, size, ink] of words) used += p.write(LEFT + 11, y - used, t, { size, ink, width });
    let x = RIGHT - cols * (BIG.w + 3) + 3;
    if (got?.page) { const high = p.picture(got.page, x, y, BIG.w, BIG.h, true); if (caption) p.write(x, y - high - 0.6, got.pageName, { size: 'small', ink: 'soft', width: BIG.w }); x += BIG.w + 3; }
    if (first) p.picture(first, x, y, BIG.w, BIG.h);
    p.down(top + 3);
    for (let r = 0; r < rows; r++) { p.keep(SMALL.h + 3); rest.slice(r * SHOTS, (r + 1) * SHOTS).forEach((s, i) => p.picture(s, LEFT + i * (SMALL.w + 3), p.at, SMALL.w, SMALL.h)); p.down(SMALL.h + 3); }
  }
  p.keep(19); p.rule(); p.gap(13); p.rule('ink'); p.gap(1); p.text(w.tr('works.report.received'), { size: 'small', ink: 'soft' });
  return p.done((a, b) => `${a} / ${b}`);
}

/** How the works stand and what moved in the period, for whoever pays for them: of the marks it says how many, not what. */
export function progressPages(r: ProgressReport, pictures: ReadonlyMap<string, MarkPictures>, h: ReportHead, period: { from: string; until: string }, withMarks: boolean, w: ReportWords): ReportPage[] {
  const p = opened(w.tr('works.report.progress'), h, [[w.tr('works.report.period'), w.tr('works.measure.range', { a: w.date(period.from), b: w.date(period.until) }).replace(/\.$/, '')]], w);
  if (r.concrete) {
    p.head(w.tr('works.board.progress'), 10 + r.levels.length * 6);
    const big = `${pct(r.concrete.now)} %`;
    p.write(LEFT, p.at, big, { size: 'title' });
    p.write(LEFT + 32, p.at - 3.4, w.tr('works.report.poured', { v: w.volume(r.volume), n: r.pours }), { ink: 'soft', width: ROOM - 32 });
    p.down(13);
    for (const l of r.levels) {
      p.keep(6.2); p.write(LEFT, p.at, l.name, { width: 42 }); p.bar(LEFT + 44, p.at - 0.9, 100, l.now, l.before);
      p.write(LEFT + 162, p.at, `${pct(l.now)} %`, { align: 'right' });
      if (l.now - l.before > 0.0005) p.write(RIGHT, p.at, `+ ${pct(l.now - l.before)} %`, { align: 'right', ink: 'green' });
      p.down(6.2);
    }
  }
  if (r.plan) {
    p.head(w.tr('works.board.plan'));
    p.text(w.tr('works.board.planVs', { a: pct(r.plan.done), b: pct(r.plan.planned) }));
    p.text([`${w.tr('works.plan.expected')}: ${w.date(r.plan.expected)}`, r.plan.agreed ? `${w.tr('works.plan.agreedEnd')}: ${w.date(r.plan.agreed)}` : ''].filter(Boolean).join(' · '));
    p.gap(2);
    const row = (name: string, span: string, done: string, state: string, ink: Ink) => { const high = Math.max(p.height(name, 'text', 70), p.height(state, 'small', 34)); p.keep(high + 2); p.write(LEFT, p.at, name, { width: 70 }); p.write(LEFT + 74, p.at, span, { ink: 'soft', width: 52 }); p.write(LEFT + 142, p.at, done, { align: 'right' }); p.write(LEFT + 146, p.at, state, { size: 'small', ink, width: 34 }); p.down(high + 1); p.rule(); p.down(1); };
    const tone = { done: 'green', late: 'red', running: 'blue', waiting: 'soft' } as const;
    for (const x of r.phases) row(x.phase.name, `${w.date(x.phase.start)} – ${w.date(x.end)}`, `${pct(x.done)} %`, x.state === 'late' ? w.tr('works.plan.lateBy', { n: x.lateDays }) : x.state === 'done' ? w.tr('works.plan.finished') : w.tr('works.plan.onTime'), tone[x.state]);
    if (r.next.length) { p.head(w.tr('works.report.next')); for (const x of r.next) row(x.phase.name, `${w.date(x.phase.start)} – ${w.date(x.end)}`, '', '', 'soft'); }
  }
  const shots = r.photos.flatMap((m) => (pictures.get(m.id)?.photos ?? []).map((photo, i) => ({ photo, says: i ? '' : [m.text.trim(), w.where(m), w.date(m.at)].filter(Boolean).join(' · ') })));
  if (shots.length) {
    const size = { w: (ROOM - 6) / 2, h: 64 };
    p.head(w.tr('works.report.photos'), size.h + 8);
    for (let i = 0; i < shots.length; i += 2) {
      const two = shots.slice(i, i + 2), under = Math.max(...two.map((s) => p.height(s.says, 'small', size.w)));
      p.keep(size.h + under + 4);
      const high = Math.max(...two.map((s, j) => { const x = LEFT + j * (size.w + 6), t = p.picture(s.photo, x, p.at, size.w, size.h); p.write(x, p.at - t - 1, s.says, { size: 'small', ink: 'soft', width: size.w }); return t; }));
      p.down(high + under + 4);
    }
  }
  if (withMarks) { p.head(w.tr('works.view.marks'), 8); p.text(`${w.tr('works.report.counts', { a: r.marks.open, b: r.marks.late, c: r.marks.fixed })} ${w.tr('works.report.closedIn', { n: r.marks.closed })}`); }
  return p.done((a, b) => `${a} / ${b}`);
}
