import { N431 } from './refs';

/** Table 1: where each latitude band starts, degrees south; the last ends at 55°. */
export const LATITUDES = [17, 26, 29, 32, 34, 36, 38, 42, 48, 55] as const;
/** Table 1: the top of each altitude row, m. */
export const ALTITUDES = [300, 600, 800, 1000, 1250, 1500, 1750, 2000, 2500, 3000, 3500, 4000, Infinity] as const;
const x = null;
/** Table 1, pg in kN/m²; null where it prints no information. */
export const PG: ReadonlyArray<ReadonlyArray<number | null>> = [
  [0, 0, 0, 0.25, 0.25, 0.25, 0.25, 0.25, 0.5],
  [0, 0, 0, 0.25, 0.25, 0.25, 0.25, 0.25, 1.25],
  [0, 0.25, 0.25, 0.5, 0.75, 0.75, 0.75, 0.5, 1.25],
  [0, 0.25, 0.25, 0.75, 1, 1, 1, 1, 1.25],
  [0, 0.25, 0.25, 1, 1.5, 1.5, 1.5, 1.5, x],
  [0, 0.25, 0.25, 2, 3, 3, 3, 2, x],
  [0, 0.25, 0.25, 3, 7, 14.5, 4.5, 3, x],
  [0, 0.5, 0.5, 4, 8.6, 16.2, 6, x, x],
  [x, 1, 2, 5.9, 11, 18.75, x, x, x],
  [x, 2, 2.6, 8.8, x, 22.7, x, x, x],
  [x, 3, 3.6, 13, x, x, x, x, x],
  [x, x, 4.8, 19.5, x, x, x, x, x],
  [x, x, 6.25, x, x, x, x, x, x],
];
export const COAST = { from: 32, to: 42, belowM: 300 } as const;

export const REF_PG = N431('Tabla 1', 'cargas de nieve sobre el suelo');
export const REF_SITE = N431('4', 'estudio de sitio, 2 % de probabilidad anual');

export type GroundSnow = { pg: number } | { missing: 'outside' | 'noInformation' };

/** pg by latitude and altitude. A site on the line between two bands takes the larger of the values the table gives it. */
export function groundSnow(latitudeS: number, altitudeM: number, coast = false): GroundSnow {
  if (!(latitudeS >= LATITUDES[0] && latitudeS <= LATITUDES[LATITUDES.length - 1]!)) return { missing: 'outside' };
  if (coast && altitudeM < COAST.belowM && latitudeS >= COAST.from && latitudeS <= COAST.to) return { pg: 0 };
  const rows = ALTITUDES.map((top, k) => ({ from: k === 0 ? -Infinity : ALTITUDES[k - 1]!, top, k })).filter((r) => altitudeM >= r.from && altitudeM <= r.top);
  const columns = LATITUDES.slice(1).map((south, k) => ({ north: LATITUDES[k]!, south, k })).filter((c) => latitudeS >= c.north && latitudeS <= c.south);
  const values = rows.flatMap((r) => columns.map((c) => PG[r.k]![c.k]!));
  const known = values.filter((v): v is number => v !== null);
  return known.length ? { pg: Math.max(...known) } : { missing: 'noInformation' };
}
