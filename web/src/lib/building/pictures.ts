import type { PlanPicture } from '../engine/architecture/architecture';
import { plainContext } from '../theme/ink';
import { architecture } from '../store/architecture';
import { commitArchitecture, newId } from './project';
import type { P2 } from './wall-bodies';

/** Characters of image a project may carry: its file, its autosave and its undo steps all hold them. */
export const MOST_PICTURES = 4_000_000;
const SIDE = 1600, FIRST_WIDTH = 20;

export interface ReadPage { name: string; image: string; width: number; height: number }
export type PictureProblem = 'unreadable' | 'tooBig';

/** A page small enough to travel with the project, in greys: a plan is lines, and its colours weigh more than they say. */
async function compact(image: string, name: string): Promise<ReadPage> {
  const img = new Image(); img.src = image; await img.decode();
  const k = Math.min(1, SIDE / Math.max(img.naturalWidth, img.naturalHeight)), canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.naturalWidth * k)); canvas.height = Math.max(1, Math.round(img.naturalHeight * k));
  const ctx = plainContext(canvas)!;
  ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height); ctx.filter = 'grayscale(1)'; ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return { name, image: canvas.toDataURL('image/jpeg', 0.62), width: canvas.width, height: canvas.height };
}

/** The pages of a PDF, through PRO's own reading of plans, or a picture as its one page. */
export async function readPages(file: File): Promise<ReadPage[] | PictureProblem> {
  const name = file.name.replace(/\.[a-z0-9]+$/i, '');
  try {
    if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
      const { readPdfPages } = await import('../plan-reading/pdf'), { pages, total } = await readPdfPages(file);
      return await Promise.all(pages.map((p) => compact(p.image, total > 1 ? `${name} · ${p.page}` : name)));
    }
    const url = URL.createObjectURL(file);
    try { return [await compact(url, name)]; } finally { URL.revokeObjectURL(url); }
  } catch { return 'unreadable'; }
}

export function addPicture(levelId: string, p: ReadPage): { id: string } | { problem: PictureProblem } {
  const had = architecture().pictures ?? [], id = newId('i');
  if (had.reduce((s, x) => s + x.image.length, 0) + p.image.length > MOST_PICTURES) return { problem: 'tooBig' };
  const scale = FIRST_WIDTH / p.width;
  commitArchitecture({ pictures: [...had, { id, levelId, ...p, x: 0, y: p.height * scale, scale }] });
  return { id };
}
export const updatePicture = (id: string, patch: Partial<Pick<PlanPicture, 'levelId' | 'hidden' | 'name'>>): void => commitArchitecture({ pictures: (architecture().pictures ?? []).map((p) => (p.id === id ? { ...p, ...patch } : p)) });
export const removePicture = (id: string): void => commitArchitecture({ pictures: (architecture().pictures ?? []).filter((p) => p.id !== id) });

export const spanOf = (a: P2, b: P2): number => Math.hypot(b.x - a.x, b.y - a.y);
/** The picture at the scale that makes `a → b` measure `metres`, with `a` kept where it is. */
export function scalePicture(id: string, a: P2, b: P2, metres: number): boolean {
  const now = spanOf(a, b);
  if (!(now > 1e-6 && metres > 0.01 && metres < 10_000)) return false;
  const k = metres / now;
  commitArchitecture({ pictures: (architecture().pictures ?? []).map((p) => (p.id === id ? { ...p, scale: p.scale * k, x: a.x + (p.x - a.x) * k, y: a.y + (p.y - a.y) * k, scaled: true as const } : p)) });
  return true;
}
/** The picture moved so that what is at `a` lies at `b`. */
export const movePicture = (id: string, a: P2, b: P2): void => commitArchitecture({ pictures: (architecture().pictures ?? []).map((p) => (p.id === id ? { ...p, x: p.x + b.x - a.x, y: p.y + b.y - a.y } : p)) });
