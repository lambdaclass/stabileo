import { parseCadDxf, cadImportProblem } from '../cad/parse';
import type { CadDocument } from '../cad/types';
import { laidPoint, laidExtent, type Underlay } from '../model/underlay';
import { layDxfTemplate } from '../pro/ai-building/dxf-template';
import { modelStore } from '../store/model.svelte';
import { AttachError, type AiImage } from './attachments.svelte';
import { plainContext } from '../theme/ink';

export const MAX_DXF_BYTES = 30 * 1024 * 1024;
const MAX_LINES = 320;
const MIN_LINE = 0.3;
const WALL = /mur|wall|pared|tabique|muro|cerr|arwall|casco/i;
const COLUMN = /^(col|colum|pilar|column)|[-_ ]col(umn)?s?$|columna/i;
const STAIR = /stair|escal|esc\b/i;
const NOISE = /fur|mueb|mobil|dim|cota|text|hatch|defpoints|sanit|equip|plant|arbol|tree|kitchen|cocina|bath|ba[ñn]o|door|puert|window|ventan|floor|piso|title|rotul|grid|eje/i;

export interface DxfForAi { name: string; unit: string; underlay: Underlay; context: string; extent: { x0: number; y0: number; x1: number; y1: number } }

type Seg = { layer: string; a: [number, number]; b: [number, number]; len: number };

function laidSegments(u: Underlay): Seg[] {
  const out: Seg[] = [];
  const s = u.segments;
  for (let i = 0, k = 0; i < s.length; i += 4, k++) {
    const a = laidPoint(u, s[i]!, s[i + 1]!), b = laidPoint(u, s[i + 2]!, s[i + 3]!);
    const layer = u.layers?.[u.segLayer?.[k] ?? -1] ?? '';
    out.push({ layer, a, b, len: Math.hypot(b[0] - a[0], b[1] - a[1]) });
  }
  return out;
}

const f2 = (v: number) => (Math.round(v * 100) / 100).toFixed(2);

