import { faceLayout, groupsArea } from './bars';
import type { BarGroup } from './types';

/**
 * What the face bending relieves asks of its bars where tension pulls through the whole section, as
 * a share of what they give: the lever rule about the other face's bars. `n`, kN, compression
 * positive; `m`, kN·m, its size; `stress`, MPa, the design stress of the steel.
 */
export function relievedFaceRatio(n: number, m: number, sec: { b: number; h: number; cover: number; stirrupDia: number }, pulled: readonly BarGroup[], relieved: readonly BarGroup[], stress: number): number {
  if (n >= 0) return 0;
  const from = (g: readonly BarGroup[]) => faceLayout(g, sec.b, sec.cover, sec.stirrupDia).centroidFromFace;
  const a = from(pulled), force = -n * (sec.h / 2 - a) - m;
  if (force <= 1e-9) return 0;
  const held = groupsArea(relieved) * stress / 10 * (sec.h - a - from(relieved));
  return held > 0 ? force / held : Infinity;
}
