import { cross, dot, sub, unit, type Vec3 } from '../solids';
import { along } from './fab';
import type { SteelJoint, SteelModel } from './types';

/** From where a joint is seen best: its plate nearly flat on, or off the side of the bar an end plate closes. */
export function seenFrom(j: SteelJoint, m: SteelModel): Vec3 | undefined {
  const plate = j.parts[0], bar = m.bars.get(j.bars[0] ?? ''), up: Vec3 = [0, 0, 1];
  if (j.kind === 'base' || !plate || !bar) return undefined;
  const middle = along(bar.a, [bar.x, bar.length / 2]), out = unit(sub(middle, j.at));
  if (Math.abs(dot(plate.n, out)) > 0.8) { const side = Math.abs(out[2]) > 0.9 ? [1, 0, 0] as Vec3 : unit(cross(out, up)); return unit(along([0, 0, 0], [out, 0.55], [side, 0.9], [up, 0.35])); }
  const n = plate.n, way = dot(sub(plate.o, j.at), n) < 0 ? -1 : 1;
  return unit(along([0, 0, 0], [n, way * 0.9], [out, 0.3], [up, Math.abs(n[2]) > 0.8 ? 0 : 0.35]));
}
