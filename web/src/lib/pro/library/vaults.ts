import { FrameBuilder } from './frame-builder';
import { squareGeometry } from './space-grids';
import { translation } from '../../model/edit/affine';
import { roofLiveLoad } from '../../codes/cirsoc101/roof-live';
import { archedRoofCp, computeWindPressures } from '../../codes/cirsoc102/wind';
import type { RecipeModel, RecipeOptions } from './recipes';

type P = [number, number, number];

export interface BarrelVault {
  span: number;
  rise: number;
  length: number;
  springing: number;
  /** Divisions along the arc and along the length. */
  nx: number;
  ny: number;
  /** Two layers `depth` apart, or one layer of rigid arches with a tie across each. */
  layers: 1 | 2;
  depth: number;
  profiles: Record<string, string>;
}

/**
 * A barrel vault over a closed building, springing from its walls: a square-on-square grid bent to
 * the arc, or one layer of rigid arches and purlins braced by a diagonal in each cell with a tie
 * across every arch. Roof dead load and the CIRSOC 101-2025 light-roof live load; wind across the
 * vault with the arched-roof coefficients of CIRSOC 102-2025 Figura 2.4-3, normal to the surface,
 * with both internal pressures.
 */
export function barrelVault(v: BarrelVault) {
  return (o: RecipeOptions): RecipeModel => {
    const b = new FrameBuilder();
    const D = b.loadCase('D', o.names.dead);
    const Lr = b.loadCase('Lr', o.names.roofLive ?? 'Lr');
    const R = (v.span * v.span / 4 + v.rise * v.rise) / (2 * v.rise), half = Math.asin(v.span / (2 * R));
    const zc = v.springing + v.rise - R, dy = v.length / v.ny;
    const angle = (u: number) => -half + (2 * half * u) / v.nx;
    const place = (u: number, w: number, layer: number): P => { const t = angle(u), r = R - layer * v.depth; return [v.span / 2 + r * Math.sin(t), w * dy, zc + r * Math.cos(t)]; };
    const tops: Array<{ u: number; w: number }> = [];
    if (v.layers === 2) {
      const geo = squareGeometry({ pattern: 'square', nx: v.nx, ny: v.ny, module: 1, depth: 1, height: 0, columns: [], enclosed: true, profiles: { top: '', bottom: '', diagonal: '', column: '' } });
      const map = (p: P): P => place(p[0], p[1], -p[2]);
      for (const [p, q, role] of geo.members) b.member(map(p), map(q), role, true);
    } else {
      for (let w = 0; w <= v.ny; w++) b.run(Array.from({ length: v.nx + 1 }, (_, u) => place(u, w, 0)), 'chord');
      for (let u = 0; u <= v.nx; u++) b.run(Array.from({ length: v.ny + 1 }, (_, w) => place(u, w, 0)), 'purlin');
      for (let u = 0; u < v.nx; u++) for (let w = 0; w < v.ny; w++) b.member(place(u + ((u + w) % 2), w, 0), place(u + 1 - ((u + w) % 2), w + 1, 0), 'bracing', true);
      for (let w = 0; w <= v.ny; w++) b.member(place(0, w, 0), place(v.nx, w, 0), 'post', true);
    }
    for (let w = 0; w <= v.ny; w++) {
      b.support(place(0, w, 0), 'pinned');
      b.support(place(v.nx, w, 0), v.layers === 1 ? 'rollerX' : 'pinned');
    }
    for (let u = 0; u <= v.nx; u++) for (let w = 0; w <= v.ny; w++) tops.push({ u, w });

    const ds = (2 * half * R) / v.nx;
    const lr = roofLiveLoad({ weight: 'light', atM2: ds * dy, slopePercent: (200 * v.rise) / v.span }).lr;
    const site = { basicSpeed: 45, exposure: 'C', siteAltitudeM: 0, kzt: 1, kztSurveyed: true, structureKind: 'building', enclosure: 'enclosed', meanRoofHeight: v.springing + v.rise / 2, rigid: true } as const;
    const res = computeWindPressures({ ...site, L: v.span, B: v.length, roofSlopeDeg: (Math.atan((2 * v.rise) / v.span) * 180) / Math.PI });
    const q = res.qhNm2 / 1000, gcpi = res.factors.gcpi.value * q;
    const winds = ([1, -1] as const).map((sign) => ({ sign, id: b.loadCase('W', `${o.names.wind ?? 'W'} x${sign < 0 ? ' (−GCpi)' : ''}`) }));
    for (const { u, w } of tops) {
      const p = place(u, w, 0), t = angle(u);
      const edge = (u === 0 || u === v.nx ? 0.5 : 1) * (w === 0 || w === v.ny ? 0.5 : 1);
      const area = ds * dy * edge, plan = area * Math.cos(t);
      b.nodal(p, D, { z: -0.3 * area });
      b.nodal(p, Lr, { z: -lr * plan });
      const cp = archedRoofCp(v.rise, v.span, p[0]);
      for (const { sign, id } of winds) {
        const pressure = q * res.factors.G.value * (sign < 0 && cp.positive !== null ? cp.positive : cp.negative) - sign * gcpi;
        b.nodal(p, id, { x: -pressure * area * Math.sin(t), z: -pressure * area * Math.cos(t) });
      }
    }
    return [{ fragment: b.fragment(v.profiles), at: [translation([0, 0, 0])] }];
  };
}
