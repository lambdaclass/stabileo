import { modelAxisOf } from './display';
import { AXIS_NAMES, type AxisName } from './frame';

/** A box of the model, m: an empty bound leaves its side open. */
export type BoxBounds = Record<'x0' | 'x1' | 'y0' | 'y1' | 'z0' | 'z1', number | null>;

/** The bound of the model's box that a side of the user's axis stands for: where the axis runs against the model's, its lower side is the upper one. */
function boundOf(axis: AxisName, side: 0 | 1): { key: keyof BoxBounds; sign: 1 | -1 } {
  const m = modelAxisOf(axis);
  return { key: `${AXIS_NAMES[m.index]!.toLowerCase()}${m.sign === 1 ? side : 1 - side}` as keyof BoxBounds, sign: m.sign };
}
const turned = (sign: 1 | -1, v: number | null): number | null => (v === null || sign === 1 || v === 0 ? v : -v);

export function boxBound(box: BoxBounds, axis: AxisName, side: 0 | 1): number | null {
  const { key, sign } = boundOf(axis, side);
  return turned(sign, box[key]);
}
export function withBoxBound(box: BoxBounds, axis: AxisName, side: 0 | 1, value: number | null): BoxBounds {
  const { key, sign } = boundOf(axis, side);
  return { ...box, [key]: turned(sign, value) };
}
