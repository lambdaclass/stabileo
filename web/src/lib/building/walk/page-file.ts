import type { PDFDocumentLoadingTask } from 'pdfjs-dist';
import { plainContext } from '../../theme/ink';
import { fileOf, keepFile } from './files';
import { GREY_WIDTH, type Grey } from './page-change';
import type { Photo } from './types';

const PAGE = 2400, PHOTO = 2048, THUMB = 180;
export const MOST_PAGES = 60;

export function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width)); canvas.height = Math.max(1, Math.round(height));
  const ctx = plainContext(canvas)!;
  ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}
export const jpeg = (c: HTMLCanvasElement, q: number): Promise<Blob> => new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('not drawn'))), 'image/jpeg', q));

async function openPdf(blob: Blob): Promise<PDFDocumentLoadingTask> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  return pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) });
}

export interface Word { x: number; y: number; h: number; str: string }
const NUMBER = /^[A-Z]{1,4}[-. ]?\d{1,3}(?:[-./]\d{1,3})?[A-Z]?$/;
/** The sheet's number as its title block gives it: of what reads like one in the lower right corner, the one in the largest letters. Places are parts of the page, from its upper left. */
export function sheetNumber(words: readonly Word[]): string {
  const there = words.map((w) => ({ ...w, str: w.str.trim().toUpperCase() })).filter((w) => w.x > 0.6 && w.y > 0.55 && NUMBER.test(w.str));
  return there.sort((a, b) => b.h - a.h || b.y - a.y || b.x - a.x)[0]?.str ?? '';
}

/** A page read and not kept yet. */
export interface ReadPage { file: File; page: number; name: string; number: string; picture: Blob; url: string; width: number; height: number; grey: Grey }

export function greyOf(c: CanvasImageSource, width: number, height: number): Grey {
  const { canvas, ctx } = canvasOf(GREY_WIDTH, (GREY_WIDTH * height) / width);
  ctx.drawImage(c, 0, 0, canvas.width, canvas.height);
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height), out = new Uint8Array(canvas.width * canvas.height);
  for (let i = 0; i < out.length; i++) out[i] = (data[i * 4]! * 77 + data[i * 4 + 1]! * 151 + data[i * 4 + 2]! * 28) >> 8;
  return { width: canvas.width, height: canvas.height, data: out };
}
export async function greyOfBlob(b: Blob): Promise<Grey> { const i = await createImageBitmap(b); try { return greyOf(i, i.width, i.height); } finally { i.close(); } }

/** The pages of a PDF, or a picture as its one page. Throws on what is neither. */
export async function readPlanFile(file: File, each?: (done: number, of: number) => void): Promise<{ pages: ReadPage[]; total: number }> {
  const name = file.name.replace(/\.[a-z0-9]+$/i, '');
  const done = async (canvas: HTMLCanvasElement, page: number, number: string, of: number): Promise<ReadPage> => { const picture = await jpeg(canvas, 0.82); return { file, page, name: of > 1 ? `${name} ${page}` : name, number, picture, url: URL.createObjectURL(picture), width: canvas.width, height: canvas.height, grey: greyOf(canvas, canvas.width, canvas.height) }; };
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    const img = await createImageBitmap(file), k = Math.min(1, PAGE / Math.max(img.width, img.height)), { canvas, ctx } = canvasOf(img.width * k, img.height * k);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height); img.close();
    return { pages: [await done(canvas, 0, '', 1)], total: 1 };
  }
  const task = await openPdf(file), pages: ReadPage[] = [];
  try {
    const doc = await task.promise, of = Math.min(doc.numPages, MOST_PAGES);
    for (let n = 1; n <= of; n++) {
      const page = await doc.getPage(n), base = page.getViewport({ scale: 1 }), viewport = page.getViewport({ scale: PAGE / Math.max(base.width, base.height) }), { canvas, ctx } = canvasOf(viewport.width, viewport.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      const words = (await page.getTextContent()).items.flatMap((i): Word[] => { if (!('str' in i) || !i.str.trim()) return []; const [x, y] = viewport.convertToViewportPoint(i.transform[4], i.transform[5]); return [{ x: x / canvas.width, y: y / canvas.height, h: Math.hypot(i.transform[2], i.transform[3]), str: i.str }]; });
      pages.push(await done(canvas, n, sheetNumber(words), doc.numPages));
      page.cleanup(); each?.(n, of);
    }
    return { pages, total: doc.numPages };
  } finally { await task.destroy(); }
}

let held: { id: string; task: Promise<PDFDocumentLoadingTask | null> } | null = null;
/** Draws a part of a PDF's page as sharp as the screen shows it. `left`, `top` and `width` in dots of the page `wide` dots wide. False when there is nothing sharper than the picture. */
export async function drawPart(canvas: HTMLCanvasElement, file: string, page: number, part: { wide: number; left: number; top: number }): Promise<boolean> {
  if (!page) return false;
  if (held?.id !== file) { void held?.task.then((x) => x?.destroy()); held = { id: file, task: fileOf(file).then((b) => (b ? openPdf(b) : null)).catch(() => null) }; }
  const doc = await (await held.task)?.promise;
  if (!doc) return false;
  const p = await doc.getPage(page), base = p.getViewport({ scale: 1 }), viewport = p.getViewport({ scale: part.wide / base.width, offsetX: -part.left, offsetY: -part.top }), ctx = plainContext(canvas)!;
  ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await p.render({ canvas, canvasContext: ctx, viewport }).promise;
  return true;
}

/** A photograph kept on this device, without the place the camera writes in it. Throws if it cannot be read or kept. */
export async function keepPhoto(file: File): Promise<Photo> {
  const img = await createImageBitmap(file);
  try {
    const draw = (side: number) => { const k = Math.min(1, side / Math.max(img.width, img.height)), c = canvasOf(img.width * k, img.height * k); c.ctx.drawImage(img, 0, 0, c.canvas.width, c.canvas.height); return c.canvas; };
    const big = draw(PHOTO), blob = await jpeg(big, 0.82), id = await keepFile(blob, file.name || 'photo.jpg');
    return { id, at: new Date(file.lastModified || Date.now()).toISOString(), width: big.width, height: big.height, bytes: blob.size, thumb: draw(THUMB).toDataURL('image/jpeg', 0.6) };
  } finally { img.close(); }
}
