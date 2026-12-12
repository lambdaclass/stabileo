import { SPACING_GRID } from './objective';

export const minimumColumnTieSpacing = 0.05;

export function columnEndZoneGeometry(b: number, h: number, clear: number, spacing: number, floor: number, cap = Infinity) {
  const requiredMm = Math.max(1000 * b, 1000 * h, 1000 * clear / 6, 450);
  const gridStepsPerMetre = 1 / SPACING_GRID;
  const gridSpacing = Math.floor(spacing / 2 * gridStepsPerMetre) / gridStepsPerMetre;
  return { endLength: Math.ceil(requiredMm) / 1000, endSpacing: Math.min(cap, Math.max(floor, gridSpacing)) };
}
