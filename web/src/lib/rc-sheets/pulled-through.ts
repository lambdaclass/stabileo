import { faceLayout, groupsArea } from './bars';
import type { BarGroup } from './types';

interface Web { b: number; h: number; cover: number; stirrupDia: number }
type Face = readonly BarGroup[];

const centroid = (g: Face, sec: Web) => faceLayout(g, sec.b, sec.cover, sec.stirrupDia).centroidFromFace;

/**
 * What the face bending relieves asks of its bars where tension pulls through the whole section, as
 * a share of what they give: the lever rule about the other face's bars. `n`, kN, compression
 * positive; `m`, kN·m, its size; `stress`, MPa, the design stress of the steel.
 */
export function relievedFaceRatio(n: number, m: number, sec: Web, pulled: Face, relieved: Face, stress: number, from = (g: Face) => centroid(g, sec)): number {
  if (!(-n * sec.h / 2 > m)) return 0;
  const a = from(pulled), force = -n * (sec.h / 2 - a) - m;
  if (force <= 1e-9) return 0;
  const held = groupsArea(relieved) * stress / 10 * (sec.h - a - from(relieved));
  return held > 0 ? force / held : Infinity;
}

/** `relievedFaceRatio` of each face, the worst of several sections; without moment both faces are read. */
export function relievedFaces(sections: ReadonlyArray<{ m: number; n: number; bars: { top: Face; bottom: Face } }>, sec: Web, stress: number): { bottom: number; top: number } {
  const known = new Map<Face, number>(), worst = { bottom: 0, top: 0 };
  const from = (g: Face) => {
    if (!known.has(g)) known.set(g, centroid(g, sec));
    return known.get(g)!;
  };
  for (const { m, n, bars } of sections) {
    if (!(n < 0)) continue;
    if (m > -1e-9) worst.top = Math.max(worst.top, relievedFaceRatio(n, Math.abs(m), sec, bars.bottom, bars.top, stress, from));
    if (m < 1e-9) worst.bottom = Math.max(worst.bottom, relievedFaceRatio(n, Math.abs(m), sec, bars.top, bars.bottom, stress, from));
  }
  return worst;
}
