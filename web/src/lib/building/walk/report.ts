import { i18n, tp } from '../../i18n';
import { modelStore } from '../../store';
import { siteData } from '../../store/site.svelte';
import { sheetsToPdf } from '../../sheets/to-pdf';
import { sayVolume } from '../format';
import { currentBuilding } from '../project';
import { dateSaid, newId, stamp, today, works, type By } from '../works/records';
import { keepFile } from './files';
import { commitWalk, walkData } from './marks';
import { countsOf, dayOf, marksToSend, progressBetween } from './report-data';
import { marksPages, progressPages, type ReportHead, type ReportWords } from './report-pages';
import { reportStyle } from './report-paper';
import { picturesOf } from './report-pictures';
import { whereOf } from './say';
import type { Report } from './types';

export type ReportDraft = { note: string } & ({ kind: 'marks'; walkId?: string; to?: string } | { kind: 'progress'; from: string; until: string; withMarks: boolean });
export type ReportProblem = 'by' | 'date' | 'empty' | 'notKept';

export function reportProblem(x: ReportDraft, by: By): ReportProblem | null {
  if (!by.name.trim()) return 'by';
  if (x.kind === 'marks') return marksToSend(walkData(), x).length ? null : 'empty';
  return !x.from || !x.until || x.from > x.until || x.until > today() ? 'date' : null;
}

/** Draws the report, keeps its file as it came out and writes down that it was made, for whom and with which marks. */
export async function makeReport(x: ReportDraft, by: By, each?: (done: number, of: number) => void): Promise<{ report: Report; missing: number } | { problem: ReportProblem }> {
  const problem = reportProblem(x, by);
  if (problem) return { problem };
  const d = walkData(), b = currentBuilding(), project = modelStore.model.name?.trim() ?? '', number = Math.max(0, ...(d.reports ?? []).map((r) => r.number)) + 1;
  const w: ReportWords = { tr: tp, date: (iso) => dateSaid(dayOf(iso), i18n.locale), volume: sayVolume, where: (m) => whereOf(m, d, b) };
  const head: ReportHead = { project, number, date: today(), by: [by.name.trim(), by.role.trim()].filter(Boolean).join(', '), to: x.kind === 'marks' ? x.to ?? '' : '', note: x.note };
  const marks = x.kind === 'marks' ? marksToSend(d, x) : [], progress = x.kind === 'progress' ? progressBetween(x.from, x.until, works(), siteData(), b) : null;
  const { pictures, missing } = await picturesOf(progress ? progress.photos : marks, d, { pieces: !progress, tr: tp, each });
  const pages = x.kind === 'progress' ? progressPages(progress!, pictures, head, x, x.withMarks, w) : marksPages(marks, pictures, head, d.walks.find((k) => k.id === x.walkId), countsOf(marks, today()), w);
  const title = `${tp(`works.report.${x.kind}`)} ${number}`, bytes = sheetsToPdf(pages, [project, title].filter(Boolean).join(' · '), reportStyle), name = `${[project, title].filter(Boolean).join(' - ').replace(/[^\p{L}\p{N} _-]/gu, '')}.pdf`;
  let file: string;
  try { file = await keepFile(new Blob([bytes as BlobPart], { type: 'application/pdf' }), name); } catch { return { problem: 'notKept' }; }
  const report: Report = { id: newId('i'), number, kind: x.kind, ...stamp(by), ...(x.kind === 'marks' ? { ...(x.to ? { to: x.to } : {}), ...(x.walkId ? { walkId: x.walkId } : {}) } : { from: x.from, until: x.until }), marks: (progress ? progress.photos : marks).map((m) => m.id), file, name };
  commitWalk({ reports: [...(walkData().reports ?? []), report] }, by);
  return { report, missing };
}
