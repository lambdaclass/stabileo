import { columnLayout, transverseMandrel } from '../column-layout';
import { hookPath, tieSlack, type Pt } from '../column-tie-path';
import type { BarShape, BendRules } from '../shape';
import type { ColumnAdopted } from '../types';
import { ringAngles } from './geometry';

/** How far the ends of a circular hoop run past each other before their hooks, m (ACI 318-19 §25.7.2.4). */
const OVERLAP = 0.15;
const HOOK = 135;
/** The turns that anchor each end of a spiral where the code names no other number (ACI 318-19 §25.7.3.4). */
export const ANCHOR_TURNS = 1.5;
/** The straight pieces a turn of a spiral is drawn with in space, and the turns a sketch shows. */
const TURN_SIDES = 16, SKETCH_TURNS = 5;
/** How far inside its circle a hoop's straight pieces may pass, m. */
const SAG = 4e-4;

type Ring = Pick<ColumnAdopted, 'ring' | 'corner' | 'tieDia' | 'eurocodeBends'> & Partial<ColumnAdopted>;

/** The radius of the centreline of the hoops or the spiral, m. */
export const windingRadius = (D: number, a: Pick<ColumnAdopted, 'tieDia'>, cover: number): number => D / 2 - cover - a.tieDia / 2000;

export interface RoundHoop { pts: Pt[]; radius: number; overlap: number; slack: number; shape: BarShape }

const unit = (t: number): Pt => [Math.cos(t), Math.sin(t)];
/** Where the corners stand of straight pieces, `d` radians each, that add up to the length of their arc of radius `r`. */
const cornerRadius = (r: number, d: number): number => (r * (d / 2)) / Math.sin(d / 2);

/** The corners of a hoop's ring between its ends. */
function ringCorners(r: number, from: number, sweep: number): Pt[] {
  const n = Math.ceil(sweep / Math.sqrt((12 * SAG) / r)), d = sweep / n, out = cornerRadius(r, d);
  return Array.from({ length: n }, (_, k) => { const [x, y] = unit(from + (k + 0.5) * d); return [out * x, out * y]; });
}

/**
 * A circular hoop from the section's centre, m: once round the ring and on past its first bar to the
 * next one 150 mm or farther, each end hooked 135° into the core round the bar it stops at.
 */
export function roundHoop(D: number, a: ColumnAdopted, cover: number, R: BendRules): RoundHoop {
  const td = a.tieDia / 1000, radius = windingRadius(D, a, cover), n = Math.max(1, a.ring ?? 1), step = (2 * Math.PI) / n;
  const past = step * Math.max(1, Math.ceil(OVERLAP / (radius * step) - 1e-9)), start = ringAngles(n)[0]!, end = start + 2 * Math.PI + past;
  const mandrel = Math.max(a.corner / 1000, transverseMandrel(a)), rh = (mandrel + td) / 2, tail = R.extension(a.tieDia, HOOK, 'transverse');
  const centre = (t: number): Pt => { const [x, y] = unit(t); return [(radius - rh) * x, (radius - rh) * y]; };
  const pts: Pt[] = [...hookPath(centre(start), rh, start, -1, HOOK, tail).reverse(), ...ringCorners(radius, start, end - start), ...hookPath(centre(end), rh, end, 1, HOOK, tail)];
  const hook = (rh * HOOK * Math.PI) / 180 + tail;
  return {
    pts, radius, overlap: radius * past, slack: tieSlack(pts, columnLayout({ b: D, h: D }, a, cover).bars, a.tieDia),
    shape: { pts, mandrel, dia: a.tieDia, coil: { radius, turns: 0, pitch: 0, flat: 1 + past / (2 * Math.PI), ends: 2 * hook } },
  };
}

/** A spiral of `height` m, closed at each end by `anchor` turns laid flat; `pts` its first turns seen from the side. */
export function spiralShape(D: number, a: Ring & Pick<ColumnAdopted, 'tieSpacing'>, cover: number, height: number, anchor = ANCHOR_TURNS): BarShape {
  const radius = windingRadius(D, a, cover), pitch = a.tieSpacing, turns = height / pitch;
  const shown = Math.min(SKETCH_TURNS, turns), lift = Math.max(pitch, radius / 2);
  const pts: Pt[] = Array.from({ length: Math.ceil(2 * shown) + 1 }, (_, i) => [i % 2 ? radius : -radius, (i * lift) / 2]);
  return { pts, mandrel: 2 * radius - a.tieDia / 1000, dia: a.tieDia, coil: { radius, turns, pitch, flat: 2 * anchor, ends: 0 } };
}

/** The spiral's centreline from the section's centre, z from the bottom of its climb, m: pieces that touch its circle, whose corners the mandrel rounds. */
export function spiralPath(shape: BarShape): Array<[number, number, number]> {
  const { radius, turns, pitch, flat } = shape.coil!, lead = flat / 2, all = turns + flat;
  const n = Math.ceil(all * TURN_SIDES), out = radius / Math.cos((Math.PI * all) / n);
  const at = (t: number, r: number): [number, number, number] => { const [x, y] = unit(Math.PI / 2 + 2 * Math.PI * t); return [r * x, r * y, pitch * Math.min(turns, Math.max(0, t - lead))]; };
  return [at(0, radius), ...Array.from({ length: n }, (_, i) => at((all * (i + 0.5)) / n, out)), at(all, radius)];
}

/** What a coil writes in a schedule: its diameter out to out and, wound up, its turns and pitch; the flat turns or the overlap after it. */
export function coilText(shape: BarShape, cm: (m: number) => string): string {
  const { radius, turns, pitch, flat, ends } = shape.coil!, out = `⌀=${cm(2 * radius + shape.dia / 1000)}`;
  return turns > 0 ? `${out} · ${Math.round(turns * 10) / 10}×p=${cm(pitch)} + ${Math.round(flat * 10) / 10}×p=0` : `${out} · +${cm(2 * Math.PI * radius * (flat - 1))}${ends > 0 ? ` · 2×135° · D=${cm(shape.mandrel)}` : ''}`;
}
