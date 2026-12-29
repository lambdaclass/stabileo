import { describe, it, expect } from 'vitest';
import { cirsoc303Request, cirsoc303Rows, type ColdFormedMemberInput, type Cirsoc303Result } from '../cirsoc303';
import { coldFormedCodeOf } from '../../cold-formed-codes';

const tuple = (MWeak: number) => ({ N: 0, MStrong: 2, MWeak, VStrong: 1, VWeak: 0, comboId: 1, comboName: '1.2D+1.6L', t: 0.5 });

function input(MWeak: number, declarations?: ColdFormedMemberInput['declarations']): ColdFormedMemberInput {
  return {
    elementId: 7,
    geometry: { shape: 'C', h: 160, b: 60, d: 20, t: 2.5, r: 2.5 },
    material: { fy: 235, e: 200000 },
    lengths: { L: 4, Lb: 4 },
    demand: { Nc: 0, Nt: 0, MuStrong: 2, MuWeak: Math.abs(MWeak), Vu: 1, diagram: [], tuples: [tuple(MWeak)] },
    ...(declarations ? { declarations } : {}),
  };
}

describe('the CIRSOC 303 request read from the model', () => {
  it('reads a weak-axis moment both ways, since the model does not say which way the C opens', () => {
    expect(cirsoc303Request(input(0.8))!.demands.map((d) => d.my)).toEqual([-0.8, 0.8]);
    expect(cirsoc303Request(input(0))!.demands.map((d) => d.my)).toEqual([0]);
  });

  it('passes the connections declared checked apart, and only then', () => {
    expect(cirsoc303Request(input(0))!.member.connectionsChecked).toBeUndefined();
    expect(cirsoc303Request(input(0, { connectionsChecked: true }))!.member.connectionsChecked).toBe(true);
  });

  it('shows web crippling in kN with its capacity', () => {
    const result: Cirsoc303Result = {
      elementId: 7, unityRatio: 0.5, governingCheck: 'webCrippling1', pass: true, unevaluated: [], notes: [],
      checks: [{ id: 'webCrippling1', demand: 3, capacity: 6, ratio: 0.5, pass: true, clause: 'C.3.4.1', steps: [] }],
    };
    const [row] = cirsoc303Rows(result);
    expect([row!.demand, row!.capacity, row!.unit]).toEqual([3, 6, 'kN']);
  });

  it('names the specification to the engine and on its rows', () => {
    expect(cirsoc303Request(input(0))!.member.code).toBeUndefined();
    expect(cirsoc303Request({ ...input(0), code: 'nch427-2-2019' })!.member.code).toBe('nch427-2-2019');
    const result: Cirsoc303Result = {
      elementId: 7, unityRatio: 0.5, governingCheck: 'flexureCrippling1', pass: true, unevaluated: [], notes: [],
      checks: [{ id: 'flexureCrippling1', demand: 0.6, capacity: 1.197, ratio: 0.5, pass: true, clause: 'C3.5.2', steps: [] }],
    };
    const [own] = cirsoc303Rows(result), [chile] = cirsoc303Rows(result, 'nch427-2-2019');
    expect([own!.code, own!.edition]).toEqual(['cirsoc-303', '2009']);
    expect([String(chile!.code), chile!.edition]).toEqual(['nch-427-2', '2019']);
    expect(own!.formula).toContain('1,42');
    expect(chile!.formula).toContain('0,91');
  });

  it('reads NBR 14762 beside NBR 8800, with the shear modulus the code states', () => {
    expect(coldFormedCodeOf('nbr8800-2024')).toBe('nbr14762-2010');
    const member = cirsoc303Request({ ...input(0), code: 'nbr14762-2010' })!.member;
    expect([member.code, member.G]).toEqual(['nbr14762-2010', 77000]);
    const result: Cirsoc303Result = {
      elementId: 7, unityRatio: 0.5, governingCheck: 'tension', pass: true, unevaluated: [], notes: [],
      checks: [{ id: 'tension', demand: 3, capacity: 6, ratio: 0.5, pass: true, clause: '9.6.2', steps: [] }],
    };
    const [row] = cirsoc303Rows(result, 'nbr14762-2010');
    expect([String(row!.code), row!.edition, row!.clause]).toEqual(['nbr-14762', '2010', '9.6.2']);
  });
});
