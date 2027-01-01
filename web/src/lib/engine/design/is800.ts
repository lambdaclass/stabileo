/**
 * IS 800:2007 (limit states) read through the member checker's EN 1993-1-1 branch, which it follows
 * clause by clause: the buckling curves of Table 10 are EN 1993-1-1's Table 6.2 with the axes
 * renamed, χ of 7.1.2.1 and χLT of 8.2.2 are 6.3.1.2 and 6.3.2.2, and the interaction of 9.3.2.2
 * is Annex B. What differs is passed in: γm0 = 1.10 for yielding and buckling and γm1 = 1.25 for
 * rupture (Table 5), αLT = 0.21 for rolled and 0.49 for welded sections (8.2.2), and the bending
 * strength under 1.2·Ze·fy/γm0, 1.5 in a cantilever (8.2.1.2). EN 1993-1-1's
 * class limits and its web shear buckling limit, both stricter than Table 2 and 8.4.2, are kept.
 */
import { type Ec3Reader, renumberedBy } from './ec3-reader';

export const IS800_GAMMA = { m0: 1.1, m1: 1.25 } as const;

const CLAUSE: Readonly<Record<string, string>> = {
  '6.2.3': '6.2, 6.3.1', '6.3.1': '7.1.2', '6.3.1.4': '7.1.2.1', '6.2.6': '8.4', '6.2.5': '8.2.1.2', '6.3.2': '8.2.2',
  '6.2.8': '9.2.2', '6.3.3': '9.3.2.2', '6.61': '9.3.2.2', '6.62': '9.3.2.2', '6.2.1(7)': '9.3.1.1',
  '6.2.9': '9.3.1.1', '6.2.9.1': '9.3.1.1', '6.2.9.2': '9.3.1.3', '6.2.9.3': '9.3.1.3',
};

/** The parts the adapter adds beside the checker's rows, under their IS 800 clause. */
export const IS800_ADDED: readonly string[] = ['7.1.2.1', 'EN 1993-1-1 6.3.4'];

/** An EN 1993-1-1 clause under IS 800's number. */
export const is800Clause = renumberedBy(CLAUSE);

export const IS800: Ec3Reader = {
  code: 'is-800', edition: '2007', scopeKey: 'steelSheet.is800.scope', basisKey: 'steelSheet.is800.basis', clause: is800Clause,
  gamma: { m0: IS800_GAMMA.m0, m1: IS800_GAMMA.m0, m2: IS800_GAMMA.m1 }, curveLt: (_curve, rolled) => (rolled ? 'a' : 'c'),
  elasticLimit: { supported: { of: 1.2, key: 'steelSheet.is800.capSupported' }, cantilever: { of: 1.5, key: 'steelSheet.is800.capCantilever' } },
};
