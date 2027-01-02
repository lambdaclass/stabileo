import type { XY } from '../../../engine/physical/physical-frame';
import { modelStore } from '../../../store/model.svelte';
import { add, dot, sub, type Vec3 } from '../../solids';
import { fromPlate, k3, standsAt, wallsOfBar, type FabBar, type Plate } from '../fab';
import { depthOf, widthOf, type Wall } from '../profile';
import type { Single } from './units';

/**
 * The file a saw, a drill or a plasma cutter reads for one piece, in the DSTV format. All of a piece is in one set
 * of axes: X along it from its first point, Y up its height from the bottom flange, Z from behind towards the front.
 * `v` is the front, `h` the back, `o` the top and `u` the bottom: the first two are read in X and Y, the others in X and Z.
 */
export type Face = 'v' | 'o' | 'u' | 'h';
export interface NcFace { face: Face; ring: XY[]; bores: Array<{ at: XY; d: number }> }
export interface NcAxes { o: Vec3; x: Vec3; y: Vec3; z: Vec3 }
export interface NcPiece { code: 'I' | 'U' | 'C' | 'L' | 'M' | 'B'; length: number; height: number; width: number; tf: number; tw: number; r: number; faces: NcFace[]; axes: NcAxes | null }

const WIDE = (f: NcFace, w: number, h: number): boolean => f.ring.length === 4 && f.ring.every(([x, y]) => (Math.abs(x) < 1e-4 || Math.abs(x - w) < 1e-4) && (Math.abs(y) < 1e-4 || Math.abs(y - h) < 1e-4));
const CODES: Partial<Record<FabBar['profile']['shape'], NcPiece['code']>> = { i: 'I', channel: 'U', angle: 'L', box: 'M' };

/** How a bar lies for its file: a channel with its web at the back, an angle with its leg at the bottom as well. */
function axesOf(b: FabBar): NcAxes {
  const web = b.profile.walls.find((w) => w.role === 'web'), leg = b.profile.walls.find((w) => w.along === 'y'), open = b.profile.shape === 'channel' || b.profile.shape === 'angle', mid = (b.profile.y0 + b.profile.y1) / 2;
  const turnY = open && web ? (web.c[0] > mid ? 1 : -1) : 1, turnZ = b.profile.shape === 'angle' && leg ? (leg.c[1] < (b.profile.z0 + b.profile.z1) / 2 ? 1 : -1) : 1;
  const x = k3(b.x, turnY * turnZ), y = k3(b.z, turnZ), z = k3(b.y, -turnY), p = b.profile;
  const o = add(add(standsAt(b), k3(b.z, turnZ > 0 ? p.z0 : p.z1)), k3(b.y, turnY > 0 ? p.y1 : p.y0));
  return { o, x, y, z };
}
export function ncPiece(s: Single): NcPiece | null {
  if (s.flat) return { code: 'B', length: s.flat.w, height: s.flat.h, width: s.flat.t, tf: s.flat.t, tw: s.flat.t, r: 0, axes: null, faces: [{ face: 'v', ring: s.flat.outline, bores: s.flat.bores }] };
  const b = s.bar, p = b?.profile, lips = p?.walls.some((w) => w.role === 'lipTop' || w.role === 'lipBottom'), code = p && (p.shape === 'channel' && lips ? 'C' : CODES[p.shape]);
  if (!b || !p?.walls.length || !code || b.profile !== b.end) return null;
  const axes = axesOf(b), walls = wallsOfBar(b), side = p.walls.find((w) => w.role === 'web' || w.role === 'left')!;
  const whole: Wall = { role: 'web', c: [side.c[0], (p.z0 + p.z1) / 2], along: 'z', w: depthOf(p), t: side.t }, tall = { ...p, walls: [whole] }, [front] = wallsOfBar({ ...b, profile: tall, end: tall });
  if (!front) return null;
  const at = (w: Plate, q: XY): Vec3 => { const d = sub(fromPlate(w, q), axes.o); return [dot(d, axes.x), dot(d, axes.y), dot(d, axes.z)]; };
  const read = (w: Plate, face: Face, bores: readonly Plate[]): NcFace => {
    const k = face === 'v' || face === 'h' ? 1 : 2, put = (from: Plate) => (q: XY): XY => { const v = at(from, q); return [v[0], v[k]!]; }, ring = w.outline.map(put(w)), turn = ring.reduce((t, a, i) => { const c = ring[(i + 1) % ring.length]!; return t + a[0] * c[1] - c[0] * a[1]; }, 0);
    return { face, ring: turn < 0 ? ring.reverse() : ring, bores: bores.flatMap((f) => f.bores.map((h) => ({ at: put(f)(h.at), d: h.d }))) };
  };
  const faces: NcFace[] = [], flange = (w: Plate & { role: string }): Face => (dot(sub(w.o, axes.o), axes.y) > depthOf(p) / 2 ? 'o' : 'u');
  if (code === 'M') for (const w of walls.filter((q) => q.role === 'left' || q.role === 'right')) { const near = dot(sub(w.o, axes.o), axes.z) > widthOf(p) / 2; faces.push(read(front, near ? 'v' : 'h', [w])); }
  else faces.push(read(front, 'v', walls.filter((w) => w.role === 'web')));
  for (const w of walls.filter((q) => q.role === 'top' || q.role === 'bottom')) faces.push(read(w, flange(w), [w]));
  const xs = faces.flatMap((f) => f.ring.map((q) => q[0])), x0 = Math.min(...xs), length = Math.max(...xs) - x0;
  const moved = faces.map((f) => ({ ...f, ring: f.ring.map(([x, y]): XY => [x - x0, y]), bores: f.bores.map((h) => ({ ...h, at: [h.at[0] - x0, h.at[1]] as XY })) })), e = modelStore.elements.get(b.elements[0]!), r = (modelStore.sections.get(e?.sectionId ?? -1) as { r?: number } | undefined)?.r;
  return { code, length, height: depthOf(p), width: widthOf(p), tf: p.tf, tw: p.tw, r: r ?? 0, faces: moved, axes: { ...axes, o: add(axes.o, k3(axes.x, x0)) } };
}

