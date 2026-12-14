/**
 * Attached drawings into a plan reading: a DXF by code, each image or PDF page by one AI call. A
 * sheet the AI cannot read stays, flagged, for the person to draw on; nothing fails the whole step.
 */
import { prepareImage } from '../ai/attachments.svelte';
import { readPlanImage } from '../ai/client';
import { flagText } from './flags';
import { initialLevels } from './levels';
import { pageTextHint } from './read-tool';
import { applyVisionReading, sheetFromDxf, sheetFromRaster } from './sources';
import { newId } from './ops';
import type { PlanReading, PlanSheet } from './types';

export type PlanFileKind = 'dxf' | 'pdf' | 'image';

export function planFileKind(file: File): PlanFileKind | null {
  const name = file.name.toLowerCase();
  if (name.endsWith('.dxf')) return 'dxf';
  if (name.endsWith('.pdf') || file.type === 'application/pdf') return 'pdf';
  if (/^image\/(png|jpeg|webp)$/.test(file.type)) return 'image';
  return null;
}

export interface IngestProgress { done: number; total: number; sheet: string }
export interface IngestResult { reading: PlanReading; tokens: number; aiCalls: number }

const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

export async function readPlanFiles(
  files: readonly File[],
  opts: { locale: string; brief: string; useAi: boolean; signal?: AbortSignal; onProgress?: (p: IngestProgress) => void },
): Promise<IngestResult> {
  type Job = { sheet: PlanSheet; image?: { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }; hint: string };
  const jobs: Job[] = [];
  for (const file of files) {
    const kind = planFileKind(file);
    if (kind === 'dxf') {
      const sheet = sheetFromDxf(await file.text(), file.name);
      jobs.push({ sheet: 'refused' in sheet ? unreadable(file.name, 'dxf') : sheet, hint: '' });
    } else if (kind === 'image') {
      const img = await prepareImage(file);
      const dataUrl = `data:${img.mediaType};base64,${img.data}`;
      jobs.push({ sheet: sheetFromRaster(dataUrl, img.width, img.height, file.name, 'image'), image: { mediaType: img.mediaType as 'image/jpeg', data: img.data }, hint: '' });
    } else if (kind === 'pdf') {
      const { readPdfPages } = await import('./pdf');
      const { pages, total } = await readPdfPages(file);
      for (const p of pages) {
        jobs.push({ sheet: sheetFromRaster(p.image, p.widthPx, p.heightPx, file.name, 'pdf', p.page), image: { mediaType: 'image/jpeg', data: base64Of(p.image) }, hint: pageTextHint(p.texts, p.widthPx, p.heightPx) });
      }
      if (total > pages.length && jobs.length) jobs.at(-1)!.sheet.flags.push({ id: newId('f'), text: flagText('planRead.flag.pdfPagesLeft', String(total - pages.length)), itemIds: [], resolved: false });
    }
  }
  let tokens = 0, aiCalls = 0;
  const sheets: PlanSheet[] = [];
  for (const [k, job] of jobs.entries()) {
    opts.onProgress?.({ done: k, total: jobs.length, sheet: job.sheet.name });
    if (!job.image || !opts.useAi) { sheets.push(job.sheet); continue; }
    try {
      const { raw, meta } = await readPlanImage(job.image, job.hint, opts.locale, opts.brief, opts.signal);
      tokens += meta.inputTokens + meta.outputTokens;
      aiCalls++;
      sheets.push(applyVisionReading(job.sheet, raw));
    } catch (e) {
      if ((e as Error)?.name === 'AbortError') throw e;
      sheets.push({ ...job.sheet, flags: [...job.sheet.flags, { id: newId('f'), text: flagText('planRead.flag.readFailed', (e as Error)?.message ?? ''), itemIds: [], resolved: false }] });
    }
  }
  opts.onProgress?.({ done: jobs.length, total: jobs.length, sheet: '' });
  return { reading: { version: 1, stage: 'review', sheets, levels: initialLevels(sheets), ...(opts.brief ? { brief: opts.brief } : {}) }, tokens, aiCalls };
}

function unreadable(name: string, kind: 'dxf'): PlanSheet {
  return {
    id: newId('s'), name, role: 'other', source: { kind, fileName: name }, scale: { metresPerUnit: null, by: null },
    items: [], flags: [{ id: newId('f'), text: flagText('planRead.flag.unreadable'), itemIds: [], resolved: false }],
  };
}
