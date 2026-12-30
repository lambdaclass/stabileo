import { curveConstants, strengthRatio } from '../../concrete/mander';
import { barArea } from '../bars';
import type { SectionDrawing } from '../drawing';

/** What the hoops do to the concrete inside them (Mander, Priestley and Park, 1988), MPa. */
export interface Confinement {
  /** The share of the core that is confined, between bars and between hoops. */
  ke: number;
  /** Volume of the hoops over that of the core. */
  rhoS: number;
  pressures: [number, number];
  fcc: number; epsCC: number; epsCU: number;
}

export interface Hoops { spacing: number; fyh: number; /** The strain of the hoops at their greatest stress. */ epsSu: number }

type Drawn = Pick<SectionDrawing, 'b' | 'h' | 'cover' | 'tieDia' | 'bars' | 'ties' | 'crossties' | 'round'>;

/** The strain of the concrete at its peak without hoops: 0.002, and that of EN 1992-1-1 Table 3.1 once it is more. */
export const peakStrain = (fc: number): number => Math.max(0.002, (0.7 * fc ** 0.31) / 1000);

/** Priestley, Seible and Calvi (1996), and EN 1998-2 Annex E: the strain at which the first hoop breaks, from below. */
export const crushingStrain = (rhoS: number, fyh: number, epsSu: number, fcc: number): number => 0.004 + (1.4 * rhoS * fyh * epsSu) / fcc;

/** The clear distances between the bars a face's legs hold, squared and added up. `at` along the face, m. */
function arches(face: ReadonlyArray<{ at: number; dia: number }>, legs: readonly number[], reach: number): number {
  const held = new Map<number, number>();
  for (const b of face) if (b === face[0] || b === face[face.length - 1]) held.set(b.at, b.dia / 1000);
  for (const x of legs) {
    const near = face.reduce<{ at: number; dia: number } | null>((m, b) => (!m || Math.abs(b.at - x) < Math.abs(m.at - x) ? b : m), null);
    if (near && Math.abs(near.at - x) <= near.dia / 2000 + reach) held.set(near.at, near.dia / 1000);
    else held.set(x, 0);
  }
  const at = [...held].sort((p, q) => p[0] - q[0]);
  return at.slice(1).reduce((s, [x, d], i) => s + Math.max(0, x - at[i]![0] - (d + at[i]![1]) / 2) ** 2, 0);
}

function faceOf(d: Drawn, along: 'x' | 'y', far: boolean): Array<{ at: number; dia: number }> {
  const across = along === 'x' ? 'y' : 'x', size = along === 'x' ? d.h : d.b, inset = d.cover + d.tieDia / 1000;
  const behind = (b: Drawn['bars'][number]) => (far ? size - b[across] : b[across]) - inset - b.dia / 2000;
  const bars = d.bars.filter((b) => b.x > 0 && b.x < d.b && behind(b) > -1e-3 && behind(b) < Math.max(b.dia / 4000, d.tieDia / 1000) + 1e-3);
  return bars.map((b) => ({ at: b[along], dia: b.dia })).sort((p, q) => p.at - q.at);
}

function rectangular(d: Drawn, h: Hoops): { ke: number; rhoS: number; pressures: [number, number] } {
  const td = d.tieDia / 1000, ah = barArea(d.tieDia) * 1e-4, bc = d.b - 2 * d.cover - td, dc = d.h - 2 * d.cover - td;
  const upright = [...d.ties.map((t) => t.x1), ...(d.crossties ?? []).filter((c) => c.across === 'h').map((c) => c.leg[0][0])];
  const level = (d.crossties ?? []).filter((c) => c.across === 'b').map((c) => c.leg[0][1]);
  const faces = [
    [faceOf(d, 'x', false), upright], [faceOf(d, 'x', true), upright], [faceOf(d, 'y', false), level], [faceOf(d, 'y', true), level],
  ] as const;
  const open = faces.reduce((s, [bars, legs]) => s + arches(bars, legs, 2 * td), 0) / 6;
  const rhoCC = d.bars.reduce((s, b) => s + barArea(b.dia) * 1e-4, 0) / (bc * dc), clear = Math.max(0, h.spacing - td);
  const ke = (Math.max(0, 1 - open / (bc * dc)) * Math.max(0, 1 - clear / (2 * bc)) * Math.max(0, 1 - clear / (2 * dc))) / (1 - rhoCC);
  const rhoX = ((2 + level.length) * ah) / (h.spacing * dc), rhoY = ((2 + upright.length) * ah) / (h.spacing * bc);
  const [p, q] = [rhoX, rhoY].map((r) => ke * r * h.fyh) as [number, number];
  return { ke, rhoS: rhoX + rhoY, pressures: p <= q ? [p, q] : [q, p] };
}

function circular(d: Drawn, h: Hoops): { ke: number; rhoS: number; pressures: [number, number] } {
  const td = d.tieDia / 1000, ds = d.b - 2 * d.cover - td, core = (Math.PI * ds * ds) / 4;
  const rhoCC = d.bars.reduce((s, b) => s + barArea(b.dia) * 1e-4, 0) / core;
  const arch = Math.max(0, 1 - Math.max(0, h.spacing - td) / (2 * ds));
  const ke = (d.round === 'spiral' ? arch : arch * arch) / (1 - rhoCC), rhoS = (4 * barArea(d.tieDia) * 1e-4) / (ds * h.spacing);
  const p = 0.5 * ke * rhoS * h.fyh;
  return { ke, rhoS, pressures: [p, p] };
}

/** Null where the hoops leave nothing confined. */
export function confinementOf(d: Drawn, fc: number, h: Hoops): Confinement | null {
  if (!(h.spacing > 0) || !(d.tieDia > 0) || d.b <= 2 * d.cover + d.tieDia / 1000 || d.h <= 2 * d.cover + d.tieDia / 1000) return null;
  const c = d.round ? circular(d, h) : rectangular(d, h);
  if (!(c.ke > 0) || !(c.pressures[1] > 0)) return null;
  const fcc = Math.max(1, strengthRatio(c.pressures[0] / fc, c.pressures[1] / fc)) * fc;
  return { ...c, fcc, epsCC: curveConstants(fc, fcc, peakStrain(fc)).epsCC, epsCU: crushingStrain(c.rhoS, h.fyh, h.epsSu, fcc) };
}
