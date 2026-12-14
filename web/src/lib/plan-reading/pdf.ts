/**
 * A PDF's pages as images for the reading, each with the text it holds and where, so dimensions and
 * room names are read from the file rather than off pixels. pdf.js loads only when a PDF is opened.
 * Browser only.
 */
export interface PdfPage { page: number; image: string; widthPx: number; heightPx: number; texts: Array<{ x: number; y: number; str: string }> }

/** The longest side of a rendered page, px: enough to read a 1:100 plan's dimensions. */
const PAGE_PX = 2000;
export const MAX_PDF_PAGES = 12;

export async function readPdfPages(file: File, maxPages = MAX_PDF_PAGES): Promise<{ pages: PdfPage[]; total: number }> {
  const pdfjs = await import('pdfjs-dist');
  const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
  const task = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
  const doc = await task.promise;
  const pages: PdfPage[] = [];
  try {
    for (let n = 1; n <= Math.min(doc.numPages, maxPages); n++) {
      const page = await doc.getPage(n);
      const base = page.getViewport({ scale: 1 });
      const viewport = page.getViewport({ scale: PAGE_PX / Math.max(base.width, base.height) });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: ctx, viewport }).promise;
      const content = await page.getTextContent();
      const texts = content.items.flatMap((it) => {
        if (!('str' in it) || !it.str.trim()) return [];
        const [x, y] = viewport.convertToViewportPoint(it.transform[4], it.transform[5]);
        return [{ x, y, str: it.str }];
      });
      pages.push({ page: n, image: canvas.toDataURL('image/jpeg', 0.85), widthPx: canvas.width, heightPx: canvas.height, texts });
      page.cleanup();
    }
    return { pages, total: doc.numPages };
  } finally {
    await task.destroy();
  }
}
