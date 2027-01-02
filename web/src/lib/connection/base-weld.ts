import type { JointSection } from './typology/types';

/** A straight run of weld, from `a` to `b`: across the depth first, then across the width, mm. */
interface Run { a: [number, number]; b: [number, number] }

export interface BaseWeld { length: number; points: Array<[number, number]>; Ixx: number; Iyy: number; Ixy: number }

const run = (x0: number, y0: number, x1: number, y1: number): Run => ({ a: [x0, y0], b: [x1, y1] });
const loop = (points: Array<[number, number]>): Run[] => points.map((a, i) => ({ a, b: points[(i + 1) % points.length]! }));

/** The outline of a section as its weld goes round it; a tube is reached from outside only. */
function outline(s: JointSection): Run[] {
  const h = s.d / 2, b = s.bf / 2, { tf, tw } = s;
  switch (s.shape) {
    case 'I': case 'H': return [-1, 1].flatMap((k) => [run(k * h, -b, k * h, b), run(k * (h - tf), -b, k * (h - tf), -tw / 2), run(k * (h - tf), tw / 2, k * (h - tf), b), run(tf - h, (k * tw) / 2, h - tf, (k * tw) / 2)]);
    case 'U': return loop([[-h, -b], [-h, b], [tf - h, b], [tf - h, tw - b], [h - tf, tw - b], [h - tf, b], [h, b], [h, -b]]);
    case 'L': return loop([[-h, -b], [-h, b], [tf - h, b], [tf - h, tw - b], [h, tw - b], [h, -b]]);
    case 'CHS': return loop(Array.from({ length: 72 }, (_, i): [number, number] => [h * Math.cos((i * Math.PI) / 36), h * Math.sin((i * Math.PI) / 36)]));
    default: return loop([[-h, -b], [-h, b], [h, b], [h, -b]]);
  }
}

/** The weld round the foot of a column as lines, about its centre. */
export function baseWeld(s: JointSection): BaseWeld {
  const runs = outline(s).map((r) => ({ ...r, l: Math.hypot(r.b[0] - r.a[0], r.b[1] - r.a[1]) }));
  const length = runs.reduce((t, r) => t + r.l, 0);
  const centre = [0, 1].map((k) => runs.reduce((t, r) => t + (r.l * (r.a[k]! + r.b[k]!)) / 2, 0) / length);
  const from = (p: [number, number]): [number, number] => [p[0] - centre[0]!, p[1] - centre[1]!];
  const second = (i: 0 | 1, j: 0 | 1) => runs.reduce((t, r) => {
    const a = from(r.a), b = from(r.b);
    return t + (r.l * (2 * a[i] * a[j] + 2 * b[i] * b[j] + a[i] * b[j] + b[i] * a[j])) / 6;
  }, 0);
  return { length, points: runs.map((r) => from(r.a)), Ixx: second(0, 0), Iyy: second(1, 1), Ixy: second(0, 1) };
}

/**
 * The force per millimetre at the point of the weld that takes most, kN/mm: the shear and the turn
 * about the vertical in line with each other, and the pull with the moments about both axes, kN and
 * kN·m, taken with the signs that add up. The compression reaches the plate by contact.
 */
export function baseWeldForce(w: BaseWeld, f: { N: number; V: number; M: number; Mw: number; T: number }): number {
  const det = w.Ixx * w.Iyy - w.Ixy ** 2, axial = Math.max(0, f.N) / w.length;
  return Math.max(...w.points.map(([x, y]) => {
    const bend = 1000 * (Math.abs((f.M * (x * w.Iyy - y * w.Ixy)) / det) + Math.abs((f.Mw * (y * w.Ixx - x * w.Ixy)) / det));
    return Math.hypot(f.V / w.length + (1000 * f.T * Math.hypot(x, y)) / (w.Ixx + w.Iyy), axial + bend);
  }));
}
