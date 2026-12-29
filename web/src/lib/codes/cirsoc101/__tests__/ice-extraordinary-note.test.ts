/**
 * CIRSOC 101-2025 §2.3.3 (ice) and §2.4.2 (extraordinary events) have combinations the generator does
 * not write: a model with I or A cases is told so, with the clauses.
 */
import { describe, expect, it } from 'vitest';
import { loadCodeFor } from '../../families';
import type { CombinationCode } from '../../families/load-codes';
import type { CombinationInputs } from '../combinations';
import type { LoadPlanInput } from '../../../engine/loads/load-plan';

const CIRSOC101_BASIS = loadCodeFor('cirsoc101-2025-basis') as CombinationCode;
const ci: CombinationInputs = { present: { L: true, Lr: false, S: false, R: false, W: false, E: false, F: false, H: false }, maxLoKNm2: 2, earthPressurePermanent: true, hasGarageOrPublicAssembly: false };
const withCases = (types: string[]) => ({ model: { loadCases: types.map((type, i) => ({ id: i + 1, type, name: type })) } }) as unknown as LoadPlanInput;

describe('ice and extraordinary cases under CIRSOC 101', () => {
  it('says the §2.3.3 and §2.4.2 combinations are not generated, citing them', () => {
    const r = CIRSOC101_BASIS.strength(ci, withCases(['D', 'L', 'I', 'A']));
    expect(r.notes.map((n) => [n.key, n.params?.symbols])).toContainEqual(['loads.cirsoc101.combo.iceOrExtraordinary', 'A, I']);
    expect(r.refs.map((x) => x.clause)).toEqual(['2.3.2', '2.3.3', '2.4.2']);
  });

  it('says nothing for a model without them', () => {
    const r = CIRSOC101_BASIS.strength(ci, withCases(['D', 'L']));
    expect(r.notes.some((n) => n.key === 'loads.cirsoc101.combo.iceOrExtraordinary')).toBe(false);
    expect(r.refs.map((x) => x.clause)).toEqual(['2.3.2']);
  });
});
