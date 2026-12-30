import { barRows, beamFaceWithBars, faceBars, groupsArea, oneBarMore } from '../bars';
import { SECTION_NAMES, type BeamContext, type BeamDemand } from '../beam-row';
import type { BarGroup, BeamAdopted } from '../types';
import { barsAt, sectionOf } from './beam-flexure';

/** Table 15 (26.3.3(a)) without redistribution: 300, 180 and 150 mm at fy 250, 415 and 500 MPa, m. Past 500 MPa, which the table stops at, the same product fy·s. */
export function maxClearSpacing(fy: number): number {
  const rows = [[250, 300], [415, 180], [500, 150]] as const;
  if (fy <= rows[0][0]) return 0.3;
  for (let i = 1; i < rows.length; i++) {
    const [f0, s0] = rows[i - 1]!, [f1, s1] = rows[i]!;
    if (fy <= f1) return (s0 + (s1 - s0) * (fy - f0) / (f1 - f0)) / 1000;
  }
  return 75 / fy;
}

/** The widest clear distance between the bars of a face's outer row, m; the whole width between links where one bar stands alone. */
export function clearSpacing(groups: readonly BarGroup[], b: number, cover: number, sd: number): number {
  const outer = barRows(faceBars(groups, b, cover, sd))[0] ?? [];
  if (outer.length < 2) return b - 2 * (cover + sd / 1000);
  return Math.max(...outer.slice(1).map((p, i) => p.x - outer[i]!.x - (p.dia + outer[i]!.dia) / 2000));
}

export interface FaceSpacing { s: number; x: number }

/** The widest clear distance of a face wherever it is in tension, where bars are cut off included; null where it never is. */
export function faceSpacing(d: BeamDemand, c: BeamContext, a: BeamAdopted, face: 'top' | 'bottom'): FaceSpacing | null {
  const sign = face === 'bottom' ? 'pos' : 'neg';
  const env = d.env ?? [];
  const tense = (x: number) => {
    const j = env.findIndex((e) => e.x >= x - 1e-9);
    return j >= 0 && Math.max(env[j]![sign], env[Math.max(0, j - 1)]![sign]) > 1e-6;
  };
  const places = [
    ...SECTION_NAMES.map((n) => ({ x: sectionOf(d, n).x, groups: barsAt(a, n)[face], on: sectionOf(d, n)[sign].value > 1e-6 })),
    ...(a.stations ?? []).map((s) => ({ x: s.x, groups: (s.placed ?? s)[face], on: tense(s.x) })),
  ].filter((p) => p.on);
  return places.map((p) => ({ x: p.x, s: clearSpacing(p.groups, d.b, c.cover, a.stirrups.dia) }))
    .reduce<FaceSpacing | null>((w, p) => (!w || p.s > w.s + 1e-9 ? p : w), null);
}

/** The same steel in more bars, the thickest whose clear distance holds. */
export function closerFace(groups: BarGroup[], d: BeamDemand, c: BeamContext, sd: number, fy: number): BarGroup[] {
  const most = maxClearSpacing(fy), dias = c.diameters.filter((x) => x >= 10);
  for (let n = groups.reduce((s, g) => s + g.count, 0); n <= 40; n++) {
    const next = beamFaceWithBars(groupsArea(groups), Math.max(2, n), d.b, c.cover, sd, dias);
    if (!next) break;
    if (clearSpacing(next, d.b, c.cover, sd) <= most + 1e-9) return next;
  }
  return oneBarMore(groups);
}
