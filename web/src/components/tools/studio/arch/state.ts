import { CODES, type CodeId } from '../kit/catalog';
import { number, oneOf, type Schema } from '../kit/query';

export const CURVES = ['parabola', 'circle', 'catenary'] as const;
export type CurveId = typeof CURVES[number];
export const ENDS = ['hinged', 'three', 'fixed', 'tied'] as const;
export type EndsId = typeof ENDS[number];
export type Build = 'steel' | 'masonry';

export type ArchState = {
  span: number; rise: number; curve: CurveId; ends: EndsId;
  /** Load per metre of span, kN/m: everywhere, and besides on the left half. */
  load: number; half: number;
  point: number; at: number;
  build: Build; code: CodeId; section: string;
  /** Masonry thickness, m, for a strip one metre wide. */
  thickness: number;
};

export const LIMITS = {
  span: [2, 80, 0.5], rise: [0.05, 0.5, 0.01], load: [0, 60, 0.5], half: [0, 60, 0.5], point: [0, 500, 1], thickness: [0.1, 1.5, 0.05],
} as const satisfies Record<string, readonly [number, number, number]>;

export function defaultState(code: CodeId): ArchState {
  return { span: 20, rise: 5, curve: 'parabola', ends: 'hinged', load: 10, half: 0, point: 0, at: 0.5, build: 'steel', code, section: '', thickness: 0.5 };
}

export const SCHEMA: Schema<ArchState> = {
  span: number(LIMITS.span[0], LIMITS.span[1]), rise: number(0.1, 40), curve: oneOf(CURVES), ends: oneOf(ENDS),
  load: number(LIMITS.load[0], LIMITS.load[1]), half: number(LIMITS.half[0], LIMITS.half[1]), point: number(LIMITS.point[0], LIMITS.point[1]), at: number(0, 1),
  build: oneOf(['steel', 'masonry'] as const), code: oneOf(CODES),
  section: { read: raw => (/^[\w .,/-]{0,40}$/.test(raw) ? raw : undefined), write: v => v },
  thickness: number(LIMITS.thickness[0], LIMITS.thickness[1]),
};

/** The rise between a twentieth and half of the span: past a semicircle a circular arch would lean outward. */
export const settle = (s: ArchState): ArchState => ({ ...s, rise: Math.min(LIMITS.rise[1] * s.span, Math.max(LIMITS.rise[0] * s.span, s.rise)) });
