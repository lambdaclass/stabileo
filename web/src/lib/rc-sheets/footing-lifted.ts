import { slabProvisions } from '../engine/codes/argentina/losas';
import type { Fmt } from './format';
import { hookFits, meshText, proposeLayer } from './footing-mesh';
import type { FootingAnchorage, FootingRowCode, StripReading } from './footing-design';
import type { BandReading } from './footing-mechanics';
import type { FootingAdopted, FootingContext, FootingMesh, LiftedTop } from './footing-types';
import { check, ratioOf, type CheckLine } from './types';

/** Below this moment, kN·m, or shear, kN, nothing lifts. */
export const LIFTS = 1e-6;

/** The top bars' effective depth along `dir`, m: `over` the diameter of the layer above them, mm, and the bars as laid, or 12 mm where there are none yet. */
export const topDepth = (h: number, cover: number, m: FootingMesh | undefined, over = 0): number => h - cover - over / 1000 - (m?.dia || 12) / 2000;

/** The side that lifts against its top bars: `area` cm² of them over a `width`, no fewer than the minimum of the face in tension (§8.6.1.1), hooked at the edge. */
export function liftedTop(c: FootingContext, an: FootingAnchorage | undefined, { asOf, capOf, vcOf }: StripReading, h: number, width: number, depth: number, m: FootingMesh | undefined, area: number, k: Pick<BandReading, 'top' | 'up' | 'room'>): LiftedTop {
  const laid = !!m && m.dia > 0 && area > 0;
  const ld = laid && an ? an.ldh({ fc: c.fc, fy: c.fy }, m.dia) : 0, available = Math.max(0, (Number.isFinite(k.room) ? k.room : 0) - c.cover);
  const fits = !laid || !(k.top > LIFTS) || (!!an && hookFits(an, m.dia, h, c.cover));
  return {
    mu: k.top, vu: k.up, asReq: Math.max(asOf(k.top, width, depth), slabProvisions('2025', c.fy, h).AsMin * width), asProvided: laid ? area : 0,
    phiMn: laid ? capOf(area, width, depth) : 0, phiVc: laid ? vcOf(area, width, depth) : 0,
    anchorage: { ld, available, fits, ok: fits && (!laid || !(k.top > LIFTS) || ld <= available + 1e-9) },
  };
}
export const liftedRatios = (k: Pick<LiftedTop, 'phiMn' | 'phiVc'> | undefined, own: Pick<BandReading, 'top' | 'up'>): number[] => {
  const of = (u: number, cap: number) => (u > LIFTS ? ratioOf(u, cap) : 0);
  return [of(own.top, k?.phiMn ?? 0), of(own.up, k?.phiVc ?? 0)];
};
/** What a thicker base can answer of the side that lifts: its bending, its shear and the room for its hooks. */
export const liftedHolds = (k: LiftedTop | undefined): boolean => !k || k.anchorage.fits && Math.max(...liftedRatios(k, { top: k.mu, up: k.vu })) <= 1 + 1e-9;

/** Top meshes for the steel asked along each axis, cm² over the base; none where nothing is asked. */
export function proposeTops(asked: ReadonlyArray<readonly ['x' | 'y', number]>, size: Pick<FootingAdopted, 'B' | 'L'>, sMax: number, pick: (dir: 'x' | 'y') => readonly number[], cover: number): FootingAdopted['tops'] {
  const flat = { B: size.B, L: size.L, ex: 0, ey: 0 };
  return asked.length ? Object.fromEntries(asked.map(([dir, as]) => [dir, proposeLayer(dir, flat, as, sMax, pick(dir), cover, true)])) : undefined;
}

/** The side a base lifts from: its top bars along `dir` for the moment, no fewer than the minimum, for the shear and hooked at the edge. Bars it has not are a failure, not left to the concrete: it no longer stands on the ground there (§14.1.3). */
export function liftedChecks(k: LiftedTop | undefined, m: FootingMesh | undefined, dir: 'x' | 'y', where: string, code: Pick<FootingRowCode, 'anchorage' | 'oneWayClause'>, fmt: Fmt): CheckLine[] {
  if (!k || !(Math.max(k.mu, k.vu) > LIFTS)) return [];
  const [bend, shear] = liftedRatios(k, { top: k.mu, up: k.vu }) as [number, number], at = where ? ` · ${where}` : '', X = dir.toUpperCase();
  const knm = (v: number) => `${fmt(v, 1)} kN·m`, cm2 = (v: number) => `${fmt(v, 2)} cm²`, cm = (v: number) => `${fmt(v * 100, 1)} cm`;
  const laid = k.asProvided > 0 && !!m;
  return [
    check(`rcSheets.v.footLifted${X}`, laid && bend <= 1 + 1e-9 && k.asProvided >= k.asReq - 1e-6, { clause: `§13.2.7.1, §8.6.1.1${at}`, demand: `${knm(k.mu)} · ${cm2(k.asReq)}`, capacity: laid ? `${meshText(m)} · ${knm(k.phiMn)} · ${cm2(k.asProvided)}` : '—', ratio: laid ? bend : Infinity }),
    ...(laid ? [
      ...(k.vu > LIFTS ? [check(`rcSheets.v.footShear${X}`, shear <= 1 + 1e-9, { clause: `§13.2.7.2, ${code.oneWayClause}${at}`, demand: `↑ ${fmt(k.vu, 1)} kN`, capacity: `${fmt(k.phiVc, 1)} kN`, ratio: shear })] : []),
      ...(k.mu > LIFTS ? [check('rcSheets.v.footTopAnchor', k.anchorage.ok, { clause: `${code.anchorage?.clause.hooked ?? ''}${at}`, demand: `ldh ${cm(k.anchorage.ld)}`, capacity: cm(k.anchorage.available) })] : []),
    ] : []),
  ];
}

/** The top bars' spacing against the footing's largest. */
export const topSpacingChecks = (tops: ReadonlyArray<FootingMesh | undefined>, sMax: number, clause: string, fmt: Fmt): CheckLine[] => tops.flatMap((m) => (m && m.dia > 0 ? [check('rcSheets.v.footSpacingTop', m.spacing <= sMax + 1e-9, { clause, demand: `${fmt(m.spacing * 100, 1)} cm`, capacity: `≤ ${fmt(sMax * 100, 1)} cm` })] : []));
