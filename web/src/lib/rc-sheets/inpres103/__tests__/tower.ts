import type { Settings103 } from '../../../codes/inpres103/basis';
import type { BeamDemand } from '../../beam-row';
import type { ColumnDemand } from '../../column-row';
import type { FrameModel103, Span103 } from '../frame-actions';
import type { AxisQuake } from '../types';

export const LEVELS = [4.5, 7.7, 10.8, 13.9, 17, 20.1, 23.2, 26.3, 29.4, 32.5];

/** What each storey of INTI's column C3 takes from the earthquake, and what the beams of its head give it. */
export interface Storey { side: number; me: number; ve: number; gravity: { min: number; max: number }; beam: { b: number; h: number }; y: Hinged; x: Hinged }
/** The shear of a span's two hinges, kN, what its near end reaches at the column's axis when it sags and when it hogs, and ME there, kN·m. */
export interface Hinged { v: number; sag: number; hog: number; me: number }

const HALF = 0.375, SPAN = 4.5;

/** A corner column of ten storeys with a span each way: along the plan's x and along its y. */
export function corner(storeys: readonly Storey[], settings: Settings103, o: { flip?: boolean; turn?: number } = {}): FrameModel103 {
  const t = o.turn ?? 0, spin = ([x, y]: [number, number]): [number, number] => [x * Math.cos(t) - y * Math.sin(t), x * Math.sin(t) + y * Math.cos(t)];
  const columns = storeys.map((s, i) => {
    const length = LEVELS[i]! - (LEVELS[i - 1] ?? 0);
    const quake = (own: 0 | 1): AxisQuake => ({ top: [0, 0].map((_, c) => (c === own ? s.me : 0)), bottom: [0, 0].map((_, c) => (c === own ? -s.me : 0)), v: [0, 0].map((_, c) => (c === own ? s.ve : 0)), gravity: { top: 0, bottom: 0, v: 0 } });
    return {
      key: `C${i + 1}`, name: `C${i + 1}`, b: s.side, h: s.side, length, lu: length - s.beam.h, psiTop: 1, psiBot: 1, cases: [], nodes: { bottom: i, top: i + 1 }, joints: { bottom: i ? s.beam.h : 0, top: s.beam.h },
      inpres: { x: quake(0), y: quake(1), push: [spin([s.ve, 0]), spin([0, s.ve])], gravity: s.gravity, combos: [] },
      plan: { x: 0, y: 0, z: LEVELS[i - 1] ?? 0, ez: spin([o.flip ? -1 : 1, 0]), ey: spin([0, 1]) },
    } as unknown as ColumnDemand;
  });
  const spans = storeys.flatMap((s, i) => (['x', 'y'] as const).map((k, c): Span103 => {
    const h = s[k], near = { pos: h.sag - h.v * HALF, neg: h.hog - h.v * HALF }, ln = SPAN - 2 * HALF, at = c === 0 ? [h.me, 0] : [0, h.me];
    const demand = {
      key: `${k}${i + 1}`, length: SPAN, b: s.beam.b, h: s.beam.h, supportHalf: { start: HALF, end: HALF }, line: { startNode: i + 1, endNode: 100 * (c + 1) + i },
      inpres: { gravity: { max: 0, min: 0 }, quake: { start: at, end: at.map((m) => -m), v: at.map(() => h.v) } },
    } as unknown as BeamDemand;
    return { demand, mo: { start: near, end: { neg: h.v * ln - near.pos, pos: h.v * ln - near.neg } }, way: spin(k === 'x' ? [1, 0] : [0, 1]) };
  }));
  return { settings, spans, columns, fc: () => 25, fy: 420 };
}

const Y = [[366.7, 720.9, 467.8, 0.8, 0.4], [225.1, 480, 311.7, 0.7, 0.35], [106.5, 314.4, 54.3, 0.6, 0.3]] as const;
const X = [126, 85, 28.8] as const;

/** C3 of INTI's worked example: beams of one kind on the first four floors, of another up to the seventh, of a third up to the roof. */
export const INTI: Storey[] = LEVELS.map((_, i) => {
  const kind = i < 4 ? 0 : i < 7 ? 1 : 2, [v, sag, me, h, b] = Y[kind], x = X[kind];
  const at = i === 0 ? { me: 304.5, ve: 186.8, g: 2244.1 } : i === 4 ? { me: 214.2, ve: 150, g: 1221.4 } : i === 9 ? { me: 54.3, ve: 24.8, g: 150.9 } : { me: 200, ve: 125, g: 2244.1 - 230 * i };
  return { side: i < 4 ? 0.75 : i < 7 ? 0.7 : 0.55, me: at.me, ve: at.ve, gravity: { min: at.g, max: at.g }, beam: { b, h }, y: { v, sag, hog: 1.2 * sag, me }, x: { v: x, sag: x * 2, hog: x * 2.4, me: x * 1.3 } };
});
