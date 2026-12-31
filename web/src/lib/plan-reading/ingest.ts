import { prepareImage } from '../ai/attachments.svelte';
import { readPlanImage } from '../ai/client';
import { AiProviderError, AiServiceError } from '../ai/providers/types';
import { flagText } from './flags';
import { initialLevels } from './levels';
import { cadHint, pageTextHint } from './read-tool';
import { aiOverDxf, applyVisionReading, readCadDoc, sheetFromRaster } from './sources';
import { readCadFile, cadReadFailureKey } from '../cad/read-file';
import { planFileKind } from './file-kind';
import { rasterLines, type PlanRaster } from './dxf-raster';
import { alignReading } from './align';
import { newId } from './ops';
import type { PlanReading, PlanSheet } from './types';

/** Sheets read by the AI at once: a long PDF does not wait page by page, and the provider is not flooded. */
const READ_CONCURRENCY = 3;

export { planFileKind, type PlanFileKind } from './file-kind';

export type SheetState = 'waiting' | 'reading' | 'looking' | 'writing' | 'done' | 'failed';
export interface SheetProgress { name: string; state: SheetState; counts?: { walls: number; rooms: number; openings: number; regions: number }; error?: string; vision?: VisionChoice }

/**
 * Whether the AI looks at a picture of a drawing to scale, and why: `sent` by default, as it adds
 * names, stairs, voids and openings the layers do not mark; `vector` when the engineer asked for the
 * drawing alone; `noAi` with the AI off; `empty` when there is nothing to picture.
 */
export type VisionChoice = 'sent' | 'vector' | 'noAi' | 'empty';
export interface IngestProgress { done: number; total: number; sheet: string; sheets: SheetProgress[] }

const listLength = (v: unknown, k: string) => {
  const x = v && typeof v === 'object' ? (v as Record<string, unknown>)[k] : undefined;
  return Array.isArray(x) ? x.length : 0;
};
/** A failure the same drawing may not find next time: the service turned it away, or the answer was cut on its way. */
const mayReadNextTime = (e: unknown): e is Error =>
  e instanceof AiServiceError || (e instanceof AiProviderError && (e.retryable || e.kind === 'truncated'));

export interface IngestResult { reading: PlanReading; tokens: number; aiCalls: number }

const base64Of = (dataUrl: string) => dataUrl.slice(dataUrl.indexOf(',') + 1);

