import { CODES, type CodeId } from '../kit/catalog';
import { number, oneOf, sectionName, type Schema } from '../kit/query';

export type Bases = 'pinned' | 'fixed';
export type PortalState = {
  span: number; /** Height of the columns. */ height: number; /** From the eaves to the ridge; 0 for a flat beam. */ rise: number; bases: Bases;
  /** kN per metre of span, and sideways at the left eave, kN. */
  dead: number; live: number; wind: number;
  code: CodeId; section: string;
};

/** The rise is limited as a share of the span. */
export const LIMITS = { span: [2, 30, 0.5], height: [2, 12, 0.1], rise: [0, 0.4, 0.01], load: [0, 100, 0.5], wind: [0, 300, 1] } as const;
export const defaultState = (code: CodeId): PortalState => ({ span: 10, height: 4, rise: 0, bases: 'pinned', dead: 4, live: 8, wind: 12, code, section: '' });
export const SCHEMA: Schema<PortalState> = {
  span: number(LIMITS.span[0], LIMITS.span[1]), height: number(LIMITS.height[0], LIMITS.height[1]), rise: number(0, LIMITS.rise[1] * LIMITS.span[1]),
  bases: oneOf(['pinned', 'fixed'] as const), dead: number(LIMITS.load[0], LIMITS.load[1]), live: number(LIMITS.load[0], LIMITS.load[1]), wind: number(LIMITS.wind[0], LIMITS.wind[1]),
  code: oneOf(CODES), section: sectionName,
};
export const settle = (s: PortalState): PortalState => ({ ...s, rise: Math.min(LIMITS.rise[1] * s.span, s.rise) });
/** The same frame at another span, with the slope of its roof. */
export const widen = (s: PortalState, span: number): Pick<PortalState, 'span' | 'rise'> => ({ span, rise: s.rise * span / s.span });
