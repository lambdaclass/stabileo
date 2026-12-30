import type { BeamContext, BeamDemand } from '../beam-row';
import { beamBarWhere } from '../beam-row';
import type { Fmt } from '../format';
import { check, tieFloorOf, type BeamAdopted, type CheckLine } from '../types';

/** 7.3: no longitudinal bar of a beam under Ø12, nor in the corners of a stirrup that takes torsion (8.2.6), mm. */
export const TORSION_CORNER = 12;
/** 8.1.6: the ends of a frame beam, in depths of it. */
export const END_ZONE_DEPTHS = 2;
const END_HOOP_MAX = 0.15, BARS_PER_HOOP = 8;
/** The farthest apart torsion's longitudinal bars stand round the stirrup, m (8.2.6). */
export const SIDE_GAP = 0.3;

const framed = (d: Pick<BeamDemand, 'ends'>, end: 'start' | 'end'): boolean => !d.ends || d.ends[end].kind === 'column';

export const isFrameBeam = (d: Pick<BeamDemand, 'ends'>): boolean => framed(d, 'start') || framed(d, 'end');

/** How far the closer stirrups run from each end's face, m; none where the beam frames into no column or wall. */
export const endZoneOf = (d: BeamDemand): [number, number] => [framed(d, 'start') ? END_ZONE_DEPTHS * d.h : 0, framed(d, 'end') ? END_ZONE_DEPTHS * d.h : 0];

/** The closest stirrups the ends of a frame beam take, m, and its thinnest longitudinal bar, mm. */
export function endHoopsOf(d: BeamDemand, a: Pick<BeamAdopted, 'top' | 'bottom' | 'at' | 'torsionLong'>, dEff: number): { sEnd: number; barMin: number } {
  const groups = [...a.top, ...a.bottom, ...Object.values(a.at ?? {}).flatMap((x) => [...x.top, ...x.bottom]), ...(a.torsionLong ? [a.torsionLong] : [])];
  const barMin = Math.min(...groups.filter((g) => g.count > 0 && g.dia > 0).map((g) => g.dia), 99);
  return { barMin, sEnd: isFrameBeam(d) ? Math.min(dEff / 4, (BARS_PER_HOOP * barMin) / 1000, END_HOOP_MAX) : Infinity };
}

/** The list a beam's bars are proposed from: none under Ø12, and in a frame beam none so thin that its end stirrups would come closer than the project allows, where the list has a thicker one. */
export function withBeamBars(c: BeamContext, d?: Pick<BeamDemand, 'ends'>): BeamContext {
  const allowed = c.diameters.filter((x) => x >= TORSION_CORNER), least = !d || isFrameBeam(d) ? (tieFloorOf(c) * 1000) / BARS_PER_HOOP : 0;
  const held = allowed.filter((x) => x >= least - 1e-9);
  return { ...c, diameters: held.length ? held : allowed.length ? allowed : c.diameters };
}

export const hangerBarOf = (c: BeamContext): number => beamBarWhere(c, (x) => x >= TORSION_CORNER);

/** Torsion bars round a stirrup `ue` m long, no farther than 300 mm apart and one in each corner (8.2.6). */
export const sideBars = (ue: number): number => Math.max(4, 2 * Math.ceil(ue / SIDE_GAP / 2));

/** 7.3 on a frame beam's concrete: 300 mm and three times the slab deep, 200 mm wide and no wider than the column and its own depth. */
export function beamSizeCheck(d: BeamDemand, fmt: Fmt): CheckLine[] {
  if (!isFrameBeam(d)) return [];
  const slab = Math.max(0, d.flange?.hf ?? 0, ...(d.slabs ?? []).map((s) => s.hf)), hMin = Math.max(0.3, 3 * slab);
  const widest = (['start', 'end'] as const).flatMap((k) => {
    const end = d.ends?.[k], post = d.posts?.[k];
    if (end?.kind !== 'column' || !post) return [];
    const along = 2 * end.half;
    return [Math.abs(post.b - along) <= Math.abs(post.h - along) ? post.h : post.b];
  });
  const bMax = widest.length ? Math.min(...widest) + d.h : Infinity, cm = (v: number) => fmt(v * 100, 0);
  return [check('rcSheets.ts500.v.beamSize', d.h >= hMin - 1e-9 && d.b >= 0.2 - 1e-9 && d.b <= bMax + 1e-9, {
    clause: '7.3', demand: `${cm(d.b)} × ${cm(d.h)} cm`, capacity: `h ≥ ${cm(hMin)} cm · ${Number.isFinite(bMax) ? `20 ≤ bw ≤ ${cm(bMax)}` : 'bw ≥ 20'} cm`,
  })];
}
