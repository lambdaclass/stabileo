import { clauses103, type Settings103 } from '../../codes/inpres103/basis';
import { couplerRises, lapLeg, lapRises, verticalRatios } from '../../codes/inpres103/wall';
import { barArea, roundDown } from '../bars';
import type { Fmt } from '../format';
import { check, tieDiametersOf, tieFloorOf } from '../types';
import { wallVerticalBars } from '../wall-member';
import type { WallRow } from '../wall-row';
import { edgeDensity103 } from './wall';

/** How a hinge zone's verticals are spliced over its floor: m up to each group's splice, whether couplers join them, and the ties that hold each lap. */
export interface WallLaps103 { rises: number[]; coupled: boolean; ties: { dia: number; spacing: number } | null }

/** m from the floor to where the vertical `x` m from the wall's middle is spliced: its place along the wall gives its group. */
export function lapRiseAt(r: Pick<WallRow, 'length' | 'thickness' | 'cover' | 'adopted' | 'laps'>): (x: number) => number {
  const rises = r.laps?.rises;
  if (!rises) return () => 0;
  const places = [...new Set(wallVerticalBars(r.length, r.thickness, r.cover, r.adopted).map((b) => Math.round(b.x * 1000)))].sort((a, b) => a - b);
  return (x) => rises[places.reduce((best, p, i) => (Math.abs(p - x * 1000) < Math.abs(places[best]! - x * 1000) ? i : best), 0) % rises.length]!;
}

/** The largest tie spacing that holds laps of bars from `thin` to `thick` mm, and its bar: [2.2-29] with the 10·db of 3.7.2. */
function lapTies(r: WallRow, thin: number, thick: number, fy: number): { dia: number; spacing: number } | null {
  const fyt = Math.min(fy, 500), floor = tieFloorOf(r);
  for (const dia of tieDiametersOf(r)) {
    const spacing = roundDown(Math.min((10 * thin) / 1000, barArea(dia) / lapLeg(thick, fy, fyt, 1)), 0.005);
    if (spacing >= floor - 1e-9) return { dia, spacing };
  }
  return null;
}

/** The walls with their hinge zones' splices laid out, each with the line that says how: over a storey or a footing only, for a wall starting anywhere else has nothing to be spliced to. */
export function withWallLaps103(rows: readonly WallRow[], s: Settings103, fcOf: (r: WallRow) => { fc: number; fy: number }, fmt: Fmt): WallRow[] {
  const clause = clauses103(s).wall.laps;
  return rows.map((r) => {
    const under = rows.find((x) => x.key === r.stack?.below), { fc, fy } = fcOf(r), a = r.adopted;
    if (!r.seismic?.capacity?.hinge || (!under && !r.onFooting)) return r;
    const lap = Math.max(0, ...[r, under].flatMap((x) => (x?.vLaps ?? []).map((v) => v.lap))), thickest = Math.max(a.vertical.diameter, a.boundary?.diameter ?? 0);
    const held = s.edition === '2021' || thickest > 16, ties = held && a.curtains === 2 ? lapTies(r, s.edition === '2021' ? Math.min(a.vertical.diameter, a.boundary?.diameter ?? Infinity) : thickest, thickest, fy) : null, staggered = lapRises(s, lap, r.height - r.cover);
    const lapped = !!staggered && !(held && !ties) && edgeDensity103(a, r.thickness) * (1 + 1 / staggered.length) <= verticalRatios(s.edition, fc, fy).lapped + 1e-9;
    const rises = lapped ? staggered : couplerRises(s), levels = `1/${rises.length} · ${rises.map((x) => `+${fmt(x)}`).join(' · ')} m`;
    const line = lapped
      ? check('rcSheets.inpres.v.wallLaps', true, { clause: `${clause}${ties ? ', 2.2.10.3' : ''}`, demand: `≤ ${s.ductility === 'full' ? '1/3' : '1/2'}`, capacity: `${levels}${ties ? ` · Ø${ties.dia} c/${fmt(ties.spacing * 100, 1)}` : ''}` })
      : check('rcSheets.inpres.v.wallCouplers', true, { clause: s.ductility === 'full' ? '3.7.3' : clause, demand: s.ductility === 'full' ? `≤ 1/2 · ≥ ${fmt(0.6)} m` : '—', capacity: levels });
    return { ...r, laps: { rises, coupled: !lapped, ties: lapped ? ties : null }, verifications: [...r.verifications, line] };
  });
}