/** Closed rectangles drawn on a column layer, by their centre and size: the drawing's own columns. */
function columnShapes(segs: readonly Seg[]): Array<{ layer: string; at: [number, number]; b: number; h: number }> {
  const byLayer = new Map<string, Seg[]>();
  for (const s of segs) if (COLUMN.test(s.layer)) (byLayer.get(s.layer) ?? byLayer.set(s.layer, []).get(s.layer)!).push(s);
  const out: Array<{ layer: string; at: [number, number]; b: number; h: number }> = [];
  for (const [layer, list] of byLayer) {
    const seen = new Set<string>();
    for (const s of list) {
      const near = list.filter((t) => Math.min(...[t.a, t.b].flatMap((p) => [s.a, s.b].map((q) => Math.hypot(p[0] - q[0], p[1] - q[1])))) < 0.01);
      const pts = [...near, s].flatMap((t) => [t.a, t.b]);
      const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
      const b = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
      if (b < 0.1 || h < 0.1 || b > 1.5 || h > 1.5) continue;
      const at: [number, number] = [(Math.max(...xs) + Math.min(...xs)) / 2, (Math.max(...ys) + Math.min(...ys)) / 2];
      const key = `${f2(at[0])},${f2(at[1])}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ layer, at, b, h });
    }
  }
  return out;
}

/** What Stabileo AI is told of a template beside its image: frame, layers, the wall lines and the drawn columns, in metres. */
export function templateContext(name: string, declared: string | null, u: Underlay): string {
  const segs = laidSegments(u);
  const ext = laidExtent([u]);
  const counts = new Map<string, number>();
  for (const s of segs) counts.set(s.layer, (counts.get(s.layer) ?? 0) + 1);
  const walls = segs.filter((s) => WALL.test(s.layer) && s.len >= MIN_LINE);
  const lines = (walls.length ? walls : segs.filter((s) => !NOISE.test(s.layer) && s.len >= MIN_LINE))
    .sort((p, q) => q.len - p.len).slice(0, MAX_LINES);
  const columns = columnShapes(segs);
  const stairs = segs.filter((s) => STAIR.test(s.layer));
  const stairBox = stairs.length ? (() => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of stairs) for (const [x, y] of [s.a, s.b]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    return `${f2(x0)},${f2(y0)} → ${f2(x1)},${f2(y1)}`;
  })() : null;
  return [
    `[DXF template "${name}" is loaded in the model at the foundation level, read in ${u.unit === 'm' ? 'metres' : u.unit}${declared && declared !== u.unit ? ` (the file declared ${declared}; its size says ${u.unit})` : ''}.`,
    'The attached image shows it with a 1 m grid. Coordinates here and in create_building_on_plan are metres in the template\'s frame: x to the right, y up.',
    ext ? `Extent of the drawing: x ${f2(ext.x0)} to ${f2(ext.x1)}, y ${f2(ext.y0)} to ${f2(ext.y1)} m.` : '',
    `Layers (segments): ${[...counts].sort((a, b) => b[1] - a[1]).map(([l, n]) => `${l || '0'} ${n}`).join(', ')}.`,
    columns.length ? `Columns drawn on a column layer (centre x,y; b×h): ${columns.map((c) => `${f2(c.at[0])},${f2(c.at[1])} ${f2(c.b)}×${f2(c.h)}`).join('; ')}.` : '',
    stairBox ? `Stair drawn within ${stairBox}.` : '',
    `${walls.length ? 'Wall lines' : 'Longest lines'} (layer x1,y1,x2,y2), longest first${lines.length === MAX_LINES ? `, the first ${MAX_LINES}` : ''}:`,
    ...lines.map((s) => `${s.layer} ${f2(s.a[0])},${f2(s.a[1])},${f2(s.b[0])},${f2(s.b[1])}`),
    ']',
  ].filter(Boolean).join('\n');
}

/** The template's lines and a 1 m grid scaled into a `px`-wide picture: what the image of a DXF shows. */
export function templatePicture(u: Underlay, px = 1600): { width: number; height: number; lines: Array<[number, number, number, number, 'grid' | 'major' | 'plan']>; labels: Array<{ x: number; y: number; text: string }> } | null {
  const ext = laidExtent([u]);
  if (!ext) return null;
  const pad = 1, x0 = ext.x0 - pad, y0 = ext.y0 - pad, x1 = ext.x1 + pad, y1 = ext.y1 + pad;
  const sc = (px - 60) / Math.max(x1 - x0, y1 - y0);
  const width = Math.round((x1 - x0) * sc) + 60, height = Math.round((y1 - y0) * sc) + 60;
  const P = (x: number, y: number): [number, number] => [40 + (x - x0) * sc, height - 30 - (y - y0) * sc];
  const lines: Array<[number, number, number, number, 'grid' | 'major' | 'plan']> = [];
  const labels: Array<{ x: number; y: number; text: string }> = [];
  const step = x1 - x0 > 80 || y1 - y0 > 80 ? 5 : 1;
  for (let k = Math.ceil(x0); k <= x1; k++) {
    if (k % step) continue;
    const major = k % (step * 5) === 0;
    lines.push([...P(k, y0), ...P(k, y1), major ? 'major' : 'grid']);
    if (major) labels.push({ x: P(k, y0)[0] + 2, y: height - 6, text: String(k) });
  }
  for (let k = Math.ceil(y0); k <= y1; k++) {
    if (k % step) continue;
    const major = k % (step * 5) === 0;
    lines.push([...P(x0, k), ...P(x1, k), major ? 'major' : 'grid']);
    if (major) labels.push({ x: 4, y: P(x0, k)[1] - 4, text: String(k) });
  }
  for (const s of laidSegments(u)) lines.push([...P(...s.a), ...P(...s.b), 'plan']);
  return { width, height, lines, labels };
}

async function pictureImage(u: Underlay, name: string): Promise<AiImage | null> {
  const pic = templatePicture(u);
  if (!pic || typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = pic.width; canvas.height = pic.height;
  // What the AI reads, the same in either theme: a plain context, never the theme's.
  const g = plainContext(canvas);
  if (!g) return null;
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, pic.width, pic.height);
  const style = { grid: ['#e6ebf0', 1], major: ['#b8c4d0', 1], plan: ['#111111', 1.2] } as const;
  for (const kind of ['grid', 'major', 'plan'] as const) {
    g.strokeStyle = style[kind][0]; g.lineWidth = style[kind][1];
    g.beginPath();
    for (const [ax, ay, bx, by, k] of pic.lines) if (k === kind) { g.moveTo(ax, ay); g.lineTo(bx, by); }
    g.stroke();
  }
  g.fillStyle = '#44505c'; g.font = '13px sans-serif';
  for (const l of pic.labels) g.fillText(`${l.text} m`, l.x, l.y);
  const url = canvas.toDataURL('image/jpeg', 0.88);
  return { mediaType: 'image/jpeg', data: url.slice(url.indexOf(',') + 1), name, width: pic.width, height: pic.height };
}

/** A DXF given to Stabileo AI: laid as the template, pictured for the model, and described in metres. */
export async function readDxfForAi(text: string, name: string): Promise<{ dxf: DxfForAi; image: AiImage | null } | { refused: 'unreadable' | 'empty' }> {
  let doc: CadDocument;
  try { doc = parseCadDxf(text, name); } catch { return { refused: 'unreadable' }; }
  const problem = cadImportProblem(doc);
  if (problem) return { refused: problem === 'emptyFile' ? 'empty' : 'unreadable' };
  const laid = layDxfTemplate(doc, name);
  if (!laid) return { refused: 'empty' };
  if (typeof window !== 'undefined' && modelStore.nodes.size === 0) window.dispatchEvent(new CustomEvent('stabileo-zoom-to-fit'));
  const ext = laidExtent([laid.underlay])!;
  const dxf: DxfForAi = { name, unit: laid.unit, underlay: laid.underlay, context: templateContext(name, doc.suggestedUnit, laid.underlay), extent: ext };
  return { dxf, image: await pictureImage(laid.underlay, name) };
}

/** A dropped or picked DXF as an attachment: its picture, carrying its context. */
export async function dxfAttachment(file: File): Promise<AiImage> {
  if (file.size > MAX_DXF_BYTES) throw new AttachError('tooLarge');
  const r = await readDxfForAi(await file.text(), file.name);
  if ('refused' in r || !r.image) throw new AttachError('unreadable');
  return { ...r.image, context: r.dxf.context };
}
