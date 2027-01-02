import { memberLocalCurve, type ElementEI, type EndMotion } from '../engine/member-deflection';
import { computeLocalAxes3D } from '../engine/local-axes-3d';
import { takesNoBending } from '../engine/member-loads';
import type { ElementForces3D } from '../engine/types-3d';
import type { Element } from '../store/model.svelte';

type Pt = { x: number; y: number; z: number };
type Triple = readonly number[];

export const STATION_INTERVALS = 16;
const XI = Array.from({ length: STATION_INTERVALS + 1 }, (_, i) => i / STATION_INTERVALS);

/** A member's displacement along its axis, in global components at scale 1. */
export interface MemberStations {
  L: number;
  ex: Triple; ey: Triple; ez: Triple;
  xi: readonly number[];
  /** x, y, z of each station's displacement. */
  u: Float32Array;
  /** Rotation about the member's axis at each station, rad. */
  twist: Float32Array;
  /** Whether it stays straight between its displaced ends. */
  straight: boolean;
}

export interface MemberMotion {
  nodeI: Pt; nodeJ: Pt;
  dispI: EndMotion; dispJ: EndMotion;
  /** Its forces, for the shape its span loads give it; without them the shape is that of its end motions. */
  forces?: ElementForces3D;
  ei?: ElementEI;
  /** Straight lines between displaced nodes. */
  quick?: boolean;
  /** β plus the section's own rotation, degrees. */
  roll: number;
}

const dot = (a: Triple, x: number, y: number, z: number) => a[0]! * x + a[1]! * y + a[2]! * z;

/** The end rotations of an unloaded member once its released ends turn freely. */
export function freeEndRotations(vI: number, rI: number, vJ: number, rJ: number, L: number, hingeI: boolean, hingeJ: boolean): [number, number] {
  const chord = (vJ - vI) / L;
  if (hingeI && hingeJ) return [chord, chord];
  if (hingeI) return [1.5 * chord - rJ / 2, rJ];
  if (hingeJ) return [rI, 1.5 * chord - rI / 2];
  return [rI, rJ];
}

export function hermite(xi: number, vI: number, rI: number, vJ: number, rJ: number, L: number): number {
  const x2 = xi * xi, x3 = x2 * xi;
  return (1 - 3 * x2 + 2 * x3) * vI + (xi - 2 * x2 + x3) * L * rI + (3 * x2 - 2 * x3) * vJ + (x3 - x2) * L * rJ;
}

export function memberStations(elem: Element, m: MemberMotion): MemberStations | null {
  const localY = elem.localYx !== undefined && elem.localYy !== undefined && elem.localYz !== undefined
    ? { x: elem.localYx, y: elem.localYy, z: elem.localYz } : undefined;
  let axes;
  try { axes = computeLocalAxes3D({ id: 0, ...m.nodeI }, { id: 1, ...m.nodeJ }, localY, m.roll, false); } catch { return null; }
  const { L, ex, ey, ez } = axes;
  const { dispI: a, dispJ: b } = m;
  const n = XI.length, u = new Float32Array(n * 3), twist = new Float32Array(n);
  const straight = !!m.quick || takesNoBending(elem);
  const put = (i: number, ux: number, v: number, w: number) => {
    for (let k = 0; k < 3; k++) u[i * 3 + k] = ex[k]! * ux + ey[k]! * v + ez[k]! * w;
  };

  if (straight) {
    for (let i = 0; i < n; i++) {
      const t = XI[i]!;
      u[i * 3] = a.ux + (b.ux - a.ux) * t;
      u[i * 3 + 1] = a.uy + (b.uy - a.uy) * t;
      u[i * 3 + 2] = a.uz + (b.uz - a.uz) * t;
    }
  } else if (m.forces && m.ei) {
    const c = memberLocalCurve(m.nodeI, m.nodeJ, a, b, m.forces, m.ei, localY, m.roll, false, XI);
    if (!c) return null;
    for (let i = 0; i < n; i++) put(i, c.u[i]!, c.v[i]!, c.w[i]!);
  } else {
    const uI = dot(ex, a.ux, a.uy, a.uz), uJ = dot(ex, b.ux, b.uy, b.uz);
    const vI = dot(ey, a.ux, a.uy, a.uz), vJ = dot(ey, b.ux, b.uy, b.uz);
    const wI = dot(ez, a.ux, a.uy, a.uz), wJ = dot(ez, b.ux, b.uy, b.uz);
    const [zI, zJ] = freeEndRotations(vI, dot(ez, a.rx, a.ry, a.rz), vJ, dot(ez, b.rx, b.ry, b.rz), L, a.seated || !!elem.releaseI?.mz, b.seated || !!elem.releaseJ?.mz);
    const [yI, yJ] = freeEndRotations(wI, -dot(ey, a.rx, a.ry, a.rz), wJ, -dot(ey, b.rx, b.ry, b.rz), L, a.seated || !!elem.releaseI?.my, b.seated || !!elem.releaseJ?.my);
    for (let i = 0; i < n; i++) put(i, uI + XI[i]! * (uJ - uI), hermite(XI[i]!, vI, zI, vJ, zJ, L), hermite(XI[i]!, wI, yI, wJ, yJ, L));
  }

  if (!takesNoBending(elem)) {
    const tI = dot(ex, a.rx, a.ry, a.rz), tJ = dot(ex, b.rx, b.ry, b.rz);
    const from = elem.releaseI?.t ? tJ : tI, to = elem.releaseJ?.t ? tI : tJ;
    for (let i = 0; i < n; i++) twist[i] = elem.releaseI?.t && elem.releaseJ?.t ? 0 : from + (to - from) * XI[i]!;
  }
  return { L, ex, ey, ez, xi: XI, u, twist, straight };
}

/** du/dx of the stations, global components. */
export function stationSlopes(s: MemberStations): Float32Array {
  const n = s.xi.length, h = s.L / (n - 1), out = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) {
    const at = (j: number) => s.u[j * 3 + k]!;
    out[i * 3 + k] = i === 0 ? (-3 * at(0) + 4 * at(1) - at(2)) / (2 * h)
      : i === n - 1 ? (3 * at(n - 1) - 4 * at(n - 2) + at(n - 3)) / (2 * h)
      : (at(i + 1) - at(i - 1)) / (2 * h);
  }
  return out;
}
