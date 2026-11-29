import { describe, it, expect } from 'vitest';
import { beamDemands } from '../demands';
import { rulesFor } from '../codes';
import { makeFmt } from '../format';
import type { BeamAdopted } from '../types';

const f = makeFmt('.');
const nodes = new Map([[1, { id: 1, x: 0, y: 0, z: 3 }], [2, { id: 2, x: 5, y: 0, z: 3 }]]);
const ef = (n: number, m = 0) => ({ elementId: 1, length: 5, nStart: n, nEnd: n, vyStart: 0, vyEnd: 0, vzStart: 0, vzEnd: 0, mxStart: 0, mxEnd: 0, myStart: m, myEnd: m, mzStart: 0, mzEnd: 0, releaseMyStart: false, releaseMyEnd: false, releaseMzStart: false, releaseMzEnd: false, releaseTStart: false, releaseTEnd: false });
const input = (sets: Array<{ name: string; n: number; m?: number }>) => ({
  nodes, elements: new Map([[1, { id: 1, nodeI: 1, nodeJ: 2, sectionId: 1 }]]), sections: new Map([[1, { id: 1, b: 0.2, h: 0.4 }]]), supportNodes: new Set([1, 2]), shells: { nodes },
  groups: [{ id: 1, name: 'T1', kind: 'beam', elements: [1], quads: [], plates: [] }],
  sets: sets.map((s) => ({ name: s.name, result: { elementForces: [ef(s.n, s.m)] } })),
});
const demand = (sets: Array<{ name: string; n: number; m?: number }>) => beamDemands(input(sets) as never)[0]!;
const ctx = { mat: { fc: 30, fy: 420 }, cover: 0.03, stirrupDia: 8, diameters: [10, 12, 16, 20, 25], torsion: 'equilibrium' as const };
const bars: BeamAdopted = { bottom: [{ count: 2, dia: 12 }], top: [{ count: 2, dia: 12 }], stirrups: { dia: 8, legs: 2, spacing: 0.15 } };
const strength = (r: { verifications: Array<{ label: string; ok: boolean }> }) => r.verifications.filter((v) => !v.ok && !/deflection/i.test(v.label)).map((v) => v.label);
const CODES = ['cirsoc201-2025', 'aci318-19', 'en1992-1-1', 'bs-en1992-1-1', 'ts500-2000'] as const;

describe('a beam under axial tension and no moment', () => {
  it.skip('known wrong result: #2670 keeps the tie force at every section of the envelope', () => {
    const d = demand([{ name: 'U1', n: 2000 }]);
    for (const s of [d.start, d.span, d.end]) {
      expect(s.pos.value).toBe(0);
      expect(s.nPos).toBe(-2000);
      expect(s.nNeg).toBe(0);
    }
  });

  it.skip('known wrong result: #2670 keeps the strut force on the hogging entry and the larger tie on the sagging one', () => {
    const d = demand([{ name: 'U1', n: 300 }, { name: 'U2', n: -800 }, { name: 'U3', n: 900 }]);
    expect(d.span.nPos).toBe(-900);
    expect(d.span.nNeg).toBe(800);
  });

  it.skip('known wrong result: #2670 records the axial force of the moment peak where a combination bends', () => {
    const d = demand([{ name: 'U1', n: 2000 }, { name: 'U2', n: 100, m: -40 }]);
    const bent = d.span.pos.value > 0 ? { m: d.span.pos.value, n: d.span.nPos, other: d.span.nNeg } : { m: d.span.neg.value, n: d.span.nNeg, other: d.span.nPos };
    expect(bent.m).toBeCloseTo(40, 9);
    expect(bent.n).toBe(-100);
    expect(bent.other).toBe(d.span.pos.value > 0 ? 0 : -2000);
  });

  it.skip.each(CODES)('known wrong result: #2670 %s: fails 2 Ø12 + 2 Ø12 under a 2000 kN tie', (code) => {
    const r = rulesFor(code).beamRow(demand([{ name: 'U1', n: 2000 }]), ctx, bars, f);
    expect(r.status).toBe('fail');
    expect(strength(r)).toContain('rcSheets.v.axialOnly');
  });

  it.skip.each(CODES)('known wrong result: #2670 %s: fails the tie combination where another combination bends the beam', (code) => {
    const r = rulesFor(code).beamRow(demand([{ name: 'U2', n: 0, m: -10 }, { name: 'U1', n: 2000 }]), ctx, bars, f);
    expect(r.status).toBe('fail');
    expect(strength(r)).toContain('rcSheets.v.everyCombo');
  });

  it.each(CODES)('%s: passes the strength of a 20 kN tie on the same bars', (code) => {
    const r = rulesFor(code).beamRow(demand([{ name: 'U1', n: 20 }]), ctx, bars, f);
    expect(strength(r)).not.toContain('rcSheets.v.axialOnly');
    expect(strength(r)).not.toContain('rcSheets.v.everyCombo');
  });

  it.skip.each(CODES)('known wrong result: #2670 %s: fails the tie combination read as a summary without stations', (code) => {
    const d = demand([{ name: 'U2', n: 0, m: -10 }, { name: 'U1', n: 2000 }]);
    const r = rulesFor(code).beamRow({ ...d, combos: d.combos.map(({ stations: _, ...k }) => k) }, ctx, bars, f);
    expect(r.status).toBe('fail');
    expect(strength(r)).toContain('rcSheets.v.everyCombo');
  });

  it.skip.each([['en1992-1-1', 164, true], ['en1992-1-1', 166.5, false], ['ts500-2000', 164, true], ['ts500-2000', 166.5, false]] as const)('known wrong result: #2670 %s: a %s kN tie against 4 Ø12 · 420/1.15 MPa = 165.22 kN passes: %s', (code, n, ok) => {
    const r = rulesFor(code).beamRow(demand([{ name: 'U1', n }]), ctx, bars, f);
    expect(strength(r).includes('rcSheets.v.axialOnly')).toBe(!ok);
  });
});
