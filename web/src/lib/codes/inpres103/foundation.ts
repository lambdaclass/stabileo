import { OVERSTRENGTH_103, PHI_103, elasticR, leastOf, type Edition103, type Limit103, type Settings103 } from './basis';

/** The least φo of what hinges over a foundation: its strength at its bars' overstrength over the least it may have. */
export const LEAST_FACTOR_103 = OVERSTRENGTH_103 / PHI_103.flexure;

/** 6.3: what the earthquake's own forces reach a foundation with, φo no more than an elastic response. */
export function foundationFactor(s: Pick<Settings103, 'edition' | 'r'>, phi: number): { value: number; capped: boolean } {
  const most = elasticR(s) ?? Infinity;
  return { value: Math.max(1, Math.min(phi, most)), capped: phi > most };
}

const SMALL = 0.5, LARGE = 2;
/** 6.6.2.1: the least steel of a pile over its section, `ag` in m². */
export const pileRhoLeast = (ag: number, fy: number): number => (ag <= SMALL ? 2.4 / fy : ag >= LARGE ? 1.2 / fy : 2400 / (fy * Math.sqrt(2 * ag * 1e6)));

/** How far below its head a pile's normal zone goes on past its hinge zone, m: 6.6.2.3 (b). */
export const pileNormalZone = (diameter: number, hinge: number): number => Math.max(3 * diameter, hinge);

/** The hoops of the rest of a pile, m: 6.6.2.3 (c). */
export const pileRestHoops = (e: Edition103, diameter: number, db: number): { name: string; value: number; terms: Limit103[] } => {
  const l = leastOf([{ name: 'D', value: diameter }, ...(e === '2021' ? [{ name: '12·db', value: 0.012 * db }, { name: '600 mm', value: 0.6 }] : [])]);
  return { name: l.text, value: l.value, terms: l.terms };
};
