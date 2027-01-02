import { sheetPicture } from '../sheets';
import { fileOf } from './files';
import { latestOrOwn, pieceRound } from './report-piece';
import { canvasOf, drawPart, jpeg } from './page-file';
import { photosOf } from './marks';
import { cloudPath, inkOn } from './places';
import type { MarkPictures } from './report-pages';
import type { Picture } from './report-paper';
import type { Mark, Photo, WalkData } from './types';

const SIDE = 1100, PIECE = { w: 1040, h: 780 };
const INK = '#cc0000';
async function asPicture(c: HTMLCanvasElement, q: number): Promise<Picture> { return { jpeg: new Uint8Array(await (await jpeg(c, q)).arrayBuffer()), width: c.width, height: c.height }; }
async function drawn(source: CanvasImageSource & { width: number; height: number }): Promise<Picture> {
  const k = Math.min(1, SIDE / Math.max(source.width, source.height)), { canvas, ctx } = canvasOf(source.width * k, source.height * k);
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return asPicture(canvas, 0.78);
}
async function photo(p: Photo): Promise<{ picture: Picture; whole: boolean }> {
  const kept = await fileOf(p.id).catch(() => null), img = await createImageBitmap(kept ?? (await (await fetch(p.thumb)).blob()));
  try { return { picture: await drawn(img), whole: !!kept }; } finally { img.close(); }
}
const loaded = (url: string) => new Promise<HTMLImageElement>((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('not drawn')); i.src = url; });

async function piece(m: Mark, d: WalkData, tr: (k: string, p?: Record<string, string | number>) => string): Promise<{ picture: Picture; name: string } | 'missing' | null> {
  const on = latestOrOwn(m, d, tr);
  if (!on) return null;
  const ink = inkOn(m, on.place, d.plans), part = pieceRound(on.at, ink, on.place.ratio, PIECE.h / PIECE.w), wide = PIECE.w / part.w, { canvas, ctx } = canvasOf(PIECE.w, PIECE.h), left = part.x * wide, top = part.y * wide;
  if (on.version) {
    if (!(await drawPart(canvas, on.version.file, on.version.page, { wide, left, top }).catch(() => false))) {
      const b = await fileOf(on.version.picture).catch(() => null);
      if (!b) return 'missing';
      const img = await createImageBitmap(b); ctx.drawImage(img, -left, -top, wide, wide * on.place.ratio); img.close();
    }
  } else if (on.sheet) {
    const url = URL.createObjectURL(new Blob([sheetPicture(on.sheet)], { type: 'image/svg+xml' }));
    try { ctx.drawImage(await loaded(url), -left, -top, wide, wide * on.place.ratio); } finally { URL.revokeObjectURL(url); }
  }
  ctx.strokeStyle = INK; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.lineCap = 'round';
  const round = ink.map((p) => ({ x: p.x * wide - left, y: p.y * wide - top }));
  if (round.length > 1) ctx.stroke(new Path2D(m.ink?.kind === 'cloud' ? cloudPath(round, 19) : `M${round.map((p) => `${p.x} ${p.y}`).join('L')}`));
  const x = on.at.x * wide - left, y = on.at.y * wide - top, r = 30;
  ctx.fillStyle = INK; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - r * 0.6, y - r * 1.35); ctx.lineTo(x + r * 0.6, y - r * 1.35); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.arc(x, y - r * 2, r, 0, 2 * Math.PI); ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = 'white'; ctx.stroke();
  ctx.fillStyle = 'white'; ctx.font = `700 ${m.number > 99 ? 25 : 32}px sans-serif`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(m.number), x, y - r * 2 + 2);
  return { picture: await asPicture(canvas, 0.85), name: on.name };
}

/** One after another, so a long walk does not hold all its photographs open at once. */
export async function picturesOf(marks: readonly Mark[], d: WalkData, o: { pieces: boolean; tr: (k: string, p?: Record<string, string | number>) => string; each?: (done: number, of: number) => void }): Promise<{ pictures: Map<string, MarkPictures>; missing: number }> {
  const pictures = new Map<string, MarkPictures>();
  let missing = 0;
  for (const [i, m] of marks.entries()) {
    const photos: Picture[] = [];
    for (const p of photosOf(m)) { const got = await photo(p); if (!got.whole) missing++; photos.push(got.picture); }
    const page = o.pieces ? await piece(m, d, o.tr) : null;
    if (page === 'missing') missing++;
    pictures.set(m.id, { photos, page: page && page !== 'missing' ? page.picture : null, pageName: page && page !== 'missing' ? page.name : '' });
    o.each?.(i + 1, marks.length);
  }
  return { pictures, missing };
}
