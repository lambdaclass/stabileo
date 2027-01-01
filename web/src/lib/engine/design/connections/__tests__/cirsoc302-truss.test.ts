import { describe, it, expect } from 'vitest';
import { cirsoc302TrussRows } from '../cirsoc302-truss';
import type { HssTrussInput } from '../hss-truss';

/** Expected values: the expressions of Tablas 9.4.2 and 9.4.7 evaluated apart, in the cm, MPa and kN the text prints them in. */
const steel = { Fy: 250, Fu: 400 };
const chord = { D: 219.1, t: 8, ...steel };
const branch = (theta: number, P: number, D = 114.3) => ({ D, t: 6, ...steel, theta, P });
const caps = (i: HssTrussInput) => cirsoc302TrussRows(i).slice(1).map((r) => [r.titleKey!.replace('check.hss.', ''), r.capacity!] as const);
const expectCaps = (i: HssTrussInput, expected: ReadonlyArray<readonly [string, number]>) => {
  const got = caps(i);
  expect(got.map((c) => c[0])).toEqual(expected.map((c) => c[0]));
  got.forEach(([, c], n) => expect(c).toBeCloseTo(expected[n]![1], 1));
};

describe('CIRSOC 302-2005, 9.4: round on round', () => {
  it('a cross joint: plastification, general collapse and punching', () => {
    expectCaps({ joint: 'X', shape: 'round', chord, branches: [branch(90, -150)], chordForce: { P: -300 } }, [['plastification', 125.4916], ['collapse', 70.8765], ['punching', 409.3558]]);
    const wide = caps({ joint: 'X', shape: 'round', chord, branches: [branch(90, -150, 193.7)] });
    expect(wide[1]![1]).toBeCloseTo(136.2101, 1);
  });

  it('a Y at 60° and a gapped K at 45°', () => {
    expectCaps({ joint: 'Y', shape: 'round', chord, branches: [branch(60, 100)] }, [['plastification', 197.4179], ['punching', 509.2456]]);
    const k = caps({ joint: 'K', shape: 'round', chord, branches: [branch(45, -120), branch(45, 120)], gap: 30 });
    expect(k[0]![1]).toBeCloseTo(310.9474, 1);
    expect(k[2]![1]).toBeCloseTo(310.9474, 1);
  });
});

describe('CIRSOC 302-2005, 9.4: rectangular chord', () => {
  const sq = (B: number, t: number, theta: number, P: number) => ({ B, H: B, t, ...steel, theta, P });
  it('a gapped K of square tubes, with the chord’s axial force in the gap', () => {
    const i: HssTrussInput = { joint: 'K', shape: 'rect', chord: { B: 150, H: 150, t: 8, ...steel }, gap: 30, chordForce: { P: -400 }, gapForce: 400, branches: [sq(100, 5, 45, -120), sq(100, 5, 45, 120)] };
    const each = [['plastification', 411.0734], ['gapShear', 538.0772], ['branchYield', 433.8333], ['punching', 703.2045]] as const;
    expectCaps(i, [...each, ...each, ['gapAxial', 1119.1887]]);
  });

  it('a T by β: the face, the side wall at β = 1 and the line between them', () => {
    const at = (B: number, t: number, P: number, joint: 'T' | 'X' = 'T'): HssTrussInput => ({ joint, shape: 'rect', chord: { B: 200, H: 200, t: 10, ...steel }, branches: [sq(B, t, 90, P)] });
    expectCaps(at(120, 6, -100), [['plastification', 233.1139]]);
    expectCaps(at(180, 8, 100), [['sidewall', 797.1326], ['branchYield', 1050.7], ['punching', 769.5]]);
    expectCaps(at(200, 8, -100), [['sidewall', 1168.8173], ['branchYield', 1174.2]]);
    expect(caps(at(200, 8, -100, 'X'))[0]![1]).toBeCloseTo(993.4947, 1);
  });

  it('a K whose gap passes 1,5·(1 − β)·B is read as two Y joints', () => {
    const rows = cirsoc302TrussRows({ joint: 'K', shape: 'rect', chord: { B: 200, H: 200, t: 10, ...steel }, gap: 125, branches: [sq(120, 6, 45, -100), sq(120, 6, 45, 100)] });
    expect(rows.map((r) => r.clause)).toEqual(['Tabla 9.4.6', 'Tabla 9.4.7 (9.4.23)', 'Tabla 9.4.7 (9.4.23)']);
  });

  it('a round branch counts as π·Db/4', () => {
    const round = cirsoc302TrussRows({ joint: 'T', shape: 'rect', chord: { B: 200, H: 200, t: 10, ...steel }, branches: [{ D: 120, t: 6, ...steel, theta: 90, P: 100 }] });
    expect(round[0]!.status).toBe('ok');
    expect(round[1]!.capacity).toBeCloseTo((250 * 100 / 0.4) * (2 * (Math.PI * 120) / 4 / 200 + 4 * Math.sqrt(0.4)) / 1000, 2);
  });
});

it('outside a table there is no strength, only the limit that fails', () => {
  const only = (i: HssTrussInput, text: string) => {
    const rows = cirsoc302TrussRows(i);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ code: 'cirsoc-302', status: 'unsupported', ratio: null });
    expect(rows[0]!.derivation!.join(' ')).toContain(text);
  };
  only({ joint: 'T', shape: 'round', chord, branches: [branch(25, 100)] }, '25° ≥ 30°');
  only({ joint: 'T', shape: 'round', chord, branches: [{ B: 100, H: 100, t: 6, ...steel, theta: 90, P: 100 }] }, 'rectangular branch');
  only({ joint: 'K', shape: 'round', chord, branches: [branch(45, -100), branch(45, 100)], gap: 5 }, 'g = 5 mm');
});
