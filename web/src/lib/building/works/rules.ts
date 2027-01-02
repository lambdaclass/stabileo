import type { SpecimenSize, StrengthCriterion } from './types';

export interface Limits { mean: number; each: number }
export type NoVerdict = 'unread' | 'lots' | 'range';

/** How a country's standard makes a test result out of specimens, and what the results must reach. */
export interface Rule {
  country: string;
  cite: string;
  /** Zero for a size the standard does not take. */
  least: Record<SpecimenSize, number>;
  /** What a 100 × 200 mm cylinder's strength is multiplied by. */
  small: number;
  /** From which difference between specimens, over their mean, the test is void. */
  spread: number | null;
  /** How many tests a class of concrete needs at least. */
  perLot: number;
  limits: (fc: number) => Limits | null;
  why: NoVerdict | null;
}

type Standard = Omit<Rule, 'country' | 'why' | 'limits'> & { limits: (fc: number, second: boolean) => Limits | null; second?: true };

const TWO_OR_THREE = { '150x300': 2, '100x200': 3 }, TWO = { '150x300': 2, '100x200': 2 }, ONLY_LARGE = { '150x300': 2, '100x200': 0 };
/** The Mexican text gives its ranges from 20 and 25 MPa or from 200 and 250 kg/cm², which a project in kg/cm² holds as these. */
const FROM_200_KG = 19.6, FROM_250_KG = 24.5;
const aci = (fc: number): Limits => ({ mean: fc, each: fc <= 35 ? fc - 3.5 : 0.9 * fc });

/** Only standards whose clause was read: see the pull request for what each one says. */
const STANDARDS: Record<string, Standard> = {
  AR: { cite: 'CIRSOC 200-2024, 6.2.3.7', least: TWO_OR_THREE, small: 0.95, spread: 0.15, perLot: 5, limits: (fc, second) => (second ? { mean: fc + 5, each: fc } : aci(fc)), second: true },
  CO: { cite: 'NSR-10, C.5.6.3.3', least: TWO_OR_THREE, small: 1, spread: null, perLot: 5, limits: aci },
  PE: { cite: 'E.060, 5.6.3.3', least: TWO, small: 1, spread: null, perLot: 5, limits: aci },
  EC: { cite: 'NEC-SE-HM, 9.7.4', least: TWO, small: 1, spread: null, perLot: 5, limits: aci },
  ID: { cite: 'SNI 2847:2019, 26.12.3.1', least: TWO_OR_THREE, small: 1, spread: null, perLot: 5, limits: aci },
  BD: { cite: 'BNBC 2020, Part 6, 5.12.3.3', least: TWO_OR_THREE, small: 1, spread: null, perLot: 3, limits: (fc) => ({ mean: fc, each: fc - 3.5 }) },
  MX: {
    cite: 'NTC-Concreto 2023, 16.7.2.2', least: ONLY_LARGE, small: 1, spread: null, perLot: 0, second: true,
    limits: (fc, second) => second
      ? (fc >= FROM_200_KG && fc <= 35 ? { mean: fc - 1.7, each: fc - 5 } : null)
      : fc >= FROM_250_KG && fc <= 70 ? { mean: fc, each: fc <= 40 ? fc - 3.5 : 0.9 * fc } : null,
  },
};
const BY_LOTS = new Set(['ES', 'IT', 'IN']);

export const hasSecond = (country: string): boolean => !!STANDARDS[country]?.second;
export const countriesJudged = (): string[] => Object.keys(STANDARDS);

/** What the results of a project are judged by: its own criterion, or that of its country's standard. */
export function ruleOf(c: StrengthCriterion, country: string): Rule {
  const s = STANDARDS[country], specimens = s ?? { least: { '150x300': 1, '100x200': 1 }, small: 1, spread: null, perLot: 0 };
  const base = { country, cite: s?.cite ?? '', least: specimens.least, small: specimens.small, spread: specimens.spread, perLot: specimens.perLot };
  if (c.mode === 'own') return { ...base, limits: (fc) => ({ mean: fc - (c.ownMean ?? 0), each: fc - (c.ownEach ?? 0) }), why: null };
  if (!s) return { ...base, limits: () => null, why: BY_LOTS.has(country) ? 'lots' : 'unread' };
  const second = c.mode === 'mode2' && !!s.second;
  return { ...base, limits: (fc) => s.limits(fc, second), why: null };
}

export const noVerdict = (rule: Rule, fc: number): NoVerdict | null => (rule.limits(fc) ? null : rule.why ?? 'range');
