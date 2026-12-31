import { barArea } from '../bars';
import type { WallAdopted } from '../types';

export const pitchOf = (edge: NonNullable<WallAdopted['boundary']>): number => edge.pitch ?? Math.max(0.05, (2 * edge.diameter) / 1000);

/** The steel of a wall's edge over the concrete it stands in, where its bars are densest. */
export function edgeDensity103(a: WallAdopted, thickness: number): number {
  const edge = a.boundary && a.boundary.count > 0 ? a.boundary : null, bar = edge?.diameter ?? a.vertical.diameter, apart = edge && edge.count > a.curtains ? pitchOf(edge) : a.vertical.spacing;
  return (a.curtains * barArea(bar) * 1e-4) / (thickness * apart);
}
