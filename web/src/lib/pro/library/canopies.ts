import { FrameBuilder } from './frame-builder';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { attachedCanopyGCp, freeRoofCnByDistance, G_RIGID, velocityPressure } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];
const HERE = [translation([0, 0, 0])];
const SITE = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', rigid: true, roofSlopeDeg: 0 } as const;
const range = (to: number, step: number) => Array.from({ length: Math.round(to / step) + 1 }, (_, k) => +(k * step).toFixed(6));

interface FreeCanopy {
  width: number;
  depth: number;
  z: number;
  columns: Array<[number, number]>;
  /** The beams that span between or out from the columns run along this axis, on these lines. */
  primary: { along: 'x' | 'y'; lines: number[]; stations: number[] };
  /** The beams across them, every `spacing`, carrying the roof. */
  secondary: { spacing: number; stations: number[] };
  dead: number;
  profiles: { column: string; beam: string; purlin: string };
}

/**
 * A flat open canopy of steel beams on fixed columns: primaries over the columns, secondaries across
 * them carrying the roof. Roof dead load, the CIRSOC 101-2025 light-roof live load and the CIRSOC
 * 102-2025 net pressures of an open free roof by distance from the windward edge (Figura 2.4-7),
 * cases A and B in both directions.
 */
export function freeCanopy(c: FreeCanopy) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const at = (u: number, v: number, z = c.z): P => (c.primary.along === 'x' ? [u, v, z] : [v, u, z]);
    const across = c.primary.along === 'x' ? c.depth : c.width;
    for (const v of c.primary.lines) b.run(c.primary.stations.map((u) => at(u, v)), 'beam');
    for (const [x, y] of c.columns) { b.support([x, y, 0], 'fixed'); b.member([x, y, 0], [x, y, c.z], 'column'); }
    const lines = range(c.primary.along === 'x' ? c.width : c.depth, c.secondary.spacing);
    const span = Math.max(...c.primary.lines.slice(1).map((v, k) => v - c.primary.lines[k]!), 0) || across;
    const lr = roofLiveLoad({ weight: 'light', atM2: c.secondary.spacing * span, slopePercent: 0 }).lr;
    const qh = velocityPressure(c.z, { ...SITE, enclosure: 'open', meanRoofHeight: c.z, L: c.width, B: c.depth }) / 1000;
    const winds = (['x', 'y'] as const).flatMap((axis) => (['A', 'B'] as const).map((k) => ({ axis, k, id: b.loadCase('W', `${o.names.wind ?? 'W'} ${axis.toUpperCase()} ${k}`) })));
    for (const [i, u] of lines.entries()) {
      const trib = ((lines[i + 1] ?? u) - (lines[i - 1] ?? u)) / 2;
      const pts = c.secondary.stations.map((v) => at(u, v));
      pts.slice(1).forEach((p, k) => {
        const m = b.member(pts[k]!, p, 'purlin');
        b.line(m, D, { z: -c.dead * trib });
        b.line(m, Lr, { z: -lr * trib });
        const mid = [(p[0] + pts[k]![0]) / 2, (p[1] + pts[k]![1]) / 2];
        for (const w of winds) b.line(m, w.id, { z: qh * G_RIGID * -freeRoofCnByDistance(w.axis === 'x' ? mid[0]! : mid[1]!, c.z, w.k, false).cn * trib });
      });
    }
    return [{ fragment: b.fragment({ column: c.profiles.column, beam: c.profiles.beam, purlin: c.profiles.purlin }), at: HERE }];
  };
}

/**
 * A canopy hung from a building wall: cantilever beams pinned to the wall and held at the tip by
 * tubes running back up to the wall, under a glazed roof. Wind as CIRSOC 102-2025 gives it for a
 * canopy attached to a wall (Tabla C 5.9-2, for its structure), pushing down and lifting.
 */
export function hungCanopy(o: RecipeOptions): RecipeModel {
  const b = new FrameBuilder();
  const D = b.loadCase('D', o.names.dead);
  const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
  const Wd = b.loadCase('W', `${o.names.wind ?? 'W'} ↓`), Wu = b.loadCase('W', `${o.names.wind ?? 'W'} ↑`);
  const length = 12, out = 4, z = 4, tie = 6.5, eave = 10, step = 3, dead = 0.5;
  const xs = range(length, step);
  const qh = velocityPressure(eave, { ...SITE, enclosure: 'enclosed', meanRoofHeight: eave, L: 20, B: 20 }) / 1000;
  const gcp = attachedCanopyGCp(z / eave, step * out, eave)!;
  const lr = roofLiveLoad({ weight: 'light', atM2: step * out, slopePercent: 0 }).lr;
  for (const x of xs) {
    const trib = x === 0 || x === length ? step / 2 : step;
    for (const m of b.run([[x, 0, z], [x, out / 2, z], [x, out, z]], 'beam')) {
      b.line(m, D, { z: -dead * trib });
      b.line(m, Lr, { z: -lr * trib });
      b.line(m, Wd, { z: -qh * gcp.down * trib });
      b.line(m, Wu, { z: -qh * gcp.up * trib });
    }
    b.member([x, out, z], [x, 0, tie], 'bracing', true);
    b.support([x, 0, z], 'pinned');
    b.support([x, 0, tie], 'pinned');
  }
  for (const y of [out / 2, out]) b.run(xs.map((x): P => [x, y, z]), 'purlin');
  return [{ fragment: b.fragment({ beam: 'IPE 200', purlin: 'IPE 160', bracing: 'CHS 76.2x3.2' }), at: HERE }];
}

export const CANOPY_RECIPES: Record<string, (o: RecipeOptions) => RecipeModel | null> = {
  'pro-canopy-fuel': freeCanopy({
    width: 24, depth: 16, z: 5.5, columns: [[6, 4], [18, 4], [6, 12], [18, 12]], dead: 0.35,
    primary: { along: 'x', lines: [4, 12], stations: range(24, 3) }, secondary: { spacing: 3, stations: [0, 4, 8, 12, 16] },
    profiles: { column: 'CHS 406.4x12.7', beam: 'IPE 450', purlin: 'IPE 270' },
  }),
  'pro-canopy-toll': freeCanopy({
    width: 27, depth: 12, z: 6, columns: range(27, 4.5).map((x): [number, number] => [x, 6]), dead: 0.35,
    primary: { along: 'y', lines: range(27, 4.5), stations: range(12, 2) }, secondary: { spacing: 2, stations: range(27, 4.5) },
    profiles: { column: 'CHS 355.6x11.1', beam: 'IPE 400', purlin: 'IPE 220' },
  }),
  'pro-canopy-hung': hungCanopy,
};