export async function readPlanFiles(
  files: readonly File[],
  opts: { locale: string; brief: string; useAi: boolean; vectorOnly?: boolean; signal?: AbortSignal; onProgress?: (p: IngestProgress) => void },
): Promise<IngestResult> {
  type Job = { sheet: PlanSheet; image?: { mediaType: 'image/jpeg' | 'image/png' | 'image/webp'; data: string }; hint: string; raster?: PlanRaster; vision?: VisionChoice };
  const jobs: Job[] = [];
  for (const file of files) {
    const kind = planFileKind(file);
    try {
      if (kind === 'dxf' || kind === 'dwg') {
        const cad = await readCadFile(file, { signal: opts.signal });
        if (!cad.ok) { jobs.push({ sheet: unreadable(file.name, 'dxf', cadReadFailureKey(cad.failure)), hint: '' }); continue; }
        const read = readCadDoc(cad.doc, file.name);
        if ('refused' in read) { jobs.push({ sheet: unreadable(file.name, 'dxf'), hint: '' }); continue; }
        for (const part of read.parts) {
          const vision: VisionChoice = !opts.useAi ? 'noAi' : opts.vectorOnly ? 'vector' : part.sheet.source.lines?.length ? 'sent' : 'empty';
          const raster = vision === 'sent' ? rasterLines(part.sheet.source.lines!) : null;
          const sheet: PlanSheet = { ...part.sheet, source: { ...part.sheet.source, readBy: raster ? 'drawingAndPicture' : 'drawing' } };
          if (!raster) { jobs.push({ sheet, hint: '', vision: vision === 'sent' ? 'empty' : vision }); continue; }
          const texts = part.texts.flatMap((t) => { const [x, y] = raster.toPx(t.at); return x >= 0 && y >= 0 && x <= raster.width && y <= raster.height ? [{ x, y, str: t.value }] : []; });
          jobs.push({ sheet, image: raster.image, hint: cadHint(pageTextHint(texts, raster.width, raster.height)), raster, vision });
        }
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
    } catch {
      if (opts.signal?.aborted) throw new DOMException('aborted', 'AbortError');
      jobs.push({ sheet: unreadable(file.name, kind === 'pdf' ? 'pdf' : kind === 'image' ? 'image' : 'dxf'), hint: '' });
    }
  }
  let tokens = 0, aiCalls = 0, done = 0;
  let interrupted: Error | null = null;
  const sheets: PlanSheet[] = jobs.map((j) => j.sheet);
  const pending = jobs.flatMap((job, k) => (job.image && opts.useAi ? [k] : []));
  const states: SheetProgress[] = jobs.map((j, k) => ({ name: j.sheet.name, state: pending.includes(k) ? 'waiting' : j.sheet.flags.some((f) => f.text.startsWith('planRead.flag.unreadable')) ? 'failed' : 'done', ...(j.vision ? { vision: j.vision } : {}) }));
  const report = (sheet: string) => opts.onProgress?.({ done, total: pending.length, sheet, sheets: states.map((s) => ({ ...s })) });
  report(jobs[pending[0] ?? 0]?.sheet.name ?? '');
  const readOne = async (k: number) => {
    const job = jobs[k]!;
    states[k] = { ...states[k]!, state: 'looking' };
    report(job.sheet.name);
    try {
      const { raw, meta } = await readPlanImage(job.image!, job.hint, opts.locale, opts.brief, opts.signal, (p) => {
        const input = p.input;
        states[k] = {
          ...states[k]!,
          state: p.phase === 'writing' ? 'writing' : 'looking',
          ...(input !== undefined ? { counts: { walls: listLength(input, 'walls'), rooms: listLength(input, 'rooms'), openings: listLength(input, 'openings'), regions: listLength(input, 'regions') } } : {}),
        };
        report(job.sheet.name);
      });
      tokens += meta.inputTokens + meta.outputTokens;
      aiCalls++;
      sheets[k] = job.raster ? aiOverDxf(job.sheet, raw, job.raster) : applyVisionReading(job.sheet, raw);
      states[k] = { ...states[k]!, state: 'done' };
    } catch (e) {
      if ((e as Error)?.name === 'AbortError' || opts.signal?.aborted) throw e;
      if (mayReadNextTime(e)) interrupted = e;
      const source = job.raster ? { ...job.sheet.source, readBy: 'drawing' as const } : job.sheet.source;
      sheets[k] = { ...job.sheet, source, flags: [...job.sheet.flags, { id: newId('f'), text: flagText('planRead.flag.readFailed', (e as Error)?.message ?? ''), itemIds: [], resolved: false }] };
      states[k] = { ...states[k]!, state: 'failed', error: (e as Error)?.message ?? '' };
    }
    done++;
    report(job.sheet.name);
  };
  const queue = [...pending];
  await Promise.all(Array.from({ length: Math.min(READ_CONCURRENCY, queue.length) }, async () => {
    for (let k = queue.shift(); k !== undefined; k = queue.shift()) await readOne(k);
  }));
  // Nothing was read of drawings only the AI can read: the files stay where they were, to be sent again.
  if (interrupted && aiCalls === 0 && jobs.every((j) => j.image && !j.raster)) throw interrupted;
  return { reading: alignReading({ version: 1, stage: 'review', sheets, levels: initialLevels(sheets), ...(opts.brief ? { brief: opts.brief } : {}) }), tokens, aiCalls };
}

function unreadable(name: string, kind: 'dxf' | 'pdf' | 'image', reason?: string): PlanSheet {
  return {
    id: newId('s'), name, role: 'other', source: { kind, fileName: name }, scale: { metresPerUnit: null, by: null },
    items: [], flags: [{ id: newId('f'), text: reason ? flagText('planRead.flag.unreadableBecause', `t:${reason}`) : flagText('planRead.flag.unreadable'), itemIds: [], resolved: false }],
  };
}