const plain = (s: string): string => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e]/g, '_').trim();
const num = (v: number, w = 11, d = 2): string => (Math.abs(v) < 5 * 10 ** -(d + 1) ? 0 : v).toFixed(d).padStart(w);
/** The file of a piece, in mm and kg; null for a profile that the format has no code for, or that is not cut from stock. */
export function ncFile(s: Single, o: { project: string; grade: string; paint?: number }): string | null {
  const p = ncPiece(s);
  if (!p) return null;
  const mm = (v: number) => v * 1000, kg = (s.weight * 1000) / 9.80665, size = p.code === 'B' ? `PL${+mm(p.tw).toFixed(1)}*${+mm(p.height).toFixed(1)}` : plain(s.name).replace(/\s+/g, '');
  const head = [`** ${s.mark}.nc1`, `  ${plain(o.project) || '-'}`, `  ${s.mark}`, '  1', `  ${s.mark}`, `  ${plain(o.grade) || '-'}`, `  ${s.count}`, `  ${size}`, `  ${p.code}`, num(mm(p.length)), num(mm(p.height)), num(mm(p.width)), num(mm(p.tf)), num(mm(p.tw)), num(mm(p.r)), num(p.code === 'B' ? kg / (p.length * p.height) : kg / p.length, 11, 3), num(o.paint ?? 0, 11, 3), ...[0, 0, 0, 0].map(() => num(0, 11, 3)), '', '', '', ''];
  const bores = p.faces.flatMap((f) => f.bores.map((b) => `  ${f.face}${num(mm(b.at[0]))}${f.face === 'v' || f.face === 'h' ? 'u' : 's'}${num(mm(b.at[1]))}${num(mm(b.d))}${num(0)}`));
  const shaped = p.faces.some((f) => !WIDE(f, p.length, f.face === 'v' || f.face === 'h' ? p.height : p.width)) || p.code === 'B';
  const rings = shaped ? p.faces.flatMap((f) => ['AK', ...[...f.ring, f.ring[0]!].map(([x, y], i) => `  ${i ? ' ' : f.face}${num(mm(x))}${i ? ' ' : f.face === 'v' || f.face === 'h' ? 'u' : 's'}${num(mm(y))}${num(0)}`)]) : [];
  return `${['ST', ...head, ...(bores.length ? ['BO', ...bores] : []), ...rings, 'EN'].join('\r\n')}\r\n`;
}
