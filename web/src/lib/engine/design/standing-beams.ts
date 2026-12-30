import type { LocalAxes3D } from '../local-axes-3d';
import type { ComboStationResult, ElementDesignDemands, ElementStationResult, GoverningDemand, StationForces } from '../station-design-forces';

/**
 * How a beam's local axes are turned to those it stands in: first by quarter turns, so that z is the side of its
 * section that points up, then by the signs that make My and Mz positive where they pull its underside.
 */
export interface Standing { quarters: 0 | 1 | 2 | 3; my: 1 | -1; mz: 1 | -1 }

type Axes = Pick<LocalAxes3D, 'ey' | 'ez'>;
const COS = [1, 0, -1, 0] as const, SIN = [0, 1, 0, -1] as const;

/** `quarters` false keeps the member's own axes and only settles the signs. */
export function standingOf(ax: Axes, quarters = true): Standing {
  const up = (k: number) => SIN[k]! * ax.ey[2] + COS[k]! * ax.ez[2];
  const k = quarters ? ([1, 2, 3] as const).reduce<Standing['quarters']>((best, q) => (up(q) > up(best) + 1e-6 ? q : best), 0) : 0;
  const side = (v: number) => (Math.abs(v) < 1e-6 ? 0 : v > 0 ? 1 : -1);
  const my = side(up(k)), mz = side(SIN[k] * ax.ez[2] - COS[k] * ax.ey[2]);
  return { quarters: k, my: my || mz || 1, mz: mz || my || 1 };
}

const stands = (s: Standing) => s.quarters === 0 && s.my === 1 && s.mz === 1;

/** Whether the section's width is its depth as the beam stands. */
export const liesOnItsSide = (s: Standing) => s.quarters % 2 === 1;

function standForces(f: StationForces, s: Standing): StationForces {
  const c = COS[s.quarters], n = SIN[s.quarters];
  return { ...f,
    my: s.my * (c * f.my - n * f.mz) + 0, vz: s.my * (n * f.vy + c * f.vz) + 0,
    mz: s.mz * (n * f.my + c * f.mz) + 0, vy: s.mz * (c * f.vy - n * f.vz) + 0 };
}

type Category = GoverningDemand['category'];

function standCategory(category: Category, s: Standing): { category: Category; sign: number } {
  const c = COS[s.quarters], n = SIN[s.quarters], odd = liesOnItsSide(s);
  const moment = (axis: 'My' | 'Mz', sign: number) => ({ category: `${axis}${(category.endsWith('+') ? 1 : -1) * sign > 0 ? '+' : '-'}` as Category, sign });
  switch (category) {
    case 'My+': case 'My-': return odd ? moment('Mz', n * s.mz) : moment('My', c * s.my);
    case 'Mz+': case 'Mz-': return odd ? moment('My', -n * s.my) : moment('Mz', c * s.mz);
    case 'Vz': return odd ? { category: 'Vy', sign: -n * s.mz } : { category, sign: c * s.my };
    case 'Vy': return odd ? { category: 'Vz', sign: n * s.my } : { category, sign: c * s.mz };
    case 'N_compression': case 'N_tension': case 'Torsion': return { category, sign: 1 };
  }
}

/** A beam's stations in the axes it stands in. */
export function standStations(st: ElementStationResult, s: Standing): ElementStationResult {
  if (stands(s)) return st;
  return { ...st, comboResults: st.comboResults.map(({ diagramForces: _own, ...c }): ComboStationResult => ({ ...c, stations: c.stations.map((f) => standForces(f, s)) })) };
}

/** A beam's governing demands in the axes it stands in; `concurrent` is the caller's to rebuild from the stations. */
export function standDemands(d: ElementDesignDemands, s: Standing): ElementDesignDemands {
  if (stands(s)) return d;
  return { ...d, demands: d.demands.map((g) => {
    const { category, sign } = standCategory(g.category, s);
    return { ...g, category, value: sign * g.value + 0, forces: standForces(g.forces, s) };
  }) };
}
